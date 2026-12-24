import test from 'node:test';
import assert from 'node:assert/strict';
import { beforeReply, Readback } from './readback.js';

test('only the addressed reply waits for readback, released on speech end or disconnect', async () => {
    const read = new Readback();
    let end = () => {};
    read.begin('Kore, why?', done => { end = done; });
    const pending = beforeReply('Kore, why?');
    assert.ok(pending);
    assert.equal(beforeReply('unrelated'), undefined);
    end();
    await pending;
    assert.equal(beforeReply('Kore, why?'), undefined);
    read.begin('another', () => {});
    end();
    assert.ok(beforeReply('another'));
    read.finish();
    assert.equal(beforeReply('another'), undefined);
});
