// node:test unit tests for the pure learning-plan core.
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import {
    back, breadcrumb, currentStep, enter, exportPlans, restartPlan, forward, jumpTo, leaveDeletedPlan, markComplete, MAX_PLAN_DEPTH, parsePlanFile,
    plansReferencing, progress, recordView, refToView, reopen, returnUp, startPlan,
    contentKind, isExplain, isSubplan, migratePlan, PLAN_SCHEMA_VERSION, stepKind,
    mergeImport, navigableView, planTreeIds, resumeView, validatePlan, viewShowsCurrentStep, viewMatchesRef, VIEW_DIRECTIVES,
} from './plan-core.js';
import type { ContentRef, ExplainStep, LearningPlan, PlanLookup, PlanStep, SubplanStep } from './plan-core.js';
import type { ViewState } from '/view-state.js';

const L = 'atmospheric-entry-physics';
const ORIGIN = { builtin: L, sc: 'splashdown-dynamics', st: 'terminal-velocity' };
const HERE = { builtin: L, sc: 'splashdown-dynamics', pf: 'terminal_velocity', ps: 'so-the-forces-must-balance', pp: true };

function content(id: string, ref: ContentRef): ExplainStep {
    return { id, title: id, why: `why ${id}`, activity: { type: 'explain', ref, view: refToView(ref) }, state: 'todo', source: 'ai' };
}

function plan(id: string, steps: PlanStep[], origin: ViewState = ORIGIN): LearningPlan {
    return {
        schemaVersion: PLAN_SCHEMA_VERSION, id, title: `plan ${id}`, target: { text: id, origin },
        steps, status: 'active', createdAt: 0, updatedAt: 0,
    };
}

function nested(id: string, p: LearningPlan): SubplanStep {
    return { id, title: p.title, why: 'stuck', state: 'todo', source: 'ai', subplan: { nested: p } };
}

function linked(id: string, planId: string): SubplanStep {
    return { id, title: planId, why: 'linked', state: 'todo', source: 'learner', subplan: { planId } };
}

/** The proposal's worked example: terminal velocity, with a nested and a referenced sub-plan. */
function fixture() {
    const newton = plan('newton', [
        content('n1', { lesson: L, sc: 'splashdown-dynamics', pf: 'terminal_velocity', ps: 'newton-s-second-law' }),
        content('n2', { lesson: L, sc: 'splashdown-dynamics', pf: 'terminal_velocity', ps: 'so-the-forces-must-balance' }),
    ], HERE);
    const air = plan('air', [
        content('r1', { lesson: L, sc: 'the-exponential-atmosphere', pf: 'exponential_atmosphere_derivation', ps: 'hydrostatic-equilibrium' }),
        content('r2', { lesson: L, sc: 'the-exponential-atmosphere', st: 'the-exponential-profile' }),
    ]);
    const root = plan('tv', [
        content('s1', { lesson: L, sc: 'the-forces-of-reentry', st: 'aerodynamic-drag' }),
        content('s2', { lesson: L, glossary: 'drag coefficient' }),
        linked('s3', 'air'),
        nested('s4', newton),
        content('s5', { lesson: L, sc: 'splashdown-dynamics', pf: 'terminal_velocity', ps: 'solve-for-terminal-velocity' }),
    ]);
    const saved = new Map<string, LearningPlan>([[root.id, root], [air.id, air]]);
    const lookup: PlanLookup = (id) => saved.get(id);
    /** Apply a result's changes to the saved set, as the store would. */
    const save = (r: { changed: LearningPlan[] }) => { for (const p of r.changed) saved.set(p.id, p); return saved.get('tv')!; };
    return { root, air, saved, lookup, save };
}

const step = (p: LearningPlan, id: string) => p.steps.find((s) => s.id === id)!;
const view = (p: LearningPlan, id: string) => (step(p, id) as ExplainStep).activity.view;
const nestedPlan = (p: LearningPlan, id: string) => ((step(p, id) as SubplanStep).subplan as { nested: LearningPlan }).nested;

// ----- refs -----

test('refToView builds the deep link; a proof step opens the proof panel', () => {
    assert.deepEqual(refToView({ lesson: L, sc: 'a', st: 'b' }), { builtin: L, sc: 'a', st: 'b' });
    assert.deepEqual(refToView({ lesson: L, sc: 'a', pf: 'p', ps: 'q' }), { builtin: L, sc: 'a', pf: 'p', pp: true, panel: 'chat', ps: 'q' });
    assert.deepEqual(refToView({ lesson: L, glossary: 'g' }), { builtin: L });
});

test('viewMatchesRef: every id the ref names must match; unnamed ones are free', () => {
    const ref = { lesson: L, sc: 'a', st: 'b' };
    assert.equal(viewMatchesRef({ builtin: L, sc: 'a', st: 'b', cam: { position: [1, 2, 3], target: [0, 0, 0] } }, ref), true);
    assert.equal(viewMatchesRef({ builtin: L, sc: 'a', st: 'c' }, ref), false);
    assert.equal(viewMatchesRef({ builtin: 'other', sc: 'a', st: 'b' }, ref), false);
    assert.equal(viewMatchesRef({ builtin: L, sc: 'a', st: 'z' }, { lesson: L, sc: 'a' }), true);
    assert.equal(viewMatchesRef(null, ref), false);
});

// ----- walking one plan -----

test('startPlan begins at the first unfinished step and remembers where the learner was', () => {
    const { root, lookup } = fixture();
    const r = startPlan(root, lookup, 5, HERE);
    const p = r.changed[0]!;
    assert.deepEqual(p.nav!.frames, [{ planId: 'tv', stepId: 's1', cameFrom: HERE }]);
    assert.equal(step(p, 's1').state, 'visited');
    assert.deepEqual(r.go, view(root, 's1'));
    assert.equal(root.nav, undefined, 'the input is never mutated');
});

test('startPlan on a plan already being walked resumes without changing anything', () => {
    const { root, lookup, save } = fixture();
    let p = save(startPlan(root, lookup, 1));
    p = save(forward(p, lookup, 2));
    const r = startPlan(p, lookup, 3);
    assert.deepEqual(r.changed, []);
    assert.deepEqual(r.go, view(root, 's2'));
});

test('forward marks the step done and moves on; back moves without touching state', () => {
    const { root, lookup, save } = fixture();
    let p = save(startPlan(root, lookup, 1));
    const f = forward(p, lookup, 2);
    p = save(f);
    assert.equal(step(p, 's1').state, 'done');
    assert.equal(step(p, 's2').state, 'visited');
    assert.equal(p.nav!.frames[0]!.stepId, 's2');
    assert.deepEqual(f.go, view(root, 's2'));

    const b = back(p, lookup, 3);
    p = save(b);
    assert.equal(p.nav!.frames[0]!.stepId, 's1');
    assert.equal(step(p, 's1').state, 'done', 'back does not undo');
    assert.equal(step(p, 's2').state, 'visited');
    assert.match(back(p, lookup, 4).error!, /first step/);
});

test('an explanation with a check question is done by answering it, not by Forward', () => {
    const { root, lookup, save } = fixture();
    let p = save(startPlan(root, lookup, 1));
    const s1 = step(p, 's1') as ExplainStep;
    s1.activity.check = { cell: 'c1', askedAt: 1 };
    assert.deepEqual(validatePlan(p), []);
    p = save(forward(p, lookup, 2));
    assert.equal(step(p, 's1').state, 'visited', 'its check is still waiting');
    assert.equal(p.nav!.frames[0]!.stepId, 's2', 'Forward still moves on');
    (step(p, 's1') as ExplainStep).activity.check!.passedAt = 3;
    p = save(back(p, lookup, 4));
    p = save(forward(p, lookup, 5));
    assert.equal(step(p, 's1').state, 'done', 'answered: done');
    (step(p, 's1') as ExplainStep).activity.check = { cell: '', askedAt: 1 };
    assert.match(validatePlan(p).join(), /bad check/);
});

test('forward onto a sub-plan step goes nowhere until the learner enters it', () => {
    const { root, lookup, save } = fixture();
    let p = save(startPlan(root, lookup, 1));
    p = save(jumpTo(p, lookup, 's2', 2));
    const r = forward(p, lookup, 3);
    assert.equal(r.go, null);
    assert.equal(save(r).nav!.frames[0]!.stepId, 's3');
});

test('forward on the outermost last step reports finished; the learner marks it complete', () => {
    const { root, lookup, save } = fixture();
    let p = save(startPlan(root, lookup, 1));
    p = save(jumpTo(p, lookup, 's5', 2));
    const r = forward(p, lookup, 3);
    assert.equal(r.finished, true);
    assert.equal(r.go, null);
    p = save(r);
    assert.equal(p.status, 'active', 'completing is the learner\'s call');
    const c = markComplete(p, 4);
    assert.equal(c.status, 'complete');
    assert.equal(c.completedAt, 4);
    assert.equal(c.nav, undefined);
    assert.equal(step(c, 's5').state, 'done', 'step states are kept as history');
    assert.equal(reopen(c, 5).status, 'active');
});

// ----- sub-plans -----

test('enter pushes a frame that remembers where the learner came from', () => {
    const { root, lookup, save } = fixture();
    let p = save(startPlan(root, lookup, 1));
    p = save(jumpTo(p, lookup, 's4', 2));
    const r = enter(p, lookup, HERE, 3);
    p = save(r);
    assert.deepEqual(p.nav!.frames.map((f) => [f.planId, f.stepId]), [['tv', 's4'], ['newton', 'n1']]);
    assert.deepEqual(p.nav!.frames[1]!.cameFrom, HERE);
    assert.equal(step(p, 's4').state, 'visited');
    assert.equal(step(nestedPlan(p, 's4'), 'n1').state, 'visited');
    assert.deepEqual(r.go, view(nestedPlan(root, 's4'), 'n1'));
    assert.deepEqual(r.changed.map((x) => x.id), ['tv'], 'a nested plan is saved as part of its parent');
});

test('return leaves a sub-plan without completing anything and lands where it was entered', () => {
    const { root, lookup, save } = fixture();
    let p = save(startPlan(root, lookup, 1));
    p = save(jumpTo(p, lookup, 's4', 2));
    p = save(enter(p, lookup, HERE, 3));
    const r = returnUp(p, lookup, 4);
    p = save(r);
    assert.deepEqual(r.go, HERE);
    assert.deepEqual(p.nav!.frames.map((f) => f.stepId), ['s4']);
    assert.equal(nestedPlan(p, 's4').status, 'active');
    assert.equal(step(p, 's4').state, 'visited', 'the sub-plan step is not done');
});

test('return from the outermost plan ends the walk; the plan stays resumable', () => {
    const { root, lookup, save } = fixture();
    let p = save(startPlan(root, lookup, 1, HERE));
    const r = returnUp(p, lookup, 2);
    p = save(r);
    assert.deepEqual(r.go, HERE);
    assert.equal(p.nav, undefined);
    assert.equal(p.status, 'active');
    assert.equal(step(p, 's1').state, 'visited');
});

test('finishing a sub-plan completes it, marks its step done, and lands where it was entered', () => {
    const { root, lookup, save } = fixture();
    let p = save(startPlan(root, lookup, 1));
    p = save(jumpTo(p, lookup, 's4', 2));
    p = save(enter(p, lookup, HERE, 3));
    p = save(forward(p, lookup, 4));             // n1 -> n2
    const r = forward(p, lookup, 5);             // n2 is last
    p = save(r);
    assert.deepEqual(r.go, HERE);
    assert.deepEqual(p.nav!.frames.map((f) => f.stepId), ['s4'], 'parked on the sub-plan step');
    assert.equal(step(p, 's4').state, 'done');
    assert.equal(nestedPlan(p, 's4').status, 'complete');
    assert.equal(nestedPlan(p, 's4').completedAt, 5);
});

test('a referenced plan keeps its own progress, shared with every plan that links it', () => {
    const { root, lookup, save, saved } = fixture();
    let p = save(startPlan(root, lookup, 1));
    p = save(jumpTo(p, lookup, 's3', 2));
    const e = enter(p, lookup, ORIGIN, 3);
    assert.deepEqual(e.changed.map((x) => x.id).sort(), ['air', 'tv']);
    p = save(e);
    p = save(forward(p, lookup, 4));             // r1 done, lands on r2
    assert.equal(step(saved.get('air')!, 'r1').state, 'done', 'written to the referenced record');
    assert.ok(isSubplan(step(p, 's3')));
    assert.equal(progress(saved.get('air')!, lookup).fraction, 0.5);
    // Another plan linking the same one sees the same progress.
    const other = plan('other', [linked('o1', 'air')]);
    assert.equal(progress(other, lookup).fraction, 0.5);
});

test('entering a plan already open further up is refused (no cycles)', () => {
    const { root, lookup, save, saved } = fixture();
    saved.set('air', { ...saved.get('air')!, steps: [...saved.get('air')!.steps, linked('r3', 'tv')] });
    let p = save(startPlan(root, lookup, 1));
    p = save(jumpTo(p, lookup, 's3', 2));
    p = save(enter(p, lookup, ORIGIN, 3));
    p = save(jumpTo(p, lookup, 'r3', 4));
    const r = enter(p, lookup, ORIGIN, 5);
    assert.match(r.error!, /already open/);
    assert.deepEqual(r.changed, []);
});

test('nesting deeper than MAX_PLAN_DEPTH is refused', () => {
    let inner = plan('d0', [content('x', { lesson: L, sc: 'a' })]);
    for (let d = 1; d <= MAX_PLAN_DEPTH; d++) inner = plan(`d${d}`, [nested(`k${d}`, inner)]);
    const lookup: PlanLookup = () => undefined;
    let p = startPlan(inner, lookup, 1).changed[0]!;
    for (let d = 1; d < MAX_PLAN_DEPTH; d++) p = enter(p, lookup, ORIGIN, 2).changed[0]!;
    assert.equal(p.nav!.frames.length, MAX_PLAN_DEPTH);
    assert.match(enter(p, lookup, ORIGIN, 3).error!, /at most/);
});

test('a deleted referenced plan cannot be entered', () => {
    const { root, lookup, save, saved } = fixture();
    let p = save(startPlan(root, lookup, 1));
    p = save(jumpTo(p, lookup, 's3', 2));
    saved.delete('air');
    assert.match(enter(p, lookup, ORIGIN, 3).error!, /deleted/);
});

test('changes two levels down are saved on the outermost record', () => {
    const deep = plan('deep', [content('z', { lesson: L, sc: 'q' })]);
    const mid = plan('mid', [nested('m1', deep)]);
    const top = plan('top', [nested('t1', mid)]);
    const lookup: PlanLookup = () => undefined;
    let p = startPlan(top, lookup, 1).changed[0]!;
    p = enter(p, lookup, ORIGIN, 2).changed[0]!;
    const r = enter(p, lookup, ORIGIN, 3);
    assert.deepEqual(r.changed.map((x) => x.id), ['top']);
    assert.deepEqual(breadcrumb(r.changed[0]!, lookup).map((c) => c.planId), ['top', 'mid', 'deep']);
});

// ----- where the learner is -----

test('recordView remembers where the learner is on the current step; resuming lands there', () => {
    const { root, lookup, save } = fixture();
    let p = save(startPlan(root, lookup, 1));
    const there = { ...view(root, 's1'), cam: { position: [4, 5, 6] as [number, number, number], target: [0, 0, 0] as [number, number, number] } };
    const r = recordView(p, lookup, there, 2);
    assert.equal(r.onStep, true);
    p = save(r);
    assert.deepEqual((step(p, 's1') as ExplainStep).activity.lastView, there);
    p = save(forward(p, lookup, 3));
    assert.deepEqual(back(p, lookup, 4).go, there);
});

test('wandering off the current step changes nothing', () => {
    const { root, lookup, save } = fixture();
    const p = save(startPlan(root, lookup, 1));
    const r = recordView(p, lookup, { builtin: 'eigenvalues', sc: 'x' }, 2);
    assert.equal(r.onStep, false);
    assert.deepEqual(r.changed, []);
});

test('reaching another plan step some other way moves the plan there', () => {
    const { root, lookup, save } = fixture();
    let p = save(startPlan(root, lookup, 1));
    // The learner opens s5's proof step from the proof panel, not the plan.
    const r = recordView(p, lookup, { ...view(root, 's5'), panel: 'chat' }, 2);
    assert.equal(r.onStep, true);
    assert.equal(r.moved, true);
    p = save(r);
    assert.equal(p.nav!.frames[0]!.stepId, 's5');
    assert.equal(step(p, 's5').state, 'visited');
    assert.equal(step(p, 's1').state, 'visited', 'the step left behind is not completed');
});

test('the most specific matching step wins, a proof step over its scene step', () => {
    const scene = content('sc', { lesson: L, sc: 'splashdown-dynamics' });
    const proof = content('pr', { lesson: L, sc: 'splashdown-dynamics', pf: 'terminal_velocity', ps: 'solve' });
    const first = content('x', { lesson: L, sc: 'elsewhere' });
    const lookup: PlanLookup = () => undefined;
    const p = startPlan(plan('m', [first, scene, proof]), lookup, 1).changed[0]!;
    // The proof on screen (panel open, Chat showing): the proof step is the most specific match.
    const r = recordView(p, lookup, { builtin: L, sc: 'splashdown-dynamics', st: 'any', pf: 'terminal_velocity', ps: 'solve', pp: true, panel: 'chat' }, 2);
    assert.equal(r.changed[0]!.nav!.frames[0]!.stepId, 'pr');
});

test('reaching a parent plan\'s step leaves the sub-plan without completing it', () => {
    const { root, lookup, save } = fixture();
    let p = save(startPlan(root, lookup, 1));
    p = save(jumpTo(p, lookup, 's4', 2));
    p = save(enter(p, lookup, HERE, 3));
    const r = recordView(p, lookup, view(root, 's1'), 4);
    assert.equal(r.moved, true);
    p = save(r);
    assert.deepEqual(p.nav!.frames.map((f) => [f.planId, f.stepId]), [['tv', 's1']]);
    assert.equal(nestedPlan(p, 's4').status, 'active');
    assert.equal(step(p, 's4').state, 'visited');
});

test('inside a sub-plan, its own matching step beats the same place in the parent', () => {
    const { root, lookup, save } = fixture();
    let p = save(startPlan(root, lookup, 1));
    p = save(jumpTo(p, lookup, 's4', 2));
    p = save(enter(p, lookup, HERE, 3));
    // n2's location: the sub-plan's own step wins and its frame stays open.
    const r = recordView(p, lookup, view(nestedPlan(root, 's4'), 'n2'), 4);
    assert.equal(r.moved, true);
    p = save(r);
    assert.deepEqual(p.nav!.frames.map((f) => f.stepId), ['s4', 'n2']);
});

test('glossary steps never capture a view, and sub-plans are not entered for the learner', () => {
    const { root, lookup, save } = fixture();
    let p = save(startPlan(root, lookup, 1));
    p = save(jumpTo(p, lookup, 's2', 2));        // glossary step: ref names only the lesson
    const r = recordView(p, lookup, { builtin: L, sc: 'somewhere-else' }, 3);
    assert.equal(r.onStep, false);
    assert.deepEqual(r.changed, []);
    // n1 lives in a nested sub-plan that isn't entered: no match from the outer level.
    const r2 = recordView(p, lookup, view(nestedPlan(root, 's4'), 'n1'), 4);
    assert.equal(r2.moved, false);
});

test('breadcrumb and currentStep follow the frame stack', () => {
    const { root, lookup, save } = fixture();
    let p = save(startPlan(root, lookup, 1));
    p = save(jumpTo(p, lookup, 's4', 2));
    p = save(enter(p, lookup, HERE, 3));
    assert.deepEqual(breadcrumb(p, lookup).map((c) => [c.title, c.stepNumber, c.stepCount]),
        [['plan tv', 4, 5], ['plan newton', 1, 2]]);
    assert.equal(currentStep(p, lookup)!.id, 'n1');
    assert.equal(currentStep(root, lookup), null);
});

test('restartPlan resets progress, nested sub-plans too, but not linked plans', () => {
    const { root, lookup, save, saved } = fixture();
    let p = save(startPlan(root, lookup, 1));
    p = save(recordView(p, lookup, { ...view(root, 's1'), cv: 'iso' }, 2));
    p = save(forward(p, lookup, 3));
    p = save(jumpTo(p, lookup, 's3', 4));
    p = save(enter(p, lookup, ORIGIN, 5));
    p = save(forward(p, lookup, 6));              // linked air plan: r1 done
    p = save(returnUp(p, lookup, 7));
    p = save(jumpTo(p, lookup, 's4', 8));
    p = save(enter(p, lookup, HERE, 9));
    p = save(forward(p, lookup, 10));             // nested n1 done
    p = markComplete(p, 11);
    const r = restartPlan(p, 12);
    assert.equal(r.status, 'active');
    assert.equal(r.completedAt, undefined);
    assert.equal(r.nav, undefined);
    assert.ok(r.steps.every((s) => s.state === 'todo'));
    assert.equal((step(r, 's1') as ExplainStep).activity.lastView, undefined);
    assert.ok(nestedPlan(r, 's4').steps.every((s) => s.state === 'todo'));
    assert.equal(step(saved.get('air')!, 'r1').state, 'done', 'the linked plan keeps its own progress');
    assert.equal(progress(r, lookup).done, 0.5, 'which still counts toward this plan');
    assert.equal(step(p, 's1').state, 'done', 'the input is never mutated');
});

// ----- progress -----

test('progress rolls sub-plans up by their own fraction', () => {
    const { root, lookup, save } = fixture();
    let p = save(startPlan(root, lookup, 1));
    p = save(forward(p, lookup, 2));             // s1 done
    p = save(jumpTo(p, lookup, 's4', 3));
    p = save(enter(p, lookup, HERE, 4));
    p = save(forward(p, lookup, 5));             // n1 done: newton 1/2
    const pr = progress(p, lookup);
    assert.equal(pr.total, 5);
    assert.equal(pr.done, 1.5);
    assert.equal(progress(markComplete(p, 6), lookup).fraction, 1);
});

test('progress survives a cycle between referenced plans', () => {
    const a = plan('a', [linked('a1', 'b')]);
    const b = plan('b', [linked('b1', 'a'), { ...content('b2', { lesson: L }), state: 'done' }]);
    const lookup: PlanLookup = (id) => ({ a, b } as Record<string, LearningPlan>)[id];
    assert.equal(progress(a, lookup).fraction, 0.5);
});

test('a finished sub-plan step follows its plan: reopened shows its fraction, deleted counts 0', () => {
    const half = { ...plan('half', [{ ...content('h1', { lesson: L, sc: 'a' }), state: 'done' as const },
        content('h2', { lesson: L, sc: 'b' })]) };
    const holder = (state: 'done' | 'skipped') => plan('p', [{ ...linked('l', 'half'), state }]);
    const lookup: PlanLookup = (id) => (id === 'half' ? half : undefined);
    assert.equal(progress(holder('done'), lookup).fraction, 0.5, 'a reopened plan is half done, not whole');
    assert.equal(progress(holder('done'), () => undefined).fraction, 0, 'a deleted plan counts 0');
    assert.equal(progress(holder('skipped'), lookup).fraction, 1, 'skipped still counts as dealt with');
});

// ----- lifecycle and validation -----

test('plansReferencing finds plans that link a plan, including inside nested ones', () => {
    const a = plan('a', [linked('x', 'target')]);
    const b = plan('b', [nested('y', plan('inner', [linked('z', 'target')]))]);
    const c = plan('c', [content('w', { lesson: L })]);
    assert.deepEqual(plansReferencing([a, b, c], 'target').map((p) => p.id), ['a', 'b']);
});

test('validatePlan accepts the fixture and reports broken plans', () => {
    const { root } = fixture();
    assert.deepEqual(validatePlan(root), []);
    const bad = JSON.parse(JSON.stringify(root));
    bad.steps[1].id = 's1';
    bad.steps[0].activity.type = 'mystery';
    bad.steps[3].subplan.nested.schemaVersion = 9;
    delete bad.steps[2].subplan.planId;
    assert.deepEqual(validatePlan(bad), [
        'plan.steps[0]: unknown activity type "mystery"',
        'plan.steps[1]: duplicate id "s1"',
        'plan.steps[2]: sub-plan has neither nested plan nor planId',
        'plan.steps[3].subplan.nested: unsupported schemaVersion 9',
    ]);
    assert.deepEqual(validatePlan(null), ['plan: not an object']);
});

// ----- export / import -----

test('export carries referenced plans (transitively) and drops walks; import round-trips', () => {
    const { root, lookup, save, saved } = fixture();
    const extra = plan('extra', [content('e1', { lesson: L, sc: 'the-forces-of-reentry', st: 'aerodynamic-drag' })]);
    saved.set('extra', extra);
    saved.set('air', { ...saved.get('air')!, steps: [...saved.get('air')!.steps, linked('r3', 'extra')] });
    const walked = save(startPlan(root, lookup, 1));
    const file = exportPlans([walked], lookup, 99);
    assert.deepEqual(file.plans.map((p) => p.id), ['tv', 'air', 'extra']);
    assert.equal(file.plans[0]!.nav, undefined);
    assert.ok(walked.nav, 'the saved plan keeps its walk');
    const back = parsePlanFile(JSON.stringify(file));
    assert.deepEqual(back.errors, []);
    assert.deepEqual(back.plans, file.plans);
});

test('parsePlanFile rejects foreign files and reports invalid plans', () => {
    assert.deepEqual(parsePlanFile('nope').errors, ['not a JSON file']);
    assert.deepEqual(parsePlanFile('{"plans": []}').errors, ['not an AlgeBench learning-plans file']);
    const { root } = fixture();
    const r = parsePlanFile(JSON.stringify({ format: 'algebench-learning-plans', version: 1, exportedAt: 0, plans: [root, { id: 'x' }] }));
    assert.deepEqual(r.plans.map((p) => p.id), ['tv']);
    assert.ok(r.errors.length > 0 && r.errors.every((e) => e.startsWith('plans[1]')));
});

// ----- malformed and stale positions -----

test('validatePlan rejects a malformed saved position and non-object views', () => {
    const { root } = fixture();
    const bad = JSON.parse(JSON.stringify(root));
    bad.nav = { frames: [{ planId: 'someone-else', stepId: 's1', cameFrom: ORIGIN }, { planId: 'x' }] };
    bad.steps[0].activity.view = 'not a view';
    bad.steps[4].activity.lastView = 42;
    const errs = validatePlan(bad);
    assert.ok(errs.includes('plan.steps[0]: missing view'));
    assert.ok(errs.includes('plan.steps[4]: bad lastView'));
    assert.ok(errs.includes('plan.nav.frames[1]: needs planId, stepId and a cameFrom view'));
    assert.ok(errs.includes('plan.nav.frames[0]: must be this plan, on one of its steps'));
    assert.deepEqual(validatePlan({ ...root, nav: { frames: [] } }), ['plan.nav: frames is not a non-empty list']);
});

test('validatePlan reports, not throws, a primitive sub-plan', () => {
    const { root } = fixture();
    const bad = JSON.parse(JSON.stringify(root));
    bad.steps[2].subplan = 'bad';
    assert.deepEqual(validatePlan(bad), ['plan.steps[2]: sub-plan has neither nested plan nor planId']);
    const r = parsePlanFile(JSON.stringify({ format: 'algebench-learning-plans', version: 1, exportedAt: 0, plans: [bad] }));
    assert.deepEqual(r.plans, []);
    assert.deepEqual(r.errors, ['plans[0].steps[2]: sub-plan has neither nested plan nor planId']);
});

test('validatePlan rejects a saved position that is too deep or revisits a plan', () => {
    const { root } = fixture();
    const frame = (planId: string) => ({ planId, stepId: 's1', cameFrom: ORIGIN });
    const deep = { ...root, nav: { frames: [frame('tv'), frame('a'), frame('b'), frame('c'), frame('d')] } };
    assert.deepEqual(validatePlan(deep), [`plan.nav: deeper than ${MAX_PLAN_DEPTH} frames`]);
    const cyclic = { ...root, nav: { frames: [frame('tv'), frame('air'), frame('tv')] } };
    assert.deepEqual(validatePlan(cyclic), ['plan.nav.frames[2]: plan "tv" is already on the stack']);
});

test('parsePlanFile rejects a nested plan whose id another plan in the file already has', () => {
    const { root } = fixture();
    const n = root.steps.find((st): st is SubplanStep => isSubplan(st) && 'nested' in st.subplan)!;
    const nestedId = (n.subplan as { nested: LearningPlan }).nested.id;
    const other = plan(nestedId === 'x' ? 'y' : 'other', [nested('k', plan(nestedId, [content('c', { lesson: L, sc: 'a' })]))]);
    const r = parsePlanFile(JSON.stringify({ format: 'algebench-learning-plans', version: 1, exportedAt: 0, plans: [root, other] }));
    assert.deepEqual(r.plans.map((p) => p.id), [root.id]);
    assert.deepEqual(r.errors, [`plans[1]: nested plan id "${nestedId}" already used in this file`]);
});

test('parsePlanFile keeps the first of two plans with the same id', () => {
    const { root } = fixture();
    const twin = { ...root, title: 'imposter' };
    const r = parsePlanFile(JSON.stringify({ format: 'algebench-learning-plans', version: 1, exportedAt: 0, plans: [root, twin] }));
    assert.deepEqual(r.plans.map((p) => p.title), [root.title]);
    assert.deepEqual(r.errors, ['plans[1]: duplicate id "tv"']);
});

test('validatePlan requires numeric timestamps', () => {
    const { root } = fixture();
    const { updatedAt: _u, ...noUpdated } = root;
    assert.deepEqual(validatePlan(noUpdated), ['plan: createdAt and updatedAt must be numbers']);
    assert.deepEqual(validatePlan({ ...root, createdAt: 'yesterday' }), ['plan: createdAt and updatedAt must be numbers']);
    assert.deepEqual(validatePlan({ ...root, completedAt: null }), ['plan: bad completedAt']);
    assert.deepEqual(validatePlan({ ...root, completedAt: 5 }), []);
});

test('validatePlan rejects a stored view that is not at its step\'s ref', () => {
    const { root } = fixture();
    const bad = JSON.parse(JSON.stringify(root));
    const i = bad.steps.findIndex((st: PlanStep) => isExplain(st));
    bad.steps[i].activity.view = { builtin: 'some-other-lesson' };
    bad.steps[i].activity.lastView = { ...bad.steps[i].activity.view };
    assert.deepEqual(validatePlan(bad), [
        `plan.steps[${i}]: view is not at its ref`,
        `plan.steps[${i}]: lastView is not at its ref`,
    ]);
});

test('export drops walks from nested plans too, and import checks the file version', () => {
    const { root, lookup } = fixture();
    const withWalks = JSON.parse(JSON.stringify(root));
    const n = withWalks.steps.find((st: PlanStep) => isSubplan(st) && 'nested' in st.subplan);
    n.subplan.nested.nav = { frames: [{ planId: n.subplan.nested.id, stepId: n.subplan.nested.steps[0].id, cameFrom: ORIGIN }] };
    const file = exportPlans([withWalks], lookup, 1);
    assert.ok(!JSON.stringify(file).includes('"nav"'), 'no walk anywhere in the export');
    assert.deepEqual(parsePlanFile(JSON.stringify({ ...file, version: 2 })),
        { plans: [], errors: ['unsupported file version 2'] });
});

test('validatePlan requires the ref ids its most specific id needs', () => {
    const { root } = fixture();
    const bad = JSON.parse(JSON.stringify(root));
    const i = bad.steps.findIndex((st: PlanStep) => stepKind(st) === 'glossary');
    const ps = bad.steps.findIndex((st: PlanStep) => stepKind(st) === 'proofStep');
    delete bad.steps[i].activity.ref.glossary;
    bad.steps[ps].activity.ref = { lesson: L, ps: 'x' };
    bad.steps[ps].activity.view = { builtin: L, ps: 'x' };
    assert.deepEqual(validatePlan(bad).sort(), [
        `plan.steps[${i}]: a scene ref needs sc`, `plan.steps[${ps}]: a proofStep ref needs pf`,
    ].sort());
});

test('side-effecting deep-link directives never leave the navigator, and are stripped on import', () => {
    const { root, lookup } = fixture();
    const armed = JSON.parse(JSON.stringify(root));
    const directives = { aa: 'explain everything', fax: 'x^2', pa: 'd/anim', pas: 2, scene: '/tmp/x.json' };
    for (const st of armed.steps) if (isExplain(st)) { Object.assign(st.activity.view, directives); }
    Object.assign(armed.target.origin, directives);
    const first = startPlan(armed, lookup, 1);
    assert.ok(first.go, 'the plan starts');
    for (const k of VIEW_DIRECTIVES) assert.equal(k in first.go!, false, `go has no ${k}`);
    const back = returnUp(first.changed[0]!, lookup, 2);   // lands on the (armed) origin
    for (const k of VIEW_DIRECTIVES) assert.equal(k in back.go!, false, `return has no ${k}`);

    const r = parsePlanFile(JSON.stringify({ format: 'algebench-learning-plans', version: 1, exportedAt: 0, plans: [armed] }));
    assert.deepEqual(r.errors, []);
    const text = JSON.stringify(r.plans);
    for (const k of VIEW_DIRECTIVES) assert.ok(!text.includes(`"${k}":`), `imported plan has no ${k}`);
});

test('every navigator move stamps the root, even inside a linked plan', () => {
    const { root, lookup, save } = fixture();
    let p = save(startPlan(root, lookup, 1));
    p = save(jumpTo(p, lookup, 's3', 2));
    const r = enter(p, lookup, ORIGIN, 3);   // into the linked 'air' plan
    p = save(r);
    const moved = forward(p, lookup, 7);
    const saved = moved.changed.find((q) => q.id === root.id)!;
    assert.equal(saved.updatedAt, 7, 'the root, which holds the frame stack, is stamped');
});

test('validatePlan requires step titles, reasons, a known source, and non-empty ids', () => {
    const { root } = fixture();
    const bad = JSON.parse(JSON.stringify(root));
    delete bad.steps[0].why;
    bad.steps[1].source = 'someone';
    const li = bad.steps.findIndex((st: PlanStep) => isSubplan(st) && 'planId' in st.subplan);
    bad.steps[li].subplan.planId = '';
    const errs = validatePlan(bad);
    assert.ok(errs.includes('plan.steps[0]: needs a title and a why'));
    assert.ok(errs.includes('plan.steps[1]: bad source'));
    assert.ok(errs.includes(`plan.steps[${li}]: sub-plan has neither nested plan nor planId`));
    const frames = [{ planId: 'tv', stepId: 's1', cameFrom: ORIGIN }, { planId: '', stepId: 'x', cameFrom: ORIGIN }];
    assert.ok(validatePlan({ ...root, nav: { frames } }).includes('plan.nav.frames[1]: needs planId, stepId and a cameFrom view'));
});

test('finishing a sub-plan clears its own walk, and a complete plan with a walk is invalid', () => {
    const { root, lookup, save, saved } = fixture();
    // 'air' was once walked on its own, so it carries a saved position.
    const airWalked = startPlan(saved.get('air')!, lookup, 1).changed.find((q) => q.id === 'air')!;
    saved.set('air', airWalked);
    assert.ok(airWalked.nav);
    let p = save(startPlan(root, lookup, 2));
    p = save(jumpTo(p, lookup, 's3', 3));
    p = save(enter(p, lookup, ORIGIN, 4));    // into 'air'
    let r = forward(p, lookup, 5);
    while (!r.changed.some((q) => q.id === 'air' && q.status === 'complete')) {
        assert.ok(!r.error, r.error);
        p = save(r);
        r = forward(p, lookup, 6);
    }
    const air = r.changed.find((q) => q.id === 'air')!;
    assert.equal(air.nav, undefined, 'a complete plan is not being walked');
    assert.deepEqual(validatePlan(air), []);
    assert.ok(validatePlan({ ...airWalked, status: 'complete', completedAt: 1 })
        .includes('plan: a complete plan is not being walked, but has a saved position'));
});

test('validatePlan reports a cyclic or absurdly deep plan instead of overflowing', () => {
    const { root } = fixture();
    const cyclic = JSON.parse(JSON.stringify(root));
    const n = cyclic.steps.findIndex((st: PlanStep) => isSubplan(st) && 'nested' in st.subplan);
    cyclic.steps[n].subplan.nested = cyclic;   // what a structured-clone record can hold
    assert.ok(validatePlan(cyclic).includes(`plan.steps[${n}].subplan.nested: a plan that contains itself`));

    // A cycle outside the nested plans: a view that refers to itself.
    const viewCycle = JSON.parse(JSON.stringify(root));
    const i = viewCycle.steps.findIndex((st: PlanStep) => isExplain(st));
    viewCycle.steps[i].activity.view.self = viewCycle.steps[i].activity.view;
    assert.deepEqual(validatePlan(viewCycle), ['plan: not a JSON document (it contains a cycle)']);
    const origin = JSON.parse(JSON.stringify(root));
    origin.target.origin.loop = origin.target;
    assert.deepEqual(validatePlan(origin), ['plan: not a JSON document (it contains a cycle)']);

    let deep = plan('d0', [content('x', { lesson: L, sc: 'a' })]);
    for (let d = 1; d <= 40; d++) deep = plan(`d${d}`, [nested(`k${d}`, deep)]);
    const errs = validatePlan(deep);
    assert.equal(errs.length, 1);
    assert.match(errs[0]!, /nested more than 32 deep$/);
});

test('ref location ids must be plain ids, so an accepted import is one the store accepts', () => {
    const { root } = fixture();
    const bad = JSON.parse(JSON.stringify(root));
    const i = bad.steps.findIndex((st: PlanStep) => stepKind(st) === 'step');
    bad.steps[i].activity.ref.sc = 'my scene';
    bad.steps[i].activity.view = refToView(bad.steps[i].activity.ref);
    assert.ok(validatePlan(bad).includes(`plan.steps[${i}]: ref sc not a plain id`));
    const r = parsePlanFile(JSON.stringify({ format: 'algebench-learning-plans', version: 1, exportedAt: 0, plans: [bad] }));
    assert.deepEqual(r.plans, []);
    // Everything parsePlanFile does accept validates again as the store will see it.
    const ok = parsePlanFile(JSON.stringify(exportPlans([root], fixture().lookup, 1)));
    for (const p of ok.plans) assert.deepEqual(validatePlan(p), []);
});

test('an empty sub-plan counts by its step; finishing a sub-plan keeps a skip a skip', () => {
    const empty = plan('empty', []);
    const p = plan('p', [{ ...nested('e', empty), state: 'done' }]);
    assert.equal(progress(p, () => undefined).fraction, 1, 'forwarded past an empty sub-plan: done');

    const { root, lookup, save, saved } = fixture();
    let q = save(startPlan(root, lookup, 1));
    q = save(jumpTo(q, lookup, 's3', 2));
    const s3 = q.steps.find((st) => st.id === 's3')!;
    s3.state = 'skipped';
    q = save(enter(q, lookup, ORIGIN, 3));
    let r = forward(q, lookup, 4);
    while (!r.changed.some((x) => x.id === 'air' && x.status === 'complete')) { q = save(r); r = forward(q, lookup, 5); }
    const holder = save(r).steps.find((st) => st.id === 's3')!;
    assert.equal(holder.state, 'skipped');
    assert.ok(saved.get('air')!.status === 'complete');
});

test('navigableView keeps draft lesson ids and drops prototype-named sliders', () => {
    assert.equal(navigableView({ builtin: 'draft/chart-demo', sc: 'a' }).builtin, 'draft/chart-demo');
    for (const bad of ['../etc', 'draft//x', '/abs', 'a/.hidden', 'a b']) {
        assert.equal(navigableView({ builtin: bad }).builtin, undefined, bad);
    }
    const sliders = JSON.parse('{"__proto__": 1, "constructor": 2, "toString": 3, "k": 4}');
    assert.deepEqual(navigableView({ builtin: L, sliders }).sliders, { k: 4 });
    // A draft lesson's step validates like any other.
    const draft = plan('d', [content('x', { lesson: 'draft/chart-demo', sc: 'a' })]);
    assert.deepEqual(validatePlan(draft), []);
});

test('holes in sparse arrays are reported or dropped, not skipped', () => {
    const { root } = fixture();
    const sparse = { ...root, steps: [...root.steps] };
    delete (sparse.steps as unknown[])[1];   // a hole, as structured clone can store
    assert.ok(validatePlan(sparse).includes('plan.steps[1]: missing id'));

    const hole = [1, 2, 3] as [number, number, number];
    delete (hole as unknown[])[1];
    const v = navigableView({ builtin: L, cam: { position: hole, target: [0, 0, 0] } });
    assert.equal(v.cam, undefined, 'a camera vector with a hole is not finite');
});

test('a sub-plan is nested or linked, never both; an orthographic scale must be positive', () => {
    const { root } = fixture();
    const bad = JSON.parse(JSON.stringify(root));
    const n = bad.steps.findIndex((st: PlanStep) => isSubplan(st) && 'nested' in st.subplan);
    bad.steps[n].subplan.planId = 'air';
    assert.ok(validatePlan(bad).includes(`plan.steps[${n}]: sub-plan has both a nested plan and a planId`));

    for (const oz of [0, -2]) assert.equal(navigableView({ builtin: L, proj: 'orthographic', oz }).oz, undefined, String(oz));
    assert.equal(navigableView({ builtin: L, proj: 'orthographic', oz: 3 }).oz, 3);
});

test('navigableView keeps real camera-view keys, which are names, not tokens', () => {
    for (const cv of ['side-(yz)', 'ride:-chased-ship', 'ship-&-photon', 'x"]']) {
        assert.equal(navigableView({ builtin: L, cv }).cv, cv, cv);
    }
    assert.equal(navigableView({ builtin: L, cv: '' }).cv, undefined);
    assert.equal(navigableView({ builtin: L, cv: 7 } as unknown as ViewState).cv, undefined);
});

test('navigableView keeps the Code tab\'s view, and only one it has', () => {
    assert.equal(navigableView({ builtin: L, code: 'structure' }).code, 'structure');
    for (const code of ['nowhere', '', 7]) assert.equal(navigableView({ builtin: L, code } as unknown as ViewState).code, undefined);
});

test('coming back to a step opens the Code tab\'s view it was left on', () => {
    const { root, lookup, save } = fixture();
    let p = save(startPlan(root, lookup, 1));
    p = save(recordView(p, lookup, { ...view(root, 's1'), code: 'structure' }, 2));
    p = save(forward(p, lookup, 3));
    assert.equal(back(p, lookup, 4).go!.code, 'structure');
});

test('the proposal\'s sample export imports cleanly', () => {
    const r = parsePlanFile(readFileSync('docs/proposals/learning-plan-sample.json', 'utf8'));
    assert.deepEqual(r.errors, []);
    assert.ok(r.plans.length >= 1);
});

test('deleting a linked plan the walk is inside steps back out to its link', () => {
    const { root, lookup, save, saved } = fixture();
    let p = save(startPlan(root, lookup, 1));
    p = save(jumpTo(p, lookup, 's3', 2));
    p = save(enter(p, lookup, ORIGIN, 3));                  // inside the linked 'air'
    assert.equal(p.nav!.frames.length, 2);
    const fixed = leaveDeletedPlan(p, 'air', 4)!;
    assert.deepEqual(fixed.nav!.frames.map((f) => [f.planId, f.stepId]), [['tv', 's3']]);
    assert.equal(fixed.updatedAt, 4);
    saved.delete('air');
    saved.set('tv', fixed);
    assert.equal(currentStep(fixed, lookup)!.id, 's3', 'resting on the dangling link step');
    assert.equal(leaveDeletedPlan(fixed, 'air', 5), null, 'nothing left to step out of');
    assert.equal(leaveDeletedPlan(root, 'tv', 5), null, 'a plan deleting itself needs no repair');
});

test('a proof step is followed only when its proof is on screen', () => {
    const { root, lookup, save } = fixture();
    const p = save(startPlan(root, lookup, 1));
    const proof = { builtin: L, sc: 'splashdown-dynamics', pf: 'terminal_velocity', ps: 'solve-for-terminal-velocity' };
    // Selected, even open, but behind Doc: the learner is on the scene, not the proof.
    for (const hidden of [{ ...proof }, { ...proof, pp: true }, { ...proof, pp: true, panel: 'doc' }]) {
        const r = recordView(p, lookup, hidden, 2);
        assert.notEqual(currentStep(r.changed.find((q) => q.id === root.id) ?? p, lookup)!.id, 's5', JSON.stringify(hidden));
    }
    const onMath = recordView(p, lookup, { ...proof, view: 'math' }, 3);
    assert.equal(currentStep(onMath.changed.find((q) => q.id === root.id)!, lookup)!.id, 's5', 'the Math page shows the proof');
    const shown = recordView(p, lookup, { ...proof, pp: true, panel: 'chat' }, 3);
    assert.equal(shown.moved, true);
    assert.equal(currentStep(shown.changed.find((q) => q.id === root.id)!, lookup)!.id, 's5');
});

test('a broad current step yields to a more specific one the learner moved to', () => {
    const scene = content('sc', { lesson: L, sc: 'splashdown-dynamics' });
    const step = content('st', { lesson: L, sc: 'splashdown-dynamics', st: 'terminal-velocity' });
    const lookup: PlanLookup = () => undefined;
    const p = startPlan(plan('m', [scene, step]), lookup, 1).changed[0]!;   // on the scene step
    const atScene = recordView(p, lookup, { builtin: L, sc: 'splashdown-dynamics' }, 2);
    assert.deepEqual([atScene.onStep, atScene.moved], [true, false], 'the scene itself: stay');
    const atStep = recordView(p, lookup, { builtin: L, sc: 'splashdown-dynamics', st: 'terminal-velocity' }, 3);
    assert.equal(atStep.moved, true);
    assert.equal(atStep.changed[0]!.nav!.frames[0]!.stepId, 'st');
});

/** `step` with another recorded view. */
const at = (s: ExplainStep, v: ViewState): ExplainStep => ({ ...s, activity: { ...s.activity, view: v } });

test('resuming a proof step shows its proof; other steps resume exactly as recorded', () => {
    const proofStep = at(content('p', { lesson: L, sc: 'a', pf: 'f', ps: 's' }),
        { builtin: L, sc: 'a', pf: 'f', ps: 's', pp: true, panel: 'doc' });
    assert.equal(resumeView(proofStep)!.panel, 'chat');
    const noPp = at(proofStep, { builtin: L, sc: 'a', pf: 'f', ps: 's' });
    assert.deepEqual([resumeView(noPp)!.pp, resumeView(noPp)!.panel], [true, 'chat'], 'opens the proof panel too');
    const onMath = at(proofStep, { builtin: L, sc: 'a', pf: 'f', ps: 's', view: 'math' });
    assert.equal(resumeView(onMath)!.panel, undefined, 'the Math page shows the proof itself');
    const sceneStep = at(content('c', { lesson: L, sc: 'a' }),
        { builtin: L, sc: 'a', pf: 'f', pp: true, panel: 'doc' });
    assert.equal(resumeView(sceneStep)!.panel, 'doc', 'a share-link view is kept as is');
});

test('a view the learner added opens at its own camera, not where they turned it after', () => {
    const cam = { position: [1, -16, 3] as [number, number, number], target: [2, -3, -1] as [number, number, number] };
    const turned = { position: [0, 0, 14] as [number, number, number], target: [0, 0, 0] as [number, number, number] };
    const base = content('v', { lesson: L, sc: 'a', st: 'b' });
    const added = { ...base, source: 'learner' as const,
        activity: { ...base.activity, view: { builtin: L, sc: 'a', st: 'b', cam }, lastView: { builtin: L, sc: 'a', st: 'b', cam: turned } } };
    assert.deepEqual(resumeView(added)!.cam, cam);
    const ai = { ...added, source: 'ai' as const };
    assert.deepEqual(resumeView(ai)!.cam, turned, 'an AI step resumes where the learner left it');
});

test('viewShowsCurrentStep answers without moving anything', () => {
    const { root, lookup, save } = fixture();
    const p = save(startPlan(root, lookup, 1));   // on s1
    const s1 = currentStep(p, lookup)!;
    assert.equal(viewShowsCurrentStep(p, lookup, refToView((s1 as ExplainStep).activity.ref)), true);
    assert.equal(viewShowsCurrentStep(p, lookup, { builtin: L, sc: 'somewhere-else' }), false);
    assert.equal(viewShowsCurrentStep(root, lookup, refToView((s1 as ExplainStep).activity.ref)), false, 'not being walked');
    assert.equal(currentStep(p, lookup)!.id, s1.id, 'the walk is unchanged');
});

test('mergeImport keeps ids unique across the stored plans, letting a record replace itself', () => {
    const { root } = fixture();
    const stored = [root];
    const nestedId = [...planTreeIds(root)].find((id) => id !== root.id)!;
    const clashing = plan('fresh', [nested('k', plan(nestedId, [content('c', { lesson: L, sc: 'a' })]))]);
    const replacing = { ...root, title: 'same record, updated' };
    const fresh = plan('brand-new', [content('c', { lesson: L, sc: 'a' })]);
    const r = mergeImport(stored, [clashing, replacing, fresh]);
    assert.deepEqual(r.plans.map((p) => p.id).sort(), ['brand-new', root.id].sort());
    assert.equal(r.errors.length, 1);
    assert.match(r.errors[0]!, new RegExp(`plan id "${nestedId}"`));
});

test('a rejected replacement keeps the stored record\'s ids reserved', () => {
    const stored = plan('A', [nested('k', plan('X', [content('c', { lesson: L, sc: 'a' })]))]);
    const other = plan('B', [nested('k', plan('Y', [content('c', { lesson: L, sc: 'a' })]))]);
    // A replacement for A that clashes with B's nested Y is rejected …
    const badA = plan('A', [nested('k', plan('Y', [content('c', { lesson: L, sc: 'a' })]))]);
    // … so a later new plan must not get to claim A's still-stored nested X.
    const claimsX = plan('C', [nested('k', plan('X', [content('c', { lesson: L, sc: 'a' })]))]);
    const r = mergeImport([stored, other], [badA, claimsX]);
    assert.deepEqual(r.plans, []);
    assert.equal(r.errors.length, 2);
});

test('a proof step without its scene id still outranks the scene step it sits in', () => {
    const sceneStep = content('st', { lesson: L, sc: 'splashdown-dynamics', st: 'terminal-velocity' });
    const proofStep = content('pr', { lesson: L, pf: 'terminal_velocity', ps: 'solve' });
    const lookup: PlanLookup = () => undefined;
    const p = startPlan(plan('m', [sceneStep, proofStep]), lookup, 1).changed[0]!;   // on the scene step
    const view = { builtin: L, sc: 'splashdown-dynamics', st: 'terminal-velocity', pf: 'terminal_velocity', ps: 'solve', pp: true, panel: 'chat' };
    const r = recordView(p, lookup, view, 2);
    assert.equal(r.changed[0]!.nav!.frames[0]!.stepId, 'pr');
});

test('a nested plan may not reuse an id already in its plan', () => {
    const { root } = fixture();
    const bad = JSON.parse(JSON.stringify(root));
    const n = bad.steps.findIndex((st: PlanStep) => isSubplan(st) && 'nested' in st.subplan);
    bad.steps[n].subplan.nested.id = root.id;
    assert.ok(validatePlan(bad).includes(`plan.steps[${n}].subplan.nested: plan id "${root.id}" is used twice in this plan`));
});

test('navigableView keeps a clean location and drops anything malformed or active', () => {
    const cam = { position: [1, 2, 3] as [number, number, number], target: [0, 0, 0] as [number, number, number] };
    const clean = { builtin: L, sc: 'a-b', st: 'c', pp: true, panel: 'chat', cv: 'front', oz: 1.5, nodes: ['n1'], sliders: { k: 2 }, cam };
    assert.deepEqual(navigableView(clean), clean);
    const dirty = {
        ...clean, cv: 'c'.repeat(65), aa: 'ask', fax: 'x', pa: 'a/b', pas: 1, scene: '/etc/x.json', evil: 1,
        oz: Infinity, nodes: ['ok', 7, 'bad node'], sliders: { k: 'NaN', j: 3 }, cam: { position: [1, 2], target: [0, 0, 0] },
    } as unknown as ViewState;
    assert.deepEqual(navigableView(dirty),
        { builtin: L, sc: 'a-b', st: 'c', pp: true, panel: 'chat', nodes: ['ok'], sliders: { j: 3 } });
});

test('a saved position that no longer resolves is refused, not thrown', () => {
    const { root, lookup, save, saved } = fixture();
    let p = save(startPlan(root, lookup, 1));
    p = save(jumpTo(p, lookup, 's3', 2));
    p = save(enter(p, lookup, ORIGIN, 3));   // into the linked 'air' plan
    saved.set('air', { ...saved.get('air')!, steps: [saved.get('air')!.steps[1]!] });   // its current step removed
    for (const act of [
        () => forward(p, lookup, 4), () => back(p, lookup, 4), () => jumpTo(p, lookup, 'r2', 4),
        () => enter(p, lookup, ORIGIN, 4),
    ]) {
        const r = act();
        assert.match(r.error!, /no longer matches/);
        assert.deepEqual(r.changed, []);
    }
    assert.deepEqual(breadcrumb(p, lookup), []);
    assert.equal(currentStep(p, lookup), null);
    assert.equal(recordView(p, lookup, ORIGIN, 4).onStep, false);
    // Starting it again recovers: the stale position is dropped and the walk
    // restarts at the first unfinished step (s1 was only visited).
    const r = startPlan(p, lookup, 5);
    assert.equal(r.error, undefined);
    assert.deepEqual(r.changed[0]!.nav!.frames.map((f) => f.stepId), ['s1']);
});

// ----- plans from schema 1 (steps told apart by `kind`) -----

const V1_STEP = { title: 't', why: 'w', state: 'visited', source: 'ai' };
const v1 = (id: string, steps: unknown[], over: object = {}) => ({
    schemaVersion: 1, id, title: id, target: { text: id, origin: ORIGIN }, steps, status: 'active', createdAt: 1, updatedAt: 2, ...over,
});
const V1_REF = { lesson: L, sc: 'a', st: 'b' }, V1_VIEW = { builtin: L, sc: 'a', st: 'b' };
const V1_ATTEMPT = { id: 'a1', at: 3, score: 1, outcome: 'passed', answers: [{ key: 'k', question: 'q', feedback: 'f', score: 1, concepts: [{ id: 'c', score: 1 }] }] };
const v1Plan = () => v1('old', [
    { ...V1_STEP, id: 's1', kind: 'step', ref: V1_REF, view: V1_VIEW, lastView: { ...V1_VIEW, code: 'recipe' }, lessonTitle: 'Other', concepts: ['c'], objectives: ['o'] },
    { ...V1_STEP, id: 's2', kind: 'assessment', mode: 'chat', questions: 3, criterion: 'x', attempts: [V1_ATTEMPT], run: { startedAt: 5, cells: [], answers: [] } },
    { ...V1_STEP, id: 's3', kind: 'subplan', sub: { nested: v1('in', [
        { ...V1_STEP, id: 'i1', kind: 'subplan', sub: { nested: v1('in2', [{ ...V1_STEP, id: 'x', kind: 'glossary', ref: { lesson: L, glossary: 'drag' }, view: { builtin: L } }]) } },
    ]) } },
    { ...V1_STEP, id: 's4', kind: 'subplan', sub: { planId: 'air' } },
], {
    objectives: [{ id: 'o', text: 'o', kind: 'concept', criterion: '', concepts: [] }],
    nav: { frames: [{ planId: 'old', stepId: 's3', cameFrom: ORIGIN }, { planId: 'in', stepId: 'i1', cameFrom: HERE }] },
    revisions: [{ id: 'r', at: 4, checkpoint: 's2', attempt: 'a1', rationale: '', status: 'proposed', ops: [
        { op: 'insert', after: 's2', title: 'n', why: '', new: { ...V1_STEP, id: 'n1', kind: 'step', state: 'todo', ref: V1_REF, view: V1_VIEW } }, { op: 'remove', step: 's4', title: 't', why: '' }] }],
});

test('a schema 1 plan becomes one of activities and sub-plans, with everything it recorded', () => {
    const raw = v1Plan(), before = JSON.stringify(raw);
    const p = migratePlan(raw) as LearningPlan;
    assert.deepEqual(validatePlan(p), []);
    assert.equal(JSON.stringify(raw), before, 'the record read is not edited');
    assert.equal(JSON.stringify(p).includes('"sub":'), false);
    const base = { ...V1_STEP, concepts: ['c'], objectives: ['o'] };
    assert.deepEqual(p.steps[0], { ...base, id: 's1', activity: { type: 'explain', ref: V1_REF, view: V1_VIEW, lastView: { ...V1_VIEW, code: 'recipe' }, lessonTitle: 'Other' } });
    assert.deepEqual(p.steps[1], { ...V1_STEP, id: 's2', activity: { type: 'assessment', mode: 'chat', questions: 3, criterion: 'x', attempts: [V1_ATTEMPT], run: { startedAt: 5, cells: [], answers: [] } } });
    assert.deepEqual(p.steps[3], { ...V1_STEP, id: 's4', subplan: { planId: 'air' } });
    const inner = nestedPlan(nestedPlan(p, 's3'), 'i1');
    assert.deepEqual([inner.schemaVersion, stepKind(inner.steps[0]!)], [PLAN_SCHEMA_VERSION, 'glossary']);
    assert.ok(isExplain((p.revisions![0]!.ops[0] as { new: PlanStep }).new));
    // Nothing else moved: ids, the walk, the objectives.
    assert.deepEqual([p.id, p.nav, p.objectives, p.updatedAt], [raw.id, (raw as { nav?: unknown }).nav, (raw as { objectives?: unknown }).objectives, 2]);
    assert.equal(currentStep(p, () => undefined)!.id, 'i1', 'the learner is where they were');
    assert.equal(migratePlan(p), p, 'and it is done once');
});

test('a schema 1 file still imports, and is exported as the current schema', () => {
    const file = parsePlanFile(JSON.stringify({ format: 'algebench-learning-plans', version: 1, exportedAt: 0, plans: [v1('f', v1Plan().steps)] }));
    assert.deepEqual(file.errors, []);
    const out = JSON.stringify(exportPlans(file.plans, () => undefined, 1));
    assert.equal(/"kind":"(step|subplan|assessment|glossary)"/.test(out), false);
    assert.deepEqual(parsePlanFile(out).errors, []);
});

test('a schema 1 step that could not be used before still cannot', () => {
    const bad = (s: object) => validatePlan(migratePlan(v1('b', [{ ...V1_STEP, id: 'x', ...s }]))).length > 0;
    assert.ok(bad({ kind: 'mystery' }));
    assert.ok(bad({ kind: 'step', ref: { lesson: L, sc: 'a' }, view: { builtin: L, sc: 'a' } }), 'a step that never named its step');
    assert.ok(bad({ kind: 'subplan' }) && bad({ kind: 'subplan', sub: {} }) && bad({ kind: 'assessment' }));
    const loop: Record<string, unknown> = v1('loop', []);
    loop.steps = [{ ...V1_STEP, id: 'x', kind: 'subplan', sub: { nested: loop } }];
    assert.ok(validatePlan(migratePlan(loop)).length, 'a record that contains itself is refused, not followed for ever');
    for (const v of [null, 7, 'x', {}, [], { schemaVersion: 1 }, { schemaVersion: 1, steps: [null, 4] }]) assert.ok(validatePlan(migratePlan(v)).length);
});

test('a term key on a step that was not a term does not turn it into one', () => {
    const p = migratePlan(v1('g', [{ ...V1_STEP, id: 'x', kind: 'step', ref: { ...V1_REF, glossary: 'drag' }, view: V1_VIEW }])) as LearningPlan;
    assert.deepEqual([validatePlan(p), stepKind(p.steps[0]!)], [[], 'step']);
});

test('a step holds exactly one of an activity and a sub-plan', () => {
    const both = { ...content('b', { lesson: L, sc: 'a' }), subplan: { planId: 'air' } } as unknown as PlanStep;
    const neither = { id: 'n', title: '', why: '', state: 'todo', source: 'ai' } as unknown as PlanStep;
    assert.deepEqual(validatePlan(plan('p', [both, neither])), [
        'plan.steps[0]: needs exactly one of activity and subplan', 'plan.steps[1]: needs exactly one of activity and subplan']);
});

test('what a ref points at is read from the ids it names', () => {
    const of = (r: object) => contentKind({ lesson: L, ...r });
    assert.deepEqual([of({ sc: 'a' }), of({ sc: 'a', st: 'b' }), of({ sc: 'a', st: 'b', pf: 'p' }), of({ pf: 'p', ps: 'q' }), of({ glossary: 'g' })],
        ['scene', 'step', 'proof', 'proofStep', 'glossary']);
});
