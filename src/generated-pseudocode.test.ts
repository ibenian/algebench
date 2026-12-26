// The generated-pseudocode lifecycle: written once and kept with the lesson, back on the next visit (only for the source
// it was written for), regenerated over the one before, and removed for good.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGeneratedPseudocode, pseudocodeFileFor } from './generated-pseudocode.ts';
import { pseudocodeWhere, type KeptPseudocode, type PseudocodeStore } from './pseudocode-store.ts';
import type { CodeFile } from './code-panel-model.ts';

function memoryStore() {
    const rows = new Map<string, KeptPseudocode>();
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

test('written once: kept with the lesson, and the same on the next visit', async () => {
    const {store, rows} = memoryStore();
    const page = createGeneratedPseudocode(store, () => 'interview', () => 7);
    const made = page.add(code, v1);
    assert.equal(page.get(code), made);
    assert.ok(page.isGenerated(made));
    assert.equal(page.isGenerated({...made, id: 'rl-bucket-pseudo'}), false);
    await page.save(code);
    assert.deepEqual([...rows.keys()], ['interview|interview/rate_limiter_log.py']);
    assert.equal([...rows.values()][0]!.savedAt, 7);

    const next = createGeneratedPseudocode(store, () => 'interview'), back = await next.restore(code);
    assert.deepEqual(back, made, 'the same file, so an attempt on it is found again');
    assert.equal(next.get(code), back);
});

test('regenerated, the new one takes the place of the old, here and in the store', async () => {
    const {store, rows} = memoryStore(), page = createGeneratedPseudocode(store, () => 'interview');
    page.add(code, v1);
    await page.save(code);
    assert.equal(page.add(code, v2).source, v2.pseudocode);
    await page.save(code);
    assert.equal(rows.size, 1);
    assert.equal((await createGeneratedPseudocode(store, () => 'interview').restore(code))!.source, v2.pseudocode);
});

test('removed, it is gone from the page and the store, until one is written again', async () => {
    const {store, rows} = memoryStore(), page = createGeneratedPseudocode(store, () => 'interview'), made = page.add(code, v1);
    await page.save(code);
    await page.discard(code);
    assert.equal(page.get(code), undefined);
    assert.equal(page.isGenerated(made), false);
    assert.equal(rows.size, 0);
    assert.equal(await page.restore(code), undefined);
    page.add(code, v2);
    assert.equal((await page.restore(code))!.source, v2.pseudocode);
});

test('restore: nothing kept, another lesson, or a changed source brings nothing back', async () => {
    const {store} = memoryStore();
    const page = createGeneratedPseudocode(store, () => 'interview');
    assert.equal(await page.restore(code), undefined);
    page.add(code, v1);
    await page.save(code);
    assert.equal(await createGeneratedPseudocode(store, () => 'other-lesson').restore(code), undefined);
    assert.equal(await createGeneratedPseudocode(store, () => 'interview').restore({...code, source: code.source + '\n'}), undefined);
});

test('a failing store rejects save and restore; the in-memory copy is untouched', async () => {
    const broken: PseudocodeStore = {get: () => Promise.reject(new Error('no db')), save: () => Promise.reject(new Error('no db')),
        delete: () => Promise.reject(new Error('no db'))};
    const page = createGeneratedPseudocode(broken, () => 'interview');
    const made = page.add(code, v1);
    await assert.rejects(page.save(code));
    assert.equal(page.get(code), made);
    assert.equal(await page.restore(code), made);
});
