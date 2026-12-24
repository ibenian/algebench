/** Pure framing maths for camera focus mode: what box to show, and whether the camera must move. */
export type Vec3 = [number, number, number];
export interface Box { min: Vec3; max: Vec3; }
/** The camera's orthonormal viewing basis (world): right, up, and forward (towards the target). */
export interface Basis { right: Vec3; up: Vec3; forward: Vec3; }
export interface Frame { center: Vec3; distance: number; }

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** The smallest box containing every given box; null when there are none. */
export function unionBoxes(boxes: Array<Box | null | undefined>): Box | null {
    let out: Box | null = null;
    for (const b of boxes) {
        if (!b) continue;
        out = out ? { min: [0, 1, 2].map(i => Math.min(out!.min[i]!, b.min[i]!)) as Vec3, max: [0, 1, 2].map(i => Math.max(out!.max[i]!, b.max[i]!)) as Vec3 }
                  : { min: [...b.min] as Vec3, max: [...b.max] as Vec3 };
    }
    return out;
}

/** The box around a set of points, padded by `pad` on every side; null for no points. */
export function boxOfPoints(points: Vec3[], pad = 0): Box | null {
    if (!points.length) return null;
    const min: Vec3 = [Infinity, Infinity, Infinity], max: Vec3 = [-Infinity, -Infinity, -Infinity];
    for (const p of points) for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i]!, p[i]! - pad); max[i] = Math.max(max[i]!, p[i]! + pad); }
    return { min, max };
}

function corners(box: Box): Vec3[] {
    const out: Vec3[] = [];
    for (const x of [box.min[0], box.max[0]]) for (const y of [box.min[1], box.max[1]]) for (const z of [box.min[2], box.max[2]]) out.push([x, y, z]);
    return out;
}

export interface FitOptions {
    /** Extra room around the box, as a fraction of its size (0.3 = 30%). */
    margin: number;
    /** Never frame less than this half-height (world units): keeps context, avoids zooming onto one cell. */
    minHalfHeight: number;
    /** Never move further away than this. */
    maxDistance: number;
}

/**
 * Where to look and how far away, keeping the current viewing direction: the box centre, at the distance
 * that fits the box (plus margin) in a perspective view with vertical field of view `fovY` (radians).
 */
export function fitBox(box: Box, basis: Basis, fovY: number, aspect: number, opts: FitOptions): Frame {
    const center: Vec3 = [0, 1, 2].map(i => (box.min[i]! + box.max[i]!) / 2) as Vec3;
    let hw = 0, hh = 0, hd = 0;
    for (const c of corners(box)) {
        const r = sub(c, center);
        hw = Math.max(hw, Math.abs(dot(r, basis.right)));
        hh = Math.max(hh, Math.abs(dot(r, basis.up)));
        hd = Math.max(hd, Math.abs(dot(r, basis.forward)));
    }
    const half = Math.max(hh, hw / Math.max(aspect, 1e-6), opts.minHalfHeight) * (1 + opts.margin);
    const distance = Math.min(opts.maxDistance, half / Math.tan(fovY / 2) + hd);
    return { center, distance };
}

/**
 * Hysteresis, so the camera stays put unless it has a reason to move: it refocuses when part of the box
 * falls outside the central `inner` share of the current view, or when the fitted distance differs from
 * the current one by more than the factor `zoom` either way (the changes became small on screen, or too big).
 */
export function needsRefocus(target: Vec3, distance: number, next: Frame, box: Box, basis: Basis, fovY: number, aspect: number,
                             inner = 0.85, zoom = 1.25): boolean {
    const t = Math.tan(fovY / 2);
    for (const c of corners(box)) {
        const r = sub(c, target);
        const depth = Math.max(1e-6, distance + dot(r, basis.forward));
        const vh = depth * t * inner;
        if (Math.abs(dot(r, basis.up)) > vh || Math.abs(dot(r, basis.right)) > vh * aspect) return true;
    }
    return next.distance < distance / zoom || next.distance > distance * zoom;
}

/** Something to keep in view: a world box, and how far (screen px) what is drawn at it reaches past its edges. */
export interface FocusItem { box: Box; pad: Insets; }
export interface Insets { left: number; right: number; top: number; bottom: number; }
export interface View { width: number; height: number; inset: Insets; }
interface Extent { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; pad: Insets; }

/** An item measured along the camera's axes (world units). */
function extentOf(item: FocusItem, basis: Basis): Extent {
    const cs = corners(item.box), along = (axis: Vec3) => cs.map(c => dot(c, axis));
    const x = along(basis.right), y = along(basis.up), z = along(basis.forward);
    return { x0: Math.min(...x), x1: Math.max(...x), y0: Math.min(...y), y1: Math.max(...y), z0: Math.min(...z), z1: Math.max(...z), pad: item.pad };
}

/** Whether every item, with what is drawn at it, is inside the view as the camera is now. */
export function itemsInView(items: FocusItem[], target: Vec3, distance: number, basis: Basis, fovY: number, view: View): boolean {
    const f = view.height / (2 * Math.tan(fovY / 2)), { inset } = view;
    return items.every(({ box, pad }) => corners(box).every(c => {
        const r = sub(c, target), s = f / Math.max(1e-6, distance + dot(r, basis.forward));
        const x = view.width / 2 + dot(r, basis.right) * s, y = view.height / 2 - dot(r, basis.up) * s;
        return x - pad.left >= inset.left && x + pad.right <= view.width - inset.right && y - pad.top >= inset.top && y + pad.bottom <= view.height - inset.bottom;
    }));
}

/**
 * The closest view, no closer than `minDistance`, that holds every item with what is drawn at it. Writing keeps its
 * size on screen while the scene scales, so each pair of items sets a limit: the scene between them must fit in what
 * their writing leaves of the view.
 */
export function fitItems(items: FocusItem[], basis: Basis, fovY: number, view: View, minDistance: number, maxDistance: number): Frame {
    const es = items.map(i => extentOf(i, basis)), f = view.height / (2 * Math.tan(fovY / 2)), { inset } = view;
    const w = view.width - inset.left - inset.right, h = view.height - inset.top - inset.bottom;
    const z0 = Math.min(...es.map(e => e.z0)), z1 = Math.max(...es.map(e => e.z1));
    let s = f / minDistance;   // px per world unit
    for (const a of es) for (const b of es) {
        const limit = (span: number, room: number) => { if (span > 1e-9) s = Math.min(s, Math.max(0, room) / span); };
        limit(a.x1 - b.x0, w - a.pad.right - b.pad.left);
        limit(a.y1 - b.y0, h - a.pad.top - b.pad.bottom);
    }
    const distance = Math.max(minDistance, Math.min(maxDistance, s > 0 ? f / s + (z1 - z0) / 2 : Infinity));
    s = f / distance;
    // Centred, writing included, in the part of the view that is free.
    const x = (Math.min(...es.map(e => e.x0 * s - e.pad.left)) + Math.max(...es.map(e => e.x1 * s + e.pad.right))) / 2 - (inset.left - inset.right) / 2;
    const y = (Math.min(...es.map(e => e.y0 * s - e.pad.bottom)) + Math.max(...es.map(e => e.y1 * s + e.pad.top))) / 2 - (inset.bottom - inset.top) / 2;
    const z = (z0 + z1) / 2;
    return { center: [0, 1, 2].map(i => basis.right[i]! * x / s + basis.up[i]! * y / s + basis.forward[i]! * z) as Vec3, distance };
}
