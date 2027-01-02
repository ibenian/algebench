/**
 * How long a live session has been silent, and what to do about it. A session bills while it is open, so one nobody
 * uses says so with a soft tone, twice, then ends.
 */
const REMIND_MS = [60_000, 90_000];
const END_MS = 120_000;

export class Silence {
    private reminded = 0;
    private since: number;
    constructor(now: number) { this.since = now; }

    /** Someone spoke, or something is going on. */
    broken(now: number): void { this.since = now; this.reminded = 0; }

    /** For how long nobody has spoken, and nothing has gone on. */
    quiet(now: number): number { return now - this.since; }

    /** What is due now, each once. */
    due(now: number): 'remind' | 'end' | null {
        const quiet = now - this.since;
        if (quiet >= END_MS) return 'end';
        if (this.reminded < REMIND_MS.length && quiet >= REMIND_MS[this.reminded]!) { this.reminded++; return 'remind'; }
        return null;
    }
}
