import { test } from 'node:test';
import assert from 'node:assert/strict';
import { previewDiagram, previewStep, sceneVisuals, stepFunction, stepIllustrations } from '/step-visuals.js';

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
        {id: 'sol', path: 'sol.py', recipe: R('sol')},
    ],
    scenes: [
        {codeRef: {file: 'prep'}, steps: [{}, {codeRef: {file: 'v1'}}, {codeRef: {file: 'v1'}}, {codeRef: {file: 'v2'}}, {codeRef: {file: 'final'}}]},
        {codeRef: {file: 'bare'}, steps: [{}]},
        {id: 'two', steps: [{id: 'run', codeRef: {fileExpr: "dataTable('t', idx, 'file')"}}]},
        {steps: [{}, {codeRef: {file: 'sol', line: 3}}, {codeRef: {file: 'sol', lineExpr: "dataTable('t', frame, 'line')"}}]},
        {steps: [{structure: R('own a')}, {structure: R('own b'), codeRef: {file: 'v1'}}, {codeRef: {file: 'v1'}}]},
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

test('a file one step points into and a later step runs: its pictures go with the run', () => {
    assert.equal(previewStep(spec, 3, spec.codeFiles.find(f => f.id === 'sol')!), 2);
    assert.deepEqual(sceneVisuals(spec, 3, 'recipe').map(v => [v.path, v.step]), [['sol.py', 2]]);
});

test("a step's own illustration is the one its row previews, and its file's still counts for the scene", () => {
    assert.deepEqual([0, 1, 2].map(k => previewDiagram(spec, 4, k, 'structure')?.title ?? null), ['own a', 'own b', null]);
    assert.equal(previewDiagram(spec, 4, 1, 'recipe')?.title, 'v1');
    assert.deepEqual(sceneVisuals(spec, 4, 'structure').map(v => [v.diagram.title, v.path, v.step]), [['own a', '', 0], ['own b', '', 1], ['v1 ill', 'v1.py', 1]]);
});

test('a step and a code file list further illustrations beside their structure: all of them, in order', () => {
    const many = {codeFiles: [{id: 'f', path: 'f.py', structure: R('file'), illustrations: [R('file 2'), R('file 3')]}],
        scenes: [{steps: [{structure: R('own'), illustrations: [R('own 2'), null, R('own 3')]}, {illustrations: [R('only')], codeRef: {file: 'f'}}, {codeRef: {file: 'f'}}]}]};
    assert.deepEqual([0, 1].map(k => stepIllustrations(many, 0, k).map(d => d.title)), [['own', 'own 2', 'own 3'], ['only']]);
    assert.deepEqual([0, 1].map(k => previewDiagram(many, 0, k, 'structure')?.title), ['own', 'only']);
    assert.deepEqual(sceneVisuals(many, 0, 'structure').map(v => v.diagram.title), ['own', 'own 2', 'own 3', 'only', 'file', 'file 2', 'file 3']);
    assert.equal(sceneVisuals(many, 0, 'recipe').length, 0);
});

test('one picture under two names still counts once: a name is not part of what is drawn', () => {
    const named = structuredClone(spec) as typeof spec & {codeFiles: {recipe?: Record<string, unknown>}[]};
    named.codeFiles.forEach((f, i) => { if (f.recipe) Object.assign(f.recipe, {id: `illustration-${String(i).padStart(32, '0')}`}); });
    const titles = (of: typeof spec) => of.scenes.map((_, i) => sceneVisuals(of, i, 'recipe').map(v => [v.diagram.title, v.step]));
    assert.deepEqual(titles(named), titles(spec));
});

test('a step is about the top-level function its run starts in, or its own line is in', () => {
    const source = 'import x\n\ndef helper():\n    pass\n\n@cache\ndef solve(\n    n: int,  # how many\n    k={1: 2},\n) -> int:\n    def dfs():\n        pass\n    dfs()\n\nsolve(1)\n';
    const at = (step: string, ...lines: number[]) => lines.map(line => ({scene: 's', step, line}));
    const spec = {
        codeFiles: [{id: 'f', path: 'f.py', source, locations: [...at('run', 15, 12, 4), ...at('script', 1)]}, {id: 'q', path: 'q.sql', source: 'SELECT 1'}],
        scenes: [{id: 's', codeRef: {file: 'f'}, steps: [{id: 'run'}, {id: 'script'}, {id: 'point', codeRef: {file: 'f', line: 4}}, {id: 'plain'}, {id: 'sql', codeRef: {file: 'q', line: 1}}]}],
    };
    assert.deepEqual([0, 1, 2, 3, 4].map(k => stepFunction(spec, 0, k)), [
        {fileId: 'f', name: 'solve', signature: 'def solve(n: int, k={1: 2}) -> int', line: 7}, null, {fileId: 'f', name: 'helper', signature: 'def helper()', line: 3}, null, null]);
});
