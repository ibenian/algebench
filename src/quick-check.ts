// ============================================================
// quick-check.ts — A Quick Check after a presentation.
//
// When a walk-through the chat presented has played, a "Quick check" chip
// joins the suggested prompts. Nothing is written until it is clicked: then
// the notebook writes one very short question on what the walk-through said
// (its check question, the one a learning plan step ends with), and the chip
// becomes the way back to that question. Its feedback is the notebook's own.
// ============================================================

import { JUDGED_EVENT, activeNotebook, busyOps, nextQuestion, showNotebook } from '/notebook/ops.js';
import type { JudgedAnswer } from '/notebook/ops.js';
import { openQuestion, questionGone } from '/plan-questions.js';
import { quickCheckFocus, quickCheckTone } from '/quick-check-core.js';
import type { QuickCheckTone } from '/quick-check-core.js';
import { state } from '/state.js';

interface Check {
    asked: string;
    said: string;
    scene: number;
    step: number;
    writing: boolean;
    cell?: string;
    notebook?: string;
    tone?: QuickCheckTone;
    note?: string;
}

/** The latest walk-through's check: one at a time, for the step it was about. */
let check: Check | null = null;
let repaint: () => void = () => {};

/** How the prompts row is drawn again when the chip changes. */
export function onQuickCheckChange(fn: () => void): void { repaint = fn; }

/** A walk-through has played: its Quick check is offered (replacing the last one's). */
export function offerQuickCheck(asked: string, said: string): void {
    if (!said.trim()) return;
    check = {asked, said, scene: state.currentSceneIndex, step: state.currentStepIndex, writing: false};
    repaint();
}

async function ask(c: Check): Promise<void> {
    if (c.writing) return;
    if (c.cell && !questionGone(c.cell) && await openQuestion(c.cell, c.notebook)) return;
    // Its question deleted: a new one is written in its place.
    if (busyOps().size) { c.note = 'The notebook is busy: try again in a moment';repaint();return; }
    Object.assign(c, {writing: true, cell: undefined, notebook: undefined, tone: undefined, note: undefined});
    repaint();
    showNotebook();
    const cell = await nextQuestion({kind: 'single', check: true, focus: quickCheckFocus(c.asked, c.said)}).catch(() => null);
    c.writing = false;
    if (!cell) c.note = 'The question could not be written: click to try again';
    else {
        c.cell = cell.id;
        const nb = activeNotebook()?.id;
        if (nb) c.notebook = nb;
        showNotebook(cell.id);
    }
    repaint();
}

/** The chip, first in the suggested prompts; null when there is none for the step on screen. It reads as a plan step's
 *  question row (plan-questions.ts): a pill saying how it stands, in the same colours, and the way to it. */
export function quickCheckChip(): HTMLElement | null {
    const c = check;
    if (!c || c.scene !== state.currentSceneIndex || c.step !== state.currentStepIndex) return null;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'preset-prompt-btn preset-quick-check';
    const [pill, tone, link, title] = c.writing ? ['Quick check', 'pending', 'Writing the question…', 'Writing one short question on this walk-through']
        : !c.cell ? ['Quick check', 'pending', 'Ask it', 'One short question on this walk-through, in the notebook']
        : c.tone === 'passed' ? ['✓ Quick check answered', 'passed', 'See the question', 'Open the quick check and its feedback in the notebook']
        : c.tone === 'partial' ? ['◐ Quick check: partly right', 'partial', 'See the question', 'Open the quick check and its feedback in the notebook']
        : c.tone === 'failed' ? ['✗ Quick check: not right yet', 'failed', 'Answer it again', 'Open the quick check and its feedback in the notebook']
        : ['Quick check: to answer', 'pending', 'Go to the question', 'Show the quick check waiting for your answer in the notebook'];
    const p = document.createElement('span');
    p.className = `plan-outcome plan-outcome-${tone}`;
    p.textContent = pill;
    const l = document.createElement('span');
    l.className = 'quick-check-link';
    if (c.writing) l.innerHTML = '<span class="quick-check-spin" aria-hidden="true"></span>';
    l.append(link);
    btn.append(p, l);
    btn.title = !c.writing && c.note ? c.note : title;
    if (c.writing) { btn.classList.add('writing');btn.disabled = true; }
    btn.addEventListener('click', () => void ask(c));
    return btn;
}

if (typeof window !== 'undefined') window.addEventListener(JUDGED_EVENT, (e) => {
    const a = (e as CustomEvent<JudgedAnswer>).detail;
    if (!check || a?.source !== 'notebook' || !a.cell || a.cell !== check.cell) return;
    check.tone = quickCheckTone(a.score);
    repaint();
});
