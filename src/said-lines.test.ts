// The app's own lines go to the expert in chunks that fit its request limit, in order, none lost.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chunks, REQUEST_MAX } from '/said-lines.js';

test('chunks keep every line, in order, each run under the limit', () => {
    const lines = Array.from({ length: 30 }, (_, i) => `Line ${i}: ${'x'.repeat(40 + i)}`);
    const runs = chunks(lines);
    assert.deepEqual(runs.flat(), lines);
    for (const run of runs) assert.ok(run.join('\n').length <= REQUEST_MAX, run.join('\n').length.toString());
    assert.ok(runs.length > 1);
});

test('a short list is one request', () => {
    assert.deepEqual(chunks(['a', 'b']), [['a', 'b']]);
});
