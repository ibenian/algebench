// The Illustrations (structure diagrams, docs/structure-diagrams.md) of the Maximum Subarray scene: one per code
// file, each a still of the idea that version rests on, drawn on the scene's numbers.
import { bestSubarray } from './max-subarray.js';

type Json = Record<string, unknown>;

const num = (x: number) => (x < 0 ? `−${-x}` : `${x}`);
const tex = (x: number) => (x < 0 ? `(-${-x})` : `${x}`);
const cells = (xs: number[], tone?: (i: number) => string | undefined) => xs.map((v, i) => ({ id: `c${i}`, value: v, ...(tone?.(i) ? { tone: tone(i) } : {}) }));

export function maxSubarrayIllustrations(nums: number[]) {
    const n = nums.length, { best, lo, hi } = bestSubarray(nums);
    const inBest = (k: number) => k >= lo && k <= hi;
    const sum = (i: number, j: number) => nums.slice(i, j + 1).reduce((a, b) => a + b, 0);
    const prefix = [0, ...nums.map((_, k) => sum(0, k))];
    // The lowest prefix at or before the best run's start: the start the prefix version picks for the end hi.
    const lowAt = prefix.slice(0, hi + 1).indexOf(Math.min(...prefix.slice(0, hi + 1)));
    const ending: number[] = [];
    nums.forEach((x, k) => ending.push(Math.max(x, (k ? ending[k - 1]! : 0) + x)));
    const restarts = nums.map((_, k) => k > 0 && ending[k - 1]! < 0);

    const prep: Json = {
        title: `subarray_sum: the numbers from i = ${lo} to j = ${hi}, added up`,
        layout: 'column', gap: 'md', given: ['nums'],
        items: [
            { kind: 'array', id: 'nums', label: 'nums', labelAt: 'left', items: cells(nums, k => (inBest(k) ? 'accent' : undefined)) },
            { kind: 'value', id: 'total', label: 'total', tex: `${nums.slice(lo, hi + 1).map(tex).join(' + ')} = ${best}`, tone: 'good' },
        ],
        pointers: [{ id: 'i', to: `nums.c${lo}`, label: 'i', side: 'top', tone: 'accent' }, { id: 'j', to: `nums.c${hi}`, label: 'j', side: 'top', tone: 'accent' }],
        ranges: [{ id: 'run', from: `nums.c${lo}`, to: `nums.c${hi}`, label: `${hi - lo + 1} numbers, both ends included`, side: 'bottom', style: 'bracket', tone: 'info' }],
        caption: 'A subarray is a run of neighbours, at least one number long. Its sum is every number from i to j.',
    };

    // The sum of every (i, j): row i, column j; below the diagonal there is no subarray.
    const sums = (tone: (i: number, j: number) => string | undefined) => ({
        kind: 'matrix', id: 'sums', label: 'sum', labelAt: 'left',
        rows: nums.map((_, i) => nums.map((__, j) => (j < i ? '' : { value: sum(i, j), ...(tone(i, j) ? { tone: tone(i, j) } : {}) }))),
        rowLabels: nums.map((_, i) => `i = ${i}`), colLabels: nums.map((_, j) => `j = ${j}`),
    });
    const base: Json = {
        title: 'max_subarray_brute: every (i, j) added up from scratch, the largest kept',
        layout: 'column', gap: 'md', given: ['nums'],
        items: [
            { kind: 'array', id: 'nums', label: 'nums', labelAt: 'left', items: cells(nums, k => (inBest(k) ? 'info' : undefined)) },
            { ...sums((i, j) => (i === lo && j === hi ? 'good' : undefined)), note: `cell (i, j) costs j − i + 1 additions: ${n * (n + 1) * (n + 2) / 6} for all ${n * (n + 1) / 2}` },
        ],
        ranges: [{ id: 'row', from: `sums.${lo}.${lo}`, to: `sums.${lo}.${n - 1}`, label: `start ${lo}: each sum added again from 0`, side: 'right', style: 'box', tone: 'bad' }],
        highlights: [{ targets: [`sums.${lo}.${hi}`], tone: 'good', style: 'outline' }],
        caption: `Every cell is one subarray, added up on its own. The largest is ${best}, at i = ${lo}, j = ${hi}.`,
    };

    const steps = Array.from({ length: Math.min(3, n - 1 - lo) }, (_, s) => lo + s);
    const running: Json = {
        title: 'max_subarray_running: each row of sums is one running total',
        layout: 'column', gap: 'md', given: ['nums'],
        items: [
            { kind: 'array', id: 'nums', label: 'nums', labelAt: 'left', items: cells(nums) },
            { ...sums((i, j) => (i === lo ? (j === hi ? 'good' : 'accent') : undefined)), note: 'one addition per cell: n(n + 1)/2 in all' },
        ],
        links: steps.map(j => ({ id: `add-${j + 1}`, from: `sums.${lo}.${j}`, to: `sums.${lo}.${j + 1}`, label: `+ ${num(nums[j + 1]!)}`, tone: 'accent' })),
        caption: 'The sum of i..j + 1 is the sum of i..j plus nums[j + 1]: walk j along the row, adding one number each time.',
    };

    const prefixD: Json = {
        title: 'max_subarray_prefix: the best sum ending at j is prefix minus the lowest prefix before it',
        layout: 'column', gap: 'md', given: ['nums'],
        items: [
            { kind: 'array', id: 'nums', label: 'nums', labelAt: 'left', items: cells(nums, k => (k >= lowAt && k <= hi ? 'info' : undefined)) },
            { kind: 'array', id: 'prefix', label: 'prefix', labelAt: 'left', items: cells(prefix, k => (k === lowAt ? 'accent' : k === hi + 1 ? 'good' : undefined)), note: 'prefix(k): the sum of every number before k' },
            { kind: 'value', id: 'diff', label: `best ending at ${hi}`, tex: `${prefix[hi + 1]} - ${tex(prefix[lowAt]!)} = ${prefix[hi + 1]! - prefix[lowAt]!}`, tone: 'good' },
        ],
        pointers: [{ id: 'lowest', to: `prefix.c${lowAt}`, label: 'lowest', side: 'bottom', tone: 'accent' }, { id: 'j1', to: `prefix.c${hi + 1}`, label: 'j + 1', side: 'bottom', tone: 'good' }],
        ranges: [{ id: 'run', from: `nums.c${lowAt}`, to: `nums.c${hi}`, label: `sum = prefix(${hi + 1}) − prefix(${lowAt})`, side: 'top', style: 'bracket', tone: 'info' }],
        caption: 'sum(i..j) = prefix(j + 1) − prefix(i). For a fixed end j, the largest sum takes the lowest prefix(i) with i ≤ j: carry it as you go.',
    };

    const kadane: Json = {
        title: 'max_subarray_kadane: the best sum ending at j extends the one before it, or starts again',
        layout: 'column', gap: 'md', given: ['nums'],
        items: [
            { kind: 'array', id: 'nums', label: 'nums', labelAt: 'left', items: cells(nums) },
            { kind: 'array', id: 'ending', label: 'ending', labelAt: 'left', items: cells(ending, k => (k === hi ? 'good' : restarts[k] ? 'accent' : ending[k]! < 0 ? 'bad' : undefined)),
                note: 'a negative ending is dropped at the next step, which starts again' },
        ],
        links: nums.map((_, k) => k).filter(k => k > lo && k <= hi).map(k => ({ id: `extend-${k}`, from: `ending.c${k - 1}`, to: `ending.c${k}`, label: `+ ${num(nums[k]!)}`, tone: 'info' })),
        pointers: nums.map((_, k) => k).filter(k => restarts[k]).map(k => ({ id: `again-${k}`, to: `ending.c${k}`, label: 'start again', side: 'bottom', tone: 'accent' })),
        caption: 'ending = max(nums[j], ending + nums[j]). A negative running sum never helps: drop it and start at j. It is prefix − lowest, one number.',
    };

    const final: Json = {
        title: `${best}: the largest sum, from ${lo} to ${hi}`,
        layout: 'row', gap: 'lg', align: 'center', given: ['nums'],
        items: [
            { kind: 'array', id: 'nums', label: 'nums', labelAt: 'left', items: cells(nums, k => (inBest(k) ? 'good' : undefined)) },
            { kind: 'value', id: 'best', label: 'best', value: best, tone: 'good' },
        ],
        ranges: [{ id: 'best-run', from: `nums.c${lo}`, to: `nums.c${hi}`, label: nums.slice(lo, hi + 1).map(num).join(', '), side: 'bottom', style: 'bracket', tone: 'good' }],
        caption: 'Every version finds this run: by adding every subarray, by running totals, by the lowest prefix, and by extending or starting again.',
    };
    return { prep, base, running, prefix: prefixD, kadane, final };
}
