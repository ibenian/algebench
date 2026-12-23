import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Transcript } from './transcript.js';

const say = (t: Transcript, id: string, source: string, ...texts: string[]) => {
    t.add({ event_type: 'output.transcript.start', transcript_id: id, source });
    for (const text of texts) t.add({ event_type: 'output.transcript.delta', transcript_id: id, text });
};

test('each speaker in turn, pieces joined', () => {
    const t = new Transcript();
    say(t, '1', 'user', 'Set a ', 'to two');
    say(t, '2', 'model', 'Done.');
    say(t, '3', 'model');
    assert.equal(t.tail(), 'Learner: Set a to two\nYou: Done.');
    t.clear();
    assert.equal(t.tail(), '');
});

test('for another character, only what the learner said', () => {
    const t = new Transcript();
    say(t, '1', 'user', 'Hello');
    say(t, '2', 'model', 'Howdy, partner!');
    t.forgetManner();
    assert.equal(t.tail(), 'Learner: Hello');
});

test('a long conversation keeps its end', () => {
    const t = new Transcript();
    for (let i = 0; i < 100; i++) say(t, String(i), 'user', `${i} ${'z'.repeat(100)}`);
    assert.equal(t.tail().length, 6000);
    assert.match(t.tail(), /Learner: 99 z+$/);
});
