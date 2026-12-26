/**
 * Where the live voice looks closer. It sees every picture at a low resolution, so small text is a blur to it; it names
 * the thing to look at (things.ts), or a part of the picture, rather than giving coordinates, which it guesses badly from a blur.
 */
/** Parts of the view, from 0 to 1. */
export interface Box { x: number; y: number; w: number; h: number }
/** `drawing`: that one alone and all of it, also what is scrolled out of sight. */
export type Zoom = { area: Area; closer: boolean } | { thing: string } | { drawing: Element; name: string };
/** A rectangle on the page. */
export interface Edges { left: number; top: number; right: number; bottom: number }

/** Each is half as wide and high as the picture, and overlaps the next: a near miss still shows what was meant. */
const AREAS = {
    'top left': [0, 0], 'top': [1, 0], 'top right': [2, 0],
    'left': [0, 1], 'center': [1, 1], 'right': [2, 1],
    'bottom left': [0, 2], 'bottom': [1, 2], 'bottom right': [2, 2],
} as const;
export type Area = keyof typeof AREAS;
/** Beyond this a picture shows only a few letters. */
const SMALLEST = 1 / 8;

export function areaNamed(value: unknown): Area | undefined {
    return typeof value === 'string' && Object.hasOwn(AREAS, value) ? value as Area : undefined;
}

export function zoomBox(area: Area, within: Box = { x: 0, y: 0, w: 1, h: 1 }): Box {
    if (within.w / 2 < SMALLEST) throw new Error('This is as close as it gets.');
    const [col, row] = AREAS[area];
    return { x: within.x + col * within.w / 4, y: within.y + row * within.h / 4, w: within.w / 2, h: within.h / 2 };
}

/** What stands around a thing is seen too: the picture is this much wider and higher than it. */
const ROOM = 1.2;
/** At least this much of the page, and no longer than this for its width: a lone letter or line says little. */
const LEAST_PX = 80, LONGEST_SHAPE = 4;

/** The part of the view that shows a thing with some room around it. */
export function boxAround(thing: Edges, view: Edges): Box {
    const W = view.right - view.left, H = view.bottom - view.top;
    // Only what is in view of it can be shown.
    const left = Math.max(thing.left, view.left), right = Math.min(thing.right, view.right);
    const top = Math.max(thing.top, view.top), bottom = Math.min(thing.bottom, view.bottom);
    if (right <= left || bottom <= top) throw new Error('It is outside the view now. Move the view to it first.');
    let w = Math.max((right - left) * ROOM, LEAST_PX), h = Math.max((bottom - top) * ROOM, LEAST_PX);
    w = Math.min(Math.max(w, h / LONGEST_SHAPE), W);
    h = Math.min(Math.max(h, w / LONGEST_SHAPE), H);
    const x = Math.min(Math.max((left + right) / 2 - w / 2, view.left), view.right - w) - view.left;
    const y = Math.min(Math.max((top + bottom) / 2 - h / 2, view.top), view.bottom - h) - view.top;
    return { x: x / W, y: y / H, w: w / W, h: h / H };
}

const plain = (s: string) => s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** How well a name fits what something is called or says: 2 the same, 1 part of it, 0 not. */
export function fits(name: string, said: string): number {
    const n = plain(name), s = plain(said);
    if (!n || !s) return 0;
    if (n === s) return 2;
    return n.length > 2 && ` ${s} `.includes(` ${n} `) ? 1 : 0;
}
