// ============================================================
// Scene actions: ⋯ on a scene's title in the scene tree, a menu of what can be done with the whole scene. An action
// shows only when it applies to the scene; with none, there is no ⋯. New scene-level actions go in SCENE_ACTIONS.
// ============================================================

import { MORE_ICON } from '/icons.js';
import { sceneVisuals, type PreviewKind, type PreviewSpec } from '/step-visuals.js';
import { contributeAllToNotebook } from '/notebook/contribute.js';
import type { NewCell } from '/notebook/model.js';

/** A scene's visualizations of one kind as notebook cells: snapshots, titled as the Code panel titles them, each
 *  pointing back to its step and code file. */
function visualCells(spec: PreviewSpec, sceneIdx: number, kind: PreviewKind): NewCell[] {
    return sceneVisuals(spec, sceneIdx, kind).map(v => {
        const title = String(v.diagram.title ?? (v.path || 'Illustration'));
        return {type: 'diagram', title: kind === 'recipe' ? `Algorithm Recipe: ${title}` : title, diagram: structuredClone(v.diagram),
            source: {scene: sceneIdx, step: v.step, ...(v.path ? {code: {path: v.path}} : {})}};
    });
}

interface SceneAction {
    label: string;
    /** Whether the scene has anything for it: an action that doesn't apply is not shown. */
    applies(spec: PreviewSpec, sceneIdx: number): boolean;
    /** Does it; resolves to the confirmation to show. */
    run(spec: PreviewSpec, sceneIdx: number): Promise<string>;
}

const addAll = (kind: PreviewKind, one: string, many: string): SceneAction => ({
    label: `Add All ${many[0]!.toUpperCase()}${many.slice(1)} to Notebook`,
    applies: (spec, i) => sceneVisuals(spec, i, kind).length > 0,
    run: async (spec, i) => {
        const n = await contributeAllToNotebook(visualCells(spec, i, kind));
        return n ? `Added ${n} ${n === 1 ? one : many} to the notebook` : 'Nothing was added to the notebook';
    },
});

const SCENE_ACTIONS: SceneAction[] = [
    addAll('recipe', 'recipe', 'recipes'),
    addAll('structure', 'illustration', 'illustrations'),
];

// One menu and one confirmation, shared by every scene's ⋯.
let menu: HTMLElement | null = null, toast: HTMLElement | null = null, toastTimer = 0, openFor: HTMLElement | null = null;

function closeMenu(): void {
    if (menu) menu.hidden = true;
    openFor?.setAttribute('aria-expanded', 'false');openFor = null;
}

function confirm(at: HTMLElement, text: string): void {
    if (!toast) {toast = document.createElement('div');toast.className = 'scene-actions-toast';toast.setAttribute('role', 'status');document.body.append(toast);}
    toast.textContent = text;
    const r = at.getBoundingClientRect();
    toast.style.top = `${r.bottom + 6}px`;toast.style.left = `${Math.max(8, r.right - 8)}px`;
    toast.classList.remove('show');void toast.offsetWidth;toast.classList.add('show');
    clearTimeout(toastTimer);toastTimer = window.setTimeout(() => toast?.classList.remove('show'), 2400);
}

function openMenu(btn: HTMLElement, actions: SceneAction[], spec: PreviewSpec, sceneIdx: number): void {
    if (!menu) {
        menu = document.createElement('div');menu.className = 'scene-actions-menu';menu.setAttribute('role', 'menu');menu.hidden = true;
        document.body.append(menu);
        document.addEventListener('click', e => { if (openFor && !menu!.contains(e.target as Node) && !openFor.contains(e.target as Node)) closeMenu(); });
        document.addEventListener('keydown', e => { if (e.key === 'Escape' && openFor) {const b = openFor;closeMenu();b.focus();} });
        window.addEventListener('resize', closeMenu);
    }
    menu.replaceChildren(...actions.map(a => {
        const item = document.createElement('button');item.type = 'button';item.className = 'scene-actions-item';item.setAttribute('role', 'menuitem');
        item.textContent = a.label;
        item.addEventListener('click', e => {
            e.stopPropagation();closeMenu();
            void a.run(spec, sceneIdx).then(text => confirm(btn, text), () => confirm(btn, 'Could not add to the notebook'));
        });
        return item;
    }));
    openFor = btn;btn.setAttribute('aria-expanded', 'true');menu.hidden = false;
    // Under the ⋯, its right edge on the button's, kept on screen.
    const r = btn.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight, m = 8;
    menu.style.left = `${Math.max(m, Math.min(window.innerWidth - w - m, r.right - w))}px`;
    menu.style.top = `${r.bottom + 4 + h > window.innerHeight - m ? Math.max(m, r.top - 4 - h) : r.bottom + 4}px`;
    (menu.firstElementChild as HTMLElement | null)?.focus({preventScroll: true});
}

/** ⋯ for a scene's title, or null when no action applies to the scene. */
export function sceneActionsButton(spec: PreviewSpec, sceneIdx: number): HTMLElement | null {
    const actions = SCENE_ACTIONS.filter(a => a.applies(spec, sceneIdx));
    if (!actions.length) return null;
    const btn = document.createElement('button');btn.type = 'button';btn.className = 'tree-scene-more';btn.innerHTML = MORE_ICON;
    btn.setAttribute('aria-label', 'Scene actions');btn.setAttribute('aria-haspopup', 'menu');btn.setAttribute('aria-expanded', 'false');
    // Its own click: the scene header's (open the scene, toggle it) is not run.
    btn.addEventListener('click', e => {
        e.stopPropagation();
        if (openFor === btn) closeMenu();
        else openMenu(btn, actions, spec, sceneIdx);
    });
    return btn;
}

/** Closes the menu (the tree is being rebuilt). */
export function closeSceneActions(): void { closeMenu(); }
