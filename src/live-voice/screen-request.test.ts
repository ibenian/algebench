import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asksToLook, ScreenRequest } from './screen-request.js';
import { pictureSource } from './picture.js';
import { PictureReceipt } from './picture-receipt.js';
import { Transcript } from './transcript.js';

test('only explicit screen requests trigger the local capture shortcut', () => {
    for (const text of ['Ekrana bak!', 'Şimdi ekrana bi bak.', 'Ekranıma bakabilir misin?', 'Look at the screen']) {
        assert.ok(asksToLook(text), text);
    }
    for (const text of ['Ekrana bakma', 'Ekrana bak dedim', 'Sahneye bakmıyorum', 'Do not check the screen']) {
        assert.ok(!asksToLook(text), text);
    }
});

test('only learner speech triggers a picture, shared with look for that turn', async () => {
    const captures: string[] = [];
    const request = new ScreenRequest(async target => { captures.push(target); return target; });
    const transcript = new Transcript();
    for (const source of ['model', 'user']) {
        transcript.add({ event_type: 'output.transcript.start', transcript_id: source, source });
        for (const text of ['Ekra', 'na bak']) {
            const utterance = transcript.add({ event_type: 'output.transcript.delta', transcript_id: source, text });
            if (source === 'model') assert.equal(utterance, undefined);
            if (utterance) request.update(utterance);
        }
    }
    await new Promise(resolve => setTimeout(resolve, 250));
    assert.deepEqual(captures, ['viewport']);
    await request.look();
    assert.deepEqual(captures, ['viewport']);
    request.reset();
    request.update('Ekrana bak');
    await request.look('code');
    await new Promise(resolve => setTimeout(resolve, 250));
    assert.deepEqual(captures, ['viewport', 'code']);
});

test('a panel picture is named for the capture, independent of a graph in the main view', () => {
    assert.equal(pictureSource('viewport', false, false), 'Main viewport');
    assert.equal(pictureSource('viewport', true, false), 'Semantic graph');
    assert.equal(pictureSource('viewport', true, true), 'Main viewport + Semantic graph');
    assert.equal(pictureSource('notebook', true, true), 'Notebook');
    assert.equal(pictureSource('code', true, false), 'Code · read-only');
});

test('only the latest sent picture can be confirmed, and text results never give away the code', () => {
    const receipt = new PictureReceipt();
    const first = receipt.nextCode(), last = receipt.nextCode();
    assert.notEqual(first, last);
    assert.equal(receipt.verify(first).ok, false);
    receipt.sent(first, 'Code');
    assert.equal(receipt.verify(first).ok, true);
    receipt.sent(last, 'Notebook');
    assert.equal(receipt.verify(first).ok, false);
    assert.equal(JSON.stringify(receipt.verify(first)).includes(last), false);
    assert.deepEqual(receipt.verify(last), { ok: true, source: 'Notebook' });
});
