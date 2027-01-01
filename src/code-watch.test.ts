import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as mathjs from 'mathjs';
import { create, all } from 'mathjs';
import { arrayAt, arrayCount } from '/array-operations.js';
import { keyIndex } from '/objects/dict-keys.js';
import { watchExpr, formatWatch, WatchError, PendingCall, WATCH_SCOPE, conditionOf, truthOf, callReturns, returnText } from '/code-watch.js';

const g = globalThis as unknown as { math: typeof mathjs; window: typeof globalThis };
g.math = mathjs; g.window ??= globalThis;
const { _normalizeSingleQuotes } = await import('/expr.js') as { _normalizeSingleQuotes: (s: string) => string };
const raw = create(all!);
raw.import({ arrayAt, arrayCount, keyIndex }, { override: true });

const names = ['u', 'v', 'color', 'queue'];
const col = (n: string) => `dataTable('trace', frame, '${n}')`;

/** A Python expression's value on one recorded frame, as the Code panel evaluates it. */
function py(expr: string, row: Record<string, unknown>, fixed: Record<string, string> = {}, input: Record<string, unknown> = {}): unknown {
    const data: Record<string, Record<string, unknown>[]> = { trace: [row], input: [input] };
    const scope = { ...WATCH_SCOPE, frame: 0, dataTable: (t: string, r: number, c: string) => data[t]![r]![c] };
    return raw.evaluate(_normalizeSingleQuotes(watchExpr(expr, 'trace', Object.keys(row), Object.keys(row), fixed)), scope);
}

test('names read their column at the current frame', () => {
    assert.ok(watchExpr('1 - color[u]', 'trace', names).includes(col('color')));
    assert.equal(py('1 - color[u]', { u: 1, color: [0, 1] }), 0);
    assert.equal(py('len(queue) > 0', { queue: [3] }), true);
});

test('a name the run does not record reads from fixed, when given there', () => {
    const target = `dataTable('input', 0, 'target')`;
    assert.equal(py('u == target', { u: 4 }, { target }, { target: 4 }), true);
    assert.equal(watchExpr('u', 'trace', names, names, { u: 'x' }), col('u'), 'a recorded column wins over fixed');
    assert.throws(() => watchExpr('u == target', 'trace', names), WatchError);
});

test('Python operators become math.js ones', () => {
    assert.equal(py('u // 2', { u: 7 }), 3);
    assert.equal(py('u % 2', { u: 7 }), 1);
    assert.equal(py('u ** 2', { u: 3 }), 9);
    assert.equal(py('True', { u: 0 }), true);
    assert.equal(py('u in queue', { u: 2, queue: [1, 2] }), true);
    assert.equal(py('(r, c) not in parent', { r: 0, c: 1, parent: [[0, 0], [0, 1]] }), false, 'a tuple key');
    assert.equal(py('(r, c) not in parent', { r: 1, c: 0, parent: [[0, 0], [0, 1]] }), true);
    assert.equal(py('u + 1 not in queue', { u: 2, queue: [1, 2] }), true);
    assert.equal(py('not u in queue', { u: 2, queue: [1, 2] }), false);
});

test('and / or stop at the operand that decides, as in Python', () => {
    // An empty stack is never indexed: `stack and temps[stack[-1]] < t`.
    assert.equal(truthOf(py('queue and color[queue[-1]] < u', { queue: [], color: [5], u: 3 })), false);
    assert.equal(py('queue and color[queue[-1]] < u', { queue: [0], color: [1], u: 3 }), true);
    assert.equal(py('u or v', { u: 0, v: 7 }), 7, 'or gives back the operand that decided');
    assert.equal(py('not queue', { queue: [] }), true, 'an empty list is false');
});

test('comparisons chain, and == works on strings and lists', () => {
    assert.equal(py('0 <= u < v', { u: 2, v: 3 }), true);
    assert.equal(py('0 <= u < v', { u: 3, v: 3 }), false);
    assert.equal(py('u != v', { u: ')', v: '(' }), true);
    assert.equal(py('u == v', { u: [1, 2], v: [1, 2] }), true);
    assert.equal(py('u is None', { u: null }), true);
    assert.equal(py('u is not None', { u: 0 }), true);
});

test('indexing is Python indexing: negative, nested, strings, dicts', () => {
    assert.equal(py('u[-1]', { u: [1, 2, 3] }), 3);
    assert.equal(py('u[1][0]', { u: [[1, 2], [3, 4]] }), 3);
    assert.equal(py('u[1]', { u: 'abc' }), 'b');
    assert.equal(py('u["b"]', { u: { a: 1, b: 2 } }), 2);
    assert.equal(py('v in u', { u: { a: 1 }, v: 'a' }), true);
    assert.equal(py('u.get(v, float("inf"))', { u: { a: 1 }, v: 'z' }), Infinity);
    assert.deepEqual(py('u.children', { u: { children: ['a'] } }), ['a']);
    assert.throws(() => py('u[3]', { u: [1] }), /out of range/, 'an IndexError gives no value');
});

test('slices are Python slices, of strings and lists', () => {
    const row = { s: 'catsand', a: [1, 2, 3, 4], i: 3, j: 7, words: ['cat', 'sand'] };
    assert.equal(py('s[i:j]', row), 'sand');
    assert.equal(py('s[i:j] in words', row), true);
    assert.equal(py('s[i:j - 1] in words', row), false);
    assert.equal(py('s[:3]', row), 'cat');
    assert.equal(py('s[-4:]', row), 'sand');
    assert.equal(py('s[5:2]', row), '', 'an empty slice');
    assert.equal(py('s[2:99]', row), 'tsand', 'past the end stops there');
    assert.deepEqual(py('a[1:3]', row), [2, 3]);
    assert.deepEqual(py('a[::-1]', row), [4, 3, 2, 1]);
    assert.deepEqual(py('a[::2]', row), [1, 3]);
    assert.equal(py('a[1:][0]', row), 2);
    assert.throws(() => watchExpr('a[1:2:3:4]', 'trace', ['a']), WatchError);
});

test("a call to the code's own function has no value, only when reached", () => {
    assert.equal(py('u == 0 and dfs(v)', { u: 1, v: 2 }), false);
    assert.throws(() => py('dls(u, {u})', { u: 0 }), (e: unknown) => e instanceof PendingCall || /has not returned yet/.test(String(e)), 'a set among its arguments');
    assert.throws(() => py('u == 0 and dfs(v)', { u: 0, v: 2 }), (e: unknown) => e instanceof PendingCall || /has not returned yet/.test(String(e)));
});

test('what cannot be watched says why', () => {
    assert.throws(() => watchExpr('adj[u]', 'trace', names), (e: unknown) => e instanceof WatchError && /"adj" isn't recorded.*It has: u, v, color, queue/.test((e as Error).message));
    assert.throws(() => watchExpr('color[v] = 1', 'trace', names), /assignment/);
    assert.throws(() => watchExpr('', 'trace', names), /Select an expression/);
    assert.throws(() => watchExpr('u +', 'trace', names), /ends too soon/);
    assert.throws(() => watchExpr('u; v', 'trace', names), /can't be watched/);
    assert.throws(() => watchExpr('queue.pop()', 'trace', names), /Methods/);
});

test('values print as Python would', () => {
    assert.equal(formatWatch([0, 1, -1]), '[0, 1, -1]');
    assert.equal(formatWatch(true), 'True');
    assert.equal(formatWatch(1 / 3), '0.3333');
    assert.equal(formatWatch(null), 'None');
    assert.equal(formatWatch({ val: 1 }), "{'val': 1}");
});

test('a linked list node prints as the list from it on', () => {
    const list = { val: 3, next: { val: 4, next: { val: 5, next: null } } };
    assert.equal(formatWatch(list), '3 → 4 → 5');
    assert.equal(formatWatch([list, { val: 9, next: null }]), '[3 → 4 → 5, 9]', 'a list of heads');
    assert.equal(formatWatch({ key: 'a', next: null }), "'a'");
    assert.equal(formatWatch(py('u.next', { u: list })), '4 → 5');
    assert.equal(formatWatch(py('u.next.val', { u: list })), '4');
});

test('an if, elif or while line gives its condition; other lines give none', () => {
    assert.equal(conditionOf('        if d + w < dist[v]:'), 'd + w < dist[v]');
    assert.equal(conditionOf('    while heap:'), 'heap');
    assert.equal(conditionOf('        elif color[v] == color[u]:  # a clash'), 'color[v] == color[u]');
    assert.equal(conditionOf('            continue  # stale'), null);
    assert.equal(conditionOf('    for v in adj[u]:'), null);
    assert.equal(conditionOf('    iffy = 1'), null);
});

test('a condition is true or false as Python tests it', () => {
    assert.equal(truthOf(true), true);
    assert.equal(truthOf(0), false);
    assert.equal(truthOf(3), true);
    assert.equal(truthOf([]), false, 'an empty list, as in while queue');
    assert.equal(truthOf([1]), true);
    assert.equal(truthOf(null), false, 'None, as in while curr');
    assert.equal(truthOf({ val: 1 }), true, 'a node, as in while curr');
    assert.equal(truthOf({toArray: () => []}), false, 'a math.js matrix');
    assert.equal(truthOf(undefined), null);
});

test('returns map each call to its value; anything else, or no value, is none', () => {
    assert.deepEqual([...callReturns({'h(start)': 6, 'f(x)': [1, 2], 'g()': null})], [['h(start)', 6], ['f(x)', [1, 2]]]);
    for (const none of [undefined, null, 3, 'x', [1, 2], {toArray: () => []}]) assert.equal(callReturns(none).size, 0);
    assert.equal(returnText('h(start)', 6), 'h(start) → 6');
    assert.equal(returnText('find(x)', [0, 1]), 'find(x) → [0, 1]');
});
