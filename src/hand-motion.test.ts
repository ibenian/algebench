import {test} from 'node:test';
import assert from 'node:assert/strict';
import {strokeMotion, type Point} from './hand-motion.ts';

/** The hand's way over a straight stroke, sampled every 8 ms: in, then along it. */
function play(from: Point, start: Point, dir: Point, length: number, ms: number): {pts: Point[]; join: number} {
    const m = strokeMotion(from, start, {x: start.x + dir.x, y: start.y + dir.y}, length, ms), pts: Point[] = [];
    for (let t = 0; t <= m.approachMs + ms; t += 8) {
        const k = m.drawn(Math.max(0, t - m.approachMs) / ms) * length;
        pts.push(t < m.approachMs ? m.approach(t / m.approachMs) : {x: start.x + dir.x * k, y: start.y + dir.y * k});
    }
    const join = Math.ceil(m.approachMs / 8);
    return {pts, join};
}
const speeds = (pts: Point[]) => pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i]!.x, p.y - pts[i]!.y));

test('the hand goes into a stroke without stopping where it starts', () => {
    for (const dir of [{x: 1, y: 0}, {x: 0, y: 1}, {x: 0, y: -1}]) {
        const {pts, join} = play({x: 0, y: 0}, {x: 300, y: 0}, dir, 250, 600), v = speeds(pts), avg = 250 / 600 * 8;
        const atJoin = Math.min(...v.slice(join - 4, join + 4));
        assert.ok(atJoin > avg * .35, `${JSON.stringify(dir)}: ${atJoin} of ${avg}`);
        // No jolt either: the speed changes little from one frame to the next.
        for (let i = 1; i < v.length; i++) assert.ok(Math.abs(v[i]! - v[i - 1]!) < 1.2, `jolt at ${i}: ${v[i - 1]} to ${v[i]}`);
    }
});

test('it arrives on the stroke, starts and ends at rest, and never draws backwards', () => {
    const m = strokeMotion({x: 10, y: 20}, {x: 200, y: 90}, {x: 210, y: 90}, 120, 400);
    assert.deepEqual(m.approach(0), {x: 10, y: 20});
    assert.deepEqual(m.approach(1), {x: 200, y: 90});
    assert.deepEqual([m.drawn(0), m.drawn(1)], [0, 1]);
    for (let t = 0, was = 0; t <= 1; t += .01) { const k = m.drawn(t);assert.ok(k >= was);was = k; }
});

test('a stroke that heads back the way it came is not swung past, and one at the hand starts at once', () => {
    const {pts, join} = play({x: 0, y: 0}, {x: 300, y: 0}, {x: -1, y: 0}, 200, 500);
    assert.ok(Math.max(...pts.slice(0, join).map(p => p.x)) <= 300.01);
    assert.equal(strokeMotion({x: 5, y: 5}, {x: 5, y: 5}, {x: 9, y: 5}, 100, 400).approachMs, 0);
});
