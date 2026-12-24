import { test } from 'node:test';
import assert from 'node:assert/strict';
import { speechParts } from './speech-parts.js';

const RATE = 1000;
const sound = (...parts: [seconds: number, level: number][]) => Float32Array.from(parts.flatMap(([s, level]) => Array<number>(s * RATE).fill(level)));

test('silence gives nothing to pass on', () => {
    assert.equal(speechParts(sound([5, 0.002]), RATE).length, 0);
    assert.equal(speechParts(new Float32Array(0), RATE).length, 0);
});

test('a click is not speech', () => {
    assert.equal(speechParts(sound([1, 0], [0.06, 0.5], [1, 0]), RATE).length, 0);
});

test('what was said is kept with a margin, the long silence around it left out', () => {
    const out = speechParts(sound([10, 0], [2, 0.1], [20, 0], [1, 0.1], [10, 0]), RATE);
    assert.ok(out.length > 4000 && out.length < 4400, String(out.length));
    assert.equal(out.filter(x => x > 0.05).length, 3000);
});

test('a short pause inside a sentence stays', () => {
    const out = speechParts(sound([1, 0], [1, 0.1], [0.4, 0], [1, 0.1], [1, 0]), RATE);
    assert.ok(out.length >= 2900, String(out.length));
});
