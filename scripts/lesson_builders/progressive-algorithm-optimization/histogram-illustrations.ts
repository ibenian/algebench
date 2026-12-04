// The Illustrations (structure diagrams, docs/structure-diagrams.md) of the Largest Rectangle in Histogram scene: one
// per code file, each a still of the idea that version rests on, drawn on the scene's bars.
import { bestRect, nearestLower } from './histogram.js';

type Json = Record<string, unknown>;

/**
 * The bars as a grid, one column per bar and one row per unit of height (top row first): a bar's units are `warn`
 * (amber), and the units inside the rectangle `rect` (bars lo..hi, h tall) are `good` (green).
 */
function hist(heights: number[], rect?: { lo: number; hi: number; h: number }, id = 'bars'): Json {
    const top = Math.max(...heights);
    const rows = Array.from({ length: top }, (_, r) => {
        const level = top - r;
        return heights.map((h, c) => (level > h ? '' : rect && c >= rect.lo && c <= rect.hi && level <= rect.h ? { value: '', tone: 'good' } : { value: '', tone: 'warn' }));
    });
    return { kind: 'matrix', id, labelAt: 'left', rows, rowLabels: Array.from({ length: top }, (_, r) => String(top - r)), colLabels: heights.map((_, c) => String(c)) };
}
const cells = (xs: number[], tone?: (i: number) => string | undefined) => xs.map((v, i) => ({ id: `c${i}`, value: v, ...(tone?.(i) ? { tone: tone(i) } : {}) }));
const span = (lo: number, hi: number) => (lo === hi ? `bar ${lo}` : `bars ${lo}..${hi}`);

export function histogramIllustrations(heights: number[]) {
    const n = heights.length, top = Math.max(...heights), best = bestRect(heights), { left, right } = nearestLower(heights);
    const kb = best.lo + heights.slice(best.lo, best.hi + 1).indexOf(best.h);
    const cell = (k: number) => `bars.${top - heights[k]!}.${k}`;

    // The prep: the span that holds the largest rectangle, widened by one bar to the left, so a lower bar caps it.
    const pi = Math.max(0, best.lo - 1), pj = best.hi, plow = Math.min(...heights.slice(pi, pj + 1)), pat = pi + heights.slice(pi, pj + 1).indexOf(plow);
    const prep: Json = {
        title: `area: ${span(pi, pj)} hold a rectangle as tall as their lowest bar`,
        layout: 'row', gap: 'lg', align: 'center', given: ['bars'],
        items: [
            hist(heights, { lo: pi, hi: pj, h: plow }),
            { kind: 'group', id: 'calc', layout: 'column', gap: 'sm', items: [
                { kind: 'value', id: 'low', label: 'low', tex: String.raw`\min(${heights.slice(pi, pj + 1).join(', ')}) = ${plow}`, tone: 'accent' },
                { kind: 'value', id: 'out', label: 'area', tex: String.raw`${pj - pi + 1} \times ${plow} = ${(pj - pi + 1) * plow}`, tone: 'good' },
            ] },
        ],
        pointers: [{ id: 'lowest', to: cell(pat), label: 'lowest bar', side: 'top', tone: 'accent' }],
        caption: 'A rectangle over bars i..j can be no taller than the lowest of them: its area is (j − i + 1) × that bar.',
    };

    // Every span's area, row i and column j; each cell its own scan of j − i + 1 bars.
    const areas = heights.map((_, i) => heights.map((__, j) => {
        if (j < i) return '';
        const a = (j - i + 1) * Math.min(...heights.slice(i, j + 1));
        return { value: a, ...(a === best.area ? { tone: 'good' } : {}) };
    }));
    const base: Json = {
        title: 'largest_brute: an area for every span i..j, each from its own scan',
        layout: 'column', gap: 'md', given: ['height'],
        items: [
            { kind: 'array', id: 'height', label: 'height', labelAt: 'left', items: cells(heights) },
            { kind: 'matrix', id: 'areas', label: 'area', labelAt: 'left', rows: areas, rowLabels: heights.map((_, i) => `i = ${i}`), colLabels: heights.map((_, j) => `j=${j}`),
                note: `cell (i, j) scans j − i + 1 bars for its lowest: ${n * (n + 1) * (n + 2) / 6} reads in all` },
        ],
        ranges: [{ id: 'row', from: `areas.${pi}.${pi}`, to: `areas.${pi}.${n - 1}`, label: `start ${pi}: every scan rereads the one before it`, side: 'right', style: 'box', tone: 'bad' }],
        caption: `Each row grows its span one bar at a time, yet each cell scans from scratch. The largest cell is ${best.area}.`,
    };

    // The running minimum along row pi.
    const lows = heights.slice(pi).map((_, x) => Math.min(...heights.slice(pi, pi + x + 1)));
    const runningMin: Json = {
        title: `largest_running_min: from i = ${pi}, the lowest bar as j moves right`,
        layout: 'column', gap: 'md', given: ['height'],
        items: [
            { kind: 'array', id: 'height', label: 'height', labelAt: 'left', items: cells(heights, k => (k >= pi ? 'info' : undefined)) },
            { kind: 'array', id: 'low', label: `low, i = ${pi}`, labelAt: 'left', indices: pi, items: cells(lows, x => (lows[x]! < (lows[x - 1] ?? Infinity) ? 'accent' : undefined)), note: 'low = min(low, heights[j]): one read per span' },
        ],
        links: lows.slice(1).map((_, x) => ({ id: `run-${x}`, from: `low.c${x}`, to: `low.c${x + 1}`, tone: 'accent' })),
        caption: 'The lowest bar of i..j + 1 is the lower of the lowest of i..j and bar j + 1: one number carried along, not a scan.',
    };

    const byBar: Json = {
        title: `largest_by_bar: bar ${kb}'s rectangle reaches out to its nearest lower bars`,
        layout: 'column', gap: 'md', given: ['bars', 'height'],
        items: [
            hist(heights, best),
            { kind: 'array', id: 'height', label: 'height', labelAt: 'left', items: cells(heights, k => (k === kb ? 'accent' : k === left[kb] || k === right[kb] ? 'bad' : undefined)) },
            { kind: 'array', id: 'area', label: 'area', labelAt: 'left', items: cells(heights.map((h, k) => h * (right[k]! - left[k]! - 1)), k => (k === kb ? 'good' : undefined)), note: 'one rectangle per bar: heights[k] × (right − left − 1)' },
        ],
        pointers: [{ id: 'k', to: `height.c${kb}`, label: 'k', side: 'bottom', tone: 'accent' },
            ...(left[kb]! >= 0 ? [{ id: 'left', to: `height.c${left[kb]}`, label: 'left', side: 'bottom', tone: 'bad' }] : []),
            ...(right[kb]! < n ? [{ id: 'right', to: `height.c${right[kb]}`, label: 'right', side: 'bottom', tone: 'bad' }] : [])],
        caption: `The largest rectangle is as tall as its lowest bar (bar ${kb}, ${best.h}) and stops only at lower bars. So only ${n} rectangles can be the largest.`,
    };

    // The left pass at the bar that pops the most: the stack just before it arrives, and what it pops.
    const pass = (() => {
        const stack: number[] = []; let most = { k: 0, before: [] as number[], popped: [] as number[] };
        heights.forEach((h, k) => {
            const before = stack.slice(), popped: number[] = [];
            while (stack.length && heights[stack.at(-1)!]! >= h) popped.push(stack.pop()!);
            if (popped.length > most.popped.length) most = { k, before, popped };
            stack.push(k);
        });
        return most;
    })();
    const kept = pass.before.filter(x => !pass.popped.includes(x));
    const twoStacks: Json = {
        title: `largest_two_stacks: bar ${pass.k} pops bars ${pass.popped.join(', ')}; what is left on top is its nearest lower bar`,
        layout: 'column', gap: 'md', given: ['height'],
        items: [
            { kind: 'array', id: 'height', label: 'height', labelAt: 'left', items: cells(heights, k => (k === pass.k ? 'accent' : pass.popped.includes(k) ? 'muted' : kept.includes(k) ? 'info' : undefined)) },
            { kind: 'group', id: 'state', layout: 'row', gap: 'lg', items: [
                { kind: 'stack', id: 'stack', label: `stack as bar ${pass.k} arrives`, items: pass.before.map(x => ({ id: `b${x}`, value: `bar ${x} (${heights[x]})`, tone: pass.popped.includes(x) ? 'bad' : 'info' })) },
                { kind: 'group', id: 'tables', layout: 'column', gap: 'sm', items: [
                    { kind: 'array', id: 'left', label: 'left', labelAt: 'left', items: cells(left, k => (k === pass.k ? 'accent' : undefined)) },
                    { kind: 'array', id: 'right', label: 'right', labelAt: 'left', items: cells(right) },
                ] },
            ] },
        ],
        links: kept.length ? [{ id: 'nearest', from: `stack.b${kept.at(-1)}`, to: `left.c${pass.k}`, tone: 'accent', line: 'dashed' }] : [],
        caption: `Bars ${pass.popped.join(', ')} are at least as tall as bar ${pass.k}, and bar ${pass.k} is nearer to everything after it: none of them is anyone's nearest lower bar again. What is left rises.`,
    };

    // The one-pass still: the pop that measures the largest rectangle.
    const at = (() => {
        const stack: number[] = [];
        for (const [i, h] of [...heights, 0].entries()) {
            while (stack.length && heights[stack.at(-1)!]! >= h) {
                const before = stack.slice(), k = stack.pop()!;
                if (k === kb) return { i, before };
            }
            stack.push(i);
        }
        return { i: n, before: [kb] };
    })();
    const below = at.before.length > 1 ? at.before.at(-2)! : -1;
    const oneStack: Json = {
        title: `largest_one_stack: bar ${at.i} pops bar ${kb}, and its rectangle is measured on the spot`,
        layout: 'column', gap: 'md', given: ['bars', 'height'],
        items: [
            hist(heights, best),
            { kind: 'array', id: 'height', label: 'height', labelAt: 'left', items: cells(heights, k => (k === kb ? 'accent' : k === at.i || k === below ? 'bad' : undefined)) },
            { kind: 'group', id: 'state', layout: 'row', gap: 'lg', align: 'center', items: [
                { kind: 'stack', id: 'stack', label: 'stack before the pop', items: at.before.map(x => ({ id: `b${x}`, value: `bar ${x} (${heights[x]})`, ...(x === kb ? { tone: 'accent' } : x === below ? { tone: 'info' } : {}) })) },
                { kind: 'value', id: 'area', label: `bar ${kb}`, tex: String.raw`${best.h} \times (${at.i} - ${below < 0 ? '(-1)' : below} - 1) = ${best.area}`, tone: 'good' },
            ] },
        ],
        pointers: [{ id: 'i', to: `height.c${Math.min(at.i, n - 1)}`, label: at.i < n ? 'i: right end' : 'i', side: 'bottom', tone: 'bad' },
            ...(below >= 0 ? [{ id: 'below', to: `height.c${below}`, label: 'below k: left end', side: 'bottom', tone: 'bad' }] : [])],
        caption: 'The bar that pops k is its nearest lower bar on the right; the bar under k on the stack, on the left. Both ends are known at the pop.',
    };

    const final: Json = {
        title: `${best.area}: ${best.h} tall over ${span(best.lo, best.hi)}`,
        layout: 'row', gap: 'lg', align: 'center', given: ['bars'],
        items: [hist(heights, best), { kind: 'value', id: 'best', label: 'best', value: best.area, tone: 'good' }],
        caption: 'Every version finds this rectangle: by every span, by a running minimum, by each bar\'s nearest lower bars, and by one stack measuring each bar as it is popped.',
    };
    return { prep, base, runningMin, byBar, twoStacks, oneStack, final };
}
