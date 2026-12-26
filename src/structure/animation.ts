/**
 * Structural diagrams, animated: a short explanation played over a small scene of data structures (Animation
 * Presentation, docs/structure-animation.md). Pure: no DOM. The view (animation-view.ts) draws what this plans.
 *
 * An animation is a scene (a structure diagram, as authored: model.ts) and narrated steps. Each step may jump to a
 * state saved earlier (`go`), then performs semantic actions on the scene's data structures (`insert` into an array,
 * `push` on a stack, `put` in a map, `highlight` something), then may save the state it reaches (`save`). The AI says
 * WHAT happens; this module decides HOW it looks, as a sequence of logical states (frames), each entered:
 *
 * - `seq`: one piece of the operation's work, in its turn (an array element shifted right to make room);
 * - `together`: a change of no particular order (a highlight, a layout adjusting to an entry added to a hash map);
 * - `jump`: a state restored or set directly (back to a fork point): nothing evolved into it.
 *
 * Complexity-aware: an operation's frames show the work it does. Inserting into an array shifts each element after
 * the insertion point, one at a time, last first; appending (with room) only places the new element; a hash map's
 * put adds its entry at once. Abstraction-aware: a hash map has no buckets here, a set no hashing; only the
 * operation's meaning at the level the explanation is about.
 *
 * Everything an animation is given is untrusted (AI-written): actions come from a fixed set, targets must name
 * shapes of the scene, numbers are bounded, text is capped, and what is unsound is skipped and listed, never thrown.
 * The scene is a copy: the lesson's own diagram is never touched.
 */
import {KINDS as SHAPE_KINDS, TONES, type Tone, isEllipsis, slug} from './model.js';

export const ANIM_LIMITS = {steps: 30, actions: 8, frames: 260, items: 24, text: 40, say: 500, states: 12};

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);

/** How a frame is entered: a piece of sequential work, a change at once, or a state set directly. */
export type Via = 'seq' | 'together' | 'jump';
/** One logical state of the scene, and how it is reached. */
export interface Frame { diagram: Raw; hidden: string[]; via: Via; ms: number; fx?: Fx[]; work?: Work | null }

/**
 * What a frame's change looks like, beyond moving and fading: drawn by the view, chosen here by what the operation
 * means. `targets` are element addresses (`nums.v3`) or, for `miss`, a shape's id.
 * - land: a new element arrives (from `dir`: above by default), and glows as it settles;
 * - leave: a removed element goes (towards `dir`), not just fades;
 * - flash: a value changed in place: a glow and a ripple;
 * - probe: reached directly (by index, by key): a ring closes in on it, no path to it;
 * - miss: looked for and not there: the shape shakes;
 * - hop: moved one place as a piece of work (an insert's shift): lifted over, not slid;
 * - arc: two exchanged (a swap): they pass each other on arcs;
 * - pulse: attention, nothing changed.
 */
export type FxKind = 'land' | 'leave' | 'flash' | 'probe' | 'miss' | 'hop' | 'arc' | 'pulse';
export interface Fx { kind: FxKind; targets: string[]; dir?: 'up' | 'down' | 'left' | 'right' }
/** The work of the operation under way, counted as it is done: `count` `unit`s so far, and what that costs. */
export interface Work { op: string; unit: string; count: number; cost: string }

export interface Action {
    op: string;
    /** The shape (or element, for highlight and friends) acted on. */
    target: string;
    /** More targets, for highlight, compare, show, hide. */
    targets: string[];
    index: number | null;
    index2: number | null;
    value: string;
    key: string;
    tone?: Tone;
    /** The target's values expected after the step (an array's cells): checked, and authoritative when they differ. */
    expect: string[] | null;
}
/** How the pointer shows a step's lines in the code. */
export type CodeMark = 'underline' | 'circle' | 'point';
/** Lines of the code a step does (first, last), and how the pointer shows them (none: only marked in the panel). */
export interface CodeLines { from: number; to: number; mark?: CodeMark }
export interface AnimStep { say: string; speaker?: string; actions: Action[]; save?: string; go?: string; line?: CodeLines }
/** `code`: the file its steps' lines are in (the code panel follows them as it plays). */
export interface Animation { /** What names it (visual-identity.ts). */ id?: string; title?: string; scene: Raw; steps: AnimStep[]; code?: {path: string} }

/** A planned animation: its frames (the first is the scene as it starts), and each step's span of them. */
export interface Plan {
    title?: string;
    /** What the symbols stand for, shown under the stage (the scene's `legend`). */
    legend?: string[];
    frames: Frame[];
    /** Step i shows frames `from`+1 .. `to` (`from` is where it starts; equal when it changes nothing). */
    steps: {say: string; speaker?: string; from: number; to: number; save?: string; go?: string; line?: CodeLines}[];
    /** The file its steps' `line`s are in. */
    code?: {path: string};
    problems: string[];
    /** What it was planned from: the scene and steps (shown as JSON, copied, kept when pinned). */
    source?: Animation;
}

// ── The operations, by kind of structure ──

/** Shape kinds whose elements are a list of items. */
const SEQUENCES = new Set(['array', 'stack', 'queue', 'deque', 'set', 'list', 'heap']);
/** What each kind can do (beyond the generic actions every scene has). */
export const OPERATIONS: Record<string, readonly string[]> = {
    array: ['insert', 'append', 'remove', 'update', 'swap', 'access', 'copy', 'set_values'],
    stack: ['push', 'pop', 'peek', 'set_values'],
    queue: ['enqueue', 'dequeue', 'peek', 'set_values'],
    deque: ['push_front', 'push_back', 'pop_front', 'pop_back', 'peek', 'set_values'],
    set: ['add', 'remove', 'has', 'set_values'],
    map: ['put', 'remove', 'get', 'set_values'],
    table: ['insert', 'select', 'update', 'delete'],
    list: ['insert', 'append', 'remove', 'traverse', 'set_values'],
    heap: ['push', 'pop', 'peek', 'set_values'],
    graph: ['visit', 'add_edge', 'remove_edge', 'traverse'],
    tree: ['visit'],
    trie: ['insert', 'search', 'starts_with', 'set_values'],
    value: ['set'],
    text: ['set'],
    matrix: ['update', 'access', 'set_values'],
    string: ['update', 'access', 'set_values'],
};
/** Actions on any element of the scene: attention, not data. */
export const GENERIC = ['highlight', 'unhighlight', 'compare', 'show', 'hide', 'note', 'none'] as const;

const MS = {seq: 520, together: 420, jump: 380, mark: 380};

/** The working state: the scene (a copy, mutated as it plays), what is hidden, and the frames so far. */
class Player {
    diagram: Raw;
    hidden = new Set<string>();
    frames: Frame[] = [];
    problems: string[] = [];
    /** Marks of the operation under way (the element being moved, the entry found), cleared once it is done. */
    passing: {targets: string[]; tone: Tone}[] = [];
    private ids = 0;
    /** Element counts reached by each sequence, for room reserved up front (nothing moves when one grows). */
    reach = new Map<string, number>();
    /** Effects for the next frame, and the work of the operation under way (kept until another begins). */
    pending: Fx[] = [];
    work: Work | null = null;

    constructor(scene: Raw) {
        this.diagram = structuredClone(scene);
        // Room grows to the right and down: a structure growing never moves what is beside it.
        if (this.diagram.align === undefined) this.diagram.align = 'start';
        this.walk(this.diagram.items, s => this.prepare(s));
    }
    fresh(prefix = 'v'): string { return `${prefix}${++this.ids}`; }

    walk(items: unknown, f: (s: Raw) => void): void {
        if (!Array.isArray(items)) return;
        for (const s of items) if (isObj(s)) { f(s);if (s.kind === 'group') this.walk(s.items, f); }
    }
    shape(id: string): Raw | null {
        let found: Raw | null = null;
        this.walk(this.diagram.items, s => { if (!found && s.id === id) found = s; });
        return found;
    }
    /** Every element named for good: an item keeps its id as it moves, so the view follows it. */
    prepare(s: Raw): void {
        if (SEQUENCES.has(String(s.kind))) {
            s.items = (Array.isArray(s.items) ? s.items : []).slice(0, ANIM_LIMITS.items).map(it => this.item(it));
            this.grew(s);
        }
        if (s.kind === 'table') {
            // Rows named for good (a "…" row too, so it moves with the rows around it), cells as plain values.
            s.rows = (Array.isArray(s.rows) ? s.rows : []).slice(0, ANIM_LIMITS.items).map(r => {
                if (isEllipsis(r)) return {id: this.fresh('m'), cells: [], more: true};
                const o: Raw = isObj(r) ? r : {cells: r};
                return {id: typeof o.id === 'string' ? o.id : this.fresh('r'), cells: Array.isArray(o.cells) ? o.cells.map(c => isObj(c) ? c.value ?? '' : c) : [], ...(o.tone ? {tone: o.tone} : {})};
            });
        }
        if (s.kind === 'map') {
            s.entries = (Array.isArray(s.entries) ? s.entries : []).slice(0, ANIM_LIMITS.items).map(e => {
                const o: Raw = isObj(e) ? {...e} : {key: e};
                return {id: typeof o.id === 'string' ? o.id : this.fresh('k'), key: o.key ?? '', value: o.value ?? ''};
            });
            this.grew(s);
        }
        // A trie is kept as its nodes (built from its words once), so an insert can add them one at a time.
        if (s.kind === 'trie' && !isObj(s.root)) { s.root = trieRoot(this, Array.isArray(s.words) ? s.words.map(String) : []);delete s.words; }
    }
    item(v: unknown): Raw {
        if (isObj(v) && typeof v.kind !== 'string') return {...v, id: typeof v.id === 'string' ? v.id : this.fresh()};
        return {id: this.fresh(), value: v};
    }
    grew(s: Raw): void {
        const n = (Array.isArray(s.items) ? s.items : Array.isArray(s.entries) ? s.entries : []).length;
        this.reach.set(String(s.id), Math.max(this.reach.get(String(s.id)) ?? 0, n));
    }

    /** The scene as it is now, as a frame entered `via`. */
    frame(via: Via, ms = MS[via]): void {
        if (this.frames.length >= ANIM_LIMITS.frames) {
            if (this.frames.length === ANIM_LIMITS.frames) this.problems.push(`more than ${ANIM_LIMITS.frames} frames; the rest are left out`);
            return;
        }
        const d = structuredClone(this.diagram);
        const marks = this.passing.map(p => ({targets: p.targets, tone: p.tone}));
        d.highlights = [...(Array.isArray(d.highlights) ? d.highlights : []), ...marks];
        this.frames.push({diagram: d, hidden: [...this.hidden], via, ms, ...(this.pending.length ? {fx: this.pending} : {}), work: this.work ? {...this.work} : null});
        this.pending = [];
        this.walk(this.diagram.items, s => { if (SEQUENCES.has(String(s.kind)) || s.kind === 'map') this.grew(s); });
    }
    /** Mark something for the operation under way (shown in the frames until `settle`). */
    pass(targets: string[], tone: Tone): void { this.passing.push({targets: this.expand(targets), tone}); }
    /** A whole sequence or map marked is each of its elements marked (not the room reserved for it to grow). */
    expand(targets: string[]): string[] {
        return targets.flatMap(t => {
            const s = this.shape(t);
            const list = s && (SEQUENCES.has(String(s.kind)) || s.kind === 'map') ? (s.items ?? s.entries) as Raw[] : null;
            if (list?.length) return list.filter(it => !isSlot(it)).map(it => `${t}.${it.id}`);
            // A trie marked is each of its letters marked (a box around it would read as one more structure).
            if (s?.kind === 'trie' && isObj(s.root)) { const ids = [...trieIds(s.root)].filter(id => id !== 'root');if (ids.length) return ids.map(id => `${t}.${id}`); }
            return [t];
        });
    }
    settle(): void { this.passing = []; }
    /** An effect on the next frame. */
    fx(kind: FxKind, targets: string[], dir?: Fx['dir']): void { this.pending.push({kind, targets, ...(dir ? {dir} : {})}); }
    /** An operation starts: its work counted from nought, in `unit`s, at `cost`. */
    begin(op: string, unit: string, cost: string): void { this.work = {op, unit, count: 0, cost}; }
    /** One unit of its work done. */
    tick(): void { if (this.work) this.work.count++; }

    snapshot(): {diagram: Raw; hidden: string[]} { return {diagram: structuredClone(this.diagram), hidden: [...this.hidden]}; }
    restore(s: {diagram: Raw; hidden: string[]}): void { this.diagram = structuredClone(s.diagram);this.hidden = new Set(s.hidden); }
}

const SLOT = '__slot';
/** An empty cell: room made for an element (an array's gap while it shifts). */
const slot = (p: Player): Raw => ({id: `${SLOT}${p.fresh('')}`, value: ''});
const isSlot = (it: unknown) => isObj(it) && typeof it.id === 'string' && it.id.startsWith(SLOT);
/** The positions of brackets and quotes that pair up in `chars`: only those group. A lone one ("(" as a stack's
 *  element, in a bracket-matching lesson) is just a character. */
function pairedMarks(chars: readonly string[]): Set<number> {
    const paired = new Set<number>(), open: number[] = [];
    const closes: Record<string, string> = {')': '(', ']': '[', '}': '{'};
    for (let i = 0; i < chars.length; i++) {
        const ch = chars[i]!;
        if (ch === '"' || ch === "'") {
            const j = chars.indexOf(ch, i + 1);
            if (j > i) { paired.add(i);paired.add(j);i = j; }
        } else if ('[({'.includes(ch)) open.push(i);
        else if (ch in closes) {
            // The nearest open bracket of its kind; any opened inside it and left open stay lone.
            let at = open.length - 1;
            while (at >= 0 && chars[open[at]!] !== closes[ch]) at--;
            if (at >= 0) { paired.add(open[at]!);paired.add(i);open.splice(at); }
        }
    }
    return paired;
}

/**
 * Split at `sep` only where it isn't inside brackets, parentheses, braces or quotes: an element may be a tuple or a
 * pair, "[1, 3]" or "(a, 2)", kept whole (its own commas tidied to ", "). Only brackets that pair up group: "(, [, {"
 * is three elements.
 */
export function splitTop(text: string, sep = ','): string[] {
    const out: string[] = [];
    const chars = [...text], paired = pairedMarks(chars);
    let depth = 0, quote = '', cur = '';
    chars.forEach((ch, i) => {
        const mark = paired.has(i);
        if (quote) { if (ch === quote && mark) quote = ''; }
        else if (mark && (ch === '"' || ch === "'")) quote = ch;
        else if (mark && '[({'.includes(ch)) depth++;
        else if (mark && ')]}'.includes(ch)) depth = Math.max(0, depth - 1);
        else if (ch === sep && depth === 0) { out.push(cur);cur = '';return; }
        cur += ch;
    });
    out.push(cur);
    return out.map(x => x.trim().replace(/^([[(][^\])]*[\])])$/, t => t.replace(/\s*,\s*/g, ', ')));
}
const valueOf = (it: unknown): string => isObj(it) ? String(it.value ?? '') : String(it ?? '');
const num = (v: string): number | null => v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null;
/** a before b in the heap's order (numbers as numbers, else as text). */
const before = (a: string, b: string, max: boolean): boolean => {
    const x = num(a), y = num(b);
    const lt = x !== null && y !== null ? x < y : a < b;
    return max ? !lt && a !== b : lt;
};

/** Run one action on the scene, adding its frames. False (and a problem) when it can't be done. */
function act(p: Player, a: Action, where: string): boolean {
    const fail = (why: string) => { p.problems.push(`${where}: ${a.op}${a.target ? ` on "${a.target}"` : ''}: ${why}`);return false; };
    const tone = a.tone;
    // Generic: attention on any element, no data changed.
    if ((GENERIC as readonly string[]).includes(a.op)) {
        const targets = [...(a.target ? [a.target] : []), ...a.targets];
        const hl = (p.diagram.highlights = Array.isArray(p.diagram.highlights) ? p.diagram.highlights : []) as Raw[];
        switch (a.op) {
            case 'none': return true;
            case 'highlight':
                if (!targets.length) return fail('nothing to highlight');
                hl.push({targets: p.expand(targets), tone: tone ?? 'accent'});p.fx('pulse', p.expand(targets));p.frame('together', MS.mark);return true;
            case 'unhighlight':
                {
                    const off = new Set(p.expand(targets));
                    p.diagram.highlights = targets.length ? hl.map(h => ({...h, targets: (h.targets as string[]).filter(t => !off.has(t))})).filter(h => (h.targets as string[]).length) : [];
                }
                p.frame('together', MS.mark);return true;
            case 'compare':
                if (targets.length < 2) return fail('needs two targets to compare');
                p.pass(targets, tone ?? 'warn');p.fx('pulse', p.expand(targets));p.frame('together', MS.mark);return true;
            case 'show': case 'hide':
                if (!targets.length) return fail('nothing to show or hide');
                for (const t of targets) if (a.op === 'hide') p.hidden.add(t);else p.hidden.delete(t);
                p.frame('together');return true;
            case 'note': {
                const s = p.shape(a.target);
                if (!s) return fail('no such shape');
                if (a.value) s.note = a.value;else delete s.note;
                p.frame('together', MS.mark);return true;
            }
        }
    }
    const s = p.shape(a.target);
    if (!s) return fail('no such shape in the scene');
    const kind = String(s.kind);
    if (a.op === 'set_values') {
        // A state set directly, on any shape: the values become these, each element keeping its name where its value stays.
        const vals = a.expect ?? (a.value ? splitTop(a.value).filter(v => v !== '') : null);
        if (!vals) return fail('no values given');
        setValues(p, s, vals, a.value);p.frame('together');return true;
    }
    // A value's `update` (what the model reaches for, as on an array cell) is its `set`.
    if ((kind === 'value' || kind === 'text') && (a.op === 'update' || a.op === 'put')) a = {...a, op: 'set'};
    if (!(OPERATIONS[kind] ?? []).includes(a.op)) return fail(`a ${kind} can't ${a.op} (it can ${(OPERATIONS[kind] ?? []).join(', ') || 'nothing'})`);
    const id = String(s.id);
    const items = (s.items ?? s.entries) as Raw[];
    const at = (k: number) => `${id}.${(items[k] as Raw).id}`;
    const idx = (v: number | null, max: number) => v !== null && Number.isInteger(v) && v >= 0 && v <= max ? v : null;

    // A matrix's cell by row (`index`) and column (`index2`); a string's character by position.
    if (kind === 'matrix') {
        const rows = (Array.isArray(s.rows) ? s.rows : []) as unknown[][];
        const r = idx(a.index, rows.length - 1), c = r === null ? null : idx(a.index2, (rows[r]?.length ?? 0) - 1);
        if (r === null || c === null) return fail(`cell ${a.index}, ${a.index2} is outside the matrix`);
        const cell = `${id}.${r}.${c}`;
        p.begin(a.op, 'step', 'O(1)');p.tick();
        if (a.op === 'update') { rows[r]![c] = a.value;p.pass([cell], tone ?? 'accent');p.fx('flash', [cell]);p.frame('together');return true; }
        p.pass([cell], tone ?? 'accent');p.fx('probe', [cell]);p.frame('together', MS.mark);return true;
    }
    if (kind === 'string') {
        const chars = [...String(s.text ?? '')], i = idx(a.index, chars.length - 1);
        if (i === null) return fail(`index ${a.index} is outside 0..${chars.length - 1}`);
        const cell = `${id}.${i}`;
        p.begin(a.op, 'step', 'O(1)');p.tick();
        if (a.op === 'update') { chars[i] = a.value.slice(0, 1) || chars[i]!;s.text = chars.join('');p.pass([cell], tone ?? 'accent');p.fx('flash', [cell]);p.frame('together');return true; }
        p.pass([cell], tone ?? 'accent');p.fx('probe', [cell]);p.frame('together', MS.mark);return true;
    }
    if (kind === 'value' || kind === 'text') {
        if (kind === 'value') s.value = a.value;else s.text = a.value;
        p.pass([id], tone ?? 'accent');p.fx('flash', [id]);p.frame('together');p.settle();return true;
    }
    if (kind === 'graph' || kind === 'tree') {
        const edges = (s.edges = Array.isArray(s.edges) ? s.edges : []) as unknown[];
        if (a.op === 'visit') { const n = `${id}.${a.value || a.key}`;p.pass([n], tone ?? 'accent');p.fx('flash', [n]);p.frame('together', MS.mark);return true; }
        if (a.op === 'traverse') {
            const path = a.targets.length ? a.targets : a.value.split(',').map(x => x.trim()).filter(Boolean);
            if (!path.length) return fail('no nodes to traverse');
            for (const n of path) { p.pass([`${id}.${n}`], tone ?? 'accent');p.fx('flash', [`${id}.${n}`]);p.frame('seq'); }
            return true;
        }
        const [from, to] = [a.key, a.value];
        if (!from || !to) return fail('needs `key` (from) and `value` (to)');
        if (a.op === 'add_edge') { edges.push([from, to]);p.pass([`${id}.${from}-${to}`], tone ?? 'accent');p.frame('together');p.settle();return true; }
        const k = edges.findIndex(e => Array.isArray(e) ? e[0] === from && e[1] === to : isObj(e) && e.from === from && e.to === to);
        if (k < 0) return fail(`no edge ${from}-${to}`);
        p.pass([`${id}.${from}-${to}`], 'bad');p.frame('together', MS.mark);p.settle();
        edges.splice(k, 1);p.frame('together');return true;
    }
    if (kind === 'table') return tableAct(p, s, a, tone, fail);
    if (kind === 'trie') return trieAct(p, s, a, tone, fail);
    if (kind === 'map') {
        const key = a.key || a.value;
        const k = items.findIndex(e => String(e.key) === key);
        switch (a.op) {
            case 'put': {
                // An entry added or its value replaced, at once: no other entry does any work (a layout adjusting
                // to room is not work, so it isn't shown in steps).
                p.begin('put', 'step', 'O(1) average');p.tick();
                if (k >= 0) { items[k]!.value = a.value;p.pass([at(k)], tone ?? 'accent');p.fx('flash', [at(k)]); }
                else { items.push({id: p.fresh('k'), key, value: a.value});p.pass([at(items.length - 1)], tone ?? 'good');p.fx('land', [at(items.length - 1)]); }
                p.frame('together');return true;
            }
            case 'get':
                // Found by its key directly (no scan): the entry lights, or the map says it isn't there.
                p.begin('get', 'step', 'O(1) average');p.tick();
                if (k >= 0) { p.pass([at(k)], tone ?? 'good');p.fx('probe', [at(k)]); } else { p.pass([id], 'bad');p.fx('miss', [id]); }
                p.frame('together', MS.mark);return true;
            case 'remove': {
                if (k < 0) return fail(`no key "${key}"`);
                p.begin('remove', 'step', 'O(1) average');p.tick();
                const gone = at(k);
                p.pass([gone], 'bad');p.fx('probe', [gone]);p.frame('together', MS.mark);p.settle();
                items.splice(k, 1);p.fx('leave', [gone], 'up');p.frame('together');return true;
            }
        }
    }
    // A sequence.
    const n = items.filter(it => !isSlot(it)).length;
    const newItem = () => ({id: p.fresh(), value: a.value});
    /** Room made at position i by shifting each element after it one place right, last first: the work an insert does. */
    const openGap = (i: number) => {
        items.push(slot(p));p.frame('together');
        for (let k = items.length - 2; k >= i; k--) {
            const mv = at(k);
            p.pass([mv], 'warn');
            [items[k], items[k + 1]] = [items[k + 1]!, items[k]!];
            p.tick();p.fx('hop', [mv]);p.frame('seq');p.settle();
        }
    };
    /** The gap at position i closed by shifting each element after it one place left, first first. */
    const closeGap = (i: number, gone: string) => {
        items[i] = slot(p);p.fx('leave', [gone], 'down');p.frame('together');
        for (let k = i + 1; k < items.length; k++) {
            const mv = at(k);
            p.pass([mv], 'warn');
            [items[k - 1], items[k]] = [items[k]!, items[k - 1]!];
            p.tick();p.fx('hop', [mv]);p.frame('seq');p.settle();
        }
        items.pop();p.frame('together');
    };
    /** A new element placed at i, arriving from `dir`. */
    const land = (i: number, dir?: Fx['dir']) => { p.pass([at(i)], tone ?? 'good');p.fx('land', [at(i)], dir);p.frame('together'); };
    switch (a.op) {
        case 'append': case 'push_back': case 'enqueue': {
            // At the end, where there is room: nothing else moves (a dynamic array's append: amortized O(1)).
            p.begin(a.op, 'step', kind === 'array' ? 'amortized O(1)' : 'O(1)');p.tick();
            items.push(newItem());land(items.length - 1, kind === 'queue' || kind === 'deque' ? 'right' : undefined);return true;
        }
        case 'push': {
            if (kind !== 'heap') { p.begin('push', 'step', 'O(1)');p.tick();items.push(newItem());land(items.length - 1);return true; }
            // A heap: added last, then swapped up while it beats its parent (each swap a step: O(log n)).
            p.begin('push', 'swap', 'O(log n)');
            items.push(newItem());let k = items.length - 1;land(k);p.settle();
            while (k > 0) {
                const up = Math.floor((k - 1) / 2);
                p.pass([at(k), at(up)], 'warn');p.fx('pulse', [at(k), at(up)]);p.frame('together', MS.mark);
                if (!before(valueOf(items[k]), valueOf(items[up]), s.order === 'max')) { p.settle();break; }
                const pair = [at(k), at(up)];
                [items[k], items[up]] = [items[up]!, items[k]!];p.settle();p.tick();p.fx('arc', pair);p.frame('seq');k = up;
            }
            return true;
        }
        case 'insert': {
            const i = idx(a.index, n);
            if (i === null) return fail(`index ${a.index} is outside 0..${n}`);
            if (kind === 'list') {
                // A linked list walks to the place (each node one step), then links the new node in at once.
                p.begin('insert', 'step', 'O(n) to walk there, O(1) to link');
                for (let k = 0; k < i; k++) { p.pass([at(k)], 'accent');p.tick();p.fx('pulse', [at(k)]);p.frame('seq');p.settle(); }
                items.splice(i, 0, newItem());land(i);return true;
            }
            // Shifting is the work: none at the end, one per element after the index anywhere else.
            p.begin('insert', 'shift', i === n ? 'O(1) at the end' : 'O(n)');
            if (i === n) { items.push(newItem());land(n);return true; }
            openGap(i);
            items[i] = newItem();land(i);return true;
        }
        case 'push_front': {
            // A deque takes it at the front at once; the others make room as the drawing adjusts (not work).
            p.begin('push_front', 'step', 'O(1)');p.tick();
            items.unshift(newItem());land(0, 'left');return true;
        }
        case 'remove': {
            if (kind === 'set') {
                const k = items.findIndex(it => valueOf(it) === a.value);
                if (k < 0) return fail(`no "${a.value}" in the set`);
                p.begin('remove', 'step', 'O(1) average');p.tick();
                const gone = at(k);
                p.pass([gone], 'bad');p.fx('probe', [gone]);p.frame('together', MS.mark);p.settle();items.splice(k, 1);p.fx('leave', [gone], 'up');p.frame('together');return true;
            }
            const i = idx(a.index, n - 1);
            if (i === null) return fail(`index ${a.index} is outside 0..${n - 1}`);
            const gone = at(i);
            if (kind === 'list') {
                p.begin('remove', 'step', 'O(n) to walk there, O(1) to unlink');
                for (let k = 0; k < i; k++) { p.pass([at(k)], 'accent');p.tick();p.fx('pulse', [at(k)]);p.frame('seq');p.settle(); }
                p.pass([gone], 'bad');p.frame('together', MS.mark);p.settle();items.splice(i, 1);p.fx('leave', [gone], 'down');p.frame('together');return true;
            }
            p.begin('remove', 'shift', i === n - 1 ? 'O(1) at the end' : 'O(n)');
            p.pass([gone], 'bad');p.frame('together', MS.mark);p.settle();
            if (i === n - 1) { items.pop();p.fx('leave', [gone], 'down');p.frame('together');return true; }
            closeGap(i, gone);return true;
        }
        case 'pop': case 'pop_back': {
            if (!n) return fail('it is empty');
            if (kind === 'heap') {
                // The root goes: the last element takes its place, then sinks while a child beats it.
                p.begin('pop', 'swap', 'O(log n)');
                const root = at(0);
                p.pass([root], 'bad');p.fx('pulse', [root]);p.frame('together', MS.mark);p.settle();
                const last = items.length - 1;
                if (last > 0) { const pair = [at(0), at(last)];p.pass(pair, 'warn');[items[0], items[last]] = [items[last]!, items[0]!];p.fx('arc', pair);p.frame('seq');p.settle(); }
                items.pop();p.fx('leave', [root], 'up');p.frame('together');
                let k = 0;
                for (;;) {
                    const l = 2 * k + 1, r = l + 1;
                    let best = k;
                    for (const c of [l, r]) if (c < items.length && before(valueOf(items[c]), valueOf(items[best]), s.order === 'max')) best = c;
                    if (best === k) break;
                    p.pass([at(k), at(best)], 'warn');p.fx('pulse', [at(k), at(best)]);p.frame('together', MS.mark);
                    const pair = [at(k), at(best)];
                    [items[k], items[best]] = [items[best]!, items[k]!];p.settle();p.tick();p.fx('arc', pair);p.frame('seq');k = best;
                }
                return true;
            }
            // A stack's top, a deque's back: the last element goes, nothing else moves.
            p.begin(a.op, 'step', 'O(1)');p.tick();
            const top = at(n - 1);
            p.pass([top], 'bad');p.frame('together', MS.mark);p.settle();items.pop();p.fx('leave', [top], kind === 'stack' ? 'up' : 'right');p.frame('together');return true;
        }
        case 'dequeue': case 'pop_front': {
            if (!n) return fail('it is empty');
            // The front goes; the rest take up the room as the drawing adjusts, all at once (not work).
            p.begin(a.op, 'step', 'O(1)');p.tick();
            const front = at(0);
            p.pass([front], 'bad');p.frame('together', MS.mark);p.settle();items.shift();p.fx('leave', [front], 'left');p.frame('together');return true;
        }
        case 'peek': {
            if (!n) return fail('it is empty');
            const k = kind === 'stack' || kind === 'deque' && a.value === 'back' ? n - 1 : 0;
            p.begin('peek', 'step', 'O(1)');p.tick();
            p.pass([at(k)], tone ?? 'accent');p.fx('probe', [at(k)]);p.frame('together', MS.mark);return true;
        }
        case 'update': {
            const i = idx(a.index, n - 1);
            if (i === null) return fail(`index ${a.index} is outside 0..${n - 1}`);
            p.begin('update', 'step', 'O(1)');p.tick();
            items[i] = {...items[i], value: a.value};p.pass([at(i)], tone ?? 'accent');p.fx('flash', [at(i)]);p.frame('together');return true;
        }
        case 'access': {
            const i = idx(a.index, n - 1);
            if (i === null) return fail(`index ${a.index} is outside 0..${n - 1}`);
            // Straight to it by its index: one step, whatever its position.
            p.begin('access', 'step', 'O(1)');p.tick();
            p.pass([at(i)], tone ?? 'accent');p.fx('probe', [at(i)]);p.frame('together', MS.mark);return true;
        }
        case 'swap': {
            const i = idx(a.index, n - 1), j = idx(a.index2, n - 1);
            if (i === null || j === null) return fail(`indices ${a.index}, ${a.index2} must be within 0..${n - 1}`);
            p.begin('swap', 'step', 'O(1)');p.tick();
            const pair = [at(i), at(j)];
            p.pass(pair, 'warn');p.fx('pulse', pair);p.frame('together', MS.mark);
            [items[i], items[j]] = [items[j]!, items[i]!];p.fx('arc', pair);p.frame('seq');p.settle();return true;
        }
        case 'copy': {
            // One element's value written over another's: what an overwrite looks like (a wrong shift, say).
            const i = idx(a.index, n - 1), j = idx(a.index2, n - 1);
            if (i === null || j === null) return fail(`indices ${a.index}, ${a.index2} must be within 0..${n - 1}`);
            p.pass([at(i)], 'warn');p.frame('together', MS.mark);
            items[j] = {...items[j], value: valueOf(items[i])};p.pass([at(j)], tone ?? 'bad');p.fx('flash', [at(j)]);p.frame('seq');p.settle();return true;
        }
        case 'add': {
            const k = items.findIndex(it => valueOf(it) === a.value);
            // Already there: found, nothing added. Else it joins the set, at once.
            p.begin('add', 'step', 'O(1) average');p.tick();
            if (k >= 0) { p.pass([at(k)], 'good');p.fx('probe', [at(k)]);p.frame('together', MS.mark);return true; }
            items.push(newItem());land(items.length - 1);return true;
        }
        case 'has': {
            const k = items.findIndex(it => valueOf(it) === a.value);
            p.begin('has', 'step', 'O(1) average');p.tick();
            if (k >= 0) { p.pass([at(k)], 'good');p.fx('probe', [at(k)]); } else { p.pass([id], 'bad');p.fx('miss', [id]); }
            p.frame('together', MS.mark);return true;
        }
        case 'traverse': {
            const last = idx(a.index, n - 1) ?? n - 1;
            p.begin('traverse', 'step', 'O(n)');
            for (let k = 0; k <= last; k++) { p.pass([at(k)], tone ?? 'accent');p.tick();p.fx('pulse', [at(k)]);p.frame('seq');p.settle(); }
            return true;
        }
    }
    return fail('not supported');
}

// ── Tries ──

/** A trie node is named by its prefix (`trie.ca`), as the lesson's diagrams name it, so a reused trie keeps its names. */
function trieId(p: Player, prefix: string, used: Set<string>): string {
    const id = slug(prefix);
    const ok = /^[A-Za-z_][\w-]{0,39}$/.test(id) && !used.has(id) && id !== 'root';
    const out = ok ? id : p.fresh('t');
    used.add(out);
    return out;
}
const trieKids = (n: Raw): Raw[] => (Array.isArray(n.children) ? n.children : (n.children = [])) as Raw[];
function trieIds(root: Raw): Set<string> {
    const used = new Set<string>();
    const walk = (n: Raw) => { used.add(String(n.id));for (const k of trieKids(n)) walk(k); };
    walk(root);
    return used;
}
/** A trie's nodes from its words: one node per prefix, its letter inside and on its edge, a word's last marked `end`. */
function trieRoot(p: Player, words: string[]): Raw {
    const root: Raw = {id: 'root', value: '', children: []};
    const used = new Set<string>(['root']);
    for (const word of words.slice(0, ANIM_LIMITS.items)) {
        let at = root, prefix = '';
        for (const ch of [...word.trim()].slice(0, 16)) {
            prefix += ch;
            let next = trieKids(at).find(k => k.edge === ch);
            if (!next) { next = {id: trieId(p, prefix, used), value: ch, edge: ch, children: []};trieKids(at).push(next); }
            at = next;
        }
        if (at !== root) at.end = true;
    }
    return root;
}
/** The words a trie holds: the prefixes that end at a marked node. */
function trieWords(root: unknown): string[] {
    const out: string[] = [];
    const walk = (n: Raw, prefix: string) => {
        if (n.end === true) out.push(prefix);
        for (const k of trieKids(n)) walk(k, prefix + String(k.edge ?? k.value ?? ''));
    };
    if (isObj(root)) walk(root, '');
    return out;
}
/**
 * insert, search, starts_with: a walk from the root, one letter (one node) at a time, the path lit as it goes; that is
 * the O(length) work, however many words are stored. insert creates each missing node as it reaches it and marks the
 * last as a word's end; starts_with fails at the first missing letter; search also needs a word to end at the last node.
 */
function trieAct(p: Player, s: Raw, a: Action, tone: Tone | undefined, fail: (why: string) => boolean): boolean {
    const id = String(s.id);
    const root = (isObj(s.root) ? s.root : (s.root = {id: 'root', value: '', children: []})) as Raw;
    const word = (a.value || a.key).trim();
    if (!word) return fail('needs `value`: the word or prefix');
    const letters = [...word];
    if (letters.length > 16) return fail('a word of at most 16 letters');
    const addr = (n: Raw) => `${id}.${String(n.id)}`;
    const used = trieIds(root);
    p.begin(a.op, 'letter', 'O(length of the word)');
    let at = root, prefix = '';
    for (const ch of letters) {
        prefix += ch;
        let next = trieKids(at).find(k => k.edge === ch);
        p.tick();
        if (!next) {
            if (a.op !== 'insert') {
                // No child for this letter: the walk ends here, and the answer is False.
                p.pass([addr(at)], 'bad');p.fx('miss', [id]);p.frame('together', MS.mark);p.settle();return true;
            }
            next = {id: trieId(p, prefix, used), value: ch, edge: ch, children: []};trieKids(at).push(next);
            p.pass([addr(next)], tone ?? 'good');p.fx('land', [addr(next)]);p.frame('seq');
        } else { p.pass([addr(next)], tone ?? 'accent');p.fx('pulse', [addr(next)]);p.frame('seq'); }
        at = next;
    }
    if (a.op === 'insert') { at.end = true;p.fx('flash', [addr(at)]);p.frame('together');p.settle();return true; }
    const found = a.op === 'starts_with' || at.end === true;
    p.pass([addr(at)], found ? 'good' : 'bad');p.fx(found ? 'probe' : 'miss', [found ? addr(at) : id]);p.frame('together', MS.mark);p.settle();
    return true;
}

/** Set a sequence's (or map's) values directly, keeping each element's name where its value is unchanged. */
/** A matrix's rows from `1, 0; 0, 1` (rows by `;`, cells by `,`). */
function matrixRows(v: string): string[][] {
    return splitTop(v, ';').map(r => r.trim()).filter(Boolean).slice(0, ANIM_LIMITS.items).map(r => splitTop(r).map(x => x.slice(0, ANIM_LIMITS.text)).slice(0, ANIM_LIMITS.items));
}
function setValues(p: Player, s: Raw, values: string[], raw = ''): void {
    if (s.kind === 'matrix') { s.rows = matrixRows(raw || values.join(', '));return; }
    if (s.kind === 'string') { s.text = stringText(raw || values.join('')).slice(0, 80);return; }
    if (s.kind === 'box') { s.title = values[0] ?? '';if (values.length > 1) s.text = values.slice(1).join(', ');else delete s.text;return; }
    if (s.kind === 'trie') { s.root = trieRoot(p, values);delete s.words;return; }
    if (s.kind === 'value') { s.value = values.join(', ');return; }
    if (s.kind === 'text') { s.text = values.join(', ');return; }
    if (s.kind === 'graph') { s.nodes = values.slice(0, ANIM_LIMITS.items);return; }
    if (s.kind === 'map') {
        // key=value pairs
        s.entries = values.slice(0, ANIM_LIMITS.items).map(v => {
            const [key, ...rest] = v.split('=');
            const old = (s.entries as Raw[]).find(e => String(e.key) === key!.trim());
            return {id: old?.id ?? p.fresh('k'), key: key!.trim(), value: rest.join('=').trim()};
        });
        return;
    }
    const pool = [...(Array.isArray(s.items) ? s.items as Raw[] : [])];
    s.items = values.slice(0, ANIM_LIMITS.items).map(v => {
        const k = pool.findIndex(it => valueOf(it) === v);
        return k >= 0 ? pool.splice(k, 1)[0]! : {id: p.fresh(), value: v};
    });
}

/** The values of a sequence (or `key=value` of a map), as shown. */
function valuesOf(s: Raw): string[] {
    if (s.kind === 'map') return (Array.isArray(s.entries) ? s.entries as Raw[] : []).map(e => `${e.key}=${e.value}`);
    if (s.kind === 'value') return [String(s.value ?? '')];
    if (s.kind === 'trie') return trieWords(s.root);
    return ((s.items ?? []) as Raw[]).filter(it => !isSlot(it)).map(valueOf);
}

/** Room reserved in every frame for what each sequence or map grows to: hidden padding, so nothing moves to make it. */
const PAD = '__pad';
function reserve(d: Raw, reach: Map<string, number>): void {
    const walk = (items: unknown) => {
        if (!Array.isArray(items)) return;
        for (const s of items) {
            if (!isObj(s)) continue;
            if (s.kind === 'group') walk(s.items);
            const want = reach.get(String(s.id));
            if (!want) continue;
            const list = (s.kind === 'map' ? s.entries : s.items) as Raw[] | undefined;
            if (!Array.isArray(list) || s.kind === 'heap' || s.kind === 'list') continue;
            for (let k = list.length; k < want; k++) list.push(s.kind === 'map' ? {id: `${PAD}${k}`, key: '', value: ''} : {id: `${PAD}${k}`, value: ''});
        }
    };
    walk(d.items);
}
/** Whether a drawn part belongs to reserved room (hidden) or an open gap (drawn as one). */
export const isPadding = (own: string): boolean => own.includes(`.${PAD}`) || own === PAD;
export const isGap = (own: string): boolean => own.includes(`.${SLOT}`);

/** Plan an animation: every frame of every step, in order, from the scene as it starts. */
export function planAnimation(anim: Animation): Plan {
    const p = new Player(anim.scene);
    p.frame('jump');
    const states = new Map<string, {diagram: Raw; hidden: string[]}>([['start', p.snapshot()]]);
    const steps: Plan['steps'] = [];
    anim.steps.slice(0, ANIM_LIMITS.steps).forEach((step, i) => {
        const where = `step ${i + 1}`;
        const from = p.frames.length - 1;
        let went = '';
        p.settle();
        if (step.go) {
            const st = states.get(step.go);
            if (st) { p.restore(st);p.work = null;p.frame('jump');went = step.go; }
            else p.problems.push(`${where}: no saved state "${step.go}"`);
        }
        for (const a of step.actions.slice(0, ANIM_LIMITS.actions)) {
            const before = p.snapshot(), mark = p.frames.length;
            let done = false;
            try { done = act(p, a, where); }
            catch (e) {
                // Whatever an action trips over, the rest still plays: it is undone and listed.
                p.problems.push(`${where}: ${a.op} on "${a.target}" failed (${(e as Error).message})`);
                p.frames.length = mark;p.restore(before);p.settle();
            }
            if (!done) continue;
            // An expected result that the action didn't give: the expected state is shown instead, as a state set
            // directly (never the action's wrong work as if it were right).
            // (Not a table's: its contents are rows, which `expect`'s comma-separated values can't say.)
            const s = a.expect && a.op !== 'set_values' && !['table', 'matrix', 'string', 'box', 'group', 'tree', 'graph'].includes(String(p.shape(a.target)?.kind)) ? p.shape(a.target) : null;
            if (s && valuesOf(s).join('\u0000') !== a.expect!.join('\u0000')) {
                p.problems.push(`${where}: ${a.op} on "${a.target}" gives ${valuesOf(s).join(', ')}, not the expected ${a.expect!.join(', ')}; shown as a state change`);
                p.frames.length = mark;
                p.restore(before);p.settle();
                const t = p.shape(a.target)!;
                setValues(p, t, a.expect!);p.frame('together');
            }
        }
        p.settle();
        // A step that only marked passing things ends on its marks; the next step starts without them.
        let saved = '';
        if (step.save) {
            if (states.size >= ANIM_LIMITS.states && !states.has(step.save)) p.problems.push(`${where}: more than ${ANIM_LIMITS.states} saved states`);
            else { states.set(step.save, p.snapshot());saved = step.save; }
        }
        steps.push({say: step.say, ...(step.speaker ? {speaker: step.speaker} : {}), from, to: p.frames.length - 1, ...(saved ? {save: saved} : {}), ...(went ? {go: went} : {}),
            ...(step.line && anim.code ? {line: step.line} : {})});
    });
    for (const f of p.frames) reserve(f.diagram, p.reach);
    const legend = Array.isArray(anim.scene.legend) ? anim.scene.legend.filter((l): l is string => typeof l === 'string' && !!l.trim()).slice(0, 12) : [];
    return {...(anim.title ? {title: anim.title} : {}), ...(legend.length ? {legend} : {}), frames: p.frames, steps, ...(anim.code ? {code: anim.code} : {}), problems: p.problems, source: anim};
}

/**
 * A database table's CRUD, each with the work it really does. `key` says which rows (WHERE): a value of its primary
 * key (found through the index, at once), or `column=value` (an indexed or key column: at once; the partition column:
 * only that partition's rows are scanned; any other: every row is scanned, one at a time). `value` says what is
 * written: an insert's cells (comma-separated, in column order), an update's `column=value`. `index` instead of a
 * key: the row at that position.
 */
function tableAct(p: Player, s: Raw, a: Action, tone: Tone | undefined, fail: (why: string) => boolean): boolean {
    const id = String(s.id);
    const cols = (Array.isArray(s.columns) ? s.columns : []).map((c, i) => {
        if (isEllipsis(c)) return {name: '…', key: '', more: true, i};
        const o: Raw = isObj(c) ? c : {name: c};
        return {name: String(o.name ?? ''), key: String(o.key ?? ''), more: false, i};
    });
    const data = cols.filter(c => !c.more);
    const rows = s.rows as Raw[];
    const real = (r: Raw) => !r.more;
    const at = (r: Raw) => `${id}.${r.id}`;
    const cell = (r: Raw, c: {i: number}) => {
        // The row's cells are its data columns' values in order ("…" columns hold none).
        const k = data.findIndex(d => d.i === c.i);
        return k < 0 ? '…' : String((r.cells as unknown[])[k] ?? '');
    };
    const pk = data.find(c => c.key === 'pk') ?? null;
    const part = typeof s.partitionBy === 'string' ? data.find(c => c.name === s.partitionBy) ?? null : data.find(c => c.key === 'partition') ?? null;
    // WHERE: which rows, and how they are found.
    type Where = {how: 'index' | 'partition' | 'scan' | 'position'; col?: typeof data[number]; value: string; label: string};
    const where = (): Where | null => {
        if (a.index !== null && !a.key) return {how: 'position', value: String(a.index), label: `row ${a.index}`};
        const w = a.key.trim();
        if (!w) return null;
        const m = /^([^=]+)=(.*)$/.exec(w);
        // A bare value is the primary key's; with none marked, the first column's (found by a scan, as it has no index).
        const col = m ? data.find(c => c.name === m[1]!.trim()) : pk ?? data[0];
        if (!col) return null;
        const value = (m ? m[2]! : w).trim();
        const how = ['pk', 'unique', 'index'].includes(col.key) ? 'index' : part && col === part ? 'partition' : 'scan';
        return {how, col, value, label: `${col.name} = ${value}`};
    };
    const COST = {index: 'O(log n) · index', partition: 'one partition scanned', scan: 'O(n) · full scan', position: 'O(1) · by position'} as const;
    /** Find the rows WHERE says, doing the work it takes: a scan visits each row in turn (each a step). */
    const find = (w: Where, op: string): Raw[] => {
        const live = rows.filter(real);
        if (w.how === 'position') {
            p.begin(op, 'step', COST.position);p.tick();
            const r = live[Number(w.value)];
            return r ? [r] : [];
        }
        if (w.how === 'index') {
            p.begin(op, 'step', COST.index);p.tick();
            return live.filter(r => cell(r, w.col!) === w.value);
        }
        // Scanned: each row looked at in turn; in a partition, only its rows.
        const scope = w.how === 'partition' ? live.filter(r => cell(r, part!) === w.value) : live;
        p.begin(op, 'row', w.how === 'partition' ? `${COST.partition} (${part!.name} = ${w.value})` : COST.scan);
        const hits: Raw[] = [];
        for (const r of scope) {
            p.tick();
            const hit = cell(r, w.col!) === w.value;
            p.pass([at(r)], hit ? 'good' : 'muted');p.fx('pulse', [at(r)]);p.frame('seq', MS.mark);p.settle();
            if (hit) hits.push(r);
        }
        return hits;
    };
    switch (a.op) {
        case 'insert': {
            const vals = splitTop(a.value);
            if (!a.value.trim()) return fail('no cells given for the row');
            const row: Raw = {id: p.fresh('r'), cells: data.map((_, k) => vals[k] ?? '')};
            // Where it goes: at `index`, else after the last row of its partition, else at the end (before a
            // trailing "…" row).
            let k = a.index !== null ? Math.min(a.index, rows.length) : -1;
            if (k < 0 && part) {
                const pv = String(row.cells && (row.cells as string[])[data.indexOf(part)]);
                const last = rows.map((r, j) => [r, j] as const).filter(([r]) => real(r) && cell(r, part) === pv).pop();
                if (last) k = last[1] + 1;
            }
            if (k < 0) { k = rows.length;while (k > 0 && rows[k - 1]!.more) k--; }
            if (pk && rows.some(r => real(r) && cell(r, pk) === String((row.cells as string[])[data.indexOf(pk)]))) {
                p.begin('insert', 'step', COST.index);p.tick();
                const dup = rows.find(r => real(r) && cell(r, pk) === String((row.cells as string[])[data.indexOf(pk)]))!;
                p.pass([at(dup)], 'bad');p.fx('miss', [id]);p.frame('together', MS.mark);p.settle();
                return true;   // a duplicate primary key: refused, shown
            }
            p.begin('insert', 'step', pk ? COST.index : 'O(1) · appended');p.tick();
            rows.splice(k, 0, row);
            p.pass([at(row)], tone ?? 'good');p.fx('land', [at(row)], 'right');p.frame('together');return true;
        }
        case 'select': case 'update': case 'delete': {
            const w = where();
            if (!w) return fail('no row given: a key value, column=value, or an index');
            const hits = find(w, a.op);
            if (!hits.length) { p.pass([id], 'bad');p.fx('miss', [id]);p.frame('together', MS.mark);p.settle();return true; }
            if (a.op === 'select') { p.pass(hits.map(at), tone ?? 'good');p.fx('probe', hits.map(at));p.frame('together', MS.mark);return true; }
            if (a.op === 'update') {
                // column=value; a bare value sets the table's one value column (its last that is no key).
                const m = /^([^=]+)=(.*)$/.exec(a.value.trim());
                const col = m ? data.find(c => c.name === m[1]!.trim()) : [...data].reverse().find(c => !c.key) ?? null;
                if (!col) return fail('an update sets column=value');
                const k = data.indexOf(col);
                for (const r of hits) (r.cells as string[])[k] = (m ? m[2]! : a.value).trim();
                const cells = hits.map(r => `${at(r)}.${/^[A-Za-z0-9_][\w-]*$/.test(col.name) ? col.name : String(col.i)}`);
                p.pass(cells, tone ?? 'accent');p.fx('flash', cells);p.frame('together');return true;
            }
            p.pass(hits.map(at), 'bad');p.fx('probe', hits.map(at));p.frame('together', MS.mark);p.settle();
            for (const r of hits) rows.splice(rows.indexOf(r), 1);
            p.fx('leave', hits.map(at), 'right');p.frame('together');return true;
        }
    }
    return fail(`a table can't ${a.op}`);
}

/** What a frame shows, a shape a line: `nums "nums" (array): 10, _, 20` (`_` an open gap; hidden parts and reserved
 *  room left out). */
export function frameState(f: Frame): string[] {
    const out: string[] = [];
    const hidden = new Set(f.hidden);
    const pad = (it: unknown) => isObj(it) && typeof it.id === 'string' && it.id.startsWith(PAD);
    const walk = (items: unknown) => {
        if (!Array.isArray(items)) return;
        for (const sh of items) {
            if (!isObj(sh)) continue;
            if (sh.kind === 'group') { walk(sh.items);continue; }
            const id = String(sh.id ?? '');
            if (!id || hidden.has(id)) continue;
            const vals = sh.kind === 'table' ? ((Array.isArray(sh.rows) ? sh.rows : []) as Raw[]).map(r => r.more ? '…' : `(${((r.cells as unknown[]) ?? []).join(', ')})`)
                : sh.kind === 'map' ? ((Array.isArray(sh.entries) ? sh.entries : []) as Raw[]).filter(e => !pad(e)).map(e => `${e.key}=${e.value}`)
                : sh.kind === 'value' || sh.kind === 'text' ? [String(sh.value ?? sh.text ?? sh.tex ?? '')]
                : sh.kind === 'trie' ? (isObj(sh.root) ? trieWords(sh.root) : Array.isArray(sh.words) ? sh.words.map(String) : [])
                : Array.isArray(sh.items) ? (sh.items as unknown[]).filter(it => !pad(it)).map(it => isSlot(it) ? '_' : valueOf(it))
                : Array.isArray(sh.nodes) ? (sh.nodes as unknown[]).map(n => isObj(n) ? String(n.label ?? n.id ?? '') : String(n)) : [];
            const cols = sh.kind === 'table' && Array.isArray(sh.columns) ? ` [${(sh.columns as unknown[]).map(c => isObj(c) ? `${c.name}${c.key ? `:${c.key}` : ''}` : String(c)).join(', ')}]` : '';
            out.push(`${id}${sh.label ? ` "${String(sh.label)}"` : ''} (${String(sh.kind ?? 'shape')})${cols}: ${vals.join(', ') || '(empty)'}`);
        }
    };
    walk(f.diagram.items);
    return out;
}

const actionText = (a: Action): string => [a.op, a.target, ...a.targets.map(t => `+${t}`),
    a.index !== null ? `index=${a.index}` : '', a.index2 !== null ? `index2=${a.index2}` : '',
    a.key ? `key=${a.key}` : '', a.value ? `value=${a.value}` : '', a.expect ? `expect=[${a.expect.join(', ')}]` : ''].filter(Boolean).join(' ');

/**
 * The whole animation in words, for the tutor (a question about it, the chat's context): what it starts with, every
 * step (its words, what it does, the states it saves and goes back to) with where it is now marked, what is drawn
 * now, and the work counted so far.
 */
export function describeAnimation(plan: Plan, now: {step: number; frame: number; playing: boolean}): string {
    const src = plan.source;
    const lines = [`Animation${plan.title ? ` "${plan.title}"` : ''}: an illustration on a small example (not the learner's code running), played step by step, each step's words said as it plays.`];
    if (plan.frames[0]) lines.push('It starts with:', ...frameState(plan.frames[0]).map(l => `  ${l}`));
    lines.push(`Its steps (▶ marks the one ${now.playing ? 'playing' : 'it is at'} now):`);
    plan.steps.forEach((st, i) => {
        const acts = (src?.steps[i]?.actions ?? []).map(actionText);
        const notes = [st.go ? `back to saved "${st.go}"` : '', ...acts, st.save ? `then saves "${st.save}"` : ''].filter(Boolean);
        lines.push(`${i === now.step ? '▶' : ' '} ${i + 1}. ${st.say || '(no words)'}${notes.length ? ` [${notes.join('; ')}]` : ''}`);
    });
    const f = plan.frames[now.frame];
    if (f) {
        lines.push('Drawn now:', ...frameState(f).map(l => `  ${l}`));
        if (f.work) lines.push(`Work counted now: ${f.work.op} · ${f.work.count} ${f.work.unit}${f.work.count === 1 ? '' : 's'} · ${f.work.cost}`);
    }
    return lines.join('\n').slice(0, 6000);
}

/** A place in an animation to play on from (the card's positions menu): the step it starts at, and why it is one. */
export interface KeyPosition { step: number; kind: 'start' | 'saved' | 'branch' | 'step'; label: string }

/**
 * Where an animation can be played on from: its start, each step, and among them the ones that matter in a fork:
 * right after a state was saved (the fork point), and each branch going back to one.
 */
export function keyPositions(plan: Plan): KeyPosition[] {
    const out: KeyPosition[] = [];
    const saved = new Map<number, string>();
    plan.steps.forEach((s, i) => { if (s.save && i + 1 < plan.steps.length) saved.set(i + 1, s.save); });
    plan.steps.forEach((s, i) => {
        const say = s.say.length > 60 ? `${s.say.slice(0, 57)}…` : s.say;
        if (i === 0) out.push({step: 0, kind: 'start', label: say ? `Start · ${say}` : 'Start'});
        else if (s.go) out.push({step: i, kind: 'branch', label: `Back to "${s.go}"${say ? ` · ${say}` : ''}`});
        else if (saved.has(i)) out.push({step: i, kind: 'saved', label: `"${saved.get(i)}" saved${say ? ` · ${say}` : ''}`});
        else out.push({step: i, kind: 'step', label: say || `Step ${i + 1}`});
    });
    return out;
}

// ── From the expert's flat answer ──

/** A shape as the expert writes it: flat, one line per field (the line adapter's format). */
export interface ExpertShape { id: string; kind: string; label?: string; values?: string; keys?: string; reuse?: string; edges?: string; order?: string; note?: string;
    /** Any shape of the diagram language as its JSON, for what the flat fields don't say (a string, a box, a group). */
    spec?: string }
/** A step as the expert writes it: what is said, and at most one action, its parameters flat. */
export interface ExpertStep { say: string; speaker?: string; action?: string; target?: string; targets?: string; index?: number | null; index2?: number | null; value?: string; key?: string; tone?: string; expect?: string; save?: string; go?: string;
    /** The code's line(s) it does: `n` or `a-b`; and whether the pointer shows them. */
    line?: string; mark?: string }

const ID = /^[A-Za-z_][\w-]{0,39}$/;
/** Every kind of the diagram language can be drawn in an animation; those without operations of their own (a box, a
 *  group) change by set_values and are pointed at by the attention actions (highlight, compare, note, show, hide). */
const KINDS = new Set<string>(SHAPE_KINDS);
/** A model's text as drawn: shapes show plain text (and `$…$` TeX), so Markdown escapes it writes out of habit
 *  (`sol\\_duvar`, `a \\* b`) lose their backslash. Inside `$…$` they stay: `\\_` is TeX there. */
export function plainText(s: string): string {
    return s.includes('\\') ? s.split(/(\$[^$]*\$)/).map((part, i) => i % 2 ? part : part.replace(/\\([_*#`~|<>[\]])/g, '$1')).join('') : s;
}
/** Every string of a shape the model wrote whole (its `spec`), made plain. */
function plainDeep<T>(v: T): T {
    if (typeof v === 'string') return plainText(v) as T;
    if (Array.isArray(v)) return v.map(plainDeep) as T;
    if (isObj(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plainDeep(x)])) as T;
    return v;
}
const text = (v: unknown, cap = ANIM_LIMITS.text) => typeof v === 'string' || typeof v === 'number' ? plainText(String(v).trim()).slice(0, cap) : '';
/** A string's text. Models often list its letters as they do an array's cells (`B, A, N, C`): that is the text `BANC`.
 *  Only a list of single characters, comma and space between each; `1,#,2` (a serialized tree) is its own text. */
export const stringText = (s: string): string => /^\S(?:, \S)+$/u.test(s) ? s.split(', ').join('') : s;
const list = (v: unknown) => typeof v === 'string' ? splitTop(v).map(x => plainText(x).slice(0, ANIM_LIMITS.text)).filter(x => x !== '').slice(0, ANIM_LIMITS.items) : [];
const int = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 1000 ? v : null;

/** A shape of the lesson's own diagram, by id, copied (never shared): the source is never touched. */
function sourceShape(source: unknown, id: string): Raw | null {
    let found: Raw | null = null;
    const walk = (items: unknown) => { if (Array.isArray(items)) for (const s of items) if (isObj(s) && !found) { if (s.id === id && s.kind !== 'group') found = s;else if (s.kind === 'group') walk(s.items); } };
    if (isObj(source)) walk(source.items);
    return found ? structuredClone(found) : null;
}

/**
 * The animation from the expert's answer: shapes built (or copied from the lesson's diagram, `copy`, and adapted:
 * new values, label), steps validated. What is unsound is left out and listed.
 */
export function animationFromExpert(out: {title?: string; layout?: string; legend?: string; shapes?: ExpertShape[]; steps?: ExpertStep[]}, source?: unknown, code?: {path: string}): {animation: Animation; problems: string[]} {
    const problems: string[] = [];
    const items: Raw[] = [];
    for (const [i, sh] of (out.shapes ?? []).slice(0, 8).entries()) {
        const where = `shape ${i + 1}`;
        if (!isObj(sh) || typeof sh.id !== 'string' || !ID.test(sh.id)) { problems.push(`${where}: an id is letters, digits and _`);continue; }
        // A shape written whole, as the diagram language's JSON (any kind): taken as it is, under its id.
        let spec: Raw | null = null;
        if (typeof sh.spec === 'string' && sh.spec.trim()) {
            try { const j = JSON.parse(sh.spec.trim().replace(/^```(?:json)?\s*|\s*```$/g, ''));if (isObj(j)) spec = plainDeep(j); } catch { problems.push(`${where}: its spec is not JSON`); }
        }
        const base = sh.reuse ? sourceShape(source, sh.reuse) : spec;
        if (sh.reuse && !base) problems.push(`${where}: no shape "${sh.reuse}" in the lesson's diagram to reuse`);
        const kind = base ? String(base.kind) : sh.kind;
        if (!KINDS.has(kind)) { problems.push(`${where}: unknown kind "${sh.kind}"`);continue; }
        const s: Raw = base ? {...base, id: sh.id} : {kind, id: sh.id};
        delete s.at;delete s.span;delete s.function;
        if (sh.label) s.label = text(sh.label);
        if (sh.note) s.note = text(sh.note, 80);
        const values = list(sh.values);
        if (kind === 'table') {
            // Columns as `name` or `name:key` ("…" for columns not drawn); rows separated by `;`, cells by `,` ("…" a
            // row for rows not drawn).
            if (sh.keys || !base) s.columns = list(sh.keys).slice(0, 12).map(c => {
                if (isEllipsis(c)) return '…';
                const [name, key] = c.split(':').map(x => x.trim());
                return key ? {name, key: key.toLowerCase()} : name;
            });
            if (sh.values || !base) s.rows = (typeof sh.values === 'string' ? splitTop(sh.values, ';') : []).map(r => r.trim()).filter(Boolean).slice(0, ANIM_LIMITS.items)
                .map(r => isEllipsis(r) ? '…' : {cells: splitTop(r).map(x => x.slice(0, ANIM_LIMITS.text))});
        } else if (kind === 'matrix') {
            // Rows separated by `;`, cells by `,`; `keys`: the column labels. Both axes are numbered unless labelled.
            if (sh.values || !base) s.rows = matrixRows(String(sh.values ?? ''));
            if (sh.keys) s.colLabels = list(sh.keys);
            s.indices ??= true;
        } else if (kind === 'string') {
            if (sh.values !== undefined || !base) s.text = stringText(text(sh.values ?? '', 400)).slice(0, 80);
        } else if (kind === 'box') {
            if (sh.values !== undefined && !base) s.title = text(sh.values);
        } else if (kind === 'map') {
            const keys = list(sh.keys);
            if (keys.length || !base) s.entries = keys.map((k, j) => ({key: k, value: values[j] ?? ''}));
        } else if (kind === 'graph') {
            if (values.length || !base) s.nodes = values;
            if (sh.edges || !base) s.edges = list(sh.edges).map(e => e.split('-').map(x => x.trim())).filter(e => e.length === 2);
            s.directed = s.directed ?? false;
        } else if (kind === 'value' || kind === 'text') {
            if (sh.values !== undefined || !base) { if (kind === 'value') s.value = text(sh.values ?? '');else s.text = text(sh.values ?? '', 80); }
        } else if (kind === 'trie') {
            // Its words; the trie is built from them (a reused one keeps the lesson's words unless new ones are given).
            if (values.length || !base) { s.words = values;delete s.root; }
        } else if (kind !== 'tree' && kind !== 'group' && kind !== 'box' && (values.length || !base)) s.items = values;
        if (kind === 'heap' && (sh.order === 'max' || sh.order === 'min')) s.order = sh.order;
        items.push(s);
    }
    const ids = new Set(items.map(s => String(s.id)));
    const steps: AnimStep[] = [];
    for (const [i, st] of (out.steps ?? []).slice(0, ANIM_LIMITS.steps).entries()) {
        if (!isObj(st)) continue;
        const say = text(st.say, ANIM_LIMITS.say);
        // `matrix:update`, `stack: push`: the list the model reads names actions by kind; the action is after the colon.
        const op = text(st.action).toLowerCase().replace(/^[a-z_]+\s*:\s*/, '');
        const actions: Action[] = [];
        if (op && op !== 'none') {
            const target = text(st.target);
            const known = (GENERIC as readonly string[]).includes(op) || Object.values(OPERATIONS).some(ops => ops.includes(op));
            if (!known) problems.push(`step ${i + 1}: unknown action "${op}"`);
            else if (!(GENERIC as readonly string[]).includes(op) && !ids.has(target)) problems.push(`step ${i + 1}: "${target}" is not a shape of the scene`);
            else actions.push({op, target, targets: list(st.targets), index: int(st.index), index2: int(st.index2), value: text(st.value), key: text(st.key),
                ...(TONES.includes(st.tone as Tone) ? {tone: st.tone as Tone} : {}), expect: st.expect ? list(st.expect) : null});
        }
        if (!say && !actions.length && !st.go) continue;
        const lines = code ? /^\s*(\d+)\s*(?:[-–]\s*(\d+))?\s*$/.exec(String(st.line ?? '')) : null;
        const mark = ['underline', 'circle', 'point'].includes(String(st.mark ?? '')) ? st.mark as CodeMark : null;
        const line = lines ? {from: Number(lines[1]), to: Number(lines[2] ?? lines[1]), ...(mark ? {mark} : {})} : null;
        steps.push({say, actions, ...(st.speaker ? {speaker: text(st.speaker)} : {}),
            ...(st.save && ID.test(st.save) ? {save: st.save} : {}), ...(st.go && ID.test(st.go) ? {go: st.go} : {}),
            ...(line && line.from >= 1 && line.to >= line.from ? {line} : {})});
    }
    const layout = out.layout === 'row' ? 'row' : 'column';
    // Compact: it shares the screen with the code or the view it explains.
    const coded = !!code && steps.some(s => s.line);
    // The legend (`n: the words; L: a word's length`) goes on the scene, as a diagram's does.
    const legend = String(out.legend ?? '').split(';').map(l => text(l, 120)).filter(l => l.includes(':')).slice(0, 8);
    return {animation: {...(out.title ? {title: text(out.title, 80)} : {}), scene: {layout, gap: 'md', align: 'start', items, ...(legend.length ? {legend} : {})}, steps, ...(coded ? {code} : {})}, problems};
}
