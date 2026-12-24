import { test } from 'node:test';
import assert from 'node:assert/strict';
import { libraryFind, libraryItem, libraryItems, libraryList, notebookKept } from './library.js';

const lesson = {
    scenes: [
        { id: 'one', steps: [{ structure: { title: 'Queue', items: [1] } }] },
        { id: 'two', steps: [{}, { id: 'pop', structure: { title: 'Heap' }, illustrations: [{ title: 'Heap as array' }] }] },
    ],
    codeFiles: [{ id: 'h', path: 'heap.py', language: 'python', source: 'def pop(): ...', structure: { title: 'Heap in code' } }],
};
const kept = [{ kind: 'animation' as const, content: { title: 'Sift down', steps: [] }, where: 'made here' }];
const items = libraryItems(lesson, kept);
const shown = { visuals: new Set(['Heap']), code: 'heap.py' };

test('everything the lesson has, with where it belongs', () => {
    assert.deepEqual(items.map(i => [i.item, i.title, i.where]), [
        ['i1', 'Queue', 'scene 1, step 1'], ['i2', 'Heap', 'scene 2, step 2'], ['i3', 'Heap as array', 'scene 2, step 2'],
        ['i4', 'Heap in code', 'code file heap.py'], ['a1', 'Sift down', 'made here'], ['c1', 'heap.py', 'the lesson'],
    ]);
});

test('what is on screen comes first and says so, then the open scene', () => {
    const l = libraryList(items, shown, 2) as Record<string, { total: number; items: { item: string; on_screen?: boolean }[] }>;
    assert.deepEqual(l.illustrations!.items.map(i => i.item), ['i2', 'i3', 'i1', 'i4']);
    assert.deepEqual(l.illustrations!.items.filter(i => i.on_screen).map(i => i.item), ['i2']);
    assert.equal(l.code!.items[0]!.on_screen, true);
    assert.equal(l.animations!.total, 1);
});

test('the illustration in front of the learner comes first', () => {
    const l = libraryList(items, { visuals: new Set(['Heap', 'Heap as array']), looking: 'Heap as array' }, 2) as Record<string, { items: { item: string; looking_at?: boolean }[] }>;
    assert.deepEqual(l.illustrations!.items.slice(0, 2).map(i => [i.item, i.looking_at]), [['i3', true], ['i2', undefined]]);
});

test('one item comes with its content', () => {
    assert.deepEqual(libraryItem(items, 'I1', shown).content, { items: [1] });
    assert.equal(libraryItem(items, 'c1', shown).source, 'def pop(): ...');
    assert.throws(() => libraryItem(items, 'i9', shown), /Nothing here is called i9/);
});

test('found by words: one with its content, several as a list', () => {
    assert.equal(libraryFind(items, 'queue', shown).item, 'i1');
    assert.equal(libraryFind(items, 'i3', shown).title, 'Heap as array');
    const several = libraryFind(items, 'heap', shown).found as Record<string, { total: number }>;
    assert.deepEqual([several.illustrations!.total, several.code!.total], [3, 1]);
    assert.throws(() => libraryFind(items, 'graph', shown), /Nothing here/);
});

test('a long list says how many it leaves out', () => {
    const many = libraryItems({ scenes: [{ steps: Array.from({ length: 70 }, (_, i) => ({ structure: { title: `Picture ${i}` } })) }] });
    const l = libraryList(many, { visuals: new Set() }) as Record<string, { items: unknown[]; not_listed?: string }>;
    assert.equal(l.illustrations!.items.length, 60);
    assert.match(l.illustrations!.not_listed!, /^10:/);
});

test('code the learner hid to write it is marked', () => {
    assert.match(String(libraryItem(items, 'c1', shown, true).hidden), /hints/);
    assert.equal(libraryItem(items, 'c1', { visuals: new Set() }, true).hidden, undefined);
});

test('the open notebook\'s pictures, without those that give an answer away', () => {
    const nb = { name: 'Mine', cells: [
        { id: 'a', animation: { title: 'Sift up' } },
        { id: 'b', question: { diagram: { title: 'Asked' } }, evaluation: { diagram: { title: 'Answer' } } },
    ] };
    assert.deepEqual(notebookKept(nb), [{ kind: 'animation', content: { title: 'Sift up' }, where: 'the notebook "Mine"' }]);
    assert.deepEqual(notebookKept(null), []);
});

test('the same visual kept twice is one item; no lesson is an empty list', () => {
    assert.equal(libraryItems(lesson, [...kept, ...kept]).length, items.length);
    assert.deepEqual(libraryItems(null), []);
});
