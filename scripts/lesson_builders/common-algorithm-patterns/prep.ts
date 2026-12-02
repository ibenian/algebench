// Prep steps: the first step of an algorithm's scene, before its run. Each drills, on the scene's own input and with
// no problem to solve, the ranges and indices the main code depends on, then runs the usual off-by-one so the
// learner sees what it does. Sources are display-only Python; the traces are recorded here as in algorithms.ts.
import { recorder } from './algorithms.js';

const lineIn = (source: string) => (text: string, after?: string): number => {
    const lines = source.split('\n'), start = after ? lines.findIndex(l => l.includes(after)) : 0;
    const i = lines.findIndex((l, k) => k >= start && l.includes(text));
    if (i < 0) throw new Error(`no line holds ${JSON.stringify(text)}`);
    return i + 1;
};

export const PREP_WINDOW_SOURCE = `def window_edges(nums, k):
    n = len(nums)
    first = nums[:k]  # indices 0 .. k - 1: the end of a slice is left out
    windows = n - k + 1  # how many windows of size k fit in n items
    for right in range(k, n):  # the index that enters: k .. n - 1
        left = right - k + 1  # the window is left .. right, both included
        leaves = right - k  # one before left: the index that just left
    return windows`;

export const PREP_OFF_BY_ONE_SOURCE = `def off_by_one(nums, k):
    window = sum(nums[:k])
    for right in range(k, len(nums)):
        window += nums[right] - nums[right - k + 1]  # wrong: still inside
    return window


def off_by_one_fixed(nums, k):
    window = sum(nums[:k])
    for right in range(k, len(nums)):
        window += nums[right] - nums[right - k]  # fixed: the one that left
    return window`;

/**
 * The edges of a fixed window. Per frame: left, right (the window, both included) and leaves (the index that left),
 * each holding its value until its line runs again, as the variables do (−1 before the first one); and the label texts.
 */
export function prepWindowTrace(nums: number[], k: number) {
    const L = lineIn(PREP_WINDOW_SOURCE), n = nums.length;
    const v = { left: -1, right: -1, leaves: -1,
        windowsText: 'windows: —', rightText: 'right: —', leftText: 'left: —', leavesText: 'leaves: —', lengthText: 'length: —' };
    const { trace, emit } = recorder(v);
    emit(L('n = len(nums)'), `n = ${n} items, at indices 0 to ${n - 1}. The last index is n − 1; nums[${n}] does not exist.`);
    v.left = 0; v.right = k - 1; v.lengthText = `length = right - left + 1 = ${k}`;
    emit(L('first = nums[:k]'), `nums[:${k}] is indices 0 to ${k - 1}: a slice leaves its end out, so it holds exactly k = ${k} items. The first window ends at index k − 1 = ${k - 1}, not at k.`);
    v.windowsText = `windows = n - k + 1 = ${n - k + 1}`;
    emit(L('windows = n - k + 1'), `A window of ${k} can start at index 0, 1, … up to ${n - k}: that is n − k + 1 = ${n - k + 1} windows, not n − k. Count the starts, not the gaps between them.`);
    for (let right = k; right < n; right++) {
        v.right = right; v.rightText = `right = ${right}`;   // left and leaves keep their old values until their lines run
        emit(L('for right in range(k, n)'), right === k
            ? `range(k, n) starts at k = ${k}: the first index NOT in the first window. It is the one that enters next.`
            : right === n - 1 ? `right = ${right} = n − 1, the last index. range(k, n) stops before n, so the loop never reads past the end.`
            : `right = ${right} enters.`);
        v.left = right - k + 1; v.leftText = `left = right - k + 1 = ${v.left}`;
        emit(L('left = right - k + 1'), right === k
            ? `The window ends at right = ${right} and holds k = ${k} items, so it starts at right − k + 1 = ${v.left}. The + 1 is there because both ends are included: ${v.left}, ${v.left + 1}, ${right} is ${k} indices.`
            : `The window is nums[${v.left}..${right}]: right − left + 1 = ${k} items.`);
        v.leaves = right - k; v.leavesText = `leaves = right - k = ${v.leaves}`;
        emit(L('leaves = right - k'), right === k
            ? `The index that just left is one before left: right − k = ${v.leaves}. So "right − k" is OUTSIDE the window and "right − k + 1" is its first item. The main code depends on exactly this.`
            : `nums[${v.leaves}] has left; it is one before left = ${v.left}.`);
    }
    emit(L('return windows'), `${n - k + 1} windows: the first from nums[:k], then one for each of the ${n - k} values of right. The next step runs this loop with one index wrong.`, 'Done');
    return trace;
}

/**
 * The off-by-one: a running window sum that subtracts the window's first item (right − k + 1) instead of the one
 * that left (right − k). Per frame: left, right (the window); leaves (the index that should leave; −1 none yet);
 * wrong (the index subtracted; −1); window (the mistaken sum) and truth (what the cells in the window add up to);
 * bad (1 when they differ); and the label texts.
 */
/** Both runs, one after the other, in one table: the mistake, then the fix. */
export function prepOffByOneTrace(nums: number[], k: number) {
    return [...offByOneWrong(nums, k), ...offByOneFixed(nums, k)];
}

function offByOneWrong(nums: number[], k: number) {
    const L = lineIn(PREP_OFF_BY_ONE_SOURCE), n = nums.length;
    const sum = (a: number, b: number) => nums.slice(a, b + 1).reduce((s, x) => s + x, 0);
    const v = { left: 0, right: k - 1, leaves: -1, wrong: -1, window: sum(0, k - 1), truth: sum(0, k - 1),
        rightText: 'right: —', leftText: 'left = 0', windowText: '', truthText: '', verdict: 'they agree', bad: 0 };
    const { trace, emit } = recorder(v);
    v.windowText = `window = ${v.window}`; v.truthText = `cells in the window: ${v.truth}`;
    emit(L('window = sum(nums[:k])'), `The main code's loop, with one index changed. It keeps a running sum of the window. The first window, nums[0..${k - 1}], sums to ${v.window}: correct so far.`);
    let slides = 0, wrongSlides = 0;
    for (let right = k; right < n; right++) {
        v.right = right; v.left = right - k + 1; v.rightText = `right = ${right}`; v.leftText = `left = ${v.left}`; v.wrong = -1; v.leaves = right - k;
        // The window has moved but its sum has not been updated yet: nothing to compare on this line.
        v.truth = sum(v.left, right); v.truthText = `cells in the window: ${v.truth}`; v.bad = 0; v.verdict = 'window not updated yet';
        emit(L('for right in range(k, len(nums))'), `right = ${right}: nums[${right}] = ${nums[right]} enters and nums[${right - k}] = ${nums[right - k]} should leave.`);
        const old = v.window; v.wrong = right - k + 1;   // both stay marked: the one that should leave, and the one subtracted
        v.window += nums[right]! - nums[v.wrong]!; v.windowText = `window = ${old} + ${nums[right]} - ${nums[v.wrong]} = ${v.window}`;
        v.bad = v.window === v.truth ? 0 : 1; v.verdict = v.bad ? `off by ${Math.abs(v.window - v.truth)}` : 'they agree (by luck)';
        slides++; wrongSlides += v.bad;
        emit(L('window += nums[right] - nums[right - k + 1]'), `It subtracts nums[right − k + 1] = nums[${v.wrong}] = ${nums[v.wrong]}, the window's own first item, instead of nums[${right - k}] = ${nums[right - k]}, the one that left. `
            + (v.bad ? `window says ${v.window}; the cells add up to ${v.truth}.` : `Here the two values happen to be equal, so window is ${v.window} and looks right: an off-by-one can hide on some inputs.`));
    }
    v.wrong = -1;
    emit(L('return window'), (v.window === v.truth
        ? `It returns ${v.window}, and the last window does sum to ${v.truth}: right by luck, after being wrong on ${wrongSlides} of the ${slides} slides. A test that only checked this result would pass.`
        : `It returns ${v.window}; the last window really sums to ${v.truth}. It was wrong on ${wrongSlides} of the ${slides} slides.`)
        + ' Nothing crashed and no index was out of range: an off-by-one inside the array gives wrong values silently. Next, the same loop with the index fixed.');
    return trace;
}

/**
 * The off-by-one fixed: the same running sum, subtracting the item that left (right − k). The columns are those of
 * the mistaken run (`wrong` stays −1); `bad` stays 0, since the sum and the cells agree on every slide.
 */
function offByOneFixed(nums: number[], k: number) {
    const at = lineIn(PREP_OFF_BY_ONE_SOURCE), L = (text: string) => at(text, 'def off_by_one_fixed('), n = nums.length;
    const sum = (a: number, b: number) => nums.slice(a, b + 1).reduce((s, x) => s + x, 0);
    const v = { left: 0, right: k - 1, leaves: -1, wrong: -1, window: sum(0, k - 1), truth: sum(0, k - 1),
        rightText: 'right: —', leftText: 'left = 0', windowText: '', truthText: '', verdict: 'they agree', bad: 0 };
    const { trace, emit } = recorder(v);
    v.windowText = `window = ${v.window}`; v.truthText = `cells in the window: ${v.truth}`;
    emit(L('window = sum(nums[:k])'), `off_by_one_fixed: the same loop with the index put right. The first window, nums[0..${k - 1}], sums to ${v.window}, as before.`);
    for (let right = k; right < n; right++) {
        v.right = right; v.left = right - k + 1; v.rightText = `right = ${right}`; v.leftText = `left = ${v.left}`; v.leaves = right - k;
        v.truth = sum(v.left, right); v.truthText = `cells in the window: ${v.truth}`; v.verdict = 'window not updated yet';
        emit(L('for right in range(k, len(nums))'), `right = ${right}: nums[${right}] = ${nums[right]} enters and nums[${right - k}] = ${nums[right - k]} leaves.`);
        const old = v.window;
        v.window += nums[right]! - nums[v.leaves]!; v.windowText = `window = ${old} + ${nums[right]} - ${nums[v.leaves]} = ${v.window}`; v.verdict = 'they agree';
        emit(L('window += nums[right] - nums[right - k]'), right === k
            ? `It subtracts nums[right − k] = nums[${v.leaves}] = ${nums[v.leaves]}: one before left = ${v.left}, the item that is no longer in the window. window is ${v.window} and the cells add up to ${v.truth}.`
            : `Subtract nums[${v.leaves}] = ${nums[v.leaves]}, add nums[${right}] = ${nums[right]}: window is ${v.window}, and the cells add up to ${v.truth}.`);
    }
    emit(L('return window'), `It returns ${v.window}, and window matched the cells on all ${n - k} slides. The only change from off_by_one is right − k for right − k + 1. This update is the heart of the main code, which also keeps the best sum seen.`, 'Done');
    return trace;
}

// ── Running totals (prefix sum) ──

export const PREP_PREFIX_SOURCE = `def prefix_indices(nums):
    n = len(nums)
    prefix = [0] * (n + 1)  # one more entry than nums
    for m in range(1, n + 1):  # m: how many numbers are summed
        last = m - 1  # the last index that prefix[m] covers
        prefix[m] = prefix[m - 1] + nums[last]
    return prefix`;

export const PREP_RANGE_SUM_SOURCE = `def range_sum_wrong(prefix, i, j):
    return prefix[j] - prefix[i]  # wrong: stops before nums[j]


def range_sum_fixed(prefix, i, j):
    return prefix[j + 1] - prefix[i]  # fixed: through nums[j]`;

/** What prefix[m] covers. Per frame: m (the entry being filled; −1 none), last (the last index of nums it covers), prefix. */
export function prepPrefixTrace(nums: number[]) {
    const L = lineIn(PREP_PREFIX_SOURCE), n = nums.length;
    const v = { m: -1, last: -1, prefix: [] as number[], mText: 'm: —', lastText: 'last: —', coversText: 'prefix[m] covers: —', sizeText: 'len(prefix): —' };
    const { trace, emit } = recorder(v);
    emit(L('n = len(nums)'), `n = ${n} numbers, at indices 0 to ${n - 1}.`);
    v.prefix = Array<number>(n + 1).fill(0); v.sizeText = `len(prefix) = n + 1 = ${n + 1}`;
    emit(L('prefix = [0] * (n + 1)'), `prefix has n + 1 = ${n + 1} entries, at indices 0 to ${n}: one more than nums. prefix[0] stays 0, the sum of no numbers.`);
    for (let m = 1; m <= n; m++) {
        v.m = m; v.mText = `m = ${m}`;
        emit(L('for m in range(1, n + 1)'), m === 1 ? `range(1, n + 1) is 1 to ${n}. m counts how many numbers are summed, so it starts at 1 and reaches n itself.`
            : m === n ? `m = ${n} = n: prefix[n] sums all ${n} numbers. range(1, n + 1) includes n; range(1, n) would leave the last entry at 0.`
            : `m = ${m}: the first ${m} numbers.`);
        v.last = m - 1; v.lastText = `last = m - 1 = ${m - 1}`; v.coversText = `prefix[${m}] covers nums[0..${m - 1}]`;
        emit(L('last = m - 1'), m === 1 ? 'The first m = 1 numbers are index 0 alone: the last index covered is m − 1 = 0. prefix[m] never includes nums[m].'
            : `The first ${m} numbers end at index ${m - 1}.`);
        v.prefix = v.prefix.slice(); v.prefix[m] = v.prefix[m - 1]! + nums[m - 1]!;
        emit(L('prefix[m] = prefix[m - 1] + nums[last]'), `prefix[${m}] = prefix[${m - 1}] + nums[${m - 1}] = ${v.prefix[m - 1]} + ${nums[m - 1]} = ${v.prefix[m]}: the sum of nums[0..${m - 1}].`);
    }
    emit(L('return prefix'), 'prefix[m] is the sum of the first m numbers, nums[0..m − 1]. So the sum THROUGH index j is prefix[j + 1], and the sum BEFORE index i is prefix[i]. The next step gets one of them wrong.', 'Done');
    return trace;
}

/**
 * The range sum with one index off, then fixed, on the scene's queries. Per frame: i, j (the range; −1 none), hi (the
 * prefix entry used for the range's end; −1), fixed (0 the mistake, 1 the fix), got, truth, bad, prefix, and label texts.
 */
export function prepRangeSumTrace(nums: number[], queries: [number, number][]) {
    const at = lineIn(PREP_RANGE_SUM_SOURCE), n = nums.length;
    const prefix = [0]; for (const x of nums) prefix.push(prefix[prefix.length - 1]! + x);
    const sum = (a: number, b: number) => nums.slice(a, b + 1).reduce((s, x) => s + x, 0);
    const v = { i: -1, j: -1, hi: -1, fixed: 0, got: 0, truth: 0, bad: 0, prefix,
        callText: 'range: —', gotText: 'returns: —', truthText: 'the cells add up to: —', verdict: '—' };
    const { trace, emit } = recorder(v);
    for (const fixed of [0, 1]) {
        const name = fixed ? 'range_sum_fixed' : 'range_sum_wrong', L = (text: string) => at(text, `def ${name}(`);
        v.fixed = fixed;
        queries.forEach(([i, j], q) => {
            v.i = i; v.j = j; v.hi = -1; v.truth = sum(i, j); v.bad = 0;
            v.callText = `${name}(prefix, ${i}, ${j})`; v.gotText = 'returns: —'; v.truthText = `nums[${i}..${j}] adds up to ${v.truth}`; v.verdict = '—';
            emit(L(`def ${name}(`), q === 0 && !fixed ? `Asked for the sum of nums[${i}..${j}], both ends included: ${nums.slice(i, j + 1).join(' + ')} = ${v.truth}.`
                : q === 0 ? `The same two queries, with the index put right. nums[${i}..${j}] adds up to ${v.truth}.`
                : `Next query: nums[${i}..${j}] adds up to ${v.truth}.`);
            v.hi = fixed ? j + 1 : j; v.got = prefix[v.hi]! - prefix[i]!; v.bad = v.got === v.truth ? 0 : 1;
            v.gotText = `prefix[${v.hi}] - prefix[${i}] = ${prefix[v.hi]} - ${prefix[i]} = ${v.got}`; v.verdict = v.bad ? `off by ${Math.abs(v.got - v.truth)}: nums[${j}] is missing` : 'they agree';
            const last = fixed === 1 && q === queries.length - 1;
            emit(L('return prefix['), fixed
                ? `prefix[j + 1] = prefix[${j + 1}] is the sum through index ${j}; prefix[${i}] is the sum before index ${i}. Their difference is ${v.got}: exactly nums[${i}..${j}].`
                    + (last ? ' The only change is j + 1 for j. This subtraction is the main code\'s range_sum.' : '')
                : `prefix[j] = prefix[${j}] is the sum of nums[0..${j - 1}]: it stops BEFORE index ${j}. So this returns ${v.got}, the sum of nums[${i}..${j - 1}], and nums[${j}] = ${nums[j]} is lost. No error, and index ${j} is a valid entry of prefix.`
                    + (q === queries.length - 1 ? ' Next, the same queries with the index fixed.' : ''), last ? 'Done' : 'Running');
        });
    }
    if (n < 1) throw new Error('empty input');
    return trace;
}

// ── Halve the search (binary search) ──

export const PREP_SEARCH_SOURCE = `def binary_search(nums, target):
    lo, hi = 0, len(nums) - 1  # both ends included
    while lo <= hi:  # the range lo .. hi still holds an index
        mid = (lo + hi) // 2  # the middle, rounded down
        if nums[mid] == target:
            return mid
        if nums[mid] < target:
            lo = mid + 1  # mid is ruled out too
        else:
            hi = mid - 1  # mid is ruled out too
    return -1`;

const searchBody = (cond: string) => `    lo, hi = 0, len(nums) - 1
    while ${cond}
        mid = (lo + hi) // 2
        if nums[mid] == target:
            return mid
        if nums[mid] < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1`;
export const PITFALL_SEARCH_SOURCE = `def search_stops_early(nums, target):
${searchBody('lo < hi:  # wrong: stops with one index left')}`;

/** One binary search on a plain sorted array. `strict` loops on lo < hi (the mistake). Columns as prepSearchTrace. */
function searchRun(source: string, fn: string, nums: number[], target: number, strict: boolean, intro: string, outro: (found: number) => string, last: boolean) {
    const at = lineIn(source), L = (text: string) => at(text, `def ${fn}(`), n = nums.length;
    const v = { nums, target, lo: 0, hi: n - 1, mid: -1, found: -1, bad: 0, fixed: strict ? 0 : 1,
        loText: 'lo = 0', hiText: `hi = ${n - 1}`, midText: 'mid: —', sizeText: `in range: ${n} items`, cmpText: 'nums[mid]: —', resultText: 'returns: —' };
    const { trace, emit } = recorder(v);
    const size = () => { v.sizeText = v.hi >= v.lo ? `in range: hi - lo + 1 = ${v.hi - v.lo + 1}` : 'in range: 0 (lo passed hi)'; };
    size();
    emit(L('lo, hi = 0, len(nums) - 1'), intro);
    let lo = 0, hi = n - 1, result = -1;
    for (;;) {
        const go = strict ? lo < hi : lo <= hi, items = hi - lo + 1;
        emit(L('while lo <'), go ? `lo = ${lo}, hi = ${hi}: ${items} item${items === 1 ? '' : 's'} left, so look again.`
            : items === 1 ? `lo = hi = ${lo}: one index is left, nums[${lo}] = ${nums[lo]}, and lo < hi is False, so the loop stops without looking at it.`
            : `lo = ${lo} has passed hi = ${hi}: the range is empty, nothing is left to look at.`);
        if (!go) break;
        const mid = (lo + hi) >> 1;
        v.mid = mid; v.midText = `mid = (${lo} + ${hi}) // 2 = ${mid}`; v.cmpText = `nums[mid] = ${nums[mid]}`;
        emit(L('mid = (lo + hi) // 2'), `mid = (${lo} + ${hi}) // 2 = ${mid}, rounded down${items % 2 === 0 ? ': with an even count it is the left of the two middle items' : ''}. It is always inside lo..hi.`);
        const x = nums[mid]!;
        v.cmpText = `nums[mid] = ${x} ${x === target ? '==' : x < target ? '<' : '>'} ${target}`;
        emit(L('if nums[mid] == target'), x === target ? `nums[${mid}] = ${x} is the target.` : `nums[${mid}] = ${x} is not ${target}.`);
        if (x === target) { result = mid; v.found = mid; v.resultText = `returns ${mid}`; emit(L('return mid'), outro(mid), last ? 'Done' : 'Running'); return trace; }
        emit(L('if nums[mid] < target'), x < target ? `${x} < ${target}: the target is to the right of mid.` : `${x} > ${target}: the target is to the left of mid.`);
        if (x < target) { lo = mid + 1; v.lo = lo; v.loText = `lo = mid + 1 = ${lo}`; size();
            emit(L('lo = mid + 1'), `nums[${mid}] is too small, and so is everything left of it. mid itself is ruled out, so lo = mid + 1 = ${lo}, not mid.`); }
        else { hi = mid - 1; v.hi = hi; v.hiText = `hi = mid - 1 = ${hi}`; size();
            emit(L('hi = mid - 1'), `nums[${mid}] is too big, and so is everything right of it. mid itself is ruled out, so hi = mid - 1 = ${hi}, not mid.`); }
    }
    v.bad = nums.includes(target) ? 1 : 0; v.resultText = 'returns -1';
    emit(L('return -1'), outro(result), last ? 'Done' : 'Running');
    return trace;
}

/**
 * Regular binary search on a plain sorted array. Per frame: nums, target, lo, hi (the range, both included), mid (−1 none
 * yet), found (the index returned; −1), bad (1 when it returns −1 though the target is there), fixed, label texts.
 */
export function prepSearchTrace(nums: number[], target: number) {
    return searchRun(PREP_SEARCH_SOURCE, 'binary_search', nums, target, false,
        `A plain sorted array, no rotation. lo = 0 and hi = n − 1 = ${nums.length - 1} are both indices the target may be at, so the range lo..hi holds hi − lo + 1 = ${nums.length} items.`,
        found => `Found at index ${found}. Three things to keep: hi starts at n − 1, the loop runs while lo <= hi, and each move steps PAST mid (mid + 1, mid − 1). The search on a rotated array keeps all three and only changes how it decides which way to go.`, true);
}

/** The search that stops one index early (lo < hi), on a target that is the last index left. */
export function pitfallSearchTrace(nums: number[], target: number) {
    return searchRun(PITFALL_SEARCH_SOURCE, 'search_stops_early', nums, target, true,
        `A plain binary search with one comparison changed: while lo < hi. The array is sorted and the target ${target} is in it.`,
        () => `It returns −1, though ${target} is at index ${nums.indexOf(target)}: the one index left was never looked at. No error, and on many targets this loop still finds the answer. With lo == hi the range still holds one index, so the loop has to be while lo <= hi, as in the code you just ran.`, true);
}

// ── Reuse answers (1D dynamic programming) ──

export const PREP_DP_SOURCE = `def dp_indices(houses):
    n = len(houses)
    size = n + 1  # dp[0]: no houses; dp[n]: all of them
    for i in range(2, n + 1):  # dp[0] and dp[1] are set by hand
        house = i - 1  # the i-th house, as an index into houses
        skip_from = i - 1  # the answer for one house fewer
        take_from = i - 2  # the answer for two houses fewer
    return size`;

const robBody = (index: string) => `    dp = [0] * (len(houses) + 1)
    dp[1] = houses[0]
    for i in range(2, len(houses) + 1):
        take = dp[i - 2] + houses[${index}
        dp[i] = max(dp[i - 1], take)
    return dp[-1]`;
export const PREP_DP_OFF_SOURCE = `def rob_wrong(houses):
${robBody('i]  # wrong: the house after the i-th')}


def rob_fixed(houses):
${robBody('i - 1]  # fixed: the i-th house')}`;

/** The indices of a dp array one longer than its input. Per frame: i, house, skipFrom, takeFrom (−1 none), dp (zeros). */
export function prepDpTrace(houses: number[]) {
    const L = lineIn(PREP_DP_SOURCE), n = houses.length;
    const v = { i: -1, house: -1, skipFrom: -1, takeFrom: -1, dp: Array<number>(n + 1).fill(0), shown: 0,
        sizeText: 'size: —', iText: 'i: —', houseText: 'house: —', skipText: 'skip_from: —', takeText: 'take_from: —' };
    const { trace, emit } = recorder(v);
    emit(L('n = len(houses)'), `n = ${n} houses, at indices 0 to ${n - 1}.`);
    v.shown = 1; v.sizeText = `size = n + 1 = ${n + 1}`;
    emit(L('size = n + 1'), `dp gets n + 1 = ${n + 1} entries, at indices 0 to ${n}. dp[i] is the answer for the FIRST i houses: dp[0] is for no houses and dp[${n}] for all ${n}. Its values do not matter in this step, only its indices.`);
    for (let i = 2; i <= n; i++) {
        v.i = i; v.iText = `i = ${i}`;
        emit(L('for i in range(2, n + 1)'), i === 2 ? `range(2, n + 1) is 2 to ${n}. i counts houses, not an index of houses; dp[0] and dp[1] are filled before the loop.`
            : i === n ? `i = ${n} = n: the last entry, dp[n]. range(2, n + 1) includes n.` : `i = ${i}: the first ${i} houses.`);
        v.house = i - 1; v.houseText = `house = i - 1 = ${i - 1}`;
        emit(L('house = i - 1'), i === 2 ? 'The 2nd house is houses[1]: counting from 1, indexing from 0. So the house that dp[i] decides about is houses[i − 1], never houses[i].'
            : i === n ? `The last house is houses[${n - 1}]. houses[${n}] does not exist: using houses[i] here would run off the end.` : `The ${i}th house is houses[${i - 1}].`);
        v.skipFrom = i - 1; v.skipText = `skip_from = i - 1 = ${i - 1}`;
        emit(L('skip_from = i - 1'), `Skipping this house leaves the first ${i - 1}: their answer is dp[${i - 1}].`);
        v.takeFrom = i - 2; v.takeText = `take_from = i - 2 = ${i - 2}`;
        emit(L('take_from = i - 2'), `Taking it rules out its neighbour, leaving the first ${i - 2}: their answer is dp[${i - 2}]. i − 2 is never negative because the loop starts at 2.`);
    }
    emit(L('return size'), 'Two different kinds of number share the letter i: dp[i − 1] and dp[i − 2] index dp, while houses[i − 1] indexes houses. The same "i − 1" means "one house fewer" in dp and "this house" in houses. The next step mixes them up.', 'Done');
    return trace;
}

/**
 * The house index one off, then fixed. Per frame: i, house (the index of houses read; −1 none or out of range), dp,
 * want (what dp[i] should be), bad, fixed, crashed (1 on the IndexError), and label texts.
 */
export function prepDpOffTrace(houses: number[]) {
    const at = lineIn(PREP_DP_OFF_SOURCE), n = houses.length;
    const truth = [0, houses[0]!]; for (let i = 2; i <= n; i++) truth.push(Math.max(truth[i - 1]!, truth[i - 2]! + houses[i - 1]!));
    const v = { i: -1, house: -1, dp: [] as number[], want: 0, bad: 0, fixed: 0, crashed: 0,
        iText: 'i: —', takeText: 'take: —', cellText: 'dp[i]: —', wantText: 'should be: —', verdict: '—' };
    const { trace, emit } = recorder(v);
    for (const fixed of [0, 1]) {
        const name = fixed ? 'rob_fixed' : 'rob_wrong', L = (text: string) => at(text, `def ${name}(`);
        Object.assign(v, { i: -1, house: -1, dp: Array<number>(n + 1).fill(0), bad: 0, fixed, crashed: 0, iText: 'i: —', takeText: 'take: —', cellText: 'dp[i]: —', wantText: 'should be: —', verdict: '—' });
        emit(L('dp = [0] * (len(houses) + 1)'), fixed ? 'rob_fixed: the same loop with houses[i − 1].' : 'The main code\'s loop with one index changed: houses[i] in place of houses[i − 1].');
        v.dp = v.dp.slice(); v.dp[1] = houses[0]!;
        emit(L('dp[1] = houses[0]'), `dp[1] = houses[0] = ${houses[0]}: one house, take it. Correct so far.`);
        for (let i = 2; i <= n; i++) {
            v.i = i; v.iText = `i = ${i}`; v.house = -1; v.want = truth[i]!; v.wantText = `dp[${i}] should be ${truth[i]}`; v.bad = 0; v.verdict = 'dp[i] not set yet'; v.takeText = 'take: —'; v.cellText = 'dp[i]: —';
            emit(L('for i in range(2, len(houses) + 1)'), `i = ${i}: decide about the ${i === 2 ? '2nd' : i === 3 ? '3rd' : `${i}th`} house, houses[${i - 1}] = ${houses[i - 1]}.`);
            const idx = fixed ? i - 1 : i;
            if (idx >= n) {
                v.crashed = 1; v.takeText = `take = dp[${i - 2}] + houses[${idx}]`; v.verdict = 'IndexError';
                emit(L('take = dp[i - 2] + houses['), `houses[${idx}] does not exist: the last index is ${n - 1}. Python raises IndexError here and the function never returns. Until now it was wrong silently: every dp[i] used the house AFTER the one it was deciding about. Next, the same loop fixed.`);
                break;
            }
            v.house = idx; const take = v.dp[i - 2]! + houses[idx]!;
            v.takeText = `take = dp[${i - 2}] + houses[${idx}] = ${v.dp[i - 2]} + ${houses[idx]} = ${take}`;
            emit(L('take = dp[i - 2] + houses['), fixed ? `houses[i − 1] = houses[${idx}] = ${houses[idx]} is the ${i === 2 ? '2nd' : i === 3 ? '3rd' : `${i}th`} house: take = ${take}.`
                : `It reads houses[i] = houses[${idx}] = ${houses[idx]}, the house AFTER the one being decided (houses[${i - 1}] = ${houses[i - 1]}). take = ${take}.`);
            v.dp = v.dp.slice(); v.dp[i] = Math.max(v.dp[i - 1]!, take);
            v.bad = v.dp[i] === truth[i] ? 0 : 1; v.cellText = `dp[${i}] = max(${v.dp[i - 1]}, ${take}) = ${v.dp[i]}`; v.verdict = v.bad ? `off by ${Math.abs(v.dp[i]! - truth[i]!)}` : fixed ? 'they agree' : 'they agree (by luck)';
            emit(L('dp[i] = max(dp[i - 1], take)'), v.bad ? `dp[${i}] = ${v.dp[i]}, but the best for the first ${i} houses is ${truth[i]}. No error: houses[${idx}] is a valid index.`
                : `dp[${i}] = ${v.dp[i]}${fixed ? `, the best for the first ${i} houses.` : ', which happens to be right: an off-by-one can hide on some inputs.'}`);
        }
        if (fixed) { v.house = -1;
            emit(L('return dp[-1]'), `It returns dp[-1] = ${v.dp[n]}, and every dp[i] matched. The only change is houses[i − 1] for houses[i]. This is the main code's recurrence.`, 'Done'); }
    }
    return trace;
}

// ── Fill a table (2D dynamic programming) ──

export const PREP_TABLE_SOURCE = `def table_indices(a, b):
    rows, cols = len(b) + 1, len(a) + 1  # an extra row and column: the empty prefixes
    for i in range(1, rows):  # row i: the first i letters of b
        for j in range(1, cols):  # column j: the first j letters of a
            letter_b = b[i - 1]  # the i-th letter of b
            letter_a = a[j - 1]  # the j-th letter of a
    return rows * cols`;

const lcsBody = (from: string, note: string) => `    dp = [[0] * (len(a) + 1) for _ in range(len(b) + 1)]
    for i in range(${from}len(b) + 1):${note}
        for j in range(${from}len(a) + 1):
            if b[i - 1] == a[j - 1]:
                dp[i][j] = dp[i - 1][j - 1] + 1
            else:
                dp[i][j] = max(dp[i - 1][j], dp[i][j - 1])
    return dp[-1][-1]`;
export const PREP_TABLE_OFF_SOURCE = `def lcs_wrong(a, b):
${lcsBody('', '  # wrong: row 0 and column 0 are the empty prefixes')}


def lcs_fixed(a, b):
${lcsBody('1, ', '  # fixed: start at 1')}`;

const rowsOf = (dp: number[][]) => Object.fromEntries(dp.map((r, k) => [`r${k}`, r.slice()])) as Record<string, number[]>;

/** The indices of a table one row and column larger than its strings. Per frame: i, j (−1 none), r0…: the table (zeros). */
export function prepTableTrace(a: string, b: string) {
    const L = lineIn(PREP_TABLE_SOURCE), rows = b.length + 1, cols = a.length + 1;
    const zeros = Array.from({ length: rows }, () => Array<number>(cols).fill(0));
    const v = { i: -1, j: -1, shown: 0, ...rowsOf(zeros), sizeText: 'rows, cols: —', iText: 'i: —', jText: 'j: —', bText: 'letter_b: —', aText: 'letter_a: —', cellText: 'cell: —' };
    const { trace, emit } = recorder(v);
    v.shown = 1; v.sizeText = `rows, cols = ${rows}, ${cols}`;
    emit(L('rows, cols = len(b) + 1, len(a) + 1'), `b has ${b.length} letters and a has ${a.length}, so the table is ${rows} rows by ${cols} columns: one extra of each. Row 0 and column 0 stand for "no letters yet" and stay 0. Its values do not matter in this step, only its indices.`);
    const ord = (k: number) => k === 1 ? '1st' : k === 2 ? '2nd' : k === 3 ? '3rd' : `${k}th`;
    for (let i = 1; i < rows; i++) {
        v.i = i; v.iText = `i = ${i}`; v.bText = 'letter_b: —';
        emit(L('for i in range(1, rows)'), i === 1 ? `range(1, rows) is 1 to ${rows - 1}: row 0 is skipped. Row i is for the first i letters of b.`
            : i === rows - 1 ? `i = ${i}, the last row: all ${b.length} letters of b.` : `Row ${i}: the first ${i} letters of b.`);
        for (let j = 1; j < cols; j++) {
            // The first row in full; later rows only their last cell: the pattern does not change.
            if (i > 1 && j < cols - 1) continue;
            v.j = j; v.jText = `j = ${j}`; v.cellText = `cell = dp[${i}][${j}]`;
            if (i === 1 && (j === 1 || j === cols - 1))
                emit(L('for j in range(1, cols)'), j === 1 ? `range(1, cols) is 1 to ${cols - 1}: column 0 is skipped. Column j is for the first j letters of a.` : `j = ${j}, the last column: all ${a.length} letters of a.`);
            v.bText = `letter_b = b[${i - 1}] = '${b[i - 1]}'`;
            emit(L('letter_b = b[i - 1]'), i === 1 && j === 1 ? `Row 1 is about the 1st letter of b, and that is b[0]: counting from 1, indexing from 0. Row i always reads b[i − 1].`
                : `Row ${i} reads b[${i - 1}] = '${b[i - 1]}', the ${ord(i)} letter of b.`);
            v.aText = `letter_a = a[${j - 1}] = '${a[j - 1]}'`;
            emit(L('letter_a = a[j - 1]'), i === 1 && j === 1 ? `Column 1 reads a[0]. So cell dp[1][1] compares b[0] with a[0]: the table's indices are one ahead of the strings'.`
                : j === cols - 1 ? `Column ${j} reads a[${j - 1}] = '${a[j - 1]}', the last letter of a. a[${j}] does not exist.`
                : `Cell dp[${i}][${j}] compares b[${i - 1}] = '${b[i - 1]}' with a[${j - 1}] = '${a[j - 1]}'.`);
        }
    }
    emit(L('return rows * cols'), `${rows * cols} cells, of which the loops visit ${(rows - 1) * (cols - 1)}: every cell outside row 0 and column 0. Cell dp[i][j] is about b[i − 1] and a[j − 1]. The next step starts the loops at 0 instead.`, 'Done');
    return trace;
}

/**
 * The table filled from 0 (the mistake), then from 1. Per frame: i, j, r0…: the table, want (what the cell should
 * hold), bad, fixed, and label texts. Row 0 of the mistake is traced cell by cell; after it, a frame per row.
 */
export function prepTableOffTrace(a: string, b: string) {
    const at = lineIn(PREP_TABLE_OFF_SOURCE), rows = b.length + 1, cols = a.length + 1;
    const fill = (from: number, each: (i: number, j: number, dp: number[][], match: boolean) => void) => {
        const dp = Array.from({ length: rows }, () => Array<number>(cols).fill(0));
        const wrap = <T,>(xs: ArrayLike<T>, k: number) => xs[(k + xs.length) % xs.length]!;   // Python's negative index
        for (let i = from; i < rows; i++) for (let j = from; j < cols; j++) {
            const match = wrap(b, i - 1) === wrap(a, j - 1);
            dp[i]![j] = match ? wrap(wrap(dp, i - 1), j - 1) + 1 : Math.max(wrap(dp, i - 1)[j]!, wrap(dp[i]!, j - 1));
            each(i, j, dp, match);
        }
        return dp;
    };
    const truth = fill(1, () => {});
    const blank = Array.from({ length: rows }, () => Array<number>(cols).fill(0));
    const v = { i: -1, j: -1, want: 0, bad: 0, fixed: 0, ...rowsOf(blank), iText: 'i: —', jText: 'j: —', cmpText: 'compares: —', cellText: 'dp[i][j]: —', wantText: 'should be: —', verdict: '—' };
    const { trace, emit } = recorder(v);
    const cmp = (i: number, j: number) => `b[${i - 1}] = '${b.at(i - 1)}' with a[${j - 1}] = '${a.at(j - 1)}'`;
    for (const fixed of [0, 1]) {
        const name = fixed ? 'lcs_fixed' : 'lcs_wrong', L = (text: string) => at(text, `def ${name}(`);
        Object.assign(v, { i: -1, j: -1, want: 0, bad: 0, fixed, ...rowsOf(blank), iText: 'i: —', jText: 'j: —', cmpText: 'compares: —', cellText: 'dp[i][j]: —', wantText: 'should be: —', verdict: '—' });
        emit(L('dp = [[0] * (len(a) + 1)'), fixed ? 'lcs_fixed: the same loops, starting at 1. Row 0 and column 0 are left at 0.' : 'The main code with both loops starting at 0 instead of 1. Row 0 and column 0 should stay 0: they stand for an empty prefix.');
        const dp = fill(fixed ? 1 : 0, (i, j, now, match) => {
            const whole = !fixed && i === 0, rowEnd = j === cols - 1;
            if (!whole && !rowEnd) return;
            Object.assign(v, rowsOf(now), { i, j, want: truth[i]![j]!, bad: now[i]![j] === truth[i]![j] ? 0 : 1 });
            v.iText = `i = ${i}`; v.jText = `j = ${j}`; v.cmpText = `compares ${cmp(i, j)}`; v.cellText = `dp[${i}][${j}] = ${now[i]![j]}`; v.wantText = `should be ${truth[i]![j]}`;
            const wrongCells = now[i]!.filter((x, c) => x !== truth[i]![c]).length;
            v.verdict = whole ? (v.bad ? 'wrong: row 0 must stay 0' : 'they agree') : wrongCells ? `${wrongCells} wrong in this row` : 'the row agrees';
            const line = L(match ? 'dp[i][j] = dp[i - 1][j - 1] + 1' : 'dp[i][j] = max(dp[i - 1][j], dp[i][j - 1])');
            if (whole) emit(line, j === 0 ? `i = 0 and j = 0: b[i − 1] is b[−1] = '${b.at(-1)}' and a[j − 1] is a[−1] = '${a.at(-1)}'. In Python a negative index counts from the END, so this is not an error: it compares the two LAST letters. dp[0][0] = ${now[0]![0]}.`
                : `Row 0 still reads b[−1] = '${b.at(-1)}', the last letter of b, against a[${j - 1}] = '${a.at(j - 1)}'${match ? ': they match, so it adds 1 to dp[−1][' + (j - 1) + '], a cell of the LAST row' : ''}. dp[0][${j}] = ${now[0]![j]}${v.bad ? ', but row 0 must stay 0.' : '.'}`);
            else emit(line, fixed ? `Row ${i} filled: [${now[i]!.join(', ')}]. It reads b[${i - 1}] = '${b[i - 1]}' and builds on row ${i - 1}.`
                : `Row ${i} filled: [${now[i]!.join(', ')}]; it should be [${truth[i]!.join(', ')}]. ${wrongCells ? `${wrongCells} cell${wrongCells === 1 ? ' is' : 's are'} wrong: each cell builds on the ones above and to its left, and at j = 0 "left" wraps round to the row's last cell.` : 'This row happens to agree.'}`);
        });
        const got = dp[rows - 1]![cols - 1]!, want = truth[rows - 1]![cols - 1]!;
        Object.assign(v, rowsOf(dp), { i: rows - 1, j: cols - 1, want, bad: got === want ? 0 : 1 });
        v.cellText = `dp[-1][-1] = ${got}`; v.wantText = `should be ${want}`; v.verdict = got === want ? (fixed ? 'they agree' : 'they agree (by luck)') : `off by ${Math.abs(got - want)}`;
        emit(L('return dp[-1][-1]'), fixed ? `It returns ${got}, the length of the longest common subsequence. The only change is range(1, …) for range(…). This is the main code.`
            : (got === want ? `It returns ${got}, which happens to be right, though cells of the table are wrong: a test on this input alone would pass.` : `It returns ${got}; the right answer is ${want}.`)
                + ' Nothing crashed: b[−1] and dp[−1] are valid in Python, so starting at 0 fails silently. Next, the same loops starting at 1.', fixed ? 'Done' : 'Running');
    }
    return trace;
}

// ── Remember what you've seen (hash map) ──

export const PREP_DICT_SOURCE = `def dict_lookup(nums):
    seen = {}
    for i, num in enumerate(nums):
        seen[num] = i  # key: the number; value: its index
    num = nums[1]
    stored = num in seen  # "in" asks about keys: was this number stored?
    index = seen[num]  # the value under that key: where the number sits
    wrong_way = index in seen  # an index is not a key: False here
    return index`;

export const PITFALL_TWO_SUM_SOURCE = `def two_sum_too_early(nums, target):
    seen = {}
    for i, num in enumerate(nums):
        seen[num] = i  # wrong: recorded before the lookup
        other = target - num
        if other in seen:
            return [seen[other], i]
    return []`;

/**
 * What a dict remembers: number → index, asked by key. Per frame: i (the cell of nums in hand; −1 none), keys, vals
 * (the dict), look (the entry read or written; −1), miss (1 while a lookup finds nothing), and label texts.
 */
export function prepDictTrace(nums: number[]) {
    const L = lineIn(PREP_DICT_SOURCE);
    const v = { i: -1, keys: [] as number[], vals: [] as number[], look: -1, miss: 0,
        numText: 'num: —', storedText: 'stored: —', indexText: 'index: —', wrongText: 'wrong_way: —' };
    const { trace, emit } = recorder(v);
    emit(L('seen = {}'), 'seen starts empty. A dict stores pairs: a KEY you look things up by, and the VALUE kept under it.');
    nums.forEach((num, i) => {
        v.i = i; v.look = -1; v.numText = `num = ${num}`;
        emit(L('for i, num in enumerate(nums)'), `enumerate gives the index and the number together: i = ${i}, num = ${num}.`);
        v.keys = [...v.keys, num]; v.vals = [...v.vals, i]; v.look = i;
        emit(L('seen[num] = i'), i === 0 ? `seen[${num}] = ${i}: the NUMBER ${num} is the key and its INDEX ${i} is the value. The dict answers "where did I see ${num}?", so the number has to be the key.`
            : `seen[${num}] = ${i}: key ${num}, value ${i}.`);
    });
    const num = nums[1]!;
    v.i = 1; v.look = -1; v.numText = `num = nums[1] = ${num}`;
    emit(L('num = nums[1]'), `Take one number back out: nums[1] = ${num}.`);
    v.look = 1; v.storedText = `stored = ${num} in seen = True`;
    emit(L('stored = num in seen'), `"${num} in seen" asks whether ${num} is a KEY. It is: True. "in" never looks at the values.`);
    v.indexText = `index = seen[${num}] = 1`;
    emit(L('index = seen[num]'), `seen[${num}] gives the value under that key: 1, an INDEX. Reading the dict gives back where the number is, not the number.`);
    const hit = nums.indexOf(1);
    v.look = hit; v.miss = hit < 0 ? 1 : 0; v.wrongText = `wrong_way = 1 in seen = ${hit < 0 ? 'False' : 'True'}`;
    emit(L('wrong_way = index in seen'), hit < 0 ? `"1 in seen" asks whether the number 1 was stored. 1 is where ${num} sits, but no number 1 is in nums: False. Looking an index up as if it were a number finds nothing, with no error.`
        : '"1 in seen" asks whether the number 1 was stored. It happens to be one of the numbers here, so this is True for the wrong reason.');
    v.look = 1; v.miss = 0;
    emit(L('return index'), 'A dict works one way round: here number → index. Ask it with a number ("is this number stored?", "where is it?"), never with an index. The main code keeps exactly this dict.', 'Done');
    return trace;
}

/**
 * Two Sum recording a number before it looks up its partner, on a target that is twice a number. Per frame: i, num,
 * other, hasOther, keys, vals, seen, look, cond (−1 not asked, 0 no, 1 yes), target, bad (1 when it returns one
 * index twice), and label texts.
 */
export function pitfallTwoSumTrace(nums: number[], target: number) {
    const L = lineIn(PITFALL_TWO_SUM_SOURCE);
    const v = { i: -1, num: 0, other: 0, hasOther: 0, keys: [] as number[], vals: [] as number[], seen: [] as number[], look: -1, cond: -1, target, bad: 0,
        numText: 'num: —', otherText: 'other: —', condText: 'other in seen: —', resultText: 'return: —', verdict: '—' };
    const { trace, emit } = recorder(v);
    emit(L('seen = {}'), `The code you just ran, with one line moved: the number is recorded BEFORE its partner is looked up. target = ${target}.`);
    for (let i = 0; i < nums.length; i++) {
        const num = nums[i]!;
        Object.assign(v, { i, num, look: -1, cond: -1, hasOther: 0, numText: `num = ${num}`, otherText: 'other: —', condText: 'other in seen: —' });
        emit(L('for i, num in enumerate(nums)'), `i = ${i}, num = ${num}.`);
        const had = v.keys.indexOf(num);
        if (had >= 0) { v.vals = v.vals.slice(); v.vals[had] = i; v.look = had; } else { v.keys = [...v.keys, num]; v.vals = [...v.vals, i]; v.look = v.keys.length - 1; }
        v.seen = v.keys;   // the dict's keys, so the Code panel can test `other in seen`
        emit(L('seen[num] = i'), `seen[${num}] = ${i} is recorded first: ${num} is in seen before its own partner has been looked up.`);
        v.other = target - num; v.hasOther = 1; v.otherText = `other = ${target} - ${num} = ${v.other}`; v.look = -1;
        emit(L('other = target - num'), `The partner ${num} needs is ${target} − ${num} = ${v.other}.`);
        const hit = v.keys.indexOf(v.other);
        v.cond = hit >= 0 ? 1 : 0; v.look = hit; v.condText = `other in seen → ${hit >= 0 ? 'True' : 'False'}`;
        emit(L('if other in seen'), hit < 0 ? `${v.other} is not in seen.`
            : v.vals[hit] === i ? `${v.other} is in seen, but only because this very number was just put there: ${num} has found ITSELF.`
            : `${v.other} is in seen, recorded at index ${v.vals[hit]}: an earlier number.`);
        if (hit >= 0) {
            const first = v.vals[hit]!;
            v.bad = first === i ? 1 : 0; v.resultText = `return [${first}, ${i}]`; v.verdict = v.bad ? 'the same index twice' : `nums[${first}] + nums[${i}] = ${target}`;
            emit(L('return [seen[other], i]'), v.bad
                ? `It returns [${first}, ${i}]: index ${i} twice, as if one cell could be both numbers of the pair. There is only one ${num} in nums. No error, and it only shows when the target is twice a number. The main code looks up first, so at the lookup seen holds only EARLIER numbers and a number can never find itself.`
                : `It returns [${first}, ${i}].`, 'Done');
            return trace;
        }
    }
    v.resultText = 'return []'; v.verdict = 'no pair';
    emit(L('return []'), 'No two numbers add up to the target.', 'Done');
    return trace;
}

// ── Squeeze from both ends (two pointers) ──

export const PREP_TWO_ENDS_SOURCE = `def close_in(nums):
    left, right = 0, len(nums) - 1  # the first and the last index
    moves = 0
    while left < right:  # two different cells are still in play
        in_play = right - left + 1  # cells from left to right, both included
        if moves % 2 == 0:
            left += 1  # drop the leftmost cell
        else:
            right -= 1  # drop the rightmost cell
        moves += 1
    return moves  # n - 1: each move drops exactly one cell`;

/**
 * Two indices closing in from both ends, a cell dropped each pass. Per frame: left, right, moves, and label texts.
 * The `if` and `moves += 1` lines are not stopped on: the range and the move are what the step is about.
 */
export function prepTwoEndsTrace(nums: number[]) {
    const L = lineIn(PREP_TWO_ENDS_SOURCE), n = nums.length;
    const v = { left: 0, right: n - 1, moves: 0, leftText: 'left = 0', rightText: `right = ${n - 1}`, playText: 'in_play: —', movesText: 'moves = 0' };
    const { trace, emit } = recorder(v);
    emit(L('left, right = 0, len(nums) - 1'), `left = 0 is the first index and right = len(nums) − 1 = ${n - 1} the last. Not len(nums): nums[${n}] does not exist. Every cell from left to right is still in play.`);
    for (;;) {
        const go = v.left < v.right;
        emit(L('while left < right'), go ? (v.moves === 0 ? `left < right: the two indices are on different cells, so they can be a pair. The loop needs TWO cells, which is why it is <, not <=.` : `left = ${v.left} < right = ${v.right}: still two different cells.`)
            : `left = right = ${v.left}: both are on the same cell. One cell is not a pair, so left < right is False and the loop stops. With <= it would run once more and pair nums[${v.left}] with itself.`);
        if (!go) break;
        const inPlay = v.right - v.left + 1;
        v.playText = `in_play = right - left + 1 = ${inPlay}`;
        emit(L('in_play = right - left + 1'), v.moves === 0 ? `From index ${v.left} to index ${v.right}, both included, is ${v.right} − ${v.left} + 1 = ${inPlay} cells. The + 1 is there because both ends count.`
            : `${inPlay} cells are left in play: nums[${v.left}..${v.right}].`);
        if (v.moves % 2 === 0) { v.left += 1; v.leftText = `left = ${v.left}`;
            emit(L('left += 1'), `left += 1: the cell at index ${v.left - 1} is dropped for good. left only ever moves right.`); }
        else { v.right -= 1; v.rightText = `right = ${v.right}`;
            emit(L('right -= 1'), `right -= 1: the cell at index ${v.right + 1} is dropped for good. right only ever moves left.`); }
        v.moves += 1; v.movesText = `moves = ${v.moves}`;
    }
    emit(L('return moves'), `${v.moves} moves for ${n} cells: n − 1. Each pass drops exactly one cell and the indices never cross, so the loop cannot run more than n − 1 times. The main code moves the same way; what it adds is HOW it chooses which side to drop.`, 'Done');
    return trace;
}

export const PREP_WHICH_SIDE_SOURCE = `def which_side(nums, goal):
    left, right = 0, len(nums) - 1
    total = nums[left] + nums[right]
    if_left_moves = nums[left + 1] + nums[right]  # a bigger number comes in
    if_right_moves = nums[left] + nums[right - 1]  # a smaller number comes in
    if total < goal:
        side = 'left'  # too small: only a bigger sum can help
    else:
        side = 'right'  # too big: only a smaller sum can help
    return side`;

/**
 * Which index to move, on a sorted array: moving left can only raise the sum, moving right can only lower it. The
 * function is called once per goal. Per frame: left, right, goal, total, up, down (the sums after each move; −1 not
 * worked out yet), weigh (0 none, 1 the cell left would move to, 2 the cell right would move to), side and pick (0 none, 1 left, 2 right), label texts.
 */
export function prepWhichSideTrace(nums: number[], goals: number[]) {
    const L = lineIn(PREP_WHICH_SIDE_SOURCE), n = nums.length;
    const blank = (goal: number) => ({ left: 0, right: n - 1, goal, total: -1, up: -1, down: -1, weigh: 0, side: '', pick: 0,
        goalText: `goal = ${goal}`, totalText: 'total: —', upText: 'if_left_moves: —', downText: 'if_right_moves: —', sideText: 'side: —' });
    const v = blank(goals[0]!);
    const { trace, emit } = recorder(v);
    goals.forEach((goal, g) => {
        Object.assign(v, blank(goal));
        const a = nums[0]!, b = nums[n - 1]!, total = a + b, up = nums[1]! + b, down = a + nums[n - 2]!;
        emit(L('left, right = 0, len(nums) - 1'), g === 0 ? `nums is SORTED, smallest to largest. left is on the smallest number, ${a}, and right on the largest, ${b}. The goal is a sum of ${goal}.`
            : `The same start, with another goal: ${goal}.`);
        v.total = total; v.totalText = `total = ${a} + ${b} = ${total}`;
        emit(L('total = nums[left] + nums[right]'), `total = nums[left] + nums[right] = ${a} + ${b} = ${total}. The goal is ${goal}: ${total < goal ? 'too small' : 'too big'}.`);
        v.up = up; v.weigh = 1; v.upText = `if_left_moves = ${nums[1]} + ${b} = ${up}`;
        emit(L('if_left_moves = nums[left + 1] + nums[right]'), `If left moves, ${a} leaves and ${nums[1]} comes in. The array is sorted, so the number to the right of left is never smaller: the sum can only go UP, here to ${up}.`);
        v.down = down; v.weigh = 2; v.downText = `if_right_moves = ${a} + ${nums[n - 2]} = ${down}`;
        emit(L('if_right_moves = nums[left] + nums[right - 1]'), `If right moves, ${b} leaves and ${nums[n - 2]} comes in. The number to the left of right is never bigger: the sum can only go DOWN, here to ${down}.`);
        v.weigh = 0;
        emit(L('if total < goal'), `${total} < ${goal} is ${total < goal ? 'True' : 'False'}: the sum is ${total < goal ? 'too small, so it has to go up' : 'too big, so it has to go down'}.`);
        const last = g === goals.length - 1;
        if (total < goal) { v.side = 'left'; v.pick = 1; v.sideText = "side = 'left'"; v.weigh = 1;
            emit(L("side = 'left'"), `Move left: it is the only move that raises the sum. Moving right would lower it further from ${goal}.`); }
        else { v.side = 'right'; v.pick = 2; v.sideText = "side = 'right'"; v.weigh = 2;
            emit(L("side = 'right'"), `Move right: it is the only move that lowers the sum. Moving left would raise it further from ${goal}.`); }
        emit(L('return side'), last ? 'The whole rule: sum too small → move left (the sum goes up); sum too big → move right (it goes down). It works only because the array is sorted. The main code makes this one decision every pass.'
            : `For a goal of ${goal} the answer is "${v.side}". Next, a goal on the other side of ${total}.`, last ? 'Done' : 'Running');
    });
    return trace;
}

// ── Keep the best running sum (Kadane) ──

export const PREP_EXTEND_SOURCE = `def extend_or_restart(nums, i, run):
    x = nums[i]
    extend = run + x  # keep the run going through x
    restart = x  # drop the run: x on its own
    if extend > restart:
        choice = 'extend'  # the run so far helps
    else:
        choice = 'restart'  # the run so far only drags x down
    return max(extend, restart)`;

export const PITFALL_KADANE_SOURCE = `def max_subarray_from_zero(nums):
    cur = best = 0  # wrong: 0 is not the sum of any subarray
    for i in range(len(nums)):
        cur = max(nums[i], cur + nums[i])
        best = max(best, cur)
    return best`;

/**
 * Kadane's one decision, on moments taken from the scene's own array: with `run` the best sum of a run ending just
 * before i, extend it through nums[i] or start over at nums[i]. One call per moment. Per frame: i, from (where the
 * run before i starts), run, x, extend, restart (shown: 0 not worked out yet), pick (0 none, 1 extend, 2 restart),
 * and label texts.
 */
export function prepExtendTrace(nums: number[], moments: number[]) {
    const L = lineIn(PREP_EXTEND_SOURCE);
    // The best run ending at each index, and where it starts: what `run` is at each moment.
    const cur: number[] = [nums[0]!], start: number[] = [0];
    for (let k = 1; k < nums.length; k++) { const keep = cur[k - 1]! > 0; cur.push(keep ? cur[k - 1]! + nums[k]! : nums[k]!); start.push(keep ? start[k - 1]! : k); }
    const v = { i: -1, from: -1, run: 0, x: 0, extend: 0, restart: 0, shown: 0, pick: 0,
        callText: 'call: —', runText: 'run: —', xText: 'x: —', extendText: 'extend: —', restartText: 'restart: —', choiceText: 'choice: —' };
    const { trace, emit } = recorder(v);
    moments.forEach((i, m) => {
        const run = cur[i - 1]!, x = nums[i]!, extend = run + x;
        Object.assign(v, { i, from: start[i - 1]!, run, x, extend, restart: x, shown: 0, pick: 0,
            runText: `run = ${run}`, xText: `x = nums[${i}] = ${x}`, extendText: 'extend: —', restartText: 'restart: —', choiceText: 'choice: —' });
        // Each moment is its own call: the function is entered afresh, so i is not a loop counter.
        v.callText = `call ${m + 1} of ${moments.length}: extend_or_restart(nums, ${i}, ${run})`; v.xText = 'x: —';
        emit(L('def extend_or_restart('), m === 0 ? `There is no loop here: the function makes ONE decision, and it is called ${moments.length} times, on ${moments.length} separate moments picked from the array. First call: i = ${i}, with the run before it worth ${run}.`
            : `A new call, not the next pass of a loop: a different moment, i = ${i}, where the run before it is worth ${run}. The indices between were skipped on purpose.`);
        v.xText = `x = nums[${i}] = ${x}`;
        emit(L('x = nums[i]'), `The best run ending just before index ${i} is nums[${start[i - 1]}..${i - 1}], worth run = ${run}. The next number is x = nums[${i}] = ${x}.`);
        v.shown = 1; v.extendText = `extend = ${run} + ${x} = ${extend}`;
        emit(L('extend = run + x'), `Keep the run going through x: ${run} + ${x} = ${extend}.`);
        v.shown = 2; v.restartText = `restart = ${x}`;
        emit(L('restart = x'), `Or drop the run and start a new one at x alone: ${x}.`);
        emit(L('if extend > restart'), `${extend} > ${x} is ${extend > x ? 'True' : 'False'}. The two differ by exactly run = ${run}: extending wins when run is positive.`);
        const last = m === moments.length - 1;
        if (extend > x) { v.pick = 1; v.choiceText = "choice = 'extend'";
            emit(L("choice = 'extend'"), x < 0 ? `Extend, even though x = ${x} is negative and the sum drops: ${extend} is still better than ${x} alone. What decides is the sign of run, not of x.`
                : `Extend: the run so far is worth ${run}, so it adds to whatever comes next.`); }
        else { v.pick = 2; v.choiceText = "choice = 'restart'";
            emit(L("choice = 'restart'"), `Start over: the run so far is worth ${run}, which only drags x down. Dropping it loses nothing.`); }
        emit(L('return max(extend, restart)'), last ? `max(extend, restart) = ${Math.max(extend, x)}. The rule: a run is worth keeping exactly when its sum so far is positive. The main code makes this decision at every index, as cur = max(nums[i], cur + nums[i]).`
            : `It returns max(${extend}, ${x}) = ${Math.max(extend, x)}: the best sum of a run ending at index ${i}.`, last ? 'Done' : 'Running');
    });
    return trace;
}

/**
 * Kadane started from 0 on an array of only negative numbers. Per frame: nums, i, cur, best, truth (the best real
 * subarray sum so far), bad (1 while best is not a sum any subarray has), and label texts.
 */
export function pitfallKadaneTrace(nums: number[]) {
    const L = lineIn(PITFALL_KADANE_SOURCE);
    const v = { nums, i: -1, cur: 0, best: 0, truth: 0, bad: 0, curText: 'cur = 0', bestText: 'best = 0', truthText: 'best real sum: —', verdict: '—' };
    const { trace, emit } = recorder(v);
    emit(L('cur = best = 0'), `The code you just ran, starting from 0 instead of nums[0]. Every number here is negative: nums = [${nums.join(', ')}].`);
    let truth = -Infinity, real = -Infinity;
    nums.forEach((x, i) => {
        v.i = i;
        emit(L('for i in range(len(nums))'), `i = ${i}, nums[${i}] = ${x}.`);
        const before = v.cur; v.cur = Math.max(x, v.cur + x); v.curText = `cur = max(${x}, ${before} + ${x}) = ${v.cur}`;
        real = Math.max(x, real === -Infinity ? x : real + x); truth = Math.max(truth, real);
        emit(L('cur = max(nums[i], cur + nums[i])'), `cur = max(${x}, ${before} + ${x}) = ${v.cur}: the best sum of a run ending here.`);
        v.truth = truth; v.truthText = `best real sum = ${truth}`; v.bad = 1; v.verdict = 'best is not a sum of any subarray';
        emit(L('best = max(best, cur)'), `best = max(0, ${v.cur}) = 0. The starting 0 wins, though no subarray sums to 0: the best real sum so far is ${truth}.`);
    });
    emit(L('return best'), `It returns 0. The right answer is ${truth}, the largest single number, because a subarray has to hold at least one. No error; it only shows when every number is negative. The main code starts cur and best at nums[0], a sum that really exists, and loops from index 1.`, 'Done');
    return trace;
}

export const PREP_WHICH_HALF_SOURCE = `def which_half(nums, lo, hi, target):
    mid = (lo + hi) // 2
    left_sorted = nums[lo] <= nums[mid]  # no drop between lo and mid
    if left_sorted:
        inside = nums[lo] <= target < nums[mid]  # is target in the sorted left half?
        go = 'left' if inside else 'right'
    else:
        inside = nums[mid] < target <= nums[hi]  # is target in the sorted right half?
        go = 'right' if inside else 'left'
    return go`;

/**
 * Go left or go right on a ROTATED array: one decision per call. Per frame: lo, hi, mid (−1 not worked out), target,
 * half (0 not known, 1 the left half is sorted, 2 the right), inside (−1 not asked, 0 no, 1 yes), pick (0 none,
 * 1 left, 2 right), and label texts.
 */
export function prepWhichHalfTrace(nums: number[], calls: [number, number, number][]) {
    const L = lineIn(PREP_WHICH_HALF_SOURCE);
    const v = { lo: 0, hi: 0, mid: -1, target: 0, half: 0, inside: -1, pick: 0, left_sorted: 0,
        callText: 'call: —', targetText: 'target: —', midText: 'mid: —', sortedText: 'left_sorted: —', insideText: 'inside: —', goText: 'go: —' };
    const { trace, emit } = recorder(v);
    calls.forEach(([lo, hi, target], c) => {
        Object.assign(v, { lo, hi, mid: -1, target, half: 0, inside: -1, pick: 0, left_sorted: 0,
            callText: `call ${c + 1} of ${calls.length}: which_half(nums, ${lo}, ${hi}, ${target})`, targetText: `target = ${target}`,
            midText: 'mid: —', sortedText: 'left_sorted: —', insideText: 'inside: —', goText: 'go: —' });
        emit(L('def which_half('), c === 0 ? `There is no loop here: the function makes ONE decision, and it is called ${calls.length} times, on ${calls.length} separate moments. The array is ROTATED: it rises, drops once, then rises again. First call: the range ${lo}..${hi}, looking for ${target}.`
            : `A new call, not the next pass of a loop: the range ${lo}..${hi}, looking for ${target}.`);
        const mid = (lo + hi) >> 1, a = nums[lo]!, m = nums[mid]!, b = nums[hi]!;
        v.mid = mid; v.midText = `mid = (${lo} + ${hi}) // 2 = ${mid}`;
        emit(L('mid = (lo + hi) // 2'), `mid = ${mid}, nums[mid] = ${m}. On a plain sorted array, comparing ${m} with the target would be enough. Here it is not: the drop may be on either side of mid.`);
        const leftSorted = a <= m;
        v.half = leftSorted ? 1 : 2; v.left_sorted = leftSorted ? 1 : 0; v.sortedText = `left_sorted = ${a} <= ${m} = ${leftSorted ? 'True' : 'False'}`;
        emit(L('left_sorted = nums[lo] <= nums[mid]'), leftSorted
            ? `nums[lo] = ${a} <= nums[mid] = ${m}: the values rise all the way from lo to mid, so the LEFT half has no drop in it and is sorted.`
            : `nums[lo] = ${a} > nums[mid] = ${m}: the values drop somewhere between lo and mid. There is only one drop, so the RIGHT half, mid to hi, must be sorted.`);
        emit(L('if left_sorted'), `left_sorted is ${leftSorted ? 'True' : 'False'}: ask about the ${leftSorted ? 'left' : 'right'} half, the one that is sorted. A sorted half can be checked by its two ends alone.`);
        const inside = leftSorted ? a <= target && target < m : m < target && target <= b;
        v.inside = inside ? 1 : 0;
        if (leftSorted) { v.insideText = `inside = ${a} <= ${target} < ${m} = ${inside ? 'True' : 'False'}`;
            emit(L('inside = nums[lo] <= target < nums[mid]'), `The left half runs from ${a} up to just below ${m}. Is ${target} in that range? ${inside ? 'Yes' : 'No'}.`); }
        else { v.insideText = `inside = ${m} < ${target} <= ${b} = ${inside ? 'True' : 'False'}`;
            emit(L('inside = nums[mid] < target <= nums[hi]'), `The right half runs from just above ${m} up to ${b}. Is ${target} in that range? ${inside ? 'Yes' : 'No'}.`); }
        const left = leftSorted === inside;
        v.pick = left ? 1 : 2; v.goText = `go = '${left ? 'left' : 'right'}'`;
        emit(L(leftSorted ? "go = 'left' if inside else 'right'" : "go = 'right' if inside else 'left'"), inside
            ? `The target is inside the sorted ${leftSorted ? 'left' : 'right'} half, so go ${left ? 'left' : 'right'}: it can only be there.`
            : `The target is NOT in the sorted ${leftSorted ? 'left' : 'right'} half, so it can only be in the other one: go ${left ? 'left' : 'right'}. That half is not sorted, but there is nowhere else left.`);
        const last = c === calls.length - 1;
        emit(L('return go'), last ? 'The whole rule, in two questions: which half is sorted (compare nums[lo] with nums[mid]), and is the target inside it (compare with its two ends). Yes: go there. No: go to the other half. The main code asks these two questions every pass.'
            : `It returns '${left ? 'left' : 'right'}'.`, last ? 'Done' : 'Running');
    });
    return trace;
}

export const PREP_WHICH_WAY_SOURCE = `def which_way(nums, lo, hi, target):
    mid = (lo + hi) // 2
    if nums[mid] == target:
        go = 'found'
    elif nums[mid] < target:
        go = 'right'  # nums[mid] and everything before it are too small
    else:
        go = 'left'  # nums[mid] and everything after it are too big
    return go`;

/**
 * Go left or go right on a SORTED array: one decision per call. Per frame: nums, lo, hi, mid (−1 not worked out),
 * target, pick (0 none, 1 left, 2 right, 3 found), and label texts.
 */
export function prepWhichWayTrace(nums: number[], calls: [number, number, number][]) {
    const L = lineIn(PREP_WHICH_WAY_SOURCE);
    const v = { nums, lo: 0, hi: 0, mid: -1, target: 0, pick: 0,
        callText: 'call: —', targetText: 'target: —', midText: 'mid: —', cmpText: 'nums[mid]: —', goText: 'go: —' };
    const { trace, emit } = recorder(v);
    calls.forEach(([lo, hi, target], c) => {
        Object.assign(v, { lo, hi, mid: -1, target, pick: 0,
            callText: `call ${c + 1} of ${calls.length}: which_way(nums, ${lo}, ${hi}, ${target})`, targetText: `target = ${target}`,
            midText: 'mid: —', cmpText: 'nums[mid]: —', goText: 'go: —' });
        emit(L('def which_way('), c === 0 ? `There is no loop here: the function makes ONE decision, and it is called ${calls.length} times, on ${calls.length} separate moments. The array is sorted. First call: the range ${lo}..${hi}, looking for ${target}.`
            : `A new call, not the next pass of a loop: the range ${lo}..${hi}, looking for ${target}.`);
        const mid = (lo + hi) >> 1, m = nums[mid]!;
        v.mid = mid; v.midText = `mid = (${lo} + ${hi}) // 2 = ${mid}`;
        emit(L('mid = (lo + hi) // 2'), `mid = ${mid}, nums[mid] = ${m}. One look at this value decides everything, because the array is sorted: all values before it are smaller, all values after it are bigger.`);
        v.cmpText = `nums[mid] = ${m} ${m === target ? '==' : m < target ? '<' : '>'} ${target}`;
        emit(L('if nums[mid] == target'), m === target ? `nums[mid] = ${m} is the target.` : `nums[mid] = ${m} is not ${target}. So is it too small or too big?`);
        if (m === target) { v.pick = 3; v.goText = "go = 'found'"; emit(L("go = 'found'"), `Found at index ${mid}: no side to choose.`); }
        else {
            emit(L('elif nums[mid] < target'), m < target ? `${m} < ${target}: nums[mid] is too small.` : `${m} < ${target} is False: nums[mid] is too big.`);
            if (m < target) { v.pick = 2; v.goText = "go = 'right'";
                emit(L("go = 'right'"), `Everything before mid is smaller still, so indices ${lo}..${mid} are all too small. The target can only be to the right, in ${mid + 1}..${hi}.`); }
            else { v.pick = 1; v.goText = "go = 'left'";
                emit(L("go = 'left'"), `Everything after mid is bigger still, so indices ${mid}..${hi} are all too big. The target can only be to the left, in ${lo}..${mid - 1}.`); }
        }
        const last = c === calls.length - 1;
        emit(L('return go'), last ? 'The whole rule: compare nums[mid] with the target. Too small: go right, past mid. Too big: go left, before mid. Equal: found. Binary search repeats this one decision until the range is empty.'
            : `It returns '${v.pick === 1 ? 'left' : v.pick === 2 ? 'right' : 'found'}'.`, last ? 'Done' : 'Running');
    });
    return trace;
}

export const PREP_MERGE_OR_NEW_SOURCE = `def merge_or_new(last, nxt):
    overlap = nxt[0] <= last[1]  # nxt starts before last ends, or right at its end
    if overlap:
        out = [[last[0], max(last[1], nxt[1])]]  # one interval, with the later end
    else:
        out = [last, nxt]  # a gap between them: two intervals
    return out`;

/**
 * Merge or start a new interval: one decision per call, on a pair where nxt starts no earlier than last. Per frame:
 * inS / inE (the starts and ends of last and nxt), outS / outE with m (the result so far), pick (0 none, 1 merged,
 * 2 kept apart), and label texts.
 */
export function prepMergeOrNewTrace(calls: [[number, number], [number, number]][]) {
    const L = lineIn(PREP_MERGE_OR_NEW_SOURCE);
    const v = { inS: [0, 0], inE: [0, 0], outS: [] as number[], outE: [] as number[], m: 0, pick: 0, overlap: 0,
        callText: 'call: —', lastText: 'last: —', nxtText: 'nxt: —', overlapText: 'overlap: —', outText: 'out: —' };
    const { trace, emit } = recorder(v);
    calls.forEach(([[ls, le], [ns, ne]], c) => {
        Object.assign(v, { inS: [ls, ns], inE: [le, ne], outS: [], outE: [], m: 0, pick: 0, overlap: 0,
            callText: `call ${c + 1} of ${calls.length}: merge_or_new([${ls}, ${le}], [${ns}, ${ne}])`, lastText: `last = [${ls}, ${le}]`, nxtText: `nxt = [${ns}, ${ne}]`,
            overlapText: 'overlap: —', outText: 'out: —' });
        emit(L('def merge_or_new('), c === 0 ? `There is no loop here: the function makes ONE decision, and it is called ${calls.length} times, on ${calls.length} separate pairs. In every pair nxt starts no earlier than last, as it does once intervals are sorted by start. First pair: [${ls}, ${le}] and [${ns}, ${ne}].`
            : `A new call, not the next pass of a loop: [${ls}, ${le}] and [${ns}, ${ne}].`);
        const overlap = ns <= le;
        v.overlap = overlap ? 1 : 0; v.overlapText = `overlap = ${ns} <= ${le} = ${overlap ? 'True' : 'False'}`;
        emit(L('overlap = nxt[0] <= last[1]'), overlap
            ? (ns === le ? `nxt starts at ${ns}, exactly where last ends: with <=, touching counts as overlapping.` : `nxt starts at ${ns}, before last ends at ${le}: they overlap. Only these two numbers are compared: the start of one, the end of the other.`)
            : `nxt starts at ${ns}, after last ends at ${le}: there is a gap from ${le} to ${ns}, so they do not overlap.`);
        emit(L('if overlap'), `overlap is ${overlap ? 'True' : 'False'}.`);
        if (overlap) {
            const end = Math.max(le, ne);
            Object.assign(v, { outS: [ls], outE: [end], m: 1, pick: 1, outText: `out = [[${ls}, max(${le}, ${ne})]] = [[${ls}, ${end}]]` });
            emit(L('out = [[last[0], max(last[1], nxt[1])]]'), ne > le ? `One interval. It starts where last starts, ${ls}, and ends at the later end: max(${le}, ${ne}) = ${ne}. last is stretched.`
                : `One interval. nxt ends at ${ne}, no later than last's ${le}: it lies inside last. max(${le}, ${ne}) = ${le} keeps last's end; taking nxt's end would SHRINK it.`);
        } else {
            Object.assign(v, { outS: [ls, ns], outE: [le, ne], m: 2, pick: 2, outText: `out = [[${ls}, ${le}], [${ns}, ${ne}]]` });
            emit(L('out = [last, nxt]'), `Two intervals, as they were. last is finished: everything after nxt starts later still, so nothing can reach back to it.`);
        }
        const last = c === calls.length - 1;
        emit(L('return out'), last ? 'The whole rule: compare the next start with the last end. At or before it: merge, keeping the later end. After it: start a new interval. The main code makes this decision for every interval, against the last merged one.'
            : `It returns ${v.m === 1 ? 'one interval' : 'two intervals'}.`, last ? 'Done' : 'Running');
    });
    return trace;
}

export const PREP_NEW_REACH_SOURCE = `def new_reach(nums, reach, i):
    if i > reach:
        return None  # stuck: no jump so far lands on i
    land = i + nums[i]  # the farthest index a jump from i lands on
    return max(reach, land)  # the farther of the two`;

/**
 * Stuck, or a farther reach: one decision per call, standing on index i with the reach so far. Per frame: nums,
 * reach (as passed in), i, land (−1 not worked out), now (the reach to draw: the result once there is one),
 * pick (0 none, 1 pushed, 2 kept, 3 stuck), and label texts.
 */
export function prepNewReachTrace(nums: number[], calls: [number, number][]) {
    const L = lineIn(PREP_NEW_REACH_SOURCE);
    const v = { nums, reach: 0, i: 0, land: -1, now: 0, pick: 0,
        callText: 'call: —', reachText: 'reach: —', iText: 'i: —', landText: 'land: —', outText: 'returns: —' };
    const { trace, emit } = recorder(v);
    calls.forEach(([reach, i], c) => {
        Object.assign(v, { reach, i, land: -1, now: reach, pick: 0,
            callText: `call ${c + 1} of ${calls.length}: new_reach(nums, ${reach}, ${i})`, reachText: `reach = ${reach}`, iText: `i = ${i}`,
            landText: 'land: —', outText: 'returns: —' });
        emit(L('def new_reach('), c === 0 ? `There is no loop here: the function makes ONE decision, and it is called ${calls.length} times, on ${calls.length} separate moments. reach is the farthest index known to be reachable (lit cells). First call: reach = ${reach}, standing on index ${i}.`
            : `A new call, not the next pass of a loop: reach = ${reach}, standing on index ${i}.`);
        const stuck = i > reach, last = c === calls.length - 1;
        const rule = 'The whole rule: an index past reach means stuck. Otherwise a jump from it lands at i + nums[i], and reach becomes the farther of the two. The main code makes this decision for every index, and never tries the jumps one by one.';
        emit(L('if i > reach'), stuck ? `${i} > ${reach}: index ${i} is past reach. No jump found so far lands on it.` : `${i} > ${reach} is False: index ${i} is within reach, so we can stand on it.`);
        if (stuck) {
            v.pick = 3; v.outText = 'returns None: stuck';
            emit(L('return None'), last ? `Stuck: index ${i} cannot be reached, so its jump of ${nums[i]} is no use, however long it is. ${rule}` : `Stuck: index ${i} cannot be reached, so its jump of ${nums[i]} is no use.`, last ? 'Done' : 'Running');
            return;
        }
        const land = i + nums[i]!;
        v.land = land; v.landText = `land = ${i} + ${nums[i]} = ${land}`;
        emit(L('land = i + nums[i]'), `nums[${i}] = ${nums[i]}: from index ${i} a jump lands on ${land} at the farthest${nums[i] === 0 ? ', which is index ' + i + ' itself' : ', or anywhere before it'}.`);
        const out = Math.max(reach, land);
        Object.assign(v, { now: out, pick: land > reach ? 1 : 2, outText: `returns max(${reach}, ${land}) = ${out}` });
        const said = land > reach ? `${land} is farther than ${reach}: reach is pushed to ${land}.` : `${land} is no farther than ${reach}: reach stays ${reach}. A shorter jump never pulls it back.`;
        emit(L('return max(reach, land)'), last ? `${said} ${rule}` : said, last ? 'Done' : 'Running');
    });
    return trace;
}

export const MIN_JUMPS_SOURCE = `def min_jumps(nums):
    jumps = 0
    end = 0  # the farthest index the jumps taken so far land on
    reach = 0  # the farthest index one more jump lands on
    for i in range(len(nums) - 1):
        reach = max(reach, i + nums[i])
        if i == end:
            jumps += 1  # the range is used up: one more jump
            end = reach
    return jumps`;

/**
 * Jump Game II: the fewest jumps to the last index, on an array where it can be reached. Per frame: nums, i (−1 before
 * the walk), reach, end, start (the first index of the range the latest jump lands in), jumps, and label texts.
 */
export function minJumpsTrace(nums: number[]) {
    const L = lineIn(MIN_JUMPS_SOURCE), n = nums.length;
    const v = { nums, i: -1, reach: 0, end: 0, start: 0, jumps: 0,
        iText: 'i: —', reachText: 'reach = 0', endText: 'end = 0', jumpsText: 'jumps = 0', cmpText: 'i == end: —' };
    const { trace, emit } = recorder(v);
    emit(L('jumps = 0'), `The same array game, a new question: not whether the last index can be reached (here it can), but the FEWEST jumps that get there.`);
    emit(L('end = 0'), 'end closes the range that the jumps taken so far can land in. With no jumps, that range is index 0 alone.');
    emit(L('reach = 0'), 'reach is as before: the farthest index found so far. Here it means where ONE MORE jump could land.');
    for (let i = 0; i < n - 1; i++) {
        Object.assign(v, { i, iText: `i = ${i}`, cmpText: 'i == end: —' });
        emit(L('for i in range('), i === 0 ? `Walk every index but the last: standing on the last index needs no further jump. Index ${i}.` : `Index ${i}, inside the range ${v.start}..${v.end} that ${v.jumps} jump${v.jumps === 1 ? '' : 's'} can land in.`);
        const old = v.reach, land = i + nums[i]!;
        v.reach = Math.max(old, land); v.reachText = `reach = max(${old}, ${i} + ${nums[i]}) = ${v.reach}`;
        emit(L('reach = max(reach, i + nums[i])'), land > old ? `From index ${i} a jump lands on ${land}: reach grows to ${land}. This is the new_reach decision from the prep step.` : `From index ${i} a jump lands on ${land}, no farther than reach = ${old}.`);
        v.cmpText = `i == end: ${i} == ${v.end} = ${i === v.end ? 'True' : 'False'}`;
        emit(L('if i == end'), i === v.end ? `Index ${i} is the last one of the range ${v.start}..${v.end}. Every index in it has been looked at, so reach = ${v.reach} is the best any of them can do.` : `Index ${i} is not the end of the range yet: index ${v.end} may still push reach farther, so it is too early to count a jump.`);
        if (i === v.end) {
            v.jumps++; v.jumpsText = `jumps = ${v.jumps}`;
            emit(L('jumps += 1'), `To get past index ${v.end}, one more jump is needed: jumps = ${v.jumps}. Which index it leaves from does not matter for the count.`);
            v.start = v.end + 1; v.end = v.reach; v.endText = `end = reach = ${v.end}`;
            emit(L('end = reach'), `That jump lands anywhere in ${v.start}..${v.end}: the new range.${v.end >= n - 1 ? ` It holds the last index, ${n - 1}.` : ''}`);
        }
    }
    emit(L('return jumps'), `${v.jumps} jumps. Each range is everything one more jump can land in, so the indices are sorted by how many jumps they cost, and the last index is taken at the first range that holds it. No path was ever tried: one pass, O(n).`, 'Done');
    return trace;
}

// ── KMP (string matching) ──

export const PREP_BORDER_SOURCE = `def longest_border(p, i):
    prefix = p[:i + 1]  # the prefix p[0..i]
    for length in range(i, 0, -1):  # proper: shorter than the prefix itself
        start = prefix[:length]  # its first length letters
        end = prefix[-length:]  # its last length letters
        if start == end:
            return length  # the longest border
    return 0  # no border at all`;

export const PREP_KEEP_SOURCE = `def keep_on_mismatch(p, lps, k, ch):
    # p[0..k-1] matched the text just before ch
    while k and ch != p[k]:  # ch does not continue the match
        k = lps[k - 1]  # keep the longest border of what matched
    if ch == p[k]:
        k += 1  # ch continues the (shorter) match
    return k`;

/**
 * What lps[i] means, worked out the slow way: for the prefix p[0..i], try every proper length from the longest down
 * and compare its first and last `length` letters; the first that agree is its longest border. One call per prefix.
 * Per frame: i (the prefix's last index), len (the length tried, 0 none), ok (1 when they agree), and label texts.
 */
export function prepBorderTrace(p: string, moments: number[]) {
    const L = lineIn(PREP_BORDER_SOURCE);
    const v = { i: -1, len: 0, ok: 0, start: '', end: '', callText: 'call: —', prefixText: 'prefix: —', startText: 'start: —', endText: 'end: —', resultText: 'border: —' };
    const { trace, emit } = recorder(v);
    moments.forEach((i, m) => {
        const prefix = p.slice(0, i + 1);
        Object.assign(v, { i, len: 0, ok: 0, startText: 'start: —', endText: 'end: —', resultText: 'border: —',
            callText: `call ${m + 1} of ${moments.length}: longest_border(p, ${i})`, prefixText: 'prefix: —' });
        emit(L('def longest_border('), m === 0
            ? `One question, asked of ${moments.length} prefixes of p = "${p}": what is the longest proper prefix of p[0..i] that is also its suffix? That number is lps[i]. First, i = ${i}.`
            : `A new call: the prefix that ends at i = ${i}.`);
        v.prefixText = `prefix = "${prefix}"`;
        emit(L('prefix = p[:i + 1]'), `p[:${i + 1}] is p[0..${i}] = "${prefix}": the slice leaves index ${i + 1} out.`);
        let found = 0;
        for (let len = i; len > 0; len--) {
            const start = prefix.slice(0, len), end = prefix.slice(-len);
            Object.assign(v, { len, ok: 0, start: '', end: '', startText: 'start: —', endText: 'end: —' });
            emit(L('for length in range(i, 0, -1)'), len === i
                ? `Try the longest proper length first, ${i}: one letter shorter than the prefix (a border may not be the whole prefix).`
                : `Shorter: length ${len}.`);
            v.start = start;v.startText = `start = "${start}"`;
            emit(L('start = prefix[:length]'), `Its first ${len} letter${len === 1 ? '' : 's'}: "${start}".`);
            v.end = end;v.endText = `end = "${end}"`;
            emit(L('end = prefix[-length:]'), `Its last ${len} letter${len === 1 ? '' : 's'}: "${end}".`);
            const same = start === end;
            v.ok = same ? 1 : 0;
            emit(L('if start == end'), same ? `"${start}" == "${end}": the same letters at both ends.` : `"${start}" ≠ "${end}": not a border.`);
            if (same) { found = len;break; }
        }
        const last = m === moments.length - 1;
        if (found) {
            v.resultText = `border = ${found}`;
            emit(L('return length  #'), `"${prefix.slice(0, found)}" starts and ends "${prefix}": lps[${i}] = ${found}.${last ? ' Trying every length is slow; build_lps finds the same numbers in one pass, reusing the borders it already knows.' : ''}`, last ? 'Done' : 'Running');
        } else {
            Object.assign(v, { len: 0, ok: 0, resultText: 'border = 0' });
            emit(L('return 0'), `No length works: "${prefix}" has no border, so lps[${i}] = 0.${last ? ' Trying every length is slow; build_lps finds the same numbers in one pass, reusing the borders it already knows.' : ''}`, last ? 'Done' : 'Running');
        }
    });
    return trace;
}

/** The lps table of p (build_lps), for the prep steps. */
export function lpsOf(p: string): number[] {
    const lps = Array(p.length).fill(0);
    for (let i = 1, k = 0; i < p.length; i++) {
        while (k && p[i] !== p[k]) k = lps[k - 1];
        if (p[i] === p[k]) k++;
        lps[i] = k;
    }
    return lps;
}

/**
 * KMP's one move on a mismatch, in separate calls: p[0..k-1] matched the text just before ch; while ch does not
 * continue it, k falls back to lps[k − 1], the longest border of what matched; then ch may extend it. Per frame: k,
 * cmp (the index of p compared with ch, −1 none), ok (1 when it matched), lps, and label texts.
 */
export function prepKeepTrace(p: string, moments: { k: number; ch: string }[]) {
    const L = lineIn(PREP_KEEP_SOURCE), lps = lpsOf(p);
    const v = { k: 0, cmp: -1, ok: 0, ch: '', p: [...p], lps: lps.slice(), callText: 'call: —', kText: 'k: —', chText: 'ch: —', cmpText: 'compare: —', resultText: 'return: —' };
    const { trace, emit } = recorder(v);
    moments.forEach(({ k: k0, ch }, m) => {
        let k = k0;
        Object.assign(v, { k, ch, cmp: -1, ok: 0, callText: `call ${m + 1} of ${moments.length}: keep_on_mismatch(p, lps, ${k}, '${ch}')`,
            kText: `k = ${k}: "${p.slice(0, k)}" matched`, chText: `ch = '${ch}'`, cmpText: 'compare: —', resultText: 'return: —' });
        emit(L('def keep_on_mismatch('), m === 0
            ? `ONE moment of the search, called on ${moments.length} situations: the text just before ch matched p[0..${k - 1}] = "${p.slice(0, k)}", and the next text letter is '${ch}'. lps = [${lps.join(', ')}].`
            : `A new situation: "${p.slice(0, k)}" matched, and the next text letter is '${ch}'.`);
        while (k && ch !== p[k]) {
            Object.assign(v, { cmp: k, ok: 0, cmpText: `'${ch}' vs p[${k}] = '${p[k]}'` });
            emit(L('while k and ch != p[k]'), `'${ch}' ≠ p[${k}] = '${p[k]}': ch does not continue "${p.slice(0, k)}".`);
            const was = k;k = lps[k - 1]!;
            Object.assign(v, { k, kText: `k = lps[${was - 1}] = ${k}${k ? `: "${p.slice(0, k)}" kept` : ': nothing kept'}` });
            emit(L('k = lps[k - 1]'), k
                ? `The text's last ${was} letters were "${p.slice(0, was)}", and its longest border "${p.slice(0, k)}" is also how p starts: keep those ${k} as matched, without reading the text again.`
                : `"${p.slice(0, was)}" has no border: nothing can be kept, k = 0.`);
        }
        Object.assign(v, { cmp: k, cmpText: `'${ch}' vs p[${k}] = '${p[k]}'` });
        const match = ch === p[k];
        v.ok = match ? 1 : 0;
        emit(L('if ch == p[k]'), match ? `'${ch}' == p[${k}]: it continues the match.` : `'${ch}' ≠ p[${k}] = '${p[k]}' with k = 0: no match starts here.`);
        if (match) { k++;Object.assign(v, { k, kText: `k = ${k}: "${p.slice(0, k)}" matched` });emit(L('k += 1'), `k = ${k}: "${p.slice(0, k)}" now matches, ending at ch.`); }
        const last = m === moments.length - 1;
        v.resultText = `return ${k}`;
        emit(L('return k'), `k = ${k}.${last ? ' The text pointer never moved back: on a mismatch only k shrinks, along the borders. kmp_search does exactly this at every letter.' : ''}`, last ? 'Done' : 'Running');
    });
    return trace;
}

// ── Backtracking (subsets) ──

/**
 * One shared path, by hand: choose (append), record a copy, undo (pop) so another number takes its place, on the
 * scene's own nums (at least 3). Its last lines record the path itself, not a copy, and change it after: the usual
 * mistake, seen in what `out` holds at the end.
 */
export function prepUndoSource(nums: number[]): string {
    const [a, b, c] = nums as [number, number, number];
    return `def choose_record_undo(nums):  # nums = [${nums.join(', ')}]
    out, path = [], []
    path.append(nums[0])  # choose ${a}
    out.append(path[:])  # record a copy of [${a}]
    path.append(nums[1])  # choose ${b}
    out.append(path[:])  # record a copy of [${a}, ${b}]
    path.pop()  # undo ${b}: back to [${a}]
    path.append(nums[2])  # choose ${c} in its place
    out.append(path[:])  # record a copy of [${a}, ${c}]
    path.pop()  # undo ${c}
    path.pop()  # undo ${a}: back to []
    out.append(path)  # wrong: no copy, the list itself
    path.append(nums[0])  # ...so changing path changes it too
    return out`;
}

/**
 * The trace of prepUndoSource. Per frame: path (the shared list), out (as written; an entry that IS path shows what
 * path holds now, marked), alias (1 once out holds path itself), and label texts.
 */
export function prepUndoTrace(nums: number[]) {
    const S = prepUndoSource(nums), L = lineIn(S);
    const show = (xs: number[]) => `[${xs.join(', ')}]`;
    const path: number[] = [], saved: (number[] | 'path')[] = [];
    const v = { path: [] as number[], alias: 0, outText: 'out = []', pathText: 'path = []', noteText: '' };
    const { trace, emit } = recorder(v);
    const sync = () => {
        v.path = path.slice();v.pathText = `path = ${show(path)}`;
        v.outText = `out = [${saved.map(s => s === 'path' ? `${show(path)} ← path itself` : show(s)).join(', ')}]`;
    };
    const step = (line: string, msg: string, act?: () => void, status?: 'Done') => { act?.();sync();emit(L(line), msg, status); };
    step('def choose_record_undo(', `One list, path, is shared by every choice: backtracking builds a candidate in it, records it, and undoes the last choice to try the next. By hand here, on nums = ${show(nums)}.`);
    step('out, path = [], []', 'out collects the answers; path is the candidate being built.');
    step(`# choose ${nums[0]}`, `Choose: append ${nums[0]}. path = [${nums[0]}].`, () => path.push(nums[0]!));
    step(`# record a copy of [${nums[0]}]`, `Record a copy: path[:] is a new list, frozen as [${nums[0]}] whatever path does next.`, () => saved.push(path.slice()));
    step(`# choose ${nums[1]}`, `Choose again: append ${nums[1]}.`, () => path.push(nums[1]!));
    step(`# record a copy of [${nums[0]}, ${nums[1]}]`, `Record [${nums[0]}, ${nums[1]}], another copy.`, () => saved.push(path.slice()));
    step(`# undo ${nums[1]}: back to`, `Undo: pop takes off exactly what the last append added. path is [${nums[0]}] again, as it was before choosing ${nums[1]}.`, () => path.pop());
    step(`# choose ${nums[2]} in its place`, `Now ${nums[2]} takes ${nums[1]}'s place: the same path, a different branch.`, () => path.push(nums[2]!));
    step(`# record a copy of [${nums[0]}, ${nums[2]}]`, `Record [${nums[0]}, ${nums[2]}]. The copies already in out did not change.`, () => saved.push(path.slice()));
    step(`# undo ${nums[2]}`, `Undo ${nums[2]}.`, () => path.pop());
    step(`# undo ${nums[0]}: back to []`, `Undo ${nums[0]}: path is empty, as at the start. Every append was matched by one pop.`, () => path.pop());
    step('# wrong: no copy', 'The usual mistake: append path itself. out now holds the very list path is, empty right now.', () => { saved.push('path');v.alias = 1;v.noteText = 'out[-1] is path: not a copy'; });
    step('# ...so changing path', `Change path, and that entry of out changes with it: it reads [${nums[0]}] now, though it was recorded as []. In backtracking path ends empty, so every such entry ends up [].`, () => path.push(nums[0]!));
    step('return out', `Copies keep what was recorded; the list itself keeps changing. That is why subsets appends path[:].`, undefined, 'Done');
    return trace;
}
