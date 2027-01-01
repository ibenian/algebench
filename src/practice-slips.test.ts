import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addSlips, MAX_RECORD, SLIPS_KEPT, slipRecord } from './practice-slips.js';
import { newFilm } from './practice-film.js';

const none = {slips: [], reviews: 0, peeked: [], assisted: 0};

test('a remark made again is counted, not listed twice, and only the latest are kept', () => {
    const one = addSlips([], [{code: '  while l < r:', note: 'misses the last item'}, {code: 'x = 1', note: 'unused'}]);
    const two = addSlips(one, [{code: 'while l < r:', note: 'misses the last item'}]);
    assert.deepEqual(two.map(s => [s.code, s.times]), [['x = 1', 1], ['while l < r:', 2]]);
    assert.equal(one.length, 2, 'the log given is left as it was');
    const many = addSlips([], Array.from({length: SLIPS_KEPT + 5}, (_, k) => ({code: '', note: `n${k}`})));
    assert.equal(many.length, SLIPS_KEPT);assert.equal(many[0]!.note, 'n5');
});

test('the record has the mistakes, the lines looked up, and the film; nothing noticed is said', () => {
    assert.equal(slipRecord({...none, reviews: 3}), 'Nothing went wrong that was recorded.');
    const film = {...newFilm('b', 'two_sum', '', 'f1'), review: {at: 0, upTo: 0, headline: '', summary: '', strengths: [], practice: [], comments: [],
        struggles: [{title: 'The loop bound', t: 65_000, what: 'You changed it four times.', why: 'The invariant was not said.', tip: ''}]}};
    const text = slipRecord({slips: [{code: 'while l < r:', note: 'misses the last item', times: 2}], reviews: 4, peeked: ['    return ans'], assisted: 2, film});
    assert.match(text, /`while l < r:`: misses the last item \(still there in 2 reviews\)/);
    assert.match(text, /`return ans`/);assert.match(text, /AI typed for them: 2/);assert.match(text, /1:05 The loop bound: You changed it four times/);
    assert.ok(slipRecord({...none, slips: Array.from({length: 40}, () => ({code: 'c'.repeat(200), note: 'n'.repeat(400), times: 1}))}).length <= MAX_RECORD);
});
