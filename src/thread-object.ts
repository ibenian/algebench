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
import { createThreadCard, detailsHeight, type CardLine, type ThreadCard } from './thread-card.js';
import { threadColor, NEUTRAL } from './thread-context.js';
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
    // Hidden by its box too, not only by forceHidden (which the label layer turns into opacity 0, written once): a
    // scene transition's fade sets every label's opacity back, and would bring back a badge that was never shown,
    // empty, at the scene's origin.
    const show = (on: boolean) => { label.forceHidden = !on;box.style.display = on ? '' : 'none'; };
    show(false);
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
        // An expand button stays with its title: it is not moved.
        if (atTitle) return;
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

    let atTitle = false;
    function anchor(): import('three').Vector3 | null {
        // Left of the object's first row of data, the same in every scene: the cells or nodes it exposes (an array's,
        // a map's, a list's, a graph's), never its title or indexes, which sit differently from object to object.
        const reg = state.elementRegistry?.[id];
        if (!reg || reg.hidden) return null;
        const tracker = reg.tracker as { planeMeshes?: import('three').Object3D[] };
        // A title drawn on the object's plane: the badge is its expand button, just before its first letter (the
        // drawn text, not the plane it is drawn on), and the thread context opens below the button.
        const title = tracker.planeMeshes?.flatMap(m => m.visible ? m.children : []).find(c => c.visible && c.userData?.arrayTitle);
        atTitle = false;
        if (title) {
            // The title's own geometry carried into the world: a world box would drift off it as the view turns.
            const g = (title as import('three').Mesh).geometry;
            g.computeBoundingBox();
            const b = g.boundingBox;
            if (b && !b.isEmpty()) {
                atTitle = true;
                // Drawn after the open card's panel (thread-card.ts): the title stays on top.
                title.renderOrder = 12;
                // Open, the title rises by the details' height, so the card (title and details) sits clear of the object.
                const lift = threadingOn(key, el.threading) ? detailsHeight(lineCount) : 0;
                const y = new THREE.Vector3(...dataToWorld([0, lift, 0])).y - new THREE.Vector3(...dataToWorld([0, 0, 0])).y;
                if (title.position.y !== y) { title.position.y = y;title.updateMatrixWorld(true); }
                const ink = Number(title.userData.inkWidth ?? 1), mid = (b.min.x + b.max.x) / 2;
                return title.localToWorld(new THREE.Vector3(mid - (b.max.x - b.min.x) * ink / 2, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2));
            }
        }
        const cells = tracker.planeMeshes?.find(m => m.visible && m.userData?.arrayCellTarget)?.userData.arrayCellTarget as ArrayCellTarget | undefined;
        const rows: { corners: number[][] }[] = [];
        for (let i = 0; cells && i < 1000; i++) { const at = cells.at(i);if (!at) break;rows.push(at); }
        if (rows.length) {
            // Level with the first cell (index 0: where the object starts, which does not move as cells come and go or
            // light up), clear of what sits on that row on the left (a title beside the cells) but not of a title above
            // them, however wide, nor of a lit cell's glow: the toggle stays against the object and never covers it.
            const ys = rows[0]!.corners.map(p => p[1]!);
            const row = new THREE.Vector3(...dataToWorld([Math.min(...rows.flatMap(r => r.corners.map(p => p[0]!))), (Math.min(...ys) + Math.max(...ys)) / 2, rows[0]!.corners[0]![2] ?? 0]));
            const lo = new THREE.Vector3(...dataToWorld([0, Math.min(...ys), 0])).y, hi = new THREE.Vector3(...dataToWorld([0, Math.max(...ys), 0])).y;
            const body = new THREE.Box3();
            // The cells themselves come from their positions (above), not their mesh, which a gliding node stretches;
            // what the mesh carries (its title, its indexes) counts where it shares the row, its decorations (a glow,
            // a popped cell's ghost) not.
            const add = (o: import('three').Object3D) => {
                if (!o.visible || o.userData?.decoration) return;
                const b = new THREE.Box3().setFromObject(o);
                if (!b.isEmpty() && b.max.y > Math.min(lo, hi) && b.min.y < Math.max(lo, hi)) body.union(b);
            };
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
    let card: ThreadCard | null = null, lineCount = 0, retries = 0;
    function update() {
        if (!label.el.isConnected) { if (!owned) animState.stopped = true;card?.dispose();card = null;return; }
        const now = threadingNow(id, sources);
        if (now) lineCount = cardLines(now.rels, now.guards).length;
        if (!now || !place()) { show(false);card?.update(null, [], false);return; }
        show(true);
        const on = threadingOn(key, el.threading);
        paintToggle(on);
        box.classList.toggle('on', on);
        // At a title the badge is only its expand button: the title stays as every title looks.
        box.classList.toggle('at-title', atTitle);
        if (atTitle) toggle.textContent = on ? '▾' : '▸';
        // At a title the object is a card in the scene, and the details grow it downwards; otherwise they open in
        // the badge.
        if (atTitle) {
            if (card?.gone) card = null;
            if (!card) {
                // The card lives while the element it was made for does: a later step may register a new element
                // under the same id, and the old card must not stay on.
                const reg = state.elementRegistry?.[id];
                card = createThreadCard(() => label.el.isConnected && state.elementRegistry?.[id] === reg, () => requestAnimationFrame(update), () => !label.forceHidden && label.el.isConnected && getComputedStyle(label.el).display !== 'none');
            }
            const body = bodyBox();
            card.update(body, cardLines(now.rels, now.guards), on);
            // Just after a step change the title may not be built yet: look again next frame (a few times at most).
            if (!body && retries++ < 30) requestAnimationFrame(update);
            if (body) retries = 0;
            inds.replaceChildren();
        } else {
            card?.dispose();card = null;
            if (on) showIndicators(inds, now.trace, now.rels, now.frame, now.guards, now.accesses, now.guarded);
            else inds.replaceChildren();
        }
        // While open, a wire from the badge to each lock guarding the object, where a graph in the scene draws that
        // lock as a node (a Resource Allocation Graph's ids are the sync ids): the badge and the lock read as one.
        // (Not from a title's card: its lines already name the lock, and the wire would cross them.)
        label.wireTargets = on && !atTitle ? now.guards.map(objectNodeById).filter((t): t is { object: string; index: number } => !!t) : [];
        label.wireTarget = label.wireTargets[0];
        if (label.wireTargets.length && !wired) { label.wirePinned = true;wireRowHover(box, label);wired = true; }
        label.boxW = null;label.boxH = null;
    }
    let wired = false;
    registerAnimExpr({ animState, exprStrings: [], _rebuildFn: update });
    /** The title's drawn letters in the world (its ink, not the wider plane they are drawn on): what the card wraps. */
    function bodyBox(): import('three').Box3 | null {
        const reg = state.elementRegistry?.[id];
        if (!reg || reg.hidden) return null;
        const title = (reg.tracker as { planeMeshes?: import('three').Object3D[] }).planeMeshes?.flatMap(m => m.visible ? m.children : []).find(c => c.visible && c.userData?.arrayTitle);
        const g = (title as import('three').Mesh | undefined)?.geometry;
        if (!title || !g) return null;
        g.computeBoundingBox();
        const b = g.boundingBox;
        if (!b || b.isEmpty()) return null;
        const ink = Number(title.userData.inkWidth ?? 1), mid = (b.min.x + b.max.x) / 2, half = (b.max.x - b.min.x) * ink / 2;
        // The plane is taller than its letters: the card hugs about the middle 70% of it.
        const cy = (b.min.y + b.max.y) / 2, hh = (b.max.y - b.min.y) * .35;
        return new THREE.Box3(new THREE.Vector3(mid - half, cy - hh, b.min.z), new THREE.Vector3(mid + half, cy + hh, b.max.z)).applyMatrix4(title.matrixWorld);
    }
    /** The details as the card's lines: who has acquired or waits for what guards the object, and what is free. */
    function cardLines(rels: readonly Relation[], guards: readonly string[]): CardLine[] {
        const lines: CardLine[] = rels.map(r => ({ thread: r.thread, icon: r.rel === 'acquired' ? '🔒' : '⛔',
            text: `${r.rel === 'acquired' ? 'acquired' : 'waiting for'} ${r.sync}${r.mode === 'read' ? ' (read)' : ''}`, color: threadColor(r.thread) }));
        for (const g of guards) if (!rels.some(r => r.sync === g)) lines.push({ thread: '', icon: '🔓', text: `${g} is free`, color: NEUTRAL });
        return lines;
    }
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
