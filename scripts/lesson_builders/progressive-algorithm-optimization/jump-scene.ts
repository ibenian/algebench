// The Jump Game II scene of Progressive Algorithm Optimization: from recursion to the one-pass greedy, in five leaps.
import { NUMS, distances, RECURSION_SOURCE, recursionTrace, DP_SOURCE, dpTrace, CAN_LAND_SOURCE, canLandTrace, BFS_SOURCE, bfsTrace, INTERVAL_SOURCE, intervalTrace,
    FRONTIER_SOURCE, frontierTrace, GREEDY_SOURCE, greedyTrace, reflectTrace, agreement, cost } from './algorithms.js';
import { jumpIllustrations } from './jump-illustrations.js';
import { JUMP_GAME_II } from './plan.js';
import { JUMP_RECIPES } from './recipes.js';
import { GOLD, TEAL, PINK, VIOLET, LAYERS, LEFT, RIGHT, array, codeNames, column, doc, docExpr, label, leapDoc, leapPrompt, lineOf, marker, scene, section, shadeColor, CLEAR } from './kit.js';
import type { Json, Col, Part } from './kit.js';

// ── Jump Game II ──
export const jumpGame = (() => {
    const plan = JUMP_GAME_II, n = NUMS.length, d = distances(NUMS), answer = d[n - 1]!, c0 = cost(NUMS), tested = agreement(6, 3);
    const NUMS_DOC = doc('nums', '`nums[i]`: the longest jump allowed from index i. Shorter jumps are allowed too.');
    const keyLabel = (c: Col) => label('key', c('keyText'), [-4, 6.2, 0]);
    /** nums, coloured by layer, with the current layer lit. */
    const layered = (c: Col, rest: Json) => array('nums', 'nums', [-4.5, 1.8, 0], c('nums'), { colorExpr: shadeColor(c), ...rest });
    const last = `${n - 1}`;
    const ILL = jumpIllustrations(NUMS);

    const prep: Part = {
        id: 'prep-can-land', title: 'Prep: can a jump from j land on i', description: 'nums[j] is the LONGEST jump from j: a jump can land on every index after j, up to j + nums[j].',
        source: CAN_LAND_SOURCE, file: 'prep/can_land.py', structure: ILL.prep, trace: canLandTrace(NUMS, [[0, 2], [1, 3], [2, 4]]),
        prompt: 'A prep step: one decision per call, nothing to solve. Make sure the learner sees that nums[j] is a maximum, so every index from j + 1 to j + nums[j] can be landed on. Ask them to predict each call\'s answer first.',
        sections: [section(CAN_LAND_SOURCE, 'cl-far', 'How far a jump goes', 'def can_land(', 'far = j + nums[j]', 'The index plus its longest jump.'),
            section(CAN_LAND_SOURCE, 'cl-in', 'Anywhere up to that', 'return j < i <= far', null, 'After j, and no farther than far.')],
        annotations: [doc('can_land', '`can_land(nums, j, i)`: whether one jump from index `j` can land on index `i`. One decision; the versions below make it over and over.'), NUMS_DOC,
            doc('far', 'The farthest index a jump from `j` lands on.'),
            docExpr(CAN_LAND_SOURCE, 'return j < i <= far', 'j < i <= far', 'Every index after `j` up to `far`: the longest jump, and every shorter one.')],
        elements: c => [
            array('nums', 'nums', [-4.5, 1.8, 0], c('nums'), { highlightExpr: `${c('far')} >= 0 and idx > ${c('j')} and idx <= ${c('far')}`,
                colorExpr: `idx == ${c('i')} ? (${c('ok')} == 1 ? '${TEAL}' : (${c('ok')} == 0 ? '#e0685f' : '')) : ''`,
                markers: [marker('j', c('j'), PINK), marker('i', c('i')), marker('far', c('far'), TEAL, `${c('far')} >= 0`)] }),
            label('call', c('callText'), LEFT), label('far', c('farText'), LEFT, { connectTo: { object: 'nums', indexExpr: c('far') } }),
            label('ok', c('okText'), RIGHT, { highlightExpr: `${c('ok')} >= 0` }),
        ],
    };

    const base: Part = {
        id: 'base', title: 'Base solution: recursion', description: 'The fewest jumps to index i is one more than the cheapest earlier index that can jump to i: a loop over the earlier indices, and a call for each one that can. Nothing is kept, so the same question is asked many times.',
        source: RECURSION_SOURCE, file: 'v1_recursion.py', structure: ILL.base, trace: recursionTrace(NUMS),
        prompt: 'The base solution: recursion with no table. It is correct and very slow. Make sure the learner understands the rule (the last jump to i leaves from some earlier j that can reach i), what fewest(nums, i) means (the fewest jumps to index i, depending on i alone), that the loop asks every earlier j and makes a whole new call for each one that can land on i, and, from the "asked" row, that the fewest jumps to the same index is asked for again and again. Ask them to predict how many times index 0 will be asked for. Do not name memoization, tables or any later version here: the next step asks the learner to find that.',
        sections: [
            section(RECURSION_SOURCE, 'rc-base', 'Index 0: we start there', 'def fewest(', 'return 0', 'Index 0 costs 0 jumps.'),
            section(RECURSION_SOURCE, 'rc-each', 'Ask every earlier index', 'best = len(nums)', 'best = min(best, fewest(nums, j) + 1)', 'best starts above any real answer; each j that can land on i offers the fewest jumps to j, plus one, worked out by a new call.'),
            section(RECURSION_SOURCE, 'rc-return', 'Hand back the cheapest', 'return best', null, 'The fewest jumps to i goes back to the call that asked, and is not kept.'),
            section(RECURSION_SOURCE, 'rc-ask', 'Ask for the last index', 'def min_jumps_recursive(', 'return fewest(nums, n - 1)', 'The fewest jumps to the last index.'),
            section(RECURSION_SOURCE, 'rc-memo', 'The same recursion, with a memo', 'def fewest_memo(', 'return fewest_memo(nums, n - 1, {})', 'Not traced here. The same calls as fewest, but the fewest jumps to each index is kept in memo the first time it is worked out and read back after that.')],
        annotations: [doc('fewest', '`fewest(nums, i)`: the fewest jumps that reach index `i`. It remembers nothing between calls.'),
            doc('min_jumps_recursive', '`min_jumps_recursive(nums)`: the fewest jumps from index 0 to the last index, by recursion. O(2ⁿ) time in the worst case, O(n) space.'), NUMS_DOC,
            doc('i', 'The index asked about.'), doc('j', 'An earlier index, asked whether it can make the last jump to `i`.'), doc('best', 'The fewest jumps to `i` found so far, in this call.'),
            docExpr(RECURSION_SOURCE, 'for j in range(i)', 'range(i)', 'Every earlier index: the last jump to `i` leaves from one of them.'),
            docExpr(RECURSION_SOURCE, 'if j + nums[j] >= i', 'j + nums[j] >= i', 'The farthest a jump from `j` lands is `j + nums[j]`. If that is at or past `i`, a (maybe shorter) jump from `j` lands exactly on `i`.'),
            docExpr(RECURSION_SOURCE, 'best = min(best, fewest(', 'fewest(nums, j) + 1', 'The fewest jumps to `j`, worked out by a whole new chain of calls even when it was worked out before, plus the one jump from `j` to `i`.')],
        elements: c => [
            array('nums', 'nums', [-4.5, 1.8, 0], c('nums'), { highlightExpr: `${c('land')} >= 0 and idx >= ${c('j')} and idx <= ${c('land')}`,
                colorExpr: `${c('hit')} == 1 and idx == ${c('i')} ? '${TEAL}' : ''`,
                markers: [marker('j', c('j'), PINK, `${c('j')} >= 0`), marker('i', c('i'), GOLD, `${c('i')} >= 0`)] }),
            // How many times the fewest jumps to each index was asked for: pink once it is more than one.
            array('asked', 'asked', [-4.5, -0.8, 0], c('asked'), { color: VIOLET, highlightExpr: `arrayAt(${c('asked')}, idx) > 0`, colorExpr: `arrayAt(${c('asked')}, idx) > 1 ? '${PINK}' : ''` }),
            label('call', c('callText'), [-4, -4.6, 0]), label('cmp', c('cmpText'), [-4, -4.6, 0], { highlightExpr: `${c('hit')} == 1` }), label('best', c('bestText'), [-4, -4.6, 0]),
            label('calls', c('callsText'), [3.5, -4.6, 0]), label('depth', c('depthText'), [3.5, -4.6, 0]),
        ],
    };

    const dp: Part = {
        id: 'leap-1', title: `Leap 1: ${plan.leaps[0]!.title.toLowerCase()}`, description: 'Only n different answers exist, one per index: store each in dp[i], filling from left to right. The recursion\'s body becomes a loop over i, and each call a lookup. O(n²).',
        source: DP_SOURCE, file: 'v2_table.py', structure: ILL.dp, trace: dpTrace(NUMS), prompt: leapPrompt(plan.leaps[0]!, 1),
        sections: [
            section(DP_SOURCE, 'dp-table', 'The table: dp[i] = fewest jumps to i', 'def min_jumps_table(', 'dp = [0] * n', 'One entry per index; dp[0] = 0 because we start there.'),
            section(DP_SOURCE, 'dp-each', 'For each index, ask every earlier one', 'for i in range(1, n)', 'best = min(best, dp[j] + 1)', 'best starts above any real answer; each j that can jump to i offers dp[j] + 1.'),
            section(DP_SOURCE, 'dp-store', 'Keep the cheapest', 'dp[i] = best', null, 'Store the fewest jumps for i.'),
            section(DP_SOURCE, 'dp-answer', 'The answer', 'return dp[n - 1]', null, 'The entry for the last index.')],
        annotations: [doc('min_jumps_table', '`min_jumps_table(nums)`: the fewest jumps from index 0 to the last index, by filling a table. O(n²) time, O(n) space.'), NUMS_DOC,
            doc('dp', '`dp[i]`: the fewest jumps that reach index i.'), doc('i', 'The index whose dp entry is being filled.'), doc('j', 'An earlier index, asked whether it can jump to i.'), doc('best', 'The fewest jumps to i found so far.'),
            docExpr(DP_SOURCE, 'if j + nums[j] >= i', 'j + nums[j] >= i', 'The same test as in the recursion: can a jump from `j` land on `i`?'),
            docExpr(DP_SOURCE, 'best = min(best, dp[j] + 1)', 'dp[j] + 1', 'Where the recursion made the call `fewest(nums, j)`, this reads the stored answer: the fewest jumps to `j`, plus the one jump from `j` to `i`.'),
            docExpr(DP_SOURCE, 'for j in range(i)', 'range(i)', 'The same loop over every earlier index as in the recursion.'),
            docExpr(DP_SOURCE, 'best = n', 'n', 'No answer needs `n` jumps (n − 1 is the most), so the first real candidate replaces it.')],
        elements: c => [
            keyLabel(c),
            // Lit in nums: where a jump from j can land. Teal: i, when j reaches it.
            array('nums', 'nums', [-4.5, 1.8, 0], c('nums'), { highlightExpr: `${c('j')} >= 0 and idx >= ${c('j')} and idx <= ${c('land')}`,
                colorExpr: `${c('hit')} == 1 and idx == ${c('i')} ? '${TEAL}' : ''`,
                markers: [marker('j', c('j'), PINK, `${c('j')} >= 0`), marker('i', c('i'), GOLD, `${c('i')} >= 0`)] }),
            // Lit in dp: the entries that are final.
            array('dp', 'dp', [-4.5, -0.8, 0], c('dp'), { color: VIOLET, highlightExpr: `idx < ${c('done')}`, markers: [marker('i', c('i'), GOLD, `${c('i')} >= 0`)] }),
            label('i', c('iText'), LEFT, { connectTo: { object: 'dp', indexExpr: c('i') } }),
            label('j', c('jText'), LEFT, { connectTo: { object: 'nums', indexExpr: c('j') } }),
            label('cmp', c('cmpText'), LEFT, { highlightExpr: `${c('hit')} == 1` }),
            label('best', c('bestText'), RIGHT), label('checks', c('checksText'), RIGHT),
        ],
    };

    const bfs: Part = {
        id: 'leap-2', title: `Leap 2: ${plan.leaps[1]!.title.toLowerCase()}`, description: 'Indices are places and jumps are moves of equal cost, so the fewest jumps is a shortest path: search breadth-first.',
        source: BFS_SOURCE, file: 'v3_bfs.py', structure: ILL.bfs, trace: bfsTrace(NUMS, d), prompt: leapPrompt(plan.leaps[1]!, 2),
        sections: [
            section(BFS_SOURCE, 'bf-start', 'Start: index 0 costs 0', '', 'queue = deque([0])', 'dist marks every index unreached except 0; the queue starts with 0.'),
            section(BFS_SOURCE, 'bf-take', 'Take the next index', 'while queue', 'i = queue.popleft()', 'The front of the queue is the nearest index not yet followed.'),
            section(BFS_SOURCE, 'bf-follow', 'Follow its jumps', 'for k in range(', 'queue.append(k)', 'Every index a jump lands on: if it is new, it costs one more jump. The last index ends the search; any other joins the queue.'),
            section(BFS_SOURCE, 'bf-answer', 'A list of one index', 'return dist[n - 1]', null, 'With one index there is nothing to reach: 0 jumps.')],
        annotations: [doc('min_jumps_bfs', '`min_jumps_bfs(nums)`: the fewest jumps, as a shortest path found by breadth-first search. Still O(n²) time, O(n) space.'), NUMS_DOC,
            doc('dist', '`dist[i]`: the fewest jumps to index i; −1 while it has not been reached. The same numbers as `dp`.'),
            doc('queue', 'Indices that are reached but whose jumps have not been followed, nearest first.'), doc('i', 'The index whose jumps are being followed.'), doc('k', 'An index a jump from `i` lands on.'),
            docExpr(BFS_SOURCE, 'for k in range(', 'range(i + 1, min(i + nums[i], n - 1) + 1)', 'Every index a jump from `i` lands on: the edges out of `i`.'),
            docExpr(BFS_SOURCE, 'if k == n - 1', 'k == n - 1', 'The last index, at its first arrival. Every earlier index already has its distance by now, so stopping here loses nothing.'),
            docExpr(BFS_SOURCE, 'if dist[k] == -1', 'dist[k] == -1', 'Only the FIRST arrival counts: the queue hands out indices nearest first, so a later arrival is never shorter.')],
        elements: c => [
            keyLabel(c),
            layered(c, { highlightExpr: `${c('i')} >= 0 and idx > ${c('i')} and idx <= ${c('far')}`,
                markers: [marker('i', c('i'), PINK, `${c('i')} >= 0`), marker('k', c('k'), GOLD, `${c('k')} >= 0`)] }),
            array('dist', 'dist', [-4.5, -0.6, 0], c('dist'), { color: VIOLET, highlightExpr: `arrayAt(${c('dist')}, idx) >= 0`, colorExpr: shadeColor(c) }),
            array('queue', 'queue', [-4.5, -2.6, 0], c('queue'), { color: '#5aa9ff', showIndices: false, connectTo: { object: 'nums', indexExpr: 'value', pinned: true } }),
            // The same search as a tree: each index hangs from the one it was first reached from, one row per jump.
            // Pink: the index being followed. Blue: the frontier (reached, waiting in the queue). Teal: followed.
            {
                id: 'tree', type: 'graph', label: 'search tree', lengthExpr: String(n), valueExpr: 'idx',
                positionExpr: [`6.2 + arrayAt(${c('tx')}, idx)`, `2.6 + arrayAt(${c('ty')}, idx)`, '0'],
                nodeShape: 'rect', nodeWidth: 0.8, nodeHeight: 0.8, nodeCornerRadius: 0.4, valueLabel: 'inside', showIndices: false,
                colorExpr: `idx == ${c('i')} ? '${PINK}' : (arrayAt(${c('wait')}, idx) == 1 ? '#5aa9ff' : (arrayAt(${c('shade')}, idx) >= 0 ? '${TEAL}' : ''))`,
                connectTo: { indexExpr: `arrayAt(${c('par')}, idx)`, pinned: true, bendExpr: '0', color: '#7f93aa',
                    colorExpr: `idx == ${c('k')} and arrayAt(${c('par')}, idx) == ${c('i')} ? '${GOLD}' : ''`, highlightExpr: `idx == ${c('k')} and arrayAt(${c('par')}, idx) == ${c('i')}` },
            },
            label('i', c('iText'), [-4, -4.6, 0]), label('k', c('kText'), [-4, -4.6, 0]), label('looks', c('looksText'), [3.5, -4.6, 0]), label('front', c('frontText'), [3.5, -4.6, 0]),
        ],
    };

    const interval: Part = {
        id: 'leap-3', title: `Leap 3: ${plan.leaps[2]!.title.toLowerCase()}`, description: 'Distance never goes down as the index grows, so each layer is an interval: start..end. The next one runs to the farthest landing.',
        source: INTERVAL_SOURCE, file: 'v4_layers.py', structure: ILL.interval, trace: intervalTrace(NUMS), prompt: leapPrompt(plan.leaps[2]!, 3),
        sections: [
            section(INTERVAL_SOURCE, 'iv-start', 'The first layer: index 0', 'def min_jumps_layers(', 'jumps = 0', 'start = end = 0, at a cost of 0 jumps.'),
            section(INTERVAL_SOURCE, 'iv-scan', 'Scan the layer for the farthest landing', 'while end < n - 1', 'far = max(far, i + nums[i])', 'Until the layer holds the last index: the farthest landing of any index in it.'),
            section(INTERVAL_SOURCE, 'iv-next', 'The next layer', 'start, end = end + 1, far', 'jumps += 1', 'Everything past this layer, up to far, at one more jump.'),
            section(INTERVAL_SOURCE, 'iv-answer', 'The answer', 'return jumps', null, 'The number of the layer that holds the last index.')],
        annotations: [doc('min_jumps_layers', '`min_jumps_layers(nums)`: breadth-first search with each layer kept as an interval. O(n) time, O(1) space.'), NUMS_DOC,
            doc('start', 'The first index of the current layer.'), doc('end', 'The last index of the current layer.'), doc('far', 'The farthest landing from the indices of this layer scanned so far.'),
            doc('jumps', 'The number of jumps every index of the current layer costs.'), doc('i', 'The index of the layer being scanned.'),
            docExpr(INTERVAL_SOURCE, 'start, end = end + 1, far', 'end + 1, far', 'The next layer: every index past this one that some index of it can land on. An unbroken run, because any index up to `far` can be landed on.')],
        elements: c => [
            keyLabel(c),
            layered(c, { highlightExpr: `${c('start')} >= 0 and idx >= ${c('start')} and idx <= ${c('end')}`,
                markers: [marker('start', c('start'), GOLD, `${c('start')} >= 0`), marker('end', `min(${c('end')}, ${last})`, GOLD, `${c('end')} >= 0`),
                    marker('i', c('i'), PINK, `${c('i')} >= 0`), marker('far', `min(${c('far')}, ${last})`, TEAL, `${c('far')} >= 0`)] }),
            label('layer', c('layerText'), LEFT), label('i', c('iText'), LEFT), label('far', c('farText'), LEFT),
            label('jumps', c('jumpsText'), RIGHT), label('looks', c('looksText'), RIGHT),
        ],
    };

    const frontier: Part = {
        id: 'leap-4', title: `Leap 4: ${plan.leaps[3]!.title.toLowerCase()}`, description: 'The scan index already stands on each layer\'s start, and one running maximum does for far: the frontier is end and reach.',
        source: FRONTIER_SOURCE, file: 'v5_frontier.py', structure: ILL.frontier, trace: frontierTrace(NUMS), prompt: leapPrompt(plan.leaps[3]!, 4),
        sections: [
            section(FRONTIER_SOURCE, 'fr-start', 'Start: the frontier is index 0', 'def min_jumps_frontier(', 'i = 0', 'No jumps; the layer ends at 0; nothing reached beyond; the scan starts at 0.'),
            section(FRONTIER_SOURCE, 'fr-scan', 'Scan the rest of the layer', 'while end < n - 1', 'i += 1', 'Push reach on every index up to end. end does not move meanwhile.'),
            section(FRONTIER_SOURCE, 'fr-next', 'The next layer', 'end = reach', 'jumps += 1', 'It ends at reach, and costs one more jump.'),
            section(FRONTIER_SOURCE, 'fr-answer', 'The answer', 'return jumps', null, 'The jumps counted.')],
        annotations: [doc('min_jumps_frontier', '`min_jumps_frontier(nums)`: the layers kept as two numbers, `end` and `reach`. O(n) time, O(1) space.'), NUMS_DOC,
            doc('end', 'The last index of the current layer. It stays fixed while the layer is scanned.'), doc('reach', 'The farthest landing from every index scanned so far.'),
            doc('i', 'The scan position. It only moves forward.'), doc('jumps', 'The number of jumps the current layer costs.'),
            docExpr(FRONTIER_SOURCE, 'while i <= end', 'i <= end', 'The indices of the current layer not scanned yet. `end` must not change inside this loop, or the layer would have no edge.'),
            docExpr(FRONTIER_SOURCE, 'reach = max(reach, i + nums[i])', 'max(reach, i + nums[i])', 'A running maximum, never reset: landings found in earlier layers are no farther than this layer\'s.')],
        elements: c => [
            keyLabel(c),
            layered(c, { highlightExpr: `idx >= ${c('first')} and idx <= ${c('end')}`,
                markers: [marker('i', `min(${c('i')}, ${last})`, PINK, `${c('i')} >= 0`), marker('end', `min(${c('end')}, ${last})`, GOLD), marker('reach', `min(${c('reach')}, ${last})`, TEAL)] }),
            label('i', c('iText'), LEFT), label('end', c('endText'), LEFT), label('reach', c('reachText'), LEFT), label('jumps', c('jumpsText'), RIGHT),
        ],
    };

    const greedy: Part = {
        id: 'leap-5', title: `Leap 5: ${plan.leaps[4]!.title.toLowerCase()}`, description: 'The layer is scanned at i == end: one loop pushes reach on every index and counts a jump there.',
        source: GREEDY_SOURCE, file: 'v6_one_pass.py', structure: ILL.greedy, trace: greedyTrace(NUMS), prompt: leapPrompt(plan.leaps[4]!, 5),
        sections: [
            section(GREEDY_SOURCE, 'gr-start', 'Start: no jumps, the layer is index 0', 'def min_jumps_one_pass(', 'reach = 0', 'jumps counts; end closes the current layer; reach is where one more jump could land.'),
            section(GREEDY_SOURCE, 'gr-reach', 'Walk, pushing the reach', 'for i in range(', 'reach = max(reach, i + nums[i])', 'Every index but the last.'),
            section(GREEDY_SOURCE, 'gr-jump', 'End of the layer: one more jump', 'if i == end', 'end = reach', 'At the last index of the layer, count a jump and move the end to reach.'),
            section(GREEDY_SOURCE, 'gr-answer', 'The count', 'return jumps', null, 'The number of jumps.')],
        annotations: [doc('min_jumps_one_pass', '`min_jumps_one_pass(nums)`: the final version. One pass, O(n) time, O(1) space.'), NUMS_DOC,
            doc('jumps', 'The number of jumps counted so far.'), doc('end', 'The last index that `jumps` jumps can land on.'), doc('reach', 'The farthest index that `jumps + 1` jumps can land on, from the indices seen so far.'), doc('i', 'The index being stood on.'),
            docExpr(GREEDY_SOURCE, 'for i in range(len(nums) - 1)', 'len(nums) - 1', 'The last index is left out: standing on it needs no further jump. Including it would count one jump too many when `end` is the last index.'),
            docExpr(GREEDY_SOURCE, 'if i == end', 'i == end', 'The walk is on the last index of the current layer: every index in it has been scanned, so `reach` is final for it. If the end might be unreachable, check `i > reach` before this and stop.')],
        elements: c => [
            keyLabel(c),
            layered(c, { highlightExpr: `idx >= ${c('first')} and idx <= ${c('end')}`,
                markers: [marker('i', c('i'), PINK, `${c('i')} >= 0`), marker('end', `min(${c('end')}, ${last})`, GOLD), marker('reach', `min(${c('reach')}, ${last})`, TEAL)] }),
            label('i', c('iText'), LEFT), label('reach', c('reachText'), LEFT), label('end', c('endText'), LEFT),
            label('cmp', c('cmpText'), RIGHT), label('jumps', c('jumpsText'), RIGHT),
        ],
    };

    const reflect: Part = {
        id: 'compare', title: 'Compare and reflect', description: 'The base solution and the final version on the same array, and six questions to answer in your own words.',
        source: GREEDY_SOURCE, file: 'final.py', structure: ILL.final, trace: reflectTrace(NUMS, tested),
        prompt: 'The closing step. The learner is asked six reflection questions, one per frame; they answer in the chat. For each: let them answer in their own words first, say what is right in it, and fill in what is missing, briefly. The answers: (1) the fewest jumps to an index depends only on that index, so there are only n different answers and none ever changes; stored once, every later ask is a lookup, and filling left to right has every needed answer ready; (2) breadth-first search was no faster, but it exposed layers, which have structure the table hides; (3) nums[i] is a maximum, so shortening a last jump reaches i − 1 in the same number of jumps, so distance never decreases and layers are unbroken runs; (4) a layer that is an interval is its two ends, and the next end is the largest i + nums[i] over it; (5) it builds exactly the breadth-first layers, and breadth-first layers are shortest distances; (6) any of: storing the answers of overlapping subproblems, turning a recurrence into a shortest-path problem, finding a monotone quantity, replacing a set by its boundary, merging nested loops whose index only moves forward. Ask for a concrete other problem.',
        sections: [section(GREEDY_SOURCE, 'fn-all', 'The final version', 'def min_jumps_one_pass(', 'return jumps', 'One pass: push reach on every index; at i == end count a jump and move end to reach.')],
        annotations: [doc('min_jumps_one_pass', '`min_jumps_one_pass(nums)`: the final version, reached in five leaps from plain recursion.'), NUMS_DOC],
        elements: c => [
            layered(c, {}),
            array('dp', 'dp', [-4.5, -0.8, 0], c('dp'), { color: VIOLET, colorExpr: shadeColor(c), highlightExpr: 'idx >= 0' }),
            label('rec', c('recText'), LEFT), label('table', c('tableText'), LEFT), label('pass', c('passText'), LEFT), label('ask', c('askText'), RIGHT),
        ],
    };

    return scene(plan, {
        title: `Jump Game II (${plan.leaps.length} conceptual leaps)`, description: 'nums[i] is the longest jump allowed from index i, and the last index can be reached. What is the fewest jumps from index 0 to the last index?',
        markdown: `# Jump Game II

${leapDoc(plan)}

**Problem:** \`nums[i]\` is the longest jump allowed from index \`i\`; shorter jumps are allowed too. The last index can always be reached. Find the **fewest jumps** from index 0 to the last index.

**Example:** nums = [${NUMS.join(', ')}] → ${answer} jumps.

## How this scene works

It does not start from the fast answer. It starts from a solution that is plainly correct and slow, and each step after it is one conceptual leap: a new way of seeing the problem that makes a better version possible.

| Step | Version | Time | Space |
|---|---|---|---|
| Prep | one decision: can a jump from j land on i | | |
| Base solution | recursion: a call for each earlier index, no table | O(2ⁿ) | O(n) |
| Leap 1 | fill a table | O(n²) | O(n) |
| Leap 2 | breadth-first search | O(n²) | O(n) |
| Leap 3 | layers as intervals | O(n) | O(1) |
| Leap 4 | the frontier as \`end\` and \`reach\` | O(n) | O(1) |
| Leap 5 | one pass | O(n) | O(1) |
| Compare and reflect | base against final | | |

Each leap step opens the same way, before any new code runs: what to look at in the version you just ran, **the question**, then the **key points** that answer it. Stop on the question and try to answer it yourself first; ask the tutor for a hint if you are stuck (it gives one at a time). Then the improved code runs on the same array.

## The base solution

\`fewest(nums, i)\` is the fewest jumps that reach index \`i\`:

- Index 0 costs 0 jumps.
- Otherwise the last jump leaves from some earlier index \`j\` that can land on \`i\`. Loop over every earlier \`j\`, and for each one that can, make a call for the fewest jumps to \`j\`, plus one. Keep the cheapest.

It is the table of the next step with every \`dp[j]\` still a call.

**Why it is correct.** The last jump of any way to reach \`i\` leaves from some earlier index that can reach \`i\`. Every earlier index gets its turn, so nothing is missed.

**What it costs.** Nothing is remembered, so the fewest jumps to an index is worked out again every time it is needed. Here that is ${c0.calls} calls for ${n} numbers; in the worst case the calls double with each added number. The table needs ${c0.table} checks, and the final version makes ${c0.onePass} loop passes.`,
        prompt: `A Progressive Algorithm Optimization scene on Jump Game II: ${plan.leaps.length} conceptual leaps from plain recursion (exponential) to an O(n) one-pass algorithm. The steps are: a prep step, the base solution, one step per leap (each opens with the question and the key points, then runs the improved code), and a closing compare-and-reflect step. The aim is that the learner could have found each improvement: prefer questions to explanations, give hints one level at a time, and separate what was observed on this one array from what is always true (and why). Follow the instructions of the step on screen.`,
        parts: [prep, base, dp, bfs, interval, frontier, greedy, reflect], recipes: JUMP_RECIPES,
    });
})();

