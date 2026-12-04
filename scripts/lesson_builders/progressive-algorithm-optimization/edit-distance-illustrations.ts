// The Illustrations (structure diagrams, docs/structure-diagrams.md) of the Edit Distance scene: one per code file,
// each a still of the idea that version rests on, drawn on the scene's words.
import { distTable, recursionTrace, memoTrace } from './edit-distance.js';

type Json = Record<string, unknown>;
type Cell = string | number | { value: string | number; tone?: string };

/** The table as a matrix: one row per prefix of a (i), one column per prefix of b (j). `cell` draws each cell. */
function grid(a: string, b: string, cell: (i: number, j: number) => Cell, o: { id?: string; label?: string; note?: string } = {}): Json {
    return { kind: 'matrix', id: o.id ?? 'dist', ...(o.label ? { label: o.label, labelAt: 'left' } : {}), ...(o.note ? { note: o.note } : {}),
        rows: Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (__, j) => cell(i, j))),
        rowLabels: prefixes(a), colLabels: prefixes(b) };
}
/** A word's prefixes, in quotes: "" (none of it), then one letter more each, to the whole word. */
function prefixes(word: string): string[] { return Array.from({ length: word.length + 1 }, (_, k) => `"${word.slice(0, k)}"`); }
const toned = (value: string | number, tone?: string): Cell => (tone ? { value, tone } : value);

export function editIllustrations(a: string, b: string) {
    const m = a.length, n = b.length, d = distTable(a, b), answer = d[m]![n]!, w = n + 1;
    const rec = recursionTrace(a, b).at(-1)!, memo = memoTrace(a, b).at(-1)!;
    const asked = rec.asked as number[], kept = memo.memo as number[];

    // The prep: the last cell, its last letters and the three smaller problems.
    const del = d[m - 1]![n]!, ins = d[m]![n - 1]!, rep = d[m - 1]![n - 1]!, same = a[m - 1] === b[n - 1];
    const prep: Json = {
        title: `last_edit: "${a}" into "${b}" ends with '${a[m - 1]}' against '${b[n - 1]}'`,
        layout: 'row', gap: 'lg', align: 'center', given: ['dist'],
        items: [
            grid(a, b, (i, j) => i === m && j === n ? toned(answer, 'accent') : i === m - 1 && j === n ? toned(del, 'info') : i === m && j === n - 1 ? toned(ins, 'info') : i === m - 1 && j === n - 1 ? toned(rep, 'info') : ''),
            { kind: 'group', id: 'calc', layout: 'column', gap: 'sm', items: [
                { kind: 'value', id: 'same', label: 'same', value: same ? 'True' : 'False', tone: 'warn' },
                { kind: 'value', id: 'out', label: 'last_edit', tex: same ? String(rep) : String.raw`1 + \min(${del}, ${ins}, ${rep}) = ${answer}`, tone: 'good' },
            ] },
        ],
        pointers: [{ id: 'delete', to: `dist.${m - 1}.${n}`, label: 'delete', side: 'right', tone: 'info' },
            { id: 'insert', to: `dist.${m}.${n - 1}`, label: 'insert', side: 'bottom', tone: 'info' },
            { id: 'replace', to: `dist.${m - 1}.${n - 1}`, label: 'replace', side: 'left', tone: 'info' }],
        caption: 'The last letters cost nothing when they match; otherwise one edit (delete, insert or replace) plus the cheapest of the three smaller problems.',
    };

    // The base: the first two levels of calls from (m, n), a repeat drawn as rejected; and the count of calls per pair.
    const seen = new Set<string>();
    let id = 0;
    const kids = (i: number, j: number): [number, number][] => (i === 0 || j === 0 ? [] : a[i - 1] === b[j - 1] ? [[i - 1, j - 1]] : [[i - 1, j], [i, j - 1], [i - 1, j - 1]]);
    // Breadth-first, so a pair met a second time on these two levels is the repeat.
    const levels: { i: number; j: number; node: Json }[][] = [[{ i: m, j: n, node: { id: `n${id++}`, value: `dist(${m}, ${n})`, tone: 'accent', children: [] } }]];
    seen.add(`${m},${n}`);
    for (let depth = 0; depth < 2; depth++) levels.push(levels[depth]!.flatMap(p => kids(p.i, p.j).map(([i, j]) => {
        const key = `${i},${j}`, again = seen.has(key); seen.add(key);
        const node: Json = { id: `n${id++}`, value: `dist(${i}, ${j})`, ...(again ? { tone: 'bad' } : {}), children: [] };
        (p.node.children as Json[]).push(node);
        return { i, j, node };
    })));
    const most = Math.max(...asked.filter((_, k) => Math.floor(k / w) > 0 && k % w > 0));
    const base: Json = {
        title: `edit_distance_recursive: three calls per mismatch, and the same pairs asked again (${rec.calls} calls)`,
        layout: 'column', gap: 'md', given: [],
        items: [
            { kind: 'tree', id: 'calls', root: levels[0]![0]!.node },
            grid(a, b, (i, j) => toned(asked[i * w + j]!, asked[i * w + j]! > 1 ? 'bad' : undefined), { id: 'asked', label: 'calls', note: `how many times each dist(i, j) was called: ${rec.calls} in all, up to ${most} for one pair` }),
        ],
        caption: 'Nothing is kept, so every repeat (red) is worked out again from scratch, with all its own calls.',
    };

    const memoDiagram: Json = {
        title: `edit_distance_memo: each pair worked out once (${kept.filter(x => x >= 0).length} pairs, ${memo.calls} calls)`,
        layout: 'row', gap: 'lg', align: 'start', given: [],
        items: [
            grid(a, b, (i, j) => kept[i * w + j]! >= 0 ? toned(kept[i * w + j]!, i === m && j === n ? 'accent' : 'good') : toned('·', 'muted'), { id: 'memo', label: 'memo', note: '· : never needed' }),
            grid(a, b, (i, j) => toned((memo.asked as number[])[i * w + j]!, (memo.asked as number[])[i * w + j]! > 1 ? 'info' : undefined), { id: 'asked', label: 'calls', note: 'a call after the first is a lookup' }),
        ],
        caption: `dist(i, j) depends on i and j alone, so it is kept the first time and read back after that: ${memo.calls} calls instead of ${rec.calls}.`,
    };

    // The table: a mismatch in the middle, lit with its three neighbours.
    const [ti, tj] = (() => { for (let i = Math.min(3, m); i >= 1; i--) for (let j = n; j >= 1; j--) if (a[i - 1] !== b[j - 1]) return [i, j]; return [m, n]; })();
    const table: Json = {
        title: 'edit_distance_table: every cell from its up, left and up-left neighbours, row by row',
        layout: 'column', gap: 'md', given: [],
        items: [grid(a, b, (i, j) => toned(d[i]![j]!, i === ti && j === tj ? 'accent' : (i === ti - 1 && (j === tj || j === tj - 1)) || (i === ti && j === tj - 1) ? 'info' : i < ti || (i === ti && j < tj) ? 'good' : undefined))],
        links: [{ id: 'up', from: `dist.${ti - 1}.${tj}`, to: `dist.${ti}.${tj}`, tone: 'info' }, { id: 'left', from: `dist.${ti}.${tj - 1}`, to: `dist.${ti}.${tj}`, tone: 'info' },
            { id: 'diag', from: `dist.${ti - 1}.${tj - 1}`, to: `dist.${ti}.${tj}`, tone: 'info' }],
        caption: `Cell (${ti}, ${tj}): '${a[ti - 1]}' != '${b[tj - 1]}', so 1 + min(${d[ti - 1]![tj]}, ${d[ti]![tj - 1]}, ${d[ti - 1]![tj - 1]}) = ${d[ti]![tj]}. Green cells are filled before it, so all three are ready.`,
    };

    const twoRows: Json = {
        title: `edit_distance_two_rows: filling row ${m} needs only row ${m - 1}`,
        layout: 'column', gap: 'md', given: [],
        items: [grid(a, b, (i, j) => i < m - 1 ? toned(d[i]![j]!, 'muted') : toned(d[i]![j]!, i === m ? 'accent' : 'info'))],
        ranges: [{ id: 'prev', from: `dist.${m - 1}.0`, to: `dist.${m - 1}.${n}`, label: 'prev', side: 'right', style: 'box', tone: 'info' },
            { id: 'cur', from: `dist.${m}.0`, to: `dist.${m}.${n}`, label: 'cur', side: 'right', style: 'box', tone: 'accent' }],
        caption: `Rows 0 to ${m - 2} (dashed) are never read again. Two rows of ${n + 1} numbers are kept, not ${m + 1}.`,
    };

    // One row in the middle of being overwritten: row m up to column jj − 1, row m − 1 from jj on.
    const jj = Math.max(1, n - 1);
    const oneRow: Json = {
        title: `edit_distance_one_row: row ${m} written over row ${m - 1}, at j = ${jj}`,
        layout: 'column', gap: 'md', given: [],
        items: [
            { kind: 'array', id: 'row', label: 'row', labelAt: 'left', items: Array.from({ length: n + 1 }, (_, j) => ({ id: `c${j}`, value: j < jj ? d[m]![j]! : d[m - 1]![j]!, tone: j < jj ? 'good' : j === jj ? 'accent' : 'muted' })),
                note: `green: row ${m}; from j = ${jj} on: still row ${m - 1}` },
            { kind: 'group', id: 'saved', layout: 'row', gap: 'lg', items: [
                { kind: 'value', id: 'diag', label: 'diag', value: d[m - 1]![jj - 1]!, tone: 'info' },
                { kind: 'value', id: 'up', label: 'up', value: d[m - 1]![jj]!, tone: 'info' },
            ] },
        ],
        pointers: [{ id: 'j', to: `row.c${jj}`, label: 'j', side: 'top', tone: 'accent' }],
        caption: `Up is row[${jj}] (old) and left row[${jj - 1}] (new). The old row[${jj - 1}], the up-left value, was overwritten one step ago: diag kept it.`,
    };

    const final: Json = {
        title: `"${a}" into "${b}": ${answer} edits`,
        layout: 'row', gap: 'lg', align: 'center', given: [],
        items: [grid(a, b, (i, j) => toned(d[i]![j]!, i === m && j === n ? 'good' : undefined)), { kind: 'value', id: 'answer', label: 'edits', value: answer, tone: 'good' }],
        caption: 'Every version finds this table\'s last cell: by recursion, by a memo, by filling the table, by two rows, and by one row and a saved number.',
    };
    return { prep, base, memo: memoDiagram, table, twoRows, oneRow, final };
}
