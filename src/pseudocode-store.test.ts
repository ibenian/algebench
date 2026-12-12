// createPseudocodeStore against a small in-memory IndexedDB: one record per source file (pinning again overwrites it),
// unreadable records skipped, deleted ones gone, and no IndexedDB at all rejecting rather than throwing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPseudocodeStore, pseudocodeWhere, sourceKeyOf, type PinnedPseudocode } from './pseudocode-store.ts';

function fakeFactory() {
    const rows = new Map<string, Record<string, unknown>>();
    const req = <T>(result: T) => { const r: Record<string, unknown> = {result};setImmediate(() => (r.onsuccess as () => void)?.());return r; };
    const tx = () => {
        const t: Record<string, unknown> = {};
        setImmediate(() => (t.oncomplete as () => void)?.());
        t.objectStore = () => ({
            put: (v: Record<string, unknown>) => { rows.set(String(v.where), structuredClone(v)); },
            get: (k: string) => req(rows.has(k) ? structuredClone(rows.get(k)) : undefined),
            delete: (k: string) => { rows.delete(k); },
        });
        return t;
    };
    const db = {objectStoreNames: {contains: () => false}, createObjectStore: () => ({}), transaction: tx, close() {}};
    const factory = {open() { const r = req(db);setImmediate(() => (r.onupgradeneeded as () => void)?.());return r; }};
    return {factory: factory as unknown as IDBFactory, rows};
}

const at = {lesson: 'interview', path: 'x/bucket.py'};
const rec = (pseudocode: string, savedAt: number): PinnedPseudocode => ({
    ...at, where: pseudocodeWhere(at), sourceKey: sourceKeyOf('def f(): pass'), savedAt,
    content: {pseudocode, sections: [{id: 'a', title: 'A', from: 1, to: 1}], annotations: [{name: 'n', text: 'N.'}]},
});

test('one record per source file: saving again overwrites, delete removes it', async () => {
    const {factory, rows} = fakeFactory();
    const store = createPseudocodeStore(factory);
    assert.equal(await store.get(at), null);
    await store.save(rec('first', 1));
    await store.save(rec('second', 2));
    assert.equal(rows.size, 1);
    assert.deepEqual(await store.get(at), rec('second', 2));
    assert.equal(await store.get({...at, path: 'x/other.py'}), null);
    await store.delete(at);
    assert.equal(await store.get(at), null);
});

test('an unreadable record reads as none', async () => {
    const {factory, rows} = fakeFactory();
    rows.set(pseudocodeWhere(at), {where: pseudocodeWhere(at), content: {pseudocode: 1}});
    assert.equal(await createPseudocodeStore(factory).get(at), null);
});

test('without IndexedDB every call rejects', async () => {
    const store = createPseudocodeStore(undefined);
    await assert.rejects(store.get(at));
    await assert.rejects(store.save(rec('x', 1)));
});

test('a source key changes with the source', () => {
    assert.equal(sourceKeyOf('abc'), sourceKeyOf('abc'));
    assert.notEqual(sourceKeyOf('abc'), sourceKeyOf('abd'));
});
