import { test } from 'node:test';
import assert from 'node:assert/strict';
import { quickCheckFocus, quickCheckTone } from './quick-check-core.ts';

test('a quick check is on what the walk-through said, and short', () => {
    const f = quickCheckFocus('Why does a lost update happen?', 'Both transactions read 100, then each writes its own result.');
    assert.match(f, /What it said: Both transactions read 100/);
    assert.match(f, /It answered: Why does a lost update happen\?/);
    assert.match(f, /answerable in seconds/);
    assert.doesNotMatch(quickCheckFocus('', 'x'), /It answered/);
    assert.ok(quickCheckFocus('', 'y'.repeat(9000)).length < 3400);
});

test('an answer reads as the plan question pills read it', () => {
    assert.equal(quickCheckTone(1), 'passed');
    assert.equal(quickCheckTone(0.5), 'partial');
    assert.equal(quickCheckTone(0), 'failed');
});
