import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
    resolveImplementation, incomingDerivations, outgoingDerivations, derivationProgress, groupByIntent, derivationBetween, derivationContext, derivationAltGroup,
    intentInfo, leapCount, refFromAltId, altSourceId, resolvedDerivations,
} from './code-derivations.js';
import type { DerivationLesson } from './code-derivations.js';
import type { CodeDerivation } from './types/lesson.js';

const SOURCE = ['def fib(n):', '    if n < 2:', '        return n', '    return fib(n - 1) + fib(n - 2)', '',
    'def fib_memo(n, memo):', '    if n in memo:', '        return memo[n]', '    memo[n] = fib_memo(n - 1, memo) + fib_memo(n - 2, memo)', '    return memo[n]', '',
    'def fib_table(n):', '    t = [0, 1]', '    for i in range(2, n + 1):', '        t.append(t[-1] + t[-2])', '    return t[n]'].join('\n');

const step = (id: string, leap = false) => ({id, title: id, ...(leap ? {leap: {insight: `why ${id}`}} : {})});
const d = (id: string, from: string, to: string, intent: string, leaps = 0): CodeDerivation => ({
    id, title: id, intent, from: {file: 'rec', function: from}, to: {file: 'rec', function: to},
    steps: [step('a', leaps > 0), step('b'), step('c', leaps > 1)],
});
const lesson = (derivations: CodeDerivation[]): DerivationLesson => ({
    codeFiles: [{id: 'rec', path: 'patterns/recursion.py', language: 'python', source: SOURCE}],
    codeDerivations: derivations,
    knowledgeGraph: {concepts: [{id: 'dsa.memoization', label: 'Memoization'}]} as DerivationLesson['knowledgeGraph'],
});

test('an implementation is a top-level function, or the whole file when no function is named', () => {
    const files = lesson([]).codeFiles!;
    const fn = resolveImplementation(files, {file: 'rec', function: 'fib_memo'})!;
    assert.deepEqual([fn.name, fn.from, fn.to], ['fib_memo', 6, 10]);
    assert.match(fn.code, /^def fib_memo/);
    const whole = resolveImplementation(files, {file: 'rec'})!;
    assert.deepEqual([whole.name, whole.from], ['recursion.py', 1]);
    assert.equal(resolveImplementation(files, {file: 'rec', function: 'nope'}), null);
    assert.equal(resolveImplementation(files, {file: 'nope'}), null);
});

test('only derivations leaving the code in hand are offered, and only with both ends found', () => {
    const l = lesson([d('memo', 'fib', 'fib_memo', 'optimize'), d('table', 'fib_memo', 'fib_table', 'optimize'), d('ghost', 'fib', 'fib_ghost', 'simplify')]);
    assert.deepEqual(outgoingDerivations(l, {file: 'rec', from: 1, to: 4}).map(x => x.id), ['memo']);
    assert.deepEqual(outgoingDerivations(l, {file: 'rec', from: 6, to: 10}).map(x => x.id), ['table']);
    assert.deepEqual(outgoingDerivations(l, {file: 'rec', from: 12, to: 16}), []);
    assert.deepEqual(outgoingDerivations(l, null), []);
    // What arrives at code: the derivations it is the target of.
    assert.deepEqual(incomingDerivations(l, {file: 'rec', from: 6, to: 10}).map(x => x.id), ['memo']);
    assert.deepEqual(incomingDerivations(l, {file: 'rec', from: 12, to: 16}).map(x => x.id), ['table']);
    assert.deepEqual(incomingDerivations(l, {file: 'rec', from: 1, to: 4}), []);
    assert.deepEqual(incomingDerivations(l, null), []);
    assert.deepEqual(resolvedDerivations(l).map(x => x.id), ['memo', 'table']);
});

test('the graph need not be linear: several targets, and cycles, are allowed', () => {
    const l = lesson([d('memo', 'fib', 'fib_memo', 'optimize'), d('table', 'fib', 'fib_table', 'optimize'),
        d('back', 'fib_memo', 'fib', 'simplify'), d('alt', 'fib', 'fib_table', 'alternative')]);
    assert.deepEqual(outgoingDerivations(l, {file: 'rec', from: 2, to: 2}).map(x => x.id), ['memo', 'table', 'alt']);
    assert.equal(derivationBetween(l, {file: 'rec', function: 'fib_memo'}, {file: 'rec', function: 'fib'})?.id, 'back');
});

test('intents group in the known order, unknown ones after by name, and only those present', () => {
    const groups = groupByIntent([d('1', 'fib', 'fib_memo', 'speed-up'), d('2', 'fib', 'fib_memo', 'refactor'), d('3', 'fib', 'fib_memo', 'optimize'), d('4', 'fib', 'fib_memo', 'optimize')]);
    assert.deepEqual(groups.map(g => [g.intent, g.derivations.length]), [['optimize', 2], ['refactor', 1], ['speed-up', 1]]);
    assert.equal(intentInfo('speed-up').label, 'Speed Up');
    assert.equal(intentInfo('optimize').label, 'Optimize');
});

test('the edge between two implementations respects direction', () => {
    const l = lesson([d('memo', 'fib', 'fib_memo', 'optimize')]);
    assert.equal(derivationBetween(l, {file: 'rec', function: 'fib'}, {file: 'rec', function: 'fib_memo'})?.id, 'memo');
    assert.equal(derivationBetween(l, {file: 'rec', function: 'fib_memo'}, {file: 'rec', function: 'fib'}), null);
});

test('leaps are the steps that carry one', () => {
    assert.equal(leapCount(d('x', 'fib', 'fib_memo', 'optimize', 2)), 2);
    assert.equal(leapCount(d('x', 'fib', 'fib_memo', 'optimize', 0)), 0);
});

test('Alternatives source ids round-trip to implementations', () => {
    for (const ref of [{file: 'rec', function: 'fib'}, {file: 'rec'}]) assert.deepEqual(refFromAltId(altSourceId(ref)), ref);
    assert.equal(refFromAltId('scene'), null);
    const group = derivationAltGroup(lesson([]), d('memo', 'fib', 'fib_memo', 'optimize'))!;
    assert.deepEqual([group.here.name, group.others.map(o => o.name)], ['fib', ['fib_memo']]);
});

test('the tutor snapshot names the code in hand, what leaves it, and the open derivation with its leaps', () => {
    const memo = {...d('memo', 'fib', 'fib_memo', 'optimize', 1), concepts: ['dsa.memoization', 'dsa.unknown']};
    const l = lesson([memo, d('table', 'fib_memo', 'fib_table', 'optimize')]);
    assert.equal(derivationContext(lesson([]), null, null), null);
    const ctx = derivationContext(l, {file: 'rec', from: 1, to: 4}, {id: 'memo', step: 'b'})!;
    assert.equal(ctx.atCode, 'fib (patterns/recursion.py)');
    assert.deepEqual(ctx.available.map(e => [e.id, e.from, e.to, e.leaps]), [['memo', 'fib (patterns/recursion.py)', 'fib_memo (patterns/recursion.py)', 1]]);
    assert.equal(ctx.graph.length, 2);
    assert.equal(ctx.active?.currentStep, 'b');
    assert.deepEqual(ctx.active?.concepts, [{id: 'dsa.memoization', label: 'Memoization'}, {id: 'dsa.unknown', label: 'dsa.unknown'}]);
    assert.equal(ctx.active?.steps.filter(s => s.leap).length, 1);
    assert.match(ctx.active!.toCode, /memo\[n\]/);
    assert.equal(derivationContext(l, null, {id: 'memo', step: 'zzz'})!.active?.currentStep, null);
    assert.equal(derivationContext(l, null, {id: 'gone', step: null})!.active, null);
});

test('the example lesson: fib → fib_memo is offered on fib, with its leaps', () => {
    const data = JSON.parse(readFileSync(new URL('../scenes/draft/common-algorithm-patterns.json', import.meta.url), 'utf8')) as DerivationLesson;
    const file = data.codeFiles!.find(f => f.id === 'recursion')!;
    const fib = resolveImplementation(data.codeFiles!, {file: 'recursion', function: 'fib'})!;
    const offered = outgoingDerivations(data, {file: file.id, from: fib.from, to: fib.to});
    assert.deepEqual(offered.map(x => x.id), ['fib-recursive-to-memoized']);
    assert.equal(leapCount(offered[0]!), 2);
});

test('Code it briefs the code assistant with every step in order, leaps marked with their insight', async () => {
    const { derivationBrief } = await import('./code-derivations.js');
    const memo = {...d('memo', 'fib', 'fib_memo', 'optimize', 2), description: 'Remember answers.', expert: {prompt: 'Start from the tree.'}};
    memo.steps[1] = {...memo.steps[1]!, code: 'def fib_memo(n, memo):\n    pass'};
    const brief = derivationBrief(memo, 'fib', 'fib_memo');
    assert.match(brief, /^Derivation: memo \[optimize\], from fib to fib_memo\./);
    assert.match(brief, /Author's guidance: Start from the tree\./);
    assert.match(brief, /1\. LEAP: a\n   Insight: why a/);
    assert.match(brief, /2\. b\n   The code after this step:\n      def fib_memo\(n, memo\):/);
    assert.match(brief, /3\. LEAP: c/);
});

test('Let me code ticks off the steps the editor has reached, by the authored states', async () => {
    const { derivationProgress } = await import('./code-derivations.js');
    const memo = d('memo', 'fib', 'fib_memo', 'optimize', 1);
    memo.steps[1] = {...memo.steps[1]!, code: 'def fib_memo(n, memo):\n    return n'};
    const target = 'def fib_memo(n, memo):\n    if n in memo:\n        return memo[n]\n    return n';
    assert.equal(derivationProgress(memo, target, 'def fib(n):\n    return n'), 0);
    assert.equal(derivationProgress(memo, target, 'def fib_memo(n, memo):\n    return n'), 2, 'step b reached, a before it');
    assert.equal(derivationProgress(memo, target, 'def fib_memo(n, memo):  # shared memo\n\n    # base\n    return n  '), 2, 'comments and blank lines do not count');
    assert.equal(derivationProgress(memo, target, target), 3, 'the target is the last step');
});

test('progress follows the learner\'s own code: order, spacing and comments apart', () => {
    const state = 'def f(nums):\n    n = len(nums)\n    start, end = 0, 0  # the layer\n    jumps = 0\n    return jumps';
    const target = 'def g(nums):\n    n = len(nums)\n    end = 0\n    jumps = 0\n    reach = 0\n    return jumps';
    const dv = {id: 'x', title: 'x', intent: 'optimize', from: {file: 'a'}, to: {file: 'b'}, steps: [{id: 'leap', title: 'leap'}, {id: 's', title: 's', code: state}, {id: 't', title: 't'}]} as never;
    // The learner's version of the state: two lines swapped, no comment, other spacing.
    assert.equal(derivationProgress(dv, target, 'def f(nums):\n    n=len(nums)\n    jumps = 0\n    start,end = 0,0\n\n    return jumps'), 2);
    assert.equal(derivationProgress(dv, target, target.replace('reach = 0', 'reach=0  # mine')), 3);
    // Code that is neither state is nowhere yet.
    assert.equal(derivationProgress(dv, target, 'def f(nums):\n    pass'), 0);
});
