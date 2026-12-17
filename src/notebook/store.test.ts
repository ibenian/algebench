// createNotebookStore against a small in-memory IndexedDB: notebooks saved and listed newest first, reopened with
// their cells and working cell, deleted; progress records read by concept and replaced on a rebuild.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createNotebookStore } from '/notebook/store.js';
import { appendCell, newNotebook } from '/notebook/model.js';
import { emptyProgress } from '/notebook/progress.js';

function fakeFactory() {
    const stores = new Map<string, Map<string, Record<string, unknown>>>([['notebooks', new Map()], ['progress', new Map()]]);
    const keyOf = (name: string, v: Record<string, unknown>) => String(name === 'progress' ? v.concept : v.id);
    const req = <T>(result: T) => { const r: Record<string, unknown> = {result};setImmediate(() => (r.onsuccess as () => void)?.());return r; };
    const tx = (name: string) => {
        const t: Record<string, unknown> = {};
        setImmediate(() => (t.oncomplete as () => void)?.());
        const rows = stores.get(name)!;
        t.objectStore = () => ({
            put: (v: Record<string, unknown>) => { rows.set(keyOf(name, v), structuredClone(v)); },
            delete: (id: string) => { rows.delete(id); },
            clear: () => { rows.clear(); },
            get: (id: string) => req(rows.has(id) ? structuredClone(rows.get(id)) : undefined),
            getAll: () => req([...rows.values()].map(v => structuredClone(v))),
        });
        return t;
    };
    const db = {objectStoreNames: {contains: () => false}, createObjectStore: () => ({createIndex() {}}), transaction: tx, close() {}};
    const factory = {open() { const r = req(db);setImmediate(() => (r.onupgradeneeded as () => void)?.());return r; }};
    return {factory: factory as unknown as IDBFactory, stores};
}

test('notebooks are saved, listed newest first, reopened with cells and working cell, and deleted', async () => {
    const {factory, stores} = fakeFactory();
    const store = createNotebookStore(factory);
    const a = appendCell(newNotebook('Graphs', 1), {type: 'student', text: 'BFS or DFS?'}, {now: 5}).notebook;
    const b = newNotebook('Patterns', 3);
    await store.save(a);await store.save(b);
    stores.get('notebooks')!.set('junk', {id: 'junk'});
    assert.deepEqual((await store.list()).map(n => n.name), ['Graphs', 'Patterns']);
    const back = await store.get(a.id);
    assert.equal(back!.cells[0]!.type, 'student');
    assert.equal(back!.workingCellId, a.cells[0]!.id);
    await store.delete(a.id);
    assert.equal(await store.get(a.id), null);
});

test('progress records are read by concept and replaced on a rebuild', async () => {
    const {factory} = fakeFactory();
    const store = createNotebookStore(factory);
    await store.saveProgress([emptyProgress('a'), emptyProgress('b')]);
    assert.deepEqual([...(await store.progress(['b', 'z'])).keys()], ['b']);
    await store.saveProgress([emptyProgress('c')], {replace: true});
    assert.deepEqual([...(await store.progress()).keys()], ['c']);
});

test('without IndexedDB every call rejects', async () => {
    const store = createNotebookStore(undefined);
    await assert.rejects(store.list());
});

test('a notebook kept before its visuals had ids is read with them, and keeps them once saved', async () => {
    const {factory, stores} = fakeFactory(), store = createNotebookStore(factory);
    const old = appendCell(newNotebook('Old', 1), {type: 'diagram', diagram: {title: 'd', items: []}}, {now: 2}).notebook;
    stores.get('notebooks')!.set(old.id, structuredClone(old) as unknown as Record<string, unknown>);
    const read = await store.get(old.id), cell = read!.cells[0]!;
    assert.ok(cell.type === 'diagram' && /^illustration-[0-9a-f]{32}$/.test(String(cell.diagram.id)));
    assert.deepEqual((await store.list())[0], read);
    await store.save(read!);
    assert.deepEqual(await store.get(old.id), read);
});
