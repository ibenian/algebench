// ============================================================
// plan-ui.ts — The Learning Plan panel: plan list, step list, navigator.
//
// A floating dockable panel opened from the toolbar's "Plan" button. It shows
// every saved plan (continue / complete / delete / export, import, new), and
// for the plan being walked: a breadcrumb through its sub-plans, the current
// step and why it's there, the navigator (Back, Forward, Enter, Return) and
// the step list of the innermost plan.
//
// All plan logic is in plan-core.ts; storage in plan-store.ts. This module
// renders, turns clicks into navigator actions, saves what they changed, and
// drives the app to the view they return. Nothing here navigates on its own:
// the learner explores freely, and the plan only remembers where they are.
// Design: docs/proposals/learning-plan-proposal.md
// ============================================================

import { state } from '/state.js';
import { applyViewState, captureViewState, currentBuiltin } from '/view-state-bridge.js';
import { builtinLessonTitle } from '/ui.js';
import { pushView, replaceView } from '/nav-history.js';
import { chatModeKeeper, suppressChatWelcome } from '/chat.js';
import { activityChatContext, createActivityChat, setActivitySource } from '/activity-chat.js';
import { beginVisual, dropVisuals, finishActivity, learnVisuals, running, setupVisualLearning, visualLearningCard, visualName } from '/plan-visual-ui.js';
import { illustrationsShown, showIllustrations } from '/code-panel.js';
import { JUDGED_EVENT, activeNotebook, busyOps, conceptLabel, nextQuestion, showNotebook } from '/notebook/ops.js';
import { openQuestion, questionGone, questionRows, questionToAsk } from '/plan-questions.js';
import type { JudgedAnswer } from '/notebook/ops.js';
import { PASS_FROM, editPlanIn } from '/plan-assess.js';
import { presenterOn, presenting, stopPresenting } from '/presenter.js';
import { createDockablePanel } from '/dockable-panel.js';
import type { DockablePanel } from '/dockable-panel.js';
import { makeAiAskButton, openChatPanel, renderMarkdown } from '/labels.js';
import { getActiveGlossary, glossaryTermName, resolveGlossaryKey } from '/glossary-core.js';
import { button, el, elHtml, elMath, quoted, QUOTED_NOTE } from '/plan-dom.js';
import { assessmentCard, chatQuizLost, objectivesSection, objectivesSummary, proposalCard, resumeChatQuiz, setupAssessments, startAssessment } from '/plan-assess-ui.js';
import { fetchLearningContext } from '/learning-context.js';
import { showJson } from '/json-browser.js';
import { BRACES_ICON, PLAN_ICON, SPEAKER_SVG, WINDOW_CLOSE_ICON, WINDOW_DOCK_ICON, WINDOW_FULLSCREEN_ICON, WINDOW_POPUP_ICON } from '/icons.js';
import {
    back, breadcrumb, currentStep, enter, exportPlans, forward, forwardLesson, jumpTo, markComplete,
    hasPlace, leaveDeletedPlan, MAX_PLAN_DEPTH, mergeImport, parsePlanFile, viewShowsCurrentStep, PLAN_SCHEMA_VERSION, restartPlan, progress, recordView, refToView, reopen, returnUp,
    contentKind, isAssessment, isCheckable, isExplain, isSubplan, isVisualLearning, learnerVisualStep, nestedPlan, planVisuals, resumeView, startPlan, stepById, stepKind, stepRef, viewMatchesRef,
} from '/plan-core.js';
import type {
    CheckStep, ContentKind, ContentRef, ExplainStep, LearningPlan, NavResult, PlanLookup, PlanStep, SubplanStep,
} from '/plan-core.js';
import { createPlanStore, getActivePlanId, setActivePlanId } from '/plan-store.js';
import { PLAN_EXPERT, PLAN_REQUEST_EVENT, PLAN_TIMEOUT_MS, planFromReply, planRequest, readPlanReply, whereFromView } from '/plan-request.js';
import type { Clarification, PlanReply } from '/plan-request.js';
import { invokeExpert } from '/expert-client.js';
import { parseViewState, serializeViewState } from '/view-state.js';
import type { ViewState } from '/view-state.js';

/** Navigator icons: one stroke family, so every arrow sits on the same line. */
const svg = (d: string): string =>
    '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" ' +
    `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const ICON_BACK = svg('M15 18l-6-6 6-6');
const ICON_FORWARD = svg('M9 18l6-6-6-6');
const ICON_ENTER = svg('M7 7l10 10M17 9v8H9');
const ICON_OPEN = svg('M7 17L17 7M8 7h9v9');
const ICON_FINISH = svg('M5 12.5l4.5 4.5L19 7.5');
const ICON_CLOSE = svg('M6 6l12 12M18 6L6 18');
const ICON_RESTART = svg('M3 12a9 9 0 1 0 3-6.7M3 4v5h5');
const ICON_RETURN = svg('M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11');
const ICON_COLLAPSE = svg('M6 9l6 6 6-6');
const ICON_PLUS = svg('M12 5v14M5 12h14');
const ICON_IMPORT = svg('M12 20V8M7 13l5-5 5 5M5 4h14');
const ICON_EXPORT = svg('M12 4v12M7 11l5 5 5-5M5 20h14');
const ICON_TRASH = svg('M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13');
const ICON_SPARK = svg('M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z');
const ICON_EXPAND = svg('M6 15l6-6 6 6');

const store = createPlanStore();
const plans = new Map<string, LearningPlan>();
const lookup: PlanLookup = (id) => plans.get(id);

/**
 * The panel's DOM handles, kept apart from `ui`: `ui` holds plan ids and text
 * (some from imported files), and DOM elements stored on the same object would
 * be indistinguishable from that data to static analysis.
 */
const dom = {
    panel: null as DockablePanel | null,
    body: null as HTMLElement | null,
    btn: null as HTMLButtonElement | null,
    /** The docked host at the bottom of the right-hand panel, while the plan is shown there. */
    dockEl: null as HTMLElement | null,
};

const ui = {
    /** The plan being walked (outermost record), or null. */
    activeId: null as string | null,
    /** 'walk' shows the active plan; 'list' shows every plan. */
    mode: 'list' as 'walk' | 'list',
    /** False once the learner has wandered off the current step. */
    onStep: true,
    /** The step the plan could not take the learner to, and what was missing: they may skip it. */
    unreached: null as null | { step: string; missing: 'lesson' | 'step' },
    /** The lesson the plan took the learner out of since the guide last spoke, so it can say they moved. */
    movedFrom: null as string | null,
    /** Set by Forward on the last step: offer "mark plan complete". */
    finished: false,
    notice: '' as string,
    storageError: '' as string,
    /** AI guide: when a new step is shown, ask the AI about it and let it speak. On by default; remembered. */
    guide: true,
    /** The step the guide last spoke about (`planId:stepId`), so it asks once per step. */
    guidedKey: '' as string,
    /** The guide's question is out and the reply hasn't arrived: shown in the step card. */
    guideThinking: false,
    /** The step whose introduction is under way (the guide's, or a visual activity's first talk): Continue skips it. */
    introducing: null as string | null,
    /**
     * Set when the learner has just come back out of a sub-plan (Finish on its
     * last step, or Return): the guide then re-orients them in the parent plan
     * instead of explaining the sub-plan step again. Consumed by the next ask.
     */
    returnedFrom: null as null | { title: string; finished: boolean },
    /** Docked at the bottom of the Doc tab instead of floating; remembered. */
    docked: false,
    /** Floating, filling the window (the Knowledge Graph's fullscreen); not kept: the plan opens compact again. */
    fullscreen: false,
    /** Docked and folded down to its header; remembered. */
    dockCollapsed: false,
    /** The step list, walking a plan: folded away, and the height the learner gave it (null: natural); remembered. */
    stepsCollapsed: false,
    stepsHeight: null as number | null,
    /** True while the plan itself is navigating: its own jumps are not the learner moving. */
    driving: false,
    /**
     * True until the page's first scene has loaded and settled. Loading the
     * URL isn't the learner moving: a reload must not move the plan (the URL
     * shows where the app was, which for a sub-plan step is some other step)
     * or set the guide talking. See planBootDone().
     */
    booting: true,
    /** An open inline title form (no prompt(): embedded browsers block it). */
    asking: null as null | { label: string; value: string; submit: (title: string) => void; ok: string },
    /** A plan whose Delete was clicked once and now asks to be clicked again. */
    confirmDelete: null as string | null,
    /** Likewise for Restart, which wipes the plan's progress. */
    confirmRestart: null as string | null,
    /** What the AI planner is working on, while a request is out. */
    planning: null as string | null,
    /** The plan's objectives unfolded, in the walk view. */
    showObjectives: false,
    /** The plans list's search text and status filter. */
    listQuery: '' as string,
    listFilter: 'all' as 'all' | 'progress' | 'new' | 'complete',
    /** A plan the AI made, shown for the learner to start, keep or discard; not saved yet. */
    preview: null as null | { plan: LearningPlan; caveat: string },
};

// ----- persistence -----

async function reloadPlans(): Promise<void> {
    try {
        const all = await store.list();
        plans.clear();
        for (const p of all) plans.set(p.id, p);
        ui.storageError = '';
    } catch (e) {
        ui.storageError = `Plans can't be saved in this browser (${(e as Error).message}).`;
    }
}

function persist(changed: LearningPlan[]): void {
    for (const p of changed) plans.set(p.id, p);
    if (!changed.length) return;
    followWalk();
    store.save(changed).catch((e: Error) => { ui.storageError = `Couldn't save: ${e.message}`; render(); });
}

function active(): LearningPlan | null {
    return ui.activeId ? plans.get(ui.activeId) ?? null : null;
}

/** Activity Chat, for as long as a plan is being walked (activity-chat.ts). */
const activityChat = createActivityChat({
    modes: chatModeKeeper,
    store: ((): Storage | null => { try { return window.sessionStorage; } catch { return null; } })(),
    changed: () => window.algebenchRefreshPromptContext?.('activity-chat'),
});

/** The step the walk was last seen on. */
let walkedStep = '';
/** The walk moved, started or ended: the chat follows it. */
function followWalk(): void {
    const root = active(), step = root?.nav ? currentStep(root, lookup) : null;
    activityChat.follow(root && step ? { plan: root.id, title: root.title, step: step.title } : null);
    if ((step?.id ?? '') === walkedStep) return;
    const left = walkedStep;
    walkedStep = step?.id ?? '';
    // An introduction is of the step it was for.
    if (ui.introducing && ui.introducing !== walkedStep) ui.introducing = null;
    // The tutor's illustrations were about the step left; they stay in its card.
    if (left && illustrationsShown().length) showIllustrations([]);
    void learnVisuals(step);
    // A visual activity already gone through (before a reload, or left and come back to) without its check question:
    // the question comes once nothing is said or shown.
    if (isVisualLearning(step) && step.activity.startedAt && !step.activity.check) checkWhenQuiet(step.id);
}

/** Every visual some saved plan names. */
const namedVisuals = (): Set<string> => new Set([...plans.values()].flatMap(planVisuals));

function setActive(id: string | null): void {
    ui.activeId = id;
    setActivePlanId(id);
    ui.finished = false;
    ui.onStep = true;
    ui.unreached = null;
    ui.movedFrom = null;
    followWalk();
}

// ----- driving the app -----

/**
 * Go to a view the plan recorded: apply it, make Back work, and say so if the
 * app could not get there (a moved step, a lesson that no longer loads).
 */
/** Navigations run one at a time, in order; one superseded while queued is skipped. */
let navQueue: Promise<void> = Promise.resolve();
let navSeq = 0;
/** The latest navigation that finished, and whether it got where it was going. */
let navLanded = { seq: 0, ok: true };
/**
 * captureViewState, with the proof counted open only if the side panel that
 * holds it is shown — `pp`/Chat are reported even when the whole panel is
 * hidden. Used wherever the plan asks what the learner can see.
 */
function seenView(opts?: { includeCamera?: boolean }): ViewState {
    const v = captureViewState(opts);
    if (v.pp && document.getElementById('explanation-panel')?.classList.contains('hidden')) delete v.pp;
    return v;
}

/** Where the plan last put the learner (location only, no camera), until they move elsewhere. */
let landedAt: string | null = null;
const locationKey = (v: ViewState): string => serializeViewState({ ...v, cam: undefined });
/** The place in the lesson last seen, without what is open around it: opening the chat or the notebook is not going anywhere. */
let placeSeen: string | null = null;
const placeKey = (v: ViewState): string => JSON.stringify([v.builtin, v.sc, v.st, v.pf, v.ps]);

function go(view: ViewState | null, expect?: ContentRef): Promise<void> {
    if (!view) return Promise.resolve();
    const seq = ++navSeq;
    ui.driving = true;
    navQueue = navQueue.then(() => (seq === navSeq ? navigate(view, expect, seq) : undefined));
    return navQueue;
}

async function navigate(view: ViewState, expect: ContentRef | undefined, seq: number): Promise<void> {
    ui.driving = true;
    let ok = true;
    const from = currentBuiltin(), step = active() ? currentStep(active()!, lookup)?.id : undefined;
    // The guide explains the step it lands on; don't let the Chat tab's
    // welcome (fired when a proof step opens Chat) talk over it.
    if (ui.guide) suppressChatWelcome();
    try {
        // A new history entry for the destination first: applyViewState rewrites
        // the *current* entry, so pushing afterwards would overwrite the view
        // the learner left and leave Back landing on the same step.
        // History entries never carry the camera (nav-history.ts: Back/Forward
        // must not jump the viewport); the full recorded view is applied below.
        pushView({ ...view, cam: undefined, cv: undefined, proj: undefined, oz: undefined });
        // A proof destination off the Math page lives in the side panel's Chat
        // tab: selecting the tab doesn't reveal a closed side panel, so open it.
        // Only when the recorded view selects Chat: a scene step can record `pp`
        // with its proof hidden behind Doc (proof steps resume with Chat set).
        if (view.pp && view.panel === 'chat' && view.view !== 'math') openChatPanel();
        await applyViewState(view);   // exactly as recorded, like opening its share link
        const here = currentBuiltin();
        const noLesson = !!view.builtin && here !== view.builtin;
        // The lesson before is still open: the address must say so, or a view added from here would name the wrong one.
        if (noLesson && here && seq === navSeq) replaceView({ ...captureViewState(), builtin: here });
        ok = !noLesson && (!expect || viewMatchesRef(seenView(), expect));
        if (seq === navSeq) ui.unreached = ok || !expect || !step ? null : { step, missing: noLesson ? 'lesson' : 'step' };
        if (!ok && !expect) ui.notice = noLesson ? 'That lesson could not be opened.' : '';
        if (ok && from && here && from !== here) ui.movedFrom ??= from;
    } catch (e) {
        ui.notice = `Could not open that step (${(e as Error).message}).`;
        ok = false;
    } finally {
        if (seq === navSeq) { landedAt = locationKey(captureViewState()); placeSeen = placeKey(captureViewState()); }
        // apply() assumed the learner lands on the step; when they didn't (and
        // no newer navigation has taken over), they're off it — "Back to step"
        // is offered and Forward waits.
        if (!ok && seq === navSeq) ui.onStep = false;
        navLanded = { seq, ok };
        // Past the follow debounce, so the events this jump fired are ignored —
        // unless another navigation has started since, which owns the flag now.
        setTimeout(() => { if (seq === navSeq) ui.driving = false; }, 600);
    }
    render();
}

/**
 * Save a navigator result and go where it says. Where it lands is checked
 * against the step the plan is on *after* the move — taken from the saved
 * result, never from the caller, so Back is compared with the step it goes
 * to (not the one it left) and Forward / Enter / Start are checked too.
 * A Return lands where the learner entered the sub-plan, not on a step, so
 * there is nothing to check (the parent rests on its sub-plan step).
 */
function apply(r: NavResult): void {
    if (r.error) { ui.notice = r.error; ui.returnedFrom = null; render(); return; }
    ui.notice = '';
    ui.finished = !!r.finished;
    persist(r.changed);   // updates `plans` synchronously, so active() is the result
    ui.onStep = true;
    render();
    const root = active();
    // The guide speaks once the latest navigation has landed — its question
    // carries the chat's view of the screen, which must be the destination,
    // not the scene being left. A superseded navigation (a newer one queued
    // behind it) or one that failed doesn't start it.
    void go(r.go, r.go && root ? refOfCurrent(root) : undefined).then(() => {
        if (!r.go || (navLanded.seq === navSeq && navLanded.ok)) maybeGuide();
    });
}

/** Make a step of another lesson the current one without opening it: that replaces the whole lesson on screen, so the learner asks for it. */
function select(root: LearningPlan, stepId: string): void {
    const r = jumpTo(root, lookup, stepId, now(), { open: false });
    ui.notice = r.error ?? '';
    if (!r.error) { ui.finished = false; ui.onStep = false; persist(r.changed); }
    render();
}

function refOfCurrent(p: LearningPlan): ContentRef | undefined {
    const s = currentStep(p, lookup);
    return isExplain(s) ? s.activity.ref : undefined;
}

const now = (): number => Date.now();

// ----- the learner's current view as plan content -----

/** The current view as a content step, or null when it can't be referenced
 *  (an uploaded lesson, or a view with no scene id to point at). */
function stepFromCurrentView(): ExplainStep | null {
    // The step's view is exactly what "Copy shareable link" would encode now
    // (camera included): the same state, through the same serializer.
    const vs = parseViewState(serializeViewState(captureViewState({ includeCamera: true })));
    if (!vs.builtin || !vs.sc) return null;
    const ref: ContentRef = { lesson: vs.builtin };
    if (vs.sc) ref.sc = vs.sc;
    if (vs.st) ref.st = vs.st;
    // On the Math page the learner is working through the proof (its step's
    // equation as a graph), so that's the step; anywhere else it's the scene
    // step, whatever proof happens to be selected or open beside it.
    if (vs.view === 'math' && vs.pf) { ref.pf = vs.pf; if (vs.ps) ref.ps = vs.ps; }
    return {
        id: newId(), title: currentTitle(contentKind(ref)) || vs.builtin, why: '',
        activity: { type: 'explain', ref, view: vs }, state: 'visited', source: 'learner',
    };
}

/** A human title for what is on screen, from the loaded lesson. */
function currentTitle(kind: ContentKind): string {
    const scene = state.lessonSpec?.scenes?.[state.currentSceneIndex];
    if (kind === 'proofStep' || kind === 'proof') {
        const entry = state.proofSpec?.[state.proofActiveIndex];
        const label = entry?.proof?.steps?.[state.proofStepIndex]?.label;
        if (kind === 'proofStep' && label) return label;
        if (entry?.proof?.title) return entry.proof.title;
    }
    const step = scene?.steps?.[state.currentStepIndex];
    return (kind === 'step' && step?.title) || scene?.title || '';
}

function newId(): string {
    return (globalThis.crypto?.randomUUID?.() ?? `id-${Date.now()}-${Math.random().toString(36).slice(2)}`);
}

function newPlan(title: string, first: PlanStep | null, origin: ViewState): LearningPlan {
    const t = now();
    return {
        schemaVersion: PLAN_SCHEMA_VERSION, id: newId(), title,
        target: { text: title, origin }, steps: first ? [first] : [],
        status: 'active', createdAt: t, updatedAt: t,
    };
}

// ----- plan editing (the innermost plan being walked) -----

/** Run `edit` on the plan the learner is inside, then save its record. */
function editInnermost(edit: (inner: LearningPlan, root: LearningPlan) => string | void): void {
    const root = active();
    if (!root) return;
    const copy: LearningPlan = JSON.parse(JSON.stringify(root));
    const crumbs = breadcrumb(copy, lookup);
    // Resolve the innermost plan inside the copy (nested) or the store (referenced).
    let inner: LearningPlan = copy;
    let record: LearningPlan = copy;
    for (let i = 1; i < crumbs.length; i++) {
        const holder = stepById(inner, crumbs[i - 1]!.stepId);
        if (!holder || !isSubplan(holder)) break;
        if ('nested' in holder.subplan) inner = holder.subplan.nested;
        else {
            const ref = plans.get(holder.subplan.planId);
            if (!ref) break;
            record = JSON.parse(JSON.stringify(ref));
            inner = record;
        }
    }
    const err = edit(inner, copy);
    if (err) { ui.notice = err; render(); return; }
    // The plan changed, so "you reached the end" may no longer hold: a step
    // added after, or a new last step, must be walked before completing.
    ui.finished = false;
    // As Session.touch: the edited plan, the record holding it, and the root
    // (it holds the frame stack) — the store lists records by updatedAt.
    const t = now();
    inner.updatedAt = t;
    record.updatedAt = t;
    copy.updatedAt = t;
    const changed = record === copy ? [copy] : [copy, record];
    persist(changed);
    render();
}

/**
 * Remove a step from the plan the learner is inside. A plan keeps at least one
 * step; removing the current step moves the plan to the next one (or the
 * previous, at the end).
 */
function removeStep(stepId: string): void {
    let dropped: string[] = [];
    editInnermost((inner, root) => {
        if (inner.steps.length <= 1) return 'A plan needs at least one step.';
        const i = inner.steps.findIndex((s) => s.id === stepId);
        if (i < 0) return;
        dropped = planVisuals({ ...inner, steps: inner.steps.splice(i, 1) });
        const frames = root.nav?.frames ?? [];
        const top = frames[frames.length - 1];
        if (top && top.stepId === stepId) {
            top.stepId = (inner.steps[i] ?? inner.steps[i - 1])!.id;
            // The app still shows the removed step: the plan's new current step
            // isn't on screen yet, so offer "Back to step" rather than claim it is.
            ui.onStep = false;
        }
    });
    if (dropped.length) dropVisuals(dropped, namedVisuals());
}

/** Move a step of the plan the learner is inside one place up (-1) or down (+1). */
function moveStep(stepId: string, delta: -1 | 1): void {
    editInnermost((inner) => {
        const i = inner.steps.findIndex((s) => s.id === stepId);
        const j = i + delta;
        if (i < 0 || j < 0 || j >= inner.steps.length) return;
        [inner.steps[i], inner.steps[j]] = [inner.steps[j]!, inner.steps[i]!];
    });
}

function addCurrentView(): void {
    const step = stepFromCurrentView();
    if (!step) { ui.notice = 'Only built-in lessons can be added to a plan.'; render(); return; }
    editInnermost((inner, root) => {
        const frames = root.nav?.frames ?? [];
        const top = frames[frames.length - 1];
        const at = top ? inner.steps.findIndex((s) => s.id === top.stepId) : -1;
        inner.steps.splice(at + 1, 0, step);
        // The new step is what the learner is looking at: make it the current one.
        if (top) top.stepId = step.id;
        ui.onStep = true;
    });
    maybeGuide();   // a new current step: the guide explains it, as after any move
}

/** + Visual…: the learner says what they want to see; it goes in after the current step and becomes the current one. */
function newVisualHere(): void {
    askTitle('What should the tutor show you?', '', (asked) => {
        const root = active(), on = root?.nav ? currentStep(root, lookup) : null, here = stepFromCurrentView();
        const step = learnerVisualStep(asked, { id: newId(), on: on?.title, ref: here?.activity.ref, lessonTitle: here?.activity.lessonTitle });
        editInnermost((inner, copy) => {
            const frames = copy.nav?.frames ?? [];
            const top = frames[frames.length - 1];
            const at = top ? inner.steps.findIndex((s) => s.id === top.stepId) : -1;
            inner.steps.splice(at + 1, 0, step);
            if (top) top.stepId = step.id;
            ui.onStep = true;
            ui.unreached = null;
        });
        // They just asked for it: no introduction, and no Start to press.
        beginVisual(step.id);
    }, 'Show me');
}

/** + Sub-plan…: a nested sub-plan starting from this view, inserted after the current step and entered. */
function newSubplanHere(): void {
    if (atMaxDepth(active())) { ui.notice = DEPTH_NOTE; render(); return; }
    const step = stepFromCurrentView();
    if (!step) { ui.notice = 'Only built-in lessons can be added to a plan.'; render(); return; }
    askTitle('What do you need to understand first?', step.title, (title) => {
        const sub = newPlan(title, step, step.activity.view);
        const holder: SubplanStep = { id: newId(), title, why: '', state: 'todo', source: 'learner', subplan: { nested: sub } };
        insertAndEnter(holder);
    });
}

function linkPlan(planId: string): void {
    const target = plans.get(planId);
    if (!target) return;
    const holder: SubplanStep = { id: newId(), title: target.title, why: '', state: 'todo', source: 'learner', subplan: { planId } };
    insertAndEnter(holder, false);
}

/** Whether the walk is already as deep as sub-plans go: one more couldn't be entered. */
function atMaxDepth(root: LearningPlan | null): boolean {
    return (root?.nav?.frames.length ?? 0) >= MAX_PLAN_DEPTH;
}

const DEPTH_NOTE = `Sub-plans can nest at most ${MAX_PLAN_DEPTH} deep — this one couldn't be entered.`;

function insertAndEnter(holder: SubplanStep, andEnter = true): void {
    // Checked before anything changes: a sub-plan that can never be entered
    // must not be added (enter() would refuse only after it was saved).
    if (atMaxDepth(active())) { ui.notice = DEPTH_NOTE; render(); return; }
    editInnermost((inner, root) => {
        const frames = root.nav?.frames ?? [];
        const top = frames[frames.length - 1];
        const at = top ? inner.steps.findIndex((s) => s.id === top.stepId) : -1;
        inner.steps.splice(at + 1, 0, holder);
        if (top) top.stepId = holder.id;
    });
    if (andEnter) {
        const root = active();
        if (root) apply(enter(root, lookup, captureViewState({ includeCamera: true }), now()));
    } else {
        maybeGuide();   // the linked plan's step is now current: the guide introduces it
    }
}

/** Ask for a title in the panel itself; `submit` runs with a non-empty title. */
/** Tooltips for the inline form's submit button, by its label. */
const OK_TITLE: Record<string, string> = {
    'Create': 'Create the plan with this title (Enter)',
    'Show me': 'Add it to the plan as the next step, and start it (Enter)',
    'Plan it': 'Ask the AI to plan a path to this through the lessons (Enter)',
    'Answer': 'Send your answer to the planner (Enter)',
};

function askTitle(label: string, value: string, submit: (title: string) => void, ok = 'Create'): void {
    ui.asking = { label, value, submit, ok };
    render();
}

function titleForm(): HTMLElement {
    const a = ui.asking!;   // `!` — only rendered while a form is open
    const form = el('form', 'plan-ask');
    const label = el('label', 'plan-ask-label', a.label);
    const input = el('input', 'plan-ask-input');
    input.id = 'plan-ask-input';
    label.htmlFor = input.id;   // announced when the field gets focus
    form.appendChild(label);
    input.type = 'text';
    input.value = a.value;
    input.addEventListener('input', () => { a.value = input.value; });
    form.appendChild(input);
    const row = el('div', 'plan-tools');
    const ok = button(a.ok, () => form.requestSubmit(), { cls: 'plan-btn-primary', title: OK_TITLE[a.ok] ?? `${a.ok} (Enter)` });
    row.appendChild(ok);
    row.appendChild(button('Cancel', () => { ui.asking = null; render(); }, { title: 'Close this without changing anything (Esc)' }));
    form.appendChild(row);
    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const title = input.value.trim();
        if (!title) { input.focus(); return; }
        ui.asking = null;
        a.submit(title);
    });
    input.addEventListener('keydown', (e) => { if (e.key === 'Escape') { ui.asking = null; render(); } });
    setTimeout(() => { input.focus(); input.select(); }, 0);
    return form;
}

// ----- plan list actions -----

function startWalking(id: string): void {
    const p = plans.get(id);
    if (!p) return;
    // Start first, switch only on success: a plan that can't start (no steps)
    // must not leave the panel in a walk view whose controls all fail.
    const r = startPlan(p, lookup, now(), captureViewState({ includeCamera: true }));
    if (r.error) { ui.notice = r.error; render(); return; }
    setActive(id);
    ui.mode = 'walk';
    apply(r);
}

function createPlanFromHere(): void {
    const step = stepFromCurrentView();
    // A plan starts from a step; one with none can't be walked or added to from here.
    if (!step) { ui.notice = 'Only built-in lessons can be added to a plan.'; render(); return; }
    const origin = captureViewState({ includeCamera: true });
    askTitle('What do you want to understand?', step?.title ?? '', (title) => {
        const p = newPlan(title, step, origin);
        persist([p]);
        startWalking(p.id);
    });
}

// ----- AI plans -----

/** Bumped by every request and by Cancel, so only the latest reply is used. */
let planSeq = 0;

/** "+ New plan": what do you want to understand? Then the AI plans a path to it. */
function newPlanFromGoal(): void {
    askTitle('What do you want to understand?', '', (target) => { void requestPlan(target); }, 'Plan it');
}

/**
 * Ask the learning_plan expert for a path to `target` from the current view.
 * A plan is shown as a preview first, so a weak one never lands in the list.
 */
async function requestPlan(target: string, clarifications: Clarification[] = []): Promise<void> {
    target = target.trim();
    if (!target) return;
    openPanel();
    const seq = ++planSeq;
    // After a question, the answer is what the learner is after ("explain it" → "why β matters").
    const goal = clarifications.length ? clarifications[clarifications.length - 1]!.answer.trim() || target : target;
    Object.assign(ui, { asking: null, preview: null, notice: '', planning: goal, mode: 'list' });
    render();
    const origin = captureViewState({ includeCamera: true });
    let reply: PlanReply;
    try {
        // First which concepts matter and how well the learner knows them, then the plan.
        const context = await fetchLearningContext({ target: goal === target ? target : `${target} (${goal})`, where: whereFromView(origin) });
        if (seq !== planSeq) return;
        reply = readPlanReply(await invokeExpert(PLAN_EXPERT, planRequest(target, origin, clarifications, context),
                                                 { timeoutMs: PLAN_TIMEOUT_MS }));
    } catch (e) {
        reply = { kind: 'reason', reason: (e as Error).message || 'The planner could not be reached.' };
    }
    if (seq !== planSeq) return;   // cancelled, or a newer request replaced this one
    ui.planning = null;
    if (reply.kind === 'result') {
        try {
            ui.preview = { plan: planFromReply(reply, goal, origin, now(), newId), caveat: reply.caveat };
        } catch (e) {
            ui.notice = `The plan that came back couldn't be used (${(e as Error).message}).`;
        }
    } else if (reply.kind === 'question') {
        // One round: the answer goes back with the question, and the planner then commits.
        const question = reply.question;
        askTitle(question, '', (answer) => { void requestPlan(target, [...clarifications, { question, answer }]); }, 'Answer');
        return;
    } else if (reply.kind === 'chat') {
        ui.notice = "That doesn't read as something to learn. Try asking it in the chat.";
    } else {
        ui.notice = reply.reason;
    }
    render();
}

function cancelPlanning(): void {
    planSeq++;
    ui.planning = null;
    render();
}

function renderPlanning(body: HTMLElement): void {
    const box = el('div', 'plan-planning');
    box.appendChild(el('div', 'plan-planning-text', 'Planning a path to'));
    box.appendChild(elMath('div', 'plan-preview-title', ui.planning ?? ''));
    box.appendChild(el('div', 'plan-guide-status', 'Looking at what you already know and which lessons teach this… it takes about ten seconds.'));
    const row = el('div', 'plan-tools');
    row.appendChild(button('Cancel', cancelPlanning, { cls: 'plan-btn-ghost', title: 'Stop planning — nothing is saved' }));
    box.appendChild(row);
    body.appendChild(box);
}

function renderPreview(body: HTMLElement): void {
    const { plan, caveat } = ui.preview!;   // `!` — only rendered while a preview is open
    const box = el('div', 'plan-preview');
    box.appendChild(el('div', 'plan-current-meta', `AI plan · ${plan.steps.length} step${plan.steps.length === 1 ? '' : 's'}`));
    box.appendChild(elMath('div', 'plan-preview-title', plan.title));
    // Built as DOM (elMath): the reply's text comes from the network.
    if (caveat) box.appendChild(elMath('div', 'plan-notice', caveat));
    const goals = objectivesSection(plan, { open: true, onToggle: () => undefined, standings: false });
    if (goals) box.appendChild(goals);
    box.appendChild(previewSteps(plan.steps, homeLesson(plan)));
    // Pinned to the bottom of the panel: the decision stays in reach of a long plan.
    const row = el('div', 'plan-tools plan-preview-actions');
    const keep = (): void => { ui.preview = null; persist([plan]); };
    row.appendChild(button('Start', () => { keep(); startWalking(plan.id); }, { cls: 'plan-btn-primary', title: 'Save this plan and go to its first step' }));
    row.appendChild(button('Save for later', () => { keep(); render(); }, { title: 'Save this plan to your plans without starting it' }));
    row.appendChild(button('Discard', () => { ui.preview = null; render(); }, { cls: 'plan-btn-ghost', title: 'Throw this plan away — it was never saved' }));
    row.appendChild(jsonButton(plan));
    box.appendChild(row);
    body.appendChild(box);
}

/** Planned steps with their reasons, a sub-plan's steps inside it. */
function previewSteps(steps: PlanStep[], home: string): HTMLElement {
    const ol = el('ol', 'plan-preview-steps');
    for (const s of steps) {
        const li = el('li', 'plan-preview-step');
        li.appendChild(stepHead(s, home));
        if (s.why) li.appendChild(elMath('div', 'plan-current-why', s.why));
        const nested = nestedPlan(s);
        if (nested) li.appendChild(previewSteps(nested.steps, home));
        ol.appendChild(li);
    }
    return ol;
}

function stepHead(s: PlanStep, home: string): HTMLElement {
    const head = el('div', 'plan-preview-step-head');
    head.appendChild(stepTitle('plan-preview-step-title', s));
    const glyph = KIND_GLYPH[stepKind(s)];
    if (glyph) head.appendChild(el('span', 'plan-step-kind', glyph));
    const chip = lessonChip(s, home);
    if (chip) head.appendChild(chip);
    return head;
}

/** The lesson a plan is at home in: where the learner was when it was made, else its first step's. */
function homeLesson(p: LearningPlan): string {
    const first = p.steps.find(isExplain);
    return p.target.origin.builtin || first?.activity.ref.lesson || '';
}

/** Which other lesson a step is in, or null for one in the plan's own. */
function otherLesson(s: PlanStep, home: string): string | null {
    const ref = stepRef(s);
    if (!ref || ref.lesson === home) return null;
    return lessonName(ref.lesson, isSubplan(s) || isAssessment(s) ? undefined : s.activity.lessonTitle);
}

/** A lesson's title as it is now, else the one saved with a step, else its id in words (it may be gone). */
function lessonName(id: string, saved?: string): string {
    return builtinLessonTitle(id) || saved || id.split('/').pop()!.replace(/[-_]+/g, ' ');   // `!` — split always gives one
}

/** The title some step of these saved for a lesson. */
function savedLessonTitle(steps: PlanStep[], id: string): string | undefined {
    for (const s of steps) {
        const hit = isExplain(s) ? (s.activity.ref.lesson === id ? s.activity.lessonTitle : undefined)
            : savedLessonTitle(nestedPlan(s)?.steps ?? [], id);
        if (hit) return hit;
    }
    return undefined;
}

/** The plan is at a step it could not open. */
function unreachedNow(cur: PlanStep | null): typeof ui.unreached {
    return cur && !ui.onStep && ui.unreached?.step === cur.id ? ui.unreached : null;
}

/** The other lesson Forward will open, by id; null when it stays in this one. */
function lessonAhead(root: LearningPlan): string | null {
    const cur = currentStep(root, lookup);
    // On a step, its own lesson, even while that is still loading; else whatever is open.
    const here = isExplain(cur) && !unreachedNow(cur) ? cur.activity.ref.lesson : currentBuiltin() ?? undefined;
    return forwardLesson(root, lookup, here);
}

function lessonChip(s: PlanStep, home: string): HTMLElement | null {
    const lesson = otherLesson(s, home);
    if (!lesson) return null;
    const chip = el('span', 'plan-lesson-chip', lesson);
    chip.title = `This step is in another lesson: ${lesson}. Its arrow opens that lesson.`;
    return chip;
}

/** The arrow on a step's row that leads out of this list: ↘ into a sub-plan, ↗ to another lesson. */
function rowArrow(icon: string, title: string, s: PlanStep, onClick: () => void): HTMLElement {
    const b = elHtml('button', 'plan-step-go', icon);
    b.type = 'button';
    b.title = title;
    b.setAttribute('aria-label', `${title}: ${s.title}`);
    b.addEventListener('click', (e) => { e.stopPropagation(); onClick(); });
    return b;
}

/** Click twice: the first click arms the button for a few seconds. */
function armed(key: 'confirmDelete' | 'confirmRestart', id: string): boolean {
    if (ui[key] === id) { ui[key] = null; return true; }
    ui[key] = id;
    render();
    setTimeout(() => { if (ui[key] === id) { ui[key] = null; render(); } }, 4000);
    return false;
}

/** Back to the beginning: progress reset (linked plans kept), then walk from step 1. */
function restart(id: string): void {
    const p = plans.get(id);
    if (!p || !armed('confirmRestart', id)) return;
    persist([restartPlan(p, now())]);
    startWalking(id);
}

function completePlan(id: string): void {
    const p = plans.get(id);
    if (!p) return;
    persist([markComplete(p, now())]);
    if (ui.activeId === id) { setActive(null); ui.mode = 'list'; }
    render();
}

function reopenPlan(id: string): void {
    const p = plans.get(id);
    if (p) persist([reopen(p, now())]);
    render();
}

function deletePlan(id: string): void {
    const p = plans.get(id);
    // Click twice rather than confirm(): embedded browsers block dialogs.
    if (!p || !armed('confirmDelete', id)) return;
    // A plan being walked from inside this one steps back out to its link.
    const repaired = [...plans.values()]
        .map((q) => (q.id === id ? null : leaveDeletedPlan(q, id, now())))
        .filter((q): q is LearningPlan => !!q);
    if (repaired.length) persist(repaired);
    plans.delete(id);
    const visuals = planVisuals(p);
    if (visuals.length) dropVisuals(visuals, namedVisuals());
    if (ui.activeId === id) { setActive(null); ui.mode = 'list'; }
    store.delete(id).catch((e: Error) => { ui.storageError = `Couldn't delete: ${e.message}`; render(); });
    render();
}

function exportAll(ids: string[]): void {
    const chosen = ids.map((id) => plans.get(id)).filter((p): p is LearningPlan => !!p);
    if (!chosen.length) return;
    const file = exportPlans(chosen, lookup, now());
    const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = chosen.length === 1 ? `${slug(chosen[0]!.title)}.plan.json` : 'learning-plans.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function importFile(): void {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.addEventListener('change', async () => {
        const f = input.files?.[0];
        if (!f) return;
        const parsed = parsePlanFile(await f.text());
        // Checked against the stored plans too, not only within the file.
        const merged = mergeImport([...plans.values()], parsed.plans);
        const got = merged.plans;
        const errors = [...parsed.errors, ...merged.errors];
        // An imported copy carries no walk. If it replaces the plan being
        // walked, or one on its frame stack, that walk can't continue.
        const root = active();
        const ids = new Set(got.map((p) => p.id));
        const hitsWalk = !!root && (ids.has(root.id) || (root.nav?.frames ?? []).some((fr) => ids.has(fr.planId)));
        if (got.length) persist(got);
        if (hitsWalk) { setActive(null); ui.mode = 'list'; }
        ui.notice = got.length
            ? `Imported ${got.length} plan${got.length === 1 ? '' : 's'}${errors.length ? ` (${errors.length} problem${errors.length === 1 ? '' : 's'} skipped)` : ''}.`
              + (hitsWalk ? ' It replaced a plan you were walking, so that walk ended — start it again from the list.' : '')
            : `Nothing imported: ${errors[0] ?? 'no plans in that file'}.`;
        render();
    });
    input.click();
}

function slug(s: string): string {
    return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'plan';
}

// ----- rendering -----

/** A square button showing only `icon`; `label` is its accessible name. */
function iconButton(label: string, icon: string, onClick: () => void,
                    opts: { title?: string; disabled?: boolean } = {}): HTMLButtonElement {
    const b = elHtml('button', 'plan-btn plan-btn-square', icon);
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.title = opts.title ?? label;
    if (opts.disabled) b.disabled = true;
    b.addEventListener('click', (e) => { e.stopPropagation(); onClick(); });
    return b;
}

function progressBar(p: LearningPlan): HTMLElement {
    const pr = progress(p, lookup);
    const wrap = el('div', 'plan-progress');
    const bar = el('div', 'plan-progress-bar');
    const fill = el('div', 'plan-progress-fill');
    fill.style.width = `${Math.round(pr.fraction * 100)}%`;
    bar.appendChild(fill);
    wrap.appendChild(bar);
    const done = Number.isInteger(pr.done) ? String(pr.done) : pr.done.toFixed(1);
    const text = el('span', 'plan-progress-text', `${done}/${pr.total}`);
    text.title = `${done} of ${pr.total} steps done · ${Math.round(pr.fraction * 100)}%`;
    wrap.appendChild(text);
    return wrap;
}

/** Step markers: SVG, not glyphs (which sit at different heights per font). */
const mark = (body: string): string =>
    `<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">${body}</svg>`;
const STATE_MARK: Record<string, string> = {
    todo: mark('<circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" stroke-width="1.5"/>'),
    visited: mark('<circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" stroke-width="1.5"/>' +
        '<path d="M8 2.5a5.5 5.5 0 0 1 0 11z" fill="currentColor"/>'),
    done: mark('<path d="M3 8.5l3.2 3.2L13 4.8" fill="none" stroke="currentColor" stroke-width="2.2" ' +
        'stroke-linecap="round" stroke-linejoin="round"/>'),
    skipped: mark('<circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" stroke-width="1.5"/>' +
        '<path d="M4.2 11.8l7.6-7.6" stroke="currentColor" stroke-width="1.5"/>'),
};
const STATE_LABEL: Record<string, string> = { todo: 'not started', visited: 'visited', done: 'done', skipped: 'skipped' };

/**
 * The state a step shows. A sub-plan counts as done once its plan is
 * complete — a linked plan may have been finished elsewhere.
 */
function shownState(s: PlanStep): string {
    if (isSubplan(s) && s.state !== 'skipped') {
        const sub = 'nested' in s.subplan ? s.subplan.nested : plans.get(s.subplan.planId);
        if (sub?.status === 'complete') return 'done';
    }
    // Passed before a pass finished its step (older plans): done all the same.
    if (isAssessment(s) && s.state === 'visited' && s.activity.attempts[s.activity.attempts.length - 1]?.outcome === 'passed') return 'done';
    return s.state;
}
const KIND_LABEL: Record<string, string> = {
    scene: 'scene', step: 'step', proof: 'proof', proofStep: 'proof step', glossary: 'term', subplan: 'sub-plan', assessment: 'assessment', visual: 'visual activity',
};

/** The step list tags only the kinds that open somewhere else; a plain step needs no tag. */
const KIND_GLYPH: Record<string, string> = { proof: 'proof', proofStep: 'proof', glossary: 'term', subplan: 'sub-plan', assessment: 'check', visual: 'visual' };

function stepTitle(cls: string, s: PlanStep): HTMLElement {
    return elMath('span', cls, s.title || '(untitled)');
}

function renderWalk(root: LearningPlan, body: HTMLElement): void {
    const crumbs = breadcrumb(root, lookup);
    const cur = currentStep(root, lookup);
    const innerId = crumbs[crumbs.length - 1]?.planId;
    const inner = innerId === root.id ? root : findInner(root, innerId);
    const home = homeLesson(root);
    // The plan as it is when a button is clicked: follow() saves where the learner is on the step without a render,
    // so acting on `root` (the plan as drawn) would write that back out of it.
    const live = (): LearningPlan => plans.get(root.id) ?? root;

    // What differs from step to step scrolls in `top`; the navigator, the steps and the tools stay at the
    // bottom of the panel, so a row doesn't move from under the pointer as steps are clicked.
    body.classList.add('plan-walk');
    const top = el('div', 'plan-top');
    top.dataset.step = cur?.id ?? '';
    body.appendChild(top);

    // The plan's name, with the way into its sub-plans above it when nested.
    const head = el('div', 'plan-head');
    if (crumbs.length > 1) {
        const bc = el('div', 'plan-breadcrumb');
        crumbs.slice(0, -1).forEach((c, i) => {
            if (i) bc.appendChild(el('span', 'plan-crumb-sep', '›'));
            bc.appendChild(elMath('span', 'plan-crumb', c.title));
        });
        head.appendChild(bc);
    }
    const titleRow = el('div', 'plan-title-row');
    titleRow.appendChild(elMath('div', 'plan-title', crumbs[crumbs.length - 1]?.title ?? root.title));
    titleRow.appendChild(jsonButton(root));
    titleRow.appendChild(button('All plans', () => { ui.mode = 'list'; render(); },
        { cls: 'plan-btn-ghost plan-all-btn', title: 'See all your plans' }));
    head.appendChild(titleRow);
    head.appendChild(progressBar(root));
    top.appendChild(head);

    const elsewhere = cur && otherLesson(cur, home);
    if (cur) {
        const card = el('div', 'plan-current');
        const last = crumbs[crumbs.length - 1]!;
        // The kind only when it isn't a plain lesson step.
        const what = stepKind(cur), kind = what === 'step' ? '' : ` · ${KIND_LABEL[what]}`;
        card.appendChild(el('div', 'plan-current-meta', `Step ${last.stepNumber} of ${last.stepCount}${kind}`));
        card.appendChild(elMath('div', 'plan-current-title', cur.title || '(untitled)'));
        if (elsewhere) card.appendChild(el('div', 'plan-elsewhere', `In another lesson: ${elsewhere}`));
        // Built as DOM (elMath): `why` may come from an imported plan.
        if (cur.why) card.appendChild(elMath('div', 'plan-current-why', cur.why));
        if (ui.guide && ui.guideThinking) card.appendChild(el('div', 'plan-guide-status', 'AI guide is thinking about this step…'));
        // While the step is introduced: Continue skips that, to its check question.
        if (ui.introducing === cur.id) {
            const row = el('div', 'plan-tools');
            row.appendChild(button('Continue', () => skipIntro(cur.id), { cls: 'plan-btn-primary', title: 'Skip the introduction: the check question comes next' }));
            card.appendChild(row);
        }
        if (isExplain(cur) && stepKind(cur) === 'glossary') card.appendChild(glossaryCard(cur));
        if (isAssessment(cur)) card.appendChild(assessmentCard(cur));
        if (isVisualLearning(cur)) card.appendChild(visualLearningCard(cur));
        // Its check question, after what the step itself shows.
        if (isExplain(cur) || (isVisualLearning(cur) && (cur.activity.startedAt || cur.activity.check))) card.appendChild(checkLink(cur));
        if (isSubplan(cur)) {
            const sub = 'nested' in cur.subplan ? cur.subplan.nested : plans.get(cur.subplan.planId);
            card.appendChild(el('div', 'plan-current-why', sub
                ? `${sub.steps.length} step${sub.steps.length === 1 ? '' : 's'}${'planId' in cur.subplan ? ' · linked plan' : ''}`
                : 'This linked plan was deleted — importing it again brings the link back.'));
            if (!sub) {
                const row = el('div', 'plan-tools');
                // A plan keeps at least one step, so when the dead link is all
                // there is, removing it means removing the plan (or leaving the sub-plan).
                const holder = findInner(root, last.planId) ?? root;
                if (holder.steps.length > 1) {
                    row.appendChild(button('Remove this step', () => removeStep(cur.id), { cls: 'plan-btn-danger', title: 'Take this broken link out of the plan' }));
                } else if (holder === root) {
                    row.appendChild(ui.confirmDelete === root.id
                        ? button('Really delete?', () => deletePlan(root.id), { cls: 'plan-btn-danger plan-btn-armed', title: 'Click again to delete this plan for good' })
                        : button('Delete this plan', () => deletePlan(root.id), { cls: 'plan-btn-danger', title: 'Its only step links a plan that no longer exists' }));
                }
                row.appendChild(button('Import…', importFile, { title: 'Import a plan file — importing the linked plan again restores this step' }));
                card.appendChild(row);
            }
        }
        top.appendChild(card);
    }

    const proposal = inner && proposalCard(inner);
    if (proposal) top.appendChild(proposal);

    const goals = objectivesSection(root, { open: ui.showObjectives, onToggle: (open) => { ui.showObjectives = open; } });
    if (goals) top.appendChild(goals);

    const unreached = unreachedNow(cur);
    if (unreached && isExplain(cur)) {
        const off = el('div', 'plan-offstep', unreached.missing === 'lesson'
            ? `The lesson “${lessonName(cur.activity.ref.lesson, cur.activity.lessonTitle)}” couldn’t be opened. It may have been removed or renamed.`
            : 'This step couldn’t be found. The lesson may have changed.');
        off.appendChild(button('Try again', () => apply({ changed: [], go: resumeView(currentStep(live(), lookup) ?? cur) }), { cls: 'plan-btn-link', title: 'Try to open this step again' }));
        body.appendChild(off);
    } else if (!ui.onStep && cur && hasPlace(cur) && elsewhere && cur.activity.ref.lesson !== currentBuiltin()) {
        const off = el('div', 'plan-offstep', 'This step isn’t open yet.');
        off.appendChild(button('Open lesson', () => apply(jumpTo(live(), lookup, cur.id, now())),
            { cls: 'plan-btn-primary plan-btn-icon', icon: ICON_OPEN, iconAfter: true, title: `Open this step in the lesson ${elsewhere}` }));
        body.appendChild(off);
    } else if (!ui.onStep && cur && hasPlace(cur)) {
        // Only a step with a place in a lesson can be wandered off.
        const off = el('div', 'plan-offstep', 'You’re exploring off the plan.');
        off.appendChild(button('Back to step', () => apply({ changed: [], go: resumeView(currentStep(live(), lookup) ?? cur) }), { cls: 'plan-btn-link', title: 'Go back to where you were on the current plan step' }));
        body.appendChild(off);
    }

    const nav = el('div', 'plan-nav');
    const depth = crumbs.length;
    // Back has nowhere to go on step 1; leaving the plan is Return / Leave.
    const atStart = crumbs[crumbs.length - 1]?.stepNumber === 1;
    nav.appendChild(iconButton('Back', ICON_BACK, () => apply(back(live(), lookup, now())), {
        title: atStart ? `This is the first step — use ${depth > 1 ? 'Return' : 'Leave'} to go back to where you came from` : 'Previous step',
        disabled: atStart,
    }));
    if (isSubplan(cur) && ('nested' in cur.subplan || plans.has(cur.subplan.planId))) {
        nav.appendChild(button('Enter', () => apply(enter(live(), lookup, captureViewState({ includeCamera: true }), now())),
            { cls: 'plan-btn-primary', title: 'Go into this sub-plan', icon: ICON_ENTER, iconAfter: true }));
    }
    // On the last step, Forward doesn't go forward: in a sub-plan it completes
    // the sub-plan and goes back to where it was entered; in the outermost plan
    // it marks the step done and offers to complete the plan. Say so.
    const last = crumbs[crumbs.length - 1];
    const atEnd = !!last && last.stepNumber === last.stepCount;
    const undone = (isAssessment(cur) && !cur.activity.attempts.length) || (isVisualLearning(cur) && !cur.activity.startedAt);
    const fwdLabel = atEnd ? 'Finish' : undone || unreached ? 'Skip' : 'Forward';
    const fwdTitle = unreached ? 'Go on without this step: it shows as skipped, and you can come back to it'
        : undone ? `Go on without doing this ${isAssessment(cur) ? 'assessment' : 'activity'}: it shows as skipped, and you can come back to it`
        : !atEnd ? 'Mark this step done and go to the next'
        : depth > 1 ? `Mark this step done and finish “${last.title}”, back to where you entered it`
        : 'Mark this step done — then you can mark the whole plan complete';
    // Forward marks the step done, so it waits until the learner is on it:
    // off the step (wandered away, or its predecessor removed) it's "Back to
    // step" first. Other kinds have no location to be on, and one that can't
    // be opened can be skipped.
    const offStep = !ui.onStep && !!cur && hasPlace(cur) && !unreached;
    const ahead = lessonAhead(root);
    const aheadName = ahead ? lessonName(ahead, savedLessonTitle(root.steps, ahead)) : '';
    const aheadNote = ahead ? `. This opens another lesson: ${aheadName}` : '';
    const fwd = button(fwdLabel, () => {
        // Finishing a sub-plan's last step takes the learner back out of it.
        if (atEnd && depth > 1) ui.returnedFrom = { title: last.title, finished: true };
        apply(forward(live(), lookup, now(), { skip: !!unreached }));
    },
        { cls: `plan-nav-main${isSubplan(cur) || undone || proposal ? '' : ' plan-btn-primary'}`,
          title: offStep ? 'Open this step first, then mark it done' : fwdTitle + aheadNote,
          disabled: offStep || (atEnd && depth <= 1 && ui.finished),
          icon: atEnd ? ICON_FINISH : ICON_FORWARD, iconAfter: true });
    if (ahead) fwd.querySelector('span')!.after(el('span', 'plan-nav-lesson', `${atEnd ? 'back ' : ''}to ${aheadName}`));
    nav.appendChild(fwd);
    nav.appendChild(iconButton(depth > 1 ? 'Return' : 'Leave', ICON_RETURN, () => {
        if (depth > 1) ui.returnedFrom = { title: crumbs[crumbs.length - 1]!.title, finished: false };
        const r = returnUp(live(), lookup, now());
        if (depth <= 1) { setActive(null); ui.mode = 'list'; }
        apply(r);
    }, { title: depth > 1 ? 'Return: leave this sub-plan without finishing it, back to where you entered it' : 'Leave: stop walking this plan (it stays saved) and go back to where you started' }));

    // Above the navigator, so the buttons and the steps stay where they are.
    if (ui.finished) {
        // The end of the steps, which is not the same as having got there.
        const shown = objectivesSummary(root);
        const fin = el('div', 'plan-finished', `You reached the end of this plan.${shown ? ` ${shown}.` : ''}`);
        fin.appendChild(button('Mark plan complete', () => completePlan(root.id), { cls: 'plan-btn-primary', title: 'Mark the whole plan done — it stays in your plans' }));
        body.appendChild(fin);
    }
    body.appendChild(nav);

    // Steps of the innermost plan.
    if (inner) {
        const list = el('ol', 'plan-steps');
        const curIdx = cur ? inner.steps.findIndex((s) => s.id === cur.id) : -1;
        body.appendChild(stepsHeader(list, inner === root ? 'Steps' : 'Steps in this sub-plan', inner.steps.length,
            curIdx >= 0 ? { n: curIdx + 1, step: inner.steps[curIdx]! } : null));
        if (ui.stepsCollapsed) list.hidden = true;
        else if (ui.stepsHeight) list.style.height = `${ui.stepsHeight}px`;
        for (const s of inner.steps) {
            const shown = shownState(s);
            const isCur = !!cur && s.id === cur.id;
            const li = el('li', `plan-step plan-step-${shown}${isCur ? ' plan-step-current' : ''}`);
            // The row's jump target is a real button, so it's reachable by
            // keyboard and announced; the remove × sits beside it, not inside.
            const jump = el('button', 'plan-step-jump');
            jump.type = 'button';
            if (isCur) jump.setAttribute('aria-current', 'step');
            const markEl = elHtml('span', 'plan-step-mark', STATE_MARK[shown] ?? STATE_MARK.todo!);
            markEl.title = STATE_LABEL[shown] ?? shown;
            // An explanation's check question: its mark opens it in the notebook (written first if there is none yet).
            if ((isExplain(s) && (s.state !== 'todo' || s.activity.check)) || (isVisualLearning(s) && (s.activity.startedAt || s.activity.check))) {
                const c = s.activity.check;
                markEl.classList.add('plan-step-mark-check');
                if (checking.has(s.id)) markEl.classList.add('plan-step-mark-busy');
                markEl.title = c?.passedAt ? 'Check question answered: click to see it again'
                    : c?.missedAt ? 'Check question answered wrong: answer it again to finish this step (click to see it)'
                    : c ? 'Check question: answer it to finish this step (click to see it)'
                    : 'Check question: click to get a short question on this step; answer it to finish the step';
                markEl.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); void askCheck(s.id); });
            }
            jump.appendChild(markEl);
            jump.appendChild(stepTitle('plan-step-title', s));
            const what = stepKind(s);
            if (KIND_GLYPH[what]) {
                const k = el('span', 'plan-step-kind', KIND_GLYPH[what]);
                k.title = KIND_LABEL[what] ?? what;
                jump.appendChild(k);
            }
            const chip = lessonChip(s, home);
            if (chip) jump.appendChild(chip);
            jump.title = s.why || s.title;
            jump.setAttribute('aria-label', `${s.title} — ${STATE_LABEL[shown] ?? shown}, ${KIND_LABEL[what] ?? what}${chip ? `, in the lesson ${chip.textContent}` : ''}`);
            const open = (): void => apply(jumpTo(live(), lookup, s.id, now()));
            // Another lesson is opened by its arrow; the row only selects the step, unless that lesson is already open.
            jump.addEventListener('click', () => (chip && isExplain(s) && s.activity.ref.lesson !== currentBuiltin() ? select(live(), s.id) : open()));
            li.appendChild(jump);
            if (chip) li.appendChild(rowArrow(ICON_OPEN, `Open this step in the lesson ${chip.textContent}`, s, open));
            if (isSubplan(s) && ('nested' in s.subplan || plans.has(s.subplan.planId))) {
                li.appendChild(rowArrow(ICON_ENTER, 'Enter: go into this sub-plan', s,
                    () => apply(enter(live(), lookup, captureViewState({ includeCamera: true }), now(), s.id))));
            }
            if (inner.steps.length > 1) {
                // Reorder: one place up or down (the step keeps its id, so the
                // plan stays on it if it's the current one).
                const idx = inner.steps.indexOf(s);
                for (const [delta, glyph, label] of [[-1, '↑', 'Move this step up'], [1, '↓', 'Move this step down']] as const) {
                    const mv = el('button', 'plan-step-move', glyph);
                    mv.type = 'button';
                    mv.title = label;
                    mv.setAttribute('aria-label', `${label}: ${s.title}`);
                    mv.disabled = idx + delta < 0 || idx + delta >= inner.steps.length;
                    mv.addEventListener('click', (e) => { e.stopPropagation(); moveStep(s.id, delta); });
                    li.appendChild(mv);
                }
                const rm = el('button', 'plan-step-remove', '×');
                rm.type = 'button';
                rm.title = nestedPlan(s)
                    ? 'Remove this step (and the sub-plan in it) from the plan'
                    : 'Remove this step from the plan';
                rm.setAttribute('aria-label', rm.title);
                rm.addEventListener('click', (e) => { e.stopPropagation(); removeStep(s.id); });
                li.appendChild(rm);
            }
            list.appendChild(li);
        }
        body.appendChild(list);
    }

    const tools = el('div', 'plan-tools plan-foot');
    tools.appendChild(restartButton(root));
    tools.appendChild(button('+ This view', addCurrentView, { cls: 'plan-btn-ghost', title: 'Add what you are looking at to this plan, as the step after the current one' }));
    tools.appendChild(button('+ Visual…', newVisualHere, { cls: 'plan-btn-ghost',
        title: 'Say what you want to see: the tutor draws it for you right away and talks it through, as the step after the current one' }));
    const full = atMaxDepth(root);
    tools.appendChild(button('+ Sub-plan…', newSubplanHere, {
        cls: 'plan-btn-ghost',
        title: full ? DEPTH_NOTE : 'Start a sub-plan for something you need first, from this view — it goes in after the current step and you go into it',
        disabled: full,
    }));
    const others = [...plans.values()].filter((p) => p.id !== root.id && !crumbs.some((c) => c.planId === p.id));
    if (others.length && !full) {
        const sel = el('select', 'plan-select');
        sel.title = 'Add one of your other plans as a sub-plan step here';
        sel.appendChild(new Option('+ Link a plan…', ''));
        for (const p of others) sel.appendChild(new Option(p.title, p.id));
        sel.addEventListener('change', () => { if (sel.value) linkPlan(sel.value); });
        tools.appendChild(sel);
    }
    body.appendChild(tools);
}

/** The plan with `id` somewhere inside `root`'s nested/linked sub-plans. */
function findInner(root: LearningPlan, id: string | undefined): LearningPlan | undefined {
    if (!id) return undefined;
    const seen = new Set<string>();
    const walk = (p: LearningPlan): LearningPlan | undefined => {
        if (p.id === id) return p;
        if (seen.has(p.id)) return undefined;
        seen.add(p.id);
        for (const s of p.steps) {
            if (!isSubplan(s)) continue;
            const sub = 'nested' in s.subplan ? s.subplan.nested : plans.get(s.subplan.planId);
            const hit = sub && walk(sub);
            if (hit) return hit;
        }
        return undefined;
    };
    return walk(root);
}

function restartButton(p: LearningPlan): HTMLButtonElement {
    return ui.confirmRestart === p.id
        ? button('Really restart?', () => restart(p.id), { cls: 'plan-btn-armed', title: 'Click again to reset this plan\'s progress and start from step 1' })
        : button('Restart', () => restart(p.id), {
            cls: 'plan-btn-icon plan-btn-ghost',
            icon: ICON_RESTART,
            title: 'Start this plan over from step 1. Steps and assessment results are reset (nested sub-plans too); linked plans keep theirs, and what you showed you know stays in your concept progress.',
        });
}

function glossaryCard(step: ExplainStep): HTMLElement {
    const box = el('div', 'plan-glossary');
    const key = step.activity.ref.glossary ?? '';
    const onLesson = captureViewState().builtin === step.activity.ref.lesson;
    const g = getActiveGlossary();
    const resolved = onLesson ? resolveGlossaryKey(g, key) : null;
    const entry = resolved ? g[resolved] : undefined;
    const name = entry ? glossaryTermName(resolved!, entry) : key;
    // The term's name may be the imported key itself: built as DOM. The
    // definition is the loaded lesson's own glossary markdown.
    box.appendChild(elMath('div', 'plan-glossary-term', name));
    box.appendChild(entry
        ? elHtml('div', 'plan-glossary-def', renderMarkdown(entry.markdown || ''))
        : el('div', 'plan-muted', 'Open the lesson to see this definition.'));
    if (!onLesson) box.appendChild(button('Open lesson', () => void go({ builtin: step.activity.ref.lesson }), { cls: 'plan-btn-link', title: 'Open the lesson this term belongs to, to read its definition' }));
    // Only for a term the loaded lesson defines: then the name and prompt are
    // lesson content. An unresolved key is the imported plan's own text, and
    // must not become a (tool-enabled) chat turn.
    if (entry) {
        box.appendChild(makeAiAskButton('plan-ask-ai', `Ask AI about ${name}`,
            () => entry.prompt || `Explain "${name}" in the context of what I'm looking at.`));
    }
    return box;
}

type ListFilter = 'all' | 'progress' | 'new' | 'complete';
const LIST_FILTERS: [ListFilter, string, string][] = [
    ['all', 'All', 'Every plan'],
    ['progress', 'In progress', 'Plans you have started and not finished'],
    ['new', 'Not started', 'Plans you saved but haven\u2019t started'],
    ['complete', 'Completed', 'Plans marked complete'],
];

/**
 * Where a plan belongs in the list. In progress = being walked, or any step
 * has progress — a plan left part-way (Leave, or restarted then left) is still
 * underway even though nothing is walking it now.
 */
function planFilter(p: LearningPlan): ListFilter {
    if (p.status === 'complete') return 'complete';
    return p.nav || p.steps.some((st) => shownState(st) !== 'todo') ? 'progress' : 'new';
}

/** A small square icon button for the plans list; `title` is its tooltip and name. */
function listIcon(icon: string, title: string, onClick: () => void, cls = ''): HTMLButtonElement {
    const b = elHtml('button', `plan-icon-btn${cls ? ' ' + cls : ''}`, icon);
    b.type = 'button';
    b.title = title;
    b.setAttribute('aria-label', title);
    b.addEventListener('click', (e) => { e.stopPropagation(); onClick(); });
    return b;
}

/** The plan as it is kept, walk and answers included, in the app's JSON viewer. */
function jsonButton(p: LearningPlan): HTMLButtonElement {
    return listIcon(BRACES_ICON, 'Show this plan as JSON', () => showJson(plans.get(p.id) ?? p, 'Learning plan JSON'));
}

function renderList(body: HTMLElement): void {
    const all = [...plans.values()].sort((a, b) => b.updatedAt - a.updatedAt);
    // One slim row: the AI planner, the search, then the by-hand and file tools as icons.
    const top = el('div', 'plan-list-toolbar');
    top.appendChild(button('New plan', newPlanFromGoal, { cls: 'plan-btn-primary plan-btn-small', icon: ICON_SPARK,
        title: 'Say what you want to understand, and the AI plans a path to it through the lessons' }));
    const search = el('input', 'plan-search');
    if (all.length) top.appendChild(search);
    const tools = el('span', 'plan-list-tools');
    tools.appendChild(listIcon(ICON_PLUS, 'New plan from this view: start a plan by hand, with what you are looking at as its first step', createPlanFromHere));
    tools.appendChild(listIcon(ICON_IMPORT, 'Import plans from a plan file (.json) someone shared or you exported', importFile));
    if (all.length) tools.appendChild(listIcon(ICON_EXPORT, 'Export all your plans as one file, to back up or share', () => exportAll(all.map((p) => p.id))));
    top.appendChild(tools);
    body.appendChild(top);
    if (!all.length) {
        body.appendChild(el('div', 'plan-empty',
            'No plans yet. A plan is a path to something you want to understand, built from lesson steps, proofs and terms — with sub-plans for anything you need first.'));
        return;
    }

    // Search and status filter. Typing refills only the list, so the box keeps focus.
    search.type = 'search';
    search.placeholder = 'Search plans';
    search.title = 'Find a plan by its title or its steps';
    search.setAttribute('aria-label', 'Search plans');
    search.value = ui.listQuery;
    const chips = el('div', 'plan-filter');
    chips.setAttribute('role', 'radiogroup');
    chips.setAttribute('aria-label', 'Show plans');
    const list = el('ul', 'plan-list');
    const fill = (): void => {
        const q = ui.listQuery.trim().toLowerCase();
        list.innerHTML = '';
        const counts: Record<ListFilter, number> = { all: 0, progress: 0, new: 0, complete: 0 };
        let shown = 0;
        for (const p of all) {
            const hit = !q || p.title.toLowerCase().includes(q) || p.steps.some((st) => st.title.toLowerCase().includes(q));
            if (!hit) continue;
            counts.all++;
            counts[planFilter(p)]++;
            if (ui.listFilter !== 'all' && planFilter(p) !== ui.listFilter) continue;
            list.appendChild(planRow(p));
            shown++;
        }
        for (const c of chips.querySelectorAll<HTMLElement>('[data-filter]')) {
            const n = c.querySelector('.plan-chip-count');
            if (n) n.textContent = String(counts[c.dataset.filter as ListFilter]);
        }
        if (!shown) list.appendChild(el('li', 'plan-empty plan-list-empty', q ? 'No plans match.' : 'No plans here.'));
    };
    for (const [key, label, tip] of LIST_FILTERS) {
        const c = el('button', `plan-chip${ui.listFilter === key ? ' plan-chip-on' : ''}`);
        c.type = 'button';
        c.dataset.filter = key;
        c.title = tip;
        c.setAttribute('role', 'radio');
        c.setAttribute('aria-checked', ui.listFilter === key ? 'true' : 'false');
        c.appendChild(el('span', undefined, label));
        c.appendChild(el('span', 'plan-chip-count'));
        c.addEventListener('click', () => {
            ui.listFilter = key;
            for (const o of chips.children) {
                o.classList.toggle('plan-chip-on', o === c);
                o.setAttribute('aria-checked', o === c ? 'true' : 'false');
            }
            fill();
        });
        chips.appendChild(c);
    }
    search.addEventListener('input', () => { ui.listQuery = search.value; fill(); });
    body.appendChild(chips);
    body.appendChild(list);
    fill();
}

/** One plan in the list: click it to continue; its other actions show on hover or focus. */
function planRow(p: LearningPlan): HTMLElement {
    const li = el('li', `plan-item plan-item-${planFilter(p)}`);
    const open = el('button', 'plan-item-open');
    open.type = 'button';
    open.title = p.nav ? 'Continue this plan where you left off' : 'Start this plan from its first step';
    const head = el('span', 'plan-item-head');
    head.appendChild(elMath('span', 'plan-item-title', p.title));
    const where = planFilter(p);
    if (where === 'complete') head.appendChild(el('span', 'plan-badge', 'complete'));
    else if (where === 'progress') head.appendChild(el('span', 'plan-badge plan-badge-live', 'in progress'));
    open.appendChild(head);
    open.appendChild(progressBar(p));
    open.addEventListener('click', () => startWalking(p.id));
    li.appendChild(open);

    const actions = el('div', 'plan-item-actions');
    actions.appendChild(p.status === 'complete'
        ? listIcon(ICON_RETURN, 'Reopen: mark this plan not complete again, keeping its progress', () => reopenPlan(p.id))
        : listIcon(ICON_FINISH, 'Mark complete: mark this plan done without walking the rest of it', () => completePlan(p.id)));
    actions.appendChild(ui.confirmRestart === p.id
        ? button('Restart?', () => restart(p.id), { cls: 'plan-btn-armed plan-btn-small', title: 'Click again to reset this plan\'s progress and start from step 1' })
        : listIcon(ICON_RESTART, 'Restart: start this plan over from step 1 (asks you to click again)', () => restart(p.id)));
    actions.appendChild(jsonButton(p));
    actions.appendChild(listIcon(ICON_EXPORT, 'Export this plan as a file, to back up or share', () => exportAll([p.id])));
    actions.appendChild(ui.confirmDelete === p.id
        ? button('Delete?', () => deletePlan(p.id), { cls: 'plan-btn-danger plan-btn-armed plan-btn-small', title: 'Click again to delete this plan for good' })
        : listIcon(ICON_TRASH, 'Delete this plan (asks you to click again)', () => deletePlan(p.id), 'plan-icon-danger'));
    // An armed confirm stays in view, not just on hover.
    if (ui.confirmRestart === p.id || ui.confirmDelete === p.id) li.classList.add('plan-item-armed');
    li.appendChild(actions);
    return li;
}

/** What the walk view shows of a plan's position: its step, and every step's state on the way to it. */
function walkShown(root: LearningPlan): string {
    const crumbs = breadcrumb(root, lookup);
    const inner = findInner(root, crumbs[crumbs.length - 1]?.planId) ?? root;
    return JSON.stringify([crumbs.map((c) => [c.planId, c.stepNumber]), inner.steps.map(shownState), root.status, root.nav ? lessonAhead(root) : null]);
}
/** walkShown() at the last render, so follow() knows whether anything visible changed. */
let lastWalkShown = '';

interface WalkScroll { step: string | undefined; top: number; list: number }
/** Where the step card and the step list are scrolled to: a render rebuilds both. */
function walkScroll(body: HTMLElement): WalkScroll {
    const top = body.querySelector<HTMLElement>('.plan-top');
    return { step: top?.dataset.step, top: top?.scrollTop ?? 0, list: body.querySelector('.plan-steps')?.scrollTop ?? 0 };
}
/** The same step is put back where it was read to; a new one starts at its top. The current row is kept in sight. */
function restoreWalkScroll(body: HTMLElement, was: WalkScroll): void {
    const top = body.querySelector<HTMLElement>('.plan-top');
    if (top && top.dataset.step === was.step) top.scrollTop = was.top;
    const list = body.querySelector<HTMLElement>('.plan-steps');
    if (!list) return;
    list.scrollTop = was.list;
    const row = list.querySelector('.plan-step-current')?.getBoundingClientRect(), box = list.getBoundingClientRect();
    if (!row) return;
    if (row.top < box.top) list.scrollTop -= box.top - row.top;
    else if (row.bottom > box.bottom) list.scrollTop += row.bottom - box.bottom;
}

function render(): void {
    const body = dom.body;
    if (!body) return;
    const r0 = active();
    lastWalkShown = r0 ? walkShown(r0) : '';
    const scrolled = walkScroll(body);
    body.innerHTML = '';
    body.classList.remove('plan-walk');
    const root = active();
    if (ui.mode === 'walk' && !root) ui.mode = 'list';

    const switcher = el('div', 'plan-switch');
    if (ui.mode !== 'walk' && root) {
        switcher.appendChild(button(root.title, () => { ui.mode = 'walk'; render(); },
            { cls: 'plan-btn-ghost plan-btn-icon plan-back-btn', icon: ICON_BACK, title: `Back to “${root.title}”` }));
    }
    if (switcher.childNodes.length) body.appendChild(switcher);

    if (ui.storageError) body.appendChild(el('div', 'plan-notice plan-notice-error', ui.storageError));
    if (ui.notice) body.appendChild(el('div', 'plan-notice', ui.notice));

    if (ui.asking) body.appendChild(titleForm());
    else if (ui.planning) renderPlanning(body);
    else if (ui.preview) renderPreview(body);
    else if (ui.mode === 'walk' && root) renderWalk(root, body);
    else renderList(body);
    restoreWalkScroll(body, scrolled);
    dom.btn?.classList.toggle('active', isOpen());
    dom.btn?.setAttribute('aria-expanded', String(isOpen()));
}

// ----- AI guide -----
//
// With the guide on, every time the plan shows a new step — from the
// navigator, a click in the list, or the learner reaching a plan step some
// other way — the AI is asked about that step, and its reply is spoken the way
// chat replies are (the chat's own voice and Read/Perform/Silent setting). The
// question is sent silently, so it doesn't appear as something the learner
// typed, and the chat tab isn't opened: a docked plan stays in view.

const GUIDE_KEY = 'algebench.planGuide';
let guideTimer: ReturnType<typeof setTimeout> | null = null;

/** On by default; a learner who turns it off stays off. */
function loadGuide(): boolean {
    try { return localStorage.getItem(GUIDE_KEY) !== '0'; } catch { return true; }
}

function setGuide(on: boolean): void {
    ui.guide = on;
    try { localStorage.setItem(GUIDE_KEY, on ? '1' : '0'); } catch { /* not remembered */ }
    if (!on) {
        if (guideTimer) { clearTimeout(guideTimer); guideTimer = null; }
        stopSpeaking();
    } else {
        ui.guidedKey = '';     // speak about the step on screen now — no settle delay
        if (!maybeGuide(0)) ui.notice = 'AI guide is on — it will talk you through the plan once you start walking one.';
    }
    render();
}

function stopSpeaking(): void {
    stopPresenting();   // the guide's walk-through of the step before
    // Only when this browser is actually speaking: algebenchStopTTS also asks the
    // server to kill every TTS stream, which an idle step change has no reason to do.
    try {
        if (typeof window.algebenchStopTTS !== 'function') return;
        if (typeof window.algebenchTTSActive === 'function' && !window.algebenchTTSActive()) return;
        window.algebenchStopTTS();
    } catch { /* no TTS */ }
}

/** The question the guide asks about the current step. */
function guidePrompt(root: LearningPlan, step: PlanStep, movedFrom: string | null): string {
    const crumbs = breadcrumb(root, lookup);
    const last = crumbs[crumbs.length - 1]!;   // `!` — only called while walking
    const path = crumbs.map((c) => quoted(c.title)).join(' → ');
    const lines = [
        QUOTED_NOTE,
        `I'm following my learning plan ${path}, aiming to: ${quoted(root.target.text)}.`,
        `Now on step ${last.stepNumber} of ${last.stepCount}: ${quoted(step.title)}.`,
    ];
    const open = currentBuiltin();
    if (movedFrom && open && movedFrom !== open) {
        lines.push(`The plan has just taken me out of the lesson ${quoted(lessonName(movedFrom, savedLessonTitle(root.steps, movedFrom)))} ` +
            `and into another one, ${quoted(lessonName(open, savedLessonTitle(root.steps, open)))}. ` +
            'Start by saying so in a few words, and connect it to what I was looking at before.');
    }
    const back = ui.returnedFrom;
    if (back) {
        const inner = crumbs.length ? findInner(root, last.planId) : undefined;
        const i = inner ? inner.steps.findIndex((x) => x.id === step.id) : -1;
        const next = inner && i >= 0 ? inner.steps[i + 1] : undefined;
        lines.splice(1, 1,
            `I just ${back.finished ? 'finished' : 'stepped out of, without finishing,'} the sub-plan ${quoted(back.title)}, ` +
            `and I'm back in the plan at step ${last.stepNumber} of ${last.stepCount}.`);
        lines.push(next
            ? `The next step in the plan is ${quoted(next.title)}${next.why ? `, because ${quoted(next.why)}` : ''}.`
            : 'That sub-plan was the last step of this plan.');
        lines.push(`In 2–3 short sentences: ${back.finished ? 'recap in one line what that sub-plan gave me, ' : ''}` +
            `remind me where I am in the plan and ${next ? 'what comes next' : 'that I can wrap the plan up'}, ` +
            'then ask whether I\'m ready to move on. Don\'t re-explain the sub-plan. Talk like a tutor sitting next to me.');
        return lines.join('\n');
    }
    if (step.why) lines.push(`Why this step is in the plan: ${quoted(step.why)}`);
    if (isExplain(step) && stepKind(step) === 'glossary') {
        const g = getActiveGlossary();
        const key = resolveGlossaryKey(g, step.activity.ref.glossary ?? '');
        const entry = key ? g[key] : undefined;
        lines.push(`It's the term ${quoted(step.title)}.${entry?.markdown ? ` Its definition: ${entry.markdown}` : ''}`);
        lines.push('Explain this term simply, in the context of what I\'m looking at, and how it helps with my goal.');
    } else if (isSubplan(step)) {
        const sub = 'nested' in step.subplan ? step.subplan.nested : plans.get(step.subplan.planId);
        lines.push(`This step is a sub-plan${sub ? ` with ${sub.steps.length} steps` : ''}: something to understand first.`);
        lines.push('Say briefly what it covers and why it matters here, and suggest I enter it.');
    } else if (isAssessment(step)) {
        const { questions, mode } = step.activity;
        lines.push(`This step checks what I understood: ${questions} question${questions === 1 ? '' : 's'} ${mode === 'chat' ? 'here in the chat' : 'in the notebook'}.`);
        lines.push('In one or two sentences, say what it is for and that I start it with the button in the plan. Don\'t ask the questions yourself now, and give nothing away about the answers.');
    } else if (isVisualLearning(step)) {
        lines.push('In this step you teach me with illustrations and animations you make for me, in the chat.');
        lines.push('In one or two sentences, say what we will look at and why it helps, and that I ' +
            `${step.activity.startedAt ? 'go on with it with Continue' : 'start it with Start'} in the plan. Don't teach it or make anything yet.`);
    } else {
        lines.push('Explain what I\'m looking at now and how it moves me toward my goal.');
    }
    // With the presenter on, a step is shown, not only told: the walk-through points at the view and moves its run.
    lines.push(isExplain(step) && presenterOn()
        ? 'Present it on the view as a short walk-through: point at the parts that matter and move the run to where the idea shows. '
            + 'Talk like a tutor sitting next to me, and don\'t list the plan back to me.'
        : 'Talk to me like a tutor sitting next to me: 2–4 short, conversational sentences. Don\'t list the plan back to me.');
    return lines.join('\n');
}

/**
 * If the guide is on and the plan now shows a step it hasn't spoken about,
 * speak about it. `delay` lets a jump land and a quick run of Forward clicks
 * collapse into one question about where the learner stopped; turning the
 * guide on passes 0, since nothing is moving. Returns whether a question is
 * (or will be) asked.
 */
/** Whether AI chat works here (a key is configured) — chat.ts says so once it knows. */
function chatReady(): boolean {
    return typeof window.algebenchChatAvailable === 'function' && window.algebenchChatAvailable();
}

/** A guide ask that came before chat said whether AI works here — asked once it says yes. */
let guidePending = false;

function maybeGuide(delay = 1200): boolean {
    if (!ui.guide) { ui.returnedFrom = null; ui.movedFrom = null; return false; }
    // Without AI chat the guide would only ever speak the "not available" error.
    // Availability may not be known yet (chat asks the server at startup), so
    // remember the ask; it runs if and when chat reports AI is available.
    if (!chatReady()) { guidePending = true; return false; }
    const root = active();
    const step = root?.nav ? currentStep(root, lookup) : null;
    if (!root || !step) return false;
    const crumbs = breadcrumb(root, lookup);
    const key = `${crumbs[crumbs.length - 1]?.planId}:${step.id}`;
    if (key === ui.guidedKey) return false;
    ui.guidedKey = key;
    stopSpeaking();            // a new step interrupts talk about the last one
    if (guideTimer) clearTimeout(guideTimer);
    guideTimer = setTimeout(() => {
        guideTimer = null;
        const r = active();
        const s = r?.nav ? currentStep(r, lookup) : null;
        if (!ui.guide || !r || !s || s.id !== step.id) return;
        if (typeof window.sendChatMessage !== 'function') return;
        // A visual activity needs no introduction: the tutor starts it, as Start would.
        if (isVisualLearning(s) && !s.activity.startedAt) { ui.returnedFrom = null; ui.movedFrom = null; beginVisual(s.id); return; }
        // An assessment needs none either: its questions start (a first time only; a done one waits for Try again).
        if (isAssessment(s)) {
            ui.returnedFrom = null; ui.movedFrom = null;
            if (!s.activity.run && !s.activity.attempts.length) startAssessment(s.id);
            else if (chatQuizLost(s)) resumeChatQuiz(s.id);   // after a reload the chat no longer has its questions
            return;
        }
        ui.guideThinking = true;
        if (isExplain(s) && !s.activity.check) ui.introducing = s.id;
        suppressChatWelcome();
        render();
        const back = ui.returnedFrom, moved = ui.movedFrom;   // kept for a retry of this same ask
        const question = guidePrompt(r, s, moved);
        ui.returnedFrom = null;
        ui.movedFrom = null;
        // The plan asks the chat: it follows the plan again, even after its ×.
        activityChat.wake();
        // Like any other Ask AI, tools included; only the question isn't posted.
        void window.sendChatMessage(question, { silent: true, presents: true })
            .then((accepted) => {
                // Turned away (another turn was in flight): this step hasn't
                // been spoken about yet, so ask again once the chat is free.
                if (accepted === false) {
                    if (ui.guidedKey === key) {
                        ui.guidedKey = '';
                        // Still the same step: the retry re-orients after the
                        // sub-plan, as this ask would have.
                        if (back && !ui.returnedFrom) ui.returnedFrom = back;
                        ui.movedFrom = moved ?? ui.movedFrom;
                    }
                    retryGuideWhenChatFree();
                    return;
                }
                // The reply landed after the guide was switched off, or after
                // the learner moved on: don't let it start reading aloud.
                if (!ui.guide || ui.guidedKey !== key) { stopSpeaking(); return; }
                // The explanation over (said and shown), its check question goes to the notebook.
                if (isExplain(s) && !s.activity.check) checkWhenQuiet(s.id);
            }, () => undefined)
            .finally(() => { ui.guideThinking = false; render(); });
    }, delay);
    return true;
}

// ----- a step's check question -----

/** Steps whose check question is being written. */
const checking = new Set<string>();
/** Steps whose check question waits for the explanation to end. */
const checkSoon = new Set<string>();

/** Once what is said or shown about the step is over, its check question goes to the notebook (if it has none yet and
 *  the learner is still on it). */
function checkWhenQuiet(stepId: string): void {
    if (checkSoon.has(stepId)) return;
    checkSoon.add(stepId);
    const onIt = (): boolean => { const root = active(); return !!root?.nav && currentStep(root, lookup)?.id === stepId; };
    void whenQuiet(onIt).then((still) => {
        checkSoon.delete(stepId);
        if (ui.introducing === stepId) { ui.introducing = null; render(); }
        const hit = checkHit(stepId);
        if (still && hit && !hit.step.activity.check) void askCheck(stepId);
    });
}

/** A step with a check question (an explanation, a visual activity) by id, in whichever saved plan has it. */
function checkHit(stepId: string): { record: LearningPlan; plan: LearningPlan; step: CheckStep } | null {
    const walk = (record: LearningPlan, p: LearningPlan): { record: LearningPlan; plan: LearningPlan; step: CheckStep } | null => {
        for (const s of p.steps) {
            if (s.id === stepId && isCheckable(s)) return { record, plan: p, step: s };
            const nested = nestedPlan(s), hit = nested ? walk(record, nested) : null;
            if (hit) return hit;
        }
        return null;
    };
    for (const record of plans.values()) { const hit = walk(record, record); if (hit) return hit; }
    return null;
}

function editCheck(stepId: string, edit: (s: CheckStep) => void): void {
    const hit = checkHit(stepId);
    if (!hit) return;
    const next = editPlanIn(hit.record, hit.plan.id, now(), (p) => { const s = p.steps.find((x) => x.id === stepId); if (isCheckable(s)) edit(s); });
    if (next) persist([next]);
}

/** Continue during a step's introduction: it stops (the reply awaited, the voice, the walk-through), and the check
 *  question comes now. */
function skipIntro(stepId: string): void {
    ui.introducing = null;
    window.algebenchStopReply?.();
    stopSpeaking();
    render();
    void askCheck(stepId);
}

/** Resolves once nothing is said or shown for a moment (true), or false as soon as `still()` stops holding. */
function whenQuiet(still: () => boolean, maxMs = 10 * 60_000): Promise<boolean> {
    return new Promise((done) => {
        const until = Date.now() + maxMs;
        let calm = 0;
        const tick = (): void => {
            if (!still()) { done(false); return; }
            const busy = presenting() || !!window.algebenchChatBusy?.() || (typeof window.algebenchTTSActive === 'function' && window.algebenchTTSActive());
            calm = busy ? 0 : calm + 1;
            if (calm >= 3 || Date.now() > until) { done(calm >= 3); return; }
            setTimeout(tick, 700);
        };
        setTimeout(tick, 1500);   // a walk-through starts just after its reply
    });
}

/** Show the step's check question in the notebook, writing it first when there is none (or it's not in this notebook). */
async function askCheck(stepId: string): Promise<void> {
    const hit = checkHit(stepId);
    if (!hit || checking.has(stepId)) return;
    const had = hit.step.activity.check;
    // Kept in the notebook it was written in: that one is opened for it.
    if (had && await openQuestion(had.cell, had.notebook)) return;
    // The notebook does one thing at a time.
    if (busyOps().size) { ui.notice = 'The notebook is busy. Try the check question again in a moment.'; render(); return; }
    const { step } = hit;
    checking.add(stepId);
    render();
    showNotebook();
    const cell = await nextQuestion({
        kind: 'single', check: true,
        focus: [`The check question of a step in the student's learning plan: ${step.title}.`, step.why ? `The step is about this: ${step.why}` : '',
            isVisualLearning(step) && step.activity.criterion ? `Getting it means this: ${step.activity.criterion}` : '',
            'Ask only whether they understood this step\'s idea, in one short sentence with three short options.'].filter(Boolean).join('\n'),
    }).catch(() => null);
    checking.delete(stepId);
    if (!cell) ui.notice = 'The check question could not be written. Try again from the step\'s mark.';
    else {
        const nb = activeNotebook()?.id;
        editCheck(stepId, (s) => { s.activity.check = { cell: cell.id, ...(nb ? { notebook: nb } : {}), askedAt: now() }; });
        showNotebook(cell.id);
    }
    render();
}

/** The current explanation step's check question: where it stands, and the way to it (as an assessment's card has). */
function checkLink(s: CheckStep): HTMLElement {
    const c = s.activity.check, box = el('div', 'plan-check');
    if (checking.has(s.id)) { box.appendChild(el('div', 'plan-guide-status', 'Writing the check question…')); return box; }
    // While the step is introduced, its check question comes after: Continue is the way there.
    if (!c && ui.introducing === s.id) return box;
    if (c) {
        box.appendChild(questionRows([{ cell: c.cell, ...(c.notebook ? { notebook: c.notebook } : {}),
            pill: c.passedAt ? '✓ Check question answered' : c.missedAt ? '✗ Check question: not right yet' : 'Check question: to answer',
            tone: c.passedAt ? 'passed' : c.missedAt ? 'failed' : 'pending', ...(c.missedAt && !c.passedAt ? { link: 'Answer it again' } : {}) }], render));
    }
    // None yet, or its link broken and not answered: a new one can be asked, from a row like a question's.
    if (!c) box.appendChild(questionToAsk('Check question', 'Ask it', 'A short question on this step in the notebook; answered right, the step is done', () => void askCheck(s.id)));
    else if (!c.passedAt && questionGone(c.cell)) box.appendChild(questionToAsk('New check question', 'Ask it', 'This one is gone: a new short question on this step in the notebook', () => void askCheck(s.id)));
    return box;
}

/** A check question answered right: the step is done, and the plan goes on from it when it is the current one. */
function onCheckJudged(a: JudgedAnswer): void {
    if (a.source !== 'notebook' || !a.cell) return;
    const cell = a.cell, right = a.score >= PASS_FROM;
    let stepId = '';
    for (const record of plans.values()) {
        const find = (p: LearningPlan): void => p.steps.forEach((s) => {
            const c = isCheckable(s) ? s.activity.check : undefined;
            if (c?.cell === cell && !c.passedAt) stepId = s.id;
            const nested = nestedPlan(s);
            if (nested) find(nested);
        });
        find(record);
    }
    if (!stepId) return;
    // Answered wrong: said so on the step; it can be answered again.
    if (!right) { editCheck(stepId, (s) => { s.activity.check!.missedAt = now(); });render();return; }   // `!` — found by its check
    editCheck(stepId, (s) => { s.activity.check!.passedAt = now(); s.state = 'done'; });
    render();
    // The evaluation is read aloud (and the tutor may answer): the plan goes on once that is over.
    goOnFrom(stepId);
}

/** A step finished by what the learner answered: the plan goes on from it, once what is said about it is over, if the
 *  learner is still on it. */
function goOnFrom(stepId: string): void {
    const onIt = (): boolean => { const root = active(); return !!root?.nav && currentStep(root, lookup)?.id === stepId; };
    if (!onIt()) return;
    void whenQuiet(onIt).then((still) => { const root = active(); if (still && root) apply(forward(root, lookup, now())); });
}

/** One pending "ask once the chat is free" — a later one replaces it. */
let guideRetry: ((e: Event) => void) | null = null;

function retryGuideWhenChatFree(): void {
    if (guideRetry) window.removeEventListener('algebench:chatbusy', guideRetry);
    guideRetry = (e: Event) => {
        if ((e as CustomEvent<{ busy: boolean }>).detail?.busy) return;
        window.removeEventListener('algebench:chatbusy', guideRetry!);
        guideRetry = null;
        maybeGuide(0);
    };
    window.addEventListener('algebench:chatbusy', guideRetry);
}

function guideButton(): HTMLElement {
    // The notebook's read-aloud toggle: same icon, muted when off and in the accent colour when on.
    const on = ui.guide && chatReady();
    const b = elHtml('button', `plan-head-btn plan-guide-btn${on ? '' : ' plan-guide-off'}`, SPEAKER_SVG);
    b.type = 'button';
    if (!chatReady()) {
        b.disabled = true;
        b.title = 'AI guide unavailable — AI chat isn\'t set up here (no API key), so there is no one to talk you through the steps';
    } else {
        b.title = ui.guide
            ? 'AI guide on — the AI talks you through each new step. Click to turn off.'
            : 'AI guide off — click to have the AI talk you through each new step';
    }
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.addEventListener('mousedown', (e) => e.stopPropagation());
    b.addEventListener('click', (e) => { e.stopPropagation(); setGuide(!ui.guide); refreshHeaderButtons(); });
    return b;
}

/** Re-render the header buttons (the guide toggle's icon changes). */
function refreshHeaderButtons(): void {
    const host = dom.dockEl?.querySelector('.plan-docked-btns') ?? dom.panel?.el.querySelector('.plan-header-btns');
    if (!host) return;
    host.innerHTML = '';
    for (const b of headerButtons()) host.appendChild(b);
}

// ----- panel lifecycle -----
//
// The plan shows either FLOATING (a draggable panel over the page) or DOCKED
// (pinned to the bottom of the right-hand panel, below BOTH the Doc and Chat
// tabs — so it stays in view when a proof step opens in Chat). The header's
// dock button switches between them, and the choice is remembered.

const DOCKED_KEY = 'algebench.planDocked';

function loadDocked(): boolean {
    try { return localStorage.getItem(DOCKED_KEY) === '1'; } catch { return false; }
}

function saveDocked(docked: boolean): void {
    try { localStorage.setItem(DOCKED_KEY, docked ? '1' : '0'); } catch { /* not remembered */ }
}

/** Whether the learner left the panel open: a panel they closed stays closed on the next load, plan or no plan. */
const SHOWN_KEY = 'algebench.planShown';

function leftClosed(): boolean {
    try { return localStorage.getItem(SHOWN_KEY) === '0'; } catch { return false; }
}

function saveShown(shown: boolean): void {
    try { localStorage.setItem(SHOWN_KEY, shown ? '1' : '0'); } catch { /* not remembered */ }
}

function isOpen(): boolean {
    return !!(dom.panel || dom.dockEl);
}

/** Where the plan shows: docked in the side panel, a compact popup, or fullscreen. */
type PlanPresentation = 'docked' | 'popup' | 'fullscreen';
const presentation = (): PlanPresentation => (ui.docked ? 'docked' : ui.fullscreen ? 'fullscreen' : 'popup');

/** The window buttons, as the Knowledge Graph has them: dock · compact · fullscreen · close, the current one pressed. */
function headerButtons(): HTMLElement[] {
    const cur = presentation();
    const windowBtn = (icon: string, label: string, on: boolean, act: () => void, cls = ''): HTMLElement => {
        const b = elHtml('button', `plan-head-btn plan-mode-btn${on ? ' active' : ''}${cls}`, icon);
        b.type = 'button';
        b.title = on ? `${label} (current)` : label;
        b.setAttribute('aria-label', b.title);
        if (!cls) b.setAttribute('aria-pressed', String(on));
        b.addEventListener('mousedown', (e) => e.stopPropagation());   // not a drag start
        b.addEventListener('click', (e) => { e.stopPropagation(); if (!on) act(); });
        return b;
    };
    const modes = [
        windowBtn(WINDOW_DOCK_ICON, 'Dock in the side panel', cur === 'docked', () => setPresentation('docked')),
        windowBtn(WINDOW_POPUP_ICON, 'Compact popup', cur === 'popup', () => setPresentation('popup')),
        windowBtn(WINDOW_FULLSCREEN_ICON, 'Expand to fullscreen', cur === 'fullscreen', () => setPresentation('fullscreen')),
        windowBtn(WINDOW_CLOSE_ICON, 'Close the plan (your plans stay saved)', false, closePanel, ' plan-close'),
    ];
    return ui.docked ? [guideButton(), collapseButton(), ...modes] : [guideButton(), ...modes];
}

/** Show the open plan docked, as a compact popup, or fullscreen, keeping what it shows. */
function setPresentation(p: PlanPresentation): void {
    ui.fullscreen = p === 'fullscreen';
    if ((p === 'docked') !== ui.docked) { setDocked(p === 'docked'); return; }
    applyFullscreen();
    refreshHeaderButtons();
}

/** The floating plan fills the window, or not (over a scrim, as the Knowledge Graph's fullscreen). */
function applyFullscreen(): void {
    const full = ui.fullscreen && !ui.docked;
    dom.panel?.el.classList.toggle('plan-fullscreen', full);
    document.getElementById('plan-layer')?.classList.toggle('plan-layer-full', full);
}

/** Docked only: fold the plan down to its header, leaving the side panel to Doc and Chat. */
function collapseButton(): HTMLElement {
    const b = elHtml('button', 'plan-head-btn plan-collapse-btn', ui.dockCollapsed ? ICON_EXPAND : ICON_COLLAPSE);
    b.type = 'button';
    b.title = ui.dockCollapsed ? 'Show the plan' : 'Fold the plan down to its header';
    b.setAttribute('aria-label', b.title);
    b.setAttribute('aria-expanded', ui.dockCollapsed ? 'false' : 'true');
    b.addEventListener('mousedown', (e) => e.stopPropagation());
    b.addEventListener('click', (e) => { e.stopPropagation(); setDockCollapsed(!ui.dockCollapsed); });
    return b;
}

/** One wrapper for the floating header's buttons, so they can be re-rendered in place. */
function floatingHeaderButtons(): HTMLElement {
    const wrap = el('span', 'plan-header-btns');
    for (const b of headerButtons()) wrap.appendChild(b);
    return wrap;
}

function openPanel(remember = true): void {
    if (isOpen()) return;
    if (remember) saveShown(true);
    const body = el('div', 'plan-panel-body');
    dom.body = body;
    ui.mode = active() ? 'walk' : 'list';
    if (ui.docked) mountDocked(body);
    else mountFloating(body);
    render();
}

function mountFloating(body: HTMLElement): void {
    dom.panel = createDockablePanel({
        persistKey: 'learning-plan',
        corner: 'top-right',
        title: 'Learning Plan',
        bodyEl: body,
        container: planLayer(),
        headerButtons: [floatingHeaderButtons()],
        titleAlwaysVisible: true,
        gripBottomRight: true,
        minWidth: 260,
    });
    dom.panel.el.classList.add('plan-panel');
    applyFullscreen();
}

/**
 * Pinned to the bottom of the right-hand panel, after its tab contents, so it
 * shows under Doc and Chat alike — and outside #explanation-content, so scene
 * changes (which refill that element) leave it alone.
 */
function mountDocked(body: HTMLElement): void {
    const side = document.getElementById('explanation-panel');
    if (!side) { mountFloating(body); return; }
    const host = el('section', 'plan-docked plan-panel');
    host.id = 'plan-dock-host';
    host.setAttribute('aria-label', 'Learning Plan');
    host.appendChild(dockResizeHandle(host));
    const h = loadDockHeight();
    if (h) host.style.height = `${h}px`;
    host.classList.toggle('plan-dock-collapsed', ui.dockCollapsed);
    // Same section header as the side panel's Proof and Chat sections.
    const head = elHtml('div', 'side-section-head plan-docked-head', `${PLAN_ICON}<span class="side-section-title">Learning Plan</span>`);
    const btns = el('span', 'plan-docked-btns');
    for (const b of headerButtons()) btns.appendChild(b);
    head.appendChild(btns);
    // The header folds the plan too, like a section of the side panel.
    head.addEventListener('click', (e) => {
        if (!(e.target as Element).closest('button')) setDockCollapsed(!ui.dockCollapsed);
    });
    host.appendChild(head);
    host.appendChild(body);
    side.appendChild(host);
    dom.dockEl = host;
    dockChanged();
}

/** The docked plan was put up, folded, opened or taken down: the Chat tab's sections may fold only beside an open one (side-sections.ts). */
function dockChanged(): void { window.dispatchEvent(new Event('algebench:plandock')); }

function unmount(): void {
    document.getElementById('plan-layer')?.classList.remove('plan-layer-full');
    dom.panel?.destroy();
    dom.panel = null;
    dom.dockEl?.remove();
    dom.dockEl = null;
    dockChanged();
}

/** Move the open plan between floating and docked, keeping what it shows. */
function setDocked(docked: boolean): void {
    ui.docked = docked;
    saveDocked(docked);
    const body = dom.body;
    unmount();
    if (!body) return;
    if (docked) { mountDocked(body); showSidePanel(); }
    else mountFloating(body);
    render();
}

const DOCK_HEIGHT_KEY = 'algebench.planDockHeight';
const DOCK_COLLAPSED_KEY = 'algebench.planDockCollapsed';
/** The docked plan's height bounds; CSS also leaves Doc and Chat room above it. */
const DOCK_MIN_PX = 120, DOCK_STEP_PX = 24;

function loadDockHeight(): number | null {
    try {
        const h = Number(localStorage.getItem(DOCK_HEIGHT_KEY));
        return Number.isFinite(h) && h >= DOCK_MIN_PX ? h : null;
    } catch { return null; }
}

function saveDockHeight(h: number | null): void {
    try {
        if (h === null) localStorage.removeItem(DOCK_HEIGHT_KEY);
        else localStorage.setItem(DOCK_HEIGHT_KEY, String(Math.round(h)));
    } catch { /* not remembered */ }
}

function setDockCollapsed(collapsed: boolean): void {
    ui.dockCollapsed = collapsed;
    try { localStorage.setItem(DOCK_COLLAPSED_KEY, collapsed ? '1' : '0'); } catch { /* not remembered */ }
    dom.dockEl?.classList.toggle('plan-dock-collapsed', collapsed);
    dockChanged();
    refreshHeaderButtons();
}

const STEPS_COLLAPSED_KEY = 'algebench.planStepsCollapsed', STEPS_HEIGHT_KEY = 'algebench.planStepsHeight';
const STEPS_MIN_PX = 60, STEPS_STEP_PX = 24;

/**
 * The step list's header: its label folds the list away (and back), and its top
 * edge is a grip that gives the list more or less height, the step card above
 * taking what is left. Double-click the grip for the list's natural height.
 * Both are remembered.
 */
function stepsHeader(list: HTMLElement, label: string, count: number, current: { n: number; step: PlanStep } | null): HTMLElement {
    const head = el('div', 'plan-steps-head');
    const grip = el('div', 'plan-steps-resize');
    grip.setAttribute('role', 'separator');
    grip.setAttribute('aria-orientation', 'horizontal');
    grip.setAttribute('aria-label', 'Resize the step list');
    grip.title = 'Drag to resize the steps · double-click to reset';
    grip.tabIndex = ui.stepsCollapsed ? -1 : 0;
    const toggle = elHtml('button', 'plan-section-label plan-steps-toggle',
        `<span>${label}</span><span class="plan-steps-count">${ui.stepsCollapsed && current ? `${current.n}/${count}` : count}</span>${ui.stepsCollapsed ? ICON_EXPAND : ICON_COLLAPSE}`);
    // Folded, the bar still says where the learner is: the current step, by name.
    if (ui.stepsCollapsed && current) {
        const shown = shownState(current.step);
        const now = el('span', `plan-steps-now plan-step-${shown}`);
        now.appendChild(elHtml('span', 'plan-step-mark', STATE_MARK[shown] ?? STATE_MARK.todo!));
        now.appendChild(stepTitle('plan-steps-now-title', current.step));
        toggle.insertBefore(now, toggle.querySelector('svg'));
    }
    (toggle as HTMLButtonElement).type = 'button';
    toggle.setAttribute('aria-expanded', String(!ui.stepsCollapsed));
    toggle.title = ui.stepsCollapsed ? 'Show the steps' : 'Hide the steps';
    toggle.addEventListener('click', () => {
        ui.stepsCollapsed = !ui.stepsCollapsed;
        try { localStorage.setItem(STEPS_COLLAPSED_KEY, ui.stepsCollapsed ? '1' : '0'); } catch { /* not remembered */ }
        render();
    });
    const maxPx = (): number => {
        const body = list.parentElement;
        // Leave the step card some room above the list.
        return Math.max(STEPS_MIN_PX, (body?.clientHeight ?? 400) - 200);
    };
    const setH = (h: number | null): void => {
        ui.stepsHeight = h === null ? null : Math.round(Math.max(STEPS_MIN_PX, Math.min(maxPx(), h)));
        list.style.height = ui.stepsHeight === null ? '' : `${ui.stepsHeight}px`;
        try {
            if (ui.stepsHeight === null) localStorage.removeItem(STEPS_HEIGHT_KEY);
            else localStorage.setItem(STEPS_HEIGHT_KEY, String(ui.stepsHeight));
        } catch { /* not remembered */ }
    };
    grip.addEventListener('mousedown', (e) => {
        if (e.button !== 0 || ui.stepsCollapsed) return;
        e.preventDefault();
        const startY = e.clientY, startH = list.offsetHeight;
        grip.classList.add('dragging');
        document.body.classList.add('plan-dock-resizing');
        const onMove = (m: MouseEvent): void => setH(startH - (m.clientY - startY));
        const onUp = (): void => {
            grip.classList.remove('dragging');
            document.body.classList.remove('plan-dock-resizing');
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
        };
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
    });
    grip.addEventListener('dblclick', () => { if (!ui.stepsCollapsed) setH(null); });
    grip.addEventListener('keydown', (e) => {
        if (ui.stepsCollapsed || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
        e.preventDefault();
        setH(list.offsetHeight + (e.key === 'ArrowUp' ? STEPS_STEP_PX : -STEPS_STEP_PX));
    });
    head.appendChild(grip);
    head.appendChild(toggle);
    return head;
}

/**
 * The divider between Doc/Chat and the docked plan: drag it (or focus it and
 * use the arrow keys) to give either more room; double-click to go back to
 * the plan's natural height. The height is remembered.
 */
function dockResizeHandle(host: HTMLElement): HTMLElement {
    const handle = el('div', 'plan-dock-resize');
    handle.setAttribute('role', 'separator');
    handle.setAttribute('aria-orientation', 'horizontal');
    handle.setAttribute('aria-label', 'Resize the learning plan');
    handle.title = 'Drag to resize · double-click to reset';
    handle.tabIndex = 0;
    const maxPx = (): number => {
        const side = host.parentElement;
        // Leave the tabs and some of Doc/Chat in view above the plan.
        return Math.max(DOCK_MIN_PX, (side?.clientHeight ?? 600) - 140);
    };
    const setH = (h: number): void => {
        const clamped = Math.max(DOCK_MIN_PX, Math.min(maxPx(), h));
        host.style.height = `${clamped}px`;
        saveDockHeight(clamped);
    };
    handle.addEventListener('mousedown', (e) => {
        if (e.button !== 0 || ui.dockCollapsed) return;
        e.preventDefault();
        const startY = e.clientY, startH = host.offsetHeight;
        handle.classList.add('dragging');
        document.body.classList.add('plan-dock-resizing');
        const onMove = (m: MouseEvent): void => setH(startH - (m.clientY - startY));
        const onUp = (): void => {
            handle.classList.remove('dragging');
            document.body.classList.remove('plan-dock-resizing');
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            window.dispatchEvent(new Event('resize'));
        };
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
    });
    handle.addEventListener('keydown', (e) => {
        if (ui.dockCollapsed || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
        e.preventDefault();
        setH(host.offsetHeight + (e.key === 'ArrowUp' ? DOCK_STEP_PX : -DOCK_STEP_PX));
    });
    handle.addEventListener('dblclick', () => {
        host.style.height = '';
        saveDockHeight(null);
    });
    return handle;
}

/** Open the right-hand panel if it's hidden, so the docked plan is in view. */
function showSidePanel(): void {
    const panel = document.getElementById('explanation-panel');
    if (panel?.classList.contains('hidden')) {
        panel.classList.remove('hidden');
        const handle = document.getElementById('panel-resize-handle');
        const toggle = document.getElementById('explain-toggle');
        if (handle) handle.style.display = 'block';
        if (toggle) { toggle.style.display = 'block'; toggle.classList.add('active'); }
        setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
    }
}

/** Whether the docked plan is on screen right now: the right-hand panel is open. */
function dockedVisible(): boolean {
    const panel = document.getElementById('explanation-panel');
    return !!dom.dockEl && !panel?.classList.contains('hidden');
}

/**
 * A fixed, full-page layer below the title bar for the floating panel. Not the
 * 3D view's overlay layer: that is only as wide as the view (often narrow), the
 * lesson's own info panels stack over it, and it hides in the Math view.
 */
function planLayer(): HTMLElement {
    let layer = document.getElementById('plan-layer');
    if (!layer) {
        layer = el('div');
        layer.id = 'plan-layer';
        document.body.appendChild(layer);
    }
    const bar = document.getElementById('title-bar');
    layer.style.top = `${bar ? Math.round(bar.getBoundingClientRect().bottom) : 0}px`;
    return layer;
}

function closePanel(): void {
    saveShown(false);
    ui.fullscreen = false;
    unmount();
    applyFullscreen();
    dom.body = null;
    dom.btn?.classList.remove('active');
}

/**
 * The toolbar button. Floating: toggles the panel. Docked: if the right-hand
 * panel is hidden, the plan is out of sight, so a click brings it back; only a
 * click while it's visible closes it.
 */
function onPlanButton(): void {
    if (!isOpen()) {
        // Type along's focus mode covers the side panel: there it opens as the popup, as the Knowledge Graph does.
        if (document.body.classList.contains('cp-focus-mode')) ui.docked = false;
        openPanel();
        if (ui.docked) showSidePanel();
        return;
    }
    if (ui.docked && !dockedVisible()) { showSidePanel(); return; }
    closePanel();
}

/** The status bar's Plan button, beside (left of) the Knowledge Graph's and like it. */
function buildButton(): void {
    if (document.getElementById('plan-status')) return;
    const kg = document.getElementById('kg-status');
    const bar = kg?.parentElement ?? document.getElementById('status-bar');
    if (!bar) return;
    const btn = elHtml('button', '', `${PLAN_ICON}<span class="plan-status-label">Learning Plan</span>`);
    btn.id = 'plan-status';
    btn.type = 'button';
    btn.title = 'Learning plans: a path to something you want to understand';
    btn.setAttribute('aria-label', 'Open the learning plan');
    btn.addEventListener('click', onPlanButton);
    if (kg) bar.insertBefore(btn, kg);
    else bar.appendChild(btn);
    dom.btn = btn;
}

// ----- following the learner -----

let followTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * The learner moved — through the scene tree, the proof panel, the Math view,
 * anywhere. The plan follows: it remembers the view on the current step, moves
 * to another plan step the learner reached, or notes they wandered off.
 */
/** Presentation-only changes: they adjust the view of a step, never pick another. */
const PRESENTATION_EVENTS = new Set(['algebench:sliderchange', 'algebench:camerachange', 'algebench:codetabchange']);
/** Whether a navigation (not just a slider, camera or Code tab change) happened since the last follow check. */
let followNavigated = false;

/** `ev` is what moved; none means a re-check that keeps what's been seen so far. */
function follow(ev?: Event): void {
    if (ev && !PRESENTATION_EVENTS.has(ev.type)) followNavigated = true;
    if (followTimer) clearTimeout(followTimer);
    followTimer = setTimeout(() => {
        followTimer = null;
        const root = active();
        if (!root?.nav || ui.booting) return;
        // A plan jump is still settling: look again once it has, rather than
        // drop this — the learner may have moved somewhere of their own.
        if (ui.driving) { follow(); return; }
        const here = seenView({ includeCamera: true });
        const navigated = followNavigated;
        followNavigated = false;
        // A step with no place of its own (an assessment, a sub-plan, a term) leaves the last step's view on screen.
        // While the learner is still there, opening a panel for the assessment is not going back to that step.
        const place = placeKey(here), stayed = placeSeen === null || placeSeen === place;
        placeSeen = place;
        const on = currentStep(root, lookup);
        if (stayed && on && !hasPlace(on)) return;
        // An activity under way goes where the tutor and the learner take it: that is not leaving its step.
        if (running()) return;
        const r = recordView(root, lookup, here, now());
        // Only sliders, the camera or the Code tab changed: the current step's resume view is
        // updated, but the plan never follows to another step for that (from a
        // sub-plan or glossary step it would match an earlier scene step).
        if (!navigated && r.moved) return;
        // Still exactly where the plan put the learner (its own jump's events,
        // or a Return/Finish landing back where a sub-plan was entered): that
        // is not the learner choosing another step, so the plan doesn't move.
        // Once they go somewhere else, following resumes as normal.
        if (landedAt !== null && locationKey(here) === landedAt) {
            if (r.moved) return;
        } else {
            landedAt = null;
        }
        persist(r.changed);
        // Re-render only when what the panel shows changed. Most checks just
        // record the camera or a slider on the current step, many times a
        // second while a scene animates; rebuilding then would restart every
        // button's tooltip delay, so hovering never showed one. recordView
        // returns updated copies and persist() swaps them into `plans`, so
        // the signature reads the plan as it is now, not `root` from before.
        const current = active();
        const shown = current ? walkShown(current) : '';
        if (r.onStep !== ui.onStep || shown !== lastWalkShown) {
            ui.onStep = r.onStep;
            render();
        }
        if (r.moved) maybeGuide();
    }, 250);
}

/**
 * main.ts calls this once the first scene has loaded; after a short settle
 * (the scene↔proof syncs it sets off), navigation counts as the learner moving.
 */
export function planBootDone(): void {
    // Booting ends once the initial view has settled — no navigation or camera
    // event for BOOT_QUIET_MS (an exact-camera deep link animates, then the
    // camera watcher reports it) — or after BOOT_MAX_MS at the latest.
    const BOOT_QUIET_MS = 700, BOOT_MAX_MS = 4000;
    let quiet: ReturnType<typeof setTimeout> | null = null;
    const end = (): void => {
        if (!ui.booting) return;
        for (const ev of FOLLOW_EVENTS) window.removeEventListener(ev, bump);
        if (quiet) clearTimeout(quiet);
        clearTimeout(cap);
        ui.booting = false;
        // Load-time events don't carry over: a follow check they scheduled is
        // dropped, so the first real event after boot is judged on its own.
        if (followTimer) { clearTimeout(followTimer); followTimer = null; }
        followNavigated = false;
        // The walk keeps its saved position; whether that step is what's on
        // screen now is worked out fresh, so "Back to step" shows after a
        // reload that landed somewhere else.
        placeSeen = placeKey(captureViewState());
        const root = active();
        if (root?.nav) {
            ui.onStep = viewShowsCurrentStep(root, lookup, seenView({ includeCamera: true }));
            render();
        }
    };
    const bump = (): void => { if (quiet) clearTimeout(quiet); quiet = setTimeout(end, BOOT_QUIET_MS); };
    const cap = setTimeout(end, BOOT_MAX_MS);
    for (const ev of FOLLOW_EVENTS) window.addEventListener(ev, bump);
    bump();
}

/** The events that mean the learner (or a load) moved the view. */
const FOLLOW_EVENTS = ['algebench:navchange', 'algebench:proofchange', 'algebench:viewchange',
    'algebench:selectionchange', 'algebench:sliderchange', 'algebench:panelchange',
    'algebench:camerachange', 'algebench:codetabchange'] as const;

/** Wire the Plan button, restore the plan being walked, and follow navigation. */
export async function setupPlanUi(): Promise<void> {
    ui.docked = loadDocked();
    try { ui.dockCollapsed = localStorage.getItem(DOCK_COLLAPSED_KEY) === '1'; } catch { /* default open */ }
    try {
        ui.stepsCollapsed = localStorage.getItem(STEPS_COLLAPSED_KEY) === '1';
        const h = Number(localStorage.getItem(STEPS_HEIGHT_KEY));
        ui.stepsHeight = h >= STEPS_MIN_PX ? h : null;
    } catch { /* defaults */ }
    ui.guide = loadGuide();
    window.addEventListener(JUDGED_EVENT, (e) => onCheckJudged((e as CustomEvent<JudgedAnswer>).detail));
    setupAssessments({
        plans: () => plans.values(),
        // New steps after the end of the plan: it is no longer finished.
        save: (record) => { persist([record]); if (record.id === ui.activeId) ui.finished = false; },
        render, newId, whenQuiet, passed: goOnFrom,
        notice: (text) => { ui.notice = text; render(); },
        view: () => captureViewState({ includeCamera: true }),
        outline: (step) => {
            const root = active(), home = root ? homeLesson(root) : '';
            const box = el('div', 'plan-op-step');
            box.appendChild(stepHead(step, home));
            const nested = nestedPlan(step);
            if (nested) box.appendChild(previewSteps(nested.steps, home));
            return box;
        },
    });
    setupVisualLearning({
        plans: () => plans.values(),
        save: (record) => persist([record]),
        render,
        notice: (text) => { ui.notice = text; render(); },
        current: () => { const root = active(); return root?.nav ? currentStep(root, lookup) : null; },
        // Once the tutor has shown and talked the activity through, its check question goes to the notebook.
        begun: (stepId, turn) => {
            const hit = checkHit(stepId);
            if (hit && !hit.step.activity.check) { ui.introducing = stepId; render(); }
            void turn.catch(() => undefined).then(() => checkWhenQuiet(stepId));
        },
        takeOver: () => {
            // The guide had this step to introduce; the tutor has it now.
            const root = active(), crumbs = root ? breadcrumb(root, lookup) : [], last = crumbs[crumbs.length - 1];
            if (guideTimer) { clearTimeout(guideTimer); guideTimer = null; }
            if (last) ui.guidedKey = `${last.planId}:${last.stepId}`;
            stopSpeaking();
            activityChat.wake();
        },
    });
    setActivitySource({
        context: () => { const root = active(); return root?.nav && activityChat.on() ? activityChatContext(root, lookup, visualName, conceptLabel) : null; },
        step: () => walkedStep,
        about: () => { const a = running()?.activity; return a ? `For a learning activity: ${a.instructions}${a.criterion ? `\nThe learner should come away able to show: ${a.criterion}` : ''}` : ''; },
        finish: finishActivity,
        wake: () => activityChat.wake(),
    });
    // Load before the button exists: a plan created or imported while the
    // first list() is pending would be wiped when it lands.
    await reloadPlans();
    buildButton();
    const id = getActivePlanId();
    if (id && plans.get(id)?.nav) ui.activeId = id;
    else setActivePlanId(null);
    followWalk();
    // The guide toggle shows whether AI chat works here once chat.ts knows.
    window.addEventListener('algebench:chatavailability', () => {
        refreshHeaderButtons();
        // Only an ask the learner's own move made (a walk restored on reload
        // never asks, so it stays quiet).
        if (guidePending && chatReady()) { guidePending = false; maybeGuide(0); }
    });
    // Whether a proof counts as on screen depends on the side panel being
    // shown (seenView), and its toggles only flip a class: watch the class.
    const side = document.getElementById('explanation-panel');
    if (side && typeof MutationObserver === 'function') {
        new MutationObserver(() => follow(new Event('algebench:panelvisibility'))).observe(side, { attributes: true, attributeFilter: ['class'] });
    }
    for (const ev of FOLLOW_EVENTS) {
        window.addEventListener(ev, follow);
    }
    // Lessons are named by their titles, which arrive after the first render.
    window.addEventListener('algebench:lessons', () => { if (ui.mode === 'walk' && !ui.asking) render(); });
    // "Learn this" anywhere in the app (a glossary tip, say): plan a path to it.
    window.addEventListener(PLAN_REQUEST_EVENT, (e) => {
        const target = (e as CustomEvent<{ target?: unknown }>).detail?.target;
        if (typeof target === 'string') void requestPlan(target);
    });
    window.algebenchPlanAvailable = true;
    if (ui.activeId && !leftClosed()) openPanel(false);
}
