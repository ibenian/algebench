/**
 * Structural diagrams, link routing: the author names two elements, the router finds the way between them. Each
 * link is tried several ways — straight, a smooth curve, and right-angled routes leaving and entering by each
 * side — and the cheapest wins: short, few bends, and above all not through anything it doesn't connect (cells,
 * nodes, labels, earlier links). Ends sit on the elements' outlines; several links on one side share it out.
 */
import type {Link, Side} from './model.js';
import {type Anchor, type Pt, type Rect, boundaryPoint, center, dist, inflate, midway, overlaps, sampleCubic, segmentHits, segmentsCross} from './geometry.js';
import {type Measure, type Obstacle, type Prim, arrowPrims} from './layout.js';

const NORMAL: Record<Side, Pt> = {top: {x: 0, y: -1}, bottom: {x: 0, y: 1}, left: {x: -1, y: 0}, right: {x: 1, y: 0}};
const SIDES: Side[] = ['top', 'bottom', 'left', 'right'];
const STUB = 14;
/** The least a link runs straight into an end after its last turn: its arrowhead (7) and a little line before it. */
const ARROW_ROOM = 12;
/** Lanes a side channel has, and how far apart: links that would share one run side by side instead. */
const LANES = 3, LANE = 10;
/** A route this costly crosses something it doesn't connect (cost() charges 900 a fault). */
const BLOCKED = 900;
/** A route costing this much more than the direct distance is a long way round. */
const DETOUR = 120;
/** Off the middle of a side: these fractions of its length from the middle, at this extra cost per end. */
const OFF_MIDDLE = [0.3, 0.42], OFF_MIDDLE_COST = 40;
/** Running along a frame's border. */
const ALONG_FRAME = 80;
const frameEdges = (f: Rect): [Pt, Pt][] => [[{x: f.x, y: f.y}, {x: f.x + f.w, y: f.y}], [{x: f.x + f.w, y: f.y}, {x: f.x + f.w, y: f.y + f.h}],
    [{x: f.x, y: f.y + f.h}, {x: f.x + f.w, y: f.y + f.h}], [{x: f.x, y: f.y}, {x: f.x, y: f.y + f.h}]];

interface Candidate { pts: Pt[]; kind: 'line' | 'round' | 'cubic'; cost: number; sides?: [Side, Side]; offs?: [number, number]; }

/** A point on a side of an anchor, `offset` along it from the middle. */
function port(a: Anchor, side: Side, offset = 0): Pt {
    const c = center(a);
    if (a.round) {
        const n = NORMAL[side], r = a.w / 2;
        return {x: c.x + n.x * r + (n.y ? offset : 0), y: c.y + n.y * r + (n.x ? offset : 0)};
    }
    switch (side) {
        case 'top': return {x: c.x + offset, y: a.y};
        case 'bottom': return {x: c.x + offset, y: a.y + a.h};
        case 'left': return {x: a.x, y: c.y + offset};
        case 'right': return {x: a.x + a.w, y: c.y + offset};
    }
}

/** How long two axis-parallel segments run side by side, closer than a link's width apart (0: they don't). */
function sideBySide(a: Pt, b: Pt, c: Pt, d: Pt): number {
    const near = 9, overlap = 12;
    let run = 0;
    if (a.x === b.x && c.x === d.x && Math.abs(a.x - c.x) < near) run = Math.min(Math.max(a.y, b.y), Math.max(c.y, d.y)) - Math.max(Math.min(a.y, b.y), Math.min(c.y, d.y));
    else if (a.y === b.y && c.y === d.y && Math.abs(a.y - c.y) < near) run = Math.min(Math.max(a.x, b.x), Math.max(c.x, d.x)) - Math.max(Math.min(a.x, b.x), Math.min(c.x, d.x));
    return run > overlap ? run : 0;
}
const alongside = (a: Pt, b: Pt, c: Pt, d: Pt): boolean => sideBySide(a, b, c, d) > 0;

/** An end's own small marks: its index, its pointer label. */
const own = (owner: string, end: string) => owner.startsWith(end + '#');
const related = (owner: string, end: string) => owner === end || owner.startsWith(end + '.') || end.startsWith(owner + '.');

/** Drop points that lie on a straight line between their neighbors. */
function simplify(pts: Pt[]): Pt[] {
    const out: Pt[] = [];
    for (const p of pts) {
        if (out.length && dist(out[out.length - 1]!, p) < 0.5) continue;
        if (out.length >= 2) {
            const a = out[out.length - 2]!, b = out[out.length - 1]!;
            if (Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) < 0.5) {out[out.length - 1] = p;continue;}
        }
        out.push(p);
    }
    return out;
}

export function routeLinks(links: Link[], anchors: Map<string, Anchor>, obstacles: Obstacle[], measure: Measure, frames: Rect[] = []): Prim[] {
    // One-to-many and many-to-one links are drawn as one link per pair.
    const pairs = links.flatMap(l => l.from.flatMap(f => l.to.map(t => ({link: l, from: f, to: t}))))
        .filter(p => anchors.has(p.from) && anchors.has(p.to) && p.from !== p.to);
    const drawn: Pt[][] = [];
    const labels: Rect[] = [];

    const cost = (pts: Pt[], from: string, to: string): number => {
        let c = 0, bends = 0;
        for (let i = 1; i < pts.length; i++) c += dist(pts[i - 1]!, pts[i]!);
        bends = Math.max(0, pts.length - 2);
        const a = anchors.get(from)!, b = anchors.get(to)!;
        for (let i = 1; i < pts.length; i++) {
            const p = pts[i - 1]!, q = pts[i]!;
            for (const o of obstacles) {
                if (related(o.owner, from) || related(o.owner, to) || !segmentHits(p, q, inflate(o, 3))) continue;
                // Crossing an end's own index or pointer is a blemish; crossing anything else is a fault.
                c += own(o.owner, from) || own(o.owner, to) ? 120 : 900;
            }
            // Through its own ends' insides is as bad. Every piece counts, the first and last too: a route whose turn
            // outside an end lines up with the piece before it simplifies into one straight run that crosses the end
            // and stops on its far side (a link from the right arriving at a cell's left border).
            if (segmentHits(p, q, inflate(a, -1))) c += 900;
            if (segmentHits(p, q, inflate(b, -1))) c += 900;
            for (const other of drawn) for (let j = 1; j < other.length; j++) {
                const r = other[j - 1]!, t = other[j]!;
                if (segmentsCross(p, q, r, t)) c += 30;
                // Lying on another link, the more the longer: past a short stretch, worse than crossing it twice to
                // take a lane of its own (the eye can't tell which line is which where they lie together).
                else {const run = sideBySide(p, q, r, t);if (run) c += 60 + run;}
            }
            for (const r of labels) if (segmentHits(p, q, r)) c += 200;
            // Running along a group's frame, on its border: it reads as part of the frame. Crossing one is fine.
            for (const f of frames) for (const [e0, e1] of frameEdges(f)) if (alongside(p, q, e0, e1)) c += ALONG_FRAME;
        }
        return c + bends * 16;
    };

    const straight = (a: Anchor, b: Anchor): Pt[] => [boundaryPoint(a, center(b)), boundaryPoint(b, center(a))];
    const curved = (a: Anchor, b: Anchor, sa: Side, sb: Side, oa: number, ob: number): Pt[] => {
        const p0 = port(a, sa, oa), p1 = port(b, sb, ob), d = Math.max(30, dist(p0, p1) * 0.4);
        return [p0, {x: p0.x + NORMAL[sa].x * d, y: p0.y + NORMAL[sa].y * d}, {x: p1.x + NORMAL[sb].x * d, y: p1.y + NORMAL[sb].y * d}, p1];
    };
    /** Right-angled routes from side `sa` of a to side `sb` of b: L-shapes, Z-shapes, and detours around. */
    /** How far a link runs straight out of a side before turning: past the end's own marks there (its index). */
    const stubFor = (a: Anchor, side: Side, p: Pt, end: string): number => {
        const n = NORMAL[side];
        let len = STUB;
        for (const o of obstacles) {
            if (!o.owner.startsWith(end + '#')) continue;
            const strip = n.y ? {x: p.x - 3, y: n.y > 0 ? p.y : p.y - 40, w: 6, h: 40} : {x: n.x > 0 ? p.x : p.x - 40, y: p.y - 3, w: 40, h: 6};
            if (!overlaps(strip, o)) continue;
            const far = n.y > 0 ? o.y + o.h - p.y : n.y < 0 ? p.y - o.y : n.x > 0 ? o.x + o.w - p.x : p.x - o.x;
            len = Math.max(len, far + 8);
        }
        return len;
    };
    const orthogonal = (a: Anchor, b: Anchor, sa: Side, sb: Side, oa: number, ob: number, from: string, to: string, laned = false): Pt[][] => {
        const p0 = port(a, sa, oa), p1 = port(b, sb, ob);
        let s0 = stubFor(a, sa, p0, from), s1 = stubFor(b, sb, p1, to);
        // Facing sides closer than two stubs (one step just over the next): both stubs meet halfway across the gap,
        // so the route still runs out, across and in, rather than overshooting and hooking back.
        const na = NORMAL[sa], nb = NORMAL[sb];
        if (na.x === -nb.x && na.y === -nb.y) {
            const gap = (p1.x - p0.x) * na.x + (p1.y - p0.y) * na.y;
            if (gap > 4 && s0 + s1 > gap) s0 = s1 = gap / 2;
        }
        const q0 = {x: p0.x + NORMAL[sa].x * s0, y: p0.y + NORMAL[sa].y * s0}, q1 = {x: p1.x + NORMAL[sb].x * s1, y: p1.y + NORMAL[sb].y * s1};
        const ys = [q0.y, q1.y, (q0.y + q1.y) / 2], xs = [q0.x, q1.x, (q0.x + q1.x) / 2];
        // Channels just outside everything in the way, above, below, left and right of it.
        const box = [a, b, ...obstacles].reduce((r, o) => ({x0: Math.min(r.x0, o.x), y0: Math.min(r.y0, o.y), x1: Math.max(r.x1, o.x + o.w), y1: Math.max(r.y1, o.y + o.h)}), {x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity});
        // Just past both ends' stubs, and just outside everything in the way.
        const out = STUB + 6;
        // Routed again beside links already drawn (`laned`), the channels outside everything also have lanes a link's
        // width apart (one nearer, the rest further out): it takes another lane rather than lying on one in use.
        const lanes = (v: number, dir: number) => laned ? Array.from({length: LANES + 1}, (_, k) => v + dir * (k - 1) * LANE) : [v];
        ys.push(Math.min(a.y, b.y) - out, Math.max(a.y + a.h, b.y + b.h) + out, ...lanes(box.y0 - 12, -1), ...lanes(box.y1 + 12, 1));
        xs.push(Math.min(a.x, b.x) - out, Math.max(a.x + a.w, b.x + b.w) + out, ...lanes(box.x0 - 12, -1), ...lanes(box.x1 + 12, 1));
        const routes: Pt[][] = [[p0, q0, {x: q1.x, y: q0.y}, q1, p1], [p0, q0, {x: q0.x, y: q1.y}, q1, p1]];
        for (const y of ys) routes.push([p0, q0, {x: q0.x, y}, {x: q1.x, y}, q1, p1]);
        for (const x of xs) routes.push([p0, q0, {x, y: q0.y}, {x, y: q1.y}, q1, p1]);
        // Detours around both ways: out to a side channel, along another, then in.
        for (const x of xs) for (const y of ys) {
            if (NORMAL[sa].x) routes.push([p0, q0, {x, y: q0.y}, {x, y}, {x: q1.x, y}, q1, p1]);
            else routes.push([p0, q0, {x: q0.x, y}, {x, y}, {x, y: q1.y}, q1, p1]);
        }
        // A route leaves a and enters b outward from their sides, never doubling back over a stub.
        const dot = (p: Pt, q: Pt, n: Pt) => (q.x - p.x) * n.x + (q.y - p.y) * n.y;
        // Nor turns inside a stub: a channel between the stub's end and the side would leave the last piece (where the
        // arrowhead goes) too short to be seen arriving.
        // Nor turns so close to an end that its last piece, where the arrowhead goes, is too short to be seen arriving:
        // the turn's lane moves out (both corners on it) to leave that room.
        const roomy = (r: Pt[]): Pt[] => {
            const ends: [number, number, number, Side][] = [[r.length - 1, r.length - 2, r.length - 3, sb], [0, 1, 2, sa]];
            for (const [e, t, u, side] of ends) {
                if (r.length < 3) break;
                const n = NORMAL[side], need = Math.min(side === sb ? s1 : s0, ARROW_ROOM);
                const piece = dist(r[e]!, r[t]!);
                if (piece >= need - 0.5) continue;
                const at = {x: r[e]!.x + n.x * need, y: r[e]!.y + n.y * need};
                // Only a lane across the side's normal (the turn before the end) moves; the end itself stays.
                if (n.x && Math.abs(r[t]!.x - r[u]!.x) < 0.5) {r[t] = {...r[t]!, x: at.x};r[u] = {...r[u]!, x: at.x};}
                else if (n.y && Math.abs(r[t]!.y - r[u]!.y) < 0.5) {r[t] = {...r[t]!, y: at.y};r[u] = {...r[u]!, y: at.y};}
            }
            return r;
        };
        return routes.filter(r => dot(r[1]!, r[2]!, NORMAL[sa]) >= -0.5 && dot(r[r.length - 3]!, r[r.length - 2]!, NORMAL[sb]) <= 0.5)
            .map(simplify).filter(r => r.length >= 2).map(r => simplify(roomy(r)));
    };

    const choose = (from: string, to: string, link: Link, fixed?: {sa: Side; sb: Side; oa: number; ob: number}, opts: {orthoOnly?: boolean} = {}): Candidate => {
        const a = anchors.get(from)!, b = anchors.get(to)!;
        const cands: Candidate[] = [];
        if (!fixed && (link.route === 'auto' || link.route === 'straight') && !link.fromSide && !link.toSide) {
            const s = straight(a, b);
            cands.push({pts: s, kind: 'line', cost: cost(s, from, to) - (link.route === 'straight' ? 1e6 : 6)});
        }
        const sideList = (forced: Side | undefined, fx: Side | undefined) => fx ? [fx] : forced ? [forced] : SIDES;
        for (const sa of sideList(link.fromSide, fixed?.sa)) for (const sb of sideList(link.toSide, fixed?.sb)) {
            const oa = fixed?.oa ?? 0, ob = fixed?.ob ?? 0;
            // Sides facing away from the other end make long hooks: skip them unless asked for.
            const ca = center(a), cb = center(b);
            const facing = (s: Side, from: Pt, to: Pt) => NORMAL[s].x * (to.x - from.x) + NORMAL[s].y * (to.y - from.y) > -10;
            if (!link.fromSide && !fixed && !facing(sa, ca, cb)) continue;
            if (!link.toSide && !fixed && !facing(sb, cb, ca)) continue;
            if ((link.route === 'auto' && !opts.orthoOnly) || link.route === 'curved') {
                const c = curved(a, b, sa, sb, oa, ob), sampled = sampleCubic(c[0]!, c[1]!, c[2]!, c[3]!, 20);
                cands.push({pts: c, kind: 'cubic', cost: cost(sampled, from, to) + 10 - (link.route === 'curved' ? 1e6 : 0), sides: [sa, sb]});
            }
            if (link.route === 'auto' || link.route === 'orthogonal') for (const r of orthogonal(a, b, sa, sb, oa, ob, from, to, !!opts.orthoOnly))
                cands.push({pts: r, kind: 'round', cost: cost(r, from, to) - (link.route === 'orthogonal' ? 1e6 : 0), sides: [sa, sb]});
        }
        if (!cands.length) {const s = straight(a, b); return {pts: s, kind: 'line', cost: 0};}
        let best = cands.reduce((m, c) => c.cost < m.cost ? c : m);
        // The middle of a side blocked (a frame's title over the box, a label): every way in through the middles hits
        // something. Then try off the middle too, a third of the way to each corner, so the link still comes in
        // straight, beside what is in the way, rather than detouring round to another side.
        // Also when the best way is a long way round (a detour well past the direct distance).
        const direct = Math.abs(center(a).x - center(b).x) + Math.abs(center(a).y - center(b).y);
        if (!fixed && (best.cost >= BLOCKED || best.cost > direct + DETOUR) && link.route !== 'straight' && link.route !== 'curved') {
            const along = (x: Anchor, s: Side) => OFF_MIDDLE.flatMap(f => {const d = (s === 'top' || s === 'bottom' ? x.w : x.h) * f; return [-d, d];});
            for (const sa of sideList(link.fromSide, undefined)) for (const sb of sideList(link.toSide, undefined))
                for (const oa of [0, ...along(a, sa)]) for (const ob of [0, ...along(b, sb)]) {
                    if (!oa && !ob) continue;
                    for (const r of orthogonal(a, b, sa, sb, oa, ob, from, to)) {
                        const c = cost(r, from, to) + OFF_MIDDLE_COST * ((oa ? 1 : 0) + (ob ? 1 : 0));
                        if (c < best.cost) best = {pts: r, kind: 'round', cost: c, sides: [sa, sb], offs: [oa, ob]};
                    }
                }
        }
        return best;
    };

    // First pass: each link's best way; then links sharing a side of an element spread out along it, and are
    // routed again from their own ports.
    const first = pairs.map(p => ({...p, c: choose(p.from, p.to, p.link)}));
    const users = new Map<string, number[]>();
    first.forEach((f, i) => {
        if (!f.c.sides) return;
        for (const [end, side] of [[f.from, f.c.sides[0]], [f.to, f.c.sides[1]]] as const) {
            const k = `${end}|${side}`;
            users.set(k, [...(users.get(k) ?? []), i]);
        }
    });
    const offsetFor = (i: number, end: string, side: Side): number => {
        const list = users.get(`${end}|${side}`) ?? [];
        if (list.length < 2) return 0;
        const a = anchors.get(end)!, room = (side === 'top' || side === 'bottom' ? a.w : a.h) * 0.6;
        // Order the sharers by where their other ends are, so they don't cross each other.
        const other = (j: number) => {const f = first[j]!, o = center(anchors.get(f.from === end ? f.to : f.from)!); return side === 'top' || side === 'bottom' ? o.x : o.y;};
        const sorted = [...list].sort((x, y) => other(x) - other(y));
        const step = Math.min(12, room / (list.length - 1));
        return (sorted.indexOf(i) - (list.length - 1) / 2) * step;
    };

    const prims: Prim[] = [];
    const labelled = new Set<Link>();
    const toLabel: {f: (typeof first)[number]; pts: Pt[]; own: number}[] = [];
    first.forEach((f, i) => {
        let c = f.c;
        if (c.sides) {
            // Spread along a shared side, from where the first pass put it (off the middle, if it had to be).
            const oa = offsetFor(i, f.from, c.sides[0]), ob = offsetFor(i, f.to, c.sides[1]);
            // A right-angled route stays right-angled (its lanes then keep it off the links already drawn).
            if (oa || ob) c = choose(f.from, f.to, f.link, {sa: c.sides[0], sb: c.sides[1], oa: oa + (c.offs?.[0] ?? 0), ob: ob + (c.offs?.[1] ?? 0)}, {orthoOnly: c.kind === 'round'});
            // The first pass saw no other link. A right-angled route that now lies on (or crosses) one drawn before it
            // is routed again, right-angled still and from the same sides: a lane beside it, not on it.
            else if (c.kind === 'round' && drawn.length && cost(c.pts, f.from, f.to) > c.cost + 0.5) {
                const again = choose(f.from, f.to, f.link, {sa: c.sides[0], sb: c.sides[1], oa: c.offs?.[0] ?? 0, ob: c.offs?.[1] ?? 0}, {orthoOnly: true});
                if (again.kind === 'round') c = again;
            }
        }
        const pts = c.kind === 'cubic' ? sampleCubic(c.pts[0]!, c.pts[1]!, c.pts[2]!, c.pts[3]!, 20) : c.pts;
        drawn.push(pts);
        const cls = `sv-link line-${f.link.line}${f.link.tone ? ` tone-${f.link.tone}` : ''}`;
        const kind = c.kind === 'cubic' ? 'cubic' : c.kind;
        const withEnd = (path: Pt[], k: typeof kind) => f.link.arrow === 'end' || f.link.arrow === 'both' ? arrowPrims(path, cls, 7, k) : [{t: 'path', pts: path, kind: k, cls} as Prim];
        let out = withEnd(c.pts, kind);
        if (f.link.arrow === 'start' || f.link.arrow === 'both') {
            // An arrowhead at the start: draw the path reversed from its first piece's end.
            const rev = [...out[0]!.t === 'path' ? (out[0] as {pts: Pt[]}).pts : c.pts].reverse();
            const head = arrowPrims(rev, cls, 7, kind);
            out = [{...head[0]!, pts: [...(head[0] as {pts: Pt[]}).pts].reverse()} as Prim, ...out.slice(1), head[1]!];
        }
        for (const p of out) p.own = f.link.id;
        prims.push(...out);
        // A link to several elements says its label once: placed when every link is drawn (below).
        if (f.link.label !== undefined && !labelled.has(f.link)) {labelled.add(f.link);toLabel.push({f, pts, own: drawn.length - 1});}
    });
    // Labels last, once every route is chosen: a label is no obstacle a later link must go round (lanes beside each
    // other stay a link's width apart, closer than a label is wide). Each goes where it is clear of every outline,
    // every earlier label and the other links' lines: the middle first, then along its line and to either side.
    for (const {f, pts, own: mine} of toLabel) {
        const size = 11, w = measure.text(f.link.label!, size) + 8, h = size * 1.4;
        const box = (at: Pt, dx: number, dy: number): Rect => ({x: at.x - w / 2 + dx, y: at.y - h / 2 + dy, w, h});
        const onOther = (r: Rect) => drawn.some((d, k) => k !== mine && d.slice(1).some((q, j) => segmentHits(d[j]!, q, r)));
        const clear = (r: Rect, strict: boolean) => !obstacles.some(o => overlaps(r, inflate(o, 2))) && !labels.some(l => overlaps(r, inflate(l, 2))) && (!strict || !onOther(r));
        let r = box(midway(pts).at, 0, 0);
        search: for (const strict of [true, false]) for (const t of [0.5, 0.35, 0.65, 0.2, 0.8]) {
            const at = midway(pts, t).at;
            for (const [dx, dy] of [[0, 0], [0, -h * 0.8], [0, h * 0.8], [w / 2 + 6, 0], [-w / 2 - 6, 0]] as const) {
                const c = box(at, dx, dy);
                if (clear(c, strict)) {r = c;break search;}
            }
        }
        labels.push(r);
        prims.push({t: 'rect', ...r, r: 3, cls: 'sv-label-bg', own: f.link.id}, {t: 'text', x: r.x + w / 2, y: r.y + h / 2, text: f.link.label!, size, cls: `sv-link-label${f.link.tone ? ` tone-${f.link.tone}` : ''}`, anchor: 'middle', own: f.link.id});
    }
    return prims;
}
