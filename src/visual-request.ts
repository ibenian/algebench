/**
 * The tutor's `visuals` tool, read and answered: what a call asks for, and what the tutor is told once it is on screen.
 * Pure (visual-tools.ts does the work): tested in Node.
 *
 * The tool is for any conversation, not only a learning plan's activity: `create` an illustration or an animation,
 * `show` one again, or `compare` two or three side by side. The visuals are made and opened here in the browser, after
 * the tutor's reply, so what is on screen reaches it in a turn of its own (`visualsTurn`).
 */
import { isVisualId, type VisualKind } from '/visual-identity.js';

export type VisualCall =
    | { action: 'create'; kind: VisualKind; topic: string; diagram: string; code: boolean }
    | { action: 'show' | 'compare'; ids: string[] };

/** The most visuals put side by side. */
export const MAX_SHOWN = 3;
/** The most made for one reply: each takes a while. */
export const MAX_CREATED = 2;
/** How many turns in a row the tutor gets by itself after its visuals, before the learner speaks again. */
export const MAX_AUTO_TURNS = 3;

/** The tool's arguments, or null when there is nothing to do with them. */
export function visualCall(args: Record<string, unknown> | undefined): VisualCall | null {
    const a = args ?? {}, action = String(a.action ?? '').trim().toLowerCase();
    if (action === 'create') {
        const topic = String(a.topic ?? '').trim();
        return topic ? { action, kind: String(a.kind ?? '').trim().toLowerCase() === 'animation' ? 'animation' : 'illustration',
            topic, diagram: String(a.diagram ?? '').trim(), code: a.code === true } : null;
    }
    if (action !== 'show' && action !== 'compare') return null;
    // A reference may name an element (`<id>#<address>`): the visual is what is shown.
    const ids = [...new Set((Array.isArray(a.ids) ? a.ids : []).map((x) => String(x).trim().split('#')[0]!).filter(isVisualId))].slice(0, MAX_SHOWN);
    return ids.length ? { action, ids } : null;
}

/** One visual asked for: on screen, or why not. */
export interface VisualResult { id?: string; kind: VisualKind; title: string; takeaway?: string; problem?: string }

/** An illustration and an animation have a tab each, and only one tab shows: a lone animation floats over the main
 *  view beside the illustrations, so both can be seen. */
export const floats = (kinds: VisualKind[]): boolean => kinds.filter((k) => k === 'animation').length === 1 && kinds.includes('illustration');

const line = (s: string, max: number): string => s.replace(/\s+/g, ' ').replace(/"/g, "'").trim().slice(0, max);

/** The turn that tells the tutor its visuals are there. `last`: no more by itself after this one. */
export function visualsTurn(results: VisualResult[], last = false): string {
    const here = results.filter((r) => !r.problem), not = results.filter((r) => r.problem);
    const lines = ['[App state, not written by the learner: the visuals you asked for]'];
    for (const r of here) lines.push(`- On screen: ${r.kind} "${line(r.title, 160)}" (${r.id}).${r.takeaway ? ` ${line(r.takeaway, 300)}` : ''}`);
    for (const r of not) lines.push(`- Not shown: ${r.kind} "${line(r.title, 160)}": ${line(r.problem!, 200)}`);
    lines.push(here.length
        ? 'Go on teaching from what is on screen now (its content is in the context): point out what matters in it for what the learner is after, then ask them one question about it and wait. Do not announce that it is ready, and do not repeat what you said before it.'
        : 'Nothing could be shown. Say so in one short sentence and go on in words, or try a simpler visual once.');
    if (last) lines.push('Do not ask for another visual in this reply: it is the learner\'s turn after it.');
    return lines.join('\n');
}
