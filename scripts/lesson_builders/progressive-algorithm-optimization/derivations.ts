// The code derivations of the progressive-algorithm-optimization lesson (docs/code-derivations.md): one per leap of the
// plan, from each version's function to the next version's, and one that leaves the base recursion sideways (with a
// memo). A leap step takes its insight, reasoning and check from the plan, so the derivation and the
// step's own frames say the same thing. Every step with `code` is the whole function after that step, and each one
// gives the right answers (algorithms.test.ts runs them).
import type { Leap, Plan } from './plan.js';

type Json = Record<string, unknown>;

/** A leap of the plan as a derivation step's leap: what the step's opening frames state, for the tutor and the card. */
export function leapOf(plan: Plan, leap: Leap, step: string, focus?: string): Json {
    return {
        insight: leap.insight, reasoning: `${leap.property} ${leap.validation}`,
        expertPrompt: `Ask "${leap.question}" and lead the learner to the idea with one pointer at a time, in this order: ${leap.hints.slice(0, 4).join(' / ')} State the idea outright only when they are stuck or ask.`,
        verification: `The learner can say in their own words why this holds: ${leap.property}`,
        visualization: { focus: focus ?? leap.visualization, scene: plan.id, step },
    };
}

export const step = (id: string, title: string, description: string, rest: Json = {}): Json => ({ id, title, description, ...rest });

// ── The states between two versions: each is the whole function after its step. ──
const PUSH_FORWARD = `def min_jumps_bfs(nums):
    n = len(nums)
    dist = [n] * n  # more than any real answer: not reached yet
    dist[0] = 0
    for i in range(n):
        for k in range(i + 1, min(i + nums[i], n - 1) + 1):
            dist[k] = min(dist[k], dist[i] + 1)
    return dist[n - 1]`;

const QUEUE_NO_EXIT = `def min_jumps_bfs(nums):
    n = len(nums)
    dist = [-1] * n  # -1: not reached yet
    dist[0] = 0
    queue = deque([0])
    while queue:
        i = queue.popleft()
        for k in range(i + 1, min(i + nums[i], n - 1) + 1):
            if dist[k] == -1:
                dist[k] = dist[i] + 1
                queue.append(k)
    return dist[n - 1]`;

const LAYERS_WITH_DIST = `def min_jumps_layers(nums):
    n = len(nums)
    dist = [-1] * n  # -1: not reached yet
    dist[0] = 0
    start, end = 0, 0  # the current layer: indices start..end
    while end < n - 1:
        far = end
        for i in range(start, end + 1):
            far = max(far, i + nums[i])
        for k in range(end + 1, min(far, n - 1) + 1):
            dist[k] = dist[end] + 1
        start, end = end + 1, far  # the next layer
    return dist[n - 1]`;

const NO_START = `def min_jumps_frontier(nums):
    n = len(nums)
    jumps = 0
    end = 0  # the last index of the current layer
    i = 0
    while end < n - 1:
        far = end
        while i <= end:  # the rest of the current layer
            far = max(far, i + nums[i])
            i += 1
        end = far  # the next layer ends here
        jumps += 1
    return jumps`;

const ONE_WHILE = `def min_jumps_one_pass(nums):
    n = len(nums)
    jumps = 0
    end = 0  # the last index the jumps counted so far land on
    reach = 0  # the farthest index one more jump lands on
    i = 0
    while i < n - 1:
        reach = max(reach, i + nums[i])
        if i == end:  # the layer is scanned
            jumps += 1
            end = reach
        i += 1
    return jumps`;

const MEMO_PASSED = `def fewest_memo(nums, i, memo):
    if i == 0:
        return 0  # we start on index 0
    best = len(nums)  # more than any real answer
    for j in range(i):
        if j + nums[j] >= i:  # a jump from j can land on i
            best = min(best, fewest_memo(nums, j, memo) + 1)
    return best`;

/** The states above, by derivation and step: what algorithms.test.ts runs against the versions. */
export const STEP_STATES = { PUSH_FORWARD, QUEUE_NO_EXIT, LAYERS_WITH_DIST, NO_START, ONE_WHILE, MEMO_PASSED };

/**
 * The lesson's derivations. `file(part)` is the code file id of a step (`base`, `leap-1`, …), `idea(leap)` the
 * Knowledge Graph id of a leap's idea.
 */
export function codeDerivations(plan: Plan, file: (part: string) => string, idea: (leap: Leap) => string): Json[] {
    const [toTable, toBfs, toLayers, toFrontier, toOnePass] = plan.leaps as [Leap, Leap, Leap, Leap, Leap];
    // Each version's function carries its algorithm in its name, so the two ends of a derivation read apart.
    const VERSION_FN: Record<string, string> = { base: 'min_jumps_recursive', 'leap-1': 'min_jumps_table', 'leap-2': 'min_jumps_bfs', 'leap-3': 'min_jumps_layers', 'leap-4': 'min_jumps_frontier', 'leap-5': 'min_jumps_one_pass' };
    const fn = (part: string, name = VERSION_FN[part]!) => ({ file: file(part), function: name });
    return [
        {
            id: 'recursion-to-table', title: 'Answer each question once: a table', from: fn('base', 'fewest'), to: fn('leap-1'), intent: 'optimize',
            description: `The recursion works out the fewest jumps to the same index again and again. Keeping each answer in a table, filled from index 0 upward, turns every repeated call into a lookup. ${toTable.complexity}`,
            concepts: [idea(toTable), 'dsa.recursion', 'dsa.dynamic-programming'],
            steps: [
                step('count-the-answers', 'Count the different questions', 'Look at the asked row of the recursion: the same index is asked for many times. How many different answers are there in all?',
                    { leap: leapOf(plan, toTable, 'base', 'the asked row: how many times the fewest jumps to each index was asked for') }),
                step('fill-the-table', 'Keep each answer in dp[i], filled from left to right', 'Rename the function min_jumps_table. The body of fewest becomes the body of an outer loop that takes i from 1 to n − 1, its answer goes into dp[i] instead of being returned, and the call fewest(nums, j) becomes the lookup dp[j]. Left to right, every dp[j] an index needs is already there. Return dp[n − 1].'),
            ],
        },
        {
            id: 'table-to-bfs', title: 'Read the table as a shortest path: breadth-first search', from: fn('leap-1'), to: fn('leap-2'), intent: 'optimize',
            description: `Every table entry is one more than another entry: a distance. With the indices as places and the jumps as moves of equal cost, breadth-first search from index 0 finds the same numbers. ${toBfs.complexity}`,
            concepts: [idea(toBfs), 'dsa.dynamic-programming', 'dsa.bfs'],
            steps: [
                step('see-the-graph', 'See the jumps as moves between places', 'Each dp[i] is one more than some dp[j]. What kind of quantity grows by exactly one per move?', { leap: leapOf(plan, toBfs, 'leap-1') }),
                step('push-forward', 'Push from i instead of asking who reaches i', 'Rename the function min_jumps_bfs. Rename dp to dist. Instead of asking every earlier j whether it lands on i, let each i offer dist[i] + 1 to every index k it can land on, and keep the smaller. Indices are taken in order, so dist[i] is final when i is taken.', { code: PUSH_FORWARD }),
                step('queue', 'Take the indices in order of arrival', 'Mark an index not yet reached with −1, keep the reached ones in a queue, and write dist[k] only the first time k is reached.',
                    { code: QUEUE_NO_EXIT, leap: {
                        insight: 'Breadth-first search reaches the indices in order of distance, so the first time an index is reached is by a shortest way: its distance is written once and never needs a min.',
                        reasoning: 'The queue holds indices in non-decreasing distance. If k is first reached from i, any other way to k leaves from an index taken later, whose distance is at least dist[i].',
                        expertPrompt: 'Ask what order the queue hands out indices in, by distance, and whether a later arrival at the same index could ever be shorter. Let the learner say why the min is no longer needed.',
                        verification: 'The learner can explain why dist[k] is written only once, on the first arrival.',
                        visualization: { focus: 'the search tree: each index joined to the index it was first reached from, the queue coloured as the frontier', scene: plan.id, step: 'leap-2' },
                    } }),
                step('stop-at-the-last-index', 'Stop at the last index', 'The first arrival at the last index is the answer: return it there, without emptying the queue.'),
            ],
        },
        {
            id: 'bfs-to-layers', title: 'A layer is an interval: no queue', from: fn('leap-2'), to: fn('leap-3'), intent: 'optimize',
            description: `The indices at the same distance sit side by side, so a breadth-first layer is just its first and last index. The queue and the per-edge work go. ${toLayers.complexity}`,
            concepts: [idea(toLayers), 'dsa.bfs'],
            steps: [
                step('layers-are-runs', 'See that each layer is an unbroken run', 'Look at dist from left to right: does it ever go down?', { leap: leapOf(plan, toLayers, 'leap-2') }),
                step('interval-for-queue', 'Replace the queue with start and end', 'Rename the function min_jumps_layers. The current layer is start..end. Scan it for far, the farthest landing; everything from end + 1 to far is the next layer, one jump further.', { code: LAYERS_WITH_DIST }),
                step('count-the-layers', 'Count layers instead of storing distances', 'Only the distance of the last index is wanted, and that is the number of layers passed. Replace dist with one counter, jumps.'),
            ],
        },
        {
            id: 'layers-to-frontier', title: 'Two numbers for the frontier: end and reach', from: fn('leap-3'), to: fn('leap-4'), intent: 'optimize',
            description: `start and the per-layer reset of far carry no information: the scan index already stands on each layer's start, and one running maximum does for far. ${toFrontier.complexity}`,
            concepts: [idea(toFrontier), 'dsa.bfs'],
            steps: [
                step('what-is-needed', 'Ask what the next layer really needs', 'Look at start, end and far: where does each get its value, and where is it used?', { leap: leapOf(plan, toFrontier, 'leap-3') }),
                step('drop-start', 'Let i carry on across layers', 'Rename the function min_jumps_frontier. i only moves forward, and when a layer ends it stands on the next start. Keep i outside the outer loop and scan while i <= end; start goes.', { code: NO_START }),
                step('running-maximum', 'Never reset the farthest landing', 'Replace far, set again for every layer, with reach, a maximum over every index scanned so far.',
                    { leap: {
                        insight: 'A maximum over everything scanned so far equals the maximum over the current layer alone, once the layer is scanned, so it never has to be reset.',
                        reasoning: toFrontier.validation,
                        expertPrompt: 'Ask whether the answer could change if far were never reset. Have the learner bound the landings of the earlier layers: how far can they reach, compared with the current end?',
                        verification: 'The learner can explain why landings from earlier layers cannot pass the current end, so they never win the maximum.',
                        visualization: { focus: 'end fixed while i scans the layer, reach moving ahead of it', scene: plan.id, step: 'leap-4' },
                    } }),
            ],
        },
        {
            id: 'frontier-to-one-pass', title: 'One pass: a layer ends at i == end', from: fn('leap-4'), to: fn('leap-5'), intent: 'simplify',
            description: `The inner loop ends exactly when i passes end, so the layer boundary can be a test inside one loop over the indices. ${toOnePass.complexity}`,
            concepts: [idea(toOnePass), 'dsa.greedy'],
            steps: [
                step('layer-boundary', 'Find the moment a layer is finished', 'Watch i in the two loops: what is its value on the last pass of the inner loop, each time?', { leap: leapOf(plan, toOnePass, 'leap-4') }),
                step('one-loop', 'Merge the two loops', 'Rename the function min_jumps_one_pass. One loop moves i and pushes reach on every index. When i == end the layer is scanned: count a jump and set end = reach. Stop before the last index, which needs no further jump.', { code: ONE_WHILE }),
                step('for-loop', 'Write it as a for loop', 'i goes up by one on every pass, so the while loop is for i in range(len(nums) − 1), and n is no longer needed.'),
            ],
        },
        {
            id: 'recursion-to-memo', title: 'Remember the answers: a memo', from: fn('base', 'fewest'), to: fn('base', 'fewest_memo'), intent: 'optimize',
            description: `The recursion keeps its shape and gains a memo: the fewest jumps to each index is worked out on the first request and read back after that. It is the top-down way to the cost the table reaches bottom-up. ${toTable.complexity}`,
            concepts: [idea(toTable), 'dsa.recursion', 'dsa.dynamic-programming'],
            steps: [
                step('count-the-answers', 'Count the different questions', 'Look at the asked row: the fewest jumps to the same index is asked for many times. Can the answer ever be different?',
                    { leap: leapOf(plan, toTable, 'base', 'the asked row: how many times the fewest jumps to each index was asked for') }),
                step('pass-a-memo', 'Give every call one shared memo', 'Rename the function fewest_memo, add a memo parameter (a dictionary from an index to the fewest jumps to it) and pass the same one to every call.', { code: MEMO_PASSED }),
                step('look-before-working', 'Look in the memo before doing the work', 'fewest_memo(nums, i, memo) is the fewest jumps to i, and depends on i alone. On the way in, return memo[i] if it is there; on the way out, keep best in memo[i].'),
            ],
        },
    ];
}
