// ============================================================
// plan-request.ts — asking the learning_plan expert for a plan.
//
// The request side (where the learner is, as ids the server accepts) and the
// reply side (the four outcomes, checked before anything is built from them).
// The reply comes over the network, so it is read like an imported file: only
// known activities, plain-token ids, bounded text. A plan is then built from the
// refs in code; nothing in the reply is used as a link.
//
// Two operations: generate a plan, and revise one after an assessment
// (`reviseRequest`, `readRevisionReply`).
//
// Backend twin: backend/experts/handlers/learning_plan/.
// ============================================================

import { LESSON_ID, PLAN_SCHEMA_VERSION, TOKEN, VISUAL_LEARNING, contentKind, isExplain, nestedPlan, refToView, validatePlan } from '/plan-core.js';
import type { AssessmentActivity, AssessmentAttempt, AssessmentStep, ContentKind, ContentRef, LearningPlan, PlanObjective, PlanRevision, PlanStep, RevisionOp, VisualLearningActivity } from '/plan-core.js';
import type { LearningContext } from '/learning-context.js';
import type { ViewState } from '/view-state.js';

export const PLAN_EXPERT = 'learning_plan';
/** Window event, `detail: { target }`: plan a path to `target` (glossary.ts fires it; plan-ui.ts listens). */
export const PLAN_REQUEST_EVENT = 'algebench:plan-request';
/** A plan takes 6–15 s; past this something is wrong. */
export const PLAN_TIMEOUT_MS = 90_000;

export interface PlanWhere {
    lesson?: string;
    sc?: string;
    st?: string;
    pf?: string;
    ps?: string;
}

export interface Clarification {
    question: string;
    answer: string;
}

export interface PlanRequest {
    target: string;
    where: PlanWhere;
    known?: string[];
    clarifications?: Clarification[];
    context?: LearningContext;
}

interface Planned {
    title: string;
    why: string;
    concepts?: string[];
    /** The reply's own names for its objectives (a revision's are the plan's ids). */
    objectives?: string[];
}
/** A step as the reply gives it: an activity with what the planner decides of it, or a sub-plan's steps. */
export type PlannedStep = Planned & (
    | { activity: { type: 'explain'; ref: ContentRef; lessonTitle?: string } | Pick<AssessmentActivity, 'type' | 'mode' | 'questions' | 'criterion'>
        | Pick<VisualLearningActivity, 'type' | 'instructions' | 'criterion' | 'concepts' | 'objectives' | 'ref' | 'lessonTitle'>; subplan?: never }
    | { subplan: { steps: PlannedStep[] }; activity?: never });
export interface PlannedObjective { key: string; text: string; kind: string; criterion: string; concepts: string[] }

export type PlanReply =
    | { kind: 'result'; title: string; objectives: PlannedObjective[]; steps: PlannedStep[]; caveat: string }
    | { kind: 'question'; question: string }
    | { kind: 'reason'; reason: string }
    | { kind: 'chat' };

const MAX_TARGET = 500;
const MAX_TEXT = 600;
/** The server's bounds (validate.py), checked here again. */
const MAX_STEPS = 12;
const MAX_OPS = 8;
const MAX_QUESTIONS = 5;
/** Sub-plans inside sub-plans read from a reply. */
const MAX_NESTED = 3;

/** Where the learner is, keeping only ids the server's request model accepts. */
export function whereFromView(vs: ViewState | null | undefined): PlanWhere {
    const w: PlanWhere = {};
    if (!vs || typeof vs.builtin !== 'string' || !LESSON_ID.test(vs.builtin)) return w;
    w.lesson = vs.builtin;
    for (const k of ['sc', 'st', 'pf', 'ps'] as const) {
        const v = vs[k];
        if (typeof v === 'string' && TOKEN.test(v)) w[k] = v;
    }
    return w;
}

export function planRequest(target: string, vs: ViewState | null | undefined,
                            clarifications: Clarification[] = [], context: LearningContext | null = null): PlanRequest {
    const body: PlanRequest = { target: target.trim().slice(0, MAX_TARGET), where: whereFromView(vs) };
    if (context) body.context = context;
    if (clarifications.length) {
        body.clarifications = clarifications.map((c) => ({
            question: c.question.slice(0, 500), answer: c.answer.slice(0, 500),
        }));
    }
    return body;
}

const text = (v: unknown, max = MAX_TEXT): string =>
    typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';

function readRef(raw: unknown): ContentRef | null {
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    if (typeof r.lesson !== 'string' || !LESSON_ID.test(r.lesson)) return null;
    const ref: ContentRef = { lesson: r.lesson };
    for (const k of ['sc', 'st', 'pf', 'ps'] as const) {
        const v = r[k];
        if (v === undefined) continue;
        if (typeof v !== 'string' || !TOKEN.test(v)) return null;
        ref[k] = v;
    }
    if (r.glossary !== undefined) {
        const g = text(r.glossary, 200);
        if (!g) return null;
        ref.glossary = g;
    }
    // Each kind needs the ids that locate it, or the step can't be reached.
    const needs: Record<ContentKind, (keyof ContentRef)[]> = {
        scene: ['sc'], step: ['sc', 'st'], proof: ['pf'], proofStep: ['pf', 'ps'], glossary: ['glossary'],
    };
    return needs[contentKind(ref)].every((k) => ref[k]) ? ref : null;
}

const CONCEPT = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,199}$/;
const ids = (v: unknown, ok: (x: string) => boolean): string[] =>
    Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && ok(x)))].slice(0, 20) : [];

/** One step of a reply, or null when it can't be used. */
function readStep(raw: unknown, depth = 0): PlannedStep | null {
    if (!raw || typeof raw !== 'object') return null;
    const o = raw as Record<string, unknown>;
    const title = text(o.title, 200);
    const a = o.activity as Record<string, unknown> | undefined, sub = o.subplan as Record<string, unknown> | undefined;
    if (!title || !a === !sub) return null;   // exactly one of the two
    const concepts = ids(o.concepts, (c) => CONCEPT.test(c)), objectives = ids(o.objectives, (x) => !!x && x.length <= 200);
    const base: Planned = { title, why: text(o.why), ...(concepts.length ? { concepts } : {}), ...(objectives.length ? { objectives } : {}) };
    if (sub) {
        const steps = depth < MAX_NESTED ? readSteps(sub.steps, depth + 1) : [];
        return steps.length ? { ...base, subplan: { steps } } : null;
    }
    if (a!.type === 'assessment') {
        const n = Math.round(Number(a!.questions));
        return { ...base, activity: { type: 'assessment', mode: a!.mode === 'chat' ? 'chat' : 'notebook', criterion: text(a!.criterion),
            questions: Number.isFinite(n) ? Math.max(1, Math.min(MAX_QUESTIONS, n)) : 2 } };
    }
    const ref = readRef(a!.ref), lessonTitle = text(a!.lessonTitle, 200);
    if (a!.type === VISUAL_LEARNING) {
        const instructions = text(a!.instructions, 1200);
        // Where it starts is optional: a place that can't be used is left out, not the activity.
        return instructions ? { title, why: base.why, activity: { type: VISUAL_LEARNING, instructions, criterion: text(a!.criterion),
            concepts: ids(a!.concepts, (c) => CONCEPT.test(c)), objectives: ids(a!.objectives, (x) => !!x && x.length <= 200),
            ...(ref && contentKind(ref) !== 'glossary' ? { ref, ...(lessonTitle ? { lessonTitle } : {}) } : {}) } } : null;
    }
    if (a!.type !== 'explain') return null;
    return ref ? { ...base, activity: { type: 'explain', ref, ...(lessonTitle ? { lessonTitle } : {}) } } : null;
}

function readSteps(raw: unknown, depth = 0): PlannedStep[] {
    const out: PlannedStep[] = [];
    for (const s of Array.isArray(raw) ? raw : []) {
        const step = readStep(s, depth);
        if (step) out.push(step);
        if (out.length === MAX_STEPS) break;
    }
    return out;
}

function readObjectives(raw: unknown): PlannedObjective[] {
    const out: PlannedObjective[] = [];
    for (const v of Array.isArray(raw) ? raw.slice(0, 10) : []) {
        const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
        const key = text(o.key, 40), statement = text(o.text);
        if (!key || !statement || out.some((x) => x.key === key)) continue;
        out.push({ key, text: statement, kind: text(o.kind, 40), criterion: text(o.criterion), concepts: ids(o.concepts, (c) => CONCEPT.test(c)) });
    }
    return out;
}

/** The expert's reply, checked. Anything malformed reads as "no plan". */
export function readPlanReply(raw: unknown): PlanReply {
    const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    if (r.result && typeof r.result === 'object') {
        const res = r.result as Record<string, unknown>;
        const steps = readSteps(res.steps);
        if (steps.length) return { kind: 'result', title: text(res.title, 200), objectives: readObjectives(res.objectives), steps, caveat: text(r.caveat) };
        return { kind: 'reason', reason: 'The plan that came back had no steps that could be used.' };
    }
    if (typeof r.question === 'string' && text(r.question)) return { kind: 'question', question: text(r.question) };
    if (r.fallback_to_chat === true) return { kind: 'chat' };
    return { kind: 'reason', reason: text(r.reason) || 'No plan came back.' };
}

/** A planned step as a plan's own, with fresh ids; `objective` maps the reply's names for objectives to the plan's ids. */
function makeStep(s: PlannedStep, origin: ViewState, at: number, newId: () => string, objective: (key: string) => string | undefined): PlanStep {
    const served = (s.objectives ?? []).map(objective).filter((x): x is string => !!x);
    const base = {
        id: newId(), title: s.title, why: s.why, state: 'todo' as const, source: 'ai' as const,
        ...(s.concepts ? { concepts: s.concepts } : {}), ...(served.length ? { objectives: served } : {}),
    };
    if (s.subplan) {
        // As one made by hand (+ Sub-plan…): a plan of its own inside the step, walked by the same navigator.
        const nested: LearningPlan = {
            schemaVersion: PLAN_SCHEMA_VERSION, id: newId(), title: s.title, target: { text: s.title, origin },
            steps: s.subplan.steps.map((c) => makeStep(c, origin, at, newId, objective)), status: 'active', createdAt: at, updatedAt: at,
        };
        return { ...base, subplan: { nested } };
    }
    const a = s.activity;
    if (a.type === VISUAL_LEARNING) return { ...base, activity: { ...a, objectives: a.objectives.map(objective).filter((x): x is string => !!x), visuals: [] } };
    return a.type === 'assessment' ? { ...base, activity: { ...a, attempts: [] } } : { ...base, activity: { ...a, view: refToView(a.ref) } };
}

/** A new plan from the expert's steps. Throws if the result isn't a valid plan. */
export function planFromReply(reply: Extract<PlanReply, { kind: 'result' }>, target: string,
                              origin: ViewState, at: number, newId: () => string): LearningPlan {
    const objectives: (PlanObjective & { key: string })[] = reply.objectives.map((o) => ({ ...o, id: newId() }));
    const steps = reply.steps.map((s) => makeStep(s, origin, at, newId, (key) => objectives.find((o) => o.key === key)?.id));
    const plan: LearningPlan = {
        schemaVersion: PLAN_SCHEMA_VERSION, id: newId(), title: reply.title || target,
        target: { text: target, origin }, steps, status: 'active', createdAt: at, updatedAt: at,
        ...(objectives.length ? { objectives: objectives.map(({ key: _key, ...o }) => o) } : {}),
    };
    const errs = validatePlan(plan);
    if (errs.length) throw new Error(errs[0]);
    return plan;
}

// ----- revising a plan after an assessment -----

const clip = (s: string, max: number): string => s.replace(/\s+/g, ' ').trim().slice(0, max);

/** The plan as the revision expert needs it: its steps in outline, its objectives, and how the assessment went. */
export function reviseRequest(a: {
    /** The plan holding the assessment, and the goal and objectives it serves (the outer plan's, inside a sub-plan). */
    plan: LearningPlan; target: string; objectives: PlanObjective[]; depth: number;
    step: AssessmentStep; attempt: AssessmentAttempt; view: ViewState | null; context: LearningContext | null;
    /** Steps still ahead in the plans around this one: they come anyway, so they must not be proposed. */
    later?: PlanStep[];
}): Record<string, unknown> {
    const contains = (s: PlanStep): string[] => (nestedPlan(s)?.steps ?? []).map((x) => clip(x.title, 200)).slice(0, 30);
    const refOf = (s: PlanStep) => (isExplain(s) ? { ref: s.activity.ref } : {});
    return {
        operation: 'revise', target: clip(a.target, MAX_TARGET) || clip(a.plan.title, MAX_TARGET), where: whereFromView(a.view),
        ...(a.context ? { context: a.context } : {}),
        plan: {
            title: clip(a.plan.title, 600), checkpoint: a.step.id, depth: a.depth,
            objectives: a.objectives.slice(0, 20).map((o) => ({ id: o.id, text: clip(o.text, 600), criterion: clip(o.criterion, 600), concepts: o.concepts.filter((c) => CONCEPT.test(c)).slice(0, 20) })),
            steps: aroundCheckpoint(a.plan.steps, a.step.id).map((s) => ({
                id: s.id, title: clip(s.title, 600), why: clip(s.why, 600), state: s.state,
                ...(s.activity ? { activity: { type: s.activity.type, ...refOf(s) } } : { subplan: { contains: contains(s) } }),
            })),
            later: (a.later ?? []).slice(0, 40).map((s) => ({ title: clip(s.title, 600), ...refOf(s) })),
            assessment: {
                outcome: a.attempt.outcome, score: a.attempt.score, criterion: clip(a.step.activity.criterion, 600),
                items: a.attempt.answers.slice(0, 12).map((x) => ({
                    question: clip(x.question, 1200), feedback: clip(x.feedback, 1200), score: x.score,
                    concepts: x.concepts.map((c) => c.id).filter((c) => CONCEPT.test(c)).slice(0, 20),
                })),
            },
        },
    };
}

/** At most what the server takes of a very long plan, the assessment and what follows it first. */
function aroundCheckpoint(steps: PlanStep[], checkpoint: string, max = 60): PlanStep[] {
    if (steps.length <= max) return steps;
    const at = Math.max(0, steps.findIndex((s) => s.id === checkpoint));
    const from = Math.min(Math.max(0, at - 10), steps.length - max);
    return steps.slice(from, from + max);
}

export type RevisionReply =
    | { kind: 'revision'; rationale: string; ops: RevisionOp[] }
    | { kind: 'none'; why: string }
    | { kind: 'reason'; reason: string };

/** The proposed changes, checked against `plan` and with their new steps built. Malformed ones are dropped. */
export function readRevisionReply(raw: unknown, plan: LearningPlan, objectives: PlanObjective[], at: number, newId: () => string): RevisionReply {
    const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    if (typeof r.no_change === 'string') return { kind: 'none', why: text(r.no_change) };
    const rev = r.revision as Record<string, unknown> | undefined;
    if (!rev || typeof rev !== 'object') return { kind: 'reason', reason: text(r.reason) || 'No change came back.' };
    const byId = new Map(plan.steps.map((s) => [s.id, s]));
    const known = new Set(objectives.map((o) => o.id));
    const ops: RevisionOp[] = [];
    for (const v of Array.isArray(rev.ops) ? rev.ops.slice(0, MAX_OPS) : []) {
        const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
        const why = text(o.why), step = byId.get(String(o.step ?? '')), after = byId.get(String(o.after ?? ''));
        const planned = o.op === 'insert' || o.op === 'replace' ? readStep(o.new) : null;
        const made = planned && makeStep(planned, plan.target.origin, at, newId, (key) => (known.has(key) ? key : undefined));
        if (o.op === 'insert' && made && after) ops.push({ op: 'insert', after: after.id, new: made, title: made.title, why: why || made.why });
        else if (o.op === 'replace' && made && step) ops.push({ op: 'replace', step: step.id, new: made, title: step.title, why });
        else if (o.op === 'remove' && step) ops.push({ op: 'remove', step: step.id, title: step.title, why });
        else if (o.op === 'move' && step && after && step !== after) ops.push({ op: 'move', step: step.id, after: after.id, title: step.title, why });
    }
    return ops.length ? { kind: 'revision', rationale: text(rev.rationale, 1200), ops }
        : { kind: 'reason', reason: 'The change that came back could not be used.' };
}

export function newRevision(reply: Extract<RevisionReply, { kind: 'revision' }>, checkpoint: string, attempt: string, at: number, newId: () => string): PlanRevision {
    return { id: newId(), at, checkpoint, attempt, rationale: reply.rationale, ops: reply.ops, status: 'proposed' };
}
