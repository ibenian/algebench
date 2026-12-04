/**
 * Structural diagrams, the layout: a normalized diagram (model.ts) turned into positioned primitives — rects,
 * circles, text, paths — each element's outline kept under its address for links and highlights. Pure and
 * deterministic: the same diagram and the same text measure give the same picture, so it can be tested without a DOM
 * and, later, two states of one diagram can be matched element by element (every primitive carries its address).
 *
 * Geometry is the engine's: authors say what is next to what, never where. Sizes follow content.
 *
 * Every primitive also says whose it is (`own`, else the element it outlines, `id`): the element, connection or
 * shape it is drawn for. That is what disclosure (disclosure.ts, Visual Cue) shows and hides, piece by piece, over
 * one fixed layout: nothing moves when an element appears.
 */
import type {Content, Diagram, Field, GEdge, GNode, Item, Shape, Side, TNode, Tone, TRow} from './model.js';
import {type Anchor, type Pt, type Rect, boundaryPoint, center, contains, dist, inflate, overlaps, union} from './geometry.js';
import {routeLinks} from './route.js';

export type PathKind = 'line' | 'round' | 'cubic' | 'quad' | 'closed';
export type Prim = (
    | {t: 'rect'; x: number; y: number; w: number; h: number; r: number; cls: string; id?: string}
    | {t: 'circle'; cx: number; cy: number; r: number; cls: string; id?: string}
    | {t: 'text'; x: number; y: number; text: string; size: number; cls: string; anchor: 'start' | 'middle' | 'end'; id?: string}
    | {t: 'math'; x: number; y: number; w: number; h: number; tex: string; size: number; cls: string; id?: undefined}
    | {t: 'path'; pts: Pt[]; kind: PathKind; cls: string; id?: string}
) & {
    /** Whose it is, for disclosure: an element's address, possibly with a `#part` (`seen#label`, `a.0#index`), a
     *  connection's id, or a structural join (`t.5#edge`, see `Layout.joins`). Unset: the element it outlines. */
    own?: string;
};

/** Whose a primitive is (see `Prim.own`); '' is the diagram's own, always shown. */
export const ownerOf = (p: Prim): string => p.own ?? p.id ?? '';
/** Claims what isn't claimed yet, from `from` on: the primitives just drawn for `own`. */
function stamp(prims: Prim[], own: string, from = 0): void {
    for (let i = from; i < prims.length; i++) {const p = prims[i]!; if (p.own === undefined && !p.id) p.own = own;}
}
/** Claims them all, from `from` on, whatever claimed them before. */
function claim(prims: Prim[], own: string, from = 0): void {
    for (let i = from; i < prims.length; i++) prims[i]!.own = own;
}

/** Something a link or label must not pass through, and whose it is (links never avoid their own ends). */
export interface Obstacle extends Rect { owner: string; }

export interface Measure {
    /** The width of `text` at `size` px in the diagram's font. */
    text(text: string, size: number): number;
    /** A TeX expression's size, when it can be typeset; text measure otherwise. */
    tex?(tex: string, size: number): {w: number; h: number};
}
/** A measure for where there is no font to ask (tests, a server): an average glyph width. */
export const estimateMeasure: Measure = {text: (s, size) => [...s].length * size * 0.56};

export interface Layout {
    w: number; h: number; prims: Prim[]; anchors: Map<string, Anchor>;
    /** The structural joins drawn between two elements (a tree's edge, a list's next arrow), by their `own`: shown
     *  only with both ends. */
    joins: Map<string, [string, string]>;
}

const CELL = 34, GAP = 5, FONT = 13, SMALL = 11, LABEL_GAP = 6;
const toneCls = (t?: Tone) => t ? ` tone-${t}` : '';

/** A laid-out piece in its own coordinates, origin top-left; `add` places one piece inside another. */
class Laid {
    w = 0; h = 0;
    prims: Prim[] = [];
    anchors = new Map<string, Anchor>();
    obstacles: Obstacle[] = [];
    add(o: Laid, dx: number, dy: number): this {
        for (const p of o.prims) this.prims.push(shiftPrim(p, dx, dy));
        for (const [k, a] of o.anchors) this.anchors.set(k, {...a, x: a.x + dx, y: a.y + dy});
        for (const b of o.obstacles) this.obstacles.push({...b, x: b.x + dx, y: b.y + dy});
        this.w = Math.max(this.w, dx + o.w);this.h = Math.max(this.h, dy + o.h);
        return this;
    }
    /** Grow to hold everything drawn, including what reaches past the origin, its text measured as the layout measured
     *  it (an estimate wider than the real text would widen a framed group on one side only). */
    fit(measure: Measure = estimateMeasure): this {
        const b = primBounds(this.prims, measure);
        if (b) {this.w = Math.max(this.w, b.x + b.w);this.h = Math.max(this.h, b.y + b.h);}
        return this;
    }
}

function shiftPrim(p: Prim, dx: number, dy: number): Prim {
    switch (p.t) {
        case 'circle': return {...p, cx: p.cx + dx, cy: p.cy + dy};
        case 'path': return {...p, pts: p.pts.map(q => ({x: q.x + dx, y: q.y + dy}))};
        default: return {...p, x: p.x + dx, y: p.y + dy};
    }
}

export function primBounds(prims: Prim[], measure: Measure = estimateMeasure): Rect | null {
    let b: Rect | null = null;
    for (const p of prims) {
        if (p.t === 'circle') b = union(b, {x: p.cx - p.r, y: p.cy - p.r, w: 2 * p.r, h: 2 * p.r});
        else if (p.t === 'path') for (const q of p.pts) b = union(b, {x: q.x, y: q.y, w: 0, h: 0});
        else if (p.t === 'text') {
            const w = measure.text(p.text, p.size), x = p.anchor === 'middle' ? p.x - w / 2 : p.anchor === 'end' ? p.x - w : p.x;
            b = union(b, {x, y: p.y - p.size * 0.65, w, h: p.size * 1.3});
        } else b = union(b, p);
    }
    return b;
}

/** How far a shape's ranges and pointers reach past each of its sides. */
type Margins = {top: number; bottom: number; left: number; right: number};
/** The anchor of a shape's whole box (its label and note too), kept while laying out and dropped from the result. */
const BOX = '#box';

class Engine {
    readonly m: Measure;
    readonly joins = new Map<string, [string, string]>();
    readonly margins: Map<string, Margins>;
    constructor(m: Measure, margins = new Map<string, Margins>()) {this.m = m;this.margins = margins;}

    textBox(text: string, size: number, cls: string, owner: string, anchor: 'start' | 'middle' | 'end' = 'middle'): Laid {
        const l = new Laid();
        l.w = this.m.text(text, size);l.h = Math.round(size * 1.35);
        if (!text) return l;
        l.prims.push({t: 'text', x: anchor === 'middle' ? l.w / 2 : anchor === 'end' ? l.w : 0, y: l.h / 2, text, size, cls, anchor, own: owner});
        l.obstacles.push({x: 0, y: 0, w: l.w, h: l.h, owner});
        return l;
    }

    /** What a cell shows, centered on its own box: text, typeset TeX, or a nested shape. */
    content(c: Content, path: string, size = FONT, cls = 'sv-value'): Laid {
        if ('shape' in c) return this.shape(c.shape);
        if ('tex' in c) {
            const {w, h} = this.m.tex?.(c.tex, size) ?? {w: this.m.text(c.tex, size), h: size * 1.35};
            const l = new Laid();
            l.w = w;l.h = h;
            l.prims.push({t: 'math', x: 0, y: 0, w, h, tex: c.tex, size, cls, own: path});
            l.obstacles.push({x: 0, y: 0, w, h, owner: path});
            return l;
        }
        return this.textBox(c.text, size, cls, path);
    }

    /** A cell: a rect named `path` with its content centered in it. */
    cell(inner: Laid, w: number, h: number, path: string, cls: string, tone?: Tone, r = 5): Laid {
        const l = new Laid();
        l.w = w;l.h = h;
        l.prims.push({t: 'rect', x: 0, y: 0, w, h, r, cls: cls + toneCls(tone), id: path});
        l.anchors.set(path, {x: 0, y: 0, w, h});
        l.obstacles.push({x: 0, y: 0, w, h, owner: path});
        return l.add(inner, (w - inner.w) / 2, (h - inner.h) / 2);
    }

    /** A shape with its label above it and its note below; its address names the body alone. Whatever it draws that
     *  no element of it claimed is the shape's own (its frame, its dividers, its marks). */
    shape(s: Shape): Laid {
        let l = this.labelled(s);
        stamp(l.prims, s.id);
        if (!s.id) return l;
        l.anchors.set(`${s.id}${BOX}`, {x: 0, y: 0, w: l.w, h: l.h});
        // Room on the sides where the diagram's ranges and pointers reach past this shape, so its neighbours keep clear.
        const m = this.margins.get(s.id);
        if (m && (m.top || m.bottom || m.left || m.right)) {
            const padded = new Laid().add(l, m.left, m.top);
            padded.w = l.w + m.left + m.right;padded.h = l.h + m.top + m.bottom;
            l = padded;
        }
        return l;
    }

    labelled(s: Shape): Laid {
        const body = this.body(s);
        if (!body.anchors.has(s.id) && s.id) body.anchors.set(s.id, {x: 0, y: 0, w: body.w, h: body.h});
        // A value names itself to its left; a map carries its name as its table's title.
        if ((s.kind === 'map' || s.kind === 'table') && s.label !== undefined) s = {...s, label: undefined} as Shape;
        if (s.label === undefined && s.note === undefined || s.kind === 'value') return body;
        const l = new Laid();
        if (s.labelAt === 'left' && s.label !== undefined) {
            // Beside the shape, level with its first row of elements (not with indices or marks under it).
            const label = this.textBox(s.label, 12, 'sv-label', `${s.id}#label`);
            const first = [...body.anchors].find(([k]) => k.startsWith(`${s.id}.`))?.[1] ?? {y: 0, h: body.h};
            const dy = first.y + first.h / 2 - label.h / 2;
            l.add(label, 0, Math.max(0, dy));
            l.add(body, label.w + 10, Math.max(0, -dy));
            if (s.note !== undefined) {const note = this.textBox(s.note, SMALL, 'sv-note', `${s.id}#note`); l.add(note, label.w + 10 + (body.w - note.w) / 2, Math.max(0, -dy) + body.h + LABEL_GAP);}
            return l.fit(this.m);
        }
        const label = s.label !== undefined ? this.textBox(s.label, 12, 'sv-label', `${s.id}#label`) : null;
        const note = s.note !== undefined ? this.textBox(s.note, SMALL, 'sv-note', `${s.id}#note`) : null;
        const w = Math.max(body.w, label?.w ?? 0, note?.w ?? 0);
        let y = 0;
        if (label) {l.add(label, (w - label.w) / 2, 0);y = label.h + LABEL_GAP;}
        l.add(body, (w - body.w) / 2, y);y += body.h;
        if (note) l.add(note, (w - note.w) / 2, y + LABEL_GAP);
        l.w = w;
        return l.fit(this.m);
    }

    body(s: Shape): Laid {
        switch (s.kind) {
            case 'value': return this.value(s);
            case 'text': return this.content(s.content, s.id, s.size === 'sm' ? SMALL : s.size === 'lg' ? 16 : FONT, `sv-text sv-text-${s.size}${toneCls(s.tone)}`);
            case 'box': return this.box(s);
            case 'group': return this.group(s);
            case 'array': case 'string': return this.cells(s.items, s.id, s.dir, s.indices, s.kind === 'string' ? 'sv-cell sv-char' : 'sv-cell', s.tone);
            case 'set': return this.set(s.items, s.id, s.tone);
            case 'stack': return this.stack(s.items, s.id, s.tone);
            case 'queue': case 'deque': return this.queue(s.items, s.id, s.kind === 'deque', s.tone);
            case 'matrix': return this.matrix(s);
            case 'map': return this.map(s);
            case 'table': return this.table(s);
            case 'list': return this.list(s);
            case 'tree': case 'heap': case 'trie': return this.tree(s.root, s.id, s.binary, s.kind === 'trie');
            case 'graph': return this.graph(s.nodes, s.edges, s.id, s.layout, s.dir);
        }
    }

    value(s: Shape & {kind: 'value'}): Laid {
        const l = new Laid();
        const inner = s.content ? this.content(s.content, s.id) : new Laid();
        const cell = this.cell(inner, Math.max(CELL, inner.w + 18), Math.max(CELL, inner.h + 14), s.id, 'sv-cell', s.tone);
        let x = 0;
        if (s.label !== undefined) {
            const name = this.textBox(s.label, FONT, 'sv-name', `${s.id}#label`);
            l.add(name, 0, (cell.h - name.h) / 2);x = name.w + 8;
        }
        l.add(cell, x, 0);
        if (s.note !== undefined) {const note = this.textBox(s.note, SMALL, 'sv-note', `${s.id}#note`); l.add(note, x + (cell.w - note.w) / 2, cell.h + LABEL_GAP);}
        return l;
    }

    /** Compartments side by side (or stacked), each a field named by its address with its name small above it. */
    fields(fields: Field[], base: string, dir: 'row' | 'column', names = true): Laid {
        const l = new Laid();
        const inner = fields.map(f => this.content(f.content, `${base}.${f.id}`));
        const nameBoxes = fields.map(f => f.name !== undefined && names ? this.textBox(f.name, 9.5, 'sv-field-name', `${base}.${f.id}`) : null);
        const hasNames = nameBoxes.some(Boolean);
        const h = Math.max(CELL, ...inner.map(i => i.h + 14)) + (hasNames ? 10 : 0);
        const cw = inner.map((i, k) => Math.max(32, i.w + 18, (nameBoxes[k]?.w ?? 0) + 12));
        const uniform = dir === 'column' ? Math.max(0, ...cw) : 0;
        let at = 0;
        fields.forEach((f, k) => {
            const w = uniform || cw[k]!, path = `${base}.${f.id}`;
            const c = new Laid();
            c.w = w;c.h = h;
            c.prims.push({t: 'rect', x: 0, y: 0, w, h, r: 3, cls: 'sv-field' + toneCls(f.tone), id: path});
            c.anchors.set(path, {x: 0, y: 0, w, h});
            c.obstacles.push({x: 0, y: 0, w, h, owner: path});
            const nb = nameBoxes[k];
            if (nb) c.add(nb, (w - nb.w) / 2, 3);
            c.add(inner[k]!, (w - inner[k]!.w) / 2, (hasNames ? 8 : 0) + (h - (hasNames ? 8 : 0) - inner[k]!.h) / 2);
            if (dir === 'row') {l.add(c, at, 0);at += w;}
            else {l.add(c, 0, at);at += h;}
        });
        return l;
    }

    box(s: Shape & {kind: 'box'}): Laid {
        const l = new Laid();
        const title = s.title ? this.content(s.title, s.id, FONT, 'sv-box-title') : null;
        const text = s.text !== undefined ? this.textBox(s.text, 11.5, 'sv-box-text', s.id) : null;
        const fields = s.fields.length ? this.fields(s.fields, s.id, s.dir) : null;
        const pad = 14;
        const w0 = Math.max(title?.w ?? 0, text?.w ?? 0, fields?.w ?? 0) + 2 * pad;
        const h0 = 10 + (title?.h ?? 0) + (text ? text.h + 2 : 0) + (fields ? fields.h + (title || text ? 8 : 0) : 0) + 10;
        let w = Math.max(56, w0), h = Math.max(CELL + 6, h0);
        if (s.shape === 'circle') w = h = Math.max(w, h) - pad;
        const r = s.shape === 'circle' ? w / 2 : s.shape === 'pill' ? h / 2 : s.shape === 'rect' ? 2 : 8;
        l.w = w;l.h = h;
        if (s.shape === 'circle') l.prims.push({t: 'circle', cx: w / 2, cy: h / 2, r: w / 2, cls: 'sv-box' + toneCls(s.tone), id: s.id});
        else l.prims.push({t: 'rect', x: 0, y: 0, w, h, r, cls: 'sv-box' + toneCls(s.tone), id: s.id});
        l.anchors.set(s.id, {x: 0, y: 0, w, h, round: s.shape === 'circle'});
        l.obstacles.push({x: 0, y: 0, w, h, owner: s.id});
        let y = (h - (h0 - 20)) / 2;
        if (title) {l.add(title, (w - title.w) / 2, y);y += title.h;}
        if (text) {l.add(text, (w - text.w) / 2, y + 2);y += text.h + 2;}
        if (fields) l.add(fields, (w - fields.w) / 2, y + (title || text ? 8 : 0));
        return l;
    }

    group(s: Shape & {kind: 'group'}): Laid {
        const kids = s.items.map(k => this.shape(k));
        const inner = new Laid();
        const offset = (size: number, room: number) => s.align === 'start' ? 0 : s.align === 'end' ? room - size : (room - size) / 2;
        if (s.layout === 'grid') {
            const cols = s.columns ?? Math.max(1, ...s.items.map(k => (k.at?.[0] ?? 0) + 1));
            const places: [number, number][] = [];
            const taken = new Set<string>();
            let flow = 0;
            s.items.forEach(k => {
                let at = k.at;
                if (!at) {while (taken.has(`${flow % cols},${Math.floor(flow / cols)}`)) flow++; at = [flow % cols, Math.floor(flow / cols)];}
                taken.add(`${at[0]},${at[1]}`);places.push(at);
            });
            const nc = Math.max(1, ...places.map(([c], i) => c + (s.items[i]!.span?.[0] ?? 1)));
            const nr = Math.max(1, ...places.map(([, r], i) => r + (s.items[i]!.span?.[1] ?? 1)));
            const cw = new Array<number>(nc).fill(0), rh = new Array<number>(nr).fill(0);
            kids.forEach((k, i) => {
                const [c, r] = places[i]!, [sc, sr] = s.items[i]!.span ?? [1, 1];
                if (sc === 1) cw[c] = Math.max(cw[c]!, k.w);
                if (sr === 1) rh[r] = Math.max(rh[r]!, k.h);
            });
            const xs = cw.map((_, i) => cw.slice(0, i).reduce((a, b) => a + b + s.gap, 0));
            const ys = rh.map((_, i) => rh.slice(0, i).reduce((a, b) => a + b + s.gap * 1.3, 0));
            kids.forEach((k, i) => {
                const [c, r] = places[i]!, [sc, sr] = s.items[i]!.span ?? [1, 1];
                const roomW = xs[Math.min(nc - 1, c + sc - 1)]! + cw[Math.min(nc - 1, c + sc - 1)]! - xs[c]!;
                const roomH = ys[Math.min(nr - 1, r + sr - 1)]! + rh[Math.min(nr - 1, r + sr - 1)]! - ys[r]!;
                inner.add(k, xs[c]! + (roomW - k.w) / 2, ys[r]! + offset(k.h, roomH));
            });
        } else if (s.layout === 'row') {
            const h = Math.max(0, ...kids.map(k => k.h));
            let x = 0;
            for (const k of kids) {inner.add(k, x, offset(k.h, h));x += k.w + s.gap;}
        } else {
            const w = Math.max(0, ...kids.map(k => k.w));
            let y = 0;
            for (const k of kids) {inner.add(k, offset(k.w, w), y);y += k.h + s.gap;}
        }
        inner.fit(this.m);
        if (!s.frame) return inner;
        const l = new Laid(), pad = 14;
        const title = s.title !== undefined ? this.textBox(s.title, 11.5, 'sv-frame-title', `${s.id}#title`) : null;
        const top = title ? title.h + 10 : pad;
        l.w = Math.max(inner.w, title?.w ?? 0) + 2 * pad;l.h = inner.h + top + pad;
        l.prims.push({t: 'rect', x: 0, y: 0, w: l.w, h: l.h, r: 10, cls: 'sv-frame' + toneCls(s.tone), id: s.id});
        l.anchors.set(s.id, {x: 0, y: 0, w: l.w, h: l.h});
        if (title) l.add(title, pad - 2, 6);
        return l.add(inner, (l.w - inner.w) / 2, top);
    }

    /** Uniform cells in a row or column, positions under (or beside) them. */
    cells(items: Item[], base: string, dir: 'row' | 'column', indices: number | null, cls: string, tone?: Tone, gap = GAP): Laid {
        const l = new Laid();
        if (!items.length) {
            const empty = this.cell(this.textBox('empty', SMALL, 'sv-empty', base), 64, CELL, `${base}#empty`, 'sv-cell sv-placeholder');
            return l.add(empty, 0, 0);
        }
        const inner = items.map(it => this.content(it.content, `${base}.${it.id}`));
        const nested = items.some(it => 'shape' in it.content);
        const W = Math.max(CELL, ...inner.map(i => i.w + 18)), H = Math.max(CELL, ...inner.map(i => i.h + 14));
        const labels = items.map(it => it.label !== undefined ? this.textBox(it.label, 10.5, 'sv-cell-label', `${base}.${it.id}#label`) : null);
        const top = dir === 'row' && labels.some(Boolean) ? 16 : 0;
        let at = 0;
        items.forEach((it, i) => {
            const w = dir === 'row' && nested ? Math.max(CELL, inner[i]!.w + 18) : W;
            const h = dir === 'column' && nested ? Math.max(CELL, inner[i]!.h + 14) : H;
            const c = this.cell(inner[i]!, w, h, `${base}.${it.id}`, cls, it.tone ?? tone);
            const x = dir === 'row' ? at : 0, y = dir === 'row' ? top : at;
            l.add(c, x, y);
            const lb = labels[i];
            if (lb) dir === 'row' ? l.add(lb, x + (w - lb.w) / 2, 0) : l.add(lb, x + w + 6, y + (h - lb.h) / 2);
            if (indices !== null) {
                const ix = this.textBox(String(indices + i), 10, 'sv-index', `${base}.${it.id}#index`);
                if (dir === 'row') l.add(ix, x + (w - ix.w) / 2, y + h + 3);
                else l.add(ix, -ix.w - 7, y + (h - ix.h) / 2);
            }
            at += (dir === 'row' ? w : h) + gap;
        });
        return normalize(l, this.m);
    }

    set(items: Item[], base: string, tone?: Tone): Laid {
        const l = new Laid(), pad = 9, per = 6;
        const chips = items.map(it => {
            const inner = this.content(it.content, `${base}.${it.id}`);
            return this.cell(inner, Math.max(CELL, inner.w + 20), CELL - 4, `${base}.${it.id}`, 'sv-cell sv-chip', it.tone, (CELL - 4) / 2);
        });
        const rows: Laid[][] = [];
        chips.forEach((c, i) => (rows[Math.floor(i / per)] ??= []).push(c));
        const inner = new Laid();
        let y = 0;
        for (const row of rows) {
            let x = 0;
            for (const c of row) {inner.add(c, x, y);x += c.w + 6;}
            y += CELL + 2;
        }
        if (!items.length) inner.add(this.textBox('∅', FONT, 'sv-empty', base), 0, 6);
        l.w = Math.max(56, inner.w + 2 * pad);l.h = Math.max(CELL + 8, inner.h + 2 * pad);
        l.prims.push({t: 'rect', x: 0, y: 0, w: l.w, h: l.h, r: 16, cls: 'sv-set' + toneCls(tone), id: base});
        l.anchors.set(base, {x: 0, y: 0, w: l.w, h: l.h});
        return l.add(inner, (l.w - inner.w) / 2, (l.h - inner.h) / 2);
    }

    /** A stack, open at the top: items listed bottom first, the last one on top, "top" pointing at it. */
    stack(items: Item[], base: string, tone?: Tone): Laid {
        const l = new Laid(), pad = 5;
        const col = items.length ? this.cells([...items].reverse(), base, 'column', null, 'sv-cell', tone, 4) : new Laid();
        if (!items.length) {col.w = 56;col.h = CELL;}
        l.add(col, pad, pad + 6);
        const w = col.w + 2 * pad, h = col.h + 2 * pad + 6;
        l.prims.push({t: 'path', pts: [{x: 0, y: 0}, {x: 0, y: h}, {x: w, y: h}, {x: w, y: 0}], kind: 'round', cls: 'sv-container' + toneCls(tone), id: base});
        l.anchors.set(base, {x: 0, y: 0, w, h});
        if (items.length) this.mark(l, `${base}.${items[items.length - 1]!.id}`, 'top', 'right');
        l.w = w;l.h = h;
        return l.fit(this.m);
    }

    /** A queue as a tube: items listed front first; a deque says both ends take and give. */
    queue(items: Item[], base: string, deque: boolean, tone?: Tone): Laid {
        const l = new Laid(), pad = 5;
        const row = items.length ? this.cells(items, base, 'row', null, 'sv-cell', tone, 4) : new Laid();
        if (!items.length) {row.w = 72;row.h = CELL;}
        l.add(row, 14 + pad, pad);
        const x0 = 14, x1 = 14 + row.w + 2 * pad, h = row.h + 2 * pad;
        l.prims.push({t: 'path', pts: [{x: x0, y: 0}, {x: x1, y: 0}], kind: 'line', cls: 'sv-container' + toneCls(tone), id: base});
        l.prims.push({t: 'path', pts: [{x: x0, y: h}, {x: x1, y: h}], kind: 'line', cls: 'sv-container' + toneCls(tone)});
        l.anchors.set(base, {x: x0, y: 0, w: x1 - x0, h});
        // Out at the front, in at the back; both ways at both ends for a deque.
        const arrow = (from: number, to: number) => l.prims.push(...arrowPrims([{x: from, y: h / 2}, {x: to, y: h / 2}], 'sv-flow', 5));
        arrow(x0 + 2, x0 - 12);arrow(x1 + 14, x1 + 2);
        if (deque) {arrow(x0 - 12, x0 + 2);arrow(x1 + 2, x1 + 14);}
        if (items.length) {
            this.mark(l, `${base}.${items[0]!.id}`, 'front', 'bottom');
            if (items.length > 1) this.mark(l, `${base}.${items[items.length - 1]!.id}`, 'back', 'bottom');
        }
        l.w = x1 + 14;l.h = h;
        return l.fit(this.m);
    }

    /** A small built-in label beside an element ("top", "front", "head"), with an arrow to it. */
    mark(l: Laid, path: string, text: string, side: Side): void {
        const a = l.anchors.get(path);
        if (!a) return;
        const from = l.prims.length;
        placePointer(this.m, l.prims, l.obstacles, a, path, text, side, undefined, true);
        claim(l.prims, `${path}#mark`, from);
    }

    matrix(s: Shape & {kind: 'matrix'}): Laid {
        const l = new Laid(), gap = 3;
        const inner = s.rows.map((row, r) => row.map(c => this.content(c.content, `${s.id}.${r}.${c.id}`)));
        const W = Math.max(CELL, ...inner.flat().map(i => i.w + 16)), H = Math.max(CELL, ...inner.flat().map(i => i.h + 12));
        const ncols = Math.max(0, ...s.rows.map(r => r.length));
        const colLabels = s.colLabels ?? (s.indices ? Array.from({length: ncols}, (_, i) => String(i)) : null);
        const rowLabels = s.rowLabels ?? (s.indices ? s.rows.map((_, i) => String(i)) : null);
        const left = rowLabels ? Math.max(...rowLabels.map(t => this.m.text(t, 10))) + 8 : 0, top = colLabels ? 16 : 0;
        colLabels?.forEach((t, c) => {const b = this.textBox(t, 10, 'sv-index', `${s.id}#col${c}`); l.add(b, left + c * (W + gap) + (W - b.w) / 2, 0);});
        s.rows.forEach((row, r) => {
            const y = top + r * (H + gap);
            const rl = rowLabels?.[r];
            if (rl !== undefined) {const b = this.textBox(rl, 10, 'sv-index', `${s.id}#row${r}`); l.add(b, left - 8 - b.w, y + (H - b.h) / 2);}
            row.forEach((c, k) => l.add(this.cell(inner[r]![k]!, W, H, `${s.id}.${r}.${c.id}`, 'sv-cell', c.tone ?? s.tone, 3), left + k * (W + gap), y));
            if (row.length) l.anchors.set(`${s.id}.${r}`, {x: left, y, w: row.length * (W + gap) - gap, h: H});
        });
        if (!s.rows.length) l.add(this.cell(this.textBox('empty', SMALL, 'sv-empty', s.id), 64, CELL, `${s.id}#empty`, 'sv-cell sv-placeholder'), 0, 0);
        return normalize(l, this.m);
    }

    /**
     * A map as a table in a titled box: its name and "hash map" on top, a header naming the two columns, then one
     * row per entry, key | value (dir column, the default). With dir row the table lies on its side: the title and
     * the header to the left, one column per entry, keys over values. Cells have no outlines of their own; a tone or
     * highlight tints them. A value may hold a whole shape.
     */
    map(s: Shape & {kind: 'map'}): Laid {
        const {entries, id: base, dir, header, tone} = s;
        const l = new Laid(), pad = 12, rowH = 30, divider = 'sv-table-line';
        const keys = entries.map(e => this.content(e.key, `${base}.${e.id}.key`));
        const vals = entries.map(e => this.content(e.value, `${base}.${e.id}.value`));
        const title = s.label !== undefined ? this.textBox(s.label, 13.5, 'sv-table-title', `${base}#label`) : null;
        const kindName = this.textBox('hash map', 10.5, 'sv-table-kind', `${base}#kind`);
        const heads = header ? header.map(h => this.textBox(h, 11.5, 'sv-table-head', `${base}#head`)) : null;
        const tcell = (inner: Laid, w: number, h: number, path: string, t?: Tone) => {
            const c = new Laid();
            c.w = w;c.h = h;
            c.prims.push({t: 'rect', x: 1, y: 1, w: w - 2, h: h - 2, r: 3, cls: 'sv-tcell' + toneCls(t), id: path});
            c.anchors.set(path, {x: 0, y: 0, w, h});
            c.obstacles.push({x: 0, y: 0, w, h, owner: path});
            return c.add(inner, (w - inner.w) / 2, (h - inner.h) / 2);
        };
        const line = (x0: number, y0: number, x1: number, y1: number, cls = divider) => l.prims.push({t: 'path', pts: [{x: x0, y: y0}, {x: x1, y: y1}], kind: 'line', cls});
        if (dir === 'column') {
            const KW = Math.max(44, ...keys.map(k => k.w + 20), (heads?.[0]?.w ?? 0) + 20);
            const VW = Math.max(52, ...vals.map(v => v.w + 20), (heads?.[1]?.w ?? 0) + 20);
            const W = Math.max(KW + VW, (title?.w ?? 0) + 2 * pad, kindName.w + 2 * pad);
            const kw = W * KW / (KW + VW), vw = W - kw;
            let y = pad;
            if (title) {l.add(title, (W + 2 * pad - title.w) / 2, y);y += title.h;}
            l.add(kindName, (W + 2 * pad - kindName.w) / 2, y);y += kindName.h + 8;
            const top = y;
            if (heads) {
                line(pad, y, pad + W, y);
                l.add(heads[0]!, pad + (kw - heads[0]!.w) / 2, y + (rowH - heads[0]!.h) / 2);
                l.add(heads[1]!, pad + kw + (vw - heads[1]!.w) / 2, y + (rowH - heads[1]!.h) / 2);
                y += rowH;line(pad, y, pad + W, y);
            }
            entries.forEach((e, i) => {
                const h = Math.max(rowH, keys[i]!.h + 10, vals[i]!.h + 10), path = `${base}.${e.id}`;
                if (i) line(pad, y, pad + W, y, 'sv-table-line sv-faint');
                l.add(tcell(keys[i]!, kw, h, `${path}.key`, e.tone), pad, y);
                l.add(tcell(vals[i]!, vw, h, `${path}.value`, e.tone), pad + kw, y);
                l.anchors.set(path, {x: pad, y, w: W, h});
                y += h;
            });
            if (!entries.length) y += rowH * 1.6;
            line(pad + kw, top, pad + kw, y);
            l.w = W + 2 * pad;l.h = y + pad;
        } else {
            const colW = entries.map((e, i) => Math.max(36, keys[i]!.w + 18, vals[i]!.w + 18));
            const KH = Math.max(rowH, ...keys.map(k => k.h + 10)), VH = Math.max(rowH, ...vals.map(v => v.h + 10));
            const headW = heads ? Math.max(...heads.map(h => h.w)) + 16 : 0;
            const titleW = Math.max(title?.w ?? 0, kindName.w);
            const x0 = pad + titleW + (titleW ? 14 : 0), top = pad, mid = top + KH, bottom = mid + VH;
            const titleH = (title?.h ?? 0) + kindName.h;
            if (title) l.add(title, pad + (titleW - title.w) / 2, top + (KH + VH - titleH) / 2);
            l.add(kindName, pad + (titleW - kindName.w) / 2, top + (KH + VH - titleH) / 2 + (title?.h ?? 0));
            if (heads) {
                l.add(heads[0]!, x0 + (headW - heads[0]!.w) / 2, top + (KH - heads[0]!.h) / 2);
                l.add(heads[1]!, x0 + (headW - heads[1]!.w) / 2, mid + (VH - heads[1]!.h) / 2);
            }
            let x = x0 + headW;
            entries.forEach((e, i) => {
                const w = colW[i]!, path = `${base}.${e.id}`;
                line(x, top, x, bottom, i || heads ? 'sv-table-line' + (i ? ' sv-faint' : '') : 'sv-table-line sv-faint');
                l.add(tcell(keys[i]!, w, KH, `${path}.key`, e.tone), x, top);
                l.add(tcell(vals[i]!, w, VH, `${path}.value`, e.tone), x, mid);
                l.anchors.set(path, {x, y: top, w, h: KH + VH});
                x += w;
            });
            if (!entries.length) x += 60;
            line(x0, mid, x, mid);
            l.w = x + pad;l.h = bottom + pad;
        }
        l.prims.unshift({t: 'rect', x: 0, y: 0, w: l.w, h: l.h, r: 10, cls: 'sv-table' + toneCls(tone), id: base});
        l.anchors.set(base, {x: 0, y: 0, w: l.w, h: l.h});
        return l;
    }

    /**
     * A database table, as a map's table is drawn: its name and "table" on top, a header of column names, each key
     * column marked under its name (PK, FK, UNIQUE, INDEX, PARTITION, SORT), then a row per row. Rows of a partitioned
     * table are grouped: a heavier line between partitions and each partition's value in a gutter to the left. "…"
     * stands for what isn't drawn: a muted column of "…", or a "⋮" row. Each row is outlined faintly (what a
     * highlight tints, what an animation glows); cells are `t.row.column`.
     */
    table(s: Shape & {kind: 'table'}): Laid {
        const {columns, rows, id: base, tone, partition} = s;
        const l = new Laid(), pad = 12, rowH = 28, moreW = 26;
        const BADGE: Record<string, string> = {pk: 'PK', fk: 'FK', unique: 'UNIQUE', index: 'INDEX', partition: 'PARTITION', sort: 'SORT'};
        const title = s.label !== undefined ? this.textBox(s.label, 13.5, 'sv-table-title', `${base}#label`) : null;
        // A database table says so ("table" under its name, key badges); a plain table (no keys, no partition) is just
        // its name, headers and rows.
        const database = partition !== null || columns.some(c => c.key);
        const kindName = database ? this.textBox('table', 10.5, 'sv-table-kind', `${base}#kind`) : null;
        const heads = columns.map((c, j) => this.textBox(c.name, 11.5, `sv-table-head${c.more ? ' sv-table-more' : ''}${c.key ? ' sv-table-keyed' : ''}`, `${base}#col${j}`));
        const badges = columns.map((c, j) => c.key ? this.textBox(BADGE[c.key]!, 8.5, `sv-table-badge sv-table-badge-${c.key}`, `${base}#key${j}`) : null);
        const inner = rows.map(r => r.more ? null : r.cells.map((c, j) => this.content(c.content, `${base}.${r.id}.${columns[j]!.id}`, FONT, columns[j]!.more ? 'sv-value sv-table-more' : 'sv-value')));
        const colW = columns.map((c, j) => c.more ? moreW : Math.max(40, heads[j]!.w + 18, (badges[j]?.w ?? 0) + 14, ...inner.map(r => (r?.[j]?.w ?? 0) + 18)));
        // The partition each row is in (its partition column's text), and the gutter its value is written in.
        const partOf = (r: TRow) => {
            if (partition === null || r.more) return null;
            const c = r.cells[partition]?.content;
            return c && 'text' in c ? c.text : c && 'tex' in c ? c.tex : '';
        };
        const partLabels = new Map<number, Laid>();
        let prev: string | null | undefined;
        rows.forEach((r, i) => {
            const p = partOf(r);
            if (partition !== null && p !== null && p !== prev) partLabels.set(i, this.textBox(p, 9.5, 'sv-table-part', `${base}#part${i}`));
            if (p !== null) prev = p;
        });
        const gutter = partLabels.size ? Math.max(...[...partLabels.values()].map(b => b.w)) + 12 : 0;
        const W = colW.reduce((a, b) => a + b, 0);
        const width = Math.max(gutter + W, (title?.w ?? 0), kindName?.w ?? 0);
        const x0 = pad + gutter;
        const line = (xa: number, ya: number, xb: number, yb: number, cls = 'sv-table-line') => l.prims.push({t: 'path', pts: [{x: xa, y: ya}, {x: xb, y: yb}], kind: 'line', cls});
        let y = pad;
        if (title) { l.add(title, (width + 2 * pad - title.w) / 2, y);y += title.h; }
        if (kindName) { l.add(kindName, (width + 2 * pad - kindName.w) / 2, y);y += kindName.h; }
        y += title || kindName ? 8 : 0;
        const top = y;
        line(x0, y, x0 + W, y);
        const headH = rowH + (badges.some(Boolean) ? 11 : 0);
        let x = x0;
        columns.forEach((c, j) => {
            const h = heads[j]!, b = badges[j];
            const hy = y + (rowH - h.h) / 2 + (b ? -1 : 0);
            l.add(h, x + (colW[j]! - h.w) / 2, hy);
            if (b) l.add(b, x + (colW[j]! - b.w) / 2, hy + h.h);
            x += colW[j]!;
        });
        y += headH;line(x0, y, x0 + W, y);
        rows.forEach((r, i) => {
            const path = `${base}.${r.id}`;
            if (i && partLabels.has(i)) line(x0 - gutter + 4, y, x0 + W, y, 'sv-table-line sv-table-split');
            else if (i) line(x0, y, x0 + W, y, 'sv-table-line sv-faint');
            const pl = partLabels.get(i);
            if (r.more) {
                const h = rowH - 6, dots = this.textBox('⋮', 12, 'sv-table-more', `${path}#more`);
                l.add(dots, x0 + (W - dots.w) / 2, y + (h - dots.h) / 2);
                y += h;
                return;
            }
            const h = Math.max(rowH, ...inner[i]!.map(c => c.h + 10));
            if (pl) l.add(pl, pad, y + (h - pl.h) / 2);
            // The row's outline: drawn faint, tinted by a highlight or a tone.
            l.prims.push({t: 'rect', x: x0 + 1, y: y + 1, w: W - 2, h: h - 2, r: 3, cls: 'sv-trow' + toneCls(r.tone), id: path});
            l.anchors.set(path, {x: x0, y, w: W, h});
            l.obstacles.push({x: x0, y, w: W, h, owner: path});
            let cx = x0;
            r.cells.forEach((c, j) => {
                const cell = inner[i]![j]!, cp = `${path}.${columns[j]!.id}`;
                l.prims.push({t: 'rect', x: cx + 1, y: y + 1, w: colW[j]! - 2, h: h - 2, r: 3, cls: 'sv-tcell' + toneCls(c.tone), id: cp});
                l.anchors.set(cp, {x: cx, y, w: colW[j]!, h});
                l.add(cell, cx + (colW[j]! - cell.w) / 2, y + (h - cell.h) / 2);
                cx += colW[j]!;
            });
            y += h;
        });
        if (!rows.length) y += rowH * 1.2;
        // Column dividers, faint, from the header down.
        x = x0;
        colW.slice(0, -1).forEach(w => { x += w;line(x, top, x, y, 'sv-table-line sv-faint'); });
        l.w = width + 2 * pad;l.h = y + pad;
        l.prims.unshift({t: 'rect', x: 0, y: 0, w: l.w, h: l.h, r: 10, cls: 'sv-table sv-dbtable' + toneCls(tone), id: base});
        l.anchors.set(base, {x: 0, y: 0, w: l.w, h: l.h});
        return l;
    }

    /** Nodes left to right with their next (and prev) arrows; head and tail named above the ends. */
    list(s: Shape & {kind: 'list'}): Laid {
        const l = new Laid(), gap = s.doubly ? 38 : 30;
        const nodes = s.items.map(it => {
            const path = `${s.id}.${it.id}`;
            if (it.fields?.length) {
                const f = this.fields(it.fields, path, 'row', false);
                const n = new Laid();
                n.w = f.w;n.h = f.h;
                n.prims.push({t: 'rect', x: 0, y: 0, w: f.w, h: f.h, r: 5, cls: 'sv-node-box' + toneCls(it.tone ?? s.tone), id: path});
                n.anchors.set(path, {x: 0, y: 0, w: f.w, h: f.h});
                n.obstacles.push({x: 0, y: 0, w: f.w, h: f.h, owner: path});
                return n.add(f, 0, 0);
            }
            const inner = this.content(it.content, path);
            return this.cell(inner, Math.max(CELL + 6, inner.w + 20), Math.max(CELL, inner.h + 14), path, 'sv-cell sv-node-box', it.tone ?? s.tone);
        });
        const H = Math.max(CELL, ...nodes.map(n => n.h));
        // Field names once, over the first node, as a legend for all of them.
        const first = s.items[0];
        const legend = first?.fields?.some(f => f.name) ? 14 : 0;
        const nil = (x: number) => {const t = this.textBox('∅', 14, 'sv-nil', `${s.id}#nil`); l.add(t, x, legend + (H - t.h) / 2); return t.w;};
        // Whose each arrow is: one between two nodes is a join of the two; one to ∅ is the node's own.
        const node = (i: number) => `${s.id}.${s.items[i]!.id}`;
        let x = 0;
        if (s.nil && s.doubly && nodes.length) {
            const from = l.prims.length;
            x += nil(0) + 4;
            // The head's prev is null: one arrow, back to ∅.
            l.prims.push(...arrowPrims([{x: x + gap - 6, y: legend + H / 2 + 5}, {x: x - 2, y: legend + H / 2 + 5}], 'sv-edge', 6));
            claim(l.prims, `${node(0)}#prev`, from);
            x += gap - 4;
        }
        nodes.forEach((n, i) => {
            l.add(n, x, legend + (H - n.h) / 2);
            if (i === 0 && legend) first!.fields!.forEach(f => {
                const a = l.anchors.get(`${s.id}.${first!.id}.${f.id}`);
                if (a && f.name) l.add(this.textBox(f.name, 9.5, 'sv-field-name', `${s.id}.${first!.id}#legend`), a.x + (a.w - this.m.text(f.name, 9.5)) / 2, 0);
            });
            x += n.w;
            if (i < nodes.length - 1 || s.nil) {
                const from = l.prims.length;
                this.links(l, x, x + gap, legend + H / 2, s.doubly, s.doubly && i < nodes.length - 1);
                if (i < nodes.length - 1) {const own = `${node(i + 1)}#link`; claim(l.prims, own, from);this.joins.set(own, [node(i), node(i + 1)]);}
                else claim(l.prims, `${node(i)}#next`, from);
                x += gap;
            }
        });
        if (s.nil) {const from = l.prims.length; x += nil(x + 2) + 2; if (nodes.length) claim(l.prims, `${node(nodes.length - 1)}#next`, from);}
        if (!nodes.length) {x += this.textBox('∅', 14, 'sv-nil', s.id).w;nil(0);}
        l.w = x;l.h = legend + H;
        l.anchors.set(s.id, {x: 0, y: legend, w: x, h: H});
        if (s.head && s.items.length) this.mark(l, `${s.id}.${s.items[0]!.id}`, s.head, 'bottom');
        if (s.tail && s.items.length) this.mark(l, `${s.id}.${s.items[s.items.length - 1]!.id}`, s.tail, 'bottom');
        return normalize(l, this.m);
    }

    /** The arrows between two list nodes: next along the middle, or next above and prev below when doubly linked. */
    links(l: Laid, x0: number, x1: number, y: number, doubly: boolean, back: boolean): void {
        const off = doubly ? 5 : 0;
        l.obstacles.push({x: x0 + 2, y: y - off - 4, w: x1 - x0 - 4, h: 2 * off + 8, owner: '#list-link'});
        l.prims.push(...arrowPrims([{x: x0 + 2, y: y - off}, {x: x1 - 2, y: y - off}], 'sv-edge', 6));
        if (back) l.prims.push(...arrowPrims([{x: x1 - 2, y: y + off}, {x: x0 + 2, y: y + off}], 'sv-edge', 6));
    }

    /**
     * A tree, top down. A binary tree places nodes in in-order (so a missing child keeps its side and a search tree
     * reads sorted left to right); any other tree centers each parent over its children.
     */
    tree(root: TNode | null, base: string, binary: boolean, trie: boolean): Laid {
        const l = new Laid();
        if (!root) return l.add(this.textBox('∅ (empty)', FONT, 'sv-empty', base), 0, 0);
        const nodes: {n: TNode; depth: number; parent: TNode | null; x: number}[] = [];
        const inner = new Map<TNode, Laid>();
        const visit = (n: TNode, d: number, p: TNode | null) => {
            inner.set(n, this.content(n.content, `${base}.${n.id}`));
            nodes.push({n, depth: d, parent: p, x: 0});
            n.children.forEach(c => c && visit(c, d + 1, n));
        };
        visit(root, 0, null);
        const R = Math.max(trie ? 13 : 17, ...[...inner.values()].map(i => Math.max(i.w, i.h) / 2 + 8));
        const step = 2 * R + (trie ? 16 : 14), levelH = 2 * R + 34;
        const pos = new Map<TNode, Pt>();
        if (binary) {
            let i = 0;
            const inorder = (n: TNode | null, d: number) => {
                if (!n) return;
                inorder(n.children[0] ?? null, d + 1);pos.set(n, {x: i++ * step, y: d * levelH});inorder(n.children[1] ?? null, d + 1);
            };
            inorder(root, 0);
        } else {
            let next = 0;
            const place = (n: TNode, d: number): number => {
                const kids = n.children.filter((c): c is TNode => !!c);
                const x = kids.length ? (() => {const xs = kids.map(c => place(c, d + 1)); return (xs[0]! + xs[xs.length - 1]!) / 2;})() : next++ * step;
                pos.set(n, {x, y: d * levelH});
                return x;
            };
            place(root, 0);
        }
        for (const {n, parent} of nodes) if (parent) {
            const a = pos.get(parent)!, b = pos.get(n)!;
            const pa = {x: a.x + R, y: a.y + R}, pb = {x: b.x + R, y: b.y + R};
            const d = dist(pa, pb), ux = (pb.x - pa.x) / d, uy = (pb.y - pa.y) / d;
            const own = `${base}.${n.id}#edge`;
            l.prims.push({t: 'path', pts: [{x: pa.x + ux * R, y: pa.y + uy * R}, {x: pb.x - ux * R, y: pb.y - uy * R}], kind: 'line', cls: 'sv-edge', id: own, own});
            this.joins.set(own, [`${base}.${parent.id}`, `${base}.${n.id}`]);
        }
        for (const {n} of nodes) {
            const p = pos.get(n)!, path = `${base}.${n.id}`;
            const c = new Laid();
            c.w = c.h = 2 * R;
            c.prims.push({t: 'circle', cx: R, cy: R, r: R, cls: 'sv-node' + toneCls(n.tone) + (trie && n === root ? ' sv-root' : ''), id: path});
            if (n.end) c.prims.push({t: 'circle', cx: R, cy: R, r: R - 3.5, cls: 'sv-node-end', own: path});
            c.anchors.set(path, {x: 0, y: 0, w: 2 * R, h: 2 * R, round: true});
            c.obstacles.push({x: 0, y: 0, w: 2 * R, h: 2 * R, owner: path});
            const i = inner.get(n)!;
            c.add(i, R - i.w / 2, R - i.h / 2);
            l.add(c, p.x, p.y);
        }
        return normalize(l, this.m);
    }

    graph(nodes: GNode[], edges: GEdge[], base: string, layout: 'layered' | 'circle' | 'grid' | 'row', dir: 'down' | 'right'): Laid {
        const l = new Laid();
        if (!nodes.length) return l.add(this.textBox('∅ (no vertices)', FONT, 'sv-empty', base), 0, 0);
        const inner = new Map(nodes.map(n => [n.id, this.content(n.content, `${base}.${n.id}`)]));
        const R = Math.max(17, ...[...inner.values()].map(i => Math.max(i.w, i.h) / 2 + 8));
        const pos = graphPositions(nodes, edges, layout, dir, R);
        const centerOf = (id: string): Pt => ({x: pos.get(id)!.x + R, y: pos.get(id)!.y + R});
        const pairs = new Set(edges.map(e => `${e.from}>${e.to}`));
        for (const e of edges) {
            const from = l.prims.length;
            this.edge(l, e, base, R, centerOf, pairs, nodes);
            claim(l.prims, `${base}.${e.id}`, from);
        }
        for (const n of nodes) {
            const p = pos.get(n.id)!, path = `${base}.${n.id}`, i = inner.get(n.id)!;
            const c = new Laid();
            c.w = c.h = 2 * R;
            c.prims.push({t: 'circle', cx: R, cy: R, r: R, cls: 'sv-node' + toneCls(n.tone), id: path});
            c.anchors.set(path, {x: 0, y: 0, w: 2 * R, h: 2 * R, round: true});
            c.obstacles.push({x: 0, y: 0, w: 2 * R, h: 2 * R, owner: path});
            c.add(i, R - i.w / 2, R - i.h / 2);
            l.add(c, p.x, p.y);
        }
        return normalize(l, this.m);
    }

    /** One edge of a graph: straight, or bowed past the vertices it would cross; its weight on it. */
    edge(l: Laid, e: GEdge, base: string, R: number, centerOf: (id: string) => Pt, pairs: Set<string>, nodes: GNode[]): void {
        {
            const a = centerOf(e.from), b = centerOf(e.to);
            if (e.from === e.to) {
                const pts = [{x: a.x + R * 0.5, y: a.y - R * 0.87}, {x: a.x + R * 0.9, y: a.y - 2.6 * R}, {x: a.x - R * 0.9, y: a.y - 2.6 * R}, {x: a.x - R * 0.5, y: a.y - R * 0.87}];
                l.prims.push({t: 'path', pts, kind: 'cubic', cls: `sv-edge line-${e.line}${toneCls(e.tone)}`, id: `${base}.${e.id}`});
                return;
            }
            // Bow an edge when its way back is drawn too, or when going straight would cross another vertex.
            let bow = e.directed && pairs.has(`${e.to}>${e.from}`) ? 14 : 0;
            const others = nodes.filter(n => n.id !== e.from && n.id !== e.to).map(n => centerOf(n.id));
            const blocked = (k: number) => {
                const c = control(a, b, k);
                for (let t = 0.1; t < 0.95; t += 0.05) {
                    const p = {x: (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * c.x + t * t * b.x, y: (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * c.y + t * t * b.y};
                    if (others.some(o => dist(o, p) < R + 5)) return true;
                }
                return false;
            };
            if (blocked(bow)) bow = [R + 12, -(R + 12), 2 * R + 20, -(2 * R + 20), 3 * R + 30].find(k => !blocked(k)) ?? bow;
            const c = control(a, b, bow);
            const pa = boundaryPoint({x: a.x - R, y: a.y - R, w: 2 * R, h: 2 * R, round: true}, bow ? c : b);
            const pb = boundaryPoint({x: b.x - R, y: b.y - R, w: 2 * R, h: 2 * R, round: true}, bow ? c : a);
            const cls = `sv-edge line-${e.line}${toneCls(e.tone)}`;
            const pts = bow ? [pa, control(pa, pb, bow * 0.9), pb] : [pa, pb];
            if (e.directed) l.prims.push(...arrowPrims(pts, cls, 7, bow ? 'quad' : 'line', `${base}.${e.id}`));
            else l.prims.push({t: 'path', pts, kind: bow ? 'quad' : 'line', cls, id: `${base}.${e.id}`});
            if (e.label !== undefined) {
                const m = bow ? {x: 0.25 * pa.x + 0.5 * pts[1]!.x + 0.25 * pb.x, y: 0.25 * pa.y + 0.5 * pts[1]!.y + 0.25 * pb.y} : {x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2};
                const t = this.textBox(e.label, 11, 'sv-weight', `${base}.${e.id}`);
                l.prims.push({t: 'rect', x: m.x - t.w / 2 - 3, y: m.y - t.h / 2, w: t.w + 6, h: t.h, r: 3, cls: 'sv-label-bg'});
                l.add(t, m.x - t.w / 2, m.y - t.h / 2);
            }
        }
    }
}

/** The control point bowing the segment a→b sideways by `k` (to its left for positive k). */
const control = (a: Pt, b: Pt, k: number): Pt => {
    const d = dist(a, b) || 1;
    return {x: (a.x + b.x) / 2 - (b.y - a.y) / d * k * 2, y: (a.y + b.y) / 2 + (b.x - a.x) / d * k * 2};
};

/**
 * Where a graph's vertices go (top-left of each, R its radius). Layered: ranks by breadth-first distance from the
 * sources, then each rank ordered by its neighbors' mean position over a few sweeps, which keeps crossings down.
 */
export function graphPositions(nodes: GNode[], edges: GEdge[], layout: string, dir: 'down' | 'right', R: number): Map<string, Pt> {
    const pos = new Map<string, Pt>(), D = 2 * R;
    if (layout === 'grid') {
        let auto = 0;
        for (const n of nodes) {const [c, r] = n.at ?? [auto++, -1]; pos.set(n.id, {x: c * (D + 44), y: (r < 0 ? 0 : r) * (D + 44)});}
        return pos;
    }
    if (layout === 'row') {nodes.forEach((n, i) => pos.set(n.id, {x: i * (D + 40), y: 0})); return pos;}
    if (layout === 'circle') {
        const radius = Math.max(D + 10, nodes.length * (D + 26) / (2 * Math.PI));
        nodes.forEach((n, i) => {const t = -Math.PI / 2 + 2 * Math.PI * i / nodes.length; pos.set(n.id, {x: radius + radius * Math.cos(t), y: radius + radius * Math.sin(t)});});
        return pos;
    }
    const ids = nodes.map(n => n.id), out = new Map(ids.map(id => [id, [] as string[]])), into = new Map(ids.map(id => [id, [] as string[]]));
    const directed = edges.some(e => e.directed);
    for (const e of edges) if (e.from !== e.to) {out.get(e.from)!.push(e.to);into.get(e.to)!.push(e.from);}
    // Ranks by breadth-first distance from the sources (vertices nothing points to; the first vertex when undirected
    // or when every vertex is pointed to), so a shortcut edge doesn't stretch the picture into a chain.
    const rank = new Map<string, number>();
    const next = (v: string) => directed ? out.get(v)! : [...out.get(v)!, ...into.get(v)!];
    const sources = directed ? ids.filter(v => !into.get(v)!.length) : [];
    for (const start of [...sources, ...ids]) {
        if (rank.has(start)) continue;
        rank.set(start, 0);
        const queue = [start];
        while (queue.length) {const v = queue.shift()!; for (const w of next(v)) if (!rank.has(w)) {rank.set(w, rank.get(v)! + 1);queue.push(w);}}
    }
    const layers: string[][] = [];
    for (const v of ids) (layers[rank.get(v)!] ??= []).push(v);
    const order = new Map<string, number>();
    const setOrder = () => layers.forEach(layer => layer?.forEach((v, i) => order.set(v, i)));
    setOrder();
    const nbrs = (v: string) => [...out.get(v)!, ...into.get(v)!];
    for (let sweep = 0; sweep < 6; sweep++) {
        const range = sweep % 2 === 0 ? layers.keys() : [...layers.keys()].reverse();
        for (const r of range) {
            const layer = layers[r];
            if (!layer) continue;
            const near = sweep % 2 === 0 ? r - 1 : r + 1;
            const bary = new Map(layer.map(v => {
                const ns = nbrs(v).filter(w => rank.get(w) === near);
                return [v, ns.length ? ns.reduce((s, w) => s + order.get(w)!, 0) / ns.length : order.get(v)!];
            }));
            layer.sort((a, b) => bary.get(a)! - bary.get(b)! || order.get(a)! - order.get(b)!);
            layer.forEach((v, i) => order.set(v, i));
        }
    }
    const widest = Math.max(...layers.map(l => l?.length ?? 0));
    const across = D + 34, along = D + 46;
    layers.forEach((layer, r) => layer?.forEach((v, i) => {
        const a = (i + (widest - layer.length) / 2) * across, b = r * along;
        pos.set(v, dir === 'down' ? {x: a, y: b} : {x: b, y: a});
    }));
    return pos;
}

/** A path ending in an arrowhead at its last point; the line stops at the head's base so it doesn't poke through. */
export function arrowPrims(pts: Pt[], cls: string, size = 7, kind: PathKind = 'line', id?: string): Prim[] {
    const tip = pts[pts.length - 1]!, from = pts[pts.length - 2]!;
    const d = dist(from, tip) || 1, ux = (tip.x - from.x) / d, uy = (tip.y - from.y) / d;
    const base = {x: tip.x - ux * size, y: tip.y - uy * size}, half = size * 0.5;
    const line = [...pts.slice(0, -1), {x: tip.x - ux * (size - 1), y: tip.y - uy * (size - 1)}];
    const p: Prim = {t: 'path', pts: line, kind, cls};
    if (id) p.id = id;
    return [p, {t: 'path', pts: [tip, {x: base.x - uy * half, y: base.y + ux * half}, {x: base.x + uy * half, y: base.y - ux * half}], kind: 'closed', cls: cls.replace(/\bsv-(edge|link|flow|pointer)\b/, 'sv-head')}];
}

/** Shift a piece so nothing it draws (row indices left of a column, say) lies above or left of its origin. */
function normalize(l: Laid, measure: Measure): Laid {
    const b = primBounds(l.prims, measure);
    if (!b || (b.x >= 0 && b.y >= 0)) return l.fit(measure);
    const out = new Laid();
    out.add(l, -Math.min(0, b.x), -Math.min(0, b.y));
    return out.fit(measure);
}

const SIDE_DIR: Record<Side, Pt> = {top: {x: 0, y: -1}, bottom: {x: 0, y: 1}, left: {x: -1, y: 0}, right: {x: 1, y: 0}};

/**
 * A label pointing at an element from one side: the arrow starts past whatever already sits right next to the
 * element on that side (its index, another pointer), so it points at the element without crossing anything.
 */
function placePointer(m: Measure, prims: Prim[], obstacles: Obstacle[], a: Anchor, owner: string, text: string, side: Side, tone: Tone | undefined, small = false): void {
    const d = SIDE_DIR[side], size = small ? 10.5 : 11.5;
    const tw = m.text(text, size), th = size * 1.35;
    const c = center(a);
    const edge = {x: c.x + d.x * a.w / 2, y: c.y + d.y * a.h / 2};
    // The strip leaving the element on that side: the arrow's way out.
    const strip = (from: number, to: number): Rect => d.y ? {x: c.x - 3, y: d.y > 0 ? edge.y + from : edge.y - to, w: 6, h: to - from} : {x: d.x > 0 ? edge.x + from : edge.x - to, y: c.y - 3, w: to - from, h: 6};
    let start = 2;
    for (let guard = 0; guard < 20; guard++) {
        const hit = obstacles.find(o => o.owner !== owner && overlaps(strip(start, start + 3), o));
        if (!hit) break;
        start = d.y > 0 ? hit.y + hit.h - edge.y + 2 : d.y < 0 ? edge.y - hit.y + 2 : d.x > 0 ? hit.x + hit.w - edge.x + 2 : edge.x - hit.x + 2;
    }
    const len = small ? 12 : 16;
    let out = start + len;
    const labelRect = (o: number): Rect => d.y ? {x: c.x - tw / 2, y: d.y > 0 ? edge.y + o + 2 : edge.y - o - 2 - th, w: tw, h: th} : {x: d.x > 0 ? edge.x + o + 3 : edge.x - o - 3 - tw, y: c.y - th / 2, w: tw, h: th};
    for (let guard = 0; guard < 12 && obstacles.some(o => overlaps(inflate(labelRect(out), 1), o)); guard++) out += th;
    const tail = {x: edge.x + d.x * out, y: edge.y + d.y * out}, tip = {x: edge.x + d.x * start, y: edge.y + d.y * start};
    const cls = `sv-pointer${toneCls(tone)}`;
    prims.push(...arrowPrims([tail, tip], cls, small ? 5 : 6));
    const r = labelRect(out);
    prims.push({t: 'text', x: r.x + r.w / 2, y: r.y + r.h / 2, text, size, cls: `sv-pointer-label${toneCls(tone)}`, anchor: 'middle'});
    obstacles.push({...r, owner: `${owner}#pointer`}, {...union(null, {x: Math.min(tail.x, tip.x) - 2, y: Math.min(tail.y, tip.y) - 2, w: Math.abs(tail.x - tip.x) + 4, h: Math.abs(tail.y - tip.y) + 4}), owner: `${owner}#pointer`});
}

/** The span of elements from one to another (a range in an array, a block of a matrix). */
function spanOf(anchors: Map<string, Anchor>, from: string, to: string): Rect | null {
    const a = anchors.get(from), b = anchors.get(to);
    return a && b ? union(a, b) : null;
}

/** Lay out a whole diagram: shapes, then ranges and pointers beside them, highlights on them, links between them. */
export function layoutDiagram(d: Diagram, measure: Measure = estimateMeasure): Layout {
    // Lay out once, see how far each shape's ranges and pointers reach past it, then lay out again with that room
    // reserved, so a label never runs into the next shape. A second measure settles the room to what is needed once
    // nothing is in the way (the first one includes detours around neighbours).
    let margins = new Map<string, Margins>(), out = placeAll(d, measure, margins);
    for (let pass = 0; pass < 2; pass++) {
        const next = out.reach;
        if (sameMargins(next, margins)) break;
        margins = next;out = placeAll(d, measure, margins);
    }
    return out.layout;
}

function sameMargins(a: Map<string, Margins>, b: Map<string, Margins>): boolean {
    if (a.size !== b.size) return false;
    for (const [k, m] of a) {
        const n = b.get(k);
        if (!n || (['top', 'bottom', 'left', 'right'] as const).some(s => Math.abs(m[s] - n[s]) > 0.5)) return false;
    }
    return true;
}

/** Every shape's id, for finding which shape an address points into. */
function shapeIds(s: Shape, out: string[] = []): string[] {
    if (s.id) out.push(s.id);
    const visit = (v: unknown): void => {
        if (Array.isArray(v)) v.forEach(visit);
        else if (v && typeof v === 'object') {
            if ('kind' in v && 'id' in v && typeof (v as {kind: unknown}).kind === 'string') shapeIds(v as Shape, out);
            else Object.values(v).forEach(visit);
        }
    };
    for (const [k, v] of Object.entries(s)) if (k !== 'id') visit(v);
    return out;
}

function placeAll(d: Diagram, measure: Measure, margins: Map<string, Margins>): {layout: Layout; reach: Map<string, Margins>} {
    const e = new Engine(measure, margins);
    const l = e.shape(d.root);
    const ids = shapeIds(d.root).sort((a, b) => b.length - a.length);
    const owner = (addr: string) => ids.find(id => addr === id || addr.startsWith(`${id}.`));
    const reach = new Map<string, Margins>();
    /** Note how far what was drawn since `from`, for the shape `addr` is in, reaches past that shape's box. */
    const note = (addr: string, from: number) => {
        const id = owner(addr), box = id && l.anchors.get(`${id}${BOX}`), b = primBounds(l.prims.slice(from), measure);
        if (!id || !box || !b) return;
        const m = reach.get(id) ?? {top: 0, bottom: 0, left: 0, right: 0};
        // The box measured is the shape before its room was added: the room itself is not reach.
        const x0 = box.x, y0 = box.y, x1 = box.x + box.w, y1 = box.y + box.h;
        m.top = Math.max(m.top, Math.ceil(y0 - b.y));m.bottom = Math.max(m.bottom, Math.ceil(b.y + b.h - y1));
        m.left = Math.max(m.left, Math.ceil(x0 - b.x));m.right = Math.max(m.right, Math.ceil(b.x + b.w - x1));
        reach.set(id, m);
    };
    // Shading goes under everything; outlines and brackets on top.
    const under: Prim[] = [];
    for (const h of d.highlights) for (const t of h.targets) {
        const marked = l.prims.filter(p => 'id' in p && p.id === t && p.t !== 'text');
        if (marked.length && h.style === 'fill') for (const p of marked) p.cls += ` hl hl-${h.tone}`;
        else {
            const a = l.anchors.get(t);
            if (!a) continue;
            const r = inflate(a, 4);
            // A highlight marks a moment of the algorithm, not an element: disclosure keeps it for the full view.
            const own = `${t}#highlight`;
            if (h.style === 'fill') under.push({t: 'rect', ...r, r: 7, cls: `sv-shade tone-${h.tone}`, own});
            else l.prims.push(a.round ? {t: 'circle', cx: a.x + a.w / 2, cy: a.y + a.h / 2, r: a.w / 2 + 4, cls: `sv-outline tone-${h.tone}`, own} : {t: 'rect', ...r, r: 7, cls: `sv-outline tone-${h.tone}`, own});
        }
    }
    for (const r of d.ranges) {
        const span = spanOf(l.anchors, r.from, r.to);
        if (!span) continue;
        const tone = r.tone ?? 'accent', from = l.prims.length;
        if (r.style === 'shade') {under.push({t: 'rect', ...inflate(span, 3), r: 7, cls: `sv-shade tone-${tone}`, own: r.id});}
        else if (r.style === 'box') l.prims.push({t: 'rect', ...inflate(span, 4), r: 7, cls: `sv-range-box tone-${tone}`, own: r.id});
        if (r.style !== 'bracket' && r.label === undefined) continue;
        // A bracket (or the label of a box) past what already sits on that side of the span.
        const d0 = SIDE_DIR[r.side], horizontal = d0.y !== 0;
        let off = 4;
        const band = (o: number): Rect => horizontal
            ? {x: span.x + 2, y: d0.y > 0 ? span.y + span.h + o : span.y - o - 8, w: span.w - 4, h: 8}
            : {x: d0.x > 0 ? span.x + span.w + o : span.x - o - 8, y: span.y + 2, w: 8, h: span.h - 4};
        for (let guard = 0; guard < 20; guard++) {
            const hit = l.obstacles.find(o => overlaps(band(off), o) && !contains(span, o));
            if (!hit) break;
            off = horizontal ? (d0.y > 0 ? hit.y + hit.h - span.y - span.h + 3 : span.y - hit.y + 3) : (d0.x > 0 ? hit.x + hit.w - span.x - span.w + 3 : span.x - hit.x + 3);
        }
        const b = band(off), cls = `sv-range tone-${tone}`;
        if (r.style === 'bracket') {
            const pts = horizontal
                ? (d0.y > 0 ? [{x: b.x, y: b.y}, {x: b.x, y: b.y + 6}, {x: b.x + b.w, y: b.y + 6}, {x: b.x + b.w, y: b.y}] : [{x: b.x, y: b.y + 8}, {x: b.x, y: b.y + 2}, {x: b.x + b.w, y: b.y + 2}, {x: b.x + b.w, y: b.y + 8}])
                : (d0.x > 0 ? [{x: b.x, y: b.y}, {x: b.x + 6, y: b.y}, {x: b.x + 6, y: b.y + b.h}, {x: b.x, y: b.y + b.h}] : [{x: b.x + 8, y: b.y}, {x: b.x + 2, y: b.y}, {x: b.x + 2, y: b.y + b.h}, {x: b.x + 8, y: b.y + b.h}]);
            l.prims.push({t: 'path', pts, kind: 'round', cls});
        }
        l.obstacles.push({...b, owner: '#range'});
        if (r.label !== undefined) {
            const t = e.textBox(r.label, 11.5, `sv-range-label tone-${tone}`, '#range');
            const x = horizontal ? b.x + (b.w - t.w) / 2 : d0.x > 0 ? b.x + b.w + 4 : b.x - t.w - 4;
            const y = horizontal ? (d0.y > 0 ? b.y + b.h + 1 : b.y - t.h - 1) : b.y + (b.h - t.h) / 2;
            l.add(t, x, y);
        }
        claim(l.prims, r.id, from);
        note(r.from, from);
    }
    // Pointers at the same element from the same side share one label.
    const grouped = new Map<string, {to: string; side: Side; labels: string[]; ids: string[]; tone?: Tone}>();
    for (const p of d.pointers) {
        const k = `${p.to}|${p.side}`, g = grouped.get(k);
        if (g) {g.labels.push(p.label);g.ids.push(p.id);}
        else grouped.set(k, {to: p.to, side: p.side, labels: [p.label], ids: [p.id], ...(p.tone ? {tone: p.tone} : {})});
    }
    for (const g of grouped.values()) {
        const a = l.anchors.get(g.to), from = l.prims.length;
        // A shared label is each of its pointers' (`a|b`): shown once any of them is.
        if (a) {placePointer(measure, l.prims, l.obstacles, a, g.to, g.labels.join(', '), g.side, g.tone); claim(l.prims, g.ids.join('|'), from); note(g.to, from);}
    }
    // Group frames: links cross them freely, but shouldn't run along their borders.
    const frames = l.prims.flatMap(p => p.t === 'rect' && /\bsv-frame\b/.test(p.cls) ? [{x: p.x, y: p.y, w: p.w, h: p.h}] : []);
    const linkPrims = routeLinks(d.links, l.anchors, l.obstacles, measure, frames);
    const prims = [...under, ...l.prims, ...linkPrims];
    const b = primBounds(prims, measure) ?? {x: 0, y: 0, w: 0, h: 0};
    const pad = 10, dx = pad - b.x, dy = pad - b.y;
    const anchors = new Map([...l.anchors].filter(([k]) => !k.endsWith(BOX)).map(([k, a]) => [k, {...a, x: a.x + dx, y: a.y + dy}]));
    for (const m of reach.values()) for (const s of ['top', 'bottom', 'left', 'right'] as const) m[s] = Math.max(0, m[s]);
    return {layout: {w: Math.ceil(b.w + 2 * pad), h: Math.ceil(b.h + 2 * pad), prims: prims.map(p => shiftPrim(p, dx, dy)), anchors, joins: e.joins}, reach};
}
