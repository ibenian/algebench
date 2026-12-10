// node:test — Learning Mode state: the mode, its scope (kept as it started), and the tab's copy across a reload.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    LEARNING_MODE_INFO, LEARNING_MODE_KEY, advanceTour, tourDone, captureScope, noteShown, tourOf, learningModeContext, learningModeOf, learningSourceOf,
    loadSession, saveSession,
} from '/learning-mode.js';
import type { KnowledgeGraphContext } from '/graph-explorer/agent-context.js';

function store(init: Record<string, string> = {}) {
    const m = new Map(Object.entries(init));
    return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } };
}

const KG = {
    open: true, context: 'global', presentation: 'popup', scope: 'global', focus: { id: 'll', label: 'Livelock' },
    selected: { id: 'bo', label: 'Backoff' }, visibleConcepts: [{ id: 'll', label: 'Livelock' }, { id: 'bo', label: 'Backoff' }, { id: 'dl', label: 'Deadlock' }],
    visibleRelations: [], recentFoci: [], totalConcepts: 3, at: '',
    route: { stops: ['Deadlock', 'Backoff'], found: true, concepts: ['Deadlock', 'Livelock', 'Backoff'], hops: ['Livelock is related to Deadlock', 'Backoff solves Livelock'], at: 'Backoff' },
} as unknown as KnowledgeGraphContext;
const PLACE = { title: 'Threads', scene: 9, sceneTitle: 'Livelock' };

test('one pill per mode, named Teach Mode, Mentor Mode and Quiz Mode', () => {
    assert.deepEqual(Object.values(LEARNING_MODE_INFO).map((m) => m.name), ['Teach Mode', 'Mentor Mode', 'Quiz Mode']);
    assert.equal(LEARNING_MODE_INFO.quiz.id, 'quiz');
});

test('the tool arguments are read leniently; anything unknown is none / lesson', () => {
    assert.equal(learningModeOf(' Teach '), 'teach');
    assert.equal(learningModeOf('MENTOR'), 'mentor');
    assert.equal(learningModeOf('lecture'), 'none');
    assert.equal(learningModeOf(undefined), 'none');
    assert.equal(learningSourceOf('graph_route'), 'graph_route');
    assert.equal(learningSourceOf('elsewhere'), 'lesson');
});

test('the scope keeps what its source names, captured when the mode starts', () => {
    assert.deepEqual(captureScope('graph_route', 'Livelock fix', KG, PLACE), {
        source: 'graph_route', topic: 'Livelock fix', lesson: PLACE,
        graph: { route: { stops: ['Deadlock', 'Backoff'], concepts: ['Deadlock', 'Livelock', 'Backoff'], hops: ['Livelock is related to Deadlock', 'Backoff solves Livelock'] } },
    });
    assert.deepEqual(captureScope('graph_concept', undefined, KG, null).graph, { concept: 'Backoff' }, 'the selection wins over the focus');
    assert.deepEqual(captureScope('graph_concept', undefined, { ...KG, selected: null } as KnowledgeGraphContext, null).graph, { concept: 'Livelock' });
    assert.deepEqual(captureScope('graph_view', undefined, KG, null).graph, { concepts: ['Livelock', 'Backoff', 'Deadlock'] });
    assert.deepEqual(captureScope('lesson', '  ', KG, PLACE), { source: 'lesson', lesson: PLACE }, 'a lesson scope takes nothing from the graph');
    assert.equal(captureScope('graph_route', undefined, { ...KG, route: undefined } as KnowledgeGraphContext, null).graph, undefined, 'no route picked: none kept');
});

test('the scope is a copy: the graph view moving on does not change it', () => {
    const kg = structuredClone(KG);
    const scope = captureScope('graph_route', undefined, kg, null);
    kg.route!.concepts.push('Mutex');
    assert.equal(scope.graph!.route!.concepts.length, 3);
});

test('the context carries the mode and its scope, or none', () => {
    assert.deepEqual(learningModeContext(null), { mode: 'none', scope: null });
    assert.deepEqual(learningModeContext({ mode: 'teach', scope: { source: 'lesson' } }), { mode: 'teach', scope: { source: 'lesson' } });
});

test('kept for the tab: saved, restored after a reload, cleared when it ends', () => {
    const s = store();
    saveSession(s, { mode: 'mentor', scope: { source: 'graph_view', graph: { concepts: ['Mutex'] } } });
    assert.deepEqual(loadSession(s), { mode: 'mentor', scope: { source: 'graph_view', graph: { concepts: ['Mutex'] } } });
    saveSession(s, null);
    assert.equal(s.m.has(LEARNING_MODE_KEY), false);
    assert.equal(loadSession(s), null);
});

test('a quiz kept before Learning Mode existed comes back as Quiz Mode on the lesson, and is migrated', () => {
    const s = store({ 'algebench.quizMode': '1' });
    assert.deepEqual(loadSession(s), { mode: 'quiz', scope: { source: 'lesson' } });
    saveSession(s, loadSession(s));
    assert.equal(s.m.has('algebench.quizMode'), false);
    assert.equal(JSON.parse(s.m.get(LEARNING_MODE_KEY)!).mode, 'quiz');
});

test('a kept value that is not a mode, or not JSON, restores nothing', () => {
    assert.equal(loadSession(store({ [LEARNING_MODE_KEY]: '{"mode":"lecture"}' })), null);
    assert.equal(loadSession(store({ [LEARNING_MODE_KEY]: 'nope' })), null);
    assert.equal(loadSession(store({ [LEARNING_MODE_KEY]: '{"mode":"quiz","scope":{"source":"x"}}' }))!.scope.source, 'lesson');
});

test('the scope keeps where the lesson shows its own concepts, and only those', () => {
    const kg = { ...KG, shownAt: { Deadlock: ['scene 8, step 1'], Backoff: ['scene 9, step 2'], Mutex: ['scene 3, step 1'] } } as KnowledgeGraphContext;
    assert.deepEqual(captureScope('graph_route', undefined, kg, null).graph?.shownAt, { Deadlock: ['scene 8, step 1'], Backoff: ['scene 9, step 2'] });
    assert.deepEqual(captureScope('graph_concept', undefined, kg, null).graph, { concept: 'Backoff', shownAt: { Backoff: ['scene 9, step 2'] } });
    assert.equal(captureScope('graph_concept', undefined, KG, null).graph?.shownAt, undefined, 'none known: none kept');
});

test('a tour: the planned stops, cleaned, and the next one, moved on after each stop delivered', () => {
    assert.deepEqual(tourOf([' Mutex ', 'Deadlock', 'mutex', '', 3, 'Livelock']), { stops: ['Mutex', 'Deadlock', 'Livelock'], at: 0 });
    assert.equal(tourOf([]), undefined);
    assert.equal(tourOf('Mutex'), undefined);
    assert.equal(tourOf(Array.from({ length: 20 }, (_, i) => `c${i}`))!.stops.length, 12);
    const scope = captureScope('graph_view', undefined, KG, null, ['Livelock', 'Backoff']);
    assert.deepEqual(scope.tour, { stops: ['Livelock', 'Backoff'], at: 0 });
    assert.equal(advanceTour(scope), true);
    assert.equal(advanceTour(scope), true);
    assert.equal(scope.tour!.at, 2);
    assert.equal(advanceTour(scope), false, 'all covered: it stays at the end');
    assert.equal(advanceTour(captureScope('lesson', undefined, null, null)), false, 'no tour: nothing to move');
});

test('the concepts the tutor shows are kept with the scope (its own graph moves), once each', () => {
    const scope = captureScope('graph_concept', undefined, KG, null);
    assert.equal(noteShown(scope, 'Deadlock', ['Mutex', ' deadlock ']), true);
    assert.deepEqual(scope.shown, ['Deadlock', 'Mutex']);
    assert.equal(noteShown(scope, 'mutex'), false, 'already kept');
    assert.equal(noteShown(null, 'X'), false);
});

test('the tour moves on after the stop the reply showed, not blindly to the next', () => {
    const tour = (at: number) => captureScope('lesson', undefined, null, null, ['Mutex', 'Deadlock', 'Livelock', 'Backoff'])
        && { tour: { stops: ['Mutex', 'Deadlock', 'Livelock', 'Backoff'], at } } as never;
    const a = tour(0);
    assert.equal(advanceTour(a, ['Deadlock']), true, 'Deadlock shown, out of order');
    assert.deepEqual((a as { tour: unknown }).tour, { stops: ['Deadlock', 'Mutex', 'Livelock', 'Backoff'], at: 1 }, 'it takes the place; Mutex is still to come');
    const intro = tour(0);
    assert.equal(advanceTour(intro, ['Mutex', 'Livelock']), true, 'the subject shown to introduce the tour, then a stop given');
    assert.deepEqual((intro as { tour: unknown }).tour, { stops: ['Livelock', 'Mutex', 'Deadlock', 'Backoff'], at: 1 },
        'the stop it ended on is the one delivered; the subject is still to come');
    const b = tour(2);
    assert.equal(advanceTour(b, ['mutex']), false, 'only a covered stop: the next is still to come');
    assert.equal((b as { tour: { at: number } }).tour.at, 2);
    const c = tour(1);
    assert.equal(advanceTour(c, ['Starvation']), true, 'none of the stops: counted as the next');
    assert.deepEqual((c as { tour: unknown }).tour, { stops: ['Mutex', 'Deadlock', 'Livelock', 'Backoff'], at: 2 });
});

test('a reply to the learner moves the tour only when it showed a pending stop (they asked to go on)', () => {
    const scope = { tour: { stops: ['Mutex', 'Deadlock', 'Livelock'], at: 1 } } as never;
    assert.equal(advanceTour(scope, [], true), false, 'a question answered: the tour waits');
    assert.equal(advanceTour(scope, ['Mutex'], true), false, 'a covered stop shown again: the tour waits');
    assert.equal(advanceTour(scope, ['Deadlock'], true), true, '"continue": the next stop given');
    assert.equal((scope as { tour: { at: number } }).tour.at, 2);
});

test('tourDone: every stop covered', () => {
    assert.equal(tourDone(null), false);
    assert.equal(tourDone({ tour: { stops: ['A', 'B'], at: 1 } } as never), false);
    assert.equal(tourDone({ tour: { stops: ['A', 'B'], at: 2 } } as never), true);
});
