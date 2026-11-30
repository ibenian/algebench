// What the notebook reads aloud for a cell: words only (no diagrams, code or answer key), a question with its options,
// its evaluation once there is one, or that evaluation alone when it has just arrived.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cellSpeech } from '/notebook/speech.js';
import type { Cell } from '/notebook/model.js';

const base = {id: 'c', createdAt: 1};
const question: Cell = {...base, type: 'question', question: {kind: 'multiple', prompt: 'Which hold?', options: [{id: 'A', text: 'one'}, {id: 'B', text: ''}],
    reasoning: 'none', concepts: [], key: {correct: ['A'], answer: 'SECRET', criteria: 'SECRET'}}};

test('a question is read with its options, never its key; its evaluation alone when asked', () => {
    const said = cellSpeech(question);
    assert.match(said, /^Question\. Which hold\?\n\nSelect all that apply\.\n\nOption A: one\.\nOption B\.$/);
    assert.doesNotMatch(said, /SECRET/);
    const done = {...question, evaluation: {id: 'e', score: 0.5, verdict: 'partial', feedback: 'Close.', concepts: [], at: 2}} as Cell;
    assert.match(cellSpeech(done), /Option B\.\n\nPartly right\.\n\nClose\.$/);
    assert.equal(cellSpeech(done, 'evaluation'), 'Partly right.\n\nClose.');
});

test('words are read; diagrams, animations and code are not', () => {
    assert.equal(cellSpeech({...base, type: 'student', text: 'Why?'}), 'You asked: Why?');
    assert.equal(cellSpeech({...base, type: 'text', title: 'Idea', markdown: 'Body'}), 'Idea.\n\nBody');
    assert.equal(cellSpeech({...base, type: 'diagram', diagram: {items: []}}), '');
    assert.equal(cellSpeech({...base, type: 'code', language: 'python', code: 'x = 1'}), '');
});
