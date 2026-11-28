/** Microfeedback's playback plan: which achievements play, in what order, and for how long. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planMicrofeedback, MAX_CELEBRATIONS, TOTAL_MS, GAP_MS } from '/code-microfeedback.js';
import type { Achievement } from '/code-microfeedback.js';

const a = (concept: string, importance = 1, line = 2): Achievement => ({concept, message: `You got ${concept}.`, line, importance});
const total = (plan: {ms: number}[]) => plan.reduce((t, p) => t + p.ms, 0) + GAP_MS * Math.max(0, plan.length - 1);

test('the most important plays first; ties keep the coach\'s order', () => {
    const plan = planMicrofeedback([a('x', 1), a('y', 3), a('z', 2), a('w', 2)], new Set());
    assert.deepEqual(plan.map(p => p.achievement.concept), ['y', 'z', 'w']);
});

test('at most three, and about two to three seconds in all', () => {
    const plan = planMicrofeedback(['a', 'b', 'c', 'd', 'e'].map(c => a(c)), new Set());
    assert.equal(plan.length, MAX_CELEBRATIONS);
    assert.ok(total(plan) <= TOTAL_MS + 100 && total(plan) >= 2000, String(total(plan)));
    const one = planMicrofeedback([a('only')], new Set());
    assert.ok(one[0]!.ms >= 850 && one[0]!.ms <= 1400);
});

test('a concept celebrated before never plays again, nor twice in one review', () => {
    const plan = planMicrofeedback([a('invariant'), a('complement'), a('complement', 3)], new Set(['invariant']));
    assert.deepEqual(plan.map(p => p.achievement.concept), ['complement']);
});

test('none, or nothing usable, plays nothing: the review goes on as before', () => {
    assert.deepEqual(planMicrofeedback(undefined, new Set()), []);
    assert.deepEqual(planMicrofeedback([], new Set()), []);
    assert.deepEqual(planMicrofeedback([{concept: 'x', message: ' ', line: 2}, {concept: '', message: 'm', line: 2}, {concept: 'y', message: 'm', line: 0}], new Set()), []);
});
