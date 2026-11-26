// The participant emoji picker's catalog and search (emoji-picker.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { emojiCategories, searchEmoji } from './emoji-picker.ts';

test('the catalog is curated in categories, each emoji once', () => {
    const cats = emojiCategories();
    assert.deepEqual(cats.map(c => c.name), ['Faces', 'People', 'Animals', 'Nature', 'Things', 'Symbols']);
    const all = cats.flatMap(c => c.emoji);
    assert.ok(all.length > 200);
    assert.equal(new Set(all).size, all.length, 'no emoji twice');
    assert.equal(searchEmoji('').length, all.length);
});

test('search finds emoji by the start of their words, every word matching', () => {
    assert.ok(searchEmoji('owl').includes('🦉'));
    assert.ok(searchEmoji('sci').includes('🧑‍🔬'));
    assert.ok(searchEmoji('Wise').includes('🦉') && searchEmoji('wise').includes('👵'));
    assert.deepEqual(searchEmoji('grumpy'), ['😤']);
    assert.ok(searchEmoji('animals').includes('🐢'), 'a category name finds its emoji');
    assert.deepEqual(searchEmoji('zzzz'), []);
    assert.ok(!searchEmoji('wise owl').includes('👵'));
});
