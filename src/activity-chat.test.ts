import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACTIVITY_CHAT_KEY, activityChatContext, createActivityChat } from './activity-chat.ts';
import { VISUAL_LEARNING, forward, startPlan } from './plan-core.ts';
import type { LearningPlan, PlanStep, VisualLearningStep } from './plan-core.ts';
import type { ModeBadge } from './mode-badges.ts';

const ILL = `illustration-${'a'.repeat(32)}`, GONE = `animation-${'b'.repeat(32)}`;
const explain = (id: string): PlanStep => ({ id, title: `Read ${id}`, why: 'w', state: 'todo', source: 'ai',
    activity: { type: 'explain', ref: { lesson: 'db', sc: id }, view: { builtin: 'db', sc: id } } });
const check: PlanStep = { id: 'chk', title: 'Check', why: 'w', state: 'todo', source: 'ai', activity: { type: 'assessment', mode: 'chat', questions: 1, criterion: 'c',
    attempts: [{ id: 'a1', at: 1, score: 0.5, outcome: 'partial', answers: [{ key: 'k', question: 'q', feedback: 'mixes up the two locks', score: 0.5, concepts: [] }] }] } };
const visual = (over: Partial<VisualLearningStep['activity']> = {}): VisualLearningStep => ({ id: 'vis', title: 'See deadlock', why: 'because', state: 'todo', source: 'ai',
    activity: { type: VISUAL_LEARNING, instructions: 'Draw two transactions', criterion: 'explains the cycle', objectives: ['o1'], concepts: ['deadlock'], visuals: [ILL, GONE], ...over } });
const plan = (steps: PlanStep[]): LearningPlan => ({ schemaVersion: 2, id: 'p', title: 'Locks', target: { text: 'know locks', origin: {} }, status: 'active', createdAt: 1, updatedAt: 1,
    objectives: [{ id: 'o1', text: 'explain a deadlock', kind: 'concept', criterion: 'names the cycle', concepts: [] }, { id: 'o2', text: 'other', kind: 'concept', criterion: '', concepts: [] }], steps });
const none = () => undefined;
const names = (id: string) => (id === ILL ? { kind: 'illustration' as const, title: 'Wait-for graph' } : null);

test('the three contexts of a visual-learning step', () => {
    let p = startPlan(plan([explain('s1'), check, visual()]), none, 1).changed[0]!;
    p = forward(p, none, 2).changed[0]!;
    p = forward(p, none, 3).changed[0]!;
    const c = activityChatContext(p, none, names, (id) => id.toUpperCase())!;
    assert.equal(c.plan.goal, 'know locks');
    assert.deepEqual(c.plan.steps.map((s) => [s.n, s.kind, s.state, !!s.current]), [[1, 'scene', 'done', false], [2, 'assessment', 'done', false], [3, 'visual', 'visited', true]]);
    assert.deepEqual(c.history.map((h) => [h.title, h.result ?? '', h.notes ?? '']), [['Read s1', '', ''], ['Check', 'partial (50%)', 'mixes up the two locks']]);
    assert.deepEqual(c.activity, { title: 'See deadlock', kind: 'visual', why: 'because', objectives: ['explain a deadlock'], concepts: ['DEADLOCK'],
        instructions: 'Draw two transactions', criterion: 'explains the cycle', started: false,
        visuals: [{ id: ILL, kind: 'illustration', title: 'Wait-for graph' }], missingVisuals: 1 });
});

test('it follows the step, and a finished activity joins the history', () => {
    let p = startPlan(plan([visual({ startedAt: 1, outcome: { at: 2, result: 'not_met', summary: 'could not name the cycle' } }), explain('s2')]), none, 1).changed[0]!;
    assert.equal(activityChatContext(p, none, names)!.activity!.kind, 'visual');
    p = forward(p, none, 2).changed[0]!;
    const c = activityChatContext(p, none, names)!;
    assert.equal(c.activity!.title, 'Read s2');
    assert.equal('instructions' in c.activity!, false);
    assert.deepEqual(c.history, [{ title: 'See deadlock', kind: 'visual', state: 'done', result: 'not met', notes: 'could not name the cycle' }]);
});

test('inside a sub-plan: its steps, the whole path, and the objectives of the plan around it', () => {
    const nested = { ...plan([visual()]), id: 'in', title: 'Inner', objectives: undefined } as LearningPlan;
    delete (nested as { objectives?: unknown }).objectives;
    const root = plan([{ id: 'sub', title: 'Sub', why: '', state: 'todo', source: 'ai', subplan: { nested } }]);
    root.nav = { frames: [{ planId: 'p', stepId: 'sub', cameFrom: {} }, { planId: 'in', stepId: 'vis', cameFrom: {} }] };
    const c = activityChatContext(root, none, names)!;
    assert.deepEqual(c.plan.path, ['Locks', 'Inner']);
    assert.deepEqual(c.plan.steps.map((s) => s.title), ['See deadlock']);
    assert.deepEqual(c.activity!.objectives, ['explain a deadlock']);
});

test('not walking: no context', () => { assert.equal(activityChatContext(plan([explain('s1')]), none, names), null); });

function layer(initial: string | null = 'teach') {
    const data = new Map<string, string>();
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
    const chat = { mode: initial }, shown: ModeBadge[][] = [];
    const make = () => createActivityChat({ store, modes: { now: () => chat.mode, restore: (m) => { chat.mode = m as string | null; } }, badges: (_s, b) => { shown.push(b); } });
    return { data, chat, shown, make, last: () => shown[shown.length - 1] ?? [] };
}
const walk = { plan: 'p', title: 'Locks', step: 'one' };

test('on with the plan, over the chat mode; the mode before comes back when the plan is left', () => {
    const l = layer(), a = l.make();
    a.follow(walk);
    assert.equal(l.last()[0]!.label, 'Activity Chat');
    assert.equal(l.chat.mode, 'teach', 'the chat mode is left alone');
    l.chat.mode = 'quiz';
    a.follow({ ...walk, step: 'two' });
    assert.equal(l.chat.mode, 'quiz', 'a quiz inside the plan runs');
    assert.match(l.last()[0]!.title, /two/);
    a.follow(null);
    assert.equal(l.chat.mode, 'teach');
    assert.deepEqual(l.last(), []);
    assert.equal(l.data.has(ACTIVITY_CHAT_KEY), false);
});

test('a reload in the middle keeps the mode to go back to, and × stays off until a plan is entered again', () => {
    const l = layer(null);
    l.make().follow(walk);
    l.chat.mode = 'quiz';
    const again = l.make();
    again.follow(walk);
    assert.equal(again.on(), true);
    l.last()[0]!.end!();
    assert.equal(again.on(), false);
    again.follow({ ...walk, step: 'two' });
    assert.equal(again.on(), false);
    again.wake();
    assert.equal(again.on(), true, 'starting an activity turns it on again');
    l.last()[0]!.end!();
    again.follow(null);
    assert.equal(l.chat.mode, null);
    again.follow(walk);
    assert.equal(again.on(), true);
});

test('with no plan there is nothing to restore', () => {
    const l = layer('mentor');
    l.make().follow(null);
    assert.equal(l.chat.mode, 'mentor');
    assert.equal(l.shown.length, 0);
});
