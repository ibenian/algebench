// ============================================================
// On screen: what of an element the user can see now. A presentation (the presenter's marks and arrows, the laser
// pointer of Visual Cue, the hand that writes on the code) shows only on what is seen: nothing on a tab not chosen,
// a folded section, a closed panel, a part scrolled out of its box, or one under a panel opened over it.
// ============================================================

/** The element that holds `el` on the page: its parent, or the host of the shadow root it is in. */
function holder(el: Element): Element | null {
    if (el.parentElement) return el.parentElement;
    const root = el.getRootNode();
    return root instanceof ShadowRoot ? root.host : null;
}

/** Whether `inner` is in the summary of `details` (the summary shows with the details folded; nothing else does). */
function inSummary(details: HTMLDetailsElement, inner: Element): boolean {
    const summary = details.querySelector(':scope > summary');
    return !!summary && summary.contains(inner);
}

/**
 * The part of `el`'s box the user can see: not hidden (by `hidden`, `display: none`, `visibility`, an opacity of 0,
 * or a folded `<details>` round it), cut to the window and to every box round it that clips (a scroll box, a tab's
 * pane). None when nothing of it shows. A line drawn flat (no height, or no width) counts while it is inside.
 */
export function visibleRect(el: Element | null | undefined): DOMRect | null {
    if (!el?.isConnected) return null;
    // Not checkVisibility: just after a folded details is opened again it still says hidden (Chrome), and the walk
    // below asks the same things. `visibility` is inherited, so the element's own says it for all round it.
    const own = getComputedStyle(el);
    if (own.visibility !== 'visible' || own.opacity === '0') return null;
    const r = el.getBoundingClientRect();
    if (!r.width && !r.height) return null;
    let x0 = Math.max(r.left, 0), y0 = Math.max(r.top, 0);
    let x1 = Math.min(r.right, window.innerWidth), y1 = Math.min(r.bottom, window.innerHeight);
    // Cut only by the boxes that hold it in layout: one positioned fixed (or absolute) is not cut by what lies between
    // it and its containing block.
    let escape = escapeOf(own);
    for (let a = holder(el), from: Element = el;a && a !== document.documentElement;from = a, a = holder(a)) {
        if (a instanceof HTMLElement && a.hidden) return null;
        // A child of a folded details keeps its box in Chrome, so its being folded is asked of the details itself.
        if (a instanceof HTMLDetailsElement && !a.open && !inSummary(a, from)) return null;
        if (!(a instanceof HTMLElement)) continue;
        const cs = getComputedStyle(a);
        if (cs.display === 'none' || cs.opacity === '0') return null;
        const holds = escape === 'none' || (escape === 'absolute' && cs.position !== 'static') || containsFixed(cs);
        if (!holds) continue;
        escape = escapeOf(cs);
        if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
        const b = a.getBoundingClientRect(), left = b.left + a.clientLeft, top = b.top + a.clientTop;
        if (cs.overflowX !== 'visible') { x0 = Math.max(x0, left);x1 = Math.min(x1, left + a.clientWidth); }
        if (cs.overflowY !== 'visible') { y0 = Math.max(y0, top);y1 = Math.min(y1, top + a.clientHeight); }
    }
    return uncovered(cut(r, x0, y0, x1, y1), el);
}

/** The presenter's own layers (its notes, its drawings): what it puts over a thing doesn't hide that thing. */
const OWN_LAYERS = '#ai-scratchpad, .ai-drawing';
/**
 * `r` if some of it shows above whatever could be over it: a panel opened on top (focus mode over the Code panel, a
 * dialog) hides what is under it though nothing of that is hidden or scrolled. A few points of it are tried; any one
 * on `owner` (or on what holds it, where `owner` takes no pointer) is enough.
 */
function uncovered(r: DOMRect | null, owner: Element): DOMRect | null {
    if (!r || typeof document.elementsFromPoint !== 'function') return r;
    const xs = [.5, .2, .8], ys = [.5, .2, .8];
    for (const fx of xs) for (const fy of ys) {
        const x = r.left + r.width * fx, y = r.top + r.height * fy;
        const top = document.elementsFromPoint(x, y).find(e => !e.closest(OWN_LAYERS));
        if (!top || owner.contains(top) || top.contains(owner)) return r;
    }
    return null;
}

/** How an element sits in layout: in flow (cut by every clipping box round it), or out of it to a containing block. */
function escapeOf(cs: CSSStyleDeclaration): 'none' | 'absolute' | 'fixed' {
    return cs.position === 'fixed' ? 'fixed' : cs.position === 'absolute' ? 'absolute' : 'none';
}
/** Whether a box is the containing block of a fixed (and an absolute) one inside it: transformed, filtered, contained. */
function containsFixed(cs: CSSStyleDeclaration): boolean {
    return cs.transform !== 'none' || cs.filter !== 'none' || cs.perspective !== 'none' || /paint|layout|strict|content/.test(cs.contain)
        || /transform|filter|perspective/.test(cs.willChange);
}

/** What is left of `r` cut to x0..x1, y0..y1: none if nothing is, but a flat line (no width, or no height) keeps none of
 *  that size and still counts while it is inside. */
function cut(r: DOMRect, x0: number, y0: number, x1: number, y1: number): DOMRect | null {
    const across = r.width ? x1 > x0 : x1 >= x0, down = r.height ? y1 > y0 : y1 >= y0;
    return across && down ? new DOMRect(x0, y0, x1 - x0, y1 - y0) : null;
}

/** Whether any of `el` is seen now (see visibleRect). */
export const onScreen = (el: Element | null | undefined): el is Element => !!visibleRect(el);

/** The part of `rect` (something drawn in `container`) the user can see: none while the container isn't seen. */
export function seenWithin(rect: DOMRect | null | undefined, container: Element | null | undefined): DOMRect | null {
    if (!rect) return null;
    const box = visibleRect(container);
    if (!box) return null;
    return uncovered(cut(rect, Math.max(rect.left, box.left), Math.max(rect.top, box.top), Math.min(rect.right, box.right), Math.min(rect.bottom, box.bottom)), container!);
}

/**
 * Scrolls the boxes round `from` (innermost first) so `rect` shows whole, with a margin, or as much of it as fits,
 * its top-left first. Only boxes that scroll are moved; each one's change carries to the boxes outside it. Resolves
 * true once a scroll has settled, false when nothing had to move. Smooth unless the user asks for reduced motion.
 */
export async function scrollRectIntoView(rect: DOMRect | null | undefined, from: Element | null | undefined, margin = 12): Promise<boolean> {
    if (!rect || !from?.isConnected) return false;
    let top = rect.top, bottom = rect.bottom, left = rect.left, right = rect.right, moved = false;
    const smooth = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    // How far to move so [lo, hi] fits within [a, b]: none when inside; else align its start (or its end when it fits).
    const shift = (lo: number, hi: number, a: number, b: number) => {
        if (lo >= a + margin && hi <= b - margin) return 0;
        if (hi - lo > b - a - 2 * margin || lo < a + margin) return lo - a - margin;
        return hi - b + margin;
    };
    for (let a: Element | null = from;a && a !== document.documentElement;a = a.parentElement) {
        if (!(a instanceof HTMLElement)) continue;
        const cs = getComputedStyle(a);
        const scrollsY = /(auto|scroll)/.test(cs.overflowY) && a.scrollHeight > a.clientHeight;
        const scrollsX = /(auto|scroll)/.test(cs.overflowX) && a.scrollWidth > a.clientWidth;
        if (!scrollsX && !scrollsY) continue;
        const b = a.getBoundingClientRect(), y0 = b.top + a.clientTop, x0 = b.left + a.clientLeft;
        const dy = scrollsY ? Math.max(-a.scrollTop, Math.min(shift(top, bottom, y0, y0 + a.clientHeight), a.scrollHeight - a.clientHeight - a.scrollTop)) : 0;
        const dx = scrollsX ? Math.max(-a.scrollLeft, Math.min(shift(left, right, x0, x0 + a.clientWidth), a.scrollWidth - a.clientWidth - a.scrollLeft)) : 0;
        if (Math.abs(dy) < 1 && Math.abs(dx) < 1) continue;
        a.scrollBy({top: dy, left: dx, behavior: smooth ? 'smooth' : 'auto'});
        top -= dy;bottom -= dy;left -= dx;right -= dx;moved = true;
    }
    // A smooth scroll takes a few hundred ms; the caller measures afterwards.
    if (moved && smooth) await new Promise(resolve => setTimeout(resolve, 420));
    return moved;
}
