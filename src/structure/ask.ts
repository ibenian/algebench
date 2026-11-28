/**
 * Structural diagrams, the Ask-AI button: hovering an element of a drawn diagram shows the sparkle button beside it,
 * the same button as everywhere else (labels.ts): a click asks the tutor about that element, ⌘/Ctrl-click puts the
 * question and its context in the chat to edit first. Only what shows can be asked about: a part Visual Cue keeps
 * hidden (or draws as a silhouette) gets no button.
 */
import {makeAiAskButton} from '/labels.js';
import {ownerOf} from './layout.js';
import {elementOf, structureAsk, type StructurePlace} from './ask-message.js';
import type {Rendered} from './view.js';

const HIDE_MS = 220;

/** Show the button on hover over `host`'s diagram; `current` says what is drawn there now and where it is. */
export function enableStructureAsk(host: HTMLElement, current: () => {rendered: Rendered | null; place: StructurePlace} | null): void {
    let hovered: string | null = null, hideTimer = 0;
    const btn = makeAiAskButton('ai-ask-btn sv-ask-btn', 'Ask AI about this element', () => {
        const now = current();
        if (!now?.rendered || !hovered) return null;
        return structureAsk(now.rendered.normalized, hovered, textsOf(now.rendered, hovered), now.place);
    });
    Object.assign(btn.style, {position: 'fixed', margin: '0', opacity: '0', pointerEvents: 'none', zIndex: '9600'});
    btn.addEventListener('mouseenter', () => clearTimeout(hideTimer));
    btn.addEventListener('mouseleave', () => hide());
    btn.addEventListener('click', () => hide(true));
    document.body.append(btn);

    function hide(now = false) {
        clearTimeout(hideTimer);
        const go = () => { btn.style.opacity = '0';btn.style.pointerEvents = 'none';hovered = null;host.querySelector('.sv-asking')?.classList.remove('sv-asking'); };
        if (now) go();else hideTimer = window.setTimeout(go, HIDE_MS);
    }
    function show(el: SVGElement, own: string, r: Rendered) {
        clearTimeout(hideTimer);
        hovered = own;
        // Beside the element's outline (its cell, node or box) when it has one, else beside what is hovered.
        const address = elementOf(own);
        const i = r.layout!.prims.findIndex(p => p.id === address);
        const outline = i >= 0 && !r.drawn[i]!.classList.contains('sv-concealed') ? r.drawn[i]! : el;
        host.querySelector('.sv-asking')?.classList.remove('sv-asking');
        outline.classList.add('sv-asking');
        const box = outline.getBoundingClientRect(), b = btn.getBoundingClientRect();
        const w = b.width || 20, h = b.height || 20;
        btn.style.left = `${Math.min(window.innerWidth - w - 2, box.right - w / 2)}px`;
        btn.style.top = `${Math.max(2, box.top - h / 2)}px`;
        btn.style.opacity = '1';btn.style.pointerEvents = 'auto';
    }
    host.addEventListener('pointermove', e => {
        const now = current(), r = now?.rendered;
        if (!r?.layout) return;
        const el = (e.target as Element).closest?.('svg > *') as SVGElement | null;
        const i = el ? r.drawn.indexOf(el) : -1;
        // Only what shows: not a hidden part nor a silhouette, and not the diagram's own chrome.
        if (i < 0 || el!.classList.contains('sv-concealed') || el!.classList.contains('sv-silhouette')) { if (hovered) hide();return; }
        const own = ownerOf(r.layout.prims[i]!);
        if (!elementOf(own) || !structureAsk(r.normalized, own, [], now!.place)) { if (hovered) hide();return; }
        if (own !== hovered) show(el!, own, r);else clearTimeout(hideTimer);
    });
    host.addEventListener('pointerleave', () => hide());
    host.addEventListener('scroll', () => hide(true), true);
}

/** The text shown for an element now: its own and its parts' visible text (never a hidden part's). */
function textsOf(r: Rendered, own: string): string[] {
    const address = elementOf(own), out: string[] = [];
    r.layout?.prims.forEach((p, i) => {
        const o = elementOf(ownerOf(p)), e = r.drawn[i]!;
        if ((o === address || o.startsWith(`${address}.`)) && !e.classList.contains('sv-concealed') && !e.classList.contains('sv-silhouette')) {
            if (p.t === 'text') out.push(p.text);
            else if (p.t === 'math') out.push(p.tex);
        }
    });
    return out;
}
