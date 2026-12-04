// The Longest Increasing Subsequence scene of Progressive Algorithm Optimization: from recursion to a binary search over
// the smallest ends, in three leaps.
import { NUMS, endingAt, tailsAfter, firstMixed, CAN_EXTEND_SOURCE, canExtendTrace, RECURSION_SOURCE, recursionTrace, DP_SOURCE, dpTrace, SCAN_SOURCE, scanTrace,
    BINARY_SOURCE, binaryTrace, lisReflectTrace, lisAgreement, lisCost } from './lis.js';
import { lisIllustrations } from './lis-illustrations.js';
import { LONGEST_INCREASING_SUBSEQUENCE } from './lis-plan.js';
import { LONGEST_INCREASING_SUBSEQUENCE_RECIPES } from './lis-recipes.js';
import { GOLD, TEAL, PINK, VIOLET, array, doc, docExpr, label, leapDoc, leapPrompt, marker, scene, section } from './kit.js';
import type { Json, Col, Part } from './kit.js';

// ── Longest Increasing Subsequence ──
export const lis = (() => {
    const plan = LONGEST_INCREASING_SUBSEQUENCE, n = NUMS.length, d = endingAt(NUMS), answer = Math.max(...d), c0 = lisCost(NUMS), tested = lisAgreement(6, 3);
    const seen = tailsAfter(NUMS), mixed = firstMixed(NUMS);
    const NUMS_DOC = doc('nums', '`nums`: the list. A subsequence keeps some of its numbers, in their order.');
    const TAILS_DOC = doc('tails', '`tails[k]`: the smallest end of any increasing subsequence of length k + 1 found so far. Its length is the longest length found.');
    const keyLabel = (c: Col) => label('key', c('keyText'), [-4, 6.2, 0]);
    // The numbers as bars above the nums row, one column per index, and coloured outlines over the bar at a given index.
    const X0 = -4.5, PITCH = 1.35, HALF = 0.525, FLOOR = 1.7, UNIT = 0.42, DEPTH = 0.22, RED = '#e0685f';
    const bars: Json[] = NUMS.map((v, k) => {
        const x = X0 + k * PITCH, top = FLOOR + v * UNIT;
        return { id: `bar-${k}`, type: 'animated_polygon', vertices: [[`${x - HALF}`, `${FLOOR}`, '0'], [`${x + HALF}`, `${FLOOR}`, '0'], [`${x + HALF}`, `${top}`, '0'], [`${x - HALF}`, `${top}`, '0']], color: '#6b7787', opacity: 0.95, thickness: DEPTH };
    });
    /** A bar in `color` over the bar at index `at` (hidden while at < 0). */
    const pick = (c: Col, id: string, at: string, color: string): Json => {
        const x0 = `(${at} >= 0 ? ${X0 - HALF - 0.08} + ${at} * ${PITCH} : 0)`, x1 = `(${at} >= 0 ? ${X0 + HALF + 0.08} + ${at} * ${PITCH} : 0)`;
        const y1 = `${FLOOR} + arrayAt(${c('nums')}, max(${at}, 0)) * ${UNIT} + 0.08`;
        return { id, type: 'animated_polygon', vertices: [[x0, `${FLOOR}`, '0'], [x1, `${FLOOR}`, '0'], [x1, y1, '0'], [x0, y1, '0']], color, opacity: 0.9, thickness: 0.32 };
    };
    const at = (c: Col, i: string) => `arrayAt(${c('nums')}, max(${i}, 0))`;
    /** The earlier numbers nums[i] can follow (lit), for the base and the table. */
    const smallerBefore = (c: Col) => `${c('i')} >= 0 and idx < ${c('i')} and arrayAt(${c('nums')}, idx) < ${at(c, c('i'))}`;
    const ROW1 = [X0, 0.4, 0], ROW2 = [X0, -1.1, 0], ROW3 = [X0, -2.6, 0], LO = [-4, -5, 0], RO = [3.5, -5, 0];
    const ILL = lisIllustrations(NUMS);

    const prep: Part = {
        id: 'prep-can-extend', title: 'Prep: can nums[i] come right after nums[j]', description: 'nums[i] can follow nums[j] in an increasing subsequence when j comes first and nums[j] < nums[i], strictly.',
        source: CAN_EXTEND_SOURCE, file: 'prep/can_extend.py', structure: ILL.prep, trace: canExtendTrace(NUMS, [[1, 3], [2, 4], [4, 2]]),
        prompt: 'A prep step: one decision per call, nothing to search. Make sure the learner sees both halves of the rule: a subsequence keeps the order of the list (so j must come before i), and it is strictly increasing (so an equal value does not count). Ask them to predict each call\'s answer first; the third call is a trap where the values would do but the order does not.',
        sections: [section(CAN_EXTEND_SOURCE, 'ce-order', 'The order: j first', 'def can_extend(', 'later = j < i', 'A subsequence cannot reorder the list.'),
            section(CAN_EXTEND_SOURCE, 'ce-larger', 'Strictly larger', 'return later and nums[j] < nums[i]', null, 'Each number must be larger than the one before it; equal is not enough.')],
        annotations: [doc('can_extend', '`can_extend(nums, j, i)`: whether `nums[i]` can come straight after `nums[j]` in an increasing subsequence. One decision; every version below makes it many times.'), NUMS_DOC,
            doc('later', 'Whether index `i` comes after index `j`.'),
            docExpr(CAN_EXTEND_SOURCE, 'return later and nums[j] < nums[i]', 'nums[j] < nums[i]', 'Strict: in [2, 2] the longest increasing subsequence has one number, not two.')],
        elements: c => [
            ...bars, pick(c, 'i-bar', c('i'), GOLD), pick(c, 'j-bar', c('j'), PINK),
            array('nums', 'nums', ROW1, c('nums'), { colorExpr: `idx == ${c('i')} ? (${c('ok')} == 1 ? '${TEAL}' : (${c('ok')} == 0 ? '${RED}' : '')) : ''`,
                markers: [marker('j', c('j'), PINK, `${c('j')} >= 0`), marker('i', c('i'), GOLD, `${c('i')} >= 0`)] }),
            label('call', c('callText'), LO), label('later', c('laterText'), LO, { highlightExpr: `${c('later')} == 0` }), label('out', c('outText'), RO, { highlightExpr: `${c('ok')} >= 0` }),
        ],
    };

    const base: Part = {
        id: 'base', title: 'Base solution: recursion', description: 'Every increasing subsequence ends somewhere. The longest ending at i is nums[i] alone, or nums[i] after the longest ending at an earlier, smaller number: a call for each. Nothing is kept, so the same questions come back.',
        source: RECURSION_SOURCE, file: 'v1_recursion.py', structure: ILL.base, trace: recursionTrace(NUMS),
        prompt: 'The base solution: recursion with nothing kept. It is correct and very slow. Make sure the learner understands why it is right (every increasing subsequence ends at some index, and the one ending at i either is nums[i] alone or extends one ending at an earlier, smaller number), what ending_at(nums, i) means (it depends on i alone), and, from the "asked" row, that the same index is asked about again and again. Ask them to predict how many times index 1 will be asked about. Do not name memoization, tables or any later idea here: the next step asks the learner to find that.',
        sections: [
            section(RECURSION_SOURCE, 'rc-alone', 'nums[i] on its own', 'def ending_at(', 'best = 1', 'A single number is an increasing subsequence of length 1.'),
            section(RECURSION_SOURCE, 'rc-each', 'Ask about every earlier, smaller number', 'for j in range(i)', 'best = max(best, ending_at(nums, j) + 1)', 'Each j with nums[j] < nums[i] offers the longest ending at j, plus nums[i]: a whole new call.'),
            section(RECURSION_SOURCE, 'rc-return', 'Hand back the longest', 'return best', null, 'Handed back to the caller, and not kept.'),
            section(RECURSION_SOURCE, 'rc-all', 'Try every end', 'def lis_recursive(', 'return longest', 'The longest subsequence ends at some index: ask about each one and keep the largest.')],
        annotations: [doc('ending_at', '`ending_at(nums, i)`: the length of the longest increasing subsequence that ends at index `i`. It remembers nothing between calls.'),
            doc('lis_recursive', '`lis_recursive(nums)`: the longest increasing subsequence, by recursion. O(2ⁿ) time in the worst case, O(n) space.'), NUMS_DOC,
            doc('i', 'The index the subsequence must end at.'), doc('j', 'An earlier index whose subsequence `nums[i]` might extend.'), doc('best', 'The longest ending at `i` found so far, in this call.'), doc('longest', 'The longest found over all the ends tried so far.'),
            docExpr(RECURSION_SOURCE, 'if nums[j] < nums[i]', 'nums[j] < nums[i]', 'The prep\'s rule: `j` comes first (it runs over `range(i)`), and `nums[i]` is strictly larger.'),
            docExpr(RECURSION_SOURCE, 'best = max(best, ending_at(', 'ending_at(nums, j) + 1', 'The longest ending at `j`, worked out by a whole new chain of calls even when it was worked out before, plus `nums[i]` itself.')],
        elements: c => [
            ...bars, pick(c, 'i-bar', c('i'), GOLD), pick(c, 'j-bar', c('j'), PINK),
            array('nums', 'nums', ROW1, c('nums'), { highlightExpr: smallerBefore(c), colorExpr: `idx == ${c('j')} ? (${c('hit')} == 1 ? '${TEAL}' : (${c('hit')} == 0 ? '${RED}' : '')) : ''`,
                markers: [marker('j', c('j'), PINK, `${c('j')} >= 0`), marker('i', c('i'), GOLD, `${c('i')} >= 0`)] }),
            // How many times the longest ending at each index was asked for: pink once it is more than one.
            array('asked', 'asked', ROW2, c('asked'), { color: VIOLET, highlightExpr: `arrayAt(${c('asked')}, idx) > 0`, colorExpr: `arrayAt(${c('asked')}, idx) > 1 ? '${PINK}' : ''` }),
            label('call', c('callText'), LO), label('cmp', c('cmpText'), LO, { highlightExpr: `${c('hit')} == 1` }), label('best', c('bestText'), LO),
            label('calls', c('callsText'), RO), label('longest', c('longestText'), RO),
        ],
    };

    const table: Part = {
        id: 'leap-1', title: `Leap 1: ${plan.leaps[0]!.title.toLowerCase()}`, description: 'The longest ending at j depends on j alone: keep it in dp[j], filled from left to right, and each call becomes a lookup. O(n²).',
        source: DP_SOURCE, file: 'v2_table.py', structure: ILL.table, trace: dpTrace(NUMS), prompt: leapPrompt(plan.leaps[0]!, 1),
        sections: [
            section(DP_SOURCE, 'dp-table', 'The table: dp[i] = the longest ending at i', 'def lis_table(', 'dp = [1] * n', 'One entry per index; each number alone has length 1.'),
            section(DP_SOURCE, 'dp-each', 'For each index, look back at the smaller numbers', 'for i in range(n)', 'best = max(best, dp[j] + 1)', 'The recursion\'s body, with the call ending_at(nums, j) made the lookup dp[j].'),
            section(DP_SOURCE, 'dp-store', 'Keep it', 'dp[i] = best', null, 'Final: no later index changes it.'),
            section(DP_SOURCE, 'dp-answer', 'The answer: the largest entry', 'return max(dp, default=0)', null, 'The longest subsequence ends somewhere; an empty list has none.')],
        annotations: [doc('lis_table', '`lis_table(nums)`: the longest increasing subsequence, by filling a table. O(n²) time, O(n) space.'), NUMS_DOC,
            doc('dp', '`dp[i]`: the length of the longest increasing subsequence ending at index i.'), doc('i', 'The index whose entry is being filled.'), doc('j', 'An earlier index.'), doc('best', 'The longest ending at `i` found so far.'),
            docExpr(DP_SOURCE, 'best = max(best, dp[j] + 1)', 'dp[j] + 1', 'Where the recursion made the call `ending_at(nums, j)`, this reads the stored answer.'),
            docExpr(DP_SOURCE, 'return max(dp, default=0)', 'max(dp, default=0)', 'The longest of all ends at some index, so it is the largest entry. `default=0` covers an empty list.')],
        elements: c => [
            keyLabel(c), ...bars, pick(c, 'i-bar', c('i'), GOLD), pick(c, 'j-bar', c('j'), PINK),
            array('nums', 'nums', ROW1, c('nums'), { highlightExpr: smallerBefore(c), markers: [marker('j', c('j'), PINK, `${c('j')} >= 0`), marker('i', c('i'), GOLD, `${c('i')} >= 0`)] }),
            // Lit in dp: the final entries. Teal: the entry just read.
            array('dp', 'dp', ROW2, c('dp'), { color: VIOLET, highlightExpr: `idx < ${c('done')}`, colorExpr: `idx == ${c('j')} and ${c('hit')} == 1 ? '${TEAL}' : ''`,
                markers: [marker('i', c('i'), GOLD, `${c('i')} >= 0`)] }),
            label('i', c('iText'), LO), label('cmp', c('cmpText'), LO, { highlightExpr: `${c('hit')} == 1` }), label('best', c('bestText'), LO), label('checks', c('checksText'), RO),
        ],
    };

    const tailsRow = (c: Col, rest: Json) => array('tails', 'tails', ROW3, c('tails'), { color: VIOLET, ...rest });
    const placed = (c: Col) => array('nums', 'nums', ROW1, c('nums'), { highlightExpr: `idx <= ${c('i')}`, colorExpr: `idx == ${c('i')} ? '${GOLD}' : ''`, markers: [marker('x', c('i'), GOLD, `${c('i')} >= 0`)] });

    const scan: Part = {
        id: 'leap-2', title: `Leap 2: ${plan.leaps[1]!.title.toLowerCase()}`, description: 'A smaller end is never worse than a larger one of the same length: keep tails[k], the smallest end of length k + 1, and place each number after a scan of the tails. O(n·L).',
        source: SCAN_SOURCE, file: 'v3_tails_scan.py', structure: ILL.scan, trace: scanTrace(NUMS), prompt: leapPrompt(plan.leaps[1]!, 2),
        sections: [
            section(SCAN_SOURCE, 'ts-start', 'One number per length', 'def lis_tails(', 'tails = []', 'tails[k] is the smallest end of length k + 1; none yet.'),
            section(SCAN_SOURCE, 'ts-scan', 'Scan for the tails below x', 'for x in nums', 'k = t + 1', 'k ends just after the last tail smaller than x: the length x reaches, less one.'),
            section(SCAN_SOURCE, 'ts-place', 'A new length, or a smaller end', 'if k == len(tails)', 'tails[k] = min(tails[k], x)', 'x either makes the longest subsequence longer, or keeps the smaller end for its length.'),
            section(SCAN_SOURCE, 'ts-answer', 'The answer', 'return len(tails)', null, 'One entry per length found.')],
        annotations: [doc('lis_tails', '`lis_tails(nums)`: the smallest end for each length, found by a scan. O(n·L) time for an answer L, O(L) space.'), NUMS_DOC, TAILS_DOC,
            doc('x', 'The number being placed.'), doc('k', 'Where `x` goes: the length of the subsequence it ends, less one.'), doc('t', 'A tail being compared with `x`.'),
            docExpr(SCAN_SOURCE, 'k = t + 1', 't + 1', '`x` extends the subsequence of length `t + 1`, making length `t + 2`: index `t + 1` in `tails`. The scan keeps the last such `t`.'),
            docExpr(SCAN_SOURCE, 'tails[k] = min(tails[k], x)', 'min(tails[k], x)', 'Keep the smaller end. Only this one length can change: every shorter length already ends below `x`.')],
        elements: c => [
            keyLabel(c), ...bars, pick(c, 'x-bar', c('i'), GOLD), placed(c),
            // Teal: a tail below x; pink: one that is not; gold: the cell x was just put in.
            tailsRow(c, { highlightExpr: `idx < ${c('k')}`, colorExpr: `idx == ${c('t')} ? (${c('hit')} == 1 ? '${TEAL}' : '${PINK}') : (idx == ${c('k')} and ${c('act')} >= 0 ? '${GOLD}' : '')`,
                markers: [marker('t', c('t'), PINK, `${c('t')} >= 0`), marker('k', c('k'), GOLD, `${c('t')} < 0 and ${c('k')} >= 0 and ${c('k')} < arrayCount(${c('tails')})`)] }),
            label('x', c('xText'), LO), label('cmp', c('cmpText'), LO, { highlightExpr: `${c('hit')} == 1` }), label('act', c('actText'), LO), label('compares', c('comparesText'), RO),
        ],
    };

    const binary: Part = {
        id: 'leap-3', title: `Leap 3: ${plan.leaps[2]!.title.toLowerCase()}`, description: 'tails is always in increasing order, so the place for x, the first tail ≥ x, is found by binary search. O(n log n).',
        source: BINARY_SOURCE, file: 'v4_binary_search.py', structure: ILL.binary, trace: binaryTrace(NUMS), prompt: leapPrompt(plan.leaps[2]!, 3),
        sections: [
            section(BINARY_SOURCE, 'bs-start', 'One number per length', 'def lis_binary_search(', 'tails = []', 'As before.'),
            section(BINARY_SOURCE, 'bs-search', 'Binary search for the first tail ≥ x', 'for x in nums', 'k = lo', 'lo..hi always holds the place; each probe halves it. bisect_left(tails, x) does the same.'),
            section(BINARY_SOURCE, 'bs-place', 'A new length, or a smaller end', 'if k == len(tails)', 'tails[k] = x', 'The tail at k is ≥ x already, so no min is needed.'),
            section(BINARY_SOURCE, 'bs-answer', 'The answer', 'return len(tails)', null, 'The length of tails; tails itself need not be a subsequence.')],
        annotations: [doc('lis_binary_search', '`lis_binary_search(nums)`: the final version. O(n log n) time, O(n) space.'), NUMS_DOC, TAILS_DOC,
            doc('x', 'The number being placed.'), doc('lo', 'Every tail before `lo` is below `x`.'), doc('hi', 'Every tail from `hi` on is ≥ `x`.'), doc('mid', 'The tail probed: the middle of `lo..hi`.'),
            doc('k', 'Where `x` goes: the first tail ≥ `x`, or the end of `tails`.'),
            docExpr(BINARY_SOURCE, 'while lo < hi', 'lo < hi', 'Binary search works because `tails` is strictly increasing: the tails below `x` come first.'),
            docExpr(BINARY_SOURCE, 'k = lo', 'lo', 'Where the scan\'s `k` ended: just after the last tail below `x`. In Python this whole loop is `bisect_left(tails, x)`.')],
        elements: c => [
            keyLabel(c), ...bars, pick(c, 'x-bar', c('i'), GOLD), placed(c),
            // Lit: lo..hi, where the place for x can still be. Gold: the cell x was just put in.
            tailsRow(c, { highlightExpr: `${c('lo')} >= 0 and idx >= ${c('lo')} and idx < ${c('hi')}`, colorExpr: `idx == ${c('mid')} ? '${PINK}' : (${c('act')} >= 0 and idx == ${c('lo')} ? '${GOLD}' : '')`,
                markers: [marker('lo', c('lo'), TEAL, `${c('lo')} >= 0 and ${c('lo')} < arrayCount(${c('tails')})`), marker('hi', c('hi'), VIOLET, `${c('hi')} >= 0 and ${c('hi')} < arrayCount(${c('tails')}) and ${c('act')} < 0`),
                    marker('mid', c('mid'), PINK, `${c('mid')} >= 0`)] }),
            label('x', c('xText'), LO), label('range', c('rangeText'), LO), label('cmp', c('cmpText'), LO), label('act', c('actText'), RO), label('probes', c('probesText'), RO),
        ],
    };

    const reflect: Part = {
        id: 'compare', title: 'Compare and reflect', description: 'The base solution and the final version on the same numbers, and five questions to answer in your own words.',
        source: BINARY_SOURCE, file: 'final.py', structure: ILL.final, trace: lisReflectTrace(NUMS, tested),
        prompt: 'The closing step. The learner is asked five reflection questions, one per frame; they answer in the chat. For each: let them answer in their own words first, say what is right in it, and fill in what is missing, briefly. The answers: (1) the longest ending at j depends on j alone, so there are n answers and each can be kept once it is worked out; (2) whatever can follow the larger end can follow the smaller one, so a smaller end of the same length is never worse (here 5 and 4 both end length 3, and 6 can follow either); (3) the subsequence ending at tails[k + 1], without its last number, has length k + 1 and a smaller end, so tails[k] < tails[k + 1]; (4) tails[k] only records the best end for length k + 1, each from a possibly different subsequence; a subsequence of every length up to len(tails) exists, so the length is right, but to print one you need to keep, for each number, the one before it; (5) any of: keeping one answer per subproblem (dynamic programming), keeping only the best candidate per size (dominance), binary search on a list kept sorted by construction (Russian Doll Envelopes, Patience sorting, the longest chain of pairs). Ask for a concrete other problem.',
        sections: [section(BINARY_SOURCE, 'bs-all', 'The final version', 'def lis_binary_search(', 'return len(tails)', 'The smallest end per length, placed by binary search.')],
        annotations: [doc('lis_binary_search', '`lis_binary_search(nums)`: the final version, reached in three leaps from the recursion.'), NUMS_DOC, TAILS_DOC],
        elements: c => [
            ...bars, array('nums', 'nums', ROW1, c('nums'), {}),
            array('dp', 'dp', ROW2, c('dp'), { color: VIOLET, highlightExpr: `arrayAt(${c('dp')}, idx) == ${answer}` }),
            array('tails', 'tails', ROW3, c('tails'), { color: VIOLET }),
            label('rec', c('recText'), LO), label('table', c('tableText'), LO), label('scan', c('scanText'), LO), label('bs', c('bsText'), LO), label('ask', c('askText'), RO),
        ],
    };

    return scene(plan, {
        title: `Longest Increasing Subsequence (${plan.leaps.length} conceptual leaps)`, description: 'How many numbers has the longest strictly increasing subsequence of a list?',
        markdown: `# Longest Increasing Subsequence

${leapDoc(plan)}

**Problem:** a **subsequence** of \`nums\` keeps some of its numbers, in their order, and drops the rest. How many numbers has the longest one that is **strictly increasing** (each number larger than the one before)? An empty list has 0.

**Example:** nums = [${NUMS.join(', ')}] → ${answer} (for example ${(() => { const out: number[] = []; for (let i = d.indexOf(answer), w = answer; i >= 0 && w > 0; i--) if (d[i] === w && (!out.length || NUMS[i]! < out[0]!)) { out.unshift(NUMS[i]!); w--; } return out.join(', '); })()}).

## How this scene works

As in the other scenes, it starts from a solution that is plainly correct and slow, and each step after it is one conceptual leap.

| Step | Version | Time | Space |
|---|---|---|---|
| Prep | one decision: can nums[i] come right after nums[j] | | |
| Base solution | recursion: the longest ending at each index | O(2ⁿ) | O(n) |
| Leap 1 | a table of the longest ending at each index | O(n²) | O(n) |
| Leap 2 | the smallest end for each length, by a scan | O(n·L) | O(L) |
| Leap 3 | the smallest end for each length, by binary search | O(n log n) | O(n) |
| Compare and reflect | base against final | | |

L is the answer, the length of the longest increasing subsequence. Each leap step opens with what to look at in the version you just ran, **the question**, and then the **key points**. Stop on the question and try it yourself first; the tutor gives hints one at a time.

## The rule

\`nums[i]\` can come right after \`nums[j]\` when \`j < i\` and \`nums[j] < nums[i]\`, strictly: [2, 2] has a longest increasing subsequence of 1. Every increasing subsequence ends at some index, so the base solution asks, for each index i, for the longest one **ending at i**: \`nums[i]\` alone, or \`nums[i]\` after the longest one ending at an earlier, smaller number.

**What the base solution costs.** ${c0.calls} calls for ${n} numbers. The table makes ${c0.checks} checks, the scan of tails ${c0.compares} compares, and the binary search ${c0.probes} probes.${mixed >= 0 ? ` Watch tails after ${NUMS[mixed]}: it is [${seen[mixed]!.join(', ')}], which is not a subsequence of the list, yet its length is right.` : ''}`,
        prompt: `A Progressive Algorithm Optimization scene on Longest Increasing Subsequence (strictly increasing): ${plan.leaps.length} conceptual leaps from recursion on the longest subsequence ending at each index (O(2ⁿ) time), through a table of those answers (O(n²) time, O(n) space) and a list of the smallest end for each length kept by a scan (O(n·L)), to a binary search over that sorted list (O(n log n) time, O(n) space). The steps are: a prep step, the base solution, one step per leap (each opens with the question and the key points, then runs the improved code), and a closing compare-and-reflect step. The aim is that the learner could have found each improvement: prefer questions to explanations, give hints one level at a time, and separate what was observed on these numbers from what is always true (and why). Follow the instructions of the step on screen.`,
        parts: [prep, base, table, scan, binary, reflect], recipes: LONGEST_INCREASING_SUBSEQUENCE_RECIPES,
    });
})();
