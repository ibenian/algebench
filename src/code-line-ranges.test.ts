import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeRanges, toggleRanges, rangesLabel, rangesText, inRanges } from '/code-line-ranges.js';

test('ranges are sorted, and overlapping or touching ones merge', () => {
    assert.deepEqual(mergeRanges([[9, 9], [3, 5], [6, 7], [12, 10]]), [[3, 7], [9, 12]]);
    assert.deepEqual(mergeRanges([[9, 9], [10, 12]]), [[9, 12]]);
    assert.ok(inRanges([[3, 5]], 4) && !inRanges([[3, 5]], 6));
});

test('row by row: a line joins the selection, and a second toggle takes it out, splitting its range', () => {
    let r = toggleRanges([], 5, 5);
    r = toggleRanges(r, 9, 9);
    assert.deepEqual(r, [[5, 5], [9, 9]]);
    r = toggleRanges(r, 6, 8);   // a region filling the gap joins them into one
    assert.deepEqual(r, [[5, 9]]);
    assert.deepEqual(toggleRanges(r, 7, 7), [[5, 6], [8, 9]], 'a line taken out of the middle splits the range');
    assert.deepEqual(toggleRanges([[5, 5]], 5, 5), [], 'the last line out: nothing selected');
});

test('labels and text name the ranges, with … for the lines left out', () => {
    assert.equal(rangesLabel([[5, 5]]), 'Line 5');
    assert.equal(rangesLabel([[3, 5]]), 'Lines 3–5');
    assert.equal(rangesLabel([[3, 5], [9, 9], [12, 14]]), 'Lines 3–5, 9, 12–14');
    assert.equal(rangesText('a\nb\nc\nd\ne', [[1, 2], [5, 5]]), 'a\nb\n…\ne');
});
