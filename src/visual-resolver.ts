/**
 * Read an illustration or an animation by reference, wherever it is kept (docs/visual-identity.md). A reference is an
 * id (`illustration-…`, `animation-…`) or an address, and either may go on to an element: `<reference>#buckets.2.n1`.
 *
 *   lesson/<lesson>/scenes/<scene>/steps/<step>/structure        the step's illustration
 *   lesson/<lesson>/scenes/<scene>/steps/<step>/illustrations/0  its further ones
 *   lesson/<lesson>/codeFiles/<file>/recipe | structure | illustrations/0
 *   notebooks/<notebook>/cells/<cell>/diagram | animation | question/… | options/<o>/… | evaluation/… | attempts/<e>/…
 *   pins/illustrations/<pin> · pins/animations/<pin>
 *   made/<id>                                                    made on this page, not kept yet
 *   visuals/<id>                                                 made in a learning plan's activity
 *
 * Each segment is URI-encoded; a scene, step, file or cell is named by its id, or by its position. Read-only, and no
 * copy or index of the content is kept: both kinds of reference end at the same stored JSON (for the open lesson, the
 * very object on screen), so what is returned is not to be changed.
 */
import { animationStore } from '/structure/animation-store.js';
import { illustrationStore } from '/structure/illustration-store.js';
import { normalizeDiagram } from '/structure/model.js';
import { notebookStore } from '/notebook/store.js';
import { lessonId } from '/lesson-id.js';
import { state } from '/state.js';
import { visualStore } from '/visual-store.js';
import { generatedVisual, isVisualId, lessonVisuals, notebookVisuals, stampLesson, visualIdOf, type VisualContent, type VisualKind, type VisualSlot } from '/visual-identity.js';

export interface ResolvedVisual {
    id: string;
    kind: VisualKind;
    /** Where it is kept: an address that resolves to it. */
    address: string;
    /** The content itself, as it is kept. */
    content: VisualContent;
    /** The element's own address in the diagram (an animation's: in its opening scene), when the reference names one. */
    element?: string;
    /** For a notebook's copy of a lesson's illustration: the one it was copied from. */
    copiedFrom?: string;
}

interface Pin { id: string }
export interface VisualSources {
    /** The lesson open now. */
    openLesson(): {id: string; spec: unknown} | null;
    /** Another lesson's JSON, its illustrations named; null when there is none. */
    lesson(id: string): Promise<unknown>;
    /** Which built-in lesson has an illustration. */
    locate(id: string): Promise<{lesson: string; address: string} | null>;
    illustrations: {get(id: string): Promise<(Pin & {diagram: VisualContent}) | null>; all(): Promise<(Pin & {diagram: VisualContent})[]>};
    animations: {get(id: string): Promise<(Pin & {animation: unknown}) | null>; all(): Promise<(Pin & {animation: unknown})[]>};
    notebooks: {get(id: string): Promise<{id: string} | null>; list(): Promise<{id: string}[]>};
    /** Made in a learning plan's activity, by the visual's id. */
    activities: {get(id: string): Promise<{id: string; kind: VisualKind; content: VisualContent} | null>};
}

const enc = encodeURIComponent;
const dec = (s: string): string => { try { return decodeURIComponent(s); } catch { return s; } };
/** A store that can't be read (a private window) holds nothing. */
const quiet = <T>(p: Promise<T>, none: T): Promise<T> => p.catch(() => none);

/** An address with scenes, steps, files and cells named by position turned into the one that names them by id. */
function byId(root: unknown, address: string): string {
    const seg = address.split('/');
    let at = root as Record<string, unknown> | undefined;
    const name = (list: unknown, i: number): void => {
        const entries = Array.isArray(list) ? list as Record<string, unknown>[] : [], token = dec(seg[i] ?? '');
        at = entries.find(e => e?.id === token);
        if (at || !/^\d+$/.test(token)) return;
        at = entries[Number(token)];
        // Two entries with one id: the first answers to it, the other only to its position.
        if (typeof at?.id === 'string' && at.id && entries.find(e => e?.id === at!.id) === at) seg[i] = enc(at.id);
    };
    if (!['scenes', 'codeFiles', 'cells'].includes(seg[0]!)) return address;
    name(at?.[seg[0]!], 1);
    if (seg[0] === 'scenes' && seg[2] === 'steps') name(at?.steps, 3);
    return seg.join('/');
}

export function createVisualResolver(src: VisualSources): (reference: string) => Promise<ResolvedVisual | null> {
    const found = (slot: VisualSlot | undefined, base: string): ResolvedVisual | null => {
        const id = visualIdOf(slot?.content);
        if (!slot || !id) return null;
        const from = slot.content.copiedFrom;
        return {id, kind: slot.kind, address: `${base}/${slot.address}`, content: slot.content, ...(isVisualId(from) ? {copiedFrom: from} : {})};
    };
    const illustrationPin = (r: {id: string; diagram: VisualContent} | null | undefined) =>
        found(r ? {address: enc(r.id), kind: 'illustration', content: r.diagram} : undefined, 'pins/illustrations');
    const animationPin = (r: {id: string; animation: unknown} | null | undefined) =>
        found(r ? {address: enc(r.id), kind: 'animation', content: r.animation as VisualContent} : undefined, 'pins/animations');
    const generated = (id: string) => {
        const g = generatedVisual(id);
        return found(g ? {address: id, ...g} : undefined, 'made');
    };
    const inActivity = async (id: string) => {
        const v = await quiet(src.activities.get(id), null);
        return found(v ? {address: id, kind: v.kind, content: v.content} : undefined, 'visuals');
    };
    const inLesson = async (id: string, address: string): Promise<ResolvedVisual | null> => {
        const open = src.openLesson(), spec = open?.id === id ? open.spec : await quiet(src.lesson(id), null), at = byId(spec, address);
        return found(lessonVisuals(spec).find(s => s.address === at), `lesson/${enc(id)}`);
    };

    /** The open lesson first, then what this browser keeps, then the other lessons. */
    async function byVisualId(id: string): Promise<ResolvedVisual | null> {
        const is = (s: VisualSlot) => s.content.id === id, open = src.openLesson();
        const here = open && found(lessonVisuals(open.spec).find(is), `lesson/${enc(open.id)}`);
        if (here) return here;
        const pinned = id.startsWith('illustration-')
            ? illustrationPin((await quiet(src.illustrations.all(), [])).find(r => r.diagram.id === id))
            : animationPin((await quiet(src.animations.all(), [])).find(r => (r.animation as VisualContent).id === id));
        if (pinned) return pinned;
        for (const nb of await quiet(src.notebooks.list(), [])) {
            const kept = found(notebookVisuals(nb).find(is), `notebooks/${enc(nb.id)}`);
            if (kept) return kept;
        }
        const fresh = generated(id) ?? await inActivity(id);
        if (fresh) return fresh;
        const at = id.startsWith('illustration-') ? await quiet(src.locate(id), null) : null;
        const there = at && await inLesson(at.lesson, at.address);
        return there?.id === id ? there : null;
    }

    async function byAddress(address: string): Promise<ResolvedVisual | null> {
        const [place, a = '', b = '', ...rest] = address.split('/'), inner = [b, ...rest].join('/');
        switch (place) {
            case 'lesson': return inLesson(dec(a), inner);
            case 'notebooks': {
                const nb = await quiet(src.notebooks.get(dec(a)), null), at = byId(nb, inner);
                return nb && found(notebookVisuals(nb).find(s => s.address === at), `notebooks/${enc(nb.id)}`);
            }
            case 'pins':
                return rest.length ? null : a === 'illustrations' ? illustrationPin(await quiet(src.illustrations.get(dec(b)), null))
                    : a === 'animations' ? animationPin(await quiet(src.animations.get(dec(b)), null)) : null;
            case 'made': return b ? null : generated(a);
            case 'visuals': return b ? null : inActivity(a);
            default: return null;
        }
    }

    return async reference => {
        const cut = reference.indexOf('#'), whole = cut < 0 ? reference : reference.slice(0, cut), element = cut < 0 ? '' : reference.slice(cut + 1);
        const visual = isVisualId(whole) ? await byVisualId(whole) : await byAddress(whole);
        if (!visual || !element) return visual;
        const drawn = normalizeDiagram(visual.kind === 'animation' ? visual.content.scene : visual.content);
        const own = drawn.addresses.get(element) ?? (drawn.connections.has(element) ? element : null);
        return own ? {...visual, element: own} : null;
    };
}

async function json(url: string): Promise<unknown> {
    const r = await fetch(url);
    return r.ok ? r.json() : null;
}

/** The app's own: the open lesson, the built-in lessons, and this browser's stores. Null when nothing is there. */
export const resolveVisual = createVisualResolver({
    openLesson: () => state.lessonSpec ? {id: lessonId(), spec: state.lessonSpec} : null,
    async lesson(id) {
        const spec = await json(`/scenes/${enc(id)}`);
        if (spec) stampLesson(spec, id);
        return spec;
    },
    locate: async id => await json(`/api/visuals/${enc(id)}`) as {lesson: string; address: string} | null,
    illustrations: illustrationStore,
    animations: animationStore,
    notebooks: notebookStore,
    activities: visualStore,
});
