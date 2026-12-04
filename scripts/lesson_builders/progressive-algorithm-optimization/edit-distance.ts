/** Display-only Python and recorded runs for the Edit Distance scene: one algorithm version per step. */
import { recorder, lineIn } from './algorithms.js';

/** The words every step runs on: "horse" becomes "ros" in 3 edits, and the plain recursion makes 77 calls for it. */
export const WORD_A = 'horse', WORD_B = 'ros';
/** A word as its letters, recorded so the code's conditions (`a[i - 1] == b[j - 1]`) read it from the run. */
const letters = (w: string) => [...w] as unknown as number[];

/** The whole table, row by row: dist[i][j] is the fewest edits turning a[:i] into b[:j] (the reference the scene draws). */
export function distTable(a: string, b: string): number[][] {
    const m = a.length, n = b.length;
    const d = Array.from({ length: m + 1 }, (_, i) => Array.from({ length: n + 1 }, (__, j) => (i === 0 ? j : j === 0 ? i : 0)));
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++)
        d[i]![j] = a[i - 1] === b[j - 1] ? d[i - 1]![j - 1]! : 1 + Math.min(d[i - 1]![j]!, d[i]![j - 1]!, d[i - 1]![j - 1]!);
    return d;
}

/**
 * An independent answer, by search: the fewest single-letter edits (insert, delete or replace a letter) that turn a
 * into b, found by breadth-first search over strings. It knows nothing of prefixes or tables. Only for short words:
 * strings are kept to the letters of a and b and to at most one letter longer than the longer word.
 */
export function editsBySearch(a: string, b: string): number {
    const letters = [...new Set(a + b)], cap = Math.max(a.length, b.length) + 1;
    const seen = new Map<string, number>([[a, 0]]);
    let layer = [a];
    while (layer.length) {
        const next: string[] = [];
        for (const s of layer) {
            if (s === b) return seen.get(s)!;
            const d = seen.get(s)! + 1, out: string[] = [];
            for (let k = 0; k < s.length; k++) {
                out.push(s.slice(0, k) + s.slice(k + 1));
                for (const ch of letters) if (ch !== s[k]) out.push(s.slice(0, k) + ch + s.slice(k + 1));
            }
            if (s.length < cap) for (let k = 0; k <= s.length; k++) for (const ch of letters) out.push(s.slice(0, k) + ch + s.slice(k));
            for (const t of out) if (!seen.has(t)) { seen.set(t, d); next.push(t); }
        }
        layer = next;
    }
    throw new Error(`no edits found from ${a} to ${b}`);
}

const blank = (m: number, n: number) => Array.from({ length: (m + 1) * (n + 1) }, () => -1);
/** The cell (not on row 0 or column 0) a call-count table holds most: [i, j, times]. */
export function mostAsked(asked: number[], n: number): [number, number, number] {
    let best: [number, number, number] = [-1, -1, 0];
    asked.forEach((x, k) => { const i = Math.floor(k / (n + 1)), j = k % (n + 1); if (i > 0 && j > 0 && x > best[2]) best = [i, j, x]; });
    return best;
}
const plural = (k: number, word: string) => `${k} ${word}${k === 1 ? '' : 's'}`;
/** The letter a word has at a 1-based position, quoted. */
const at = (w: string, k: number) => `'${w[k - 1]}'`;

// ── Prep: the cost of the last letters ──

export const LAST_EDIT_SOURCE = `def last_edit(same, delete, insert, replace):
    if same:
        return replace  # the last letters match: keep them, free
    return 1 + min(delete, insert, replace)  # one edit, then the cheapest rest`;

/**
 * One decision per call, on cells of the example's table. Per frame: table (flat, row by row, −1 where not shown), i
 * and j (the cell; −1), same (1 the last letters match, 0 not, −1 not asked), and texts.
 */
export function lastEditTrace(a: string, b: string, cells: [number, number][]) {
    const L = lineIn(LAST_EDIT_SOURCE), n = b.length, d = distTable(a, b), w = n + 1;
    const v = { table: blank(a.length, n), i: -1, j: -1, same: -1, callText: 'call: —', lettersText: 'letters: —', outText: 'returns: —' };
    const { trace, emit } = recorder(v);
    cells.forEach(([i, j], c) => {
        const del = d[i - 1]![j]!, ins = d[i]![j - 1]!, rep = d[i - 1]![j - 1]!, same = a[i - 1] === b[j - 1], last = c === cells.length - 1;
        v.table = blank(a.length, n); v.table[(i - 1) * w + j] = del; v.table[i * w + j - 1] = ins; v.table[(i - 1) * w + j - 1] = rep;
        Object.assign(v, { i, j, same: -1, callText: `call ${c + 1} of ${cells.length}: last_edit(${same ? 'True' : 'False'}, ${del}, ${ins}, ${rep})`, lettersText: `a[:${i}] = "${a.slice(0, i)}", b[:${j}] = "${b.slice(0, j)}"`, outText: 'returns: —' });
        emit(L('def last_edit('), c === 0
            ? `One decision per call, and no loop: what the LAST letters cost. Turn "${a.slice(0, i)}" into "${b.slice(0, j)}". Its last letter can be deleted (then "${a.slice(0, i - 1)}" must become "${b.slice(0, j)}": ${plural(del, 'edit')}), the last letter of the target inserted (then "${a.slice(0, i)}" must become "${b.slice(0, j - 1)}": ${plural(ins, 'edit')}), or the two last letters lined up, replacing one by the other if they differ (then "${a.slice(0, i - 1)}" must become "${b.slice(0, j - 1)}": ${plural(rep, 'edit')}). Those three counts come in as delete, insert and replace.`
            : `A new call: "${a.slice(0, i)}" into "${b.slice(0, j)}". The three smaller problems cost ${del} (delete), ${ins} (insert) and ${rep} (replace).`);
        v.same = same ? 1 : 0; v.lettersText = `${at(a, i)} ${same ? '==' : '!='} ${at(b, j)}`;
        if (same) {
            v.outText = `returns ${rep}`; v.table[i * w + j] = rep;
            emit(L('return replace'), `The last letters are both ${at(a, i)}: line them up and keep them, at no cost. What is left is "${a.slice(0, i - 1)}" into "${b.slice(0, j - 1)}": ${plural(rep, 'edit')}.${last ? ' The whole rule: free when the last letters match, else one edit plus the cheapest of the three smaller problems. Every version in this scene uses it; they differ only in where the three numbers come from.' : ''}`, last ? 'Done' : 'Running');
        } else {
            const out = 1 + Math.min(del, ins, rep); v.outText = `returns 1 + min(${del}, ${ins}, ${rep}) = ${out}`; v.table[i * w + j] = out;
            emit(L('return 1 + min('), `${at(a, i)} and ${at(b, j)} differ, so the last letters cost one edit, whichever it is. Then take the cheapest rest: 1 + min(${del}, ${ins}, ${rep}) = ${out}.${last ? ' The whole rule: free when the last letters match, else one edit plus the cheapest of the three smaller problems. Every version in this scene uses it; they differ only in where the three numbers come from.' : ''}`, last ? 'Done' : 'Running');
        }
    });
    return trace;
}

// ── Base solution: three-way recursion on prefixes, nothing kept. Exponential ──

export const RECURSION_SOURCE = `def edit_distance_recursive(a, b):
    def dist(i, j):  # the fewest edits turning a[:i] into b[:j]
        if i == 0:
            best = j  # insert the first j letters of b
        elif j == 0:
            best = i  # delete the first i letters of a
        elif a[i - 1] == b[j - 1]:
            best = dist(i - 1, j - 1)  # the last letters match: keep them
        else:
            best = 1 + min(dist(i - 1, j),  # delete a[i - 1]
                           dist(i, j - 1),  # insert b[j - 1]
                           dist(i - 1, j - 1))  # replace a[i - 1] by b[j - 1]
        return best
    return dist(len(a), len(b))`;

/** Per frame of a call-by-call run: the counters and texts both recursions share. */
type CallVars = { a: number[]; b: number[]; asked: number[]; stack: number[]; answer: number; i: number; j: number; kind: number; calls: number; depth: number; callText: string; cmpText: string; bestText: string; callsText: string; depthText: string };

/**
 * Recursion: dist(i, j) from the three smaller pairs, or one when the last letters match. Nothing is remembered. Per
 * frame: asked (flat, row by row: how many times dist(i, j) was called), stack (1 on the cells whose calls are in
 * progress), i and j (the call; −1), kind (0 an empty prefix, 1 the last letters match, 2 they differ; −1), calls
 * and depth, and label texts.
 */
export function recursionTrace(a: string, b: string) {
    const L = lineIn(RECURSION_SOURCE), m = a.length, n = b.length, w = n + 1;
    const v: CallVars = { a: letters(a), b: letters(b), asked: blank(m, n).map(() => 0), stack: blank(m, n).map(() => 0), answer: -1, i: -1, j: -1, kind: -1, calls: 0, depth: 0,
        callText: 'call: —', cmpText: 'letters: —', bestText: 'best: —', callsText: 'calls = 0', depthText: 'calls in progress = 0' };
    const { trace, emit } = recorder(v);
    emit(L('def edit_distance_recursive('), `Turn "${a}" into "${b}" with the fewest edits, each edit inserting, deleting or replacing one letter. The plainest correct idea: look only at the last letters. dist(i, j) is the fewest edits turning the first i letters of a into the first j letters of b, and the prep step's rule gives it from smaller prefixes.`);
    emit(L('return dist(len(a), len(b))'), `Ask for the whole words: dist(${m}, ${n}), "${a}" into "${b}".`);
    const dist = (i: number, j: number, depth: number): number => {
        v.calls++; v.callsText = `calls = ${v.calls}`; v.asked[i * w + j]!++; v.stack[i * w + j] = 1;
        const times = v.asked[i * w + j]!, again = times > 1 ? ` This is time ${times} that dist(${i}, ${j}) is asked for, and it is worked out from scratch again.` : '';
        const here = { i, j, depth, callText: `dist(${i}, ${j}): "${a.slice(0, i)}" into "${b.slice(0, j)}"`, cmpText: 'letters: —', bestText: 'best: —', depthText: `calls in progress = ${depth}` };
        Object.assign(v, here, { kind: -1 });
        let best: number;
        if (i === 0 || j === 0) {
            best = i === 0 ? j : i; v.kind = 0; v.bestText = `best = ${best}`;
            emit(L(i === 0 ? 'best = j' : 'best = i'), i === 0 ? `dist(0, ${j}): nothing of a is left, so the ${plural(j, 'letter')} of "${b.slice(0, j)}" must be inserted: ${best}.${again}` : `dist(${i}, 0): nothing of b is left, so the ${plural(i, 'letter')} of "${a.slice(0, i)}" must be deleted: ${best}.${again}`);
        } else if (a[i - 1] === b[j - 1]) {
            v.kind = 1; v.cmpText = `${at(a, i)} == ${at(b, j)}`;
            emit(L('elif a[i - 1] == b[j - 1]'), `dist(${i}, ${j}): "${a.slice(0, i)}" into "${b.slice(0, j)}". The last letters are both ${at(a, i)}: keep them, free. One call: dist(${i - 1}, ${j - 1}).${again}`);
            const d = dist(i - 1, j - 1, depth + 1);
            Object.assign(v, here, { kind: 1, cmpText: `${at(a, i)} == ${at(b, j)}`, bestText: `best = ${d}` }); best = d;
            emit(L('best = dist(i - 1, j - 1)'), `dist(${i - 1}, ${j - 1}) came back with ${d}, so dist(${i}, ${j}) = ${d}. It goes back to the caller and is not kept.`);
        } else {
            v.kind = 2; v.cmpText = `${at(a, i)} != ${at(b, j)}`;
            emit(L('elif a[i - 1] == b[j - 1]'), `dist(${i}, ${j}): "${a.slice(0, i)}" into "${b.slice(0, j)}". ${at(a, i)} and ${at(b, j)} differ: try all three edits, three new calls: dist(${i - 1}, ${j}), dist(${i}, ${j - 1}) and dist(${i - 1}, ${j - 1}).${again}`);
            const del = dist(i - 1, j, depth + 1), ins = dist(i, j - 1, depth + 1), rep = dist(i - 1, j - 1, depth + 1);
            best = 1 + Math.min(del, ins, rep);
            Object.assign(v, here, { kind: 2, cmpText: `${at(a, i)} != ${at(b, j)}`, bestText: `best = 1 + min(${del}, ${ins}, ${rep}) = ${best}` });
            emit(L('best = 1 + min(dist(i - 1, j)'), `The three calls came back: delete ${del}, insert ${ins}, replace ${rep}. dist(${i}, ${j}) = 1 + ${Math.min(del, ins, rep)} = ${best}. It goes back to the caller and is not kept.`);
        }
        v.stack[i * w + j] = 0;
        return best;
    };
    const answer = dist(m, n, 1);
    const asked = v.asked.filter(x => x > 0).length, [mi, mj, most] = mostAsked(v.asked, n);
    Object.assign(v, { answer, i: -1, j: -1, kind: -1, depth: 0, callText: 'call: —', cmpText: 'letters: —', bestText: `answer = ${answer}`, depthText: 'calls in progress = 0' });
    emit(L('return dist(len(a), len(b))'), `${plural(answer, 'edit')} turn "${a}" into "${b}". Why it is right: any way of editing ends by dealing with the last letters in one of these ways, and every one was tried. Cost: ${v.calls} calls, for only ${asked} different pairs (i, j)${most > 1 ? `; dist(${mi}, ${mj}) alone was worked out ${most} times (the "calls" table counts them)` : ''}. Each call can make three more, so the calls grow exponentially with the lengths: O(3^(m + n)) in the worst case. Space: the calls in progress, at most m + n + 1.`, 'Done');
    return trace;
}

// ── Leap 1: the answer for (i, j) depends only on (i, j), so keep it. O(mn) time and space ──

export const MEMO_SOURCE = `def edit_distance_memo(a, b):
    memo = {}  # (i, j) -> dist(i, j), once worked out
    def dist(i, j):  # the fewest edits turning a[:i] into b[:j]
        if (i, j) in memo:
            return memo[(i, j)]  # worked out before: read it back
        if i == 0:
            best = j  # insert the first j letters of b
        elif j == 0:
            best = i  # delete the first i letters of a
        elif a[i - 1] == b[j - 1]:
            best = dist(i - 1, j - 1)  # the last letters match: keep them
        else:
            best = 1 + min(dist(i - 1, j),  # delete a[i - 1]
                           dist(i, j - 1),  # insert b[j - 1]
                           dist(i - 1, j - 1))  # replace a[i - 1] by b[j - 1]
        memo[(i, j)] = best  # keep it
        return best
    return dist(len(a), len(b))`;

/** As recursionTrace, plus memo (flat, −1 not worked out) and hit (1 on a call answered from the memo, else 0), lookups and texts. */
export function memoTrace(a: string, b: string) {
    const L = lineIn(MEMO_SOURCE), m = a.length, n = b.length, w = n + 1, top = L('def edit_distance_memo('), base = recursionTrace(a, b).at(-1)!;
    const v = { a: letters(a), b: letters(b), asked: blank(m, n).map(() => 0), stack: blank(m, n).map(() => 0), memo: blank(m, n), answer: -1, i: -1, j: -1, kind: -1, hit: 0, calls: 0, depth: 0, hits: 0,
        keyText: 'key point: —', callText: 'call: —', cmpText: 'letters: —', bestText: 'best: —', callsText: 'calls = 0', depthText: 'calls in progress = 0' };
    const { trace, emit } = recorder(v);
    const [mi, mj, most] = mostAsked(base.asked as number[], n);
    emit(top, `The recursion made ${base.calls} calls for "${a}" and "${b}". Look at the "calls" table it left${most > 1 ? `: dist(${mi}, ${mj}) was worked out ${most} times, from scratch each time` : ''}.`);
    emit(top, 'The question for this leap: The recursion asks about the same pair of prefixes again and again. Can the answer be different the second time?');
    v.keyText = 'key point: dist(i, j) depends only on i and j';
    emit(top, `Key point 1: no. dist(i, j) is about a[:i] and b[:j] and nothing else: the words do not change, and nothing outside the call affects it. Asked twice, it gives the same number twice.`);
    v.keyText = 'key point: at most (m + 1)(n + 1) different answers';
    emit(top, `Key point 2: so there are at most (m + 1)(n + 1) different questions, here ${(m + 1) * (n + 1)}, however many calls are made. The recursion made ${base.calls}.`);
    v.keyText = 'key point: keep each answer, read it back';
    emit(top, 'Key point 3: keep each answer the first time it is worked out, in a dictionary keyed by (i, j), and read it back on every later call. The rule is the same; only repeats change.');
    v.keyText = 'key point: each pair worked out once';
    v.memo = blank(m, n);
    emit(L('memo = {}'), 'Nothing is worked out yet: the memo is empty (−1 in every cell of the picture).');
    const dist = (i: number, j: number, depth: number): number => {
        const k = i * w + j; v.calls++; v.callsText = `calls = ${v.calls}`; v.asked[k]!++;
        const here = { i, j, depth, callText: `dist(${i}, ${j}): "${a.slice(0, i)}" into "${b.slice(0, j)}"`, cmpText: 'letters: —', bestText: 'best: —', depthText: `calls in progress = ${depth}` };
        Object.assign(v, here, { kind: -1, hit: 0 });
        if (v.memo[k]! >= 0) {
            v.hit = 1; v.hits++; v.bestText = `memo[(${i}, ${j})] = ${v.memo[k]}`;
            emit(L('return memo[(i, j)]'), `dist(${i}, ${j}) again: it is in the memo, ${v.memo[k]}. Read back: no further calls.`);
            v.hit = 0;
            return v.memo[k]!;
        }
        v.stack[k] = 1;
        let best: number;
        if (i === 0 || j === 0) {
            best = i === 0 ? j : i; v.kind = 0;
        } else if (a[i - 1] === b[j - 1]) {
            v.kind = 1; v.cmpText = `${at(a, i)} == ${at(b, j)}`;
            emit(L('elif a[i - 1] == b[j - 1]'), `dist(${i}, ${j}), first time: the last letters are both ${at(a, i)}. One call: dist(${i - 1}, ${j - 1}).`);
            best = dist(i - 1, j - 1, depth + 1);
            Object.assign(v, here, { kind: 1, hit: 0, cmpText: `${at(a, i)} == ${at(b, j)}` });
        } else {
            v.kind = 2; v.cmpText = `${at(a, i)} != ${at(b, j)}`;
            emit(L('elif a[i - 1] == b[j - 1]'), `dist(${i}, ${j}), first time: ${at(a, i)} and ${at(b, j)} differ. Three calls, as before; some of them will be read back.`);
            const del = dist(i - 1, j, depth + 1), ins = dist(i, j - 1, depth + 1), rep = dist(i - 1, j - 1, depth + 1);
            best = 1 + Math.min(del, ins, rep);
            Object.assign(v, here, { kind: 2, hit: 0, cmpText: `${at(a, i)} != ${at(b, j)}`, bestText: `best = 1 + min(${del}, ${ins}, ${rep})` });
        }
        v.memo[k] = best; v.bestText = `memo[(${i}, ${j})] = ${best}`;
        const how = i === 0 ? `nothing of a is left: insert ${plural(j, 'letter')}` : j === 0 ? `nothing of b is left: delete ${plural(i, 'letter')}` : v.kind === 1 ? 'the same as dist(' + (i - 1) + ', ' + (j - 1) + ')' : `one edit plus the cheapest of the three`;
        emit(L('memo[(i, j)] = best'), `dist(${i}, ${j}) = ${best} (${how}). Kept: the next call for (${i}, ${j}) reads it back.`);
        v.stack[k] = 0;
        return best;
    };
    const answer = dist(m, n, 1);
    const kept = v.memo.filter(x => x >= 0).length;
    Object.assign(v, { answer, i: -1, j: -1, kind: -1, hit: 0, depth: 0, callText: 'call: —', cmpText: 'letters: —', bestText: `answer = ${answer}`, depthText: 'calls in progress = 0', keyText: 'key point: O(mn) time, O(mn) space' });
    emit(L('return dist(len(a), len(b))'), `${plural(answer, 'edit')}, the same as the recursion. Why it is right: a kept answer is the number the recursion would have worked out again. Cost: ${v.calls} calls, where the recursion made ${base.calls}: ${kept} pairs worked out once each, and ${v.hits} calls read back. At most (m + 1)(n + 1) pairs, each with at most three lookups: O(mn) time. The price: the memo, O(mn) space, and the calls in progress still use the stack.`, 'Done');
    return trace;
}

// ── Leap 2: every cell needs its left, upper and upper-left neighbours, so fill row by row. O(mn), O(mn) ──

export const TABLE_SOURCE = `def edit_distance_table(a, b):
    m, n = len(a), len(b)
    dist = [[0] * (n + 1) for _ in range(m + 1)]  # dist[i][j]: the fewest edits turning a[:i] into b[:j]
    for j in range(n + 1):
        dist[0][j] = j  # insert the first j letters of b
    for i in range(1, m + 1):
        dist[i][0] = i  # delete the first i letters of a
        for j in range(1, n + 1):
            if a[i - 1] == b[j - 1]:
                dist[i][j] = dist[i - 1][j - 1]  # the last letters match: keep them
            else:
                dist[i][j] = 1 + min(dist[i - 1][j],  # delete a[i - 1]
                                     dist[i][j - 1],  # insert b[j - 1]
                                     dist[i - 1][j - 1])  # replace a[i - 1] by b[j - 1]
    return dist[m][n]`;

/** Per frame: table (flat, −1 not filled), i and j (−1), kind (0 an edge cell, 1 match, 2 differ; −1), cells (filled so far), and texts. */
export function tableTrace(a: string, b: string) {
    const L = lineIn(TABLE_SOURCE), m = a.length, n = b.length, w = n + 1, top = L('def edit_distance_table('), memo = memoTrace(a, b).at(-1)!;
    const v = { table: blank(m, n), answer: -1, i: -1, j: -1, kind: -1, cells: 0, keyText: 'key point: —', cellText: 'cell: —', cmpText: 'letters: —', stepText: 'step: —', cellsText: 'cells filled = 0' };
    const { trace, emit } = recorder(v);
    emit(top, `The memo version made ${memo.calls} calls and kept ${(memo.memo as number[]).filter(x => x >= 0).length} answers, in the order the calls happened to finish. Look at which cells each answer was built from: dist(i, j) read dist(i − 1, j), dist(i, j − 1) and dist(i − 1, j − 1).`);
    emit(top, 'The question for this leap: Which cells must be known before cell (i, j) can be worked out, and is there an order that always has them ready?');
    v.keyText = 'key point: up, left, up-left';
    emit(top, 'Key point 1: three at most: the cell above it (i − 1, j), the cell to its left (i, j − 1), and the cell above-left (i − 1, j − 1). All three are in an earlier row, or earlier in the same row.');
    v.keyText = 'key point: row by row, left to right';
    emit(top, 'Key point 2: so fill the table row by row, each row from left to right. When a cell is reached, the row above is complete and the cells to its left are done: all three neighbours are ready.');
    v.keyText = 'key point: loops, not calls';
    emit(top, 'Key point 3: then no call ever has to wait for another. The recursion becomes two loops; each dist(…) call becomes the lookup dist[…][…]. Row 0 and column 0 are the empty-prefix cases.');
    v.keyText = 'key point: every cell once, in order';
    emit(L('dist = [[0] * (n + 1)'), `A table of ${m + 1} rows (i = 0..${m}, the prefixes of "${a}") and ${n + 1} columns (j = 0..${n}, the prefixes of "${b}"). Nothing is filled yet (−1 in the picture).`);
    const set = (i: number, j: number, x: number) => { v.table[i * w + j] = x; v.cells++; v.cellsText = `cells filled = ${v.cells}`; };
    for (let j = 0; j <= n; j++) {
        set(0, j, j); Object.assign(v, { i: 0, j, kind: 0, cellText: `cell (0, ${j})`, cmpText: 'letters: —', stepText: `dist[0][${j}] = ${j}` });
        emit(L('dist[0][j] = j'), j === 0 ? 'Row 0: nothing of a. The empty word into the empty word: 0 edits.' : `"" into "${b.slice(0, j)}": insert ${plural(j, 'letter')}.`);
    }
    for (let i = 1; i <= m; i++) {
        set(i, 0, i); Object.assign(v, { i, j: 0, kind: 0, cellText: `cell (${i}, 0)`, cmpText: `row ${i}: a[${i - 1}] = ${at(a, i)}`, stepText: `dist[${i}][0] = ${i}` });
        emit(L('dist[i][0] = i'), `Row ${i}, the prefix "${a.slice(0, i)}". Column 0: "${a.slice(0, i)}" into "": delete ${plural(i, 'letter')}.`);
        for (let j = 1; j <= n; j++) {
            const up = v.table[(i - 1) * w + j]!, left = v.table[i * w + j - 1]!, diag = v.table[(i - 1) * w + j - 1]!;
            Object.assign(v, { j, cellText: `cell (${i}, ${j})` });
            if (a[i - 1] === b[j - 1]) {
                set(i, j, diag); Object.assign(v, { kind: 1, cmpText: `${at(a, i)} == ${at(b, j)}`, stepText: `dist[${i}][${j}] = dist[${i - 1}][${j - 1}] = ${diag}` });
                emit(L('dist[i][j] = dist[i - 1][j - 1]'), `"${a.slice(0, i)}" into "${b.slice(0, j)}": the last letters are both ${at(a, i)}, so it costs what the up-left cell costs: ${diag}. Read, not called.`);
            } else {
                const x = 1 + Math.min(up, left, diag);
                set(i, j, x); Object.assign(v, { kind: 2, cmpText: `${at(a, i)} != ${at(b, j)}`, stepText: `dist[${i}][${j}] = 1 + min(${up}, ${left}, ${diag}) = ${x}` });
                emit(L('dist[i][j] = 1 + min('), `"${a.slice(0, i)}" into "${b.slice(0, j)}": ${at(a, i)} != ${at(b, j)}. Up ${up}, left ${left}, up-left ${diag}, all filled already: 1 + ${Math.min(up, left, diag)} = ${x}.`);
            }
        }
    }
    Object.assign(v, { answer: v.table[m * w + n]!, i: -1, j: -1, kind: -1, cellText: 'cell: —', cmpText: 'letters: —', stepText: `dist[${m}][${n}] = ${v.table[m * w + n]}`, keyText: 'key point: O(mn) time, O(mn) space' });
    emit(L('return dist[m][n]'), `${plural(v.table[m * w + n]!, 'edit')}, as before. Why it is right: each cell is the same rule as dist(i, j), worked out only after the cells it reads, so by induction over the fill order every cell is right. Cost: ${v.cells} cells, each from at most three lookups: O(mn) time, no calls and no stack. Space: the whole table, O(mn). It fills some cells the memo never needed (${v.cells} against ${(memo.memo as number[]).filter(x => x >= 0).length}), but each is one loop step, not a call.`, 'Done');
    return trace;
}

// ── Leap 3: row i reads only row i − 1, so keep two rows. O(mn) time, O(n) space ──

export const TWO_ROWS_SOURCE = `def edit_distance_two_rows(a, b):
    m, n = len(a), len(b)
    prev = list(range(n + 1))  # row 0: insert the first j letters of b
    for i in range(1, m + 1):
        cur = [i] + [0] * n  # row i; cur[0]: delete the first i letters of a
        for j in range(1, n + 1):
            if a[i - 1] == b[j - 1]:
                cur[j] = prev[j - 1]  # the last letters match: keep them
            else:
                cur[j] = 1 + min(prev[j],  # delete a[i - 1]
                                 cur[j - 1],  # insert b[j - 1]
                                 prev[j - 1])  # replace a[i - 1] by b[j - 1]
        prev = cur  # row i is the row above the next one
    return prev[n]`;

/** Per frame: prev and cur (the two rows kept; −1 not filled), i and j (−1), kind (as tableTrace), and texts. */
export function twoRowsTrace(a: string, b: string) {
    const L = lineIn(TWO_ROWS_SOURCE), m = a.length, n = b.length, top = L('def edit_distance_two_rows(');
    const none = () => Array.from({ length: n + 1 }, () => -1);
    const v = { prev: none(), cur: none(), answer: -1, i: -1, j: -1, kind: -1, keyText: 'key point: —', rowText: 'rows: —', cmpText: 'letters: —', stepText: 'step: —', keptText: 'numbers kept: —' };
    const { trace, emit } = recorder(v);
    emit(top, `The table version filled all ${(m + 1) * (n + 1)} cells and kept them to the end. Look at which rows the cells of row i read: dist[i - 1][…] and dist[i][…], nothing higher up.`);
    emit(top, 'The question for this leap: Once row i is filled, which rows will ever be read again?');
    v.keyText = 'key point: row i reads only rows i and i − 1';
    emit(top, 'Key point 1: only row i itself, when row i + 1 is filled. Every neighbour of a cell is in its own row or the row just above. Rows i − 1 and higher are never read again.');
    v.keyText = 'key point: two rows';
    emit(top, `Key point 2: so keep two rows of ${n + 1} numbers: prev, the row above, and cur, the row being filled. Up is prev[j], up-left prev[j − 1], left cur[j − 1].`);
    v.keyText = 'key point: the new row becomes the old one';
    emit(top, 'Key point 3: when cur is full, it becomes prev for the next row, and a new cur starts. The answer is the last number of the last row.');
    v.keyText = 'key point: two rows of n + 1';
    v.prev = Array.from({ length: n + 1 }, (_, j) => j); Object.assign(v, { i: 0, rowText: 'prev = row 0', keptText: `numbers kept = ${n + 1}` });
    emit(L('prev = list(range(n + 1))'), `Row 0: "" into each prefix of "${b}": ${v.prev.join(', ')}.`);
    for (let i = 1; i <= m; i++) {
        v.cur = none(); v.cur[0] = i; Object.assign(v, { i, j: 0, kind: 0, rowText: `prev = row ${i - 1}, cur = row ${i}`, cmpText: `a[${i - 1}] = ${at(a, i)}`, stepText: `cur[0] = ${i}`, keptText: `numbers kept = ${2 * (n + 1)}` });
        emit(L('cur = [i] + [0] * n'), `Row ${i}, "${a.slice(0, i)}". A fresh row; cur[0] = ${i} (delete ${plural(i, 'letter')}). Only row ${i - 1} is kept from before.`);
        for (let j = 1; j <= n; j++) {
            const up = v.prev[j]!, left = v.cur[j - 1]!, diag = v.prev[j - 1]!; v.j = j;
            if (a[i - 1] === b[j - 1]) {
                v.cur[j] = diag; Object.assign(v, { kind: 1, cmpText: `${at(a, i)} == ${at(b, j)}`, stepText: `cur[${j}] = prev[${j - 1}] = ${diag}` });
                emit(L('cur[j] = prev[j - 1]'), `Both ${at(a, i)}: cur[${j}] = prev[${j - 1}] = ${diag}.`);
            } else {
                const x = 1 + Math.min(up, left, diag); v.cur[j] = x;
                Object.assign(v, { kind: 2, cmpText: `${at(a, i)} != ${at(b, j)}`, stepText: `cur[${j}] = 1 + min(${up}, ${left}, ${diag}) = ${x}` });
                emit(L('cur[j] = 1 + min('), `${at(a, i)} != ${at(b, j)}: up prev[${j}] = ${up}, left cur[${j - 1}] = ${left}, up-left prev[${j - 1}] = ${diag}. cur[${j}] = ${x}.`);
            }
        }
        v.prev = v.cur.slice(); Object.assign(v, { j: -1, kind: -1, rowText: `prev = row ${i}`, stepText: 'prev = cur' });
        emit(L('prev = cur'), i < m ? `Row ${i} is full: ${v.prev.join(', ')}. It becomes prev; row ${i - 1} is dropped, never to be read again.` : `Row ${i}, the last, is full: ${v.prev.join(', ')}.`);
    }
    Object.assign(v, { answer: v.prev[n]!, i: -1, j: -1, kind: -1, cmpText: 'letters: —', stepText: `prev[${n}] = ${v.prev[n]}`, keyText: 'key point: O(mn) time, O(n) space' });
    emit(L('return prev[n]'), `${plural(v.prev[n]!, 'edit')}, as before. Why it is right: every cell is worked out from the same three neighbours as in the table; only rows that will never be read again were dropped. Cost: still O(mn) time; space O(n), ${2 * (n + 1)} numbers where the table kept ${(m + 1) * (n + 1)}.`, 'Done');
    return trace;
}

// ── Leap 4: one row, overwritten left to right, and the up-left value saved in one number. O(mn) time, O(n) space ──

export const ONE_ROW_SOURCE = `def edit_distance_one_row(a, b):
    m, n = len(a), len(b)
    row = list(range(n + 1))  # row 0: insert the first j letters of b
    for i in range(1, m + 1):
        diag = row[0]  # the old row[0]: dist[i - 1][0]
        row[0] = i  # delete the first i letters of a
        for j in range(1, n + 1):
            up = row[j]  # the old row[j]: dist[i - 1][j], about to be overwritten
            if a[i - 1] == b[j - 1]:
                row[j] = diag  # the last letters match: keep them
            else:
                row[j] = 1 + min(up,  # delete a[i - 1]
                                 row[j - 1],  # insert b[j - 1]
                                 diag)  # replace a[i - 1] by b[j - 1]
            diag = up  # the old row[j] is the next cell's up-left
    return row[n]`;

/** Per frame: row (−1 not filled), i and j (−1), diag and up (−1), kind (as tableTrace), and texts. */
export function oneRowTrace(a: string, b: string) {
    const L = lineIn(ONE_ROW_SOURCE), m = a.length, n = b.length, top = L('def edit_distance_one_row(');
    const v = { row: Array.from({ length: n + 1 }, () => -1), answer: -1, i: -1, j: -1, diag: -1, up: -1, kind: -1, keyText: 'key point: —', rowText: 'row: —', varText: 'diag: —, up: —', stepText: 'step: —', keptText: 'numbers kept: —' };
    const { trace, emit } = recorder(v);
    emit(top, `The two-row version kept prev and cur, ${2 * (n + 1)} numbers. Look at cur[j] as it is written: it reads prev[j], prev[j − 1] and cur[j − 1], and after that prev[j − 1] is never read again.`);
    emit(top, 'The question for this leap: When cell j of the new row is written, which old value does it destroy, and who still needs it?');
    v.keyText = 'key point: write the new row over the old one';
    emit(top, 'Key point 1: write row i into the same list as row i − 1, from left to right. Left of j the list holds row i, from j on it still holds row i − 1. Up is row[j] (still old), left is row[j − 1] (already new).');
    v.keyText = 'key point: the up-left value is overwritten';
    emit(top, 'Key point 2: the only casualty is the up-left value, old row[j − 1]: it was overwritten one step ago, and cell j needs it. Nothing else read later is lost.');
    v.keyText = 'key point: save it in one number, diag';
    emit(top, 'Key point 3: so save it. Before row[j] is overwritten, keep its old value in up; after writing, hand it on: diag = up, the up-left value of cell j + 1. One list and one saved number.');
    v.keyText = 'key point: one row and one number';
    v.row = Array.from({ length: n + 1 }, (_, j) => j); Object.assign(v, { i: 0, rowText: 'row = row 0', keptText: `numbers kept = ${n + 2}` });
    emit(L('row = list(range(n + 1))'), `Row 0: ${v.row.join(', ')}.`);
    for (let i = 1; i <= m; i++) {
        v.diag = v.row[0]!; v.row[0] = i; Object.assign(v, { i, j: 0, up: -1, kind: 0, rowText: `row ${i} up to j, row ${i - 1} after`, varText: `diag = ${v.diag}, up: —`, stepText: `row[0] = ${i}` });
        emit(L('row[0] = i'), `Row ${i}, "${a.slice(0, i)}". diag saved the old row[0], ${v.diag}, before row[0] became ${i}.`);
        for (let j = 1; j <= n; j++) {
            v.up = v.row[j]!; v.j = j; const left = v.row[j - 1]!, diag = v.diag;
            if (a[i - 1] === b[j - 1]) {
                v.row[j] = diag; Object.assign(v, { kind: 1, varText: `diag = ${diag}, up = ${v.up}`, stepText: `${at(a, i)} == ${at(b, j)}: row[${j}] = diag = ${diag}` });
                emit(L('row[j] = diag'), `Both ${at(a, i)}: row[${j}] = diag = ${diag}. The old row[${j}], ${v.up}, is safe in up.`);
            } else {
                const x = 1 + Math.min(v.up, left, diag); v.row[j] = x;
                Object.assign(v, { kind: 2, varText: `diag = ${diag}, up = ${v.up}`, stepText: `${at(a, i)} != ${at(b, j)}: row[${j}] = 1 + min(${v.up}, ${left}, ${diag}) = ${x}` });
                emit(L('row[j] = 1 + min('), `${at(a, i)} != ${at(b, j)}: up ${v.up} (saved), left row[${j - 1}] = ${left} (new), up-left diag = ${diag} (saved). row[${j}] = ${x}.`);
            }
            v.diag = v.up; v.varText = `diag = ${v.diag}, up = ${v.up}`;
            emit(L('diag = up'), j < n ? `diag = ${v.diag}: the old row[${j}] is the up-left value of cell ${j + 1}.` : `Row ${i} is done: ${v.row.join(', ')}.`);
        }
    }
    Object.assign(v, { answer: v.row[n]!, i: -1, j: -1, kind: -1, up: -1, diag: -1, varText: 'diag: —, up: —', rowText: `row = row ${m}`, stepText: `row[${n}] = ${v.row[n]}`, keyText: 'key point: O(mn) time, O(n) space' });
    emit(L('return row[n]'), `${plural(v.row[n]!, 'edit')}, as before. Why it is right: every cell reads the same three values as in the two-row version; up and diag hold exactly the old values the overwrite would have lost. Cost: O(mn) time; ${n + 2} numbers kept (the row and diag), where two rows kept ${2 * (n + 1)}. Swap the words when b is longer than a, and the row has min(m, n) + 1 numbers.`, 'Done');
    return trace;
}

// ── Compare and reflect ──

/** The base solution's calls and the final version's cell updates on the same words. */
export function editCost(a: string, b: string) {
    const memo = memoTrace(a, b).at(-1)!;
    return { calls: recursionTrace(a, b).at(-1)!.calls as number, memoCalls: memo.calls as number, memoPairs: (memo.memo as number[]).filter(x => x >= 0).length, cells: (a.length + 1) * (b.length + 1) };
}

/** Every word over `letters` of length 0..maxLen, paired with every other: whether all five versions agree with the search on each pair. */
export function editAgreement(maxLen: number, letters: string) {
    const words: string[] = [''];
    for (let k = 0; k < words.length; k++) if (words[k]!.length < maxLen) for (const ch of letters) words.push(words[k]! + ch);
    let pairs = 0, agree = 0;
    for (const a of words) for (const b of words) {
        pairs++;
        const want = editsBySearch(a, b);
        const got = [recursionTrace(a, b), memoTrace(a, b), tableTrace(a, b), twoRowsTrace(a, b), oneRowTrace(a, b)].map(t => t.at(-1)!.answer);
        if (got.every(x => x === want)) agree++;
    }
    return { words: words.length, pairs, agree };
}

/** Per frame: table (all of it), and label texts. One frame per point to compare or reflect on. */
export function editReflectTrace(a: string, b: string, tested: { words: number; pairs: number; agree: number; maxLen: number; letters: string }) {
    const d = distTable(a, b), c = editCost(a, b), m = a.length, n = b.length, answer = d[m]![n]!;
    const v = { table: d.flat(), recText: `recursion: ${c.calls} calls, exponential time`, tableText: `memo, table: O(mn) time, O(mn) space`, rowText: `one row: ${c.cells} cell updates, O(mn) time, O(n) space`, askText: 'reflect: —' };
    const { trace, emit } = recorder(v);
    emit(1, `Both ends of the journey on the same words: the recursion and the one-row version both find ${plural(answer, 'edit')} from "${a}" to "${b}". The recursion made ${c.calls} calls; the one-row version fills ${c.cells} cells of the same table, keeping ${n + 2} numbers at a time.`);
    emit(1, `Not only on these words: all five versions were run on every pair of words of up to ${tested.maxLen} letters from "${tested.letters}" (${tested.pairs} pairs) when this lesson was built, and checked against a search over single edits that knows nothing of tables. They agreed on ${tested.agree === tested.pairs ? 'every one' : `${tested.agree} of them`}.`);
    const asks = ['Why could dist(i, j) be kept and read back? What would break it if the function depended on something besides i and j?',
        'The memo and the table do the same work. What did the fill order buy, and what did it cost (look at how many cells each filled)?',
        'Why could all rows but two be dropped? What about the dependencies made that safe?',
        'In the one-row version, why is one saved number enough? Which value would be lost without it, and why only that one?',
        'Which of these ideas could you use on another problem? Name one problem and the idea.'];
    asks.forEach((ask, k) => { v.askText = `reflect ${k + 1} of ${asks.length}`; emit(1, `Reflect ${k + 1} of ${asks.length}: ${ask} Answer in the chat, in your own words.`, k === asks.length - 1 ? 'Done' : 'Running'); });
    return trace;
}
