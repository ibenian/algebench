/**
 * Pinned illustrations, kept in IndexedDB: an illustration (a generated structure diagram, diagram-card.ts) the
 * learner pins is saved for the lesson's code file it illustrates, so the Illustration tab can list it there again and
 * bring it back. Taking one off the tab (×) keeps it; only Delete removes it.
 *
 * Per browser, as the other stores are: a private window or cleared site data starts empty, and a browser that
 * refuses IndexedDB makes every call reject (pinning then does nothing).
 */
import { stampPin, withoutIdentity } from '/visual-identity.js';

const DB_NAME = 'algebench-illustrations';
const DB_VERSION = 1;
const STORE = 'pinned';

/** Where an illustration belongs: the lesson (lesson-id.ts) and the code file's path. */
export interface IllustrationPlace { lesson: string; path: string }

export interface PinnedIllustration extends IllustrationPlace {
    id: string;
    /** `lesson|path`, the index the list is read by. */
    where: string;
    title: string;
    diagram: Record<string, unknown>;
    savedAt: number;
}

export interface IllustrationStore {
    /** What was pinned for `at`, newest first. */
    list(at: IllustrationPlace): Promise<PinnedIllustration[]>;
    /** Every pin, in every lesson. */
    all(): Promise<PinnedIllustration[]>;
    get(id: string): Promise<PinnedIllustration | null>;
    save(rec: PinnedIllustration): Promise<void>;
    delete(id: string): Promise<void>;
}

export const illustrationWhere = (at: IllustrationPlace): string => `${at.lesson}|${at.path}`;

/** A pin's key from what the diagram draws (FNV-1a over its JSON, without its own id): pinned again, it is the same
 *  pin. The key names the record; the diagram's `id` names the illustration wherever it is kept. */
export function illustrationIdOf(diagram: unknown): string {
    let h = 0x811c9dc5;
    for (const ch of JSON.stringify(withoutIdentity(diagram) ?? null)) { h ^= ch.charCodeAt(0);h = Math.imul(h, 0x01000193) >>> 0; }
    return `ill-${h.toString(36)}`;
}

/** Pins changed (saved or deleted): lists refresh. */
export const PINNED_ILLUSTRATIONS_EVENT = 'algebench:pinnedillustrations';

function promised<T>(req: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result);req.onerror = () => reject(req.error); });
}
function done(tx: IDBTransaction): Promise<void> {
    return new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve();tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error ?? new Error('transaction aborted'));
    });
}

const usable = (r: unknown): r is PinnedIllustration => {
    const o = r as PinnedIllustration | null;
    return !!o && typeof o.id === 'string' && typeof o.where === 'string' && !!o.diagram && typeof o.diagram === 'object';
};

/** A record as read: what was pinned before illustrations had ids gets its own now. */
const named = (r: PinnedIllustration): PinnedIllustration => { stampPin('illustration', r, r.diagram);return r; };

export function createIllustrationStore(factory: IDBFactory | undefined = globalThis.indexedDB): IllustrationStore {
    let db: Promise<IDBDatabase> | null = null;
    const conn = (): Promise<IDBDatabase> => {
        if (!factory) return Promise.reject(new Error('IndexedDB is not available in this browser'));
        db ??= (() => {
            const req = factory.open(DB_NAME, DB_VERSION);
            req.onupgradeneeded = () => {
                const d = req.result;
                if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE, {keyPath: 'id'}).createIndex('where', 'where');
            };
            return promised(req);
        })().then(d => {
            d.onversionchange = () => { d.close();db = null; };d.onclose = () => { db = null; };
            return d;
        }, e => { db = null;throw e; });
        return db;
    };
    return {
        async list(at) {
            const tx = (await conn()).transaction(STORE, 'readonly');
            const all = await promised(tx.objectStore(STORE).index('where').getAll(illustrationWhere(at)) as IDBRequest<unknown[]>);
            return all.filter(usable).map(named).sort((a, b) => b.savedAt - a.savedAt);
        },
        async all() {
            const tx = (await conn()).transaction(STORE, 'readonly');
            return (await promised(tx.objectStore(STORE).getAll() as IDBRequest<unknown[]>)).filter(usable).map(named);
        },
        async get(id) {
            const tx = (await conn()).transaction(STORE, 'readonly');
            const r = await promised(tx.objectStore(STORE).get(id) as IDBRequest<unknown>);
            return usable(r) ? named(r) : null;
        },
        async save(rec) {
            const tx = (await conn()).transaction(STORE, 'readwrite');
            tx.objectStore(STORE).put(rec);
            await done(tx);
        },
        async delete(id) {
            const tx = (await conn()).transaction(STORE, 'readwrite');
            tx.objectStore(STORE).delete(id);
            await done(tx);
        },
    };
}

/** The one store the app uses. */
export const illustrationStore = createIllustrationStore();
