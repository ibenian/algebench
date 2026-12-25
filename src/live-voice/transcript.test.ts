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
    t.character = 'cowboy';
    assert.equal(t.tail(), 'Learner: Hello');
    say(t, '3', 'model', 'Howdy again');
    assert.equal(t.tail(), 'Learner: Hello\nYou: Howdy again');
    assert.deepEqual(t.all().map(l => l.as), [undefined, undefined, 'cowboy']);
});

test('the team is not the learner, and what was done is kept in its place', () => {
    const t = new Transcript();
    say(t, '1', 'user', 'Set a to 7');
    t.did('a = 7');
    t.add({ event_type: 'output.transcript.start', transcript_id: '2', source: 'user' });
    t.byTeam();
    assert.equal(t.isModel({ event_type: 'output.transcript.delta', transcript_id: '2' }), false);
    t.add({ event_type: 'output.transcript.delta', transcript_id: '2', text: 'Look at this' });
    assert.equal(t.tail(), 'Learner: Set a to 7\nDid: a = 7\nTeam: Look at this');
});

test('to read, each piece stands apart with its time', () => {
    const t = new Transcript(), before = Date.now();
    say(t, '1', 'model', 'One moment.');
    say(t, '2', 'model', 'Still waiting.');
    assert.deepEqual(t.log().map(l => [l.who, l.text]), [['You', 'One moment.'], ['You', 'Still waiting.']]);
    assert.ok(t.log().every(l => l.at >= before));
    // What is kept and told to the model has no times.
    assert.deepEqual(t.all(), [{ who: 'You', text: 'One moment. Still waiting.' }]);
});

test('what was said before a tool was called is shown, but not remembered', () => {
    const t = new Transcript();
    say(t, '1', 'model', 'Welcome back.');
    say(t, '2', 'user', 'Can you see it?');
    say(t, '3', 'model', 'No, I cannot. ');
    t.add({ event_type: 'function_call', name: 'look' });
    t.add({ event_type: 'output.transcript.delta', transcript_id: '3', text: 'There it is.' });
    assert.equal(t.tail(), 'You: Welcome back.\nLearner: Can you see it?\nYou: There it is.');
    assert.equal(t.log()[2]!.text, 'No, I cannot. There it is.');
});

test('a long conversation keeps its end', () => {
    const t = new Transcript();
    for (let i = 0; i < 100; i++) say(t, String(i), i % 2 ? 'user' : 'model', `${i} ${'z'.repeat(100)}`);
    assert.equal(t.tail().length, 6000);
    assert.match(t.tail(), /Learner: 99 z+$/);
});
