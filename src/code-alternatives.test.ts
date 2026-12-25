import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { blockAlternatives, pseudocodeAlternatives, pseudocodeGroup, pseudocodeRegion } from './code-alternatives.ts';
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
