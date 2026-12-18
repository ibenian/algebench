// Next Move questions: where the animation pauses (the NEXT mark, else the fallback), the setup played before an
// answer, and how the question reads to the experts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cellLine, nextMoveSetup, splitNextMove, workingCellDetail, type Question } from '/notebook/model.js';
import type { Animation } from '/structure/animation.js';

const anim = (says: string[]): Animation => ({scene: {layout: 'column', items: []}, steps: says.map(say => ({say, actions: []}))});

test('the pause is the step marked NEXT, and the mark is removed', () => {
    const {animation, pause} = splitNextMove(anim(['T1 locks row 1.', 'T2 wants it. What happens next?', 'NEXT: T2 waits.', 'T1 commits.']), 1);
    assert.equal(pause, 2);
    assert.deepEqual(animation.steps.map(s => s.say), ['T1 locks row 1.', 'T2 wants it. What happens next?', 'T2 waits.', 'T1 commits.']);
});

test('without a mark the fallback is used, and there is always a step on each side', () => {
    assert.equal(splitNextMove(anim(['a', 'b', 'c', 'd']), 3).pause, 3);
    assert.equal(splitNextMove(anim(['a', 'b', 'c']), 0).pause, 1);
    assert.equal(splitNextMove(anim(['a', 'b', 'c']), 9).pause, 2);
    assert.equal(splitNextMove(anim(['next: a', 'b', 'c']), 2).pause, 1, 'a mark on the first step still leaves a setup');
});

test('before an answer only the setup is played: nothing ahead to peek at', () => {
    const a = anim(['a', 'b', 'c', 'd']);
    assert.deepEqual(nextMoveSetup(a, 2).steps.map(s => s.say), ['a', 'b']);
    assert.equal(a.steps.length, 4, 'the stored animation keeps every step');
});

test('the experts read the scenario of a Next Move question', () => {
    const q: Question = {kind: 'next-move', prompt: 'At Read Committed, what does T2 read?', options: [{id: 'A', text: '100'}, {id: 'B', text: '150'}],
        reasoning: 'optional', concepts: [], key: {correct: ['A'], answer: 'The committed 100.', criteria: ''},
        visual: {animation: anim(['a', 'b', 'c'])}, move: {pause: 2, scenario: 'T1 updates 100 to 150 without committing; T2 reads.', variations: ['at Read Uncommitted']}};
    const line = cellLine({id: 'c1', type: 'question', question: q, at: 1} as never);
    assert.match(line, /^next-move \(predict what happens next\) question/);
    assert.match(line, /scenario \(animated, paused before the next move\): T1 updates/);
    assert.match(workingCellDetail({id: 'c1', type: 'question', question: q, at: 1} as never).text, /Scenario, animated and paused before the next move: T1 updates/);
});
