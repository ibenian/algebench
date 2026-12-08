import { test } from 'node:test';
import assert from 'node:assert/strict';
import { editsBetween, applyEdits, keystrokes, backspaces, keyDelay, findSelection } from '/code-assist-play.js';

const cases: [string, string][] = [
    ['', 'def f(n):\n    return n'],
    ['def f(n):', 'def f(n):\n    total = 0'],
    ['def f(n):\n    total = 0\n    return total', 'def f(n):\n    count = 0\n    return count'],
    ['a\nb\nc', 'a\nc'],
    ['a\nc', 'a\nb\nc'],
    ['x = 1\ny = 2', ''],
    ['for i in range(n):\n    pass', 'for i in range(n + 1):\n    total += i'],
];

test('the edits between two texts make the second from the first', () => {
    for (const [from, to] of cases) assert.equal(applyEdits(from, editsBetween(from, to)), to, JSON.stringify([from, to]));
});

test('only what changes is typed: a new line at the end is Enter then the line, a rename retypes the name', () => {
    assert.deepEqual(editsBetween('def f(n):', 'def f(n):\n    total = 0'), [{at: 9, remove: 0, insert: '\n    total = 0'}]);
    const rename = editsBetween('    total = 0', '    count = 0');
    assert.equal(rename.length, 1);
    assert.ok(rename[0]!.remove <= 5 && rename[0]!.insert.length <= 5, JSON.stringify(rename));
});

test('a new line\'s indentation comes with its Enter; deletions go a word at a time when long', () => {
    assert.deepEqual(keystrokes('a\n    b'), ['a', '\n    ', 'b']);
    // runs of spaces go a tab's width at a time, the rest one by one; a short run stays key by key
    assert.deepEqual(keystrokes('        return n'), ['    ', '    ', ...'return', ' ', 'n']);
    assert.deepEqual(keystrokes('x      # c'), ['x', '    ', ' ', ' ', '#', ' ', 'c']);
    assert.deepEqual(keystrokes('a  b', 2), ['a', '  ', 'b']);
    assert.deepEqual(backspaces('abc', 3), [1, 1, 1]);
    const words = backspaces('total = count + prefix', 22);
    assert.equal(words.reduce((s, n) => s + n, 0), 22);
    assert.ok(words.length < 10, 'a word at a time');
    // over FAST_DELETE: one line goes a word at a time, several a line at a time, then the first line's rest by size
    const one = 'x = alpha + beta + gamma + delta + epsilon + zeta + eta + theta';
    const oneBites = backspaces(one, one.length);
    assert.equal(oneBites.reduce((s, n) => s + n, 0), one.length);
    assert.ok(oneBites.length < 20 && oneBites.some(n => n > 1), 'a word at a time');
    const many = 'def f(n):\n    total = 0\n    for i in range(n):\n        total += i\n    return total';
    const from = many.indexOf('al = 0');   // the deletion starts inside line 2: its rest goes by size
    const bites = backspaces(many, many.length - from);
    assert.equal(bites.reduce((s, n) => s + n, 0), many.length - from);
    assert.deepEqual(bites.slice(0, 3), ['\n    return total', '\n        total += i', '\n    for i in range(n):'].map(l => l.length));
    assert.deepEqual(bites.slice(3), [1, 1, 1, 1, 1, 1], 'the six left on line 2, one by one');
    assert.deepEqual(backspaces('a\nb\nc', 5), [1, 1, 1, 1, 1], 'a short deletion stays key by key');
});

test('typing slows after a line and between words, never stalls', () => {
    const mid = () => 0.5;
    assert.ok(keyDelay('\n', 'x', mid) > keyDelay('a', 'b', mid));
    assert.ok(keyDelay('a', '\n    ', mid) > keyDelay('a', 'b', mid));
    for (const r of [0, 0.5, 0.99]) assert.ok(keyDelay(' ', 'x', () => r) < 600);
});

test('a selection is found where it is, after the last one first, and through re-indentation', () => {
    const text = 'for x in xs:\n    total += x\nfor x in xs:\n    print(x)';
    assert.deepEqual(findSelection(text, 'for x in xs:'), [0, 12]);
    assert.deepEqual(findSelection(text, 'for x in xs:', 13), [28, 40], 'the next one on');
    assert.deepEqual(findSelection(text, 'total += x\n  for x in xs:'), [17, 40], 'indentation aside');
    assert.equal(findSelection(text, 'while True:'), null);
});

test('the line the model names picks among several occurrences, and a wrong line falls back', () => {
    const text = 'total = 0\nfor x in xs:\n    total += x\nreturn total';
    assert.deepEqual(findSelection(text, 'total', 0, 3), [27, 32], 'the one on line 3');
    assert.deepEqual(findSelection(text, 'total', 0, 4), [45, 50], 'the one on line 4');
    assert.deepEqual(findSelection(text, 'total', 0, 2), [0, 5], 'not on line 2: the first');
    assert.deepEqual(findSelection(text, 'for x in xs:\ntotal += x', 0, 2), [10, 37], 're-indented, from its line');
});

test('a name is found whole, not inside a longer name', () => {
    const text = 'from collections import deque\n\ndef topo_kahn(n, adj):\n    indeg = [0] * n';
    const [a, b] = findSelection(text, 'n', 0, 3)!;
    assert.equal(text.slice(a - 1, b + 1), '(n,', 'the parameter, not the n of topo_kahn');
    assert.equal(text.slice(...findSelection(text, 'n')!), 'n');
    assert.equal(findSelection(text, 'n')![0], text.indexOf('(n') + 1, 'with no line given, still the first whole one');
    assert.deepEqual(findSelection(text, 'kahn', 0, 3), [text.indexOf('kahn'), text.indexOf('kahn') + 4], 'inside a name when that is all there is');
    assert.equal(text.slice(...findSelection(text, '[0] * n')!), '[0] * n', 'punctuation at an edge needs no boundary');
});
