// The ids of illustrations and animations: the same from an address on every load and in the server's twin, kept once
// written, never shared by two, and new for what is generated or copied.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { copiedVisual, generatedVisual, identify, isVisualId, lessonVisuals, notebookVisuals, rememberVisual, stampBuilt, stampLesson, stampNotebook, stampPin, withoutIdentity } from '/visual-identity.js';

const fixture = JSON.parse(readFileSync(new URL('../tests/fixtures/visual-ids.json', import.meta.url), 'utf8'));
const byAddress = (lesson: unknown) => Object.fromEntries(lessonVisuals(lesson).map(s => [s.address, s.content.id]));

test('a lesson gets the ids its Python twin gives it, once: a second pass changes nothing', () => {
    const lesson = structuredClone(fixture.lesson);
    stampLesson(lesson, fixture.lessonId);
    assert.deepEqual(byAddress(lesson), fixture.ids);
    const again = structuredClone(lesson);
    assert.equal(stampLesson(again, fixture.lessonId), 0);
    assert.deepEqual(again, lesson);
});

test('naming changes nothing but the id, and puts it first', () => {
    const lesson = structuredClone(fixture.lesson);
    stampLesson(lesson, 'x');
    const d = lesson.scenes[0].steps[0].structure;
    assert.deepEqual(Object.keys(d), ['id', 'title']);
    assert.deepEqual(withoutIdentity(d), {title: 'one'});
});

test('a draft and the lesson it is published as have the same ids; another lesson has others', () => {
    const ids = (as: string) => { const l = {scenes: [{id: 's', steps: [{id: 't', structure: {}}]}]};stampLesson(l, as);return byAddress(l); };
    assert.deepEqual(ids('draft/graphs'), ids('graphs'));
    assert.notDeepEqual(ids('graphs'), ids('trees'));
});

test('an illustration keeps its id when it is edited, moved, or another is put before it', () => {
    const lesson = {scenes: [{id: 's', steps: [{id: 't', illustrations: [{title: 'first'}] as Record<string, unknown>[]}]}]};
    stampLesson(lesson, 'l');
    const list = lesson.scenes[0]!.steps[0]!.illustrations, first = list[0]!, id = first.id;
    first.title = 'edited';
    list.unshift({title: 'before it'});
    assert.equal(stampLesson(lesson, 'l'), 1);
    assert.equal(first.id, id);
    assert.ok(isVisualId(list[0]!.id));
    assert.notEqual(list[0]!.id, id);
});

const diagram = () => ({title: 'd', items: [{kind: 'array', id: 'a', items: [1]}]});
const animation = () => ({title: 'm', scene: {items: []}, steps: []});
const oldNotebook = () => ({id: 'nb-1', cells: [
    {id: 'c1', type: 'diagram', diagram: diagram()}, {id: 'c2', type: 'animation', animation: animation()},
    {id: 'c3', type: 'question', question: {visual: {diagram: diagram()}, options: [{id: 'A', visual: {diagram: diagram()}}, {id: 'B'}]},
        evaluation: {id: 'ev2', visual: {diagram: diagram(), animation: animation()}}, attempts: [{evaluation: {id: 'ev1', visual: {animation: animation()}}}]},
    {id: 'c4', type: 'text', markdown: 'no visual'},
]});

test('a notebook kept before there were ids: every visual is named, its own id for each, the same on every read', () => {
    const a = oldNotebook(), b = oldNotebook();
    assert.equal(stampNotebook(a), 7);
    stampNotebook(b);
    assert.deepEqual(a, b);
    const slots = notebookVisuals(a);
    assert.deepEqual(slots.map(s => s.address), ['cells/c1/diagram', 'cells/c2/animation', 'cells/c3/question/diagram', 'cells/c3/options/A/diagram',
        'cells/c3/evaluation/diagram', 'cells/c3/evaluation/animation', 'cells/c3/attempts/ev1/animation']);
    assert.equal(new Set(slots.map(s => s.content.id)).size, 7);
    assert.ok(slots.every(s => String(s.content.id).startsWith(s.kind)));
});

test('a pin kept before there were ids is named once, by its place and what it draws', () => {
    const pin = (title: string) => { const r = {id: 'ill-x', where: 'l|a.py', diagram: {title} as Record<string, unknown>};stampPin('illustration', r, r.diagram);return r.diagram.id; };
    assert.equal(pin('one'), pin('one'));
    assert.notEqual(pin('one'), pin('two'));
});

test('generated content gets a new id each time, never the one a model wrote, and is found by it', () => {
    const a = identify('illustration', {id: 'illustration-' + '0'.repeat(32), title: 'x'}), b = identify('illustration', {title: 'x'});
    assert.ok(isVisualId(a.id) && isVisualId(b.id));
    assert.notEqual(a.id, b.id);
    assert.notEqual(a.id, 'illustration-' + '0'.repeat(32));
    assert.equal(generatedVisual(a.id)!.content, a);
    const asked = rememberVisual('illustration', {...a, prompt: 'draw it'});
    assert.equal(generatedVisual(a.id)!.content, asked);
});

test('a scene a model built is named anew; what was named stays', () => {
    const l = {scenes: [{id: 's', steps: [{id: 't', structure: {title: 'a'} as Record<string, unknown>}]}]};
    stampBuilt(l);
    const id = l.scenes[0]!.steps[0]!.structure.id;
    assert.ok(isVisualId(id));
    stampBuilt(l);
    assert.equal(l.scenes[0]!.steps[0]!.structure.id, id);
});

test("into a notebook: generated content keeps its id, a lesson's illustration becomes a copy that says whose it is", () => {
    const lesson = structuredClone(fixture.lesson);
    stampLesson(lesson, 'l');
    const own = lesson.scenes[0].steps[0].structure, made = identify('illustration', diagram());
    assert.equal(copiedVisual('illustration', made, lesson), made);
    const copy = copiedVisual('illustration', structuredClone(own), lesson);
    assert.ok(isVisualId(copy.id) && copy.id !== own.id);
    assert.equal(copy.copiedFrom, own.id);
    assert.deepEqual(withoutIdentity(copy), withoutIdentity(own));
    const bare = copiedVisual('illustration', diagram() as Record<string, unknown>, null);
    assert.ok(isVisualId(bare.id));
    assert.equal('copiedFrom' in bare, false);
});
