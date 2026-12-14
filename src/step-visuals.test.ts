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
        {id: 'app', path: 'app.py', recipe: R('app'), locations: [{scene: 'two', step: 'run'}]},
        {id: 'script', path: 'script.lua', recipe: R('script'), locations: [{scene: 'two', step: 'run'}]},
    ],
    scenes: [
        {codeRef: {file: 'prep'}, steps: [{}, {codeRef: {file: 'v1'}}, {codeRef: {file: 'v1'}}, {codeRef: {file: 'v2'}}, {codeRef: {file: 'final'}}]},
        {codeRef: {file: 'bare'}, steps: [{}]},
        {id: 'two', steps: [{id: 'run', codeRef: {fileExpr: "dataTable('t', idx, 'file')"}}]},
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

test('a step whose file follows its run shows the first file with a place in it', () => {
    assert.deepEqual(sceneVisuals(spec, 2, 'recipe').map(v => [v.path, v.step]), [['app.py', 0]]);
});
