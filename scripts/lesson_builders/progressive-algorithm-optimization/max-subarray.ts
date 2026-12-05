/** Display-only Python and recorded runs for the Maximum Subarray scene: one algorithm version per step. */
import { recorder, lineIn } from './algorithms.js';
import { MAXIMUM_SUBARRAY } from './max-subarray-plan.js';

/**
 * The numbers every step runs on. The best run is 2, −1, 3 (indices 2..4, sum 4): it beats the 3 at the front, and
 * it holds a negative number. The running sum goes negative twice (after −4 and after −5), and both times the final
 * version drops it and starts again.
 */
export const SUBARRAY_NUMS = [3, -4, 2, -1, 3, -5, 1];

/** The largest sum of a non-empty run of neighbours, with the first such run (by start, then end): the reference every version is checked against. */
export function bestSubarray(nums: number[]): { best: number; lo: number; hi: number } {
    let best = -Infinity, lo = -1, hi = -1;
    for (let i = 0; i < nums.length; i++) for (let j = i; j < nums.length; j++) {
        const s = nums.slice(i, j + 1).reduce((a, b) => a + b, 0);
        if (s > best) { best = s; lo = i; hi = j; }
    }
    return { best, lo, hi };
}
/** A number as the messages write it: −4, not -4. */
const num = (x: number) => (x < 0 ? `−${-x}` : `${x}`);
/** A number in a sum: (−4) in brackets when negative. */
const par = (x: number) => (x < 0 ? `(${num(x)})` : num(x));
const list = (xs: number[]) => xs.map(num).join(', ');
const span = (nums: number[], i: number, j: number) => `${i}..${j} (${list(nums.slice(i, j + 1))})`;

// ── Prep: the sum of one subarray ──

export const SUBARRAY_SUM_SOURCE = `def subarray_sum(nums, i, j):
    total = 0
    for k in range(i, j + 1):  # nums[i] up to nums[j], both included
        total += nums[k]
    return total`;

/** One subarray per call. Per frame: nums, i, j, k (−1: unset), total, and texts. */
export function subarraySumTrace(nums: number[], calls: [number, number][]) {
    const L = lineIn(SUBARRAY_SUM_SOURCE), n = nums.length;
    const v = { nums, i: -1, j: -1, k: -1, total: 0, callText: 'call: —', totalText: 'total: —', outText: 'returns: —' };
    const { trace, emit } = recorder(v);
    calls.forEach(([i, j], c) => {
        const last = c === calls.length - 1;
        Object.assign(v, { i, j, k: -1, total: 0, callText: `call ${c + 1} of ${calls.length}: subarray_sum(nums, ${i}, ${j})`, totalText: 'total: —', outText: 'returns: —' });
        emit(L('def subarray_sum('), c === 0 ? `One subarray per call, and one question: what do the numbers from index ${i} to index ${j}, both included, add up to? Here they are ${list(nums.slice(i, j + 1))}.`
            : `A new call: indices ${i} to ${j}, the numbers ${list(nums.slice(i, j + 1))}.`);
        v.totalText = 'total = 0';
        emit(L('total = 0'), 'Nothing added yet.');
        for (let k = i; k <= j; k++) {
            const old = v.total; v.k = k; v.total += nums[k]!; v.totalText = `total = ${num(old)} + ${par(nums[k]!)} = ${num(v.total)}`;
            emit(L('total += nums[k]'), `Add nums[${k}] = ${num(nums[k]!)}: the total ${v.total > old ? 'rises' : 'falls'} to ${num(v.total)}.`);
        }
        v.k = -1; v.outText = `returns ${num(v.total)}`;
        const said = `The numbers ${i}..${j} sum to ${num(v.total)}${v.total < 0 ? ': a negative sum' : ''}.`;
        emit(L('return total'), last ? `${said} The whole problem: of all the subarrays (runs of neighbours, at least one number long), which has the largest sum? There are n(n + 1)/2 of them, ${n * (n + 1) / 2} here. Every version in this scene finds the same largest sum; they differ in how much adding they do.` : said, last ? 'Done' : 'Running');
    });
    return trace;
}

// ── Base solution: every (i, j), summed from scratch. O(n³) ──

export const ALL_SUBARRAYS_SOURCE = `def max_subarray_brute(nums):
    n = len(nums)
    best = nums[0]  # a subarray is never empty
    for i in range(n):
        for j in range(i, n):
            total = 0
            for k in range(i, j + 1):  # add nums[i..j] from scratch
                total += nums[k]
            best = max(best, total)
    return best`;

/**
 * Per frame: nums, added (how many times each number was added), i, j, k (−1 unset), total, best, bestLo and bestHi
 * (the best subarray so far; −1), adds, and label texts.
 */
export function allSubarraysTrace(nums: number[]) {
    const L = lineIn(ALL_SUBARRAYS_SOURCE), n = nums.length;
    const v = { nums, added: nums.map(() => 0), i: -1, j: -1, k: -1, total: 0, best: 0, bestLo: -1, bestHi: -1, adds: 0,
        ijText: 'subarray: —', totalText: 'total: —', bestText: 'best: —', addsText: 'additions = 0' };
    const { trace, emit } = recorder(v);
    emit(L('def max_subarray_brute('), `The numbers are ${list(nums)}. A subarray is a run of neighbours, at least one number long. Which one has the largest sum? The plainest correct idea: try every start i and every end j, add up nums[i..j] from scratch, and keep the largest.`);
    Object.assign(v, { best: nums[0]!, bestLo: 0, bestHi: 0, bestText: `best = ${num(nums[0]!)} (0..0)` });
    emit(L('best = nums[0]'), `best starts at nums[0] = ${num(nums[0]!)}, the sum of a real subarray: index 0 alone. Not at 0: if every number were negative, 0 would be a sum no subarray has.`);
    for (let i = 0; i < n; i++) {
        Object.assign(v, { i, j: -1, k: -1, total: 0, ijText: `i = ${i}`, totalText: 'total: —' });
        emit(L('for i in range(n)'), `Every subarray that starts at index ${i}: ${n - i} of them.`);
        for (let j = i; j < n; j++) {
            Object.assign(v, { j, k: -1, total: 0, ijText: `subarray ${i}..${j}`, totalText: 'total = 0' });
            emit(L('total = 0'), `Subarray ${span(nums, i, j)}. Its sum is added up from scratch, starting at 0.`);
            for (let k = i; k <= j; k++) {
                const old = v.total; v.k = k; v.total += nums[k]!; v.added[k]!++; v.adds++;
                Object.assign(v, { totalText: `total = ${num(old)} + ${par(nums[k]!)} = ${num(v.total)}`, addsText: `additions = ${v.adds}` });
                emit(L('total += nums[k]'), `Add nums[${k}] = ${num(nums[k]!)}: total ${num(v.total)}.${v.added[k]! > 1 ? ` nums[${k}] has been added ${v.added[k]} times now.` : ''}`);
            }
            v.k = -1;
            const better = v.total > v.best;
            if (better) Object.assign(v, { best: v.total, bestLo: i, bestHi: j, bestText: `best = ${num(v.total)} (${i}..${j})` });
            emit(L('best = max(best, total)'), better ? `${i}..${j} sums to ${num(v.total)}: more than any subarray so far. A new best.` : `${i}..${j} sums to ${num(v.total)}: not more than the best so far, ${num(v.best)}.`);
        }
    }
    Object.assign(v, { i: -1, j: -1, ijText: 'subarray: —', totalText: 'total: —' });
    const most = Math.max(...v.added), pairs = n * (n + 1) / 2;
    emit(L('return best'), `The largest sum is ${num(v.best)}, from subarray ${span(nums, v.bestLo, v.bestHi)}. Why it is right: every non-empty subarray was summed exactly and compared. Cost: ${v.adds} additions for the ${pairs} subarrays of ${n} numbers, and the row "added" shows a number added up to ${most} times. Neighbouring subarrays share almost all their numbers, and each is added up again from 0. That is n(n + 1)(n + 2)/6 additions, O(n³) time, and O(1) extra space.`, 'Done');
    return trace;
}

// ── Leap 1: the sums for (i, j) and (i, j + 1) share all but nums[j + 1], so keep a running sum per start. O(n²) ──

export const RUNNING_SOURCE = `def max_subarray_running(nums):
    n = len(nums)
    best = nums[0]  # a subarray is never empty
    for i in range(n):
        total = 0
        for j in range(i, n):
            total += nums[j]  # now the sum of nums[i..j]
            best = max(best, total)
    return best`;

/** Per frame: nums, added, i and j (−1), total, best, bestLo, bestHi, adds, and texts. */
export function runningTrace(nums: number[]) {
    const L = lineIn(RUNNING_SOURCE), n = nums.length, top = L('def max_subarray_running('), base = allSubarraysTrace(nums).at(-1)!, leap = MAXIMUM_SUBARRAY.leaps[0]!;
    const v = { nums, added: nums.map(() => 0), i: -1, j: -1, total: 0, best: 0, bestLo: -1, bestHi: -1, adds: 0,
        keyText: 'key point: —', ijText: 'subarray: —', totalText: 'total: —', bestText: 'best: —', addsText: 'additions = 0' };
    const { trace, emit } = recorder(v);
    const a = Math.min(2, n - 1), b = Math.min(a + 1, n - 1), c = Math.min(a + 2, n - 1);
    emit(top, `The base solution made ${base.adds} additions for ${n * (n + 1) / 2} subarrays. Before any new code, look at subarrays with the same start: ${span(nums, a, b)}, then ${span(nums, a, c)}. The second was added up from 0 again.`);
    emit(top, `The question for this leap: ${leap.question}`);
    v.keyText = 'key point: sum(i..j + 1) = sum(i..j) + nums[j + 1]';
    emit(top, 'Key point 1: no. The sum of i..j + 1 is the sum of i..j plus nums[j + 1]. Everything else was added up already.');
    v.keyText = 'key point: one running total per start';
    emit(top, 'Key point 2: so, for each start i, keep one running total: start it at 0 and add nums[j] as j moves right. After each addition it IS the sum of i..j. One addition per subarray, not j − i + 1.');
    v.keyText = 'key point: the same subarrays, less adding';
    emit(top, 'Key point 3: every subarray is still tried and compared with best, so the answer cannot change. Only the adding is shared.');
    Object.assign(v, { best: nums[0]!, bestLo: 0, bestHi: 0, bestText: `best = ${num(nums[0]!)} (0..0)` });
    emit(L('best = nums[0]'), `As before: best starts at nums[0] = ${num(nums[0]!)}.`);
    for (let i = 0; i < n; i++) {
        Object.assign(v, { i, j: -1, total: 0, ijText: `i = ${i}`, totalText: 'total = 0' });
        emit(L('total = 0'), `Start i = ${i}: a new running total, 0.`);
        for (let j = i; j < n; j++) {
            const old = v.total; v.j = j; v.total += nums[j]!; v.added[j]!++; v.adds++;
            Object.assign(v, { ijText: `subarray ${i}..${j}`, totalText: `total = ${num(old)} + ${par(nums[j]!)} = ${num(v.total)}`, addsText: `additions = ${v.adds}` });
            emit(L('total += nums[j]'), j === i ? `nums[${i}] = ${num(nums[i]!)} alone: total ${num(v.total)}.` : `The sum of ${i}..${j - 1} was ${num(old)}; add nums[${j}] = ${num(nums[j]!)}: the sum of ${i}..${j} is ${num(v.total)}. One addition.`);
            const better = v.total > v.best;
            if (better) Object.assign(v, { best: v.total, bestLo: i, bestHi: j, bestText: `best = ${num(v.total)} (${i}..${j})` });
            emit(L('best = max(best, total)'), better ? `${num(v.total)} is a new best: ${i}..${j}.` : `Not more than ${num(v.best)}.`);
        }
    }
    Object.assign(v, { i: -1, j: -1, ijText: 'subarray: —', totalText: 'total: —', keyText: 'key point: O(n²) time, O(1) space' });
    emit(L('return best'), `${num(v.best)}, the same as the base solution. Why it is right: after adding nums[j], total is exactly the sum of i..j, the number the base solution added up from scratch. Cost: ${v.adds} additions, one per subarray, where the base solution made ${base.adds}: n(n + 1)/2, O(n²) time. Still O(1) space. Every start is still tried for every end.`, 'Done');
    return trace;
}

// ── Leap 2: sum(i..j) = prefix(j + 1) − prefix(i), so the best start for end j has the lowest prefix. O(n) time, O(1) space ──

export const LOWEST_PREFIX_SOURCE = `def max_subarray_prefix(nums):
    n = len(nums)
    best = nums[0]  # a subarray is never empty
    prefix = 0  # the sum of every number before j
    lowest = 0  # the lowest prefix so far: 0 for none at all
    for j in range(n):
        prefix += nums[j]  # now the sum of nums[0..j]
        best = max(best, prefix - lowest)  # the best subarray ending at j
        lowest = min(lowest, prefix)  # a start for the subarrays after j
    return best`;

/**
 * Per frame: nums, j (−1), prefix, lowest, start (the index the best subarray ending at j starts at: one after the
 * lowest prefix; −1), pre (pre[k]: the prefix through k, drawn for k ≤ j), ending (prefix − lowest; 0 unset), best,
 * bestLo, bestHi, steps, and texts.
 */
export function lowestPrefixTrace(nums: number[]) {
    const L = lineIn(LOWEST_PREFIX_SOURCE), n = nums.length, top = L('def max_subarray_prefix('), last = runningTrace(nums).at(-1)!, leap = MAXIMUM_SUBARRAY.leaps[1]!;
    const v = { nums, j: -1, prefix: 0, lowest: 0, start: -1, lowAt: 0, pre: nums.map(() => 0), low: nums.map(() => 0), ending: 0, best: 0, bestLo: -1, bestHi: -1, steps: 0,
        keyText: 'key point: —', jText: 'j: —', prefixText: 'prefix: —', lowestText: 'lowest: —', bestText: 'best: —' };
    const { trace, emit } = recorder(v);
    const e = Math.min(4, n - 1), sums = Array.from({ length: e + 1 }, (_, s) => e - s).map(i => `${i}..${e}: ${num(nums.slice(i, e + 1).reduce((x, y) => x + y, 0))}`);
    emit(top, `The last version made ${last.adds} additions: for every end j it tried every start i, one by one. Look at the subarrays that end at j = ${e}: ${sums.join('; ')}. Only one of them can be the best, yet all were worked out.`);
    emit(top, `The question for this leap: ${leap.question}`);
    v.keyText = 'key point: sum(i..j) = prefix(j + 1) − prefix(i)';
    emit(top, 'Key point 1: write prefix(j) for the sum of every number before j, with prefix(0) = 0. Then the sum of i..j is prefix(j + 1) − prefix(i): everything up to j, less everything before i.');
    v.keyText = 'key point: the best start has the lowest prefix';
    emit(top, 'Key point 2: for a fixed end j, prefix(j + 1) is fixed. So the largest sum ending at j subtracts the SMALLEST prefix(i), for i from 0 to j. The best start comes just after the lowest point.');
    v.keyText = 'key point: carry prefix and the lowest prefix';
    emit(top, 'Key point 3: one pass is enough. Carry prefix as one number, and the lowest prefix seen so far. At each j the best sum ending there is prefix − lowest; only then does lowest take in the new prefix, so the subarray is never empty.');
    Object.assign(v, { best: nums[0]!, bestLo: 0, bestHi: 0, bestText: `best = ${num(nums[0]!)} (0..0)` });
    emit(L('best = nums[0]'), `As before: best starts at nums[0] = ${num(nums[0]!)}.`);
    v.prefixText = 'prefix = 0';
    emit(L('prefix = 0'), 'prefix(0) = 0: before index 0 there is nothing to add.');
    v.lowestText = 'lowest = 0 (start 0)';
    emit(L('lowest = 0'), 'The lowest prefix so far is that empty one, 0. Subtracting it means starting at index 0.');
    for (let j = 0; j < n; j++) {
        const old = v.prefix; v.j = j; v.prefix += nums[j]!; v.pre[j] = v.prefix; v.steps++;
        Object.assign(v, { start: -1, ending: 0, jText: `j = ${j}`, prefixText: `prefix = ${num(old)} + ${par(nums[j]!)} = ${num(v.prefix)}` });
        emit(L('prefix += nums[j]'), `prefix takes in nums[${j}] = ${num(nums[j]!)}: ${num(v.prefix)}, the sum of nums[0..${j}].`);
        v.ending = v.prefix - v.lowest; v.start = v.lowAt; v.low[j] = v.lowest;   // low[j]: the lowest prefix the end j subtracts
        const better = v.ending > v.best;
        if (better) Object.assign(v, { best: v.ending, bestLo: v.start, bestHi: j, bestText: `best = ${num(v.ending)} (${v.start}..${j})` });
        emit(L('best = max(best, prefix - lowest)'), `The best subarray ending at ${j} starts just after the lowest point: ${span(nums, v.start, j)}, sum ${num(v.prefix)} − ${par(v.lowest)} = ${num(v.ending)}. ${better ? 'A new best.' : `Not more than ${num(v.best)}.`}`);
        if (v.prefix < v.lowest) {
            v.lowest = v.prefix; v.lowAt = j + 1; v.lowestText = `lowest = ${num(v.lowest)} (start ${j + 1})`;
            emit(L('lowest = min(lowest, prefix)'), `prefix ${num(v.prefix)} is the lowest yet. Any later subarray does best to start right after it, at ${j + 1}: everything up to ${j} sums to less than nothing.`);
        } else {
            emit(L('lowest = min(lowest, prefix)'), `prefix ${num(v.prefix)} is not below ${num(v.lowest)}: lowest stays, and so does the best start, ${v.lowAt}.`);
        }
    }
    Object.assign(v, { j: -1, start: -1, ending: 0, jText: 'j: —', keyText: 'key point: O(n) time, O(1) space' });
    emit(L('return best'), `${num(v.best)}, as before. Why it is right: for each end j, the best start is the one with the lowest prefix before it, and every end was taken. Cost: ${v.steps} steps of one addition and two comparisons: O(n) time, where the last version made ${last.adds} additions. Space O(1): prefix and lowest are two numbers. The past prefixes in the chart are only drawn, not kept.`, 'Done');
    return trace;
}

// ── Leap 3: Kadane. The best sum ending at j is nums[j], or nums[j] plus the best ending at j − 1. O(n) time, O(1) space ──

export const KADANE_SOURCE = `def max_subarray_kadane(nums):
    n = len(nums)
    best = nums[0]  # a subarray is never empty
    ending = 0  # the best sum of a subarray ending just before j
    for j in range(n):
        ending = max(nums[j], ending + nums[j])  # start again at j, or extend
        best = max(best, ending)
    return best`;

/**
 * Per frame: nums, j (−1), ending, start (where the subarray `ending` sums starts; −1), restart (1: started again at
 * j, 0: extended, −1: neither yet), ends (ending at each index so far, a growing list), prefix and lowest (the last
 * version's numbers, kept alongside to show ending = prefix − lowest; not in the code), best, bestLo, bestHi, steps, texts.
 */
export function kadaneTrace(nums: number[]) {
    const L = lineIn(KADANE_SOURCE), n = nums.length, top = L('def max_subarray_kadane('), leap = MAXIMUM_SUBARRAY.leaps[2]!;
    const v = { nums, j: -1, ending: 0, start: -1, restart: -1, ends: [] as number[], end: nums.map(() => 0), bestAt: nums.map(() => 0), prefix: 0, lowest: 0, best: 0, bestLo: -1, bestHi: -1, steps: 0,
        keyText: 'key point: —', jText: 'j: —', endingText: 'ending: —', sameText: 'prefix − lowest: —', bestText: 'best: —' };
    const { trace, emit } = recorder(v);
    const diffs = lowestPrefixTrace(nums).filter(f => (f.line as number) === lineIn(LOWEST_PREFIX_SOURCE)('best = max(best, prefix - lowest)')).map(f => num(f.ending as number));
    emit(top, `The last version kept two numbers, prefix and lowest, and at each j used only their difference, prefix − lowest: the best sum of a subarray ending at j. Along the pass it was ${diffs.join(', ')}.`);
    emit(top, `The question for this leap: ${leap.question}`);
    v.keyText = 'key point: ending(j) = max(nums[j], ending(j − 1) + nums[j])';
    emit(top, 'Key point 1: yes. A subarray ending at j is either nums[j] alone, or nums[j] added to a subarray ending at j − 1, and the best of those uses the best one ending at j − 1. So ending(j) = max(nums[j], ending(j − 1) + nums[j]).');
    v.keyText = 'key point: a negative running sum never helps';
    emit(top, 'Key point 2: so extend when the sum carried in helps, and start again at j when it does not. A negative sum carried in can only lower nums[j]: it is dropped.');
    v.keyText = 'key point: starting again = a new lowest prefix';
    emit(top, 'Key point 3: it is the last version seen differently. ending is prefix − lowest, and the carried sum is negative exactly when the prefix before j is a new lowest point. One number does the work of two.');
    Object.assign(v, { best: nums[0]!, bestLo: 0, bestHi: 0, bestText: `best = ${num(nums[0]!)} (0..0)` });
    emit(L('best = nums[0]'), `As before: best starts at nums[0] = ${num(nums[0]!)}.`);
    v.endingText = 'ending = 0';
    emit(L('ending = 0'), 'Before index 0 nothing is carried: ending = 0, so index 0 starts with nums[0] alone.');
    for (let j = 0; j < n; j++) {
        const old = v.ending, x = nums[j]!, again = old < 0, lowBefore = v.lowest;
        v.j = j; v.steps++; v.ending = Math.max(x, old + x); v.ends.push(v.ending); v.end[j] = v.ending; v.bestAt[j] = v.best; v.restart = again ? 1 : 0;
        if (again || j === 0) v.start = j;
        v.prefix += x;
        if (v.prefix - lowBefore !== v.ending) throw new Error(`ending ${v.ending} is not prefix − lowest at ${j}`);
        Object.assign(v, { jText: `j = ${j}`, endingText: `ending = max(${num(x)}, ${num(old)} + ${par(x)}) = ${num(v.ending)}`, sameText: `prefix − lowest = ${num(v.prefix)} − ${par(lowBefore)} = ${num(v.ending)}` });
        emit(L('ending = max(nums[j], ending + nums[j])'), j === 0 ? `Index 0: nothing carried, so ending = nums[0] = ${num(x)}.`
            : again ? `The sum carried in, ${num(old)}, is negative: adding it would lower nums[${j}]. Drop it and start again at ${j}: ending = ${num(x)}. In the last version, the prefix before ${j} (${num(lowBefore)}) was a new lowest point here.`
                : `The sum carried in, ${num(old)}, is not negative: extend it. ${num(old)} + ${par(x)} = ${num(v.ending)}, the sum of ${span(nums, v.start, j)}.`);
        v.lowest = Math.min(v.lowest, v.prefix);
        const better = v.ending > v.best;
        if (better) Object.assign(v, { best: v.ending, bestLo: v.start, bestHi: j, bestText: `best = ${num(v.ending)} (${v.start}..${j})` });
        v.bestAt[j] = v.best;
        emit(L('best = max(best, ending)'), better ? `${num(v.ending)} is a new best: ${v.start}..${j}.` : `Not more than ${num(v.best)}.`);
    }
    Object.assign(v, { j: -1, restart: -1, jText: 'j: —', keyText: 'key point: O(n) time, O(1) space' });
    emit(L('return best'), `${num(v.best)}, as every version found. Why it is right: ending is always the best sum of a subarray ending at j (it equals prefix − lowest of the last version), and best takes the largest over every j. Cost: ${v.steps} steps, O(n) time, and O(1) space: two numbers. This is Kadane's algorithm.`, 'Done');
    return trace;
}

// ── Compare and reflect ──

/** The base solution's additions and the final version's steps. */
export const subarrayCost = (nums: number[]) => ({ adds: allSubarraysTrace(nums).at(-1)!.adds as number, steps: kadaneTrace(nums).at(-1)!.steps as number });

/** The answers of the four versions on nums. */
export const subarrayAnswers = (nums: number[]) => [allSubarraysTrace(nums), runningTrace(nums), lowestPrefixTrace(nums), kadaneTrace(nums)].map(t => t.at(-1)!.best as number);

/** Every list of 1..maxLen numbers from −maxAbs..maxAbs: whether all four versions agree with the reference on each. */
export function subarrayAgreement(maxLen: number, maxAbs: number) {
    let arrays = 0, agree = 0;
    const walk = (nums: number[]) => {
        if (nums.length) {
            arrays++;
            const want = bestSubarray(nums).best;
            if (subarrayAnswers(nums).every(x => x === want)) agree++;
        }
        if (nums.length < maxLen) for (let x = -maxAbs; x <= maxAbs; x++) walk([...nums, x]);
    };
    walk([]);
    return { arrays, agree };
}

/** Per frame: nums, bestLo and bestHi (the best subarray), and label texts. One frame per point to compare or reflect on. */
export function subarrayReflectTrace(nums: number[], tested: { arrays: number; agree: number }, maxLen: number, maxAbs: number) {
    const { best, lo, hi } = bestSubarray(nums), c = subarrayCost(nums);
    const v = { nums, bestLo: lo, bestHi: hi, baseText: `every subarray: ${c.adds} additions, O(n³) time, O(1) space`, runText: 'running sums: O(n²); lowest prefix: O(n)', finalText: `Kadane: ${c.steps} steps, O(n) time, O(1) space`, askText: 'reflect: —' };
    const { trace, emit } = recorder(v);
    emit(1, `Both ends of the journey on the same numbers: the base solution and Kadane's algorithm both find ${num(best)}, from ${span(nums, lo, hi)}. The base solution made ${c.adds} additions; Kadane took ${c.steps} steps.`);
    emit(1, `Not only on these numbers: all four versions were run on every list of 1 to ${maxLen} numbers from ${num(-maxAbs)} to ${maxAbs} (${tested.arrays} lists, all-negative ones included) when this lesson was built, and they agreed on ${tested.agree === tested.arrays ? 'every one' : `${tested.agree} of them`}.`);
    const asks = ['Why could the sum of i..j + 1 come from the sum of i..j with one addition? What about sums made that possible?',
        'For a fixed end j, why is the best start the one just after the lowest prefix? Why must lowest be updated only after best?',
        'Why does Kadane\'s algorithm start again exactly when the carried sum is negative? How is that the same as a new lowest prefix?',
        'Why does best start at nums[0] and not at 0? What would go wrong on a list of negative numbers only?',
        'Which of these ideas could you use on another problem? Name one problem and the idea.'];
    asks.forEach((ask, k) => { v.askText = `reflect ${k + 1} of ${asks.length}`; emit(1, `Reflect ${k + 1} of ${asks.length}: ${ask} Answer in the chat, in your own words.`, k === asks.length - 1 ? 'Done' : 'Running'); });
    return trace;
}
