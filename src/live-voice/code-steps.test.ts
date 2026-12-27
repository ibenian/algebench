import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { codeStepsOpen, lineChanges, nextStep, prepareSteps, registerKeyboard, stepsBrief, stepsStatus, stopSteps, type VoiceStep } from '/live-voice/code-steps.js';

let text = '', place = 'a', barred = '', made: { steps?: VoiceStep[]; reason?: string } = {}, played: VoiceStep[] = [], halted = 0;
/** Ends the step being shown: true when it was shown to its end. */
let finish: ((done: boolean) => void) | null = null;
let answer: (() => void) | null = null, slow = false;

registerKeyboard({
    unavailable: () => barred, place: () => place, text: () => text, draws: () => true,
    ask: () => slow ? new Promise(res => { answer = () => { res(made); }; }) : Promise.resolve(made),
    play: step => { played.push(step); return new Promise(res => { finish = done => { if (done && step.code) text = step.code; res(done); }; }); },
    halt: () => { halted++; finish?.(false); }, ended: () => {},
});
const step = (title: string, code = '', more: Partial<VoiceStep> = {}): VoiceStep => ({ title, say: `${title}.`, code, ...more });
const settle = () => new Promise(res => { setTimeout(res, 0); });
const done = async (ok = true) => { finish!(ok); await settle(); };

beforeEach(async () => {
    stopSteps(); await settle();
    text = 'a = 1\nb = 2'; place = 'a'; barred = ''; played = []; halted = 0; finish = answer = null; slow = false;
    made = { steps: [step('Fix a', 'a = 10\nb = 2'), step('Point at b', '', { select: 'b', draw: [{ kind: 'circle', line: 2, text: 'b' }] }), step('Add c', 'a = 10\nb = 2\nc = 3')] };
});

test('preparing shows nothing and tells every step', async () => {
    const out = await prepareSteps('fix a, then add c') as { prepared: boolean; of_steps: number; steps: Record<string, unknown>[] };
    assert.equal(played.length, 0);
    assert.equal(out.of_steps, 3);
    assert.deepEqual(out.steps.map(s => s.title), ['Fix a', 'Point at b', 'Add c']);
    assert.deepEqual(out.steps[0]!.code_changes, { removes: ['1: a = 1'], adds: ['1: a = 10'] });
    assert.equal(out.steps[1]!.code_changes, 'none');
    assert.deepEqual(out.steps[1]!.draws, ['circle · line 2 · b']);
    assert.deepEqual(out.steps[2]!.code_changes, { adds: ['3: c = 3'] });
});

test('each next shows one step, and answers while it is being shown', async () => {
    await prepareSteps('x');
    const one = await nextStep();
    assert.equal(one.step, '1/3'); assert.equal(one.then, 'Point at b'); assert.equal(played.length, 1);
    assert.equal(stepsStatus().showing_now, true);
    await done(); await settle();
    assert.equal(played.length, 1, 'nothing goes on by itself');
    await nextStep(); await done();
    const last = await nextStep();
    assert.equal(last.last, true); assert.equal(last.steps_left, 0);
    await done();
    assert.equal(codeStepsOpen(), false);
    await assert.rejects(nextStep(), /Every step was shown/);
});

test('a next asked for early waits for the step being shown, and only once', async () => {
    await prepareSteps('x'); await nextStep();
    const two = nextStep();
    await settle();
    assert.equal(played.length, 1);
    await assert.rejects(nextStep(), /asked for already/);
    await done();
    assert.equal((await two).step, '2/3'); assert.equal(played.length, 2);
});

test('the learner\'s newer code is not written over', async () => {
    await prepareSteps('x'); await nextStep(); await done();
    text = 'a = 10\nb = 5';
    assert.deepEqual(stepsStatus().learner_changed, { removes: ['2: b = 2'], adds: ['2: b = 5'] });
    assert.equal(stepsBrief()!.learner_changed_the_code, true);
    const out = await nextStep();
    assert.equal(out.shown, false); assert.deepEqual(out.not_shown, ['Point at b', 'Add c']);
    assert.equal(played.length, 1); assert.equal(text, 'a = 10\nb = 5'); assert.equal(codeStepsOpen(), false);
});

test('blank space alone is no change', async () => {
    await prepareSteps('x'); text += '  \n\n';
    assert.equal((await nextStep()).shown, true);
});

test('typing while the steps are being made asks for new ones', async () => {
    slow = true;
    const out = prepareSteps('x');
    await settle(); assert.equal(codeStepsOpen(), true); assert.deepEqual(stepsStatus(), { preparing: true });
    text = 'a = 1'; answer!();
    assert.equal((await out).prepared, false); assert.equal(codeStepsOpen(), false);
});

test('stopped while being made, or taken back while shown, it is over', async () => {
    slow = true;
    const out = prepareSteps('x'); await settle();
    assert.equal(stopSteps(), true); answer!();
    await assert.rejects(out, /stopped/); assert.equal(codeStepsOpen(), false);
    slow = false;
    await prepareSteps('x'); await nextStep(); await done(false);
    await assert.rejects(nextStep(), /took the keyboard back/);
    await prepareSteps('x'); await nextStep();
    assert.equal(stopSteps(), true); assert.equal(halted, 1);
    assert.equal(stopSteps(), false);
});

test('another block ends it, and a keyboard in use refuses it', async () => {
    await prepareSteps('x'); place = 'b';
    assert.equal(stepsBrief(), null);
    await assert.rejects(nextStep(), /another piece of code/);
    barred = 'A quiz is on';
    await assert.rejects(prepareSteps('x'), /A quiz is on/);
});

test('no steps come with the reason', async () => {
    made = { reason: 'It is right already.' };
    assert.deepEqual(await prepareSteps('x'), { prepared: false, reason: 'It is right already.' });
    assert.equal(codeStepsOpen(), false);
});

test('changes by line, each numbered in its own text', () => {
    assert.deepEqual(lineChanges('a\nb\nc', 'a\nc\nd'), { removes: ['2: b'], adds: ['3: d'] });
    assert.deepEqual(lineChanges('a', 'a \n'), {});
});
