/**
 * Pinned animations, kept in IndexedDB: an animation the learner pinned stays on screen and is saved for where it was
 * shown (the lesson, the scene and step), so Visual Cue and the Code panel's Structure tab can list it there again and
 * bring it back. A record keeps the animation as it was planned from (its scene and steps), never the frames: it is
 * planned again when it is brought back.
 *
 * The same database keeps the Animation tab's suggestions (animation-suggestions.ts): the animations worth making of a
 * file at a step, asked for once and read back on every later visit.
 *
 * Per browser, as the other stores are: a private window or cleared site data starts empty, and a browser that
 * refuses IndexedDB makes every call reject (pinning then only keeps it on screen).
 */
import type { Animation } from './animation.js';
import { stampPin, withoutIdentity, type VisualContent } from '/visual-identity.js';

const DB_NAME = 'algebench-animations';
const DB_VERSION = 2;
const STORE = 'pinned';
const SUGGESTIONS = 'suggestions';

/** One suggested animation: its label in the menu, and the request it stands for (sent unseen, as if typed). */
export interface AnimationSuggestion { label: string; prompt: string }

/** The suggestions for one file at one step: `key` is `lesson|scene/step|path`. */
export interface SuggestionsRecord { key: string; suggestions: AnimationSuggestion[]; savedAt: number }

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
    /** Everything pinned anywhere in `lesson`, newest first. */
    listLesson(lesson: string): Promise<PinnedAnimation[]>;
    /** Every pin, in every lesson. */
    all(): Promise<PinnedAnimation[]>;
    /** The pin with this id, if it is kept. */
    get(id: string): Promise<PinnedAnimation | null>;
    save(rec: PinnedAnimation): Promise<void>;
    delete(id: string): Promise<void>;
    /** The suggestions kept for `key`, if any. */
    suggestions(key: string): Promise<SuggestionsRecord | null>;
    saveSuggestions(rec: SuggestionsRecord): Promise<void>;
}

export const whereOf = (at: AnimationPlace): string => `${at.lesson}|${at.place}`;

/** A pin's key from the animation itself (FNV-1a over its JSON, without its own id): the same animation, pinned again from wherever it is
 *  drawn (a notebook cell drawn anew), is the same pin, found again and never kept twice. */
export function pinIdOf(animation: unknown): string {
    let h = 0x811c9dc5;
    for (const ch of JSON.stringify(withoutIdentity(animation) ?? null)) { h ^= ch.charCodeAt(0);h = Math.imul(h, 0x01000193) >>> 0; }
    return `anim-c${h.toString(36)}`;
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

const usable = (r: unknown): r is PinnedAnimation => {
    const o = r as PinnedAnimation | null;
    return !!o && typeof o.id === 'string' && typeof o.where === 'string' && !!o.animation && Array.isArray(o.animation.steps);
};

/** A record as read: what was pinned before animations had ids gets its own now. */
const named = (r: PinnedAnimation): PinnedAnimation => { stampPin('animation', r, r.animation as unknown as VisualContent);return r; };

export function createAnimationStore(factory: IDBFactory | undefined = globalThis.indexedDB): AnimationStore {
    let db: Promise<IDBDatabase> | null = null;
    const conn = (): Promise<IDBDatabase> => {
        if (!factory) return Promise.reject(new Error('IndexedDB is not available in this browser'));
        db ??= (() => {
            const req = factory.open(DB_NAME, DB_VERSION);
            req.onupgradeneeded = () => {
                const d = req.result;
                if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE, {keyPath: 'id'}).createIndex('where', 'where');
                if (!d.objectStoreNames.contains(SUGGESTIONS)) d.createObjectStore(SUGGESTIONS, {keyPath: 'key'});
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
            return all.filter(usable).map(named).sort((a, b) => b.savedAt - a.savedAt);
        },
        async all() {
            const tx = (await conn()).transaction(STORE, 'readonly');
            return (await promised(tx.objectStore(STORE).getAll() as IDBRequest<unknown[]>)).filter(usable).map(named);
        },
        async listLesson(lesson) {
            const tx = (await conn()).transaction(STORE, 'readonly');
            const all = await promised(tx.objectStore(STORE).getAll() as IDBRequest<unknown[]>);
            return all.filter(usable).filter(r => r.lesson === lesson).map(named).sort((a, b) => b.savedAt - a.savedAt);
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
        async suggestions(key) {
            const tx = (await conn()).transaction(SUGGESTIONS, 'readonly');
            const r = await promised(tx.objectStore(SUGGESTIONS).get(key) as IDBRequest<SuggestionsRecord | undefined>);
            return r && r.key === key && Array.isArray(r.suggestions) && r.suggestions.length ? r : null;
        },
        async saveSuggestions(rec) {
            const tx = (await conn()).transaction(SUGGESTIONS, 'readwrite');
            tx.objectStore(SUGGESTIONS).put(rec);
            await done(tx);
        },
    };
}

/** The one store the app uses. */
export const animationStore = createAnimationStore();

/** Dispatched on window when a pin is saved or removed, so the lists show it. */
export const PINNED_EVENT = 'algebench:pinnedanimations';
