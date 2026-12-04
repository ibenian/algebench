/** Display-only Python and recorded runs for the Longest Increasing Subsequence scene: one algorithm version per step. */
import { recorder, lineIn } from './algorithms.js';

/** The numbers every step runs on: the longest strictly increasing subsequence has 4 numbers (1, 2, 5, 9 is one), and
 *  four of the eight numbers replace a tail, so tails holds [1, 2, 4, 9] at one point, which is not a subsequence. */
export const NUMS = [3, 1, 8, 2, 5, 9, 4, 6];

/** The longest increasing subsequence ending at every index: what the table version must agree with. */
export function endingAt(nums: number[]): number[] {
    const d: number[] = [];
    nums.forEach((x, i) => { d[i] = 1; for (let j = 0; j < i; j++) if (nums[j]! < x) d[i] = Math.max(d[i]!, d[j]! + 1); });
    return d;
}
/** The tails list after every number has been placed: tails[k] = the smallest end of an increasing subsequence of length k + 1. */
export function tailsAfter(nums: number[]): number[][] {
    const tails: number[] = [], out: number[][] = [];
    for (const x of nums) {
        let k = 0; while (k < tails.length && tails[k]! < x) k++;
        tails[k] = x; out.push(tails.slice());
    }
    return out;
}
const s = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
/** Whether ys can be picked out of xs in order. */
const isSubsequence = (ys: number[], xs: number[]) => { let q = 0; for (const x of xs) if (q < ys.length && x === ys[q]) q++; return q === ys.length; };
/** The first index after which tails is not a subsequence of the numbers so far (−1: never). */
export const firstMixed = (nums: number[]) => tailsAfter(nums).findIndex((ts, i) => !isSubsequence(ts, nums.slice(0, i + 1)));

// ── Prep: can nums[i] come right after nums[j] in an increasing subsequence ──

export const CAN_EXTEND_SOURCE = `def can_extend(nums, j, i):
    later = j < i  # a subsequence keeps the order of the list
    return later and nums[j] < nums[i]  # strictly larger: an equal value does not count`;

/** One decision per call. Per frame: nums, j, i, later and ok (−1 not worked out, 0, 1), and texts. */
export function canExtendTrace(nums: number[], calls: [number, number][]) {
    const L = lineIn(CAN_EXTEND_SOURCE);
    const v = { nums, j: -1, i: -1, later: -1, ok: -1, callText: 'call: —', laterText: 'later: —', outText: 'returns: —' };
    const { trace, emit } = recorder(v);
    calls.forEach(([j, i], c) => {
        const later = j < i, ok = later && nums[j]! < nums[i]!, last = c === calls.length - 1;
        Object.assign(v, { j, i, later: -1, ok: -1, callText: `call ${c + 1} of ${calls.length}: can_extend(nums, ${j}, ${i})`, laterText: 'later: —', outText: 'returns: —' });
        emit(L('def can_extend('), c === 0 ? `One decision per call, and no loop: can nums[${i}] = ${nums[i]} come straight after nums[${j}] = ${nums[j]} in an increasing subsequence? A subsequence keeps some of the numbers, in their order, and drops the rest.`
            : `A new call: can nums[${i}] = ${nums[i]} come straight after nums[${j}] = ${nums[j]}?`);
        v.later = later ? 1 : 0; v.laterText = `later = ${j} < ${i}: ${later ? 'True' : 'False'}`;
        emit(L('later = j < i'), later ? `Index ${i} comes after index ${j}, so the order allows it.` : `Index ${i} comes BEFORE index ${j}. A subsequence cannot reorder the list, so this is a no whatever the values are.`);
        v.ok = ok ? 1 : 0; v.outText = later ? `returns ${nums[j]} < ${nums[i]}: ${ok ? 'True' : 'False'}` : 'returns False';
        const said = !later ? `No: ${nums[j]} < ${nums[i]} would hold, but the order does not.` : ok ? `${nums[j]} < ${nums[i]}: yes, ${nums[i]} can extend a subsequence that ends at ${nums[j]}.` : `${nums[j]} is not smaller than ${nums[i]}: no.`;
        emit(L('return later and nums[j] < nums[i]'), last ? `${said} The whole rule: nums[i] can follow nums[j] when j comes first and nums[j] < nums[i], strictly. Every version in this scene asks this; they differ in how often.` : said, last ? 'Done' : 'Running');
    });
    return trace;
}

// ── Base solution: the longest ending at i, asked recursively, nothing kept. O(2ⁿ) ──

export const RECURSION_SOURCE = `def ending_at(nums, i):
    best = 1  # nums[i] on its own
    for j in range(i):
        if nums[j] < nums[i]:  # nums[i] can extend a subsequence ending at j
            best = max(best, ending_at(nums, j) + 1)
    return best

def lis_recursive(nums):
    n = len(nums)
    longest = 0
    for i in range(n):
        longest = max(longest, ending_at(nums, i))
    return longest`;

/**
 * Per frame: nums, asked (how many times "the longest ending at x" was asked), i and j (−1 unset), hit (1 when
 * nums[j] < nums[i], 0 not, −1 not asked), calls and depth, longest (−1 before it is set), and label texts.
 */
export function recursionTrace(nums: number[]) {
    const L = lineIn(RECURSION_SOURCE), n = nums.length;
    const v = { nums, asked: nums.map(() => 0), i: -1, j: -1, hit: -1, calls: 0, depth: 0, longest: -1,
        callText: 'call: —', cmpText: 'nums[j] < nums[i]: —', bestText: 'best: —', callsText: 'calls = 0', longestText: 'longest: —' };
    const { trace, emit } = recorder(v);
    emit(L('def lis_recursive('), `The numbers: ${nums.join(', ')}. The question: how many numbers has the longest strictly increasing subsequence (some of the numbers, in their order, each larger than the one before)? The plainest correct idea: every such subsequence ends somewhere, so ask, for every index i, how long the longest one ending at i is, and take the largest.`);
    v.longest = 0; v.longestText = 'longest = 0';
    emit(L('longest = 0'), 'Nothing found yet.');
    const ending = (i: number, depth: number): number => {
        v.calls++; v.asked[i]!++;
        const times = v.asked[i]!, again = times > 1 ? ` This is time ${times} it is asked, and it is worked out from scratch again.` : '';
        const here = { i, j: -1, hit: -1, depth, callText: `ending_at(nums, ${i})`, cmpText: 'nums[j] < nums[i]: —', callsText: `calls = ${v.calls}` };
        let best = 1;
        Object.assign(v, here, { bestText: 'best = 1' });
        emit(L('best = 1'), `A question: the longest increasing subsequence ending at index ${i} (value ${nums[i]}). nums[${i}] on its own is one, so best starts at 1.${i ? ` Then every earlier index is asked whether ${nums[i]} can follow it.` : ' No index comes before it.'}${again}`);
        for (let j = 0; j < i; j++) {
            const hit = nums[j]! < nums[i]!;
            Object.assign(v, here, { j, hit: hit ? 1 : 0, callsText: `calls = ${v.calls}`, cmpText: `${nums[j]} < ${nums[i]}: ${hit ? 'True' : 'False'}`, bestText: `best = ${best}` });
            emit(L('if nums[j] < nums[i]'), hit ? `Index ${j} holds ${nums[j]}, smaller than ${nums[i]}: ${nums[i]} can extend any subsequence ending at ${j}. How long is the longest one? Ask: a new call.` : `Index ${j} holds ${nums[j]}, not smaller than ${nums[i]}: ${nums[i]} cannot follow it. best stays ${best}.`);
            if (hit) {
                const sub = ending(j, depth + 1), old = best;
                best = Math.max(old, sub + 1);
                Object.assign(v, here, { j, hit: 1, callsText: `calls = ${v.calls}`, cmpText: `${nums[j]} < ${nums[i]}: True`, bestText: `best = max(${old}, ${sub} + 1) = ${best}` });
                emit(L('best = max(best, ending_at(nums, j) + 1)'), `Back at index ${i}: the longest ending at ${j} has ${sub}; with ${nums[i]} after it, ${sub + 1}. ${best > old ? `Longer than ${old}.` : `No longer than ${old}.`}`);
            }
        }
        Object.assign(v, here, { callsText: `calls = ${v.calls}`, bestText: `ending at ${i}: ${best}` });
        emit(L('return best'), `The longest ending at index ${i} has ${s(best, 'number')}. It is handed back to whoever asked, and forgotten.`);
        return best;
    };
    for (let i = 0; i < n; i++) {
        Object.assign(v, { i, j: -1, hit: -1, depth: 0, callText: 'call: —', cmpText: 'nums[j] < nums[i]: —', bestText: 'best: —' });
        emit(L('for i in range(n)'), `Ask for the longest increasing subsequence that ends at index ${i}.`);
        const got = ending(i, 1), old = v.longest;
        v.longest = Math.max(old, got);
        Object.assign(v, { i, j: -1, hit: -1, depth: 0, callText: 'call: —', cmpText: 'nums[j] < nums[i]: —', bestText: `ending at ${i}: ${got}`, longestText: `longest = max(${old}, ${got}) = ${v.longest}` });
        emit(L('longest = max(longest, ending_at(nums, i))'), v.longest > old ? `Ending at ${i}: ${got}. The longest so far.` : `Ending at ${i}: ${got}. Not longer than ${old}.`);
    }
    Object.assign(v, { i: -1, j: -1, hit: -1, depth: 0, callText: 'call: —', cmpText: 'nums[j] < nums[i]: —', bestText: 'best: —', longestText: `answer = ${v.longest}` });
    const most = v.asked.reduce((a, b) => Math.max(a, b), 0), at = v.asked.indexOf(most);
    emit(L('return longest'), `The answer is ${v.longest}. Why it is right: the longest increasing subsequence ending at i is nums[i] alone, or nums[i] after the longest one ending at some earlier, smaller nums[j]; the recursion tries every such j. Cost: ${v.calls} calls for ${s(n, 'number')}${n ? `; the longest ending at index ${at} alone was asked for ${s(most, 'time')} (the row "asked" counts them)` : ''}. Each index has ONE answer, yet it is worked out again every time it is needed. On a list that only rises the calls double with every added number (2ⁿ − 1 in all): O(2ⁿ) time. The space is O(n), for the calls in progress.`, 'Done');
    return trace;
}

// ── Leap 1: the same questions come back, so keep each answer in a table. O(n²) time, O(n) space ──

export const DP_SOURCE = `def lis_table(nums):
    n = len(nums)
    dp = [1] * n  # dp[i]: the longest increasing subsequence ending at i
    for i in range(n):
        best = 1  # nums[i] on its own
        for j in range(i):
            if nums[j] < nums[i]:  # nums[i] can extend a subsequence ending at j
                best = max(best, dp[j] + 1)
        dp[i] = best
    return max(dp, default=0)`;

/** Per frame: nums, dp, done (how many entries are final), i and j (−1), hit (−1/0/1), best (−1), checks, and texts. */
export function dpTrace(nums: number[]) {
    const L = lineIn(DP_SOURCE), n = nums.length, top = L('def lis_table('), rec = recursionTrace(nums).at(-1)!, asked = rec.asked as number[];
    const most = asked.reduce((a, b) => Math.max(a, b), 0), at = asked.indexOf(most);
    const v = { nums, dp: nums.map(() => 1), done: 0, i: -1, j: -1, hit: -1, best: -1, checks: 0,
        keyText: 'key point: —', iText: 'i: —', cmpText: 'nums[j] < nums[i]: —', bestText: 'best: —', checksText: 'checks = 0' };
    const { trace, emit } = recorder(v);
    emit(top, `The recursion made ${rec.calls} calls for ${s(n, 'number')}, and asked for the longest subsequence ending at index ${at} alone ${s(most, 'time')}. Before any new code, look at those repeats: each one did the same work again.`);
    emit(top, 'The question for this leap: Every call ending_at(nums, j) with the same j does the same work. Does its answer depend on which call asked?');
    v.keyText = 'key point: one answer per index';
    emit(top, 'Key point 1: no. The longest increasing subsequence ending at index j depends on j and the numbers up to j, nothing else. So there are only n different answers, one per index, however often each is asked.');
    v.keyText = 'key point: dp[j] = the longest ending at j';
    emit(top, 'Key point 2: work each one out once and keep it: dp[j] holds the length of the longest increasing subsequence ending at index j. The call ending_at(nums, j) becomes the lookup dp[j].');
    v.keyText = 'key point: fill from left to right';
    emit(top, 'Key point 3: the question about i only asks about EARLIER indices, so fill dp from left to right and every answer it needs is already there. The answer is the largest entry: the longest subsequence ends somewhere.');
    emit(L('dp = [1] * n'), 'dp[i] will hold the longest increasing subsequence ending at index i. Each starts at 1: a number on its own.');
    for (let i = 0; i < n; i++) {
        Object.assign(v, { i, j: -1, hit: -1, best: 1, iText: `i = ${i} (value ${nums[i]})`, cmpText: 'nums[j] < nums[i]: —', bestText: 'best = 1' });
        emit(L('best = 1'), i ? `Fill dp[${i}], for ${nums[i]}. Every entry before it is final.` : `dp[0]: nothing comes before ${nums[0]}, so the longest ending there is ${nums[0]} alone.`);
        for (let j = 0; j < i; j++) {
            const hit = nums[j]! < nums[i]!;
            v.checks++; Object.assign(v, { j, hit: hit ? 1 : 0, checksText: `checks = ${v.checks}`, cmpText: `${nums[j]} < ${nums[i]}: ${hit ? 'True' : 'False'}` });
            if (!hit) { emit(L('if nums[j] < nums[i]'), `${nums[j]} (index ${j}) is not smaller than ${nums[i]}: skip it.`); continue; }
            const old = v.best; v.best = Math.max(old, v.dp[j]! + 1); v.bestText = `best = max(${old}, ${v.dp[j]} + 1) = ${v.best}`;
            emit(L('best = max(best, dp[j] + 1)'), v.best > old ? `${nums[j]} < ${nums[i]}, and dp[${j}] = ${v.dp[j]}, a lookup and not a call: ${nums[i]} after it makes ${v.dp[j]! + 1}. Longer than ${old}.` : `${nums[j]} < ${nums[i]}, but dp[${j}] + 1 = ${v.dp[j]! + 1} is no longer than ${old}.`);
        }
        v.dp[i] = v.best; v.done = i + 1; v.j = -1; v.hit = -1;
        emit(L('dp[i] = best'), `dp[${i}] = ${v.best}: the longest increasing subsequence ending at ${nums[i]}. ${i ? `It took ${s(i, 'check')}.` : ''}`.trim());
    }
    const answer = n ? Math.max(...v.dp) : 0;
    Object.assign(v, { i: -1, best: -1, iText: 'i: —', bestText: `answer = ${answer}`, keyText: 'key point: O(n²) time, O(n) space' });
    emit(L('return max(dp, default=0)'), `The answer is the largest entry, ${answer}, the same as the recursion. Why it is right: dp[i] is worked out by the recursion's own rule, from entries that are already final. Cost: ${s(v.checks, 'check')}, 0 + 1 + … + ${Math.max(n - 1, 0)} = n(n − 1)/2, where the recursion made ${rec.calls} calls: O(n²) time, and O(n) space for the table.`, 'Done');
    return trace;
}

// ── Leap 2: for each length only the smallest end matters, so keep tails. O(n·L) time, O(L) space ──

export const SCAN_SOURCE = `def lis_tails(nums):
    tails = []  # tails[k]: the smallest end of an increasing subsequence of length k + 1
    for x in nums:
        k = 0  # where x goes: just after every tail smaller than x
        for t in range(len(tails)):
            if tails[t] < x:  # x can extend the subsequence of length t + 1
                k = t + 1
        if k == len(tails):
            tails.append(x)  # x makes a longer subsequence than any so far
        else:
            tails[k] = min(tails[k], x)  # keep the smaller end for length k + 1
    return len(tails)`;

/** Per frame: nums, tails, i (the index of x; −1), t and k (−1), hit (−1/0/1), act (−1; 0 append, 1 replace, 2 keep), compares, and texts. */
export function scanTrace(nums: number[]) {
    const L = lineIn(SCAN_SOURCE), n = nums.length, top = L('def lis_tails('), d = endingAt(nums), table = dpTrace(nums).at(-1)!.checks as number;
    const v = { nums, tails: [] as number[], i: -1, x: -1, t: -1, k: -1, hit: -1, act: -1, compares: 0,
        keyText: 'key point: —', xText: 'x: —', cmpText: 'tails[t] < x: —', actText: 'step: —', comparesText: 'compares = 0' };
    const { trace, emit } = recorder(v);
    // Two indices with the same dp value and different numbers: the pair the opening frames look at.
    // Two equal-length subsequences with different ends, and a later number that follows both: the longest such pair.
    const pair = (() => {
        let best: number[] | null = null;
        for (let b = 0; b < n; b++) for (let a = 0; a < b; a++) {
            const m = nums.findIndex((y, q) => q > b && y > nums[a]!);
            if (d[a] === d[b] && nums[a]! > nums[b]! && m >= 0 && (!best || d[a]! > d[best[0]!]!)) best = [a, b, m];
        }
        return best;
    })();
    emit(top, pair ? `The table kept one number per index, dp = [${d.join(', ')}], and every new number checked every earlier one: ${table} checks. Look at two entries with the same value: dp[${pair[0]}] = dp[${pair[1]}] = ${d[pair[0]!]}. Subsequences of length ${d[pair[0]!]} end at ${nums[pair[0]!]} and at ${nums[pair[1]!]}.`
        : `The table kept one number per index, dp = [${d.join(', ')}], and every new number checked every earlier one: ${table} checks. Look at how many different lengths there are, and at what each new number needs to know.`);
    emit(top, `The question for this leap: Two increasing subsequences of the same length end at different values. Does a later number ever need the one with the larger end?`);
    v.keyText = 'key point: the smaller end is never worse';
    emit(top, `Key point 1: no. Any number that can extend the one with the larger end is larger than it, so it can extend the one with the smaller end too.${pair ? ` Here ${nums[pair[2]!]} follows ${nums[pair[0]!]}, and it could just as well follow ${nums[pair[1]!]}. The other way round fails: another ${nums[pair[0]!]} arriving later could follow ${nums[pair[1]!]}, but not ${nums[pair[0]!]}.` : ''} For each length, only the smallest end matters.`);
    v.keyText = 'key point: tails[k] for length k + 1';
    emit(top, 'Key point 2: so keep one number per LENGTH, not per index: tails[k] = the smallest end of any increasing subsequence of length k + 1 seen so far. The longest length found is len(tails).');
    v.keyText = 'key point: place x after the tails below it';
    emit(top, 'Key point 3: for each new x, find the longest length whose tail is smaller than x: x extends it by one. If that length is new, append x; otherwise keep the smaller of x and the old end. Here the whole tails list is scanned to find it.');
    emit(L('tails = []'), 'No subsequence yet: tails is empty.');
    nums.forEach((x, i) => {
        Object.assign(v, { i, x, t: -1, k: 0, hit: -1, act: -1, xText: `x = ${x} (index ${i})`, cmpText: 'tails[t] < x: —', actText: 'k = 0' });
        emit(L('k = 0'), v.tails.length ? `Place ${x}. k = 0 for now: on its own, ${x} starts a subsequence of length 1. Scan the ${s(v.tails.length, 'tail')} for ones smaller than ${x}.` : `Place ${x}. tails is empty, so there is nothing to scan: k = 0.`);
        for (let t = 0; t < v.tails.length; t++) {
            const hit = v.tails[t]! < x; v.compares++;
            Object.assign(v, { t, hit: hit ? 1 : 0, comparesText: `compares = ${v.compares}`, cmpText: `tails[${t}] < x: ${v.tails[t]} < ${x}: ${hit ? 'True' : 'False'}` });
            if (hit) { v.k = t + 1; v.actText = `k = ${t + 1}`; emit(L('k = t + 1'), `A subsequence of length ${t + 1} ends at ${v.tails[t]}, below ${x}: ${x} after it makes length ${t + 2}. k = ${t + 1}.`); }
            else emit(L('if tails[t] < x'), `The smallest end of length ${t + 1} is ${v.tails[t]}, not below ${x}: ${x} cannot extend it. k stays ${v.k}.`);
        }
        const k = v.k; v.t = -1; v.hit = -1;
        if (k === v.tails.length) {
            v.tails.push(x); v.act = 0; v.actText = `append ${x}: length ${k + 1}`;
            emit(L('tails.append(x)'), `${x} makes a subsequence of length ${k + 1}, longer than any so far: tails = [${v.tails.join(', ')}].`);
        } else {
            const old = v.tails[k]!; v.tails[k] = Math.min(old, x); v.act = x < old ? 1 : 2;
            v.actText = `tails[${k}] = min(${old}, ${x}) = ${v.tails[k]}`;
            emit(L('tails[k] = min(tails[k], x)'), x < old ? `${x} ends a subsequence of length ${k + 1}, and ${x} < ${old}: the smaller end replaces it. tails = [${v.tails.join(', ')}].${k + 1 < v.tails.length && !isSubsequence(v.tails, nums.slice(0, i + 1)) ? ` This list is not one subsequence: ${x} comes after ${v.tails[k + 1]} in the numbers. It does not need to be; only its length is the answer.` : ''}`
                : `${x} ends a subsequence of length ${k + 1}, but its end ${old} is already no larger. tails stays [${v.tails.join(', ')}].`);
        }
    });
    Object.assign(v, { i: -1, x: -1, k: -1, act: -1, xText: 'x: —', actText: `answer = len(tails) = ${v.tails.length}`, keyText: 'key point: O(n·L) time, O(L) space' });
    emit(L('return len(tails)'), `The answer is len(tails) = ${v.tails.length}, as before. Why it is right: after each number, tails[k] is the smallest end of any increasing subsequence of length k + 1 so far, and x only ever changes the one length it reaches (every shorter length already ends below x). Cost: ${s(v.compares, 'compare')}, one per tail per number, where the table made ${table} checks. That is O(n·L) time for an answer of length L: still O(n²) when the list only rises. Space O(L).`, 'Done');
    return trace;
}

// ── Leap 3: tails is always sorted, so find the place by binary search. O(n log n) time, O(n) space ──

export const BINARY_SOURCE = `def lis_binary_search(nums):
    tails = []  # tails[k]: the smallest end of an increasing subsequence of length k + 1
    for x in nums:
        lo, hi = 0, len(tails)  # the place for x is in lo..hi
        while lo < hi:  # tails is sorted: halve the range
            mid = (lo + hi) // 2
            if tails[mid] < x:
                lo = mid + 1  # x goes after mid
            else:
                hi = mid  # x goes at mid or before
        k = lo  # the first tail >= x, as bisect_left(tails, x) finds it
        if k == len(tails):
            tails.append(x)  # x makes a longer subsequence than any so far
        else:
            tails[k] = x  # x is a smaller end for length k + 1
    return len(tails)`;

/** Per frame: nums, tails, i (−1), lo, hi, mid (−1), act (−1; 0 append, 1 replace), probes, and texts. */
export function binaryTrace(nums: number[]) {
    const L = lineIn(BINARY_SOURCE), n = nums.length, top = L('def lis_binary_search('), scan = scanTrace(nums), compares = scan.at(-1)!.compares as number;
    const seen = tailsAfter(nums);
    const v = { nums, tails: [] as number[], i: -1, lo: -1, hi: -1, mid: -1, act: -1, probes: 0,
        keyText: 'key point: —', xText: 'x: —', rangeText: 'lo..hi: —', cmpText: 'tails[mid] < x: —', actText: 'step: —', probesText: 'probes = 0' };
    const { trace, emit } = recorder(v);
    const mixed = firstMixed(nums);
    emit(top, `The scan made ${s(compares, 'compare')}. Look at tails after each number: ${seen.map(ts => `[${ts.join(', ')}]`).join(', ')}. Every one is in increasing order.`);
    emit(top, 'The question for this leap: Every tails list the scan built was in increasing order. Is that always so, and what would it buy?');
    v.keyText = 'key point: tails is always sorted';
    emit(top, 'Key point 1: always. Take the subsequence of length k + 2 that ends at tails[k + 1]. Drop its last number: what is left has length k + 1 and ends below tails[k + 1]. tails[k] is the smallest such end, so tails[k] < tails[k + 1].');
    v.keyText = 'key point: binary search for the first tail ≥ x';
    emit(top, 'Key point 2: in a sorted list the tails smaller than x come first. The place for x is the first tail that is ≥ x, and binary search finds it in O(log L) steps: halve lo..hi until it is one place. (Python\'s bisect_left(tails, x) does exactly this.) The min is no longer needed: the tail there is ≥ x already.');
    v.keyText = 'key point: tails is not itself a subsequence';
    emit(top, `Key point 3: tails is NOT the longest increasing subsequence, only a record of the best end for each length.${mixed >= 0 ? ` After ${nums[mixed]} it is [${seen[mixed]!.join(', ')}], which is not a subsequence of the list.` : ''} Its length is the answer.`);
    emit(L('tails = []'), 'No subsequence yet: tails is empty.');
    nums.forEach((x, i) => {
        Object.assign(v, { i, lo: 0, hi: v.tails.length, mid: -1, act: -1, xText: `x = ${x} (index ${i})`, rangeText: `lo..hi = 0..${v.tails.length}`, cmpText: 'tails[mid] < x: —', actText: 'step: —' });
        emit(L('lo, hi = 0, len(tails)'), v.tails.length ? `Place ${x}. It belongs somewhere from 0 (a new start) to ${v.tails.length} (a new length): lo = 0, hi = ${v.tails.length}.` : `Place ${x}. tails is empty: lo = hi = 0, nothing to search.`);
        while (v.lo < v.hi) {
            const mid = (v.lo + v.hi) >> 1, below = v.tails[mid]! < x; v.mid = mid; v.probes++;
            v.probesText = `probes = ${v.probes}`; v.cmpText = `tails[${mid}] < x: ${v.tails[mid]} < ${x}: ${below ? 'True' : 'False'}`;
            if (below) { v.lo = mid + 1; v.rangeText = `lo..hi = ${v.lo}..${v.hi}`; emit(L('lo = mid + 1'), `Probe the middle, tails[${mid}] = ${v.tails[mid]}: below ${x}, and so is every tail before it. ${x} goes after it: lo = ${v.lo}.`); }
            else { v.hi = mid; v.rangeText = `lo..hi = ${v.lo}..${v.hi}`; emit(L('hi = mid'), `Probe the middle, tails[${mid}] = ${v.tails[mid]}: not below ${x}, and neither is any tail after it. ${x} goes here or before: hi = ${v.hi}.`); }
        }
        const k = v.lo; v.mid = -1;
        if (k === v.tails.length) {
            v.tails.push(x); v.act = 0; v.actText = `append ${x}: length ${k + 1}`;
            emit(L('tails.append(x)'), `k = ${k}: every tail is below ${x}, so ${x} makes a subsequence of length ${k + 1}. tails = [${v.tails.join(', ')}].`);
        } else {
            const old = v.tails[k]!; v.tails[k] = x; v.act = 1; v.actText = `tails[${k}] = ${x} (was ${old})`;
            emit(L('tails[k] = x'), `k = ${k}: the first tail ≥ ${x} is ${old}. ${x === old ? `${x} is the same end: nothing changes, since an equal number cannot extend it.` : `${x} ends a subsequence of length ${k + 1} with a smaller end: it replaces ${old}.`} tails = [${v.tails.join(', ')}].`);
        }
    });
    Object.assign(v, { i: -1, lo: -1, hi: -1, act: -1, xText: 'x: —', rangeText: 'lo..hi: —', cmpText: 'tails[mid] < x: —', actText: `answer = len(tails) = ${v.tails.length}`, keyText: 'key point: O(n log n) time, O(n) space' });
    emit(L('return len(tails)'), `The answer is len(tails) = ${v.tails.length}, as before. Why it is right: it places each number exactly where the scan did, because tails is sorted and the place is the first tail ≥ x. Cost: ${s(v.probes, 'probe')} for ${s(n, 'number')}, where the scan made ${compares} compares: about log₂(L + 1) per number, O(n log n) time. Space O(n) at worst, for tails.`, 'Done');
    return trace;
}

// ── Compare and reflect ──

/** The base solution's calls, the table's checks, the scan's compares and the final version's probes. */
export const lisCost = (nums: number[]) => ({ calls: recursionTrace(nums).at(-1)!.calls as number, checks: dpTrace(nums).at(-1)!.checks as number,
    compares: scanTrace(nums).at(-1)!.compares as number, probes: binaryTrace(nums).at(-1)!.probes as number });

/** The answer each version's trace ends with. */
export const answers = (nums: number[]) => [Number(String(recursionTrace(nums).at(-1)!.longestText).slice('answer = '.length)),
    Number(String(dpTrace(nums).at(-1)!.bestText).slice('answer = '.length)), (scanTrace(nums).at(-1)!.tails as number[]).length, (binaryTrace(nums).at(-1)!.tails as number[]).length];

/** The longest strictly increasing subsequence by trying every subset: the independent reference. */
export function lisBrute(nums: number[]): number {
    let best = 0;
    for (let mask = 0; mask < 1 << nums.length; mask++) {
        const picked = nums.filter((_, i) => mask & (1 << i));
        if (picked.every((x, q) => q === 0 || picked[q - 1]! < x)) best = Math.max(best, picked.length);
    }
    return best;
}

/** Every list of 0..maxLen numbers from 0..maxValue (repeats included): whether all four versions agree with the reference. */
export function lisAgreement(maxLen: number, maxValue: number) {
    let arrays = 0, agree = 0;
    const walk = (nums: number[]) => {
        arrays++;
        const want = lisBrute(nums);
        if (answers(nums).every(x => x === want)) agree++;
        if (nums.length < maxLen) for (let x = 0; x <= maxValue; x++) walk([...nums, x]);
    };
    walk([]);
    return { arrays, agree };
}

/** Per frame: nums, dp and tails (final), and label texts. One frame per point to compare or reflect on. */
export function lisReflectTrace(nums: number[], tested: { arrays: number; agree: number }) {
    const c = lisCost(nums), answer = lisBrute(nums), seen = tailsAfter(nums), mixed = firstMixed(nums);
    const v = { nums, dp: endingAt(nums), tails: seen.at(-1) ?? [], recText: `recursion: ${c.calls} calls, O(2ⁿ) time, O(n) space`, tableText: `table: ${c.checks} checks, O(n²) time, O(n) space`,
        scanText: `tails, scanned: ${c.compares} compares, O(n·L) time, O(L) space`, bsText: `tails, binary search: ${c.probes} probes, O(n log n) time, O(n) space`, askText: 'reflect: —' };
    const { trace, emit } = recorder(v);
    emit(1, `Both ends of the journey on the same numbers: the recursion and the binary search both answer ${answer}. The recursion made ${c.calls} calls; the table ${c.checks} checks; the scan of tails ${c.compares} compares; the binary search ${c.probes} probes.`);
    emit(1, `Not only on these numbers: all four versions were run on every list of up to 6 numbers from 0 to 3, repeats included (${tested.arrays} lists), when this lesson was built, and agreed with a check of every subsequence on ${tested.agree === tested.arrays ? 'every one' : `${tested.agree} of them`}.`);
    const asks = ['Why could the recursion\'s answers be kept in a table? What does "the longest ending at j" depend on?',
        'Why does only the smallest end of each length matter? Name two subsequences in this list that show it.',
        'Why is tails always in increasing order? Say it without looking at the key points.',
        mixed >= 0 ? `After ${nums[mixed]}, tails was [${seen[mixed]!.join(', ')}], which is not a subsequence of the numbers. Why is its length still the answer?` : 'tails is a record of the best end for each length. Why is its length the answer even when the list itself is not a subsequence?',
        'Which of these ideas could you use on another problem? Name one problem and the idea.'];
    asks.forEach((ask, k) => { v.askText = `reflect ${k + 1} of ${asks.length}`; emit(1, `Reflect ${k + 1} of ${asks.length}: ${ask} Answer in the chat, in your own words.`, k === asks.length - 1 ? 'Done' : 'Running'); });
    return trace;
}
