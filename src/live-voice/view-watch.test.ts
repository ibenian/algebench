import { test } from 'node:test';
import assert from 'node:assert/strict';
import { repeatDue, sliderKey, ViewWatch } from './view-watch.js';

test('at the start, then once for each view that settled', () => {
    const w = new ViewWatch();
    assert.deepEqual([send(w, 'a', 0), send(w, 'a', 5000)], [true, false]);
    assert.deepEqual([send(w, 'b', 5500), send(w, 'b', 6000), send(w, 'b', 6500), send(w, 'b', 9000)], [false, false, true, false]);
});

test('a run playing is sent now and then', () => {
    const w = new ViewWatch();
    const sent = [];
    for (let t = 0; t <= 9000; t += 500) if (send(w, `tick ${t}`, t)) sent.push(t);
    assert.deepEqual(sent, [0, 4500, 9000]);
});

test('back to the view already sent: nothing new to see', () => {
    const w = new ViewWatch();
    send(w, 'a', 0);
    send(w, 'b', 100);
    assert.equal(send(w, 'a', 5000), false);
});

function send(w: ViewWatch, view: string, now: number): boolean {
    if (!w.due(view, now)) return false;
    w.delivered(view);
    return true;
}

test('pending slider changes survive standby and a failed capture, and use the latest values', () => {
    const watch = new ViewWatch();
    const sliders = { radius: {value: 100}, cell: {value: NaN, values: [1, 2]} };
    watch.delivered(sliderKey(sliders));
    sliders.radius.value = 300;
    assert.equal(watch.due(sliderKey(sliders), 200), false);
    assert.equal(watch.due(sliderKey(sliders), 1200), true);
    assert.equal(watch.due(sliderKey(sliders), 8000), true);
    watch.failed(8000);
    sliders.cell.values[0] = 3;
    assert.equal(watch.due(sliderKey(sliders), 8500), false);
    assert.equal(send(watch, sliderKey(sliders), 12000), true);
    assert.equal(watch.due(sliderKey(sliders), 14000), false);
    sliders.cell.values[1] = 4;
    assert.equal(watch.due(sliderKey(sliders), 15000), false);
    assert.equal(watch.due(sliderKey(sliders), 16000), true);
});

test('the last picture is repeated while the talk goes on, not in a silence', () => {
    assert.deepEqual([repeatDue(0, 0, 3_900), repeatDue(0, 0, 4_000), repeatDue(0, 11_000, 20_000), repeatDue(0, 12_000, 20_000)],
        [false, true, true, false]);
});
