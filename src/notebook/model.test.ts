// The Notebook's model: the working-cell rules, compact contexts (no rendering payloads), and visuals from shapes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeOptionsAsk, appendCell, chatQuestion, feedbackBody, snippetText, cellLine, deleteCell, EXPERT_TEXT_BUDGET, fitLines, newNotebook, notebookChatContext, questionHistory, questionHistoryText, searchNotebooks, setWorkingCell, updateCell, visualFromShapes, shapesByOwner, workingContext, workingContextText, type NewCell, type Notebook, type Question } from '/notebook/model.js';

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

test('the chat gets the working cell in full: its text with its lines, and what it draws', () => {
    let nb = newNotebook('N', 1);
    const code = 'def f(x):\n    return x + 1';
    nb = appendCell(nb, {type: 'code', path: 'a.py', language: 'python', code: 'x' + 'y'.repeat(400) + '\n' + code}, {now: 2, working: true}).notebook;
    let w = notebookChatContext(nb).working!;
    assert.equal(w.type, 'code');
    assert.ok(w.text.includes(code), 'the code whole, lines kept');
    assert.ok(w.text.includes('y'.repeat(400)), 'past the one-line summary');
    const diagram = {title: 'Recipe', items: [{kind: 'box', id: 's0', title: 'Start'}]};
    nb = appendCell(nb, {type: 'diagram', title: 'Recipe', diagram}, {now: 3, working: true}).notebook;
    w = notebookChatContext(nb).working!;
    assert.deepEqual(w.visual, diagram);
    // A question: the student's work, and its answer key only once evaluated.
    nb = appendCell(nb, {type: 'question', question: Q, response: {choices: ['A'], text: 'it grows'}}, {now: 4}).notebook;
    w = notebookChatContext(nb).working!;
    assert.match(w.text, /Which window sum is next\?[\s\S]*A\) 7[\s\S]*The student answered: A[\s\S]*Their reasoning: it grows/);
    assert.doesNotMatch(w.text, /drop the left/);
    assert.equal(notebookChatContext(newNotebook('Empty', 1)).working, undefined);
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

test('expert requests stay within their limits however long the notebook: the latest history, the working context from its start', () => {
    let nb = newNotebook('Long', 1);
    // Answered and evaluated at length, as in a real notebook: twenty of these overflow a request on their own.
    const long = 'y'.repeat(600);
    for (let i = 0; i < 60; i++) {
        const r = appendCell(nb, {type: 'question', question: {...Q, prompt: `Q${i} ${'x'.repeat(400)}`, options: 'ABCDEF'.split('').map(id => ({id, text: long}))}});
        nb = updateCell(r.notebook, r.cell.id, c => c.type === 'question' ? {...c, response: {choices: ['A'], text: long, at: 1},
            evaluation: {id: `e${i}`, score: 0, verdict: 'incorrect', feedback: long, concepts: [], at: 2}} : c);
    }
    const hist = questionHistoryText(nb);
    assert.ok(hist.length <= EXPERT_TEXT_BUDGET, `history ${hist.length}`);
    assert.match(hist, /^\(\d+ earlier left out\)/);
    assert.match(hist, /Q59 /);
    assert.match(fitLines(['old', 'x'.repeat(80), 'new'], 145), /^\(1 earlier left out\)\nx+\nnew$/);
    nb = setWorkingCell(nb, nb.cells[0]!.id);
    const ctx = workingContextText(nb);
    assert.ok(ctx.length <= EXPERT_TEXT_BUDGET);
    assert.match(ctx, /^1\. \[working\] single-choice question: Q0 /);
    assert.equal(fitLines(['a', 'b'], 100), 'a\nb');
});

test('a question the chat asked becomes a question cell: options lettered, the key by letter or by text, kind inferred', () => {
    const known = (id: string) => id === 'dsa.prefix-sum';
    const c = chatQuestion({text: 'What is sum(nums[2..5])?', options: ['19', '23', ' '], correct: ['a'], answer: 'P[6] - P[2] = 19',
        concepts: ['dsa.prefix-sum', 'made.up']}, known);
    assert.ok(c && c.type === 'question');
    assert.deepEqual(c.question.options, [{id: 'A', text: '19'}, {id: 'B', text: '23'}]);
    assert.equal(c.question.kind, 'single');
    assert.deepEqual(c.question.key.correct, ['A']);
    assert.deepEqual(c.concepts, ['dsa.prefix-sum']);
    const multi = chatQuestion({text: 'Which are O(1)?', options: ['lookup', 'scan', 'push'], correct: ['lookup', 'C']}, known);
    assert.equal(multi?.type === 'question' && multi.question.kind, 'multiple');
    assert.deepEqual(multi?.type === 'question' && multi.question.key.correct, ['A', 'C']);
    const free = chatQuestion({text: 'Why does it need n + 1 entries?'}, known);
    assert.equal(free?.type === 'question' && free.question.kind, 'free');
    assert.equal(free?.type === 'question' && free.question.reasoning, 'required');
    assert.equal(chatQuestion({text: '  '}, known), null);
});

test('feedback drops a verdict it opens with, so it is not said twice', () => {
    assert.equal(feedbackBody('Correct! Both snippets use a hash map.'), 'Both snippets use a hash map.');
    assert.equal(feedbackBody('Not quite. The window can shrink.'), 'The window can shrink.');
    assert.equal(feedbackBody('**Partially correct:** you found the invariant.'), 'You found the invariant.');
    assert.equal(feedbackBody('Correctness depends on the invariant.'), 'Correctness depends on the invariant.');
    assert.equal(feedbackBody('Right pointer moves first.'), 'Right pointer moves first.');
});

test('a code question reads as its snippet, missing lines marked, with what the student wrote in place', () => {
    const code = {language: 'python', lines: ['for x in nums[1:]:', '    ???', '    best = max(best, cur)'], blanks: [1]};
    assert.equal(snippetText(code), 'for x in nums[1:]:\n    [missing line 1]\n    best = max(best, cur)');
    assert.equal(snippetText(code, ['cur = max(x, cur + x)']), "for x in nums[1:]:\n    cur = max(x, cur + x)   # <- the student's line 1\n    best = max(best, cur)");
    const line = cellLine({id: 'q', createdAt: 1, type: 'question', question: {kind: 'code', prompt: 'Keep the invariant.', options: [], reasoning: 'optional',
        concepts: [], code, key: {correct: [], answer: 'cur = max(x, cur + x)', criteria: ''}}, response: {choices: ['cur = cur + x'], text: '', at: 2}});
    assert.match(line, /^code-completion question: Keep the invariant\.; snippet \(python\): for x in nums\[1:\]: ⏎ \[missing line 1\] ⏎ best/);
    assert.match(line, /student wrote: cur = cur \+ x/);
});

test('Analyze Options asks for every option in turn, the right one last, with what the key knows of each', () => {
    const q: Question = {kind: 'multiple', prompt: '3Sum in O(n^2), O(1) space?', reasoning: 'none', concepts: [],
        options: [{id: 'A', text: 'Hash map'}, {id: 'B', text: 'Sorting'}, {id: 'C', text: 'Two pointers'}],
        key: {correct: ['B', 'C'], answer: 'Sort, then two pointers.', criteria: '', why: {A: 'O(n) space', B: 'enables the squeeze', C: 'O(n) per anchor'},
            credit: {A: 0, B: 1, C: 1}, rubric: [{approach: 'Sorting + two pointers', complexity: 'O(n^2)', verdict: 'optimal', score: 1, note: ''}]}};
    const ask = analyzeOptionsAsk(q, ['A', 'B'])!;
    assert.equal(ask.display, 'Analyze the options');
    assert.match(ask.text, /A\) Hash map {2}\[key: credit 0; O\(n\) space\]/);
    assert.match(ask.text, /B\) Sorting {2}\[key: right; credit 1; enables the squeeze\]/);
    assert.match(ask.text, /Known approaches \(graded by efficiency\): Sorting \+ two pointers \(O\(n\^2\)\): optimal, 1/);
    assert.match(ask.text, /I chose: A, B\./);
    assert.match(ask.text, /Keep the right \(or most efficient\) option\(s\) for last/);
    assert.equal(analyzeOptionsAsk({...q, options: []}), null);
});
