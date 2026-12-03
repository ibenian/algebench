// The Illustrations (structure diagrams, docs/structure-diagrams.md) of the Trapping Rain Water scene: one per code
// file, each a still of the idea that version rests on, drawn on the scene's bars.
import { waterOver } from './rain-water.js';

type Json = Record<string, unknown>;

/**
 * The bars and the water as a grid, one column per bar and one row per unit of height (top row first): a bar's units
 * are `warn` (amber), the water over it is `info` (blue, ≈), and the focus bar's water `good` (green, as the water it adds). `shown(c)` says which columns' water to draw (all by default).
 */
function pool(height: number[], o: { id?: string; label?: string; shown?: (c: number) => boolean; focus?: number } = {}): Json {
    const top = Math.max(...height), water = waterOver(height);
    const rows = Array.from({ length: top }, (_, r) => {
        const level = top - r;
        return height.map((h, c) => level <= h ? { value: '', tone: 'warn' }
            : level <= h + water[c]! && (o.shown?.(c) ?? true) ? { value: '≈', tone: c === o.focus ? 'good' : 'info' } : '');
    });
    return { kind: 'matrix', id: o.id ?? 'pool', ...(o.label ? { label: o.label } : {}), labelAt: 'left', rows,
        rowLabels: Array.from({ length: top }, (_, r) => String(top - r)), colLabels: height.map((_, c) => String(c)) };
}
const runningMax = (xs: number[]) => xs.map((_, i) => Math.max(...xs.slice(0, i + 1)));
const suffixMax = (xs: number[]) => xs.map((_, i) => Math.max(...xs.slice(i)));
const cells = (xs: number[], tone?: (i: number) => string | undefined) => xs.map((v, i) => ({ id: `c${i}`, value: v, ...(tone?.(i) ? { tone: tone(i) } : {}) }));

export function rainIllustrations(height: number[]) {
    const n = height.length, water = waterOver(height), total = water.reduce((a, b) => a + b, 0);
    const left = runningMax(height), right = suffixMax(height);
    // The bar the prep and the base solution single out: the first one holding water.
    const i = water.findIndex(w => w > 0), lw = height.indexOf(left[i]!), rw = i + height.slice(i).indexOf(right[i]!);
    // Bar 2's scans, in the base solution: a bar in the middle, so both scans are long.
    const b = Math.min(2, n - 1);

    const prep: Json = {
        title: `water_at: bar ${i} between walls of ${left[i]} and ${right[i]}`,
        layout: 'row', gap: 'lg', align: 'center', given: ['pool'],
        items: [
            pool(height, { shown: c => c === i, focus: i }),
            { kind: 'group', id: 'calc', layout: 'column', gap: 'sm', items: [
                { kind: 'value', id: 'level', label: 'level', tex: String.raw`\min(${left[i]}, ${right[i]}) = ${Math.min(left[i]!, right[i]!)}`, tone: 'accent' },
                { kind: 'value', id: 'out', label: 'water', tex: `${Math.min(left[i]!, right[i]!)} - ${height[i]} = ${water[i]}`, tone: 'good' },
            ] },
        ],
        pointers: [{ id: 'lw', to: `pool.${Math.max(...height) - height[lw]!}.${lw}`, label: 'left wall', side: 'top', tone: 'info' },
            { id: 'rw', to: `pool.${Math.max(...height) - height[rw]!}.${rw}`, label: 'right wall', side: 'top', tone: 'info' }],
        caption: 'Water over a bar stands at the LOWER of its two walls (it spills over that one), less the bar. Each wall counts the bar itself.',
    };

    // Bar b's two scans, and every bar's: row i marks the bars bar i's scans read (L: its left scan, R: its right).
    const bl = height.indexOf(left[b]!), br = b + height.slice(b).indexOf(right[b]!), level = Math.min(left[b]!, right[b]!);
    const scans = height.map((_, r) => height.map((__, c) => {
        const value = c < r ? 'L' : c > r ? 'R' : 'L R';
        return { value, tone: c === r ? 'good' : c < r ? 'info' : 'warn' };
    }));
    const base: Json = {
        title: `trap_brute: bar ${b} scans both ways for its walls, and so does every other bar`,
        layout: 'column', gap: 'md', given: ['height'],
        items: [
            { kind: 'array', id: 'height', label: 'height', labelAt: 'left',
                items: cells(height, k => (k === b ? 'accent' : k === bl || k === br ? 'info' : undefined)), note: 'blue: the two walls bar ' + b + ' finds' },
            { kind: 'value', id: 'water', label: `water[${b}]`, tex: String.raw`\min(${left[b]}, ${right[b]}) - ${height[b]} = ${level - height[b]!}`, tone: 'good' },
            { kind: 'matrix', id: 'scans', label: 'reads', labelAt: 'left', rows: scans,
                rowLabels: height.map((_, r) => `bar ${r}`), colLabels: height.map((_, c) => String(c)),
                note: `each row is one bar's two scans: ${n + 1} reads, ${n * (n + 1)} in all` },
        ],
        pointers: [{ id: 'i', to: `height.c${b}`, label: 'i', side: 'top', tone: 'accent' }],
        ranges: [{ id: 'scan-left', from: 'height.c0', to: `height.c${b}`, label: `left scan: tallest ${left[b]} (bar ${bl})`, side: 'top', style: 'bracket', tone: 'info' },
            { id: 'scan-right', from: `height.c${b}`, to: `height.c${n - 1}`, label: `right scan: tallest ${right[b]} (bar ${br})`, side: 'bottom', style: 'bracket', tone: 'info' },
            // Outlined, not filled: bar b's row, and the block of left scans bar b + 1 reads again.
            { id: 'row-b', from: `scans.${b}.0`, to: `scans.${b}.${n - 1}`, label: `bar ${b}`, side: 'right', style: 'box', tone: 'accent' },
            { id: 'again', from: `scans.${b}.0`, to: `scans.${b + 1}.${b}`, label: 'read again', side: 'left', style: 'box', tone: 'bad' }],
        caption: `Each row rescans from scratch: bar ${b + 1}'s left scan rereads all of bar ${b}'s, plus one bar. Nothing is kept between rows.`,
    };

    const tables: Json = {
        title: 'trap_prefix: each wall from the one before it',
        layout: 'column', gap: 'md', given: ['height'],
        items: [
            { kind: 'array', id: 'height', label: 'height', labelAt: 'left', items: cells(height) },
            { kind: 'array', id: 'left', label: 'left', labelAt: 'left', items: cells(left, k => (k === 3 ? 'accent' : undefined)), note: 'left[3] = max(left[2], height[3]): filled left to right' },
            { kind: 'array', id: 'right', label: 'right', labelAt: 'left', items: cells(right, k => (k === 3 ? 'info' : undefined)), note: 'right[3] = max(right[4], height[3]): filled right to left' },
            { kind: 'array', id: 'water', label: 'water', labelAt: 'left', items: cells(water, k => (water[k]! > 0 ? 'good' : undefined)), note: `min(left, right) − height: ${total} in all` },
        ],
        links: [{ id: 'from-prev', from: 'left.c2', to: 'left.c3', tone: 'accent' },
            { id: 'from-next', from: 'right.c4', to: 'right.c3', tone: 'info' }],
        caption: 'left[i] = max(left[i − 1], height[i]): one read per entry, not a scan. right[] is the same from the other end. O(n) time, O(n) space.',
    };

    const at = 3;
    const oneTable: Json = {
        title: `trap_one_table: at bar ${at}, left is one number`,
        layout: 'column', gap: 'md', given: ['height'],
        items: [
            { kind: 'array', id: 'height', label: 'height', labelAt: 'left', items: cells(height, k => (k <= at ? 'info' : undefined)), note: 'shaded: the bars seen so far' },
            { kind: 'array', id: 'right', label: 'right', labelAt: 'left', items: cells(right, k => (k === at ? 'accent' : undefined)), note: 'still a table: built from the right' },
            { kind: 'value', id: 'left', label: 'left', value: left[at]!, tone: 'accent' },
        ],
        pointers: [{ id: 'i', to: `height.c${at}`, label: 'i', side: 'top', tone: 'accent' }],
        ranges: [{ id: 'seen', from: 'height.c0', to: `height.c${at}`, label: `tallest so far: ${left[at]}`, side: 'bottom', style: 'bracket', tone: 'info' }],
        caption: `The pass reads left[i] in the order it was written, once each, so one running maximum does: left = max(left, height[i]).`,
    };

    // The two-pointer still: the first time the left side settles a bar holding water.
    const pts = (() => {
        let l = 0, r = n - 1, lm = 0, rm = 0;
        while (l < r) {
            lm = Math.max(lm, height[l]!); rm = Math.max(rm, height[r]!);
            if (lm <= rm) { if (lm - height[l]! > 0) return { l, r, lm, rm }; l++; } else r--;
        }
        return { l: 0, r: n - 1, lm: height[0]!, rm: height[n - 1]! };
    })();
    const settledBefore = (c: number) => c < pts.l || c > pts.r;
    const pointers: Json = {
        title: `trap_two_pointers: left_max ${pts.lm} <= right_max ${pts.rm}, so bar ${pts.l} is settled by ${pts.lm}`,
        layout: 'column', gap: 'md', given: ['pool', 'height'],
        items: [
            pool(height, { shown: c => settledBefore(c) || c === pts.l, focus: pts.l }),
            { kind: 'group', id: 'walls', layout: 'row', gap: 'lg', items: [
                { kind: 'value', id: 'left_max', label: 'left_max', value: pts.lm, tone: 'accent' },
                { kind: 'value', id: 'right_max', label: 'right_max', value: pts.rm, tone: 'info' },
            ] },
            { kind: 'array', id: 'height', label: 'height', labelAt: 'left', items: cells(height, k => (settledBefore(k) ? 'good' : undefined)) },
        ],
        pointers: [{ id: 'left', to: `height.c${pts.l}`, label: 'left', side: 'bottom', tone: 'accent' }, { id: 'right', to: `height.c${pts.r}`, label: 'right', side: 'bottom', tone: 'info' }],
        caption: `Bar ${pts.r} on the right is already ${pts.rm} tall, so bar ${pts.l}'s true right wall is at least ${pts.rm}: only left_max decides it. No table needed.`,
    };

    const final: Json = {
        title: `${total} units of water`,
        layout: 'row', gap: 'lg', align: 'center', given: ['pool'],
        items: [pool(height), { kind: 'value', id: 'total', label: 'total', value: total, tone: 'good' }],
        caption: 'Every version finds these same walls: by scanning, by tables, by one table and a running max, and by two pointers that settle the lower side.',
    };
    return { prep, base, tables, oneTable, pointers, final };
}
