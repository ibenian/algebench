import { test } from 'node:test';
import assert from 'node:assert/strict';
import { askRequest } from './ask.js';

const NAMES = ['Presenter', 'Critic', 'Deniz', 'Ada', "Devil's Advocate"];

test('who is asked, and what', () => {
    for (const [t, name, question] of [
        ["Presenter'a sor, diskriminant neden önemli?", 'Presenter', 'Diskriminant neden önemli?'],
        ["Lütfen chat'e sor, tepe noktası nasıl bulunur?", '', 'Tepe noktası nasıl bulunur?'],
        ['Sen Çete sor, Tepe Noktası nasıl bulunur?', '', 'Tepe Noktası nasıl bulunur?'],
        ['Lütfen CT sor, tepe noktası nasıl bulunur?', '', 'Tepe noktası nasıl bulunur?'],
        ['Çatıya sor, bu kök neden negatif?', '', 'Bu kök neden negatif?'],
        ["Kritik'e sorar mısın bu adım neden doğru?", 'Critic', 'Bu adım neden doğru?'],
        ["Ada'ya şunu sor: a sıfır olursa ne olur?", 'Ada', 'A sıfır olursa ne olur?'],
        ['Ask the chat why the roots are real.', '', 'Why the roots are real.'],
        ["Can you ask Devil's Advocate what is wrong here?", "Devil's Advocate", 'What is wrong here?'],
    ] as const) assert.deepEqual(askRequest(t, NAMES), { name, question }, t);
});

test('anything else is left to the model', () => {
    for (const t of ["Chat'e sor", "Chat'e sor tepe", "Az önce chat'e sordum, ne dedi?", 'Sana bir şey sorabilir miyim, bu ne?', 'Bir soru sor bana bakalım şimdi', "Presenter'a değil Critic'e sor, bu neden böyle?",
        "Arkadaşıma sor bu neden böyle?", "Chat'e sorma bunu, kendin anlat", 'Ask me a question about this step', 'Diskriminant neden önemli?', '']) {
        assert.equal(askRequest(t, NAMES), null, t);
    }
});
