import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sectionMap, mapRegion } from './code-sections.js';

const file = (path: string, lines: number, sections: {id: string; from: number; to: number}[]) =>
    ({path, source: Array.from({length: lines}, (_, i) => `l${i + 1}`).join('\n'), sections: sections.map(s => ({...s, title: s.id}))});

test('sections pair by id only, whatever their lines and order', () => {
    const code = file('a.py', 14, [{id: 'init', from: 1, to: 4}, {id: 'refill', from: 6, to: 8}, {id: 'spend', from: 9, to: 14}]);
    const pseudo = file('a.pseudo', 17, [{id: 'spend', from: 1, to: 5}, {id: 'init', from: 7, to: 9}, {id: 'refill', from: 10, to: 17}]);
    const m = sectionMap(code, pseudo);
    assert.deepEqual([...m.ids].sort(), ['init', 'refill', 'spend']);
    assert.deepEqual(m.warnings, []);
    // The running function (6–14) is refill and spend: apart in the pseudocode, so the run holding the executing line.
    assert.deepEqual(mapRegion(m, {from: 6, to: 14}, 7), {from: 10, to: 17, ids: ['refill'], executing: 'refill'});
    assert.deepEqual(mapRegion(m, {from: 6, to: 14}, 12), {from: 1, to: 5, ids: ['spend'], executing: 'spend'});
    assert.deepEqual(mapRegion(m, {from: 1, to: 4}, 2), {from: 7, to: 9, ids: ['init'], executing: 'init'});
});
test('consecutive paired sections make one region', () => {
    const code = file('a.py', 14, [{id: 'init', from: 1, to: 4}, {id: 'refill', from: 6, to: 8}, {id: 'spend', from: 9, to: 14}]);
    const pseudo = file('a.pseudo', 17, [{id: 'init', from: 1, to: 3}, {id: 'refill', from: 5, to: 12}, {id: 'spend', from: 13, to: 17}]);
    assert.deepEqual(mapRegion(sectionMap(code, pseudo), {from: 6, to: 14}, 9), {from: 5, to: 17, ids: ['refill', 'spend'], executing: 'spend'});
});
test('a missing section activates nothing else; an extra one is left out and splits a region', () => {
    const code = file('a.py', 14, [{id: 'init', from: 1, to: 4}, {id: 'refill', from: 6, to: 8}, {id: 'spend', from: 9, to: 14}]);
    const pseudo = file('a.pseudo', 20, [{id: 'init', from: 1, to: 3}, {id: 'refill', from: 5, to: 9}, {id: 'note', from: 10, to: 12}, {id: 'other', from: 13, to: 20}]);
    const m = sectionMap(code, pseudo);
    assert.deepEqual([...m.ids].sort(), ['init', 'refill']);
    assert.equal(m.warnings.length, 3);   // spend missing; note and other extra
    assert.equal(mapRegion(m, {from: 9, to: 14}, 10), null);
    assert.deepEqual(mapRegion(m, {from: 6, to: 14}, 12), {from: 5, to: 9, ids: ['refill'], executing: null});
});
test('duplicate ids and invalid ranges disable only their own pairs', () => {
    const code = file('a.py', 14, [{id: 'init', from: 1, to: 4}, {id: 'refill', from: 6, to: 8}, {id: 'spend', from: 9, to: 14}]);
    const pseudo = file('a.pseudo', 17, [{id: 'init', from: 1, to: 3}, {id: 'init', from: 4, to: 4}, {id: 'refill', from: 9, to: 6}, {id: 'spend', from: 13, to: 17}]);
    const m = sectionMap(code, pseudo);
    assert.deepEqual([...m.ids], ['spend']);
    assert.ok(m.warnings.some(w => /"init" is used more than once/.test(w)));
    assert.ok(m.warnings.some(w => /"refill" has an invalid/.test(w)));
    assert.equal(mapRegion(m, {from: 1, to: 4}, 2), null);
    assert.deepEqual(mapRegion(m, {from: 6, to: 14}, 10), {from: 13, to: 17, ids: ['spend'], executing: 'spend'});
});
