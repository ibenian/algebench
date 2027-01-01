/**
 * Watch expressions (code-panel.ts): a piece of code the reader selects, such as `1 - color[u]` or
 * `len(queue) > 0`, evaluated against the recorded run at the current frame. The code is Python; it is
 * translated into a math.js expression over the step's trace table (each name becomes that column at the
 * current frame) and then evaluated in the sandbox like any lesson expression, with WATCH_SCOPE: the few helpers that
 * give it Python's meaning where math.js's differs (truthiness and short-circuit `and` / `or`, `==` on strings and
 * lists, `is None`, negative and nested indexing, slices, `dict.get`). Pure, so it is testable.
 */

import { keyIndex } from '/objects/dict-keys.js';

/** Why a selection can't be watched, in words for the reader. */
export class WatchError extends Error {}

/** A watch that reached a call to the code's own function (`dfs(v)`): the run records no value for it, so the
 *  watch has none either (a condition gets no mark). Only when it is reached: `seen[v] or dfs(v)` has a value
 *  whenever `seen[v]` is true. */
export class PendingCall extends Error {}

type Tok = { kind: 'num' | 'str' | 'name' | 'op'; text: string };

const OPS = ['**', '//', '==', '!=', '<=', '>=', '+', '-', '*', '/', '%', '<', '>', '(', ')', '[', ']', '{', '}', ',', '=', '.', ':'];

function tokenize(src: string): Tok[] {
    const out: Tok[] = [];
    for (let i = 0; i < src.length;) {
        const ch = src[i]!;
        if (/\s/.test(ch)) { i++; continue; }
        const num = /^\d+(\.\d+)?/.exec(src.slice(i));
        if (num) { out.push({kind: 'num', text: num[0]}); i += num[0].length; continue; }
        const name = /^[A-Za-z_]\w*/.exec(src.slice(i));
        if (name) { out.push({kind: 'name', text: name[0]}); i += name[0].length; continue; }
        if (ch === '"' || ch === "'") {
            const end = src.indexOf(ch, i + 1);
            if (end < 0) throw new WatchError('A string is not closed.');
            out.push({kind: 'str', text: src.slice(i + 1, end)}); i = end + 1; continue;
        }
        const op = OPS.find(o => src.startsWith(o, i));
        if (!op) throw new WatchError(`"${ch}" can't be watched.`);
        out.push({kind: 'op', text: op}); i += op.length;
    }
    return out;
}

/** Python functions a watch may call, and what they become. */
const CALLS: Record<string, (args: string[]) => string> = {
    len: a => `pyLen(${a[0]})`,
    abs: a => `abs(${a[0]})`,
    min: a => `min(${a.join(', ')})`,
    max: a => `max(${a.join(', ')})`,
    // float('inf') and float('-inf'), the usual "no distance yet"; float(x) of a number is the number.
    float: a => a[0] === "'inf'" ? 'Infinity' : a[0] === "'-inf'" ? '-Infinity' : `number(${a[0]})`,
};

/** A recorded value as plain data: a math.js matrix as its array. */
const plain = (v: unknown): unknown => v && typeof v === 'object' && 'toArray' in v ? (v as {toArray(): unknown}).toArray() : v;
const isDict = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Python's truth: False, None, 0, '' and empty lists or dicts are false. */
function pyTruth(value: unknown): boolean {
    const v = plain(value);
    if (v === null || v === undefined) return false;
    if (typeof v === 'boolean') return v;
    if (typeof v === 'number') return v !== 0 && !Number.isNaN(v);
    if (typeof v === 'string' || Array.isArray(v)) return v.length > 0;
    if (isDict(v)) return Object.keys(v).length > 0;
    return true;
}

/** Python's `==`: numbers, strings, None and lists alike, item by item. */
function pyEq(a: unknown, b: unknown): boolean {
    const x = plain(a), y = plain(b);
    if (Array.isArray(x) && Array.isArray(y)) return x.length === y.length && x.every((v, i) => pyEq(v, y[i]));
    if (isDict(x) && isDict(y)) {
        const kx = Object.keys(x), ky = Object.keys(y);
        return kx.length === ky.length && kx.every(k => k in y && pyEq(x[k], y[k]));
    }
    return (x ?? null) === (y ?? null);
}

/** Python's `seq[i]`: a list's or a string's item (negative from the end), a dict's value by key. Out of range, an
 *  IndexError: the condition has no value, so it gets no mark. */
function pyAt(seq: unknown, key: unknown): unknown {
    const s = plain(seq), k = plain(key);
    if (Array.isArray(s) || typeof s === 'string') {
        const i = Number(k);
        if (!Number.isInteger(i) || i >= s.length || i < -s.length) throw new Error('index out of range');
        return s[i < 0 ? s.length + i : i];
    }
    if (isDict(s) && String(k) in s) return s[String(k)];
    throw new Error('not subscriptable');
}

/** Python's `seq[start:stop:step]` of a list or a string: a bound left out is null, one past the end stops there. */
function pySlice(seq: unknown, start: unknown, stop: unknown, step: unknown): unknown {
    const s = plain(seq), by = step === null ? 1 : Number(step);
    if (!Array.isArray(s) && typeof s !== 'string') throw new Error('not sliceable');
    if (![start, stop].every(v => v === null || Number.isInteger(v)) || !Number.isInteger(by) || !by) throw new Error('slice bounds must be whole numbers');
    // Going back, the bounds run from the last item to one before the first.
    const n = s.length, low = by > 0 ? 0 : -1, high = by > 0 ? n : n - 1;
    const bound = (v: unknown, none: number) => v === null ? none : Math.max(low, Math.min(high, (v as number) < 0 ? (v as number) + n : (v as number)));
    const from = bound(start, by > 0 ? low : high), to = bound(stop, by > 0 ? high : low), out: unknown[] = [];
    for (let i = from; by > 0 ? i < to : i > to; i += by) out.push(s[i]);
    return typeof s === 'string' ? out.join('') : out;
}

/** Python's `x in c`: a dict's key, a list's item, a substring. A dict the run records as its list of keys is that
 *  list (keyIndex matches a key as the lesson's dicts do, tuples too). */
function pyIn(container: unknown, x: unknown): boolean {
    const c = plain(container), v = plain(x);
    if (isDict(c)) return String(v) in c;
    if (typeof c === 'string') return c.includes(String(v));
    if (Array.isArray(c)) return keyIndex(c, v) >= 0 || c.some(item => pyEq(item, v));
    throw new Error('not a container');
}

/** Python's `len`: a list's, a string's or a dict's size. */
function pyLen(seq: unknown): number {
    const s = plain(seq);
    if (Array.isArray(s) || typeof s === 'string') return s.length;
    if (isDict(s)) return Object.keys(s).length;
    throw new Error('has no len()');
}

/** Python's `d.get(k, default)`: a dict's value by key (a list recorded for the dict, by index), else the default. */
function pyGet(d: unknown, key: unknown, fallback: unknown = null): unknown {
    try { return pyAt(d, key); } catch { return fallback; }
}

/** Python's `obj.attr`: a field of a value the run records as an object (a trie node as {children: [...]}). */
function pyAttr(obj: unknown, name: unknown): unknown {
    const o = plain(obj);
    if (isDict(o) && String(name) in o) return o[String(name)];
    throw new Error(`no attribute ${String(name)}`);
}

/** The helpers watch expressions call: given to the evaluator with them (code-panel.ts), never to a lesson's own. */
export const WATCH_SCOPE = {
    pyTruth, pyEq, pyAt, pySlice, pyLen, pyGet, pyIn, pyAttr,
    pyCall: (call: unknown): never => { throw new PendingCall(`${String(call)} has not returned yet`); },
    pyIsNone: (v: unknown) => plain(v) === null || plain(v) === undefined,
} as const;

/**
 * The math.js expression for a Python expression, each name read from `table` at the current frame. `names` are
 * the columns the table has; `fixed` gives the expression for names that never change and live elsewhere (the
 * scene's inputs). Any other name is refused, naming the `shown` ones (the code's own variables), so a typo says what exists.
 */
export function watchExpr(python: string, table: string, names: readonly string[], shown: readonly string[] = names,
    fixed: Readonly<Record<string, string>> = {}): string {
    if (/(^|[^=!<>])=(?!=)/.test(python)) throw new WatchError('That is an assignment: select the expression on its right.');
    const toks = tokenize(python);
    if (!toks.length) throw new WatchError('Select an expression to watch.');
    let k = 0;
    const peek = () => toks[k], next = () => toks[k++];
    const isOp = (t: string) => peek()?.kind === 'op' && peek()!.text === t;
    const isWord = (t: string) => peek()?.kind === 'name' && peek()!.text === t;
    const expect = (t: string) => { if (!isOp(t)) throw new WatchError(`Expected "${t}".`); k++; };

    function atom(): string {
        const t = next();
        if (!t) throw new WatchError('The expression ends too soon.');
        if (t.kind === 'num') return t.text;
        if (t.kind === 'str') return `'${t.text.replace(/'/g, "\\'")}'`;
        if (t.kind === 'op' && t.text === '(') {
            const e = or();
            if (isOp(')')) { k++;return `(${e})`; }
            // A tuple, `(r, c)`: a list to the evaluator, which is how a run records one.
            const items = [e];
            while (!isOp(')')) { expect(',');if (!isOp(')')) items.push(or()); }
            k++;return `[${items.join(', ')}]`;
        }
        if (t.kind === 'op' && t.text === '[') {
            const items: string[] = [];
            while (!isOp(']')) { items.push(or());if (!isOp(']')) expect(','); }
            k++;return `[${items.join(', ')}]`;
        }
        if (t.kind === 'name') {
            if (t.text === 'True') return 'true';
            if (t.text === 'False') return 'false';
            if (t.text === 'None') return 'null';
            if (CALLS[t.text] && isOp('(')) {
                k++;
                const args: string[] = [];
                while (!isOp(')')) { args.push(or());if (!isOp(')')) expect(','); }
                k++;return CALLS[t.text]!(args);
            }
            // A call to a function of the code's own: the run records no value for it (see PendingCall).
            if (!names.includes(t.text) && !Object.hasOwn(fixed, t.text) && isOp('(')) {
                const from = k - 1;
                let depth = 0;
                do { if (isOp('(')) depth++;else if (isOp(')')) depth--;if (!peek()) throw new WatchError('The expression ends too soon.');k++; } while (depth > 0);
                const call = toks.slice(from, k).map(x => x.kind === 'str' ? `"${x.text}"` : x.text).join('').replace(/,/g, ', ');
                return `pyCall('${call.replace(/'/g, "\\'")}')`;
            }
            if (!names.includes(t.text) && Object.hasOwn(fixed, t.text)) return fixed[t.text]!;
            if (!names.includes(t.text)) throw new WatchError(`"${t.text}" isn't recorded at this step. It has: ${shown.join(', ')}.`);
            return `dataTable('${table}', frame, '${t.text}')`;
        }
        throw new WatchError(`"${t.text}" is out of place.`);
    }
    function postfix(): string {
        let e = atom();
        for (;;) {
            if (isOp('[')) {
                k++;
                // `[i]`, or a slice: up to three parts between colons, any of them left out.
                const parts = [isOp(':') ? 'null' : or()];
                while (isOp(':') && parts.length < 3) { k++;parts.push(isOp(':') || isOp(']') ? 'null' : or()); }
                expect(']');
                e = parts.length === 1 ? `pyAt(${e}, ${parts[0]})` : `pySlice(${e}, ${parts[0]}, ${parts[1]}, ${parts[2] ?? 'null'})`;
                continue;
            }
            if (isOp('.')) {
                // A dict's get(key, default); any other method or attribute isn't something a run records.
                const name = toks[k + 1];
                if (name?.kind === 'name' && name.text === 'get' && toks[k + 2]?.kind === 'op' && toks[k + 2]!.text === '(') {
                    k += 3;
                    const args: string[] = [];
                    while (!isOp(')')) { args.push(or());if (!isOp(')')) expect(','); }
                    k++;e = `pyGet(${e}, ${args.join(', ')})`;continue;
                }
                // An attribute the run records as a field of the value; a method call it can't evaluate.
                if (name?.kind === 'name' && !(toks[k + 2]?.kind === 'op' && toks[k + 2]!.text === '(')) { k += 2;e = `pyAttr(${e}, '${name.text}')`;continue; }
                throw new WatchError('Methods (".") can\'t be watched yet: select a variable or an expression of them.');
            }
            return e;
        }
    }
    function power(): string { const b = postfix();if (isOp('**')) { k++;return `(${b}) ^ (${unary()})`; }return b; }
    function unary(): string { if (isOp('-')) { k++;return `-(${unary()})`; }if (isOp('+')) { k++;return unary(); }return power(); }
    function term(): string {
        let e = unary();
        for (;;) {
            if (isOp('//')) { k++;e = `floor((${e}) / (${unary()}))`; }
            else if (isOp('*') || isOp('/') || isOp('%')) { const op = next()!.text;e = `${e} ${op === '%' ? 'mod' : op} ${unary()}`; }
            else return e;
        }
    }
    function sum(): string { let e = term();while (isOp('+') || isOp('-')) { const op = next()!.text;e = `${e} ${op} ${term()}`; }return e; }
    // `x in d` (and `not in`): x is one of a list's items, or one of a dict's keys when the run records the dict as
    // its list of keys.
    const isNotIn = () => isWord('not') && toks[k + 1]?.kind === 'name' && toks[k + 1]!.text === 'in';
    // A comparison, chained as Python chains them (`0 <= r < rows` is `0 <= r and r < rows`): each link one test,
    // equality by Python's `==` (strings and lists too), identity only ever against None.
    const isIsNot = () => isWord('is') && toks[k + 1]?.kind === 'name' && toks[k + 1]!.text === 'not';
    function compare(): string {
        const first = sum();
        const links: string[] = [];
        let left = first;
        for (;;) {
            let link: string;
            if (['==', '!=', '<', '>', '<=', '>='].some(isOp)) {
                const op = next()!.text, right = sum();
                link = op === '==' ? `pyEq(${left}, ${right})` : op === '!=' ? `not pyEq(${left}, ${right})` : `${left} ${op} ${right}`;
                left = right;
            } else if (isIsNot()) { k += 2;const right = sum();link = right === 'null' ? `not pyIsNone(${left})` : `not pyEq(${left}, ${right})`;left = right; }
            else if (isWord('is')) { k++;const right = sum();link = right === 'null' ? `pyIsNone(${left})` : `pyEq(${left}, ${right})`;left = right; }
            else if (isWord('in')) { k++;const right = sum();link = `pyIn(${right}, ${left})`;left = right; }
            else if (isNotIn()) { k += 2;const right = sum();link = `not pyIn(${right}, ${left})`;left = right; }
            else break;
            links.push(link);
        }
        if (!links.length) return first;
        return links.length === 1 ? links[0]! : links.map(l => `(${l})`).join(' and ');
    }
    function not(): string { if (isWord('not')) { k++;return `not pyTruth(${not()})`; }return compare(); }
    // Python's `and` and `or` stop at the first operand that decides (`stack and stack[-1] < t` never reads an empty
    // stack's top), and give that operand back, as Python does.
    function and(): string { let e = not();while (isWord('and')) { k++;const r = not();e = `(pyTruth(${e}) ? (${r}) : (${e}))`; }return e; }
    function or(): string { let e = and();while (isWord('or')) { k++;const r = and();e = `(pyTruth(${e}) ? (${e}) : (${r}))`; }return e; }

    const out = or();
    if (k < toks.length) throw new WatchError(isOp('=') ? 'That is an assignment: select the expression on its right.' : `"${peek()!.text}" is out of place.`);
    return out;
}

/** Whether a value is a linked list's node as a run records one: an object with the node after it in `next`. */
export const isListNode = (v: unknown): v is {next: unknown} => isDict(v) && !('toArray' in v) && 'next' in v;

/** A linked list from this node on, `3 → 4 → 5`: each node by its `val` (else its `key`), up to the last. */
function chainText(node: {next: unknown}): string {
    const out: string[] = [];
    for (let at: unknown = node; isListNode(at); at = at.next) {
        const n = at as {next: unknown; val?: unknown; key?: unknown}, v = 'val' in n ? n.val : n.key;
        out.push(v === undefined ? '•' : formatWatch(v));
    }
    return out.join(' → ');
}

/** A watched value as Python prints it: lists in brackets, True and False. A linked list's node prints as its chain. */
export function formatWatch(value: unknown): string {
    if (typeof value === 'boolean') return value ? 'True' : 'False';
    if (typeof value === 'number') return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(4)));
    if (Array.isArray(value)) return `[${value.map(formatWatch).join(', ')}]`;
    if (value && typeof value === 'object' && 'toArray' in value) return formatWatch((value as {toArray(): unknown}).toArray());
    if (typeof value === 'string') return `'${value}'`;
    if (value === null || value === undefined) return 'None';
    if (isListNode(value)) return chainText(value);
    // A dict, or an object the run records for one (a node as {val: 1}): as Python prints a dict.
    if (typeof value === 'object') return `{${Object.entries(value as Record<string, unknown>).map(([k, v]) => `'${k}': ${formatWatch(v)}`).join(', ')}}`;
    return String(value);
}

/**
 * A codeRef's returnsExpr value as a map from a call's key (its source without spaces, `h(start)`) to what it
 * returned; anything that is not such a map (no entry this frame, a bad expression) is none.
 */
export function callReturns(value: unknown): Map<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value) || 'toArray' in value) return new Map();
    return new Map(Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined && v !== null));
}

/** `h(start) → 6`: a call and the value it returned. */
export const returnText = (key: string, value: unknown): string => `${key} → ${formatWatch(value)}`;

/** The condition an `if`, `elif` or `while` line tests (its trailing comment dropped), or null for any other line. */
export function conditionOf(line: string): string | null {
    const m = /^\s*(?:if|elif|while)\s+(.+?)\s*:\s*(?:#.*)?$/.exec(line);
    return m ? m[1]! : null;
}

/** A condition's value as Python would test it: None, empty lists and zero are false. Null when there is no value
 *  (undefined) or it isn't one of those. */
export function truthOf(value: unknown): boolean | null {
    if (value === null) return false;
    if (value && typeof value === 'object' && 'toArray' in value) return truthOf((value as {toArray(): unknown}).toArray());
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') return Number.isNaN(value) ? null : value !== 0;
    if (typeof value === 'string' || Array.isArray(value)) return value.length > 0;
    // An object the run records for a dict or a node: a node is true, a dict when it has entries.
    if (isDict(value)) return Object.keys(value).length > 0;
    return null;
}
