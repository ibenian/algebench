/** What the presenter's refs name inside an object (`nums[1:4]`, `T[0, :]`), and how a target's contents are told. Pure. */
export const MAX_CELLS = 60;
/** A tensor up to this many cells is listed with what they read. */
const MAX_TENSOR_READ = 64;

export const short = (v: unknown) => { const t = typeof v === 'string' ? v : JSON.stringify(v); return (t ?? '').slice(0, 60); };

/** The longest description of a target the presenter expert takes (its request model refuses a longer one). */
const MAX_ABOUT = 300;
export const about = (t: string) => t.length > MAX_ABOUT ? `${t.slice(0, MAX_ABOUT - 1)}…` : t;

/** A small tensor's rows that read something, each a target with its cells by their own index, so the cell that shows a value can be named. */
export function tensorRows(id: string, shown: {cells: string[]; rowLabels: string[]; colLabels: string[]} | undefined, rows: number, cols: number): {ref: string; about: string}[] {
    if (!shown || rows * cols > MAX_TENSOR_READ) return [];
    const label = (t: string | undefined) => t?.trim() ? ` (${short(t.trim())})` : '';
    return Array.from({length: rows}, (_, r) => {
        const cells = Array.from({length: cols}, (_c, c) => ({c, text: shown.cells[r * cols + c]?.trim()})).filter(x => x.text)
            .map(x => `[${r}, ${x.c}]${label(shown.colLabels[x.c])} reads ${short(x.text)}`);
        return cells.length ? {ref: `${id}[${r}, :]`, about: about(`row ${r}${label(shown.rowLabels[r])}: ${cells.join('; ')}`)} : null;
    }).filter((x): x is {ref: string; about: string} => !!x);
}

/** The cells an index names, for an array, dict or graph: one (`3`), a slice (`1:4`, end excluded) or a list
 *  (`1,3,4`). Null when it is none of these. */
export function cellIndices(index: string): number[] | null {
    const t = index.replace(/\s+/g, '');
    if (/^\d+$/.test(t)) return [Number(t)];
    const slice = /^(\d+):(\d+)$/.exec(t);
    if (slice) { const from = Number(slice[1]), to = Number(slice[2]);return to > from ? Array.from({length: Math.min(to - from, MAX_CELLS)}, (_, k) => from + k) : null; }
    return /^\d+(,\d+)+$/.test(t) ? t.split(',').map(Number) : null;
}

/** The rows and columns (first and last, inclusive) a tensor index names, numpy style: `r, c`, `r, :`, `:, c`,
 *  `r0:r1, c0:c1` (ends excluded, either end may be left out). One index is a row, or a column of a single row. */
export function tensorBlock(index: string, rows: number, cols: number): [number, number, number, number] | null {
    const parts = index.replace(/\s+/g, '').split(',');
    if (parts.length > 2) return null;
    if (parts.length === 1) { if (rows > 1) parts.push(':'); else parts.unshift(':'); }
    const span = (p: string, n: number): [number, number] | null => {
        const m = /^(\d*)(:?)(\d*)$/.exec(p);
        if (!m) return null;
        const from = m[1] ? Number(m[1]) : 0;
        const to = m[2] ? (m[3] ? Number(m[3]) : n) - 1 : m[1] ? from : n - 1;
        return from <= to && to < n ? [from, to] : null;
    };
    const r = span(parts[0]!, rows), c = span(parts[1]!, cols);
    return r && c ? [r[0], r[1], c[0], c[1]] : null;
}
