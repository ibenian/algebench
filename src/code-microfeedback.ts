/**
 * Microfeedback: small, immediate celebrations of a conceptual achievement in the learner's code, played on the code
 * itself (Type along's editor) before the coach's review is shown and read.
 *
 * The coach's one review (the code_practice expert) recognizes the achievements by meaning and says where they are in
 * the learner's own code (`achievements`); the server already holds them to the rules (new concepts only, at most
 * three, never on a flagged line). Here the client decides, deterministically, how they play: in the coach's order,
 * one at a time, about two to three seconds in all, then the review. `planFeedback` is pure (tested);
 * `createMicrofeedback` paints it.
 *
 * Visual Cue: when the code has a structure diagram, the same list also carries `{visual_cue: id}` events, each
 * revealing one element of it, played in their place in the sequence (docs/visual-cue.md). A cue changes what the
 * learner has been shown, which lasts; an achievement is a moment, which passes.
 */
import { resolveSpan, spanBox } from '/code-canvas-core.js';
import { editorMetrics } from '/code-canvas.js';
import { playChime } from '/chime.js';

/** One achievement, as the coach returns it: its concept (a stable name), what to say, and where in the typed code. */
export interface Achievement {
    concept: string;
    message: string;
    /** The typed line from 1, up to `end_line` (0 or absent: that line alone); `text`, the exact piece of it. */
    line: number;
    end_line?: number;
    text?: string;
    /** 1 a solid step, 2 an important one, 3 the key insight. */
    importance?: number;
    /** 'section': not an achievement the expert named but a section the coach just judged correct, marked as done. */
    kind?: 'section';
}
export interface PlannedCelebration { achievement: Achievement; ms: number }
/** Visual Cue: reveal one element of the code's structure diagram, by its id. */
export interface VisualCue { visual_cue: string }
/** Visual Hint: the element the learner's code should establish next, for a hint they may ask for (reveals nothing). */
export interface NextCue { next_cue: string }
/** One event of an expert's answer, in its order: an achievement, a Visual Cue, or the next element's hint. */
export type FeedbackEvent = Achievement | VisualCue | NextCue;
/** What plays: a celebration, or a cue (`ms`: how long it is given when its reveal can be seen). */
export type PlannedEvent = PlannedCelebration | { cue: string; ms: number };
export const isCue = (e: PlannedEvent): e is {cue: string; ms: number} => 'cue' in e;
/** The diagram a cue may reveal from: its element ids, and those revealed already. */
export interface CueContext { ids: ReadonlySet<string>; revealed: ReadonlySet<string> }

/** At most this many a review, and about this long in all; one never shorter or longer than these. */
export const MAX_CELEBRATIONS = 3;
export const TOTAL_MS = 2700;
const MIN_MS = 850, MAX_MS = 1400;
/** The pause between two, so each is seen on its own. */
export const GAP_MS = 120;
/** How long a revealed element is given to fade in, when it can be seen; none when it can't. */
export const CUE_MS = 650;

/**
 * What plays, in the coach's order: the achievements not celebrated before (by concept; the server checks this too,
 * this keeps a stale reply from repeating one), each concept once, at most `MAX_CELEBRATIONS` (past that the least
 * important go), sharing `TOTAL_MS` between them; and, with `cues`, each Visual Cue naming an element of the diagram
 * not revealed yet, once. Without `cues` (no diagram), a cue plays nothing.
 */
export function planFeedback(found: readonly FeedbackEvent[] | undefined, celebrated: ReadonlySet<string>, cues?: CueContext): PlannedEvent[] {
    const seen = new Set(celebrated), revealed = new Set(cues?.revealed ?? []), kept: (Achievement | VisualCue)[] = [];
    for (const e of found ?? []) {
        if (!e || typeof e !== 'object') continue;
        if ('next_cue' in e) continue;   // a hint plays nothing (nextCueOf)
        if ('visual_cue' in e && typeof e.visual_cue === 'string' && e.visual_cue) {
            if (cues?.ids.has(e.visual_cue) && !revealed.has(e.visual_cue)) {revealed.add(e.visual_cue);kept.push({visual_cue: e.visual_cue});}
            continue;
        }
        const a = e as Achievement;
        if (!a.concept || !a.message?.trim() || !(a.line >= 1) || seen.has(a.concept)) continue;
        seen.add(a.concept);kept.push(a);
    }
    const wins = kept.filter((e): e is Achievement => !('visual_cue' in e));
    const dropped = new Set(wins.map((a, i) => ({a, i})).sort((x, y) => (y.a.importance ?? 1) - (x.a.importance ?? 1) || x.i - y.i)
        .slice(MAX_CELEBRATIONS).map(x => x.a));
    const played = wins.filter(a => !dropped.has(a));
    const each = played.length ? Math.max(MIN_MS, Math.min(MAX_MS, Math.round((TOTAL_MS - GAP_MS * (played.length - 1)) / played.length))) : 0;
    return kept.filter(e => !dropped.has(e as Achievement))
        .map(e => 'visual_cue' in e ? {cue: e.visual_cue, ms: CUE_MS} : {achievement: e, ms: each});
}

/** The achievements alone of `planFeedback` (what is celebrated on the code). */
export const planMicrofeedback = (found: readonly FeedbackEvent[] | undefined, celebrated: ReadonlySet<string>): PlannedCelebration[] =>
    planFeedback(found, celebrated).filter((e): e is PlannedCelebration => !isCue(e));

/** How long a celebration stays on the code after its turn (its mark and its words), before it fades. */
export const LINGER_MS = 7000;
const FADE_MS = 600;
/** Space between the end of the code and the words beside it, in characters. */
const BESIDE_COLS = 3;

export interface Microfeedback {
    /** Plays them one after another; resolves when the last one's turn is done, or at once when stopped. Each stays
     *  marked on the code, its words beside it, for `LINGER_MS` more, while the review goes on. A cue is handed to
     *  `reveal` in its turn, which says whether it can be seen: only then is it given its time, and `show` (the laser
     *  pointer going to it) runs before the next plays. */
    play(plan: readonly PlannedEvent[], reveal?: (id: string) => boolean, show?: (id: string) => Promise<void>): Promise<void>;
    /** Ends what is playing (the learner typed on): the review follows at once. What is shown stays, and follows the code. */
    stop(): void;
    /** Places what is shown again after the code changed (a line added above moves it); what is gone goes. */
    relayout(): void;
    /** Removes everything at once (a Reset, another block). */
    clear(): void;
    readonly playing: boolean;
}

interface Shown { a: Achievement; mark: HTMLElement; tag: HTMLElement; timer: number }

export function createMicrofeedback(o: {stack: HTMLElement; editor: HTMLElement; rowAt: (line: number) => HTMLElement | undefined;
    charWidth: () => number; text: () => string; sound: () => boolean}): Microfeedback {
    const layer = document.createElement('div');layer.className = 'cp-micro';layer.setAttribute('aria-hidden', 'true');
    // Read to a screen reader as it plays: the words, not the mark.
    const live = document.createElement('div');live.className = 'cp-micro-live';live.setAttribute('role', 'status');
    o.stack.append(layer, live);
    // The words go over the page, not in the editor: placed beside their line, they run on past the editor's edge
    // (over a panel docked beside it) instead of being cut off by it. Only the mark stays in the code.
    const tags = document.createElement('div');tags.className = 'cp-micro-tags';tags.setAttribute('aria-hidden', 'true');
    document.body.append(tags);
    const metrics = editorMetrics(o.rowAt, o.charWidth);
    let run = 0, wake: (() => void) | null = null, shown: Shown[] = [];
    const wait = (ms: number, mine: number) => new Promise<void>(done => {
        const t = window.setTimeout(() => { wake = null;done(); }, ms);
        wake = () => { clearTimeout(t);wake = null;done(); };
        if (mine !== run) wake();
    });
    /** Brings the line into the editor's view, when it is scrolled out. */
    function reveal(line: number) {
        const row = o.rowAt(line - 1);
        if (!row) return;
        const r = row.getBoundingClientRect(), e = o.editor.getBoundingClientRect();
        if (r.top < e.top || r.bottom > e.bottom) o.editor.scrollTop += r.top - e.top - e.height / 3;
    }
    /** Marks the piece of code and sets the words beside its line, to the right of the code; false when it can't be found. */
    function place(s: Shown): boolean {
        const lines = o.text().split('\n');
        const span = resolveSpan(lines, s.a.line, s.a.end_line ?? 0, s.a.text ?? '');
        const box = span && spanBox(span, lines, metrics);
        const row = span && metrics.row(span.fromLine);
        if (!span || !box || !row) return false;
        const pad = 2;
        Object.assign(s.mark.style, {left: `${box.left - pad}px`, top: `${box.top}px`, width: `${box.width + 2 * pad}px`, height: `${box.height}px`});
        // Beside the first line of the piece, past the end of the code on it (and on the lines the piece spans).
        let end = 0;
        for (let k = span.fromLine; k <= span.toLine; k++) end = Math.max(end, (lines[k] ?? '').trimEnd().length);
        // On the page: the stack's own place on screen (it scrolls with the code), hidden while its line is scrolled
        // out of the editor or the editor isn't on screen.
        const at = o.stack.getBoundingClientRect(), ed = o.editor.getBoundingClientRect();
        const x = at.left + row.left + (end + BESIDE_COLS) * metrics.charWidth, y = at.top + row.top + row.height / 2;
        const off = !ed.width || !ed.height || y < ed.top || y > ed.bottom || x > window.innerWidth;
        tags.style.fontSize = getComputedStyle(o.editor).fontSize;
        Object.assign(s.tag.style, {left: `${x}px`, top: `${y}px`, maxWidth: `${Math.max(120, window.innerWidth - x - 12)}px`, visibility: off ? 'hidden' : ''});
        return true;
    }
    function drop(s: Shown, fade: boolean) {
        clearTimeout(s.timer);
        shown = shown.filter(x => x !== s);
        if (!fade) { s.mark.remove();s.tag.remove();return; }
        s.mark.classList.add('fading');s.tag.classList.add('fading');
        window.setTimeout(() => { s.mark.remove();s.tag.remove(); }, FADE_MS);
    }
    function show(a: Achievement, ms: number): boolean {
        const tone = a.kind === 'section' ? 'cp-micro-done' : `cp-micro-${Math.max(1, Math.min(3, a.importance ?? 1))}`;
        const mark = document.createElement('div');mark.className = `cp-micro-mark ${tone}`;
        const tag = document.createElement('div');tag.className = `cp-micro-tag ${tone}`;tag.textContent = `${a.kind === 'section' ? '✓' : '✦'} ${a.message}`;
        const s: Shown = {a, mark, tag, timer: 0};
        if (!place(s)) return false;
        reveal(a.line);
        // One set of words beside a line: a newer one on the same line takes its place.
        for (const old of shown.filter(x => x.a.line === a.line)) drop(old, false);
        for (const old of shown) old.tag.classList.add('past');
        mark.style.setProperty('--cp-micro-ms', `${ms}ms`);
        layer.append(mark);tags.append(tag);shown.push(s);
        s.timer = window.setTimeout(() => drop(s, true), ms + LINGER_MS);
        live.textContent = a.message;
        if (o.sound()) playChime('achieve');
        return true;
    }
    // Words over the page follow their line as the code scrolls, the editor moves or resizes (a splitter, focus mode).
    const follow = () => { for (const s of shown) place(s); };
    o.editor.addEventListener('scroll', follow, {passive: true});
    window.addEventListener('resize', follow);
    new ResizeObserver(follow).observe(o.editor);
    return {
        get playing() { return !!wake; },
        async play(plan, reveal, point) {
            const mine = ++run;
            for (const [i, e] of plan.entries()) {
                if (mine !== run) {
                    // Stopped (the learner typed on): what is left to reveal is still revealed, at once; only
                    // the celebrations are cut short.
                    for (const rest of plan.slice(i)) if (isCue(rest)) reveal?.(rest.cue);
                    break;
                }
                if (isCue(e)) {
                    // Seen appearing: its own soft chime (when speech is on), and its moment.
                    // In turn: it lights up, the pointer goes to it, and only then the next.
                    if (reveal?.(e.cue)) { if (o.sound()) playChime('reveal');await Promise.all([wait(e.ms, mine), point?.(e.cue)]); }
                    continue;
                }
                if (!show(e.achievement, e.ms)) continue;
                await wait(e.ms, mine);
                if (i < plan.length - 1) await wait(GAP_MS, mine);
            }
        },
        stop() { run++;wake?.(); },
        relayout() { for (const s of [...shown]) if (!place(s)) drop(s, false); },
        clear() { run++;wake?.();for (const s of [...shown]) drop(s, false); },
    };
}

/**
 * Visual Hint: the element an answer expects next (its `next_cue`), when it is one of the diagram's, not revealed, and
 * not revealed by the answer itself; null otherwise.
 */
export function nextCueOf(found: readonly FeedbackEvent[] | undefined, cues: CueContext | undefined): string | null {
    if (!cues) return null;
    const revealing = new Set((found ?? []).flatMap(e => e && 'visual_cue' in e && typeof e.visual_cue === 'string' ? [e.visual_cue] : []));
    for (const e of found ?? []) {
        if (!e || !('next_cue' in e) || typeof e.next_cue !== 'string') continue;
        const id = e.next_cue;
        return cues.ids.has(id) && !cues.revealed.has(id) && !revealing.has(id) ? id : null;
    }
    return null;
}
