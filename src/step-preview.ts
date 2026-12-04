// ============================================================
// Step previews: on each step of the scene tree, an icon for each visualization its code file has (the Algorithm
// Recipe, the Illustration). Hover one: a floating card draws it with the same renderer as the Code panel. Click the
// card (or the icon): go to that step and show it on the Code panel's Illustration tab.
// ============================================================

import { RECIPE_ICON, ILLUSTRATION_ICON } from '/icons.js';
import { renderStructure } from '/structure/view.js';
import { focusIllustration } from '/code-panel.js';

export type PreviewKind = 'recipe' | 'structure';

/** The slice of the lesson a preview reads: the step's code file, as the Code panel resolves it. */
interface PreviewSpec {
    codeFiles?: { id: string; path: string; structure?: unknown; recipe?: unknown }[];
    scenes?: { codeRef?: { file?: string }; steps?: { codeRef?: { file?: string } }[] }[];
}

const KINDS: { kind: PreviewKind; icon: string; name: string }[] = [
    { kind: 'recipe', icon: RECIPE_ICON, name: 'Algorithm Recipe' },
    { kind: 'structure', icon: ILLUSTRATION_ICON, name: 'Illustration' },
];

/** The code file a step shows: its own codeRef, else its scene's (as the Code panel follows it). */
export function stepCodeFile(spec: PreviewSpec, sceneIdx: number, stepIdx: number) {
    const scene = spec.scenes?.[sceneIdx];
    const file = scene?.steps?.[stepIdx]?.codeRef?.file ?? scene?.codeRef?.file;
    return file ? spec.codeFiles?.find(f => f.id === file) ?? null : null;
}

/** The visualizations a step's code file has, in the order their icons show. */
export function stepPreviews(spec: PreviewSpec, sceneIdx: number, stepIdx: number): PreviewKind[] {
    const file = stepCodeFile(spec, sceneIdx, stepIdx);
    return file ? KINDS.filter(k => file[k.kind]).map(k => k.kind) : [];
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
        const head = document.createElement('div');head.className = 'step-preview-head';head.textContent = `${name} · click to open`;
        const body = document.createElement('div');body.className = 'step-preview-body';
        c.replaceChildren(head, body);c.setAttribute('aria-label', `Open the ${name}`);
        renderStructure(body, diagram);
    }
    c.onclick = () => {hidePreview();go();};
    c.hidden = false;
    // Beside the row's icons (clear of the other icon), kept on screen.
    const r = (anchor.parentElement ?? anchor).getBoundingClientRect(), w = c.offsetWidth, h = c.offsetHeight, m = 8;
    const left = Math.min(window.innerWidth - w - m, r.right + m), top = Math.max(m, Math.min(window.innerHeight - h - m, r.top - 24));
    c.style.left = `${Math.max(m, left)}px`;c.style.top = `${top}px`;
}

/**
 * The icons for a step's row: one per visualization its code file has, none without. `navigate` goes to the step
 * (the scene tree's own navigation); then the Code panel shows the visualization.
 */
export function stepPreviewIcons(spec: PreviewSpec, sceneIdx: number, stepIdx: number, navigate: () => void): HTMLElement | null {
    const kinds = stepPreviews(spec, sceneIdx, stepIdx);
    if (!kinds.length) return null;
    const wrap = document.createElement('span');wrap.className = 'tree-step-previews';
    for (const k of KINDS.filter(x => kinds.includes(x.kind))) {
        const b = document.createElement('button');b.type = 'button';b.className = `tree-step-preview tree-step-preview-${k.kind}`;
        b.innerHTML = k.icon;b.setAttribute('aria-label', `Preview the ${k.name}`);b.dataset.tip = k.name;
        const go = () => {navigate();focusIllustration(k.kind, stepCodeFile(spec, sceneIdx, stepIdx)?.path ?? '');};
        // Read from the lesson when shown: the diagram is not copied.
        const show = () => {const d = stepCodeFile(spec, sceneIdx, stepIdx)?.[k.kind];if (d) showPreview(b, k.name, d, go);};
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
