import { test } from 'node:test';
import assert from 'node:assert/strict';
import { greetingRequest, onlyHello } from './greeting.js';

const NAMES = ['Presenter', 'Critic', 'Deniz', 'Ada', "Devil's Advocate", 'İrem'];
const to = (text: string) => greetingRequest(text, NAMES)?.name;

test('a greeting to pass on, as the learner says it and as it is heard', () => {
    for (const t of ["Presenter'a selam söyle.", " Presenter'e selam söyler misin?", "Presenter'a selam söyler", "Presenter' ye selam söyle misin?", 'Chat\'e yaz, selam Presenter', 'Say hi to Presenter, please.']) {
        assert.equal(to(t), 'Presenter', t);
    }
    assert.equal(to('Denize benden selam söyle'), 'Deniz');
    assert.equal(to("Ada'ya merhaba de"), 'Ada');
    assert.equal(to("İrem'e selam söyle"), 'İrem');
    assert.equal(to("Can you say hello to Devil's Advocate?"), "Devil's Advocate");
    assert.equal(greetingRequest('Say hello to Ada', NAMES)?.hello, 'Hello!');
    assert.equal(greetingRequest("Ada'ya merhaba de", NAMES)?.hello, 'Merhaba!');
});

test('a name written as another language hears it', () => {
    for (const [t, name] of [["Kritik'e selam söyle", 'Critic'], ['Kritike selam söyler misin?', 'Critic'], ["Prezenter'a selam söyle", 'Presenter'], ["Presentır'a selam söyle", 'Presenter'], ['Peresén Tere selam söyler misin?', 'Presenter']] as const) {
        assert.equal(to(t), name, t);
    }
});

test('other ways to ask', () => {
    for (const t of ["Evet, Critic'e selam söyle", "Critic'e selam yolla", "Critic'e benim için selam söyler misin?", "Critic'e selam söylemeni istiyorum", "Critic'i selamla", "Selam söyle Critic'e", 'Greet Critic']) {
        assert.equal(to(t), 'Critic', t);
    }
});

test('a greeting for the chat, or for everyone', () => {
    assert.deepEqual(greetingRequest("Chat'e selam söyle", NAMES), { name: '', hello: 'Selam!', chat: true });
    assert.deepEqual(greetingRequest('Herkese selam söyle', NAMES), { name: '', hello: 'Herkese selam!', chat: true });
});

test('a name not heard clearly is not guessed', () => {
    for (const t of ['Selam söyle', 'Anneme selam söyle', "Deniz'e Ada'ya selam söyle"]) assert.equal(to(t), '', t);
});

test('anything else is left to the model', () => {
    for (const t of ["Presenter'a sor, diskriminant neden önemli?", "Presenter'a selam söyle ve diskriminantı sor", "Presenter'a selam söyleme", 'Selam Presenter', 'Merhaba, bu adımda ne anlatılıyor, söyler misin?', '']) {
        assert.equal(greetingRequest(t, NAMES), null, t);
    }
});

test('only a greeting', () => {
    assert.deepEqual(['Selam!', 'Merhaba', 'Selam, nasılsın?', undefined].map(onlyHello), [true, true, false, false]);
});
