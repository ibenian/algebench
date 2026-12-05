import { test } from 'node:test';
import assert from 'node:assert/strict';
import { graphEdgeCurve } from '/label-wire-path.js';

test('a graph edge runs from node edge to node edge and bows away from the graph centre', () => {
    const a = {centre: {x: 0, y: 0}, hw: 10, hh: 10, round: true}, b = {centre: {x: 100, y: 0}, hw: 10, hh: 10, round: true};
    const below = graphEdgeCurve(a, b, .2, {x: 50, y: -40});   // centre above the edge: it bows down
    assert.ok(below.arrive.y > 0, 'control point on the side away from the centre');
    const [sx, sy] = below.d.split(' ').slice(1, 3).map(Number);
    assert.ok(Math.abs(Math.hypot(sx!, sy!) - 12) < 1e-9, 'leaves the disc 2px out, heading for the bend');
    assert.ok(Math.abs(Math.hypot(below.end.x - 100, below.end.y) - 12) < 1e-9, 'arrives 2px off the target disc');
    const back = graphEdgeCurve(b, a, .2, {x: 50, y: -40});
    assert.ok(back.arrive.y > 0, 'both directions bow the same side of the centre');
});

test('a node linked to itself gets a loop over its top, and a rect node is left at its edge', () => {
    const n = {centre: {x: 0, y: 0}, hw: 10, hh: 8};
    const loop = graphEdgeCurve(n, n, .2, {x: 0, y: 0});
    assert.ok(loop.end.y === -10 && loop.arrive.y < -10, 'ends on the top edge, arriving from above');
    const side = graphEdgeCurve(n, {centre: {x: 100, y: 0}, hw: 10, hh: 8}, 0, {x: 0, y: -50});
    assert.match(side.d, /^M 12 0 /, 'a block is left at its side, 2px out');
});

test('an arc edge follows the circle round its centre, the short way, trimmed at both nodes', async () => {
    const { graphArcCurve } = await import('/label-wire-path.js');
    const node = (x: number, y: number) => ({centre: {x, y}, hw: 10, hh: 10});
    const arc = graphArcCurve(node(100, 0), node(0, 100), {x: 0, y: 0});   // a quarter turn, clockwise on screen
    assert.match(arc.d, /^M [\d.]+ [\d.]+ A 100 100 0 0 1 /, 'radius from the centre, short arc, positive sweep');
    assert.ok(Math.abs(Math.hypot(arc.end.x, arc.end.y) - 100) < 1e-9, 'ends on the circle');
    assert.ok(arc.end.x > 0 && arc.end.y < 100, 'stops short of the target node');
});

test('an arc between wide blocks ends at the block\'s outline, not inside it', async () => {
    const { graphArcCurve } = await import('/label-wire-path.js');
    // Two 60 × 30 blocks side by side, joined by an arc over them (centre well below): the arc starts and ends
    // just past each block's top edge or side, never within the 30px half width.
    const block = (x: number) => ({centre: {x, y: 0}, hw: 30, hh: 15});
    const arc = graphArcCurve(block(0), block(115), {x: 57.5, y: 100});
    const [sx, sy] = arc.d.split(' ').slice(1, 3).map(Number);
    const outside = (p: {x: number; y: number}, cx: number) => Math.abs(p.x - cx) > 30 || Math.abs(p.y) > 15;
    assert.ok(outside({x: sx!, y: sy!}, 0), `starts outside the source block (${sx}, ${sy})`);
    assert.ok(outside(arc.end, 115), `ends outside the target block (${arc.end.x}, ${arc.end.y})`);
    assert.ok(Math.abs(arc.end.x - 115) < 45 && Math.abs(arc.end.y) < 25, 'but close to it');
});

test('an arc sampled in 3D and projected is trimmed at both nodes as drawn, and its head follows the curve', async () => {
    const { graphArcPathFromSamples } = await import('/label-wire-path.js');
    // An ellipse (a circle seen at a slant) from the centre of one 60 × 30 block to the centre of another.
    const pts = Array.from({length: 49}, (_, k) => { const t = Math.PI * (1 - k / 48); return {x: 57.5 + Math.cos(t) * 57.5, y: -Math.sin(t) * 40}; });
    const block = (x: number) => ({centre: {x, y: 0}, hw: 30, hh: 15});
    const arc = graphArcPathFromSamples(pts, block(0), block(115))!;
    const [sx, sy] = arc.d.split(' ').slice(1, 3).map(Number);
    const outside = (p: {x: number; y: number}, cx: number) => Math.abs(p.x - cx) > 30 || Math.abs(p.y) > 15;
    assert.ok(outside({x: sx!, y: sy!}, 0) && outside(arc.end, 115), 'both ends clear their blocks');
    assert.ok(Math.abs(arc.end.y) < 15 + 6 || Math.abs(arc.end.x - 115) < 30 + 6, 'the end stays next to the target');
    assert.ok(arc.arrive.y < arc.end.y, 'the head comes down onto the target, along the curve');
    const near = pts.map(p => ({x: p.x * 10 / 115, y: p.y * 10 / 115}));   // centres 10px apart: the blocks overlap
    assert.equal(graphArcPathFromSamples(near, block(0), block(10)), null, 'overlapping nodes: no arc');
});
