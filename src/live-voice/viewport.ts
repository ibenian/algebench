import { observeButton, verifyView } from '/live-voice/verify-view.js';
import { chooseCamera } from '/live-voice/camera-views.js';
/** Only controls inside the 3D viewport. Never use model input as a selector. */
const normalize = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
const ids = new WeakMap<HTMLElement, number>();
let nextId = 0;

function label(el: HTMLElement): string {
    if (el.id === 'follow-angle-lock-toggle') return 'Angle Lock';
    if (el.id === 'nav-play') return el.classList.contains('playing') ? 'Pause' : 'Play';
    if (el.classList.contains('sp-btn')) {
        const param = el.dataset.param?.replace(/[A-Z]/g, c => ' ' + c.toLowerCase());
        return (el.dataset.dir === '+' ? 'Increase ' : 'Decrease ') + param;
    }
    if (el.classList.contains('slider-play-btn')) return el.title + ' ' + el.dataset.sliderId;
    return el.dataset.viewName || el.getAttribute('aria-label') || el.dataset.tip ||
        el.textContent?.trim() || el.title || el.id;
}

function buttons(root: ParentNode) {
    const wrapper = root.querySelector('#mathbox-wrapper');
    if (!wrapper) return [];
    const items = [];
    for (const el of wrapper.querySelectorAll<HTMLElement>('button, [role="button"], #settings-toggle')) {
        if (el.matches(':disabled') || el.closest('[hidden], [inert], [aria-disabled="true"], [aria-hidden="true"]') ||
            !el.getClientRects().length || !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
        const name = label(el);
        if (!name) continue;
        if (!ids.has(el)) ids.set(el, ++nextId);
        const pressed = el.getAttribute('aria-pressed') ?? el.getAttribute('aria-checked') ?? el.getAttribute('aria-expanded');
        const active = pressed !== null ? pressed === 'true' :
            el.matches('.cam-btn, .proj-btn, #settings-toggle, #follow-angle-lock-toggle') ? el.classList.contains('active') : undefined;
        items.push({ el, name, active, id: 'v' + ids.get(el) });
    }
    return items;
}

export function viewportButtons(root: ParentNode = document) {
    return buttons(root).map(({ id, name, active }) => ({ id, name, active }));
}

export function pressViewportButton(request: string, root: ParentNode = document) {
    const available = buttons(root);
    const matches = available.filter(b => normalize(b.name) === normalize(request));
    const byId = available.find(b => b.id === request);
    if (!byId && matches.length > 1) throw new Error('Ambiguous button. Ask which one, then use its id.');
    const match = byId ?? matches[0];
    if (!match) throw new Error('Button unavailable. Check the current viewport buttons.');
    if (match.el.classList.contains('cam-btn')) {
        const view = chooseCamera(match.name, root);
        return { name: match.name, verify: () => verifyView(view.key), camera: true };
    }
    const verify = observeButton(match.el, match.active);
    match.el.click();
    return { name: match.name, verify, camera: false };
}
