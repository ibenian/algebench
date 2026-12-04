// The Illustrations (structure diagrams, docs/structure-diagrams.md) of the Jump Game scene: one per code file, each
// a still of the idea that version rests on, drawn on the scene's numbers.
import { goodIndices, reachable, recursionTrace } from './jump-game.js';

type Json = Record<string, unknown>;

const cells = (xs: (number | string)[], tone?: (i: number) => string | undefined) => xs.map((v, i) => ({ id: `c${i}`, value: v, ...(tone?.(i) ? { tone: tone(i) } : {}) }));
const numsArray = (nums: number[], tone?: (i: number) => string | undefined, extra: Json = {}) =>
    ({ kind: 'array', id: 'nums', label: 'nums', labelAt: 'left', items: cells(nums, tone), ...extra });
const goodArray = (good: boolean[], tone?: (i: number) => string | undefined, extra: Json = {}) =>
    ({ kind: 'array', id: 'good', label: 'good', labelAt: 'left', items: cells(good.map(g => (g ? 'T' : 'F')), tone), ...extra });

export function jumpGameIllustrations(nums: number[]) {
    const n = nums.length, good = goodIndices(nums), from0 = reachable(nums), answer = good[0]!;
    const farthest = (i: number) => Math.min(i + nums[i]!, n - 1);
    const trap = nums.findIndex((x, i) => x === 0 && i < n - 1);

    // Prep: the landings of index 0, and of the trap.
    const prep: Json = {
        title: `landings: from 0, one jump lands on 1..${farthest(0)}; from ${trap}, nowhere`,
        layout: 'column', gap: 'md', given: ['nums'],
        items: [
            numsArray(nums, k => (k === 0 ? 'accent' : k === trap ? 'bad' : k <= farthest(0) ? 'good' : undefined)),
            { kind: 'value', id: 'far', label: 'farthest', tex: `\\min(0 + ${nums[0]}, ${n - 1}) = ${farthest(0)}`, tone: 'accent' },
        ],
        pointers: [{ id: 'i', to: 'nums.c0', label: 'i', side: 'top', tone: 'accent' }, { id: 'trap', to: `nums.c${trap}`, label: '0: no jump', side: 'top', tone: 'bad' }],
        ranges: [{ id: 'lands', from: 'nums.c1', to: `nums.c${farthest(0)}`, label: `lands on: 1..${farthest(0)}`, side: 'bottom', style: 'bracket', tone: 'good' }],
        caption: 'nums[i] is the LONGEST jump, so every index after i up to i + nums[i] can be landed on. A 0 lands nowhere: a trap.',
    };

    // Base: the calls the recursion makes from index 0, as a tree; repeats are marked.
    const seen = new Map<number, number>();
    let ids = 0;
    const ask = (i: number): Json => {
        const times = (seen.get(i) ?? 0) + 1; seen.set(i, times);
        const kids: Json[] = [];
        if (i !== n - 1) for (let k = i + 1; k <= farthest(i); k++) { kids.push(ask(k)); if (good[k]) break; }
        return { id: `q${ids++}`, value: `from ${i}`, ...(times > 1 ? { tone: 'warn' } : i === n - 1 ? { tone: 'good' } : {}), children: kids };
    };
    const tree = ask(0);
    const asked = recursionTrace(nums).at(-1)!.asked as number[], calls = asked.reduce((a, b) => a + b, 0);
    const base: Json = {
        title: 'can_reach: every jump tried, and each landing asked again; amber ones were asked before',
        layout: 'column', gap: 'md', given: ['nums'],
        items: [
            numsArray(nums),
            { kind: 'tree', id: 'calls', label: 'can the end be reached', root: tree },
            { kind: 'array', id: 'asked', label: 'asked', labelAt: 'left', items: cells(asked, k => (asked[k]! > 1 ? 'warn' : undefined)), note: `${calls} calls in all` },
        ],
        caption: 'Each call asks again about every landing, and nothing is remembered, so the same index is asked about over and over: the counts double.',
    };

    // Leap 1: the table, filled from the right; one entry with its landings.
    const ti = good.findIndex((g, i) => g && i < n - 1 && !good[i + 1]), ti2 = ti >= 0 ? ti : n - 2;
    const tk = Array.from({ length: farthest(ti2) - ti2 }, (_, s) => ti2 + 1 + s).find(k => good[k]);
    const table: Json = {
        title: `can_jump_table: good[${ti2}] from the entries of its landings, to its right`,
        layout: 'column', gap: 'md', given: ['nums'],
        items: [
            numsArray(nums, k => (k === ti2 ? 'accent' : undefined)),
            goodArray(good, k => (k === ti2 ? 'accent' : k === tk ? 'good' : k > ti2 && k <= farthest(ti2) ? 'warn' : undefined), { note: 'filled from right to left: T = the end can be reached from here' }),
        ],
        ranges: [{ id: 'lands', from: `good.c${ti2 + 1}`, to: `good.c${farthest(ti2)}`, label: `landings of ${ti2}`, side: 'bottom', style: 'bracket', tone: 'info' }],
        ...(tk !== undefined ? { links: [{ id: 'from-good', from: `good.c${tk}`, to: `good.c${ti2}`, tone: 'good', route: 'curved' }] } : {}),
        caption: `Only ${n} questions exist, one per index, and each needs only entries to its right. Each is stored once; a call becomes a lookup. O(n²).`,
    };

    // Leap 2: goal, the leftmost good index; an index is good when its longest jump reaches goal.
    const leftmost = good.indexOf(true), gi = leftmost > 0 ? leftmost - 1 : 0;
    const goal: Json = {
        title: `can_jump_goal: goal = ${leftmost}, the leftmost index the end can be reached from`,
        layout: 'column', gap: 'md', given: ['nums'],
        items: [
            numsArray(nums, k => (k === leftmost ? 'good' : k === gi && leftmost > 0 ? 'warn' : undefined)),
            goodArray(good, k => (k === leftmost ? 'good' : good[k] ? 'info' : 'muted')),
            ...(leftmost > 0 ? [{ kind: 'value', id: 'test', label: `index ${gi}`, tex: `${gi} + ${nums[gi]} = ${gi + nums[gi]!} ${gi + nums[gi]! >= leftmost ? '\\ge' : '<'} ${leftmost}`, tone: gi + nums[gi]! >= leftmost ? 'good' : 'bad' }] : []),
        ],
        pointers: [{ id: 'goal', to: `nums.c${leftmost}`, label: 'goal', side: 'top', tone: 'good' }],
        caption: 'If i cannot land on the nearest good index, it lands on no good index at all. So keep that one number, goal, and walk from the right.',
    };

    // Leap 3: the run 0..reach of indices reachable from 0.
    const run = from0.lastIndexOf(true);
    const reach: Json = {
        title: `can_jump_reach: the indices reachable from 0 are the run 0..${run}`,
        layout: 'column', gap: 'md', given: ['nums'],
        items: [numsArray(nums, k => (k <= run ? 'good' : k === run + 1 ? 'bad' : 'muted'))],
        ranges: [{ id: 'run', from: 'nums.c0', to: `nums.c${run}`, label: `reach = ${run}`, side: 'bottom', style: 'bracket', tone: 'good' }],
        pointers: run + 1 < n ? [{ id: 'past', to: `nums.c${run + 1}`, label: 'i > reach: stop', side: 'top', tone: 'bad' }] : [],
        caption: 'A shorter last jump lands on any index before i, so the reachable indices never have a gap. One number, reach, is the whole set.',
    };

    const final: Json = {
        title: `${answer ? 'True' : 'False'}: ${answer ? 'the last index is in the run' : `the run stops at ${run}, short of ${n - 1}`}`,
        layout: 'row', gap: 'lg', align: 'center', given: ['nums'],
        items: [numsArray(nums, k => (k <= run ? 'good' : undefined)), { kind: 'value', id: 'answer', label: 'can jump', value: answer ? 'True' : 'False', tone: answer ? 'good' : 'bad' }],
        ranges: [{ id: 'run', from: 'nums.c0', to: `nums.c${run}`, label: `reachable: 0..${run}`, side: 'bottom', style: 'bracket', tone: 'good' }],
        caption: 'Every version gives this answer: by trying every jump, by a table, by the nearest good index, and by the farthest reach.',
    };
    return { prep, base, table, goal, reach, final };
}
