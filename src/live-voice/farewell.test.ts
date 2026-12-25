import { test } from 'node:test';
import assert from 'node:assert/strict';
import { farewell, goodbyeOver, SILENCE_END, signOff } from './farewell.js';

test('the automatic stop says goodbye in the selected language', () => {
    assert.deepEqual(farewell(SILENCE_END, 'Turkish'), ['tr-TR', 'Görüşürüz!']);
    assert.deepEqual(farewell(SILENCE_END, 'English (US)'), ['en-US', 'See you soon!']);
});

test('manual end, voice replacement and network errors add no farewell', () => {
    for (const reason of ['', 'The connection was lost.', 'The session ended.']) {
        assert.equal(farewell(reason, 'Turkish'), null);
    }
});

test('the end tone still plays without speech synthesis', () => {
    let tones = 0;
    signOff(SILENCE_END, 'Turkish', () => { tones++; });
    assert.equal(tones, 1);
});

test('the call ends as soon as the goodbye is said, or when none comes', () => {
    // Still speaking, then just finished.
    assert.equal(goodbyeOver(4_000, 4_800, 5_000), false);
    assert.equal(goodbyeOver(4_000, 4_800, 5_800), true);
    // Nothing yet: it gets a moment to begin. What it said before is no goodbye.
    assert.equal(goodbyeOver(4_000, 3_900, 5_500), false);
    assert.equal(goodbyeOver(4_000, 3_900, 6_000), true);
    assert.equal(goodbyeOver(4_000, 11_900, 12_000), true, 'one that never stops is cut off');
});
