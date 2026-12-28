import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { deleteMemory, foldMemory, loadMemory, overdue, recent, saveMemory, turns, type MemoryLine } from './memory.js';

const store = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); },
} });
beforeEach(() => { store.clear(); });

const talk = (n: number): MemoryLine[] => Array.from({ length: n }, (_, i) => ({ who: i % 2 ? 'You' : 'Learner', text: `turn ${i}` }));

test('pieces of one turn are joined, what was done stays apart', () => {
    assert.deepEqual(turns([{ who: 'You', text: 'Yes,' }, { who: 'You', text: ' look. ' }, { who: 'Learner', text: ' ' }, { who: 'Did', text: 'a = 7' }, { who: 'Did', text: 'Next step' }]),
        [{ who: 'You', text: 'Yes, look.' }, { who: 'Did', text: 'a = 7' }, { who: 'Did', text: 'Next step' }]);
});

test('nothing is summed up until enough has gathered, then all but the last 12 turns or so', () => {
    assert.equal(overdue(talk(20)), 0);
    assert.equal(overdue(talk(21)), 8);
    assert.equal(overdue(talk(22)), 10);
    const long = talk(30).map(l => ({ ...l, text: 'x'.repeat(9_000) }));
    assert.equal(overdue(long), 3);
});

test('what was said as another character is left out', () => {
    const lines: MemoryLine[] = [{ who: 'Learner', text: 'Hi' }, { who: 'You', text: 'Howdy', as: 'cowboy' }, { who: 'You', text: 'Hello' }, { who: 'Did', text: 'a = 7' }];
    assert.equal(recent(lines, ''), 'Learner: Hi\nYou: Hello\nDid: a = 7');
    assert.equal(recent(lines, 'cowboy'), 'Learner: Hi\nYou: Howdy\nDid: a = 7');
});

test('the summary replaces the old turns and builds on the last one', async () => {
    saveMemory('l', { id: '1', at: 0, summary: 'Before.', lines: talk(21) });
    const asked: string[][] = [];
    assert.equal(await foldMemory('l', async (s, t) => { asked.push([s, t]); return 'After.'; }), 8);
    assert.equal(asked.length, 1);
    assert.equal(asked[0]![0], 'Before.');
    assert.match(asked[0]![1]!, /^Learner: turn 0\n.*turn 7$/s);
    const m = loadMemory('l')!;
    assert.deepEqual([m.summary, m.lines.length, m.lines[0]!.text], ['After.', 13, 'turn 8']);
});

test('a failed summary loses nothing', async () => {
    saveMemory('l', { id: '1', at: 0, summary: '', lines: talk(25) });
    await foldMemory('l', async () => { throw new Error('offline'); });
    assert.equal(loadMemory('l')!.lines.length, 25);
});

test('deleted while it is being summed up, it stays deleted', async () => {
    saveMemory('l', { id: '1', at: 0, summary: '', lines: talk(25) });
    await foldMemory('l', async () => { deleteMemory('l'); return 'Back again.'; });
    assert.equal(loadMemory('l'), null);
    saveMemory('l', { id: '1', at: 0, summary: '', lines: talk(25) });
    await foldMemory('l', async () => { saveMemory('l', { id: '2', at: 0, summary: '', lines: talk(2) }); return 'Back again.'; });
    assert.deepEqual([loadMemory('l')!.summary, loadMemory('l')!.lines.length], ['', 2]);
});

test('what is stored and unreadable is ignored', () => {
    store.set('algebench.liveMemory.l', '{');
    assert.equal(loadMemory('l'), null);
});

test('a loop the model was caught in is not handed on', () => {
    const loop = 'Kontrolün onaylanmasını bekliyorum... Yanıt için haber bekliyorum... ';
    const lines: MemoryLine[] = [{ who: 'You', text: `Listeyi ekledin, gayet iyi. ${loop}Az kaldı, bitiyor... ${loop}Az` }, { who: 'Learner', text: 'Tamam.' }, { who: 'You', text: loop }];
    assert.equal(recent(lines, ''), 'You: Listeyi ekledin, gayet iyi.\nLearner: Tamam.');
});
