import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chatStatus, lessonText, runStatus, sceneStatus, screenStatus } from './app-context.js';

const ctx = {
    lessonTitle: 'Waves', sceneNumber: 2, totalScenes: 2,
    sceneTree: [
        { sceneNumber: 1, title: 'Start', steps: [{ stepNumber: 1, title: 'Axes', description: 'elsewhere' }] },
        { sceneNumber: 2, title: 'Sine', steps: [{ stepNumber: 1, title: 'Shape', description: 'one period' }, { stepNumber: 2, title: 'Height', description: 'amplitude' }] },
    ],
    runtime: { stepNumber: 2, cameraViews: ['iso'], sliders: { a: { value: 3, min: 0, max: 5, label: 'Amplitude' }, w: { value: NaN, min: 0, max: 1 } } },
} as unknown as AlgeBenchChatContext;

test('the status says where the learner is and which sliders can be set', () => {
    const s = sceneStatus(ctx);
    assert.deepEqual([s.scene, s.scene_title, s.step, s.step_title, s.shows], [2, 'Sine', 2, 'Height', 'amplitude']);
    assert.deepEqual(s.sliders, [{ id: 'a', label: 'Amplitude', value: 3, min: 0, max: 5 }]);
    assert.ok(!('visible' in s) && !('state' in s));
});

test('step 0 is the scene before its steps', () => {
    const s = sceneStatus({ ...ctx, runtime: { stepNumber: 0 } } as AlgeBenchChatContext);
    assert.equal(s.step, 0);
    assert.ok(!('step_title' in s));
});

test('the session starts with the names of the lesson, and where the learner is', () => {
    assert.equal(lessonText(ctx), 'Waves\nThe learner is at scene 2, Sine, step 2, with this in front of them: Main viewport.\n'
        + 'The steps of this scene: 1 Shape; 2 Height\nAll scenes: 1 Start; 2 Sine');
    const huge = { ...ctx, sceneTree: Array.from({ length: 2000 }, (_, i) => ({ sceneNumber: i + 1, title: 'x'.repeat(50) })) };
    const cut = lessonText(huge as unknown as AlgeBenchChatContext);
    assert.ok(cut.length <= 4_000 && cut.includes('The learner is at scene 2'));
    assert.equal(lessonText({} as AlgeBenchChatContext), '');
});

test('the chat status keeps the newest message longest', () => {
    const long = 'y'.repeat(5000);
    const s = chatStatus({ messages: [{ role: 'user', text: long }, { role: 'assistant', text: long }], working: true, failure: '' }) as { still_working: boolean; messages: { from: string; text: string }[] };
    assert.equal(s.still_working, true);
    assert.ok(!('last_request_failed' in s));
    assert.equal(chatStatus({ messages: [], working: false, failure: 'No connection.' }).last_request_failed, 'No connection.');
    assert.deepEqual(s.messages.map(m => [m.from, m.text.length]), [['learner', 500], ['Presenter (the tutor)', 3000]]);
    const asked = chatStatus({ messages: [{ role: 'user', text: 'Explain it' }], working: false, failure: '' }, t => t === 'Explain it') as typeof s;
    assert.equal(asked.messages[0]!.from, 'you, for the learner');
});

test('the screen: only what is there, each part within its limit', () => {
    assert.deepEqual(screenStatus({ runtime: { stepNumber: 0 } } as AlgeBenchChatContext), { attention: {focus: 'Main viewport'} });
    const s = screenStatus({
        currentScene: { markdown: 'm'.repeat(9000) },
        runtime: {
            activeCode: { path: 'db.py', lines: [{ line: 4, text: 'commit()' }], scope: { from: 1, to: 9, source: 'c'.repeat(9000) } },
            structure: { visible: [{ where: 'Code panel', visible: true, title: 'Conflict graph', diagram: { nodes: ['T1', 'T2'] } }, { where: 'x', visible: true, diagram: 'd'.repeat(9000) }], available: [] },
            knowledgeGraph: { open: false, focus: 'x' },
        },
    } as unknown as AlgeBenchChatContext) as { code: { running_now: string[]; source: string }; diagrams: unknown[]; document: string };
    assert.deepEqual(Object.keys(s), ['attention', 'document', 'code', 'diagrams']);
    assert.deepEqual(s.code.running_now, ['4: commit()']);
    assert.match(JSON.stringify(s.diagrams[0]), /T1/);
    assert.ok(JSON.stringify(s).length < 11_000);
});

test('a run: where its trace slider stands, and the state there', () => {
    const run = { runtime: { playback: { slider: 'frame', value: 7, min: 0, max: 36, total: 37, displayedPosition: '7 / 36' }, simulationState: 'T2 waits for T1' } };
    assert.deepEqual(runStatus(run as AlgeBenchChatContext), { trace: { slider: 'frame', at: 7, first: 0, last: 36 }, state: 'T2 waits for T1' });
    assert.deepEqual(runStatus({}), {});
});
