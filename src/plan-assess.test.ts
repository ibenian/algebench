// node:test unit tests for assessments, objectives and plan revisions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    acceptRevision, addAnswer, aheadOutside, assessments, editPlanIn, judge, objectiveStandings, pendingAfter, propose, proposedRevision, rejectRevision, startRun,
} from './plan-assess.js';
import { planFromReply, readPlanReply, readRevisionReply, reviseRequest, newRevision } from './plan-request.js';
import {
    currentStep, enter, exportPlans, forward, forwardLesson, jumpTo, mergeImport, parsePlanFile, progress, PLAN_SCHEMA_VERSION, recordView, refToView, restartPlan, resumeView, startPlan, validatePlan, viewShowsCurrentStep,
} from './plan-core.js';
import type { AssessedAnswer, AssessmentActivity, AssessmentAttempt, AssessmentStep, ExplainStep, LearningPlan, PlanRevision, PlanStep, RevisionOp, SubplanStep } from './plan-core.js';

const none = () => undefined;
let n = 0;
const newId = () => `new${++n}`;

const content = (id: string, state: PlanStep['state'] = 'todo', lesson = 'les'): ExplainStep => {
    const ref = { lesson, sc: 's', st: id };
    return { id, title: `Step ${id}`, why: 'w', activity: { type: 'explain', ref, view: refToView(ref) }, state, source: 'ai' };
};
/** `over`: the step's own fields, and its activity's. */
const check = (id: string, over: Partial<AssessmentStep> & Partial<AssessmentActivity> = {}): AssessmentStep => {
    const { mode = 'notebook', questions = 2, criterion = 'c', attempts = [], run, ...step } = over;
    return { id, title: `Check ${id}`, why: 'w', state: 'todo', source: 'ai', concepts: ['a'], objectives: ['o1'],
        activity: { type: 'assessment', mode, questions, criterion, attempts, ...(run ? { run } : {}) }, ...step };
};
const answer = (key: string, score: number, concepts = [{ id: 'a', score }]): AssessedAnswer => ({ key, question: 'q', feedback: 'f', score, concepts });
const attempt = (id: string, outcome: AssessmentAttempt['outcome'], at = 1): AssessmentAttempt => ({ id, at, score: .5, outcome, answers: [answer('k', .5)] });

function plan(steps: PlanStep[], over: Partial<LearningPlan> = {}): LearningPlan {
    return {
        schemaVersion: PLAN_SCHEMA_VERSION, id: 'p', title: 'P', target: { text: 'the goal', origin: { builtin: 'les', sc: 's' } }, steps,
        objectives: [{ id: 'o1', text: 'explain A', kind: 'concept', criterion: 'names the cause', concepts: ['a'] }],
        status: 'active', createdAt: 0, updatedAt: 0, ...over,
    };
}
const rev = (ops: RevisionOp[], over: Partial<PlanRevision> = {}): PlanRevision => ({ id: 'r1', at: 1, checkpoint: 'c1', attempt: 'a1', rationale: 'r', ops, status: 'proposed', ...over });
/** s1 done, c1 the assessment, then three pending. */
const walked = (): LearningPlan => plan([content('s1', 'done'), check('c1', { state: 'visited', attempts: [attempt('a1', 'failed')] }), content('s2'), content('s3'), content('s4')]);
const ids = (p: LearningPlan): string[] => p.steps.map((s) => s.id);
const accept = (p: LearningPlan, ops: RevisionOp[]) => acceptRevision(propose(p, rev(ops)), 'r1', 9);

test('what the plans around a sub-plan still have ahead', () => {
    const sp = (id: string, steps: PlanStep[], state: PlanStep['state'] = 'todo'): PlanStep => ({ id: `h${id}`, title: id, why: '', state, source: 'ai', subplan: { nested: plan(steps, { id }) } });
    const p = plan([content('a', 'done'), sp('mid', [sp('deep', [check('c1')], 'visited'), content('m')], 'visited'), content('b', 'visited'), sp('next', [content('n')]), content('z')]);
    assert.deepEqual(aheadOutside(p, 'deep').map((s) => s.id), ['m', 'n', 'z']);
    assert.deepEqual(aheadOutside(p, 'p'), []);
});

// ----- doing an assessment -----

test('the last answer closes the run into an attempt, which is kept', () => {
    let step = startRun(check('c1'), 1);
    let r = addAnswer(step, answer('k1', 1), 2, newId);
    assert.equal(r.attempt, null);
    assert.equal(addAnswer(r.step, answer('k1', 0), 3, newId).step, r.step);       // the same question again: counted once
    r = addAnswer(r.step, answer('k2', .8), 4, newId);
    assert.equal(r.attempt?.outcome, 'passed');
    assert.equal(r.step.activity.run, undefined);
    assert.equal(r.step.state, 'done', 'passed: the step is done');
    step = startRun(r.step, 5);
    assert.equal(step.activity.attempts.length, 1);
    assert.equal(addAnswer(check('c1'), answer('k', 1), 6, newId).attempt, null);   // nothing running
});

test('an outcome is the mean, but a concept mostly wrong is never passed over', () => {
    assert.equal(judge([answer('1', .6), answer('2', .8)]).outcome, 'passed');
    assert.equal(judge([answer('1', .5), answer('2', .4)]).outcome, 'partial');
    assert.equal(judge([answer('1', .1)]).outcome, 'failed');
    const gap = judge([answer('1', 1, [{ id: 'a', score: 1 }]), answer('2', 1, [{ id: 'b', score: .2 }])]);
    assert.equal(gap.outcome, 'partial');
    assert.deepEqual(gap.weak, ['b']);
});

// ----- navigation is not mastery -----

test('walking every step completes the walk and shows no objective', () => {
    let p = plan([content('s1'), check('c1'), content('s2')]);
    p = startPlan(p, none, 1).changed[0]!;
    for (let i = 0; i < 3; i++) p = forward(p, none, 2).changed[0]!;
    assert.deepEqual(p.steps.map((s) => s.state), ['done', 'skipped', 'done']);
    assert.equal(progress(p, none).fraction, 1);
    assert.equal(objectiveStandings(p)[0]!.standing, 'not assessed');
});

test('an objective follows its latest assessment, in sub-plans too', () => {
    const inner = plan([check('c2', { attempts: [attempt('x', 'passed', 5)] })], { id: 'in', objectives: undefined });
    const p = plan([check('c1', { attempts: [attempt('y', 'failed', 3)] }),
        { id: 'sp', title: 't', why: '', state: 'todo', source: 'ai', subplan: { nested: inner } }]);
    assert.equal(objectiveStandings(p)[0]!.standing, 'shown');
    (p.steps[0] as AssessmentStep).activity.attempts.push(attempt('z', 'partial', 8));
    assert.equal(objectiveStandings(p)[0]!.standing, 'partly');
    assert.deepEqual(assessments(p).map((a) => a.plan.id), ['p', 'in']);
    const edited = editPlanIn(p, 'in', 7, (q) => { q.title = 'new'; })!;
    assert.equal(assessments(edited)[1]!.plan.title, 'new');
    assert.equal(edited.updatedAt, 7);
    assert.equal(editPlanIn(p, 'nope', 7, () => undefined), null);
});

test('an assessment has no place: never off the plan, never followed to', () => {
    let p = startPlan(plan([check('c1'), content('s1')]), none, 1).changed[0]!;
    assert.equal(resumeView(p.steps[0]!), null);
    assert.equal(viewShowsCurrentStep(p, none, { builtin: 'elsewhere' }), true);
    p = recordView(p, none, { builtin: 'les', sc: 's', st: 's1' }, 2).changed[0] ?? p;
    assert.equal(currentStep(p, none)!.id, 's1');   // the learner reached the next step on their own
});

test('steps in another lesson are walked like any other', () => {
    let p = startPlan(plan([content('s1'), content('far', 'todo', 'other/lesson'), check('c1'), content('s2')]), none, 1).changed[0]!;
    let r = forward(p, none, 2);
    assert.deepEqual(r.go, { builtin: 'other/lesson', sc: 's', st: 'far' });
    r = forward(r.changed[0]!, none, 3);
    assert.equal(r.go, null);                        // the assessment leaves the view alone
    p = forward(r.changed[0]!, none, 4).changed[0]!;
    assert.equal(currentStep(p, none)!.id, 's2');
});

test('Forward says which other lesson it opens, and moves nothing to find out', () => {
    const inner = plan([content('i1', 'todo', 'far')], { id: 'sub' });
    let p = startPlan(plan([content('s1'), content('s2'), content('f1', 'todo', 'far'), check('c1'),
        { id: 'k', title: '', why: '', state: 'todo', source: 'ai', subplan: { nested: inner } }, content('s3')]), none, 1).changed[0]!;
    const before = JSON.stringify(p), step = (opts = {}): void => { p = forward(p, none, 2, opts).changed[0]!; };
    assert.equal(forwardLesson(p, none, 'les'), null);
    assert.equal(JSON.stringify(p), before);
    step();
    assert.equal(forwardLesson(p, none, 'les'), 'far');
    step();
    assert.equal(forwardLesson(p, none, 'far'), null);      // an assessment opens nothing
    step(); step();
    assert.equal(forwardLesson(p, none, 'far'), 'les');     // past the sub-plan, back home
    p = enter(p, none, { builtin: 'les' }, 3).changed[0]!;
    assert.equal(forwardLesson(p, none, 'far'), 'les');     // Finish goes back where it was entered
});

test('a step that cannot be opened is skipped, and done once it was', () => {
    const state = (): string => p.steps.map((s) => s.state).join();
    let p = startPlan(plan([content('s1', 'todo', 'gone'), content('s2')]), none, 1).changed[0]!;
    p = forward(p, none, 2, { skip: true }).changed[0]!;
    assert.equal(state(), 'skipped,visited');
    p = jumpTo(p, none, 's1', 3).changed[0]!;
    p = forward(p, none, 4).changed[0]!;                    // it opened this time
    assert.equal(state(), 'done,visited');
    p = jumpTo(p, none, 's1', 5).changed[0]!;
    p = forward(p, none, 6, { skip: true }).changed[0]!;    // done before it went missing: still done
    assert.equal(state(), 'done,visited');
});

test('a step can be selected without opening it', () => {
    const p = startPlan(plan([content('s1'), content('far', 'todo', 'other')]), none, 1).changed[0]!;
    const r = jumpTo(p, none, 'far', 2, { open: false });
    assert.equal(r.go, null);
    assert.equal(currentStep(r.changed[0]!, none)!.id, 'far');
    assert.equal(r.changed[0]!.steps[1]!.state, 'todo');    // not visited: nothing was shown
});

test('a sub-plan is entered from its row, whatever the current step', () => {
    const inner = plan([content('i1')], { id: 'sub' });
    const p = startPlan(plan([content('s1'), { id: 'k', title: '', why: '', state: 'todo', source: 'ai', subplan: { nested: inner } }]), none, 1).changed[0]!;
    assert.ok(enter(p, none, { builtin: 'les' }, 2).error);
    assert.ok(enter(p, none, { builtin: 'les' }, 2, 's1').error);
    const q = enter(p, none, { builtin: 'les' }, 2, 'k').changed[0]!;
    assert.deepEqual(q.nav!.frames.map((f) => f.stepId), ['k', 'i1']);
    assert.deepEqual(q.steps.map((s) => s.state), ['visited', 'visited']);   // the step left isn't marked done
});

// ----- revisions -----

test('a proposal changes nothing until it is accepted', () => {
    const p = walked(), q = propose(p, rev([{ op: 'remove', step: 's2', title: '', why: '' }]));
    assert.deepEqual(q.steps, p.steps);
    assert.equal(proposedRevision(q)!.id, 'r1');
    const kept = rejectRevision(q, 'r1', 9);
    assert.deepEqual(kept.steps, p.steps);
    assert.equal(proposedRevision(kept), undefined);
    assert.equal(kept.revisions![0]!.status, 'rejected');
});

test('accepting applies every kind of change, and keeps what is behind as it was', () => {
    const p = walked();
    const r = accept(p, [
        { op: 'insert', after: 'c1', new: content('n1'), title: 'n1', why: '' },
        { op: 'insert', after: 'c1', new: check('n2'), title: 'n2', why: '' },
        { op: 'replace', step: 's2', new: content('n3'), title: 's2', why: '' },
        { op: 'insert', after: 's2', new: content('n4'), title: 'n4', why: '' },
        { op: 'remove', step: 's3', title: 's3', why: '' },
    ]);
    assert.ok('plan' in r);
    assert.deepEqual(ids(r.plan), ['s1', 'c1', 'n1', 'n2', 'n3', 'n4', 's4']);
    assert.deepEqual(r.plan.steps.slice(0, 2), p.steps.slice(0, 2));          // done steps, attempts, ids
    assert.equal(r.plan.revisions![0]!.status, 'accepted');
    assert.ok(!('new' in r.plan.revisions![0]!.ops[0]!));                     // its steps are in the plan now
    assert.deepEqual(validatePlan(r.plan), []);
    const moved = accept(p, [{ op: 'move', step: 's4', after: 'c1', title: '', why: '' }]);
    assert.ok('plan' in moved);
    assert.deepEqual(ids(moved.plan), ['s1', 'c1', 's4', 's2', 's3']);
});

test('a stale proposal is refused whole', () => {
    const p = walked();
    p.steps[3]!.state = 'visited';                                            // s3 was started meanwhile
    const r = accept(p, [{ op: 'remove', step: 's2', title: 's2', why: '' }, { op: 'remove', step: 's3', title: 's3', why: '' }]);
    assert.ok('error' in r);
    assert.ok('error' in accept(walked(), [{ op: 'remove', step: 's1', title: '', why: '' }]));
    assert.ok('error' in accept(walked(), [{ op: 'insert', after: 's1', new: content('x'), title: '', why: '' }]));
    assert.ok('error' in accept(walked(), [{ op: 'insert', after: 'c1', new: content('s4'), title: '', why: '' }]));
    assert.ok('error' in acceptRevision(rejectRevision(propose(walked(), rev([])), 'r1', 2), 'r1', 3));
    assert.deepEqual(pendingAfter(p, 'c1').map((s) => s.id), ['s2', 's4']);
});

test('a finished plan with more added is under way again', () => {
    const r = accept(plan([check('c1', { attempts: [attempt('a1', 'failed')] })], { status: 'complete', completedAt: 3 }),
        [{ op: 'insert', after: 'c1', new: content('n'), title: '', why: '' }]);
    assert.ok('plan' in r);
    assert.equal(r.plan.status, 'active');
    assert.equal(r.plan.completedAt, undefined);
});

// ----- replies and requests -----

const STEP = { title: 'S', why: 'w', activity: { type: 'explain', ref: { lesson: 'other', sc: 's', st: 't' }, lessonTitle: 'Other' }, concepts: ['a', 'b c'], objectives: ['O1', 'O9'] };
const CHECK = { title: 'C', why: 'w', activity: { type: 'assessment', mode: 'chat', questions: 40, criterion: 'x' }, objectives: ['O1'] };

test('a reply with objectives, an assessment and a sub-plan becomes a valid plan', () => {
    const reply = readPlanReply({ result: { title: 'T', objectives: [{ key: 'O1', text: 'explain', kind: 'concept', criterion: 'c', concepts: ['a'] }, { key: 'O2' }],
        steps: [STEP, { title: 'Sub', why: 'first', subplan: { steps: [CHECK, { title: 'nothing' }] } }, { title: 'Empty', subplan: { steps: [] } },
            { ...STEP, title: 'Both', subplan: { steps: [CHECK] } }] } });
    assert.equal(reply.kind, 'result');
    if (reply.kind !== 'result') return;
    const p = planFromReply(reply, 'goal', { builtin: 'les' }, 5, newId);
    assert.equal(p.objectives!.length, 1);
    const [s, sub] = p.steps as [ExplainStep, SubplanStep];
    assert.deepEqual([s.activity.lessonTitle, s.concepts, s.objectives], ['Other', ['a'], [p.objectives![0]!.id]]);
    const inner = (sub.subplan as { nested: LearningPlan }).nested;
    const c = inner.steps[0] as AssessmentStep;
    assert.deepEqual([p.steps.length, c.activity.mode, c.activity.questions, c.objectives], [2, 'chat', 5, [p.objectives![0]!.id]]);
});

test('a revision reply is read against the plan, and bad changes are dropped', () => {
    const p = walked();
    const r = readRevisionReply({ revision: { rationale: 'why', ops: [
        { op: 'insert', after: 'c1', new: { ...STEP, objectives: ['o1', 'zz'] }, why: 'w' }, { op: 'remove', step: 'gone', why: 'w' },
        { op: 'replace', step: 's2', new: { title: 'nothing' }, why: 'w' }, { op: 'remove', step: 's3', why: 'w' }, 7] } }, p, p.objectives!, 5, newId);
    assert.equal(r.kind, 'revision');
    if (r.kind !== 'revision') return;
    assert.deepEqual(r.ops.map((o) => [o.op, o.title]), [['insert', 'S'], ['remove', 'Step s3']]);
    assert.deepEqual((r.ops[0] as { new: PlanStep }).new.objectives, ['o1']);
    assert.deepEqual(validatePlan(propose(p, newRevision(r, 'c1', 'a1', 6, newId))), []);
    assert.deepEqual(readRevisionReply({ no_change: 'fine' }, p, [], 5, newId), { kind: 'none', why: 'fine' });
    assert.equal(readRevisionReply({ revision: { ops: [] } }, p, [], 5, newId).kind, 'reason');
    assert.equal(readRevisionReply(null, p, [], 5, newId).kind, 'reason');
});

test('the revise request carries the outline, the result and no view or answer history', () => {
    const p = walked(), step = p.steps[1] as AssessmentStep;
    const body = reviseRequest({ plan: p, target: 'goal', objectives: p.objectives!, depth: 0, step, attempt: step.activity.attempts[0]!, view: null, context: null });
    const snap = body.plan as { checkpoint: string; steps: Record<string, unknown>[]; assessment: { items: unknown[] } };
    assert.equal(snap.checkpoint, 'c1');
    assert.deepEqual(Object.keys(snap.steps[0]!).sort(), ['activity', 'id', 'state', 'title', 'why']);
    assert.deepEqual(snap.assessment.items, [{ question: 'q', feedback: 'f', score: .5, concepts: ['a'] }]);
    const long = plan([...Array.from({ length: 80 }, (_, i) => content(`x${i}`, 'done')), step, content('z')]);
    const cut = reviseRequest({ plan: long, target: 'g', objectives: [], depth: 0, step, attempt: step.activity.attempts[0]!, view: null, context: null }).plan as typeof snap;
    assert.equal(cut.steps.length, 60);
    assert.ok(cut.steps.some((s) => s.id === 'c1') && cut.steps.some((s) => s.id === 'z'));
});

// ----- keeping and moving plans -----

test('a plan without the optional parts is valid, and malformed new parts are refused', () => {
    assert.deepEqual(validatePlan(plan([content('s1')], { objectives: undefined })), []);
    const bad = (over: Record<string, unknown>) => validatePlan(plan([{ ...check('c1'), activity: { ...check('c1').activity, ...over } } as PlanStep])).length > 0;
    assert.ok(bad({ mode: 'oral' }) && bad({ questions: 0 }) && bad({ attempts: [{}] }) && bad({ attempts: undefined }) && bad({ type: 'reflect' }) && bad({ run: { cells: 1 } }));
    assert.ok(validatePlan(plan([content('s1')], { objectives: [{}] as never })).length);
    assert.ok(validatePlan(plan([content('s1')], { revisions: [rev([{ op: 'insert', after: 's1', new: { id: 'x' } as never, title: '', why: '' }])] })).length);
});

test('export and import keep objectives, attempts and decided revisions; not what is under way', () => {
    const p = rejectRevision(propose(walked(), rev([])), 'r1', 2);
    const q = propose({ ...p, steps: [...p.steps, startRun(check('c9'), 3)] }, rev([], { id: 'r2' }));
    const file = exportPlans([q], none, 5);
    const got = mergeImport([], parsePlanFile(JSON.stringify(file)).plans).plans[0]!;
    assert.deepEqual(got.objectives, p.objectives);
    assert.equal((got.steps[1] as AssessmentStep).activity.attempts.length, 1);
    assert.deepEqual(got.revisions!.map((r) => r.status), ['rejected']);
    assert.equal((got.steps[5] as AssessmentStep).activity.run, undefined);
    assert.ok(q.revisions!.length === 2 && (q.steps[5] as AssessmentStep).activity.run);   // the plan itself is untouched
});

test('restart opens the assessments again and keeps the ones decided before', () => {
    const p = restartPlan(propose(rejectRevision(propose(walked(), rev([])), 'r1', 2), rev([], { id: 'r2' })), 7);
    assert.ok(p.steps.every((s) => s.state === 'todo'));
    assert.deepEqual((p.steps[1] as AssessmentStep).activity.attempts, []);
    assert.deepEqual(p.revisions!.map((r) => r.id), ['r1']);
    assert.ok(jumpTo(startPlan(p, none, 8).changed[0]!, none, 'c1', 9).changed.length);
});
