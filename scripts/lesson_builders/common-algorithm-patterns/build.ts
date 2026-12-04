// Builds scenes/draft/common-algorithm-patterns.json from the display-only sources and
// execution traces in algorithms.ts (beside this file). Prints JSON to stdout;
// build.py (beside this file) formats and writes it.
import {
    prefixSumTrace, PREFIX_SOURCE, twoPointersTrace, TWO_POINTERS_SOURCE, slidingWindowTrace, SLIDING_WINDOW_SOURCE,
    fastSlowTrace, fastSlowProofTrace, rhoShape, FAST_SLOW_SOURCE, monotonicStackTrace, MONOTONIC_STACK_SOURCE, rotatedSearchTrace, ROTATED_SEARCH_SOURCE,
    mergeIntervalsTrace, MERGE_INTERVALS_SOURCE, houseRobberTrace, HOUSE_ROBBER_SOURCE, kadaneTrace, KADANE_SOURCE, lcsTrace, LCS_SOURCE, topKTrace, TOP_K_SOURCE, trieTrace, trieSearchTrace, TRIE_SOURCE, linkedListTrace, LINKED_LIST_SOURCE, treeTraversalTrace, TREE_TRAVERSAL_SOURCE, islandsTrace, ISLANDS_SOURCE, powerTrace, fibTrace, powerMemoTrace, fibMemoTrace, RECURSION_SOURCE, subsetsTrace, SUBSETS_SOURCE, topoTrace, topoDfsTrace, TOPO_SOURCE, topoLine, twoSumTrace, subarraySumTrace, HASH_MAP_SOURCE, hashLine,
    monotonicQueueTrace, MONOTONIC_QUEUE_SOURCE, greedyTrace, GREEDY_SOURCE, bitsTrace, BITS_SOURCE,
    unionFindTrace, UNION_FIND_SOURCE, kmpTrace, KMP_SOURCE,
} from './algorithms.js';
import type { Frame } from './algorithms.js';
import { PREP_WINDOW_SOURCE, prepWindowTrace, PREP_OFF_BY_ONE_SOURCE, prepOffByOneTrace,
    PREP_PREFIX_SOURCE, prepPrefixTrace, PREP_RANGE_SUM_SOURCE, prepRangeSumTrace,
    PREP_SEARCH_SOURCE, prepSearchTrace, PITFALL_SEARCH_SOURCE, pitfallSearchTrace, PREP_WHICH_HALF_SOURCE, prepWhichHalfTrace, PREP_WHICH_WAY_SOURCE, prepWhichWayTrace, PREP_MERGE_OR_NEW_SOURCE, prepMergeOrNewTrace, PREP_NEW_REACH_SOURCE, prepNewReachTrace, MIN_JUMPS_SOURCE, minJumpsTrace,
    PREP_DP_SOURCE, prepDpTrace, PREP_DP_OFF_SOURCE, prepDpOffTrace,
    PREP_TABLE_SOURCE, prepTableTrace, PREP_TABLE_OFF_SOURCE, prepTableOffTrace,
    PREP_DICT_SOURCE, prepDictTrace, PITFALL_TWO_SUM_SOURCE, pitfallTwoSumTrace, PREP_TWO_ENDS_SOURCE, prepTwoEndsTrace, PREP_WHICH_SIDE_SOURCE, prepWhichSideTrace,
    PREP_EXTEND_SOURCE, prepExtendTrace, PITFALL_KADANE_SOURCE, pitfallKadaneTrace,
    PREP_BORDER_SOURCE, prepBorderTrace, PREP_KEEP_SOURCE, prepKeepTrace, lpsOf, prepUndoSource, prepUndoTrace } from './prep.js';
import { PATTERN_INPUTS as IN } from './inputs.js';
import { RECIPES } from './recipes.js';

type Json = Record<string, unknown>;
/**
 * How every array draws its cell text, index tags and title: 'screen' labels face the camera; 'plane'
 * draws them on the array's face, so they tilt, scale and occlude with it. One switch for the lesson:
 * plane by default; ARRAY_TEXT=screen ./run.sh scripts/lesson_builders/common-algorithm-patterns/build.py builds the other.
 */
const ARRAY_TEXT: 'screen' | 'plane' = (process.env.ARRAY_TEXT === 'screen' ? 'screen' : 'plane');
const tr = (col: string) => `dataTable('trace', frame, '${col}')`;
const inp = (col: string) => `dataTable('input', 0, '${col}')`;
/** Reads a column of a prep step's own table (`prep_<step id>`). */
const prepColumn = (id: string) => (col: string) => `dataTable('${prepTable(id)}', frame, '${col}')`;
const prepTable = (id: string) => `prep_${id.replace(/-/g, '_')}`;
const GOLD = '#f1c65b', TEAL = '#77bfae', BLUE = '#9dbde3', PINK = '#e67db0';
const RANGE = [[-7, 10], [-5, 5], [-2, 2]];
const grid = { id: 'grid', type: 'grid', plane: 'xy', range: [[-7, 10], [-5, 5]], divisions: [17, 10], opacity: 0.09 };

const marker = (indexName: string, indexExpr: string, color = GOLD, visibleExpr?: string) =>
    ({ type: 'step_marker', indexName, indexExpr, ...(visibleExpr ? { visibleExpr } : {}), color });
function array(id: string, label: string, origin: number[], opts: Json & { from: string }) {
    const { from, ...rest } = opts;
    return {
        // The array draws its own row title just left of cell 0, so titles stay attached to their rows and consistent.
        id, type: 'array', itemType: 'number', origin, cellSize: 1.35, fontSize: 16, indexFontSize: 10, label, labelSide: 'left', axisLabels: ARRAY_TEXT,
        lengthExpr: `arrayCount(${from})`, valueExpr: `arrayAt(${from}, idx)`, ...rest,
    };
}
/** Expression labels at the same position merge into one draggable "Vars" box. */
const label = (id: string, textExpr: string, position: number[], connect?: [string, string], highlightExpr?: string) =>
    ({ id, type: 'expression_label', position, textExpr, ...(connect ? { connectTo: { object: connect[0], indexExpr: connect[1] } } : {}), ...(highlightExpr ? { highlightExpr } : {}) });
const unset = (col: string, name = col) => `concat('${name} = ', ${tr(col)} < 0 ? 'unset' : ${tr(col)})`;

// ── The problem each scene solves. It is the scene's caption on entry (step 0) and
// opens its doc, before the technique. Example answers come from the traces, so
// the doc always states what the player will show. ──
const end = (trace: Frame[]) => trace.at(-1)!;
const list = (v: unknown) => `[${(v as unknown[]).join(', ')}]`;
const PROBLEMS: Record<string, { problem: string; example?: string }> = {
    'prefix-sum': { problem: 'Given an array, answer many queries of the form "what is the sum of nums[i..j]?"',
        example: `nums = ${list(IN.prefix.nums)}: ${IN.prefix.queries.map(([i, j]) => `sum(${i}..${j}) = ${IN.prefix.nums.slice(i, j + 1).reduce((a, b) => a + b, 0)}`).join(', ')}.` },
    'hash-map': { problem: 'Given an unsorted list and a target, find two numbers that add up to the target, and return their indices.',
        example: `nums = ${list(IN.hashMap.nums)}, target = ${IN.hashMap.target} → ${end(twoSumTrace(IN.hashMap.nums, IN.hashMap.target)).result}.` },
    'two-pointers': { problem: 'Two Sum on a sorted array: given a sorted array and a target, find two numbers that add up to the target, and return their indices.',
        example: (() => { const f = end(twoPointersTrace(IN.twoPointers.nums, IN.twoPointers.target)); return `nums = ${list(IN.twoPointers.nums)}, target = ${IN.twoPointers.target} → indices ${f.left} and ${f.right} (${IN.twoPointers.nums[f.left as number]} + ${IN.twoPointers.nums[f.right as number]}).`; })() },
    'dp-2d': { problem: 'Given two strings, find the length of their longest common subsequence: letters in the same order, not necessarily adjacent.',
        example: `a = "${IN.lcs.a}", b = "${IN.lcs.b}" → ${(end(lcsTrace(IN.lcs.a, IN.lcs.b))[`r${IN.lcs.b.length}`] as number[])[IN.lcs.a.length]}.` },
    'kadane': { problem: 'Find the largest sum of any contiguous subarray (of any length) in an array of positive and negative numbers.',
        example: (() => { const f = end(kadaneTrace(IN.kadane.nums)); return `nums = ${list(IN.kadane.nums)} → ${f.best}, from nums[${f.bs}..${f.be}].`; })() },
    'sliding-window': { problem: 'Find the largest sum of any k consecutive numbers in an array.',
        example: (() => { const f = end(slidingWindowTrace(IN.slidingWindow.nums, IN.slidingWindow.k)); return `nums = ${list(IN.slidingWindow.nums)}, k = ${IN.slidingWindow.k} → ${f.best}, from nums[${f.left}..${f.right}].`; })() },
    'rotated-search': { problem: 'A sorted array was rotated at an unknown point. Find the index of a target value in O(log n) time.',
        example: `nums = ${list(IN.rotated.nums)}, target = ${IN.rotated.target} → index ${end(rotatedSearchTrace(IN.rotated.nums, IN.rotated.target)).found}.` },
    'merge-intervals': { problem: 'Given a list of [start, end] intervals, merge every group that overlaps and return the result.',
        example: (() => { const f = end(mergeIntervalsTrace(IN.intervals.input)); return `${IN.intervals.input.map(iv => `[${iv}]`).join(' ')} → ${(f.mStarts as number[]).map((st, k) => `[${st},${(f.mEnds as number[])[k]}]`).join(' ')}.`; })() },
    'greedy': { problem: 'Each value is the longest jump allowed from that index. Starting at index 0, can you reach the last index?',
        example: `nums = ${list(IN.greedy.nums)} → ${end(greedyTrace(IN.greedy.nums)).ok ? 'True' : 'False'}: every path gets stuck on the 0.` },
    'bit-manipulation': { problem: 'Every number appears exactly twice except one. Find it, using O(1) extra space.',
        example: `nums = ${list(IN.bits.nums)} → ${end(bitsTrace(IN.bits.nums)).result}.` },
    'string-matching': { problem: 'Find every index where a pattern occurs in a text, overlaps included.',
        example: `text = "${IN.kmp.text}", p = "${IN.kmp.pattern}" → ${list(end(kmpTrace(IN.kmp.text, IN.kmp.pattern)).hits)}.` },
    'trie': { problem: 'Build a trie from a list of words, then check which prefixes and which whole words it contains.',
        example: `words = ${IN.trie.words.map(w => `"${w}"`).join(', ')}: ${IN.trie.queries.map(q => `starts_with("${q}") → ${IN.trie.words.some(w => w.startsWith(q)) ? 'True' : 'False'}`).join(', ')}; ${IN.trie.searches.map(q => `search("${q}") → ${IN.trie.words.includes(q) ? 'True' : 'False'}`).join(', ')}.` },
    'monotonic-stack': { problem: 'Given daily temperatures, find for each day how many days you must wait for a warmer one (0 if never).',
        example: `temps = ${list(IN.monotonic.temps)} → ${list(end(monotonicStackTrace(IN.monotonic.temps)).answer)}.` },
    'monotonic-queue': { problem: 'Return the maximum of every window of k consecutive numbers.',
        example: `nums = ${list(IN.monoQueue.nums)}, k = ${IN.monoQueue.k} → ${list(end(monotonicQueueTrace(IN.monoQueue.nums, IN.monoQueue.k)).out)}.` },
    'top-k': { problem: 'Find the k-th largest element of an unsorted array.',
        example: `nums = ${list(IN.topK.nums)}, k = ${IN.topK.k} → ${(end(topKTrace(IN.topK.nums, IN.topK.k)).heap as number[])[0]}.` },
    'fast-slow': { problem: 'An array holds n + 1 values from 1 to n, so one value repeats. Find it without changing the array and with O(1) extra space.',
        example: `nums = ${list(IN.fastSlow.nums)} → ${end(fastSlowTrace(IN.fastSlow.nums)).slow}.` },
    'linked-list-reversal': { problem: 'Reverse a singly linked list in place and return its new head.',
        example: `${IN.linkedList.values.join(' → ')} → None becomes ${[...IN.linkedList.values].reverse().join(' → ')} → None.` },
    'tree-traversal': { problem: 'Visit every node of a binary tree in a chosen order: preorder, inorder, postorder or level by level.',
        example: (() => { const t = IN.tree; const o = (k: 'preorder' | 'inorder' | 'level') => list(end(treeTraversalTrace(k, t.values, t.parents, t.sides)).out); return `preorder ${o('preorder')}, inorder ${o('inorder')}, level order ${o('level')}.`; })() },
    'matrix-traversal': { problem: 'In a grid of land (1) and water (0), count the islands: groups of land cells joined up, down, left or right.',
        example: `${IN.islands.grid.map(r => r.join('')).join(' / ')} → ${end(islandsTrace(IN.islands.grid)).count}.` },
    'topological-sort': { problem: 'Courses have prerequisites. Find an order in which to take every course, or report that none exists.',
        example: `${IN.topo.n} courses with prerequisites [${IN.topo.prerequisites.map(([c, p]) => `[${c}, ${p}]`).join(', ')}] → ${topoTrace(IN.topo.n, IN.topo.prerequisites).trace.at(-1)!.result}.` },
    'union-find': { problem: 'Given n nodes and a list of undirected edges, count the connected components.',
        example: `n = ${IN.unionFind.n}, edges = ${IN.unionFind.edges.map(e => `${e[0]}–${e[1]}`).join(', ')} → ${end(unionFindTrace(IN.unionFind.n, IN.unionFind.edges)).count}.` },
    'recursion': { problem: 'Compute x to the power n using O(log n) multiplications.',
        example: `power(${IN.recursion.x}, ${IN.recursion.n}) = ${IN.recursion.x ** IN.recursion.n}, in ${powerTrace(IN.recursion.x, IN.recursion.n).parents.length} calls.` },
    'backtracking': { problem: 'Return every subset of a list of distinct numbers.',
        example: `subsets(${JSON.stringify(IN.subsets.nums)}) → ${2 ** IN.subsets.nums.length} subsets, from [] to ${JSON.stringify(IN.subsets.nums)}.` },
    'dynamic-programming': { problem: 'Houses in a row each hold some money, and you cannot rob two neighbours. What is the most you can rob?',
        example: `houses = ${list(IN.dp.houses)} → ${(end(houseRobberTrace(IN.dp.houses)).dp as number[]).at(-1)}.` },
};
/** Put the problem (and its worked example) right under the title, before the technique. */
function withProblem(id: string, markdown: string): string {
    const pr = PROBLEMS[id];
    if (!pr) throw new Error(`no problem statement for scene ${id}`);
    const block = `**Problem:** ${pr.problem}\n\n${pr.example ? `**Example:** ${pr.example}\n\n` : ''}`;
    return markdown.replace(/^(# [^\n]*\n\n)/, `$1${block}`);
}

/** Which trace column explains each label: the recorded run writes tip_<var> wherever a variable is assigned. */
const TIPS: Record<string, Record<string, string>> = {
    'prefix-sum': { last: 'tip_last', answer: 'tip_answer' },
    'two-pointers': { left: 'tip_left', right: 'tip_right', total: 'tip_total', compare: 'tip_cmp' },
    'sliding-window': { right: 'tip_right', window: 'tip_window', best: 'tip_best', 'best-compare': 'tip_cmp' },
    'fast-slow': { slow: 'tip_slow', fast: 'tip_fast', compare: 'tip_cmp' },
    'monotonic-stack': { t: 'tip_t', j: 'tip_j' },
    'rotated-search': { lo: 'tip_lo', mid: 'tip_mid', hi: 'tip_hi', half: 'tip_half', compare: 'tip_cmp' },
    'merge-intervals': { m: 'tip_m', compare: 'tip_cmp' },
    'dynamic-programming': { skip: 'tip_skip', take: 'tip_take' },
    'kadane': { cur: 'tip_cur', best: 'tip_best' },
    'dp-2d': { cell: 'tip_cell' },
    'greedy': { reach: 'tip_reach' },
    'bit-manipulation': { x: 'tip_x', result: 'tip_result' },
    'string-matching': { k: 'tip_k' },
    'monotonic-queue': { x: 'tip_x' },
    'union-find': { a: 'tip_edge', b: 'tip_edge', count: 'tip_count' },
};
/** Fixed source lines for labels the code never assigns in the body: parameters and loop variables. */
const LINES: Record<string, Record<string, number>> = {
    'prefix-sum': { x: 3 },
    'two-pointers': { target: 1 },
    'sliding-window': { k: 1 },
    'rotated-search': { target: 1 },
    'merge-intervals': { k: 4 },
    'monotonic-stack': { i: 4 },
    'monotonic-queue': { i: 5, k: 3 },
    'greedy': { i: 3 },
};
/**
 * A label's tooltip reads its tip_<var> column, and its codeRef links to ln_<var>: the line that last
 * assigned the value (recorded with the run), so the </> button opens the code that produced what is shown.
 */
const withTip = (sceneId: string) => (el: Json): Json => {
    if (el.type !== 'expression_label') return el;
    const column = TIPS[sceneId]?.[el.id as string], line = LINES[sceneId]?.[el.id as string];
    if (column) return { ...el, tooltipExpr: tr(column), codeRef: { file: sceneId, lineExpr: tr(`ln_${column.slice(4)}`) } };
    return line ? { ...el, codeRef: { file: sceneId, line } } : el;
};

interface PatternScene {
    id: string; title: string; markdown: string; prompt: string; file: string; source: string;
    trace: Frame[]; input: Json; elements: Json[]; cameraX?: number;
    /** The run step's title, naming the problem the code solves; "Run the algorithm" without one. */
    runTitle?: string;
    /** For a recursive function: the line a call lands on; the trace's `calls` column lists waiting call sites. */
    callEntryLine?: number;
    /** Values for the code's names the trace doesn't record (codeRef.codeNames): name → expression. */
    codeNames?: Record<string, string>;
    /** Steps after the run, each playing its own data table (`data`) with its own code locations. */
    more?: { steps: Json[]; data: Record<string, unknown[]>; locations: Json[] };
    /** The code's teaching structure (see section()) and its hover explanations (see doc(), docBlock(), docExpr()). */
    sections?: Json[]; annotations?: Json[];
    /** The Code panel's Structure diagram for the scene's file (docs/structure-diagrams.md). */
    structure?: Json;
    /** The prep steps that open the scene, before the run (see prepStep()). */
    prep?: Prep[];
    /** Pitfall steps right after the run (prepStep() with kind 'pitfall'): the code just seen, with its usual mistake. */
    after?: Prep[];
}
/** A prep step: its step (id `prep-…`, title `Prep: …`), the table it plays, and its own code file under prep/. */
interface Prep { step: Json; data: Record<string, unknown[]>; file: Json }
/**
 * A prep step of a scene: prep steps come first, each with nothing to solve. One drills the ranges and indices the
 * main code depends on; another runs the usual off-by-one. `id` is the step's id without its `prep-` prefix; the
 * trace plays from the step's own table (prepColumn(id) reads it).
 */
function prepStep(scene: string, o: { id: string; title: string; description: string; file: string; source: string; trace: Frame[]; elements: Json[]; sections: Json[]; annotations: Json[]; kind?: 'prep' | 'pitfall' | 'step'; structure?: Json }): Prep {
    // A pitfall is the same kind of step placed AFTER the run: the code just seen, with its usual mistake.
    // A 'step' is a whole algorithm in its own right (plain binary search before the rotated one): no prefix on its
    // id or title, and its file sits beside the scene's main one, under patterns/.
    const kind = o.kind ?? 'prep', plain = kind === 'step';
    const title = plain ? o.title : `${kind === 'prep' ? 'Prep' : 'Pitfall'}: ${o.title}`;
    const id = plain ? o.id : `${kind}-${o.id}`, fileId = `${scene}-${id}`, pr = prepColumn(o.id);
    return {
        step: { id, title, description: o.description, descriptionExpr: pr('message'),
            sliders: [{ id: 'frame', label: 'Execution state', min: 0, max: o.trace.length - 1, step: 1, default: 0 }],
            codeRef: { file: fileId, lineExpr: pr('line') }, add: o.elements },
        data: { [prepTable(o.id)]: o.trace },
        file: { id: fileId, path: `${plain ? 'patterns' : kind === 'prep' ? 'prep' : 'pitfalls'}/${o.file}`, language: 'python', source: o.source, sections: coverLines(o.source, o.sections), annotations: o.annotations,
            ...(o.structure ? { structure: o.structure } : {}),
            locations: o.trace.map((f, snapshot) => ({ line: f.line, scene, step: id, snapshot, label: `${title} · ${f.message}` })) },
    };
}
/** The 1-based line of source holding text, searched from the line holding after when given. */
function lineOf(source: string, text: string, after?: string): number {
    const lines = source.split('\n'), start = after ? lines.findIndex(l => l.includes(after)) : 0;
    const i = lines.findIndex((l, k) => k >= start && l.includes(text));
    if (i < 0) throw new Error(`no line holds ${JSON.stringify(text)}`);
    return i + 1;
}
/** One section of a code file's teaching structure: the lines from the one holding start to the one holding end. */
function section(source: string, id: string, title: string, start: string, end: string | null, extra: { hint?: string; prompt?: string } = {}): Json {
    const from = lineOf(source, start);
    return { id, title, from, to: end ? lineOf(source, end, start) : from, ...extra };
}
/**
 * An annotation documenting a name file-wide, or, with start (and end) texts, only on the lines from the one
 * holding start to the one holding end: an override for a name that means something else there.
 */
function doc(name: string, text: string, scope?: { source: string; start: string; end?: string }): Json {
    if (!scope) return { name, text };
    return { name, line: lineOf(scope.source, scope.start), endLine: lineOf(scope.source, scope.end ?? scope.start, scope.start), text };
}
/**
 * Sections that leave no line out: the first starts at line 1 (taking any imports), each runs on over the blank
 * lines after it, and a code line no section holds is an error, so "sections only" never shows a stray line.
 */
function coverLines(source: string, sections: Json[]): Json[] {
    const lines = source.split('\n'), sorted = [...sections].sort((a, b) => (a.from as number) - (b.from as number));
    const out = sorted.map((s, k) => {
        let to = s.to as number;
        const stop = k + 1 < sorted.length ? (sorted[k + 1]!.from as number) - 1 : lines.length;
        while (to < stop && !lines[to]!.trim()) to++;
        return { ...s, ...(k === 0 ? { from: 1 } : {}), to };
    });
    lines.forEach((l, i) => {
        if (l.trim() && !out.some(s => i + 1 >= (s.from as number) && i + 1 <= (s.to as number)))
            throw new Error(`line ${i + 1} (${l.trim()}) is in no section`);
    });
    return out;
}
/** An annotation documenting the lines from the one holding start to the one holding end. */
const docBlock = (source: string, start: string, end: string, text: string): Json =>
    ({ line: lineOf(source, start), endLine: lineOf(source, end, start), text });
/** An annotation documenting an expression: snippet, on the line holding lineText. */
function docExpr(source: string, lineText: string, snippet: string, text: string): Json {
    const line = lineOf(source, lineText), col = source.split('\n')[line - 1]!.indexOf(snippet);
    if (col < 0) throw new Error(`line ${line} has no ${JSON.stringify(snippet)}`);
    return { line, col, endCol: col + snippet.length, text };
}
const scenes: Json[] = [], codeFiles: Json[] = [];
/**
 * The codeRef extras for the values calls returned, when any frame records them (a frame's `returns`); frames
 * without get {} so every row has the column.
 */
function returnsRef(trace: Frame[], table = 'trace'): Json {
    const frames = trace as unknown as Record<string, unknown>[];
    if (!frames.some(f => 'returns' in f)) return {};
    for (const f of frames) f.returns ??= {};
    return { returnsExpr: `dataTable('${table}', frame, 'returns')` };
}
function pattern(p: PatternScene) {
    const x = p.cameraX ?? 0;
    const prep = p.prep ?? [], after = p.after ?? [], CLEAR = [{ id: '*' }, { type: 'slider' }];
    const runRef = { file: p.id, lineExpr: tr('line'), ...(p.callEntryLine ? { callsExpr: tr('calls'), callEntryLine: p.callEntryLine } : {}), ...returnsRef(p.trace),
        ...(p.codeNames ? { codeNames: p.codeNames } : {}) };
    scenes.push({
        id: p.id, title: p.title, description: PROBLEMS[p.id]!.problem, range: RANGE,
        camera: { position: [x, 0, 16], target: [x, 0, 0] },
        data: { input: [p.input], trace: p.trace, ...p.more?.data, ...Object.assign({}, ...[...prep, ...after].map(x => x.data)) }, markdown: withProblem(p.id, p.markdown), prompt: p.prompt, elements: [grid],
        // Prep steps come first, each clearing the one before; the run then clears them and names the scene's own code file.
        steps: [...prep.map((x, i) => (i ? { ...x.step, remove: CLEAR } : x.step)), {
            ...(prep.length ? { remove: CLEAR, codeRef: runRef } : {}),
            // The caption narrates the current step, as in the database lab; description is the fallback.
            id: 'run', title: p.runTitle ?? 'Run the algorithm', description: 'Follow the highlighted code line with the execution player.', descriptionExpr: tr('message'),
            sliders: [{ id: 'frame', label: 'Execution state', min: 0, max: p.trace.length - 1, step: 1, default: 0 }],
            add: p.elements.map(withTip(p.id)),
        }, ...after.map(x => ({ ...x.step, remove: CLEAR })), ...(p.more?.steps ?? [])],
        stepPlayback: { slider: 'frame', intervalMs: 1200 },
        codeRef: prep.length ? prep[0]!.step.codeRef : runRef,
    });
    codeFiles.push(...[...prep, ...after].map(x => x.file));
    codeFiles.push({
        id: p.id, path: `patterns/${p.file}`, language: 'python', source: p.source,
        ...(p.sections?.length ? { sections: coverLines(p.source, p.sections) } : {}), ...(p.annotations?.length ? { annotations: p.annotations } : {}),
        ...(p.structure ? { structure: p.structure } : {}),
        locations: [...p.trace.map((f, snapshot) => ({ line: f.line, scene: p.id, step: 'run', snapshot, label: `${p.title} · ${f.message}` })), ...(p.more?.locations ?? [])],
    });
}
const MD_TAIL = 'Use the execution player to step through, or open **Code** to see the active Python line. The code is display-only; every view reads the same recorded execution snapshot.';

// ── Overview: a decision tree from what the problem gives you, through the signal, to the pattern ──
// Each category has signals (the question to ask of the problem) and, under each, the pattern it leads to,
// with interview problems that show that signal. Pattern names are the scenes' short names.
const DECISIONS: { category: string; signals: { signal: string; pattern: string; scene: string; problems: string[] }[] }[] = [
    { category: 'Sorted array', signals: [
        { signal: 'pair or triple?', pattern: 'Two pointers', scene: 'two-pointers', problems: ['Two Sum II', '3Sum'] },
        { signal: 'find a value fast?', pattern: 'Binary search', scene: 'rotated-search', problems: ['Search in Rotated Sorted Array', 'Find Peak Element'] } ] },
    // Two signals, one tool: a dict answers "seen it?" and "how many / which group?" in O(1).
    { category: 'Unsorted array', signals: [
        { signal: 'seen it before?', pattern: 'Hash map', scene: 'hash-map', problems: ['Two Sum', 'Contains Duplicate'] },
        { signal: 'count or group?', pattern: 'Hash map', scene: 'hash-map', problems: ['Group Anagrams', 'Longest Consecutive Sequence'] } ] },
    { category: 'Ranges in an array', signals: [
        { signal: 'many range sums?', pattern: 'Prefix sum', scene: 'prefix-sum', problems: ['Range Sum Query', 'Product of Array Except Self'] },
        { signal: 'sum equals k?', pattern: 'Hash map', scene: 'hash-map', problems: ['Subarray Sum Equals K'] },
        { signal: 'window of size k?', pattern: 'Sliding window', scene: 'sliding-window', problems: ['Max Sum of k Consecutive', 'Longest Substring Without Repeating'] },
        { signal: 'best sum, any length?', pattern: 'Kadane', scene: 'kadane', problems: ['Maximum Subarray'] },
        { signal: 'max of each window?', pattern: 'Monotonic queue', scene: 'monotonic-queue', problems: ['Sliding Window Maximum'] } ] },
    { category: 'Order & selection', signals: [
        { signal: 'next greater?', pattern: 'Monotonic stack', scene: 'monotonic-stack', problems: ['Daily Temperatures', 'Next Greater Element'] },
        { signal: 'k largest?', pattern: 'Heap', scene: 'top-k', problems: ['Kth Largest Element', 'Top K Frequent Elements'] },
        { signal: 'overlapping ranges?', pattern: 'Merge intervals', scene: 'merge-intervals', problems: ['Merge Intervals', 'Meeting Rooms II'] },
        { signal: 'local best is safe?', pattern: 'Greedy', scene: 'greedy', problems: ['Jump Game I', 'Jump Game II'] },
        { signal: 'pairs cancel?', pattern: 'Bit tricks', scene: 'bit-manipulation', problems: ['Single Number'] } ] },
    { category: 'Strings', signals: [
        { signal: 'pattern in text?', pattern: 'KMP', scene: 'string-matching', problems: ['First Occurrence in a String'] },
        { signal: 'shared prefixes?', pattern: 'Trie', scene: 'trie', problems: ['Implement Trie', 'Word Search II'] } ] },
    { category: 'Linked list', signals: [
        { signal: 'cycle or duplicate?', pattern: 'Fast & slow', scene: 'fast-slow', problems: ['Find the Duplicate Number', 'Linked List Cycle II'] },
        { signal: 'reverse or reorder?', pattern: 'Reverse links', scene: 'linked-list-reversal', problems: ['Reverse Linked List', 'Reorder List'] } ] },
    { category: 'Trees & graphs', signals: [
        { signal: 'visit in an order?', pattern: 'Tree traversal', scene: 'tree-traversal', problems: ['Binary Tree Level Order', 'Kth Smallest in a BST'] },
        { signal: 'grid of cells?', pattern: 'Grid DFS / BFS', scene: 'matrix-traversal', problems: ['Number of Islands', 'Rotting Oranges'] },
        { signal: 'join as edges come?', pattern: 'Union-find', scene: 'union-find', problems: ['Redundant Connection'] },
        { signal: 'dependencies?', pattern: 'Topological sort', scene: 'topological-sort', problems: ['Course Schedule'] },
        { signal: 'cheapest path?', pattern: 'Dijkstra', scene: 'draft/graph-algorithms#dijkstra', problems: ['Network Delay Time'] } ] },
    { category: 'Choices', signals: [
        { signal: 'reuse sub-answers?', pattern: 'Dynamic prog.', scene: 'dynamic-programming', problems: ['House Robber', 'Coin Change'] },
        { signal: 'two sequences?', pattern: '2D DP', scene: 'dp-2d', problems: ['Longest Common Subsequence', 'Edit Distance'] },
        { signal: 'all combinations?', pattern: 'Backtracking', scene: 'backtracking', problems: ['Subsets', 'N-Queens'] },
        { signal: 'smaller copies?', pattern: 'Recursion', scene: 'recursion', problems: ['Pow(x, n)'] } ] },
];
/** The overview's steps: the categories round the root question, then one decision tree per category. */
function overviewSteps(): { steps: Json[]; data: Record<string, unknown[]> } {
    const data: Record<string, unknown[]> = {};
    const node = (t: string, col: string) => `dataTable('${t}', idx, '${col}')`;
    const prob = (t: string, col: string) => `dataTable('${t}', problem, '${col}')`;
    // A tree graph over table t: on[k] marks the lit path for the problem the slider picks.
    const tree = (t: string, pt: string, layout: Json, size: { w: number; h: number }): Json => ({
        id: 'decisions', type: 'graph', label: '', lengthExpr: `${data[t]!.length}`, valueExpr: node(t, 'text'),
        treeLayout: { type: 'tidy', parentExpr: node(t, 'p'), ...layout },
        nodeShape: 'rect', nodeWidth: size.w, nodeHeight: size.h, nodeCornerRadius: 0.16, valueLabel: 'inside', showIndices: false,
        axisLabels: 'plane',   // text painted on each box, sized to it, so it fits at any zoom
        // Deep fills so the white node text reads: the lit path gold (its pattern green), questions blue, patterns violet.
        colorExpr: `arrayAt(${prob(pt, 'on')}, idx) == 1 ? (${node(t, 'kind')} == 2 ? '#2f7d66' : '#9a7420') : (${node(t, 'kind')} == 2 ? '#56468a' : (${node(t, 'kind')} == 1 ? '#335374' : '#4a5560'))`,
        connectTo: { indexExpr: node(t, 'p'), pinned: true, bendExpr: '0', color: '#7f93aa',
            colorExpr: `arrayAt(${prob(pt, 'on')}, idx) == 1 ? '${GOLD}' : ''`, highlightExpr: `arrayAt(${prob(pt, 'on')}, idx) == 1` },
    });
    // reset: each step's slider snapshots the one it replaces, so going back restores that step's problem list.
    const slider = (pt: string) => ({ id: 'problem', label: 'Problem', min: 0, max: data[pt]!.length - 1, step: 1, default: 0, valueExpr: prob(pt, 'name'), reset: true });
    // Step 1: the root question and the categories round it; a problem lights its category.
    const all = DECISIONS.flatMap((d, k) => d.signals.flatMap(sg => sg.problems.map(name => ({ name, k, sg }))));
    // pick: a category's first problem on this step's slider, which lists every category's problems in order.
    const firstOf = DECISIONS.map((_, k) => all.findIndex(a => a.k === k));
    data.dt_root = [{ text: 'What are you given?', p: -1, kind: 0, pick: -1 }, ...DECISIONS.map((d, k) => ({ text: d.category, p: 0, kind: 1, pick: firstOf[k] }))];
    data.dp_root = all.map(({ name, k, sg }) => ({ name, on: data.dt_root!.map((_, i) => (i === 0 || i === k + 1 ? 1 : 0)),
        why: `${name}: ${DECISIONS[k]!.category.toLowerCase()} → ${sg.signal} → ${sg.pattern}. Its step shows the whole branch.` }));
    const steps: Json[] = [{
        id: 'categories', title: 'What are you given?', description: 'Start from what the problem gives you.',
        descriptionExpr: prob('dp_root', 'why'),
        camera: { position: [0, 0, 14], target: [0, 0, 0] },
        // The slider is replaced too, so coming back from a branch never keeps that branch's problem names.
        remove: [{ id: '*' }, { type: 'slider' }], sliders: [slider('dp_root')],
        add: [{ ...tree('dt_root', 'dp_root', {}, { w: 2.5, h: 0.75 }), treeLayout: { type: 'radial', parentExpr: node('dt_root', 'p'), origin: [0, 0, 0], levelGap: 3.9 }, nodeWidth: 3.0,
            // Click a category to select its first problem (the root keeps the current one).
            onClick: [{ action: 'setSlider', slider: 'problem', valueExpr: `${node('dt_root', 'pick')} < 0 ? problem : ${node('dt_root', 'pick')}` }] }],
    }];
    // One step per category: category → signals → patterns, and its problems on the slider.
    DECISIONS.forEach((d, k) => {
        const t = `dt_${k}`, pt = `dp_${k}`;
        // pick: the first problem (slider value) that shows a node's signal; clicking the node selects it.
        const first = d.signals.map((_, j) => d.signals.slice(0, j).reduce((n, sg) => n + sg.problems.length, 0));
        // scene: a pattern node's scene, which clicking it opens.
        data[t] = [{ text: d.category, p: -1, kind: 0, pick: -1, scene: '' },
            ...d.signals.flatMap((sg, j) => [{ text: sg.signal, p: 0, kind: 1, pick: first[j], scene: '' }, { text: sg.pattern, p: 1 + 2 * j, kind: 2, pick: -1, scene: sg.scene }])];
        data[pt] = d.signals.flatMap((sg, j) => sg.problems.map(name => ({ name,
            on: data[t]!.map((_, i) => (i === 0 || i === 1 + 2 * j || i === 2 + 2 * j ? 1 : 0)),
            why: `${name}: ${d.category.toLowerCase()}, and the problem asks "${sg.signal}" → ${sg.pattern}.` })));
        steps.push({
            id: `branch-${k}`, title: d.category, description: `${d.category}: which signal does the problem show?`,
            descriptionExpr: prob(pt, 'why'),
            camera: { position: [0, 0.6, 13], target: [0, 0.6, 0] },
            remove: [{ id: '*' }, { type: 'slider' }], sliders: [slider(pt)],
            // Left to right: the category, a column of signals, a column of the patterns they lead to.
            add: [{ ...tree(t, pt, { origin: [-3.4, 0.6, 0], spacing: 1.15, levelGap: 3.1, orientation: 'horizontal' }, { w: 2.8, h: 0.8 }),
                // Click a signal to pick the first problem that shows it; click a pattern to open its scene.
                onClick: [{ action: 'setSlider', slider: 'problem', valueExpr: `${node(t, 'pick')} < 0 ? problem : ${node(t, 'pick')}` },
                    { action: 'goToScene', sceneExpr: node(t, 'scene') }] }],
        });
    });
    return { steps, data };
}
const overview = overviewSteps();

scenes.push({
    id: 'overview', title: 'Which pattern fits?', description: 'Recognize which pattern a problem is asking for.', range: RANGE,
    camera: { position: [1.5, 0, 15], target: [1.5, 0, 0] }, elements: [grid,
        { id: 'title', type: 'text', text: 'Common algorithm patterns', position: [1.5, 0.6, 0], color: GOLD },
        { id: 'subtitle', type: 'text', text: 'Spot the signal, pick the plan', position: [1.5, -0.6, 0], color: BLUE }],
    markdown: `# Which pattern fits?

Most interview problems are variations on a small set of patterns. The skill is recognizing the **signal** in the problem statement and reaching for the matching plan.

| Signal in the problem | Pattern | Typical cost |
| --- | --- | --- |
| Many range-sum queries on a fixed array | Running totals (prefix sum) | O(n) build, O(1) per query |
| Unsorted data: "have I seen this, or its partner, before?" | Remember what you've seen (hash map) | O(n), O(n) space |
| Sorted array, find a pair or triple | Squeeze from both ends (two pointers) | O(n) |
| Best contiguous subarray or substring | Slide a window (sliding window) | O(n) |
| Largest sum of a contiguous subarray, any length | Keep the best running sum (Kadane) | O(n), O(1) space |
| Sorted data with a twist (rotated, 2D) | Halve the search (binary search) | O(log n) |
| Intervals, meetings, ranges | Merge overlapping ranges (intervals) | O(n log n) |
| Choices where the locally best step is always safe | Take the best step now (greedy) | Often O(n) or O(n log n) |
| Pairs cancelling, parity, bitmask subsets | Flip bits (bit manipulation) | O(n), O(1) space |
| Find a pattern inside a long text | Find a word fast (KMP string matching) | O(n + m) |
| Prefix lookups over many words | Build trie | O(word length) |
| "Next greater / smaller element" | Next bigger value (monotonic stack) | O(n) |
| Max or min of every window | Max of every window (monotonic queue) | O(n) |
| k largest, k smallest, k most frequent | Keep the best k (heap) | O(n log k) |
| Cycle, or "find the duplicate" in O(1) space | Tortoise and hare (fast & slow pointers) | O(n), O(1) space |
| Reverse or reorder linked-list nodes | Flip the links (linked list reversal) | O(n), O(1) space |
| Visit every tree node in a set order | Walk a tree (traversal orders) | O(n) |
| Explore every path, depth first (DFS) | Walk a tree (traversal orders) | O(V + E) |
| Level by level, or shortest path in steps (BFS) | Walk a tree (traversal orders) | O(V + E) |
| Grid of cells, islands, flood fill | Explore a grid (matrix traversal) | O(rows × cols) |
| Prerequisites, build order, or "is there a cycle?" | Order by dependencies (topological sort) | O(V + E) |
| Cheapest path with weighted edges | Dijkstra (in the Graph algorithms lesson) | O((V + E) log V) |
| Connectivity as edges arrive, counting groups | Group connected items (union-find) | ≈ O(1) per operation |
| A problem built from smaller copies of itself | Solve smaller copies (recursion) | Depends on the recurrence |
| All permutations, subsets, placements | Try, undo, retry (backtracking) | Exponential, pruned |
| Optimal value from overlapping subproblems | Reuse answers (dynamic programming) | Subproblems × work each |
| Two sequences to align, or a grid walked right and down | Fill a table (2D dynamic programming) | O(m·n) |

The steps here walk the same map as a **decision tree**: start from what the problem gives you, ask which signal it shows, and follow it to the pattern. Move **Problem** to see real interview problems take their path, or click a node: a category or a signal picks a problem that shows it, and a pattern opens its scene.

Each following scene runs one pattern on a small example.`,
    prompt: 'Help the learner recognize which pattern fits a problem. Ask them to name the signal (sorted input, contiguous range, cycle, next-greater, overlapping subproblems) before naming a pattern. Encourage predicting the pattern before revealing it.',
    data: overview.data, steps: overview.steps,
});

// ── Prefix sum ──
// ── Prep steps: before a scene's run, two short runs with nothing to solve. The first drills the ranges and indices
// the main code depends on; the second runs the usual off-by-one and then the same code fixed. ──
const PREP_RED = '#e06c75', PURPLE = '#b69bea';
/** A prep step's label reading its `<id>Text` column; labels at one position share a box. */
const prepText = (pr: (col: string) => string) => (id: string, at: number[], highlightExpr?: string) => label(id, pr(`${id}Text`), at, undefined, highlightExpr);
const PREP: Record<string, Prep[]> = {};

/**
 * Structure diagrams for the prefix-sum files: nums over its running totals, with a range query read off them.
 * prefix[m] sums the first m numbers, so the total through nums[j] sits one place to the right, at prefix[j + 1].
 */
const PREFIX_DIAGRAMS = (() => {
    const { nums, queries } = IN.prefix, [i, j] = queries[0]!;
    const prefix = nums.reduce((t, x) => [...t, t[t.length - 1]! + x], [0]);
    const sum = prefix[j + 1]! - prefix[i]!;
    // The prefix array's caption goes below it, or above when pointers will be below.
    const arrays = (caption: string, above = false): Json[] => [
        { kind: 'array', id: 'nums', label: 'nums', items: nums },
        { kind: 'array', id: 'prefix', items: prefix, ...(caption ? { [above ? 'label' : 'note']: caption } : {}) },
    ];
    const tex = (a: number, b: number) => String.raw`\text{prefix}[${a}] - \text{prefix}[${b}] = ${prefix[a]} - ${prefix[b]} = ${prefix[a]! - prefix[b]!}`;
    const m = 3;
    return {
        main: {
            title: `Running totals: range_sum(prefix, ${i}, ${j})`,
            gap: 'lg',
            items: [...arrays('prefix: n + 1 running totals, prefix[0] = 0'),
                { kind: 'value', id: 'answer', label: `range_sum(prefix, ${i}, ${j})`, tex: tex(j + 1, i), tone: 'good' }],
            ranges: [
                { from: 'nums.0', to: `nums.${j}`, label: `prefix[${j + 1}] = sum of nums[0..${j}]`, side: 'top', tone: 'good' },
                { from: 'nums.0', to: `nums.${i - 1}`, label: `prefix[${i}]`, side: 'top', tone: 'warn' },
                { from: `nums.${i}`, to: `nums.${j}`, style: 'shade', tone: 'accent' },
            ],
            highlights: [{ targets: `prefix.${j + 1}`, tone: 'good' }, { targets: `prefix.${i}`, tone: 'warn' }],
            links: [
                { from: `nums.${j}`, to: `prefix.${j + 1}`, line: 'dotted', tone: 'good' },
                { from: `nums.${i - 1}`, to: `prefix.${i}`, line: 'dotted', tone: 'warn' },
            ],
            caption: `The total through nums[${j}] minus the total before nums[${i}] leaves nums[${i}..${j}] = ${sum}.`,
        },
        covers: {
            // The link enters prefix[m] from above, so a caption there would sit in its way: the title says it.
            title: `nums, and prefix below it: what prefix[${m}] covers`,
            gap: 'lg',
            items: arrays(''),
            ranges: [{ from: 'nums.0', to: `nums.${m - 1}`, label: `the first ${m} numbers`, side: 'top', tone: 'accent' }],
            pointers: [{ to: `prefix.${m}`, label: `m = ${m}`, side: 'bottom', tone: 'accent' }],
            highlights: [{ targets: `prefix.${m}`, tone: 'accent' }],
            links: [{ from: `nums.${m - 1}`, to: `prefix.${m}`, line: 'dotted', tone: 'accent', label: 'last index m − 1' }],
            caption: `prefix[${m}] = ${nums.slice(0, m).join(' + ')} = ${prefix[m]}. It stops at index ${m - 1}, one before ${m}.`,
        },
        off: {
            title: `range_sum(prefix, ${i}, ${j}): one index off, then fixed`,
            gap: 'lg',
            items: [...arrays('prefix', true),
                { kind: 'group', id: 'results', layout: 'column', align: 'start', gap: 'sm', items: [
                    { kind: 'value', id: 'wrong', label: 'prefix[j] − prefix[i]', tex: tex(j, i), tone: 'bad' },
                    { kind: 'value', id: 'fixed', label: 'prefix[j + 1] − prefix[i]', tex: tex(j + 1, i), tone: 'good' },
                ] }],
            ranges: [{ from: `nums.${i}`, to: `nums.${j}`, label: `nums[${i}..${j}] = ${sum}`, side: 'top', tone: 'accent' }],
            pointers: [
                { to: `prefix.${i}`, label: 'i', side: 'bottom' },
                { to: `prefix.${j}`, label: 'j', side: 'bottom', tone: 'bad' },
                { to: `prefix.${j + 1}`, label: 'j + 1', side: 'bottom', tone: 'good' },
            ],
            highlights: [{ targets: `nums.${j}`, tone: 'bad', style: 'outline' }],
            caption: `prefix[${j}] stops before nums[${j}], so the wrong sum misses ${nums[j]}.`,
        },
    };
})();

/**
 * Structure diagrams for the prep and pitfall steps of two pointers, sliding window and Kadane (docs/structure-
 * diagrams.md): each draws the one idea its step practises, at a moment of its run, computed from the inputs. Labels
 * are kept from colliding: at most one labelled range above an array (the array named to its left), pointers below.
 */
/** nums[a..b) as a sum written out, negatives in parentheses: 4 + (-1) + 2. */
const sumText = (xs: number[], a: number, b: number) => xs.slice(a, b).map((v, j) => (j && v < 0 ? `(${v})` : String(v))).join(' + ');
const STEP_DIAGRAMS = (() => {
    const tp = IN.twoPointers.nums, n = tp.length;
    // close_in: after three moves (left twice, right once), the cells still in play.
    const moves = 3, cl = Math.ceil(moves / 2), cr = n - 1 - Math.floor(moves / 2);
    const closeIn = {
        title: 'close_in(nums): two indices closing in',
        gap: 'lg',
        given: ['nums'],
        items: [
            { kind: 'array', id: 'nums', label: 'nums', labelAt: 'left', items: tp },
            { kind: 'group', id: 'count', layout: 'row', gap: 'lg', items: [
                { kind: 'value', id: 'moves', label: 'moves', value: moves },
                { kind: 'value', id: 'in_play', label: 'in_play', tex: String.raw`\text{right} - \text{left} + 1 = ${cr} - ${cl} + 1 = ${cr - cl + 1}`, tone: 'accent' },
            ] },
        ],
        pointers: [
            { id: 'left', to: `nums.${cl}`, label: 'left', side: 'bottom', tone: 'accent' },
            { id: 'right', to: `nums.${cr}`, label: 'right', side: 'bottom', tone: 'accent' },
        ],
        ranges: [
            { id: 'play', from: `nums.${cl}`, to: `nums.${cr}`, label: `in play: ${cr - cl + 1} cells`, side: 'top', style: 'box', tone: 'accent' },
            { id: 'gone_left', from: 'nums.0', to: `nums.${cl - 1}`, style: 'shade', tone: 'muted' },
            { id: 'gone_right', from: `nums.${cr + 1}`, to: `nums.${n - 1}`, style: 'shade', tone: 'muted' },
        ],
        caption: `Each move drops one cell (shaded). After n − 1 = ${n - 1} moves, left == right: one cell left, no pair, the loop stops.`,
    };
    // which_side: the two ends' sum against a goal above it, and what each move would do.
    const total = tp[0]! + tp[n - 1]!, goal = total + 5, up = tp[1]! + tp[n - 1]!, down = tp[0]! + tp[n - 2]!;
    const whichSide = {
        title: `which_side(nums, ${goal}): which index to move`,
        gap: 'lg',
        given: ['nums', 'goal'],
        items: [
            { kind: 'array', id: 'nums', label: 'nums (sorted)', labelAt: 'left', items: tp },
            { kind: 'group', id: 'sums', layout: 'grid', columns: 2, gap: 'md', items: [
                { kind: 'value', id: 'goal', label: 'goal', value: goal },
                { kind: 'value', id: 'total', label: 'total', tex: `${tp[0]} + ${tp[n - 1]} = ${total}`, tone: 'accent' },
                { kind: 'value', id: 'if_left_moves', label: 'if_left_moves', tex: `${tp[1]} + ${tp[n - 1]} = ${up}`, tone: 'good' },
                { kind: 'value', id: 'if_right_moves', label: 'if_right_moves', tex: `${tp[0]} + ${tp[n - 2]} = ${down}`, tone: 'bad' },
                { kind: 'value', id: 'side', label: 'side', value: "'left'", tone: 'good' },
            ] },
        ],
        pointers: [
            { id: 'left', to: 'nums.0', label: 'left', side: 'bottom', tone: 'accent' },
            { id: 'right', to: `nums.${n - 1}`, label: 'right', side: 'bottom', tone: 'accent' },
        ],
        highlights: [{ targets: 'nums.1', tone: 'good' }, { targets: `nums.${n - 2}`, tone: 'bad' }],
        caption: `${total} < ${goal}: the sum must grow. Sorted, so only moving left brings in a bigger number (${tp[1]}); moving right brings in ${tp[n - 2]}.`,
    };
    const { nums: sw, k } = IN.slidingWindow, m = sw.length;
    // window_edges: the window when right = k + 1, the index that enters and the one that just left.
    const r = k + 1, l = r - k + 1, gone = r - k;
    const windowEdges = {
        title: `window_edges(nums, ${k}): the edges of a window`,
        gap: 'lg',
        given: ['nums', 'k'],
        items: [
            { kind: 'array', id: 'nums', label: 'nums', labelAt: 'left', items: sw },
            { kind: 'group', id: 'sizes', layout: 'grid', columns: 2, gap: 'md', items: [
                { kind: 'value', id: 'k', label: 'k', value: k },
                { kind: 'value', id: 'left', label: 'left', tex: String.raw`\text{right} - k + 1 = ${r} - ${k} + 1 = ${l}`, tone: 'accent' },
                { kind: 'value', id: 'leaves', label: 'leaves', tex: String.raw`\text{right} - k = ${r} - ${k} = ${gone}`, tone: 'bad' },
                { kind: 'value', id: 'windows', label: 'windows', tex: `n - k + 1 = ${m} - ${k} + 1 = ${m - k + 1}`, tone: 'muted' },
            ] },
        ],
        pointers: [
            { id: 'right', to: `nums.${r}`, label: 'right: enters', side: 'bottom', tone: 'good' },
            { id: 'gone', to: `nums.${gone}`, label: 'leaves', side: 'bottom', tone: 'bad' },
        ],
        ranges: [{ id: 'win', from: `nums.${l}`, to: `nums.${r}`, label: `left .. right = ${l} .. ${r}: k = ${k} cells`, side: 'top', style: 'box', tone: 'accent' }],
        caption: `Both ends included: ${l} .. ${r} is ${r} − ${l} + 1 = ${k} cells. The one that left is one before left, right − k.`,
    };
    // off_by_one: the first slide, subtracting the wrong index and then the right one.
    const w0 = sw.slice(0, k).reduce((a, b) => a + b, 0), rr = k;
    const bad = w0 + sw[rr]! - sw[rr - k + 1]!, good = w0 + sw[rr]! - sw[rr - k]!;
    const offByOne = {
        title: `off_by_one(nums, ${k}): one index off, then fixed`,
        gap: 'lg',
        given: ['nums'],
        items: [
            { kind: 'array', id: 'nums', label: 'nums', labelAt: 'left', items: sw },
            { kind: 'group', id: 'results', layout: 'column', align: 'start', gap: 'sm', items: [
                { kind: 'value', id: 'wrong', label: `− nums[right − k + 1] = nums[${rr - k + 1}]`, tex: `${w0} + ${sw[rr]} - ${sw[rr - k + 1]} = ${bad}`, tone: 'bad' },
                { kind: 'value', id: 'fixed', label: `− nums[right − k] = nums[${rr - k}]`, tex: `${w0} + ${sw[rr]} - ${sw[rr - k]} = ${good}`, tone: 'good' },
            ] },
        ],
        // Two pointers on neighbouring cells would stack into the values below: the cells are coloured, and the values
        // say which cell each subtracts.
        pointers: [{ id: 'right', to: `nums.${rr}`, label: 'right', side: 'bottom', tone: 'accent' }],
        highlights: [{ targets: `nums.${rr - k}`, tone: 'good' }, { targets: `nums.${rr - k + 1}`, tone: 'bad' }],
        ranges: [{ id: 'win', from: `nums.${rr - k + 1}`, to: `nums.${rr}`, label: `the window after the slide: ${rr - k + 1} .. ${rr}`, side: 'top', style: 'box', tone: 'accent' }],
        caption: `right − k + 1 is still inside the window: subtracting it keeps ${sw[rr - k]} (which left) and drops a number that stays. ${bad} ≠ ${good}.`,
    };
    // extend_or_restart: two calls, one that starts over and one that extends, with the run Kadane has at each.
    const kd = IN.kadane.nums;
    const runBefore = (i: number) => { let cur = kd[0]!;for (let j = 1; j < i; j++) cur = Math.max(kd[j]!, cur + kd[j]!);return cur; };
    // The step's own calls (its trace: prepExtendTrace(nums, [1, 4, 5])): the first that starts over, the first that extends.
    const calls = [1, 4, 5];
    const restartAt = calls.find(i => kd[i]! > runBefore(i) + kd[i]!)!, extendAt = calls.find(i => runBefore(i) + kd[i]! > kd[i]!)!;
    const call = (i: number) => {
        const run = runBefore(i), x = kd[i]!, ext = run + x, extend = ext > x;
        return { kind: 'group', id: `call${i}`, frame: true, title: `extend_or_restart(nums, ${i}, ${run})`, layout: 'column', align: 'start', gap: 'sm', items: [
            { kind: 'value', id: `extend${i}`, label: 'extend', tex: `${run} + ${x} = ${ext}`, tone: extend ? 'good' : 'bad' },
            { kind: 'value', id: `restart${i}`, label: 'restart', value: x, tone: extend ? 'bad' : 'good' },
            { kind: 'value', id: `choice${i}`, label: 'choice', value: extend ? "'extend'" : "'restart'", tone: 'accent' },
        ] };
    };
    const extendOrRestart = {
        title: 'extend_or_restart: keep the run, or start over',
        gap: 'lg',
        given: ['nums'],
        items: [
            { kind: 'array', id: 'nums', label: 'nums', labelAt: 'left', items: kd },
            { kind: 'group', id: 'calls', layout: 'row', gap: 'lg', align: 'start', items: [call(restartAt), call(extendAt)] },
        ],
        pointers: [
            { id: 'i_restart', to: `nums.${restartAt}`, label: `i = ${restartAt}`, side: 'bottom', tone: 'bad' },
            { id: 'i_extend', to: `nums.${extendAt}`, label: `i = ${extendAt}`, side: 'bottom', tone: 'good' },
        ],
        caption: `A run below 0 only drags x down: start over. A run above 0 helps: extend. Kadane makes this choice at every index.`,
    };
    // best_from_zero: only negative numbers, so starting at 0 returns a sum no subarray has.
    const neg = [-3, -1, -4, -2], top = Math.max(...neg), at = neg.indexOf(top);
    const bestFromZero = {
        title: 'max_subarray_from_zero: starting best at 0',
        gap: 'lg',
        given: ['nums'],
        items: [
            { kind: 'array', id: 'nums', label: 'nums', labelAt: 'left', items: neg },
            { kind: 'group', id: 'results', layout: 'column', align: 'start', gap: 'sm', items: [
                { kind: 'value', id: 'wrong', label: 'cur = best = 0', tex: String.raw`\text{return } 0`, tone: 'bad' },
                { kind: 'value', id: 'fixed', label: 'cur = best = nums[0]', tex: String.raw`\text{return } ${top}`, tone: 'good' },
            ] },
        ],
        pointers: [{ id: 'best', to: `nums.${at}`, label: `best subarray: [${top}]`, side: 'bottom', tone: 'good' }],
        highlights: [{ targets: `nums.${at}`, tone: 'good' }],
        caption: `Every subarray here sums below 0, so 0 is no subarray's sum: best never beats the 0 it started at. Start from nums[0].`,
    };
    return { closeIn, whichSide, windowEdges, offByOne, extendOrRestart, bestFromZero };
})();

/**
 * Structure diagrams for the binary search scene (rotated-search): its prep steps on a sorted array (which_way,
 * binary_search), on the rotated one (which_half), the run and its pitfall. Each shows lo .. hi as the range still
 * searched, mid under it, what was ruled out shaded, and the comparison that decides, computed from the inputs.
 */
const SEARCH_DIAGRAMS = (() => {
    const rot = IN.rotated.nums, target = IN.rotated.target, sorted = [...rot].sort((x, y) => x - y), n = sorted.length;
    const mid = (lo: number, hi: number) => Math.floor((lo + hi) / 2);
    const marks = (lo: number, m: number, hi: number) => [
        { id: 'lo', to: `nums.${lo}`, label: 'lo', side: 'bottom', tone: 'accent' },
        { id: 'mid', to: `nums.${m}`, label: 'mid', side: 'bottom', tone: 'warn' },
        { id: 'hi', to: `nums.${hi}`, label: 'hi', side: 'bottom', tone: 'accent' },
    ];
    const shade = (id: string, a: number, b: number) => (a <= b ? [{ id, from: `nums.${a}`, to: `nums.${b}`, style: 'shade', tone: 'muted' }] : []);
    // which_way: its first call, [0, n − 1, sorted[7]]: mid's number is too small, so go right.
    const wt = sorted[7]!, wm = mid(0, n - 1);
    const whichWay = {
        title: `which_way(nums, 0, ${n - 1}, ${wt}): go left or right`,
        gap: 'lg',
        given: ['nums', 'target'],
        items: [
            { kind: 'array', id: 'nums', label: 'nums (sorted)', labelAt: 'left', items: sorted },
            { kind: 'group', id: 'decide', layout: 'grid', columns: 2, gap: 'md', items: [
                { kind: 'value', id: 'target', label: 'target', value: wt },
                { kind: 'value', id: 'mid_v', label: 'mid', tex: String.raw`(0 + ${n - 1}) \mathbin{//} 2 = ${wm}`, tone: 'warn' },
                { kind: 'value', id: 'cmp', label: 'nums[mid] < target', tex: `${sorted[wm]} < ${wt}`, tone: 'accent' },
                { kind: 'value', id: 'go', label: 'go', value: "'right'", tone: 'good' },
            ] },
        ],
        pointers: marks(0, wm, n - 1),
        ranges: [{ id: 'small', from: 'nums.0', to: `nums.${wm}`, label: `≤ ${sorted[wm]}: all too small`, side: 'top', style: 'shade', tone: 'muted' }],
        caption: `Sorted, so nums[mid] = ${sorted[wm]} and everything before it are below ${wt}: the target can only be right of mid.`,
    };
    // binary_search: its run for the target, at the second round (lo moved past mid once).
    let lo = 0, hi = n - 1;
    { const m = mid(lo, hi);if (sorted[m]! < target) lo = m + 1;else hi = m - 1; }
    const bm = mid(lo, hi), bigger = sorted[bm]! > target;
    const binarySearch = {
        title: `binary_search(nums, ${target}): lo .. hi, both ends included`,
        gap: 'lg',
        given: ['nums', 'target'],
        items: [
            { kind: 'array', id: 'nums', label: 'nums', labelAt: 'left', items: sorted },
            { kind: 'group', id: 'round', layout: 'grid', columns: 2, gap: 'md', items: [
                { kind: 'value', id: 'target', label: 'target', value: target },
                { kind: 'value', id: 'mid_v', label: 'mid', tex: String.raw`(${lo} + ${hi}) \mathbin{//} 2 = ${bm}`, tone: 'warn' },
                { kind: 'value', id: 'cmp', label: 'nums[mid]', tex: `${sorted[bm]} ${bigger ? '>' : '<'} ${target}`, tone: 'accent' },
                { kind: 'value', id: 'move', label: 'next', value: bigger ? `hi = mid − 1 = ${bm - 1}` : `lo = mid + 1 = ${bm + 1}`, tone: 'good' },
            ] },
        ],
        pointers: marks(lo, bm, hi),
        ranges: [{ id: 'range', from: `nums.${lo}`, to: `nums.${hi}`, label: `lo .. hi: ${hi} − ${lo} + 1 = ${hi - lo + 1} indices`, side: 'top', style: 'box', tone: 'accent' }, ...shade('out', 0, lo - 1)],
        caption: `mid is ruled out too, so the next range steps past it. Each round halves lo .. hi: O(log n).`,
    };
    // The rotated search, round by round: [lo, hi, mid, left half sorted, target inside the sorted half].
    const rounds: {lo: number; hi: number; m: number; leftSorted: boolean; inside: boolean}[] = [];
    for (let a = 0, b = n - 1; a <= b;) {
        const m = mid(a, b);
        if (rot[m] === target) break;
        const leftSorted = rot[a]! <= rot[m]!, inside = leftSorted ? rot[a]! <= target && target < rot[m]! : rot[m]! < target && target <= rot[b]!;
        rounds.push({ lo: a, hi: b, m, leftSorted, inside });
        if (leftSorted === inside) b = m - 1;else a = m + 1;
    }
    const half = (r: typeof rounds[number], title: string, extra: Json = {}) => {
        const [sa, sb] = r.leftSorted ? [r.lo, r.m] : [r.m, r.hi], go = r.leftSorted === r.inside ? 'left' : 'right';
        const test = r.leftSorted ? `${rot[r.lo]} \\le ${target} < ${rot[r.m]}` : `${rot[r.m]} < ${target} \\le ${rot[r.hi]}`;
        return {
            title,
            gap: 'lg',
            given: ['nums', 'target'],
            items: [
                { kind: 'array', id: 'nums', label: 'nums (rotated)', labelAt: 'left', items: rot },
                { kind: 'group', id: 'decide', layout: 'grid', columns: 2, gap: 'md', items: [
                    { kind: 'value', id: 'target', label: 'target', value: target },
                    { kind: 'value', id: 'left_sorted', label: 'left_sorted', tex: `${rot[r.lo]} \\le ${rot[r.m]}: \\text{${r.leftSorted ? 'True' : 'False'}}`, tone: 'accent' },
                    { kind: 'value', id: 'inside', label: 'inside', tex: `${test}: \\text{${r.inside ? 'True' : 'False'}}`, tone: r.inside ? 'good' : 'bad' },
                    { kind: 'value', id: 'go', label: 'go', value: `'${go}'`, tone: 'good' },
                ] },
            ],
            pointers: marks(r.lo, r.m, r.hi),
            ranges: [{ id: 'sorted', from: `nums.${sa}`, to: `nums.${sb}`, label: `sorted half: ${rot[sa]} .. ${rot[sb]}`, side: 'top', style: 'box', tone: 'good' }, ...shade('out_l', 0, r.lo - 1), ...shade('out_r', r.hi + 1, n - 1)],
            caption: `One half is always sorted; its ends say whether ${target} is in it. ${r.inside ? 'It is: search there' : 'It is not: search the other half'}, ${go} of mid.`,
            ...extra,
        };
    };
    const whichHalf = half(rounds[0]!, `which_half(nums, 0, ${n - 1}, ${target}): the sorted half`);
    const main = half(rounds[1] ?? rounds[0]!, `search_rotated(nums, ${target}): halve it, rotated`);
    // search_stops_early: lo < hi for a target at the edge: it stops with lo == hi on the target.
    const edge = sorted[6]!;
    let a = 0, b = n - 1;
    while (a < b) { const m = mid(a, b);if (sorted[m] === edge) break;if (sorted[m]! < edge) a = m + 1;else b = m - 1; }
    const stopsEarly = {
        title: `search_stops_early(nums, ${edge}): one comparison off`,
        gap: 'lg',
        given: ['nums'],
        items: [
            { kind: 'array', id: 'nums', label: 'nums', labelAt: 'left', items: sorted },
            { kind: 'group', id: 'results', layout: 'column', align: 'start', gap: 'sm', items: [
                { kind: 'value', id: 'wrong', label: 'while lo < hi', tex: String.raw`${a} < ${b}: \text{False} \Rightarrow \text{return } -1`, tone: 'bad' },
                { kind: 'value', id: 'fixed', label: 'while lo <= hi', tex: String.raw`${a} \le ${b}: \text{True} \Rightarrow \text{return } ${a}`, tone: 'good' },
            ] },
        ],
        pointers: [{ id: 'lohi', to: `nums.${a}`, label: `lo = hi = ${a}`, side: 'bottom', tone: 'accent' }],
        ranges: [...shade('out_l', 0, a - 1), ...shade('out_r', b + 1, n - 1)],
        highlights: [{ targets: `nums.${a}`, tone: 'good' }],
        caption: `lo == hi: one index, ${edge} itself, is still in the range. lo < hi stops before looking at it, and ${edge} is reported missing.`,
    };
    return { whichWay, binarySearch, whichHalf, main, stopsEarly };
})();

PREP['prefix-sum'] = (() => {
    const { nums, queries } = IN.prefix;
    const covers = (() => {
        const S = PREP_PREFIX_SOURCE, pr = prepColumn('prefix-indices'), text = prepText(pr);
        return prepStep('prefix-sum', {
            id: 'prefix-indices', title: 'what prefix[m] covers', description: 'prefix is one longer than nums: entry m is the sum of the first m numbers, nums[0..m − 1].',
            file: 'prefix_indices.py', source: S, trace: prepPrefixTrace(nums), structure: PREFIX_DIAGRAMS.covers,
            sections: [
                section(S, 'pp-size', 'One entry more than nums', 'def prefix_indices(', 'prefix = [0] * (n + 1)', { hint: 'The length, then a list of n + 1 zeros: entry 0 is the sum of no numbers.' }),
                section(S, 'pp-fill', 'Entry m sums the first m numbers', 'for m in range(1, n + 1)', 'return prefix', { hint: 'For m from 1 to n: the last index covered is m − 1, and the entry is the one before plus that number.' }),
            ],
            annotations: [
                doc('prefix_indices', '`prefix_indices(nums)` builds the running totals the long way, naming the index each entry ends at, so the main code\'s `prefix[j + 1] - prefix[i]` is familiar.'),
                doc('nums', 'The input numbers, at indices `0` to `n - 1`.'),
                doc('n', 'How many numbers there are.'),
                doc('prefix', '`prefix[m]` is the sum of the first `m` numbers, `nums[0..m-1]`. It has `n + 1` entries.'),
                doc('m', 'How many numbers are summed: a count, 1 to `n`, not an index of `nums`.'),
                doc('last', 'The last index of `nums` that `prefix[m]` covers: `m - 1`.'),
                docExpr(S, 'prefix = [0] * (n + 1)', 'n + 1', 'A count of 0 to `n` numbers is `n + 1` different counts, so `prefix` needs `n + 1` entries.'),
                docExpr(S, 'for m in range(1, n + 1)', 'range(1, n + 1)', '`1`, `2`, …, `n`: the end of a range is left out, so `n + 1` is what makes `m` reach `n`.'),
                docExpr(S, 'last = m - 1', 'm - 1', 'The first `m` numbers sit at indices `0` to `m - 1`. A count is always one more than the last index it covers.'),
            ],
            elements: [
                array('nums', 'nums', [-5, 1.8, 0], { from: inp('nums'), highlightExpr: `idx <= ${pr('last')}`, markers: [marker('last', pr('last'), PINK, `${pr('last')} >= 0`)] }),
                array('prefix', 'prefix', [-5.675, -0.9, 0], { from: pr('prefix'), color: PURPLE, highlightExpr: `idx == ${pr('m')}`, markers: [marker('m', pr('m'), GOLD, `${pr('m')} >= 0`)] }),
                label('n', `concat('n = ', arrayCount(${inp('nums')}))`, [-4.5, -3.6, 0]),
                text('size', [-4.5, -3.6, 0]),
                { ...text('m', [-4.5, -3.6, 0]), connectTo: { object: 'prefix', indexExpr: pr('m') } },
                { ...text('last', [-4.5, -3.6, 0]), connectTo: { object: 'nums', indexExpr: pr('last') } },
                text('covers', [4, -3.6, 0]),
            ],
        });
    })();
    const off = (() => {
        const S = PREP_RANGE_SUM_SOURCE, pr = prepColumn('range-off-by-one'), text = prepText(pr);
        return prepStep('prefix-sum', {
            id: 'range-off-by-one', title: 'one index off, then fixed', description: 'The range sum with prefix[j] in place of prefix[j + 1]: what an off-by-one does. Then the same query fixed.',
            file: 'range_sum_off_by_one.py', source: S, trace: prepRangeSumTrace(nums, queries), structure: PREFIX_DIAGRAMS.off,
            sections: [
                section(S, 'pr-wrong', 'A range sum that stops one short', 'def range_sum_wrong(', 'return prefix[j] - prefix[i]', { hint: 'The total at j minus the total at i: one entry too early for a range that includes index j.' }),
                section(S, 'pr-fixed', 'The same sum, through index j', 'def range_sum_fixed(', 'return prefix[j + 1] - prefix[i]', { hint: 'The total through index j is one entry further on.' }),
            ],
            annotations: [
                doc('range_sum_wrong', 'The main code\'s `range_sum` with one index wrong, to show what an off-by-one does: no crash, a sum one item short.'),
                doc('range_sum_fixed', 'The function above with the index put right.'),
                doc('prefix', '`prefix[m]` is the sum of the first `m` numbers, `nums[0..m-1]`.'),
                doc('i', 'The first index of the range, included.'),
                doc('j', 'The last index of the range, included.'),
                docExpr(S, 'return prefix[j] - prefix[i]', 'prefix[j]', 'The off-by-one: `prefix[j]` is the sum of `nums[0..j-1]`, so it stops before index `j`.'),
                docExpr(S, 'return prefix[j + 1] - prefix[i]', 'prefix[j + 1]', 'The sum of `nums[0..j]`: through index `j`, which the range includes.'),
            ],
            elements: [
                // The cell the mistake loses is red.
                array('nums', 'nums', [-5, 1.8, 0], { from: inp('nums'), highlightExpr: `idx >= ${pr('i')} and idx <= ${pr('j')}`,
                    colorExpr: `${pr('bad')} == 1 and idx == ${pr('j')} ? '${PREP_RED}' : ''`, markers: [marker('i', pr('i'), PINK, `${pr('i')} >= 0`), marker('j', pr('j'), PINK, `${pr('j')} >= 0`)] }),
                array('prefix', 'prefix', [-5.675, -0.9, 0], { from: pr('prefix'), color: PURPLE, highlightExpr: `${pr('hi')} >= 0 and (idx == ${pr('i')} or idx == ${pr('hi')})`,
                    markers: [marker('i', pr('i'), PINK, `${pr('hi')} >= 0`), marker('j', pr('hi'), PREP_RED, `${pr('hi')} >= 0 and ${pr('fixed')} == 0`), marker('j + 1', pr('hi'), PINK, `${pr('hi')} >= 0 and ${pr('fixed')} == 1`)] }),
                text('call', [-4.5, -3.6, 0]),
                text('got', [-4.5, -3.6, 0], `${pr('bad')} == 1`),
                text('truth', [4, -3.6, 0]),
                label('verdict', pr('verdict'), [4, -3.6, 0], undefined, `${pr('bad')} == 1`),
            ],
        });
    })();
    return [covers, off];
})();

const SEARCH_STEPS = (() => {
    const sorted = [...IN.rotated.nums].sort((x, y) => x - y), found = IN.rotated.target, edge = sorted[6]!;
    const view = (pr: (col: string) => string): Json[] => {
        const text = prepText(pr);
        return [
            array('nums', 'nums', [-5.5, 1.2, 0], { from: pr('nums'), cellSize: 1.25, fontSize: 15, highlightExpr: `idx >= ${pr('lo')} and idx <= ${pr('hi')}`,
                colorExpr: `${pr('bad')} == 1 and arrayAt(${pr('nums')}, idx) == ${pr('target')} ? '${PREP_RED}' : (idx == ${pr('found')} ? '${TEAL}' : '')`,
                markers: [marker('lo', pr('lo')), marker('mid', pr('mid'), PINK, `${pr('mid')} >= 0`), marker('hi', pr('hi'), GOLD, `${pr('hi')} >= 0`)] }),
            { ...text('lo', [-4.5, -2.6, 0]), connectTo: { object: 'nums', indexExpr: pr('lo') } },
            { ...text('mid', [-4.5, -2.6, 0]), connectTo: { object: 'nums', indexExpr: pr('mid') } },
            { ...text('hi', [-4.5, -2.6, 0]), connectTo: { object: 'nums', indexExpr: pr('hi') } },
            text('size', [-4.5, -2.6, 0]),
            label('target', `concat('target = ', ${pr('target')})`, [4, -2.6, 0]),
            text('cmp', [4, -2.6, 0]),
            text('result', [4, -2.6, 0], `${pr('bad')} == 1`),
        ];
    };
    const names = [
        doc('nums', 'A sorted array: no rotation in this step.'), doc('target', 'The value to find.'),
        doc('lo', 'The first index still in the range, included.'), doc('hi', 'The last index still in the range, included.'),
        doc('mid', 'The middle index of `lo .. hi`, rounded down.'),
    ];
    const range = (() => {
        const S = PREP_SEARCH_SOURCE, pr = prepColumn('binary-search');
        return prepStep('rotated-search', {
            kind: 'step', id: 'binary-search', title: 'Binary search on a sorted array', description: 'Regular binary search, with no rotation: which indices lo..hi covers, where mid falls, and why each move steps past mid.',
            file: 'binary_search.py', source: S, trace: prepSearchTrace(sorted, found), structure: SEARCH_DIAGRAMS.binarySearch,
            sections: [
                section(S, 'ps-range', 'A range with both ends included', 'def binary_search(', 'lo, hi = 0', { hint: 'lo is the first index and hi the last one: n − 1, not n.' }),
                section(S, 'ps-mid', 'While it holds an index, look at the middle', 'while lo <= hi', 'return mid', { hint: 'Loop while lo has not passed hi; the middle is their sum halved, rounded down.' }),
                section(S, 'ps-move', 'Step past mid', 'if nums[mid] < target', 'hi = mid - 1', { hint: 'Too small: the range starts after mid. Too big: it ends before mid.' }),
                section(S, 'ps-none', 'The range is empty: not found', 'return -1', null, { hint: 'lo passed hi.' }),
            ],
            annotations: [
                doc('binary_search', '`binary_search(nums, target)` is regular binary search on a sorted array: the index of `target`, or −1. The search on a rotated array is this with a different way of choosing left or right.'),
                ...names,
                docExpr(S, 'lo, hi = 0, len(nums) - 1', 'len(nums) - 1', 'The last index. With `hi = len(nums)` the range would include an index that does not exist.'),
                docExpr(S, 'while lo <= hi', 'lo <= hi', '`lo .. hi` holds `hi - lo + 1` indices: one when `lo == hi`, none once `lo > hi`. So the loop must run while `lo <= hi`.'),
                docExpr(S, 'mid = (lo + hi) // 2', '(lo + hi) // 2', 'Halfway between, rounded down. It is always at least `lo` and at most `hi`.'),
                docExpr(S, 'lo = mid + 1', 'mid + 1', '`nums[mid]` was just checked and is not the target, so the range starts after it. `lo = mid` could loop for ever on a range of two.'),
                docExpr(S, 'hi = mid - 1', 'mid - 1', '`nums[mid]` is ruled out, so the range ends before it.'),
            ],
            elements: view(pr),
        });
    })();
    // The prep step for the plain search: go left or go right on the sorted array, one decision per call.
    const way = (() => {
        const S = PREP_WHICH_WAY_SOURCE, pr = prepColumn('which-way'), text = prepText(pr), n = sorted.length;
        // Three moments, one for each outcome: too small, too big, found (the range the first call leaves).
        const calls: [number, number, number][] = [[0, n - 1, sorted[7]!], [0, n - 1, sorted[1]!], [5, n - 1, sorted[7]!]];
        return prepStep('rotated-search', {
            id: 'which-way', title: 'go left or go right', description: 'On a sorted array: compare nums[mid] with the target. Too small goes right, too big goes left, equal is found.',
            file: 'which_way.py', source: S, trace: prepWhichWayTrace(sorted, calls), structure: SEARCH_DIAGRAMS.whichWay,
            sections: [
                section(S, 'pw-mid', 'Look at the middle', 'def which_way(', 'mid = (lo + hi) // 2', { hint: 'The middle index of the range.' }),
                section(S, 'pw-compare', 'Equal, too small, or too big', 'if nums[mid] == target', "go = 'left'", { hint: 'Equal: found. Too small: go right. Otherwise: go left.' }),
                section(S, 'pw-done', 'The way to go', 'return go', null, { hint: 'Return the side.' }),
            ],
            annotations: [
                doc('which_way', '`which_way(nums, lo, hi, target)` makes ONE decision on a sorted array: with the range `lo..hi` cut at its middle, which side can still hold `target`. Binary search makes this decision every pass.'),
                doc('nums', 'A sorted array: every value is at least the one before it.'),
                doc('lo', 'The first index of the range.'), doc('hi', 'The last index of the range.'), doc('target', 'The value being looked for.'),
                doc('mid', 'The middle index of `lo .. hi`, rounded down.'),
                doc('go', 'The side to keep, or `found`.'),
                docExpr(S, 'elif nums[mid] < target', 'nums[mid] < target', 'Too small. Because the array is sorted, every value before `mid` is too small as well, so the whole left side is ruled out by this one comparison.'),
            ],
            elements: [
                // The side chosen stays lit. Teal: the target, found at mid.
                array('nums', 'nums', [-5.5, 1.2, 0], { from: pr('nums'), cellSize: 1.25, fontSize: 15,
                    // Once the side is chosen, only it stays lit: the ruled-out side goes dark.
                    highlightExpr: `idx >= ${pr('lo')} and idx <= ${pr('hi')} and (${pr('pick')} == 0 or (${pr('pick')} == 1 and idx < ${pr('mid')}) or (${pr('pick')} == 2 and idx > ${pr('mid')}) or (${pr('pick')} == 3 and idx == ${pr('mid')}))`,
                    colorExpr: `${pr('pick')} == 1 and idx >= ${pr('lo')} and idx < ${pr('mid')} ? '${GOLD}' : (${pr('pick')} == 2 and idx > ${pr('mid')} and idx <= ${pr('hi')} ? '${GOLD}' : (${pr('pick')} == 3 and idx == ${pr('mid')} ? '${TEAL}' : ''))`,
                    markers: [marker('lo', pr('lo')), marker('mid', pr('mid'), PINK, `${pr('mid')} >= 0`), marker('hi', pr('hi'))] }),
                text('call', [-4.5, -2.6, 0]),
                { ...text('mid', [-4.5, -2.6, 0]), connectTo: { object: 'nums', indexExpr: pr('mid') } },
                text('target', [4, -2.6, 0]),
                text('cmp', [4, -2.6, 0]),
                text('go', [4, -2.6, 0], `${pr('pick')} > 0`),
            ],
        });
    })();
    // The prep step for the rotated search: go left or go right, on the rotated array itself, one decision per call.
    const which = (() => {
        const S = PREP_WHICH_HALF_SOURCE, pr = prepColumn('which-half'), text = prepText(pr), nums = IN.rotated.nums, n = nums.length;
        // Four moments, one for each way it can go: the sorted half on either side, the target in it or not.
        const calls: [number, number, number][] = [[0, n - 1, IN.rotated.target], [0, n - 1, nums[1]!], [0, 4, nums[1]!], [0, 4, nums[3]!]];
        return prepStep('rotated-search', {
            id: 'which-half', title: 'go left or go right on a rotated array', description: 'On a rotated array: find which half is sorted, check whether the target is inside it, and go there or to the other half.',
            file: 'which_half.py', source: S, trace: prepWhichHalfTrace(nums, calls), structure: SEARCH_DIAGRAMS.whichHalf,
            sections: [
                section(S, 'ph-sorted', 'Which half is sorted', 'def which_half(', 'left_sorted = nums[lo] <= nums[mid]', { hint: 'The middle index, then whether the values rise from lo to mid.' }),
                section(S, 'ph-left', 'Left half sorted: is the target in it?', 'if left_sorted', "go = 'left' if inside else 'right'", { hint: 'Check the target against the left half\'s two ends: inside means left, otherwise right.' }),
                section(S, 'ph-right', 'Otherwise the right half is sorted', 'else:', "go = 'right' if inside else 'left'", { hint: 'Check the target against the right half\'s two ends: inside means right, otherwise left.' }),
                section(S, 'ph-done', 'The way to go', 'return go', null, { hint: 'Return the side.' }),
            ],
            annotations: [
                doc('which_half', '`which_half(nums, lo, hi, target)` makes ONE decision on a rotated sorted array: with the range `lo..hi` cut at its middle, which half can still hold `target`. The main code makes this decision every pass.'),
                doc('nums', 'A sorted array rotated at some index: it rises, drops once, then rises again.'),
                doc('lo', 'The first index of the range.'), doc('hi', 'The last index of the range.'), doc('target', 'The value being looked for.'),
                doc('mid', 'The middle index of `lo .. hi`, rounded down.'),
                doc('left_sorted', 'Whether the left half, `lo` to `mid`, is in order. If it is not, the right half is.'),
                doc('inside', 'Whether `target` lies between the two ends of the sorted half.'),
                doc('go', 'The half to keep.'),
                docExpr(S, 'left_sorted = nums[lo] <= nums[mid]', 'nums[lo] <= nums[mid]', 'No drop between `lo` and `mid`. The array drops only once, so at least one of the two halves is always sorted.'),
                docExpr(S, 'inside = nums[lo] <= target < nums[mid]', 'nums[lo] <= target < nums[mid]', 'A sorted half holds exactly the values between its two ends, so two comparisons say whether the target is in it. `nums[mid]` itself is left out: the main code checks it separately.'),
                docExpr(S, 'inside = nums[mid] < target <= nums[hi]', 'nums[mid] < target <= nums[hi]', 'The same check on the right half: above `nums[mid]`, up to and including `nums[hi]`.'),
            ],
            elements: [
                // Teal: the half found to be sorted. The half chosen stays lit.
                array('nums', 'nums', [-5.5, 1.2, 0], { from: inp('nums'), cellSize: 1.25, fontSize: 15,
                    highlightExpr: `idx >= ${pr('lo')} and idx <= ${pr('hi')} and (${pr('pick')} == 0 or (${pr('pick')} == 1 and idx < ${pr('mid')}) or (${pr('pick')} == 2 and idx > ${pr('mid')}))`,
                    colorExpr: `${pr('pick')} == 1 and idx >= ${pr('lo')} and idx < ${pr('mid')} ? '${GOLD}' : (${pr('pick')} == 2 and idx > ${pr('mid')} and idx <= ${pr('hi')} ? '${GOLD}' : (${pr('pick')} == 0 and ${pr('half')} == 1 and idx >= ${pr('lo')} and idx <= ${pr('mid')} ? '${TEAL}' : (${pr('pick')} == 0 and ${pr('half')} == 2 and idx >= ${pr('mid')} and idx <= ${pr('hi')} ? '${TEAL}' : '')))`,
                    markers: [marker('lo', pr('lo')), marker('mid', pr('mid'), PINK, `${pr('mid')} >= 0`), marker('hi', pr('hi'))] }),
                text('call', [-4.5, -2.6, 0]),
                { ...text('mid', [-4.5, -2.6, 0]), connectTo: { object: 'nums', indexExpr: pr('mid') } },
                text('sorted', [-4.5, -2.6, 0]),
                text('target', [4, -2.6, 0]),
                text('inside', [4, -2.6, 0]),
                text('go', [4, -2.6, 0], `${pr('pick')} > 0`),
            ],
        });
    })();
    // After the run, a pitfall step: the plain search looping on lo < hi.
    const early = (() => {
        const S = PITFALL_SEARCH_SOURCE, pr = prepColumn('search-stops-early');
        return prepStep('rotated-search', {
            kind: 'pitfall', id: 'search-stops-early', title: 'one comparison off', description: 'A plain binary search with lo < hi in place of lo <= hi: it stops with one index left and reports a target that is there as missing.',
            file: 'search_stops_early.py', source: S, trace: pitfallSearchTrace(sorted, edge), structure: SEARCH_DIAGRAMS.stopsEarly,
            sections: [
                section(S, 'po-wrong', 'A search that stops one index early', 'def search_stops_early(', 'return -1', { hint: 'The plain search, looping only while lo is below hi.' }),
            ],
            annotations: [
                doc('search_stops_early', 'A plain binary search with one comparison wrong: no crash, a target reported missing.'),
                ...names,
                docExpr(S, 'while lo < hi', 'lo < hi', 'The off-by-one: when `lo == hi` one index is still in the range, and this stops before looking at it.'),
            ],
            elements: view(pr),
        });
    })();
    return { before: [way, range, which], after: [early] };
})();

PREP['dynamic-programming'] = (() => {
    const { houses } = IN.dp;
    const indices = (() => {
        const S = PREP_DP_SOURCE, pr = prepColumn('dp-indices'), text = prepText(pr);
        return prepStep('dynamic-programming', {
            id: 'dp-indices', title: 'dp is one longer than houses', description: 'dp[i] is the answer for the first i houses, so the i-th house is houses[i − 1].',
            file: 'dp_indices.py', source: S, trace: prepDpTrace(houses),
            sections: [
                section(S, 'pd-size', 'One entry more than houses', 'def dp_indices(', 'size = n + 1', { hint: 'The number of houses, and a table size one larger.' }),
                section(S, 'pd-loop', 'Which house, and which earlier answers', 'for i in range(2, n + 1)', 'return size', { hint: 'For i from 2 to n: the i-th house\'s index, then the entries for one and for two houses fewer.' }),
            ],
            annotations: [
                doc('dp_indices', '`dp_indices(houses)` solves nothing: it walks the indices the main code uses, so `dp[i - 1]`, `dp[i - 2]` and `houses[i - 1]` are familiar.'),
                doc('houses', 'The money in each house, at indices `0` to `n - 1`.'),
                doc('n', 'How many houses there are.'),
                doc('size', 'The length `dp` needs: `n + 1`, for 0 houses up to all `n`.'),
                doc('i', 'How many houses are considered: a count, not an index of `houses`.'),
                doc('house', 'The index in `houses` of the `i`-th house: `i - 1`.'),
                doc('skip_from', 'The entry of `dp` holding the answer for one house fewer.'),
                doc('take_from', 'The entry of `dp` holding the answer for two houses fewer.'),
                docExpr(S, 'for i in range(2, n + 1)', 'range(2, n + 1)', '`2`, `3`, …, `n`. It starts at 2 because `dp[0]` and `dp[1]` are known, and `i - 2` must not go below 0.'),
                docExpr(S, 'house = i - 1', 'i - 1', 'The `i`-th house, counting from 1, sits at index `i - 1`. Here `i - 1` indexes `houses`.'),
                docExpr(S, 'skip_from = i - 1', 'i - 1', 'One house fewer. Here `i - 1` indexes `dp`: the same expression, a different array and meaning.'),
            ],
            elements: [
                array('houses', 'houses', [-4.5, 1.8, 0], { from: inp('houses'), highlightExpr: `idx == ${pr('house')}`, markers: [marker('i − 1', pr('house'), PINK, `${pr('house')} >= 0`)] }),
                array('dp', 'dp', [-5.175, -1.7, 0], { from: pr('dp'), color: PURPLE, highlightExpr: `idx == ${pr('i')}`,
                    markers: [marker('i', pr('i'), GOLD, `${pr('i')} >= 0`), marker('i − 1', pr('skipFrom'), PINK, `${pr('skipFrom')} >= 0`), marker('i − 2', pr('takeFrom'), TEAL, `${pr('takeFrom')} >= 0`)] }),
                text('size', [-4, -4.3, 0]),
                { ...text('i', [-4, -4.3, 0]), connectTo: { object: 'dp', indexExpr: pr('i') } },
                { ...text('house', [-4, -4.3, 0]), connectTo: { object: 'houses', indexExpr: pr('house') } },
                { ...text('skip', [3.2, -4.3, 0]), connectTo: { object: 'dp', indexExpr: pr('skipFrom') } },
                { ...text('take', [3.2, -4.3, 0]), connectTo: { object: 'dp', indexExpr: pr('takeFrom') } },
            ],
        });
    })();
    const off = (() => {
        const S = PREP_DP_OFF_SOURCE, pr = prepColumn('dp-off-by-one'), text = prepText(pr);
        return prepStep('dynamic-programming', {
            id: 'dp-off-by-one', title: 'one index off, then fixed', description: 'The main loop with houses[i] in place of houses[i − 1]: wrong values, then an IndexError. Then the same loop fixed.',
            file: 'rob_off_by_one.py', source: S, trace: prepDpOffTrace(houses),
            sections: [
                section(S, 'pb-wrong', 'A loop that reads the next house', 'def rob_wrong(', 'return dp[-1]', { hint: 'The main loop, adding houses[i] to the answer for two houses fewer.' }),
                { ...section(S, 'pb-fixed', 'The same loop, reading the i-th house', 'def rob_fixed(', 'return dp[-1]', { hint: 'The main loop, adding houses[i − 1].' }), to: lineOf(S, 'return dp[-1]', 'def rob_fixed(') },
            ],
            annotations: [
                doc('rob_wrong', 'The main code\'s loop with one index wrong: each `dp[i]` uses the house after the one it decides about, and the last pass runs off the end.'),
                doc('rob_fixed', 'The function above with the index put right.'),
                doc('houses', 'The money in each house, at indices `0` to `n - 1`.'),
                doc('dp', '`dp[i]` is the most money from the first `i` houses.'),
                doc('i', 'How many houses are considered: a count, not an index of `houses`.'),
                doc('take', 'The total if this house is robbed: the answer for two houses fewer, plus this house.'),
                docExpr(S, 'take = dp[i - 2] + houses[i]', 'houses[i]', 'The off-by-one: the `i`-th house is `houses[i - 1]`. `houses[i]` is the next one, and at `i = n` it does not exist.'),
                docExpr(S, 'take = dp[i - 2] + houses[i - 1]', 'houses[i - 1]', 'The `i`-th house, counting from 1.'),
            ],
            elements: [
                array('houses', 'houses', [-4.5, 1.8, 0], { from: inp('houses'), highlightExpr: `idx == ${pr('i')} - 1`,
                    colorExpr: `${pr('fixed')} == 0 and idx == ${pr('house')} ? '${PREP_RED}' : ''`,
                    markers: [marker('i − 1', `${pr('i')} - 1`, PINK, `${pr('i')} >= 2`), marker('i', pr('house'), PREP_RED, `${pr('fixed')} == 0 and ${pr('house')} >= 0`)] }),
                array('dp', 'dp', [-5.175, -0.9, 0], { from: pr('dp'), color: PURPLE, highlightExpr: `idx == ${pr('i')}`, colorExpr: `${pr('bad')} == 1 and idx == ${pr('i')} ? '${PREP_RED}' : ''`,
                    markers: [marker('i', pr('i'), GOLD, `${pr('i')} >= 0`)] }),
                { ...text('i', [-4, -3.6, 0]), connectTo: { object: 'dp', indexExpr: pr('i') } },
                text('take', [-4, -3.6, 0], `${pr('crashed')} == 1`),
                text('cell', [-4, -3.6, 0], `${pr('bad')} == 1`),
                text('want', [3.2, -3.6, 0]),
                label('verdict', pr('verdict'), [3.2, -3.6, 0], undefined, `${pr('bad')} == 1 or ${pr('crashed')} == 1`),
            ],
        });
    })();
    return [indices, off];
})();

PREP['dp-2d'] = (() => {
    const { a, b } = IN.lcs;
    const x0 = -3.4, y0 = 1.9, size = 1.0, rowY = (k: number) => +(y0 - k * size).toFixed(2), vars: [number, number, number] = [6.2, 1.6, 0];
    /** The strings and the table, as in the scene's run: a across the top, b down the left, one array per table row. */
    const table = (pr: (col: string) => string, extra: (k: number) => Json): Json[] => {
        const i = pr('i'), j = pr('j');
        return [
            array('a', 'a', [x0 + size, +(y0 + 1.25).toFixed(2), 0], { from: inp('a'), itemType: 'character', cellSize: size, fontSize: 14, showIndices: false,
                highlightExpr: `${j} >= 1 and idx == ${j} - 1`, markers: [marker('j − 1', `${j} - 1`, GOLD, `${j} >= 1`)] }),
            array('b', 'b', [x0 - size - 0.25, rowY(1), 0], { from: inp('b'), itemType: 'character', cellSize: size, fontSize: 14, showIndices: false, labelSide: 'top',
                direction: [0, -1, 0], arraySpacing: size, highlightExpr: `${i} >= 1 and idx == ${i} - 1` }),
            ...Array.from({ length: b.length + 1 }, (_, k) => array(`row${k}`, '', [x0, rowY(k), 0], {
                from: pr(`r${k}`), cellSize: size, fontSize: 14, color: PURPLE, showIndices: false, highlightExpr: `${i} == ${k} and idx == ${j}`, ...extra(k) })),
        ];
    };
    const indices = (() => {
        const S = PREP_TABLE_SOURCE, pr = prepColumn('table-indices'), text = prepText(pr);
        return prepStep('dp-2d', {
            id: 'table-indices', title: 'the table\'s extra row and column', description: 'The table is one row and one column larger than the strings: cell dp[i][j] is about b[i − 1] and a[j − 1].',
            file: 'table_indices.py', source: S, trace: prepTableTrace(a, b),
            sections: [
                section(S, 'pt-size', 'One row and column more than the strings', 'def table_indices(', 'rows, cols =', { hint: 'One row per prefix of b and one column per prefix of a, the empty ones included.' }),
                section(S, 'pt-walk', 'Each cell and the two letters it is about', 'for i in range(1, rows)', 'return rows * cols', { hint: 'Rows from 1, columns from 1; row i reads the i-th letter of b and column j the j-th letter of a.' }),
            ],
            annotations: [
                doc('table_indices', '`table_indices(a, b)` solves nothing: it walks the table\'s cells and names the letter each row and column reads, so the main code\'s `b[i - 1] == a[j - 1]` is familiar.'),
                doc('a', 'The first string; its letters head the columns.'), doc('b', 'The second string; its letters head the rows.'),
                doc('rows', 'The table\'s row count: `len(b) + 1`.'), doc('cols', 'The table\'s column count: `len(a) + 1`.'),
                doc('i', 'The row: how many letters of `b` are considered.'), doc('j', 'The column: how many letters of `a` are considered.'),
                doc('letter_b', 'The `i`-th letter of `b`, at index `i - 1`.'), doc('letter_a', 'The `j`-th letter of `a`, at index `j - 1`.'),
                docExpr(S, 'for i in range(1, rows)', 'range(1, rows)', '`1` to `rows - 1`: row 0 is the empty prefix of `b` and is never filled.'),
                docExpr(S, 'letter_b = b[i - 1]', 'b[i - 1]', 'Row `i` is about the first `i` letters of `b`; the last of them is at index `i - 1`.'),
                docExpr(S, 'letter_a = a[j - 1]', 'a[j - 1]', 'Column `j` is about the first `j` letters of `a`; the last of them is at index `j - 1`.'),
            ],
            elements: [
                ...table(pr, k => ({ colorExpr: `${k} == 0 or idx == 0 ? '#6b7280' : ''` })),
                text('size', vars),
                { ...text('i', vars), connectTo: { object: 'b', indexExpr: `${pr('i')} >= 1 ? ${pr('i')} - 1 : -1` } },
                { ...text('j', vars), connectTo: { object: 'a', indexExpr: `${pr('j')} >= 1 ? ${pr('j')} - 1 : -1` } },
                label('letter-b', pr('bText'), vars), label('letter-a', pr('aText'), vars), text('cell', vars),
            ],
        });
    })();
    const off = (() => {
        const S = PREP_TABLE_OFF_SOURCE, pr = prepColumn('table-off-by-one'), text = prepText(pr);
        return prepStep('dp-2d', {
            id: 'table-off-by-one', title: 'starting at 0, then fixed', description: 'The main code with both loops starting at 0: b[−1] and dp[−1] wrap round, with no error. Then the same loops from 1.',
            file: 'lcs_off_by_one.py', source: S, trace: prepTableOffTrace(a, b),
            sections: [
                section(S, 'pl-wrong', 'Loops that start at row 0 and column 0', 'def lcs_wrong(', 'return dp[-1][-1]', { hint: 'The main code with range(len(b) + 1) and range(len(a) + 1): no starting value.' }),
                { ...section(S, 'pl-fixed', 'The same loops, starting at 1', 'def lcs_fixed(', 'return dp[-1][-1]', { hint: 'The main code: both ranges start at 1.' }), to: lineOf(S, 'return dp[-1][-1]', 'def lcs_fixed(') },
            ],
            annotations: [
                doc('lcs_wrong', 'The main code with both loops starting at 0. Row 0 and column 0 get filled from wrapped-around indices, and every later cell builds on them.'),
                doc('lcs_fixed', 'The function above with the loops starting at 1.'),
                doc('a', 'The first string.'), doc('b', 'The second string.'),
                doc('dp', '`dp[i][j]` is the answer for the first `i` letters of `b` and the first `j` letters of `a`.'),
                doc('i', 'The row.'), doc('j', 'The column.'),
                docExpr(S, 'for i in range(len(b) + 1)', 'range(len(b) + 1)', 'The off-by-one: this starts at 0, where `b[i - 1]` is `b[-1]`, the LAST letter, and `dp[i - 1]` is the last row.'),
                docExpr(S, 'for i in range(1, len(b) + 1)', 'range(1, len(b) + 1)', 'Starts at 1: row 0 stays 0, and `b[i - 1]` begins at `b[0]`.'),
            ],
            elements: [
                // In the mistaken run, a row-0 or column-0 cell that is not 0 is red.
                ...table(pr, k => ({ colorExpr: `${pr('fixed')} == 0 and (${k} == 0 or idx == 0) and arrayAt(${pr(`r${k}`)}, idx) != 0 ? '${PREP_RED}' : ''` })),
                text('i', vars), text('j', vars), text('cmp', vars),
                text('cell', vars, `${pr('bad')} == 1`), text('want', vars),
                label('verdict', pr('verdict'), vars, undefined, `${pr('bad')} == 1`),
            ],
        });
    })();
    return [indices, off];
})();

PREP['two-pointers'] = (() => {
    const S = PREP_TWO_ENDS_SOURCE, pr = prepColumn('two-ends'), text = prepText(pr);
    // The second step: which index to move. The sum at the two ends, then a goal above it and a goal below it.
    const which = (() => {
        const W = PREP_WHICH_SIDE_SOURCE, pw = prepColumn('which-side'), text = prepText(pw), { nums } = IN.twoPointers;
        const ends = nums[0]! + nums[nums.length - 1]!;
        return prepStep('two-pointers', {
            id: 'which-side', title: 'which index to move', description: 'On a sorted array, moving left can only raise the sum and moving right can only lower it.',
            file: 'which_side.py', source: W, trace: prepWhichSideTrace(nums, [ends + 5, ends - 7]), structure: STEP_DIAGRAMS.whichSide,
            sections: [
                section(W, 'pw-sum', 'The sum at the two ends', 'def which_side(', 'total = nums[left] + nums[right]', { hint: 'left on the first index, right on the last, and the sum of the two numbers.' }),
                section(W, 'pw-try', 'What each move would do to the sum', 'if_left_moves =', 'if_right_moves =', { hint: 'The sum with left one step in, and the sum with right one step in.' }),
                section(W, 'pw-pick', 'Pick the move that helps', 'if total < goal', 'return side', { hint: 'Too small: move left. Otherwise: move right.' }),
            ],
            annotations: [
                doc('which_side', '`which_side(nums, goal)` makes ONE decision: with the sum of the two ends too small or too big for `goal`, which index should move. The main code makes this decision every pass.'),
                doc('nums', 'A SORTED array, smallest to largest. The rule depends on that.'),
                doc('goal', 'The sum being aimed for.'),
                doc('left', 'The index of the smaller number of the pair.'), doc('right', 'The index of the larger number of the pair.'),
                doc('total', 'The sum of the two numbers the indices are on.'),
                doc('if_left_moves', 'The sum if `left` steps right: never smaller than `total`.'),
                doc('if_right_moves', 'The sum if `right` steps left: never bigger than `total`.'),
                doc('side', 'The index to move.'),
                docExpr(W, 'if_left_moves = nums[left + 1] + nums[right]', 'nums[left + 1]', 'The next number to the right. Sorted order means `nums[left + 1] >= nums[left]`, so swapping it in cannot lower the sum.'),
                docExpr(W, 'if_right_moves = nums[left] + nums[right - 1]', 'nums[right - 1]', 'The next number to the left. Sorted order means `nums[right - 1] <= nums[right]`, so swapping it in cannot raise the sum.'),
                docExpr(W, 'if total < goal', 'total < goal', 'Too small: the sum has to grow, and only moving `left` can do that.'),
            ],
            elements: [
                // The cell a move would bring in is teal (left's) or pink (right's) while that move is being weighed.
                array('nums', 'nums', [-4.5, 1.2, 0], { from: inp('nums'), highlightExpr: `idx == ${pw('left')} or idx == ${pw('right')}`,
                    colorExpr: `${pw('weigh')} == 1 and idx == ${pw('left')} + 1 ? '${TEAL}' : (${pw('weigh')} == 2 and idx == ${pw('right')} - 1 ? '${PINK}' : '')`,
                    markers: [marker('left', pw('left')), marker('right', pw('right'), PINK),
                        marker('left + 1', `${pw('left')} + 1`, TEAL, `${pw('weigh')} == 1`), marker('right − 1', `${pw('right')} - 1`, PINK, `${pw('weigh')} == 2`)] }),
                text('total', [-4, -2.6, 0]),
                text('up', [-4, -2.6, 0], `${pw('pick')} == 1`),
                text('down', [-4, -2.6, 0], `${pw('pick')} == 2`),
                text('goal', [4, -2.6, 0]),
                text('side', [4, -2.6, 0]),
            ],
        });
    })();
    return [prepStep('two-pointers', {
        id: 'two-ends', title: 'two indices closing in', description: 'left starts at the first index and right at the last; each pass drops one cell until they meet.',
        file: 'close_in.py', source: S, trace: prepTwoEndsTrace(IN.twoPointers.nums), structure: STEP_DIAGRAMS.closeIn,
        sections: [
            section(S, 'pe-ends', 'Start on the first and the last index', 'def close_in(', 'moves = 0', { hint: 'left is 0, right is the last index, and a counter starts at 0.' }),
            section(S, 'pe-loop', 'While two cells remain, drop one', 'while left < right', 'moves += 1', { hint: 'Loop while the indices are on different cells; count the cells in play, then move one index inward, taking turns.' }),
            section(S, 'pe-done', 'They met', 'return moves', null, { hint: 'Return how many moves it took.' }),
        ],
        annotations: [
            doc('close_in', '`close_in(nums)` solves nothing: it walks two indices inward from both ends, one cell dropped each pass, so the main code\'s `left`, `right` and `while left < right` are familiar.'),
            doc('nums', 'The input numbers, at indices `0` to `len(nums) - 1`. Their values do not matter in this step.'),
            doc('left', 'The leftmost index still in play. It only moves right.'),
            doc('right', 'The rightmost index still in play. It only moves left.'),
            doc('moves', 'How many cells have been dropped so far.'),
            doc('in_play', 'How many cells are left between the two indices, both included.'),
            docExpr(S, 'left, right = 0, len(nums) - 1', 'len(nums) - 1', 'The last index. `len(nums)` is one past the end: `nums[len(nums)]` raises `IndexError`.'),
            docExpr(S, 'while left < right', 'left < right', 'True while the two indices are on different cells. When `left == right` one cell is left, and one cell cannot be a pair.'),
            docExpr(S, 'in_play = right - left + 1', 'right - left + 1', 'An inclusive range `left .. right` holds `right - left + 1` cells.'),
            docExpr(S, 'if moves % 2 == 0', 'moves % 2 == 0', 'Only a way to take turns here. The main code decides which side to move from the sum of the two values.'),
        ],
        elements: [
            array('nums', 'nums', [-4.5, 1.2, 0], { from: inp('nums'), highlightExpr: `idx >= ${pr('left')} and idx <= ${pr('right')}`,
                markers: [marker('left', pr('left')), marker('right', pr('right'), PINK)] }),
            { ...text('left', [-4, -2.6, 0]), connectTo: { object: 'nums', indexExpr: pr('left') } },
            { ...text('right', [-4, -2.6, 0]), connectTo: { object: 'nums', indexExpr: pr('right') } },
            text('play', [4, -2.6, 0]), text('moves', [4, -2.6, 0]),
        ],
    }), which];
})();

pattern({
    prep: PREP['prefix-sum'],
    id: 'prefix-sum', title: 'Running totals (prefix sum)', file: 'prefix_sum.py', source: PREFIX_SOURCE,
    runTitle: 'Range sums from running totals (build_prefix, range_sum)', structure: PREFIX_DIAGRAMS.main,
    input: { nums: IN.prefix.nums }, trace: prefixSumTrace(IN.prefix.nums, IN.prefix.queries),
    sections: [
        section(PREFIX_SOURCE, 'p-start', 'Start from the empty sum', 'def build_prefix(', 'prefix = [0]', {
            hint: 'prefix begins as [0]: the sum of no numbers, so the first range can subtract it.' }),
        section(PREFIX_SOURCE, 'p-build', 'Extend the running total', 'for k, x in enumerate', 'return prefix', {
            hint: 'Each new entry is the previous total plus the next number; one pass builds all n + 1 entries.',
            prompt: 'Explain why prefix gets n + 1 entries and why prefix[k + 1], not prefix[k], holds the sum through nums[k].' }),
        section(PREFIX_SOURCE, 'p-query', 'Answer a range in one subtraction', 'def range_sum(', 'return prefix[j + 1]', {
            hint: 'The total up to j minus the total before i leaves exactly nums[i..j].',
            prompt: 'Explain why prefix[j + 1] - prefix[i] is the sum of nums[i..j], and what goes wrong with prefix[j] - prefix[i].' }),
    ],
    annotations: [
        doc('build_prefix', '`build_prefix(nums)` returns the running totals of `nums`: a list one longer than `nums` whose entry `m` is the sum of the first `m` numbers. One O(n) pass.'),
        doc('range_sum', '`range_sum(prefix, i, j)` is the sum of `nums[i..j]`, both ends included, read from the running totals in O(1).'),
        doc('nums', 'The input numbers. They never change, which is what makes precomputing totals worthwhile.'),
        doc('prefix', '`prefix[m]` is the sum of `nums[0..m-1]`, the first `m` numbers. It has `len(nums) + 1` entries; `prefix[0] = 0` is the empty sum.'),
        doc('k', 'The index of the number being added, 0 to `len(nums) - 1`.'),
        doc('x', 'The number being added, `nums[k]`.'),
        doc('i', 'The first index of the range, included.'),
        doc('j', 'The last index of the range, included; the total through it is `prefix[j + 1]`.'),
        docExpr(PREFIX_SOURCE, 'prefix.append', 'prefix[-1] + x', 'The total so far plus the next number: the sum of the first `k + 1` numbers, which becomes `prefix[k + 1]`.'),
        docExpr(PREFIX_SOURCE, 'return prefix[j + 1]', 'prefix[j + 1]', 'The sum of `nums[0..j]`: everything up to and including the range\'s end.'),
        docExpr(PREFIX_SOURCE, 'return prefix[j + 1]', 'prefix[i]', 'The sum of `nums[0..i-1]`: everything before the range, which the subtraction removes.'),
        docBlock(PREFIX_SOURCE, 'for k, x in enumerate', 'prefix.append', 'One pass over `nums`, each step appending the previous total plus the next number. After it, `prefix` holds every running total.'),
    ],
    markdown: `# Running totals (prefix sum)

**Signal:** many "sum of nums[i..j]" queries on an array that does not change.

**Prep (the first two steps):** before the algorithm, two short runs with nothing to solve.

1. **What prefix[m] covers** builds the totals naming each index: \`prefix\` has n + 1 entries, and \`prefix[m]\` is the sum of the first m numbers, \`nums[0..m − 1]\`.
2. **One index off, then fixed** answers this scene's queries with \`prefix[j]\` in place of \`prefix[j + 1]\`: no error, a sum one item short. It then runs the fixed version.

Build \`prefix\` once, where \`prefix[m]\` is the sum of the first \`m\` numbers. Each prefix cell sits on the boundary *before* position m, so it covers everything to its left. Then

$$\\text{sum}(i..j) = \\text{prefix}[j+1] - \\text{prefix}[i]$$

because the larger prefix includes the range and the smaller one removes everything before it. Building costs O(n); every query after that costs O(1).

${MD_TAIL}

**Practice:** Range Sum Query, Contiguous Array, Subarray Sum Equals K.`,
    prompt: 'Explain why prefix[j+1] - prefix[i] isolates the range. Stress the off-by-one: prefix has n+1 entries and prefix[0] = 0. Ask the learner to predict a query answer before the player reveals it. Displayed Python is not executing in the browser. On the two prep steps (the first two), stay on indices. On the first: prefix[m] sums the first m numbers, so its last index is m - 1; ask which index each entry ends at. On the second (one index off, then fixed): ask which item prefix[j] - prefix[i] loses and why no error is raised; in its second half ask what changed.',
    elements: [
        array('nums', 'nums', [-5, 1.8, 0], {
            from: inp('nums'),
            highlightExpr: `${tr('querying')} == 1 ? (idx >= ${tr('qi')} and idx <= ${tr('qj')}) : idx == ${tr('k')}`,
            markers: [marker('k', tr('k')), marker('i', tr('qi'), PINK), marker('j', tr('qj'), PINK)],
        }),
        array('prefix', 'prefix', [-5.675, -0.9, 0], {
            from: tr('prefix'), color: '#b69bea',
            highlightExpr: `${tr('querying')} == 1 ? (idx == ${tr('qi')} or idx == ${tr('qj')} + 1) : false`,
            markers: [marker('i', tr('qi'), PINK), marker('j + 1', `${tr('qj')} + 1`, PINK, `${tr('querying')} == 1`)],
        }),
        label('x', unset('k', 'k'), [-4.5, -3.6, 0], ['nums', tr('k')]),
        label('last', `concat('prefix[-1] = ', arrayAt(${tr('prefix')}, ${tr('n')} - 1))`, [-4.5, -3.6, 0], ['prefix', `${tr('n')} - 1`]),
        label('answer', `concat('range sum = ', ${tr('hasAnswer')} == 1 ? ${tr('answer')} : '—')`, [4, -3.6, 0]),
    ],
});

/**
 * Why two_sum's one pass is right, as a proof for the Math view: a pair is a number and its complement, the earlier
 * one is already in seen when the later one arrives, and whatever the lookup finds is a real pair of two different
 * indices because num is recorded only after it. Worked numbers from the scene's own input. Coloured like the
 * code: the current number gold, an earlier one pink, the target teal.
 */
function twoSumProof(nums: number[], T: number) {
    // The run as the code does it: the first index whose complement is already seen.
    const seen = new Map<number, number>();
    let hit: [number, number] | null = null;
    for (let i = 0; i < nums.length && !hit; i++) {
        const other = T - nums[i]!;
        if (seen.has(other)) hit = [seen.get(other)!, i];
        else seen.set(nums[i]!, i);
    }
    const xa = String.raw`\htmlClass{hl-b}{x_a}`, xb = String.raw`\htmlClass{hl-a}{x_b}`, t = String.raw`\htmlClass{hl-c}{T}`;
    const xk = String.raw`\htmlClass{hl-b}{x_k}`, xi = String.raw`\htmlClass{hl-a}{x_i}`;
    const highlights = {
        a: { color: 'gold', label: 'The later number of the pair: num, at index i' },
        b: { color: 'pink', label: 'The earlier number of the pair: a key in seen' },
        c: { color: 'teal', label: `T = ${T}: the target` },
    };
    const only = (...keys: (keyof typeof highlights)[]) => Object.fromEntries(keys.map(k => [k, highlights[k]]));
    const [k, i] = hit ?? [-1, -1];
    return {
        id: 'two_sum_one_pass', title: 'Why one pass finds the pair', technique: 'direct',
        goal: String.raw`Show that two_sum returns indices $k < i$ with $x_k + x_i = T$ whenever such a pair exists, looking at each number once.`,
        prompt: 'Walk the argument with the numbers from this run. The key moves: the pair is a number and its complement, so the later number knows exactly which value to look for; the earlier number is already in seen when the later one arrives; and looking up before recording means a number never pairs with itself.',
        steps: [
            { id: 'pair', type: 'definition', label: 'A pair, earlier then later', math: String.raw`${xa} + ${xb} = ${t},\quad a < b`, highlights: only('a', 'b', 'c'), sceneStep: 1,
                justification: String.raw`Name the numbers $x_0, x_1, \dots$; suppose some pair adds up to $T$, and call its earlier index $a$ and its later index $b$.`,
                explanation: hit ? `Here nums = [${nums.join(', ')}] and T = ${T}: x_${k} + x_${i} = ${nums[k]} + ${nums[i]} = ${T}.` : `Here nums = [${nums.join(', ')}] and T = ${T}.` },
            { id: 'complement', type: 'step', label: 'The later number knows its partner', math: String.raw`${xa} = ${t} - ${xb}`, highlights: only('a', 'b', 'c'), sceneStep: 1,
                justification: String.raw`Rearrange: the partner of $x_b$ is the single value $T - x_b$. That is other = target - num, the only key worth looking up.`,
                explanation: hit ? `At index ${i}, num = ${nums[i]} and other = ${T} − ${nums[i]} = ${T - nums[i]!}.` : 'Each number needs exactly one partner value.' },
            { id: 'found', type: 'step', label: 'The partner is already in seen', math: String.raw`${xa} \in S_b`, highlights: only('b'), sceneStep: 1,
                justification: String.raw`Let $S_b$ be the numbers recorded before index $b$, the keys of seen when the loop reaches $b$. Since $a < b$, $x_a$ was recorded at step $a$, so the lookup at $b$ hits, if an earlier pair has not been found already.`,
                explanation: hit ? `Before index ${i}, seen holds ${nums.slice(0, i).join(', ')}, and ${T - nums[i]!} is among them.` : 'No lookup ever hits on this input.' },
            { id: 'valid', type: 'conclusion', label: 'What it returns is a real pair', math: String.raw`${xk} + ${xi} = ${t},\quad k < i`, highlights: only('a', 'b', 'c'), sceneStep: 1,
                justification: String.raw`When the lookup hits at $i$, $k$ = seen[other] is an earlier index holding $T - x_i$, so $x_k + x_i = T$. And $k < i$, never $k = i$: num is recorded only after the lookup, so a number cannot find itself. Each number is looked up once and recorded once, O(1) on average each: O(n) time, O(n) memory.`,
                explanation: hit ? `Here it returns [${k}, ${i}]: ${nums[k]} + ${nums[i]} = ${T}.` : 'With no pair, every lookup misses and it returns [].' },
        ],
    };
}

/**
 * Why subarray_sum's count is right, as a proof for the Math view: a range's sum is the difference of two prefix sums,
 * so the ranges ending at each index are the earlier prefixes equal to the current one minus target. The worked
 * numbers come from the scene's own input. Coloured like the code's two sums: the current prefix gold, an earlier
 * one pink, the target teal.
 */
function subarraySumProof(nums: number[], T: number) {
    const P = [0];
    for (const x of nums) P.push(P.at(-1)! + x);
    const ranges: [number, number][] = [];
    for (let j = 1; j < P.length; j++) for (let i = 0; i < j; i++) if (P[j]! - P[i]! === T) ranges.push([i, j]);
    const perEnd = P.map((pj, j) => P.slice(0, j).filter(pi => pi === pj - T).length).slice(1);
    const pj = String.raw`\htmlClass{hl-a}{P_j}`, pi = String.raw`\htmlClass{hl-b}{P_i}`, t = String.raw`\htmlClass{hl-c}{T}`;
    const highlights = {
        a: { color: 'gold', label: 'P_j: the running sum after the first j numbers (running_sum)' },
        b: { color: 'pink', label: 'P_i: an earlier running sum (a key in count)' },
        c: { color: 'teal', label: `T = ${T}: the target` },
    };
    // Each step names only the colours its own math uses.
    const only = (...keys: (keyof typeof highlights)[]) => Object.fromEntries(keys.map(k => [k, highlights[k]]));
    const list = (xs: number[]) => xs.join(', ');
    const show = ([i, j]: [number, number]) => `[${nums.slice(i, j).join(', ')}]`;
    return {
        id: 'subarray_sum_count', title: 'Why counting earlier prefix sums counts the subarrays', technique: 'direct',
        goal: String.raw`Show that the number of subarrays summing to $T$ is $\sum_{j=1}^{n} \#\{\, i < j : P_i = P_j - T \,\}$, which is what subarray_sum adds up.`,
        prompt: 'Walk the argument with the numbers from this run. The key move: a range sum is a difference of two prefix sums, so asking for a range that sums to T is asking for an earlier prefix equal to P_j - T. The seed {0: 1} is P_0 = 0, the empty prefix.',
        steps: [
            { id: 'prefix', type: 'definition', label: 'Prefix sums', math: String.raw`P_0 = 0,\quad ${pj} = \sum_{k=0}^{j-1} a_k`, highlights: only('a'), sceneStep: 3,
                justification: String.raw`$P_j$ adds up the first $j$ numbers $a_0, \dots, a_{j-1}$; $P_0 = 0$ is the empty prefix, before the array starts.`,
                explanation: `Here nums = [${list(nums)}], so P = ${list(P)}. running_sum is P_j after j numbers, and the seed {0: 1} in count is P_0 = 0.` },
            { id: 'telescope', type: 'step', label: 'A range is a difference', math: String.raw`\sum_{k=i}^{j-1} a_k = ${pj} - ${pi}`, highlights: only('a', 'b'), sceneStep: 3,
                justification: String.raw`$P_j$ sums $a_0$ to $a_{j-1}$ and $P_i$ sums $a_0$ to $a_{i-1}$; subtracting removes the shared start and leaves $a_i$ to $a_{j-1}$.`,
                explanation: ranges.length ? `For example the range ${show(ranges[0]!)} (i = ${ranges[0]![0]}, j = ${ranges[0]![1]}) sums to P_${ranges[0]![1]} − P_${ranges[0]![0]} = ${P[ranges[0]![1]]} − ${P[ranges[0]![0]]} = ${T}.` : 'Every range sum is read off two prefix sums this way.' },
            { id: 'match', type: 'step', label: 'Sums to T exactly when', math: String.raw`${pj} - ${pi} = ${t} \iff ${pi} = ${pj} - ${t}`, highlights: only('a', 'b', 'c'), sceneStep: 3,
                justification: String.raw`Rearrange: the range $a_i, \dots, a_{j-1}$ sums to $T$ exactly when the earlier prefix $P_i$ equals $P_j - T$. That is the key subarray_sum looks up.`,
                explanation: `Here T = ${T}: at each j, look for earlier prefixes equal to P_j − ${T}.` },
            { id: 'per-end', type: 'step', label: 'The ranges ending here', math: String.raw`c_j = \sum_{i=0}^{j-1} \delta\left(${pi} - \left(${pj} - ${t}\right)\right)`, highlights: only('a', 'b', 'c'), sceneStep: 3,
                justification: String.raw`$\delta$ is the Kronecker delta on whole numbers: $\delta(0) = 1$ and $\delta(x) = 0$ otherwise, so each term is 1 exactly when $P_i = P_j - T$, and $c_j$ counts the earlier $i$ with $P_i = P_j - T$. Each such $i$ starts a different range ending at $a_{j-1}$. When the loop reaches $a_{j-1}$, count holds exactly $P_0, \dots, P_{j-1}$, because it records $P_j$ only after the lookup, so $c_j$ is exactly count.get(running_sum - target, 0), what the loop adds to subarray_count.`,
                explanation: `Here the counts added at each step are ${list(perEnd)}.` },
            { id: 'total', type: 'conclusion', label: 'Add over every end', math: String.raw`\boxed{N = \sum_{j=1}^{n} c_j}`, sceneStep: 3,
                justification: String.raw`Every subarray has exactly one end and one start, so adding the per-end counts $c_j$ counts each subarray once: the total $N$ is subarray_count.`,
                explanation: `Here ${list(perEnd)} add up to ${ranges.length}: ${ranges.map(show).join(', ')}.` },
        ],
    };
}

/**
 * Structure diagrams for the hash-map files, each at its telling moment: Two Sum the moment the partner is found
 * (and subarray_sum at its last number), the dict read both ways, and the pitfall finding the number itself.
 */
function hashMapDiagrams(nums: number[], target: number, sums: number[], sumTarget: number) {
    // Two Sum up to the hit: what seen holds then, and who the partner is.
    const seen = new Map<number, number>();
    let hit = -1;
    for (const [i, x] of nums.entries()) { if (seen.has(target - x)) { hit = i; break; } seen.set(x, i); }
    const x = nums[hit]!, other = target - x, partner = seen.get(other)!;
    const entries = (m: Map<number, number>, tone?: (k: number) => string | undefined) =>
        [...m].map(([key, value]) => ({ key, value, ...(tone?.(key) ? { tone: tone(key) } : {}) }));
    // subarray_sum at its last number: the counts of running sums before it, and the one it looks up.
    const count = new Map<number, number>([[0, 1]]);
    let run = 0, found = 0;
    const runs: number[] = [];
    sums.forEach((v, k) => {
        run += v;runs.push(run);
        if (k < sums.length - 1) { found += count.get(run - sumTarget) ?? 0; count.set(run, (count.get(run) ?? 0) + 1); }
    });
    const want = run - sumTarget, more = count.get(want) ?? 0, last = sums.length - 1;
    const twice = nums[1]! * 2;
    return {
        main: {
            title: 'Remember what you have seen',
            gap: 'lg',
            // Visual Cue: the inputs show from the start; the rest appears as the learner's code builds it.
            given: ['nums', 'target', 'sums', 'sum_target'],
            items: [
                // seen sits over nums, so each stored index points straight down at its number; labels go
                // left to keep that way clear.
                { kind: 'group', id: 'two_sum', function: 'two_sum', frame: true, title: `two_sum(nums, ${target})`, layout: 'grid', gap: 'md', items: [
                    { kind: 'map', id: 'seen', label: 'seen', header: ['number', 'index'], dir: 'row', at: [0, 0],
                        entries: entries(seen, k => (k === other ? 'good' : undefined)) },
                    { kind: 'value', id: 'other', label: 'other', tex: `${target} - ${x} = ${other}`, tone: 'accent', at: [1, 0] },
                    { kind: 'array', id: 'nums', label: 'nums', labelAt: 'left', items: nums, at: [0, 1] },
                    { kind: 'value', id: 'target', label: 'target', value: target, at: [1, 1] },
                    { kind: 'value', id: 'answer', label: 'return', value: `[${partner}, ${hit}]`, tone: 'good', at: [1, 2] },
                ] },
                { kind: 'group', id: 'subarray_sum', function: 'subarray_sum', frame: true, title: `subarray_sum(nums, ${sumTarget})`, layout: 'grid', gap: 'md', items: [
                    { kind: 'array', id: 'sums', label: 'nums', labelAt: 'left', items: sums, at: [0, 0] },
                    { kind: 'value', id: 'sum_target', label: 'target', value: sumTarget, at: [1, 0] },
                    { kind: 'array', id: 'runs', label: 'running_sum', labelAt: 'left', items: runs, indices: false, at: [0, 1] },
                    { kind: 'value', id: 'want', label: 'look up', tex: `${run} - ${sumTarget} = ${want}`, tone: 'accent', at: [1, 1] },
                    { kind: 'map', id: 'count', label: 'count', header: ['running sum', 'times seen'], dir: 'row', at: [0, 2],
                        entries: entries(count, k => (k === want ? 'good' : undefined)) },
                    { kind: 'value', id: 'found', label: 'subarray_count', tex: `${found} + ${more} = ${found + more}`, tone: 'good', at: [1, 2] },
                ] },
            ],
            // No pointer under nums: it would land outside the two_sum frame; the highlight marks i.
            highlights: [{ targets: [`nums.${hit}`, `runs.${last}`], tone: 'accent' }, { targets: `nums.${partner}`, tone: 'good' }],
            links: [
                { id: 'lookup', from: 'other', to: `seen.${other}.key`, label: 'other in seen?', tone: 'accent' },
                { id: 'partner', from: `seen.${other}.value`, to: `nums.${partner}`, line: 'dotted', tone: 'good' },
                ...(more ? [{ id: 'count_lookup', from: 'want', to: `count.${want}.key`, tone: 'accent' }] : []),
            ],
            caption: `${x} needs ${other}, seen at index ${partner}: one lookup instead of a second loop. subarray_sum counts earlier running sums the same way.`,
        },
        lookup: {
            title: 'seen: number → index',
            gap: 'lg',
            given: ['nums'],
            // seen over nums: each stored index points down at its number without crossing a key.
            items: [
                { kind: 'map', id: 'seen', label: 'seen', header: ['number', 'index'], dir: 'row',
                    entries: [...nums.entries()].map(([i, v]) => ({ key: v, value: i, ...(i === 1 ? { tone: 'accent' } : {}) })) },
                { kind: 'array', id: 'nums', label: 'nums', labelAt: 'left', items: nums },
                { kind: 'group', id: 'asks', layout: 'row', gap: 'lg', items: [
                    { kind: 'value', id: 'stored', label: `${nums[1]} in seen`, value: 'True', tone: 'good' },
                    { kind: 'value', id: 'index', label: `seen[${nums[1]}]`, value: 1, tone: 'accent' },
                    { kind: 'value', id: 'wrong', label: '1 in seen', value: String(nums.includes(1) ? 'True' : 'False'), tone: 'bad' },
                ] },
            ],
            links: [{ from: `seen.${nums[1]}.value`, to: 'nums.1', line: 'dotted', tone: 'accent', label: 'the value is where it sits' }],
            caption: '"in" asks about keys: numbers. An index is not a key.',
        },
        early: {
            title: `two_sum_too_early(nums, ${twice}): recorded before the lookup`,
            gap: 'lg',
            given: ['nums'],
            items: [
                { kind: 'map', id: 'seen', label: 'seen', header: ['number', 'index'], dir: 'row', entries: [{ key: nums[0], value: 0 }, { key: nums[1], value: 1, tone: 'bad' }] },
                { kind: 'array', id: 'nums', label: 'nums', labelAt: 'left', items: nums },
                { kind: 'group', id: 'asks', layout: 'row', gap: 'lg', items: [
                    { kind: 'value', id: 'other', label: 'other', tex: `${twice} - ${nums[1]} = ${nums[1]}`, tone: 'accent' },
                    { kind: 'value', id: 'answer', label: 'return', value: '[1, 1]', tone: 'bad' },
                ] },
            ],
            pointers: [{ to: 'nums.1', label: 'i', side: 'bottom', tone: 'accent' }],
            highlights: [{ targets: 'nums.1', tone: 'bad' }],
            links: [{ from: `seen.${nums[1]}.value`, to: 'nums.1', line: 'dotted', tone: 'bad', label: 'itself' }],
            caption: `${nums[1]} finds its own entry: the same index twice. Look the partner up before recording the number.`,
        },
    };
}

// ── Hash map: Two Sum, then subarrays summing to target, both remembering what they have seen in a dict ──
(() => {
    const { nums, target, sums, sumTarget } = IN.hashMap;
    const twoSum = twoSumTrace(nums, target), sub = subarraySumTrace(sums, sumTarget);
    const DIAGRAMS = hashMapDiagrams(nums, target, sums, sumTarget);
    const L1 = (t: string) => hashLine('two_sum', t), L2 = (t: string) => hashLine('subarray_sum', t);
    const ref = (line: number) => ({ file: 'hash-map', line });
    const S = (id: string, title: string, start: string, end: string | null, extra: { hint?: string; prompt?: string }) =>
        section(HASH_MAP_SOURCE, id, title, start, end, extra);
    // A dict over a table's keys / vals columns, the entry being read or written lit.
    const dict = (id: string, c: (col: string) => string, origin: number[], extra: Json = {}): Json => ({
        id, type: 'dict', label: id, origin, labelSide: 'left', cellSize: 1.35, fontSize: 16, indexFontSize: 10, axisLabels: ARRAY_TEXT,
        lengthExpr: `arrayCount(${c('keys')})`, keyExpr: `arrayAt(${c('keys')}, idx)`, valueExpr: `arrayAt(${c('vals')}, idx)`,
        highlightExpr: `idx == ${c('look')}`, ...extra,
    });
    // Two Sum: nums with i; seen maps each number to its index, and each entry points back at that cell. On a
    // hit, nums[i] points at the entry for its partner.
    const found = `${tr('cond')} == 1`;
    const twoSumElements: Json[] = [
        array('nums', 'nums', [-4.4, 2.4, 0], { from: inp('nums'), highlightExpr: `idx == ${tr('i')}`,
            markers: [marker('i', tr('i'), PINK, `${tr('i')} >= 0`)],
            connectTo: { object: 'seen', indexExpr: `idx == ${tr('i')} and ${found} ? ${tr('look')} : -1`, arrow: true, pinned: true, color: GOLD } }),
        dict('seen', tr, [-4.4, -0.8, 0], {
            markers: [marker('other', tr('look'), GOLD, `${found}`)],
            connectTo: { object: 'nums', indexExpr: 'value', arrow: true, pinned: true, color: '#7f93aa',
                highlightExpr: `idx == ${tr('look')} and ${found}` } }),
        { ...label('i', `${tr('i')} < 0 ? 'i: —' : concat('i = ', ${tr('i')})`, [4.6, -3.6, 0], ['nums', tr('i')]), codeRef: ref(L1('for i, num')) },
        { ...label('num', `${tr('i')} < 0 ? 'num: —' : concat('num = ', ${tr('num')})`, [4.6, -3.6, 0], ['nums', tr('i')]), codeRef: ref(L1('for i, num')) },
        { ...label('target', `concat('target = ', ${inp('target')})`, [4.6, -3.6, 0]), codeRef: ref(L1('other = target - num')) },
        { ...label('target-num', `${tr('hasOther')} == 0 ? 'target - num: —' : concat('target - num = ', ${inp('target')}, ' - ', ${tr('num')}, ' = ', ${tr('other')})`, [4.6, -3.6, 0]), codeRef: ref(L1('other = target - num')) },
        { ...label('other', `${tr('hasOther')} == 0 ? 'other: —' : concat('other = ', ${tr('other')})`, [4.6, -3.6, 0]), codeRef: ref(L1('other = target - num')) },
        { ...label('cond', `${tr('cond')} < 0 ? 'other in seen: —' : (${found} ? 'other in seen → True' : 'other in seen → False')`, [4.6, -3.6, 0],
            ['seen', `${found} ? ${tr('look')} : -1`], `${tr('line')} == ${L1('if other in seen')}`), codeRef: ref(L1('if other in seen')) },
        { ...label('result', tr('returned'), [4.6, -3.6, 0]), codeRef: ref(L1('return [seen[other], i]')) },
    ];
    // Subarray sum: count maps each prefix sum to how often it has appeared; a subarray ending here sums to target
    // once for each earlier prefix equal to running_sum − target.
    const sb = (col: string) => `dataTable('hm_sub', frame, '${col}')`;
    const subElements: Json[] = [
        array('sums', 'nums', [-4.4, 2.4, 0], { from: inp('sums'), highlightExpr: `idx <= ${sb('i')}`,
            // The loop has no index variable (`for num in nums`): the marker names what it shows, the cell's index.
            markers: [marker('index', sb('i'), PINK, `${sb('i')} >= 0`)] }),
        dict('count', sb, [-3.4, 0.6, 0], { arrayLayout: 'vertical', cellSize: 1.1, labelSide: 'left', indexFontSize: 14 }),
        { ...label('num', `${sb('i')} < 0 ? 'num: —' : concat('num = ', ${sb('num')})`, [4.6, -3.6, 0], ['sums', sb('i')]), codeRef: ref(L2('for num in nums')) },
        { ...label('sum-target', `concat('target = ', ${inp('sumTarget')})`, [4.6, -3.6, 0]), codeRef: ref(L2('subarray_count += count.get')) },
        { ...label('running_sum', `concat('running_sum = ', ${sb('runningSum')})`, [4.6, -3.6, 0]), codeRef: ref(L2('running_sum += num')) },
        { ...label('need', `${sb('i')} < 0 ? 'running_sum - target: —' : concat('running_sum - target = ', ${sb('need')})`, [4.6, -3.6, 0]), codeRef: ref(L2('subarray_count += count.get')) },
        { ...label('got', sb('gotText'), [4.6, -3.6, 0],
            ['count', `${sb('line')} == ${L2('subarray_count += count.get')} ? ${sb('look')} : -1`], `${sb('line')} == ${L2('subarray_count += count.get')}`), codeRef: ref(L2('subarray_count += count.get')) },
        { ...label('subarray_count', `concat('subarray_count = ', ${sb('subarrayCount')})`, [4.6, -3.6, 0]), codeRef: ref(L2('return subarray_count')) },
    ];
    // Before the run, a prep step: what the dict remembers (number → index, asked by key). After it, a pitfall step:
    // the same code recording a number before looking up its partner.
    const prep = (() => {
        const RED = '#e06c75', twice = nums[1]! * 2;   // a target that is twice one number: it finds itself
        const lookup = (() => {
            const P = PREP_DICT_SOURCE, pr = prepColumn('dict-lookup'), text = (id: string, at: number[], hl?: string) => label(id, pr(`${id}Text`), at, undefined, hl);
            return prepStep('hash-map', {
                id: 'dict-lookup', title: 'what a dict remembers', description: 'seen maps each number to its index: the number is the key, and "in" asks about keys.',
                file: 'dict_lookup.py', source: P, trace: prepDictTrace(nums), structure: DIAGRAMS.lookup,
                sections: [
                    section(P, 'pd-fill', 'Store each number with its index', 'def dict_lookup(', 'seen[num] = i', { hint: 'An empty dict, then for each index and number: the number is the key, the index the value.' }),
                    section(P, 'pd-ask', 'Ask it by number', 'num = nums[1]', 'return index', { hint: 'Take a number, ask whether it is stored, read where; then ask with an index instead, to see it miss.' }),
                ],
                annotations: [
                    doc('dict_lookup', '`dict_lookup(nums)` solves nothing: it fills the dict the main code uses and reads it back, so `other in seen` and `seen[other]` are familiar.'),
                    doc('nums', 'The input numbers.'),
                    doc('seen', 'A dict from each number to its index: `seen[number] = index`.'),
                    doc('i', 'The index of the current number.'),
                    doc('num', 'A number of `nums`: the KEY it is stored under.'),
                    doc('stored', 'Whether `num` is a key of `seen`.'),
                    doc('index', 'The value stored under `num`: where it sits in `nums`.'),
                    doc('wrong_way', 'The same question asked with an index instead of a number.'),
                    docExpr(P, 'for i, num in enumerate(nums)', 'enumerate(nums)', 'Each index together with its number: `(0, nums[0])`, `(1, nums[1])`, …'),
                    docExpr(P, 'seen[num] = i', 'seen[num] = i', 'Key `num`, value `i`. Written the other way round (`seen[i] = num`) the dict could not answer "is this number here?".'),
                    docExpr(P, 'stored = num in seen', 'num in seen', '`in` on a dict tests its KEYS, in O(1) on average. It never looks at the values.'),
                    docExpr(P, 'index = seen[num]', 'seen[num]', 'The value under the key: an index. A key that is not there raises `KeyError`, which is why the main code asks `in` first.'),
                ],
                elements: [
                    array('nums', 'nums', [-4.4, 2.4, 0], { from: inp('nums'), highlightExpr: `idx == ${pr('i')}`, markers: [marker('i', pr('i'), PINK, `${pr('i')} >= 0`)] }),
                    dict('seen', pr, [-4.4, -0.8, 0], { connectTo: { object: 'nums', indexExpr: 'value', arrow: true, pinned: true, color: '#7f93aa', highlightExpr: `idx == ${pr('look')}` } }),
                    text('num', [4.6, -3.6, 0]), text('stored', [4.6, -3.6, 0]), text('index', [4.6, -3.6, 0]), text('wrong', [4.6, -3.6, 0], `${pr('miss')} == 1`),
                ],
            });
        })();
        const early = (() => {
            const P = PITFALL_TWO_SUM_SOURCE, pr = prepColumn('two-sum-too-early'), text = (id: string, at: number[], hl?: string) => label(id, pr(`${id}Text`), at, undefined, hl);
            const hit = `${pr('cond')} == 1`;
            return prepStep('hash-map', {
                kind: 'pitfall', id: 'two-sum-too-early', title: 'recording before the lookup', description: 'Two Sum with the number recorded before its partner is looked up: it can find itself.',
                file: 'two_sum_too_early.py', source: P, trace: pitfallTwoSumTrace(nums, twice), structure: DIAGRAMS.early,
                sections: [
                    section(P, 'pe-wrong', 'Record first, then look up', 'def two_sum_too_early(', 'return []', { hint: 'For each number: store it, work out its partner, then look the partner up.' }),
                ],
                annotations: [
                    doc('two_sum_too_early', 'The main code with one line moved up: the number is in `seen` before its partner is looked up, so it can pair with itself.'),
                    doc('nums', 'The input numbers.'), doc('target', 'The sum the pair must have. Here it is twice one of the numbers.'),
                    doc('seen', 'A dict from each number already recorded to its index.'),
                    doc('i', 'The index of the current number.'), doc('num', 'The current number.'), doc('other', 'The partner `num` needs: `target - num`.'),
                    docBlock(P, 'seen[num] = i  # wrong', 'if other in seen', 'The mistake: `num` is recorded, then looked for. When `other == num`, the lookup finds the number just stored.'),
                ],
                elements: [
                    // On a hit the current cell points at the entry it found; a number that found itself is red.
                    array('nums', 'nums', [-4.4, 2.4, 0], { from: inp('nums'), highlightExpr: `idx == ${pr('i')}`, colorExpr: `${pr('bad')} == 1 and idx == ${pr('i')} ? '${RED}' : ''`,
                        markers: [marker('i', pr('i'), PINK, `${pr('i')} >= 0`)],
                        connectTo: { object: 'seen', indexExpr: `idx == ${pr('i')} and ${hit} ? ${pr('look')} : -1`, arrow: true, pinned: true, color: GOLD } }),
                    dict('seen', pr, [-4.4, -0.8, 0], { markers: [marker('other', pr('look'), GOLD, hit)],
                        connectTo: { object: 'nums', indexExpr: 'value', arrow: true, pinned: true, color: '#7f93aa', highlightExpr: `idx == ${pr('look')} and ${hit}` } }),
                    text('num', [4.6, -3.6, 0]),
                    label('target', `concat('target = ', ${pr('target')})`, [4.6, -3.6, 0]),
                    text('other', [4.6, -3.6, 0]), text('cond', [4.6, -3.6, 0]),
                    text('result', [4.6, -3.6, 0], `${pr('bad')} == 1`),
                    label('verdict', pr('verdict'), [4.6, -3.6, 0], undefined, `${pr('bad')} == 1`),
                ],
            });
        })();
        return { before: [lookup], after: [early] };
    })();
    pattern({
        prep: prep.before, after: prep.after,
        id: 'hash-map', title: "Remember what you've seen (hash map)", file: 'hash_map.py', source: HASH_MAP_SOURCE, structure: DIAGRAMS.main,
        input: { nums, target, sums, sumTarget }, trace: twoSum,
        sections: [
            S('ts-init', 'Nothing seen yet', 'def two_sum(', 'seen = {}', {
                hint: 'seen will map each number already passed to its index; it starts empty.' }),
            S('ts-need', 'Walk once; name the partner', 'for i, num in enumerate', 'other = target - num', {
                hint: 'For each number, the only partner that works is target − num.' }),
            S('ts-look', 'Look up the partner first', 'if other in seen', 'return [seen[other], i]', {
                hint: 'If the partner was seen earlier, its index and this one are the answer.',
                prompt: 'Explain why two_sum looks up other before recording num, and what would go wrong with a number that is exactly half of target if it recorded first.' }),
            S('ts-record', 'Then remember this number', 'seen[num] = i', null, {
                hint: 'Record num with its index so the numbers still to come can find it.' }),
            S('ts-none', 'No pair', 'return []', null, { hint: 'The loop ended without a hit: no two numbers sum to target.' }),
            S('ss-init', 'Count the empty prefix once', 'def subarray_sum(', 'running_sum = subarray_count = 0', {
                hint: 'count starts as {0: 1}: the empty prefix, so a subarray starting at index 0 can be counted.',
                prompt: 'Explain why count starts with {0: 1} instead of empty, using a subarray that starts at index 0.' }),
            S('ss-step', 'Extend the running sum', 'for num in nums', 'running_sum += num', {
                hint: 'running_sum is the sum of every number up to and including this one.' }),
            S('ss-count', 'Count the subarrays ending here', 'subarray_count += count.get', null, {
                hint: 'Each earlier prefix equal to running_sum − target starts a subarray that ends here and sums to target.',
                prompt: 'Explain why the number of earlier prefixes equal to running_sum − target is the number of subarrays ending here that sum to target.' }),
            S('ss-record', 'Then record this prefix', 'count[running_sum] =', null, {
                hint: 'Add this prefix sum to count, after counting, so a subarray is never empty.' }),
            S('ss-return', 'The count', 'return subarray_count', null, { hint: 'subarray_count counted every subarray summing to target, once each.' }),
        ],
        annotations: [
            doc('two_sum', '`two_sum(nums, target)` returns the indices `[a, b]` of two numbers that add up to `target`, or `[]` when none do. One pass, O(n) time and space.'),
            doc('subarray_sum', '`subarray_sum(nums, target)` counts the contiguous subarrays of `nums` whose sum is `target`. One pass with a dict of prefix sums; works with negative numbers.'),
            doc('nums', 'The input numbers, read once from left to right.'),
            doc('target', 'The sum the two numbers must reach.'),
            doc('seen', 'Each number already passed, mapped to its index: `seen[value] = index`. Looking a value up costs O(1) on average.'),
            doc('i', 'The index of the current number.'),
            doc('num', 'The current number, `nums[i]`.'),
            doc('other', 'The other number of the pair, the one `num` needs: `target − num`. Only this value can complete the pair.'),
            doc('num', 'The next number of `nums`.', { source: HASH_MAP_SOURCE, start: 'def subarray_sum(', end: 'return subarray_count' }),
            doc('target', 'The sum a subarray must have to be counted.', { source: HASH_MAP_SOURCE, start: 'def subarray_sum(', end: 'return subarray_count' }),
            doc('count', 'How many times each prefix sum has appeared so far: `count[p]` is the number of earlier positions whose running sum was `p`. Starts as `{0: 1}` for the empty prefix.'),
            doc('running_sum', 'The running sum: every number up to and including the current one.'),
            doc('subarray_count', 'The number of subarrays summing to `target` found so far, the answer.'),
            docExpr(HASH_MAP_SOURCE, 'other = target - num', 'target - num', 'The partner `num` needs: the one value that, added to `num`, gives `target`.'),
            docExpr(HASH_MAP_SOURCE, 'if other in seen', 'other in seen', 'Was the partner among the numbers already passed? A dict answers in O(1) on average, instead of a scan.'),
            docExpr(HASH_MAP_SOURCE, 'return [seen[other], i]', '[seen[other], i]', 'The partner\'s index, from `seen`, then this number\'s: the earlier index comes first.'),
            docExpr(HASH_MAP_SOURCE, 'count = {0: 1}', '{0: 1}', 'The empty prefix, sum 0, seen once: it lets a subarray that starts at index 0 be counted.'),
            docBlock(HASH_MAP_SOURCE, 'subarray_count += count.get', 'subarray_count += count.get', '```\ncurrent_running_sum - previous_running_sum = target\nTherefore:\nprevious_running_sum = current_running_sum - target\n```\nHow many earlier prefixes equal `running_sum − target`. Each one starts a subarray ending here whose sum is `running_sum − (running_sum − target) = target`; 0 when there are none.'),
            docExpr(HASH_MAP_SOURCE, 'count[running_sum] =', 'count.get(running_sum, 0) + 1', 'One more occurrence of this prefix sum, counting from 0 if it is new.'),
            docBlock(HASH_MAP_SOURCE, 'if other in seen', 'seen[num] = i', 'Look up first, then record. Checking before recording means a number never pairs with itself, and every pair is found when its second number arrives.'),
            docBlock(HASH_MAP_SOURCE, 'running_sum += num', 'count[running_sum] =', 'Extend the running sum, count the subarrays ending here, then record the new prefix sum for the numbers still to come.'),
        ],
        more: {
            data: { hm_sub: sub },
            steps: [{
                id: 'subarray-sum', title: 'Count by prefix (subarray sum = target)', description: 'Subarrays summing to target: count earlier prefix sums in a dict.',
                descriptionExpr: `dataTable('hm_sub', frame, 'message')`,
                remove: [{ id: '*' }, { type: 'slider' }],
                sliders: [{ id: 'frame', label: 'Execution state', min: 0, max: sub.length - 1, step: 1, default: 0 }],
                codeRef: { file: 'hash-map', lineExpr: `dataTable('hm_sub', frame, 'line')` },
                proof: subarraySumProof(sums, sumTarget),
                add: subElements,
            }],
            locations: sub.map((f, snapshot) => ({ line: f.line, scene: 'hash-map', step: 'subarray-sum', snapshot, label: `Subarray sum · ${f.message}` })),
        },
        markdown: `# Remember what you've seen (hash map)

**Signal:** unsorted data and a question about pairs or earlier values: "two numbers that sum to…", "have I seen this before?", "how many times…", "first repeat".

**Prep (the first step): what a dict remembers.** Before the algorithm, a short run with nothing to solve fills \`seen\` and reads it back: the number is the key and its index the value, \`in\` asks about keys, and \`seen[num]\` gives back an index.

A **dict** (hash map) answers "have I seen this?" in O(1) on average, so one pass can do what nested loops do in O(n²). Walk the input once; at each element, **look up** what you need from the past, then **record** the current element for the elements still to come.

## 1. Two Sum (this step)

For each \`num\`, its partner is \`other = target − num\`. If \`other\` is already a key in \`seen\`, the answer is \`[seen[other], i]\`; otherwise remember \`seen[num] = i\`. Each entry in \`seen\` points back at the cell of \`nums\` it indexes; on a hit, \`nums[i]\` points at its partner's entry. O(n) time and O(n) space, against O(n²) for checking every pair. The sorted version needs no dict: see the two-pointers scene.

**Pitfall (the step after this one): recording before the lookup.** The same code with \`seen[num] = i\` moved above the lookup, on a target that is twice one number: it returns the same index twice, with no error.

## 2. Count by prefix (the last step)

Subarrays summing to \`k\`: a subarray ending here sums to \`k\` exactly when an earlier **prefix sum** equals \`prefix − k\`. So keep \`count\`, how often each prefix sum has appeared, starting with \`{0: 1}\` for the empty prefix, and add \`count.get(prefix − k, 0)\` at each step. This works with negative numbers, where a sliding window cannot.

${MD_TAIL}

**Practice:** Two Sum, Contains Duplicate, Subarray Sum Equals K, Longest Consecutive Sequence, Group Anagrams.`,
        prompt: 'Explain why a dict turns the pair search into one pass: look up first, then record. Ask the learner to predict, before each lookup, whether other is already in seen, and for subarray sums, how many subarrays end at the current index. On the prep step (the first), stay on how the dict is used: which is the key and which the value, what `in` tests, what seen[num] gives back; ask what an index looked up as a key finds. On the pitfall step (after the run): ask what is in seen at the moment of the lookup, and why a number can find itself when it is recorded first.',
        elements: twoSumElements,
    });
    const scene = scenes.at(-1)!, first = (scene.steps as Json[]).find(step => step.id === 'run')!;
    Object.assign(first, { title: 'Find the partner (Two Sum)', description: 'Two Sum: look up target − num among the numbers seen so far, then remember num.', proof: twoSumProof(IN.hashMap.nums, IN.hashMap.target) });
})();
// ── Two pointers ──
/**
 * The Code panel's Structure diagram for two_pointers.py: the sorted nums with left and right under it, at the round
 * where the sum is too small, so left moves on. Both ends already ruled out are shaded with why: what is gone for good
 * is what makes the squeeze one pass.
 */
const TWO_POINTERS_DIAGRAM = (() => {
    const { nums, target } = IN.twoPointers;
    // The run, round by round, to the first round where the sum is too small after right has moved once.
    let l = 0, r = nums.length - 1, movedRight = false;
    for (; l < r; ) {
        const t = nums[l]! + nums[r]!;
        if (t === target) break;
        if (t < target && movedRight && l > 0) break;
        if (t < target) l++;else { r--;movedRight = true; }
    }
    const total = nums[l]! + nums[r]!, n = nums.length;
    return {
        title: `two_sum_sorted(nums, ${target}): squeeze from both ends`,
        gap: 'lg',
        // Visual Cue: the inputs show from the start; the pointers and the sum appear as the code builds them.
        given: ['nums', 'target'],
        items: [
            { kind: 'array', id: 'nums', label: 'nums (sorted)', items: nums },
            { kind: 'group', id: 'round', layout: 'row', gap: 'lg', items: [
                { kind: 'value', id: 'target', label: 'target', value: target },
                { kind: 'value', id: 'total', label: 'total', tex: String.raw`\text{nums}[${l}] + \text{nums}[${r}] = ${nums[l]} + ${nums[r]} = ${total}`, tone: 'accent' },
                { kind: 'value', id: 'move', label: total < target ? 'too small' : 'too big', value: total < target ? 'left += 1' : 'right -= 1', tone: 'warn' },
            ] },
        ],
        pointers: [
            { id: 'left', to: `nums.${l}`, label: 'left', side: 'bottom', tone: 'accent' },
            { id: 'right', to: `nums.${r}`, label: 'right', side: 'bottom', tone: 'accent' },
        ],
        ranges: [
            ...(l > 0 ? [{ id: 'small', from: 'nums.0', to: `nums.${l - 1}`, label: 'too small with anything left', side: 'top', style: 'shade', tone: 'muted' }] : []),
            ...(r < n - 1 ? [{ id: 'big', from: `nums.${r + 1}`, to: `nums.${n - 1}`, label: 'too big with anything left', side: 'top', style: 'shade', tone: 'muted' }] : []),
        ],
        highlights: [{ targets: [`nums.${l}`, `nums.${r}`], tone: 'accent' }],
        // (A caption holds at most 160 characters.)
        caption: `${total} < ${target}: even the largest value left can't lift ${nums[l]} to ${target}, so left moves on. Each round rules out one value for good: O(n).`,
    };
})();
pattern({
    prep: PREP['two-pointers'],
    id: 'two-pointers', title: 'Squeeze from both ends (two pointers)', file: 'two_pointers.py', source: TWO_POINTERS_SOURCE, structure: TWO_POINTERS_DIAGRAM,
    runTitle: 'A pair with the target sum in a sorted array (two_sum_sorted)',
    input: { nums: IN.twoPointers.nums, target: IN.twoPointers.target }, trace: twoPointersTrace(IN.twoPointers.nums, IN.twoPointers.target),
    sections: [
        section(TWO_POINTERS_SOURCE, 'tp-ends', 'Start at both ends', 'def two_sum_sorted(', 'left, right = 0', {
            hint: 'left on the smallest value, right on the largest.' }),
        section(TWO_POINTERS_SOURCE, 'tp-sum', 'While they have not met, add the pair', 'while left < right', 'total = nums[left]', {
            hint: 'Each round looks at one pair: the values under the two pointers.' }),
        section(TWO_POINTERS_SOURCE, 'tp-hit', 'Found the target', 'if total == target', 'return [left, right]', {
            hint: 'The pair adds up: return both indices.' }),
        section(TWO_POINTERS_SOURCE, 'tp-move', 'Too small: move left; too big: move right', 'if total < target', 'right -= 1', {
            hint: 'Only one move can help: a bigger left value raises the sum, a smaller right value lowers it.',
            prompt: 'Explain why, when total is below target, no pair using nums[left] can work, so left can move on; and the mirror argument for right.' }),
        section(TWO_POINTERS_SOURCE, 'tp-none', 'The pointers met: no pair', 'return []', null, {
            hint: 'Every pair that could work was ruled out.' }),
    ],
    annotations: [
        doc('two_sum_sorted', '`two_sum_sorted(nums, target)` returns the indices `[left, right]` of two numbers in a **sorted** list that add up to `target`, or `[]`. O(n) time and O(1) space: no dict needed.'),
        doc('nums', 'The input numbers, sorted from smallest to largest. The sort is what lets one comparison rule out a whole row of pairs.'),
        doc('target', 'The sum the pair must reach.'),
        doc('left', 'The index of the smaller number of the pair. It only moves right, to raise the sum.'),
        doc('right', 'The index of the larger number of the pair. It only moves left, to lower the sum.'),
        doc('total', 'The sum of the current pair, `nums[left] + nums[right]`.'),
        docExpr(TWO_POINTERS_SOURCE, 'left, right = 0', 'len(nums) - 1', 'The last index: `right` starts on the largest value.'),
        docExpr(TWO_POINTERS_SOURCE, 'while left < right', 'left < right', 'The pointers have not met, so pairs remain. Once they meet, every pair has been ruled out.'),
        docExpr(TWO_POINTERS_SOURCE, 'total = nums[left]', 'nums[left] + nums[right]', 'The smallest remaining value plus the largest remaining value.'),
        docExpr(TWO_POINTERS_SOURCE, 'if total == target', 'total == target', 'Does this pair reach the target exactly?'),
        docExpr(TWO_POINTERS_SOURCE, 'if total < target', 'total < target', 'Too small. `nums[left]` with any value left of `right` is smaller still, so `nums[left]` can be in no pair: move `left` on.'),
        docBlock(TWO_POINTERS_SOURCE, 'if total < target', 'right -= 1', 'Each round drops one value for good: the smaller one when the sum is too small, the larger one when it is too big. So the loop runs at most n − 1 times.'),
    ],
    markdown: `# Squeeze from both ends (two pointers)

**Signal:** a **sorted** array and a question about a pair (or triple) of elements.

**Prep (the first two steps):** before the algorithm, two short runs with nothing to solve.

1. **Two indices closing in** walks \`left\` and \`right\` inward from both ends: \`right\` starts at \`len(nums) − 1\`, \`right − left + 1\` cells are in play, each pass drops exactly one, and \`while left < right\` stops when they meet, because one cell is not a pair.
2. **Which index to move** makes the one decision the algorithm repeats: on a sorted array, moving \`left\` can only raise the sum and moving \`right\` can only lower it. It tries a goal above the sum of the two ends, then one below.

This is **Two Sum** again, solved the other way. The hash-map scene ("Remember what you've seen") finds the pair in one pass with a dict: O(n) time, O(n) extra space. When the array is sorted, the order itself does the dict's job: two pointers find the pair in O(n) time with **O(1)** space. On unsorted input, sorting first costs O(n log n) and shuffles the indices you have to return, so the dict is the better choice there.

Put \`left\` at the smallest value and \`right\` at the largest. Compare their sum with the target:

- **Too small:** \`nums[right]\` is the largest value still available, so \`nums[left]\` cannot reach the target with anything. Discard it: \`left += 1\`.
- **Too big:** \`nums[left]\` is the smallest value still available, so \`nums[right]\` overshoots with everything. Discard it: \`right -= 1\`.

Each step rules out one element for good, so the scan is O(n) with O(1) space, compared with O(n²) for checking every pair. Target here: **${IN.twoPointers.target}**.

${MD_TAIL}

**Practice:** Two Sum II, 3Sum, Container With Most Water.`,
    prompt: 'This is Two Sum on a sorted array, the alternative to the hash-map solution: compare the two (time, space, and when each fits). Explain why moving a pointer never skips a valid pair: the discarded element cannot be part of any solution. Ask the learner to predict which pointer moves before each step. On the two prep steps (the first two): in the first no values matter, only the indices: ask where right starts and why, how many cells are in play, and why the loop is left < right and not <=. In the second (which index to move): ask what each move does to the sum and why, before the code works it out, and which move helps for each goal; stress that it depends on the array being sorted.',
    elements: [
        array('nums', 'nums', [-4.5, 1.2, 0], {
            from: inp('nums'), highlightExpr: `idx == ${tr('left')} or idx == ${tr('right')}`,
            markers: [marker('left', tr('left')), marker('right', tr('right'), PINK)],
        }),
        label('left', `concat('left = ', ${tr('left')})`, [-4, -2.6, 0], ['nums', tr('left')]),
        label('right', `concat('right = ', ${tr('right')})`, [-4, -2.6, 0], ['nums', tr('right')]),
        // total is linked to target; both, and the comparison, light up on a match.
        ...((hit: string) => [
            { ...label('total', `concat('total = ', ${tr('hasTotal')} == 1 ? ${tr('total')} : '—')`, [-4, -2.6, 0], undefined, hit), connectTo: { object: 'target', pinned: true } },
            label('target', `concat('target = ', ${inp('target')})`, [4, -2.6, 0], undefined, hit),
            { ...label('compare', `${tr('hasTotal')} == 1 ? concat(${tr('total')}, ${tr('total')} < ${inp('target')} ? ' < ' : (${tr('total')} > ${inp('target')} ? ' > ' : ' = '), ${inp('target')}, ${tr('total')} < ${inp('target')} ? ': move left pointer' : (${tr('total')} > ${inp('target')} ? ': move right pointer' : ': found')) : 'compare: —'`, [4, -2.6, 0], undefined, hit) },
        ])(`${tr('hasTotal')} == 1 and ${tr('total')} == ${inp('target')}`),
    ],
});

// ── Sliding window ──
/**
 * The Code panel's Structure diagram for sliding_window.py: the first slide that beats best. The new window boxed
 * over nums, the number entering and the one leaving marked under it, and the O(1) update that gives the window's sum
 * from the last one, then best.
 */
const SLIDING_WINDOW_DIAGRAM = (() => {
    const { nums, k } = IN.slidingWindow;
    let window = nums.slice(0, k).reduce((a, b) => a + b, 0), best = window, right = k;
    // The first slide that beats best (the last slide when none does).
    for (; right < nums.length; right++) {
        const next = window + nums[right]! - nums[right - k]!;
        if (next > best || right === nums.length - 1) break;
        window = next;best = Math.max(best, next);
    }
    const out = right - k, now = window + nums[right]! - nums[out]!;
    return {
        title: `max_window_sum(nums, ${k}): one in, one out`,
        gap: 'lg',
        // Visual Cue: the inputs show from the start; the window and its sums appear as the code builds them.
        given: ['nums', 'k'],
        items: [
            { kind: 'array', id: 'nums', label: 'nums', items: nums },
            { kind: 'group', id: 'slide', layout: 'row', gap: 'lg', items: [
                { kind: 'value', id: 'k', label: 'k', value: k },
                { kind: 'value', id: 'window', label: 'window', tex: String.raw`${window} + \text{nums}[${right}] - \text{nums}[${out}] = ${window} + ${nums[right]} - ${nums[out]} = ${now}`, tone: 'accent' },
                { kind: 'value', id: 'best', label: 'best', tex: String.raw`\max(${best}, ${now}) = ${Math.max(best, now)}`, tone: 'good' },
            ] },
        ],
        pointers: [
            { id: 'right', to: `nums.${right}`, label: 'right: enters', side: 'bottom', tone: 'good' },
            { id: 'out', to: `nums.${out}`, label: 'right − k: leaves', side: 'bottom', tone: 'bad' },
        ],
        ranges: [{ id: 'win', from: `nums.${out + 1}`, to: `nums.${right}`, label: `window: nums[${out + 1}..${right}], k = ${k}`, side: 'top', style: 'box', tone: 'accent' }],
        highlights: [{ targets: `nums.${right}`, tone: 'good' }, { targets: `nums.${out}`, tone: 'bad' }],
        // (A caption holds at most 160 characters.)
        caption: `Slide right: ${nums[right]} enters, ${nums[out]} leaves. O(1) per step, not k additions: O(n) in all.`,
    };
})();
pattern({
    id: 'sliding-window', title: 'Slide a window (sliding window)', file: 'sliding_window.py', source: SLIDING_WINDOW_SOURCE, structure: SLIDING_WINDOW_DIAGRAM,
    runTitle: 'Largest sum of k in a row (max_window_sum)',
    input: { nums: IN.slidingWindow.nums, k: IN.slidingWindow.k }, trace: slidingWindowTrace(IN.slidingWindow.nums, IN.slidingWindow.k),
    sections: [
        section(SLIDING_WINDOW_SOURCE, 'sw-first', 'Sum the first window', 'def max_window_sum(', 'best = window', {
            hint: 'Add up the first k numbers once; that window is the best so far.' }),
        section(SLIDING_WINDOW_SOURCE, 'sw-slide', 'Slide: add the new number, drop the old one', 'for right in range', 'window += nums[right]', {
            hint: 'Moving one step right brings in nums[right] and lets go of nums[right − k]: two operations, not k.',
            prompt: 'Explain why updating the window with one addition and one subtraction gives the same sum as adding up all k numbers again, and what that does to the cost.' }),
        section(SLIDING_WINDOW_SOURCE, 'sw-best', 'Keep the best window', 'best = max(best, window)', 'return best', {
            hint: 'After each slide, keep the larger of the best so far and this window.' }),
    ],
    annotations: [
        doc('max_window_sum', '`max_window_sum(nums, k)` returns the largest sum of k consecutive numbers. O(n): each number enters and leaves the window once.'),
        doc('nums', 'The input numbers.'),
        doc('k', 'The window size: how many consecutive numbers are summed.'),
        doc('window', 'The sum of the k numbers in the current window.'),
        doc('best', 'The largest window sum seen so far.'),
        doc('right', 'The index of the number entering the window; the window is `nums[right − k + 1 .. right]`.'),
        docExpr(SLIDING_WINDOW_SOURCE, 'window = sum(', 'sum(nums[:k])', 'The first window, summed once in full.'),
        docExpr(SLIDING_WINDOW_SOURCE, 'window += nums[right]', 'nums[right] - nums[right - k]', 'In comes `nums[right]`, out goes `nums[right − k]`, the number that just left the window.'),
    ],
    prep: (() => {
        const { nums, k } = IN.slidingWindow, RED = '#e06c75';
        const vars = (pr: (col: string) => string) => (id: string, at: number[], highlightExpr?: string) => label(id, pr(`${id}Text`), at, undefined, highlightExpr);
        // The window is lit while left..right is a whole window: on the for line right has moved and left has not yet.
        const lit = (pr: (col: string) => string) => `${pr('right')} - ${pr('left')} + 1 == ${inp('k')} and idx >= ${pr('left')} and idx <= ${pr('right')}`;
        const common = (pr: (col: string) => string) => [
            label('n', `concat('n = ', arrayCount(${inp('nums')}))`, [-4, -2.6, 0]),
            label('k', `concat('k = ', ${inp('k')})`, [-4, -2.6, 0]),
        ];
        const edges = (() => {
            const S = PREP_WINDOW_SOURCE, pr = prepColumn('window-edges'), text = vars(pr);
            return prepStep('sliding-window', {
                id: 'window-edges', title: 'the edges of a window of k', description: 'Which indices a window of k covers, which one enters and which one leaves.',
                file: 'window_edges.py', source: S, trace: prepWindowTrace(nums, k), structure: STEP_DIAGRAMS.windowEdges,
                sections: [
                    section(S, 'pw-first', 'The first window and how many fit', 'def window_edges(', 'windows = n - k + 1', {
                        hint: 'The length, the first k items as a slice, and how many windows of size k an array of n holds.' }),
                    section(S, 'pw-edges', 'The window\'s edges as right moves', 'for right in range(k, n)', 'return windows', {
                        hint: 'For each index that enters, from k to the last: where the window starts, and the index that just left.' }),
                ],
                annotations: [
                    doc('window_edges', '`window_edges(nums, k)` solves nothing: it walks the indices a fixed window of `k` uses, so the main code\'s `range(k, len(nums))` and `nums[right - k]` are familiar.'),
                    doc('nums', 'The input numbers, at indices `0` to `n - 1`.'),
                    doc('k', 'The window size.'),
                    doc('n', 'How many numbers there are. The last index is `n - 1`.'),
                    doc('first', 'The first window: indices `0` to `k - 1`.'),
                    doc('windows', 'How many windows of size `k` fit: one for each start `0` to `n - k`.'),
                    doc('right', 'The index that enters: the window\'s last index.'),
                    doc('left', 'The window\'s first index. The window is `left .. right`, both included.'),
                    doc('leaves', 'The index that just left the window: one before `left`.'),
                    docExpr(S, 'first = nums[:k]', 'nums[:k]', 'A slice `a[i:j]` runs from `i` to `j - 1`: its length is `j - i`. So `nums[:k]` is exactly `k` items and index `k` is not in it.'),
                    docExpr(S, 'windows = n - k + 1', 'n - k + 1', 'The starts run from `0` to `n - k`, both included: `(n - k) - 0 + 1` of them. Forgetting the `+ 1` loses the last window.'),
                    docExpr(S, 'for right in range(k, n)', 'range(k, n)', '`k`, `k + 1`, …, `n - 1`: `n - k` values. The first window is already taken care of, so the loop starts at the first index outside it.'),
                    docExpr(S, 'left = right - k + 1', 'right - k + 1', 'An inclusive range `left .. right` holds `right - left + 1` items. Setting that to `k` gives `left = right - k + 1`.'),
                    docExpr(S, 'leaves = right - k', 'right - k', 'One less than `left`: the first index outside the window on the left. This is the index the main code subtracts.'),
                ],
                elements: [
                    array('nums', 'nums', [-4.5, 1.2, 0], {
                        from: inp('nums'), highlightExpr: lit(pr),
                        markers: [marker('left', pr('left'), GOLD, `${pr('left')} >= 0`), marker('right', pr('right'), GOLD, `${pr('right')} >= 0`),
                            marker('right − k', pr('leaves'), PINK, `${pr('leaves')} >= 0`)],
                    }),
                    ...common(pr),
                    text('windows', [-4, -2.6, 0]),
                    { ...text('right', [-4, -2.6, 0]), connectTo: { object: 'nums', indexExpr: pr('right') } },
                    { ...text('left', [-4, -2.6, 0]), connectTo: { object: 'nums', indexExpr: pr('left') } },
                    { ...text('leaves', [-4, -2.6, 0]), connectTo: { object: 'nums', indexExpr: pr('leaves') } },
                    text('length', [-4, -2.6, 0]),
                ],
            });
        })();
        const wrong = (() => {
            const S = PREP_OFF_BY_ONE_SOURCE, pr = prepColumn('off-by-one'), text = vars(pr);
            return prepStep('sliding-window', {
                id: 'off-by-one', title: 'one index off, then fixed', description: 'The main code\'s loop with right − k + 1 in place of right − k: what an off-by-one does. Then the same loop fixed.',
                file: 'off_by_one.py', source: S, trace: prepOffByOneTrace(nums, k), structure: STEP_DIAGRAMS.offByOne,
                sections: [
                    section(S, 'po-wrong', 'A running sum that drops the wrong item', 'def off_by_one(', 'return window', {
                        hint: 'Sum the first k items, then for each index that enters add it and subtract the window\'s own first item: one index too far right.' }),
                    section(S, 'po-fixed', 'The same sum, dropping the item that left', 'def off_by_one_fixed(', 'return window', {
                        hint: 'The same loop, subtracting the item k places back: the one that just left the window.' }),
                ],
                annotations: [
                    doc('off_by_one', 'The main code\'s loop with one index wrong, to show what an off-by-one does: no crash, wrong values.'),
                    doc('nums', 'The input numbers, at indices `0` to `n - 1`.'),
                    doc('k', 'The window size.'),
                    doc('window', 'The running sum this loop keeps. It should equal the sum of the cells in the window.'),
                    doc('right', 'The index that enters: the window\'s last index.'),
                    docExpr(S, 'window += nums[right] - nums[right - k + 1]', 'nums[right - k + 1]', 'The off-by-one: `right - k + 1` is the window\'s first index, still inside. The item that left is `nums[right - k]`.'),
                    doc('off_by_one_fixed', 'The loop above with the index put right: it subtracts the item that left, so the sum stays true.'),
                    docExpr(S, 'window += nums[right] - nums[right - k]  # fixed', 'nums[right - k]', 'The item that left: `right - k` is one before the window\'s first index, `right - k + 1`.'),
                ],
                elements: [
                    // The cell the mistake subtracts is red; the one that should leave keeps its pink marker.
                    array('nums', 'nums', [-4.5, 1.2, 0], {
                        from: inp('nums'), highlightExpr: lit(pr), colorExpr: `idx == ${pr('wrong')} ? '${RED}' : ''`,
                        markers: [marker('left', pr('left'), GOLD), marker('right', pr('right'), GOLD),
                            marker('right − k', pr('leaves'), PINK, `${pr('leaves')} >= 0`), marker('right − k + 1', pr('wrong'), RED, `${pr('wrong')} >= 0`)],
                    }),
                    ...common(pr),
                    { ...text('right', [-4, -2.6, 0]), connectTo: { object: 'nums', indexExpr: pr('right') } },
                    { ...text('left', [-4, -2.6, 0]), connectTo: { object: 'nums', indexExpr: pr('left') } },
                    // What the running sum says against what the cells add up to.
                    text('window', [4, -2.6, 0], `${pr('bad')} == 1`),
                    text('truth', [4, -2.6, 0]),
                    label('verdict', pr('verdict'), [4, -2.6, 0], undefined, `${pr('bad')} == 1`),
                ],
            });
        })();
        return [edges, wrong];
    })(),
    markdown: `# Slide a window (sliding window)

**Signal:** the best (largest, smallest, longest) **contiguous** subarray or substring.

**Prep (the first two steps):** before the algorithm, two short runs with nothing to solve.

1. **The edges of a window of k** walks the indices a window uses on this same array: \`nums[:k]\` is indices 0 to k − 1; there are n − k + 1 windows; \`range(k, n)\` yields the index that **enters**; the window is \`right − k + 1 .. right\`; and \`right − k\` is the index that just **left**.
2. **One index off, then fixed** runs the main code's loop with \`right − k + 1\` in place of \`right − k\` and shows what an off-by-one does: no error, wrong sums. It then runs the fixed loop, \`off_by_one_fixed\`, on the same array: the running sum matches the window on every slide.

Neighbouring windows share all but two elements. Instead of re-summing each window of size k = ${IN.slidingWindow.k}, slide it one step: add the element that enters on the right, subtract the one that leaves on the left. That turns O(n·k) into O(n).

This scene uses a fixed-size window. Variable-size windows (longest substring without repeats, minimum window substring) grow \`right\` every step and shrink \`left\` while a constraint is broken. The invariant is the same: the window state is updated incrementally, never recomputed.

${MD_TAIL}

**Practice:** Maximum Average Subarray I, Longest Substring Without Repeating Characters, Minimum Window Substring.`,
    prompt: 'Explain the incremental update and why it is O(1). Contrast fixed and variable windows. Ask the learner to predict the next window sum before the player shows it. On the two prep steps (the first two), stay on indices and ranges. On the first: which indices nums[:k] covers, why there are n - k + 1 windows, why the window is right - k + 1 .. right and right - k is the index that left; ask the learner to predict left and the leaving index before each frame. On the second (one index off, then fixed): ask which index the loop should subtract and which it does, and to predict the wrong sum before each update; in its second half (off_by_one_fixed) ask what changed and why right - k is outside the window.',
    elements: [
        array('nums', 'nums', [-4.5, 1.2, 0], {
            from: inp('nums'), highlightExpr: `idx >= ${tr('left')} and idx <= ${tr('right')}`,
            markers: [marker('left', tr('left')), marker('right', tr('right')), marker('right − k', tr('dropped'), PINK)],
        }),
        label('right', `concat('right = ', ${tr('right')})`, [-4, -2.6, 0], ['nums', tr('right')]),
        // The update on line 5, term by term: what enters (nums[right]) and what leaves (nums[right - k]); before the
        // loop there is no slide yet.
        ...((sliding: string) => [
            label('right-k', `${sliding} ? concat('right - k = ', ${tr('right')} - ${inp('k')}) : 'right - k: —'`, [-4, -2.6, 0], ['nums', `${tr('right')} - ${inp('k')}`]),
            label('enters', `concat('nums[right] = ', arrayAt(${inp('nums')}, ${tr('right')}))`, [-4, -2.6, 0], ['nums', tr('right')]),
            label('leaves', `${sliding} ? concat('nums[right - k] = ', arrayAt(${inp('nums')}, ${tr('right')} - ${inp('k')})) : 'nums[right - k]: —'`, [-4, -2.6, 0], ['nums', `${tr('right')} - ${inp('k')}`]),
        ])(`${tr('right')} >= ${inp('k')}`),
        // window is linked to best; on line 6 a comparison row shows max(best, window), and all three glow on a new best.
        ...((hit: string, comparing: string) => [
            { ...label('window', `concat('window = ', ${tr('window')})`, [-4, -2.6, 0], undefined, hit), connectTo: { object: 'best', pinned: true } },
            label('best', `concat('best = ', ${tr('best')})`, [4, -2.6, 0], undefined, hit),
            { ...label('best-compare', `${comparing} ? (${tr('improved')} == 1 ? concat(${tr('window')}, ' > ', ${tr('prevBest')}, ': best updated') : concat(${tr('window')}, ' ≤ ', ${tr('prevBest')}, ': best stays')) : 'compare: —'`, [4, -2.6, 0], undefined, hit) },
        ])(`${tr('improved')} == 1`, `${tr('prevBest')} >= 0`),
        label('k', `concat('k = ', ${inp('k')})`, [-4, -2.6, 0]),
    ],
});


// ── Kadane ──
// Kadane: before the run, its one decision (extend the run or start over); after it, the pitfall of starting from 0.
const KADANE_STEPS = (() => {
    const { nums } = IN.kadane, negatives = [-3, -1, -4, -2];
    const decide = (() => {
        const S = PREP_EXTEND_SOURCE, pr = prepColumn('extend-or-restart'), text = prepText(pr);
        return prepStep('kadane', {
            id: 'extend-or-restart', title: 'extend or start over', description: 'The one decision Kadane repeats, made in three separate calls: keep the run going through the next number, or drop it and start there.',
            file: 'extend_or_restart.py', source: S, trace: prepExtendTrace(nums, [1, 4, 5]), structure: STEP_DIAGRAMS.extendOrRestart,
            sections: [
                section(S, 'pk-two', 'The two options', 'def extend_or_restart(', 'restart = x', { hint: 'The next number, then the sum if the run goes on through it, and the sum if it starts over there.' }),
                section(S, 'pk-pick', 'Take the larger', 'if extend > restart', 'return max(extend, restart)', { hint: 'Compare the two, name the choice, and return the larger.' }),
            ],
            annotations: [
                doc('extend_or_restart', '`extend_or_restart(nums, i, run)` makes ONE decision: with `run` the best sum of a run ending just before `i`, is it better to carry it through `nums[i]` or to start a new run there. The main code makes this decision at every index.'),
                doc('nums', 'The input numbers.'), doc('i', 'The index of the next number.'),
                doc('run', 'The best sum of a run that ends just before index `i`.'),
                doc('x', 'The next number, `nums[i]`.'),
                doc('extend', 'The sum if the run goes on through `x`.'),
                doc('restart', 'The sum if the run is dropped and a new one starts at `x`.'),
                doc('choice', 'Which of the two is larger.'),
                docExpr(S, 'if extend > restart', 'extend > restart', '`run + x > x` is the same as `run > 0`: the choice depends only on the sign of the run so far, never on `x`.'),
                docExpr(S, 'return max(extend, restart)', 'max(extend, restart)', 'The best sum of a run ending at `i`. In the main code this is `max(nums[i], cur + nums[i])`.'),
            ],
            elements: [
                // Gold: the run that ends just before i. The next number is under the marker.
                array('nums', 'nums', [-5.5, 1.8, 0], { from: inp('nums'), highlightExpr: `idx == ${pr('i')}`,
                    colorExpr: `idx >= ${pr('from')} and idx < ${pr('i')} ? '${GOLD}' : ''`, markers: [marker('i', pr('i'), PINK, `${pr('i')} >= 0`)] }),
                text('call', [-4, -3.6, 0]),
                text('run', [-4, -3.6, 0]),
                { ...text('x', [-4, -3.6, 0]), connectTo: { object: 'nums', indexExpr: pr('i') } },
                text('extend', [3.2, -3.6, 0], `${pr('pick')} == 1`),
                text('restart', [3.2, -3.6, 0], `${pr('pick')} == 2`),
                text('choice', [3.2, -3.6, 0]),
            ],
        });
    })();
    const zero = (() => {
        const S = PITFALL_KADANE_SOURCE, pr = prepColumn('best-from-zero'), text = prepText(pr);
        return prepStep('kadane', {
            kind: 'pitfall', id: 'best-from-zero', title: 'starting best at 0', description: 'The same code starting cur and best at 0: on only negative numbers it returns 0, a sum no subarray has.',
            file: 'best_from_zero.py', source: S, trace: pitfallKadaneTrace(negatives), structure: STEP_DIAGRAMS.bestFromZero,
            sections: [
                section(S, 'pz-all', 'Kadane, started from 0', 'def max_subarray_from_zero(', 'return best', { hint: 'cur and best start at 0, then every index: the better of starting over or extending, and the best seen.' }),
            ],
            annotations: [
                doc('max_subarray_from_zero', 'The main code with one change: `cur` and `best` start at 0 and the loop starts at index 0. Wrong when every number is negative.'),
                doc('nums', 'Numbers that are all negative.'),
                doc('cur', 'The best sum of a run ending at the current index.'),
                doc('best', 'The largest value seen. Here it never drops below its starting 0.'),
                docExpr(S, 'cur = best = 0', '0', 'The mistake: 0 is the sum of an EMPTY subarray, which the problem does not allow. `nums[0]` is a sum that really exists.'),
            ],
            elements: [
                array('nums', 'nums', [-3.5, 1.8, 0], { from: pr('nums'), highlightExpr: `idx == ${pr('i')}`, markers: [marker('i', pr('i'), GOLD, `${pr('i')} >= 0`)] }),
                text('cur', [-4, -3.6, 0]),
                text('best', [-4, -3.6, 0], `${pr('bad')} == 1`),
                text('truth', [3.2, -3.6, 0]),
                label('verdict', pr('verdict'), [3.2, -3.6, 0], undefined, `${pr('bad')} == 1`),
            ],
        });
    })();
    return { before: [decide], after: [zero] };
})();
/**
 * The Code panel's Structure diagram for kadane.py: the decision Kadane repeats, at the round where it starts over.
 * The run so far is shaded (its sum drags the next number down), i points at the number the new run starts from,
 * and cur and best are worked out beside; the best run found in the end is boxed.
 */
const KADANE_DIAGRAM = (() => {
    const { nums } = IN.kadane;
    // The run, to the first round that starts over after a run of more than one number.
    let cur = nums[0]!, best = nums[0]!, start = 0, i = 1;
    for (; i < nums.length; i++) {
        if (nums[i]! > cur + nums[i]! && i - start > 1) break;
        if (nums[i]! > cur + nums[i]!) start = i;
        cur = Math.max(nums[i]!, cur + nums[i]!);best = Math.max(best, cur);
    }
    const x = nums[i]!, now = Math.max(x, cur + x);
    const f = end(kadaneTrace(nums)) as {best: number; bs: number; be: number};
    /** nums[a..b) as a sum written out, negatives in parentheses: 4 + (-1) + 2. */
    const sumText = (a: number, b: number) => nums.slice(a, b).map((v, j) => (j && v < 0 ? `(${v})` : String(v))).join(' + ');
    return {
        title: 'max_subarray(nums): extend the run, or start over',
        gap: 'lg',
        // Visual Cue: the input shows from the start; cur, best and the runs appear as the code builds them.
        given: ['nums'],
        items: [
            // Named to its left: the space above is the runs' labels.
            { kind: 'array', id: 'nums', label: 'nums', labelAt: 'left', items: nums },
            { kind: 'group', id: 'round', layout: 'grid', columns: 2, gap: 'md', items: [
                { kind: 'value', id: 'cur', label: 'cur', tex: String.raw`\max(${x},\ ${cur} + ${x}) = ${now}`, tone: 'accent' },
                { kind: 'value', id: 'best', label: 'best', tex: String.raw`\max(${best},\ ${now}) = ${Math.max(best, now)}`, tone: 'good' },
                { kind: 'value', id: 'answer', label: `return best: nums[${f.bs}..${f.be}]`, value: `${sumText(f.bs, f.be + 1)} = ${f.best}`, tone: 'good' },
            ] },
        ],
        pointers: [{ id: 'i', to: `nums.${i}`, label: 'i: start over here', side: 'bottom', tone: 'accent' }],
        ranges: [
            // Bracketed, so where the run begins and ends shows; its sum worked out in its label.
            { id: 'run', from: `nums.${start}`, to: `nums.${i - 1}`, label: `run so far: nums[${start}..${i - 1}] = ${sumText(start, i)} = ${cur}`, side: 'top', style: 'bracket', tone: 'bad' },
            // Boxed without words: its sum is written out under return best (two labels above would collide).
            { id: 'best_run', from: `nums.${f.bs}`, to: `nums.${f.be}`, style: 'box', tone: 'good' },
        ],
        highlights: [{ targets: `nums.${i}`, tone: 'accent' }],
        // (A caption holds at most 160 characters.)
        caption: `${cur} + ${x} = ${cur + x} is less than ${x} alone: a run summing below 0 only drags the next number down, so start over at ${x}.`,
    };
})();
pattern({
    prep: KADANE_STEPS.before, after: KADANE_STEPS.after,
    id: 'kadane', title: 'Keep the best running sum (Kadane)', file: 'kadane.py', source: KADANE_SOURCE, structure: KADANE_DIAGRAM,
    runTitle: 'Largest sum of a subarray (max_subarray)',
    input: { nums: IN.kadane.nums }, trace: kadaneTrace(IN.kadane.nums),
    sections: [
        section(KADANE_SOURCE, 'kd-start', 'Start from the first number', 'def max_subarray(', 'cur = best = nums[0]', {
            hint: 'The best subarray ending at index 0 is nums[0] itself, and so is the best so far.' }),
        section(KADANE_SOURCE, 'kd-extend', 'Extend the run, or start over here', 'for i in range(1', 'cur = max(nums[i]', {
            hint: 'A run with a negative sum only drags the next number down: then it is better to start again at nums[i].',
            prompt: 'Explain why cur = max(nums[i], cur + nums[i]) is the best sum of a subarray ending at i, and when the run starts over.' }),
        section(KADANE_SOURCE, 'kd-best', 'Keep the best run', 'best = max(best, cur)', 'return best', {
            hint: 'The answer ends somewhere: keep the largest cur seen at any index.' }),
    ],
    annotations: [
        doc('max_subarray', '`max_subarray(nums)` returns the largest sum of a contiguous, non-empty subarray. O(n) time, O(1) space.'),
        doc('nums', 'The input numbers, negatives included.'),
        doc('cur', 'The largest sum of a subarray that ends exactly at the current index.'),
        doc('best', 'The largest subarray sum found so far, ending anywhere.'),
        doc('i', 'The index being added.'),
        docExpr(KADANE_SOURCE, 'cur = max(nums[i]', 'cur + nums[i]', 'Extend the best run ending at i − 1 by `nums[i]`.'),
        docExpr(KADANE_SOURCE, 'cur = max(nums[i]', 'nums[i]', 'Or start a new run here, when the old run\'s sum is negative.'),
    ],
    markdown: `# Keep the best running sum (Kadane)

**Signal:** the largest (or smallest) sum of a contiguous subarray, of any length; or the best profit from one buy and one sell.

**Prep (the first step): extend or start over.** Before the algorithm, a short run makes its one decision on three moments from this array: with the run so far worth \`run\`, carry it through the next number or start a new run there. Extending wins exactly when \`run\` is positive.

Let \`cur\` be the best sum of a subarray that *ends at* i. It either extends the best run ending at i − 1 or starts fresh at nums[i]:

$$\\text{cur}_i = \\max(\\text{nums}[i],\; \\text{cur}_{i-1} + \\text{nums}[i])$$

Starting fresh wins exactly when the run so far is negative: it only drags the sum down. The answer is the largest \`cur\` seen. Each value needs only the one before it, so a single pass with two variables suffices: O(n) time, O(1) space, instead of O(n²) for every start and end.

Unlike a sliding window, the length is free, so the window resets instead of sliding.

**Pitfall (the step after the algorithm): starting best at 0.** The same code with \`cur = best = 0\`, on numbers that are all negative: it returns 0, a sum no subarray has.

${MD_TAIL}

**Practice:** Maximum Subarray, Maximum Product Subarray, Best Time to Buy and Sell Stock, Maximum Sum Circular Subarray.`,
    prompt: 'Explain why a negative running sum should be dropped. Ask the learner to predict, at each index, whether the run extends or starts fresh, and whether best changes, before the player reveals it. On the prep step (the first, extend or start over): ask the learner to pick extend or restart before the code compares them, and to say what the choice depends on (the sign of the run so far, not of the next number). On the pitfall step (after the run, starting best at 0): ask what 0 would be the sum of, and what the answer should be when every number is negative.',
    elements: [
        // Gold: the run cur covers (start..i). Teal: the best run found so far.
        array('nums', 'nums', [-5.5, 1.8, 0], {
            from: inp('nums'), highlightExpr: `idx == ${tr('i')}`,
            colorExpr: `idx >= ${tr('start')} and idx <= ${tr('i')} ? '${GOLD}' : (idx >= ${tr('bs')} and idx <= ${tr('be')} ? '${TEAL}' : '')`,
            markers: [marker('i', tr('i')), marker('start', tr('start'), PINK, `${tr('start')} < ${tr('i')}`)],
        }),
        label('cur', `concat('cur = ', ${tr('cur')})`, [-4, -3.6, 0], ['nums', tr('i')]),
        label('best', `concat('best = ', ${tr('best')})`, [-4, -3.6, 0], ['nums', tr('be')]),
        // The two choices line 4 weighs: start fresh at nums[i], or extend the run.
        { ...label('num-i', `${tr('i')} < 1 ? 'nums[i]: —' : concat('nums[i] = ', arrayAt(${inp('nums')}, ${tr('i')}))`, [3.2, -3.6, 0], ['nums', `${tr('i')} < 1 ? -1 : ${tr('i')}`]),
            codeRef: { file: 'kadane', line: 4 } },
        { ...label('extend', `${tr('i')} < 1 ? 'cur + nums[i]: —' : concat('cur + nums[i] = ', ${tr('extend')})`, [3.2, -3.6, 0], undefined, `${tr('line')} == 4`),
            codeRef: { file: 'kadane', line: 4 } },
    ],
});
// ── Fast & slow ──
const fsNums = IN.fastSlow.nums, fsOrigin = [-4, 0.6, 0];

/**
 * Step 2 of the scene: why phase 2 finds the entrance. The walk from index 0 drawn as its real shape, a straight
 * path into a loop, with A, B and C marked as the proof names them and the three equations revealed in step with
 * the recorded run (fastSlowProofTrace). It plays its own table, `proof`, on the same execution player.
 */
/**
 * The same argument as a proof for the Math view, coloured like the diagram (A gold, B pink, C teal), with this
 * input's numbers in every justification. `t` is the first meeting's round.
 */
function phaseTwoProof(A: number, B: number, C: number, t: number, walk: { path: number[]; cycle: number[]; entrance: number; meet: number }) {
    const a = String.raw`\htmlClass{hl-a}{A}`, b = String.raw`\htmlClass{hl-b}{B}`, c = String.raw`\htmlClass{hl-c}{C}`;
    const highlights = { a: { color: 'gold', label: `A = ${A}: start to the entrance` }, b: { color: 'pink', label: `B = ${B}: entrance to the first meeting` }, c: { color: 'teal', label: `C = ${C}: the loop's length` } };
    const k = t / C, m = (t - A - B) / C;
    return {
        id: 'phase_two_entrance', title: 'Why phase 2 finds the entrance', technique: 'direct',
        goal: String.raw`Show that a pointer from the start and one from the first meeting point, each taking one step at a time, reach the loop's entrance together: $A \equiv -B \pmod C$.`,
        prompt: 'Walk the argument with the numbers from this run. The key move: both expressions equal t, so A + B is a whole number of laps; walking A more steps from the meeting point (B past the entrance) lands on the entrance.',
        steps: [
            { id: 'measure', type: 'definition', label: 'Measure the walk', math: `${a} = ${A},\\quad ${b} = ${B},\\quad ${c} = ${C}`, highlights, sceneStep: 1,
                justification: 'A: steps from the start to the entrance. B: from the entrance on to the first meeting. C: the loop length.',
                explanation: `Here the path ${walk.path.join(' → ')} leads to the entrance, index ${walk.entrance} (A = ${A}); the first meeting is index ${walk.meet}, ${B} steps on (B = ${B}); the loop ${walk.cycle.join(' → ')} has ${C} steps.` },
            { id: 'laps', type: 'step', label: 'Fast is whole laps ahead', math: `2t - t = k${c}`, highlights, sceneStep: 1,
                justification: String.raw`After $t$ rounds fast walked $2t$ and slow $t$; they stand on the same spot, so the difference is whole laps.`,
                explanation: `Here $t = ${t}$: $${2 * t} - ${t} = ${t} = ${k}\\cdot ${C}$.` },
            { id: 'slow_walk', type: 'step', label: "Slow's walk", math: `t = ${a} + ${b} + m${c}`, highlights, sceneStep: 1,
                justification: 'Slow walked the whole path, then B into the loop, plus some whole laps.',
                explanation: `Here $${t} = ${A} + ${B} + ${m}\\cdot ${C}$.` },
            { id: 'combine', type: 'step', label: 'Both equal t', math: `${a} + ${b} = (k - m)\\,${c}`, highlights, sceneStep: 1,
                justification: 'Subtract: A + B is a whole number of laps.',
                explanation: `Here $${A} + ${B} = ${A + B} = ${(A + B) / C}\\cdot ${C}$.` },
            { id: 'congruence', type: 'conclusion', label: 'The entrance lemma', math: String.raw`\boxed{${a} \equiv -${b} \pmod{${c}}}`, highlights, sceneStep: 1,
                justification: 'So walking A more steps from the meeting point (already B past the entrance) ends B + A ≡ 0 steps past it: at the entrance. A pointer from the start reaches it after the same A steps.',
                explanation: `Here $${A} \\equiv -${B} \\equiv ${((A % C) + C) % C} \\pmod{${C}}$: phase 2 meets at the entrance after ${A} steps, and the entrance is the duplicate.` },
        ],
    };
}

function fastSlowProofStep(nums: number[]) {
    const { path, cycle, entrance, A, C } = rhoShape(nums);
    const run = fastSlowProofTrace(nums);
    const B = run.at(-1)!.B, meet = run.at(-1)!.meet;
    const pr = (col: string) => `dataTable('proof', frame, '${col}')`;
    const stage = (n: number) => `${pr('stage')} >= ${n}`;
    // Layout: the path left to right, then the loop as a circle entered from the left, running clockwise.
    // Centred on x = 0: path steps of 1.2, then the loop of radius 1.5 entered from its left.
    const y = 1.3, step = 1.2, r = 1.5, x0 = -(path.length * step + 2 * r) / 2, cx = x0 + path.length * step + r;
    const at: Record<number, [number, number]> = {};
    path.forEach((n, i) => { at[n] = [x0 + i * step, y]; });
    const angle = (k: number) => Math.PI - (2 * Math.PI * k) / C;
    cycle.forEach((n, k) => { at[n] = [cx + r * Math.cos(angle(k)), y + r * Math.sin(angle(k))]; });
    const xy = (n: number) => at[n]!;
    const round = (v: number) => +v.toFixed(3);
    // One row per node: its place, and which part of the walk its outgoing edge belongs to (A: the path;
    // B: from the entrance to the first meeting). The graph reads these; nothing is drawn by hand.
    const onB = (n: number) => { const k = cycle.indexOf(n); return k >= 0 && k < B ? 1 : 0; };
    const layout = nums.map((_, n) => ({ x: round(xy(n)[0]), y: round(xy(n)[1]), a: path.includes(n) ? 1 : 0, b: onB(n), loop: cycle.includes(n) ? 1 : 0 }));
    const ly = (col: string) => `dataTable('layout', idx, '${col}')`;
    const partColor = `${stage(2)} and ${ly('b')} == 1 ? '${PINK}' : (${stage(1)} and ${ly('a')} == 1 ? '${GOLD}' : '')`;
    const els: Json[] = [];
    const mid = (a: number, b: number) => (a + b) / 2;
    els.push(
        {
            id: 'walk', type: 'graph', itemType: 'number', label: 'nums as pointers',
            lengthExpr: String(nums.length), valueExpr: `arrayAt(${inp('nums')}, idx)`,
            positionExpr: [ly('x'), ly('y'), '0'],
            nodeShape: 'point', nodeSize: 0.42, valueLabel: 'none', showIndices: true,
            colorExpr: `idx == ${entrance} and ${stage(1)} ? '${TEAL}' : ''`,
            // Each node points at the index it holds; the walk's parts light up as the proof names them.
            // The path's edges are straight; the loop's are arcs round its centre, so the loop reads as a circle.
            connectTo: { indexExpr: 'value', pinned: true, arrow: true, color: '#7f93aa', colorExpr: partColor, bendExpr: '0',
                arcCenterExpr: [`${ly('loop')} == 1 ? ${round(cx)} : NaN`, `${ly('loop')} == 1 ? ${y} : NaN`, '0'], highlightExpr: `(${stage(2)} and ${ly('b')} == 1) or (${stage(1)} and ${ly('a')} == 1)` },
            markers: [marker('slow', pr('slow')), marker('fast', pr('fast'), PINK)],
        },
        { id: 'label-a', type: 'text', text: `$A = ${A}$`, position: [round(mid(xy(path[0]!)[0], xy(entrance)[0])), y - 0.95, 0], color: GOLD, visibleExpr: stage(1) },
        { id: 'label-b', type: 'text', text: `$B = ${B}$`, position: [round(cx + r * 1.45 * Math.cos(angle(0.5))), round(y + r * 1.45 * Math.sin(angle(0.5))), 0], color: PINK, visibleExpr: stage(2) },
        { id: 'label-c', type: 'text', text: `$C = ${C}$`, position: [round(cx + r + 0.9), y, 0], color: TEAL, visibleExpr: stage(3) },
        { id: 'label-entrance', type: 'text', text: 'entrance', position: [round(xy(entrance)[0]), round(xy(entrance)[1] - 0.95), 0], color: TEAL, visibleExpr: stage(1) },
        { id: 'label-meet', type: 'text', text: 'first meeting', position: [round(xy(meet)[0]), round(xy(meet)[1] - 0.95), 0], color: '#b5c1cf', visibleExpr: `${pr('meet')} >= 0` },
        { id: 'proof-walked', type: 'expression_label', position: [0, -2.1, 0],
            textExpr: `${pr('phase')} == 1 ? concat('t = ', ${pr('t')}, '   slow walked ', ${pr('t')}, ', fast walked ', 2 * ${pr('t')}) : concat('phase 2, step ', ${pr('phaseSteps')}, ':  slow ', ${A} - ${pr('phaseSteps')}, ' from the entrance,  fast ', ${B}, ' + ', ${pr('phaseSteps')}, ' ≡ ', mod(${B} + ${pr('phaseSteps')}, ${C}), ' past it')` },
    );
    // The proof in an info overlay that builds up: one more equation per state, the last boxed.
    const lines = [String.raw`$$2t - t = kC$$`, String.raw`$$t = A + B + mC$$`, String.raw`$$\boxed{A \equiv -B \pmod C}$$`];
    const info = lines.map((_, k) => ({
        id: `proof-eq-${k + 1}`, title: 'Why the entrance', position: 'top-left',
        content: lines.slice(0, k + 1).join('\n'),
        visibleExpr: k < lines.length - 1 ? `${pr('stage')} == ${4 + k}` : stage(4 + k),
    }));
    const rows = run;
    return {
        data: { proof: rows, layout },
        locations: run.map((f, snapshot) => ({ line: f.line, scene: 'fast-slow', step: 'proof', snapshot, label: `Why phase 2 finds the entrance · ${f.message}` })),
        steps: [{
            id: 'proof', title: 'Why phase 2 finds the entrance',
            description: 'Measure the walk as A, B and C, and see why a pointer from the start and one from the meeting point reach the entrance together.',
            descriptionExpr: pr('message'),
            camera: { position: [0, 0.6, 12], target: [0, 0.6, 0] },
            remove: [{ id: '*' }, { type: 'slider' }],
            sliders: [{ id: 'frame', label: 'Execution state', min: 0, max: rows.length - 1, step: 1, default: 0 }],
            codeRef: { file: 'fast-slow', lineExpr: pr('line') },
            proof: phaseTwoProof(A, B, C, run.find(f => f.meet >= 0)!.t, { path, cycle, entrance, meet }),
            info,
            add: els,
        }],
    };
}
/**
 * The Structure diagram: nums read as pointers, index i to nums[i]. Drawn as a graph it is a rho: a tail from 0 into
 * a loop. Two arrows end at the duplicate (two indices hold it), so it is where the loop is entered; the pointers
 * meet somewhere on the loop.
 */
const FAST_SLOW_DIAGRAM = (() => {
    const nums = fsNums, { path, cycle, entrance } = rhoShape(nums);
    let slow = 0, fast = 0;
    do { slow = nums[slow]!;fast = nums[nums[fast]!]!; } while (slow !== fast);
    const meet = slow, into = nums.flatMap((v, i) => v === entrance ? [i] : []);
    const inLoop = (i: number) => cycle.includes(i);
    return {
        title: `find_duplicate(nums): i → nums[i] is a tail into a loop`,
        gap: 'lg',
        given: ['nums'],
        items: [
            { kind: 'array', id: 'nums', label: 'nums', labelAt: 'left', items: nums.map((v, i) => ({ id: `n${i}`, value: v,
                ...(v === entrance ? { tone: 'good' } : {}) })) },
            // In walk order (the tail, then the loop), in a row: the loop's way back arcs over it.
            { kind: 'graph', id: 'g', label: 'index → nums[index]', directed: true, layout: 'row',
                nodes: [...path, ...cycle, ...nums.map((_, i) => i).filter(i => !path.includes(i) && !cycle.includes(i))].map(i => ({ id: String(i), ...(i === entrance ? { tone: 'good' } : i === meet ? { tone: 'accent' } : inLoop(i) ? { tone: 'info' } : {}) })),
                edges: nums.map((v, i) => [String(i), String(v)]) },
        ],
        pointers: [
            { id: 'start', to: 'g.0', label: 'start', side: 'bottom', tone: 'muted' },
            { id: 'meet', to: `g.${meet}`, label: 'phase 1 meets', side: 'bottom', tone: 'accent' },
        ],
        links: [{ id: 'dup', from: into.map(i => `nums.n${i}`), to: `g.${entrance}`, line: 'dotted', tone: 'good', label: `${entrance} twice: the loop's entrance` }],
        highlights: [
            { targets: cycle.map(i => `g.${i}-${nums[i]}`), tone: 'info' },
            { targets: into.map(i => `g.${i}-${entrance}`), tone: 'good' },
        ],
        // (A caption holds at most 160 characters.)
        caption: `${[...path, ...cycle, entrance].join(' → ')}: the tail enters the loop at ${entrance}, the value two indices hold. Phase 2 walks there.`,
    };
})();
pattern({
    id: 'fast-slow', title: 'Tortoise and hare (fast & slow pointers)', file: 'fast_slow.py', source: FAST_SLOW_SOURCE, structure: FAST_SLOW_DIAGRAM,
    runTitle: 'Find the duplicate number (find_duplicate)',
    input: { nums: fsNums }, trace: fastSlowTrace(fsNums), more: fastSlowProofStep(fsNums),
    sections: [
        section(FAST_SLOW_SOURCE, 'fs-setup', 'Both pointers start at index 0', 'def find_duplicate(', 'slow = fast = 0', {
            hint: 'Each value is a pointer to the index it names, so `nums` is a linked list that starts at index 0.' }),
        section(FAST_SLOW_SOURCE, 'fs-race', 'Fast gains a step every move, so they meet in the loop', 'while True', 'break', {
            hint: 'Slow moves one hop, fast two. Once both are in the loop, the gap between them shrinks by one each move.' }),
        section(FAST_SLOW_SOURCE, 'fs-entrance', 'Restart slow; at the same pace they meet at the entrance', 'slow = 0', 'fast = nums[fast]', {
            hint: 'The start is as far from the entrance as the meeting point is, counting whole laps, so moving both one hop at a time brings them together there.',
            prompt: 'Explain why restarting slow from 0 and moving both pointers one hop at a time makes them meet exactly at the loop\'s entrance.' }),
        section(FAST_SLOW_SOURCE, 'fs-done', 'The entrance is the duplicate', 'return slow', null, {
            hint: 'Two indices point to the entrance, so its index is the value that repeats.' }),
    ],
    annotations: [
        doc('find_duplicate', '`find_duplicate(nums)` returns the value that repeats in `nums`. O(n) time, O(1) extra space.'),
        doc('nums', 'Values from 1 to n − 1 in n cells. Read cell `i` as a pointer to index `nums[i]`.'),
        doc('slow', 'The tortoise: one hop per move.'),
        doc('fast', 'The hare: two hops per move in phase 1, one in phase 2.'),
        docExpr(FAST_SLOW_SOURCE, 'slow = nums[slow]', 'nums[slow]', 'One hop: the index the current cell points to.'),
        docExpr(FAST_SLOW_SOURCE, 'fast = nums[nums[fast]]', 'nums[nums[fast]]', 'Two hops in one move: follow the pointer, then follow it again.'),
        docExpr(FAST_SLOW_SOURCE, 'if slow == fast', 'slow == fast', 'They meet: both are inside the loop, on the same cell.'),
        docBlock(FAST_SLOW_SOURCE, 'while True', 'break', 'Once fast is in the loop it gains one cell per move, so it catches slow within one lap: O(n) moves.'),
        docExpr(FAST_SLOW_SOURCE, 'slow = 0', 'slow = 0', 'Slow goes back to the start; fast stays at the meeting point.'),
        docExpr(FAST_SLOW_SOURCE, 'while slow != fast', 'slow != fast', 'Both move one hop at a time now; they first agree at the loop\'s entrance.'),
        docExpr(FAST_SLOW_SOURCE, 'fast = nums[fast]', 'nums[fast]', 'One hop now, not two: the same pace as slow.'),
        docBlock(FAST_SLOW_SOURCE, 'while slow != fast', 'fast = nums[fast]', 'With $A$ the path to the entrance, $B$ the entrance to the meeting point and $C$ the loop length, $A \\equiv -B \\pmod C$: $A$ hops from the meeting point also land on the entrance.'),
        docExpr(FAST_SLOW_SOURCE, 'return slow', 'slow', 'The entrance: two indices point to it, so it is the duplicate.'),
    ],
    markdown: `# Tortoise and hare (fast & slow pointers)

**Signal:** a cycle in a linked structure, or "find the duplicate" with O(1) extra space.

Here \`nums\` holds ${fsNums.length} values from 1 to ${fsNums.length - 1}, so one value repeats. Read each cell as a pointer: index i points to index \`nums[i]\` (the arcs). Following pointers from index 0 must eventually loop, and the loop's entrance is the value two indices point to: the duplicate.

**Phase 1:** \`slow\` moves one hop, \`fast\` moves two. Inside the cycle fast gains one step per move, so they must meet.

**Phase 2:** restart \`slow\` from the beginning and move both one hop at a time. The distance from the start to the entrance equals the distance from the meeting point to the entrance (mod the cycle length), so they meet exactly at the entrance. The next step, **Why phase 2 finds the entrance**, proves it: with $A$ the path to the entrance, $B$ the entrance to the first meeting and $C$ the loop length, $2t - t = kC$ and $t = A + B + mC$ give $A \equiv -B \pmod C$.

${MD_TAIL}

**Practice:** Linked List Cycle, Happy Number, Find the Duplicate Number.`,
    prompt: 'Explain why fast catches slow inside the cycle and why phase 2 lands on the entrance. Use the arcs as a linked list. Ask the learner to predict where each pointer lands after the next hop.',
    elements: [
        array('nums', 'nums', fsOrigin, {
            from: inp('nums'), highlightExpr: `idx == ${tr('slow')} or idx == ${tr('fast')}`,
            // Each cell points at the index it holds: arcs over the row go forward, under it go back.
            // The arcs a hop takes light in its pointer's colour while it moves.
            connectTo: { object: 'nums', indexExpr: 'value', pinned: true, arrow: true, color: '#8aa0b8',
                colorExpr: `idx == ${tr('slow_from')} ? '${GOLD}' : (idx == ${tr('fast_from')} or idx == ${tr('fast_mid')} ? '${PINK}' : '')`,
                highlightExpr: `idx == ${tr('slow_from')} or idx == ${tr('fast_from')} or idx == ${tr('fast_mid')}` },
            markers: [marker('slow', tr('slow')), marker('fast', tr('fast'), PINK), marker('fast (mid-hop)', tr('hop'), BLUE)],
        }),
        label('slow', `concat('slow = ', ${tr('slow')})`, [-4, -3.4, 0], ['nums', tr('slow')]),
        label('fast', `concat('fast = ', ${tr('fast')})`, [-4, -3.4, 0], ['nums', tr('fast')]),
        label('phase', `concat('phase = ', ${tr('phase')})`, [4, -3.4, 0]),
        // The loop's test, on the lines that make it: slow == fast in phase 1, slow != fast in phase 2.
        label('compare', `${tr('line')} == 6 ? concat('slow == fast? ', ${tr('slow')}, ${tr('slow')} == ${tr('fast')} ? ' = ' : ' ≠ ', ${tr('fast')}, ${tr('slow')} == ${tr('fast')} ? ': they meet' : ': not yet') : (${tr('line')} == 9 ? concat('slow != fast? ', ${tr('slow')}, ${tr('slow')} == ${tr('fast')} ? ' = ' : ' ≠ ', ${tr('fast')}, ${tr('slow')} == ${tr('fast')} ? ': stop, the entrance' : ': keep moving') : 'compare: —')`,
            [4, -4.4, 0], undefined, `(${tr('line')} == 6 or ${tr('line')} == 9) and ${tr('slow')} == ${tr('fast')}`),
    ],
});

// ── Monotonic stack ──
/**
 * The Structure diagram: the moment a warmer day answers several days at once. temps on top; the stack of days still
 * waiting (bottom first, temperatures never increasing); the days today pops, each linked to its answer i − j.
 */
const MONOTONIC_STACK_DIAGRAM = (() => {
    const temps = IN.monotonic.temps;
    // Run to the first day that pops two or more: the stack as it stands when that day arrives, and what it pops.
    const answer = temps.map(() => 0), stack: number[] = [];
    let i = 0, popped: number[] = [];
    for (; i < temps.length; i++) {
        const pops = stack.filter(j => temps[j]! < temps[i]!);
        if (pops.length >= 2) { popped = pops.reverse();break; }   // top first, as they come off
        while (stack.length && temps[stack.at(-1)!]! < temps[i]!) { const j = stack.pop()!;answer[j] = i - j; }
        stack.push(i);
    }
    const t = temps[i]!, stays = stack.filter(j => !popped.includes(j)), after = [...answer];
    for (const j of popped) after[j] = i - j;
    const day = (j: number) => `${j}: ${temps[j]}°`;
    return {
        title: 'daily_temperatures(temps): a warmer day answers the days waiting for it',
        gap: 'lg',
        // Visual Cue: the input shows from the start; the stack and the answers appear as the code builds them.
        given: ['temps'],
        items: [
            { kind: 'array', id: 'temps', label: 'temps', labelAt: 'left', items: temps },
            // Under temps, day for day: each answer sits below its own temperature.
            { kind: 'array', id: 'answer', label: 'answer', labelAt: 'left', indices: false, items: after.map((v, j) => ({
                id: `a${j}`, value: v, ...(popped.includes(j) ? { tone: 'good' } : {}) })) },
            // Bottom first: the days still waiting, coldest on top. Today pops the colder ones.
            { kind: 'stack', id: 'stack', label: 'stack (day: temp)', labelAt: 'left', items: stack.map(j => ({
                id: `d${j}`, value: day(j), ...(popped.includes(j) ? { tone: 'warn' } : {}) })) },
        ],
        pointers: [{ id: 'i', to: `temps.${i}`, label: `i = ${i}: today, ${t}°`, side: 'top', tone: 'accent' }],
        links: popped.map(j => ({ id: `pop${j}`, from: `stack.d${j}`, to: `answer.a${j}`, line: 'dotted', tone: 'good', label: `${i} − ${j} = ${i - j}` })),
        highlights: [{ targets: `temps.${i}`, tone: 'accent' }],
        // (A caption holds at most 160 characters.)
        caption: `${t}° is warmer than ${popped.map(j => `${temps[j]}°`).join(' and ')}: they pop and get answers. `
            + (stays.length ? `${temps[stays.at(-1)!]}° is warmer, so it waits; ${t}° goes on top.` : `${t}° goes on the empty stack.`),
    };
})();
pattern({
    id: 'monotonic-stack', title: 'Next bigger value (monotonic stack)', file: 'monotonic_stack.py', source: MONOTONIC_STACK_SOURCE, structure: MONOTONIC_STACK_DIAGRAM,
    runTitle: 'Days until a warmer day (daily_temperatures)',
    input: { temps: IN.monotonic.temps }, trace: monotonicStackTrace(IN.monotonic.temps), cameraX: 1,
    sections: [
        section(MONOTONIC_STACK_SOURCE, 'mono-setup', 'Every day waits; the stack starts empty', 'def daily_temperatures(', 'stack = []', {
            hint: 'answer[i] stays 0 unless a warmer day comes; the stack will hold the days still waiting for one.' }),
        section(MONOTONIC_STACK_SOURCE, 'mono-pop', 'A warmer day answers the days waiting below it', 'for i, t in enumerate', 'answer[j] = i - j', {
            hint: 'While today is warmer than the day on top, that day has found its answer: pop it and record the distance.',
            prompt: 'Explain why only the top of the stack needs comparing with today, and why each popped day\'s answer is final.' }),
        section(MONOTONIC_STACK_SOURCE, 'mono-push', 'Today waits too', 'stack.append(i)', null, {
            hint: 'Today goes on the stack; the temperatures on it still never increase from bottom to top.' }),
        section(MONOTONIC_STACK_SOURCE, 'mono-done', 'Days left on the stack keep 0', 'return answer', null, {
            hint: 'Each day is pushed and popped at most once: O(n).' }),
    ],
    annotations: [
        doc('daily_temperatures', '`daily_temperatures(temps)` returns, for each day, how many days until a warmer one (0 if never). O(n).'),
        doc('temps', 'The temperature of each day.'),
        doc('answer', '`answer[j]`: how many days day `j` waits for a warmer one; 0 while none has come.'),
        doc('stack', 'The indices of the days still waiting for a warmer day. Their temperatures never increase from bottom to top.'),
        doc('i', 'Today: the index of the day being read.'),
        doc('t', "Today's temperature, `temps[i]`."),
        doc('j', 'A day just popped: today is its first warmer day.'),
        docExpr(MONOTONIC_STACK_SOURCE, 'answer = [0]', '[0] * len(temps)', 'One answer per day, 0 until a warmer day is found.'),
        docExpr(MONOTONIC_STACK_SOURCE, 'while stack and', 'stack[-1]', 'The day on top of the stack: the most recent day still waiting, and the coldest of them.'),
        docExpr(MONOTONIC_STACK_SOURCE, 'while stack and', 'temps[stack[-1]] < t', 'Today is warmer than the day on top: that day stops waiting.'),
        docExpr(MONOTONIC_STACK_SOURCE, 'answer[j] = i - j', 'i - j', 'The number of days from day `j` to today, its first warmer day.'),
        docBlock(MONOTONIC_STACK_SOURCE, 'while stack and', 'answer[j] = i - j', 'Every day is popped at most once in the whole run, so all these pops together cost O(n).'),
        docExpr(MONOTONIC_STACK_SOURCE, 'stack.append(i)', 'stack.append(i)', 'Today waits for a warmer day too. It is the coldest on the stack now, so the order still holds.'),
    ],
    markdown: `# Next bigger value (monotonic stack)

**Signal:** "next greater element", "next smaller element", or "how far until…".

The stack holds the **indices** of days that have not yet seen a warmer day. Their temperatures never increase from bottom to top, so a new day only needs to compare with the top. While today is warmer than the top day, pop it: today is its answer. Then push today.

Every index is pushed once and popped at most once, so the whole scan is O(n), even though there is a loop inside a loop.

${MD_TAIL}

**Practice:** Next Greater Element I, Daily Temperatures, Largest Rectangle in Histogram.`,
    prompt: 'Explain the stack invariant (temperatures non-increasing bottom to top) and the amortized O(n) argument. Ask the learner to predict how many days the next temperature will pop.',
    elements: [
        array('temps', 'temps', [-5, 2.2, 0], {
            from: inp('temps'), highlightExpr: `idx == ${tr('i')}`,
            // temps[stack[-1]] is what the while condition compares with t: the top day's temperature.
            markers: [marker('i', tr('i')), marker('j', tr('j'), PINK), marker('stack[-1]', tr('top'), BLUE),
                { ...marker('temps[stack[-1]]', tr('top'), BLUE), valueExpr: `arrayAt(${inp('temps')}, ${tr('top')})` }],
        }),
        array('answer', 'answer', [-5, -0.8, 0], {
            from: tr('answer'), color: '#b69bea', highlightExpr: `idx == ${tr('j')} and ${tr('line')} == 7`,
            markers: [marker('j', tr('j'), PINK)],
        }),
        {
            id: 'stack', type: 'stack', itemType: 'number', origin: [6.3, -3.4, 0], cellSize: 1.35, fontSize: 16, showIndices: false,
            lengthExpr: tr('n'), valueExpr: `arrayAt(${tr('stack')}, idx)`, color: BLUE, label: 'stack (days)', containerColor: TEAL,
            connectTo: [{ object: 'temps', indexExpr: 'value', pinned: true }, { object: 'answer', indexExpr: 'value', color: '#b69bea' }],
        },
        label('i', unset('i'), [-4.5, -3.6, 0], ['temps', tr('i')]),
        label('t', `concat('t = ', ${tr('i')} < 0 ? 'unset' : ${tr('t')})`, [-4.5, -3.6, 0], ['temps', tr('i')]),
        label('j', unset('j'), [-4.5, -3.6, 0], ['answer', tr('j')]),
    ],
});

// ── Modified binary search ──
const MID_HIT = `${tr('comparing')} == 1 and arrayAt(${inp('nums')}, ${tr('mid')}) == ${inp('target')}`;
pattern({
    prep: SEARCH_STEPS.before, after: SEARCH_STEPS.after,
    id: 'rotated-search', title: 'Halve the search (binary search)', file: 'rotated_search.py', source: ROTATED_SEARCH_SOURCE, structure: SEARCH_DIAGRAMS.main,
    input: { nums: IN.rotated.nums, target: IN.rotated.target }, trace: rotatedSearchTrace(IN.rotated.nums, IN.rotated.target),
    sections: [
        section(ROTATED_SEARCH_SOURCE, 'rs-range', 'Search the whole array', 'def search_rotated(', 'lo, hi = 0', {
            hint: 'lo and hi bound the part of nums the target can still be in.' }),
        section(ROTATED_SEARCH_SOURCE, 'rs-mid', 'Look at the middle', 'while lo <= hi', 'return mid', {
            hint: 'Halve the range at mid; if nums[mid] is the target, done.' }),
        section(ROTATED_SEARCH_SOURCE, 'rs-left', 'Left half sorted: is the target in it?', 'if nums[lo] <= nums[mid]', 'lo = mid + 1', {
            hint: 'When nums[lo] ≤ nums[mid], the left half is in order, so one range check says whether the target lies there.',
            prompt: 'Explain why, in a rotated sorted array, at least one half around mid is always sorted, and how nums[lo] <= nums[mid] tells which.' }),
        // The outer else (the inner one, under the left half, comes first in the file).
        { ...section(ROTATED_SEARCH_SOURCE, 'rs-right', 'Otherwise the right half is sorted', 'else:', 'hi = mid - 1', {
            hint: 'The rotation point is on the left, so the right half is in order: check the target against it.' }),
            from: lineOf(ROTATED_SEARCH_SOURCE, 'else:', 'lo = mid + 1') },
        section(ROTATED_SEARCH_SOURCE, 'rs-none', 'The range is empty: not found', 'return -1', null, {
            hint: 'lo passed hi: every place the target could be was ruled out.' }),
    ],
    annotations: [
        doc('search_rotated', '`search_rotated(nums, target)` returns the index of `target` in a sorted array rotated at an unknown point, or −1. O(log n).'),
        doc('nums', 'A sorted array rotated at some index, so it rises, drops once, then rises again.'),
        doc('target', 'The value to find.'),
        doc('lo', 'The first index still in the search range.'),
        doc('hi', 'The last index still in the search range.'),
        doc('mid', 'The middle of the range, where it is split in two.'),
        docExpr(ROTATED_SEARCH_SOURCE, 'if nums[lo] <= nums[mid]', 'nums[lo] <= nums[mid]', 'No drop between lo and mid: the left half is sorted.'),
        docExpr(ROTATED_SEARCH_SOURCE, 'if nums[lo] <= target', 'nums[lo] <= target < nums[mid]', 'The target falls inside the sorted left half: search there.'),
        docExpr(ROTATED_SEARCH_SOURCE, 'if nums[mid] < target', 'nums[mid] < target <= nums[hi]', 'The target falls inside the sorted right half: search there.'),
    ],
    markdown: `# Halve the search (binary search)

**Signal:** data that is sorted *with a twist* (rotated, sorted rows and columns, or a monotone yes/no condition) and an O(log n) expectation.

**Before the rotated search (the first three steps):**

1. **Prep: go left or go right** makes the one decision of regular binary search, in three separate calls on this array put back in order: compare \`nums[mid]\` with the target; too small goes right, too big goes left, equal is found.
2. **Binary search on a sorted array** is the regular algorithm, on this array put back in order, with no rotation: \`hi\` starts at n − 1, the range \`lo..hi\` holds \`hi − lo + 1\` items, and each move steps past \`mid\`.
3. **Prep: go left or go right on a rotated array** makes the one decision that rotation changes, in four separate calls on the rotated array: find which half is sorted, check whether the target is inside it, and go there or to the other half.

**Pitfall (the step after the algorithm): one comparison off.** A plain search with \`while lo < hi\`: it stops with one index left and reports a target that is there as missing.

A rotated sorted array is two sorted runs. Cut it at \`mid\` and **at least one half is fully sorted**: if \`nums[lo] ≤ nums[mid]\` the left half is, otherwise the right half is. A sorted half lets you check in O(1) whether the target lies inside it, so you still discard half the candidates each step. Highlighted cells are the candidates still in play. Target here: **${IN.rotated.target}**.

${MD_TAIL}

**Practice:** Search in Rotated Sorted Array, Find Minimum in Rotated Sorted Array, Search a 2D Matrix II.`,
    prompt: 'Explain why one half is always sorted and how that keeps O(log n). Ask the learner to predict which half survives before each step. On the first prep step (go left or go right), the array is sorted and each call is one decision: ask whether nums[mid] is too small or too big and which side that rules out, before the code answers. On the second step (binary search on a sorted array), there is no rotation: stay on the range: hi = n - 1, lo..hi holds hi - lo + 1 items, mid rounds down, each move steps past mid; ask the learner to predict mid and the new range. On the second prep step (the third step, go left or go right on a rotated array), the array is rotated and each call is one decision: ask which half is sorted and how they can tell, whether the target is inside it, and so which way to go, before the code answers. On the pitfall step (after the run, one comparison off): ask how many indices are left when lo == hi and why lo < hi skips it.',
    elements: [
        array('nums', 'nums', [-5.5, 1.2, 0], {
            from: inp('nums'), cellSize: 1.25, fontSize: 15,
            highlightExpr: `idx >= ${tr('lo')} and idx <= ${tr('hi')}`,
            markers: [marker('lo', tr('lo')), marker('mid', tr('mid'), PINK), marker('hi', tr('hi'))],
        }),
        label('lo', `concat('lo = ', ${tr('lo')})`, [-4.5, -2.6, 0], ['nums', tr('lo')]),
        // mid is wired to its cell, nums[mid]; while line 5 compares it with target, a comparison row shows the result, and a match glows.
        { ...label('mid', unset('mid'), [-4.5, -2.6, 0], undefined, MID_HIT), connectTo: { object: 'nums', indexExpr: tr('mid'), pinned: true } },
        label('hi', `concat('hi = ', ${tr('hi')})`, [-4.5, -2.6, 0], ['nums', tr('hi')]),
        label('half', `concat('sorted half = ', ${tr('half')} == 1 ? 'left' : (${tr('half')} == 2 ? 'right' : '—'))`, [4, -2.6, 0]),
        label('target', `concat('target = ', ${inp('target')})`, [4, -2.6, 0], undefined, MID_HIT),
        label('compare', `${tr('comparing')} == 1 ? concat('nums[mid] = ', arrayAt(${inp('nums')}, ${tr('mid')}), arrayAt(${inp('nums')}, ${tr('mid')}) == ${inp('target')} ? ' = target: found' : concat(' ≠ ', ${inp('target')})) : 'compare: —'`, [4, -2.6, 0], undefined, MID_HIT),
    ],
});
// The run is named for what it searches, beside the first step's "on a sorted array".
Object.assign((scenes.at(-1)!.steps as Json[]).find(step => step.id === 'run')!, { title: 'Binary search on a rotated array', description: 'The same search on a sorted array that was rotated: each pass finds the sorted half and goes by it.' });

// ── Merge intervals ──
const ivs = IN.intervals.input;
/** Gantt view of the same state: input spans on two staggered lanes, the merged result growing on lane 0. */
const intervalChart = {
    id: 'timeline', type: 'chart', origin: [-5, -4.5, 0], size: [11, 2.2], xDomain: [0, 24], yDomain: [-0.5, 2.5],
    // Lanes are named on the chart's own y axis (ticks fall on 0, 1, 2), so names line up with their bars.
    axes: [{ ticks: 5 }, { ticks: 4, labels: ['merged', 'input', 'input'] }],
    intervals: [
        {
            color: '#74d0c2', countExpr: `arrayCount(${tr('starts')})`,
            startExpr: `arrayAt(${tr('starts')}, i)`, endExpr: `arrayAt(${tr('ends')}, i)`, laneExpr: `1 + arrayAt(${tr('lanes')}, i)`,
            highlightExpr: `i == ${tr('k')}`,
            labelExpr: `concat(arrayAt(${tr('starts')}, i), '–', arrayAt(${tr('ends')}, i))`,
        },
        {
            color: '#b69bea', countExpr: tr('m'),
            startExpr: `arrayAt(${tr('mStarts')}, i)`, endExpr: `arrayAt(${tr('mEnds')}, i)`, lane: 0,
            highlightExpr: `i == ${tr('m')} - 1 and (${tr('line')} == 6 or ${tr('line')} == 5)`,
            labelExpr: `concat(arrayAt(${tr('mStarts')}, i), '–', arrayAt(${tr('mEnds')}, i))`,
        },
    ],
};
// Before the run, its one decision: does the next interval merge into the last one, or start a new one.
const INTERVAL_PAIRS: [[number, number], [number, number]][] = [[[1, 3], [2, 6]], [[1, 6], [8, 10]], [[8, 10], [10, 12]], [[1, 10], [3, 5]]];
/**
 * Structure diagrams for the merge-intervals scene. merge_or_new: three of its calls side by side (they overlap, a gap,
 * they only touch), each with the test and the result. merge: the sorted intervals and merged as it is built, at the
 * first interval that overlaps the last merged one and pushes its end out.
 */
const MERGE_DIAGRAMS = (() => {
    const iv = ([s, e]: [number, number]) => `[${s}, ${e}]`;
    const call = ([last, nxt]: [[number, number], [number, number]], i: number) => {
        const overlap = nxt[0] <= last[1], out = overlap ? [[last[0], Math.max(last[1], nxt[1])] as [number, number]] : [last, nxt];
        return { kind: 'group', id: `call${i}`, frame: true, title: `merge_or_new(${iv(last)}, ${iv(nxt)})`, layout: 'column', align: 'start', gap: 'sm', items: [
            { kind: 'value', id: `overlap${i}`, label: 'overlap', tex: String.raw`${nxt[0]} \le ${last[1]}: \text{${overlap ? 'True' : 'False'}}`, tone: overlap ? 'good' : 'bad' },
            { kind: 'value', id: `out${i}`, label: 'out', value: `[${out.map(iv).join(', ')}]`, tone: 'accent' },
        ] };
    };
    const mergeOrNew = {
        title: 'merge_or_new(last, nxt): one interval or two',
        gap: 'lg',
        items: [{ kind: 'group', id: 'calls', layout: 'grid', columns: 2, gap: 'md', align: 'start', items: INTERVAL_PAIRS.slice(0, 3).map(call) }],
        caption: 'nxt starts at or before last ends: one interval, with the later end. Touching counts ([8, 10] and [10, 12]). After it: two.',
    };
    // merge: the whole run on the sorted input. Each merged interval with the inputs it was made from (a bracket over
    // them, the result as its label), and the first overlap that pushed an end out worked out beside.
    const sorted = [...IN.intervals.input].sort((a, b) => a[0] - b[0]);
    const merged: [number, number][] = [], from: number[] = [];
    let at = -1, before: [number, number] = [0, 0];
    for (const [i, [st, en]] of sorted.entries()) {
        const last = merged.at(-1);
        if (last && st <= last[1]) {
            if (at < 0 && en > last[1] && merged.length > 1) { at = i;before = [...last] as [number, number]; }
            last[1] = Math.max(last[1], en);
        } else { merged.push([st, en]);from.push(i); }
    }
    const groups = merged.map((m, k) => ({ m, a: from[k]!, b: (from[k + 1] ?? sorted.length) - 1 }));
    const [st, en] = sorted[at]!, k = groups.findIndex(g => g.a <= at && at <= g.b);
    const main = {
        title: 'merge(intervals): sorted by start, one pass',
        gap: 'lg',
        given: ['intervals'],
        items: [
            { kind: 'array', id: 'intervals', label: 'intervals (sorted)', labelAt: 'left', items: sorted.map(iv) },
            { kind: 'array', id: 'merged', label: 'merged', labelAt: 'left', items: merged.map(iv) },
            { kind: 'group', id: 'step', layout: 'grid', columns: 2, gap: 'md', items: [
                { kind: 'value', id: 'test', label: 'start <= merged[-1][1]', tex: String.raw`${st} \le ${before[1]}: \text{True}`, tone: 'good' },
                { kind: 'value', id: 'end', label: 'merged[-1][1]', tex: String.raw`\max(${before[1]}, ${en}) = ${Math.max(before[1], en)}`, tone: 'accent' },
            ] },
        ],
        // Each merged interval over the inputs it came from, and a dotted line from them to it.
        ranges: groups.map((g, q) => ({ id: `from${q}`, from: `intervals.${g.a}`, to: `intervals.${g.b}`, label: `→ ${iv(g.m)}`, side: 'top', style: 'bracket', tone: q % 2 ? 'good' : 'accent' })),
        links: groups.map((g, q) => ({ id: `into${q}`, from: `intervals.${g.b}`, to: `merged.${q}`, line: 'dotted', tone: q % 2 ? 'good' : 'accent' })),
        highlights: [{ targets: `intervals.${at}`, tone: 'accent' }, { targets: `merged.${k}`, tone: 'good' }],
        caption: `Sorted by start, an interval can only overlap the last merged one: ${iv([st, en])} starts by ${before[1]}, so ${iv(before)} becomes ${iv([before[0], Math.max(before[1], en)])}.`,
    };
    return { mergeOrNew, main };
})();

/**
 * Structure diagrams for the greedy scene (Jump Game). new_reach: its three calls, the reach pushed, kept, and stuck.
 * can_jump: where each index lands (i + nums[i]) under nums, the reachable range boxed, and the index past it.
 * min_jumps: the ranges of indices each number of jumps reaches, as brackets over nums (breadth-first levels).
 */
const GREEDY_DIAGRAMS = (() => {
    const g = IN.greedy.nums, n = g.length;
    // new_reach: the step's own calls, [reach, i].
    const calls: [number, number][] = [[0, 0], [3, 2], [3, 4]];
    const call = ([reach, i]: [number, number], q: number) => {
        const stuck = i > reach, land = i + g[i]!, now = Math.max(reach, land);
        return { kind: 'group', id: `call${q}`, frame: true, title: `new_reach(nums, ${reach}, ${i})`, layout: 'column', align: 'start', gap: 'sm', items: stuck ? [
            { kind: 'value', id: `past${q}`, label: 'i > reach', tex: String.raw`${i} > ${reach}: \text{True}`, tone: 'bad' },
            { kind: 'value', id: `ret${q}`, label: 'return', value: 'None (stuck)', tone: 'bad' },
        ] : [
            { kind: 'value', id: `land${q}`, label: 'land', tex: `${i} + ${g[i]} = ${land}`, tone: 'accent' },
            { kind: 'value', id: `ret${q}`, label: 'return', tex: String.raw`\max(${reach}, ${land}) = ${now}`, tone: now > reach ? 'good' : 'muted' },
        ] };
    };
    const newReach = {
        title: 'new_reach(nums, reach, i): stuck, or a farther reach',
        gap: 'lg',
        given: ['nums'],
        items: [
            { kind: 'array', id: 'nums', label: 'nums', labelAt: 'left', items: g },
            { kind: 'group', id: 'calls', layout: 'grid', columns: 2, gap: 'md', align: 'start', items: calls.map(call) },
        ],
        caption: 'Standing on i, a jump lands as far as i + nums[i]: reach only grows. An i past reach is one no jump so far lands on: stuck.',
    };
    // can_jump: run to the end, or to the index past reach.
    let reach = 0, stuckAt = -1;
    for (let i = 0; i < n; i++) { if (i > reach) { stuckAt = i;break; }reach = Math.max(reach, i + g[i]!); }
    const lands = g.map((x, i) => (stuckAt >= 0 && i >= stuckAt ? '—' : i + x));
    const canJump = {
        title: 'can_jump(nums): how far can we get?',
        gap: 'lg',
        given: ['nums'],
        items: [
            { kind: 'array', id: 'nums', label: 'nums', labelAt: 'left', items: g },
            { kind: 'array', id: 'land', label: 'i + nums[i]', labelAt: 'left', items: lands, indices: false },
            { kind: 'group', id: 'result', layout: 'row', gap: 'lg', items: [
                { kind: 'value', id: 'reach', label: 'reach', value: reach, tone: 'accent' },
                { kind: 'value', id: 'answer', label: 'return', value: stuckAt >= 0 ? 'False' : 'True', tone: stuckAt >= 0 ? 'bad' : 'good' },
            ] },
        ],
        ranges: [{ id: 'reachable', from: 'nums.0', to: `nums.${Math.min(reach, n - 1)}`, label: `reachable: 0 .. reach = ${reach}`, side: 'top', style: 'box', tone: 'accent' }],
        ...(stuckAt >= 0 ? { pointers: [{ id: 'stuck', to: `nums.${stuckAt}`, label: `i = ${stuckAt} > reach: stuck`, side: 'top', tone: 'bad' }],
            highlights: [{ targets: `nums.${stuckAt}`, tone: 'bad' }] } : {}),
        caption: stuckAt >= 0
            ? `Every jump from 0 .. ${reach} lands at ${reach} at most (the 0 at index ${g.indexOf(0)} is a wall): index ${stuckAt} can't be reached.`
            : `reach passes the last index: every index on the way was reachable.`,
    };
    // min_jumps: the walk, closing a range each time i reaches its end; drawn at the second such moment, with i, end
    // and reach under nums as the code has them just then.
    const r = IN.greedy.reachable, levels: [number, number][] = [[0, 0]];
    let end = 0, far = 0, moment: {i: number; before: number; reach: number; jumps: number} | null = null;
    for (let i = 0; i < r.length - 1; i++) {
        const before = far;
        far = Math.max(far, i + r[i]!);
        if (i === end) {
            levels.push([end + 1, Math.min(far, r.length - 1)]);
            if (levels.length === 3) moment = { i, before, reach: far, jumps: levels.length - 1 };
            end = far;
        }
    }
    const mo = moment!;
    const minJumps = {
        title: 'min_jumps(nums): the indices each number of jumps reaches',
        gap: 'lg',
        given: ['nums'],
        items: [
            { kind: 'array', id: 'nums', label: 'nums', labelAt: 'left', items: r },
            { kind: 'group', id: 'vars', layout: 'grid', columns: 2, gap: 'md', items: [
                { kind: 'value', id: 'reach', label: 'reach', tex: String.raw`\max(${mo.before}, ${mo.i} + ${r[mo.i]}) = ${mo.reach}`, tone: 'accent' },
                { kind: 'value', id: 'hit', label: 'i == end: range used up', tex: `${mo.i} = ${mo.i}`, tone: 'warn' },
                { kind: 'value', id: 'jumps', label: 'jumps += 1', value: mo.jumps, tone: 'good' },
                { kind: 'value', id: 'end', label: 'end = reach', value: mo.reach, tone: 'good' },
            ] },
        ],
        pointers: [
            { id: 'i_end', to: `nums.${mo.i}`, label: 'i = end', side: 'bottom', tone: 'warn' },
            { id: 'reach_at', to: `nums.${mo.reach}`, label: 'reach', side: 'bottom', tone: 'accent' },
        ],
        ranges: levels.map(([a, b], q) => ({ id: `level${q}`, from: `nums.${a}`, to: `nums.${b}`, label: q ? `jump ${q}` : 'start', side: 'top', style: 'bracket', tone: q % 2 ? 'accent' : 'good' })),
        caption: `end closes the range the jumps so far land in; reach is the farthest one more jump lands. At i == end a jump is counted. ${levels.length - 1} jumps in all.`,
    };
    return { newReach, canJump, minJumps };
})();
const INTERVAL_STEPS = (() => {
    const S = PREP_MERGE_OR_NEW_SOURCE, pr = prepColumn('merge-or-new'), text = prepText(pr);
    const span = (starts: string, ends: string) => `concat(arrayAt(${pr(starts)}, i), '–', arrayAt(${pr(ends)}, i))`;
    return [prepStep('merge-intervals', {
        id: 'merge-or-new', title: 'merge or start new', description: 'Two intervals, the second starting no earlier than the first: compare its start with the first one\'s end. At or before it, they merge and keep the later end; after it, they stay apart.',
        file: 'merge_or_new.py', source: S, trace: prepMergeOrNewTrace(INTERVAL_PAIRS), structure: MERGE_DIAGRAMS.mergeOrNew,
        sections: [
            section(S, 'pm-overlap', 'Do they overlap?', 'def merge_or_new(', 'overlap = nxt[0] <= last[1]', { hint: 'The next start against the last end.' }),
            section(S, 'pm-merge', 'Overlap: one interval, the later end', 'if overlap', 'out = [[last[0], max(last[1], nxt[1])]]', { hint: 'Keep the first start; the end is the later of the two.' }),
            section(S, 'pm-new', 'A gap: two intervals', 'else:', 'out = [last, nxt]', { hint: 'Both stay as they are.' }),
            section(S, 'pm-done', 'The result', 'return out', null, { hint: 'Return the interval or intervals.' }),
        ],
        annotations: [
            doc('merge_or_new', '`merge_or_new(last, nxt)` makes ONE decision on two intervals, `nxt` starting no earlier than `last`: one merged interval, or the two kept apart. The main code makes this decision for every interval.'),
            doc('last', 'The earlier interval, `[start, end]`.'), doc('nxt', 'The next interval, `[start, end]`; it starts no earlier than `last`.'),
            doc('overlap', 'Whether `nxt` begins at or before the point where `last` ends.'),
            doc('out', 'What the pair becomes: one interval, or both.'),
            docExpr(S, 'overlap = nxt[0] <= last[1]', 'nxt[0] <= last[1]', 'Start of the next against end of the last. `<=`, not `<`: `[8, 10]` and `[10, 12]` touch at 10 and merge.'),
            docExpr(S, 'out = [[last[0], max(last[1], nxt[1])]]', 'max(last[1], nxt[1])', 'The later end. When `nxt` lies inside `last`, its end is the smaller one and must not replace it.'),
        ],
        elements: [
            { id: 'pair', type: 'chart', origin: [-5, -0.2, 0], size: [11, 2.6], xDomain: [0, 14], yDomain: [-0.5, 2.5],
                axes: [{ ticks: 7 }, { ticks: 4, labels: ['out', 'last', 'nxt'] }],
                intervals: [
                    { color: '#74d0c2', countExpr: '2', startExpr: `arrayAt(${pr('inS')}, i)`, endExpr: `arrayAt(${pr('inE')}, i)`, laneExpr: '1 + i', labelExpr: span('inS', 'inE') },
                    { color: '#b69bea', countExpr: pr('m'), startExpr: `arrayAt(${pr('outS')}, i)`, endExpr: `arrayAt(${pr('outE')}, i)`, lane: 0, highlightExpr: `${pr('pick')} == 1`, labelExpr: span('outS', 'outE') },
                ] },
            text('call', [-4.5, -2.6, 0]),
            text('last', [-4.5, -2.6, 0]),
            text('nxt', [-4.5, -2.6, 0]),
            text('overlap', [4, -2.6, 0]),
            text('out', [4, -2.6, 0], `${pr('pick')} > 0`),
        ],
    })];
})();
pattern({
    prep: INTERVAL_STEPS,
    id: 'merge-intervals', title: 'Merge overlapping ranges (intervals)', file: 'merge_intervals.py', source: MERGE_INTERVALS_SOURCE, structure: MERGE_DIAGRAMS.main,
    runTitle: 'Merge overlapping intervals (merge)',
    input: { intervals: ivs.map(([s, e]) => `[${s},${e}]`) }, trace: mergeIntervalsTrace(ivs), cameraX: -1,
    sections: [
        section(MERGE_INTERVALS_SOURCE, 'mi-sort', 'Sort by start', 'def merge(', 'intervals.sort(', {
            hint: 'Sorted by start, intervals that overlap sit next to each other.',
            prompt: 'Explain why sorting by start means an interval can only overlap the last merged one, never an earlier one.' }),
        section(MERGE_INTERVALS_SOURCE, 'mi-walk', 'Walk the intervals, building merged', 'merged = []', 'for start, end in', {
            hint: 'merged holds the result so far; its last interval is the only one the next can touch.' }),
        section(MERGE_INTERVALS_SOURCE, 'mi-overlap', 'Overlap: stretch the last interval', 'if merged and start', 'merged[-1][1] = max(', {
            hint: 'It starts before the last one ends: they merge, and the end is the later of the two.' }),
        section(MERGE_INTERVALS_SOURCE, 'mi-new', 'No overlap: start a new interval', 'else:', 'merged.append(', {
            hint: 'A gap before it: it begins a new merged interval.' }),
        section(MERGE_INTERVALS_SOURCE, 'mi-done', 'Return the merged list', 'return merged', null, {
            hint: 'O(n log n) for the sort, then one pass.' }),
    ],
    annotations: [
        doc('merge', '`merge(intervals)` returns the intervals with every overlapping group joined into one, sorted by start. O(n log n).'),
        doc('intervals', 'The input intervals, each `[start, end]`.'),
        doc('merged', 'The merged intervals so far, in order; only the last one can still grow.'),
        doc('start', 'Where the current interval begins.'),
        doc('end', 'Where the current interval ends.'),
        docExpr(MERGE_INTERVALS_SOURCE, 'intervals.sort(', 'key=lambda iv: iv[0]', 'Order by start point.'),
        docExpr(MERGE_INTERVALS_SOURCE, 'if merged and start', 'start <= merged[-1][1]', 'It begins before (or where) the last merged interval ends: they overlap.'),
        docExpr(MERGE_INTERVALS_SOURCE, 'merged[-1][1] = max(', 'max(merged[-1][1], end)', 'The later end: an interval inside the last one must not shrink it.'),
    ],
    markdown: `# Merge overlapping ranges (intervals)

**Signal:** meetings, bookings, ranges, or anything with a start and an end.

Sort by start time. After sorting, an interval can only overlap the group immediately before it, so a single sweep suffices: if the next interval starts at or before the last merged end, extend that end; otherwise start a new group. The chart below draws the same state as bars: input intervals on the upper lanes, and the merged groups growing on the bottom lane as the sweep runs.

Sorting dominates: O(n log n) time.

${MD_TAIL}

**Practice:** Merge Intervals, Insert Interval, Non-overlapping Intervals.`,
    prompt: 'Explain why sorting by start means only the last merged interval can overlap the next one. Ask the learner to predict whether the next interval extends the last group or starts a new one. On the prep step (the first, merge or start new), each call is one decision on one pair, not a loop: ask whether the pair overlaps and which two numbers say so, and, when it does, what the merged end is, before the code answers; dwell on the touching pair and on the interval that lies inside the other.',
    elements: [
        intervalChart,
        array('starts', 'start', [-4, 3.0, 0], {
            from: tr('starts'), showIndices: false, highlightExpr: `idx == ${tr('k')}`, markers: [marker('k', tr('k'))],
        }),
        array('ends', 'end', [-4, 2.15, 0], { from: tr('ends'), highlightExpr: `idx == ${tr('k')}` }),
        array('merged-starts', 'merged start', [-4, 0.05, 0], { from: tr('mStarts'), color: '#b69bea', showIndices: false,
            // The group lines 5-6 compare with and extend: merged[-1], start and end together.
            highlightExpr: `idx == ${tr('m')} - 1 and (${tr('line')} == 6 or ${tr('line')} == 5)` }),
        array('merged-ends', 'merged end', [-4, -0.8, 0], {
            from: tr('mEnds'), showIndices: true, color: '#b69bea', highlightExpr: `idx == ${tr('m')} - 1 and (${tr('line')} == 6 or ${tr('line')} == 5)`,
        }),
        label('k', unset('k'), [5, 0.6, 0], ['starts', tr('k')]),
        label('m', `concat('len(merged) = ', ${tr('m')})`, [5, 0.6, 0], ['merged-ends', `${tr('m')} - 1`]),
        // Line 5's overlap check, glowing when the interval extends the last group, and wired to both
        // values it compares: start[k] and the end of the group that was last when it ran.
        { ...label('compare', `${tr('cmp')} == -2 ? 'compare: —' : (${tr('cmp')} == -1 ? 'merged is empty: append' : (${tr('cmp')} == 1 ? concat(${tr('cmpStart')}, ' ≤ ', ${tr('cmpEnd')}, ': overlap, extend') : concat(${tr('cmpStart')}, ' > ', ${tr('cmpEnd')}, ': no overlap, append')))`, [5, 0.6, 0], undefined, `${tr('cmp')} == 1`),
          connectTo: [
            { object: 'starts', indexExpr: `${tr('cmp')} >= -1 ? ${tr('k')} : -1`, pinned: true },
            { object: 'merged-ends', indexExpr: `${tr('cmp')} >= 0 ? ${tr('cmpIdx')} : -1`, pinned: true },
          ] },
    ],
});

// ── Dynamic programming ──
pattern({
    prep: PREP['dynamic-programming'],
    id: 'dynamic-programming', title: 'Reuse answers (dynamic programming)', file: 'house_robber.py', source: HOUSE_ROBBER_SOURCE,
    runTitle: 'Most money without robbing two neighbours (rob)',
    input: { houses: IN.dp.houses }, trace: houseRobberTrace(IN.dp.houses),
    sections: [
        section(HOUSE_ROBBER_SOURCE, 'dp-base', 'Start from the answers you already know', 'def rob(', 'dp[1] = houses[0]', {
            hint: 'With no houses there is nothing to steal, and with one you take it. Every later answer is built from these two.' }),
        section(HOUSE_ROBBER_SOURCE, 'dp-options', 'Weigh the two options for this house', 'for i in range(2', 'take = dp[i - 2] + houses[i - 1]', {
            hint: 'Leave the house and keep the best so far, or rob it and fall back to the answer that stops before its neighbour.',
            prompt: 'Explain why taking a house reads dp[i - 2] and skipping reads dp[i - 1], and why those two options cover every choice.' }),
        section(HOUSE_ROBBER_SOURCE, 'dp-best', 'Keep the better one', 'dp[i] = max(skip, take)', null, {
            hint: 'This cell now holds the best for the first i houses, ready for the next two houses to reuse.' }),
        section(HOUSE_ROBBER_SOURCE, 'dp-answer', 'The last cell is the answer', 'return dp[-1]', null, {
            hint: 'The last cell covers every house, so nothing more needs combining.' }),
    ],
    annotations: [
        doc('rob', '`rob(houses)` returns the most you can steal without robbing two adjacent houses. O(n) time and O(n) space.'),
        doc('houses', 'The value in each house, in street order. It has at least one house: `houses[0]` is read directly.'),
        doc('dp', '`dp[i]` is the most you can steal from the first `i` houses. It has one cell more than there are houses, for `dp[0]`.'),
        doc('i', 'How many houses are in play. The house being decided is the last of them: `houses[i - 1]`.'),
        doc('skip', 'The best total if this house is left alone: the answer for the houses before it.'),
        doc('take', 'The best total if this house is robbed: its value plus the answer that stops before its neighbour.'),
        docExpr(HOUSE_ROBBER_SOURCE, 'dp = [0] * (len(houses) + 1)', 'len(houses) + 1', 'One cell for each count of houses from 0 to n, so `dp[0]` can mean "no houses".'),
        docExpr(HOUSE_ROBBER_SOURCE, 'dp[1] = houses[0]', 'houses[0]', 'The first house is at index 0 but fills `dp[1]`: `dp` counts houses, while `houses` indexes them.'),
        docExpr(HOUSE_ROBBER_SOURCE, 'skip = dp[i - 1]', 'dp[i - 1]', 'The answer for one house fewer, already computed.'),
        docExpr(HOUSE_ROBBER_SOURCE, 'take = dp[i - 2] + houses[i - 1]', 'dp[i - 2]', 'Two houses back: robbing this house rules out its neighbour, so the answer that includes the neighbour can\'t be used.'),
        docExpr(HOUSE_ROBBER_SOURCE, 'take = dp[i - 2] + houses[i - 1]', 'houses[i - 1]', 'The house being decided: the `i`-th house sits at index `i - 1`.'),
        docExpr(HOUSE_ROBBER_SOURCE, 'dp[i] = max(skip, take)', 'max(skip, take)', 'Every plan either robs this house or doesn\'t, so the better of the two is the best there is.'),
        docBlock(HOUSE_ROBBER_SOURCE, 'for i in range(2', 'dp[i] = max(skip, take)', 'One pass, each cell computed once from two cells already filled: O(n), not the 2ⁿ subsets a brute force would try.'),
    ],
    markdown: `# Reuse answers (dynamic programming)

**Signal:** "maximum / minimum / number of ways", where a choice now affects which choices remain, and the same subproblems recur.

**Prep (the first two steps):** before the algorithm, two short runs with nothing to solve.

1. **dp is one longer than houses** walks the indices: \`dp\` has n + 1 entries, \`dp[i]\` is the answer for the first i houses, and the i-th house is \`houses[i − 1]\`.
2. **One index off, then fixed** runs the main loop with \`houses[i]\` in place of \`houses[i − 1]\`: wrong values with no error, then an IndexError on the last pass. It then runs the fixed loop.

House robber: you cannot rob two adjacent houses. Let \`dp[i]\` be the most you can steal from the first \`i\` houses. For house \`i − 1\` there are only two options:

$$dp[i] = \\max(\\underbrace{dp[i-1]}_{\\text{skip}},\\; \\underbrace{dp[i-2] + \\text{houses}[i-1]}_{\\text{take}})$$

Like a prefix sum, \`dp[i]\` sits on the boundary after the first i houses. Each cell is computed once from cells already filled, giving O(n) time instead of the 2ⁿ subsets a brute force would try.

The same recipe (define the state, write the recurrence, fill in order) drives the classic families: Fibonacci-style, 0/1 knapsack, longest common subsequence, longest increasing subsequence, subset sum.

${MD_TAIL}

**Practice:** Climbing Stairs, House Robber, Coin Change, Longest Common Subsequence, Longest Increasing Subsequence, Partition Equal Subset Sum.`,
    prompt: 'Explain state, recurrence, and fill order. Ask the learner to predict dp[i] from the two cells before it before the player reveals it. Note dp only needs the last two values, so space can drop to O(1). On the two prep steps (the first two), stay on indices. On the first: dp has n + 1 entries, dp[i] is for the first i houses, and the i-th house is houses[i - 1]; ask which house and which dp entries each i uses. On the second (one index off, then fixed): ask which house houses[i] reads, why it is silent until the last pass, and what the IndexError is.',
    elements: [
        array('houses', 'houses', [-4.5, 1.8, 0], {
            from: inp('houses'), highlightExpr: `idx == ${tr('house')}`, markers: [marker('i − 1', tr('house'), PINK)],
        }),
        array('dp', 'dp', [-5.175, -0.9, 0], {
            from: tr('dp'), color: '#b69bea', highlightExpr: `idx == ${tr('read')} or (idx == ${tr('i')} and (${tr('line')} == 7 or ${tr('line')} == 3))`,
            markers: [marker('i', tr('i')), marker('i − 1', tr('read'), PINK, `${tr('line')} == 5`), marker('i − 2', tr('read'), PINK, `${tr('line')} == 6`)],
        }),
        label('skip', `concat('skip = ', ${tr('hasSkip')} == 1 ? ${tr('skip')} : '—')`, [-4, -3.6, 0]),
        label('take', `concat('take = ', ${tr('hasTake')} == 1 ? ${tr('take')} : '—')`, [-4, -3.6, 0]),
        // The cells the recurrence reads and writes, each wired to its cell and to the line that uses it (none before the loop).
        ...([['dp[i-1]', 'dp', 1, 5], ['dp[i-2]', 'dp', 2, 6], ['houses[i-1]', 'houses', 1, 6], ['dp[i]', 'dp', 0, 7]] as const).map(([text, arr, back, line]) => {
            const at = back ? `${tr('i')} - ${back}` : tr('i');
            const from = arr === 'dp' ? tr('dp') : inp('houses');
            return { ...label(`expr-${text.replace(/\W/g, '')}`, `${tr('i')} < 2 ? '${text}: —' : concat('${text} = ', arrayAt(${from}, ${at}))`, [3.2, -3.6, 0], [arr, `${tr('i')} < 2 ? -1 : ${at}`]),
                codeRef: { file: 'dynamic-programming', line } };
        }),
        // The answer: the last cell, returned on line 8; it fills in as the loop reaches it.
        ...((last: string) => [{ ...label('expr-dplast', `concat('dp[-1] = ', arrayAt(${tr('dp')}, ${last}))`, [3.2, -3.6, 0], ['dp', last]),
            codeRef: { file: 'dynamic-programming', line: 8 } }])(`arrayCount(${tr('dp')}) - 1`),
    ],
});


// ── 2D dynamic programming ──
(() => {
    const { a, b } = IN.lcs;
    const x0 = -3.4, y0 = 1.9, size = 1.0, rowY = (k: number) => +(y0 - k * size).toFixed(2);
    const i = tr('i'), j = tr('j'), line = tr('line');
    // One array per table row, untitled: b runs down the left beside them, its letter i − 1 level with row i.
    const rows = Array.from({ length: b.length + 1 }, (_, k) => array(`row${k}`, '', [x0, rowY(k), 0], {
        from: tr(`r${k}`), cellSize: size, fontSize: 14, color: '#b69bea', showIndices: false,
        highlightExpr: `${i} == ${k} and idx == ${j} and ${j} >= 1`,
        // The cells the recurrence reads: the diagonal on a match (line 6), above and left otherwise (line 8).
        colorExpr: `(${line} == 6 and ${i} - 1 == ${k} and idx == ${j} - 1) or (${line} == 8 and ((${i} - 1 == ${k} and idx == ${j}) or (${i} == ${k} and idx == ${j} - 1))) ? '${PINK}' : ''`,
    }));
    const inRow = (indexAt: (k: number) => string) => rows.map((_, k) => ({ object: `row${k}`, indexExpr: indexAt(k), pinned: true }));
    const vars: [number, number, number] = [6.2, 1.6, 0];
    pattern({
        prep: PREP['dp-2d'],
        id: 'dp-2d', title: 'Fill a table (2D dynamic programming)', file: 'lcs.py', source: LCS_SOURCE,
        runTitle: 'Longest common subsequence (lcs)',
        input: { a: [...a], b: [...b] }, trace: lcsTrace(a, b),
        sections: [
            section(LCS_SOURCE, 'lcs-table', 'Make a table of every pair of prefixes', 'def lcs(', 'dp = [[0] * (len(a) + 1)', {
                hint: 'One cell for each prefix of b with each prefix of a. An empty prefix shares nothing, so the first row and column stay 0.' }),
            section(LCS_SOURCE, 'lcs-fill', 'Fill it row by row', 'for i in range(1, len(b) + 1)', 'for j in range(1, len(a) + 1)', {
                hint: 'In this order, the cells above and to the left are always ready before the cell that needs them.' }),
            section(LCS_SOURCE, 'lcs-match', 'Same letter: extend the answer before both', 'if b[i - 1] == a[j - 1]', 'dp[i][j] = dp[i - 1][j - 1] + 1', {
                hint: 'When the last letters agree, they can end the common subsequence, so the rest comes from both prefixes without them.',
                prompt: 'Explain why a match reads the diagonal cell and adds one, and why it is safe to use the matching letters right away.' }),
            section(LCS_SOURCE, 'lcs-miss', 'Different letters: drop one, keep the better', 'else:', 'dp[i][j] = max(dp[i - 1][j], dp[i][j - 1])', {
                hint: 'The two last letters can\'t both end the subsequence, so at least one goes. Try each and keep the longer result.' }),
            section(LCS_SOURCE, 'lcs-answer', 'The corner holds the answer', 'return dp[-1][-1]', null, {
                hint: 'The last cell compares all of a with all of b.' }),
        ],
        annotations: [
            doc('lcs', '`lcs(a, b)` returns the length of the longest common subsequence of `a` and `b`: letters in the same order, not necessarily adjacent. O(len(a) · len(b)) time and space.'),
            doc('a', 'The first string. Its prefixes run across the table\'s columns.'),
            doc('b', 'The second string. Its prefixes run down the table\'s rows.'),
            doc('dp', '`dp[i][j]` is the length of the longest common subsequence of the first `i` letters of `b` and the first `j` letters of `a`.'),
            doc('i', 'How many letters of `b` are in play: the table\'s row.'),
            doc('j', 'How many letters of `a` are in play: the table\'s column.'),
            docExpr(LCS_SOURCE, 'dp = [[0] * (len(a) + 1)', 'for _ in range(len(b) + 1)', 'A new list for each row, so writing one row leaves the others alone. `[[0] * n] * m` would make every row the same list.'),
            docExpr(LCS_SOURCE, 'if b[i - 1] == a[j - 1]', 'b[i - 1] == a[j - 1]', 'The last letters of the two prefixes: `i` and `j` count letters, so the last ones sit at index `i - 1` and `j - 1`.'),
            docExpr(LCS_SOURCE, 'dp[i][j] = dp[i - 1][j - 1] + 1', 'dp[i - 1][j - 1]', 'The diagonal: both prefixes without their matching last letter. That pair adds 1 to it.'),
            docExpr(LCS_SOURCE, 'dp[i][j] = max(dp[i - 1][j], dp[i][j - 1])', 'dp[i - 1][j]', 'The cell above: drop the last letter of `b`.'),
            docExpr(LCS_SOURCE, 'dp[i][j] = max(dp[i - 1][j], dp[i][j - 1])', 'dp[i][j - 1]', 'The cell to the left: drop the last letter of `a`.'),
            docExpr(LCS_SOURCE, 'return dp[-1][-1]', 'dp[-1][-1]', 'The bottom-right corner: all of `b` against all of `a`.'),
            docBlock(LCS_SOURCE, 'for i in range(1, len(b) + 1)', 'dp[i][j] = max(dp[i - 1][j], dp[i][j - 1])', 'Each of the `len(a) · len(b)` cells is filled once from three neighbours: O(len(a) · len(b)), not the exponential number of subsequences.'),
        ],
        markdown: `# Fill a table (2D dynamic programming)

**Signal:** two sequences to align or compare (common subsequence, edit distance), or a grid walked right and down. The state needs two indices.

**Prep (the first two steps):** before the algorithm, two short runs with nothing to solve.

1. **The table's extra row and column** walks the cells: the table is one row and one column larger than the strings, and cell \`dp[i][j]\` is about \`b[i − 1]\` and \`a[j − 1]\`.
2. **Starting at 0, then fixed** runs the main code with both loops starting at 0: \`b[−1]\` and \`dp[−1]\` wrap round to the end, with no error and a wrong answer. It then runs the loops from 1.

Longest common subsequence: let \`dp[i][j]\` be the LCS length of the first i letters of b and the first j of a. Compare the last letters of the two prefixes:

$$dp[i][j] = \\begin{cases} dp[i-1][j-1] + 1 & b[i-1] = a[j-1] \\\\ \\max(dp[i-1][j],\; dp[i][j-1]) & \\text{otherwise} \\end{cases}$$

A match extends the best answer without both letters; otherwise one of the two letters is not used, so drop either and keep the better. Row 0 and column 0 are empty prefixes, 0. Every cell reads only cells above and to the left, so filling row by row works: O(m·n) time and space (O(n) if you keep two rows).

${MD_TAIL}

**Practice:** Longest Common Subsequence, Edit Distance, Unique Paths, Minimum Path Sum, Longest Palindromic Subsequence.`,
        prompt: 'Explain the 2D state and why each cell depends only on cells above and to the left. Ask the learner to predict each cell (match: diagonal + 1; else the max of above and left) before the player reveals it. On the two prep steps (the first two), stay on indices. On the first: the table has len(b) + 1 rows and len(a) + 1 columns, and cell dp[i][j] reads b[i - 1] and a[j - 1]; ask which letters a cell compares. On the second (starting at 0, then fixed): ask what b[-1] and dp[-1] mean in Python and why nothing crashes.',
        elements: [
            // a across the top, its letter j − 1 over table column j.
            array('a', 'a', [x0 + size, +(y0 + 1.25).toFixed(2), 0], {
                from: inp('a'), itemType: 'character', cellSize: size, fontSize: 14, showIndices: false,
                highlightExpr: `idx == ${j} - 1 and ${tr('match')} >= 0`,
                markers: [marker('j − 1', `${j} - 1`, GOLD, `${j} >= 1`)],
            }),
            array('b', 'b', [x0 - size - 0.25, rowY(1), 0], {
                from: inp('b'), itemType: 'character', cellSize: size, fontSize: 14, showIndices: false, labelSide: 'top',
                direction: [0, -1, 0], arraySpacing: size,
                highlightExpr: `idx == ${i} - 1 and ${tr('match')} >= 0`,
            }),
            ...rows,
            // The loop indexes, wired to the letters heading their row and column (b's i − 1, a's j − 1).
            { ...label('loop-i', `${i} < 1 ? 'i: —' : concat('i = ', ${i})`, vars), codeRef: { file: 'dp-2d', line: 3 },
                connectTo: { object: 'b', indexExpr: `${i} >= 1 ? ${i} - 1 : -1` } },
            { ...label('loop-j', `${j} < 1 ? 'j: —' : concat('j = ', ${j})`, vars), codeRef: { file: 'dp-2d', line: 4 },
                connectTo: { object: 'a', indexExpr: `${j} >= 1 ? ${j} - 1 : -1` } },
            { ...label('b-i', `${i} < 1 or ${tr('match')} < 0 ? 'b[i-1]: —' : concat('b[i-1] = ', ${tr('cb')})`, vars, ['b', `${i} < 1 or ${tr('match')} < 0 ? -1 : ${i} - 1`]), codeRef: { file: 'dp-2d', line: 5 } },
            { ...label('a-j', `${tr('match')} < 0 ? 'a[j-1]: —' : concat('a[j-1] = ', ${tr('ca')})`, vars, ['a', `${tr('match')} < 0 ? -1 : ${j} - 1`]), codeRef: { file: 'dp-2d', line: 5 } },
            // Line 5's condition, evaluated: glows on that line and wires to both letters it compares.
            { ...label('cond', `${tr('match')} < 0 ? 'b[i-1] == a[j-1]: —' : (${tr('match')} == 1 ? 'b[i-1] == a[j-1] → True' : 'b[i-1] == a[j-1] → False')`, vars, undefined, `${line} == 5`),
                connectTo: [{ object: 'b', indexExpr: `${tr('match')} < 0 ? -1 : ${i} - 1` }, { object: 'a', indexExpr: `${tr('match')} < 0 ? -1 : ${j} - 1` }],
                codeRef: { file: 'dp-2d', line: 5 } },
            { ...label('diag', `${tr('diag')} < 0 ? 'dp[i-1][j-1]: —' : concat('dp[i-1][j-1] = ', ${tr('diag')})`, vars, undefined, `${line} == 6`),
                connectTo: inRow(k => `${tr('diag')} >= 0 and ${i} - 1 == ${k} ? ${j} - 1 : -1`), codeRef: { file: 'dp-2d', line: 6 } },
            { ...label('up', `${tr('up')} < 0 ? 'dp[i-1][j]: —' : concat('dp[i-1][j] = ', ${tr('up')})`, vars, undefined, `${line} == 8`),
                connectTo: inRow(k => `${tr('up')} >= 0 and ${i} - 1 == ${k} ? ${j} : -1`), codeRef: { file: 'dp-2d', line: 8 } },
            { ...label('left', `${tr('left')} < 0 ? 'dp[i][j-1]: —' : concat('dp[i][j-1] = ', ${tr('left')})`, vars, undefined, `${line} == 8`),
                connectTo: inRow(k => `${tr('left')} >= 0 and ${i} == ${k} ? ${j} - 1 : -1`), codeRef: { file: 'dp-2d', line: 8 } },
            { ...label('cell', `${j} < 1 ? 'dp[i][j]: —' : concat('dp[i][j] = ', ${rows.map((_, k) => `(${i} == ${k} ? arrayAt(${tr(`r${k}`)}, ${j}) : 0)`).join(' + ')})`, vars),
                connectTo: inRow(k => `${j} >= 1 and ${i} == ${k} ? ${j} : -1`) },
            { ...label('answer', `concat('dp[-1][-1] = ', arrayAt(${tr(`r${b.length}`)}, ${a.length}))`, vars, [`row${b.length}`, String(a.length)]), codeRef: { file: 'dp-2d', line: 9 } },
        ],
    });
})();

// ── Monotonic queue ──
/**
 * The Structure diagram: the moment a big value arrives and clears the back of the deque. nums with the current
 * window bracketed; the deque of indices still candidates (front first, values never increasing), the ones the new
 * value pops marked; the window maxima so far, the new one at the end.
 */
const MONOTONIC_QUEUE_DIAGRAM = (() => {
    const {nums, k} = IN.monoQueue;
    // Run to the index that pops the most off the back (the first such): the deque as it stands when it arrives.
    let dq: number[] = [], out: number[] = [], best = {i: -1, pops: 0, before: [] as number[], out: [] as number[]};
    nums.forEach((x, i) => {
        const before = [...dq];
        let pops = 0;
        while (dq.length && nums[dq.at(-1)!]! <= x) { dq.pop();pops++; }
        dq.push(i);
        if (dq[0]! <= i - k) dq.shift();
        if (pops > best.pops) best = {i, pops, before, out: [...out]};
        if (i >= k - 1) out.push(nums[dq[0]!]!);
    });
    const {i, before} = best, x = nums[i]!;
    const popped = before.filter(j => nums[j]! <= x), stays = before.filter(j => nums[j]! > x);
    const maxima = [...best.out, i >= k - 1 ? (stays.length ? nums[stays[0]!]! : x) : null].filter((v): v is number => v !== null);
    const cell = (j: number) => `${j}: ${nums[j]}`;
    return {
        title: `max_sliding_window(nums, ${k}): a bigger value clears the back of the deque`,
        gap: 'lg',
        // Visual Cue: the input shows from the start; the deque and the maxima appear as the code builds them.
        given: ['nums'],
        items: [
            { kind: 'array', id: 'nums', label: 'nums', labelAt: 'left', items: nums },
            // Front first: indices still candidates for some window's max; their values never increase front to back.
            { kind: 'deque', id: 'dq', label: 'dq (index: value)', labelAt: 'left', items: before.map(j => ({
                id: `d${j}`, value: cell(j), ...(popped.includes(j) ? { tone: 'warn' } : {}) })) },
            { kind: 'array', id: 'out', label: 'out', labelAt: 'left', indices: false, items: maxima.map((v, n) => ({
                id: `o${n}`, value: v, ...(n === maxima.length - 1 ? { tone: 'good' } : {}) })) },
        ],
        pointers: [{ id: 'i', to: `nums.${i}`, label: `i = ${i}: x = ${x}`, side: 'top', tone: 'accent' }],
        ranges: i >= k - 1 ? [{ id: 'window', from: `nums.${i - k + 1}`, to: `nums.${i}`, label: `window of ${k}`, side: 'bottom', style: 'bracket', tone: 'info' }] : [],
        links: popped.length ? [{ id: 'pops', from: `nums.${i}`, to: popped.map(j => `dq.d${j}`), line: 'dotted', tone: 'warn', label: `${x} ≥ them: pop` }] : [],
        highlights: [{ targets: `nums.${i}`, tone: 'accent' }],
        // (A caption holds at most 160 characters.)
        caption: `${x} is at least ${popped.map(j => nums[j]).join(', ')}: they can never be a window's max again, so they pop. ${x} joins the back and is the max.`,
    };
})();
pattern({
    id: 'monotonic-queue', title: 'Max of every window (monotonic queue)', file: 'monotonic_queue.py', source: MONOTONIC_QUEUE_SOURCE, structure: MONOTONIC_QUEUE_DIAGRAM,
    runTitle: 'Max of every window of k (max_sliding_window)',
    input: { nums: IN.monoQueue.nums, k: IN.monoQueue.k }, trace: monotonicQueueTrace(IN.monoQueue.nums, IN.monoQueue.k),
    sections: [
        section(MONOTONIC_QUEUE_SOURCE, 'mq-setup', 'An empty deque of indices', 'def max_sliding_window(', 'dq, out = deque(), []', {
            hint: 'The deque will hold indices, not values: an index also says when it leaves the window.' }),
        section(MONOTONIC_QUEUE_SOURCE, 'mq-back', 'A new value evicts the smaller ones behind it', 'for i, x in enumerate', 'dq.append(i)', {
            hint: 'Pop from the back while the value there is no bigger than x: none of them can be a maximum while x is in the window.',
            prompt: 'Explain why a smaller value behind a newer, bigger one can never be a window maximum again.' }),
        section(MONOTONIC_QUEUE_SOURCE, 'mq-front', 'The front leaves once it slides out', 'if dq[0] <= i - k', 'dq.popleft()', {
            hint: 'The front is the oldest index kept; once it is k or more steps back it is outside the window.' }),
        section(MONOTONIC_QUEUE_SOURCE, 'mq-out', 'A full window reports its front', 'if i >= k - 1', 'out.append(nums[dq[0]])', {
            hint: 'From the k-th number on, every step closes a window; its maximum is the value at the front.' }),
        section(MONOTONIC_QUEUE_SOURCE, 'mq-done', 'One maximum per window', 'return out', null, {
            hint: 'Each index enters and leaves the deque at most once: O(n) for all windows.' }),
    ],
    annotations: [
        doc('max_sliding_window', '`max_sliding_window(nums, k)` returns the maximum of every window of `k` consecutive numbers. O(n).'),
        doc('nums', 'The numbers the window slides over.'),
        doc('k', 'The window size.'),
        doc('dq', 'Indices of the numbers that may still be a window maximum. Their values decrease from front to back; the front is the maximum.'),
        doc('out', 'The maximum of each full window, in order.'),
        doc('i', 'The index of the number entering the window.'),
        doc('x', 'The number entering the window, `nums[i]`.'),
        doc('deque', 'A double-ended queue: O(1) push and pop at both ends.'),
        docExpr(MONOTONIC_QUEUE_SOURCE, 'while dq and', 'nums[dq[-1]] <= x', 'The value at the back is no bigger than the newcomer: it can never be a maximum again.'),
        docBlock(MONOTONIC_QUEUE_SOURCE, 'while dq and', 'dq.pop()', 'Every index is popped at most once in the whole run, so all these pops together cost O(n).'),
        docExpr(MONOTONIC_QUEUE_SOURCE, 'if dq[0] <= i - k', 'i - k', 'The last index that has slid out: the window is now `i - k + 1 .. i`.'),
        docExpr(MONOTONIC_QUEUE_SOURCE, 'if dq[0] <= i - k', 'dq[0] <= i - k', 'The front index is outside the window, so it is dropped.'),
        docExpr(MONOTONIC_QUEUE_SOURCE, 'if i >= k - 1', 'i >= k - 1', 'The window is full: it holds `k` numbers.'),
        docExpr(MONOTONIC_QUEUE_SOURCE, 'out.append(nums[dq[0]])', 'nums[dq[0]]', 'The value at the front: the maximum of this window.'),
    ],
    markdown: `# Max of every window (monotonic queue)

**Signal:** the maximum (or minimum) of every window of size k, or "the best value within the last k steps".

Keep a **deque of indices** whose values decrease from front to back. A new value first evicts every smaller value from the back: those can never be a maximum while the new one is in the window. The front is then the window maximum, once indices that slid out of the window are dropped from the front.

Each index enters and leaves the deque at most once, so all windows cost O(n) instead of O(n·k). It is the monotonic stack's idea with an exit at both ends. Window size here: **${IN.monoQueue.k}**.

${MD_TAIL}

**Practice:** Sliding Window Maximum, Shortest Subarray with Sum at Least K, Constrained Subsequence Sum.`,
    prompt: 'Explain why smaller values behind a new value can be discarded, and why the front is the maximum. Ask the learner to predict which indices the next value evicts.',
    elements: [
        array('nums', 'nums', [-4.5, 2.3, 0], {
            from: inp('nums'), highlightExpr: `idx >= ${tr('left')} and idx <= ${tr('i')}`,
            markers: [marker('i', tr('i')), marker('dq[0]', tr('front'), PINK)],
        }),
        // Each deque cell holds an index into nums: link it to the value it names.
        array('deque', 'deque', [-4.5, -0.2, 0], { from: tr('dq'), color: BLUE, showIndices: false, connectTo: { object: 'nums', indexExpr: 'value', pinned: true } }),
        array('out', 'out', [-4.5, -2.4, 0], { from: tr('out'), color: '#b69bea' }),
        // Vars, wired to the cell they name; and each condition as a row that glows on its line and wires to what it reads.
        { ...label('i', unset('i'), [5, -3.9, 0]), connectTo: { object: 'nums', indexExpr: tr('i'), pinned: true } },
        { ...label('x', `concat('x = ', ${tr('i')} < 0 ? 'unset' : ${tr('x')})`, [5, -3.9, 0]), connectTo: { object: 'nums', indexExpr: tr('i'), pinned: true } },
        label('k', `concat('k = ', ${inp('k')})`, [5, -3.9, 0]),
        // The deque's front: the index of the window maximum, checked against i - k on line 9 (none while empty).
        { ...label('dq-front', `arrayCount(${tr('dq')}) == 0 ? 'dq[0]: —' : concat('dq[0] = ', arrayAt(${tr('dq')}, 0))`, [5, -3.9, 0]),
            connectTo: { object: 'nums', indexExpr: `arrayCount(${tr('dq')}) == 0 ? -1 : arrayAt(${tr('dq')}, 0)` }, codeRef: { file: 'monotonic-queue', line: 9 } },
        // The window maximum: the value at the deque's front, appended to out on line 12 (none while empty).
        { ...label('dq-front-value', `arrayCount(${tr('dq')}) == 0 ? 'nums[dq[0]]: —' : concat('nums[dq[0]] = ', arrayAt(${inp('nums')}, arrayAt(${tr('dq')}, 0)))`, [5, -3.9, 0]),
            connectTo: { object: 'nums', indexExpr: `arrayCount(${tr('dq')}) == 0 ? -1 : arrayAt(${tr('dq')}, 0)` }, codeRef: { file: 'monotonic-queue', line: 12 } },
        // What the while condition compares with x: the value at the deque's back (none while it is empty).
        ...((back: string) => [{ ...label('dq-back', `arrayCount(${tr('dq')}) == 0 ? 'nums[dq[-1]]: —' : concat('nums[dq[-1]] = ', arrayAt(${inp('nums')}, ${back}))`, [5, -3.9, 0]),
            connectTo: { object: 'nums', indexExpr: `arrayCount(${tr('dq')}) == 0 ? -1 : ${back}` }, codeRef: { file: 'monotonic-queue', line: 6 } }])(`arrayAt(${tr('dq')}, arrayCount(${tr('dq')}) - 1)`),
        { ...label('cond-w', tr('cond_w'), [4.5, -1.3, 0], undefined, `${tr('line')} == 6`), codeRef: { file: 'monotonic-queue', line: 6 },
          connectTo: [
            { object: 'nums', indexExpr: `${tr('line')} == 6 ? ${tr('back')} : -1`, pinned: true },
            { object: 'nums', indexExpr: `${tr('line')} == 6 and ${tr('back')} >= 0 ? ${tr('i')} : -1`, pinned: true },
          ] },
        { ...label('cond-e', tr('cond_e'), [4.5, -1.3, 0], undefined, `${tr('line')} == 9`), codeRef: { file: 'monotonic-queue', line: 9 },
          connectTo: { object: 'deque', indexExpr: `${tr('line')} == 9 ? 0 : -1`, pinned: true } },
        { ...label('cond-f', tr('cond_f'), [4.5, -1.3, 0], undefined, `${tr('line')} == 11`), codeRef: { file: 'monotonic-queue', line: 11 } },
    ],
});

// ── Greedy ──
// Before the run, its one decision: standing on i, are we stuck, and if not how far does reach go now.
const GREEDY_STEPS = (() => {
    const S = PREP_NEW_REACH_SOURCE, pr = prepColumn('new-reach'), text = prepText(pr);
    // Three moments on the scene's own array, one for each outcome: pushed, kept, stuck.
    const calls: [number, number][] = [[0, 0], [3, 2], [3, 4]];
    return [prepStep('greedy', {
        id: 'new-reach', title: 'stuck, or a farther reach', description: 'Standing on index i with the reach so far: past reach is stuck. Otherwise a jump from i lands at i + nums[i], and reach becomes the farther of the two.',
        file: 'new_reach.py', source: S, trace: prepNewReachTrace(IN.greedy.nums, calls), structure: GREEDY_DIAGRAMS.newReach,
        sections: [
            section(S, 'pg-stuck', 'Past reach: stuck', 'def new_reach(', 'return None', { hint: 'If i is beyond reach, no jump so far lands on it.' }),
            section(S, 'pg-land', 'Where a jump from i lands', 'land = i + nums[i]', null, { hint: 'The index plus its longest jump.' }),
            section(S, 'pg-max', 'Keep the farther one', 'return max(reach, land)', null, { hint: 'The farther of the old reach and the landing index.' }),
        ],
        annotations: [
            doc('new_reach', '`new_reach(nums, reach, i)` makes ONE decision, standing on index `i`: `None` when `i` cannot be reached, otherwise the reach after a jump from `i` is counted. The main code makes this decision for every index.'),
            doc('nums', '`nums[i]`: the longest jump allowed from index i.'),
            doc('reach', 'The farthest index known to be reachable before this call.'),
            doc('i', 'The index being stood on.'),
            doc('land', 'The farthest index a jump from `i` lands on.'),
            docExpr(S, 'if i > reach', 'i > reach', 'No jump so far lands on `i`: there is a gap before it.'),
            docExpr(S, 'return max(reach, land)', 'max(reach, land)', 'The farther of the two. `max`, not `land` alone: a short jump must not pull the reach back.'),
        ],
        elements: [
            // Lit: every index within reach. Teal: where a jump from i lands. Red: the index that cannot be reached.
            array('nums', 'nums', [-4.5, 1.2, 0], { from: pr('nums'),
                highlightExpr: `idx <= ${pr('now')}`,
                colorExpr: `${pr('pick')} == 3 and idx == ${pr('i')} ? '${PREP_RED}' : (${pr('land')} >= 0 and idx == ${pr('land')} ? '${TEAL}' : '')`,
                markers: [marker('i', pr('i')), marker('reach', pr('now'), PINK), marker('land', pr('land'), TEAL, `${pr('land')} >= 0`)] }),
            text('call', [-4, -2.6, 0]),
            { ...text('reach', [-4, -2.6, 0]), connectTo: { object: 'nums', indexExpr: pr('reach') } },
            { ...text('i', [-4, -2.6, 0]), connectTo: { object: 'nums', indexExpr: pr('i') } },
            { ...text('land', [4, -2.6, 0]), connectTo: { object: 'nums', indexExpr: pr('land') } },
            text('out', [4, -2.6, 0], `${pr('pick')} > 0`),
        ],
    })];
})();
// After the run, the same reach answering a second question: the fewest jumps (Jump Game II).
const MIN_JUMPS_STEP = (() => {
    const S = MIN_JUMPS_SOURCE, pr = prepColumn('min-jumps'), text = prepText(pr);
    return prepStep('greedy', {
        kind: 'step', id: 'min-jumps', title: 'Fewest jumps (Jump Game II)', description: 'The same reach, on an array where the end can be reached: count a jump each time the walk uses up the range the jumps so far can land in.',
        file: 'min_jumps.py', source: S, trace: minJumpsTrace(IN.greedy.reachable), structure: GREEDY_DIAGRAMS.minJumps,
        sections: [
            section(S, 'mj-start', 'Start: no jumps, the range is index 0', 'def min_jumps(', 'reach = 0', { hint: 'jumps counts; end closes the range the jumps so far land in; reach is where one more jump could land.' }),
            section(S, 'mj-reach', 'Walk, pushing the reach', 'for i in range(', 'reach = max(reach, i + nums[i])', { hint: 'Every index but the last; reach is pushed as in can_jump.' }),
            section(S, 'mj-jump', 'End of the range: one more jump', 'if i == end', 'end = reach', { hint: 'At the last index of the range, count a jump and move the end to reach.',
                prompt: 'Explain why a jump is counted only at the end of the range, and why it does not matter which index the jump leaves from.' }),
            section(S, 'mj-done', 'The count', 'return jumps', null, { hint: 'Return the number of jumps.' }),
        ],
        annotations: [
            doc('min_jumps', '`min_jumps(nums)` is Jump Game II: the fewest jumps from index 0 to the last index, on an array where it can be reached. O(n).'),
            doc('nums', '`nums[i]`: the longest jump allowed from index i.'),
            doc('jumps', 'The number of jumps counted so far.'),
            doc('end', 'The last index that `jumps` jumps can land on.'),
            doc('reach', 'The farthest index that `jumps + 1` jumps can land on, from the indices seen so far.'),
            doc('i', 'The index being stood on.'),
            docExpr(S, 'for i in range(len(nums) - 1)', 'len(nums) - 1', 'The last index is left out: standing on it needs no further jump. Including it would count one jump too many when `end` is the last index.'),
            docExpr(S, 'if i == end', 'i == end', 'The walk is at the last index the jumps so far can land on. Going on needs one more jump.'),
        ],
        elements: [
            // Lit: every index the jumps so far land on. Gold: the range of the latest jump.
            array('nums', 'nums', [-5, 1.2, 0], { from: pr('nums'),
                highlightExpr: `idx <= ${pr('end')}`,
                colorExpr: `idx >= ${pr('start')} and idx <= ${pr('end')} ? '${GOLD}' : ''`,
                markers: [marker('i', pr('i'), GOLD, `${pr('i')} >= 0`), marker('end', pr('end'), TEAL), marker('reach', pr('reach'), PINK)] }),
            { ...text('i', [-4.5, -2.6, 0]), connectTo: { object: 'nums', indexExpr: pr('i') } },
            { ...text('reach', [-4.5, -2.6, 0]), connectTo: { object: 'nums', indexExpr: pr('reach') } },
            { ...text('end', [-4.5, -2.6, 0]), connectTo: { object: 'nums', indexExpr: pr('end') } },
            text('cmp', [4, -2.6, 0]),
            text('jumps', [4, -2.6, 0]),
        ],
    });
})();
pattern({
    prep: GREEDY_STEPS, after: [MIN_JUMPS_STEP],
    id: 'greedy', title: 'Take the best step now (greedy)', file: 'greedy.py', source: GREEDY_SOURCE, structure: GREEDY_DIAGRAMS.canJump,
    input: { nums: IN.greedy.nums }, trace: greedyTrace(IN.greedy.nums),
    sections: [
        section(GREEDY_SOURCE, 'gr-start', 'Start: only index 0 is reachable', 'def can_jump(', 'reach = 0', {
            hint: 'reach is the farthest index known to be reachable.' }),
        section(GREEDY_SOURCE, 'gr-stuck', 'An index past reach: stuck', 'for i, jump in', 'return False', {
            hint: 'If i is beyond reach, no earlier jump gets here, so the end can never be reached.' }),
        section(GREEDY_SOURCE, 'gr-reach', 'Push the reach as far as it goes', 'reach = max(reach, i + jump)', 'return True', {
            hint: 'From i you can land anywhere up to i + jump: keep the farthest. Every index was reachable, so the end is too.',
            prompt: 'Explain why tracking only the farthest reachable index is enough, with no need to try each jump length (the greedy choice).' }),
    ],
    annotations: [
        doc('can_jump', '`can_jump(nums)` says whether you can get from index 0 to the last index, where `nums[i]` is the longest jump from i. O(n).'),
        doc('nums', '`nums[i]`: the farthest you can jump from index i.'),
        doc('reach', 'The farthest index reachable using the indices seen so far.'),
        doc('i', 'The index being stood on.'),
        doc('jump', 'The longest jump from index i: `nums[i]`.'),
        docExpr(GREEDY_SOURCE, 'if i > reach', 'i > reach', 'No jump so far lands on i: there is a gap.'),
        docExpr(GREEDY_SOURCE, 'reach = max(reach, i + jump)', 'i + jump', 'The farthest index a jump from i can land on.'),
    ],
    markdown: `# Take the best step now (greedy)

**Signal:** a sequence of choices where the locally best choice never hurts later ones, often "can you reach…", "minimum number of…", or scheduling.

**Before the algorithm (the first step), Prep: stuck, or a farther reach** makes its one decision in three separate calls on this array: an index past reach is stuck; otherwise a jump from it lands at \`i + nums[i]\`, and reach becomes the farther of the two.

**After the algorithm (the last step), Fewest jumps (Jump Game II)** asks a second question of the same reach, on **${list(IN.greedy.reachable)}**, where the end can be reached: how few jumps get there. It counts a jump each time the walk uses up the range the jumps so far can land in.

Jump Game I: each value is the longest jump allowed from that index. Instead of exploring every path, keep one number, **reach**: the farthest index any path found so far can get to. Walking left to right, every index up to reach is reachable (gold), and each one may push reach farther. If the walk ever steps past reach, the rest is cut off.

A greedy solution needs an argument for why the local choice is safe; here, any index within reach is as good as any other for extending it. O(n) time, O(1) space.

${MD_TAIL}

**Practice:** Jump Game, Jump Game II, Gas Station, Non-overlapping Intervals.`,
    prompt: 'Explain why tracking only the farthest reach is enough, and why greedy needs a safety argument. Ask the learner to predict whether the walk will get stuck before it does. On the prep step (stuck, or a farther reach), each call is one decision: ask whether i is within reach, where a jump from i lands, and whether that moves reach, before the code answers. On the last step (fewest jumps, Jump Game II), the end can be reached and the question is how few jumps: ask the learner which indices the jumps so far can land on, and whether a jump is counted at this index, before the code answers.',
    elements: [
        array('nums', 'nums', [-4.5, 1.2, 0], {
            from: inp('nums'), highlightExpr: `idx <= ${tr('reach')}`,
            markers: [marker('i', tr('i')), marker('reach', tr('reach'), PINK)],
        }),
        label('i', unset('i'), [-4, -2.6, 0], ['nums', tr('i')]),
        label('reach', `concat('reach = ', ${tr('reach')})`, [-4, -2.6, 0], ['nums', tr('reach')]),
        label('verdict', `concat('can reach end = ', ${tr('ok')} < 0 ? '?' : (${tr('ok')} == 1 ? 'True' : 'False'))`, [4, -2.6, 0]),
    ],
});

// The run is named for its problem, beside the last step's Jump Game II.
Object.assign((scenes.at(-1)!.steps as Json[]).find(step => step.id === 'run')!, { title: 'Can you reach the end (Jump Game I)', description: 'Walk the array once, keeping the farthest index that can be reached: an index past it means stuck.' });

// ── Bit manipulation ──
/**
 * single_number.py's Structure diagram: each number's bits in a grid (one row a number, one column a bit, most
 * significant first), the count of 1s under each column and the result's bits: a pair's 1s cancel in pairs, so only the
 * columns with an odd count are left in result. The numbers that appear twice are muted; the single one is lit.
 */
const BITS_DIAGRAM = (() => {
    const nums = IN.bits.nums, width = Math.max(1, ...nums.map(x => x.toString(2).length));
    const bits = (x: number) => Array.from({ length: width }, (_, b) => (x >> (width - 1 - b)) & 1);
    const result = nums.reduce((a, b) => a ^ b, 0);
    const twice = new Set(nums.filter((x, i) => nums.indexOf(x) !== i));
    const ones = Array.from({ length: width }, (_, b) => nums.reduce((t, x) => t + bits(x)[b]!, 0));
    return {
        title: 'single_number(nums): pairs cancel, one is left',
        gap: 'lg',
        // One grid, the numbers as its row labels (nums is not drawn again above it), the result beside it.
        layout: 'row',
        items: [
            { kind: 'matrix', id: 'bits', label: 'nums, in bits',
                rows: [...nums.map(x => bits(x).map(b => ({ value: b, ...(b ? { tone: twice.has(x) ? 'muted' : 'good' } : {}) }))),
                    ones.map(c => ({ value: c, tone: c % 2 ? 'good' : 'muted' })),
                    bits(result).map(b => ({ value: b, ...(b ? { tone: 'good' } : {}) }))],
                rowLabels: [...nums.map(String), 'how many 1s', 'result'],
                colLabels: Array.from({ length: width }, (_, b) => String(1 << (width - 1 - b))) },
            { kind: 'value', id: 'result', label: 'result', tex: String.raw`${nums.join(' \\oplus ')} = ${result}`, tone: 'good' },
        ],
        caption: `x ^ x = 0 and x ^ 0 = x: a pair's 1s cancel, so a column with an even count of 1s ends at 0. Only ${result}'s bits are left.`,
    };
})();
pattern({
    id: 'bit-manipulation', title: 'Flip bits (bit manipulation)', file: 'single_number.py', source: BITS_SOURCE, structure: BITS_DIAGRAM,
    runTitle: 'The number that appears once (single_number)',
    input: { nums: IN.bits.nums }, trace: bitsTrace(IN.bits.nums),
    sections: [
        section(BITS_SOURCE, 'bt-start', 'Start from 0', 'def single_number(', 'result = 0', {
            hint: 'x ^ 0 is x: 0 changes nothing.' }),
        section(BITS_SOURCE, 'bt-xor', 'XOR every number in', 'for x in nums', 'result ^= x', {
            hint: 'A number XORed in twice cancels out (x ^ x = 0), so only the one that appears once is left.',
            prompt: 'Explain why XOR-ing all the numbers leaves the single one, using x ^ x = 0, x ^ 0 = x, and that the order does not matter.' }),
        section(BITS_SOURCE, 'bt-done', 'What is left is the single number', 'return result', null, {
            hint: 'O(n) time, O(1) space: no set needed.' }),
    ],
    annotations: [
        doc('single_number', '`single_number(nums)` returns the one number that appears once when every other appears twice. O(n) time, O(1) space.'),
        doc('nums', 'The input: every number twice, except one.'),
        doc('result', 'The XOR of the numbers so far: the pairs cancel, leaving the unmatched ones.'),
        doc('x', 'The number being XORed in.'),
        docExpr(BITS_SOURCE, 'result ^= x', '^=', 'XOR: a bit is 1 when the two bits differ. Twice the same x flips the same bits back.'),
    ],
    markdown: `# Flip bits (bit manipulation)

**Signal:** "appears once / twice", parity, subsets as bitmasks, powers of two, or an O(1)-space requirement on integers.

XOR has two facts that do all the work: \`a ^ a = 0\` and \`a ^ 0 = a\`, and it does not care about order. XOR every number together and each pair cancels, leaving the number that appears once. Watch the result's bits: each step flips exactly the bits where x has a 1 (gold).

Other everyday tricks: \`x & (x − 1)\` clears the lowest set bit, \`x & −x\` isolates it, and the bits of a counter from 0 to 2ⁿ − 1 enumerate every subset.

${MD_TAIL}

**Practice:** Single Number, Number of 1 Bits, Counting Bits, Missing Number, Subsets (as bitmasks).`,
    prompt: 'Explain XOR cancellation bit by bit. Ask the learner to predict the result bits before each step.',
    elements: [
        array('nums', 'nums', [-4.5, 2.5, 0], { from: inp('nums'), highlightExpr: `idx == ${tr('k')}`, markers: [marker('k', tr('k'))] }),
        // A worked XOR: result before, then x, then result; on line 4 the bits x flipped glow in the result row.
        array('before-bits', 'result before', [-2, 0.9, 0], { from: tr('bBits'), color: '#b69bea', showIndices: false }),
        array('x-bits', 'x', [-2, -0.05, 0], { from: tr('xBits'), showIndices: false, highlightExpr: 'value == 1' }),
        array('result-bits', 'result', [-2, -1.0, 0], { from: tr('rBits'), color: '#b69bea', showIndices: false,
            highlightExpr: `${tr('line')} == 4 and arrayAt(${tr('xBits')}, idx) == 1` }),
        label('x', `concat('x = ', ${tr('k')} < 0 ? 'unset' : ${tr('x')})`, [4, -0.4, 0], ['nums', tr('k')]),
        label('result', `concat('result = ', ${tr('result')})`, [4, -0.4, 0]),
    ],
});

// ── String matching ──
/**
 * kmp.py's Structure diagram, one frame per function (Visual Cue shows the one being typed). build_lps: the pattern and
 * its lps table, with the prefix that is also a suffix lit for the last entry above 0. kmp_search: the text against the
 * pattern at its first match, then at the alignment lps lets it jump to, the letters it keeps lit: no restart.
 */
const KMP_DIAGRAM = (() => {
    const { text, pattern: p } = IN.kmp, m = p.length;
    const lps = [...p].map(() => 0);
    for (let i = 1, k = 0; i < m; i++) { while (k && p[i] !== p[k]) k = lps[k - 1]!;if (p[i] === p[k]) k++;lps[i] = k; }
    const li = lps.reduce((best, v, i) => (v > 0 ? i : best), -1), lv = lps[li] ?? 0;
    const hit = text.indexOf(p), keep = lps[m - 1]!, next = hit + m - keep, cols = Math.min(text.length, next + m);
    const row = (start: number, tone: (j: number) => string) => Array.from({ length: cols }, (_, c) => {
        const j = c - start;
        return j >= 0 && j < m ? { value: p[j]!, tone: tone(j) } : '';
    });
    return {
        title: `kmp_search("${text}", "${p}")`,
        gap: 'lg',
        // Visual Cue: the inputs, the pattern and the text's row, show from the start.
        given: ['pattern', 'align.0'],
        items: [
            { kind: 'group', id: 'build_lps', function: 'build_lps', frame: true, title: `build_lps("${p}")`, layout: 'column', align: 'start', gap: 'sm', items: [
                { kind: 'array', id: 'pattern', label: 'p', labelAt: 'left', items: [...p] },
                { kind: 'array', id: 'lps', label: 'lps', labelAt: 'left', items: lps, indices: false },
                ...(li >= 0 ? [{ kind: 'value', id: 'lps_why', label: `lps[${li}] = ${lv}`, value: `"${p.slice(0, lv)}" starts and ends "${p.slice(0, li + 1)}"`, tone: 'good' }] : []),
            ] },
            { kind: 'group', id: 'kmp_search', function: 'kmp_search', frame: true, title: `kmp_search(text, "${p}")`, layout: 'column', align: 'start', gap: 'sm', items: [
                { kind: 'matrix', id: 'align', rowLabels: ['text', `p at ${hit}`, `p at ${next}`], colLabels: Array.from({ length: cols }, (_, c) => String(c)),
                    rows: [[...text.slice(0, cols)], row(hit, () => 'good'), row(next, j => (j < keep ? 'accent' : 'muted'))] },
                { kind: 'value', id: 'jump', label: `a match at ${hit}: k = lps[${m - 1}]`, value: keep, tone: 'accent' },
            ] },
        ],
        ...(li >= 0 ? { ranges: [
            // Boxed without words: the value under lps says which is which, and labels above would cross the frame's title.
            { id: 'prefix', from: 'pattern.0', to: `pattern.${lv - 1}`, style: 'box', tone: 'good' },
            { id: 'suffix', from: `pattern.${li - lv + 1}`, to: `pattern.${li}`, style: 'box', tone: 'good' },
        ] } : {}),
        caption: `After a match, the last ${keep} letter${keep === 1 ? '' : 's'} already match the pattern's start (lps), so the search goes on from k = ${keep}: the text is never read twice. O(n + m).`,
    };
})();
/**
 * KMP's prep steps, on the scene's own pattern: what lps[i] means (the longest border of a prefix, found the slow way),
 * and the one move on a mismatch (keep the longest border of what matched). Their Structure diagrams draw one moment.
 */
const KMP_STEPS = (() => {
    const p = IN.kmp.pattern, lps = lpsOf(p), CH = { itemType: 'character', cellSize: 1.35, fontSize: 18, indexFontSize: 10 };
    // The prefixes asked about: the scene's pattern's, from two letters on (one letter has no proper border).
    const prefixes = Array.from({ length: p.length - 1 }, (_, n) => n + 1);
    const lastI = prefixes.at(-1)!, lastLen = lps[lastI]!;
    const border = (() => {
        const S = PREP_BORDER_SOURCE, pr = prepColumn('longest-border'), text = prepText(pr);
        return prepStep('string-matching', {
            id: 'longest-border', title: 'a border, the slow way', description: `What lps[i] means: the longest proper prefix of p[0..i] that is also its suffix, found by trying every length, for each prefix of "${p}".`,
            file: 'longest_border.py', source: S, trace: prepBorderTrace(p, prefixes),
            structure: {
                title: `longest_border("${p}", ${lastI}): the same letters at both ends`,
                given: ['p'],
                items: [
                    { kind: 'array', id: 'p', label: 'p', labelAt: 'left', items: [...p] },
                    { kind: 'array', id: 'lps', label: 'lps', labelAt: 'left', indices: false, items: lps.map((n, i) => ({ id: `l${i}`, value: n, ...(i === lastI ? { tone: 'good' } : {}) })) },
                ],
                ranges: lastLen ? [
                    { id: 'start', from: 'p.0', to: `p.${lastLen - 1}`, label: 'start', side: 'top', style: 'box', tone: 'good' },
                    { id: 'end', from: `p.${lastI - lastLen + 1}`, to: `p.${lastI}`, label: 'end', side: 'top', style: 'box', tone: 'good' },
                ] : [],
                caption: `"${p.slice(0, lastLen)}" starts and ends "${p.slice(0, lastI + 1)}", and no longer one does: lps[${lastI}] = ${lastLen}. A border is never the whole prefix.`,
            },
            sections: [
                section(S, 'kb-prefix', 'The prefix asked about', 'def longest_border(', 'prefix = p[:i + 1]', { hint: 'The prefix p[0..i]: its border is what lps[i] stores.' }),
                section(S, 'kb-try', 'Try each length, longest first', 'for length in range', 'return length  #', {
                    hint: 'Compare the first and last length letters; the first length where they agree is the longest border.',
                    prompt: 'Explain what a border is, why it must be shorter than the prefix, and why trying lengths from the longest down finds the longest.' }),
                section(S, 'kb-none', 'No border', 'return 0', null, { hint: 'No length works: lps[i] is 0.' }),
            ],
            annotations: [
                doc('longest_border', '`longest_border(p, i)` returns the length of the longest proper prefix of `p[0..i]` that is also its suffix: `lps[i]`. The slow way, O(i²); `build_lps` finds every entry in one pass.'),
                doc('p', 'The pattern.'), doc('i', 'The last index of the prefix asked about.'),
                doc('prefix', 'The prefix `p[0..i]`.'), doc('length', 'The border length being tried, from the longest proper one down.'),
                doc('start', 'The prefix\'s first `length` letters.'), doc('end', 'The prefix\'s last `length` letters.'),
                docExpr(S, 'for length in range(i, 0, -1)', 'range(i, 0, -1)', '`i, i − 1, …, 1`: the prefix has `i + 1` letters, so `i` is the longest PROPER length; 0 is left out.'),
                docExpr(S, 'end = prefix[-length:]', 'prefix[-length:]', 'A negative start counts from the end: the last `length` letters.'),
            ],
            elements: [
                // Gold: the prefix's start being tried; blue: its end (gold where they overlap).
                array('pattern', 'p', [-3.5, 2.6, 0], { from: inp('pattern'), ...CH, highlightExpr: `idx <= ${pr('i')}`,
                    colorExpr: `idx > ${pr('i')} ? '#4a5560' : (${pr('len')} > 0 and idx < ${pr('len')} ? '${GOLD}' : (${pr('len')} > 0 and idx > ${pr('i')} - ${pr('len')} ? '${BLUE}' : ''))`,
                    markers: [marker('i', pr('i'), PINK, `${pr('i')} >= 0`)] }),
                text('call', [-4, -3.0, 0]), text('prefix', [-4, -3.0, 0]),
                text('start', [3.2, -3.0, 0], `${pr('ok')} == 1`), text('end', [3.2, -3.0, 0], `${pr('ok')} == 1`), text('result', [3.2, -3.0, 0]),
            ],
        });
    })();
    // Two situations from the search, on this pattern: a match that keeps its border and goes on, and one that keeps nothing.
    const situations = [{ k: 2, ch: p[1]! }, { k: 2, ch: 'c' }];
    const keep = (() => {
        const S = PREP_KEEP_SOURCE, pr = prepColumn('keep-on-mismatch'), text = prepText(pr);
        const { k, ch } = situations[0]!, kept = lps[k - 1]!;
        return prepStep('string-matching', {
            id: 'keep-on-mismatch', title: 'keep the border on a mismatch', description: 'KMP\'s one move when the next text letter does not continue the match: fall back along the borders (lps), never back in the text.',
            file: 'keep_on_mismatch.py', source: S, trace: prepKeepTrace(p, situations),
            structure: {
                title: `keep_on_mismatch(p, lps, ${k}, '${ch}'): fall back to the border`,
                given: ['p', 'lps'],
                items: [
                    { kind: 'array', id: 'p', label: 'p', labelAt: 'left', items: [...p].map((c, i) => ({ id: `p${i}`, value: c, ...(i < k ? { tone: 'muted' } : {}) })) },
                    { kind: 'array', id: 'lps', label: 'lps', labelAt: 'left', indices: false, items: lps.map((n, i) => ({ id: `l${i}`, value: n, ...(i === k - 1 ? { tone: 'accent' } : {}) })) },
                    { kind: 'value', id: 'next', label: 'ch', value: `'${ch}'`, tone: 'accent' },
                ],
                pointers: [{ id: 'k', to: `p.p${k}`, label: `p[${k}] = '${p[k]}' ≠ '${ch}'`, side: 'top', tone: 'bad' }, { id: 'kept', to: `p.p${kept}`, label: `then p[${kept}] = '${p[kept]}'`, side: 'bottom', tone: 'good' }],
                links: [{ id: 'fall', from: `lps.l${k - 1}`, to: `p.p${kept}`, line: 'dotted', tone: 'accent', label: `k = lps[${k - 1}] = ${kept}` }],
                caption: `"${p.slice(0, k)}" matched but '${ch}' ≠ p[${k}]: keep its border "${p.slice(0, kept)}" (k = ${kept}) and compare '${ch}' with p[${kept}]. The text is not read again.`,
            },
            sections: [
                section(S, 'kk-fall', 'Fall back along the borders', 'def keep_on_mismatch(', 'k = lps[k - 1]', {
                    hint: 'While ch does not continue p[0..k−1], keep only its longest border: k = lps[k − 1].',
                    prompt: 'Explain why, when ch does not continue the match, k can fall back to lps[k − 1] without re-reading the text, and why no length in between can work.' }),
                section(S, 'kk-grow', 'Extend if it fits', 'if ch == p[k]', 'return k', { hint: 'If ch continues the (shorter) match, it grows by one.' }),
            ],
            annotations: [
                doc('keep_on_mismatch', '`keep_on_mismatch(p, lps, k, ch)` makes KMP\'s move for ONE text letter: with `p[0..k−1]` matched just before `ch`, the new matched length. The search makes this move at every letter.'),
                doc('p', 'The pattern.'), doc('lps', '`lps[i]`: the longest border of `p[0..i]` (from build_lps).'),
                doc('k', 'How many letters of `p` match the text just before `ch`.'), doc('ch', 'The next text letter.'),
                docExpr(S, 'k = lps[k - 1]', 'lps[k - 1]', 'The longest border of what matched, `p[0..k−1]`: the longest shorter match that still ends right here.'),
            ],
            elements: [
                array('pattern', 'p', [-3.5, 2.6, 0], { from: inp('pattern'), ...CH, highlightExpr: `idx == ${pr('cmp')}`,
                    colorExpr: `idx < ${pr('k')} ? '${GOLD}' : ''`, markers: [marker('k', pr('k'), PINK)] }),
                array('lps', 'lps', [-3.5, 0.9, 0], { from: pr('lps'), cellSize: 1.35, fontSize: 16, color: '#b69bea', showIndices: false,
                    highlightExpr: `idx == ${pr('k')} - 1` }),
                text('call', [-4, -3.0, 0]), text('k', [-4, -3.0, 0]), text('ch', [-4, -3.0, 0]),
                text('cmp', [3.2, -3.0, 0], `${pr('ok')} == 1`), text('result', [3.2, -3.0, 0]),
            ],
        });
    })();
    return [border, keep];
})();
pattern({
    prep: KMP_STEPS,
    id: 'string-matching', title: 'Find a word fast (KMP string matching)', file: 'kmp.py', source: KMP_SOURCE, structure: KMP_DIAGRAM,
    runTitle: 'Find a pattern in a text (build_lps, kmp_search)',
    input: { text: [...IN.kmp.text], pattern: [...IN.kmp.pattern] }, trace: kmpTrace(IN.kmp.text, IN.kmp.pattern),
    // The code calls the pattern p; ch is the text's letter at i (the search reads it, `for i, ch in enumerate(text)`).
    // While the table builds, the run keeps the code's i in pi (its i is the search's).
    codeNames: { p: inp('pattern'), ch: `arrayAt(${inp('text')}, ${tr('i')})`, i: `${tr('phase')} == 1 ? ${tr('pi')} : ${tr('i')}` },
    sections: [
        section(KMP_SOURCE, 'kmp-lps-start', 'Start the table with no borders', 'def build_lps(', 'lps, k = [0]', {
            hint: 'lps[0] is 0: one character has no proper border. k, the border being grown, starts empty.' }),
        section(KMP_SOURCE, 'kmp-lps-fall', 'Mismatch: fall back to a shorter border', 'for i in range(1', 'k = lps[k - 1]', {
            hint: 'While p[i] cannot extend the border p[0..k−1], shrink it to that border\'s own longest border, lps[k − 1].',
            prompt: 'Explain why lps[k − 1] is the next border worth trying when p[i] does not extend the border of length k, and why no border in between can work.' }),
        section(KMP_SOURCE, 'kmp-lps-grow', 'Extend the border and record it', 'if p[i] == p[k]', 'return lps', {
            hint: 'If p[i] continues the border it grows by one; either way lps[i] is the border\'s length now.' }),
        section(KMP_SOURCE, 'kmp-start', 'Build the table, then scan the text', 'def kmp_search(', 'lps, k, hits =', {
            hint: 'The table comes from the pattern alone; k counts how much of p matches the text so far.' }),
        section(KMP_SOURCE, 'kmp-fall', 'Mismatch: keep the longest border', 'for i, ch in enumerate', 'k = lps[k - 1]', {
            hint: 'The text pointer never moves back: on a mismatch only k shrinks, to lps[k − 1].',
            prompt: 'Explain why, on a mismatch, the text pointer can stay where it is and only k falls back to lps[k − 1], and why that makes the scan O(n).' }),
        section(KMP_SOURCE, 'kmp-grow', 'Match: one more character', 'if ch == p[k]', 'k += 1', {
            hint: 'ch continues the match: k grows by one.' }),
        section(KMP_SOURCE, 'kmp-hit', 'All of p matched: record it, keep the overlap', 'if k == len(p)', 'k = lps[k - 1]', {
            hint: 'A match ends at i, so it starts at i − k + 1; falling back to lps[k − 1] still finds overlapping matches.',
            prompt: 'Explain why, after a full match, k falls back to lps[k − 1] instead of 0, with an example of overlapping matches.' }),
        section(KMP_SOURCE, 'kmp-done', 'Return every start', 'return hits', null, {
            hint: 'One pass over the text: O(n + m) with the table.' }),
    ],
    annotations: [
        doc('build_lps', '`build_lps(p)` returns the `lps` table of the pattern: for each prefix `p[0..i]`, the length of its longest proper prefix that is also a suffix (its longest border). O(m).'),
        doc('kmp_search', '`kmp_search(text, p)` returns every index where `p` starts in `text`, overlaps included. O(n + m).'),
        doc('p', 'The pattern to find.'),
        doc('text', 'The text searched, read once from left to right.'),
        doc('lps', '`lps[i]`: the length of the longest proper prefix of `p[0..i]` that is also its suffix. After a mismatch it says how much of the match can be kept.'),
        doc('hits', 'The indices where a match of `p` starts, in order.'),
        doc('ch', 'The text character being read: `text[i]`.'),
        doc('i', 'The pattern position whose `lps` entry is being worked out.', { source: KMP_SOURCE, start: 'def build_lps(', end: 'return lps' }),
        doc('k', 'The length of the border being grown: `p[0..k−1]` matches the characters just before `p[i]`.', { source: KMP_SOURCE, start: 'def build_lps(', end: 'return lps' }),
        doc('i', 'The index of the text character being read. It only moves forward.', { source: KMP_SOURCE, start: 'def kmp_search(', end: 'return hits' }),
        doc('k', 'How many characters of `p` match the text ending just before `ch`.', { source: KMP_SOURCE, start: 'def kmp_search(', end: 'return hits' }),
        docExpr(KMP_SOURCE, 'lps, k = [0]', '[0] * len(p)', 'One entry per prefix of `p`; `lps[0]` stays 0.'),
        docExpr(KMP_SOURCE, 'while k and p[i] != p[k]', 'p[i] != p[k]', '`p[i]` does not continue the border `p[0..k−1]`.'),
        docExpr(KMP_SOURCE, 'k = lps[k - 1]', 'lps[k - 1]', 'The border of the border: the next shorter prefix that still ends right here.'),
        docExpr(KMP_SOURCE, 'lps[i] = k', 'lps[i] = k', 'The longest border of `p[0..i]` is `k` long.'),
        docExpr(KMP_SOURCE, 'while k and ch != p[k]', 'ch != p[k]', '`ch` does not continue the `k` characters matched so far.'),
        docBlock(KMP_SOURCE, 'while k and ch != p[k]', 'k = lps[k - 1]', 'k grows by at most 1 per character and each fallback shrinks it, so all the fallbacks together cost at most n steps: the scan stays O(n).'),
        docExpr(KMP_SOURCE, 'if k == len(p)', 'k == len(p)', 'Every character of `p` matched.'),
        docExpr(KMP_SOURCE, 'hits.append(i - k + 1)', 'i - k + 1', 'The match ends at `i` and is `k` long, so it starts at `i − k + 1`.'),
        (() => { const line = lineOf(KMP_SOURCE, 'k = lps[k - 1]', 'hits.append'), col = KMP_SOURCE.split('\n')[line - 1]!.indexOf('lps[k - 1]');
            return { line, col, endCol: col + 'lps[k - 1]'.length, text: 'Keep the longest border of the whole match, so a match overlapping this one is still found.' }; })(),
    ],
    markdown: `# Find a word fast (KMP string matching)

**Signal:** find every occurrence of a pattern in a text, repeated-substring questions, or "longest prefix that is also a suffix".

The naive search restarts one character later after every mismatch: O(n·m). KMP first precomputes, for every prefix of the pattern, the length of its longest proper **border** (a prefix that is also a suffix): the \`lps\` table. On a mismatch it keeps that border as already matched instead of starting over, so the text pointer **never moves backwards**. Total cost O(n + m).

Phase 1 builds \`lps\` from the pattern itself; phase 2 scans the text. Gold text cells are the stretch currently matched by the pattern's prefix.

${MD_TAIL}

**Practice:** Find the Index of the First Occurrence in a String, Repeated Substring Pattern, Shortest Palindrome.`,
    prompt: 'Explain borders and the lps table, and why the text pointer never moves back. Ask the learner to predict k after each fallback.',
    elements: [
        array('text', 'text', [-5.6, 2.6, 0], {
            from: inp('text'), itemType: 'character', cellSize: 0.8, fontSize: 13, indexFontSize: 8,
            highlightExpr: `idx >= ${tr('lo')} and idx <= ${tr('hi')}`, markers: [marker('i', tr('i'))],
        }),
        array('pattern', 'p', [-5.6, 0.3, 0], {
            from: inp('pattern'), itemType: 'character', cellSize: 0.8, fontSize: 13, indexFontSize: 8,
            highlightExpr: `${tr('phase')} == 2 ? idx < ${tr('k')} : (idx == ${tr('pi')} or idx == ${tr('k')})`,
            markers: [marker('i', tr('pi'), BLUE), marker('k', tr('k'), PINK, `${tr('phase')} == 1 or ${tr('k')} < arrayCount(${inp('pattern')})`)],
        }),
        array('lps', 'lps', [-5.6, -1.1, 0], { from: tr('lps'), cellSize: 0.8, fontSize: 13, color: '#b69bea', showIndices: false }),
        array('hits', 'hits', [-5.6, -3.0, 0], { from: tr('hits'), cellSize: 0.8, fontSize: 13, color: TEAL, showIndices: false }),
        label('k', `concat('k = ', ${tr('k')})`, [4.5, -0.4, 0], ['pattern', tr('k')]),
        label('phase', `concat('phase = ', ${tr('phase')} == 1 ? 'build lps' : 'search')`, [4.5, -0.4, 0]),
        // Each while/if condition as a row with its last evaluation; the row for the line running now glows,
        // wires to the cells it compares, and links to its line. Build rows show in phase 1, search rows in phase 2.
        ...([
            ['bw', 4, 1], ['bi', 6, 1], ['sw', 14, 2], ['si', 16, 2], ['sm', 18, 2],
        ] as const).map(([row, line, phase]) => ({
            ...label(`cond-${row}`, tr(`cond_${row}`), [4.5, -2.3, 0], undefined, `${tr('line')} == ${line}`),
            visibleExpr: `${tr('phase')} == ${phase}`,
            codeRef: { file: 'string-matching', line },
            connectTo: [
                { object: 'text', indexExpr: `${tr('line')} == ${line} ? ${tr('cmpT')} : -1`, pinned: true },
                { object: 'pattern', indexExpr: `${tr('line')} == ${line} ? ${tr('cmpA')} : -1`, pinned: true },
                { object: 'pattern', indexExpr: `${tr('line')} == ${line} ? ${tr('cmpB')} : -1`, pinned: true },
            ],
        })),
    ],
});

// ── Union-find ──
/**
 * The union-find run as a forest: each node points at its parent (roots at nothing), laid out per frame with
 * every tree's root on top and its children below, roots side by side. Per frame and node: where it sits, and
 * whether its edge to the parent is on the current find's climb (`path`) or is the union just made (`union`).
 * Rows are frame * n + node, one table for the whole run.
 */
const COMPONENT_COLORS = ['#77bfae', '#efa768', '#b69bea', '#e67db0', '#75bfe9', '#f1c65b'];
function unionFindForest(n: number, run: ReturnType<typeof unionFindTrace>) {
    const rows: Json[] = [];
    for (const f of run) {
        const parent = f.parent as number[], kids: number[][] = parent.map(() => []);
        parent.forEach((p, i) => { if (p !== i) kids[p]!.push(i); });
        const at: [number, number][] = [];
        let cursor = 0;
        const place = (u: number, depth: number): number => {
            const xs = kids[u]!.map(c => place(c, depth + 1));
            const x = xs.length ? (xs[0]! + xs.at(-1)!) / 2 : cursor++;
            at[u] = [x, depth]; return x;
        };
        parent.forEach((p, i) => { if (p === i) place(i, 0); });
        // The climb so far: from the node being found up to x, its edges lit.
        const start = f.x < 0 ? -1 : f.ra < 0 ? f.a : f.b, path = new Set<number>();
        for (let u = start; u >= 0 && u !== f.x; u = parent[u]!) path.add(u);
        // The input graph so far: each edge up to the current one, drawn once from its first end; components
        // coloured by their root, so groups share a colour and a union recolours one of them.
        const root = (u: number) => { while (parent[u] !== u) u = parent[u]!; return u; };
        const seen = IN.unionFind.edges.filter((_, j) => j <= f.e);
        // The forest on the right (roots side by side on top, each level 1.4 lower), the graph on the left.
        for (let i = 0; i < n; i++) rows.push({ x: +(3.6 + (at[i]![0] - (cursor - 1) / 2) * 1.25).toFixed(3), y: +(-0.2 - at[i]![1] * 1.4).toFixed(3),
            path: path.has(i) ? 1 : 0, union: f.line === 10 && i === f.rb ? 1 : 0,
            to: seen.filter(([a]) => a === i).map(([, b]) => b), comp: COMPONENT_COLORS[root(i) % COMPONENT_COLORS.length]!,
            cur: f.e >= 0 && IN.unionFind.edges[f.e]![0] === i ? IN.unionFind.edges[f.e]![1] : -1 });
    }
    return rows;
}

const ufRun = unionFindTrace(IN.unionFind.n, IN.unionFind.edges), ufN = IN.unionFind.n;
const uf = (col: string) => `dataTable('forest', frame * ${ufN} + idx, '${col}')`;

/** Step 2 of the union-find scene: the same run, drawn as the forest the parent array stores. */
function unionFindForestStep(n: number, run: ReturnType<typeof unionFindTrace>) {
    return {
        data: { forest: unionFindForest(n, run) },
        locations: run.map((f, snapshot) => ({ line: f.line, scene: 'union-find', step: 'forest', snapshot, label: `See the forest · ${f.message}` })),
        steps: [{
            id: 'forest', title: 'See the forest',
            description: 'The same run, drawn twice: the input graph as its edges arrive, and the forest the parent array stores.',
            descriptionExpr: tr('message'),
            camera: { position: [0, -0.3, 14], target: [0, -0.3, 0] },
            remove: [{ id: '*' }, { type: 'slider' }],
            sliders: [{ id: 'frame', label: 'Execution state', min: 0, max: run.length - 1, step: 1, default: 0 }],
            add: [
                // The input graph: nodes on a ring, coloured by component, each processed edge drawn (undirected,
                // so no arrow); the edge being processed is lit.
                {
                    id: 'input-graph', type: 'graph', label: 'graph', lengthExpr: String(n), valueExpr: 'idx',
                    positionExpr: [`-4.0 + 1.7 * cos(2 * pi * idx / ${n} + pi / 2)`, `-1.4 + 1.7 * sin(2 * pi * idx / ${n} + pi / 2)`, '0'],
                    nodeShape: 'rect', nodeWidth: 0.7, nodeHeight: 0.7, nodeCornerRadius: 0.35, valueLabel: 'inside', showIndices: false,
                    colorExpr: uf('comp'),
                    connectTo: { indexExpr: uf('to'), pinned: true, arrow: false, color: '#9fb1c6', bendExpr: '0',
                        highlightExpr: `to == ${uf('cur')}`, colorExpr: `to == ${uf('cur')} ? '${GOLD}' : ''` },
                    markers: [marker('a', tr('a'), BLUE), marker('b', tr('b'), BLUE)],
                },
                // The storage, compact on top: each cell links to its parent, like the forest below.
                // Title above the row: a left title would run off a narrow view.
                array('parent-row', 'parent', [-3.4, 3.4, 0], {
                    from: tr('parent'), color: BLUE, highlightExpr: 'value == idx', labelSide: 'top',
                    // Each cell links to its parent (a root links nowhere): the forest below, read off the array.
                    connectTo: { object: 'parent-row', indexExpr: 'value == idx ? -1 : value', pinned: true, arrow: true, color: '#8aa0b8' },
                }),
                {
                    id: 'forest', type: 'graph', label: 'forest', lengthExpr: String(n), valueExpr: 'idx',
                    positionExpr: [uf('x'), uf('y'), '0'],
                    nodeShape: 'rect', nodeWidth: 0.8, nodeHeight: 0.8, nodeCornerRadius: 0.4, valueLabel: 'inside', showIndices: false,
                    // Coloured by component like the graph on the left, so the two views match; a root has no arrow.
                    colorExpr: uf('comp'),
                    // Each node points at its parent; a root (its own parent) points at nothing.
                    connectTo: { indexExpr: `arrayAt(${tr('parent')}, idx) == idx ? -1 : arrayAt(${tr('parent')}, idx)`, pinned: true, arrow: true, color: '#7f93aa', bendExpr: '0',
                        colorExpr: `${uf('union')} == 1 ? '${GOLD}' : (${uf('path')} == 1 ? '${PINK}' : '')`, highlightExpr: `${uf('union')} == 1 or ${uf('path')} == 1` },
                    markers: [marker('x', tr('x'), PINK), marker('ra', tr('ra')), marker('rb', tr('rb'))],
                },
                label('edge', `${tr('e')} < 0 ? 'edge: —' : concat('edge ', ${tr('a')}, '–', ${tr('b')})`, [-4.6, -4.2, 0]),
                { ...label('forest-parent-x', `${tr('x')} < 0 ? 'parent[x]: —' : concat('parent[x] = ', arrayAt(${tr('parent')}, ${tr('x')}))`, [-4.6, -4.2, 0], ['forest', tr('x')]), codeRef: { file: 'union-find', line: 4 } },
                // n as the code names it: the number of components, one less per union.
                { ...label('count', `concat('n = ', ${tr('count')})`, [4.2, -4.2, 0]), tooltipExpr: tr('tip_count'), codeRef: { file: 'union-find', lineExpr: tr('ln_count') } },
            ],
        }],
    };
}
/**
 * The union-find Illustration: the forest the parent array stores, at the telling moment: the first edge whose ends
 * already share a root (find climbs both to the same one), so it joins nothing and n stays. The parent array under it.
 */
const UNION_FIND_DIAGRAM = (() => {
    const { n, edges } = IN.unionFind;
    const parent = Array.from({ length: n }, (_, i) => i);
    const climb = (x: number) => { const path = [x];while (parent[x] !== x) { x = parent[x]!;path.push(x); }return path; };
    let count = n, at = edges.length - 1;
    for (let e = 0; e < edges.length; e++) {
        const [a, b] = edges[e]!, ra = climb(a).at(-1)!, rb = climb(b).at(-1)!;
        if (ra === rb) { at = e;break; }
        parent[rb] = ra;count--;
    }
    const [a, b] = edges[at]!, pa = climb(a), pb = climb(b), root = pa.at(-1)!;
    const onPath = new Set([...pa, ...pb]);
    type T = {id: string; value: number; tone?: string; children: T[]};
    const node = (i: number): T => ({ id: `n${i}`, value: i, ...(i === root ? { tone: 'good' } : onPath.has(i) ? { tone: 'warn' } : {}),
        children: parent.flatMap((p, j) => p === i && j !== i ? [node(j)] : []) });
    const roots = parent.flatMap((p, i) => p === i ? [i] : []);
    return {
        title: `Edge ${a}–${b}: both ends already climb to root ${root}, so it joins nothing`,
        layout: 'column', gap: 'md',
        given: ['forest'],
        items: [
            { kind: 'group', id: 'forest', layout: 'row', align: 'start', gap: 'lg', items: roots.map(r => (
                { kind: 'tree', id: `t${r}`, label: `group of ${r}`, binary: false, root: node(r) })) },
            { kind: 'array', id: 'parent', label: 'parent', labelAt: 'left', items: parent.map((p, i) => ({ id: `p${i}`, value: p, ...(i === root ? { tone: 'good' } : onPath.has(i) ? { tone: 'warn' } : {}) })) },
            { kind: 'group', id: 'check', layout: 'row', align: 'center', gap: 'sm', items: [
                { kind: 'value', id: 'ra', label: `find(${a})`, value: root, tone: 'good' },
                { kind: 'value', id: 'rb', label: `find(${b})`, value: root, tone: 'good' },
                { kind: 'value', id: 'count', label: 'n (components)', value: count, tone: 'accent', note: 'unchanged: ra == rb' },
            ] },
        ],
        pointers: [{ id: 'edge', to: `t${root}.n${a}`, label: `edge ${a}–${b}: find(${a}) climbs`, side: 'bottom', tone: 'warn' }],
        // (A caption holds at most 160 characters.)
        caption: 'A group is named by its root. Same root: the edge closes a cycle, skip it. Different roots: hang one under the other, n -= 1.',
    };
})();
pattern({
    id: 'union-find', title: 'Group connected items (union-find)', file: 'union_find.py', source: UNION_FIND_SOURCE, structure: UNION_FIND_DIAGRAM,
    runTitle: 'Count connected components (count_components)',
    input: { from: IN.unionFind.edges.map(e => e[0]), to: IN.unionFind.edges.map(e => e[1]) }, trace: ufRun, callEntryLine: lineOf(UNION_FIND_SOURCE, 'def find('),
    sections: [
        section(UNION_FIND_SOURCE, 'uf-start', 'Every node starts as its own root', 'def count_components(', 'parent = list(range(n))', {
            hint: 'Before any edge, each node is a group of one, so there are n groups.' }),
        section(UNION_FIND_SOURCE, 'uf-find', 'find: climb to the root', 'def find(', 'return x', {
            hint: 'Follow parents upward until a node is its own parent. That root names the whole group.',
            prompt: 'Explain why two nodes are in the same group exactly when find returns the same root for both.' }),
        section(UNION_FIND_SOURCE, 'uf-edge', 'For each edge, find both roots', 'for a, b in edges', 'ra, rb =', {
            hint: 'An edge joins the groups of its two ends, so first find which groups those are.' }),
        section(UNION_FIND_SOURCE, 'uf-union', 'Different roots: join them, one group fewer', 'if ra != rb', 'n -= 1', {
            hint: 'Hang one root under the other. An edge inside one group changes nothing.',
            prompt: 'Explain why the code links the two roots rather than a and b themselves, and what would break if it linked a and b.' }),
        section(UNION_FIND_SOURCE, 'uf-done', 'What is left is the number of groups', 'return n', null, {
            hint: 'The count started at the number of nodes and lost one for each merge.' }),
    ],
    annotations: [
        doc('count_components', '`count_components(n, edges)` returns how many connected groups `n` nodes form under `edges`.'),
        doc('n', 'The number of nodes at first; each merge takes off one, so it always holds the number of groups.'),
        doc('edges', 'Pairs of nodes that are connected.'),
        doc('parent', '`parent[i]` is the node above `i` in its tree; a root is its own parent.'),
        doc('find', '`find(x)` returns the root of `x`\'s tree: the one node that names its group.'),
        doc('x', 'The node the climb is at.'),
        doc('a', 'One end of the edge.'),
        doc('b', 'The other end of the edge.'),
        doc('ra', 'The root of `a`\'s group.'),
        doc('rb', 'The root of `b`\'s group.'),
        docExpr(UNION_FIND_SOURCE, 'parent = list(range(n))', 'list(range(n))', '`parent[i] = i` for every node: each one is its own root.'),
        docExpr(UNION_FIND_SOURCE, 'while parent[x] != x', 'parent[x] != x', 'Not a root yet: only a root is its own parent.'),
        docExpr(UNION_FIND_SOURCE, 'x = parent[x]', 'x = parent[x]', 'One step up the tree.'),
        docBlock(UNION_FIND_SOURCE, 'while parent[x] != x', 'x = parent[x]', 'As many steps as the tree is deep: O(n) at worst here, since nothing keeps the tree flat. Path compression and union by rank bring it close to O(1).'),
        docExpr(UNION_FIND_SOURCE, 'ra, rb =', 'find(a), find(b)', 'The group of each end of the edge.'),
        docExpr(UNION_FIND_SOURCE, 'if ra != rb', 'ra != rb', 'Two separate groups. With the same root, the two ends are already connected and the edge adds nothing.'),
        docExpr(UNION_FIND_SOURCE, 'parent[rb] = ra', 'parent[rb] = ra', 'One write merges two whole groups: everything under `rb` now climbs on to `ra`.'),
        docExpr(UNION_FIND_SOURCE, 'n -= 1', 'n -= 1', 'Two groups became one.'),
        docExpr(UNION_FIND_SOURCE, 'return n', 'return n', 'The number of groups left after every edge.'),
    ],
    more: unionFindForestStep(ufN, ufRun),
    markdown: `# Group connected items (union-find)

**Signal:** "are these connected?", counting groups or islands as edges arrive, detecting a cycle in an undirected graph, or Kruskal's minimum spanning tree.

Each node points to a **parent**; a node that points to itself is a **root** (gold) and names its group. \`find\` climbs parent pointers to the root. Joining an edge's two groups is one assignment: point one root at the other. If both ends already share a root, the edge adds nothing, which is exactly how a redundant edge or cycle is detected.

The parent array *is* the forest: each column is a node, its value is the node it points to. The next step, **See the forest**, draws it: each node's arrow goes to its parent, roots have none, and every node wears its component's colour, as in the graph beside it. While \`find\` climbs, the edges it has walked light up pink; a union's new edge flashes gold, and the next state redraws the two trees as one. This version climbs without shortcuts; adding **path compression** (point every visited node straight at the root) and **union by rank** makes each operation nearly O(1).

${MD_TAIL}

The **See the forest** step shows the run twice: the input graph on the left, its edges arriving one by one and each component in its own colour, and the forest on the right.

**Practice:** Number of Provinces, Redundant Connection, Accounts Merge, Number of Connected Components in an Undirected Graph.`,
    prompt: 'Explain the parent array as a forest, find as climbing to the root, and union as linking roots. Ask the learner to predict each find result before the climb.',
    elements: [
        array('edge-from', 'edge a', [-4.5, 2.9, 0], { from: inp('from'), showIndices: false, highlightExpr: `idx == ${tr('e')}`, markers: [marker('edge', tr('e'))] }),
        array('edge-to', 'edge b', [-4.5, 2.05, 0], { from: inp('to'), highlightExpr: `idx == ${tr('e')}` }),
        array('parent', 'parent', [-4.5, -0.4, 0], {
            from: tr('parent'), color: BLUE, highlightExpr: 'value == idx',
            // The forest on the array itself: each cell links to its parent (a root, its own parent, links nowhere).
            connectTo: { object: 'parent', indexExpr: 'value == idx ? -1 : value', pinned: true, arrow: true, color: '#8aa0b8' },
            markers: [marker('x', tr('x'), PINK), marker('ra', tr('ra')), marker('rb', tr('rb'))],
        }),
        label('a', unset('a'), [-4, -3.2, 0], ['parent', tr('a')]),
        label('b', unset('b'), [-4, -3.2, 0], ['parent', tr('b')]),
        // What find reads at each step of its climb: the parent of x, about to become x (or x itself at a root).
        { ...label('parent-x', `${tr('x')} < 0 ? 'parent[x]: —' : concat('parent[x] = ', arrayAt(${tr('parent')}, ${tr('x')}))`, [-4, -3.2, 0], ['parent', tr('x')]), codeRef: { file: 'union-find', line: 4 } },
        label('count', `concat('n = ', ${tr('count')})`, [4, -3.2, 0]),
    ],
});

// ── Placeholders for patterns that need data structures AlgeBench does not render yet ──
// ── Linked list reversal ──
/**
 * The Illustration: the loop mid-way, at its one move. The nodes before curr are reversed already (prev's list, its
 * links pointing back), curr and the rest still point forward; nxt keeps the rest, then curr.next turns to prev.
 */
const LINKED_LIST_DIAGRAM = (() => {
    const { values } = IN.linkedList;
    const k = Math.min(2, values.length - 1);   // how many are reversed already
    const done = values.slice(0, k).reverse(), rest = values.slice(k);
    const id = (v: number) => `n${v}`;
    return {
        title: `reverse(head): curr.next turns back to prev, one node at a time`,
        layout: 'row', gap: 'lg',
        given: [],
        items: [
            { kind: 'list', id: 'done', label: 'reversed so far', head: 'prev', items: done.map(v => ({ id: id(v), value: v })) },
            { kind: 'list', id: 'rest', label: 'still to reverse', head: 'curr', items: rest.map((v, i) => ({ id: id(v), value: v, ...(i === 0 ? { tone: 'accent' } : {}) })) },
        ],
        pointers: rest.length > 1 ? [{ id: 'nxt', to: `rest.${id(rest[1]!)}`, label: 'nxt = curr.next (saved first)', side: 'bottom', tone: 'info' }] : [],
        links: done.length ? [{ id: 'flip', from: `rest.${id(rest[0]!)}`, to: `done.${id(done[0]!)}`, line: 'dashed', tone: 'accent', label: 'curr.next = prev' }] : [],
        highlights: [{ targets: `rest.${id(rest[0]!)}`, tone: 'accent' }],
        // (A caption holds at most 160 characters.)
        caption: `Save nxt, turn ${rest[0]}'s link back to ${done[0] ?? 'None'}, then step prev and curr on. Each node is visited once: O(n) time, O(1) space.`,
    };
})();
(() => {
    const { values } = IN.linkedList;
    const node = (col: string) => `${tr(col)} < 0 ? '${col}: None' : concat('${col} = ', arrayAt(${inp('values')}, ${tr(col)}))`;
    pattern({
        id: 'linked-list-reversal', title: 'Flip the links (linked list reversal)', file: 'reverse_list.py', source: LINKED_LIST_SOURCE, structure: LINKED_LIST_DIAGRAM,
        runTitle: 'Reverse a linked list (reverse)',
        input: { values }, trace: linkedListTrace(values),
        // The run records nodes by index, -1 for None; the code's curr is a node (truthy) or None (falsy).
        codeNames: { curr: `${tr('curr')} < 0 ? null : {val: arrayAt(${inp('values')}, ${tr('curr')})}` },
        sections: [
            section(LINKED_LIST_SOURCE, 'll-node', 'A node: a value and a link', 'class Node:', 'self.next = next', {
                hint: 'A node knows its value and the one node after it. Nothing points backwards, so reversing means rewriting the links.' }),
            section(LINKED_LIST_SOURCE, 'll-start', 'Nothing is reversed yet', 'def reverse(', 'curr = head', {
                hint: 'The reversed part starts empty, and the walk starts at the first node.' }),
            section(LINKED_LIST_SOURCE, 'll-flip', 'Save the rest, then flip the link', 'while curr', 'curr.next = prev', {
                hint: 'A node holds the only link to the rest of the list, so keep that link before pointing the node backwards.',
                prompt: 'Explain why nxt must be saved before curr.next is overwritten, showing what would be lost on this list without it.' }),
            section(LINKED_LIST_SOURCE, 'll-advance', 'Move both pointers one node on', 'prev = curr', 'curr = nxt', {
                hint: 'The flipped node joins the reversed part, and the walk continues with the saved rest.' }),
            section(LINKED_LIST_SOURCE, 'll-done', 'prev is the new head', 'return prev', null, {
                hint: 'The walk ends past the old tail, which is the first node of the reversed list.' }),
        ],
        annotations: [
            doc('Node', 'One list node: a value and a link to the node after it.'),
            doc('val', 'The value this node stores.'),
            doc('next', 'The node after this one; `None` at the tail.'),
            doc('reverse', '`reverse(head)` reverses the list in place and returns its new head. O(n) time, O(1) space.'),
            doc('head', 'The first node of the list.'),
            doc('prev', 'The front of the reversed part: the node `curr` will point back to.'),
            doc('curr', 'The node being flipped.'),
            doc('nxt', 'The rest of the list, saved before the link to it is overwritten.'),
            docExpr(LINKED_LIST_SOURCE, 'def __init__', 'next=None', 'A new node links to nothing unless told otherwise.'),
            docExpr(LINKED_LIST_SOURCE, 'prev = None', 'None', 'The first node becomes the tail, so its link must end up as `None`.'),
            docExpr(LINKED_LIST_SOURCE, 'while curr', 'while curr', 'Nodes remain to flip. `curr` is `None` once it has passed the old tail.'),
            docExpr(LINKED_LIST_SOURCE, 'nxt = curr.next', 'curr.next', 'The only way to reach the rest of the list, and the next line overwrites it.'),
            docExpr(LINKED_LIST_SOURCE, 'curr.next = prev', 'curr.next = prev', 'The flip: this node now points back at the reversed part.'),
            docExpr(LINKED_LIST_SOURCE, 'prev = curr', 'prev = curr', 'This node is the new front of the reversed part.'),
            docExpr(LINKED_LIST_SOURCE, 'curr = nxt', 'curr = nxt', 'On to the saved rest. `prev` has to move first, or it would pick up the wrong node.'),
            docExpr(LINKED_LIST_SOURCE, 'return prev', 'return prev', '`curr` is `None` now, so `prev` holds the old tail: the new head.'),
            docBlock(LINKED_LIST_SOURCE, 'while curr', 'curr = nxt', 'One flip per node: O(n) time. Only three pointers are extra: O(1) space.'),
        ],
        markdown: `# Flip the links (linked list reversal)

**Signal:** reverse a list or a sublist, swap pairs, or reorder nodes, with O(1) extra space.

Walk the list with three pointers, \`prev\`, \`curr\` and \`nxt\`. Save \`curr.next\` in \`nxt\` **first**, point \`curr.next\` back at \`prev\`, then advance both. Without the save, flipping the pointer would lose the rest of the list. Each node is rewired once: O(n) time, O(1) space.

At every step the pointers hold two lists: the reversed part, walked from \`prev\`, and what is left, walked from \`curr\`. Each flip moves one node from the second to the first.

${MD_TAIL}

**Practice:** Reverse Linked List, Reverse Linked List II, Swap Nodes in Pairs, Reverse Nodes in k-Group, Palindrome Linked List.`,
        prompt: 'Explain the prev/curr/nxt dance and why saving nxt first matters. Ask the learner to predict where each arrow points after the flip before the player reveals it.',
        elements: [
            // The nodes in a row; each next pointer is an arrow, and a flip reverses it on the same line.
            {
                id: 'nodes', type: 'graph', label: 'nodes', lengthExpr: String(values.length), valueExpr: `arrayAt(${inp('values')}, idx)`,
                positionExpr: [`-4.6 + idx * 2.1`, '1.2', '0'],
                nodeShape: 'rect', nodeWidth: 1.1, nodeHeight: 0.9, nodeCornerRadius: 0.18, valueLabel: 'inside', showIndices: false,
                colorExpr: `idx == ${tr('curr')} ? '${GOLD}' : (idx == ${tr('prev')} ? '${PINK}' : (idx == ${tr('nxt')} ? '${TEAL}' : ''))`,
                connectTo: { indexExpr: `arrayAt(${tr('next')}, idx)`, pinned: true, arrow: true, bendExpr: '0', color: '#7f93aa',
                    colorExpr: `idx == ${tr('flipped')} ? '${GOLD}' : ''`, highlightExpr: `idx == ${tr('flipped')}` },
                // Each pointer names a node, so its marker shows the node's value, not its position in the row.
                markers: ([['prev', PINK], ['curr', GOLD], ['nxt', TEAL]] as const).map(([name, color]) =>
                    ({ ...marker(name, tr(name), color, `${tr(name)} >= 0`), valueExpr: `arrayAt(${inp('values')}, ${tr(name)})` })),
            },
            { ...label('prev', node('prev'), [-3.6, -2.2, 0], ['nodes', `${tr('prev')}`]), codeRef: { file: 'linked-list-reversal', line: 12 } },
            { ...label('curr', node('curr'), [-3.6, -2.2, 0], ['nodes', `${tr('curr')}`]), codeRef: { file: 'linked-list-reversal', line: 13 } },
            { ...label('nxt', node('nxt'), [-3.6, -2.2, 0], ['nodes', `${tr('nxt')}`]), codeRef: { file: 'linked-list-reversal', line: 10 } },
            // The two lists the pointers hold, as Python would walk them.
            label('from-prev', `concat('from prev: ', ${tr('fromPrev')})`, [3.4, -2.2, 0]),
            label('from-curr', `concat('from curr: ', ${tr('fromCurr')})`, [3.4, -2.2, 0]),
        ],
    });
})();
// ── Heap (top k) ──
/**
 * The Structure diagram: the first push that makes the heap one too big while the newcomer stays (it beats the
 * root), drawn as it stands before the pop: k + 1 values, the smallest at the root, about to go.
 */
const TOP_K_DIAGRAM = (() => {
    const { nums, k } = IN.topK;
    const heap: number[] = [], dropped: number[] = [];
    const push = (x: number) => { heap.push(x);for (let c = heap.length - 1;c > 0;) { const p = (c - 1) >> 1;if (heap[c]! >= heap[p]!) break;[heap[c], heap[p]] = [heap[p]!, heap[c]!];c = p; } };
    const pop = () => { const root = heap[0]!, last = heap.pop()!;if (heap.length) { heap[0] = last;for (let p = 0;;) { const l = 2 * p + 1, r = l + 1;let m = p;if (l < heap.length && heap[l]! < heap[m]!) m = l;if (r < heap.length && heap[r]! < heap[m]!) m = r;if (m === p) break;[heap[m], heap[p]] = [heap[p]!, heap[m]!];p = m; } } return root; };
    let at: {i: number; x: number; full: number[]; dropped: number[]} | null = null;
    nums.forEach((x, i) => {
        push(x);
        if (heap.length > k) {
            if (!at && heap[0] !== x) at = {i, x, full: [...heap], dropped: [...dropped]};
            dropped.push(pop());
        }
    });
    const {i, x, full} = at ?? {i: nums.length - 1, x: nums.at(-1)!, full: [...heap]};
    const root = full[0]!, kept = full.slice(1).sort((p, q) => q - p);
    return {
        title: `kth_largest(nums, ${k}): one too many, so the smallest leaves`,
        gap: 'lg',
        given: ['nums'],
        items: [
            { kind: 'array', id: 'nums', label: 'nums', labelAt: 'left', items: nums },
            { kind: 'heap', id: 'heap', label: `min-heap: ${k} + 1 values`, items: full.map((v, n) => ({ id: `h${n}`, value: v,
                ...(n === 0 ? { tone: 'warn' } : v === x ? { tone: 'accent' } : {}) })) },
            { kind: 'array', id: 'dropped', label: 'dropped so far', labelAt: 'left', indices: false, items: (at?.dropped ?? []) },
        ],
        pointers: [
            { id: 'i', to: `nums.${i}`, label: `i = ${i}: x = ${x}`, side: 'top', tone: 'accent' },
            { id: 'root', to: 'heap.h0', label: `heap[0] = ${root}: the smallest`, side: 'left', tone: 'warn' },
        ],
        links: [{ id: 'pushed', from: `nums.${i}`, to: `heap.h${full.indexOf(x)}`, line: 'dotted', tone: 'accent', label: 'heappush' }],
        highlights: [{ targets: `nums.${i}`, tone: 'accent' }],
        // (A caption holds at most 160 characters.)
        caption: `With ${k + 1} values the root ${root} is the smallest, so it can't be among the ${k} largest: heappop drops it. ${kept.join(', ')} stay.`,
    };
})();
(() => {
    const { nums, k } = IN.topK;
    // The tree view: root at (cx, top), each level levelGap lower, spread across width.
    const cx = 4.3, width = 5.0, top = 1.5, levelGap = 1.35;
    const a = tr('a'), b = tr('b');
    const compared = `idx == ${a} or idx == ${b}`;
    const trace = topKTrace(nums, k);
    pattern({
        id: 'top-k', title: 'Keep the best k (heap)', file: 'top_k.py', source: TOP_K_SOURCE, structure: TOP_K_DIAGRAM,
        runTitle: 'The kth largest number (kth_largest)',
        input: { nums, k }, trace,
        sections: [
            section(TOP_K_SOURCE, 'heap-setup', 'An empty min-heap', 'def kth_largest(', 'heap = []', {
                hint: 'A min-heap keeps its smallest value at heap[0]; it will hold the k largest seen so far.' }),
            section(TOP_K_SOURCE, 'heap-push', 'Every number joins the heap', 'for x in nums', 'heapq.heappush(heap, x)', {
                hint: 'Push each number: it sifts up past bigger parents until the smallest is at the root again.' }),
            section(TOP_K_SOURCE, 'heap-trim', 'One too many: drop the smallest', 'if len(heap) > k', 'heapq.heappop(heap)', {
                hint: 'With k + 1 values, the root is the smallest of them, so it cannot be among the k largest.',
                prompt: 'Explain why popping the root keeps exactly the k largest numbers seen so far.' }),
            section(TOP_K_SOURCE, 'heap-done', 'The root is the k-th largest', 'return heap[0]', null, {
                hint: 'The heap holds the k largest; the smallest of them, at the root, is the k-th largest. O(n log k).' }),
        ],
        annotations: [
            doc('kth_largest', '`kth_largest(nums, k)` returns the k-th largest number. O(n log k) time, O(k) space.'),
            doc('nums', 'The numbers to scan.'),
            doc('k', 'Which largest is wanted: 1 is the maximum.'),
            doc('heap', 'A min-heap of at most k numbers: the k largest seen so far, the smallest of them at `heap[0]`.'),
            doc('x', 'The number being read.'),
            doc('heapq', "Python's binary heap: a list kept so every parent is no bigger than its children."),
            docExpr(TOP_K_SOURCE, 'heapq.heappush(heap, x)', 'heapq.heappush(heap, x)', 'Append x and sift it up: O(log k).'),
            docExpr(TOP_K_SOURCE, 'if len(heap) > k', 'len(heap) > k', 'One more than k: the extra one is the smallest.'),
            docExpr(TOP_K_SOURCE, 'heapq.heappop(heap)', 'heapq.heappop(heap)', 'Remove the root, the smallest; the last value moves to the root and sifts down: O(log k).'),
            docBlock(TOP_K_SOURCE, 'for x in nums', 'heapq.heappop(heap)', 'n numbers, each a push and at most one pop on a heap of size k: O(n log k).'),
            docExpr(TOP_K_SOURCE, 'return heap[0]', 'heap[0]', 'The root: the smallest of the k largest, which is the k-th largest.'),
        ],
        markdown: `# Keep the best k (heap)

**Signal:** the k largest, k smallest, or k most frequent items; or "the best so far" from a stream.

Keep a **min-heap of size k**. Push each value; when the heap grows past k, pop its smallest. What stays is the k largest seen so far, and the root, the smallest of them, is the k-th largest. A min-heap (not a max-heap) because the value to evict is always the smallest of the keepers, and the heap keeps it on top.

A heap is a complete binary tree stored in an array: slot i's children are 2i + 1 and 2i + 2, its parent is ⌊(i − 1) / 2⌋, and every parent is ≤ its children. \`heappush\` appends at the end and **sifts up** (swap with the parent while smaller); \`heappop\` moves the last value to the root and **sifts down** (swap with the smaller child while larger). Each sift walks one root-to-leaf path: O(log k). All n values: O(n log k), which beats sorting when k is small. Here k = **${k}**.

${MD_TAIL}

**Practice:** Kth Largest Element in an Array, Top K Frequent Elements, K Closest Points to Origin, Find K Pairs with Smallest Sums, Merge k Sorted Lists.`,
        prompt: 'Explain why a min-heap of size k keeps the k largest, and how sift-up and sift-down restore the heap rule along one path. Ask the learner to predict each swap, and which value heappop drops, before the player reveals it.',
        elements: [
            array('nums', 'nums', [-3.6, 3.2, 0], { from: inp('nums'), highlightExpr: `idx == ${tr('i')}`, markers: [marker('x', tr('i'))] }),
            // The heap, as Python stores it (an array) and as the tree it encodes (a graph). Values glide between slots
            // as the sifts swap them; the two slots being compared, and the edge between them, are pink.
            {
                id: 'heap', type: 'heap', label: 'heap', itemType: 'number',
                lengthExpr: `arrayCount(${tr('heap')})`, valueExpr: `arrayAt(${tr('heap')}, idx)`,
                origin: [-3.6, 0.9, 0], cellSize: 1.35, fontSize: 16, indexFontSize: 10, axisLabels: ARRAY_TEXT,
                treeOrigin: [cx, top, 0], treeWidth: width, levelGap, nodeSize: 1.05,
                colorExpr: `${compared} ? '${PINK}' : (idx == 0 ? '${GOLD}' : '')`,
                edgeColorExpr: `(idx == ${a} and floor((idx - 1) / 2) == ${b}) or (idx == ${b} and floor((idx - 1) / 2) == ${a}) ? '${PINK}' : ''`,
            },
            array('dropped', 'dropped', [-3.6, -1.6, 0], { from: tr('dropped'), color: '#8793a6', showIndices: false }),
            { ...label('x', `${tr('i')} < 0 ? 'x: —' : concat('x = ', ${tr('x')})`, [-4, -3.6, 0], ['nums', tr('i')]), codeRef: { file: 'top-k', line: 5 } },
            label('k', `concat('k = ', ${inp('k')})`, [-4, -3.6, 0]),
            { ...label('root', `${tr('size')} == 0 ? 'heap[0]: —' : concat('heap[0] = ', arrayAt(${tr('heap')}, 0))`, [-4, -3.6, 0], ['heap-tree', `${tr('size')} == 0 ? -1 : 0`]), codeRef: { file: 'top-k', line: 9 } },
            // Line 7's condition, evaluated when the line runs.
            { ...label('over', `${tr('over')} < 0 ? 'len(heap) > k: —' : concat('len(heap) > k: ', ${tr('checked')}, ' > ', ${inp('k')}, ${tr('over')} == 1 ? ' → True' : ' → False')`, [3.2, -3.6, 0], undefined, `${tr('line')} == 7`),
                codeRef: { file: 'top-k', line: 7 } },
        ],
    });
})();
// ── Tree traversal: one step per order, each playing its own run ──
/**
 * The Illustration: one tree, the four orders the file writes it in, each under the function that makes it (so Visual
 * Cue shows each with the function being typed). The point is when a node is written against its subtrees.
 */
const TREE_TRAVERSAL_DIAGRAM = (() => {
    const { values, parents, sides } = IN.tree;
    type T = {value: number; left?: T | null; right?: T | null};
    const node = (i: number): T => {
        const kid = (side: number) => { const c = parents.findIndex((p, j) => p === i && sides[j] === side);return c < 0 ? null : node(c); };
        return {value: values[i]!, left: kid(0), right: kid(1)};
    };
    const root = node(parents.indexOf(-1));
    const pre: number[] = [], ino: number[] = [], post: number[] = [], level: number[] = [];
    const walk = (t: T | null | undefined) => { if (!t) return;pre.push(t.value);walk(t.left);ino.push(t.value);walk(t.right);post.push(t.value); };
    walk(root);
    for (const q: T[] = [root];q.length;) { const t = q.shift()!;level.push(t.value);for (const c of [t.left, t.right]) if (c) q.push(c); }
    const order = (fn: string, title: string, items: number[], note: string, tone?: string) => ({
        kind: 'group', id: `g_${fn}`, function: fn, frame: true, title, layout: 'column', align: 'start', gap: 'sm', items: [
            { kind: 'array', id: fn, label: 'out', labelAt: 'left', indices: false, function: fn,
                items: items.map((v, k) => ({ id: `${fn}${v}`, value: v, ...(tone && k === 0 ? { tone } : {}) })), note },
        ] });
    return {
        title: 'One tree, four orders: when a node is written against its subtrees',
        layout: 'column', gap: 'md',
        given: ['tree'],
        items: [
            { kind: 'tree', id: 'tree', label: 'root', binary: true, root },
            { kind: 'group', id: 'orders', layout: 'grid', columns: 2, gap: 'sm', items: [
                order('preorder', 'preorder: node, left, right', pre, 'the root first', 'accent'),
                order('inorder', 'inorder: left, node, right', ino, 'a search tree: sorted', 'good'),
                order('postorder', 'postorder: left, right, node', post, 'the root last'),
                order('level_order', 'level_order: a queue, level by level', level, 'top to bottom, left to right', 'info'),
            ] },
        ],
        links: [{ id: 'root-first', from: `tree.${root.value}`, to: `preorder.preorder${root.value}`, line: 'dotted', tone: 'accent', label: 'visited first' }],
        // (A caption holds at most 160 characters.)
        caption: `Recursion writes a node before (pre), between (in) or after (post) its subtrees; a queue goes level by level. Inorder reads a search tree sorted.`,
    };
})();
(() => {
    const { values, parents, sides } = IN.tree;
    const nd = (c: string) => `dataTable('treeNodes', idx, '${c}')`;
    const ORDERS = [
        { order: 'preorder', title: 'Preorder (DFS)', table: 'trace', what: 'node, then left, then right' },
        { order: 'inorder', title: 'Inorder (DFS)', table: 'tt_inorder', what: 'left, then node, then right: a search tree in sorted order' },
        { order: 'postorder', title: 'Postorder (DFS)', table: 'tt_postorder', what: 'left, then right, then node: children before their parent' },
        { order: 'level', title: 'Level order (BFS)', table: 'tt_level', what: 'a queue, level by level, top to bottom' },
    ] as const;
    const runs = ORDERS.map(o => treeTraversalTrace(o.order, values, parents, sides));
    // The same picture for every order, reading its own table.
    const elements = (table: string, bfs: boolean): Json[] => {
        const c = (col: string) => `dataTable('${table}', frame, '${col}')`;
        const val = (i: string) => `arrayAt(${inp('values')}, ${i})`;
        const waiting = (i: string) => `arrayAt(${c('waiting')}, ${i}) == 1`;
        // Rows titled on the left, like the lesson's other arrays; cells a little smaller so nine values fit.
        const small = { cellSize: 1.0, fontSize: 14 };
        const pending = { ...array(bfs ? 'queue' : 'stack', bfs ? 'queue' : 'call stack', [-2.4, -2.4, 0], { from: c(bfs ? 'queue' : 'stack'), color: bfs ? BLUE : PINK, ...small }),
            valueExpr: val(`arrayAt(${c(bfs ? 'queue' : 'stack')}, idx)`) };
        return [
            // The tree: gold where the code is, pink on the call stack (or blue waiting in the queue), teal once visited.
            {
                id: 'tree', type: 'graph', label: 'tree', lengthExpr: String(values.length), valueExpr: val('idx'),
                treeLayout: { type: 'binary', parentExpr: nd('p'), sideExpr: nd('s'), origin: [1.0, 3.7, 0], spacing: 0.9, levelGap: 1.3 },
                nodeShape: 'rect', nodeWidth: 0.8, nodeHeight: 0.8, nodeCornerRadius: 0.4, valueLabel: 'inside', showIndices: false,
                colorExpr: `idx == ${c('cur')} ? '${GOLD}' : (${waiting('idx')} ? '${bfs ? BLUE : PINK}' : (arrayAt(${c('visited')}, idx) == 1 ? '${TEAL}' : ''))`,
                // Each node's edge to its parent; on a DFS the call stack's path from the root is lit.
                connectTo: { indexExpr: nd('p'), pinned: true, bendExpr: '0', color: '#7f93aa',
                    ...(bfs ? {} : { colorExpr: `${waiting('idx')} and ${waiting(nd('p'))} ? '${PINK}' : ''`, highlightExpr: `${waiting('idx')} and ${waiting(nd('p'))}` }) },
                // The marker names the node by its value, as the code does (node.val), not by its position.
                markers: [{ ...marker('node', c('cur'), GOLD, `${c('cur')} >= 0`), valueExpr: val(c('cur')) }],
            },
            pending,
            array('out', 'out', [-2.4, -3.9, 0], { from: c('out'), color: '#b69bea', ...small }),
            { ...label('node', `${c('cur')} < 0 ? 'node: None' : concat('node.val = ', ${val(c('cur'))})`, [4.8, -2.4, 0], ['tree', c('cur')]) },
        ];
    };
    const table = values.map((_, i) => ({ p: parents[i], s: sides[i] }));
    const steps = ORDERS.slice(1).map((o, k) => {
        const run = runs[k + 1]!;
        return {
            id: o.order, title: o.title, description: `${o.title}: ${o.what}.`, descriptionExpr: `dataTable('${o.table}', frame, 'message')`,
            remove: [{ id: '*' }, { type: 'slider' }],
            sliders: [{ id: 'frame', label: 'Execution state', min: 0, max: run.length - 1, step: 1, default: 0 }],
            codeRef: { file: 'tree-traversal', lineExpr: `dataTable('${o.table}', frame, 'line')`,
                ...(o.order === 'level' ? {} : { callsExpr: `dataTable('${o.table}', frame, 'calls')`, callEntryLine: o.order === 'inorder' ? 11 : 18 }) },
            add: elements(o.table, o.order === 'level'),
        };
    });
    pattern({
        id: 'tree-traversal', title: 'Walk a tree (traversal orders)', file: 'tree_traversal.py', source: TREE_TRAVERSAL_SOURCE, structure: TREE_TRAVERSAL_DIAGRAM,
        input: { values }, trace: runs[0]!, callEntryLine: 4,
        sections: [
            section(TREE_TRAVERSAL_SOURCE, 'tt-pre', 'Preorder: the node, then left, then right', 'def preorder(', 'preorder(node.right, out)', {
                hint: 'Stop at an empty subtree. Otherwise a node is visited before anything below it.' }),
            section(TREE_TRAVERSAL_SOURCE, 'tt-in', 'Inorder: left, then the node, then right', 'def inorder(', 'inorder(node.right, out)', {
                hint: 'A node is visited after its whole left subtree and before its right one.',
                prompt: 'Explain why inorder visits a binary search tree in sorted order.' }),
            section(TREE_TRAVERSAL_SOURCE, 'tt-post', 'Postorder: left, then right, then the node', 'def postorder(', 'out.append(node.val)', {
                hint: 'A node is visited after everything below it.' }),
            section(TREE_TRAVERSAL_SOURCE, 'tt-level-start', 'Level order: the root waits in a queue', 'def level_order(', 'out, queue =', {
                hint: 'No recursion here: a queue holds the nodes still to visit, starting with the root.' }),
            section(TREE_TRAVERSAL_SOURCE, 'tt-level-walk', 'Take the oldest node, queue its children', 'while queue', 'queue.append(child)', {
                hint: 'Children join behind everything already waiting, so a whole level leaves before the next one starts.',
                prompt: 'Explain why a first-in, first-out queue gives level order, and what a stack would give instead.' }),
            section(TREE_TRAVERSAL_SOURCE, 'tt-level-done', 'Return the values in visiting order', 'return out', null, {
                hint: 'The queue is empty, so every node has been visited.' }),
        ],
        annotations: [
            doc('deque', 'A double-ended queue from `collections`: taking from the front and adding at the back are both O(1).'),
            doc('preorder', '`preorder(node, out)` appends a subtree\'s values to `out`, each node before its children. O(n) time, O(height) stack.'),
            doc('inorder', '`inorder(node, out)` appends a subtree\'s values to `out`, each node between its left and right subtrees. O(n) time, O(height) stack.'),
            doc('postorder', '`postorder(node, out)` appends a subtree\'s values to `out`, each node after its children. O(n) time, O(height) stack.'),
            doc('level_order', '`level_order(root)` returns the values level by level, top down, left to right. O(n).'),
            doc('node', 'The root of the subtree this call walks; `None` past a leaf.'),
            doc('node', 'The node taken from the queue.', { source: TREE_TRAVERSAL_SOURCE, start: 'def level_order(', end: 'return out' }),
            doc('out', 'The values visited so far, in visiting order.'),
            doc('val', 'The value this node stores.'),
            doc('left', 'The left child; `None` if there is none.'),
            doc('right', 'The right child; `None` if there is none.'),
            doc('root', 'The top node of the tree.'),
            doc('queue', 'The nodes waiting to be visited, oldest at the front.'),
            doc('child', 'One child of the node, left first; `None` if it is missing.'),
            docExpr(TREE_TRAVERSAL_SOURCE, 'if node is None', 'node is None', 'An empty subtree: nothing to visit. This base case ends the recursion.'),
            docBlock(TREE_TRAVERSAL_SOURCE, 'out.append(node.val)', 'preorder(node.right, out)', 'The visit comes first, so a parent is always output before anything below it. This order can rebuild or copy a tree.'),
            docBlock(TREE_TRAVERSAL_SOURCE, 'inorder(node.left, out)', 'inorder(node.right, out)', 'Everything on the left, then the node, then everything on the right. On a binary search tree, that is sorted order.'),
            docBlock(TREE_TRAVERSAL_SOURCE, 'postorder(node.left, out)', 'out.append(node.val)', 'The visit comes last, so a parent is output after everything below it. Use this order when a node needs its children\'s results, such as subtree sizes.'),
            docExpr(TREE_TRAVERSAL_SOURCE, 'out, queue =', 'deque([root])', 'The queue starts with the root alone.'),
            docExpr(TREE_TRAVERSAL_SOURCE, 'while queue', 'while queue', 'Nodes are still waiting. The queue empties once every node has been taken.'),
            docExpr(TREE_TRAVERSAL_SOURCE, 'node = queue.popleft()', 'queue.popleft()', 'The oldest node waiting. O(1) on a deque; `list.pop(0)` would be O(n).'),
            docExpr(TREE_TRAVERSAL_SOURCE, 'for child in', '(node.left, node.right)', 'Left before right, so each level reads left to right.'),
            docExpr(TREE_TRAVERSAL_SOURCE, 'if child:', 'if child', 'Skip a missing child: `None` never joins the queue.'),
            docExpr(TREE_TRAVERSAL_SOURCE, 'queue.append(child)', 'queue.append(child)', 'Behind everything already waiting: the rest of this level goes first.'),
            docBlock(TREE_TRAVERSAL_SOURCE, 'while queue', 'queue.append(child)', 'Each node is queued once and taken once: O(n).'),
        ],
        more: {
            data: { treeNodes: table, ...Object.fromEntries(ORDERS.slice(1).map((o, k) => [o.table, runs[k + 1]])) },
            steps,
            locations: ORDERS.slice(1).flatMap((o, k) => runs[k + 1]!.map((f, snapshot) => ({ line: f.line, scene: 'tree-traversal', step: o.order, snapshot, label: `${o.title} · ${f.message}` }))),
        },
        markdown: `# Walk a tree (traversal orders)

**Signal:** process every node of a tree in a specific order.

Each step plays one order on the same search tree:

- **Preorder** (node, left, right), depth first: copy or serialize a tree, print root-to-leaf paths.
- **Inorder** (left, node, right), depth first: visits a binary search tree in **sorted** order.
- **Postorder** (left, right, node), depth first: compute something from both children first, such as height or the maximum path sum.
- **Level order**, breadth first: a queue hands out nodes level by level; shortest paths in steps, or a tree's rows.

The depth-first orders differ only in **where** \`out.append\` sits between the two recursive calls; the call stack (pink) is always the path from the root to the current node. Level order swaps the stack for a queue (blue). Every node is visited once: O(n).

${MD_TAIL}

**Practice:** Binary Tree Paths (preorder), Kth Smallest Element in a BST (inorder), Binary Tree Maximum Path Sum (postorder), Binary Tree Level Order Traversal (BFS), Binary Tree Right Side View.`,
        prompt: 'Explain the three depth-first orders as the position of the visit between the recursive calls, and level order as a queue. Ask the learner to predict the next visited node before the player reveals it.',
        elements: elements('trace', false),
    });
    const scene = scenes.at(-1)!, first = (scene.steps as Json[])[0]!;
    Object.assign(first, { title: ORDERS[0].title, description: `${ORDERS[0].title}: ${ORDERS[0].what}.` });
})();
// ── Explore a grid (number of islands) ──
/**
 * The Illustration: the scan at the start of the second island. The first island is sunk already (its land written
 * to 0, so it can't be counted again); the next 1 found raises count and starts dfs there, which reaches the land
 * beside it and stops at water and at the grid's edge.
 */
const ISLANDS_DIAGRAM = (() => {
    const { grid } = IN.islands;
    const rows = grid.length, cols = grid[0]!.length;
    // The islands, in the order the scan finds them (cells of each, by a flood fill on a copy).
    const g = grid.map(r => [...r]), islands: [number, number][][] = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (g[r]![c] === 1) {
        const cells: [number, number][] = [], st: [number, number][] = [[r, c]];
        while (st.length) { const [y, x] = st.pop()!;if (y < 0 || y >= rows || x < 0 || x >= cols || g[y]![x] !== 1) continue;g[y]![x] = 0;cells.push([y, x]);st.push([y + 1, x], [y - 1, x], [y, x + 1], [y, x - 1]); }
        islands.push(cells);
    }
    const sunk = islands[0]!, [sr, sc] = islands[1]![0]!;
    const now = grid.map((row, r) => row.map((v, c) => sunk.some(([y, x]) => y === r && x === c) ? 0 : v));
    const at = (r: number, c: number) => `grid.${r}.${c}`;
    const nbrs: [string, number, number][] = [['down', sr + 1, sc], ['up', sr - 1, sc], ['right', sr, sc + 1], ['left', sr, sc - 1]];
    const inside = nbrs.filter(([, r, c]) => r >= 0 && r < rows && c >= 0 && c < cols);
    const land = inside.filter(([, r, c]) => now[r]![c] === 1), water = inside.filter(([, r, c]) => now[r]![c] !== 1);
    const edge = nbrs.filter(([, r, c]) => !(r >= 0 && r < rows && c >= 0 && c < cols)).map(([d]) => d);
    return {
        title: 'num_islands(grid): each new 1 starts an island; dfs sinks all of it',
        layout: 'row', gap: 'lg', align: 'center',
        given: ['grid'],
        items: [
            { kind: 'matrix', id: 'grid', label: 'grid', rows: now, indices: true },
            { kind: 'group', id: 'state', layout: 'column', align: 'start', gap: 'sm', items: [
                { kind: 'value', id: 'count', label: 'count', value: 2, tone: 'accent' },
                { kind: 'value', id: 'call', label: 'now', value: `dfs(${sr}, ${sc})` },
            ] },
        ],
        highlights: [
            { targets: sunk.map(([r, c]) => at(r, c)), tone: 'muted' },
            { targets: at(sr, sc), tone: 'accent' },
            ...(land.length ? [{ targets: land.map(([, r, c]) => at(r, c)), tone: 'good', style: 'outline' }] : []),
            ...(water.length ? [{ targets: water.map(([, r, c]) => at(r, c)), tone: 'bad', style: 'outline' }] : []),
        ],
        ranges: [{ id: 'island1', from: at(sunk[0]![0], sunk[0]![1]), to: at(Math.max(...sunk.map(x => x[0])), Math.max(...sunk.map(x => x[1]))), label: 'island 1: sunk to 0', side: 'bottom', style: 'box', tone: 'muted' }],
        pointers: [{ id: 'here', to: at(sr, sc), label: `a new 1 → count = 2`, side: 'top', tone: 'accent' }],
        links: land.map(([d, r, c]) => ({ id: `go-${d}`, from: at(sr, sc), to: at(r, c), label: d, tone: 'good' })),
        // (A caption holds at most 160 characters.)
        caption: `Writing 0 marks a cell visited: island 1 can't be counted twice. From (${sr}, ${sc}) dfs goes ${land.map(x => x[0]).join(', ')}; ${[...water.map(x => x[0] + ' is water'), ...edge.map(d => d + ' is off the grid')].join(', ')}.`.slice(0, 160),
    };
})();
(() => {
    const { grid } = IN.islands;
    const rows = grid.length, cols = grid[0]!.length;
    const trace = islandsTrace(grid);
    const count = end(trace).count as number;
    const ISLAND = ['#77bfae', '#b69bea', '#e6a96b', '#8fc06b', '#7fb3e6', '#e67db0'];
    const cell = (col: string) => `arrayAt(${tr(col)}, idx)`;
    const islandColor = Array.from({ length: count }, (_, k) => `${cell('island')} == ${k + 1} ? '${ISLAND[k % ISLAND.length]}' : `).join('');
    const x0 = -4.2, y0 = 2.7, size = 1.05;
    pattern({
        id: 'matrix-traversal', title: 'Explore a grid (matrix traversal)', file: 'num_islands.py', source: ISLANDS_SOURCE, structure: ISLANDS_DIAGRAM,
        runTitle: 'Count the islands (num_islands)',
        input: { grid }, trace,
        sections: [
            section(ISLANDS_SOURCE, 'isl-setup', 'The grid\'s size, and no islands yet', 'def num_islands(', 'count = 0', {
                hint: 'Read the grid\'s rows and columns once; the count grows by one per island found.' }),
            section(ISLANDS_SOURCE, 'isl-edge', 'Off the grid: nothing to do', 'def dfs(', 'return', {
                hint: 'A neighbour of an edge cell can lie outside the grid; the search just stops there.' }),
            section(ISLANDS_SOURCE, 'isl-water', 'Water, or land already sunk: stop', 'if grid[r][c] != 1', 'return', {
                hint: 'Only unvisited land goes on: water ends the island, and a sunk cell was counted already.' }),
            section(ISLANDS_SOURCE, 'isl-sink', 'Sink the cell, then spread to its four neighbours', 'grid[r][c] = 0', 'dfs(r, c - 1)', {
                hint: 'Overwriting the 1 with 0 is the visited mark; the four calls reach every land cell joined to this one.',
                prompt: 'Explain why setting grid[r][c] = 0 before the four recursive calls keeps the search from looping, and why each cell is sunk at most once.' }),
            section(ISLANDS_SOURCE, 'isl-scan', 'Each unvisited 1 starts a new island', 'for r in range(rows)', 'return count', {
                hint: 'Scan every cell; a 1 still standing belongs to no island counted so far, so it starts one and dfs sinks the rest of it.' }),
        ],
        annotations: [
            doc('num_islands', '`num_islands(grid)` returns how many islands the grid holds: groups of 1s joined up, down, left or right. O(rows · cols).'),
            doc('grid', 'The map: `1` is land, `0` water. The search overwrites the land it visits with `0`, so the grid is changed.'),
            doc('rows', 'The number of rows.'),
            doc('cols', 'The number of columns.'),
            doc('count', 'Islands found so far.'),
            doc('dfs', '`dfs(r, c)` sinks the island holding cell `(r, c)`: that cell and every land cell joined to it.'),
            doc('r', 'The row of the cell looked at.'),
            doc('c', 'The column of the cell looked at.'),
            docExpr(ISLANDS_SOURCE, 'if r < 0 or r >= rows', 'r < 0 or r >= rows or c < 0 or c >= cols', 'The cell is off the grid: a neighbour of an edge cell.'),
            docExpr(ISLANDS_SOURCE, 'if grid[r][c] != 1', 'grid[r][c] != 1', 'Water, or land this search already sank: nothing more to reach from here.'),
            docExpr(ISLANDS_SOURCE, 'grid[r][c] = 0', 'grid[r][c] = 0', 'The visited mark: the cell is sunk, so no later call or scan counts it again.'),
            docBlock(ISLANDS_SOURCE, 'dfs(r + 1, c)', 'dfs(r, c - 1)', 'The four neighbours: down, up, right, left. Diagonal cells don\'t join an island.'),
            docExpr(ISLANDS_SOURCE, 'if grid[r][c] == 1', 'grid[r][c] == 1', 'Land no earlier search reached: the start of a new island.'),
            docBlock(ISLANDS_SOURCE, 'for r in range(rows)', 'dfs(r, c)', 'Every cell is scanned once and sunk at most once, so the whole count, the recursion included, costs O(rows · cols).'),
        ],
        markdown: `# Explore a grid (matrix traversal)

**Signal:** a 2D grid: islands, flood fill, regions, shortest moves.

Treat each cell as a node whose neighbours are the cells up, down, left and right, then run DFS or BFS from it. Here: scan every cell, and when one is still land, count a new island and run a **depth-first search** from it: visit every land neighbour, recursively, marking each cell visited by overwriting it with 0 (a flood fill). Overwriting is the visited mark, so no cell is counted twice. Check bounds before you look at a neighbour.

Each island gets its own colour as the search visits it, and each visited cell points back at the cell that reached it, so the search shows as a tree; pink cells are still on the recursion stack. Every cell is scanned once and visited at most once: O(rows × cols).

${MD_TAIL}

**Practice:** Number of Islands, Flood Fill, Max Area of Island, Surrounded Regions, Rotting Oranges (BFS).`,
        prompt: 'Explain the grid as a graph, overwriting as the visited mark, and why each cell is handled once. Ask the learner to predict which cells the next dfs call reaches before the player reveals it.',
        elements: [
            // The grid as a graph: one node per cell, laid out in rows and columns, showing the value the code holds.
            {
                id: 'grid', type: 'graph', label: 'grid', lengthExpr: String(rows * cols), valueExpr: cell('cells'),
                positionExpr: [`${x0} + mod(idx, ${cols}) * ${size}`, `${y0} - floor(idx / ${cols}) * ${size}`, '0'],
                nodeShape: 'rect', nodeWidth: 0.9, nodeHeight: 0.9, nodeCornerRadius: 0.12, valueLabel: 'inside', showIndices: false,
                // Gold where dfs() is, pink on its recursion stack, an island's colour once visited, sand for land, dark water.
                colorExpr: `idx == ${tr('cur')} ? '${GOLD}' : (${cell('stack')} == 1 ? '${PINK}' : (${islandColor}(${cell('cells')} == 1 ? '#c8b98a' : '#2c4256')))`,
                // A visited cell points back at the cell whose dfs() reached it.
                connectTo: { indexExpr: cell('from'), pinned: true, arrow: true, bendExpr: '0', color: '#e8e6da' },
                markers: [marker('scan', tr('scan'), BLUE, `${tr('scan')} >= 0 and ${tr('cur')} < 0`)],
            },
            // Row and column numbers, so a cell reads as its (r, c).
            ...grid.map((_, r) => ({ id: `row-${r}`, type: 'text', text: String(r), position: [x0 - 0.8, y0 - r * size, 0], color: '#8aa0b8', fontSize: 12 })),
            ...grid[0]!.map((_, c) => ({ id: `col-${c}`, type: 'text', text: String(c), position: [x0 + c * size, y0 + 0.75, 0], color: '#8aa0b8', fontSize: 12 })),
            label('count', `concat('count = ', ${tr('count')})`, [4.4, 1.6, 0]),
            { ...label('rc', `${tr('r')} < 0 ? '(r, c): —' : concat('(r, c) = (', ${tr('r')}, ', ', ${tr('c')}, ')')`, [4.4, 1.6, 0],
                ['grid', `${tr('r')} < 0 ? -1 : ${tr('r')} * ${cols} + ${tr('c')}`]) },
        ],
    });
})();
/**
 * The backtracking Illustration: the subsets decision tree (one node a backtrack call, its subset; an edge the number
 * chosen) at the moment after an undo: the deepest branch is recorded, path.pop() has walked back up, and the next
 * choice from there is about to be tried. Recorded calls, the path still open, and the one next.
 */
const BACKTRACKING_DIAGRAM = (() => {
    const { nums } = IN.subsets;
    // Walk the calls in the order made, up to the first time a pop lands on a node that has a sibling choice left.
    const order: number[][] = [];
    const walk = (start: number, path: number[]) => { order.push([...path]);for (let i = start; i < nums.length; i++) walk(i + 1, [...path, nums[i]!]); };
    walk(0, []);
    const key = (xs: number[]) => xs.join(',');
    const deepest = order.findIndex(p => p.length === nums.length);       // [1, 2, 3]: recorded, then popped back
    const next = order[deepest + 1]!;                                       // the next call: [1, 3]
    const back = next.slice(0, -1);                                         // where the pops landed: path = [1]
    const recorded = new Set(order.slice(0, deepest + 1).map(key));
    const open = new Set(back.map((_, k) => key(back.slice(0, k))).concat(key(back)));
    type T = {id: string; value: string; edge?: string; tone?: string; children: T[]};
    const node = (path: number[], start: number): T => {
        const k = key(path);
        return { id: `s${k.replace(/,/g, '_') || 'e'}`, value: path.length ? path.join(' ') : '∅',
            ...(path.length ? { edge: `+${path.at(-1)}` } : {}),
            ...(k === key(next) ? { tone: 'accent' } : open.has(k) ? { tone: 'warn' } : recorded.has(k) ? { tone: 'good' } : { tone: 'muted' }),
            children: nums.slice(start).map((v, j) => node([...path, v], start + j + 1)) };
    };
    const id = (xs: number[]) => `s${key(xs).replace(/,/g, '_') || 'e'}`;
    return {
        title: `After the undo: [${order[deepest]!.join(', ')}] recorded, pops back to [${back.join(', ')}], next tries ${next.at(-1)}`,
        layout: 'column', gap: 'md',
        given: ['tree'],
        items: [
            { kind: 'tree', id: 'tree', label: 'one call per subset: + is the choice', binary: false, root: node([], 0) },
            { kind: 'group', id: 'state', layout: 'row', align: 'start', gap: 'lg', items: [
                { kind: 'stack', id: 'path', label: 'path', items: back.map((v, i) => ({ id: `p${i}`, value: v, tone: 'warn' })), note: `${nums.length - back.length} popped` },
                { kind: 'array', id: 'out', label: 'out', labelAt: 'left', indices: false, items: order.slice(0, deepest + 1).map((p, i) => ({ id: `o${i}`, value: p.length ? `[${p.join(',')}]` : '[]', tone: 'good' })),
                    note: `${deepest + 1} of ${order.length}` },
            ] },
        ],
        pointers: [{ id: 'next', to: `tree.${id(next)}`, label: `next: append ${next.at(-1)}`, side: 'bottom', tone: 'accent' }],
        // (A caption holds at most 160 characters.)
        caption: 'Choose (append), explore (recurse), un-choose (pop). The pop is what lets one path list try every branch: 2^n subsets, each recorded once.',
    };
})();
/**
 * Backtracking's prep step: one shared path, by hand on the scene's nums: choose (append), record a copy, undo (pop)
 * so the next number takes its place; then the usual mistake, recording path itself. Its diagram draws the end.
 */
const BACKTRACKING_STEPS = (() => {
    const { nums } = IN.subsets, [a, b, c] = nums as [number, number, number];
    const S = prepUndoSource(nums), pr = prepColumn('choose-undo'), text = prepText(pr);
    return [prepStep('backtracking', {
        id: 'choose-undo', title: 'choose, record a copy, undo', description: `One shared list, path, built by hand on nums = [${nums.join(', ')}]: append to choose, record a copy, pop to undo so another number takes its place. Then recording path itself, and what that does.`,
        file: 'choose_record_undo.py', source: S, trace: prepUndoTrace(nums),
        structure: {
            title: 'Copies stay as recorded; path itself keeps changing',
            given: ['path'],
            layout: 'column', gap: 'md',
            items: [
                { kind: 'stack', id: 'path', label: 'path', items: [{ id: 'p0', value: a, tone: 'warn' }], note: 'after the last append' },
                { kind: 'array', id: 'out', label: 'out', labelAt: 'left', items: [
                    { id: 'o0', value: `[${a}]`, tone: 'good' }, { id: 'o1', value: `[${a},${b}]`, tone: 'good' }, { id: 'o2', value: `[${a},${c}]`, tone: 'good' },
                    { id: 'o3', value: `[${a}]`, tone: 'bad' }] },
            ],
            links: [{ id: 'same', from: 'out.o3', to: 'path.p0', line: 'dashed', tone: 'bad', label: 'the same list, not a copy' }],
            // (A caption holds at most 160 characters.)
            caption: `out[3] was recorded as [] but reads [${a}]: it is path. Copies (path[:]) keep what they held. Every append is undone by one pop.`,
        },
        sections: [
            section(S, 'cu-setup', 'One shared path', 'def choose_record_undo(', 'out, path = [], []', { hint: 'out holds the answers; path is the one candidate being built.' }),
            section(S, 'cu-choose', 'Choose and record', `# choose ${a}`, `# record a copy of [${a}, ${b}]`, { hint: 'Append to choose; record path[:], a copy frozen as it is now.' }),
            section(S, 'cu-undo', 'Undo, and choose another in its place', `# undo ${b}: back to`, `# undo ${a}: back to []`, {
                hint: 'pop takes off exactly what the last append added, so the next number can take its place.',
                prompt: 'Explain why each pop restores path to exactly what it was before the matching append, and why that lets one list serve every branch.' }),
            section(S, 'cu-alias', 'The mistake: no copy', '# wrong: no copy', 'return out', {
                hint: 'Appending path itself stores the list, not its contents: it changes whenever path does.',
                prompt: 'Explain what out[3] holds after path changes, and what every recorded subset would be if subsets appended path instead of path[:].' }),
        ],
        annotations: [
            doc('choose_record_undo', 'Backtracking\'s three moves by hand, without recursion: choose (append), record a copy, undo (pop).'),
            doc('out', 'The answers recorded so far.'), doc('path', 'The one candidate being built, shared by every choice.'),
            docExpr(S, `# record a copy of [${a}]`, 'path[:]', 'A new list with path\'s items as they are now; later appends and pops don\'t touch it.'),
            docExpr(S, `# undo ${b}: back to`, 'path.pop()', 'Takes off the last item: exactly what the last append added.'),
            docExpr(S, '# wrong: no copy', 'out.append(path)', 'Stores the list itself: out and path now share it.'),
        ],
        elements: [
            array('path-list', 'path', [-3.5, 2.2, 0], { from: pr('path'), color: GOLD }),
            text('path', [-4, -3.0, 0]), text('out', [-4, -3.0, 0]), text('note', [3.2, -3.0, 0], `${pr('alias')} == 1`),
        ],
    })];
})();
// ── Backtracking: subsets, one call per subset ──
(() => {
    const { nums } = IN.subsets;
    const { trace, parents } = subsetsTrace(nums);
    const parent = `dataTable('subsetCalls', idx, 'p')`;
    const on = (col: string, i: string) => `arrayAt(${tr(col)}, ${i}) == 1`;
    pattern({
        prep: BACKTRACKING_STEPS,
        id: 'backtracking', title: 'Try, undo, retry (backtracking)', file: 'subsets.py', source: SUBSETS_SOURCE, structure: BACKTRACKING_DIAGRAM,
        runTitle: 'All subsets (subsets)',
        callEntryLine: 4,
        input: { nums }, trace, more: { data: { subsetCalls: parents.map(p => ({ p })) }, steps: [], locations: [] },
        sections: [
            section(SUBSETS_SOURCE, 'bt-start', 'One list of answers, one shared path', 'def subsets(', 'out, path = [], []', {
                hint: 'Every call works on the same path, so nothing is copied until an answer is recorded.' }),
            section(SUBSETS_SOURCE, 'bt-record', 'Every path is an answer: record a copy', 'def backtrack(start)', 'out.append(path[:])', {
                hint: 'For subsets each call records what it has, before choosing anything more. Record a copy: the path keeps changing.',
                prompt: 'Explain why this appends path[:] rather than path, and what out would hold without the copy.' }),
            section(SUBSETS_SOURCE, 'bt-choose', 'Choose: try each number from start on', 'for i in range(start, len(nums))', 'path.append(nums[i])', {
                hint: 'Only numbers from start on, so a subset is built in one order and never appears twice.' }),
            section(SUBSETS_SOURCE, 'bt-explore', 'Explore: everything that extends this choice', 'backtrack(i + 1)', null, {
                hint: 'The call answers for every subset starting with this path, using only later numbers.' }),
            section(SUBSETS_SOURCE, 'bt-undo', 'Un-choose: put the path back', 'path.pop()', null, {
                hint: 'The path has to be as it was, so that the next number can take this one\'s place.',
                prompt: 'Explain why popping here is what makes one shared path work across the whole tree, using the call stack on screen.' }),
            section(SUBSETS_SOURCE, 'bt-run', 'Start from nothing, and return them all', 'backtrack(0)', 'return out', {
                hint: 'The first call starts with an empty path and every number available.' }),
        ],
        annotations: [
            doc('subsets', `\`subsets(nums)\` returns every subset of \`nums\`: 2ⁿ of them, in O(n · 2ⁿ) time, since each is copied once.`),
            doc('nums', 'The numbers to choose from. Assumed distinct, so that no subset comes twice.'),
            doc('out', 'Every subset recorded so far, each its own copy.'),
            doc('path', 'The one choice in progress, shared by all the calls: appended to on the way down, popped on the way back.'),
            doc('backtrack', '`backtrack(start)` records the path, then extends it with each number from `start` on. There is one call per subset, and the stack is at most n + 1 calls deep.'),
            doc('start', 'The first index this call may choose from. It only moves forward, which keeps each subset in one order.'),
            doc('i', 'The index being tried as the next number in the path.'),
            docExpr(SUBSETS_SOURCE, 'out.append(path[:])', 'path[:]', 'A copy, in O(n). Appending `path` itself would store the same list every time, and it ends up empty.'),
            docExpr(SUBSETS_SOURCE, 'for i in range(start, len(nums))', 'range(start, len(nums))', 'Only later numbers. Empty once `start` reaches the end, which is what ends a branch: there is no explicit base case.'),
            docExpr(SUBSETS_SOURCE, 'path.append(nums[i])', 'nums[i]', 'The choice: this number is in every subset under this branch.'),
            docExpr(SUBSETS_SOURCE, 'backtrack(i + 1)', 'i + 1', 'From the next index on, so this number can\'t be chosen again, and earlier ones aren\'t revisited.'),
            docExpr(SUBSETS_SOURCE, 'path.pop()', 'path.pop()', 'The undo. It takes off exactly what `path.append` added, as everything the call below added has already been popped.'),
            docBlock(SUBSETS_SOURCE, 'def backtrack(start)', 'path.pop()', 'One call per subset, so 2ⁿ calls. Together they are the decision tree on screen: each number is either in or out.'),
        ],
        markdown: `# Try, undo, retry (backtracking)

**Signal:** generate all permutations, subsets or combinations, or place pieces under constraints (N-Queens, Sudoku, word search).

Build a candidate one choice at a time, with one shared \`path\`:

1. **Choose:** append a number to \`path\`.
2. **Explore:** recurse to extend it, using only later numbers.
3. **Un-choose:** pop it, so \`path\` is back as it was and the next number can take its place.

For subsets every call's \`path\` is an answer, so each call records it first. The calls form a **decision tree**: each node is one call, labelled with the path it recorded, under the call that chose its last number. Gold is where the code is, pink calls are waiting on a deeper choice, and teal calls have recorded their subset. ${nums.length} numbers give 2^${nums.length} = ${parents.length} calls, one per subset.

Other problems add **pruning**: skip a choice, or a whole branch, that already breaks a constraint. The worst case stays exponential; pruning is what makes it practical.

${MD_TAIL}

**Practice:** Subsets, Permutations, Combination Sum, Word Search, N-Queens.`,
        prompt: 'Explain choose / explore / un-choose and why path must be undone. Ask the learner to predict the next subset recorded, and what path looks like after each pop, before the player reveals it.',
        elements: [
            {
                id: 'calls', type: 'graph', label: 'backtrack calls', lengthExpr: tr('count'), valueExpr: `arrayAt(${tr('text')}, idx)`,
                treeLayout: { type: 'tidy', parentExpr: parent, origin: [0.4, 3.4, 0], spacing: 2.45, levelGap: 1.3 },
                nodeShape: 'rect', nodeWidth: 2.2, nodeHeight: 0.72, nodeCornerRadius: 0.16, valueLabel: 'inside', showIndices: false, axisLabels: 'plane',
                colorExpr: `idx == ${tr('cur')} ? '#9a7420' : (${on('stack', 'idx')} ? '#8a3f68' : (${on('done', 'idx')} ? '#2f7d66' : '#4a5560'))`,
                connectTo: { indexExpr: parent, pinned: true, bendExpr: '0', color: '#7f93aa',
                    colorExpr: `${on('stack', 'idx')} and ${on('stack', parent)} ? '${PINK}' : ''`, highlightExpr: `${on('stack', 'idx')} and ${on('stack', parent)}` },
            },
            array('nums', 'nums', [-3.2, -2.0, 0], { from: inp('nums'), labelSide: 'left',
                markers: [marker('start', tr('start'), TEAL, `${tr('start')} >= 0 and ${tr('start')} < ${nums.length}`), marker('i', tr('i'), PINK, `${tr('i')} >= 0`)] }),
            // The one shared path: grows on choose, shrinks on un-choose.
            array('path', 'path', [-3.2, -3.7, 0], { from: tr('path'), labelSide: 'left', highlightExpr: `idx == count(${tr('path')}) - 1 and (${tr('line')} == 7 or ${tr('line')} == 8)` }),
            // The backtrack calls waiting, the running one on top, each by its start: the path the pink calls trace on the tree.
            { id: 'stack', type: 'stack', itemType: 'number', origin: [7.2, 0.6, 0], cellSize: 1.35, fontSize: 16, showIndices: false,
                lengthExpr: `arrayCount(${tr('frames')})`, valueExpr: `arrayAt(${tr('frames')}, idx)`, color: PINK, label: 'call stack', containerColor: TEAL },
            // out: every subset recorded so far, the newest lit as line 5 appends it.
            array('out', 'out', [-3.2, -5.5, 0], { from: tr('outText'), itemType: 'text', cellSize: 2.1, arrayColumns: 4, arrayHeight: 2.5, arrayCellHeight: 0.8, showIndices: false, color: '#b69bea', labelSide: 'left', highlightExpr: `idx == ${tr('out')} - 1 and ${tr('line')} == 5` }),
            { ...label('start', `${tr('start')} < 0 ? 'start: —' : concat('start = ', ${tr('start')})`, [4.6, -3.6, 0], ['calls', `${tr('cur')}`]), codeRef: { file: 'backtracking', line: 4 } },
            { ...label('i', `${tr('i')} < 0 ? 'i: —' : concat('i = ', ${tr('i')})`, [4.6, -3.6, 0], ['nums', tr('i')]), codeRef: { file: 'backtracking', line: 6 } },
            { ...label('numsi', `${tr('i')} < 0 ? 'nums[i]: —' : concat('nums[i] = ', arrayAt(${inp('nums')}, ${tr('i')}))`, [4.6, -3.6, 0], ['nums', tr('i')]), codeRef: { file: 'backtracking', line: 7 } },
            { ...label('pathv', `concat('path = ', ${tr('pathText')})`, [4.6, -3.6, 0]), codeRef: { file: 'backtracking', lineExpr: `${tr('line')} == 9 ? 9 : 7` } },
            { ...label('outlen', `concat('len(out) = ', ${tr('out')})`, [4.6, -3.6, 0]), codeRef: { file: 'backtracking', line: 5 } },
        ],
    });
})();

// ── Trie ──
/**
 * trie.py's Structure diagram, one frame per function. build: the words and the trie they make, one node per prefix,
 * the ends of words marked. starts_with and search: each query's walk, where it stops and what it returns; the walk
 * for "ca" is lit, the node where "ca" ends is not a word's end, so search says False where starts_with says True.
 */
const TRIE_DIAGRAM = (() => {
    const { words, queries, searches } = IN.trie;
    const nodeOf = (w: string) => `trie.${w}`;
    const walk = (q: string) => {
        let k = 0;
        while (k < q.length && words.some(w => w.startsWith(q.slice(0, k + 1)))) k++;
        return k;
    };
    const says = (q: string, full: boolean) => {
        const k = walk(q);
        if (k < q.length) return { value: `False: no "${q[k]}" under "${q.slice(0, k)}"`, tone: 'bad' };
        if (!full) return { value: `True: walked "${q}"`, tone: 'good' };
        return words.includes(q) ? { value: 'True: a word ends here', tone: 'good' } : { value: `False: "${q}" is not a word's end`, tone: 'bad' };
    };
    const lit = 'ca';
    return {
        title: 'build(words), starts_with, search',
        gap: 'lg',
        given: ['words'],
        items: [
            { kind: 'group', id: 'build', function: 'build', frame: true, title: 'build(words)', layout: 'column', align: 'start', gap: 'sm', items: [
                { kind: 'array', id: 'words', label: 'words', labelAt: 'left', items: words.map(w => `"${w}"`), indices: false },
                { kind: 'trie', id: 'trie', words },
                { kind: 'value', id: 'saved', label: `${words.reduce((n, w) => n + w.length, 0)} letters stored as`, value: `${new Set(words.flatMap(w => [...w].map((_, i) => w.slice(0, i + 1)))).size} nodes` },
            ] },
            { kind: 'group', id: 'starts_with', function: 'starts_with', frame: true, title: 'starts_with(root, prefix)', layout: 'column', align: 'start', gap: 'sm', items:
                queries.map((q, i) => ({ kind: 'value', id: `sw${i}`, label: `starts_with("${q}")`, ...says(q, false) })) },
            { kind: 'group', id: 'search', function: 'search', frame: true, title: 'search(root, word)', layout: 'column', align: 'start', gap: 'sm', items:
                searches.map((q, i) => ({ kind: 'value', id: `se${i}`, label: `search("${q}")`, ...says(q, true) })) },
        ],
        highlights: [
            { targets: [...lit].map((_, i) => nodeOf(lit.slice(0, i + 1))), tone: 'accent' },
        ],
        caption: `Words sharing a prefix share its nodes. "${lit}" (lit) is a path, so starts_with is True, but no word ends there, so search is False. O(length).`,
    };
})();
(() => {
    const { words, queries, searches } = IN.trie;
    const { trace, nodes } = trieTrace(words, queries), lookups = trieSearchTrace(words, searches);
    // Each node's letter and parent; the graph lays the nodes made so far out as a tidy tree (treeLayout), so
    // the trie re-lays itself as an insert adds a branch.
    const table = nodes.map(n => ({ ch: n.ch, parent: n.parent }));
    const nd = (col: string) => `dataTable('trieNodes', idx, '${col}')`;
    // The trie over one run's columns: one node per prefix, its letter inside; teal where a word ends, gold where
    // the code is. The walk from the root to the current node is lit.
    const trie = (c: (col: string) => string): Json => {
        const onPath = `arrayAt(${c('onPath')}, idx) == 1`;
        return {
            id: 'root', type: 'graph', label: 'trie', lengthExpr: c('count'), valueExpr: nd('ch'),
            treeLayout: { type: 'tidy', parentExpr: nd('parent'), origin: [4.9, 3.3, 0], spacing: 1.35, levelGap: 1.25 },
            nodeShape: 'rect', nodeWidth: 0.8, nodeHeight: 0.8, nodeCornerRadius: 0.4, valueLabel: 'inside', showIndices: false,
            colorExpr: `idx == ${c('cur')} ? '${GOLD}' : (arrayAt(${c('ends')}, idx) == 1 ? '${TEAL}' : '')`,
            connectTo: { indexExpr: nd('parent'), pinned: true, bendExpr: '0', color: '#7f93aa',
                colorExpr: `${onPath} ? '${GOLD}' : ''`, highlightExpr: onPath },
            markers: [marker('node', c('cur'), PINK)],
        };
    };
    const sr = (col: string) => `dataTable('trie_search', frame, '${col}')`;
    const searchLine = (text: string) => lineOf(TRIE_SOURCE, text, 'def search');
    // On a return line of a lookup (math.js compares strings as numbers, so test the line, not the result).
    const returned = `(${sr('line')} == ${searchLine('return False')} or ${sr('line')} == ${searchLine('return node.end')}) and ${sr('qi')} >= 0`;
    const searchElements: Json[] = [
        array('searches', 'searches', [-5.4, 2.9, 0], { from: inp('searches'), itemType: 'string', labelSide: 'top', highlightExpr: `idx == ${sr('qi')}` }),
        array('word', 'word', [-3.4, -0.2, 0], { from: sr('text'), itemType: 'character', markers: [marker('ch', sr('ci'), PINK, `${sr('ci')} >= 0`)] }),
        trie(sr),
        { ...label('ch', `${sr('ci')} < 0 ? 'ch: —' : concat('ch = ', ${sr('ch')})`, [-3.6, -4.0, 0]),
            connectTo: [{ object: 'word', indexExpr: sr('ci') }], codeRef: { file: 'trie', line: searchLine('for ch in word') } },
        { ...label('cond', `${sr('cond')} < 0 ? 'ch in node.children: —' : (${sr('cond')} == 1 ? 'ch in node.children → True' : 'ch in node.children → False')`, [-3.6, -4.0, 0], undefined, `${sr('line')} == ${searchLine('if ch not in')}`),
            codeRef: { file: 'trie', line: searchLine('if ch not in') } },
        { ...label('end', `${sr('line')} == ${searchLine('return node.end')} and ${sr('qi')} >= 0 ? concat('node.end = ', ${sr('result')}) : 'node.end: —'`, [4.6, -4.0, 0], undefined, `${sr('line')} == ${searchLine('return node.end')} and ${sr('qi')} >= 0`),
            codeRef: { file: 'trie', line: searchLine('return node.end') } },
        { ...label('answer', `${returned} ? concat('search(', arrayAt(${inp('searches')}, ${sr('qi')}), ') → ', ${sr('result')}) : 'search: —'`, [4.6, -4.0, 0], undefined, returned),
            codeRef: { file: 'trie', lineExpr: `${sr('line')} == ${searchLine('return False')} ? ${searchLine('return False')} : ${searchLine('return node.end')}` } },
    ];
    pattern({
        id: 'trie', title: 'Build trie', file: 'trie.py', source: TRIE_SOURCE, structure: TRIE_DIAGRAM,
        input: { words, queries, searches }, trace, cameraX: 0.5,
        more: {
            data: { trieNodes: table, trie_search: lookups },
            steps: [{
                id: 'search', title: 'Search for whole words', description: 'search walks the word like starts_with, then checks that a word ends at the last node.',
                descriptionExpr: `dataTable('trie_search', frame, 'message')`,
                remove: [{ id: '*' }, { type: 'slider' }],
                sliders: [{ id: 'frame', label: 'Execution state', min: 0, max: lookups.length - 1, step: 1, default: 0 }],
                codeRef: { file: 'trie', lineExpr: `dataTable('trie_search', frame, 'line')` },
                add: searchElements,
            }],
            locations: lookups.map((f, snapshot) => ({ line: f.line, scene: 'trie', step: 'search', snapshot, label: `search · ${f.message}` })),
        },
        markdown: `# Build trie

**Signal:** autocomplete, "starts with", word search over many words, or longest common prefix.

A **trie** stores words letter by letter down a tree: each node maps a letter to a child, so a path from the root spells a prefix, and words that share a prefix share that path. A node also records whether a word **ends** there (teal): "do" ends inside "dog".

Inserting walks the word from the root, creating the nodes that are missing; \`starts_with\` walks the prefix and fails at the first missing letter. \`search\` (next step) walks the same way, then also needs a word to **end** at the last node: "ca" is a prefix here, but not a stored word. All three cost O(length of the word), however many words are stored. Here ${words.length} words need ${nodes.length - 1} letter nodes instead of ${words.reduce((n, w) => n + w.length, 0)} letters.

${MD_TAIL}

**Practice:** Implement Trie, Design Add and Search Words Data Structure, Word Search II, Longest Common Prefix, Replace Words.`,
        prompt: 'Explain shared prefixes and the end-of-word marker. Ask the learner to predict which nodes an insert creates, where a starts_with walk fails, and why search("ca") is False while starts_with("ca") is True, before the player reveals it.',
        sections: [
            section(TRIE_SOURCE, 'trie-node', 'A node: children and an end mark', 'class Node:', 'self.end = False', {
                hint: 'Each node maps a letter to the child below it, and records whether a word ends here.' }),
            section(TRIE_SOURCE, 'trie-insert-start', 'Insert each word from the root', 'def build(', 'node = root', {
                hint: 'Every insert starts at the root, which stands for the empty prefix.' }),
            section(TRIE_SOURCE, 'trie-insert-walk', 'Walk the word, creating missing nodes', 'for ch in word:', 'node = node.children[ch]', {
                hint: 'Follow the child for each letter; create it only if it is missing, so shared prefixes are stored once.',
                prompt: 'Explain why an insert creates nodes only after the first letter that is not yet a child, using "cart" after "car" as the example.' }),
            section(TRIE_SOURCE, 'trie-insert-end', 'Mark where the word ends', 'node.end = True', 'return root', {
                hint: 'The last node of the word gets the end mark, even if longer words continue below it.' }),
            section(TRIE_SOURCE, 'trie-prefix', 'starts_with: walk the prefix', 'def starts_with(', 'return True', {
                hint: 'A missing letter means no word starts with the prefix; reaching the end means some word does.' }),
            section(TRIE_SOURCE, 'trie-search-walk', 'search: walk the word', 'def search(', 'node = node.children[ch]', {
                hint: 'The same walk as starts_with: fail at the first missing letter.' }),
            section(TRIE_SOURCE, 'trie-search-end', 'search: a word must end here', 'return node.end', null, {
                hint: 'A path alone is only a prefix; the end mark says a whole word stops here.',
                prompt: 'Explain why search returns node.end rather than True, with "ca" as the example: a prefix of "car", but not a stored word.' }),
        ],
        annotations: [
            doc('Node', 'One trie node: one prefix of the stored words.'),
            doc('children', 'A dict from a letter to the child node that extends this prefix by that letter.'),
            doc('end', '`True` when a stored word ends at this node: "do" ends inside "dog".'),
            doc('build', '`build(words)` returns the root of a trie holding every word. O(total letters).'),
            doc('starts_with', '`starts_with(root, prefix)` says whether some stored word starts with `prefix`. O(len(prefix)).'),
            doc('search', '`search(root, word)` says whether `word` itself is stored, not just as a prefix. O(len(word)).'),
            doc('words', 'The words to store.'),
            doc('root', 'The root node: the empty prefix every walk starts from.'),
            doc('node', 'The node the walk is at: the prefix read so far.'),
            doc('ch', 'The letter being followed.'),
            doc('prefix', 'The prefix looked up.'),
            doc('word', 'The word being inserted.', { source: TRIE_SOURCE, start: 'def build(', end: 'return root' }),
            doc('word', 'The word looked up.', { source: TRIE_SOURCE, start: 'def search(', end: 'return node.end' }),
            docExpr(TRIE_SOURCE, 'self.children = {}', '{}', 'No children yet: a new node is a leaf.'),
            docExpr(TRIE_SOURCE, 'if ch not in node.children', 'ch not in node.children', 'No node for this letter below the current prefix yet.'),
            docExpr(TRIE_SOURCE, 'node.children[ch] = Node()', 'Node()', 'A new node: the prefix extended by `ch`, stored once for every word that shares it.'),
            docBlock(TRIE_SOURCE, 'for ch in word:', 'node = node.children[ch]', 'One step per letter, however many words are stored: O(len(word)).'),
            docExpr(TRIE_SOURCE, 'node.end = True', 'node.end = True', 'A word stops here; longer words may still continue below.'),
            (() => { const line = lineOf(TRIE_SOURCE, 'return False'), col = TRIE_SOURCE.split('\n')[line - 1]!.indexOf('False');
                return { line, col, endCol: col + 5, text: 'A letter of the prefix is missing: no stored word starts with it.' }; })(),
            docExpr(TRIE_SOURCE, 'return True', 'True', 'Every letter of the prefix is a path from the root: some stored word starts with it.'),
            (() => { const line = lineOf(TRIE_SOURCE, 'return False', 'def search('), col = TRIE_SOURCE.split('\n')[line - 1]!.indexOf('False');
                return { line, col, endCol: col + 5, text: 'A letter is missing: the word is not stored, nor any word starting with it.' }; })(),
            docExpr(TRIE_SOURCE, 'return node.end', 'node.end', 'The path exists; it is a stored word only if one ends here. `search("ca")` is False, though `starts_with("ca")` is True.'),
        ],
        elements: [
            array('words', 'words', [-5.4, 2.9, 0], { from: inp('words'), itemType: 'string', labelSide: 'top', highlightExpr: `idx == ${tr('wi')}` }),
            array('queries', 'queries', [-5.4, 0.6, 0], { from: inp('queries'), itemType: 'string', labelSide: 'top', highlightExpr: `idx == ${tr('qi')}` }),
            // The letters being walked: the word while building, the prefix while searching.
            { ...array('word', 'word', [-3.4, -1.7, 0], { from: tr('text'), itemType: 'character', markers: [marker('ch', tr('ci'), PINK, `${tr('ci')} >= 0`)] }), visibleExpr: `${tr('phase')} == 0` },
            { ...array('prefix', 'prefix', [-3.4, -1.7, 0], { from: tr('text'), itemType: 'character', markers: [marker('ch', tr('ci'), PINK, `${tr('ci')} >= 0`)] }), visibleExpr: `${tr('phase')} == 1` },
            trie(tr),
            // ch, wired to its letter in whichever row is being walked.
            { ...label('ch', `${tr('ci')} < 0 ? 'ch: —' : concat('ch = ', ${tr('ch')})`, [-3.6, -4.0, 0]),
                connectTo: [{ object: 'word', indexExpr: `${tr('phase')} == 0 ? ${tr('ci')} : -1` }, { object: 'prefix', indexExpr: `${tr('phase')} == 1 ? ${tr('ci')} : -1` }],
                codeRef: { file: 'trie', lineExpr: `${tr('phase')} == 1 ? 19 : 10` } },
            { ...label('cond', `${tr('cond')} < 0 ? 'ch in node.children: —' : (${tr('cond')} == 1 ? 'ch in node.children → True' : 'ch in node.children → False')`, [-3.6, -4.0, 0], undefined, `${tr('line')} == 11 or ${tr('line')} == 20`),
                codeRef: { file: 'trie', lineExpr: `${tr('phase')} == 1 ? 20 : 11` } },
            { ...label('answer', `${tr('line')} == 21 or (${tr('line')} == 23 and ${tr('phase')} == 1) ? concat('starts_with(', arrayAt(${inp('queries')}, ${tr('qi')}), ') → ', ${tr('result')}) : 'starts_with: —'`, [4.6, -4.0, 0], undefined, `${tr('line')} == 21 or (${tr('line')} == 23 and ${tr('phase')} == 1)`),
                codeRef: { file: 'trie', lineExpr: `${tr('line')} == 21 ? 21 : 23` } },
        ],
    });
    const scene = scenes.at(-1)!, first = (scene.steps as Json[])[0]!;
    Object.assign(first, { title: 'Build and check prefixes', description: 'Insert each word, then walk each query with starts_with.' });
})();
// ── Topological sort: DFS post-order, then Kahn's in-degrees, on one course graph ──
/**
 * The Illustration: the course graph (an edge from a prerequisite to the course that needs it), and each algorithm at
 * its telling moment, under its function. Kahn's: course 0 just taken, its dependents' in-degrees down to 0, so they
 * join the queue. DFS: the first course finished (the end of the deepest path) is the first appended, the courses on
 * the path still open; reversed at the end, that order is a valid one.
 */
const TOPO_DIAGRAM = (() => {
    const { n, prerequisites } = IN.topo;
    const graph: number[][] = Array.from({ length: n }, () => []);
    const indeg = Array<number>(n).fill(0);
    for (const [course, pre] of prerequisites) { graph[pre]!.push(course);indeg[course]!++; }
    // Kahn's, one node taken.
    const kIn = [...indeg], queue = kIn.flatMap((d, c) => d === 0 ? [c] : []), first = queue.shift()!;
    for (const nxt of graph[first]!) if (--kIn[nxt]! === 0) queue.push(nxt);
    // DFS, until the first course is done.
    const state = Array<number>(n).fill(0), path: number[] = [];
    let done = -1;
    const dfs = (v: number): boolean => {
        state[v] = 1;path.push(v);
        for (const w of graph[v]!) { if (state[w] === 0 && dfs(w)) return true; }
        state[v] = 2;done = v;return true;
    };
    dfs(0);
    const word = ['new', 'on path', 'done'];
    const cells = (id: string, xs: (number | string)[], tone: (k: number) => string | undefined) => xs.map((v, k) => ({ id: `${id}${k}`, value: v, ...(tone(k) ? { tone: tone(k) } : {}) }));
    return {
        title: 'Two ways to order by dependencies: take what is free (Kahn), or finish what is needed (DFS)',
        layout: 'column', gap: 'md',
        given: ['g'],
        items: [
            { kind: 'graph', id: 'g', label: 'prerequisite → course', directed: true,
                nodes: Array.from({ length: n }, (_, c) => ({ id: String(c), ...(c === first ? { tone: 'good' } : c === done ? { tone: 'accent' } : {}) })),
                edges: prerequisites.map(([course, pre]) => [String(pre), String(course)]) },
            { kind: 'group', id: 'ways', layout: 'row', align: 'start', gap: 'md', items: [
                { kind: 'group', id: 'kahn', function: 'find_order', frame: true, title: `find_order: course ${first} taken`, layout: 'column', align: 'start', gap: 'sm', items: [
                    { kind: 'array', id: 'indegree', label: 'indegree', labelAt: 'left', function: 'find_order', items: cells('i', kIn, k => graph[first]!.includes(k) && kIn[k] === 0 ? 'good' : k === first ? 'muted' : undefined) },
                    { kind: 'queue', id: 'queue', label: 'queue', function: 'find_order', items: queue.map(c => ({ id: `q${c}`, value: c })) },
                    { kind: 'array', id: 'korder', label: 'order', labelAt: 'left', indices: false, function: 'find_order', items: [{ id: `k${first}`, value: first, tone: 'good' }] },
                ] },
                { kind: 'group', id: 'dfs', function: 'find_order_dfs', frame: true, title: `find_order_dfs: course ${done} finished first`, layout: 'column', align: 'start', gap: 'sm', items: [
                    { kind: 'array', id: 'state', label: 'state', labelAt: 'left', function: 'find_order_dfs', items: cells('s', state.map(x => word[x]!), k => state[k] === 1 ? 'warn' : state[k] === 2 ? 'accent' : undefined) },
                    { kind: 'array', id: 'dorder', label: 'order', labelAt: 'left', indices: false, function: 'find_order_dfs', items: [{ id: `d${done}`, value: done, tone: 'accent' }], note: 'reversed at the end' },
                ] },
            ] },
        ],
        links: [
            ...graph[first]!.filter(c => kIn[c] === 0).map(c => ({ id: `freed${c}`, from: `g.${first}`, to: `g.${c}`, tone: 'good', label: 'in-degree → 0' })),
        ],
        // (A caption holds at most 160 characters.)
        caption: `Kahn takes a course once nothing it needs is left; DFS appends one after all that need it, so reversed it's an order too. O(V + E) each.`,
    };
})();
(() => {
    const { n, prerequisites } = IN.topo;
    const dfs = topoDfsTrace(n, prerequisites), kahn = topoTrace(n, prerequisites);
    // Lay the courses out by layer (longest prerequisite chain), so every edge points rightward.
    const layer = new Array(n).fill(0) as number[];
    for (let pass = 0; pass < n; pass++) for (const [c, p] of prerequisites) layer[c] = Math.max(layer[c]!, layer[p]! + 1);
    const nodes = dfs.graph.map((next, i) => {
        const same = layer.map((l, j) => [l, j] as const).filter(([l]) => l === layer[i]).map(([, j]) => j);
        return { next, x: -4.6 + layer[i]! * 2.6, y: 2.3 - (same.indexOf(i) - (same.length - 1) / 2) * 1.6 };
    });
    const nd = (col: string) => `dataTable('topoNodes', idx, '${col}')`;
    // Each function's lines, found by their text, so the code can be edited without renumbering.
    const dfsLine = (text: string) => topoLine(text, topoLine('def find_order_dfs') - 1);
    const kahnLine = (text: string) => topoLine(text, topoLine('def find_order(') - 1);
    const ref = (line: number) => ({ file: 'topological-sort', line });
    // The course graph, coloured by each step's state: gold where the code is, pink waiting (on the DFS path, or
    // queued), teal done (finished, or in order); the edge being followed is lit and used edges dim.
    const courses = (c: (col: string) => string): Json => {
        const current = `idx == ${c('from')} and to == ${c('to')}`;
        return {
            id: 'courses', type: 'graph', label: 'courses', lengthExpr: String(n), valueExpr: 'idx',
            positionExpr: [nd('x'), nd('y'), '0'],
            nodeShape: 'rect', nodeWidth: 0.9, nodeHeight: 0.9, nodeCornerRadius: 0.45, valueLabel: 'inside', showIndices: false,
            colorExpr: `idx == ${c('node')} ? '${GOLD}' : (arrayAt(${c('state')}, idx) == 2 ? '${TEAL}' : (arrayAt(${c('state')}, idx) == 1 ? '${PINK}' : ''))`,
            connectTo: { indexExpr: nd('next'), pinned: true, arrow: true, bendExpr: '0', color: '#7f93aa',
                colorExpr: `${current} ? '${GOLD}' : (slot < arrayAt(${c('seen')}, idx) ? '#3b4654' : '')`, highlightExpr: current },
        };
    };
    const dfsElements = (c: (col: string) => string): Json[] => [
        courses(c),
        array('state', 'state', [-4.2, -1.3, 0], { from: c('state'), markers: [marker('node', c('node'), GOLD, `${c('node')} >= 0`)] }),
        array('order', 'order', [-4.2, -2.8, 0], { from: c('order'), color: '#b69bea', highlightExpr: `idx == count(${c('order')}) - 1 and ${c('line')} == ${dfsLine('order.append(node)')}` }),
        // The dfs calls waiting, the running course on top: the path the pink courses trace on the graph.
        { id: 'stack', type: 'stack', itemType: 'number', origin: [5.7, 0.7, 0], cellSize: 1.35, fontSize: 16, showIndices: false,
            lengthExpr: `arrayCount(${c('stack')})`, valueExpr: `arrayAt(${c('stack')}, idx)`, color: PINK, label: 'call stack', containerColor: TEAL },
        { ...label('result', `concat('order[::-1] = ', ${c('result')})`, [4.6, -3.6, 0]), codeRef: ref(dfsLine('return order[::-1]')) },
        { ...label('c', `${c('c')} < 0 ? 'c: —' : concat('c = ', ${c('c')})`, [4.6, -3.6, 0], ['courses', c('c')]), codeRef: ref(dfsLine('for c in range(n)')) },
        { ...label('node', `${c('node')} < 0 ? 'node: —' : concat('node = ', ${c('node')})`, [4.6, -3.6, 0], ['courses', c('node')]), codeRef: ref(dfsLine('def dfs(node)')) },
        { ...label('nxt', `${c('nxt')} < 0 ? 'nxt: —' : concat('nxt = ', ${c('nxt')})`, [4.6, -3.6, 0], ['courses', c('nxt')]), codeRef: ref(dfsLine('for nxt in graph[node]')) },
        { ...label('state-node', `${c('node')} < 0 ? 'state[node]: —' : concat('state[node] = ', arrayAt(${c('state')}, ${c('node')}))`, [4.6, -3.6, 0], ['state', c('node')]), codeRef: ref(dfsLine('state[node] = 1')) },
    ];
    const kahnElements = (c: (col: string) => string): Json[] => {
        const counted = kahnLine('indegree[course] += 1'), relaxed = kahnLine('indegree[nxt] -= 1');
        return [
            courses(c),
            array('indegree', 'indegree', [-4.2, -1.3, 0], { from: c('indeg'),
                highlightExpr: `idx == ${c('nxt')} and (${c('line')} == ${counted} or ${c('line')} == ${relaxed})`,
                markers: [marker('nxt', c('nxt'), PINK, `${c('nxt')} >= 0`)] }),
            array('queue', 'queue', [-4.2, -2.8, 0], { from: c('queue') }),
            array('order', 'order', [-4.2, -4.3, 0], { from: c('order'), color: '#b69bea', highlightExpr: `idx == count(${c('order')}) - 1 and ${c('line')} == ${kahnLine('order.append(node)')}` }),
            { ...label('node', `${c('node')} < 0 ? 'node: —' : concat('node = ', ${c('node')})`, [4.6, -3.6, 0], ['courses', c('node')]), codeRef: ref(kahnLine('node = queue.popleft()')) },
            { ...label('nxt', `${c('nxt')} < 0 ? 'nxt: —' : concat('nxt = ', ${c('nxt')})`, [4.6, -3.6, 0], ['courses', c('nxt')]), codeRef: ref(kahnLine('for nxt in graph[node]')) },
            { ...label('indeg-nxt', `${c('nxt')} < 0 ? 'indegree[nxt]: —' : concat('indegree[nxt] = ', arrayAt(${c('indeg')}, ${c('nxt')}))`, [4.6, -3.6, 0], ['indegree', c('nxt')]),
                codeRef: { file: 'topological-sort', lineExpr: `${c('line')} <= ${counted} ? ${counted} : ${relaxed}` } },
            { ...label('len-order', `concat('len(order) = ', count(${c('order')}), ' of ', ${n})`, [4.6, -3.6, 0]), codeRef: ref(kahnLine('return order if len')) },
        ];
    };
    const kh = (col: string) => `dataTable('topo_kahn', frame, '${col}')`;
    pattern({
        id: 'topological-sort', title: 'Order by dependencies (topological sort)', file: 'course_order.py', source: TOPO_SOURCE, structure: TOPO_DIAGRAM,
        input: { n, prerequisites }, trace: dfs.trace, callEntryLine: dfsLine('def dfs(node)'),
        sections: [
            section(TOPO_SOURCE, 'topo-dfs-setup', 'DFS: build the graph, every course new', 'def find_order_dfs(', 'order = []', {
                hint: 'Each prerequisite becomes an edge from the earlier course to the later one. A course can be new, on the current path, or done.' }),
            section(TOPO_SOURCE, 'topo-dfs-seen', 'Met before: a cycle, or already done', 'def dfs(node)', 'return True', {
                hint: 'A course on the current path means the path has looped back on itself. A finished course needs no more work.',
                prompt: 'Explain why meeting a course on the current path means a cycle, while meeting a finished course does not.' }),
            section(TOPO_SOURCE, 'topo-dfs-visit', 'Finish everything that depends on it first', 'state[node] = 1', 'return False', {
                hint: 'Put the course on the path, then search each course that needs it. A cycle found below stops the whole search.' }),
            section(TOPO_SOURCE, 'topo-dfs-post', 'Then append it', 'state[node] = 2', 'return True', {
                hint: 'A course goes into the list only after everything that depends on it is already there.',
                prompt: 'Explain why appending a course after everything that depends on it, then reversing the list, puts every prerequisite first.' }),
            section(TOPO_SOURCE, 'topo-dfs-run', 'Search from every course, then reverse', 'for c in range(n)', 'return order[::-1]', {
                hint: 'One start may not reach every course, so try them all. The list holds dependents first, so reverse it.' }),
            section(TOPO_SOURCE, 'topo-kahn-count', 'Kahn: build the graph and count what each course waits on', 'def find_order(', 'indegree[course] += 1', {
                hint: 'Each prerequisite adds an edge, and adds one to the count of the course that needs it.' }),
            section(TOPO_SOURCE, 'topo-kahn-start', 'Queue the courses that wait on nothing', 'queue = deque', 'order = []', {
                hint: 'A course with no prerequisites left can be taken right away.' }),
            section(TOPO_SOURCE, 'topo-kahn-walk', 'Take a course, free the ones waiting on it', 'while queue', 'queue.append(nxt)', {
                hint: 'Taking a course removes it from the count of each course that needs it. A count that reaches zero means that course is ready.',
                prompt: 'Explain why every course taken from the queue already has all its prerequisites in order.' }),
            section(TOPO_SOURCE, 'topo-kahn-done', 'Courses left out mean a cycle', 'return order if len', null, {
                hint: 'Courses in a cycle wait on each other forever, so they never join the queue.',
                prompt: 'Explain why comparing len(order) with n detects a cycle.' }),
        ],
        annotations: [
            doc('deque', 'A double-ended queue from `collections`: taking from the front and adding at the back are both O(1).'),
            doc('find_order_dfs', '`find_order_dfs(n, prerequisites)` returns a valid course order by depth-first search, or `[]` if there is a cycle. O(V + E).'),
            doc('find_order', '`find_order(n, prerequisites)` returns a valid course order by counting in-degrees (Kahn), or `[]` if there is a cycle. O(V + E).'),
            doc('dfs', '`dfs(node)` finishes `node` and every course that depends on it. It returns `False` if it finds a cycle.'),
            doc('n', 'The number of courses, numbered `0` to `n − 1`.'),
            doc('prerequisites', 'Pairs `[course, pre]`: `pre` must come before `course`.'),
            doc('course', 'The course that has the prerequisite.'),
            doc('pre', 'The course to take first.'),
            doc('graph', '`graph[pre]` lists the courses that depend on `pre`: the edges pre → course.'),
            doc('state', 'Per course: 0 new, 1 on the current path, 2 done.'),
            doc('indegree', '`indegree[c]` counts the prerequisites of `c` not yet in `order`.'),
            doc('queue', 'The courses ready to take: they wait on nothing.'),
            doc('nxt', 'A course that depends on `node`.'),
            doc('c', 'The course to start a search from.'),
            doc('c', 'A course, kept if it waits on nothing.', { source: TOPO_SOURCE, start: 'queue = deque' }),
            doc('order', 'Courses in post-order: each one after everything that depends on it.', { source: TOPO_SOURCE, start: 'def find_order_dfs(', end: 'return order[::-1]' }),
            doc('order', 'Courses in the order they were taken: every prerequisite comes first.', { source: TOPO_SOURCE, start: 'def find_order(', end: 'return order if len' }),
            doc('node', 'The course this call visits.', { source: TOPO_SOURCE, start: 'def dfs(node)', end: 'order.append(node)' }),
            doc('node', 'The course taken from the queue.', { source: TOPO_SOURCE, start: 'while queue', end: 'queue.append(nxt)' }),
            docExpr(TOPO_SOURCE, 'state = [0] * n', '[0] * n', 'Every course starts new.'),
            docExpr(TOPO_SOURCE, 'if state[node] == 1', 'state[node] == 1', 'This course is on the path that led here, so the path has looped back: a cycle.'),
            docExpr(TOPO_SOURCE, 'if state[node] == 2', 'state[node] == 2', 'An earlier search finished this course. Skipping it keeps the whole run O(V + E).'),
            docExpr(TOPO_SOURCE, 'state[node] = 1', 'state[node] = 1', 'On the path now, before going deeper.'),
            docExpr(TOPO_SOURCE, 'if not dfs(nxt)', 'dfs(nxt)', 'Finish the course that depends on this one first. `False` means a cycle below, and it passes straight up.'),
            docBlock(TOPO_SOURCE, 'for nxt in graph[node]', 'return False', 'A course is searched only once, so each edge is followed once in the whole run: O(V + E).'),
            docExpr(TOPO_SOURCE, 'state[node] = 2', 'state[node] = 2', 'Off the path, and never searched again.'),
            docExpr(TOPO_SOURCE, 'order.append(node)', 'order.append(node)', 'Everything that depends on `node` is already in `order`, so `node` lands after it.'),
            docExpr(TOPO_SOURCE, 'if not dfs(c)', 'dfs(c)', 'One start may not reach every course. A course already done returns at once.'),
            docExpr(TOPO_SOURCE, 'return order[::-1]', 'order[::-1]', 'Reversed, so each course comes before everything that depends on it.'),
            docExpr(TOPO_SOURCE, 'indegree[course] += 1', 'indegree[course] += 1', 'One more prerequisite for this course to wait on.'),
            docExpr(TOPO_SOURCE, 'queue = deque', 'c for c in range(n) if indegree[c] == 0', 'The courses with no prerequisites: they can go first.'),
            docExpr(TOPO_SOURCE, 'node = queue.popleft()', 'queue.popleft()', 'A ready course: all its prerequisites are already in `order`.'),
            docExpr(TOPO_SOURCE, 'indegree[nxt] -= 1', 'indegree[nxt] -= 1', 'One prerequisite of `nxt` is now in `order`.'),
            docExpr(TOPO_SOURCE, 'if indegree[nxt] == 0', 'indegree[nxt] == 0', 'That was its last prerequisite, so it is ready.'),
            docBlock(TOPO_SOURCE, 'while queue', 'queue.append(nxt)', 'Each course is taken once and each edge is counted down once: O(V + E).'),
            docExpr(TOPO_SOURCE, 'return order if len', 'len(order) == n', 'Every course got in. Courses in a cycle never reach in-degree 0, so a cycle leaves `order` short.'),
        ],
        more: {
            data: { topoNodes: nodes, topo_kahn: kahn.trace },
            steps: [{
                id: 'kahn', title: 'Count in-degrees (Kahn)', description: "Kahn's algorithm: count in-degrees, queue the courses that wait on nothing.",
                descriptionExpr: `dataTable('topo_kahn', frame, 'message')`,
                remove: [{ id: '*' }, { type: 'slider' }],
                sliders: [{ id: 'frame', label: 'Execution state', min: 0, max: kahn.trace.length - 1, step: 1, default: 0 }],
                // The code's indegree is the run's indeg column.
                codeRef: { file: 'topological-sort', lineExpr: `dataTable('topo_kahn', frame, 'line')`, codeNames: { indegree: kh('indeg') } },
                add: kahnElements(kh),
            }],
            locations: kahn.trace.map((f, snapshot) => ({ line: f.line, scene: 'topological-sort', step: 'kahn', snapshot, label: `Kahn · ${f.message}` })),
        },
        markdown: `# Order by dependencies (topological sort)

**Signal:** prerequisites, build order, course schedules: "what order satisfies every dependency?", or "is there a cycle?".

Draw each prerequisite as an edge **pre → course**. A valid order puts every course after all its prerequisites. There are two classic ways to find one; each step of this scene plays one of them.

## 1. Depth-first search (DFS)

\`dfs(node)\` first finishes every course that depends on \`node\`, then appends \`node\`, so each course lands in \`order\` **after** everything that needs it. Reversing \`order\` puts every prerequisite first.

A course is pink while it is on the current path, teal once done, and gold where the search is. **Cycle:** the search reaches a pink course again: the path loops back on itself.

## 2. Count in-degrees (Kahn's algorithm)

A course's **in-degree** counts the courses it still waits on.

1. Count every in-degree.
2. Queue every course that waits on nothing.
3. Take a course from the queue and append it to the order. Each edge out of it is one wait fewer for its neighbour; a neighbour whose count reaches **0** joins the queue.

Gold is the course just taken, pink courses are queued, teal ones are in the order, and dimmed edges have been used. **Cycle:** the queue empties before every course is ordered; the rest wait on each other.

## Which one?

| | DFS (post-order) | Kahn (in-degrees) |
|---|---|---|
| Builds the order | back to front, then reversed | front to back, as courses free up |
| Extra state | a state per course, the call stack | an in-degree per course, a queue |
| Detects a cycle | a course met again on the path | courses left over |
| Good for | recursion-friendly code, finding the cycle itself | layers ("what can run now?"), parallel schedules |

Both handle each course and each edge once: **O(V + E)** time, O(V) extra space.

${MD_TAIL}

**Practice:** Course Schedule, Course Schedule II, Alien Dictionary, Parallel Courses, Minimum Height Trees.`,
        prompt: 'Explain both approaches: DFS post-order (a course is appended after everything that depends on it, then the list is reversed) and in-degrees (a course is free once its count reaches zero). Ask the learner to predict the next course ordered, and how each approach notices a cycle.',
        elements: dfsElements(tr),
    });
    const scene = scenes.at(-1)!, first = (scene.steps as Json[])[0]!;
    Object.assign(first, { title: 'Depth-first search (DFS)', description: 'Depth-first search: finish everything that depends on a course, then append it; reverse at the end.' });
})();
// ── Recursion: the call tree, growing as calls are made ──
(() => {
    const { x, n, fib } = IN.recursion;
    const pow = powerTrace(x, n), powMemo = powerMemoTrace(x, n), fb = fibTrace(fib), fbMemo = fibMemoTrace(fib);
    // The call tree over one run's table: gold where the code is, pink waiting on a smaller copy, teal returned.
    const elements = (table: string, calls: string, spacing: number, withX: boolean, defLine: number, halfLine = 0, memoLine = 0): Json[] => {
        const c = (col: string) => `dataTable('${table}', frame, '${col}')`;
        const on = (col: string, i: string) => `arrayAt(${c(col)}, ${i}) == 1`;
        const parent = `dataTable('${calls}', idx, 'p')`;
        return [
            {
                id: 'calls', type: 'graph', label: 'calls', lengthExpr: c('count'), valueExpr: `arrayAt(${c('text')}, idx)`,
                treeLayout: { type: 'tidy', parentExpr: parent, origin: [0, 3.4, 0], spacing, levelGap: 1.3 },
                nodeShape: 'rect', nodeWidth: 2.2, nodeHeight: 0.72, nodeCornerRadius: 0.16, valueLabel: 'inside', showIndices: false, axisLabels: 'plane',
                // A call answered from the memo stands out: it is a whole subtree not walked.
                colorExpr: `idx == ${c('cur')} ? '#9a7420' : (${on('stack', 'idx')} ? '#8a3f68' : (${on('hit', 'idx')} ? '#3f6fa8' : (${on('done', 'idx')} ? '#2f7d66' : '#4a5560')))`,
                // Each call's edge to its caller; the waiting calls' path from the first call is lit.
                connectTo: { indexExpr: parent, pinned: true, bendExpr: '0', color: '#7f93aa',
                    colorExpr: `${on('stack', 'idx')} and ${on('stack', parent)} ? '${PINK}' : ''`, highlightExpr: `${on('stack', 'idx')} and ${on('stack', parent)}` },
            },
            // The current call's arguments, wired to its node; x never changes, n halves (or drops by one or two).
            ...(withX ? [{ ...label('x', `concat('x = ', ${inp('x')})`, [4.6, -3.6, 0], ['calls', `${c('cur')}`]), codeRef: { file: 'recursion', line: defLine } }] : []),
            { ...label('n', `${c('n')} < 0 ? 'n: —' : concat('n = ', ${c('n')})`, [4.6, -3.6, 0], ['calls', `${c('cur')}`]), codeRef: { file: 'recursion', line: defLine } },
            // Fast power's half: the smaller copy's answer, set on line 4 once that call returns.
            ...(withX ? [{ ...label('half', `${c('half')} < 0 ? 'half: —' : concat('half = ', ${c('half')})`, [4.6, -3.6, 0]), codeRef: { file: 'recursion', line: halfLine } }] : []),
            // What has been remembered so far.
            ...(memoLine ? [{ ...label('memo', `concat('memo = ', ${c('memo')})`, [4.6, -3.6, 0]), codeRef: { file: 'recursion', line: memoLine } }] : []),
            label('returned', `${c('result')} < 0 ? 'returned: —' : concat('returned ', ${c('result')})`, [4.6, -3.6, 0]),
            label('depth', `concat('waiting calls: ', sum(${c('stack')}))`, [4.6, -3.6, 0]),
        ];
    };
    /**
     * The recursion Illustration: two smaller-copy shapes side by side. fib's call tree branches twice a call, so the
     * same copy is solved again (the repeats muted: what a memo answers at once); power calls itself once on half the
     * exponent, a chain about log n long, each return combined on the way back.
     */
    const RECURSION_DIAGRAM = (() => {
        type T = {id: string; value: number; tone?: string; children: T[]};
        const seen = new Set<number>();
        let id = 0;
        const call = (k: number, repeat = false): T => {
            const again = repeat || (k >= 2 && seen.has(k));
            seen.add(k);
            return { id: `f${id++}`, value: k, ...(again ? { tone: 'muted' } : k === fib ? { tone: 'accent' } : {}),
                children: k < 2 ? [] : [call(k - 1, again), call(k - 2, again)] };
        };
        const root = call(fib);
        const chain: number[] = [];
        for (let k = n; ; k = Math.floor(k / 2)) { chain.push(k);if (k === 0) break; }
        const pw = (k: number): number => k === 0 ? 1 : (pw(Math.floor(k / 2)) ** 2) * (k % 2 ? x : 1);
        const calls = (k: number): number => k < 2 ? 1 : 1 + calls(k - 1) + calls(k - 2);
        return {
            title: `Smaller copies: fib(${fib}) branches and repeats itself; power(${x}, ${n}) halves in one line`,
            layout: 'column', gap: 'md',
            given: ['fibtree'],
            items: [
                { kind: 'group', id: 'g_fib', function: 'fib', frame: true, title: `fib(${fib}): ${calls(fib)} calls, the muted ones solved before`, layout: 'column', align: 'center', gap: 'sm', items: [
                    { kind: 'tree', id: 'fibtree', label: 'one call per node: its n', binary: true, root, note: 'muted: fib_memo looks these up' },
                ] },
                { kind: 'group', id: 'g_pow', function: 'power', frame: true, title: `power(${x}, ${n}): one call on half, ${chain.length} calls`, layout: 'column', align: 'start', gap: 'sm', items: [
                    { kind: 'array', id: 'pn', label: 'n', labelAt: 'left', indices: false, items: chain.map((k, i) => ({ id: `n${i}`, value: k, ...(k === 0 ? { tone: 'good' } : k % 2 ? { tone: 'warn' } : {}) })) },
                    { kind: 'array', id: 'pr', label: 'returns', labelAt: 'left', indices: false, items: chain.map((k, i) => ({ id: `r${i}`, value: pw(k), ...(i === 0 ? { tone: 'accent' } : {}) })),
                        note: 'half², ×x if n odd' },
                ] },
            ],
            // (A caption holds at most 160 characters.)
            caption: 'Write the base case, trust the call on a smaller copy, combine. Copies that repeat (fib) want a memo; one copy a call (power) is already fast.',
        };
    })();
    const callsTable = (parents: number[]) => parents.map(p => ({ p }));
    pattern({
        id: 'recursion', title: 'Solve smaller copies (recursion)', file: 'recursion.py', source: RECURSION_SOURCE, structure: RECURSION_DIAGRAM,
        callEntryLine: 1,
        input: { x, n, fib }, trace: pow.trace,
        sections: [
            section(RECURSION_SOURCE, 'rec-power-base', 'The smallest copy answers itself', 'def power(', 'return 1', {
                hint: 'Write the case that needs no recursion first. Any number to the power 0 is 1, and every chain of calls ends here.' }),
            section(RECURSION_SOURCE, 'rec-power-trust', 'Trust the call on half the exponent', 'half = power(x, n // 2)', null, {
                hint: 'Assume the smaller copy returns the right answer, and keep it in a name: it is one call, used twice below.',
                prompt: 'Explain why calling power once and storing half gives about log n calls, while writing power(x, n // 2) * power(x, n // 2) would give about n.' }),
            section(RECURSION_SOURCE, 'rec-power-combine', 'Combine: square it, with one more x if n is odd', 'if n % 2 == 0', 'return half * half * x', {
                hint: 'Halving an odd exponent rounds down and loses one factor of x, so the odd case puts it back.' }),
            section(RECURSION_SOURCE, 'rec-pm-base', 'The same base case', 'def power_memo(', 'return 1', {
                hint: 'A memo changes nothing about the smallest copy. It takes one more parameter, the dictionary shared by every call.' }),
            section(RECURSION_SOURCE, 'rec-pm-check', 'Seen this n before? Answer from the memo', 'if n in memo:', 'return memo[n]', {
                hint: 'Look before doing the work. A repeat ends here, with no smaller copy.',
                prompt: 'Explain why this check never succeeds in fast power, and what that says about when a memo helps.' }),
            section(RECURSION_SOURCE, 'rec-pm-half', 'Otherwise, the smaller copy', 'half = power_memo(', null, {
                hint: 'The same trust as before, passing the same memo along.' }),
            // These lines also stand in fast power above, and sections find the first: where they start is said outright.
            { ...section(RECURSION_SOURCE, 'rec-pm-store', 'Remember the answer, then return it', 'memo[n] = half * half', 'return memo[n]', {
                hint: 'Store before returning, so that the next time n is asked for, the check above answers it.' }), from: lineOf(RECURSION_SOURCE, 'if n % 2 == 0:', 'def power_memo(') },
            section(RECURSION_SOURCE, 'rec-fib-base', 'Fibonacci stops at the first two numbers', 'def fib(', 'return n', {
                hint: 'fib(0) is 0 and fib(1) is 1, which is n itself in both cases.' }),
            section(RECURSION_SOURCE, 'rec-fib-branch', 'Two smaller copies, so the calls branch', 'return fib(n - 1) + fib(n - 2)', null, {
                hint: 'Each call makes two more, and neither knows what the other already worked out.',
                prompt: 'Explain why this line makes the call tree grow exponentially, and which calls are repeated, using the tree on screen.' }),
            section(RECURSION_SOURCE, 'rec-fm-base', 'The same first two numbers', 'def fib_memo(', 'return n', {
                hint: 'The base cases are cheap, so they come before the memo is looked at.' }),
            { ...section(RECURSION_SOURCE, 'rec-fm-check', 'Solved already? Stop here', 'def fib_memo(', 'return memo[n]', {
                hint: 'This is where a repeated call ends, with its whole subtree saved.' }), from: lineOf(RECURSION_SOURCE, 'if n in memo:', 'def fib_memo(') },
            section(RECURSION_SOURCE, 'rec-fm-store', 'Solve each number once, and remember it', 'memo[n] = fib_memo(', 'return memo[n]', {
                hint: 'The two smaller copies share one memo, so whatever the first solves, the second finds.',
                prompt: 'Explain why sharing one memo between the two calls turns exponential work into linear work, using the tree on screen.' }),
        ],
        annotations: [
            doc('power', '`power(x, n)` returns `x` to the power `n`, in O(log n) calls and O(log n) stack depth.'),
            doc('x', 'The base. It stays the same in every call.'),
            doc('n', 'The exponent. It halves on each call, which is what reaches the base case quickly.', { source: RECURSION_SOURCE, start: 'def power(', end: 'return half * half * x' }),
            doc('half', 'This call\'s answer for half the exponent: `x` to the power `n // 2`.'),
            doc('fib', '`fib(n)` returns the `n`th Fibonacci number. Written this way it takes about O(1.6ⁿ) calls, but only O(n) stack depth.'),
            doc('n', 'Which Fibonacci number to return. Each call asks for the two before it.', { source: RECURSION_SOURCE, start: 'def fib(', end: 'return fib(n - 1) + fib(n - 2)' }),
            doc('power_memo', '`power_memo(x, n, memo)` is fast power with a memo. It still makes the same O(log n) calls, and now also holds O(log n) entries, for no saving.'),
            doc('fib_memo', '`fib_memo(n, memo)` returns the `n`th Fibonacci number, solving each number once: O(n) time and O(n) space, down from about O(1.6ⁿ) calls.'),
            doc('memo', 'A dictionary from `n` to its answer. Every call shares this one, so what one call solves, the others can reuse.'),
            doc('n', 'The exponent, and the memo\'s key. It only ever halves, so no value of it comes twice.', { source: RECURSION_SOURCE, start: 'def power_memo(', end: 'memo[n] = half * half * x' }),
            doc('n', 'Which Fibonacci number to return, and the memo\'s key. The same `n` is asked for from different branches.', { source: RECURSION_SOURCE, start: 'def fib_memo(', end: 'memo[n] = fib_memo(' }),
            docExpr(RECURSION_SOURCE, 'if n in memo:', 'n in memo', 'Has this been solved already? A dictionary answers in O(1). In fast power, it never has.'),
            docExpr(RECURSION_SOURCE, 'memo[n] = half * half * x', 'memo[n]', 'The answer is stored here before it is returned.'),
            docExpr(RECURSION_SOURCE, 'memo[n] = fib_memo(', 'fib_memo(n - 2, memo)', 'By now `fib_memo(n - 1, memo)` has solved this, so it ends at the memo. That is the whole saving.'),
            docExpr(RECURSION_SOURCE, 'if n == 0:', 'n == 0', 'The base case: nothing left to multiply. Without it, the calls would never stop.'),
            docExpr(RECURSION_SOURCE, 'half = power(x, n // 2)', 'power(x, n // 2)', 'The one recursive call. This call waits on the stack until the smaller copy returns.'),
            docExpr(RECURSION_SOURCE, 'half = power(x, n // 2)', 'n // 2', 'Halves the exponent, rounding down: `n` falls to 0 in about log₂ n calls.'),
            docExpr(RECURSION_SOURCE, 'if n % 2 == 0:', 'n % 2 == 0', 'An even `n` halves exactly. An odd one rounds down and leaves one `x` over.'),
            docExpr(RECURSION_SOURCE, 'return half * half', 'half * half', 'For an even `n`, the answer is the half times itself: one recursive call, used twice.'),
            docExpr(RECURSION_SOURCE, 'return half * half * x', '* x', 'Puts back the factor the rounded-down halving lost.'),
            docExpr(RECURSION_SOURCE, 'if n < 2:', 'n < 2', 'The base case, for `n` of 0 or 1. Every branch of the tree ends here.'),
            docExpr(RECURSION_SOURCE, 'return fib(n - 1) + fib(n - 2)', 'fib(n - 1)', 'Runs to the bottom of its whole subtree before `fib(n - 2)` starts.'),
            docExpr(RECURSION_SOURCE, 'return fib(n - 1) + fib(n - 2)', 'fib(n - 2)', 'Starts from scratch: it solves again what `fib(n - 1)` already solved. Remembering those answers is dynamic programming.'),
        ],
        more: {
            data: { callsPow: callsTable(pow.parents), callsPowMemo: callsTable(powMemo.parents), callsFib: callsTable(fb.parents), callsFibMemo: callsTable(fbMemo.parents),
                rec_pow_memo: powMemo.trace, rec_fib: fb.trace, rec_fib_memo: fbMemo.trace },
            steps: ([
                ['pow-memo', 'Counterexample: fast power with a memo', 'A memo on a chain: no n comes twice, so it never hits and saves nothing.', 'rec_pow_memo', powMemo.trace.length, 9, elements('rec_pow_memo', 'callsPowMemo', 2.35, true, 9, 14, 16)],
                ['fib', 'Two smaller copies (Fibonacci)', 'Naive Fibonacci: two smaller copies per call, so the call tree branches and repeats work.', 'rec_fib', fb.trace.length, 21, elements('rec_fib', 'callsFib', 2.35, false, 21)],
                ['fib-memo', 'Fibonacci with a memo', 'A memo on a branching tree: each fib(k) is solved once, and a repeat ends at the memo.', 'rec_fib_memo', fbMemo.trace.length, 26, elements('rec_fib_memo', 'callsFibMemo', 2.35, false, 26, 0, 31)],
            ] as const).map(([id, title, description, table, frames, entry, add]) => ({
                id, title, description, descriptionExpr: `dataTable('${table}', frame, 'message')`,
                remove: [{ id: '*' }, { type: 'slider' }],
                sliders: [{ id: 'frame', label: 'Execution state', min: 0, max: frames - 1, step: 1, default: 0 }],
                codeRef: { file: 'recursion', lineExpr: `dataTable('${table}', frame, 'line')`, callsExpr: `dataTable('${table}', frame, 'calls')`, callEntryLine: entry },
                add,
            })),
            locations: [
                ...powMemo.trace.map((f, snapshot) => ({ line: f.line, scene: 'recursion', step: 'pow-memo', snapshot, label: `Counterexample: fast power with a memo · ${f.message}` })),
                ...fb.trace.map((f, snapshot) => ({ line: f.line, scene: 'recursion', step: 'fib', snapshot, label: `Fibonacci · ${f.message}` })),
                ...fbMemo.trace.map((f, snapshot) => ({ line: f.line, scene: 'recursion', step: 'fib-memo', snapshot, label: `Fibonacci with a memo · ${f.message}` })),
            ],
        },
        markdown: `# Solve smaller copies (recursion)

**Signal:** the problem contains smaller copies of itself: trees, nested structures, divide and conquer (merge sort, fast power).

Write the **base case** first, then **trust** the recursive call to solve the smaller copy, and combine its answer. Each call gets its own frame on the call stack until it returns, so depth costs memory.

The scene draws every call as a node of the **call tree**, under the call that made it. Gold is where the code is now, pink calls are waiting for a smaller copy to return, and teal calls have returned, showing their result.

- **Fast power** (this step): \`power(x, n)\` needs one smaller copy, \`power(x, n // 2)\`, so the calls form a chain only about log₂ n long: ${pow.parents.length} calls for n = ${n}, instead of ${n} multiplications.
- **Fibonacci** (next step): \`fib(n)\` needs **two** smaller copies, so the tree branches, and the same copy is solved again and again: fib(${fib}) already makes ${fb.parents.length} calls, and the count grows exponentially. Remembering each answer (memoization) is exactly dynamic programming.

**A memo after each.** Remembering answers (**memoization**) only helps when the same smaller copy is asked for again, and the two functions show both sides:

- **Counterexample, fast power with a memo:** still ${powMemo.parents.length} calls and ${powMemo.hits} hits. A chain never asks for the same \`n\` twice, so the memo saves nothing and costs space.
- **Fibonacci with a memo:** ${fbMemo.parents.length} calls instead of ${fb.parents.length} for fib(${fib}), and the gap widens quickly as n grows: each number is solved once, O(n) instead of exponential. Blue calls ended at the memo.

${MD_TAIL}

**Practice:** Pow(x, n), Merge Two Sorted Lists, Sort an Array (merge sort), Fibonacci Number, Climbing Stairs.`,
        prompt: 'Explain base case, trusting the recursive call, and the call stack. Ask the learner to predict what each call returns before the player reveals it, why naive Fibonacci repeats work, and why a memo helps Fibonacci but not fast power.',
        elements: elements('trace', 'callsPow', 2.35, true, 1, 4),
    });
    const scene = scenes.at(-1)!, first = (scene.steps as Json[])[0]!;
    Object.assign(first, { title: 'One smaller copy (fast power)', description: 'Fast power: one smaller copy per call, so the calls form a short chain.' });
})();

// Simplest first: arrays, strings, stack/queue/heap, linked structures, trees and graphs, then search over choices.
const ORDER = ['overview',
    'prefix-sum', 'hash-map', 'two-pointers', 'sliding-window', 'kadane', 'rotated-search', 'merge-intervals', 'greedy', 'bit-manipulation',   // arrays
    'string-matching', 'trie',                                                                                        // strings
    'monotonic-stack', 'monotonic-queue', 'top-k',                                                                    // stack, queue, heap
    'fast-slow', 'linked-list-reversal',                                                                              // linked structures
    'tree-traversal', 'matrix-traversal', 'topological-sort', 'union-find',            // trees and graphs
    'recursion', 'backtracking', 'dynamic-programming', 'dp-2d'];                                                              // searching over choices                                                // searching over choices
scenes.sort((a, b) => ORDER.indexOf(a.id as string) - ORDER.indexOf(b.id as string));
codeFiles.sort((a, b) => ORDER.indexOf(a.id as string) - ORDER.indexOf(b.id as string));

// Alternatives: functions in the lesson that solve the same problem another way, for Type along's Alternatives view.
// Each group is declared on the file of its first member; a member names its file when it lives elsewhere.
const member = (fn: string, label: string, approach: string, when: string, file?: string): Json =>
    ({ ...(file ? { file } : {}), function: fn, label, approach, when });
const ALTERNATIVES: Record<string, Json[]> = {
    'hash-map': [{
        id: 'two-sum', title: 'Find two numbers that add up to a target',
        prompt: 'Compare the hash map with the two pointers: what each needs of the input (any order against sorted), what each returns (original indices against sorted positions), the time and space each costs, and why the pointers may move inward.',
        members: [
            member('two_sum', 'Hash map: look up the complement', 'One pass, remembering each number\'s index; for each number, looks up target minus it among those seen. O(n) time, O(n) space.',
                'Unsorted input, or when the original indices are wanted.'),
            member('two_sum_sorted', 'Two pointers on a sorted array', 'A pointer at each end: too small moves the left one in, too big the right one. O(n) time, O(1) space, but the input must be sorted.',
                'The input is already sorted, or extra space must be avoided.', 'two-pointers'),
        ],
    }],
    'tree-traversal': [{
        id: 'traverse-tree', title: 'Visit every node of a binary tree',
        prompt: 'Compare the orders: where each visits a node relative to its children (before, between, after, or level by level), what each order is good for (copying a tree, sorted order of a search tree, freeing or evaluating a tree, shortest depth), and recursion against a queue.',
        members: [
            member('preorder', 'Preorder: node, left, right', 'Visits a node before its subtrees, recursively. O(n) time, O(height) stack.', 'Copying or serialising a tree: a parent comes before its children.'),
            member('inorder', 'Inorder: left, node, right', 'Visits a node between its subtrees. On a binary search tree that is sorted order. O(n), O(height) stack.', 'Sorted output from a binary search tree, or checking that it is one.'),
            member('postorder', 'Postorder: left, right, node', 'Visits a node after both subtrees. O(n), O(height) stack.', 'When a node needs its children\'s results first: sizes, heights, deleting a tree.'),
            member('level_order', 'Level order (BFS queue)', 'Visits level by level with a queue, no recursion. O(n) time, O(width) space.', 'Anything by depth: the levels themselves, the nearest node, the shallowest leaf.'),
        ],
    }],
    'topological-sort': [{
        id: 'course-order', title: 'Order courses before the ones that need them',
        prompt: 'Compare the DFS finishing order with Kahn\'s peeling: why reversing finish times gives an order, how each notices a cycle, and which one gives an order level by level.',
        members: [
            member('find_order_dfs', 'DFS finishing order', 'Adds a course once everything after it is done, then reverses the list; reaching a course still on the path is a cycle. O(V + E).',
                'When you already have DFS, or want the cycle found on the path.'),
            member('find_order', 'Kahn: count indegrees', 'Repeatedly takes a course with no prerequisites left; courses that never free up sit on a cycle. No recursion. O(V + E).',
                'When you want cycle detection built in, a level-by-level order, or no recursion.'),
        ],
    }],
    'recursion': [
        {
            id: 'power', title: 'Raise x to the power n',
            prompt: 'Compare plain fast exponentiation with the memoized one: whether any subproblem is ever solved twice here, and so whether the memo saves anything. Contrast this with Fibonacci, where it does.',
            members: [
                member('power', 'Halving, plain recursion', 'Squares the result for n // 2, times x when n is odd. One call per level: O(log n) time and stack.', 'Always: each subproblem is solved only once anyway.'),
                member('power_memo', 'Halving, with a memo', 'The same halving, storing each power in a memo. One call per level, so no power is ever asked for twice: the memo adds O(log n) space and saves nothing.',
                    'Never needed here: it shows what memoization cannot help with.'),
            ],
        },
        {
            id: 'fib', title: 'The nth Fibonacci number',
            prompt: 'Compare plain recursion with the memoized one: how many times each subproblem is solved, why the plain one is exponential, and what the memo changes in time and space.',
            members: [
                member('fib', 'Plain recursion', 'Calls itself on n - 1 and n - 2, which repeat the same smaller cases again and again: about 1.6^n calls.', 'Only to see the problem: it is far too slow beyond n of about 35.'),
                member('fib_memo', 'Recursion with a memo', 'The same recursion, storing each answer the first time: every n is solved once. O(n) time and space.', 'When subproblems repeat: this is top-down dynamic programming.'),
            ],
        },
    ],
};
for (const f of codeFiles) if (ALTERNATIVES[f.id as string]) f.alternatives = ALTERNATIVES[f.id as string];
// Each file's Algorithm Recipe (recipes.ts): drawn first on its Illustration tab.
for (const f of codeFiles) if (RECIPES[f.path as string]) f.recipe = RECIPES[f.path as string];

/**
 * Authored transformations between implementations (docs/code-derivations.md): offered from the code in hand by Type
 * along's Derivations section, and to the tutor, who must address every leap when guiding through one.
 */
const CODE_DERIVATIONS: Json[] = [
    {
        "id": "fib-recursive-to-memoized",
        "title": "Introduce memoization",
        "from": {
            "file": "recursion",
            "function": "fib"
        },
        "to": {
            "file": "recursion",
            "function": "fib_memo"
        },
        "intent": "optimize",
        "description": "Plain recursive Fibonacci asks for the same smaller numbers again and again, and redoes all the work below each repeat. Remembering each answer the first time it is computed turns the exponential call tree into a linear chain, at the cost of O(n) memory for the memo.",
        "steps": [
            {
                "id": "identify-repetition",
                "title": "Spot the repeated calls",
                "description": "Read the call tree of fib(n): fib(n - 2) is asked for by fib(n) and again inside fib(n - 1), and the repeats multiply further down.",
                "leap": {
                    "insight": "The same subproblem is solved many times, and fib(k) always has the same answer, so each answer could be reused instead of recomputed.",
                    "reasoning": "fib depends only on its argument: no state, no side effects. Two calls with the same k must return the same value, so computing it once and reusing it cannot change the result.",
                    "expertPrompt": "Use the call tree on screen: have the learner find a fib(k) that appears more than once, and ask whether the second one could ever return something different. Let them say why not before naming memoization.",
                    "verification": "The learner can point at a repeated call in the tree and explain why reusing its first answer is correct.",
                    "visualization": {
                        "focus": "the repeated fib(k) subtrees in the call tree",
                        "scene": "recursion",
                        "step": "fib"
                    }
                }
            },
            {
                "id": "add-memo",
                "title": "Give every call one shared memo",
                "description": "Add a memo parameter, a dictionary from n to fib(n), and pass the same dictionary to both recursive calls. The base case stays as it was.",
                "code": "def fib_memo(n, memo):\n    if n < 2:\n        return n\n    return fib_memo(n - 1, memo) + fib_memo(n - 2, memo)"
            },
            {
                "id": "check-memo",
                "title": "Look in the memo before doing the work",
                "description": "After the base case, return memo[n] if n is already there.",
                "code": "def fib_memo(n, memo):\n    if n < 2:\n        return n\n    if n in memo:\n        return memo[n]\n    return fib_memo(n - 1, memo) + fib_memo(n - 2, memo)",
                "leap": {
                    "insight": "A memo hit replaces an entire recursive subtree with one lookup; because both calls share the memo, every n is computed once, and the exponential tree collapses into a linear chain.",
                    "reasoning": "The first call to reach fib(k) computes and stores it; every later call for k ends at the check. There are only n + 1 distinct values of k, so there are O(n) computed calls in all, against O(φ^n) before.",
                    "expertPrompt": "Switch to the memoized call tree and contrast it with the plain one: which branches stop at the check, and what work each of them skipped. Ask the learner to predict how many calls fib_memo(6) makes before showing it.",
                    "verification": "The learner can explain why returning the stored value is valid and why the call count drops from exponential to linear.",
                    "visualization": {
                        "focus": "branches that end at the memo check",
                        "scene": "recursion",
                        "step": "fib-memo"
                    }
                }
            },
            {
                "id": "store-result",
                "title": "Store the answer before returning it",
                "description": "Compute fib_memo(n - 1, memo) + fib_memo(n - 2, memo), save it in memo[n], then return it, so the next call for n finds it."
            }
        ],
        "concepts": [
            "dsa.recursion",
            "dsa.subproblem",
            "dsa.memoization",
            "dsa.dynamic-programming"
        ],
        "expert": {
            "prompt": "Start from what the learner sees in fib's call tree, not from the word memoization. Keep the code changes small and tied to the step they belong to; spend the time on the two leaps. Close by comparing the cost: O(φ^n) time and O(n) stack before, O(n) time and O(n) memory after."
        }
    },
    {
        "id": "power-to-memoized-power",
        "title": "Counterexample: fast power needs no memo",
        "from": {
            "file": "recursion",
            "function": "power"
        },
        "to": {
            "file": "recursion",
            "function": "power_memo"
        },
        "intent": "alternative",
        "description": "A counterexample, not an optimization: fast power has no overlapping subproblems, so it needs no memo. Apply the move that rescues Fibonacci anyway: give the calls a shared memo, check it first, store each answer. The code is correct, but it never hits: power(x, n) asks for one smaller copy, n // 2, so the calls form a chain on which no n comes twice. A memo only pays where subproblems overlap; here it costs O(log n) memory and saves nothing.",
        "steps": [
            {
                "id": "predict-repeats",
                "title": "Before memoizing, ask what would repeat",
                "description": "Read the call chain of power(2, 13): 13, 6, 3, 1, 0. Before writing any memo, predict how many of these calls a memo could ever answer.",
                "leap": {
                    "insight": "A memo can only answer a call whose argument was already solved, so its value depends entirely on whether the same subproblem comes up twice.",
                    "reasoning": "power(x, n) makes one recursive call, on n // 2, which is strictly smaller than n for every n > 0. Along one chain the arguments only decrease, so each value of n appears at most once.",
                    "expertPrompt": "Show the call chain on screen and ask the learner to predict the number of memo hits before any code changes. Contrast it with the branching Fibonacci tree only after they have committed to a prediction.",
                    "verification": "The learner predicts zero hits and can say why: one smaller copy per call, and the argument only shrinks.",
                    "visualization": {
                        "focus": "the chain of calls 13, 6, 3, 1, 0",
                        "scene": "recursion",
                        "step": "run"
                    }
                }
            },
            {
                "id": "add-memo",
                "title": "Give every call one shared memo",
                "description": "Add a memo parameter, a dictionary from n to x to the power n, and pass the same dictionary to the recursive call. The base case stays as it was.",
                "code": "def power_memo(x, n, memo):\n    if n == 0:\n        return 1\n    half = power_memo(x, n // 2, memo)\n    if n % 2 == 0:\n        return half * half\n    return half * half * x"
            },
            {
                "id": "check-memo",
                "title": "Look in the memo before doing the work",
                "description": "After the base case, return memo[n] if n is already there.",
                "code": "def power_memo(x, n, memo):\n    if n == 0:\n        return 1\n    if n in memo:\n        return memo[n]\n    half = power_memo(x, n // 2, memo)\n    if n % 2 == 0:\n        return half * half\n    return half * half * x"
            },
            {
                "id": "store-result",
                "title": "Store the answer, then count the hits",
                "description": "Save half * half (times x when n is odd) in memo[n] before returning it. Then run it: still 5 calls for power(2, 13), and 0 hits.",
                "leap": {
                    "insight": "Memoization pays only when subproblems overlap. On a chain, every check misses, so the memo adds a lookup per call and O(log n) memory for nothing.",
                    "reasoning": "Each call stores its own n, but no later call in the same run asks for an n that was stored, so every lookup misses. The memo is also keyed by n alone, so it is only correct for one x: reusing it for another base would return wrong answers.",
                    "expertPrompt": "Step through the memoized run and let the learner see every check miss. Ask what shape of call tree would make the memo hit, and point to Fibonacci as the case that has it.",
                    "verification": "The learner can explain why the memo never hits here, why it does for Fibonacci, and what it costs to keep anyway.",
                    "visualization": {
                        "focus": "every memo check missing along the chain",
                        "scene": "recursion",
                        "step": "pow-memo"
                    }
                }
            }
        ],
        "concepts": [
            "dsa.recursion",
            "dsa.subproblem",
            "dsa.memoization"
        ],
        "expert": {
            "prompt": "This is the counterexample to the Fibonacci derivation: the same steps, no payoff. Make the learner predict the hit count before the memo exists, keep the code changes brief, and close on the rule: memoize when subproblems overlap, as in a branching tree, not on a chain."
        }
    },
    {
        "id": "two-sum-to-subarray-sum",
        "title": "From a pair to a range: Two Sum on running sums",
        "from": {
            "file": "hash-map",
            "function": "two_sum"
        },
        "to": {
            "file": "hash-map",
            "function": "subarray_sum"
        },
        "intent": "generalize",
        "description": "Two Sum looks for an earlier number that completes the current one. Subarray sum asks the same question of running sums: a range i..j sums to target exactly when an earlier running sum equals the current one minus target. Keep the dictionary and the lookup, swap the numbers for running sums, seed the sum before the array starts, and count every match instead of returning the first.",
        "steps": [
            {
                "id": "same-question",
                "title": "See the range as a difference of two running sums",
                "description": "The sum of nums[i..j] is the running sum after j minus the running sum before i. Asking for a range that sums to target is asking for an earlier running sum equal to running_sum - target.",
                "leap": {
                    "insight": "A range sum is a pair problem in disguise: two running sums whose difference is target, just as Two Sum looks for two numbers whose sum is target.",
                    "reasoning": "prefix[j + 1] - prefix[i] = sum(nums[i..j]), so sum(nums[i..j]) = target exactly when prefix[i] = prefix[j + 1] - target. The earlier prefix plays the role of Two Sum's earlier number, and running_sum - target plays the role of target - num.",
                    "expertPrompt": "Put Two Sum's line other = target - num beside the range-sum identity, and ask the learner what has to be 'seen before' when the thing being added up is a range. Let them name the earlier running sum before you write any code.",
                    "verification": "The learner can say which earlier value the dictionary must hold, and why running_sum - target is the key to look up.",
                    "visualization": {
                        "focus": "the running sum and the earlier sum it is matched against",
                        "scene": "hash-map",
                        "step": "subarray-sum"
                    }
                }
            },
            {
                "id": "running-sums",
                "title": "Look up running sums instead of numbers",
                "description": "Keep Two Sum's shape: add each number to a running sum, look up running_sum - target, and remember each running sum by the index it ends at. A match ending at i starts just after the remembered index.",
                "code": "def subarray_sum(nums, target):\n    seen = {}\n    running_sum = 0\n    for i, num in enumerate(nums):\n        running_sum += num\n        other = running_sum - target\n        if other in seen:\n            return [seen[other] + 1, i]\n        seen[running_sum] = i\n    return []"
            },
            {
                "id": "seed-zero",
                "title": "Seed the sum before the array starts",
                "description": "Start the dictionary with the empty prefix, sum 0, ending just before index 0, so a range that starts at index 0 has an earlier running sum to match.",
                "code": "def subarray_sum(nums, target):\n    seen = {0: -1}\n    running_sum = 0\n    for i, num in enumerate(nums):\n        running_sum += num\n        other = running_sum - target\n        if other in seen:\n            return [seen[other] + 1, i]\n        seen[running_sum] = i\n    return []",
                "leap": {
                    "insight": "A range that starts at the very first number subtracts nothing, so it needs an earlier running sum of 0 that the loop never stores on its own.",
                    "reasoning": "For a range 0..j, prefix[0] = 0 is the running sum before the array. The loop only stores sums after adding a number, so without the seed the match running_sum - target = 0 is missed whenever the answer starts at index 0.",
                    "expertPrompt": "Try nums = [3, 1], target = 3 on the unseeded version: the range [3] is missed. Ask the learner what earlier sum it needed and why the loop never stored it.",
                    "verification": "The learner can explain what the seed stands for and give an input that fails without it.",
                    "visualization": {
                        "focus": "the count of 0 that exists before the first number",
                        "scene": "hash-map",
                        "step": "subarray-sum"
                    }
                }
            },
            {
                "id": "count-all",
                "title": "Count every match, not just the first",
                "description": "The problem asks how many ranges sum to target. Store how many times each running sum has appeared, add that count at every step instead of returning, and seed the empty sum with a count of 1.",
                "code": "def subarray_sum(nums, target):\n    count = {0: 1}  # Pretend we've seen sum = 0 once before starting.\n    running_sum = subarray_count = 0\n    for num in nums:\n        running_sum += num\n        subarray_count += count.get(running_sum - target, 0)\n        count[running_sum] = count.get(running_sum, 0) + 1\n    return subarray_count",
                "leap": {
                    "insight": "The same running sum can appear several times, and every earlier occurrence starts a different range that ends here, so the dictionary must hold how many times, not where.",
                    "reasoning": "With zeros or negative numbers the running sum can return to a value it had before. Each earlier position with prefix = running_sum - target begins a distinct range ending at the current index, so the number of ranges ending here is the count of that value, not 0 or 1.",
                    "expertPrompt": "Use nums = [1, -1, 1, -1], target = 0: the running sum hits 0 three times. Ask how many ranges end at the last index, and why an index-valued dictionary cannot answer it.",
                    "verification": "The learner can say why the values became counts, and why the seed became {0: 1}.",
                    "visualization": {
                        "focus": "the count added for each running sum",
                        "scene": "hash-map",
                        "step": "subarray-sum"
                    }
                }
            }
        ],
        "concepts": [
            "dsa.two-sum",
            "dsa.subarray-sum-k",
            "dsa.prefix-sum",
            "dsa.hash-map-lookup"
        ],
        "expert": {
            "prompt": "This derivation ties prefix sums to Two Sum. Lead with the identity, a range sum is a difference of two running sums, and let the learner see the Two Sum lookup in it before any code changes. The three leaps are the substance: the reframing, the seed, and counts instead of indices. Close on the cost: still O(n) time and O(n) memory, now for every range rather than one pair."
        }
    },
    {
        "id": "two-sum-hash-to-two-pointers",
        "title": "Two Sum without a dictionary: use the order",
        "from": {
            "file": "hash-map",
            "function": "two_sum"
        },
        "to": {
            "file": "two-pointers",
            "function": "two_sum_sorted"
        },
        "intent": "alternative",
        "description": "The hash-map Two Sum remembers every number it has passed. When the input is already sorted, the order does that job: start at both ends, and the sum of the pair says which end can never be part of an answer. Same O(n) time, O(1) memory instead of O(n). The price is the sorted input: sorting it yourself costs O(n log n) and loses the original indices.",
        "steps": [
            {
                "id": "order-decides",
                "title": "Let the order rule numbers out",
                "description": "Take the smallest and the largest numbers. If their sum is below target, the smallest number is too small even with the largest partner there is, so it can be dropped; if above, the largest can be dropped.",
                "leap": {
                    "insight": "In a sorted array one comparison rules out a whole number for good, so there is nothing to remember: the order already holds what the dictionary held.",
                    "reasoning": "If nums[left] + nums[right] < target, then nums[left] + nums[k] <= nums[left] + nums[right] < target for every k still in range, so nums[left] has no partner left and can be dropped. The case above target drops nums[right] by the same argument.",
                    "expertPrompt": "Show the two ends on the sorted array and ask: the pair is too small, which number can never be in the answer, and why? Let the learner prove it with the largest remaining partner before moving a pointer.",
                    "verification": "The learner can say which end to move in each case and why the dropped number cannot be part of any pair.",
                    "visualization": {
                        "focus": "the pair at the two ends and the side that moves",
                        "scene": "two-pointers",
                        "step": "prep-which-side"
                    }
                }
            },
            {
                "id": "two-ends",
                "title": "Replace the dictionary with two indices",
                "description": "Drop seen. Start left at 0 and right at the last index, and loop while they have not met, returning the pair when it sums to target."
            },
            {
                "id": "move-one-side",
                "title": "Move the side the sum rules out",
                "description": "Too small: move left up. Too big: move right down. Each step drops one number, so the loop ends within n steps.",
                "code": "def two_sum_sorted(nums, target):\n    left, right = 0, len(nums) - 1\n    while left < right:\n        total = nums[left] + nums[right]\n        if total == target:\n            return [left, right]\n        if total < target:\n            left += 1\n        else:\n            right -= 1\n    return []"
            },
            {
                "id": "the-price",
                "title": "Weigh what the order costs",
                "description": "Both versions are O(n) time; this one needs O(1) memory instead of O(n). But it needs sorted input.",
                "leap": {
                    "insight": "Two pointers only beat the dictionary when the input is already sorted; on unsorted input, sorting first costs O(n log n) and scrambles the indices the problem asks for.",
                    "reasoning": "Sorting is O(n log n), more than the dictionary's O(n). And the answer is two positions in the original array, so you would have to sort (value, index) pairs and report the original indices.",
                    "expertPrompt": "Ask the learner which version they would pick for an unsorted array that must return original indices, and which for a sorted one with tight memory. Make them say the cost in each case.",
                    "verification": "The learner can state when each version wins, with the time and memory cost of both.",
                    "visualization": {
                        "focus": "the two pointers meeting on the sorted array",
                        "scene": "two-pointers",
                        "step": "run"
                    }
                }
            }
        ],
        "concepts": [
            "dsa.two-sum",
            "dsa.two-pointers",
            "dsa.hash-map-lookup"
        ],
        "expert": {
            "prompt": "Two correct answers to one problem, and the input decides between them. Start from what the dictionary is for, remembering what was passed, and let the learner see that sorted order makes that memory unnecessary. Spend the time on the proof that the dropped number has no partner, and close on the trade: O(1) memory for sorted input, the dictionary otherwise."
        }
    },
    {
        "id": "prefix-sums-to-sliding-window",
        "title": "Window sums: from prefix sums to a sliding window",
        "from": {
            "file": "prefix-sum"
        },
        "to": {
            "file": "sliding-window",
            "function": "max_window_sum"
        },
        "intent": "alternative",
        "description": "Every window of k is a range, so prefix sums already give each window's sum in O(1): build the prefix array, then take the best range_sum. That is O(n) time but O(n) memory. Consecutive windows share all but two numbers, so the sum can slide instead: add the number coming in, subtract the one leaving, and the prefix array is no longer needed.",
        "steps": [
            {
                "id": "window-is-range",
                "title": "See each window as a range",
                "description": "The window starting at i covers nums[i..i + k - 1], so its sum is range_sum(prefix, i, i + k - 1).",
                "leap": {
                    "insight": "A fixed-size window is just a range query with a fixed length, so the prefix-sum tool already answers it in O(1).",
                    "reasoning": "range_sum(prefix, i, j) = prefix[j + 1] - prefix[i] is the sum of nums[i..j] for any i <= j; with j = i + k - 1 it is the window starting at i.",
                    "expertPrompt": "Show the prefix-sum run and ask the learner to write the sum of the window starting at i using prefix. Check the k - 1 before moving on.",
                    "verification": "The learner can write a window's sum as a range_sum call with the right end index.",
                    "visualization": {
                        "focus": "one range read off the prefix array",
                        "scene": "prefix-sum",
                        "step": "run"
                    }
                }
            },
            {
                "id": "best-range",
                "title": "Take the best window from the prefix array",
                "description": "Build the prefix array once, then take the maximum range_sum over every start i from 0 to len(nums) - k. O(n) time, O(n) memory.",
                "code": "def max_window_sum(nums, k):\n    prefix = build_prefix(nums)\n    return max(range_sum(prefix, i, i + k - 1) for i in range(len(nums) - k + 1))"
            },
            {
                "id": "slide",
                "title": "Slide the sum instead of storing every prefix",
                "description": "Sum the first window directly. For each next window, add the number that enters on the right and subtract the one that leaves on the left, keeping the best.",
                "code": "def max_window_sum(nums, k):\n    window = sum(nums[:k])\n    best = window\n    for right in range(k, len(nums)):\n        window += nums[right] - nums[right - k]\n        best = max(best, window)\n    return best",
                "leap": {
                    "insight": "Two neighbouring windows differ by one number in and one number out, so each window's sum follows from the last one, and only the current sum needs keeping.",
                    "reasoning": "window(i + 1) = prefix[i + k + 1] - prefix[i + 1] = window(i) + nums[i + k] - nums[i]. Each step uses only the previous sum and two array values, so the O(n) prefix array can go: O(n) time, O(1) memory.",
                    "expertPrompt": "Put two consecutive windows on screen and ask what changed between them. Let the learner derive the update from the two range_sum expressions before showing the loop.",
                    "verification": "The learner can derive the add-one, drop-one update and say why the memory drops to O(1).",
                    "visualization": {
                        "focus": "the number entering and the number leaving the window",
                        "scene": "sliding-window",
                        "step": "run"
                    }
                }
            }
        ],
        "concepts": [
            "dsa.prefix-sum",
            "dsa.range-sum-query",
            "dsa.sliding-window",
            "dsa.max-window-sum"
        ],
        "expert": {
            "prompt": "Both versions are O(n) time; the derivation is about seeing a window as a range and then noticing that neighbouring ranges overlap. Let the learner reuse range_sum first, then derive the sliding update from the difference of two range sums. Close on the trade: prefix sums answer any range, the sliding window answers only consecutive fixed-size ones but in O(1) memory."
        }
    }
    ,
    {
        "id": "binary-search-to-rotated-search",
        "title": "Search a rotated array",
        "from": {
            "file": "rotated-search-binary-search",
            "function": "binary_search"
        },
        "to": {
            "file": "rotated-search",
            "function": "search_rotated"
        },
        "intent": "generalize",
        "description": "Binary search compares the target with nums[mid] to pick a side, and that only works while the whole range is sorted. Rotate the array and the order breaks at one drop, so the comparison can point the wrong way. The drop sits in at most one half, though: the other half is sorted, its two ends say whether the target is inside it, and each step still throws away half. Still O(log n) time and O(1) memory.",
        "steps": [
            {
                "id": "comparison-breaks",
                "title": "See where the plain comparison goes wrong",
                "description": "Run binary_search on a rotated array such as [4, 5, 6, 7, 0, 1, 2] looking for 0: nums[mid] = 7 is bigger, so it searches left of mid, but 0 is on the right.",
                "leap": {
                    "insight": "nums[mid] < target says which side the target is on only when everything left of mid is smaller and everything right of it bigger, and a rotation breaks that.",
                    "reasoning": "The rule \"bigger values are to the right\" holds in a sorted range. In a rotated one the values climb, drop once to the smallest, then climb again, so the right side can hold smaller values than nums[mid].",
                    "expertPrompt": "Have the learner trace binary_search by hand on a rotated array and predict where it looks for a value past the drop. Let them find the wrong turn and say what assumption it made.",
                    "verification": "The learner can show a rotated input where binary_search misses the target and name the assumption that failed.",
                    "visualization": {
                        "focus": "lo, mid and hi on the sorted array, and which half each comparison keeps",
                        "scene": "rotated-search",
                        "step": "binary-search"
                    }
                }
            },
            {
                "id": "one-half-sorted",
                "title": "Find the half that is still sorted",
                "description": "Split lo..hi at mid. The drop is in one half at most, so lo..mid or mid..hi is sorted, and nums[lo] <= nums[mid] says it is the left one.",
                "leap": {
                    "insight": "Whatever the rotation, at least one of the two halves around mid is sorted, and comparing its ends tells which.",
                    "reasoning": "A rotated sorted array has a single place where a value is bigger than the next one. That place is either left of mid or right of it, not both. With no drop between lo and mid, nums[lo] <= nums[mid] and the left half is sorted; otherwise the drop is there and the right half is sorted.",
                    "expertPrompt": "Ask how many times the values go down in a rotated sorted array, then where that one drop can be relative to mid. Let the learner conclude that one half is clean before showing the test.",
                    "verification": "The learner can say why one half must be sorted and which comparison finds it.",
                    "visualization": {
                        "focus": "the sorted half lit between lo and hi",
                        "scene": "rotated-search",
                        "step": "prep-which-half"
                    }
                }
            },
            {
                "id": "decide-in-sorted-half",
                "title": "Decide by the sorted half's ends",
                "description": "If the left half is sorted, the target is in it exactly when nums[lo] <= target < nums[mid]: search there, else on the right. If the right half is sorted, the test is nums[mid] < target <= nums[hi]. Either way half the range goes.",
                "code": "def search_rotated(nums, target):\n    lo, hi = 0, len(nums) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if nums[mid] == target:\n            return mid\n        if nums[lo] <= nums[mid]:\n            if nums[lo] <= target < nums[mid]:\n                hi = mid - 1\n            else:\n                lo = mid + 1\n        else:\n            if nums[mid] < target <= nums[hi]:\n                lo = mid + 1\n            else:\n                hi = mid - 1\n    return -1",
                "leap": {
                    "insight": "Membership can be read off a sorted range from its two ends, so the sorted half answers \"is the target here?\" and the other half gets every other case.",
                    "reasoning": "In a sorted range every value lies between its first and last element, and every value between them that is present lies inside. So the test on the sorted half is exact; when it fails, the target can only be in the other half, even though that half is not sorted. The range still halves each step: O(log n).",
                    "expertPrompt": "Ask the learner to write the test for the sorted left half, then for the sorted right half, checking the strict and non-strict ends against mid. Make them say why the unsorted half needs no test of its own.",
                    "verification": "The learner can write both range tests with the right ends and explain why the search stays O(log n).",
                    "visualization": {
                        "focus": "the sorted half, the target's range test, and the half that is dropped",
                        "scene": "rotated-search",
                        "step": "run"
                    }
                }
            }
        ],
        "concepts": [
            "dsa.binary-search",
            "dsa.rotated-array-search"
        ],
        "expert": {
            "prompt": "Start from the binary search the learner trusts and break it with a rotated input, so the need for a new rule is felt, not told. The heart is the one-drop argument: one half is always sorted. Then the range test on that half, with the ends against mid exact. Close on the cost: still O(log n) and O(1) memory, the same as plain binary search."
        }
    }
];

/** Hoverable terms in the scene text: each linked at its first appearance in a paragraph (automatic matching). */
const g = (markdown: string, aliases?: string[], term?: string): Json => ({ ...(term ? { term } : {}), ...(aliases ? { aliases } : {}), markdown });
const GLOSSARY: Record<string, Json> = {
    'prefix sum': g('A running total: $P[i]$ is the sum of the first $i$ items, with $P[0] = 0$. Any range sum is then a difference, $\\text{sum}(a..b) = P[b+1] - P[a]$, in $O(1)$ after one $O(n)$ pass.', ['prefix sums', 'running total', 'running totals']),
    'hash map': g('A table from keys to values (a Python `dict`) with $O(1)$ average lookup and insert. It turns "have I seen this before?" from a scan into a single lookup.', ['hash maps', 'hash table', 'hash set']),
    'two pointers': g('Two indices moving through the data, often from both ends of a sorted array toward each other. Each step moves one pointer and rules out a whole row of pairs, so all pairs are covered in $O(n)$.', ['two-pointer']),
    'sliding window': g('A contiguous range `[left, right]` that grows on the right and shrinks on the left, keeping its state (a sum, counts) up to date as it moves. Each index enters and leaves once: $O(n)$.', ['sliding windows']),
    "Kadane's algorithm": g('Maximum subarray sum in one pass: at each item, either extend the best run ending just before it or start fresh, $\\text{cur} = \\max(x, \\text{cur} + x)$, keeping the best seen.', ['Kadane'], "Kadane's algorithm"),
    'binary search': g('Searching a sorted range by checking the middle and discarding the half that cannot hold the answer. Halving each time gives $O(\\log n)$ steps.'),
    'greedy': g('Taking the choice that looks best right now and never revisiting it. It is correct only when an exchange argument shows some optimal answer agrees with that choice.', ['greedy algorithm', 'greedy choice']),
    'XOR': g('Exclusive or, `^`: a bit is 1 when exactly one input bit is 1. Since $a \\oplus a = 0$ and $a \\oplus 0 = a$, XOR-ing everything cancels pairs and leaves the odd one out.'),
    'bitmask': g('An integer whose bits mark which items are in a set: bit $i$ set means item $i$ is in. Sets become numbers, and union, intersection and membership become `|`, `&` and shifts.', ['bitmasks']),
    'KMP': g('Knuth–Morris–Pratt string search. A precomputed table says, for each prefix of the pattern, how much of it is also a suffix, so on a mismatch the pattern shifts without re-reading the text: $O(n + m)$.', ['Knuth-Morris-Pratt']),
    'trie': g('A prefix tree: each edge is a character and each path from the root spells a prefix. Words sharing a prefix share its nodes, so a prefix lookup costs its length, not the dictionary size.', ['tries', 'prefix tree']),
    'monotonic stack': g('A stack kept in sorted order: before pushing, pop everything the new item beats. Each popped item has just met its next greater (or smaller) value. Every item is pushed and popped once: $O(n)$.'),
    'monotonic queue': g('A deque kept in decreasing order, with the front the current window maximum. New items pop smaller ones off the back; the front leaves when it slides out of the window.', ['monotonic deque']),
    'deque': g('A double-ended queue: push and pop at both ends in $O(1)$ (Python `collections.deque`).', ['deques']),
    'heap': g('A binary tree in an array where each parent is no larger than its children (a min-heap), so the smallest item is always at the top. Push and pop cost $O(\\log n)$ (Python `heapq`).', ['heaps', 'priority queue']),
    'min-heap': g('A heap with the smallest item on top. To keep the $k$ largest items, a min-heap of size $k$ puts the weakest of them on top, ready to be pushed out.', ['max-heap']),
    'linked list': g('Nodes each holding a value and a pointer to the next node. Inserting or relinking is $O(1)$ once you are at the node, but reaching the $i$-th node takes $i$ steps.', ['linked lists']),
    'tortoise and hare': g("Floyd's cycle detection: one pointer moves one step, the other two. If there is a cycle the fast one laps the slow one and they meet; otherwise the fast one reaches the end.", ['fast and slow pointers', 'fast & slow pointers', "Floyd's algorithm"]),
    'preorder': g('Tree traversal that visits a node before its subtrees: node, left, right. Useful for copying or serializing a tree.', ['pre-order']),
    'inorder': g('Tree traversal that visits the left subtree, then the node, then the right subtree. On a binary search tree it lists the keys in sorted order.', ['in-order']),
    'postorder': g('Tree traversal that visits both subtrees before the node: left, right, node. Useful when a node needs its children\'s results first (sizes, heights, deleting).', ['post-order']),
    'level order': g('Tree traversal level by level from the root, using a queue: breadth-first search on a tree.', ['level-order']),
    'DFS': g('Depth-first search: follow one path as deep as it goes before backing up, by recursion or an explicit stack.', ['depth-first search', 'depth-first']),
    'BFS': g('Breadth-first search: visit everything one step away, then two steps, and so on, using a queue. In an unweighted graph it finds shortest paths.', ['breadth-first search', 'breadth-first']),
    'topological sort': g('An ordering of a directed acyclic graph where every edge points forward: each task comes after everything it depends on. It exists exactly when there is no cycle.', ['topological order', 'topological sorting']),
    'in-degree': g("The number of edges coming into a node: how many prerequisites it still waits on. Kahn's algorithm starts from the nodes with in-degree 0.", ['in-degrees', 'indegree']),
    "Kahn's algorithm": g('Topological sort by repeatedly taking a node with in-degree 0 and removing its outgoing edges. If nodes remain that never reach 0, the graph has a cycle.', ['Kahn'], "Kahn's algorithm"),
    'union-find': g('A structure for grouping items into disjoint sets: `find` returns a set\'s representative (root) and `union` merges two sets. With path compression and union by rank each operation is nearly $O(1)$.', ['disjoint set union', 'disjoint-set', 'DSU']),
    'path compression': g('During `find`, pointing every node on the path straight at the root, so later finds on those nodes take one step.'),
    'union by rank': g('When merging two trees, hanging the shorter under the taller, so trees stay shallow ($O(\\log n)$ height even without path compression).', ['union by size']),
    'recursion': g('A function solving a problem by calling itself on smaller copies of it, until a base case is small enough to answer directly.', ['recursive']),
    'base case': g('The input small enough to answer without recursing. Every recursive call must move toward it, or the recursion never ends.', ['base cases']),
    'call stack': g('The stack of active function calls: each call pushes a frame with its arguments and locals, and returning pops it. Deep recursion is limited by its size.'),
    'memoization': g('Caching a function\'s result for each input so repeated calls return at once. It turns an exponential recursion with overlapping subproblems into a polynomial one: top-down dynamic programming.', ['memoize', 'memoized', 'memo']),
    'backtracking': g('Building a solution one choice at a time and undoing the last choice when it leads nowhere (or after recording a solution), so the same partial state is reused for every branch.'),
    'pruning': g('Abandoning a branch of a search as soon as it is clear it cannot lead to a valid or better answer.'),
    'dynamic programming': g('Solving a problem from the answers to its smaller subproblems, each computed once and stored (in a table or a memo). It applies when subproblems overlap and an optimal answer is built from optimal sub-answers.', ['DP']),
    'subproblem': g('A smaller instance of the same problem, such as the first $i$ houses or the first $i$ and $j$ characters, whose answer helps build the full one.', ['subproblems']),
    'recurrence': g('The rule giving a subproblem\'s answer from smaller ones, such as $dp[i] = \\max(dp[i-1],\\, dp[i-2] + x_i)$. It, together with the base cases, defines the whole table.', ['recurrence relation']),
    'longest common subsequence': g('The longest sequence appearing in both strings in order, not necessarily contiguously. A 2D table where $dp[i][j]$ covers the first $i$ and $j$ characters solves it in $O(nm)$.', ['LCS']),
    'subarray': g('A contiguous run of an array, `a[i..j]`. Unlike a subsequence, no items may be skipped.', ['subarrays']),
    'subsequence': g('Items taken from a sequence in their original order, possibly skipping some. Every subarray is a subsequence, but not the other way round.', ['subsequences']),
    'amortized': g('Averaged over a whole run of operations: a step may occasionally be expensive, but the total over $n$ steps is bounded, such as each item being pushed and popped once, for $O(n)$ overall.', ['amortized cost']),
};
/**
 * The Knowledge Graph: the patterns, the structures they rest on and the problems they solve. Ids are shared with
 * other lessons (dsa.stack, dsa.deque, cs.time-complexity...) so the global graph merges them. Each pattern is
 * referenced at its scene (listed before the problems, so it wins the scene's opening view), and later steps name
 * what they teach, so the focus follows navigation.
 */
type Ref = { scene: number; step?: number; label?: string };
const concept = (id: string, label: string, category: string, o: { glossary?: string; definition?: string; refs?: Ref[] } = {}): Json =>
    ({ id, label, category, ...(o.glossary ? { glossary: o.glossary } : {}), ...(o.definition ? { definition: o.definition } : {}), ...(o.refs ? { refs: o.refs } : {}) });
const at = (scene: number, step: number | undefined, label: string): Ref => (step === undefined ? { scene, label } : { scene, step, label });
const CONCEPTS: Json[] = [
    concept('dsa.pattern-selection', 'Choosing a Pattern', 'technique', { definition: 'Reading the input and the question (sorted? ranges? order? choices?) to pick the pattern that fits before writing any code.', refs: [at(0, 0, 'What are you given?')] }),
    // Patterns
    concept('dsa.prefix-sum', 'Prefix Sum', 'technique', { glossary: 'prefix sum', refs: [at(1, 2, 'Running totals'), at(1, 0, 'Prep: what prefix[m] covers'), at(1, 1, 'Prep: one index off, then fixed')] }),
    concept('dsa.hash-map-lookup', 'Remember What You Have Seen', 'technique', { definition: 'Store each item (or running value) in a hash map as you go, so "have I seen its partner?" is one lookup instead of a scan.', refs: [at(2, 1, 'Find the partner'), at(2, 3, 'Count by prefix'), at(2, 0, 'Prep: what a dict remembers'), at(2, 2, 'Pitfall: recording before the lookup')] }),
    concept('dsa.two-pointers', 'Two Pointers', 'technique', { glossary: 'two pointers', refs: [at(3, 2, 'Squeeze from both ends'), at(3, 0, 'Prep: two indices closing in'), at(3, 1, 'Prep: which index to move')] }),
    concept('dsa.sliding-window', 'Sliding Window', 'technique', { glossary: 'sliding window', refs: [at(4, 2, 'Slide a window'), at(4, 0, 'Prep: the edges of a window'), at(4, 1, 'Prep: one index off, then fixed')] }),
    concept('dsa.kadane', "Kadane's Algorithm", 'technique', { glossary: "Kadane's algorithm", refs: [at(5, 1, 'Best running sum'), at(5, 0, 'Prep: extend or start over'), at(5, 2, 'Pitfall: starting best at 0')] }),
    concept('dsa.binary-search', 'Binary Search', 'technique', { glossary: 'binary search', refs: [at(6, 3, 'Binary search on a rotated array'), at(6, 1, 'Binary search on a sorted array'), at(6, 0, 'Prep: go left or go right'), at(6, 2, 'Prep: go left or go right on a rotated array'), at(6, 4, 'Pitfall: one comparison off')] }),
    concept('dsa.interval-merging', 'Merging Intervals', 'technique', { definition: 'Sort intervals by start, then sweep once: an interval that starts before the current one ends extends it, otherwise it starts a new one.', refs: [at(7, 1, 'Merge overlapping ranges'), at(7, 0, 'Prep: merge or start new')] }),
    concept('dsa.greedy', 'Greedy', 'technique', { glossary: 'greedy', refs: [at(8, 1, 'Can you reach the end (Jump Game I)'), at(8, 0, 'Prep: stuck, or a farther reach')] }),
    concept('dsa.bit-manipulation', 'Bit Manipulation', 'technique', { definition: 'Working on the bits of integers directly: XOR to cancel pairs, masks to represent sets, shifts to multiply and divide by powers of two.', refs: [at(9, 0, 'Flip bits')] }),
    concept('dsa.xor', 'XOR', 'concept', { glossary: 'XOR' }),
    concept('dsa.bitmask', 'Bitmask', 'concept', { glossary: 'bitmask' }),
    concept('dsa.kmp', 'KMP String Matching', 'technique', { glossary: 'KMP', refs: [at(10, 0, 'Find a word fast')] }),
    concept('dsa.monotonic-stack', 'Monotonic Stack', 'technique', { glossary: 'monotonic stack', refs: [at(12, 0, 'Next bigger value')] }),
    concept('dsa.monotonic-queue', 'Monotonic Queue', 'technique', { glossary: 'monotonic queue', refs: [at(13, 0, 'Max of every window')] }),
    concept('dsa.fast-slow-pointers', 'Fast & Slow Pointers', 'technique', { glossary: 'tortoise and hare', refs: [at(15, 0, 'Tortoise and hare'), at(15, 1, 'Why phase 2 finds the entrance')] }),
    concept('dsa.linked-list-reversal', 'Linked List Reversal', 'technique', { definition: 'Walk the list once, pointing each node back at the one before it, with three pointers: previous, current and next.', refs: [at(16, 0, 'Flip the links')] }),
    concept('dsa.tree-traversal', 'Tree Traversal', 'technique', { definition: 'Visiting every node of a tree once, in an order chosen by when a node is handled relative to its subtrees.', refs: [at(17, undefined, 'Walk a tree')] }),
    concept('dsa.preorder', 'Preorder', 'technique', { glossary: 'preorder', refs: [at(17, 0, 'Preorder')] }),
    concept('dsa.inorder', 'Inorder', 'technique', { glossary: 'inorder', refs: [at(17, 1, 'Inorder')] }),
    concept('dsa.postorder', 'Postorder', 'technique', { glossary: 'postorder', refs: [at(17, 2, 'Postorder')] }),
    concept('dsa.dfs', 'Depth-First Search', 'technique', { glossary: 'DFS', refs: [at(17, 0, 'DFS on a tree')] }),
    concept('dsa.bfs', 'Breadth-First Search', 'technique', { glossary: 'BFS', refs: [at(17, 3, 'Level order')] }),
    concept('dsa.grid-traversal', 'Grid Traversal', 'technique', { definition: 'Treating a matrix as a graph whose nodes are cells and whose edges join neighbours, then flooding it with DFS or BFS.', refs: [at(18, 0, 'Explore a grid')] }),
    concept('dsa.topological-sort', 'Topological Sort', 'technique', { glossary: 'topological sort', refs: [at(19, 0, 'Order by dependencies')] }),
    concept('dsa.kahn', "Kahn's Algorithm", 'technique', { glossary: "Kahn's algorithm", refs: [at(19, 1, 'Count in-degrees')] }),
    concept('dsa.in-degree', 'In-Degree', 'concept', { glossary: 'in-degree' }),
    concept('dsa.union-find', 'Union-Find', 'data-structure', { glossary: 'union-find', refs: [at(20, 0, 'Group connected items')] }),
    concept('dsa.path-compression', 'Path Compression', 'technique', { glossary: 'path compression', refs: [at(20, 1, 'See the forest')] }),
    concept('dsa.union-by-rank', 'Union by Rank', 'technique', { glossary: 'union by rank' }),
    concept('dsa.recursion', 'Recursion', 'technique', { glossary: 'recursion', refs: [at(21, 0, 'One smaller copy'), at(21, 2, 'Two smaller copies')] }),
    concept('dsa.base-case', 'Base Case', 'invariant', { glossary: 'base case' }),
    concept('dsa.call-stack', 'Call Stack', 'data-structure', { glossary: 'call stack' }),
    concept('dsa.memoization', 'Memoization', 'technique', { glossary: 'memoization', refs: [at(21, 1, 'Counterexample: fast power with a memo'), at(21, 3, 'Fibonacci with a memo')] }),
    concept('dsa.backtracking', 'Backtracking', 'technique', { glossary: 'backtracking', refs: [at(22, 0, 'Try, undo, retry')] }),
    concept('dsa.pruning', 'Pruning', 'technique', { glossary: 'pruning' }),
    concept('dsa.dynamic-programming', 'Dynamic Programming', 'technique', { glossary: 'dynamic programming', refs: [at(23, 2, 'Reuse answers'), at(24, 2, 'Fill a table'), at(23, 0, 'Prep: dp is one longer than houses'), at(24, 0, 'Prep: the table\'s extra row and column')] }),
    concept('dsa.subproblem', 'Subproblem', 'concept', { glossary: 'subproblem' }),
    concept('dsa.recurrence', 'Recurrence', 'concept', { glossary: 'recurrence' }),
    // Structures
    concept('dsa.array', 'Array', 'data-structure', { definition: 'Items in contiguous, indexed slots: $O(1)$ access by index. Most patterns here scan, sort or index into one.', refs: [at(0, 1, 'Sorted array'), at(0, 2, 'Unsorted array'), at(0, 3, 'Ranges in an array')] }),
    concept('dsa.string', 'String', 'data-structure', { definition: 'A sequence of characters; most array patterns apply, plus prefix-based ones (tries, KMP).', refs: [at(0, 5, 'Strings')] }),
    concept('dsa.hash-map', 'Hash Map', 'data-structure', { glossary: 'hash map' }),
    concept('dsa.stack', 'Stack', 'data-structure', { definition: 'Last in, first out: push and pop at one end in $O(1)$.' }),
    concept('dsa.deque', 'Deque', 'data-structure', { glossary: 'deque' }),
    concept('dsa.heap', 'Heap', 'data-structure', { glossary: 'heap', refs: [at(14, 0, 'Keep the best k')] }),
    concept('dsa.min-heap', 'Min-Heap', 'data-structure', { glossary: 'min-heap' }),
    concept('dsa.trie', 'Trie', 'data-structure', { glossary: 'trie', refs: [at(11, 0, 'Build and check prefixes'), at(11, 1, 'Search for whole words')] }),
    concept('dsa.linked-list', 'Linked List', 'data-structure', { glossary: 'linked list', refs: [at(0, 6, 'Linked list')] }),
    concept('dsa.binary-tree', 'Binary Tree', 'data-structure', { definition: 'Nodes with at most two children, left and right; recursion and traversals are its natural tools.', refs: [at(0, 7, 'Trees & graphs')] }),
    concept('dsa.graph', 'Graph', 'data-structure', { definition: 'Nodes joined by edges, directed or not, stored as an adjacency list. Searches, orderings and groupings all walk it.' }),
    concept('dsa.dag', 'Directed Acyclic Graph', 'data-structure', { definition: 'A directed graph with no cycle; exactly the graphs that have a topological order.' }),
    // Problems
    concept('dsa.range-sum-query', 'Range Sum Queries', 'problem', { definition: 'Answer many "sum of nums[i..j]" queries on a fixed array.', refs: [at(1, undefined, 'Range sums')] }),
    concept('dsa.two-sum', 'Two Sum', 'problem', { definition: 'Find two numbers that add up to a target.', refs: [at(2, undefined, 'Two Sum'), at(3, undefined, 'Two Sum, sorted')] }),
    concept('dsa.subarray-sum-k', 'Subarray Sum Equals K', 'problem', { definition: 'Count the contiguous subarrays whose sum is a target.', refs: [at(2, undefined, 'Count by prefix')] }),
    concept('dsa.max-window-sum', 'Max Sum of k Consecutive', 'problem', { definition: 'The largest sum of any k consecutive numbers.', refs: [at(4, undefined, 'k consecutive')] }),
    concept('dsa.maximum-subarray', 'Maximum Subarray', 'problem', { definition: 'The largest sum of any contiguous subarray.', refs: [at(5, undefined, 'Maximum subarray')] }),
    concept('dsa.rotated-array-search', 'Search a Rotated Sorted Array', 'problem', { definition: 'Find a target in a sorted array rotated at an unknown point, in $O(\\log n)$.', refs: [at(6, undefined, 'Rotated array')] }),
    concept('dsa.merge-intervals', 'Merge Intervals', 'problem', { definition: 'Merge every group of overlapping [start, end] intervals.', refs: [at(7, undefined, 'Merge intervals')] }),
    concept('dsa.jump-game', 'Jump Game I', 'problem', { definition: 'Each value is the longest jump from its index; can you reach the last index?', refs: [at(8, undefined, 'Jump game')] }),
    concept('dsa.jump-game-ii', 'Jump Game II', 'problem', { definition: 'Each value is the longest jump from its index, and the last index can be reached; what is the fewest jumps that get there?', refs: [at(8, 2, 'Fewest jumps (Jump Game II)')] }),
    concept('dsa.single-number', 'Single Number', 'problem', { definition: 'Every number appears twice except one; find it in $O(1)$ extra space.', refs: [at(9, undefined, 'Single number')] }),
    concept('dsa.substring-search', 'Substring Search', 'problem', { definition: 'Find every index where a pattern occurs in a text.', refs: [at(10, undefined, 'Pattern in text')] }),
    concept('dsa.next-greater-element', 'Next Greater Element', 'problem', { definition: 'For each item, the first later item bigger than it.', refs: [at(12, undefined, 'Next bigger value')] }),
    concept('dsa.sliding-window-maximum', 'Sliding Window Maximum', 'problem', { definition: 'The maximum of every window of k consecutive items.', refs: [at(13, undefined, 'Window maxima')] }),
    concept('dsa.kth-largest', 'K-th Largest Element', 'problem', { definition: 'The k-th largest element of an unsorted array.', refs: [at(14, undefined, 'K-th largest')] }),
    concept('dsa.cycle-detection', 'Linked List Cycle', 'problem', { definition: 'Detect a cycle in a linked list and find where it starts, in $O(1)$ space.', refs: [at(15, undefined, 'Cycle detection')] }),
    concept('dsa.number-of-islands', 'Number of Islands', 'problem', { definition: 'Count the groups of land cells joined up, down, left or right.', refs: [at(18, undefined, 'Count islands')] }),
    concept('dsa.task-scheduling', 'Ordering Tasks with Dependencies', 'problem', { definition: 'Order tasks so each comes after its prerequisites, or report a cycle.', refs: [at(19, undefined, 'Course order')] }),
    concept('dsa.connected-components', 'Connected Components', 'problem', { definition: 'Group items into the sets that are connected to each other.', refs: [at(20, undefined, 'Groups')] }),
    concept('dsa.subsets', 'Subsets', 'problem', { definition: 'Every subset of a list of distinct numbers.', refs: [at(22, undefined, 'All subsets')] }),
    concept('dsa.house-robber', 'House Robber', 'problem', { definition: 'The most money from houses in a row, never robbing two neighbours.', refs: [at(23, undefined, 'House robber')] }),
    concept('dsa.lcs', 'Longest Common Subsequence', 'problem', { glossary: 'longest common subsequence', refs: [at(24, undefined, 'LCS')] }),
    // Analysis
    concept('cs.time-complexity', 'Time Complexity', 'analysis', { definition: 'How the running time grows with the input size, in big-O.' }),
    concept('cs.amortized-analysis', 'Amortized Analysis', 'analysis', { glossary: 'amortized' }),
];
const rel = (source: string, type: string, target: string, description?: string): Json => ({ source, target, type, ...(description ? { description } : {}) });
const RELATIONS: Json[] = [
    // Choosing a pattern leads to each pattern family
    ...['dsa.prefix-sum', 'dsa.hash-map-lookup', 'dsa.two-pointers', 'dsa.sliding-window', 'dsa.binary-search', 'dsa.monotonic-stack', 'dsa.heap', 'dsa.fast-slow-pointers', 'dsa.tree-traversal', 'dsa.backtracking', 'dsa.dynamic-programming']
        .map(t => rel('dsa.pattern-selection', 'related-to', t)),
    // Patterns solve problems
    rel('dsa.prefix-sum', 'solves', 'dsa.range-sum-query'),
    rel('dsa.hash-map-lookup', 'solves', 'dsa.two-sum', 'Look up target − x among the numbers already seen.'),
    rel('dsa.hash-map-lookup', 'solves', 'dsa.subarray-sum-k', 'Count earlier prefix sums equal to the current one minus k.'),
    rel('dsa.two-pointers', 'solves', 'dsa.two-sum', 'On a sorted array: move the left pointer up when the sum is small, the right one down when it is big.'),
    rel('dsa.sliding-window', 'solves', 'dsa.max-window-sum'),
    rel('dsa.kadane', 'solves', 'dsa.maximum-subarray'),
    rel('dsa.binary-search', 'solves', 'dsa.rotated-array-search', 'One half of a rotated array is always sorted; check whether the target lies in it.'),
    rel('dsa.interval-merging', 'solves', 'dsa.merge-intervals'),
    rel('dsa.greedy', 'solves', 'dsa.jump-game', 'Keep the farthest reachable index.'),
    rel('dsa.greedy', 'solves', 'dsa.jump-game-ii', 'Count a jump each time the range of the jumps so far is used up.'),
    rel('dsa.bit-manipulation', 'solves', 'dsa.single-number', 'XOR everything: pairs cancel.'),
    rel('dsa.kmp', 'solves', 'dsa.substring-search'),
    rel('dsa.monotonic-stack', 'solves', 'dsa.next-greater-element'),
    rel('dsa.monotonic-queue', 'solves', 'dsa.sliding-window-maximum'),
    rel('dsa.heap', 'solves', 'dsa.kth-largest', 'A min-heap of size k keeps the k largest; its top is the answer.'),
    rel('dsa.fast-slow-pointers', 'solves', 'dsa.cycle-detection'),
    rel('dsa.grid-traversal', 'solves', 'dsa.number-of-islands'),
    rel('dsa.topological-sort', 'solves', 'dsa.task-scheduling'),
    rel('dsa.union-find', 'solves', 'dsa.connected-components'),
    rel('dsa.backtracking', 'solves', 'dsa.subsets'),
    rel('dsa.dynamic-programming', 'solves', 'dsa.house-robber'),
    rel('dsa.dynamic-programming', 'solves', 'dsa.lcs', 'A 2D table over prefixes of both strings.'),
    // Patterns use structures and other patterns
    rel('dsa.hash-map-lookup', 'uses', 'dsa.hash-map'),
    rel('dsa.prefix-sum', 'related-to', 'dsa.hash-map-lookup', 'Prefix sums in a hash map count subarrays with a given sum.'),
    rel('dsa.two-pointers', 'uses', 'dsa.array'),
    rel('dsa.sliding-window', 'specializes', 'dsa.two-pointers', 'Both pointers move the same way, bounding a window.'),
    rel('dsa.kadane', 'specializes', 'dsa.dynamic-programming', 'The best sum ending at i is built from the best ending at i − 1.'),
    rel('dsa.binary-search', 'uses', 'dsa.array'),
    rel('dsa.interval-merging', 'uses', 'dsa.array'),
    rel('dsa.bit-manipulation', 'uses', 'dsa.xor'),
    rel('dsa.bit-manipulation', 'uses', 'dsa.bitmask'),
    rel('dsa.kmp', 'uses', 'dsa.string'),
    rel('dsa.trie', 'uses', 'dsa.string'),
    rel('dsa.string', 'specializes', 'dsa.array', 'A string is an array of characters, so the array patterns apply to it.'),
    rel('dsa.bitmask', 'related-to', 'dsa.subsets', 'The n bits of a number say which of n items are in a subset: counting from 0 to 2ⁿ − 1 lists every subset.'),
    rel('dsa.monotonic-stack', 'uses', 'dsa.stack'),
    rel('dsa.monotonic-queue', 'uses', 'dsa.deque'),
    rel('dsa.monotonic-queue', 'related-to', 'dsa.sliding-window'),
    rel('dsa.monotonic-stack', 'analyzed-by', 'cs.amortized-analysis', 'Each item is pushed and popped once: O(n) overall.'),
    rel('dsa.monotonic-queue', 'analyzed-by', 'cs.amortized-analysis'),
    rel('dsa.min-heap', 'specializes', 'dsa.heap'),
    rel('dsa.fast-slow-pointers', 'uses', 'dsa.linked-list'),
    rel('dsa.linked-list-reversal', 'uses', 'dsa.linked-list'),
    rel('dsa.tree-traversal', 'uses', 'dsa.binary-tree'),
    rel('dsa.preorder', 'specializes', 'dsa.dfs'),
    rel('dsa.inorder', 'specializes', 'dsa.dfs'),
    rel('dsa.postorder', 'specializes', 'dsa.dfs'),
    rel('dsa.preorder', 'part-of', 'dsa.tree-traversal'),
    rel('dsa.inorder', 'part-of', 'dsa.tree-traversal'),
    rel('dsa.postorder', 'part-of', 'dsa.tree-traversal'),
    rel('dsa.bfs', 'part-of', 'dsa.tree-traversal', 'Level order is BFS on a tree.'),
    rel('dsa.bfs', 'uses', 'dsa.deque', 'The frontier is a queue.'),
    rel('dsa.dfs', 'uses', 'dsa.recursion'),
    rel('dsa.dfs', 'uses', 'dsa.stack', 'Explicitly, or as the call stack.'),
    rel('dsa.binary-tree', 'specializes', 'dsa.graph'),
    rel('dsa.grid-traversal', 'uses', 'dsa.dfs'),
    rel('dsa.grid-traversal', 'uses', 'dsa.bfs'),
    rel('dsa.topological-sort', 'uses', 'dsa.dag'),
    rel('dsa.dag', 'specializes', 'dsa.graph'),
    rel('dsa.topological-sort', 'uses', 'dsa.dfs', 'Postorder finish times, reversed.'),
    rel('dsa.kahn', 'specializes', 'dsa.topological-sort'),
    rel('dsa.kahn', 'uses', 'dsa.in-degree'),
    rel('dsa.kahn', 'uses', 'dsa.bfs'),
    rel('dsa.union-find', 'uses', 'dsa.path-compression'),
    rel('dsa.union-find', 'uses', 'dsa.union-by-rank'),
    rel('dsa.union-find', 'uses', 'dsa.graph'),
    rel('dsa.recursion', 'uses', 'dsa.base-case'),
    rel('dsa.recursion', 'uses', 'dsa.call-stack'),
    rel('dsa.call-stack', 'specializes', 'dsa.stack'),
    rel('dsa.memoization', 'uses', 'dsa.hash-map'),
    rel('dsa.memoization', 'part-of', 'dsa.dynamic-programming', 'Top-down dynamic programming.'),
    rel('dsa.recursion', 'prerequisite-of', 'dsa.memoization'),
    rel('dsa.recursion', 'prerequisite-of', 'dsa.backtracking'),
    rel('dsa.backtracking', 'uses', 'dsa.recursion'),
    rel('dsa.backtracking', 'uses', 'dsa.pruning'),
    rel('dsa.dynamic-programming', 'uses', 'dsa.subproblem'),
    rel('dsa.dynamic-programming', 'uses', 'dsa.recurrence'),
    rel('dsa.recurrence', 'uses', 'dsa.base-case'),
    rel('dsa.greedy', 'related-to', 'dsa.dynamic-programming', 'Greedy commits to one choice; dynamic programming weighs them all.'),
    rel('dsa.pattern-selection', 'uses', 'cs.time-complexity', 'The input size says which complexity is fast enough.'),
    rel('cs.amortized-analysis', 'specializes', 'cs.time-complexity'),
];
// A pattern's first-step reference is its scene's: the scene opens on the pattern (it is listed before the problems,
// which a tie at one place goes to), and stays on it through step 0.
for (const c of CONCEPTS) if (c.category !== 'problem') for (const r of (c.refs ?? []) as Ref[]) if (r.step === 0) delete r.step;
const KNOWLEDGE_GRAPH: Json = { mainConcept: 'dsa.pattern-selection', concepts: CONCEPTS, relations: RELATIONS };

process.stdout.write(JSON.stringify({ title: 'Common algorithm patterns', glossary: GLOSSARY, knowledgeGraph: KNOWLEDGE_GRAPH, codeFiles, codeDerivations: CODE_DERIVATIONS, scenes }));
