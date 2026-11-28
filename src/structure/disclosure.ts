/**
 * Structural diagrams, disclosure: which parts of one laid-out diagram are shown when only some of its elements are
 * revealed (Visual Cue in Type along, docs/visual-cue.md). Pure: the same diagram, layout and revealed ids give the
 * same answer, and the layout never changes, so revealing an element moves nothing.
 *
 * What a revealed id shows:
 * - **an element**: itself and everything inside it (a map shows its entries, a group its shapes), plus the frame,
 *   title and label of what contains it, but not its siblings (revealing `seen.a` shows the `seen` table and row `a`,
 *   not row `b`);
 * - **a connection** (a link, a pointer, a range, a graph's edge): itself and the elements it joins, so it never
 *   dangles. Two visible elements never show the connection between them by themselves: the relationship is
 *   revealed on its own.
 *
 * A structural join (a tree's edge to a child, a list's arrow between two nodes) shows once both its ends do. The
 * diagram's `given` elements count as revealed from the start. Highlights mark a moment of the algorithm (the current
 * index, the answer), not an element, so they show only in full, as the caption does (view.ts); the title always shows.
 */
import type {Normalized, Shape} from './model.js';
import {type Layout, type Prim, ownerOf} from './layout.js';

/** Everything (`'all'`), or the ids revealed so far. */
export type Reveal = 'all' | Iterable<string>;

/** Whether a primitive is shown, given what is revealed. */
export function disclosure(n: Normalized, layout: Pick<Layout, 'joins'>, reveal: Reveal): (p: Prim) => boolean {
    if (reveal === 'all' || !n.diagram) return () => true;
    const d = n.diagram;
    /** Each top-level shape's group, and each graph edge's ends, from the diagram itself. */
    const parent = new Map<string, string>(), edges = new Map<string, string[]>();
    const walk = (s: Shape, up: string) => {
        if (up) parent.set(s.id, up);
        if (s.kind === 'group') for (const k of s.items) walk(k, s.id);
        if (s.kind === 'graph') for (const e of s.edges) edges.set(`${s.id}.${e.id}`, [`${s.id}.${e.from}`, `${s.id}.${e.to}`]);
    };
    walk(d.root, '');
    /** An id as revealed: an address (a position resolved to its element's name) or a connection's id. */
    const resolve = (id: string) => n.addresses.get(id) ?? (n.connections.has(id) ? id : undefined);
    const revealed = new Set<string>();
    for (const id of [...d.given, ...reveal]) {const r = typeof id === 'string' ? resolve(id) : undefined; if (r) revealed.add(r);}
    /** An element and what holds it: its address cut back a part at a time, then the groups around its shape. */
    const chain = (u: string): string[] => {
        const out = [u];
        for (let i = u.lastIndexOf('.'); i > 0; i = u.lastIndexOf('.', i - 1)) out.push(u.slice(0, i));
        for (let top = out[out.length - 1]!, up = parent.get(top); up; top = up, up = parent.get(top)) out.push(up);
        return out;
    };
    // What is shown in full: what is revealed, and what a revealed connection joins.
    const full = new Set<string>();
    for (const r of revealed) {
        const ends = n.connections.get(r) ?? edges.get(r);
        if (ends) for (const e of ends) full.add(e);
        if (!n.connections.has(r)) full.add(r);
    }
    // What holds something shown: its frame, title and label show too.
    const holders = new Set<string>();
    for (const f of full) for (const a of chain(f)) holders.add(a);
    const element = (u: string) => holders.has(u) || chain(u).some(a => full.has(a));
    const shown = (own: string): boolean => {
        if (!own) return true;
        if (own.includes('|')) return own.split('|').some(shown);
        if (n.connections.has(own)) return revealed.has(own);
        if (own.endsWith('#highlight')) return false;
        const join = layout.joins.get(own);
        if (join) return element(join[0]) && element(join[1]);
        // A graph's edge (and its weight) shows when it, or the whole graph, is revealed; never by its ends alone.
        if (edges.has(own)) return chain(own).some(a => full.has(a));
        return element(own.split('#')[0]!);
    };
    return p => shown(ownerOf(p));
}

/** How a primitive is drawn: shown, as a silhouette (its outline alone, faint), or not at all. */
export type Look = 'shown' | 'silhouette' | 'hidden';

/**
 * Each primitive's look. With `silhouettes`, what isn't revealed yet keeps its shape, faint and empty: outlines and
 * lines without a word, a value, a formula or a label, so the learner sees how much there is to build but not what it
 * says. Highlights and a link label's backing stay out of it (they would give away where the solution's moment is).
 */
export function looks(n: Normalized, layout: Pick<Layout, 'joins' | 'prims'>, reveal: Reveal, silhouettes = false): Look[] {
    const shown = disclosure(n, layout, reveal);
    return layout.prims.map(p => shown(p) ? 'shown'
        : !silhouettes || p.t === 'text' || p.t === 'math' || /\bsv-label-bg\b/.test(p.cls) || ownerOf(p).endsWith('#highlight') ? 'hidden'
        : 'silhouette');
}
