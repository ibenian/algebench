// The code derivations of the Jump Game scene (docs/code-derivations.md): one per leap of its plan, from each version's
// function to the next version's, offered from the code in hand by Type along. A leap step takes its insight,
// reasoning and check from the plan, so the derivation and the step's own frames say the same thing. Every step with
// `code` is the whole function after that step, and each one gives the right answers (jump-game.test.ts runs them).
import type { Leap, Plan } from './plan.js';
import { leapOf, step } from './derivations.js';

type Json = Record<string, unknown>;

// ── The states between two versions: each is the whole function after its step. ──

/** The table with no break: every landing is checked, though the first good one already decides. */
const TABLE_NO_BREAK = `def can_jump_table(nums):
    n = len(nums)
    good = [False] * n  # good[i]: the end can be reached from index i
    good[n - 1] = True  # the last index is the end
    for i in range(n - 2, -1, -1):  # from the right: every landing is decided first
        farthest = min(i + nums[i], n - 1)
        for k in range(i + 1, farthest + 1):
            if good[k]:
                good[i] = True  # a jump to k, then on to the end
    return good[0]  # the question was about index 0`;

/** The table kept, but decided by goal: the leftmost good index so far is the first good landing of every break. */
const TABLE_WITH_GOAL = `def can_jump_goal(nums):
    n = len(nums)
    good = [False] * n  # still filled, but only goal is read
    good[n - 1] = True
    goal = n - 1  # the leftmost index known to reach the end
    for i in range(n - 2, -1, -1):
        if i + nums[i] >= goal:  # the longest jump from i reaches goal
            good[i] = True
            goal = i
    return good[0]`;

/** The forward run with no early exit: an index past reach is skipped, and the answer read at the end. */
const REACH_NO_EXIT = `def can_jump_reach(nums):
    n = len(nums)
    reach = 0  # the farthest index known to be reachable from 0
    for i in range(n):
        if i <= reach:  # i is in the run, so its jumps count
            reach = max(reach, i + nums[i])
    return reach >= n - 1`;

/** The states above, by name: what jump-game.test.ts runs against the versions. */
export const JUMP_GAME_STATES = { TABLE_NO_BREAK, TABLE_WITH_GOAL, REACH_NO_EXIT };

/**
 * The scene's derivations. `file(part)` is the code file id of a step (`base`, `leap-1`, …), `idea(leap)` the
 * Knowledge Graph id of a leap's idea.
 */
export function jumpGameDerivations(plan: Plan, file: (part: string) => string, idea: (leap: Leap) => string): Json[] {
    const [toTable, toGoal, toReach] = plan.leaps as [Leap, Leap, Leap];
    const VERSION_FN: Record<string, string> = { base: 'can_reach', 'leap-1': 'can_jump_table', 'leap-2': 'can_jump_goal', 'leap-3': 'can_jump_reach' };
    const fn = (part: string) => ({ file: file(part), function: VERSION_FN[part]! });
    return [
        {
            id: 'jump-game-recursion-to-table', title: 'Answer each question once: a table of good indices', from: fn('base'), to: fn('leap-1'), intent: 'optimize',
            description: `The recursion asks whether the end can be reached from the same index again and again. Keeping each answer in good[i], filled from the right, turns every repeated call into a lookup. ${toTable.complexity}`,
            concepts: [idea(toTable), 'dsa.recursion', 'dsa.dynamic-programming'],
            steps: [
                step('count-the-answers', 'Count the different questions', 'Look at the asked row of the recursion: the same index is asked about many times. How many different answers are there in all?',
                    { leap: leapOf(plan, toTable, 'base', 'the asked row: how many times each index was asked about') }),
                step('fill-from-the-right', 'Keep each answer in good[i], filled from the right', 'Rename the function can_jump_table(nums). good[n − 1] is True: the last index is the end. Take i from n − 2 down to 0; the call can_reach(nums, k) becomes the lookup good[k], already decided because k > i, and a True answer goes into good[i] instead of being returned. The question was about index 0: return good[0].',
                    { code: TABLE_NO_BREAK }),
                step('break-at-first-good', 'Stop at the first good landing', 'One good landing decides good[i]: the landings after it cannot change it. Break out of the inner loop there, as the recursion returned on its first True.'),
            ],
        },
        {
            id: 'jump-game-table-to-goal', title: 'Keep only the leftmost good index', from: fn('leap-1'), to: fn('leap-2'), intent: 'optimize',
            description: `Every break in the table stops at the same kind of index: the nearest good one to the right of i. That one number, goal, decides each entry with a single comparison, and the table is never read again. ${toGoal.complexity}`,
            concepts: [idea(toGoal), 'dsa.dynamic-programming', 'dsa.greedy'],
            steps: [
                step('where-the-breaks-stop', 'See where each break stops', 'Look at the table being filled: for each i that turns good, which k did its inner loop break on?',
                    { leap: leapOf(plan, toGoal, 'leap-1') }),
                step('decide-by-goal', 'Decide each entry by goal', 'Rename the function can_jump_goal. Keep goal, the leftmost good index so far (n − 1 at first). Jumps are a maximum, so i is good exactly when its longest jump reaches goal: replace the inner loop with if i + nums[i] >= goal, and move goal to i when it is.',
                    { code: TABLE_WITH_GOAL }),
                step('drop-the-table', 'Drop the table', 'Only goal is ever read now. Remove good; index 0 is good exactly when goal has come all the way down to it: return goal == 0.'),
            ],
        },
        {
            id: 'jump-game-goal-to-reach', title: 'Look from the left: carry the end of the reachable run', from: fn('leap-2'), to: fn('leap-3'), intent: 'alternative',
            description: `The same answer from the other end. The indices reachable from 0 form an unbroken run 0..reach, so one running maximum, read from the left, says whether the last index is in it, and stops at the first index that is not. ${toReach.complexity}`,
            concepts: [idea(toReach), 'dsa.greedy'],
            steps: [
                step('shape-of-the-reachable', 'See the shape of what index 0 can reach', 'Mark every index that can be landed on from index 0. Can there be a gap: an index you cannot land on, with one after it that you can?',
                    { leap: leapOf(plan, toReach, 'leap-2') }),
                step('carry-reach', 'Carry the end of the run from the left', 'Rename the function can_jump_reach. reach starts at 0, the run holding index 0 alone. Scan i from the left; an index inside the run (i <= reach) can jump, so stretch reach to i + nums[i] when that is farther. At the end, the last index is reachable exactly when reach got to it.',
                    { code: REACH_NO_EXIT }),
                step('stop-at-the-gap', 'Stop at the first index past the run', 'The run has no gaps, so once i > reach no later index is in it either: return False there, and return True if the scan gets through every index.'),
            ],
        },
    ];
}
