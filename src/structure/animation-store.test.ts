// createAnimationStore against a small in-memory IndexedDB: pins listed by where they were shown, newest first,
// unreadable records skipped, deleted ones gone, and no IndexedDB at all rejecting rather than throwing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAnimationStore, pinIdOf, whereOf, type PinnedAnimation } from './animation-store.js';

function fakeFactory() {
    const rows = new Map<string, Record<string, unknown>>();
    const req = <T>(result: T) => { const r: Record<string, unknown> = {result};setImmediate(() => (r.onsuccess as () => void)?.());return r; };
    const tx = () => {
        const t: Record<string, unknown> = {};
        setImmediate(() => (t.oncomplete as () => void)?.());
        t.objectStore = () => ({
            put: (v: Record<string, unknown>) => { rows.set(String(v.id ?? v.key), structuredClone(v)); },
            get: (id: string) => req(rows.has(id) ? structuredClone(rows.get(id)) : undefined),
            delete: (id: string) => { rows.delete(id); },
            index: () => ({getAll: (w: string) => req([...rows.values()].filter(v => v.where === w).map(v => structuredClone(v)))}),
            getAll: () => req([...rows.values()].map(v => structuredClone(v))),
        });
        return t;
    };
    const db = {objectStoreNames: {contains: () => false}, createObjectStore: () => ({createIndex() {}}), transaction: tx, close() {}};
    const factory = {open() { const r = req(db);setImmediate(() => (r.onupgradeneeded as () => void)?.());return r; }};
    return {factory: factory as unknown as IDBFactory, rows};
}

const rec = (id: string, place: string, savedAt: number): PinnedAnimation => ({
    id, lesson: 'algos', place, where: whereOf({lesson: 'algos', place}), title: id, savedAt,
    animation: {title: id, scene: {items: []}, steps: [{say: 'hi', actions: []}]},
});

test('pins are listed where they were shown, newest first, and deleted ones are gone', async () => {
    const {factory, rows} = fakeFactory();
    const store = createAnimationStore(factory);
    await store.save(rec('a', '1/2', 10));
    await store.save(rec('b', '1/2', 30));
    await store.save(rec('c', '1/3', 20));
    rows.set('junk', {id: 'junk', where: 'algos|1/2'});
    assert.deepEqual((await store.list({lesson: 'algos', place: '1/2'})).map(r => r.id), ['b', 'a']);
    assert.deepEqual((await store.list({lesson: 'algos', place: '1/3'})).map(r => r.id), ['c']);
    await store.delete('b');
    assert.deepEqual((await store.list({lesson: 'algos', place: '1/2'})).map(r => r.id), ['a']);
    assert.deepEqual((await store.list({lesson: 'other', place: '1/2'})), []);
});

test('without IndexedDB every call rejects', async () => {
    const store = createAnimationStore(undefined);
    await assert.rejects(store.list({lesson: 'x', place: '0/0'}));
    await assert.rejects(store.save(rec('a', '0/0', 1)));
});

test('a pin is found again by its id; an animation names the same pin wherever it is drawn', async () => {
    const {factory} = fakeFactory();
    const store = createAnimationStore(factory);
    const a = rec('x', '1/2', 10);
    const id = pinIdOf(a.animation);
    assert.equal(id, pinIdOf(structuredClone(a.animation)));
    assert.notEqual(id, pinIdOf({...a.animation, title: 'other'}));
    assert.equal(await store.get(id), null);
    await store.save({...a, id});
    assert.equal((await store.get(id))?.title, 'x');
    await store.delete(id);
    assert.equal(await store.get(id), null);
});

test('everything pinned in a lesson lists together, newest first, other lessons left out', async () => {
    const {factory} = fakeFactory();
    const store = createAnimationStore(factory);
    await store.save(rec('a', '0/-1', 1));
    await store.save(rec('b', '3/2', 3));
    await store.save({...rec('c', '1/0', 2), lesson: 'other', where: whereOf({lesson: 'other', place: '1/0'})});
    assert.deepEqual((await store.listLesson('algos')).map(r => r.id), ['b', 'a']);
});

test('suggestions are kept by their key and read back; none kept is null', async () => {
    const {factory} = fakeFactory();
    const store = createAnimationStore(factory);
    assert.equal(await store.suggestions('algos|1/2|a.py'), null);
    const rec = {key: 'algos|1/2|a.py', suggestions: [{label: 'Push and pop', prompt: 'Animate ...'}], savedAt: 5};
    await store.saveSuggestions(rec);
    assert.deepEqual(await store.suggestions('algos|1/2|a.py'), rec);
});

test('a pin made before animations had ids is read with one, the same each time; its key does not depend on it', async () => {
    const {factory, rows} = fakeFactory(), store = createAnimationStore(factory), old = rec('anim-1', '1/2', 1);
    rows.set(old.id, old as unknown as Record<string, unknown>);
    const first = await store.get('anim-1'), [listed] = await store.list({lesson: 'algos', place: '1/2'}), [any] = await store.all();
    assert.match(first!.animation.id!, /^animation-[0-9a-f]{32}$/);
    assert.equal(listed!.animation.id, first!.animation.id);
    assert.equal(any!.animation.id, first!.animation.id);
    assert.equal(pinIdOf(first!.animation), pinIdOf(old.animation));
    await store.save(first!);
    assert.deepEqual(await store.get('anim-1'), first);
});
