import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkCamera, checkPlace, checkSliders, checkZoom } from './check.js';

const slider = (value: number, step = 0.1) => ({ value, min: 0, max: 5, step }) as AlgeBenchSliderState;

test('a slider on its nearest step is where it was asked to be', () => {
    assert.deepEqual(checkSliders({ a: 2.04 }, { a: slider(2) }), { ok: true });
    assert.deepEqual(checkSliders({ a: 2, b: 1 }, { a: slider(2), b: slider(3) }), { ok: false, asked: { b: 1 }, now: { b: 3 } });
});

test('past its end, it says how far it goes', () => {
    const c = checkSliders({ a: 9 }, { a: slider(5) });
    assert.equal(c.ok, false);
    assert.match(c.note!, /a from 0 to 5/);
});

test('a slider that is gone was not moved', () => {
    assert.deepEqual(checkSliders({ a: 1 }, {}).now, { a: 'no such slider now' });
});

test('the place and the camera', () => {
    assert.equal(checkPlace({ scene: 2, step: 0 }, { scene: 2, step: 0 }).ok, true);
    assert.deepEqual(checkPlace({ scene: 2, step: 3 }, { scene: 2, step: 1 }).now, { scene: 2, step: 1 });
    assert.equal(checkCamera([0, 0, 10], [0, 0.01, 10], 10).ok, true);
    assert.equal(checkCamera([0, 0, 10], [10, 0, 0], 10).ok, false);
});

test('relative camera zoom applies once, checks the result and reports limits', () => {
    const calls: number[] = [];
    const apply = (factor: number) => { calls.push(factor); return factor; };
    for (const factor of [0.8, 1.25]) assert.equal(checkZoom(factor, apply).ok, true);
    for (const bad of [1, 0, -1, NaN, Infinity, 'out']) assert.equal(checkZoom(bad, apply).ok, false);
    assert.deepEqual(calls, [0.8, 1.25]);
    assert.equal(checkZoom(0.8, () => null).ok, false);
    assert.equal(checkZoom(0.8, () => 1).ok, false);
    assert.equal(checkZoom(0.8, () => 0.95).now, 0.95);
});
