// Builds scenes/draft/progressive-algorithm-optimization.json: Progressive Algorithm Optimization. One scene per problem; its steps
// start from a base solution and each later step improves it through one conceptual leap (plan.ts), discussing the
// leap's key points before running the improved code. Each problem's scene is its own module (jump-scene.ts,
// rain-scene.ts, …; the shared helpers are kit.ts); this file puts them together with the concept graph. Prints JSON
// to stdout; build.py formats and writes it.
import { JUMP_GAME_II, TRAPPING_RAIN_WATER } from './plan.js';
import type { Leap, Plan } from './plan.js';
import { MAXIMUM_SUBARRAY } from './max-subarray-plan.js';
import { EDIT_DISTANCE } from './edit-distance-plan.js';
import { codeDerivations } from './derivations.js';
import { jumpGameDerivations } from './jump-game-derivations.js';
import type { Json } from './kit.js';
import { jumpGame } from './jump-scene.js';
import { rainWater } from './rain-scene.js';
import { maxSubarray } from './max-subarray-scene.js';
import { longestSubstring, LONGEST_SUBSTRING } from './longest-substring-scene.js';
import { lis } from './lis-scene.js';
import { LONGEST_INCREASING_SUBSEQUENCE } from './lis-plan.js';
import { largestRectangle } from './histogram-scene.js';
import { LARGEST_RECTANGLE } from './histogram-plan.js';
import { editDistance } from './edit-distance-scene.js';
import { jumpGameOne } from './jump-game-scene.js';
import { JUMP_GAME } from './jump-game-plan.js';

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
/** A problem's place in the concept graph: its versions (one per step after the prep), the general techniques each
 *  version uses (by index), and any techniques of its own to add to the shared list. */
export interface SceneGraph { plan: Plan; problem: string; label: string; definition: string; versions: string[]; uses: Record<string, number[]>; techniques?: typeof TECHNIQUES }
/** The scenes, in lesson order: each problem's built scene and files, and its place in the concept graph. */
const PROBLEMS: { built: { scene: Json; files: Json[] }; graph: SceneGraph }[] = [
    { built: jumpGameOne, graph: { plan: JUMP_GAME, problem: 'dsa.jump-game', label: 'Jump Game', definition: 'Each value is the longest jump from its index; starting on index 0, can the last index be reached?',
        versions: ['Recursion: try every jump', 'Table of good indices', 'The leftmost good index', 'The farthest reach'],
        uses: { 'dsa.recursion': [0], 'dsa.dynamic-programming': [1], 'dsa.greedy': [2, 3] } } },
    { built: jumpGame, graph: { plan: JUMP_GAME_II, problem: 'dsa.jump-game-ii', label: 'Jump Game II', definition: 'Each value is the longest jump from its index, and the last index can be reached; what is the fewest jumps that get there?',
        versions: ['Recursion (no table)', 'Jump table (dynamic programming)', 'Breadth-first search over jumps', 'Layers as intervals', 'Frontier: end and reach', 'One-pass greedy'],
        uses: { 'dsa.recursion': [0], 'dsa.dynamic-programming': [1], 'dsa.bfs': [2, 3], 'dsa.greedy': [5] } } },
    { built: rainWater, graph: { plan: TRAPPING_RAIN_WATER, problem: 'dsa.trapping-rain-water', label: 'Trapping Rain Water', definition: 'Bars of given heights, one unit wide; how much water stays between them after rain?',
        versions: ['Two scans per bar', 'Running maxima in two tables', 'One table and a running maximum', 'Two pointers'],
        uses: { 'dsa.prefix-sum': [1, 2], 'dsa.dynamic-programming': [1], 'dsa.two-pointers': [3] } } },
    { built: maxSubarray, graph: { plan: MAXIMUM_SUBARRAY, problem: 'dsa.maximum-subarray', label: 'Maximum Subarray', definition: 'A list of numbers, some negative; what is the largest sum of a run of neighbours, at least one number long?',
        versions: ['Every subarray summed from scratch', 'A running sum per start', 'Prefix minus the lowest prefix', "Kadane's algorithm"],
        uses: { 'dsa.prefix-sum': [1, 2], 'dsa.dynamic-programming': [3], 'dsa.greedy': [3] } } },
    { built: longestSubstring, graph: { plan: LONGEST_SUBSTRING, problem: 'dsa.longest-substring-without-repeats', label: 'Longest Substring Without Repeating Characters', definition: 'Given a string, how long is the longest run of neighbouring characters in which no character appears twice?',
        versions: ['Check every substring', 'Grow each start to its first repeat', 'Sliding window', 'Sliding window with a last-index map'],
        uses: { 'dsa.sliding-window': [2, 3], 'dsa.hash-map': [3] },
        techniques: { 'dsa.sliding-window': { label: 'Sliding Window', definition: 'A run of neighbouring items whose two edges only move forward, kept valid as it slides, so each item enters and leaves once.' },
            'dsa.hash-map': { label: 'Hash Map', definition: 'A table from keys to values with constant-time lookup, used to remember where or how often something was seen.' } } } },
    { built: lis, graph: { plan: LONGEST_INCREASING_SUBSEQUENCE, problem: 'dsa.longest-increasing-subsequence', label: 'Longest Increasing Subsequence', definition: 'A subsequence keeps some of a list\'s numbers in their order; how many numbers has the longest one that is strictly increasing?',
        versions: ['Recursion: the longest ending at each index', 'Table of the longest ending at each index', 'Smallest end per length, by a scan', 'Smallest end per length, by binary search'],
        uses: { 'dsa.recursion': [0], 'dsa.dynamic-programming': [1, 2], 'dsa.greedy': [2, 3], 'dsa.binary-search': [3] },
        techniques: { 'dsa.binary-search': { label: 'Binary Search', definition: 'Finding a place in a sorted list by halving the range that can hold it, in O(log n) steps.' } } } },
    { built: largestRectangle, graph: { plan: LARGEST_RECTANGLE, problem: 'dsa.largest-rectangle-histogram', label: 'Largest Rectangle in Histogram', definition: 'Bars of given heights, one unit wide, side by side; what is the area of the largest rectangle that fits inside them?',
        versions: ['Every span, lowest bar from scratch', 'Every span, a running minimum', 'One rectangle per bar, out to its nearest lower bars', 'Nearest lower bars by a monotonic stack', 'One-pass monotonic stack'],
        uses: { 'dsa.prefix-sum': [1], 'dsa.monotonic-stack': [3, 4] },
        techniques: { 'dsa.monotonic-stack': { label: 'Monotonic Stack', definition: 'A stack kept in rising (or falling) order: each new item pops the items it hides for good, so every item\'s nearest smaller (or larger) neighbour is found in one pass.' } } } },
    { built: editDistance, graph: { plan: EDIT_DISTANCE, problem: 'dsa.edit-distance', label: 'Edit Distance', definition: 'The fewest single-letter insertions, deletions and replacements that turn one word into another (the Levenshtein distance).',
        versions: ['Recursion on prefixes', 'Memoized recursion', 'Table filled row by row', 'Two rows', 'One row and a saved number'],
        uses: { 'dsa.recursion': [0, 1], 'dsa.memoization': [1], 'dsa.dynamic-programming': [1, 2, 3, 4] },
        techniques: { 'dsa.memoization': { label: 'Memoization', definition: 'Keeping the answer of a function call the first time, keyed by its arguments, and returning it on every later call with the same arguments.' } } } },
];
for (const p of PROBLEMS) Object.assign(TECHNIQUES, p.graph.techniques ?? {});
const GRAPHS = PROBLEMS.map((p, scene) => ({ ...p.graph, scene }));
const version = (g: { plan: Plan }, k: number) => `pad.${g.plan.id}.v${k + 1}`;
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

// The derivations between the versions (derivations.ts, jump-game-derivations.ts): offered from the code in hand by Type along.
const CODE_DERIVATIONS = [...codeDerivations(JUMP_GAME_II, part => `${JUMP_GAME_II.id}-${part}`, idea),
    ...jumpGameDerivations(JUMP_GAME, part => `${JUMP_GAME.id}-${part}`, idea)];

process.stdout.write(JSON.stringify({ title: 'Progressive Algorithm Optimization', knowledgeGraph: KNOWLEDGE_GRAPH, codeFiles: PROBLEMS.flatMap(p => p.built.files), codeDerivations: CODE_DERIVATIONS, scenes: PROBLEMS.map(p => p.built.scene) }));
