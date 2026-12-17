// One content, two ways to it: by id and by address, in the open lesson, other lessons, pins, notebooks and what was
// made on the page. Nothing is written, and the content returned is the stored one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createVisualResolver, type VisualSources } from '/visual-resolver.js';
import { identify, lessonVisuals, stampLesson, stampNotebook } from '/visual-identity.js';

const shape = (id: string) => ({title: id, items: [{kind: 'array', id, items: [1, 2]}], links: []});
const lessonJson = () => ({scenes: [{id: 'locks', steps: [{id: 'meet', structure: shape('a'), illustrations: [shape('b'), shape('c')]}, {title: 'no id', structure: shape('d')}]}],
    codeFiles: [{id: 'f/1', structure: shape('e'), recipe: shape('r'), illustrations: [shape('g')]}]});

function setup(over: Partial<VisualSources> = {}) {
    const open = lessonJson(), other = lessonJson();
    stampLesson(open, 'draft/open');stampLesson(other, 'other');
    const nb = {id: 'nb-1', cells: [{id: 'c1', type: 'diagram', diagram: shape('n')}, {id: 'c2', type: 'animation', animation: {scene: shape('m'), steps: []}}]};
    stampNotebook(nb);
    const pinA = {id: 'anim-c9', animation: {id: 'animation-' + 'a'.repeat(32), scene: shape('p'), steps: []}}, pinI = {id: 'ill-7', diagram: {id: 'illustration-' + 'b'.repeat(32), ...shape('q')}};
    const asked: string[] = [];
    const src: VisualSources = {
        openLesson: () => ({id: 'draft/open', spec: open}),
        async lesson(id) { asked.push(id);return id === 'other' ? other : null; },
        async locate(id) { const s = lessonVisuals(other).find(x => x.content.id === id);return s ? {lesson: 'other', address: s.address} : null; },
        illustrations: {get: async id => id === pinI.id ? pinI : null, all: async () => [pinI]},
        animations: {get: async id => id === pinA.id ? pinA : null, all: async () => [pinA]},
        notebooks: {get: async id => id === nb.id ? nb : null, list: async () => [nb]},
        activities: {get: async () => null},
        ...over,
    };
    return {open, other, nb, pinA, pinI, asked, resolve: createVisualResolver(src)};
}

test('every visual: its id and its address give the same content, and the stored object itself', async () => {
    const {open, other, nb, pinA, pinI, resolve} = setup();
    const before = JSON.stringify([open, other, nb, pinA, pinI]);
    const all: [string, Record<string, unknown>][] = [
        ...lessonVisuals(open).map(s => [`lesson/draft%2Fopen/${s.address}`, s.content] as [string, Record<string, unknown>]),
        ...lessonVisuals(other).map(s => [`lesson/other/${s.address}`, s.content] as [string, Record<string, unknown>]),
        ['notebooks/nb-1/cells/c1/diagram', nb.cells[0]!.diagram!], ['notebooks/nb-1/cells/c2/animation', nb.cells[1]!.animation!],
        ['pins/illustrations/ill-7', pinI.diagram], ['pins/animations/anim-c9', pinA.animation],
    ];
    assert.equal(all.length, 7 + 7 + 4);
    for (const [address, content] of all) {
        const there = await resolve(address), named = await resolve(String(content.id));
        assert.equal(there?.content, content, address);
        assert.equal(named?.content, content, address);
        assert.equal(there!.address, address);
        assert.deepEqual(named, there);
    }
    assert.equal(JSON.stringify([open, other, nb, pinA, pinI]), before);
});

test('a scene, step, file or cell named by position is the one named by id', async () => {
    const {resolve} = setup();
    for (const [by, id] of [['lesson/draft%2Fopen/scenes/0/steps/0/illustrations/1', 'lesson/draft%2Fopen/scenes/locks/steps/meet/illustrations/1'],
        ['lesson/draft%2Fopen/codeFiles/0/recipe', 'lesson/draft%2Fopen/codeFiles/f%2F1/recipe'], ['notebooks/nb-1/cells/1/animation', 'notebooks/nb-1/cells/c2/animation'],
        ['lesson/draft%2Fopen/scenes/locks/steps/1/structure', 'lesson/draft%2Fopen/scenes/locks/steps/1/structure']] as const)
        assert.equal((await resolve(by))!.address, id);
});

test('an element keeps its own address, from either kind of reference; one that is not there is nothing', async () => {
    const {open, pinA, resolve} = setup(), d = open.scenes[0]!.steps[0]!.structure as Record<string, unknown>;
    assert.equal((await resolve(`${String(d.id)}#a.1`))!.element, 'a.1');
    assert.equal((await resolve('lesson/draft%2Fopen/scenes/locks/steps/meet/structure#a.1'))!.element, 'a.1');
    assert.equal((await resolve(`${pinA.animation.id}#p.0`))!.element, 'p.0');
    assert.equal(await resolve(`${String(d.id)}#a.9`), null);
});

test('content made on this page is found until it is kept elsewhere', async () => {
    const {resolve} = setup(), made = identify('animation', {scene: shape('z'), steps: []});
    const r = await resolve(made.id);
    assert.equal(r!.content, made);
    assert.equal(r!.address, `made/${made.id}`);
    assert.equal((await resolve(r!.address))!.content, made);
});

test('what is not there, or a store that cannot be read, gives null and throws nothing', async () => {
    const fails = {get: async () => { throw new Error('no IndexedDB'); }, all: async () => { throw new Error('no IndexedDB'); }, list: async () => { throw new Error('no IndexedDB'); }};
    const {resolve, open} = setup({illustrations: fails, animations: fails, notebooks: fails, locate: async () => { throw new Error('offline'); }});
    for (const ref of ['', 'illustration-' + '9'.repeat(32), 'animation-' + '9'.repeat(32), 'illustration-9', 'lesson/none/scenes/0/steps/0/structure', 'lesson/draft%2Fopen/scenes/locks',
        'lesson/%E0%A4%A/x', 'pins/illustrations/none', 'pins/other/x', 'notebooks/nb-1/cells/c1/diagram', 'elsewhere/1'])
        assert.equal(await resolve(ref), null, ref);
    assert.ok(await resolve(String((open.codeFiles[0]!.recipe as Record<string, unknown>).id)));
});

test("another lesson is read only when the reference is to it; the open one is never fetched", async () => {
    const {open, other, asked, resolve} = setup();
    await resolve(String((open.codeFiles[0]!.recipe as Record<string, unknown>).id));
    await resolve('lesson/draft%2Fopen/codeFiles/0/recipe');
    assert.deepEqual(asked, []);
    await resolve(String((other.codeFiles[0]!.recipe as Record<string, unknown>).id));
    assert.deepEqual(asked, ['other']);
});
