import { trackFocus, focusKey, focusTarget } from '/live-voice/focus.js';
/**
 * The live voice's button, beside the session strip in the status bar (only with `--live-voice`): pressed, it starts a
 * session; while one is on it is a chip like the participants', with the time, a mute and an end button, and pressing
 * it opens the voice menu. A voice and a character (the chat's own, from gemini-live-tools) are fixed when a session
 * opens, so choosing another starts a new one, given the end of the conversation to go on from. See docs/live-voice-plan.md.
 */
import { Calls } from '/live-voice/calls.js';
import { goodbyeOver, SILENCE_END, signOff } from '/live-voice/farewell.js';
import { presenting } from '/presenter.js';
import { playChime, prepareChimes } from '/chime.js';
import { setLiveVoiceName, voiceRoster } from '/participants.js';
import { characterField } from '/invite-ui.js';
import { getLanguage } from '/language.js';
import { localTime } from '/local-time.js';
import { appTools } from '/live-voice/app.js';
import { lessonText } from '/live-voice/app-context.js';
import { LiveClient, type LiveSession, type LiveState } from '/live-voice/live-client.js';
import { Readback } from '/live-voice/readback.js';
import { Unheard, unheardCard } from '/live-voice/unheard.js';
import { askRequest } from '/live-voice/ask.js';
import { greetingRequest, onlyHello } from '/live-voice/greeting.js';
import { Floor } from '/live-voice/floor.js';
import { zoomBox, type Box, type Zoom } from '/live-voice/zoom.js';
import { createDockablePanel } from '/dockable-panel.js';
import { BRACES_ICON, WINDOW_CLOSE_ICON } from '/icons.js';
import { showJson } from '/json-browser.js';
import { Silence } from '/live-voice/silence.js';
import { FRAME_GAP_MS, scenePicture, type PictureTarget } from '/live-voice/picture.js';
import { sliderKey, ViewWatch } from '/live-voice/view-watch.js';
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
/** The model hears this much of the end of what the app says: enough to wake it, and to see the words before it answers. */
const CUE_S = 3.5;
/** The model is mid-sentence while its words came no longer ago than this. */
const WORD_MS = 800;
/** The model's own call for what the page has just asked comes within this. */
const ASKED_MS = 20_000;
/** What is heard is written down a little after it was said. */
const CUE_MS = 1_000;
/** A picture sent this shortly before standby was not seen. */
const ASLEEP_MS = 3_000;
/** The model may still send the same greeting this much later. */
const GREETED_MS = 5 * 60_000;
/** The conversation is stored this often, so that a page that crashes loses little of it. */
const SAVE_MS = 3_000;
/** A new session waits this long for the summary of the last one, then starts without. */
const FOLD_MS = 5_000;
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
    mute.type = end.type = 'button';
    end.title = 'End the live voice';
    end.setAttribute('aria-label', end.title);
    chip.append(el('span', 'participant-dot'), name, note, mute, end);
    // After the strip and its Invite button, which belongs to it.
    (document.getElementById('session-invite-btn') ?? strip).after(chip);

    // ── The popup: the voice, and why a session ended by itself ──
    const body = el('div', 'live-main');
    const status = el('div', 'live-status');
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
    const paintWide = () => { pop.classList.toggle('wide', !side.hidden || told.open || past.open || (talk.open && !talk.hidden)); };
    for (const d of [talk, told, past]) d.addEventListener('toggle', paintWide);
    body.append(status, charRow, field, talk, past, told, actions);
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
        client.setVolume(floor.taken ? 0 : 1);
    }
    let ticking = 0, noteTimer = 0;
    let silence = new Silence(0), watch = new ViewWatch(), floor = new Floor();
    const transcript = new Transcript();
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

    // What the app says aloud, which the model does not hear (unheard.ts).
    const unheard = new Unheard();
    let card = '', shown = { jpeg: '', at: 0 };
    /** The team spoke last, so the live voice may join in. Not after a coach's hint or a page read out of the notebook. */
    let joinIn = false;
    const TEAM = ['chat', 'presenter', 'participant'];
    /** Until then what is heard is the team's last words, not the learner's. */
    let cueUntil = 0, fromTeam = false;
    /** It is hearing them now, since then, while they still sound. */
    let cueing = false, cueAt = 0;
    /** The model's last word, and the start of what it is saying: Google does not say when it stops speaking. */
    let wordAt = 0, utteranceAt = 0;
    const drawCard = () => {
        try { card = unheardCard(unheard.read()); } catch (e) { console.warn('[live voice] no picture of what was said:', e); }
    };
    window.addEventListener('algebench:voice', e => {
        const { owner, text, speaker } = (e as CustomEvent<{ owner: string; text?: string; speaker?: string }>).detail;
        // `live`: the learner's own message, read out for them.
        if (state !== 'live' || !text || owner === 'live') return;
        joinIn = TEAM.includes(owner);
        unheard.add(voiceRoster().find(p => p.id === speaker)?.name ?? 'Presenter', text);
    });
    function showUnheard(): void {
        const jpeg = card, of = liveAt;
        card = '';
        const send = () => {
            if (state !== 'live' || liveAt !== of || (floor.taken && !cueing) || !client.showPicture(jpeg)) return false;
            nextFrameAt = Date.now() + FRAME_GAP_MS;
            return true;
        };
        if (!send()) return;
        // The view's own picture waits, so that this one is read first.
        autoAfter = Date.now() + 3 * FRAME_GAP_MS;
        logPicture(jpeg, 'what was said');
        shown = { jpeg, at: Date.now() };
        // Twice, as with the view: a single one is sometimes missed.
        setTimeout(send, FRAME_GAP_MS);
    }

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
        if (talk.hidden) past.open = true; else talk.open = true;
    });
    chip.append(history);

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

    /** The call that is being ended: once is enough. */
    let hangingUp = 0;
    function hangUp(): void {
        if (hangingUp === liveAt) return;
        resumeLive();
        const asked = Date.now(), of = hangingUp = liveAt;
        const wait = window.setInterval(() => {
            if (state === 'live' && liveAt === of && !goodbyeOver(asked, wordAt, Date.now())) return;
            clearInterval(wait);
            if (liveAt === of) void client.stop();
        }, 200);
    }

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
            }
            return;
        }
        if (isToolCall(event)) { beginCall(event); playChime('liveTool'); }
        const type = event.event_type ?? '';
        if (type === 'media.standby' || type === 'media.active') {
            asleep = type === 'media.standby';
            if (asleep) {
                speaking = false;
                // It fell asleep as the words were shown, and did not see them: again once it is awake.
                if (Date.now() - shown.at < ASLEEP_MS) card ||= shown.jpeg;
                if (Date.now() < cueUntil) client.repeatCue();
            }
            paint();
        }
        if (type === 'output.audio.start' || type === 'output.audio.stop') { speaking = type.endsWith('start'); paint(); }
        if (type.startsWith('output.') || type === 'function_call') silence.broken(Date.now());
        const words = transcript.add(event);
        if (type.startsWith('output.transcript.') && transcript.isModel(event)) {
            if (type.endsWith('start')) utteranceAt = Date.now();
            if (type.endsWith('delta')) wordAt = Date.now();
        }
        if (words === '') {
            fromTeam = Date.now() < cueUntil;
            if (fromTeam) transcript.byTeam();
        }
        // The team's words are no request of the learner's.
        const learner = fromTeam ? undefined : words;
        if (event.event_type === 'function_call' && event.name === 'send_to_chat') { clearTimeout(greetingTimer); clearTimeout(askTimer); }
        if (learner !== undefined && state === 'live') { passGreeting(learner); passQuestion(learner); }
        if (learner === '') { screenRequest.reset(); if (asked) asked.at = 0; }
        else if (learner && state === 'live' && !muted && !floor.taken) screenRequest.update(learner);
    }

    function onState(next: LiveState, reason: string): void {
        const was = state;
        state = next;
        if (state !== 'live') readback.finish();
        if (state === 'idle') {
            for (const update of toolCalls.values()) update('Interrupted');
            toolCalls.clear();
        }
        setLiveVoiceName(next === 'live' ? requestedVoice : '', next === 'live' ? requestedCharacter : '');
        clearInterval(ticking);
        screenRequest.reset();
        if (next === 'live') {
            if (!pop.hidden) status.textContent = GOES_ON;
            liveAt = Date.now();
            calls.begin(liveAt);
            silence = new Silence(liveAt);
            watch = new ViewWatch();
            receipt = new PictureReceipt();
            nextFrameAt = autoAfter = 0;
            unheard.clear();
            card = '';
            joinIn = fromTeam = cueing = false;
            wordAt = utteranceAt = 0;
            asked = null;
            shown = { jpeg: '', at: 0 };
            cueUntil = 0;
            queued = false;
            pending = zoomed = null;
            floor = new Floor();
            // Muted stays muted in the new voice's session: the microphone must not open by itself.
            if (!changing) muted = false;
            client.setMuted(muted);
            resumeLive();
            asleep = speaking = changing = false;
            ticking = window.setInterval(tick, 200);
            tick();
            playChime('liveStart');
        }
        if (next === 'idle') {
            asleep = speaking = false;
            // The old voice's session is over and the new one is next; a new one that never connected is an end.
            if (was !== 'ending') changing = false;
            if (!changing) {
                muted = false;
                calls.end(reason);
                remember();
                showTalk();
                transcript.clear();
                // What was said stays to be read, until the next call.
                talkVersion = transcript.version;
                savedVersion = transcript.version;
                void foldMemory(lesson, summarise).then(showPast);
                if (was !== 'connecting') signOff(reason, getLanguage(), () => { if (state === 'idle') playChime('liveEnd'); });
                if (reason) open(reason); else if (!pop.hidden) status.textContent = 'The call ended.';
            }
        }
        paint();
    }

    /** What the scene shows, in short: changes when it does. */
    const view = () => [focusKey(), lessonSpec?.title, currentSceneIndex, currentStepIndex, sliderKey(sceneSliders)].join('|');
    let nextFrameAt = 0, autoAfter = 0, queued = false;
    let pending: Promise<string> | null = null;
    /** The part the last picture showed, if not the whole: a closer look goes on inside it. */
    let zoomed: { target: PictureTarget; box: Box } | null = null;

    // Share the channel's rate limit with look. Log each capture once, even if the
    // pixels match the previous one (e.g. a docked slider outside the viewport).
    async function sendScene(session: ViewWatch, frames: number, target: PictureTarget, zoom?: Zoom): Promise<string> {
        const delay = nextFrameAt - Date.now();
        if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay));
        if (session !== watch || state !== 'live') throw new Error('Session ended.');
        if (frames === 2 && (target === 'typealong' || target !== focusTarget())) return '';
        const snapshot = view(), code = receipt.nextCode();
        const box = zoom && zoomBox(zoom.area, zoom.closer && zoomed?.target === target ? zoomed.box : undefined);
        const { jpeg, source: of } = await scenePicture(target, code, box);
        const source = zoom ? `${of} · ${zoom.area}, ${Math.round(1 / box!.w)}× closer` : of;
        for (let i = 0; i < frames; i++) {
            const wait = nextFrameAt - Date.now();
            if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
            if (session !== watch || state !== 'live' || asleep || floor.taken || document.hidden) {
                if (i) return source;
                throw new Error('Picture paused until Live is active.');
            }
            if (frames === 2 && (target === 'typealong' || target !== focusTarget())) return '';
            if (focusTarget() === 'typealong' && target !== 'typealong') throw new Error('Type Along is now in focus.');
            if (!client.showPicture(jpeg)) throw new Error('The Live data channel is not open.');
            nextFrameAt = Date.now() + FRAME_GAP_MS;
            if (frames === 3) autoAfter = Date.now() + 5000;
            if (!i) {
                receipt.sent(code, source);
                zoomed = box ? { target, box } : null;
                // A part of the view is not the view.
                if (!box && target === focusTarget()) {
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

    async function showScene(manual = false, target: PictureTarget = focusTarget(), zoom?: Zoom): Promise<string> {
        const session = watch;
        while (pending) await pending.catch(() => {});
        if (session !== watch || state !== 'live') throw new Error('Session ended.');
        pending = sendScene(session, manual ? 3 : 2, target, zoom);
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
        const other = floor.update(tts || !!handedOff, presenting(), now - wordAt < WORD_MS && !(cueing && utteranceAt > cueAt), now);
        if (other && !cueing && left && left <= CUE_S && joinIn && unheard.some && !window.algebenchChatStatus?.(1).working) {
            const player = window._ensureTTSPlayer();
            if (client.cueNow(!player || player.isMuted() ? 0 : player.getVolume())) {
                cueing = true;
                cueAt = now;
                cueUntil = now + left * 1000 + CUE_MS;
                drawCard();
            }
        }
        if (other !== before) {
            client.setVolume(other ? 0 : 1);
            if (!other && unheard.some && !cueing) drawCard();
        }
        if (card && (!other || cueing) && !asleep && now >= nextFrameAt) showUnheard();
        if (other !== before) {
            // Not heard as they sounded, or slept through: a recording of the last words.
            client.holdMic(other, !other && joinIn && unheard.some && !(cueing && !asleep));
            joinIn &&= other;
            cueing = false;
        }
        // The model speaking, the chat answering or reading its answer aloud: the learner is waiting, not gone.
        // Speech the learner paused and left is silence.
        if (speaking || (other && !window.algebenchIsTTSPaused()) || window.algebenchChatStatus?.(1).working) silence.broken(now);
        // Asleep, or silenced while a walk-through moves the view: the view is sent once that is over.
        if (!pending && now >= autoAfter && focusTarget() !== 'typealong' && watch.due(view(), now)) {
            if (!asleep && !other && !document.hidden) void showScene().catch(() => {});
            else if (!queued) {
                queued = true;
                showNote(asleep ? 'Picture queued · speak to wake' : 'Picture queued');
            }
        }
        if (now - savedAt > SAVE_MS) remember();
        if (now - beatAt > SAVE_MS) { beatAt = now; calls.beat(now); }
        const due = silence.due(now);
        if (due === 'remind') playChime('liveOpen');
        if (due === 'end') void client.stop(SILENCE_END);
        paint();
    }

    const client = new LiveClient({ openSession, tools, onHeard: () => { silence.broken(Date.now()); },
        appVoice: () => window._ensureTTSPlayer()?.getMediaStream() ?? null,
        onCue: ms => { cueUntil = Date.now() + ms + CUE_MS; }, onState, onEvent });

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
        Object.assign(tools, appTools({ did: what => { showNote(what); if (!LOOKED_UP.test(what)) transcript.did(what); }, hangUp, showPicture: (target, zoom) => zoom ? showScene(true, target, zoom) : screenRequest.look(target), verifyPicture: code => receipt.verify(code), appSpeaking: () => floor.taken,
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
            liveState: () => ({ waiting: floor.taken, muted, asleep, speaking: speaking && !handedOff }), times: () => calls.status() }));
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
        for (const [name, run] of Object.entries(tools)) {
            tools[name] = async args => {
                const result = await run(args);
                if (floor.taken || !unheard.some || !result || typeof result !== 'object') return result;
                const said_while_you_were_silent = unheard.read();
                unheard.clear();
                return { ...result, said_while_you_were_silent };
            };
        }
        void client.start();
    }

    async function changeVoice(): Promise<void> {
        try { localStorage.setItem(VOICE_KEY, select.value); } catch { /* not saved; this page still uses it */ }
        if (state !== 'live') { paint(); return; }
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
        chip.classList.toggle('speaking', state === 'live' && speaking && !handedOff && !waiting);
        chip.classList.toggle('muted', muted);
        const busy = changing ? 'Changing voice…' : state === 'connecting' ? 'Connecting…' : 'Ending…';
        const label = !on ? changing ? busy : `${characterName()} · Talk live`
            : state === 'live' ? `${requestedCharacter} · Live ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}${waiting ? ' · waiting' : ''}` : busy;
        if (name.textContent !== label) name.textContent = label;
        const doing = waiting ? muted ? 'Silent while the tutor speaks; microphone muted' : 'Silent while the tutor speaks; it hears you, and answers after' : muted ? 'Microphone muted' : asleep ? 'Asleep: speak to wake it' : speaking && !handedOff ? 'Speaking' : 'Listening';
        if (state === 'live' && side.hidden) { side.hidden = false; paintWide(); }
        const now = state === 'live' ? doing : on ? busy : 'The call ended';
        if (sideState.textContent !== now) sideState.textContent = now;
        sideState.dataset.state = state;
        chip.title = !on ? 'Talk with the live voice (billed per connected minute). Shift-click to test the tool tick without connecting.'
            : `${doing} · press to change the voice or character`;
        mute.hidden = state !== 'live';
        end.hidden = !on;
        history.hidden = !on && !(rows.length || transcript.log().length || loadMemory(lessonId()));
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
        const rest = actions.getBoundingClientRect().bottom - body.getBoundingClientRect().top + body.scrollTop + 12 - talkList.offsetHeight;
        talkList.style.maxHeight = sized ? `${Math.max(120, Math.round(body.clientHeight - rest))}px` : '';
        if (atEnd) talkList.scrollTop = talkList.scrollHeight;
    }
    new ResizeObserver(fit).observe(pop);
    window.addEventListener('resize', fit);
    for (const d of [talk, told, past]) d.addEventListener('toggle', fit);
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
    mute.addEventListener('click', e => {
        e.stopPropagation();
        muted = !muted;
        client.setMuted(muted);
        paint();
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
