import { test } from 'node:test';
import assert from 'node:assert/strict';
import { annotationFor, annotatedExpressions, annotatedBlockAt, functionNote, signatureAt } from '/code-annotations.js';

const entries = [
    { name: 'cell', text: 'the popped cell' },
    { name: 'cell', line: 5, endLine: 6, text: "h's parameter" },
    { name: 'g', text: 'best known costs' },
    { line: 17, endLine: 25, text: 'relax the neighbours' },
    { line: 19, endLine: 20, text: 'skip walls' },
    { line: 9, col: 13, endCol: 21, text: 'the first guess' },
];

test('a name is documented by the narrowest range holding the line, else file-wide', () => {
    assert.equal(annotationFor(entries, ['cell'], 5)?.text, "h's parameter");
    assert.equal(annotationFor(entries, ['cell'], 11)?.text, 'the popped cell');
    assert.equal(annotationFor(entries, ['nb'], 11), null);
});

test('an expression key falls back to its root', () => {
    assert.equal(annotationFor(entries, ['g[cell]', 'g'], 14)?.text, 'best known costs');
});

test('unnamed entries are blocks (the narrowest holding a line) or expressions (a column range)', () => {
    assert.equal(annotatedBlockAt(entries, 19)?.text, 'skip walls');
    assert.equal(annotatedBlockAt(entries, 23)?.text, 'relax the neighbours');
    assert.equal(annotatedBlockAt(entries, 9), null, 'an expression is not a block');
    assert.deepEqual(annotatedExpressions(entries).map(e => e.text), ['the first guess']);
});

test('a heading gives the function and its parameters, in Python and in pseudocode', () => {
    const names = (source: string) => signatureAt(source, 1)?.params.map(p => p.name);
    assert.deepEqual(names('    def put(self, key: str, val=(1, 2), *rest, **more):  # note'), ['key', 'val', 'rest', 'more']);
    assert.deepEqual(names('def f(\n    a,\n    b=")",\n):'), ['a', 'b']);
    assert.deepEqual(names('Function Min-Window(s, t):'), ['s', 't']);
    assert.deepEqual(names('def read():'), []);
    assert.equal(signatureAt('x = f(1)', 1), null);
});

test('a function shows what it does, its arguments and what it returns', () => {
    const code = {source: 'def covers(window, t):\n    return True', annotations: [
        { name: 'covers', text: 'Does it cover t?', args: { window: 'The piece tried.' }, returns: 'True or False.' }, { name: 't', text: 'The letters needed.' }]};
    const note = functionNote(code, 1)!;
    assert.equal(note.signature, 'covers(window, t)');
    assert.equal(note.entry?.text, 'Does it cover t?');
    assert.deepEqual(note.args, [{ name: 'window', text: 'The piece tried.' }, { name: 't', text: 'The letters needed.' }], 'one from the note under its own name');
    assert.equal(note.returns, 'True or False.');
    // Pseudocode without the note takes it from its code; what it says itself wins.
    const pseudo = {source: 'Function Covers(window, t):\n    Return yes', annotations: [{ name: 't', text: 'The target.' }]};
    const told = functionNote(pseudo, 1, code)!;
    assert.equal(told.entry?.text, 'Does it cover t?');
    assert.deepEqual(told.args.map(a => a.text), ['The piece tried.', 'The target.']);
    assert.equal(told.returns, 'True or False.');
    // With no note at all, the signature still shows.
    assert.deepEqual(functionNote({source: 'def f(a):'}, 1), { signature: 'f(a)', entry: null, heading: null, args: [{ name: 'a', text: null }], returns: null });
    // The note on the def line comes with it; one on a block that starts there, or on an expression, does not.
    const lines = {source: 'def f(a):\n    return a', annotations: [{ line: 1, endLine: 2, text: 'the whole' }, { line: 1, col: 1, endCol: 3, text: 'an expression' }, { line: 1, text: 'O(1).' }]};
    assert.equal(functionNote(lines, 1)!.heading?.text, 'O(1).');
});
