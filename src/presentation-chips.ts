// ============================================================
// presentation-chips.ts — What follows a presentation, as suggested prompts.
//
// When a walk-through has played (one the chat answered with, or one narrated
// as the lesson plays), two chips come first in the suggested prompts:
//
// - Quick check: one very short question on what it said (the check question
//   a learning plan step ends with), judged by the notebook.
// - Animation: an animation of what it explained, docked in the Code panel's
//   Animation tab (its card's notebook button keeps it in the notebook).
//
// Nothing is made until a chip is clicked; then the chip becomes the way back
// to what was made. Each reads as a plan step's question row
// (plan-questions.ts): a pill saying how it stands and a link.
// ============================================================

import { JUDGED_EVENT, activeNotebook, busyOps, nextQuestion, showNotebook } from '/notebook/ops.js';
import type { JudgedAnswer } from '/notebook/ops.js';
import type { Cell } from '/notebook/model.js';
import { openQuestion, questionGone } from '/plan-questions.js';
import { animationFocus, animationTopic, quickCheckFocus, quickCheckTone } from '/presentation-chips-core.js';
import type { QuickCheckTone } from '/presentation-chips-core.js';
import { state } from '/state.js';
import { animateInTab, showVisuals } from '/visual-tools.js';

/** One chip's work: being made, or the notebook cell it made. */
interface Made {
    writing: boolean;
    cell?: string;
    notebook?: string;
    note?: string;
}

interface Presentation {
    asked: string;
    said: string;
    scene: number;
    step: number;
    check: Made & {tone?: QuickCheckTone};
    /** The animation's visual id once made (not a notebook cell). */
    animation: Made & {visual?: string};
}

/** The latest walk-through's chips: one set at a time, for the step it was about. */
let latest: Presentation | null = null;
let repaint: () => void = () => {};

/** How the prompts row is drawn again when a chip changes. */
export function onPresentationChipsChange(fn: () => void): void { repaint = fn; }

/** A walk-through has played: its chips are offered (replacing the last one's). */
export function offerPresentationChips(asked: string, said: string): void {
    if (!said.trim()) return;
    latest = {asked, said, scene: state.currentSceneIndex, step: state.currentStepIndex, check: {writing: false}, animation: {writing: false}};
    repaint();
}

/** Open what `m` made, else make it (again, when it was deleted). */
async function openOrMake(m: Made, make: () => Promise<Cell | null>, failed: string): Promise<void> {
    if (m.writing) return;
    if (m.cell && !questionGone(m.cell) && await openQuestion(m.cell, m.notebook)) return;
    if (busyOps().size) { m.note = 'The notebook is busy: try again in a moment';repaint();return; }
    Object.assign(m, {writing: true, cell: undefined, notebook: undefined, tone: undefined, note: undefined});
    repaint();
    showNotebook();
    const cell = await make().catch(() => null);
    m.writing = false;
    if (!cell) m.note = failed;
    else {
        m.cell = cell.id;
        const nb = activeNotebook()?.id;
        if (nb) m.notebook = nb;
        showNotebook(cell.id);
    }
    repaint();
}

function chip(kind: string, pill: string, tone: string, link: string, title: string, m: Made, onClick: () => void): HTMLElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `preset-prompt-btn preset-presentation-chip preset-${kind}`;
    const p = document.createElement('span');
    p.className = `plan-outcome plan-outcome-${tone}`;
    p.textContent = pill;
    const l = document.createElement('span');
    l.className = 'presentation-chip-link';
    if (m.writing) l.innerHTML = '<span class="presentation-chip-spin" aria-hidden="true"></span>';
    l.append(link);
    btn.append(p, l);
    btn.title = !m.writing && m.note ? m.note : title;
    if (m.writing) { btn.classList.add('writing');btn.disabled = true; }
    btn.addEventListener('click', onClick);
    return btn;
}

function checkChip(p: Presentation): HTMLElement {
    const c = p.check;
    const [pill, tone, link, title] = c.writing ? ['Quick check', 'pending', 'Writing the question…', 'Writing one short question on this walk-through']
        : !c.cell ? ['Quick check', 'pending', 'Ask it', 'One short question on this walk-through, in the notebook']
        : c.tone === 'passed' ? ['✓ Quick check answered', 'passed', 'See the question', 'Open the quick check and its feedback in the notebook']
        : c.tone === 'partial' ? ['◐ Quick check: partly right', 'partial', 'See the question', 'Open the quick check and its feedback in the notebook']
        : c.tone === 'failed' ? ['✗ Quick check: not right yet', 'failed', 'Answer it again', 'Open the quick check and its feedback in the notebook']
        : ['Quick check: to answer', 'pending', 'Go to the question', 'Show the quick check waiting for your answer in the notebook'];
    return chip('quick-check', pill, tone, link, title, c, () => void openOrMake(c,
        () => nextQuestion({kind: 'single', check: true, focus: quickCheckFocus(p.asked, p.said)}), 'The question could not be written: click to try again'));
}

/** Show the animation in the Animation tab, else make it there (again, when it is no longer kept). */
async function showOrAnimate(p: Presentation): Promise<void> {
    const a = p.animation;
    if (a.writing) return;
    if (a.visual && !(await showVisuals([a.visual], false))[0]?.problem) return;
    Object.assign(a, {writing: true, visual: undefined, note: undefined});
    repaint();
    const got = await animateInTab(animationTopic(p.asked), animationFocus(p.said)).catch((e: Error) => ({problem: e.message}));
    a.writing = false;
    if ('id' in got) a.visual = got.id;
    else a.note = 'The animation could not be made: click to try again';
    repaint();
}

function animationChip(p: Presentation): HTMLElement {
    const a = p.animation;
    const [pill, tone, link, title] = a.writing ? ['Animation', 'pending', 'Animating…', 'Making an animation of this walk-through']
        : !a.visual ? ['Animation', 'pending', 'Animate it', 'An animation of what this walk-through explained, in the Animation tab']
        : ['🎬 Animation', 'made', 'See the animation', 'Show the animation of this walk-through in the Animation tab (its notebook button keeps it)'];
    return chip('animate', pill, tone, link, title, a, () => void showOrAnimate(p));
}

/** The chips, first in the suggested prompts; none when the step on screen is not the one the walk-through was about. */
export function presentationChips(): HTMLElement[] {
    const p = latest;
    if (!p || p.scene !== state.currentSceneIndex || p.step !== state.currentStepIndex) return [];
    return [checkChip(p), animationChip(p)];
}

if (typeof window !== 'undefined') window.addEventListener(JUDGED_EVENT, (e) => {
    const a = (e as CustomEvent<JudgedAnswer>).detail;
    if (!latest || a?.source !== 'notebook' || !a.cell || a.cell !== latest.check.cell) return;
    latest.check.tone = quickCheckTone(a.score);
    repaint();
});
