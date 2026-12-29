import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hitsIn } from '/scene-search.js';

test('the scene search finds every place, whatever the case, with _ read as a space', () => {
    assert.deepEqual(hitsIn('Minimum Window / min_window', 'min'), [0, 17]);
    assert.deepEqual(hitsIn('find_anagrams_matched', 'Find ana'), [0]);
    assert.deepEqual(hitsIn('Minimum Window', 'm_w'), [6]);
    assert.deepEqual(hitsIn('İstanbul window', ' window '), [9], 'a letter whose lower case is longer does not shift the place');
    assert.deepEqual(hitsIn('anything', '  '), []);
});
