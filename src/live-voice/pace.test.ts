import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DONE_MS, Heard, Hush, Stopped, untilTold } from '/live-voice/pace.js';

const LOUD = 0.1;
/** Heard from `from` to `to`, every 40 ms. */
const talk = (h: Heard, from: number, to: number, hush?: Hush) => { for (let t = from; t <= to; t += 40) { h.note(LOUD, t); hush?.update(h, t); } };

test('a wait lets one sentence through, then silences the rest until the result', () => {
    const h = new Heard(), hush = new Hush();
    hush.begin(h, 10_000);
    talk(h, 11_000, 13_000, hush);
    assert.equal(hush.silent, false, 'not cut mid-sentence');
    hush.update(h, 13_400);
    assert.equal(hush.silent, true);
    talk(h, 15_000, 20_000, hush);
    assert.equal(hush.silent, true, 'more talk of the wait is not heard');
    hush.result(20_100);
    talk(h, 20_120, 20_600, hush);
    assert.equal(hush.silent, true, 'nor the end of it, after the result');
    hush.update(h, 21_000);
    assert.equal(hush.on, false, 'then the answer is');
});

test('what was said just before the call was the sentence', () => {
    const h = new Heard(), hush = new Hush();
    talk(h, 8_000, 9_500);
    hush.begin(h, 10_000);
    hush.update(h, 10_040);
    assert.equal(hush.silent, true);
});

test('with another call to follow it stays silent after the result, but not for ever', () => {
    const h = new Heard(), hush = new Hush();
    talk(h, 9_000, 9_900); hush.begin(h, 10_000); hush.update(h, 10_300);
    hush.result(20_000, true);
    hush.update(h, 22_000);
    assert.equal(hush.silent, true);
    hush.update(h, 26_100);
    assert.equal(hush.on, false);
});

test('the learner speaking opens it again', () => {
    const h = new Heard(), hush = new Hush();
    talk(h, 9_000, 9_900); hush.begin(h, 10_000); hush.update(h, 10_300);
    hush.learner(12_000);
    assert.equal(hush.silent, false);
    talk(h, 13_000, 14_000, hush);
    assert.equal(hush.silent, false, 'the answer is heard');
    hush.update(h, 14_400);
    assert.equal(hush.silent, true);
});

test('a step is told once its words began and then stopped, a pause between sentences apart', async () => {
    const h = new Heard(), from = Date.now();
    let told = false;
    const wait = untilTold(h, from, 'The window covers t now.').then(ok => { told = ok; });
    const pause = (ms: number) => new Promise(res => { setTimeout(res, ms); });
    await pause(100);
    assert.equal(told, false, 'it has not begun');
    h.note(LOUD, Date.now());
    h.said('So,', Date.now());
    await pause(DONE_MS + 150);
    assert.equal(told, false, 'one word is not telling it');
    h.note(LOUD, Date.now());
    h.said('it covers t now.', Date.now());
    await pause(DONE_MS / 2);
    assert.equal(told, false);
    await wait;
    assert.ok(told && Date.now() - h.at >= DONE_MS);
});

test('a step it stays quiet about is not told, unless the learner spoke', async () => {
    const h = new Heard(), from = Date.now();
    assert.equal(await untilTold(h, from, 'The window covers t now.'), false);
    h.learnerAt = Date.now();
    assert.equal(await untilTold(h, from, 'The window covers t now.'), true);
});

test('about what it was shown unasked one sentence is heard, until the learner speaks or it acts', () => {
    const h = new Heard(), hush = new Hush();
    hush.unasked(h, 10_000);
    talk(h, 11_000, 11_300, hush); h.said('Hm,', 11_300);
    hush.update(h, 12_000);
    assert.equal(hush.silent, false, 'a lone word is not it');
    talk(h, 12_100, 14_000, hush); h.said('that one is off by one there.', 14_000);
    hush.update(h, 14_700);
    assert.equal(hush.silent, true);
    talk(h, 15_000, 40_000, hush);
    assert.equal(hush.silent, true);
    hush.learner(40_100);
    assert.equal(hush.on, false);
    // While it still owes the learner an answer, that is not cut.
    h.learnerAt = 41_000;
    hush.unasked(h, 42_000);
    assert.equal(hush.on, false);
});

test('stopped, it is not heard until that is over, or with more steps to tell until the learner speaks', () => {
    const h = new Heard(), cut = new Stopped();
    talk(h, 9_000, 10_000);
    cut.begin(10_000);
    talk(h, 10_040, 13_000);
    cut.update(h, 14_000, false);
    assert.equal(cut.on, true, 'a pause in it is not its end');
    cut.update(h, 60_000, true);
    assert.equal(cut.on, true);
    cut.update(h, 60_000, false);
    assert.equal(cut.on, false);
});
