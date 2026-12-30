/**
 * Which code of a lesson the learner has begun and completed in Type Along, for the function pills of the scene tree.
 *
 * Begun is read from the attempts (practice-store.ts). Completed is kept apart, in a database of its own: an attempt
 * forgets it when it starts over (Reset), and having written the code once stays true. Both are of one version of the
 * code: a block's key ends in the hash of its text, so code changed in the lesson is code to write again.
 */
import { scorePractice } from '/code-practice-core.js';
import { attemptKey, createPracticeStore } from '/practice-store.js';

const DB_NAME = 'algebench-practice-done', STORE = 'completions';

/** A short stable hash, so a saved attempt belongs to the code it was typed against. */
export function blockHash(text: string): string {
    let h = 5381;
    for (let i = 0; i < text.length; i++) h = (h * 33 ^ text.charCodeAt(i)) >>> 0;
    return h.toString(36);
}
const blockText = (lines: readonly string[], from: number, to: number): string => lines.slice(from - 1, to).join('\n').replace(/\s+$/, '');
/** The code from line `from` to `to` of a file, and the key its attempt is stored under. */
export function practiceBlock(file: {id: string; source: string}, from: number, to: number): {text: string; key: string} {
    const text = blockText(file.source.split('\n'), from, to);
    return {text, key: `${file.id}:${from}:${blockHash(text)}`};
}
/** A stored block that is of this file as it is now and holds `line`: where it starts, and its code. Else null. */
export function blockAt(key: string, file: {id: string; source: string}, line: number): {from: number; text: string} | null {
    const m = /^(.*):(\d+):([^:]+)$/.exec(key), lines = file.source.split('\n');
    if (!m || m[1] !== file.id) return null;
    const from = Number(m[2]);
    if (from > line) return null;
    for (let to = line; to <= lines.length; to++) { const text = blockText(lines, from, to);if (blockHash(text) === m[3]) return {from, text}; }
    return null;
}

/** `at`: when; absent for code completed before it was kept. `helped`: mostly the AI's writing, or copied. */
export interface Completion { key: string; lesson: string; file: string; block: string; at?: number; helped?: boolean }
/** `percent`: the score Type along's ring shows for code begun; absent while it has none (it may be another solution). */
export interface PracticeState { state: 'none' | 'begun' | 'done'; percent?: number; at?: number; helped?: boolean }
/** What an attempt keeps that is read here. `percent`: its last score, null while there is none; absent in one from before it was kept. */
interface Kept { text?: string; percent?: number | null; assisted?: number[]; paired?: Record<number, number> | number[]; counted?: boolean }

interface Entry { file: string; block: string; begun: boolean; percent?: number | null; /** To score one whose percent was not kept. */ kept?: Kept; done?: {at?: number; helped?: boolean} }

/** The score of an attempt that did not keep it, as opening it would show it. */
function scored(a: Kept, at: {from: number; text: string}): number {
    const paired = Array.isArray(a.paired) ? a.paired.map((l): [number, number] => [l, 0.5]) : Object.entries(a.paired ?? {}).map(([l, share]): [number, number] => [Number(l), share]);
    return scorePractice(at.text, at.from, a.text ?? '', new Set(), [], new Set(a.assisted), new Map(paired)).total;
}

/** What the stored blocks say of the function at `line` of a file: completed by the learner, else begun. */
export function stateAt(entries: Iterable<Entry>, file: {id: string; path: string; source: string}, line: number): PracticeState {
    let best: PracticeState = {state: 'none'};
    for (const e of entries) {
        const at = e.file === file.path && (e.begun || e.done) ? blockAt(e.block, file, line) : null;
        if (!at) continue;
        if (e.done && !e.done.helped) { if (best.state !== 'done' || (e.done.at ?? 0) > (best.at ?? 0)) best = {state: 'done', ...(e.done.at ? {at: e.done.at} : {})}; }
        else if (best.state !== 'done') {
            if (e.percent === undefined && e.kept?.text) e.percent = scored(e.kept, at);
            const percent = Math.max(e.begun ? e.percent ?? -1 : -1, best.percent ?? -1);
            best = {state: 'begun', ...(percent >= 0 ? {percent} : {}), ...(e.done?.helped || best.helped ? {helped: true} : {})};
        }
    }
    return best;
}

const promised = <R>(req: IDBRequest<R>): Promise<R> => new Promise((res, rej) => { req.onsuccess = () => res(req.result);req.onerror = () => rej(req.error); });
let db: Promise<IDBDatabase> | null = null;
function conn(): Promise<IDBDatabase> {
    if (!globalThis.indexedDB) return Promise.reject(new Error('no IndexedDB'));
    if (db) return db;
    const req = globalThis.indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE, {keyPath: 'key'}).createIndex('lesson', 'lesson'); };
    return db = promised(req).then(d => { d.onversionchange = () => { d.close();db = null; };d.onclose = () => { db = null; };return d; }, e => { db = null;throw e; });
}
async function completions(lesson: string): Promise<Completion[]> {
    try { return await promised((await conn()).transaction(STORE, 'readonly').objectStore(STORE).index('lesson').getAll(lesson) as IDBRequest<Completion[]>); }
    catch { return []; }   // kept for the session only
}

const attempts = createPracticeStore<Kept>();
/** Every lesson read this session, by block. */
const known = new Map<string, Map<string, Entry>>();
const reading = new Set<string>();
const of = (lesson: string): Map<string, Entry> => { let m = known.get(lesson);if (!m) known.set(lesson, m = new Map());return m; };
function entry(lesson: string, file: string, block: string): Entry {
    const all = of(lesson), key = attemptKey(lesson, file, block);
    let e = all.get(key);
    if (!e) all.set(key, e = {file, block, begun: false});
    return e;
}
const changed = () => window.dispatchEvent(new CustomEvent('algebench:practiceprogress'));

/** The function's state as far as it is read; the first ask of a lesson reads it, and `algebench:practiceprogress` tells when. */
export function practiceState(lesson: string, file: {id: string; path: string; source: string}, line: number): PracticeState {
    if (!reading.has(lesson)) {
        reading.add(lesson);
        void Promise.all([attempts.list(lesson), completions(lesson)]).then(([begun, done]) => {
            // What this session already noted is newer than what was read.
            const fresh = new Set(of(lesson).keys());
            for (const {file: path, block, attempt} of begun) {
                if (fresh.has(attemptKey(lesson, path, block))) continue;
                const e = entry(lesson, path, block);
                e.begun = !!attempt.text?.trim();e.percent = attempt.percent;e.kept = attempt;
                if (attempt.counted) e.done = {};   // completed before completions were kept
            }
            for (const c of done) { const e = entry(lesson, c.file, c.block);if (!fresh.has(c.key) || !e.done) e.done = {...(c.at ? {at: c.at} : {}), ...(c.helped ? {helped: true} : {})}; }
            changed();
        });
    }
    return stateAt(of(lesson).values(), file, line);
}
/** The learner's code on a block changed: whether there is some, and its score (null: none shown). */
export function noteBegun(lesson: string, file: string, block: string, begun: boolean, percent: number | null): void {
    const e = entry(lesson, file, block);
    if (e.begun === begun && e.percent === percent) return;
    e.begun = begun;e.percent = percent;changed();
}
/** The code of a block is complete. `helped` never takes back one they wrote themselves. */
export async function noteCompleted(lesson: string, file: string, block: string, helped: boolean): Promise<void> {
    const e = entry(lesson, file, block), key = attemptKey(lesson, file, block);
    try {
        const store = (await conn()).transaction(STORE, 'readwrite').objectStore(STORE), before = await promised(store.get(key) as IDBRequest<Completion | undefined>);
        if (helped && (before && !before.helped || e.done && !e.done.helped)) return;
        await promised(store.put({key, lesson, file, block, at: Date.now(), ...(helped ? {helped} : {})} satisfies Completion));
    } catch { if (helped && e.done && !e.done.helped) return; }
    e.done = {at: Date.now(), ...(helped ? {helped} : {})};changed();
}
