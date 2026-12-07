/**
 * A title's card: a panel drawn in the scene behind an object's plane title (and its expand button), which grows
 * down to hold the object's thread details when the learner expands it. Title and details read as one card that
 * tilts and zooms with the scene, instead of a screen box floating beside the object (thread-object.ts).
 */
import { createArrayPlaneText, type ArrayPlaneText } from './objects/array-plane-text.js';
import { dataToWorld, worldToData } from './coords.js';
import { state } from './state.js';

/** One line of details, in columns: the thread, an icon, and what it does (in the thread's colour). */
export interface CardLine { thread: string; icon: string; text: string; color: string }

const PAD = .12, LINE = .24, GAP = .08, CHAR = .62, BUTTON = .42, ICON = .34, SEP = .1;

/** How far the details reach below the title (data units): an open card lifts its title by this, so the details
 *  fill the space the title had and the card stays clear of the object. */
export function detailsHeight(lines: number): number { return lines ? GAP + lines * LINE + (lines - 1) * .04 + PAD : 0; }

export interface ThreadCard { update(body: import('three').Box3 | null, lines: readonly CardLine[], open: boolean): void; dispose(): void; readonly gone: boolean }

/** `alive` says whether the card's object is still in the scene: the card is added to the scene itself, not to the
 *  object, so a step change that removes the object would otherwise leave the card behind. `shown` says whether its
 *  badge is on screen now: a step that reuses the object hides the old step's badge, and its card must hide with it. */
export function createThreadCard(alive: () => boolean, onGone?: () => void, shown: () => boolean = () => true): ThreadCard {
    const scene = state.three?.scene;
    const fill = new THREE.MeshBasicMaterial({ color: '#1c2633', transparent: true, opacity: .96, depthWrite: false, side: THREE.DoubleSide });
    const edge = new THREE.LineBasicMaterial({ color: '#3b4b5e', transparent: true, opacity: .9 });
    const panel = new THREE.Mesh(new THREE.BufferGeometry(), fill);
    const outline = new THREE.LineLoop(new THREE.BufferGeometry(), edge);
    // Drawn after the object (a dropdown over its cells), its text after the panel.
    panel.renderOrder = 10;outline.renderOrder = 10;
    // The card's meshes in one group, so it can hide as a whole when its badge does.
    const group = new THREE.Group();
    group.add(panel, outline);
    // A mesh with nothing to draw that is never culled: its check runs every frame, whatever the card shows.
    const watch = new THREE.Mesh(new THREE.BufferGeometry(), fill);
    watch.frustumCulled = false;
    scene?.add(group, watch);
    let shapeKey = '', gone = false;
    watch.onBeforeRender = () => {
        if (gone) return;
        // Once the object is gone, hide everything now and free it after this frame.
        if (!alive()) {
            gone = true;group.visible = false;
            requestAnimationFrame(() => { card.dispose();onGone?.(); });
            return;
        }
        group.visible = shown();
    };

    /** A rounded rectangle in data space, drawn in the world (the panel and its edge). */
    function shape(x0: number, y0: number, x1: number, y1: number, z: number) {
        const key = [x0, y0, x1, y1, z].map(v => v.toFixed(3)).join(':');
        if (key === shapeKey) return;
        shapeKey = key;
        const r = Math.min(.18, (x1 - x0) / 4, (y1 - y0) / 4), ring: number[][] = [];
        const arc = (cx: number, cy: number, from: number) => { for (let k = 0; k <= 6; k++) { const a = from + (k / 6) * Math.PI / 2;ring.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
        arc(x1 - r, y1 - r, 0);arc(x0 + r, y1 - r, Math.PI / 2);arc(x0 + r, y0 + r, Math.PI);arc(x1 - r, y0 + r, 3 * Math.PI / 2);
        const pts = ring.map(([x, y]) => dataToWorld([x!, y!, z]));
        const c = dataToWorld([(x0 + x1) / 2, (y0 + y1) / 2, z]);
        const tris: number[] = [];
        pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]!;tris.push(...c, ...p, ...q); });
        panel.geometry.dispose();panel.geometry = new THREE.BufferGeometry();
        panel.geometry.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3));
        outline.geometry.dispose();outline.geometry = new THREE.BufferGeometry();
        outline.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3));
    }

    /** Each line is three planes (thread, icon, text), so the thread ids and the icons line up in fixed columns. */
    type Row = { key: string; parts: ArrayPlaneText[]; widths: number[] };
    let rows: Row[] = [];
    const plane = (text: string, width: number, color: string) => {
        const made = createArrayPlaneText(width, LINE, color, { align: 'left' });
        made.mesh.renderOrder = 11;
        group.add(made.mesh);
        made.mesh.userData.cardText = text;
        return made;
    };
    function setLines(lines: readonly CardLine[], idWidth: number) {
        while (rows.length > lines.length) rows.pop()!.parts.forEach(p => p.dispose());
        lines.forEach((l, i) => {
            const key = [l.thread, l.icon, l.text, l.color, idWidth].join('|');
            if (rows[i]?.key === key) return;
            rows[i]?.parts.forEach(p => p.dispose());
            const textW = Math.max(1, [...l.text].length) * LINE * CHAR;
            rows[i] = { key, widths: [idWidth, ICON, textW], parts: [plane(l.thread, idWidth, l.color), plane(l.icon, ICON, l.color), plane(l.text, textW, l.color)] };
        });
    }

    const card: ThreadCard = {
        get gone() { return gone; },
        update(body, lines, open) {
            // Collapsed, the title looks as every title does: no panel. Open, the panel holds the title and its details.
            const show = !!body && !body.isEmpty() && open;
            panel.visible = outline.visible = show;
            if (!show) { rows.forEach(r => r.parts.forEach(p => { p.mesh.visible = false; }));return; }
            // The title's box in data space (its plane is flat in z): the card wraps it and the button before it, and
            // below it the details, from the button's left edge.
            const lo = worldToData([body.min.x, body.min.y, body.min.z]) as number[], hi = worldToData([body.max.x, body.max.y, body.max.z]) as number[];
            const x0 = Math.min(lo[0]!, hi[0]!) - BUTTON - PAD, x1 = Math.max(lo[0]!, hi[0]!) + PAD, top = Math.max(lo[1]!, hi[1]!) + PAD;
            // On the title's own plane (just behind its letters): the open card lifts the title clear of the object,
            // so the card and the title read as one flat piece.
            const z = Math.min(lo[2]!, hi[2]!) - .005;
            const shown = open ? lines : [];
            const idWidth = Math.max(1, ...shown.map(l => l.thread.length)) * LINE * CHAR;
            setLines(shown, idWidth);
            let y = Math.min(lo[1]!, hi[1]!) - GAP;
            let right = x1;
            rows.forEach((r, i) => {
                y -= LINE + (i ? .04 : 0);
                let x = x0 + PAD;
                r.parts.forEach((p, k) => {
                    const w = r.widths[k]!;
                    p.mesh.visible = true;
                    p.set(String(p.mesh.userData.cardText), [x + w / 2, y + LINE / 2, z + .005]);
                    x += w + SEP;
                });
                right = Math.max(right, x + PAD);
            });
            shape(x0, (shown.length ? y : Math.min(lo[1]!, hi[1]!)) - PAD, right, top, z);
        },
        dispose() {
            gone = true;
            rows.forEach(r => r.parts.forEach(p => p.dispose()));rows = [];
            group.removeFromParent();watch.removeFromParent();watch.geometry.dispose();
            panel.geometry.dispose();outline.geometry.dispose();fill.dispose();edge.dispose();
        },
    };
    return card;
}
