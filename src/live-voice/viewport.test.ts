import { test } from 'node:test';
import assert from 'node:assert/strict';
import { viewportButtons, pressViewportButton } from './viewport.js';

function fixture() {
    const clicks: string[] = [];
    const control = (id: string, title: string, classes: string[] = []) => ({
        id, title, dataset: {} as Record<string, string>, visible: true, disabled: false, inert: false,
        matches(s: string) { return s === ':disabled' ? this.disabled : s.includes('#' + id); },
        getAttribute: () => null,
        closest() { return this.inert ? this : null; },
        getClientRects: () => [{}],
        checkVisibility() { return this.visible; },
        classList: { contains: (name: string) => classes.includes(name) },
        click() { clicks.push(id); },
    });
    const nodes = [control('settings-toggle', 'Display settings'), control('nav-play', '', ['playing']),
        control('follow-angle-lock-toggle', '', ['active']), control('more', '+', ['sp-btn'])];
    nodes[3]!.dataset = { param: 'arrowOpacity', dir: '+' };
    const root = { querySelector(s: string) {
        assert.equal(s, '#mathbox-wrapper');
        return { querySelectorAll: () => nodes };
    } } as unknown as ParentNode;
    return { root, nodes, clicks };
}

test('viewport tools list current names, toggle state and individual display controls', () => {
    const { root, clicks } = fixture();
    const choices = viewportButtons(root);
    assert.deepEqual(choices.map(c => c.name), ['Display settings', 'Pause', 'Angle Lock', 'Increase arrow opacity']);
    assert.equal(choices[2]?.active, true);
    pressViewportButton('pause', root);
    pressViewportButton(choices[3]!.id, root);
    assert.deepEqual(clicks, ['nav-play', 'more']);
});

test('re-checks visibility and rejects stale, disabled, ambiguous and out-of-scope requests', () => {
    const { root, nodes, clicks } = fixture();
    const old = viewportButtons(root);
    nodes.push({...nodes[0]!});
    assert.throws(() => pressViewportButton('Display settings', root), /Ambiguous/);
    nodes.pop();
    nodes[0]!.disabled = true;
    nodes[1]!.visible = false;
    nodes[2]!.inert = true;
    nodes.pop();
    for (const request of [...old.map(c => c.id), '#status-bar button', 'Talk live']) {
        assert.throws(() => pressViewportButton(request, root), /unavailable/);
    }
    assert.deepEqual(clicks, []);
});
