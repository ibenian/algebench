/**
 * A link drawn for a moment from where the reader asked for a code line (a variable's </> button, a caption's code
 * link) to that line in the Code panel, so the eye is led to it: the path draws itself from the click to the line,
 * the line glows, and both fade. Like the arrow a run draws between lines as it moves, but across the page.
 */
const SVG = 'http://www.w3.org/2000/svg';
/** How long the link stays before it fades. */
export const LOCATE_HOLD_MS = 1400;

export interface Point { x: number; y: number }

/** The middle of an element on screen: where a link from it starts. */
export const pointOf = (el: Element): Point => { const r = el.getBoundingClientRect(); return {x: r.left + r.width / 2, y: r.top + r.height / 2}; };

/** The link's path: it leaves `from` level, towards the side `to` is on, and arrives at `to` level. */
export function locatePath(from: Point, to: Point): string {
    const dx = to.x - from.x, reach = Math.max(40, Math.abs(dx) * .45) * (dx < 0 ? -1 : 1);
    return `M ${from.x} ${from.y} C ${from.x + reach} ${from.y}, ${to.x - reach} ${to.y}, ${to.x} ${to.y}`;
}

/**
 * Where a link from `from` meets a code line: level with the line, at the end of its text on the side the link
 * comes from, kept inside the visible panel (`box`) when the line runs past it.
 */
export function locateTarget(from: Point, text: {left: number; right: number; top: number; bottom: number}, box: {left: number; right: number}): Point {
    const y = (text.top + text.bottom) / 2;
    const left = Math.max(text.left, box.left) - 6, right = Math.min(text.right, box.right - 4) + 6;
    return {x: from.x < (left + right) / 2 ? left : right, y};
}

let layer: SVGSVGElement | null = null, timer = 0, lit: HTMLElement | null = null;

/** Draw the link from `from` to the code line `row` (shown inside `panel`), replacing one still showing. */
export function showLocateLink(from: Point, row: HTMLElement, panel: HTMLElement): void {
    const box = panel.getBoundingClientRect(), line = row.getBoundingClientRect();
    if (!line.height || line.bottom < box.top || line.top > box.bottom) return;   // the line is not on screen
    // The line's own text (its code, without the line number, the row's buttons and the values written after it).
    const code = row.querySelector('code'), text = (code?.firstElementChild ?? code)?.getBoundingClientRect();
    const to = locateTarget(from, text?.width ? text : line, box);
    if (Math.hypot(to.x - from.x, to.y - from.y) < 24) return;   // already there
    clearTimeout(timer); layer?.remove(); lit?.classList.remove('code-line-located');
    const svg = document.createElementNS(SVG, 'svg'); svg.classList.add('code-locate-link'); svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = '<defs><marker id="code-locate-head" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto"><path d="M0,0 L8,4 L0,8 z"/></marker></defs>';
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', locatePath(from, to)); path.setAttribute('pathLength', '1'); path.setAttribute('marker-end', 'url(#code-locate-head)');
    svg.append(path); document.body.append(svg);
    row.classList.add('code-line-located');
    layer = svg; lit = row;
    timer = window.setTimeout(() => {
        svg.classList.add('fading'); row.classList.remove('code-line-located');
        window.setTimeout(() => { svg.remove(); if (layer === svg) { layer = null; lit = null; } }, 400);
    }, LOCATE_HOLD_MS);
}
