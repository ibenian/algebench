// The Knowledge Graph and glossary of the Database Systems Laboratory hold together: every concept has a definition and a
// step that teaches it, every step belongs to a concept, and no glossary name is used twice.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

type Concept = { id: string; glossary: string; refs: { scene: number; step: number; label?: string }[] };
const lesson = JSON.parse(readFileSync(new URL('../../../scenes/draft/database-systems-lab.json', import.meta.url), 'utf8')) as {
    scenes: { id: string; steps: { id: string; title: string }[] }[]; glossary: Record<string, { aliases?: string[] }>;
    knowledgeGraph: { mainConcept: string; concepts: Concept[]; relations: { source: string; target: string; type: string }[] };
};
const { concepts, relations, mainConcept } = lesson.knowledgeGraph, ids = new Set(concepts.map(c => c.id));

test('every concept is defined, taught and connected', () => {
    assert.equal(ids.size, concepts.length);
    assert.ok(ids.has(mainConcept));
    for (const c of concepts) {
        assert.ok(lesson.glossary[c.glossary], `${c.id}: no glossary entry ${c.glossary}`);
        assert.ok(c.refs.length, `${c.id} is taught nowhere`);
        for (const r of c.refs) assert.equal(r.label, lesson.scenes[r.scene]!.steps[r.step]!.title, `${c.id}: a place without its step's title`);
        assert.ok(relations.some(r => r.source === c.id || r.target === c.id), `${c.id} is connected to nothing`);
    }
});

test('relations join known concepts, once each', () => {
    const seen = new Set<string>();
    for (const r of relations) {
        assert.ok(ids.has(r.source) && ids.has(r.target) && r.source !== r.target, JSON.stringify(r));
        const key = `${r.source}|${r.type}|${r.target}`;
        assert.ok(!seen.has(key), key);seen.add(key);
    }
});

test('every step belongs to a concept', () => {
    const taught = new Set(concepts.flatMap(c => c.refs.map(r => `${r.scene}/${r.step}`)));
    const left = lesson.scenes.flatMap((s, i) => s.steps.flatMap((t, k) => taught.has(`${i}/${k}`) ? [] : [`${s.id}/${t.id}`]));
    assert.deepEqual(left, []);
});

test('no glossary name is used twice', () => {
    const names = Object.entries(lesson.glossary).flatMap(([key, e]) => [key, ...(e.aliases ?? [])]).map(n => n.toLowerCase());
    assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), []);
});
