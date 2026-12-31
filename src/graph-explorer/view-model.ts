// ============================================================
// view-model.ts — the graph VIEW MODEL: exploration and presentation state
// for one explorer context (the global knowledge graph, one lesson's graph…).
//
// It owns WHAT is shown — focus, expanded neighbourhoods, the visible
// subgraph, selection, history, filters — and HOW it was last presented
// (mode, viewport, node positions). It does not own the graph data (the
// GraphEngine does) and it never touches a renderer: it publishes ViewPatches
// that a view (the Cytoscape adapter) applies.
//
// Because it is independent of any container, the same instance survives
// moving the explorer between embedded, popup and fullscreen hosts, and even
// the renderer being destroyed and re-created: a new view re-renders from
// `visibleNodes` / `positions` / `viewport` exactly where the user left off.
//
// Data vs presentation: engine patches (data mutations) change the visible
// subgraph; everything else here is presentation state and never mutates the
// engine.
// ============================================================

import type { GraphEngine, GraphPatch, GraphNode } from '/graph-explorer/graph-engine.js';
import { Emitter } from '/graph-explorer/emitter.js';

export type PresentationMode = 'embedded' | 'popup' | 'fullscreen' | 'closed';
export interface Viewport { zoom: number; pan: { x: number; y: number } }
export interface Selection { kind: 'node' | 'edge'; id: string }
export interface Point { x: number; y: number }

/** An incremental change to the visible subgraph. */
export interface ViewPatch {
    nodesAdded: string[];
    nodesRemoved: string[];
    nodesUpdated: string[];
    edgesAdded: string[];
    edgesRemoved: string[];
    edgesUpdated: string[];
    /** The node the change grew from — a view places new nodes around it. */
    anchor?: string;
}

export interface ViewModelEvents extends Record<string, unknown> {
    /** The visible subgraph changed. */
    view: ViewPatch;
    /** Focus, selection, expansion, history, filter or presentation changed. */
    state: { reason: StateReason };
}
export type StateReason = 'focus' | 'selection' | 'expansion' | 'history' | 'presentation' | 'filter' | 'data';

interface Snapshot { focus: string | null; roots: [string, number][]; selection: Selection | null; hubs?: boolean }

export interface ViewModelOptions<N> {
    /** Which graph type this context shows ("knowledge"); future: "expression", "code". */
    graphType: string;
    /** A stable name for the context ("global", "lesson:draft/parenthesis-validation"). */
    contextId: string;
    /** Hop radius used by focusOn() unless told otherwise. Default 1. */
    defaultDepth?: number;
    /** Hard cap on visible nodes, so a dense graph is never drawn whole. Default 250. */
    maxVisible?: number;
    /** Text a search matches against (lower-case); a match on an earlier line ranks higher. */
    searchText?: (node: GraphNode<N>) => string;
}

const HISTORY_MAX = 50;

export class GraphViewModel<N, E> {
    readonly graphType: string;
    readonly contextId: string;
    readonly events = new Emitter<ViewModelEvents>();

    focus: string | null = null;
    selection: Selection | null = null;
    presentation: PresentationMode = 'closed';
    /** Last viewport a view reported; null until one did. Presentation-only. */
    viewport: Viewport | null = null;
    /** The focus the saved positions were laid out around (a view re-lays out
     *  when the focus has moved on since). Presentation-only. */
    layoutFocus: string | null = null;
    /** Last node positions a view reported. Presentation-only. */
    readonly positions = new Map<string, Point>();
    /** Expanded neighbourhoods: node id → hop radius. The focus is one of them. */
    readonly roots = new Map<string, number>();
    /** The view is the hubs (showHubs): the focus, the best-connected concepts and what links them. */
    hubView = false;
    readonly hiddenRelationTypes = new Set<string>();
    /** Active scope name ("global", "local", …) — which part of the graph may be shown. */
    scopeId = 'global';
    /** Scope membership; null = everything. Re-evaluated on every recompute, so
     *  data added at runtime is classified as it arrives. */
    private scopeFn: ((id: string) => boolean) | null = null;
    defaultDepth: number;
    maxVisible: number;
    /** The cap cut the last visible set short. */
    truncated = false;

    private _visibleNodes = new Set<string>();
    private _visibleEdges = new Set<string>();
    private readonly history: Snapshot[] = [];
    /** Views left by back(); cleared by any new focus/overview, like a browser. */
    private readonly future: Snapshot[] = [];
    private readonly unsubscribe: () => void;
    private readonly searchText: (node: GraphNode<N>) => string;

    readonly engine: GraphEngine<N, E>;

    constructor(engine: GraphEngine<N, E>, opts: ViewModelOptions<N>) {
        this.engine = engine;
        this.graphType = opts.graphType;
        this.contextId = opts.contextId;
        this.defaultDepth = opts.defaultDepth ?? 1;
        this.maxVisible = opts.maxVisible ?? 250;
        this.searchText = opts.searchText ?? ((n) => n.id.toLowerCase());
        this.unsubscribe = engine.subscribe((p) => this.onEnginePatch(p));
    }

    get visibleNodes(): ReadonlySet<string> { return this._visibleNodes; }
    get visibleEdges(): ReadonlySet<string> { return this._visibleEdges; }
    get canGoBack(): boolean { return this.history.length > 0; }
    get canGoForward(): boolean { return this.future.length > 0; }

    /** Earlier foci, most recent first (deduplicated) — what the learner looked at before. */
    recentFoci(limit = 5): string[] {
        const out: string[] = [];
        for (let i = this.history.length - 1; i >= 0 && out.length < limit; i--) {
            const f = this.history[i]!.focus;
            if (f && f !== this.focus && !out.includes(f) && this.engine.hasNode(f)) out.push(f);
        }
        return out;
    }
    get historyLength(): number { return this.history.length; }

    isExpanded(id: string): boolean { return (this.roots.get(id) ?? 0) > 0; }

    /** Neighbours of `id` (through shown relation types) not currently visible —
     *  what an expand would add. Drives the "+N" affordance. */
    hiddenNeighborCount(id: string): number {
        const seen = new Set<string>();
        for (const e of this.engine.edgesOf(id)) {
            if (!this.edgeShown(e)) continue;
            const other = e.source === id ? e.target : e.source;
            if (other !== id && !this._visibleNodes.has(other)) seen.add(other);
        }
        return seen.size;
    }

    // ---------- exploration ----------

    /**
     * Centre the view on `id` with a `depth`-hop neighbourhood. Previous view goes on the history.
     * `related` concepts are shown with it, each joined to what is already shown by a shortest
     * chain (as revealPath does), so with depth 0 the view is the focus, those concepts and only
     * the concepts linking them. Related ids the graph doesn't have (or the scope hides) are skipped.
     */
    focusOn(id: string, depth = this.defaultDepth, opts: { related?: readonly string[] } = {}): boolean {
        if (!this.engine.hasNode(id)) return false;
        this.pushHistory();
        this.hubView = false;
        this.focus = id;
        this.roots.clear();
        this.roots.set(id, Math.max(0, depth));
        if (opts.related?.length) {
            // Joined one at a time, each to everything shown so far (the focus's
            // neighbourhood and the chains already added), so chains share hops.
            const shown = this.computeVisibleNodes();
            for (const r of opts.related) {
                if (shown.has(r) || !this.engine.hasNode(r) || !this.inScope(r)) continue;
                for (const n of this.pathFrom(shown, r)) {
                    if (shown.has(n)) continue;
                    shown.add(n);
                    if (!this.roots.has(n)) this.roots.set(n, 0);
                }
            }
        }
        this.selection = { kind: 'node', id };
        this.recompute(id);
        this.emitState('focus');
        return true;
    }

    /** Grow the neighbourhood around `id` (default: one more hop than it has). Goes on the history: Back undoes it. */
    expand(id: string, depth?: number, opts: { record?: boolean } = {}): boolean {
        if (!this.engine.hasNode(id)) return false;
        const cur = this.roots.get(id) ?? 0;
        const next = Math.max(cur, depth ?? cur + 1);
        if (next === cur && this.roots.has(id)) return false;
        // Walk mode opens each concept it lands on: one Back per hop would bury the learner's own history.
        if (opts.record !== false) this.pushHistory();
        this.roots.set(id, next);
        this.recompute(id);
        this.emitState('expansion');
        return true;
    }

    /**
     * Undo an expansion. Nodes still reached by another expanded neighbourhood
     * (or the focus) stay — visibility is recomputed as the union, not
     * subtracted. Collapsing the focus shrinks it to depth 0 (it stays shown).
     */
    collapse(id: string): boolean {
        if (!this.roots.has(id)) return false;
        if (id === this.focus) {
            if (this.roots.get(id) === 0) return false;
            this.roots.set(id, 0);
        } else {
            this.roots.delete(id);
        }
        this.recompute(id);
        this.emitState('expansion');
        return true;
    }

    /**
     * Add `id` to what is shown, with every concept on a shortest path to it
     * from the concepts already shown (through shown relation types, within
     * the scope), and select it. The focus and the rest of the view stay; the
     * new concepts are laid out as a chain leading out from where the path
     * leaves the visible graph. With no path (nothing shown, or not
     * connected), just `id` is added. Returns the concepts added, in path order.
     */
    revealPath(id: string): string[] {
        if (!this.engine.hasNode(id) || !this.inScope(id)) return [];
        if (this._visibleNodes.has(id)) { this.select({ kind: 'node', id }); return []; }
        const path = this.pathFrom(this._visibleNodes, id);
        const start = path.length > 1 ? path[0]! : undefined;   // visible end of the path
        const added = path.filter((n) => !this._visibleNodes.has(n));
        this.placeChain(added, start);
        for (const n of added) if (!this.roots.has(n)) this.roots.set(n, 0);
        this.selection = { kind: 'node', id };
        this.recompute(start ?? id);
        this.emitState('expansion');
        return added;
    }

    /**
     * The shortest route through `stops` in order (through shown relations,
     * within the scope): the concepts on it, and the link taken into each one
     * after the first. Null when a stop can't be reached from the one before.
     */
    shortestRoute(stops: string[]): { nodes: string[]; edges: string[] } | null {
        if (!stops.length || stops.some((s) => !this.engine.hasNode(s) || !this.inScope(s))) return null;
        const nodes = [stops[0]!], edges: string[] = [];
        for (let i = 1; i < stops.length; i++) {
            const leg = this.leg(stops[i - 1]!, stops[i]!);
            if (!leg) return null;
            nodes.push(...leg.nodes.slice(1));
            edges.push(...leg.edges);
        }
        return { nodes, edges };
    }

    /** One leg of a route: BFS from `a` to `b`, remembering the link into each concept. */
    private leg(a: string, b: string): { nodes: string[]; edges: string[] } | null {
        if (a === b) return { nodes: [a], edges: [] };
        const prev = new Map<string, { from: string; edge: string } | null>([[a, null]]);
        const queue = [a];
        for (let i = 0; i < queue.length; i++) {
            const cur = queue[i]!;
            for (const e of this.engine.edgesOf(cur)) {
                if (!this.edgeShown(e)) continue;
                const next = e.source === cur ? e.target : e.source;
                if (prev.has(next)) continue;
                prev.set(next, { from: cur, edge: e.id });
                if (next === b) {
                    const nodes = [b], edges: string[] = [];
                    for (let p = prev.get(b); p; p = prev.get(p.from)) { nodes.unshift(p.from); edges.unshift(p.edge); }
                    return { nodes, edges };
                }
                queue.push(next);
            }
        }
        return null;
    }

    /**
     * Bring `ids` (a route, in order) onto the screen: the ones not shown are
     * added, each run laid out as a chain from the shown concept before it.
     * The rest of the view stays. Returns the concepts added.
     */
    showAll(ids: string[]): string[] {
        const added: string[] = [];
        let run: string[] = [], before: string | undefined;
        const flush = () => { if (run.length) this.placeChain(run, before); run = []; };
        for (const id of ids) {
            if (!this.engine.hasNode(id) || !this.inScope(id)) continue;
            if (this._visibleNodes.has(id) || added.includes(id)) { flush(); before = id; continue; }
            run.push(id); added.push(id);
        }
        flush();
        if (!added.length) return [];
        for (const n of added) if (!this.roots.has(n)) this.roots.set(n, 0);
        this.recompute(ids[0]);
        this.emitState('expansion');
        return added;
    }

    /** Shortest path [one of `from` …, id] by multi-source BFS through shown relations; [id] if none. */
    private pathFrom(from: ReadonlySet<string>, id: string): string[] {
        const prev = new Map<string, string | null>();
        const queue: string[] = [];
        for (const v of from) { prev.set(v, null); queue.push(v); }
        for (let i = 0; i < queue.length; i++) {
            const cur = queue[i]!;
            for (const e of this.engine.edgesOf(cur)) {
                if (!this.edgeShown(e)) continue;
                const next = e.source === cur ? e.target : e.source;
                if (prev.has(next)) continue;
                prev.set(next, cur);
                if (next === id) {
                    const path = [id];
                    for (let p = prev.get(id); p != null; p = prev.get(p)) path.unshift(p);
                    return path;
                }
                queue.push(next);
            }
        }
        return [id];
    }

    /** Seed positions for a chain of new concepts: one step apart, heading away from the graph's centre. */
    private placeChain(ids: string[], from?: string): void {
        const at = from ? this.positions.get(from) : undefined;
        if (!at || !ids.length) return;
        let cx = 0, cy = 0, n = 0;
        for (const v of this._visibleNodes) { const p = this.positions.get(v); if (p) { cx += p.x; cy += p.y; n++; } }
        let dx = at.x - (n ? cx / n : 0), dy = at.y - (n ? cy / n : 0);
        const len = Math.hypot(dx, dy);
        if (len < 1) { dx = 1; dy = 0; } else { dx /= len; dy /= len; }
        const STEP = 110;
        ids.forEach((v, i) => this.positions.set(v, { x: at.x + dx * STEP * (i + 1), y: at.y + dy * STEP * (i + 1) }));
    }

    /** Change the focus neighbourhood's radius (1-hop, 2-hop, …). */
    setFocusDepth(depth: number): boolean {
        if (this.focus === null) return false;
        const d = Math.max(0, Math.min(12, Math.floor(depth)));   // 12: past the width of the graphs there are, so "+" can reach all that is linked
        if (this.hubView) {
            // Leaving the hubs for a plain neighbourhood: the hubs go, the focus stays.
            this.hubView = false;
            for (const id of [...this.roots.keys()]) if (id !== this.focus) this.roots.delete(id);
        } else if (this.roots.get(this.focus) === d) return false;
        this.defaultDepth = Math.max(1, d);
        this.roots.set(this.focus, d);
        this.recompute(this.focus);
        this.emitState('expansion');
        return true;
    }

    get focusDepth(): number { return this.focus === null ? 0 : (this.roots.get(this.focus) ?? 0); }

    /**
     * A bounded overview: the `limit` best-connected nodes (optionally only
     * those passing `filter`), with the edges between them. No focus.
     */
    /**
     * How connected each concept in scope is: its distinct neighbours through shown relation types, each counted
     * once at the weight of its strongest link (`weight`, default 1 — e.g. a loose "related to" can count less).
     */
    hubScores(weight: (e: { type: string }) => number = () => 1): Map<string, number> {
        const scores = new Map<string, number>();
        for (const n of this.engine.allNodes()) {
            if (!this.inScope(n.id)) continue;
            const best = new Map<string, number>();
            for (const e of this.engine.edgesOf(n.id)) {
                if (!this.edgeShown(e)) continue;
                const other = e.source === n.id ? e.target : e.source;
                if (other === n.id) continue;
                best.set(other, Math.max(best.get(other) ?? 0, weight(e)));
            }
            let s = 0;
            for (const w of best.values()) s += w;
            scores.set(n.id, s);
        }
        return scores;
    }

    /**
     * The hubs: concepts whose score stands out (at least the mean plus one standard deviation of the scores in
     * scope), best first, at most `max`. A graph too even to have outliers gives its top three.
     */
    hubs(opts: { max?: number; weight?: (e: { type: string }) => number } = {}): string[] {
        const scores = [...this.hubScores(opts.weight)].filter(([, s]) => s > 0);
        if (!scores.length) return [];
        const mean = scores.reduce((a, [, s]) => a + s, 0) / scores.length;
        const sd = Math.sqrt(scores.reduce((a, [, s]) => a + (s - mean) ** 2, 0) / scores.length);
        scores.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
        const cut = scores.filter(([, s]) => s >= mean + sd);
        return (cut.length >= 3 ? cut : scores.slice(0, 3)).slice(0, opts.max ?? 12).map(([id]) => id);
    }

    /**
     * Collapse to the hubs: the focus (else the top hub), the hubs, and only the concepts linking them (as
     * focusOn's related). Each hub's +N then expands from there. One navigation; Back returns.
     */
    showHubs(opts: { max?: number; weight?: (e: { type: string }) => number } = {}): boolean {
        const hubs = this.hubs(opts);
        const focus = this.focus !== null && this.inScope(this.focus) ? this.focus : hubs[0];
        if (focus === undefined) return false;
        this.focusOn(focus, 0, { related: hubs.filter((h) => h !== focus) });
        this.hubView = true;
        this.emitState('expansion');
        return true;
    }

    showOverview(limit = 40, filter?: (node: GraphNode<N>) => boolean): void {
        this.pushHistory();
        this.hubView = false;
        const ranked: [string, number][] = [];
        for (const n of this.engine.allNodes()) {
            if ((filter && !filter(n)) || !this.inScope(n.id)) continue;
            ranked.push([n.id, this.engine.degree(n.id)]);
        }
        ranked.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
        this.focus = null;
        this.selection = null;
        this.roots.clear();
        for (const [id] of ranked.slice(0, Math.min(limit, this.maxVisible))) this.roots.set(id, 0);
        this.recompute();
        this.emitState('focus');
    }

    /**
     * Drop the focus and selection but keep what is on screen (the old focus's
     * neighbourhood stays as an ordinary expansion). Used when the learner moves
     * to a lesson the focused concept doesn't belong to. Goes on the history,
     * so Back restores it. Returns false when there was nothing to clear.
     */
    clearFocus(): boolean {
        if (this.focus === null && this.selection === null) return false;
        this.pushHistory();
        this.focus = null;
        this.selection = null;
        this.recompute();
        this.emitState('focus');
        return true;
    }

    /** Return to the view before the last focusOn / showOverview / expand. */
    back(): boolean {
        const snap = this.history.pop();
        if (!snap) return false;
        this.future.push(this.snapshot());
        this.restore(snap);
        return true;
    }

    /** Undo a back(): return to the view back() left. */
    forward(): boolean {
        const snap = this.future.pop();
        if (!snap) return false;
        this.history.push(this.snapshot());
        this.restore(snap);
        return true;
    }

    private snapshot(): Snapshot {
        return { focus: this.focus, roots: [...this.roots], selection: this.selection, ...(this.hubView ? { hubs: true } : {}) };
    }

    private restore(snap: Snapshot): void {
        this.focus = snap.focus && this.engine.hasNode(snap.focus) ? snap.focus : null;
        this.roots.clear();
        for (const [id, d] of snap.roots) if (this.engine.hasNode(id)) this.roots.set(id, d);
        this.hubView = !!snap.hubs;
        this.selection = this.withFocusFallback(this.validSelection(snap.selection));
        this.recompute(this.focus ?? undefined);
        this.emitState('history');
    }

    /**
     * Select a node or edge. With a focus, "nothing" means the focus: the
     * focused concept is selected by default (so the keys and details act on
     * it), and clicking anything else selects that instead.
     */
    select(sel: Selection | null): void {
        const next = this.withFocusFallback(this.validSelection(sel));
        if (next?.kind === this.selection?.kind && next?.id === this.selection?.id) return;
        this.selection = next;
        this.emitState('selection');
    }

    setRelationTypeVisible(type: string, visible: boolean): void {
        if (visible ? !this.hiddenRelationTypes.delete(type) : this.hiddenRelationTypes.has(type)) return;
        if (!visible) this.hiddenRelationTypes.add(type);
        this.recompute();
        this.emitState('filter');
    }

    /**
     * Restrict what may be shown to a scope (e.g. "local" = the open lesson's
     * concepts). Presentation-only: the engine is untouched and switching back
     * restores the full neighbourhoods. Roots outside the scope stay recorded
     * but contribute nothing until the scope includes them again.
     */
    setScope(id: string, predicate: ((nodeId: string) => boolean) | null): void {
        if (id === this.scopeId && predicate === this.scopeFn) return;
        this.scopeId = id;
        this.scopeFn = predicate;
        if (this.selection?.kind === 'node' && !this.inScope(this.selection.id)) {
            const f = this.withFocusFallback(null);
            this.selection = f && this.inScope(f.id) ? f : null;
        }
        this.recompute(this.focus ?? undefined);
        this.emitState('filter');
    }

    /** Case-insensitive substring search, best matches first: at the very start, then the earlier the line of the search text. */
    search(query: string, limit = 12): string[] {
        const q = query.trim().toLowerCase();
        if (!q) return [];
        const hits: [string, number][] = [];
        for (const n of this.engine.allNodes()) {
            if (!this.inScope(n.id)) continue;
            const text = this.searchText(n);
            const at = text.indexOf(q);
            if (at >= 0) hits.push([n.id, at === 0 ? 0 : text.slice(0, at).split('\n').length]);
        }
        hits.sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1));
        return hits.slice(0, limit).map(([id]) => id);
    }

    // ---------- presentation (never touches graph data) ----------

    setPresentation(mode: PresentationMode): void {
        if (mode === this.presentation) return;
        this.presentation = mode;
        this.emitState('presentation');
    }

    saveViewport(v: Viewport): void {
        this.viewport = { zoom: v.zoom, pan: { x: v.pan.x, y: v.pan.y } };
    }

    savePosition(id: string, p: Point): void {
        this.positions.set(id, { x: p.x, y: p.y });
    }

    /** Stop listening to the engine. The instance is unusable afterwards. */
    dispose(): void {
        this.unsubscribe();
        this.events.clear();
    }

    // ---------- internals ----------

    private withFocusFallback(sel: Selection | null): Selection | null {
        if (sel) return sel;
        return this.focus !== null && this.engine.hasNode(this.focus) ? { kind: 'node', id: this.focus } : null;
    }

    private validSelection(sel: Selection | null): Selection | null {
        if (!sel) return null;
        if (sel.kind === 'node' ? !this.engine.hasNode(sel.id) : !this.engine.hasEdge(sel.id)) return null;
        return { kind: sel.kind, id: sel.id };
    }

    /** A new navigation: remember the current view and drop the forward trail. */
    private pushHistory(): void {
        this.future.length = 0;
        if (this.focus === null && this.roots.size === 0) return;
        this.history.push(this.snapshot());
        if (this.history.length > HISTORY_MAX) this.history.shift();
    }

    private emitState(reason: StateReason): void {
        this.events.emit('state', { reason });
    }

    /** An edge is walkable/drawn when its type is shown and both ends are in scope. */
    private edgeShown = (e: { type: string; source: string; target: string }): boolean =>
        !this.hiddenRelationTypes.has(e.type) && this.inScope(e.source) && this.inScope(e.target);

    inScope(id: string): boolean { return !this.scopeFn || this.scopeFn(id); }

    /** How many concepts the current scope covers (the whole graph for Global). */
    scopedNodeCount(): number {
        if (!this.scopeFn) return this.engine.nodeCount;
        let n = 0;
        for (const node of this.engine.allNodes()) if (this.scopeFn(node.id)) n++;
        return n;
    }

    /** The visible node set: union of every root's neighbourhood, capped. */
    private computeVisibleNodes(): Set<string> {
        const vis = new Set<string>();
        this.truncated = false;
        // Deepest roots first, focus before all: when the cap bites, the focus's
        // own neighbourhood is what survives.
        const roots = [...this.roots].sort((a, b) =>
            (a[0] === this.focus ? -1 : b[0] === this.focus ? 1 : 0) || b[1] - a[1]);
        // Seeds first so every root is shown even when another root's
        // neighbourhood would exhaust the cap.
        for (const [id] of roots) {
            if (!this.inScope(id)) continue;
            if (vis.size >= this.maxVisible) { this.truncated = true; break; }
            vis.add(id);
        }
        for (const [id, depth] of roots) {
            if (depth <= 0 || !this.inScope(id)) continue;
            // Bounded BFS: never walks more than the cap, however dense the graph.
            const { nodes, truncated } = this.engine.neighborhood([id], depth,
                { limit: this.maxVisible, edgeFilter: this.edgeShown });
            for (const n of nodes.keys()) {
                if (vis.has(n)) continue;
                if (vis.size >= this.maxVisible) { this.truncated = true; break; }
                vis.add(n);
            }
            if (truncated) this.truncated = true;
        }
        return vis;
    }

    private computeVisibleEdges(nodes: Set<string>): Set<string> {
        const out = new Set<string>();
        for (const id of nodes) {
            for (const e of this.engine.edgesOf(id, 'out')) {
                if (nodes.has(e.target) && this.edgeShown(e)) out.add(e.id);
            }
        }
        return out;
    }

    /** Recompute the visible subgraph and publish the difference. */
    private recompute(anchor?: string, updatedNodes: string[] = [], updatedEdges: string[] = []): void {
        const nodes = this.computeVisibleNodes();
        const edges = this.computeVisibleEdges(nodes);
        const patch: ViewPatch = {
            nodesAdded: [...nodes].filter((n) => !this._visibleNodes.has(n)),
            nodesRemoved: [...this._visibleNodes].filter((n) => !nodes.has(n)),
            nodesUpdated: updatedNodes.filter((n) => nodes.has(n) && this._visibleNodes.has(n)),
            edgesAdded: [...edges].filter((e) => !this._visibleEdges.has(e)),
            edgesRemoved: [...this._visibleEdges].filter((e) => !edges.has(e)),
            edgesUpdated: updatedEdges.filter((e) => edges.has(e) && this._visibleEdges.has(e)),
        };
        if (anchor !== undefined) patch.anchor = anchor;
        this._visibleNodes = nodes;
        this._visibleEdges = edges;
        for (const n of patch.nodesRemoved) this.positions.delete(n);
        if (patch.nodesAdded.length || patch.nodesRemoved.length || patch.nodesUpdated.length
            || patch.edgesAdded.length || patch.edgesRemoved.length || patch.edgesUpdated.length) {
            this.events.emit('view', patch);
        }
    }

    /** A data mutation: keep focus/roots/selection valid, then re-derive the view. */
    private onEnginePatch(p: GraphPatch<N, E>): void {
        let stateChanged = false;
        for (const n of p.nodesRemoved) {
            if (this.roots.delete(n.id)) stateChanged = true;
            if (this.focus === n.id) { this.focus = null; stateChanged = true; }
        }
        if (this.selection && !this.validSelection(this.selection)) { this.selection = this.withFocusFallback(null); stateChanged = true; }
        // Anchor new material on the first visible endpoint of a new edge, so a
        // node added next to something on screen appears beside it.
        let anchor: string | undefined;
        for (const id of p.edgesAdded) {
            const e = this.engine.getEdge(id);
            if (!e) continue;
            if (this._visibleNodes.has(e.source)) { anchor = e.source; break; }
            if (this._visibleNodes.has(e.target)) { anchor = e.target; break; }
        }
        this.recompute(anchor, p.nodesUpdated, p.edgesUpdated);
        if (stateChanged || p.nodesUpdated.length || p.edgesUpdated.length) this.emitState('data');
    }
}
