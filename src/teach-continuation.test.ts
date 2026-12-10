// node:test — Teach Mode goes on by itself, one segment at a time, and never runs away.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POLL_MS, QUIET_MS, TEACH_MAX_AUTO, createTeachContinuation, teachNextPrompt } from '/teach-continuation.js';

/** A fake world: a clock and timers the test advances, the mode, the busy state, and the sends made. */
function world(opts: { sent?: boolean } = {}) {
    let now = 0, nextId = 1;
    const timers = new Map<number, { at: number; fn: () => void }>();
    const w = {
        active: true, busy: false, sends: [] as boolean[],
        advance(ms: number) {
            const end = now + ms;
            for (;;) {
                const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
                if (!due) break;
                timers.delete(due[0]); now = due[1].at; due[1].fn();
            }
            now = end;
        },
        tick: () => Promise.resolve(),
    };
    const c = createTeachContinuation({
        active: () => w.active, busy: () => w.busy,
        send: (last) => { w.sends.push(last); return Promise.resolve(opts.sent ?? true); },
        now: () => now,
        setTimeout: (fn, ms) => { const id = nextId++; timers.set(id, { at: now + ms, fn }); return id; },
        clearTimeout: (h) => { timers.delete(h as number); },
    });
    return { w, c };
}
const SETTLE = POLL_MS + QUIET_MS + POLL_MS * 2;

test('a delivered segment is followed by the next, once all is quiet', () => {
    const { w, c } = world();
    c.segmentDone();
    w.busy = true;                       // its speech is still playing
    w.advance(SETTLE * 3);
    assert.deepEqual(w.sends, [], 'nothing while speech plays');
    w.busy = false;
    w.advance(POLL_MS);
    assert.deepEqual(w.sends, [], 'quiet must last a moment first');
    w.advance(SETTLE);
    assert.deepEqual(w.sends, [false]);
    assert.equal(c.inARow, 1);
});

test('an unspoken segment waits at least its reading time', () => {
    const { w, c } = world();
    c.segmentDone(10_000);
    w.advance(9_000);
    assert.deepEqual(w.sends, []);
    w.advance(2_000);
    assert.deepEqual(w.sends, [false]);
});

test('nothing goes on outside Teach Mode, or once the mode changes while waiting', () => {
    const a = world();
    a.w.active = false;
    a.c.segmentDone();
    a.w.advance(SETTLE * 2);
    assert.deepEqual(a.w.sends, []);
    const b = world();
    b.c.segmentDone();
    b.w.active = false;                  // switched to Quiz, or stopped
    b.w.advance(SETTLE * 2);
    assert.deepEqual(b.w.sends, []);
});

test('the learner stopping or interrupting holds it; their next turn answered starts it again', () => {
    const { w, c } = world();
    c.segmentDone();
    c.hold();                            // stopped the voice, Esc, or stopped the walk-through
    w.advance(SETTLE * 2);
    assert.deepEqual(w.sends, []);
    assert.equal(c.pending, false);
    c.learnerTurn();                     // a question: answered within Teach Mode...
    c.segmentDone();                     // ...and that answer delivered: the lesson resumes
    w.advance(SETTLE);
    assert.deepEqual(w.sends, [false]);
});

test('at most TEACH_MAX_AUTO segments in a row without the learner; the last says so', async () => {
    const { w, c } = world();
    for (let i = 0; i < TEACH_MAX_AUTO + 3; i++) { c.segmentDone(); w.advance(SETTLE); await w.tick(); }
    assert.equal(w.sends.length, TEACH_MAX_AUTO);
    assert.deepEqual(w.sends.slice(-1), [true]);
    assert.ok(w.sends.slice(0, -1).every((last) => !last));
    c.learnerTurn();                     // the learner says "go on"
    c.segmentDone(); w.advance(SETTLE);
    assert.equal(w.sends.length, TEACH_MAX_AUTO + 1, 'the count starts again from the learner');
});

test('a request the chat turned away is not counted', async () => {
    const { w, c } = world({ sent: false });
    c.segmentDone(); w.advance(SETTLE); await w.tick();
    assert.equal(w.sends.length, 1);
    assert.equal(c.inARow, 0);
});

test('only one continuation is ever pending: a newer segment replaces the wait', () => {
    const { w, c } = world();
    c.segmentDone(); c.segmentDone(); c.segmentDone();
    w.advance(SETTLE * 2);
    assert.equal(w.sends.length, 1);
});

test('the request is marked as the app\'s; at the tour\'s end it proposes a new tour and Teach stays on', () => {
    const p = teachNextPrompt(false);
    assert.ok(p.startsWith('[App, not the learner:'));
    assert.match(p, /Teach Mode is still ON/);
    assert.match(p, /the tour is over: say so/);
    assert.match(p, /propose a new tour with set_preset_prompts \(Teach Mode stays on\)/);
    assert.doesNotMatch(p, /mode "none"/);
    assert.match(teachNextPrompt(true), /The app will wait for the learner/);
});
