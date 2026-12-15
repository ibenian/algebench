// ============================================================
// cy-view.ts — the Cytoscape VIEW: renders a GraphViewModel and turns user
// gestures into view-model calls. It is the only module that touches
// Cytoscape, and Cytoscape is never the source of truth: every element it
// holds is derived from the engine through the view model, and is re-derived
// when the view is rebuilt.
//
// Cytoscape is bundled by Vite (never loaded from a CDN) and imported lazily
// here, so it becomes its own chunk that downloads only when a graph is first
// shown.
//
// Sync is incremental: a ViewPatch adds/removes/updates exactly the elements
// it names inside one cy.batch(). New nodes are placed around the node they
// grew from (ringPlacement) and existing nodes never move unless the user asks
// for a re-layout.
// ============================================================

import { MOVE_KEYS, type Move } from '/graph-explorer/walk.js';

/** What walk mode shows: where the walker stands, its moves (in number order), the aimed one, visited concepts and trail links. */
/** What route mode shows: the stops picked, the shortest path through them, and where along it the learner is. */
export interface RouteView { stops: string[]; nodes: string[]; edges: string[]; here: string | null }
export interface WalkView { here: string; moves: Move[]; aim: string | null; visited: ReadonlySet<string>; trail: ReadonlySet<string> }
import { dimDepth, graphViewSettings, hopDistances, hoverOpacity } from '/graph-explorer/hover-dim.js';
import type { Core, ElementDefinition, NodeSingular, StylesheetJson } from 'cytoscape';
import type { GraphViewModel, ViewPatch } from '/graph-explorer/view-model.js';
import { classToken, type GraphTypeAdapter } from '/graph-explorer/graph-type.js';
import { ringPlacement, toCyEdge, toCyNode } from '/graph-explorer/cy-elements.js';

type CytoscapeFactory = typeof import('cytoscape');

/** Fit never zooms in past this, so a handful of nodes isn't drawn huge. */
/** Below this zoom only the focus and the selected node keep their +/− button:
 *  one on every dot would bury a zoomed-out graph. */
const TOGGLE_MIN_ZOOM = 0.6;
const FIT_MAX_ZOOM = 1.5;
let cytoscapePromise: Promise<CytoscapeFactory> | null = null;

/** Load Cytoscape once (a separate bundle chunk). */
export function loadCytoscape(): Promise<CytoscapeFactory> {
    if (!cytoscapePromise) {
        cytoscapePromise = import('cytoscape').then((m) => (m as unknown as { default: CytoscapeFactory }).default ?? m);
        cytoscapePromise.catch(() => { cytoscapePromise = null; });
    }
    return cytoscapePromise;
}

export interface CyViewOptions {
    reducedMotion?: () => boolean;
    /** Zoom changed (percent, rounded) — drives the toolbar's live zoom label. */
    onZoom?: (percent: number) => void;
    /** Called once the first render (and layout) is done. */
    onReady?: () => void;
    /** A concept Shift/⌘/Ctrl-clicked: added to (or dropped from) a route's stops instead of selected. */
    onMultiTap?: (id: string) => void;
    /** The empty canvas clicked (before the selection falls back to the focus). */
    onBackgroundTap?: () => void;
    /** Each node's overlay class while an overlay is on (null: off). */
    overlayClass?: () => ((id: string) => string) | null;
}

/** Resolve the app's theme tokens into concrete colours Cytoscape can use. */
function themeColors(el: HTMLElement): Record<string, string> {
    const cs = getComputedStyle(el);
    const v = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
    return {
        text: v('--text-color', '#e8e6da'),
        muted: v('--muted-color', '#97a29a'),
        panel: v('--panel-bg', '#1e2621'),
        page: v('--page-bg', '#161c19'),
        accent: v('--accent-color', '#d9a441'),
        problem: v('--code-keyword', '#d9a441'),
        ds: v('--code-builtin', '#8fb8c9'),
        technique: v('--code-function', '#a9c47f'),
        invariant: v('--code-decorator', '#c49bd8'),
        analysis: v('--code-constant', '#d48f6a'),
        masteryHigh: v('--mastery-high', '#63b878'),
        masteryMid: v('--mastery-mid', '#e3b341'),
        masteryLow: v('--mastery-low', '#d1604d'),
        font: v('--font-body', 'sans-serif'),
        // The neon "tube": the accent pushed most of the way to white, so the
        // core reads as lit even on the light theme.
        neon: mixHex(v('--accent-color', '#d9a441'), '#ffffff', 0.6),
        // Neon text: on dark, light text with an accent glow; on paper that
        // washes out, so dark accent text with a light glow instead.
        ...(document.documentElement.dataset.theme === 'light'
            ? { neonText: v('--accent-color', '#9a6d1c'), neonTextGlow: mixHex(v('--accent-color', '#9a6d1c'), '#ffffff', 0.75) }
            : { neonText: mixHex(v('--accent-color', '#d9a441'), '#ffffff', 0.6), neonTextGlow: v('--accent-color', '#d9a441') }),
    };
}

/** Mix two #rrggbb colours (t = share of `b`). Falls back to `a` on anything else. */
function mixHex(a: string, b: string, t: number): string {
    const p = (h: string) => /^#[0-9a-f]{6}$/i.test(h) ? [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) : null;
    const x = p(a), y = p(b);
    if (!x || !y) return a;
    return '#' + x.map((v, i) => Math.round(v + (y[i]! - v) * t).toString(16).padStart(2, '0')).join('');
}

export function buildStylesheet(c: Record<string, string>): StylesheetJson {
    return [
        // Compact filled shapes with the label underneath: dense enough to stay
        // readable in a narrow embedded panel, and the shape carries the
        // category for colour-blind readers (legend in the details panel).
        { selector: 'node', style: {
            'shape': 'ellipse', 'width': 20, 'height': 20,
            // Halo (underlay) and highlight (overlay) follow the node's own
            // outline — Cytoscape offers only ellipse or round-rectangle, so
            // the round-ish shapes get ellipse and problem nodes (below) get
            // round-rectangle; never an oval around a box or a box around a dot.
            'overlay-shape': 'ellipse', 'underlay-shape': 'ellipse',
            'background-color': c.muted!, 'border-width': 2, 'border-color': c.page!,
            'label': 'data(display)', 'color': c.text!, 'font-family': c.font!, 'font-size': 11,
            'text-valign': 'bottom', 'text-halign': 'center', 'text-margin-y': 4,
            'text-wrap': 'wrap', 'text-max-width': '110px',
            'text-background-color': c.page!, 'text-background-opacity': 0.7, 'text-background-padding': '1px',
            'min-zoomed-font-size': 5,
            // The label is part of the target: hovering / clicking a concept's
            // name acts on the concept. Small shapes (a 22px diamond) are
            // otherwise easy to slip off, which made the cursor flicker.
            'text-events': 'yes',
            'transition-property': 'border-color, border-width, background-color, opacity', 'transition-duration': 160,
        } },
        { selector: 'node.cat-problem', style: { 'background-color': c.problem!, 'shape': 'round-rectangle', 'width': 24, 'height': 18,
            'overlay-shape': 'round-rectangle', 'underlay-shape': 'round-rectangle' } as never },
        { selector: 'node.cat-data-structure', style: { 'background-color': c.ds! } },
        { selector: 'node.cat-technique', style: { 'background-color': c.technique!, 'shape': 'round-triangle' } },
        { selector: 'node.cat-invariant', style: { 'background-color': c.invariant!, 'shape': 'diamond', 'width': 22, 'height': 22 } },
        { selector: 'node.cat-analysis', style: { 'background-color': c.analysis!, 'shape': 'round-pentagon' as never } },
        // Mastery colours (mastery.ts), over the category's. Never met is an
        // empty outline, so a blank map reads as blank; met but untested is
        // filled grey. Before the state styles: focus, selection and routes keep their borders.
        { selector: 'node.ov-mastery-high', style: { 'background-color': c.masteryHigh! } },
        { selector: 'node.ov-mastery-mid', style: { 'background-color': c.masteryMid! } },
        { selector: 'node.ov-mastery-low', style: { 'background-color': c.masteryLow! } },
        { selector: 'node.ov-mastery-met', style: { 'background-color': c.muted! } },
        { selector: 'node.ov-mastery-none', style: { 'background-color': c.page!, 'border-color': c.muted!, 'border-width': 1.5 } },
        { selector: 'node.runtime', style: { 'border-style': 'dashed', 'border-color': c.accent!, 'border-width': 2 } },
        { selector: 'node.expanded', style: { 'border-color': c.text!, 'border-width': 2 } },
        // The focus reads as a lit neon tube: a near-white core (border), a
        // crisp accent ring around it (outline) and a wide soft bloom
        // (underlay), with a glowing label. Cytoscape has no canvas blur, so
        // the glow is these three stacked layers; updateFocusGlow() pulses the
        // ring and bloom. Selection uses the TEXT colour, so "where I am"
        // (focus) and "what I'm inspecting" (selection) never look alike.
        { selector: 'node.focus', style: {
            'width': 34, 'height': 34, 'border-width': 3, 'border-color': c.neon!,
            'outline-color': c.accent!, 'outline-width': 4, 'outline-offset': 0, 'outline-opacity': 0.9,
            'underlay-color': c.accent!, 'underlay-opacity': 0.3, 'underlay-padding': 14,
            'color': c.neonText!, 'text-outline-color': c.neonTextGlow!, 'text-outline-width': 1.6, 'text-outline-opacity': 0.75,
            'text-background-opacity': 0,
            'font-weight': 'bold', 'font-size': 13, 'text-margin-y': 9, 'z-index': 10,
        } as never },
        { selector: 'node.cat-problem.focus', style: { 'width': 42, 'height': 30 } },
        { selector: 'node.selected', style: { 'border-color': c.text!, 'border-width': 3,
            'overlay-color': c.text!, 'overlay-opacity': 0.1, 'overlay-padding': 6 } },
        { selector: 'node.focus.selected', style: { 'border-color': c.neon!, 'border-width': 4 } },
        { selector: 'node.just-added', style: { 'overlay-color': c.accent!, 'overlay-opacity': 0.3, 'overlay-padding': 12 } },
        { selector: 'edge', style: {
            'width': 1.5, 'line-color': c.muted!, 'target-arrow-color': c.muted!, 'target-arrow-shape': 'triangle',
            'arrow-scale': 1, 'curve-style': 'bezier', 'label': 'data(label)', 'font-size': 9,
            'color': c.muted!, 'text-rotation': 'autorotate', 'text-background-color': c.page!,
            'text-background-opacity': 0.85, 'text-background-padding': '2px', 'font-family': c.font!,
            'min-zoomed-font-size': 7,
            'text-events': 'yes',                  // relationship labels are targets too
            'transition-property': 'line-color, width, opacity', 'transition-duration': 160,
        } },
        { selector: 'edge.kind-analysis', style: { 'line-style': 'dashed' } },
        { selector: 'edge.kind-association', style: { 'line-style': 'dotted', 'target-arrow-shape': 'none' } },
        { selector: 'edge.kind-structural', style: { 'target-arrow-shape': 'triangle-backcurve' } },
        { selector: 'edge.runtime', style: { 'line-color': c.accent!, 'target-arrow-color': c.accent! } },
        { selector: 'edge.incident', style: { 'line-color': c.text!, 'target-arrow-color': c.text!, 'width': 2.2, 'color': c.text! } },
        { selector: 'edge.selected', style: { 'line-color': c.accent!, 'target-arrow-color': c.accent!, 'width': 3, 'color': c.accent! } },
        // Walk mode (walk.ts): where the walker stands, the moves (numbered), the one aimed at, and the trail.
        { selector: 'node.walk-visited', style: { 'border-color': c.accent!, 'border-width': 2 } },
        { selector: 'node.walk-move', style: { 'label': 'data(walkLabel)', 'color': c.text!, 'font-weight': 'bold' } as never },
        { selector: 'node.walk-aim', style: { 'overlay-color': c.accent!, 'overlay-opacity': 0.35, 'overlay-padding': 10, 'color': c.accent! } },
        { selector: 'node.walk-here', style: { 'border-color': c.accent!, 'border-width': 5, 'width': 30, 'height': 30, 'z-index': 20,
            'underlay-color': c.accent!, 'underlay-opacity': 0.35, 'underlay-padding': 12 } as never },
        // Route mode: the shortest path through the chosen stops, and where along it the learner is.
        { selector: 'node.route-node', style: { 'border-color': c.accent!, 'border-width': 3 } },
        { selector: 'node.route-stop', style: { 'border-color': c.accent!, 'border-width': 4, 'border-style': 'double', 'width': 26, 'height': 26 } as never },
        { selector: 'node.route-here', style: { 'border-color': c.accent!, 'border-width': 5, 'width': 30, 'height': 30, 'z-index': 20,
            'underlay-color': c.accent!, 'underlay-opacity': 0.35, 'underlay-padding': 12 } as never },
        { selector: 'edge.route-edge', style: { 'line-color': c.accent!, 'target-arrow-color': c.accent!, 'width': 4, 'line-style': 'solid', 'color': c.accent!, 'z-index': 15 } as never },
        { selector: 'edge.walk-trail', style: { 'line-color': c.accent!, 'target-arrow-color': c.accent!, 'width': 3.5, 'line-style': 'solid' } },
        { selector: 'edge.walk-way', style: { 'line-color': c.accent!, 'target-arrow-color': c.accent!, 'width': 3, 'line-style': 'dashed', 'color': c.accent! } },
    ] as StylesheetJson;
}

export class CytoscapeGraphView<N, E> {
    private cy: Core | null = null;
    private readonly unsubs: (() => void)[] = [];
    private destroyed = false;
    private viewportTimer: ReturnType<typeof setTimeout> | null = null;
    private flashTimer: ReturnType<typeof setTimeout> | null = null;
    private wheelHandler: ((ev: WheelEvent) => void) | null = null;
    private currentLayout: { stop(): unknown } | null = null;
    /** The node currently glowing as the focus, and a token that ends its pulse loop. */
    private glowNode: NodeSingular | null = null;
    private glowGen = 0;
    private hoverNode: string | null = null;
    private hoverResetTimer: ReturnType<typeof setTimeout> | null = null;
    /** Hover highlight (hover-dim.ts): the concept the rest is faded around, and the deferred un-fade. */
    private dimAround: string | null = null;
    /** The concept clicked: the fade stays around it (the pointer gone too) until it is clicked again or the canvas is. */
    private dimPinned: string | null = null;
    /** Walk mode, as the explorer last drew it (null: not walking). */
    private walk: WalkView | null = null;
    /** Route mode, as the explorer last drew it (null: no route). */
    private route: RouteView | null = null;
    private dimTimer: ReturnType<typeof setTimeout> | null = null;
    /** HTML layer over the canvas holding each node's +/− (show/hide neighbours) button. */
    private toggleLayer: HTMLElement | null = null;
    private readonly toggles = new Map<string, HTMLButtonElement>();
    /** Work deferred while the container has no size (e.g. the Doc tab is hidden). */
    private pendingLayout = false;
    private pendingFit = false;
    private readonly container: HTMLElement;
    private readonly vm: GraphViewModel<N, E>;
    private readonly adapter: GraphTypeAdapter<N, E>;
    private readonly opts: CyViewOptions;
    /** Last applied patch counts — read by tests and the perf harness. */
    lastPatchStats = { added: 0, removed: 0, updated: 0, ms: 0 };

    constructor(container: HTMLElement, vm: GraphViewModel<N, E>, adapter: GraphTypeAdapter<N, E>, opts: CyViewOptions = {}) {
        this.container = container;
        this.vm = vm;
        this.adapter = adapter;
        this.opts = opts;
    }

    get core(): Core | null { return this.cy; }
    get isReady(): boolean { return !!this.cy; }

    private motion(): boolean { return !(this.opts.reducedMotion?.() ?? false); }

    /** Create the Cytoscape instance from the view model's current state. */
    async init(): Promise<void> {
        const cytoscape = await loadCytoscape();
        if (this.destroyed) return;
        const vm = this.vm;
        const engine = vm.engine;
        const missing: string[] = [];
        const elements: ElementDefinition[] = [];
        for (const id of vm.visibleNodes) {
            const n = engine.getNode(id);
            if (!n) continue;
            const pos = vm.positions.get(id);
            if (!pos) missing.push(id);
            elements.push(toCyNode(n, this.adapter, pos) as ElementDefinition);
        }
        for (const id of vm.visibleEdges) {
            const e = engine.getEdge(id);
            if (e) elements.push(toCyEdge(e, this.adapter) as ElementDefinition);
        }
        const cy = cytoscape({
            container: this.container,
            elements,
            style: buildStylesheet(themeColors(this.container)),
            layout: { name: 'preset' },
            // Same range and gestures as the semantic-graph view
            // (src/graph-panel/d3-semantic-graph.ts): wheel handling is ours.
            minZoom: 0.15,
            maxZoom: 5,
            userZoomingEnabled: false,
            boxSelectionEnabled: false,
            selectionType: 'single',
            autounselectify: true,      // selection is the VIEW MODEL's, drawn via classes
        });
        this.cy = cy;
        this.wireEvents(cy);
        this.createToggleLayer(cy);
        this.unsubs.push(vm.events.on('view', (p) => { this.applyPatch(p); this.refreshDim(); }));
        this.unsubs.push(vm.events.on('state', () => { this.syncState(); this.followFocus(); this.refreshDim(); }));
        let relaidOut = false;
        if (vm.focus !== null && vm.focus !== vm.layoutFocus && cy.nodes().nonempty()) {
            // The focus moved while this view was closed (lesson navigation, a
            // tutor call): arrange around the new focus instead of reusing the
            // old picture.
            relaidOut = true;
        } else if (missing.length === cy.nodes().length) {
            relaidOut = true;                                   // nothing placed yet
        } else if (missing.length) {
            // Some nodes have never been placed: put only those around the
            // focus, keep the placed ones where the user left them.
            this.placeAround(missing, vm.focus ?? undefined);
        }
        if (relaidOut) this.runLayout(false);                   // ends with its own fit
        else if (vm.viewport) cy.viewport({ zoom: vm.viewport.zoom, pan: vm.viewport.pan });
        else this.fit(false);
        this.syncState();
        this.opts.onZoom?.(Math.round(cy.zoom() * 100));
        this.opts.onReady?.();
    }

    /**
     * Wheel gestures, matching the semantic-graph view: a trackpad two-finger
     * scroll (pixel deltas, no Ctrl) PANS; a pinch (Ctrl+wheel), Ctrl+scroll
     * or a mouse wheel (line/page deltas) ZOOMS around the cursor.
     */
    private wireWheel(cy: Core): void {
        this.wheelHandler = (ev: WheelEvent) => {
            ev.preventDefault();
            if (!ev.ctrlKey && ev.deltaMode === 0) {
                cy.panBy({ x: -ev.deltaX, y: -ev.deltaY });
                return;
            }
            // d3-zoom's default wheelDelta, so both views zoom at the same rate.
            const delta = -ev.deltaY * (ev.deltaMode === 1 ? 0.05 : ev.deltaMode ? 1 : 0.002) * (ev.ctrlKey ? 10 : 1);
            const rect = this.container.getBoundingClientRect();
            const level = Math.max(cy.minZoom(), Math.min(cy.maxZoom(), cy.zoom() * Math.pow(2, delta)));
            cy.zoom({ level, renderedPosition: { x: ev.clientX - rect.left, y: ev.clientY - rect.top } });
        };
        this.container.addEventListener('wheel', this.wheelHandler, { passive: false });
        // Leaving the canvas straight from a concept sends no mouseout: un-fade here too.
        this.container.addEventListener('mouseleave', this.leaveHandler);
    }

    private readonly leaveHandler = (): void => { this.hoverNode = null; this.dimFor(null); };

    private wireEvents(cy: Core): void {
        this.wireWheel(cy);
        // Double-click the background → fit, as in the semantic-graph view.
        cy.on('dbltap', (ev) => { if (ev.target === cy) this.fit(); });
        cy.on('zoom', () => { this.opts.onZoom?.(Math.round(cy.zoom() * 100)); });
        cy.on('tap', 'node', (ev) => {
            const oe = ev.originalEvent as MouseEvent | undefined;
            if (oe && (oe.shiftKey || oe.metaKey || oe.ctrlKey) && this.opts.onMultiTap) { this.opts.onMultiTap(ev.target.id()); return; }
            const id = ev.target.id();
            this.dimPinned = this.walk || this.dimPinned === id ? null : id;
            this.vm.select({ kind: 'node', id });
            this.applyDim();
        });
        cy.on('tap', 'edge', (ev) => { this.dimPinned = null; this.vm.select({ kind: 'edge', id: ev.target.id() }); this.applyDim(); });
        cy.on('tap', (ev) => { if (ev.target === cy) { this.dimPinned = null; this.opts.onBackgroundTap?.(); this.vm.select(null); this.applyDim(); } });
        cy.on('dbltap', 'node', (ev) => {
            const id = ev.target.id();
            if (this.vm.isExpanded(id)) this.vm.collapse(id); else this.vm.expand(id);
        });
        // Discoverability: pointer cursor + a native tooltip saying what a
        // double-click will do on THIS concept.
        // A node, its label and the ends of its edges sit within a few pixels,
        // so moving inside a node fires mouseout/mouseover pairs; resetting the
        // cursor in between made it flicker hand ↔ pointer. Leaving is deferred
        // and cancelled by the next enter, and a node outranks its edges.
        cy.on('mouseover', 'node', (ev) => {
            this.hoverNode = ev.target.id();
            this.hoverHint('pointer', this.dblClickHint(this.hoverNode!));   // ! — just set
            this.dimFor(this.hoverNode);
        });
        cy.on('mouseover', 'edge', () => {
            if (this.hoverNode) { this.hoverHint('pointer', null); return; }   // keep the node's hint
            this.hoverHint('pointer', 'Click for relationship details');
        });
        cy.on('mouseout', 'node', (ev) => { if (this.hoverNode === ev.target.id()) this.hoverNode = null; this.hoverHint('', ''); this.dimFor(null); });
        cy.on('mouseout', 'edge', () => this.hoverHint('', ''));
        // Hand cursors like the app's other draggable surfaces: open hand on
        // the canvas (CSS), closed fist while panning it or dragging a node.
        const host = this.container.parentElement ?? this.container;
        cy.on('tapstart', (ev) => { if (ev.target === cy) host.classList.add('kg-grabbing'); });
        cy.on('grab', 'node', () => host.classList.add('kg-grabbing'));
        cy.on('tapend free', () => host.classList.remove('kg-grabbing'));
        cy.on('dragfree', 'node', (ev) => { this.vm.savePosition(ev.target.id(), ev.target.position()); });
        cy.on('viewport', () => {
            if (this.viewportTimer) clearTimeout(this.viewportTimer);
            this.viewportTimer = setTimeout(() => {
                if (this.cy) this.vm.saveViewport({ zoom: this.cy.zoom(), pan: this.cy.pan() });
            }, 120);
        });
    }

    private savePositions(nodes = this.cy?.nodes()): void {
        nodes?.forEach((n) => { this.vm.savePosition(n.id(), n.position()); });
    }

    /** Apply one incremental change. Never rebuilds the graph. */
    applyPatch(p: ViewPatch): void {
        const cy = this.cy;
        if (!cy) return;
        const t0 = performance.now();
        const engine = this.vm.engine;
        const added: string[] = [];
        cy.batch(() => {
            for (const id of p.edgesRemoved) cy.getElementById(id).remove();
            for (const id of p.nodesRemoved) cy.getElementById(id).remove();
            const defs: ElementDefinition[] = [];
            for (const id of p.nodesAdded) {
                const n = engine.getNode(id);
                if (!n || cy.getElementById(id).nonempty()) continue;
                defs.push(toCyNode(n, this.adapter, this.vm.positions.get(id)) as ElementDefinition);
                added.push(id);
            }
            for (const id of p.edgesAdded) {
                const e = engine.getEdge(id);
                if (!e || cy.getElementById(id).nonempty()) continue;
                defs.push(toCyEdge(e, this.adapter) as ElementDefinition);
            }
            if (defs.length) cy.add(defs);
            for (const id of p.nodesUpdated) {
                const n = engine.getNode(id);
                const el = cy.getElementById(id);
                if (!n || el.empty()) continue;
                const def = toCyNode(n, this.adapter);
                el.data(def.data);
                el.classes(def.classes);
            }
            for (const id of p.edgesUpdated) {
                const e = engine.getEdge(id);
                const el = cy.getElementById(id);
                if (!e || el.empty()) continue;
                const def = toCyEdge(e, this.adapter);
                el.data({ label: def.data.label });
                el.classes(def.classes);
            }
        });
        const unplaced = added.filter((id) => !this.vm.positions.has(id));
        if (unplaced.length) this.placeAround(unplaced, p.anchor);
        this.syncState();
        if (added.length) this.reveal(added, p.anchor);
        this.lastPatchStats = { added: added.length, removed: p.nodesRemoved.length,
                                updated: p.nodesUpdated.length, ms: performance.now() - t0 };
    }

    /** Position `ids` around `anchor` (or the graph's centre) without moving anything else. */
    private placeAround(ids: string[], anchor?: string): void {
        const cy = this.cy;
        if (!cy) return;
        const set = new Set(ids);
        const occupied: { x: number; y: number }[] = [];
        cy.nodes().forEach((n) => { if (!set.has(n.id())) occupied.push(n.position()); });
        let center = { x: 0, y: 0 };
        const a = anchor ? cy.getElementById(anchor) : null;
        if (a && a.nonempty() && !set.has(anchor!)) center = (a as NodeSingular).position();
        else if (occupied.length) {
            const bb = cy.nodes().filter((n) => !set.has(n.id())).boundingBox();
            center = { x: (bb.x1 + bb.x2) / 2, y: (bb.y1 + bb.y2) / 2 };
        }
        const pts = ringPlacement(center, ids.length, occupied);
        cy.batch(() => {
            ids.forEach((id, i) => {
                const el = cy.getElementById(id);
                if (el.nonempty()) (el as NodeSingular).position(pts[i]!);
            });
        });
        for (const id of ids) {
            const el = cy.getElementById(id);
            if (el.nonempty()) this.vm.savePosition(id, (el as NodeSingular).position());
        }
    }

    /** Briefly mark new nodes and make sure they are on screen. */
    private reveal(ids: string[], anchor?: string): void {
        const cy = this.cy;
        if (!cy) return;
        // A focus change is under way: followFocus re-lays out and fits, and a
        // second, earlier fit here would race it.
        if (this.vm.focus !== null && this.vm.focus !== this.vm.layoutFocus) return;
        const els = cy.collection();
        for (const id of ids) els.merge(cy.getElementById(id));
        els.addClass('just-added');
        if (this.flashTimer) clearTimeout(this.flashTimer);
        this.flashTimer = setTimeout(() => { this.cy?.nodes('.just-added').removeClass('just-added'); }, 1400);
        const target = anchor ? els.union(cy.getElementById(anchor)) : els;
        const ext = cy.extent();
        const bb = target.boundingBox();
        const inside = bb.x1 >= ext.x1 && bb.x2 <= ext.x2 && bb.y1 >= ext.y1 && bb.y2 <= ext.y2;
        if (inside) return;
        this.fit();
    }

    /** Reflect focus / selection / expansion as classes. */
    syncState(): void {
        const cy = this.cy;
        if (!cy) return;
        const vm = this.vm;
        cy.batch(() => {
            cy.elements('.selected, .focus, .expanded, .incident').removeClass('selected focus expanded incident');
            if (vm.focus) cy.getElementById(vm.focus).addClass('focus');
            for (const [id, d] of vm.roots) if (d > 0) cy.getElementById(id).addClass('expanded');
            const sel = vm.selection;
            if (sel) {
                const el = cy.getElementById(sel.id);
                el.addClass('selected');
                if (sel.kind === 'node') el.connectedEdges().addClass('incident');
            }
            this.paintOverlay();
            this.updateFocusGlow();
        });
        this.syncToggles();
    }

    /**
     * Node +/− buttons. Cytoscape draws on a canvas, so the buttons are real
     * HTML laid over it (clickable, with a tooltip), moved to their node's
     * top-right corner on every frame Cytoscape draws (pan, zoom, drag, layout).
     * They sit beside the canvas, not inside it, so a click never reaches
     * Cytoscape as a tap on the node underneath.
     */
    private createToggleLayer(cy: Core): void {
        const host = this.container.parentElement;
        if (!host) return;
        const layer = document.createElement('div');
        layer.className = 'kg-node-toggles';
        host.appendChild(layer);
        this.toggleLayer = layer;
        // Wheel over a button still pans/zooms the graph.
        if (this.wheelHandler) layer.addEventListener('wheel', this.wheelHandler, { passive: false });
        layer.addEventListener('click', (ev) => {
            const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('.kg-node-toggle');
            const id = btn?.dataset.id;
            if (!id) return;
            ev.stopPropagation();
            if (this.vm.isExpanded(id)) this.vm.collapse(id); else this.vm.expand(id);
        });
        layer.addEventListener('dblclick', (ev) => ev.stopPropagation());
        cy.on('render', () => this.positionToggles());
    }

    /** Which nodes get a button, and whether it shows or hides neighbours. */
    private syncToggles(): void {
        const cy = this.cy, layer = this.toggleLayer;
        if (!cy || !layer) return;
        const vm = this.vm;
        const keep = new Set<string>();
        cy.nodes().forEach((n) => {
            const id = n.id();
            const expanded = vm.isExpanded(id);
            const hidden = vm.hiddenNeighborCount(id);
            if (!expanded && hidden === 0) return;
            keep.add(id);
            let btn = this.toggles.get(id);
            if (!btn) {
                btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'kg-node-toggle';
                btn.tabIndex = -1;                  // keyboard: ] and [ on the selection
                btn.dataset.id = id;
                layer.appendChild(btn);
                this.toggles.set(id, btn);
            }
            const node = vm.engine.getNode(id);
            const name = node ? this.adapter.nodeLabel(node) : id;
            const text = expanded ? '−' : `+${hidden}`;
            const title = expanded
                ? `Hide the neighbours of ${name}`
                : `Show ${hidden} more concept${hidden === 1 ? '' : 's'} linked to ${name}`;
            if (btn.textContent !== text) btn.textContent = text;
            if (btn.title !== title) { btn.title = title; btn.setAttribute('aria-label', title); }
            btn.classList.toggle('expanded', expanded);
        });
        for (const [id, btn] of this.toggles) {
            if (!keep.has(id)) { btn.remove(); this.toggles.delete(id); }
        }
        this.positionToggles();
    }

    private positionToggles(): void {
        const cy = this.cy, layer = this.toggleLayer;
        if (!cy || !layer) return;
        const all = cy.zoom() >= TOGGLE_MIN_ZOOM;
        const sel = this.vm.selection?.kind === 'node' ? this.vm.selection.id : null;
        for (const [id, btn] of this.toggles) {
            const el = cy.getElementById(id);
            const show = el.nonempty() && (all || id === sel || id === this.vm.focus);
            if (btn.hidden === show) btn.hidden = !show;
            if (!show) continue;
            const n = el as NodeSingular;
            const p = n.renderedPosition();
            const x = p.x + n.renderedWidth() / 2, y = p.y - n.renderedHeight() / 2;
            const t = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
            if (btn.style.transform !== t) btn.style.transform = t;
        }
    }

    /**
     * The focus glows like the app's other "look here" cue (style.css
     * `plan-guide-glow`): the accent halo fades from nothing to full and back
     * every 2.2 s. Cytoscape draws on a canvas, so CSS animations can't reach a
     * node — the halo's opacity/size are animated here instead. With reduced
     * motion only the brightness pulses (no size change).
     */
    private updateFocusGlow(): void {
        const cy = this.cy;
        if (!cy) return;
        const focus = this.vm.focus;
        const el = focus ? cy.getElementById(focus) : null;
        const node = el && el.nonempty() ? (el as NodeSingular) : null;
        // Same live element already glowing: nothing to do (an element removed
        // and re-added under the same id is a new element and glows afresh).
        if (node && node === this.glowNode && !node.removed()) return;
        // Retire the previous glow: end its loop and drop the animated values.
        this.glowGen++;
        const old = this.glowNode;
        if (old && !old.removed()) { old.stop(false, false); old.removeStyle('underlay-opacity underlay-padding outline-opacity outline-width'); }
        this.glowNode = node;
        if (!node) return;
        // Reduced motion: the halo keeps a fixed size and only its brightness
        // breathes (a fade, not movement), so the focus still stands out.
        const still = !this.motion();
        if (still) node.style({ 'underlay-padding': 16, 'outline-width': 4 });
        const gen = this.glowGen;
        const HALF = 1100;                         // 2.2 s per cycle, like plan-guide-glow
        const pulse = (up: boolean): void => {
            if (gen !== this.glowGen || this.destroyed || node.removed()) return;
            // Bright: ring at full strength, bloom wide and strong. Dim: the tube
            // stays lit (the ring never goes out), only the bloom recedes.
            const style = still
                ? (up ? { 'underlay-opacity': 0.5, 'outline-opacity': 1 } : { 'underlay-opacity': 0.14, 'outline-opacity': 0.55 })
                : (up ? { 'underlay-opacity': 0.48, 'underlay-padding': 20, 'outline-opacity': 1, 'outline-width': 5 }
                      : { 'underlay-opacity': 0.12, 'underlay-padding': 11, 'outline-opacity': 0.55, 'outline-width': 3 });
            node.animate({ style } as never,
                { duration: HALF, easing: 'ease-in-out-sine', queue: false, complete: () => pulse(!up) } as never);
        };
        pulse(true);
    }

    /**
     * Cursor + tooltip for what's under the pointer. Set on the container's
     * PARENT: Cytoscape watches its own container's attributes (a
     * MutationObserver that calls cy.resize()), so touching them on every
     * hover made it resize and redraw for nothing.
     */
    private hoverHint(cursor: string, title: string | null): void {
        const host = this.container.parentElement ?? this.container;
        if (this.hoverResetTimer) { clearTimeout(this.hoverResetTimer); this.hoverResetTimer = null; }
        if (!cursor) {
            // Leaving: wait ~180 ms — an enter right behind it (node → its
            // edge, edge → label) cancels this and nothing visibly changes.
            this.hoverResetTimer = setTimeout(() => {
                this.hoverResetTimer = null;
                host.style.cursor = '';
                host.title = '';
            }, 180);
            return;
        }
        host.style.cursor = cursor;
        if (title !== null) host.title = title;
    }

    /**
     * Draw now, inside this task. Resizing the canvas element clears it and
     * Cytoscape only redraws on its next frame, so without this every resize
     * shows one blank frame — continuous resizing (dragging the grip, a mode
     * transition) flickers. Uses the renderer's own render(); harmless if a
     * future Cytoscape drops it.
     */
    private renderNow(): void {
        try {
            // renderer() is public at runtime but missing from Cytoscape's typings.
            const r = (this.cy as unknown as { renderer?: () => { render?: (o?: object) => void } } | null)?.renderer?.();
            r?.render?.({});
        } catch { /* the next frame will draw */ }
    }

    /** What a double-click on `id` will do, for the hover hint. */
    private dblClickHint(id: string): string {
        const vm = this.vm;
        const hidden = vm.hiddenNeighborCount(id);
        if (vm.isExpanded(id)) return 'Click to inspect · − or double-click to hide its neighbours';
        if (hidden > 0) return `Click to inspect · + or double-click to show ${hidden} more concept${hidden === 1 ? '' : 's'}`;
        return 'Click to inspect · all neighbours are already shown';
    }

    /** Full layout of what is visible (explicit user action, or first render). */
    /**
     * The focus changed (navigation, search, Focus here, Back/Forward, a tutor
     * call): re-arrange the visible nodes in rings around the new focus and
     * bring it to the centre, animated unless reduced motion is on. Expanding
     * or collapsing keeps the focus and never triggers this, so incremental
     * exploration stays stable.
     */
    private followFocus(): void {
        const vm = this.vm;
        if (!this.cy || vm.focus === vm.layoutFocus) return;
        if (vm.focus === null) { vm.layoutFocus = null; return; }   // overview: keep its layout
        this.runLayout();
    }

    runLayout(animate = this.motion()): void {
        const cy = this.cy;
        if (!cy || cy.nodes().empty()) return;
        const focus = this.vm.focus;
        this.vm.layoutFocus = focus;
        const dist = new Map<string, number>();
        if (focus && cy.getElementById(focus).nonempty()) {
            cy.elements().bfs({ roots: cy.getElementById(focus), directed: false,
                visit: (v, _e, _u, _i, depth) => { dist.set(v.id(), depth); } });
        }
        // A zero-size box (graph in a hidden tab) would lay everything out on a
        // point and fit to nothing: do it when the box has a size again.
        if (!this.hasSize()) { this.pendingLayout = true; return; }
        // A new focus supersedes any layout or viewport animation still running
        // (fast navigation), so a stale fit can never land after this one.
        this.currentLayout?.stop();
        cy.stop(true, false);
        const layout = cy.layout({
            name: 'concentric',
            concentric: (n: NodeSingular) => (focus ? 100 - (dist.get(n.id()) ?? 50) : n.degree(false)),
            levelWidth: () => 1,
            minNodeSpacing: 70,
            spacingFactor: 1.05,
            avoidOverlap: true,
            animate,
            animationDuration: 320,
            fit: false,
        } as never);
        this.currentLayout = layout;
        layout.one('layoutstop', () => {
            if (this.currentLayout === layout) this.currentLayout = null;
            this.savePositions();
            this.fit(animate);
        });
        layout.run();
    }

    /** The fit viewport: whole graph, 40px padding (as the semantic-graph
     *  view), but never above FIT_MAX_ZOOM so a small graph isn't blown up. */
    private fitViewport(): { zoom: number; pan: { x: number; y: number } } | null {
        const cy = this.cy;
        if (!cy || cy.elements().empty()) return null;
        const bb = cy.elements().boundingBox();
        const w = cy.width(), h = cy.height(), pad = 40;
        const zoom = Math.max(cy.minZoom(), Math.min((w - pad * 2) / Math.max(bb.w, 1), (h - pad * 2) / Math.max(bb.h, 1), FIT_MAX_ZOOM));
        return { zoom, pan: { x: w / 2 - zoom * (bb.x1 + bb.w / 2), y: h / 2 - zoom * (bb.y1 + bb.h / 2) } };
    }

    private hasSize(): boolean {
        return this.container.clientWidth > 0 && this.container.clientHeight > 0;
    }

    fit(animate = this.motion()): void {
        const cy = this.cy;
        if (!cy) return;
        if (!this.hasSize()) { this.pendingFit = true; return; }
        const vp = this.fitViewport();
        if (!vp) return;
        cy.stop(true, false);
        if (animate) cy.animate(vp as never, { duration: 220 });
        else cy.viewport(vp);
    }

    zoomBy(factor: number): void {
        const cy = this.cy;
        if (!cy) return;
        const w = this.container.clientWidth, h = this.container.clientHeight;
        cy.zoom({ level: Math.max(cy.minZoom(), Math.min(cy.maxZoom(), cy.zoom() * factor)), renderedPosition: { x: w / 2, y: h / 2 } });
    }

    /** Bring `ids` into view when some are off screen (a route): fitted with a margin, no closer than now. */
    fitTo(ids: string[]): void {
        const cy = this.cy;
        if (!cy || !this.hasSize()) return;
        let eles = cy.collection();
        for (const id of ids) eles = eles.union(cy.getElementById(id));
        if (eles.empty()) return;
        const bb = eles.boundingBox({}), ext = cy.extent();
        if (bb.x1 >= ext.x1 && bb.x2 <= ext.x2 && bb.y1 >= ext.y1 && bb.y2 <= ext.y2) return;
        const run = () => {
            cy.stop(true, false);
            const zoom = cy.zoom();
            cy.fit(eles, 50);
            if (cy.zoom() > zoom) cy.zoom({ level: zoom, renderedPosition: { x: this.container.clientWidth / 2, y: this.container.clientHeight / 2 } });
        };
        // New concepts are still flying in: fit once they land.
        window.setTimeout(run, 420);
    }

    /** Pan so `id` is centred (keyboard/search navigation). */
    centerOn(id: string): void {
        const cy = this.cy;
        const el = cy?.getElementById(id);
        if (!cy || !el || el.empty()) return;
        if (this.motion()) cy.animate({ center: { eles: el } } as never, { duration: 220 });
        else cy.center(el);
    }

    /** The container changed size (popup ↔ fullscreen): keep the user's view centre. */
    resize(): void {
        const cy = this.cy;
        if (!cy || !this.hasSize()) return;
        // Catch up on work deferred while the box had no size.
        if (this.pendingLayout || this.pendingFit) {
            const layoutToo = this.pendingLayout;
            this.pendingLayout = this.pendingFit = false;
            cy.resize();
            if (layoutToo) this.runLayout(false); else this.fit(false);
            this.renderNow();
            return;
        }
        const ext = cy.extent();
        cy.resize();
        const cx = (ext.x1 + ext.x2) / 2, cy0 = (ext.y1 + ext.y2) / 2;
        const z = cy.zoom();
        cy.pan({ x: this.container.clientWidth / 2 - cx * z, y: this.container.clientHeight / 2 - cy0 * z });
        this.renderNow();
    }

    /**
     * Hover highlight: fade the graph around `id` (null: un-fade, a moment
     * later so slipping from a concept to its label or edge doesn't flash).
     * The concept, its neighbours and the links between them stay as they
     * are; the rest fades by hops (hover-dim.ts), deeper the more crowded the
     * view. The +/− buttons fade with their concepts.
     */
    private dimFor(id: string | null): void {
        if (this.dimTimer) { clearTimeout(this.dimTimer); this.dimTimer = null; }
        if (id === null) {
            if (this.dimAround !== null) this.dimTimer = setTimeout(() => { this.dimTimer = null; this.dimAround = null; this.applyDim(); }, 180);
            return;
        }
        this.dimAround = id;
        this.applyDim();
    }

    /** Re-fade after the graph changed under the pointer (an expand by double-click, new data). */
    private refreshDim(): void {
        if (this.walk) this.drawWalk();
        if (this.route) this.drawRoute();
        if (this.dimAround !== null || this.dimPinned !== null || this.walk || this.route) this.applyDim();
    }

    /** The neighbours of `id` on screen, as walk moves: where each sits (on screen) and the link to it. */
    walkMoves(id: string): { at: { x: number; y: number }; moves: Move[] } | null {
        const cy = this.cy;
        const n = cy?.getElementById(id);
        if (!cy || !n || n.empty()) return null;
        const at = (n as NodeSingular).renderedPosition();
        const moves = new Map<string, Move>();
        n.connectedEdges().forEach((e) => {
            const other = e.source().id() === id ? e.target() : e.source();
            if (other.id() === id || moves.has(other.id())) return;
            const p = other.renderedPosition();
            moves.set(other.id(), { id: other.id(), edge: e.id(), x: p.x, y: p.y });
        });
        return { at: { x: at.x, y: at.y }, moves: [...moves.values()] };
    }

    /** Draw walk mode (null: end it). */
    setWalk(walk: WalkView | null): void {
        this.walk = walk;
        if (walk) this.dimPinned = null;
        this.drawWalk();
        this.applyDim();
    }

    private drawWalk(): void {
        const cy = this.cy;
        if (!cy) return;
        const w = this.walk;
        cy.batch(() => {
            cy.elements('.walk-here, .walk-move, .walk-aim, .walk-visited, .walk-trail, .walk-way')
                .removeClass('walk-here walk-move walk-aim walk-visited walk-trail walk-way');
            if (!w) return;
            for (const v of w.visited) cy.getElementById(v).addClass('walk-visited');
            for (const e of w.trail) cy.getElementById(e).addClass('walk-trail');
            w.moves.forEach((m, i) => {
                const n = cy.getElementById(m.id);
                if (n.empty()) return;
                const name = String(n.data('display') ?? m.id);
                n.data('walkLabel', i < MOVE_KEYS.length ? `${MOVE_KEYS[i]} · ${name}` : name);
                n.addClass('walk-move');
                if (m.id === w.aim) { n.addClass('walk-aim'); cy.getElementById(m.edge).addClass('walk-way'); }
            });
            cy.getElementById(w.here).addClass('walk-here');
        });
    }

    /** Draw route mode (null: end it). */
    setRoute(route: RouteView | null): void {
        this.route = route;
        this.drawRoute();
        this.applyDim();
    }

    private drawRoute(): void {
        const cy = this.cy;
        if (!cy) return;
        const r = this.route;
        cy.batch(() => {
            cy.elements('.route-node, .route-stop, .route-here, .route-edge').removeClass('route-node route-stop route-here route-edge');
            if (!r) return;
            for (const v of r.nodes) cy.getElementById(v).addClass('route-node');
            for (const e of r.edges) cy.getElementById(e).addClass('route-edge');
            for (const v of r.stops) cy.getElementById(v).addClass('route-stop');
            if (r.here) cy.getElementById(r.here).addClass('route-here');
        });
    }

    /** Pan so `id` is centred, animated unless reduced motion is on (the walker's camera). */
    follow(id: string): void { this.centerOn(id); }

    private applyDim(): void {
        const cy = this.cy;
        if (!cy) return;
        const mode = graphViewSettings().hoverDim;
        // Hovering wins while it lasts. Walking: faded around the walker, so the concepts it can step to (and their
        // names) stay lit whatever was clicked before. Else the clicked concept.
        const anchor = this.dimAround ?? this.walk?.here ?? this.dimPinned ?? null;
        const around = anchor !== null && mode !== 'off' ? cy.getElementById(anchor) : null;
        // A route (and no hover): the route stays lit, the rest fades by its distance from the route.
        const route = this.dimAround === null && this.dimPinned === null && mode !== 'off' && this.route && this.route.nodes.length > 1
            ? this.route.nodes.filter((v) => cy.getElementById(v).nonempty()) : null;
        if (route?.length) { this.fadeFrom(route, mode, 1); return; }
        if (!around || around.empty()) {
            cy.batch(() => cy.elements().removeStyle('opacity'));
            for (const btn of this.toggles.values()) btn.style.opacity = '';
            return;
        }
        this.fadeFrom([around.id()], mode, 0);
    }

    /** Fade by hops from `from`; `shift` more hops count as "near" (a route keeps only itself lit). */
    private fadeFrom(from: string[], mode: ReturnType<typeof graphViewSettings>['hoverDim'], shift: number): void {
        const cy = this.cy!;
        const ext = cy.extent();
        const onScreen = cy.nodes().filter((n) => {
            const p = n.position();
            return p.x >= ext.x1 && p.x <= ext.x2 && p.y >= ext.y1 && p.y <= ext.y2;
        }).length;
        const depth = dimDepth(onScreen);
        const hops = hopDistances(from, (v) => cy.getElementById(v).neighborhood('node').map((n) => n.id()));
        let farthest = 0;
        for (const h of hops.values()) farthest = Math.max(farthest, h);
        const opacity = (v: string) => { const h = hops.get(v) ?? Infinity; return hoverOpacity(mode, h === 0 ? 0 : h + shift, depth, farthest + shift); };
        cy.batch(() => {
            cy.nodes().forEach((n) => { n.style('opacity', opacity(n.id())); });
            // A link is as faded as its fainter end: the hovered concept's own links and those among its neighbours stay.
            // On a route, only its own links stay lit: a shortcut between two of its concepts fades like the one-hop ring.
            const lit = shift ? new Set(this.route?.edges ?? []) : null;
            cy.edges().forEach((e) => {
                const ends = Math.min(opacity(e.source().id()), opacity(e.target().id()));
                e.style('opacity', lit && !lit.has(e.id()) ? Math.min(ends, hoverOpacity(mode, 1 + shift, depth, farthest + shift)) : ends);
            });
        });
        for (const [v, btn] of this.toggles) btn.style.opacity = String(opacity(v));
    }

    /** Give each node its overlay class (an update replaces a node's classes, so this runs with every state sync). */
    paintOverlay(): void {
        const classOf = this.opts.overlayClass?.() ?? null;
        this.cy?.batch(() => {
            this.cy!.nodes().forEach((n) => {                            // ! — inside this.cy?.
                const want = classOf ? classToken(classOf(n.id())) : null;
                const has = (n.classes() as unknown as string[]).filter((c) => c.startsWith('ov-'));
                if (has.length === (want ? 1 : 0) && (!want || has[0] === want)) return;
                if (has.length) n.removeClass(has.join(' '));
                if (want) n.addClass(want);
            });
        });
    }

    /** Theme changed: rebuild the stylesheet only. */
    restyle(): void {
        this.cy?.style(buildStylesheet(themeColors(this.container)));
    }

    /** Release Cytoscape and every listener. The view model is untouched. */
    destroy(): void {
        this.destroyed = true;
        for (const u of this.unsubs.splice(0)) u();
        if (this.viewportTimer) clearTimeout(this.viewportTimer);
        if (this.flashTimer) clearTimeout(this.flashTimer);
        if (this.hoverResetTimer) clearTimeout(this.hoverResetTimer);
        if (this.dimTimer) clearTimeout(this.dimTimer);
        if (this.wheelHandler) { this.container.removeEventListener('wheel', this.wheelHandler); this.wheelHandler = null; }
        this.container.removeEventListener('mouseleave', this.leaveHandler);
        this.toggleLayer?.remove();
        this.toggleLayer = null;
        this.toggles.clear();
        if (this.cy) {
            this.vm.saveViewport({ zoom: this.cy.zoom(), pan: this.cy.pan() });
            this.savePositions();
            this.cy.destroy();
            this.cy = null;
        }
    }
}
