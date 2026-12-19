// ============================================================
// plan-assess-ui.ts — Doing a plan's assessments, and deciding what follows.
//
// An assessment uses what the app already has: the notebook's question
// generator and its grading, or the chat's Quiz Mode. Both tell when an answer
// was judged (JUDGED_EVENT, notebook/ops.ts) and both update the Concept
// Progress Index themselves; here the answer is added to the plan's record of
// the assessment (plan-assess.ts).
//
// Not passed → the planner is asked what would help (learning_plan, operation
// `revise`). What comes back is shown as a proposal; the plan changes only when
// the learner applies it.
// ============================================================

import { openChatPanel } from '/labels.js';
import { button, el, elMath, quoted, QUOTED_NOTE } from '/plan-dom.js';
import { invokeExpert } from '/expert-client.js';
import { fetchLearningContext } from '/learning-context.js';
import { PLAN_EXPERT, PLAN_TIMEOUT_MS, newRevision, readRevisionReply, reviseRequest, whereFromView } from '/plan-request.js';
import {
    acceptRevision, addAnswer, aheadOutside, assessments, editPlanIn, judge, objectiveStandings, proposedRevision, propose, rejectRevision, revisedSteps, startRun, withActivity,
} from '/plan-assess.js';
import type { ObjectiveStanding } from '/plan-assess.js';
import { nestedPlan } from '/plan-core.js';
import type { AssessmentAttempt, AssessmentStep, LearningPlan, PlanObjective, PlanStep, RevisionOp } from '/plan-core.js';
import { activitySource } from '/activity-chat.js';
import { JUDGED_EVENT, busyOps, nextQuestion, showNotebook } from '/notebook/ops.js';
import { questionGone, questionRows } from '/plan-questions.js';
import type { QuestionRow } from '/plan-questions.js';
import { PARTIAL_FROM, PASS_FROM } from '/plan-assess.js';
import type { JudgedAnswer } from '/notebook/ops.js';
import type { ViewState } from '/view-state.js';

/** What the panel gives this module. */
export interface AssessHost {
    plans: () => Iterable<LearningPlan>;
    save: (record: LearningPlan) => void;
    render: () => void;
    notice: (text: string) => void;
    view: () => ViewState;
    newId: () => string;
    /** A planned step in outline: its title, tags and, for a sub-plan, its steps. */
    outline: (step: PlanStep) => HTMLElement;
    /** An assessment passed: the plan goes on from it (when it is the current step, once the tutor has finished). */
    passed: (stepId: string) => void;
    /** Resolves once nothing is said, shown or asked for a moment (true), or false once `still()` stops holding. */
    whenQuiet: (still: () => boolean) => Promise<boolean>;
}

let host: AssessHost;

/** Work under way, by assessment step: what it is doing, for its card. Nothing here survives a reload; the plan does. */
const busy = new Map<string, 'question' | 'revising' | 'waiting'>();
/** Chat quizzes asked in this page: a quiz started before a reload is no longer in the chat, which a reload empties. */
const askedHere = new Set<string>();
/** A chat quiz under way whose questions the chat no longer has (the page was reloaded since they were asked). */
export const chatQuizLost = (step: AssessmentStep): boolean => step.activity.mode === 'chat' && !!step.activity.run && !askedHere.has(step.id);
/** Ask a lost chat quiz again (the guide, coming to it after a reload). */
export function resumeChatQuiz(stepId: string): void { void quizInChat(stepId); }

/** Why the last try to get a proposal gave none. */
const failed = new Map<string, string>();

export function setupAssessments(h: AssessHost): void {
    host = h;
    window.addEventListener(JUDGED_EVENT, (e) => onJudged((e as CustomEvent<JudgedAnswer>).detail));
}

// ----- the saved plan an assessment is in -----

interface Found { record: LearningPlan; plan: LearningPlan; step: AssessmentStep }

function find(stepId: string): Found | null {
    for (const record of host.plans()) {
        const hit = assessments(record).find((a) => a.step.id === stepId);
        if (hit) return { record, ...hit };
    }
    return null;
}

/** Put a changed step back in its plan and save. */
function saveStep(f: Found, step: AssessmentStep): void {
    const next = editPlanIn(f.record, f.plan.id, Date.now(), (p) => { p.steps = p.steps.map((s) => (s.id === step.id ? step : s)); });
    if (next) host.save(next);
}

function savePlan(f: Found, plan: LearningPlan): void {
    const next = editPlanIn(f.record, f.plan.id, Date.now(), (p) => {
        for (const k of Object.keys(p)) delete (p as unknown as Record<string, unknown>)[k];
        Object.assign(p, plan);
    });
    if (next) host.save(next);
}

/** The objectives a step of this record can serve: the outer plan's, and those of the plan it is in. */
function objectivesOf(f: Found): PlanObjective[] {
    return f.plan === f.record ? f.plan.objectives ?? [] : [...(f.record.objectives ?? []), ...(f.plan.objectives ?? [])];
}

/** The concepts it tests: its own, else those of the objectives it serves. */
function conceptsOf(f: Found): string[] {
    if (f.step.concepts?.length) return f.step.concepts;
    const served = new Set(f.step.objectives ?? []);
    return [...new Set(objectivesOf(f).filter((o) => served.has(o.id)).flatMap((o) => o.concepts))];
}

// ----- doing it -----

/** Which of the notebook's objectives (notebook/objectives.ts) suits a kind of plan objective. */
const NOTEBOOK_OBJECTIVE: Record<string, string> = {
    concept: 'misconception_detection', reasoning: 'tradeoff_analysis', application: 'algorithm_selection',
    algorithm: 'pattern_recognition', invariant: 'invariant_reasoning', transfer: 'conceptual_transfer',
};

const chatReady = (): boolean => typeof window.sendChatMessage === 'function' && !!window.algebenchChatAvailable?.();

/** Start an assessment (its Start, or the guide on coming to it). */
export function startAssessment(stepId: string): void {
    const f = find(stepId);
    if (!f) return;
    if (f.step.activity.mode === 'chat' && !chatReady()) { host.notice('AI chat is not available here, so this assessment cannot be done. You can skip it.'); return; }
    failed.delete(stepId);
    saveStep(f, startRun(f.step, Date.now()));
    host.render();
    if (f.step.activity.mode === 'chat') void quizInChat(stepId);
    else void ask(stepId);
}

/** The next question of a notebook assessment, about its concepts and criterion. */
async function ask(stepId: string): Promise<void> {
    const f = find(stepId);
    if (!f?.step.activity.run || busy.has(stepId)) return;
    // The notebook does one thing at a time.
    if (busyOps().size) { host.notice('The notebook is busy. Try again in a moment.'); return; }
    const concepts = conceptsOf(f), served = new Set(f.step.objectives ?? []);
    const kind = objectivesOf(f).find((o) => served.has(o.id))?.kind ?? '';
    busy.set(stepId, 'question');
    host.render();
    showNotebook();
    const n = f.step.activity.run.answers.length + 1;
    const cell = await nextQuestion({
        ...(concepts.length ? { concepts } : {}),
        ...(NOTEBOOK_OBJECTIVE[kind] ? { objective: NOTEBOOK_OBJECTIVE[kind] } : {}),
        focus: [
            `This is question ${n} of ${f.step.activity.questions} of an assessment in the student's learning plan: ${f.step.title}.`,
            f.step.activity.criterion ? `Their answers must show this: ${f.step.activity.criterion}.` : '',
            f.step.activity.questions > 1 ? 'Each question tests a different part of it.' : '',
        ].filter(Boolean).join('\n'),
    }).catch(() => null);
    busy.delete(stepId);
    const now = find(stepId);
    if (!cell) host.notice('The question could not be written. Try again.');
    else if (now?.step.activity.run) {
        saveStep(now, withActivity(now.step, { run: { ...now.step.activity.run, cells: [...now.step.activity.run.cells, cell.id] } }));
        showNotebook(cell.id);
    }
    host.render();
}

/**
 * Hand the questions to the tutor: Quiz Mode, on what this assessment is about. Its verdicts come back one by one.
 * Once the tutor is done with what it is saying (the guide's introduction of the step, read aloud): the quiz is asked
 * after it, not over it.
 */
async function quizInChat(stepId: string): Promise<void> {
    if (busy.get(stepId) === 'waiting') return;
    busy.set(stepId, 'waiting');
    host.render();
    const startedAt = find(stepId)?.step.activity.run?.startedAt;
    const still = (): boolean => { const x = find(stepId); return !!x?.step.activity.run && x.step.activity.run.startedAt === startedAt; };
    const go = await host.whenQuiet(still);
    busy.delete(stepId);
    host.render();
    if (!go) return;
    const f = find(stepId);
    if (!f?.step.activity.run) return;
    const left = f.step.activity.questions - f.step.activity.run.answers.length;
    const many = left === 1 ? 'one question' : `${left} questions, one at a time`;
    const had = f.step.activity.run.answers.length;
    const prompt = [
        QUOTED_NOTE,
        `This is an assessment in my learning plan: ${quoted(f.step.title)}.`,
        `Start Quiz Mode and ask me ${many}, each on a different part of what it checks.`,
        had ? `${had === 1 ? 'One answer' : `${had} answers`} of mine ${had === 1 ? 'was' : 'were'} already judged and recorded: don't judge ${had === 1 ? 'it' : 'them'} again, ask me ${left === 1 ? 'the next question' : 'the next questions'}, on other parts.` : '',
        f.step.activity.criterion ? `My answers should show this: ${quoted(f.step.activity.criterion)}.` : '',
        'Don\'t tell me that beforehand, and don\'t explain the subject first: I want to find out what I know. Wait for my answer to each question, '
            + `judge it and record it. After the last one, say in a sentence or two how it went, then end Quiz Mode.`,
    ].filter(Boolean).join('\n');
    askedHere.add(stepId);
    host.render();
    openChatPanel();
    activitySource().wake();   // the plan asks the chat: it follows the plan again
    void window.sendChatMessage(prompt, { display: `Quiz me: ${f.step.title}`, asked: true });
}

/** An answer was judged somewhere in the app: is it one of ours? */
function onJudged(a: JudgedAnswer): void {
    let hit: Found | null = null;
    for (const record of host.plans()) for (const x of assessments(record)) {
        const run = x.step.activity.run;
        if (!run || x.step.activity.mode !== a.source || (a.source === 'notebook' && !(a.cell && run.cells.includes(a.cell)))) continue;
        // The chat has one quiz at a time: the one started last.
        if (!hit || run.startedAt > hit.step.activity.run!.startedAt) hit = { record, ...x };   // `!` — only steps with a run get here
    }
    if (!hit) return;
    // A notebook question counts once, by its first answer: a second try follows feedback that gave it away.
    const key = a.source === 'notebook' ? a.cell! : a.id;
    // A chat answer judged a second time (the same words) counts once.
    if (a.source === 'chat' && a.feedback && hit.step.activity.run?.answers.some((x) => x.feedback === a.feedback)) return;
    const { step, attempt } = addAnswer(hit.step, { key, question: a.question, feedback: a.feedback, score: a.score, concepts: a.concepts }, Date.now(), host.newId);
    if (step === hit.step) return;
    saveStep(hit, step);
    host.render();
    if (attempt?.outcome === 'passed') host.passed(step.id);
    else if (attempt) void askForRevision(step.id);
}

function stopRun(stepId: string): void {
    const f = find(stepId);
    if (!f) return;
    const step = withActivity(f.step, {});   // a copy
    delete step.activity.run;
    saveStep(f, step);
    host.render();
}

// ----- what follows -----

const lastAttempt = (step: AssessmentStep): AssessmentAttempt | undefined => step.activity.attempts[step.activity.attempts.length - 1];

/** Nested plans between the saved record and the plan itself. */
function depthIn(record: LearningPlan, planId: string): number {
    const walk = (p: LearningPlan, d: number): number => {
        if (p.id === planId) return d;
        for (const s of p.steps) { const nested = nestedPlan(s), hit = nested ? walk(nested, d + 1) : -1; if (hit >= 0) return hit; }
        return -1;
    };
    return Math.max(0, walk(record, 0));
}

/** Ask the planner what would help after the last attempt. The answer is a proposal, or why the plan is fine as it is. */
async function askForRevision(stepId: string): Promise<void> {
    const f = find(stepId);
    const attempt = f && lastAttempt(f.step);
    if (!f || !attempt || attempt.outcome === 'passed' || busy.has(stepId)) return;
    busy.set(stepId, 'revising');
    failed.delete(stepId);
    host.render();
    const weak = judge(attempt.answers).weak, objectives = objectivesOf(f), view = host.view(), target = f.record.target.text || f.record.title;
    let reason = '';
    try {
        const context = await fetchLearningContext({
            target: target.slice(0, 2000), where: whereFromView(view), seeds: weak.slice(0, 20),
            focus: `An assessment was ${attempt.outcome === 'partial' ? 'partly passed' : 'not passed'}. It checked: ${f.step.activity.criterion || f.step.title}. `
                + attempt.answers.filter((a) => a.score < 0.7).map((a) => a.feedback).join(' ').slice(0, 1200),
        });
        const raw = await invokeExpert(PLAN_EXPERT, reviseRequest({ plan: f.plan, target, objectives, depth: depthIn(f.record, f.plan.id), step: f.step, attempt, view, context, later: aheadOutside(f.record, f.plan.id) }),
            { timeoutMs: PLAN_TIMEOUT_MS });
        // The learner may have gone on, done it again or deleted the plan meanwhile.
        const now = find(stepId);
        if (!now || lastAttempt(now.step)?.id !== attempt.id) return;
        const reply = readRevisionReply(raw, now.plan, objectives, Date.now(), host.newId);
        if (reply.kind === 'revision') {
            const r = revisedSteps(now.plan, stepId, reply.ops);
            if ('error' in r) reason = `The change that came back no longer fits the plan: ${r.error}.`;
            else savePlan(now, propose(now.plan, newRevision(reply, stepId, attempt.id, Date.now(), host.newId)));
        } else if (reply.kind === 'none') {
            const note = reply.why || 'The rest of the plan already covers this.';
            saveStep(now, withActivity(now.step, { attempts: now.step.activity.attempts.map((a) => (a.id === attempt.id ? { ...a, note } : a)) }));
        } else reason = reply.reason;
    } catch (e) {
        reason = (e as Error).message || 'The planner could not be reached.';
    } finally {
        busy.delete(stepId);
        if (reason) failed.set(stepId, reason);
        host.render();
    }
}

function decide(plan: LearningPlan, checkpoint: string, revisionId: string, accept: boolean): void {
    const f = find(checkpoint);
    if (!f || f.plan.id !== plan.id) return;
    if (accept) {
        const r = acceptRevision(f.plan, revisionId, Date.now());
        if ('error' in r) {
            // Nothing half-applied: the plan stays, and the proposal, which can no longer be applied, is closed.
            savePlan(f, rejectRevision(f.plan, revisionId, Date.now()));
            host.notice(`The plan has changed since this was proposed, so it was left as it is: ${r.error}.`);
        } else {
            savePlan(f, r.plan);
            host.notice('Plan updated. What you have done so far is unchanged.');
        }
    } else savePlan(f, rejectRevision(f.plan, revisionId, Date.now()));
    host.render();
}

// ----- showing it -----

const OUTCOME: Record<AssessmentAttempt['outcome'], [string, string]> = {
    passed: ['Passed', 'plan-outcome-passed'], partial: ['Partly there', 'plan-outcome-partial'], failed: ['Not there yet', 'plan-outcome-failed'],
};
const percent = (x: number): string => `${Math.round(x * 100)}%`;

function status(text: string): HTMLElement { return el('div', 'plan-guide-status', text); }

/** The current step's card, when the step is an assessment: what it checks, where it stands, and the way on. */
export function assessmentCard(step: AssessmentStep): HTMLElement {
    const box = el('div', 'plan-assess');
    const n = step.activity.questions, where = step.activity.mode === 'chat' ? 'a quiz in the chat' : 'in the notebook';
    if (step.activity.criterion) {
        const c = elMath('div', 'plan-assess-criterion', step.activity.criterion);
        c.prepend(el('span', 'plan-assess-label', 'What your answers should show: '));
        box.appendChild(c);
    }
    box.appendChild(el('div', 'plan-muted', `${n} question${n === 1 ? '' : 's'}, ${where}`));
    const last = lastAttempt(step), doing = busy.get(step.id), row = el('div', 'plan-tools');
    if (last && !step.activity.run) {
        const [label, cls] = OUTCOME[last.outcome];
        const line = el('div', 'plan-assess-result');
        line.appendChild(el('span', `plan-outcome ${cls}`, label));
        line.appendChild(el('span', 'plan-muted', `${percent(last.score)}${step.activity.attempts.length > 1 ? ` · attempt ${step.activity.attempts.length}` : ''}`));
        box.appendChild(line);
        if (last.note) box.appendChild(elMath('div', 'plan-current-why', last.note));
        // Its questions, each with a link to it in the notebook.
        if (step.activity.mode === 'notebook') box.appendChild(questionRows(last.answers.map((a, i) => answeredRow(a.key, i, a.score)), host.render));
    }
    if (step.activity.run) {
        const done = step.activity.run.answers.length, open = openCell(step);
        box.appendChild(status(doing === 'question' ? `Writing question ${done + 1} of ${n}…`
            : doing === 'waiting' ? 'The quiz starts in the chat once the tutor has finished speaking…'
            : chatQuizLost(step) ? `Question ${done + 1} of ${n}: the page was reloaded, so the chat lost it. Ask again to go on.`
            : step.activity.mode === 'chat' ? `Question ${done + 1} of ${n}: the tutor asks it in the chat; answer it there` : `Question ${done + 1} of ${n}`));
        if (step.activity.mode === 'notebook') {
            // The questions answered so far, then the one waiting: each with a link to it.
            const runRows = step.activity.run.answers.map((a, i) => answeredRow(a.key, i, a.score));
            if (open) runRows.push({ cell: open, pill: `Question ${done + 1}`, tone: 'pending' });
            if (runRows.length) box.appendChild(questionRows(runRows, host.render));
        }
        if (doing !== 'question' && doing !== 'waiting') {
            if (step.activity.mode === 'chat') {
                const lost = chatQuizLost(step);
                if (!lost) row.appendChild(button('Go to the chat', goToChat, { cls: 'plan-btn-primary', title: 'Open the chat, where the question waits for your answer' }));
                row.appendChild(button('Ask again', () => void quizInChat(step.id), { cls: lost ? 'plan-btn-primary' : 'plan-btn-ghost', title: 'Ask the tutor for the remaining questions again' }));
            } else if (open) {
                row.appendChild(button('Another one', () => void ask(step.id), { cls: 'plan-btn-ghost', title: 'Write a different question instead of this one' }));
            } else {
                row.appendChild(button(done ? 'Next question' : 'Ask the question', () => void ask(step.id), { cls: 'plan-btn-primary', title: 'Write the next question of this assessment in the notebook' }));
            }
            row.appendChild(button('Stop', () => stopRun(step.id), { cls: 'plan-btn-ghost', title: 'Stop this assessment. Answers you gave still count in your progress.' }));
        }
    } else if (doing === 'revising') {
        box.appendChild(status('Looking at what would help from here…'));
    } else {
        row.appendChild(button(last ? 'Try again' : 'Start', () => startAssessment(step.id),
            { cls: last ? '' : 'plan-btn-primary', title: step.activity.mode === 'chat' ? 'The tutor asks you the questions in the chat' : 'Write the first question in the notebook' }));
        if (failed.has(step.id)) box.appendChild(el('div', 'plan-muted', failed.get(step.id)));
        if (last && last.outcome !== 'passed' && !last.note && !answered(step, last)) {
            row.appendChild(button('Suggest changes', () => void askForRevision(step.id), { title: 'Ask the planner what to add or change after this result. Nothing changes until you apply it.' }));
        }
    }
    if (row.childNodes.length) box.appendChild(row);
    return box;
}

/** The chat, open, with its input ready for the answer. */
function goToChat(): void {
    openChatPanel();
    const input = document.getElementById('chat-input') as HTMLTextAreaElement | null;
    input?.focus();
}

/** The notebook question of this run still waiting for an answer. */
function openCell(step: AssessmentStep): string | null {
    const id = step.activity.run?.cells[step.activity.run.cells.length - 1];
    if (!id || step.activity.run!.answers.some((a) => a.key === id)) return null;   // `!` — id came from it
    return questionGone(id) ? null : id;
}

const QUESTION_MARK = { passed: '✓', partial: '◐', failed: '✗' } as const;

/** An answered question's row: its number, its score, and how that went. */
function answeredRow(cell: string, i: number, score: number): QuestionRow {
    const tone = score >= PASS_FROM ? 'passed' : score >= PARTIAL_FROM ? 'partial' : 'failed';
    return { cell, pill: `${QUESTION_MARK[tone]} Question ${i + 1} · ${percent(score)}`, tone };
}

/** Whether this attempt already led to a proposal, decided or not. */
function answered(step: AssessmentStep, a: AssessmentAttempt): boolean {
    return !!find(step.id)?.plan.revisions?.some((r) => r.attempt === a.id);
}

const OP_LABEL: Record<RevisionOp['op'], string> = { insert: 'Add', replace: 'Replace', remove: 'Remove', move: 'Move' };

/** The proposal waiting in `plan`, as a card: why, each change, and the decision. Null when there is none. */
export function proposalCard(plan: LearningPlan): HTMLElement | null {
    const rev = proposedRevision(plan);
    if (!rev) return null;
    const box = el('section', 'plan-proposal');
    box.setAttribute('aria-label', 'Proposed changes to the plan');
    box.appendChild(el('div', 'plan-current-meta', 'Proposed changes'));
    if (rev.rationale) box.appendChild(elMath('div', 'plan-current-why', rev.rationale));
    const titles = new Map(plan.steps.map((s) => [s.id, s.title]));
    const list = el('ul', 'plan-ops');
    let before: string | null = null;
    for (const o of rev.ops) {
        const li = el('li', `plan-op plan-op-${o.op}`);
        li.appendChild(el('span', 'plan-op-label', OP_LABEL[o.op]));
        const head = el('div', 'plan-op-body');
        if (o.op === 'insert' && o.new) head.appendChild(host.outline(o.new));
        else if (o.op === 'replace' && o.new) {
            const both = el('div', 'plan-op-both');
            both.appendChild(elMath('del', 'plan-op-old', o.title));
            both.appendChild(host.outline(o.new));
            head.appendChild(both);
        } else head.appendChild(elMath(o.op === 'remove' ? 'del' : 'span', 'plan-preview-step-title', o.title));
        li.appendChild(head);
        if (o.op === 'insert' || o.op === 'move') {
            const same = before === o.after && o.op === 'insert';   // several in a row: they follow each other
            head.appendChild(elMath('div', 'plan-muted', same ? 'then' : `after ${titles.get(o.after) ?? 'the assessment'}`));
            before = o.op === 'insert' ? o.after : null;
        } else before = null;
        if (o.why) head.appendChild(elMath('div', 'plan-current-why', o.why));
        list.appendChild(li);
    }
    box.appendChild(list);
    const row = el('div', 'plan-tools');
    row.appendChild(button('Apply changes', () => decide(plan, rev.checkpoint, rev.id, true), { cls: 'plan-btn-primary', title: 'Change the rest of the plan as shown. Steps you have done stay as they are.' }));
    row.appendChild(button('Keep my plan', () => decide(plan, rev.checkpoint, rev.id, false), { title: 'Leave the plan as it is' }));
    box.appendChild(row);
    return box;
}

const STANDING: Record<ObjectiveStanding, [string, string]> = {
    shown: ['shown', 'plan-outcome-passed'], partly: ['partly', 'plan-outcome-partial'],
    'not yet': ['not yet', 'plan-outcome-failed'], 'not assessed': ['not assessed', ''],
};

/** How many of the plan's objectives the assessments have shown, in words; empty for a plan without objectives. */
export function objectivesSummary(plan: LearningPlan): string {
    const all = objectiveStandings(plan);
    return all.length ? `${all.filter((o) => o.standing === 'shown').length} of ${all.length} objectives shown` : '';
}

/** The plan's objectives and where the learner stands on each: by assessment only, never by steps walked. */
export function objectivesSection(plan: LearningPlan, opts: { open: boolean; onToggle: (open: boolean) => void; standings?: boolean }): HTMLElement | null {
    const all = objectiveStandings(plan);
    if (!all.length) return null;
    const box = el('details', 'plan-objectives');
    box.open = opts.open;
    box.addEventListener('toggle', () => opts.onToggle(box.open));
    const head = el('summary', 'plan-section-label', 'Objectives');
    if (opts.standings !== false) {
        head.appendChild(el('span', 'plan-objectives-count', objectivesSummary(plan).replace(' objectives', '')));
        head.title = 'What you will be able to do. Walking the steps does not count here: only assessments do.';
    }
    box.appendChild(head);
    const list = el('ul', 'plan-objective-list');
    for (const { objective, standing } of all) {
        const li = el('li', 'plan-objective');
        const row = el('div', 'plan-objective-row');
        row.appendChild(elMath('span', 'plan-objective-text', objective.text));
        if (opts.standings !== false) row.appendChild(el('span', `plan-outcome ${STANDING[standing][1]}`, STANDING[standing][0]));
        li.appendChild(row);
        if (objective.criterion) li.appendChild(elMath('div', 'plan-muted', objective.criterion));
        list.appendChild(li);
    }
    box.appendChild(list);
    return box;
}
