/**
 * How any activity puts content in the active notebook (docs/notebook.md §8): one call, `contributeToNotebook(cell)`.
 * The notebook (ops.ts) appends it, with where it came from when the cell doesn't say, creating a notebook when there
 * is none. An event, so an activity depends on this small module only, never on the notebook's UI or storage.
 */
import type { NewCell } from './model.js';

export const NOTEBOOK_CAPTURE_EVENT = 'algebench:notebookcapture';

export function contributeToNotebook(cell: NewCell): void {
    window.dispatchEvent(new CustomEvent(NOTEBOOK_CAPTURE_EVENT, {detail: {cell}}));
}

/** Several cells at once, appended in order; then the Notebook tab, at the first of them. Resolves to how many were
 *  added. */
export function contributeAllToNotebook(cells: NewCell[]): Promise<number> {
    return new Promise(done => window.dispatchEvent(new CustomEvent(NOTEBOOK_CAPTURE_EVENT, {detail: {cells, done}})));
}

/** The 📓 icon the capture buttons share. */
export const NOTEBOOK_ICON = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 2.5h7.5a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4z" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M4 2.5v11M2.5 5h3M2.5 8h3M2.5 11h3" stroke="currentColor" stroke-width="1.4" fill="none"/></svg>';
