import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Silence } from './silence.js';

const run = (s: Silence, from: number, to: number) => {
    const out: [number, string][] = [];
    for (let t = from; t <= to; t++) { const due = s.due(t * 1000); if (due) out.push([t, due]); if (due === 'end') break; }
    return out;
};

test('two soft reminders, then the end', () => {
    assert.deepEqual(run(new Silence(0), 0, 300), [[60, 'remind'], [90, 'remind'], [120, 'end']]);
});

test('anything said starts the count again, reminders too', () => {
    const s = new Silence(0);
    assert.deepEqual(run(s, 0, 100), [[60, 'remind'], [90, 'remind']]);
    s.broken(100_000);
    assert.deepEqual(run(s, 101, 400), [[160, 'remind'], [190, 'remind'], [220, 'end']]);
});
