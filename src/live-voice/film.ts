/**
 * The live voice and Game Film (docs/game-film.md): what it is told of the learner's recorded session and the film
 * coach's review of it, and how it plays the film. Type Along (code-practice.ts) registers the film here.
 */
import { clock, filmLength } from '/practice-film.js';
import type { Film, FilmComment } from '/practice-film.js';

export interface FilmNow {
    recording: boolean; open: boolean; film: Film | null;
    state: 'stopped' | 'playing' | 'paused'; pos: number;
    reviewing: boolean; failed?: string;
    /** What the coach is saying over the paused film, or asked and waits to hear about. */
    comment: FilmComment | null; waiting: boolean;
}
export type FilmMove = 'play' | 'pause' | 'stop' | 'goto' | 'review';
export interface FilmRemote {
    now(): FilmNow;
    /** Its films read, so that `now` has the latest of this code. */
    load(): Promise<void>;
    /** Do it, the panel opened for it; why it could not, or ''. */
    move(what: FilmMove, t?: number): Promise<string>;
}

let remote: FilmRemote | null = null;
export function registerFilm(r: FilmRemote): void { remote = r; }

/** "1:05" or seconds, as ms; NaN for anything else. */
export function filmTime(v: unknown): number {
    const m = /^(?:(\d+):)?(\d+(?:\.\d+)?)$/.exec(String(v ?? '').trim());
    return m ? (Number(m[1] ?? 0) * 60 + Number(m[2])) * 1000 : NaN;
}

/** In short, for get_status; null when there is nothing of it to say. */
export function filmBrief(n: FilmNow | null = remote?.now() ?? null): Record<string, unknown> | null {
    if (!n || (!n.recording && !n.open && n.state === 'stopped')) return null;
    const f = n.film;
    return {
        ...(n.recording ? { recording: 'Their typing is being recorded, as they chose.' } : {}),
        ...(f && (n.open || n.state !== 'stopped') ? { state: n.state, at: clock(n.pos), length: clock(filmLength(f)) } : {}),
        ...(n.state !== 'stopped' ? { editor_shows: 'The recording, not their code of now: an earlier moment, unfinished on purpose. Its mistakes may be long put right. Their own code is put aside and comes back when the film ends. Nobody can type in it meanwhile.' } : {}),
        ...(n.comment ? { coach_says: { kind: n.comment.kind, say: n.comment.say }, ...(n.waiting ? { waiting: 'The film waits for the learner to answer that. They type it to the coach, or tell you: then talk it over, and film_play goes on.' } : {}) } : {}),
        ...(n.reviewing ? { review: 'being made' } : f?.review ? { review: f.review.headline, more: 'The whole review: type_along, action film_status.' } : {}),
    };
}

/** All of it: the film, and the coach's whole review, each point with its time. */
export async function filmStatus(): Promise<Record<string, unknown>> {
    if (!remote) throw new Error('Type Along is not on this page.');
    await remote.load();
    return filmReport(remote.now());
}
export function filmReport(n: FilmNow): Record<string, unknown> {
    const f = n.film, r = f?.review;
    if (!f) return { film: 'none', recording: n.recording, note: n.recording ? 'Recording is on: a film begins as they type.' : 'No session of theirs with this code is recorded. Recording is off until they turn it on themselves: Film in Type Along\'s toolbar, then Turn on recording. You cannot do that for them.' };
    return {
        ...filmBrief({ ...n, open: true }), recorded: new Date(f.startedAt).toLocaleString(), code_finished: f.done,
        ...(n.failed ? { review_failed: n.failed } : {}),
        review: n.reviewing ? 'being made: about half a minute' : !r ? 'none yet: film_review has the coach make it' : {
            headline: r.headline, summary: r.summary,
            did_well: r.strengths.map(s => ({ at: clock(s.t), point: s.point })),
            struggled: r.struggles.map(s => ({ at: clock(s.t), title: s.title, what: s.what, why: s.why, tip: s.tip })),
            practice: r.practice,
            comments: r.comments.map(c => ({ at: clock(c.t), kind: c.kind, say: [c.say, ...(c.walk ?? []).map(b => b.say)].join(' '), ...(c.answer ? { learner_answered: c.answer } : {}), ...(c.reply ? { coach_replied: c.reply } : {}) })),
        },
        more: undefined,   // this is the whole of it
    };
}

/** Play, pause, move or review it; what it is after that. */
export async function moveFilm(what: FilmMove, time?: unknown): Promise<Record<string, unknown>> {
    if (!remote) throw new Error('Type Along is not on this page.');
    const t = filmTime(time);
    if (what === 'goto' && Number.isNaN(t)) throw new Error('Give the time to go to, as film_status has it: 1:05.');
    const no = await remote.move(what, Number.isNaN(t) ? undefined : t);
    if (no) throw new Error(no);
    return { done: true, ...filmBrief(remote.now()) };
}
