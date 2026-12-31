// node:test — knowledge-graph parsing, validation and cross-lesson merging,
// including the real demo lessons.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
    conceptAtPlace, conceptForGlossaryKey, conceptSearchText, conceptsTaughtAt, createKnowledgeGraph, mergeIntoGraph, parseLessonKnowledgeGraph, relationId, relationInfo, type ConceptData,
} from '/graph-explorer/knowledge-model.js';
import { GraphViewModel } from '/graph-explorer/view-model.js';

const LESSON = { lessonId: 'draft/demo', lessonTitle: 'Demo', draft: true };

test('a lesson without a knowledgeGraph block yields nothing and no issues (backward compatible)', () => {
    const p = parseLessonKnowledgeGraph(undefined, LESSON);
    assert.deepEqual(p, { concepts: [], relations: [], issues: [] });
});

test('valid concepts and typed, directed relations parse with stable ids', () => {
    const p = parseLessonKnowledgeGraph({
        focus: 'b',
        concepts: [
            { id: 'a', label: 'A', category: 'problem', refs: [{ scene: 0 }, { scene: 1, step: 2, label: 'here' }] },
            { id: 'b', label: 'B', definition: 'Bee' },
        ],
        relations: [{ source: 'b', target: 'a', type: 'solves', description: 'why' }],
    }, LESSON);
    assert.deepEqual(p.issues, []);
    assert.equal(p.mainConcept, 'b');
    assert.equal(p.concepts[0]!.data.lessons[0]!.places[0]!.step, -1, 'omitted step = scene base view');
    assert.deepEqual(p.concepts[0]!.data.lessons[0]!.places[1], { scene: 1, step: 2, label: 'here' });
    const r = p.relations[0]!;
    assert.equal(r.id, relationId('b', 'solves', 'a'));
    assert.equal(r.id, 'b|solves|a');
    assert.equal(r.source, 'b'); assert.equal(r.target, 'a'); assert.equal(r.type, 'solves');
});

test('malformed entries are dropped with an issue, never thrown', () => {
    const p = parseLessonKnowledgeGraph({
        focus: 'nope',
        concepts: [
            { id: 'a', label: 'A' },
            { id: 'a', label: 'dup' },             // duplicate in one lesson
            { id: '', label: 'no id' },
            { id: 'nolabel' },
            'not an object',
            { id: 'r', label: 'R', refs: [{ scene: -1 }, { scene: 0, step: 'x' }] },
        ],
        relations: [
            { source: 'a', target: 'ghost', type: 'uses' },     // unknown endpoint: never fabricated
            { source: 'a', target: 'a', type: 'uses' },         // self relation
            { source: 'a', target: 'r', type: 'Bad Type' },
            { source: 'a', target: 'r', type: 'uses' },
            { source: 'a', target: 'r', type: 'uses' },         // duplicate
        ],
    }, LESSON);
    assert.deepEqual(p.concepts.map((c) => c.id), ['a', 'r']);
    assert.equal(p.concepts[1]!.data.lessons[0]!.places.length, 0);
    assert.deepEqual(p.relations.map((r) => r.id), ['a|uses|r']);
    assert.equal(p.mainConcept, undefined);
    for (const frag of ['duplicate concept', 'invalid id', 'missing label', 'unknown concept', 'cannot relate to itself',
                        'lowercase-kebab', 'duplicate relation', 'is not a known concept']) {
        assert.ok(p.issues.some((m) => m.includes(frag)), `issue mentioning "${frag}"`);
    }
    assert.deepEqual(parseLessonKnowledgeGraph([], LESSON).issues, ['"knowledgeGraph" must be an object']);
});

test('glossary definitions are used only through an explicit key', () => {
    const glossary = { deque: { term: 'Deque', markdown: 'double-ended queue' } };
    const p = parseLessonKnowledgeGraph({
        concepts: [
            { id: 'x', label: 'Deque' },                        // same label, no key: NOT linked
            { id: 'y', label: 'Q', glossary: 'deque' },
            { id: 'z', label: 'Z', glossary: 'missing' },
        ],
    }, { ...LESSON, glossary });
    assert.equal(p.concepts[0]!.data.definition, undefined);
    assert.equal(p.concepts[1]!.data.definition, 'double-ended queue');
    assert.ok(p.issues.some((m) => m.includes('"missing" not found')));
});

test('the same concept id in two lessons merges; labels and aliases never merge', () => {
    const kg = createKnowledgeGraph();
    const l1 = parseLessonKnowledgeGraph({
        concepts: [{ id: 'dsa.deque', label: 'Deque', refs: [{ scene: 1 }] }, { id: 'dsa.stack', label: 'Stack' }],
        relations: [{ source: 'dsa.stack', target: 'dsa.deque', type: 'specializes' }],
    }, { lessonId: 'one', lessonTitle: 'One' });
    let patches = 0;
    kg.subscribe(() => patches++);
    mergeIntoGraph(kg, l1);
    // Parsed after lesson one is in the store, so its relation may use dsa.stack.
    const l2 = parseLessonKnowledgeGraph({
        concepts: [
            { id: 'dsa.deque', label: 'Double-ended queue', definition: 'later def' },
            { id: 'other.stack', label: 'Stack' },                 // same label, different id: separate concept
        ],
        relations: [{ source: 'dsa.stack', target: 'dsa.deque', type: 'specializes' }],
    }, { lessonId: 'two', lessonTitle: 'Two' }, (id) => kg.hasNode(id));
    const res = mergeIntoGraph(kg, l2);
    assert.equal(patches, 2, 'one patch per merged lesson');
    assert.equal(kg.nodeCount, 3);
    const deque = kg.getNode('dsa.deque')!.data;
    assert.equal(deque.label, 'Deque', 'first label kept');
    assert.ok(res.issues.some((m) => m.includes('labelled "Deque" elsewhere')));
    assert.equal(deque.definition, 'later def', 'missing definition filled from another lesson');
    assert.deepEqual(deque.lessons.map((l) => l.lessonId), ['one', 'two']);
    assert.equal(kg.edgeCount, 1, 'the same relation asserted twice is one edge');
    assert.deepEqual(kg.getEdge('dsa.stack|specializes|dsa.deque')!.data.lessons, ['one', 'two']);
    // idempotent: merging the same lesson again changes nothing
    const again = mergeIntoGraph(kg, l1);
    assert.equal(again.conceptsAdded, 0);
    assert.equal(patches, 2, 'no-op merge publishes nothing');
});

test('relation vocabulary has inverse readings; unknown types still render', () => {
    assert.equal(relationInfo('uses').inverse, 'is used by');
    assert.equal(relationInfo('prerequisite-of').kind, 'dependency');
    assert.equal(relationInfo('cites-heavily').verb, 'cites heavily');
});

test('a block carrying the removed liveUpdateExample field gets no special treatment', () => {
    // The demo moved to a test fixture + the runtime API; the parser ignores the
    // key (strict schema validation rejects it — tests/test_knowledge_graph_api.py).
    const p = parseLessonKnowledgeGraph({
        concepts: [{ id: 'a', label: 'A' }],
        liveUpdateExample: { concepts: [{ id: 'b', label: 'B' }] },
    }, LESSON);
    assert.deepEqual(p.concepts.map((c) => c.id), ['a']);
    assert.equal('liveUpdate' in p, false);
});

// ---------- the real lesson files ----------

const ROOT = join(import.meta.dirname, '..', '..');
function lessonFiles(): string[] {
    const dir = join(ROOT, 'scenes');
    return [
        ...readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => join(dir, f)),
        ...readdirSync(join(dir, 'draft')).filter((f) => f.endsWith('.json')).map((f) => join(dir, 'draft', f)),
    ];
}

test('every lesson knowledgeGraph block in scenes/ parses without issues', () => {
    let withGraph = 0;
    const kg = createKnowledgeGraph();
    const parsed = [];
    for (const f of lessonFiles()) {
        const spec = JSON.parse(readFileSync(f, 'utf8'));
        if (spec.knowledgeGraph === undefined) continue;
        withGraph++;
        const p = parseLessonKnowledgeGraph(spec.knowledgeGraph, { lessonId: f, lessonTitle: spec.title, glossary: spec.glossary }, () => true);
        assert.deepEqual(p.issues, [], f);
        parsed.push(p);
    }
    assert.ok(withGraph >= 1, 'the demo lesson carries a graph');
    for (const p of parsed) mergeIntoGraph(kg, { concepts: p.concepts, relations: [] });
    for (const p of parsed) assert.deepEqual(mergeIntoGraph(kg, { concepts: [], relations: p.relations }).issues, []);
});

test('demo lesson: the expected concepts and accurate typed relations', () => {
    const spec = JSON.parse(readFileSync(join(ROOT, 'scenes/draft/parenthesis-validation.json'), 'utf8'));
    const p = parseLessonKnowledgeGraph(spec.knowledgeGraph,
        { lessonId: 'draft/parenthesis-validation', lessonTitle: spec.title, draft: true, glossary: spec.glossary });
    assert.deepEqual(p.issues, []);
    const labels = p.concepts.map((c) => c.data.label);
    for (const l of ['Balanced Brackets', 'Stack', 'LIFO Order', 'Matching Pair', 'Nesting Depth', 'Unmatched Closer',
                     'Empty Stack at the End', 'Bracket Repair', 'Dyck Language', 'Pushdown Automaton']) assert.ok(labels.includes(l), l);
    assert.equal(p.mainConcept, 'dsa.balanced-brackets');
    const types = new Set(p.relations.map((r) => r.type));
    assert.ok(types.size >= 6, 'not every connection is a prerequisite');
    assert.ok(p.relations.some((r) => r.id === 'dsa.stack|specializes|dsa.deque'));
    assert.ok(p.relations.some((r) => r.id === 'dsa.stack|maintains|dsa.lifo-order'));
    assert.ok(p.relations.some((r) => r.id === 'dsa.balanced-brackets|prerequisite-of|dsa.bracket-repair'));
    // every concept ref points at a real scene/step of the lesson
    for (const c of p.concepts) {
        for (const place of c.data.lessons[0]?.places ?? []) {
            const scene = spec.scenes[place.scene];
            assert.ok(scene, `${c.id} scene ${place.scene}`);
            assert.ok(place.step < (scene.steps?.length ?? 0), `${c.id} step ${place.step}`);
        }
    }
    // every scene is taught by some concept, so navigation always has a focus
    const covered = new Set(p.concepts.flatMap((c) => (c.data.lessons[0]?.places ?? []).map((pl) => pl.scene)));
    spec.scenes.forEach((_s: unknown, i: number) => assert.ok(covered.has(i), `scene ${i} has a concept`));
    // the glossary-linked definitions resolved
    assert.ok(p.concepts.find((c) => c.id === 'dsa.stack')!.data.definition!.includes('last-in, first-out'));
    assert.ok(p.concepts.find((c) => c.id === 'cs.dyck-language')!.data.definition!.includes('context-free'));
    assert.equal(spec.knowledgeGraph.liveUpdateExample, undefined, 'no demo payload in production lesson content');
    assert.ok(!p.concepts.some((c) => c.id === 'dsa.html-tag-matching'), 'the demo concept is not lesson content');
});

test('conceptAtPlace: exact step, else nearest earlier step, else the scene; ties to the main concept', () => {
    const p = parseLessonKnowledgeGraph({
        focus: 'b',
        concepts: [
            { id: 'a', label: 'A', refs: [{ scene: 0 }, { scene: 1 }] },
            { id: 'b', label: 'B', refs: [{ scene: 1 }, { scene: 1, step: 3 }] },
            { id: 'c', label: 'C', refs: [{ scene: 0, step: 1 }] },
            { id: 'd', label: 'D', refs: [{ scene: 0, step: 1 }] },
        ],
    }, LESSON);
    const at = (scene: number, step: number) => conceptAtPlace(p.concepts, LESSON.lessonId, scene, step, p.mainConcept);
    assert.equal(at(0, -1), 'a', 'scene base view → scene-level ref');
    assert.equal(at(0, 0), 'a', 'no step ref yet → scene-level ref');
    assert.equal(at(0, 1), 'c', 'exact step ref; authored order breaks the tie');
    assert.equal(at(0, 5), 'c', 'later steps keep the nearest earlier step ref');
    assert.equal(at(1, -1), 'b', 'scene-level tie → the lesson main concept');
    assert.equal(at(1, 2), 'b', 'tie-break also applies to the scene-level fallback');
    assert.equal(at(1, 3), 'b');
    assert.equal(at(2, 0), null, 'nothing references this scene');
    assert.equal(conceptAtPlace(p.concepts, 'other-lesson', 0, 1), null, 'only this lesson\'s refs count');
});

test('search finds a concept by its other names, a function with or without its underscores', () => {
    const p = parseLessonKnowledgeGraph({ concepts: [
        { id: 'keep', label: 'Non-overlapping Intervals', aliases: ['erase_overlaps', 'LC 435', 7] }] }, LESSON);
    const data = p.concepts[0]!.data;
    assert.deepEqual(data.aliases, ['erase_overlaps', 'LC 435']);
    for (const q of ['erase_over', 'erase overlaps', 'lc 435']) assert.ok(conceptSearchText('keep', data).includes(q), q);
});

test('search finds a concept by the title of a step that teaches it, the main one there ranked first', () => {
    const kg = createKnowledgeGraph();
    const title = 'Merge Intervals: Keep as many as possible';
    mergeIntoGraph(kg, parseLessonKnowledgeGraph({ concepts: [
        { id: 'a-greedy', label: 'Greedy', refs: [{ scene: 0, step: 1, label: title }] },
        { id: 'keep', label: 'Non-overlapping', refs: [{ scene: 0, step: 1, label: title, main: true }] },
        { id: 'merge', label: 'Merge Intervals' }, { id: 'other', label: 'Other' }] }, LESSON));
    const vm = new GraphViewModel(kg, { graphType: 'knowledge', contextId: 'x', searchText: (n) => conceptSearchText(n.id, n.data) });
    assert.deepEqual(vm.search('as many as'), ['keep', 'a-greedy']);
    assert.deepEqual(vm.search('merge intervals'), ['merge', 'keep', 'a-greedy'], 'a name before a title');
});

test('a ref marked main leads its place: the concept shown there, and the first counted', () => {
    const p = parseLessonKnowledgeGraph({
        focus: 'greedy',
        concepts: [
            { id: 'greedy', label: 'Greedy', refs: [{ scene: 0 }, { scene: 0, step: 1 }] },
            { id: 'merge', label: 'Merge Intervals', category: 'problem', refs: [{ scene: 0, main: true }] },
            { id: 'free', label: 'Free Time', category: 'problem', refs: [{ scene: 0 }, { scene: 0, step: 2 }] },
            { id: 'keep', label: 'Non-overlapping', category: 'problem', refs: [{ scene: 0 }, { scene: 0, step: 1, main: true }] },
        ],
    }, LESSON);
    const at = (step: number) => conceptAtPlace(p.concepts, LESSON.lessonId, 0, step, p.mainConcept);
    assert.equal(at(1), 'keep');
    assert.equal(at(3), 'free', 'a nearer step still wins over a main one further back');
    assert.equal(at(-1), 'merge');
    const taught = (step: number) => conceptsTaughtAt(p.concepts, LESSON.lessonId, 0, step);
    assert.deepEqual(taught(1), ['keep', 'greedy'], 'its own problem, and none of the scene\'s others');
    assert.deepEqual(taught(0), ['merge'], 'only the scene\'s main problem');
});

test('demo lesson: navigation maps scenes/steps to the concept being taught', () => {
    const spec = JSON.parse(readFileSync(join(ROOT, 'scenes/draft/parenthesis-validation.json'), 'utf8'));
    const id = 'draft/parenthesis-validation';
    const p = parseLessonKnowledgeGraph(spec.knowledgeGraph, { lessonId: id, lessonTitle: spec.title, glossary: spec.glossary });
    const at = (scene: number, step: number) => conceptAtPlace(p.concepts, id, scene, step, p.mainConcept);
    assert.equal(at(0, -1), 'dsa.balanced-brackets', 'scene base view → the scene-level ref');
    assert.equal(at(0, 0), 'dsa.stack', 'the step ref wins once the step is shown');
    assert.equal(at(2, 0), 'dsa.lifo-order');
    assert.equal(at(3, 0), 'dsa.unmatched-closer');
    assert.equal(at(4, 0), 'dsa.empty-stack-at-end');
    assert.equal(at(8, 0), 'dsa.nesting-depth');
    assert.equal(at(12, 0), 'dsa.bracket-repair');
});

test('glossary key → concept: explicit link only, and only within the current lesson', () => {
    const kg = createKnowledgeGraph();
    mergeIntoGraph(kg, parseLessonKnowledgeGraph({
        concepts: [{ id: 'dsa.deque', label: 'Deque', glossary: 'deque' }, { id: 'x', label: 'Sliding window' }],
    }, { lessonId: 'one', lessonTitle: 'One', glossary: { deque: { markdown: 'd' } } }));
    mergeIntoGraph(kg, parseLessonKnowledgeGraph({
        concepts: [{ id: 'other.window', label: 'Window', glossary: 'window' }],
    }, { lessonId: 'two', lessonTitle: 'Two', glossary: { window: { markdown: 'w' } } }));
    assert.equal(conceptForGlossaryKey(kg, 'one', 'deque'), 'dsa.deque');
    assert.equal(conceptForGlossaryKey(kg, 'one', 'sliding window'), null, 'a matching label is not a link');
    assert.equal(conceptForGlossaryKey(kg, 'one', 'window'), null, "another lesson's key does not count");
    assert.equal(conceptForGlossaryKey(kg, 'two', 'window'), 'other.window');
    assert.equal(conceptForGlossaryKey(kg, '', 'deque'), null);
});

test('mainConcept: the lesson default focus; the deprecated "focus" alias still works', () => {
    const concepts = [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }];
    assert.equal(parseLessonKnowledgeGraph({ mainConcept: 'b', concepts }, LESSON).mainConcept, 'b');
    const legacy = parseLessonKnowledgeGraph({ focus: 'b', concepts }, LESSON);
    assert.equal(legacy.mainConcept, 'b', 'old lesson files keep working');
    assert.deepEqual(legacy.issues, []);
    const both = parseLessonKnowledgeGraph({ mainConcept: 'a', focus: 'b', concepts }, LESSON);
    assert.equal(both.mainConcept, 'a', 'mainConcept wins');
    assert.ok(both.issues.some((m) => m.includes('disagree')));
    const bad = parseLessonKnowledgeGraph({ mainConcept: 'zz', concepts }, LESSON);
    assert.ok(bad.issues.some((m) => m.startsWith('mainConcept "zz"')));
});

test('conceptsTaughtAt: this step\'s concepts and the scene\'s problem, not its whole background', () => {
    const c = (id: string, category: string, places: [number, number][], lessonId = 'l') =>
        ({ id, data: { category, lessons: [{ lessonId, places: places.map(([scene, step]) => ({ scene, step })) }] } as unknown as ConceptData });
    const all = [c('bfs', 'technique', [[0, -1]]), c('islands', 'problem', [[0, -1]]), c('uf', 'data-structure', [[0, -1], [0, 4]]),
        c('dfs', 'technique', [[1, -1]]), c('stack', 'data-structure', [[1, -1]]), c('other', 'problem', [[0, 4]], 'm')];
    assert.deepEqual(conceptsTaughtAt(all, 'l', 0, 4), ['islands', 'uf']);
    assert.deepEqual(conceptsTaughtAt(all, 'l', 0, 1), ['islands']);
    assert.deepEqual(conceptsTaughtAt(all, 'l', 1, 2), ['dfs'], 'nothing closer: the scene\'s first');
    assert.deepEqual(conceptsTaughtAt(all, 'l', 7, 0), []);
});
