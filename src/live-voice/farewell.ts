import { DONE_MS, type Heard } from '/live-voice/pace.js';
import type { LiveEvent } from '/live-voice/tool-calls.js';

/** The automatic stop: the live voice itself says that the time is up, then the session closes. */
export const SILENCE_END = 'It ended by itself after two minutes of silence.';

/** Why it ended, when that is a failure: neither the learner nor the silence ended it. What Google said of it, if anything,
 *  tells more than that the connection closed. */
export const failure = (reason: string, said = ''): string => !reason || reason === SILENCE_END ? '' : said || reason;

/** The message of an error event; '' for any other event. */
export function errorOf(event: LiveEvent): string {
    if (event.event_type !== 'error' && !event.event_type?.endsWith('.error')) return '';
    const e = event.error as { message?: unknown } | string | undefined;
    const text = typeof e === 'string' ? e : e?.message ?? event.message;
    return typeof text === 'string' && text.trim() ? text.trim() : 'Google reported an error.';
}

/** It wakes from standby first, which takes a moment; quiet for this long, it is not going to say it. */
const START_MS = 8_000;
/** However long it takes: the session is billed. */
const MOST_MS = 25_000;
/** A murmur while it listens is shorter than any goodbye, in characters. */
const ENOUGH = 12;

/** Until the model has said its goodbye, asked for at `from`; false when it did not. `off`: the session ended meanwhile. */
export async function untilGoodbye(heard: Heard, from: number, off: () => boolean, now = Date.now,
    wait = (ms: number) => new Promise<void>(resolve => { setTimeout(resolve, ms); })): Promise<boolean> {
    const asked = now();
    while (!off() && now() - asked < MOST_MS) {
        // More than one of its sentences: a pause between two is shorter.
        if (heard.saidSince(from) >= ENOUGH && heard.at > from && heard.quietFor(now()) >= DONE_MS * 1.5) return true;
        if (now() - Math.max(asked, heard.at) > START_MS) return false;
        await wait(50);
    }
    return false;
}
