import { test } from 'node:test';
import assert from 'node:assert/strict';
import { farewell, SILENCE_END, signOff } from './farewell.js';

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
