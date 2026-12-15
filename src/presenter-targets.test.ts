/** Where the presenter's refs lead: a tensor's cells by row and column, and cells inside a system block's frame. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {state} from '/state.js';
import {withDataOffset, dataToWorld, currentDataOffset} from '/coords.js';
import {objectCellAnchor} from '/object-anchor.js';
import {tensorBlock, tensorRows} from '/presenter-refs.js';

test('one index into a tensor is a row, as in numpy; into a single row, a column', () => {
    assert.deepEqual(tensorBlock('0', 5, 4), [0, 0, 0, 3]);
    assert.deepEqual(tensorBlock('1:3', 5, 4), [1, 2, 0, 3]);
    assert.deepEqual(tensorBlock('2', 1, 4), [0, 0, 2, 2]);
    assert.deepEqual(tensorBlock('0, 0', 5, 4), [0, 0, 0, 0]);
    assert.deepEqual(tensorBlock(':, 1', 5, 4), [0, 4, 1, 1]);
    assert.equal(tensorBlock('3', 3, 6), null);
});

test('a small tensor lists the rows that read something, each cell by its index; a large or empty one lists none', () => {
    const shown = {cells: ['', '100', '', ''], rowLabels: ['A', ''], colLabels: ['', 'new']};
    assert.deepEqual(tensorRows('T', shown, 2, 2), [{ref: 'T[0, :]', about: 'row 0 (A): [0, 1] (new) reads 100'}]);
    assert.deepEqual(tensorRows('T', {...shown, cells: ['', '', '', '']}, 2, 2), []);
    assert.deepEqual(tensorRows('T', shown, 100, 100), []);
    assert.deepEqual(tensorRows('T', undefined, 2, 2), []);
});

test('no description is longer than the presenter expert takes', () => {
    const long = {cells: Array.from({length: 60}, () => 'x'.repeat(80)), rowLabels: [], colLabels: []};
    for (const t of tensorRows('T', long, 1, 60)) assert.ok(t.about.length <= 300);
});

test('a cell inside a system block is found where the block puts it', () => {
    state.currentRange = [[-10, 10], [-10, 10], [-10, 10]];state.currentScale = [1, 1, 1];
    state.legendToggledOff = new Set();
    const cells = {vertical: false, at: () => ({position: [1, 1, 0], corners: [[0, 0, 0], [2, 2, 0]]})};
    const inBlock = withDataOffset([5, -3, 0], () => ({dataOffset: currentDataOffset(), world: dataToWorld([1, 1, 0])}));
    state.elementRegistry = {row: {hidden: false, tracker: {planeMeshes: [{visible: true, userData: {arrayCellTarget: cells, dataOffset: inBlock.dataOffset}}]}}} as unknown as typeof state.elementRegistry;
    const at = objectCellAnchor('row', 0)!;
    assert.deepEqual(at.position, [6, -2, 0]);
    assert.deepEqual(at.corners, [[5, -3, 0], [7, -1, 0]]);
    assert.deepEqual(dataToWorld(at.position), inBlock.world);
});
