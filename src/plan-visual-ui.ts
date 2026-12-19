// ============================================================
// plan-visual-ui.ts — Doing a plan's visual-learning activities.
//
// The learner starts one from its card; the tutor then runs it in the chat,
// from the activity's context (activity-chat.ts), with the tools it has in any
// conversation: `visuals` to make, show and compare, and the presenter to point
// and draw. What is made while it runs is kept by id: the content in this
// browser's visual store, the id in the activity.
//
// Two things are kept apart. The tutor's `finish_activity` records how far the
// learner got. Going on is the learner's: Forward, whenever they like. Neither
// counts as an assessment or toward mastery.
// ============================================================

import { openChatPanel } from '/labels.js';
import { button, el, elMath } from '/plan-dom.js';
import { editPlanIn } from '/plan-assess.js';
import { isVisualLearning, nestedPlan } from '/plan-core.js';
import type { ActivityOutcome, LearningPlan, PlanStep, VisualLearningActivity, VisualLearningStep } from '/plan-core.js';
import { resolveVisual } from '/visual-resolver.js';
import { generatedVisual, setVisualKeeper, visualIdOf } from '/visual-identity.js';
import type { VisualContent, VisualKind } from '/visual-identity.js';
import { visualStore } from '/visual-store.js';
import { showVisuals } from '/visual-tools.js';

export interface VisualHost {
    plans: () => Iterable<LearningPlan>;
    save: (record: LearningPlan) => void;
    render: () => void;
    notice: (text: string) => void;
    /** The step the learner is on. */
    current: () => PlanStep | null;
    /** The tutor takes over: the guide stops, and Activity Chat is on. */
    takeOver: () => void;
    /** The activity was started (or gone on with): `turn` is the tutor's answer to that. */
    begun: (stepId: string, turn: Promise<unknown>) => void;
}
let host: VisualHost;

/** What each visual an activity names is, as far as it is known here; null: its content is gone. */
const names = new Map<string, { kind: VisualKind; title: string } | null>();
const describe = (kind: VisualKind, c: VisualContent): { kind: VisualKind; title: string } =>
    ({ kind, title: String(c.title ?? (kind === 'animation' ? 'Animation' : 'Illustration')) });

export function visualName(id: string): { kind: VisualKind; title: string } | null {
    const made = generatedVisual(id);
    return made ? describe(made.kind, made.content) : names.get(id) ?? null;
}

/** Look up the visuals of a step the learner came to, for its card and the tutor. */
export async function learnVisuals(step: PlanStep | null): Promise<void> {
    if (!isVisualLearning(step)) return;
    const unknown = step.activity.visuals.filter((id) => !names.has(id) && !generatedVisual(id));
    if (!unknown.length) return;
    await Promise.all(unknown.map(async (id) => { const v = await resolveVisual(id).catch(() => null); names.set(id, v ? describe(v.kind, v.content) : null); }));
    host.render();
}

export function setupVisualLearning(h: VisualHost): void {
    host = h;
    // Whatever is made while an activity runs is the activity's, whoever asked: the tutor, the learner's ✦, a walk-through.
    setVisualKeeper(() => {
        const step = running();
        return step ? (kind, content) => void keep(step.id, kind, content) : null;
    });
}

/** The activity under way: the step the learner is on, once started. */
export function running(): VisualLearningStep | null {
    const step = host?.current() ?? null;
    return isVisualLearning(step) && step.activity.startedAt ? step : null;
}

// ----- its record in the plan -----

function inTree(plan: LearningPlan, stepId: string): { plan: LearningPlan; step: VisualLearningStep } | null {
    for (const s of plan.steps) {
        if (s.id === stepId && isVisualLearning(s)) return { plan, step: s };
        const nested = nestedPlan(s), hit = nested && inTree(nested, stepId);
        if (hit) return hit;
    }
    return null;
}

/** Change a step's activity as it is saved now; nothing when the step is gone. */
function update(stepId: string, change: (a: VisualLearningActivity) => VisualLearningActivity): boolean {
    for (const record of host.plans()) {
        const hit = inTree(record, stepId);
        if (!hit) continue;
        const next = editPlanIn(record, hit.plan.id, Date.now(), (p) => {
            p.steps = p.steps.map((s) => (s.id === stepId && isVisualLearning(s) ? { ...s, activity: change(s.activity) } : s));
        });
        if (next) host.save(next);
        return !!next;
    }
    return false;
}

async function keep(stepId: string, kind: VisualKind, content: VisualContent): Promise<void> {
    const id = visualIdOf(content);
    if (!id) return;
    names.set(id, describe(kind, content));
    // The content first: an id in the plan always has something behind it.
    try { await visualStore.save({ id, kind, content, savedAt: Date.now() }); }
    catch (e) { host.notice(`This visual lasts only until the page is reloaded: it couldn't be kept in this browser (${(e as Error).message}).`); }
    // The step deleted meanwhile: nothing names it, so nothing is kept.
    if (!update(stepId, (a) => (a.visuals.includes(id) ? a : { ...a, visuals: [...a.visuals, id] }))) await visualStore.delete([id]).catch(() => undefined);
    host.render();
}

/** Visuals whose plan or step was deleted: gone from the store, unless another plan still names them. */
export function dropVisuals(ids: string[], stillNamed: Set<string>): void {
    const gone = ids.filter((id) => !stillNamed.has(id));
    for (const id of gone) names.delete(id);
    void visualStore.delete(gone).catch(() => undefined);
}

const RESULTS: ReadonlySet<unknown> = new Set<ActivityOutcome['result']>(['met', 'partial', 'not_met']);

/** The tutor's finish_activity. The latest one stands: going on with the activity may change it. */
export function finishActivity(result: unknown, summary: unknown): void {
    const step = running(), r = String(result ?? '').trim().toLowerCase();
    if (!step || !RESULTS.has(r)) return;
    const text = String(summary ?? '').replace(/\s+/g, ' ').trim().slice(0, 600);
    update(step.id, (a) => ({ ...a, outcome: { at: Date.now(), result: r as ActivityOutcome['result'], summary: text } }));
    host.render();
}

// ----- doing it -----

const chatReady = (): boolean => typeof window.sendChatMessage === 'function' && !!window.algebenchChatAvailable?.();

/** Start the activity, or go on with it: its button, and at once when the learner has just asked for it (+ Visual…). */
export function beginVisual(stepId: string): void {
    const step = host.current();
    if (!isVisualLearning(step) || step.id !== stepId) return;
    if (!chatReady()) { host.notice('AI chat is not available here, so this activity cannot be done. You can skip it.'); return; }
    const again = !!step.activity.startedAt;
    if (!again) update(stepId, (a) => ({ ...a, startedAt: Date.now() }));
    host.takeOver();
    host.render();
    openChatPanel();
    const turn = window.sendChatMessage(
        again ? 'Let\'s go on with this activity of my learning plan (the active activity in your context). Pick up from where we were: if its visuals help, show the one we need again.'
            : 'Start this activity of my learning plan now (the active activity in your context), following its instructions.',
        { display: `${again ? 'Continue' : 'Start'}: ${step.title}`, asked: true });
    host.begun(stepId, Promise.resolve(turn));
}

const OUTCOME: Record<ActivityOutcome['result'], [string, string]> = {
    met: ['Got it', 'plan-outcome-passed'], partial: ['Partly there', 'plan-outcome-partial'], not_met: ['Not there yet', 'plan-outcome-failed'],
};

/** The current step's card, when it is a visual-learning activity: its visuals, how it went, and the way in. */
export function visualLearningCard(step: VisualLearningStep): HTMLElement {
    const box = el('div', 'plan-assess plan-visual'), a = step.activity;
    box.appendChild(el('div', 'plan-muted', 'The tutor draws this for you and talks it through in the chat.'));
    if (a.visuals.length) {
        const list = el('div', 'plan-visuals');
        for (const id of a.visuals) {
            const is = visualName(id);
            if (!is) {
                if (names.has(id)) {
                    const gone = el('span', 'plan-visual-gone', 'No longer kept here');
                    gone.title = 'This visual is not in this browser any more. Continue the activity to have a new one made.';
                    list.appendChild(gone);
                }
                continue;
            }
            list.appendChild(button(`${is.kind === 'animation' ? '🎬' : '🖼️'} ${is.title}`, () => void showVisuals([id]).then(([r]) => {
                if (r?.problem) { names.set(id, null); host.notice(`“${is.title}” can't be shown: ${r.problem}.`); }
            }), { cls: 'plan-visual-item', title: `Show this ${is.kind} again` }));
        }
        box.appendChild(list);
    }
    if (a.outcome) {
        const [label, cls] = OUTCOME[a.outcome.result], line = el('div', 'plan-assess-result');
        const tag = el('span', `plan-outcome ${cls}`, label);
        tag.title = 'How the tutor read your answers. It does not count as an assessment.';
        line.appendChild(tag);
        box.appendChild(line);
        if (a.outcome.summary) box.appendChild(elMath('div', 'plan-current-why', a.outcome.summary));
    }
    // Start, until it is started; after that its check question finishes it (Continue, while the tutor talks it through,
    // is the panel's).
    if (!a.startedAt) {
        const row = el('div', 'plan-tools');
        row.appendChild(button('Start', () => beginVisual(step.id), { cls: 'plan-btn-primary', title: 'The tutor starts this activity in the chat' }));
        box.appendChild(row);
    }
    return box;
}
