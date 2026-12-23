import { test } from 'node:test';
import assert from 'node:assert/strict';
import { angleLock, cameraButtons, chooseCamera } from './camera-views.js';

function panel() {
    const clicks: string[] = [];
    const buttons = ['Overview', 'Ride Along', 'Side (YZ)', 'Reset'].map(name => {
        const classes = new Set(name === 'Ride Along' ? ['cam-btn-follow'] : []);
        return {
            dataset: { view: name.toLowerCase().replace(/ /g, '-'), viewName: name },
            classList: { contains: (c: string) => classes.has(c) },
            click() { clicks.push(name); classes.add('active'); },
        };
    });
    return { clicks, root: { querySelectorAll: () => buttons } as unknown as ParentNode };
}

test('live camera choices include tracking and Reset, using the names on screen', () => {
    const { root, clicks } = panel();
    assert.deepEqual(cameraButtons(root).map(v => v.name), ['Overview', 'Ride Along', 'Side (YZ)', 'Reset']);
    for (const name of ['Ride Along', ' ride-along ', 'RIDE  ALONG', 'Side (YZ)', 'Reset']) chooseCamera(name, root);
    assert.deepEqual(clicks, ['Ride Along', 'Side (YZ)', 'Reset']);
});

test('unknown or internal views leave the camera alone and return the current choices', () => {
    const { root, clicks } = panel();
    for (const name of ['__agent', 'Top', 'constructor']) assert.throws(() => chooseCamera(name, root), /Ride Along/);
    assert.deepEqual(clicks, []);
});

test('Angle Lock uses the real toggle semantics and verifies the requested state', () => {
    let enabled = false, following = false, clicks = 0;
    const button = {
        classList: { contains: (key: string) => key === 'active' ? enabled : following },
        click() { clicks++; enabled = !enabled; },
    };
    const root = { querySelector: () => button } as unknown as ParentNode;
    assert.deepEqual(angleLock(undefined, root), { enabled: false, following: false });
    assert.deepEqual(angleLock('on', root), { enabled: true, following: false });
    following = true;
    assert.deepEqual(angleLock('on', root), { enabled: true, following: true });
    assert.equal(clicks, 1);
    assert.equal(angleLock('toggle', root)?.enabled, false);
    assert.equal(angleLock('off', root)?.enabled, false);
    assert.equal(clicks, 2);
    assert.throws(() => angleLock('unknown', root));
    button.click = () => {};
    assert.throws(() => angleLock('on', root), /did not change/);
});
