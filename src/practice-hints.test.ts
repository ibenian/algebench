// When Type Along's timed hints come.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HintClock } from './practice-hints.js';

const at = (line: number, code = 'def f():\n') => ({line, code});
/** `s` seconds at `spot`, half a second at a time: what happened, with the second it did. */
const run = (c: HintClock, spot: ReturnType<typeof at> | null, s: number, quiet = true) => {
    const seen: [number, string][] = [];
    for (let k = 1; k <= s * 2; k++) { const did = c.tick(500, spot, quiet);if (did) seen.push([k / 2, did]); }
    return seen;
};

test('three hints, ten seconds apart, asked for a little ahead', () => {
    const c = new HintClock();c.tick(0, at(1), true);
    assert.deepEqual(run(c, at(1), 6), [[6, 'ask']]);
    assert.equal(c.came(at(1), 3), true);
    assert.deepEqual(run(c, at(1), 60), [[4, 'show'], [14, 'show'], [24, 'show']]);
});

test('typing starts it again; what was asked for the code before is dropped', () => {
    const c = new HintClock();c.tick(0, at(1), true);run(c, at(1), 6);
    assert.equal(c.tick(500, at(1, 'def f():\n    x'), true), null);
    assert.equal(c.came(at(1), 3), false);
    assert.deepEqual(run(c, at(1, 'def f():\n    x'), 6), [[6, 'ask']]);
});

test('time while someone speaks does not count', () => {
    const c = new HintClock();c.tick(0, at(1), true);run(c, at(1), 5);
    assert.deepEqual(run(c, at(1), 30, false), []);
    assert.deepEqual(run(c, at(1), 1), [[1, 'ask']]);
});

test('another line, or a line with nothing to hint at, clears what was shown', () => {
    const c = new HintClock();c.tick(0, at(1), true);
    assert.equal(c.tick(500, at(2), true), 'clear');
    assert.equal(c.tick(500, null, true), 'clear');
    assert.equal(c.tick(500, null, true), null);
});

test('no hints for a line that is done', () => {
    const c = new HintClock();c.tick(0, at(1), true);run(c, at(1), 6);c.came(at(1), 0);
    assert.deepEqual(run(c, at(1), 60), []);
});
