// The Illustrations (structure diagrams, docs/structure-diagrams.md) of the Longest Increasing Subsequence scene: one
// per code file, each a still of the idea that version rests on, drawn on the scene's numbers.
import { endingAt, firstMixed, recursionTrace, tailsAfter } from './lis.js';

type Json = Record<string, unknown>;

const cells = (xs: number[], tone?: (i: number) => string | undefined) => xs.map((v, i) => ({ id: `c${i}`, value: v, ...(tone?.(i) ? { tone: tone(i) } : {}) }));
const numsArray = (nums: number[], tone?: (i: number) => string | undefined, extra: Json = {}) =>
    ({ kind: 'array', id: 'nums', label: 'nums', labelAt: 'left', items: cells(nums, tone), ...extra });

export function lisIllustrations(nums: number[]) {
    const n = nums.length, d = endingAt(nums), answer = Math.max(...d), seen = tailsAfter(nums);

    // Prep: one pair that can (j before i, smaller) and the rule.
    const [pj, pi] = (() => { for (let i = 1; i < n; i++) for (let j = 0; j < i; j++) if (nums[j]! < nums[i]! && i - j > 1) return [j, i]; return [0, 1]; })();
    const prep: Json = {
        title: `can_extend: nums[${pi}] = ${nums[pi]} can follow nums[${pj}] = ${nums[pj]}`,
        layout: 'column', gap: 'md', given: ['nums'],
        items: [
            numsArray(nums, k => (k === pj ? 'accent' : k === pi ? 'good' : undefined)),
            { kind: 'group', id: 'tests', layout: 'row', gap: 'lg', items: [
                { kind: 'value', id: 'later', label: 'later', tex: String.raw`${pj} < ${pi}`, tone: 'info' },
                { kind: 'value', id: 'larger', label: 'larger', tex: String.raw`${nums[pj]} < ${nums[pi]}`, tone: 'good' },
            ] },
        ],
        pointers: [{ id: 'j', to: `nums.c${pj}`, label: 'j', side: 'top', tone: 'accent' }, { id: 'i', to: `nums.c${pi}`, label: 'i', side: 'top', tone: 'good' }],
        caption: 'A subsequence keeps the order of the list and drops what it likes. nums[i] can follow nums[j] when j comes first and nums[j] < nums[i], strictly.',
    };

    // Base: the questions behind "the longest ending at t", as a tree; repeats are amber.
    const t = Math.min(5, n - 1), asked = recursionTrace(nums).at(-1)!.asked as number[], seenAsk = new Map<number, number>();
    let ids = 0;
    const ask = (i: number): Json => {
        const times = (seenAsk.get(i) ?? 0) + 1; seenAsk.set(i, times);
        const kids = Array.from({ length: i }, (_, j) => j).filter(j => nums[j]! < nums[i]!).map(ask);
        return { id: `q${ids++}`, value: `at ${i}`, ...(times > 1 ? { tone: 'warn' } : {}), children: kids };
    };
    const tree = ask(t), calls = asked.reduce((a, b) => a + b, 0);
    const base: Json = {
        title: `ending_at: the questions behind "the longest ending at ${t}"; amber ones were asked before`,
        layout: 'column', gap: 'md', given: ['nums'],
        items: [
            numsArray(nums, k => (k === t ? 'accent' : k < t && nums[k]! < nums[t]! ? 'info' : undefined)),
            { kind: 'tree', id: 'calls', label: `longest ending at ${t}`, root: tree },
            { kind: 'array', id: 'asked', label: 'asked', labelAt: 'left', items: cells(asked, k => (asked[k]! > 1 ? 'warn' : undefined)),
                note: `over the whole run: ${calls} calls for ${n} numbers` },
        ],
        caption: 'Each question asks again about every earlier, smaller number, and nothing is kept, so the same questions come back over and over.',
    };

    // Leap 1: dp[i] for the last index, from the earlier entries whose numbers are smaller.
    const di = n - 1, from = Array.from({ length: di }, (_, j) => j).filter(j => nums[j]! < nums[di]!);
    const bestJ = from.reduce((a, b) => (d[b]! > d[a]! ? b : a), from[0] ?? 0);
    const table: Json = {
        title: `lis_table: dp[${di}] from the earlier, smaller numbers`,
        layout: 'column', gap: 'md', given: ['nums'],
        items: [
            numsArray(nums, k => (k === di ? 'accent' : from.includes(k) ? 'good' : undefined), { note: `lit: nums[j] < ${nums[di]}` }),
            { kind: 'array', id: 'dp', label: 'dp', labelAt: 'left', items: d.map((v, i) => ({ id: `c${i}`, value: v, ...(i === di ? { tone: 'accent' } : i === bestJ ? { tone: 'good' } : {}) })),
                note: `dp[${di}] = max(${from.map(j => `dp[${j}]`).join(', ')}) + 1 = ${d[di]}` },
        ],
        links: [{ id: 'from-best', from: `dp.c${bestJ}`, to: `dp.c${di}`, tone: 'good' }],
        caption: `Only ${n} different questions, one per index: each is answered once, left to right, and then looked up. O(n²): each i still checks every j before it.`,
    };

    // Leap 2: a replacement. Two subsequences of the same length; the smaller end is kept.
    const reps = nums.flatMap((x, i) => { const before = i ? seen[i - 1]! : [], k = before.findIndex(y => y >= x); return k >= 0 && before[k]! > x ? [{ i, k, before }] : []; });
    const mixed = firstMixed(nums), rep = reps.find(r => r.i === mixed) ?? reps.at(-1) ?? { i: 0, k: 0, before: [] as number[] };
    const x = nums[rep.i]!, oldEnd = rep.before[rep.k]!, oldAt = nums.lastIndexOf(oldEnd, rep.i - 1);
    const scan: Json = {
        title: `lis_tails: ${oldEnd} and ${x} both end a subsequence of length ${rep.k + 1}; keep ${x}`,
        layout: 'column', gap: 'md', given: ['nums'],
        items: [
            numsArray(nums, k => (k === rep.i ? 'accent' : k === oldAt ? 'warn' : undefined)),
            { kind: 'array', id: 'before', label: 'tails before', labelAt: 'left', items: cells(rep.before, k => (k < rep.k ? 'info' : k === rep.k ? 'warn' : undefined)), note: `scanned: every tail compared with ${x}` },
            { kind: 'array', id: 'after', label: 'tails after', labelAt: 'left', items: cells(seen[rep.i]!, k => (k === rep.k ? 'accent' : undefined)), note: 'tails[k]: the smallest end of length k + 1' },
        ],
        ranges: [...(rep.k > 0 ? [{ id: 'below', from: 'before.c0', to: `before.c${rep.k - 1}`, label: `below ${x}`, side: 'top', style: 'bracket', tone: 'info' }] : [])],
        links: [{ id: 'replace', from: `before.c${rep.k}`, to: `after.c${rep.k}`, label: `${oldEnd} → ${x}`, tone: 'accent' }],
        caption: `Anything that can follow ${oldEnd} can follow ${x}, so the end ${oldEnd} is never needed again. One number per length, not per index.`,
    };

    // Leap 3: the binary search for the last number.
    const bx = nums[n - 1]!, tb = seen[n - 2] ?? [], probes: number[] = [];
    let lo = 0, hi = tb.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; probes.push(mid); if (tb[mid]! < bx) lo = mid + 1; else hi = mid; }
    const bk = lo;
    const binary: Json = {
        title: `lis_binary_search: in sorted tails, the first tail ≥ ${bx} is at ${bk}, found in ${probes.length} probe${probes.length === 1 ? '' : 's'}`,
        layout: 'column', gap: 'md', given: ['tails'],
        items: [
            { kind: 'array', id: 'tails', label: 'tails', labelAt: 'left', items: cells(tb, k => (k < bk ? 'info' : k === bk ? 'accent' : undefined)), note: `sorted: tails[k] < tails[k + 1]; probed ${probes.map(p => `tails[${p}]`).join(', ')}` },
            { kind: 'value', id: 'x', label: 'x', value: bx, tone: 'accent' },
            { kind: 'array', id: 'after', label: 'after', labelAt: 'left', items: cells(seen[n - 1]!, k => (k === bk ? 'good' : undefined)) },
        ],
        pointers: probes.map((p, q) => ({ id: `mid${q}`, to: `tails.c${p}`, label: `mid ${q + 1}`, side: 'top', tone: 'warn' })),
        ranges: [...(bk > 0 ? [{ id: 'below', from: 'tails.c0', to: `tails.c${bk - 1}`, label: `below ${bx}`, side: 'bottom', style: 'bracket', tone: 'info' }] : [])],
        caption: 'The tails below x come first, so binary search (bisect_left) finds the first tail ≥ x in O(log L) probes: replace it, or append x. O(n log n).',
    };

    // Final: one longest subsequence, and the tails list, which need not be one.
    const lis: number[] = [];
    for (let i = d.indexOf(answer), want = answer; i >= 0 && want > 0; i--) if (d[i] === want && (!lis.length || nums[i]! < nums[lis[0]!]!)) { lis.unshift(i); want--; }
    const final: Json = {
        title: `The longest increasing subsequence has ${answer} numbers`,
        layout: 'column', gap: 'md', given: ['nums'],
        items: [
            numsArray(nums, k => (lis.includes(k) ? 'good' : undefined), { note: `one longest: ${lis.map(k => nums[k]).join(', ')}` }),
            { kind: 'group', id: 'out', layout: 'row', gap: 'lg', align: 'center', items: [
                { kind: 'array', id: 'tails', label: 'tails', labelAt: 'left', items: cells(seen[n - 1]!) },
                { kind: 'value', id: 'answer', label: 'len(tails)', value: answer, tone: 'good' },
            ] },
        ],
        caption: mixed >= 0 ? `Every version finds ${answer}. tails is only a record of the best ends: after ${nums[mixed]} it was [${seen[mixed]!.join(', ')}], not a subsequence.` : `Every version finds ${answer}. tails is only a record of the best end for each length; its length is the answer.`,
    };
    return { prep, base, table, scan, binary, final };
}
