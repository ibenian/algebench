// Game Film: what is recorded, how it plays back, and how it reads to the coach.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { editOf, FilmRecorder, filmLength, filmStats, filmText, IDLE_AWAY_MS, leftAt, MAX_MOMENTS, moments, newFilm, stateAt, timeline, toldMoments, worthKeeping } from './practice-film.js';
import { FILMS_KEPT, createFilmStore, outdated } from './practice-film-store.js';

/** A recorder on a clock the test moves. */
function rig(start = '') {
    let now = 1000, text = start;
    const film = newFilm('b', 'two_sum', start, 'f1'), rec = new FilmRecorder(film, () => now);
    const put = (at: number, del: number, ins: string, by?: 'ai' | 'paste') => { text = text.slice(0, at) + ins + text.slice(at + del);rec.edit(text, at + ins.length, by); };
    return {film, rec, put, wait: (ms: number) => { now += ms; }, text: () => text,
        type: (s: string, ms = 100) => { for (const c of s) { now += ms;put(text.length, 0, c); } },
        erase: (n: number, ms = 60) => { for (let k = 0; k < n; k++) { now += ms;put(text.length - 1, 1, ''); } }};
}

test('an edit is found between two texts, a repeated letter where the caret says', () => {
    assert.deepEqual(editOf('abc', 'abXc', 3), {at: 2, del: 0, ins: 'X'});
    assert.deepEqual(editOf('seen', 'seeen', 3), {at: 2, del: 0, ins: 'e'});
    assert.deepEqual(editOf('foo', 'fo', 2), {at: 2, del: 1, ins: ''});
    assert.deepEqual(editOf('a b c', 'a XY c', 4), {at: 2, del: 1, ins: 'XY'});
    assert.equal(editOf('a', 'a'), null);
    // The caret away from the change (an undo elsewhere): still an edit that gives the new text.
    for (const [a, b, c] of [['one two', 'one 2 two', 0], ['aaaa', 'aa', 0], ['x\ny', 'x\n\ny', 1]] as const) {
        const e = editOf(a, b, c)!;
        assert.equal(a.slice(0, e.at) + e.ins + a.slice(e.at + e.del), b);
    }
});

test('the film plays back to exactly what was typed, at any moment', () => {
    const r = rig('def f():\n');
    r.type('x = 1');r.wait(3000);r.erase(1);r.type('2\ny');r.put(0, 3, 'async def');
    assert.equal(filmText(r.film), r.text());
    const second = r.film.events[1]!;
    assert.equal(stateAt(r.film, second.t).text, 'def f():\nx ');
    assert.equal(stateAt(r.film, -1).text, 'def f():\n');
    assert.equal(stateAt(r.film, filmLength(r.film)).a, 6, 'the caret is where the last edit left it');
});

test('its clock keeps real pauses and leaves out time away', () => {
    const r = rig();
    r.type('a');r.wait(20_000);r.type('b');
    assert.equal(filmLength(r.film), 20_200);
    r.rec.leave('the page was hidden');r.wait(60_000);r.rec.back();r.type('c');
    assert.equal(filmLength(r.film), 20_300);
    assert.deepEqual(r.film.events.find(e => e.k === 'away'), {t: 20_200, k: 'away', ms: 60_000, why: 'the page was hidden'});
    r.wait(IDLE_AWAY_MS + 1);r.type('d');
    assert.equal(filmLength(r.film), 20_300, 'nothing for that long is time away too');
});

test('a film carried on after a reload goes on from its text and time', () => {
    const r = rig();r.type('ab');
    const again = new FilmRecorder(structuredClone(r.film), () => 0);
    again.edit('abc', 3);
    assert.equal(filmText(again.film), 'abc');assert.equal(filmLength(again.film), 200);
});

test('carets: not the one typing leaves, and a drag is one selection', () => {
    const r = rig();r.type('abcd');
    r.rec.caret(4, 4);
    assert.equal(r.film.events.filter(e => e.k === 'caret').length, 0);
    r.wait(500);r.rec.caret(0, 1);r.wait(20);r.rec.caret(0, 2);r.wait(20);r.rec.caret(0, 3);
    assert.deepEqual(r.film.events.filter(e => e.k === 'caret').map(e => [e.a, e.b]), [[0, 3]]);
});

test('moments tell what was typed and erased, pauses, talk and progress', () => {
    const r = rig();
    r.type('seen = []');r.wait(500);r.erase(2);r.type('{}');r.rec.score(1, 4);
    r.wait(9000);const words = r.rec.say('learner', '');words('Why a dict?');
    r.wait(1000);r.rec.act('Pressed “Hint”');
    const told = moments(r.film), text = timeline(told);
    assert.match(told[0]!.text, /^Typed 11 characters.*erased "\[\]"/);
    assert.match(told[0]!.text, /\+ 1: seen = \{\}/);
    assert.match(told[0]!.text, /1 of 4 reference lines/);
    assert.match(text, /#2 \[0:1\d\] \(after a 9 s pause\) Learner to the coach: Why a dict\?/);
    assert.match(text, /#3 .*Pressed “Hint”/);
});

test('moments split by line, and by who typed', () => {
    const r = rig();
    r.type('a = 1\nb = 2');r.put(r.text().length, 0, '\nc = 3', 'ai');
    const told = moments(r.film);
    assert.equal(told.length, 3);assert.match(told[2]!.text, /^The AI typed 6/);
    assert.ok(told.every((m, k) => m.from <= m.t && (!k || told[k - 1]!.t <= m.from)));
});

test('a long film is told in no more than the coach takes', () => {
    const r = rig();
    for (let k = 0; k < 600; k++) { r.type(`x${k}\n`, 10);r.wait(3000); }
    const told = toldMoments(r.film);
    assert.ok(told.length <= MAX_MOMENTS);
    assert.ok(timeline(told, 5000).length <= 5000 + told.length);
});

test('stats count the learner’s typing apart from the AI’s', () => {
    const r = rig();r.type('abcd');r.erase(1);r.put(3, 0, 'xyz', 'ai');r.wait(7000);r.type('e');
    const stats = filmStats(r.film);
    assert.match(stats, /Typed 5 characters, erased 1 \(20%\)/);assert.match(stats, /typed by the AI: 3; pasted: 0/);assert.match(stats, /5 s or more: 1/);
});

test('a film goes on from where it was left, one seen to its end from the start', () => {
    const r = rig();r.type('ab');r.wait(8000);r.type('c');
    const length = filmLength(r.film);
    assert.equal(leftAt(r.film), 0, 'never watched');
    assert.equal(leftAt({...r.film, watched: 4000.4}), 4000);
    assert.equal(leftAt(r.film, 5000), 5000, 'from where it stands now');
    assert.equal(leftAt({...r.film, watched: length}), 0);assert.equal(leftAt({...r.film, watched: length + 9000}), 0);
});

test('films worth keeping, and the latest few of a block', async () => {
    const r = rig();r.type('ab');assert.equal(worthKeeping(r.film), false);r.type('cde');assert.equal(worthKeeping(r.film), true);
    const films = Array.from({length: FILMS_KEPT + 2}, (_, k) => ({...newFilm('b', 't', '', `f${k}`), startedAt: k}));
    assert.deepEqual(outdated(films).map(f => f.id), ['f1', 'f0']);
    const store = createFilmStore(undefined);
    await store.put(films[0]!);await store.put(films[3]!);await store.put({...films[1]!, block: 'other'});
    assert.deepEqual((await store.list('b')).map(f => f.id), ['f3', 'f0']);
    await store.remove('f3');assert.equal((await store.list('b')).length, 1);
});
