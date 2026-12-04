// Builds scenes/draft/progressive-algorithm-optimization.json: Progressive Algorithm Optimization. One scene per problem; its steps
// start from a base solution and each later step improves it through one conceptual leap (plan.ts), discussing the
// leap's key points before running the improved code. Prints JSON to stdout; build.py formats and writes it.
import { NUMS, distances, RECURSION_SOURCE, recursionTrace, DP_SOURCE, dpTrace, CAN_LAND_SOURCE, canLandTrace, BFS_SOURCE, bfsTrace, INTERVAL_SOURCE, intervalTrace,
    FRONTIER_SOURCE, frontierTrace, GREEDY_SOURCE, greedyTrace, reflectTrace, agreement, cost } from './algorithms.js';
import type { Frame } from './algorithms.js';
import { HEIGHTS, waterOver, WATER_AT_SOURCE, waterAtTrace, BRUTE_SOURCE, bruteTrace, PREFIX_SOURCE, prefixTrace, ONE_ARRAY_SOURCE, oneTableTrace,
    TWO_POINTER_SOURCE, twoPointerTrace, rainReflectTrace, rainAgreement, rainCost } from './rain-water.js';
import { rainIllustrations } from './rain-illustrations.js';
import { jumpIllustrations } from './jump-illustrations.js';
import { JUMP_GAME_II, TRAPPING_RAIN_WATER } from './plan.js';
import type { Leap, Plan } from './plan.js';
import { codeDerivations } from './derivations.js';
import { JUMP_RECIPES, RAIN_RECIPES } from './recipes.js';

type Json = Record<string, unknown>;

// ── Layout helpers (as in common-algorithm-patterns) ──
const GOLD = '#f1c65b', TEAL = '#77bfae', PINK = '#e67db0', VIOLET = '#b69bea';
/** One colour per layer (the number of jumps an index costs). */
const LAYERS = [GOLD, TEAL, '#9dbde3', PINK, VIOLET, '#e0a071'];
const RANGE = [[-7, 10], [-5, 5], [-2, 2]];
const grid = { id: 'grid', type: 'grid', plane: 'xy', range: [[-7, 10], [-5, 5]], divisions: [17, 10], opacity: 0.09 };
/** A file's Algorithm Recipe (recipes.ts), by its scene and file name; none for a file without one. */
const recipeOf = (scene: string, file: string): Json => {
    const r = (scene === 'jump-game-ii' ? JUMP_RECIPES : RAIN_RECIPES)[file];
    return r ? { recipe: r } : {};
};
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

/** The code's names the run does not record but the conditions read: `n = len(nums)`, from the recorded list (`nums`, `height`). */
const codeNames = (p: Part, c: Col): Json => {
    const of = /^\s*n = len\((\w+)\)$/m.exec(p.source)?.[1];
    return of && of in (p.trace[0] ?? {}) && !('n' in (p.trace[0] ?? {})) ? { codeNames: { n: `arrayCount(${c(of)})` } } : {};
};
interface Part { id: string; title: string; description: string; source: string; file: string; trace: Frame[]; elements: (c: Col) => Json[]; sections: Json[]; annotations: Json[]; prompt: string; alternatives?: Json[]; structure?: Json }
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
        files: o.parts.map(p => ({ id: `${plan.id}-${p.id}`, path: `${plan.id.replace(/-/g, '_')}/${p.file}`, language: 'python', source: p.source, sections: p.sections, annotations: p.annotations, ...(p.alternatives ? { alternatives: p.alternatives } : {}), ...(p.structure ? { structure: p.structure } : {}), ...recipeOf(plan.id, p.file),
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
        parts: [prep, base, dp, bfs, interval, frontier, greedy, reflect],
    });
})();

// ── Trapping Rain Water ──
const rainWater = (() => {
    const plan = TRAPPING_RAIN_WATER, n = HEIGHTS.length, total = waterOver(HEIGHTS).reduce((a, b) => a + b, 0), c0 = rainCost(HEIGHTS), tested = rainAgreement(6, 3);
    const HEIGHT_DOC = doc('height', '`height[i]`: how tall bar i is. Each bar is one unit wide.');
    const keyLabel = (c: Col) => label('key', c('keyText'), [-4, 6.2, 0]);
    // The bars, drawn above the height row: one column per index, and the water settled over each so far (water[i] < 0: not yet).
    const X0 = -4.5, PITCH = 1.35, HALF = 0.525, FLOOR = 1.7, DEPTH = 0.22, UNIT = 0.75, WATER = '#3d9bff';
    const rect = (x: number, y0: number | string, y1: number | string) => [[`${x - HALF}`, `${y0}`, '0'], [`${x + HALF}`, `${y0}`, '0'], [`${x + HALF}`, `${y1}`, '0'], [`${x - HALF}`, `${y1}`, '0']];
    // Bars and water built of unit blocks, each with the depth of an array cell, so the water can be counted in units.
    // Water block j over bar k shows once water[k] > j (water[k] < 0: not worked out yet).
    const GAP = 0.07, TOP = Math.max(...HEIGHTS);
    const block = (x: number, u: number, show?: string) => rect(x, `${FLOOR + u * UNIT + GAP / 2}`, show ? `${FLOOR + u * UNIT + GAP / 2} + (${show} ? ${UNIT - GAP} : 0)` : `${FLOOR + (u + 1) * UNIT - GAP / 2}`);
    const bars = (c: Col): Json[] => [
        { id: 'floor', type: 'animated_polygon', vertices: [[`${X0 - HALF}`, `${FLOOR - 0.08}`, '0'], [`${X0 + (n - 1) * PITCH + HALF}`, `${FLOOR - 0.08}`, '0'], [`${X0 + (n - 1) * PITCH + HALF}`, `${FLOOR}`, '0'], [`${X0 - HALF}`, `${FLOOR}`, '0']], color: '#7f93aa', opacity: 0.9, thickness: DEPTH },
        ...HEIGHTS.flatMap((h, k): Json[] => {
            const x = X0 + k * PITCH;
            return [
                ...Array.from({ length: h }, (_, u) => ({ id: `bar-${k}-${u}`, type: 'animated_polygon', vertices: block(x, u), color: '#6b7787', opacity: 0.95, thickness: DEPTH })),
                ...Array.from({ length: TOP - h }, (_, j) => ({ id: `water-${k}-${j}`, type: 'animated_polygon', vertices: block(x, h + j, `arrayAt(${c('water')}, ${k}) > ${j}`), color: WATER, opacity: 0.85, thickness: DEPTH })),
            ];
        }),
    ];
    /** A level line across the bars at height `level` (in units), spanning bars `from`..`to`: hidden while level < 0. */
    const levelLine = (id: string, level: string, from: string, to: string, color: string): Json => {
        const y0 = `(${FLOOR} + ${level} * ${UNIT} - 0.08)`, y1 = `(${FLOOR} + ${level} * ${UNIT} + 0.08)`;
        const x0 = `(${level} >= 0 ? ${X0 - HALF - 0.15} + ${from} * ${PITCH} : 0)`, x1 = `(${level} >= 0 ? ${X0 + HALF + 0.15} + ${to} * ${PITCH} : 0)`;
        return { id, type: 'animated_polygon', vertices: [[x0, y0, '0'], [x1, y0, '0'], [x1, y1, '0'], [x0, y1, '0']], color, opacity: 0.95, thickness: 0.32 };
    };
    /** Each filled table entry as a level over its own column: `left` on the left half, `right` on the right half. */
    const tableLevels = (c: Col, sides: { left?: boolean } = { left: true }): Json[] => HEIGHTS.flatMap((_, k): Json[] => {
        const x = X0 + k * PITCH;
        const seg = (id: string, level: string, xa: number, xb: number, color: string): Json => {
            const y0 = `(${FLOOR} + ${level} * ${UNIT} - 0.08)`, y1 = `(${FLOOR} + ${level} * ${UNIT} + 0.08)`;
            const x0 = `(${level} >= 0 ? ${xa} : 0)`, x1 = `(${level} >= 0 ? ${xb} : 0)`;
            return { id, type: 'animated_polygon', vertices: [[x0, y0, '0'], [x1, y0, '0'], [x1, y1, '0'], [x0, y1, '0']], color, opacity: 0.95, thickness: 0.32 };
        };
        return [...(sides.left ? [seg(`left-${k}`, `arrayAt(${c('left')}, ${k})`, x - HALF - 0.1, x, PINK)] : []), seg(`right-${k}`, `arrayAt(${c('right')}, ${k})`, x, x + HALF + 0.1, TEAL)];
    });
    const heights = (rest: Json) => (c: Col) => array('height', 'height', [X0, 0.4, 0], c('height'), rest);
    const ROW2 = [X0, -1.1, 0], ROW3 = [X0, -2.6, 0], LO = [-4, -4.3, 0], RO = [3.5, -4.3, 0];
    const ILL = rainIllustrations(HEIGHTS);
    const settled = (c: Col) => `arrayAt(${c('water')}, idx) >= 0 ? '${TEAL}' : ''`;

    const prep: Part = {
        id: 'prep-water-at', title: 'Prep: the water over one bar', description: 'Water over a bar rises to the LOWER of its two walls: the tallest bar at or left of it, and the tallest at or right of it.',
        source: WATER_AT_SOURCE, file: 'prep/water_at.py', structure: ILL.prep, trace: waterAtTrace(HEIGHTS, [1, 2, 6, 4]),
        prompt: 'A prep step: one decision per call, nothing to scan. Make sure the learner sees that water over a bar stands at the LOWER of its two walls (it would spill over the lower one), and that each wall counts the bar itself, so the answer is never negative. Ask them to predict each call\'s answer first.',
        sections: [section(WATER_AT_SOURCE, 'wa-level', 'The level: the lower wall', 'def water_at(', 'level = min(left_wall, right_wall)', 'Water higher than the lower wall would spill over it.'),
            section(WATER_AT_SOURCE, 'wa-out', 'Less the bar', 'return level - h', null, 'The bar fills the bottom of the column; water fills the rest up to the level.')],
        annotations: [doc('water_at', '`water_at(left_wall, right_wall, h)`: the water over one bar of height `h`, between walls of the given heights. One decision; the versions below make it for every bar.'),
            doc('left_wall', 'The tallest bar at or left of this one.'), doc('right_wall', 'The tallest bar at or right of this one.'), doc('h', 'The height of this bar.'), doc('level', 'How high the water stands over this bar.'),
            docExpr(WATER_AT_SOURCE, 'level = min(left_wall, right_wall)', 'min(left_wall, right_wall)', 'The lower wall: water higher than it would run off over it.')],
        elements: c => [
            ...bars(c),
            heights({ highlightExpr: `idx == ${c('i')}`, markers: [marker('i', c('i'), GOLD, `${c('i')} >= 0`), marker('left wall bar', c('lw'), PINK, `${c('lw')} >= 0`), marker('right wall bar', c('rw'), TEAL, `${c('rw')} >= 0`)] })(c),
            label('call', c('callText'), LO), label('level', c('levelText'), LO), label('out', c('outText'), RO),
        ],
    };

    const base: Part = {
        id: 'base', title: 'Base solution: scan for both walls', description: 'For every bar, scan left for the tallest bar and scan right for the tallest bar, then add the water over it. Nothing is kept between bars.',
        source: BRUTE_SOURCE, file: 'v1_scans.py', structure: ILL.base, trace: bruteTrace(HEIGHTS),
        prompt: 'The base solution: for each bar, two scans for its walls. It is correct and O(n²). Make sure the learner understands the rule (water = lower wall − bar, each wall counting the bar itself) and, from the "read" row, that every bar is read n + 1 times: neighbouring bars repeat almost the same scans. Ask them to predict how many times bar 0 will be read in all. Do not name running maxima, tables or two pointers here: the next step asks the learner to find that.',
        sections: [
            section(BRUTE_SOURCE, 'bs-each', 'Every bar on its own', 'def trap_brute(', 'for i in range(n)', 'The total starts at 0; each bar is taken in turn.'),
            section(BRUTE_SOURCE, 'bs-left', 'Scan left for its left wall', 'left = 0', 'left = max(left, height[k])', 'The tallest bar from 0 up to i.'),
            section(BRUTE_SOURCE, 'bs-right', 'Scan right for its right wall', 'right = 0', 'right = max(right, height[k])', 'The tallest bar from i to the end.'),
            section(BRUTE_SOURCE, 'bs-add', 'Add its water', 'total += min(left, right) - height[i]', 'return total', 'The lower wall less the bar.')],
        annotations: [doc('trap_brute', '`trap_brute(height)`: the water held, bar by bar, with two scans per bar. O(n²) time, O(1) space.'), HEIGHT_DOC,
            doc('left', 'The tallest bar at or left of `i` found so far in this scan.'), doc('right', 'The tallest bar at or right of `i` found so far in this scan.'), doc('total', 'The water counted so far.'),
            doc('i', 'The bar whose water is being worked out.'), doc('k', 'The bar a scan is reading.'),
            docExpr(BRUTE_SOURCE, 'for k in range(i + 1)', 'range(i + 1)', 'Every bar from 0 to `i`, read again for every `i`: the scan for `i + 1` repeats this one and reads one bar more.'),
            docExpr(BRUTE_SOURCE, 'total += min(left, right) - height[i]', 'min(left, right) - height[i]', 'The rule from the prep step. Never negative: both walls count bar `i` itself.')],
        elements: c => [
            ...bars(c),
            // The walls as levels: left over the bars its scan has covered (0..k, then 0..i), right over i..k (then to the
            // end); once both are in, the highest the water may stand over bar i, min(left, right), across that column.
            levelLine('left-max', c('left'), '0', `(${c('side')} == 0 ? ${c('k')} : ${c('i')})`, PINK),
            levelLine('right-max', c('right'), c('i'), `(${c('side')} == 1 ? ${c('k')} : ${n - 1})`, TEAL),
            levelLine('max-level', c('level'), c('i'), c('i'), GOLD),
            heights({ highlightExpr: `(${c('side')} == 0 and idx <= ${c('k')}) or (${c('side')} == 1 and idx >= ${c('i')} and idx <= ${c('k')})`,
                markers: [marker('i', c('i'), GOLD, `${c('i')} >= 0`), marker('k', c('k'), PINK, `${c('k')} >= 0`)] })(c),
            // How many times each bar was read: pink once it is more than one.
            array('read', 'read', ROW2, c('looked'), { color: VIOLET, highlightExpr: `arrayAt(${c('looked')}, idx) > 0`, colorExpr: `arrayAt(${c('looked')}, idx) > 1 ? '${PINK}' : ''` }),
            label('i', c('iText'), LO), label('wall', c('wallText'), LO), label('total', c('totalText'), RO), label('looks', c('looksText'), RO),
        ],
    };

    const tables: Part = {
        id: 'leap-1', title: `Leap 1: ${plan.leaps[0]!.title.toLowerCase()}`, description: 'The tallest bar at or left of i + 1 is the taller of the answer for i and bar i + 1: fill a table of left walls from the left and one of right walls from the right. O(n).',
        source: PREFIX_SOURCE, file: 'v2_two_tables.py', structure: ILL.tables, trace: prefixTrace(HEIGHTS), prompt: leapPrompt(plan.leaps[0]!, 1),
        sections: [
            section(PREFIX_SOURCE, 'pf-empty', 'No bars, no water', 'def trap_prefix(', 'return 0', 'The tables below need at least one bar.'),
            section(PREFIX_SOURCE, 'pf-left', 'Left walls, from the left', 'left = [0] * n', 'left[i] = max(left[i - 1], height[i])', 'Each entry is the one before it or the bar itself, whichever is taller.'),
            section(PREFIX_SOURCE, 'pf-right', 'Right walls, from the right', 'right = [0] * n', 'right[i] = max(right[i + 1], height[i])', 'The same, mirrored.'),
            section(PREFIX_SOURCE, 'pf-sum', 'Add the water, by lookups', 'total = 0', 'return total', 'The same rule as the scans, with both walls read from the tables.')],
        annotations: [doc('trap_prefix', '`trap_prefix(height)`: the walls kept as running maxima in two tables. O(n) time, O(n) space.'), HEIGHT_DOC,
            doc('left', '`left[i]`: the tallest bar at or left of i.'), doc('right', '`right[i]`: the tallest bar at or right of i.'), doc('total', 'The water counted so far.'), doc('i', 'The bar being filled in or summed.'),
            docExpr(PREFIX_SOURCE, 'left[i] = max(left[i - 1], height[i])', 'max(left[i - 1], height[i])', 'Where the scan read bars 0..i again, this reads ONE bar: the answer for `i − 1` already covers the rest.'),
            docExpr(PREFIX_SOURCE, 'for i in range(n - 2, -1, -1)', 'range(n - 2, -1, -1)', 'From the second-last bar down to 0: each right wall needs the one to its right first.')],
        elements: c => [
            keyLabel(c), ...bars(c),
            // The tables drawn as levels: left[k] (pink) and right[k] (teal) over column k once filled; while summing,
            // the highest the water may stand over bar i, min(left[i], right[i]) (gold).
            ...tableLevels(c), levelLine('max-level', c('level'), c('i'), c('i'), GOLD),
            heights({ markers: [marker('i', c('i'), GOLD, `${c('i')} >= 0`)] })(c),
            array('left', 'left', ROW2, c('left'), { color: VIOLET, highlightExpr: `arrayAt(${c('left')}, idx) >= 0`, markers: [marker('i', c('i'), GOLD, `${c('phase')} == 0 or ${c('phase')} == 2`)] }),
            array('right', 'right', ROW3, c('right'), { color: VIOLET, highlightExpr: `arrayAt(${c('right')}, idx) >= 0`, markers: [marker('i', c('i'), GOLD, `${c('phase')} >= 1`)] }),
            label('i', c('iText'), LO), label('step', c('stepText'), LO), label('total', c('totalText'), RO), label('reads', c('readsText'), RO),
        ],
    };

    const oneTable: Part = {
        id: 'leap-2', title: `Leap 2: ${plan.leaps[1]!.title.toLowerCase()}`, description: 'The final pass reads left[] in the order it was written, so one running maximum does for it. One table is left.',
        source: ONE_ARRAY_SOURCE, file: 'v3_one_table.py', structure: ILL.oneTable, trace: oneTableTrace(HEIGHTS), prompt: leapPrompt(plan.leaps[1]!, 2),
        sections: [
            section(ONE_ARRAY_SOURCE, 'ot-right', 'Right walls, from the right', 'def trap_one_table(', 'right[i] = max(right[i + 1], height[i])', 'As before.'),
            section(ONE_ARRAY_SOURCE, 'ot-pass', 'One pass, carrying the left wall', 'total = 0', 'total += min(left, right[i]) - height[i]', 'left is the tallest bar seen so far: exactly left[i] of the last version.'),
            section(ONE_ARRAY_SOURCE, 'ot-answer', 'The answer', 'return total', null, 'The water counted.')],
        annotations: [doc('trap_one_table', '`trap_one_table(height)`: the right walls in a table, the left wall as a running maximum. O(n) time, O(n) space.'), HEIGHT_DOC,
            doc('right', '`right[i]`: the tallest bar at or right of i.'), doc('left', 'The tallest bar seen so far, from the left: one number, not a table.'), doc('total', 'The water counted so far.'), doc('i', 'The bar being summed.'),
            docExpr(ONE_ARRAY_SOURCE, 'left = max(left, height[i])', 'max(left, height[i])', 'The same update as `left[i] = max(left[i − 1], height[i])`, kept in one number because only the latest value is ever read.')],
        elements: c => [
            keyLabel(c), ...bars(c),
            // The right table as levels, right[k] (teal) on the right half of column k once filled; the left wall, now one
            // running number, as a level over the bars the pass has covered (pink); and while summing, the highest the
            // water may stand over bar i, min(left, right[i]) (gold).
            ...tableLevels(c, { left: false }), levelLine('left-max', c('left'), '0', c('i'), PINK), levelLine('max-level', c('level'), c('i'), c('i'), GOLD),
            heights({ highlightExpr: `${c('phase')} == 2 and idx <= ${c('i')}`, markers: [marker('i', c('i'), GOLD, `${c('i')} >= 0`)] })(c),
            array('right', 'right', ROW2, c('right'), { color: VIOLET, highlightExpr: `arrayAt(${c('right')}, idx) >= 0`, markers: [marker('i', c('i'), GOLD, `${c('i')} >= 0`)] }),
            label('i', c('iText'), LO), label('left', c('leftText'), LO), label('step', c('stepText'), RO), label('total', c('totalText'), RO),
        ],
    };

    const pointers: Part = {
        id: 'leap-3', title: `Leap 3: ${plan.leaps[2]!.title.toLowerCase()}`, description: 'Only the lower wall decides the water. Walk in from both ends; the side with the lower wall settles its bar. O(n) time, O(1) space.',
        source: TWO_POINTER_SOURCE, file: 'v4_two_pointers.py', structure: ILL.pointers, trace: twoPointerTrace(HEIGHTS), prompt: leapPrompt(plan.leaps[2]!, 3),
        sections: [
            section(TWO_POINTER_SOURCE, 'tp-start', 'One pointer at each end', 'def trap_two_pointers(', 'total = 0', 'No wall seen yet on either side.'),
            section(TWO_POINTER_SOURCE, 'tp-walls', 'Push both walls', 'while left < right', 'right_max = max(right_max, height[right])', 'The tallest bar each side has passed, counting the bar its pointer is on.'),
            section(TWO_POINTER_SOURCE, 'tp-left', 'The left wall is lower: settle the left bar', 'if left_max <= right_max', 'left += 1', 'The right side already has a bar at least left_max tall.'),
            section(TWO_POINTER_SOURCE, 'tp-right', 'Otherwise settle the right bar', 'else:', 'right -= 1', 'The mirror image.'),
            section(TWO_POINTER_SOURCE, 'tp-answer', 'The answer', 'return total', null, 'The pointers meet on a tallest bar, which holds no water.')],
        annotations: [doc('trap_two_pointers', '`trap_two_pointers(height)`: the final version. O(n) time, O(1) space.'), HEIGHT_DOC,
            doc('left', 'The left pointer: bars before it are settled.'), doc('right', 'The right pointer: bars after it are settled.'),
            doc('left_max', 'The tallest bar at or left of the left pointer: the exact left wall of that bar.'), doc('right_max', 'The tallest bar at or right of the right pointer.'), doc('total', 'The water counted so far.'),
            docExpr(TWO_POINTER_SOURCE, 'if left_max <= right_max', 'left_max <= right_max', 'The left wall is the lower one. `right_max` is the height of a real bar further right, so the true right wall of bar `left` is at least as tall: the water is `left_max − height[left]`.'),
            docExpr(TWO_POINTER_SOURCE, 'while left < right', 'left < right', 'The bar where the pointers meet is a tallest bar (the taller side never moves past one), so it holds no water and is not visited.')],
        elements: c => [
            keyLabel(c), ...bars(c),
            // The tallest bar each side has passed, drawn as a level over the bars that side has covered.
            levelLine('left-max', c('left_max'), '0', c('left'), PINK), levelLine('right-max', c('right_max'), c('right'), String(n - 1), TEAL),
            heights({ colorExpr: settled(c), highlightExpr: `${c('left')} >= 0 and idx >= ${c('left')} and idx <= ${c('right')}`,
                markers: [marker('left', c('left'), PINK, `${c('left')} >= 0`), marker('right', c('right'), TEAL, `${c('right')} >= 0`)] })(c),
            label('ptr', c('ptrText'), LO), label('max', c('maxText'), LO), label('cmp', c('cmpText'), RO, { highlightExpr: `${c('side')} >= 0` }), label('total', c('totalText'), RO),
        ],
    };

    const reflect: Part = {
        id: 'compare', title: 'Compare and reflect', description: 'The base solution and the final version on the same bars, and five questions to answer in your own words.',
        source: TWO_POINTER_SOURCE, file: 'final.py', structure: ILL.final, trace: rainReflectTrace(HEIGHTS, tested),
        prompt: 'The closing step. The learner is asked five reflection questions, one per frame; they answer in the chat. For each: let them answer in their own words first, say what is right in it, and fill in what is missing, briefly. The answers: (1) the tallest bar at or left of i + 1 is the taller of the answer for i and bar i + 1, so each answer is built from the last with one read (a running maximum); (2) when the time saved is worth n extra numbers, and when a later step can often take the space back, as here; (3) the pass that reads left[] runs in the same direction it was written, so only its latest value is ever needed; right[] runs the other way; (4) water is decided by the lower wall, and once the other side has a bar at least that tall the taller wall\'s exact height cannot change the answer; (5) any of: running maxima or prefix sums for repeated range questions, dropping a table read in the order it was written, two pointers that settle the side known to be limiting (Container With Most Water is close). Ask for a concrete other problem.',
        sections: [section(TWO_POINTER_SOURCE, 'tp-all', 'The final version', 'def trap_two_pointers(', 'return total', 'Two pointers; the side with the lower wall settles its bar and moves inward.')],
        annotations: [doc('trap_two_pointers', '`trap_two_pointers(height)`: the final version, reached in three leaps from the scans.'), HEIGHT_DOC],
        elements: c => [
            ...bars(c), heights({})(c),
            array('water', 'water', ROW2, c('water'), { color: WATER, highlightExpr: `arrayAt(${c('water')}, idx) > 0` }),
            label('scan', c('scanText'), LO), label('table', c('tableText'), LO), label('ptr', c('ptrText'), LO), label('ask', c('askText'), RO),
        ],
    };

    return scene(plan, {
        title: `Trapping Rain Water (${plan.leaps.length} conceptual leaps)`, description: 'height[i] is the height of bar i, each one unit wide. After rain, how many units of water stay between the bars?',
        markdown: `# Trapping Rain Water

${leapDoc(plan)}

**Problem:** \`height[i]\` is the height of bar \`i\`; every bar is one unit wide. Rain fills the dips between bars. How many **units of water** stay?

**Example:** height = [${HEIGHTS.join(', ')}] → ${total} units.

## How this scene works

As in the other scenes, it starts from a solution that is plainly correct and slow, and each step after it is one conceptual leap.

| Step | Version | Time | Space |
|---|---|---|---|
| Prep | one decision: the water over one bar | | |
| Base solution | scan for both walls of every bar | O(n²) | O(1) |
| Leap 1 | running maxima in two tables | O(n) | O(n) |
| Leap 2 | one table and one running maximum | O(n) | O(n) |
| Leap 3 | two pointers | O(n) | O(1) |
| Compare and reflect | base against final | | |

Each leap step opens with what to look at in the version you just ran, **the question**, and then the **key points**. Stop on the question and try it yourself first; the tutor gives hints one at a time.

## The rule

The water over bar \`i\` rises to the lower of its two walls and spills over it: the tallest bar at or left of \`i\`, and the tallest bar at or right of \`i\`. So the water over bar \`i\` is

\`min(tallest at or left of i, tallest at or right of i) − height[i]\`

It is never negative, because both walls count bar \`i\` itself. Every version works out the same walls; they differ in how.

**What the base solution costs.** Two scans per bar: ${c0.reads} bar reads for ${n} bars. The two-pointer version takes ${c0.steps} steps.`,
        prompt: `A Progressive Algorithm Optimization scene on Trapping Rain Water: ${plan.leaps.length} conceptual leaps from two scans per bar (O(n²) time, O(1) space), through running-maximum tables (O(n) time, O(n) space), to two pointers (O(n) time, O(1) space). The steps are: a prep step, the base solution, one step per leap (each opens with the question and the key points, then runs the improved code), and a closing compare-and-reflect step. The aim is that the learner could have found each improvement: prefer questions to explanations, give hints one level at a time, and separate what was observed on these bars from what is always true (and why). Follow the instructions of the step on screen.`,
        parts: [prep, base, tables, oneTable, pointers, reflect],
    });
})();

// ── Concept graph: per scene, the problem, each version, and the idea each leap rests on. A leap joins two versions
// through the idea that justifies it. ──
const idea = (leap: Leap) => `pad.${leap.concept.replace(/_/g, '-')}`;
// The ids every lesson shares (dsa.*): the problems and the general techniques. They join this lesson's concepts to
// the other lessons' in the Global graph; the versions and leap ideas (pad.*) are this lesson's own.
const TECHNIQUES: Record<string, { label: string; definition: string }> = {
    'dsa.recursion': { label: 'Recursion', definition: 'A function calling itself on a smaller problem.' },
    'dsa.dynamic-programming': { label: 'Dynamic Programming', definition: 'Answering each smaller question once and keeping the answer, so later questions reuse it.' },
    'dsa.bfs': { label: 'Breadth-First Search', definition: 'Reaching positions in order of how many moves they are from the start, one layer at a time.' },
    'dsa.greedy': { label: 'Greedy', definition: 'Taking the best choice available at each point, with a reason it never has to be undone.' },
    'dsa.prefix-sum': { label: 'Prefix Sum', definition: 'A running total (or maximum) kept for every prefix, so a question about any prefix is one lookup.' },
    'dsa.two-pointers': { label: 'Two Pointers', definition: 'Two indices moving through a list, usually from both ends inward, each step settling what one of them points at.' },
};
interface SceneGraph { scene: number; plan: Plan; problem: string; label: string; definition: string; versions: string[]; uses: Record<string, number[]> }
const GRAPHS: SceneGraph[] = [
    { scene: 0, plan: JUMP_GAME_II, problem: 'dsa.jump-game-ii', label: 'Jump Game II', definition: 'Each value is the longest jump from its index, and the last index can be reached; what is the fewest jumps that get there?',
        versions: ['Recursion (no table)', 'Jump table (dynamic programming)', 'Breadth-first search over jumps', 'Layers as intervals', 'Frontier: end and reach', 'One-pass greedy'],
        uses: { 'dsa.recursion': [0], 'dsa.dynamic-programming': [1], 'dsa.bfs': [2, 3], 'dsa.greedy': [5] } },
    { scene: 1, plan: TRAPPING_RAIN_WATER, problem: 'dsa.trapping-rain-water', label: 'Trapping Rain Water', definition: 'Bars of given heights, one unit wide; how much water stays between them after rain?',
        versions: ['Two scans per bar', 'Running maxima in two tables', 'One table and a running maximum', 'Two pointers'],
        uses: { 'dsa.prefix-sum': [1, 2], 'dsa.dynamic-programming': [1], 'dsa.two-pointers': [3] } },
];
const version = (g: SceneGraph, k: number) => `pad.${g.plan.id}.v${k + 1}`;
const techniqueRefs = (id: string) => GRAPHS.flatMap(g => (g.uses[id] ?? []).map(k => ({ scene: g.scene, step: k + 1, label: g.versions[k]! })));
const KNOWLEDGE_GRAPH: Json = {
    mainConcept: GRAPHS[0]!.problem,
    concepts: [
        ...GRAPHS.flatMap(g => [
            { id: g.problem, label: g.label, category: 'problem', definition: g.definition, refs: [{ scene: g.scene, label: g.label }] },
            ...g.versions.map((text, k) => ({ id: version(g, k), label: text, category: 'technique', refs: [{ scene: g.scene, step: k + 1, label: text }] })),
        ]),
        ...Object.entries(TECHNIQUES).map(([id, t]) => ({ id, label: t.label, category: 'technique', definition: t.definition, refs: techniqueRefs(id) })),
        ...GRAPHS.flatMap(g => g.plan.leaps.map((leap, k) => ({ id: idea(leap), label: leap.title, category: 'invariant', definition: leap.property, refs: [{ scene: g.scene, step: k + 2, label: `Leap ${k + 1}` }] }))),
    ],
    relations: GRAPHS.flatMap(g => [
        ...g.versions.map((_, k) => ({ source: version(g, k), target: g.problem, type: 'solves' })),
        ...Object.entries(g.uses).flatMap(([id, ks]) => ks.map(k => ({ source: version(g, k), target: id, type: 'uses' }))),
        ...g.plan.leaps.flatMap((leap, k) => [
            { source: version(g, k), target: version(g, k + 1), type: 'prerequisite-of', description: `Leap ${k + 1}: ${leap.title}.` },
            { source: version(g, k + 1), target: idea(leap), type: 'uses', description: leap.insight },
        ]),
    ]),
};

// The derivations between the versions (derivations.ts): offered from the code in hand by Type along.
const CODE_DERIVATIONS = codeDerivations(JUMP_GAME_II, part => `${JUMP_GAME_II.id}-${part}`, idea);

process.stdout.write(JSON.stringify({ title: 'Progressive Algorithm Optimization', knowledgeGraph: KNOWLEDGE_GRAPH, codeFiles: [...jumpGame.files, ...rainWater.files], codeDerivations: CODE_DERIVATIONS, scenes: [jumpGame.scene, rainWater.scene] }));
