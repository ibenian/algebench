// ============================================================
// learning-context.ts — What an expert may know about a subject and this
// learner, in the two steps the split of data forces: the server has the
// Knowledge Graph, this browser has the learner's progress.
//
//   1. ask the learning_context expert what to look up for a target: it
//      answers with the lookups and the ids of the concepts they found;
//   2. read the progress of exactly those concepts here, reduced to a standing
//      and a score (no answers, no history).
//
// The result goes with the real request (`context`), where the server runs the
// same lookups again. Any expert can use it; nothing is kept.
// Backend twin: backend/experts/learning_context.py.
// ============================================================

import { invokeExpert } from '/expert-client.js';
import { masteryBand, type MasteryBand } from '/graph-explorer/mastery.js';
import { conceptProgress } from '/notebook/ops.js';
import type { ConceptProgress } from '/notebook/progress.js';

const CONTEXT_EXPERT = 'learning_context';
/** One short model call; a plan goes on without it past this. */
const TIMEOUT_MS = 30_000;

export interface ConceptStanding { band: MasteryBand; mastery: number | null; evaluated: number }

export interface LearningContext {
    /** The lookups, as the server wrote them: opaque here, validated there. */
    criteria: unknown;
    seeds: string[];
    progress: Record<string, ConceptStanding>;
}

export interface ContextRequest {
    target: string;
    where: object;
    /** What it is for beyond the target, e.g. what an assessment showed. */
    focus?: string;
    /** Concepts that must be in it whatever the lookups find. */
    seeds?: string[];
}

/** The learner's standing on `ids`: a concept without a record has none, which is not the same as a low one. */
export function standings(ids: string[], index: Map<string, ConceptProgress>): Record<string, ConceptStanding> {
    const out: Record<string, ConceptStanding> = {};
    for (const id of ids) {
        const p = index.get(id);
        if (p) out[id] = { band: masteryBand(p), mastery: p.mastery, evaluated: p.evaluated };
    }
    return out;
}

/** Null when it can't be had: the expert then works from the target's words, knowing nothing about the learner. */
export async function fetchLearningContext(req: ContextRequest): Promise<LearningContext | null> {
    try {
        const raw = await invokeExpert(CONTEXT_EXPERT, req, { timeoutMs: TIMEOUT_MS }) as { result?: { criteria?: unknown; concepts?: unknown } } | null;
        const ids = Array.isArray(raw?.result?.concepts) ? raw.result.concepts.filter((x): x is string => typeof x === 'string') : [];
        if (!raw?.result?.criteria) return null;
        return { criteria: raw.result.criteria, seeds: req.seeds ?? [], progress: standings(ids, await conceptProgress(ids)) };
    } catch (e) {
        console.info('[learning-context] planning without it', e);
        return null;
    }
}
