import { test } from 'node:test';
import assert from 'node:assert/strict';
import { locatePath, locateTarget } from './code-locate-link.ts';

test('the link leaves level towards the line and arrives level, whichever side the line is on', () => {
    assert.equal(locatePath({x: 500, y: 300}, {x: 200, y: 100}), 'M 500 300 C 365 300, 335 100, 200 100');
    assert.equal(locatePath({x: 100, y: 50}, {x: 400, y: 80}), 'M 100 50 C 235 50, 265 80, 400 80');
    // Close together: the curve still reaches out a little, so it reads as a link, not a kink.
    assert.equal(locatePath({x: 100, y: 0}, {x: 110, y: 200}), 'M 100 0 C 140 0, 70 200, 110 200');
});

test('the link meets the line at the end of its text nearer the click, inside the panel', () => {
    const text = {left: 40, right: 260, top: 100, bottom: 120}, panel = {left: 0, right: 340};
    assert.deepEqual(locateTarget({x: 700, y: 300}, text, panel), {x: 266, y: 110});
    assert.deepEqual(locateTarget({x: 10, y: 300}, text, panel), {x: 34, y: 110});
    // A line running past the panel's edge: the link stops at the edge, not at text that is out of view.
    assert.deepEqual(locateTarget({x: 700, y: 300}, {...text, right: 480}, panel), {x: 342, y: 110});
});
