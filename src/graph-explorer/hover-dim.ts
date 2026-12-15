// Hover highlight: hovering a concept keeps it, its neighbours and the links
// between them as they are, and fades the rest of the graph by how far each
// concept is (in hops) from the hovered one. How far the fade goes depends on
// how crowded the view is: a few concepts barely need it, a busy view needs
// it most. The learner picks the fade's shape in the graph's settings (⚙);
// the choice is kept in this browser.

/** How concepts beyond the hovered one's neighbours fade. */
export type HoverDim = 'off' | 'step' | 'linear' | 'exp';

export const HOVER_DIM_OPTIONS: readonly [HoverDim, string, string][] = [
    ['exp', 'Fade with distance', 'Each hop further fades by the same ratio (exponential), down to nearly dark at the farthest concepts'],
    ['linear', 'Even fade', 'Each hop further fades by the same amount, fully faded at four hops'],
    ['step', 'Neighbours only', 'Everything beyond the neighbours fades fully at once'],
    ['off', 'Off', 'Hovering doesn\'t fade anything'],
];

export interface GraphViewSettings {
    hoverDim: HoverDim;
    /** Colour concepts by mastery (mastery.ts) instead of by category. */
    mastery: boolean;
}

const KEY = 'algebench-kg-view';
const DEFAULTS: GraphViewSettings = { hoverDim: 'exp', mastery: false };
let current: GraphViewSettings | null = null;
// Changed in another tab: read afresh on next use.
if (typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) current = null; });

/** The learner's graph settings (stored in this browser; defaults when none or unreadable). */
export function graphViewSettings(): GraphViewSettings {
    if (current) return current;
    let saved: Partial<GraphViewSettings> | null = null;
    try { saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<GraphViewSettings> | null; } catch { /* none */ }
    const dim = saved?.hoverDim;
    current = {
        hoverDim: HOVER_DIM_OPTIONS.some(([m]) => m === dim) ? dim! : DEFAULTS.hoverDim,
        mastery: saved?.mastery === true,
    };
    return current;
}

export function saveGraphViewSettings(change: Partial<GraphViewSettings>): void {
    current = { ...graphViewSettings(), ...change };
    try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* private mode: lasts the session */ }
}

/** Hops from `start` (one concept, or several at 0) to every concept it reaches through `neighbours`. */
export function hopDistances(start: string | string[], neighbours: (id: string) => Iterable<string>): Map<string, number> {
    const starts = typeof start === 'string' ? [start] : start;
    const dist = new Map<string, number>(starts.map((s) => [s, 0]));
    const queue = [...dist.keys()];
    for (let i = 0; i < queue.length; i++) {
        const cur = queue[i]!, d = dist.get(cur)!;
        for (const next of neighbours(cur)) {
            if (dist.has(next)) continue;
            dist.set(next, d + 1);
            queue.push(next);
        }
    }
    return dist;
}

/**
 * How far the fade goes (0..1) for a view showing `onScreen` concepts: 0.7
 * for a handful (faded concepts keep 30%), up to 0.925 once thirty or more
 * crowd the view (7.5%).
 */
export function dimDepth(onScreen: number): number {
    const crowd = Math.max(0, Math.min(1, (onScreen - 5) / 30));
    return 0.7 + 0.225 * crowd;
}

/**
 * Opacity of a concept `hops` away from the hovered one (Infinity: not
 * connected). The hovered concept and its neighbours stay at 1; past them:
 * - step: 1 − depth at once;
 * - linear: an even fade, reaching 1 − depth at four hops;
 * - exp: a true exponential decay that leaves the farthest concepts in view
 *   (`farthest` hops) nearly dark, a quarter of 1 − depth (≈ 2–8%).
 * Unconnected concepts get each mode's darkest.
 */
export function hoverOpacity(mode: HoverDim, hops: number, depth: number, farthest = 4): number {
    if (mode === 'off' || hops <= 1) return 1;
    const floor = 1 - depth;
    if (mode === 'step') return floor;
    if (mode === 'linear') return Number.isFinite(hops) ? 1 - depth * Math.min(1, (hops - 1) / 3) : floor;
    const dark = floor / 4;
    if (!Number.isFinite(hops)) return dark;
    const span = Math.max(1, farthest - 1);                 // hops past the neighbours to the farthest concept
    return Math.pow(dark, Math.min(1, (hops - 1) / span));  // dark^(k/K) = e^(−λk), λ = ln(1/dark)/K
}
