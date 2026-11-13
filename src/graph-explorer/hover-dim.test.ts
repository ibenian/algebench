import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dimDepth, hopDistances, hoverOpacity } from '/graph-explorer/hover-dim.js';

test('hops: breadth-first from the hovered concept', () => {
    const adj: Record<string, string[]> = { a: ['b', 'c'], b: ['a', 'd'], c: ['a'], d: ['b', 'e'], e: ['d'], x: [] };
    const d = hopDistances('a', (v) => adj[v] ?? []);
    assert.deepEqual(Object.fromEntries(d), { a: 0, b: 1, c: 1, d: 2, e: 3 });
    assert.equal(d.has('x'), false, 'unconnected concepts have no distance');
});

test('the hovered concept and its neighbours never fade', () => {
    for (const mode of ['off', 'step', 'linear', 'exp'] as const) {
        assert.equal(hoverOpacity(mode, 0, 0.8), 1);
        assert.equal(hoverOpacity(mode, 1, 0.8), 1);
    }
});

test('fade curves past the neighbours', () => {
    const depth = 0.8;
    assert.equal(hoverOpacity('off', 5, depth), 1);
    assert.ok(Math.abs(hoverOpacity('step', 2, depth) - 0.2) < 1e-9, 'step: fully faded at once');
    assert.ok(Math.abs(hoverOpacity('linear', 2, depth) - (1 - depth / 3)) < 1e-9);
    assert.ok(Math.abs(hoverOpacity('linear', 4, depth) - 0.2) < 1e-9, 'linear: fully faded at four hops');
    const e = [2, 3, 4, 5].map((h) => hoverOpacity('exp', h, depth, 5));
    for (let i = 1; i < e.length; i++) assert.ok(e[i]! < e[i - 1]!, 'exp: each hop fades more');
    assert.ok(Math.abs(e[3]! - 0.05) < 1e-9, 'exp: the farthest concept is nearly dark');
    assert.ok(Math.abs(e[1]! / e[0]! - e[2]! / e[1]!) < 1e-9, 'exp: the same ratio per hop');
    assert.ok(Math.abs(hoverOpacity('exp', 2, depth, 2) - 0.05) < 1e-9, 'one hop past the neighbours is the farthest: nearly dark');
    assert.ok(Math.abs(hoverOpacity('exp', Infinity, depth, 3) - 0.05) < 1e-9);
    assert.ok(Math.abs(hoverOpacity('step', Infinity, depth) - 0.2) < 1e-9);
});

test('a crowded view fades deeper', () => {
    assert.ok(Math.abs(dimDepth(3) - 0.7) < 1e-9);
    assert.ok(dimDepth(20) > dimDepth(10));
    assert.ok(Math.abs(dimDepth(100) - 0.925) < 1e-9);
});
