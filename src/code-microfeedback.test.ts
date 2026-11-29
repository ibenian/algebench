/** Microfeedback's playback plan: which achievements (and Visual Cue reveals) play, in what order, and for how long. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planFeedback, planMicrofeedback, isCue, nextCueOf, MAX_CELEBRATIONS, TOTAL_MS, GAP_MS, CUE_MS } from '/code-microfeedback.js';
import type { Achievement, FeedbackEvent, PlannedEvent } from '/code-microfeedback.js';

const a = (concept: string, importance = 1, line = 2): Achievement => ({concept, message: `You got ${concept}.`, line, importance});
const total = (plan: {ms: number}[]) => plan.reduce((t, p) => t + p.ms, 0) + GAP_MS * Math.max(0, plan.length - 1);

test('they play in the coach\'s order; past three, the least important are left out', () => {
    const plan = planMicrofeedback([a('x', 2), a('y', 3), a('z', 1), a('w', 2)], new Set());
    assert.deepEqual(plan.map(p => p.achievement.concept), ['x', 'y', 'w']);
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

// Visual Cue: reveals ride in the same sequence.
const cue = (id: string): FeedbackEvent => ({visual_cue: id});
const ids = new Set(['seen', 'complement', 'lookup']);
const names = (plan: PlannedEvent[]) => plan.map(p => isCue(p) ? `@${p.cue}` : p.achievement.concept);

test('achievements and cues play in the order the coach gave them', () => {
    const plan = planFeedback([a('map', 2), cue('seen'), a('complement', 3), cue('complement'), cue('lookup')], new Set(), {ids, revealed: new Set()});
    assert.deepEqual(names(plan), ['map', '@seen', 'complement', '@complement', '@lookup']);
    assert.ok(plan.filter(isCue).every(p => p.ms === CUE_MS));
});

test('a cue may stand alone, or follow an achievement celebrated before', () => {
    assert.deepEqual(names(planFeedback([cue('seen')], new Set(), {ids, revealed: new Set()})), ['@seen']);
    assert.deepEqual(names(planFeedback([a('map'), cue('seen')], new Set(['map']), {ids, revealed: new Set()})), ['@seen']);
});

test('a cue is played once, only for an element there is and not revealed already', () => {
    const plan = planFeedback([cue('seen'), cue('seen'), cue('nope'), cue('lookup'), {visual_cue: ''}], new Set(), {ids, revealed: new Set(['lookup'])});
    assert.deepEqual(names(plan), ['@seen']);
});

test('without a diagram, a cue plays nothing; the achievements play as before', () => {
    assert.deepEqual(names(planFeedback([a('map'), cue('seen')], new Set())), ['map']);
    assert.deepEqual(planMicrofeedback([a('map'), cue('seen')], new Set()).map(p => p.achievement.concept), ['map']);
});

test('cues don\'t take from the achievements\' share of the time', () => {
    const plain = planFeedback([a('x'), a('y')], new Set());
    const mixed = planFeedback([a('x'), cue('seen'), a('y')], new Set(), {ids, revealed: new Set()});
    assert.deepEqual(mixed.filter(p => !isCue(p)).map(p => p.ms), plain.map(p => p.ms));
});

test('the hint names the element expected next; it plays nothing, and never one revealed', () => {
    const ctx = {ids, revealed: new Set(['seen'])};
    const found: FeedbackEvent[] = [a('x'), cue('complement'), {next_cue: 'lookup'}];
    assert.equal(nextCueOf(found, ctx), 'lookup');
    assert.deepEqual(names(planFeedback(found, new Set(), ctx)), ['x', '@complement']);
    assert.equal(nextCueOf([{next_cue: 'seen'}], ctx), null);
    assert.equal(nextCueOf([cue('lookup'), {next_cue: 'lookup'}], ctx), null);
    assert.equal(nextCueOf([{next_cue: 'nope'}], ctx), null);
    assert.equal(nextCueOf([{next_cue: 'lookup'}], undefined), null);
});
