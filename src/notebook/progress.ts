/**
 * The Concept Progress Index (docs/notebook.md §7): per Knowledge Graph concept, how often the student met it and how
 * well they have shown it. Global to the student (not per notebook), never written into the Knowledge Graph. Pure and
 * deterministic; the store (store.ts) keeps it.
 *
 * - Exposure: cells that presented the concept (a question about it, an explanation of it), counted once per cell.
 * - Mastery: an exponential moving average of evaluation scores in [0, 1], `m' = (1 − α)·m + α·score`. A concept never
 *   evaluated has `mastery: null` (unknown, not low); its first update starts from 0, so answers scoring 1 give
 *   0.4, 0.64, 0.784, 0.870. Recent answers count most: a student who struggled, then learned, is not held back.
 * - Evidence: an evaluation that shows only part of a concept (a section of a function) has a weight under 1 and moves
 *   mastery by that much less; parts that add up to 1 move it exactly as one whole answer does.
 * - Idempotent: every update has a key (`x:<cellId>`, `e:<evaluationId>`) kept in `applied`; a key applied again
 *   changes nothing.
 * - Derived: `rebuildProgress` recomputes the index from the notebooks' evidence, so the scoring can change later.
 */
import type { Notebook } from './model.js';

export const MASTERY_ALPHA = 0.4;
/** Keys kept per concept to refuse repeats (oldest dropped past this; a key that old is never replayed). */
export const APPLIED_LIMIT = 500;

export interface ConceptProgress {
    concept: string;
    exposures: number;
    evaluated: number;
    /** null: never evaluated. */
    mastery: number | null;
    lastEvaluatedAt: number | null;
    /** The weights of its evaluations added up; absent while each was a whole answer (then `evaluated` says it). */
    evidence?: number;
    applied: string[];
    /** Scored outside the notebooks (Type along, a chat quiz), where no cell keeps the evidence: kept here, so a rebuild has it. */
    outside?: OutsideEvidence[];
}

/** Where a score outside the notebooks came from: code finished in Type along, a question answered there, one answered in chat. */
export type OutsideSource = 'code' | 'code-quiz' | 'chat-quiz';
/** `score` null: the concept was met but nothing was judged (an exposure). `weight`: how much of a whole answer it is, up to 1 (absent: 1). */
export interface OutsideEvidence { id: string; source: OutsideSource; score: number | null; at: number; weight?: number }
/** Outside evidence kept per concept (oldest dropped past this). */
export const OUTSIDE_LIMIT = 200;

/** Quiz verdicts as scores. */
export const VERDICT_SCORES = {correct: 1, partly: 0.5, incorrect: 0} as const;
export type QuizVerdict = keyof typeof VERDICT_SCORES;
export const isQuizVerdict = (v: unknown): v is QuizVerdict => typeof v === 'string' && Object.hasOwn(VERDICT_SCORES, v);

export const emptyProgress = (concept: string): ConceptProgress => ({concept, exposures: 0, evaluated: 0, mastery: null, lastEvaluatedAt: null, applied: []});

export const ema = (previous: number | null, score: number, alpha = MASTERY_ALPHA): number => (1 - alpha) * (previous ?? 0) + alpha * clamp01(score);
const clamp01 = (x: number) => Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0;

/** How far a mastery built on `evidence` whole answers can have come: right answers only get this far. */
export const reachOf = (evidence: number, alpha = MASTERY_ALPHA): number => 1 - (1 - alpha) ** evidence;
/** The whole answers' worth of evidence behind a concept's mastery. */
export const evidenceOf = (p: ConceptProgress): number => p.evidence ?? p.evaluated;

const remember = (p: ConceptProgress, key: string): string[] => [...p.applied, key].slice(-APPLIED_LIMIT);

/** The concept was presented by cell `cellId`. */
export function applyExposure(p: ConceptProgress, cellId: string): ConceptProgress {
    const key = `x:${cellId}`;
    if (p.applied.includes(key)) return p;
    return {...p, exposures: p.exposures + 1, applied: remember(p, key)};
}

/** An evaluation scored the concept `score` (0..1) at `at`; `weight` (0..1) is how much of a whole answer it is. */
export function applyEvaluation(p: ConceptProgress, evaluationId: string, score: number, at: number, alpha = MASTERY_ALPHA, weight = 1): ConceptProgress {
    const key = `e:${evaluationId}`;
    if (p.applied.includes(key)) return p;
    return {...p, evaluated: p.evaluated + 1, mastery: ema(p.mastery, score, reachOf(weight, alpha)), lastEvaluatedAt: at,
        ...(weight < 1 || p.evidence !== undefined ? {evidence: evidenceOf(p) + weight} : {}), applied: remember(p, key)};
}

/** Evidence from outside the notebooks: the concept was met, and, when it was judged, scored. */
export function applyOutside(p: ConceptProgress, ev: OutsideEvidence, alpha = MASTERY_ALPHA): ConceptProgress {
    if (p.applied.includes(`x:${ev.id}`)) return p;
    const met = applyExposure(p, ev.id);
    const scored = ev.score === null ? met : applyEvaluation(met, ev.id, ev.score, ev.at, alpha, ev.weight ?? 1);
    return {...scored, outside: [...(p.outside ?? []), ev].slice(-OUTSIDE_LIMIT)};
}

/** What one evaluation means per concept: each assessed concept's own score, else the overall score. */
export function conceptScores(concepts: string[], perConcept: {id: string; score: number}[], overall: number): {id: string; score: number}[] {
    const own = new Map(perConcept.map(c => [c.id, clamp01(c.score)]));
    const ids = [...new Set([...concepts, ...perConcept.map(c => c.id)])];
    return ids.map(id => ({id, score: own.get(id) ?? clamp01(overall)}));
}

/** Rebuild the whole index from the notebooks: exposures from questions and explanations naming concepts, mastery
 *  from evaluations in time order, with the evidence from outside the notebooks that `kept` (the index so far) holds. */
export function rebuildProgress(notebooks: Notebook[], alpha = MASTERY_ALPHA, kept: Iterable<ConceptProgress> = []): Map<string, ConceptProgress> {
    const out = new Map<string, ConceptProgress>();
    const get = (id: string) => out.get(id) ?? emptyProgress(id);
    const events: {at: number; f: () => void}[] = [];
    for (const nb of notebooks) for (const c of nb.cells) {
        const concepts = c.type === 'question' ? c.question.concepts : c.concepts ?? [];
        for (const id of concepts) events.push({at: c.createdAt, f: () => out.set(id, applyExposure(get(id), c.id))});
        if (c.type === 'question') {
            for (const ev of [...(c.attempts ?? []).map(a => a.evaluation), ...(c.evaluation ? [c.evaluation] : [])]) {
                for (const s of conceptScores(c.question.concepts, ev.concepts, ev.score)) events.push({at: ev.at, f: () => out.set(s.id, applyEvaluation(get(s.id), ev.id, s.score, ev.at, alpha))});
            }
        }
    }
    for (const p of kept) for (const ev of p.outside ?? []) events.push({at: ev.at, f: () => out.set(p.concept, applyOutside(get(p.concept), ev, alpha))});
    events.sort((a, b) => a.at - b.at).forEach(e => e.f());
    return out;
}

/** The records an expert is given for a scope: one compact line each (unseen concepts in the scope said so). */
export function progressLines(scope: string[], index: Map<string, ConceptProgress>): string[] {
    return scope.map(id => {
        const p = index.get(id);
        if (!p || (!p.exposures && !p.evaluated)) return `${id}: not explored yet`;
        return `${id}: seen ${p.exposures}×, evaluated ${p.evaluated}×, mastery ${p.mastery === null ? 'unknown (never evaluated)' : p.mastery.toFixed(2)}`
            + (p.mastery !== null && evidenceOf(p) < 1 ? ` of at most ${reachOf(evidenceOf(p)).toFixed(2)} so far (only part of an answer's worth of evidence)` : '');
    });
}
