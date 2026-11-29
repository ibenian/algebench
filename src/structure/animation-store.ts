/**
 * Pinned animations, kept in IndexedDB: an animation the learner pinned stays on screen and is saved for where it was
 * shown (the lesson, the scene and step), so Visual Cue and the Code panel's Structure tab can list it there again and
 * bring it back. A record keeps the animation as it was planned from (its scene and steps), never the frames: it is
 * planned again when it is brought back.
 *
 * Per browser, as the other stores are: a private window or cleared site data starts empty, and a browser that
 * refuses IndexedDB makes every call reject (pinning then only keeps it on screen).
 */
import type { Animation } from './animation.js';

const DB_NAME = 'algebench-animations';
const DB_VERSION = 1;
const STORE = 'pinned';

/** Where an animation was shown: the lesson (lesson-id.ts) and `scene/step`. */
export interface AnimationPlace { lesson: string; place: string }

export interface PinnedAnimation extends AnimationPlace {
    id: string;
    /** `lesson|place`, the index the list is read by. */
    where: string;
    title: string;
    animation: Animation;
    savedAt: number;
}

export interface AnimationStore {
    /** What was pinned at `at`, newest first. */
    list(at: AnimationPlace): Promise<PinnedAnimation[]>;
    save(rec: PinnedAnimation): Promise<void>;
    delete(id: string): Promise<void>;
}

export const whereOf = (at: AnimationPlace): string => `${at.lesson}|${at.place}`;

function promised<T>(req: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result);req.onerror = () => reject(req.error); });
}
function done(tx: IDBTransaction): Promise<void> {
    return new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve();tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error ?? new Error('transaction aborted'));
    });
}

const usable = (r: unknown): r is PinnedAnimation => {
    const o = r as PinnedAnimation | null;
    return !!o && typeof o.id === 'string' && typeof o.where === 'string' && !!o.animation && Array.isArray(o.animation.steps);
};

export function createAnimationStore(factory: IDBFactory | undefined = globalThis.indexedDB): AnimationStore {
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
            // Another tab upgrading asks open connections to close: forget it and reopen on the next call.
            d.onversionchange = () => { d.close();db = null; };d.onclose = () => { db = null; };
            return d;
        }, e => { db = null;throw e; });
        return db;
    };
    return {
        async list(at) {
            const tx = (await conn()).transaction(STORE, 'readonly');
            const all = await promised(tx.objectStore(STORE).index('where').getAll(whereOf(at)) as IDBRequest<unknown[]>);
            return all.filter(usable).sort((a, b) => b.savedAt - a.savedAt);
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
export const animationStore = createAnimationStore();

/** Dispatched on window when a pin is saved or removed, so the lists show it. */
export const PINNED_EVENT = 'algebench:pinnedanimations';
