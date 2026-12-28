import { test } from 'node:test';
import assert from 'node:assert/strict';
import { errorOf, failure, farewell, SILENCE_END, signOff } from './farewell.js';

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

test('an end nobody asked for is a failure, told in Google\'s words when there are any', () => {
    assert.equal(failure(''), '');
    assert.equal(failure('', 'Quota exceeded.'), '', 'the learner ended it');
    assert.equal(failure(SILENCE_END), '');
    assert.equal(failure('The connection was closed.'), 'The connection was closed.');
    assert.equal(failure('The connection was closed.', 'Quota exceeded.'), 'Quota exceeded.');
});

test('the message of an error event', () => {
    assert.equal(errorOf({ event_type: 'error', error: { message: 'Quota exceeded.' } }), 'Quota exceeded.');
    assert.equal(errorOf({ event_type: 'error', message: 'Bad.' }), 'Bad.');
    assert.equal(errorOf({ event_type: 'error' }), 'Google reported an error.');
    assert.equal(errorOf({ event_type: 'function_result', error: 'x' }), '');
});
