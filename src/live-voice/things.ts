/**
 * Where something on screen is, by the name the live voice knows it by: an object of the scene, a caption, a label, or
 * any words that stand in the view. A closer look is then framed on that thing, not on a fixed part of the screen.
 */
import { state } from '/state.js';
import { fits, type Edges } from '/live-voice/zoom.js';
import type { Object3D } from 'three';

/** Below this a rectangle is a hidden stand-in (the text of an array's cells, for screen readers), not something seen. */
const SEEN_PX = 4;

interface Thing { score: number; /** Of several as good, the one that says little else. */ extra: number; edges: Edges }

const edgesOf = (r: DOMRect): Edges | null => r.width < SEEN_PX || r.height < SEEN_PX ? null : { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
const union = (all: (Edges | null)[]): Edges | null => all.reduce((a, b) => !a ? b : !b ? a :
    { left: Math.min(a.left, b.left), top: Math.min(a.top, b.top), right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom) }, null);

/** A mesh of the 3D scene as the camera sees it, on the page. */
function meshEdges(mesh: Object3D, screen: DOMRect): Edges | null {
    for (let o: Object3D | null = mesh; o; o = o.parent) if (!o.visible) return null;
    const box = new THREE.Box3().setFromObject(mesh);
    if (box.isEmpty() || !state.camera) return null;
    const xs: number[] = [], ys: number[] = [];
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
        const p = new THREE.Vector3(x, y, z).project(state.camera);
        if (p.z >= 1) return null;   // reaches behind the camera
        xs.push(screen.left + (p.x + 1) / 2 * screen.width);
        ys.push(screen.top + (1 - p.y) / 2 * screen.height);
    }
    return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
}

/** The scene's objects under their labels and ids, as get_status names them. Lines have no size of their own here, only their label's. */
function objects(name: string): Thing[] {
    const screen = state.renderer?.domElement.getBoundingClientRect();
    if (!screen?.width) return [];
    return Object.entries(state.elementRegistry).flatMap(([id, reg]) => {
        const score = reg && !reg.hidden && !state.legendToggledOff.has(id) ? Math.max(fits(name, id), fits(name, reg.label ?? '')) : 0;
        if (!score) return [];
        const t = (reg.tracker ?? {}) as { planeMeshes?: (Object3D | null)[]; arrowMeshes?: ({ mesh?: Object3D | null } | null)[]; labels?: { el: HTMLElement }[] };
        const edges = union([
            ...[...t.planeMeshes ?? [], ...(t.arrowMeshes ?? []).map(a => a?.mesh)].map(m => m ? meshEdges(m, screen) : null),
            ...(t.labels ?? []).map(l => shown(l.el) ? edgesOf(l.el.getBoundingClientRect()) : null),
        ]);
        return edges ? [{ score, extra: (reg.label || id).length, edges }] : [];
    });
}

const shown = (e: Element) => e.checkVisibility({ checkVisibilityCSS: true, opacityProperty: true });

/** Elements of the view by their words, or by what they are called (`#step-caption`: "caption"). */
function elements(name: string, view: Element): Thing[] {
    const out: Thing[] = [];
    const visit = (e: Element): boolean => {
        if (!shown(e)) return false;
        let inside = false;
        for (const c of e.children) if (visit(c)) inside = true;
        const text = e.textContent ?? '', called = Math.max(fits(name, e.id), fits(name, e.getAttribute('aria-label') ?? ''));
        // Words belong to the smallest block that holds them all: a whole caption or line, not one bold word of it.
        const words = inside || getComputedStyle(e).display === 'inline' ? 0 : fits(name, text);
        const edges = called || words ? edgesOf(e.getBoundingClientRect()) : null;
        if (edges) out.push({ score: Math.max(called, words), extra: words >= called ? text.trim().length : e.id.length, edges });
        return inside || (!!words && !!edges);
    };
    for (const c of view.children) visit(c);
    return out;
}

/** The names a closer look can be given now. */
function names(): string[] {
    return Object.entries(state.elementRegistry).filter(([, r]) => r && !r.hidden).map(([id, r]) => r.label || id).slice(0, 20);
}

/** Where `name` is, on the page. */
export function findThing(name: string, view: Element): Edges {
    const all = [...view.id === 'viewport' ? objects(name) : [], ...elements(name, view)];
    const best = all.sort((a, b) => b.score - a.score || a.extra - b.extra)[0];
    if (!best) throw new Error(`Nothing called "${name}" is in view. Name some words that stand there, or an area instead. Objects here: ${names().join('; ') || 'none'}.`);
    return best.edges;
}
