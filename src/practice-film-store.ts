/**
 * Game Film's recordings (practice-film.ts), kept in IndexedDB in this browser only. The latest few of each block:
 * an older one goes when a new one is saved. A browser that refuses IndexedDB keeps them for the session.
 */
import type { Film } from '/practice-film.js';

const DB_NAME = 'algebench-film', STORE = 'films';
/** How many films each block keeps. */
export const FILMS_KEPT = 5;

export interface FilmStore {
    /** A block's films, the latest first. */
    list(block: string): Promise<Film[]>;
    put(film: Film): Promise<void>;
    remove(id: string): Promise<void>;
}

/** The films to let go: all but the latest FILMS_KEPT. */
export const outdated = (films: readonly Film[]): Film[] => [...films].sort((a, b) => b.startedAt - a.startedAt).slice(FILMS_KEPT);

const promised = <R>(req: IDBRequest<R>): Promise<R> => new Promise((res, rej) => { req.onsuccess = () => res(req.result);req.onerror = () => rej(req.error); });
const done = (tx: IDBTransaction): Promise<void> => new Promise((res, rej) => { tx.oncomplete = () => res();tx.onerror = tx.onabort = () => rej(tx.error); });

export function createFilmStore(factory: IDBFactory | undefined = globalThis.indexedDB): FilmStore {
    const memory = new Map<string, Film>();
    let db: Promise<IDBDatabase> | null = null;
    const conn = (): Promise<IDBDatabase> => {
        if (!factory) return Promise.reject(new Error('no IndexedDB'));
        if (db) return db;
        const req = factory.open(DB_NAME, 1);
        req.onupgradeneeded = () => { req.result.createObjectStore(STORE, {keyPath: 'id'}).createIndex('block', 'block'); };
        return db = promised(req).then(d => { d.onversionchange = () => { d.close();db = null; };d.onclose = () => { db = null; };return d; }, e => { db = null;throw e; });
    };
    const latest = (films: Film[]) => films.sort((a, b) => b.startedAt - a.startedAt);
    return {
        async list(block) {
            const here = [...memory.values()].filter(f => f.block === block);
            try {
                const kept = await promised((await conn()).transaction(STORE, 'readonly').objectStore(STORE).index('block').getAll(block) as IDBRequest<Film[]>);
                return latest([...here, ...kept.filter(f => !memory.has(f.id))]);
            } catch { return latest(here); }
        },
        async put(film) {
            try {
                const tx = (await conn()).transaction(STORE, 'readwrite'), store = tx.objectStore(STORE);
                store.put(film);
                for (const old of outdated(await promised(store.index('block').getAll(film.block) as IDBRequest<Film[]>))) store.delete(old.id);
                await done(tx);memory.delete(film.id);
            } catch { memory.set(film.id, film); }
        },
        async remove(id) {
            memory.delete(id);
            try { const tx = (await conn()).transaction(STORE, 'readwrite');tx.objectStore(STORE).delete(id);await done(tx); } catch { /* it was only in memory */ }
        },
    };
}
