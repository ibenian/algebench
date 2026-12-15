/**
 * `chart` — a 2D plot that lives in the 3D scene as a planar object.
 *
 * The split is the same one `tensor` makes, and for the same reason. The
 * DATA is geometry: every series is a MathBox line in data coordinates, so it
 * is crisp at any angle and zoom, depth-tested and occluded like everything
 * else in the viewport. The PAPER — axes, ticks, tick labels, titles, grid —
 * is one canvas mapped onto a quad lying just behind the series, the way a
 * tensor draws its cell text and axis labels: thin lines and short text,
 * where a raster costs nothing you can see, and where a DOM label would face
 * the camera and pile up with its neighbours instead of tilting with the plot.
 *
 * Bindings follow `tensor` too. A series is an expression evaluated once per
 * sample with `i` (0-based sample index), `n` (sample count) and `x` (that
 * sample's x) bound, so a sampled distribution, a running statistic or a
 * slider-driven curve is one string each. Literal `y` arrays are the static
 * path and cost nothing per frame. Horizontal lines and bands take the same
 * scope minus `i`, which is what a ±1 s.d. band is. Domains are fixed or
 * `"auto"`, and an auto domain is niced to round tick values.
 *
 * What this is NOT: a charting library on a texture. That was considered and
 * rejected — a rasterised series blurs the moment the plane tilts, and the
 * library's own colours, fonts and legends fight the lesson's colour
 * language. Everything here is drawn from the scene's own primitives.
 */

import { state } from '/state.js';
import { parseColor } from '/labels.js';
import { compileExpr, evalExpr, explainCompileDegrade } from '/expr.js';
import type { CompiledExpr } from '/expr.js';
import { resolveLineWidth } from '/camera.js';
import { dataToWorld, withDataOffset, currentDataOffset } from '/coords.js';
import type { Vec3 } from '/coords.js';
import type { Element, Shader } from '/types/lesson.js';
import { drawLatex, fitLatexPx, measureLatex, onLatexFontsReady } from '/latex-raster.js';
import type { BufferAttribute, CanvasTexture, Mesh, MeshBasicMaterial, Object3D, Scene } from 'three';

type Rgb3 = [number, number, number];

/** A registered line, as camera.ts's width/opacity manager expects it. */
interface LineEntry {
    node: MathBoxNode | null;
    baseWidth: number;
    baseOpacity: number;
    widthParam: string;
    anchorDataPos: number[];
}

interface AnimUpdater {
    animState: { stopped: boolean };
    updateFrame(nowMs: number): void;
}

interface ChartAnimExprEntry {
    exprStrings: string[];
    animState: { stopped: boolean };
    compiledFns: CompiledExpr[];
    _rebuildFn?: () => void;
}

interface ChartState {
    displayParams: { planeOpacity: number; lineOpacity: number };
    _planeMeshSerial: number;
    three: { scene: Scene };
    planeMeshes: Object3D[];
    lineNodes: LineEntry[];
    pointNodes: { node: MathBoxNode | null }[];
    activeAnimExprs: ChartAnimExprEntry[];
    activeAnimUpdaters: AnimUpdater[];
    sceneStartTime: number;
    _sceneJsTrustState: string | null;
}
const chartState = state as unknown as ChartState;

// ─────────────────────────────────────────────────────────────────────────────
// Pure helpers — exported so they can be pinned by tests
// ─────────────────────────────────────────────────────────────────────────────

/** The right-axis domain implied by a transform, or null when the axis cannot
 *  be drawn. `at` returns the transform's value at a primary-y value, or null
 *  when it will not evaluate. Null out means retire the axis: a domain that
 *  cannot be computed must not fall back to a stale or invented one.
 *  Exported for the tests. */
export function rightAxisDomain(
    at: (y: number) => number | null,
    yDom: readonly [number, number],
): [number, number] | null {
    const lo = at(yDom[0]), hi = at(yDom[1]);
    if (lo === null || hi === null || !Number.isFinite(lo) || !Number.isFinite(hi)) return null;
    if (lo === hi) return null;   // a degenerate axis has no rows to label
    return [lo, hi];
}

/** Plot-local v (0..H) for a value read on a right axis. The inverse of the
 *  transform, done by interpolating between the endpoints — which is why the
 *  transform must be affine. Descending transforms work: `dom` is [f(yLo),
 *  f(yHi)] in that order, so a negative slope simply inverts the fraction.
 *  Exported for the tests. */
export function rightAxisPlace(y: number, dom: readonly [number, number], H: number): number {
    return ((y - dom[0]) / ((dom[1] - dom[0]) || 1)) * H;
}

/** The worst departure from affine across several interior points, or `null`
 *  when the transform could not be sampled there at all. `at` takes a
 *  fraction 0..1 of the primary domain.
 *
 *  The midpoint alone is not enough, and the counter-example is ordinary:
 *  `value^3` over [-1, 1] has endpoints -1 and 1 and midpoint 0, so a
 *  midpoint check reads exactly 0 while an interior tick at 0.5 belongs at
 *  0.125 and would be drawn at 0.5. Any transform odd-symmetric about the
 *  domain's centre defeats a single sample.
 *
 *  `null` means "could not verify", not "fine": a singularity such as
 *  `1 / value` returns nothing usable somewhere inside, and treating that as
 *  affine is how an axis ends up confidently mislabelled. */
export function affineMissSampled(
    at: (t: number) => number | null,
    lo: number,
    hi: number,
): number | null {
    const span = Math.abs(hi - lo);
    if (!(span > 0)) return 0;
    // Deliberately not symmetric about 0.5, so an odd function cannot cancel
    // at every sample the way it does at the midpoint alone.
    const FRACTIONS = [0.17, 0.33, 0.5, 0.66, 0.83];
    let worst = 0;
    for (const t of FRACTIONS) {
        const got = at(t);
        if (got === null || !Number.isFinite(got)) return null;
        worst = Math.max(worst, Math.abs(got - (lo + t * (hi - lo))) / span);
    }
    return worst;
}

/**
 * Round tick values covering [lo, hi] with about `count` steps: the step is
 * 1, 2 or 5 times a power of ten, and the ticks are multiples of it. Returns
 * the ticks and the step so a caller can format labels to the right decimals.
 */
export function niceTicks(lo: number, hi: number, count = 5): { ticks: number[]; step: number } {
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) return { ticks: [], step: 1 };
    if (hi < lo) [lo, hi] = [hi, lo];
    const span = hi - lo || Math.abs(hi) || 1;
    const rough = span / Math.max(1, count - 1);
    const mag = Math.pow(10, Math.floor(Math.log10(rough)));
    const norm = rough / mag;
    const step = (norm < 1.5 ? 1 : norm < 3.5 ? 2 : norm < 7.5 ? 5 : 10) * mag;
    const ticks: number[] = [];
    const first = Math.ceil(lo / step - 1e-9) * step;
    for (let v = first; v <= hi + step * 1e-9 && ticks.length < 50; v += step) {
        // Snap away the floating-point dust so 0.30000000000000004 reads as 0.3.
        ticks.push(Math.abs(v) < step * 1e-9 ? 0 : Number(v.toPrecision(12)));
    }
    return { ticks, step };
}

/**
 * The domain to show for a set of values: their extent, padded a little so
 * the extreme samples do not sit on the frame, then widened to the nearest
 * tick multiples so the axis ends on round numbers. A flat set gets a unit
 * of room so it is still a plot and not a line on the edge.
 */
/** A rectangle in paper pixels, as the label layout passes them around. */
export interface LabelBox { left: number; top: number; right: number; bottom: number }

/** How much clear space a placed label keeps around itself, in paper pixels. */
export const LABEL_GAP_PX = 3;

/**
 * The set of label boxes already placed on a paper, as a uniform grid.
 *
 * A flat list answered `overlaps` by scanning every box, which is O(n^2) over a
 * repaint -- and `fits` asks eight times per label while a points series takes
 * up to 4096 samples, so a dense labelled chart spent millions of comparisons
 * every time a slider moved. Bucketing by cell turns each question into a scan
 * of the handful of boxes near it. The answer is identical either way; only the
 * number of comparisons changes.
 */
export function makeLabelOccupancy(cellPx: number) {
    const cell = Math.max(8, cellPx);
    const placed = new Map<string, LabelBox[]>();
    const cellsOf = (b: LabelBox): string[] => {
        const keys: string[] = [];
        for (let cx = Math.floor(b.left / cell); cx <= Math.floor(b.right / cell); cx++) {
            for (let cy = Math.floor(b.top / cell); cy <= Math.floor(b.bottom / cell); cy++) {
                keys.push(cx + ':' + cy);
            }
        }
        return keys;
    };
    return {
        overlaps(b: LabelBox): boolean {
            // The gap is applied to the QUERY box, so a neighbour sitting one
            // cell over is still reached.
            const g = LABEL_GAP_PX;
            for (const key of cellsOf({ left: b.left - g, top: b.top - g, right: b.right + g, bottom: b.bottom + g })) {
                for (const other of placed.get(key) || []) {
                    if (b.left < other.right + g && b.right + g > other.left
                        && b.top < other.bottom + g && b.bottom + g > other.top) return true;
                }
            }
            return false;
        },
        add(b: LabelBox): void {
            for (const key of cellsOf(b)) {
                const bucket = placed.get(key);
                if (bucket) bucket.push(b); else placed.set(key, [b]);
            }
        },
    };
}

/**
 * Where one point's label goes: the first of the eight neighbouring positions
 * that is inside the plot and clear of the labels already placed; failing that
 * the first that is merely inside the plot; failing that the first candidate,
 * so a label is never dropped silently.
 *
 * `startAt` rotates the preference order per sample, which stops a row of
 * points from stacking every label in the same direction.
 */
export function chooseLabelPlacement<T extends { left: number; top: number }>(
    candidates: T[],
    tw: number,
    th: number,
    plot: LabelBox,
    startAt: number,
    occupancy: { overlaps(b: LabelBox): boolean },
    rotate = candidates.length,
): T {
    // Only the first `rotate` (the positions touching the point) take turns; places further out stay nearest first.
    const n = Math.min(rotate, candidates.length);
    const offset = n ? ((startAt % n) + n) % n : 0;
    const ordered = candidates.slice(offset, n).concat(candidates.slice(0, offset), candidates.slice(n));
    const boxOf = (c: T): LabelBox => ({ left: c.left, top: c.top, right: c.left + tw, bottom: c.top + th });
    const inPlot = (b: LabelBox) => b.left >= plot.left && b.right <= plot.right
        && b.top >= plot.top && b.bottom <= plot.bottom;
    return ordered.find(c => { const b = boxOf(c); return inPlot(b) && !occupancy.overlaps(b); })
        || ordered.find(c => inPlot(boxOf(c)))
        || candidates[0]!;
}

/** Where a point's label may stand: `left`/`top` of its box, and whether it stands off the point (drawn with a leader line). */
export interface LabelSpot { left: number; top: number; far: boolean }

/**
 * The places tried for one point's label, nearest first: the eight positions touching the point, then rings further
 * out (`rings` of them, each one label height or width more), so a crowded label moves to the nearest clear place
 * instead of covering another. Boxes are `tw` x `th` paper pixels; the point is at (`px`, `py`), `gap` from its label.
 */
export function labelCandidates(px: number, py: number, tw: number, th: number, gap: number, rings = 6): LabelSpot[] {
    const near = [
        [-tw / 2, -gap - th], [-tw / 2, gap], [-gap - tw, -th / 2], [gap, -th / 2],
        [-gap - tw, -gap - th], [gap, -gap - th], [-gap - tw, gap], [gap, gap],
    ];
    const out: LabelSpot[] = near.map(([dx, dy]) => ({ left: px + dx!, top: py + dy!, far: false }));
    const stepY = th + gap, stepX = tw / 2 + gap;
    for (let r = 1; r <= rings; r++) {
        // Straight up and down first (a label above or below its point reads best), then the diagonals, then sideways.
        for (const [dx, dy] of [[0, -r], [0, r], [-1, -r], [1, -r], [-1, r], [1, r], [-r, 0], [r, 0]]) {
            out.push({ left: px - tw / 2 + dx! * stepX, top: py + (dy! < 0 ? -gap - th : dy! > 0 ? gap : -th / 2) + dy! * stepY, far: true });
        }
    }
    return out;
}

export function autoDomain(values: number[], pad = 0.05): [number, number] {
    let lo = Infinity, hi = -Infinity;
    for (const v of values) {
        if (!Number.isFinite(v)) continue;
        if (v < lo) lo = v;
        if (v > hi) hi = v;
    }
    if (lo === Infinity) return [0, 1];
    if (hi - lo < 1e-12) { lo -= 0.5; hi += 0.5; }
    const span = hi - lo;
    lo -= span * pad;
    hi += span * pad;
    const { step } = niceTicks(lo, hi);
    return [Math.floor(lo / step) * step, Math.ceil(hi / step) * step];
}

/** The ink for a bar's own text: dark on a light bar, light on a dark one. A see-through bar darkens toward the
 *  paper behind it, which is dark unless the chart's `paperInk` is. Colours are 0-1 RGB; gives a CSS colour. */
export function barInk(bar: readonly number[], opacity: number, paperInk: readonly number[]): string {
    const luma = (c: readonly number[]): number => 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
    const paper = luma(paperInk) > 0.5 ? 0.08 : 0.95;
    return luma(bar) * opacity + paper * (1 - opacity) > 0.45 ? '#1b1606' : '#f4f6fa';
}

/** Format a tick value to the decimals its step needs — no trailing noise. */
export function formatTick(v: number, step: number): string {
    const decimals = Math.max(0, Math.min(6, -Math.floor(Math.log10(step) + 1e-9)));
    const s = v.toFixed(decimals);
    return s === '-0' || /^-0\.0+$/.test(s) ? s.slice(1) : s;
}

// ─────────────────────────────────────────────────────────────────────────────

/** Per-axis metadata, as an author supplies it. `axes[0]` is x, `axes[1]` is y. */
interface AxisSpec {
    title?: unknown;
    ticks?: unknown;
    labelExpr?: unknown;
    color?: unknown;
}

/** A right-hand axis: the SAME plot rows relabelled through a transform of the
 *  primary y, not a scale of its own. Nothing is plotted against it, so it
 *  cannot disagree with the data. */
interface RightAxisSpec extends AxisSpec {
    // The `Expr` suffix is load-bearing, not decoration: it is what makes
    // `is_expression_key` (backend/expression_fields.py) and `scanSpecForUnsafeJs`
    // (src/trust.ts) treat this as math.js. A key they do not recognise is one
    // that gets evaluated without being scanned.
    fromPrimaryExpr?: unknown;  // expression in `value` (a primary-y value)
}

interface SeriesSpec {
    id?: unknown;
    label?: unknown;
    color?: unknown;
    n?: unknown;
    xExpr?: unknown;
    yExpr?: unknown;
    x?: unknown;
    y?: unknown;
    kind?: unknown;
    width?: unknown;
    opacity?: unknown;
    size?: unknown;
    pointLabelExpr?: unknown;
    pointLabelWidth?: unknown;
    legendExpr?: unknown;
    depth?: unknown;
}

interface LineSpec {
    y?: unknown;
    yExpr?: unknown;
    color?: unknown;
    width?: unknown;
    opacity?: unknown;
}

interface IntervalSpec {
    label?: unknown;
    color?: unknown;
    opacity?: unknown;
    thickness?: unknown;
    start?: unknown;
    end?: unknown;
    lane?: unknown;
    countExpr?: unknown;
    startExpr?: unknown;
    endExpr?: unknown;
    laneExpr?: unknown;
    highlightExpr?: unknown;
    labelExpr?: unknown;
    legendExpr?: unknown;
}

interface BandSpec {
    lo?: unknown;
    hi?: unknown;
    loExpr?: unknown;
    hiExpr?: unknown;
    color?: unknown;
    opacity?: unknown;
}

/** Longest side of the paper canvas, in pixels; the ceiling tensor uses for its label canvas. */
const MAX_PAPER_PX = 2048;
/** Right-hand axes beyond this are ignored; the margin has to fit them. */
const MAX_RIGHT_AXES = 3;
/**
 * The static tick labels an axis contributes, or null when it contributes none.
 *
 * `labels` names the ticks POSITIONALLY: entry k replaces tick k's text. That
 * is what lets a chart carry a categorical axis -- the rows of a strip plot,
 * say -- which no numeric tick text can express.
 *
 * `hasLabelExpr` suppresses the array entirely, because the schema says
 * `labelExpr` wins over `labels` when both are given and tensor.ts gates its
 * static list the same way. Reading the array regardless would render a stale
 * list and never evaluate the live expression.
 *
 * A non-string entry becomes '' rather than being stringified, so a stray
 * number cannot print itself as a label.
 */
export function axisLabelList(axis: unknown, hasLabelExpr: boolean): string[] | null {
    if (hasLabelExpr) return null;
    const raw = axis && (axis as { labels?: unknown }).labels;
    return Array.isArray(raw) ? raw.map(v => (typeof v === 'string' ? v : '')) : null;
}

/** Tick `k`'s static label: the k-th entry, or '' past the end of the list
 *  (the schema's "too few leaves the remainder unlabelled"). */
export function staticTickLabel(list: readonly string[], k: number): string {
    return list[k] ?? '';
}

/** A box on the plot, in plot units: x0 <= x1 and y0 <= y1. */
export interface PlotBox { x0: number; x1: number; y0: number; y1: number }

/** Whether the segment from (ax, ay) to (bx, by) touches `box` (Liang-Barsky): a line can cross a box with neither end inside it. */
export function segmentHitsBox(ax: number, ay: number, bx: number, by: number, box: PlotBox): boolean {
    if (![ax, ay, bx, by].every(Number.isFinite)) return false;
    let t0 = 0, t1 = 1;
    const dx = bx - ax, dy = by - ay;
    const edges: [number, number][] = [[-dx, ax - box.x0], [dx, box.x1 - ax], [-dy, ay - box.y0], [dy, box.y1 - ay]];
    for (const [p, q] of edges) {
        if (p === 0) { if (q < 0) return false; continue; }
        const r = q / p;
        if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
        else { if (r < t0) return false; if (r < t1) t1 = r; }
    }
    return true;
}

/** Whether any of a chart's expressions reads the clock `t` (as a name of its own, not inside another word or a string). */
export function chartReadsClock(sources: readonly string[]): boolean {
    return sources.some(src => /(^|[^\w.'"])t(?![\w('"])/.test(src.replace(/'[^']*'|"[^"]*"/g, "''")));
}

/** The sliders' values as one string: equal strings mean a chart drawn from them would come out the same. */
export function sliderInputsKey(sliders: Record<string, { value?: unknown; values?: unknown } | undefined>): string {
    let key = '';
    for (const id in sliders) { const s = sliders[id];key += `${id}=${Array.isArray(s?.values) ? s!.values.join(',') : String(s?.value)};`; }
    return key;
}

export interface IntervalBar { s: number; e: number; lane: number; hl: boolean; text: string }
/** One thing drawn on a chart that the presenter can point at: a bar or a plotted point, with its world corners. */
export interface ChartMark { about: string; corners: Vec3[] }
/** A series with more samples than this is a curve, not points to name one by one. */
const MAX_NAMED_POINTS = 40;
type Bar = IntervalBar;
/**
 * The bars an interval set draws. `n` is clamped to 0..max (a non-finite count
 * draws nothing); a bar whose start, end or lane is not finite is dropped
 * rather than drawn at 0; and a reversed span is normalised so start <= end.
 */
export function intervalBars(n: number, max: number, read: (i: number, n: number) => IntervalBar): IntervalBar[] {
    const count = Number.isFinite(n) ? Math.max(0, Math.min(max, Math.floor(n))) : 0;
    const bars: IntervalBar[] = [];
    for (let i = 0; i < count; i++) {
        const b = read(i, count);
        if (!Number.isFinite(b.s) || !Number.isFinite(b.e) || !Number.isFinite(b.lane)) continue;
        bars.push({ ...b, s: Math.min(b.s, b.e), e: Math.max(b.s, b.e) });
    }
    return bars;
}

/** Most bars one interval set draws; a counted set reserves this many once. */
const MAX_INTERVALS = 256;
/** The gold an array cell uses for a highlighted slot, so a bar reads as "selected" the same way. */
const HIGHLIGHT: Rgb3 = [0xf1 / 255, 0xcc / 255, 0x59 / 255];

/** Most ticks an axis will try for; past this the labels cannot be read anyway. */
const MAX_TICKS = 50;

const PLANE_AXES: Record<string, [number, number, number]> = {
    xy: [0, 1, 2],
    xz: [0, 2, 1],
    yz: [1, 2, 0],
};

export function renderChart(el: Element, view: MathBoxNode) {
    const chart = el as Element & {
        size?: unknown; xDomain?: unknown; yDomain?: unknown;
        series?: unknown; hlines?: unknown; bands?: unknown; intervals?: unknown; axes?: unknown;
        textColor?: unknown; grid?: unknown;
    };

    // ── Where the plot sits ──
    const originRaw = Array.isArray(el.origin) ? el.origin : [];
    const origin = [0, 1, 2].map(i => {
        const n = Number(originRaw[i]);
        return Number.isFinite(n) ? n : 0;
    }) as Vec3;
    const sizeRaw = Array.isArray(chart.size) ? chart.size : [];
    const W = Number(sizeRaw[0]) > 0 ? Number(sizeRaw[0]) : 6;
    const H = Number(sizeRaw[1]) > 0 ? Number(sizeRaw[1]) : 3;
    const plane = (typeof el.plane === 'string' && PLANE_AXES[el.plane]) ? el.plane : 'xy';
    const [hAxis, vAxis, nAxis] = PLANE_AXES[plane]!;
    /** Data-space point from in-plane offsets, lifted `nOff` off the plane. */
    const at = (h: number, v: number, nOff = 0): Vec3 => {
        const p: Vec3 = [0, 0, 0];
        p[hAxis] = origin[0] + h;
        p[vAxis] = origin[1] + v;
        p[nAxis] = origin[2] + nOff;
        return p;
    };

    const baseColor = parseColor(el.color || '#aabbcc') as Rgb3;
    const opacity = (typeof el.opacity === 'number' && isFinite(el.opacity)) ? Math.max(0, Math.min(1, el.opacity)) : 0.9;
    const sh = (el.shader || {}) as Shader;
    // The paper is mostly transparent already (thin lines, short text), so
    // the global Planes dimmer would erase it; a chart opts out unless told
    // otherwise, the way the demo lattices do.
    const ignoresPlaneOpacity = sh.ignorePlaneOpacity !== false;
    const showGrid = chart.grid !== false;
    // `textColor` is a colour in any of the app's spellings, or 'auto' / absent for the default ink.
    const fixedTextColor = (typeof chart.textColor === 'string' && chart.textColor.trim() && chart.textColor.trim().toLowerCase() !== 'auto')
        || Array.isArray(chart.textColor) ? parseColor(chart.textColor as string | number[]) as Rgb3 : null;

    // ── Expressions: compiled through the same gate tensor uses, so a string
    // the untrusted sandbox would turn into the constant 0 disables its
    // channel with a warning rather than drawing a flat line at zero. ──
    const compileOpt = (src: unknown, what: string): { src: string; fn: CompiledExpr } | null => {
        if (typeof src !== 'string' || !src.trim()) return null;
        const s = src.trim();
        const why = explainCompileDegrade(s);
        if (why) {
            console.warn(`chart${el.id ? ` "${el.id}"` : ''}: ${what} ${why}; it is left out.`);
            return null;
        }
        try { return { src: s, fn: compileExpr(s) }; } catch (err) {
            console.warn(`chart ${what} compile error:`, err);
            return null;
        }
    };

    // ── Series ──
    interface Series {
        color: Rgb3; n: number; kind: 'line' | 'points'; width: number; opacity: number;
        /** Legend text drawn on the paper (KaTeX); no label, no legend row. */
        label: string | null;
        /** The legend text as an expression (no per-sample scope): it replaces `label` whenever it yields text. */
        legendFn: { src: string; fn: CompiledExpr } | null;
        /** Dot size in px for a point series; null = 3 x width, the old default. */
        size: number | null;
        xs: number[] | null; ys: number[] | null;          // literal data
        xFn: { src: string; fn: CompiledExpr } | null;     // or expressions
        yFn: { src: string; fn: CompiledExpr } | null;
        pointLabelFn: { src: string; fn: CompiledExpr } | null;
        xSrc: string | null; ySrc: string | null; pointLabelSrc: string | null;
        px: number[]; py: number[];                        // current sample values (data units)
        pointLabels: string[];
        pointLabelWidth: number;                           // the width a point's label may take, in data units of the paper
        depth: number;                                     // how far off the plane the series stands, in units of the size
        node: MathBoxNode | null; data: MathBoxNode | null; entry: LineEntry | null;
    }
    const seriesSpecs = Array.isArray(chart.series) ? (chart.series as SeriesSpec[]) : [];
    const series: Series[] = [];
    seriesSpecs.forEach((sp, k) => {
        const ys = Array.isArray(sp.y) ? sp.y.map(Number) : null;
        const xs = Array.isArray(sp.x) ? sp.x.map(Number) : null;
        // An expression wins over its literal, as tensor's valueExpr wins over
        // values; the literal is the fallback while the expression is refused.
        const yFn = compileOpt(sp.yExpr, `series[${k}].yExpr`);
        if (!ys && !yFn) {
            console.warn(`chart${el.id ? ` "${el.id}"` : ''}: series[${k}] has neither y nor a usable yExpr; skipped.`);
            return;
        }
        const xFn = compileOpt(sp.xExpr, `series[${k}].xExpr`);
        const pointLabelFn = compileOpt(sp.pointLabelExpr, `series[${k}].pointLabelExpr`);
        const n = Number(sp.n) > 1 ? Math.max(2, Math.min(4096, Math.floor(Number(sp.n)))) : (ys ? ys.length : 64);
        series.push({
            color: parseColor(sp.color || el.color || '#ff88aa') as Rgb3,
            n, kind: sp.kind === 'points' ? 'points' : 'line',
            width: Number(sp.width) > 0 ? Number(sp.width) : 2.5,
            opacity: Number.isFinite(Number(sp.opacity)) ? Math.max(0, Math.min(1, Number(sp.opacity))) : 1,
            label: typeof sp.label === 'string' && sp.label.trim() ? sp.label.trim() : null,
            legendFn: compileOpt(sp.legendExpr, `series[${k}].legendExpr`),
            size: Number(sp.size) > 0 ? Number(sp.size) : null,
            xs, ys, xFn, yFn, pointLabelFn,
            xSrc: typeof sp.xExpr === 'string' ? sp.xExpr.trim() || null : null,
            ySrc: typeof sp.yExpr === 'string' ? sp.yExpr.trim() || null : null,
            pointLabelSrc: typeof sp.pointLabelExpr === 'string' ? sp.pointLabelExpr.trim() || null : null,
            px: new Array(n).fill(0), py: new Array(n).fill(0),
            pointLabels: new Array(n).fill(''),
            pointLabelWidth: Number(sp.pointLabelWidth) > 0 ? Number(sp.pointLabelWidth) : 1.5,
            depth: Number.isFinite(Number(sp.depth)) ? Number(sp.depth) : 0,
            node: null, data: null, entry: null,
        });
    });

    // ── Horizontal lines and bands ──
    interface HLine { color: Rgb3; width: number; opacity: number; y: number; src: string | null; fn: { src: string; fn: CompiledExpr } | null; node: MathBoxNode | null; data: MathBoxNode | null; entry: LineEntry | null; }
    const hlines: HLine[] = (Array.isArray(chart.hlines) ? (chart.hlines as LineSpec[]) : []).map((sp, k) => ({
        color: parseColor(sp.color || el.color || '#aabbcc') as Rgb3,
        width: Number(sp.width) > 0 ? Number(sp.width) : 1.5,
        opacity: Number.isFinite(Number(sp.opacity)) ? Math.max(0, Math.min(1, Number(sp.opacity))) : 0.8,
        // NaN until an expression yields a value: a refused expression hides
        // the line rather than drawing it flat at 0.
        y: Number.isFinite(Number(sp.y)) ? Number(sp.y) : NaN,
        // The source outlives a refused compile so a trust change can retry it.
        src: Number.isFinite(Number(sp.y)) || typeof sp.yExpr !== 'string' ? null : sp.yExpr.trim() || null,
        fn: Number.isFinite(Number(sp.y)) ? null : compileOpt(sp.yExpr, `hlines[${k}].yExpr`),
        node: null, data: null, entry: null,
    }));
    for (let k = hlines.length - 1; k >= 0; k--) {
        const l = hlines[k]!;
        if (!Number.isFinite(l.y) && !l.src) { console.warn(`chart${el.id ? ` "${el.id}"` : ''}: hlines[${k}] has neither y nor yExpr; skipped.`); hlines.splice(k, 1); }
    }
    interface Band { color: Rgb3; opacity: number; lo: number; hi: number; loSrc: string | null; hiSrc: string | null; loFn: { src: string; fn: CompiledExpr } | null; hiFn: { src: string; fn: CompiledExpr } | null; mesh: Mesh | null; attr: BufferAttribute | null; }
    const bands: Band[] = (Array.isArray(chart.bands) ? (chart.bands as BandSpec[]) : []).map((sp, k) => ({
        color: parseColor(sp.color || el.color || '#aabbcc') as Rgb3,
        opacity: Number.isFinite(Number(sp.opacity)) ? Math.max(0, Math.min(1, Number(sp.opacity))) : 0.18,
        lo: Number.isFinite(Number(sp.lo)) ? Number(sp.lo) : NaN,
        hi: Number.isFinite(Number(sp.hi)) ? Number(sp.hi) : NaN,
        loSrc: Number.isFinite(Number(sp.lo)) || typeof sp.loExpr !== 'string' ? null : sp.loExpr.trim() || null,
        hiSrc: Number.isFinite(Number(sp.hi)) || typeof sp.hiExpr !== 'string' ? null : sp.hiExpr.trim() || null,
        loFn: Number.isFinite(Number(sp.lo)) ? null : compileOpt(sp.loExpr, `bands[${k}].loExpr`),
        hiFn: Number.isFinite(Number(sp.hi)) ? null : compileOpt(sp.hiExpr, `bands[${k}].hiExpr`),
        mesh: null, attr: null,
    }));

    for (let k = bands.length - 1; k >= 0; k--) {
        const b = bands[k]!;
        if ((!Number.isFinite(b.lo) && !b.loSrc) || (!Number.isFinite(b.hi) && !b.hiSrc)) { console.warn(`chart${el.id ? ` "${el.id}"` : ''}: bands[${k}] needs lo/hi or loExpr/hiExpr; skipped.`); bands.splice(k, 1); }
    }

    // ── Intervals: Gantt bars, each a [start, end] span on a lane (y). A set is
    // literal arrays, or per-bar expressions with `i` (bar index) and `n`
    // (bar count) bound, where `countExpr` lets the number of bars follow the
    // lesson state -- a merge result that grows as a sweep runs, say. ──
    type Fn = { src: string; fn: CompiledExpr } | null;
    interface IntervalSet {
        color: Rgb3; opacity: number; thickness: number; label: string | null; legendFn: Fn;
        starts: number[] | null; ends: number[] | null; lanes: number[] | null; lane: number;
        countSrc: string | null; startSrc: string | null; endSrc: string | null; laneSrc: string | null; hlSrc: string | null; labelSrc: string | null;
        countFn: Fn; startFn: Fn; endFn: Fn; laneFn: Fn; hlFn: Fn; labelFn: Fn;
        max: number; bars: Bar[];
        mesh: Mesh | null; attr: BufferAttribute | null; colors: BufferAttribute | null;
    }
    const numList = (v: unknown): number[] | null => Array.isArray(v) ? v.map(Number) : null;
    const srcOf = (v: unknown): string | null => typeof v === 'string' ? v.trim() || null : null;
    const intervalSets: IntervalSet[] = [];
    (Array.isArray(chart.intervals) ? (chart.intervals as IntervalSpec[]) : []).forEach((sp, k) => {
        const starts = numList(sp.start), ends = numList(sp.end);
        const set: IntervalSet = {
            color: parseColor(sp.color || el.color || '#74d0c2') as Rgb3,
            opacity: Number.isFinite(Number(sp.opacity)) ? Math.max(0, Math.min(1, Number(sp.opacity))) : 0.85,
            thickness: Number(sp.thickness) > 0 ? Number(sp.thickness) : 0.6,
            label: typeof sp.label === 'string' && sp.label.trim() ? sp.label.trim() : null,
            legendFn: compileOpt(sp.legendExpr, `intervals[${k}].legendExpr`),
            starts, ends, lanes: numList(sp.lane), lane: Number.isFinite(Number(sp.lane)) ? Number(sp.lane) : 0,
            countSrc: srcOf(sp.countExpr), startSrc: srcOf(sp.startExpr), endSrc: srcOf(sp.endExpr),
            laneSrc: srcOf(sp.laneExpr), hlSrc: srcOf(sp.highlightExpr), labelSrc: srcOf(sp.labelExpr),
            countFn: compileOpt(sp.countExpr, `intervals[${k}].countExpr`), startFn: compileOpt(sp.startExpr, `intervals[${k}].startExpr`),
            endFn: compileOpt(sp.endExpr, `intervals[${k}].endExpr`), laneFn: compileOpt(sp.laneExpr, `intervals[${k}].laneExpr`),
            hlFn: compileOpt(sp.highlightExpr, `intervals[${k}].highlightExpr`), labelFn: compileOpt(sp.labelExpr, `intervals[${k}].labelExpr`),
            // Literal sets size their mesh exactly; a counted set reserves the ceiling once.
            max: srcOf(sp.countExpr) ? MAX_INTERVALS : Math.min(MAX_INTERVALS, Math.min(starts?.length ?? 0, ends?.length ?? 0)),
            bars: [], mesh: null, attr: null, colors: null,
        };
        if (!set.countSrc && !set.max) { console.warn(`chart${el.id ? ` "${el.id}"` : ''}: intervals[${k}] needs start/end arrays or a countExpr; skipped.`); return; }
        intervalSets.push(set);
    });

    // ── Axes ──
    const axes = Array.isArray(chart.axes) ? (chart.axes as AxisSpec[]) : [];
    const xAxis = axes[0], yAxis = axes[1];
    const xTitle = xAxis && xAxis.title ? String(xAxis.title) : null;
    const yTitle = yAxis && yAxis.title ? String(yAxis.title) : null;
    /** A target tick count: an integer in 2..MAX_TICKS, else the default 5. */
    const tickCount = (raw: unknown): number => {
        const v = Number(raw);
        return Number.isFinite(v) && v > 1 ? Math.min(MAX_TICKS, Math.floor(v)) : 5;
    };
    const xTickCount = tickCount(xAxis?.ticks);
    const yTickCount = tickCount(yAxis?.ticks);
    const xLabelSrc = typeof xAxis?.labelExpr === 'string' ? xAxis.labelExpr.trim() || null : null;
    const yLabelSrc = typeof yAxis?.labelExpr === 'string' ? yAxis.labelExpr.trim() || null : null;
    let xLabelFn = compileOpt(xLabelSrc, 'axes[0].labelExpr');
    let yLabelFn = compileOpt(yLabelSrc, 'axes[1].labelExpr');
    const xLabelList = axisLabelList(xAxis, !!xLabelSrc);
    const yLabelList = axisLabelList(yAxis, !!yLabelSrc);
    const xColor = parseColor((xAxis && xAxis.color) || '#aabbcc') as Rgb3;
    const yColor = parseColor((yAxis && yAxis.color) || '#aabbcc') as Rgb3;

    // ── Right-hand axes ──
    // The same plot rows, relabelled. A right axis names a transform of the
    // primary y (`fromPrimaryExpr`, in `value`), and the axis is drawn by mapping
    // the primary domain's two endpoints through it. Nothing is plotted
    // against a right axis, so the two scales cannot disagree about where a
    // datum sits -- which is the failure mode of a true dual-axis chart,
    // where two unrelated series make their crossings look meaningful.
    interface RightAxis {
        title: string | null; color: Rgb3; ticks: number;
        labelSrc: string | null; labelFn: { src: string; fn: CompiledExpr } | null;
        src: string; fn: { src: string; fn: CompiledExpr } | null;
        /** [f(yDom[0]), f(yDom[1])] — recomputed whenever the primary moves. */
        dom: [number, number];
        /** The affinity probe is a one-time diagnostic; this latches
         *  after the first attempt, pass or fail, so the steady-state cost
         *  stays at the two endpoint evaluations the design promises. */
        checked: boolean;
    }
    const rightSpecs = Array.isArray(chart.rightAxes)
        ? (chart.rightAxes as RightAxisSpec[]).slice(0, MAX_RIGHT_AXES) : [];
    const rightAxes: RightAxis[] = [];
    rightSpecs.forEach((a, k) => {
        if (!a || typeof a !== 'object') return;
        const src = typeof a.fromPrimaryExpr === 'string' ? a.fromPrimaryExpr.trim() : '';
        if (!src) {
            console.warn(`chart${el.id ? ` "${el.id}"` : ''}: rightAxes[${k}] needs fromPrimaryExpr; skipped.`);
            return;
        }
        const labelSrc = typeof a.labelExpr === 'string' ? a.labelExpr.trim() || null : null;
        rightAxes.push({
            title: a.title ? String(a.title) : null,
            color: parseColor(a.color || '#aabbcc') as Rgb3,
            ticks: tickCount(a.ticks),
            labelSrc, labelFn: compileOpt(labelSrc, `rightAxes[${k}].labelExpr`),
            src, fn: compileOpt(src, `rightAxes[${k}].fromPrimaryExpr`),
            // NaN, not [0, 1]: a refused or unparseable transform leaves the
            // domain unusable so the draw loop's finite check skips the axis,
            // rather than rendering a confident, fabricated 0-1 scale.
            dom: [NaN, NaN], checked: false,
        });
    });

    const xFixed = Array.isArray(chart.xDomain) && chart.xDomain.length === 2 && chart.xDomain.every(v => Number.isFinite(Number(v)))
        ? [Number(chart.xDomain[0]), Number(chart.xDomain[1])] as [number, number] : null;
    const yFixed = Array.isArray(chart.yDomain) && chart.yDomain.length === 2 && chart.yDomain.every(v => Number.isFinite(Number(v)))
        ? [Number(chart.yDomain[0]), Number(chart.yDomain[1])] as [number, number] : null;
    let xDom: [number, number] = xFixed || [0, 1];
    let yDom: [number, number] = yFixed || [0, 1];

    /** Plot-space (h, v) in data units for a data point (x, y) under the current domains. */
    const toPlane = (x: number, y: number): [number, number] => [
        ((x - xDom[0]) / ((xDom[1] - xDom[0]) || 1)) * W,
        ((y - yDom[0]) / ((yDom[1] - yDom[0]) || 1)) * H,
    ];
    /** Plot-local v for a value read on right axis `a`. The mapping is affine,
     *  so the two endpoints fix it and the interior interpolates. */
    const toPlaneYOn = (y: number, a: { dom: [number, number] }): number =>
        rightAxisPlace(y, a.dom, H);

    // ── Evaluate everything at `tSec` into the sample arrays and domains ──
    // Declared, not compiled: a channel refused under the untrusted state
    // must still register the updater so a trust change can bring it back.
    const live = series.some(s => s.xSrc || s.ySrc || s.pointLabelSrc || s.legendFn) || intervalSets.some(v => v.legendFn) || hlines.some(l => l.src) || bands.some(b => b.loSrc || b.hiSrc) || !!xLabelSrc || !!yLabelSrc
        || intervalSets.some(v => v.countSrc || v.startSrc || v.endSrc || v.laneSrc || v.hlSrc || v.labelSrc)
        || rightAxes.length > 0;
    /** Evaluate one interval set's bars through the pure `intervalBars`. */
    function sampleIntervals(v: IntervalSet, tSec: number) {
        let n = v.max;
        if (v.countFn) { try { n = Number(evalExpr(v.countFn.fn, tSec, {})); } catch (_e) { n = 0; } }
        else if (v.countSrc) n = 0;
        const scope = { i: 0, n: 0 };
        const run = (fn: Fn): unknown => fn ? evalExpr(fn.fn, tSec, { overrideScope: scope }) : undefined;
        v.bars = intervalBars(n, v.max, (i, count) => {
            scope.i = i; scope.n = count;
            const num = (fn: Fn, lit: number | undefined) => { if (!fn) return lit ?? NaN; try { return Number(run(fn)); } catch (_e) { return NaN; } };
            let hl = false, text = '';
            if (v.hlFn) { try { hl = !!run(v.hlFn); } catch (_e) { /* not highlighted */ } }
            if (v.labelFn) { try { const out = run(v.labelFn); text = out === null || out === undefined ? '' : String(out); } catch (_e) { /* no label */ } }
            return { s: num(v.startFn, v.starts?.[i]), e: num(v.endFn, v.ends?.[i]), lane: num(v.laneFn, v.lanes ? v.lanes[i] : v.lane), hl, text };
        });
    }
    function sample(tSec: number) {
        for (const s of series) {
            const scope = { i: 0, n: s.n, x: 0 };
            for (let i = 0; i < s.n; i++) {
                scope.i = i;
                let x: number;
                if (s.xFn) { try { x = Number(evalExpr(s.xFn.fn, tSec, { overrideScope: scope })); } catch (_e) { x = i; } }
                else if (s.xs) x = s.xs[i] ?? i;
                else x = i;
                if (!Number.isFinite(x)) x = i;
                scope.x = x;
                let y: number;
                if (s.yFn) { try { y = Number(evalExpr(s.yFn.fn, tSec, { overrideScope: scope })); } catch (_e) { y = NaN; } }
                else y = s.ys ? (s.ys[i] ?? 0) : NaN;
                s.px[i] = x;
                s.py[i] = Number.isFinite(y) ? y : NaN;
                if (s.pointLabelFn) {
                    try {
                        const out = evalExpr(s.pointLabelFn.fn, tSec, { overrideScope: scope });
                        s.pointLabels[i] = out === null || out === undefined ? '' : String(out);
                    } catch (_e) { s.pointLabels[i] = ''; }
                }
            }
        }
        // Reference lines and bands are one number each, so they see the
        // plain scene scope (sliders, t, domain functions) with no i/n/x.
        for (const l of hlines) {
            if (l.fn) { try { const v = Number(evalExpr(l.fn.fn, tSec, {})); if (Number.isFinite(v)) l.y = v; } catch (_e) { /* keep */ } }
        }
        for (const b of bands) {
            if (b.loFn) { try { const v = Number(evalExpr(b.loFn.fn, tSec, {})); if (Number.isFinite(v)) b.lo = v; } catch (_e) { /* keep */ } }
            if (b.hiFn) { try { const v = Number(evalExpr(b.hiFn.fn, tSec, {})); if (Number.isFinite(v)) b.hi = v; } catch (_e) { /* keep */ } }
        }
        for (const v of intervalSets) sampleIntervals(v, tSec);
        // A legend entry that follows the lesson's state (whose data this is): its text, when the expression yields some.
        for (const owner of [...series, ...intervalSets]) {
            if (!owner.legendFn) continue;
            try { const out = evalExpr(owner.legendFn.fn, tSec, {});if (typeof out === 'string' && out.trim()) owner.label = out.trim(); } catch (_e) { /* keep the last text */ }
        }
        if (!xFixed) {
            const xs: number[] = [];
            for (const s of series) for (const x of s.px) xs.push(x);
            for (const v of intervalSets) for (const b of v.bars) { xs.push(b.s); xs.push(b.e); }
            // No padding on x: an index axis should start exactly at 0, and
            // niceTicks already rounds the far end up to a tick.
            xDom = autoDomain(xs, 0);
        }
        if (!yFixed) {
            const ys: number[] = [];
            for (const s of series) for (const y of s.py) ys.push(y);
            for (const l of hlines) ys.push(l.y);
            for (const b of bands) { ys.push(b.lo); ys.push(b.hi); }
            for (const v of intervalSets) for (const b of v.bars) { ys.push(b.lane - v.thickness / 2); ys.push(b.lane + v.thickness / 2); }
            yDom = autoDomain(ys);
        }

        // Map the primary domain's endpoints through each right axis, so a
        // z-scale widens exactly as the standard deviation it divides by does.
        // An endpoint that will not evaluate retires the axis until it does.
        for (const a of rightAxes) {
            if (!a.fn) continue;
            const at = (y: number): number | null => {
                try {
                    const v = Number(evalExpr(a.fn!.fn, tSec, { overrideScope: { value: y } }));
                    return Number.isFinite(v) ? v : null;
                } catch (_e) { return null; }
            };
            const derived = rightAxisDomain(at, yDom);
            const lo = derived ? derived[0] : null, hi = derived ? derived[1] : null;
            if (lo === null || hi === null) {
                // NOT "keep the last good value", which is what hlines and
                // bands do above. A stale hline sits in the wrong place; a
                // stale AXIS relabels the current rows with an old transform
                // and states something false about them. When a slider-driven
                // denominator reaches zero the axis has to go, not lie.
                a.dom[0] = NaN; a.dom[1] = NaN;
                continue;
            }
            // The axis is drawn as if the transform were affine. Probe five
            // interior points against what that assumption predicts and say
            // so once if any of them disagrees -- value^2 or log(value) would
            // otherwise be silently mislabelled everywhere except the two
            // endpoints, and value^3 everywhere except the endpoints AND the
            // midpoint, which is why one sample is not enough.
            if (!a.checked) {
                // Sampled once, not per frame. A transform affine at one
                // slider value is affine at the next; paying five extra
                // evaluations every frame to re-confirm that is not worth it,
                // and the warning was always a one-time diagnostic.
                a.checked = true;
                const miss = affineMissSampled(
                    (t) => at(yDom[0] + t * (yDom[1] - yDom[0])), lo, hi);
                if (miss === null || miss > 0.01) {
                    console.warn(`chart${el.id ? ` "${el.id}"` : ''}: rightAxes fromPrimaryExpr `
                        + `"${a.src}" is ${miss === null ? 'not evaluable across its domain'
                                                         : 'not affine'}; the axis is drawn from `
                        + `its endpoints, so interior ticks will be wrong.`);
                }
            }
            a.dom[0] = lo; a.dom[1] = hi;
        }
    }

    // ── Geometry: series as MathBox lines (data coordinates, so MathBox maps
    // them), bands as quads on the paper, all just in front of the paper. ──
    const lift = Math.min(W, H) * 0.01;
    const HIDDEN: Vec3 = [NaN, NaN, NaN];   // a NaN vertex is not drawn
    const seriesPoints = (s: Series): Vec3[] => {
        const pts: Vec3[] = [];
        for (let i = 0; i < s.n; i++) {
            const x = s.px[i]!;
            const y = Number.isFinite(s.py[i]!) ? s.py[i]! : yDom[0];
            // A dot outside a fixed domain must not float beyond the axes as if
            // the paper continued there: drop it. Lines keep their samples so a
            // curve can leave and re-enter the plot.
            if (s.kind === 'points' && (x < xDom[0] || x > xDom[1] || y < yDom[0] || y > yDom[1])) {
                pts.push(HIDDEN);
                continue;
            }
            const [h, v] = toPlane(x, y);
            pts.push(at(h, v, lift * 3 + s.depth));
        }
        return pts;
    };

    try { sample(0); } catch (err) { console.warn('chart sample error:', err); }

    const lineOpacity = typeof chartState.displayParams.lineOpacity === 'number' ? chartState.displayParams.lineOpacity : 1;
    for (const s of series) {
        const pts = seriesPoints(s);
        const entry: LineEntry = { node: null, baseWidth: s.width, baseOpacity: s.opacity, widthParam: 'lineWidth', anchorDataPos: pts[Math.floor(pts.length / 2)] || at(W / 2, H / 2) };
        const lineW = resolveLineWidth(entry);
        const data = view.array({ channels: 3, width: pts.length, data: pts, live: true });
        const node = s.kind === 'points'
            ? data.point({ color: new THREE.Color(...s.color), size: s.size != null ? s.size * (lineW / s.width) : lineW * 3, opacity: s.opacity * lineOpacity, zBias: 2 })
            : data.line({ color: new THREE.Color(...s.color), width: lineW, opacity: s.opacity * lineOpacity, zBias: 2 });
        entry.node = node;
        s.node = node; s.data = data; s.entry = entry;
        // A point primitive has `size`, not `width`; it lives with the other
        // points, outside the line-width updater's reach.
        if (s.kind === 'points') chartState.pointNodes.push({ node }); else chartState.lineNodes.push(entry);
    }
    for (const l of hlines) {
        const [, v] = toPlane(0, Number.isFinite(l.y) ? l.y : yDom[0]);
        const pts = [at(0, v, lift * 2), at(W, v, lift * 2)];
        const entry: LineEntry = { node: null, baseWidth: l.width, baseOpacity: l.opacity, widthParam: 'lineWidth', anchorDataPos: at(W / 2, v) };
        const lineW = resolveLineWidth(entry);
        const data = view.array({ channels: 3, width: 2, data: pts, live: true });
        const node = data.line({ color: new THREE.Color(...l.color), width: lineW, opacity: l.opacity * lineOpacity, zBias: 1 });
        if (!Number.isFinite(l.y)) node.set('visible', false);
        entry.node = node;
        l.node = node; l.data = data; l.entry = entry;
        chartState.lineNodes.push(entry);
    }

    const serial = el.renderOrder !== undefined ? el.renderOrder : chartState._planeMeshSerial++;
    // Bands sit one slot above the paper; reserve that slot from the shared
    // counter (as tensor does for its text quad) so no later plane mesh
    // lands on the same order.
    const bandOrder = bands.length ? (el.renderOrder !== undefined ? serial + 1 : chartState._planeMeshSerial++) : serial + 1;
    /** A quad mesh over plot-space rect, as the paper and bands need. */
    const makeQuad = (color: Rgb3, opac: number, order: number, dynamic: boolean) => {
        const pos = new Float32Array(6 * 3);
        const attr = new THREE.BufferAttribute(pos, 3);
        if (dynamic) attr.setUsage(THREE.DynamicDrawUsage);
        const geom = new THREE.BufferGeometry();
        geom.setAttribute('position', attr);
        const mat = new THREE.MeshBasicMaterial({
            color: new THREE.Color(...color), transparent: true,
            opacity: ignoresPlaneOpacity ? opac : chartState.displayParams.planeOpacity * opac,
            side: THREE.DoubleSide, depthWrite: false,
        });
        const mesh = new THREE.Mesh(geom, mat);
        // The vertices are written after creation and, for a band, rewritten
        // every frame; two triangles are not worth a bounding sphere that
        // would go stale and cull the quad, so skip the frustum test.
        mesh.frustumCulled = false;
        mesh.userData.targetOpacity = opac;
        mesh.userData.ignorePlaneOpacity = ignoresPlaneOpacity;
        mesh.renderOrder = order;
        chartState.three.scene.add(mesh);
        chartState.planeMeshes.push(mesh);
        return { mesh, attr };
    };
    const writeQuad = (attr: BufferAttribute, h0: number, h1: number, v0: number, v1: number, nOff: number) => {
        const P = [at(h0, v0, nOff), at(h1, v0, nOff), at(h1, v1, nOff), at(h0, v1, nOff)].map(dataToWorld);
        const order = [0, 1, 2, 0, 2, 3];
        const a = attr.array as Float32Array;
        for (let i = 0; i < 6; i++) { const p = P[order[i]!]!; a[i * 3] = p[0]; a[i * 3 + 1] = p[1]; a[i * 3 + 2] = p[2]; }
        attr.needsUpdate = true;
    };
    /** Write every bar of a set as two triangles, clipped to the plot; unused slots collapse to nothing. */
    function placeIntervals(v: IntervalSet) {
        if (!v.attr || !v.colors) return;
        const a = v.attr.array as Float32Array, c = v.colors.array as Float32Array;
        a.fill(0);
        const order = [0, 1, 2, 0, 2, 3];
        v.bars.forEach((b, k) => {
            const [h0] = toPlane(b.s, 0), [h1] = toPlane(b.e, 0);
            const [, v0] = toPlane(0, b.lane - v.thickness / 2), [, v1] = toPlane(0, b.lane + v.thickness / 2);
            const clip = (x: number, hi: number) => Math.max(0, Math.min(hi, x));
            const P = [at(clip(h0, W), clip(v0, H), lift * 1.5), at(clip(h1, W), clip(v0, H), lift * 1.5),
                       at(clip(h1, W), clip(v1, H), lift * 1.5), at(clip(h0, W), clip(v1, H), lift * 1.5)].map(dataToWorld);
            const rgb = b.hl ? HIGHLIGHT : v.color;
            for (let j = 0; j < 6; j++) {
                const p = P[order[j]!]!, o = (k * 6 + j) * 3;
                a[o] = p[0]; a[o + 1] = p[1]; a[o + 2] = p[2];
                c[o] = rgb[0]; c[o + 1] = rgb[1]; c[o + 2] = rgb[2];
            }
        });
        v.attr.needsUpdate = true; v.colors.needsUpdate = true;
    }
    /** A band's quad, clipped to the plot area; a band wholly outside it collapses to nothing. */
    const placeBand = (b: Band) => {
        if (!b.attr) return;
        if (!Number.isFinite(b.lo) || !Number.isFinite(b.hi)) { writeQuad(b.attr, 0, W, 0, 0, lift); return; }
        const [, v0] = toPlane(0, Math.min(b.lo, b.hi)), [, v1] = toPlane(0, Math.max(b.lo, b.hi));
        writeQuad(b.attr, 0, W, Math.max(0, Math.min(H, v0)), Math.max(0, Math.min(H, v1)), lift);
    };
    for (const b of bands) {
        const q = makeQuad(b.color, b.opacity, bandOrder, true);
        b.mesh = q.mesh; b.attr = q.attr;
        placeBand(b);
    }
    // Bars draw above bands, in one slot of their own.
    const barOrder = intervalSets.length ? (el.renderOrder !== undefined ? serial + 2 : chartState._planeMeshSerial++) : serial + 2;
    for (const v of intervalSets) {
        const pos = new Float32Array(v.max * 18), col = new Float32Array(v.max * 18);
        const attr = new THREE.BufferAttribute(pos, 3), colors = new THREE.BufferAttribute(col, 3);
        attr.setUsage(THREE.DynamicDrawUsage); colors.setUsage(THREE.DynamicDrawUsage);
        const geom = new THREE.BufferGeometry();
        geom.setAttribute('position', attr); geom.setAttribute('color', colors);
        const mat = new THREE.MeshBasicMaterial({
            vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false,
            opacity: ignoresPlaneOpacity ? v.opacity : chartState.displayParams.planeOpacity * v.opacity,
        });
        const mesh = new THREE.Mesh(geom, mat);
        mesh.frustumCulled = false;
        mesh.userData.targetOpacity = v.opacity;
        mesh.userData.ignorePlaneOpacity = ignoresPlaneOpacity;
        mesh.renderOrder = barOrder;
        chartState.three.scene.add(mesh);
        chartState.planeMeshes.push(mesh);
        v.mesh = mesh; v.attr = attr; v.colors = colors;
        placeIntervals(v);
    }

    // ── The paper: a canvas over the plot plus margins for tick labels and
    // titles, redrawn only when a tick label or title changes. ──
    const mL = yTitle ? 1.6 : 1.1;    // room for y tick labels (+ a rotated title)
    const mB = xTitle ? 1.1 : 0.7;    // room for x tick labels (+ a title)
    const mT = 0.25;
    // Same reservation the left margin makes, once per right axis: room for
    // the tick numbers, plus more when a rotated title sits outside them.
    const mR = 0.35 + rightAxes.reduce((acc, a) => acc + (a.title ? 1.6 : 1.1), 0);
    // The legend sits inside the plot, top-right, until a drawing runs through it; from then on it stands
    // beside the plot instead. The paper keeps that room from the start (it is transparent while unused),
    // because the canvas cannot grow later.
    let legendRows: { label: string; color: Rgb3; swatch: 'points' | 'line' | 'bar' }[] = [];
    /** The legend's rows as the labels stand now: a legendExpr may have changed one. */
    const readLegend = () => { legendRows = [
        ...series.filter(sr => sr.label).map(sr => ({ label: sr.label!, color: sr.color, swatch: sr.kind })),
        ...intervalSets.filter(v => v.label).map(v => ({ label: v.label!, color: v.color, swatch: 'bar' as const })),
    ]; };
    readLegend();
    /** The legend's measures at `px` pixels per plot unit. Everything scales with `px`, so one call at any density gives its size in units. */
    const legendSize = (px: number) => {
        // The same size the axis titles actually render at (they are fitted
        // to the plot width, so a small chart shrinks them below the cap),
        // so the paper has one text size.
        const titleRef = xTitle || yTitle;
        const fontPx = titleRef ? fitLatexPx(titleRef, (xTitle ? W : H) * px, px * 0.5) : px * 0.4;
        const rowH = fontPx * 1.25, pad = fontPx * 0.3, swatchW = fontPx * 0.9, gap = fontPx * 0.25;
        let textW = 0;
        for (const sr of legendRows) textW = Math.max(textW, measureLatex(sr.label).w * fontPx / 100);
        return { fontPx, rowH, pad, swatchW, gap, boxW: pad * 2 + swatchW + gap + textW, boxH: pad * 2 + rowH * legendRows.length };
    };
    const legendRoom = legendRows.length ? legendSize(1000).boxW / 1000 * 1.25 + 0.2 : 0;   // a little over: fonts may still be loading
    let legendOutside = false;
    // Pixel density from the paper's longer side so the canvas never exceeds
    // MAX_PAPER_PX a side, the same ceiling tensor puts on its label canvas
    // and comfortably under any GPU's texture limit; a huge chart just gets
    // coarser paper.
    const paperW = W + mL + mR + legendRoom, paperH = H + mB + mT;
    const pxPer = Math.min(160, MAX_PAPER_PX / Math.max(paperW, paperH));
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(MAX_PAPER_PX, Math.ceil(paperW * pxPer));
    canvas.height = Math.min(MAX_PAPER_PX, Math.ceil(paperH * pxPer));
    const ctx = canvas.getContext('2d');
    let tex: CanvasTexture | null = null, paperMesh: Mesh | null = null;
    let paperKey = '';
    let lastT = 0;
    const css = (c: Rgb3, a = 1) => `rgba(${Math.round(c[0] * 255)}, ${Math.round(c[1] * 255)}, ${Math.round(c[2] * 255)}, ${a})`;
    const inkRgb: Rgb3 = fixedTextColor || [0.86, 0.88, 0.92];
    if (ctx) {
        tex = new THREE.CanvasTexture(canvas);
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = false;
        const paper = makeQuad([1, 1, 1], opacity, serial, false);
        paperMesh = paper.mesh;
        const paperMat = paper.mesh.material as MeshBasicMaterial;
        paperMat.map = tex;
        paperMat.color.set(0xffffff);
        paperMat.alphaTest = 0.02;
        // Disposing a material does not dispose its map; free the canvas
        // texture with the mesh the loader tears down.
        // KaTeX faces load on first use; a paper painted before they arrive
        // was laid out in the fallback font, so repaint when they settle.
        const offFonts = onLatexFontsReady(() => { paperKey = ''; try { paintPaper(lastT); } catch (_e) { /* next frame */ } });
        paperMat.addEventListener('dispose', () => { offFonts(); tex && tex.dispose(); });
        const uv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]);
        paper.mesh.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        writeQuad(paper.attr, -mL, W + mR + legendRoom, -mB, H + mT, 0);
    }
    // Bar labels sit inside their bars, so they cannot be painted on the paper, which lies behind the bars.
    // They get their own transparent sheet on the slot above the bars, created only when a set labels its bars.
    let ink: { ctx: CanvasRenderingContext2D; tex: CanvasTexture } | null = null;
    if (ctx && intervalSets.some(v => v.labelSrc)) {
        const inkCanvas = document.createElement('canvas');
        inkCanvas.width = canvas.width; inkCanvas.height = canvas.height;
        const inkCtx = inkCanvas.getContext('2d');
        if (inkCtx) {
            const inkTex = new THREE.CanvasTexture(inkCanvas);
            inkTex.minFilter = THREE.LinearFilter; inkTex.magFilter = THREE.LinearFilter; inkTex.generateMipmaps = false;
            const inkOrder = el.renderOrder !== undefined ? serial + 3 : chartState._planeMeshSerial++;
            const sheet = makeQuad([1, 1, 1], 1, inkOrder, false);
            const sheetMat = sheet.mesh.material as MeshBasicMaterial;
            sheetMat.map = inkTex; sheetMat.color.set(0xffffff); sheetMat.alphaTest = 0.02;
            sheetMat.addEventListener('dispose', () => inkTex.dispose());
            sheet.mesh.geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]), 2));
            // Just above the bars (lift * 1.5), so the text is never buried in them.
            writeQuad(sheet.attr, -mL, W + mR + legendRoom, -mB, H + mT, lift * 2.5);
            ink = { ctx: inkCtx, tex: inkTex };
        }
    }

    /** Tick label text: the axis's labelExpr with `value` bound, else the value to the step's decimals. */
    const tickText = (fn: { fn: CompiledExpr } | null, v: number, step: number, tSec: number): string => {
        if (fn) { try { const out = evalExpr(fn.fn, tSec, { overrideScope: { value: v } }); return (out === null || out === undefined) ? '' : String(out); } catch (_e) { return ''; } }
        return formatTick(v, step);
    };

    /** Whether a line, a dot, a reference line or a bar is drawn where the legend sits inside the plot. */
    function legendCovered(): boolean {
        const m = legendSize(pxPer);
        const x1 = W - m.pad / pxPer, y1 = H - m.pad / pxPer;
        const box: PlotBox = { x0: x1 - m.boxW / pxPer, x1, y0: y1 - m.boxH / pxPer, y1 };
        for (const sr of series) {
            let ph = NaN, pv = NaN;
            for (let i = 0; i < sr.n; i++) {
                const [h, v] = toPlane(sr.px[i]!, sr.py[i]!);
                if (sr.kind === 'points') { if (segmentHitsBox(h, v, h, v, box)) return true; }
                else if (segmentHitsBox(ph, pv, h, v, box)) return true;
                ph = h; pv = v;
            }
        }
        for (const l of hlines) {
            const v = toPlane(0, l.y)[1];
            if (Number.isFinite(v) && v >= box.y0 && v <= box.y1) return true;
        }
        for (const set of intervalSets) {
            for (const b of set.bars) {
                const [h0, v0] = toPlane(Math.min(b.s, b.e), b.lane - set.thickness / 2), [h1, v1] = toPlane(Math.max(b.s, b.e), b.lane + set.thickness / 2);
                if ([h0, v0, h1, v1].every(Number.isFinite) && h0 <= box.x1 && h1 >= box.x0 && v0 <= box.y1 && v1 >= box.y0) return true;
            }
        }
        return false;
    }

    function paintPaper(tSec: number) {
        if (!ctx || !tex) return;
        lastT = tSec;
        // Staying outside once moved keeps the legend from jumping back and forth as a slider or a run moves the drawing.
        readLegend();
        if (legendRows.length && !legendOutside && legendCovered()) legendOutside = true;
        const xt = niceTicks(xDom[0], xDom[1], xTickCount);
        const yt = niceTicks(yDom[0], yDom[1], yTickCount);
        const xLabels = xt.ticks.map((v, k) =>
            xLabelList ? staticTickLabel(xLabelList, k) : tickText(xLabelFn, v, xt.step, tSec));
        const yLabels = yt.ticks.map((v, k) =>
            yLabelList ? staticTickLabel(yLabelList, k) : tickText(yLabelFn, v, yt.step, tSec));
        // Point labels live on the paper, so their positions and text join the
        // cache key. Half-pixel quantisation avoids repainting for motion too
        // small to be visible while sliders still feel immediate.
        const pointLabelKey = series.filter(s => s.kind === 'points' && s.pointLabelSrc).map(s =>
            s.pointLabels.map((label, i) => {
                const [h, v] = toPlane(s.px[i]!, s.py[i]!);
                return `${label}\u0001${Math.round(h * pxPer * 2)}\u0001${Math.round(v * pxPer * 2)}`;
            }).join('\u0002')
        ).join('\u0003');
        // A right axis contributes both its domain and its rendered tick text.
        // The domain alone is not enough: a labelExpr reading a slider can
        // change every label while the numeric domain holds still, and the
        // paper would never repaint. Computed here, before the guard, and
        // reused by the draw loop rather than evaluated a second time.
        const rightTicks = rightAxes.map(a => {
            const [lo, hi] = a.dom;
            if (!Number.isFinite(lo) || !Number.isFinite(hi) || lo === hi) return null;
            const t = niceTicks(Math.min(lo, hi), Math.max(lo, hi), a.ticks);
            return { ticks: t.ticks, labels: t.ticks.map(v => tickText(a.labelFn, v, t.step, tSec)) };
        });
        const barLabelKey = intervalSets.filter(v => v.labelSrc).map(v => v.bars.map(b => `${b.text}\u0001${b.s}\u0001${b.e}\u0001${b.lane}`).join('\u0002')).join('\u0003');
        const key = JSON.stringify([xDom, yDom, xLabels, yLabels,
                                    rightAxes.map(a => a.dom),
                                    rightTicks.map(t => t && t.labels),
                                    pointLabelKey, barLabelKey, legendOutside, legendRows.map(r => r.label)]);
        if (key === paperKey) return;
        paperKey = key;

        const cw = canvas.width, ch = canvas.height;
        ctx.clearRect(0, 0, cw, ch);
        // plot rect in canvas pixels (canvas y runs down)
        const X = (h: number) => (mL + h) * pxPer;
        const Y = (v: number) => ch - (mB + v) * pxPer;
        // a faint sheet behind the plot area so the series read against any background
        ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.fillRect(X(0), Y(H), W * pxPer, H * pxPer);
        // grid
        if (showGrid) {
            ctx.strokeStyle = css(inkRgb, 0.14);
            ctx.lineWidth = Math.max(1, pxPer * 0.012);
            for (const v of xt.ticks) { const [h] = toPlane(v, 0); if (h < -1e-6 || h > W + 1e-6) continue; ctx.beginPath(); ctx.moveTo(X(h), Y(0)); ctx.lineTo(X(h), Y(H)); ctx.stroke(); }
            for (const v of yt.ticks) { const [, vv] = toPlane(0, v); if (vv < -1e-6 || vv > H + 1e-6) continue; ctx.beginPath(); ctx.moveTo(X(0), Y(vv)); ctx.lineTo(X(W), Y(vv)); ctx.stroke(); }
        }
        // zero lines, a shade stronger, when zero is inside a domain
        ctx.strokeStyle = css(inkRgb, 0.35);
        ctx.lineWidth = Math.max(1, pxPer * 0.02);
        if (yDom[0] < 0 && yDom[1] > 0) { const [, v0] = toPlane(0, 0); ctx.beginPath(); ctx.moveTo(X(0), Y(v0)); ctx.lineTo(X(W), Y(v0)); ctx.stroke(); }
        if (xDom[0] < 0 && xDom[1] > 0) { const [h0] = toPlane(0, 0); ctx.beginPath(); ctx.moveTo(X(h0), Y(0)); ctx.lineTo(X(h0), Y(H)); ctx.stroke(); }
        // axes
        ctx.strokeStyle = css(xColor, 0.9);
        ctx.lineWidth = Math.max(1, pxPer * 0.03);
        ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(W), Y(0)); ctx.stroke();
        ctx.strokeStyle = css(yColor, 0.9);
        ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(0), Y(H)); ctx.stroke();
        // tick marks and labels
        const tickLen = pxPer * 0.12;
        ctx.fillStyle = css(xColor); ctx.strokeStyle = css(xColor, 0.9);
        let xLabelH = 0;   // tallest tick label, so the title sits right under the numbers
        xt.ticks.forEach((v, k) => {
            const [h] = toPlane(v, 0); if (h < -1e-6 || h > W + 1e-6) return;
            ctx.beginPath(); ctx.moveTo(X(h), Y(0)); ctx.lineTo(X(h), Y(0) + tickLen); ctx.stroke();
            const txt = xLabels[k] || '';
            if (!txt) return;
            const fontPx = fitLatexPx(txt, pxPer * 0.9, pxPer * 0.42);
            xLabelH = Math.max(xLabelH, measureLatex(txt).h * fontPx / 100);
            drawLatex(ctx, txt, X(h), Y(0) + tickLen + pxPer * 0.06, { fontPx, color: css(xColor), align: 'center', vAlign: 'top' });
        });
        ctx.fillStyle = css(yColor); ctx.strokeStyle = css(yColor, 0.9);
        let yLabelW = 0;   // widest tick label, so the title sits right beside the numbers
        yt.ticks.forEach((v, k) => {
            const [, vv] = toPlane(0, v); if (vv < -1e-6 || vv > H + 1e-6) return;
            ctx.beginPath(); ctx.moveTo(X(0), Y(vv)); ctx.lineTo(X(0) - tickLen, Y(vv)); ctx.stroke();
            const txt = yLabels[k] || '';
            if (!txt) return;
            const fontPx = fitLatexPx(txt, pxPer * 0.85, pxPer * 0.42);
            yLabelW = Math.max(yLabelW, measureLatex(txt).w * fontPx / 100);
            drawLatex(ctx, txt, X(0) - tickLen - pxPer * 0.06, Y(vv), { fontPx, color: css(yColor), align: 'right', vAlign: 'middle' });
        });
        // titles
        if (xTitle) {
            // Just below the tick labels, the same clearance the y title keeps
            // from its numbers, instead of a fixed drop that gapes on a small chart.
            const top = Y(0) + tickLen + pxPer * 0.06 + xLabelH + pxPer * 0.1;
            drawLatex(ctx, xTitle, X(W / 2), top, { fontPx: fitLatexPx(xTitle, W * pxPer, pxPer * 0.5), color: css(xColor), vAlign: 'top' });
        }
        if (yTitle) {
            const fontPx = fitLatexPx(yTitle, H * pxPer, pxPer * 0.5);
            const titleH = measureLatex(yTitle).h * fontPx / 100;
            const cx = Math.max(titleH / 2, X(0) - tickLen - pxPer * 0.16 - yLabelW - titleH / 2);
            drawLatex(ctx, yTitle, cx, Y(H / 2), { fontPx, color: css(yColor), rotate: -Math.PI / 2 });
        }
        // Right-hand axes, stacked outward from the plot edge. Each picks its
        // own round ticks in its own domain, so the numbers are readable
        // rather than being whatever the primary scale's rows happen to hit.
        let rightPen = X(W);
        rightAxes.forEach((a, ri) => {
            const pre = rightTicks[ri];
            if (!pre) return;   // no usable domain: the axis is skipped entirely
            ctx.fillStyle = css(a.color); ctx.strokeStyle = css(a.color, 0.9);
            ctx.beginPath(); ctx.moveTo(rightPen, Y(0)); ctx.lineTo(rightPen, Y(H)); ctx.stroke();
            let wLab = 0;
            pre.ticks.forEach((v, ti) => {
                const vv = toPlaneYOn(v, a);
                if (vv < -1e-6 || vv > H + 1e-6) return;
                ctx.beginPath(); ctx.moveTo(rightPen, Y(vv)); ctx.lineTo(rightPen + tickLen, Y(vv)); ctx.stroke();
                const txt = pre.labels[ti] || '';
                if (!txt) return;
                const fontPx = fitLatexPx(txt, pxPer * 0.85, pxPer * 0.42);
                wLab = Math.max(wLab, measureLatex(txt).w * fontPx / 100);
                drawLatex(ctx, txt, rightPen + tickLen + pxPer * 0.06, Y(vv),
                          { fontPx, color: css(a.color), align: 'left', vAlign: 'middle' });
            });
            rightPen += tickLen + pxPer * 0.06 + wLab;
            if (a.title) {
                const fontPx = fitLatexPx(a.title, H * pxPer, pxPer * 0.5);
                const titleH = measureLatex(a.title).h * fontPx / 100;
                rightPen += pxPer * 0.1 + titleH / 2;
                // Mirrored from the left title so the text runs up the page on
                // both sides rather than upside down on one.
                drawLatex(ctx, a.title, rightPen, Y(H / 2),
                          { fontPx, color: css(a.color), rotate: -Math.PI / 2 });
                rightPen += titleH / 2;
            }
            rightPen += pxPer * 0.12;
        });
        // Point labels are drawn into the same tilted paper as the axes. Try
        // the eight neighbouring positions and avoid labels already placed,
        // which keeps small scatter plots legible when several dots cluster.
        // Cell size is the gap-inflated label height, so a box spans a
        // couple of cells and a test reads a couple more.
        const occupancy = makeLabelOccupancy(pxPer * 0.5);
        const plot = { left: X(0), right: X(W), top: Y(H), bottom: Y(0) };
        // The labelled dots themselves are taken first, so no label is placed over another series' dot.
        for (const sr of series) {
            if (sr.kind !== 'points' || !sr.pointLabelSrc) continue;
            sr.pointLabels.forEach((txt, i) => {
                const x = sr.px[i]!, y = sr.py[i]!;
                if (!txt || !Number.isFinite(x) || !Number.isFinite(y) || x < xDom[0] || x > xDom[1] || y < yDom[0] || y > yDom[1]) return;
                const [h, v] = toPlane(x, y), r = Math.max(2, pxPer * 0.05);
                occupancy.add({ left: X(h) - r, top: Y(v) - r, right: X(h) + r, bottom: Y(v) + r });
            });
        }
        for (const sr of series) {
            if (sr.kind !== 'points' || !sr.pointLabelSrc) continue;
            sr.pointLabels.forEach((txt, i) => {
                const x = sr.px[i]!, y = sr.py[i]!;
                if (!txt || !Number.isFinite(x) || !Number.isFinite(y)
                    || x < xDom[0] || x > xDom[1] || y < yDom[0] || y > yDom[1]) return;
                const [h, v] = toPlane(x, y);
                // Point IDs are short mathematical labels. Giving them the
                // same cramped height as a long tick string shrinks KaTeX's
                // subscript layout until it looks broken on the 3D plane.
                // Use the axis-title scale, still fitting unusually long text: a label that is a phrase, not
                // an ID, asks for more room with pointLabelWidth.
                const fontPx = Math.min(pxPer * 0.34, fitLatexPx(txt, pxPer * sr.pointLabelWidth, pxPer * 0.7));
                const measured = measureLatex(txt);
                const tw = measured.w * fontPx / 100, th = measured.h * fontPx / 100;
                const px = X(h), py = Y(v), gap = Math.max(5, pxPer * 0.09);
                // The nearest clear place, from the eight around the point out to rings further off. This runs only when
                // the paper is repainted (a label's text or a point moved), never on a frame where nothing changed.
                const chosen = chooseLabelPlacement(labelCandidates(px, py, tw, th, gap), tw, th, plot, i, occupancy, 8);
                occupancy.add({ left: chosen.left, top: chosen.top, right: chosen.left + tw, bottom: chosen.top + th });
                if (chosen.far) {
                    // A label moved off its point keeps a faint line back to it, from the box's nearest edge.
                    const ex = Math.min(Math.max(px, chosen.left), chosen.left + tw), ey = Math.min(Math.max(py, chosen.top), chosen.top + th);
                    ctx.strokeStyle = css(sr.color, 0.55);
                    ctx.lineWidth = Math.max(1, pxPer * 0.015);
                    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(ex, ey); ctx.stroke();
                }
                drawLatex(ctx, txt, chosen.left, chosen.top, {
                    fontPx, color: css(sr.color), align: 'left', vAlign: 'top',
                });
            });
        }
        // Bar labels: centred inside each bar on the ink sheet above the bars, in dark or light ink as the bar is light or dark.
        if (ink) {
            ink.ctx.clearRect(0, 0, cw, ch);
            for (const v of intervalSets) {
                for (const b of v.bars) {
                    if (!b.text || b.e < xDom[0] || b.s > xDom[1]) continue;
                    const [h0] = toPlane(Math.max(b.s, xDom[0]), 0), [h1] = toPlane(Math.min(b.e, xDom[1]), 0);
                    const [, mid] = toPlane(0, b.lane), [, v0] = toPlane(0, b.lane - v.thickness / 2), [, v1] = toPlane(0, b.lane + v.thickness / 2);
                    if (mid < 0 || mid > H) continue;
                    const widthPx = (h1 - h0) * pxPer, heightPx = (v1 - v0) * pxPer;
                    const fontPx = Math.min(pxPer * 0.3, heightPx * 0.72, fitLatexPx(b.text, widthPx * 0.9, pxPer * 0.3));
                    if (fontPx < 6) continue;   // a bar too small to hold readable text stays plain
                    drawLatex(ink.ctx, b.text, X((h0 + h1) / 2), Y(mid), { fontPx, color: barInk(b.hl ? HIGHLIGHT : v.color, v.opacity, inkRgb), align: 'center', vAlign: 'middle' });
                }
            }
            ink.tex.needsUpdate = true;
        }
        // Series legend, on the paper: a swatch (dot or dash) beside each labelled series, drawn with no backing.
        // Inside the plot, top-right, while nothing is drawn there; beside the plot once something is. A chart
        // whose series carry no labels gets none, so a single-series chart stays as clean as before.
        if (legendRows.length) {
            const { fontPx, rowH, pad, swatchW, gap, boxW } = legendSize(pxPer);
            const bx = legendOutside ? X(W) + mR * pxPer : X(W) - pad - boxW, by = Y(H) + (legendOutside ? 0 : pad);
            legendRows.forEach((sr, k) => {
                const cy = by + pad + rowH * (k + 0.5);
                const sx = bx + pad;
                ctx.fillStyle = css(sr.color); ctx.strokeStyle = css(sr.color);
                if (sr.swatch === 'points') {
                    ctx.beginPath(); ctx.arc(sx + swatchW / 2, cy, fontPx * 0.2, 0, Math.PI * 2); ctx.fill();
                } else if (sr.swatch === 'bar') {
                    ctx.fillRect(sx, cy - fontPx * 0.22, swatchW, fontPx * 0.44);
                } else {
                    ctx.lineWidth = Math.max(1.5, fontPx * 0.12);
                    ctx.beginPath(); ctx.moveTo(sx, cy); ctx.lineTo(sx + swatchW, cy); ctx.stroke();
                }
                drawLatex(ctx, sr.label, sx + swatchW + gap, cy, { fontPx, color: css(inkRgb), align: 'left', vAlign: 'middle' });
            });
        }
        tex.needsUpdate = true;
    }
    try { paintPaper(0); } catch (err) { console.warn('chart paper error:', err); }

    /** Push the current samples into the lines and bands. */
    function place() {
        for (const s of series) if (s.data) s.data.set('data', seriesPoints(s));
        for (const l of hlines) if (l.data && l.node) {
            const ok = Number.isFinite(l.y);
            l.node.set('visible', ok);
            if (ok) { const [, v] = toPlane(0, l.y); l.data.set('data', [at(0, v, lift * 2), at(W, v, lift * 2)]); }
        }
        for (const b of bands) placeBand(b);
        for (const v of intervalSets) placeIntervals(v);
    }

    // What the presenter can point at: each bar, and each point of a series with few enough to name, read from
    // the current samples and domains, so a bar that moves or grows is found where it is drawn now.
    const num = (x: number) => String(Math.round(x * 1000) / 1000);
    const marks = (): ChartMark[] => {
        const out: ChartMark[] = [];
        const clip = (x: number, hi: number) => Math.max(0, Math.min(hi, x));
        intervalSets.forEach((v, k) => v.bars.forEach(b => {
            const [h0] = toPlane(b.s, 0), [h1] = toPlane(b.e, 0);
            const [, v0] = toPlane(0, b.lane - v.thickness / 2), [, v1] = toPlane(0, b.lane + v.thickness / 2);
            if (h1 < 0 || h0 > W || v1 < 0 || v0 > H) return;
            const lane = yLabelFn ? tickText(yLabelFn, b.lane, 1, lastT) : '';
            out.push({about: `bar${b.text ? ` "${b.text}"` : ''} [${num(b.s)}, ${num(b.e)}] of ${v.label ?? `interval set ${k}`}, `
                + `lane ${lane ? `"${lane}"` : num(b.lane)}${b.hl ? ' (highlighted)' : ''}`,
                corners: [at(clip(h0, W), clip(v0, H)), at(clip(h1, W), clip(v0, H)), at(clip(h1, W), clip(v1, H)), at(clip(h0, W), clip(v1, H))].map(dataToWorld)});
        }));
        const r = Math.min(W, H) * 0.03;
        series.forEach((s, k) => {
            if (s.n > MAX_NAMED_POINTS) return;
            for (let i = 0; i < s.n; i++) {
                const x = s.px[i]!, y = s.py[i]!;
                if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
                const [h, v] = toPlane(x, y);
                if (h < 0 || h > W || v < 0 || v > H) continue;
                out.push({about: `point (${num(x)}, ${num(y)}) of ${s.label ?? `series ${k}`}${s.pointLabels[i] ? `: ${s.pointLabels[i]}` : ''}`,
                    corners: [at(h - r, v - r), at(h + r, v - r), at(h + r, v + r), at(h - r, v + r)].map(dataToWorld)});
            }
        });
        return out;
    };
    // Asked later, outside the render: inside a system block the chart still sits in the block's own frame.
    const frame = currentDataOffset();
    if (paperMesh) paperMesh.userData.chartMarks = () => withDataOffset(frame, marks);

    const animState = { stopped: false };
    const legendLabel = el.label || (series.length === 1 && seriesSpecs[0] && typeof seriesSpecs[0].label === 'string' ? seriesSpecs[0].label : undefined);
    if (!live) {
        return { type: 'chart', color: baseColor, label: legendLabel };
    }

    const exprStrings = [
        ...series.flatMap(s => [s.xSrc, s.ySrc, s.pointLabelSrc]),
        ...hlines.map(l => l.src),
        ...bands.flatMap(b => [b.loSrc, b.hiSrc]),
        ...intervalSets.flatMap(v => [v.countSrc, v.startSrc, v.endSrc, v.laneSrc, v.hlSrc, v.labelSrc]),
        ...rightAxes.flatMap(a => [a.src, a.labelSrc]),
        xLabelSrc, yLabelSrc,
    ].filter((x): x is string => !!x);
    let compiledUnderTrust = chartState._sceneJsTrustState;
    const fns = () => [
        ...series.flatMap(s => [s.xFn?.fn, s.yFn?.fn, s.pointLabelFn?.fn]),
        ...hlines.map(l => l.fn?.fn), ...bands.flatMap(b => [b.loFn?.fn, b.hiFn?.fn]),
        ...intervalSets.flatMap(v => [v.countFn?.fn, v.startFn?.fn, v.endFn?.fn, v.laneFn?.fn, v.hlFn?.fn, v.labelFn?.fn]),
        ...rightAxes.flatMap(a => [a.fn?.fn, a.labelFn?.fn]),
        xLabelFn?.fn, yLabelFn?.fn,
    ].filter((x): x is CompiledExpr => !!x);
    let lastInputs: string | null = null, lastSampled = -Infinity;
    let updateInputs: () => string | null = () => null;
    const entry: ChartAnimExprEntry = {
        exprStrings, animState, compiledFns: fns(),
        _rebuildFn() {
            if (chartState._sceneJsTrustState === compiledUnderTrust) return;
            compiledUnderTrust = chartState._sceneJsTrustState;
            series.forEach((s, k) => {
                if (s.ySrc) s.yFn = compileOpt(s.ySrc, `series[${k}].yExpr`);
                if (s.xSrc) s.xFn = compileOpt(s.xSrc, `series[${k}].xExpr`);
                if (s.pointLabelSrc) {
                    s.pointLabelFn = compileOpt(s.pointLabelSrc, `series[${k}].pointLabelExpr`);
                    // A refused expression must not keep displaying what it
                    // produced while it was trusted: the sampler only writes
                    // these while pointLabelFn exists, so nothing else would
                    // ever clear them.
                    if (!s.pointLabelFn) s.pointLabels.fill('');
                }
            });
            hlines.forEach((l, k) => { if (l.src) l.fn = compileOpt(l.src, `hlines[${k}].yExpr`); });
            bands.forEach((b, k) => {
                if (b.loSrc) b.loFn = compileOpt(b.loSrc, `bands[${k}].loExpr`);
                if (b.hiSrc) b.hiFn = compileOpt(b.hiSrc, `bands[${k}].hiExpr`);
            });
            intervalSets.forEach((v, k) => {
                v.countFn = compileOpt(v.countSrc, `intervals[${k}].countExpr`); v.startFn = compileOpt(v.startSrc, `intervals[${k}].startExpr`);
                v.endFn = compileOpt(v.endSrc, `intervals[${k}].endExpr`); v.laneFn = compileOpt(v.laneSrc, `intervals[${k}].laneExpr`);
                v.hlFn = compileOpt(v.hlSrc, `intervals[${k}].highlightExpr`); v.labelFn = compileOpt(v.labelSrc, `intervals[${k}].labelExpr`);
            });
            if (xLabelSrc) xLabelFn = compileOpt(xLabelSrc, 'axes[0].labelExpr');
            if (yLabelSrc) yLabelFn = compileOpt(yLabelSrc, 'axes[1].labelExpr');
            rightAxes.forEach((a, k) => {
                a.fn = compileOpt(a.src, `rightAxes[${k}].fromPrimaryExpr`);
                if (a.labelSrc) a.labelFn = compileOpt(a.labelSrc, `rightAxes[${k}].labelExpr`);
                // Both directions matter. Granting trust must bring a retired
                // axis back, and REVOKING it must retire one that was drawing
                // from native JS -- so the domain is cleared and only a
                // successful re-evaluation restores it.
                if (!a.fn) { a.dom[0] = NaN; a.dom[1] = NaN; }
            });
            paperKey = '';   // tick labels may have changed with the recompile
            lastInputs = null;   // and so may every sample
            entry.compiledFns = fns();
        },
    };
    chartState.activeAnimExprs.push(entry);

    const startTime = chartState.sceneStartTime;
    // A chart is a picture of the sliders (the frame of a run among them). Sampled on every animation frame, a
    // chart of many samples whose expressions look up lesson data costs enough to slow the whole page, so it is
    // sampled again only when a slider has moved, unless an expression reads the clock: then every frame differs.
    const timed = chartReadsClock([...exprStrings, ...[...series, ...intervalSets].map(o => o.legendFn?.src ?? '')]);
    updateInputs = () => timed ? null : sliderInputsKey(state.sceneSliders as Record<string, { value?: unknown; values?: unknown } | undefined>);
    chartState.activeAnimUpdaters.push({
        animState,
        updateFrame(nowMs) {
            const tSec = (nowMs - startTime) / 1000;
            const inputs = updateInputs();
            // Unchanged sliders: nothing to redraw. Every two seconds it is sampled anyway, so a chart whose data
            // changed some other way (a domain function with state of its own) still catches up.
            if (inputs !== null && inputs === lastInputs && nowMs - lastSampled < 2000) return;
            lastInputs = inputs;lastSampled = nowMs;
            try {
                sample(tSec);
                place();
                paintPaper(tSec);
            } catch (_err) { /* keep the last frame */ }
        },
    });

    return { type: 'chart', color: baseColor, label: legendLabel, _animState: animState, _animExprEntry: entry };
}
