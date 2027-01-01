import test from 'node:test';
import assert from 'node:assert/strict';
import { letterTimes } from './letter-fade.ts';

test('letters come one after another, each word in its own time', () => {
    assert.deepEqual(letterTimes('ab cdef', 0, 100).map(p => p.at), [0, 50, null, 100, 125, 150, 175]);
    assert.equal(letterTimes(' keep  the spacing\n', 0, 100).map(p => p.text).join(''), ' keep  the spacing\n');
});

test('words go on counting from the text before, and a symbol is one letter', () => {
    assert.deepEqual(letterTimes('𝑥 ≤', 3, 100), [{text: '𝑥', at: 300}, {text: ' ', at: null}, {text: '≤', at: 400}]);
});
