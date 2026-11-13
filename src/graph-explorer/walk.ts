// Walk mode: the learner stands on one concept and hops along its links to
// a neighbour, like moving a piece on a board. The neighbours are the moves:
// keyed clockwise from the top (1–9, 0, then letters), aimed at with the arrow keys, or
// clicked. Each hop leaves a trail; Backspace retraces it. This file is the
// pure part (state and geometry); the explorer drives it and the Cytoscape
// view draws it.

/**
 * The key for each move, in move order: 1–9, then 0, then letters (not f,
 * which fits the view, nor w, which ends the walk). A busy concept keeps
 * every neighbour one key away.
 */
export const MOVE_KEYS = '1234567890abcdeghijklmnopqrstuvxyz';

/** The move a key picks (its index in the move order), or -1. */
export function moveIndex(key: string): number {
    return key.length === 1 ? MOVE_KEYS.indexOf(key.toLowerCase()) : -1;
}

/** A neighbour as a move: where it sits on screen and the link that leads there. */
export interface Move { id: string; edge: string; x: number; y: number }

export type Direction = 'up' | 'down' | 'left' | 'right';

const DIR_ANGLE: Record<Direction, number> = { up: -Math.PI / 2, right: 0, down: Math.PI / 2, left: Math.PI };

/** Moves numbered clockwise from straight up, so the numbers follow the picture. */
export function orderMoves(from: { x: number; y: number }, moves: Move[]): Move[] {
    const turn = (m: Move) => {
        const a = Math.atan2(m.y - from.y, m.x - from.x) + Math.PI / 2;   // 0 = up, clockwise
        return (a + 2 * Math.PI) % (2 * Math.PI);
    };
    return [...moves].sort((a, b) => turn(a) - turn(b) || (a.id < b.id ? -1 : 1));
}

/**
 * The move an arrow key points at: within 80° of the arrow, the nearest,
 * with straighter ones preferred. `current` (the move aimed at now) is passed
 * over when another fits, so pressing the same arrow again cycles through the
 * moves that way. Null when nothing lies that way.
 */
export function aimAt(from: { x: number; y: number }, moves: Move[], dir: Direction, current?: string | null): string | null {
    const want = DIR_ANGLE[dir];
    const fits = moves.map((m) => {
        const dx = m.x - from.x, dy = m.y - from.y;
        let off = Math.abs(Math.atan2(dy, dx) - want);
        if (off > Math.PI) off = 2 * Math.PI - off;
        return { id: m.id, off, score: Math.hypot(dx, dy) * (1 + 2 * off) };
    }).filter((f) => f.off <= (80 * Math.PI) / 180).sort((a, b) => a.score - b.score);
    if (!fits.length) return null;
    const at = fits.findIndex((f) => f.id === current);
    return at < 0 ? fits[0]!.id : fits[(at + 1) % fits.length]!.id;
}

/** Where the walker is, where it has been, and the links it took. */
export class Walk {
    here: string;
    /** Concepts stood on, in order (the start first); Backspace pops it. */
    readonly trail: string[];
    /** The link taken into each trail step after the start ('' for a jump). */
    readonly links: string[] = [];
    readonly visited: Set<string>;
    hops = 0;

    constructor(start: string) {
        this.here = start;
        this.trail = [start];
        this.visited = new Set([start]);
    }

    /** Step to `id` along `edge` ('' when it isn't a neighbour: a jump). True when it was new. */
    hop(id: string, edge: string): boolean {
        if (id === this.here) return false;
        const fresh = !this.visited.has(id);
        this.here = id;
        this.trail.push(id);
        this.links.push(edge);
        this.visited.add(id);
        this.hops++;
        return fresh;
    }

    /** Retrace one step; false at the start. The concepts visited stay visited. */
    back(): boolean {
        if (this.trail.length < 2) return false;
        this.trail.pop();
        this.links.pop();
        this.here = this.trail[this.trail.length - 1]!;
        return true;
    }

    /** The links on the trail now (for drawing it). */
    trailEdges(): Set<string> { return new Set(this.links.filter(Boolean)); }
}
