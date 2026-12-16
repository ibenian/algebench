/**
 * How the presenter's hand moves into a stroke and along it: one motion, never stopping where the stroke starts. It
 * comes in on a curve that already heads the way the stroke goes, at the speed the stroke begins with. Pure maths, for
 * presenter.ts to play.
 */
export interface Point { x: number; y: number }

export interface StrokeMotion {
    /** How long the way to the stroke takes, in ms; the stroke's own time follows. */
    approachMs: number;
    /** Where the hand is on its way in, t from 0 to 1. */
    approach(t: number): Point;
    /** How much of the stroke is drawn, t from 0 to 1. */
    drawn(t: number): number;
}

/** How fast a stroke starts, for its length and time: 1 is its average speed. */
const START_PACE = 1.3;

/** The time a hand takes to go `d` px. */
export const reachMs = (d: number): number => Math.min(900, 220 + d * .9);

/**
 * From `from` (at rest) into a stroke that starts at `start` heading to `ahead`, `length` px long and drawn in `strokeMs`.
 */
export function strokeMotion(from: Point, start: Point, ahead: Point, length: number, strokeMs: number): StrokeMotion {
    const dx = start.x - from.x, dy = start.y - from.y, d = Math.hypot(dx, dy);
    const approachMs = d < 2 ? 0 : reachMs(d);
    const hx = ahead.x - start.x, hy = ahead.y - start.y, h = Math.hypot(hx, hy) || 1, ux = hx / h, uy = hy / h;
    // A stroke that heads back the way the hand came: it slows to turn, rather than swinging past and returning.
    const along = d < 2 ? 0 : Math.max(0, (dx * ux + dy * uy) / d * .6 + .4);
    // px per ms at the join, the same on both sides of it; never so fast for the way in that its curve swings out.
    const speed = approachMs ? Math.min(START_PACE * length / strokeMs, 1.5 * d / approachMs) * along : 0;
    const mx = ux * speed * approachMs, my = uy * speed * approachMs;
    const pace = speed * strokeMs / Math.max(1, length);
    return {
        approachMs,
        approach: t => {
            const p = t * t * (3 - 2 * t), v = t * t * (t - 1);
            return {x: from.x + dx * p + mx * v, y: from.y + dy * p + my * v};
        },
        drawn: t => Math.min(1, Math.max(0, pace * t * (1 - t) * (1 - t) + t * t * (3 - 2 * t))),
    };
}
