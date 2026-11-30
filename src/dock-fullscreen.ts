/**
 * A dock tab fullscreen (the Code panel, the Notebook): the dock's panel covers the scene panel and the 3D view, up
 * to the right panel (kept, so the chat stays at hand). The dock keeps its place in the layout, so the view
 * underneath isn't resized; the panel floats over it, sized to reach the right panel's edge. Esc, the button again,
 * another dock tab, or closing the dock ends it.
 *
 * The body carries `dock-fullscreen` (the layout, style.css) and the tab's own class (what else changes for it).
 */
export const FULL_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
export const UNFULL_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>';

export interface DockFullscreenOptions {
    /** The dock tab (`data-dock-tab`). */
    tab: string;
    /** The body class while it is fullscreen, besides `dock-fullscreen`. */
    bodyClass: string;
    /** The button's tooltip when not fullscreen; its aria-label is `ariaLabel`. */
    title: string;
    ariaLabel: string;
    onEnter?: () => void;
    onExit?: () => void;
    /** Something open over the tab takes Esc first (a menu, a focus mode). */
    keepOnEscape?: () => boolean;
}

/** Wires `button` to toggle the tab fullscreen; returns the switch. */
export function dockFullscreen(button: HTMLButtonElement, opts: DockFullscreenOptions): (on: boolean) => void {
    const dock = document.getElementById('scene-dock'), panel = document.getElementById('scene-dock-panel');
    const right = document.getElementById('explanation-panel'), main = document.getElementById('main-content');
    let on = false, watch: ResizeObserver | null = null, openWatch: MutationObserver | null = null;
    const size = () => {
        if (!on || !dock || !panel || !main) return;
        const left = dock.getBoundingClientRect().left;
        // The view's own gutter before the right panel, as the board leaves it: the resize handle sits in it,
        // uncovered, so the right panel stays resizable.
        const view = document.getElementById('viewport');
        const gutter = view ? parseFloat(getComputedStyle(view).paddingRight) || 0 : 0;
        const grip = document.getElementById('panel-resize-handle');
        const edge = right && !right.classList.contains('hidden') && right.offsetWidth
            ? Math.min(right.getBoundingClientRect().left - gutter, grip && grip.offsetWidth ? grip.getBoundingClientRect().left : Infinity)
            : main.getBoundingClientRect().right - gutter;
        panel.style.width = `${Math.max(320, edge - left)}px`;
    };
    const paint = () => {
        button.innerHTML = on ? UNFULL_ICON : FULL_ICON;button.setAttribute('aria-pressed', String(on));
        button.title = on ? 'Exit fullscreen (Esc)' : opts.title;
        button.setAttribute('aria-label', on ? 'Exit fullscreen' : opts.ariaLabel);
    };
    const key = (e: KeyboardEvent) => {
        if (e.key !== 'Escape' || e.defaultPrevented || opts.keepOnEscape?.()) return;
        e.preventDefault();e.stopPropagation();set(false);
    };
    const tabs = (e: Event) => { const t = (e.target as Element).closest<HTMLElement>('.dock-tab');if (t && t.dataset.dockTab !== opts.tab) set(false); };
    function set(next: boolean): void {
        if (next === on || !dock || !panel) return;
        if (next) {
            // Open the dock on this tab first (switching tabs ends another tab's fullscreen).
            if (!panel.classList.contains('open')) document.getElementById('scene-dock-toggle')?.click();
            const tab = document.querySelector<HTMLButtonElement>(`.dock-tab[data-dock-tab="${opts.tab}"]`);
            if (tab && !tab.classList.contains('active')) tab.click();
            dock.style.width = `${dock.offsetWidth}px`;   // its place in the layout stays: the view isn't resized
            on = true;document.body.classList.add('dock-fullscreen', opts.bodyClass);opts.onEnter?.();size();
            watch = new ResizeObserver(size);
            for (const el of [main, right]) if (el) watch.observe(el);
            window.addEventListener('resize', size);
            document.addEventListener('keydown', key, true);
            document.addEventListener('click', tabs, true);
            openWatch = new MutationObserver(() => { if (!panel.classList.contains('open')) set(false); });
            openWatch.observe(panel, {attributes: true, attributeFilter: ['class']});
        } else {
            // Straight back to its width: no slide (the panel's width transition is off for this change).
            panel.classList.add('resizing');
            on = false;document.body.classList.remove('dock-fullscreen', opts.bodyClass);opts.onExit?.();
            panel.style.width = '';dock.style.width = '';
            void panel.offsetWidth;
            requestAnimationFrame(() => panel.classList.remove('resizing'));
            watch?.disconnect();watch = null;openWatch?.disconnect();openWatch = null;
            window.removeEventListener('resize', size);
            document.removeEventListener('keydown', key, true);
            document.removeEventListener('click', tabs, true);
        }
        paint();
    }
    button.addEventListener('click', () => set(!on));
    paint();
    return set;
}
