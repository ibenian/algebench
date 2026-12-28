import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Stuck } from '/live-voice/stuck.js';

const LOOP = ['Yanıtın gelmesi biraz uzun sürdü... ', 'Kontrolün onaylanmasını bekliyorum... ', 'Yanıt için haber bekliyorum... '];

test('the same sentences over and over, in pieces as they come, are a loop', () => {
    const s = new Stuck();
    let at = 0;
    const say = (text: string) => (text.match(/.{1,7}/gsu) ?? []).map(t => s.add(t, at += 300)).some(Boolean);
    assert.equal(say(LOOP.join('')), false);
    assert.equal(say(LOOP[0]!), false, 'one said again is not yet one');
    assert.equal(say(LOOP[1]! + LOOP[2]!), true);
});

test('explaining, short words and a repetition the learner asked for are none', () => {
    const s = new Stuck();
    assert.equal(s.add('Look at the left end. It moves only forward. Yes. Yes. Yes. Yes. ', 1_000), false);
    s.learner(2_000);
    assert.equal(s.add('Look at the left end. It moves only forward. ', 3_000), false);
    // Long ago is forgotten.
    assert.equal(s.add('Look at the left end. It moves only forward. ', 500_000), false);
});

test('a loop the learner talks into is found all the same', () => {
    const s = new Stuck();
    let found = false;
    for (let i = 0; i < 4; i++) { s.learner(i * 10_000); found ||= s.add(LOOP.join(''), i * 10_000 + 1_000); }
    assert.equal(found, true);
});
