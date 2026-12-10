/**
 * Teach Mode's continuation: a lesson the tutor delivers goes on by itself, one segment after another, without the
 * learner saying "next". When a segment has been delivered (its reply shown and spoken, or its walk-through played to
 * the end), the app asks the tutor for the next one, in an automatic turn like the state narrator's (state-narrator.ts):
 * silent, one at a time, and marked as the app's, never as the learner's words.
 *
 * It never runs away. It continues only while Teach Mode is on, only after a segment that was delivered to the end,
 * only when nothing else is going on (no turn in flight, no speech), and for at most `maxAuto` segments in a row
 * without the learner; the learner stopping a walk-through or the voice, pressing Esc, or switching the mode holds it,
 * and their next turn (a question, "go on") starts it again once it is answered. Pure: its world is injected.
 */
export interface TeachContinuationDeps {
    /** Teach Mode is on now. */
    active(): boolean;
    /** Something is still going on: a chat turn in flight, a walk-through playing, speech playing. */
    busy(): boolean;
    /** Ask the tutor for the next segment (`last`: the final one before waiting for the learner). Resolves to whether it was sent. */
    send(last: boolean): Promise<boolean>;
    /** Clock and timers (injected for tests). */
    now(): number;
    setTimeout(fn: () => void, ms: number): unknown;
    clearTimeout(handle: unknown): void;
}

export interface TeachContinuation {
    /** A segment was delivered: `minMs` is the least time to leave it (reading time when it isn't spoken). */
    segmentDone(minMs?: number): void;
    /** The learner stopped or interrupted something: no continuation until their next turn is answered. */
    hold(): void;
    /** A turn of the learner's own started: what was pending is dropped, and the count of segments in a row restarts. */
    learnerTurn(): void;
    /** The automatic segments in a row since the learner last spoke. */
    readonly inARow: number;
    readonly pending: boolean;
}

/** Automatic segments in a row before the lesson waits for the learner; polling for quiet; quiet needed before going on. */
export const TEACH_MAX_AUTO = 8, POLL_MS = 400, QUIET_MS = 1200;

export function createTeachContinuation(d: TeachContinuationDeps, maxAuto = TEACH_MAX_AUTO): TeachContinuation {
    let timer: unknown = null, gen = 0, inARow = 0, quietSince = 0, readyAt = 0;
    const cancel = () => { if (timer !== null) d.clearTimeout(timer); timer = null; gen++; };
    function poll(mine: number): void {
        timer = null;
        if (mine !== gen || !d.active()) return;
        const t = d.now();
        if (d.busy()) quietSince = 0;
        else if (!quietSince) quietSince = t;
        if (!quietSince || t - quietSince < QUIET_MS || t < readyAt) { timer = d.setTimeout(() => poll(mine), POLL_MS); return; }
        inARow++;
        void d.send(inARow >= maxAuto).then((sent) => { if (!sent && mine === gen) inARow--; }, () => { if (mine === gen) inARow--; });
    }
    return {
        segmentDone(minMs = 0) {
            cancel();
            if (!d.active() || inARow >= maxAuto) return;
            const mine = gen;
            quietSince = 0; readyAt = d.now() + minMs;
            timer = d.setTimeout(() => poll(mine), POLL_MS);
        },
        hold() { cancel(); },
        learnerTurn() { cancel(); inARow = 0; },
        get inARow() { return inARow; },
        get pending() { return timer !== null; },
    };
}

/** The app's request for the next segment: plainly the app's, not the learner's. */
export function teachNextPrompt(last: boolean): string {
    return '[App, not the learner: the last tour stop has been delivered and Teach Mode is still ON. Give the next '
        + 'stop of the tour, the one LEARNING MODE in Current State names, briefly, opening with a sentence of your own '
        + 'that connects it to the stop before. If '
        + 'every stop is covered, the tour is over: say so in a sentence, recap it in one or two, and propose a new '
        + 'tour with set_preset_prompts (Teach Mode stays on).'
        + (last ? ' The app will wait for the learner after this segment: end it by calling set_preset_prompts with a '
            + 'short option to continue the lesson, and one or two to ask about what was taught.' : '')
        + ']';
}
