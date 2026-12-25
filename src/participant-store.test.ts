// createParticipantStore against a small in-memory IndexedDB: custom participants outlive the page, are replaced by
// id and removed, and without IndexedDB they last as long as the page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createParticipantStore, newSavedId, type SavedParticipant } from './participant-store.ts';

function fakeFactory() {
    const rows = new Map<string, unknown>();
    const req = <T>(result: T) => { const r: Record<string, unknown> = {result};setImmediate(() => (r.onsuccess as () => void)?.());return r; };
    const tx = () => {
        const t: Record<string, unknown> = {};
        setImmediate(() => (t.oncomplete as () => void)?.());
        t.objectStore = () => ({
            put: (v: {id: string}) => { rows.set(v.id, structuredClone(v)); },
            getAll: () => req([...rows.values()].map(v => structuredClone(v))),
            delete: (k: string) => { rows.delete(k); },
        });
        return t;
    };
    const db = {objectStoreNames: {contains: () => false}, createObjectStore: () => ({}), transaction: tx, close() {}};
    const factory = {open() { const r = req(db);setImmediate(() => (r.onupgradeneeded as () => void)?.());return r; }};
    return {factory: factory as unknown as IDBFactory, rows};
}

const own = (id: string, name: string, createdAt: number): SavedParticipant =>
    ({id, name, emoji: '👵', character: 'curious', voice: 'Puck', mode: 'read', style: 'Plain words.', createdAt});

test('custom participants are there when the app is opened again, oldest first', async () => {
    const {factory, rows} = fakeFactory();
    const store = createParticipantStore(factory);
    await store.put(own('b', 'Physicist', 2));
    await store.put(own('a', 'Grandma', 1));
    await store.put({...own('b', 'Grumpy Physicist', 2), voice: 'Orus'});
    rows.set('broken', {id: 'broken'});
    // Another page load: a new store over the same database.
    const again = createParticipantStore(factory);
    assert.deepEqual((await again.list()).map(p => [p.name, p.voice]), [['Grandma', 'Puck'], ['Grumpy Physicist', 'Orus']]);
    await again.delete('a');
    assert.deepEqual((await store.list()).map(p => p.id), ['b']);
});

test('without IndexedDB they last as long as the page', async t => {
    t.mock.method(console, 'warn', () => {});
    // null, not undefined: undefined takes the browser's own.
    const store = createParticipantStore(null as unknown as undefined);
    await store.put(own('a', 'Grandma', 1));
    assert.deepEqual((await store.list()).map(p => p.name), ['Grandma']);
    await store.delete('a');
    assert.deepEqual(await store.list(), []);
    assert.notEqual(newSavedId(), newSavedId());
});
