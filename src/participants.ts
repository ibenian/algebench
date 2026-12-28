/**
 * Invited participants: other voices in a presentation (a walk-through, a Type along turn), each with a pedagogical
 * role (Critic, Curious Student, Skeptic, ...). This module holds who is in the session and how each one sounds; the
 * Invite popup (invite-ui.ts) changes it, and the presenter and Type along read it.
 *
 * A role is why and how a participant contributes; a character is how it sounds. They are independent: the role
 * goes to the expert (which writes the participant's lines, each step naming its `speaker`), the character, voice
 * and delivery mode (Read / Perform / Silent) stay here and are used when its lines are spoken.
 *
 * Three levels of configuration:
 *   1. the role's defaults, from the server's registry (backend/experts/participants.py);
 *   2. the learner's preferences per role, remembered when they change a default in the popup;
 *      A custom participant is the learner's own, kept whole in the browser (participant-store.ts);
 *   3. the participant as invited: its configuration is fixed for the session (and kept across a reload of the tab).
 */
import { invokeExpert } from '/expert-client.js';

export type DeliveryMode = SpeechVoice['mode'];

/** A role that can be invited, with its defaults. */
export interface Role {
    id: string;
    label: string;
    summary: string;
    character: string;
    voice: string;
    mode: DeliveryMode;
    emoji: string;
    /** Its attitude and manner, in words: shown in the popup, where the learner may change it (a custom one's is theirs). */
    style: string;
    /** The learner's own: they give it a name and an emoji, and its name says what it does. */
    custom?: boolean;
}

/** How a role is set up: how it sounds, and its attitude. */
export type RoleConfig = SpeechVoice & {style: string};

/** A custom participant as the learner made it: its name and emoji, and the id it is kept under (participant-store.ts). */
export interface Identity { name: string; emoji: string; saved?: string }

/** The longest name a custom participant takes. */
export const MAX_NAME = 32;

/** A participant in this session: the id its lines are attributed to, its role, and how it speaks. */
export interface Participant extends SpeechVoice {
    id: string;
    role: string;
    name: string;
    emoji: string;
    /** Its colour in the chat and the session strip, a hue (0-360), fixed when it joins. */
    hue: number;
    /** Its attitude and manner, as set when it was invited. */
    style?: string;
    /** A custom one's record among the learner's own (participant-store.ts): changing it changes that too. */
    saved?: string;
    /** Muted: still in the session, but left out of what is generated from now on (a replay still has its lines). */
    muted?: boolean;
}

/** The most participants a session takes (the server's MAX_PARTICIPANTS). */
export const MAX_PARTICIPANTS = 4;
const PREFS_KEY = 'algebench-participant-prefs';
const SESSION_KEY = 'algebench-participants';
const PRESENTER_KEY = 'algebench-presenter-muted';
const CUSTOM_KEY = 'algebench-custom-participant';
/** Hues for the participants, in the order they join: apart from each other and from the presenter's accent. */
const HUES = [28, 280, 160, 340];

let roles: Role[] | null = null;
let loading: Promise<Role[]> | null = null;

/** The roles that can be invited, asked of the server once. */
export function loadRoles(): Promise<Role[]> {
    if (roles) return Promise.resolve(roles);
    loading ??= (invokeExpert('participant_roles', {}) as Promise<{roles?: Role[]}>)
        .then(out => (roles = (out.roles ?? []).filter(r => r && r.id && r.label)))
        .finally(() => { loading = null; });
    return loading;
}

const read = <T>(store: () => Storage, key: string, fallback: T): T => {
    try { const raw = store().getItem(key);return raw ? JSON.parse(raw) as T : fallback; } catch { return fallback; }
};
const write = (store: () => Storage, key: string, value: unknown) => {
    try { store().setItem(key, JSON.stringify(value)); } catch { /* storage off: this page only */ }
};

const isMode = (m: unknown): m is DeliveryMode => m === 'read' || m === 'perform' || m === 'silent';

// ── Role preferences (level 2) ──

type Prefs = Record<string, Partial<RoleConfig & {name: string}>>;

/** The longest style, a participant's or the presenter's: a sentence or two (the server's MAX_STYLE). */
export const MAX_STYLE = 300;

/** How a role is configured: the learner's preferences for it over its defaults. */
export function roleConfig(role: Role): RoleConfig {
    const p = read<Prefs>(() => localStorage, PREFS_KEY, {})[role.id] ?? {};
    return {character: p.character || role.character, voice: p.voice || role.voice, mode: isMode(p.mode) ? p.mode : role.mode,
        style: typeof p.style === 'string' ? p.style.slice(0, MAX_STYLE) : role.style ?? ''};
}

/** The name a ready-made role's participant goes by: the learner's for it, else its label. */
export const roleName = (role: Role): string => {
    const name = read<Prefs>(() => localStorage, PREFS_KEY, {})[role.id]?.name;
    return (typeof name === 'string' && name.trim().slice(0, MAX_NAME)) || role.label;
};

/** `base`, or with a number when someone in the session (but `except`) has it: "Skeptic", then "Skeptic 2". */
export function freeName(base: string, except = ''): string {
    let name = base;
    for (let n = 2; nameTaken(name, [], except); n++) name = `${base.slice(0, MAX_NAME - 3).trim()} ${n}`;
    return name;
}

/** Remember the learner's configuration for a role, its name included (left out: as it was): only what differs from
 *  its defaults (all of it the defaults: forgotten). */
export function saveRoleConfig(role: Role, cfg: RoleConfig & {name?: string}): void {
    const prefs = read<Prefs>(() => localStorage, PREFS_KEY, {});
    const diff: Prefs[string] = {};
    const name = (cfg.name ?? prefs[role.id]?.name ?? '').trim().slice(0, MAX_NAME);
    if (name && name !== role.label) diff.name = name;
    if (cfg.character !== role.character) diff.character = cfg.character;
    if (cfg.voice !== role.voice) diff.voice = cfg.voice;
    if (cfg.mode !== role.mode) diff.mode = cfg.mode;
    if ((cfg.style ?? '').trim() !== (role.style ?? '')) diff.style = (cfg.style ?? '').trim().slice(0, MAX_STYLE);
    if (Object.keys(diff).length) prefs[role.id] = diff;else delete prefs[role.id];
    write(() => localStorage, PREFS_KEY, prefs);
}

/** The one custom participant remembered before they were kept in the browser's database, with its configuration:
 *  read once, to move it there, and forgotten here. Null when there is none. */
export function takeOldCustom(role: Role): (RoleConfig & Identity) | null {
    const v = read<Partial<Identity>>(() => localStorage, CUSTOM_KEY, {});
    const cfg = roleConfig(role);
    saveRoleConfig(role, role);
    try { localStorage.removeItem(CUSTOM_KEY); } catch { /* storage off */ }
    const name = typeof v.name === 'string' ? v.name.trim().slice(0, MAX_NAME) : '';
    return name ? {...cfg, name, emoji: typeof v.emoji === 'string' && v.emoji ? v.emoji : role.emoji} : null;
}

/** Whether a custom participant can't take `name`: a role's (`roles`, their labels) or a participant's in the
 *  session already, whatever the case and spacing. */
export function nameTaken(name: string, roles: readonly Pick<Role, 'label'>[] = [], except = ''): boolean {
    const key = (n: string) => n.normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, ' ').trim();
    const k = key(name);
    const others = session.filter(p => p.id !== except).map(p => p.name);
    return !!k && ([...roles.map(r => r.label), ...others, 'Presenter'].some(n => key(n) === k));
}

/** Names that are the presenter's, never a participant's id. */
const RESERVED = new Set(['presenter', 'main', 'ai', 'main_ai', 'assistant', 'tutor']);

/** A participant's id from a custom name: lower case words joined by _ ("Devil's Advocate" → devils_advocate). */
export function idFromName(name: string): string {
    const id = name.normalize('NFKD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_')
        .replace(/^[^a-z]+|_+$/g, '').slice(0, 20).replace(/_+$/, '');
    return id && !RESERVED.has(id) ? id : 'custom';
}

/** Whether a role is set up as its defaults say (nothing of the learner's own). */
export const isDefault = (role: Role, cfg: RoleConfig & {name?: string}) => (cfg.name || role.label) === role.label && cfg.character === role.character && cfg.voice === role.voice && cfg.mode === role.mode
    && (cfg.style ?? '').trim() === (role.style ?? '');

// ── The session (level 3) ──

let session: Participant[] = read<Participant[]>(() => sessionStorage, SESSION_KEY, [])
    .filter(p => p && typeof p.id === 'string' && typeof p.role === 'string' && isMode(p.mode)).slice(0, MAX_PARTICIPANTS);

// The live connection owns this name. Never persist it or cast it as a generated speaker.
let connectedVoice = '', connectedCharacter = '';
export const liveVoiceName = () => connectedCharacter;
export function setLiveVoiceName(voice: string, character = ''): void {
    const name = voice ? character.trim() || 'Natural' : '';
    if (connectedVoice === voice && connectedCharacter === name) return;
    connectedVoice = voice;
    connectedCharacter = name;
    window.algebenchRefreshPromptContext?.('live voice');
}

export function voiceRoster() {
    const presenting = lead()?.id, current = speakingNow();
    return [{ id: 'presenter', name: 'Presenter', role: 'tutor', muted: presenterMuted(), presenting: !presenterMuted() },
        ...participants().map(p => ({ id: p.id, name: p.name, role: p.role, voice: p.voice, mode: p.mode,
            muted: !!p.muted, presenting: p.id === presenting }))].map(p => ({
        ...p, status: current === p.id ? ('mode' in p && p.mode === 'silent' ? 'text_only' : 'speaking')
            : p.muted ? 'muted' : 'mode' in p && p.mode === 'silent' ? 'text_only' : 'idle',
    }));
}

/** The learner turned the live voice's sound off, for this call: it listens and works on, and its words are only written. */
let liveOff = false;
export const liveSoundOff = (): boolean => liveOff;
export function setLiveSoundOff(off: boolean): void {
    if (liveOff === off) return;
    liveOff = off;
    changed();
}

/** What the live voice reads of it. */
export const SOLO_TOLD = 'on: you are the only one taking part. The chat, the coach and everyone else are off';

/** Snapshot on demand. Muting the microphone does not mute the assistant's output. */
export function voiceStatus({ waiting, muted, asleep, speaking }: {
    waiting: boolean; muted: boolean; asleep: boolean; speaking: boolean;
}) {
    const others = voiceRoster();
    const status = waiting ? 'waiting' : asleep ? 'standby' : speaking ? 'speaking' : muted ? 'idle' : 'listening';
    const live = connectedVoice ? { name: liveVoiceName(), voice: connectedVoice, role: 'live_voice', status,
        ...(liveOff ? { sound_off: 'the learner turned your sound off: they read your words in the popup, and do not hear them' } : {}),
        microphone_muted: muted, listening_enabled: !muted && !waiting } : null;
    return { your_name: liveVoiceName(), live, others, ...(solo ? { solo: SOLO_TOLD } : {}),
        speaking_now: live?.status === 'speaking' ? live.name : others.find(p => p.status === 'speaking')?.name ?? 'nobody' };
}

/** Keep the complete team separate from the subset allowed to speak in generated turns. */
export const liveContext = () => ({
    ...(session.length || connectedVoice || presenterOff ? { roster: voiceRoster() } : {}),
    ...(connectedVoice ? { live_voice: connectedVoice } : {}),
    ...(connectedCharacter ? { live_character: connectedCharacter } : {}),
});

let presenterOff = read<boolean>(() => sessionStorage, PRESENTER_KEY, false) === true;

function changed() {
    write(() => sessionStorage, SESSION_KEY, session);
    write(() => sessionStorage, PRESENTER_KEY, presenterOff);
    window.dispatchEvent(new CustomEvent('algebench:participants', {detail: {participants: participants()}}));
}

// ── Solo: the live voice alone ──

/** The live voice is the only one taking part: the presenter and every participant count as muted, whatever their own
 *  mute says (it is theirs again afterwards), and the chat and Type along's coach write nothing. It lasts for the call. */
let solo = false;
export const soloOn = (): boolean => solo;
export function setSolo(on: boolean): void {
    if (solo === on) return;
    solo = on;
    changed();
    window.dispatchEvent(new CustomEvent('algebench:solo', {detail: {on}}));
}
/** What the app itself has to read aloud in solo, such as an animation's steps: in the live voice's own voice. */
export const soloVoice = (): SpeechVoice | null => solo && connectedVoice ? {character: '', voice: connectedVoice, mode: 'read', speaker: 'live'} : null;

/** Says, where an answer would otherwise come, why none does, with a button to end it. Shown in solo only. */
export function soloNote(): HTMLElement {
    const note = document.createElement('div'), off = document.createElement('button');
    note.className = 'solo-note';note.hidden = !solo;
    off.type = 'button';off.textContent = 'Turn Solo off';
    off.addEventListener('click', () => setSolo(false));
    note.append('Solo: only the live voice answers. ', off);
    window.addEventListener('algebench:solo', () => { note.hidden = !solo; });
    return note;
}

/** Who is in the session, in the order they joined. */
export const participants = (): Participant[] => session.map(p => solo ? {...p, muted: true} : {...p});

/** The roles whose labels a participant in `role` can't go by: all but its own (a Skeptic may be called that). */
export const otherRoles = (role: string, all: readonly Role[]): Role[] => all.filter(r => r.custom || r.id !== role);

/** Invite a participant in `role`, configured as `cfg`. Its id is the role's (with a number when the role is there
 *  already); its name is the learner's (`who`), else what they call that role, else the role's label. A custom role's
 *  participant is `who` altogether: its name (its id made from it) and emoji. Null when the session is full, the name
 *  is taken, or a custom one has none. */
export function invite(role: Role, cfg: RoleConfig, who?: Identity): Participant | null {
    if (session.length >= MAX_PARTICIPANTS) return null;
    const given = (who?.name ?? '').trim().slice(0, MAX_NAME), own = role.custom ? given : '';
    if (role.custom && !given || given && nameTaken(given, otherRoles(role.id, roles ?? []))) return null;
    const base = own ? idFromName(own) : role.id;
    const taken = new Set(session.map(p => p.id));
    let id = base, n = 2;
    while (taken.has(id)) id = `${base.slice(0, 20)}-${n++}`;
    const used = new Set(session.map(p => p.hue));
    const p: Participant = {id, role: role.id, name: given || freeName(roleName(role)), emoji: own ? who?.emoji || role.emoji : role.emoji,
        hue: HUES.find(h => !used.has(h)) ?? HUES[session.length % HUES.length]!, ...cfg, style: (cfg.style ?? '').trim().slice(0, MAX_STYLE), ...(own && who?.saved ? {saved: who.saved} : {})};
    session = [...session, p];
    changed();
    return {...p};
}

/** Change an invited participant's configuration: how it sounds, its attitude, its name and (a custom one's)
 *  emoji. Its id, role and colour stay, so what it said keeps its attribution. Like muting, it changes what is
 *  generated and spoken next; a replay plays as it was. Null when there is no such participant or the name is taken. */
export function update(id: string, cfg: RoleConfig, who?: Identity, roleList: readonly Role[] = roles ?? []): Participant | null {
    const p = session.find(x => x.id === id);
    if (!p) return null;
    const name = who?.name.trim().slice(0, MAX_NAME);
    if (who && (!name || nameTaken(name, otherRoles(p.role, roleList), id))) return null;
    const next: Participant = {...p, character: cfg.character, voice: cfg.voice, mode: cfg.mode, style: (cfg.style ?? '').trim().slice(0, MAX_STYLE),
        ...(who ? {name: name!, emoji: who.emoji || p.emoji} : {})};
    session = session.map(x => x.id === id ? next : x);
    changed();
    return {...next};
}

/** Remove a participant from the session; its lines already said stay as they were. */
export function remove(id: string): void {
    const before = session.length;
    session = session.filter(p => p.id !== id);
    if (session.length !== before) changed();
}

/** Mute or unmute a participant. Muting only changes what is generated next: it stays in the session, and what it
 *  already said plays back in its voice. */
export function setMuted(id: string, muted: boolean): void {
    const p = session.find(x => x.id === id);
    if (!p || !!p.muted === muted) return;
    session = session.map(x => x.id === id ? {...x, muted} : x);
    changed();
}

// ── The presenter, and who stands in for it ──

/** Whether the learner muted the presenter's own voice. */
export const presenterMuted = () => presenterOff || solo;

/** Check after resolving a stand-in, so muting the presenter leaves guest voices alone. */
export const presenterSpeechMuted = (speaker?: string) => speaker === 'live' && liveOff ? true : solo ? speaker !== 'live' : presenterOff && (!speaker || speaker === 'presenter');

/** Mute or unmute the presenter. Muted, the first unmuted participant presents in its place (see `lead`). */
export function setPresenterMuted(muted: boolean): void {
    if (presenterOff === muted) return;
    presenterOff = muted;
    changed();
}

/** Who presents among `cast` (by default, the session now): null for the presenter itself, or, the presenter muted,
 *  the first unmuted participant, who then says the presenter's lines in its own character and voice (it is no
 *  longer a separate voice beside it). Without a stand-in the muted presenter contributes text only. */
export function lead(cast: readonly Participant[] = session): Participant | null {
    if (!presenterOff || solo) return null;
    const p = cast.find(x => !x.muted);
    return p ? {...p} : null;
}

/** A generated dialog's steps with the presenter's lines (an empty or unknown `speaker`) given to the lead, when one
 *  stands in: who said them is fixed with the dialog, so a replay says them in the same voice. */
export function withLead<T extends {speaker?: string}>(steps: T[], cast: readonly Participant[] = session): T[] {
    const l = lead(cast);
    return l ? steps.map(s => speakerOf(s.speaker, cast) ? s : {...s, speaker: l.id}) : steps;
}

/** The participants as an expert request names them (`participants` of scene_present and code_assist): the muted
 *  ones left out, so the next dialog is written without them, and the lead too: it says the presenter's lines. */
export function forExpert(): {id: string; role: string; name: string; style?: string}[] {
    if (solo) return [];
    const l = lead();
    return session.filter(p => !p.muted && p.id !== l?.id).map(({id, role, name, style}) => ({id, role, name, ...(style ? {style} : {})}));
}

/** The participant who says a step (its `speaker`), or null for the presenter (an empty or unknown speaker), among
 *  `cast`: the participants as they were when the presentation was asked for (by default, the session now). A
 *  participant removed while it plays still says its lines, as it was configured. */
export function speakerOf(id: string | undefined | null, cast: readonly Participant[] = session): Participant | null {
    if (!id) return null;
    const p = cast.find(x => x.id === id);
    return p ? {...p} : null;
}

/** How a participant's line is spoken. */
export const voiceOf = (p: Participant | null | undefined): SpeechVoice | null => p ? {character: p.character, voice: p.voice, mode: p.mode, speaker: p.id, ...(p.style ? {style: p.style} : {})} : null;

const PRESENTER_STYLE_KEY = 'algebenchPresenterStyle';
/** The presenter's style, as the learner wrote it (optional: without it, its character alone sets its manner). */
export const presenterStyle = (): string => { try { return (localStorage.getItem(PRESENTER_STYLE_KEY) ?? '').slice(0, MAX_STYLE); } catch { return ''; } };
/** Set the presenter's style; empty clears it. Remembered, as the chat's character is. */
export function setPresenterStyle(style: string): void {
    const s = style.trim().slice(0, MAX_STYLE);
    try { if (s) localStorage.setItem(PRESENTER_STYLE_KEY, s);else localStorage.removeItem(PRESENTER_STYLE_KEY); } catch { /* storage off */ }
}
/** The presenter's style for what is generated now: none while a participant stands in for it (its own applies). */
export const presenterStyleNow = (): string => lead() ? '' : presenterStyle();

// ── Who is speaking ──

let speaking: string | null = null;

/** Say who is speaking now: a participant's id, 'presenter', or null (no one). The session strip lights it. The
 *  speech layer (chat.ts) calls it from what is actually sounding: any voice that is not a participant's is the
 *  presenter's (a chat reply, the coach, a document read aloud), and a silent participant's line counts while it reads. */
export function setSpeaking(id: string | null): void {
    if (speaking === id) return;
    speaking = id;
    window.dispatchEvent(new CustomEvent('algebench:speaker', {detail: {id}}));
}
export const speakingNow = () => speaking;

/** The tag that marks a participant's line in the chat: its emoji and name, in its colour. */
export function speakerTag(p: Participant): HTMLElement {
    const tag = document.createElement('span');
    tag.className = 'ai-speaker-tag';
    tag.style.setProperty('--speaker-hue', String(p.hue));
    tag.textContent = `${p.emoji ? `${p.emoji} ` : ''}${p.name}`;
    tag.title = `${p.name}, invited to this session`;
    return tag;
}

/** A line as the chat's history keeps it: a participant's prefixed with its name, so a follow-up knows who said it. */
export const attributed = (text: string, p: Participant | null) => p ? `${p.name}: ${text}` : text;
