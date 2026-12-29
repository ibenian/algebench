/**
 * The modes on, as badges in the status bar (seen from any panel): the chat's (Quiz mode, Interview me, ...) and Type
 * along's (Quiz me, Pair with me, ...). Each source keeps its own state and says what it has on; this draws them all,
 * side by side under a MODE label, with what is going on: left of the Type Along pill (code-practice.ts) and the
 * Learning Plan's. The session strip has only who is in the session. A badge whose mode can be ended from here has a ×.
 */

export interface ModeBadge {
    icon: string;
    label: string;
    /** What the mode is and how it ends, on hover. */
    title: string;
    /** Ends the mode (the badge then shows a ×). */
    end?: () => void;
    /** Its icon ends it too, when pressed: what that does, on hover. */
    dot?: string;
    /** What is going on in it now, a line each, the first its heading: shown right above the badge while pointed at. */
    info?: () => string[];
    /** The badge itself was pressed. */
    press?: () => void;
}

const bySource = new Map<string, ModeBadge[]>();
let shown = '';

/** Say which modes `source` has on now (none: an empty list). Repainted only when what shows changes. */
export function setModes(source: string, badges: ModeBadge[]): void {
    if (badges.length) bySource.set(source, badges);else bySource.delete(source);
    paint();
}

function paint(): void {
    const bar = document.getElementById('status-bar');
    if (!bar) return;
    const all = [...bySource.entries()].flatMap(([source, bs]) => bs.map(b => ({source, ...b})));
    const now = all.map(b => `${b.source}:${b.icon}${b.label}${b.end ? '×' : ''}`).join('|');
    let box = document.getElementById('mode-badges');
    if (!box) {
        box = document.createElement('span');
        box.id = 'mode-badges';box.className = 'mode-badges';box.setAttribute('role', 'status');box.setAttribute('aria-label', 'Modes on');
    }
    const before = ['practice-status', 'plan-status', 'kg-status'].map(id => document.getElementById(id)).find(e => e?.parentElement === bar) ?? null;
    if (box.parentElement !== bar || box.nextElementSibling !== before) bar.insertBefore(box, before);
    box.hidden = !all.length;
    if (now === shown) return;
    shown = now;
    const label = document.createElement('span');
    label.className = 'mode-badges-label';label.textContent = 'Mode';
    box.replaceChildren(label, ...all.map(b => {
        const badge = document.createElement('span');
        badge.className = 'mode-badge';badge.dataset.source = b.source;if (!b.info) badge.title = b.title;
        // The pill glows faintly, slowly, like the Tour's beacon: the mode is on (style.css).
        const icon = document.createElement(b.dot && b.end ? 'button' : 'span');
        icon.className = 'mode-badge-icon';icon.textContent = b.icon;
        if (b.dot && icon instanceof HTMLButtonElement) {
            icon.type = 'button';icon.title = b.dot;icon.setAttribute('aria-label', b.dot);
            icon.addEventListener('click', e => { e.stopPropagation();b.end!(); });
        }
        badge.append(icon, ` ${b.label}`);
        if (b.end) {
            const x = document.createElement('button');
            x.type = 'button';x.className = 'mode-badge-end';x.textContent = '×';
            x.title = `End ${b.label}`;x.setAttribute('aria-label', x.title);
            x.addEventListener('click', e => { e.stopPropagation();b.end!(); });
            badge.append(x);
        }
        if (b.info) tellAbove(badge, b.info);
        if (b.press) {
            badge.classList.add('mode-badge-press');badge.tabIndex = 0;badge.setAttribute('aria-label', b.title);
            badge.addEventListener('click', () => b.press!());
            badge.addEventListener('keydown', e => { if (e.target === badge && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault();b.press!(); } });
        }
        return badge;
    }));
    box.hidden = !all.length;
}

/** A small box right above the badge while it is pointed at (or focused), kept up to date. */
function tellAbove(badge: HTMLElement, info: () => string[]): void {
    let box: HTMLElement | null = null, timer = 0;
    const write = () => {
        if (!box || !badge.isConnected) { hide();return; }
        box.replaceChildren(...info().map((line, i) => Object.assign(document.createElement(i ? 'span' : 'b'), {textContent: line})));
        // Above the badge and on the page, wherever the badge stands in the bar.
        const at = badge.getBoundingClientRect();
        box.style.left = `${Math.max(8, Math.min(at.left + at.width / 2 - box.offsetWidth / 2, innerWidth - box.offsetWidth - 8))}px`;
        box.style.bottom = `${innerHeight - at.top + 6}px`;
    };
    const show = () => {
        if (box) return;
        box = document.createElement('div');box.className = 'mode-badge-info';box.setAttribute('role', 'tooltip');
        document.body.append(box);write();timer = window.setInterval(write, 500);
    };
    const hide = () => { clearInterval(timer);box?.remove();box = null; };
    badge.addEventListener('pointerenter', show);badge.addEventListener('pointerleave', hide);
    badge.addEventListener('focusin', () => { if (badge.matches(':focus-visible')) show(); });badge.addEventListener('focusout', hide);
    badge.addEventListener('click', hide);
}
