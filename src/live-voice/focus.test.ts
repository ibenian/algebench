import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseFocus, draftStatus } from './focus.js';
import { screenStatus } from './app-context.js';
import { pictureSource } from './picture.js';

test('fullscreen wins over the last interaction, split mode follows the selected surface', () => {
    assert.equal(chooseFocus(true, true, true, true, 'viewport'), 'typealong');
    assert.equal(chooseFocus(false, true, false, false), 'code');
    assert.equal(chooseFocus(false, true, false, false, 'viewport'), 'viewport');
    assert.equal(chooseFocus(false, false, true, false, 'viewport'), 'graph');
    assert.equal(chooseFocus(false, false, true, true, 'viewport'), 'viewport');
    assert.equal(chooseFocus(false, false, true, true, 'graph'), 'graph');
    assert.equal(chooseFocus(false, false, false, false, 'code'), 'viewport');
    assert.equal(pictureSource('typealong', true, true), 'Type Along · Full screen');
});

test('editor status follows the cursor and selection in a long draft', () => {
    const lines = 'a\n'.repeat(100);
    const s = draftStatus(lines + 'return value', lines.length + 7, lines.length + 12);
    assert.equal(s.line, 101);
    assert.equal(s.column, 8);
    assert.equal(s.selection, 'value');
    assert.match(s.draft, /return value/);
});

test('Type Along status reads fresh learner work, without the underlying solution', t => {
    const input = { value: 'x', selectionStart: 1, selectionEnd: 1, closest: () => null };
    const root = '.code-practice.cp-focus';
    const data: Record<string, object> = {
        [root]: {}, [root + ' .cp-input']: input, [root + ' .cp-total']: {innerText:'1/4'},
        [root + ' .cp-target-choose > span']: {innerText:'sort.py'}, [root + ' .cp-report']: {innerText:'Check the loop'},
    };
    Object.defineProperty(globalThis, 'document', {configurable: true, value: {
        querySelectorAll: () => [],
        querySelector: (s: string) => data[s] && Object.assign(data[s], { checkVisibility: () => true }),
    }});
    t.after(() => { Reflect.deleteProperty(globalThis, 'document'); });
    const ctx = {runtime:{activeCode:{scope:{source:'secret solution'}}}} as unknown as AlgeBenchChatContext;
    const read = () => JSON.stringify(screenStatus(ctx));
    assert.match(read(), /sort.py/);
    assert.match(read(), /Check the loop/);
    input.value = 'x\nnew draft';
    input.selectionStart = input.selectionEnd = input.value.length;
    assert.match(read(), /new draft/);
    assert.match(read(), /"line":2/);
    assert.doesNotMatch(read(), /secret solution/);
});
