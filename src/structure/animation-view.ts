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
import {type Normalized, normalizeDiagram} from './model.js';
import {type Layout, type Prim, layoutDiagram, ownerOf, type Measure} from './layout.js';
import {draw, legendElement, pageMeasure} from './view.js';
import {elementOf} from './ask-message.js';
import {releaseLaser, takeLaser} from '../laser.js';
import {type Fx, type Plan, type Work, isGap, isPadding} from './animation.js';

const NS = 'http://www.w3.org/2000/svg';

interface Laid { normalized: Normalized; layout: Layout; keys: string[]; pos: {x: number; y: number}[]; shape: string[]; off: {x: number; y: number} }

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

/** The parts an effect acts on: an element's own drawing (its box, its value), not its index label or a join. */
const bodyOf = (own: string): string => own.includes('#') ? '' : elementOf(own);
/** A box or a node: what a ring or a glow follows. */
const OUTLINE = /\bsv-(cell|box|node|node-box|field|set|entry|key|value|trow)\b/;

/** A short travel towards `dir`: where a leaving element goes, and where a landing one comes from (from above, it
 *  falls into place). Never across the scene. */
const AWAY: Record<NonNullable<Fx['dir']>, string> = {up: 'translate(0px, -26px)', down: 'translate(0px, 22px)', left: 'translate(-30px, 0px)', right: 'translate(30px, 0px)'};

/** The work counter's words: "insert · 3 shifts · O(n)". */
function workText(w: Work): {op: string; count: string; cost: string} {
    return {op: w.op.replace(/_/g, ' '), count: `${w.count} ${w.unit}${w.count === 1 ? '' : 's'}`, cost: w.cost};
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
    /** What is drawn now, as a static diagram's view gives it (structure/ask.ts): its diagram, layout and parts. */
    rendered(): {normalized: Normalized; layout: Layout; drawn: SVGElement[]} | null;
    /** The frame drawn now (the one a change under way is going to). */
    frame(): number;
}

/** Draw `plan` into `host`, at its first frame. */
export function createAnimationStage(host: HTMLElement, plan: Plan, measure: Measure = pageMeasure(host)): AnimationStage {
    host.classList.add('sv-host', 'sv-anim-host');
    // Motion is what this shows (an operation's work, seen), played because the learner or their presenter asked for
    // it: a system's reduced-motion setting does not turn it into jump cuts.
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
        laid.push({normalized: n, layout, keys, pos, shape, off});
    }
    const x0 = Math.min(0, ...laid.map(l => l.off.x)), y0 = Math.min(0, ...laid.map(l => l.off.y));
    const x1 = Math.max(1, ...laid.map(l => l.off.x + l.layout.w)), y1 = Math.max(1, ...laid.map(l => l.off.y + l.layout.h));
    const box = `${x0} ${y0} ${x1 - x0} ${y1 - y0}`;

    const figure = document.createElement('figure');figure.className = 'sv-figure sv-anim';
    if (plan.title) { const t = document.createElement('figcaption');t.className = 'sv-title';t.textContent = plan.title;figure.append(t); }
    const frameBox = document.createElement('div');frameBox.className = 'sv-anim-frame';
    // The work the operation under way has done, counted as it is done, and what that costs: the complexity seen.
    const meter = document.createElement('div');meter.className = 'sv-anim-work';meter.hidden = true;meter.setAttribute('aria-live', 'polite');
    const mOp = document.createElement('span');mOp.className = 'sv-anim-work-op';
    const mCount = document.createElement('span');mCount.className = 'sv-anim-work-count';
    const mCost = document.createElement('span');mCost.className = 'sv-anim-work-cost';
    meter.append(mOp, mCount, mCost);
    // The presenter's laser (its dot, as presenter.ts draws it): on each change it shows where it last pointed, goes to
    // what changed, rests there a moment and fades, as a speaker's pointer draws the eye to it.
    const laser = document.createElement('span');laser.className = 'sv-anim-laser';laser.setAttribute('aria-hidden', 'true');
    const laserDot = document.createElement('span');laserDot.className = 'ai-pointer-dot';laser.append(laserDot);
    figure.append(frameBox, meter, laser);
    if (plan.legend?.length) figure.append(legendElement(plan.legend));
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
        // Its shape, for a host that fits it to the room (the Animation tab): the box is the drawing's, never wider.
        s.style.setProperty('--ar', String((x1 - x0) / (y1 - y0)));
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
    function stopAll() { run++;for (const a of live.splice(0)) a.cancel();frameBox.querySelectorAll('.sv-fx-ring').forEach(r => r.remove()); }
    let lastWork: Work | null = null;
    /** The meter as frame k has it: ticking up (a little bump) as each unit of work is done. */
    function paintWork(k: number, animate: boolean) {
        const w = plan.frames[k]?.work ?? null;
        meter.hidden = !w;
        if (!w) { lastWork = null;return; }
        const t = workText(w);
        mOp.textContent = t.op;mCount.textContent = t.count;mCost.textContent = t.cost;
        meter.classList.toggle('sv-anim-work-o1', /^O\(1\)|amortized O\(1\)/.test(w.cost) && w.count <= 1);
        if (animate && lastWork && lastWork.op === w.op && w.count > lastWork.count)
            mCount.animate([{transform: 'scale(1)'}, {transform: 'scale(1.35)', offset: .3}, {transform: 'scale(1)'}], {duration: 320, easing: 'ease-out'});
        lastWork = w;
    }
    // Whether what is drawn is one frame, whole (no change under way, or one cut off part way).
    let settled = true;
    function put(k: number) {
        settled = true;
        const r = render(k);
        frameBox.replaceChildren(r.svg);svg = r.svg;els = r.els;shown = k;paintWork(k, false);
    }
    const anim = (e: Element, kf: Keyframe[], ms: number, delay = 0) => {
        const a = e.animate(kf, {duration: ms, delay, easing: 'ease-in-out', fill: 'backwards'});
        live.push(a);
        return a.finished.catch(() => undefined);
    };
    /** A ring drawn over an outline (a box, a node) that grows out of it (a ripple) or closes in on it (a probe). */
    const ring = (host: SVGSVGElement, e: SVGElement, kind: 'out' | 'in', ms: number): Promise<unknown> => {
        const r = e.cloneNode(false) as SVGElement;
        r.removeAttribute('id');r.setAttribute('class', `sv-fx-ring ${kind === 'in' ? 'sv-fx-probe' : ''}`);
        const color = getComputedStyle(e).stroke;
        if (color && color !== 'none') r.style.stroke = color;
        (e.parentNode ?? host).append(r);
        const kf = kind === 'out'
            ? [{transform: 'scale(1)', opacity: .9}, {transform: 'scale(1.5)', opacity: 0}]
            : [{transform: 'scale(2.1)', opacity: 0}, {transform: 'scale(1)', opacity: 1, offset: .65}, {transform: 'scale(1)', opacity: 0}];
        return anim(r, kf, ms).then(() => r.remove());
    };
    /** A glow that rises and falls on an outline, in its own colour. */
    const glow = (e: SVGElement, ms: number) => {
        const c = getComputedStyle(e).stroke;
        if (!c || c === 'none') return null;
        return anim(e, [{filter: `drop-shadow(0 0 0px ${c})`}, {filter: `drop-shadow(0 0 7px ${c})`, offset: .35}, {filter: `drop-shadow(0 0 0px ${c})`}], ms);
    };

    let laserAt: {x: number; y: number} | null = null, laserAnim: Animation | null = null;
    /** Off at once: stopped, or another laser is shown (the presenter's, another card's). */
    const dropLaser = () => { laserAnim?.cancel();laserAnim = null; };
    /** The laser to the middle of `els` (where they end up, not where a move starts them), then gone. */
    const point = (targets: Element[], ms: number) => {
        if (!targets.length) return;
        const fig = figure.getBoundingClientRect();
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const e of targets) {
            const g = e as SVGGraphicsElement, m = (g.parentNode as SVGGraphicsElement | null)?.getScreenCTM?.();
            if (!m || !g.getBBox) continue;
            const b = g.getBBox();
            for (const [px, py] of [[b.x, b.y], [b.x + b.width, b.y + b.height]] as const) {
                const sx = m.a * px + m.c * py + m.e - fig.left, sy = m.b * px + m.d * py + m.f - fig.top;
                x0 = Math.min(x0, sx);y0 = Math.min(y0, sy);x1 = Math.max(x1, sx);y1 = Math.max(y1, sy);
            }
        }
        if (!Number.isFinite(x0)) return;
        // At the bottom right of what changed, as a hand holds a pointer: the change itself stays in view.
        const to = {x: (x0 + x1) / 2 + Math.min(10, (x1 - x0) / 4), y: (y0 + y1) / 2 + Math.min(10, (y1 - y0) / 4)};
        const from = laserAt ?? {x: to.x - 40, y: to.y + 30};
        laserAt = to;
        // Still showing from the change before (the shifts of one insert, one after another): it goes on from there,
        // without fading out and in between.
        const showing = laserAnim?.playState === 'running' ? Number(getComputedStyle(laser).opacity) : 0;
        laserAnim?.cancel();
        takeLaser(dropLaser);
        const at = (p: {x: number; y: number}) => `translate(${p.x}px, ${p.y}px)`;
        laserAnim = laser.animate([
            {transform: at(from), opacity: showing},
            {transform: at(from), opacity: 1, offset: showing > .5 ? .01 : .08, easing: 'cubic-bezier(.3, .7, .3, 1)'},
            {transform: at(to), opacity: 1, offset: .4},
            {transform: at(to), opacity: 1, offset: .75},
            {transform: at(to), opacity: 0},
        ], {duration: Math.max(1100, ms * 1.6), easing: 'ease-in-out'});
        const mine = laserAnim;
        mine.finished.then(() => { if (laserAnim === mine) releaseLaser(dropLaser); }, () => undefined);
    };
    /** A soft glow in the accent colour on what changed: up quickly, held a moment, faded out. */
    const shine = (e: Element, ms: number) => {
        const c = getComputedStyle(host).getPropertyValue('--accent-color').trim() || '#f5b942';
        // As many shadows at rest as lit, so the browser interpolates them (a list of another length jumps).
        const off = `drop-shadow(0 0 0px ${c}) drop-shadow(0 0 0px ${c})`, on = `drop-shadow(0 0 4px ${c}) drop-shadow(0 0 9px ${c})`;
        return anim(e, [{filter: off}, {filter: on, offset: .25}, {filter: on, offset: .55}, {filter: off}], Math.max(600, ms));
    };

    /** From the frame shown to frame k, as its plan says (moved, faded, or set at once). */
    async function to(k: number, mine: number): Promise<void> {
        settled = false;
        const from = shown, f = plan.frames[k]!, a = laid[from], b = laid[k]!;
        const old = {svg, els};
        const next = render(k);
        if (!a || !old.svg || f.via === 'jump') {
            // Set directly: the new state fades over the old, nothing in it moved there.
            next.svg.classList.add('sv-anim-over');
            frameBox.append(next.svg);
            await Promise.all([anim(next.svg, [{opacity: 0}, {opacity: 1}], f.ms), old.svg ? anim(old.svg, [{opacity: 1}, {opacity: 0}], f.ms) : null]);
            if (mine !== run) return;
            next.svg.classList.remove('sv-anim-over');frameBox.replaceChildren(next.svg);svg = next.svg;els = next.els;shown = k;paintWork(k, false);
            settled = true;
            return;
        }
        // Colours before the old drawing goes: what a moved part looked like, to change from.
        const before = old.els.map(e => { const cs = getComputedStyle(e);return {fill: cs.fill, stroke: cs.stroke, opacity: cs.opacity}; });
        const at = new Map(a.keys.map((key, i) => [key, i] as const));
        const kept = new Set<number>();
        frameBox.replaceChildren(next.svg);svg = next.svg;els = next.els;shown = k;
        paintWork(k, true);
        // What this frame's change means (animation.ts `Fx`), by element: how each part of it is drawn changing.
        const fx = new Map<string, Fx>();
        for (const e of f.fx ?? []) for (const t of e.targets) fx.set(t, e);
        // An element's parts may be addressed below it (a map entry's `m.k1.key` cell): the nearest addressed whole.
        const fxOf = (own: string): Fx | undefined => {
            for (let el = bodyOf(own); el.includes('.'); el = el.slice(0, el.lastIndexOf('.'))) { const e = fx.get(el);if (e) return e; }
            return undefined;
        };
        const misses = (f.fx ?? []).filter(e => e.kind === 'miss').flatMap(e => e.targets);
        // What this frame changed (new, a new value, moved, recoloured, acted on): each lit up with a soft glow, so the
        // eye finds the change.
        const changed = new Set<string>();
        for (const e of f.fx ?? []) if (e.kind !== 'pulse' && e.kind !== 'leave' && e.kind !== 'miss') e.targets.forEach(t => changed.add(t));
        const moves: Promise<unknown>[] = [];
        const ringed = new Set<string>();
        b.keys.forEach((key, i) => {
            const j = key ? at.get(key) : undefined, e = next.els[i]!, prim = b.layout.prims[i]!, own = ownerOf(prim), my = fxOf(own);
            const outline = OUTLINE.test(prim.cls) && (prim.t === 'rect' || prim.t === 'circle');
            if (j === undefined || a.shape[j] !== b.shape[i]) {
                if (prim.t !== 'path' && !isGap(own) && !isPadding(own) && bodyOf(own)) changed.add(bodyOf(own));
                // Something new: a gap opens (grows from nothing), a link draws itself, an element lands; else it fades in.
                if (isGap(own)) moves.push(anim(e, [{transform: 'scaleX(0)', opacity: 0}, {transform: 'scaleX(1)', opacity: 1}], f.ms));
                else if (prim.t === 'path' && !e.classList.contains('sv-head') && 'getTotalLength' in e) {
                    const len = Math.max(1, (e as unknown as SVGGeometryElement).getTotalLength());
                    moves.push(anim(e, [{strokeDasharray: `${len}`, strokeDashoffset: `${len}`}, {strokeDasharray: `${len}`, strokeDashoffset: '0'}], f.ms * 1.1));
                } else if (my?.kind === 'land') {
                    moves.push(anim(e, [{transform: `${AWAY[my.dir ?? 'up']} scale(.92)`, opacity: 0}, {transform: 'translate(0px, 2px) scale(1.04)', opacity: 1, offset: .7}, {transform: 'none', opacity: 1}], f.ms * 1.15));
                    if (outline) { moves.push(glow(e, f.ms * 1.6) ?? Promise.resolve());const el = bodyOf(own);if (!ringed.has(el)) { ringed.add(el);void ring(next.svg, e, 'out', f.ms * 1.4); } }
                } else moves.push(anim(e, [{opacity: 0}, {opacity: 1}], f.ms));
                return;
            }
            kept.add(j);
            const dx = a.pos[j]!.x + a.off.x - b.pos[i]!.x - b.off.x, dy = a.pos[j]!.y + a.off.y - b.pos[i]!.y - b.off.y;
            const now = getComputedStyle(e), was = before[j]!;
            const kf0: Keyframe = {}, kf1: Keyframe = {};
            const moved = Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5;
            if (moved) { kf0.transform = `translate(${dx}px, ${dy}px)`;kf1.transform = 'translate(0px, 0px)'; }
            if (was.fill !== now.fill) { kf0.fill = was.fill;kf1.fill = now.fill; }
            if (was.stroke !== now.stroke) { kf0.stroke = was.stroke;kf1.stroke = now.stroke; }
            if ((moved || Object.keys(kf0).length) && prim.t !== 'path' && bodyOf(own) && !isPadding(own)) changed.add(bodyOf(own));
            if (moved && (my?.kind === 'hop' || my?.kind === 'arc')) {
                // Lifted over, not slid: a shift is a piece of work done to one element; a swap's two pass each other.
                const first = my.kind === 'arc' && my.targets[0] === bodyOf(own);
                const lift = my.kind === 'hop' ? -12 : first ? -26 : 26;
                const mid: Keyframe = {transform: `translate(${dx / 2}px, ${dy / 2 + lift}px)`, offset: .5};
                moves.push(anim(e, [kf0, mid, kf1], f.ms * (my.kind === 'arc' ? 1.2 : 1)));
            } else if (Object.keys(kf0).length) moves.push(anim(e, [kf0, kf1], f.ms));
            // A value changed in place, or an element reached directly: a glow, and a ring out of it or onto it.
            if (my && outline && (my.kind === 'flash' || my.kind === 'probe' || my.kind === 'pulse')) {
                const el = bodyOf(own);
                if (!ringed.has(el)) {
                    ringed.add(el);
                    if (my.kind === 'flash') { moves.push(glow(e, f.ms * 1.6) ?? Promise.resolve());void ring(next.svg, e, 'out', f.ms * 1.3); }
                    else if (my.kind === 'probe') { moves.push(ring(next.svg, e, 'in', f.ms * 1.3));moves.push(glow(e, f.ms * 1.6) ?? Promise.resolve()); }
                    else moves.push(anim(e, [{transform: 'scale(1)'}, {transform: 'scale(1.07)', offset: .4}, {transform: 'scale(1)'}], f.ms));
                }
            }
            // What has no outline to ring (a value, a table's cell) bumps instead.
            if (my && !outline && prim.t !== 'path' && (my.kind === 'pulse' || my.kind === 'flash' || my.kind === 'probe')) moves.push(anim(e, [{transform: 'scale(1)'}, {transform: 'scale(1.07)', offset: .4}, {transform: 'scale(1)'}], f.ms));
            // Looked for and not there: the shape shakes its head.
            const shapeId = elementOf(own).split('.')[0]!;
            if (misses.includes(shapeId) || misses.includes(elementOf(own)))
                moves.push(anim(e, [0, -5, 5, -4, 4, -2, 0].map(x => ({transform: `translate(${x}px, 0px)`})), f.ms * 1.1));
        });
        // The glow: on each changed element's outline (its cell, box or node), else on its text, rising and fading.
        const lit = new Set<Element>();
        b.layout.prims.forEach((prim, i) => {
            const body = bodyOf(ownerOf(prim));
            if (!body || !changed.has(body)) return;
            const e = next.els[i]!;
            if (e.classList.contains('sv-concealed') || e.classList.contains('sv-anim-pad')) return;
            const outline = OUTLINE.test(prim.cls) && (prim.t === 'rect' || prim.t === 'circle');
            const hasOutline = b.layout.prims.some((q, k) => bodyOf(ownerOf(q)) === body && OUTLINE.test(q.cls) && (q.t === 'rect' || q.t === 'circle') && !next.els[k]!.classList.contains('sv-concealed'));
            if (outline || (!hasOutline && (prim.t === 'text' || prim.t === 'math'))) lit.add(e);
        });
        for (const e of lit) moves.push(shine(e, f.ms));
        point([...lit], f.ms);
        // What is gone leaves where it was (copies, in the old frame's place): towards where it goes, else fading.
        const ghosts = document.createElementNS(NS, 'g');ghosts.setAttribute('transform', `translate(${a.off.x},${a.off.y})`);
        const leaving = new Map<string, Element[]>();
        old.els.forEach((e, j) => {
            if (kept.has(j) || e.classList.contains('sv-anim-pad') || e.classList.contains('sv-concealed')) return;
            const c = e.cloneNode(true) as Element;ghosts.append(c);
            const my = fxOf(ownerOf(a.layout.prims[j]!));
            if (my?.kind === 'leave') leaving.set(my.dir ?? 'up', [...(leaving.get(my.dir ?? 'up') ?? []), c]);
        });
        if (ghosts.childElementCount) {
            next.svg.prepend(ghosts);
            // Each copy goes the moment it has left: kept until the slowest change ends, it would be drawn whole again
            // (its animation over, nothing holds it faded) and the value would seem to come back.
            const gone = (c: Element, p: Promise<unknown>) => p.then(() => c.remove());
            for (const [dir, cs] of leaving) for (const c of cs) moves.push(gone(c, anim(c, [{transform: 'none', opacity: 1}, {transform: `${AWAY[dir as NonNullable<Fx['dir']>]} scale(.9)`, opacity: 0}], f.ms * 1.1)));
            const rest = [...ghosts.children].filter(c => ![...leaving.values()].some(cs => cs.includes(c)));
            for (const c of rest) moves.push(gone(c, anim(c, [{opacity: 1}, {opacity: 0}], f.ms * 0.8)));
        }
        await Promise.all(moves);
        ghosts.remove();
        if (mine === run) settled = true;
    }

    put(0);
    return {
        plan,
        async play(step) {
            const s = plan.steps[step];
            if (!s) return;
            stopAll();
            const mine = run;
            if (shown !== s.from || !settled) put(s.from);
            for (let k = s.from + 1; k <= s.to; k++) {
                if (mine !== run) return;
                await to(k, mine);
            }
        },
        show(step) { stopAll();put(step < 0 ? 0 : plan.steps[step]?.to ?? 0); },
        // Stopped mid-change (a pause): the frame it had reached, drawn whole, not two pictures half faded or ghosts.
        stop() { stopAll();dropLaser();releaseLaser(dropLaser);if (!settled) put(shown); },
        frame: () => Math.max(0, shown),
        rendered() { const l = laid[shown];return l && svg ? {normalized: l.normalized, layout: l.layout, drawn: els} : null; },
    };
}
