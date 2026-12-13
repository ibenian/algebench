import { test } from 'node:test';
import assert from 'node:assert/strict';
import { typedMatch } from '/title-pick.js';

test('a typed number matches the rows whose number starts with it, and names one exactly', () => {
    assert.deepEqual(typedMatch('1', 29), {rows: [0, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18], exact: 0});
    assert.deepEqual(typedMatch('14', 29), {rows: [13], exact: 13});
    assert.deepEqual(typedMatch('3', 7), {rows: [2], exact: 2});
    assert.equal(typedMatch('35', 29), null);            // no row 35: the 5 is refused
    assert.equal(typedMatch('0', 29), null);
    assert.equal(typedMatch('x', 29), null);
});
