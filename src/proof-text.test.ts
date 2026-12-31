// A proof told as text: its source and sections come from the proof object, and lines and steps lead to each other.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GOAL_SECTION, plainLabel, proofIdOf, proofNotes, proofSource, sectionOfLine, stepOfSection, stepSections } from './proof-text.ts';
import { pseudocodeFileFor } from './generated-pseudocode.ts';
import type { Proof } from './proof.ts';

const proof: Proof = {id: 'iv/Earliest end', title: 'Why the one that ends first', technique: 'direct', goal: 'Keeping the first to end is best',
    steps: [{id: 'a', type: 'definition', label: 'Two answers', math: 'f_1 \\le o_1', justification: '$f$ ends first'},
        {id: 'a', label: '$n \\le k$ holds', explanation: 'A note\nover two lines'}, {label: 'Done', type: 'conclusion'}]};

test('the source says every part of the proof, a section over each step, all lines covered', () => {
    const src = proofSource(proof);
    assert.deepEqual([src.language, src.proof, src.path], ['proof', 'iv/Earliest end', 'proofs/iv-earliest-end.proof']);
    assert.deepEqual(src.sections!.map(s => [s.id, s.title, s.from, s.to]),
        [[GOAL_SECTION, 'The claim', 1, 3], ['a', 'Two answers', 4, 6], ['step-2', 'n ≤ k holds', 7, 8], ['step-3', 'Done', 9, 9]]);
    assert.equal(src.source.split('\n').length, 9);
    assert.match(src.source, /Math: f_1 \\le o_1\n {3}Because: \$f\$ ends first/);
    assert.match(src.source, /Note: A note over two lines/);
});

test('sections and steps lead to each other', () => {
    assert.deepEqual(stepSections(proof), ['a', 'step-2', 'step-3']);
    assert.deepEqual([GOAL_SECTION, 'a', 'step-3', 'gone', undefined].map(s => stepOfSection(proof, s)), [-1, 0, 2, null, null]);
    const src = proofSource(proof);
    assert.deepEqual([1, 5, 9, 10].map(n => sectionOfLine(src, n)), [GOAL_SECTION, 'a', 'step-3', undefined]);
});

test('a proof without an id is known by its title', () => {
    assert.equal(proofIdOf({title: 'T'}), 'T');
    assert.equal(proofIdOf({}), '');
});

test('what is written for a proof is its proof text, not pseudocode', () => {
    const src = proofSource(proof), file = pseudocodeFileFor(src, {pseudocode: 'Claim: x', sections: [{id: GOAL_SECTION, title: 'The claim', from: 1, to: 1}]});
    assert.deepEqual([file.id, file.path, file.language, file.proof], ['proof:iv/Earliest end~pseudo', src.path, 'proof', 'iv/Earliest end']);
});

test('each section of the text carries what the proof says there, in its notation', () => {
    const notes = proofNotes({sections: [{id: GOAL_SECTION, title: '', from: 1, to: 2}, {id: 'a', title: '', from: 3, to: 4}, {id: 'gone', title: '', from: 5, to: 5}]}, proof);
    assert.deepEqual(notes.map(n => [n.line, n.endLine]), [[1, 2], [3, 4]]);
    assert.equal(notes[1]!.text, '**1. Two answers**\n\n$$f_1 \\le o_1$$\n\n$f$ ends first');
});

test('a label as a plain title', () => assert.equal(plainLabel('**So** $a \\ge \\frac{b}{c}$'), 'So a ≥ bc'));
