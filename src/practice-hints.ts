/**
 * Type Along's timed hints (code-practice.ts): when the next hint for the line the learner is on is due. Pure, so the
 * timing is testable on its own.
 *
 * Only quiet time counts: while the coach reviews or anyone speaks, the clock stands still. Typing, or going to
 * another line, starts it again.
 */

/** A hint comes after this much quiet, and each further one after as much again. */
export const HINT_EVERY_MS = 10_000;
/** The hints are asked for this long before the first is due, so it comes on time. */
export const HINT_AHEAD_MS = 4_000;

/** The line the learner is on, and the code as it stands. */
export interface HintSpot { line: number; code: string }

export class HintClock {
    private spot: HintSpot | null = null;
    private quiet = 0;
    private asked = false;
    /** How many hints there are for this spot; -1 while they aren't there yet. */
    private count = -1;
    /** How many were given. */
    level = 0;

    /**
     * `ms` have gone by with the learner at `spot` (null: nothing to hint at). Returns "ask" when the hints are to be
     * fetched, "show" when the next is due, and "clear" when what was shown no longer belongs to where they are.
     */
    tick(ms: number, spot: HintSpot | null, quiet: boolean): 'ask' | 'show' | 'clear' | null {
        const was = this.spot;
        if (!spot || !was || spot.line !== was.line || spot.code !== was.code) {
            this.spot = spot;this.quiet = 0;this.asked = false;this.count = -1;this.level = 0;
            return was && was.line !== spot?.line ? 'clear' : null;
        }
        if (!quiet) return null;
        this.quiet += ms;
        if (!this.asked && this.quiet >= HINT_EVERY_MS - HINT_AHEAD_MS) { this.asked = true;return 'ask'; }
        if (this.level < this.count && this.quiet >= HINT_EVERY_MS) { this.level++;this.quiet = 0;return 'show'; }
        return null;
    }
    /** The hints asked for `spot` came: how many. False when the learner has moved or typed on since. */
    came(spot: HintSpot, count: number): boolean {
        if (this.spot?.line !== spot.line || this.spot.code !== spot.code) return false;
        this.count = count;
        return true;
    }
}
