// ============================================================
// explorer.ts — the reusable Graph Explorer component: toolbar, search,
// canvas, details panel and status line around ONE GraphViewModel.
//
// One implementation serves every presentation mode. The host decides where
// the explorer's root element lives (an embedded slot in a lesson, a floating
// popup, the fullscreen layer) and moves it with mount(); the view model —
// and, while mounted, the Cytoscape instance itself — come along untouched,
// so switching modes keeps focus, selection, expansions, history, node
// positions and viewport.
//
// Graph-type specifics come from a GraphTypeAdapter; nothing here knows what
// a concept is.
// ============================================================

import { aimAt, moveIndex, orderMoves, Walk, type Direction, type Move } from '/graph-explorer/walk.js';
import { graphViewSettings, HOVER_DIM_OPTIONS, saveGraphViewSettings } from '/graph-explorer/hover-dim.js';
import type { GraphTypeAdapter, DetailsActions, DetailsContext, NodeOverlay, VisibleGraph } from '/graph-explorer/graph-type.js';
import type { GraphViewModel, PresentationMode } from '/graph-explorer/view-model.js';
import { CytoscapeGraphView } from '/graph-explorer/cy-view.js';
import { WINDOW_DOCK_ICON, WINDOW_FULLSCREEN_ICON } from '/icons.js';

const esc = (s: string): string =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const ICON = {
    walk: '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><ellipse cx="8" cy="7" rx="2.6" ry="3.6"/><ellipse cx="16" cy="12" rx="2.6" ry="3.6"/><ellipse cx="8" cy="15" rx="1.6" ry="1.3"/><ellipse cx="16" cy="20" rx="1.6" ry="1.3"/></svg>',
    back: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
    forward: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>',
    hubs: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="6" cy="7" r="3" fill="currentColor"/><circle cx="18" cy="9" r="3" fill="currentColor"/><circle cx="11" cy="18" r="3" fill="currentColor"/><path d="M8.8 7.5l6.3 1M7.4 9.6l2.4 5.6M16.2 11.4l-3.4 4.6"/></svg>',
    overview: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="4.5" cy="6" r="2"/><circle cx="19.5" cy="6" r="2"/><circle cx="12" cy="20.5" r="2"/><path d="M6.3 7l3.6 3.2M17.7 7l-3.6 3.2M12 15v3.5"/></svg>',
    // A graduation cap: what has been learned.
    overlay: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M2 9.5L12 5l10 4.5L12 14z" fill="currentColor" fill-opacity=".35"/><path d="M6.5 11.8V16c1.5 1.6 3.3 2.4 5.5 2.4s4-.8 5.5-2.4v-4.2M22 9.5V15"/></svg>',
    fit: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
    // A centre node with nodes laid out on a ring around it: "arrange around the focus".
    layout: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="7.5" stroke-dasharray="2.5 2.5"/><circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none"/><circle cx="12" cy="4.5" r="2" fill="currentColor" stroke="none"/><circle cx="18.5" cy="15.8" r="2" fill="currentColor" stroke="none"/><circle cx="5.5" cy="15.8" r="2" fill="currentColor" stroke="none"/></svg>',
    popup: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><rect x="11" y="11" width="8" height="8" rx="1"/></svg>',
    full: WINDOW_FULLSCREEN_ICON,
    dock: WINDOW_DOCK_ICON,
    close: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};

/** An element that shows an explorer's window buttons (e.g. a title bar). */
type ModesHost = HTMLElement & { kgRequestMode?: (mode: PresentationMode) => void };

export interface ExplorerOptions<N, E> {
    vm: GraphViewModel<N, E>;
    adapter: GraphTypeAdapter<N, E>;
    /** Accessible name: "Knowledge Graph — all lessons". */
    label: string;
    /** Modes this explorer may switch to; each gets a toolbar button. */
    modes: PresentationMode[];
    /** The host moves the explorer; the explorer only asks. */
    onRequestMode: (mode: PresentationMode) => void;
    actions?: DetailsActions;
    /** Offer an "overview" button (global graph). */
    overview?: () => void;
    /** Shown when nothing is visible. */
    emptyText?: string | (() => string);
    /** Extra toolbar controls supplied by the host. */
    toolbarExtras?: HTMLElement[];
    /** Scope switch (e.g. Local / Global). The host owns what each scope means
     *  and applies it with vm.setScope(); the explorer only shows the choice. */
    scopes?: { id: string; label: string; title: string }[];
    onScope?: (id: string) => void;
    /** Host context for the details panel (e.g. the open lesson, to mark external references). */
    detailsContext?: () => DetailsContext;
    /** Another way to colour the nodes, with its own toolbar switch (mastery.ts). */
    overlay?: NodeOverlay;
    /** Builds an "Ask AI" button (the host owns the chat); omitted = no button. */
    makeAskButton?: (title: string, getMessage: () => import('/labels.js').AiAsk | null) => HTMLElement;
}

const MODE_META: Record<PresentationMode, { icon: string; title: string }> = {
    embedded: { icon: ICON.dock, title: 'Back to the lesson panel' },
    popup: { icon: ICON.popup, title: 'Compact popup' },
    fullscreen: { icon: ICON.full, title: 'Expand to fullscreen' },
    closed: { icon: ICON.close, title: 'Close the graph' },
};

export class GraphExplorer<N, E> {
    readonly root: HTMLElement;
    readonly vm: GraphViewModel<N, E>;
    private readonly adapter: GraphTypeAdapter<N, E>;
    private readonly opts: ExplorerOptions<N, E>;
    private view: CytoscapeGraphView<N, E> | null = null;
    private viewInit: Promise<void> | null = null;
    private readonly canvas: HTMLElement;
    private readonly details: HTMLElement;
    private readonly status: HTMLElement;
    private readonly overlay: HTMLElement;
    private readonly searchInput: HTMLInputElement;
    private readonly results: HTMLElement;
    private readonly depthLabel: HTMLElement;
    private readonly unsubs: (() => void)[] = [];
    private resizeObs: ResizeObserver | null = null;
    private themeObs: MutationObserver | null = null;
    private resizeFrame = 0;
    /** Until this time (ms), every size change refits — set by a mode switch,
     *  so the fit tracks the popup/fullscreen size transition to its end. */
    private fitUntil = 0;
    private statusExtra: string | (() => string) = '';
    /** Walk mode: the walk under way (null: not walking), the move aimed at, and a guard for its own selections. */
    private walk: Walk | null = null;
    private walkAim: string | null = null;
    private hopping = false;
    private readonly walkCaption: HTMLElement;
    /** Route mode: the stops picked (Shift-click), the shortest path through them (null: none yet / no connection), and the step the learner is on. */
    private stops: string[] = [];
    private route: { nodes: string[]; edges: string[] } | null = null;
    private routeAt = 0;
    private lastMountedMode: PresentationMode | null = null;
    private searchHits: string[] = [];
    private searchIndex = -1;
    private readonly reducedMotion = (): boolean =>
        typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

    constructor(opts: ExplorerOptions<N, E>) {
        this.opts = opts;
        this.vm = opts.vm;
        this.adapter = opts.adapter;
        const root = document.createElement('div');
        root.className = 'kg-explorer';
        root.setAttribute('role', 'region');
        root.setAttribute('aria-label', opts.label);
        root.dataset.graphType = opts.vm.graphType;
        root.innerHTML = `
            <div class="kg-toolbar" role="toolbar" aria-label="Graph controls">
                <div class="kg-search">
                    <input type="search" class="kg-search-input" placeholder="Search concepts…" autocomplete="off"
                           aria-label="Search concepts" aria-autocomplete="list" aria-expanded="false" role="combobox">
                    <ul class="kg-search-results hidden" role="listbox" aria-label="Matching concepts"></ul>
                </div>
                ${opts.scopes?.length ? `<span class="kg-scope" role="radiogroup" aria-label="Scope">${opts.scopes.map((sc) =>
                    `<button type="button" class="kg-scope-btn" role="radio" aria-checked="false" data-kg-scope="${esc(sc.id)}" title="${esc(sc.title)}">${esc(sc.label)}</button>`).join('')}</span>` : ''}
                <button type="button" class="kg-tb-btn" data-kg-tb="back" title="Back: the previous focus or expansion (Alt+←)" aria-label="Back">${ICON.back}</button>
                <button type="button" class="kg-tb-btn" data-kg-tb="forward" title="Next focus (Alt+→)" aria-label="Next focus">${ICON.forward}</button>
                ${opts.overview ? `<button type="button" class="kg-tb-btn" data-kg-tb="overview" title="Overview of the best-connected concepts" aria-label="Overview">${ICON.overview}</button>` : ''}
                <button type="button" class="kg-tb-btn" data-kg-tb="hubs" title="Hubs: the best-connected concepts and what links them; + on a hub expands it" aria-label="Show hubs">${ICON.hubs}</button>
                <button type="button" class="kg-tb-btn" data-kg-tb="walk" aria-pressed="false" title="Walk: hop from concept to concept along their links (W)" aria-label="Walk the graph">${ICON.walk}</button>
                ${opts.overlay ? `<button type="button" class="kg-tb-btn" data-kg-tb="overlay" aria-pressed="false" title="${esc(opts.overlay.title)}" aria-label="${esc(opts.overlay.label)}">${ICON.overlay}</button>` : ''}
                <button type="button" class="kg-tb-btn" data-kg-tb="layout" title="Arrange nodes in rings around the focus" aria-label="Arrange around the focus">${ICON.layout}</button>
                <span class="kg-depth" role="group" aria-label="Neighbourhood depth">
                    <button type="button" class="kg-tb-btn" data-kg-tb="depth-" title="Fewer hops around the focus" aria-label="Decrease depth">−</button>
                    <span class="kg-depth-label" aria-live="polite">1-hop</span>
                    <button type="button" class="kg-tb-btn" data-kg-tb="depth+" title="More hops around the focus" aria-label="Increase depth">+</button>
                </span>
                <span class="kg-tb-sep"></span>
                <span class="kg-zoom" role="group" aria-label="Zoom">
                    <button type="button" class="kg-tb-btn" data-kg-tb="zoom-" title="Zoom out (−)" aria-label="Zoom out">−</button>
                    <span class="kg-zoom-level" title="Double-click to fit" aria-live="polite">100%</span>
                    <button type="button" class="kg-tb-btn" data-kg-tb="zoom+" title="Zoom in (+)" aria-label="Zoom in">+</button>
                    <button type="button" class="kg-tb-btn" data-kg-tb="fit" title="Zoom to fit (F, or double-click the background)" aria-label="Zoom to fit">${ICON.fit}</button>
                </span>
                <span class="kg-tb-extras"></span>
                <span class="kg-tb-spacer"></span>
                <span class="kg-settings code-view-settings"></span>
                <span class="kg-tb-modes"></span>
            </div>
            <div class="kg-body">
                <div class="kg-canvas-wrap">
                    <div class="kg-canvas" tabindex="0" aria-label="Graph canvas. Click a concept to inspect it; double-click to expand. The details panel lists every relationship as a button."></div>
                    <div class="kg-overlay" aria-live="polite"></div>
                    <div class="kg-walk-caption" aria-live="polite" hidden></div>
                    <ul class="kg-overlay-key" aria-label="What the colours mean" hidden></ul>
                </div>
                <aside class="kg-details" aria-label="Details" aria-live="polite"></aside>
            </div>
            <div class="kg-statusline" aria-live="polite"></div>`;
        this.root = root;
        this.canvas = root.querySelector('.kg-canvas')!;           // ! — created by the template above
        this.details = root.querySelector('.kg-details')!;
        this.status = root.querySelector('.kg-statusline')!;
        this.overlay = root.querySelector('.kg-overlay')!;
        this.walkCaption = root.querySelector('.kg-walk-caption')!;
        this.searchInput = root.querySelector('.kg-search-input')!;
        this.results = root.querySelector('.kg-search-results')!;
        this.depthLabel = root.querySelector('.kg-depth-label')!;
        const extras = root.querySelector('.kg-tb-extras')!;
        for (const el of opts.toolbarExtras ?? []) extras.appendChild(el);
        this.buildSettings(root.querySelector('.kg-settings')!);
        this.renderModeButtons();
        this.wire();
        this.unsubs.push(this.vm.events.on('state', () => this.renderChrome()));
        this.unsubs.push(this.vm.events.on('view', () => this.renderChrome()));
        if (opts.overlay) this.unsubs.push(opts.overlay.subscribe(() => { this.view?.paintOverlay(); this.renderChrome(); }));
        this.renderChrome();
    }

    get cyView(): CytoscapeGraphView<N, E> | null { return this.view; }

    /** Put the explorer into `host` (moving it if it lives elsewhere) and make sure it renders. */
    async mount(host: HTMLElement, mode: PresentationMode): Promise<void> {
        if (this.root.parentElement !== host) host.appendChild(this.root);
        this.root.dataset.mode = mode;
        this.vm.setPresentation(mode);
        this.renderModeButtons();
        this.observe();
        if (!this.view) {
            this.overlay.innerHTML = '<div class="kg-loading"><span class="kg-spinner" aria-hidden="true"></span>Loading graph…</div>';
            const zoomLabel = this.root.querySelector<HTMLElement>('.kg-zoom-level')!; // ! — in the template
            this.view = new CytoscapeGraphView(this.canvas, this.vm, this.adapter, {
                reducedMotion: this.reducedMotion,
                onZoom: (pct) => { zoomLabel.textContent = `${pct}%`; },
                onMultiTap: (id) => this.toggleStop(id),
                onBackgroundTap: () => this.endRoute(),
                overlayClass: () => this.opts.overlay?.isOn() ? this.opts.overlay.classOf : null,
            });
            this.viewInit = this.view.init().catch((err) => {
                console.error('[graph-explorer] failed to start the renderer', err);
                this.view = null;
                this.overlay.innerHTML = '<div class="kg-error" role="alert">The graph renderer failed to load.</div>';
            });
            await this.viewInit;
            this.renderChrome();
        } else {
            await this.viewInit;
            // Same Cytoscape instance, new box. A different mode means a very
            // different box (fullscreen → popup), so fit the graph to it —
            // keeping the old zoom would leave it overflowing. The panel
            // animates its size, so keep refitting until that settles.
            const modeChanged = this.lastMountedMode !== null && this.lastMountedMode !== mode;
            if (modeChanged) this.fitUntil = performance.now() + 600;
            requestAnimationFrame(() => { this.view?.resize(); if (modeChanged) this.view?.fit(false); });
        }
        this.lastMountedMode = mode;
        // Popup / fullscreen take keyboard focus so the graph's keys work right
        // away (the status-bar entry then moves it on to the search box).
        if (mode !== 'embedded' && !this.root.contains(document.activeElement)) {
            this.canvas.focus({ preventScroll: true });
        }
    }

    /** Tear down the renderer (closing). The view model keeps all exploration state. */
    unmount(): void {
        this.view?.destroy();
        this.view = null;
        this.viewInit = null;
        this.resizeObs?.disconnect(); this.resizeObs = null;
        this.themeObs?.disconnect(); this.themeObs = null;
        this.root.remove();
        this.vm.setPresentation('closed');
    }

    /** Permanently dispose (explorer + its listeners). */
    dispose(): void {
        this.unmount();
        for (const u of this.unsubs.splice(0)) u();
    }

    /** Enable/disable one scope choice (e.g. Local when the lesson has no graph). */
    setScopeAvailable(id: string, available: boolean, title?: string): void {
        const b = this.root.querySelector<HTMLButtonElement>(`[data-kg-scope="${CSS.escape(id)}"]`);
        if (!b) return;
        b.disabled = !available;
        if (title) b.title = title;
    }

    /** Host text after the counts; a function is re-read on every render (so it can follow scope). */
    setStatusExtra(html: string | (() => string)): void { this.statusExtra = html; this.renderChrome(); }

    focusSearch(): void { this.searchInput.focus(); this.searchInput.select(); }

    private observe(): void {
        if (!this.resizeObs && typeof ResizeObserver === 'function') {
            this.resizeObs = new ResizeObserver(() => {
                cancelAnimationFrame(this.resizeFrame);
                this.resizeFrame = requestAnimationFrame(() => {
                    this.view?.resize();
                    if (performance.now() < this.fitUntil) this.view?.fit(false);
                });
            });
            this.resizeObs.observe(this.canvas);
        }
        if (!this.themeObs) {
            this.themeObs = new MutationObserver(() => this.view?.restyle());
            this.themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-palette'] });
        }
    }

    /** Where the window buttons (lesson panel / popup / fullscreen / close) go:
     *  a host's title bar when it has one, else the explorer's own toolbar. */
    private modesHost: ModesHost | null = null;

    setModeButtonsHost(host: HTMLElement | null): void {
        const h = host as ModesHost | null;
        if (h === this.modesHost) return;
        // Leaving a host: clear it if it still shows OUR buttons.
        const old = this.modesHost;
        if (old && old.kgRequestMode === this.opts.onRequestMode) { old.innerHTML = ''; old.kgRequestMode = undefined; }
        this.modesHost = h;
        if (h) {
            // A host is shared (one title bar, several explorers): it calls
            // whichever explorer put its buttons there last.
            h.kgRequestMode = this.opts.onRequestMode;
            if (!h.dataset.kgModesWired) {
                h.dataset.kgModesWired = '1';
                h.addEventListener('click', (ev) => {
                    const b = (ev.target as Element).closest<HTMLElement>('[data-kg-mode]');
                    if (!b) return;
                    ev.stopPropagation();
                    h.kgRequestMode?.(b.dataset.kgMode as PresentationMode);
                });
            }
        }
        this.renderModeButtons();
    }

    private renderModeButtons(): void {
        const inToolbar = this.root.querySelector<HTMLElement>('.kg-tb-modes')!;
        if (this.modesHost) {
            inToolbar.innerHTML = '';
            this.modesHost.kgRequestMode = this.opts.onRequestMode;
        }
        const box = this.modesHost ?? inToolbar;
        const cur = this.vm.presentation;
        // The full set, always in the same order (dock · compact · fullscreen ·
        // close), with the current mode shown pressed — buttons don't come and
        // go as the mode changes. Close (and a press on the current mode) does
        // what it says; the current one is simply a no-op.
        // Close belongs to a popped-out graph (popup / fullscreen), which always
        // has it; a docked one folds away with its panel instead.
        const order: PresentationMode[] = ['embedded', 'popup', 'fullscreen', 'closed'];
        const popped = cur === 'popup' || cur === 'fullscreen';
        box.innerHTML = order.filter((m) => (m === 'closed' ? popped : this.opts.modes.includes(m))).map((m) => {
            const on = m === cur;
            const title = on ? `${MODE_META[m].title} (current)` : MODE_META[m].title;
            return `<button type="button" class="kg-tb-btn kg-mode-btn${on ? ' active' : ''}" data-kg-mode="${m}" `
                + `aria-pressed="${m === 'closed' ? 'false' : String(on)}" title="${esc(title)}" aria-label="${esc(title)}">${MODE_META[m].icon}</button>`;
        }).join('');
    }

    /**
     * The graph's settings (⚙), styled as the code panel's: kept in this
     * browser (hover-dim.ts), shared by every graph view.
     */
    private buildSettings(wrap: HTMLElement): void {
        const toggle = document.createElement('button');
        toggle.type = 'button'; toggle.className = 'code-view-settings-btn'; toggle.textContent = '⚙';
        toggle.title = 'Graph settings'; toggle.setAttribute('aria-label', 'Graph settings');
        toggle.setAttribute('aria-haspopup', 'true'); toggle.setAttribute('aria-expanded', 'false');
        const menu = document.createElement('div');
        menu.className = 'code-view-menu kg-settings-menu'; menu.hidden = true;
        const close = () => {
            menu.hidden = true; toggle.setAttribute('aria-expanded', 'false');
            document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', escape, true);
        };
        const outside = (e: Event) => { if (!wrap.contains(e.target as Node)) close(); };
        const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(); toggle.focus(); } };
        const fill = () => {
            const head = document.createElement('div');
            head.className = 'code-view-heading'; head.textContent = 'Hover highlight';
            head.title = 'Hovering a concept keeps it and its neighbours lit and fades the rest, more in a crowded view';
            menu.replaceChildren(head);
            const name = `kg-hover-dim-${Math.random().toString(36).slice(2, 8)}`;
            for (const [mode, text, title] of HOVER_DIM_OPTIONS) {
                const row = document.createElement('label');
                row.className = 'code-view-option'; row.title = title;
                const radio = document.createElement('input');
                radio.type = 'radio'; radio.name = name; radio.value = mode; radio.checked = graphViewSettings().hoverDim === mode;
                radio.addEventListener('change', () => { if (radio.checked) saveGraphViewSettings({ hoverDim: mode }); });
                const label = document.createElement('span'); label.textContent = text;
                row.append(radio, label);
                menu.append(row);
            }
        };
        toggle.addEventListener('click', () => {
            if (!menu.hidden) { close(); return; }
            fill(); menu.hidden = false; toggle.setAttribute('aria-expanded', 'true');
            document.addEventListener('pointerdown', outside, true); document.addEventListener('keydown', escape, true);
            menu.querySelector<HTMLInputElement>('input:checked')?.focus();
        });
        wrap.append(toggle, menu);
    }

    // ---------- rendering ----------

    private renderChrome(): void {
        const vm = this.vm;
        const back = this.root.querySelector<HTMLButtonElement>('[data-kg-tb="back"]')!;
        back.disabled = !vm.canGoBack;
        for (const b of this.root.querySelectorAll<HTMLButtonElement>('[data-kg-scope]')) {
            const on = b.dataset.kgScope === vm.scopeId;
            b.classList.toggle('active', on);
            b.setAttribute('aria-checked', String(on));
        }
        this.root.querySelector<HTMLButtonElement>('[data-kg-tb="forward"]')!.disabled = !vm.canGoForward;
        const depthBox = this.root.querySelector<HTMLElement>('.kg-depth')!;
        this.depthLabel.textContent = vm.focus === null ? 'overview' : vm.hubView ? 'hubs' : `${vm.focusDepth}-hop`;
        this.root.querySelector('[data-kg-tb="hubs"]')?.classList.toggle('active', vm.hubView);
        this.renderOverlayKey();
        this.renderDetails();
        const shown = vm.visibleNodes.size;
        const total = vm.scopedNodeCount();       // Local counts only the lesson's concepts
        let s = `${shown} of ${total} concept${total === 1 ? '' : 's'} shown · ${vm.visibleEdges.size} relationship${vm.visibleEdges.size === 1 ? '' : 's'}`;
        if (vm.truncated) s += ` · <span class="kg-warn">limited to ${vm.maxVisible} — focus or search to see more</span>`;
        const extra = typeof this.statusExtra === 'function' ? this.statusExtra() : this.statusExtra;
        if (extra) s += ` · ${extra}`;
        if (this.walk) s += ` · <span class="kg-walk-score">walking: ${this.walk.visited.size} visited, ${this.walk.hops} hop${this.walk.hops === 1 ? '' : 's'}</span>`;
        this.status.innerHTML = s;
        if (this.view?.isReady) {
            this.overlay.innerHTML = shown ? ''
                : `<div class="kg-empty">${esc((typeof this.opts.emptyText === 'function' ? this.opts.emptyText() : this.opts.emptyText)
                    ?? 'Nothing to show yet. Search for a concept to start exploring.')}</div>`;
        }
    }

    /** The switch, and what the overlay's colours mean with how many concepts in view have each. */
    private renderOverlayKey(): void {
        const ov = this.opts.overlay;
        if (!ov) return;
        const on = ov.isOn();
        this.root.querySelector('[data-kg-tb="overlay"]')?.setAttribute('aria-pressed', String(on));
        const box = this.root.querySelector<HTMLElement>('.kg-overlay-key')!;   // ! — in the template
        box.hidden = !on;
        if (!on) { box.replaceChildren(); return; }
        const count = new Map<string, number>();
        for (const id of this.vm.visibleNodes) { const c = ov.classOf(id); count.set(c, (count.get(c) ?? 0) + 1); }
        box.innerHTML = ov.key().map(([cls, name, meaning]) => {
            const n = count.get(cls) ?? 0;
            return `<li class="${n ? '' : 'kg-key-empty'}" title="${esc(`${meaning}. ${n} in view.`)}"><span class="kg-swatch kg-swatch-node ${esc(cls)}"></span>${esc(name)} <span class="kg-key-count">${n}</span></li>`;
        }).join('');
    }

    private renderDetails(): void {
        if (this.stops.length) { this.renderRoute(); return; }
        const vm = this.vm;
        const sel = vm.selection;
        if (sel?.kind === 'node') {
            const n = vm.engine.getNode(sel.id);
            if (n) {
                this.details.innerHTML = this.adapter.nodeDetailsHtml(n, vm.engine,
                    { ...this.opts.detailsContext?.(), expanded: vm.isExpanded(sel.id), isFocus: vm.focus === sel.id, hidden: vm.hiddenNeighborCount(sel.id) });
                this.details.dataset.kgFor = sel.id;
                const ov = this.opts.overlay;
                if (ov) this.details.querySelector('.kg-details-head')?.insertAdjacentHTML('afterend', ov.detailsHtml(sel.id));
                const ask = this.adapter.askPrompt;
                // Read at click time, so the question matches what is on screen then.
                if (ask) this.addAskButton(`Ask AI about ${this.adapter.nodeLabel(n)}`, () => ask(n, vm.engine, this.visibleGraph()));
                return;
            }
        } else if (sel?.kind === 'edge') {
            const e = vm.engine.getEdge(sel.id);
            if (e) {
                this.details.innerHTML = this.adapter.edgeDetailsHtml(e, vm.engine, this.opts.detailsContext?.());
                this.details.dataset.kgFor = sel.id;
                const ask = this.adapter.askEdgePrompt;
                if (ask) this.addAskButton('Ask AI about this relationship', () => ask(e, vm.engine, this.visibleGraph()));
                return;
            }
        }
        delete this.details.dataset.kgFor;
        this.details.innerHTML = `<p class="kg-details-hint">Select a concept or relationship to see its details.</p>`
            + `<p class="kg-details-hint kg-kbd-hint">Keys: <kbd>/</kbd> search (<kbd>Enter</kbd> focus, <kbd>Shift</kbd>+<kbd>Enter</kbd> add with the path to it) · <kbd>Enter</kbd> focus selected · `
            + `<kbd>]</kbd>/<kbd>[</kbd> the node's <b>+N</b>/<b>−</b> button or double-click: show/hide neighbours · <kbd>Alt</kbd>+<kbd>←</kbd>/<kbd>→</kbd> back/forward · <kbd>F</kbd> fit</p>`
            + this.legendHtml();
    }

    private visibleGraph(): VisibleGraph {
        return { focus: this.vm.focus, nodes: this.vm.visibleNodes, edges: this.vm.visibleEdges };
    }

    private addAskButton(title: string, getMessage: () => string): void {
        const head = this.details.querySelector('.kg-details-head');
        if (!head || !this.opts.makeAskButton) return;
        head.appendChild(this.opts.makeAskButton(title, getMessage));
    }

    private legendHtml(): string {
        const lg = this.adapter.legend();
        // An overlay colours the nodes (its key is on the canvas): here only the shapes still mean something.
        const ov = this.opts.overlay, shapes = !!ov?.isOn();
        const colours = !ov || !shapes ? '' : `<div class="kg-legend"><div class="kg-legend-title">${esc(ov.name)}</div>`
            + ov.key().map(([cls, name, meaning]) => `<div class="kg-legend-row"><span class="kg-swatch kg-swatch-node ${esc(cls)}"></span><span><b>${esc(name)}</b> · ${esc(meaning)}</span></div>`).join('')
            + `<p class="kg-mastery-facts">${esc(ov.about)}</p></div>`;
        return `${colours}<div class="kg-legend${shapes ? ' kg-legend-shapes' : ''}"><div class="kg-legend-title">Legend${shapes ? ' (shapes)' : ''}</div>`
            + lg.nodes.map(([cls, label]) => `<div class="kg-legend-row"><span class="kg-swatch kg-swatch-node ${esc(cls)}"></span>${esc(label)}</div>`).join('')
            + lg.edges.map(([cls, label]) => `<div class="kg-legend-row"><span class="kg-swatch kg-swatch-edge ${esc(cls)}"></span>${esc(label)}</div>`).join('')
            + `</div>`;
    }

    // ---------- interaction ----------

    private wire(): void {
        const root = this.root;
        root.addEventListener('click', (ev) => {
            const t = ev.target as HTMLElement;
            const tb = t.closest<HTMLElement>('[data-kg-tb]');
            if (tb) { this.toolbarAction(tb.dataset.kgTb!); return; }          // ! — selector guarantees it
            const scope = t.closest<HTMLButtonElement>('[data-kg-scope]');
            if (scope) { if (!scope.disabled) this.opts.onScope?.(scope.dataset.kgScope!); return; }
            const mode = t.closest<HTMLElement>('[data-kg-mode]');
            if (mode) { this.opts.onRequestMode(mode.dataset.kgMode as PresentationMode); return; }
            const hit = t.closest<HTMLElement>('.kg-search-results [data-kg-hit]');
            const addHit = t.closest<HTMLElement>('.kg-search-results [data-kg-add]');
            if (addHit) { this.pickSearch(addHit.dataset.kgAdd!, true); return; }
            if (hit) { this.pickSearch(hit.dataset.kgHit!); return; }
            if (!t.closest('.kg-details')) return;
            const routeBtn = t.closest<HTMLElement>('[data-kg-route]');
            if (routeBtn) { this.routeAction(routeBtn.dataset.kgRoute!); return; }
            const nodeBtn = t.closest<HTMLElement>('[data-kg-node]');
            if (nodeBtn) { this.selectAndShow(nodeBtn.dataset.kgNode!); return; }
            const edgeBtn = t.closest<HTMLElement>('[data-kg-edge]');
            if (edgeBtn) { this.vm.select({ kind: 'edge', id: edgeBtn.dataset.kgEdge! }); return; }
            const nav = t.closest<HTMLElement>('[data-kg-lesson]');
            if (nav) {
                this.opts.actions?.openLesson?.(nav.dataset.kgLesson!, Number(nav.dataset.kgScene), Number(nav.dataset.kgStep));
                return;
            }
            const act = t.closest<HTMLElement>('[data-kg-action]');
            if (act) this.detailsAction(act.dataset.kgAction!);
        });
        this.root.querySelector('.kg-zoom-level')!.addEventListener('dblclick', () => this.view?.fit());
        this.searchInput.addEventListener('input', () => this.runSearch());
        this.searchInput.addEventListener('keydown', (ev) => {
            if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
                ev.preventDefault();
                if (!this.searchHits.length) return;
                const d = ev.key === 'ArrowDown' ? 1 : -1;
                this.searchIndex = (this.searchIndex + d + this.searchHits.length) % this.searchHits.length;
                this.renderSearch();
            } else if (ev.key === 'Enter') {
                ev.preventDefault();
                const id = this.searchHits[Math.max(0, this.searchIndex)];
                if (id) this.pickSearch(id, ev.shiftKey);
            } else if (ev.key === 'Escape') {
                if (this.searchInput.value) { ev.stopPropagation(); this.searchInput.value = ''; this.runSearch(); }
            }
        });
        this.searchInput.addEventListener('blur', () => setTimeout(() => this.hideSearch(), 150));
        root.addEventListener('keydown', (ev) => this.onKey(ev));
        this.unsubs.push(this.vm.events.on('state', ({ reason }) => { this.onWalkState(reason); this.onRouteState(reason); }));
        // Clicking the canvas must give the graph keyboard focus, or its keys
        // fall through to the app's own single-letter shortcuts (C opens chat).
        // Cytoscape's mousedown handler deliberately blurs the active element
        // (blurActiveDomElement), so focusing on press is undone — take focus
        // on RELEASE, after Cytoscape has run.
        this.canvas.addEventListener('pointerup', () => {
            if (document.activeElement !== this.canvas) this.canvas.focus({ preventScroll: true });
        });
        // The keys work anywhere in the panel, not just on the canvas: a click on
        // a non-control part (details text, toolbar gaps, status line) also
        // hands keyboard focus to the graph. Controls keep their own focus (the
        // keys work from them too), and a text selection is never disturbed.
        root.addEventListener('pointerup', (ev) => {
            const t = ev.target as Element;
            if (this.canvas.contains(t)) return;                         // handled above
            if (t.closest('input, textarea, select, button, a, [tabindex], [contenteditable]')) return;
            if (this.root.contains(document.activeElement) && document.activeElement !== document.body) return;
            const sel = window.getSelection();
            if (sel && !sel.isCollapsed && this.root.contains(sel.anchorNode)) return;
            this.canvas.focus({ preventScroll: true });
        });
    }

    private onKey(ev: KeyboardEvent): void {
        const t = ev.target as HTMLElement;
        if (t.closest('input, textarea, select')) return;
        if (ev.metaKey || ev.ctrlKey) return;
        if (this.stops.length && this.routeKey(ev)) { ev.preventDefault(); ev.stopPropagation(); return; }
        if (this.walk && this.walkKey(ev, t)) { ev.preventDefault(); ev.stopPropagation(); return; }
        const vm = this.vm;
        const sel = vm.selection?.kind === 'node' ? vm.selection.id : null;
        let handled = true;
        // Fall back to the physical key for layouts whose ev.key differs.
        const key = ev.key && ev.key !== 'Unidentified' ? ev.key
            : ({ Slash: '/', Minus: '-', Equal: '=', NumpadAdd: '+', NumpadSubtract: '-', BracketRight: ']', BracketLeft: '[' } as Record<string, string>)[ev.code] ?? ev.key;
        switch (key) {
            case '/': this.focusSearch(); break;
            case 'ArrowLeft': if (ev.altKey) vm.back(); else handled = false; break;
            case 'ArrowRight': if (ev.altKey) vm.forward(); else handled = false; break;
            case 'Backspace': vm.back(); break;
            case '+': case '=': this.view?.zoomBy(1.2); break;
            case '-': case '_': this.view?.zoomBy(1 / 1.2); break;
            case 'f': case 'F': this.view?.fit(); break;
            case 'w': case 'W': if (!ev.altKey) this.startWalk(); else handled = false; break;
            case ']': if (sel) vm.expand(sel); break;      // more neighbours
            case '[': if (sel) vm.collapse(sel); break;    // fewer
            // Enter on a focused button activates the button; anywhere else in the graph it focuses the selection.
            case 'Enter': if (sel && !t.closest('button, a')) { vm.focusOn(sel); } else handled = false; break;
            default: handled = false;
        }
        if (handled) { ev.preventDefault(); ev.stopPropagation(); }
    }

    // ---------- route mode ----------

    /**
     * Shift/⌘/Ctrl-click: add a stop (the concept selected before counts as
     * the first), or drop one already picked. Two stops or more: the shortest
     * route through them in order, brought on screen, lit, and listed in the
     * details panel as directions to step through.
     */
    /**
     * The route picked now (null: none): its stops, the concepts along it and the relations between them, in order,
     * whether the stops connect (`found`), and the step the learner is on (`at`, an index into `nodes`).
     */
    routeState(): { stops: string[]; nodes: string[]; edges: string[]; found: boolean; at: number } | null {
        if (!this.stops.length) return null;
        return { stops: [...this.stops], nodes: [...(this.route?.nodes ?? this.stops)], edges: [...(this.route?.edges ?? [])],
            found: !!this.route, at: this.routeAt };
    }

    /** A route changed: the views that read it (the notebook's scope) follow. */
    private announceRoute(): void {
        window.dispatchEvent(new CustomEvent('algebench:kgchange', { detail: { reason: 'route' } }));
    }

    toggleStop(id: string): void {
        if (this.walk) this.endWalk();
        if (!this.stops.length) {
            const sel = this.vm.selection;
            if (sel?.kind === 'node' && sel.id !== id) this.stops.push(sel.id);
        }
        const at = this.stops.indexOf(id);
        if (at >= 0) this.stops.splice(at, 1); else this.stops.push(id);
        if (!this.stops.length) { this.endRoute(); return; }
        this.root.classList.add('kg-routing');
        this.route = this.stops.length > 1 ? this.vm.shortestRoute(this.stops) : null;
        if (this.route) this.vm.showAll(this.route.nodes);
        // A new stop: stand on it (at the end of the route when it is the last).
        const nodes = this.route?.nodes ?? this.stops;
        this.routeAt = at >= 0 ? 0 : Math.max(0, nodes.lastIndexOf(this.stops[this.stops.length - 1]!));
        this.routeStep(this.routeAt, false);
        if (this.route) this.view?.fitTo(this.route.nodes);
        this.announceRoute();
    }

    endRoute(): void {
        if (!this.stops.length && !this.route) return;
        this.stops = [];
        this.route = null;
        this.routeAt = 0;
        this.root.classList.remove('kg-routing');
        this.view?.setRoute(null);
        if (!this.walk) this.walkCaption.hidden = true;
        this.renderChrome();
        this.announceRoute();
    }

    /** Stand on step `i` of the route: selected (the panel shows the route), lit, and its link read out. */
    private routeStep(i: number, follow = true): void {
        const nodes = this.route?.nodes ?? this.stops;
        if (!nodes.length) return;
        this.routeAt = Math.max(0, Math.min(nodes.length - 1, i));
        const here = nodes[this.routeAt]!;
        this.walkSelect(here);
        this.view?.setRoute({ stops: this.stops, nodes: this.route?.nodes ?? [], edges: this.route?.edges ?? [], here });
        if (follow) this.view?.follow(here);
        const edgeId = this.route && this.routeAt > 0 ? this.route.edges[this.routeAt - 1] : undefined;
        const edge = edgeId ? this.vm.engine.getEdge(edgeId) : null;
        if (edge) {
            const [a, b] = [edge.source, edge.target].map((v) => `<b>${esc(this.nameOf(v))}</b>`);
            this.walkSay(`${a} <span class="kg-walk-rel">${esc(this.adapter.edgeLabel(edge))} →</span> ${b}`);
        } else if (this.route) this.walkSay(`Route start: <b>${esc(this.nameOf(here))}</b> — <kbd>→</kbd> to step along`);
        else if (this.stops.length > 1) this.walkSay('No route: these concepts aren\'t connected by the relationships shown');
        else this.walkSay(`Shift-click another concept to find the shortest route from <b>${esc(this.nameOf(here))}</b>`);
        this.renderChrome();
    }

    private routeAction(action: string): void {
        if (action === 'prev') this.routeStep(this.routeAt - 1);
        else if (action === 'next') this.routeStep(this.routeAt + 1);
        else if (action === 'end') this.endRoute();
    }

    private routeKey(ev: KeyboardEvent): boolean {
        if (ev.altKey) return false;
        const last = (this.route?.nodes ?? this.stops).length - 1;
        switch (ev.key) {
            case 'ArrowLeft': case 'ArrowUp': this.routeStep(this.routeAt - 1); return true;
            case 'ArrowRight': case 'ArrowDown': this.routeStep(this.routeAt + 1); return true;
            case 'Home': this.routeStep(0); return true;
            case 'End': this.routeStep(last); return true;
            case 'Escape': this.endRoute(); return true;
            default: return false;
        }
    }

    /** A click while routing: a step of the route is stood on; anything else (or deselecting) leaves route mode. */
    private onRouteState(reason: string): void {
        if (!this.stops.length || this.hopping || reason !== 'selection') return;
        const sel = this.vm.selection;
        const nodes = this.route?.nodes ?? this.stops;
        const i = sel?.kind === 'node' ? nodes.indexOf(sel.id) : -1;
        if (i >= 0) this.routeStep(i);
        else this.endRoute();
    }

    /** The details panel while routing: the route as directions, each step a button, with the link between steps. */
    private renderRoute(): void {
        const nodes = this.route?.nodes ?? this.stops;
        const stops = new Set(this.stops);
        const hops = this.route ? this.route.edges.length : 0;
        const head = this.route ? `Route · ${hops} hop${hops === 1 ? '' : 's'}`
            : this.stops.length > 1 ? 'No route' : 'Route';
        let list = '';
        nodes.forEach((id, i) => {
            if (i > 0 && this.route) {
                const e = this.vm.engine.getEdge(this.route.edges[i - 1]!);
                if (e) {
                    const forward = e.source === nodes[i - 1];
                    const label = esc(this.adapter.edgeLabel(e));
                    const sentence = esc(`${this.nameOf(e.source)} ${this.adapter.edgeLabel(e)} ${this.nameOf(e.target)}`);
                    list += `<li class="kg-route-link" title="${sentence}">${forward ? `${label} ↓` : `↑ ${label}`}</li>`;
                }
            }
            const cls = `kg-route-step${i === this.routeAt ? ' here' : ''}${stops.has(id) ? ' stop' : ''}`;
            list += `<li class="${cls}"><button type="button" class="kg-link" data-kg-node="${esc(id)}"${i === this.routeAt ? ' aria-current="step"' : ''}>${esc(this.nameOf(id))}</button></li>`;
        });
        const nav = this.route
            ? `<div class="kg-route-nav"><button type="button" class="kg-btn" data-kg-route="prev" title="Previous step (←)" ${this.routeAt === 0 ? 'disabled' : ''}>◀</button>`
              + `<span>step ${this.routeAt + 1} of ${nodes.length}</span>`
              + `<button type="button" class="kg-btn" data-kg-route="next" title="Next step (→)" ${this.routeAt === nodes.length - 1 ? 'disabled' : ''}>▶</button></div>`
            : '';
        const empty = this.stops.length > 1 && !this.route
            ? '<p class="kg-details-hint">These concepts aren\'t connected through the relationships shown. Show more relationship types, or pick other stops.</p>' : '';
        this.details.innerHTML = `<div class="kg-route"><div class="kg-route-head"><h3>${head}</h3>`
            + `<button type="button" class="kg-btn" data-kg-route="end" title="Leave route mode (Esc)">✕</button></div>`
            + nav + `<ol class="kg-route-steps">${list}</ol>` + empty
            + '<p class="kg-details-hint">Shift-click concepts to add or drop stops · click a step or use ← → · click elsewhere or Esc to leave</p></div>';
        delete this.details.dataset.kgFor;
    }

    // ---------- walk mode (walk.ts) ----------

    /** Start walking from the selected concept (else the focus, else any on screen). */
    startWalk(): void {
        const vm = this.vm;
        const sel = vm.selection?.kind === 'node' ? vm.selection.id : null;
        const start = [sel, vm.focus, ...vm.visibleNodes].find((id): id is string => !!id && vm.visibleNodes.has(id));
        if (!start || !this.view?.isReady) return;
        this.endRoute();
        this.walk = new Walk(start);
        this.walkAim = null;
        this.root.classList.add('kg-walking');
        this.root.querySelector('[data-kg-tb="walk"]')?.setAttribute('aria-pressed', 'true');
        this.walkSelect(start);
        this.openHere();
        this.view.follow(start);
        // The keys go to the graph: left on the Walk button, the first Enter would press it again and end the walk.
        this.canvas.focus({ preventScroll: true });
        this.drawWalk();
        this.walkSay(`<b>${esc(this.nameOf(start))}</b> — press a move's key, or aim with the arrows and <kbd>Enter</kbd> · `
            + '<kbd>Backspace</kbd> back · <kbd>Esc</kbd> ends');
        this.renderChrome();
    }

    endWalk(): void {
        if (!this.walk) return;
        this.walk = null;
        this.walkAim = null;
        this.root.classList.remove('kg-walking');
        this.root.querySelector('[data-kg-tb="walk"]')?.setAttribute('aria-pressed', 'false');
        this.view?.setWalk(null);
        this.walkCaption.hidden = true;
        this.renderChrome();
    }

    private nameOf(id: string): string {
        const n = this.vm.engine.getNode(id);
        return n ? this.adapter.nodeLabel(n) : id;
    }

    private walkSay(html: string): void {
        this.walkCaption.innerHTML = html;
        this.walkCaption.hidden = false;
    }

    /** Select without it counting as a jump (the selection listener hops on the learner's clicks). */
    private walkSelect(id: string): void {
        this.hopping = true;
        try { this.vm.select({ kind: 'node', id }); } finally { this.hopping = false; }
    }

    /** Standing on a concept opens it: its hidden neighbours join the view as new moves (not on Back's history). */
    private openHere(): void {
        const here = this.walk?.here;
        if (here && !this.vm.isExpanded(here) && this.vm.hiddenNeighborCount(here) > 0) this.vm.expand(here, undefined, { record: false });
    }

    private walkMoves(): { at: { x: number; y: number }; moves: Move[] } | null {
        const r = this.walk && this.view?.walkMoves(this.walk.here);
        return r ? { at: r.at, moves: orderMoves(r.at, r.moves) } : null;
    }

    private drawWalk(): void {
        const w = this.walk;
        if (!w || !this.view) return;
        const moves = this.walkMoves()?.moves ?? [];
        if (this.walkAim && !moves.some((m) => m.id === this.walkAim)) this.walkAim = null;
        this.view.setWalk({ here: w.here, moves, aim: this.walkAim, visited: w.visited, trail: w.trailEdges() });
    }

    /** Hop to `id`: along a link when it is a move, else a jump. Reads the link out. */
    private hopTo(id: string): void {
        const w = this.walk;
        if (!w || id === w.here || !this.vm.visibleNodes.has(id)) return;
        const from = w.here;
        const move = this.walkMoves()?.moves.find((m) => m.id === id);
        const fresh = w.hop(id, move?.edge ?? '');
        this.walkAim = null;
        this.walkSelect(id);
        this.openHere();
        this.view?.follow(id);
        this.drawWalk();
        // Newly opened neighbours are still flying in: number them again once they land.
        window.setTimeout(() => { if (this.walk?.here === id) this.drawWalk(); }, 450);
        const edge = move ? this.vm.engine.getEdge(move.edge) : null;
        const tag = fresh ? ' <span class="kg-walk-new">new</span>' : '';
        if (edge) {
            const [a, b] = [edge.source, edge.target].map((v) => `<b>${esc(this.nameOf(v))}</b>`);
            this.walkSay(`${a} <span class="kg-walk-rel">${esc(this.adapter.edgeLabel(edge))} →</span> ${b}${tag}`);
        } else this.walkSay(`Jumped from ${esc(this.nameOf(from))} to <b>${esc(this.nameOf(id))}</b>${tag}`);
        this.renderChrome();
    }

    /** Walk keys; true when handled. */
    private walkKey(ev: KeyboardEvent, t: HTMLElement): boolean {
        const w = this.walk!;           // ! — only called while walking
        const arrows: Record<string, Direction> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
        if (arrows[ev.key] && !ev.altKey) {
            const r = this.walkMoves();
            if (!r) return true;
            this.walkAim = aimAt(r.at, r.moves, arrows[ev.key]!, this.walkAim) ?? this.walkAim;
            this.drawWalk();
            if (this.walkAim) this.walkSay(`Aiming at <b>${esc(this.nameOf(this.walkAim))}</b> — <kbd>Enter</kbd> to hop`);
            return true;
        }
        const k = ev.altKey || ev.shiftKey ? -1 : moveIndex(ev.key);
        if (k >= 0) {
            const m = this.walkMoves()?.moves[k];
            if (m) this.hopTo(m.id);
            return true;
        }
        if ((ev.key === 'Enter' || ev.key === ' ') && (!t.closest('button, a') || t.closest('[data-kg-tb="walk"]'))) {
            const moves = this.walkMoves()?.moves ?? [];
            const to = this.walkAim ?? (moves.length === 1 ? moves[0]!.id : null);
            if (to) this.hopTo(to);
            return true;
        }
        if (ev.key === 'Backspace') {
            if (w.back()) {
                this.walkAim = null;
                this.walkSelect(w.here);
                this.view?.follow(w.here);
                this.drawWalk();
                this.walkSay(`Back to <b>${esc(this.nameOf(w.here))}</b>`);
                this.renderChrome();
            } else this.walkSay('This is where the walk started');
            return true;
        }
        if (ev.key === 'Escape' || ev.key === 'w' || ev.key === 'W') { this.endWalk(); return true; }
        return false;
    }

    /** Clicks while walking: a concept clicked (on the canvas or in the details) is where the walker goes. */
    private onWalkState(reason: string): void {
        const w = this.walk;
        if (!w) return;
        if (!this.vm.visibleNodes.has(w.here)) { this.endWalk(); return; }
        const sel = this.vm.selection;
        if (reason === 'selection' && !this.hopping && sel?.kind === 'node' && sel.id !== w.here) this.hopTo(sel.id);
    }

    private toolbarAction(action: string): void {
        const vm = this.vm;
        switch (action) {
            case 'back': vm.back(); break;
            case 'forward': vm.forward(); break;
            case 'overview': this.opts.overview?.(); break;
            // A new picture, even with the same focus: arranged afresh around it and fitted.
            case 'hubs': if (vm.showHubs({ weight: (e) => this.adapter.hubWeight?.(e as never) ?? 1 })) this.view?.runLayout(); break;
            // An overview has no focus to count hops from: − and + halve and double how many concepts it shows,
            // up to all of them in scope.
            case 'depth-':
                if (vm.focus !== null) vm.setFocusDepth(vm.focusDepth - 1);
                else if (vm.visibleNodes.size > 10) vm.showOverview(Math.max(10, Math.ceil(vm.visibleNodes.size / 2)));
                break;
            case 'depth+':
                if (vm.focus !== null) vm.setFocusDepth(vm.focusDepth + 1);
                else if (vm.visibleNodes.size < vm.scopedNodeCount()) vm.showOverview(vm.visibleNodes.size * 2);
                break;
            case 'zoom-': this.view?.zoomBy(1 / 1.2); break;
            case 'zoom+': this.view?.zoomBy(1.2); break;
            case 'fit': this.view?.fit(); break;
            case 'overlay': this.opts.overlay?.setOn(!this.opts.overlay.isOn()); break;
            case 'layout': this.view?.runLayout(); break;
            case 'walk': if (this.walk) this.endWalk(); else this.startWalk(); break;
        }
    }

    private detailsAction(action: string): void {
        const sel = this.vm.selection;
        if (sel?.kind !== 'node') return;
        if (action === 'focus') this.vm.focusOn(sel.id);
        else if (action === 'expand') this.vm.expand(sel.id);
        else if (action === 'collapse') this.vm.collapse(sel.id);
    }

    /** Select a node; if it is not on screen, bring it in by focusing it. */
    selectAndShow(id: string): void {
        if (!this.vm.visibleNodes.has(id)) { this.vm.focusOn(id); }
        else { this.vm.select({ kind: 'node', id }); this.view?.centerOn(id); }
    }

    private runSearch(): void {
        this.searchHits = this.vm.search(this.searchInput.value);
        this.searchIndex = this.searchHits.length ? 0 : -1;
        this.renderSearch();
    }

    private renderSearch(): void {
        const q = this.searchInput.value.trim();
        if (!q) { this.hideSearch(); return; }
        const items = this.searchHits.map((id, i) => {
            const n = this.vm.engine.getNode(id)!; // ! — hits come from the engine this tick
            return `<li role="option" class="kg-hit${i === this.searchIndex ? ' active' : ''}" data-kg-hit="${esc(id)}" aria-selected="${i === this.searchIndex}">`
                + `<span class="kg-hit-label">${esc(this.adapter.nodeLabel(n))}</span>`
                + `<span class="kg-hit-sub">${esc(this.adapter.nodeSubtitle(n))}</span>`
                + (this.vm.visibleNodes.has(id) ? ''
                    : `<button type="button" class="kg-hit-add" data-kg-add="${esc(id)}" tabindex="-1"`
                    + ` title="Add to the graph with the concepts linking it to what's shown (Shift+Enter)" aria-label="Add to the graph">+</button>`)
                + `</li>`;
        });
        this.results.innerHTML = items.length ? items.join('') : '<li class="kg-hit-none">No matching concept</li>';
        this.results.classList.remove('hidden');
        this.searchInput.setAttribute('aria-expanded', 'true');
    }

    private hideSearch(): void {
        this.results.classList.add('hidden');
        this.searchInput.setAttribute('aria-expanded', 'false');
    }

    /** Enter: focus the concept (a new view). Shift+Enter or its +: add it, and the hops to it, to this view. */
    private pickSearch(id: string, add = false): void {
        if (add) { this.vm.revealPath(id); this.view?.centerOn(id); }
        else this.vm.focusOn(id);
        this.searchInput.value = '';
        this.hideSearch();
        this.canvas.focus();
    }
}
