/**
 * D3SemanticGraphRenderer — renders a semantic graph model directly with D3.
 *
 * Consumes the flat {nodes, edges} semantic graph model and uses dagre for
 * DAG layout (shared nodes appear once with multiple edges). Renders with
 * D3 keyed joins (enter/update/exit), supporting collapse/expand, KaTeX
 * labels via foreignObject, and edge-semantic coloring.
 *
 * This renderer does NOT touch the Mermaid path — it exists as an alternative.
 */

import { makeAiAskButton } from '/labels.js';
import { resolveTermId } from '/graph-panel/term-resolve.js';
import type * as D3 from 'd3';
import type { Edge as GraphEdge, Node as GraphNode, SemanticGraph } from '/types/semantic-graph.js';

// d3 and dagre are CDN globals here — d3 arrives through a dynamic `import()`
// of jsdelivr's `+esm` build, dagre through an injected <script> that defines
// `window.dagre`. Neither is bundled; the npm packages are dev-only type
// sources, pinned to the exact versions the two CDN URLs below name.
type D3Module = typeof import('d3');
type DagreModule = typeof import('@dagrejs/dagre');

/**
 * A d3 selection, with all four generics left open.
 *
 * d3 rebinds every one of `Selection<GElement, Datum, PElement, PDatum>` on
 * essentially every chained call (`.append` changes GElement, `.data` changes
 * Datum, `.selectAll` moves the old element into PElement), so spelling them
 * out on the ~60 chains in this file would document d3's API rather than this
 * renderer. The datum types that DO matter are named where they enter — on the
 * `selectAll<Element, Datum>` calls that start each keyed join, and on the
 * method signatures below — so the join callbacks are still checked.
 */
type D3Sel = D3.Selection<any, any, any, any>;   // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * A d3 transition, generics left open for the same reason as `D3Sel` — plus
 * one of d3's own: `selection.transition(t)` declares its parameter as
 * `Transition<BaseType, …>`, and `BaseType` includes `null`, so a transition
 * typed to a concrete element is NOT assignable to it. Open generics are the
 * only shape that threads a shared transition through every keyed join here.
 */
type D3Transition = D3.Transition<any, any, any, any>;   // eslint-disable-line @typescript-eslint/no-explicit-any

/** The `semantic` tag of an edge, once inferred (never absent at render time). */
type EdgeSemantic = NonNullable<GraphEdge['semantic']>;

/**
 * A semantic-graph node plus the layout-time facts `_layoutGraph` derives from
 * the edge list and folds into each node's copy. The underscore-prefixed
 * fields exist only between `_layoutGraph` and the draw pass — they are not
 * part of schemas/semantic-graph.schema.json.
 */
export interface RenderNode extends GraphNode {
    _collapsed?: boolean;
    _childIds?: string[];
    _hasConditionEdge?: boolean;
    _hasAssertionEdge?: boolean;
    _hasDifferentialChild?: boolean;
    _lowerBoundLabel?: string;
    _upperBoundLabel?: string;
    /**
     * Also not in the schema: an evaluable mathjs script attached by the
     * expression-analysis backend / the report generator. This module only
     * tests it for presence (it decides whether to draw the chart button);
     * graph-panel/sg-chart-script.js is what reads inside it.
     */
    chartScript?: unknown;
}

/**
 * The label helpers are also called with a PARTIAL node — graph-panel.ts hands
 * them the field subset it copied out of the graph — so they take the loosest
 * shape any caller supplies rather than a full node.
 */
export type LabelNode = Partial<RenderNode>;

/** One dagre-laid-out node. NOTE: dagre nests the graph node under `data`. */
interface LayoutNode {
    data: RenderNode;
    x: number;
    y: number;
}

/** One laid-out edge, resolved to the wrapper objects at both ends. */
interface LayoutLink {
    source: LayoutNode;
    target: LayoutNode;
    id: string;
    semantic: EdgeSemantic;
    role: NonNullable<GraphEdge['role']> | null;
}

/** A point in graph (pre-zoom) coordinates. */
interface Point {
    x: number;
    y: number;
}

/**
 * The node outline `_boundaryPoint` / `_chevronAnchor` trace against. This is a
 * UNION, not a normalised box: boxy shapes carry half-extents, radial ones a
 * single radius.
 */
type NodeShape =
    | { type: 'circle'; r: number }
    | { type: 'diamond'; r: number }
    | { type: 'polygon'; r: number }
    | { type: 'rect'; hw: number; hh: number }
    | { type: 'stadium'; hw: number; hh: number };

/** One entry of a theme's `nodeStyles` — see schemas/semantic-graph-theme.schema.json. */
interface GraphNodeStyle {
    shape?: string;
    fill?: string;
    stroke?: string;
    color?: string;
    strokeWidth?: number;
    fontSize?: number;
}

/**
 * The built-in per-type style tables. `scalar` is named as a required key
 * because `_nodeStyle` falls back to it when the node type has no entry, so it
 * must not read as possibly-undefined under `noUncheckedIndexedAccess`.
 */
interface NodeStyleTable {
    scalar: GraphNodeStyle;
    [nodeType: string]: GraphNodeStyle | undefined;
}

/** The semantic categories `operatorKind` sorts operator/relation/function nodes into. */
type OperatorKind =
    | 'arithmetic' | 'function' | 'comparison'
    | 'logical' | 'set' | 'aggregate' | 'quantum';

/** One entry of a theme's `edgeStyles`, or its single `edgeStyle` default.
 *  Exported so src/graph-view.ts's legend renderer describes the same shape
 *  rather than keeping a second copy of it. */
export interface GraphEdgeStyle {
    stroke?: string;
    strokeWidth?: number;
    arrow?: string;
}

/**
 * A graph theme as this renderer reads one (`/api/graph/theme/<name>`).
 *
 * `nodeStyles` is keyed more loosely here than the schema declares: the schema
 * lists only node TYPES, while `_nodeStyle` also looks up an op name and an
 * operator KIND so a theme can tint `multiply` or `aggregate` specifically.
 */
interface GraphTheme {
    mode?: string;
    paintBySemantic?: boolean;
    nodeStyles?: Record<string, GraphNodeStyle | undefined>;
    edgeStyles?: Record<string, GraphEdgeStyle | undefined>;
    edgeStyle?: GraphEdgeStyle;
}

/** Options accepted by the renderer's constructor. */
export interface D3SemanticGraphOptions {
    katex?: typeof katex;
    direction?: 'top-down' | 'left-right' | 'right-left' | 'bottom-up';
    labels?: 'minimal' | 'description' | 'full';
    theme?: string;
    onNodeClick?: ((nodeId: string, node: RenderNode, selected: Set<string>, multiSelect: boolean) => void) | null;
    onNodeHover?: ((nodeId: string | null, node: RenderNode | null, nodeEl: SVGGElement | null) => void) | null;
    onBackgroundClick?: (() => void) | null;
    onZoomChange?: ((percent: number) => void) | null;
    onTransformChange?: ((transform: D3.ZoomTransform) => void) | null;
    onChartClick?: ((nodeId: string, node: RenderNode, btnEl: SVGGElement) => void) | null;
    onFaClick?: ((nodeId: string, node: RenderNode, btnEl: SVGGElement) => void) | null;
}

/** The modifier-key surface `_handleNodeClick` reads off a click. */
interface NodeClickModifiers {
    metaKey: boolean;
    ctrlKey: boolean;
}

/** A saved renderer state, as produced by `saveState`. */
export interface D3SemanticGraphState {
    collapsed: Set<string>;
    activeNodeId: string | null;
    selectedNodeIds: Set<string>;
    positionById: Map<string, Point>;
    zoomTransform: D3.ZoomTransform | null;
}

const D3_CDN_URL = 'https://cdn.jsdelivr.net/npm/d3@7/+esm';
const DAGRE_CDN_URL = 'https://cdn.jsdelivr.net/npm/@dagrejs/dagre@1.1.4/dist/dagre.min.js';

// Node buttons (chevron, chart, function analysis) are UI chrome, not chart
// content: they hold a constant on-screen size at every zoom level, matching
// the ~19px HTML ask-AI button, so they stay clickable when zoomed out.
const UI_BTN_SIZE = 18;
const UI_BTN_GAP = 4;
const UI_BTN_MAX_SCALE = 6;

const SUPERSCRIPT_MAP: Record<string, string | undefined> = {
    '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
    '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
    '+': '⁺', '-': '⁻', '−': '⁻', 'n': 'ⁿ', 'i': 'ⁱ',
};
function toSuperscript(s: string | number): string {
    return String(s).split('').map(c => SUPERSCRIPT_MAP[c] || c).join('');
}

let _d3: D3Module | null = null;
let _d3LoadPromise: Promise<D3Module> | null = null;

function loadD3(): Promise<D3Module> {
    if (_d3) return Promise.resolve(_d3);
    if (_d3LoadPromise) return _d3LoadPromise;
    // The specifier is a variable, so TypeScript cannot resolve the module and
    // types the import as `any`; the URL pins d3 v7, which is what @types/d3
    // describes.
    _d3LoadPromise = (import(D3_CDN_URL) as Promise<D3Module>).then(mod => {
        _d3 = mod;
        return mod;
    });
    _d3LoadPromise.catch(() => { _d3LoadPromise = null; });
    return _d3LoadPromise;
}

let _dagre: DagreModule | null = null;
let _dagreLoadPromise: Promise<DagreModule> | null = null;

function loadDagre(): Promise<DagreModule> {
    if (_dagre) return Promise.resolve(_dagre);
    if (_dagreLoadPromise) return _dagreLoadPromise;
    _dagreLoadPromise = new Promise<DagreModule>((resolve, reject) => {
        if (typeof window !== 'undefined' && window.dagre) {
            _dagre = window.dagre;
            // Non-null: assigned from the truthy window.dagre on the line above
            // (TypeScript drops the narrowing for a module-level `let` that
            // other closures in this file also assign).
            resolve(_dagre!);
            return;
        }
        const script = document.createElement('script');
        script.src = DAGRE_CDN_URL;
        // Non-null: the CDN bundle defines window.dagre by the time onload
        // fires — the untyped original resolved with whatever was there.
        script.onload = () => { _dagre = window.dagre!; resolve(_dagre!); };
        script.onerror = reject;
        document.head.appendChild(script);
    });
    _dagreLoadPromise.catch(() => { _dagreLoadPromise = null; });
    return _dagreLoadPromise;
}

// Default edge styles (fallback when theme has no edgeStyles)
const DEFAULT_EDGE_COLORS: Record<EdgeSemantic, string> = {
    direct: '#e74c3c',
    inverse: '#5b8fc7',
    neutral: '#7e8aa3',
};

const EDGE_SEMANTIC_LABELS: ReadonlyArray<readonly [EdgeSemantic, string]> = [
    ['direct',  'Proportional'],
    ['inverse', 'Inversely proportional'],
    ['neutral', 'Structural'],
];

const DEFAULT_EDGE_WIDTHS: Record<EdgeSemantic, number> = {
    direct: 2.5,
    inverse: 1.8,
    neutral: 1.4,
};

// Default node styles (fallback when theme has no nodeStyles).
// Color families:
//   green  — data (scalar / vector / constant / number / expression / text)
//   blue   — computation (operator / function)
//   purple — statements (relation)
//   brown  — meta (annotation)
//
// Per-op variants (``sin`` vs ``cos``, ``inner_product`` vs ``+``,
// etc.) are not styled here — they all inherit their type's colour.
// Themes that want per-op distinction should add op-keyed entries to
// their own ``nodeStyles`` block; those theme overrides take priority
// in ``_nodeStyle``.  This keeps the default palette taxonomy-driven
// (operator vs function vs data) and avoids singling out individual
// ops in the built-in defaults.
const DEFAULT_NODE_STYLES: NodeStyleTable = {
    scalar:   { fill: '#1b3a1e', stroke: '#66bb6a', color: '#c8e6c9' },
    vector:   { fill: '#1b3a1e', stroke: '#66bb6a', color: '#c8e6c9' },
    constant: { fill: '#1b3a1e', stroke: '#66bb6a', color: '#c8e6c9' },
    number:   { fill: '#1b3a1e', stroke: '#66bb6a', color: '#c8e6c9' },
    relation: { fill: '#2e1b33', stroke: '#ab47bc', color: '#e1bee7' },
    expression: { fill: '#1b3a1e', stroke: '#66bb6a', color: '#c8e6c9' },
    text:       { fill: '#1b3a1e', stroke: '#66bb6a', color: '#c8e6c9' },
    annotation: { fill: '#2a2518', stroke: '#8d6e63', color: '#d7ccc8' },
};

// Light-mode counterparts — same hues, light fills + dark text. Picked when
// the active theme declares ``mode: "light"`` so built-in fallbacks never
// paint dark boxes onto a light canvas.
const DEFAULT_NODE_STYLES_LIGHT: NodeStyleTable = {
    scalar:   { fill: '#e8f2e9', stroke: '#4c8a52', color: '#26492a' },
    vector:   { fill: '#e8f2e9', stroke: '#4c8a52', color: '#26492a' },
    constant: { fill: '#e8f2e9', stroke: '#4c8a52', color: '#26492a' },
    number:   { fill: '#e8f2e9', stroke: '#4c8a52', color: '#26492a' },
    relation: { fill: '#f1e7f3', stroke: '#8e4a9e', color: '#4c2456' },
    expression: { fill: '#e8f2e9', stroke: '#4c8a52', color: '#26492a' },
    text:       { fill: '#e8f2e9', stroke: '#4c8a52', color: '#26492a' },
    annotation: { fill: '#f2ede6', stroke: '#7d675e', color: '#43352e' },
};

let _themeCache: Record<string, GraphTheme | undefined> = Object.create(null);

async function fetchTheme(name: string): Promise<GraphTheme | null> {
    if (_themeCache[name]) return _themeCache[name];
    try {
        const res = await fetch(`/api/graph/theme/${encodeURIComponent(name)}`);
        if (!res.ok) return null;
        const theme = await res.json();
        _themeCache[name] = theme;
        return theme;
    } catch {
        return null;
    }
}

// Infer edge semantic from graph structure when not explicitly tagged
function inferEdgeSemantic(
    edge: GraphEdge,
    nodeById: Record<string, GraphNode | undefined>,
): EdgeSemantic {
    if (edge.semantic) return edge.semantic;
    const src = nodeById[edge.from];
    const dst = nodeById[edge.to];
    if (src && src.op === 'power') {
        const raw = src.exponent;
        // `raw` is a string per the schema; parseFloat(undefined) is NaN, which
        // the Number.isFinite guard below already handles — as it did untyped.
        const n = parseFloat(raw!);
        if (Number.isFinite(n)) {
            if (n < 0) return 'inverse';
            if (Math.abs(n) > 1) return 'direct';
        } else if (typeof raw === 'string' && raw.trimStart().startsWith('-')) {
            return 'inverse';
        }
    }
    if (dst && dst.op === 'multiply') return 'direct';
    return 'neutral';
}

// No tree conversion needed — dagre handles DAG layout directly.

// ---------------------------------------------------------------------------
// Two-form display convention — mirrors ``node_short_label`` /
// ``node_long_label`` in ``scripts/latex_to_graph.py``.  Keep in sync.
//
// short (op/rel/fn):  node.latex →  glyph(op, …)  →  op  →  id
// short (data):       node.latex →  node.label    →  id
// long  (any):        node.subexpr → node.latex   →  short label
//
// Operator-glyph map mirrors ``_OPERATOR_GLYPHS`` in the Python parser.
// ---------------------------------------------------------------------------

const OPERATOR_GLYPHS: Record<string, string | undefined> = {
    equals: '=', congruent: '≡', divides: '∣', asymptotic: '∼',
    approximately: '≈', proportional: '∝', maps_to: '→',
    greater_than: '>', less_than: '<',
    greater_equal: '≥', less_equal: '≤', not_equal: '≠',
    multiply: '×', add: '+', subtract: '−',
    divide: '÷', integral: '∫', closed_integral: '∮',
    implies: '⇒', iff: '⇔',
    negation: '−', neg: '¬(·)', not: '¬', logical_not: '¬',
    forall: '∀(·)', exists: '∃(·)',
    conjunction: '∧', disjunction: '∨',
    intersection: '∩', union: '∪', set_difference: '∖',
    sum: '∑', product: '∏', limit: 'lim',
    factorial: '(·)!', sqrt: '√(·)',
    log: 'log(·)', logarithm: 'log(·)', exp: 'exp(·)',
    sin: 'sin(·)', cos: 'cos(·)', tan: 'tan(·)',
    Abs: '|·|', abs: '|·|',
    function: 'f(·)',
};

// LaTeX equivalents for operator glyphs — used when rendering operator
// labels through KaTeX (nodes without an explicit ``latex`` field).
const OPERATOR_LATEX: Record<string, string | undefined> = {
    equals: '=', congruent: '\\equiv', divides: '\\mid', asymptotic: '\\sim',
    approximately: '\\approx', proportional: '\\propto', maps_to: '\\to',
    greater_than: '>', less_than: '<',
    greater_equal: '\\geq', less_equal: '\\leq', not_equal: '\\neq',
    element_of: '\\in', not_element_of: '\\notin',
    multiply: '\\times', add: '+', subtract: '-',
    divide: '\\div', integral: '\\int', closed_integral: '\\oint',
    tends_to: '\\to',
    implies: '\\Rightarrow', iff: '\\Leftrightarrow',
    negation: '-', neg: '\\lnot(\\cdot)', not: '\\lnot', logical_not: '\\lnot',
    forall: '\\forall(\\cdot)', exists: '\\exists(\\cdot)',
    conjunction: '\\land', disjunction: '\\lor',
    intersection: '\\cap', union: '\\cup', set_difference: '\\setminus',
    sum: '\\sum', product: '\\prod', limit: '\\lim',
    factorial: '(\\cdot)!', sqrt: '\\sqrt{\\cdot}',
    log: '\\log(\\cdot)', logarithm: '\\log(\\cdot)', exp: '\\exp(\\cdot)',
    sin: '\\sin(\\cdot)', cos: '\\cos(\\cdot)', tan: '\\tan(\\cdot)',
    Abs: '\\lvert\\cdot\\rvert', abs: '\\lvert\\cdot\\rvert',
    function: 'f(\\cdot)',
};

// Typed to admit `undefined` because the label helpers accept a PARTIAL node,
// whose `type` may be absent — `has(undefined)` is false, as it was untyped.
const OP_KINDS: ReadonlySet<string | undefined> = new Set(['operator', 'relation', 'function']);

// Operator-kind classification — mirrors ``_OPERATOR_KINDS`` in
// ``scripts/latex_to_graph.py``.  Each kind gets a distinct cool-palette
// tint via ``OPERATOR_KIND_STYLES`` so different semantic categories
// read at a glance while remaining recognizably "operator family".
//   arithmetic — basic combiners (+, −, ×, ÷, ^, negate)
//   function   — named functions (sin, cos, log, exp, |·|, √, !)
//   comparison — value comparators (=, ≠, <, ≤, >, ≥)
//   logical    — proposition connectives (⇒, ⇔, ¬, ∧, ∨)
//   aggregate  — variable-binding reducers (Σ, ∏, ∫, lim, d/dx, ∂/∂x)
//   quantum    — Dirac/linalg operators (⟨·|·⟩, future outer/expect.)
// Keep in sync with _OPERATOR_KINDS in scripts/latex_to_graph.py
const OPERATOR_KINDS: Record<string, OperatorKind | undefined> = {
    add: 'arithmetic', subtract: 'arithmetic', multiply: 'arithmetic',
    divide: 'arithmetic', power: 'arithmetic', negation: 'arithmetic',
    Abs: 'function', abs: 'function', sqrt: 'function',
    factorial: 'function',
    sin: 'function', cos: 'function', tan: 'function',
    log: 'function', logarithm: 'function', exp: 'function',
    equals: 'comparison', not_equal: 'comparison',
    approximately: 'comparison', proportional: 'comparison', maps_to: 'comparison',
    greater_than: 'comparison', less_than: 'comparison',
    greater_equal: 'comparison', less_equal: 'comparison',
    element_of: 'comparison', not_element_of: 'comparison',
    implies: 'logical', iff: 'logical',
    neg: 'logical', not: 'logical', logical_not: 'logical',
    forall: 'logical', exists: 'logical',
    conjunction: 'logical', disjunction: 'logical',
    intersection: 'set', union: 'set', set_difference: 'set',
    sum: 'aggregate', product: 'aggregate',
    integral: 'aggregate', closed_integral: 'aggregate', limit: 'aggregate',
    derivative: 'aggregate', partial_derivative: 'aggregate',
    inner_product: 'quantum',
};

// Per-kind tint variants (cool-palette — distinct enough to
// glance-discriminate but unified as "operator").
const OPERATOR_KIND_STYLES: Record<OperatorKind, GraphNodeStyle> = {
    arithmetic: { fill: '#0f2540', stroke: '#42a5f5', color: '#bbdefb' },
    function:   { fill: '#0f3340', stroke: '#29b6f6', color: '#b3e5fc' },
    comparison: { fill: '#1a2240', stroke: '#7e57c2', color: '#d1c4e9' },
    logical:    { fill: '#0f2a30', stroke: '#26c6da', color: '#b2ebf2' },
    set:        { fill: '#1a2a20', stroke: '#66bb6a', color: '#c8e6c9' },
    aggregate:  { fill: '#1d2540', stroke: '#5c6bc0', color: '#c5cae9' },
    quantum:    { fill: '#2d1530', stroke: '#ab47bc', color: '#e1bee7' },
};

// Light-mode per-kind tints (same hue mapping as above, inverted lightness).
const OPERATOR_KIND_STYLES_LIGHT: Record<OperatorKind, GraphNodeStyle> = {
    arithmetic: { fill: '#e7eef4', stroke: '#3a7ca8', color: '#1c4562' },
    function:   { fill: '#e3f0f5', stroke: '#1f89ad', color: '#10485c' },
    comparison: { fill: '#ebe8f4', stroke: '#6a51b0', color: '#372a63' },
    logical:    { fill: '#e2f1f3', stroke: '#1b9aab', color: '#0e4f58' },
    set:        { fill: '#e9f2ea', stroke: '#4c8a52', color: '#26492a' },
    aggregate:  { fill: '#e8eaf5', stroke: '#4f5da8', color: '#2a3260' },
    quantum:    { fill: '#f1e7f3', stroke: '#8e4a9e', color: '#4c2456' },
};

export function operatorKind(node: LabelNode | null | undefined): OperatorKind | null {
    if (!node || !OP_KINDS.has(node.type)) return null;
    const op = node.op;
    if (op && OPERATOR_KINDS[op]) return OPERATOR_KINDS[op];
    // Default by type: named-function nodes → ``function`` kind,
    // everything else (operators / relations) → ``arithmetic``.
    return node.type === 'function' ? 'function' : 'arithmetic';
}

function operatorGlyph(node: LabelNode | null | undefined): string | null {
    if (!node) return null;
    const op = node.op;
    if (!op) return null;
    if (op === 'power') {
        if (node.exponent != null && String(node.exponent) === '-1') return '1/(·)';
        return node.exponent ? `(·)${toSuperscript(node.exponent)}` : '(·)˙';
    }
    return OPERATOR_GLYPHS[op] || null;
}

/**
 * Build the arity-dot string for a function label.
 * When ``hasCondition`` is true, the last argument is separated
 * by ``|`` (conditional probability) instead of ``, ``.
 *
 * @param arity  Number of arguments.
 * @param hasCondition  Whether the function has a condition edge.
 * @param dot  The dot character (``·`` for text, ``\\cdot`` for LaTeX).
 */
function _arityDots(
    arity: number,
    hasCondition: boolean | undefined,
    hasAssertion: boolean | undefined,
    dot: string,
): string {
    if (hasCondition && arity >= 2) {
        const sep = dot === '·' ? '|' : '\\mid ';
        const regular = Array(arity - 1).fill(dot).join(', ');
        return `${regular}${sep}${dot}`;
    }
    // Assertion-form: the assertion is an arbitrary predicate (X=k, X≥a,
    // |X−μ|≥kσ, …) fed in as a single edge.  Show ``…`` rather than
    // trying to decompose it into ``·op·``.
    if (hasAssertion) {
        return dot === '·' ? '…' : '\\ldots';
    }
    return Array(arity).fill(dot).join(', ');
}

/**
 * Compact symbol shown on the graph node itself.
 * ``\cos``, ``⟨0|·⟩``, ``|·|``, ``(·)²``, ``+``, ``=``…
 */
export function nodeShortLabel(node: LabelNode | null | undefined): string {
    if (!node) return '';
    if (OP_KINDS.has(node.type)) {
        if (node.latex) {
            if (node.type === 'function' && !node.latex.includes('\\cdot') && !node.latex.includes('·')) {
                const arity = (node._childIds || []).length || 1;
                const dots = _arityDots(arity, node._hasConditionEdge, node._hasAssertionEdge, '·');
                return `${node.latex}(${dots})`;
            }
            return node.latex;
        }
        const g = operatorGlyph(node);
        if (g) return g;
        const name = node.op || node.id || '';
        if (node.type === 'function' && name && !name.includes('·')) {
            const arity = (node._childIds || []).length || 1;
            const dots = _arityDots(arity, node._hasConditionEdge, node._hasAssertionEdge, '·');
            return `${name}(${dots})`;
        }
        return name;
    }
    return node.latex || node.label || node.id || '';
}

/**
 * A graph's roots, in graph order: nodes with no outgoing edge. Edges point
 * from a child up to the node it feeds (`from` → `to`), so a root is never an
 * edge's `from`. Annotations are left out — the layout never draws them.
 */
export function graphRootIds(
    graph: { nodes?: readonly { id: string; type?: string }[]; edges?: readonly { from: string }[] | null } | null | undefined,
): string[] {
    if (!graph || !Array.isArray(graph.nodes)) return [];
    const hasOutgoing = new Set((graph.edges || []).map(e => e.from));
    return graph.nodes
        .filter(n => !hasOutgoing.has(n.id) && n.type !== 'annotation')
        .map(n => n.id);
}

/**
 * Full applied form shown in the details panel / hover / TTS.
 * ``\cos(θ/2)``, ``⟨0|ψ⟩``, ``|⟨0|ψ⟩|²``…
 */
export function nodeLongLabel(node: LabelNode | null | undefined): string {
    if (!node) return '';
    return node.subexpr || node.latex || nodeShortLabel(node);
}

/**
 * Get the display label for a node, respecting label detail level.
 * Thin wrapper around ``nodeShortLabel`` that adds the emoji prefix
 * for ``minimal`` label mode on data nodes.
 *
 */
function getNodeLabel(node: LabelNode, labelMode: 'minimal' | 'description' | 'full'): string {
    const short = nodeShortLabel(node);
    if (OP_KINDS.has(node.type)) return short;
    // Data nodes show only the emoji in minimal mode.
    if (labelMode === 'minimal' && node.emoji) {
        return node.emoji;
    }
    if (node.emoji && short !== node.emoji) return node.emoji + ' ' + short;
    return short;
}

export class D3SemanticGraphRenderer {
    container: HTMLElement;
    katex: typeof katex | false | undefined;
    direction: NonNullable<D3SemanticGraphOptions['direction']>;
    labels: NonNullable<D3SemanticGraphOptions['labels']>;
    themeName: string;
    onNodeClick: D3SemanticGraphOptions['onNodeClick'];
    onNodeHover: D3SemanticGraphOptions['onNodeHover'];
    onBackgroundClick: D3SemanticGraphOptions['onBackgroundClick'];
    onZoomChange: D3SemanticGraphOptions['onZoomChange'];
    onTransformChange: D3SemanticGraphOptions['onTransformChange'];
    onChartClick: D3SemanticGraphOptions['onChartClick'];
    onFaClick: D3SemanticGraphOptions['onFaClick'];

    _graph: SemanticGraph | null;
    _theme: GraphTheme | null;
    _collapsed: Set<string>;
    _svg: D3.Selection<SVGSVGElement, unknown, null, undefined> | null;
    _viewport: D3.Selection<SVGGElement, unknown, null, undefined> | null;
    _zoomBehavior: D3.ZoomBehavior<SVGSVGElement, unknown> | null;
    _currentTransform: D3.ZoomTransform | null;
    _needsInitialFit: boolean;
    _d3: D3Module | null;
    _dagre: DagreModule | null;
    _positionById: Map<string, Point>;
    _lastInteractionId: string | null;
    /** Bumped by every render() and update(); an older one that finds it moved on stops. */
    _renderSeq = 0;
    _activeNodeId: string | null;
    _selectedNodeIds: Set<string>;
    _highlightTimer: ReturnType<typeof setTimeout> | null;
    _destroyed: boolean;

    // Assigned by _setupSvg(), not the constructor — every read is either
    // after a render or guarded by a `_svg` null check.
    _annotationOverlay?: HTMLDivElement;
    _edgeLegend?: HTMLDivElement;
    _linkLayer?: D3.Selection<SVGGElement, unknown, null, undefined>;
    _labelLayer?: D3.Selection<SVGGElement, unknown, null, undefined>;
    _nodeLayer?: D3.Selection<SVGGElement, unknown, null, undefined>;
    // Assigned by _setupZoom(), and removed again in destroy().
    _wheelPanHandler?: (event: WheelEvent) => void;

    /**
     * @param container — the DOM element to render into
     * @param opts.katex — KaTeX instance for label rendering
     * @param opts.onNodeClick — callback(nodeId, nodeData)
     * @param opts.onNodeHover — callback(nodeId|null, nodeData|null, nodeEl|null)
     * @param opts.onBackgroundClick — callback()
     */
    constructor(container: HTMLElement, opts: D3SemanticGraphOptions = {}) {
        this.container = container;
        this.katex = opts.katex || (typeof window !== 'undefined' && window.katex);
        this.direction = opts.direction || 'left-right';
        this.labels = opts.labels || 'description';
        this.themeName = opts.theme || 'default-dark';
        this.onNodeClick = opts.onNodeClick || null;
        this.onNodeHover = opts.onNodeHover || null;
        this.onBackgroundClick = opts.onBackgroundClick || null;

        this.onZoomChange = opts.onZoomChange || null;
        this.onTransformChange = opts.onTransformChange || null;
        this.onChartClick = opts.onChartClick || null;
        this.onFaClick = opts.onFaClick || null;

        this._graph = null;
        this._theme = null;
        this._collapsed = new Set();
        this._svg = null;
        this._viewport = null;
        this._zoomBehavior = null;
        this._currentTransform = null;
        this._needsInitialFit = true;
        this._d3 = null;
        this._dagre = null;
        this._positionById = new Map();
        this._lastInteractionId = null;
        this._activeNodeId = null;
        this._selectedNodeIds = new Set();
        this._highlightTimer = null;
        this._destroyed = false;
    }

    async render(graph: SemanticGraph): Promise<void> {
        if (this._destroyed) return;
        // render() awaits twice before drawing, and calls aren't serialised:
        // a render overtaken by a newer one must not draw its older graph over
        // the newer one's, so each checks it is still the latest after awaiting.
        const seq = ++this._renderSeq;
        this._graph = graph;
        const [d3, dagre] = await Promise.all([loadD3(), loadDagre()]);
        if (this._destroyed || seq !== this._renderSeq) return;
        this._d3 = d3;
        this._dagre = dagre;
        const theme = await fetchTheme(this.themeName);
        if (this._destroyed || seq !== this._renderSeq) return;
        this._theme = theme;

        if (!graph.nodes || !graph.nodes.length) {
            this.container.innerHTML = '<div style="color:#7e8aa3;padding:2rem;text-align:center;">No renderable graph structure.</div>';
            return;
        }
        // Non-null: guarded by the `graph.nodes.length` check above.
        this._lastInteractionId = graph.nodes[0]!.id;
        this._setupSvg();
        this._renderGraph();
    }

    async update(opts: { direction?: D3SemanticGraphOptions['direction']; labels?: D3SemanticGraphOptions['labels']; theme?: string } = {}): Promise<void> {
        // Shares render()'s sequence: an update overtaken by a newer update or
        // render while its theme loads must neither install that theme nor
        // repaint the graph now on screen.
        const seq = ++this._renderSeq;
        if (opts.direction) this.direction = opts.direction;
        if (opts.labels) this.labels = opts.labels;
        if (opts.theme && opts.theme !== this.themeName) {
            this.themeName = opts.theme;
            const theme = await fetchTheme(this.themeName);
            if (this._destroyed || seq !== this._renderSeq) return;
            this._theme = theme;
        }
        if (this._d3 && this._dagre && this._graph) {
            this._renderGraph();
        }
    }

    selectNode(nodeId: string | null): void {
        this._activeNodeId = nodeId;
        this._selectedNodeIds.clear();
        if (nodeId) this._selectedNodeIds.add(nodeId);
        this._applyHighlight();
    }

    /**
     * Restore an ordered multi-selection (deeplink / AI jump). The last id in
     * the array becomes the active node — matching Cmd+Click semantics, where
     * the most recently added node is active. JS Set preserves insertion order.
     */
    setSelection(orderedIds: readonly (string | null | undefined)[] | null | undefined): void {
        const ids = (orderedIds || []).filter(Boolean) as string[];
        this._selectedNodeIds = new Set(ids);
        // Non-null: guarded by the `ids.length` test.
        this._activeNodeId = ids.length ? ids[ids.length - 1]! : null;
        this._applyHighlight();
        // Selection is often set right after a render whose enter/update
        // transitions are still animating opacity back to 1 (deeplink restore);
        // re-apply once they finish so the dimming actually sticks.
        this._scheduleHighlightReapply();
    }

    // Re-apply the highlight after in-flight render transitions settle, so the
    // imperative opacity dimming isn't overridden by a concurrent transition.
    _scheduleHighlightReapply(delay = 420): void {
        // Cast: the field starts as null and clearTimeout(null) is a runtime
        // no-op, but the DOM lib types the parameter as number | undefined.
        clearTimeout(this._highlightTimer as ReturnType<typeof setTimeout> | undefined);
        this._highlightTimer = setTimeout(() => {
            if (!this._destroyed && this._selectedNodeIds.size) this._applyHighlight();
        }, delay);
    }

    clearSelection(): void {
        this._activeNodeId = null;
        this._selectedNodeIds.clear();
        this._applyHighlight();
    }

    get activeNode(): string | null {
        return this._activeNodeId;
    }

    get selectedNodes(): Set<string> {
        return new Set(this._selectedNodeIds);
    }

    /**
     * The graph's roots, in graph order: nodes with no outgoing edge — the
     * tops of the trees the layout hangs from (annotations excluded, as the
     * layout never draws them).
     */
    rootNodeIds(): string[] {
        return graphRootIds(this._graph);
    }

    // ── Live-terms bridge ────────────────────────────────────────────────────
    // A docked proof animation (SgProofManager) can make each rendered term
    // "live": hovering/clicking a term lights up — and selects — its linked node
    // here. These three methods are the public surface that bridge uses. They
    // never run when there's no graph (the bridge no-ops if the renderer is gone),
    // so the feature is mute without a semantic graph.

    /**
     * Resolve a proof-animation term id (its `data-n`) to a node id in THIS
     * graph, or null if the term has no selectable node here. The animation is
     * derived independently, but node ids are deterministic slugs of the symbol
     * name (see backend id_utils._slug_id), so a *named* term shares this graph's
     * id-space. Try, in order: the exact id; the canonical symbol (occurrence
     * suffix `__<parent>` stripped) against node ids' own canonical symbols; then
     * a loose label/latex match on the rendered glyph text.
     */
    resolveTermNodeId(termId: string | null | undefined, termText?: string | null): string | null {
        // Pure ladder in term-resolve.js (unit-tested): exact/affix-stripped id
        // — named ids trusted as-is, structural ids only when the node's content
        // agrees with the term's rendered text (positional `__<type>_<n>` ids
        // are allocation-order artifacts, so a raw id hit across two
        // independently-derived parses is routinely a counter collision) — then
        // canonical symbol, then a loose rendered-text match.
        return resolveTermId(this._graph, termId, termText);
    }

    /** The node datum for an id (label, description, latex, …), or null. */
    getNode(nodeId: string | null | undefined): GraphNode | null {
        if (!nodeId || !this._graph || !Array.isArray(this._graph.nodes)) return null;
        return this._graph.nodes.find(n => n.id === nodeId) || null;
    }

    /** Toggle a transient hover halo on the node with this id (null clears all). */
    highlightNodeById(nodeId: string | null): void {
        if (!this._svg || !this._nodeLayer) return;
        this._nodeLayer.selectAll<SVGGElement, LayoutNode>('g.d3sg-node')
            .classed('d3sg-live-hover', d => !!nodeId && d.data.id === nodeId);
    }

    /**
     * Select a node by id as though it were clicked — reuses _handleNodeClick's
     * exact single/multi-select semantics (additive = Cmd/Ctrl-click) and fires
     * onNodeClick, so the info panel and `algebench:selectionchange` event happen
     * identically to a real click. No-op if the id isn't in this graph.
     */
    selectNodeById(nodeId: string, opts: { additive?: boolean } = {}): void {
        if (!this._graph || !Array.isArray(this._graph.nodes)) return;
        const node = this._graph.nodes.find(n => n.id === nodeId);
        if (!node) return;
        this._handleNodeClick({ data: node }, { metaKey: !!opts.additive, ctrlKey: false });
    }

    saveState(): D3SemanticGraphState {
        return {
            collapsed: new Set(this._collapsed),
            activeNodeId: this._activeNodeId,
            selectedNodeIds: new Set(this._selectedNodeIds),
            positionById: new Map(this._positionById),
            zoomTransform: this._currentTransform,
        };
    }

    restoreState(snapshot: D3SemanticGraphState | null | undefined): void {
        if (!snapshot) return;
        this._collapsed = new Set(snapshot.collapsed);
        this._activeNodeId = snapshot.activeNodeId;
        this._selectedNodeIds = new Set(snapshot.selectedNodeIds || []);
        this._positionById = new Map(snapshot.positionById);
        if (snapshot.zoomTransform) this._currentTransform = snapshot.zoomTransform;
        this._needsInitialFit = false;
        if (this._svg) this._applyHighlight();
    }

    destroy(): void {
        this._destroyed = true;
        // Cast: see _scheduleHighlightReapply.
        clearTimeout(this._highlightTimer as ReturnType<typeof setTimeout> | undefined);
        if (this._svg && this._zoomBehavior) {
            this._svg.on('.zoom', null);
            if (this._wheelPanHandler) {
                // Non-null: `_svg` is a live selection over the <svg> element
                // _setupSvg appended, so node() is that element.
                this._svg.node()!.removeEventListener('wheel', this._wheelPanHandler);
            }
        }
        this.container.innerHTML = '';
        this._svg = null;
        this._viewport = null;
        this._zoomBehavior = null;
        this._graph = null;
        this._positionById.clear();
    }

    // ─── Theme helpers ─────────────────────────────────────────────────

    _nodeStyle(nodeOrType: RenderNode | string): GraphNodeStyle {
        // Accept either a bare type string (legacy callers) or a full
        // node data object.  Precedence:
        //   1. theme.nodeStyles[op]      — theme op-specific override
        //      (most specific — wins over everything below)
        //   2. theme.nodeStyles[kind]    — theme kind-level override
        //      (kinds: arithmetic, function, comparison, logical,
        //      aggregate, quantum)
        //   3. theme.nodeStyles[type]    — theme type-level override
        //      (a theme that uniformly styles ``operator`` opts OUT
        //      of per-kind tints by setting this)
        //   4. OPERATOR_KIND_STYLES[k]   — built-in per-kind tint
        //      (gives kind variation when the theme is silent)
        //   5. DEFAULT_NODE_STYLES[type] — built-in type-level default
        //
        // Themes that want the kind variation: don't set ``operator``
        // (let levels 1–2 + 4 paint it).  Themes that want uniform
        // operator coloring: set ``operator`` to wash over kinds.
        // Themes that want both: set ``operator`` AND specific kinds.
        const isNode = nodeOrType && typeof nodeOrType === 'object';
        const nodeType = isNode ? nodeOrType.type : nodeOrType as string;
        const op = isNode ? nodeOrType.op : null;
        const ts = this._theme?.nodeStyles;
        if (op && ts && ts[op]) return ts[op];
        const kind = isNode ? operatorKind(nodeOrType) : null;
        if (kind && ts && ts[kind]) return ts[kind];
        if (ts && ts[nodeType]) return ts[nodeType];
        // Built-in fallbacks follow the theme's declared mode so a silent
        // light theme never inherits dark tints (and vice versa).
        const light = this._theme?.mode === 'light';
        const kindStyles = light ? OPERATOR_KIND_STYLES_LIGHT : OPERATOR_KIND_STYLES;
        const defaults = light ? DEFAULT_NODE_STYLES_LIGHT : DEFAULT_NODE_STYLES;
        if (kind && kindStyles[kind]) return kindStyles[kind];
        return defaults[nodeType] || defaults.scalar;
    }

    _edgeColor(semantic: EdgeSemantic): string {
        const es = this._theme?.edgeStyles;
        // Non-null: a theme declares an edgeStyles entry in order to give it a
        // stroke; the untyped original returned this unchecked.
        if (es && es[semantic]) return es[semantic].stroke!;
        const single = this._theme?.edgeStyle;
        if (single?.stroke && !this._theme?.paintBySemantic) return single.stroke;
        return DEFAULT_EDGE_COLORS[semantic] || DEFAULT_EDGE_COLORS.neutral;
    }

    _edgeWidth(semantic: EdgeSemantic): number {
        const es = this._theme?.edgeStyles;
        if (es && es[semantic]) return es[semantic].strokeWidth || DEFAULT_EDGE_WIDTHS.neutral;
        const single = this._theme?.edgeStyle;
        if (single?.strokeWidth && !this._theme?.paintBySemantic) return single.strokeWidth;
        return DEFAULT_EDGE_WIDTHS[semantic] || DEFAULT_EDGE_WIDTHS.neutral;
    }

    // ─── Private ──────────────────────────────────────────────────────

    _setupSvg(): void {
        // Non-null: render() awaits loadD3() and assigns _d3 before calling in.
        const d3 = this._d3!;
        this.container.innerHTML = '';

        const card = document.createElement('div');
        card.className = 'gv-card d3-graph-card';
        card.style.position = 'relative';
        this.container.appendChild(card);

        this._svg = d3.select(card)
            .append('svg')
            .attr('class', 'd3-semantic-graph')
            .attr('width', '100%')
            .attr('height', '100%');

        const overlay = document.createElement('div');
        overlay.className = 'd3sg-annotation-overlay';
        card.appendChild(overlay);
        this._annotationOverlay = overlay;

        const legend = document.createElement('div');
        legend.className = 'd3sg-edge-legend hidden';
        card.appendChild(legend);
        this._edgeLegend = legend;

        const defs = this._svg.append('defs');
        defs.append('marker')
            .attr('id', 'd3sg-arrow-role')
            .attr('viewBox', '0 0 10 10')
            .attr('refX', 8).attr('refY', 5)
            .attr('markerWidth', 6).attr('markerHeight', 6)
            .attr('orient', 'auto')
            .append('path')
            .attr('d', 'M0,0 L10,5 L0,10 Z')
            .attr('fill', 'var(--d3sg-role-arrow, #888)');

        this._viewport = this._svg.append('g').attr('class', 'd3sg-viewport');
        this._linkLayer = this._viewport.append('g').attr('class', 'd3sg-links');
        this._labelLayer = this._viewport.append('g').attr('class', 'd3sg-edge-labels');
        this._nodeLayer = this._viewport.append('g').attr('class', 'd3sg-nodes');

        this._setupZoom(d3);

        this._svg.on('contextmenu', (event: MouseEvent) => event.preventDefault());

        // Background click — only fire when not panning
        this._svg.on('click', (event: MouseEvent) => {
            if (event.defaultPrevented) return;
            // Non-null: this listener is bound to the live `_svg` selection.
            if (event.target === this._svg!.node() || (event.target as Element).tagName === 'svg') {
                this._activeNodeId = null;
                this._selectedNodeIds.clear();
                this._applyHighlight();
                if (this.onBackgroundClick) this.onBackgroundClick();
            }
        });

        // Double-click on background → zoom to fit
        this._svg.on('dblclick.zoom', null);
        this._svg.on('dblclick', (event: MouseEvent) => {
            // Non-null: same live-selection invariant as the click handler above.
            if (event.target === this._svg!.node() || (event.target as Element).tagName === 'svg') {
                event.preventDefault();
                this.zoomToFit();
            }
        });
    }

    _setupZoom(d3: D3Module): void {
        const ZOOM_MIN = 0.15;
        const ZOOM_MAX = 5;

        this._zoomBehavior = d3.zoom<SVGSVGElement, unknown>()
            .scaleExtent([ZOOM_MIN, ZOOM_MAX])
            .filter((event: WheelEvent & MouseEvent) => {
                // Trackpad two-finger scroll (deltaMode 0) → handled separately as pan; let mouse wheel + pinch through
                if (event.type === 'wheel') return event.ctrlKey || event.deltaMode !== 0;
                // Allow touch/pointer events (button is 0 or undefined) and right-click (button 2)
                return !event.ctrlKey && (event.button == null || event.button === 0 || event.button === 2);
            })
            // A drag of the background closes the hand; a wheel or pinch zoom leaves it open.
            .on('start', (event: D3.D3ZoomEvent<SVGSVGElement, unknown>) => {
                const type = (event.sourceEvent as Event | null)?.type ?? '';
                if (/^(mouse|pointer)down$|^touchstart$/.test(type)) this._svg?.classed('d3sg-panning', true);
            })
            .on('end', () => { this._svg?.classed('d3sg-panning', false); })
            .on('zoom', (event: D3.D3ZoomEvent<SVGSVGElement, unknown>) => {
                this._currentTransform = event.transform;
                // Non-null: _setupSvg appends the viewport before calling here.
                this._viewport!.attr('transform', String(event.transform));
                this._rescaleUiBtns();
                if (this.onZoomChange) {
                    this.onZoomChange(Math.round(event.transform.k * 100));
                }
                if (this.onTransformChange) {
                    this.onTransformChange(event.transform);
                }
            });

        // Non-null: _setupSvg appends the <svg> before calling here.
        this._svg!.call(this._zoomBehavior);

        // Two-finger scroll → pan (pinch-to-zoom is handled by D3 zoom above)
        this._wheelPanHandler = (event: WheelEvent) => {
            if (event.ctrlKey || event.deltaMode !== 0) return;
            event.preventDefault();
            const t = this._currentTransform || d3.zoomIdentity;
            const nt = d3.zoomIdentity.translate(t.x - event.deltaX, t.y - event.deltaY).scale(t.k);
            // Non-null: both are set above, and the handler only runs while the
            // <svg> it is attached to is live.
            this._svg!.call(this._zoomBehavior!.transform, nt);
        };
        this._svg!.node()!.addEventListener('wheel', this._wheelPanHandler, { passive: false });

        // Restore saved transform if switching back to a step that had one
        if (this._currentTransform) {
            const t = this._currentTransform;
            this._svg!.call(this._zoomBehavior.transform,
                d3.zoomIdentity.translate(t.x, t.y).scale(t.k));
        }
    }

    resetZoom(): void {
        this._currentTransform = null;
        this._needsInitialFit = true;
    }

    zoomBy(factor: number): void {
        if (!this._svg || !this._zoomBehavior || !this._d3) return;
        this._svg.transition().duration(200)
            .call(this._zoomBehavior.scaleBy, factor);
    }

    zoomToFit(animate = true): void {
        if (!this._svg || !this._zoomBehavior || !this._d3) return;
        const d3 = this._d3;
        // Non-null throughout this method: the guard above proved _svg is a
        // live selection, and _setupSvg() appends the viewport alongside it.
        const svgNode = this._svg.node()!;
        const { width: svgW, height: svgH } = svgNode.getBoundingClientRect();
        if (!svgW || !svgH) return;

        const vpNode = this._viewport!.node()!;
        // Measure the graph alone: the UI buttons are counter-scaled chrome, so
        // at low zoom they'd inflate the bbox and the fit would shrink the graph
        // to make room for them (which in turn grows them — a feedback loop).
        const btns = this._viewport!.selectAll('.d3sg-ui-btn');
        btns.attr('display', 'none');
        const bbox = vpNode.getBBox();
        btns.attr('display', null);
        if (!bbox.width || !bbox.height) return;

        // Charts pinned at the top dock over the graph; reserve their vertical
        // band so the fit only uses the space left beneath them.
        const card = svgNode.parentNode as HTMLElement | null;
        const pinned = card && card.querySelector<HTMLElement>('.sgc-pinned-panel');
        let topInset = 0;
        if (pinned && pinned.offsetParent !== null) {
            const cardTop = card!.getBoundingClientRect().top;
            const pinnedRect = pinned.getBoundingClientRect();
            // distance from the card's top edge to the bottom of the pinned band
            topInset = Math.max(0, pinnedRect.bottom - cardTop);
        }

        const pad = 40;
        const availH = svgH - topInset;
        const scale = Math.min(
            (svgW - pad * 2) / bbox.width,
            (availH - pad * 2) / bbox.height,
            5
        );
        const tx = svgW / 2 - scale * (bbox.x + bbox.width / 2);
        // Center within the region below the pinned charts.
        const ty = topInset + availH / 2 - scale * (bbox.y + bbox.height / 2);

        const t = d3.zoomIdentity.translate(tx, ty).scale(scale);
        if (animate) {
            this._svg.transition().duration(400).ease(d3.easeCubicOut)
                .call(this._zoomBehavior.transform, t);
        } else {
            this._svg.call(this._zoomBehavior.transform, t);
        }
    }

    get zoomLevel(): number {
        return this._currentTransform ? Math.round(this._currentTransform.k * 100) : 100;
    }

    _isHorizontal(): boolean {
        return this.direction === 'left-right' || this.direction === 'right-left';
    }

    _layoutGraph(): { nodes: LayoutNode[]; edges: LayoutLink[] } {
        // Non-null: render() awaits loadDagre() and sets _graph before the
        // first call, and update() re-checks both before re-rendering.
        const dagre = this._dagre!;
        const graph = this._graph!;
        const nodes = graph.nodes || [];
        const edges = graph.edges || [];

        const nodeById: Record<string, GraphNode | undefined> = Object.create(null);
        for (const n of nodes) nodeById[n.id] = n;

        const childrenOf: Record<string, string[] | undefined> = Object.create(null);
        const conditionEdgeTargets = new Set();
        const assertionEdgeTargets = new Set();
        // Integrals whose integration variable is a first-class ``differential``
        // node reached by a ``wrt`` edge — these keep the sign glyph bare (the
        // ``dx`` shows as its own node). A legacy ``wrt`` edge from a bare
        // variable (no differential node) must NOT qualify, or the variable
        // would vanish from the glyph.
        const differentialChildTargets = new Set();
        for (const e of edges) {
            if (!childrenOf[e.to]) childrenOf[e.to] = [];
            // Non-null: the line above guarantees the bucket exists.
            childrenOf[e.to]!.push(e.from);
            if (e.role === 'condition') conditionEdgeTargets.add(e.to);
            if (e.role === 'assertion') assertionEdgeTargets.add(e.to);
            if (e.role === 'wrt' && nodeById[e.from]?.type === 'differential')
                differentialChildTargets.add(e.to);
        }

        const annoIds = new Set(nodes.filter(n => n.type === 'annotation').map(n => n.id));

        // BFS from roots to find visible nodes (stop at collapsed)
        const hasOutgoing = new Set(edges.map(e => e.from));
        const roots = nodes.filter(n => !hasOutgoing.has(n.id));

        const visible = new Set<string>();
        const queue = roots.map(r => r.id);
        while (queue.length) {
            // Non-null: the loop condition guarantees a non-empty queue.
            const id = queue.shift()!;
            if (visible.has(id)) continue;
            if (annoIds.has(id)) continue;
            visible.add(id);
            if (this._collapsed.has(id)) continue;
            for (const child of (childrenOf[id] || [])) queue.push(child);
        }

        const rankdir = this.direction === 'top-down' ? 'TB' :
                        this.direction === 'bottom-up' ? 'BT' :
                        this.direction === 'left-right' ? 'LR' : 'RL';

        const g = new dagre.graphlib.Graph({ multigraph: true });
        g.setGraph({ rankdir, nodesep: 60, ranksep: 80, marginx: 40, marginy: 40 });
        g.setDefaultEdgeLabel(() => ({}));

        for (const n of nodes) {
            if (!visible.has(n.id)) continue;
            if (n.type === 'annotation') continue;
            const isCollapsed = this._collapsed.has(n.id);
            const isOp = n.type === 'operator' || n.type === 'relation' || n.type === 'function';
            let w: number, h: number;
            if (isCollapsed) {
                const label = n.subexpr || n.label || n.id || '';
                w = Math.max(100, Math.min(260, label.length * 7 + 30));
                h = 48;
            } else if (isOp) {
                w = 56; h = 56;
            } else {
                w = 52; h = 52;
            }
            g.setNode(n.id, { width: w, height: h });
        }

        const edgeSemanticMap: Record<string, EdgeSemantic | undefined> = Object.create(null);
        for (const e of edges) {
            if (!visible.has(e.from) || !visible.has(e.to)) continue;
            const key = `${e.from}->${e.to}`;
            edgeSemanticMap[key] = inferEdgeSemantic(e, nodeById);
            g.setEdge(e.to, e.from, {}, key);
        }

        dagre.layout(g);

        // Integral/sum bounds are stored as the bound NODE's id (e.g. "__num_2").
        // Resolve to that node's value so labels read ∫_0^1, not ∫_{__num_2}.
        const boundLabel = (ref: string | undefined): string => {
            if (!ref) return '';
            const b = nodeById[ref];
            return b ? (b.latex || b.label || b.subexpr || ref) : ref;
        };

        const nodeWrappers: Record<string, LayoutNode | undefined> = Object.create(null);
        const layoutNodes: LayoutNode[] = [];
        for (const id of g.nodes()) {
            const pos = g.node(id);
            // Non-null: every id in `g` was added from `nodes`, all indexed above.
            const src = nodeById[id]!;
            const wrapper: LayoutNode = {
                data: {
                    ...src,
                    _collapsed: this._collapsed.has(id),
                    _childIds: childrenOf[id] || [],
                    _hasConditionEdge: conditionEdgeTargets.has(id),
                    _hasAssertionEdge: assertionEdgeTargets.has(id),
                    _hasDifferentialChild: differentialChildTargets.has(id),
                    _lowerBoundLabel: boundLabel(src.lower_bound),
                    _upperBoundLabel: boundLabel(src.upper_bound),
                },
                x: pos.x,
                y: pos.y,
            };
            nodeWrappers[id] = wrapper;
            layoutNodes.push(wrapper);
        }

        const layoutEdges: LayoutLink[] = [];
        for (const e of edges) {
            if (!visible.has(e.from) || !visible.has(e.to)) continue;
            const src = nodeWrappers[e.to];
            const tgt = nodeWrappers[e.from];
            if (!src || !tgt) continue;
            layoutEdges.push({
                source: src,
                target: tgt,
                id: `${e.from}->${e.to}`,
                semantic: edgeSemanticMap[`${e.from}->${e.to}`] || 'neutral',
                role: e.role || null,
            });
        }

        return { nodes: layoutNodes, edges: layoutEdges };
    }

    _renderGraph(interactionId?: string): void {
        // Non-null: render() assigns _d3 before the first _renderGraph call.
        const d3 = this._d3!;
        if (interactionId) this._lastInteractionId = interactionId;

        const oldPos = interactionId ? this._positionById.get(interactionId) : null;

        const layout = this._layoutGraph();
        if (!layout) return;

        const { nodes, edges: links } = layout;

        if (oldPos && interactionId) {
            const anchor = nodes.find(n => n.data.id === interactionId);
            if (anchor) {
                const dx = oldPos.x - anchor.x;
                const dy = oldPos.y - anchor.y;
                for (const n of nodes) { n.x += dx; n.y += dy; }
            }
        }

        const initialFit = this._needsInitialFit;
        if (initialFit) this._needsInitialFit = false;

        const duration = initialFit ? 0 : 360;
        // Non-null: _setupSvg() runs before the first _renderGraph call.
        const transition = this._svg!.transition().duration(duration).ease(d3.easeCubicOut);

        this._renderLinks(links, transition, d3);
        this._renderEdgeLabels(links, transition, d3);
        this._renderNodes(nodes, transition, d3);
        this._renderAnnotationOverlay();
        this._renderEdgeLegend(layout.edges);

        for (const n of nodes) this._positionById.set(n.data.id, { x: n.x, y: n.y });

        // Re-apply selection emphasis: _nodeClass restores the selected/active
        // CSS classes on rebuild, but the upstream opacity dimming is imperative
        // and would otherwise be lost on every re-render (background enrichment,
        // collapse/expand, theme change, deeplink restore). The enter/update
        // transitions animate opacity back to 1 over `duration`, so also re-apply
        // once they finish, not just synchronously.
        if (this._selectedNodeIds.size) {
            this._applyHighlight();
            if (duration > 0) this._scheduleHighlightReapply(duration + 40);
        }

        if (initialFit) {
            requestAnimationFrame(() => this.zoomToFit(false));
        }
    }

    _nodeShape(d: LayoutNode | null | undefined): NodeShape {
        if (!d || !d.data) return { type: 'circle', r: 26 };
        const style = this._nodeStyle(d.data);
        const invisible = (!style.fill || style.fill === 'none') &&
                           (!style.stroke || style.stroke === 'none');
        if (d.data._collapsed) {
            const label = d.data.subexpr || d.data.label || d.data.id || '';
            const w = Math.max(100, Math.min(260, label.length * 7 + 30));
            return { type: 'rect', hw: w / 2, hh: 24 };
        }
        if (invisible) return { type: 'rect', hw: 28, hh: 18 };

        const isOp = d.data.type === 'operator' || d.data.type === 'relation' || d.data.type === 'function';
        const fallback = isOp ? 'hexagon' : 'circle';
        const shape = style.shape || fallback;

        switch (shape) {
            case 'rect': case 'rectangle':
                return { type: 'rect', hw: 32, hh: 22 };
            case 'stadium':
                return { type: 'stadium', hw: 36, hh: 20 };
            case 'diamond':
                return { type: 'diamond', r: 32 };
            case 'octagon':
                return { type: 'polygon', r: 28 };
            case 'hexagon':
                return { type: 'polygon', r: 28 };
            case 'circle': default:
                return { type: 'circle', r: isOp ? 28 : 26 };
        }
    }

    _boundaryPoint(center: Point, other: Point, shape: NodeShape): Point {
        const dx = other.x - center.x;
        const dy = other.y - center.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 1) return { x: center.x, y: center.y };

        if (shape.type === 'rect' || shape.type === 'stadium') {
            const nx = dx / dist, ny = dy / dist;
            const tx = shape.hw / Math.max(Math.abs(nx), 1e-6);
            const ty = shape.hh / Math.max(Math.abs(ny), 1e-6);
            const t = Math.min(tx, ty);
            return { x: center.x + nx * t, y: center.y + ny * t };
        }
        if (shape.type === 'diamond') {
            const nx = dx / dist, ny = dy / dist;
            const t = shape.r / Math.max(Math.abs(nx) + Math.abs(ny), 1e-6);
            return { x: center.x + nx * t, y: center.y + ny * t };
        }
        const r = shape.r || 26;
        const ratio = r / dist;
        return { x: center.x + dx * ratio, y: center.y + dy * ratio };
    }

    _diagonal(
        d3: D3Module,
        source: Point,
        target: Point,
        sourceNode: LayoutNode | null,
        targetNode: LayoutNode | null,
    ): string {
        const ss = sourceNode ? this._nodeShape(sourceNode) : null;
        const ts = targetNode ? this._nodeShape(targetNode) : null;

        const s = ss ? this._boundaryPoint(source, target, ss) : source;
        const t = ts ? this._boundaryPoint(target, source, ts) : target;

        const horizontal = this._isHorizontal();
        if (horizontal) {
            const midX = (s.x + t.x) / 2;
            return `M${s.x},${s.y} C${midX},${s.y} ${midX},${t.y} ${t.x},${t.y}`;
        }
        const midY = (s.y + t.y) / 2;
        return `M${s.x},${s.y} C${s.x},${midY} ${t.x},${midY} ${t.x},${t.y}`;
    }

    _startPos(id: string | null): Point {
        // Casts: Map.get is typed to the key type, but a null lookup is a
        // legitimate miss here — _lastInteractionId is null until the first
        // render, and the `|| {x:0,y:0}` fallback is what handles it.
        return this._positionById.get(id as string) ||
            this._positionById.get(this._lastInteractionId as string) ||
            { x: 0, y: 0 };
    }

    _renderLinks(links: LayoutLink[], transition: D3Transition, d3: D3Module): void {
        const showArrows = this._theme?.paintBySemantic;
        const markerEnd = (d: LayoutLink) => (showArrows && d.role) ? 'url(#d3sg-arrow-role)' : null;
        // Roles whose visual arrow points outward (reversed from the
        // data-model direction). Data edges always flow inward
        // (child → parent); these roles swap source/target at render
        // time so the arrow reads naturally — e.g. "derivative →wrt→ x".
        // ── Keep in sync with VISUAL_REVERSE_ROLES in
        //    scripts/graph_to_mermaid.py ──
        const VISUAL_REVERSE_ROLES = new Set<string | null>([]);
        const linkPath = (d: LayoutLink) => {
            if (VISUAL_REVERSE_ROLES.has(d.role)) {
                return this._diagonal(d3, d.target, d.source, d.target, d.source);
            }
            return this._diagonal(d3, d.source, d.target, d.source, d.target);
        };

        // Non-null: _setupSvg() appends the layer before the first render.
        const link = this._linkLayer!.selectAll<SVGPathElement, LayoutLink>('path.d3sg-link')
            .data(links, d => d.id);

        link.enter()
            .append('path')
            .attr('class', d => `d3sg-link d3sg-edge-${d.semantic}${d.role ? ` d3sg-role-${d.role}` : ''}`)
            .attr('fill', 'none')
            .attr('stroke', d => this._edgeColor(d.semantic))
            .attr('stroke-width', d => this._edgeWidth(d.semantic))
            .attr('stroke-linecap', 'round')
            .attr('marker-end', markerEnd)
            .attr('d', d => {
                const p = this._startPos(d.target.data.id);
                return this._diagonal(d3, p, p, null, null);
            })
            .style('opacity', 0)
            .transition(transition)
            .style('opacity', 1)
            .attr('d', linkPath);

        link.transition(transition)
            .attr('class', d => `d3sg-link d3sg-edge-${d.semantic}${d.role ? ` d3sg-role-${d.role}` : ''}`)
            .attr('stroke', d => this._edgeColor(d.semantic))
            .attr('stroke-width', d => this._edgeWidth(d.semantic))
            .attr('marker-end', markerEnd)
            .style('opacity', 1)
            .attr('d', linkPath);

        link.exit()
            .transition(transition)
            .style('opacity', 0)
            .attr('d', () => {
                const p = this._startPos(this._lastInteractionId);
                return this._diagonal(d3, p, p, null, null);
            })
            .remove();
    }

    _renderEdgeLabels(links: LayoutLink[], transition: D3Transition, d3: D3Module): void {
        const showSemantic = this._theme?.paintBySemantic;
        const labeled = links.filter(d =>
            (d.semantic && d.semantic !== 'neutral') || (showSemantic && d.role)
        );
        const labelText = (d: LayoutLink) => {
            const parts: string[] = [];
            if (d.role) parts.push(d.role);
            if (d.semantic && d.semantic !== 'neutral') parts.push(d.semantic);
            return parts.join(' · ');
        };

        // Non-null: _setupSvg() appends the layer before the first render.
        const label = this._labelLayer!.selectAll<SVGTextElement, LayoutLink>('text.d3sg-edge-label')
            .data(labeled, d => d.id);

        label.enter()
            .append('text')
            .attr('class', d => `d3sg-edge-label${d.role ? ' d3sg-role-label' : ''}`)
            .attr('text-anchor', 'middle')
            .attr('dominant-baseline', 'middle')
            .attr('x', d => this._startPos(d.target.data.id).x)
            .attr('y', d => this._startPos(d.target.data.id).y)
            .style('opacity', 0)
            .text(labelText)
            .transition(transition)
            .style('opacity', 1)
            .attr('x', d => (d.source.x + d.target.x) / 2)
            .attr('y', d => (d.source.y + d.target.y) / 2 - 8);

        label.transition(transition)
            .style('opacity', 1)
            .attr('x', d => (d.source.x + d.target.x) / 2)
            .attr('y', d => (d.source.y + d.target.y) / 2 - 8)
            .text(labelText);

        label.exit().transition(transition).style('opacity', 0).remove();
    }

    _renderNodes(nodes: LayoutNode[], transition: D3Transition, d3: D3Module): void {
        const self = this;
        // Non-null: _setupSvg() appends the layer before the first render.
        const node = this._nodeLayer!.selectAll<SVGGElement, LayoutNode>('g.d3sg-node')
            .data(nodes, d => d.data.id);

        const nodeEnter = node.enter()
            .append('g')
            .attr('class', d => this._nodeClass(d))
            .attr('transform', d => {
                const p = this._startPos(d.data.id);
                return `translate(${p.x},${p.y}) scale(0.85)`;
            })
            .style('opacity', 0)
            // Every node is clickable now (select + proof-term sync), not just the
            // collapsible operators — so they all get the hand cursor.
            .style('cursor', 'pointer')
            .on('click', function (event, d) {
                event.stopPropagation();
                self._handleNodeClick(d, event);
            })
            .on('mouseenter', function (event, d) {
                if (self.onNodeHover) self.onNodeHover(d.data.id, d.data, this);
            })
            .on('mouseleave', function () {
                if (self.onNodeHover) self.onNodeHover(null, null, null);
            });

        nodeEnter.each(function (d) { self._drawNode(d3.select(this), d); });

        nodeEnter.transition(transition)
            .attr('transform', d => `translate(${d.x},${d.y}) scale(1)`)
            .style('opacity', 1);

        // Update
        const nodeUpdate = node.merge(nodeEnter);
        nodeUpdate.attr('class', d => this._nodeClass(d));
        nodeUpdate.each(function (d) { self._drawNode(d3.select(this), d); });
        nodeUpdate.transition(transition)
            .attr('transform', d => `translate(${d.x},${d.y}) scale(1)`)
            .style('opacity', 1);

        // Exit
        node.exit()
            .transition(transition)
            .attr('transform', () => {
                const p = this._startPos(this._lastInteractionId);
                return `translate(${p.x},${p.y}) scale(0.85)`;
            })
            .style('opacity', 0)
            .remove();
    }

    _groupKatexWords(base: HTMLElement): void {
        const text = base.textContent;
        base.innerHTML = '';
        // Non-null: textContent is null only for document/doctype nodes.
        const parts = text!.split(/(\s+)/);
        for (const part of parts) {
            if (/^\s+$/.test(part)) {
                base.appendChild(document.createTextNode(' '));
            } else if (part) {
                const span = document.createElement('span');
                span.textContent = part;
                span.style.whiteSpace = 'nowrap';
                base.appendChild(span);
            }
        }
    }

    _renderAnnotationOverlay(): void {
        const el = this._annotationOverlay;
        if (!el) return;
        el.innerHTML = '';
        const graph = this._graph;
        if (!graph || !graph.nodes) return;
        const annotations = graph.nodes.filter(n => n.type === 'annotation');
        if (!annotations.length) return;
        const style = this._nodeStyle('annotation');
        for (const ann of annotations) {
            const card = document.createElement('div');
            card.className = 'd3sg-anno-card';
            card.style.background = style.fill || 'rgba(42,37,24,0.85)';
            card.style.borderColor = style.stroke || '#8d6e63';
            card.style.color = style.color || '#d7ccc8';
            if (style.strokeWidth) card.style.borderWidth = style.strokeWidth + 'px';
            if (style.fontSize) card.style.fontSize = style.fontSize + 'px';
            const latex = ann.latex || ann.label || '';
            const content = document.createElement('span');
            content.className = 'd3sg-anno-content';
            if (this.katex && latex) {
                try {
                    this.katex.render(latex, content, { throwOnError: false, displayMode: false });
                } catch (_) {
                    content.textContent = latex;
                }
            } else {
                content.textContent = latex;
            }
            card.appendChild(content);
            const aiBtn = makeAiAskButton('d3sg-anno-ai-btn', 'Ask AI about this annotation',
                () => 'Can you explain this annotation:\n' + latex);
            card.appendChild(aiBtn);
            el.appendChild(card);
        }
    }

    _renderEdgeLegend(layoutEdges: LayoutLink[] | null | undefined): void {
        const el = this._edgeLegend;
        if (!el) return;
        el.innerHTML = '';

        const theme = this._theme;
        const styled = theme?.edgeStyles && typeof theme.edgeStyles === 'object'
            ? theme.edgeStyles : {};

        const present = new Set();
        for (const e of layoutEdges || []) {
            if (e.semantic) present.add(e.semantic);
        }

        const rows: { semantic: EdgeSemantic; label: string; style: GraphEdgeStyle }[] = [];
        for (const [semantic, label] of EDGE_SEMANTIC_LABELS) {
            const s = styled[semantic];
            if (!s) continue;
            if (present.size > 0 && !present.has(semantic)) continue;
            rows.push({ semantic, label, style: s });
        }

        if (!rows.length) {
            el.classList.add('hidden');
            return;
        }

        const title = document.createElement('div');
        title.className = 'd3sg-edge-legend-title';
        title.textContent = 'Edges';
        el.appendChild(title);

        for (const row of rows) {
            const item = document.createElement('div');
            item.className = 'd3sg-edge-legend-item';

            const swatch = document.createElement('span');
            swatch.className = 'd3sg-edge-legend-swatch';
            const stroke = row.style.stroke || 'currentColor';
            const width = Number(row.style.strokeWidth || 2);
            const arrow = row.style.arrow || '-->';
            swatch.style.setProperty('--legend-stroke', stroke);
            swatch.style.setProperty('--legend-stroke-width', `${width}px`);
            swatch.dataset.arrow = arrow;
            item.appendChild(swatch);

            const lbl = document.createElement('span');
            lbl.className = 'd3sg-edge-legend-label';
            lbl.textContent = row.label;
            item.appendChild(lbl);

            el.appendChild(item);
        }
        el.classList.remove('hidden');
    }

    _nodeClass(d: LayoutNode): string {
        const kind = d.data.type;
        const isOp = kind === 'operator' || kind === 'relation' || kind === 'function';
        const base = isOp ? 'op' : 'var';
        const collapsed = d.data._collapsed ? ' collapsed' : '';
        const selected = this._selectedNodeIds.has(d.data.id) ? ' selected' : '';
        const active = d.data.id === this._activeNodeId ? ' active' : '';
        return `d3sg-node d3sg-${base}${collapsed}${selected}${active}`;
    }

    _isCollapsible(d: LayoutNode): boolean | undefined {
        const kind = d.data.type;
        return (kind === 'operator' || kind === 'relation' || kind === 'function') &&
            (d.data._childIds && d.data._childIds.length > 0);
    }

    _handleNodeClick(d: { data: RenderNode }, event: NodeClickModifiers): void {
        const nodeId = d.data.id;
        const multiSelect = event && (event.metaKey || event.ctrlKey);

        if (multiSelect) {
            if (this._selectedNodeIds.has(nodeId)) {
                this._selectedNodeIds.delete(nodeId);
                // Cast + non-null: `Array.prototype.at` is ES2022 and this
                // project compiles against lib ES2020, so the array type has no
                // `at`; every browser that runs this build does. The `!` is
                // guarded by the `.size` test on the same line.
                this._activeNodeId = this._selectedNodeIds.size
                    ? ([...this._selectedNodeIds] as unknown as { at(i: number): string | undefined }).at(-1)! : null;
            } else {
                this._selectedNodeIds.add(nodeId);
                this._activeNodeId = nodeId;
            }
        } else {
            if (this._selectedNodeIds.size <= 1 && this._activeNodeId === nodeId) {
                this._activeNodeId = null;
                this._selectedNodeIds.clear();
            } else {
                this._activeNodeId = nodeId;
                this._selectedNodeIds.clear();
                this._selectedNodeIds.add(nodeId);
            }
        }

        this._applyHighlight();
        if (this.onNodeClick) {
            this.onNodeClick(nodeId, d.data, new Set(this._selectedNodeIds), multiSelect);
        }
    }

    _handleChevronClick(d: LayoutNode): void {
        const nodeId = d.data.id;
        if (this._collapsed.has(nodeId)) {
            this._collapsed.delete(nodeId);
        } else {
            this._collapsed.add(nodeId);
        }
        this._renderGraph(nodeId);
    }

    /** Anchor (in graph coordinates) for the chevron — the node-edge midpoint
     *  on the outgoing side of the flow. The button itself is centred on it. */
    _chevronAnchor(shape: NodeShape): Point {
        const dir = this.direction;
        if (shape.type === 'rect' || shape.type === 'stadium') {
            if (dir === 'left-right')  return { x: shape.hw, y: 0 };
            if (dir === 'right-left')  return { x: -shape.hw, y: 0 };
            if (dir === 'bottom-up')   return { x: 0, y: -shape.hh };
            return { x: 0, y: shape.hh };
        }
        const r = shape.r || 26;
        if (dir === 'left-right')  return { x: r, y: 0 };
        if (dir === 'right-left')  return { x: -r, y: 0 };
        if (dir === 'bottom-up')   return { x: 0, y: -r };
        return { x: 0, y: r };
    }

    /** Anchor for the chart / analysis buttons — the node-edge midpoint on the
     *  incoming side, i.e. opposite the chevron. */
    _chartBtnAnchor(shape: NodeShape): Point {
        const a = this._chevronAnchor(shape);
        return { x: -a.x, y: -a.y };
    }

    /** Transform for a node UI button: pinned at its graph-space anchor but
     *  counter-scaled by the zoom factor so it keeps a constant on-screen
     *  size (see UI_BTN_SIZE). `dy` stacks buttons in screen pixels. */
    _uiBtnTransform(ax: number, ay: number, dy: number): string {
        const k = (this._currentTransform && this._currentTransform.k) || 1;
        // Capped at 6× so the far-zoomed-out buttons cannot balloon the
        // viewport bbox that zoomToFit measures. At the 0.15 zoom floor they
        // still render ~16px — comfortably clickable.
        const s = Math.min(1 / k, UI_BTN_MAX_SCALE);
        let t = `translate(${ax},${ay}) scale(${s})`;
        if (dy) t += ` translate(0,${dy})`;
        return t;
    }

    /** Create a zoom-invariant button group centred on (ax, ay). Returns an
     *  inner <g> whose coordinate system is the legacy 14×14 icon box with
     *  its origin at the box's top-left, so icon paths stay unchanged. */
    _uiBtnGroup(
        group: D3Sel,
        cls: string,
        ax: number,
        ay: number,
        dy: number,
        onClick: (this: SVGGElement, event: MouseEvent) => void,
    ): { g: D3.Selection<SVGGElement, unknown, null, undefined>; box: D3.Selection<SVGGElement, unknown, null, undefined> } {
        const g = group.append('g')
            .attr('class', `${cls} d3sg-ui-btn`)
            .attr('data-ax', ax)
            .attr('data-ay', ay)
            .attr('data-dy', dy || 0)
            .attr('transform', this._uiBtnTransform(ax, ay, dy))
            .on('click', onClick);
        const half = UI_BTN_SIZE / 2;
        const box = g.append('g')
            .attr('transform', `translate(${-half},${-half}) scale(${UI_BTN_SIZE / 14})`);
        return { g, box };
    }

    /** Re-apply the counter-scale to every node UI button. Called on zoom so
     *  the buttons never shrink out of reach at low zoom levels. */
    _rescaleUiBtns(): void {
        if (!this._viewport) return;
        const self = this;
        this._viewport.selectAll<SVGGElement, unknown>('.d3sg-ui-btn').attr('transform', function () {
            // Non-null: _uiBtnGroup sets all three data-* attributes on every
            // element carrying the .d3sg-ui-btn class this selects.
            return self._uiBtnTransform(
                +this.getAttribute('data-ax')! || 0,
                +this.getAttribute('data-ay')! || 0,
                +this.getAttribute('data-dy')! || 0,
            );
        });
    }

    _appendChevron(group: D3Sel, d: LayoutNode, isCollapsed: boolean): D3Sel {
        const shape = this._nodeShape(d);
        const anchor = this._chevronAnchor(shape);
        const self = this;
        const sz = 14;
        const { g, box } = this._uiBtnGroup(group, 'd3sg-chevron', anchor.x, anchor.y, 0,
            function (event) {
                event.stopPropagation();
                self._handleChevronClick(d);
            });
        box.append('rect')
            .attr('x', 0).attr('y', 0)
            .attr('width', sz).attr('height', sz)
            .attr('rx', 2)
            .attr('fill', '#1a2440')
            .attr('stroke', '#a8c5ff')
            .attr('stroke-width', 1);
        box.append('text')
            .attr('x', sz / 2).attr('y', sz / 2 + 1)
            .attr('text-anchor', 'middle')
            .attr('dominant-baseline', 'middle')
            .attr('font-size', '11px')
            .attr('fill', '#a8c5ff')
            .text(isCollapsed ? '+' : '−');
        return g;
    }

    _appendChartBtn(group: D3Sel, d: LayoutNode): D3Sel {
        const shape = this._nodeShape(d);
        const anchor = this._chartBtnAnchor(shape);
        const self = this;
        const sz = 14;
        const { g, box } = this._uiBtnGroup(group, 'd3sg-chart-btn', anchor.x, anchor.y, 0,
            function (event) {
                event.stopPropagation();
                if (self.onChartClick) self.onChartClick(d.data.id, d.data, this);
            });
        g.append('title').text('Plot this expression');
        box.append('rect')
            .attr('x', 0).attr('y', 0)
            .attr('width', sz).attr('height', sz)
            .attr('rx', 2)
            .attr('fill', '#1a2440')
            .attr('stroke', '#42a5f5')
            .attr('stroke-width', 1);
        box.append('path')
            .attr('d', `M3,${sz-3} L5,5 L8,8 L${sz-3},3`)
            .attr('fill', 'none')
            .attr('stroke', '#42a5f5')
            .attr('stroke-width', 1.5)
            .attr('stroke-linecap', 'round')
            .attr('stroke-linejoin', 'round');
        return g;
    }

    /** Function-Analysis button (ƒ) — sits beside the chart button; opens
     *  the full-page expert analysis for this node's subexpr. */
    _appendFaBtn(group: D3Sel, d: LayoutNode): D3Sel {
        const shape = this._nodeShape(d);
        const anchor = this._chartBtnAnchor(shape);
        const self = this;
        const sz = 14;
        // Stack under the chart button (in screen pixels, so the gap holds at
        // any zoom) so both stay clickable.
        const { g, box } = this._uiBtnGroup(group, 'd3sg-fa-btn', anchor.x, anchor.y,
            UI_BTN_SIZE + UI_BTN_GAP,
            function (event) {
                event.stopPropagation();
                if (self.onFaClick) self.onFaClick(d.data.id, d.data, this);
            });
        g.append('title').text('Function analysis');
        box.append('rect')
            .attr('x', 0).attr('y', 0)
            .attr('width', sz).attr('height', sz)
            .attr('rx', 2)
            .attr('fill', '#1a2440')
            .attr('stroke', '#ffa726')
            .attr('stroke-width', 1);
        // Axes + a curve settling toward the horizontal — the same idea as
        // icons.js FUNCTION_ANALYSIS_ICON, but the dashed asymptote is
        // dropped: at 14px it reads as specks rather than a line.
        box.append('path')                                 // axes (L)
            .attr('d', 'M3.5,2.8 V10.5 H11.5')
            .attr('fill', 'none')
            .attr('stroke', '#ffa726')
            .attr('stroke-width', 1.2)
            .attr('stroke-linecap', 'square');
        box.append('path')                                 // decaying curve
            .attr('d', 'M5.2,4 C5.9,8 7.2,9 10.6,9.2')
            .attr('fill', 'none')
            .attr('stroke', '#ffa726')
            .attr('stroke-width', 1.2)
            .attr('stroke-linecap', 'butt');
        return g;
    }

    _drawNode(group: D3Sel, d: LayoutNode): void {
        group.selectAll('*').remove();
        const data = d.data;
        const isOp = data.type === 'operator' || data.type === 'relation' || data.type === 'function';
        const style = this._nodeStyle(data);

        const invisible = (!style.fill || style.fill === 'none') &&
                           (!style.stroke || style.stroke === 'none');

        if (data._collapsed) {
            const label = data.subexpr || data.label || data.id;
            const estimatedWidth = Math.max(100, Math.min(260, label.length * 7 + 30));
            const tile = group.append('rect')
                .attr('class', invisible ? 'd3sg-hit-target' : 'd3sg-tile-bg')
                .attr('x', -estimatedWidth / 2)
                .attr('y', -24)
                .attr('width', estimatedWidth)
                .attr('height', 48)
                .attr('rx', 6);
            if (invisible) {
                tile.style('fill', 'transparent').style('stroke', 'none');
            } else {
                tile.attr('fill', style.fill || '').attr('stroke', style.stroke || '');
            }

            const measured = this._renderLabel(group, data, estimatedWidth, true, style);

            // Resize tile to fit measured KaTeX content.
            if (measured) {
                const padX = 24, padY = 16;
                const tileW = Math.max(estimatedWidth, measured.width + padX);
                const tileH = Math.max(48, measured.height + padY);
                tile.attr('x', -tileW / 2)
                    .attr('width', tileW)
                    .attr('y', -tileH / 2)
                    .attr('height', tileH);
            }

            this._appendChevron(group, d, true);
            if (data.subexpr || data.chartScript) {
                this._appendChartBtn(group, d);
                if (data.subexpr) this._appendFaBtn(group, d);
            }
            return;
        }

        let labelWidth = 52;

        if (invisible) {
            const bw = 56, bh = 36;
            group.append('rect')
                .attr('class', 'd3sg-hit-target')
                .attr('x', -bw / 2)
                .attr('y', -bh / 2)
                .attr('width', bw)
                .attr('height', bh)
                .attr('rx', 4)
                .style('fill', 'transparent')
                .style('stroke', 'none');
            labelWidth = 56;
        } else {
            const shapeName = style.shape || (isOp ? 'hexagon' : 'circle');
            this._drawShape(group, shapeName, style, isOp);
            labelWidth = (shapeName === 'rect' || shapeName === 'rectangle') ? 60
                       : shapeName === 'stadium' ? 68
                       : 56;
        }

        this._renderLabel(group, data, labelWidth, false, style);

        if (isOp && data._childIds && data._childIds.length > 0) {
            this._appendChevron(group, d, false);
        }
        if (data.subexpr || data.chartScript) {
            this._appendChartBtn(group, d);
            if (data.subexpr) this._appendFaBtn(group, d);
        }
    }

    _drawShape(group: D3Sel, shapeName: string, style: GraphNodeStyle, isOp: boolean): void {
        const fill = style.fill || '';
        const stroke = style.stroke || '';
        const cls = isOp ? 'd3sg-op-bg' : 'd3sg-var-bg';

        switch (shapeName) {
            case 'hexagon': {
                const r = 28;
                const pts = Array.from({ length: 6 }, (_, i) => {
                    const a = (Math.PI / 3) * i - Math.PI / 6;
                    return `${r * Math.cos(a)},${r * Math.sin(a)}`;
                }).join(' ');
                group.append('polygon').attr('class', cls)
                    .attr('points', pts).attr('fill', fill).attr('stroke', stroke);
                break;
            }
            case 'octagon': {
                const r = 28;
                const pts = Array.from({ length: 8 }, (_, i) => {
                    const a = (Math.PI / 4) * i - Math.PI / 8;
                    return `${r * Math.cos(a)},${r * Math.sin(a)}`;
                }).join(' ');
                group.append('polygon').attr('class', cls)
                    .attr('points', pts).attr('fill', fill).attr('stroke', stroke);
                break;
            }
            case 'diamond': {
                const r = 32;
                const pts = `0,${-r} ${r},0 0,${r} ${-r},0`;
                group.append('polygon').attr('class', cls)
                    .attr('points', pts).attr('fill', fill).attr('stroke', stroke);
                break;
            }
            case 'rect': case 'rectangle': {
                const hw = 32, hh = 22;
                group.append('rect').attr('class', cls)
                    .attr('x', -hw).attr('y', -hh)
                    .attr('width', hw * 2).attr('height', hh * 2)
                    .attr('rx', 4)
                    .attr('fill', fill).attr('stroke', stroke);
                break;
            }
            case 'stadium': {
                const hw = 36, hh = 20;
                group.append('rect').attr('class', cls)
                    .attr('x', -hw).attr('y', -hh)
                    .attr('width', hw * 2).attr('height', hh * 2)
                    .attr('rx', hh)
                    .attr('fill', fill).attr('stroke', stroke);
                break;
            }
            case 'circle': default: {
                const r = isOp ? 28 : 26;
                group.append('circle').attr('class', cls)
                    .attr('r', r).attr('fill', fill).attr('stroke', stroke);
                break;
            }
        }
    }

    _operatorLatex(data: RenderNode): string {
        const op = data.op;
        if (!op) return `\\text{${data.id || '?'}}`;
        if (OPERATOR_LATEX[op]) return OPERATOR_LATEX[op];
        if (op === 'power') {
            const exp = data.exponent;
            if (exp != null && String(exp) === '-1') return `\\dfrac{1}{(\\cdot)}`;
            return exp ? `(\\cdot)^{${exp}}` : `(\\cdot)^{\\cdot}`;
        }
        if (op === 'derivative' || op === 'partial_derivative') {
            const d = op === 'partial_derivative' ? '\\partial' : 'd';
            const wrt = data.with_respect_to;
            if (wrt && (!data._childIds || data._childIds.length <= 1))
                return `\\frac{${d}}{${d}${wrt}}`;
            return `\\frac{${d}}{${d}\\cdot}`;
        }
        if (op === 'integral' || op === 'closed_integral') {
            const cmd = OPERATOR_LATEX[op];
            const wrt = data.with_respect_to;
            const lb = data._lowerBoundLabel || '';   // resolved bound values
            const ub = data._upperBoundLabel || '';   // (not raw bound node ids)
            // The differential (``dx``) is its own child node, reached by the
            // ``wrt`` edge — keep the sign glyph bare (``∫`` / ``∫_a^b``) so the
            // variable isn't duplicated, mirroring the derivative ``d/d·``
            // placeholder. Only graphs without a differential node fall back to
            // embedding ``d{wrt}``.
            const diff = (!data._hasDifferentialChild && wrt) ? ` d${wrt}` : '';
            if (lb && ub) return `${cmd}_{${lb}}^{${ub}}${diff}`;
            return `${cmd}${diff}`;
        }
        if (op === 'sum' || op === 'product') {
            // Non-null: both keys have OPERATOR_LATEX entries.
            const cmd = OPERATOR_LATEX[op]!;
            const wrt = data.with_respect_to;
            if (wrt) return `${cmd}_{${wrt}}`;
            return cmd;
        }
        return `\\text{${op.replace(/\\/g, '\\\\').replace(/_/g, '\\_')}}`;
    }

    /**
     * Render a node label via KaTeX (or plain text fallback).
     *
     * Returns ``{width, height}`` of the measured KaTeX content so the
     * caller can resize the background shape to fit, or ``null`` when the
     * plain-text fallback was used.
     */
    _renderLabel(
        group: D3Sel,
        data: RenderNode,
        maxWidth: number,
        isCollapsed: boolean,
        style: GraphNodeStyle = {},
    ): { width: number; height: number } | null {
        let latex = isCollapsed
            ? (data.subexpr || data.latex || null)
            : (data.latex || null);
        const textColor = style.color || null;
        const isOp = OP_KINDS.has(data.type);

        // Operator/function nodes always render via KaTeX for consistent
        // color handling.  Use OPERATOR_LATEX for proper LaTeX commands;
        // generate dynamic LaTeX for power/derivative; fall back to the
        // plain op name wrapped in \text{} only as a last resort.
        if (!latex && isOp && this.katex) {
            latex = this._operatorLatex(data);
        }

        if (latex && data.type === 'function' && !isCollapsed
            && !latex.includes('\\cdot') && !latex.includes('·')) {
            const arity = (data._childIds || []).length || 1;
            const dots = _arityDots(arity, data._hasConditionEdge, data._hasAssertionEdge, '\\cdot');
            latex = `${latex}(${dots})`;
        }

        if (latex && this.katex) {
            const span = document.createElement('span');
            let ok = false;
            try {
                this.katex.render('\\displaystyle ' + latex, span, { throwOnError: false, displayMode: false });
                ok = true;
            } catch (_) { /* fallback below */ }

            // Measure the rendered content offscreen so we can size the
            // foreignObject (and the caller's background shape) to fit.
            let measuredW = maxWidth, measuredH = 28;
            if (ok) {
                span.style.position = 'absolute';
                span.style.visibility = 'hidden';
                span.style.whiteSpace = 'nowrap';
                document.body.appendChild(span);
                const bbox = span.getBoundingClientRect();
                measuredW = bbox.width;
                measuredH = bbox.height;
                document.body.removeChild(span);
                span.style.position = '';
                span.style.visibility = '';
                span.style.whiteSpace = '';
            }

            const foW = Math.max(maxWidth, measuredW + 8);
            const foH = Math.max(28, measuredH + 4);

            const fo = group.append('foreignObject')
                .attr('x', -foW / 2)
                .attr('y', -foH / 2)
                .attr('width', foW)
                .attr('height', foH)
                .attr('class', 'd3sg-label-fo');

            const div = fo.append('xhtml:div')
                .attr('class', 'd3sg-katex-host')
                .style('display', 'flex')
                .style('justify-content', 'center')
                .style('align-items', 'center')
                .style('width', '100%')
                .style('height', '100%');
            if (textColor) div.style('color', textColor);

            if (ok) {
                if (data.emoji && !isOp) {
                    const emojiSpan = document.createElement('span');
                    emojiSpan.textContent = data.emoji;
                    emojiSpan.style.marginRight = '4px';
                    // Cast: `append('xhtml:div')` is not one of d3's known tag
                    // names, so the selection's element type widens to BaseType.
                    (div.node() as HTMLDivElement).appendChild(emojiSpan);
                }
                (div.node() as HTMLDivElement).appendChild(span);
                return { width: measuredW, height: measuredH };
            } else {
                div.text(data.label || data.id);
                return null;
            }
        } else {
            const text = getNodeLabel(data, this.labels);
            const label = group.append('text')
                .attr('class', 'd3sg-label')
                .attr('text-anchor', 'middle')
                .attr('dominant-baseline', 'middle')
                .attr('font-size', isCollapsed ? '14px' : '17px')
                .text(text);
            if (textColor) label.attr('fill', textColor);
            return null;
        }
    }

    _applyHighlight(): void {
        if (!this._svg) return;

        // Non-null throughout: the three layers are appended by _setupSvg()
        // alongside _svg, so a live _svg implies all three exist.
        this._nodeLayer!.selectAll<SVGGElement, LayoutNode>('g.d3sg-node')
            .attr('class', d => this._nodeClass(d));

        if (!this._selectedNodeIds.size) {
            this._nodeLayer!.selectAll('g.d3sg-node').style('opacity', 1);
            this._linkLayer!.selectAll('path.d3sg-link').style('opacity', 1);
            this._labelLayer!.selectAll('text.d3sg-edge-label').style('opacity', 1);
            return;
        }

        const upstream = new Set<string>();
        for (const id of this._selectedNodeIds) {
            for (const n of this._getUpstream(id)) upstream.add(n);
        }

        this._nodeLayer!.selectAll<SVGGElement, LayoutNode>('g.d3sg-node').style('opacity', d =>
            upstream.has(d.data.id) ? 1 : 0.30
        );

        this._linkLayer!.selectAll<SVGPathElement, LayoutLink>('path.d3sg-link').style('opacity', d =>
            upstream.has(d.source.data.id) && upstream.has(d.target.data.id) ? 1 : 0.25
        );

        this._labelLayer!.selectAll<SVGTextElement, LayoutLink>('text.d3sg-edge-label').style('opacity', d =>
            upstream.has(d.source.data.id) && upstream.has(d.target.data.id) ? 1 : 0.25
        );
    }

    _getUpstream(nodeId: string): Set<string> {
        // In our tree, "upstream" = the node itself plus all its descendants
        // (since edges point from leaves to root, upstream means the subtree
        // that feeds into this node).
        const visited = new Set<string>();
        // Non-null: _applyHighlight only reaches here with a rendered graph.
        const edges = this._graph!.edges || [];
        const queue = [nodeId];
        while (queue.length) {
            // Non-null: the loop condition guarantees a non-empty queue.
            const cur = queue.shift()!;
            if (visited.has(cur)) continue;
            visited.add(cur);
            for (const e of edges) {
                if (e.to === cur && !visited.has(e.from)) queue.push(e.from);
            }
        }
        return visited;
    }
}
