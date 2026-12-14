/**
 * Structural diagrams, the model: the authored JSON (untrusted, often AI-written) checked and normalized into shapes
 * whose every element has a stable address. Layout (layout.ts) and drawing (view.ts) only ever see this model, so
 * nothing authored reaches the page except as text.
 *
 * Addresses: a top-level or grouped shape is its `id`; an element inside it is `id.element`, a field of an element
 * `id.element.field` (a map entry's `key`/`value`, a list node's or box's fields, a matrix cell `m.row.col`). A shape
 * nested in a cell takes that cell's address, so the cell's elements read on from there: `buckets.2.n1`. Elements
 * are named by their own `id`; an array-like element without one is named by its position, and is always reachable
 * by position too (`arr.0`), so a moved element can keep its name while its slot changes.
 *
 * Connections (links, pointers, ranges) have ids of their own, authored or `link-0`, `pointer-0`, `range-0` by
 * position, so each can be referred to (and revealed, in Visual Cue) apart from what it connects.
 */

export const TONES = ['accent', 'good', 'warn', 'bad', 'muted', 'info'] as const;
export type Tone = typeof TONES[number];
export const LINES = ['solid', 'dashed', 'dotted'] as const;
export type Line = typeof LINES[number];
export const ARROWS = ['end', 'start', 'both', 'none'] as const;
export type Arrow = typeof ARROWS[number];
export const SIDES = ['top', 'bottom', 'left', 'right'] as const;
export type Side = typeof SIDES[number];

/** What a cell or node shows: text, a TeX expression, or a whole shape nested in it. */
export type Content = {text: string} | {tex: string} | {shape: Shape};

export interface Item { id: string; content: Content; tone?: Tone; label?: string; fields?: Field[]; }
export interface Field { id: string; name?: string; content: Content; tone?: Tone; }
export interface TNode { id: string; content: Content; tone?: Tone; edge?: string; end?: boolean; children: (TNode | null)[]; }
export interface GNode { id: string; content: Content; tone?: Tone; at?: [number, number]; }
export interface GEdge { id: string; from: string; to: string; label?: string; tone?: Tone; line: Line; directed: boolean; }

/**
 * A decision tree's node: a question whose branches (each labelled with the answer that takes it) lead on, or a leaf
 * naming the approach to choose, its time and space complexity and why; `best` marks the one to pick.
 */
export interface DNode {
    id: string; question?: string; branches: {label: string; node: DNode}[];
    leaf?: {choose: string; time?: string; space?: string; why?: string}; best?: boolean; tone?: Tone;
}

/** A UML sequence diagram's lifeline: an object (a box) or an actor (a stick figure), named `name` (`lim: Limiter`). */
export const SEQ_PARTICIPANTS = ['object', 'actor'] as const;
export interface SeqParticipant { id: string; name: string; type: typeof SEQ_PARTICIPANTS[number]; tone?: Tone; }
/** A message's kind, as UML draws it: a call (solid, filled head), an async signal (solid, open head), a reply
 *  (dashed, open head), or the creation of the receiver (dashed, open head, «create»). */
export const SEQ_MESSAGES = ['sync', 'async', 'return', 'create'] as const;
export type SeqMessageType = typeof SEQ_MESSAGES[number];
/** A combined fragment's operator: alternatives, an option, a loop, parallel parts, a break, a critical region. */
export const SEQ_FRAGMENTS = ['alt', 'opt', 'loop', 'par', 'break', 'critical'] as const;
/** One step of a sequence diagram, in time order: a message, a note (a comment over lifelines), or a fragment. */
export type SeqStep =
    | {t: 'msg'; id: string; from: string; to: string; text: string; type: SeqMessageType; n?: number; tone?: Tone}
    | {t: 'note'; id: string; over: string[]; text: string; tone?: Tone}
    | {t: 'frag'; id: string; op: typeof SEQ_FRAGMENTS[number]; label?: string; steps: SeqStep[]; else: {label?: string; steps: SeqStep[]}[]; tone?: Tone};

interface Common { id: string; label?: string; labelAt?: 'top' | 'left'; note?: string; tone?: Tone; at?: [number, number]; span?: [number, number]; }
export type Shape = Common & (
    | {kind: 'value'; content?: Content}
    | {kind: 'text'; content: Content; size: 'sm' | 'md' | 'lg'}
    | {kind: 'box'; title?: Content; text?: string; shape: 'rect' | 'round' | 'pill' | 'circle'; fields: Field[]; dir: 'row' | 'column'}
    | {kind: 'group'; items: Shape[]; layout: 'row' | 'column' | 'grid'; gap: number; align: 'start' | 'center' | 'end'; frame: boolean; title?: string; columns?: number}
    | {kind: 'array' | 'string' | 'set' | 'stack' | 'queue' | 'deque'; items: Item[]; indices: number | null; dir: 'row' | 'column'}
    | {kind: 'matrix'; rows: Item[][]; rowLabels?: string[]; colLabels?: string[]; indices: boolean}
    | {kind: 'table'; columns: TCol[]; rows: TRow[]; partition: number | null}
    | {kind: 'map'; entries: {id: string; key: Content; value: Content; tone?: Tone}[]; dir: 'row' | 'column'; header: [string, string] | null}
    | {kind: 'list'; items: Item[]; doubly: boolean; head?: string; tail?: string; nil: boolean}
    | {kind: 'tree' | 'heap' | 'trie'; root: TNode | null; binary: boolean}
    | {kind: 'graph'; nodes: GNode[]; edges: GEdge[]; directed: boolean; layout: 'layered' | 'circle' | 'grid' | 'row'; dir: 'down' | 'right'; boxes?: boolean}
    | {kind: 'sequence'; participants: SeqParticipant[]; steps: SeqStep[]}
    | {kind: 'decision'; root: DNode | null}
);
export type Kind = Shape['kind'];
export const KINDS: readonly Kind[] = ['value', 'text', 'box', 'group', 'array', 'string', 'set', 'stack', 'queue', 'deque', 'matrix', 'table', 'map', 'list', 'tree', 'heap', 'trie', 'graph', 'sequence', 'decision'];

/** A database table's column: its name, the key it is (if any), or `more`: a "…" standing for columns not drawn. */
export const COL_KEYS = ['pk', 'fk', 'unique', 'index', 'partition', 'sort'] as const;
export type ColKey = typeof COL_KEYS[number];
export interface TCol { id: string; name: string; key?: ColKey; more?: boolean }
/** A table's row: its cells, one per column (a `more` column's is "…"), or `more`: a "…" row for rows not drawn. */
export interface TRow { id: string; cells: Item[]; tone?: Tone; more?: boolean }
/** "…" (or "...") in a table: rows or columns not drawn, only enough of the table to make the point. */
export const isEllipsis = (v: unknown): boolean => v === '…' || v === '...' || v === '⋮' || (typeof v === 'object' && v !== null && (v as {more?: unknown}).more === true);

/** A link's end: one address, or several (one-to-many, many-to-one). */
export interface Link { id: string; from: string[]; to: string[]; line: Line; arrow: Arrow; label?: string; tone?: Tone; route: 'auto' | 'straight' | 'curved' | 'orthogonal'; fromSide?: Side; toSide?: Side; }
export interface Pointer { id: string; to: string; label: string; side: Side; tone?: Tone; }
export interface Range { id: string; from: string; to: string; label?: string; tone?: Tone; side: Side; style: 'bracket' | 'box' | 'shade'; }
export interface Highlight { targets: string[]; tone: Tone; style: 'fill' | 'outline'; }

export interface Diagram {
    title?: string; caption?: string;
    /** What the symbols in the figure stand for (`n: the words in the list`), as a short key under it. */
    legend?: string[];
    root: Shape & {kind: 'group'};
    links: Link[]; pointers: Pointer[]; ranges: Range[]; highlights: Highlight[];
    /** Visual Cue: what is shown from the start, before anything is revealed (the inputs a problem gives). */
    given: string[];
}

export interface Normalized {
    diagram: Diagram | null;
    /** Every address, and each alias (an element's position) to the address it names. */
    addresses: Map<string, string>;
    /** What was wrong and dropped or clamped; the diagram still draws what was sound. */
    problems: string[];
    /** Each connection's id (a link's, a pointer's, a range's) and the addresses it joins. */
    connections: Map<string, string[]>;
}

export const LIMITS = {depth: 8, elements: 900, text: 160, items: 120};
const ID = /^[A-Za-z0-9_][\w-]*$/;

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T => allowed.includes(v as T) ? v as T : fallback;
const optPick = <T extends string>(v: unknown, allowed: readonly T[]): T | undefined => allowed.includes(v as T) ? v as T : undefined;
/** A name made from a value: what an element without an id is called when its value is a usable name. */
export const slug = (s: string): string => s.trim().replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

class Builder {
    problems: string[] = [];
    addresses = new Map<string, string>();
    private count = 0;

    text(v: unknown, where: string): string {
        let s = v === null ? '∅' : typeof v === 'boolean' ? (v ? 'true' : 'false') : typeof v === 'number' ? (Number.isFinite(v) ? String(v) : '') : typeof v === 'string' ? v : '';
        if (v !== null && v !== undefined && typeof v === 'object') this.problems.push(`${where}: expected text, got an object`);
        if (s.length > LIMITS.text) {this.problems.push(`${where}: text cut to ${LIMITS.text} characters`); s = s.slice(0, LIMITS.text - 1) + '…';}
        return s;
    }
    optText(v: unknown, where: string): string | undefined { return v === undefined || v === null ? undefined : this.text(v, where); }
    tone(v: unknown, where: string): Tone | undefined {
        if (v === undefined) return undefined;
        const t = optPick(v, TONES);
        if (!t) this.problems.push(`${where}: unknown tone ${JSON.stringify(v)}`);
        return t;
    }
    /** One more element; false once the diagram is too big to draw. */
    spend(where: string): boolean {
        if (++this.count <= LIMITS.elements) return true;
        if (this.count === LIMITS.elements + 1) this.problems.push(`${where}: more than ${LIMITS.elements} elements; the rest are left out`);
        return false;
    }
    address(path: string, where: string): void {
        if (this.addresses.has(path) && this.addresses.get(path) === path) this.problems.push(`${where}: "${path}" is used twice`);
        this.addresses.set(path, path);
    }
    alias(alias: string, path: string): void { if (!this.addresses.has(alias)) this.addresses.set(alias, path); }
    id(v: unknown, fallback: string, where: string): string {
        if (v === undefined) return fallback;
        const s = typeof v === 'number' ? String(v) : v;
        if (typeof s === 'string' && ID.test(s)) return s;
        this.problems.push(`${where}: id ${JSON.stringify(v)} is not a name (letters, digits, _ and -)`);
        return fallback;
    }

    /**
     * A database table: `columns` (names, or `{name, key}` with key pk, fk, unique, index, partition or sort; "…" for
     * columns not drawn), `rows` (a list of cells, or `{id, cells, tone}`; "…" for rows not drawn), and optionally
     * `partitionBy`, the column whose values group the rows (else a column keyed `partition`). Rows are `t.row`
     * (their id, else their position), cells `t.row.column` (the column's name when it is one, else its position).
     */
    table(raw: Raw, path: string, depth: number, w: string, common: Common): Shape {
        const cols: TCol[] = [], usedCol = new Set<string>();
        (Array.isArray(raw.columns) ? raw.columns.slice(0, 16) : []).forEach((c, i) => {
            const cw = `${w}.columns[${i}]`;
            if (isEllipsis(c)) { cols.push({id: `more${i}`, name: '…', more: true});return; }
            const o: Raw = isObj(c) ? c : {name: c};
            const name = this.text(o.name ?? '', cw);
            let id = ID.test(name) && !usedCol.has(name) ? name : String(i);
            if (usedCol.has(id)) id = `c${i}`;
            usedCol.add(id);
            const col: TCol = {id, name};
            const key = optPick(o.key, COL_KEYS);
            if (o.key !== undefined && !key) this.problems.push(`${cw}: key is one of ${COL_KEYS.join(', ')}`);
            if (key) col.key = key;
            cols.push(col);
        });
        const usedRow = new Set<string>();
        const rows: TRow[] = (Array.isArray(raw.rows) ? raw.rows.slice(0, 40) : []).flatMap((r, i) => {
            const rw = `${w}.rows[${i}]`;
            if (!this.spend(rw)) return [];
            if (isEllipsis(r)) {
                const id = isObj(r) && typeof r.id === 'string' && ID.test(r.id) ? r.id : `more${i}`;
                return [{id, cells: [], more: true}];
            }
            const o: Raw | null = isObj(r) ? r : null;
            let id = this.id(o?.id, String(i), rw);
            if (usedRow.has(id)) { this.problems.push(`${rw}: "${id}" is used twice`);id = String(i); }
            usedRow.add(id);
            const rp = `${path}.${id}`;
            this.address(rp, rw);this.alias(`${path}.${i}`, rp);
            // A row's cells; `values` read as `cells` (a slip models make).
            const own = o ? o.cells ?? o.values : r;
            const vals = Array.isArray(own) ? own as unknown[] : [];
            let k = 0;
            const cells = cols.map((c, j) => {
                const cp = `${rp}.${c.id}`;
                this.address(cp, rw);if (c.id !== String(j)) this.alias(`${rp}.${j}`, cp);
                return {id: c.id, content: c.more ? {text: '…'} : this.content(vals[k++] ?? '', cp, depth, `${rw}[${k - 1}]`)};
            });
            const row: TRow = {id, cells};
            const tone = this.tone(o?.tone, rw);
            if (tone) row.tone = tone;
            return [row];
        });
        const byName = typeof raw.partitionBy === 'string' ? cols.findIndex(c => c.name === raw.partitionBy) : -1;
        if (typeof raw.partitionBy === 'string' && byName < 0) this.problems.push(`${w}: partitionBy "${raw.partitionBy}" is not a column`);
        const keyed = cols.findIndex(c => c.key === 'partition');
        return {...common, kind: 'table', columns: cols, rows, partition: byName >= 0 ? byName : keyed >= 0 ? keyed : null};
    }

    content(v: unknown, path: string, depth: number, where: string): Content {
        if (isObj(v)) {
            if (typeof v.kind === 'string') {
                const shape = this.shape(v, path, depth + 1, where, true);
                return shape ? {shape} : {text: ''};
            }
            if (typeof v.tex === 'string') return {tex: this.text(v.tex, where)};
            if ('text' in v) return {text: this.text(v.text, where)};
        }
        return {text: this.text(v, where)};
    }

    /** The elements of an array-like shape: scalars, or `{id, value, tone, label}`, or shapes nested in their cells. */
    items(raw: unknown, base: string, depth: number, where: string, withFields = false): Item[] {
        if (raw === undefined) return [];
        if (!Array.isArray(raw)) {this.problems.push(`${where}: expected a list`); return [];}
        if (raw.length > LIMITS.items) this.problems.push(`${where}: ${raw.length} elements; only ${LIMITS.items} are drawn`);
        const out: Item[] = [], used = new Set<string>();
        raw.slice(0, LIMITS.items).forEach((r, i) => {
            const w = `${where}[${i}]`;
            if (!this.spend(w)) return;
            const o = isObj(r) && typeof r.kind !== 'string' ? r : null;
            let id = this.id(o?.id, String(i), w);
            if (used.has(id)) {this.problems.push(`${w}: "${id}" is used twice`); id = String(i);}
            used.add(id);
            const path = `${base}.${id}`;
            this.address(path, w);this.alias(`${base}.${i}`, path);
            const item: Item = {id, content: o ? ('tex' in o ? this.content({tex: o.tex}, path, depth, w) : this.content(o.value ?? '', path, depth, w)) : this.content(r, path, depth, w)};
            const tone = this.tone(o?.tone, w), label = this.optText(o?.label, w);
            if (tone) item.tone = tone;
            if (label !== undefined) item.label = label;
            if (withFields && o?.fields !== undefined) item.fields = this.fields(o.fields, path, depth, w);
            out.push(item);
        });
        return out;
    }

    fields(raw: unknown, base: string, depth: number, where: string): Field[] {
        if (raw === undefined) return [];
        if (!Array.isArray(raw)) {this.problems.push(`${where}.fields: expected a list`); return [];}
        return raw.slice(0, 12).flatMap((r, i) => {
            const w = `${where}.fields[${i}]`;
            if (!this.spend(w)) return [];
            const o: Raw = isObj(r) ? r : {value: r};
            const name = this.optText(o.name, w);
            const id = this.id(o.id, name && ID.test(name) ? name : String(i), w);
            const path = `${base}.${id}`;
            this.address(path, w);this.alias(`${base}.${i}`, path);
            const f: Field = {id, content: this.content(o.value ?? '', path, depth, w)};
            if (name !== undefined) f.name = name;
            const tone = this.tone(o.tone, w);
            if (tone) f.tone = tone;
            return [f];
        });
    }

    tree(raw: unknown, base: string, depth: number, where: string, binary: boolean): TNode | null {
        const used = new Set<string>(), values = new Map<string, number>();
        // A node without an id is named by its value when that value is unique in the tree, by its order otherwise.
        const countValues = (raw: unknown, d: number): void => {
            if (raw === null || raw === undefined || d > 64) return;
            const n: Raw = isObj(raw) ? raw : {value: raw};
            const v = slug(typeof n.value === 'string' || typeof n.value === 'number' ? String(n.value) : '');
            if (v) values.set(v, (values.get(v) ?? 0) + 1);
            const kids = binary && !Array.isArray(n.children) ? [n.left, n.right] : n.children;
            if (Array.isArray(kids)) kids.forEach(k => countValues(k, d + 1));
        };
        countValues(raw, 0);
        let order = 0;
        const walk = (n: unknown, d: number, w: string): TNode | null => {
            if (n === null || n === undefined) return null;
            if (d > 24) {this.problems.push(`${w}: the tree is deeper than 24 levels; the rest is left out`); return null;}
            if (!this.spend(w)) return null;
            const o: Raw = isObj(n) ? n : {value: n};
            const v = slug(typeof o.value === 'string' || typeof o.value === 'number' ? String(o.value) : '');
            let id = this.id(o.id, v && values.get(v) === 1 && ID.test(v) ? v : `n${order}`, w);
            order++;
            if (used.has(id)) {this.problems.push(`${w}: "${id}" is used twice`); id = `n${order - 1}_`;}
            used.add(id);
            const path = `${base}.${id}`;
            this.address(path, w);
            const node: TNode = {id, content: this.content(o.value ?? '', path, depth, w), children: []};
            const tone = this.tone(o.tone, w), edge = this.optText(o.edge, w);
            if (tone) node.tone = tone;
            if (edge !== undefined) node.edge = edge;
            if (o.end === true) node.end = true;
            const kids = binary && !Array.isArray(o.children) ? [o.left ?? null, o.right ?? null] : o.children;
            if (Array.isArray(kids)) {
                if (binary && kids.length > 2) this.problems.push(`${w}: a binary node has at most two children`);
                node.children = kids.slice(0, binary ? 2 : 24).map((k, i) => walk(k, d + 1, `${w}.children[${i}]`));
                if (binary) while (node.children.length < 2) node.children.push(null);
                if (!binary) node.children = node.children.filter(k => k !== null);
            }
            return node;
        };
        return walk(raw, 0, where);
    }

    /** A heap is a complete binary tree read off its array: element i has children 2i+1 and 2i+2. */
    heap(raw: unknown, base: string, depth: number, where: string): TNode | null {
        const items = this.items(raw, base, depth, where);
        const node = (i: number): TNode | null => {
            const it = items[i];
            if (!it) return null;
            const n: TNode = {id: it.id, content: it.content, children: [node(2 * i + 1), node(2 * i + 2)]};
            if (it.tone) n.tone = it.tone;
            if (n.children.every(c => c === null)) n.children = [];
            return n;
        };
        return node(0);
    }

    /** A trie from its words: one node per prefix, named by it (`trie.ca`), the root `trie.root`. */
    trie(raw: Raw, base: string, where: string): TNode | null {
        if (raw.root !== undefined) return this.tree(raw.root, base, 0, `${where}.root`, false);
        const words = Array.isArray(raw.words) ? raw.words.slice(0, 40).map((w, i) => this.text(w, `${where}.words[${i}]`)) : [];
        if (!Array.isArray(raw.words)) this.problems.push(`${where}: a trie needs words or a root`);
        const root: TNode = {id: 'root', content: {text: ''}, children: []};
        this.address(`${base}.root`, where);
        for (const word of words) {
            let at = root, prefix = '';
            for (const ch of [...word].slice(0, 16)) {
                prefix += ch;
                let next = at.children.find(c => c?.edge === ch) as TNode | undefined;
                if (!next) {
                    if (!this.spend(where)) return root;
                    const id = slug(prefix) || `p${this.addresses.size}`;
                    next = {id, content: {text: ch}, edge: ch, children: []};
                    this.address(`${base}.${id}`, where);
                    at.children.push(next);
                }
                at = next;
            }
            at.end = true;
        }
        return root;
    }

    graph(raw: Raw, base: string, depth: number, where: string): Shape & {kind: 'graph'} | null {
        const directed = raw.directed === true;
        const nodes: GNode[] = [], ids = new Set<string>();
        (Array.isArray(raw.nodes) ? raw.nodes.slice(0, LIMITS.items) : []).forEach((r, i) => {
            const w = `${where}.nodes[${i}]`;
            if (!this.spend(w)) return;
            const o: Raw = isObj(r) ? r : {id: r};
            const id = this.id(o.id, String(i), w);
            if (ids.has(id)) {this.problems.push(`${w}: "${id}" is used twice`); return;}
            ids.add(id);
            const path = `${base}.${id}`;
            this.address(path, w);
            const n: GNode = {id, content: this.content(o.label ?? o.value ?? id, path, depth, w)};
            const tone = this.tone(o.tone, w);
            if (tone) n.tone = tone;
            if (Array.isArray(o.at) && o.at.length === 2 && o.at.every(x => typeof x === 'number' && Number.isFinite(x))) n.at = [o.at[0] as number, o.at[1] as number];
            nodes.push(n);
        });
        const edges: GEdge[] = [];
        (Array.isArray(raw.edges) ? raw.edges.slice(0, LIMITS.items * 2) : []).forEach((r, i) => {
            const w = `${where}.edges[${i}]`;
            const o: Raw = Array.isArray(r) ? {from: r[0], to: r[1], weight: r[2]} : isObj(r) ? r : {};
            const from = String(o.from ?? ''), to = String(o.to ?? '');
            if (!ids.has(from) || !ids.has(to)) {this.problems.push(`${w}: ${!ids.has(from) ? from : to} is not a node of the graph`); return;}
            let id = `${from}-${to}`;
            while (edges.some(e => e.id === id)) id += '_';
            this.address(`${base}.${id}`, w);
            const e: GEdge = {id, from, to, line: pick(o.line, LINES, 'solid'), directed: typeof o.directed === 'boolean' ? o.directed : directed};
            const label = this.optText(o.weight ?? o.label, w), tone = this.tone(o.tone, w);
            if (label !== undefined) e.label = label;
            if (tone) e.tone = tone;
            edges.push(e);
        });
        return {id: '', kind: 'graph', nodes, edges, directed, layout: pick(raw.layout, ['layered', 'circle', 'grid', 'row'] as const, nodes.some(n => n.at) ? 'grid' : 'layered'), dir: pick(raw.dir, ['down', 'right'] as const, 'down'),
            ...(raw.shape === 'box' ? {boxes: true} : {})};
    }

    /**
     * A decision tree, top down: `root` is a question {question, branches: [{label, then}]} or a leaf {choose, time,
     * space, why, best}. Each node has an address under the shape's (its own id, else q1, q2, … for questions and
     * l1, l2, … for leaves, in order).
     */
    decision(raw: Raw, base: string, where: string): Shape & {kind: 'decision'} {
        const counters = {q: 0, l: 0};
        const walk = (r: unknown, depth: number, w: string): DNode | null => {
            if (!isObj(r)) {this.problems.push(`${w}: expected a question or a leaf`); return null;}
            if (depth > 8) {this.problems.push(`${w}: the tree is deeper than 8 levels; the rest is left out`); return null;}
            if (!this.spend(w)) return null;
            const isLeaf = r.choose !== undefined || r.leaf !== undefined;
            const k = isLeaf ? 'l' : 'q';
            let id = typeof r.id === 'string' && ID.test(r.id) && !this.addresses.has(`${base}.${r.id}`) ? r.id : '';
            while (!id || this.addresses.has(`${base}.${id}`)) id = `${k}${++counters[k]}`;
            this.address(`${base}.${id}`, w);
            const node: DNode = {id, branches: []};
            const tone = this.tone(r.tone, w);
            if (tone) node.tone = tone;
            if (isLeaf) {
                const o: Raw = isObj(r.leaf) ? {...r, ...r.leaf} : r;
                node.leaf = {choose: this.text(o.choose ?? o.leaf ?? '', w)};
                for (const f of ['time', 'space', 'why'] as const) {const v = this.optText(o[f], w); if (v !== undefined) node.leaf[f] = v;}
                if (o.best === true) node.best = true;
                return node;
            }
            node.question = this.text(r.question ?? r.label ?? '', w);
            (Array.isArray(r.branches) ? r.branches.slice(0, 6) : []).forEach((b, i) => {
                const bw = `${w}.branches[${i}]`;
                if (!isObj(b)) {this.problems.push(`${bw}: expected {label, then}`); return;}
                const child = walk(b.then ?? b.node, depth + 1, `${bw}.then`);
                if (child) node.branches.push({label: this.text(b.label ?? b.answer ?? '', bw), node: child});
            });
            if (!node.branches.length) this.problems.push(`${w}: a question needs branches`);
            return node;
        };
        return {id: '', kind: 'decision', root: raw.root === undefined ? (this.problems.push(`${where}: a decision tree needs a root`), null) : walk(raw.root, 0, `${where}.root`)};
    }

    /**
     * A UML sequence diagram: its `participants` (lifelines, left to right) and its `messages` in time order, each a
     * message {from, to, text, type}, a note {note, over} or a fragment {fragment, label, messages, else}. Every
     * participant, message, note and fragment has an address under the shape's (`seq.lim`, `seq.m3`, `seq.n1`,
     * `seq.f1`); messages are numbered in order (calls and signals, not replies) unless `numbered` is false.
     */
    sequence(raw: Raw, base: string, where: string): Shape & {kind: 'sequence'} {
        const participants: SeqParticipant[] = [], ids = new Set<string>();
        (Array.isArray(raw.participants) ? raw.participants.slice(0, 16) : []).forEach((r, i) => {
            const w = `${where}.participants[${i}]`;
            if (!this.spend(w)) return;
            const o: Raw = isObj(r) ? r : {id: r};
            const id = this.id(o.id, `p${i}`, w);
            if (ids.has(id)) {this.problems.push(`${w}: "${id}" is used twice`); return;}
            ids.add(id);
            this.address(`${base}.${id}`, w);
            const p: SeqParticipant = {id, name: this.text(o.name ?? o.label ?? id, w), type: pick(o.type, SEQ_PARTICIPANTS, 'object')};
            const tone = this.tone(o.tone, w);
            if (tone) p.tone = tone;
            participants.push(p);
        });
        if (!participants.length) this.problems.push(`${where}: a sequence needs participants`);
        const numbered = raw.numbered !== false;
        let n = 0, steps = 0;
        const counters = {m: 0, n: 0, f: 0};
        const own = (v: unknown, k: 'm' | 'n' | 'f', w: string): string => {
            let id = typeof v === 'string' && ID.test(v) && !this.addresses.has(`${base}.${v}`) ? v : '';
            while (!id || this.addresses.has(`${base}.${id}`)) id = `${k}${++counters[k]}`;
            this.address(`${base}.${id}`, w);
            return id;
        };
        const list = (v: unknown, w: string, depth: number): SeqStep[] => {
            const out: SeqStep[] = [];
            (Array.isArray(v) ? v : []).forEach((r, i) => {
                const ww = `${w}[${i}]`;
                if (!isObj(r) || ++steps > LIMITS.items || !this.spend(ww)) return;
                const tone = this.tone(r.tone, ww);
                if (r.fragment !== undefined) {
                    if (depth >= 4) {this.problems.push(`${ww}: fragments nested too deep; left out`); return;}
                    const f: SeqStep = {t: 'frag', id: own(r.id, 'f', ww), op: pick(r.fragment, SEQ_FRAGMENTS, 'opt'), steps: list(r.messages, `${ww}.messages`, depth + 1), else: []};
                    const label = this.optText(r.label, ww);
                    if (label !== undefined) f.label = label;
                    if (tone) f.tone = tone;
                    for (const [k, e] of (Array.isArray(r.else) ? r.else : r.else !== undefined ? [r.else] : []).slice(0, 6).entries()) {
                        if (!isObj(e)) continue;
                        const part: {label?: string; steps: SeqStep[]} = {steps: list(e.messages, `${ww}.else[${k}].messages`, depth + 1)};
                        const l = this.optText(e.label, `${ww}.else[${k}]`);
                        if (l !== undefined) part.label = l;
                        f.else.push(part);
                    }
                    out.push(f);
                } else if (r.note !== undefined) {
                    const over = (Array.isArray(r.over) ? r.over : [r.over]).filter(x => typeof x === 'string' && ids.has(x)).slice(0, 2) as string[];
                    if (!over.length) {this.problems.push(`${ww}: a note needs "over": a participant (or two)`); return;}
                    const note: SeqStep = {t: 'note', id: own(r.id, 'n', ww), over, text: this.text(r.note, ww)};
                    if (tone) note.tone = tone;
                    out.push(note);
                } else {
                    const from = String(r.from ?? ''), to = String(r.to ?? '');
                    if (!ids.has(from) || !ids.has(to)) {this.problems.push(`${ww}: ${!ids.has(from) ? from : to} is not a participant`); return;}
                    const type = pick(r.type, SEQ_MESSAGES, 'sync');
                    const m: SeqStep = {t: 'msg', id: own(r.id, 'm', ww), from, to, type, text: this.text(r.text ?? r.label ?? '', ww)};
                    if (numbered && type !== 'return') m.n = ++n;
                    if (tone) m.tone = tone;
                    out.push(m);
                }
            });
            return out;
        };
        return {id: '', kind: 'sequence', participants, steps: list(raw.messages, `${where}.messages`, 0)};
    }

    /**
     * One shape. `path` is its address: its own id at the top or in a group, the cell's address when nested in one.
     */
    shape(raw: unknown, path: string, depth: number, where: string, nested = false): Shape | null {
        if (!isObj(raw)) {this.problems.push(`${where}: expected a shape object`); return null;}
        if (depth > LIMITS.depth) {this.problems.push(`${where}: nested deeper than ${LIMITS.depth}; left out`); return null;}
        const kind = raw.kind as Kind;
        if (!KINDS.includes(kind)) {this.problems.push(`${where}: unknown kind ${JSON.stringify(raw.kind)}`); return null;}
        if (!this.spend(where)) return null;
        if (!nested) {
            if (raw.id === undefined && kind !== 'group' && kind !== 'text') this.problems.push(`${where}: a ${kind} needs an id`);
            path = this.id(raw.id, path, where);
            this.address(path, where);
        }
        const w = `${where}(${path})`;
        const common: Common = {id: path};
        const label = this.optText(raw.label, w), note = this.optText(raw.note, w), tone = this.tone(raw.tone, w);
        if (label !== undefined) common.label = label;
        if (raw.labelAt === 'left') common.labelAt = 'left';
        if (note !== undefined) common.note = note;
        if (tone) common.tone = tone;
        for (const k of ['at', 'span'] as const) {
            const v = raw[k];
            if (Array.isArray(v) && v.length === 2 && v.every(x => Number.isInteger(x) && (x as number) >= 0 && (x as number) < 64)) common[k] = [v[0] as number, v[1] as number];
        }
        const indices = (v: unknown, dflt: number | null) => v === true ? 0 : typeof v === 'number' && Number.isInteger(v) ? v : v === false ? null : dflt;
        switch (kind) {
            case 'value': return {...common, kind, ...(raw.value !== undefined || raw.tex !== undefined ? {content: this.content(raw.tex !== undefined ? {tex: raw.tex} : raw.value, path, depth, w)} : {})};
            case 'text': return {...common, kind, content: this.content(raw.tex !== undefined ? {tex: raw.tex} : {text: raw.text ?? ''}, path, depth, w), size: pick(raw.size, ['sm', 'md', 'lg'] as const, 'md')};
            case 'box': {
                const box: Shape = {...common, kind, shape: pick(raw.shape, ['rect', 'round', 'pill', 'circle'] as const, 'round'), fields: this.fields(raw.fields, path, depth, w), dir: pick(raw.dir, ['row', 'column'] as const, 'row')};
                if (raw.title !== undefined) box.title = this.content(isObj(raw.title) ? raw.title : {text: raw.title}, path, depth, w);
                const text = this.optText(raw.text, w);
                if (text !== undefined) box.text = text;
                return box;
            }
            case 'group': {
                const items = Array.isArray(raw.items) ? raw.items : [];
                if (!Array.isArray(raw.items)) this.problems.push(`${w}: a group needs items`);
                const g: Shape = {...common, kind, items: items.flatMap((r, i) => {const s = this.shape(r, `${path || 'item'}${i}`, depth + 1, `${w}.items[${i}]`); return s ? [s] : [];}),
                    layout: pick(raw.layout, ['row', 'column', 'grid'] as const, items.some(r => isObj(r) && Array.isArray(r.at)) ? 'grid' : 'column'),
                    gap: pick(raw.gap, ['sm', 'md', 'lg'] as const, 'md') === 'sm' ? 12 : raw.gap === 'lg' ? 44 : 26,
                    align: pick(raw.align, ['start', 'center', 'end'] as const, 'center'), frame: raw.frame === true};
                const title = this.optText(raw.title, w);
                if (title !== undefined) g.title = title;
                if (typeof raw.columns === 'number' && Number.isInteger(raw.columns) && raw.columns > 0) g.columns = Math.min(raw.columns, 12);
                return g;
            }
            case 'string': {
                const chars = typeof raw.text === 'string' ? [...raw.text].slice(0, LIMITS.items) : null;
                return {...common, kind, items: this.items(chars ?? raw.items, path, depth, w), indices: indices(raw.indices, 0), dir: 'row'};
            }
            case 'array': case 'set': case 'stack': case 'queue': case 'deque':
                return {...common, kind, items: this.items(raw.items, path, depth, w), indices: indices(raw.indices, kind === 'array' ? 0 : null), dir: pick(raw.dir, ['row', 'column'] as const, kind === 'stack' ? 'column' : 'row')};
            case 'matrix': {
                const rows = Array.isArray(raw.rows) ? raw.rows.slice(0, 24) : [];
                const m: Shape = {...common, kind, rows: rows.map((row, r) => {
                    this.address(`${path}.${r}`, w);
                    return (Array.isArray(row) ? row.slice(0, 24) : []).map((cell, c) => {
                        const cp = `${path}.${r}.${c}`;
                        this.address(cp, w);this.spend(w);
                        const o = isObj(cell) && typeof cell.kind !== 'string' ? cell : null;
                        const it: Item = {id: String(c), content: this.content(o ? o.value ?? '' : cell, cp, depth, `${w}.rows[${r}][${c}]`)};
                        const t = this.tone(o?.tone, w);
                        if (t) it.tone = t;
                        return it;
                    });
                }), indices: raw.indices !== false};
                for (const k of ['rowLabels', 'colLabels'] as const) if (Array.isArray(raw[k])) m[k] = (raw[k] as unknown[]).slice(0, 24).map((x, i) => this.text(x, `${w}.${k}[${i}]`));
                return m;
            }
            case 'table': return this.table(raw, path, depth, w, common);
            case 'map': {
                const used = new Set<string>();
                const list = Array.isArray(raw.entries) ? raw.entries : isObj(raw.entries) ? Object.entries(raw.entries).map(([key, value]) => ({key, value})) : [];
                if (raw.entries !== undefined && !list.length && !Array.isArray(raw.entries)) this.problems.push(`${w}: entries should be a list of {key, value}`);
                return {...common, kind, entries: list.slice(0, LIMITS.items).flatMap((r, i) => {
                    const ew = `${w}.entries[${i}]`;
                    if (!this.spend(ew)) return [];
                    const o: Raw = isObj(r) ? r : {key: r};
                    const keyText = typeof o.key === 'string' || typeof o.key === 'number' ? slug(String(o.key)) : '';
                    let id = this.id(o.id, keyText && ID.test(keyText) && !used.has(keyText) ? keyText : String(i), ew);
                    if (used.has(id)) {this.problems.push(`${ew}: "${id}" is used twice`); id = `${i}`;}
                    used.add(id);
                    const ep = `${path}.${id}`;
                    this.address(ep, ew);this.alias(`${path}.${i}`, ep);this.address(`${ep}.key`, ew);this.address(`${ep}.value`, ew);
                    const e = {id, key: this.content(o.key ?? '', `${ep}.key`, depth, ew), value: this.content(o.value ?? '', `${ep}.value`, depth, ew)} as {id: string; key: Content; value: Content; tone?: Tone};
                    const t = this.tone(o.tone, ew);
                    if (t) e.tone = t;
                    return [e];
                }), dir: pick(raw.dir, ['row', 'column'] as const, 'column'),
                    header: raw.header === false ? null : Array.isArray(raw.header) && raw.header.length === 2 ? [this.text(raw.header[0], w), this.text(raw.header[1], w)] : ['key', 'value']};
            }
            case 'list': {
                const l: Shape = {...common, kind, items: this.items(raw.items ?? raw.nodes, path, depth, w, true), doubly: raw.doubly === true, nil: raw.null !== false};
                for (const k of ['head', 'tail'] as const) {
                    const v = raw[k];
                    if (v === true || v === undefined && raw.doubly === true) l[k] = k;
                    else if (typeof v === 'string') l[k] = this.text(v, w);
                }
                return l;
            }
            case 'tree': return {...common, kind, root: this.tree(raw.root, path, depth, `${w}.root`, raw.binary === true), binary: raw.binary === true};
            case 'heap': return {...common, kind, root: this.heap(raw.items, path, depth, w), binary: true};
            case 'trie': return {...common, kind, root: this.trie(raw, path, w), binary: false};
            case 'graph': {
                const g = this.graph(raw, path, depth, w);
                return g ? {...g, ...common} : null;
            }
            case 'sequence': return {...this.sequence(raw, path, w), ...common};
            case 'decision': return {...this.decision(raw, path, w), ...common};
        }
    }

    ends(v: unknown, where: string): string[] {
        const list = Array.isArray(v) ? v : [v];
        const out: string[] = [];
        for (const x of list.slice(0, 24)) {
            const p = typeof x === 'string' ? this.addresses.get(x) : undefined;
            if (p) out.push(p);
            else this.problems.push(`${where}: ${JSON.stringify(x)} is not an address in this diagram`);
        }
        return out;
    }
}

/** Check and normalize authored structure JSON. Never throws: what is unsound is dropped and listed in `problems`. */
export function normalizeDiagram(raw: unknown): Normalized {
    const b = new Builder();
    if (!isObj(raw)) return {diagram: null, addresses: b.addresses, problems: ['the structure is not an object'], connections: new Map()};
    const items = Array.isArray(raw.items) ? raw.items : [];
    if (!items.length) b.problems.push('the structure has no items');
    const root = b.shape({kind: 'group', items, layout: raw.layout, gap: raw.gap ?? 'lg', align: raw.align, columns: raw.columns}, '', 0, 'items', true) as Shape & {kind: 'group'};
    const diagram: Diagram = {root, links: [], pointers: [], ranges: [], highlights: [], given: []};
    const connections = new Map<string, string[]>();
    /** A connection's id: its own when it names something new, else its kind and position. */
    const connectionId = (v: unknown, kind: string, i: number, where: string): string => {
        let id = v === undefined ? '' : b.id(v, '', where);
        if (id && (b.addresses.has(id) || connections.has(id))) {b.problems.push(`${where}: "${id}" is used twice`); id = '';}
        if (!id) {id = `${kind}-${i}`; for (let k = 1; b.addresses.has(id) || connections.has(id); k++) id = `${kind}-${i}-${k}`;}
        return id;
    };
    const title = b.optText(raw.title, 'title'), caption = b.optText(raw.caption, 'caption');
    if (title !== undefined) diagram.title = title;
    if (caption !== undefined) diagram.caption = caption;
    // The legend: a list of "symbol: meaning" lines, or an object of symbol → meaning.
    const legend = Array.isArray(raw.legend) ? raw.legend.map((v, i) => b.optText(v, `legend[${i}]`))
        : isObj(raw.legend) ? Object.entries(raw.legend).map(([k, v]) => { const m = b.optText(v, `legend.${k}`); return m === undefined ? undefined : `${k}: ${m}`; })
        : (raw.legend !== undefined && b.problems.push('legend: expected a list'), []);
    const keys = legend.filter((v): v is string => !!v && !!v.trim()).slice(0, 12);
    if (keys.length) diagram.legend = keys;
    const list = (k: string): Raw[] => {
        const v = raw[k];
        if (v === undefined) return [];
        if (!Array.isArray(v)) {b.problems.push(`${k}: expected a list`); return [];}
        if (v.length > 200) b.problems.push(`${k}: only the first 200 are drawn`);
        return v.slice(0, 200).filter((x, i) => isObj(x) || (b.problems.push(`${k}[${i}]: expected an object`), false)) as Raw[];
    };
    list('links').forEach((o, i) => {
        const w = `links[${i}]`;
        const from = b.ends(o.from, `${w}.from`), to = b.ends(o.to, `${w}.to`);
        if (!from.length || !to.length) return;
        const link: Link = {id: connectionId(o.id, 'link', i, w), from, to, line: pick(o.line, LINES, 'solid'), arrow: pick(o.arrow, ARROWS, 'end'), route: pick(o.route, ['auto', 'straight', 'curved', 'orthogonal'] as const, 'auto')};
        const label = b.optText(o.label, w), tone = b.tone(o.tone, w), fs = optPick(o.fromSide, SIDES), ts = optPick(o.toSide, SIDES);
        if (label !== undefined) link.label = label;
        if (tone) link.tone = tone;
        if (fs) link.fromSide = fs;
        if (ts) link.toSide = ts;
        connections.set(link.id, [...from, ...to]);
        diagram.links.push(link);
    });
    list('pointers').forEach((o, i) => {
        const w = `pointers[${i}]`, [to] = b.ends(o.to, `${w}.to`);
        if (!to) return;
        const p: Pointer = {id: connectionId(o.id, 'pointer', i, w), to, label: b.text(o.label ?? '', w), side: pick(o.side, SIDES, 'top')};
        const tone = b.tone(o.tone, w);
        if (tone) p.tone = tone;
        connections.set(p.id, [to]);
        diagram.pointers.push(p);
    });
    list('ranges').forEach((o, i) => {
        const w = `ranges[${i}]`, [from] = b.ends(o.from, `${w}.from`), [to] = b.ends(o.to ?? o.from, `${w}.to`);
        if (!from || !to) return;
        const r: Range = {id: connectionId(o.id, 'range', i, w), from, to, side: pick(o.side, SIDES, 'bottom'), style: pick(o.style, ['bracket', 'box', 'shade'] as const, 'bracket')};
        const label = b.optText(o.label, w), tone = b.tone(o.tone, w);
        if (label !== undefined) r.label = label;
        if (tone) r.tone = tone;
        connections.set(r.id, [from, to]);
        diagram.ranges.push(r);
    });
    list('highlights').forEach((o, i) => {
        const w = `highlights[${i}]`, targets = b.ends(o.targets ?? o.target, `${w}.targets`);
        if (targets.length) diagram.highlights.push({targets, tone: pick(o.tone, TONES, 'accent'), style: pick(o.style, ['fill', 'outline'] as const, 'fill')});
    });
    if (raw.given !== undefined) {
        const given = Array.isArray(raw.given) ? raw.given : [raw.given];
        for (const g of given.slice(0, 200)) {
            const id = typeof g === 'string' ? b.addresses.get(g) ?? (connections.has(g) ? g : undefined) : undefined;
            if (id) diagram.given.push(id);
            else b.problems.push(`given: ${JSON.stringify(g)} is not an element of this diagram`);
        }
    }
    return {diagram, addresses: b.addresses, problems: b.problems, connections};
}

/** Every address in the diagram (aliases left out). */
export const addressesOf = (n: Normalized): string[] => [...n.addresses].filter(([k, v]) => k === v).map(([k]) => k);
/** What can be referred to on its own, and so revealed (Visual Cue): every address, and every connection. */
export const elementIds = (n: Normalized): string[] => [...addressesOf(n), ...n.connections.keys()];
