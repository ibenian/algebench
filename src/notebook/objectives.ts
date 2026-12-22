/**
 * Learning Objectives and their Question Patterns (docs/notebook.md "Learning objectives").
 *
 * The application decides what to assess; the expert decides how. An objective is the cognitive skill a question
 * assesses (independent of the concept and of the question's format); a pattern is one strategy for assessing it.
 * Next question picks an objective (the student's choice, or Random) and one of its patterns here, deterministically
 * from the notebook's question history, and sends the pattern to the question expert as its brief.
 *
 * Adding a pattern is adding an entry: `id` stays stable (it is stored with every question), the example is guidance
 * for the expert, never a question to reproduce. Examples deliberately span domains so the expert doesn't anchor.
 */

export interface QuestionPattern {
    /** Stable: `<objective>.<pattern>`, stored with each question. */
    id: string;
    name: string;
    instruction: string;
    example: string;
    criterion?: string;
    /** Answer types this pattern suits besides the usual ones: `code`, the student completes a line or two of code. */
    answers?: 'code'[];
    /** A pattern asked as its own kind of question: `next-move`, an animated scenario paused for a prediction;
     *  `interview`, an established interview problem talked through in the chat (a written answer otherwise). */
    kind?: 'next-move' | 'interview';
}

export interface LearningObjective {
    id: string;
    name: string;
    /** What the skill is, for the selector's tooltip and the expert. */
    summary: string;
    /** Random picks it less often (the dry-run objective must not dominate). 1 by default. */
    weight?: number;
    patterns: QuestionPattern[];
}

const p = (objective: string, id: string, name: string, instruction: string, example: string, criterion?: string): QuestionPattern =>
    ({id: `${objective}.${id}`, name, instruction, example, ...(criterion ? {criterion} : {})});
/** The patterns whose activity is writing the key line: code completion suits them. */
const CODE_COMPLETION = new Set(['invariant_reasoning.reconstruct', 'invariant_reasoning.broken_invariant', 'conceptual_transfer.missing_insight',
    'misconception_detection.incorrect_solution', 'complexity_analysis.improvement']);

export const OBJECTIVES: LearningObjective[] = [
    {id: 'pattern_recognition', name: 'Pattern recognition', summary: 'See the reusable principle behind problems and algorithms.', patterns: [
        p('pattern_recognition', 'shared_principle', 'Shared principle',
            'Present two or more problems or algorithms and ask for the principle they have in common.',
            'What common principle connects Sliding Window Maximum and Next Greater Element?',
            'The answer names the mechanism they share, not a surface feature such as "both use arrays".'),
        p('pattern_recognition', 'hidden_pattern', 'Hidden pattern',
            'Describe a problem without naming its algorithmic pattern and ask which reusable pattern it calls for.',
            'A log service must report, every second, the most frequent error code over the last five minutes. Which reusable pattern does this need?',
            'The question must not name or hint at the pattern.'),
        p('pattern_recognition', 'code_pattern', 'Code pattern recognition',
            'Show two compact code snippets from different problems and ask for the algorithmic structure they share.',
            'One snippet merges two sorted lists; the other checks whether a string is a subsequence of another. What structure do both loops share?'),
        p('pattern_recognition', 'generalization', 'Generalization',
            'Present a solution and ask which broader family of problems the same principle solves.',
            'Binary search finds a value in a sorted array. Which other problems can be solved by "binary search on the answer"?'),
        p('pattern_recognition', 'structural_analogy', 'Structural analogy',
            'Present problems from apparently different domains that share a computational structure, and ask for the analogy.',
            'How is matching HTML tags like evaluating a postfix expression?'),
        // Same underlying pattern, different problem appearance: transfer to an unfamiliar problem, not recall of a
        // known statement.
        p('pattern_recognition', 'pattern_in_disguise', 'Pattern in disguise',
            'Take a problem or algorithm from the scope the student has met, and pose it as a genuinely new, standalone '
            + 'problem: change its domain, entities, terminology and narrative, and how the question is put (not a '
            + 'paraphrase; the same quantity under a new name, days become stations but still temperatures, is no '
            + 'disguise), while keeping its algorithmic relationships, invariants and solution principle intact. Never '
            + 'name the original problem, the algorithm or the pattern in the problem, nor hint at it in the wording '
            + '(options may name candidate approaches, the right one among plausible others). Vary how deep '
            + 'the disguise goes. A small diagram, code snippet, formula or animation of the new problem may help '
            + 'when it supports reasoning without giving the pattern away. Ask which approach solves it efficiently, '
            + 'or why.',
            'From Subarray Sum Equals K: a spacecraft logs its net energy gain or loss each hour (positive gained, '
            + 'negative consumed). How many uninterrupted operating periods had a net change of exactly 50 units, and '
            + 'which approach finds them without examining every period? (Prefix sum + hash map, never named.)',
            'The key names the underlying pattern and maps the new problem onto it (what plays the role of what), what '
            + 'the disguise preserved, and why the approach works, so the feedback teaches the transfer, not just the '
            + 'verdict.'),
        // The other direction: the problem first, its pattern for the student to discover, talked through in the chat.
        {...p('pattern_recognition', 'real_question', 'Real question',
            'Pose an established coding interview problem, of the kind asked at large technology companies, as an '
            + 'interviewer states it: a fundamental problem, a common variation of one, or a harder one. The student goes '
            + 'from the problem to its pattern: they discover the principle and a strategy by reasoning aloud, without '
            + 'writing code. Give a clear statement, one or two worked examples (input, output) and the constraints that '
            + 'matter. Nothing in the title, wording, examples or constraints names or hints at the pattern, the technique '
            + 'or the data structure to use.',
            'Given the heights of bars of width 1, how much rain water is trapped between them? With an example and the '
            + 'size limits, and nothing about how to approach it.',
            'A known problem, not an invented scenario, complete enough to solve without asking anything, whose key '
            + 'names the pattern, the reduction that leads to it, the invariant and the complexity.'), kind: 'interview'},
    ]},
    {id: 'algorithm_selection', name: 'Algorithm selection', summary: 'Choose the right approach for a problem and its constraints.', patterns: [
        p('algorithm_selection', 'problem_mapping', 'Problem-to-algorithm mapping',
            'Present a problem and its constraints, then ask which approach fits best and why.',
            'Given up to 10^5 meeting intervals, find the minimum number of rooms. Which approach fits, and why does it meet the constraint?',
            'The answer justifies the choice from the constraints, not from familiarity.'),
        p('algorithm_selection', 'constraint_mutation', 'Constraint mutation',
            'Change one important condition of a known problem and ask whether the original solution still works.',
            'A variable-size sliding window finds the shortest subarray with sum at least K when numbers are non-negative. What breaks when negatives are allowed?'),
        p('algorithm_selection', 'approach_elimination', 'Approach elimination',
            'Present several plausible approaches and ask why some of them are unsuitable.',
            'To detect a cycle in a directed dependency graph, why is union-find the wrong tool while DFS with colours works?'),
        p('algorithm_selection', 'prerequisites', 'Algorithm prerequisites',
            'Ask which properties of the input or problem must hold for an algorithm to apply.',
            'What must be true of edge weights for Dijkstra\'s algorithm to return shortest paths?'),
        p('algorithm_selection', 'reverse_selection', 'Reverse selection',
            'Present an approach and ask for the kinds of problems it is the right choice for.',
            'For what kinds of problems is a union-find structure the natural choice?'),
        // A multi-select question graded as one solution (the multi-solution rubric lists the valid combinations).
        p('algorithm_selection', 'solution_composer', 'Solution composer',
            'Present a problem and, as a `multiple` question, five to seven candidate techniques (hash map, two pointers, '
            + 'sorting, heap, prefix sum, ...), plausible distractors among them. Ask for the combination that forms the '
            + 'most efficient valid solution. Grade it: `solutions` lists combinations (the best one, a valid but slower '
            + 'one, a tempting wrong one) with their cost and score; `correct` is the best combination\'s techniques.',
            'Find whether any two meeting times overlap. Techniques: sorting, hash map, heap, two pointers, prefix sum, '
            + 'binary search. (Sorting alone, then one pass over neighbours: O(n log n). Hash map: no help.)',
            'The selected techniques are judged together, as one solution: a valid but slower combination earns part '
            + 'of the credit.'),
    ]},
    {id: 'invariant_reasoning', name: 'Invariant reasoning', summary: 'Know what an algorithm keeps true, and why that makes it correct.', patterns: [
        p('invariant_reasoning', 'identify_invariant', 'Identify the invariant',
            'Present an algorithm or snippet and ask which property it maintains throughout execution.',
            'In the two-pointer partition step of quicksort, what holds for every element left of i at each iteration?'),
        p('invariant_reasoning', 'explain_correctness', 'Explain correctness',
            'Ask why a particular invariant makes an algorithm correct.',
            'Why is it safe for a monotonic deque to discard smaller elements from its back?',
            'The answer connects the invariant to the result, not just restates it.'),
        p('invariant_reasoning', 'broken_invariant', 'Broken invariant',
            'Present a modified implementation that violates an important invariant and ask what goes wrong.',
            'A binary search updates `lo = mid` instead of `lo = mid + 1`. Which invariant does this break, and what happens?'),
        p('invariant_reasoning', 'predict_next', 'Predict before reveal',
            'Present an intermediate state and ask which operation must come next to keep the invariant, and why.',
            'A min-heap has just had a new element appended at the bottom, smaller than its parent. What must happen next, and why?'),
        p('invariant_reasoning', 'reconstruct', 'Solution reconstruction',
            'State the invariant, omit a critical part of the implementation, and ask the student to reconstruct it.',
            'Kadane\'s algorithm keeps "best sum of a subarray ending here". Write the update that keeps it true.'),
    ]},
    {id: 'conceptual_transfer', name: 'Conceptual transfer', summary: 'Carry an idea to new problems, reductions and generalizations.', patterns: [
        p('conceptual_transfer', 'problem_reduction', 'Problem reduction',
            'Present a problem and ask how to transform it into a known problem or formulation.',
            'How can Subarray Sum Equals K be turned into a relationship between two prefix sums?'),
        p('conceptual_transfer', 'cross_problem', 'Cross-problem transfer',
            'Ask the student to apply a principle learned in one problem to a different problem.',
            'The "fast and slow pointer" finds a cycle in a linked list. How can the same idea find a repeated number in an array of n+1 values in 1..n?'),
        p('conceptual_transfer', 'constraint_adaptation', 'Constraint mutation',
            'Change a constraint of a problem and ask how the original solution must be adapted.',
            'Two Sum on a sorted array uses two pointers. How does the solution change when the array is unsorted and must not be modified?'),
        p('conceptual_transfer', 'missing_insight', 'Missing insight',
            'Present most of a solution but leave out its key conceptual leap; ask for the missing idea.',
            'To count inversions in O(n log n), we sort the array with merge sort and... what is the idea that turns sorting into counting?'),
        p('conceptual_transfer', 'generalization', 'Generalization',
            'Ask how a technique extends to a broader family, a higher dimension or a different representation.',
            'How does one-dimensional prefix sum extend to two-dimensional range-sum queries?'),
    ]},
    {id: 'complexity_analysis', name: 'Complexity analysis', summary: 'Reason about operations, bounds and inputs, not recall Big-O.', patterns: [
        p('complexity_analysis', 'code_analysis', 'Code analysis',
            'Present a compact code snippet and ask the student to derive its time or space complexity.',
            'A loop doubles i from 1 to n, and inside it a loop runs i times. What is the total work, and why?',
            'Require reasoning about the number of operations, not just a Big-O value.'),
        p('complexity_analysis', 'conceptual', 'Conceptual complexity',
            'Ask why an algorithm has its complexity.',
            'Why does building a heap bottom-up take O(n) rather than O(n log n)?',
            'Require reasoning about the number of operations, not just a Big-O value.'),
        p('complexity_analysis', 'amortized', 'Amortized analysis',
            'Present repeated operations that look expensive individually and ask about their total cost.',
            'A dynamic array doubles its capacity when full. Why is appending n items O(n) in total?',
            'The answer counts work across all operations (each element moved a bounded number of times).'),
        p('complexity_analysis', 'worst_case', 'Worst-case reasoning',
            'Ask the student to identify or construct an input that triggers worst-case behaviour.',
            'Which input makes quicksort with a first-element pivot take quadratic time, and why?'),
        p('complexity_analysis', 'comparison', 'Complexity comparison',
            'Present two approaches and ask the student to compare their costs.',
            'Checking a word against a dictionary: compare a hash set and a trie in time and memory.'),
        p('complexity_analysis', 'improvement', 'Complexity improvement',
            'Present an inefficient solution and ask which conceptual change would improve its complexity.',
            'A solution recomputes the sum of each length-k window from scratch. What change makes it linear?'),
    ]},
    {id: 'tradeoff_analysis', name: 'Trade-off analysis', summary: 'Weigh approaches against resources and requirements.', patterns: [
        p('tradeoff_analysis', 'compare_approaches', 'Compare approaches',
            'Present two valid solutions and ask for the advantages and disadvantages of each.',
            'Memoized recursion or bottom-up tabulation for edit distance: what does each give up?'),
        p('tradeoff_analysis', 'resource_constraints', 'Resource constraints',
            'Introduce a memory, latency, throughput or compute constraint and ask which approach becomes preferable.',
            'Counting distinct visitors over a billion events with 1 MB of memory: exact set or a probabilistic sketch?'),
        p('tradeoff_analysis', 'requirement_change', 'Constraint mutation',
            'Change an operational requirement and ask whether the original design decision still holds.',
            'A sorted array serves fast lookups. Now inserts arrive as often as lookups: is it still the right structure?'),
        p('tradeoff_analysis', 'predictability', 'Predictability vs. average performance',
            'Compare approaches with different average-case and worst-case guarantees.',
            'When might a heap be preferable to Quickselect for a Top-K problem?'),
        p('tradeoff_analysis', 'representation', 'Representation trade-off',
            'Ask how changing a data structure or representation affects cost, simplicity or flexibility.',
            'A graph stored as an adjacency matrix or adjacency lists: which operations get faster or slower, and when does it matter?'),
    ]},
    {id: 'misconception_detection', name: 'Misconception detection', summary: 'Spot what is plausible but wrong, and why.', patterns: [
        p('misconception_detection', 'false_claim', 'False claim',
            'Present a plausible but incorrect statement and ask why it is wrong.',
            '"Every algorithm containing nested loops has O(n²) time complexity." Why is this false?',
            'The answer explains the flaw, ideally with a counterexample.'),
        p('misconception_detection', 'counterexample', 'Counterexample to a claim',
            'Ask the student to construct the smallest practical counterexample to an incorrect claim.',
            '"Greedily taking the largest coin always gives the fewest coins." Give the smallest coin system and amount that disprove it.'),
        p('misconception_detection', 'incorrect_solution', 'Incorrect solution',
            'Present a plausible but incorrect algorithm and ask for its conceptual flaw.',
            'To check if a binary tree is a BST, a solution compares each node only with its two children. What does it miss?'),
        p('misconception_detection', 'boundary_violation', 'Boundary violation',
            'Present an algorithm applied outside its valid conditions and ask why it fails.',
            'Why does binary search give wrong answers on a rotated sorted array if applied unchanged?'),
        p('misconception_detection', 'missing_assumption', 'Missing assumption',
            'Present an argument or solution that relies on an unstated assumption and ask for it.',
            'A topological sort is used to schedule build steps. Which assumption about the dependencies does it rely on?'),
    ]},
    {id: 'algorithm_execution', name: 'Dry run', summary: 'Trace what an algorithm does on a small input.', weight: 0.5, patterns: [
        p('algorithm_execution', 'intermediate_state', 'Intermediate state',
            'Ask for an intermediate state of an algorithm on a small input.',
            'Running Dijkstra from A on a five-node graph: what are the tentative distances after the second node is settled?',
            'Keep the input small; the state must follow from understanding the step, not tedious arithmetic.'),
        p('algorithm_execution', 'operation_trace', 'Operation trace',
            'Ask for the sequence of operations an algorithm performs.',
            'Inserting 5, 3, 8, 1 into an empty AVL tree: which rotations happen, and when?'),
        p('algorithm_execution', 'state_prediction', 'State prediction',
            'Show a data structure\'s state and ask for its next state after one operation.',
            'A queue-based BFS has just dequeued node C. What is the queue after C\'s neighbours are processed?'),
        p('algorithm_execution', 'output_prediction', 'Output prediction',
            'Present a compact input and ask for the final result.',
            'What does a stack-based evaluator return for the postfix expression 3 4 + 2 *?',
            'Keep the input compact; avoid long mechanical calculations.'),
        // A scenario's dry run, animated: it plays up to the critical moment, the student predicts the next move, then
        // it plays on (a Next Move question, its own kind).
        {...p('algorithm_execution', 'next_move', 'Next move',
            'Animate a small scenario up to its critical moment and ask what happens next; then it plays on and shows it.',
            'T1 has updated a row and not committed; at Read Committed, T2 reads that row. What does T2 get?',
            'The outcome follows from the rules (the isolation level, the locks, the order), never from luck.'), kind: 'next-move'},
        // The student runs a flawed algorithm in their head to find where it breaks: a written answer, graded on
        // validity, exposing the flaw, and minimality (the multi-solution rubric when sizes differ).
        p('algorithm_execution', 'minimal_counterexample', 'Minimal counterexample',
            'Present a plausible but flawed algorithm or short implementation (in a code block) and ask, as a `free` '
            + 'question, for the smallest valid input on which it returns a wrong result, with what it returns and what '
            + 'it should. State the size criterion in the prompt (e.g. fewest elements, then smallest values) and the '
            + 'input\'s constraints. Grade it: `solutions` lists a minimal counterexample (score 1), a valid but larger '
            + 'one (part credit), and an input that does not expose the flaw (0).',
            'A "find the maximum" loop starts with best = 0. Give the smallest list on which it returns a wrong maximum. '
            + '(Minimal: one element, a negative number: [-1] returns 0.)',
            'Any input that is valid, exposes the flaw and is minimal by the stated criterion is right, not only the '
            + 'key\'s; a valid, exposing but larger one is correct but not minimal: say how it could shrink.'),
    ]},
];

for (const ob of OBJECTIVES) for (const q of ob.patterns) if (CODE_COMPLETION.has(q.id)) q.answers = ['code'];

export const RANDOM = 'random';
/** The pattern choice that leaves it to the app: the objective's patterns in turn (choosePattern). */
export const ALL_PATTERNS = 'all';

export function objectiveById(id: string | undefined): LearningObjective | undefined { return OBJECTIVES.find(o => o.id === id); }
export function patternById(id: string | undefined): QuestionPattern | undefined {
    for (const o of OBJECTIVES) { const q = o.patterns.find(x => x.id === id); if (q) return q; }
    return undefined;
}

/** What has been asked, most recent last: the objective and pattern ids stored with earlier questions. */
export interface AskedPattern { objective?: string; pattern?: string }

/** How many recent questions the choice looks back at. */
export const RECENT = 12;

/**
 * The objective for the next question: the chosen one, or for Random the least used recently (weighted, so a
 * low-weight objective such as dry-run comes up less), never the previous question's when there is another; ties are
 * broken by `rand`. Simple on purpose: an adaptive choice (by mastery per objective) can replace it later.
 */
export function chooseObjective(choice: string, history: AskedPattern[], rand: () => number = Math.random): LearningObjective {
    const chosen = objectiveById(choice);
    if (chosen) return chosen;
    const recent = history.slice(-RECENT);
    const last = recent.at(-1)?.objective;
    const cost = (o: LearningObjective) => recent.filter(a => a.objective === o.id).length / (o.weight ?? 1)
        // A low-weight objective starts behind, so a fresh notebook doesn't open with it.
        + (1 / (o.weight ?? 1) - 1)
        + (o.id === last ? 100 : 0);
    return pickMin(OBJECTIVES, cost, rand);
}

/**
 * The pattern choice kept when the objective changes to `objectiveId`: the same pattern if the objective has it, else
 * the one it has under the same name (Constraint mutation, Generalization are under several), else All patterns. An
 * objective with no patterns to pick from (Random) always takes All patterns.
 */
export function carryPattern(choice: string, objectiveId: string): string {
    const objective = objectiveById(objectiveId), current = patternById(choice);
    if (!objective || !current) return ALL_PATTERNS;
    return (objective.patterns.find(q => q.id === current.id) ?? objective.patterns.find(q => q.name === current.name))?.id ?? ALL_PATTERNS;
}

/** The pattern for the next question: the one the student chose when the objective has it (no rotation overrides it);
 *  otherwise, of the objective's patterns, the one used longest ago (never used first); ties are broken by `rand`. */
export function choosePattern(objective: LearningObjective, history: AskedPattern[], rand: () => number = Math.random, choice: string = ALL_PATTERNS): QuestionPattern {
    const chosen = objective.patterns.find(q => q.id === choice);
    if (chosen) return chosen;
    const lastUse = (q: QuestionPattern) => { for (let i = history.length - 1; i >= 0; i--) if (history[i]?.pattern === q.id) return i; return -1; };
    return pickMin(objective.patterns, lastUse, rand);
}

function pickMin<T>(xs: T[], cost: (x: T) => number, rand: () => number): T {
    const costs = xs.map(cost);
    const min = Math.min(...costs);
    const best = xs.filter((_, i) => Math.abs((costs[i] ?? 0) - min) < 1e-9);
    return best[Math.min(best.length - 1, Math.floor(rand() * best.length))] ?? xs[0]!;
}

/** The brief the question expert receives: the objective, the pattern, its example and criterion. */
export function patternBrief(objective: LearningObjective, pattern: QuestionPattern, chosen = false): string {
    return [
        `Learning objective: ${objective.name}: ${objective.summary}`,
        `Question pattern: ${pattern.name}: ${pattern.instruction}`,
        `Example of the reasoning (guidance only, never to reproduce): ${pattern.example}`,
        ...(pattern.criterion ? [`Quality criterion: ${pattern.criterion}`] : []),
        ...(pattern.answers?.includes('code') ? ['Code completion fits this pattern: when the subject has code, the question may be kind `code`, '
            + 'the student writing the one or two key lines of a short snippet.'] : []),
        // Chosen, the pattern repeats question after question: the variety must come from the questions themselves.
        ...(chosen ? ['The student chose this pattern to practise it: use it. The history may hold earlier questions with it; '
            + 'make this one differ from them in its problem, domain and the reasoning step it asks for.'] : []),
    ].join('\n');
}
