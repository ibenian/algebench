import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { blockAlternatives, codeAlternatives, pseudocodeAlternatives, pseudocodeGroup, pseudocodeParts, pseudocodeRegion, wholePseudocodeAlternatives } from './code-alternatives.ts';
import type { CodeFile } from './types/lesson.js';

const lesson = JSON.parse(readFileSync(new URL('../scenes/draft/interview-questions-2026.json', import.meta.url), 'utf8')) as {codeFiles: CodeFile[]};
const MEMBERS = {'course-schedule-brute': 'find_order_brute', 'course-schedule-simple': 'find_order_simple', 'course-schedule': 'find_order', 'course-schedule-dfs': 'find_order_dfs'};
const code = (id: string) => lesson.codeFiles.find(f => f.id === id)!;
/** Pseudocode named after its code, as an authored or generated one is. */
const pseudo = (id: string, source: string, sections?: CodeFile['sections']): CodeFile =>
    ({id: `${id}~pseudo`, path: code(id).path.replace(/\.py$/, '.pseudo'), language: 'pseudocode', source, ...(sections ? {sections} : {})});
const all = (f: CodeFile) => ({file: f, from: 1, to: f.source.split('\n').length});

test('every member of the group finds all the others, whichever one is in hand', () => {
    for (const [id, name] of Object.entries(MEMBERS)) {
        const mine = pseudo(id, `Function ${name}():\n    Return the order`), g = pseudocodeAlternatives([...lesson.codeFiles, mine], all(mine))!;
        assert.equal(g.here.name, name);
        assert.deepEqual([...g.others.map(o => o.name), name].sort(), Object.values(MEMBERS).sort());
        assert.equal(g.here.pseudocode, mine.source);
        assert.ok(g.others.every(o => o.pseudocode === null && o.file === code(o.file.id)), 'each keeps the file it stands for');
    }
});

test('pseudocode that exists is used, and only the rest is missing', () => {
    const mine = pseudo('course-schedule-dfs', 'Function Find-Order-Dfs():\n    A'), kahn = pseudo('course-schedule-brute', 'Function Find-Order-Brute():\n    B');
    const g = pseudocodeAlternatives([...lesson.codeFiles, mine, kahn], all(mine))!;
    assert.deepEqual(g.others.map(o => [o.name, o.pseudocode]), [['find_order_brute', kahn.source], ['find_order_simple', null], ['find_order', null]]);
});

test('a file with another function gives only the member\'s part, by section or by heading', () => {
    const file = code('course-schedule'), fn = {name: 'find_order', from: 1, to: file.sections!.at(-1)!.to};
    const byHead = pseudo('course-schedule', 'Function Can-Finish(n):\n    x\n\nFunction Find-Order(n):\n    y\n    z');
    assert.deepEqual(pseudocodeRegion(file, byHead, fn), {from: 4, to: 6});
    const g = pseudocodeAlternatives([...lesson.codeFiles, byHead], {file: byHead, from: 4, to: 6})!;
    assert.equal(g.here.pseudocode, 'Function Find-Order(n):\n    y\n    z');
    assert.equal(pseudocodeAlternatives([...lesson.codeFiles, byHead], {file: byHead, from: 1, to: 2}), null, 'the other function is no member');
});

test('code, unpaired pseudocode and pseudocode of no group have none', () => {
    const alone: CodeFile = {id: 'x', path: 'interview/nothing.pseudo', source: 'Return 1'};
    assert.equal(pseudocodeAlternatives(lesson.codeFiles, all(code('course-schedule'))), null);
    assert.equal(pseudocodeAlternatives([...lesson.codeFiles, alone], all(alone)), null);
});

test('the side-by-side alternatives of code are found as before', () => {
    const file = code('course-schedule-simple'), g = blockAlternatives(lesson.codeFiles, {file: file.id, from: 1, to: 40})!;
    assert.equal(g.here.id, 'alt:course-schedule-simple:find_order_simple');
    assert.deepEqual(g.others.map(o => o.name), ['find_order_brute', 'find_order', 'find_order_dfs']);
    assert.ok(g.here.code.startsWith('def find_order_simple') && g.here.approach);
});

test('pseudocode opens side by side with the same group, each member\'s pseudocode as its code', () => {
    const mine = pseudo('course-schedule', 'Function Find-Order(n):\n    A'), dfs = pseudo('course-schedule-dfs', 'Function Find-Order-Dfs(n):\n    B');
    const g = pseudocodeGroup([...lesson.codeFiles, mine, dfs], all(mine))!, ofCode = blockAlternatives(lesson.codeFiles, {file: 'course-schedule', from: 1, to: 5})!;
    assert.deepEqual([g.title, g.prompt, g.here.id, g.others.map(o => o.id)], [ofCode.title, ofCode.prompt, ofCode.here.id, ofCode.others.map(o => o.id)]);
    assert.equal(g.here.code, mine.source);
    assert.deepEqual(g.others.map(o => o.code), ['', '', dfs.source], 'empty while it is not written');
    assert.equal(pseudocodeGroup(lesson.codeFiles, all(code('course-schedule'))), null, 'code has its own');
});

const fnAt = (id: string, name: string) => { const lines = code(id).source.split('\n'), from = lines.findIndex(l => l.startsWith(`def ${name}`) || l.startsWith(`class ${name}`)) + 1;
    const next = lines.findIndex((l, k) => k >= from && /^\S/.test(l));return {file: id, from, to: next < 0 ? lines.length : next}; };
const wholeFile = (id: string) => ({file: id, from: 1, to: code(id).source.split('\n').length});

test('code accepts the others from any member, each with the helpers it needs', () => {
    for (const [id, name] of Object.entries(MEMBERS)) {
        const g = codeAlternatives(lesson.codeFiles, fnAt(id, name))!;
        assert.equal(g.here.name, name);
        assert.ok(g.others.length === 3 && g.others.every(o => o.code.startsWith(`def ${o.name}(`)));
        assert.ok(!g.others.some(o => o.code.includes('def can_finish')), 'a function that only uses it is no helper');
    }
    const lru = codeAlternatives(lesson.codeFiles, wholeFile('lru-cache'))!;
    assert.ok(lru.here.code.startsWith('class Node') && lru.here.code.includes('class LRUCache'), 'the file with its helper is one solution');
    const mw = codeAlternatives(lesson.codeFiles, wholeFile('mw'))!;
    assert.match(mw.others[0]!.code, /^def covers[^]*def min_window_brute/);
});

test('code that is not one whole solution has none', () => {
    assert.equal(codeAlternatives(lesson.codeFiles, wholeFile('course-schedule')), null, 'can_finish is there too');
    const lru = fnAt('lru-cache', 'LRUCache');
    assert.equal(codeAlternatives(lesson.codeFiles, {...lru, from: lru.from + 5, to: lru.from + 9}), null, 'one method');
    const mine = pseudo('course-schedule', 'Function Find-Order(n):\n    A');
    assert.equal(codeAlternatives([...lesson.codeFiles, mine], {file: mine.id, from: 1, to: 2}), null, 'pseudocode has its own');
});

test('each solution carries its program, with its helpers, for when it has no pseudocode', () => {
    const mine = pseudo('course-schedule', 'Function Find-Order(n):\n    A'), g = pseudocodeGroup([...lesson.codeFiles, mine], all(mine), true)!;
    assert.ok(g.others.length === 3 && g.others.every(o => o.code === '' && o.program!.startsWith(`def ${o.name}(`)));
});

test('pseudocode that holds two of the solutions, taken whole, accepts no other', () => {
    const topo = {id: 'topo', path: 'topo.py', language: 'python', source: 'def topo_kahn(g):\n    return 1\n\ndef topo_dfs(g):\n    return 2',
        alternatives: [{title: 'Order', members: [{function: 'topo_kahn', label: 'Kahn'}, {function: 'topo_dfs', label: 'DFS'}]}]} as unknown as CodeFile;
    const told = {id: 'topo~pseudo', path: 'topo.pseudo', language: 'pseudocode', source: 'Function Topo-Kahn(g):\n    Return 1\n\nFunction Topo-Dfs(g):\n    Return 2'} as CodeFile;
    const files = [topo, told];
    assert.ok(pseudocodeAlternatives(files, all(told)), 'side by side still opens');
    assert.equal(wholePseudocodeAlternatives(files, all(told)), null);
    assert.deepEqual(wholePseudocodeAlternatives(files, {file: told, from: 4, to: 5})!.others.map(o => o.name), ['topo_kahn']);
});

test('a regenerated pseudocode\'s parts are matched to the old ones: the whole, and each function', () => {
    const topo = {id: 'topo', path: 'topo.py', language: 'python', source: 'def topo_kahn(g):\n    return 1\n\ndef topo_dfs(g):\n    return 2'} as CodeFile;
    const text = (source: string) => ({id: 'topo~pseudo', path: 'topo.pseudo', language: 'pseudocode', source}) as CodeFile;
    const parts = pseudocodeParts(topo, text('Function Topo-Kahn(g):\n    Return 1\nFunction Topo-Dfs(g):\n    Return 2'),
        text('// Kahn first\nFunction Topo-Kahn(g):\n    x ← 1\n    Return x\nFunction Topo-Dfs(g):\n    Return 2'));
    assert.deepEqual(parts, [{was: {from: 1, to: 4}, now: {from: 1, to: 6}}, {was: {from: 1, to: 2}, now: {from: 2, to: 4}}, {was: {from: 3, to: 4}, now: {from: 5, to: 6}}]);
});
