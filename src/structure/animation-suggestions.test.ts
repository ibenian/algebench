// The Animation tab's suggestions: asked for once per lesson, step and file, kept, and read back without asking again;
// a failed ask is not kept. The trace the expert reads is the step's run, a frame a line.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { suggestionsKey, suggestionsSource, traceText } from './animation-suggestions.js';
import type { SuggestionsRecord } from './animation-store.js';

const memoryStore = () => {
    const rows = new Map<string, SuggestionsRecord>();
    return {rows, suggestions: async (k: string) => rows.get(k) ?? null, saveSuggestions: async (r: SuggestionsRecord) => { rows.set(r.key, r); }};
};
const SUGG = [{label: 'Old times leave the log', prompt: 'Animate popleft ...'}];

test('suggestions are made once for a place and file, kept, and read back on a later visit without asking', async () => {
    const store = memoryStore();
    let asked = 0;
    const make = async () => { asked++;return SUGG; };
    const key = suggestionsKey({lesson: 'interview', place: '2/3'}, 'interview/rate_limiter_log.py');
    assert.equal(key, 'interview|2/3|interview/rate_limiter_log.py');
    const source = suggestionsSource(store).get;
    const [a, b] = await Promise.all([source(key, make), source(key, make)]);
    assert.deepEqual(a, SUGG);assert.equal(a, b);assert.equal(asked, 1);
    assert.deepEqual(store.rows.get(key)?.suggestions, SUGG);
    // A new session (a reload) reads them from the store.
    assert.deepEqual(await suggestionsSource(store).get(key, make), SUGG);
    assert.equal(asked, 1);
    // Another step is its own.
    await source(suggestionsKey({lesson: 'interview', place: '2/4'}, 'interview/rate_limiter_log.py'), make);
    assert.equal(asked, 2);
});

test('a failed ask is not kept: the next opening asks again', async () => {
    const store = memoryStore(), source = suggestionsSource(store).get;
    let fail = true;
    const make = async () => { if (fail) throw new Error('no model');return SUGG; };
    await assert.rejects(source('k', make), /no model/);
    assert.equal(store.rows.size, 0);
    fail = false;
    assert.deepEqual(await source('k', make), SUGG);
});

test('without IndexedDB the suggestions still come, kept for the session', async () => {
    let asked = 0;
    const source = suggestionsSource({suggestions: () => Promise.reject(new Error('no db')), saveSuggestions: () => Promise.reject(new Error('no db'))}).get;
    const make = async () => { asked++;return SUGG; };
    assert.deepEqual(await source('k', make), SUGG);
    assert.deepEqual(await source('k', make), SUGG);
    assert.equal(asked, 1);
});

test('generate more: the expert is told what was made, the new ones follow, repeats are dropped, all are kept', async () => {
    const store = memoryStore(), source = suggestionsSource(store);
    const told: string[][] = [];
    const batches = [SUGG, [{label: 'old times leave the log', prompt: 'x'}, {label: 'Refused at the limit', prompt: 'y'}]];
    const make = async (already: {label: string}[]) => { told.push(already.map(s => s.label));return batches[told.length - 1]!; };
    await source.get('k', make);
    const all = await source.more('k', make);
    assert.deepEqual(told, [[], ['Old times leave the log']]);
    assert.deepEqual(all.map(s => s.label), ['Old times leave the log', 'Refused at the limit']);
    assert.deepEqual(store.rows.get('k')?.suggestions.map(s => s.label), ['Old times leave the log', 'Refused at the limit']);
    assert.equal(await source.get('k', make), all);
    // A failed "more" keeps what was there.
    const failing = suggestionsSource(store);
    await assert.rejects(failing.more('k', async already => { if (already.length) throw new Error('busy');return []; }), /busy/);
    assert.equal((await failing.get('k', make)).length, 2);
});

test("the trace is the step's run, a frame a line: its line and what happened", () => {
    assert.equal(traceText(undefined), '');
    assert.equal(traceText([{line: 7, message: 'An empty log.'}, {line: 0}, {line: 11, message: 'Drop t = 2.'}]),
        '0: line 7 · An empty log.\n1:\n2: line 11 · Drop t = 2.');
});
