/** Structural diagrams, the geometry both layout and routing use: rects, points and what crosses what. */

export interface Pt { x: number; y: number; }
export interface Rect { x: number; y: number; w: number; h: number; }
/** Where a link may end: an element's outline, a circle when `round`. */
export interface Anchor extends Rect { round?: boolean; }

export const union = (a: Rect | null, b: Rect): Rect => {
    if (!a) return {...b};
    const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
    return {x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y};
};
export const inflate = (r: Rect, d: number): Rect => ({x: r.x - d, y: r.y - d, w: r.w + 2 * d, h: r.h + 2 * d});
export const center = (r: Rect): Pt => ({x: r.x + r.w / 2, y: r.y + r.h / 2});
export const overlaps = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
export const contains = (a: Rect, b: Rect): boolean => b.x >= a.x - 0.5 && b.y >= a.y - 0.5 && b.x + b.w <= a.x + a.w + 0.5 && b.y + b.h <= a.y + a.h + 0.5;
export const dist = (a: Pt, b: Pt): number => Math.hypot(b.x - a.x, b.y - a.y);

/** Does the segment a→b pass through the rect (Liang–Barsky)? */
export function segmentHits(a: Pt, b: Pt, r: Rect): boolean {
    let t0 = 0, t1 = 1;
    const dx = b.x - a.x, dy = b.y - a.y;
    const p = [-dx, dx, -dy, dy], q = [a.x - r.x, r.x + r.w - a.x, a.y - r.y, r.y + r.h - a.y];
    for (let i = 0; i < 4; i++) {
        if (p[i] === 0) {if (q[i]! < 0) return false; continue;}
        const t = q[i]! / p[i]!;
        if (p[i]! < 0) {if (t > t1) return false; if (t > t0) t0 = t;}
        else {if (t < t0) return false; if (t < t1) t1 = t;}
    }
    return t1 - t0 > 1e-6;
}

/** Do two segments cross (properly, not merely touch at an end)? */
export function segmentsCross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
    const o = (p: Pt, q: Pt, r: Pt) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
    return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}

/** Where the ray from inside `r` toward `toward` leaves its outline (the circle, for a round anchor). */
export function boundaryPoint(r: Anchor, toward: Pt): Pt {
    const c = center(r), dx = toward.x - c.x, dy = toward.y - c.y;
    if (!dx && !dy) return c;
    if (r.round) {const k = (Math.min(r.w, r.h) / 2) / Math.hypot(dx, dy); return {x: c.x + dx * k, y: c.y + dy * k};}
    const k = Math.min(dx ? (r.w / 2) / Math.abs(dx) : Infinity, dy ? (r.h / 2) / Math.abs(dy) : Infinity);
    return {x: c.x + dx * k, y: c.y + dy * k};
}

/** A polyline drawn with its corners rounded. */
export function roundedPath(pts: Pt[], radius = 8): string {
    if (pts.length < 2) return '';
    const f = (n: number) => Math.round(n * 10) / 10;
    let d = `M${f(pts[0]!.x)},${f(pts[0]!.y)}`;
    for (let i = 1; i < pts.length - 1; i++) {
        const p = pts[i - 1]!, q = pts[i]!, n = pts[i + 1]!;
        const r = Math.min(radius, dist(p, q) / 2, dist(q, n) / 2);
        const a = {x: q.x + (p.x - q.x) * r / (dist(p, q) || 1), y: q.y + (p.y - q.y) * r / (dist(p, q) || 1)};
        const b = {x: q.x + (n.x - q.x) * r / (dist(q, n) || 1), y: q.y + (n.y - q.y) * r / (dist(q, n) || 1)};
        d += ` L${f(a.x)},${f(a.y)} Q${f(q.x)},${f(q.y)} ${f(b.x)},${f(b.y)}`;
    }
    const last = pts[pts.length - 1]!;
    return d + ` L${f(last.x)},${f(last.y)}`;
}

/** A cubic Bézier, sampled into a polyline (for hit tests and for where its label goes). */
export function sampleCubic(p0: Pt, c0: Pt, c1: Pt, p1: Pt, n = 24): Pt[] {
    const out: Pt[] = [];
    for (let i = 0; i <= n; i++) {
        const t = i / n, u = 1 - t;
        out.push({x: u * u * u * p0.x + 3 * u * u * t * c0.x + 3 * u * t * t * c1.x + t * t * t * p1.x, y: u * u * u * p0.y + 3 * u * u * t * c0.y + 3 * u * t * t * c1.y + t * t * t * p1.y});
    }
    return out;
}

/** The point a fraction of the way along a polyline (halfway by default), and the direction there. */
export function midway(pts: Pt[], fraction = 0.5): {at: Pt; dx: number; dy: number} {
    const total = pts.slice(1).reduce((s, p, i) => s + dist(pts[i]!, p), 0);
    let left = total * fraction;
    for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1]!, b = pts[i]!, d = dist(a, b);
        if (d >= left && d > 0) return {at: {x: a.x + (b.x - a.x) * left / d, y: a.y + (b.y - a.y) * left / d}, dx: (b.x - a.x) / d, dy: (b.y - a.y) / d};
        left -= d;
    }
    return {at: pts[0] ?? {x: 0, y: 0}, dx: 1, dy: 0};
}
