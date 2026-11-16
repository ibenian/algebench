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
