import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sceneVisuals } from '/step-visuals.js';

const R = (t: string) => ({title: t, items: []});
const spec = {
    codeFiles: [
        {id: 'prep', path: 'prep.py', recipe: R('prep')},
        {id: 'v1', path: 'v1.py', recipe: R('v1'), structure: R('v1 ill')},
        {id: 'v2', path: 'v2.py', recipe: R('v2')},
        {id: 'final', path: 'final.py', recipe: R('v2')},
        {id: 'bare', path: 'bare.py'},
    ],
    scenes: [
        {codeRef: {file: 'prep'}, steps: [{}, {codeRef: {file: 'v1'}}, {codeRef: {file: 'v1'}}, {codeRef: {file: 'v2'}}, {codeRef: {file: 'final'}}]},
        {codeRef: {file: 'bare'}, steps: [{}]},
    ],
};

test("a scene's recipes come in lesson order, each once, from the first step that shows it", () => {
    assert.deepEqual(sceneVisuals(spec, 0, 'recipe').map(v => [v.path, v.step]), [['prep.py', 0], ['v1.py', 1], ['v2.py', 3]]);
});

test("a scene's illustrations are only the files that have one", () => {
    assert.deepEqual(sceneVisuals(spec, 0, 'structure').map(v => [v.path, v.step]), [['v1.py', 1]]);
});

test('a scene without any has none (its menu item is not shown)', () => {
    assert.equal(sceneVisuals(spec, 1, 'recipe').length, 0);
    assert.equal(sceneVisuals(spec, 1, 'structure').length, 0);
});
