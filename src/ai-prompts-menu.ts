/**
 * The "⋯" beside an Ask-AI ✦: a menu of prompts sent to the tutor (sendAiPrompt: a click sends, ⌘/Ctrl-click puts the
 * question in the chat box to edit). One implementation for every panel that offers one (the Code panel, the
 * Knowledge Graph toolbar). Items are re-checked each time the menu opens, so their state follows what is on screen.
 * A menu with `load` makes its items when it opens (the Animation tab's suggestions), showing `loading` until they come.
 */
import { sendAiPrompt, type AiAsk } from '/labels.js';
import { menuPlacement } from '/menu-placement.js';

export interface AiMenuItem {
    label: string;
    /** The ask, built when the item is clicked; null sends nothing. */
    ask?: () => AiAsk | null;
    /** In place of an ask: what the item does itself when clicked (the menu only closes first). */
    run?: (e: MouseEvent) => void;
    /** Whether the item is offered now (checked when the menu opens). */
    shown?: () => boolean;
    /** Whether the item can be used now (checked when the menu opens). */
    disabled?: () => boolean;
    /** Its tooltip (checked when the menu opens). */
    title?: () => string;
}

export interface AiPromptsMenuOptions {
    /** Classes of the wrapper, after `preset-more`. */
    className: string;
    /** Classes of the ⋯ button. */
    buttonClassName: string;
    title: string;
    ariaLabel: string;
    items: AiMenuItem[];
    /** The area the open menu stays within (the closest ancestor matching it, else the page). */
    boundsSelector: string;
    /** Sent without posting a question (only for asks without a `display`). */
    silent?: boolean;
    /** Runs before an item sends (a host making room for the chat, say). */
    beforeSend?: () => void;
    /** In place of `items`, or after them: the items made when the menu opens, each time (the host keeps them). */
    load?: () => Promise<AiMenuItem[]>;
    /** Shown in the menu while `load` runs. */
    loading?: string;
    /** Shown in the menu when `load` fails or comes back empty (its error's message, else this). */
    empty?: string;
    /** Drop down in front of everything (fixed to the window, under the ⋯), not clipped by the panel it sits in;
     *  it then stays within the window, and closes when the page under it scrolls or the window resizes. */
    front?: boolean;
}

export function makeAiPromptsMenu(o: AiPromptsMenuOptions): HTMLElement {
    const wrap = document.createElement('span'); wrap.className = `preset-more ${o.className}`;
    const toggle = document.createElement('button'); toggle.type = 'button'; toggle.className = o.buttonClassName; toggle.textContent = '⋯';
    toggle.title = o.title; toggle.setAttribute('aria-label', o.ariaLabel);
    toggle.setAttribute('aria-haspopup', 'menu'); toggle.setAttribute('aria-expanded', 'false');
    const menu = document.createElement('div'); menu.className = 'preset-more-menu'; menu.setAttribute('role', 'menu'); menu.hidden = true;
    const close = () => {
        menu.hidden = true; toggle.setAttribute('aria-expanded', 'false');
        document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', escape, true);
        document.removeEventListener('scroll', scrolled, true); window.removeEventListener('resize', close);
    };
    const scrolled = (e: Event) => { if (!menu.contains(e.target as Node)) close(); };
    const outside = (e: Event) => { if (!wrap.contains(e.target as Node)) close(); };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') { close(); toggle.focus(); } };
    const row = (entry: AiMenuItem) => {
        const item = document.createElement('button'); item.type = 'button'; item.className = 'preset-more-item'; item.setAttribute('role', 'menuitem');
        item.textContent = entry.label;
        item.addEventListener('click', (e) => {
            close();
            if (entry.run) { entry.run(e); return; }
            const ask = entry.ask?.() ?? null;
            if (!ask) return;
            o.beforeSend?.();
            sendAiPrompt(ask, e, { silent: o.silent });
        });
        menu.append(item);
        return { entry, item };
    };
    const fixed = o.items.map(row);
    let rows = fixed, opened = 0;
    const note = (text: string) => { const n = document.createElement('div'); n.className = 'preset-more-note'; n.setAttribute('role', 'status'); n.textContent = text; return n; };
    const check = () => {
        for (const { entry, item } of rows) {
            item.hidden = !(entry.shown?.() ?? true);
            item.disabled = entry.disabled?.() ?? false;
            item.title = entry.title?.() ?? 'Click to send · ⌘/Ctrl-click to edit';
        }
    };
    const place = () => {
        menu.style.left = '0px'; menu.style.maxWidth = '';
        if (o.front) {
            const view = document.documentElement, at = toggle.getBoundingClientRect(), margin = 8;
            const { offset, maxWidth } = menuPlacement(at.left, menu.getBoundingClientRect().width, 0, view.clientWidth, margin);
            const top = at.bottom + 6;
            Object.assign(menu.style, { position: 'fixed', top: `${top}px`, bottom: 'auto', left: `${at.left + offset}px`,
                maxWidth: `${maxWidth}px`, maxHeight: `${Math.max(120, view.clientHeight - top - margin)}px`, zIndex: '1000' });
            return;
        }
        const bounds = (wrap.closest(o.boundsSelector) ?? document.documentElement).getBoundingClientRect();
        const { offset, maxWidth } = menuPlacement(wrap.getBoundingClientRect().left, menu.getBoundingClientRect().width,
            Math.max(0, bounds.left), Math.min(bounds.right, document.documentElement.clientWidth));
        menu.style.maxWidth = `${maxWidth}px`; menu.style.left = `${offset}px`;
    };
    // The loaded items, made again each time the menu opens: what is loaded can change with what is on screen.
    const reload = async (load: () => Promise<AiMenuItem[]>) => {
        const at = ++opened;
        for (const { item } of rows.slice(fixed.length)) item.remove();
        menu.querySelector('.preset-more-note')?.remove();
        rows = fixed;
        const waiting = note(o.loading ?? 'Loading…'); menu.append(waiting);
        let got: AiMenuItem[] = [], failed = '';
        try { got = await load(); } catch (e) { failed = (e as Error).message; }
        if (at !== opened) return;
        waiting.remove();
        rows = [...fixed, ...got.map(row)];
        if (!got.length) menu.append(note(failed || o.empty || 'Nothing to show.'));
        check();
        if (!menu.hidden) { place(); if (document.activeElement === toggle || !menu.contains(document.activeElement)) menu.querySelector<HTMLButtonElement>('button:not(:disabled):not([hidden])')?.focus(); }
    };
    toggle.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!menu.hidden) { close(); return; }
        check();
        menu.hidden = false; place();
        if (o.load) void reload(o.load);
        toggle.setAttribute('aria-expanded', 'true');
        document.addEventListener('pointerdown', outside, true); document.addEventListener('keydown', escape, true);
        if (o.front) { document.addEventListener('scroll', scrolled, true); window.addEventListener('resize', close); }
        menu.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
    });
    wrap.append(toggle, menu);
    return wrap;
}
