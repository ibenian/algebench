/**
 * AI presenter: with the presenter switch on (chat toolbar), a question typed in the chat is answered as a
 * walk-through of the view, the way a person at the front of the room would answer it with a laser pointer. The
 * scene_present expert gets the view (the lesson, what is on screen, the run's execution states) and every target
 * the pointer can reach, and answers with beats: move the run to a state (the pointer drags the slider there), point
 * at or circle a target, and say a sentence or two. The beats play here: a red pointer glides over the view, follows
 * its target as the camera moves, and the words appear in the chat as they are spoken.
 *
 * Refs the expert may use, all resolved here to a place on screen:
 *   <id>          an element of the scene (its bounds, or its label);
 *   <id>[<i>]     cell i of an array, entry i of a dict, node i of a graph; <id>[i:j] a run of them, <id>[i,j,k]
 *                 a few; for a tensor, numpy style: <id>[r, c], <id>[r, :], <id>[:, c], <id>[r0:r1, c0:c1];
 *   row:<id>      an expression label's row in the variables panel;
 *   caption       the step caption;  slider  the execution slider;
 *   code:<n>      line n of the code executing now (code:<a>-<b> lines a to b), in the Code panel, which is brought
 *                 into view and scrolled to it before the pointer goes there; `part` the words in it.
 *
 * With participants invited (participants.ts), the expert writes their lines too: a beat's `speaker` names the
 * participant who says it (empty: the presenter), and it is spoken in that participant's character, voice and
 * delivery mode, its line tagged with its name in the chat.
 */
import { state } from '/state.js';
import { lessonId } from '/lesson-id.js';
import { ExpertError, invokeExpert } from '/expert-client.js';
import { compileExpr, evalExpr } from '/expr.js';
import { setSliderValue } from '/sliders.js';
import { navigateTo } from '/scene-loader.js';
import { dataToWorld } from '/coords.js';
import { focusNow, registerFocusItems } from '/focus-camera.js';
import { boxOfPoints, type Box, type FocusItem, type Vec3 } from '/focus-frame.js';
import { cellIndices, tensorBlock, tensorRows, about, short, MAX_CELLS } from '/presenter-refs.js';
import { objectCellAnchor, objectChartMarks, objectTensorRegion, objectWorldCorners, objectWorldAnchor, objectLabelElement, objectLabelRow } from '/object-anchor.js';
import { keyDelay } from '/code-assist-play.js';
import { makeAiAskButton } from '/labels.js';
import { labelAskMessage } from '/annotation-layout.js';
import { LINKS, SHAPES, edgePoint, hullAround, layoutDrawing, shapeStroke, smoothPath, type DrawSpec, type Drawing, type Laid, type Point, type Rect } from '/drawing-layout.js';
import type { Vector3 } from 'three';
import type { Element as LessonElement, Scene } from '/types/lesson.js';
import { markGeometry, ringRadii } from '/ink-marks.js';
import { NO_FILE, codeForPresenter, codeView, illustrationsForPresenter, markAnimationLines, revealCodeLines, shownCodePath, presentCodeSetting, revealStructure, shownStructurePath, structureForPresenter, structureFullscreen } from '/code-panel.js';
import { structureRect, structureTargets } from '/structure/ask.js';
import { onScreen, seenWithin, visibleRect } from '/on-screen.js';
import { strokeMotion } from '/hand-motion.js';
import { cardPointing, createHand, takeLaser } from '/laser.js';
import { ANIM_CODE_EVENT, animationPlaceNow, openAnimationOverlay, placeInView, playAnimation, requestAnimation, structureSummary, type AnimationOverlay, type AnimCodeDetail } from '/structure/animation-present.js';
import type { Plan } from '/structure/animation.js';
export { presentCodeSetting };
/** The Code panel has code a walk-through can point at (a file open, running or not). */
export const presenterHasCode = (): boolean => !!codeForPresenter();
import type { MarkShape } from '/ink-marks.js';
import { fadeLetters, rushLetters } from '/letter-fade.js';
import { esc, mathHtml, strayMath } from '/presenter-math.js';
import { attributed, forExpert, liveContext, participants, presenterStyleNow, soloOn, speakerOf, speakerTag, voiceOf, withLead, type Participant } from '/participants.js';
import type { Katex } from '/presenter-math.js';

interface Beat { say: string;
    /** Its heading in a list of the beats. */
    title?: string; target: string; part?: string; mark: 'point' | 'circle' | 'underline' | 'check' | 'cross' | 'bracket'; frame: number; write?: string; write_near?: string; write_side?: NoteSide | 'free' | ''; erase?: boolean; arrow_to?: string; arrow_from?: string; arrow_kind?: 'arrow' | 'line' | 'both'; spotlight?: boolean;
    slider?: string; slider_to?: number | null; board?: string[]; erase_notes?: string[]; erase_draw?: string[]; together?: string[]; color?: string; draw?: Drawing | null;
    /** Animation Presentation: what an animation plays at this beat (structure/animation-present.ts); empty for none. */
    animate?: string;
    /** That animation, asked for as the beats arrive (so it is ready by its beat) and kept for a replay. */
    _anim?: Promise<{plan: Plan | null; reason?: string}>;
    /** Who says it: an invited participant's id; empty or absent, the presenter. */
    speaker?: string }
interface Target { ref: string; about: string }
/** Whether a walk-through points at the code: not at all, with the view, or the code alone. */
export type CodeMode = 'off' | 'with' | 'only';
/** The most lines of a file listed for the presenter; a longer file lists those round the running line. */
const MAX_CODE_LINES = 160;

const PREF_KEY = 'algebench-presenter';

// ── What can be pointed at ──

const sceneNow = (): Scene | undefined => state.lessonSpec?.scenes?.[state.currentSceneIndex] as Scene | undefined;

/** The lesson JSON of a live element: the scene's own, else added by a step up to the one on screen. */
function elementSpec(id: string): LessonElement | undefined {
    const scene = sceneNow();
    const own = (scene?.elements ?? []) as LessonElement[];
    const added = (scene?.steps ?? []).slice(0, state.currentStepIndex + 1).flatMap(s => ((s as {add?: LessonElement[]}).add ?? []));
    return [...own, ...added].reverse().find(e => (e as {id?: string}).id === id);
}

/** Everything the pointer can reach now, each with what it is (an array's cells with their values). */
export function presentTargets(): Target[] {
    const out: Target[] = [];
    for (const [id, reg] of Object.entries(state.elementRegistry)) {
        if (!reg || reg.hidden || state.legendToggledOff.has(id)) continue;
        const spec = elementSpec(id) as (LessonElement & {label?: string; title?: string; valueExpr?: string; keyExpr?: string}) | undefined;
        const name = reg.label ?? spec?.label ?? spec?.title ?? '';
        const type = reg.type ?? (spec as {type?: string} | undefined)?.type ?? 'object';
        const tensor = objectTensorRegion(id);
        if (tensor) {
            // Asked before the arrays: its cells have anchors too (for wires), but by one running number. They are many, so
            // they are named by row and column, numpy style, rather than listed.
            out.push({ref: id, about: about(`tensor${name ? ` "${short(name)}"` : ''}, ${tensor.rows} rows x ${tensor.cols} columns: after its ref, point at a cell `
                + '[r, c], a row [r, :], a column [:, c] or a block [r0:r1, c0:c1] (0-based, ends excluded)')},
                ...tensorRows(id, tensor.shown?.(), tensor.rows, tensor.cols));
            continue;
        }
        if (objectCellAnchor(id, 0)) {
            // An array or dict: the whole, and each cell with its value (and key) as shown.
            const valueFn = spec?.valueExpr ? compileExpr(spec.valueExpr) : null, keyFn = spec?.keyExpr ? compileExpr(spec.keyExpr) : null;
            const cells: Target[] = [], graph = !!objectCellAnchor(id, 0)?.graph;
            for (let i = 0; i < MAX_CELLS && objectCellAnchor(id, i); i++) {
                let about = `${spec?.keyExpr ? 'entry' : graph ? 'node' : 'cell'} ${i} of ${name || id}`;
                try {
                    const value = valueFn ? evalExpr(valueFn, 0, {overrideScope: {idx: i}}) : undefined;
                    const key = keyFn ? evalExpr(keyFn, 0, {overrideScope: {idx: i}}) : undefined;
                    if (keyFn) about += `: key ${short(key)} -> ${short(value)}`;
                    else if (valueFn) about += `: ${short(value)}`;
                } catch { /* a value that doesn't evaluate: the cell is still there to point at */ }
                cells.push({ref: `${id}[${i}]`, about});
            }
            out.push({ref: id, about: `${type} ${name ? `"${name}"` : ''} with ${cells.length} ${spec?.keyExpr ? 'entries' : graph ? 'nodes' : 'cells'}`.replace(/\s+/g, ' ')}, ...cells);
            continue;
        }
        const marks = objectChartMarks(id);
        if (marks?.length) {
            // A chart: each bar and point it draws, by its place in that list.
            out.push({ref: id, about: `chart${name ? ` "${name}"` : ''} with ${marks.length} bars/points`},
                ...marks.slice(0, MAX_CELLS).map((m, i) => ({ref: `${id}[${i}]`, about: m.about})));
            continue;
        }
        const row = objectLabelRow(id);
        if (row) { out.push({ref: `row:${id}`, about: `variables panel row: ${row.textContent?.trim().slice(0, 120) ?? ''}`});continue; }
        if (objectWorldAnchor(id) || objectLabelElement(id))
            out.push({ref: id, about: `${type}${name ? ` "${name}"` : ''}${objectLabelElement(id)?.textContent ? `: ${objectLabelElement(id)!.textContent!.trim().slice(0, 80)}` : ''}`});
    }
    const caption = document.getElementById('step-caption');
    if (caption && !caption.classList.contains('hidden') && caption.offsetParent) out.push({ref: 'caption', about: `the step caption: ${caption.textContent?.trim().slice(0, 160) ?? ''}`});
    if (sliderInput()) out.push({ref: 'slider', about: 'the execution slider, which steps through the run'});
    // The scene's parameters: each slider on screen, with its value and range (the run's own slider is `slider`).
    const run = playbackSlider()?.id;
    for (const [id, sl] of Object.entries(state.sceneSliders)) {
        const s = sl as unknown as {kind?: string; value: number; min: number; max: number; step?: number; label?: string};
        if (id === run || s.kind === 'tensor' || !paramInput(id)) continue;
        out.push({ref: `slider:${id}`, about: `slider "${(s.label ?? id).replace(/\$/g, '')}" = ${s.value} (from ${s.min} to ${s.max}${s.step ? `, step ${s.step}` : ''})`});
    }
    return out.slice(0, 400);
}

// ── Where on screen ──

/** The run's slider: the scene's step playback, else the step's own slider. */
function playbackSlider(): {id: string; min: number; max: number; value: number} | null {
    const scene = sceneNow() as (Scene & {stepPlayback?: {slider: string}}) | undefined;
    const id = scene?.stepPlayback?.slider;
    const s = id ? state.sceneSliders[id] : undefined;
    if (!id || !s) return null;
    const sl = s as unknown as {value: number; min?: number; max?: number};
    return {id, min: sl.min ?? 0, max: sl.max ?? 0, value: Number(sl.value)};
}
/** A parameter slider's control, when it is on screen. */
function paramInput(id: string): HTMLInputElement | null {
    const el = document.querySelector<HTMLInputElement>(`input[data-slider-id="${CSS.escape(id)}"]`);
    return el && el.offsetParent ? el : null;
}
function sliderInput(): HTMLInputElement | null {
    const el = document.querySelector<HTMLInputElement>('#state-player input[type=range]');
    return el && el.offsetParent ? el : null;
}
/** Where the slider's thumb sits for frame `f`. */
function sliderPoint(f: number): {x: number; y: number} | null {
    const input = sliderInput(), s = playbackSlider();
    if (!input || !s) return null;
    const r = input.getBoundingClientRect(), t = s.max > s.min ? (f - s.min) / (s.max - s.min) : 0;
    const thumb = 14;   // the thumb's width: its centre runs from half a thumb in at each end
    return {x: r.left + thumb / 2 + t * (r.width - thumb), y: r.top + r.height / 2};
}

function project(world: {x: number; y: number; z: number; clone(): {project(c: unknown): {x: number; y: number; z: number}}}): {x: number; y: number} | null {
    if (!state.camera || !state.renderer) return null;
    const p = world.clone().project(state.camera);
    if (p.z < -1 || p.z >= 1) return null;
    const v = state.renderer.domElement.getBoundingClientRect();
    return {x: v.left + (p.x * .5 + .5) * v.width, y: v.top + (-p.y * .5 + .5) * v.height};
}
function rectOf(points: ({x: number; y: number} | null)[]): DOMRect | null {
    const ok = points.filter((p): p is {x: number; y: number} => !!p);
    if (!ok.length) return null;
    const xs = ok.map(p => p.x), ys = ok.map(p => p.y);
    return new DOMRect(Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
}
const V3 = (p: number[]) => new THREE.Vector3(p[0] ?? 0, p[1] ?? 0, p[2] ?? 0);

/** A ref's place on screen, re-read each frame (the camera, the panels and the values move). */
/** In the world: the corners of a tensor's cell, row, column or block; or of an array's, dict's or graph's cells. */
function indexedCorners(id: string, index: string): Vector3[] | null {
    const tensor = objectTensorRegion(id);
    if (tensor) {
        const block = tensorBlock(index, tensor.rows, tensor.cols);
        return block ? tensor.corners(...block).map(c => V3(c)) : null;
    }
    const cells = cellIndices(index);
    if (!cells) return null;
    const marks = objectChartMarks(id);
    if (marks) return cells.every(i => marks[i]) ? cells.flatMap(i => marks[i]!.corners.map(c => V3(c))) : null;
    const points: Vector3[] = [];
    for (const i of cells) {
        const at = objectCellAnchor(id, i);
        if (!at) return null;
        points.push(...(at.corners.length ? at.corners.map(c => V3(dataToWorld(c as [number, number, number]))) : [V3(dataToWorld(at.position))]));
    }
    return points;
}
/** The same on screen, boxed together. */
function indexedRect(id: string, index: string): DOMRect | null {
    const corners = indexedCorners(id, index);
    return corners && rectOf(corners.map(c => project(c)));
}
const INDEXED = /^(.+?)\[([\d\s:,]+)\]$/;
/** Where a ref is in the scene, seen now or not; null for what isn't in it (code, a panel's row, a note, a drawing). */
function worldBox(ref: string): Box | null {
    if (!ref || !onViewRef(ref) || /^(note|draw|row):/.test(ref) || ref === 'caption' || objectLabelRow(ref)) return null;
    const indexed = INDEXED.exec(ref);
    let points = indexed ? indexedCorners(indexed[1]!, indexed[2]!) ?? [] : objectWorldCorners(ref);
    if (!points.length && !indexed) { const at = objectWorldAnchor(ref);if (at) points = [at]; }
    return boxOfPoints(points.map(p => [p.x, p.y, p.z] as Vec3));
}

/**
 * The box of what an element reads, without its buttons: a label row ends in small Ask-AI, code and wire buttons
 * that show on hover, and a mark round the whole row would sit off to their side.
 */
function inkRect(el: HTMLElement): DOMRect {
    const rs: DOMRect[] = [];
    for (const n of el.childNodes) {
        if (n.nodeType === Node.TEXT_NODE) {
            if (!n.textContent?.trim()) continue;
            const range = document.createRange();range.selectNodeContents(n);
            rs.push(range.getBoundingClientRect());
        } else if (n instanceof HTMLElement && !n.matches('button, .ai-ask-btn, .expression-wire-toggle') && n.offsetWidth) rs.push(n.getBoundingClientRect());
    }
    const shown = rs.filter(r => r.width && r.height);
    if (!shown.length) return el.getBoundingClientRect();
    const x0 = Math.min(...shown.map(r => r.left)), y0 = Math.min(...shown.map(r => r.top)), x1 = Math.max(...shown.map(r => r.right)), y1 = Math.max(...shown.map(r => r.bottom));
    return new DOMRect(x0, y0, x1 - x0, y1 - y0);
}
/** The lines a `code:` ref names: `n`, or `a-b`, and on one line the words after a colon (`14:dist[v]`). */
export function codeLines(spec: string): [number, number] | null {
    const m = CODE_SPEC.exec(spec.trim());
    if (!m) return null;
    const a = Number(m[1]), b = m[2] ? Number(m[2]) : a;
    return a >= 1 && b >= a && !(m[3] && b > a) ? [a, b] : null;
}
const CODE_SPEC = /^(\d+)(?:-(\d+))?(?::(.+))?$/;
/** The words a `code:<n>:<words>` ref names in its line; '' for a whole line. */
export const codeWords = (spec: string): string => CODE_SPEC.exec(spec.trim())?.[3]?.trim() ?? '';
/** Whether a ref is code: a line, lines, or words in one (`whole` for lines only). */
const isCode = (ref: string | undefined, whole = false) => !!ref?.startsWith('code:') && !!codeLines(ref.slice(5)) && (!whole || !codeWords(ref.slice(5)));
/** The file the walk-through playing (or last played) points into: its `code:` refs are lines of it. */
let codePath = '';
/**
 * Whether a ref (or any line of a multi-line one) is on the 3D view rather than the Code panel: everything but code
 * lines, the run's slider (it moves into the code's status line in fullscreen) and notes written beside the code.
 * What is drawn on or to the view is tagged `ai-on-view` and hidden while the code is fullscreen over the view.
 */
const onViewRef = (ref: string): boolean => ref.split('\n').some(x => !(x.startsWith('code:') || x.startsWith('struct:') || x === 'slider'
    || (x.startsWith('note:') && !noteByText.get(noteKey(x.slice(5)))?.classList.contains('ai-on-view'))));
type MarkRect = DOMRect & {onView?: boolean};
const tagged = (r: DOMRect, onView: boolean): MarkRect => Object.assign(r, {onView});
const codeFullscreen = () => document.body.classList.contains('code-fullscreen');
/** A line (or lines) of the Code panel as shown: the text's own box, or the words `part` (or the ref's own) within a
 *  single line. None while the panel shows another file, or is hidden or covered: the line isn't on screen. */
function codeRect(spec: string, part: string, atEdge = false): DOMRect | null {
    if (!codePath || shownCodePath() !== codePath) return null;
    const lines = codeLines(spec);
    part = codeWords(spec) || part;
    const body = document.querySelector<HTMLElement>('#dock-tab-code .code-source');
    if (!lines || !onScreen(body)) return null;
    const rs: DOMRect[] = [];
    for (let n = lines[0];n <= lines[1];n++) {
        const code = body.querySelector<HTMLElement>(`.code-line[data-line="${n}"] code`);
        if (!code?.offsetHeight) continue;
        const r = (lines[0] === lines[1] && part && textRect(code, part)) || inkRect(code);
        if (r.width && r.height) rs.push(r);
    }
    if (!rs.length) return null;
    // Within the panel's own scroll box: a line scrolled out of it is not on screen.
    const box = body.getBoundingClientRect();
    let y0 = Math.max(box.top, Math.min(...rs.map(r => r.top))), y1 = Math.min(box.bottom, Math.max(...rs.map(r => r.bottom)));
    if (y1 <= y0) {
        // Scrolled out: none, unless the edge it went past is wanted (an arrow's end points off that edge, toward it).
        if (!atEdge) return null;
        const above = Math.max(...rs.map(r => r.bottom)) <= box.top;
        y0 = above ? box.top : box.bottom - 2;y1 = y0 + 2;
    }
    // A long line runs on under the panel's edge: the part of it in view is what a mark or an arrow meets, so an
    // arrow ends where the line is cut off, not out past the panel where its hidden end would be.
    const left = box.left + body.clientLeft, right = left + body.clientWidth;
    const x0 = Math.min(Math.max(Math.min(...rs.map(r => r.left)), left), right - 1);
    const x1 = Math.max(Math.min(Math.max(...rs.map(r => r.right)), right), x0 + 1);
    const out = new DOMRect(x0, y0, x1 - x0, y1 - y0);
    // And only what the user sees of the panel: not under a box round it that cuts it off.
    return seenWithin(out, body) ?? (atEdge ? out : null);
}
/**
 * The mark a beat draws: several lines of code circled or underlined are bracketed instead, a curve down their left
 * from the first to the last (a ring round a block reads as a blob, a line under it as about its last line).
 */
function markFor(beat: Beat): Beat['mark'] {
    const lines = beat.target.startsWith('code:') && !beat.together?.length ? codeLines(beat.target.slice(5)) : null;
    return lines && lines[1] > lines[0] && (beat.mark === 'circle' || beat.mark === 'underline') ? 'bracket' : beat.mark;
}
/**
 * Code lines as a bracket marks them: from their line numbers' digits on, so the curve is drawn in the margin left
 * of the numbers, not over them.
 */
function gutterRect(ref: string): DOMRect | null {
    const at = resolveTarget(ref), lines = codeLines(ref.slice(5));
    const number = lines && document.querySelector(`#dock-tab-code .code-line[data-line="${lines[0]}"] .code-line-number`);
    if (!at || !number?.firstChild) return at;
    const range = document.createRange();range.selectNodeContents(number);
    const digits = range.getBoundingClientRect(), left = Math.min(at.left, digits.left - 2);
    return new DOMRect(left, at.top, at.right - left, at.height);
}
/** The code a beat points at, brought into view first: its target's lines, else the first code ref it uses. */
async function revealCodeFor(beat: Beat) {
    const refs = [beat.target, ...(beat.together ?? []), beat.arrow_from, beat.arrow_to, beat.write_near].filter((x): x is string => !!x?.startsWith('code:'));
    const spans = refs.map(x => codeLines(x.slice(5))).filter((x): x is [number, number] => !!x);
    if (!spans.length) return;
    // All of them when they fit together (a line and the one it jumps to), else the first.
    const from = Math.min(...spans.map(x => x[0])), to = Math.max(...spans.map(x => x[1]));
    if (!codePath) return;
    await (to - from <= 18 ? revealCodeLines(codePath, from, to) : revealCodeLines(codePath, spans[0]![0], spans[0]![1]));
}
/** A part of the Code panel's structure diagram as shown: none while its tab is hidden or the part is scrolled out. */
/**
 * A `struct:` ref's diagram and address: `struct:<address>` is in the lesson's own diagram, `struct:<id>/<address>`
 * in the generated illustration with that id (both on the Illustration tab, whose pane is `pane`).
 */
function structPiece(spec: string): {rendered: Parameters<typeof structureRect>[0]; address: string; pane: HTMLElement; box: HTMLElement} | null {
    const lesson = structureForPresenter(), slash = spec.indexOf('/');
    if (slash < 0) return lesson ? {rendered: lesson.rendered, address: spec, pane: lesson.host, box: lesson.host} : null;
    const ill = illustrationsForPresenter().find(x => x.id === spec.slice(0, slash));
    const pane = ill?.host.parentElement;
    return ill && pane ? {rendered: ill.rendered, address: spec.slice(slash + 1), pane, box: ill.host} : null;
}
function structRect(spec: string): DOMRect | null {
    const s = structPiece(spec);
    // Its tab not chosen, its panel closed, the part scrolled out of the pane: none.
    return s && onScreen(s.pane) ? seenWithin(structureRect(s.rendered, s.address), s.pane) : null;
}
/** The structure diagram a beat points at, brought into view first: its tab opened, and the part scrolled to. */
async function revealStructureFor(beat: Beat) {
    const refs = [beat.target, ...(beat.together ?? []), beat.arrow_from, beat.arrow_to, beat.write_near].filter((x): x is string => !!x?.startsWith('struct:'));
    if (!refs.length) return;
    if (revealStructure()) await new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)));
    const pieces = refs.map(x => structPiece(x.slice(7))).filter((x): x is NonNullable<ReturnType<typeof structPiece>> => !!x);
    const s = pieces[0];
    if (!s) return;
    const rs = pieces.map(p => structureRect(p.rendered, p.address)).filter((x): x is DOMRect => !!x);
    if (!rs.length) return;
    // All of them in view when they fit, else the first; scrolled smoothly, then a moment to settle.
    const box = s.pane.getBoundingClientRect();
    const top = Math.min(...rs.map(x => x.top)), bottom = Math.max(...rs.map(x => x.bottom)), left = Math.min(...rs.map(x => x.left)), right = Math.max(...rs.map(x => x.right));
    const fits = bottom - top <= box.height, first = rs[0]!;
    const [t, b] = fits ? [top, bottom] : [first.top, first.bottom];
    const [l, rr] = right - left <= box.width ? [left, right] : [first.left, first.right];
    const dy = t < box.top ? t - box.top - 12 : b > box.bottom ? b - box.bottom + 12 : 0;
    const dx = l < box.left ? l - box.left - 12 : rr > box.right ? rr - box.right + 12 : 0;
    if (!dx && !dy) return;
    s.pane.scrollBy({top: dy, left: dx, behavior: 'smooth'});
    await new Promise(res => window.setTimeout(res, 380));
}
/** A ref as an arrow's end: as resolveTarget, but a line of code scrolled out of the panel is the edge it went past,
 *  so the arrow keeps pointing that way while its other end follows its own line. */
function arrowEnd(ref: string): DOMRect | null {
    return ref.startsWith('code:') ? codeRect(ref.slice(5), '', true) : resolveTarget(ref);
}
export function resolveTarget(ref: string, part = ''): DOMRect | null {
    // Several marked as one (a beat's target with what it's `together` with, a line each): the box round all shown.
    if (ref.includes('\n')) {
        const rs = ref.split('\n').map(x => resolveTarget(x, '')).filter((x): x is DOMRect => !!x);
        if (!rs.length) return null;
        const x0 = Math.min(...rs.map(r => r.left)), y0 = Math.min(...rs.map(r => r.top)), x1 = Math.max(...rs.map(r => r.right)), y1 = Math.max(...rs.map(r => r.bottom));
        return new DOMRect(x0, y0, x1 - x0, y1 - y0);
    }
    if (ref.startsWith('note:')) return noteRect(ref.slice(5), part);
    if (ref.startsWith('code:')) return codeRect(ref.slice(5), part);
    if (ref.startsWith('struct:')) return structRect(ref.slice(7));
    if (ref.startsWith('draw:')) return drawnRect(ref.slice(5), part);
    // What is on the page is marked only while the user sees it (not on a closed panel, a folded section, scrolled out).
    if (ref === 'caption') return visibleRect(document.getElementById('step-caption'));
    if (ref === 'slider') return visibleRect(sliderInput());
    if (ref.startsWith('slider:')) { const i = paramInput(ref.slice(7));return visibleRect(i?.parentElement ?? i); }
    if (ref.startsWith('row:')) { const row = objectLabelRow(ref.slice(4));return row && onScreen(row) ? (part && textRect(row, part)) || inkRect(row) : null; }
    // What is in the 3D view, only while the view is seen (not under a full-screen Code panel), and the part of it in view.
    // The view is its canvas and what floats on it (labels, buttons): those are over the canvas, not hiding it.
    const in3d = (r: DOMRect | null) => seenWithin(r, document.getElementById('viewport') ?? state.renderer?.domElement);
    const indexed = INDEXED.exec(ref);
    if (indexed) return in3d(indexedRect(indexed[1]!, indexed[2]!));
    // A value shown as a row of a labels box: the row is where it is. Its 3D anchor is only where the box hangs, the
    // same for every row in it (and its bounds take in its wire), so it is asked first; `part` is the words in the row.
    const row = objectLabelRow(ref);
    if (row) return onScreen(row) ? (part && textRect(row, part)) || inkRect(row) : null;
    const corners = objectWorldCorners(ref);
    const box = corners.length ? rectOf(corners.map(c => project(c))) : null;
    if (box && box.width * box.height > 4) return in3d(box);
    const label = objectLabelElement(ref);
    if (label?.offsetParent) return visibleRect(label);
    const anchor = objectWorldAnchor(ref), p = anchor ? project(anchor) : null;
    return in3d(p ? new DOMRect(p.x - 6, p.y - 6, 12, 12) : box);
}

// ── The pointer ──

let pointer: HTMLElement | null = null, ring: SVGSVGElement | null = null;
const pos = {x: -100, y: -100};
function ensurePointer(): HTMLElement {
    if (pointer?.isConnected) return pointer;
    pointer = document.createElement('div');pointer.className = 'ai-pointer';pointer.setAttribute('aria-hidden', 'true');
    for (let k = 0; k < 6; k++) { const t = document.createElement('span');t.className = 'ai-pointer-trail';pointer.append(t); }
    const dot = document.createElement('span');dot.className = 'ai-pointer-dot';pointer.append(dot);
    ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg');ring.classList.add('ai-pointer-ring');ring.setAttribute('aria-hidden', 'true');
    document.body.append(pointer, ring);
    return pointer;
}
// The pointer hovers like a mouse: the element under it gets the events a mouse would give it, so everything that
// reacts to hovering (a label row's wire to its cell, a formula tooltip, an array's links) shows for what the
// presenter points at, as it would for the learner. Except over code and illustrations (NO_HOVER below).
let hovered: Element[] = [];
/** Where the pointer does not hover: the Code panel (code and illustrations) and diagram cards. */
const NO_HOVER = '#dock-tab-code, .sv-diagram-host, .nb-code-cell';
// While the learner presses a real button (dragging the view to rotate it), the pointer's made-up moves would be
// read as part of their drag, between their own moves, and spoil it: the pointer stops hovering until they let go.
let learnerPressing = false;
for (const [type, down] of [['pointerdown', true], ['pointerup', false], ['pointercancel', false]] as const)
    window.addEventListener(type, e => { if (e.isTrusted) learnerPressing = down; }, true);
const chain = (el: Element | null) => { const out: Element[] = [];for (let e = el;e;e = e.parentElement) out.push(e);return out; };
function fire(el: Element, type: string, x: number, y: number, bubbles: boolean) {
    const init = {bubbles, cancelable: true, clientX: x, clientY: y, view: window};
    // Its own pointer id: not the learner's mouse (id 1), so nothing tracking that pointer mistakes it for theirs.
    el.dispatchEvent(type.startsWith('pointer') ? new PointerEvent(type, {...init, pointerId: 9001, pointerType: 'mouse', isPrimary: false}) : new MouseEvent(type, init));
}
function hoverAt(x: number, y: number) {
    if (learnerPressing) return;
    // Not over the code or an illustration: their hover tips would cover the very lines and parts being pointed at.
    let under = document.elementFromPoint(x, y);
    if (under?.closest(NO_HOVER)) under = null;
    const now = chain(under), was = hovered;
    if (under !== was[0]) {
        if (was[0]) { fire(was[0], 'pointerout', x, y, true);fire(was[0], 'mouseout', x, y, true); }
        for (const el of was) if (!now.includes(el)) { fire(el, 'pointerleave', x, y, false);fire(el, 'mouseleave', x, y, false); }
        for (const el of [...now].reverse()) if (!was.includes(el)) { fire(el, 'pointerenter', x, y, false);fire(el, 'mouseenter', x, y, false); }
        if (under) { fire(under, 'pointerover', x, y, true);fire(under, 'mouseover', x, y, true); }
        hovered = now;
    }
    if (under) { fire(under, 'pointermove', x, y, true);fire(under, 'mousemove', x, y, true); }
}
/** The pointer has gone: whatever it hovered is left, as when a mouse moves away. */
function unhover() {
    const x = pos.x, y = pos.y;
    if (hovered[0]) { fire(hovered[0], 'pointerout', x, y, true);fire(hovered[0], 'mouseout', x, y, true); }
    for (const el of hovered) { fire(el, 'pointerleave', x, y, false);fire(el, 'mouseleave', x, y, false); }
    hovered = [];
}

const trail: {x: number; y: number}[] = [];
// While a mark is drawn and held on a target, what is hovered is the target, wherever the pen is: the end of a ring
// around a row of the Labels box lies over the row above it, and would light that one instead.
let hoverOn: {x: number; y: number} | null = null;
function paintPointer() {
    if (playing) hoverAt(hoverOn?.x ?? pos.x, hoverOn?.y ?? pos.y);
    const el = ensurePointer();
    el.style.transform = `translate(${pos.x}px, ${pos.y}px)`;
    trail.unshift({...pos});trail.length = Math.min(trail.length, 7);
    [...el.querySelectorAll<HTMLElement>('.ai-pointer-trail')].forEach((t, k) => {
        const p = trail[k + 1] ?? pos;
        t.style.transform = `translate(${p.x - pos.x}px, ${p.y - pos.y}px)`;
    });
}
/** The live voice's own presentation (below) catches up: strokes, typing and pauses take no time. */
let hurry = false;
const sleep = (ms: number) => hurry ? Promise.resolve() : new Promise<void>(res => window.setTimeout(res, ms));
class Stopped extends Error {}
let run = 0;
// Ends the wait for a walk-through still being fetched, when it is stopped before its first beat.
let stopFetch: (() => void) | null = null;
const alive = (r: number) => { if (r !== run) throw new Stopped(); };

/** Glide to (x, y): eased, quicker for short hops, as a hand moves. */
async function glide(x: number, y: number, r: number, ms?: number) {
    showPointer();
    const from = {...pos}, d = Math.hypot(x - from.x, y - from.y), dur = hurry ? 1 : ms ?? Math.min(900, 250 + d * .9);
    const t0 = performance.now();
    for (;;) {
        alive(r);
        const t = Math.min(1, (performance.now() - t0) / dur), e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        pos.x = from.x + (x - from.x) * e;pos.y = from.y + (y - from.y) * e;paintPointer();
        if (t >= 1) return;
        await new Promise(res => requestAnimationFrame(res));
    }
}

/** The next frame; a hidden tab has none, so not longer than a moment. */
const nextFrame = () => new Promise<void>(res => { requestAnimationFrame(() => res());window.setTimeout(res, 60); });
/**
 * Draw a stroke as a hand does: in from wherever the pointer is and along it in one motion (hand-motion.ts). `at` is
 * the stroke's point on the page at k (0 to 1), read afresh as it may move; `reveal` shows it up to k, and is first
 * called as the pointer gets there: until then the stroke stays hidden, as its round cap would show as a dot at its
 * start (style.css, `.tracing`). False when `live` ended it early.
 */
async function followStroke(at: (k: number) => Point | null, length: number, ms: number, reveal: (k: number) => void, r: number, live: () => boolean = () => true): Promise<boolean> {
    const start = at(0), ahead = at(Math.min(1, 6 / Math.max(6, length)));
    if (!start || !ahead) return true;
    if (hurry) { reveal(1);return true; }
    showPointer();
    const m = strokeMotion({...pos}, start, ahead, length, ms), t0 = performance.now();
    for (;;) {
        alive(r);
        if (!live()) return false;
        const t = performance.now() - t0, k = m.drawn(Math.min(1, Math.max(0, t - m.approachMs) / ms));
        const p = t < m.approachMs ? m.approach(t / m.approachMs) : at(k);
        if (t >= m.approachMs) reveal(k);
        if (p) { pos.x = p.x;pos.y = p.y;paintPointer(); }
        if (t >= m.approachMs + ms) return true;
        await nextFrame();
    }
}

let ringShape: MarkShape = 'circle';
/** Which mark is up: a new one (drawRing) ends the following of the one before. */
let ringRun = 0;
/**
 * Keep the mark (and those with it) on what it marks after its beat too, while it stays up: as the view or a scrolled
 * pane moves it, and hidden while it is scrolled out of sight.
 */
function followRings(ref: string, part: string, mark: Beat['mark']) {
    const mine = ringRun;
    const tick = () => {
        if (mine !== ringRun || !ring?.classList.contains('on')) return;
        const rects = markRects(ref, part, mark);
        // Hidden while what it marks isn't seen (its tab not chosen, its panel closed, scrolled out); back when it is.
        const off = !rects.length;
        for (const el of [ring, ...moreRings, ...markLinks]) el.classList.toggle('ai-off-screen', off);
        if (!off) fitRings(rects);
        requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
}
/** Put a mark on `rect` in the beat's ink, not drawn yet (traceMark draws it); none for no rect. */
function drawRing(rect: DOMRect | null, color = '', shape: MarkShape = 'circle') {
    ensurePointer();
    if (!ring) return;
    ringRun++;ring.classList.remove('ai-off-screen');
    for (const extra of [...moreRings, ...markLinks]) extra.remove();
    moreRings = [];markLinks = [];
    if (!rect) { ring.classList.remove('on', 'drawn');if (!spotlightBeat) hideSpotlight();return; }
    ringShape = shape;
    ring.setAttribute('class', `ai-pointer-ring ai-mark-${shape} ${inkClass(color)}`.trim());
    ring.innerHTML = markGeometry(rect, shape).strokes.map(() => '<path pathLength="1"/>').join('');
    fitRing(rect);
    ring.classList.add('on');
}
/** Fit the mark to `rect`: as the view zooms or pans, it keeps to its target (the stroke isn't redrawn). */
function fitRing(rect: DOMRect, el: SVGSVGElement | null = ring) {
    if (!el) return;
    const g = markGeometry(rect, ringShape);
    el.style.left = `${g.left}px`;el.style.top = `${g.top}px`;
    el.setAttribute('width', String(g.w));el.setAttribute('height', String(g.h));
    el.querySelectorAll('path').forEach((p, k) => p.setAttribute('d', g.strokes[k] ?? ''));
}
/** Marks on several things at once (a beat's `together`), one per cluster of them: the rings after the first. */
let moreRings: SVGSVGElement[] = [];
/** And for rings apart, the lines that join them, one from each ring to the next: what is marked belongs together. */
let markLinks: SVGSVGElement[] = [];
/** A slightly bowed line from ring `a`'s edge to ring `b`'s (each ring is its target's box, padded as markGeometry does). */
function linkGeometry(a: DOMRect, b: DOMRect): {left: number; top: number; w: number; h: number; d: string} {
    const ca = {x: a.left + a.width / 2, y: a.top + a.height / 2}, cb = {x: b.left + b.width / 2, y: b.top + b.height / 2};
    const ra = ringRadii(a), rb = ringRadii(b);
    const p = edgePoint('ellipse', ca.x, ca.y, ra.rx * 2, ra.ry * 2, cb, 3), q = edgePoint('ellipse', cb.x, cb.y, rb.rx * 2, rb.ry * 2, ca, 3);
    const dx = q.x - p.x, dy = q.y - p.y, m = {x: (p.x + q.x) / 2 - dy * .12, y: (p.y + q.y) / 2 + dx * .12};
    const left = Math.min(p.x, q.x, m.x) - 6, top = Math.min(p.y, q.y, m.y) - 6;
    const w = Math.max(p.x, q.x, m.x) - left + 6, h = Math.max(p.y, q.y, m.y) - top + 6;
    return {left, top, w, h, d: `M${p.x - left} ${p.y - top} Q${m.x - left} ${m.y - top} ${q.x - left} ${q.y - top}`};
}
function fitLink(el: SVGSVGElement, a: DOMRect, b: DOMRect) {
    const g = linkGeometry(a, b);
    el.style.left = `${g.left}px`;el.style.top = `${g.top}px`;
    el.setAttribute('width', String(g.w));el.setAttribute('height', String(g.h));
    el.querySelector('path')?.setAttribute('d', g.d);
}
/** Put marks on `rects`, one each, in the beat's ink: the first is the ring, the rest go alongside it. */
function drawRings(rects: MarkRect[], color: string, shape: MarkShape) {
    drawRing(rects[0] ?? null, color, shape);
    if (!ring) return;
    ring.classList.toggle('ai-on-view', !!rects[0]?.onView);
    if (spotlightBeat && rects.length) showSpotlight(rects, shape);
    for (const r of rects.slice(1)) {
        const el = ring.cloneNode(false) as SVGSVGElement;
        el.innerHTML = markGeometry(r, shape).strokes.map(() => '<path pathLength="1"/>').join('');
        ring.parentElement?.append(el);moreRings.push(el);
        el.classList.toggle('ai-on-view', !!r.onView);
        fitRing(r, el);
    }
    if (shape !== 'circle') return;
    for (let k = 1; k < rects.length; k++) {
        const el = ring.cloneNode(false) as SVGSVGElement;
        el.innerHTML = '<path pathLength="1"/>';
        ring.parentElement?.append(el);markLinks.push(el);
        el.classList.toggle('ai-on-view', !!(rects[k - 1]!.onView || rects[k]!.onView));
        fitLink(el, rects[k - 1]!, rects[k]!);
    }
}
function fitRings(rects: DOMRect[]) {
    if (rects[0]) fitRing(rects[0]);
    if (spot?.classList.contains('on')) fitSpotlight(rects);
    moreRings.forEach((el, k) => { if (rects[k + 1]) fitRing(rects[k + 1]!, el); });
    markLinks.forEach((el, k) => { if (rects[k] && rects[k + 1]) fitLink(el, rects[k]!, rects[k + 1]!); });
}
// ── Spotlight: on a busy view, the 3D view dims round what is marked, for the beat ──
/**
 * Whether this beat dims the view round its marks (the presenter's `spotlight`, for a crowded view). Set as the beat
 * starts, so the dimming of one beat carries on into the next that has it too: its hole moves on, not off and on.
 */
let spotlightBeat = false;
let spot: SVGSVGElement | null = null, spotShape: MarkShape = 'circle';
/** A hole in the dimming, in the view's space: a rounded box, an ellipse being one whose corners are round all the way. */
interface Hole { x: number; y: number; w: number; h: number; rx: number; ry: number }
/** What the holes show now, and where they are going: a move from `from` that began at `t0` (none when still). */
let spotHoles: Hole[] = [], spotRects: DOMRect[] = [], spotMove: {from: Hole[]; t0: number} | null = null;
const SPOT_MOVE_MS = 650;
function showSpotlight(rects: DOMRect[], shape: MarkShape) {
    if (!spot?.isConnected) {
        spot = document.createElementNS(SVG_NS, 'svg');spot.classList.add('ai-spotlight');spot.setAttribute('aria-hidden', 'true');
        spot.innerHTML = '<defs><mask id="ai-spotlight-mask" maskUnits="userSpaceOnUse"><rect class="ai-spotlight-all" fill="white"/><g class="ai-spotlight-holes"/></mask></defs>'
            + '<rect class="ai-spotlight-dim" mask="url(#ai-spotlight-mask)"/>';
        document.body.append(spot);
    }
    // Already dimmed (the beat before had it): the hole glides from what it showed to what this beat marks.
    const lit = spot.classList.contains('on') && spotHoles.length > 0;
    spotMove = lit ? {from: spotHoles, t0: performance.now()} : null;
    spotShape = shape;spotRects = rects;
    fitSpotlight(rects);
    if (spotMove) requestAnimationFrame(moveSpotlight);
    // Laid out unlit first, so it fades in rather than appearing.
    void spot.getBoundingClientRect();
    spot.classList.add('on');
}
/** Step the hole's glide each frame until it arrives (the marks' own refits keep it on target after). */
function moveSpotlight() {
    if (!spotMove || !spot?.classList.contains('on')) return;
    fitSpotlight(spotRects);
    if (spotMove) requestAnimationFrame(moveSpotlight);
}
function hideSpotlight() { spot?.classList.remove('on');spotMove = null; }
/** The hole for a mark on `rect`: the ring's own ellipse for a circle, else the box it is drawn on (an underline's takes in its line). */
function holeFor(rect: DOMRect, view: DOMRect): Hole {
    const x = rect.left - view.left, y = rect.top - view.top;
    if (spotShape === 'circle') {
        const {rx, ry} = ringRadii(rect);
        return {x: x + rect.width / 2 - rx, y: y + rect.height / 2 - ry, w: rx * 2, h: ry * 2, rx, ry};
    }
    const pad = 6, below = spotShape === 'underline' ? 12 : 0;
    return {x: x - pad, y: y - pad, w: rect.width + pad * 2, h: rect.height + pad * 2 + below, rx: 6, ry: 6};
}
/**
 * Where the dimming lies: the 3D view, and the Code panel too when a mark is on the code (both, for marks on both).
 * With the code fullscreen the view is hidden under it: the panel alone.
 */
function spotArea(rects: DOMRect[]): DOMRect | null {
    const view = state.renderer?.domElement.getBoundingClientRect() ?? null;
    const panel = document.getElementById('scene-dock-panel');
    const box = panel?.offsetParent ? panel.getBoundingClientRect() : null;
    const inside = (r: DOMRect, b: DOMRect) => r.left + r.width / 2 >= b.left && r.left + r.width / 2 <= b.right && r.top + r.height / 2 >= b.top && r.top + r.height / 2 <= b.bottom;
    if (document.body.classList.contains('code-fullscreen') && box) return box;
    if (!box || !rects.some(r => inside(r, box))) return view;
    if (!view) return box;
    const left = Math.min(view.left, box.left), top = Math.min(view.top, box.top);
    return new DOMRect(left, top, Math.max(view.right, box.right) - left, Math.max(view.bottom, box.bottom) - top);
}
/** Lay the dimming over where the marks are (spotArea), and nowhere else, with a hole for each mark, partway there while it glides. */
function fitSpotlight(rects: DOMRect[]) {
    const view = spotArea(rects);
    if (!spot || !view) return;
    spotRects = rects;
    spot.style.left = `${view.left}px`;spot.style.top = `${view.top}px`;
    spot.setAttribute('width', String(view.width));spot.setAttribute('height', String(view.height));
    for (const r of spot.querySelectorAll('.ai-spotlight-all, .ai-spotlight-dim')) { r.setAttribute('width', String(view.width));r.setAttribute('height', String(view.height)); }
    let holes = rects.map(rect => holeFor(rect, view));
    if (spotMove) {
        const t = Math.min(1, (performance.now() - spotMove.t0) / SPOT_MOVE_MS), k = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        // Each new hole comes from an old one (the last, when there are more now); old ones beyond them close.
        const from = spotMove.from, lerp = (a: number, b: number) => a + (b - a) * k;
        holes = holes.map((h, i) => { const f = from[Math.min(i, from.length - 1)]!;return {x: lerp(f.x, h.x), y: lerp(f.y, h.y), w: lerp(f.w, h.w), h: lerp(f.h, h.h), rx: lerp(f.rx, h.rx), ry: lerp(f.ry, h.ry)}; });
        if (t >= 1) spotMove = null;
    }
    // With the code fullscreen over the view, a mark on the view is hidden: no hole for it, and no dimming at all if
    // nothing else is marked.
    if (codeFullscreen()) {
        holes = holes.filter((_, i) => !(rects[i] as MarkRect).onView);
        spot.classList.toggle('ai-on-view', !holes.length);
    } else spot.classList.remove('ai-on-view');
    spotHoles = holes;
    spot.querySelector('.ai-spotlight-holes')!.innerHTML = holes.map(h =>
        `<rect fill="black" x="${h.x}" y="${h.y}" width="${h.w}" height="${h.h}" rx="${Math.min(h.rx, h.w / 2)}" ry="${Math.min(h.ry, h.h / 2)}"/>`).join('');
}
/**
 * What a mark goes round: the target, or with things `together` with it (a line each) the clusters they make:
 * things side by side share one ring, things apart get one each (a ring round both would take in all between).
 * A check or a cross judges each thing on its own: one each, never one between two of them.
 */
function markRects(ref: string, part: string, shape = ''): MarkRect[] {
    if (shape === 'bracket' && isCode(ref)) { const r = gutterRect(ref);return r ? [tagged(r, false)] : []; }
    if (!ref.includes('\n')) { const r = resolveTarget(ref, part);return r ? [tagged(r, onViewRef(ref))] : []; }
    const clusters = ref.split('\n').map(x => { const r = resolveTarget(x, '');return r ? tagged(r, onViewRef(x)) : null; }).filter((x): x is MarkRect => !!x);
    if (shape === 'check' || shape === 'cross') return clusters;
    const near = (a: DOMRect, b: DOMRect) => {
        const gap = Math.max(0, Math.max(a.left, b.left) - Math.min(a.right, b.right), Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom));
        return gap <= Math.max(24, Math.min(a.height, b.height) * .8);
    };
    for (let merged = true; merged;) {
        merged = false;
        for (let i = 0; i < clusters.length && !merged; i++) for (let j = i + 1; j < clusters.length && !merged; j++) {
            const a = clusters[i]!, b = clusters[j]!;
            if (!near(a, b)) continue;
            const x0 = Math.min(a.left, b.left), y0 = Math.min(a.top, b.top);
            clusters[i] = tagged(new DOMRect(x0, y0, Math.max(a.right, b.right) - x0, Math.max(a.bottom, b.bottom) - y0), !!(a.onView || b.onView));
            clusters.splice(j, 1);merged = true;
        }
    }
    return clusters;
}
/** Draw the mark as a hand would, the pointer making each stroke: a loop, a line, a tick, the two lines of a cross. */
async function traceMark(r: number) {
    if (!ring) return;
    for (const el of [ring, ...moreRings, ...markLinks]) for (const path of [...el.querySelectorAll('path')]) {
        const total = path.getTotalLength();
        await followStroke(k => { const b = el.getBoundingClientRect(), p = path.getPointAtLength(total * k);return {x: b.left + p.x, y: b.top + p.y}; },
            total, Math.min(800, 220 + total * 1.6), k => { path.classList.add('tracing');path.style.setProperty('stroke-dashoffset', String(1 - k)); }, r);
    }
    for (const el of [ring, ...moreRings, ...markLinks]) el.classList.add('drawn');
}
/**
 * The pointer, for another surface's strokes (the code canvas): it glides to `path`'s start and draws it as it does a
 * mark here. Ends early when `live` says the drawing is over. The surface owns the path; this only moves the hand.
 */
export async function pointerTrace(path: SVGPathElement, live: () => boolean) {
    const svg = path.ownerSVGElement;
    if (!svg) return;
    // Drawn where the user can't see it (another tab, a closed panel): the stroke is drawn whole, and the hand stays away.
    if (!onScreen(svg)) { path.style.strokeDashoffset = '0';return; }
    const show = () => { path.classList.add('tracing');path.style.visibility = ''; };
    path.style.visibility = 'hidden';   // until the pointer gets to it
    try {
        const total = path.getTotalLength();
        await followStroke(k => { const b = svg.getBoundingClientRect(), p = path.getPointAtLength(total * k);return {x: b.left + p.x, y: b.top + p.y}; },
            total, Math.min(800, 220 + total * 1.6), k => { show();path.style.strokeDashoffset = String(1 - k); }, run, () => live() && path.isConnected && onScreen(svg));
    } catch (e) { if (!(e instanceof Stopped)) throw e; }
    show();path.style.strokeDashoffset = '0';
}
/** The pointer to (x, y) on the page, as the hand moves to where it will write: on `el`, only while the user sees it. */
export async function pointerTo(x: number, y: number, el?: Element) {
    if (el && !onScreen(el)) return;
    try { await glide(x, y, run, 200); } catch (e) { if (!(e instanceof Stopped)) throw e; }
}
/**
 * The pointer marks something on another surface (Visual Cue's newly revealed element): it draws `shape` round (or
 * under) what `rect` gives, as a presenter's beat does, keeps it on it for `holdMs` (following it if it moves), and
 * takes the mark away. Ends early, mark and all, if a presentation takes the pointer or what it marks stops showing.
 */
export async function pointerMark(rect: () => DOMRect | null, shape: MarkShape = 'circle', holdMs = 900) {
    const at = rect();
    if (!at || playing) return;
    const mine = run;
    try {
        drawRings([at], '', shape);
        await traceMark(mine);
        const t0 = performance.now();
        while (performance.now() - t0 < holdMs) {
            alive(mine);
            const now = rect();
            // Gone from view (folded away, hidden): the mark goes with it rather than staying where it was.
            if (!now) break;
            fitRings([now]);
            await new Promise(res => { requestAnimationFrame(res);window.setTimeout(res, 60); });
        }
    } catch (e) { if (!(e instanceof Stopped)) throw e; }
    if (run === mine && !playing) drawRing(null);
}
/** The hand has finished: it goes after a moment, as after a mark. */
export function pointerDone() { restPointer(); }

/** The pointer shows while it moves and shows something; resting on what it showed, it goes after a moment. */
function showPointer() {
    // An animation card is playing: it points with its own.
    if (cardPointing()) return;
    const el = ensurePointer();
    takeLaser(dropPointer);
    el.classList.remove('ai-dropped');el.classList.add('on');
}
/** Another laser is shown (an animation card's): this one goes at once, without its fade, so two never show. */
function dropPointer() {
    pointer?.classList.add('ai-dropped');pointer?.classList.remove('on', 'pressed');
    unhover();
}
function restPointer() {
    if (!pointer?.classList.contains('on')) return;
    pointer.classList.remove('on');
    unhover();
}
/** How long the pointer stays on what it showed before it goes (the mark stays). */
const REST_MS = 1000;
// Who has the pointer: a beat holding it on its target, and an arrow drawing (which takes it from the hold).
let holding = false, drawingArrow = false;
/** One thing moves the pointer at a time: the mark on a beat's target, then the arrow or drawing made beside it. */
const takeHand = createHand();

/**
 * Show a target (or the `part` of a note) while `until` runs: the pointer goes to it and, if asked, draws a mark on
 * it (a circle round it, a line under it, a tick by it, a cross over it), rests there a second and goes; the mark
 * stays, following the target as the view moves, until the next beat.
 */
async function holdOn(ref: string, mark: Beat['mark'], r: number, until: Promise<void>, color = '', part = '', arrowShows = false) {
    let done = false;until.then(() => { done = true; }, () => undefined);   // stopped: `alive` below throws for it
    holding = true;
    try { await holdPointer(ref, mark, r, () => done, color, part, arrowShows); } finally { holding = false;hoverOn = null; }
}
async function holdPointer(ref: string, mark: Beat['mark'], r: number, done: () => boolean, color: string, part: string, arrowShows: boolean) {
    let letGo: (() => void) | null = await takeHand();
    const freeHand = () => { letGo?.();letGo = null; };
    try {
        alive(r);
        hoverOn = null;
        const at = resolveTarget(ref, part);
        // With a mark to draw it goes straight to where the stroke starts (traceMark), not to the middle and back out.
        if (at) { if (mark === 'point' && !arrowShows) await glide(at.left + at.width / 2, at.top + at.height / 2, r); }
        // Not in sight (and not a note or a drawing still to appear): no pointer until it is.
        else if (!/^(note|draw):/.test(ref)) restPointer();
        let drawn = mark === 'point', since = 0, left = arrowShows, there = !!at;
        // Kept until its mark is drawn; with none to draw (or nothing in sight to draw it on) others may have it now.
        if (drawn || !at) freeHand();
        const t0 = performance.now();
        while (!done()) {
            alive(r);
            // An arrow being drawn has the pointer (it runs along it); it rests where that ends, not back here.
            if (drawingArrow) { since = 0;left = true;await new Promise(res => requestAnimationFrame(res));continue; }
            const now = resolveTarget(ref, part);
            if (now) {
                if (mark !== 'point') hoverOn = {x: now.left + now.width / 2, y: now.top + now.height / 2};
                // A note written this beat appears while the pointer waits for it: its mark is drawn once it's there.
                if (!drawn) {
                    if (!letGo) { letGo = await takeHand();continue; }   // looked for again: it may have moved meanwhile
                    drawRings(markRects(ref, part, mark), color, mark as MarkShape);
                    // A mark on the code goes while the panel shows another file (see watchCodeFile).
                    if (ref.split('\n').some(x => isCode(x))) for (const el of [ring, ...moreRings, ...markLinks]) if (el) onCodeFile(el);
                    // So does one on the structure diagram while its tab isn't showing.
                    if (ref.split('\n').some(isStruct)) for (const el of [ring, ...moreRings, ...markLinks]) if (el) onStructure(el);
                    await traceMark(r);drawn = true;since = 0;freeHand();
                    followRings(ref, part, mark);
                    continue;
                }
                if (mark !== 'point' && ring?.classList.contains('on')) fitRings(markRects(ref, part, mark));
                // Pointed at once it appears (a note written this beat): the hand goes to it now.
                if (mark === 'point' && !there && !left) {
                    letGo = await takeHand();
                    await glide(now.left + now.width / 2, now.top + now.height / 2, r);
                    freeHand();there = true;
                }
                since ||= performance.now();
                if (pointer?.classList.contains('on')) {
                    // Held where it finished: the centre, or the end of the mark it drew.
                    if (mark === 'point' && !left) {
                        const cx = now.left + now.width / 2, cy = now.top + now.height / 2;
                        pos.x += (cx - pos.x) * .35;pos.y += (cy - pos.y) * .35;paintPointer();
                    }
                    if (performance.now() - since > REST_MS) restPointer();
                }
            // Gone from sight after it showed (folded, another tab, a panel opened over it): the pointer goes now. Never
            // shown: nothing to show after all, once a note it waits for has had time to appear.
            } else {
                freeHand();
                if (drawn || performance.now() - t0 > 4000) restPointer();
            }
            await new Promise(res => requestAnimationFrame(res));
        }
    } finally { freeHand(); }
}

/** Move the run to frame `f` as a person would: onto the slider's thumb, press, drag along the track, release. */
async function dragSliderTo(f: number, r: number) {
    const s = playbackSlider(), from = s ? sliderPoint(s.value) : null, to = sliderPoint(f);
    if (!s || !from || !to || hurry) { if (s) setSliderValue(s.id, f);return; }
    window.dispatchEvent(new CustomEvent('algebench:playbackpause'));
    await glide(from.x, from.y, r);
    ensurePointer().classList.add('pressed');await sleep(180);
    const steps = Math.abs(f - s.value), dir = Math.sign(f - s.value);
    for (let k = 1; k <= steps; k++) {
        alive(r);
        const v = s.value + dir * k, p = sliderPoint(v)!;
        await glide(p.x, p.y, r, Math.max(40, Math.min(160, 900 / steps)));
        setSliderValue(s.id, v);
    }
    await sleep(160);ensurePointer().classList.remove('pressed');
    await sleep(350);   // the view settles on the new state before the words about it
}

// ── The scratchpad: lines typed over the view, as a presenter writes on the board ──

let notes: Element[] = [];
/**
 * What the camera keeps in view while it follows the changes (focus-camera.ts): the notes beside something in the
 * scene, what arrows and drawn links join there, and what the beat being played is about.
 */
const noteItems = new WeakMap<Element, () => FocusItem | null>(), arrowRefs = new WeakMap<Element, string[]>();
let beatRefs: string[] = [];
function focusItems(): FocusItem[] {
    const up = notes.filter(n => n.isConnected && !n.classList.contains('fading'));
    const links = sketch?.el.isConnected && !sketch.el.classList.contains('fading') ? linksToView(sketch) : [], drawn = sketch?.items;
    const refs = new Set([...beatRefs, ...up.flatMap(n => arrowRefs.get(n) ?? []),
        ...links.flatMap(d => [d.spec.start, d.spec.end].filter((x): x is string => !!x && !drawn?.has(x)))]);
    // Room for a mark round it or an arrow's head at it.
    const pad = {left: 18, right: 18, top: 18, bottom: 18};
    return [...up.map(n => noteItems.get(n)?.() ?? null), ...[...refs].map(ref => { const box = worldBox(ref);return box && {box, pad}; })]
        .filter((i): i is FocusItem => !!i);
}
// The board: notes sent to the top left, stacked like lines on a blackboard; erasing leaves them, the end clears them.
let board: HTMLElement[] = [];
// Each note by what was written, so a later beat can name it to wipe or to keep on the board.
const noteByText = new Map<string, HTMLElement | SVGSVGElement>();
const noteKey = (t: string) => t.replace(/\s+/g, ' ').trim();
/** A note on the view, by what was written, or the `part` of it named (the box round those words); null when gone. */
function noteRect(text: string, part = ''): DOMRect | null {
    const note = noteByText.get(noteKey(text));
    if (!note?.isConnected || note.classList.contains('fading')) return null;
    const ink = note.querySelector('.ai-note-ink') ?? note;
    return (part && textRect(ink, part)) || ink.getBoundingClientRect();
}
/**
 * Where `part` is in `text`: the first place it stands as a whole word (the `p` of `build_lps(p)` is the parameter,
 * not the last letter of `lps`), else the first place at all; -1 if absent.
 */
export function partAt(text: string, part: string): number {
    const word = /\w/;
    for (let at = text.indexOf(part); at >= 0; at = text.indexOf(part, at + 1)) {
        const before = text[at - 1] ?? '', after = text[at + part.length] ?? '';
        if (!(word.test(part[0]!) && word.test(before)) && !(word.test(part.at(-1)!) && word.test(after))) return at;
    }
    return text.indexOf(part);
}
/** The box round `part` (see partAt) in the text shown under `root` (KaTeX's hidden MathML left out); null if absent. */
function textRect(root: Element, part: string): DOMRect | null {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode: n => n.parentElement?.closest('.katex-mathml') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT});
    const nodes: Text[] = [];let all = '';
    for (let n = walker.nextNode(); n; n = walker.nextNode()) { nodes.push(n as Text);all += n.nodeValue ?? ''; }
    const at = partAt(all, part);
    if (at < 0) return null;
    const range = document.createRange();let seen = 0;
    for (const n of nodes) {
        const len = n.nodeValue?.length ?? 0;
        if (seen <= at && at < seen + len) range.setStart(n, at - seen);
        if (at + part.length <= seen + len) { range.setEnd(n, at + part.length - seen);break; }
        seen += len;
    }
    const box = range.getBoundingClientRect();
    return box.width ? box : null;
}
function notesLayer(): HTMLElement {
    let layer = document.getElementById('ai-scratchpad');
    if (!layer) { layer = document.createElement('div');layer.id = 'ai-scratchpad';layer.setAttribute('aria-live', 'polite');document.body.append(layer); }
    return layer;
}
const overlaps = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
/**
 * Where a note of size w×h goes: beside `near` (right, else left, above, below), within the view and clear of the
 * notes already written; with nothing to sit beside, down the view's top-left corner.
 */
type NoteSide = 'right' | 'left' | 'above' | 'below';
/** Where a w×h note on `side` of `near` sits, before any shift to keep it clear: level with it, `gap` off its edge. */
function besideAt(near: DOMRect, side: NoteSide, w: number, h: number, gap = 16): {x: number; y: number} {
    const cy = near.top + near.height / 2 - h / 2, cx = near.left + near.width / 2 - w / 2;
    return side === 'right' ? {x: near.right + gap, y: cy} : side === 'left' ? {x: near.left - gap - w, y: cy}
        : side === 'above' ? {x: cx, y: near.top - gap - h} : {x: cx, y: near.bottom + gap};
}
/**
 * Where a note of size w×h goes: beside `near` on `side` when it fits there, else on the side that does (right,
 * left, above, below), within the view and clear of the notes already written; with nothing to sit beside, down
 * the view's top-left corner. Says which side it took, for a note that follows what it is beside.
 */
/** Types drawn as a body of cells or nodes: writing goes round them when there is room. */
const BODY_TYPES = new Set(['array', 'stack', 'queue', 'dict', 'heap', 'grid', 'graph', 'tree', 'tensor', 'matrix', 'linkedlist', 'chart']);
/** Where the scene's arrays, stacks, grids, graphs (and the like) are on screen now. */
function sceneBodies(): DOMRect[] {
    const out: DOMRect[] = [];
    for (const [id, reg] of Object.entries(state.elementRegistry)) {
        if (!reg || reg.hidden || state.legendToggledOff.has(id)) continue;
        const type = String(reg.type ?? (elementSpec(id) as {type?: string} | undefined)?.type ?? '').toLowerCase();
        if (!BODY_TYPES.has(type) && !objectCellAnchor(id, 0) && !objectTensorRegion(id) && !objectChartMarks(id)?.length) continue;
        const box = rectOf(objectWorldCorners(id).map(c => project(c)));
        if (box && box.width * box.height > 4) out.push(box);
    }
    return out;
}
function placeNote(w: number, h: number, near: DOMRect | null, side: NoteSide | '' = ''): {x: number; y: number; side: NoteSide | ''} {
    // First clear of the scene's own objects too; with no such room, as before, clear of notes and panels only.
    const bodies = sceneBodies();
    return (bodies.length ? placeNoteClear(w, h, near, side, bodies) : null) ?? placeNoteClear(w, h, near, side, [])
        ?? {x: (state.renderer?.domElement.getBoundingClientRect().left ?? 0) + 24, y: (state.renderer?.domElement.getBoundingClientRect().top ?? 0) + 56, side: ''};
}
function placeNoteClear(w: number, h: number, near: DOMRect | null, side: NoteSide | '', bodies: DOMRect[]): {x: number; y: number; side: NoteSide | ''} | null {
    const view = state.renderer?.domElement.getBoundingClientRect() ?? new DOMRect(0, 0, innerWidth, innerHeight);
    // Kept clear: the notes already written, what the note is about, and the panels drawn over the view (the
    // variables box, the step caption, the player): a note on top of them would hide what it explains. The Code
    // panel beside the view is one too: a note about a line goes out beside it, level with the line, not over the code.
    const panels = [...document.querySelectorAll<HTMLElement>('.annotation-badge, #step-caption, #state-player, .code-step-targets, #dock-tab-code .code-source')]
        .filter(el => el.offsetParent).map(el => el.getBoundingClientRect());
    const gap = 16, taken = [...notes.filter(n => n.classList.contains('ai-note') || n.classList.contains('ai-drawing')).map(n => n.getBoundingClientRect()),
        ...board.map(n => n.getBoundingClientRect()), ...panels, ...bodies, ...(near ? [near] : [])]
        .filter(r => r.width);
    const fits = (x: number, y: number) => {
        const r = new DOMRect(x, y, w, h);
        return x >= view.left + 6 && y >= view.top + 6 && x + w <= view.right - 6 && y + h <= view.bottom - 6 && !taken.some(t => overlaps(r, t));
    };
    const sides: NoteSide[] = ['right', 'left', 'above', 'below'];
    const order = side ? [side, ...sides.filter(s => s !== side)] : sides;
    // Something inside a panel (a variables row) is written beside the panel, level with the row.
    const host = near ? panels.find(p => near.left >= p.left - 1 && near.right <= p.right + 1 && near.top >= p.top - 1 && near.bottom <= p.bottom + 1) : undefined;
    if (near && host) {
        const cy = near.top + near.height / 2 - h / 2;
        // Beside a line of code: in the panel's free space right of it when the note fits there clear of the lines
        // above and below; else out beside the panel.
        const code = document.querySelector<HTMLElement>('#dock-tab-code .code-source');
        if (code && (side === '' || side === 'right') && Math.abs(host.left - code.getBoundingClientRect().left) < 1) {
            const x = near.right + gap, spot = new DOMRect(x, cy, w, h);
            const lines = [...code.querySelectorAll<HTMLElement>('.code-line code')].map(c => inkRect(c)).filter(l => l.bottom > cy && l.top < cy + h);
            if (x + w <= host.right - 6 && cy >= host.top && cy + h <= host.bottom && ![...lines, ...taken.filter(t => t !== host && t !== near)].some(t => overlaps(spot, t)))
                return {x, y: cy, side: 'right'};
        }
        // Kept within the view: a panel beside it (the Code panel) ends a gutter short of where the view begins.
        const at: Record<NoteSide, [number, number]> = {right: [Math.max(host.right, view.left) + gap, cy], left: [Math.min(host.left, view.right) - gap - w, cy], above: [host.left, host.top - gap - h], below: [host.left, host.bottom + gap]};
        for (const s of order) if (fits(...at[s])) return {x: at[s][0], y: at[s][1], side: s};
    }
    if (near) {
        for (const s of order) { const p = besideAt(near, s, w, h, gap);if (fits(p.x, p.y)) return {...p, side: s}; }
        // A cell inside an array or grid: out beside the whole of it, level with the cell.
        const body = bodies.find(b => near.left >= b.left - 1 && near.right <= b.right + 1 && near.top >= b.top - 1 && near.bottom <= b.bottom + 1);
        if (body) {
            const c = besideAt(near, 'right', w, h, gap), m = besideAt(near, 'above', w, h, gap);
            const at: Record<NoteSide, [number, number]> = {right: [body.right + gap, c.y], left: [body.left - gap - w, c.y], above: [m.x, body.top - gap - h], below: [m.x, body.bottom + gap]};
            for (const s of order) if (fits(...at[s])) return {x: at[s][0], y: at[s][1], side: s};
        }
        // Crowded round it: a little along its right side, below or above where the first would go.
        const p = besideAt(near, 'right', w, h, gap);
        for (const y of [p.y + h + 8, p.y - h - 8]) if (fits(p.x, y)) return {x: p.x, y, side: 'right'};
    }
    // A free spot down the left of the view, then down its right.
    for (const x of [view.left + 24, view.right - w - 24]) for (let y = view.top + 56;y + h < view.bottom - 6;y += h + 10) if (fits(x, y)) return {x, y, side: ''};
    return null;
}
/**
 * A note's text as shown: plain text in the typing face, `code` in code colours, and $math$, when a note needs real
 * notation, set by KaTeX as the info overlays are (an unclosed one too, as it is being typed).
 */
function inkHtml(src: string): string {
    const katex = (window as unknown as {katex?: Katex}).katex;
    let out = '', i = 0;
    while (i < src.length) {
        const mark = src[i];
        if (mark === '$' || mark === '`') {
            const end = src.indexOf(mark, i + 1), body = src.slice(i + 1, end < 0 ? src.length : end);
            if (mark === '`') out += `<code>${esc(body)}</code>`;
            else if (body) out += mathHtml(body, end < 0, katex);
            i = end < 0 ? src.length : end + 1;
            continue;
        }
        const next = src.slice(i).search(/[$`]/), plain = next < 0 ? src.slice(i) : src.slice(i, i + next);
        out += /\\[A-Za-z]/.test(plain) ? strayMath(plain, katex) : esc(plain);i += plain.length;
    }
    return out;
}
/** Type `text` as a note over the view at a person's pace: plain text in the typing face, $math$ set key by key. */
/** The presenter's colours (style.css `.ai-ink-*`); green when none is named. */
const INKS = new Set(['yellow', 'red', 'blue', 'purple', 'orange', 'pink']);
const inkClass = (color?: string) => color && INKS.has(color) ? `ai-ink-${color}` : '';

async function typeNote(text: string, near: string, r: number, onBoard = false, color = '', side: NoteSide | 'free' | '' = ''): Promise<HTMLElement> {
    // A general line about the whole view isn't beside anything: it goes in a free spot.
    if (side === 'free') near = '';
    const note = document.createElement('div');note.className = `ai-note ${inkClass(color)}`.trim();note.title = 'Drag to move';
    if (isCode(near)) onCodeFile(note);
    if (isStruct(near)) onStructure(note);
    if (onBoard || !near || onViewRef(near)) note.classList.add('ai-on-view');
    makeMovable(note);
    const ink = document.createElement('span');ink.className = 'ai-note-ink';
    const caret = document.createElement('span');caret.className = 'ai-note-caret';
    const ask = makeAiAskButton('ai-ask-btn ai-note-ask', 'Ask AI about this', () => labelAskMessage({text}));
    // The note starts a drag on pointerdown; the button must not.
    ask.addEventListener('pointerdown', e => e.stopPropagation());
    note.append(ink, caret, ask);notesLayer().append(note);
    // Its place, from its full size: measured fully set, then emptied to be typed.
    ink.innerHTML = inkHtml(text);
    const size = note.getBoundingClientRect(), anchor = near ? resolveTarget(near) : null;
    const at = onBoard ? {...boardSlot(), side: '' as const} : placeNote(size.width + 12, size.height, anchor, side === 'free' ? '' : side);
    note.style.left = `${at.x}px`;note.style.top = `${at.y}px`;ink.textContent = '';
    if (!onBoard && anchor && at.side) followAnchor(note, near, at.side, size.width + 12, size.height, at);
    if (onBoard) { board.push(note);note.classList.add('boarded'); } else notes.push(note);
    noteByText.set(noteKey(text), note);
    note.classList.add('on');
    // Each key shows what is typed so far; the $ and backtick marks aren't keys anyone sees pressed.
    let prev = '\n';
    try {
        for (let k = 1; k <= text.length; k++) {
            const ch = text[k - 1]!;
            if (ch === '$' || ch === '`') continue;
            alive(r);
            await sleep(keyDelay(prev, ch));
            ink.innerHTML = inkHtml(text.slice(0, k));prev = ch;
        }
    } catch (stop) {
        // Stopped mid-line: what was typed stays, without a caret blinking on; a note still empty goes.
        note.classList.add('set');
        if (!ink.textContent) {
            notes = notes.filter(n => n !== note);board = board.filter(n => n !== note);
            if (noteByText.get(noteKey(text)) === note) noteByText.delete(noteKey(text));
            note.remove();
        }
        throw stop;
    }
    // Typed: it stays as it was typed (the typing face reads best on the view); only the caret goes.
    await sleep(250);
    note.classList.add('set');
    return note;
}
/**
 * A note written beside something stays beside it as the view turns, zooms, plays or scrolls: on the side it took,
 * as far along it as it was put, every frame while it's up. Moved by the learner, it keeps where they put it RELATIVE
 * to what it is beside, so it still scrolls with the code (the drag sets its new offset: `reanchor`).
 */
function followAnchor(note: HTMLElement, ref: string, side: NoteSide, w: number, h: number, at: {x: number; y: number}) {
    const first = resolveTarget(ref);
    if (!first) return;
    const base = besideAt(first, side, w, h);
    let dx = at.x - base.x, dy = at.y - base.y, was = '';
    // After a drag: the offset from where it would sit now to where the learner left it.
    reanchor.set(note, () => {
        const now = resolveTarget(ref);
        if (!now) return;
        const p = besideAt(now, side, w, h);
        dx = parseFloat(note.style.left) - p.x;dy = parseFloat(note.style.top) - p.y;was = '';
    });
    // How far it reaches past what it is beside, on each side.
    noteItems.set(note, () => {
        const box = note.classList.contains('boarded') ? null : worldBox(ref);
        if (!box) return null;
        const p = besideAt(new DOMRect(0, 0, 0, 0), side, w, h), x = p.x + dx, y = p.y + dy;
        return {box, pad: {left: Math.max(0, -x), right: Math.max(0, x + w), top: Math.max(0, -y), bottom: Math.max(0, y + h)}};
    });
    const tick = () => {
        if (!note.isConnected || note.classList.contains('fading') || note.classList.contains('boarded')) return;
        const now = resolveTarget(ref);
        // While it is being dragged the pointer places it.
        if (now && !note.classList.contains('dragging')) {
            const p = besideAt(now, side, w, h), key = `${Math.round(p.x + dx)},${Math.round(p.y + dy)}`;
            if (key !== was) {
                const moved = was !== '';was = key;note.style.left = `${p.x + dx}px`;note.style.top = `${p.y + dy}px`;
                if (moved && note.dataset.moved) for (const redraw of arrowsFrom.get(note) ?? []) redraw();
            }
        }
        // Beside something the user can't see now (its tab not chosen, its panel closed, scrolled out): gone until it is back.
        note.classList.toggle('ai-off-screen', !now);
        requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
}
/** The point where the line from a rect's centre towards (x, y) leaves the rect, `pad` outside it. */
function edgeToward(r: DOMRect, x: number, y: number, pad: number): {x: number; y: number} {
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2, dx = x - cx, dy = y - cy;
    const hw = r.width / 2 + pad, hh = r.height / 2 + pad;
    const t = Math.min(Math.abs(dx) > 1e-6 ? hw / Math.abs(dx) : Infinity, Math.abs(dy) > 1e-6 ? hh / Math.abs(dy) : Infinity, 1);
    return {x: cx + dx * t, y: cy + dy * t};
}
/**
 * A hand-drawn arrow from one rect to another: a gently bowed, slightly wobbly stroke drawn out from its tail,
 * then its head, two quick strokes. It stays with the notes and goes when they are wiped.
 */
// Arrows starting at a note: redrawn when the learner moves the note, wiped with it.
/** A note beside something, moved by the learner: takes its new place as its offset from what it is beside. */
const reanchor = new WeakMap<HTMLElement, () => void>();
const arrowsFrom = new WeakMap<Element, (() => void)[]>(), arrowEls = new WeakMap<Element, SVGSVGElement[]>();
async function drawArrow(from: () => DOMRect | null, to: () => DOMRect | null, r: number, fromNote: Element | null = null, color = '', kind: 'arrow' | 'line' | 'both' = 'arrow', name = '',
    inCode: 'lines' | 'words' | '' = '', onCode = !!inCode, onView = false, onStruct = false, joins: string[] = []) {
    // Its hand: which side it bows to, and its wobble, kept so a redraw is the same stroke, moved.
    const side = Math.random() < .5 ? -1 : 1, jitter = [Math.random() - .5, Math.random() - .5, Math.random() - .5, Math.random() - .5];
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');svg.classList.add('ai-arrow');
    if (onCode) onCodeFile(svg);
    if (onStruct) onStructure(svg);
    if (onView) svg.classList.add('ai-on-view');
    if (inkClass(color)) svg.classList.add(inkClass(color));
    // How much of the shaft is drawn so far (0..1), kept for a redraw while it is being drawn.
    let drawnSoFar = 0;
    const shaft = () => svg.querySelector<SVGPathElement>('.ai-arrow-shaft');
    const shape = (): number => {
        const f = from(), t = to();
        if (!f || !t) return 0;
        const fc = {x: f.left + f.width / 2, y: f.top + f.height / 2}, tc = {x: t.left + t.width / 2, y: t.top + t.height / 2};
        let a = edgeToward(f, tc.x, tc.y, kind === 'both' ? 7 : 4), b = edgeToward(t, fc.x, fc.y, kind === 'line' ? 4 : 7);
        // Line to line in the code: out of the end of one, round through the margin on the right, into the end of
        // the other, as a jump is drawn, never across the code between them.
        if (inCode === 'lines' && Math.abs(fc.y - tc.y) > 4) { a = {x: f.right + (kind === 'both' ? 9 : 6), y: fc.y};b = {x: t.right + (kind === 'line' ? 6 : 9), y: tc.y}; }
        const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
        if (len < 12) { svg.innerHTML = '';return 0; }
        // A bow to one side, and a hand's wobble: two control points off the straight line.
        // A short arrow (two boxes close together) is drawn straight: a bow or wobble over a few pixels reads as a kink.
        const hand = Math.max(0, Math.min(1, (len - 24) / 56));
        const nx = -dy / len, ny = dx / len, wob = (k: number) => jitter[k]! * Math.min(10, len * .04) * hand;
        // Within the code it bows to the right, into the margin the lines leave, rather than over the code on the left.
        const towardRight = inCode && nx ? Math.sign(nx) : side, bow = towardRight * Math.min(60, len * .18) * hand;
        let c1 = {x: a.x + dx * .3 + nx * bow + wob(0), y: a.y + dy * .3 + ny * bow + wob(1)};
        let c2 = {x: a.x + dx * .7 + nx * bow * .8 + wob(2), y: a.y + dy * .7 + ny * bow * .8 + wob(3)};
        if (inCode === 'lines' && Math.abs(fc.y - tc.y) > 4) {
            const out = Math.max(a.x, b.x) + Math.min(90, 28 + Math.abs(dy) * .3);
            c1 = {x: out + wob(0), y: a.y + wob(1) * .3};c2 = {x: out + wob(2), y: b.y + wob(3) * .3};
        }
        // A head follows the curve's direction into its tip: at the end, and for "both" at the start too.
        const headAt = (tip: Point, from: Point) => {
            const ex = tip.x - from.x, ey = tip.y - from.y, el = Math.hypot(ex, ey) || 1, ux = ex / el, uy = ey / el, head = Math.min(13, Math.max(6, len * .4));
            const wing = (k: number) => { const c = Math.cos(k), s = Math.sin(k);return {x: tip.x - head * (ux * c - uy * s), y: tip.y - head * (uy * c + ux * s)}; };
            const w1 = wing(.48), w2 = wing(-.42);
            return `M${w1.x},${w1.y} L${tip.x},${tip.y} L${w2.x},${w2.y}`;
        };
        const heads = [...(kind !== 'line' ? [headAt(b, c2)] : []), ...(kind === 'both' ? [headAt(a, c1)] : [])];
        const d = `M${a.x},${a.y} C${c1.x},${c1.y} ${c2.x},${c2.y} ${b.x},${b.y}`, drawnHeads = svg.querySelectorAll('.ai-arrow-head');
        // Moved, it keeps its strokes and only reshapes them: new ones would draw their heads again.
        if (shaft() && drawnHeads.length === heads.length) {
            shaft()!.setAttribute('d', d);
            drawnHeads.forEach((h, k) => h.setAttribute('d', heads[k]!));
        } else svg.innerHTML = `<path class="ai-arrow-shaft" pathLength="1" d="${d}"/>` + heads.map(h => `<path class="ai-arrow-head" pathLength="1" d="${h}"/>`).join('');
        if (!svg.classList.contains('drawn')) shaft()?.style.setProperty('stroke-dashoffset', String(1 - drawnSoFar));
        return len;
    };
    const len = shape();
    if (!len) return;
    notesLayer().append(svg);notes.push(svg);arrowRefs.set(svg, joins);
    if (name) noteByText.set(noteKey(name), svg);
    if (fromNote) { arrowsFrom.set(fromNote, [...(arrowsFrom.get(fromNote) ?? []), shape]);arrowEls.set(fromNote, [...(arrowEls.get(fromNote) ?? []), svg]); }
    // What it joins on the view moves as the scene plays, turns or is resized: put it in place again every frame
    // while it's up (only when an end moved).
    let was = '';
    const follow = () => {
        if (!svg.isConnected) return;
        const f = from(), t = to(), now = f && t ? [f.left, f.top, f.width, f.height, t.left, t.top, t.width, t.height].map(Math.round).join() : '';
        if (now && now !== was) { was = now;shape(); }
        // An end the user can't see now (its tab not chosen, its panel closed, scrolled out): gone until it is back.
        svg.classList.toggle('ai-off-screen', !now);
        requestAnimationFrame(follow);
    };
    requestAnimationFrame(follow);
    // The pointer draws it: onto its start, then along the stroke as it appears; then the beat has it back.
    const letGo = await takeHand();
    drawingArrow = true;
    try {
        alive(r);
        await followStroke(k => { const path = shaft();return path ? path.getPointAtLength(path.getTotalLength() * k) : null; }, len, Math.min(900, 350 + len * .6),
            k => { svg.classList.add('tracing');drawnSoFar = k;shaft()?.style.setProperty('stroke-dashoffset', String(1 - k)); }, r);
        svg.classList.add('drawn');
        if (kind !== 'line') { svg.classList.add('headed');await sleep(220); }
    } finally {
        drawingArrow = false;letGo();
    }
    // With no target to go back to, the pointer rests at the arrow's end a moment and goes.
    if (!holding) window.setTimeout(() => { if (!holding && !drawingArrow) restPointer(); }, REST_MS);
}
// ── Drawing: a small diagram the pointer sketches over the view (a beat's `draw`) ──

interface Drawn { spec: DrawSpec; paths: SVGPathElement[]; label: HTMLElement | null; place: () => void; local: () => DOMRect | null }
/**
 * The walk-through's drawing board: one box over the view that every beat's drawing adds to. The drawing is laid
 * out in its own space (`canvas`), fitted into the board by `view` (scaled down when it's bigger, centred); a group
 * the learner dragged keeps its offset (`moved`).
 */
interface Sketch {
    el: HTMLDivElement; canvas: HTMLDivElement; svg: SVGSVGElement; w: number; h: number; layout: string;
    specs: DrawSpec[]; laid: Laid; view: {ox: number; oy: number; s: number}; moved: Map<DrawSpec, Point>;
    items: Map<string, Drawn>; all: Drawn[]; groups: Map<DrawSpec, HTMLDivElement>; hits: Map<DrawSpec, HTMLDivElement>;
    /** The drawing itself, a group around all of it: its title drags the whole board. */
    root: DrawSpec;
    /** Sized by the learner (its corner dragged): the drawing then fills the board, larger than drawn if need be. */
    sized?: boolean;
    /** Groups the learner resized by their corner: how much what is in each is scaled, about the group's top left. */
    zoom: Map<DrawSpec, number>;
    /** Laid out again: where things were and how the board was fitted, as they glide to their new places. */
    glide: {from: Map<DrawSpec, Rect>; view: {ox: number; oy: number; s: number}; to: {ox: number; oy: number; s: number}; t0: number} | null;
}
let sketch: Sketch | null = null;
const SVG_NS = 'http://www.w3.org/2000/svg';
const LABEL_FONT = '600 15px ui-monospace, SFMono-Regular, Menlo, monospace';
let measurer: CanvasRenderingContext2D | null = null;
const textWidth = (t: string) => { measurer ??= document.createElement('canvas').getContext('2d');if (!measurer) return t.length * 9;measurer.font = LABEL_FONT;return measurer.measureText(t).width; };

/**
 * A shape's size in px within a box `within` (its group's, or the board): w and h on that box's grid, never
 * smaller than its label; a circle with only a w is round. Text is as big as its words.
 */
function shapeSize(spec: DrawSpec, within: {w: number; h: number}): {w: number; h: number} {
    // $math$ measured about as it shows: a command (\omega) as one symbol, no braces or scripts' marks.
    const shown = (spec.label ?? '').replace(/\$([^$]*)\$?/g, (_, m: string) => m.replace(/\\[a-zA-Z]+\s*/g, 'x').replace(/[{}_^\\]/g, ''));
    const tw = textWidth(shown);
    if (spec.type === 'text') return {w: tw * 14 / 15 + 6, h: 20};
    // An ellipse holds less than its box: wide enough that a line of text inside clears its curve.
    const fit = spec.type === 'diamond' ? tw * 1.6 + 30 : spec.type === 'ellipse' ? Math.max(36, tw * 1.22 + 26) : Math.max(34, tw + 22);
    const w = Math.max(fit, spec.w ? spec.w / 100 * within.w : 0);
    const h = spec.h ? Math.max(spec.h / 100 * within.h, 30) : spec.type === 'diamond' ? 46 : spec.type === 'ellipse' ? (spec.w || tw < 20 ? w : 42) : 32;
    return {w, h};
}
/** The group a spec sits in, if it names one on the board. */
const groupOf = (b: Sketch, e: DrawSpec) => e.group ? b.specs.find(g => g.type === 'group' && g.id === e.group) ?? null : null;
/** How far the learner dragged it: its own drag and its groups'. */
function offsetOf(b: Sketch, e: DrawSpec): Point {
    const o = {x: 0, y: 0};
    for (let g: DrawSpec | null = e, i = 0; g && i < 50; g = groupOf(b, g), i++) { const m = b.moved.get(g);if (m) { o.x += m.x;o.y += m.y; } }
    return o;
}
/** A laid-out element's box in the drawing's space, where the learner left it. */
function boxOf(b: Sketch, e: DrawSpec): DOMRect | null {
    const r = laidBox(b, e);
    if (!r) return null;
    const o = offsetOf(b, e);
    let x = r.x + o.x, y = r.y + o.y, w = r.w, h = r.h;
    // Each group around it that the learner resized scales it about that group's top left, innermost first.
    for (let g = groupOf(b, e), i = 0; g && i < 50; g = groupOf(b, g), i++) {
        const z = b.zoom.get(g), gr = z && z !== 1 ? laidBox(b, g) : null;
        if (!z || !gr) continue;
        const go = offsetOf(b, g), gx = gr.x + go.x, gy = gr.y + go.y;
        x = gx + (x - gx) * z;y = gy + (y - gy) * z;w *= z;h *= z;
    }
    return new DOMRect(x, y, w, h);
}
/** How long things take to glide to where a new layout puts them, and how far along they are. */
const GLIDE_MS = 480;
const glideK = (b: Sketch) => { if (!b.glide) return 1;const t = Math.min(1, (performance.now() - b.glide.t0) / GLIDE_MS);return 1 - Math.pow(1 - t, 3); };
const mix = (a: number, z: number, k: number) => a + (z - a) * k;
/** Where the layout has it now: on its way from its old place to its new one while a new layout glides in. */
function laidBox(b: Sketch, e: DrawSpec): Rect | null {
    const r = b.laid.boxes.get(e), f = b.glide?.from.get(e);
    if (!r || !f) return r ?? null;
    const k = glideK(b);
    return {x: mix(f.x, r.x, k), y: mix(f.y, r.y, k), w: mix(f.w, r.w, k), h: mix(f.h, r.h, k)};
}
/**
 * A group's box as it is now: where it was laid out, grown to hold what is in it wherever the learner dragged it.
 * Its background and the links to it use this.
 */
function extentOf(b: Sketch, g: DrawSpec, depth = 0): DOMRect | null {
    const root = g === b.root;
    let r = root ? new DOMRect(0, 0, b.laid.w, b.laid.h) : boxOf(b, g);
    if (!r || depth > 20) return r;
    for (const e of b.specs) {
        if ((root ? groupOf(b, e) !== null : groupOf(b, e) !== g) || e.type === 'path' || LINKS.has(e.type)) continue;
        const c = e.type === 'group' ? extentOf(b, e, depth + 1) : b.all.find(d => d.spec === e)?.local() ?? null;
        if (!c) continue;
        const x0 = Math.min(r.left, c.left), y0 = Math.min(r.top, c.top), x1 = Math.max(r.right, c.right), y1 = Math.max(r.bottom, c.bottom);
        r = new DOMRect(x0, y0, x1 - x0, y1 - y0);
    }
    return r;
}
/** The box a picture's points are on: its group's, or the whole drawing's. */
function frameOf(b: Sketch, e: DrawSpec): DOMRect {
    const g = groupOf(b, e);
    return (g && boxOf(b, g)) || new DOMRect(0, 0, b.laid.w, b.laid.h);
}
const toScreen = (b: Sketch, x: number, y: number) => {
    const o = b.el.getBoundingClientRect();
    return {x: o.left + b.view.ox + x * b.view.s, y: o.top + b.view.oy + y * b.view.s};
};
const fromScreen = (b: Sketch, r: DOMRect) => {
    const o = b.el.getBoundingClientRect(), s = b.view.s;
    return new DOMRect((r.left - o.left - b.view.ox) / s, (r.top - o.top - b.view.oy) / s, r.width / s, r.height / s);
};

/** Lay the drawing out again, fit it to the board, and put everything where it now goes. */
function layoutBoard(b: Sketch, grow = true) {
    // What is drawn glides from where it is now; what is new starts in its place.
    const from = new Map<DrawSpec, Rect>();
    for (const e of b.laid.boxes.keys()) { const r = laidBox(b, e);if (r) from.set(e, r); }
    const first = !from.size;
    b.laid = layoutDrawing(b.specs, b.layout, {box: {w: b.w, h: b.h}, sizeOf: shapeSize});
    const pad = 12, fit = () => Math.min(b.sized ? 4 : 1, (b.w - 2 * pad) / Math.max(1, b.laid.w), (b.h - 2 * pad) / Math.max(1, b.laid.h));
    // Grown too big to read at this size: the board grows (as far as the view allows) rather than shrink it further.
    // Not while the learner sizes it: a board they make small stays small.
    if (grow && fit() < MIN_SCALE) {
        const view = state.renderer?.domElement.getBoundingClientRect() ?? new DOMRect(0, 0, innerWidth, innerHeight);
        const w = Math.min(view.width * .92, Math.max(b.w, b.laid.w * MIN_SCALE + 2 * pad)), h = Math.min(view.height * .88, Math.max(b.h, b.laid.h * MIN_SCALE + 2 * pad));
        if (w > b.w + 1 || h > b.h + 1) { sizeBoard(b, w, h);b.laid = layoutDrawing(b.specs, b.layout, {box: {w: b.w, h: b.h}, sizeOf: shapeSize}); }
    }
    const s = fit();
    // Held at the board's top left: the board grows (by itself, or by its corner) to the right and down, and what is
    // drawn stays where it is.
    const to = {ox: pad, oy: pad, s};
    if (first) {
        b.glide = null;b.view = to;fitCanvas(b);placeAll(b);
        return;
    }
    const running = !!b.glide;
    b.glide = {from, view: {...b.view}, to, t0: performance.now()};
    if (running) return;
    const tick = () => {
        if (!b.glide || !b.el.isConnected) return;
        const k = glideK(b), {view: v, to: z} = b.glide;
        b.view = {ox: mix(v.ox, z.ox, k), oy: mix(v.oy, z.oy, k), s: mix(v.s, z.s, k)};
        fitCanvas(b);placeAll(b);
        if (k < 1) requestAnimationFrame(tick);
        else b.glide = null;
    };
    tick();
}
/** Below this the drawing would be too small to read: the board grows instead. */
const MIN_SCALE = .75;
/** The board's size in px: its top left stays put, and it grows no further than the window's edge. */
function sizeBoard(b: Sketch, w: number, h: number) {
    const left = parseFloat(b.el.style.left), top = parseFloat(b.el.style.top);
    b.w = Math.round(Math.max(80, Math.min(w, innerWidth - 8 - left)));b.h = Math.round(Math.max(60, Math.min(h, innerHeight - 8 - top)));
    b.el.style.width = `${b.w}px`;b.el.style.height = `${b.h}px`;
}
const fitCanvas = (b: Sketch) => { b.canvas.style.transform = `translate(${b.view.ox}px, ${b.view.oy}px) scale(${b.view.s})`;b.canvas.style.setProperty('--draw-scale', String(b.view.s)); };
function placeAll(b: Sketch) {
    for (const item of b.all) item.place();
    for (const [g, el] of b.groups) {
        const r = extentOf(b, g);
        if (!r) continue;
        // Room above for its title; a group holding groups has more room round them, so its edge and corner stay
        // outside theirs, where they can be reached.
        // In screen px whatever the scale: scaled with the drawing, its top left would move as the board is resized.
        const n = nesting(b, g), side = (12 + 10 * n) / b.view.s, head = (34 + 30 * n) / b.view.s;
        el.style.left = `${r.left - side}px`;el.style.top = `${r.top - head}px`;el.style.width = `${r.width + 2 * side}px`;el.style.height = `${r.height + head + side}px`;
    }
    for (const [e, el] of b.hits) {
        const r = b.all.find(d => d.spec === e)?.local();
        if (!r) continue;
        // 4 screen px round it whatever the scale, so it stays clear of the corners of the groups around it.
        const pad = 4 / b.view.s;
        el.style.left = `${r.left - pad}px`;el.style.top = `${r.top - pad}px`;el.style.width = `${r.width + 2 * pad}px`;el.style.height = `${r.height + 2 * pad}px`;
    }
}

/** Drag `el` to move what it holds: `drag` gets each step of the move in screen px. */
function draggable(el: HTMLElement, drag: (dx: number, dy: number) => void, lit: HTMLElement = el) {
    el.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        e.preventDefault();e.stopPropagation();el.setPointerCapture(e.pointerId);lit.classList.add('dragging');
        let x = e.clientX, y = e.clientY;
        const move = (ev: PointerEvent) => {
            // No button down: the release went unseen (let go outside the window), so this is a hover, not a drag.
            if (!ev.buttons) { up();return; }
            drag(ev.clientX - x, ev.clientY - y);x = ev.clientX;y = ev.clientY;
        };
        const up = () => {
            el.removeEventListener('pointermove', move);el.removeEventListener('pointerup', up);el.removeEventListener('pointercancel', up);el.removeEventListener('lostpointercapture', up);
            lit.classList.remove('dragging');
        };
        el.addEventListener('pointermove', move);
        el.addEventListener('pointerup', up);el.addEventListener('pointercancel', up);el.addEventListener('lostpointercapture', up);
    });
}
/** Move a drawn element (and what is in it) by a drag of (dx, dy) screen px; the links to it follow. */
function nudge(b: Sketch, e: DrawSpec, dx: number, dy: number) {
    const m = b.moved.get(e) ?? {x: 0, y: 0};
    b.moved.set(e, {x: m.x + dx / b.view.s, y: m.y + dy / b.view.s});
    placeAll(b);
}
/** How deep the groups inside `g` go: 0 when it holds none. */
function nesting(b: Sketch, g: DrawSpec, depth = 0): number {
    if (depth > 20) return 0;
    const inner = b.specs.filter(e => e.type === 'group' && (g === b.root ? !groupOf(b, e) : groupOf(b, e) === g));
    return inner.length ? 1 + Math.max(...inner.map(e => nesting(b, e, depth + 1))) : 0;
}
/** How much the groups around `e` that the learner resized scale it: its words grow and shrink with its box. */
function zoomOf(b: Sketch, e: DrawSpec): number {
    let z = 1;
    for (let g = groupOf(b, e), i = 0; g && i < 50; g = groupOf(b, g), i++) z *= b.zoom.get(g) ?? 1;
    return z;
}
/** The groups `e` sits in, innermost first. */
function groupsAround(b: Sketch, e: DrawSpec): DrawSpec[] {
    const out: DrawSpec[] = [];
    for (let g = groupOf(b, e), i = 0; g && i < 50; g = groupOf(b, g), i++) out.push(g);
    return out;
}
/**
 * A group's handle, under its shapes: pointed at (or anything in it), it lights up behind them, the scene dimmed,
 * so they read over a busy view, and shows its title; the title drags the whole group.
 */
function groupHandle(b: Sketch, g: DrawSpec): HTMLDivElement {
    const el = document.createElement('div');el.className = 'ai-draw-group';
    const title = document.createElement('div');title.className = 'ai-draw-group-title';
    title.textContent = g.label || g.id || '';title.title = 'Drag to move';
    el.append(title);
    // The drawing's own title moves the board; a group's moves the group.
    draggable(title, (dx, dy) => {
        if (g !== b.root) { nudge(b, g, dx, dy);return; }
        b.el.style.left = `${parseFloat(b.el.style.left) + dx}px`;b.el.style.top = `${parseFloat(b.el.style.top) + dy}px`;
        placeAll(b);   // links to the view stay on what they join there
    }, el);
    // Pointed at, the groups around it light too (and the drawing), so their titles and corners can be reached.
    const light = (on: boolean) => { for (const o of g === b.root ? [] : [...groupsAround(b, g), b.root]) b.groups.get(o)?.classList.toggle('lit', on); };
    el.addEventListener('pointerenter', e => { if (e.isTrusted) light(true); });
    el.addEventListener('pointerleave', e => { if (e.isTrusted) light(false); });
    const grip = document.createElement('div');grip.className = 'ai-draw-resize';grip.title = 'Drag to resize';
    el.append(grip);
    // A group's corner scales what is in it, about its top left; the container grows with it.
    if (g !== b.root) draggable(grip, (dx, dy) => {
        const r = extentOf(b, g);
        if (!r || r.width < 1 || r.height < 1) return;
        const f = Math.max((r.width + dx / b.view.s) / r.width, (r.height + dy / b.view.s) / r.height);
        b.zoom.set(g, Math.min(4, Math.max(.3, (b.zoom.get(g) ?? 1) * f)));
        placeAll(b);
    }, el);
    // The drawing's corner resizes the board: what is drawn is laid out and fitted to it again.
    if (g === b.root) {
        draggable(grip, (dx, dy) => {
            if (!b.sized) {
                // First, the board shrinks to the drawing as it is now, so the drag scales what is seen, with no jump.
                const pad = 12;
                b.w = b.laid.w * b.view.s + 2 * pad;b.h = b.laid.h * b.view.s + 2 * pad;b.sized = true;
            }
            sizeBoard(b, b.w + dx, b.h + dy);b.glide = null;b.laid = {boxes: new Map(), w: b.w, h: b.h};layoutBoard(b, false); }, el);
    }
    // Parents first, so a group inside another is on top of it.
    b.canvas.insertBefore(el, b.svg);
    b.groups.set(g, el);
    return el;
}
/** A shape's or a word's own handle, over it: drag it anywhere, and it lights its groups while pointed at. */
function nodeHandle(b: Sketch, e: DrawSpec): HTMLDivElement {
    const el = document.createElement('div');el.className = 'ai-draw-hit';el.title = 'Drag to move';
    draggable(el, (dx, dy) => nudge(b, e, dx, dy));
    const light = (on: boolean) => { for (const g of [...groupsAround(b, e), b.root]) b.groups.get(g)?.classList.toggle('lit', on); };
    // The learner's own mouse only: the presenter's pointer hovers the view with made-up events, and must not light
    // the drawing it draws.
    el.addEventListener('pointerenter', e => { if (e.isTrusted) light(true); });
    el.addEventListener('pointerleave', e => { if (e.isTrusted) light(false); });
    b.canvas.append(el);
    b.hits.set(e, el);
    return el;
}

/** The board, made on the first drawing: a wide box (3 by 2) in a free part of the view, clear of notes and panels. */
function sketchBoard(): Sketch {
    if (sketch?.el.isConnected && !sketch.el.classList.contains('fading')) return sketch;
    const view = state.renderer?.domElement.getBoundingClientRect() ?? new DOMRect(0, 0, innerWidth, innerHeight);
    const w = Math.round(Math.max(300, Math.min(560, view.width * .62, (view.height - 120) * 1.5))), h = Math.round(w * 2 / 3);
    const el = document.createElement('div');el.className = 'ai-drawing ai-on-view';
    const at = placeNote(w, h, null);
    el.style.left = `${at.x}px`;el.style.top = `${at.y}px`;el.style.width = `${w}px`;el.style.height = `${h}px`;
    const canvas = document.createElement('div');canvas.className = 'ai-drawing-canvas';
    const svg = document.createElementNS(SVG_NS, 'svg');
    canvas.append(svg);el.append(canvas);notesLayer().append(el);notes.push(el);
    sketch = {el, canvas, svg, w, h, layout: '', specs: [], laid: {boxes: new Map(), w, h}, view: {ox: 0, oy: 0, s: 1}, moved: new Map(),
        items: new Map(), all: [], groups: new Map(), hits: new Map(), root: {type: 'group', label: 'Drawing'}, glide: null, zoom: new Map()};
    groupHandle(sketch, sketch.root).classList.add('ai-draw-root');
    return sketch;
}
/**
 * Links with an end on the view (a cell, a chart bar, a note), not on the board: what they join there moves as the
 * scene plays, turns or is resized, so they are put in place again every frame while there are any.
 */
const linksToView = (b: Sketch) => b.all.filter(d => LINKS.has(d.spec.type) && [d.spec.start, d.spec.end].some(e => e && !b.items.has(e)));
let followingView = false;
function followView(b: Sketch) {
    if (followingView) return;
    followingView = true;
    const tick = () => {
        const live = sketch === b && b.el.isConnected && !b.el.classList.contains('fading') ? linksToView(b) : [];
        if (!live.length) { followingView = false;return; }
        if (!b.glide) for (const d of live) d.place();
        requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
}
/** A drawn shape's box on screen, or the `part` of its label; null when it's gone. */
function drawnRect(id: string, part = ''): DOMRect | null {
    const b = sketch, item = b?.el.isConnected ? b.items.get(id) : undefined;
    if (!item || !b) return null;
    if (part && item.label) { const t = textRect(item.label, part);if (t) return t; }
    const l = item.local();
    if (!l) return null;
    const p = toScreen(b, l.left, l.top);
    return new DOMRect(p.x, p.y, l.width * b.view.s, l.height * b.view.s);
}
/**
 * Where a link's end is now, in the drawing's space: anything drawn (a shape, a group, text, another link) by its
 * id, or a ref on the view. Read on every redraw, so a link follows what it joins as it's laid out or dragged.
 */
function linkEnd(name: string): {type: string; cx: number; cy: number; w: number; h: number} | null {
    const b = sketch;
    if (!b) return null;
    const item = b.items.get(name);
    const r = item ? item.local() : (() => { const v = resolveTarget(name);return v ? fromScreen(b, v) : null; })();
    if (!r) return null;
    return {type: item && SHAPES.has(item.spec.type) ? item.spec.type : 'rectangle', cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width, h: r.height};
}
/** The pointer draws `path` (in the drawing's space) as a hand would: onto its start, then along it as it appears. */
async function traceStroke(path: SVGPathElement, r: number, speed = 1) {
    const b = sketch;
    if (!b) return;
    const total = path.getTotalLength();
    await followStroke(k => { const p = path.getPointAtLength(total * k);return toScreen(b, p.x, p.y); },
        total * b.view.s, Math.min(900, 200 + total * b.view.s * 1.3) / speed, k => { path.classList.add('tracing');path.style.setProperty('stroke-dashoffset', String(1 - k)); }, r);
    path.classList.add('drawn');
}
/** Write a label key by key, quicker than a note, the pointer moving along with the words. */
async function typeLabel(el: HTMLElement, text: string, r: number) {
    el.textContent = '';
    let prev = '\n', shown = '';
    for (const ch of text) {
        alive(r);
        await sleep(keyDelay(prev, ch) * .45);
        // As a note is: $math$ set by KaTeX (an unclosed one too, as it is being typed), `code` in code colours.
        shown += ch;el.innerHTML = inkHtml(shown);prev = ch;
        const b = el.getBoundingClientRect();
        pos.x += (b.right - pos.x) * .5;pos.y += (b.bottom - 2 - pos.y) * .5;paintPointer();
    }
}
const newPath = (cls: string, color: string) => {
    const p = document.createElementNS(SVG_NS, 'path');p.setAttribute('pathLength', '1');
    p.setAttribute('class', `${cls} ${inkClass(color)}`.trim());
    return p;
};
const newLabel = (b: Sketch, cls: string, ink: string) => {
    const lab = Object.assign(document.createElement('div'), {className: `ai-draw-label ${cls} ${inkClass(ink)}`.replace(/\s+/g, ' ').trim()});
    b.canvas.append(lab);
    return lab;
};

/** Draw a beat's drawing on the board: each element in turn, the pointer making its strokes and writing its words. */
async function drawSketch(d: Drawing, color: string, r: number) {
    const b = sketchBoard();
    // What is on the board already (a beat repeating the drawing so far) stays as it is: only the new is drawn.
    const fresh = d.elements.filter(e => !e.id || !b.items.has(e.id));
    b.specs.push(...fresh);
    if (d.layout) b.layout = d.layout;
    // Laid out with everything this beat adds, before any of it is drawn: what is already drawn moves once, to
    // where it goes, and each new thing is drawn in its place.
    for (const g of fresh) if (g.type === 'group' && g.id) {
        groupHandle(b, g);
        const item: Drawn = {spec: g, paths: [], label: null, place: () => undefined, local: () => extentOf(b, g)};
        b.items.set(g.id, item);b.all.push(item);
    }
    layoutBoard(b);
    const letGo = await takeHand();
    drawingArrow = true;
    try {
        alive(r);
        for (const spec of fresh) {
            alive(r);
            const ink = spec.color || color;
            if (SHAPES.has(spec.type)) {
                const label = spec.label ?? '';
                const jitter = [Math.random() - .5, Math.random() - .5, Math.random() - .5, Math.random() - .5];
                const path = newPath('ai-draw-stroke', ink);b.svg.append(path);
                const lab = label ? newLabel(b, '', ink) : null;
                const local = () => boxOf(b, spec);
                const place = () => {
                    const l = local();
                    if (!l) return;
                    path.setAttribute('d', shapeStroke(spec.type, l.left + l.width / 2, l.top + l.height / 2, l.width, l.height, jitter));
                    if (lab) { lab.style.left = `${l.left + l.width / 2}px`;lab.style.top = `${l.top + l.height / 2}px`;lab.style.scale = String(zoomOf(b, spec)); }
                };
                const item: Drawn = {spec, paths: [path], label: lab, place, local};
                if (spec.id) b.items.set(spec.id, item);
                b.all.push(item);
                place();
                await traceStroke(path, r);
                if (lab) await typeLabel(lab, label, r);
                nodeHandle(b, spec);placeAll(b);
            } else if (spec.type === 'outline' && spec.around?.length) {
                // A contour round what it picks out, wherever they are now; its label just above it.
                const path = newPath('ai-draw-stroke', ink);b.svg.append(path);
                const lab = spec.label ? newLabel(b, '', ink) : null;
                const hull = () => hullAround(spec.around!.map(id => b.items.get(id)?.local()).filter((x): x is DOMRect => !!x).map(x => ({x: x.left, y: x.top, w: x.width, h: x.height})));
                const place = () => {
                    const h = hull();
                    if (h.length < 3) return;
                    path.setAttribute('d', smoothPath(h, true));
                    if (lab) { const top = Math.min(...h.map(p => p.y)), mid = h.reduce((a, p) => a + p.x, 0) / h.length;lab.style.left = `${mid}px`;lab.style.top = `${top - 12}px`; }
                };
                const local = () => { const bb = path.getBBox();return bb.width ? new DOMRect(bb.x, bb.y, bb.width, bb.height) : null; };
                const item: Drawn = {spec, paths: [path], label: lab, place, local};
                if (spec.id) b.items.set(spec.id, item);
                b.all.push(item);
                place();
                await traceStroke(path, r);
                if (lab) await typeLabel(lab, spec.label!, r);
            } else if (LINKS.has(spec.type) && ((spec.start && spec.end) || (spec.points?.length ?? 0) >= 2)) {
                // Its heads: at the end (an arrow's default), the start, both, or none (a line).
                const heads = spec.type === 'line' ? 'none' : spec.heads || 'end';
                const atEnd = heads === 'end' || heads === 'both', atStart = heads === 'start' || heads === 'both';
                const shaft = newPath('ai-draw-stroke', ink);
                const head = atEnd ? newPath('ai-draw-stroke', ink) : null, tail = atStart ? newPath('ai-draw-stroke', ink) : null;
                b.svg.append(shaft);if (head) b.svg.append(head);if (tail) b.svg.append(tail);
                // A name beside it (a vector's "a"), written once it's drawn, off the middle of the shaft.
                const lab = spec.label ? newLabel(b, '', ink) : null;
                const bow = (Math.random() - .5) * .25;
                const free = !(spec.start && spec.end);
                const pts = () => { const f = frameOf(b, spec);return spec.points!.map(([x = 0, y = 0]) => ({x: f.left + x / 100 * f.width, y: f.top + y / 100 * f.height})); };
                const place = () => {
                    // The shaft from a to z; (mx, my) is where it comes into z from, (nx, ny) where it leaves a towards.
                    let a: Point, z: Point, mx: number, my: number, nx: number, ny: number;
                    if (free) {
                        const ps = pts();
                        a = ps[0]!;z = ps[ps.length - 1]!;
                        if (ps.length > 2) {
                            shaft.setAttribute('d', smoothPath(ps));
                            ({x: mx, y: my} = ps[ps.length - 2]!);({x: nx, y: ny} = ps[1]!);
                        } else {
                            mx = nx = (a.x + z.x) / 2;my = ny = (a.y + z.y) / 2;
                            shaft.setAttribute('d', `M${a.x} ${a.y} L${z.x} ${z.y}`);
                        }
                    } else {
                        const s = linkEnd(spec.start!), e = linkEnd(spec.end!);
                        if (!s || !e) return;
                        a = edgePoint(s.type, s.cx, s.cy, s.w, s.h, {x: e.cx, y: e.cy}, tail ? 5 : 3);z = edgePoint(e.type, e.cx, e.cy, e.w, e.h, {x: s.cx, y: s.cy}, head ? 5 : 3);
                        const dx = z.x - a.x, dy = z.y - a.y;
                        mx = nx = (a.x + z.x) / 2 - dy * bow;my = ny = (a.y + z.y) / 2 + dx * bow;
                        shaft.setAttribute('d', `M${a.x} ${a.y} Q${mx} ${my} ${z.x} ${z.y}`);
                    }
                    const headAt = (path: SVGPathElement, tip: Point, fx: number, fy: number) => {
                        const ex = tip.x - fx, ey = tip.y - fy, el = Math.hypot(ex, ey) || 1, ux = ex / el, uy = ey / el, len = 11;
                        const wing = (k: number) => { const c = Math.cos(k), si = Math.sin(k);return `${tip.x - len * (ux * c - uy * si)} ${tip.y - len * (uy * c + ux * si)}`; };
                        path.setAttribute('d', `M${wing(.5)} L${tip.x} ${tip.y} L${wing(-.45)}`);
                    };
                    if (head) headAt(head, z, mx, my);
                    if (tail) headAt(tail, a, nx, ny);
                    if (lab) {
                        const m = shaft.getPointAtLength(shaft.getTotalLength() / 2), dx = z.x - a.x, dy = z.y - a.y, l = Math.hypot(dx, dy) || 1;
                        // To the left of the way it goes (above a rightward arrow), clear of the stroke.
                        lab.style.left = `${m.x + dy / l * 14}px`;lab.style.top = `${m.y - dx / l * 14}px`;
                    }
                };
                const local = () => { const bb = shaft.getBBox();return new DOMRect(bb.x, bb.y, bb.width, bb.height); };
                const item: Drawn = {spec, paths: [shaft, ...(head ? [head] : []), ...(tail ? [tail] : [])], label: lab, place, local};
                if (spec.id) b.items.set(spec.id, item);
                b.all.push(item);
                place();
                await traceStroke(shaft, r);
                if (head) await traceStroke(head, r, 2.5);
                if (tail) await traceStroke(tail, r, 2.5);
                followView(b);
                if (lab) await typeLabel(lab, spec.label!, r);
            } else if (spec.type === 'path' && (spec.points?.length ?? 0) >= 2) {
                // A free stroke (a smile, a wave, a curve): through its points on its group's grid, smoothed.
                const path = newPath('ai-draw-stroke', ink);b.svg.append(path);
                const place = () => { const f = frameOf(b, spec);path.setAttribute('d', smoothPath(spec.points!.map(([x = 0, y = 0]) => ({x: f.left + x / 100 * f.width, y: f.top + y / 100 * f.height})), spec.closed)); };
                const local = () => { const bb = path.getBBox();return new DOMRect(bb.x, bb.y, bb.width, bb.height); };
                const item: Drawn = {spec, paths: [path], label: null, place, local};
                if (spec.id) b.items.set(spec.id, item);
                b.all.push(item);
                place();
                await traceStroke(path, r);
            } else if (spec.type === 'text' && spec.label) {
                const lab = newLabel(b, `ai-draw-text${spec.near ? ' beside' : ''}`, ink);
                // Laid out like a shape; or `near` something: just right of it, level with it.
                const local = () => {
                    if (!spec.near) return boxOf(b, spec);
                    const w = lab.offsetWidth, h = lab.offsetHeight;
                    return w ? new DOMRect(lab.offsetLeft, lab.offsetTop - h / 2, w, h) : null;
                };
                const place = () => {
                    if (!spec.near) {
                        const l = boxOf(b, spec);
                        if (l) { lab.style.left = `${l.left + l.width / 2}px`;lab.style.top = `${l.top + l.height / 2}px`;lab.style.scale = String(zoomOf(b, spec)); }
                        return;
                    }
                    const n = linkEnd(spec.near);
                    lab.style.left = `${n ? n.cx + n.w / 2 + 8 : b.laid.w / 2}px`;lab.style.top = `${n ? n.cy : b.laid.h - 14}px`;
                };
                const item: Drawn = {spec, paths: [], label: lab, place, local};
                if (spec.id) b.items.set(spec.id, item);
                b.all.push(item);
                place();
                const p0 = lab.getBoundingClientRect();
                await glide(p0.left, p0.top + p0.height / 2, r, 260);
                await typeLabel(lab, spec.label, r);
                if (!spec.near) { nodeHandle(b, spec);placeAll(b); }
            }
        }
    } finally {
        drawingArrow = false;letGo();
    }
    if (!holding) window.setTimeout(() => { if (!holding && !drawingArrow) restPointer(); }, REST_MS);
}

/**
 * Rub out drawn things as with an eraser: the pointer scrubs back and forth over each while it fades. The links
 * and text joined to one go with it, and what is in a group goes with the group; what stays is laid out again.
 */
async function eraseSketch(ids: string[], r: number) {
    const b = sketch;
    if (!b?.el.isConnected || !ids.length) return;
    const gone = new Set(ids.filter(id => b.items.has(id)));
    if (!gone.size) return;
    // What is in a group that goes, goes too (and what is in that, and so on).
    for (let grew = true; grew;) {
        grew = false;
        for (const e of b.specs) if (e.id && e.group && gone.has(e.group) && !gone.has(e.id)) { gone.add(e.id);grew = true; }
    }
    const inGone = (e: DrawSpec) => !!e.group && gone.has(e.group);
    const joined = (item: Drawn) => [item.spec.start, item.spec.end, item.spec.near].some(e => e && gone.has(e));
    const going = b.all.filter(item => (item.spec.id && gone.has(item.spec.id)) || joined(item) || inGone(item.spec));
    const letGo = await takeHand();
    drawingArrow = true;
    try {
        alive(r);
        for (const item of going) {
            alive(r);
            const l = item.local();
            const parts: Element[] = [...item.paths, ...(item.label ? [item.label] : [])];
            if (l && l.width + l.height > 0 && parts.length) {
                const tl = toScreen(b, l.left, l.top), br = toScreen(b, l.right, l.bottom), pad = 6;
                const x0 = tl.x - pad, x1 = br.x + pad, y0 = tl.y - pad, h = br.y - tl.y + 2 * pad;
                await glide(x0, y0, r, 220);
                // Back and forth, a little lower each pass, as an eraser goes over a mark.
                const passes = 5, dur = hurry ? 1 : 650, t0 = performance.now();
                for (;;) {
                    alive(r);
                    const t = Math.min(1, (performance.now() - t0) / dur), u = t * passes, leg = Math.floor(u), f = u - leg;
                    pos.x = leg % 2 ? x1 - (x1 - x0) * f : x0 + (x1 - x0) * f;
                    pos.y = y0 + h * Math.min(1, (leg + f) / passes);paintPointer();
                    for (const el of parts) (el as HTMLElement).style.opacity = String(1 - t);
                    if (t >= 1) break;
                    await new Promise(res => requestAnimationFrame(res));
                }
            }
            for (const el of parts) el.remove();
            b.groups.get(item.spec)?.remove();b.groups.delete(item.spec);
            b.hits.get(item.spec)?.remove();b.hits.delete(item.spec);
        }
    } finally {
        drawingArrow = false;letGo();
    }
    b.all = b.all.filter(item => !going.includes(item));
    b.specs = b.specs.filter(spec => !going.some(item => item.spec === spec));
    for (const item of going) if (item.spec.id && b.items.get(item.spec.id) === item) b.items.delete(item.spec.id);
    layoutBoard(b);
    if (!holding) window.setTimeout(() => { if (!holding && !drawingArrow) restPointer(); }, REST_MS);
}

/**
 * The learner may move a note, as they move the variables box: drag it anywhere; arrows from it follow. A moved
 * note is theirs to keep in place: the presenter's later notes are placed around it.
 */
function makeMovable(note: HTMLElement) {
    note.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        e.preventDefault();e.stopPropagation();note.setPointerCapture(e.pointerId);note.classList.add('dragging');
        const r = note.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
        const move = (ev: PointerEvent) => {
            // No button down: the release went unseen (let go outside the window), so this is a hover, not a drag.
            if (!ev.buttons) { up();return; }
            note.dataset.moved = '1';
            note.style.left = `${Math.max(0, Math.min(innerWidth - r.width, ev.clientX - dx))}px`;
            note.style.top = `${Math.max(0, Math.min(innerHeight - r.height, ev.clientY - dy))}px`;
            for (const redraw of arrowsFrom.get(note) ?? []) redraw();
        };
        const up = () => {
            note.removeEventListener('pointermove', move);note.removeEventListener('pointerup', up);note.removeEventListener('pointercancel', up);note.removeEventListener('lostpointercapture', up);
            // Where it was left, kept beside what it is about: it scrolls with it from here on.
            if (note.dataset.moved) reanchor.get(note)?.();
            note.classList.remove('dragging');
        };
        note.addEventListener('pointermove', move);
        note.addEventListener('pointerup', up);note.addEventListener('pointercancel', up);note.addEventListener('lostpointercapture', up);
    });
}
/** Wipe the notes: they fade away (the board stays; `all` wipes it too). */
function eraseNotes(all = false) {
    const going = all ? [...notes, ...board] : notes;
    if (sketch && going.includes(sketch.el)) sketch = null;
    notes = [];if (all) { board = [];noteByText.clear();closeAnimations(); }
    for (const n of going) { n.classList.add('fading');window.setTimeout(() => n.remove(), 700); }
}
/**
 * Send a note to the board: it slides to the top left of the view, under the notes already there, and stays.
 * Arrows from it follow it there.
 */
/** The board's next line: the top left of the view, below its own corner buttons, under the lines already there. */
function boardSlot(): {x: number; y: number} {
    const view = state.renderer?.domElement.getBoundingClientRect() ?? new DOMRect(0, 0, innerWidth, innerHeight);
    return {x: view.left + 16, y: board.reduce((top, n) => Math.max(top, n.getBoundingClientRect().bottom + 8), view.top + 52)};
}
async function sendToBoard(note: HTMLElement, r: number) {
    if (board.includes(note)) return;
    notes = notes.filter(n => n !== note);
    const slot = boardSlot();
    board.push(note);note.classList.add('boarded');
    note.style.transition = 'left .65s cubic-bezier(.4, 0, .2, 1), top .65s cubic-bezier(.4, 0, .2, 1), opacity .3s, transform .3s';
    note.style.left = `${slot.x}px`;note.style.top = `${slot.y}px`;
    const t0 = performance.now();
    while (!hurry && performance.now() - t0 < 700) {
        alive(r);
        for (const redraw of arrowsFrom.get(note) ?? []) redraw();
        await new Promise(res => requestAnimationFrame(res));
    }
    note.style.transition = '';
}

/**
 * Move a parameter slider to `value` as a person would: onto its thumb, press, drag smoothly along the track while
 * the view follows, release. Off screen (its panel folded), it just takes the value.
 */
async function dragParamTo(id: string, value: number, r: number) {
    const s = state.sceneSliders[id] as unknown as {value: number; min: number; max: number; step?: number} | undefined;
    if (!s) return;
    const to = Math.max(s.min, Math.min(s.max, value)), from = Number(s.value), input = paramInput(id);
    if (!input || s.max <= s.min || hurry) { setSliderValue(id, to);return; }
    const thumb = 14, at = (v: number) => { const rr = input.getBoundingClientRect(), t = (v - s.min) / (s.max - s.min);return {x: rr.left + thumb / 2 + t * (rr.width - thumb), y: rr.top + rr.height / 2}; };
    const start = at(from);
    await glide(start.x, start.y, r);
    ensurePointer().classList.add('pressed');await sleep(180);
    const dur = Math.min(1800, 500 + Math.abs(to - from) / (s.max - s.min) * 1600), t0 = performance.now();
    for (;;) {
        alive(r);
        const t = Math.min(1, (performance.now() - t0) / dur), e = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        let v = from + (to - from) * e;
        if (s.step) v = Math.round(v / s.step) * s.step;
        setSliderValue(id, v);
        const p = at(v);pos.x = p.x;pos.y = p.y;paintPointer();
        if (t >= 1) break;
        await new Promise(res => requestAnimationFrame(res));
    }
    setSliderValue(id, to);
    await sleep(160);ensurePointer().classList.remove('pressed');
    await sleep(300);   // the view settles before the words about it
}

// ── Speaking ──

function speak(text: string, into: HTMLElement, r: number, voice: SpeechVoice | null = null): Promise<void> {
    return new Promise<void>(res => {
        let finished = false;
        const end = () => { if (!finished) { finished = true;res(); } };
        into.textContent = text;
        const words = fadeLetters(into, 130);
        // The chat keeps the end of what is said in view (stayAtBottom). Too long to be seen whole, it is followed word by word.
        const chat = into.closest<HTMLElement>('#chat-messages');
        let k = 0;
        const follow = () => { if (r !== run || finished || k >= words.length) return;words[k++]!.scrollIntoView({block: 'nearest'});window.setTimeout(follow, 130); };
        if (chat && into.offsetHeight > chat.clientHeight - 30) follow();
        const speakNow = window.algebenchSpeakText;
        // The next beat waits for the speech's own end (a failed or cut-off stream reports one too), however long
        // its voice takes to prepare and say: no guess at its length.
        if (speakNow) speakNow(text, () => { rushLetters(into);end(); }, 'presenter', voice);
        else window.setTimeout(() => { rushLetters(into);end(); }, Math.max(1500, text.split(/\s+/).length * 260));
    });
}

/** How long after a beat starts writing its voice starts. */
const VOICE_LAG_MS = 350;

// ── Playing a walk-through ──

/** What the expert is told about the view: the lesson around it, what is on screen, and the run's states. */
function describeView(question: string, codeMode: CodeMode = 'off', structureMode: CodeMode = 'off') {
    const ctx = window.algebenchBuildChatContext?.();
    const scene = sceneNow() as (Scene & {markdown?: string; title?: string}) | undefined;
    const step = scene?.steps?.[state.currentStepIndex] as {title?: string; description?: string; descriptionExpr?: string; prompt?: string} | undefined;
    // What the lesson's author told the tutor (what to lead the learner to, what not to give away) binds a walk-through too.
    const told = [(scene as {prompt?: string} | undefined)?.prompt, step?.prompt].filter(Boolean).join('\n').slice(0, 4000);
    const lesson = [`Lesson: ${ctx?.lessonTitle ?? ''}`, `Scene: ${scene?.title ?? ''}`, step ? `Step: ${step.title ?? ''}${step.description ? ` (${step.description})` : ''}` : '',
        told ? `Author's instructions for the tutor (follow them):\n${told}` : '', (scene?.markdown ?? '').slice(0, 3500)].filter(Boolean).join('\n');
    const rt = ctx?.runtime as {currentCaption?: string; screenValues?: string[]; simulationState?: string} | undefined;
    // The code's Structure diagram, by its shapes: what an animation can reuse (the expert making it gets it whole).
    const shapes = structureSummary(codeView()?.file.structure);
    const view = [rt?.currentCaption ? `Caption: ${rt.currentCaption}` : '', rt?.screenValues?.length ? `Values on screen:\n${rt.screenValues.join('\n')}` : '',
        rt?.simulationState ? `State:\n${rt.simulationState.slice(0, 2500)}` : '',
        shapes ? `The code's structure diagram (an animation may reuse these shapes):\n${shapes}` : ''].filter(Boolean).join('\n');
    // The run's states, read off the table the step caption comes from (dataTable('t', frame, 'col')).
    const frames: {n: number; text: string; state: string}[] = [];
    const s = playbackSlider(), m = /dataTable\(\s*'([^']+)'\s*,\s*frame\s*,\s*'([^']+)'\s*\)/.exec(step?.descriptionExpr ?? '');
    const rows = m ? ((scene as {data?: Record<string, unknown>} | undefined)?.data?.[m[1]!] as Record<string, unknown>[] | undefined) : undefined;
    // A walk-through without code is about no file (its replay must not carry an earlier one's).
    codePath = '';
    const code = codeMode !== 'off' ? codeTargets() : [];
    const struct = structureMode !== 'off' ? structTargets() : [];
    if (s && Array.isArray(rows)) for (let n = s.min; n <= s.max && n < rows.length; n++)
        frames.push({n, text: String(rows[n]?.[m![2]!] ?? '').slice(0, 400), state: frameState(rows[n], m![2]!, code.length > 0)});
    // The code alone: the view's own things stay out, but the run's slider and caption, which say where it is.
    // So with the structure diagram alone (its tab fullscreen over the view, or asked for so).
    const alone = (codeMode === 'only' && code.length) || (structureMode === 'only' && struct.length);
    const viewTargets = presentTargets().filter(t => !alone || t.ref === 'slider' || t.ref === 'caption');
    const cast = forExpert();
    return {question, lesson, view, frames, frame: s && frames.length ? s.value : -1, targets: [...struct, ...code, ...viewTargets].slice(0, 400), on_view: onView(),
        code_mode: code.length ? codeMode : 'off', structure_mode: struct.length ? structureMode : 'off', ...liveContext(), ...(cast.length ? {participants: cast} : {}),
        // The learner's style for the presenter, on top of its character.
        ...(presenterStyleNow() ? {presenter_style: presenterStyleNow()} : {})};
}

/** What is asked of the expert, with the code and the diagram as the learner has them set and open. */
const viewFor = (question: string, code: CodeMode, structure: CodeMode) => structureFullscreen() ? describeView(question, code === 'off' ? 'off' : 'with', 'only')
    : describeView(question, presentCodeSetting() === 'auto' ? code : presentCodeSetting() as CodeMode, structure);

/** The open file's structure diagram, as targets: each shape, element, link, pointer and range that shows. */
function structTargets(): Target[] {
    const s = structureForPresenter(), path = codeView()?.file.path ?? '';
    // The lesson's own diagram, then each generated illustration on the tab (`<id>/` before its addresses).
    const own = s ? structureTargets(s.rendered).map(t => ({ref: `struct:${t.address}`, about: `structure diagram of ${s.path}: ${t.about}`})) : [];
    const made = illustrationsForPresenter().flatMap(ill => structureTargets(ill.rendered, 80).map(t => ({ref: `struct:${ill.id}/${t.address}`,
        about: `illustration "${ill.title || 'untitled'}" of ${path}: ${t.about}`})));
    return [...own, ...made];
}

/** The code an animation may follow: the file the Code panel has (running or open), its lines; none without code. */
function animationCode(): {path: string; lines: string[]} | null {
    const c = codeForPresenter();
    return c ? {path: c.path, lines: c.lines} : null;
}

/** The code's lines, as targets: the file executing now (round the running line, when it is long). */
function codeTargets(): Target[] {
    const code = codeForPresenter();
    if (!code) return [];
    codePath = code.path;
    const at = code.running[0] ?? 1, n = code.lines.length;
    const from = n <= MAX_CODE_LINES ? 1 : Math.max(1, Math.min(n - MAX_CODE_LINES + 1, at - MAX_CODE_LINES / 2));
    const to = Math.min(n, from + MAX_CODE_LINES - 1);
    const out: Target[] = [];
    for (let line = from;line <= to;line++) {
        const text = code.lines[line - 1]!.trimEnd();
        out.push({ref: `code:${line}`, about: `${code.path} line ${line}${code.running.includes(line) ? ' (running now)' : ''}: ${text.trim() ? text.slice(0, 200) : '(blank)'}`});
    }
    return out;
}

/** What earlier walk-throughs left on the view (it stays until the presenter wipes it): notes, board lines, shapes. */
function onView() {
    const here = (n: Element) => n.isConnected && !n.classList.contains('fading');
    const texts = (list: Element[]) => [...noteByText].filter(([, n]) => list.includes(n) && here(n)).map(([t]) => t.slice(0, 200)).slice(0, 40);
    const drawn = sketch && here(sketch.el) ? sketch.all.filter(d => d.spec.id).slice(0, 80).map(({spec}) => ({
        id: spec.id!.slice(0, 40), type: spec.type, label: (spec.label ?? '').slice(0, 120),
        joins: (spec.start && spec.end ? [spec.start, spec.end] : spec.near ? [spec.near] : spec.group ? [spec.group] : []).map(j => j.slice(0, 120)),
    })) : [];
    // The animation left on the view is listed with the shapes, by its one name, and rubbed out by it.
    const anim = animations.find(o => !o.closed && !o.pinned);
    if (anim) drawn.push({id: ANIMATION_ID, type: 'animation', label: (anim.el.querySelector('.sv-anim-title')?.textContent ?? '').slice(0, 120), joins: []});
    return {notes: texts(notes), board: texts(board), drawn};
}

/**
 * A state's values, from its row of the run's table: what the presenter needs to talk about a state it moves to,
 * as it has the values on screen for the one shown. The caption column and the view's own bookkeeping (tooltips,
 * line links, status) are left out.
 */
function frameState(row: Record<string, unknown> | undefined, caption: string, withLine = false): string {
    if (!row) return '';
    // The line it runs, only when the walk-through may point at the code.
    const skip = new Set([caption, ...(withLine ? [] : ['line']), 'status', 'running', 'message']);
    const parts: string[] = [];
    for (const [k, v] of Object.entries(row)) {
        if (skip.has(k) || /^(tip_|ln_)/.test(k) || v === '' || v === null || typeof v === 'object' && !Array.isArray(v)) continue;
        parts.push(`${k}=${Array.isArray(v) ? `[${v.map(x => typeof x === 'object' ? JSON.stringify(x) : String(x)).join(', ')}]` : String(v)}`);
    }
    return parts.join(', ').slice(0, 700);
}

let playing = false, narratingRun = 0;
/** The chat's walk-through is under way, or one that narrates: not the live voice's own, which keeps nobody silent. */
export const presenting = () => playing && !walk;
/** A walk-through narrating playback is about the state it began at: the learner moving the run ends it. */
export function stopNarrating() { if (playing && narratingRun === run) stopPresenting(); }
// The chat message whose walk-through is playing: its speaker shows it, and stops it.
let playingMsg: HTMLElement | null = null;
const markPlaying = (msg: HTMLElement | null) => { playingMsg?.classList.remove('presenting-now');playingMsg = msg;msg?.classList.add('presenting-now'); };

/**
 * Answer `question` as a walk-through. Resolves to what was said, as far as it got when stopped: '' when there was
 * nothing to present, null when it was stopped before its first word. `joinHistory`: add the question and answer to the chat's history (the chat records them itself
 * when it asked for the walk-through).
 */
/**
 * What a walk-through has said so far, as the chat's history keeps it: each beat's words, with what it wrote on the
 * scratchpad or the board, so a follow-up question can refer to it.
 */
function transcript(body: HTMLElement, beats: string[]): string {
    // Beats done carry their notes; a beat cut off mid-sentence counts as far as it was spoken.
    const lines = [...body.querySelectorAll('.ai-present-line')].map(l => l.textContent ?? '');
    return lines.map((l, i) => beats[i] ?? l).join(' ').replace(/\s+/g, ' ').trim();
}

/**
 * Present `question` as a walk-through in a new chat bubble. ``onProgress`` hears the transcript after each beat, so
 * the chat's history holds what was said even while it plays (a follow-up asked mid-walk-through sees it).
 */
export async function presentQuestion(question: string, {joinHistory = true, narrating = false, onProgress, code = 'off', structure = 'off', asked = ''}: {joinHistory?: boolean; narrating?: boolean; onProgress?: (said: string) => void; code?: CodeMode;
    /** Whether it points at the open file's structure diagram (the Code panel's Structure tab, brought into view). */
    structure?: CodeMode;
    /** The learner's own words, when `question` is the chat agent's rewording of them (who they asked to speak). */
    asked?: string} = {}): Promise<string | null> {
    if (soloOn()) return null;   // the live voice presents by itself (ownPresentation)
    // Narrating playback: the run moves on by itself, so the walk-through stays at the state on screen (no slider
    // moves, no pause) and starts on a clean board; the run moving on ends it.
    if (narrating) { eraseNotes(true); }
    const r = begin(!narrating);narratingRun = narrating ? r : 0;
    // Who is in the session as it is asked: the beats are spoken as they were then, and a replay as the first time.
    const start: Start = {scene: state.currentSceneIndex, step: state.currentStepIndex, frame: playbackSlider()?.value ?? -1, cast: participants()};
    const add = window.addChatMessage;
    const msg = add('assistant', '');
    markPlaying(msg);
    const body = (msg.querySelector('.msg-body') ?? msg) as HTMLElement;
    body.classList.add('ai-present-msg');
    body.innerHTML = '<div class="chat-loading"><span></span><span></span><span></span></div>';
    let steps: Beat[] | null = null;
    let heard: string[] = [];
    try {
        // Stopped while the walk-through is still being fetched: the wait ends now, and its answer is left unread.
        // The Structure tab fullscreen over the view: the diagram alone (with the code's lines when asked for them).
        const view = viewFor(question, code, structure);
        const request = invokeExpert('scene_present', view.participants && asked.trim() ? {...view, asked: asked.slice(0, 2000)} : view);
        request.catch(() => {});
        const out = await Promise.race([request, new Promise<never>((_, reject) => { stopFetch = () => reject(new Stopped()); })])
            .finally(() => { stopFetch = null; }) as {result?: {steps: Beat[]}; reason?: string};
        alive(r);
        // The file its code refs point into, kept for a replay (a later walk-through may be about another).
        (start as Start).code = codePath;
        if (!out.result) { body.textContent = out.reason ?? 'No walk-through came back.';return ''; }
        body.replaceChildren();
        // The presenter muted: its beats are the lead's, who stands in for it (and so in a replay).
        steps = withLead(narrating ? out.result.steps.map(b => ({...b, frame: -1, slider: ''})) : out.result.steps, start.cast);
        // Animations asked for now, while the first beats play, so each is ready by its beat.
        for (const b of steps) if (b.animate?.trim()) b._anim = requestAnimation({topic: b.animate, context: animationContext(question, b.say), structure: codeView()?.file.structure, code: animationCode()});
        const said = transcript(body, await playBeats(steps, body, r, beats => { heard = beats;onProgress?.(transcript(body, beats)); }, start.cast));
        addReplay(body, steps, start);
        if (joinHistory) window.algebenchRecordChatTurn?.(question, said);
        return said;
    } catch (e) {
        if (!(e instanceof Stopped)) { body.textContent = (e as Error).message || 'The walk-through failed.';return ''; }
        // Stopped (the learner typed on, Esc, a scene change): what was said so far stands. Stopped while it was
        // still being fetched, it leaves no bubble behind, never its loading dots; stopped once it came back but
        // before its first word, the bubble stays with its Replay, so the answer is not lost.
        body.querySelector('.chat-loading')?.remove();
        const spoken = transcript(body, heard);
        if (!spoken && steps?.length) { body.replaceChildren(Object.assign(document.createElement('span'), {className: 'ai-present-stopped', textContent: 'Stopped before it began.'}));addReplay(body, steps, start);return null; }
        if (!spoken) msg.remove();
        else if (joinHistory) window.algebenchRecordChatTurn?.(question, spoken);
        if (spoken && steps) addReplay(body, steps, start);
        return spoken || null;
    } finally {
        end(r);
    }
}

/** A walk-through's start: a new run, the pointer's mode on, the lesson's own playback paused (unless it narrates it). */
function begin(pause = true): number {
    if (walk) { walk = null;ownChanged(); }
    hurry = false;   // the live voice's own gives way: one presentation at a time
    const r = ++run;
    for (const o of animations) o.player.stop();   // one left playing by the walk-through before
    playing = true;document.body.classList.add('ai-presenting');
    if (pause) window.dispatchEvent(new CustomEvent('algebench:playbackpause'));
    return r;
}
function end(r: number) {
    if (r !== run) return;
    markPlaying(null);
    playing = false;beatRefs = [];unhover();document.body.classList.remove('ai-presenting');spotlightBeat = false;drawRing(null);pointer?.classList.remove('on', 'pressed');
    // What was written and drawn stays, its animation too: the presenter wipes it on a later walk-through when it's done with it.
}

/** What a beat puts on the view, as words: what it wrote, drew and rubbed out. */
function shownBy(beat: Beat): string {
    const wrote = [beat.write, ...(beat.board ?? [])].filter(Boolean);
    // The shapes by their labels, the links by their ends.
    const drew = (beat.draw?.elements ?? []).map(e => LINKS.has(e.type) && e.start ? `${e.start} ${e.type === 'line' || e.heads === 'none' ? '-' : e.heads === 'both' ? '<->' : e.heads === 'start' ? '<-' : '->'} ${e.end}` : `${e.type} "${e.label || e.id || ''}"`);
    const rubbed = beat.erase_draw?.length ? ` [erased: ${beat.erase_draw.join(', ')}]` : '';
    return rubbed + (wrote.length ? ` [wrote: ${wrote.join(' | ')}]` : '') + (drew.length ? ` [drew: ${drew.join(', ')}]` : '');
}

/** Play the beats, each line said into `body`; resolves to what was said. */
/** `unsaid`: only what the beats show; somebody else says them, in their own time (the live voice). */
/** Play the beats; returns each beat's words with what it wrote, and tells ``onBeat`` the same after each beat. */
async function playBeats(steps: Beat[], body: HTMLElement, r: number, onBeat?: (said: string[]) => void, cast: readonly Participant[] = [], unsaid = false): Promise<string[]> {
    const viewport = state.renderer?.domElement.getBoundingClientRect();
    if (viewport && pos.x < 0) { pos.x = viewport.left + viewport.width / 2;pos.y = viewport.top + viewport.height * .4;paintPointer(); }
    ensurePointer();   // shown as it first moves, not resting in the middle of the view before
    const said: string[] = [];
    // The first beat's voice is fetched while its slider and code are set up.
    // Who says a beat, and in what voice: the presenter (null), or an invited participant as it was configured.
    const who = (b: Beat | undefined) => speakerOf(b?.speaker, cast);
    if (steps[0]?.say && !unsaid) window.algebenchPrepareSpeech?.(steps[0].say, voiceOf(who(steps[0])));
    for (const [at, beat] of steps.entries()) {
        alive(r);
        const speaker = who(beat);
        // Known before the run moves, so a camera following the changes frames them with it.
        beatRefs = [beat.target, ...(beat.together ?? []), beat.write ? beat.write_near : '', beat.arrow_from, beat.arrow_to].filter((x): x is string => !!x);
        if (beat.frame >= 0) await dragSliderTo(beat.frame, r);
        if (beat.slider?.startsWith('slider:') && typeof beat.slider_to === 'number') await dragParamTo(beat.slider.slice(7), beat.slider_to, r);
        spotlightBeat = !!beat.spotlight && !!beat.target && beat.mark !== 'point';
        drawRing(null);
        // Code it points at: the panel shown and scrolled to it first, so the pointer goes where it now is.
        await revealCodeFor(beat);
        // So is the structure diagram: its tab opened, and the part scrolled to.
        await revealStructureFor(beat);
        alive(r);
        if (beat.erase) eraseNotes();
        // Tidying the board before going on: notes named by their text are wiped, or slide to the top-left stack.
        for (const t of beat.erase_notes ?? []) {
            const n = noteByText.get(noteKey(t));
            if (!n?.isConnected) continue;
            // Its arrows go with it: from a note no longer there, they point from nothing.
            const going = [n, ...(arrowEls.get(n) ?? [])];
            notes = notes.filter(x => !going.includes(x as never));board = board.filter(x => x !== n);
            for (const el of going) { el.classList.add('fading');window.setTimeout(() => el.remove(), 700); }
        }
        if (beat.erase_draw?.includes(ANIMATION_ID)) closeAnimations();
        if (beat.erase_draw?.length) await eraseSketch(beat.erase_draw, r);
        // The camera, when it follows the changes, on all this beat shows before anything is placed on the view.
        await focusNow();
        alive(r);
        const line = document.createElement('p');line.className = 'ai-present-line';body.append(line);
        // A participant's line is tagged with its name, in its colour; its words go in a span of their own.
        let sayInto: HTMLElement = line;
        if (speaker) {
            line.classList.add('ai-present-guest');line.style.setProperty('--speaker-hue', String(speaker.hue));
            sayInto = document.createElement('span');line.append(speakerTag(speaker), sayInto);
        }
        // Talking while writing, as at a board: the beat ends when both are done. The writing starts first and the
        // voice a moment after it (board lines included), not once it is done: its audio was fetched during the
        // beat before, and the next beat's is asked for now.
        const writes = !!beat.write || !!beat.board?.length;
        const words = (writes ? sleep(VOICE_LAG_MS) : Promise.resolve()).then(() => r === run && !unsaid ? speak(beat.say, sayInto, r, voiceOf(speaker)) : undefined);
        if (steps[at + 1]?.say && !unsaid) window.algebenchPrepareSpeech?.(steps[at + 1]!.say, voiceOf(who(steps[at + 1])));
        // Kept on the board: a note written earlier slides up there; a line not written yet is written there.
        for (const t of beat.board ?? []) {
            const n = noteByText.get(noteKey(t));
            if (n instanceof HTMLElement && n.isConnected && !n.classList.contains('fading')) await sendToBoard(n, r);
            else await typeNote(t, '', r, true, beat.color);
        }
        // What it writes, then an arrow from it (or from what it names) to what it points out.
        const noted = beat.write ? typeNote(beat.write, beat.write_near || beat.target, r, false, beat.color, beat.write_side ?? '') : Promise.resolve(null);
        const sketched = noted.then(async note => { if (beat.draw?.elements?.length) await drawSketch(beat.draw, beat.color ?? '', r);return note; });
        const writing = sketched.then(async note => { if (beat.arrow_to) await arrowFor(note); });
        const arrowFor = async (note: HTMLElement | null) => {
            if (!beat.arrow_to) return;
            // Joining something drawn: a link on the board, whose ends are found again as the drawing is laid out
            // or dragged.
            const fromRef = beat.arrow_from || (note ? '' : beat.target);
            if (sketch?.el.isConnected && fromRef && [beat.arrow_to, fromRef].some(x => x.startsWith('draw:'))) {
                const end = (x: string) => x.startsWith('draw:') ? x.slice(5) : x;
                await drawSketch({elements: [{type: beat.arrow_kind === 'line' ? 'line' : 'arrow', heads: beat.arrow_kind === 'both' ? 'both' : '', start: end(fromRef), end: end(beat.arrow_to)}]}, beat.color ?? '', r);
                return;
            }
            const to = resolveTarget(beat.arrow_to);
            const from = beat.arrow_from ? resolveTarget(beat.arrow_from) : note ? note.getBoundingClientRect() : beat.target ? resolveTarget(beat.target) : null;
            // Read again on each redraw: a note the learner moves takes its arrow with it.
            const fromNow = () => beat.arrow_from ? arrowEnd(beat.arrow_from) : note ? note.getBoundingClientRect() : beat.target ? arrowEnd(beat.target) : null;
            // Named by what it joins, as a note is by its text: `on_view` lists it, and it can be kept or wiped by that name.
            const name = `arrow: ${beat.arrow_from || (note ? noteKey(beat.write ?? '') : beat.target)} -> ${beat.arrow_to}`;
            // Within the code: line to line through the margin, else (words in a line) bowed toward the right.
            const fromRef2 = beat.arrow_from || (note ? '' : beat.target), inCode = isCode(fromRef2) && isCode(beat.arrow_to) ? (isCode(fromRef2, true) && isCode(beat.arrow_to, true) ? 'lines' : 'words') : '';
            // To or from the view (a note counts as where it was written): hidden while the code is fullscreen.
            const fromView = beat.arrow_from ? onViewRef(beat.arrow_from) : note ? note.classList.contains('ai-on-view') : !beat.target || onViewRef(beat.target);
            if (from && to) await drawArrow(fromNow, () => arrowEnd(beat.arrow_to!), r, beat.arrow_from ? null : note, beat.color, beat.arrow_kind, name, inCode,
                isCode(fromRef2) || isCode(beat.arrow_to) || (!!note && isCode(beat.write_near || beat.target)), fromView || onViewRef(beat.arrow_to),
                isStruct(fromRef2) || isStruct(beat.arrow_to) || (!!note && isStruct(beat.write_near || beat.target)), [fromRef2, beat.arrow_to]);
        };
        const both = Promise.all([words, writing]).then(() => unsaid ? lingerShown() : undefined);
        // A stop can end the beat before both settle (the mark's wait throws first): their Stopped is expected then.
        both.catch(() => undefined);
        // A target this beat draws is marked once it is drawn, where it ends up (not where it was still being made).
        if ([beat.target, ...(beat.together ?? [])].some(t => t?.startsWith('draw:') && beat.draw?.elements?.some(e => e.id === t.slice(5)))) {
            await sketched;
            for (let t0 = performance.now(); !hurry && sketch?.glide && performance.now() - t0 < GLIDE_MS + 100;) await new Promise(res => requestAnimationFrame(res));
        }
        const marked = beat.together?.length ? [beat.target, ...beat.together].join('\n') : beat.target;
        // Its arrow, drawn now, starts or ends at the target: that shows it, without pointing at its middle first.
        const arrowShows = !beat.write && !!beat.arrow_to && [beat.arrow_from || beat.target, beat.arrow_to].includes(beat.target) && !!resolveTarget(beat.arrow_to);
        if (beat.target) await holdOn(marked, markFor(beat), r, both, beat.color, beat.together?.length ? '' : beat.part, arrowShows);
        else await both;
        alive(r);
        // An animation at this beat: played over the view, its steps said here as beats are, once the beat's own words are.
        if (beat.animate?.trim() && !unsaid) await animateBeat(beat, body, r, speaker);
        said.push(attributed(beat.say, speaker) + shownBy(beat));
        onBeat?.([...said]);
        await sleep(250);
    }
    return said;
}

type Start = {scene: number; step: number; frame: number; code?: string; cast?: Participant[]};
/**
 * A replay button under a walk-through, for a learner who missed it: the same beats again, from the state they
 * started at, without asking again. From another scene or step, it goes back to the one it was about first. The
 * message's speaker button replays it too (chat.ts reads `_replay`).
 */
function addReplay(body: HTMLElement, steps: Beat[], start: Start) {
    if (body.querySelector('.ai-present-replay')) return;
    const btn = document.createElement('button');btn.type = 'button';btn.className = 'ai-present-replay';
    btn.title = 'Play this walk-through again';
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg><span>Replay</span>';
    const msg = body.closest('.chat-msg') as (HTMLElement & {_replay?: () => void}) | null;
    const replay = async () => {
        const away = () => state.currentSceneIndex !== start.scene || state.currentStepIndex !== start.step;
        if (away()) {
            // The view moved on since: back to the step it was about, and let that render before the pointer moves.
            navigateTo(start.scene, start.step);
            if (away()) { btn.title = 'The step this was about is gone from the lesson';return; }
            await new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)));
        }
        stopPresenting();
        eraseNotes(true);
        const r = begin(), kept = [...body.childNodes];
        markPlaying(msg);
        body.replaceChildren();
        let whole = false;
        try {
            codePath = start.code ?? '';
            if (start.frame >= 0 && playbackSlider()?.value !== start.frame) await dragSliderTo(start.frame, r);
            await playBeats(steps, body, r, undefined, start.cast);
            whole = true;
        } catch (e) {
            if (!(e instanceof Stopped)) throw e;
        } finally {
            // Played through, the whole walk-through stays to read (even if the first time was cut short); stopped
            // partway, what was there before comes back.
            if (whole) body.append(btn);
            else body.replaceChildren(...kept);
            end(r);
        }
    };
    btn.addEventListener('click', () => void replay());
    if (msg) msg._replay = () => void replay();
    body.append(btn);
}

/** Stop the chat's walk-through now: the pointer goes, and so does the voice; what it wrote and drew stays. The live
 *  voice's own stays up while the learner asks something else (`halt` ends that too). */
export function stopPresenting(voiceTaken = false) { if (!walk) halt(voiceTaken); }
function halt(voiceTaken = false) {
    if (!playing) return;
    const own = !!walk;walk = null;hurry = false;
    run++;stopFetch?.();markPlaying(null);playing = false;beatRefs = [];unhover();document.body.classList.remove('ai-presenting');spotlightBeat = false;drawRing(null);pointer?.classList.remove('on', 'pressed');
    // Another voice taking over silences this one itself; stopping speech here would stop that voice's stream too.
    // The live voice's own has no speech here: what sounds is someone else's.
    if (!voiceTaken && !own && window.algebenchTTSActive?.()) window.algebenchStopTTS?.();
    if (own) ownChanged();
}

// ── The live voice's own presentation: the same beats, shown one at a time as it asks for them, and said by it ──

interface Walk {
    question: string; lesson: string;
    steps: Beat[]; at: number; start: Start;
    /** The parameters its beats move, as they were. */
    params: Record<string, number>;
    /** Its lines are put here and never shown: the live voice says them in its own words. */
    body: HTMLElement;
}
let walk: Walk | null = null;
/** The last one made, open or over: kept until another is made, to be read and shown again. */
let kept: Walk | null = null;
/** Fired when there is another one, another step of it shows, or it is over. */
export const OWN_EVENT = 'algebench:ownpresentation';
const ownChanged = () => { window.dispatchEvent(new CustomEvent(OWN_EVENT)); };
const headingOf = (b: Beat) => b.title?.trim() || (b.say.length > 60 ? `${b.say.slice(0, 60).replace(/\s+\S*$/, '')}…` : b.say);

/** The last presentation of the lesson on screen: its steps, the one showing (from 1; 0 when it is over). */
export const ownKept = (): {question: string; steps: {title: string; say: string}[]; at: number} | null => kept && kept.lesson === lessonId()
    ? {question: kept.question, steps: kept.steps.map(b => ({title: headingOf(b), say: b.say})), at: walk === kept ? kept.at + 1 : 0} : null;
/** Beats are shown one after another, however quickly they are asked for; `asks` counts them, `makes` the presentations. */
let showing: Promise<void> = Promise.resolve(), asks = 0, makes = 0;
/** What a beat marks stays pointed at this long before the pointer goes (the mark stays until the next beat). */
const LINGER_MS = 2200;
async function lingerShown() { for (let t = 0; !hurry && t < LINGER_MS; t += 100) await sleep(100); }

/** A beat for the live voice: what to say with it, what it shows, and where in the presentation it is. */
export interface OwnStep { step: number; of_steps: number; title: string; say: string; shows?: string; animation?: string[]; last?: true }

/** Have a presentation of `question` made, and show its first step. Throws what went wrong, in words. */
export async function ownPresentation(question: string, context = '', code: CodeMode = 'off', structure: CodeMode = 'off'): Promise<OwnStep> {
    const here = () => `${state.currentSceneIndex}/${state.currentStepIndex}`, asked = here(), make = ++makes;
    const about = context.trim() ? `${question}\n\n(What was talked about, for context: ${context.trim()})` : question;
    // One voice says it all: nobody else in the session is given a line. And it begins on a clean view, so that it can go back.
    const {participants: _p, roster: _r, live_voice: _v, live_character: _c, presenter_style: _s, on_view: _o, ...view} = viewFor(about.slice(0, 2000), code, structure) as ReturnType<typeof describeView> & Record<string, unknown>;
    const file = codePath;
    // Asked for the illustration alone: never the view instead of it.
    if (structure === 'only' && view.structure_mode === 'off') throw new Error('There is no illustration on the Illustration tab of the open file to present.');
    const out = await invokeExpert('scene_present', view, {timeoutMs: 120_000}).catch((e: unknown) => {
        throw e instanceof ExpertError && e.timedOut ? new Error('Making it took too long. Offer to try again.') : e;
    }) as {result?: {steps: Beat[]}; reason?: string};
    if (make !== makes) throw new Error('Another presentation was asked for meanwhile.');
    if (here() !== asked) throw new Error('The learner went to another step meanwhile, so it no longer fits. Start it again for this one.');
    if (presenting()) throw new Error('The chat is presenting now. Start again once it is over.');
    if (!out.result?.steps.length) throw new Error(out.reason ?? 'No presentation came back.');
    const steps = out.result.steps;
    for (const b of steps) if (b.animate?.trim()) b._anim = requestAnimation({topic: b.animate, context: animationContext(question, b.say), structure: codeView()?.file.structure, code: animationCode()});
    halt();
    const params: Walk['params'] = {};
    for (const b of steps) if (b.slider?.startsWith('slider:')) {
        const id = b.slider.slice(7), v = Number(state.sceneSliders[id]?.value);
        if (Number.isFinite(v)) params[id] = v;
    }
    const own: Walk = {question, lesson: lessonId(), steps, at: 0, params, body: document.createElement('div'),
        start: {scene: state.currentSceneIndex, step: state.currentStepIndex, frame: playbackSlider()?.value ?? -1, code: file}};
    window.dispatchEvent(new CustomEvent('algebench:playbackpause'));
    playing = true;walk = kept = own;
    return showOwn(own, 0);
}

/** Show the last one again from its first step, open or over. */
export const ownAgain = async (): Promise<OwnStep> => (await ownStep(1))!;

/** Open the last one again, on the step of the lesson it was made for. */
async function reopenOwn(): Promise<Walk> {
    const own = kept;
    if (!own || own.lesson !== lessonId()) throw new Error('There is no presentation yet. Start one with a question.');
    if (presenting()) throw new Error('The chat is presenting now. Try again once it is over.');
    const away = () => state.currentSceneIndex !== own.start.scene || state.currentStepIndex !== own.start.step;
    if (away()) {
        navigateTo(own.start.scene, own.start.step);
        if (away()) throw new Error('The step it was about is gone from the lesson.');
        await new Promise(res => window.setTimeout(res, 50));   // let it render before the pointer moves
    }
    halt();
    window.dispatchEvent(new CustomEvent('algebench:playbackpause'));
    // As if past its end: whichever step is shown now is come back to, from a clean view.
    own.at = own.steps.length;
    playing = true;walk = own;
    return own;
}

/** Go to a step of it (from 1), or `next` / `previous`; a step by its number opens one that is over again. Null once
 *  `next` has gone past the last: it is over. */
export async function ownStep(to: number | 'next' | 'previous'): Promise<OwnStep | null> {
    if (!walk && typeof to !== 'number') throw new Error(ownKept()
        ? 'Your presentation is over, or the learner ended it or went to another step. To repeat it: action start without a question, or goto for one step.'
        : 'No presentation is open. Start one with a question.');
    const own = walk ?? (Number.isInteger(to) && Number(to) >= 1 && Number(to) <= (kept?.steps.length ?? 1) ? await reopenOwn() : kept);
    if (!own) throw new Error('No presentation is open. Start one with a question.');
    const at = to === 'next' ? own.at + 1 : to === 'previous' ? own.at - 1 : to - 1;
    if (at === own.steps.length && to === 'next') { endOwn(false);return null; }
    if (!Number.isInteger(at) || at < 0 || at >= own.steps.length) throw new Error(`There are steps 1 to ${own.steps.length}${walk ? `; step ${own.at + 1} is showing` : ''}.`);
    return showOwn(own, at);
}

/** Where it is, while one is open. */
export const ownOpen = (): {step: number; of_steps: number} | null => walk && {step: walk.at + 1, of_steps: walk.steps.length};

/** End it; `wipe`: what it wrote and drew goes too. False when there was none. */
export function endOwn(wipe = true): boolean {
    makes++;   // one still being made is no longer wanted
    if (!walk) return false;
    halt();
    if (wipe) eraseNotes(true);
    return true;
}

async function showOwn(own: Walk, at: number): Promise<OwnStep> {
    const from = own.at, first = !own.body.dataset.shown, turn = ++asks;
    own.at = at;own.body.dataset.shown = '1';
    ownChanged();
    // What is still being shown is finished at once.
    hurry = true;
    for (const o of animations) o.player.stop();
    showing = showing.then(() => showBeat(own, first ? 0 : from, at, turn)).catch((e: unknown) => {
        if (turn === asks) hurry = false;
        if (!(e instanceof Stopped)) console.warn('[presentation]', e);
    });
    const beat = own.steps[at]!, shows = shownBy(beat).trim();
    // An animation tells its own steps: their words, when it is ready in time.
    const anim = beat._anim && await Promise.race([beat._anim.catch(() => null), new Promise<null>(res => window.setTimeout(() => res(null), 8000))]);
    const told = anim?.plan?.steps.map(s => s.say).filter(Boolean);
    return {step: at + 1, of_steps: own.steps.length, title: headingOf(beat), say: beat.say, ...(shows ? {shows} : {}), ...(told?.length ? {animation: told} : {}), ...(at === own.steps.length - 1 ? {last: true as const} : {})};
}

async function showBeat(own: Walk, from: number, at: number, turn: number): Promise<void> {
    if (walk !== own) return;
    const r = ++run;
    codePath = own.start.code ?? '';
    hurry = true;
    let k = from + 1;
    if (at <= from) {
        // Back: from a clean view, as it was when it began, up to there at once.
        eraseNotes(true);k = 0;
        for (const [id, v] of Object.entries(own.params)) setSliderValue(id, v);
        const s = playbackSlider();
        if (s && own.start.frame >= 0) setSliderValue(s.id, own.start.frame);
    }
    if (k < at) await playBeats(own.steps.slice(k, at), own.body, r, undefined, [], true);
    alive(r);
    hurry = turn !== asks;   // another is waiting: no time to lose
    const beat = own.steps[at]!;
    await playBeats([beat], own.body, r, undefined, [], true);
    if (hurry) return;
    if (beat.animate?.trim()) void animateBeat(beat, own.body, r, null, true).catch(() => undefined);
}

/**
 * What is marked, written or drawn on the code belongs to the walk-through's file: while the Code panel shows another
 * file (or another tab, or is closed) it is hidden, and it comes back with the file.
 */
function watchCodeFile() {
    window.setInterval(() => {
        const shown = shownCodePath();
        // Each against its own file: what an earlier walk-through left on another file keeps to that one.
        for (const el of document.querySelectorAll<HTMLElement | SVGElement>('.ai-on-code')) el.classList.toggle('ai-code-away', el.dataset.codePath !== shown);
        // The same for the structure diagram: shown while its tab shows that file's diagram.
        const diagram = shownStructurePath();
        for (const el of document.querySelectorAll<HTMLElement | SVGElement>('.ai-on-structure')) el.classList.toggle('ai-structure-away', el.dataset.structurePath !== diagram);
    }, 200);
}
/** Mark `el` as drawn on the open file's structure diagram: shown only while the Structure tab shows it. */
function onStructure(el: HTMLElement | SVGElement) { el.classList.add('ai-on-structure');el.dataset.structurePath = codeView()?.file.path ?? structureForPresenter()?.path ?? NO_FILE; }
/** Whether a ref is a part of the structure diagram. */
const isStruct = (ref: string | undefined): boolean => !!ref?.startsWith('struct:');
/** Mark `el` as drawn on the walk-through's file: shown only while the Code panel shows that file. */
function onCodeFile(el: HTMLElement | SVGElement) { el.classList.add('ai-on-code');el.dataset.codePath = codePath; }

// ── The switch ──

export const presenterOn = () => document.getElementById('presenter-toggle-btn')?.getAttribute('aria-pressed') === 'true';

/**
 * An animation that does the code's lines (animation-present.ts `followCode`): each step's lines brought into view in
 * the code panel and marked while it plays, and for the steps that matter most, the pointer goes to them and shows
 * them. A step on no line takes the mark away.
 */
let animCodeRun = 0;
/** The underlines an animation's step drew on its lines: they stay until the next step. */
let animUnderlines: SVGSVGElement[] = [];
function followAnimationCode(): void {
    const clear = () => { for (const u of animUnderlines) u.remove();animUnderlines = []; };
    window.addEventListener(ANIM_CODE_EVENT, e => {
        const d = (e as CustomEvent<AnimCodeDetail | null>).detail, n = ++animCodeRun;
        clear();
        if (!d) { markAnimationLines(null);return; }
        // The step waits for this (d.done): the code's pointer finishes and goes before the card's laser moves.
        void revealCodeLines(d.path, d.from, d.to).then(async ok => {
            if (!ok || n !== animCodeRun) return;
            markAnimationLines(d);
            if (!d.mark) return;
            const rows = Array.from({length: d.to - d.from + 1}, (_, k) => document.querySelector<HTMLElement>(`#dock-tab-code .code-source .code-line[data-line="${d.from + k}"] code`))
                .filter((x): x is HTMLElement => !!x).map(x => inkRect(x)).filter(r => r.width);
            if (!rows.length) return;
            const live = () => n === animCodeRun;
            // A mark drawn stroke by stroke, the hand tracing it as it goes; it stays until the next step.
            const draw = async (r: DOMRect, shape: 'underline' | 'circle') => {
                const g = markGeometry(r, shape);
                const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
                svg.setAttribute('class', `ai-pointer-ring ai-mark-${shape} on ai-on-code`);svg.setAttribute('aria-hidden', 'true');
                svg.dataset.codePath = d.path;   // gone while the panel shows another file
                svg.style.left = `${g.left}px`;svg.style.top = `${g.top}px`;svg.setAttribute('width', String(g.w));svg.setAttribute('height', String(g.h));
                document.body.append(svg);animUnderlines.push(svg);
                for (const d0 of g.strokes) {
                    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                    path.setAttribute('pathLength', '1');path.setAttribute('d', d0);svg.append(path);
                    if (live()) await pointerTrace(path, live);
                }
            };
            if (d.mark === 'underline') { for (const r of rows.slice(0, 3)) if (live()) await draw(r, 'underline'); }
            else if (d.mark === 'circle') {
                // One ring round the block's lines.
                const x0 = Math.min(...rows.map(r => r.left)), y0 = Math.min(...rows.map(r => r.top)), x1 = Math.max(...rows.map(r => r.right)), y1 = Math.max(...rows.map(r => r.bottom));
                await draw(new DOMRect(x0, y0, x1 - x0, y1 - y0), 'circle');
            } else { await pointerTo(rows[0]!.left + Math.min(rows[0]!.width, 160) / 2, rows[0]!.top + rows[0]!.height / 2);await sleep(500); }
            // The hand leaves the code before the step plays (the card's laser takes over).
            if (live()) pointerDone();
        }).finally(() => d.done());
    });
}

export function setupPresenter(): void {
    registerFocusItems(focusItems);
    followAnimationCode();
    const btn = document.getElementById('presenter-toggle-btn');
    if (!btn) return;
    // On by default: only turning it off is remembered.
    let on = true;
    try { on = localStorage.getItem(PREF_KEY) !== '0'; } catch { /* storage off: on */ }
    const paint = () => {
        btn.setAttribute('aria-pressed', String(on));btn.classList.toggle('active', on);
        btn.title = on ? 'AI presenter is on: questions about the view are answered as a walk-through with a pointer (click to turn off)'
            : 'AI presenter: answer questions about the view as a spoken walk-through with a laser pointer';
    };
    paint();
    btn.addEventListener('click', () => {
        on = !on;paint();
        try { localStorage.setItem(PREF_KEY, on ? '1' : '0'); } catch { /* storage off: this session only */ }
        if (!on) { window.dispatchEvent(new CustomEvent('algebench:learnerstop'));halt();eraseNotes(true); }
    });
    // Esc ends a walk-through; what it wrote and drew stays for the next one to build on or wipe. Esc with none
    // playing wipes it. A scene or step change ends it and wipes it: it was about the view that's gone.
    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        if (playing) { e.preventDefault();window.dispatchEvent(new CustomEvent('algebench:learnerstop'));halt(); } else if (notes.length || board.length || animations.some(o => !o.closed && !o.pinned)) eraseNotes(true);
    });
    window.addEventListener('algebench:navchange', () => { halt();eraseNotes(true); });
    watchCodeFile();
    // The code going fullscreen (or back) between beats: the spotlight drops (or regains) its holes on the view.
    new MutationObserver(() => { if (spot?.classList.contains('on')) fitSpotlight(spotRects); })
        .observe(document.body, {attributes: true, attributeFilter: ['class']});
    window.addEventListener('algebench:voice', e => { if ((e as CustomEvent<{owner: string}>).detail.owner !== 'presenter') stopPresenting(true); });
}

// ── Animation Presentation (structure/animation-present.ts) ──

/** The animations on the view now, closed when their walk-through ends. */
/**
 * The animations on the view. Like what the presenter draws, one stays after it plays, until the presenter rubs it
 * out (`erase_draw: ["animation"]`), the view is wiped (another scene or step, the presenter off, Esc), another
 * animation takes its place, or the learner closes it. A pinned one only goes with its ×.
 */
const animations: AnimationOverlay[] = [];
const ANIMATION_ID = 'animation';
function closeAnimations() { for (const o of animations.splice(0)) o.close(); }

/** What the animation expert is told about where it plays: the lesson, the question and the beat around it. */
function animationContext(question: string, said: string): string {
    const scene = sceneNow() as (Scene & {title?: string}) | undefined, code = codeView();
    return [`Lesson: ${state.lessonSpec?.title ?? ''}`, `Scene: ${scene?.title ?? ''}`, `The learner asked: ${question}`, `Just said: ${said}`,
        code ? `Code (${code.file.path}):\n${code.file.source.split('\n').slice(code.from - 1, code.to).join('\n').slice(0, 3000)}` : ''].filter(Boolean).join('\n');
}

/** Play a beat's animation over the view, each of its steps said into the walk-through's message in the beat's voice. */
async function animateBeat(beat: Beat, body: HTMLElement, r: number, speaker: Participant | null | undefined, unsaid = false): Promise<void> {
    const got = await (beat._anim ??= requestAnimation({topic: beat.animate!, context: animationContext('', beat.say), structure: codeView()?.file.structure, code: animationCode()}));
    alive(r);
    const host = document.getElementById('viewport');
    if (!got.plan || !host) { if (got.reason) console.info('[animation]', got.reason);return; }
    // In the view's top-left corner (under its toolbar), as small as its scene, never larger than the view.
    const overlay = openAnimationOverlay(host, got.plan, placeInView(host), {at: animationPlaceNow()});
    // It takes the place of the one before (openAnimationOverlay replaced it on the view).
    for (const o of animations.splice(0)) if (o !== overlay && !o.closed) o.close();
    animations.push(overlay);
    await playAnimation(overlay, async (text, _who, next) => {
        // Said by the live voice, in its own time: each step is given about as long as its words take.
        if (unsaid) { await sleep(Math.max(1500, text.split(/\s+/).length * 260));return; }
        const line = document.createElement('p');line.className = 'ai-present-line ai-present-anim';body.append(line);
        // Said in the beat's voice, so shown as the beat's lines are: a participant's tagged with its name, in its colour.
        let sayInto: HTMLElement = line;
        if (speaker) {
            line.classList.add('ai-present-guest');line.style.setProperty('--speaker-hue', String(speaker.hue));
            sayInto = document.createElement('span');line.append(speakerTag(speaker), sayInto);
        }
        if (next) window.algebenchPrepareSpeech?.(next, voiceOf(speaker));
        await speak(text, sayInto, r, voiceOf(speaker));
    }, () => r === run);
    alive(r);
}
