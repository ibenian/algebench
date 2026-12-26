import { test } from 'node:test';
import assert from 'node:assert/strict';
import { latest, Unheard } from './unheard.js';

test('what was said is kept in order with who said it, until the next session', () => {
    const u = new Unheard();
    u.add('Presenter', ' The parabola\n opens up. ');
    u.add('Critic', '  ');
    u.add('Critic', 'Why?');
    assert.deepEqual(u.read(), [{ who: 'Presenter', text: 'The parabola opens up.' }, { who: 'Critic', text: 'Why?' }]);
    u.clear();
    assert.deepEqual(u.read(), []);
});

test('a long reading keeps its end', () => {
    const u = new Unheard();
    u.add('Presenter', 'a'.repeat(5000));
    u.add('Critic', 'the end');
    const said = u.read();
    assert.equal(said.at(-1)?.text, 'the end');
    assert.ok(said[0]!.text.startsWith('…') && said[0]!.text.length < 4000);
    assert.deepEqual(latest([{ who: 'A', text: 'one' }, { who: 'B', text: 'three' }], 5), [{ who: 'B', text: 'three' }]);
});
