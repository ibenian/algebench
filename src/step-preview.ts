// ============================================================
// Step previews: on each step of the scene tree, an icon for each visualization its code file has (the Algorithm
// Recipe, the Illustration). Hover one: a floating card draws it with the same renderer as the Code panel. Click the
// card (or the icon): go to that step and show it on the Code panel's Illustration tab.
// ============================================================

import { RECIPE_ICON, ILLUSTRATION_ICON } from '/icons.js';
import { renderStructure } from '/structure/view.js';
import { focusIllustration } from '/code-panel.js';
import { lessonId } from '/lesson-id.js';
import { practiceState } from '/practice-progress.js';
import { previewDiagram, stepCodeFile, stepFunction, stepIllustrations, type PreviewKind, type PreviewSpec } from '/step-visuals.js';

const KINDS: { kind: PreviewKind; icon: string; name: string }[] = [
    { kind: 'recipe', icon: RECIPE_ICON, name: 'Algorithm Recipe' },
    { kind: 'structure', icon: ILLUSTRATION_ICON, name: 'Structural Visualization' },
];

/**
 * The visualizations a step's row shows, in the order their icons show: the step's own illustration, and its code file's
 * on only one step per file (previewStep: the step that runs it, else the first that shows it), as other steps showing
 * the same code would repeat the pictures.
 */
export function stepPreviews(spec: PreviewSpec, sceneIdx: number, stepIdx: number): PreviewKind[] {
    return KINDS.filter(k => previewDiagram(spec, sceneIdx, stepIdx, k.kind)).map(k => k.kind);
}

// One card, shared by every icon: shown on hover, kept while the pointer is on the icon or the card.
let card: HTMLElement | null = null, hideTimer = 0, switchTimer = 0, shownFor: HTMLElement | null = null;
const HIDE_MS = 180;
/** With a card open, another icon takes it over only after this pause: a pointer crossing icons on its way into the
 *  card keeps the card it is going to. */
const SWITCH_MS = 220;

function cardEl(): HTMLElement {
    if (card) return card;
    card = document.createElement('div');
    card.className = 'step-preview-card';card.hidden = true;card.setAttribute('role', 'button');card.tabIndex = -1;
    card.addEventListener('pointerenter', () => {clearTimeout(hideTimer);clearTimeout(switchTimer);});
    card.addEventListener('pointerleave', () => scheduleHide());
    document.body.append(card);
    return card;
}
/** The card's size, in tenths of the drawn size: A− · % · A+ on its head, the same for every card, kept per browser. */
const ZOOM_KEY = 'algebench-step-preview-zoom', ZOOM_MIN = 5, ZOOM_MAX = 16, ZOOM_DEFAULT = 8;
function loadZoom(): number {
    try { const v = Number(localStorage.getItem(ZOOM_KEY)); if (v >= ZOOM_MIN && v <= ZOOM_MAX) return v; } catch { /* the default */ }
    return ZOOM_DEFAULT;
}
let zoom = loadZoom();
function applyZoom(c: HTMLElement): void { c.style.setProperty('--spc-zoom', String(zoom / 10)); }

/** The size tools: clicks on them change the size and stay in the card (they do not open the visualization). */
function sizeTools(c: HTMLElement): HTMLElement {
    const wrap = document.createElement('span');wrap.className = 'code-font step-preview-size';
    const button = (text: string, title: string) => {
        const b = document.createElement('button');b.type = 'button';b.textContent = text;b.title = title;b.setAttribute('aria-label', title);return b;
    };
    const down = button('A−', 'Smaller'), size = button('', 'Back to the default size'), up = button('A+', 'Larger');
    const paint = () => {size.textContent = `${zoom * 10}%`;down.disabled = zoom <= ZOOM_MIN;up.disabled = zoom >= ZOOM_MAX;};
    const set = (next: number) => {
        zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, next));
        try { if (zoom === ZOOM_DEFAULT) localStorage.removeItem(ZOOM_KEY); else localStorage.setItem(ZOOM_KEY, String(zoom)); } catch { /* not kept */ }
        applyZoom(c);paint();keepOnScreen(c);
    };
    down.addEventListener('click', () => set(zoom - 1));up.addEventListener('click', () => set(zoom + 1));size.addEventListener('click', () => set(ZOOM_DEFAULT));
    wrap.addEventListener('click', e => e.stopPropagation());
    wrap.append(down, size, up);paint();
    return wrap;
}
/** Resized where it stands: pulled back on screen if it now runs off an edge. */
function keepOnScreen(c: HTMLElement): void {
    const m = 8, w = c.offsetWidth, h = c.offsetHeight;
    const left = Math.max(m, Math.min(window.innerWidth - w - m, parseFloat(c.style.left) || m));
    const top = Math.max(m, Math.min(window.innerHeight - h - m, parseFloat(c.style.top) || m));
    c.style.left = `${left}px`;c.style.top = `${top}px`;
}

function scheduleHide(): void { clearTimeout(hideTimer); hideTimer = window.setTimeout(hidePreview, HIDE_MS); }
export function hidePreview(): void {
    clearTimeout(hideTimer);clearTimeout(switchTimer);
    if (card) {card.hidden = true;card.replaceChildren();card.onclick = null;}
    shownFor = null;
}

/** Draw `diagram` in the card beside `anchor`; clicking it calls `go`. */
function showPreview(anchor: HTMLElement, name: string, diagram: unknown, go: () => void): void {
    clearTimeout(hideTimer);clearTimeout(switchTimer);
    const c = cardEl();
    if (shownFor !== anchor) {
        shownFor = anchor;
        const head = document.createElement('div');head.className = 'step-preview-head';
        const label = document.createElement('span');label.className = 'step-preview-label';label.textContent = `${name} · click to open`;
        head.append(label, sizeTools(c));
        const body = document.createElement('div');body.className = 'step-preview-body';
        c.replaceChildren(head, body);c.setAttribute('aria-label', `Open the ${name}`);
        renderStructure(body, diagram);
    }
    applyZoom(c);
    c.onclick = () => {hidePreview();go();};
    c.hidden = false;
    // Beside the row's icons (clear of the other icon), kept on screen.
    const r = (anchor.parentElement ?? anchor).getBoundingClientRect(), w = c.offsetWidth, h = c.offsetHeight, m = 8;
    const left = Math.min(window.innerWidth - w - m, r.right + m), top = Math.max(m, Math.min(window.innerHeight - h - m, r.top - 24));
    c.style.left = `${Math.max(m, left)}px`;c.style.top = `${top}px`;
}

/** The code each pill stands for, to paint how far the learner is with it (practice-progress.ts). */
const pills = new WeakMap<HTMLElement, {file: {id: string; path: string; source: string}; line: number; signature: string}>();
function paintPill(b: HTMLElement): void {
    const of = pills.get(b);
    if (!of) return;
    const p = practiceState(lessonId(), of.file, of.line);
    b.classList.toggle('begun', p.state === 'begun');b.classList.toggle('done', p.state === 'done');
    const said = p.state === 'done' ? `✓ Completed in Type along${p.at ? ` on ${new Date(p.at).toLocaleDateString([], {month: 'short', day: 'numeric', year: 'numeric'})}` : ''}`
        : p.helped ? 'Completed with a lot of help: write it yourself for the ✓' : p.state === 'begun' ? 'Begun in Type along' : '';
    b.style.setProperty('--done', String((p.percent ?? 0) / 100));
    b.title = [of.signature, p.state === 'begun' && p.percent != null ? `${said} · ${p.percent}% so far` : said, 'Click to open it in the Code panel'].filter(Boolean).join('\n');
    b.setAttribute('aria-label', `Open ${b.textContent} in the Code panel${said ? `. ${said}` : ''}`);
}
const repaintPills = () => document.querySelectorAll<HTMLElement>('.tree-step-fn').forEach(paintPill);

/** The name of the function a step is about, as a pill on its row: it goes to the step, and to the function in the Code panel. */
export function stepFunctionPill(spec: PreviewSpec, sceneIdx: number, stepIdx: number, navigate: () => void): HTMLElement | null {
    const fn = stepFunction(spec, sceneIdx, stepIdx);
    if (!fn) return null;
    const b = document.createElement('button');b.type = 'button';b.className = 'tree-step-fn';
    b.textContent = fn.name;
    window.addEventListener('algebench:practiceprogress', repaintPills);   // the same listener: added once
    const file = stepCodeFile(spec, sceneIdx, stepIdx)!;
    pills.set(b, {file: {id: file.id, path: file.path, source: file.source ?? ''}, line: fn.line, signature: fn.signature});paintPill(b);
    b.addEventListener('click', e => {
        e.stopPropagation();hidePreview();navigate();
        window.dispatchEvent(new CustomEvent('algebench:opencode', {detail: {fileId: fn.fileId, line: fn.line, select: false}}));
    });
    return b;
}

/**
 * The icons for a step's row: one per visualization it or its code file has, none without. `navigate` goes to the step
 * (the scene tree's own navigation); then the Code panel shows the visualization.
 */
export function stepPreviewIcons(spec: PreviewSpec, sceneIdx: number, stepIdx: number, navigate: () => void): HTMLElement | null {
    const kinds = stepPreviews(spec, sceneIdx, stepIdx);
    if (!kinds.length) return null;
    const wrap = document.createElement('span');wrap.className = 'tree-step-previews';
    for (const k of KINDS.filter(x => kinds.includes(x.kind))) {
        const b = document.createElement('button');b.type = 'button';b.className = `tree-step-preview tree-step-preview-${k.kind}`;
        b.innerHTML = k.icon;b.setAttribute('aria-label', `Preview the ${k.name}`);b.dataset.tip = k.name;
        const own = k.kind === 'structure' && stepIllustrations(spec, sceneIdx, stepIdx).length > 0;
        const go = () => {
            navigate();
            if (own) focusIllustration('step', '', {scene: sceneIdx, step: stepIdx});
            else focusIllustration(k.kind, stepCodeFile(spec, sceneIdx, stepIdx)?.path ?? '');
        };
        // Read from the lesson when shown: the diagram is not copied.
        const show = () => {const d = previewDiagram(spec, sceneIdx, stepIdx, k.kind);if (d) showPreview(b, k.name, d, go);};
        const enter = () => {
            clearTimeout(switchTimer);
            if (card && !card.hidden && shownFor !== b) {clearTimeout(hideTimer);switchTimer = window.setTimeout(show, SWITCH_MS);}
            else show();
        };
        b.addEventListener('pointerenter', enter);b.addEventListener('focus', show);
        b.addEventListener('pointerleave', () => {clearTimeout(switchTimer);scheduleHide();});b.addEventListener('blur', scheduleHide);
        // The icon itself goes there too; the row's own click (go to the step) is not repeated.
        b.addEventListener('click', e => {e.stopPropagation();hidePreview();go();});
        wrap.append(b);
    }
    return wrap;
}
