// The generated-pseudocode lifecycle: generate (memory only), pin (stored, overwriting), unpin (stored copy gone, the
// shown one stays), discard (memory only; the stored copy stays and is not brought back on this page), regenerate and
// pin over it, and restore in a new session (only for the source it was written for).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGeneratedPseudocode, pseudocodeFileFor } from './generated-pseudocode.ts';
import { pseudocodeWhere, type PinnedPseudocode, type PseudocodeStore } from './pseudocode-store.ts';
import type { CodeFile } from './code-panel-model.ts';

function memoryStore() {
    const rows = new Map<string, PinnedPseudocode>();
    const store: PseudocodeStore = {
        get: async at => structuredClone(rows.get(pseudocodeWhere(at)) ?? null),
        save: async rec => { rows.set(rec.where, structuredClone(rec)); },
        delete: async at => { rows.delete(pseudocodeWhere(at)); },
    };
    return {store, rows};
}

const code: CodeFile = {id: 'rl-log', path: 'interview/rate_limiter_log.py', language: 'python', source: 'def allow():\n    return True',
    sections: [{id: 'g', title: 'All', from: 1, to: 2}]} as CodeFile;
const v1 = {pseudocode: 'Function Allow():\n    Return true', sections: [{id: 'g', title: 'All', from: 1, to: 2}], annotations: [{name: 'Allow', text: 'Decides.'}]};
const v2 = {pseudocode: 'Function Allow():\n    Return yes', sections: [{id: 'g', title: 'All', from: 1, to: 2}]};

test('a generated file is named after its code and pairs with it', () => {
    const file = pseudocodeFileFor(code, v1);
    assert.deepEqual(file, {id: 'rl-log~pseudo', path: 'interview/rate_limiter_log.pseudo', language: 'pseudocode', source: v1.pseudocode,
        sections: v1.sections, annotations: v1.annotations});
    assert.equal('sections' in pseudocodeFileFor(code, {pseudocode: 'x', sections: []}), false);
});

test('generate, pin, unpin, discard, regenerate, pin over it, and restore in a new session', async () => {
    const {store, rows} = memoryStore();
    const page = createGeneratedPseudocode(store, () => 'interview', () => 7);

    // Generated: in memory, not stored.
    const made = page.add(code, v1);
    assert.equal(page.get(code), made);
    assert.ok(page.isGenerated(made));
    assert.equal(page.isGenerated({...made, id: 'rl-bucket-pseudo'}), false);
    assert.equal(await page.isPinned(code), false);
    assert.equal(rows.size, 0);

    // Pin: stored for the lesson and file.
    await page.pin(code);
    assert.ok(await page.isPinned(code));
    assert.deepEqual([...rows.keys()], ['interview|interview/rate_limiter_log.py']);
    assert.equal(rows.get('interview|interview/rate_limiter_log.py')!.savedAt, 7);

    // Unpin: the record is gone, the shown copy stays.
    await page.unpin(code);
    assert.equal(rows.size, 0);
    assert.equal(page.get(code), made);
    assert.equal(await page.isPinned(code), false);

    // Pin again, then discard: back to nothing on the page; the record stays and is not reloaded on this page.
    await page.pin(code);
    page.discard(code);
    assert.equal(page.get(code), undefined);
    assert.equal(page.isGenerated(made), false);
    assert.equal(rows.size, 1);
    assert.equal(await page.restore(code), undefined);

    // Regenerate: shown, not the pinned one until pinned; pinning overwrites the record.
    page.add(code, v2);
    assert.equal(await page.isPinned(code), false);
    assert.equal(rows.get('interview|interview/rate_limiter_log.py')!.content.pseudocode, v1.pseudocode);
    await page.pin(code);
    assert.equal(rows.size, 1);
    assert.equal(rows.get('interview|interview/rate_limiter_log.py')!.content.pseudocode, v2.pseudocode);

    // A new session: the pinned copy comes back, sections and all, and is the pinned one.
    const next = createGeneratedPseudocode(store, () => 'interview');
    const back = await next.restore(code);
    assert.deepEqual(back, pseudocodeFileFor(code, v2));
    assert.equal(next.get(code), back);
    assert.ok(await next.isPinned(code));
});

test('restore: nothing pinned, another lesson, or a changed source brings nothing back', async () => {
    const {store} = memoryStore();
    const page = createGeneratedPseudocode(store, () => 'interview');
    assert.equal(await page.restore(code), undefined);
    page.add(code, v1);
    await page.pin(code);
    assert.equal(await createGeneratedPseudocode(store, () => 'other-lesson').restore(code), undefined);
    assert.equal(await createGeneratedPseudocode(store, () => 'interview').restore({...code, source: code.source + '\n'}), undefined);
});

test('a failing store rejects pin and restore; the in-memory copy is untouched', async () => {
    const broken: PseudocodeStore = {get: () => Promise.reject(new Error('no db')), save: () => Promise.reject(new Error('no db')),
        delete: () => Promise.reject(new Error('no db'))};
    const page = createGeneratedPseudocode(broken, () => 'interview');
    const made = page.add(code, v1);
    await assert.rejects(page.pin(code));
    assert.equal(page.get(code), made);
    assert.equal(await page.restore(code), made);
});
