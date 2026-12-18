// ============================================================
// activity-chat.ts — Activity Chat: the chat while a learning plan is walked.
//
// A layer of its own over the chat, not one of its modes: Teach, Mentor, Quiz
// and the rest go on and off as they always do, and it stays. It comes on when
// a plan is entered and goes when it is left; its pill is the app's usual one
// (mode-badges.ts, source `plan`), and × turns it off until the plan itself asks the chat
// something (the guide on a step, an activity or an assessment that starts).
//
// With it on, every request carries `runtime.activityChat`, in three parts:
//   plan      the goal, the objectives, the steps and where the learner is
//   history   what they have done so far, and what came of it
//   activity  the current step, and for a visual-learning one its instructions
//             and the visuals made for it
// It is read off the plan at each request, so moving to another step changes it
// with nothing to update, and nothing of the conversation is copied into the plan.
//
// The context builders are pure and tested in Node.
// ============================================================

import { setModes } from '/mode-badges.js';
import { breadcrumb, currentStep, isAssessment, isSubplan, isVisualLearning, stepConcepts, stepKind, stepObjectives } from '/plan-core.js';
import type { LearningPlan, PlanLookup, PlanObjective, PlanStep } from '/plan-core.js';
import type { VisualKind } from '/visual-identity.js';

/** Bounds on what one request carries. The server bounds it again (activity_chat_section, agent_tools.py). */
const MAX_STEPS = 40;
const MAX_HISTORY = 12;
const MAX_VISUALS = 20;

const clip = (s: string | undefined, max: number): string => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** What a visual is, in words; null when its content is gone (another browser, cleared data). */
export type VisualName = (id: string) => { kind: VisualKind; title: string } | null;

export interface ActivityChatContext {
    plan: {
        title: string; goal: string;
        /** The plans the learner is inside, outermost first. */
        path: string[];
        objectives: { text: string; criterion: string }[];
        /** The steps of the plan they are in now. */
        steps: { n: number; title: string; kind: string; state: string; current?: true }[];
        more?: number;
    };
    /** Oldest first. */
    history: { title: string; kind: string; state: string; result?: string; notes?: string }[];
    activity: {
        title: string; kind: string; why: string;
        objectives: string[]; concepts: string[];
        instructions?: string; criterion?: string;
        started?: boolean;
        outcome?: { result: string; summary: string };
        visuals?: { id: string; kind: VisualKind; title: string }[];
        /** Visuals the plan names whose content is no longer here. */
        missingVisuals?: number;
    } | null;
}

/** A concept's name; its id when the graph doesn't know it. */
export type ConceptName = (id: string) => string;

/** Everything done so far in the tree, in plan order. */
function history(plan: LearningPlan, lookup: PlanLookup, seen: Set<string>): ActivityChatContext['history'] {
    if (seen.has(plan.id)) return [];
    seen.add(plan.id);
    return plan.steps.flatMap((s) => {
        if (isSubplan(s)) {
            const sub = 'nested' in s.subplan ? s.subplan.nested : lookup(s.subplan.planId);
            return sub ? history(sub, lookup, seen) : [];
        }
        const base = { title: clip(s.title, 160), kind: stepKind(s), state: s.state };
        if (isAssessment(s)) {
            const last = s.activity.attempts[s.activity.attempts.length - 1];
            if (last) {
                const weak = last.answers.filter((a) => a.score < 0.7).map((a) => clip(a.feedback, 200)).filter(Boolean).slice(0, 3).join(' ');
                return [{ ...base, result: `${last.outcome} (${Math.round(last.score * 100)}%)`, ...(weak ? { notes: weak } : {}) }];
            }
        }
        if (isVisualLearning(s) && s.activity.outcome) {
            return [{ ...base, result: s.activity.outcome.result.replace('_', ' '), notes: clip(s.activity.outcome.summary, 500) }];
        }
        return s.state === 'done' || s.state === 'skipped' ? [base] : [];
    });
}

function planOf(root: LearningPlan, id: string | undefined, lookup: PlanLookup, seen = new Set<string>()): LearningPlan | undefined {
    if (root.id === id) return root;
    if (seen.has(root.id)) return undefined;
    seen.add(root.id);
    for (const s of root.steps) {
        const sub = isSubplan(s) ? ('nested' in s.subplan ? s.subplan.nested : lookup(s.subplan.planId)) : undefined;
        const hit = sub && planOf(sub, id, lookup, seen);
        if (hit) return hit;
    }
    return undefined;
}

function activity(step: PlanStep, objectives: PlanObjective[], visual: VisualName, concept: ConceptName): NonNullable<ActivityChatContext['activity']> {
    const served = new Set(stepObjectives(step));
    const out: NonNullable<ActivityChatContext['activity']> = {
        title: clip(step.title, 200), kind: stepKind(step), why: clip(step.why, 400),
        objectives: objectives.filter((o) => served.has(o.id)).map((o) => clip(o.text, 300)).slice(0, 8),
        concepts: stepConcepts(step).map((c) => clip(concept(c), 100)).slice(0, 12),
    };
    if (!isVisualLearning(step)) return out;
    const a = step.activity;
    const named = a.visuals.map((id) => ({ id, is: visual(id) }));
    const here = named.flatMap(({ id, is }) => (is ? [{ id, kind: is.kind, title: clip(is.title, 160) }] : []));
    return {
        ...out, instructions: clip(a.instructions, 1200), criterion: clip(a.criterion, 600), started: !!a.startedAt,
        ...(a.outcome ? { outcome: { result: a.outcome.result, summary: clip(a.outcome.summary, 500) } } : {}),
        visuals: here.slice(-MAX_VISUALS),
        ...(named.length > here.length ? { missingVisuals: named.length - here.length } : {}),
    };
}

/** The three contexts, for the step the learner is on in `root`; null when it isn't being walked. */
export function activityChatContext(root: LearningPlan, lookup: PlanLookup, visual: VisualName, concept: ConceptName = (id) => id): ActivityChatContext | null {
    const crumbs = breadcrumb(root, lookup), last = crumbs[crumbs.length - 1], step = currentStep(root, lookup);
    if (!last || !step) return null;
    const inner = planOf(root, last.planId, lookup) ?? root;
    const objectives = inner === root ? root.objectives ?? [] : [...(root.objectives ?? []), ...(inner.objectives ?? [])];
    // A very long plan: what is around the learner.
    const from = Math.min(Math.max(0, last.stepNumber - 1 - MAX_STEPS / 2), Math.max(0, inner.steps.length - MAX_STEPS));
    const steps = inner.steps.slice(from, from + MAX_STEPS);
    return {
        plan: {
            title: clip(root.title, 200), goal: clip(root.target.text, 500), path: crumbs.map((c) => clip(c.title, 120)),
            objectives: (root.objectives ?? []).slice(0, 8).map((o) => ({ text: clip(o.text, 300), criterion: clip(o.criterion, 300) })),
            steps: steps.map((s, i) => ({ n: from + i + 1, title: clip(s.title, 120), kind: stepKind(s), state: s.state, ...(s.id === step.id ? { current: true as const } : {}) })),
            ...(inner.steps.length > steps.length ? { more: inner.steps.length - steps.length } : {}),
        },
        history: history(root, lookup, new Set()).slice(-MAX_HISTORY),
        activity: activity(step, objectives, visual, concept),
    };
}

// ----- the layer -----

/** The chat's own mode, for putting it back when the plan is left (chat.ts gives it). */
export interface ChatModeKeeper<M = unknown> { now(): M | null; restore(mode: M | null): void }

interface KeyStore { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
export const ACTIVITY_CHAT_KEY = 'algebench.activityChat';

/** The walk the layer is on for: `off` once its × was clicked; `before`, the chat's mode when the plan was entered. */
interface Kept { plan: string; off?: true; before: unknown }

export interface ActivityChat {
    /** The plan being walked (null: none): turns the layer on, keeps its pill, and takes it away. */
    follow(walk: { plan: string; title: string; step: string } | null): void;
    on(): boolean;
    /** On again after its ×: the plan asks the chat something (the guide, an activity, an assessment). */
    wake(): void;
}

/**
 * `store` is the tab's: a reload in the middle of a walk keeps what × and the mode before were. Leaving the plan puts
 * the chat's own mode back as it was when the plan was entered, whatever was turned on inside it.
 */
export function createActivityChat(deps: { modes: ChatModeKeeper; store: KeyStore | null; badges?: typeof setModes; changed?: () => void }): ActivityChat {
    const { modes, store } = deps, badges = deps.badges ?? setModes;
    const read = (): Kept | null => {
        try {
            const v = JSON.parse(store?.getItem(ACTIVITY_CHAT_KEY) ?? 'null') as Partial<Kept> | null;
            return v && typeof v.plan === 'string' ? { plan: v.plan, before: v.before ?? null, ...(v.off ? { off: true as const } : {}) } : null;
        } catch { return null; }
    };
    let kept: Kept | null = read(), showing = false, walking: { title: string; step: string } | null = null;
    const keep = (k: Kept | null): void => {
        kept = k;
        try { if (k) store?.setItem(ACTIVITY_CHAT_KEY, JSON.stringify(k)); else store?.removeItem(ACTIVITY_CHAT_KEY); } catch { /* until the reload */ }
    };
    const paint = (walk: { title: string; step: string } | null): void => {
        showing = !!walk;
        badges('plan', walk ? [{
            icon: '🗂️', label: 'Activity Chat',
            title: `Activity Chat: the tutor follows your learning plan “${walk.title}”. Now on: ${walk.step}. × turns it off until the plan asks the chat again (a new step, an activity, a quiz).`,
            end: () => { if (kept) keep({ ...kept, off: true }); paint(null); deps.changed?.(); },
        }] : []);
    };
    return {
        follow(walk) {
            walking = walk;
            if (!walk) {
                if (kept) { const before = kept.before; keep(null); modes.restore(before); }
                if (showing) paint(null);
                return;
            }
            // Another plan straight after this one: the mode to go back to is still the one before both.
            if (!kept) keep({ plan: walk.plan, before: modes.now() });
            else if (kept.plan !== walk.plan) keep({ plan: walk.plan, before: kept.before });
            paint(kept!.off ? null : walk);   // `!` — kept just above
        },
        on: () => showing,
        wake() {
            if (!kept?.off || !walking) return;
            keep({ plan: kept.plan, before: kept.before });
            paint(walking);
        },
    };
}

// ----- what the chat asks of the plan (plan-ui.ts sets it) -----

export interface ActivitySource {
    /** The three contexts; null with the layer off. */
    context(): ActivityChatContext | null;
    /** The step the learner is on: whether they moved on while something was being made. Empty off the plan. */
    step(): string;
    /** What a visual made now is for, for the experts that make it; empty outside a visual-learning activity. */
    about(): string;
    /** The tutor's reading of how the activity went. Ignored when none is under way. */
    finish(result: unknown, summary: unknown): void;
    /** The plan asks the chat something: the layer comes back on, if a plan is walked and its × had turned it off. */
    wake(): void;
}
let source: ActivitySource = { context: () => null, step: () => '', about: () => '', finish: () => undefined, wake: () => undefined };
export const setActivitySource = (s: ActivitySource): void => { source = s; };
export const activitySource = (): ActivitySource => source;
