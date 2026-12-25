/**
 * Where the live voice looks closer. It sees every picture at a low resolution, so small text is a blur to it; it names
 * a part of the picture rather than giving coordinates, which it guesses badly from a blur.
 */
/** Parts of the view, from 0 to 1. */
export interface Box { x: number; y: number; w: number; h: number }
export interface Zoom { area: Area; closer: boolean }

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
