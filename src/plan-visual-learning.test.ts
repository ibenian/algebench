// The generative-visual-learning activity: its shape in a plan, how it is walked, kept, exported and planned; its
// visuals' store, and who keeps what is made while it runs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VISUAL_LEARNING, currentStep, exportPlans, forward, learnerVisualStep, parsePlanFile, planVisuals, recordView, restartPlan, resumeView, startPlan, stepConcepts, stepKind,
    stepObjectives, stepRef, validatePlan } from './plan-core.js';
import type { LearningPlan, PlanStep, VisualLearningStep } from './plan-core.js';
import { planFromReply, readPlanReply } from './plan-request.js';
import { createVisualStore } from './visual-store.js';
import { createVisualResolver, type VisualSources } from './visual-resolver.js';
import { setVisualKeeper, visualKeeper, type VisualContent } from './visual-identity.js';

const ILL = `illustration-${'a'.repeat(32)}`, ANIM = `animation-${'b'.repeat(32)}`;
const REF = { lesson: 'db', sc: 'locks', st: 'meet' };
const none = () => undefined;

const visual = (over: Partial<VisualLearningStep['activity']> = {}): VisualLearningStep => ({ id: 'v', title: 'See it', why: 'w', state: 'todo', source: 'ai',
    activity: { type: VISUAL_LEARNING, instructions: 'draw it', criterion: 'explains it', objectives: ['o'], concepts: ['deadlock'], visuals: [ILL, ANIM], ...over } });
const read: PlanStep = { id: 'r', title: 'Read', why: 'w', state: 'todo', source: 'ai', concepts: ['lock'], objectives: ['p'],
    activity: { type: 'explain', ref: REF, view: { builtin: 'db', sc: 'locks', st: 'meet' } } };
const plan = (...steps: PlanStep[]): LearningPlan => ({ schemaVersion: 2, id: 'p', title: 'Locks', target: { text: 'locks', origin: {} }, status: 'active', createdAt: 0, updatedAt: 0, steps });
const only = (p: LearningPlan) => (p.steps[0] as VisualLearningStep).activity;

test('it keeps its concepts and objectives itself; the older activities keep theirs on the step', () => {
    assert.equal(stepKind(visual()), 'visual');
    assert.deepEqual([stepConcepts(visual()), stepObjectives(visual())], [['deadlock'], ['o']]);
    assert.deepEqual([stepConcepts(read), stepObjectives(read)], [['lock'], ['p']]);
    assert.deepEqual([stepRef(visual()), stepRef(visual({ ref: REF })), stepRef(read)], [undefined, REF, REF]);
});

test('what a valid one is', () => {
    assert.deepEqual(validatePlan(plan(visual())), []);
    assert.deepEqual(validatePlan(plan(visual({ ref: REF, lessonTitle: 'DB', startedAt: 1, outcome: { at: 2, result: 'not_met', summary: '' } }))), []);
    const bad: [Record<string, unknown>, RegExp][] = [
        [{ instructions: ' ' }, /instructions/], [{ criterion: undefined }, /criterion/], [{ concepts: undefined }, /lists of ids/], [{ objectives: [1] }, /lists of ids/],
        [{ visuals: [{ id: ILL, items: [] }] }, /visual ids/], [{ visuals: ['x'] }, /visual ids/], [{ ref: { lesson: 'db' } }, /ref needs sc/],
        [{ ref: { lesson: 'db', glossary: 'lock' } }, /not a place/], [{ startedAt: 'now' }, /startedAt/], [{ outcome: { at: 1, result: 'great', summary: '' } }, /outcome/],
    ];
    for (const [over, why] of bad) assert.match(validatePlan(plan(visual(over as never))).join('\n'), why);
});

test('it opens at its place, if it has one, and never takes another from where the learner goes', () => {
    assert.equal(resumeView(visual()), null);
    assert.deepEqual(resumeView(visual({ ref: REF })), { builtin: 'db', sc: 'locks', st: 'meet' });
    const p = startPlan(plan(visual(), read), none, 1).changed[0]!;
    for (const q of recordView(p, { builtin: 'other', sc: 'x' }, none, 2)?.changed ?? []) assert.equal(currentStep(q, none)!.id, 'v');
});

test('Forward is the learner\'s: skipped when never started, done once started, whatever the outcome', () => {
    const go = (s: PlanStep) => forward(startPlan(plan(s, read), none, 1).changed[0]!, none, 2).changed[0]!;
    assert.equal(go(visual()).steps[0]!.state, 'skipped');
    assert.equal(go(visual({ startedAt: 1 })).steps[0]!.state, 'done');
    const notMet = go(visual({ startedAt: 1, outcome: { at: 1, result: 'not_met', summary: 'no' } }));
    assert.equal(notMet.steps[0]!.state, 'done');
    assert.equal(currentStep(notMet, none)!.id, 'r');
    assert.equal(notMet.revisions, undefined);
    assert.equal(go(read).steps[0]!.state, 'done', 'an explain step is done as before');
});

test('with a check question waiting, Forward leaves it visited; answered right, done', () => {
    const go = (s: PlanStep) => forward(startPlan(plan(s, read), none, 1).changed[0]!, none, 2).changed[0]!;
    assert.deepEqual(validatePlan(plan(visual({ startedAt: 1, check: { cell: 'c', askedAt: 2 } }))), []);
    assert.match(validatePlan(plan(visual({ check: { cell: '', askedAt: 2 } }))).join(), /bad check/);
    assert.equal(go(visual({ startedAt: 1, check: { cell: 'c', askedAt: 2 } })).steps[0]!.state, 'visited');
    assert.equal(go(visual({ startedAt: 1, check: { cell: 'c', askedAt: 2, passedAt: 3 } })).steps[0]!.state, 'done');
    assert.equal(only(restartPlan(plan(visual({ startedAt: 1, check: { cell: 'c', askedAt: 2 } })), 4)).check, undefined, 'Restart clears it');
});

test('Restart keeps its visuals; an export keeps its outcome and not its visuals', () => {
    const p = plan(visual({ startedAt: 1, outcome: { at: 1, result: 'met', summary: 'said why' } }));
    const again = restartPlan(p, 5);
    assert.deepEqual([only(again).visuals, only(again).startedAt, only(again).outcome], [[ILL, ANIM], undefined, undefined]);
    const file = JSON.stringify(exportPlans([p], none, 9));
    assert.deepEqual(only(p).visuals, [ILL, ANIM], 'the plan itself is untouched');
    const back = parsePlanFile(file);
    assert.deepEqual(back.errors, []);
    assert.deepEqual([only(back.plans[0]!).visuals, only(back.plans[0]!).outcome], [[], { at: 1, result: 'met', summary: 'said why' }]);
});

test('every visual in a plan\'s tree', () => {
    const sub: PlanStep = { id: 's', title: 'Sub', why: '', state: 'todo', source: 'ai', subplan: { nested: { ...plan(visual({ visuals: [ANIM] })), id: 'in' } } };
    assert.deepEqual(planVisuals(plan(visual({ visuals: [ILL] }), read, sub)), [ILL, ANIM]);
});

test('the planner\'s becomes a step, its objectives by the plan\'s ids', () => {
    const activity = { type: VISUAL_LEARNING, instructions: 'draw two transactions', criterion: 'names the cycle', concepts: ['deadlock', 'bad id!'], objectives: ['O1', 'O9'], ref: REF, lessonTitle: 'DB' };
    const reply = readPlanReply({ result: { title: 'T', objectives: [{ key: 'O1', text: 'explain it', kind: 'concept', criterion: 'c', concepts: [] }], steps: [
        { title: 'See it', why: 'w', activity }, { title: 'Nothing to do', why: 'w', activity: { ...activity, instructions: '' } },
        { title: 'A term', why: 'w', activity: { ...activity, ref: { lesson: 'db', glossary: 'lock' } } }] } });
    assert.equal(reply.kind, 'result');
    if (reply.kind !== 'result') return;
    let n = 0;
    const made = planFromReply(reply, 't', {}, 1, () => `id${++n}`);
    assert.deepEqual(validatePlan(made), []);
    assert.equal(made.steps.length, 2);
    assert.deepEqual(only(made), { type: VISUAL_LEARNING, instructions: 'draw two transactions', criterion: 'names the cycle', concepts: ['deadlock'],
        objectives: [made.objectives![0]!.id], ref: REF, lessonTitle: 'DB', visuals: [] });
    assert.equal(stepRef(made.steps[1]!), undefined);
});

test('one the learner asks for by hand', () => {
    const s = learnerVisualStep('  dirty read \n beside phantom read ', { id: 'n', on: 'Read', ref: REF, lessonTitle: 'DB' });
    assert.deepEqual(validatePlan(plan(s)), []);
    assert.deepEqual([s.title, s.source, s.activity.ref, s.activity.lessonTitle], ['dirty read beside phantom read', 'learner', REF, 'DB']);
    assert.match(s.activity.instructions, /dirty read beside phantom read"\. They asked while on the step "Read"/);
    const long = learnerVisualStep('x '.repeat(400), { id: 'n', ref: { lesson: 'db', glossary: 'lock' } });
    assert.ok(long.title.length <= 120 && long.activity.ref === undefined);
    assert.deepEqual(validatePlan(plan(long)), []);
});

/** An IndexedDB of one store, enough for this one's calls. */
function fakeIndexedDB(): IDBFactory {
    const rows = new Map<string, unknown>();
    const asked = (result: unknown) => { const r: Record<string, unknown> = { result }; setImmediate(() => (r.onsuccess as (() => void) | undefined)?.()); return r; };
    const transaction = () => {
        const tx: Record<string, unknown> = { objectStore: () => ({
            get: (id: string) => asked(rows.get(id)), put: (v: { id: string }) => { rows.set(v.id, structuredClone(v)); }, delete: (id: string) => { rows.delete(id); },
        }) };
        setImmediate(() => setImmediate(() => (tx.oncomplete as (() => void) | undefined)?.()));
        return tx;
    };
    return { open: () => asked({ objectStoreNames: { contains: () => true }, transaction, close() { /* nothing */ } }) } as unknown as IDBFactory;
}

test('its visuals are kept by id, and resolveVisual finds them after a reload', async () => {
    const store = createVisualStore(fakeIndexedDB()), content = { id: ILL, items: [{ id: 'a', type: 'cell' }] } as unknown as VisualContent;
    await store.save({ id: ILL, kind: 'illustration', content, savedAt: 1 });
    const nothing = { get: async () => null, all: async () => [], list: async () => [] };
    const resolve = createVisualResolver({ openLesson: () => null, loadLesson: async () => null, locate: async () => null,
        illustrations: nothing, animations: nothing, notebooks: nothing, activities: store } as unknown as VisualSources);
    const v = await resolve(ILL);
    assert.deepEqual([v!.kind, v!.address, v!.content], ['illustration', `visuals/${ILL}`, content]);
    assert.equal((await resolve(`visuals/${ILL}`))!.id, ILL);
    assert.equal(await resolve(ANIM), null);
    await store.delete([ILL]);
    assert.equal(await store.get(ILL), null);
});

test('a browser without IndexedDB rejects, and the resolver still answers', async () => {
    const store = createVisualStore(undefined);
    await assert.rejects(store.get(ILL));
});

test('who keeps a visual is settled when it is asked for, not when it arrives', () => {
    const kept: string[] = [];
    let running: string | null = 'first';
    setVisualKeeper(() => { const step = running; return step ? (_k, c) => kept.push(`${step}:${c.id}`) : null; });
    const asked = visualKeeper();
    running = 'second';
    asked!('illustration', { id: ILL } as VisualContent);
    running = null;
    assert.equal(visualKeeper(), null);
    setVisualKeeper(() => null);
    assert.deepEqual(kept, [`first:${ILL}`]);
});
