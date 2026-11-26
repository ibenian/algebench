// Builds scenes/draft/progressive-algorithm-optimization.json: Progressive Algorithm Optimization. One scene per problem; its steps
// start from a base solution and each later step improves it through one conceptual leap (plan.ts), discussing the
// leap's key points before running the improved code. Prints JSON to stdout; build.py formats and writes it.
import { NUMS, distances, RECURSION_SOURCE, recursionTrace, DP_SOURCE, dpTrace, CAN_LAND_SOURCE, canLandTrace, BFS_SOURCE, bfsTrace, INTERVAL_SOURCE, intervalTrace,
    FRONTIER_SOURCE, frontierTrace, GREEDY_SOURCE, greedyTrace, reflectTrace, agreement, cost } from './algorithms.js';
import type { Frame } from './algorithms.js';
import { JUMP_GAME_II } from './plan.js';
import type { Leap, Plan } from './plan.js';
import { codeDerivations } from './derivations.js';

type Json = Record<string, unknown>;

// ── Layout helpers (as in common-algorithm-patterns) ──
const GOLD = '#f1c65b', TEAL = '#77bfae', PINK = '#e67db0', VIOLET = '#b69bea';
/** One colour per layer (the number of jumps an index costs). */
const LAYERS = [GOLD, TEAL, '#9dbde3', PINK, VIOLET, '#e0a071'];
const RANGE = [[-7, 10], [-5, 5], [-2, 2]];
const grid = { id: 'grid', type: 'grid', plane: 'xy', range: [[-7, 10], [-5, 5]], divisions: [17, 10], opacity: 0.09 };
const column = (table: string) => (col: string) => `dataTable('${table}', frame, '${col}')`;
type Col = (col: string) => string;
const marker = (indexName: string, indexExpr: string, color = GOLD, visibleExpr?: string) =>
    ({ type: 'step_marker', indexName, indexExpr, ...(visibleExpr ? { visibleExpr } : {}), color });
const array = (id: string, label: string, origin: number[], from: string, rest: Json): Json =>
    ({ id, type: 'array', itemType: 'number', origin, cellSize: 1.35, fontSize: 16, indexFontSize: 10, label, labelSide: 'left', axisLabels: 'plane',
        lengthExpr: `arrayCount(${from})`, valueExpr: `arrayAt(${from}, idx)`, ...rest });
/** Expression labels at the same position merge into one draggable box. */
const label = (id: string, textExpr: string, position: number[], extra: Json = {}): Json => ({ id, type: 'expression_label', position, textExpr, ...extra });
const LEFT = [-4, -3.4, 0], RIGHT = [3.5, -3.4, 0];
/** The colour of the layer an index is drawn in: reads the frame's `shade` (−1: none). */
const shadeColor = (c: Col) => LAYERS.reduceRight((rest, color, k) => `arrayAt(${c('shade')}, idx) == ${k} ? '${color}' : (${rest})`, `''`);
function lineOf(source: string, text: string): number {
    const i = source.split('\n').findIndex(l => l.includes(text));
    if (i < 0) throw new Error(`no line holds ${JSON.stringify(text)}`);
    return i + 1;
}
/** One section of a code file's teaching structure: the lines from the one holding start to the one holding end. */
const section = (source: string, id: string, title: string, start: string, end: string | null, hint: string): Json =>
    ({ id, title, from: start === '' ? 1 : lineOf(source, start), to: lineOf(source, end ?? start), hint });
const doc = (name: string, text: string): Json => ({ name, text });
function docExpr(source: string, lineText: string, snippet: string, text: string): Json {
    const line = lineOf(source, lineText), col = source.split('\n')[line - 1]!.indexOf(snippet);
    if (col < 0) throw new Error(`line ${line} has no ${JSON.stringify(snippet)}`);
    return { line, col, endCol: col + snippet.length, text };
}
const CLEAR = [{ id: '*' }, { type: 'slider' }];

/** How the tutor handles a leap's step: lead to the idea with one hint at a time; the step's own frames state it. */
const leapPrompt = (leap: Leap, n: number) => `This step is conceptual leap ${n}: ${leap.title}. Its first frames pose the question ("${leap.question}") and then state the key points; the rest runs the improved code. If the learner is still on the opening frames and has not seen the key points, help them find the idea themselves: ask one focused question at a time, and when they are stuck or ask for a hint give the next hint level and no more, in this order: (1) ${leap.hints[0]} (2) ${leap.hints[1]} (3) ${leap.hints[2]} (4) ${leap.hints[3]} (5, only when asked for the answer or after the other four) ${leap.hints[4]} Once they have the idea, check they can justify it: ${leap.validation} Then connect it to the code: what the previous version kept that this one drops, and what that does to the cost (${leap.complexity})`;

/** What a scene's doc says about its leaps: the count first, then the ordered list. */
function leapDoc(plan: Plan): string {
    const rows = plan.leaps.map((leap, k) => `${k + 1}. **${leap.title}.** ${leap.insight} *Cost:* ${leap.complexity}`);
    return `**Conceptual leaps: ${plan.leaps.length}.** From the base solution (${plan.baseline.time} time, ${plan.baseline.space} space) to the final version (${plan.target.time} time, ${plan.target.space} space), one leap per step:\n\n${rows.join('\n')}`;
}

/** The code's names the run does not record but the conditions read: `n = len(nums)`, from the recorded `nums`. */
const codeNames = (p: Part, c: Col): Json => /^\s*n = len\(nums\)$/m.test(p.source) && !('n' in (p.trace[0] ?? {})) ? { codeNames: { n: `arrayCount(${c('nums')})` } } : {};
interface Part { id: string; title: string; description: string; source: string; file: string; trace: Frame[]; elements: (c: Col) => Json[]; sections: Json[]; annotations: Json[]; prompt: string; alternatives?: Json[] }
/** A scene from its plan and its parts (one step each, each with its own table and code file). */
function scene(plan: Plan, o: { title: string; description: string; markdown: string; prompt: string; parts: Part[] }): { scene: Json; files: Json[] } {
    const table = (id: string) => id.replace(/-/g, '_');
    const steps = o.parts.map((p, k) => {
        const c = column(table(p.id));
        return { id: p.id, title: p.title, description: p.description, descriptionExpr: c('message'), prompt: p.prompt,
            sliders: [{ id: 'frame', label: 'Execution state', min: 0, max: p.trace.length - 1, step: 1, default: 0 }],
            codeRef: { file: `${plan.id}-${p.id}`, lineExpr: c('line'), ...codeNames(p, c) }, ...(k ? { remove: CLEAR } : {}), add: p.elements(c) };
    });
    return {
        scene: { id: plan.id, title: o.title, description: o.description, range: RANGE, camera: { position: [0, 0, 16], target: [0, 0, 0] },
            data: Object.fromEntries(o.parts.map(p => [table(p.id), p.trace])), markdown: o.markdown, prompt: o.prompt, elements: [grid], steps,
            stepPlayback: { slider: 'frame', intervalMs: 1200 }, codeRef: steps[0]!.codeRef },
        files: o.parts.map(p => ({ id: `${plan.id}-${p.id}`, path: `${plan.id.replace(/-/g, '_')}/${p.file}`, language: 'python', source: p.source, sections: p.sections, annotations: p.annotations, ...(p.alternatives ? { alternatives: p.alternatives } : {}),
            locations: p.trace.map((f, snapshot) => ({ line: f.line, scene: plan.id, step: p.id, snapshot, label: `${p.title} · ${f.message}` })) })),
    };
}

// ── Jump Game II ──
const jumpGame = (() => {
    const plan = JUMP_GAME_II, n = NUMS.length, d = distances(NUMS), answer = d[n - 1]!, c0 = cost(NUMS), tested = agreement(6, 3);
    const NUMS_DOC = doc('nums', '`nums[i]`: the longest jump allowed from index i. Shorter jumps are allowed too.');
    const keyLabel = (c: Col) => label('key', c('keyText'), [-4, 6.2, 0]);
    /** nums, coloured by layer, with the current layer lit. */
    const layered = (c: Col, rest: Json) => array('nums', 'nums', [-4.5, 1.8, 0], c('nums'), { colorExpr: shadeColor(c), ...rest });
    const last = `${n - 1}`;

    const prep: Part = {
        id: 'prep-can-land', title: 'Prep: can a jump from j land on i', description: 'nums[j] is the LONGEST jump from j: a jump can land on every index after j, up to j + nums[j].',
        source: CAN_LAND_SOURCE, file: 'prep/can_land.py', trace: canLandTrace(NUMS, [[0, 2], [1, 3], [2, 4]]),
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
        id: 'base', title: 'Base solution: pure recursion', description: 'The fewest jumps to index i is one more than the cheapest earlier index that can jump to i. Written with calls only: no loop and no table, so the same question is asked many times.',
        source: RECURSION_SOURCE, file: 'v1_recursion.py', trace: recursionTrace(NUMS),
        alternatives: [{
            id: 'recursion-direction', title: 'Fewest jumps, by pure recursion',
            prompt: 'Both are the same recursion read in opposite directions, with no loop and no table. Bring out what each call means (the fewest jumps to index i, against the fewest jumps from index i to the last index), where each starts, what the extra argument stands in place of (a loop over the earlier indexes, against a loop over the jump lengths), and that both repeat the same questions. Do not name memoization or tables.',
            members: [
                { function: 'fewest', label: 'Backward: jumps to index i', approach: 'Starts from the last index and asks which earlier index made the last jump. This is the version the step traces, and the one the table in the next step fills.', when: 'When the next step is a table filled from index 0 upward.' },
                { function: 'fewest_forward', label: 'Forward: jumps from index i', approach: 'Starts on index 0 and tries each first jump, from the longest allowed length down to 1.', when: 'When reading in the direction of the jumps is easier to follow.' },
            ],
        }, {
            id: 'recursion-first-call', title: 'The first question the recursion is asked',
            prompt: 'Two one-line starts for the same recursion read in opposite directions. Bring out which index each starts on and what its second argument allows at the start. Do not name memoization or tables.',
            members: [
                { function: 'min_jumps_recursive', label: 'Backward: ask about the last index', approach: 'Asks for the fewest jumps to the last index, with every earlier index allowed to make the last jump.' },
                { function: 'min_jumps_forward', label: 'Forward: ask from index 0', approach: 'Asks for the fewest jumps from index 0, with every jump length index 0 allows.' },
            ],
        }],
        prompt: 'The base solution: pure recursion, with no loop and no table. It is correct and very slow. Make sure the learner understands the rule (the last jump to i leaves from some earlier j that can reach i), what the two arguments mean (i: the index asked about; j: the last jump leaves from j or an earlier index), that the call with j − 1 does the work a loop would do, and, from the "asked" row, that the fewest jumps to the same index is asked for again and again. Ask them to predict how many times index 0 will be asked for. Do not name memoization, tables or any later version here: the next step asks the learner to find that.',
        sections: [
            section(RECURSION_SOURCE, 'rc-base', 'Two ends: index 0, and no index left to ask', 'def fewest(', 'return len(nums)', 'Index 0 costs 0 jumps. With no earlier index left, answer "no way yet".'),
            section(RECURSION_SOURCE, 'rc-skip', 'The last jump leaves from before j', 'best = fewest(nums, i, j - 1)', null, 'The same question with one index fewer to ask: this call stands in for a loop.'),
            section(RECURSION_SOURCE, 'rc-take', 'Or it leaves from j', 'if j + nums[j] >= i', 'return best', 'If j can land on i: the fewest jumps to j, plus one. Keep the cheaper.'),
            section(RECURSION_SOURCE, 'rc-ask', 'Ask for the last index', 'def min_jumps_recursive(', 'return fewest(nums, n - 1, n - 2)', 'The fewest jumps to the last index, with every earlier index allowed to make the last jump.'),
            section(RECURSION_SOURCE, 'rc-forward', 'The same recursion, read forward', 'def fewest_forward(', 'return fewest_forward(nums, 0, nums[0])', 'Not traced here. It asks for the fewest jumps from index i to the last index, so it starts on index 0 and tries each first jump. It gives the same answers and repeats the same work.'),
            section(RECURSION_SOURCE, 'rc-memo', 'The first recursion, with a memo', 'def fewest_memo(', 'return fewest_memo(nums, n - 1, n - 2, {})', 'Not traced here. The same calls as fewest, but the fewest jumps to each index is kept in memo the first time it is worked out and read back after that.')],
        annotations: [doc('fewest', '`fewest(nums, i, j)`: the fewest jumps that reach index `i`, when the last jump leaves from index `j` or an earlier one. It remembers nothing between calls.'),
            doc('min_jumps_recursive', '`min_jumps_recursive(nums)`: the fewest jumps from index 0 to the last index, by pure recursion. O(2ⁿ) time in the worst case, O(n) space.'), NUMS_DOC,
            doc('i', 'The index asked about.'), doc('j', 'The latest index still allowed to make the last jump to `i`.'), doc('best', 'The fewest jumps to `i` found so far, in this call.'),
            docExpr(RECURSION_SOURCE, 'best = fewest(nums, i, j - 1)', 'fewest(nums, i, j - 1)', 'The same index `i`, with one index fewer to ask. A loop over `j` would do this; here a call does.'),
            docExpr(RECURSION_SOURCE, 'if j + nums[j] >= i', 'j + nums[j] >= i', 'The farthest a jump from `j` lands is `j + nums[j]`. If that is at or past `i`, a (maybe shorter) jump from `j` lands exactly on `i`.'),
            docExpr(RECURSION_SOURCE, 'best = min(best, fewest(', 'fewest(nums, j, j - 1) + 1', 'The fewest jumps to `j`, worked out by a whole new chain of calls even when it was worked out before, plus the one jump from `j` to `i`.')],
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
        id: 'leap-1', title: `Leap 1: ${plan.leaps[0]!.title.toLowerCase()}`, description: 'Only n different answers exist, one per index: store each in dp[i], filling from left to right. The calls become a loop and a lookup. O(n²).',
        source: DP_SOURCE, file: 'v2_table.py', trace: dpTrace(NUMS), prompt: leapPrompt(plan.leaps[0]!, 1),
        sections: [
            section(DP_SOURCE, 'dp-table', 'The table: dp[i] = fewest jumps to i', 'def min_jumps_table(', 'dp = [0] * n', 'One entry per index; dp[0] = 0 because we start there.'),
            section(DP_SOURCE, 'dp-each', 'For each index, ask every earlier one', 'for i in range(1, n)', 'best = min(best, dp[j] + 1)', 'best starts above any real answer; each j that can jump to i offers dp[j] + 1.'),
            section(DP_SOURCE, 'dp-store', 'Keep the cheapest', 'dp[i] = best', null, 'Store the fewest jumps for i.'),
            section(DP_SOURCE, 'dp-answer', 'The answer', 'return dp[n - 1]', null, 'The entry for the last index.')],
        annotations: [doc('min_jumps_table', '`min_jumps_table(nums)`: the fewest jumps from index 0 to the last index, by filling a table. O(n²) time, O(n) space.'), NUMS_DOC,
            doc('dp', '`dp[i]`: the fewest jumps that reach index i.'), doc('i', 'The index whose dp entry is being filled.'), doc('j', 'An earlier index, asked whether it can jump to i.'), doc('best', 'The fewest jumps to i found so far.'),
            docExpr(DP_SOURCE, 'if j + nums[j] >= i', 'j + nums[j] >= i', 'The same test as in the recursion: can a jump from `j` land on `i`?'),
            docExpr(DP_SOURCE, 'best = min(best, dp[j] + 1)', 'dp[j] + 1', 'Where the recursion made the call `fewest(nums, j, j - 1)`, this reads the stored answer: the fewest jumps to `j`, plus the one jump from `j` to `i`.'),
            docExpr(DP_SOURCE, 'for j in range(i)', 'range(i)', 'Where the recursion stepped `j` down with a call each time, this is a loop over every earlier index.'),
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
        source: BFS_SOURCE, file: 'v3_bfs.py', trace: bfsTrace(NUMS, d), prompt: leapPrompt(plan.leaps[1]!, 2),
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
        source: INTERVAL_SOURCE, file: 'v4_layers.py', trace: intervalTrace(NUMS), prompt: leapPrompt(plan.leaps[2]!, 3),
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
        source: FRONTIER_SOURCE, file: 'v5_frontier.py', trace: frontierTrace(NUMS), prompt: leapPrompt(plan.leaps[3]!, 4),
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
        source: GREEDY_SOURCE, file: 'v6_one_pass.py', trace: greedyTrace(NUMS), prompt: leapPrompt(plan.leaps[4]!, 5),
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
        source: GREEDY_SOURCE, file: 'final.py', trace: reflectTrace(NUMS, tested),
        prompt: 'The closing step. The learner is asked six reflection questions, one per frame; they answer in the chat. For each: let them answer in their own words first, say what is right in it, and fill in what is missing, briefly. The answers: (1) the fewest jumps to an index depends only on that index, so there are only n different answers and none ever changes; stored once, every later ask is a lookup, and filling left to right has every needed answer ready; (2) breadth-first search was no faster, but it exposed layers, which have structure the table hides; (3) nums[i] is a maximum, so shortening a last jump reaches i − 1 in the same number of jumps, so distance never decreases and layers are unbroken runs; (4) a layer that is an interval is its two ends, and the next end is the largest i + nums[i] over it; (5) it builds exactly the breadth-first layers, and breadth-first layers are shortest distances; (6) any of: storing the answers of overlapping subproblems, turning a recurrence into a shortest-path problem, finding a monotone quantity, replacing a set by its boundary, merging nested loops whose index only moves forward. Ask for a concrete other problem.',
        sections: [section(GREEDY_SOURCE, 'fn-all', 'The final version', 'def min_jumps_one_pass(', 'return jumps', 'One pass: push reach on every index; at i == end count a jump and move end to reach.')],
        annotations: [doc('min_jumps_one_pass', '`min_jumps_one_pass(nums)`: the final version, reached in five leaps from pure recursion.'), NUMS_DOC],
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
| Base solution | pure recursion: no loop, no table | O(2ⁿ) | O(n) |
| Leap 1 | fill a table | O(n²) | O(n) |
| Leap 2 | breadth-first search | O(n²) | O(n) |
| Leap 3 | layers as intervals | O(n) | O(1) |
| Leap 4 | the frontier as \`end\` and \`reach\` | O(n) | O(1) |
| Leap 5 | one pass | O(n) | O(1) |
| Compare and reflect | base against final | | |

Each leap step opens the same way, before any new code runs: what to look at in the version you just ran, **the question**, then the **key points** that answer it. Stop on the question and try to answer it yourself first; ask the tutor for a hint if you are stuck (it gives one at a time). Then the improved code runs on the same array.

## The base solution

\`fewest(nums, i, j)\` is the fewest jumps that reach index \`i\` when the last jump leaves from index \`j\` or an earlier one. It is written with calls only, no loop:

- Index 0 costs 0 jumps. With no earlier index left to ask (\`j < 0\`), the answer is "no way yet".
- Otherwise the last jump leaves from before \`j\` (the same question with \`j − 1\`), or from \`j\` itself when \`j\` can land on \`i\`: the fewest jumps to \`j\`, plus one. Keep the cheaper.

**Why it is correct.** The last jump of any way to reach \`i\` leaves from some earlier index that can reach \`i\`. Every earlier index gets its turn, so nothing is missed.

**What it costs.** Nothing is remembered, so the fewest jumps to an index is worked out again every time it is needed. Here that is ${c0.calls} calls for ${n} numbers; in the worst case the calls double with each added number. The table needs ${c0.table} checks, and the final version makes ${c0.onePass} loop passes.`,
        prompt: `A Progressive Algorithm Optimization scene on Jump Game II: ${plan.leaps.length} conceptual leaps from pure recursion (exponential) to an O(n) one-pass algorithm. The steps are: a prep step, the base solution, one step per leap (each opens with the question and the key points, then runs the improved code), and a closing compare-and-reflect step. The aim is that the learner could have found each improvement: prefer questions to explanations, give hints one level at a time, and separate what was observed on this one array from what is always true (and why). Follow the instructions of the step on screen.`,
        parts: [prep, base, dp, bfs, interval, frontier, greedy, reflect],
    });
})();

// ── Concept graph: the problem, each version, and the idea each leap rests on. A leap joins two versions through
// the idea that justifies it. ──
const version = (k: number) => `pad.jump-game-ii.v${k + 1}`, idea = (leap: Leap) => `pad.${leap.concept.replace(/_/g, '-')}`;
const VERSION_LABELS = ['Pure recursion (no loop, no table)', 'Jump table (dynamic programming)', 'Breadth-first search over jumps', 'Layers as intervals', 'Frontier: end and reach', 'One-pass greedy'];
// The ids every lesson shares (dsa.*): the problem and the general techniques. They join this lesson's concepts to
// the other lessons' in the Global graph; the versions and leap ideas (pad.*) are this lesson's own.
const PROBLEM = 'dsa.jump-game-ii';
const SHARED: { id: string; label: string; definition: string; versions: number[] }[] = [
    { id: 'dsa.recursion', label: 'Recursion', definition: 'A function calling itself on a smaller problem.', versions: [0] },
    { id: 'dsa.dynamic-programming', label: 'Dynamic Programming', definition: 'Answering each smaller question once and keeping the answer, so later questions reuse it.', versions: [1] },
    { id: 'dsa.bfs', label: 'Breadth-First Search', definition: 'Reaching positions in order of how many moves they are from the start, one layer at a time.', versions: [2, 3] },
    { id: 'dsa.greedy', label: 'Greedy', definition: 'Taking the best choice available at each point, with a reason it never has to be undone.', versions: [5] },
];
const KNOWLEDGE_GRAPH: Json = {
    mainConcept: PROBLEM,
    concepts: [
        { id: PROBLEM, label: 'Jump Game II', category: 'problem', definition: 'Each value is the longest jump from its index, and the last index can be reached; what is the fewest jumps that get there?', refs: [{ scene: 0, label: 'Jump Game II' }] },
        ...VERSION_LABELS.map((text, k) => ({ id: version(k), label: text, category: 'technique', refs: [{ scene: 0, step: k + 1, label: text }] })),
        ...SHARED.map(c => ({ id: c.id, label: c.label, category: 'technique', definition: c.definition, refs: c.versions.map(k => ({ scene: 0, step: k + 1, label: VERSION_LABELS[k]! })) })),
        ...JUMP_GAME_II.leaps.map((leap, k) => ({ id: idea(leap), label: leap.title, category: 'invariant', definition: leap.property, refs: [{ scene: 0, step: k + 2, label: `Leap ${k + 1}` }] })),
    ],
    relations: [
        ...VERSION_LABELS.map((_, k) => ({ source: version(k), target: PROBLEM, type: 'solves' })),
        ...SHARED.flatMap(c => c.versions.map(k => ({ source: version(k), target: c.id, type: 'uses' }))),
        ...JUMP_GAME_II.leaps.flatMap((leap, k) => [
            { source: version(k), target: version(k + 1), type: 'prerequisite-of', description: `Leap ${k + 1}: ${leap.title}.` },
            { source: version(k + 1), target: idea(leap), type: 'uses', description: leap.insight },
        ]),
    ],
};

// The derivations between the versions (derivations.ts): offered from the code in hand by Type along.
const CODE_DERIVATIONS = codeDerivations(JUMP_GAME_II, part => `${JUMP_GAME_II.id}-${part}`, idea);

process.stdout.write(JSON.stringify({ title: 'Progressive Algorithm Optimization', knowledgeGraph: KNOWLEDGE_GRAPH, codeFiles: jumpGame.files, codeDerivations: CODE_DERIVATIONS, scenes: [jumpGame.scene] }));
