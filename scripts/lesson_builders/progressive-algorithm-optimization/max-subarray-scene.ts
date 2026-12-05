// The Maximum Subarray scene of Progressive Algorithm Optimization: from every subarray summed from scratch to Kadane's algorithm, in three leaps.
import { SUBARRAY_NUMS, bestSubarray, SUBARRAY_SUM_SOURCE, subarraySumTrace, ALL_SUBARRAYS_SOURCE, allSubarraysTrace, RUNNING_SOURCE, runningTrace,
    LOWEST_PREFIX_SOURCE, lowestPrefixTrace, KADANE_SOURCE, kadaneTrace, subarrayReflectTrace, subarrayAgreement, subarrayCost } from './max-subarray.js';
import { maxSubarrayIllustrations } from './max-subarray-illustrations.js';
import { MAXIMUM_SUBARRAY } from './max-subarray-plan.js';
import { MAXIMUM_SUBARRAY_RECIPES } from './max-subarray-recipes.js';
import { GOLD, TEAL, PINK, VIOLET, array, doc, docExpr, label, leapDoc, leapPrompt, marker, scene, section } from './kit.js';
import type { Json, Col, Part } from './kit.js';

/** The lists of numbers the reflection step says every version was run on. */
export const AGREEMENT = { maxLen: 5, maxAbs: 2 };

// ── Maximum Subarray ──
export const maxSubarray = (() => {
    const plan = MAXIMUM_SUBARRAY, nums = SUBARRAY_NUMS, n = nums.length, { best, lo, hi } = bestSubarray(nums), c0 = subarrayCost(nums);
    const tested = subarrayAgreement(AGREEMENT.maxLen, AGREEMENT.maxAbs);
    const NUMS_DOC = doc('nums', '`nums`: the list of numbers, negative ones included. A subarray is a run of neighbours in it, at least one long.');
    const BEST_DOC = doc('best', 'The largest subarray sum found so far. It starts at `nums[0]`, a real sum, never at 0.');
    const keyLabel = (c: Col) => label('key', c('keyText'), [-4, 6.2, 0]);
    // The numbers drawn as bars above the nums row: up for positive, down for negative, from a zero line. Each bar
    // brightens inside a window of indices from the frame (lo..hi; lo < 0: no window).
    const X0 = -4.5, PITCH = 1.35, HALF = 0.5, BASE = 3.7, UNIT = 0.35, DEPTH = 0.22;
    const rect = (x0: string, x1: string, y0: string, y1: string) => [[x0, y0, '0'], [x1, y0, '0'], [x1, y1, '0'], [x0, y1, '0']];
    const xOf = (k: number) => X0 + k * PITCH;
    const zeroLine: Json = { id: 'zero', type: 'animated_polygon', vertices: rect(`${X0 - HALF - 0.2}`, `${xOf(n - 1) + HALF + 0.2}`, `${BASE - 0.03}`, `${BASE + 0.03}`), color: '#7f93aa', opacity: 0.9, thickness: DEPTH };
    const inWindow = (k: number, from: string, to: string) => `(${from} >= 0 and ${k} >= ${from} and ${k} <= ${to})`;
    const numberBars = (from: string, to: string): Json[] => [zeroLine, ...nums.flatMap((x, k): Json[] => {
        const a = `${xOf(k) - HALF}`, b = `${xOf(k) + HALF}`, color = x >= 0 ? TEAL : PINK;
        return [
            { id: `bar-${k}`, type: 'animated_polygon', vertices: rect(a, b, `${BASE}`, `${BASE + x * UNIT}`), color, opacity: 0.22, thickness: DEPTH },
            { id: `bar-on-${k}`, type: 'animated_polygon', vertices: rect(a, b, `${BASE}`, `${BASE} + (${inWindow(k, from, to)} ? ${x * UNIT} : 0)`), color, opacity: 0.95, thickness: DEPTH + 0.04 },
        ];
    })];
    /**
     * The prefix sums as a chart over the nums row, its x axis the indices, cell k right over nums[k]. Two step
     * functions, one level across each cell up to j: the prefix through k (violet: it steps by nums[k] at the cell's
     * left edge), and the lowest prefix that the end k subtracts (gold: prefix(0) = 0 or a lower one before k). In
     * cell j, the gap from the gold step up to the violet one, painted teal, is the best sum ending at j.
     */
    const CY = 1.95, CH = 3.3, YLO = -3, YHI = 6;   // room above 3 for the legend
    /** The world height of a sum on the charts over nums. */
    const yAt = (v: string) => `(${CY} + ((${v}) - (${YLO})) * ${CH / (YHI - YLO)})`;
    const gapOf = (c: Col) => {
        // The last cell drawn: j while the pass runs, every cell once it is done (j back to −1, all n steps made).
        const done = `(${c('j')} < 0 and ${c('steps')} >= ${n})`, J = `(${done} ? ${n - 1} : ${c('j')})`;
        // The cell whose gap is shown: j while the pass runs; once it is done, where the best subarray ends. Its lowest is
        // low[cell] once read (before, the lowest carried in, the one it will subtract). Before the pass: no gap.
        const rise = `(${done} ? ${c('bestHi')} : max(${c('j')}, 0))`, before = `(${c('j')} < 0 and not ${done})`;
        const gapHi = `${before} ? 0 : arrayAt(${c('pre')}, ${rise})`;
        const gapLo = `${before} ? 0 : ((${c('start')} >= 0 or ${done}) ? arrayAt(${c('low')}, ${rise}) : ${c('lowest')})`;
        return { done, J, rise, gapLo, gapHi };
    };
    /** A step function over cells 0..J of a chart over nums, `level(K)` across cell K: 2(n + 1) samples, `lead` first at the left edge
     *  (or none), the samples past cell j on its last point so they draw nothing. */
    const stepSeries = (J: string, level: (K: string) => string, lead: string | null): Json => {
        const s = lead ? 'i - 1' : 'i', K = `floor((${s}) / 2)`, side = `mod(${s}, 2)`;
        const past = `${K} > ${J}`;
        const x = `${J} < 0 ? -0.5 : (${past} ? ${J} + 0.5 : ${K} - 0.5 + ${side})`;
        const y = `${J} < 0 ? 0 : ${level(`min(${K}, ${J})`)}`;
        return lead ? { n: 2 * n + 1, xExpr: `i == 0 ? -0.5 : (${x})`, yExpr: `i == 0 ? ${lead} : (${y})` } : { n: 2 * n, xExpr: x, yExpr: y };
    };
    const prefixChart = (c: Col): Json => {
        const { done, J } = gapOf(c);
        const steps = (level: (K: string) => string, lead: string | null) => stepSeries(J, level, lead);
        // Cell j's lowest is read at its comparison (low[j]); before it, the lowest carried in is the one it will use.
        const lowAt = (K: string) => `(${K} < ${J} or ${c('start')} >= 0 or ${done}) ? arrayAt(${c('low')}, ${K}) : ${c('lowest')}`;
        return {
            id: 'prefixes', type: 'chart', origin: [X0 - PITCH / 2, CY, 0], size: [n * PITCH, CH],
            xDomain: [-0.5, n - 0.5], yDomain: [YLO, YHI], grid: false,
            // No numbers along x: the nums row below is the axis, its indices under its cells.
            axes: [{ ticks: n, labelExpr: "''" }, { ticks: 4, title: 'sum' }],
            hlines: [{ y: 0, color: '#7f93aa', width: 1, opacity: 0.6 }],
            series: [
                { label: 'prefix to k', color: VIOLET, width: 4, ...steps(K => `arrayAt(${c('pre')}, ${K})`, '0') },
                { label: 'lowest before k', color: GOLD, width: 4, ...steps(lowAt, null) },
            ],
            // The gap itself is painted by gapBox; this empty set only gives it its row (a filled swatch) in the legend.
            intervals: [{ label: 'prefix − lowest', color: TEAL, opacity: 0.35, countExpr: '0' }],
        };
    };
    /** The gap in prefixChart's cell, painted as a translucent fill from the lowest up (or down) to the prefix: kept
     *  `IN` inside the cell's edges and the two levels so it never covers the violet and gold steps. */
    const gapBox = (c: Col): Json => {
        const { rise, gapLo, gapHi } = gapOf(c);
        const IN = 0.07;
        const a = yAt(gapLo), b = yAt(gapHi), mid = `((${a}) + (${b})) / 2`;
        const y0 = `min(min(${a}, ${b}) + ${IN}, ${mid})`, y1 = `max(max(${a}, ${b}) - ${IN}, ${mid})`;
        const x0 = `${X0} + (${rise}) * ${PITCH} - ${PITCH / 2 - IN}`, x1 = `${X0} + (${rise}) * ${PITCH} + ${PITCH / 2 - IN}`;
        return { id: 'gap', type: 'animated_polygon', color: TEAL, opacity: 0.35, vertices: [[x0, y0, '0.01'], [x1, y0, '0.01'], [x1, y1, '0.01'], [x0, y1, '0.01']] };
    };
    /**
     * Leap 3's chart, the same frame as the prefix chart: the best sum ending at k (violet steps) and the best so far
     * (gold steps) across cells 0..j, and each cell's ending painted from 0, teal above and pink below (a negative
     * one is dropped at the next index).
     */
    const kadaneChart = (c: Col): Json => {
        const done = `(${c('j')} < 0 and ${c('steps')} >= ${n})`, J = `(${done} ? ${n - 1} : ${c('j')})`;
        return {
            id: 'endings', type: 'chart', origin: [X0 - PITCH / 2, CY, 0], size: [n * PITCH, CH],
            xDomain: [-0.5, n - 0.5], yDomain: [YLO, YHI], grid: false,
            axes: [{ ticks: n, labelExpr: "''" }, { ticks: 4, title: 'sum' }],
            hlines: [{ y: 0, color: '#7f93aa', width: 1, opacity: 0.6 }],
            series: [
                { label: 'ending at k', color: VIOLET, width: 4, ...stepSeries(J, K => `arrayAt(${c('end')}, ${K})`, null) },
                { label: 'best so far', color: GOLD, width: 4, ...stepSeries(J, K => `arrayAt(${c('bestAt')}, ${K})`, null) },
            ],
            intervals: [{ label: 'ending ≥ 0', color: TEAL, opacity: 0.35, countExpr: '0' }, { label: 'ending < 0', color: PINK, opacity: 0.35, countExpr: '0' }],
        };
    };
    /** Each drawn cell's ending, painted from 0 to its level (inset so it never covers the steps); none past j. */
    const endingFills = (c: Col): Json[] => {
        const done = `(${c('j')} < 0 and ${c('steps')} >= ${n})`, IN = 0.07;
        return nums.flatMap((_, k): Json[] => {
            const shown = `(${done} or (${c('j')} >= 0 and ${k} <= ${c('j')}))`, e = `arrayAt(${c('end')}, ${k})`;
            const fill = (id: string, color: string, v: string): Json => {
                const a = yAt('0'), b = yAt(`(${shown} ? ${v} : 0)`), mid = `((${a}) + (${b})) / 2`;
                const y0 = `min(min(${a}, ${b}) + ${IN}, ${mid})`, y1 = `max(max(${a}, ${b}) - ${IN}, ${mid})`;
                const x0 = `${xOf(k) - PITCH / 2 + IN}`, x1 = `${xOf(k) + PITCH / 2 - IN}`;
                return { id, type: 'animated_polygon', color, opacity: 0.35, vertices: [[x0, y0, '0.01'], [x1, y0, '0.01'], [x1, y1, '0.01'], [x0, y1, '0.01']] };
            };
            return [fill(`end-up-${k}`, TEAL, `max(${e}, 0)`), fill(`end-down-${k}`, PINK, `min(${e}, 0)`)];
        });
    };
    const numsRow = (rest: Json) => (c: Col) => array('nums', 'nums', [X0, 0.4, 0], c('nums'), rest);
    const window = (c: Col, from: string, to: string) => `${c(from)} >= 0 and idx >= ${c(from)} and idx <= ${c(to)}`;
    const ROW2 = [X0, -1.1, 0], LO = [-4, -4.3, 0], RO = [3.5, -4.3, 0];
    const ILL = maxSubarrayIllustrations(nums);
    const addedRow = (c: Col) => array('added', 'added', ROW2, c('added'), { color: VIOLET, highlightExpr: `arrayAt(${c('added')}, idx) > 0`, colorExpr: `arrayAt(${c('added')}, idx) > 1 ? '${PINK}' : ''` });

    const prep: Part = {
        id: 'prep-subarray-sum', title: 'Prep: the sum of one subarray', description: 'A subarray is a run of neighbours, at least one number long. Its sum is every number from index i to index j, both included.',
        source: SUBARRAY_SUM_SOURCE, file: 'prep/subarray_sum.py', structure: ILL.prep, trace: subarraySumTrace(nums, [[0, 1], [lo, hi], [n - 2, n - 1]]),
        prompt: 'A prep step: one subarray per call. Make sure the learner sees what a subarray is (a run of neighbours, never empty), that both ends are included, and that a sum can be negative. Ask them to predict each call\'s answer first.',
        sections: [section(SUBARRAY_SUM_SOURCE, 'ss-add', 'Add every number from i to j', 'def subarray_sum(', 'total += nums[k]', 'range(i, j + 1) stops before j + 1, so j is included.'),
            section(SUBARRAY_SUM_SOURCE, 'ss-out', 'The sum', 'return total', null, 'It may be negative.')],
        annotations: [doc('subarray_sum', '`subarray_sum(nums, i, j)`: the sum of `nums[i..j]`, both ends included. The versions below find the largest such sum.'), NUMS_DOC,
            doc('i', 'The first index of the subarray.'), doc('j', 'The last index of the subarray.'), doc('total', 'The sum so far.'), doc('k', 'The index being added.'),
            docExpr(SUBARRAY_SUM_SOURCE, 'for k in range(i, j + 1)', 'range(i, j + 1)', '`i, i + 1, …, j`: `j − i + 1` numbers.')],
        elements: c => [
            ...numberBars(c('i'), c('j')),
            numsRow({ highlightExpr: window(c, 'i', 'j'), markers: [marker('i', c('i'), GOLD, `${c('i')} >= 0`), marker('j', c('j'), TEAL, `${c('j')} >= 0`), marker('k', c('k'), PINK, `${c('k')} >= 0`)] })(c),
            label('call', c('callText'), LO), label('total', c('totalText'), LO), label('out', c('outText'), RO),
        ],
    };

    const base: Part = {
        id: 'base', title: 'Base solution: add up every subarray', description: 'For every start i and every end j, add up nums[i..j] from scratch and keep the largest sum. Nothing is kept between subarrays.',
        source: ALL_SUBARRAYS_SOURCE, file: 'v1_all_subarrays.py', structure: ILL.base, trace: allSubarraysTrace(nums),
        prompt: 'The base solution: every (i, j), each added up from 0. It is correct and O(n³). Make sure the learner understands why best starts at nums[0] (a subarray is never empty, and every number may be negative) and, from the "added" row, that the same numbers are added again and again: the subarrays i..j and i..j + 1 share all but one. Ask them to predict how many additions the whole run makes. Do not name running sums, prefix sums or Kadane here: the next step asks the learner to find that.',
        sections: [
            section(ALL_SUBARRAYS_SOURCE, 'as-start', 'Start from a real sum', 'def max_subarray_brute(', 'best = nums[0]', 'Not 0: the answer may be negative.'),
            section(ALL_SUBARRAYS_SOURCE, 'as-pairs', 'Every start, every end', 'for i in range(n)', 'for j in range(i, n)', 'n(n + 1)/2 subarrays.'),
            section(ALL_SUBARRAYS_SOURCE, 'as-sum', 'Add it up from scratch', 'total = 0', 'total += nums[k]', 'j − i + 1 additions, every time.'),
            section(ALL_SUBARRAYS_SOURCE, 'as-keep', 'Keep the largest', 'best = max(best, total)', 'return best', 'The best over every subarray.')],
        annotations: [doc('max_subarray_brute', '`max_subarray_brute(nums)`: every subarray, each added up from scratch. O(n³) time, O(1) space.'), NUMS_DOC, BEST_DOC,
            doc('i', 'The start of the subarray.'), doc('j', 'The end of the subarray.'), doc('k', 'The index being added.'), doc('total', 'The sum of `nums[i..j]`, added up from 0.'),
            docExpr(ALL_SUBARRAYS_SOURCE, 'for k in range(i, j + 1)', 'range(i, j + 1)', 'Every number from `i` to `j`, added again for every `j`: the sum for `j + 1` repeats this one and adds one number more.'),
            docExpr(ALL_SUBARRAYS_SOURCE, 'best = nums[0]', 'nums[0]', 'The sum of the subarray `0..0`. Starting at 0 would be wrong when every number is negative.')],
        elements: c => [
            ...numberBars(c('i'), c('j')),
            numsRow({ highlightExpr: window(c, 'i', 'j'), markers: [marker('i', c('i'), GOLD, `${c('i')} >= 0`), marker('j', c('j'), TEAL, `${c('j')} >= 0`), marker('k', c('k'), PINK, `${c('k')} >= 0`)] })(c),
            // How many times each number was added: pink once it is more than one.
            addedRow(c),
            label('ij', c('ijText'), LO), label('total', c('totalText'), LO), label('best', c('bestText'), RO), label('adds', c('addsText'), RO),
        ],
    };

    const running: Part = {
        id: 'leap-1', title: `Leap 1: ${plan.leaps[0]!.title.toLowerCase()}`, description: 'The sum of i..j + 1 is the sum of i..j plus nums[j + 1]: keep one running total per start. O(n²).',
        source: RUNNING_SOURCE, file: 'v2_running_sums.py', structure: ILL.running, trace: runningTrace(nums), prompt: leapPrompt(plan.leaps[0]!, 1),
        sections: [
            section(RUNNING_SOURCE, 'rs-start', 'Start from a real sum', 'def max_subarray_running(', 'best = nums[0]', 'As before.'),
            section(RUNNING_SOURCE, 'rs-start-i', 'A new running total per start', 'for i in range(n)', 'total = 0', 'The sum of no numbers.'),
            section(RUNNING_SOURCE, 'rs-extend', 'Extend by one number', 'for j in range(i, n)', 'best = max(best, total)', 'After the addition, total is the sum of i..j.'),
            section(RUNNING_SOURCE, 'rs-answer', 'The answer', 'return best', null, 'The best over every subarray, as before.')],
        annotations: [doc('max_subarray_running', '`max_subarray_running(nums)`: one running total per start. O(n²) time, O(1) space.'), NUMS_DOC, BEST_DOC,
            doc('i', 'The start of the subarrays being summed.'), doc('j', 'The end: it moves right, one number at a time.'), doc('total', 'The sum of `nums[i..j]`, kept from the last `j`.'),
            docExpr(RUNNING_SOURCE, 'total += nums[j]', 'total += nums[j]', 'Where the base solution added `j − i + 1` numbers, this adds ONE: the sum of `i..j − 1` is already in `total`.')],
        elements: c => [
            keyLabel(c), ...numberBars(c('i'), c('j')),
            numsRow({ highlightExpr: window(c, 'i', 'j'), markers: [marker('i', c('i'), GOLD, `${c('i')} >= 0`), marker('j', c('j'), TEAL, `${c('j')} >= 0`)] })(c),
            addedRow(c),
            label('ij', c('ijText'), LO), label('total', c('totalText'), LO), label('best', c('bestText'), RO), label('adds', c('addsText'), RO),
        ],
    };

    const prefix: Part = {
        id: 'leap-2', title: `Leap 2: ${plan.leaps[1]!.title.toLowerCase()}`, description: 'The sum of i..j is prefix(j + 1) − prefix(i), so the best start for end j has the lowest prefix before it. One pass carrying prefix and the lowest prefix. O(n).',
        source: LOWEST_PREFIX_SOURCE, file: 'v3_lowest_prefix.py', structure: ILL.prefix, trace: lowestPrefixTrace(nums), prompt: leapPrompt(plan.leaps[1]!, 2),
        sections: [
            section(LOWEST_PREFIX_SOURCE, 'lp-start', 'Start: nothing added, nothing subtracted', 'def max_subarray_prefix(', 'lowest = 0', 'prefix(0) = 0 is the lowest prefix so far.'),
            section(LOWEST_PREFIX_SOURCE, 'lp-pass', 'For each end: prefix, best, then lowest', 'for j in range(n)', 'lowest = min(lowest, prefix)', 'best is compared before lowest takes in the new prefix, so the subarray is never empty.'),
            section(LOWEST_PREFIX_SOURCE, 'lp-answer', 'The answer', 'return best', null, 'The best sum ending at any j.')],
        annotations: [doc('max_subarray_prefix', '`max_subarray_prefix(nums)`: one pass carrying the prefix sum and the lowest prefix. O(n) time, O(1) space.'), NUMS_DOC, BEST_DOC,
            doc('prefix', 'The sum of every number up to the current one: `prefix(j + 1)` once `nums[j]` is added.'), doc('lowest', 'The lowest prefix seen so far, counting the empty one, 0.'), doc('j', 'The end of the subarrays being considered.'),
            docExpr(LOWEST_PREFIX_SOURCE, 'best = max(best, prefix - lowest)', 'prefix - lowest', 'The best sum of a subarray ending at `j`: `prefix(j + 1) − prefix(i)` with the lowest `prefix(i)`, `i ≤ j`.'),
            docExpr(LOWEST_PREFIX_SOURCE, 'lowest = min(lowest, prefix)', 'min(lowest, prefix)', 'After the comparison: this prefix may be subtracted only for later ends.')],
        elements: c => [
            keyLabel(c),
            prefixChart(c), gapBox(c),
            numsRow({ highlightExpr: window(c, 'start', 'j'), markers: [marker('j', c('j'), TEAL, `${c('j')} >= 0`), marker('start', c('start'), GOLD, `${c('start')} >= 0`)] })(c),
            label('j', c('jText'), LO), label('prefix', c('prefixText'), LO), label('lowest', c('lowestText'), RO), label('best', c('bestText'), RO),
        ],
    };

    const kadane: Part = {
        id: 'leap-3', title: `Leap 3: ${plan.leaps[2]!.title.toLowerCase()}`, description: 'The best sum ending at j is nums[j], or nums[j] plus the best ending at j − 1. A negative running sum is dropped. Kadane\'s algorithm: O(n) time, O(1) space.',
        source: KADANE_SOURCE, file: 'v4_kadane.py', structure: ILL.kadane, trace: kadaneTrace(nums), prompt: leapPrompt(plan.leaps[2]!, 3),
        sections: [
            section(KADANE_SOURCE, 'kd-start', 'Start: nothing carried', 'def max_subarray_kadane(', 'ending = 0', 'best is a real sum; ending is 0 before index 0.'),
            section(KADANE_SOURCE, 'kd-step', 'Extend, or start again', 'for j in range(n)', 'best = max(best, ending)', 'A negative sum carried in only lowers nums[j]: start again at j.'),
            section(KADANE_SOURCE, 'kd-answer', 'The answer', 'return best', null, 'The best sum ending at any j.')],
        annotations: [doc('max_subarray_kadane', '`max_subarray_kadane(nums)`: Kadane\'s algorithm, the final version. O(n) time, O(1) space.'), NUMS_DOC, BEST_DOC,
            doc('ending', 'The best sum of a subarray ending at `j`. It equals `prefix − lowest` of the last version.'), doc('j', 'The end of the subarrays being considered.'),
            docExpr(KADANE_SOURCE, 'ending = max(nums[j], ending + nums[j])', 'max(nums[j], ending + nums[j])', '`nums[j]` alone, or the best subarray ending at `j − 1` extended by `nums[j]`. The first wins exactly when `ending` was negative.')],
        elements: c => [
            keyLabel(c), kadaneChart(c), ...endingFills(c),
            numsRow({ highlightExpr: window(c, 'start', 'j'), markers: [marker('j', c('j'), TEAL, `${c('j')} >= 0`), marker('start', c('start'), GOLD, `${c('start')} >= 0`)] })(c),
            // ending at each index so far: pink when negative (the next step drops it).
            array('ends', 'ending', ROW2, c('ends'), { color: VIOLET, highlightExpr: `idx == ${c('j')}`, colorExpr: `arrayAt(${c('ends')}, idx) < 0 ? '${PINK}' : ''` }),
            label('j', c('jText'), LO), label('ending', c('endingText'), LO), label('same', c('sameText'), RO), label('best', c('bestText'), RO),
        ],
    };

    const reflect: Part = {
        id: 'compare', title: 'Compare and reflect', description: 'The base solution and Kadane\'s algorithm on the same numbers, and five questions to answer in your own words.',
        source: KADANE_SOURCE, file: 'final.py', structure: ILL.final, trace: subarrayReflectTrace(nums, tested, AGREEMENT.maxLen, AGREEMENT.maxAbs),
        prompt: 'The closing step. The learner is asked five reflection questions, one per frame; they answer in the chat. For each: let them answer in their own words first, say what is right in it, and fill in what is missing, briefly. The answers: (1) the sum of i..j + 1 is the sum of i..j plus nums[j + 1] (addition is associative), so a running total per start gives each sum with one addition; (2) sum(i..j) = prefix(j + 1) − prefix(i) and prefix(j + 1) is fixed for a fixed end, so the lowest earlier prefix gives the largest sum; lowest is updated after best so that i ≤ j and the subarray is never empty; (3) a negative carried sum lowers anything it is added to, so nums[j] alone is better; the carried sum is prefix(j) − lowest, negative exactly when prefix(j) is below every earlier prefix, a new lowest; (4) a subarray is never empty, and on all-negative input the answer is the largest (least negative) number; starting at 0 would return 0, a sum no subarray has; (5) any of: running sums for repeated range sums; prefix differences for "subarray sum equals k" (with a hash map of prefixes); the lowest-so-far idea in Best Time to Buy and Sell Stock; extend-or-restart in Maximum Product Subarray (keep both the largest and the smallest product). Ask for a concrete other problem.',
        sections: [section(KADANE_SOURCE, 'kd-all', 'The final version', 'def max_subarray_kadane(', 'return best', 'Extend the best sum ending here, or start again; keep the largest.')],
        annotations: [doc('max_subarray_kadane', '`max_subarray_kadane(nums)`: the final version, reached in three leaps from adding up every subarray.'), NUMS_DOC],
        elements: c => [
            ...numberBars(c('bestLo'), c('bestHi')), numsRow({ highlightExpr: window(c, 'bestLo', 'bestHi') })(c),
            label('base', c('baseText'), LO), label('run', c('runText'), LO), label('final', c('finalText'), LO), label('ask', c('askText'), RO),
        ],
    };

    const fmt = (x: number) => (x < 0 ? `−${-x}` : `${x}`);
    return scene(plan, {
        title: `Maximum Subarray (${plan.leaps.length} conceptual leaps)`, description: 'nums is a list of numbers, some negative. Which run of neighbours, at least one long, has the largest sum?',
        markdown: `# Maximum Subarray

${leapDoc(plan)}

**Problem:** \`nums\` is a list of numbers, some of them negative. A **subarray** is a run of neighbours \`nums[i..j]\`, at least one number long. What is the **largest sum** of a subarray?

**Example:** nums = [${nums.map(fmt).join(', ')}] → ${fmt(best)}, from \`nums[${lo}..${hi}]\` = ${nums.slice(lo, hi + 1).map(fmt).join(', ')}. It beats the ${fmt(nums[0]!)} at the front, and it holds a negative number. If every number is negative, the answer is the largest of them.

## How this scene works

As in the other scenes, it starts from a solution that is plainly correct and slow, and each step after it is one conceptual leap.

| Step | Version | Time | Space |
|---|---|---|---|
| Prep | the sum of one subarray | | |
| Base solution | add up every subarray from scratch | O(n³) | O(1) |
| Leap 1 | one running total per start | O(n²) | O(1) |
| Leap 2 | prefix minus the lowest prefix | O(n) | O(1) |
| Leap 3 | Kadane: extend, or start again | O(n) | O(1) |
| Compare and reflect | base against final | | |

Each leap step opens with what to look at in the version you just ran, **the question**, and then the **key points**. Stop on the question and try it yourself first; the tutor gives hints one at a time.

## The base solution

Every subarray is a pair \`i ≤ j\`, and there are n(n + 1)/2 of them. The base solution adds each one up from scratch and keeps the largest. \`best\` starts at \`nums[0]\`, a real sum, and not at 0: a subarray is never empty, so on a list of negative numbers only the answer is negative.

**What the base solution costs.** ${c0.adds} additions for the ${n * (n + 1) / 2} subarrays of ${n} numbers: n(n + 1)(n + 2)/6. Kadane's algorithm takes ${c0.steps} steps.`,
        prompt: `A Progressive Algorithm Optimization scene on Maximum Subarray: ${plan.leaps.length} conceptual leaps from adding up every subarray from scratch (O(n³) time, O(1) space), through a running total per start (O(n²)) and prefix minus the lowest prefix (O(n)), to Kadane's algorithm (O(n) time, O(1) space). The steps are: a prep step, the base solution, one step per leap (each opens with the question and the key points, then runs the improved code), and a closing compare-and-reflect step. The aim is that the learner could have found each improvement: prefer questions to explanations, give hints one level at a time, and separate what was observed on these numbers from what is always true (and why). Follow the instructions of the step on screen.`,
        parts: [prep, base, running, prefix, kadane, reflect], recipes: MAXIMUM_SUBARRAY_RECIPES,
    });
})();
