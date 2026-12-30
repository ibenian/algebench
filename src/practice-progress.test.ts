// Which functions of a lesson the learner has begun and completed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blockAt, practiceBlock, stateAt } from './practice-progress.js';

const file = {id: 'iv:gaps', path: 'a.py', source: 'import x\n\ndef f(a):\n    return a\n\ndef g(b):\n    return b\n'};
const f = practiceBlock(file, 3, 4).key, whole = practiceBlock(file, 1, 8).key;

test('a block holds the function whose header it has, in the code as it is now', () => {
    assert.equal(blockAt(f, file, 3)?.from, 3);
    assert.equal(blockAt(f, file, 6), null, 'the next function');
    assert.equal(blockAt(whole, file, 6)?.from, 1, 'the entire file has both');
    assert.equal(blockAt(f, {...file, id: 'other'}, 3), null);
    assert.equal(blockAt(f, {...file, source: file.source.replace('return a', 'return a + 1')}, 3), null, 'the lesson changed it');
});

test('begun code has the score its ring shows, worked out when it was not kept', () => {
    const e = (block: string, more: object) => ({file: 'a.py', block, begun: true, ...more});
    assert.equal(stateAt([e(f, {percent: 19})], file, 3).percent, 19);
    assert.equal(stateAt([e(f, {kept: {text: 'def f(a):'}})], file, 3).percent, 50, 'one of its two lines');
    assert.equal(stateAt([e(f, {percent: null, kept: {text: 'def f(a):'}})], file, 3).percent, undefined, 'none was shown');
    assert.equal(stateAt([e(f, {percent: 19}), e(whole, {percent: 40})], file, 3).percent, 40, 'the furthest');
});

test('completed by the learner wins over begun, and over completed with help', () => {
    const e = (block: string, begun: boolean, done?: {at?: number; helped?: boolean}) => ({file: 'a.py', block, begun, ...(done ? {done} : {})});
    assert.deepEqual(stateAt([], file, 3), {state: 'none'});
    assert.deepEqual(stateAt([e(f, false)], file, 3), {state: 'none'}, 'an emptied editor');
    assert.deepEqual(stateAt([e(f, true)], file, 3), {state: 'begun'});
    assert.deepEqual(stateAt([e(f, true, {at: 5, helped: true})], file, 3), {state: 'begun', helped: true});
    assert.deepEqual(stateAt([e(f, false, {at: 5}), e(whole, true)], file, 3), {state: 'done', at: 5}, 'Reset keeps it');
    assert.deepEqual(stateAt([e(whole, true, {})], file, 6), {state: 'done'}, 'completed before the date was kept');
    assert.deepEqual(stateAt([{...e(f, true), file: 'b.py'}], file, 3), {state: 'none'});
});
