/**
 * What names an illustration or an animation: a globally unique `id` at the top of its own JSON, beside `title`
 * (docs/visual-identity.md). Elements inside keep their addresses (`buckets.2.n1`); the two never meet, an element
 * being written `<id>#<address>`.
 *
 * An id comes from one of two places:
 * - generated content is given a random one as it is made (`identify`), whatever the model wrote there;
 * - content that was authored or stored without one is given one worked out from its address (`stampLesson`,
 *   `stampNotebook`, the pin stores), so the same content gets the same id on every load, in every browser, and in
 *   backend/visual_identity.py, this module's twin (the two share tests/fixtures/visual-ids.json).
 *
 * Once an id is written it stays, whatever happens to the content or the address. No imports: the lesson builders read
 * this file too.
 */

export type VisualKind = 'illustration' | 'animation';
/** An illustration's (structure diagram's) or an animation's JSON. */
export type VisualContent = Record<string, unknown>;

const ID = /^(illustration|animation)-[0-9a-f]{32}$/;
export const isVisualId = (v: unknown): v is string => typeof v === 'string' && ID.test(v);

export const visualIdOf = (content: unknown): string | null => {
    const id = (content as {id?: unknown} | null | undefined)?.id;
    return isVisualId(id) ? id : null;
};

/** The content alone, without what names it: for comparing two contents, and for what is sent to a model. Content
 *  without a name is returned as it is. */
export function withoutIdentity<T>(content: T): T {
    if (!content || typeof content !== 'object' || Array.isArray(content) || !('id' in content || 'copiedFrom' in content)) return content;
    const {id: _id, copiedFrom: _from, ...rest} = content as VisualContent;
    void _id;void _from;
    return rest as T;
}

/** 128 bits of `text` (cyrb128 over its UTF-16 units), as 32 hex digits. */
export function hash128(text: string): string {
    let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
    for (let i = 0; i < text.length; i++) {
        const k = text.charCodeAt(i);
        h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
        h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
        h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
        h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
    }
    h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
    h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
    h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
    h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
    h1 ^= h2 ^ h3 ^ h4;h2 ^= h1;h3 ^= h1;h4 ^= h1;
    return [h1, h2, h3, h4].map(h => (h >>> 0).toString(16).padStart(8, '0')).join('');
}

/** The id worked out from an address. */
export const derivedId = (kind: VisualKind, address: string): string => `${kind}-${hash128(address)}`;

/** A new id, for content made now. */
export function newVisualId(kind: VisualKind): string {
    const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
    return `${kind}-${[...bytes].map(b => b.toString(16).padStart(2, '0')).join('')}`;
}

// ── Generated content ──

/** What was generated since the page loaded, by id: found there until it is kept somewhere (or the page goes). */
const made = new Map<string, {kind: VisualKind; content: VisualContent}>();
const MADE_MAX = 200;

/** Generated content with its own new id (a model's own `id` is never taken), remembered for this page. */
export const identify = <T extends object>(kind: VisualKind, content: T): T & {id: string} =>
    rememberVisual(kind, {id: newVisualId(kind), ...withoutIdentity(content)} as T & {id: string});

/** Remember generated content under its id, over what was there (the request it was made from added to it). */
export function rememberVisual<T extends {id: string}>(kind: VisualKind, content: T): T {
    made.set(content.id, {kind, content: content as unknown as VisualContent});
    for (const old of made.keys()) { if (made.size <= MADE_MAX) break;made.delete(old); }
    return content;
}
export const generatedVisual = (id: string): {kind: VisualKind; content: VisualContent} | null => made.get(id) ?? null;

/** Every one remembered, oldest first. */
export const generatedVisuals = (): {id: string; kind: VisualKind; content: VisualContent}[] => [...made].map(([id, v]) => ({id, ...v}));

/** Takes a visual made on request: a learning plan's activity keeps those made while it runs (plan-visual-ui.ts). */
export type VisualKeeper = (kind: VisualKind, content: VisualContent) => void;
let keeperNow: () => VisualKeeper | null = () => null;
export const setVisualKeeper = (f: () => VisualKeeper | null): void => { keeperNow = f; };
/** Who keeps what is asked for now. Read when asking: by the time the visual is made, the learner may have moved on. */
export const visualKeeper = (): VisualKeeper | null => keeperNow();

// ── Where visuals are kept ──

/** One place that holds a visual: its address (path segments, each encoded) and the content itself, not a copy. */
export interface VisualSlot { address: string; kind: VisualKind; content: VisualContent }

const isObj = (v: unknown): v is VisualContent => !!v && typeof v === 'object' && !Array.isArray(v);
const objects = (v: unknown): [VisualContent, number][] => (Array.isArray(v) ? v : []).map((x, i) => [x, i] as [unknown, number]).filter((e): e is [VisualContent, number] => isObj(e[0]));
/** A list entry's own segment: its id when that is the first with it, else its position. */
function segments(list: unknown): {at: string; entry: VisualContent}[] {
    const used = new Set<string>();
    return objects(list).map(([entry, i]) => {
        const own = typeof entry.id === 'string' && entry.id && !used.has(entry.id) ? entry.id : '';
        if (own) used.add(own);
        return {at: own ? encodeURIComponent(own) : String(i), entry};
    });
}

/** Every illustration in a lesson: `scenes/<scene>/steps/<step>/structure`, `…/illustrations/<i>`,
 *  `codeFiles/<file>/structure`, `…/recipe`, `…/illustrations/<i>`. */
export function lessonVisuals(lesson: unknown): VisualSlot[] {
    const out: VisualSlot[] = [];
    const add = (address: string, content: unknown): void => { if (isObj(content)) out.push({address, kind: 'illustration', content}); };
    const own = (at: string, of: VisualContent, names: string[]): void => {
        for (const name of names) add(`${at}/${name}`, of[name]);
        for (const [d, i] of objects(of.illustrations)) add(`${at}/illustrations/${i}`, d);
    };
    const spec = isObj(lesson) ? lesson : {};
    for (const sc of segments(spec.scenes)) for (const st of segments(sc.entry.steps)) own(`scenes/${sc.at}/steps/${st.at}`, st.entry, ['structure']);
    for (const f of segments(spec.codeFiles)) own(`codeFiles/${f.at}`, f.entry, ['structure', 'recipe']);
    return out;
}

/** Every visual in a notebook: `cells/<cell>/diagram`, `…/animation`, `…/question/diagram`, `…/options/<o>/…`,
 *  `…/evaluation/…`, `…/attempts/<evaluation>/…`. */
export function notebookVisuals(notebook: unknown): VisualSlot[] {
    const out: VisualSlot[] = [];
    const pair = (at: string, of: unknown): void => {
        if (!isObj(of)) return;
        if (isObj(of.diagram)) out.push({address: `${at}/diagram`, kind: 'illustration', content: of.diagram});
        if (isObj(of.animation)) out.push({address: `${at}/animation`, kind: 'animation', content: of.animation});
    };
    for (const c of segments(isObj(notebook) ? notebook.cells : [])) {
        const at = `cells/${c.at}`, q = c.entry.question, e = c.entry.evaluation;
        pair(at, c.entry);
        if (isObj(q)) {
            pair(`${at}/question`, q.visual);
            for (const o of segments(q.options)) pair(`${at}/options/${o.at}`, o.entry.visual);
        }
        if (isObj(e)) pair(`${at}/evaluation`, e.visual);
        for (const a of segments(objects(c.entry.attempts).map(([x]) => x.evaluation))) pair(`${at}/attempts/${a.at}`, a.entry.visual);
    }
    return out;
}

/** Name every visual that has no id, or one an earlier one has: from `base` and its address, never an id another
 *  visual holds already (one that was moved keeps its own). In place, so the JSON must not share objects. `id` becomes
 *  the first key. How many were named. */
function stamp(slots: VisualSlot[], base: string): number {
    const used = new Set<string>(), bare: VisualSlot[] = [];
    for (const slot of slots) {
        const own = visualIdOf(slot.content);
        if (own && !used.has(own)) used.add(own);else bare.push(slot);
    }
    for (const {address, kind, content} of bare) {
        let id = derivedId(kind, `${base}/${address}`);
        for (let n = 2; used.has(id); n++) id = derivedId(kind, `${base}/${address}~${n}`);
        used.add(id);
        setId(content, id);
    }
    return bare.length;
}
function setId(content: VisualContent, id: string): void {
    const {id: _old, ...rest} = content;
    void _old;
    for (const k of Object.keys(content)) delete content[k];
    Object.assign(content, {id}, rest);
}

/** What a lesson's ids are worked out from: its file's name, the same in scenes/draft/ as published in scenes/. */
export const lessonKey = (lessonId: string): string => lessonId.replace(/^draft\//, '');

/** Name the illustrations of a lesson that have no id. In place; the ids are the ones stamp_visual_ids.py writes. */
export const stampLesson = (lesson: unknown, lessonId: string): number => stamp(lessonVisuals(lesson), `lesson/${lessonKey(lessonId)}`);

/** Name the illustrations a model just built into the lesson: new content, so new ids. In place. */
export function stampBuilt(lesson: unknown): void {
    for (const {kind, content} of lessonVisuals(lesson)) if (!visualIdOf(content)) setId(content, newVisualId(kind));
}

/** Name the visuals of a notebook stored before they had ids. In place. */
export const stampNotebook = (notebook: {id: string}): number => stamp(notebookVisuals(notebook), `notebooks/${notebook.id}`);

/** Name what a pin stored before it had an id. In place. */
export function stampPin(kind: VisualKind, pin: {id: string; where: string}, content: VisualContent): void {
    if (!visualIdOf(content)) setId(content, derivedId(kind, `pins/${pin.where}/${pin.id}/${JSON.stringify(withoutIdentity(content))}`));
}

/**
 * Content going into a notebook. Generated content never changes, so it keeps its id wherever it is kept; a lesson's
 * illustration may be rewritten later, so a copy of one is content of its own: a new id, and `copiedFrom` the lesson's.
 */
export function copiedVisual<T extends VisualContent>(kind: VisualKind, content: T, lesson: unknown): T {
    const id = visualIdOf(content);
    if (id && !lessonVisuals(lesson).some(s => s.content.id === id)) return content;
    return {id: newVisualId(kind), ...(id ? {copiedFrom: id} : {}), ...withoutIdentity(content)} as T;
}
