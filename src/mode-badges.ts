/**
 * The modes on, as badges in the status bar (seen from any panel): the chat's (Quiz mode, Interview me, ...) and Type
 * along's (Quiz me, Pair with me, ...). Each source keeps its own state and says what it has on; this draws them all,
 * side by side under a MODE label, right of the session strip's chips (beside CTX without one). A badge whose mode
 * can be ended from here has a ×.
 */

export interface ModeBadge {
    icon: string;
    label: string;
    /** What the mode is and how it ends, on hover. */
    title: string;
    /** Ends the mode (the badge then shows a ×). */
    end?: () => void;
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
    // Right of the session strip (who is in the session, then what mode it is in), else beside CTX.
    const strip = document.getElementById('participants-strip');
    // Its Invite button (invite-ui.ts) belongs to the strip: the modes come after it.
    const after = strip?.parentElement === bar ? document.getElementById('session-invite-btn') ?? strip : document.getElementById('context-status');
    if (box.parentElement !== bar || box.previousElementSibling !== after) bar.insertBefore(box, after?.nextSibling ?? null);
    box.hidden = !all.length;
    if (now === shown) return;
    shown = now;
    const label = document.createElement('span');
    label.className = 'mode-badges-label';label.textContent = 'Mode';
    box.replaceChildren(label, ...all.map(b => {
        const badge = document.createElement('span');
        badge.className = 'mode-badge';badge.dataset.source = b.source;badge.title = b.title;
        // The pill glows faintly, slowly, like the Tour's beacon: the mode is on (style.css).
        const icon = document.createElement('span');
        icon.className = 'mode-badge-icon';icon.textContent = b.icon;
        badge.append(icon, ` ${b.label}`);
        if (b.end) {
            const x = document.createElement('button');
            x.type = 'button';x.className = 'mode-badge-end';x.textContent = '×';
            x.title = `End ${b.label}`;x.setAttribute('aria-label', x.title);
            x.addEventListener('click', e => { e.stopPropagation();b.end!(); });
            badge.append(x);
        }
        return badge;
    }));
    box.hidden = !all.length;
}
