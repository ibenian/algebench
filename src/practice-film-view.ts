/**
 * Game Film's panel in Type along (docs/game-film.md): turn recording on, pick a film, play it back in the editor with
 * the film coach's commentary, and read its evaluation. Type along (code-practice.ts) lends it the editor (`FilmHost`):
 * while a film plays the learner's own code is put aside, and it comes back when the film stops or they take over.
 */
import type { CodeMark } from '/code-canvas-core.js';
import { invokeExpert } from '/expert-client.js';
import { renderMarkdown } from '/labels.js';
import { clock, filmLength, leftAt, filmStats, filmText, stateAt, step, timeline, toldMoments } from '/practice-film.js';
import type { Film, FilmBeat, FilmComment, FilmReview, FilmState, Moment } from '/practice-film.js';
import type { FilmStore } from '/practice-film-store.js';

export interface FilmHost {
    /** The keyboard for the film: a run number, good until the learner (or another voice) takes it back; or why it can't have it. */
    take(): number | string;
    running(run: number): boolean;
    /** Stop the coach's voice and hold the film where it is: the editor stays the film's. */
    hold(): void;
    /** The editor back to the learner, with their own code. */
    release(): void;
    /** The film's editor, painted; `ai`, the AI was typing. */
    show(s: FilmState, ai: boolean): void;
    /** Light a piece of the code on show; '' clears it. */
    light(snippet: string): void;
    /** Draw over the code, after wiping what was drawn unless `keep`; none only wipes. Resolves when drawn. */
    draw(marks: readonly CodeMark[], keep?: boolean): Promise<void>;
    /** Said (aloud when the speaker is on) as its words appear in `into`; throws when the run ends first. */
    say(text: string, into: HTMLElement, run: number): Promise<void>;
    /** What the expert is told of the code (language, reference, solutions). */
    about(): Promise<Record<string, unknown>>;
    /** Recording on or off, as the learner says. */
    recordingOn(): boolean;
    setRecording(on: boolean): void;
    /** The film being recorded now, if any. */
    recordingNow(): Film | null;
    /** Everything recorded so far is saved. */
    flush(): Promise<void>;
    /** The film being recorded was deleted. */
    forget(id: string): void;
    /** The panel shown in full, should it be folded. */
    unfold(): void;
}

interface WireReview { headline: string; summary: string; opening?: string; practice: string[]; strengths: {point: string; moment: number}[];
    struggles: {title: string; moment: number; what: string; why: string; tip: string}[]; comments: {moment: number; kind: FilmComment['kind']; say: string; select: string; draw?: CodeMark[]; walk?: FilmBeat[]; onward?: string}[] }

const KINDS: Record<FilmComment['kind'], [icon: string, label: string]> = {
    intro: ['🎬', 'The film begins'], ahead: ['👀', 'Watch for this'], praise: ['👏', 'Good move'], mistake: ['⚠️', 'Look at this'], pause: ['⏳', 'A pause'], thinking: ['💭', 'What you may have been thinking'], tip: ['💡', 'Tip'], question: ['❓', 'Your turn'],
};
const SPEEDS = [1, 2, 4, 0.5];
/** With "Skip pauses" on, a pause plays for this long at most. */
const PAUSE_LEFT = 1200;
/** A pause longer than this is told on the bar as it goes by. */
const PAUSE_TOLD = 4000;
const sleep = (ms: number) => new Promise<void>(res => window.setTimeout(res, ms));

/** The expert's review with each point at its time in the film. */
export function placeReview(r: WireReview, told: readonly Moment[], upTo: number): FilmReview {
    const at = (n: number) => told[n - 1]?.t ?? 0;
    // A pause, and what to watch for next, are spoken of while the film still waits: shortly before the typing.
    const waited = (n: number) => { const m = told[n - 1], before = told[n - 2]?.t ?? 0;return m ? Math.max(before, m.from - Math.min(1500, (m.from - before) / 3)) : 0; };
    return {at: Date.now(), upTo, headline: r.headline, summary: r.summary, practice: r.practice,
        strengths: r.strengths.map(s => ({point: s.point, t: at(s.moment)})),
        struggles: r.struggles.map(({moment, ...s}) => ({...s, t: at(moment)})),
        comments: [...(r.opening ? [{t: 0, kind: 'intro' as const, say: r.opening, select: ''}] : []), ...r.comments.map(({moment, ...c}) => ({...c, t: c.kind === 'pause' || c.kind === 'ahead' ? waited(moment) : at(moment)}))].sort((a, b) => a.t - b.t)};
}

export function createFilmView(host: FilmHost, store: FilmStore) {
    const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = '') => Object.assign(document.createElement(tag), {className: cls, textContent: text});
    /** The chat's own waiting dots. */
    const dots = () => { const d = make('div', 'chat-loading');d.append(make('span', ''), make('span', ''), make('span', ''));return d; };
    const button = (text: string, title: string, cls = '') => { const b = make('button', `cp-film-btn ${cls}`.trim(), text);b.type = 'button';b.title = title;b.setAttribute('aria-label', title);return b; };
    const md = (cls: string, text: string) => { const e = make('div', cls);e.innerHTML = renderMarkdown(text, {untrusted: true, glossary: false});return e; };

    const el = make('section', 'cp-film');el.hidden = true;el.setAttribute('aria-label', 'Game Film');
    /** On the pane's header while the film's tab is in front. */
    const tools = make('div', 'cp-film-tools'), status = make('span', 'cp-film-status');status.setAttribute('role', 'status');
    const record = button('', '', 'cp-film-record');
    tools.hidden = true;tools.append(status, record);
    const note = make('div', 'cp-film-note');
    const pickRow = make('div', 'cp-film-row'), pick = make('select', 'cp-film-pick'), reviewBtn = button('', '', 'cp-film-review'), del = button('Delete', 'Delete this film');
    pick.setAttribute('aria-label', 'Film to watch');pickRow.append(pick, reviewBtn, del);
    const bar = make('div', 'cp-film-row cp-film-bar');
    const restart = button('⏮', 'Back to the start'), play = button('▶', 'Play', 'cp-film-play'), stop = button('⏹', 'Stop: your own code comes back. Play goes on from here later');
    const track = make('div', 'cp-film-track'), seek = make('input', 'cp-film-seek'), marks = make('div', 'cp-film-marks'), time = make('span', 'cp-film-time');
    seek.type = 'range';seek.min = '0';seek.step = '100';seek.setAttribute('aria-label', 'Time in the film');
    const tip = make('div', 'cp-film-peek');tip.hidden = true;track.append(seek, marks, tip);   // what a mark is
    const speed = button('1×', 'Playing speed'), skip = button('Skip pauses', 'Play long pauses short; off, the film keeps its real timing');
    skip.setAttribute('aria-pressed', 'false');
    bar.append(restart, play, stop, track, time, speed, skip);
    const nowLine = make('div', 'cp-film-now');nowLine.setAttribute('aria-live', 'off');   // what goes on, under the bar: nothing in the bar moves
    const thread = make('div', 'cp-film-thread');thread.setAttribute('aria-live', 'polite');
    el.append(note, pickRow, bar, nowLine, thread);

    let block = '', films: Film[] = [], film: Film | null = null;
    let run = 0, state: 'stopped' | 'playing' | 'paused' = 'stopped';
    let pos = 0, at: FilmState | null = null, rate = 1, skipping = false;
    /** The comments already said (or gone past) in this playing. */
    let said = new Set<FilmComment>();
    const reviewing = new Set<string>();
    const failed = new Map<string, string>();
    let marksOf = '';
    /** The review's own Play button. */
    let watch: HTMLButtonElement | null = null;
    /** The comment being said, and that it waits for the learner's answer; why the keyboard was refused last. */
    let saying: FilmComment | null = null, waiting = false, passed = false, refused = '';

    // ── Where it was left ──
    let unsaved: Film | null = null, saveTimer = 0;
    const save = (): void => { clearTimeout(saveTimer);const f = unsaved;unsaved = null;if (f) void store.put(f); };
    /** Keeps where the film stands with the film, so that it goes on from there another day. */
    function keep(): void {
        if (!film || leftAt(film) === leftAt(film, pos)) return;
        if (unsaved !== film) save();
        film.watched = leftAt(film, pos);unsaved = film;
        clearTimeout(saveTimer);saveTimer = window.setTimeout(save, 400);
    }
    /** To where the film was left, its code not shown yet. */
    function fromLeft(): void { pos = film ? leftAt(film) : 0;at = null;said = new Set(); }
    const leaving = (): void => { if (state !== 'stopped') keep();save(); };
    window.addEventListener('pagehide', leaving);
    document.addEventListener('visibilitychange', () => { if (document.hidden) leaving(); });

    // ── The panel ──
    function paint(): void {
        const on = host.recordingOn(), now = host.recordingNow();
        record.textContent = on ? '■ Stop' : '● Record';record.setAttribute('aria-pressed', String(on));
        record.title = on ? 'Stop recording your sessions (films already made are kept)' : 'Record what you type here from now on, to watch it with the coach';
        record.setAttribute('aria-label', record.title);
        status.textContent = now ? `Recording · ${clock(filmLength(now))}` : on ? 'Recording starts when you type' : '';
        note.hidden = !!films.length;   // what this is, until there is a film
        note.textContent = on ? 'Type as you always do, and stop the recording when you are done: the film opens, and if the code is complete the coach goes over it by itself. Films stay in this browser; only a written timeline of one goes to the AI coach, when it is reviewed.'
            : 'Watch your own coding session with the coach, as a team goes over its match. Press Record and write as you always do: every keystroke, pause, correction and question is kept with its timing. '
                + 'When you stop, the session plays back in the editor, and the coach stops at the moments that mattered: it shows on your code what went right or wrong, asks what you were thinking, and says what to practise next. '
                + 'Films stay in this browser; only a written timeline of one goes to the AI coach, when it is reviewed.';
        pickRow.hidden = bar.hidden = nowLine.hidden = !film;
        if (!film) return;
        const length = filmLength(film), busy = reviewing.has(film.id), stale = !!film.review && length > film.review.upTo + 1000;
        reviewBtn.textContent = busy ? 'The coach is watching…' : film.review ? 'Review again' : '✦ Review with the coach';
        reviewBtn.title = film.review && !stale ? 'Have the coach go over this film again' : 'The coach goes over the whole film: an evaluation, and commentary as it plays';
        reviewBtn.disabled = busy;reviewBtn.classList.toggle('primary', !film.review || stale);
        play.textContent = state === 'playing' ? '⏸' : '▶';play.title = state === 'playing' ? 'Pause' : state === 'paused' ? 'Go on' : leftAt(film, pos) ? `Go on from ${clock(pos)}, where you left off` : 'Play the film in the editor';
        play.setAttribute('aria-label', play.title);stop.disabled = state === 'stopped';
        if (watch) { const on = leftAt(film, pos);watch.textContent = on ? `▶ Go on with the coach from ${clock(on)}` : '▶ Watch it with the coach';watch.title = on ? 'Go on where you left off. ⏮ goes back to the start' : 'Play the film from the start with the coach\'s commentary';watch.setAttribute('aria-label', watch.title); }
        seek.max = String(Math.max(1, length));
        // Made anew only when they change: one may be pointed at.
        const marked = `${film.id} ${film.review?.at ?? ''} ${length}`;
        if (marked !== marksOf) { marksOf = marked;tip.hidden = true;marks.replaceChildren(...(film.review?.comments ?? []).map(c => {
            const m = make('span', `cp-film-mark ${c.kind}`);m.style.left = `${100 * c.t / Math.max(1, length)}%`;const [icon, label] = KINDS[c.kind];m.setAttribute('aria-label', `The coach stops here: ${label}, ${clock(c.t)}`);
            m.addEventListener('pointerenter', () => {
                const head = make('b', ''), said = make('span', '');head.textContent = `${icon} ${label} · ${clock(c.t)}`;
                const say = c.say.replace(/[`*]/g, '');
                said.textContent = say.length > 140 ? `${say.slice(0, 140).replace(/\s+\S*$/, '')}…` : say;
                tip.replaceChildren(head, said);tip.hidden = false;
                tip.style.left = `${Math.max(0, Math.min(marks.offsetLeft + m.offsetLeft - tip.offsetWidth / 2, track.offsetWidth - tip.offsetWidth))}px`;
            });
            m.addEventListener('pointerleave', () => { tip.hidden = true; });
            m.addEventListener('click', () => void goTo(c.t, state === 'playing'));return m;
        })); }
        paintTime();
    }
    function paintTime(pause = 0): void {
        const length = film ? filmLength(film) : 0;
        seek.value = String(pos);time.textContent = `${clock(pos)} / ${clock(length)}`;
        nowLine.textContent = pause ? `⏳ You paused ${Math.round(pause / 1000)} s here` : '';
    }
    function paintPick(): void {
        pick.replaceChildren(...films.map(f => {
            const day = new Date(f.startedAt).toLocaleString([], {month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'});
            const o = make('option', '', `${day} · ${clock(filmLength(f))}${f.done ? ' · finished' : ''}${f.review ? ' · reviewed' : ''}${leftAt(f) ? ` · left at ${clock(leftAt(f))}` : ''}`);o.value = f.id;return o;
        }));
        if (film) pick.value = film.id;
    }
    async function load(want?: string): Promise<void> {
        const forBlock = block;
        await host.flush();save();
        const found = block ? await store.list(block) : [];
        if (block !== forBlock) return;
        // The one being recorded is the live one, not its copy.
        const now = host.recordingNow();
        films = found.map(f => now && f.id === now.id ? now : f);
        const before = film;
        film = films.find(f => f.id === (want ?? film?.id)) ?? films[0] ?? null;
        if (film?.id !== before?.id) fromLeft();
        paintPick();showReview();paint();
    }
    /** The evaluation: what it says, each point with its time in the film, which goes there. */
    function showReview(): void {
        thread.replaceChildren();watch = null;
        if (!film) return;
        const why = failed.get(film.id), r = film.review;
        if (reviewing.has(film.id)) {
            const wait = make('div', 'cp-film-wait');wait.append(dots(), make('span', '', 'The coach is watching your film. It takes a little while.'));thread.append(wait);
        }
        else if (why) thread.append(make('div', 'cp-film-wait failed', why));
        if (!r) return;
        const jump = (t: number) => { const b = button(clock(t), 'Watch this moment', 'cp-film-at');b.addEventListener('click', () => void goTo(Math.max(0, t - 6000), true));return b; };
        const box = make('details', 'cp-film-eval');box.open = true;
        const title = make('summary', '');title.append(md('cp-film-headline', r.headline || 'The coach\'s review'));
        box.append(title, md('', r.summary));
        const list = (name: string, items: HTMLElement[]) => { if (items.length) { const ul = make('ul', '');ul.append(...items);box.append(make('h4', '', name), ul); } };
        const row = (t: number, ...parts: HTMLElement[]) => { const li = make('li', '');li.append(...(t ? [jump(t)] : []), ...parts);return li; };
        list('What you did well', r.strengths.map(s => row(s.t, md('', s.point))));
        list('Where it got hard', r.struggles.map(s => row(s.t, make('strong', '', s.title), md('', s.what), md('cp-film-why', s.why), md('cp-film-tip', s.tip))));
        list('What to do next', r.practice.map(p => row(0, md('', p))));
        watch = button('', '', 'primary');   // its words: paint()
        watch.addEventListener('click', () => { if (film && state !== 'playing' && leftAt(film, pos)) void playOn();else void goTo(0, true); });
        box.append(watch);thread.append(box);
    }

    // ── The review ──
    async function review(f: Film): Promise<boolean> {
        if (reviewing.has(f.id)) return false;
        const told = toldMoments(f), upTo = filmLength(f), open = film?.id;
        if (!told.length) return false;
        reviewing.add(f.id);failed.delete(f.id);
        if (open === f.id) { paint();showReview(); }
        try {
            const out = await invokeExpert('code_film', {...await host.about(), mode: 'review', title: f.title, typed: filmText(f), stats: filmStats(f), timeline: timeline(told), moments: told.length}) as {result?: WireReview; reason?: string};
            if (out.result) { save();f.review = placeReview(out.result, told, upTo);f.watched = 0;await store.put(f); }   // watched anew, with what it says now
            else failed.set(f.id, out.reason ?? 'The coach had nothing to say. Try again.');
        } catch (e) { failed.set(f.id, (e as Error).message); }
        reviewing.delete(f.id);
        films = films.map(x => x.id === f.id ? f : x);
        if (film?.id === f.id) film = f;
        if (film?.id === f.id) { if (state === 'stopped') { pos = 0;at = null;said = new Set();showReview(); }paintPick();paint(); }
        return !!f.review;
    }

    // ── Playing ──
    const bubble = (role: 'user' | 'assistant', body: HTMLElement, cls = '') => {
        const msg = make('div', `chat-msg ${role} cp-msg ${cls}`.trim());body.classList.add('msg-body');msg.append(body);
        thread.append(msg);thread.scrollTop = thread.scrollHeight;return body;
    };
    /** The editor as at `t`, and what was said by then put aside. */
    function place(t: number): void {
        if (t < pos) clearPlayed();   // what was said later is still to come
        pos = Math.max(0, Math.min(t, filmLength(film!)));at = stateAt(film!, pos || -1);   // at the start nothing is typed yet: a film's first key is at 0
        // A comment on the very moment gone to is still to come; one at the start is never behind.
        said = new Set((film!.review?.comments ?? []).filter(c => c.t < pos));
        host.show(at, false);paintTime();
    }
    function begin(): boolean {
        const got = host.take();refused = typeof got === 'string' ? got : '';
        if (typeof got === 'string') { thread.append(make('div', 'cp-film-event cp-film-act', got));thread.scrollTop = thread.scrollHeight;return false; }
        run = got;return true;
    }
    async function goTo(t: number, thenPlay: boolean): Promise<void> {
        if (!film) return;
        if (state === 'playing') { pause(); }
        if (state === 'stopped') { await host.flush();if (!film || !begin()) return;clearPlayed(); }
        state = 'paused';place(t);
        if (thenPlay) void playOn();else { paint();keep(); }
    }
    function clearPlayed(): void { thread.querySelectorAll('.cp-film-played, .cp-film-event').forEach(n => n.remove());const box = thread.querySelector('details');if (box) box.open = false; }
    async function playOn(): Promise<void> {
        if (!film) return;
        if (state === 'stopped') { await host.flush();if (!film || state !== 'stopped') return; }
        if (!begin()) return;
        const mine = run, f = film;
        if (state === 'stopped') clearPlayed();
        state = 'playing';
        if (!at || pos >= filmLength(f)) place(pos >= filmLength(f) ? 0 : pos);
        paint();
        const length = filmLength(f);
        host.show(at!, false);
        let last = performance.now(), kept = last;
        while (true) {
            await sleep(40);
            if (!host.running(mine)) return;
            const now = performance.now();if (now - kept > 5000) { kept = now;keep(); }
            let dt = (now - last) * rate;last = now;
            const next = f.events[at!.i]?.t ?? length, 
                // Looked up anew each time: the review may come in while the film plays.
                ahead = (film?.id === f.id ? film : f).review?.comments.find(c => !said.has(c) && c.t >= pos), stopAt = Math.min(next, ahead?.t ?? Infinity);
            const gap = next - (f.events[at!.i - 1]?.t ?? 0);
            if (skipping && stopAt - pos > PAUSE_LEFT * rate) dt = Math.max(dt, stopAt - pos - PAUSE_LEFT * rate);
            const due = ahead && ahead.t <= pos + dt ? ahead : null;
            pos = Math.min(pos + dt, due?.t ?? length, length);
            let ai = false, drew = false;
            // What is said at the start comes before the first key.
            for (let e = f.events[at!.i]; e && e.t <= pos && due?.t !== 0; e = f.events[at!.i]) {
                at = step(at!, e);
                if (e.k === 'edit') { ai = e.by === 'ai';drew = true; }
                else if (e.k === 'caret') drew = true;
                else if (e.k === 'say' && e.text.trim()) { const b = make('div', '');b.append(make('div', 'cp-film-when', `${e.who === 'learner' ? 'You' : 'The coach'} said then · ${clock(e.t)}`), md('', e.text));bubble(e.who === 'learner' ? 'user' : 'assistant', b, 'cp-film-event'); }
                else if (e.k === 'act') { thread.append(make('div', 'cp-film-event cp-film-act', `${clock(e.t)} · ${e.what}`));thread.scrollTop = thread.scrollHeight; }
                else if (e.k === 'away') thread.append(make('div', 'cp-film-event cp-film-act', `Away for ${clock(e.ms)}`));
            }
            if (drew) host.show(at!, ai);
            paintTime(!skipping && gap > PAUSE_TOLD ? gap : 0);
            if (due && pos >= due.t) {
                try { await comment(due, mine); } catch (e) { if (host.running(mine)) throw e;return; }
                said.add(due);last = performance.now();
                if (!host.running(mine)) return;
                host.light('');host.show(at!, false);
                continue;
            }
            if (pos >= length) break;
        }
        stopPlaying();
        thread.append(make('div', 'cp-film-event cp-film-act', 'End of the film. Your own code is back.'));thread.scrollTop = thread.scrollHeight;
    }
    /** Said with its words in view as they come. */
    function speak(text: string, into: HTMLElement, mine: number): Promise<void> {
        const follow = window.setInterval(() => { thread.scrollTop = thread.scrollHeight; }, 200);
        return host.say(text, into, mine).finally(() => clearInterval(follow));
    }
    /** The film stops for the coach: what it says, with the code it means lit; a question waits for the learner. */
    async function comment(c: FilmComment, mine: number): Promise<void> {
        const [icon, label] = KINDS[c.kind], body = make('div', `cp-film-comment ${c.kind}`), words = make('div', '');
        body.append(make('div', 'cp-film-when', `${icon} ${label} · ${clock(c.t)}`), words);
        const msg = bubble('assistant', body, 'cp-film-played').parentElement!;
        saying = c;
        try {
            host.light(c.select);
            await Promise.all([speak(c.say, words, mine), host.draw(c.draw ?? [])]);
            for (const b of c.walk ?? []) {
                if (!host.running(mine)) throw new Error('stopped');
                const p = make('div', 'cp-film-beat');body.append(p);thread.scrollTop = thread.scrollHeight;
                host.light(b.select ?? '');
                await Promise.all([speak(b.say, p, mine), host.draw(b.draw ?? [], b.keep)]);
            }
            if (c.kind === 'question') {
                await answered(c, body, mine);
                if (c.onward) { const p = make('div', 'cp-film-beat');body.append(p);thread.scrollTop = thread.scrollHeight;await speak(c.onward, p, mine); }
            }
        } catch (e) { msg.remove();throw e; }   // paused partway: said again from its start
        finally { saying = null;waiting = false;void host.draw([]); }
        thread.scrollTop = thread.scrollHeight;
        await sleep(300);
    }
    async function answered(c: FilmComment, body: HTMLElement, mine: number): Promise<void> {
        const box = make('div', 'cp-film-answer'), input = make('textarea', ''), send = button('Send', 'Tell the coach', 'primary'), pass = button('Go on', 'Go on without answering');
        input.rows = 2;input.placeholder = 'What were you thinking here?';input.setAttribute('aria-label', input.placeholder);input.value = c.answer ?? '';
        box.append(input, send, pass);body.append(box);thread.scrollTop = thread.scrollHeight;input.focus({preventScroll: true});
        let go: 'send' | 'pass' | null = null;
        send.addEventListener('click', () => { if (input.value.trim()) go = 'send'; });pass.addEventListener('click', () => { go = 'pass'; });
        input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault();if (input.value.trim()) go = 'send'; } });
        host.unfold();   // it is for the learner to answer
        waiting = true;passed = false;
        while (!go) { await sleep(120);if (passed) go = 'pass';if (!host.running(mine)) throw new Error('stopped'); }
        waiting = false;
        const answer = input.value.trim();box.remove();
        if (go === 'pass' || !film) return;
        const f = film;c.answer = answer.slice(0, 3000);
        body.append(Object.assign(make('div', 'cp-film-said'), {textContent: `You: ${answer}`}));
        const reply = make('div', 'cp-film-reply');reply.append(dots());body.append(reply);thread.scrollTop = thread.scrollHeight;
        const told = toldMoments(f).filter(m => m.t <= c.t + 1);
        void store.put(f);
        let text = '';
        const asked = (async () => {
            const out = await invokeExpert('code_film', {...await host.about(), mode: 'reply', title: f.title, typed: stateAt(f, c.t).text, timeline: timeline(told.slice(-40), 20_000), moments: Math.min(40, told.length), question: c.say, answer: c.answer}) as {result?: {reply: string}; reason?: string};
            if (out.result) { c.reply = out.result.reply;void store.put(f); }
            text = out.result?.reply ?? out.reason ?? 'Let\'s go on.';
        })();
        asked.catch((e: Error) => { text = e.message; });
        // Paused or taken over meanwhile, the film doesn't wait for it; the reply is kept all the same.
        while (!text) { await sleep(120);if (!host.running(mine)) throw new Error('stopped'); }
        reply.textContent = '';await speak(text, reply, mine);
    }
    function pause(): void { if (state !== 'playing') return;state = 'paused';host.hold();paint();keep(); }
    /** The film is off the editor (stopped, ended, or the learner took over): where it stood is kept for Play. */
    function stopped(): void { if (state === 'stopped') return;state = 'stopped';run = 0;paint();keep(); }
    function stopPlaying(): void { if (state !== 'stopped') { host.release();stopped(); } }

    play.addEventListener('click', () => { if (state === 'playing') pause();else void playOn(); });
    restart.addEventListener('click', () => void goTo(0, state === 'playing'));
    stop.addEventListener('click', () => { stopPlaying();showReview();paint(); });
    // A playing film stands still only while the thumb is held, and goes on from where it is let go.
    let goesOn = false;
    seek.addEventListener('input', () => { goesOn ||= state === 'playing';void goTo(Number(seek.value), false); });
    seek.addEventListener('change', () => { if (goesOn && state === 'paused') void playOn();goesOn = false; });
    speed.addEventListener('click', () => { rate = SPEEDS[(SPEEDS.indexOf(rate) + 1) % SPEEDS.length]!;speed.textContent = `${rate === 0.5 ? '½' : rate}×`; });
    skip.addEventListener('click', () => { skipping = !skipping;skip.setAttribute('aria-pressed', String(skipping)); });
    pick.addEventListener('change', () => { stopPlaying();film = films.find(f => f.id === pick.value) ?? null;fromLeft();showReview();paint(); });
    reviewBtn.addEventListener('click', () => { if (film) { stopPlaying();const f = film;void host.flush().then(() => review(f)); } });
    record.addEventListener('click', () => { host.setRecording(!host.recordingOn());paint(); });
    let armed = 0;
    const disarm = () => { clearTimeout(armed);armed = 0;del.textContent = 'Delete'; };
    del.addEventListener('blur', disarm);
    del.addEventListener('click', () => {
        if (!film) return;
        if (!armed) { del.textContent = 'Sure? Delete';armed = window.setTimeout(disarm, 4000);return; }
        disarm();stopPlaying();
        clearTimeout(saveTimer);unsaved = null;   // saved late, it would be back
        const id = film.id;film = null;host.forget(id);
        void store.remove(id).then(() => load());
    });
    window.setInterval(() => { if (!el.hidden && state === 'stopped' && host.recordingNow()) paint(); }, 1000);

    return {
        el, tools,
        /** The block the panel is about; its films are read when it is open. */
        setBlock(key: string) { if (key === block) return;stopPlaying();block = key;film = null;films = [];pos = 0;at = null;thread.replaceChildren();if (!el.hidden) void load(); },
        open(id?: string): Promise<void> { el.hidden = false;if (id && id !== film?.id) stopPlaying();return load(id); },
        load: () => state === 'stopped' ? load() : Promise.resolve(),
        /** For the live voice: where it is. */
        now: () => ({film, state, pos, comment: saying, waiting, reviewing: !!film && reviewing.has(film.id), failed: film ? failed.get(film.id) : undefined}),
        /** For the live voice: as the buttons do; why it could not, or ''. */
        async move(what: 'play' | 'pause' | 'stop' | 'goto' | 'review', t = 0): Promise<string> {
            if (!film) return 'No session of theirs with this code is recorded.';
            refused = '';
            if (what === 'pause') pause();
            else if (what === 'stop') stop.click();
            else if (what === 'review') { if (reviewing.has(film.id)) return 'The coach is making it already.';reviewBtn.click(); }
            else if (what === 'goto') { if (t > filmLength(film)) return `The film is ${clock(filmLength(film))} long.`;await goTo(t, true); }
            else if (waiting) { passed = true;await sleep(250); }   // its question was talked over: on with the film
            else if (state !== 'playing') { void playOn();await sleep(200); }
            return refused;
        },
        close() { stopPlaying();el.hidden = true; },
        /** The keyboard was taken back. */
        stopped, review, refresh: () => { if (!el.hidden) void load(); },
        get playing() { return state !== 'stopped'; },
    };
}
