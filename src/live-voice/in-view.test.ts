import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mostInView } from './in-view.js';

const at = (name: string, top: number, bottom: number) => ({ name, box: { left: 0, right: 100, top, bottom } });
const page = { left: 0, right: 100, top: 0, bottom: 300 };

test('the drawing with most of it in view, wherever the page is scrolled to', () => {
    assert.equal(mostInView([at('a', 0, 200), at('b', 210, 500)], page)?.name, 'a');
    assert.equal(mostInView([at('a', -150, 50), at('b', 60, 350)], page)?.name, 'b');
});

test('none when all are scrolled away, or there are none', () => {
    assert.equal(mostInView([at('a', 400, 500)], page), null);
    assert.equal(mostInView([], page), null);
});
