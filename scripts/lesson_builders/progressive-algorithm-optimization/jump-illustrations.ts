// The Illustrations (structure diagrams, docs/structure-diagrams.md) of the Jump Game II scene: one per code file,
// each a still of the idea that version rests on, drawn on the scene's array.
import { distances, recursionTrace } from './algorithms.js';

type Json = Record<string, unknown>;

const LAYER_TONES = ['accent', 'info', 'good', 'warn', 'bad'] as const;
const layerTone = (k: number) => LAYER_TONES[k % LAYER_TONES.length]!;
const cells = (xs: number[], tone?: (i: number) => string | undefined) => xs.map((v, i) => ({ id: `c${i}`, value: v, ...(tone?.(i) ? { tone: tone(i) } : {}) }));
const numsArray = (nums: number[], tone?: (i: number) => string | undefined, extra: Json = {}) =>
    ({ kind: 'array', id: 'nums', label: 'nums', labelAt: 'left', items: cells(nums, tone), ...extra });

export function jumpIllustrations(nums: number[]) {
    const n = nums.length, d = distances(nums), answer = d[n - 1]!;
    const layers = Array.from({ length: answer + 1 }, (_, k) => d.flatMap((x, i) => (x === k ? [i] : [])));
    const lands = (j: number, i: number) => j < i && i <= j + nums[j]!;

    // Prep: a jump from 1 lands on any of the indices after it, up to 1 + nums[1].
    const pj = Math.min(1, n - 2), far = Math.min(n - 1, pj + nums[pj]!), pi = Math.min(far, pj + 2);
    const prep: Json = {
        title: `can_land: from index ${pj}, a jump lands on ${pj + 1}..${far}`,
        layout: 'column', gap: 'md', given: ['nums'],
        items: [
            numsArray(nums, k => (k === pj ? 'accent' : k > pj && k <= far ? 'good' : undefined)),
            { kind: 'value', id: 'far', label: 'far', tex: `${pj} + ${nums[pj]} = ${far}`, tone: 'accent' },
        ],
        pointers: [{ id: 'j', to: `nums.c${pj}`, label: 'j', side: 'top', tone: 'accent' }, { id: 'i', to: `nums.c${pi}`, label: 'i', side: 'top', tone: 'good' }],
        ranges: [{ id: 'lands', from: `nums.c${pj + 1}`, to: `nums.c${far}`, label: `lands on: ${pj + 1}..${far}`, side: 'bottom', style: 'bracket', tone: 'good' }],
        caption: `nums[j] is the LONGEST jump from j, so every index after j up to j + nums[j] can be landed on. j < i <= far is the whole test.`,
    };

    // Base: the questions the recursion asks to answer "the fewest jumps to index t", as a tree; repeats are marked.
    const t = Math.min(4, n - 1), seen = new Map<number, number>();
    let ids = 0;
    const ask = (i: number): Json => {
        const times = (seen.get(i) ?? 0) + 1; seen.set(i, times);
        const kids = i === 0 ? [] : Array.from({ length: i }, (_, j) => j).filter(j => lands(j, i)).map(ask);
        return { id: `q${ids++}`, value: `to ${i}`, ...(times > 1 ? { tone: 'warn' } : {}), children: kids };
    };
    const tree = ask(t);
    const asked = recursionTrace(nums).at(-1)!.asked as number[];
    const calls = asked.reduce((a, b) => a + b, 0);
    const base: Json = {
        title: `fewest: the questions behind "the fewest jumps to ${t}"; amber ones were asked before`,
        layout: 'column', gap: 'md', given: ['nums'],
        items: [
            numsArray(nums),
            { kind: 'tree', id: 'calls', label: `fewest jumps to ${t}`, root: tree },
            { kind: 'array', id: 'asked', label: 'asked', labelAt: 'left', items: cells(asked, k => (asked[k]! > 1 ? 'warn' : undefined)),
                note: `for index ${n - 1}: the fewest jumps to each index, asked ${calls} times in all` },
        ],
        caption: 'Each question asks again about every earlier index that can jump to it, and nothing is remembered, so the same questions come back over and over.',
    };

    // Leap 1: the table at i, with the earlier indices that can land on it lit.
    const di = Math.min(4, n - 1), from = Array.from({ length: di }, (_, j) => j).filter(j => lands(j, di));
    const bestJ = from.reduce((a, b) => (d[b]! < d[a]! ? b : a));
    const dp: Json = {
        title: `min_jumps_table: dp[${di}] from the earlier entries that can land on ${di}`,
        layout: 'column', gap: 'md', given: ['nums'],
        items: [
            numsArray(nums, k => (from.includes(k) ? 'good' : undefined), { note: `lit: j + nums[j] >= ${di}` }),
            { kind: 'array', id: 'dp', label: 'dp', labelAt: 'left', items: d.map((v, i) => ({ id: `c${i}`, value: i <= di ? v : '', ...(i === di ? { tone: 'accent' } : i === bestJ ? { tone: 'good' } : {}) })),
                note: `dp[${di}] = min(${from.map(j => `dp[${j}]`).join(', ')}) + 1 = ${d[di]}` },
        ],
        links: [{ id: 'from-best', from: `dp.c${bestJ}`, to: `dp.c${di}`, tone: 'good' }],
        caption: `Only ${n} different questions exist, one per index: each answer is stored once and every later ask is a lookup. O(n²): every i still checks every j before it.`,
    };

    // Leap 2: the breadth-first search tree, one row per distance.
    const parent = nums.map(() => -1);
    { const queue = [0], got = new Set([0]); for (const i of queue) for (let k = i + 1; k <= Math.min(n - 1, i + nums[i]!); k++) if (!got.has(k)) { got.add(k); parent[k] = i; queue.push(k); } }
    const bfs: Json = {
        title: 'min_jumps_bfs: indices by distance from 0, each under the index that first reached it',
        layout: 'column', gap: 'md', given: ['nums'],
        items: [
            numsArray(nums, k => layerTone(d[k]!)),
            { kind: 'graph', id: 'search', directed: true, layout: 'layered', dir: 'down',
                nodes: nums.map((_, i) => ({ id: `n${i}`, value: i, tone: layerTone(d[i]!) })),
                edges: parent.flatMap((p, k) => (p < 0 ? [] : [[`n${p}`, `n${k}`]])),
                note: layers.map((L, k) => `${k}: ${L.join(', ')}`).join(' · ') },
        ],
        caption: 'Jumps are moves of equal cost, so the fewest jumps is a shortest path. Look at the rows: each layer is a run of neighbouring indices.',
    };

    // Leap 3: the layers as intervals of nums.
    const interval: Json = {
        title: `min_jumps_layers: each layer is start..end, ${answer} jumps`,
        layout: 'column', gap: 'md', given: ['nums'],
        items: [numsArray(nums, k => layerTone(d[k]!))],
        ranges: layers.slice(1).map((L, k) => ({ id: `layer-${k + 1}`, from: `nums.c${L[0]}`, to: `nums.c${L.at(-1)}`, label: `layer ${k + 1}: ${L[0]}..${L.at(-1)}`,
            side: 'top', style: 'bracket', tone: layerTone(k + 1) })),
        caption: 'A shorter jump is always allowed, so distance never drops: each layer is an unbroken run. The next one ends at the largest i + nums[i] over this one.',
    };

    // Leap 4: the frontier at the moment a layer is finished: i has passed end, reach is the next end.
    const L1 = layers[Math.min(1, answer)]!, fEnd = L1.at(-1)!, fReach = Math.max(...L1.map(i => Math.min(n - 1, i + nums[i]!)), fEnd);
    const frontier: Json = {
        title: `min_jumps_frontier: layer 1 is scanned; the next one ends at reach = ${fReach}`,
        layout: 'column', gap: 'md', given: ['nums'],
        items: [
            numsArray(nums, k => (k <= fEnd ? 'info' : undefined)),
            { kind: 'group', id: 'state', layout: 'row', gap: 'lg', items: [
                { kind: 'value', id: 'end', label: 'end', value: fEnd, tone: 'info' },
                { kind: 'value', id: 'reach', label: 'reach', value: fReach, tone: 'accent' },
                { kind: 'value', id: 'jumps', label: 'jumps', value: 1, tone: 'good' },
            ] },
        ],
        pointers: [{ id: 'p-end', to: `nums.c${fEnd}`, label: 'end', side: 'top', tone: 'info' }, { id: 'p-reach', to: `nums.c${fReach}`, label: 'reach', side: 'top', tone: 'accent' },
            ...(fEnd + 1 < n ? [{ id: 'p-i', to: `nums.c${fEnd + 1}`, label: 'i', side: 'bottom', tone: 'muted' }] : [])],
        caption: 'i never goes back: it already stands on the next layer\'s start. One running maximum, reach, is the next layer\'s end. O(n).',
    };

    // Leap 5: one pass; a jump is counted where i == end, the last index of each layer.
    const counted: number[] = [];
    { let end = 0, reach = 0; for (let i = 0; i < n - 1; i++) { reach = Math.max(reach, i + nums[i]!); if (i === end) { counted.push(i); end = reach; } } }
    const greedy: Json = {
        title: `min_jumps_one_pass: a jump is counted at i = ${counted.join(', ')}`,
        layout: 'column', gap: 'md', given: ['nums'],
        items: [numsArray(nums, k => (counted.includes(k) ? 'good' : undefined), { note: 'lit: i == end, the last index of a layer' })],
        pointers: counted.map((i, k) => ({ id: `jump-${k + 1}`, to: `nums.c${i}`, label: `+1`, side: 'top', tone: 'good' })),
        ranges: layers.slice(1).map((L, k) => ({ id: `layer-${k + 1}`, from: `nums.c${L[0]}`, to: `nums.c${L.at(-1)}`, label: `layer ${k + 1}`, side: 'bottom', style: 'bracket', tone: layerTone(k + 1) })),
        caption: 'When i reaches end, the layer is scanned: count a jump and move end to reach. One loop, two numbers. O(n) time, O(1) space.',
    };

    // Final: one shortest way, as jumps along nums.
    const path = [n - 1]; while (parent[path[0]!]! >= 0) path.unshift(parent[path[0]!]!);
    const final: Json = {
        title: `${answer} jumps: ${path.join(' → ')}`,
        layout: 'row', gap: 'lg', align: 'center', given: ['nums'],
        items: [numsArray(nums, k => (path.includes(k) ? 'good' : undefined)), { kind: 'value', id: 'jumps', label: 'jumps', value: answer, tone: 'good' }],
        links: path.slice(1).map((k, s) => ({ id: `jump-${s + 1}`, from: `nums.c${path[s]}`, to: `nums.c${k}`, tone: 'good', route: 'curved' })),
        caption: 'Every version finds the same answer: by asking again, by a table, by a search, and by layers kept as two numbers.',
    };
    return { prep, base, dp, bfs, interval, frontier, greedy, final };
}
