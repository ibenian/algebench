import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cardPlays, cardPointing, cardStops, createHand, releaseLaser, takeLaser} from './laser.ts';

test('showing one laser takes the other off, once, and never itself', () => {
    const on = new Set<string>(), hide = {hand: () => { on.delete('hand'); }, card: () => { on.delete('card'); }};
    const show = (k: 'hand' | 'card') => { takeLaser(hide[k]);on.add(k); };
    show('hand');assert.deepEqual([...on], ['hand']);
    show('card');assert.deepEqual([...on], ['card']);
    show('card');assert.deepEqual([...on], ['card']);
    show('hand');assert.deepEqual([...on], ['hand']);
    releaseLaser(hide.hand);
});

test('a laser that went by itself is not taken off again, and a late release leaves the one showing', () => {
    let a = 0, b = 0;
    const hideA = () => { a++; }, hideB = () => { b++; };
    takeLaser(hideA);releaseLaser(hideA);
    takeLaser(hideB);assert.equal(a, 0);
    releaseLaser(hideA);          // A's end arrives late: B is still the one showing
    takeLaser(hideA);assert.equal(b, 1);
    releaseLaser(hideA);
});

test('while a card plays the presenter’s laser is off, until it stops or leaves the page', () => {
    const card = {isConnected: true}, gone = {isConnected: true};
    let off = 0;
    takeLaser(() => { off++; });
    cardPlays(card);
    assert.deepEqual([off, cardPointing()], [1, true]);
    cardStops(card);assert.equal(cardPointing(), false);
    cardPlays(gone);gone.isConnected = false;
    assert.equal(cardPointing(), false);
});

test('the hand does one thing at a time, in the order asked, and goes on when one of them fails', async () => {
    const take = createHand(), log: string[] = [];
    const use = async (name: string, fail = false) => {
        const free = await take();
        try { log.push(`${name}+`);await new Promise(res => setTimeout(res, 5));if (fail) throw new Error(name); } finally { log.push(`${name}-`);free(); }
    };
    await Promise.allSettled([use('ring'), use('arrow', true), use('drawing')]);
    assert.deepEqual(log, ['ring+', 'ring-', 'arrow+', 'arrow-', 'drawing+', 'drawing-']);
});
