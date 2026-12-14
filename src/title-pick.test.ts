import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchRows, markMatches } from '/title-pick.js';

const many = Array.from({length: 29}, (_, i) => `Scene ${String.fromCharCode(97 + (i % 26))}`);

test('a number matches the rows whose number starts with it, and names one exactly', () => {
    assert.deepEqual(searchRows('1', many.map(() => 'x')), {rows: [0, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18], exact: 0});
    assert.deepEqual(searchRows('14', many.map(() => 'x')), {rows: [13], exact: 13});
    assert.equal(searchRows('35', many.map(() => 'x')), null);   // no row 35: the 5 is refused
});

test('words match the titles that hold them, case and accents aside', () => {
    const texts = ['LRU Cache', 'LFU Cache', 'Word Ladder', 'Çiçek'];
    assert.deepEqual(searchRows('cache', texts), {rows: [0, 1], exact: -1});
    assert.deepEqual(searchRows('lad', texts), {rows: [2], exact: -1});
    assert.deepEqual(searchRows('cic', texts), {rows: [3], exact: -1});
    assert.equal(searchRows('zzz', texts), null);
    assert.deepEqual(searchRows('', texts), {rows: [], exact: -1});
});

test('a match is marked wherever the title holds it', () => {
    assert.equal(markMatches('LRU Cache', 'c'), 'LRU <mark>C</mark>a<mark>c</mark>he');
    assert.equal(markMatches('a < b', 'b'), 'a &lt; <mark>b</mark>');
});
