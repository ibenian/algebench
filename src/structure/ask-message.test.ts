/** Asking about a structure diagram: the question for a hovered element, and the chat's context of diagrams. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeDiagram} from '/structure/model.js';
import {registerStructureSurface, structureAsk, structureCaptionAsk, structureContext, structureSummaryAsk} from '/structure/ask-message.js';

const n = normalizeDiagram({
    title: 'Two Sum',
    items: [{kind: 'map', id: 'seen', label: 'seen', entries: [{key: 2, value: 0}]}, {kind: 'text', id: 'need', tex: 'goal - v'}],
    links: [{id: 'lookup', from: 'need', to: 'seen.2.key', label: 'in seen?'}],
});
const place = {where: 'the Code panel\'s Structure tab', path: 'two_sum.py'};

test('a hovered element asks a short question, its details behind it', () => {
    const ask = structureAsk(n, 'seen.2.key', ['2'], place)!;
    assert.equal(ask.display, 'What is `seen.2.key` in seen in this structure diagram?');
    assert.match(ask.context, /"Two Sum" of `two_sum.py` \(the Code panel's Structure tab\)/);
    assert.match(ask.context, /the element `seen.2.key` of the hash map `seen`/);
    assert.match(ask.context, /It shows: 2/);
    assert.ok(ask.text.startsWith(ask.display));
});

test('a whole shape, a link and a label each ask about what they are', () => {
    assert.equal(structureAsk(n, 'seen', [], place)!.display, 'What is seen (hash map) in this structure diagram?');
    assert.equal(structureAsk(n, 'seen#label', [], place)!.display, 'What is seen (hash map) in this structure diagram?');
    const link = structureAsk(n, 'lookup', [], place)!;
    assert.equal(link.display, 'What is the link "in seen?" in this structure diagram?');
    assert.match(link.context, /a link from `need` to `seen.2.key`, labeled "in seen\?"/);
});

test('the diagram\'s own chrome asks nothing', () => {
    assert.equal(structureAsk(n, '', [], place), null);
    assert.equal(structureAsk(n, 'nowhere', [], place), null);
});

test('the chat\'s context: a diagram on screen whole, one off screen only by where it is', () => {
    let visible = true;
    registerStructureSurface('test', () => ({...place, visible, diagram: {items: []}}));
    assert.deepEqual(structureContext()?.visible.map(s => s.path), ['two_sum.py']);
    visible = false;
    assert.deepEqual(structureContext(), {visible: [], available: [place]});
    registerStructureSurface('test', () => ({...place, visible: true, diagram: {items: []}, more: [{title: 'second', items: []}]}));
    const both = structureContext()!.visible;
    assert.deepEqual([both.length, both[1]!.title, both[1]!.path, 'more' in both[0]!], [2, 'second', place.path, false]);
    registerStructureSurface('test', () => null);
    assert.equal(structureContext(), null);
});

test('an element of an animation is asked about as an illustration, at the step it is at', () => {
    const ask = structureAsk(n, 'seen', ['seen', '2'], {where: 'an animation card', path: '', title: 'Insert', animation: {say: 'Put 2 in the map.'}})!;
    assert.equal(ask.display, 'What is seen (hash map) in this animation?');
    assert.match(ask.context, /In the animation "Insert" \(an animation card; an illustration on a small example, not the learner's code running\)/);
    assert.match(ask.context, /Its step says: Put 2 in the map\./);
    assert.doesNotMatch(ask.context, /in the code/);
});

test('an element of an animation is named by what it shows, not by the id the animation follows it by', () => {
    const ask = structureAsk(n, 'seen.2.key', ['2'], {where: 'an animation card', path: '', animation: {say: ''}})!;
    assert.equal(ask.display, 'What is "2" in seen in this animation?');
    assert.match(ask.context, /the element showing "2" of the hash map `seen`/);
    assert.doesNotMatch(ask.text, /seen\.2\.key/);
});

test('the caption is asked about as a whole, with where it is', () => {
    const ask = structureCaptionAsk(n, '  One lookup instead of a second loop. ', place)!;
    assert.equal(ask.display, 'What does this caption mean?');
    assert.match(ask.context, /Under the structure diagram "Two Sum" of `two_sum.py` \(the Code panel's Structure tab\), the caption says: "One lookup instead of a second loop\."/);
    assert.equal(structureCaptionAsk(n, '  ', place), null);
});

test('the title row asks for a summary of the whole diagram, from what shows and its caption', () => {
    const ask = structureSummaryAsk(n, ['seen', '2', '0', '2', 'in seen?'], ' One lookup instead of a second loop. ', place)!;
    assert.equal(ask.display, 'Summarize this structure diagram "Two Sum"');
    assert.match(ask.context, /the structure diagram "Two Sum" of `two_sum.py` \(the Code panel's Structure tab\) as a whole/);
    assert.match(ask.context, /It shows: seen · 2 · 0 · in seen\?/);
    assert.match(ask.context, /Its caption says: "One lookup instead of a second loop\."/);
    assert.doesNotMatch(ask.context, /```json/);
    // All of it shows: the diagram itself goes behind the question.
    const whole = structureSummaryAsk(n, ['seen'], '', place, {whole: true})!;
    assert.match(whole.context, /```json\n\{.*"seen".*"in seen\?".*\}\n```/s);
    assert.equal(whole.display, 'Summarize this structure diagram "Two Sum"');
});

test('a recipe is asked about as a recipe, not a structure diagram', () => {
    const recipe = {...place, recipe: true};
    const ask = structureSummaryAsk(n, ['seen'], 'Look first, then remember.', recipe)!;
    assert.equal(ask.display, 'Summarize this recipe "Two Sum"');
    assert.match(ask.context, /the Algorithm Recipe "Two Sum" of `two_sum.py`/);
    assert.match(structureCaptionAsk(n, 'Look first, then remember.', recipe)!.context, /Under the Algorithm Recipe "Two Sum"/);
});
