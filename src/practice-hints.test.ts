// When Type Along's timed hints come.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HintClock } from './practice-hints.js';

const at = (line: number, code = 'def f():\n') => ({line, code});
/** `s` seconds at `spot`, half a second at a time: what happened, with the second it did. */
const run = (c: HintClock, spot: ReturnType<typeof at> | null, s: number, count = 3, quiet = true, reviewing = false) => {
    const seen: [number, string][] = [];
    for (let k = 1; k <= s * 2; k++) { const did = c.tick(500, spot, count, quiet, reviewing);if (did) seen.push([k / 2, did]); }
    return seen;
};
const started = (spot = at(1)) => { const c = new HintClock();c.tick(0, spot, 0, true);return c; };

test('three hints, ten seconds apart, each made ready a little ahead', () => {
    assert.deepEqual(run(started(), at(1), 60), [[6, 'ready'], [10, 'show'], [16, 'ready'], [20, 'show'], [26, 'ready'], [30, 'show']]);
});

test('typing on the line starts the wait again, and the hints go on from where they were', () => {
    const c = started(), more = at(1, 'def f():\n    x');
    run(c, at(1), 12);
    assert.equal(c.level, 1);
    assert.equal(c.tick(500, more, 3, true), null);
    assert.deepEqual(run(c, more, 10), [[6, 'ready'], [10, 'show']]);
    assert.equal(c.level, 2);
});

test('a review on its way holds the hint, not the wait', () => {
    const c = started();
    assert.deepEqual(run(c, at(1), 12, 3, true, true), []);
    c.renew();
    assert.deepEqual(run(c, at(1), 1), [[0.5, 'show']]);
});

test('time while someone speaks does not count', () => {
    const c = started();run(c, at(1), 5);
    assert.deepEqual(run(c, at(1), 30, 3, false), []);
    assert.deepEqual(run(c, at(1), 1), [[1, 'ready']]);
});

test('another line, or nothing to hint at, clears what was shown', () => {
    const c = started();
    assert.equal(c.tick(500, at(2), 3, true), 'clear');
    assert.equal(c.tick(500, null, 0, true), 'clear');
    assert.equal(c.tick(500, null, 0, true), null);
});

test('no hints for a line without any', () => {
    assert.deepEqual(run(started(), at(1), 60, 0), []);
});
