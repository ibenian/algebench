// The discovery plans of the progressive-algorithm-optimization lesson. One scene per problem; a scene's steps start from a base
// solution and each later step improves it through one conceptual leap, until the final version. A plan documents
// the leaps: the builder turns it into the scene's doc (the leap count and the ordered list), each step's tutor
// instructions, and the key points its run opens with.
export interface Leap {
    id: string; concept: string; from: string; to: string; title: string;
    prerequisites: string[]; property: string; question: string; insight: string; validation: string; visualization: string; complexity: string;
    /** The tutor's hints, from a pointer at what to look at (1) to the full explanation (5). */
    hints: [string, string, string, string, string];
}
export interface Plan {
    id: string; title: string; activity: 'progressive_algorithm_optimization';
    baseline: { algorithm: string; time: string; space: string }; target: { algorithm: string; time: string; space: string };
    /** The algorithm versions, in order: the base solution, then the version each leap leads to. */
    versions: string[]; leaps: Leap[];
}

export const JUMP_GAME_II: Plan = {
    id: 'jump-game-ii', title: 'Jump Game II', activity: 'progressive_algorithm_optimization',
    baseline: { algorithm: 'pure_recursion', time: 'O(2ⁿ)', space: 'O(n)' },
    target: { algorithm: 'greedy_frontier_traversal', time: 'O(n)', space: 'O(1)' },
    versions: ['recursion', 'dp', 'bfs', 'interval-bfs', 'frontier', 'greedy'],
    leaps: [
        { id: 'recursion-to-table', concept: 'overlapping_subproblems', from: 'recursion', to: 'dp', title: 'The same questions come back, so answer each one once',
            prerequisites: ['The recursion: the fewest jumps to i is one more than the cheapest earlier index that can jump to i', 'A function with no side effects gives the same answer for the same arguments'],
            property: 'fewest(nums, j, j − 1), the fewest jumps to index j, depends only on j. So the recursion has only n different answers to find, however many calls it makes; and the answer for i only needs answers for indices before i.',
            question: 'The recursion asks for the fewest jumps to the same index again and again. Can the answer ever be different?',
            insight: 'Only n different answers exist, one per index. Store each in dp[i] and fill the table from left to right: every answer an index needs is already there, so each call becomes a lookup, and the calls that step j down become a loop.',
            validation: 'dp[i] is computed by the same rule as fewest(nums, i, i − 1), from dp[j] for j < i. By induction on i the stored values equal the recursion\'s answers (dp[0] = 0 is the base case), so dp[i] is the fewest jumps to i.',
            visualization: 'The row of how often each index was asked for, then the table filled once from left to right.',
            complexity: 'Time O(2ⁿ) in the worst case → O(n²): n answers, each from at most n lookups. Space stays O(n): a table instead of a stack of calls.',
            hints: [
                'Look at the row that counts how many times each index was asked for.',
                'When the fewest jumps to index 1 is asked for a second time, can the answer be different from the first time?',
                'How many DIFFERENT answers does the recursion need in all? What does "the fewest jumps to index j" depend on?',
                'There are only n different answers, one per index. What if each were written down the first time and read back after that? In which order could you work them out so that nothing is ever missing?',
                'The fewest jumps to j depends only on j, so there are n subproblems and they overlap heavily. Keep dp[j] = fewest jumps to j. The answer for i only needs earlier indices, so fill dp from left to right with the same test and the same min: the call fewest(nums, j, j − 1) becomes the lookup dp[j], the calls that step j down become a loop, and the cost falls to n(n − 1)/2 checks.',
            ] },
        { id: 'dp-to-bfs', concept: 'shortest_path_reformulation', from: 'dp', to: 'bfs', title: 'Jumps are moves, so the table is a shortest-path problem',
            prerequisites: ['The O(n²) table: dp[i] = fewest jumps to i', 'Graphs: vertices and directed edges', 'Breadth-first search finds shortest paths when every edge costs the same'],
            property: 'dp[i] = 1 + min(dp[j]) over the indices j that can jump to i, with dp[0] = 0: the shortest-path equation on a graph whose vertices are the indices and whose edges are the allowed jumps, all of cost 1.',
            question: 'Is there another way to interpret the minimum number of jumps?',
            insight: 'Indices are places, jumps are one-step moves between them, and dp[i] is the distance from index 0. So breadth-first search from index 0 computes it.',
            validation: 'A sequence of k jumps from 0 to i is a path of k edges, and the other way round, so the fewest jumps equals the shortest path length. Breadth-first search reaches vertices in order of distance when all edges cost the same.',
            visualization: 'The search filling dist in the order of the queue, each index coloured by its distance.',
            complexity: 'None: following every edge is still O(n²) time, O(n) space. The gain is a model with structure to exploit.',
            hints: [
                'Look at where the jumps into one index come from, and which of them the table uses.',
                'Every value is one more than another value. What kind of quantity grows by exactly one per move?',
                'Think of the indices as places and each allowed jump as a single move between two places. What is dp[i] then?',
                'If indices are vertices and jumps are edges that each cost 1, dp[i] is the length of the shortest path from index 0. Which traversal finds shortest paths when every edge costs the same?',
                'This is shortest path on an implicit graph: a vertex per index, an edge j → i whenever j < i <= j + nums[j], every edge costing 1. dp[i] is the distance from index 0, so breadth-first search from index 0 computes the same values, one layer per jump count.',
            ] },
        { id: 'contiguous-layers', concept: 'bfs_layer_structure', from: 'bfs', to: 'interval-bfs', title: 'Each layer is an unbroken run of indices',
            prerequisites: ['Breadth-first layers: layer k holds the indices at distance k', 'nums[i] is a maximum: shorter jumps are allowed'],
            property: 'If index i can be reached in k jumps, so can i − 1 (shorten the last jump by one). So dist(i − 1) <= dist(i): distance never decreases as the index grows, for reachable indices.',
            question: 'Do we really need an explicit queue and individual graph edges?',
            insight: 'The indices at distance k sit side by side, so a layer is an interval: its first and last index. The next layer is everything past it, up to the farthest landing of any index in it.',
            validation: 'Take a shortest path to i; its last jump leaves some j < i. If j < i − 1, the same jump made one shorter lands on i − 1; if j = i − 1, then i − 1 was reached in fewer jumps still. Either way dist(i − 1) <= dist(i), so equal distances form runs.',
            visualization: 'The array coloured by distance, then the layer growing as an interval with no edge followed one by one.',
            complexity: 'Time O(n²) → O(n): each index is looked at once, in its own layer. Space O(n) → O(1).',
            hints: [
                'Look at how the distances change as the index increases.',
                'Do indices that need the same number of jumps appear together, or scattered?',
                'Can an index ever need fewer jumps than the index just before it? Try to build an example.',
                'If you can reach i in k jumps, shorten the last jump by one: where do you land, and in how many jumps? What does that say about the shape of each layer?',
                'Distance never decreases with the index, because a shorter last jump reaches i − 1 in the same number of jumps. So each layer is an unbroken interval start..end, and the next layer is end + 1 up to the largest i + nums[i] over the layer. No queue and no per-edge work are needed.',
            ] },
        { id: 'frontier-compression', concept: 'sufficient_state', from: 'interval-bfs', to: 'frontier', title: 'Two numbers stand for the whole frontier',
            prerequisites: ['Layers are intervals start..end', 'The next layer ends at the farthest landing from the current one'],
            property: 'The scan position i never moves back, so it already stands on each layer\'s start; and a running maximum of i + nums[i] over all indices scanned so far equals the maximum over the current layer alone, once the layer is scanned.',
            question: 'What is the minimum information needed to construct the next layer?',
            insight: 'Keep `end`, the last index of the current layer, and `reach`, the farthest landing found so far: reach = max(reach, i + nums[i]). start and the per-layer reset are not needed.',
            validation: 'Landings from earlier layers are at most the current end (that is how end was set), and some index of a layer that does not hold the last index lands past end, so the maximum over everything scanned is the maximum over the current layer.',
            visualization: 'end fixed while i scans the layer, reach moving ahead of it.',
            complexity: 'None in order: still O(n) time and O(1) space, with one variable fewer.',
            hints: [
                'Look at start, end and far in the last version: where does each one get its value, and where is it used?',
                'What is start always equal to, at the moment a layer begins? Is anything else already holding that value?',
                'far is reset for every layer. Would the answer change if it were never reset?',
                'If the scan index i only moves forward, it is standing on the next start when a layer ends. And a maximum over everything scanned so far cannot be less than the maximum over this layer. So which variables are left?',
                'Two numbers are enough: end, the last index of the current layer, and reach = max(reach, i + nums[i]) over every index scanned so far. When the layer is scanned, reach is the end of the next layer. start is where i already is.',
            ] },
        { id: 'linear-traversal', concept: 'greedy_layer_transition', from: 'frontier', to: 'greedy', title: 'One pass: a layer ends at i == end',
            prerequisites: ['The frontier as end and reach', 'i only moves forward'],
            property: 'Scanning indices in order visits layer after layer; a layer is fully scanned exactly when i == end, and at that moment reach is the end of the next layer.',
            question: 'When have we finished exploring every index in the current layer?',
            insight: 'At i == end. So one loop over i suffices: push reach on every index, and when i == end count a jump and set end = reach. Do not visit the last index.',
            validation: 'Invariant after processing index i: every index <= end is reachable in at most `jumps` jumps, and reach is the farthest landing from indices <= i. At i == end the layer is exhausted, so one more jump is necessary and reaches exactly up to reach.',
            visualization: 'One loop walking the array, the check i == end lighting up at each layer\'s last index.',
            complexity: 'Same order, O(n) time and O(1) space: one loop instead of two.',
            hints: [
                'Watch i in the two loops of the last version: does it ever go back?',
                'What is the value of i on the last pass of the inner loop, each time?',
                'The inner loop runs while i <= end. Which single comparison marks its last pass?',
                'If one loop walked every index and checked i == end on each, what would it have to do at that index to stand in for the outer loop?',
                'The layer is finished at i == end. One loop: reach = max(reach, i + nums[i]) on every index; when i == end, jumps += 1 and end = reach. Stop before the last index, since standing on it needs no further jump.',
            ] },
    ],
};

export const TRAPPING_RAIN_WATER: Plan = {
    id: 'trapping-rain-water', title: 'Trapping Rain Water', activity: 'progressive_algorithm_optimization',
    baseline: { algorithm: 'scan_for_walls', time: 'O(n²)', space: 'O(1)' },
    target: { algorithm: 'two_pointers', time: 'O(n)', space: 'O(1)' },
    versions: ['scans', 'two-tables', 'one-table', 'two-pointers'],
    leaps: [
        { id: 'scans-to-tables', concept: 'running_maximum', from: 'scans', to: 'two-tables', title: 'The scans overlap, so keep running maxima',
            prerequisites: ['The rule: water over bar i = min(tallest at or left of i, tallest at or right of i) − height[i]', 'max is associative: the max of a longer run is the max of a shorter run and the rest'],
            property: 'The tallest bar at or left of i + 1 is max(the tallest at or left of i, height[i + 1]). So the left walls of all bars form a running maximum, and so do the right walls read from the right.',
            question: 'The left scan for bar i + 1 repeats the whole left scan for bar i and reads one bar more. Does it need to start again?',
            insight: 'Keep the left walls in a table filled from left to right, left[i] = max(left[i − 1], height[i]), and the right walls in one filled from right to left. Each entry costs one read; the water over each bar becomes two lookups.',
            validation: 'By induction on i: left[0] = height[0] is the tallest at or left of 0, and if left[i − 1] is the tallest at or left of i − 1, then max(left[i − 1], height[i]) is the tallest at or left of i. The right table is the mirror image.',
            visualization: 'The row of how often each bar was read by the scans, then the two tables filling from opposite ends.',
            complexity: 'Time O(n²) → O(n): each table entry is one read. Space O(1) → O(n): two tables.',
            hints: [
                'Look at the row that counts how many times each bar was read.',
                'Compare the left scan for bar 3 with the left scan for bar 4. What is the same, and what is new?',
                'If you already know the tallest bar at or left of i, what else do you need for i + 1?',
                'The tallest at or left of i + 1 is the taller of the tallest at or left of i and bar i + 1. What if each of those answers were written down as it was found? And the right walls?',
                'The left walls are a running maximum: left[i] = max(left[i − 1], height[i]), one read each, filled left to right; the right walls likewise from the right. Then the water over bar i is min(left[i], right[i]) − height[i]: O(n) time, paid for with O(n) space.',
            ] },
        { id: 'table-to-running-max', concept: 'read_in_write_order', from: 'two-tables', to: 'one-table', title: 'One table is read in the order it is written',
            prerequisites: ['The two tables left[] and right[]', 'A running maximum needs only its last value'],
            property: 'The final pass reads left[i] in increasing i, which is the order left[] was written in, and reads each entry once; so at bar i only left[i] is ever needed, and it is the running maximum of the bars seen so far.',
            question: 'Does the left table need to be kept at all?',
            insight: 'Compute the left wall during the final pass as one number, left = max(left, height[i]). The left table goes; the right table stays, because it is built from the other end.',
            validation: 'At bar i of the pass, left equals the maximum of height[0..i], which is left[i] of the last version, so every term of the sum is unchanged.',
            visualization: 'The right table filling from the right, then one pass from the left carrying left as a single number.',
            complexity: 'None in order: still O(n) time and O(n) space, with one table instead of two.',
            hints: [
                'Look at when each left[i] is written, and when it is read.',
                'In what order does the final pass read left[]? In what order was it written?',
                'At bar i of the final pass, which entries of left[] will be read again?',
                'If only the latest entry is ever needed, what single variable could hold it as the pass moves along?',
                'left[] is written and read in the same order, each entry once, so a running maximum, left = max(left, height[i]), computed during the final pass replaces it. right[] cannot be dropped the same way: it is built from the right, and the pass reads it from the left.',
            ] },
        { id: 'lower-wall', concept: 'lower_wall_suffices', from: 'one-table', to: 'two-pointers', title: 'Only the lower wall matters, so work from both ends',
            prerequisites: ['Water over a bar is decided by the lower of its two walls', 'The running maximum from the last version'],
            property: 'Water over bar i is min(L, R) − height[i]. If some bar on the right is at least as tall as L, the true left wall, then R >= L and the water is L − height[i], whatever lies between.',
            question: 'To know the water over a bar, do we need BOTH of its walls exactly?',
            insight: 'No, only the lower one. Walk two pointers in from the ends, each keeping the tallest bar its side has passed. The lower of left_max and right_max is the lower wall of the bar its pointer stands on, because the other side already has a bar at least that tall: settle that bar and move that pointer inward.',
            validation: 'Say left_max <= right_max. left_max is the exact left wall of bar left. right_max is the height of a bar to the right of left, so the true right wall is at least right_max >= left_max. So min(left wall, right wall) = left_max. The other case is the mirror image.',
            visualization: 'Two pointers moving inward, the side with the lower wall settling its bar at each step.',
            complexity: 'Time stays O(n); space O(n) → O(1): four numbers, no table.',
            hints: [
                'Look at what the water over a bar uses: the smaller of its two walls.',
                'If the left wall of a bar is 2, what would you need to know about the right side to be sure the water stands at 2?',
                'Is it enough to know that SOME bar to the right is at least 2 tall?',
                'Keep one pointer at each end and the tallest bar each side has passed. Which side\'s bar can you settle right now, without knowing anything more?',
                'Only the lower wall counts. With left_max <= right_max, the right side already has a bar at least left_max tall, so the water over bar left is left_max − height[left]: settle it and move left inward; otherwise settle the right side. O(n) time, O(1) space.',
            ] },
    ],
};
