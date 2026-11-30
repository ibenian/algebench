// The Notebook's model: the working-cell rules, compact contexts (no rendering payloads), and visuals from shapes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendCell, deleteCell, newNotebook, notebookChatContext, questionHistory, searchNotebooks, setWorkingCell, updateCell, visualFromShapes, shapesByOwner, workingContext, workingContextText, type NewCell, type Notebook, type Question } from '/notebook/model.js';

const Q: Question = {kind: 'single', prompt: 'Which window sum is next?', options: [{id: 'A', text: '7'}, {id: 'B', text: '9'}],
    reasoning: 'optional', concepts: ['dsa.sliding-window'], key: {correct: ['B'], answer: '9: drop 1, add 3', criteria: 'drop the left, add the right'}};

function build(): Notebook {
    let nb = newNotebook('Algorithm Patterns', 1);
    const add = (c: NewCell) => { nb = appendCell(nb, c, {now: nb.updatedAt + 1}).notebook; };
    add({type: 'student', text: 'Why does sliding window fail with negatives?'});
    add({type: 'text', markdown: 'A negative number can make a shorter window larger.'});
    add({type: 'diagram', diagram: {items: [{kind: 'array', id: 'nums', items: [2, -1, 3]}]}});
    add({type: 'animation', animation: {title: 'Shrinking', scene: {items: []}, steps: [{say: 'hi', actions: []}]}});
    add({type: 'question', question: Q});
    add({type: 'diagram', diagram: {items: [{kind: 'array', id: 'w', items: [1]}]}});
    return nb;
}

test('a context-starting cell becomes the working cell; supporting cells never move it', () => {
    const nb = build();
    assert.equal(nb.cells.length, 6);
    // Cell 5 (the AI question) is working; cell 6, appended after it, did not change that.
    assert.equal(nb.workingCellId, nb.cells[4]!.id);
    assert.deepEqual(workingContext(nb).map(c => c.type), ['question', 'diagram']);
});

test('the student sets the working cell explicitly; updating a cell (an answer) does not move it', () => {
    let nb = build();
    nb = setWorkingCell(nb, nb.cells[0]!.id);
    assert.equal(nb.workingCellId, nb.cells[0]!.id);
    nb = updateCell(nb, nb.cells[4]!.id, c => c.type === 'question' ? {...c, response: {choices: ['A'], text: '', at: 9}} : c);
    assert.equal(nb.workingCellId, nb.cells[0]!.id);
    assert.equal(setWorkingCell(nb, 'nope'), nb);
});

test('deleting the working cell moves the working context to the previous context-starting cell', () => {
    let nb = build();
    nb = deleteCell(nb, nb.workingCellId!);
    assert.equal(nb.workingCellId, nb.cells[0]!.id);
    nb = deleteCell(nb, nb.cells[0]!.id);
    assert.equal(nb.workingCellId, null);
});

test('the chat context is compact: one line a cell of the working context, no diagram JSON, no answer key', () => {
    const nb = build();
    const ctx = notebookChatContext(nb);
    assert.equal(ctx.name, 'Algorithm Patterns');
    assert.equal(ctx.cells.length, 2);
    assert.equal(ctx.cells[0]!.working, true);
    assert.match(ctx.cells[0]!.line, /single-choice question: Which window sum is next\?; not answered yet;.*options: A\) 7 \| B\) 9/);
    assert.match(ctx.cells[1]!.line, /^diagram: array: 1$/);
    const text = JSON.stringify(ctx);
    assert.doesNotMatch(text, /drop the left/);
    assert.doesNotMatch(text, /"items"/);
});

test('experts get the question history (also outside the working context) and the key only once evaluated', () => {
    let nb = build();
    const qid = nb.cells[4]!.id;
    nb = updateCell(nb, qid, c => c.type === 'question' ? {...c, response: {choices: ['A'], text: 'I added 1', at: 9},
        evaluation: {id: 'ev1', score: 0, verdict: 'incorrect', feedback: 'Drop the left element.', concepts: [], at: 10}} : c);
    nb = appendCell(nb, {type: 'student', text: 'And prefix sums?'}).notebook;
    const hist = questionHistory(nb);
    assert.equal(hist.length, 1);
    assert.match(hist[0]!, /student answered: A, reasoning: I added 1; evaluation: incorrect \(0\.00\)/);
    nb = setWorkingCell(nb, qid);
    assert.match(workingContextText(nb), /\[working\].*answer key: correct B/);
});

test('notebooks are searched by name, newest first', () => {
    const all = [{name: 'Graphs', updatedAt: 1}, {name: 'Algorithm Patterns', updatedAt: 3}, {name: 'Patterns II', updatedAt: 5}];
    assert.deepEqual(searchNotebooks(all, 'pattern').map(n => n.name), ['Patterns II', 'Algorithm Patterns']);
    assert.equal(searchNotebooks(all, '').length, 3);
});

test('an expert\'s shapes are grouped by owner and drawn as diagrams through the animation pipeline\'s validation', () => {
    const groups = shapesByOwner([{id: 'nums', kind: 'array', values: '2, -1, 3', owner: 'question'}, {id: 'nums', kind: 'array', values: '2, 3', owner: 'B'}, {id: 'bad', kind: 'nonsense'}]);
    assert.deepEqual([...groups.keys()], ['question', 'B']);
    const v = visualFromShapes(groups.get('question')!);
    const items = (v.diagram as {items: {kind: string; items: unknown[]}[]}).items;
    assert.equal(items[0]!.kind, 'array');
    assert.deepEqual(items[0]!.items, ['2', '-1', '3']);
    assert.equal(visualFromShapes([]).diagram, undefined);
});
