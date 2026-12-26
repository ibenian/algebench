/**
 * Doing what the tutor's `visuals` tool asks (visual-request.ts): illustrations and animations made by the experts that
 * make them everywhere else, and shown in the Code panel's own Illustration and Animation tabs. One shown before is read
 * back by its id with resolveVisual(), wherever it is kept.
 */
import { codeView, illustrationsShown, showIllustrations } from '/code-panel.js';
import { ILLUSTRATION_KINDS, illustrationPreset, sceneDigest, visualTopic } from '/illustration-prompts.js';
import { state } from '/state.js';
import { requestDiagram } from '/structure/diagram-card.js';
import { animationPlaceNow, dockAnimation, dockedAnimation, openAnimationOverlay, placeInView, replayAnimation, requestAnimation } from '/structure/animation-present.js';
import type { AnimationOverlay } from '/structure/animation-present.js';
import { planAnimation } from '/structure/animation.js';
import { resolveVisual } from '/visual-resolver.js';
import { MAX_CREATED, floats, type VisualCall, type VisualResult } from '/visual-request.js';
import type { VisualContent, VisualKind } from '/visual-identity.js';

/** Illustrations left on the tab as new ones are made; earlier ones can be shown again by their ids. */
const ON_TAB = 4;

interface Ready { id: string; kind: VisualKind; content: VisualContent }
const titleOf = (c: VisualContent, kind: VisualKind): string => String(c.title ?? (kind === 'animation' ? 'Animation' : 'Illustration'));

/** The cards opened here, by visual id: one shown again replaces its card. */
const cards = new Map<string, AnimationOverlay>();

function openCard(v: Ready, float: boolean): AnimationOverlay | null {
    const host = document.getElementById('viewport'), plan = planAnimation(v.content as unknown as Parameters<typeof planAnimation>[0]);
    if (!host || !plan.steps.length) return null;
    const before = cards.get(v.id);
    if (before && !before.closed) before.close(true);
    const card = openAnimationOverlay(host, plan, placeInView(host), { at: animationPlaceNow() });
    cards.set(v.id, card);
    if (!float) dockAnimation(card);
    return card;
}

/** Put visuals on screen. `add`: beside the illustrations already on the tab, else in their place. The last animation's card. */
function place(list: Ready[], add: boolean): AnimationOverlay | null {
    const float = floats(list.map((v) => v.kind));
    let card: AnimationOverlay | null = null;
    for (const v of list) if (v.kind === 'animation') card = openCard(v, float) ?? card;
    const drawn = list.filter((v) => v.kind === 'illustration').map((v) => v.content);
    if (drawn.length) {
        const ids = new Set(drawn.map((d) => d.id));
        // The newest last, and the tab scrolled to it: it is what is being talked about.
        showIllustrations([...(add ? illustrationsShown().filter((d) => !ids.has(d.id)) : []), ...drawn].slice(-ON_TAB), drawn[0]);
    }
    return card;
}

/** Show visuals by id: what is on screen, and which could not be found. */
export async function showVisuals(ids: string[], play = true): Promise<VisualResult[]> {
    const found = await Promise.all(ids.map((id) => resolveVisual(id).catch(() => null)));
    const card = place(found.filter((v): v is NonNullable<typeof v> => !!v), false);
    if (card && play && ids.length === 1) await replayAnimation(card);
    return ids.map((id, i) => {
        const v = found[i], kind: VisualKind = v?.kind ?? (id.startsWith('animation-') ? 'animation' : 'illustration');
        return v ? { id, kind, title: titleOf(v.content, kind) } : { id, kind, title: id, problem: 'it is no longer kept in this browser' };
    });
}

/** What a visual is made from besides its topic: the lesson, and what it is for (an activity's instructions). */
function contextOf(about: string): string {
    const scene = state.lessonSpec?.scenes?.[state.currentSceneIndex] as { title?: string } | undefined;
    return [`Lesson: ${state.lessonSpec?.title ?? ''}`, `Scene: ${scene?.title ?? ''}`, about].filter(Boolean).join('\n');
}

async function make(call: Extract<VisualCall, { action: 'create' }>, about: string): Promise<Ready & { takeaway?: string } | string> {
    const file = call.code ? codeView()?.file : undefined, context = contextOf(about);
    const code = file ? { code: { path: file.path, lines: file.source.split('\n') }, structure: file.structure } : {};
    if (call.kind === 'animation') {
        const got = await requestAnimation({ topic: call.topic, context, ...code });
        const content = got.plan?.source as unknown as VisualContent | undefined;
        return content ? { id: String(content.id), kind: 'animation', content } : got.reason ?? 'no animation came back';
    }
    const preset = illustrationPreset(call.diagram);
    // A kind that sums up the whole scene (a cheat sheet) is drawn from the scene's text and steps.
    const scene = state.lessonSpec?.scenes?.[state.currentSceneIndex] as Parameters<typeof sceneDigest>[0];
    const ctx = preset?.wholeScene ? [context, sceneDigest(scene)].filter(Boolean).join('\n') : context;
    const got = await requestDiagram({ topic: visualTopic(call.topic, preset, !!file), context: ctx, ...code, ...(preset ? {} : { kinds: ILLUSTRATION_KINDS }) });
    return 'reason' in got ? got.reason : { id: got.diagram.id, kind: 'illustration', content: got.diagram, takeaway: got.takeaway };
}

/**
 * An animation made now on `topic` and docked in the Code panel's Animation tab, then played (its card's notebook
 * button keeps it). Its visual id, or why there is none.
 */
export async function animateInTab(topic: string, about: string): Promise<{ id: string } | { problem: string }> {
    const got = await make({ action: 'create', kind: 'animation', topic, diagram: '', code: false }, about);
    if (typeof got === 'string') return { problem: got };
    const card = openCard(got, false);
    if (!card) return { problem: 'The animation had nothing to show.' };
    await quiet();
    if (!card.closed) void replayAnimation(card);
    return { id: got.id };
}

/** The animation the live voice made last, by its visual id. */
let toldId = '';

/** An animation for the live voice to tell: made and docked, not played. Without a card when it is not `wanted` any more. */
export async function animationToTell(topic: string, about: string, code: boolean, wanted: () => boolean): Promise<{ title: string; steps: string[]; card: AnimationOverlay | null } | { problem: string }> {
    const got = await make({ action: 'create', kind: 'animation', topic, diagram: '', code }, about);
    if (typeof got === 'string') return { problem: got };
    toldId = got.id;
    const steps = planAnimation(got.content as unknown as Parameters<typeof planAnimation>[0]).steps.map((s) => s.say);
    return { title: titleOf(got.content, 'animation'), steps, card: wanted() ? openCard(got, false) : null };
}

/** The animation to play again: the one docked last, else the one the live voice made last, opened again. */
export async function animationAgain(): Promise<AnimationOverlay | null> {
    const there = dockedAnimation();
    if (there) { dockAnimation(there); return there; }
    if (!toldId) return null;
    await showVisuals([toldId], false);
    return cards.get(toldId) ?? null;
}

/** Nothing being said: the animation's words wait for the reply before it. At most a minute. */
async function quiet(): Promise<void> {
    for (let i = 0; i < 120 && window.algebenchTTSActive?.(); i++) await new Promise((r) => setTimeout(r, 500));
}

/**
 * Do a reply's calls, in order. `about`: what they are for, for the experts. `wanted`: whether the learner is still
 * where they were asked for; when not, what was made is kept but not put over what they look at now.
 */
export async function runVisuals(calls: VisualCall[], about: string, wanted: () => boolean): Promise<VisualResult[]> {
    const out: VisualResult[] = [], made: Ready[] = [];
    const creates = calls.filter((c): c is Extract<VisualCall, { action: 'create' }> => c.action === 'create').slice(0, MAX_CREATED);
    for (const { call, got } of await Promise.all(creates.map(async (call) => ({ call, got: await make(call, about) })))) {
        if (typeof got === 'string') { out.push({ kind: call.kind, title: call.topic, problem: got }); continue; }
        made.push(got);
        out.push({ id: got.id, kind: got.kind, title: titleOf(got.content, got.kind), ...(got.takeaway ? { takeaway: got.takeaway } : {}) });
    }
    if (!wanted()) return out;
    const card = made.length ? place(made, true) : null;
    if (card) { await quiet(); if (wanted() && !card.closed) await replayAnimation(card); }
    for (const c of calls) if (c.action !== 'create') out.push(...await showVisuals(c.ids));
    return out;
}
