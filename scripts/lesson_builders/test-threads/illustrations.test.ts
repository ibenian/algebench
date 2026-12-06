// Every code file of the test-threads lesson has an illustration and a recipe, and each draws without a problem
// (bad addresses, unknown kinds, a caption too long).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeDiagram } from '/structure/model.js';
import { THREAD_ILLUSTRATIONS } from './illustrations.ts';
import { scenarios } from './scenarios.ts';

test('every code file has an illustration and a recipe', () => {
    for (const sc of scenarios()) assert.ok(THREAD_ILLUSTRATIONS[sc.file.id], sc.file.id);
});

for (const [id, { structure, recipe }] of Object.entries(THREAD_ILLUSTRATIONS)) {
    test(`${id}: its illustration and recipe draw without problems`, () => {
        for (const [what, d] of [['illustration', structure], ['recipe', recipe]] as const) {
            assert.deepEqual(normalizeDiagram(d).problems, [], `${id} ${what}`);
        }
    });
}
