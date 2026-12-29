import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchLesson } from './lesson-search.js';
import type { LibraryItem } from './library.js';

const spec = {
    title: 'Interview questions',
    scenes: [
        { title: 'LRU Cache', description: 'Learn first', markdown: `${'x '.repeat(3000)}asked at Meta`, steps: [{ title: 'The problem', description: 'Evict the {{glossary:lru|oldest}} key' }, { title: 'The insight', description: 'A linked list' }] },
        { title: 'Word Break', steps: [{ title: 'The problem', description: 'Split s into words' }] },
    ],
    glossary: { 'hash map': { aliases: ['dict'], markdown: 'Keys to values in constant time.' } },
    knowledgeGraph: {
        concepts: [{ id: 'a', label: 'Trie', refs: [{ scene: 1 }, { scene: 0, step: 1 }] }, { id: 'b', label: 'Dictionary lookup' }],
        relations: [{ source: 'a', target: 'b', type: 'uses' }],
    },
};
const items = [
    { item: 'c1', kind: 'code', title: 'lru.py', where: 'the lesson', key: 'lru.py', content: { source: 'class SecretAnswer: pass' } },
    { item: 'i1', kind: 'illustration', title: 'Two pointers', where: 'scene 1, step 2', scene: 1, key: 'k', content: {} },
] as unknown as LibraryItem[];
interface Found { found: Record<string, unknown>[]; total?: number; note?: string }
const find = (query: string, scene?: number) => searchLesson(spec, items, { query, scene }) as unknown as Found;

test('a term is found by another name, with its whole text', () => {
    assert.deepEqual(find('DICT').found[0], { kind: 'term', title: 'hash map, dict', text: 'Keys to values in constant time.' });
});

test('a step says where it is, and its text has no markers', () => {
    const [best] = find('evict').found;
    assert.deepEqual([best!.kind, best!.scene, best!.step, best!.text], ['step', 1, 1, 'Evict the oldest key']);
});

test('a long text is shown around the match', () => {
    const text = String(find('meta').found[0]!.text);
    assert.match(text, /asked at Meta/);
    assert.ok(text.length < 950);
});

test('a concept has its links and where it is taught, counted from 1', () => {
    const trie = find('trie').found.find(f => f.title === 'Trie')!;
    assert.equal(trie.text, 'Trie uses Dictionary lookup');
    assert.deepEqual(trie.taught_at, [{ scene: 2 }, { scene: 1, step: 2 }]);
});

test('code is found by what is in it, and named without it', () => {
    const [best] = find('SecretAnswer').found;
    assert.deepEqual(best, { kind: 'code', title: 'lru.py', item: 'c1', where: 'the lesson' });
});

test('within one scene; a common word counts for less than a rare one', () => {
    assert.deepEqual(find('problem', 2).found.map(f => [f.scene, f.step]), [[2, 1]]);
    assert.equal(find('the problem split').found[0]!.scene, 2);
});

test('of equal matches a scene comes before a step', () => {
    const lesson = { scenes: [{ title: 'Limits', steps: [{ title: 'Sliding window log' }] }, { title: 'Sliding window' }] };
    assert.deepEqual((searchLesson(lesson, [], { query: 'sliding window' }) as unknown as Found).found.map(f => f.kind), ['scene', 'step']);
});

test('nothing found says what to try', () => {
    const none = find('quaternion');
    assert.deepEqual(none.found, []);
    assert.match(none.note!, /own language/);
});

test('without words: the lesson, a scene, or a step', () => {
    const all = searchLesson(spec, items, {}) as { scenes: unknown[]; terms: string[] };
    assert.deepEqual([all.scenes[1], all.terms], [{ scene: 2, title: 'Word Break', steps: ['The problem'] }, ['hash map']]);
    const scene = searchLesson(spec, items, { scene: 1 }) as { document: string; steps: unknown[]; visuals: { item: string }[] };
    assert.ok(scene.document.length <= 3000 && scene.steps.length === 2 && scene.visuals[0]!.item === 'i1');
    const step = searchLesson(spec, items, { scene: 1, step: 1 });
    assert.deepEqual([step.title, step.about, step.of_steps, 'visuals' in step], ['The problem', 'Evict the oldest key', 2, false]);
    assert.throws(() => searchLesson(spec, items, { scene: 3 }), /from 1 to 2/);
    assert.throws(() => searchLesson(null, [], {}), /No lesson/);
});
