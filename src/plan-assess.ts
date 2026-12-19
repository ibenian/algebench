// ============================================================
// plan-assess.ts — What the learner has shown: assessments, objectives, and
// the plan changes an assessment may lead to. Pure, like plan-core.ts, whose
// model it works on: every function returns an edited copy.
//
// - An assessment step collects judged answers in a `run`; the last one turns
//   the run into an `attempt`, with an outcome. Attempts are history: kept,
//   never rewritten.
// - An objective's standing comes only from attempts. Walking the plan to its
//   end says nothing about it.
// - A revision (proposed by the learning_plan expert) changes only steps after
//   the assessment that are not started. Everything behind is left as it is,
//   and every step it keeps keeps its id. It is checked again when accepted:
//   the plan may have moved on since it was proposed.
//
// How well the learner knows a CONCEPT is not stored here: that is the Concept
// Progress Index (notebook/progress.ts), which the notebook and the chat quiz
// already update for the same answers.
// ============================================================

import type {
    AssessedAnswer, AssessmentAttempt, AssessmentOutcome, AssessmentStep, LearningPlan, PlanObjective, PlanRevision,
    PlanStep, RevisionOp,
} from '/plan-core.js';
import { isAssessment, nestedPlan } from '/plan-core.js';

/** An assessment is passed from here on, and partly there from `PARTIAL_FROM` on. */
export const PASS_FROM = 0.7;
export const PARTIAL_FROM = 0.4;
/** Decided revisions kept per plan (oldest dropped). */
export const REVISIONS_KEPT = 30;

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const mean = (xs: number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
/** Tolerant of rounding: 0.7 made of 0.6 + 0.8 is 0.7. */
const atLeast = (x: number, from: number): boolean => x >= from - 1e-9;

// ----- finding a plan in the saved ones -----

/** `record` (a saved plan) with the plan `planId` in it edited, or null when it isn't in there or `edit` refuses (false). */
export function editPlanIn(record: LearningPlan, planId: string, now: number, edit: (p: LearningPlan) => boolean | void): LearningPlan | null {
    const copy = clone(record);
    const find = (p: LearningPlan): LearningPlan | null => {
        if (p.id === planId) return p;
        for (const s of p.steps) { const nested = nestedPlan(s), hit = nested && find(nested); if (hit) return hit; }
        return null;
    };
    const plan = find(copy);
    if (!plan || edit(plan) === false) return null;
    plan.updatedAt = now;
    copy.updatedAt = now;
    return copy;
}

/** Every assessment step of `plan` and the plans nested in it, with the plan that holds it. */
export function assessments(plan: LearningPlan): { plan: LearningPlan; step: AssessmentStep }[] {
    return plan.steps.flatMap((step) => {
        if (isAssessment(step)) return [{ plan, step }];
        const nested = nestedPlan(step);
        return nested ? assessments(nested) : [];
    });
}

/** The steps not started yet after `planId`'s place in the plans around it, sub-plans opened up: what comes next anyway. */
export function aheadOutside(record: LearningPlan, planId: string): PlanStep[] {
    const open = (s: PlanStep): PlanStep[] => (nestedPlan(s)?.steps.flatMap(open) ?? [s]).filter((x) => x.state === 'todo');
    const walk = (p: LearningPlan): PlanStep[] | null => {
        if (p.id === planId) return [];
        for (const [i, s] of p.steps.entries()) {
            const nested = nestedPlan(s), inside = nested ? walk(nested) : null;
            if (inside) return [...inside, ...p.steps.slice(i + 1).flatMap(open)];
        }
        return null;
    };
    return walk(record) ?? [];
}

// ----- doing an assessment -----

/** How the answers went: their mean, except that a concept got mostly wrong is never passed over by the others. */
export function judge(answers: AssessedAnswer[]): { score: number; outcome: AssessmentOutcome; weak: string[] } {
    const score = mean(answers.map((a) => a.score));
    const by = new Map<string, number[]>();
    for (const a of answers) for (const c of a.concepts) by.set(c.id, [...(by.get(c.id) ?? []), c.score]);
    const standing = [...by].map(([id, xs]) => ({ id, score: mean(xs) })).sort((a, b) => a.score - b.score);
    const weak = standing.filter((c) => !atLeast(c.score, PASS_FROM)).map((c) => c.id);
    const gap = standing.some((c) => !atLeast(c.score, PARTIAL_FROM));
    const outcome: AssessmentOutcome = atLeast(score, PASS_FROM) && !gap ? 'passed' : atLeast(score, PARTIAL_FROM) ? 'partial' : 'failed';
    return { score, outcome, weak };
}

/** `step` with those of its activity's fields changed. */
export function withActivity(step: AssessmentStep, change: Partial<AssessmentStep['activity']>): AssessmentStep {
    const copy = clone(step);
    return { ...copy, activity: { ...copy.activity, ...change } };
}

/** Start the assessment (again): earlier attempts stay. */
export function startRun(step: AssessmentStep, now: number): AssessmentStep {
    return withActivity(step, { run: { startedAt: now, cells: [], answers: [] } });
}

/** One more answer. The last one closes the run into an attempt; an answer already counted (or no run) changes nothing. */
export function addAnswer(step: AssessmentStep, answer: AssessedAnswer, now: number, newId: () => string): { step: AssessmentStep; attempt: AssessmentAttempt | null } {
    const run = step.activity.run;
    if (!run || run.answers.some((a) => a.key === answer.key)) return { step, attempt: null };
    const next = clone(step);
    const answers = [...run.answers, clone(answer)];
    if (answers.length < step.activity.questions) {
        next.activity.run = { ...run, answers };
        return { step: next, attempt: null };
    }
    const { score, outcome } = judge(answers);
    const attempt: AssessmentAttempt = { id: newId(), at: now, score, outcome, answers };
    delete next.activity.run;
    next.activity.attempts = [...next.activity.attempts, attempt];
    // Passed: the step is done. Otherwise it was gone through (passed by before, done now), and can be tried again.
    if (outcome === 'passed') next.state = 'done';
    else if (next.state === 'skipped' || next.state === 'todo') next.state = 'visited';
    return { step: next, attempt };
}

// ----- objectives -----

export type ObjectiveStanding = 'shown' | 'partly' | 'not yet' | 'not assessed';

/**
 * Where the learner stands on each of the plan's objectives: its latest
 * assessment decides (a learner who struggled, then got it, has got it).
 */
export function objectiveStandings(plan: LearningPlan): { objective: PlanObjective; standing: ObjectiveStanding }[] {
    const latest = new Map<string, AssessmentAttempt>();
    for (const { step } of assessments(plan)) {
        for (const a of step.activity.attempts) for (const id of step.objectives ?? []) {
            const cur = latest.get(id);
            if (!cur || a.at >= cur.at) latest.set(id, a);
        }
    }
    const of: Record<AssessmentOutcome, ObjectiveStanding> = { passed: 'shown', partial: 'partly', failed: 'not yet' };
    return (plan.objectives ?? []).map((objective) => {
        const a = latest.get(objective.id);
        return { objective, standing: a ? of[a.outcome] : 'not assessed' };
    });
}

// ----- revisions -----

/** The steps a revision may change: after the checkpoint, and not started. */
export function pendingAfter(plan: LearningPlan, checkpoint: string): PlanStep[] {
    const at = plan.steps.findIndex((s) => s.id === checkpoint);
    return at < 0 ? [] : plan.steps.slice(at + 1).filter((s) => s.state === 'todo');
}

export const proposedRevision = (plan: LearningPlan): PlanRevision | undefined => plan.revisions?.find((r) => r.status === 'proposed');

/** The plan with `rev` waiting for the learner's answer. A newer proposal replaces one still waiting: it was about less. */
export function propose(plan: LearningPlan, rev: PlanRevision): LearningPlan {
    return { ...plan, revisions: [...(plan.revisions ?? []).filter((r) => r.status !== 'proposed'), rev] };
}

/** The steps the ops lead to, or why they can't be applied to `plan` as it is now. */
export function revisedSteps(plan: LearningPlan, checkpoint: string, ops: RevisionOp[]): { steps: PlanStep[] } | { error: string } {
    const at = plan.steps.findIndex((s) => s.id === checkpoint);
    if (at < 0) return { error: 'the assessment it follows is no longer in the plan' };
    const head = plan.steps.slice(0, at + 1);
    let rest = plan.steps.slice(at + 1);
    const pending = new Set(pendingAfter(plan, checkpoint).map((s) => s.id));
    const ids = new Set(plan.steps.map((s) => s.id));
    /** Where a step now is, by the id the ops know it by; and the last step put after it, so inserts keep their order. */
    const now = new Map<string, string>();
    const tail = new Map<string, string>();
    const place = (id: string) => now.get(id) ?? id;
    const putAfter = (after: string, step: PlanStep): boolean => {
        let i = -1;   // right after the checkpoint
        const anchor = place(tail.get(after) ?? after);
        if (anchor !== checkpoint) {
            i = rest.findIndex((s) => s.id === anchor);
            if (i < 0) return false;
        }
        rest = [...rest.slice(0, i + 1), step, ...rest.slice(i + 1)];
        tail.set(after, step.id);
        return true;
    };
    for (const o of ops) {
        if (o.op !== 'insert' && !(pending.has(o.step) && rest.some((s) => s.id === o.step))) return { error: `“${o.title}” has been started or is no longer in the plan` };
        if (o.op === 'insert' || o.op === 'replace') {
            if (!o.new) return { error: `“${o.title}” has nothing to add` };
            if (ids.has(o.new.id)) return { error: `“${o.title}” is already in the plan` };
            ids.add(o.new.id);
        }
        if (o.op === 'insert') {
            if (!putAfter(o.after, clone(o.new!))) return { error: `the step “${o.title}” goes after is no longer in the plan` };   // ! — checked above
        } else if (o.op === 'replace') {
            rest = rest.map((s) => (s.id === o.step ? clone(o.new!) : s));
            now.set(o.step, o.new!.id);
        } else if (o.op === 'remove') {
            rest = rest.filter((s) => s.id !== o.step);
        } else {
            const step = rest.find((s) => s.id === o.step)!;   // ! — checked above
            rest = rest.filter((s) => s.id !== o.step);
            if (!putAfter(o.after, step)) return { error: `the step “${o.title}” goes after is no longer in the plan` };
        }
    }
    return { steps: [...head, ...rest] };
}

/** Apply the proposal, or say why the plan no longer fits it (the plan is then untouched). */
export function acceptRevision(plan: LearningPlan, revisionId: string, now: number): { plan: LearningPlan } | { error: string } {
    const rev = plan.revisions?.find((r) => r.id === revisionId && r.status === 'proposed');
    if (!rev) return { error: 'this change has already been decided' };
    const r = revisedSteps(plan, rev.checkpoint, rev.ops);
    if ('error' in r) return r;
    const next = { ...clone(plan), steps: clone(r.steps), updatedAt: now };
    // More to do than when it was finished.
    if (next.status === 'complete') { next.status = 'active'; delete next.completedAt; }
    return { plan: decided(next, rev.id, 'accepted', now) };
}

/** Keep the plan as it is; the proposal stays in its history as turned down. */
export function rejectRevision(plan: LearningPlan, revisionId: string, now: number): LearningPlan {
    return decided(plan, revisionId, 'rejected', now);
}

function decided(plan: LearningPlan, id: string, status: 'accepted' | 'rejected', now: number): LearningPlan {
    const revisions = (plan.revisions ?? []).map((r) => (r.id !== id ? r : {
        ...r, status, decidedAt: now,
        ops: r.ops.map((o) => { const { ...kept } = o; if ('new' in kept) delete kept.new; return kept; }),
    }));
    return { ...plan, revisions: revisions.slice(-REVISIONS_KEPT), updatedAt: now };
}
