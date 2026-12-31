// The graph's mastery colours: bands from the Concept Progress Index, and the one switch every explorer shares.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMasteryOverlay, daysAgo, masteryBand, masteryDetailsHtml } from '/graph-explorer/mastery.js';
import { applyEvaluation, applyExposure, emptyProgress, type ConceptProgress } from '/notebook/progress.js';

const answered = (...scores: number[]): ConceptProgress =>
    scores.reduce((p, s, i) => applyEvaluation(p, `e${i}`, s, i + 1), applyExposure(emptyProgress('a'), 'c1'));
const settle = () => new Promise(r => setTimeout(r, 0));

test('bands: right answers climb, a wrong one is low, untested is not low', () => {
    assert.equal(masteryBand(undefined), 'none');
    assert.equal(masteryBand(emptyProgress('a')), 'none');
    assert.equal(masteryBand(applyExposure(emptyProgress('a'), 'c1')), 'met');
    assert.equal(masteryBand(answered(0)), 'low');
    assert.equal(masteryBand(answered(1)), 'mid', 'one right answer');
    assert.equal(masteryBand(answered(1, 1)), 'mid');
    assert.equal(masteryBand(answered(1, 1, 1)), 'high', 'three right answers');
    assert.equal(masteryBand(answered(1, 1, 1, 0)), 'mid', 'then a wrong one');
});

test('a part of an answer: right is developing already, wrong is low', () => {
    const part = (score: number) => applyEvaluation(emptyProgress('a'), 'e1', score, 1, undefined, .2);
    assert.equal(masteryBand(part(1)), 'mid');
    assert.equal(masteryBand(part(0)), 'low');
});

test('details: the score and the evidence, or what to do when there is none', () => {
    assert.match(masteryDetailsHtml(answered(1, 1, 1), 5), /Strong.*78%.*Tested 3 times, last today/s);
    const met = masteryDetailsHtml(applyExposure(emptyProgress('a'), 'c1'), 5);
    assert.match(met, /Met, not tested.*Came up once/s);
    assert.doesNotMatch(met, /%<|role="meter"/, 'no score is shown for an untested concept');
    assert.match(masteryDetailsHtml(undefined, 5), /Not met yet/);
});

test('days are calendar days', () => {
    const at = (d: number, h: number) => new Date(2026, 0, d, h).getTime();
    assert.equal(daysAgo(at(5, 1), at(5, 23)), 'today');
    assert.equal(daysAgo(at(4, 23), at(5, 1)), 'yesterday');
    assert.equal(daysAgo(at(1, 12), at(5, 12)), '4 days ago');
});

test('the overlay: off reads nothing; on reads, and follows new answers; every class is in its key', async () => {
    let on = false, loads = 0, saved = () => {}, told = 0;
    let index = new Map([['a', answered(0)]]);
    const ov = createMasteryOverlay({load: async () => { loads++;return index; }, onSaved: f => { saved = f; }, isOn: () => on, setOn: v => { on = v; }});
    const stop = ov.subscribe(() => { told++; });
    saved();await settle();
    assert.equal(loads, 0);
    ov.setOn(true);await settle();
    assert.equal(ov.classOf('a'), 'ov-mastery-low');
    assert.equal(ov.classOf('b'), 'ov-mastery-none');
    index = new Map([['a', answered(0, 1, 1)]]);
    const before = told;
    saved();await settle();
    assert.equal(ov.classOf('a'), 'ov-mastery-mid');
    assert.ok(told > before);
    const classes = ov.key().map(([c]) => c);
    for (const id of ['a', 'b']) assert.ok(classes.includes(ov.classOf(id)));
    stop();const n = told;ov.setOn(false);
    assert.equal(told, n, 'unsubscribed');
});

test('the details panel reads the index with the colours off, and follows new answers', async () => {
    let loads = 0, saved = () => {};
    const ov = createMasteryOverlay({load: async () => { loads++;return new Map([['a', answered(1)]]); }, onSaved: f => { saved = f; }, isOn: () => false, setOn: () => {}});
    ov.detailsHtml('a');await settle();
    assert.match(ov.detailsHtml('a'), /Developing.*40%/s);
    assert.equal(loads, 1, 'drawing again does not read again');
    saved();await settle();
    assert.equal(loads, 2);
});

test('left on from an earlier visit: the first look reads the index', async () => {
    const ov = createMasteryOverlay({load: async () => new Map([['a', answered(1)]]), onSaved: () => {}, isOn: () => true, setOn: () => {}});
    ov.isOn();await settle();
    assert.equal(ov.classOf('a'), 'ov-mastery-mid');
});
