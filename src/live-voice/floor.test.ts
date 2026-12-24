import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Floor } from './floor.js';

test('the app speaking takes the floor, and gives it back', () => {
    const f = new Floor();
    assert.deepEqual([f.update(false, false, true, 500), f.update(true, false, true, 1000), f.update(false, false, false, 1500)], [false, true, false]);
});

test('a walk-through keeps it between its steps, but not before its first word', () => {
    const f = new Floor();
    assert.deepEqual([f.update(false, true, false, 2000), f.update(true, true, false, 2500), f.update(false, true, false, 3000), f.update(false, false, false, 3500)],
        [false, true, true, false]);
});

test('the live voice comes back at the start of a sentence, not in the middle of one', () => {
    const f = new Floor();
    f.update(true, false, true, 4000);
    assert.deepEqual([f.update(false, false, true, 4500), f.update(false, false, false, 5000), f.update(false, false, true, 5500)], [true, false, false]);
});

test('its last sentence without an end does not keep it silent', () => {
    const f = new Floor();
    f.update(true, false, true, 0);
    assert.deepEqual([f.update(false, false, true, 3000), f.update(false, false, true, 5000)], [true, false]);
});
