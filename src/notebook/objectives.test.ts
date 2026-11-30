// Learning objectives and question patterns: the catalog's shape, and the app's choice of what to assess next.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OBJECTIVES, RANDOM, chooseObjective, choosePattern, objectiveById, patternBrief, patternById, type AskedPattern } from '/notebook/objectives.js';

const first = () => 0;

test('every pattern has a stable id under its objective, an instruction and an example', () => {
    const ids = OBJECTIVES.flatMap(o => o.patterns.map(p => p.id));
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(OBJECTIVES.length, 8);
    for (const o of OBJECTIVES) {
        assert.ok(o.patterns.length >= 4, o.id);
        for (const p of o.patterns) {
            assert.ok(p.id.startsWith(`${o.id}.`), p.id);
            assert.ok(p.name && p.instruction && p.example, p.id);
        }
    }
});

test('a chosen objective is kept; Random never opens with the dry-run objective or repeats the last one', () => {
    assert.equal(chooseObjective('complexity_analysis', []).id, 'complexity_analysis');
    for (let i = 0; i < 20; i++) assert.notEqual(chooseObjective(RANDOM, [], Math.random).id, 'algorithm_execution');
    const last: AskedPattern[] = [{objective: 'pattern_recognition', pattern: 'pattern_recognition.shared_principle'}];
    for (let i = 0; i < 20; i++) assert.notEqual(chooseObjective(RANDOM, last, Math.random).id, 'pattern_recognition');
    assert.equal(chooseObjective('nonsense', [], first).id, OBJECTIVES[0]!.id);
});

test('Random cycles through every objective, the dry-run one least', () => {
    const history: AskedPattern[] = [];
    const counts = new Map<string, number>();
    for (let i = 0; i < 60; i++) {
        const o = chooseObjective(RANDOM, history, Math.random);
        const p = choosePattern(o, history, Math.random);
        history.push({objective: o.id, pattern: p.id});
        counts.set(o.id, (counts.get(o.id) ?? 0) + 1);
    }
    assert.equal(counts.size, OBJECTIVES.length);
    const dry = counts.get('algorithm_execution') ?? 0;
    for (const [id, n] of counts) if (id !== 'algorithm_execution') assert.ok(n > dry, `${id} ${n} vs dry-run ${dry}`);
});

test('a pattern is the one used longest ago, unused ones first', () => {
    const o = objectiveById('invariant_reasoning')!;
    const used = o.patterns.slice(0, -1).map(p => ({objective: o.id, pattern: p.id}));
    assert.equal(choosePattern(o, used, first).id, o.patterns.at(-1)!.id);
    const all = o.patterns.map(p => ({objective: o.id, pattern: p.id}));
    assert.equal(choosePattern(o, all, first).id, o.patterns[0]!.id);
});

test('the brief names the objective and pattern and marks the example as guidance', () => {
    const p = patternById('complexity_analysis.amortized')!;
    const brief = patternBrief(objectiveById('complexity_analysis')!, p);
    assert.match(brief, /Learning objective: Complexity analysis/);
    assert.match(brief, /Question pattern: Amortized analysis/);
    assert.match(brief, /guidance only, never to reproduce/);
    assert.match(brief, /Quality criterion:/);
});
