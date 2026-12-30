/**
 * Type Along's timed hints (code-practice.ts): when the next hint for the line the learner is on is due. The hints
 * themselves come with the coach's review. Pure, so the timing is testable on its own.
 *
 * Typing starts the wait again, another line starts everything again. While anyone speaks, the clock stands still.
 */

/** A hint comes after this long without typing, and each further one after as much again. */
export const HINT_EVERY_MS = 10_000;
/** This long before it is due, its voice is prepared, so it is heard as it appears. */
export const HINT_AHEAD_MS = 4_000;

/** The line the learner is on, and the code as it stands. */
export interface HintSpot { line: number; code: string }

export class HintClock {
    private spot: HintSpot | null = null;
    private waited = 0;
    private readied = false;
    /** How many of the line's hints were given. */
    level = 0;

    /**
     * `ms` have gone by with the learner at `spot` (null: nothing to hint at), for which `count` hints are there.
     * `quiet`: they are at the code and nobody speaks. `reviewing`: newer hints may be on their way; the wait goes on,
     * but no hint comes. Returns "ready" when the next is about to be due, "show" when it is, and "clear" when what
     * was shown no longer belongs to where they are.
     */
    tick(ms: number, spot: HintSpot | null, count: number, quiet: boolean, reviewing = false): 'ready' | 'show' | 'clear' | null {
        const was = this.spot;
        this.spot = spot;
        if (!spot || spot.line !== was?.line) {
            this.waited = 0;this.readied = false;this.level = 0;
            return was ? 'clear' : null;
        }
        if (spot.code !== was.code) { this.waited = 0;this.readied = false;return null; }
        if (!quiet) return null;
        this.waited += ms;
        if (reviewing || this.level >= count) return null;
        if (this.waited >= HINT_EVERY_MS) { this.level++;this.waited = 0;this.readied = false;return 'show'; }
        if (!this.readied && this.waited >= HINT_EVERY_MS - HINT_AHEAD_MS) { this.readied = true;return 'ready'; }
        return null;
    }
    /** New hints came for the line: from the first again. The wait goes on. */
    renew() { this.level = 0;this.readied = false; }
}
