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
import { objectWorldCorners, objectWorldAnchor } from './object-anchor.js';
import { dataToWorld, worldToData } from './coords.js';
import { registerAnimExpr } from './sliders.js';
import { state } from './state.js';
import type { Element } from './types/lesson.js';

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

/**
 * A threading badge over an object (not a Vars label: those have a column): a small toggle and, while on, the
 * indicators of what guards it. Made only when the object can show threading in this scene; positioned at the top of
 * the object's bounds and updated whenever the run moves.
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
        toggle.title = on ? 'Hide threading: who has acquired what guards this object, who waits' : 'Show threading: who has acquired what guards this object, who waits';
    };
    toggle.addEventListener('pointerdown', e => e.stopPropagation());
    toggle.addEventListener('click', e => { e.stopPropagation();setThreadingOn(key, !threadingOn(key, el.threading));update(); });

    function place() {
        // Above the object's top-left corner, its title included (a title plane, or a title label), so it covers neither.
        const reg = state.elementRegistry?.[id];
        if (!reg || reg.hidden) return false;
        const tracker = reg.tracker as { planeMeshes?: import('three').Object3D[]; labels?: Label3D[] };
        const box = new THREE.Box3();
        for (const mesh of tracker.planeMeshes ?? []) if (mesh.visible) box.expandByObject(mesh);
        if (!box.isEmpty()) {
            for (const l of tracker.labels ?? []) if (l !== label && !l.forceHidden && l.el.isConnected && l.el.style.display !== 'none') box.expandByPoint(new THREE.Vector3(...dataToWorld(l.dataPos as [number, number, number])));
            label.dataPos = worldToData([box.min.x, box.max.y, (box.min.z + box.max.z) / 2]) as number[];
            return true;
        }
        const corners = objectWorldCorners(id);
        if (corners.length) {
            label.dataPos = worldToData([Math.min(...corners.map(c => c.x)), Math.max(...corners.map(c => c.y)), corners[0]!.z]) as number[];
            return true;
        }
        const at = objectWorldAnchor(id);
        if (!at) return false;
        label.dataPos = worldToData([at.x, at.y, at.z]) as number[];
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
        label.boxW = null;label.boxH = null;
    }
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
