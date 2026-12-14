/**
 * Structural diagrams, the view: a laid-out diagram drawn as SVG by this code alone. Authored text only ever
 * becomes text nodes (TeX goes through KaTeX, which builds its own markup), and every class comes from the
 * engine's fixed set, so a diagram can't bring script, markup or styles of its own. Colors are the theme's
 * variables (style.css `.sv-*`), so switching theme or palette restyles a drawn diagram without redrawing it.
 *
 * Usable anywhere: `renderStructure(host, json)` fills `host` and returns what it drew. With `reveal`, only the
 * elements revealed so far show (disclosure.ts); `discloseStructure` shows more, or all, over the same drawing.
 */
import {type Diagram, type Normalized, normalizeDiagram} from './model.js';
import {type Layout, type Measure, type Prim, layoutDiagram, ownerOf} from './layout.js';
import {type Reveal, looks} from './disclosure.js';
import {roundedPath} from './geometry.js';

const NS = 'http://www.w3.org/2000/svg';
/** The smallest a diagram is scaled to fit its host. */
export const MIN_SCALE = 0.8;
const f = (n: number) => String(Math.round(n * 10) / 10);

/** Text measured in the font the diagram is drawn in (read off the page), TeX by typesetting it off screen. */
export function pageMeasure(host: Element): Measure {
    const ctx = document.createElement('canvas').getContext('2d');
    const family = getComputedStyle(host).fontFamily || 'system-ui, sans-serif';
    const cache = new Map<string, number>();
    let probe: HTMLElement | null = null;
    const katex = (window as unknown as {katex?: {render(t: string, e: HTMLElement, o: object): void}}).katex;
    return {
        text(s, size) {
            const k = `${size}|${s}`;
            let w = cache.get(k);
            if (w === undefined) {
                if (ctx) {ctx.font = `${size}px ${family}`;w = ctx.measureText(s).width;}
                else w = [...s].length * size * 0.56;
                cache.set(k, w);
            }
            return w;
        },
        ...(katex ? {tex(tex: string, size: number) {
            probe ??= Object.assign(document.createElement('div'), {className: 'sv-math-probe'});
            if (!probe.isConnected) document.body.append(probe);
            probe.style.fontSize = `${size}px`;
            try {katex.render(tex, probe, {throwOnError: false, displayMode: false});}
            catch {probe.textContent = tex;}
            // The typeset box, glyphs and all (KaTeX draws past its line box): measured off its parts, with room.
            let r = probe.getBoundingClientRect();
            for (const part of probe.querySelectorAll('.katex-html, .base')) {
                const b = part.getBoundingClientRect();
                r = new DOMRect(Math.min(r.x, b.x), Math.min(r.y, b.y), Math.max(r.right, b.right) - Math.min(r.x, b.x), Math.max(r.bottom, b.bottom) - Math.min(r.y, b.y));
            }
            return {w: Math.ceil(r.width) + 6, h: Math.ceil(r.height) + 6};
        }} : {}),
    };
}

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string>): SVGElementTagNameMap[K] {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    return e;
}

function pathData(p: Prim & {t: 'path'}): string {
    const q = p.pts;
    switch (p.kind) {
        case 'round': return roundedPath(q, 8);
        case 'cubic': return `M${f(q[0]!.x)},${f(q[0]!.y)} C${q.slice(1).map(r => `${f(r.x)},${f(r.y)}`).join(' ')}`;
        case 'quad': return `M${f(q[0]!.x)},${f(q[0]!.y)} Q${q.slice(1).map(r => `${f(r.x)},${f(r.y)}`).join(' ')}`;
        case 'closed': return `M${q.map(r => `${f(r.x)},${f(r.y)}`).join(' L')} Z`;
        default: return `M${q.map(r => `${f(r.x)},${f(r.y)}`).join(' L')}`;
    }
}

/** One primitive as an SVG element; elements carry their address as `data-id` (for hover now, transitions later). */
export function draw(p: Prim): SVGElement {
    let e: SVGElement;
    switch (p.t) {
        case 'rect': e = el('rect', {x: f(p.x), y: f(p.y), width: f(p.w), height: f(p.h), rx: f(p.r)}); break;
        case 'circle': e = el('circle', {cx: f(p.cx), cy: f(p.cy), r: f(p.r)}); break;
        case 'path': e = el('path', {d: pathData(p)}); break;
        case 'text': {
            e = el('text', {x: f(p.x), y: f(p.y), 'text-anchor': p.anchor, 'dominant-baseline': 'central', 'font-size': f(p.size)});
            e.textContent = p.text;
            break;
        }
        case 'math': {
            e = el('foreignObject', {x: f(p.x), y: f(p.y), width: f(p.w), height: f(p.h)});
            const div = document.createElement('div');
            div.className = 'sv-math';div.style.fontSize = `${p.size}px`;
            const katex = (window as unknown as {katex?: {render(t: string, e: HTMLElement, o: object): void}}).katex;
            try {if (katex) katex.render(p.tex, div, {throwOnError: false, displayMode: false}); else div.textContent = p.tex;}
            catch {div.textContent = p.tex;}
            e.append(div);
            break;
        }
    }
    e.setAttribute('class', p.cls);
    if (p.id) e.dataset.id = p.id;
    return e;
}

export interface Rendered {
    layout: Layout | null; diagram: Diagram | null; problems: string[]; svg: SVGSVGElement | null;
    normalized: Normalized;
    /** The drawn element of each primitive, in the layout's order (for disclosure). */
    drawn: SVGElement[];
}

/**
 * Draw `json` (a structure, as authored) into `host`, replacing what was there. Problems found in it are listed
 * under the diagram, which still draws whatever was sound.
 */
export function renderStructure(host: HTMLElement, json: unknown, opts: {measure?: Measure; showProblems?: boolean; reveal?: Reveal; silhouettes?: boolean; animate?: boolean} = {}): Rendered {
    const normalized = normalizeDiagram(json);
    const {diagram, problems} = normalized;
    host.replaceChildren();
    host.classList.add('sv-host');
    if (!diagram) {
        const p = document.createElement('div');p.className = 'sv-problems';p.textContent = problems.join('\n');
        host.append(p);
        return {layout: null, diagram, problems, svg: null, normalized, drawn: []};
    }
    const figure = document.createElement('figure');figure.className = 'sv-figure';
    if (diagram.title) {const t = document.createElement('figcaption');t.className = 'sv-title';t.textContent = diagram.title;figure.append(t);}
    host.append(figure);
    const layout = layoutDiagram(diagram, opts.measure ?? pageMeasure(host));
    const svg = el('svg', {viewBox: `0 0 ${layout.w} ${layout.h}`, width: String(layout.w), height: String(layout.h), role: 'img', class: 'sv-svg'});
    svg.setAttribute('aria-label', diagram.title ?? 'Structure diagram');
    // Fits the width it's given, but never shrinks text past readable: below that the host scrolls instead.
    svg.style.minWidth = `${Math.round(Math.min(layout.w, Math.max(240, layout.w * MIN_SCALE)))}px`;
    const drawn = layout.prims.map(draw);
    svg.append(...drawn);
    figure.append(svg);
    if (diagram.caption) {const c = document.createElement('figcaption');c.className = 'sv-caption';c.textContent = diagram.caption;figure.append(c);}
    // The legend names the symbols (it gives nothing away, so it shows in every mode).
    if (diagram.legend?.length) figure.append(legendElement(diagram.legend));
    if (problems.length && opts.showProblems !== false) {
        const d = document.createElement('details');d.className = 'sv-problems';
        const s = document.createElement('summary');s.textContent = `${problems.length} problem${problems.length > 1 ? 's' : ''} in this diagram`;
        const pre = document.createElement('pre');pre.textContent = problems.join('\n');
        d.append(s, pre);host.append(d);
    }
    const out: Rendered = {layout, diagram, problems, svg, normalized, drawn};
    if (opts.reveal !== undefined) discloseStructure(out, opts.reveal, opts.silhouettes, {animate: opts.animate});
    return out;
}

/** How long a newly revealed part's arrival plays (style.css `.sv-arriving`). */
const ARRIVE_MS = 1600;
/**
 * Show what `reveal` reveals of a drawn diagram, and hide the rest, or (`silhouettes`) draw the rest as faint wordless
 * outlines (`'all'` shows everything). Nothing is laid out
 * again: a part appears where it always was, fading in (style.css `.sv-concealed`). A hidden part is invisible to
 * the eye, to find-in-page and to assistive technology, so it gives nothing away before it is revealed. With
 * `animate`, what is newly shown arrives with a short pop and glow, so the eye finds what changed.
 */
export function discloseStructure(r: Rendered, reveal: Reveal, silhouettes = false, opts: {animate?: boolean} = {}): void {
    if (!r.layout || !r.svg) return;
    // With silhouettes, what isn't revealed keeps its outline, faint and wordless (disclosure.ts `looks`).
    const arriving: SVGElement[] = [];
    looks(r.normalized, r.layout, reveal, silhouettes).forEach((look, i) => {
        const e = r.drawn[i]!, hide = look === 'hidden', ghost = look === 'silhouette';
        // Newly shown (it was hidden or a silhouette): with `animate`, it arrives with a pop and a glow.
        if (opts.animate && look === 'shown' && (e.classList.contains('sv-concealed') || e.classList.contains('sv-silhouette'))) arriving.push(e);
        if (e.classList.contains('sv-concealed') !== hide) e.classList.toggle('sv-concealed', hide);
        if (e.classList.contains('sv-silhouette') !== ghost) e.classList.toggle('sv-silhouette', ghost);
        if (look !== 'shown') e.setAttribute('aria-hidden', 'true');else e.removeAttribute('aria-hidden');
    });
    for (const e of arriving) {
        // Restarted when it comes again (a hint, then the reveal itself), and gone once played.
        e.classList.remove('sv-arriving');void e.getBoundingClientRect();e.classList.add('sv-arriving');
        const done = () => e.classList.remove('sv-arriving');
        e.addEventListener('animationend', done, {once: true});window.setTimeout(done, ARRIVE_MS + 200);
    }
    r.svg.classList.toggle('sv-disclosing', reveal !== 'all');
    // The caption tells the story of the whole: it waits for the full view, as highlights do (style.css).
    const caption = r.svg.parentElement?.querySelector<HTMLElement>('.sv-caption');
    if (caption) caption.hidden = reveal !== 'all';
}

/** Whose each drawn part is (`Prim.own`), as disclosure reads it: for tests and debugging. */
export const ownersOf = (r: Rendered): string[] => r.layout?.prims.map(ownerOf) ?? [];

/** A figure's legend: each "symbol: meaning" line, the symbol in bold (structure diagrams and animations alike). */
export function legendElement(lines: readonly string[]): HTMLElement {
    const l = document.createElement('figcaption');l.className = 'sv-legend';
    for (const line of lines) {
        const k = line.indexOf(':'), item = document.createElement('span');item.className = 'sv-legend-item';
        if (k > 0) {const sym = document.createElement('b');sym.textContent = line.slice(0, k).trim();item.append(sym, ` ${line.slice(k + 1).trim()}`);}
        else item.textContent = line;
        l.append(item);
    }
    return l;
}
