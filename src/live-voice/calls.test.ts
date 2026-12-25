import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { Calls, duration } from './calls.js';
import { SILENCE_END } from './farewell.js';

const fake = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); }, clear: () => { m.clear(); } };
};
const local = fake(), session = fake();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: local });
Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: session });
beforeEach(() => { local.clear(); session.clear(); });

const MIN = 60_000, T = Date.UTC(2026, 11, 25, 12);

test('how long, as it is said', () => {
    assert.deepEqual([1_000, 40_000, 5 * MIN, 59.8 * MIN, 130 * MIN, 120 * MIN, 76 * 60 * MIN].map(duration),
        ['1 second', '40 seconds', '5 minutes', '1 hour', '2 hours 10 minutes', '2 hours', '3 days 4 hours']);
});

test('closed and opened again five minutes later: it knows it is back', () => {
    const calls = new Calls();
    const first = calls.atStart(T);
    assert.equal(first.previous, undefined);
    assert.equal(first.calls, undefined);
    calls.begin(T);
    calls.end('', T + 10 * MIN);
    const back = calls.atStart(T + 15 * MIN);
    assert.deepEqual([back.previous?.away, back.previous?.lasted, back.previous?.ended_by], ['5 minutes', '10 minutes', 'learner']);
    assert.deepEqual([back.calls, back.session_for], [2, '15 minutes']);
    calls.begin(T + 15 * MIN);
    const s = calls.status(T + 18 * MIN);
    assert.deepEqual([s.this_call?.lasting, s.session?.lasting, s.session?.calls], ['3 minutes', '18 minutes', 2]);
    assert.deepEqual(s.earlier_calls?.map(c => [c.lasted, c.this_session]), [['10 minutes', true]]);
});

test('another voice is the same call, not a return', () => {
    const calls = new Calls();
    calls.begin(T);
    const again = calls.atStart(T + MIN);
    assert.ok(again.call_started);
    assert.equal(again.previous, undefined);
    assert.equal(again.calls, 1);
    calls.begin(T + MIN);
    assert.equal(calls.status(T + 2 * MIN).this_call?.lasting, '2 minutes');
});

test('the app opened again the next day: a new session that remembers the last call', () => {
    const one = new Calls();
    one.begin(T);
    one.end(SILENCE_END, T + MIN);
    session.clear();
    const next = new Calls().atStart(T + MIN + 24 * 60 * MIN);
    assert.deepEqual([next.previous?.away, next.previous?.ended_by, next.session_started], ['1 day', 'silence', undefined]);
});

test('a page that crashed leaves the time it was last alive', () => {
    const calls = new Calls();
    calls.begin(T);
    calls.beat(T + 3 * MIN);
    assert.equal(new Calls().atStart(T + 4 * MIN).previous?.away, '1 minute');
    calls.end('The connection was lost.', T + 5 * MIN);
    assert.equal(calls.atStart(T + 6 * MIN).previous?.ended_by, 'problem');
    assert.deepEqual(calls.status(), {});
    local.setItem('algebench.liveCalls', '{broken');
    assert.equal(calls.atStart(T).previous, undefined);
});
