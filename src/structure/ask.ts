/**
 * Structural diagrams, the Ask-AI button: hovering an element of a drawn diagram shows the sparkle button beside it,
 * the same button as everywhere else (labels.ts): a click asks the tutor about that element, ⌘/Ctrl-click puts the
 * question and its context in the chat to edit first. Only what shows can be asked about: a part Visual Cue keeps
 * hidden (or draws as a silhouette) gets no button.
 */
import {makeAiAskButton} from '/labels.js';
import {ownerOf} from './layout.js';
import {describe, elementOf, structureAsk, structureCaptionAsk, structureSummaryAsk, type StructurePlace} from './ask-message.js';
import type {Rendered} from './view.js';
import type {Shape} from './model.js';

/** What a surface has drawn: a static diagram's view (view.ts `Rendered`), or an animation's frame now. */
type Drawn = Pick<Rendered, 'normalized' | 'drawn'> & {layout: Rendered['layout']};

const HIDE_MS = 220;
/** What `hovered` is while the pointer is on the diagram's caption. */
const CAPTION = '#caption';

/** Show the button on hover over `host`'s diagram; `current` says what is drawn there now and where it is. Returns
 *  what takes the button away again (a surface that goes, as an animation card does). */
export function enableStructureAsk(host: HTMLElement, current: () => {rendered: Drawn | null; place: StructurePlace} | null): () => void {
    let hovered: string | null = null, hideTimer = 0;
    const btn = makeAiAskButton('ai-ask-btn sv-ask-btn', 'Ask AI about this element', () => {
        const now = current();
        if (!now?.rendered || !hovered) return null;
        // The caption under the diagram: asked about as a whole.
        if (hovered === CAPTION) return structureCaptionAsk(now.rendered.normalized, host.querySelector('.sv-caption')?.textContent ?? '', now.place);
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
    /** The button at the top right of `box`'s element, `what` being hovered (marked as asked about). */
    function showOn(box: Element, what: string) {
        clearTimeout(hideTimer);
        hovered = what;
        host.querySelector('.sv-asking')?.classList.remove('sv-asking');
        box.classList.add('sv-asking');
        const r = box.getBoundingClientRect(), b = btn.getBoundingClientRect();
        const w = b.width || 20, h = b.height || 20;
        btn.style.left = `${Math.min(window.innerWidth - w - 2, r.right - w / 2)}px`;
        btn.style.top = `${Math.max(2, r.top - h / 2)}px`;
        btn.style.opacity = '1';btn.style.pointerEvents = 'auto';
    }
    function show(el: SVGElement, own: string, r: Drawn) {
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
        // The caption (HTML under the drawing, shown once the whole diagram is): the button beside it, as beside an element.
        const cap = (e.target as Element).closest?.('.sv-caption') as HTMLElement | null;
        if (cap && host.contains(cap) && !cap.hidden) { if (hovered !== CAPTION) showOn(cap, CAPTION);else clearTimeout(hideTimer);return; }
        // The drawn part under the pointer (a diagram's parts are the svg's children; an animation's sit in a group).
        let el: SVGElement | null = (e.target as Element).closest?.('svg *') as SVGElement | null, i = -1;
        for (; el && !(el instanceof SVGSVGElement); el = el.parentElement as SVGElement | null) if ((i = r.drawn.indexOf(el)) >= 0) break;
        // Only what shows: not a hidden part nor a silhouette, nor an animation's room or gap, nor the diagram's chrome.
        if (i < 0 || ['sv-concealed', 'sv-silhouette', 'sv-anim-pad', 'sv-anim-gap'].some(c => el!.classList.contains(c))) { if (hovered) hide();return; }
        const own = ownerOf(r.layout.prims[i]!);
        if (!elementOf(own) || !structureAsk(r.normalized, own, [], now!.place)) { if (hovered) hide();return; }
        if (own !== hovered) show(el!, own, r);else clearTimeout(hideTimer);
    });
    host.addEventListener('pointerleave', () => hide());
    host.addEventListener('scroll', () => hide(true), true);
    // The whole diagram: a button at the right of its title row, asking for a summary of what it draws. Each drawing
    // replaces the figure, so the button goes back on whenever the host is drawn again.
    const summary = makeAiAskButton('ai-ask-btn sv-ask-all', 'Ask AI to summarize this diagram', () => {
        const now = current(), r = now?.rendered;
        if (!r) return null;
        // The diagram's JSON goes with it only when every part shows: Visual Cue's hidden parts are the learner's to build.
        const whole = !r.drawn.some(e => e.classList.contains('sv-concealed') || e.classList.contains('sv-silhouette'));
        return structureSummaryAsk(r.normalized, visibleTexts(r), host.querySelector<HTMLElement>('.sv-caption:not([hidden])')?.textContent ?? '', now.place, {whole});
    });
    const placeSummary = () => {
        const figure = host.querySelector<HTMLElement>(':scope > .sv-figure');
        if (!figure || figure.contains(summary)) return;
        let row = figure.querySelector<HTMLElement>(':scope > .sv-title');
        if (!row) { row = document.createElement('figcaption');row.className = 'sv-title';figure.prepend(row); }
        row.classList.add('sv-title-row');
        // First among the figure's own tools when it has them (copy, JSON, notebook, ⋯, ×: code-panel.ts), else at the end.
        const tools = row.querySelector<HTMLElement>(':scope > .sv-title-tools');
        if (tools) tools.prepend(summary);else row.append(summary);
    };
    placeSummary();
    const watch = new MutationObserver(placeSummary);
    watch.observe(host, {childList: true});
    return () => { btn.remove();watch.disconnect();summary.remove(); };
}

/** The text of every part that shows now (not a hidden part's, nor a silhouette's): what the whole diagram says. */
function visibleTexts(r: Drawn): string[] {
    const out: string[] = [];
    r.layout?.prims.forEach((p, i) => {
        const e = r.drawn[i];
        if (!e || e.classList.contains('sv-concealed') || e.classList.contains('sv-silhouette')) return;
        if (p.t === 'text') out.push(p.text);
        else if (p.t === 'math') out.push(p.tex);
    });
    return out;
}

/** The text shown for an element now: its own and its parts' visible text (never a hidden part's). */
function textsOf(r: Drawn, own: string): string[] {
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

/** Whether a drawn part shows: not hidden by Visual Cue, nor a silhouette, nor an animation's padding. */
const showing = (e: Element | undefined): e is SVGElement => !!e && !['sv-concealed', 'sv-silhouette', 'sv-anim-pad', 'sv-anim-gap'].some(c => e.classList.contains(c));

/**
 * What a presenter can point at on a drawn diagram (presenter.ts `struct:<address>` targets): every shape, element,
 * link, pointer and range that shows, with what it is and the text it shows.
 */
export function structureTargets(r: Drawn, max = 160): {address: string; about: string}[] {
    const seen = new Set<string>(), out: {address: string; about: string}[] = [];
    const add = (address: string) => {
        if (!address || seen.has(address) || out.length >= max) return;
        seen.add(address);
        const about = describe(r.normalized, address);
        if (!about) return;
        const texts = [...new Set(textsOf(r, address).map(t => t.trim()).filter(Boolean))].slice(0, 6);
        out.push({address, about: `${about.what}${texts.length ? `, showing ${texts.map(t => `"${t.slice(0, 40)}"`).join(' · ')}` : ''}`});
    };
    r.layout?.prims.forEach((p, i) => {
        if (!showing(r.drawn[i])) return;
        const address = elementOf(ownerOf(p));
        // The shape a part belongs to first (`stack` before `stack.s2`): it is pointed at as a whole too.
        add(address.split('.')[0]!);add(address);
    });
    return out;
}

/** Where an addressed part of a drawn diagram is on screen: the box round what shows of it (its parts with it). */
export function structureRect(r: Drawn, address: string): DOMRect | null {
    // An element with an outline of its own (a cell, a tree node, a box): that outline. The rest it owns may reach
    // far from it (a tree node owns the edge up to its parent), which would aim a mark or an arrow off the node.
    const i = r.layout?.prims.findIndex(p => p.id === address) ?? -1, own = i >= 0 ? r.drawn[i] : undefined;
    if (i >= 0 && r.layout!.prims[i]!.t !== 'path' && showing(own) && own.isConnected) {
        const b = own.getBoundingClientRect();
        if (b.width || b.height) return b;
    }
    const rs: DOMRect[] = [];
    r.layout?.prims.forEach((p, i) => {
        const o = elementOf(ownerOf(p)), e = r.drawn[i];
        if ((o === address || o.startsWith(`${address}.`)) && showing(e) && e.isConnected) {
            const b = e.getBoundingClientRect();
            if (b.width || b.height) rs.push(b);
        }
    });
    // A group draws nothing of its own (its members are addressed by their own ids): the box round its members.
    if (!rs.length) {
        const group = findShape(r.normalized.diagram?.root, address);
        if (group?.kind === 'group') for (const item of group.items) { const b = structureRect(r, item.id);if (b) rs.push(b); }
    }
    if (!rs.length) return null;
    const x0 = Math.min(...rs.map(b => b.left)), y0 = Math.min(...rs.map(b => b.top)), x1 = Math.max(...rs.map(b => b.right)), y1 = Math.max(...rs.map(b => b.bottom));
    return new DOMRect(x0, y0, x1 - x0, y1 - y0);
}

/** The shape with this id, anywhere in the diagram (a group's members included). */
function findShape(at: Shape | undefined, id: string): Shape | null {
    if (!at) return null;
    if (at.id === id) return at;
    if (at.kind === 'group') for (const item of at.items) { const hit = findShape(item, id);if (hit) return hit; }
    return null;
}
