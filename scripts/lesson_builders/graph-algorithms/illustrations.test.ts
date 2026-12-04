// Every illustration and recipe of the graph-algorithms lesson draws without a problem (bad addresses, unknown kinds,
// a caption too long), and each function's part scopes cleanly for Type along's Visual Cue.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeDiagram } from '/structure/model.js';
import { scopeDiagram } from '/structure/scope.js';
import { GRAPH_ILLUSTRATIONS } from './illustrations.ts';

for (const [id, { structure, recipe }] of Object.entries(GRAPH_ILLUSTRATIONS)) {
    test(`${id}: its illustration and recipe draw without problems`, () => {
        for (const [what, d] of [['illustration', structure], ['recipe', recipe]] as const) {
            const { problems } = normalizeDiagram(d);
            assert.deepEqual(problems, [], `${id} ${what}`);
        }
        const fns = new Set<string>();
        const walk = (items: unknown) => { if (Array.isArray(items)) for (const i of items as Record<string, unknown>[]) { if (typeof i.function === 'string') fns.add(i.function); walk(i.items); } };
        walk(structure.items);
        for (const fn of fns) assert.deepEqual(normalizeDiagram(scopeDiagram(structure, fn)).problems, [], `${id} scoped to ${fn}`);
    });
}
