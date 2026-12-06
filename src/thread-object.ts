/**
 * Threading on scene objects: which sync objects guard an object, and who has acquired them or waits for them now.
 *
 * Derived from the run's trace alone (thread-trace.ts): a sync object's `protects` names variables (trace columns) or
 * element ids; an object is guarded by it when its id is named, or when its expressions read a named column of the
 * trace (`dataTable('trace', frame, 'counter')`). Whether an object can show threading at all is fixed for the scene
 * (any sync object anywhere in its runs protects what it shows), so its toggle never comes and goes between frames.
 *
 * Two presentations, one indicator (thread-indicator.ts): a Vars/Labels row's Threading column (labels.ts), and for
 * every other object (array, map, list, grid, graph, text …) a compact badge over the object with its own toggle.
 * Both start off unless the element says `threading: true`; the learner's toggle overrides it. Visualization only.
 */

import { activeThreads, sceneThreadTraces, threadingOn, setThreadingOn } from './thread-context.js';
import { accessesAt, columnsRead, guardRelations, guardsOf, protectedNames, sharedNames, type Access, type Relation, type ThreadTrace } from './thread-trace.js';
import { showIndicators } from './thread-indicator.js';
import { addLabel3D, type Label3D } from './labels.js';
import { objectWorldCorners, objectWorldAnchor, objectNodeById } from './object-anchor.js';
import { wireRowHover } from './label-wire.js';
import { dataToWorld, worldToData } from './coords.js';
import { registerAnimExpr } from './sliders.js';
import { state } from './state.js';
import type { Element } from './types/lesson.js';
import type { ArrayCellTarget } from './objects/array.js';

/** Every expression string of an element, nested ones (connectTo targets, per-node bindings) included. */
export function exprSources(el: unknown, depth = 0): string[] {
    if (!el || typeof el !== 'object' || depth > 3) return [];
    const out: string[] = [];
    for (const [k, v] of Object.entries(el as Record<string, unknown>)) {
        if (/Expr$/.test(k) && typeof v === 'string') out.push(v);
        else if (/Expr$/.test(k) && Array.isArray(v)) out.push(...v.filter((s): s is string => typeof s === 'string'));
        else if (v && typeof v === 'object') out.push(...exprSources(v, depth + 1));
    }
    return out;
}

/** The names an object answers to in a trace: its id, and the columns of `table` its expressions read. */
function refsIn(id: string | undefined, sources: readonly string[], table: string): string[] {
    return [...new Set([...(id ? [id] : []), ...sources.flatMap(s => columnsRead(s, table))])];
}

/** Whether a run threads a name: a sync object protects it, or two or more threads read or write it. */
const threaded = (trace: ThreadTrace, name: string) => protectedNames(trace).has(name) || sharedNames(trace).has(name);

/** Whether an object can show threading in this scene: one of its runs guards or shares what it shows. */
export function canShowThreading(id: string | undefined, sources: readonly string[]): boolean {
    return sceneThreadTraces().some(({ table, trace }) => refsIn(id, sources, table).some(r => threaded(trace, r)));
}

export interface ThreadingNow { trace: ThreadTrace; frame: number; rels: Relation[]; guards: string[]; accesses: Access[]; guarded: boolean }

/** What guards an object at the frame playing now (who has acquired it, who waits) and each thread's latest access to
 *  it; null when the run playing neither guards nor shares it. */
export function threadingNow(id: string | undefined, sources: readonly string[]): ThreadingNow | null {
    const a = activeThreads();
    if (!a) return null;
    const refs = refsIn(id, sources, a.table);
    if (!refs.some(r => threaded(a.trace, r))) return null;
    const guarded = refs.some(r => protectedNames(a.trace).has(r));
    return { trace: a.trace, frame: a.frame, rels: guardRelations(a.trace, a.frame, refs), guards: guardsOf(a.trace, a.frame, refs),
        accesses: guarded ? [] : accessesAt(a.trace, a.frame, refs), guarded };
}


const SKIP = new Set(['expression_label', 'step_marker', 'axis', 'skybox']);
/** Where the learner dragged each badge, from its place beside the object (by scene and element id). */
const offsets = new Map<string, { x: number; y: number; z: number }>();

/** The world point under a pointer, on the object's own plane (the flat z = at.z the objects lie in), so a dragged
 *  badge stays in that plane and turns with the object instead of floating in front of it. Seen edge-on, where that
 *  plane gives no stable point, the camera-facing plane through `at`. */
function worldUnder(clientX: number, clientY: number, at: import('three').Vector3): import('three').Vector3 | null {
    const camera = state.camera, canvas = state.renderer?.domElement;
    if (!camera || !canvas) return null;
    const r = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -(((clientY - r.top) / r.height) * 2 - 1));
    const ray = new THREE.Raycaster();ray.setFromCamera(ndc, camera);
    if (Math.abs(ray.ray.direction.z) > 0.2) {
        const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -at.z), new THREE.Vector3());
        if (hit) return hit;
    }
    const p = new THREE.Vector3(ndc.x, ndc.y, at.clone().project(camera).z).unproject(camera);
    p.z = at.z;
    return p;
}

/**
 * A threading badge beside an object (not a Vars label: those have a column): a small toggle and, while on, the
 * indicators of what guards it. Made only when the object can show threading in this scene; placed against the left
 * of the object's body and updated whenever the run moves.
 */
export function attachThreading(el: Element, result: unknown): void {
    if (SKIP.has(el.type) || !el.id) return;
    const sources = exprSources(el);
    if (!canShowThreading(el.id, sources)) return;
    const id = el.id;
    const key = `${state.currentSceneIndex}:${id}`;
    const owned = (result as { _animState?: { stopped: boolean } } | null | undefined)?._animState;
    const animState = owned ?? { stopped: false };
    const label: Label3D = addLabel3D('', [0, 0, 0], undefined, { cssClass: 'label-3d thread-object-label' });
    const box = document.createElement('div');box.className = 'thread-object';
    const toggle = document.createElement('button');toggle.type = 'button';toggle.className = 'thread-object-toggle';
    const inds = document.createElement('span');inds.className = 'thread-object-inds';
    box.append(toggle, inds);label.el.replaceChildren(box);
    label.forceHidden = true;
    const paintToggle = (on: boolean) => {
        toggle.textContent = on ? '🧵 Threads' : '🧵';
        toggle.setAttribute('aria-pressed', String(on));
        toggle.title = (on ? 'Hide threading: who has acquired what guards this object, who waits' : 'Show threading: who has acquired what guards this object, who waits') + ' · drag to move';
    };
    // Movable like a Vars box: drag it (from the toggle or the badge) and it keeps that offset from its object, in the
    // world, for the session, so it stays on the object as the object and the camera move. A drag is not a toggle click.
    let dragged = false;
    box.addEventListener('pointerdown', e => {
        if (e.button !== 0 || (e.target as HTMLElement).closest('.expression-wire-toggle')) return;
        e.stopPropagation();e.preventDefault();
        const from = offsets.get(key) ?? { x: 0, y: 0, z: 0 };
        const base = anchor();
        const origin = base && worldUnder(e.clientX, e.clientY, base);
        const controls = state.controls, wasEnabled = controls?.enabled;
        if (controls) controls.enabled = false;
        dragged = false;
        const move = (m: PointerEvent) => {
            if (m.pointerId !== e.pointerId || !base || !origin) return;
            if (!dragged && Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 4) return;
            dragged = true;box.classList.add('dragging');
            const now = worldUnder(m.clientX, m.clientY, base);
            if (!now) return;
            offsets.set(key, { x: from.x + now.x - origin.x, y: from.y + now.y - origin.y, z: from.z + now.z - origin.z });
            place();
        };
        const end = (u: PointerEvent) => {
            if (u.pointerId !== e.pointerId) return;
            window.removeEventListener('pointermove', move, true);window.removeEventListener('pointerup', end, true);window.removeEventListener('pointercancel', end, true);
            box.classList.remove('dragging');
            if (controls && wasEnabled !== undefined) controls.enabled = wasEnabled;
        };
        window.addEventListener('pointermove', move, true);window.addEventListener('pointerup', end, true);window.addEventListener('pointercancel', end, true);
    });
    toggle.addEventListener('click', e => {
        e.stopPropagation();
        if (dragged) { dragged = false;return; }
        setThreadingOn(key, !threadingOn(key, el.threading));update();
    });

    function anchor(): import('three').Vector3 | null {
        // Left of the object's first row of data, the same in every scene: the cells or nodes it exposes (an array's,
        // a map's, a list's, a graph's), never its title or indexes, which sit differently from object to object.
        const reg = state.elementRegistry?.[id];
        if (!reg || reg.hidden) return null;
        const tracker = reg.tracker as { planeMeshes?: import('three').Object3D[] };
        const cells = tracker.planeMeshes?.find(m => m.visible && m.userData?.arrayCellTarget)?.userData.arrayCellTarget as ArrayCellTarget | undefined;
        const rows: { corners: number[][] }[] = [];
        for (let i = 0; cells && i < 1000; i++) { const at = cells.at(i);if (!at) break;rows.push(at); }
        if (rows.length) {
            // Level with the first cell (index 0: where the object starts, which does not move as cells come and go or
            // light up), clear of the whole body on the left (a title beside the cells included) but not of a lit
            // cell's glow, so the toggle is fixed to the object from step to step and never covers it.
            const ys = rows[0]!.corners.map(p => p[1]!);
            const row = new THREE.Vector3(...dataToWorld([Math.min(...rows.flatMap(r => r.corners.map(p => p[0]!))), (Math.min(...ys) + Math.max(...ys)) / 2, rows[0]!.corners[0]![2] ?? 0]));
            const body = new THREE.Box3();
            // The cells themselves come from their positions (above), not their mesh, which a gliding node stretches;
            // what the mesh carries (its title, its indexes) counts, its decorations (a glow, a popped cell's ghost) not.
            const add = (o: import('three').Object3D) => { if (o.visible && !o.userData?.decoration) body.expandByObject(o); };
            for (const mesh of tracker.planeMeshes ?? []) {
                if (!mesh.visible || mesh.userData?.decoration) continue;
                if (mesh.userData?.arrayCellTarget) mesh.children.forEach(add);else add(mesh);
            }
            return new THREE.Vector3(body.isEmpty() ? row.x : Math.min(row.x, body.min.x), row.y, row.z);
        }
        // No cells (a text, a shape): left of its body, centred on its top part.
        const box = new THREE.Box3();
        let topBox: import('three').Box3 | null = null;
        for (const mesh of tracker.planeMeshes ?? []) {
            if (!mesh.visible) continue;
            const b = new THREE.Box3().setFromObject(mesh);
            box.union(b);
            if (!topBox || b.max.y > topBox.max.y) topBox = b;
        }
        if (!box.isEmpty() && topBox) {
            return new THREE.Vector3(box.min.x, (topBox.min.y + topBox.max.y) / 2, (box.min.z + box.max.z) / 2);
        }
        const corners = objectWorldCorners(id);
        if (corners.length) {
            return new THREE.Vector3(Math.min(...corners.map(c => c.x)), Math.max(...corners.map(c => c.y)), corners[0]!.z);
        }
        const at = objectWorldAnchor(id);
        return at ? new THREE.Vector3(at.x, at.y, at.z) : null;
    }
    /** Beside the object, moved by the learner's drag: an offset in the world, so the badge keeps its place on the
     *  object as the camera turns, like a dragged Vars label. */
    function place() {
        const at = anchor();
        if (!at) return false;
        const d = offsets.get(key);
        label.dataPos = worldToData([at.x + (d?.x ?? 0), at.y + (d?.y ?? 0), at.z + (d?.z ?? 0)]) as number[];
        return true;
    }
    function update() {
        if (!label.el.isConnected) { if (!owned) animState.stopped = true;return; }
        const now = threadingNow(id, sources);
        if (!now || !place()) { label.forceHidden = true;return; }
        label.forceHidden = false;
        const on = threadingOn(key, el.threading);
        paintToggle(on);
        box.classList.toggle('on', on);
        if (on) showIndicators(inds, now.trace, now.rels, now.frame, now.guards, now.accesses, now.guarded);
        else inds.replaceChildren();
        // While open, a wire from the badge to each lock guarding the object, where a graph in the scene draws that
        // lock as a node (a Resource Allocation Graph's ids are the sync ids): the badge and the lock read as one.
        label.wireTargets = on ? now.guards.map(objectNodeById).filter((t): t is { object: string; index: number } => !!t) : [];
        label.wireTarget = label.wireTargets[0];
        if (label.wireTargets.length && !wired) { label.wirePinned = true;wireRowHover(box, label);wired = true; }
        label.boxW = null;label.boxH = null;
    }
    let wired = false;
    registerAnimExpr({ animState, exprStrings: [], _rebuildFn: update });
    // The object's bounds exist once it is registered (after this render returns).
    requestAnimationFrame(update);
}

/** A Vars label's measure (its size for the layout) includes the Threading column while the column is shown. */
export function markThreadedMeasure(label: Label3D): void {
    const a = label.annotation, t = a?.threading;
    if (!a || !t) return;
    const on = t.active && threadingOn(t.key, t.initial);
    if (a.measure.classList.contains('annotation-measure-threaded') !== on) {
        a.measure.classList.toggle('annotation-measure-threaded', on);a.scale = null;
    }
}
