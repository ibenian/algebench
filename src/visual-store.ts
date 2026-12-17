/**
 * The illustrations and animations made during a learning plan's activities, kept in IndexedDB by their id so they can
 * be opened again after a reload. The plan holds only the ids (plan-core.ts, `visuals`); what an id stands for is here,
 * and resolveVisual() (visual-resolver.ts) reads it as one more place a visual can be.
 *
 * This is not a pin and not a notebook entry: nothing lists these as kept by the learner, who can still pin one or add
 * it to the notebook. They go when the plan or the step they were made for is deleted, never on Restart.
 *
 * Per browser, as the other stores are. A browser that refuses IndexedDB makes every call reject.
 */
import type { VisualContent, VisualKind } from '/visual-identity.js';

const DB_NAME = 'algebench-visuals';
const DB_VERSION = 1;
const STORE = 'visuals';

export interface StoredVisual { id: string; kind: VisualKind; content: VisualContent; savedAt: number }

export interface VisualStore {
    get(id: string): Promise<StoredVisual | null>;
    save(visual: StoredVisual): Promise<void>;
    delete(ids: string[]): Promise<void>;
}

function promised<T>(req: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
}
function done(tx: IDBTransaction): Promise<void> {
    return new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error ?? new Error('transaction aborted'));
    });
}

const usable = (r: unknown): r is StoredVisual => {
    const o = r as StoredVisual | null;
    return !!o && typeof o.id === 'string' && (o.kind === 'illustration' || o.kind === 'animation') && !!o.content && o.content.id === o.id;
};

export function createVisualStore(factory: IDBFactory | undefined = globalThis.indexedDB): VisualStore {
    let db: Promise<IDBDatabase> | null = null;
    const conn = (): Promise<IDBDatabase> => {
        if (!factory) return Promise.reject(new Error('IndexedDB is not available in this browser'));
        db ??= (() => {
            const req = factory.open(DB_NAME, DB_VERSION);
            req.onupgradeneeded = () => {
                if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'id' });
            };
            return promised(req);
        })().then((d) => {
            d.onversionchange = () => { d.close(); db = null; }; d.onclose = () => { db = null; };
            return d;
        }, (e) => { db = null; throw e; });
        return db;
    };
    return {
        async get(id) {
            const tx = (await conn()).transaction(STORE, 'readonly');
            const r = await promised(tx.objectStore(STORE).get(id) as IDBRequest<unknown>);
            return usable(r) ? r : null;
        },
        async save(visual) {
            const tx = (await conn()).transaction(STORE, 'readwrite');
            tx.objectStore(STORE).put(visual);
            await done(tx);
        },
        async delete(ids) {
            if (!ids.length) return;
            const tx = (await conn()).transaction(STORE, 'readwrite');
            for (const id of ids) tx.objectStore(STORE).delete(id);
            await done(tx);
        },
    };
}

/** The one store the app uses. */
export const visualStore = createVisualStore();
