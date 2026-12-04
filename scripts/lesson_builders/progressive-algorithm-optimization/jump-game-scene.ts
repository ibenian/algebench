// The Jump Game scene of Progressive Algorithm Optimization: from recursion that tries every jump to the farthest
// reach, in three leaps. It comes first in the lesson; its last leap is the fact Jump Game II's layers rest on.
import { JUMP_NUMS, JUMP_NUMS_TRUE, reachable, LANDINGS_SOURCE, landingsTrace, RECURSION_SOURCE, recursionTrace, TABLE_SOURCE, tableTrace,
    GOAL_SOURCE, goalTrace, REACH_SOURCE, reachTrace, jumpGameReflectTrace, jumpGameAgreement, jumpGameCost } from './jump-game.js';
import { jumpGameIllustrations } from './jump-game-illustrations.js';
import { JUMP_GAME } from './jump-game-plan.js';
import { JUMP_GAME_RECIPES } from './jump-game-recipes.js';
import { GOLD, TEAL, PINK, VIOLET, array, doc, docExpr, label, leapDoc, leapPrompt, marker, scene, section } from './kit.js';
import type { Json, Col, Part } from './kit.js';

/** The lists of numbers the reflection step says every version was run on. */
export const JUMP_GAME_AGREEMENT = { maxLen: 6, maxJump: 3 };

// ── Jump Game ──
export const jumpGameOne = (() => {
    const plan = JUMP_GAME, nums = JUMP_NUMS, n = nums.length, answer = reachable(nums).at(-1)!, run = reachable(nums).lastIndexOf(true), c0 = jumpGameCost(nums);
    const tested = jumpGameAgreement(JUMP_GAME_AGREEMENT.maxLen, JUMP_GAME_AGREEMENT.maxJump);
    const NUMS_DOC = doc('nums', '`nums[i]`: the longest jump allowed from index i. Shorter jumps are allowed too; 0 allows none.');
    const keyLabel = (c: Col) => label('key', c('keyText'), [-4, 6.2, 0]);
    // The jumps, as a chart over the nums row: one lane per index i (top to bottom, leaving the top right free for
    // the legend), a bar from i to its farthest
    // landing (pink for a 0: no jump). Its x axis is the indices, lined up with the nums cells below. A bar is drawn
    // gold while `lit(i)` holds (i: the bar's index). A gold upright line can mark a place across all the lanes
    // (goal, or the end of the reachable run).
    const X0 = -4.5, PITCH = 1.35, ROWH = 0.45, LANES = n - 1, CY = 2.45, CH = LANES * ROWH;
    const rect = (x0: string, x1: string, y0: string, y1: string) => [[x0, y0, '0'], [x1, y0, '0'], [x1, y1, '0'], [x0, y1, '0']];
    const farthestOf = (k: number) => Math.min(k + nums[k]!, n - 1);
    const jumps = nums.slice(0, LANES).map((x, k) => ({ k, x }));
    const barSet = (label: string, color: string, ks: { k: number; x: number }[], lit: (i: string) => string): Json => ({
        label, color, opacity: 0.85, thickness: 0.5,
        start: ks.map(({ k }) => k - 0.15), end: ks.map(({ k }) => farthestOf(k) + 0.15), lane: ks.map(({ k }) => LANES - 1 - k),   // index 0 on top: the bars step down to the right
        // Bar i of the set is not index i of nums: each bar asks about its own index.
        highlightExpr: ks.map(({ k }, j) => `(i == ${j} and (${lit(String(k))}))`).join(' or ') || '0',
    });
    const spans = (lit: (i: string) => string): Json[] => [{
        id: 'jumps', type: 'chart', origin: [X0 - PITCH / 2, CY, 0], size: [n * PITCH, CH],
        xDomain: [-0.5, n - 0.5], yDomain: [-0.5, LANES - 0.5], grid: false,
        axes: [{ ticks: n, title: 'lands on index' }, { ticks: LANES, title: 'jump from', labelExpr: `concat('i = ', ${LANES - 1} - value)` }],
        intervals: [
            barSet('i .. i + nums[i]', TEAL, jumps.filter(j => j.x > 0), lit),
            barSet('0: no jump', PINK, jumps.filter(j => j.x === 0), lit),
        ],
    }];
    /** An upright gold line at x (an expression), shown across the chart's lanes while `on` holds. */
    const upright = (id: string, x: string, on: string): Json => ({ id, type: 'animated_polygon', color: GOLD, opacity: 0.9, thickness: 0.3,
        vertices: rect(`${x} - 0.04`, `${x} + 0.04`, `${CY}`, `((${on}) ? ${CY + CH} : ${CY})`) });
    const numsRow = (c: Col, rest: Json) => array('nums', 'nums', [X0, 0.4, 0], c('nums'), rest);
    const ROW2 = [X0, -1.1, 0], ROW3 = [X0, -2.6, 0], LO = [-4, -4.3, 0], RO = [3.5, -4.3, 0], LO3 = [-4, -5, 0], RO3 = [3.5, -5, 0];
    const landingsOf = (c: Col) => `${c('farthest')} >= 0 and idx > ${c('i')} and idx <= ${c('farthest')}`;
    /** The good row: decided entries teal (True) or pink (False); the one being looked up lit. */
    const goodRow = (c: Col, lookup: string) => array('good', 'good', ROW2, c('good'), { color: VIOLET, highlightExpr: lookup,
        colorExpr: `idx >= ${c('done')} ? (arrayAt(${c('good')}, idx) == 1 ? '${TEAL}' : '${PINK}') : ''` });
    const ILL = jumpGameIllustrations(nums);
    const trap = nums.indexOf(0);

    const prep: Part = {
        id: 'prep-landings', title: 'Prep: where one jump can land', description: 'nums[i] is the LONGEST jump from i: one jump lands on any index after i, up to i + nums[i]. A 0 lands nowhere.',
        source: LANDINGS_SOURCE, file: 'prep/landings.py', structure: ILL.prep, trace: landingsTrace(nums, [0, trap, trap + 1]),
        prompt: 'A prep step: one question per call, nothing to solve. Make sure the learner sees that nums[i] is a maximum, so every index from i + 1 to i + nums[i] can be landed on, that min keeps the jump inside the list, and that a 0 allows no move at all. Ask them to predict each call\'s list first.',
        sections: [section(LANDINGS_SOURCE, 'ld-far', 'How far the longest jump goes', 'def landings(', 'farthest = min(', 'The index plus its longest jump, but never past the last index.'),
            section(LANDINGS_SOURCE, 'ld-all', 'Every shorter jump lands too', 'return list(range(', null, 'From i + 1 up to farthest; empty when nums[i] is 0.')],
        annotations: [doc('landings', '`landings(nums, i)`: every index one jump from `i` can land on. The versions below ask this over and over.'), NUMS_DOC,
            doc('i', 'The index the jump starts from.'), doc('farthest', 'The farthest index a jump from `i` lands on, kept inside the list.'), doc('n', 'The number of indices; the last one is `n − 1`.'),
            docExpr(LANDINGS_SOURCE, 'farthest = min(', 'min(i + nums[i], n - 1)', 'The longest jump, `i + nums[i]`, cut back to the last index if it goes past.'),
            docExpr(LANDINGS_SOURCE, 'return list(range(', 'range(i + 1, farthest + 1)', '`i + 1, …, farthest`: one landing per jump length. Empty when `farthest` is `i`.')],
        elements: c => [
            ...spans(k => `${k} == ${c('i')}`),
            numsRow(c, { highlightExpr: landingsOf(c), colorExpr: `idx == ${c('i')} and arrayAt(${c('nums')}, idx) == 0 ? '${PINK}' : ''`,
                markers: [marker('i', c('i'), GOLD, `${c('i')} >= 0`), marker('farthest', c('farthest'), TEAL, `${c('farthest')} > ${c('i')}`)] }),
            label('call', c('callText'), LO), label('far', c('farText'), LO), label('out', c('outText'), RO),
        ],
    };

    const base: Part = {
        id: 'base', title: 'Base solution: recursion', description: 'From index i, try every jump; the end can be reached from i if it can from some landing. Nothing is kept, so the same index is asked about many times.',
        source: RECURSION_SOURCE, file: 'v1_recursion.py', structure: ILL.base, trace: recursionTrace(nums),
        prompt: 'The base solution: recursion with no memo. It is correct and very slow. Make sure the learner understands the rule (the end can be reached from i when it can be reached from some landing of i), what can_reach(nums, i) means and that it depends on i alone, that a True from any landing stops the loop, and, from the "asked" row, that the same index is asked about again and again: here the counts double, 1, 1, 2, 4. Ask them to predict how many times index 3 will be asked about. Do not name memoization, tables or any later version here: the next step asks the learner to find that.',
        sections: [
            section(RECURSION_SOURCE, 'rc-end', 'On the last index: done', 'def can_reach(', 'standing on the last index', 'The end can be reached from the end.'),
            section(RECURSION_SOURCE, 'rc-try', 'Try every landing', 'farthest = min(', 'then on from k to the end', 'Each landing k is asked the same question by a new call; the first True ends the loop.'),
            section(RECURSION_SOURCE, 'rc-none', 'No landing leads on', 'return False', null, 'Handed back to the call that asked, and not kept.'),
            section(RECURSION_SOURCE, 'rc-ask', 'Ask about index 0', 'def can_jump_recursive(', 'return can_reach(nums, 0)', 'We start on index 0.')],
        annotations: [doc('can_reach', '`can_reach(nums, i)`: whether the last index can be reached from index `i`. It remembers nothing between calls.'),
            doc('can_jump_recursive', '`can_jump_recursive(nums)`: whether the last index can be reached from index 0, by recursion. O(2ⁿ) time in the worst case, O(n) space.'), NUMS_DOC,
            doc('i', 'The index asked about.'), doc('k', 'A landing of `i`, asked about in turn.'), doc('farthest', 'The farthest landing of `i`.'), doc('n', 'The number of indices.'),
            docExpr(RECURSION_SOURCE, 'for k in range(i + 1, farthest + 1)', 'range(i + 1, farthest + 1)', 'Every landing of `i`: the list `landings(nums, i)` of the prep step.'),
            docExpr(RECURSION_SOURCE, 'if can_reach(nums, k)', 'can_reach(nums, k)', 'A whole new chain of calls, even when the same `k` was asked about before.')],
        elements: c => [
            ...spans(k => `${k} == ${c('i')}`),
            numsRow(c, { highlightExpr: landingsOf(c), colorExpr: `idx == ${c('i')} and arrayAt(${c('nums')}, idx) == 0 ? '${PINK}' : ''`,
                markers: [marker('i', c('i'), GOLD, `${c('i')} >= 0`), marker('k', c('k'), TEAL, `${c('k')} >= 0`)] }),
            // How many times each index was asked about: pink once it is more than one.
            array('asked', 'asked', ROW2, c('asked'), { color: VIOLET, highlightExpr: `arrayAt(${c('asked')}, idx) > 0`, colorExpr: `arrayAt(${c('asked')}, idx) > 1 ? '${PINK}' : ''` }),
            // The indices of the calls in progress, outermost first.
            array('stack', 'stack', ROW3, c('stack'), { color: '#5aa9ff', showIndices: false, highlightExpr: `idx == arrayCount(${c('stack')}) - 1` }),
            label('call', c('callText'), LO3), label('try', c('tryText'), LO3), label('out', c('outText'), RO3), label('calls', c('callsText'), RO3),
        ],
    };

    const table: Part = {
        id: 'leap-1', title: `Leap 1: ${plan.leaps[0]!.title.toLowerCase()}`, description: 'Only n different answers exist, one per index, and each needs only answers to its right: keep them in good[i], filled from the right. Each call becomes a lookup. O(n²).',
        source: TABLE_SOURCE, file: 'v2_table.py', structure: ILL.table, trace: tableTrace(nums), prompt: leapPrompt(plan.leaps[0]!, 1),
        sections: [
            section(TABLE_SOURCE, 'tb-table', 'The table: good[i]', 'def can_jump_table(', 'good[n - 1] = True', 'One entry per index; the last index is the end.'),
            section(TABLE_SOURCE, 'tb-fill', 'From the right, look up each landing', 'for i in range(n - 2, -1, -1)', 'break', 'The recursion\'s body, with the call replaced by good[k].'),
            section(TABLE_SOURCE, 'tb-answer', 'The answer', 'return good[0]', null, 'The entry for index 0.')],
        annotations: [doc('can_jump_table', '`can_jump_table(nums)`: whether the last index can be reached, by filling a table from the right. O(n²) time, O(n) space.'), NUMS_DOC,
            doc('good', '`good[i]`: True when the end can be reached from index `i`.'), doc('i', 'The index whose entry is being filled.'), doc('k', 'A landing of `i`, looked up.'),
            doc('farthest', 'The farthest landing of `i`.'), doc('n', 'The number of indices.'),
            docExpr(TABLE_SOURCE, 'for i in range(n - 2, -1, -1)', 'range(n - 2, -1, -1)', '`n − 2` down to 0: every landing of `i` is to its right, so it is decided first.'),
            docExpr(TABLE_SOURCE, 'if good[k]', 'good[k]', 'Where the recursion made the call `can_reach(nums, k)`, this reads the stored answer.')],
        elements: c => [
            keyLabel(c), ...spans(k => `${k} == ${c('i')}`),
            numsRow(c, { highlightExpr: landingsOf(c), markers: [marker('i', c('i'), GOLD, `${c('i')} >= 0`), marker('k', c('k'), TEAL, `${c('k')} >= 0`)] }),
            goodRow(c, `idx == ${c('k')}`),
            label('i', c('iText'), LO), label('cmp', c('cmpText'), LO, { highlightExpr: `${c('hit')} == 1` }), label('checks', c('checksText'), RO),
        ],
    };

    const goal: Part = {
        id: 'leap-2', title: `Leap 2: ${plan.leaps[1]!.title.toLowerCase()}`, description: 'If i cannot land on the leftmost good index to its right, it lands on no good index. Keep that index, goal: i is good when i + nums[i] >= goal. O(n) time, O(1) space.',
        source: GOAL_SOURCE, file: 'v3_goal.py', structure: ILL.goal, trace: goalTrace(nums), prompt: leapPrompt(plan.leaps[1]!, 2),
        sections: [
            section(GOAL_SOURCE, 'gl-start', 'goal starts at the end', 'def can_jump_goal(', 'goal = n - 1', 'The end can be reached from the end.'),
            section(GOAL_SOURCE, 'gl-walk', 'From the right: reach goal, become goal', 'for i in range(n - 2, -1, -1)', 'goal = i', 'One comparison per index.'),
            section(GOAL_SOURCE, 'gl-answer', 'The answer', 'return goal == 0', null, 'Index 0 is good exactly when it is the last goal.')],
        annotations: [doc('can_jump_goal', '`can_jump_goal(nums)`: whether the last index can be reached, keeping only the leftmost good index. O(n) time, O(1) space.'), NUMS_DOC,
            doc('goal', 'The leftmost index from which the end can be reached, among those looked at so far.'), doc('i', 'The index being decided.'), doc('n', 'The number of indices.'),
            docExpr(GOAL_SOURCE, 'if i + nums[i] >= goal', 'i + nums[i] >= goal', 'The longest jump from `i` reaches goal, so a jump lands exactly on it. If not, every good index is out of reach too.')],
        elements: c => [
            keyLabel(c), ...spans(k => `${k} == ${c('i')}`), upright('goal-line', `${X0} + ${c('goal')} * ${PITCH}`, `${c('goal')} >= 0`),
            numsRow(c, { highlightExpr: `idx == ${c('goal')}`, colorExpr: `idx == ${c('goal')} ? '${GOLD}' : ''`,
                markers: [marker('i', c('i'), TEAL, `${c('i')} >= 0`), marker('goal', c('goal'), GOLD, `${c('goal')} >= 0`)] }),
            // The table of the last version, drawn only: the code keeps goal alone.
            goodRow(c, `idx == ${c('goal')}`),
            label('i', c('iText'), LO), label('cmp', c('cmpText'), LO, { highlightExpr: `${c('hit')} == 1` }), label('goal', c('goalText'), RO),
        ],
    };

    const reach: Part = {
        id: 'leap-3', title: `Leap 3: ${plan.leaps[2]!.title.toLowerCase()}`, description: 'If i can be reached, so can every index before it: the reachable indices are an unbroken run 0..reach. Walk from the left; i > reach ends the game. O(n) time, O(1) space.',
        source: REACH_SOURCE, file: 'v4_reach.py', structure: ILL.reach, trace: reachTrace(nums), prompt: leapPrompt(plan.leaps[2]!, 3),
        sections: [
            section(REACH_SOURCE, 'rh-start', 'The run starts at index 0', 'def can_jump_reach(', 'reach = 0', 'We start there.'),
            section(REACH_SOURCE, 'rh-walk', 'Past the run? Otherwise stretch it', 'for i in range(n)', 'reach = max(', 'One comparison and one max per index.'),
            section(REACH_SOURCE, 'rh-answer', 'Every index was in the run', 'return True', null, 'The last index included.')],
        annotations: [doc('can_jump_reach', '`can_jump_reach(nums)`: whether the last index can be reached, carrying the end of the reachable run. O(n) time, O(1) space.'), NUMS_DOC,
            doc('reach', 'The farthest index known to be reachable from 0. Every index from 0 to `reach` is reachable.'), doc('i', 'The index being looked at.'), doc('n', 'The number of indices.'),
            docExpr(REACH_SOURCE, 'if i > reach', 'i > reach', 'Past the run: no jump so far lands on `i`, and none lands past it.'),
            docExpr(REACH_SOURCE, 'reach = max(', 'max(reach, i + nums[i])', '`i` is reachable, so its longest jump stretches the run, if it goes farther.')],
        elements: c => [
            keyLabel(c), ...spans(k => `${k} <= ${c('seen')}`), upright('reach-line', `${X0 + PITCH / 2} + ${c('reach')} * ${PITCH}`, `${c('i')} >= 0 or ${c('seen')} >= 0`),
            numsRow(c, { highlightExpr: `idx <= ${c('reach')}`, colorExpr: `idx == ${c('i')} and ${c('hit')} == 1 ? '${PINK}' : ''`,
                markers: [marker('i', c('i'), TEAL, `${c('i')} >= 0`), marker('reach', c('reach'), GOLD)] }),
            label('i', c('iText'), LO), label('cmp', c('cmpText'), LO, { highlightExpr: `${c('hit')} == 1` }), label('reach', c('reachText'), RO),
        ],
    };

    const reflect: Part = {
        id: 'compare', title: 'Compare and reflect', description: 'The recursion and the farthest reach on the same numbers, the same numbers with one changed, and five questions to answer in your own words.',
        source: REACH_SOURCE, file: 'final.py', structure: ILL.final, trace: jumpGameReflectTrace(nums, JUMP_NUMS_TRUE, tested, JUMP_GAME_AGREEMENT.maxLen, JUMP_GAME_AGREEMENT.maxJump),
        prompt: 'The closing step. The learner is asked five reflection questions, one per frame; they answer in the chat. For each: let them answer in their own words first, say what is right in it, and fill in what is missing, briefly. The answers: (1) good[i] depends only on good[k] for the landings k of i, which are all to the right of i, so filling from the right decides every landing first; (2) the inner loop meets the landings from the left, so the first good one is the leftmost good index after i; if i cannot land on that one, every other good index is farther, so it lands on none; and when it can, a shorter jump lands on it exactly; (3) the last jump onto i leaves from some j < i, and a shorter jump from j lands on any index between j and i, so no reachable index has an unreachable one before it; if nums[i] were the ONLY jump allowed, that fails (e.g. [2, 0, 0]: index 2 is reachable, index 1 is not), and every shorter-jump argument in this scene breaks; (4) every jump so far leaves from 0..reach and lands at or before reach, so nothing lands on i, and a jump onto a later index would have to leave from a reachable index too; (5) Jump Game II: the indices reachable in at most k jumps are also an unbroken run, for the same reason, so each layer of its breadth-first search is an interval and the frontier is two numbers, end and reach. Ask them to check that idea on the next scene.',
        sections: [section(REACH_SOURCE, 'rh-all', 'The final version', 'def can_jump_reach(', 'return True', 'Carry the end of the reachable run; stop when i steps past it.')],
        annotations: [doc('can_jump_reach', '`can_jump_reach(nums)`: the final version, reached in three leaps from trying every jump.'), NUMS_DOC],
        elements: c => [
            ...spans(k => `${k} <= ${c('reach')}`), upright('reach-line', `${X0 + PITCH / 2} + ${c('reach')} * ${PITCH}`, '1'),
            numsRow(c, { highlightExpr: `idx <= ${c('reach')}` }),
            // The same numbers with one changed: lit up to their own reach once shown; the changed number gold.
            array('other', 'changed', ROW2, c('other'), { color: VIOLET, highlightExpr: `${c('otherReach')} >= 0 and idx <= ${c('otherReach')}`,
                colorExpr: `idx == ${c('changed')} ? '${GOLD}' : ''` }),
            label('base', c('baseText'), LO), label('mid', c('midText'), LO), label('final', c('finalText'), LO), label('ask', c('askText'), RO),
        ],
    };

    const tf = (b: boolean) => (b ? 'True' : 'False');
    const changed = nums.findIndex((x, k) => x !== JUMP_NUMS_TRUE[k]);
    return scene(plan, {
        title: `Jump Game (${plan.leaps.length} conceptual leaps)`, description: 'nums[i] is the longest jump from index i. Starting on index 0, can the last index be reached?',
        markdown: `# Jump Game

${leapDoc(plan)}

**Problem:** You start on index 0 of \`nums\`. \`nums[i]\` is the **longest** jump allowed from index i: any shorter jump is allowed too, and a 0 allows none. **Can the last index be reached?**

**Example:** nums = [${nums.join(', ')}] → ${tf(answer)}. Indices 0 to ${run} all land no farther than ${run}, and nums[${trap}] is 0: a trap. Change one number, nums[${changed}] = ${JUMP_NUMS_TRUE[changed]}, and index ${changed} jumps over the trap: [${JUMP_NUMS_TRUE.join(', ')}] → ${tf(reachable(JUMP_NUMS_TRUE).at(-1)!)}.

This scene comes first, and Jump Game II follows it: there the last index can always be reached, and the question is how few jumps it takes. The last leap here, **the indices reachable from 0 are an unbroken run**, is the same fact Jump Game II's third leap rests on: each of its layers is an unbroken run.

## How this scene works

As in the other scenes, it starts from a solution that is plainly correct and slow, and each step after it is one conceptual leap.

| Step | Version | Time | Space |
|---|---|---|---|
| Prep | where one jump can land | | |
| Base solution | recursion: try every jump | O(2ⁿ) | O(n) |
| Leap 1 | a table of good indices, filled from the right | O(n²) | O(n) |
| Leap 2 | the leftmost good index, goal | O(n) | O(1) |
| Leap 3 | the farthest reach, from the left | O(n) | O(1) |
| Compare and reflect | base against final | | |

Each leap step opens with what to look at in the version you just ran, **the question**, and then the **key points**. Stop on the question and try it yourself first; the tutor gives hints one at a time.

The chart above \`nums\` shows the jumps: one lane per index i, its bar running from i to its farthest landing over the same indices as the cells below (a pink square for a 0: no jump). A bar turns gold while its index is the one being worked on. A gold upright line marks \`goal\` in leap 2 and the end of the reachable run in leap 3. In the \`good\` row, 1 stands for True and 0 for False.

## The base solution

From index i, the end can be reached if i is the last index, or if it can be reached from some landing of i. The recursion \`can_reach(nums, i)\` tries every landing in turn and asks the same question of it, stopping at the first True. Nothing is kept, so an index is asked about once for every way of landing on it.

**What the base solution costs.** ${c0.calls} calls for ${n} indices: before the trap the counts double, 1, 1, 2, 4. When the answer is False every path is tried, so in the worst case the calls double with each index: O(2ⁿ) time, and O(n) space for the calls in progress. The farthest reach takes ${c0.steps} steps here, stopping at the first index it cannot reach.`,
        prompt: `A Progressive Algorithm Optimization scene on Jump Game: ${plan.leaps.length} conceptual leaps from recursion that tries every jump (O(2ⁿ) time, O(n) space), through a table of good indices filled from the right (O(n²)) and the leftmost good index (O(n), O(1)), to the farthest reach from the left (O(n) time, O(1) space), which rests on the indices reachable from 0 forming an unbroken run. That fact is also what Jump Game II, the next scene, rests on. The steps are: a prep step, the base solution, one step per leap (each opens with the question and the key points, then runs the improved code), and a closing compare-and-reflect step. The aim is that the learner could have found each improvement: prefer questions to explanations, give hints one level at a time, and separate what was observed on these numbers from what is always true (and why). Follow the instructions of the step on screen.`,
        parts: [prep, base, table, goal, reach, reflect], recipes: JUMP_GAME_RECIPES,
    });
})();
