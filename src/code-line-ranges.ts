/**
 * The Code panel's multi-line selection as ranges of line numbers: [first, last] pairs, kept sorted and apart.
 * Pure, so the panel's row-by-row (⌘/Ctrl-click) and region-by-region (⌘/Ctrl-drag) selection can be tested alone.
 */
export type LineRange = [number, number];

/** Sorted, with overlapping or touching ranges merged into one. */
export function mergeRanges(list: readonly LineRange[]): LineRange[] {
    const out: LineRange[] = [];
    for (const [a, b] of list.map(([x, y]) => [Math.min(x, y), Math.max(x, y)] as LineRange).sort((p, q) => p[0] - q[0])) {
        const tail = out[out.length - 1];
        if (tail && a <= tail[1] + 1) tail[1] = Math.max(tail[1], b); else out.push([a, b]);
    }
    return out;
}

export const inRanges = (list: readonly LineRange[], n: number): boolean => list.some(([a, b]) => n >= a && n <= b);

/** Lines a–b added to the selection, or taken out of it when every one of them is in it already. */
export function toggleRanges(list: readonly LineRange[], a: number, b: number): LineRange[] {
    const lo = Math.min(a, b), hi = Math.max(a, b);
    for (let n = lo; n <= hi; n++) if (!inRanges(list, n)) return mergeRanges([...list, [lo, hi]]);
    const kept: LineRange[] = [];
    for (const [x, y] of list) { if (x < lo) kept.push([x, Math.min(y, lo - 1)]); if (y > hi) kept.push([Math.max(x, hi + 1), y]); }
    return mergeRanges(kept);
}

/** "Line 5", "Lines 3–5", or with gaps "Lines 3–5, 9, 12–14". */
export function rangesLabel(list: readonly LineRange[]): string {
    const parts = list.map(([a, b]) => a === b ? String(a) : `${a}–${b}`);
    return list.length === 1 && list[0]![0] === list[0]![1] ? `Line ${parts[0]}` : `Lines ${parts.join(', ')}`;
}

/** The selected source: each range's lines, with a "…" line between ranges for the lines left out. */
export function rangesText(source: string, list: readonly LineRange[]): string {
    const lines = source.split('\n');
    return list.map(([a, b]) => lines.slice(a - 1, b).join('\n')).join('\n…\n');
}
