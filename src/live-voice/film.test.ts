import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filmBrief, filmHere, filmReport, filmTime } from './film.js';
import type { FilmNow } from './film.js';
import { newFilm } from '../practice-film.js';

const film = newFilm('b', 'f', '', 'x');
film.events.push({ t: 65_000, k: 'edit', at: 0, del: 0, ins: 'a' });
const question = { t: 12_000, kind: 'question' as const, say: 'Why a dict?', select: '', answer: 'A guess' };
const reviewed = { ...film, review: { at: 0, upTo: 65_000, headline: 'Solid.', summary: 'Knows it.', strengths: [], practice: ['Again.'],
    struggles: [{ title: 'The set', t: 12_000, what: 'w', why: 'y', tip: 'count them' }], comments: [question] } };
const now = (n: Partial<FilmNow>): FilmNow => ({ recording: false, open: false, film, state: 'stopped', pos: 0, reviewing: false, comment: null, waiting: false, ...n });

test('a time as the review gives it, or seconds', () => {
    assert.equal(filmTime('1:05'), 65_000);assert.equal(filmTime(12), 12_000);
    assert.ok(Number.isNaN(filmTime('soon')));assert.ok(Number.isNaN(filmTime(undefined)));
});

test('nothing is said of a film nobody has open, and a playing one is not their code of now', () => {
    assert.equal(filmBrief(now({})), null);
    const b = filmBrief(now({ state: 'paused', pos: 12_000, comment: question, waiting: true, film: reviewed }))!;
    assert.equal(b.at, '0:12');assert.equal(b.length, '1:05');
    assert.match(String(b.editor_shows), /not their code of now/);assert.match(String(b.waiting), /answer/);
    assert.equal('editor_shows' in filmBrief(now({ open: true }))!, false);
});

test('the whole review is there to talk about, with its times and what was answered', () => {
    const r = filmReport(now({ film: reviewed })), text = JSON.stringify(r);
    for (const part of ['Solid.', 'count them', '"at":"0:12"', 'A guess', 'Again.']) assert.ok(text.includes(part), part);
    assert.match(String(filmReport(now({})).review), /none yet/);
    assert.match(String(filmReport(now({ film: null })).note), /turn it on themselves/);
});

test('held at a moment, it has what the coach said of it and the code as it was', () => {
    const { here } = filmHere(now({ film: reviewed, state: 'paused', pos: 65_000 })) as { here: { at: string; code_then: string; coach_just_said: unknown[] } };
    assert.equal(here.at, '1:05');assert.equal(here.code_then, 'a');
    assert.ok(here.coach_just_said.length > 0);
});
