/**
 * When the live voice was opened and closed, in this browser, so that it knows it is back, how long it was away and how
 * long the learner has been talking with it. A session is what the learner does in one tab, a reload included; it begins
 * with the first call. A new voice or character reconnects but is the same call.
 */
import { localTime } from '/local-time.js';
import { SILENCE_END } from '/live-voice/farewell.js';

export interface Call {
    start: number;
    /** Kept up to date while it lasts, so that a page that crashes still leaves about the right time. */
    end: number;
    /** How it ended; empty when the learner ended it, or closed the page. */
    reason: string;
    /** The session it was in: when that began. */
    session: number;
}

const CALLS_KEY = 'algebench.liveCalls', SESSION_KEY = 'algebench.liveSession';
/** Enough to answer "when did we talk today?". */
const KEEP = 20;

/** "40 seconds", "5 minutes", "2 hours 10 minutes", "3 days 4 hours". */
export function duration(ms: number): string {
    const some = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;
    const two = (a: number, unit: string, b: number, smaller: string) => some(a, unit) + (b ? ` ${some(b, smaller)}` : '');
    const s = Math.max(0, Math.round(ms / 1000)), m = Math.round(s / 60), h = Math.floor(m / 60);
    if (s < 60) return some(s, 'second');
    if (m < 60) return some(m, 'minute');
    return h < 24 ? two(h, 'hour', m % 60, 'minute') : two(Math.floor(h / 24), 'day', h % 24, 'hour');
}

const endedBy = (reason: string) => !reason ? 'learner' : reason === SILENCE_END ? 'silence' : 'problem';

const isCall = (c: Call | null): c is Call => !!c && [c.start, c.end, c.session].every(Number.isFinite) && typeof c.reason === 'string';

export class Calls {
    private current: Call | null = null;

    private all(): Call[] {
        try {
            const list = JSON.parse(localStorage.getItem(CALLS_KEY) ?? '[]') as unknown;
            return Array.isArray(list) ? (list as Call[]).filter(isCall) : [];
        } catch { return []; }
    }

    private session(): number {
        try { return Number(sessionStorage.getItem(SESSION_KEY)) || 0; } catch { return 0; }
    }

    private save(): void {
        const c = this.current;
        if (!c) return;
        // Another tab's calls stay as that tab left them.
        const others = this.all().filter(o => o.start !== c.start || o.session !== c.session);
        try { localStorage.setItem(CALLS_KEY, JSON.stringify([...others, c].sort((a, b) => a.start - b.start).slice(-KEEP))); } catch { /* storage blocked: this call is not remembered */ }
    }

    /** Connected. Nothing new when only the voice was changed. */
    begin(now = Date.now()): void {
        if (this.current) return;
        const session = this.session() || now;
        try { sessionStorage.setItem(SESSION_KEY, String(session)); } catch { /* as above */ }
        this.current = { start: now, end: now, reason: '', session };
        this.save();
    }

    /** Still going on. */
    beat(now = Date.now()): void {
        if (!this.current) return;
        this.current.end = now;
        this.save();
    }

    end(reason: string, now = Date.now()): void {
        if (!this.current) return;
        this.current = { ...this.current, end: now, reason };
        this.save();
        this.current = null;
    }

    /** For the instruction of the call about to begin, or of the one going on in another voice (`call_started`). */
    atStart(now = Date.now()) {
        const c = this.current, session = this.session(), calls = this.all();
        const last = c ? undefined : calls.at(-1);
        return {
            now: localTime(new Date(now)),
            ...(c ? { call_started: localTime(new Date(c.start)) } : {}),
            ...(session ? { session_started: localTime(new Date(session)), session_for: duration(now - session),
                calls: calls.filter(o => o.session === session).length + (c ? 0 : 1) } : {}),
            ...(last ? { previous: { started: localTime(new Date(last.start)), ended: localTime(new Date(last.end)),
                lasted: duration(last.end - last.start), away: duration(now - last.end), ended_by: endedBy(last.reason) } } : {}),
        };
    }

    /** For get_status, while a call is on: how long it has been, and the earlier ones. */
    status(now = Date.now()) {
        const c = this.current;
        if (!c) return {};
        const earlier = this.all().filter(o => o.start < c.start);
        return {
            this_call: { started: localTime(new Date(c.start)), lasting: duration(now - c.start) },
            session: { started: localTime(new Date(c.session)), lasting: duration(now - c.session),
                calls: earlier.filter(o => o.session === c.session).length + 1 },
            earlier_calls: earlier.slice(-5).map(o => ({ started: localTime(new Date(o.start)), ended: localTime(new Date(o.end)),
                lasted: duration(o.end - o.start), ended_by: endedBy(o.reason), this_session: o.session === c.session })),
        };
    }
}
