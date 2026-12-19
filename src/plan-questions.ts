// ============================================================
// plan-questions.ts — A plan step's notebook questions, one row each.
//
// A check question and each question of an assessment show the same way: a
// pill saying how it stands, and a link that opens it in its notebook. A
// question no longer in any notebook (deleted, or its notebook deleted) shows
// as a broken link.
// ============================================================

import { el } from '/plan-dom.js';
import { NOTEBOOK_EVENT, activeNotebook, openNotebook, showNotebook } from '/notebook/ops.js';
import { notebookStore } from '/notebook/store.js';

export type QuestionTone = 'pending' | 'passed' | 'partial' | 'failed';

export interface QuestionRow {
    cell: string;
    /** The notebook it was written in, when known. */
    notebook?: string;
    /** What the pill says: `✓ Check question answered`, `Question 2 · 80%`. */
    pill: string;
    tone: QuestionTone;
    /** The link's words, when not the usual Go to / See the question. */
    link?: string;
}

/** Every notebook cell, by the notebook it is in: read once, again after any notebook change. */
let homes: Map<string, string> | null = null;
let reading: Promise<void> | null = null;
const waiting = new Set<() => void>();

function readHomes(): void {
    if (reading) return;
    reading = notebookStore.list().then((all) => {
        const m = new Map<string, string>();
        for (const nb of all) for (const c of nb.cells) m.set(c.id, nb.id);
        homes = m;
    }, () => { homes = new Map(); }).finally(() => {
        reading = null;
        const fns = [...waiting];
        waiting.clear();
        for (const f of fns) f();
    });
}

if (typeof window !== 'undefined') window.addEventListener(NOTEBOOK_EVENT, () => { homes = null; });

/** Where a cell is: its notebook id, null when it is in none, undefined while that is being found out. */
function homeOf(cell: string): string | null | undefined {
    const live = activeNotebook();
    if (live?.cells.some((c) => c.id === cell)) return live.id;
    if (!homes) return undefined;
    return homes.get(cell) ?? null;
}

/** Open a question in its notebook (opening that notebook first when another one is active). */
export async function openQuestion(cell: string, notebook?: string): Promise<boolean> {
    const home = homeOf(cell) ?? notebook;
    if (home && activeNotebook()?.id !== home) await openNotebook(home).catch(() => undefined);
    if (!activeNotebook()?.cells.some((c) => c.id === cell)) return false;
    showNotebook(cell);
    return true;
}

/** True when the question is known to be in no notebook. */
export function questionGone(cell: string): boolean { return homeOf(cell) === null; }

/** A row for a question not written yet: its pill, and a link that writes it. Same look as a question's row. */
export function questionToAsk(pill: string, link: string, title: string, onClick: () => void): HTMLElement {
    const box = el('div', 'plan-questions'), line = el('div', 'plan-question');
    line.appendChild(el('span', 'plan-outcome plan-outcome-pending', pill));
    const a = el('button', 'plan-question-link', link);
    a.type = 'button';
    a.title = title;
    a.addEventListener('click', onClick);
    line.appendChild(a);
    box.appendChild(line);
    return box;
}

/**
 * The rows, each a pill and its link. `repaint` runs when where the cells are becomes known (the links are drawn
 * as they are until then).
 */
export function questionRows(rows: QuestionRow[], repaint: () => void): HTMLElement {
    const box = el('div', 'plan-questions');
    if (rows.some((r) => homeOf(r.cell) === undefined)) { waiting.add(repaint); readHomes(); }
    for (const r of rows) {
        const line = el('div', 'plan-question');
        line.appendChild(el('span', `plan-outcome plan-outcome-${r.tone}`, r.pill));
        if (questionGone(r.cell)) {
            const broken = el('span', 'plan-question-broken', 'Link broken');
            broken.title = 'This question is no longer in any notebook (it, or its notebook, was deleted)';
            line.appendChild(broken);
        } else {
            const a = el('button', 'plan-question-link', r.link ?? (r.tone === 'pending' ? 'Go to the question' : 'See the question'));
            a.type = 'button';
            a.title = r.tone === 'pending' ? 'Show the question waiting for your answer in the notebook' : 'Open this question in the notebook';
            a.addEventListener('click', () => void openQuestion(r.cell, r.notebook).then((ok) => { if (!ok) { homes = null; repaint(); } }));
            line.appendChild(a);
        }
        box.appendChild(line);
    }
    return box;
}
