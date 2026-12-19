// What the notebook reads aloud for a cell: words only (no diagrams, code or answer key), a question with its options,
// never its evaluation (that is read on its own, by its speaker or when it has just arrived).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cellSpeech } from '/notebook/speech.js';
import type { Cell } from '/notebook/model.js';

const base = {id: 'c', createdAt: 1};
const question: Cell = {...base, type: 'question', question: {kind: 'multiple', prompt: 'Which hold?', options: [{id: 'A', text: 'one'}, {id: 'B', text: ''}],
    reasoning: 'none', concepts: [], key: {correct: ['A'], answer: 'SECRET', criteria: 'SECRET'}}};

test('a question is read with its options, never its key nor its evaluation; the evaluation alone when asked', () => {
    const said = cellSpeech(question);
    assert.match(said, /^Question\. Which hold\?\n\nSelect all that apply\.\n\nOption A: one\.\nOption B\.$/);
    assert.doesNotMatch(said, /SECRET/);
    const done = {...question, evaluation: {id: 'e', score: 0.5, verdict: 'partial', feedback: 'Close.', concepts: [], at: 2}} as Cell;
    // Answered, the question's speaker still reads only the question: it must not sound like it answers it.
    assert.equal(cellSpeech(done), said);
    assert.equal(cellSpeech(done, 'evaluation'), 'Partly right.\n\nClose.');
});

test('words are read; diagrams, animations and code are not', () => {
    assert.equal(cellSpeech({...base, type: 'student', text: 'Why?'}), 'You asked: Why?');
    assert.equal(cellSpeech({...base, type: 'text', title: 'Idea', markdown: 'Body'}), 'Idea.\n\nBody');
    assert.equal(cellSpeech({...base, type: 'diagram', diagram: {items: []}}), '');
    assert.equal(cellSpeech({...base, type: 'code', language: 'python', code: 'x = 1'}), '');
});

test('making a cell the working cell is announced with what it is, in a few words', () => {
    const q = {id: 'q', createdAt: 1, type: 'question' as const, question: {kind: 'single' as const, prompt: 'Why is the deque **monotonic**? Think about it.', options: [],
        reasoning: 'none' as const, concepts: [], key: {correct: [], answer: '', criteria: ''}}};
    assert.equal(cellSpeech(q, 'working'), "Working cell set. We'll explore from the question: Why is the deque monotonic?");
    assert.equal(cellSpeech({id: 'c', createdAt: 1, type: 'card', title: 'Prefix sums', markdown: '- x'}, 'working'),
        'Working cell set. We\'ll explore from the cheat sheet "Prefix sums"');
});

test("the notebook's own words come from `say` (the learner's language), the content as it is", () => {
    const tr: Record<string, string> = {question: 'Soru. {prompt}', optionText: 'Seçenek {id}: {text}.', incorrect: 'Tam değil.'};
    const say = (k: string, vars: Record<string, string> = {}) => (tr[k] ?? k).replace(/\{(\w+)\}/g, (_m, v: string) => vars[v] ?? '');
    const said = cellSpeech({id: 'q', createdAt: 1, type: 'question', question: {kind: 'single', prompt: 'Hangisi doğru?', options: [{id: 'A', text: 'BFS'}],
        reasoning: 'none', concepts: [], key: {correct: ['A'], answer: '', criteria: ''}},
        evaluation: {id: 'e', score: 0, verdict: 'incorrect', feedback: 'BFS seviye seviye gezer.', concepts: [], at: 1}} as never, 'all', say as never);
    assert.equal(said, 'Soru. Hangisi doğru?\n\nSeçenek A: BFS.');
});

test('a long working-cell announcement stops before a formula, never inside it', () => {
    const prompt = `Find the prefix sum array $P$ where $P[i] = \\sum_{k=0}^{i-1} nums[k] + ${'x_k + '.repeat(20)}y$ for every index.`;
    const said = cellSpeech({id: 'q', createdAt: 1, type: 'question', question: {kind: 'free', prompt, options: [], reasoning: 'required', concepts: [], key: {correct: [], answer: '', criteria: ''}}}, 'working');
    assert.equal(said, "Working cell set. We'll explore from the question: Find the prefix sum array $P$ where…");
});

test('a correct but suboptimal answer is said as such, not as partly right', () => {
    const cell = {id: 'q', createdAt: 1, type: 'question', question: {kind: 'free', prompt: 'Which approach?', options: [], reasoning: 'required', concepts: [],
        key: {correct: [], answer: '', criteria: ''}},
        evaluation: {id: 'e', score: 0.6, verdict: 'partial', correctness: 'correct', efficiency: 'suboptimal', feedback: 'It rescans every start.', concepts: [], at: 1}} as never;
    assert.equal(cellSpeech(cell, 'evaluation'), 'Correct, but not the most efficient way.\n\nIt rescans every start.');
});
