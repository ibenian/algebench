// ============================================================
// participant-store.ts — the learner's own participants (invite-ui.ts), persisted in IndexedDB.
//
// One record per custom participant: its name, emoji, attitude and how it sounds. They are offered beside the
// ready-made roles whenever the app is opened; being kept here does not put one in the session, it still has to be
// invited. Per browser: a private window or cleared site data starts empty. A browser that refuses IndexedDB keeps
// them until the page closes.
// ============================================================
import type { RoleConfig } from '/participants.js';

const DB_NAME = 'algebench-participants';
const DB_VERSION = 1;
const STORE = 'custom';

/** A custom participant as the learner defined it. */
export interface SavedParticipant extends RoleConfig { id: string; name: string; emoji: string; createdAt: number }

export interface ParticipantStore {
    /** All of them, oldest first. */
    list(): Promise<SavedParticipant[]>;
    /** Add one, or replace the one with its id. */
    put(p: SavedParticipant): Promise<void>;
    delete(id: string): Promise<void>;
}

export const newSavedId = (): string => `own-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const promised = <R>(req: IDBRequest<R>): Promise<R> => new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
});

const done = (tx: IDBTransaction): Promise<void> => new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('transaction aborted'));
});

function openDb(factory: IDBFactory): Promise<IDBDatabase> {
    const req = factory.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, {keyPath: 'id'});
    };
    return promised(req);
}

const readable = (p: SavedParticipant | null | undefined): p is SavedParticipant =>
    !!p && typeof p.id === 'string' && typeof p.name === 'string' && !!p.name.trim();

export function createParticipantStore(factory: IDBFactory | undefined = globalThis.indexedDB): ParticipantStore {
    // What could not be written to the browser's storage: kept for as long as the page is open.
    const unsaved = new Map<string, SavedParticipant>();
    let db: Promise<IDBDatabase> | null = null;
    const conn = (): Promise<IDBDatabase> => {
        if (!factory) return Promise.reject(new Error('IndexedDB is not available'));
        db ??= openDb(factory).then(d => {
            // Another tab upgrading the schema asks open connections to close; reopen on the next call.
            d.onversionchange = () => { d.close();db = null; };
            d.onclose = () => { db = null; };
            return d;
        }, e => { db = null;throw e; });
        return db;
    };
    return {
        async list() {
            let rows: SavedParticipant[] = [];
            try {
                const all = (await conn()).transaction(STORE, 'readonly').objectStore(STORE).getAll() as IDBRequest<SavedParticipant[]>;
                rows = (await promised(all)).filter(readable);
            } catch { /* only what this page holds */ }
            return [...rows.filter(r => !unsaved.has(r.id)), ...unsaved.values()].sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
        },
        async put(p) {
            try {
                const tx = (await conn()).transaction(STORE, 'readwrite');
                tx.objectStore(STORE).put(p);
                await done(tx);
                unsaved.delete(p.id);
            } catch (e) {
                console.warn('Custom participant kept for this page only:', e);
                unsaved.set(p.id, p);
            }
        },
        async delete(id) {
            unsaved.delete(id);
            if (!factory) return;
            const tx = (await conn()).transaction(STORE, 'readwrite');
            tx.objectStore(STORE).delete(id);
            await done(tx);
        },
    };
}
