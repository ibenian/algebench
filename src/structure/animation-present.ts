/**
 * Animation Presentation, as both presentation surfaces play it: the chat's walk-through (presenter.ts, over the
 * view) and Type along's (code-practice.ts, over the code). A beat or step that asks for an animation (`animate`:
 * what to show) has it planned by the one shared expert (`structure_animation`), validated and planned here
 * (animation.ts), and played in an overlay over the surface (animation-view.ts), each of its steps said in the
 * surface's own voice while its frames play. The overlay goes when the presentation ends or is closed; nothing it
 * shows touches the lesson's diagram, Visual Cue, the code or the run.
 */
import {invokeExpert} from '/expert-client.js';
import {type Animation, type CodeMark, type Plan, animationFromExpert, describeAnimation, keyPositions, planAnimation} from './animation.js';
import {type AnimationStage, createAnimationStage} from './animation-view.js';
import {type AnimationPlace, type PinnedAnimation, animationStore, PINNED_EVENT, pinIdOf, whereOf} from './animation-store.js';
import {identify, visualKeeper, withoutIdentity, type VisualContent} from '/visual-identity.js';
import {state} from '/state.js';
import {lessonId} from '/lesson-id.js';
import {cardPlays, cardStops} from '/laser.js';
import {contributeToNotebook, NOTEBOOK_ICON} from '/notebook/contribute.js';
import {enableStructureAsk} from './ask.js';
import {showJson} from '/json-browser.js';
import {BRACES_ICON, COPY_ICON, COPIED_ICON, PIN_ICON, MORE_ICON, PLAY_ICON, PAUSE_ICON, SPEAKER_ICON, PLAN_ICON, PREV_ICON, NEXT_ICON, DOCK_LEFT_ICON, UNDOCK_ICON} from '/icons.js';

export interface AnimationAsk {
    /** What to explain (the beat's `animate`). */
    topic: string;
    /** Where it is explained: lesson, step, code, what was just said. */
    context?: string;
    /** The lesson's diagram of this code, to reuse from (never changed). */
    structure?: unknown;
    /** The code the learner works on: the animation's steps may name its lines, and the code panel follows them. */
    code?: {path: string; lines: string[]} | null;
}

/** The most lines of code sent with an ask. */
const MAX_CODE_LINES = 220;

/**
 * The code panel follows an animation that does its code's lines (presenter.ts listens): step i's lines brought into
 * view and marked as it plays, the pointer on them for the steps that matter most; `null` takes the mark away.
 */
export const ANIM_CODE_EVENT = 'algebench:animcode';
export interface AnimCodeDetail { path: string; from: number; to: number; mark: CodeMark | '';
    /** Called once the code is shown and marked (the pointer done and gone): the step plays only then. */
    done: () => void }
/** The most a step waits for its code to be shown and marked. */
const CODE_WAIT_MS = 4000;
/**
 * Show step i's lines in the code (presenter.ts does it) and wait until that is done, so the code's pointer and the
 * card's laser never move at once: first the code, then the step.
 */
function followCode(plan: Plan, i: number, card: HTMLElement): Promise<void> {
    // A card in the notebook, or in Type along (over its own code, or its Visual Cue), plays on its own: the Code panel
    // is not opened, scrolled or marked for it.
    if (!plan.code || card.classList.contains('embedded') || card.closest('.cp-editor, .cp-visual, .cp-stack')) return Promise.resolve();
    const line = plan.steps[i]?.line;
    if (!line) { window.dispatchEvent(new CustomEvent<AnimCodeDetail | null>(ANIM_CODE_EVENT, {detail: null}));return Promise.resolve(); }
    return new Promise<void>(res => {
        const timer = window.setTimeout(res, CODE_WAIT_MS);
        const done = () => { clearTimeout(timer);res(); };
        window.dispatchEvent(new CustomEvent<AnimCodeDetail | null>(ANIM_CODE_EVENT, {detail: {path: plan.code!.path, from: line.from, to: line.to, mark: line.mark ?? '', done}}));
    });
}

/** Ask for an animation and plan it: the plan, or why there is none. Asked once per ask (a replay reuses it). */
export async function requestAnimation(ask: AnimationAsk): Promise<{plan: Plan | null; reason?: string}> {
    // The code, numbered, when there is some: its file, then `n: text` a line (the first lines of a long file).
    const code = ask.code?.lines.length ? {path: ask.code.path, text: [ask.code.path, ...ask.code.lines.slice(0, MAX_CODE_LINES).map((l, i) => `${i + 1}: ${l}`)].join('\n').slice(0, 15_000)} : null;
    const keep = visualKeeper();
    try {
        const out = await invokeExpert('structure_animation', {
            topic: ask.topic.slice(0, 1000), context: (ask.context ?? '').slice(0, 8000),
            ...(ask.structure && typeof ask.structure === 'object' ? {structure: withoutIdentity(ask.structure)} : {}),
            ...(code ? {code: code.text} : {}),
        }) as {result?: Parameters<typeof animationFromExpert>[0]; reason?: string};
        if (!out.result) return {plan: null, reason: out.reason ?? 'No animation came back.'};
        const {animation, problems} = animationFromExpert(out.result, ask.structure, code ? {path: code.path} : undefined);
        const plan = planAnimation(identify('animation', animation));
        plan.problems.unshift(...problems);
        if (plan.problems.length) console.info('[animation] problems', plan.problems);
        if (!plan.steps.length) return {plan: null, reason: 'The animation had nothing to show.'};
        if (plan.source) keep?.('animation', plan.source as unknown as VisualContent);
        return {plan};
    } catch (e) {
        return {plan: null, reason: (e as Error).message};
    }
}

/** An overlay holding one animation over a surface (the view, the code), and its stage. `close()` leaves a pinned one
 *  on screen (the presentation ending, Reset); `close(true)` (its ×) closes it whatever. */
export interface AnimationOverlay { el: HTMLElement; stage: AnimationStage; close(force?: boolean): void; readonly closed: boolean; readonly pinned: boolean; readonly player: CardPlayer;
    /** Moved into another container, placed there by `place` (docked, undocked). */
    move(container: HTMLElement, place: (el: HTMLElement) => void): void }

/**
 * Where a card docks: the Code panel's Animation tab, beside Structure (code-panel.ts registers it). Cards stack there
 * as the Illustration tab's illustrations do: docking another, or bringing one back from a list, adds it under those
 * docked, newest last. Undocked, a card goes back over the main view.
 */
export interface AnimationDock { pane: HTMLElement; show(): void; hide(): void }
let dockHost: AnimationDock | null = null;
const docked: AnimationOverlay[] = [];
const undocked = (o: AnimationOverlay) => { const i = docked.indexOf(o);if (i >= 0) docked.splice(i, 1);return i >= 0; };
const DOCK_EVENT = 'algebench:animationdock';
export function registerAnimationDock(host: AnimationDock): void { dockHost = host;window.dispatchEvent(new CustomEvent(DOCK_EVENT)); }
/** The card docked last, if any is docked. */
export const dockedAnimation = (): AnimationOverlay | null => docked.filter(o => !o.closed).at(-1) ?? null;
/** Dock `o` in the Code panel's Animation tab, under the cards docked there, and scrolled to. */
export function dockAnimation(o: AnimationOverlay): void {
    if (!dockHost || o.closed) return;
    undocked(o);docked.push(o);
    o.move(dockHost.pane, el => Object.assign(el.style, {left: '', top: '', maxWidth: '', maxHeight: ''}));
    o.el.classList.add('docked');
    dockHost.show();
    window.dispatchEvent(new CustomEvent(DOCK_EVENT));
    bringAnimationIntoView(o.el);
}
/**
 * Scroll whatever holds an animation's card (the Animation tab, the code it was put in) so the card shows: all of it
 * when it fits, else from its top. Once it is laid out, two frames on, as the tab it docked in may only now be shown.
 */
export function bringAnimationIntoView(el: HTMLElement): void {
    requestAnimationFrame(() => requestAnimationFrame(() => {
        if (!el.isConnected) return;
        let box: HTMLElement | null = el.parentElement;
        while (box && !(/(auto|scroll)/.test(getComputedStyle(box).overflowY) && box.scrollHeight > box.clientHeight)) box = box.parentElement;
        const tall = !!box && el.getBoundingClientRect().height > box.clientHeight;
        el.scrollIntoView({block: tall ? 'start' : 'nearest', inline: 'nearest', behavior: 'smooth'});
    }));
}
/** Back over the main view, floating as before; the Animation tab goes. */
export function undockAnimation(o: AnimationOverlay): void {
    const host = document.getElementById('viewport');
    undocked(o);
    o.el.classList.remove('docked');
    if (host) o.move(host, placeInView(host));
    dockHost?.hide();
    window.dispatchEvent(new CustomEvent(DOCK_EVENT));
}

/**
 * Who is playing a card, and where it is: a presentation playing it (playAnimation) or the card's own ▶
 * (replayAnimation). One at a time: `start` takes it over, and what was playing finds itself no longer `live`. One
 * card plays at a time too: a card starting stops the one playing (its words with it), so the two never talk over
 * each other, cutting each other's words short.
 */
export interface CardPlayer {
    /** Its words are said (the 🔊 lit, as it starts); off, they are only shown under the drawing. */
    readonly voice: boolean;
    /** The step a play starts from: where a pause left it, else the first. */
    readonly at: number;
    start(): number;
    /** Stops it where it is, as its ⏸ does (another card started). */
    stop(): void;
    live(run: number): boolean;
    reached(run: number, step: number): void;
    finish(run: number): void;
    /** The card's own words being said now (so ⏸ and 🔊 off stop them). */
    speaking: boolean;
}

/** The cards on screen, for the chat's context (animationsContext). */
const openCards = new Set<{title: string; el: HTMLElement; brief(): string; source?: Animation; embedded: boolean}>();

/** What the chat's context carries (`runtime.animations`): each animation card on screen, in words, where it is now. */
export function animationsContext(): {title: string; brief: string}[] {
    for (const c of openCards) if (!c.el.isConnected) openCards.delete(c);   // replaced by another, without closing
    return [...openCards].filter(c => c.el.isConnected && c.el.checkVisibility?.() !== false).slice(0, 2).map(c => ({title: c.title, brief: c.brief()}));
}

/** The animation on screen now (not one in a notebook cell), as it was made: what the chat keeps in the notebook. The
 *  one docked in the Code panel counts while that tab shows it; the latest opened first. */
export function shownAnimation(): {title: string; animation: Animation} | null {
    const shown = [...openCards].reverse().find(c => !c.embedded && c.source && c.el.isConnected && c.el.checkVisibility?.() !== false);
    return shown?.source ? {title: shown.title, animation: shown.source} : null;
}

/** The 🔊 on every card: one setting for them all, on until the learner turns it off. */
let voiceOn = true;
const VOICE_EVENT = 'algebench:animationvoice';

export interface OverlayOptions {
    onClose?: () => void;
    /** Where it is shown, to pin it for (its pin saves it there); without one, a pin only keeps it on screen. */
    at?: AnimationPlace | null;
    /** Brought back from a pin: opens pinned, as that record. */
    pinned?: PinnedAnimation;
    /** Part of a page (a notebook cell): in the flow, with its own player, no dock, close or dragging (its container
     *  owns it); its pin saves it for where the learner is when they pin it. */
    embedded?: boolean;
}

const barButton = (cls: string, icon: string, label: string) => {
    const b = document.createElement('button');b.type = 'button';b.className = `sv-anim-btn ${cls}`;b.innerHTML = icon;
    b.title = label;b.setAttribute('aria-label', label);return b;
};
const source = (plan: Plan) => plan.source ?? {title: plan.title, steps: plan.steps};

/**
 * Open `plan` in a box inside `container`, as small as its scene: `place` puts it (and is called again when the
 * container resizes), so it sits where the surface wants it (beside the code it explains, scrolling with it; a
 * corner of the view) and never wider than the room there. Its title bar: copy its JSON, show its JSON ({}, in the app's viewer), pin it
 * (it stays, and is saved for where it was shown), close it.
 */
export function openAnimationOverlay(container: HTMLElement, plan: Plan, place: (el: HTMLElement) => void, opts: OverlayOptions = {}): AnimationOverlay {
    // Another animation replaces one shown here, unless that one is pinned.
    container.querySelectorAll<HTMLElement>(':scope > .sv-anim-overlay:not(.pinned)').forEach(o => o.remove());
    const el = document.createElement('div');el.className = opts.embedded ? 'sv-anim-overlay embedded' : 'sv-anim-overlay';el.setAttribute('role', 'region');
    el.setAttribute('aria-label', plan.title ? `Animation: ${plan.title}` : 'Animation');
    const bar = document.createElement('div');bar.className = 'sv-anim-bar';
    const title = document.createElement('span');title.className = 'sv-anim-title';title.textContent = plan.title ?? 'Animation';
    const tag = document.createElement('span');tag.className = 'sv-anim-tag';tag.textContent = 'illustration';
    tag.title = 'An example to explain the idea, not your code running';
    const tools = document.createElement('span');tools.className = 'sv-anim-tools';
    const copy = barButton('sv-anim-copy', COPY_ICON, 'Copy the animation as JSON');
    const json = barButton('sv-anim-json', BRACES_ICON, 'Show the animation as JSON');
    const pin = barButton('sv-anim-pin', PIN_ICON, '');
    const x = document.createElement('button');x.type = 'button';x.className = 'sv-anim-close';x.textContent = '×';x.title = 'Close the animation';x.setAttribute('aria-label', x.title);
    // Its own player: ▶/⏸, and 🔊 for its words (as the state player's Narrate toggle: lit when on).
    const playBtn = barButton('sv-anim-play sv-anim-filled', PLAY_ICON, 'Play');
    const voice = barButton('sv-anim-voice sv-anim-filled', SPEAKER_ICON, '');
    // Its positions: the start, each step, the fork points and branches; one picked plays on from there.
    const marks = keyPositions(plan);
    const seekWrap = document.createElement('span');seekWrap.className = 'sv-pinned sv-anim-seek';seekWrap.hidden = marks.length < 2;
    const seekBtn = barButton('sv-anim-seek-btn', PLAN_ICON, 'Go to a point in it: the start, a fork, a branch');seekBtn.setAttribute('aria-haspopup', 'menu');seekBtn.setAttribute('aria-expanded', 'false');
    const seekMenu = document.createElement('div');seekMenu.className = 'sv-pinned-menu sv-anim-seek-menu';seekMenu.setAttribute('role', 'menu');seekMenu.hidden = true;
    seekWrap.append(seekBtn, seekMenu);
    // The step it is at, marked in the list: the one whose frames hold the frame drawn now (playing or not; at the end,
    // the last).
    let hereTimer = 0;
    const paintHere = () => {
        if (closed) { clearInterval(hereTimer);return; }
        const f = stage.frame(), cur = f === 0 ? 0 : Math.max(0, plan.steps.findIndex(st => f > st.from && f <= st.to));
        seekMenu.querySelectorAll<HTMLElement>('.sv-anim-seek-item').forEach(it => {
            const here = Number(it.dataset.step) === cur;
            it.classList.toggle('sv-anim-seek-here', here);
            if (here) it.setAttribute('aria-current', 'step');else it.removeAttribute('aria-current');
        });
    };
    // Fixed under its button: the card clips what overflows it, and the menu may be taller than the card.
    const showSeek = (on: boolean) => {
        seekMenu.hidden = !on;seekBtn.setAttribute('aria-expanded', String(on));
        clearInterval(hereTimer);
        if (!on) return;
        paintHere();hereTimer = window.setInterval(paintHere, 250);   // it moves on while open, playing
        const r = seekBtn.getBoundingClientRect();
        const top = r.bottom + 4, left = Math.max(8, Math.min(r.right - seekMenu.offsetWidth, innerWidth - seekMenu.offsetWidth - 8));
        Object.assign(seekMenu.style, {top: `${top}px`, left: `${left}px`});
        // An ancestor may make `fixed` relative to itself (a transform, a filter): moved by what it is off by.
        const got = seekMenu.getBoundingClientRect();
        Object.assign(seekMenu.style, {top: `${2 * top - got.top}px`, left: `${2 * left - got.left}px`});
    };
    seekBtn.addEventListener('click', e => { e.stopPropagation();showSeek(seekMenu.hidden !== false); });
    document.addEventListener('click', e => { if (!seekWrap.contains(e.target as Node)) showSeek(false); });
    seekMenu.append(...marks.map(m => {
        const item = document.createElement('button');item.type = 'button';item.className = `sv-pinned-item sv-anim-seek-item sv-anim-seek-${m.kind}`;item.setAttribute('role', 'menuitem');
        const glyph = document.createElement('b');glyph.textContent = m.kind === 'start' ? '⏮' : m.kind === 'saved' ? '◆' : m.kind === 'branch' ? '↩' : String(m.step + 1);
        const name = document.createElement('span');name.textContent = m.label;
        item.append(glyph, name);item.title = m.label;item.dataset.step = String(m.step);
        item.addEventListener('click', e => { e.stopPropagation();showSeek(false);seek(m.step); });
        return item;
    }));
    // One step back or on, while it isn't playing: from one of its steps to the next, as a frame player steps.
    const prevBtn = barButton('sv-anim-prev', PREV_ICON, 'One step back');
    const nextBtn = barButton('sv-anim-next', NEXT_ICON, 'One step on');
    // Docked in the Code panel's Animation tab, or back over the main view.
    const dockBtn = barButton('sv-anim-dock', DOCK_LEFT_ICON, '');
    // Kept in the learner's notebook: its scene and steps, as a cell that plays as this card does.
    const keep = barButton('sv-anim-notebook', NOTEBOOK_ICON, 'Add to notebook');
    keep.hidden = !!opts.embedded || !plan.source;
    keep.addEventListener('click', () => { if (plan.source) contributeToNotebook({type: 'animation', title: plan.title, animation: plan.source}); });
    // In a page (a notebook cell) its container owns it: no close. The pin stays: it only keeps a copy among the pinned
    // animations, for where the learner is when they pin it.
    if (opts.embedded) x.hidden = true;
    tools.append(prevBtn, playBtn, nextBtn, seekWrap, voice, copy, json, keep, pin, dockBtn, x);
    bar.append(title, tag, tools);
    const body = document.createElement('div');body.className = 'sv-anim-body';
    const caption = document.createElement('div');caption.className = 'sv-anim-caption';caption.hidden = true;
    // Room for the longest words: every step's words laid unseen in the caption's one cell, so it is as tall as the
    // tallest of them and the drawing above keeps its size (no rescale, no flicker) as the words change.
    for (const st of plan.steps) {
        if (!st.say) continue;
        const sizer = document.createElement('div');sizer.className = 'sv-anim-caption-sizer';sizer.setAttribute('aria-hidden', 'true');
        sizer.textContent = st.say;caption.append(sizer);
    }
    const captionText = document.createElement('div');captionText.className = 'sv-anim-caption-text';caption.append(captionText);
    el.append(bar, body, caption);
    container.append(el);
    const stage = createAnimationStage(body, plan);
    place(el);
    // Its elements can be asked about as a diagram's are: the sparkle button beside the one hovered.
    // The whole animation in words, where it is now: what a question about it, and the chat, are told.
    const brief = () => describeAnimation(plan, {step: at, frame: stage.frame(), playing});
    const unask = enableStructureAsk(body, () => ({rendered: stage.rendered(), place: {where: 'an animation card', path: '', title: plan.title,
        animation: {say: plan.steps[at]?.say ?? '', brief: brief()}}}));
    const shownCard = {title: plan.title ?? 'Animation', el, brief: () => brief(), source: plan.source, embedded: !!opts.embedded};
    openCards.add(shownCard);

    let copyReset: number | undefined;
    copy.addEventListener('click', () => {
        void navigator.clipboard.writeText(JSON.stringify(source(plan), null, 2)).then(() => {
            copy.innerHTML = COPIED_ICON;copy.classList.add('copied');
            clearTimeout(copyReset);copyReset = window.setTimeout(() => { copy.innerHTML = COPY_ICON;copy.classList.remove('copied'); }, 1200);
        }, () => { copy.title = 'Copy failed: the browser blocked the clipboard'; });
    });
    json.addEventListener('click', () => showJson(source(plan), plan.title ? `Animation JSON: ${plan.title}` : 'Animation JSON'));

    // Pinned: it stays when the presentation ends, and is saved for where it was shown, to be listed there again.
    let record: PinnedAnimation | null = opts.pinned ?? null;
    const paintPin = () => {
        const on = !!record || el.classList.contains('pinned');
        el.classList.toggle('pinned', on);pin.setAttribute('aria-pressed', String(on));
        if (record) el.dataset.pin = record.id;else delete el.dataset.pin;
        pin.title = opts.embedded
            // In a notebook cell it stays where it is anyway: pinning only saves a copy among the pinned animations.
            ? (on ? 'Unpin: no longer kept among the pinned animations' : 'Pin: save it among the pinned animations, for this step')
            : on ? 'Unpin: it closes with the presentation, and is no longer kept here' : opts.at ? 'Pin: keep it on screen, and saved for this step' : 'Pin: keep it on screen';
    };
    // Its 📌 follows the store, whoever changed it (this card, another, the ⋯ list): a notebook cell's card finds the
    // animation kept before (by its id from the animation); any card unpins when its kept animation is deleted.
    {
        const known = (): void => {
            // A card drawn over (the cell redrawn) or closed stops listening.
            if (!el.isConnected && known.seen) { window.removeEventListener(PINNED_EVENT, known);return; }
            if (el.isConnected) known.seen = true;
            const id = record?.id ?? (opts.embedded && plan.source ? pinIdOf(plan.source) : null);
            if (!id) return;
            void animationStore.get(id).then(r => {
                if (r && !record) { record = r;paintPin(); }
                else if (!r && record?.id === id) { record = null;el.classList.remove('pinned');paintPin(); }
            }, () => undefined);
        };
        known.seen = false;
        known();
        window.addEventListener(PINNED_EVENT, known);
    }
    if (record) el.classList.add('pinned');
    paintPin();
    pin.addEventListener('click', () => {
        const on = !el.classList.contains('pinned');
        el.classList.toggle('pinned', on);
        const at = opts.at ?? (opts.embedded ? animationPlaceNow() : null);
        if (on && at && plan.source) {
            // A notebook cell's card is drawn again and again: its pin is named by the animation, so it is found again.
            record = {id: opts.embedded ? pinIdOf(plan.source) : `anim-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, lesson: at.lesson, place: at.place, where: whereOf(at),
                title: plan.title ?? 'Animation', animation: plan.source, savedAt: Date.now()};
            void animationStore.save(record).then(() => window.dispatchEvent(new CustomEvent(PINNED_EVENT)), e => console.info('[animation] not saved', e));
        } else if (!on && record) {
            const id = record.id;record = null;
            void animationStore.delete(id).then(() => window.dispatchEvent(new CustomEvent(PINNED_EVENT)), e => console.info('[animation] not removed', e));
        }
        paintPin();
    });

    // Its room changes (a panel resized, the window): placed again, as wide as there is room for; once the learner
    // has moved it, it stays where they put it.
    let moved = false, room = container;
    const watch = new ResizeObserver(() => { if (!closed && !moved) place(el); });
    watch.observe(container);
    // Dragged by its title bar, anywhere in its container (it scrolls with it, as before).
    if (!opts.embedded) bar.title = 'Drag to move';
    bar.addEventListener('pointerdown', e => {
        if ((e.target as HTMLElement).closest('button') || e.button !== 0 || el.classList.contains('docked') || opts.embedded) return;
        e.preventDefault();bar.setPointerCapture(e.pointerId);el.classList.add('dragging');
        const x0 = e.clientX, y0 = e.clientY, left0 = el.offsetLeft, top0 = el.offsetTop;
        const move = (ev: PointerEvent) => {
            moved = true;
            const left = Math.max(0, Math.min(container.scrollWidth - 40, left0 + ev.clientX - x0));
            const top = Math.max(0, Math.min(container.scrollHeight - 24, top0 + ev.clientY - y0));
            Object.assign(el.style, {left: `${left}px`, top: `${top}px`});
        };
        const up = () => { bar.removeEventListener('pointermove', move);el.classList.remove('dragging'); };
        bar.addEventListener('pointermove', move);
        bar.addEventListener('pointerup', up, {once: true});
        bar.addEventListener('pointercancel', up, {once: true});
    });
    let closed = false;
    const close = (force = false) => {
        // Pinned or docked: kept by the learner, so only its × closes it.
        if (closed || (!force && (el.classList.contains('pinned') || el.classList.contains('docked')))) return;
        closed = true;cardStops(el);watch.disconnect();stage.stop();unask();openCards.delete(shownCard);window.removeEventListener(DOCK_EVENT, paintDock);
        void followCode(plan, -1, el);
        if (undocked(card)) dockHost?.hide();el.classList.add('closing');window.setTimeout(() => el.remove(), 250);opts.onClose?.();
    };
    x.addEventListener('click', () => close(true));

    let run = 0, at = 0, playing = false;
    const paintPlay = () => {
        playBtn.innerHTML = playing ? PAUSE_ICON : PLAY_ICON;
        playBtn.title = playing ? 'Pause' : at > 0 ? 'Play on from here' : 'Play from the start';playBtn.setAttribute('aria-label', playBtn.title);
        const d = doneNow();
        prevBtn.disabled = playing || stepping || d < 0;nextBtn.disabled = playing || stepping || d >= plan.steps.length - 1;
    };
    /** The last step whose end is drawn now (-1: the start). */
    const doneNow = () => {
        const f = stage.frame();
        if (f === 0) return -1;
        let d = -1;
        plan.steps.forEach((st, i) => { if (st.to <= f) d = i; });
        return d;
    };
    const showCaption = (say: string) => setCaption(caption, say);
    // Stepping: the next step played (its words said, with the 🔊 on), or the one before restored at once.
    let stepping = false;
    nextBtn.addEventListener('click', () => {
        const i = doneNow() + 1, st = plan.steps[i];
        if (playing || stepping || !st) return;
        stepping = true;at = i + 1 < plan.steps.length ? i + 1 : 0;paintPlay();
        showCaption(st.say);
        hush();
        void followCode(plan, i, el).then(() => {
            if (voiceOn && st.say && window.algebenchSpeakText) { player.speaking = true;window.algebenchSpeakText(st.say, () => { player.speaking = false; }, OWNER); }
            return stage.play(i);
        }).finally(() => { stepping = false;paintPlay(); });
    });
    prevBtn.addEventListener('click', () => {
        const d = doneNow();
        if (playing || stepping || d < 0) return;
        hush();stage.show(d - 1);at = d;void followCode(plan, d - 1, el);
        showCaption(plan.steps[d - 1]?.say ?? '');
        paintPlay();
    });
    const paintVoice = () => {
        voice.setAttribute('aria-pressed', String(voiceOn));
        voice.title = voiceOn ? 'Its words are said · click to only show them' : 'Its words are only shown · click to have them said';voice.setAttribute('aria-label', voice.title);
    };
    const player: CardPlayer = {
        get voice() { return voiceOn; },
        get at() { return at; },
        start() {
            if (playingCard && playingCard !== player) playingCard.stop();
            playingCard = player;playing = true;cardPlays(el);paintPlay();return ++run;
        },
        stop() { if (playing) { run++;playing = false;cardStops(el);stage.stop();hush();paintPlay(); } },
        live: r => r === run && !closed,
        reached(r, i) { if (r === run) at = i; },
        // At the end it goes back to the start: ▶ plays it again from the first step.
        finish(r) { if (r === run) { playing = false;cardStops(el);at = 0;paintPlay(); } if (playingCard === player && !playing) playingCard = null; },
        speaking: false,
    };
    const hush = () => { if (player.speaking) { player.speaking = false;window.algebenchStopTTS?.(); } };
    // Played on from step i: what was playing stops, the drawing is where step i starts, and it plays from there.
    const seek = (i: number) => {
        if (playing) { run++;playing = false;stage.stop();hush(); }
        at = i;stage.show(i - 1);
        void replayAnimation(card);
    };
    playBtn.addEventListener('click', () => {
        if (!playing) { stage.stop();stepping = false;void replayAnimation(card);return; }
        player.stop();
    });
    voice.addEventListener('click', () => {
        voiceOn = !voiceOn;
        if (!voiceOn) hush();
        window.dispatchEvent(new CustomEvent(VOICE_EVENT));
    });
    const onVoice = () => paintVoice();
    window.addEventListener(VOICE_EVENT, onVoice);
    x.addEventListener('click', () => { run++;hush();window.removeEventListener(VOICE_EVENT, onVoice); });
    paintPlay();paintVoice();
    const paintDock = () => {
        const isDocked = el.classList.contains('docked');
        dockBtn.hidden = !dockHost || !!opts.embedded;
        dockBtn.innerHTML = isDocked ? UNDOCK_ICON : DOCK_LEFT_ICON;
        dockBtn.title = isDocked ? 'Undock: back over the main view' : 'Dock in the Code panel, beside Structure';dockBtn.setAttribute('aria-label', dockBtn.title);
    };
    dockBtn.addEventListener('click', () => { if (el.classList.contains('docked')) undockAnimation(card);else dockAnimation(card); });
    window.addEventListener(DOCK_EVENT, paintDock);
    const move = (to: HTMLElement, at: (el: HTMLElement) => void) => {
        watch.unobserve(room);room = to;place = at;moved = false;
        to.append(el);place(el);watch.observe(to);
        paintDock();
    };
    const card: AnimationOverlay = {el, stage, close, get closed() { return closed; }, get pinned() { return el.classList.contains('pinned'); }, player, move};
    paintDock();
    return card;
}

/** Where the learner is now (the lesson, its scene and step): what a pin is saved for and the lists show. */
export function animationPlaceNow(): AnimationPlace | null {
    if (!state.lessonSpec) return null;
    return {lesson: lessonId(), place: `${state.currentSceneIndex}/${state.currentStepIndex}`};
}

/** Where an animation sits over the 3D view: its top-left corner, under the view's own toolbar, never larger than the view. */
export function placeInView(host: HTMLElement): (el: HTMLElement) => void {
    return el => Object.assign(el.style, {left: '12px', top: '60px', maxWidth: `${Math.max(200, host.clientWidth - 24)}px`, maxHeight: `${Math.max(160, host.clientHeight - 72)}px`});
}

/** A pinned animation brought back: planned again from what was kept. */
export function planPinned(rec: PinnedAnimation): Plan {
    return planAnimation(rec.animation);
}

/**
 * A step's words under the drawing. Once shown the caption stays (empty between words), keeping the room reserved for
 * the longest words, so the drawing is not resized as words come and go.
 */
function setCaption(cap: HTMLElement | null, say: string): void {
    if (!cap) return;
    if (say) cap.hidden = false;
    (cap.querySelector<HTMLElement>('.sv-anim-caption-text') ?? cap).textContent = say;
}

/** Bring a pinned animation back into `container`, pinned, and play it once (words as captions). */
export function bringBackAnimation(rec: PinnedAnimation, container: HTMLElement, place: (el: HTMLElement) => void): AnimationOverlay {
    // Already on screen: brought back afresh, not twice. A notebook cell's card is part of its page, not a copy on
    // screen: it stays where it is.
    document.querySelectorAll(`.sv-anim-overlay:not(.embedded)[data-pin="${CSS.escape(rec.id)}"]`).forEach(o => o.remove());
    const o = openAnimationOverlay(container, planPinned(rec), place, {pinned: rec, at: {lesson: rec.lesson, place: rec.place}});
    void replayAnimation(o);
    return o;
}

/**
 * Play a card by itself (brought back, or its ▶): from where a pause left it, else from the start, each step's frames
 * while its words are said in the chat's voice (as its own speaker, `animation`) and shown under the drawing, the next
 * step starting when both are done. With its 🔊 off, the words are only shown, for about as long as reading them takes.
 * ⏸, ×, or anyone else starting to speak (the chat, Type along, a walk-through) stops it where it is.
 * `told`: the live voice tells it, so its words are only shown, whatever the 🔊, for about as long as telling them takes.
 */
export async function replayAnimation(o: AnimationOverlay, start?: number, told = false): Promise<void> {
    const cap = o.el.querySelector<HTMLElement>('.sv-anim-caption');
    const c = o.player, steps = o.stage.plan.steps;
    // `start`: play from that step on (a Next Move question's outcome), the scene as the step before it left it.
    const from = start !== undefined && start >= 0 && start < steps.length ? start : c.at > 0 && c.at < steps.length ? c.at : 0;
    const r = c.start();
    const other = (e: Event) => { if ((e as CustomEvent<{owner?: string}>).detail?.owner !== OWNER && c.live(r)) o.el.querySelector<HTMLButtonElement>('.sv-anim-play')?.click(); };
    window.addEventListener('algebench:voice', other);
    // 🔊 turned off while a step is said: the words stop and the step goes on as read.
    let muted: (() => void) | null = null;
    const onVoice = () => { if (!c.voice) muted?.(); };
    window.addEventListener(VOICE_EVENT, onVoice);
    o.stage.show(from - 1);
    try {
        for (let i = from; i < steps.length; i++) {
            if (!c.live(r)) return;
            c.reached(r, i);
            const s = steps[i]!;
            await followCode(o.stage.plan, i, o.el);
            if (!c.live(r)) return;
            setCaption(cap, s.say);
            const next = steps[i + 1]?.say;
            if (next && c.voice && !told) window.algebenchPrepareSpeech?.(next);
            const words = s.say.split(/\s+/).length;
            const read = () => new Promise<void>(res => window.setTimeout(res, !s.say ? 400 : told ? Math.min(12_000, 1500 + words * 420) : Math.min(6000, 900 + words * 280)));
            const said = !s.say || told || !c.voice || !window.algebenchSpeakText ? read()
                : new Promise<void>(res => {
                    c.speaking = true;
                    muted = () => { muted = null;c.speaking = false;void read().then(res); };
                    window.algebenchSpeakText(s.say, () => { if (muted) { muted = null;c.speaking = false;res(); } }, OWNER);
                });
            await Promise.all([o.stage.play(i), said]);
            muted = null;
        }
        void followCode(o.stage.plan, -1, o.el);
        c.finish(r);
    } finally {
        window.removeEventListener('algebench:voice', other);
        window.removeEventListener(VOICE_EVENT, onVoice);
    }
}
const OWNER = 'animation';
/** The card playing now, of all those on screen (CardPlayer). */
let playingCard: CardPlayer | null = null;

/**
 * A ⋯ button listing the animations pinned where `at()` says (none: it hides), each brought back by `open`, or
 * removed. Lists again when a pin changes and on `refresh()` (the step changed).
 */
export function pinnedAnimationsButton(at: () => AnimationPlace | null, open: (rec: PinnedAnimation) => void): {el: HTMLElement; refresh(): void} {
    const wrap = document.createElement('span');wrap.className = 'sv-pinned';wrap.hidden = true;
    const btn = barButton('sv-pinned-btn', MORE_ICON, 'Pinned animations for this step');btn.setAttribute('aria-haspopup', 'menu');btn.setAttribute('aria-expanded', 'false');
    const count = document.createElement('span');count.className = 'sv-pinned-count';btn.append(count);
    const menu = document.createElement('div');menu.className = 'sv-pinned-menu';menu.setAttribute('role', 'menu');menu.hidden = true;
    wrap.append(btn, menu);
    // This step's pins, and the rest of the lesson's (each under the step it was pinned at).
    let recs: PinnedAnimation[] = [], others: PinnedAnimation[] = [], seq = 0;
    const show = (on: boolean) => { menu.hidden = !on;btn.setAttribute('aria-expanded', String(on)); };
    /** Where a pin was made, in words: the scene's title and the step's (`place` is `scene/step`, 0-based, step -1 the scene's start). */
    const placeName = (place: string) => {
        const [s, k] = place.split('/').map(Number);
        const scene = state.lessonSpec?.scenes?.[s ?? -1] as {title?: string; steps?: {title?: string}[]} | undefined;
        const step = k !== undefined && k >= 0 ? scene?.steps?.[k]?.title : '';
        return [scene?.title ?? `Scene ${(s ?? 0) + 1}`, step].filter(Boolean).join(' · ');
    };
    const heading = (text: string) => { const h = document.createElement('div');h.className = 'sv-pinned-heading';h.textContent = text;return h; };
    function paint() {
        wrap.hidden = !recs.length && !others.length;
        // This step's count; with none here, the lesson's, drawn hollow: the menu has them, each under its step.
        count.textContent = recs.length ? String(recs.length) : others.length ? String(others.length) : '';
        count.classList.toggle('elsewhere', !recs.length);
        btn.title = recs.length ? `Pinned animations: ${recs.length} for this step${others.length ? `, ${others.length} elsewhere in the lesson` : ''}`
            : `Pinned animations: none for this step, ${others.length} elsewhere in the lesson`;
        btn.setAttribute('aria-label', btn.title);
        if (wrap.hidden) show(false);
        const row = (r: PinnedAnimation, elsewhere: boolean) => {
            const row = document.createElement('div');row.className = 'sv-pinned-row';
            const item = document.createElement('button');item.type = 'button';item.className = 'sv-pinned-item';item.setAttribute('role', 'menuitem');
            const name = document.createElement('span');name.textContent = r.title;
            const when = document.createElement('small');when.textContent = new Date(r.savedAt).toLocaleString(undefined, {month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'});
            item.append(name, when);item.title = elsewhere ? `Bring it back here (pinned at ${placeName(r.place)})` : 'Bring it back';
            item.addEventListener('click', e => { e.stopPropagation();show(false);open(r); });
            // Its ×: no longer kept (a card's own × only takes it off the screen).
            const del = document.createElement('button');del.type = 'button';del.className = 'sv-pinned-del';del.textContent = '×';
            del.title = 'Remove it from the kept (pinned) animations';del.setAttribute('aria-label', del.title);
            del.addEventListener('click', e => {
                e.stopPropagation();
                void animationStore.delete(r.id).then(() => {
                    // Cards on screen with this pin unpin; a notebook cell's card hears PINNED_EVENT and shows it.
                    document.querySelectorAll<HTMLElement>('.sv-anim-overlay.pinned:not(.embedded)').forEach(o => o.dataset.pin === r.id && o.querySelector<HTMLButtonElement>('.sv-anim-pin')?.click());
                    window.dispatchEvent(new CustomEvent(PINNED_EVENT));
                });
            });
            row.append(item, del);
            return row;
        };
        // Grouped by where they were pinned: this step first, then each other step of the lesson.
        const groups = new Map<string, PinnedAnimation[]>();
        for (const r of others) groups.set(r.place, [...(groups.get(r.place) ?? []), r]);
        menu.replaceChildren(...(recs.length && others.length ? [heading('This step')] : []), ...recs.map(r => row(r, false)),
            ...[...groups].flatMap(([place, rs]) => [heading(placeName(place)), ...rs.map(r => row(r, true))]));
    }
    function refresh() {
        const where = at(), mine = ++seq;
        if (!where) { recs = [];others = [];paint();return; }
        void animationStore.listLesson(where.lesson).then(all => {
            if (mine !== seq) return;
            recs = all.filter(r => r.place === where.place);others = all.filter(r => r.place !== where.place);paint();
        }, () => { if (mine === seq) { recs = [];others = [];paint(); } });
    }
    btn.addEventListener('click', e => { e.stopPropagation();show(menu.hidden !== false); });
    document.addEventListener('click', e => { if (!wrap.contains(e.target as Node)) show(false); });
    for (const ev of [PINNED_EVENT, 'algebench:stepchange', 'algebench:navchange', 'algebench:lessonload']) window.addEventListener(ev, refresh);
    refresh();
    return {el: wrap, refresh};
}

/**
 * Play every step: its frames and its words together, the next starting when both are done (the surface's `say`
 * resolves when the words are said). `alive` throws or returns false once the presentation is stopped.
 */
export async function playAnimation(o: AnimationOverlay, say: (text: string, speaker?: string, next?: string) => Promise<void>, alive: () => boolean): Promise<void> {
    const c = o.player, steps = o.stage.plan.steps, r = c.start();
    const cap = o.el.querySelector<HTMLElement>('.sv-anim-caption');
    for (const [i, s] of steps.entries()) {
        // ⏸ on the card (or ×) takes it from the presentation, which goes on without it.
        if (!c.live(r)) return;
        if (!alive()) { c.stop();return; }   // the presentation ended: the card stops where it is
        c.reached(r, i);
        await followCode(o.stage.plan, i, o.el);
        if (!c.live(r)) return;
        if (!alive()) { c.stop();return; }   // the presentation ended: the card stops where it is
        // With the card's 🔊 off, its words are shown on it instead of said.
        if (!c.voice) setCaption(cap, s.say);
        const words = !s.say ? null : c.voice ? say(s.say, s.speaker, steps[i + 1]?.say)
            : new Promise(res => window.setTimeout(res, Math.min(6000, 900 + s.say.split(/\s+/).length * 280)));
        await Promise.all([o.stage.play(i), words]);
    }
    void followCode(o.stage.plan, -1, o.el);
    c.finish(r);
}

/** A diagram's shapes in a line each (id, kind, label, first values): enough for a presenter to ask for an animation
 *  that reuses them, without the whole diagram (that goes to the animation expert itself). */
export function structureSummary(json: unknown): string {
    const out: string[] = [];
    const walk = (items: unknown) => {
        if (!Array.isArray(items)) return;
        for (const s of items) {
            if (typeof s !== 'object' || s === null) continue;
            const o = s as Record<string, unknown>;
            if (o.kind === 'group') { walk(o.items);continue; }
            if (!o.id || out.length >= 24) continue;
            const vals = Array.isArray(o.items) ? o.items : Array.isArray(o.entries) ? o.entries.map(e => (e as {key?: unknown}).key) : Array.isArray(o.nodes) ? o.nodes : [];
            const shown = vals.slice(0, 6).map(v => typeof v === 'object' && v !== null ? (v as {value?: unknown}).value ?? '…' : v).join(', ');
            out.push(`${String(o.id)}: ${String(o.kind)}${o.label ? ` "${String(o.label)}"` : ''}${shown ? ` [${shown}${vals.length > 6 ? ', …' : ''}]` : ''}`);
        }
    };
    if (typeof json === 'object' && json !== null) walk((json as {items?: unknown}).items);
    return out.join('\n');
}
