/**
 * The Notebook's persistence, in IndexedDB (docs/notebook.md §4): the notebooks (cells inline, the working cell with
 * them) and the Concept Progress Index, in one database, two stores. Per browser, as the other stores are
 * (animation-store.ts, plan-store.ts): a private window or cleared site data starts empty, and a browser that refuses
 * IndexedDB makes every call reject.
 */
import type { Notebook } from './model.js';
import type { ConceptProgress } from './progress.js';
import { stampNotebook } from '/visual-identity.js';

const DB_NAME = 'algebench-notebook';
const DB_VERSION = 1;
const NOTEBOOKS = 'notebooks';
const PROGRESS = 'progress';

export interface NotebookStore {
    /** Every notebook, most recently changed first. */
    list(): Promise<Notebook[]>;
    get(id: string): Promise<Notebook | null>;
    save(nb: Notebook): Promise<void>;
    delete(id: string): Promise<void>;
    /** The progress records of `concepts` (all when omitted). */
    progress(concepts?: string[]): Promise<Map<string, ConceptProgress>>;
    /** Write progress records in one transaction (`replace`: the index is exactly these, as after a rebuild). */
    saveProgress(records: ConceptProgress[], opts?: {replace?: boolean}): Promise<void>;
}

const savedListeners = new Set<() => void>();
const tellSaved = () => { for (const f of [...savedListeners]) f(); };
/** The app's other tabs share the records: told when one of them writes, so a graph open there follows too. */
const otherTabs = typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('algebench-progress') : null;
otherTabs?.addEventListener('message', tellSaved);
/** Calls `fn` each time progress records were written, in this tab or another, until the returned function is called. */
export function onProgressSaved(fn: () => void): () => void {
    savedListeners.add(fn);
    return () => { savedListeners.delete(fn); };
}

function promised<T>(req: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result);req.onerror = () => reject(req.error); });
}
function done(tx: IDBTransaction): Promise<void> {
    return new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve();tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error ?? new Error('transaction aborted'));
    });
}

const usableNotebook = (r: unknown): r is Notebook => {
    const o = r as Notebook | null;
    return !!o && typeof o.id === 'string' && typeof o.name === 'string' && Array.isArray(o.cells);
};
/** A notebook as read: its illustrations and animations kept before they had ids get their own now. */
const named = (nb: Notebook): Notebook => { stampNotebook(nb);return nb; };
const usableProgress = (r: unknown): r is ConceptProgress => {
    const o = r as ConceptProgress | null;
    return !!o && typeof o.concept === 'string' && Array.isArray(o.applied);
};

export function createNotebookStore(factory: IDBFactory | undefined = globalThis.indexedDB): NotebookStore {
    let db: Promise<IDBDatabase> | null = null;
    const conn = (): Promise<IDBDatabase> => {
        if (!factory) return Promise.reject(new Error('IndexedDB is not available in this browser'));
        db ??= (() => {
            const req = factory.open(DB_NAME, DB_VERSION);
            req.onupgradeneeded = () => {
                const d = req.result;
                if (!d.objectStoreNames.contains(NOTEBOOKS)) d.createObjectStore(NOTEBOOKS, {keyPath: 'id'}).createIndex('updatedAt', 'updatedAt');
                if (!d.objectStoreNames.contains(PROGRESS)) d.createObjectStore(PROGRESS, {keyPath: 'concept'});
            };
            return promised(req).then(d => {
                d.onversionchange = () => { d.close();db = null; };
                d.onclose = () => { db = null; };
                return d;
            }, e => { db = null;throw e; });
        })();
        return db;
    };
    const read = async <T>(store: string, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
        const tx = (await conn()).transaction(store, 'readonly');
        return promised(f(tx.objectStore(store)));
    };
    const write = async (store: string, f: (s: IDBObjectStore) => void): Promise<void> => {
        const tx = (await conn()).transaction(store, 'readwrite');
        f(tx.objectStore(store));
        return done(tx);
    };
    return {
        async list() {
            const all = await read(NOTEBOOKS, s => s.getAll() as IDBRequest<unknown[]>);
            return all.filter(usableNotebook).map(named).sort((a, b) => b.updatedAt - a.updatedAt);
        },
        async get(id) {
            const r = await read(NOTEBOOKS, s => s.get(id) as IDBRequest<unknown>);
            return usableNotebook(r) ? named(r) : null;
        },
        save: nb => write(NOTEBOOKS, s => { s.put(nb); }),
        delete: id => write(NOTEBOOKS, s => { s.delete(id); }),
        async progress(concepts) {
            const all = (await read(PROGRESS, s => s.getAll() as IDBRequest<unknown[]>)).filter(usableProgress);
            const want = concepts ? new Set(concepts) : null;
            return new Map(all.filter(p => !want || want.has(p.concept)).map(p => [p.concept, p]));
        },
        async saveProgress(records, opts = {}) {
            await write(PROGRESS, s => {
                if (opts.replace) s.clear();
                for (const r of records) s.put(r);
            });
            tellSaved();
            otherTabs?.postMessage('saved');
        },
    };
}

export const notebookStore = createNotebookStore();
