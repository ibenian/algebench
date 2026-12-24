import { test } from 'node:test';
import assert from 'node:assert/strict';
import { visualProgress, typeAlongNeedsPicture } from './type-along.js';
import { draftStatus } from './focus.js';

test('Visual Cue reports only revealed elements, without treating Full as earned progress', () => {
    const surface = { where: 'Visual Cue, in Type along', visible: true, path: 'sort.py', mode: 'partial',
        diagram: { items: [{ kind: 'array', id: 'arr', items: [1, 2, 3] }], given: ['arr'] },
        revealed: ['arr', 'arr.0', 'arr.0'] };
    const [first] = visualProgress([surface]);
    assert.equal(first?.initially_shown, 1);
    assert.deepEqual(first?.unlocked_elements, ['arr.0']);
    assert.equal(first?.revealed, 2);
    assert.equal(first?.visible_count, 2);
    assert.ok(!JSON.stringify(first).includes('arr.2'));
    surface.revealed.push('arr.1');
    assert.equal(visualProgress([surface])[0]?.revealed, 3);
    const [full] = visualProgress([{...surface, mode:'full', recipe:true}]);
    assert.equal(full?.kind, 'Algorithm Recipe');
    assert.equal(full?.visible_count, 4);
    assert.equal(full?.revealed, 3);
    assert.deepEqual(visualProgress([{...surface, visible:false}]), []);
});

test('ordinary Type Along questions use text and keep the draft around the cursor', () => {
    assert.equal(typeAlongNeedsPicture(undefined), false);
    assert.equal(typeAlongNeedsPicture('viewport'), false);
    assert.equal(typeAlongNeedsPicture('typealong'), true);
    const full = 'a\n'.repeat(200);
    assert.equal(draftStatus(full, 3, 3).draft, full);
    const long = 'x'.repeat(9000) + 'cursor' + 'y'.repeat(5000);
    const part = draftStatus(long, 9000, 9006);
    assert.equal(part.selection, 'cursor');
    assert.ok(part.truncated && part.draft.includes('cursor'));
});
