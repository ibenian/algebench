// The Edit Distance scene of Progressive Algorithm Optimization: from plain recursion on prefixes to one row and a
// saved number, in four leaps.
import { WORD_A, WORD_B, distTable, LAST_EDIT_SOURCE, lastEditTrace, RECURSION_SOURCE, recursionTrace, MEMO_SOURCE, memoTrace, TABLE_SOURCE, tableTrace,
    TWO_ROWS_SOURCE, twoRowsTrace, ONE_ROW_SOURCE, oneRowTrace, editReflectTrace, editAgreement, editCost } from './edit-distance.js';
import { editIllustrations } from './edit-distance-illustrations.js';
import { EDIT_DISTANCE } from './edit-distance-plan.js';
import { EDIT_DISTANCE_RECIPES } from './edit-distance-recipes.js';
import { GOLD, TEAL, PINK, VIOLET, doc, docExpr, label, leapDoc, leapPrompt, marker, scene, section } from './kit.js';
import type { Json, Col, Part } from './kit.js';

// ── Edit Distance ──
export const editDistance = (() => {
    const plan = EDIT_DISTANCE, a = WORD_A, b = WORD_B, m = a.length, n = b.length, w = n + 1, answer = distTable(a, b)[m]![n]!, c0 = editCost(a, b);
    const tested = { ...editAgreement(4, 'ab'), maxLen: 4, letters: 'ab' };
    const ILL = editIllustrations(a, b);
    // The three neighbours of the current cell, one colour each: up (delete), left (insert), up-left (replace or keep).
    const UP = TEAL, LEFTC = '#e0a071', DIAG = '#9dbde3', STACK = '#5aa9ff';
    // Cells not worked out yet (−1) stay dim; worked-out cells are violet; the current cell is gold and lit.
    const DIM = '#3b4452';
    const keyLabel = (c: Col) => label('key', c('keyText'), [-4, 6.2, 0]);
    const LO = [-4, -4.3, 0], RO = [3.5, -4.3, 0];
    const X0 = -3.2, XR = 5.0, HEAD = 5.0, rowY = (k: number) => 3.9 - k, ROW = 1.35;
    const cell = (id: string, origin: number[], rest: Json): Json => ({ id, type: 'array', itemType: 'number', origin, cellSize: ROW, fontSize: 16, labelSide: 'left', axisLabels: 'plane', showIndices: false, shape: [w], ...rest });
    /** A word's prefixes, in quotes: "" (none of it), then one letter more each, to the whole word. */
    const prefixes = (word: string) => Array.from({ length: word.length + 1 }, (_, k) => `"${word.slice(0, k)}"`);
    /** The column heads: column j is the prefix b[:j], so "" comes first and the last column is all of b. */
    const head = (id: string, x: number, y: number, name: string, rest: Json = {}): Json => ({ id, type: 'array', itemType: 'text', values: prefixes(b),
        origin: [x, y, 0], cellSize: ROW, fontSize: 13, label: name, labelSide: 'left', axisLabels: 'plane', showIndices: false, color: '#5b6b80', ...rest });
    /** Row i is the prefix a[:i]: "" first, all of a last. */
    const rowName = (k: number) => prefixes(a)[k]!;
    /** The two words, said once over everything: what the table is about. */
    const wordsLabel = (): Json => label('words', `'a = "${a}" (rows) → b = "${b}" (columns)'`, LO);
    /**
     * The colour of a cell of row `row` (a number, or an expression for the row a list holds) at column idx: the current
     * cell gold; with kind 2 (the last letters differ) its up, left and up-left neighbours; with kind 1 (they match)
     * only up-left. `rest` colours the other cells.
     */
    const current = (c: Col, row: string) => `(${c('i')} >= 0 and ${row} == ${c('i')} and idx == ${c('j')})`;
    /** A worked-out cell (its value ≥ 0) violet, else dim. */
    const filled = (value: string) => `${value} >= 0 ? '${VIOLET}' : ''`;
    const around = (c: Col, row: string, kind: string, rest = `''`) => {
        const I = c('i'), J = c('j');
        return `${current(c, row)} ? '${GOLD}' : ((${kind} == 2 and ${row} == ${I} - 1 and idx == ${J}) ? '${UP}' : ((${kind} == 2 and ${row} == ${I} and idx == ${J} - 1) ? '${LEFTC}' : ((${kind} >= 1 and ${row} == ${I} - 1 and idx == ${J} - 1) ? '${DIAG}' : (${rest}))))`;
    };
    /** The whole table: one array per row i, reading the flat frame column `from`; `rest(k)` adds each row's colours. */
    const matrix = (id: string, name: string, x: number, from: string, rest: (k: number) => Json): Json[] => [
        head(`${id}-head`, x, HEAD, name),
        ...Array.from({ length: m + 1 }, (_, k) => cell(`${id}-${k}`, [x, rowY(k), 0], { label: rowName(k), valueExpr: `arrayAt(${from}, ${k * w} + idx)`, color: DIM, ...rest(k) })),
    ];
    const WORD_A_EL = (c: Col, y: number): Json => ({ id: 'word-a', type: 'array', itemType: 'character', values: [...a], origin: [X0 + ROW, y, 0], cellSize: ROW, fontSize: 16, label: 'a', labelSide: 'left', axisLabels: 'plane',
        markers: [marker('i − 1', `${c('i')} - 1`, GOLD, `${c('i')} >= 1`)] });
    const headMark = (c: Col) => ({ markers: [marker('j', c('j'), GOLD, `${c('j')} >= 0`)] });
    const A_DOC = doc('a', 'The word to change.'), B_DOC = doc('b', 'The word to reach.'), I_DOC = doc('i', 'How many letters of `a` (the prefix `a[:i]`).'), J_DOC = doc('j', 'How many letters of `b` (the prefix `b[:j]`).');

    const prep: Part = {
        id: 'prep-last-edit', title: 'Prep: what the last letters cost', description: 'Free when the last letters match; otherwise one edit (delete, insert or replace) plus the cheapest of the three smaller problems.',
        source: LAST_EDIT_SOURCE, file: 'prep/last_edit.py', structure: ILL.prep, trace: lastEditTrace(a, b, [[1, 1], [2, 2], [m, n]]),
        prompt: 'A prep step: one decision per call, nothing to search. Make sure the learner sees the three ways the last letters can be dealt with (delete the last letter of a, insert the last letter of b, or line the two up, replacing one by the other if they differ), what each leaves to do (a smaller pair of prefixes), and that lining up matching letters costs nothing. The three numbers are given here; where they come from is the rest of the scene. Ask them to predict each call\'s answer first.',
        sections: [section(LAST_EDIT_SOURCE, 'le-same', 'Matching last letters are free', 'def last_edit(', 'return replace', 'Line them up and keep them: what is left costs `replace`.'),
            section(LAST_EDIT_SOURCE, 'le-differ', 'Otherwise one edit, then the cheapest rest', 'return 1 + min(', null, 'Whichever edit is made, it costs one; then the cheapest of the three smaller problems.')],
        annotations: [doc('last_edit', '`last_edit(same, delete, insert, replace)`: the fewest edits for two prefixes, given whether their last letters match and what the three smaller problems cost. One decision; every version below makes it for every pair of prefixes.'),
            doc('same', 'Whether the last letters of the two prefixes are equal.'), doc('delete', 'The cost after deleting the last letter of `a`: the rest of `a` against all of `b`.'),
            doc('insert', 'The cost after inserting the last letter of `b`: all of `a` against the rest of `b`.'), doc('replace', 'The cost after lining up the two last letters: the rest of `a` against the rest of `b`.'),
            docExpr(LAST_EDIT_SOURCE, 'return 1 + min(', 'min(delete, insert, replace)', 'The cheapest of the three smaller problems; the one edit is the `1 +`.')],
        elements: c => [
            wordsLabel(),
            ...matrix('dist', 'dist', X0, c('table'), k => ({ highlightExpr: current(c, String(k)), colorExpr: around(c, String(k), `(${c('same')} == 1 ? 1 : 2)`, filled(`arrayAt(${c('table')}, ${k * w} + idx)`)) })),
            label('call', c('callText'), LO), label('letters', c('lettersText'), LO), label('out', c('outText'), RO),
        ],
    };

    const base: Part = {
        id: 'base', title: 'Base solution: recursion on prefixes', description: 'dist(i, j) from the last letters: free on a match (one call), else one edit plus the cheapest of three calls. Nothing is kept, so the same pairs are worked out again and again.',
        source: RECURSION_SOURCE, file: 'v1_recursion.py', structure: ILL.base, trace: recursionTrace(a, b),
        prompt: 'The base solution: recursion on prefixes, with nothing kept. It is correct and exponential. Make sure the learner understands what dist(i, j) means (the fewest edits turning the first i letters of a into the first j letters of b), the empty-prefix cases (insert j letters, delete i letters), the free match and the three calls on a mismatch, and, from the "calls" table, that the same pair is called again and again. Ask them to predict how many times a pair like dist(3, 1) will be called. Do not name memoization, tables or rows here: the next step asks the learner to find that.',
        sections: [
            section(RECURSION_SOURCE, 'rc-def', 'One question per pair of prefixes', 'def edit_distance_recursive(', 'def dist(i, j)', 'dist(i, j): the fewest edits turning a[:i] into b[:j].'),
            section(RECURSION_SOURCE, 'rc-empty', 'An empty prefix', 'if i == 0:', 'best = i  # delete', 'Nothing of a left: insert j letters. Nothing of b left: delete i letters.'),
            section(RECURSION_SOURCE, 'rc-match', 'Matching last letters are free', 'elif a[i - 1] == b[j - 1]', 'best = dist(i - 1, j - 1)', 'One call, for the two shorter prefixes.'),
            section(RECURSION_SOURCE, 'rc-differ', 'Otherwise try all three edits', 'else:', 'dist(i - 1, j - 1))  # replace', 'Three new calls; one edit plus the cheapest.'),
            section(RECURSION_SOURCE, 'rc-ask', 'Ask for the whole words', 'return best', 'return dist(len(a), len(b))', 'The answer goes back to the caller and is not kept.')],
        annotations: [doc('edit_distance_recursive', '`edit_distance_recursive(a, b)`: the fewest edits turning `a` into `b`, by recursion on prefixes. Exponential time, O(m + n) space for the calls in progress.'),
            doc('dist', '`dist(i, j)`: the fewest edits turning `a[:i]` into `b[:j]`. It remembers nothing between calls.'), A_DOC, B_DOC, I_DOC, J_DOC, doc('best', 'The answer for this pair.'),
            docExpr(RECURSION_SOURCE, 'elif a[i - 1] == b[j - 1]', 'a[i - 1] == b[j - 1]', 'The last letters of the two prefixes (`a[:i]` ends with `a[i − 1]`).'),
            docExpr(RECURSION_SOURCE, 'best = 1 + min(dist(i - 1, j)', 'dist(i - 1, j)', 'A whole new chain of calls, even when this pair was worked out before.')],
        elements: c => [
            wordsLabel(),
            // Calls in progress blue; pairs called more than once pink; once, violet.
            ...matrix('calls', 'calls', X0, c('asked'), k => ({ highlightExpr: current(c, String(k)),
                colorExpr: around(c, String(k), c('kind'), `arrayAt(${c('stack')}, ${k * w} + idx) > 0 ? '${STACK}' : (arrayAt(${c('asked')}, ${k * w} + idx) > 1 ? '${PINK}' : (${filled(`arrayAt(${c('asked')}, ${k * w} + idx) - 1`)}))`) })),
            label('call', c('callText'), LO), label('cmp', c('cmpText'), LO, { highlightExpr: `${c('kind')} >= 1` }), label('best', c('bestText'), LO),
            label('calls', c('callsText'), RO), label('depth', c('depthText'), RO),
        ],
    };

    const memo: Part = {
        id: 'leap-1', title: `Leap 1: ${plan.leaps[0]!.title.toLowerCase()}`, description: 'dist(i, j) depends only on i and j: keep each answer in a memo the first time and read it back after that. O(mn).',
        source: MEMO_SOURCE, file: 'v2_memo.py', structure: ILL.memo, trace: memoTrace(a, b), prompt: leapPrompt(plan.leaps[0]!, 1),
        sections: [
            section(MEMO_SOURCE, 'mm-memo', 'A memo for the answers', 'def edit_distance_memo(', 'def dist(i, j)', 'Empty at first; keyed by the pair (i, j).'),
            section(MEMO_SOURCE, 'mm-read', 'Seen before? Read it back', 'if (i, j) in memo', 'return memo[(i, j)]', 'No further calls for a pair already worked out.'),
            section(MEMO_SOURCE, 'mm-rule', 'Otherwise the same rule', 'if i == 0:', 'dist(i - 1, j - 1))  # replace', 'Unchanged from the recursion.'),
            section(MEMO_SOURCE, 'mm-keep', 'Keep it', 'memo[(i, j)] = best', 'return dist(len(a), len(b))', 'The next call for this pair reads it back.')],
        annotations: [doc('edit_distance_memo', '`edit_distance_memo(a, b)`: the recursion with a memo. O(mn) time, O(mn) space.'),
            doc('memo', '`memo[(i, j)]`: dist(i, j), once worked out.'), doc('dist', '`dist(i, j)`: the fewest edits turning `a[:i]` into `b[:j]`, worked out at most once per pair.'), A_DOC, B_DOC, I_DOC, J_DOC, doc('best', 'The answer for this pair.'),
            docExpr(MEMO_SOURCE, 'if (i, j) in memo', '(i, j) in memo', 'Safe because dist(i, j) depends on `i` and `j` alone: a kept answer is what a fresh call would return.')],
        elements: c => [
            wordsLabel(),
            keyLabel(c),
            ...matrix('memo', 'memo', X0, c('memo'), k => ({ highlightExpr: current(c, String(k)), colorExpr: around(c, String(k), c('kind'), filled(`arrayAt(${c('memo')}, ${k * w} + idx)`)) })),
            ...matrix('calls', 'calls', XR, c('asked'), k => ({ highlightExpr: current(c, String(k)),
                colorExpr: `${current(c, String(k))} ? '${GOLD}' : (arrayAt(${c('asked')}, ${k * w} + idx) > 1 ? '${PINK}' : (${filled(`arrayAt(${c('asked')}, ${k * w} + idx) - 1`)}))` })),
            label('call', c('callText'), LO), label('cmp', c('cmpText'), LO, { highlightExpr: `${c('kind')} >= 1` }), label('best', c('bestText'), LO, { highlightExpr: `${c('hit')} == 1` }),
            label('calls', c('callsText'), RO), label('depth', c('depthText'), RO),
        ],
    };

    const table: Part = {
        id: 'leap-2', title: `Leap 2: ${plan.leaps[1]!.title.toLowerCase()}`, description: 'Each cell reads only up, left and up-left: fill the table row by row, left to right, with two loops and no calls. O(mn) time and space.',
        source: TABLE_SOURCE, file: 'v3_table.py', structure: ILL.table, trace: tableTrace(a, b), prompt: leapPrompt(plan.leaps[1]!, 2),
        sections: [
            section(TABLE_SOURCE, 'tb-make', 'A table of every pair', 'def edit_distance_table(', 'dist = [[0]', '(m + 1) rows, (n + 1) columns.'),
            section(TABLE_SOURCE, 'tb-row0', 'Row 0: insert j letters', 'for j in range(n + 1)', 'dist[0][j] = j', 'Nothing of a: insert the first j letters of b.'),
            section(TABLE_SOURCE, 'tb-rows', 'Each row; column 0: delete i letters', 'for i in range(1, m + 1)', 'dist[i][0] = i', 'Rows in order, so the row above is always complete.'),
            section(TABLE_SOURCE, 'tb-cell', 'Each cell from its three neighbours', 'for j in range(1, n + 1)', 'dist[i - 1][j - 1])  # replace', 'Left to right, so the cell to the left is done.'),
            section(TABLE_SOURCE, 'tb-answer', 'The last cell', 'return dist[m][n]', null, 'The whole words.')],
        annotations: [doc('edit_distance_table', '`edit_distance_table(a, b)`: the table filled row by row. O(mn) time, O(mn) space.'),
            doc('dist', '`dist[i][j]`: the fewest edits turning `a[:i]` into `b[:j]`.'), A_DOC, B_DOC, doc('m', 'The length of `a`.'), doc('n', 'The length of `b`.'), I_DOC, J_DOC,
            docExpr(TABLE_SOURCE, 'dist[i][j] = 1 + min(', 'dist[i - 1][j]', 'Up: already filled, because row i − 1 is complete. Where the recursion made a call, this reads a cell.')],
        elements: c => [
            wordsLabel(),
            keyLabel(c),
            ...matrix('dist', 'dist', X0, c('table'), k => ({ highlightExpr: current(c, String(k)), colorExpr: around(c, String(k), c('kind'), filled(`arrayAt(${c('table')}, ${k * w} + idx)`)) })),
            label('cell', c('cellText'), LO), label('cmp', c('cmpText'), LO), label('step', c('stepText'), RO), label('cells', c('cellsText'), RO),
        ],
    };

    // The rows kept, drawn under the column heads: up (row i − 1) on top, the row being filled below it.
    const ROWS_HEAD = 3.4, ROW1 = 2.2, ROW2 = 1.0, WORDS_Y = -1.1;
    const listRow = (id: string, name: string, y: number, from: string, rest: Json): Json =>
        ({ ...cell(id, [X0, y, 0], { label: name, color: DIM, ...rest }), shape: undefined, lengthExpr: `arrayCount(${from})`, valueExpr: `arrayAt(${from}, idx)` });
    const twoRows: Part = {
        id: 'leap-3', title: `Leap 3: ${plan.leaps[2]!.title.toLowerCase()}`, description: 'Row i reads only row i − 1: keep prev and cur, two rows of n + 1, and roll cur into prev. O(mn) time, O(n) space.',
        source: TWO_ROWS_SOURCE, file: 'v4_two_rows.py', structure: ILL.twoRows, trace: twoRowsTrace(a, b), prompt: leapPrompt(plan.leaps[2]!, 3),
        sections: [
            section(TWO_ROWS_SOURCE, 'tr-row0', 'Row 0', 'def edit_distance_two_rows(', 'prev = list(range(n + 1))', 'Insert the first j letters of b.'),
            section(TWO_ROWS_SOURCE, 'tr-new', 'A new row', 'for i in range(1, m + 1)', 'cur = [i] + [0] * n', 'cur[0]: delete the first i letters of a.'),
            section(TWO_ROWS_SOURCE, 'tr-cell', 'Each cell from prev and cur', 'for j in range(1, n + 1)', 'prev[j - 1])  # replace', 'Up prev[j], left cur[j − 1], up-left prev[j − 1].'),
            section(TWO_ROWS_SOURCE, 'tr-roll', 'The new row becomes the old one', 'prev = cur', 'return prev[n]', 'The row before it is dropped: nothing reads it again.')],
        annotations: [doc('edit_distance_two_rows', '`edit_distance_two_rows(a, b)`: the table, two rows at a time. O(mn) time, O(n) space.'),
            doc('prev', '`prev[j]`: dist[i − 1][j], the row above.'), doc('cur', '`cur[j]`: dist[i][j], the row being filled.'), A_DOC, B_DOC, I_DOC, J_DOC,
            docExpr(TWO_ROWS_SOURCE, 'prev = cur', 'prev = cur', 'The only row the next one reads. (No copy is needed: a new `cur` list is made for each row.)')],
        elements: c => [
            wordsLabel(),
            keyLabel(c), head('head', X0, ROWS_HEAD, 'b[:j]', headMark(c)),
            listRow('prev', 'prev', ROW1, c('prev'), { colorExpr: around(c, `${c('i')} - 1`, c('kind'), filled(`arrayAt(${c('prev')}, idx)`)) }),
            listRow('cur', 'cur', ROW2, c('cur'), { highlightExpr: current(c, c('i')), colorExpr: around(c, c('i'), c('kind'), filled(`arrayAt(${c('cur')}, idx)`)) }),
            WORD_A_EL(c, WORDS_Y),
            label('rows', c('rowText'), LO), label('cmp', c('cmpText'), LO), label('step', c('stepText'), RO), label('kept', c('keptText'), RO),
        ],
    };

    const oneRow: Part = {
        id: 'leap-4', title: `Leap 4: ${plan.leaps[3]!.title.toLowerCase()}`, description: 'Write row i over row i − 1, left to right; the one value lost, up-left, is saved in diag. O(mn) time, O(n) space: n + 2 numbers.',
        source: ONE_ROW_SOURCE, file: 'v5_one_row.py', structure: ILL.oneRow, trace: oneRowTrace(a, b), prompt: leapPrompt(plan.leaps[3]!, 4),
        sections: [
            section(ONE_ROW_SOURCE, 'or-row0', 'Row 0', 'def edit_distance_one_row(', 'row = list(range(n + 1))', 'Insert the first j letters of b.'),
            section(ONE_ROW_SOURCE, 'or-new', 'A new row, over the old one', 'for i in range(1, m + 1)', 'row[0] = i', 'Save the old row[0] in diag before overwriting it.'),
            section(ONE_ROW_SOURCE, 'or-save', 'Save the value about to go', 'for j in range(1, n + 1)', 'up = row[j]', 'row[j] still holds row i − 1; keep it.'),
            section(ONE_ROW_SOURCE, 'or-cell', 'Write the cell', 'if a[i - 1] == b[j - 1]', 'diag)  # replace', 'Up from up, left from row[j − 1] (already new), up-left from diag.'),
            section(ONE_ROW_SOURCE, 'or-pass', 'Hand on the up-left value', 'diag = up', 'return row[n]', 'The old row[j] is the next cell\'s up-left.')],
        annotations: [doc('edit_distance_one_row', '`edit_distance_one_row(a, b)`: the final version. O(mn) time, O(n) space.'),
            doc('row', '`row[j]`: dist[i][j] for j left of the cell being written, dist[i − 1][j] from it on.'), doc('diag', 'The old `row[j − 1]`: dist[i − 1][j − 1], the up-left value, which the overwrite has destroyed in the list.'),
            doc('up', 'The old `row[j]`: dist[i − 1][j], saved before it is overwritten.'), A_DOC, B_DOC, I_DOC, J_DOC,
            docExpr(ONE_ROW_SOURCE, 'diag = up', 'diag = up', 'The value just overwritten is the up-left neighbour of the next cell.')],
        elements: c => [
            wordsLabel(),
            keyLabel(c), head('head', X0, ROWS_HEAD, 'b[:j]', headMark(c)),
            // Left of j the row already holds row i (violet; gold at j); from j + 1 on it still holds row i − 1, drawn dim.
            listRow('row', 'row', ROW1, c('row'), { highlightExpr: `${c('i')} >= 1 and idx == ${c('j')}`,
                colorExpr: `(${c('i')} >= 1 and idx == ${c('j')}) ? '${GOLD}' : ((${c('kind')} == 2 and idx == ${c('j')} - 1) ? '${LEFTC}' : ((${c('i')} < 0 or idx < ${c('j')}) ? '${VIOLET}' : ''))` }),
            WORD_A_EL(c, WORDS_Y),
            label('rows', c('rowText'), LO), label('vars', c('varText'), LO, { highlightExpr: `${c('diag')} >= 0` }), label('step', c('stepText'), RO), label('kept', c('keptText'), RO),
        ],
    };

    const reflect: Part = {
        id: 'compare', title: 'Compare and reflect', description: 'The base solution and the final version on the same words, and five questions to answer in your own words.',
        source: ONE_ROW_SOURCE, file: 'final.py', structure: ILL.final, trace: editReflectTrace(a, b, tested),
        prompt: `The closing step. The learner is asked five reflection questions, one per frame; they answer in the chat. For each: let them answer in their own words first, say what is right in it, and fill in what is missing, briefly. The answers: (1) dist(i, j) is a pure function of (i, j), since the words never change, so a kept answer equals a fresh one; if it read something that changes between calls (a global counter, a mutable input) the memo would return stale answers; (2) a fixed fill order removes the calls and the stack, at the cost of filling some cells the memo never needed (here ${c0.cells} against ${c0.memoPairs}); (3) every cell reads only its own row and the row above, so older rows are dead; (4) writing left to right in place keeps up (still old) and left (already new) in the list; only up-left was overwritten, one step earlier, so one saved number restores it; (5) any of: memoizing a recursion whose answer depends only on its arguments (Longest Common Subsequence, unique paths, coin change), filling a table in dependency order, rolling rows when a row reads only the row above, saving the one overwritten value for in-place updates (0/1 knapsack in one row). Ask for a concrete other problem.`,
        sections: [section(ONE_ROW_SOURCE, 'or-all', 'The final version', 'def edit_distance_one_row(', 'return row[n]', 'One row overwritten left to right, and diag for the up-left value.')],
        annotations: [doc('edit_distance_one_row', '`edit_distance_one_row(a, b)`: the final version, reached in four leaps from the recursion.'), A_DOC, B_DOC],
        elements: c => [
            wordsLabel(),
            ...matrix('dist', 'dist', X0, c('table'), k => ({ highlightExpr: `${k} == ${m} and idx == ${n}`, colorExpr: `${k} == ${m} and idx == ${n} ? '${GOLD}' : '${VIOLET}'` })),
            label('rec', c('recText'), LO), label('table', c('tableText'), LO), label('row', c('rowText'), LO), label('ask', c('askText'), RO),
        ],
    };

    return scene(plan, {
        title: `Edit Distance (${plan.leaps.length} conceptual leaps)`, description: 'Turn word a into word b with the fewest edits, each edit inserting, deleting or replacing one letter. How many edits?',
        markdown: `# Edit Distance

${leapDoc(plan)}

**Problem:** turn word \`a\` into word \`b\` with the fewest **edits**. An edit inserts one letter, deletes one letter, or replaces one letter by another. How many edits are needed? (This is the Levenshtein distance.)

**Example:** a = "${a}", b = "${b}" → ${answer} edits: replace h by r ("rorse"), delete r ("rose"), delete e ("ros").

## How this scene works

As in the other scenes, it starts from a solution that is plainly correct and slow, and each step after it is one conceptual leap.

| Step | Version | Time | Space |
|---|---|---|---|
| Prep | one decision: what the last letters cost | | |
| Base solution | recursion on prefixes, nothing kept | O(3^(m + n)) | O(m + n) |
| Leap 1 | a memo for each pair (i, j) | O(mn) | O(mn) |
| Leap 2 | the table, filled row by row | O(mn) | O(mn) |
| Leap 3 | two rows | O(mn) | O(n) |
| Leap 4 | one row and a saved number | O(mn) | O(n) |
| Compare and reflect | base against final | | |

Here m is the length of a and n the length of b. Each leap step opens with what to look at in the version you just ran, **the question**, and then the **key points**. Stop on the question and try it yourself first; the tutor gives hints one at a time.

## The rule

\`dist(i, j)\` is the fewest edits turning the first \`i\` letters of \`a\` into the first \`j\` letters of \`b\`. Look at the last letters:

- If one prefix is empty, the other's letters are inserted or deleted: \`dist(0, j) = j\`, \`dist(i, 0) = i\`.
- If \`a[i − 1] == b[j − 1]\`, keep them, free: \`dist(i, j) = dist(i − 1, j − 1)\`.
- Otherwise one edit, then the cheapest rest: \`1 + min(dist(i − 1, j), dist(i, j − 1), dist(i − 1, j − 1))\`, for delete, insert and replace.

In the table, those three are the cell **above**, the cell to the **left** and the cell **above-left**. Every version uses this rule; they differ in where the three numbers come from.

**What the base solution costs.** The recursion makes ${c0.calls} calls for "${a}" and "${b}", for only ${(m + 1) * (n + 1)} pairs (i, j). With a memo it makes ${c0.memoCalls}, working out ${c0.memoPairs} pairs once each; the table fills all ${c0.cells} cells.`,
        prompt: `A Progressive Algorithm Optimization scene on Edit Distance (Levenshtein): ${plan.leaps.length} conceptual leaps from recursion on prefixes (exponential time), through a memo and a table filled row by row (O(mn) time and space), to two rows and then one row with a saved up-left value (O(mn) time, O(n) space). The steps are: a prep step, the base solution, one step per leap (each opens with the question and the key points, then runs the improved code), and a closing compare-and-reflect step. The aim is that the learner could have found each improvement: prefer questions to explanations, give hints one level at a time, and separate what was observed on these words from what is always true (and why). Follow the instructions of the step on screen.`,
        parts: [prep, base, memo, table, twoRows, oneRow, reflect], recipes: EDIT_DISTANCE_RECIPES,
    });
})();
