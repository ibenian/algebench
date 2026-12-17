import { test } from 'node:test';
import assert from 'node:assert/strict';
import { floats, visualCall, visualsTurn } from './visual-request.ts';
import { ILLUSTRATION_PROMPTS, illustrationPreset, visualTopic } from './illustration-prompts.ts';

const A = `illustration-${'a'.repeat(32)}`, B = `animation-${'b'.repeat(32)}`;

test('a call is read, and one with nothing to do is dropped', () => {
    assert.deepEqual(visualCall({ action: 'Create', topic: ' locks ', kind: 'Animation' }), { action: 'create', kind: 'animation', topic: 'locks', diagram: '', code: false });
    assert.deepEqual(visualCall({ action: 'create', topic: 'x', kind: 'whatever', diagram: 'class diagram', code: true }),
        { action: 'create', kind: 'illustration', topic: 'x', diagram: 'class diagram', code: true });
    assert.equal(visualCall({ action: 'create', topic: ' ' }), null);
    assert.deepEqual(visualCall({ action: 'compare', ids: [A, `${B}#n1`, A, 'lesson/x', 7] }), { action: 'compare', ids: [A, B] });
    assert.equal(visualCall({ action: 'show', ids: [] }), null);
    assert.equal(visualCall({ action: 'finish' }), null, 'ending an activity is not this tool');
    assert.equal(visualCall(undefined), null);
});

test('an illustration and one animation are seen together', () => {
    assert.equal(floats(['illustration', 'animation']), true);
    assert.equal(floats(['animation']), false);
    assert.equal(floats(['illustration', 'animation', 'animation']), false);
});

test('the tutor is told what is on screen by id, and what is not', () => {
    const t = visualsTurn([{ id: A, kind: 'illustration', title: 'Say "hi"', takeaway: 'the cycle' }, { kind: 'animation', title: 'Run', problem: 'timed out' }]);
    assert.match(t, new RegExp(`On screen: illustration "Say 'hi'" \\(${A}\\)\\. the cycle`));
    assert.match(t, /Not shown: animation "Run": timed out/);
    assert.match(t, /ask them one question/);
    assert.match(visualsTurn([{ kind: 'animation', title: 'Run', problem: 'x' }]), /Nothing could be shown/);
    assert.match(visualsTurn([{ id: A, kind: 'illustration', title: 't' }], true), /learner's turn/);
});

test('the Illustration tab\'s presets are found by name and worded for an idea', () => {
    assert.equal(illustrationPreset('a class diagram')?.label, 'Class diagram');
    assert.equal(illustrationPreset('State machine')?.label, 'State machine diagram');
    for (const p of ILLUSTRATION_PROMPTS) assert.equal(illustrationPreset(p.label), p);
    assert.equal(illustrationPreset('pie'), null);
    assert.equal(illustrationPreset(''), null);
    assert.equal(visualTopic('deadlock', null, false), 'deadlock');
    const t = visualTopic('deadlock', illustrationPreset('class'), false);
    assert.ok(t.startsWith(ILLUSTRATION_PROMPTS.find((p) => p.label === 'Class diagram')!.prompt));
    assert.match(t, /The subject is: deadlock\. It is not about a code file/);
    assert.doesNotMatch(visualTopic('x', illustrationPreset('class'), true), /not about a code file/);
});
