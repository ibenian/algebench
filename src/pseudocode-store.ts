/**
 * Generated pseudocode, kept with its lesson in IndexedDB: pseudocode the pseudocode_generation expert wrote for a lesson's
 * code file, with its sections and hover notes, saved as it is written so it is there on every later visit. One record
 * per source file (`lesson|path`): regenerating overwrites it. The record remembers the source it was written for
 * (`sourceKey`), so a changed file is not given an old one.
 *
 * Per browser, as the illustration store (structure/illustration-store.ts): a private window or cleared site data
 * starts empty, and a browser that refuses IndexedDB makes every call reject (it then lasts as long as the page).
 */
import type { CodeAnnotation } from '/types/lesson.js';
import type { CodeSection } from '/code-sections.js';

const DB_NAME = 'algebench-pseudocode';
const DB_VERSION = 1;
const STORE = 'pinned';   // its first name: only what was pinned used to be kept

/** Where generated pseudocode belongs: the lesson (lesson-id.ts) and its code file's path. */
export interface PseudocodePlace { lesson: string; path: string }

/** What was generated: the pseudocode, its sections (the code's ids on its lines) and its hover notes. */
export interface GeneratedPseudocodeContent {
    pseudocode: string;
    sections: CodeSection[];
    annotations?: CodeAnnotation[];
}

export interface KeptPseudocode extends PseudocodePlace {
    /** `lesson|path`: the key, one record per source file. */
    where: string;
    /** The source it was generated from (sourceKeyOf): restored only for that source. */
    sourceKey: string;
    content: GeneratedPseudocodeContent;
    savedAt: number;
}

export interface PseudocodeStore {
    get(at: PseudocodePlace): Promise<KeptPseudocode | null>;
    /** Saves it, overwriting what was kept for the same file. */
    save(rec: KeptPseudocode): Promise<void>;
    delete(at: PseudocodePlace): Promise<void>;
}

export const pseudocodeWhere = (at: PseudocodePlace): string => `${at.lesson}|${at.path}`;

/** A source's identity (FNV-1a over its text, and its length). */
export function sourceKeyOf(source: string): string {
    let h = 0x811c9dc5;
    for (let i = 0; i < source.length; i++) { h ^= source.charCodeAt(i);h = Math.imul(h, 0x01000193) >>> 0; }
    return `${source.length}-${h.toString(36)}`;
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

const usable = (r: unknown): r is KeptPseudocode => {
    const o = r as KeptPseudocode | null;
    return !!o && typeof o.where === 'string' && typeof o.sourceKey === 'string' && !!o.content && typeof o.content.pseudocode === 'string'
        && Array.isArray(o.content.sections);
};

export function createPseudocodeStore(factory: IDBFactory | undefined = globalThis.indexedDB): PseudocodeStore {
    let db: Promise<IDBDatabase> | null = null;
    const conn = (): Promise<IDBDatabase> => {
        if (!factory) return Promise.reject(new Error('IndexedDB is not available in this browser'));
        db ??= (() => {
            const req = factory.open(DB_NAME, DB_VERSION);
            req.onupgradeneeded = () => {
                const d = req.result;
                if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE, {keyPath: 'where'});
            };
            return promised(req);
        })().then(d => {
            d.onversionchange = () => { d.close();db = null; };d.onclose = () => { db = null; };
            return d;
        }, e => { db = null;throw e; });
        return db;
    };
    return {
        async get(at) {
            const tx = (await conn()).transaction(STORE, 'readonly');
            const r = await promised(tx.objectStore(STORE).get(pseudocodeWhere(at)) as IDBRequest<unknown>);
            return usable(r) ? r : null;
        },
        async save(rec) {
            const tx = (await conn()).transaction(STORE, 'readwrite');
            tx.objectStore(STORE).put(rec);
            await done(tx);
        },
        async delete(at) {
            const tx = (await conn()).transaction(STORE, 'readwrite');
            tx.objectStore(STORE).delete(pseudocodeWhere(at));
            await done(tx);
        },
    };
}

/** The one store the app uses. */
export const pseudocodeStore = createPseudocodeStore();
