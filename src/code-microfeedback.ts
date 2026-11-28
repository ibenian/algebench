/**
 * Microfeedback: small, immediate celebrations of a conceptual achievement in the learner's code, played on the code
 * itself (Type along's editor) before the coach's review is shown and read.
 *
 * The coach's one review (the code_practice expert) recognizes the achievements by meaning and says where they are in
 * the learner's own code (`achievements`); the server already holds them to the rules (new concepts only, at most
 * three, never on a flagged line). Here the client decides, deterministically, how they play: the most important
 * first, one at a time, about two to three seconds in all, then the review. `planMicrofeedback` is pure (tested);
 * `createMicrofeedback` paints it.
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

/** At most this many a review, and about this long in all; one never shorter or longer than these. */
export const MAX_CELEBRATIONS = 3;
export const TOTAL_MS = 2700;
const MIN_MS = 850, MAX_MS = 1400;
/** The pause between two, so each is seen on its own. */
export const GAP_MS = 120;

/**
 * What plays, in order: the achievements not celebrated before (by concept; the server checks this too, this keeps
 * a stale reply from repeating one), each concept once, the most important first (ties keep the coach's order), at
 * most `MAX_CELEBRATIONS`, sharing `TOTAL_MS` between them.
 */
export function planMicrofeedback(found: readonly Achievement[] | undefined, celebrated: ReadonlySet<string>): PlannedCelebration[] {
    const seen = new Set(celebrated), kept: Achievement[] = [];
    for (const a of found ?? []) {
        if (!a || !a.concept || !a.message?.trim() || !(a.line >= 1) || seen.has(a.concept)) continue;
        seen.add(a.concept);kept.push(a);
    }
    const order = kept.map((a, i) => ({a, i})).sort((x, y) => (y.a.importance ?? 1) - (x.a.importance ?? 1) || x.i - y.i)
        .slice(0, MAX_CELEBRATIONS).map(x => x.a);
    if (!order.length) return [];
    const each = Math.max(MIN_MS, Math.min(MAX_MS, Math.round((TOTAL_MS - GAP_MS * (order.length - 1)) / order.length)));
    return order.map(achievement => ({achievement, ms: each}));
}

/** How long a celebration stays on the code after its turn (its mark and its words), before it fades. */
export const LINGER_MS = 7000;
const FADE_MS = 600;
/** Space between the end of the code and the words beside it, in characters. */
const BESIDE_COLS = 3;

export interface Microfeedback {
    /** Plays them one after another; resolves when the last one's turn is done, or at once when stopped. Each stays
     *  marked on the code, its words beside it, for `LINGER_MS` more, while the review goes on. */
    play(plan: readonly PlannedCelebration[]): Promise<void>;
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
        Object.assign(s.tag.style, {left: `${row.left + (end + BESIDE_COLS) * metrics.charWidth}px`, top: `${row.top + row.height / 2}px`});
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
        layer.append(mark, tag);shown.push(s);
        s.timer = window.setTimeout(() => drop(s, true), ms + LINGER_MS);
        live.textContent = a.message;
        if (o.sound()) playChime('achieve');
        return true;
    }
    return {
        get playing() { return !!wake; },
        async play(plan) {
            const mine = ++run;
            for (const [i, {achievement, ms}] of plan.entries()) {
                if (mine !== run) break;
                if (!show(achievement, ms)) continue;
                await wait(ms, mine);
                if (i < plan.length - 1) await wait(GAP_MS, mine);
            }
        },
        stop() { run++;wake?.(); },
        relayout() { for (const s of [...shown]) if (!place(s)) drop(s, false); },
        clear() { run++;wake?.();for (const s of [...shown]) drop(s, false); },
    };
}
