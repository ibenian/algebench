import { test } from 'node:test';
import assert from 'node:assert/strict';
import { errorOf, failure, SILENCE_END, untilGoodbye } from './farewell.js';
import { Heard } from './pace.js';

/** A model that speaks, or not, as time goes by. */
function goodbye(speaks: (t: number, heard: Heard) => void, off: (t: number) => boolean = () => false) {
    const heard = new Heard();
    let t = 1_000;
    return untilGoodbye(heard, 1_000, () => off(t), () => t, async ms => { t += ms; speaks(t, heard); }).then(said => ({ said, took: t - 1_000 }));
}

test('the session closes once the goodbye is over', async () => {
    const { said, took } = await goodbye((t, heard) => {
        if (t === 3_000) heard.said('The time is up. Goodbye!', t);
        // Two sentences, with a pause between them.
        if ((t >= 3_000 && t <= 4_000) || (t >= 4_800 && t <= 6_000)) heard.note(0.1, t);
    });
    assert.equal(said, true);
    assert.ok(took > 6_000 && took < 7_000, String(took));
});

test('no goodbye, a murmur alone or endless talk do not keep it open', async () => {
    const silent = await goodbye(() => {});
    assert.equal(silent.said, false); assert.ok(silent.took < 9_000);
    const murmur = await goodbye((t, heard) => { if (t === 1_500) { heard.said('Mm.', t); heard.note(0.1, t); } });
    assert.equal(murmur.said, false); assert.ok(murmur.took < 10_000);
    const endless = await goodbye((t, heard) => { heard.said('and then', t); heard.note(0.1, t); });
    assert.ok(endless.took < 26_000);
    assert.ok((await goodbye(() => {}, t => t > 2_000)).took < 1_200, 'the learner ended it meanwhile');
});

test('an end nobody asked for is a failure, told in Google\'s words when there are any', () => {
    assert.equal(failure(''), '');
    assert.equal(failure('', 'Quota exceeded.'), '', 'the learner ended it');
    assert.equal(failure(SILENCE_END), '');
    assert.equal(failure('The connection was closed.'), 'The connection was closed.');
    assert.equal(failure('The connection was closed.', 'Quota exceeded.'), 'Quota exceeded.');
});

test('the message of an error event', () => {
    assert.equal(errorOf({ event_type: 'error', error: { message: 'Quota exceeded.' } }), 'Quota exceeded.');
    assert.equal(errorOf({ event_type: 'error', message: 'Bad.' }), 'Bad.');
    assert.equal(errorOf({ event_type: 'error' }), 'Google reported an error.');
    assert.equal(errorOf({ event_type: 'function_result', error: 'x' }), '');
});
