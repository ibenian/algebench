/**
 * A picture of the scene as it looks now, for the live voice: the 3D canvas with the labels, captions and panels that
 * lie over it. Drawn by the page itself, so the browser asks the learner for no screen sharing. The panels are HTML,
 * copied with their computed styles into an SVG image; web fonts do not reach it, so maths may look a little plainer.
 */
import { soloOn } from '/participants.js';
import { findThing } from '/live-voice/things.js';
import { boxAround, type Box } from '/live-voice/zoom.js';

const LONGEST = 1280;
/** Google refuses more than 64 KiB in one message, base64 included. */
const MAX_BYTES = 46_000;
const FRAME_MS = 1_000;
/** The least time between two pictures sent: Google drops those that come faster than one a second. */
export const FRAME_GAP_MS = 1_100;

/** A copy of `source` that looks the same outside the page: its styles written on it, its canvases as images. */
function copy(source: Element): Element | null {
    if (!source.checkVisibility?.({ checkVisibilityCSS: true })) return null;
    if (source instanceof HTMLCanvasElement) {
        const img = document.createElement('img');
        try { img.src = source.toDataURL(); } catch { return null; }
        img.setAttribute('style', styles(source));
        return img;
    }
    const out = source.cloneNode(false) as Element;
    // Nothing that loads or runs: an image inside an SVG image must be complete in itself.
    if (out instanceof HTMLImageElement && !out.src.startsWith('data:')) return null;
    out.setAttribute('style', styles(source));
    if (source instanceof HTMLInputElement) out.setAttribute('value', source.value);
    for (const child of source.childNodes) {
        const c = child instanceof Element ? copy(child) : child.cloneNode();
        if (c instanceof Element && (source.scrollTop || source.scrollLeft)) {
            // Cloned elements lose scroll offsets. Preserve the visible part of code and notes.
            c.setAttribute('style', c.getAttribute('style') + `;translate:${-source.scrollLeft}px ${-source.scrollTop}px;`);
        }
        if (c) out.append(c);
    }
    return out;
}

function styles(e: Element): string {
    const s = getComputedStyle(e);
    let text = '';
    for (const name of s) {
        const value = s.getPropertyValue(name);
        if (!value.includes('url(')) text += `${name}:${value};`;
    }
    return `${text}animation:none;transition:none;`;
}

/** The 3D canvas's pixels last only until its frame is shown: read within the frame that drew them. */
function nextFrame(): Promise<void> {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('The page is in the background, so it is not being drawn.')), FRAME_MS);
        requestAnimationFrame(() => { clearTimeout(timer); resolve(); });
    });
}

export const pictureTargets = ['viewport', 'notebook', 'code', 'graph', 'typealong'] as const;
export type PictureTarget = typeof pictureTargets[number];

export function pictureSource(target: PictureTarget, graph: boolean, split: boolean): string {
    if (target === 'typealong') return 'Type Along · Full screen';
    if (target === 'code') return 'Code · read-only';
    if (target === 'notebook') return 'Notebook';
    if (target === 'graph') return 'Semantic graph';
    if (!graph) return 'Main viewport';
    return split ? 'Main viewport + Semantic graph' : 'Semantic graph';
}

/** Shows the learner where the live voice looks: the edge of what was captured lights up and fades. Outside the captured
 * element, so never in a picture. */
function flash(x: number, y: number, width: number, height: number): void {
    document.querySelector('.live-flash')?.remove();
    const edge = document.createElement('div');
    edge.className = 'live-flash';
    edge.style.cssText = `left:${x}px;top:${y}px;width:${width}px;height:${height}px`;
    edge.addEventListener('animationend', () => edge.remove());
    document.body.append(edge);
}

/** Capture the active surface as a whole, including the editor and review in focus mode, or only the part in `part`, or around the thing of
 * that name:
 * drawn anew at that size, not enlarged, so its text is sharp. An element in `part` is captured alone, all of it. */
export async function scenePicture(target: PictureTarget, code: string, asked?: Box | string | Element): Promise<{ jpeg: string; source: string; box?: Box }> {
    await nextFrame();
    const viewport = document.getElementById('viewport');
    const graph = document.getElementById('graph-viewport');
    const source = target === 'typealong' && !document.querySelector('.code-practice.cp-focus') ? 'Type Along' : pictureSource(target, !!graph?.checkVisibility({ checkVisibilityCSS: true }), !!viewport?.classList.contains('graph-docked'));
    const drawing = asked instanceof Element ? asked : null, part = asked instanceof Element ? undefined : asked;
    const view = drawing ? drawing : target === 'typealong' ? document.querySelector('.code-practice.open') : target === 'viewport' ? viewport : target === 'graph' ? graph :
        document.querySelector('#scene-dock-panel.open #dock-tab-' + target + '.active');
    const whole = view?.getBoundingClientRect() ?? new DOMRect();
    if (!view || !whole.width || !whole.height || !view.checkVisibility({ checkVisibilityCSS: true })) throw new Error(source + ' is not open on screen.');
    const box = typeof part === 'string' ? boxAround(findThing(part, view), whole) : part;
    const width = whole.width * (box?.w ?? 1), height = whole.height * (box?.h ?? 1);
    const body = copy(view) as HTMLElement | null;
    if (!body) throw new Error('The scene is not on screen now.');
    // Of a drawing longer than its pane, the learner sees the edge of the part in sight.
    const pane = drawing?.parentElement?.getBoundingClientRect(), top = Math.max(whole.y, pane?.top ?? -Infinity);
    if (pane) flash(whole.x, top, whole.width, Math.max(0, Math.min(whole.bottom, pane.bottom) - top));
    else flash(whole.x + (box?.x ?? 0) * whole.width, whole.y + (box?.y ?? 0) * whole.height, width, height);
    body.style.position = 'relative';
    body.style.inset = 'auto';
    body.style.margin = '0';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${(box?.x ?? 0) * whole.width} ${(box?.y ?? 0) * whole.height} ${width} ${height}"><foreignObject width="${whole.width}" height="${whole.height}">${new XMLSerializer().serializeToString(body)}</foreignObject></svg>`;
    const image = new Image();
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    await image.decode();
    const canvas = document.createElement('canvas'), draw = canvas.getContext('2d')!;
    // Smaller and coarser until it fits in a message.
    for (let scale = Math.min(box ? 6 : 2, LONGEST / Math.max(width, height)); ; scale *= 0.8) {
        canvas.width = Math.round(width * scale);
        // Reserve a margin in the transmitted JPEG. Nothing covers the lesson.
        const strip = Math.max(28, Math.round(Math.max(width, height) * scale * 0.05));
        canvas.height = Math.round(height * scale) + strip;
        draw.fillStyle = getComputedStyle(document.body).backgroundColor;
        draw.fillRect(0, 0, canvas.width, canvas.height);
        draw.drawImage(image, 0, strip, canvas.width, canvas.height - strip);
        draw.fillStyle = '#101827';
        draw.fillRect(0, 0, canvas.width, strip);
        draw.fillStyle = '#fff';
        draw.textBaseline = 'middle';
        draw.font = 'bold ' + Math.floor(strip * 0.78) + 'px monospace';
        draw.fillText(code, 6, strip / 2, canvas.width - 12);
        const offset = Math.ceil(strip * 2.15);
        draw.font = Math.floor(strip * 0.55) + 'px sans-serif';
        if (canvas.width > offset + 60) draw.fillText(soloOn() ? 'SOLO · ' + source : source, offset, strip / 2, canvas.width - offset - 6);
        for (const quality of [0.8, 0.6, 0.45]) {
            const jpeg = canvas.toDataURL('image/jpeg', quality).split(',')[1]!;
            if (jpeg.length * 0.75 <= MAX_BYTES) return { jpeg, source, ...(box ? { box } : {}) };
        }
    }
}
