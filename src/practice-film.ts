/**
 * Game Film (docs/game-film.md): the recording of a learner's Type along session, as data. Opt-in. Every keystroke,
 * selection, button, message to and from the coach and time away, with when it happened, so the session can be
 * played back as it was and read by the film coach (the code_film expert). Nothing here touches the page.
 */
import type { CodeMark } from '/code-canvas-core.js';
import { commonLines } from '/code-assist-play.js';

/** One thing that happened, `t` ms into the film (time away from the page is left out, and noted as `away`). */
export type FilmEvent =
    /** An edit: `del` characters removed at `at`, then `ins` put there; by the learner unless said otherwise. */
    | {t: number; k: 'edit'; at: number; del: number; ins: string; by?: 'ai' | 'paste'}
    /** The caret moved (`a` = `b`) or a piece was selected, other than by an edit. */
    | {t: number; k: 'caret'; a: number; b: number}
    /** A message in Type along's chat. */
    | {t: number; k: 'say'; who: 'learner' | 'coach'; text: string}
    /** Something done around the code: a button pressed, reference lines seen, a review asked for. */
    | {t: number; k: 'act'; what: string}
    /** Away for `ms`, not counted in the film's time. */
    | {t: number; k: 'away'; ms: number; why: string}
    /** How many of the reference's lines are in the editor, when that changed. */
    | {t: number; k: 'score'; exact: number; of: number};

export interface FilmComment { t: number; kind: FilmCommentKind; say: string; select: string;
    /** Drawn over the code as it is said; then a walk through the code, step by step, the film standing still. */
    draw?: CodeMark[]; walk?: FilmBeat[];
    /** Said after a question, as the film goes on. */
    onward?: string;
    /** A question's answer, once the learner gave one, and what the coach said to it. */
    answer?: string; reply?: string }
export interface FilmBeat { say: string; select?: string; draw?: CodeMark[]; keep?: boolean }
export type FilmCommentKind = 'intro' | 'ahead' | 'praise' | 'mistake' | 'pause' | 'thinking' | 'tip' | 'question';
/** The film coach's full evaluation, each point tied to its time in the film. */
export interface FilmReview {
    at: number;
    /** How long the film was when it was reviewed: one that went on since can be reviewed again. */
    upTo: number;
    headline: string; summary: string;
    strengths: {point: string; t: number}[];
    struggles: {title: string; t: number; what: string; why: string; tip: string}[];
    practice: string[];
    comments: FilmComment[];
}

export interface Film {
    id: string;
    /** The lesson, file and block typed (practice-store.ts's attemptKey). */
    block: string;
    title: string;
    startedAt: number; updatedAt: number;
    /** The editor when the film began. */
    start: string;
    events: FilmEvent[];
    /** The code was completed in this film. */
    done: boolean;
    /** False while it can go on; true once the learner stopped recording. Films from before this was kept have none. */
    stopped?: boolean;
    review?: FilmReview;
    /** Where the learner left off watching it, in the film's time. */
    watched?: number;
}

/** Nothing at all for this long on the page is time away, not a pause to think. */
export const IDLE_AWAY_MS = 5 * 60_000;
/** A film stops growing here: hours of typing, or a page left with something changing on its own. */
export const MAX_EVENTS = 40_000;
const MAX_SAID = 2000;

export const filmLength = (film: Film): number => film.events.at(-1)?.t ?? 0;
/** Where watching goes on: where it was left, or the start for a film not begun or seen to its end. */
export const leftAt = (film: Film, pos = film.watched ?? 0): number => pos > 0 && pos < filmLength(film) ? Math.round(pos) : 0;

/** The single edit that takes `from` to `to`; `caret`, where it ended, tells a repeated letter's place apart. */
export function editOf(from: string, to: string, caret = to.length): {at: number; del: number; ins: string} | null {
    if (from === to) return null;
    const tailMax = Math.min(from.length, to.length, Math.max(0, to.length - caret));
    let tail = 0;
    while (tail < tailMax && from[from.length - 1 - tail] === to[to.length - 1 - tail]) tail++;
    let head = 0;
    while (head < from.length - tail && head < to.length - tail && from[head] === to[head]) head++;
    // The caret was not at the end of what changed (undo, an edit from outside): what both end with stays, as it is.
    while (tail < from.length - head && tail < to.length - head && from[from.length - 1 - tail] === to[to.length - 1 - tail]) tail++;
    return {at: head, del: from.length - head - tail, ins: to.slice(head, to.length - tail)};
}

/** Records a film. `now` is a clock in ms (performance.now). */
export class FilmRecorder {
    private text: string;
    private clock: number;
    private last: number;
    private away: {since: number; why: string} | null = null;
    private exact = -1;
    readonly film: Film;
    private readonly now: () => number;
    constructor(film: Film, now: () => number) {
        this.film = film;this.now = now;
        this.text = filmText(film);this.clock = filmLength(film);this.last = now();
        for (const e of film.events) if (e.k === 'score') this.exact = e.exact;
    }
    get full(): boolean { return this.film.events.length >= MAX_EVENTS; }
    /** The film's time now, moving its clock on; away time is noted and left out. */
    private tick(): number {
        const now = this.now(), gap = now - this.last;this.last = now;
        if (this.away) {
            const ms = now - this.away.since, why = this.away.why;this.away = null;
            if (ms > 1000) this.add({t: this.clock, k: 'away', ms: Math.round(ms), why});
        } else if (gap > IDLE_AWAY_MS) this.add({t: this.clock, k: 'away', ms: Math.round(gap), why: 'nothing happened'});
        else this.clock += Math.max(0, gap);
        return Math.round(this.clock);
    }
    private add(e: FilmEvent): void {
        if (this.full) return;
        e.t = Math.round(e.t);this.film.events.push(e);this.film.updatedAt = Date.now();
    }
    /** The page is hidden, or the learner went elsewhere in the lesson: the clock stops until something happens again. */
    leave(why: string): void { if (!this.away) { this.tick();this.away = {since: this.last, why}; } }
    back(): void { if (this.away) this.tick(); }
    edit(text: string, caret: number, by?: 'ai' | 'paste'): void {
        const e = editOf(this.text, text, caret);
        if (!e || this.full) return;
        this.text = text;this.add({t: this.tick(), k: 'edit', ...e, ...(by ? {by} : {})});
    }
    caret(a: number, b: number): void {
        const before = this.film.events.at(-1);
        // Where typing leaves the caret goes without saying; a drag is one selection, not one a step.
        if (before?.k === 'edit' && a === b && a === before.at + before.ins.length) return;
        if (before?.k === 'caret' && before.a === a && before.b === b) return;
        const t = this.tick(), at = this.film.events.at(-1);
        if (at?.k === 'caret' && t - at.t < 80) { at.a = a;at.b = b;return; }
        this.add({t, k: 'caret', a, b});
    }
    act(what: string): void { this.add({t: this.tick(), k: 'act', what: what.slice(0, 200)}); }
    /** A message; what it returns sets its words as they come (they are said, not there at once). */
    say(who: 'learner' | 'coach', text: string): (text: string) => void {
        const e: FilmEvent = {t: this.tick(), k: 'say', who, text: text.slice(0, MAX_SAID)};
        this.add(e);
        return now => { e.text = now.slice(0, MAX_SAID); };
    }
    score(exact: number, of: number): void {
        if (exact === this.exact) return;
        this.exact = exact;this.add({t: this.tick(), k: 'score', exact, of});
    }
}

export const newFilm = (block: string, title: string, start: string, id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`): Film =>
    ({id, block, title, startedAt: Date.now(), updatedAt: Date.now(), start, events: [], done: false, stopped: false});

/** Whether there is anything to watch: more than a slip of the hand. */
export const worthKeeping = (film: Film): boolean => film.events.filter(e => e.k === 'edit').length >= 5 || film.events.some(e => e.k === 'say' && e.who === 'learner');

// ── Playing it: the editor at any moment ──

export interface FilmState { text: string; a: number; b: number; /** The events already played. */ i: number }
export const startOf = (film: Film): FilmState => ({text: film.start, a: film.start.length, b: film.start.length, i: 0});
/** One event further. */
export function step(s: FilmState, e: FilmEvent): FilmState {
    if (e.k === 'edit') { const at = e.at + e.ins.length;return {text: s.text.slice(0, e.at) + e.ins + s.text.slice(e.at + e.del), a: at, b: at, i: s.i + 1}; }
    if (e.k === 'caret') return {...s, a: Math.min(e.a, s.text.length), b: Math.min(e.b, s.text.length), i: s.i + 1};
    return {...s, i: s.i + 1};
}
/** The editor `t` ms into the film. */
export function stateAt(film: Film, t: number): FilmState {
    let s = startOf(film);
    for (const e of film.events) { if (e.t > t) break;s = step(s, e); }
    return s;
}
export const filmText = (film: Film): string => stateAt(film, Infinity).text;

// ── Reading it: the film as numbered moments, for the film coach ──

/** A stretch of the film told in words: `from` to `t`, both ms. The coach names moments by number (from 1). */
export interface Moment { from: number; t: number; text: string }
/** A pause this long ends a stretch of typing. */
const BURST_GAP = 2500;
/** Pauses this long are told: long enough to be thinking, or stuck. */
const TELL_PAUSE = 4000;
export const MAX_MOMENTS = 240;

export const clock = (ms: number): string => { const s = Math.max(0, Math.round(ms / 1000));return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const cut = (text: string, n: number) => text.length > n ? `${text.slice(0, n - 1)}…` : text;
const flat = (text: string) => text.replace(/\s*\n\s*/g, ' ⏎ ').trim();
const lineAt = (text: string, at: number) => { let n = 0;for (let k = text.indexOf('\n'); k >= 0 && k < at; k = text.indexOf('\n', k + 1)) n++;return n; };

/** The lines changed between two editors, as a small diff numbered as each has them. */
function changes(from: string, to: string): string[] {
    const a = from.split('\n'), b = to.split('\n'), out: string[] = [];
    let i = 0, j = 0;
    for (const [ki, kj] of [...commonLines(a, b), [a.length, b.length] as [number, number]]) {
        for (; i < ki; i++) if (a[i]!.trim()) out.push(`- ${i + 1}: ${cut(a[i]!, 160)}`);
        for (; j < kj; j++) if (b[j]!.trim()) out.push(`+ ${j + 1}: ${cut(b[j]!, 160)}`);
        i = ki + 1;j = kj + 1;
    }
    return out.length > 14 ? [...out.slice(0, 13), `(and ${out.length - 13} more lines)`] : out;
}

interface Burst { from: number; t: number; before: string; after: string; line: number; typed: number; by: 'learner' | 'ai' | 'paste'; score?: string; erased: {at: number; text: string}[] }

/**
 * The film as moments: each a stretch of typing on a line (what changed, what was typed and then erased), a message,
 * a button, time away; with the pause before it when it was long.
 */
export function moments(film: Film, perLine = true, gap = BURST_GAP): Moment[] {
    const out: Moment[] = [];
    let s = startOf(film), burst: Burst | null = null, ended = 0;
    const put = (from: number, t: number, text: string) => {
        const pause = from - ended;
        out.push({from, t, text: `${pause >= TELL_PAUSE ? `(after a ${Math.round(pause / 1000)} s pause) ` : ''}${text}`});ended = Math.max(ended, t);
    };
    const close = () => {
        const b = burst;burst = null;
        if (!b) return;
        const diff = changes(b.before, b.after), erased = b.erased.map(x => flat(x.text)).filter(x => x.length > 1).slice(0, 4).map(x => `"${cut(x, 70)}"`);
        const who = b.by === 'ai' ? 'The AI typed' : b.by === 'paste' ? 'Pasted' : 'Typed';
        const how = [`${b.typed} characters${b.t > b.from ? ` in ${Math.max(1, Math.round((b.t - b.from) / 1000))} s` : ''}`, erased.length ? `erased ${erased.join(', ')}` : ''].filter(Boolean).join('; ');
        put(b.from, b.t, `${who} ${how}${diff.length ? `\n${diff.map(l => `    ${l}`).join('\n')}` : erased.length ? '\n    (nothing left of it)' : ''}${b.score ?? ''}`);
    };
    for (const e of film.events) {
        const before: FilmState = s;s = step(s, e);
        if (e.k === 'caret') continue;
        if (e.k !== 'edit') {
            if (e.k === 'score') { if (burst) burst.score = `\n    [${e.exact} of ${e.of} reference lines now in place]`;continue; }
            close();
            if (e.k === 'say') { if (e.text.trim()) put(e.t, e.t, `${e.who === 'learner' ? 'Learner to the coach' : 'Coach'}: ${cut(flat(e.text), 400)}`); }
            else if (e.k === 'act') put(e.t, e.t, e.what);
            else put(e.t, e.t, `Away for ${clock(e.ms)} (${e.why})`);
            continue;
        }
        const by = e.by ?? 'learner', line = lineAt(before.text, e.at);
        if (burst && (e.t - burst.t > gap || burst.by !== by || (perLine && by === 'learner' && line !== burst.line))) close();
        burst ??= {from: e.t, t: e.t, before: before.text, after: '', line, typed: 0, by, erased: []};
        burst.t = e.t;burst.after = s.text;burst.typed += e.ins.length;
        if (e.del) {
            const gone = before.text.slice(e.at, e.at + e.del), run = burst.erased.at(-1);
            // Backspace after backspace is one erasure (and Delete after Delete).
            if (run && e.at + e.del === run.at) { run.at = e.at;run.text = gone + run.text; }
            else if (run && e.at === run.at) run.text += gone;
            else burst.erased.push({at: e.at, text: gone});
        }
    }
    close();
    return out;
}

/** The moments as sent to the coach, never more than MAX_MOMENTS: a long film is told in longer stretches. */
export function toldMoments(film: Film): Moment[] {
    let all = moments(film);
    for (const [perLine, gap] of [[true, 6000], [false, 10_000], [false, 30_000]] as const) { if (all.length <= MAX_MOMENTS) return all;all = moments(film, perLine, gap); }
    return all.length <= MAX_MOMENTS ? all : [...all.slice(0, MAX_MOMENTS / 2), ...all.slice(-MAX_MOMENTS / 2)];
}
/** The moments, numbered, as the text the coach reads. */
export function timeline(told: Moment[], max = 60_000): string {
    const lines = told.map((m, k) => `#${k + 1} [${clock(m.from)}] ${m.text}`);
    // Too long all the same (big pastes, long talks): each is cut to its share.
    const text = lines.join('\n');
    return text.length <= max ? text : lines.map(l => cut(l, Math.max(40, Math.floor(max / lines.length) - 1))).join('\n');
}

/** The session in numbers, a line each. */
export function filmStats(film: Film): string {
    const edits = film.events.filter(e => e.k === 'edit'), mine = edits.filter(e => !e.by);
    const typed = mine.reduce((n, e) => n + e.ins.length, 0), erased = mine.reduce((n, e) => n + e.del, 0);
    const pauses: number[] = [];
    let last = 0;
    for (const e of film.events) { if (e.t - last >= 5000) pauses.push(e.t - last);last = e.t; }
    const count = (k: (e: FilmEvent) => boolean) => film.events.filter(k).length;
    const away = film.events.reduce((n, e) => n + (e.k === 'away' ? e.ms : 0), 0);
    return [
        `Length: ${clock(filmLength(film))}${away ? ` (and ${clock(away)} away)` : ''}; the code was ${film.done ? 'finished' : 'not finished'}`,
        `Typed ${typed} characters, erased ${erased}${typed ? ` (${Math.round(100 * erased / typed)}%)` : ''}`,
        `Pauses of 5 s or more: ${pauses.length}${pauses.length ? `, ${clock(pauses.reduce((a, b) => a + b, 0))} in all, the longest ${clock(Math.max(...pauses))}` : ''}`,
        `Messages to the coach: ${count(e => e.k === 'say' && e.who === 'learner')}`,
        `Characters typed by the AI: ${edits.reduce((n, e) => n + (e.by === 'ai' ? e.ins.length : 0), 0)}; pasted: ${edits.reduce((n, e) => n + (e.by === 'paste' ? e.ins.length : 0), 0)}`,
    ].join('\n');
}
