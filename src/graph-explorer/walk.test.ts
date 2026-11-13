import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aimAt, MOVE_KEYS, moveIndex, orderMoves, Walk, type Move } from '/graph-explorer/walk.js';

const at = { x: 0, y: 0 };
const m = (id: string, x: number, y: number): Move => ({ id, edge: `e-${id}`, x, y });
// Screen coordinates: y grows downwards.
const moves = [m('down', 0, 50), m('left', -60, 0), m('up', 0, -40), m('right', 70, 5), m('upright', 40, -40)];

test('moves are numbered clockwise from the top', () => {
    assert.deepEqual(orderMoves(at, moves).map((x) => x.id), ['up', 'upright', 'right', 'down', 'left']);
});

test('an arrow aims at the move that way, and again cycles through them', () => {
    assert.equal(aimAt(at, moves, 'left'), 'left');
    assert.equal(aimAt(at, moves, 'down'), 'down');
    assert.equal(aimAt(at, moves, 'up'), 'up', 'straight up beats the diagonal');
    assert.equal(aimAt(at, moves, 'up', 'up'), 'upright', 'pressed again: the next one up');
    assert.equal(aimAt(at, moves, 'up', 'upright'), 'up', 'and round again');
    assert.equal(aimAt(at, [m('right', 70, 0)], 'left'), null, 'nothing that way');
});

test('a walk keeps its trail; back retraces it and keeps what was visited', () => {
    const w = new Walk('a');
    assert.equal(w.hop('b', 'a-b'), true);
    assert.equal(w.hop('c', 'b-c'), true);
    assert.equal(w.hop('b', 'b-c'), false, 'been here');
    assert.deepEqual(w.trail, ['a', 'b', 'c', 'b']);
    assert.equal(w.hops, 3);
    assert.ok(w.back());
    assert.equal(w.here, 'c');
    assert.ok(w.back()); assert.ok(w.back());
    assert.equal(w.here, 'a');
    assert.equal(w.back(), false, 'nothing before the start');
    assert.deepEqual([...w.visited].sort(), ['a', 'b', 'c']);
    assert.equal(w.trailEdges().size, 0);
});

test('a jump has no link on the trail', () => {
    const w = new Walk('a');
    w.hop('z', '');
    assert.deepEqual([...w.trailEdges()], []);
    w.hop('y', 'z-y');
    assert.deepEqual([...w.trailEdges()], ['z-y']);
});

test('move keys: 1–9, 0, then letters, never f or w', () => {
    assert.equal(moveIndex('1'), 0);
    assert.equal(moveIndex('9'), 8);
    assert.equal(moveIndex('0'), 9);
    assert.equal(moveIndex('a'), 10);
    assert.equal(moveIndex('A'), 10);
    assert.equal(moveIndex('f'), -1);
    assert.equal(moveIndex('w'), -1);
    assert.equal(moveIndex('Enter'), -1);
    assert.equal(new Set(MOVE_KEYS).size, MOVE_KEYS.length, 'no key twice');
});
