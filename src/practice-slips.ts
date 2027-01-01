/**
 * What went wrong while the learner typed a block (Type along): the coach's remarks on their lines and the questions
 * they got wrong, kept with the attempt after the code is put right, and after Reset. "What should I improve?" has the
 * coach judge by it. Pure.
 */
import { clock, filmStats } from '/practice-film.js';
import type { Film } from '/practice-film.js';

/** A remark: the line as it was typed (empty for a question), what was wrong, and in how many reviews it came up. */
export interface Slip { code: string; note: string; times: number }
/** How many an attempt keeps, the latest. */
export const SLIPS_KEPT = 40;
/** The longest record sent (code_assist's `record`). */
export const MAX_RECORD = 6000;

/** The log with these added; one said before is counted, and moves to the end. */
export function addSlips(log: readonly Slip[], fresh: readonly {code: string; note: string}[]): Slip[] {
    let out = [...log];
    for (const {code, note} of fresh) {
        const was = out.find(s => s.note === note);
        out = [...out.filter(s => s !== was), {code: code.trim().slice(0, 200), note: note.slice(0, 400), times: (was?.times ?? 0) + 1}];
    }
    return out.slice(-SLIPS_KEPT);
}

export interface Practised {
    slips: readonly Slip[]; reviews: number;
    /** The reference's lines they looked up, and how many the AI typed for them. */
    peeked: readonly string[]; assisted: number;
    /** Their latest Game Film of this code. */
    film?: Film | null;
}

/** All of it in words for the coach. */
export function slipRecord({slips, reviews, peeked, assisted, film}: Practised): string {
    const hard = film?.review?.struggles ?? [];
    if (!slips.length && !peeked.length && !assisted && !film) return 'Nothing went wrong that was recorded.';
    return [
        slips.length ? `What was wrong, oldest first (much of it put right since):\n${slips.map(s =>
            `- ${s.code ? `\`${s.code}\`: ` : ''}${s.note}${s.times > 1 ? ` (still there in ${s.times} reviews)` : ''}`).join('\n')}` : 'No remark on a line of theirs was recorded.',
        `Reviews so far: ${reviews}.`,
        peeked.length ? `Lines of the reference that were on their screen before they typed them:\n${peeked.slice(0, 20).map(l => `- \`${l.trim()}\``).join('\n')}` : '',
        assisted ? `Lines the AI typed for them: ${assisted}.` : '',
        film ? `Their latest recorded session: ${filmStats(film)}` : '',
        hard.length ? `Where that session got hard:\n${hard.map(h => `- ${clock(h.t)} ${h.title}: ${h.what} ${h.why}`).join('\n')}` : '',
    ].filter(Boolean).join('\n').slice(0, MAX_RECORD);
}
