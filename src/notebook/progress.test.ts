// The Concept Progress Index: EMA mastery (α = 0.4), unknown distinct from low, idempotent updates, per-concept
// scores, and a rebuild from notebook evidence that agrees with the incremental updates.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {applyEvaluation, applyExposure, applyOutside, conceptScores, emptyProgress, progressLines, rebuildProgress, MASTERY_ALPHA} from '/notebook/progress.js';
import { appendCell, newNotebook, updateCell } from '/notebook/model.js';

test('consecutive correct answers from nothing give 0.4, 0.64, 0.784, 0.870', () => {
    assert.equal(MASTERY_ALPHA, 0.4);
    let p = emptyProgress('dsa.stack');
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) { p = applyEvaluation(p, `e${i}`, 1, i);seen.push(p.mastery!.toFixed(3)); }
    assert.deepEqual(seen, ['0.400', '0.640', '0.784', '0.870']);
    assert.equal(p.evaluated, 4);
    assert.equal(p.lastEvaluatedAt, 3);
});

test('recent answers weigh most: a student who learned is not held back by early mistakes', () => {
    let p = emptyProgress('c');
    for (const [i, s] of [0, 0, 0, 1, 1, 1].entries()) p = applyEvaluation(p, `e${i}`, s, i);
    assert.ok(p.mastery! > 0.75);
});

test('never evaluated is unknown (null), not low; exposure is counted apart from mastery', () => {
    let p = applyExposure(emptyProgress('c'), 'cell1');
    assert.equal(p.mastery, null);
    assert.equal(p.exposures, 1);
    p = applyEvaluation(p, 'e1', 0, 1);
    assert.equal(p.mastery, 0);
    assert.equal(p.exposures, 1);
});

test('the same exposure or evaluation applied twice changes nothing', () => {
    let p = applyExposure(emptyProgress('c'), 'cell1');
    p = applyEvaluation(p, 'e1', 1, 1);
    assert.equal(applyExposure(p, 'cell1'), p);
    assert.equal(applyEvaluation(p, 'e1', 1, 2), p);
});

test('each assessed concept keeps its own score; others fall back to the overall score', () => {
    assert.deepEqual(conceptScores(['a', 'b'], [{id: 'a', score: 1}, {id: 'c', score: 0.2}], 0.5),
        [{id: 'a', score: 1}, {id: 'b', score: 0.5}, {id: 'c', score: 0.2}]);
});

test('the index rebuilds from the notebooks\' evidence, as the incremental updates built it', () => {
    let nb = newNotebook('n', 1);
    const ask = (at: number) => {
        const r = appendCell(nb, {type: 'question', question: {kind: 'single', prompt: 'q', options: [], reasoning: 'none', concepts: ['a', 'b'], key: {correct: [], answer: '', criteria: ''}}}, {now: at});
        nb = r.notebook;return r.cell.id;
    };
    const grade = (id: string, ev: string, score: number, at: number, per: {id: string; score: number}[] = []) => {
        nb = updateCell(nb, id, c => c.type === 'question' ? {...c, evaluation: {id: ev, score, verdict: 'partial', feedback: '', concepts: per, at}} : c);
    };
    grade(ask(10), 'e1', 1, 11, [{id: 'b', score: 0}]);
    grade(ask(20), 'e2', 0.5, 21);
    const idx = rebuildProgress([nb]);
    assert.equal(idx.get('a')!.exposures, 2);
    assert.equal(idx.get('a')!.mastery!.toFixed(3), (0.6 * 0.4 + 0.4 * 0.5).toFixed(3));
    assert.equal(idx.get('b')!.mastery!.toFixed(3), (0.4 * 0.5).toFixed(3));
    // Rebuilding twice is the same: nothing counted twice.
    assert.deepEqual(rebuildProgress([nb, nb]).get('a')!.exposures, 2);
    assert.deepEqual(progressLines(['a', 'z'], idx), ['a: seen 2×, evaluated 2×, mastery 0.44', 'z: not explored yet']);
});

test('evidence from outside the notebooks: scored or only met, once each, and a rebuild keeps it', () => {
    let p = applyOutside(emptyProgress('a'), {id: 'o1', source: 'code', score: 1, at: 1});
    assert.equal(p.mastery, 0.4);
    assert.equal(p.exposures, 1);
    assert.equal(applyOutside(p, {id: 'o1', source: 'code', score: 1, at: 1}), p, 'again changes nothing');
    p = applyOutside(p, {id: 'o2', source: 'code-quiz', score: null, at: 2});
    assert.deepEqual([p.mastery, p.exposures, p.evaluated], [0.4, 2, 1], 'met, not judged');
    p = applyOutside(p, {id: 'o3', source: 'chat-quiz', score: 0.5, at: 3});
    assert.ok(Math.abs(p.mastery! - 0.44) < 1e-9);
    assert.deepEqual(rebuildProgress([], MASTERY_ALPHA, [p]).get('a'), p);
});

test('parts of an answer: they move mastery by their share, and add up to exactly one whole answer', () => {
    const part = (id: string, at: number, weight: number) => ({id, source: 'code' as const, score: 1, at, weight});
    let p = applyOutside(emptyProgress('a'), part('o1', 1, .25));
    assert.ok(p.mastery! > 0 && p.mastery! < .15);
    assert.match(progressLines(['a'], new Map([['a', p]]))[0]!, /of at most 0\.12 so far/);
    p = applyOutside(applyOutside(p, part('o2', 2, .5)), part('o3', 3, .25));
    assert.ok(Math.abs(p.mastery! - applyEvaluation(emptyProgress('a'), 'e', 1, 1).mastery!) < 1e-9);
    assert.equal(p.evidence, 1);
    assert.deepEqual(rebuildProgress([], undefined, [p]).get('a'), p, 'a rebuild has the weights');
});
