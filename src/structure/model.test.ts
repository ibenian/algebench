import {test} from 'node:test';
import assert from 'node:assert/strict';
import {LIMITS, addressesOf, normalizeDiagram} from '/structure/model.js';

const addresses = (raw: unknown) => addressesOf(normalizeDiagram(raw));

test('every element of every kind gets an address under its shape', () => {
    const n = normalizeDiagram({items: [
        {kind: 'array', id: 'arr', items: [1, {id: 'mid', value: 2}, 3]},
        {kind: 'map', id: 'cache', entries: [{key: 'a', value: 1}, {key: 'hello world', value: 2}]},
        {kind: 'list', id: 'list', items: [{id: 'b', fields: [{name: 'key', value: 'b'}, {name: 'val', value: 2}]}]},
        {kind: 'matrix', id: 'm', rows: [[1, 2], [3, 4]]},
        {kind: 'heap', id: 'h', items: [9, 5, 7]},
        {kind: 'trie', id: 't', words: ['to', 'tea']},
        {kind: 'graph', id: 'g', nodes: ['A', 'B'], edges: [['A', 'B', 3]]},
        {kind: 'box', id: 'node', title: 'Node', fields: [{name: 'next', value: '•'}]},
    ]});
    assert.deepEqual(n.problems, []);
    const all = new Set(addressesOf(n));
    for (const a of ['arr', 'arr.0', 'arr.mid', 'arr.2', 'cache.a', 'cache.a.key', 'cache.a.value', 'cache.hello-world.value',
        'list.b', 'list.b.key', 'list.b.val', 'm.1', 'm.1.0', 'h.0', 'h.2', 't.root', 't.t', 't.to', 't.te', 't.tea', 'g.A', 'g.A-B', 'node.next'])
        assert.ok(all.has(a), a);
});

test('an element named by its id is still reachable by its position', () => {
    const n = normalizeDiagram({items: [{kind: 'array', id: 'arr', items: [1, {id: 'mid', value: 2}]}], pointers: [{to: 'arr.1', label: 'i'}]});
    assert.equal(n.addresses.get('arr.1'), 'arr.mid');
    assert.equal(n.diagram!.pointers[0]!.to, 'arr.mid');
});

test('a shape nested in a cell takes the cell\'s address', () => {
    const all = addresses({items: [{kind: 'map', id: 'buckets', entries: [{key: 'x', value: {kind: 'list', id: 'ignored', items: [{id: 'n1', value: 7}]}}]}]});
    assert.ok(all.includes('buckets.x.value.n1'));
    assert.ok(!all.includes('ignored'));
});

test('shapes in groups keep their own top-level addresses', () => {
    const all = addresses({items: [{kind: 'group', id: 'state', items: [{kind: 'queue', id: 'queue', items: ['A']}]}]});
    assert.ok(all.includes('state') && all.includes('queue') && all.includes('queue.0'));
});

test('links, pointers, ranges and highlights must name addresses; one-to-many is kept', () => {
    const n = normalizeDiagram({
        items: [{kind: 'array', id: 'a', items: [1, 2, 3]}],
        links: [{from: 'a.0', to: ['a.1', 'a.2']}, {from: 'a.0', to: 'nope'}],
        pointers: [{to: 'a.9', label: 'x'}],
        highlights: [{targets: ['a.1', 'a.7']}],
    });
    assert.deepEqual(n.diagram!.links.map(l => l.to), [['a.1', 'a.2']]);
    assert.equal(n.diagram!.pointers.length, 0);
    assert.deepEqual(n.diagram!.highlights[0]!.targets, ['a.1']);
    assert.equal(n.problems.length, 3);
});

test('unsound parts are dropped and reported, never thrown', () => {
    const n = normalizeDiagram({items: [
        {kind: 'script', id: 'x'},
        {kind: 'array', id: 'bad id!', items: [1]},
        {kind: 'value', id: 'v', value: {nested: true}, tone: 'neon'},
    ]});
    assert.ok(n.diagram);
    assert.match(n.problems.join('\n'), /unknown kind "script"/);
    assert.match(n.problems.join('\n'), /not a name/);
    assert.match(n.problems.join('\n'), /unknown tone "neon"/);
    for (const junk of [null, 42, 'svg', [], {items: 'x'}, {items: [null, 1, []]}, {items: [{kind: 'tree', id: 't', root: {children: 5}}]}])
        assert.doesNotThrow(() => normalizeDiagram(junk));
});

test('size is capped: too many elements, too deep, too long', () => {
    const many = normalizeDiagram({items: Array.from({length: 20}, (_, i) => ({kind: 'array', id: `a${i}`, items: Array.from({length: 100}, (_, j) => j)}))});
    assert.ok(addressesOf(many).length <= LIMITS.elements + 40);
    assert.match(many.problems.join('\n'), /more than/);
    let deep: unknown = {kind: 'array', items: [1]};
    for (let i = 0; i < 20; i++) deep = {kind: 'array', items: [deep]};
    assert.match(normalizeDiagram({items: [{...(deep as object), id: 'd'}]}).problems.join('\n'), /nested deeper/);
    const long = normalizeDiagram({items: [{kind: 'value', id: 'v', value: 'x'.repeat(1000)}]});
    assert.ok(JSON.stringify(long.diagram).length < 600);
});

test('a binary tree keeps an empty side; ids come from unique values, else from order', () => {
    const n = normalizeDiagram({items: [{kind: 'tree', id: 't', binary: true, root: {value: 5, right: {value: 7}, left: null}}]});
    const root = (n.diagram!.root.items[0] as {root: {id: string; children: unknown[]}}).root;
    assert.equal(root.id, '5');
    assert.deepEqual(root.children.map(c => c && (c as {id: string}).id), [null, '7']);
    const dup = addresses({items: [{kind: 'tree', id: 't', root: {value: 1, children: [1, 2]}}]});
    assert.ok(dup.includes('t.n0') && dup.includes('t.n1') && dup.includes('t.2'));
});

test('a legend says what the symbols stand for, as a list or as symbol → meaning', () => {
    const items = [{kind: 'value', id: 'n', value: 5}];
    assert.deepEqual(normalizeDiagram({items, legend: ['n: the words in the list', 'L: a word\'s length', '']}).diagram?.legend,
        ['n: the words in the list', 'L: a word\'s length']);
    assert.deepEqual(normalizeDiagram({items, legend: {M: 'the words', L: 'their length'}}).diagram?.legend, ['M: the words', 'L: their length']);
    const bad = normalizeDiagram({items, legend: 'n: words'});
    assert.equal(bad.diagram?.legend, undefined);
    assert.ok(bad.problems.some(p => p.startsWith('legend')));
});

test("a table row written {values} is read as {cells}", () => {
    const n = normalizeDiagram({items: [{kind: 'table', id: 't', columns: ['a', 'b'], rows: [{values: ['1', '2'], tone: 'good'}]}]});
    const t = n.diagram!.root.items[0] as {rows: {cells: {content: {text?: string}}[]}[]};
    assert.deepEqual(t.rows[0]!.cells.map(c => c.content.text), ['1', '2']);
});
