/** A diagram of several functions, scoped to the one being typed (Visual Cue). */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeDiagram} from '/structure/model.js';
import {scopeDiagram, scoped} from '/structure/scope.js';

const BOTH = {
    title: 'Remember what you have seen', caption: 'Both functions',
    given: ['nums', 'sums'],
    items: [
        {kind: 'group', id: 'two_sum', function: 'two_sum', items: [{kind: 'array', id: 'nums', items: [2, 7]}, {kind: 'map', id: 'seen', entries: []}]},
        {kind: 'group', id: 'subarray_sum', function: 'subarray_sum', items: [{kind: 'array', id: 'sums', items: [1, 2]}, {kind: 'value', id: 'want', value: 1}]},
        {kind: 'text', id: 'note', text: 'shared'},
    ],
    links: [{id: 'lookup', from: 'nums.0', to: 'seen'}, {id: 'count', from: 'want', to: 'sums.1'}],
    pointers: [{to: 'sums.0', label: 'k'}],
    highlights: [{targets: ['nums.1', 'sums.1']}],
};

test('only the function\'s own parts, and those that name none', () => {
    const one = scopeDiagram(BOTH, 'two_sum') as typeof BOTH;
    assert.deepEqual(one.items.map(i => i.id), ['two_sum', 'note']);
    assert.deepEqual(one.links.map(l => l.id), ['lookup']);
    assert.deepEqual(one.pointers, []);
    assert.deepEqual(one.highlights, [{targets: ['nums.1']}]);
    assert.deepEqual(one.given, ['nums']);
    assert.equal(one.caption, undefined);
    assert.deepEqual(normalizeDiagram(one).problems, []);
});

test('another function, or none named, leaves out the parts named for others', () => {
    assert.deepEqual((scopeDiagram(BOTH, 'subarray_sum') as typeof BOTH).items.map(i => i.id), ['subarray_sum', 'note']);
    assert.deepEqual((scopeDiagram(BOTH, null) as typeof BOTH).items.map(i => i.id), ['note']);
});

test('a diagram that names no function is drawn whole, as it is', () => {
    const plain = {items: [{kind: 'array', id: 'a', items: [1]}], caption: 'kept'};
    assert.equal(scoped(plain), false);
    assert.equal(scopeDiagram(plain, 'f'), plain);
});

test('scoped to a function, the diagram takes its part\'s title: the whole one may speak of another function', () => {
    const raw = {title: 'dfs_order: as deep as it can go', items: [
        {kind: 'graph', id: 'g', nodes: [{id: '0'}], edges: []},
        {kind: 'group', id: 'row', items: [
            {kind: 'group', id: 'a', function: 'dfs_order', frame: true, title: 'dfs_order: inside dfs(3)', items: [{kind: 'value', id: 'x', value: 1}]},
            {kind: 'group', id: 'b', function: 'all_paths', frame: true, title: 'all_paths(0 → 4)', items: [{kind: 'value', id: 'y', value: 2}]}]}]};
    assert.equal((scopeDiagram(raw, 'all_paths') as {title: string}).title, 'all_paths(0 → 4)');
    // A part without a title keeps the whole one.
    assert.equal((scopeDiagram(BOTH, 'two_sum') as {title: string}).title, 'Remember what you have seen');
});
