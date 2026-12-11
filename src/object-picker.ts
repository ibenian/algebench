// ============================================================
// object-picker.ts — per-object "Ask AI" affordance for the 3D scene.
//
// Mirrors the semantic-graph per-node Ask-AI button (graph-view.ts): hovering a
// pickable 3D object reveals a floating sparkle button. An object is pickable if
// the author gave it a `prompt`, or if it's a labeled content object (axes/grid
// excluded) — in which case the ask is auto-generated from the label at click
// time and never written back to the scene JSON. Clicking sends that ask to the
// AI, with a deterministic, camera-relative description of the object *as it
// appears in the current viewport* (screen position, depth ordering, occlusion,
// apparent size, layout vs. the other visible objects) attached as context —
// the grounding an LLM can't reliably derive from raw data-space coordinates.
//
// Picking is a hybrid: three.js raycasting against the real meshes (vectors,
// polygons, spheres, cylinders, ellipsoids, parametric surfaces, animated-point
// spheres), plus a screen-space nearest-anchor fallback for the MathBox-node
// types a raycaster can't hit (points, lines, curves, axes). Objects are
// identified by walking state.elementRegistry trackers back to their element id
// — no renderer changes, no per-mesh id stamping at creation time.
// ============================================================

import { compileExpr, evalExpr } from '/expr.js';
import type { CompiledExpr } from '/expr.js';
import type { CodeRef } from '/types/lesson.js';
import { resolveCodeRef } from '/code-panel-model.js';
import type { LessonFormat } from '/types/lesson.js';
import { state } from '/state.js';
import { withDataOffset, dataToWorld, closestOnSegmentToRay } from '/coords.js';
import { makeAiAskButton } from '/labels.js';
import type { AiAsk } from '/labels.js';
import { shortAsk } from '/annotation-layout.js';
import { setOrbitPivot, setRotationPivotPicker } from '/camera.js';
import type { AppState } from '/state.js';
import type { Vec3 } from '/coords.js';
import type { Label3D } from '/labels.js';
import type { Object3D, Raycaster, Vector2, Vector3 } from 'three';
import { showTensorCellPop, scheduleHide as scheduleTensorPopHide, tensorPopTarget, beginCellScrub, isScrubbing } from '/tensor-slider-pop.js';
import type { TensorCellHover } from '/objects/tensor.js';
import { pointOf } from '/code-locate-link.js';

/** One element's registry entry, as src/state.ts types it. */
type PickerReg = NonNullable<AppState['elementRegistry'][string]>;

/**
 * A live label entry, plus the raw dynamic string the animated renderers stash
 * on it (`_lastDynamicText`) — not part of src/labels.ts's exported `Label3D`.
 */
type PickerLabel = Label3D & { _lastDynamicText?: string | null };

/** One arrow (vector head/shaft) entry on a tracker. */
interface PickerArrowEntry {
    mesh?: Object3D | null;
    tipWorld?: Vector3 | null;
}

/** One MathBox line/curve/axis entry on a tracker. */
interface PickerLineNode {
    anchorDataPos?: number[] | null;
}

/**
 * The slice of src/scene-loader.ts's private SubTracker this module reads.
 * src/state.ts types `ElementRegistryEntry.tracker` as `unknown` on purpose
 * ("only that module opens it"), so every read here casts down to this narrow
 * view rather than widening the shared state type.
 */
interface PickerTracker {
    arrowMeshes?: (PickerArrowEntry | null)[];
    planeMeshes?: (Object3D | null)[];
    labels?: PickerLabel[];
    lineNodes?: (PickerLineNode | null)[];
}

/** A world point projected into canvas-local pixels (see projectToScreen). */
interface ScreenPoint {
    x: number;
    y: number;
    ndc: Vector3;
    onScreen: boolean;
}

/** What pickAt resolved under the cursor. */
interface PickHit {
    id: string;
    point: Vector3 | null;
    labelEl: HTMLElement | null;
}

/** What (if anything) occludes an element — see occluderOf. */
interface Occluder {
    name?: string | null;
    generic?: boolean;
}

/** One visible element's viewport geometry (see collectVisible). */
interface VisibleEntry {
    id: string;
    reg: PickerReg;
    anchor: Vector3;
    name: string | null;
    type: string;
    screen: ScreenPoint | null;
    depth: number;
}

const PICK_PX = 20;          // screen-space radius for the nearest-anchor fallback
const HIDE_DELAY = 600;      // grace period so the cursor can travel onto the button
const BTN_PX = 19;           // the button's side (.ai-ask-btn)
const GRACE_PX = 48;         // around a shown button, the pick is frozen so it cannot run away
const MAX_NEIGHBORS = 12;    // cap the "other objects in view" list in the prompt

let _raycaster: Raycaster | null = null;
let _canvas: HTMLCanvasElement | null = null;
let _btn: HTMLButtonElement | null = null;
let _codeBtn: HTMLButtonElement | null = null;
let _hideTimer: ReturnType<typeof setTimeout> | null = null;
let _hoveredId: string | null = null;
let _rafPending = false;
let _lastEvt: PointerEvent | null = null;
let _trackRaf: number | null = null;
let _hoverPoint: Vector3 | null = null;   // world point the cursor last hit on the object (or null)
let _hoverLabelEl: HTMLElement | null = null;  // label DOM element the cursor is over (anchor the button on it)

// ----- reverse mesh → element-id map -----

/** Build a `Map<THREE.Mesh, elementId>` by walking the per-element trackers.
 *  Cheap enough to rebuild on demand (a scene holds few registered elements),
 *  and always current with the live registry — no invalidation bookkeeping. */
function buildMeshIdMap(): Map<Object3D, string> {
    const map = new Map<Object3D, string>();
    for (const [id, reg] of Object.entries(state.elementRegistry)) {
        if (!reg || reg.hidden || !reg.tracker) continue;
        const t = reg.tracker as PickerTracker;
        for (const e of (t.arrowMeshes || [])) if (e && e.mesh) map.set(e.mesh, e.mesh.userData.askObjectId??id);
        for (const m of (t.planeMeshes || [])) if (m) map.set(m, m.userData.askObjectId??id);
    }
    return map;
}

/** All currently-visible, raycastable meshes across every registered element. */
function pickableMeshes(): Object3D[] {
    const meshes: Object3D[] = [];
    for (const e of state.arrowMeshes) if (e && e.mesh && e.mesh.visible) meshes.push(e.mesh);
    for (const m of state.planeMeshes) if (m && m.visible) meshes.push(m);
    // Composite-owned geometry lives below its parent rather than in the
    // global mesh arrays. Respect both registry and scene-graph visibility.
    for(const [id,reg] of Object.entries(state.elementRegistry)) {
        if(isHidden(id))continue;
        for(const mesh of (reg.tracker as PickerTracker).planeMeshes??[]) {
            if(!mesh)continue;
            let visible=true;
            for(let node:Object3D|null=mesh;node;node=node.parent)if(!node.visible){visible=false;break;}
            if(visible)meshes.push(mesh);
        }
    }
    return [...new Set(meshes)];
}

function isHidden(id: string): boolean {
    const reg = state.elementRegistry[id];
    return !reg || reg.hidden || state.legendToggledOff.has(id);
}

// Scaffolding types never get an Ask-AI button on the strength of a label alone
// (an author can still opt one in explicitly with a `prompt`).
const STRUCTURAL_TYPES = new Set(['axis', 'grid', 'skybox']);

/** Pickable if the author opted in with a `prompt`, or it's a content object that
 *  renders a label — static (`reg.label`) or dynamic (a live label entry on its
 *  tracker, e.g. an animated point's `labelExpr` "6.3 km/s"). */
function isPickable(id: string): boolean {
    const reg = state.elementRegistry[id];
    if (!reg || isHidden(id)) return false;
    if (reg.prompt) return true;
    // `as string` — Set<string>.has takes a string; `reg.type` may be undefined,
    // which the JavaScript passed through here unchanged (always a miss).
    if (STRUCTURAL_TYPES.has(reg.type as string)) return false;
    if (reg.label) return true;
    const t = reg.tracker as PickerTracker;
    return !!(t && t.labels && t.labels.length);
}

// ----- anchors & projection -----

/** A representative world-space anchor for an element, tried in order:
 *  live animated position → its label → a mesh centroid/tip → a line anchor. */
function worldAnchor(id: string, reg: PickerReg | undefined): Vector3 | null {
    const t = ((reg && reg.tracker) || {}) as PickerTracker;
    const ap = state.animatedElementPos[id];
    if (ap && ap.pos) return new THREE.Vector3(...dataToWorld(ap.pos as Vec3));
    if (t.labels && t.labels.length && t.labels[0]!.dataPos) {
        // `!` ×2 — guarded by the `t.labels.length` test on the line above.
        return new THREE.Vector3(...withDataOffset(t.labels[0]!.coordinateOffset??[0,0,0],()=>dataToWorld(t.labels![0]!.dataPos as Vec3)));
    }
    for (const e of (t.arrowMeshes || [])) if (e && e.tipWorld) return e.tipWorld.clone();
    for (const m of (t.planeMeshes || [])) {
        if (!m) continue;
        const c = new THREE.Vector3();
        const box = new THREE.Box3().setFromObject(m);
        if (!box.isEmpty()) { box.getCenter(c); return c; }
    }
    for (const e of (t.lineNodes || [])) if (e && e.anchorDataPos) {
        return new THREE.Vector3(...dataToWorld(e.anchorDataPos as Vec3));
    }
    return null;
}

/** Project a world point to canvas-local pixels. Returns null if behind camera. */
function projectToScreen(world: Vector3, rect: DOMRect): ScreenPoint | null {
    // `!` — every caller runs only once a scene is live (state.camera set); a
    // null camera threw inside .project() before this conversion too.
    const v = world.clone().project(state.camera!);
    if (v.z >= 1) return null;   // behind the camera / clipped
    return {
        x: (v.x * 0.5 + 0.5) * rect.width,
        y: (-v.y * 0.5 + 0.5) * rect.height,
        ndc: v,
        onScreen: v.x >= -1 && v.x <= 1 && v.y >= -1 && v.y <= 1,
    };
}

// ----- bound tensor cells -----

interface TensorCellHit { id: string; bind: string; row: number; col: number; }

/** The cell of a bound `tensor` lattice under the cursor, if any: raycast the
 *  plane meshes that carry a `tensorCell` contract and ask the nearest one
 *  which cell the hit point lands in. Independent of Ask-AI pickability. */
function pickTensorCell(clientX: number, clientY: number): TensorCellHit | null {
    if (!state.camera || !_canvas || !_raycaster) return null;
    const rect = _canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const meshes: Object3D[] = [];
    for (const m of state.planeMeshes) if (m && m.visible && (m.userData as { tensorCell?: TensorCellHover }).tensorCell) meshes.push(m);
    if (!meshes.length) return null;
    const ndc = { x: ((clientX - rect.left) / rect.width) * 2 - 1, y: -(((clientY - rect.top) / rect.height) * 2 - 1) };
    _raycaster.setFromCamera(ndc as unknown as Vector2, state.camera);
    const hits = _raycaster.intersectObjects(meshes, false);
    for (const h of hits) {
        const tc = (h.object.userData as { tensorCell?: TensorCellHover }).tensorCell;
        if (!tc || isHidden(tc.id)) continue;
        const cell = tc.cellAt([h.point.x, h.point.y, h.point.z]);
        if (!cell) continue;
        return { id: tc.id, bind: tc.bind, row: cell.row, col: cell.col };
    }
    return null;
}

/** True while the cell pop was opened from the lattice (not the panel). */
let _latticePop = false;

function hoverTensorCell(ev: PointerEvent): void {
    const hit = pickTensorCell(ev.clientX, ev.clientY);
    if (hit) {
        // Just under the cursor, so the pointer is already at the pop's edge.
        const x = ev.clientX + 4, y = ev.clientY + 6;
        showTensorCellPop(hit.bind, hit.row, hit.col, { left: x, top: y, right: x, bottom: y });
        _latticePop = true;
    } else if (_latticePop && tensorPopTarget()) {
        _latticePop = false;
        scheduleTensorPopHide();
    }
}

// ----- picking -----

/** Is the cursor over a pickable object's label element? Labels are
 *  `pointer-events:none`, so the canvas still gets the move and we test their
 *  bounding boxes directly — this catches hovering the text/name tag itself
 *  (e.g. anywhere along "Orion"), which a point-anchor proximity test misses. */
function labelHitTest(clientX: number, clientY: number): { id: string; el: HTMLElement } | null {
    for (const [id, reg] of Object.entries(state.elementRegistry)) {
        if (!isPickable(id)) continue;
        const t = reg.tracker as PickerTracker;
        if (!t || !t.labels) continue;
        for (const lbl of t.labels) {
            if (!lbl.el || lbl.visible === false || lbl.forceHidden) continue;
            const br = lbl.el.getBoundingClientRect();
            if (!br.width && !br.height) continue;
            if (clientX >= br.left && clientX <= br.right && clientY >= br.top && clientY <= br.bottom) {
                return { id, el: lbl.el };
            }
        }
    }
    return null;
}

/** Every visible mesh the ray meets, nearest first. The one raycast both the
 *  Ask-AI pick and the pivot are built on. A caller that has already measured
 *  the canvas passes its rect in: pickAt runs on every pointer move and holds
 *  one, and measuring it again here would be a second layout read per hover. */
function rayHits(clientX: number, clientY: number, known?: DOMRect) {
    if (!state.camera || !_canvas || !_raycaster) return [];
    const rect = known ?? _canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return [];
    const ndc = {
        x:  ((clientX - rect.left) / rect.width) * 2 - 1,
        y: -((clientY - rect.top) / rect.height) * 2 + 1,
    };
    // `as unknown as Vector2` — three only reads `.x`/`.y` off `coords`;
    // the plain object literal is exactly what the JavaScript passed.
    _raycaster.setFromCamera(ndc as unknown as Vector2, state.camera);
    return _raycaster.intersectObjects(pickableMeshes(), false);
}

/**
 * Where the view should turn about for a press or double-click here: the
 * nearest point of solid geometry under the cursor. A rotation drag uses it
 * as its pivot (see camera.ts), a double-click to recentre the view.
 *
 * Deliberately wider than `pickAt`. The Ask-AI button only offers itself for
 * elements an author opted in (`prompt`) or that carry a label, which is the
 * right bar for "there is something to say about this" but the wrong one for
 * "turn the view about this" — on a dense scene most of what you would aim at
 * is neither. Anything the ray meets will do, and only when it meets nothing
 * does this fall back to the named-element path, which is what covers the
 * types a raycaster cannot hit: points, lines, curves, axes.
 */
function pivotPointAt(clientX: number, clientY: number): Vector3 | null {
    const hits = rayHits(clientX, clientY);
    // Built only once there is something to name, so a double-click on empty
    // space does not walk the whole registry on its way to the fallback.
    const map = hits.length ? buildMeshIdMap() : null;
    let hit: Vector3 | null = null;
    for (const h of hits) {
        const id = map!.get(h.object);
        // A mesh switched off in the legend is not there to be aimed at, even
        // though three.js still counts it visible.
        if (id && isHidden(id)) continue;
        hit = h.point.clone();
        break;
    }
    const near = nearestAnchorAt(clientX, clientY);
    if (!hit) return near ? near.world : null;
    // The ray can pass a point, line or axis marker — which it cannot hit —
    // and meet a surface behind it. A marker right under the pointer that is
    // nearer the camera than that surface is what was pressed.
    if (near && near.d <= PIVOT_MARKER_PX && state.camera) {
        const eye = state.camera.position;
        if (near.world.distanceTo(eye) < hit.distanceTo(eye)) return near.world;
    }
    return hit;
}

/**
 * The anchor of the element nearest a pixel (within PICK_PX), or of the label
 * under it — for elements a raycast cannot hit (points, lines, curves, axes).
 * Unlike pickAt's fallback this has no Ask-AI eligibility filter: an unlabelled
 * point with no `prompt` is still something to turn the view about.
 */
/** Screen-distance bias per tier of a candidate (see nearestAnchorAt). */
const PIVOT_TIER_PX = 3;
/** A marker this close to the press, and nearer the camera than the surface
 *  the ray met, is what was pressed (pivotPointAt). */
const PIVOT_MARKER_PX = 6;

/**
 * The anchor nearest a pixel (within PICK_PX) — for elements a raycast cannot
 * hit (points, lines, curves, axes) — with its screen distance.
 *
 * Every source contributes candidates and the closest one on screen wins. Each
 * carries a small bias by tier (point markers, then named content, anything
 * registered, line anchors and axes), so the order only settles near-ties: a
 * point 11 px away no longer beats an axis the pointer is directly on. A label
 * under the pointer stands for its element (a point's label means the point,
 * not the label position 0.2 above it) at half PICK_PX, so a marker right
 * under the pointer still beats a label that merely overlaps it.
 */
function nearestAnchorAt(clientX: number, clientY: number): { world: Vector3; d: number } | null {
    if (!state.camera || !_canvas) return null;
    const rect = _canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const localX = clientX - rect.left, localY = clientY - rect.top;
    let best: { world: Vector3; d: number } | null = null;
    let bestScore = Infinity;
    const offerAt = (world: Vector3 | null, d: number, tier: number) => {
        if (!world || d > PICK_PX) return;
        const score = d + tier * PIVOT_TIER_PX;
        if (score < bestScore) { bestScore = score; best = { world, d }; }
    };
    const offer = (world: Vector3 | null, tier: number) => {
        if (!world) return;
        const p = projectToScreen(world, rect);
        if (p) offerAt(world, Math.hypot(p.x - localX, p.y - localY), tier);
    };

    const lh = labelHitTest(clientX, clientY);
    if (lh && !isHidden(lh.id)) {
        const reg = state.elementRegistry[lh.id];
        const own = ((reg?.tracker || {}) as { pointNodes?: { pivotPoints?: number[][] }[] }).pointNodes;
        const pt = own && own.length === 1 && own[0]!.pivotPoints && own[0]!.pivotPoints.length === 1
            ? own[0]!.pivotPoints[0]! : null;
        offerAt(pt ? new THREE.Vector3(...dataToWorld(pt as Vec3)) : worldAnchor(lh.id, reg), PICK_PX / 2, 0);
    }

    let ray: import('three').Ray | null = null;
    if (_raycaster) {
        _raycaster.setFromCamera({ x: (localX / rect.width) * 2 - 1, y: -(localY / rect.height) * 2 + 1 } as unknown as Vector2, state.camera);
        ray = _raycaster.ray.clone();
    }
    // Hiding an element (a step's remove, the legend) hides its tracker's
    // MathBox group, not each node — so a node's own `visible` says nothing.
    // Only elements with an id can be hidden, and their tracker lists exactly
    // which entries are theirs: collect those and skip them. (Id-less elements
    // are only ever removed, which takes their entries out of the lists.)
    const hiddenEntries = new Set<unknown>();
    for (const [id, reg] of Object.entries(state.elementRegistry)) {
        if (!isHidden(id)) continue;
        const t = (reg.tracker || {}) as Record<string, unknown>;
        for (const key of ['pointNodes', 'lineNodes', 'axisLineNodes', 'vectorLineNodes']) {
            const list = t[key];
            if (Array.isArray(list)) for (const e of list) hiddenEntries.add(e);
        }
    }
    const nodeShown = (entry: { node?: unknown } | null | undefined) => {
        if (!entry || hiddenEntries.has(entry)) return false;
        try { return (entry.node as { get(k: string): unknown }).get('visible') !== false; } catch { return true; }
    };

    // Tier 1 — point markers at their true positions (the registry's anchor
    // for a labelled point is its label, offset from the point).
    for (const e of state.pointNodes) {
        if (!e.pivotPoints || !nodeShown(e)) continue;
        for (const pt of e.pivotPoints) offer(new THREE.Vector3(...dataToWorld(pt as Vec3)), 1);
    }
    // Tiers 2 and 3 — named content, then anything registered and visible.
    for (const [id, reg] of Object.entries(state.elementRegistry)) {
        if (isHidden(id)) continue;
        offer(worldAnchor(id, reg), isPickable(id) ? 2 : 3);
    }
    // Tier 4 — the scene-wide line and axis entries, which exist for every
    // line and axis, with an id or not. Lines by their anchor (live for an
    // animated line); an axis at the point closest to the pointer's ray, in 3D.
    for (const e of [...state.lineNodes, ...state.vectorLineNodes]) {
        if (!nodeShown(e)) continue;
        let pos: unknown = e.anchorDataPos;
        if (!pos && typeof e.anchorDataPosFn === 'function') {
            try { pos = (e.anchorDataPosFn as () => unknown)(); } catch { pos = null; }
        }
        if (Array.isArray(pos) && pos.length === 3 && pos.every((c) => typeof c === 'number' && Number.isFinite(c))) {
            offer(new THREE.Vector3(...dataToWorld(pos as Vec3)), 4);
        }
    }
    for (const e of state.axisLineNodes) {
        if (!e.pivotSegment || !ray || !nodeShown(e)) continue;
        const A = new THREE.Vector3(...dataToWorld(e.pivotSegment[0] as Vec3));
        const B = new THREE.Vector3(...dataToWorld(e.pivotSegment[1] as Vec3));
        offer(new THREE.Vector3(...closestOnSegmentToRay(
            ray.origin.toArray(), ray.direction.toArray(), A.toArray(), B.toArray())), 4);
    }
    return best;
}

/** Resolve the element under a client-space point: raycast first, then fall back
 *  to the nearest projected anchor within PICK_PX. Returns `{ id, point }` (point
 *  = the world hit location for a raycast hit, so the button can appear right
 *  where the user hovered rather than at a possibly-distant label; null for a
 *  screen-anchor fallback) or null if nothing is under the cursor. */
function pickAt(clientX: number, clientY: number): PickHit | null {
    if (!state.camera || !_canvas) return null;
    const rect = _canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;

    // 1) Hovering the label/text itself (labels sit visually on top) → anchor the
    //    button on that label.
    const lh = labelHitTest(clientX, clientY);
    if (lh) return { id: lh.id, point: null, labelEl: lh.el };

    // 2) Raycast the real meshes (true geometry + occlusion ordering).
    const hits = rayHits(clientX, clientY, rect);
    if (hits.length) {
        const map = buildMeshIdMap();
        for (const h of hits) {
            const id = map.get(h.object);
            if (id && isPickable(id)) return { id, point: h.point.clone(), labelEl: null };
        }
    }

    // 3) Fallback: nearest projected anchor (covers points, lines, curves, axes).
    let best: string | null = null, bestD = PICK_PX;
    for (const [id, reg] of Object.entries(state.elementRegistry)) {
        if (!isPickable(id)) continue;
        const anchor = worldAnchor(id, reg);
        if (!anchor) continue;
        const p = projectToScreen(anchor, rect);
        if (!p) continue;
        const d = Math.hypot(p.x - localX, p.y - localY);
        if (d < bestD) { bestD = d; best = id; }
    }
    return best ? { id: best, point: null, labelEl: null } : null;
}

// ----- the floating button -----

function ensureBtn(): HTMLButtonElement {
    if (_btn) return _btn;
    const btn = makeAiAskButton(
        'ai-ask-btn object-ai-btn',
        'Ask AI about this object',
        () => buildObjectAskMessage(_hoveredId),
    );
    btn.style.position = 'fixed';
    btn.style.margin = '0';         // .ai-ask-btn carries a 5px inline margin — kill it
    btn.style.opacity = '0';
    btn.style.pointerEvents = 'none';
    btn.style.zIndex = '950';
    btn.addEventListener('mouseenter', () => {
        if (_hideTimer) { clearTimeout(_hideTimer); _hideTimer = null; }
    });
    btn.addEventListener('mouseleave', () => hideBtn());
    document.body.appendChild(btn);
    _btn = btn;
    return btn;
}

/** Place the button next to where the user actually hovered on the object — the
 *  raycast hit point (`_hoverPoint`) — so it stays snug to the geometry even when
 *  the object's label is offset far away (e.g. a vector whose "Orion" tag sits
 *  across the view). Falls back to the object's own anchor (label/point) for
 *  screen-anchor picks that have no hit point. Returns false if not visible. */
function positionBtn(id: string, rect: DOMRect): boolean {
    const reg = state.elementRegistry[id];
    if (!reg || isHidden(id)) return false;
    // Hovering the label → pin to its top-right corner.
    if (_hoverLabelEl) {
        const br = _hoverLabelEl.getBoundingClientRect();
        if (br.width || br.height) {
            const btn = ensureBtn();
            btn.style.left = (br.right - 6) + 'px';
            btn.style.top = (br.top - 16) + 'px';
            return true;
        }
    }
    const world = _hoverPoint || worldAnchor(id, reg);
    const p = world && projectToScreen(world, rect);
    if (!p) return false;
    const btn = ensureBtn();
    let left = rect.left + p.x + 10;   // just up-and-right of the hover point
    let top = rect.top + p.y - 26;
    // A hit on the geometry can land the button inside the object's own
    // caption, where it reads as a glyph lost in the text; lift it clear.
    const t = reg.tracker as PickerTracker | undefined;
    for (const lbl of (t && t.labels) || []) {
        if (!lbl.el || lbl.visible === false || lbl.forceHidden) continue;
        const lr = lbl.el.getBoundingClientRect();
        if (!lr.width && !lr.height) continue;
        if (left + BTN_PX > lr.left && left < lr.right && top + BTN_PX > lr.top && top < lr.bottom) {
            top = lr.top - BTN_PX - 3;
            break;
        }
    }
    btn.style.left = left + 'px';
    btn.style.top = top + 'px';
    return true;
}

const codeRefExpressions = new WeakMap<CodeRef, Map<string, CompiledExpr>>();
function objectCodeTarget(id: string) {
    const ref = state.elementRegistry[id]?.codeRef;
    return resolveCodeRef((state.lessonSpec as LessonFormat | null)?.codeFiles ?? [], ref, expression => {
        // A compiled expression is reusable; its value is evaluated against current sliders each time.
        if (!ref) return undefined;
        let compiled = codeRefExpressions.get(ref);
        if (!compiled) { compiled = new Map(); codeRefExpressions.set(ref, compiled); }
        if (!compiled.has(expression)) compiled.set(expression, compileExpr(expression));
        return evalExpr(compiled.get(expression)!, 0); // inserted above
    });
}
function syncCodeButton(id: string) {
    const target = objectCodeTarget(id);
    if (!target) { if (_codeBtn) _codeBtn.style.display = 'none'; return; }
    if (!_codeBtn) {
        const button = document.createElement('button');
        button.className = 'ai-ask-btn object-code-btn';
        button.textContent = '</>';
        Object.assign(button.style, {position:'fixed',margin:'0',zIndex:'950',width:'28px',fontSize:'11px',opacity:'1',color:'var(--text-color)',borderRadius:'5px'});
        button.addEventListener('mouseenter', () => {
            if (_hideTimer) { clearTimeout(_hideTimer); _hideTimer = null; }
        });
        button.addEventListener('mouseleave', hideBtn);
        button.addEventListener('click', () => {
            const target = _hoveredId && objectCodeTarget(_hoveredId);
            if (target) window.dispatchEvent(new CustomEvent('algebench:opencode', {detail:{fileId:target.file.id,line:target.line,from:pointOf(button)}}));
        });
        document.body.appendChild(button);
        _codeBtn = button;
    }
    _codeBtn.style.display = 'inline-flex';
    _codeBtn.title = 'Open ' + target.file.path + ':' + target.line;
    _codeBtn.setAttribute('aria-label', _codeBtn.title);
    // The AI button is created before positioning either affordance.
    _codeBtn.style.left = (parseFloat(_btn!.style.left) + BTN_PX + 5) + 'px';
    _codeBtn.style.top = _btn!.style.top;
}

function showBtnFor(hit: PickHit) {
    if (!_canvas) return;
    const id = hit.id;
    // Anchor the button ONCE, when the hovered object first changes — then hold it
    // still while the cursor keeps moving within the same object, so the user can
    // travel to the button and click it instead of chasing a moving target.
    // (retrack still re-projects this fixed anchor for camera/animation motion.)
    if (id !== _hoveredId) {
        _hoverPoint = hit.point || null;
        _hoverLabelEl = hit.labelEl || null;
    }
    const rect = _canvas.getBoundingClientRect();
    if (!positionBtn(id, rect)) { hideBtn(); return; }
    const btn = ensureBtn();
    if (_hideTimer) { clearTimeout(_hideTimer); _hideTimer = null; }
    _hoveredId = id;
    btn.style.opacity = '1';
    btn.style.pointerEvents = 'auto';
    syncCodeButton(id);
    startTrack();
}

// Keep the shown button glued to its object as the camera or objects move under a
// STATIONARY cursor (follow-cam, expr-driven camera, autoplay, animations) — a
// pointermove-only update would leave it at a stale screen position pointing at
// the wrong place. Cheap: one projection per frame, no re-pick; self-stops when
// the button hides or the object leaves the view.
function retrack() {
    _trackRaf = null;
    if (!_btn || _btn.style.opacity === '0' || !_hoveredId) return;
    // `!` — _btn only exists once setupObjectPicker has assigned _canvas.
    const rect = _canvas!.getBoundingClientRect();
    if (!positionBtn(_hoveredId, rect)) { hideBtn(); return; }  // object gone → let it fade out
    syncCodeButton(_hoveredId);
    _trackRaf = requestAnimationFrame(retrack);
}

function startTrack() {
    if (_trackRaf == null) _trackRaf = requestAnimationFrame(retrack);
}

function hideBtn() {
    if (!_btn) return;
    if (_hideTimer) { clearTimeout(_hideTimer); _hideTimer = null; }
    const btn = _btn;
    _hideTimer = setTimeout(() => {
        if (_codeBtn) _codeBtn.style.display = 'none';
        btn.style.opacity = '0';
        btn.style.pointerEvents = 'none';
        _hoveredId = null;
        _hoverPoint = null;
        _hoverLabelEl = null;
    }, HIDE_DELAY);
}

/** Hide the button right away (no grace delay) — used while dragging/orbiting so
 *  it never lingers over the scene mid-gesture. */
function hideBtnNow() {
    if (_hideTimer) { clearTimeout(_hideTimer); _hideTimer = null; }
    if (!_btn) return;
    if (_codeBtn) _codeBtn.style.display = 'none';
    _btn.style.opacity = '0';
    _btn.style.pointerEvents = 'none';
    _hoveredId = null;
    _hoverPoint = null;
    _hoverLabelEl = null;
}

// ----- camera-relative view description (Option B) -----

function viewportLabel(ndc: { x: number; y: number }): string {
    const col = ndc.x < -0.33 ? 'left' : ndc.x > 0.33 ? 'right' : 'center';
    const row = ndc.y > 0.33 ? 'upper' : ndc.y < -0.33 ? 'lower' : 'middle';
    if (row === 'middle' && col === 'center') return 'the center of the frame';
    if (col === 'center') return `the ${row} middle`;
    if (row === 'middle') return `the ${col} side`;
    return `the ${row}-${col}`;
}

/** Clean text for a live label entry: the raw dynamic string if the renderer kept
 *  one (`_lastDynamicText`), else the DOM text with each KaTeX span collapsed back
 *  to its `$…$` source (plain textContent triples the math and reads as garbage). */
function liveLabelText(lbl: PickerLabel | null | undefined): string | null {
    if (!lbl) return null;
    if (lbl._lastDynamicText) return String(lbl._lastDynamicText).trim() || null;
    if (!lbl.el) return null;
    const clone = lbl.el.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('.katex').forEach(k => {
        const ann = k.querySelector('annotation[encoding="application/x-tex"]');
        // `!` — a KaTeX <annotation> always carries its TeX source as text.
        k.replaceWith(ann ? `$${ann.textContent!.trim()}$` : (k.textContent || ''));
    });
    return (clone.textContent || '').trim().replace(/\s+/g, ' ') || null;
}

function elementName(id: string | null, reg: PickerReg | undefined): string | null {
    // Prefer the author's raw static label (may be KaTeX TeX, which the AI reads
    // fine). Otherwise resolve the live rendered label (covers labelExpr/textExpr).
    if (reg && reg.label) return reg.label;
    const t = reg && (reg.tracker as PickerTracker);
    if (t && t.labels && t.labels.length) {
        const name = liveLabelText(t.labels[0]);
        if (name) return name;
    }
    if (id && !id.startsWith('__auto_')) return id;
    return (reg && reg.type) || id;
}

/** Approximate on-screen extent (px) of an element's meshes, or null. */
function screenExtentPx(reg: PickerReg | undefined, rect: DOMRect): { w: number; h: number } | null {
    const t = ((reg && reg.tracker) || {}) as PickerTracker;
    const meshes: Object3D[] = [];
    for (const e of (t.arrowMeshes || [])) if (e && e.mesh) meshes.push(e.mesh);
    for (const m of (t.planeMeshes || [])) if (m) meshes.push(m);
    if (!meshes.length) return null;
    const box = new THREE.Box3();
    for (const m of meshes) box.expandByObject(m);
    if (box.isEmpty()) return null;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, anyFront = false;
    const c = box.min, d = box.max;
    for (let i = 0; i < 8; i++) {
        const corner = new THREE.Vector3(
            (i & 1) ? d.x : c.x, (i & 2) ? d.y : c.y, (i & 4) ? d.z : c.z);
        const p = projectToScreen(corner, rect);
        if (!p) continue;
        anyFront = true;
        minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    }
    if (!anyFront) return null;
    return { w: maxX - minX, h: maxY - minY };
}

function sizeWord(extent: { w: number; h: number } | null, rect: DOMRect): string | null {
    if (!extent) return null;
    const frac = Math.max(extent.w, extent.h) / Math.min(rect.width, rect.height);
    if (frac > 0.6) return 'large — it fills much of the view';
    if (frac > 0.25) return 'medium-sized in the view';
    return 'small in the view';
}

/** What (if anything) occludes `anchor` along the camera ray. Returns null (not
 *  occluded), `{ name }` for a resolved element, or `{ generic: true }` when a
 *  closer mesh can't be mapped back to an element id (still a real occluder). */
function occluderOf(id: string, anchor: Vector3): Occluder | null {
    // `!` — only reached from buildViewContext, i.e. with a live scene camera.
    const origin = state.camera!.position;
    const dir = anchor.clone().sub(origin).normalize();
    // `!` — setupObjectPicker created the raycaster before any pick can happen.
    _raycaster!.set(origin, dir);
    const hits = _raycaster!.intersectObjects(pickableMeshes(), false);  // sorted nearest-first
    if (!hits.length) return null;
    const map = buildMeshIdMap();
    const distToAnchor = origin.distanceTo(anchor);
    for (const h of hits) {
        if (h.distance >= distToAnchor - 0.05) break;      // reached the object's depth, nothing closer
        const hid = map.get(h.object);
        if (hid === id) return null;                       // our own geometry is hit first → visible
        if (hid && isHidden(hid)) continue;                // ignore hidden elements
        return hid ? { name: elementName(hid, state.elementRegistry[hid]) } : { generic: true };
    }
    return null;
}

/** Snapshot every visible element's viewport geometry (for the target + layout). */
function collectVisible(rect: DOMRect): VisibleEntry[] {
    const out: VisibleEntry[] = [];
    for (const [id, reg] of Object.entries(state.elementRegistry)) {
        if (isHidden(id)) continue;
        const anchor = worldAnchor(id, reg);
        if (!anchor) continue;
        const p = projectToScreen(anchor, rect);
        out.push({
            id, reg, anchor,
            name: elementName(id, reg),
            type: reg.type || 'object',
            screen: p,                                     // null if behind camera
            // `!` — same live-camera invariant as projectToScreen above.
            depth: state.camera!.position.distanceTo(anchor),
        });
    }
    out.sort((a, b) => a.depth - b.depth);                  // nearest first
    return out;
}

function depthPhrase(rank: number, total: number): string | null {
    if (total <= 1) return null;
    if (rank === 0) return 'nearest the camera';
    if (rank === total - 1) return 'the farthest object from the camera';
    return `at mid-depth (${rank + 1} of ${total} front-to-back)`;
}

/** The deterministic, camera-relative context block for the clicked object —
 *  attached to the author's prompt so the model knows what is actually on screen. */
function buildViewContext(id: string, reg: PickerReg): string {
    if (!_canvas) return '';
    const rect = _canvas.getBoundingClientRect();
    const visible = collectVisible(rect);
    const idx = visible.findIndex(v => v.id === id);
    const me = idx >= 0 ? visible[idx] : null;
    const name = elementName(id, reg);
    const type = reg.type || 'object';

    const lines: string[] = [];
    lines.push('[Context — I clicked this object in the 3D view. From my current camera view:]');

    const facts = [`the object "${name}" (type \`${type}\`)`];
    if (me && me.screen) {
        facts.push(`appears at ${viewportLabel(me.screen.ndc)}`);
        const xPct = Math.round((me.screen.ndc.x * 0.5 + 0.5) * 100);
        const yPct = Math.round((1 - (me.screen.ndc.y * 0.5 + 0.5)) * 100);
        facts.push(`~${xPct}% from the left and ~${yPct}% from the top`);
        if (!me.screen.onScreen) facts.push('currently off the visible frame');
    } else {
        facts.push('is currently behind the camera / not visible in this view');
    }
    const dp = me ? depthPhrase(idx, visible.length) : null;
    if (dp) facts.push(dp);
    const sw = sizeWord(screenExtentPx(reg, rect), rect);
    if (sw) facts.push(sw);
    if (me) {
        const occ = occluderOf(id, me.anchor);
        if (occ) facts.push(occ.generic ? 'partially behind another object' : `partially behind "${occ.name}"`);
    }
    lines.push('- ' + facts.join(', ') + '.');

    // Only objects actually within the current viewport — not behind the camera or
    // off-frame — so the list reflects what the user can really see right now.
    const others = visible
        .filter(v => v.id !== id && v.screen && v.screen.onScreen)
        .slice(0, MAX_NEIGHBORS);
    if (others.length) {
        lines.push('Other objects currently in view (nearest first):');
        for (const o of others) {
            // `!` — the filter above kept only entries with a non-null `screen`.
            lines.push(`- "${o.name}" (${o.type}) — ${viewportLabel(o.screen!.ndc)}`);
        }
    }
    lines.push('Ground your answer in what I am actually looking at from this viewpoint.');
    return lines.join('\n');
}

/** Default ask for a labeled object with no author `prompt` — generated at click
 *  time from the label, never written back to the scene JSON. */
function autoPromptFor(id: string | null, reg: PickerReg): string {
    const name = elementName(id, reg);
    return `Explain what ${name} represents here and how it relates to the other objects in this scene.`;
}

/** The question sent on click: the chat shows the object's name; the author's per-object `prompt` (else an
 *  auto-generated ask) and the camera-relative view context go to the tutor only. */
function buildObjectAskMessage(id: string | null): AiAsk {
    const reg = id && state.elementRegistry[id];
    if (!reg) return 'Explain this object in the 3D scene.';
    // `!`: `reg` is only truthy when `id` was, per the `&&` above.
    return shortAsk(elementName(id, reg) || 'this object', [(reg.prompt || '').trim() || autoPromptFor(id, reg), buildViewContext(id!, reg)]);
}

// ----- setup -----

function onPointerMove(e: PointerEvent) {
    if (isScrubbing()) return;   // a cell drag owns the pointer
    // Ignore moves while the user is orbiting/panning (a button is held) — hide
    // immediately so the button never lingers over the scene mid-drag.
    if (e.buttons !== 0) { hideBtnNow(); return; }
    _lastEvt = e;
    if (_rafPending) return;
    _rafPending = true;
    requestAnimationFrame(() => {
        _rafPending = false;
        const ev = _lastEvt;
        if (!ev) return;
        // A shown button is a target the user is travelling to. Crossing another
        // object's caption on the way would re-pick, and the button would jump
        // to that label's corner or hide -- so near the button, freeze the pick.
        // Only while the object it points at is still there: once it is removed
        // or hidden, fall through so the button can hide or retarget.
        if (_btn && _btn.style.opacity === '1' && _hoveredId && isPickable(_hoveredId)) {
            const br = _btn.getBoundingClientRect();
            if (ev.clientX >= br.left - GRACE_PX && ev.clientX <= br.right + GRACE_PX
                && ev.clientY >= br.top - GRACE_PX && ev.clientY <= br.bottom + GRACE_PX) {
                if (_hideTimer) { clearTimeout(_hideTimer); _hideTimer = null; }
                return;
            }
        }
        const hit = pickAt(ev.clientX, ev.clientY);
        if (hit) showBtnFor(hit);
        else hideBtn();
        hoverTensorCell(ev);
    });
}

export function setupObjectPicker() {
    if (!state.renderer || !state.renderer.domElement) return;
    _canvas = state.renderer.domElement;
    _raycaster = new THREE.Raycaster();
    // A rotation drag turns about whatever it presses on.
    setRotationPivotPicker(pivotPointAt);
    // A press on a bound lattice cell scrubs that cell instead of orbiting:
    // capture phase, so it runs before the camera controls' own listener and
    // can stop the event reaching them.
    _canvas.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        const hit = pickTensorCell(e.clientX, e.clientY);
        if (!hit) return;
        e.preventDefault();
        e.stopImmediatePropagation();   // also skips the hideBtnNow listener below, so:
        hideBtnNow();
        const x = e.clientX + 4, y = e.clientY + 6;
        showTensorCellPop(hit.bind, hit.row, hit.col, { left: x, top: y, right: x, bottom: y });
        _latticePop = true;
        beginCellScrub(hit.bind, hit.row, hit.col, e.clientX, e.pointerId, _canvas!);
    }, { capture: true });
    // Double-click an object to centre the view on it (the orbit target slides
    // there). Rotation no longer needs this: every drag turns about the point
    // it presses on (camera.ts). The point is where the ray actually met the
    // geometry, so double-clicking the far end of a long vector centres there
    // rather than at its anchor.
    _canvas.addEventListener('dblclick', (e) => {
        if (e.button !== 0) return;
        const point = pivotPointAt(e.clientX, e.clientY);
        if (!point) return;
        e.preventDefault();
        setOrbitPivot(point);
    });
    _canvas.addEventListener('pointermove', onPointerMove, { passive: true });
    _canvas.addEventListener('pointerleave', () => { hideBtn(); if (_latticePop) { _latticePop = false; scheduleTensorPopHide(); } }, { passive: true });
    // Hide the button immediately while dragging (orbit) so it doesn't linger.
    _canvas.addEventListener('pointerdown', () => hideBtnNow(), { passive: true });
}
