import { test } from 'node:test';
import assert from 'node:assert/strict';
import { areaNamed, zoomBox } from './zoom.js';

test('a named part is half the picture each way, and stays inside it', () => {
    assert.deepEqual(zoomBox('top left'), { x: 0, y: 0, w: .5, h: .5 });
    assert.deepEqual(zoomBox('center'), { x: .25, y: .25, w: .5, h: .5 });
    assert.deepEqual(zoomBox('bottom right'), { x: .5, y: .5, w: .5, h: .5 });
});

test('closer goes on inside the last one, up to a limit', () => {
    const second = zoomBox('bottom right', zoomBox('top left'));
    assert.deepEqual(second, { x: .25, y: .25, w: .25, h: .25 });
    assert.throws(() => zoomBox('center', zoomBox('center', second)), /as close as it gets/);
});

test('only the known names', () => {
    assert.equal(areaNamed('top right'), 'top right');
    for (const v of ['toString', 'middle', 3, undefined]) assert.equal(areaNamed(v), undefined);
});
