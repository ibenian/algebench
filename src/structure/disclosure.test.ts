/** Disclosure (Visual Cue): which drawn parts of a diagram show when only some of its elements are revealed. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {elementIds, normalizeDiagram} from '/structure/model.js';
import {layoutDiagram, ownerOf, type Prim} from '/structure/layout.js';
import {type Reveal, disclosure, looks} from '/structure/disclosure.js';

const TWO_SUM = {
    given: ['nums', 'target'],
    items: [
        {kind: 'group', id: 'state', layout: 'row', items: [
            {kind: 'map', id: 'seen', label: 'seen', header: ['number', 'index'], entries: [{key: 2, value: 0}, {key: 7, value: 1}]},
            {kind: 'text', id: 'complement', tex: 'goal - v'},
        ]},
        {kind: 'array', id: 'nums', items: [2, 7, 11, 15]},
        {kind: 'value', id: 'target', label: 'target', value: 9},
    ],
    links: [{id: 'lookup', from: 'complement', to: 'seen', label: 'in seen?'}],
    pointers: [{to: 'nums.1', label: 'i'}],
};

const LRU = {
    items: [
        {kind: 'map', id: 'cache', dir: 'row', entries: [{key: 'a', value: '•'}, {key: 'b', value: '•'}]},
        {kind: 'list', id: 'list', doubly: true, items: [
            {id: 'b', fields: [{name: 'key', value: 'b'}, {name: 'val', value: 20}]},
            {id: 'a', fields: [{name: 'key', value: 'a'}, {name: 'val', value: 10}]}]},
    ],
    links: [{from: 'cache.a.value', to: 'list.a', line: 'dashed'}, {from: 'cache.b.value', to: 'list.b', line: 'dashed'}],
};

function setup(raw: unknown) {
    const n = normalizeDiagram(raw);
    assert.deepEqual(n.problems, []);
    const l = layoutDiagram(n.diagram!);
    /** The texts shown, and the owners of what shows, given what is revealed. */
    const view = (reveal: Reveal) => {
        const shown = l.prims.filter(disclosure(n, l, reveal));
        return {shown, texts: shown.filter((p): p is Prim & {t: 'text'} => p.t === 'text').map(p => p.text), owners: new Set(shown.map(ownerOf))};
    };
    return {n, l, view};
}

test('every connection has an id of its own: authored, or its kind and position', () => {
    const {n} = setup(LRU);
    assert.deepEqual([...n.connections.keys()], ['link-0', 'link-1']);
    const ids = elementIds(setup(TWO_SUM).n);
    for (const id of ['seen', 'seen.2', 'seen.2.value', 'complement', 'lookup', 'pointer-0', 'state']) assert.ok(ids.includes(id), id);
});

test('an id that names something else already is not a connection\'s', () => {
    const n = normalizeDiagram({items: [{kind: 'array', id: 'a', items: [1]}], links: [{id: 'a', from: 'a.0', to: 'a'}]});
    assert.match(n.problems.join('\n'), /"a" is used twice/);
    assert.deepEqual([...n.connections.keys()], ['link-0']);
});

test('nothing revealed: only what the diagram gives shows', () => {
    const {view} = setup(TWO_SUM);
    const {texts, owners} = view([]);
    assert.ok(texts.includes('target') && texts.includes('15'), texts.join(','));
    assert.ok(!texts.includes('seen') && !texts.includes('number') && !texts.includes('in seen?') && !texts.includes('i'));
    assert.ok(![...owners].some(o => o.startsWith('seen') || o === 'complement' || o === 'lookup'));
});

test('everything shows when all is revealed; the layout is the same either way', () => {
    const {l, view} = setup(TWO_SUM);
    assert.equal(view('all').shown.length, l.prims.length);
    assert.equal(view(['seen']).shown.length < l.prims.length, true);
});

test('revealing a structure shows it whole, its title and header with it, and not its neighbours', () => {
    const {view} = setup(TWO_SUM);
    const {texts, owners} = view(['seen']);
    for (const t of ['seen', 'hash map', 'number', 'index', '2', '7']) assert.ok(texts.includes(t), t);
    assert.ok(!owners.has('complement') && !owners.has('lookup'));
});

test('a nested element shows alone: its container\'s frame comes with it, its siblings don\'t', () => {
    const {view} = setup(LRU);
    const {owners} = view(['cache.a.value']);
    assert.ok(owners.has('cache.a.value') && owners.has('cache'));
    assert.ok(!owners.has('cache.a.key') && !owners.has('cache.b.value') && !owners.has('cache.b.key'));
    assert.ok(![...owners].some(o => o.startsWith('list')));
});

test('two visible elements don\'t show the link between them; the link, once revealed, brings its ends', () => {
    const {view} = setup(TWO_SUM);
    assert.ok(!view(['seen', 'complement']).owners.has('lookup'));
    assert.ok(!view(['seen', 'complement']).texts.includes('in seen?'));
    const {owners, texts} = view(['lookup']);
    assert.ok(owners.has('lookup') && texts.includes('in seen?'));
    assert.ok(owners.has('complement') && owners.has('seen'));
});

test('a cross-structure link between nested elements shows on its own', () => {
    const {view} = setup(LRU);
    const {owners} = view(['cache.a', 'list.a', 'link-0']);
    assert.ok(owners.has('link-0') && !owners.has('link-1'));
    assert.ok(owners.has('list.a') && !owners.has('list.b'));
});

test('a list\'s arrow between two nodes shows only with both of them', () => {
    const {view} = setup(LRU);
    assert.ok(!view(['list.a']).owners.has('list.a#link'));
    assert.ok(view(['list.a', 'list.b']).owners.has('list.a#link'));
    assert.ok(view(['list']).owners.has('list.a#link'));
});

test('a tree\'s edge shows with both its nodes; a graph\'s edge only when it (or the graph) is revealed', () => {
    const {view} = setup({items: [
        {kind: 'tree', id: 't', root: {value: 1, children: [2, 3]}},
        {kind: 'graph', id: 'g', nodes: ['A', 'B'], edges: [['A', 'B', 4]]},
    ]});
    assert.ok(!view(['t.2']).owners.has('t.2#edge'));
    assert.ok(view(['t.1', 't.2']).owners.has('t.2#edge'));
    assert.ok(!view(['g.A', 'g.B']).owners.has('g.A-B'));
    const edge = view(['g.A-B']);
    assert.ok(edge.owners.has('g.A-B') && edge.owners.has('g.A') && edge.texts.includes('4'));
    assert.ok(view(['g']).owners.has('g.A-B'));
});

test('a position reveals its element; repeats and unknown ids change nothing', () => {
    const {view} = setup(TWO_SUM);
    const byName = view(['seen.2']).shown.length;
    assert.equal(view(['seen.0']).shown.length, byName);
    assert.equal(view(['seen.2', 'seen.2', 'nope']).shown.length, byName);
});

test('a revealed pointer shows with its label', () => {
    const {view} = setup(TWO_SUM);
    assert.ok(!view([]).texts.includes('i'));
    assert.ok(view(['pointer-0']).texts.includes('i'));
});

test('partial: what isn\'t revealed is a wordless silhouette; highlights and label backings stay hidden', () => {
    const {n, l} = setup(TWO_SUM);
    const look = looks(n, l, ['seen'], true);
    const of = (pred: (p: Prim) => boolean) => new Set(l.prims.map((p, i) => [p, look[i]] as const).filter(([p]) => pred(p)).map(([, k]) => k));
    assert.deepEqual(of(p => ownerOf(p) === 'complement' && p.t === 'math'), new Set(['hidden']));
    assert.deepEqual(of(p => ownerOf(p) === 'lookup' && p.t === 'path'), new Set(['silhouette']));
    assert.deepEqual(of(p => ownerOf(p) === 'lookup' && p.t !== 'path'), new Set(['hidden']));
    assert.ok(l.prims.every((p, i) => look[i] !== 'silhouette' || (p.t !== 'text' && p.t !== 'math')));
    assert.ok(of(p => ownerOf(p).startsWith('seen')).has('shown'));
    assert.ok(!looks(n, l, ['seen'], false).includes('silhouette'));
});
