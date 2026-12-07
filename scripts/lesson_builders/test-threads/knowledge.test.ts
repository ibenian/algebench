import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scenarios } from './scenarios.js';
import { sceneGroups } from './build.js';
import { knowledgeGraph } from './knowledge.js';

type Kg = { mainConcept: string; concepts: { id: string; refs: { scene: number; step?: number }[] }[]; relations: { source: string; target: string }[] };

test('every concept a run lists is in the Knowledge Graph, with a place in the lesson', () => {
    const groups = sceneGroups(scenarios());
    const kg = knowledgeGraph(groups) as unknown as Kg;
    const ids = new Set(kg.concepts.map(c => c.id));
    assert.equal(ids.size, kg.concepts.length, 'concept ids are unique');
    assert.ok(ids.has(kg.mainConcept));
    for (const c of kg.concepts) {
        assert.ok(c.refs.length, `${c.id} has a place`);
        for (const r of c.refs) {
            const g = groups[r.scene];
            assert.ok(g, `${c.id}: scene ${r.scene} exists`);
            if (r.step !== undefined) assert.ok(r.step < g.length, `${c.id}: step ${r.step} exists`);
        }
    }
    for (const r of kg.relations) assert.ok(ids.has(r.source) && ids.has(r.target), `${r.source} -> ${r.target}`);
});

test('every concept links to a glossary entry that defines it', async () => {
    const { glossary } = await import('./knowledge.js');
    const g = glossary() as Record<string, { markdown: string }>;
    const kg = knowledgeGraph(sceneGroups(scenarios())) as unknown as { concepts: { id: string; glossary: string }[] };
    for (const c of kg.concepts) assert.ok(g[c.glossary]?.markdown, `${c.id} -> ${c.glossary}`);
    for (const key of Object.keys(g)) assert.ok(!key.includes('_'), `${key}: no underscores in keys`);
});
