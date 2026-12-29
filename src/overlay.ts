// ============================================================
// Overlay — explanation panel, title bar, legend, info overlays,
// settings panel, status bar, and scene description drag.
// ============================================================

import { state } from '/state.js';
import { makeStepCodeLinks } from '/step-code-links.js';
import { DESCRIBE_PROBLEM } from '/describe-problem.js';
import { GEAR_ICON, DOCK_BOTTOM_ICON, UNDOCK_ICON } from '/icons.js';
import { renderMarkdown, renderKaTeX, parseColor, colorToCSS, injectAskButtons, makeAiAskButton } from '/labels.js';
import { stripGlossaryMarkers } from '/glossary-core.js';
import { compileExpr, evalExpr, _getMathNamesAndValues, EXTENSION_NAMES } from '/expr.js';
import { getSliderIds, syncSliderState } from '/sliders.js';
import { worldCameraToData } from '/coords.js';
import { applyCanvasClearColor } from '/camera.js';
import { createDockablePanel } from '/dockable-panel.js';
import type { DockablePanel, DockGeometry } from '/dockable-panel.js';
import type { Element, Step } from '/types/lesson.js';
import type { Material, Mesh } from 'three';

/** A mesh the settings panel can restyle. Mirrors the shapes src/objects/ and
 *  src/scene-loader.ts push into the shared registries: `_hiddenByRemove` and
 *  the userData keys are the codebase's own conventions, and the single-Material
 *  parameter reflects that nothing here builds a multi-material mesh. */
type SceneMesh = Mesh<import('three').BufferGeometry, Material> & {
    _hiddenByRemove?: boolean;
    isSprite?: boolean;
};

/** An overlay panel the hover-boost decorates with its own bookkeeping: the
 *  pre-hover opacity to restore, and the boosted value it set (compared on
 *  mouseout so a competing change — e.g. the overlayOpacity setting — wins). */
type HoverBoostable = HTMLElement & {
    _hoverBoosted?: boolean;
    _preHoverOp?: string;
    _boostedOp?: string;
};

/** One legend row: a label, its swatch colour, and every element id that
 *  shares the row (so clicking it toggles all of them together). */
interface LegendItem {
    label: string | null;
    color: unknown;
    ids: string[];
}

/** An arrow-registry entry, as the vector renderers publish it. */
interface ArrowMeshEntry {
    mesh: SceneMesh;
    isShaft?: boolean;
}

/** A MathBox line/axis/point registry entry. */
interface NodeEntry {
    node: MathBoxNode;
    baseOpacity?: number;
}

/**
 * One info overlay. The same record backs both renderings: `panel`/`freeInner`
 * are set while it floats free, `sectionEl`/`sectionBodyEl`/`sectionTitleEl`
 * while it lives in the drawer. `_route()` swaps between them, so each group is
 * null exactly when the other is populated.
 */
interface InfoItem {
    id: string;
    contentEl: HTMLElement;
    panel: DockablePanel | null;
    freeInner: HTMLElement | null;
    sectionEl: HTMLElement | null;
    sectionBodyEl: HTMLElement | null;
    sectionTitleEl: HTMLElement | null;
    placement: 'free' | 'drawer';
    content?: string;
    title?: string | null;
    explicitTitle?: boolean;
    position?: string;
    stepDefined?: boolean;
    keep?: boolean;
    /** visibleExpr, compiled: while false the overlay is left out of the layout entirely. */
    visibleFn?: ReturnType<typeof compileExpr> | null;
    shown?: boolean;
}

/** An info-overlay definition, as a step or the tutor supplies it. `pos` is a
 *  legacy spelling of `position` that applyStepInfoOverlays still honours. */
interface InfoOverlayDef {
    id: string;
    content: string;
    position?: string;
    pos?: string;
    keep?: boolean;
    title?: string | null;
    visibleExpr?: string;
}

/** The scene shape this module reads — titles, markdown, and the element lists
 *  getAllElements() walks. Looser than the schema on purpose: scenes also come
 *  from the AI, and every field here is guarded at its use site. */
interface OverlayScene {
    title?: string;
    description?: string;
    markdown?: string;
    elements?: Element[];
    steps?: {
        title?: string;
        caption?: string;
        description?: string;
        descriptionExpr?: Step['descriptionExpr'];
        add?: Element[];
        remove?: { id?: string; type?: string }[];
    }[];
}

// state.js is still untyped JavaScript, so its fields infer from their
// initializers. Describe the slice this module owns rather than spreading
// `any`; the cast goes away when state.js is converted.
interface OverlayState {
    currentSpec: OverlayScene | null | undefined;
    lessonSpec: (OverlayScene & { scenes?: OverlayScene[] }) | null | undefined;
    currentSceneIndex: number;
    currentStepIndex: number;
    currentSceneSourceLabel: string | null;
    currentSceneSourcePath: string | null;
    sceneSliders: Record<string, { value: number; label?: string; min?: number; max?: number; kind?: string; shape?: number[] | null } | undefined>;
    activeSceneExprFunctions: Record<string, unknown>;
    elementRegistry: Record<string, { hidden: boolean; type?: string } | undefined>;
    legendToggledOff: Set<string>;
    // Numeric display params. `labelDeclutterMode` also lives in this object as
    // a string; the two sites that touch it cast, rather than widening every
    // arithmetic use site here to `number | string`.
    displayParams: Record<string, number>;
    camera: { position: { x: number; y: number; z: number };
              up: { x: number; y: number; z: number };
              isPerspectiveCamera?: boolean; fov?: number } | null;
    controls: { target: { x: number; y: number; z: number } } | null;
    mainDirLight: { intensity: number; position: { set(x: number, y: number, z: number): void } } | null;
    arcballMomentum: number;
    camPopupPinned: boolean;
    arrowMeshes: ArrowMeshEntry[];
    planeMeshes: SceneMesh[];
    lineNodes: NodeEntry[];
    vectorLineNodes: NodeEntry[];
    axisLineNodes: NodeEntry[];
    _sceneJsTrustState: string | null;
}
const overlayState = state as unknown as OverlayState;

// Forward reference for buildSceneTree — assigned by context-browser.js via
// setBuildSceneTreeFn() to avoid a circular import.
// (`import type` is erased, so naming the module here does not create one
// either.) Typed as the injected function itself: `(spec: unknown) => void`
// was not something buildSceneTree could satisfy, which only surfaced once
// src/main.ts — its one caller — became TypeScript.
type BuildSceneTreeFn = typeof import('/context-browser.js').buildSceneTree;
let _buildSceneTreeFn: BuildSceneTreeFn | null = null;
export function setBuildSceneTreeFn(fn: BuildSceneTreeFn): void { _buildSceneTreeFn = fn; }

// ----- Explanation Panel -----

export function updateExplanationPanel(spec: OverlayScene | null | undefined): void {
    const panel = document.getElementById('explanation-panel')!;
    const content = document.getElementById('explanation-content')!;
    const handle = document.getElementById('panel-resize-handle')!;
    const toggle = document.getElementById('explain-toggle')!;

    if (spec && spec.markdown) {
        content.innerHTML = renderMarkdown(spec.markdown);
        content.dataset.markdown = stripGlossaryMarkers(spec.markdown);
        injectAskButtons(content);
    } else {
        content.innerHTML = '<p style="color: rgba(180,180,200,0.5); font-style: italic;">No explanation available for this scene.</p>';
    }

    panel.classList.remove('hidden');
    handle.style.display = 'block';
    toggle.style.display = 'block';
    toggle.classList.add('active');

    // Restore saved width
    const savedWidth = localStorage.getItem('algebench-panel-width');
    if (savedWidth) {
        const w = parseInt(savedWidth);
        if (w >= 250 && w <= 600) panel.style.width = w + 'px';
    }

    // Trigger resize so MathBox/Three.js adapts to new viewport width
    setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
}

export function setupPanelResize(): void {
    const handle = document.getElementById('panel-resize-handle')!;
    const panel = document.getElementById('explanation-panel')!;
    let dragging = false;
    let startX: number, startWidth: number;

    handle.addEventListener('mousedown', (e) => {
        e.preventDefault();
        dragging = true;
        startX = e.clientX;
        startWidth = panel.offsetWidth;
        handle.classList.add('dragging');
        document.body.style.cursor = 'col-resize';
        document.body.style.userSelect = 'none';
    });

    document.addEventListener('mousemove', (e) => {
        if (!dragging) return;
        // Handle is to the left of the panel, so dragging left = wider panel
        const dx = startX - e.clientX;
        let newWidth = Math.max(250, Math.min(600, startWidth + dx));
        panel.style.width = newWidth + 'px';
        window.dispatchEvent(new Event('resize'));
    });

    document.addEventListener('mouseup', () => {
        if (!dragging) return;
        dragging = false;
        handle.classList.remove('dragging');
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        // setItem stringifies its value; String() is that same coercion.
        localStorage.setItem('algebench-panel-width', String(panel.offsetWidth));
    });
}

export function setupExplainToggle(): void {
    const toggle = document.getElementById('explain-toggle')!;
    const panel = document.getElementById('explanation-panel')!;
    const handle = document.getElementById('panel-resize-handle')!;

    toggle.addEventListener('click', () => {
        const isHidden = panel.classList.toggle('hidden');
        toggle.classList.toggle('active', !isHidden);
        handle.style.display = isHidden ? 'none' : 'block';
        if (!isHidden && typeof window.refreshProofPanel === 'function') {
            window.refreshProofPanel();
        }
        setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
    });

    // Keyboard shortcut: 'e' to toggle
    document.addEventListener('keydown', (e) => {
        // Cast, not optional chaining: a null target threw in the JS.
        const target = e.target as HTMLElement;
        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
        if (e.key === 'e' && !e.ctrlKey && !e.metaKey && !e.altKey) {
            // Only toggle if there's markdown content
            if (overlayState.currentSpec && overlayState.currentSpec.markdown && toggle.style.display !== 'none') {
                toggle.click();
            }
        }
    });
}

// ----- Doc Panel Speak / Commentate Buttons -----

export function setupDocSpeakButtons(): void {
    const speakBtn = document.getElementById('doc-speak-btn')!;
    const commentateBtn = document.getElementById('doc-commentate-btn');
    if (!speakBtn || !commentateBtn) return;

    // Speak button is only shown in debug mode — feature is not yet user-ready
    if (document.body.dataset.debugMode !== 'true') speakBtn.style.display = 'none';

    function resetSpeakBtn() {
        speakBtn.textContent = '🔊 Speak';
        speakBtn.classList.remove('active');
    }

    // --- Speak: read the doc content aloud ---
    speakBtn.addEventListener('click', () => {
        if (speakBtn.classList.contains('active')) {
            if (typeof window.algebenchStopTTS === 'function') window.algebenchStopTTS();
            resetSpeakBtn();
            return;
        }

        const contentEl = document.getElementById('explanation-content')!;
        const text = (overlayState.currentSpec && overlayState.currentSpec.markdown)
            ? stripGlossaryMarkers(overlayState.currentSpec.markdown)
            : (contentEl.dataset.markdown || contentEl.textContent);

        if (!text || !text.trim()) return;

        if (typeof window.algebenchSpeakText === 'function') {
            speakBtn.textContent = '⏹ Stop';
            speakBtn.classList.add('active');
            window.algebenchSpeakText(text, resetSpeakBtn);
        }
    });

    // --- Commentate: send as a chat message ---
    commentateBtn.addEventListener('click', () => {
        if (typeof sendChatMessage !== 'function') return;

        // Stop any doc speak in progress
        if (speakBtn.classList.contains('active')) {
            if (typeof window.algebenchStopTTS === 'function') window.algebenchStopTTS();
            resetSpeakBtn();
        }

        // Open panel and switch to Chat tab so the exchange is visible
        const panel = document.getElementById('explanation-panel')!;
        const handle = document.getElementById('panel-resize-handle')!;
        const toggle = document.getElementById('explain-toggle')!;
        if (panel.classList.contains('hidden')) {
            panel.classList.remove('hidden');
            handle.style.display = 'block';
            toggle.style.display = 'block';
            toggle.classList.add('active');
            setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
        }
        if (typeof switchPanelTab === 'function') switchPanelTab('chat');

        sendChatMessage('Please commentate on the Documentation of this scene. Specifically go into the details of how the visualization ties to the equations that we see in the Documentation.');
    });
}

// ----- Title Bar Update -----

export function updateTitle(spec: OverlayScene | null | undefined): void {
    const titleEl = document.getElementById('scene-title')!;
    const descEl = document.getElementById('scene-description')!;
    const openEl = document.getElementById('scene-open');
    if (spec && spec.title) {
        titleEl.innerHTML = renderKaTeX(spec.title, false);
    } else {
        titleEl.innerHTML = 'AlgeBench';
    }
    updateStepTitle(null, -1);
    if (spec && spec.description) {
        const descText = stripGlossaryMarkers(spec.description);
        descEl.dataset.markdown = descText;
        const btn = makeAiAskButton('ai-ask-btn', 'Ask AI to explain this scene', () => 'Can you explain this scene:\n' + descText.trim());
        fillBoardOverlay(descEl, renderKaTeX(spec.description, false), btn);
        resetSceneDescPosition(descEl);
    } else if (spec && spec.title) {
        descEl.innerHTML = '';
    } else {
        // Same body wrapper as real content, so the placeholder gets the
        // overlay's padding (the outer element carries none).
        descEl.innerHTML = '<div class="bo-body">Load a scene to begin</div>';
    }
    updateBoardDockHeight();
    // The › before the scene title: its file on hover (the title bar no longer shows it), the lesson's scenes on click.
    if (openEl) {
        const label = overlayState.currentSceneSourceLabel, path = overlayState.currentSceneSourcePath;
        openEl.hidden = !(spec && spec.title);
        openEl.title = `Pick a scene of this lesson\n${label ? `File: ${label}${path && path !== label ? `\n${path}` : ''}` : 'No file'}`;
    }
}

// ----- Legend Builder -----

/** The rows the scene's elements ask for, in order: one for each label and colour, and the rows of `legend` elements. */
export function legendRows(elements: Element[]): LegendItem[] {
    const grouped = new Map<string, LegendItem>();
    for (const el of elements) {
        // Says what colours mean that change from state to state. A colour is no object, so there is nothing to toggle.
        if (el.type === 'legend') {
            for (const { label, color } of el.items ?? []) grouped.set(`${el.id ?? ''}:${label}__${colorToCSS(color)}`, { label, color, ids: [] });
            continue;
        }
        if (el.type === 'axis' || el.type === 'grid') continue;
        // An array titled beside its row already names itself in place; a legend entry would repeat it.
        if (el.labelSide === 'left') continue;
        // legendGroup lets an element join a legend group without rendering its own label text.
        // The group key matches the label+color of the primary element.
        const groupLabel = el.legendGroup || el.label;
        if (!groupLabel || !el.color) continue;
        const key = `${groupLabel}__${colorToCSS(el.color)}`;
        if (!grouped.has(key)) {
            // Only create a visible legend entry if this element has a real label (not just legendGroup)
            grouped.set(key, { label: el.label || null, color: el.color, ids: [] });
        }
        // If this element has a real label and the group was created by a legendGroup-only element, upgrade it
        // Non-null throughout: the entry was created by the `has` check above.
        if (el.label && !grouped.get(key)!.label) {
            grouped.get(key)!.label = el.label;
        }
        if (el.id) grouped.get(key)!.ids.push(el.id);
    }
    // Remove groups that never got a real label (only legendGroup members, no primary)
    for (const [key, val] of grouped) {
        if (!val.label) grouped.delete(key);
    }
    return [...grouped.values()];
}

export function buildLegend(elements: Element[] | null | undefined): void {
    const legend = document.getElementById('legend')!;
    // Non-null: every caller passes an array; a null one threw in the JS.
    const items = legendRows(elements!);
    // Clear before the empty-list return, not after it. A step whose elements
    // carry no label+color pair builds no rows, and leaving the previous
    // step's rows in place only hid them behind `.hidden`: they came back on
    // the next scene that showed the legend, still carrying the old scene's
    // element ids, and clicking one did nothing at all.
    legend.innerHTML = '';
    if (items.length === 0) {
        legend.classList.add('hidden');
        return;
    }
    legend.classList.remove('hidden');
    // Every id the legend declares this build, whether or not it is registered
    // right now — the prune at the bottom needs the declared set, not the
    // registered one.
    const declaredIds = new Set<string>();
    for (const it of items) for (const id of (it.ids || [])) declaredIds.add(id);
    for (const it of items) {
        // A row's ids are what the scene declared, not what the registry holds
        // this instant. An element is briefly absent from the registry while a
        // step re-renders it, and filtering on the registry there made the row
        // both un-clickable and drawn as visible — so a toggled-off element
        // came back as a live row whose click did nothing, or whose first
        // click hid what the user was trying to restore.
        const elementIds = it.ids || [];
        // A row reads as off when every element behind it is off — by this
        // legend's own toggle, or because the element itself is hidden. Taking
        // only the toggle set let the two drift: an element hidden by one code
        // path and dropped from the set by another drew a struck-through row
        // whose click then went the wrong way.
        const hidden = elementIds.length > 0 && elementIds.every((id: string) => {
            if (overlayState.legendToggledOff.has(id)) return true;
            const reg = overlayState.elementRegistry[id];
            return !!(reg && reg.hidden);
        });

        const div = document.createElement('div');
        div.className = 'legend-item' + (elementIds.length ? ' legend-clickable' : '') + (hidden ? ' legend-hidden' : '');
        if (elementIds.length) div.dataset.elementIds = elementIds.join(',');

        const swatch = document.createElement('div');
        swatch.className = 'legend-swatch';
        swatch.style.background = colorToCSS(it.color);
        if (hidden) swatch.style.opacity = '0.3';
        div.appendChild(swatch);

        const span = document.createElement('span');
        span.innerHTML = renderKaTeX(it.label, false);
        div.appendChild(span);

        legend.appendChild(div);
    }

    // Attach click handlers. `legendToggledOff` is the row's state, and it is
    // written whether or not the element is in the registry at click time:
    // an id that is between renders still records the choice, and the prune
    // below applies it as soon as the element is back. The renderer calls only
    // reach ids that exist now, so a missing one cannot swallow the click.
    for (const div of legend.querySelectorAll<HTMLElement>('.legend-clickable')) {
        div.addEventListener('click', () => {
            const elIds = (div.dataset.elementIds || '')
                .split(',')
                .map((s: string) => s.trim())
                .filter(Boolean);
            if (elIds.length === 0) return;
            // Decide from the row the user just clicked, not from the toggle
            // set. The set is bookkeeping and several paths write it; the row
            // is what the click means. Reading the set here made a click on a
            // struck-through row re-hide an already-hidden element and swallow
            // itself, so un-checking never brought the element back.
            const wasOff = div.classList.contains('legend-hidden');
            // hideElementById / showElementById are injected at runtime via window shims
            for (const elId of elIds) {
                const live = !!overlayState.elementRegistry[elId];
                if (wasOff) {
                    overlayState.legendToggledOff.delete(elId);
                    if (live && typeof window._algebenchShowElementById === 'function') window._algebenchShowElementById(elId);
                } else {
                    overlayState.legendToggledOff.add(elId);
                    if (live && typeof window._algebenchHideElementById === 'function') window._algebenchHideElementById(elId);
                }
            }
            div.classList.toggle('legend-hidden', !wasOff);
            // Non-null: the swatch is built into every legend item above.
            div.querySelector<HTMLElement>('.legend-swatch')!.style.opacity = wasOff ? '' : '0.3';
        });
    }

    // Apply the toggled-off state to elements the user hid, and drop ids this
    // legend no longer declares. Registry absence is not the test: an element
    // the scene still lists is only between renders, and pruning on that
    // dropped the user's choice mid-transition — the row then redrew as
    // visible and its next click hid the element instead of restoring it.
    for (const id of [...overlayState.legendToggledOff]) {
        if (!declaredIds.has(id)) {
            overlayState.legendToggledOff.delete(id);
            continue;
        }
        const reg = overlayState.elementRegistry[id];
        if (reg && !reg.hidden) {
            if (typeof window._algebenchHideElementById === 'function') window._algebenchHideElementById(id);
        }
    }
}

// ----- Info Overlays -----

// Info-overlay state. Each item is rendered either as a free-floating dockable
// panel or as a section inside the shared info drawer; `placement` (persisted
// per id) is the authoritative location so manual dock/pop-out survives step
// navigation and reloads.
const infoState: {
    forcedMode: 'free' | 'drawer' | null;
    mode: 'free' | 'drawer';
    items: Record<string, InfoItem>;
    drawerPanel: DockablePanel | null;
    drawerBodyEl: HTMLElement | null;
    _routeScheduled: boolean;
    _pendingDrawerCorner: string | null;
} = {
    forcedMode: null,               // null = auto ( >3 items => drawer ), else 'free' | 'drawer'
    mode: 'free',                   // resolved this route
    items: {},                      // id -> item record
    drawerPanel: null,              // dockable-panel handle for the drawer, or null
    drawerBodyEl: null,             // accordion container inside the drawer
    _routeScheduled: false,
    _pendingDrawerCorner: null,     // corner to inherit on lazy drawer creation
};

function _fmtNum(val: unknown): string {
    if (typeof val === 'string') return val;
    // isFinite (not Number.isFinite) coerces its argument, which is exactly what
    // the JS relied on for string/other inputs reaching this line.
    if (!isFinite(val as number)) return String(val);
    const n = Number(val);
    if (Number.isInteger(n)) return String(n);
    return parseFloat(n.toFixed(3)).toString();
}

function _isKnownInfoExprIdentifier(name: string): boolean {
    if (!name) return false;
    if (Object.prototype.hasOwnProperty.call(overlayState.sceneSliders, name)) return true;
    if (Object.prototype.hasOwnProperty.call(overlayState.activeSceneExprFunctions, name)) return true;
    if (window.agentMemoryValues && Object.prototype.hasOwnProperty.call(window.agentMemoryValues, name)) return true;
    if (name === 't' || name === 'u' || name === 'v') return true;
    if (name === 'pi' || name === 'e' || name === 'PI' || name === 'E') return true;
    if (name === 'true' || name === 'false' || name === 'Infinity' || name === 'NaN') return true;
    if (EXTENSION_NAMES.includes(name)) return true;
    return _getMathNamesAndValues().names.includes(name);
}

function _exprHasUnknownIdentifiers(expr: string): boolean {
    const sanitized = String(expr).replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, ' ');
    const matches = sanitized.match(/[A-Za-z_][A-Za-z0-9_]*/g);
    if (!matches) return false;
    for (const id of matches) {
        if (!_isKnownInfoExprIdentifier(id)) return true;
    }
    return false;
}

function _evalInfoExpr(expr: string): string {
    const trimmed = String(expr || '').trim();
    if (!trimmed) return '';
    if (_exprHasUnknownIdentifiers(trimmed)) {
        // Unknown slider/function (e.g. a tutor-injected overlay referencing a
        // slider that isn't on the current step): degrade to the same '?'
        // marker used for eval failures rather than leaking raw template text.
        return '?';
    }
    const memScope = (window.agentMemoryValues && typeof window.agentMemoryValues === 'object')
        ? window.agentMemoryValues
        : null;
    try {
        return _fmtNum(evalExpr(compileExpr(trimmed), 0, { extraScope: memScope }));
    } catch {
        // math.js failed (e.g. JS-only helpers/method calls)
        if (overlayState._sceneJsTrustState === 'trusted') {
            try {
                const ids = getSliderIds();
                const memNames = memScope ? Object.keys(memScope) : [];
                const { names, vals: mathVals } = _getMathNamesAndValues();
                const fn = Function('t', ...ids, ...memNames, ...names, 'return (' + trimmed + ')');
                const sliderVals = ids.map(id => { const s = overlayState.sceneSliders[id]; return s ? s.value : 0; });
                const memVals = memNames.map(k => memScope![k]);
                return _fmtNum(fn(0, ...sliderVals, ...memVals, ...mathVals));
            } catch { /* fall through */ }
        }
        return '?';
    }
}

function _replaceDoubleBraceExprs(template: string, evaluator: (expr: string) => string): string {
    if (typeof template !== 'string' || template.indexOf('{{') === -1) return template;
    return template.replace(/\{\{([\s\S]*?)\}\}/g, (_m, expr) => {
        // `{{glossary:KEY}}` is a glossary marker, not an expression — the
        // renderer links it, so leave it verbatim.
        if (/^\s*glossary:/.test(expr)) return _m;
        const v = evaluator(expr);
        return v == null ? _m : String(v);
    });
}

function _replaceInlineExprs(template: string, evaluator: (expr: string) => string): string {
    if (typeof template !== 'string' || template.indexOf('{') === -1) return template;
    let out = '';
    let i = 0;
    while (i < template.length) {
        const ch = template[i];
        if (ch !== '{') {
            out += ch;
            i += 1;
            continue;
        }
        let j = i + 1;
        let depth = 1;
        let quote = null;
        let escaped = false;
        while (j < template.length && depth > 0) {
            const cj = template[j];
            if (quote) {
                if (escaped) {
                    escaped = false;
                } else if (cj === '\\') {
                    escaped = true;
                } else if (cj === quote) {
                    quote = null;
                }
            } else if (cj === '"' || cj === "'") {
                quote = cj;
            } else if (cj === '{') {
                depth += 1;
            } else if (cj === '}') {
                depth -= 1;
            }
            j += 1;
        }
        if (depth !== 0) {
            out += ch;
            i += 1;
            continue;
        }
        const expr = template.slice(i + 1, j - 1).trim();
        if (!expr) {
            out += '{}';
        } else {
            const prev = i > 0 ? template[i - 1] : '';
            // If this brace group is an argument to a LaTeX command, keep it literal.
            let isLatexCommandArg = false;
            const latexLiteralArgCmds = new Set([
                'begin', 'end', 'text', 'mathrm', 'mathbf', 'mathit', 'operatorname',
                'frac', 'dfrac', 'tfrac', 'cfrac', 'binom', 'sqrt', 'left', 'right',
                'overline', 'underline', 'hat', 'bar', 'vec', 'dot', 'ddot'
            ]);
            const latexSecondLiteralArgCmds = new Set([
                'frac', 'dfrac', 'tfrac', 'cfrac', 'binom'
            ]);
            {
                let k = i - 1;
                // Non-null throughout: every index is bounds-checked by the
                // surrounding `k >= 0` / `end >= 0` conditions.
                while (k >= 0 && /\s/.test(template[k]!)) k -= 1;
                let end = k;
                while (k >= 0 && /[A-Za-z]/.test(template[k]!)) k -= 1;
                if (end >= 0 && k >= 0 && template[k] === '\\' && end > k) {
                    const cmd = template.slice(k + 1, end + 1);
                    if (latexLiteralArgCmds.has(cmd)) isLatexCommandArg = true;
                }
                if (!isLatexCommandArg && end >= 0 && template[end] === '}') {
                    const prefix = template.slice(0, i);
                    const m = prefix.match(/\\([A-Za-z]+)\{[^{}]*\}\s*$/);
                    if (m && latexSecondLiteralArgCmds.has(m[1]!)) {
                        isLatexCommandArg = true;
                    }
                }
            }
            const isSimpleIdent = /^[A-Za-z_][A-Za-z0-9_]*$/.test(expr);
            const isSliderIdent = !!overlayState.sceneSliders[expr];
            const shouldEval = !(isLatexCommandArg || (prev === '_' || prev === '^') || (isSimpleIdent && !isSliderIdent));
            out += shouldEval ? evaluator(expr) : ('{' + expr + '}');
        }
        i = j;
    }
    return out;
}

export function resolveInfoContent(template: string | null | undefined): string {
    // Explicit bindings only: evaluate {{expr}} and leave all single-brace groups untouched.
    // Non-null: _replaceDoubleBraceExprs returns a non-string input unchanged,
    // which is how the JS handled null/undefined templates.
    return _replaceDoubleBraceExprs(template!, (expr) => _evalInfoExpr(expr));
}

/** Re-evaluate overlays' visibleExpr; true when one changed, so the layout must be redone. */
function _refreshInfoVisibility(): boolean {
    let changed = false;
    for (const item of Object.values(infoState.items)) {
        if (!item.visibleFn) continue;
        let shown = false;
        try { shown = !!evalExpr(item.visibleFn, 0); } catch { /* an unavailable binding hides the overlay */ }
        if (shown !== item.shown) { item.shown = shown; changed = true; }
    }
    return changed;
}

export function updateInfoOverlays(): void {
    // A playback step that shows or hides an overlay (visibleExpr) re-lays them out; that route updates them.
    if (_refreshInfoVisibility()) { _scheduleRoute(); return; }
    for (const item of Object.values(infoState.items)) {
        if (!item.contentEl) continue;
        const resolved = resolveInfoContent(item.content);
        // KaTeX-only (not full markdown) keeps overlay/section layout clean.
        item.contentEl.innerHTML = renderKaTeX(resolved, false);
        const titleHtml = _titleHtml(item);
        if (item.panel) item.panel.setTitle(titleHtml);
        if (item.sectionTitleEl) item.sectionTitleEl.innerHTML = titleHtml;
    }
    _updateDrawerHeader();
}

// Register the info overlay updater as a window shim so sliders.js can call it
// without a circular import.
window._algebenchUpdateInfoOverlays = updateInfoOverlays;

// ----- helpers -----

function _infoContainer(): HTMLElement | null { return document.getElementById('info-overlays'); }

function _deriveTitle(content: string | null | undefined): string {
    const lines = String(content || '').split('\n');
    for (let ln of lines) {
        ln = ln.trim();
        if (!ln) continue;
        ln = ln
            .replace(/^#{1,6}\s*/, '')
            // Unwrap **bold** as a PAIR first. The leading/trailing strips below
            // only clear emphasis that wraps the whole line (`**Mass Budget**`);
            // when it wraps just part of one — `**Phase:** Outbound coast` — the
            // opening marker went and the closing `**` was left stranded in the
            // collapsed title.
            // Deliberately bold-only: this runs BEFORE {{…}} is evaluated, and a
            // single-`*` rule would eat the multiplication in expressions like
            // {{0.6*cos(theta) - 0.5*sin(theta)}}.
            .replace(/\*\*(.+?)\*\*/g, '$1')
            .replace(/^[*_>\s-]+/, '')
            .replace(/[*_]+$/, '')
            .trim();
        if (ln) return ln;
    }
    return 'Info';
}

function _titleHtml(item: InfoItem): string {
    const raw = item.explicitTitle ? item.title : _deriveTitle(item.content);
    return renderKaTeX(resolveInfoContent(raw), false);
}

function _loadPlacement(id: string): 'free' | 'drawer' | null {
    try { const v = localStorage.getItem('info-item-placement-' + id); return (v === 'free' || v === 'drawer') ? v : null; } catch { return null; }
}
function _savePlacement(id: string, placement: string): void {
    try { localStorage.setItem('info-item-placement-' + id, placement); } catch {}
}

function _loadSectionCollapsed(): Record<string, boolean> {
    try { return JSON.parse(localStorage.getItem('info-drawer-sections') || '{}') || {}; } catch { return {}; }
}
function _saveSectionCollapsed(map: Record<string, boolean>): void {
    try { localStorage.setItem('info-drawer-sections', JSON.stringify(map)); } catch {}
}

// Translate the pre-refactor persistence keys into a dockable-panel geometry blob.
function _migrateOldOverlayKeys(id: string): Partial<DockGeometry> | null {
    let geom: Partial<DockGeometry> | null = null;
    try {
        const raw = localStorage.getItem('info-overlay-pos-' + id);
        const saved = raw ? JSON.parse(raw) : null;
        if (saved && saved.pos && saved.h != null && saved.v != null) {
            geom = { corner: saved.pos, h: saved.h, v: saved.v };
        } else if (saved && saved.left && saved.top) {
            // Legacy absolute {left,top} -> approximate as a top-left offset.
            geom = { corner: 'top-left', h: parseFloat(saved.left) || 0, v: parseFloat(saved.top) || 0 };
        }
    } catch {}
    try {
        if (localStorage.getItem('info-overlay-collapsed-' + id) === '1') {
            geom = geom || { corner: 'top-left' };
            geom.collapsed = true;
        }
    } catch {}
    return geom;
}

function _makeItemAiBtn(item: InfoItem): HTMLElement {
    return makeAiAskButton('info-overlay-ai-btn', 'Ask AI about this',
        () => 'Can you explain this:\n' + stripGlossaryMarkers(resolveInfoContent(item.content)).trim());
}

function _makeDockBtn(item: InfoItem): HTMLElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'info-dock-btn';
    b.title = 'Move into drawer';
    b.textContent = '⤵';
    b.addEventListener('mousedown', e => e.stopPropagation());
    b.addEventListener('click', (e) => {
        e.stopPropagation();
        const corner = item.panel ? item.panel.getCorner() : item.position;
        _setItemPlacement(item.id, 'drawer', corner);
    });
    return b;
}

function _makePopBtn(item: InfoItem): HTMLElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'info-dock-btn';
    b.title = 'Pop out of drawer';
    b.textContent = '⤴';
    b.addEventListener('mousedown', e => e.stopPropagation());
    b.addEventListener('click', (e) => {
        e.stopPropagation();
        _setItemPlacement(item.id, 'free', null);
    });
    return b;
}

function _setItemPlacement(id: string, placement: 'free' | 'drawer', inheritCorner: string | null | undefined): void {
    const item = infoState.items[id];
    if (!item) return;
    _savePlacement(id, placement);
    if (placement === 'drawer' && inheritCorner) infoState._pendingDrawerCorner = inheritCorner;
    _route();
}

// ----- free-floating overlay -----

function _mountFree(item: InfoItem): void {
    if (item.panel) {
        // Non-null: freeInner and panel are set together by _mountFree below, and
        // the early return above is gated on panel.
        if (item.contentEl.parentElement !== item.freeInner) item.freeInner!.appendChild(item.contentEl);
        return;
    }
    const inner = document.createElement('div');
    inner.className = 'info-overlay';
    inner.appendChild(item.contentEl);
    item.freeInner = inner;
    item.panel = createDockablePanel({
        persistKey: 'info-' + item.id,
        corner: item.position,
        title: _titleHtml(item),
        bodyEl: inner,
        container: _infoContainer(),
        headerButtons: [_makeItemAiBtn(item), _makeDockBtn(item)],
        titleAlwaysVisible: !!item.explicitTitle,
        opacity: overlayState.displayParams.overlayOpacity,
        legacyMigrate: () => _migrateOldOverlayKeys(item.id),
    });
}

function _unmountFree(item: InfoItem): void {
    if (!item.panel) return;
    if (item.contentEl.parentElement) item.contentEl.parentElement.removeChild(item.contentEl);
    item.panel.destroy();
    item.panel = null;
    item.freeInner = null;
}

// ----- drawer -----

function _chooseDrawerCorner(items: InfoItem[]): string {
    if (infoState._pendingDrawerCorner) return infoState._pendingDrawerCorner;
    const counts: Record<string, number | undefined> = {};
    let best = 'top-right', bestN = 0;
    for (const it of items) {
        if (it.placement !== 'drawer') continue;
        const c = it.position || 'top-right';
        counts[c] = (counts[c] || 0) + 1;
        if (counts[c]! > bestN) { bestN = counts[c]!; best = c; }
    }
    return best;
}

// Thin double-chevron icons (VS Code style) for collapse/expand all.
const _CHEVRON_UP = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 12 12 7 7 12"/><polyline points="17 18 12 13 7 18"/></svg>';
const _CHEVRON_DOWN = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><polyline points="7 12 12 17 17 12"/><polyline points="7 6 12 11 17 6"/></svg>';

function _makeDrawerIconBtn(glyph: string, title: string, onClick: () => void): HTMLElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'info-dock-btn';
    b.title = title;
    if (glyph.trimStart().startsWith('<')) b.innerHTML = glyph; else b.textContent = glyph;
    b.addEventListener('mousedown', e => e.stopPropagation());
    b.addEventListener('click', (e) => { e.stopPropagation(); onClick(); });
    return b;
}

function _setAllSectionsCollapsed(collapsed: boolean): void {
    const map = _loadSectionCollapsed();
    for (const item of Object.values(infoState.items)) {
        if (item.placement === 'drawer' && item.sectionEl) {
            item.sectionEl.classList.toggle('collapsed', collapsed);
            map[item.id] = collapsed;
        }
    }
    _saveSectionCollapsed(map);
}

function _ensureDrawer(corner: string | null | undefined): void {
    if (infoState.drawerPanel) return;
    const body = document.createElement('div');
    body.className = 'info-drawer';
    infoState.drawerBodyEl = body;
    const collapseAllBtn = _makeDrawerIconBtn(_CHEVRON_UP, 'Collapse all sections', () => _setAllSectionsCollapsed(true));
    const expandAllBtn = _makeDrawerIconBtn(_CHEVRON_DOWN, 'Expand all sections', () => _setAllSectionsCollapsed(false));
    const dissolveBtn = _makeDrawerIconBtn('⤴', 'Pop all overlays out of the drawer', () => _dissolveDrawer());
    infoState.drawerPanel = createDockablePanel({
        persistKey: 'info-drawer',
        corner: corner || 'top-right',
        title: 'Info',
        bodyEl: body,
        container: _infoContainer(),
        headerButtons: [collapseAllBtn, expandAllBtn, dissolveBtn],
        titleAlwaysVisible: true,
        opacity: overlayState.displayParams.overlayOpacity,
    });
    infoState.drawerPanel.el.classList.add('dp-drawer');
}

function _destroyDrawerIfEmpty(): void {
    if (!infoState.drawerPanel) return;
    const hasSection = Object.values(infoState.items).some(it => it.placement === 'drawer');
    if (hasSection) return;
    infoState.drawerPanel.destroy();
    infoState.drawerPanel = null;
    infoState.drawerBodyEl = null;
}

function _dissolveDrawer(): void {
    for (const item of Object.values(infoState.items)) {
        if (item.placement === 'drawer') _savePlacement(item.id, 'free');
    }
    _route();
}

function _mountSection(item: InfoItem): void {
    if (item.sectionEl) {
        // Non-null: the three section fields are set together at the end of this
        // function, and the early return above is gated on sectionEl. drawerBodyEl
        // exists because _route() calls _ensureDrawer before mounting a section.
        if (item.contentEl.parentElement !== item.sectionBodyEl) item.sectionBodyEl!.appendChild(item.contentEl);
        if (item.sectionEl.parentElement !== infoState.drawerBodyEl) infoState.drawerBodyEl!.appendChild(item.sectionEl);
        return;
    }
    const section = document.createElement('div');
    section.className = 'info-drawer-section';
    // Derived titles duplicate the content's own heading, so show them only
    // when the section is collapsed; explicit titles stay visible always.
    if (item.explicitTitle) section.classList.add('title-always');

    const header = document.createElement('div');
    header.className = 'info-drawer-section-header';

    const caret = document.createElement('button');
    caret.type = 'button';
    caret.className = 'dp-collapse';
    caret.title = 'Expand / collapse';

    const titleEl = document.createElement('span');
    titleEl.className = 'info-drawer-section-title';
    titleEl.innerHTML = _titleHtml(item);

    const btns = document.createElement('span');
    btns.className = 'info-drawer-section-buttons';
    btns.appendChild(_makeItemAiBtn(item));
    btns.appendChild(_makePopBtn(item));

    header.appendChild(caret);
    header.appendChild(titleEl);
    header.appendChild(btns);

    const sBody = document.createElement('div');
    sBody.className = 'info-drawer-section-body';
    sBody.appendChild(item.contentEl);

    const collapsedMap = _loadSectionCollapsed();
    const collapsed = !!collapsedMap[item.id];
    section.classList.toggle('collapsed', collapsed);

    // Clicking anywhere on the header (not the action buttons) toggles the section.
    header.addEventListener('click', (e) => {
        // Cast, not optional chaining: a null target threw in the JS.
        if ((e.target as HTMLElement).closest('.info-dock-btn, .info-overlay-ai-btn')) return;
        const nowCollapsed = !section.classList.contains('collapsed');
        section.classList.toggle('collapsed', nowCollapsed);
        const map = _loadSectionCollapsed();
        map[item.id] = nowCollapsed;
        _saveSectionCollapsed(map);
    });

    section.appendChild(header);
    section.appendChild(sBody);
    infoState.drawerBodyEl!.appendChild(section);

    item.sectionEl = section;
    item.sectionBodyEl = sBody;
    item.sectionTitleEl = titleEl;
}

function _unmountSection(item: InfoItem): void {
    if (!item.sectionEl) return;
    if (item.contentEl.parentElement) item.contentEl.parentElement.removeChild(item.contentEl);
    item.sectionEl.remove();
    item.sectionEl = null;
    item.sectionBodyEl = null;
    item.sectionTitleEl = null;
}

function _updateDrawerHeader(): void {
    if (!infoState.drawerPanel) return;
    const n = Object.values(infoState.items).filter(it => it.placement === 'drawer').length;
    infoState.drawerPanel.setTitle('Info <span class="info-drawer-count">' + n + '</span>');
}

// ----- routing -----

function _scheduleRoute(): void {
    if (infoState._routeScheduled) return;
    infoState._routeScheduled = true;
    Promise.resolve().then(() => {
        infoState._routeScheduled = false;
        _route();
    });
}

function _route(): void {
    _refreshInfoVisibility();
    // Hidden overlays (visibleExpr false) take no place: unmounted, and not counted toward the drawer mode.
    const hidden = Object.values(infoState.items).filter(it => it.shown === false);
    for (const item of hidden) { _unmountFree(item); _unmountSection(item); item.placement = 'free'; }
    const items = Object.values(infoState.items).filter(it => it.shown !== false);
    const count = items.length;
    const mode = infoState.forcedMode || (count > 3 ? 'drawer' : 'free');
    infoState.mode = mode;

    let anyDrawer = false;
    for (const item of items) {
        const persisted = _loadPlacement(item.id);
        item.placement = persisted || (mode === 'drawer' ? 'drawer' : 'free');
        if (item.placement === 'drawer') anyDrawer = true;
    }

    if (anyDrawer) _ensureDrawer(_chooseDrawerCorner(items));
    infoState._pendingDrawerCorner = null;

    for (const item of items) {
        if (item.placement === 'drawer') { _unmountFree(item); _mountSection(item); }
        else { _unmountSection(item); _mountFree(item); }
    }

    _destroyDrawerIfEmpty();
    updateInfoOverlays();
}

// ----- public API -----

export function removeStepInfoOverlays(): void {
    let changed = false;
    for (const id of Object.keys(infoState.items)) {
        // Non-null: `id` came from Object.keys of this same record.
        const item = infoState.items[id]!;
        if (item.stepDefined && !item.keep) { _disposeItem(item); changed = true; }
    }
    if (changed) _scheduleRoute();
}

export function applyStepInfoOverlays(infoDefs: InfoOverlayDef[] | null | undefined): void {
    removeStepInfoOverlays();
    if (infoDefs && infoDefs.length) {
        for (const def of infoDefs) {
            addInfoOverlay(def.id, def.content, def.position || def.pos || 'top-left', true, def.keep || false, def.title, def.visibleExpr);
        }
    } else {
        _scheduleRoute();
    }
}

export function addInfoOverlay(id: string, content: string, position?: string | null,
                               stepDefined = false, keep = false, title: string | null = null, visibleExpr?: string): void {
    if (!_infoContainer()) return;
    if (!id) {
        const preview = typeof content === 'string'
            ? (content.length > 80 ? content.slice(0, 80) + '…' : content) : undefined;
        console.warn('addInfoOverlay: id is required; ignoring overlay', { position, contentPreview: preview });
        return;
    }
    let item = infoState.items[id];
    if (!item) {
        const contentEl = document.createElement('div');
        contentEl.className = 'info-overlay-content';
        item = infoState.items[id] = {
            id, contentEl,
            panel: null, freeInner: null,
            sectionEl: null, sectionBodyEl: null, sectionTitleEl: null,
            placement: 'free',
        };
    }
    item.content = content;
    item.title = title || null;
    item.explicitTitle = !!title;
    item.position = position || 'top-left';
    item.stepDefined = stepDefined;
    item.keep = keep;
    item.visibleFn = null; item.shown = undefined;
    if (visibleExpr) { try { item.visibleFn = compileExpr(visibleExpr); } catch (e) { console.warn('info overlay visibleExpr:', id, e); } }
    _scheduleRoute();
}

function _disposeItem(item: InfoItem): void {
    _unmountFree(item);
    _unmountSection(item);
    delete infoState.items[item.id];
}

export function removeInfoOverlay(id: string): void {
    const item = infoState.items[id];
    if (!item) return;
    _disposeItem(item);
    _scheduleRoute();
}

export function removeAllInfoOverlays(): void {
    for (const id of Object.keys(infoState.items)) _disposeItem(infoState.items[id]!);
    if (infoState.drawerPanel) { infoState.drawerPanel.destroy(); infoState.drawerPanel = null; infoState.drawerBodyEl = null; }
}

/** Master toggle: 'free' | 'drawer' | null (auto). Clears per-item overrides. */
export function setInfoDrawerMode(mode: string | null): void {
    infoState.forcedMode = (mode === 'free' || mode === 'drawer') ? mode : null;
    for (const id of Object.keys(infoState.items)) {
        try { localStorage.removeItem('info-item-placement-' + id); } catch {}
    }
    _route();
}

export function getAllElements(scene: OverlayScene, stepIdx: number): Element[] {
    let elements = [...(scene.elements || [])];
    const removedIds = new Set();
    const removedTypes = new Set();
    let removeAll = false;
    if (scene.steps) {
        for (let i = 0; i <= stepIdx; i++) {
            // Non-null: `i` is bounded by stepIdx, which callers clamp to the
            // step count. An out-of-range index threw in the JS.
            const step = scene.steps[i]!;
            if (step.remove) {
                for (const item of step.remove) {
                    if (item.id === '*' || item.type === '*') { removeAll = true; }
                    else if (item.id) removedIds.add(item.id);
                    else if (item.type) removedTypes.add(item.type);
                }
            }
            if (removeAll || removedIds.size > 0 || removedTypes.size > 0) {
                elements = elements.filter(el => {
                    if (removeAll) return false;
                    if (el.id && removedIds.has(el.id)) return false;
                    if (el.type && removedTypes.has(el.type)) return false;
                    return true;
                });
                removedIds.clear();
                removedTypes.clear();
                removeAll = false;
            }
            elements = elements.concat(step.add || []);
        }
    }
    return elements;
}

// ----- Status Bar -----

export function updateStatusBar(): void {
    const bar = document.getElementById('status-bar');
    if (!bar) return;

    // --- JS trust pill ---
    // Delegate to trust.js via window shim to avoid circular dependency
    if (typeof window._algebenchUpdateJsTrustPill === 'function') {
        window._algebenchUpdateJsTrustPill();
    }

    // --- Slider pill ---
    const pill = document.getElementById('slider-status');
    const countEl = pill && pill.querySelector('.slider-status-count');
    const tooltipEl = pill && pill.querySelector('.slider-status-tooltip');
    const ids = Object.keys(overlayState.sceneSliders);
    if (pill) {
        if (ids.length > 0) {
            if (countEl) countEl.textContent = String(ids.length);
            if (tooltipEl) {
                tooltipEl.textContent = ids.map(id => {
                    // Non-null: `ids` comes from getSliderIds(), i.e. the
                    // registry's own keys.
                    const s = overlayState.sceneSliders[id]!;
                    const label = (s.label || id).replace(/\$|\\[a-z]+\{?|\}|_|\^/gi, '').trim() || id;
                    if (s.kind === 'tensor') return `${label} (${id}) = ${(s.shape || []).join('×')} table  [${s.min} … ${s.max}]`;
                    return `${label} (${id}) = ${Number(s.value).toFixed(2)}  [${s.min} … ${s.max}]`;
                }).join('\n');
            }
            pill.classList.remove('hidden');
        } else {
            pill.classList.add('hidden');
        }
    }

    // --- Camera popup content ---
    const camPopup = document.getElementById('cam-popup-content');
    const camPopupText = document.getElementById('cam-popup-text');
    if (camPopup && overlayState.camera && overlayState.controls) {
        const pw = overlayState.camera.position;
        const tw = overlayState.controls.target;
        const u = overlayState.camera.up;
        const p = worldCameraToData([pw.x, pw.y, pw.z]);
        const t = worldCameraToData([tw.x, tw.y, tw.z]);
        const dist = Math.sqrt((p[0]-t[0])**2 + (p[1]-t[1])**2 + (p[2]-t[2])**2);
        const fov = overlayState.camera.isPerspectiveCamera ? overlayState.camera.fov : null;
        const fmt = (v: number) => v.toFixed(3);
        const activeViewBtn = document.querySelector<HTMLElement>('.cam-btn.active');
        const viewName = activeViewBtn ? activeViewBtn.dataset.view : null;
        let txt = '';
        if (viewName) txt += `view ${viewName}\n`;
        txt += `pos  x: ${fmt(p[0])}  y: ${fmt(p[1])}  z: ${fmt(p[2])}\n`
             + `tgt  x: ${fmt(t[0])}  y: ${fmt(t[1])}  z: ${fmt(t[2])}\n`
             + `up   x: ${fmt(u.x)}  y: ${fmt(u.y)}  z: ${fmt(u.z)}\n`
             + `dist ${dist.toFixed(3)}`;
        if (fov != null) txt += `\nfov  ${Math.round(fov)}°`;
        if (camPopupText) camPopupText.textContent = txt;
        else camPopup.textContent = txt;
    }

    // --- Scene/step text ---
    const debugText = document.getElementById('debug-status-text');
    if (debugText) {
        const sceneNum = overlayState.currentSceneIndex + 1;
        const totalScenes = (overlayState.lessonSpec && overlayState.lessonSpec.scenes) ? overlayState.lessonSpec.scenes.length : '?';
        const stepNum = overlayState.currentStepIndex + 1;
        const scene = (overlayState.lessonSpec && overlayState.lessonSpec.scenes) ? overlayState.lessonSpec.scenes[overlayState.currentSceneIndex] : null;
        const totalSteps = scene && scene.steps ? scene.steps.length : 0;
        debugText.textContent = `scene ${sceneNum}/${totalScenes}  step ${stepNum}/${totalSteps}`;
    }
}

// Register shim so sliders.js can call updateStatusBar without circular import
window._algebenchUpdateStatusBar = updateStatusBar;

// ----- Settings Panel -----

export function setupSettingsPanel(): void {
    const toggle = document.getElementById('settings-toggle')!;
    const panel = document.getElementById('settings-panel')!;
    toggle.innerHTML = GEAR_ICON;
    toggle.addEventListener('click', () => {
        panel.classList.toggle('hidden');
        toggle.classList.toggle('active');
    });

    // Palette selector (experimental variants — tokens.css html[data-palette]).
    // theme-init.js stamps data-palette pre-paint from the same storage key.
    const paletteSel = document.getElementById('palette-select') as HTMLSelectElement;
    const PALETTE_KEY = 'algebench-palette';
    // Must match theme-init.js PALETTES and the tokens.css variant blocks.
    const PALETTES = ['blueprint', 'sepia', 'plum', 'cerulean', 'graphite', 'contrast'];
    if (paletteSel) {
        paletteSel.value = document.documentElement.dataset.palette || 'slate';
        paletteSel.addEventListener('change', () => {
            const v = paletteSel.value;
            if (PALETTES.includes(v)) {
                document.documentElement.dataset.palette = v;
                try { localStorage.setItem(PALETTE_KEY, v); } catch (e) { /* blocked storage */ }
            } else {
                delete document.documentElement.dataset.palette;
                try { localStorage.removeItem(PALETTE_KEY); } catch (e) { /* blocked storage */ }
            }
            applyCanvasClearColor();   // the 3D board's --canvas-bg changes per palette
        });
    }

    // Momentum slider
    const momentumSlider = document.getElementById('momentum-slider') as HTMLInputElement;
    const valMomentum    = document.getElementById('val-momentum');
    const MOMENTUM_KEY   = 'algebench-momentum';
    // parseFloat stringifies its argument, so a null key yields NaN — which the
    // isNaN guard below already handles. String() makes that explicit.
    const savedMomentum  = parseFloat(String(localStorage.getItem(MOMENTUM_KEY)));
    if (!isNaN(savedMomentum)) overlayState.arcballMomentum = Math.max(0, Math.min(1, savedMomentum));
    if (momentumSlider) {
        momentumSlider.value = String(Math.round(overlayState.arcballMomentum * 100));
        if (valMomentum) valMomentum.textContent = Math.round(overlayState.arcballMomentum * 100) + '%';
        momentumSlider.addEventListener('input', () => {
            overlayState.arcballMomentum = Number(momentumSlider.value) / 100;
            if (valMomentum) valMomentum.textContent = Math.round(overlayState.arcballMomentum * 100) + '%';
            localStorage.setItem(MOMENTUM_KEY, String(overlayState.arcballMomentum));
        });
    }

    // Sync displayed values with actual displayParams
    for (const [key, val] of Object.entries(overlayState.displayParams)) {
        const el = document.getElementById('val-' + key);
        if (el) el.textContent = val!.toFixed(1);
    }

    // Apply initial overlayOpacity to floating panels
    const _iniOp = overlayState.displayParams.overlayOpacity;
    const _sliderOv = document.getElementById('slider-overlay');
    const _legend = document.getElementById('legend');
    // style.opacity is a string property; the JS assigned the number and let
    // the DOM coerce. String() is that same conversion, spelled out.
    if (_sliderOv) _sliderOv.style.opacity = String(_iniOp);
    if (_legend) _legend.style.opacity = String(_iniOp);

    const isOpacity = (p: string) => p.endsWith('Opacity');

    panel.querySelectorAll<HTMLElement>('.sp-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            // Non-null: every .sp-btn carries data-param in index.html.
            const param = btn.dataset.param!;
            const dir = btn.dataset.dir === '+' ? 1 : -1;
            const step = isOpacity(param) ? 0.1 : 0.2;
            const min = isOpacity(param) ? 0.0 : 0.2;
            const max = isOpacity(param) ? 1.0 : 5.0;
            let val = overlayState.displayParams[param]! + dir * step;
            val = Math.round(Math.max(min, Math.min(max, val)) * 10) / 10;
            overlayState.displayParams[param] = val;
            document.getElementById('val-' + param)!.textContent = val.toFixed(1);

            if (param === 'labelOpacity') {
                document.querySelectorAll<HTMLElement>('.label-3d').forEach(el => {
                    el.style.opacity = String(val);
                });
            } else if (param === 'arrowScale') {
                // Delegate complex arrow scaling to camera.js helpers via window shim
                if (typeof window._algebenchApplyArrowScale === 'function') window._algebenchApplyArrowScale(val);
            } else if (param === 'arrowOpacity') {
                for (const entry of overlayState.arrowMeshes) {
                    if (entry.isShaft) continue;
                    const baseOp = (entry.mesh && entry.mesh.userData && typeof entry.mesh.userData.baseOpacity === 'number')
                        ? entry.mesh.userData.baseOpacity : 1;
                    const targetOp = Math.max(0, Math.min(1, baseOp * val));
                    entry.mesh.material.opacity = targetOp;
                    entry.mesh.material.transparent = targetOp < 1.0;
                }
            } else if (param === 'axisWidth') {
                if (typeof window._algebenchApplyLineWidth === 'function') {
                    for (const entry of overlayState.axisLineNodes) window._algebenchApplyLineWidth(entry);
                }
            } else if (param === 'axisOpacity') {
                for (const entry of overlayState.axisLineNodes) {
                    const baseOp = (entry && typeof entry.baseOpacity === 'number') ? entry.baseOpacity : 1;
                    entry.node.set('opacity', baseOp * val);
                }
            } else if (param === 'vectorWidth') {
                if (typeof window._algebenchApplyShaftThickness === 'function' && typeof window._algebenchApplyLineWidth === 'function') {
                    for (const entry of overlayState.arrowMeshes) {
                        if (!window._algebenchIsShaftEntry || !window._algebenchIsShaftEntry(entry)) continue;
                        if (entry.mesh && entry.mesh.userData && entry.mesh.userData.dynamicVector) continue;
                        window._algebenchApplyShaftThickness(entry.mesh);
                    }
                    for (const entry of overlayState.vectorLineNodes) window._algebenchApplyLineWidth(entry);
                }
            } else if (param === 'vectorOpacity') {
                for (const entry of overlayState.arrowMeshes) {
                    if (typeof window._algebenchIsShaftEntry === 'function' && !window._algebenchIsShaftEntry(entry)) continue;
                    const baseOp = (entry.mesh && entry.mesh.userData && typeof entry.mesh.userData.baseOpacity === 'number')
                        ? entry.mesh.userData.baseOpacity : 1;
                    const targetOp = Math.max(0, Math.min(1, baseOp * val));
                    entry.mesh.material.opacity = targetOp;
                    entry.mesh.material.transparent = targetOp < 1.0;
                }
            } else if (param === 'lineWidth') {
                if (typeof window._algebenchApplyLineWidth === 'function') {
                    for (const entry of overlayState.lineNodes) window._algebenchApplyLineWidth(entry);
                }
            } else if (param === 'lineOpacity') {
                for (const entry of overlayState.lineNodes) {
                    const baseOp = (entry && typeof entry.baseOpacity === 'number') ? entry.baseOpacity : 1;
                    entry.node.set('opacity', baseOp * val);
                }
            } else if (param === 'planeScale') {
                for (const m of overlayState.planeMeshes) {
                    if (m._hiddenByRemove) continue;
                    if (m.userData.buildSlab) {
                        const newPositions = m.userData.buildSlab(m.userData.baseHalf * val);
                        m.geometry.setAttribute('position', new THREE.Float32BufferAttribute(newPositions, 3));
                        m.geometry.computeVertexNormals();
                        m.geometry.attributes.position!.needsUpdate = true;
                    }
                }
            } else if (param === 'planeOpacity') {
                for (const m of overlayState.planeMeshes) {
                    if (m._hiddenByRemove) continue;
                    // Glow-halo sprites manage their own opacity/visibility per
                    // frame, and additive sprites must never write depth.
                    if (m.isSprite) continue;
                    if (m.userData && m.userData.ignorePlaneOpacity) {
                        const baseOp = (typeof m.userData.targetOpacity === 'number') ? m.userData.targetOpacity : 1;
                        m.visible = baseOp > 0.001;
                        m.material.opacity = baseOp;
                        m.material.transparent = baseOp < 1;
                        m.material.needsUpdate = true;
                        continue;
                    }
                    const baseOp = (m.userData && typeof m.userData.targetOpacity === 'number')
                        ? m.userData.targetOpacity : 1;
                    const targetOp = Math.max(0, Math.min(1, baseOp * val));
                    const isVisible = targetOp > 0.001;
                    m.visible = isVisible;
                    m.material.opacity = targetOp;
                    m.material.transparent = targetOp < 1;
                    m.material.depthWrite = targetOp >= 0.999;
                    m.material.needsUpdate = true;
                }
            } else if (param === 'captionScale') {
                const cap = document.getElementById('step-caption');
                if (cap && isBoardOverlayDocked()) {
                    // Docked strip: no transform (it must stay edge-to-edge), so
                    // the scale becomes a font-size factor instead.
                    cap.style.setProperty('--caption-scale', String(val));
                } else if (cap) {
                    // Preserve a dragged caption's anchor/origin; only re-center it
                    // when it hasn't been dragged (still at left:50%).
                    const dragged = cap.style.left && cap.style.left.endsWith('px');
                    cap.style.transformOrigin = dragged ? 'left bottom' : '';
                    cap.style.transform = (dragged ? '' : 'translateX(-50%) ') + 'scale(' + val + ')';
                    clampCaptionIntoView(cap); // resizing may push it off-screen
                }
            } else if (param === 'overlayOpacity') {
                const cap = document.getElementById('step-caption');
                if (cap && !cap.classList.contains('hidden')) cap.style.opacity = String(val);
                const sliderOv = document.getElementById('slider-overlay');
                if (sliderOv) sliderOv.style.opacity = String(val);
                const legend = document.getElementById('legend')!;
                if (legend) legend.style.opacity = String(val);
                document.querySelectorAll<HTMLElement>('#info-overlays .dockable-panel').forEach(el => { el.style.opacity = String(val); });
            }
        });
    });

    const declutterMode = document.getElementById('declutter-mode') as HTMLSelectElement;
    if (declutterMode) {
        // labelDeclutterMode is the one non-numeric entry in displayParams — see
        // the slice declaration at the top of this file.
        declutterMode.value = overlayState.displayParams.labelDeclutterMode as unknown as string;
        declutterMode.addEventListener('change', () => {
            (overlayState.displayParams as Record<string, unknown>).labelDeclutterMode = declutterMode.value;
        });
    }
}

export function initLightControls(): void {
    const azEl  = document.getElementById('light-az') as HTMLInputElement;
    const elEl  = document.getElementById('light-el') as HTMLInputElement;
    const intEl = document.getElementById('light-int') as HTMLInputElement;
    if (!azEl || !overlayState.mainDirLight) return;

    function applyLight() {
        const azDeg = parseFloat(azEl.value);
        const elDeg = parseFloat(elEl.value);
        const intensity = parseFloat(intEl.value) / 100;
        const az = azDeg * Math.PI / 180;
        const el = elDeg * Math.PI / 180;
        const dist = 20;
        // Non-null: guarded by the early return above; the narrowing does not
        // reach this hoisted function declaration.
        overlayState.mainDirLight!.position.set(
            dist * Math.cos(el) * Math.sin(az),
            dist * Math.sin(el),
            dist * Math.cos(el) * Math.cos(az)
        );
        overlayState.mainDirLight!.intensity = intensity;
        // Non-null: the three readouts are static markup beside their sliders,
        // which the early return above already proved present.
        document.getElementById('val-light-az')!.textContent  = azDeg  + '°';
        document.getElementById('val-light-el')!.textContent  = elDeg  + '°';
        document.getElementById('val-light-int')!.textContent = intensity.toFixed(2);
    }

    azEl.addEventListener('input',  applyLight);
    elEl.addEventListener('input',  applyLight);
    intEl.addEventListener('input', applyLight);
    applyLight();
}

// ----- Board overlays (step caption + scene description) -----
//
// Both bottom-centre overlays share one chrome: a scrolling body (so a long
// description can never outgrow the viewport), a side column with the dock
// toggle and the Ask-AI button, and a resize grip on the top-right corner.
// "Docked" turns the overlay into a full-width strip along the bottom edge of
// the board; everything else anchored to that edge (nav, sliders, legend,
// bottom info panels) is lifted by --caption-dock-h, which tracks the strip's
// rendered height.

const BOARD_IDS = ['step-caption', 'scene-description'] as const;
const BOARD_DOCK_KEY = 'board-overlay-docked';
const BOARD_DOCK_H_KEY = 'board-overlay-dock-h';
const BOARD_MIN_W = 160, BOARD_MIN_H = 48;
// Must match the CSS max-height on the overlays (45% floating, 40% docked).
const BOARD_MAX_H_FRAC = 0.45, BOARD_DOCK_MAX_H_FRAC = 0.40;
const BOARD_RESIZE_DEADBAND = 4; // px of horizontal travel before a drag also sets the width
const BOARD_DOCK_DEFAULT_H = 96;  // px floor for a docked strip that has never been resized
let _boardDocked: boolean | null = null;
let _boardObserver: ResizeObserver | null = null;

export function isBoardOverlayDocked(): boolean {
    if (_boardDocked === null) {
        try { _boardDocked = localStorage.getItem(BOARD_DOCK_KEY) === '1'; } catch { _boardDocked = false; }
    }
    return _boardDocked;
}

function _boardSizeKey(el: HTMLElement): string {
    return el.id === 'step-caption' ? 'caption-size' : 'scene-desc-size';
}

/** True when the mousedown landed on the overlay chrome (buttons, grip, or the
 *  body's scrollbar) rather than on the text — those must not start a drag. */
export function isBoardChromeEvent(e: MouseEvent): boolean {
    if (!(e.target instanceof Element)) return false;
    const t = e.target;
    if (t.closest('.ai-ask-btn, .bo-side, .bo-resize')) return true;
    const body = t.closest<HTMLElement>('.bo-body');
    if (body && t === body && body.offsetWidth > 0) {
        // A click on the vertical scrollbar lands right of the content box.
        // Compare as fractions of the box so a transform: scale() on the
        // caption (captionScale) cannot skew the test either way.
        const r = body.getBoundingClientRect();
        const frac = (e.clientX - r.left) / r.width;
        if (frac > body.clientWidth / body.offsetWidth) return true;
    }
    return false;
}

/** Apply the persisted free-floating size. `legacyWidth` is the width the old
 *  position blobs carried before sizes got their own key. */
export function applyBoardOverlaySize(el: HTMLElement, legacyWidth?: string): void {
    let w: number | null = null, h: number | null = null;
    try {
        const saved = JSON.parse(localStorage.getItem(_boardSizeKey(el)) || 'null');
        if (saved && typeof saved === 'object') {
            if (typeof saved.w === 'number' && saved.w >= BOARD_MIN_W) w = saved.w;
            if (typeof saved.h === 'number' && saved.h >= BOARD_MIN_H) h = saved.h;
        }
    } catch {}
    if (w == null && legacyWidth && legacyWidth.endsWith('px')) w = parseFloat(legacyWidth) || null;
    el.style.width = w != null ? w + 'px' : '';
    el.style.height = h != null ? h + 'px' : '';
    el.classList.toggle('sized', w != null);
}

/** Height of a docked strip: the user's saved height, else the height it renders
 *  at when first docked (never below the default). Always a fixed number, so the
 *  strip never follows its content and step navigation cannot make it jump. */
export function dockedStripHeight(saved: number | null, rendered: number): number {
    if (saved != null && Number.isFinite(saved) && saved >= BOARD_MIN_H) return Math.round(saved);
    return Math.round(Math.max(BOARD_DOCK_DEFAULT_H, Number.isFinite(rendered) ? rendered : 0));
}

/** Docked geometry: the CSS `.docked` rule pins the strip; here we clear the
 *  inline position a drag may have left and fix the strip's height. */
export function applyBoardDockGeometry(el: HTMLElement): void {
    el.classList.add('docked');
    el.classList.remove('sized');
    el.style.left = el.style.right = el.style.top = el.style.bottom = '';
    el.style.width = el.style.transform = el.style.transformOrigin = '';
    let saved: number | null = null;
    try { saved = parseFloat(localStorage.getItem(BOARD_DOCK_H_KEY) || '') || null; } catch {}
    if (saved == null || saved < BOARD_MIN_H) el.style.height = '';  // measure the natural height once
    const h = dockedStripHeight(saved, el.offsetHeight);
    el.style.height = h + 'px';
    // Persist only a measured height; a hidden overlay (offsetHeight 0) must not freeze the default.
    if (saved !== h && el.offsetParent !== null) {
        try { localStorage.setItem(BOARD_DOCK_H_KEY, String(h)); } catch {}
    }
    el.style.setProperty('--caption-scale', String(overlayState.displayParams.captionScale || 1));
}

/** Recompute --caption-dock-h from whichever docked overlay is showing. */
export function updateBoardDockHeight(): void {
    const wrap = document.getElementById('mathbox-wrapper');
    if (!wrap) return;
    let h = 0;
    if (isBoardOverlayDocked()) {
        const cap = document.getElementById('step-caption');
        const desc = document.getElementById('scene-description');
        const capShown = !!cap && !cap.classList.contains('hidden');
        if (capShown) h = cap!.offsetHeight;
        // Rendered height, not child count: a text-only description (the
        // "Load a scene to begin" placeholder) still occupies the strip, and
        // an :empty one is display:none, so this is 0 exactly when it is gone.
        else if (desc) h = desc.offsetHeight;
    }
    wrap.classList.toggle('caption-docked', isBoardOverlayDocked());
    wrap.style.setProperty('--caption-dock-h', h + 'px');
}

export function setBoardOverlayDocked(docked: boolean): void {
    _boardDocked = !!docked;
    try { localStorage.setItem(BOARD_DOCK_KEY, docked ? '1' : '0'); } catch {}
    for (const id of BOARD_IDS) {
        const el = document.getElementById(id);
        if (!el) continue;
        if (docked) {
            applyBoardDockGeometry(el);
        } else {
            el.classList.remove('docked');
            el.style.height = '';
            if (id === 'step-caption') {
                resetCaptionPosition(el);
                el.style.setProperty('--caption-scale', '1');
            } else {
                resetSceneDescPosition(el);
            }
        }
        for (const b of el.querySelectorAll<HTMLElement>('.bo-dock-btn')) _styleDockBtn(b, docked, el);
    }
    updateBoardDockHeight();
}

function _styleDockBtn(b: HTMLElement, docked: boolean, overlay: HTMLElement): void {
    const what = overlay.id === 'step-caption' ? 'caption' : 'description';
    b.title = docked ? `Float the ${what} again` : `Dock the ${what} along the bottom edge`;
    b.setAttribute('aria-label', b.title);
    b.setAttribute('aria-pressed', docked ? 'true' : 'false');
    b.innerHTML = docked ? UNDOCK_ICON : DOCK_BOTTOM_ICON;
}

/** Replace the overlay's content with `html` wrapped in the shared chrome. */
export function fillBoardOverlay(el: HTMLElement, html: string, aiBtn: HTMLElement): void {
    el.innerHTML = '';
    const body = document.createElement('div');
    body.className = 'bo-body';
    body.innerHTML = html;

    const side = document.createElement('div');
    side.className = 'bo-side';
    const dock = document.createElement('button');
    dock.type = 'button';
    dock.className = 'info-dock-btn bo-dock-btn';
    _styleDockBtn(dock, isBoardOverlayDocked(), el);
    dock.addEventListener('mousedown', e => e.stopPropagation());
    dock.addEventListener('click', (e) => { e.stopPropagation(); setBoardOverlayDocked(!isBoardOverlayDocked()); });
    side.appendChild(dock);
    side.appendChild(aiBtn);

    const grip = document.createElement('div');
    grip.className = 'bo-resize';
    grip.title = 'Resize';
    grip.addEventListener('mousedown', (e) => _beginBoardResize(el, e));

    el.appendChild(body);
    el.appendChild(side);
    el.appendChild(grip);
    el.classList.toggle('docked', isBoardOverlayDocked());
    _observeBoardOverlays();
}

function _observeBoardOverlays(): void {
    if (_boardObserver || typeof ResizeObserver === 'undefined') return;
    _boardObserver = new ResizeObserver(() => updateBoardDockHeight());
    for (const id of BOARD_IDS) {
        const el = document.getElementById(id);
        if (el) _boardObserver.observe(el);
    }
}

// The grip sits on the top-right corner: dragging right widens, dragging up
// grows the height (the overlay is anchored at its bottom). A centred overlay
// widens symmetrically, so the pointer tracks the edge at twice the delta.
function _beginBoardResize(el: HTMLElement, e: MouseEvent): void {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const docked = isBoardOverlayDocked();
    const parent = el.offsetParent || document.body;
    const pr = parent.getBoundingClientRect();
    const scale = (el.id === 'step-caption' && !docked) ? (overlayState.displayParams.captionScale || 1) : 1;
    const centred = !docked && !(el.style.left && el.style.left.endsWith('px'));
    const startW = el.offsetWidth, startH = el.offsetHeight;
    const startX = e.clientX, startY = e.clientY;
    const maxH = pr.height * (docked ? BOARD_DOCK_MAX_H_FRAC : BOARD_MAX_H_FRAC);
    // A vertical-only drag must leave the width responsive: the width is set
    // (and later persisted) only once the pointer has actually travelled
    // sideways, or when a width was already pinned.
    let w: number | null = el.classList.contains('sized') ? startW : null;
    let h = startH;
    el.classList.add('resizing');

    const onMove = (me: MouseEvent) => {
        const rawDx = me.clientX - startX;
        const dx = rawDx / scale * (centred ? 2 : 1);
        const dy = (startY - me.clientY) / scale;
        if (!docked && (w != null || Math.abs(rawDx) >= BOARD_RESIZE_DEADBAND)) {
            w = Math.round(Math.max(BOARD_MIN_W, Math.min(startW + dx, pr.width - 16)));
            el.style.width = w + 'px';
            el.classList.add('sized');
        }
        h = Math.round(Math.max(BOARD_MIN_H, Math.min(startH + dy, maxH)));
        el.style.height = h + 'px';
    };
    const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        el.classList.remove('resizing');
        try {
            if (docked) localStorage.setItem(BOARD_DOCK_H_KEY, String(h));
            else localStorage.setItem(_boardSizeKey(el), JSON.stringify(w != null ? { w, h } : { h }));
        } catch {}
        if (el.id === 'step-caption') clampCaptionIntoView(el);
        updateBoardDockHeight();
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
}

/** Wire the dock state at startup (called once from main). Re-applying the
 *  persisted state is idempotent and makes the overlays match the wrapper
 *  whatever order the other setup calls ran in. */
export function setupBoardOverlays(): void {
    setBoardOverlayDocked(isBoardOverlayDocked());
    _observeBoardOverlays();
}

// ----- Caption drag -----

/** The current step's title beside the scene title in the title bar; hidden at the scene's start or for an untitled step. */
export function updateStepTitle(scene: OverlayScene | null | undefined, stepIdx: number): void {
    const el = document.getElementById('scene-step-title');
    const name = document.getElementById('scene-step-name');
    if (!el || !name) return;
    const title = stepIdx >= 0 ? scene?.steps?.[stepIdx]?.title : undefined;
    const text = typeof title === 'string' ? stripGlossaryMarkers(title).trim() : '';
    // Before its first step (or on an untitled one) the scene still shows its ›, to pick a step from.
    el.hidden = !text && !scene?.steps?.length;
    name.innerHTML = text ? renderKaTeX(text, false) : '';
    name.title = text ? `Step ${stepIdx + 1}: ${text}` : '';
}

export function updateStepCaption(scene: OverlayScene | null | undefined, stepIdx: number, preservePosition = false): void {
    const el = document.getElementById('step-caption');
    if (!el) return;
    let text: string | null | undefined = null;
    // Non-null on `scene`: the JS dereferenced it straight after the `el` guard,
    // so a null scene threw here and must keep throwing. The index assertions
    // are the `scene.steps[stepIdx] &&` check on the same line.
    if (stepIdx >= 0 && scene!.steps && scene!.steps[stepIdx] && scene!.steps[stepIdx]!.description) {
        text = scene!.steps[stepIdx]!.description;
    } else if (stepIdx === -1 && scene!.description) {
        text = scene!.description;
    }
    const descriptionExpr = scene?.steps?.[stepIdx]?.descriptionExpr;
    if (descriptionExpr) {
        try {
            const resolved = evalExpr(compileExpr(descriptionExpr), 0);
            if (typeof resolved === 'string' && resolved.trim()) text = resolved;
        } catch (error) {
            console.warn('step descriptionExpr evaluation error:', error);
        }
    }
    if (text) {
        const plain = stripGlossaryMarkers(text);
        el.dataset.markdown = plain;
        const codeLinks = makeStepCodeLinks();
        // A step tied to code starts from the question itself: the problem the code solves.
        const btn = codeLinks
            ? makeAiAskButton('ai-ask-btn caption-ai-btn', DESCRIBE_PROBLEM.label, () => DESCRIBE_PROBLEM.prompt)
            : makeAiAskButton('ai-ask-btn caption-ai-btn', 'Ask AI to explain this', () => `Can you explain the step description: "${plain}"`);
        fillBoardOverlay(el, renderMarkdown(text), btn);
        // fillBoardOverlay creates this body synchronously.
        if (codeLinks) el.querySelector('.bo-body')!.prepend(codeLinks);
        el.style.opacity = String(overlayState.displayParams.overlayOpacity);
        if (!preservePosition) resetCaptionPosition(el);
        el.classList.remove('hidden');
    } else {
        el.classList.add('hidden');
    }
    updateBoardDockHeight();
}

/** `bottom` and `left` are CSS lengths ('64px', '50%'), not numbers — the
 *  '50%' default and the `endsWith('px')` test below both depend on that. */
function _applyBottomPos(el: HTMLElement, bottom: string, left: string): void {
    el.style.bottom = bottom;
    el.style.left   = left || '50%';
    el.style.top    = 'auto';
    el.style.right  = 'auto';
    el.style.width  = '';
    const scale = 'scale(' + (overlayState.displayParams.captionScale || 1) + ')';
    if (left && left.endsWith('px')) {
        // Dragged: anchor the scale to the bottom-left corner so left/bottom and
        // the scaled box agree (no drift when zoomed).
        el.style.transform = scale;
        el.style.transformOrigin = 'left bottom';
    } else {
        el.style.transform = 'translateX(-50%) ' + scale;
        el.style.transformOrigin = '';
    }
}

function _defaultCaptionPos(el: HTMLElement): void {
    _applyBottomPos(el, '64px', '50%');
}

// Nudge a dragged caption back inside the viewport (e.g. after it shrinks and
// its bottom-left anchor pulls it off-screen). No-op for a centered caption.
export function clampCaptionIntoView(el: HTMLElement): void {
    el = el || document.getElementById('step-caption');
    if (!el || el.classList.contains('hidden')) return;
    if (!el.style.left || !el.style.left.endsWith('px')) return; // only dragged (px) mode
    const parent = el.offsetParent || document.body;
    const p = parent.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const m = 8;
    let left = parseFloat(el.style.left) || 0;
    let bottom = parseFloat(el.style.bottom) || 0;
    // Horizontal — keep the left edge visible first (so text starts on-screen
    // even if the caption is wider than the viewport).
    if (r.left < p.left + m) left += (p.left + m) - r.left;
    else if (r.right > p.right - m) left -= r.right - (p.right - m);
    // Vertical — bottom is the distance from the parent's bottom edge.
    if (r.bottom > p.bottom - m) bottom += r.bottom - (p.bottom - m);
    else if (r.top < p.top + m) bottom -= (p.top + m) - r.top;
    el.style.left = left + 'px';
    el.style.bottom = Math.max(0, bottom) + 'px';
}

export function resetCaptionPosition(el: HTMLElement): void {
    if (isBoardOverlayDocked()) { applyBoardDockGeometry(el); return; }
    try {
        const saved = JSON.parse(localStorage.getItem('caption-pos') || 'null');
        if (saved && typeof saved.bottom === 'string' && saved.bottom.endsWith('px')) {
            _applyBottomPos(el, saved.bottom, saved.left);
            applyBoardOverlaySize(el, saved.width);
            requestAnimationFrame(() => {
                const parent = el.offsetParent || document.body;
                const b = parseFloat(el.style.bottom) || 0;
                if (b < 0 || b > parent.clientHeight - 20) {
                    localStorage.removeItem('caption-pos');
                    _defaultCaptionPos(el);
                    applyBoardOverlaySize(el);
                }
            });
            return;
        }
    } catch {}
    _defaultCaptionPos(el);
    applyBoardOverlaySize(el);
}

export function setupCaptionDrag(): void {
    const el = document.getElementById('step-caption');
    if (!el) return;
    let dragging = false, startX = 0, startY = 0, startLeft = 0, startBottom = 0;
    // Captured at mousedown so the move handler can keep the caption fully inside
    // the parent on every edge (like the dockable info panels), not just off the bottom.
    let parentW = 0, parentH = 0, dragW = 0, dragH = 0;
    const EDGE_MARGIN = 8; // matches clampCaptionIntoView so drop doesn't jump

    el.addEventListener('mousedown', (e) => {
        if (isBoardChromeEvent(e) || isBoardOverlayDocked()) return;
        dragging = true;
        startX = e.clientX;
        startY = e.clientY;
        const parent = el.offsetParent || document.body;
        const parentRect = parent.getBoundingClientRect();
        const elRect = el.getBoundingClientRect();
        const s = overlayState.displayParams.captionScale || 1;
        startLeft   = elRect.left - parentRect.left;
        startBottom = parentRect.bottom - elRect.bottom;
        // Freeze the width at its current rendered value so the text doesn't
        // re-wrap when we switch from centered (only 50% available width) to px
        // positioning. offsetWidth is the unscaled border box (transform-
        // independent); convert to the value style.width expects for this box-
        // sizing so the content width is preserved exactly.
        const cs = getComputedStyle(el);
        let frozenW = el.offsetWidth;
        if (cs.boxSizing !== 'border-box') {
            frozenW -= parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight)
                     + parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth);
        }
        // Anchor the scale to the bottom-left corner so left/bottom and the scaled
        // box agree (no drift when zoomed).
        el.style.transformOrigin = 'left bottom';
        el.style.width     = frozenW + 'px';
        el.style.left      = startLeft + 'px';
        el.style.bottom    = startBottom + 'px';
        el.style.top       = 'auto';
        el.style.right     = 'auto';
        el.style.transform = 'scale(' + s + ')';
        // Freeze the geometry the move handler clamps against. The scaled box grows
        // up/right from the bottom-left anchor, so its rendered width/height cap how
        // far left/bottom may travel before an edge escapes the parent.
        parentW = parentRect.width;
        parentH = parentRect.height;
        const box = el.getBoundingClientRect();
        dragW = box.width;
        dragH = box.height;
        e.preventDefault();
    });

    document.addEventListener('mousemove', (e) => {
        if (!dragging) return;
        const m = EDGE_MARGIN;
        let left   = startLeft   + (e.clientX - startX);
        let bottom = startBottom - (e.clientY - startY);
        // Clamp to all four edges. hi = max(m, ...) keeps the left/bottom edge
        // visible even if the caption is larger than the parent in that axis.
        left   = Math.max(m, Math.min(left,   Math.max(m, parentW - dragW - m)));
        bottom = Math.max(m, Math.min(bottom, Math.max(m, parentH - dragH - m)));
        el.style.left   = left + 'px';
        el.style.bottom = bottom + 'px';
    });

    document.addEventListener('mouseup', () => {
        if (!dragging) return;
        dragging = false;
        clampCaptionIntoView(el);
        try {
            localStorage.setItem('caption-pos', JSON.stringify({
                bottom: el.style.bottom,
                left:   el.style.left,
                width:  el.style.width,
            }));
        } catch {}
    });

    window.addEventListener('resize', () => clampCaptionIntoView(el));
    resetCaptionPosition(el);
    setupOverlayHoverBoost();
}

// On hover, brighten the caption / overlays to 2x their resting opacity (capped
// at full). Hovering or clicking an info panel also raises it above the others.
// Delegated so dynamically-created info panels are covered too.
let _overlayHoverWired = false;
let _overlayZ = 10;
function bringOverlayToFront(panel: HTMLElement): void {
    panel.style.zIndex = String(++_overlayZ); // relative to the #info-overlays stacking context
}
function setupOverlayHoverBoost(): void {
    if (_overlayHoverWired) return;
    _overlayHoverWired = true;
    const SEL = '#step-caption, #scene-description, #slider-overlay, #legend, #info-overlays .dockable-panel';
    document.addEventListener('mouseover', (e) => {
        // `closest &&` is a feature test the JS did on purpose: mouseover can
        // fire with document/window as the target, which has no closest().
        const target = e.target as HTMLElement;
        const t = target.closest && target.closest<HoverBoostable>(SEL);
        if (!t) return;
        const panel = target.closest<HTMLElement>('#info-overlays .dockable-panel');
        if (panel) bringOverlayToFront(panel);
        if (t._hoverBoosted) return;
        t._hoverBoosted = true;
        t._preHoverOp = t.style.opacity;
        const base = parseFloat(getComputedStyle(t).opacity);
        t._boostedOp = String(Math.min(1, (isNaN(base) ? 1 : base) * 2));
        t.style.opacity = t._boostedOp;
    });
    document.addEventListener('mousedown', (e) => {
        const target = e.target as HTMLElement;
        const panel = target.closest && target.closest<HTMLElement>('#info-overlays .dockable-panel');
        if (panel) bringOverlayToFront(panel);
    }, true);
    document.addEventListener('mouseout', (e) => {
        const target = e.target as HTMLElement;
        const t = target.closest && target.closest<HoverBoostable>(SEL);
        if (!t || !t._hoverBoosted) return;
        if (e.relatedTarget && t.contains(e.relatedTarget as Node)) return; // still inside
        t._hoverBoosted = false;
        // Only undo our boost if nothing else changed the opacity meanwhile (e.g.
        // the overlayOpacity setting) — otherwise keep the newer value.
        if (t.style.opacity === t._boostedOp) t.style.opacity = t._preHoverOp || '';
    });
}

// ----- Scene Description Drag -----

export function resetSceneDescPosition(el: HTMLElement): void {
    // The `!el` guard on the next line is the real check; the assertion only
    // stops the reassignment widening `el` to include null.
    if (!el) el = document.getElementById('scene-description')!;
    if (!el) return;
    if (isBoardOverlayDocked()) { applyBoardDockGeometry(el); return; }
    try {
        const saved = JSON.parse(localStorage.getItem('scene-desc-pos') || 'null');
        if (saved && typeof saved.bottom === 'string' && saved.bottom.endsWith('px')) {
            const left = saved.left || '50%';
            el.style.bottom    = saved.bottom;
            el.style.left      = left;
            el.style.top       = 'auto';
            el.style.transform = left.endsWith('px') ? 'none' : 'translateX(-50%)';
            applyBoardOverlaySize(el, saved.width);
            requestAnimationFrame(() => {
                const parent = el.offsetParent || document.body;
                const b = parseFloat(el.style.bottom) || 0;
                if (b < 0 || b > parent.clientHeight - 20) {
                    localStorage.removeItem('scene-desc-pos');
                    el.style.bottom    = '64px';
                    el.style.left      = '50%';
                    el.style.top       = 'auto';
                    el.style.transform = 'translateX(-50%)';
                    applyBoardOverlaySize(el);
                }
            });
            return;
        }
    } catch {}
    el.style.bottom    = '64px';
    el.style.left      = '50%';
    el.style.top       = 'auto';
    el.style.transform = 'translateX(-50%)';
    applyBoardOverlaySize(el);
}

export function setupSceneDescDrag(): void {
    const el = document.getElementById('scene-description');
    if (!el) return;
    let dragging = false, startX = 0, startY = 0, startLeft = 0, startBottom = 0;

    el.addEventListener('mousedown', (e) => {
        if (isBoardChromeEvent(e) || isBoardOverlayDocked()) return;
        dragging = true;
        startX = e.clientX;
        startY = e.clientY;
        const parent = el.offsetParent || document.body;
        const parentRect = parent.getBoundingClientRect();
        const elRect = el.getBoundingClientRect();
        startLeft   = elRect.left - parentRect.left;
        startBottom = parentRect.bottom - elRect.bottom;
        el.style.width     = elRect.width + 'px';
        el.style.left      = startLeft + 'px';
        el.style.bottom    = startBottom + 'px';
        el.style.top       = 'auto';
        el.style.transform = 'none';
        el.classList.add('dragging');
        e.preventDefault();
    });

    document.addEventListener('mousemove', (e) => {
        if (!dragging) return;
        el.style.left   = (startLeft   + (e.clientX - startX)) + 'px';
        el.style.bottom = Math.max(0, startBottom - (e.clientY - startY)) + 'px';
    });

    document.addEventListener('mouseup', () => {
        if (!dragging) return;
        dragging = false;
        el.classList.remove('dragging');
        try {
            localStorage.setItem('scene-desc-pos', JSON.stringify({
                bottom: el.style.bottom,
                left:   el.style.left,
                width:  el.style.width,
            }));
        } catch {}
    });

    resetSceneDescPosition(el);
}

// ----- Cam status popup -----

export function setCamPopupPinned(pinned: boolean, suppressHover = false): void {
    const camStatus = document.getElementById('cam-status');
    if (!camStatus) return;
    overlayState.camPopupPinned = !!pinned;
    camStatus.classList.toggle('pinned', overlayState.camPopupPinned);
    if (overlayState.camPopupPinned) {
        camStatus.classList.remove('suppress-hover');
    } else if (suppressHover) {
        camStatus.classList.add('suppress-hover');
    }
}

export function setupCamStatusPopup(): void {
    const camStatus = document.getElementById('cam-status');
    const closeBtn = document.getElementById('cam-popup-close');
    const copyBtn = document.getElementById('cam-popup-copy');
    const popupText = document.getElementById('cam-popup-text');
    if (!camStatus) return;

    camStatus.addEventListener('click', (e) => {
        if (e.target && (e.target as HTMLElement).closest('#cam-popup-close')) return;
        if (e.target && (e.target as HTMLElement).closest('#cam-popup-copy')) return;
        if (e.target && (e.target as HTMLElement).closest('.cam-status-popup')) return;
        setCamPopupPinned(!overlayState.camPopupPinned, overlayState.camPopupPinned);
    });

    camStatus.addEventListener('mouseleave', () => {
        camStatus.classList.remove('suppress-hover');
    });

    if (closeBtn) {
        closeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            setCamPopupPinned(false, true);
        });
    }

    if (copyBtn && popupText) {
        copyBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const txt = popupText.textContent || '';
            if (!txt) return;
            try {
                await navigator.clipboard.writeText(txt);
                const prev = copyBtn.textContent;
                copyBtn.textContent = 'Copied';
                setTimeout(() => { copyBtn.textContent = prev; }, 900);
            } catch (_err) {}
        });
    }
}

// ----- About / version popup -----

export function setupAboutPopup(): void {
    const about = document.getElementById('about-status');
    if (!about) return;

    // Version is injected into <body data-app-version> by the server.
    const version = document.body.dataset.appVersion || 'dev';
    const versionStr = `v${version}`;
    const pillVersion = about.querySelector('.about-status-version');
    if (pillVersion) pillVersion.textContent = versionStr;
    const popupVersion = document.getElementById('about-popup-version');
    if (popupVersion) popupVersion.textContent = versionStr;

    const closeBtn = document.getElementById('about-popup-close');

    // Same interaction model as the camera pill: hover previews the popup,
    // a click pins it open (stays after the mouse leaves). Clicking a pinned
    // pill unpins and suppresses hover until the mouse leaves, so it closes.
    const setPinned = (pinned: boolean, suppressHover?: boolean) => {
        about.classList.toggle('pinned', pinned);
        about.setAttribute('aria-expanded', pinned ? 'true' : 'false');
        if (pinned) about.classList.remove('suppress-hover');
        else if (suppressHover) about.classList.add('suppress-hover');
    };

    about.addEventListener('click', (e) => {
        // Clicks inside the popup body (links, close button) shouldn't toggle it.
        if (e.target && (e.target as HTMLElement).closest('#about-popup-close')) return;
        if (e.target && (e.target as HTMLElement).closest('.about-status-popup')) return;
        const pinned = about.classList.contains('pinned');
        setPinned(!pinned, pinned);
    });

    // Keyboard activation: the pill is role="button" tabindex="0", so Enter and
    // Space toggle the popup; Escape closes a pinned popup.
    about.addEventListener('keydown', (e) => {
        if (e.target && (e.target as HTMLElement).closest('.about-status-popup')) return;
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
            e.preventDefault();
            setPinned(!about.classList.contains('pinned'), true);
        } else if (e.key === 'Escape' && about.classList.contains('pinned')) {
            setPinned(false, true);
            about.focus();
        }
    });

    about.addEventListener('mouseleave', () => {
        about.classList.remove('suppress-hover');
    });

    if (closeBtn) {
        closeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            setPinned(false, true);
        });
    }
}
