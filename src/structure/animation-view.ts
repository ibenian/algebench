/**
 * Structural diagrams, animated on screen: a planned animation (animation.ts) drawn with the same renderer as every
 * diagram (layout.ts, view.ts `draw`), each frame laid out in full, and the change from one frame to the next shown
 * by identity: an element in both moves from where it was to where it is (and changes colour), one that appears
 * fades in, one that goes fades out. The browser interpolates (Web Animations API); nothing is computed per frame.
 *
 * Every frame of the animation is laid out up front, so the drawing keeps one scale throughout (the union of all
 * frames) and one place: a frame whose layout moved as a whole (a pointer added above it, a wider label) is shifted
 * back so what stays, stays.
 */
import {normalizeDiagram} from './model.js';
import {type Layout, type Prim, layoutDiagram, ownerOf, type Measure} from './layout.js';
import {draw, pageMeasure} from './view.js';
import {elementOf} from './ask-message.js';
import {type Plan, isGap, isPadding} from './animation.js';

const NS = 'http://www.w3.org/2000/svg';

interface Laid { layout: Layout; keys: string[]; pos: {x: number; y: number}[]; shape: string[]; off: {x: number; y: number} }

/** What makes two drawn parts "the same thing" across frames: whose, what, and which of its kind. */
function keysOf(prims: Prim[]): string[] {
    const seen = new Map<string, number>();
    return prims.map(p => {
        const own = ownerOf(p);
        // A gap is a place, not a thing: never followed from frame to frame.
        if (isGap(own)) return '';
        const cls = p.cls.split(/\s+/).filter(c => c && !/^(tone-|hl)/.test(c)).join('.');
        const base = `${own}|${p.t}|${cls}`;
        const n = seen.get(base) ?? 0;seen.set(base, n + 1);
        return `${base}|${n}`;
    });
}
/** Where a part is, for the move, and what it is apart from where (its size, its text): moved only when equal. */
function placeOf(p: Prim): {x: number; y: number} {
    switch (p.t) {
        case 'circle': return {x: p.cx, y: p.cy};
        case 'path': return p.pts[0] ?? {x: 0, y: 0};
        default: return {x: p.x, y: p.y};
    }
}
function shapeOf(p: Prim): string {
    switch (p.t) {
        case 'rect': return `r${Math.round(p.w)}x${Math.round(p.h)}`;
        case 'circle': return `c${Math.round(p.r)}`;
        case 'text': return `t${p.text}`;
        case 'math': return `m${p.tex}`;
        case 'path': { const o = p.pts[0]!;return `p${p.kind}:${p.pts.map(q => `${Math.round(q.x - o.x)},${Math.round(q.y - o.y)}`).join(' ')}`; }
    }
}

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b);return s.length ? s[Math.floor(s.length / 2)]! : 0; };

export interface AnimationStage {
    readonly plan: Plan;
    /** Play step i's frames, in order, each as its plan says; resolves when they are done (or at once, stopped). */
    play(step: number): Promise<void>;
    /** Show where step i ends, at once (going back to a step, a replay's start). -1: the scene as it starts. */
    show(step: number): void;
    /** End any animation under way. */
    stop(): void;
}

/** Draw `plan` into `host`, at its first frame. */
export function createAnimationStage(host: HTMLElement, plan: Plan, measure: Measure = pageMeasure(host)): AnimationStage {
    host.classList.add('sv-host', 'sv-anim-host');
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    // Every frame laid out first: one scale for all, and each shifted so what persists stays put.
    const laid: Laid[] = [];
    for (const f of plan.frames) {
        const n = normalizeDiagram(f.diagram);
        const layout = n.diagram ? layoutDiagram(n.diagram, measure) : {w: 0, h: 0, prims: [], anchors: new Map(), joins: new Map()};
        const keys = keysOf(layout.prims), pos = layout.prims.map(placeOf), shape = layout.prims.map(shapeOf);
        const prev = laid[laid.length - 1];
        let off = {x: 0, y: 0};
        if (prev) {
            const at = new Map(prev.keys.map((k, i) => [k, i] as const));
            const dx: number[] = [], dy: number[] = [];
            keys.forEach((k, i) => { const j = k ? at.get(k) : undefined; if (j !== undefined && prev.shape[j] === shape[i]) { dx.push(prev.pos[j]!.x + prev.off.x - pos[i]!.x);dy.push(prev.pos[j]!.y + prev.off.y - pos[i]!.y); } });
            off = dx.length ? {x: median(dx), y: median(dy)} : prev.off;
        }
        laid.push({layout, keys, pos, shape, off});
    }
    const x0 = Math.min(0, ...laid.map(l => l.off.x)), y0 = Math.min(0, ...laid.map(l => l.off.y));
    const x1 = Math.max(1, ...laid.map(l => l.off.x + l.layout.w)), y1 = Math.max(1, ...laid.map(l => l.off.y + l.layout.h));
    const box = `${x0} ${y0} ${x1 - x0} ${y1 - y0}`;

    const figure = document.createElement('figure');figure.className = 'sv-figure sv-anim';
    if (plan.title) { const t = document.createElement('figcaption');t.className = 'sv-title';t.textContent = plan.title;figure.append(t); }
    const frameBox = document.createElement('div');frameBox.className = 'sv-anim-frame';
    figure.append(frameBox);
    host.replaceChildren(figure);

    let shown = -1, svg: SVGSVGElement | null = null, els: SVGElement[] = [], run = 0;
    const live: Animation[] = [];

    /** Frame k as an SVG: its parts, each classed for what it is (a gap, reserved room, hidden). */
    function render(k: number): {svg: SVGSVGElement; els: SVGElement[]} {
        const l = laid[k]!, hidden = plan.frames[k]!.hidden;
        const s = document.createElementNS(NS, 'svg');
        s.setAttribute('viewBox', box);s.setAttribute('class', 'sv-svg');s.setAttribute('role', 'img');
        s.setAttribute('aria-label', plan.title ?? 'Animated structure diagram');
        // A little larger than a diagram in a panel (it is the presentation's subject); shrinks to the room it is given.
        s.style.width = `${Math.round((x1 - x0) * 1.35)}px`;
        const g = document.createElementNS(NS, 'g');g.setAttribute('transform', `translate(${l.off.x},${l.off.y})`);
        const drawn = l.layout.prims.map(p => {
            const e = draw(p), own = ownerOf(p), el = elementOf(own);
            if (isPadding(own)) e.classList.add('sv-anim-pad');
            if (isGap(own)) e.classList.add('sv-anim-gap');
            if (hidden.some(h => el === h || el.startsWith(`${h}.`))) e.classList.add('sv-concealed');
            return e;
        });
        g.append(...drawn);s.append(g);
        return {svg: s, els: drawn};
    }
    function stopAll() { run++;for (const a of live.splice(0)) a.cancel(); }
    function put(k: number) {
        const r = render(k);
        frameBox.replaceChildren(r.svg);svg = r.svg;els = r.els;shown = k;
    }
    const anim = (e: Element, kf: Keyframe[], ms: number, delay = 0) => {
        const a = e.animate(kf, {duration: reduced ? 0 : ms, delay: reduced ? 0 : delay, easing: 'ease-in-out', fill: 'backwards'});
        live.push(a);
        return a.finished.catch(() => undefined);
    };

    /** From the frame shown to frame k, as its plan says (moved, faded, or set at once). */
    async function to(k: number, mine: number): Promise<void> {
        const from = shown, f = plan.frames[k]!, a = laid[from], b = laid[k]!;
        const old = {svg, els};
        const next = render(k);
        if (!a || !old.svg || f.via === 'jump') {
            // Set directly: the new state fades over the old, nothing in it moved there.
            next.svg.classList.add('sv-anim-over');
            frameBox.append(next.svg);
            await Promise.all([anim(next.svg, [{opacity: 0}, {opacity: 1}], f.ms), old.svg ? anim(old.svg, [{opacity: 1}, {opacity: 0}], f.ms) : null]);
            if (mine !== run) return;
            next.svg.classList.remove('sv-anim-over');frameBox.replaceChildren(next.svg);svg = next.svg;els = next.els;shown = k;
            return;
        }
        // Colours before the old drawing goes: what a moved part looked like, to change from.
        const before = old.els.map(e => { const cs = getComputedStyle(e);return {fill: cs.fill, stroke: cs.stroke, opacity: cs.opacity}; });
        const at = new Map(a.keys.map((key, i) => [key, i] as const));
        const kept = new Set<number>();
        frameBox.replaceChildren(next.svg);svg = next.svg;els = next.els;shown = k;
        const moves: Promise<unknown>[] = [];
        b.keys.forEach((key, i) => {
            const j = key ? at.get(key) : undefined, e = next.els[i]!;
            if (j === undefined || a.shape[j] !== b.shape[i]) { moves.push(anim(e, [{opacity: 0}, {opacity: 1}], f.ms));return; }
            kept.add(j);
            const dx = a.pos[j]!.x + a.off.x - b.pos[i]!.x - b.off.x, dy = a.pos[j]!.y + a.off.y - b.pos[i]!.y - b.off.y;
            const now = getComputedStyle(e), was = before[j]!;
            const kf0: Keyframe = {}, kf1: Keyframe = {};
            if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) { kf0.transform = `translate(${dx}px, ${dy}px)`;kf1.transform = 'translate(0px, 0px)'; }
            if (was.fill !== now.fill) { kf0.fill = was.fill;kf1.fill = now.fill; }
            if (was.stroke !== now.stroke) { kf0.stroke = was.stroke;kf1.stroke = now.stroke; }
            if (Object.keys(kf0).length) moves.push(anim(e, [kf0, kf1], f.ms));
        });
        // What is gone fades where it was (copies, in the old frame's place).
        const ghosts = document.createElementNS(NS, 'g');ghosts.setAttribute('transform', `translate(${a.off.x},${a.off.y})`);
        old.els.forEach((e, j) => { if (!kept.has(j) && !e.classList.contains('sv-anim-pad') && !e.classList.contains('sv-concealed')) ghosts.append(e.cloneNode(true)); });
        if (ghosts.childElementCount) {
            next.svg.prepend(ghosts);
            moves.push(anim(ghosts, [{opacity: 1}, {opacity: 0}], f.ms * 0.8).then(() => ghosts.remove()));
        }
        await Promise.all(moves);
    }

    put(0);
    return {
        plan,
        async play(step) {
            const s = plan.steps[step];
            if (!s) return;
            stopAll();
            const mine = run;
            if (shown !== s.from) put(s.from);
            for (let k = s.from + 1; k <= s.to; k++) {
                if (mine !== run) return;
                await to(k, mine);
            }
        },
        show(step) { stopAll();put(step < 0 ? 0 : plan.steps[step]?.to ?? 0); },
        stop() { stopAll(); },
    };
}
