import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { recordsMic, setLiveVoice, setLiveVolume, setRecordMic, startRecordingAudio, type RecordingAudio } from '/recording-audio.js';

// What reaches the recording: each stream's name with its volume.
let heard: Map<object, { name: string; gain: { value: number } }>, closed: boolean, recording: RecordingAudio | null = null;
const stream = (name: string) => ({ name }) as unknown as MediaStream;
const now = () => [...heard.values()].map(h => `${h.name}:${h.gain.value}`).sort();

const kept = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); } } });
Object.assign(globalThis, {
    AudioContext: class {
        createMediaStreamDestination() { return { stream: { getAudioTracks: () => ['mixed'] } }; }
        createMediaStreamSource(s: { name: string }) {
            const source = { connect: (gain: { gain: { value: number } }) => { heard.set(source, { name: s.name, gain: gain.gain });return gain; }, disconnect: () => { heard.delete(source); } };
            return source;
        }
        createConstantSource() { return { offset: { value: 1 }, connect() { /* keeps the track running */ }, start() { /* silent */ } }; }
        createGain() { return { gain: { value: 1 }, connect() { /* to the destination */ }, disconnect() { /* its source has gone too */ } }; }
        resume() { return Promise.resolve(); }
        close() { closed = true;return Promise.resolve(); }
    },
});

beforeEach(() => {
    recording?.stop();recording = null;
    kept.clear();heard = new Map();closed = false;
    setLiveVoice('learner', null);setLiveVoice('model', null);setLiveVolume(1);
});

test('the app\'s sounds, the model and the microphone are all in it', () => {
    setLiveVoice('learner', stream('mic'));setLiveVoice('model', stream('model'));
    recording = startRecordingAudio({ speech: () => stream('tts'), chimes: () => stream('chimes') });
    assert.deepEqual(now(), ['chimes:1', 'mic:1', 'model:1', 'tts:1']);
});

test('a session that starts and ends while it records is in it from then until then', () => {
    recording = startRecordingAudio({ speech: () => null });
    assert.deepEqual(now(), []);
    setLiveVoice('learner', stream('mic'));setLiveVoice('model', stream('model'));
    assert.deepEqual(now(), ['mic:1', 'model:1']);
    setLiveVolume(0);
    assert.deepEqual(now(), ['mic:1', 'model:0'], 'silenced in the page, silent in the recording');
    setLiveVoice('learner', null);setLiveVoice('model', null);
    assert.deepEqual(now(), []);
});

test('the learner can leave their microphone out, also while it records', () => {
    assert.ok(recordsMic());
    setLiveVoice('learner', stream('mic'));setLiveVoice('model', stream('model'));
    recording = startRecordingAudio({});
    setRecordMic(false);
    assert.deepEqual(now(), ['model:1']);
    setRecordMic(true);
    assert.deepEqual(now(), ['mic:1', 'model:1']);
    setRecordMic(false);
    recording.stop();heard.clear();
    recording = startRecordingAudio({});
    assert.deepEqual(now(), ['model:1'], 'kept for the next recording');
});

test('the app\'s speech is picked up once it first speaks', t => {
    t.mock.timers.enable({ apis: ['setInterval'] });
    let tts: MediaStream | null = null;
    recording = startRecordingAudio({ speech: () => tts });
    assert.deepEqual(now(), []);
    tts = stream('tts');
    t.mock.timers.tick(200);
    assert.deepEqual(now(), ['tts:1']);
    recording.stop();recording = null;
    assert.ok(closed);
    setLiveVoice('model', stream('model'));
    assert.deepEqual(now(), ['tts:1'], 'nothing joins a recording that has ended');
});
