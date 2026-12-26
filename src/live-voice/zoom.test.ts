import { test } from 'node:test';
import assert from 'node:assert/strict';
import { areaNamed, boxAround, fits, zoomBox } from './zoom.js';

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

const view = { left: 100, top: 50, right: 1100, bottom: 1050 };
const px = (b: { x: number; y: number; w: number; h: number }) => [b.x, b.y, b.w, b.h].map(v => Math.round(v * 1000));

test('a thing is shown at its own size, with a fifth more around it', () => {
    assert.deepEqual(px(boxAround({ left: 400, top: 350, right: 600, bottom: 450 }, view)), [280, 290, 240, 120]);
    // At the edge the room goes to the other side.
    assert.deepEqual(px(boxAround({ left: 100, top: 50, right: 300, bottom: 250 }, view)), [0, 0, 240, 240]);
    // Larger than the view: all of the view. Partly out of it: the part that shows.
    assert.deepEqual(px(boxAround({ left: 0, top: 0, right: 2000, bottom: 2000 }, view)), [0, 0, 1000, 1000]);
    assert.deepEqual(px(boxAround({ left: -900, top: 350, right: 300, bottom: 550 }, view)), [0, 280, 240, 240]);
});

test('a letter or a long line gets more around it, and what is out of view is an error', () => {
    assert.deepEqual(px(boxAround({ left: 600, top: 550, right: 610, bottom: 560 }, view)), [465, 465, 80, 80]);
    assert.deepEqual(px(boxAround({ left: 200, top: 540, right: 700, bottom: 560 }, view)), [50, 425, 600, 150]);
    assert.throws(() => boxAround({ left: 1200, top: 100, right: 1300, bottom: 200 }, view), /outside the view/);
});

test('a name fits whole words only, however it is written', () => {
    assert.equal(fits('Where would you cut first', 'Where would you cut first?'), 2);
    assert.equal(fits('caption', 'step-caption'), 1);
    assert.equal(fits('s', 'step s of'), 0);
    assert.equal(fits('cat', 'cats and dogs'), 0);
    assert.equal(fits('', 'x'), 0);
});
