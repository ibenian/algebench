import { trackFocus, focusKey, focusTarget } from '/live-voice/focus.js';
/**
 * The live voice's button, beside the session strip in the status bar (only with `--live-voice`): pressed, it starts a
 * session; while one is on it is a chip like the participants', with the time, a mute and an end button, and pressing
 * it opens the voice menu. A voice and a character (the chat's own, from gemini-live-tools) are fixed when a session
 * opens, so choosing another starts a new one, given the end of the conversation to go on from. See docs/live-voice-plan.md.
 */
import { Calls } from '/live-voice/calls.js';
import { errorOf, failure, SILENCE_END, untilGoodbye } from '/live-voice/farewell.js';
import { stopSteps } from '/live-voice/code-steps.js';
import { filmPlaying } from '/live-voice/film.js';
import { endOwn, OWN_EVENT, ownKept, ownOpen, ownStep, presenting } from '/presenter.js';
import { playChime, prepareChimes } from '/chime.js';
import { setLiveVoiceName, setSolo, soloOn, voiceRoster, liveSoundOff, setLiveSoundOff } from '/participants.js';
import { characterField } from '/invite-ui.js';
import { getLanguage } from '/language.js';
import { localTime } from '/local-time.js';
import { animationPlaying, appTools, callOver } from '/live-voice/app.js';
import { cardPointing } from '/laser.js';
import { lessonText } from '/live-voice/app-context.js';
import { LiveClient, type LiveSession, type LiveState } from '/live-voice/live-client.js';
import { Readback } from '/live-voice/readback.js';
import { Unheard } from '/live-voice/unheard.js';
import { askRequest } from '/live-voice/ask.js';
import { greetingRequest, onlyHello } from '/live-voice/greeting.js';
import { Floor } from '/live-voice/floor.js';
import { zoomBox, type Box, type Zoom } from '/live-voice/zoom.js';
import { createDockablePanel } from '/dockable-panel.js';
import { BRACES_ICON, WINDOW_CLOSE_ICON, VOICE_OFF_ICON, VOICE_ICON } from '/icons.js';
import { showJson } from '/json-browser.js';
import { Silence } from '/live-voice/silence.js';
import { Heard, Hush, listen, untilTold } from '/live-voice/pace.js';
import { Stuck } from '/live-voice/stuck.js';
import { FRAME_GAP_MS, scenePicture, type PictureTarget } from '/live-voice/picture.js';
import { repeatDue, sliderKey, ViewWatch } from '/live-voice/view-watch.js';
import { isToolCall, parseArgs, type LiveEvent, type ToolHandler } from '/live-voice/tool-calls.js';
import { PictureReceipt } from '/live-voice/picture-receipt.js';
import { ScreenRequest } from '/live-voice/screen-request.js';
import { Transcript } from '/live-voice/transcript.js';
import { deleteMemory, foldMemory, loadMemory, recent, saveMemory, type Memory } from '/live-voice/memory.js';
import { lessonId } from '/lesson-id.js';

const VOICE_KEY = 'algebench.liveVoice';
const CHARACTER_KEY = 'algebench.liveCharacter';
/** No character: the voice as it is. */
const NATURAL = 'natural';
/** How long what a tool did stays on the chip. */
const NOTE_MS = 5_000;
/** The learner has finished asking for a greeting to be passed on, once no more words come for this long. */
const GREETING_MS = 1_500;
/** The model is mid-sentence while its words came no longer ago than this. */
const WORD_MS = 800;
/** The model's own call for what the page has just asked comes within this. */
const ASKED_MS = 20_000;
/** The model may still send the same greeting this much later. */
const GREETED_MS = 5 * 60_000;
/** The conversation is stored this often, so that a page that crashes loses little of it. */
const SAVE_MS = 3_000;
/** A new session waits this long for the summary of the last one, then starts without. */
const FOLD_MS = 5_000;
/** Still speaking in a pause this short: between words, not after them. */
const SOUND_MS = 700;
/** Between two notes while the live voice is told that the time is up. */
const CLOSING_TONE_MS = 2500;
const GOES_ON = 'Another character or voice reconnects; the conversation goes on.';
/** As the learner reads them. */
const SPEAKERS = { Learner: 'You', You: 'Live voice', Team: 'Team', Did: 'Done' };
/** What a tool only looked up is not worth remembering. */
const LOOKED_UP = /^(Checking|Picture|Latest picture|Type Along)/;

const MIC = '<svg viewBox="0 0 16 16" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><rect x="5.8" y="1.5" width="4.4" height="7.5" rx="2.2" fill="currentColor" stroke="none"/><path d="M3.3 7.5a4.7 4.7 0 009.4 0M8 12.2v2.3"/></svg>';
const MIC_OFF = MIC.replace('</svg>', '<path d="M2.5 2.5l11 11"/></svg>');

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ''): HTMLElementTagNameMap[K] {
    const e = document.createElement(tag);
    e.className = cls;
    e.textContent = text;
    return e;
}

/** Opens what `value` gives in the JSON browser. */
function jsonButton(value: () => unknown, title: string): HTMLButtonElement {
    const b = el('button', 'plan-head-btn live-json');
    b.type = 'button';
    b.innerHTML = BRACES_ICON;
    b.title = 'Browse this status as JSON';
    b.setAttribute('aria-label', b.title);
    b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); showJson(value(), title); });
    return b;
}

export function setupLiveVoice(): void {
    const voices = (document.body.dataset.liveVoice ?? '').split(' ').filter(Boolean);
    const strip = document.getElementById('participants-strip');
    if (!voices.length || voices[0]!.startsWith('__') || !strip) return;

    trackFocus();
    // ── The chip ──
    const chip = el('span', 'participant-chip live-chip');
    const name = el('span', 'participant-name');
    name.tabIndex = 0;
    name.setAttribute('role', 'button');
    const note = el('span', 'live-note');
    note.setAttribute('role', 'status');
    const mute = el('button', 'participant-mute'), end = el('button', 'participant-remove', '×');
    const sound = el('button', 'participant-mute');
    mute.type = end.type = sound.type = 'button';
    end.title = 'End the live voice';
    end.setAttribute('aria-label', end.title);
    // Everyone else off, the chat and Type Along's coach included, for as long as the call lasts.
    const solo = el('button', 'live-solo', 'Solo');
    solo.type = 'button';
    // As the others': it pulses while the voice is heard, and stops it.
    const dot = el('span', 'participant-dot');
    chip.append(dot, name, note, solo, sound, mute, end);
    // After the strip and its Invite button, which belongs to it.
    (document.getElementById('session-invite-btn') ?? strip).after(chip);

    // ── The popup: the voice, and why a session ended by itself ──
    const body = el('div', 'live-main');
    const status = el('div', 'live-status');
    /** What went wrong, above everything else, until the next call. */
    const problem = el('div', 'live-error');
    problem.setAttribute('role', 'alert');
    problem.hidden = true;
    const field = el('label', 'invite-field'), select = el('select', '');
    select.append(...voices.map(v => new Option(v, v)));
    field.append(el('span', 'invite-label', 'Voice'), select);
    // The chat's own characters. Each brings its voice, which can then be changed.
    let character = NATURAL;
    const characters = window.GeminiVoiceCharacterSelector?.CHARACTER_OPTIONS ?? [];
    const charField = characterField(id => {
        character = id;
        transcript.character = id === NATURAL ? '' : id;
        const voice = characters.find(o => o.id === id)?.defaultVoice ?? voices[0]!;
        if (voices.includes(voice)) select.value = voice;
        void changeVoice();
    }, { storageKey: CHARACTER_KEY, defaultId: NATURAL, more: [{ id: NATURAL, label: 'Natural', group: 'Core' }] });
    const charRow = el('label', 'invite-field');
    charRow.append(el('span', 'invite-label', 'Character'), charField.button);
    const act = el('button', 'invite-go');
    act.type = 'button';
    const actions = el('div', 'invite-actions');
    actions.append(act);
    // All the model was told, word for word: it hears the learner and knows nothing else of the app.
    const told = el('details', 'live-told'), toldList = el('div', 'live-told-list');
    const toldTitle = el('summary', '', 'What it knows');
    const toldNone = el('div', 'live-told-none', 'Nothing yet: it is told the time, the lesson and who is here when a call connects.');
    told.append(toldTitle, toldNone, toldList);
    // What was talked about before, as it is kept in this browser.
    const past = el('details', 'live-told'), pastWhen = el('span', ''), pastText = el('pre', '');
    const forget = el('button', 'invite-go', 'Delete');
    forget.type = 'button';
    forget.title = 'Delete the kept conversation of this lesson';
    past.append(el('summary', '', 'Earlier conversation'), pastWhen, pastText, forget);
    // What is said in this call, or the last one on this page, as it goes.
    const talk = el('details', 'live-told'), talkList = el('div', 'live-told-list live-talk');
    talk.open = talk.hidden = true;
    talk.append(el('summary', '', 'Conversation'), talkList);
    // Its last presentation, step by step: kept when it is over, and shown again from any step.
    const show = el('details', 'live-told'), showTitle = el('summary', ''), showList = el('ol', 'live-steps');
    const again = el('button', 'invite-go', 'Replay from the start');
    again.type = 'button';
    again.title = 'Show the presentation again from its first step. Ask the live voice to repeat it to hear it too.';
    show.open = show.hidden = true;
    show.append(showTitle, showList, again);
    // Beside them, always in sight: what it is doing, the last picture it was sent and the last status it read.
    const side = el('aside', 'live-side'), sideState = el('div', 'live-side-state');
    const seen = el('section', ''), seenWhen = el('div', 'live-side-when'), seenImg = new Image();
    const read = el('section', ''), readWhen = el('div', 'live-side-when'), readText = el('pre', '');
    seen.append(el('div', 'live-side-title', 'Last picture'), seenWhen, seenImg);
    let lastStatus: unknown = null;
    const readHead = el('div', 'live-side-title', 'Last status');
    readHead.append(jsonButton(() => lastStatus, 'Live voice status'));
    read.append(readHead, readWhen, readText);
    side.append(sideState, seen, read);
    function clearSide(): void { side.hidden = seen.hidden = read.hidden = true; paintWide(); }
    const paintWide = () => { pop.classList.toggle('wide', !side.hidden || told.open || past.open || (talk.open && !talk.hidden) || (show.open && !show.hidden)); };
    for (const d of [show, talk, told, past]) d.addEventListener('toggle', paintWide);
    body.append(problem, status, charRow, field, show, talk, past, told, actions);
    // It stays on screen until this is pressed, or Escape: the conversation is read while working on the lesson.
    const shut = el('button', 'plan-head-btn');
    shut.type = 'button';
    shut.title = 'Close (Esc)';
    shut.setAttribute('aria-label', 'Close');
    shut.innerHTML = WINDOW_CLOSE_ICON;
    shut.addEventListener('click', () => { close(); });
    const layer = el('div', '');
    layer.id = 'live-layer';
    document.body.append(layer);
    // The same window as the Learning Plan's: its title bar, dragging, folding and resizing.
    const panel = createDockablePanel({
        persistKey: 'live-voice', corner: 'bottom-left', title: 'Live voice', bodyEl: body, container: layer,
        headerButtons: [shut], titleAlwaysVisible: true, gripBottomRight: true, minWidth: 250, minHeight: 160,
    });
    const pop = panel.el;
    pop.classList.add('live-popover');
    pop.hidden = true;
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', 'Live voice');
    panel.bodyContainer.append(side);
    clearSide();

    let saved: string | null = null;
    try {
        saved = localStorage.getItem(VOICE_KEY);
        const c = localStorage.getItem(CHARACTER_KEY);
        if (c && characters.some(o => o.id === c)) character = c;
    } catch { /* storage blocked: the defaults */ }
    charField.set(character);
    select.value = saved && voices.includes(saved) ? saved : voices[0]!;

    // ── The session ──
    let state: LiveState = 'idle', liveAt = 0, muted = false, asleep = false, speaking = false;
    /** The session is being replaced by one with another voice: no end tone, and the conversation goes on. */
    let changing = false;
    const readback = new Readback();
    /** A message was passed on to someone in the chat: silent until it is answered and read out, not until later. */
    let handedOff: { answered: boolean } | null = null;
    function resumeLive() {
        handedOff = null;
        setLoud();
    }
    /** What is heard of the model, and its talk in a long wait silenced (pace.ts). */
    let heard = new Heard(), stopListening = () => {};
    const hush = new Hush();
    const stuck = new Stuck();
    const setLoud = () => { client.setVolume(floor.taken || handedOff || hush.silent || liveSoundOff() ? 0 : 1); };
    /** From the sound itself: the events don't say when it stops. */
    const sounding = () => state === 'live' && !floor.taken && !handedOff && !hush.silent && !liveSoundOff() && heard.quietFor(Date.now()) < SOUND_MS;
    /** Tools that take long, by the action that does. */
    const SLOW: Readonly<Record<string, string>> = { type_along: 'prepare', presentation: 'start', animation: 'make', make_illustration: '' };
    /** Wraps a slow tool: one sentence is heard while it runs. */
    const paced = (name: string, run: ToolHandler): ToolHandler => async args => {
        const action = String(args.action ?? '');
        // The end of its waiting talk is not heard either.
        if (name === 'type_along' && action !== 'prepare') hush.result(Date.now());
        if (SLOW[name] !== action) return run(args);
        hush.begin(heard, Date.now());
        let kept = false;
        try {
            const out = await run(args);
            // Its words come with the first step.
            kept = name === 'type_along' && (out as { prepared?: boolean }).prepared === true;
            return out;
        } finally { hush.result(Date.now(), kept); }
    };
    function pace(): void {
        const was = hush.silent;
        hush.update(heard, Date.now());
        if (hush.silent !== was) setLoud();
    }
    let pacing = 0;
    let ticking = 0, noteTimer = 0;
    let silence = new Silence(0), watch = new ViewWatch(), floor = new Floor();
    const transcript = new Transcript();
    /** It is saying goodbye, before the session closes by itself; and the transcripts of what the app told it. */
    let leaving = false;
    const notTheirs = new Set<string>();
    const calls = new Calls();
    transcript.character = character === NATURAL ? '' : character;

    // ── What is remembered of it, per lesson (memory.ts) ──
    /** The lesson the session began in, and what was remembered of it then. */
    let lesson = '', before: Memory | null = null, savedVersion = 0, savedAt = 0, beatAt = 0;
    const newMemory = (): Memory => ({ id: crypto.randomUUID(), at: 0, summary: '', lines: [] });
    function remember(): void {
        if (transcript.version === savedVersion) return;
        savedVersion = transcript.version;
        savedAt = Date.now();
        const said = transcript.all();
        if (!said.length) return;
        before ??= newMemory();
        saveMemory(lesson, { ...before, at: savedAt, lines: [...before.lines, ...said] });
    }
    async function summarise(summary: string, lines: string): Promise<string> {
        const res = await fetch('/api/live/summary', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ language: getLanguage(), summary, lines }),
        });
        const data = await res.json().catch(() => ({})) as { summary?: string; error?: string };
        if (!res.ok || !data.summary) throw new Error(data.error ?? `The server refused (${res.status}).`);
        return data.summary;
    }
    /** The kept conversation of the lesson talked about, or of the one open now. */
    const pastLesson = () => state === 'idle' ? lessonId() : lesson;
    function showPast(): void {
        const m = loadMemory(pastLesson());
        past.hidden = !m;
        if (!m) return;
        pastWhen.textContent = `${new Date(m.at).toLocaleString()} · kept only in this browser`;
        const text = [m.summary && `Summary\n${m.summary}`, m.lines.length ? `Last turns\n${m.lines.map(l => `${SPEAKERS[l.who]}: ${l.text}`).join('\n')}` : ''].filter(Boolean).join('\n\n');
        if (pastText.textContent !== text) pastText.textContent = text;
    }
    past.addEventListener('toggle', showPast);
    /** The rows of the conversation, one per line of the transcript. */
    let rows: { row: HTMLElement; text: HTMLElement }[] = [], talkVersion = -1;
    function clearTalk(): void { rows = []; talkVersion = -1; talkList.replaceChildren(); talk.hidden = true; paintWide(); }
    function showTalk(): void {
        if (talkVersion === transcript.version) return;
        talkVersion = transcript.version;
        const atEnd = talkList.scrollHeight - talkList.scrollTop - talkList.clientHeight < 40;
        transcript.log().forEach((l, i) => {
            if (!rows[i]) {
                const row = el('div', 'live-line'), text = el('span', 'live-line-text');
                const who = l.as ? String(characters.find(o => o.id === l.as)?.label ?? SPEAKERS.You) : SPEAKERS[l.who];
                row.append(el('time', '', new Date(l.at).toLocaleTimeString()), el('span', 'live-line-who', who), text);
                talkList.append(row);
                rows[i] = { row, text };
            }
            const { row, text } = rows[i]!;
            // Who spoke may only turn out later (Transcript.byTeam).
            if (row.dataset.who !== l.who) {
                row.dataset.who = l.who;
                if (!l.as) row.querySelector('.live-line-who')!.textContent = SPEAKERS[l.who];
            }
            const said = l.text.trim();
            if (text.textContent !== said) text.textContent = said;
            row.hidden = !said;
        });
        talk.hidden = !rows.some(r => !r.row.hidden);
        paintWide();
        // Kept at the newest, unless the learner scrolled up to read.
        if (atEnd) talkList.scrollTop = talkList.scrollHeight;
    }
    function goToStep(n: number): void {
        if (focusTarget() === 'typealong') { status.textContent = 'Close Type Along first: it covers the view.'; return; }
        ownStep(n).catch((e: unknown) => { status.textContent = e instanceof Error ? e.message : String(e); });
    }
    let shownSteps = '';
    function showSteps(): void {
        const p = ownKept();
        show.hidden = !p;
        if (p) {
            const of = p.steps.length;
            showTitle.textContent = `Presentation · ${p.at ? `step ${p.at} of ${of} · ${p.steps[p.at - 1]!.title}` : `${of} ${of === 1 ? 'step' : 'steps'}, over`}`;
            showTitle.title = p.question;
            const key = JSON.stringify(p.steps);
            if (key !== shownSteps) {
                shownSteps = key;
                showList.replaceChildren(...p.steps.map((s, i) => {
                    const item = el('li', ''), go = el('button', 'live-step');
                    go.type = 'button';
                    go.title = `Show step ${i + 1}`;
                    go.append(el('span', 'live-step-no', String(i + 1)), el('span', 'live-step-title', s.title));
                    go.addEventListener('click', () => { goToStep(i + 1); });
                    item.append(go, el('div', 'live-step-say', s.say));
                    return item;
                }));
            }
            [...showList.children].forEach((item, i) => {
                if (i + 1 === p.at) item.setAttribute('aria-current', 'step'); else item.removeAttribute('aria-current');
            });
            const now = showList.children[p.at - 1] as HTMLElement | undefined;
            // Scrolled within the list alone.
            if (now) showList.scrollTop += now.getBoundingClientRect().top - showList.getBoundingClientRect().top - 30;
        }
        paintWide();
    }
    again.addEventListener('click', () => { goToStep(1); });
    window.addEventListener(OWN_EVENT, () => { showSteps(); paint(); });
    forget.addEventListener('click', () => {
        deleteMemory(pastLesson());
        if (state !== 'idle') {
            // What the session itself knows stays until it ends; none of it is stored again.
            before = newMemory();
            transcript.clear();
            savedVersion = transcript.version;
        }
        clearTalk();
        showPast();
        paint();
    });
    let receipt = new PictureReceipt();
    const screenRequest = new ScreenRequest(target => showScene(true, target));
    const tools: Record<string, ToolHandler> = {};

    // What the app says aloud: the model does not hear it, and reads it with get_status (unheard.ts).
    const unheard = new Unheard();
    /** The model's last word: Google does not say when it stops speaking. */
    let wordAt = 0;
    window.addEventListener('algebench:voice', e => {
        const { owner, text, speaker } = (e as CustomEvent<{ owner: string; text?: string; speaker?: string }>).detail;
        // `live`: the learner's own message, read out for them.
        if (state !== 'live' || !text || owner === 'live') return;
        unheard.add(voiceRoster().find(p => p.id === speaker)?.name ?? 'Presenter', text);
    });

    // A greeting to pass on, which the model only claims to do (greeting.ts).
    let greetingTimer = 0, greeted = { name: '', at: 0 };
    let sendToChat: ToolHandler | undefined;
    function passGreeting(text: string): void {
        clearTimeout(greetingTimer);
        const names = voiceRoster().map(p => p.name), asked = greetingRequest(text, names), of = liveAt;
        if (!asked) return;
        greetingTimer = window.setTimeout(() => {
            if (state !== 'live' || liveAt !== of) return;
            if (!asked.name && !asked.chat) {
                showNote('Greeting not sent: name unclear');
                tell('Greeting not sent, name unclear', text.trim());
                return;
            }
            greeted = { name: asked.name, at: Date.now() };
            tell('The app sent the greeting', `${asked.name || 'Chat'}: ${asked.hello}`);
            void Promise.resolve().then(() => sendToChat?.({ ...(asked.name ? { recipient: asked.name } : {}), prompt: asked.hello })).catch((e: unknown) => {
                greeted = { name: '', at: 0 };
                showNote(e instanceof Error ? e.message : String(e));
            });
        }, GREETING_MS);
    }

    // "Ask the chat ..." (ask.ts): the model's own call for it, seconds later, is given the same answer.
    let askTimer = 0, asked: { at: number; result: Promise<unknown> } | null = null;
    function passQuestion(text: string): void {
        clearTimeout(askTimer);
        const ask = askRequest(text, voiceRoster().map(p => p.name)), of = liveAt;
        if (!ask) return;
        askTimer = window.setTimeout(() => {
            if (state !== 'live' || liveAt !== of || !sendToChat) return;
            tell('The app asked', `${ask.name || 'Chat'}: ${ask.question}`);
            const result = Promise.resolve(sendToChat({ ...(ask.name ? { recipient: ask.name } : {}), prompt: ask.question }));
            asked = { at: Date.now(), result };
            result.catch((e: unknown) => { showNote(e instanceof Error ? e.message : String(e)); });
        }, GREETING_MS);
    }

    // Tool calls survive picture rotation, even if they never return.
    const toolCalls = new Map<string, (state: string, result?: unknown) => void>();
    /** Those that wait for the chat's answer. */
    const chatCalls = new Set<string>();
    let count = 0;
    const history = el('button', 'participant-mute', '☷');
    history.type = 'button';
    history.title = 'The conversation';
    history.setAttribute('aria-label', history.title);
    history.hidden = true;
    history.addEventListener('click', e => {
        e.stopPropagation();
        if (!pop.hidden) { close(); return; }
        open(state === 'idle' ? 'Not connected' : undefined);
        if (!talk.hidden) talk.open = true; else if (show.hidden) past.open = true;
    });
    end.before(history);

    function beginCall(event: LiveEvent & {call_id: string}) {
        const args = parseArgs(event.arguments);
        const detail = args?.recipient ?? args?.section ?? args?.target;
        const title = new Date().toLocaleTimeString() + ' · ' + String(event.name) +
            (typeof detail === 'string' ? ' · ' + detail : '');
        const row = el('details', ''), summary = el('summary', ''), resultText = el('pre', '');
        row.append(summary, el('pre', '', 'Arguments\n' + JSON.stringify(args ?? event.arguments, null, 2)), resultText);
        const update = (state: string, result?: unknown) => {
            summary.textContent = title + ' · ' + state;
            resultText.hidden = result === undefined;
            resultText.textContent = result === undefined ? '' : 'Result\n' + JSON.stringify(result, null, 2);
            if (event.name === 'get_status' && state === 'Returned') {
                readWhen.textContent = new Date().toLocaleTimeString() + (typeof args?.section === 'string' ? ' · ' + args.section : '');
                readText.textContent = JSON.stringify(result, null, 2);
                read.hidden = false;
                lastStatus = result;
                summary.append(jsonButton(() => result, 'Live voice status'));
            }
        };
        update('Running');
        toolCalls.set(event.call_id, update);
        toldList.append(row);
        toldTitle.textContent = 'What it knows · ' + (++count) + (count === 1 ? ' tool call' : ' tool calls');
    }

    function logPicture(jpeg: string, source: string): void {
        tell('Picture · ' + source, '');
        const img = new Image();
        img.alt = source;
        img.src = `data:image/jpeg;base64,${jpeg}`;
        toldList.lastElementChild!.querySelector('pre')!.replaceWith(img);
    }

    function tell(what: string, text: string): void {
        const item = el('details', ''), at = new Date().toLocaleTimeString();
        item.append(el('summary', '', text ? `${at} · ${what} · ${text.length.toLocaleString()} characters` : `${at} · ${what}`), el('pre', '', text));
        toldList.append(item);
        toldNone.hidden = true;
        if (what.startsWith('Picture ·')) {
            item.classList.add('live-picture');
            const pictures = toldList.querySelectorAll('.live-picture');
            if (pictures.length > 100) pictures[0]?.remove();
        }
    }

    const showNote = (text: string) => {
        note.textContent = note.title = text;
        clearTimeout(noteTimer);
        noteTimer = window.setTimeout(() => { note.textContent = note.title = ''; }, NOTE_MS);
    };

    const characterName = () => character === NATURAL ? 'Natural' : String(characters.find(o => o.id === character)?.label ?? character);
    let requestedVoice = '', requestedCharacter = '';
    async function openSession(): Promise<LiveSession> {
        requestedVoice = select.value;
        requestedCharacter = characterName();
        if (!changing) {
            lesson = lessonId();
            const fold = foldMemory(lesson, summarise);
            await Promise.race([fold, new Promise(resolve => { setTimeout(resolve, FOLD_MS); })]);
            const known = before = loadMemory(lesson);
            // A summary that comes later is kept for the next session, not written over by this one.
            void fold.then(n => {
                const m = loadMemory(lesson);
                if (known && before === known && m?.id === known.id && m.summary !== known.summary) before = { ...known, summary: m.summary, lines: known.lines.slice(n) };
            });
        }
        const times = calls.atStart();
        const res = await fetch('/api/live/app-session', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                language: getLanguage(), voice: requestedVoice, character_name: requestedCharacter, character: character === NATURAL ? '' : character, earlier: transcript.tail(),
                summary: before?.summary ?? '', before: recent(before?.lines ?? [], transcript.character), last_talked: before?.at ? localTime(new Date(before.at)) : '',
                times, roster: voiceRoster(), lesson: lessonText(window.algebenchBuildChatContext()),
            }),
        });
        const data = await res.json().catch(() => ({})) as Partial<LiveSession> & { instruction?: string; times?: string; error?: string; detail?: unknown };
        if (!res.ok || !data.interactionId || !data.authToken) {
            throw new Error(data.error ?? (typeof data.detail === 'string' ? data.detail : `The server refused (${res.status}).`));
        }
        // In the instruction too, where it is hard to find.
        tell(times.call_started ? 'Time · the same call goes on' : times.previous ? `Time · opened again, ${times.previous.away} later` : 'Time', data.times ?? '');
        tell('At the start', data.instruction ?? '');
        return { interactionId: data.interactionId, authToken: data.authToken };
    }

    function onEvent(direction: 'in' | 'out', event: LiveEvent): void {
        if (direction === 'out') {
            if (event.event_type === 'function_result') {
                const id = String(event.call_id);
                toolCalls.get(id)?.(event.is_error ? 'Error' : 'Returned', event.result);
                toolCalls.delete(id);
                // Not for a step being told while the next is asked for: that is no talk of a wait.
                if (chatCalls.delete(id)) transcript.result();
            }
            return;
        }
        if (isToolCall(event)) { beginCall(event); if (event.name === 'send_to_chat') chatCalls.add(event.call_id); playChime('liveTool'); hush.acts(); setLoud(); }
        const type = event.event_type ?? '';
        const wrong = errorOf(event);
        if (wrong) { serverError = wrong; showProblem(wrong); }
        if (type === 'media.standby' || type === 'media.active') {
            asleep = type === 'media.standby';
            if (asleep) speaking = false;
            paint();
        }
        if (type === 'output.audio.start' || type === 'output.audio.stop') { speaking = type.endsWith('start'); paint(); }
        // Talk that nobody hears keeps no session open.
        if ((type.startsWith('output.') && !hush.silent) || type === 'function_call') silence.broken(Date.now());
        // What the learner did not hear is not what was said: neither shown nor remembered.
        const unsaid = hush.silent && type === 'output.transcript.delta' && transcript.isModel(event);
        // The app's own words to the model come back as the learner's: they said nothing.
        if (leaving && type === 'output.transcript.start' && event.source === 'user') notTheirs.add(String(event.transcript_id ?? ''));
        const learner = unsaid || notTheirs.has(String(event.transcript_id ?? '')) ? undefined : transcript.add(event);
        if (learner) { heard.learnerAt = Date.now(); stuck.learner(Date.now()); hush.learner(Date.now()); setLoud(); }
        if (type === 'output.transcript.delta' && transcript.isModel(event)) {
            wordAt = Date.now();
            if (!unsaid) heard.said(String(event.text ?? ''), wordAt);
            // In a tool's wait it may well say the same again.
            if (state === 'live' && !toolCalls.size && stuck.add(String(event.text ?? ''), wordAt)) unstick();
        }
        if (event.event_type === 'function_call' && event.name === 'send_to_chat') { clearTimeout(greetingTimer); clearTimeout(askTimer); }
        if (learner !== undefined && state === 'live') { passGreeting(learner); passQuestion(learner); }
        if (learner === '') { screenRequest.reset(); if (asked) asked.at = 0; }
        else if (learner && state === 'live' && !muted && !floor.taken) screenRequest.update(learner);
    }

    /** What Google said went wrong in this session. */
    let serverError = '';
    /** An error is heard, and read at the top of the popup, which opens for it. */
    function showProblem(text: string): void {
        if (problem.hidden || problem.textContent !== text) playChime('liveError');
        problem.textContent = text;
        problem.hidden = false;
        open(state === 'idle' ? 'No call is on.' : undefined);
        body.scrollTop = 0;
    }

    function onState(next: LiveState, reason: string): void {
        const was = state;
        state = next;
        if (next === 'connecting') { serverError = ''; problem.hidden = true; }
        if (state !== 'live') readback.finish();
        if (state === 'idle') {
            callOver();
            for (const update of toolCalls.values()) update('Interrupted');
            toolCalls.clear();
            chatCalls.clear();
        }
        setLiveVoiceName(next === 'live' ? requestedVoice : '', next === 'live' ? requestedCharacter : '');
        clearInterval(ticking);
        clearInterval(pacing);
        hush.end();
        if (next === 'idle') { stopListening(); stopListening = () => {}; }
        screenRequest.reset();
        if (next === 'live') {
            if (!pop.hidden) status.textContent = GOES_ON;
            liveAt = Date.now();
            calls.begin(liveAt);
            silence = new Silence(liveAt);
            leaving = false;
            notTheirs.clear();
            watch = new ViewWatch();
            receipt = new PictureReceipt();
            nextFrameAt = autoAfter = 0;
            codeEntered = false;
            stuck.clear();
            unheard.clear();
            wordAt = 0;
            asked = null;
            queued = false;
            pending = zoomed = lastSent = null;
            floor = new Floor();
            // Muted stays muted in the new voice's session: the microphone must not open by itself.
            if (!changing) { muted = false; setLiveSoundOff(false); }
            client.setMuted(muted);
            resumeLive();
            asleep = speaking = changing = false;
            ticking = window.setInterval(tick, 200);
            pacing = window.setInterval(pace, 50);
            tick();
            playChime('liveStart');
        }
        if (next === 'idle') {
            asleep = speaking = false;
            // The old voice's session is over and the new one is next; a new one that never connected is an end.
            if (was !== 'ending') changing = false;
            if (!changing) {
                muted = false;
                setLiveSoundOff(false);
                setSolo(false);   // nobody would be left to answer
                calls.end(reason);
                endOwn(false);   // nobody is left to tell it
                stopSteps();
                remember();
                showTalk();
                transcript.clear();
                // What was said stays to be read, until the next call.
                talkVersion = transcript.version;
                savedVersion = transcript.version;
                void foldMemory(lesson, summarise).then(showPast);
                const failed = failure(reason, serverError);
                if (!failed && was !== 'connecting') playChime('liveEnd');
                if (failed) showProblem(failed); else if (reason) open(reason); else if (!pop.hidden) status.textContent = 'The call ended.';
            }
        }
        paint();
    }

    /** What the scene shows, in short: changes when it does. */
    const view = () => [focusKey(), lessonSpec?.title, currentSceneIndex, currentStepIndex, sliderKey(sceneSliders)].join('|');
    let nextFrameAt = 0, autoAfter = 0, queued = false;
    /** The last picture sent in this session and when, to repeat it. */
    let lastSent: { jpeg: string; at: number } | null = null;
    /** Enter was pressed in Type Along: its code is being judged, and the model is to see it too. */
    let codeEntered = false;
    window.addEventListener('algebench:codeentered', () => {
        codeEntered = state === 'live';
        if (codeEntered) hush.unasked(heard, Date.now());
    });
    let pending: Promise<string> | null = null;
    /** The part the last picture showed, if not the whole: a closer look goes on inside it. */
    let zoomed: { target: PictureTarget; box: Box } | null = null;

    // Share the channel's rate limit with look. Log each capture once, even if the
    // pixels match the previous one (e.g. a docked slider outside the viewport).
    async function sendScene(session: ViewWatch, frames: number, target: PictureTarget, zoom?: Zoom, entered = false): Promise<string> {
        const delay = nextFrameAt - Date.now();
        if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay));
        if (session !== watch || state !== 'live') throw new Error('Session ended.');
        if (frames === 2 && ((target === 'typealong' && !entered) || target !== focusTarget())) return '';
        const snapshot = view(), code = receipt.nextCode();
        const part = zoom && ('drawing' in zoom ? zoom.drawing : 'thing' in zoom ? zoom.thing : zoomBox(zoom.area, zoom.closer && zoomed?.target === target ? zoomed.box : undefined));
        const { jpeg, source: of, box } = await scenePicture(target, code, part);
        const source = !zoom ? of : 'drawing' in zoom ? `${of} · ${zoom.name.slice(0, 60)}` : 'thing' in zoom ? `${of} · ${zoom.thing.slice(0, 60)}` : `${of} · ${zoom.area}, ${Math.round(1 / box!.w)}× closer`;
        for (let i = 0; i < frames; i++) {
            const wait = nextFrameAt - Date.now();
            if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
            if (session !== watch || state !== 'live' || asleep || floor.taken || document.hidden) {
                if (i) return source;
                throw new Error('Picture paused until Live is active.');
            }
            if (frames === 2 && ((target === 'typealong' && !entered) || target !== focusTarget())) return '';
            if (focusTarget() === 'typealong' && target !== 'typealong') throw new Error('Type Along is now in focus.');
            if (!client.showPicture(jpeg)) throw new Error('The Live data channel is not open.');
            nextFrameAt = Date.now() + FRAME_GAP_MS;
            lastSent = { jpeg, at: Date.now() };
            if (frames === 3) autoAfter = Date.now() + 5000;
            if (!i) {
                receipt.sent(code, source);
                zoomed = box ? { target, box } : null;
                // A part of the view is not the view.
                if (!zoom && target === focusTarget()) {
                    session.delivered(snapshot);
                    queued = false;
                }
                logPicture(jpeg, source);
                seenWhen.textContent = `${new Date().toLocaleTimeString()} · ${source}`;
                seenImg.alt = source;
                seenImg.src = `data:image/jpeg;base64,${jpeg}`;
                seen.hidden = false;
                showNote('Picture sent · ' + source);
            }
        }
        return source;
    }

    async function showScene(manual = false, target: PictureTarget = focusTarget(), zoom?: Zoom, entered = false): Promise<string> {
        const session = watch;
        while (pending) await pending.catch(() => {});
        if (session !== watch || state !== 'live') throw new Error('Session ended.');
        pending = sendScene(session, manual ? 3 : 2, target, zoom, entered);
        try { return await pending; }
        catch (e) {
            if (session === watch && state === 'live') {
                if (target === focusTarget()) session.failed(Date.now());
                showNote('Picture not sent');
                console.warn('[live voice] no picture of the scene:', e);
            }
            throw e;
        } finally { if (session === watch) pending = null; }
    }

    function tick(): void {
        const now = Date.now(), before = floor.taken, left = window.algebenchSpeechLeft?.() ?? null;
        // Known to be over: no need to wait and see whether more comes.
        const tts = !!window.algebenchTTSActive?.() && left !== 0;
        if (handedOff?.answered && !tts && !presenting() && !window.algebenchChatStatus?.(1).working) handedOff = null;
        // A message passed on keeps the floor through the pause between it and its answer.
        // An animation keeps it between its steps; one started by the live voice has it from the start.
        const other = floor.update(tts || !!handedOff || animationPlaying(), presenting() || cardPointing(), now - wordAt < WORD_MS, now);
        if (other !== before) {
            setLoud();
        }
        // A film is the learner's to interrupt, its coach's comments too: they are heard at once, not when it has finished.
        const film = filmPlaying();
        client.holdMic(other && !film);
        // The model speaking, the chat answering or reading its answer aloud: the learner is waiting, not gone.
        // Speech the learner paused and left is silence.
        if (speaking || film || (other && !window.algebenchIsTTSPaused()) || window.algebenchChatStatus?.(1).working) silence.broken(now);
        // Type Along is otherwise never sent by itself: its text is in get_status.
        if (codeEntered && focusTarget() !== 'typealong') codeEntered = false;
        else if (codeEntered && !pending && now >= autoAfter && !asleep && !other && !document.hidden) {
            codeEntered = false;
            void showScene(false, 'typealong', undefined, true).catch(() => {});
        }
        // Asleep, or silenced while a walk-through moves the view: the view is sent once that is over.
        if (!pending && now >= autoAfter && focusTarget() !== 'typealong' && watch.due(view(), now)) {
            if (!asleep && !other && !document.hidden) void showScene().catch(() => {});
            else if (!queued) {
                queued = true;
                showNote(asleep ? 'Picture queued · speak to wake' : 'Picture queued');
            }
        }
        // The very picture it has, so nothing is drawn, logged or said to be new.
        if (lastSent && !pending && !asleep && state === 'live' && now >= nextFrameAt && repeatDue(lastSent.at, silence.quiet(now), now)
            && client.showPicture(lastSent.jpeg)) {
            lastSent.at = now;
            nextFrameAt = now + FRAME_GAP_MS;
        }
        if (now - savedAt > SAVE_MS) remember();
        if (now - beatAt > SAVE_MS) { beatAt = now; calls.beat(now); }
        const due = silence.due(now);
        if (due === 'remind') playChime('liveOpen');
        if (due === 'end' && !leaving) void leave();
        paint();
    }

    /** Nobody has spoken for long: the live voice is told that the time is up, says so with a goodbye, and it closes. */
    async function leave(): Promise<void> {
        const session = watch, off = () => session !== watch || state !== 'live';
        leaving = true;
        // Nobody would hear it: it just closes.
        if (!liveSoundOff() && !floor.taken && !handedOff) {
            try {
                const words = await (await fetch('/api/live/closing')).arrayBuffer();
                if (off()) return;
                hush.end();
                setLoud();
                const from = Date.now();
                // The learner does not hear the words: a soft note, now and then, says that something is going on.
                playChime('liveClosing');
                const tone = setInterval(() => { if (!off()) playChime('liveClosing'); }, CLOSING_TONE_MS);
                try { await client.tell(words); } finally { clearInterval(tone); }
                await untilGoodbye(heard, from, off);
            } catch (e) { console.warn('[live voice] it could not be told to say goodbye:', e); }
        }
        if (!off()) void client.stop(SILENCE_END);
    }

    const client = new LiveClient({ openSession, tools, onHeard: () => { silence.broken(Date.now()); },
        onVoice: voice => { stopListening(); heard = new Heard(); stopListening = listen(voice, heard); },
        onState, onEvent });

    function start(): void {
        prepareChimes();
        charField.close();
        if (!pop.hidden) status.textContent = 'Connecting…';
        if (!changing) {
            clearTalk();
            clearSide();
            toldList.replaceChildren();
            toldNone.hidden = false;
            count = 0;
            toldTitle.textContent = 'What it knows';
        }
        Object.assign(tools, appTools({ did: what => { showNote(what); if (!LOOKED_UP.test(what)) transcript.did(what); }, showPicture: (target, zoom) => zoom ? showScene(true, target, zoom) : screenRequest.look(target), verifyPicture: code => receipt.verify(code), appSpeaking: () => floor.taken, voiceSpeaking: () => Date.now() - wordAt < WORD_MS, told: (since, say, off) => untilTold(heard, since, say, off),
            readback: (text, answered) => {
                if (state !== 'live') return;
                const handoff: { answered: boolean } = { answered: false }, over = () => { handoff.answered = true; };
                handedOff = handoff;
                void answered.then(over, over);
                client.setVolume(0);
                readback.begin(text, done => window.algebenchSpeakText(text, done, 'live', {
                    character: character === NATURAL ? '' : character, voice: requestedVoice, mode: 'read', speaker: 'live',
                }, true));
            },
            liveState: () => ({ waiting: floor.taken, muted, asleep, speaking: speaking && !handedOff }), times: () => calls.status(), saidAloud: () => unheard.read() }));
        sendToChat = tools.send_to_chat;
        tools.send_to_chat = args => {
            if (asked && Date.now() - asked.at < ASKED_MS) {
                const { result } = asked;
                asked = null;
                return result;
            }
            const same = Date.now() - greeted.at < GREETED_MS && (args.recipient ?? '') === greeted.name && onlyHello(args.prompt);
            if (!same) return sendToChat!(args);
            greeted = { name: '', at: 0 };
            return { recipient: args.recipient, sent_to_chat: true, already_sent: true, wait_for_learner: true };
        };
        // An open presentation comes first: whatever else was done meanwhile, its result leads back to it.
        for (const [name, run] of Object.entries(tools)) if (name !== 'presentation') {
            tools[name] = async args => {
                const result = await run(args), open = ownOpen();
                return open && result && typeof result === 'object'
                    ? { ...result, your_presentation: { step: `${open.step}/${open.of_steps}`, steps_left: open.of_steps - open.step, still_open: true, next: open.step < open.of_steps ? `It is not over. Answer the learner, then remind them of step ${ownKept()?.steps[open.step]?.title ?? ''} (${open.step + 1}/${open.of_steps}) and ask whether to go on to it: presentation, action next.` : 'It is at its last step. Answer the learner, then finish it: presentation, action next.' } } : result;
            };
        }
        for (const [name, run] of Object.entries(tools)) if (name in SLOW) tools[name] = paced(name, run);
        void client.start();
    }

    /** It repeats itself and hears nobody: a new connection, given the conversation without the loop, goes on from here. */
    function unstick(): void {
        stuck.clear();
        if (changing) return;
        client.setVolume(0);
        void reconnect().then(() => { showNote('It was going in circles: reconnected'); });
    }

    async function changeVoice(): Promise<void> {
        try { localStorage.setItem(VOICE_KEY, select.value); } catch { /* not saved; this page still uses it */ }
        if (state !== 'live') { paint(); return; }
        await reconnect();
    }

    async function reconnect(): Promise<void> {
        changing = true;
        await client.stop();
        // Ended by the learner while it was closing: that wins.
        if (changing) start();
    }

    // ── Showing it ──
    function paint(): void {
        const on = state !== 'idle', s = Math.floor((Date.now() - liveAt) / 1000);
        chip.dataset.state = state;
        const waiting = state === 'live' && floor.taken;
        chip.dataset.asleep = String(asleep || waiting);
        const talking = sounding();
        chip.classList.toggle('speaking', talking);
        dot.title = on ? end.title : '';
        dot.setAttribute('role', dot.title ? 'button' : 'presentation');
        dot.setAttribute('aria-label', dot.title);
        // As the others': its voice is off. The microphone's own button shows that one.
        chip.classList.toggle('muted', on && liveSoundOff());
        const busy = changing ? 'Changing voice…' : state === 'connecting' ? 'Connecting…' : 'Ending…';
        const label = !on ? changing ? busy : `${characterName()} · Talk live`
            : state === 'live' ? `${requestedCharacter} · Live ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}${waiting ? ' · waiting' : ''}` : busy;
        if (name.textContent !== label) name.textContent = label;
        const doing = waiting ? muted ? 'Silent while the tutor speaks; microphone muted' : 'Silent while the tutor speaks; it hears you, and answers after' : muted ? 'Microphone muted' : asleep ? 'Asleep: speak to wake it' : talking ? 'Speaking' : liveSoundOff() ? 'Listening; its voice is muted' : 'Listening';
        if (state === 'live' && side.hidden) { side.hidden = false; paintWide(); }
        const now = state === 'live' ? doing : on ? busy : 'The call ended';
        if (sideState.textContent !== now) sideState.textContent = now;
        sideState.dataset.state = state;
        chip.title = !on ? 'Talk with the live voice (billed per connected minute). Shift-click to test the tool tick without connecting.'
            : `${doing} · press to change the voice or character`;
        solo.hidden = mute.hidden = sound.hidden = state !== 'live';
        const off = liveSoundOff();
        if (sound.getAttribute('aria-pressed') !== String(off)) {
            sound.innerHTML = off ? VOICE_OFF_ICON : VOICE_ICON;
            sound.title = off ? 'Unmute the live voice' : 'Mute the live voice: it goes on listening, and its words are in the conversation. Signal sounds stay on';
            sound.setAttribute('aria-label', sound.title);
            sound.setAttribute('aria-pressed', String(off));
        }
        solo.setAttribute('aria-pressed', String(soloOn()));
        solo.title = soloOn() ? 'Solo is on: only the live voice takes part. Click to bring the others back'
            : 'Solo: the live voice alone. Everyone else is muted, and the chat and the coach write nothing';
        end.hidden = !on;
        history.hidden = !on && !(ownKept() || rows.length || transcript.log().length || loadMemory(lessonId()));
        showTalk();
        const icon = muted ? 'off' : 'on';
        if (mute.dataset.icon !== icon) {
            mute.dataset.icon = icon;
            mute.innerHTML = muted ? MIC_OFF : MIC;
            mute.title = muted ? 'Unmute the microphone' : 'Mute the microphone';
            mute.setAttribute('aria-label', mute.title);
            mute.setAttribute('aria-pressed', String(muted));
        }
        act.textContent = on ? 'End' : 'Talk live';
        act.classList.toggle('live-end', on);
        charField.button.disabled = select.disabled = state === 'connecting' || state === 'ending';
    }

    function open(message = GOES_ON): void {
        status.textContent = message;
        pop.hidden = false;
        panel.setCollapsed(false);
        showPast();
        showSteps();
        paint();
        talkList.scrollTop = talkList.scrollHeight;
        fit();
    }
    // It grows from its anchored edge as it fills: up to most of the screen, or the height the learner gave it.
    function fit(): void {
        if (pop.hidden) return;
        const box = pop.getBoundingClientRect(), room = panel.getCorner().includes('bottom') ? box.bottom : innerHeight - box.top;
        const sized = !!pop.style.height, atEnd = talkList.scrollHeight - talkList.scrollTop - talkList.clientHeight < 40;
        pop.style.maxHeight = `${Math.max(120, Math.round(Math.min(room - 8, sized ? Infinity : innerHeight * 0.7)))}px`;
        // Made taller, the conversation gets the room the rest leaves.
        const rest = told.getBoundingClientRect().bottom - body.getBoundingClientRect().top + body.scrollTop + 8 + actions.offsetHeight + 12 - talkList.offsetHeight;
        talkList.style.maxHeight = sized ? `${Math.max(120, Math.round(body.clientHeight - rest))}px` : '';
        if (atEnd) talkList.scrollTop = talkList.scrollHeight;
    }
    new ResizeObserver(fit).observe(pop);
    window.addEventListener('resize', fit);
    for (const d of [show, talk, told, past]) d.addEventListener('toggle', fit);
    function close(): void { charField.close(); pop.hidden = true; }

    const stop = () => { changing = false; void client.stop(); };
    const press = () => {
        if (state === 'idle') { if (!changing) start(); } else if (pop.hidden) { open(); select.focus(); } else close();
    };
    chip.addEventListener('click', e => {
        if (e.shiftKey) { playChime('liveTool'); showNote('Tool sound test'); return; }
        press();
    });
    name.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); press(); } });
    dot.addEventListener('click', e => {
        if (state === 'idle') return;
        e.stopPropagation();
        stop();
    });
    mute.addEventListener('click', e => {
        e.stopPropagation();
        muted = !muted;
        client.setMuted(muted);
        paint();
    });
    sound.addEventListener('click', e => {
        e.stopPropagation();
        setLiveSoundOff(!liveSoundOff());
        setLoud();
        paint();
    });
    solo.addEventListener('click', e => { e.stopPropagation(); setSolo(!soloOn()); });
    window.addEventListener('algebench:solo', () => {
        if (state !== 'live') return;
        paint();
        // The model learns of it from the picture's header.
        if (!asleep && !document.hidden) void showScene(false, focusTarget(), undefined, true).catch(() => {});
    });
    end.addEventListener('click', e => { e.stopPropagation(); stop(); });
    act.addEventListener('click', () => { if (state === 'idle') start(); else stop(); });
    select.addEventListener('change', () => { void changeVoice(); });
    document.addEventListener('keydown', e => {
        // The palette, open over it, takes Escape first and closes alone.
        if (e.key !== 'Escape' || pop.hidden || !charField.palette.hidden) return;
        // So does the JSON browser, whichever of the two hears of the key first.
        if (e.defaultPrevented || document.querySelector('#json-viewer-overlay:not(.hidden)')) return;
        e.stopPropagation();
        close();
        name.focus();
    }, true);
    paint();
}
