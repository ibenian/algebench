/**
 * Inviting AI participants into a presentation, as one would invite someone into a call: the Invite button in the
 * chat toolbar, or the one at the end of the session strip, opens a compact popup (role first, then character, voice and delivery mode, filled from the role), and
 * the session strip in the bottom status bar (visible whatever panel is open) shows who is in the session (the presenter and each participant), lights who
 * is speaking, and removes a participant.
 *
 * Characters and voices are the chat's own (the shared voice-character selector); delivery is the chat's Read /
 * Perform / Silent. Picking a role fills the rest with the learner's preferences for it, or its defaults; changing
 * them is remembered for that role (participants.ts). A custom participant is kept once invited (participant-store.ts)
 * and offered beside the roles from then on, until the learner deletes it here; each session still invites its own.
 */
import { INVITE_ICON } from '/icons.js';
import { invokeExpert } from '/expert-client.js';
import { presenting } from '/presenter.js';
import { playChime } from '/chime.js';
import { emojiPicker } from '/emoji-picker.js';
import { createParticipantStore, newSavedId, type SavedParticipant } from '/participant-store.js';
import { MAX_NAME, MAX_PARTICIPANTS, MAX_STYLE, freeName, liveContext, nameTaken, otherRoles, roleName, invite, isDefault, lead, takeOldCustom, loadRoles, participants, presenterMuted, soloOn, remove, roleConfig, saveRoleConfig, setMuted, setPresenterMuted, speakerTag, update, speakingNow, voiceOf, type DeliveryMode, type Participant, type Role, type RoleConfig } from '/participants.js';

const SPEAKER_ICON = '<svg viewBox="0 0 16 16" width="10" height="10" fill="currentColor" aria-hidden="true"><path d="M8 1.3L4.63 4H2.5A1.5 1.5 0 001 5.5v5A1.5 1.5 0 002.5 12h2.13L8 14.7V1.3zm3.74 2.04a4.5 4.5 0 010 9.32l-.55-.96a3.5 3.5 0 000-7.4l.55-.96z"/></svg>';
const MUTED_ICON = '<svg viewBox="0 0 16 16" width="10" height="10" fill="currentColor" aria-hidden="true"><path d="M8 1.3L4.63 4H2.5A1.5 1.5 0 001 5.5v5A1.5 1.5 0 002.5 12h2.13L8 14.7V1.3z"/><path d="M10.5 5.5l4 5m0-5l-4 5" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round"/></svg>';
const MODES: [DeliveryMode, string][] = [['read', 'Read'], ['perform', 'Perform'], ['silent', 'Silent']];
const MODE_TITLE = 'Read: verbatim · Perform: the character interprets first · Silent: shown, not spoken';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
};

const characterLabel = (id: string) => String(window.GeminiVoiceCharacterSelector?.CHARACTER_OPTIONS.find(o => o.id === id)?.label ?? id);
const modeLabel = (m: DeliveryMode) => MODES.find(([v]) => v === m)?.[1] ?? m;

/**
 * The character field: a button opening the chat's own character palette (the shared selector's CharacterPicker:
 * search, groups, recents), in a palette of its own so the chat's character is left alone. `more`: options before the
 * shared ones (the live voice, live-voice/button.ts, has one for no character).
 */
export function characterField(onPick: (id: string) => void, {storageKey = 'algebenchInviteCharacter', defaultId = 'joker', more = []}: {storageKey?: string; defaultId?: string; more?: GeminiCharacterOption[]} = {}): {button: HTMLButtonElement; palette: HTMLElement; backdrop: HTMLElement; set: (id: string) => void; close: () => void} {
    const button = el('button', 'chat-control-btn style-btn invite-character');button.type = 'button';
    const palette = el('div', 'style-palette invite-palette');palette.hidden = true;
    const search = el('input', 'style-search');search.type = 'text';search.placeholder = 'Search characters...';
    const list = el('div', 'style-list');
    palette.append(search, list);
    const backdrop = el('div', 'style-backdrop invite-palette-backdrop');backdrop.hidden = true;
    document.body.append(backdrop, palette);
    const lib = window.GeminiVoiceCharacterSelector;
    if (!lib?.CharacterPicker) {
        let id = '';
        return {button, palette, backdrop, set: v => { id = v;button.textContent = characterLabel(id); }, close: () => {}};
    }
    let ready = false;
    const picker = new lib.CharacterPicker({buttonEl: button, paletteEl: palette, searchEl: search, listEl: list, backdropEl: backdrop,
        options: [...more, ...lib.CHARACTER_OPTIONS], groupMap: lib.CHARACTER_GROUPS, groupOrder: lib.CHARACTER_GROUP_ORDER,
        // Its own value, the chat's recents: what the learner picked lately is at hand here too. No hotkey of its own.
        storageKey, recentsKey: 'algebenchTtsCharacterRecents', defaultId, hotkey: '\u0000',
        onChange: (id: string) => { if (ready) onPick(id); }});
    picker.init();
    ready = true;
    // Shown as a name only: the popup is narrow.
    const paint = () => { const id = String(picker.getValue());button.textContent = more.find(o => o.id === id)?.label ?? characterLabel(id);button.title = 'Character: how it sounds (search with the palette)'; };
    const update = picker.updateButton.bind(picker);
    picker.updateButton = (id: string) => { update(id);paint(); };
    paint();
    return {button, palette, backdrop, set: id => { ready = false;picker.setValue(id, {saveRecent: false});ready = true; }, close: () => picker.close()};
}

/**
 * A participant just invited says hello, in its own voice and manner: one line, in the chat with its tag, spoken
 * as it speaks (silent: shown, and read). Something already talking (a walk-through, a reply) is not cut off: the
 * hello waits for it to finish.
 */
async function greet(p: Participant): Promise<void> {
    if (soloOn()) return;
    const ctx = window.algebenchBuildChatContext?.();
    const topic = [ctx?.lessonTitle, document.querySelector('#scene-title, .scene-title')?.textContent].filter(Boolean).join(': ').slice(0, 300);
    let text = '';
    try {
        const out = await invokeExpert('participant_greeting', {...liveContext(), role: p.role, name: p.name, character: characterLabel(p.character), style: p.style ?? '', topic}) as {greeting?: string};
        text = (out.greeting ?? '').trim();
    } catch { /* the plain hello below */ }
    text ||= `Hi, ${p.name} here. Glad to join you!`;
    const msg = window.addChatMessage?.('assistant', '');
    if (msg) {
        const body = (msg.querySelector('.msg-body') ?? msg) as HTMLElement;
        body.classList.add('ai-present-msg');
        const line = el('p', 'ai-present-line ai-present-guest ai-greeting');
        line.style.setProperty('--speaker-hue', String(p.hue));
        line.append(speakerTag(p), el('span', '', text));
        body.replaceChildren(line);
        line.scrollIntoView({block: 'nearest'});
    }
    // Its turn comes when whatever is talking is done (a walk-through, a reply read aloud), not by cutting it off; if
    // that takes too long, the hello stays written only.
    for (const until = Date.now() + 20000;speakingNow() || presenting();) {
        if (Date.now() > until) return;
        await new Promise(res => window.setTimeout(res, 300));
    }
    window.algebenchSpeakText?.(text, undefined, 'participant', voiceOf(p));
}

/** The role list's value for one of the learner's own: apart from any role's id. */
const savedValue = (id: string) => `saved:${id}`;

export function setupInvite(): void {
    const toolbar = document.getElementById('chat-tts-controls');
    if (!toolbar || document.getElementById('invite-btn')) return;

    // ── The Invite button, beside Present ──
    const btn = el('button', 'chat-control-btn invite-btn');
    btn.id = 'invite-btn';btn.type = 'button';
    btn.setAttribute('aria-haspopup', 'dialog');btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = `${INVITE_ICON}<span>Invite</span>`;
    btn.title = 'Invite an AI participant into the presentation: a Critic, a Curious Student, a Skeptic, ...';
    const anchor = document.getElementById('proof-toggle-btn') ?? document.getElementById('chat-settings-btn');
    toolbar.insertBefore(btn, anchor);

    // The same, at the end of the session strip: in reach whatever panel is open.
    const stripBtn = el('button', 'session-invite-btn', '+ Invite');
    stripBtn.id = 'session-invite-btn';stripBtn.type = 'button';
    stripBtn.setAttribute('aria-haspopup', 'dialog');stripBtn.setAttribute('aria-expanded', 'false');
    stripBtn.title = 'Invite a participant into this session: a ready-made one, one of your own, or a new one';

    // ── The popup ──
    const pop = el('div', 'invite-popover');
    pop.id = 'invite-popover';pop.hidden = true;pop.setAttribute('role', 'dialog');pop.setAttribute('aria-label', 'Invite a participant');
    const head = el('div', 'invite-head', 'Invite to the presentation');
    const field = (label: string, control: HTMLElement) => { const f = el('label', 'invite-field');f.append(el('span', 'invite-label', label), control);return f; };
    const roleSel = el('select', 'invite-role');roleSel.id = 'invite-role';
    const summary = el('div', 'invite-summary');
    // The character: the chat's own palette. A character brings its own voice, which can then be changed.
    const charField = characterField(id => {
        character = id;
        const voice = window.GeminiVoiceCharacterSelector?.CHARACTER_OPTIONS.find(o => o.id === id)?.defaultVoice;
        if (voice) voiceSel.value = voice;
        remember();
    });
    charField.button.id = 'invite-character';
    let character = '';
    const setCharacter = (id: string) => { character = id;charField.set(id); };
    const voiceSel = el('select');voiceSel.id = 'invite-voice';
    const modeSel = el('select');modeSel.id = 'invite-mode';modeSel.title = MODE_TITLE;
    for (const [v, t] of MODES) { const o = el('option', '', t);o.value = v;modeSel.append(o); }
    // Its name: a ready-made role's label unless the learner gives it one; a custom one's, with its emoji, is theirs.
    const nameIn = el('input', 'invite-name');nameIn.id = 'invite-name';nameIn.type = 'text';nameIn.maxLength = MAX_NAME;
    nameIn.autocomplete = 'off';
    let emoji = '';
    const picker = emojiPicker('✨', e => { emoji = e;remember(); });
    const pickEmoji = (e: string) => { emoji = e;picker.set(e); };
    const custom = el('div', 'invite-custom');
    // Its attitude, in words: a preset role's filled in (and changeable), a custom one's the learner's own.
    const styleIn = el('textarea', 'invite-style');styleIn.id = 'invite-style';styleIn.rows = 3;styleIn.maxLength = MAX_STYLE;
    // How much of its limit the style uses: the box stops at the limit, the count says so before.
    const styleCount = el('div', 'invite-count');
    const paintCount = () => { const n = styleIn.value.length;styleCount.textContent = `${n}/${MAX_STYLE}`;styleCount.classList.toggle('near', n > MAX_STYLE * .85); };
    styleIn.addEventListener('input', paintCount);
    const taken = el('div', 'invite-taken', 'That name is taken: a role, one of your own or someone in the session has it.');taken.hidden = true;
    const reset = el('button', 'invite-reset', 'Use the role’s defaults');reset.type = 'button';
    // One of the learner's own, deleted for good: asked for a second click.
    const del = el('button', 'invite-delete');del.type = 'button';del.id = 'invite-delete';
    const go = el('button', 'invite-go', 'Invite');go.type = 'button';
    // The participant being edited leaves the session, as with the × on its chip.
    const removeBtn = el('button', 'invite-remove', 'Remove');removeBtn.type = 'button';
    const full = el('div', 'invite-full', `The session is full (${MAX_PARTICIPANTS} participants).`);
    const status = el('div', 'invite-status');
    const actions = el('div', 'invite-actions');actions.append(reset, removeBtn, go);
    const details = el('div', 'invite-details');
    details.append(field('Character', charField.button), field('Voice', voiceSel), field('Delivery', modeSel));
    const emojiField = el('div', 'invite-field');emojiField.append(el('span', 'invite-label', 'Emoji'), picker.el);
    custom.append(field('Name', nameIn), taken, emojiField);
    const styleWrap = el('div', 'invite-style-wrap');styleWrap.append(styleIn, styleCount);
    const styleField = field('Style', styleWrap);styleField.classList.add('invite-style-field');
    const roleField = field('Role', roleSel);
    pop.append(head, roleField, summary, custom, styleField, details, del, actions, full, status);
    document.body.append(pop);

    let roles: Role[] = [];
    let filled = false;
    /** The learner's own participants, as last read from the store. */
    let saved: SavedParticipant[] = [];
    const store = createParticipantStore();
    /** A new custom participant not invited yet, kept while the page is open so closing the popup loses nothing. */
    let draft: (RoleConfig & {name: string; emoji: string}) | null = null;
    /** The participant being edited (its chip clicked), or null: inviting a new one. */
    let editing: Participant | null = null;
    /** The presenter's settings are open: its character, voice and delivery only (its manner is its character's). */
    let presenterEdit = false;
    /** What the popup opens from and is placed under: the Invite button, or the chip of the one being edited. */
    let anchorEl: HTMLElement = btn;
    /** The one of the learner's own that is picked (or being edited), or null: a role, or a new custom one. */
    const savedNow = () => saved.find(s => savedValue(s.id) === roleSel.value) ?? null;
    const role = () => roles.find(r => savedNow() ? r.custom : r.id === roleSel.value) ?? null;
    /** Whether the name in the field is someone else's: a role, another of the learner's own, or in the session. */
    const isTaken = () => {
        const mine = savedNow();
        return nameTaken(nameIn.value, [...otherRoles(role()?.id ?? '', roles), ...saved.filter(s => s.id !== mine?.id).map(s => ({label: s.name}))], editing?.id);
    };
    /** The name in the field as a ready-made role's preference: the number that tells two of them apart left out. */
    const nameToKeep = (r: Role) => {
        const name = nameIn.value.trim();
        return [roleName(r), r.label].find(n => name === freeName(n, editing?.id)) ?? name;
    };
    /** The fields that differ between a ready-made role and a custom one: the emoji, and what the name may be. */
    const paintNaming = (r: Role) => {
        custom.hidden = false;emojiField.hidden = !r.custom;
        nameIn.placeholder = r.custom ? 'e.g. Cat on the Keyboard' : r.label;
    };
    /** Keep one of the learner's own as the fields have it now. */
    const keep = (id: string, createdAt: number) => {
        const next: SavedParticipant = {id, createdAt, name: nameIn.value.trim(), emoji, ...config(), style: styleIn.value.trim()};
        saved = saved.some(s => s.id === id) ? saved.map(s => s.id === id ? next : s) : [...saved, next];
        void store.put(next);
    };
    const config = (): RoleConfig => ({character, voice: voiceSel.value, mode: modeSel.value as DeliveryMode, style: styleIn.value});
    const paintReset = () => { const r = role();reset.hidden = presenterEdit || !r || !!savedNow() || isDefault(r, r.custom ? config() : {...config(), name: nameToKeep(r)}); };
    /** The role's configuration (the learner's preferences for it, else its defaults) into the fields. */
    const showRole = () => {
        const r = role();
        if (!r) return;
        if (editing) { showParticipant(editing, r);return; }
        const mine = savedNow(), from = r.custom ? mine ?? draft : null;
        summary.textContent = mine ? 'Your own participant: changes to it are kept' : r.summary;
        paintNaming(r);
        nameIn.value = r.custom ? from?.name ?? '' : freeName(roleName(r));
        pickEmoji(from?.emoji || r.emoji);
        paintFull();paintDelete();
        const cfg = from ?? roleConfig(r);
        setCharacter(cfg.character);voiceSel.value = cfg.voice;modeSel.value = cfg.mode;styleIn.value = cfg.style;paintCount();
        styleIn.placeholder = r.custom ? 'How it behaves and when it jumps in: e.g. grumbles about units, blunt but fair; jumps in when a unit is skipped' : 'Its attitude, its manner, and when it jumps in';
        paintReset();
    };
    /** A participant being edited, as it is: its configuration, and (a custom one) its name and emoji. */
    const showParticipant = (p: Participant, r: Role) => {
        summary.textContent = r.summary;
        paintNaming(r);
        nameIn.value = p.name;pickEmoji(p.emoji || r.emoji);
        setCharacter(p.character);voiceSel.value = p.voice;modeSel.value = p.mode;styleIn.value = p.style ?? '';paintCount();
        styleIn.placeholder = r.custom ? 'How it behaves and when it jumps in: e.g. grumbles about units, blunt but fair; jumps in when a unit is skipped' : 'Its attitude, its manner, and when it jumps in';
        paintFull();paintReset();paintDelete();
    };
    /** A change to a field is the learner's preference for this role, remembered for the next time it is picked (not
     *  while editing one participant: it changes when saved). One of the learner's own keeps the change itself. */
    const remember = () => {
        const r = role(), mine = savedNow();
        if (r && !editing && !presenterEdit) {
            if (mine) { if (nameIn.value.trim() && !isTaken()) { keep(mine.id, mine.createdAt);paintOptions(); } }
            else if (!r.custom) saveRoleConfig(r, {...config(), name: isTaken() ? roleName(r) : nameToKeep(r)});
        }
        paintReset();
    };
    nameIn.addEventListener('change', remember);
    /** What the popup can invite: the roles, the learner's own, and a new custom one. Those of their own in the
     *  session already are marked, and can't be invited twice. */
    const paintOptions = () => {
        const was = roleSel.value;
        const option = (value: string, emoji: string, text: string) => { const o = el('option', '', `${emoji ? `${emoji} ` : ''}${text}`);o.value = value;return o; };
        const group = (label: string, options: HTMLElement[]) => { const g = el('optgroup');g.label = label;g.append(...options);return g; };
        const items = [group('Ready-made', roles.filter(r => !r.custom).map(r => option(r.id, r.emoji, r.label)))];
        const own = saved.map(s => {
            const here = nameTaken(s.name), o = option(savedValue(s.id), s.emoji, here ? `${s.name} (in session)` : s.name);
            o.disabled = here;
            return o;
        });
        items.push(group('Your own', [...own, ...roles.filter(r => r.custom).map(r => option(r.id, r.emoji, 'New custom participant…'))]));
        roleSel.replaceChildren(...items);
        const again = [...roleSel.options].find(o => o.value === was && !o.disabled);
        roleSel.value = (again ?? roleSel.options[0])?.value ?? '';
    };
    let armed = 0;
    const paintDelete = () => {
        window.clearTimeout(armed);armed = 0;
        removeBtn.hidden = !editing;
        if (editing) removeBtn.title = `Remove ${editing.name} from the session`;
        const mine = presenterEdit ? null : savedNow();
        del.hidden = !mine;del.classList.remove('armed');
        del.textContent = 'Delete from your own';
        del.title = editing ? 'It stays in this session, but won’t be offered again' : 'It won’t be offered again';
    };
    del.addEventListener('click', async () => {
        const mine = savedNow();
        if (!mine) return;
        if (!armed) {
            del.textContent = `Delete ${mine.name} for good?`;del.classList.add('armed');
            armed = window.setTimeout(paintDelete, 4000);
            return;
        }
        window.clearTimeout(armed);armed = 0;
        try { await store.delete(mine.id); } catch { paintDelete();status.textContent = `Couldn’t delete ${mine.name}. Try again.`;return; }
        saved = saved.filter(s => s.id !== mine.id);
        paintOptions();
        // Being edited, it stays in the session with what the fields say; otherwise the list starts over.
        if (editing) { roleSel.value = editing.role;paintDelete();paintReset(); } else { showRole();roleSel.focus(); }
        place();
    });
    // The form's height changes with the role: placed again, so one opened above the status bar stays on screen.
    roleSel.addEventListener('change', () => { showRole();place();if (role()?.custom) nameIn.focus(); });
    voiceSel.addEventListener('change', remember);
    styleIn.addEventListener('change', remember);
    modeSel.addEventListener('change', remember);
    reset.addEventListener('click', () => {
        const r = role();
        if (!r) return;
        setCharacter(r.character);voiceSel.value = r.voice;modeSel.value = r.mode;styleIn.value = r.style ?? '';paintCount();
        if (!r.custom) { nameIn.value = freeName(r.label, editing?.id);paintFull(); }
        remember();
    });

    const fill = async () => {
        if (filled) { saved = await store.list();paintOptions();return true; }
        status.textContent = 'Loading roles…';
        try { roles = await loadRoles(); } catch { status.textContent = 'Couldn’t load the roles. Try again.';return false; }
        status.textContent = '';
        saved = await store.list();
        const own = roles.find(r => r.custom), old = own && takeOldCustom(own);
        if (old && !saved.some(s => s.name === old.name)) {
            const moved: SavedParticipant = {...old, id: newSavedId(), createdAt: Date.now()};
            saved = [...saved, moved];
            void store.put(moved);
        }
        paintOptions();
        const lib = window.GeminiVoiceCharacterSelector;
        if (lib) lib.setupVoiceSelect(voiceSel, {includeSystem: false, defaultValue: 'Charon'});
        filled = roles.length > 0;
        return filled;
    };

    const place = () => {
        const r = anchorEl.getBoundingClientRect(), width = pop.offsetWidth || 280, height = pop.offsetHeight || 0;
        // Under its anchor, or above it when there is no room below (a chip in the status bar).
        const below = r.bottom + 6;
        pop.style.top = `${Math.round(below + height > innerHeight - 8 ? Math.max(8, r.top - 6 - height) : below)}px`;
        pop.style.left = `${Math.round(Math.max(8, Math.min(r.right - width, innerWidth - width - 8)))}px`;
    };
    /** Invite is off when the session is full, or a custom participant has no name yet. */
    const paintFull = () => {
        const isFull = !editing && !presenterEdit && participants().length >= MAX_PARTICIPANTS;
        const custom = !presenterEdit && !!role()?.custom, clash = !presenterEdit && isTaken();
        taken.hidden = !clash;nameIn.setAttribute('aria-invalid', String(clash));
        full.hidden = !isFull;go.disabled = isFull || clash || (custom && !nameIn.value.trim());
    };
    nameIn.addEventListener('input', () => { const was = taken.hidden;paintFull();if (taken.hidden !== was) place(); });
    nameIn.addEventListener('keydown', e => { if (e.key === 'Enter' && !go.disabled) { e.preventDefault();go.click(); } });
    /** Open the popup: to invite someone (no `p`), or to change `p`, invited already (its role fixed). */
    const open = async (p: Participant | null = null, from: HTMLElement = btn) => {
        editing = p;anchorEl = from;presenterEdit = false;
        for (const f of [roleField, summary, styleField]) f.hidden = false;
        head.textContent = p ? `${p.emoji ? `${p.emoji} ` : ''}${p.name}: settings` : 'Invite to the presentation';
        go.textContent = p ? 'Save' : 'Invite';
        pop.setAttribute('aria-label', p ? `Change ${p.name}` : 'Invite a participant');
        roleSel.disabled = !!p;roleSel.title = p ? 'The role stays: remove and invite again for another' : '';
        pop.classList.toggle('editing', !!p);
        pop.hidden = false;expanded(p ? null : from);
        paintFull();paintDelete();place();
        if (await fill()) {
            if (editing !== p || pop.hidden) return;
            if (p) roleSel.value = saved.some(s => s.id === p.saved) ? savedValue(p.saved!) : p.role;
            showRole();place();(role()?.custom ? nameIn : p ? styleIn : roleSel).focus();
        }
    };
    /** Open the presenter's settings: the chat's own character, voice and delivery, set from here too, and an
     *  optional style on top of its character. */
    const openPresenter = async (from: HTMLElement) => {
        editing = null;presenterEdit = true;anchorEl = from;
        head.textContent = '🎙 Presenter: settings';go.textContent = 'Save';
        pop.setAttribute('aria-label', 'Change the presenter');pop.classList.add('editing');
        for (const f of [roleField, summary, custom]) f.hidden = true;
        styleField.hidden = false;
        pop.hidden = false;expanded(null);paintDelete();
        if (!await fill()) return;
        const v = window.algebenchPresenterVoice?.get();
        if (v) { setCharacter(v.character);voiceSel.value = v.voice;modeSel.value = v.mode;styleIn.value = v.style ?? '';paintCount(); }
        // Optional: without it, its character alone sets its manner.
        styleIn.placeholder = 'Optional, on top of its character: e.g. feels a bit grumpy today';
        paintFull();paintReset();place();charField.button.focus();
    };
    const close = () => {
        if (pop.hidden) return;
        // A new custom one, half made: there when the popup is opened again.
        if (!editing && !presenterEdit && role()?.custom && !savedNow()) draft = {...config(), name: nameIn.value, emoji};
        picker.close();charField.close();paintDelete();pop.hidden = true;editing = null;presenterEdit = false;expanded(null);
    };
    /** It leaves the session, from its chip's × or from its settings. */
    const removeFromSession = (id: string) => { if (editing?.id === id) close();remove(id);playChime('leave'); };
    removeBtn.addEventListener('click', () => { if (editing) { removeFromSession(editing.id);stripBtn.focus(); } });
    const inviters = [btn, stripBtn];
    /** Which of the two Invite buttons has the popup open, or none. */
    const expanded = (by: HTMLElement | null) => { for (const b of inviters) b.setAttribute('aria-expanded', String(b === by)); };
    for (const b of inviters) b.addEventListener('click', () => { if (pop.hidden || editing || presenterEdit || anchorEl !== b) void open(null, b);else close(); });
    go.addEventListener('click', () => {
        if (presenterEdit) {
            const from = anchorEl;
            window.algebenchPresenterVoice?.set(config());
            close();from.focus();
            return;
        }
        const r = role();
        if (!r) return;
        const mine = savedNow(), savedId = mine?.id ?? newSavedId();
        // A ready-made one left without a name goes by its role's.
        const who = r.custom ? {name: nameIn.value.trim(), emoji, saved: savedId} : {name: nameIn.value.trim() || freeName(r.label, editing?.id), emoji: ''};
        if (!who.name || isTaken()) { nameIn.focus();return; }
        if (editing) {
            const from = anchorEl, id = editing.id;
            if (update(id, config(), who, roles)) { if (mine) keep(mine.id, mine.createdAt);close();(strip.querySelector<HTMLElement>(`[data-speaker="${CSS.escape(id)}"] .participant-name`) ?? from).focus(); }
            else paintFull();
            return;
        }
        const from = anchorEl, joined = invite(r, config(), who);
        if (joined && r.custom) {
            keep(savedId, mine?.createdAt ?? Date.now());
            if (!mine) { nameIn.value = '';roleSel.selectedIndex = 0; }
        }
        if (joined) { close();if (r.custom && !mine) draft = null;from.focus();playChime('join');void greet(joined); } else paintFull();
    });
    // The character palette lives outside the popup (on the body, never clipped): a click in it is a click in the popup.
    const inside = (t: Node) => pop.contains(t) || inviters.some(b => b.contains(t)) || anchorEl.contains(t) || charField.palette.contains(t) || charField.backdrop.contains(t);
    document.addEventListener('pointerdown', e => { if (!pop.hidden && !inside(e.target as Node)) close(); }, true);
    // Escape closes it wherever the focus is (it may have stayed on the chip that opened it, or on the page). The
    // character palette or the emoji panel, open over it, takes Escape first and closes alone.
    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape' || pop.hidden || e.defaultPrevented) return;
        if (!charField.palette.hidden || pop.querySelector('.emoji-panel:not([hidden])')) return;
        e.stopPropagation();const from = anchorEl;close();from.focus();
    }, true);
    window.addEventListener('resize', () => { if (!pop.hidden) place(); });

    // ── The session strip: who is in the presentation, in the status bar's free middle (seen from any panel) ──
    const strip = el('div', 'participants-strip');
    strip.id = 'participants-strip';strip.setAttribute('aria-label', 'In this presentation');
    const bar = document.getElementById('status-bar');
    if (bar) {
        // At the right end: the scene and step indicator, then the Knowledge Graph and the version. The strip takes the
        // room left of them.
        const where = document.getElementById('debug-status-text'), kg = document.getElementById('kg-status');
        if (where && kg) bar.insertBefore(where, kg);
        bar.insertBefore(strip, where ?? kg);
        // Its last item, but outside it: a full strip is cut off at its end, and this must stay in reach.
        strip.after(stripBtn);
    } else toolbar.after(strip);
    /** The role of one the learner named otherwise, for its tooltip (known once the roles are loaded). */
    const roleNote = (p: Participant) => { const r = roles.find(x => x.id === p.role);return r && !r.custom && r.label !== p.name ? ` (${r.label})` : ''; };
    const chip = (name: string, meta: string, id: string, hue: number | null) => {
        const c = el('span', 'participant-chip');c.dataset.speaker = id;
        if (hue !== null) c.style.setProperty('--speaker-hue', String(hue));else c.classList.add('presenter');
        // The dot is the stop button while its speaker talks: clicked, the speech (and what it is part of) ends.
        const dot = el('span', 'participant-dot');
        dot.addEventListener('click', e => {
            if (!c.classList.contains('speaking')) return;
            e.stopPropagation();window.algebenchStopSpeech?.();
        });
        c.append(dot, el('span', 'participant-name', name));
        c.title = meta;
        return c;
    };
    const paint = () => {
        const ps = participants();
        // In the status bar it is always there, the presenter at least: it shows who is speaking, whatever speaks.
        strip.hidden = !ps.length && !bar;
        btn.classList.toggle('active', ps.length > 0);
        btn.querySelector('span')!.textContent = ps.length ? `Invite · ${ps.length}` : 'Invite';
        if (!ps.length && !bar) { strip.replaceChildren();return; }
        strip.classList.toggle('solo', soloOn());
        const presenterName = characterLabel(localStorage.getItem('algebenchTtsCharacter') ?? '') || 'Presenter';
        // The presenter muted: the first unmuted participant presents in its place (otherwise text only).
        const off = presenterMuted(), standIn = lead();
        const presenter = chip('🎙 Presenter', `The presenter: ${presenterName}, the chat’s own character and voice`, 'presenter', null);
        presenter.append(muteButton('the presenter', off, off ? 'restore its voice for upcoming lines'
            : 'silence it now. The first unmuted participant can present upcoming lines', () => setPresenterMuted(!off)));
        presenter.classList.toggle('muted', off);
        // Its name opens its settings: the chat's character, voice and delivery (its manner is its character's).
        const pName = presenter.querySelector<HTMLElement>('.participant-name')!;
        pName.classList.add('editable');pName.tabIndex = 0;pName.setAttribute('role', 'button');
        pName.title = 'Change the presenter’s character, voice, delivery and style';pName.setAttribute('aria-label', pName.title);
        const editPresenter = () => { if (presenterEdit && !pop.hidden) close();else void openPresenter(presenter); };
        pName.addEventListener('click', editPresenter);
        pName.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault();editPresenter(); } });
        if (off) presenter.title += standIn ? ` · muted: ${standIn.name} presents` : ' · muted · text only';
        const items: HTMLElement[] = [el('span', 'participants-label', 'In session'), presenter];
        for (const p of ps) {
            const c = chip(`${p.emoji ? `${p.emoji} ` : ''}${p.name}`, `${p.name}${roleNote(p)}: ${characterLabel(p.character)} · ${p.voice} · ${modeLabel(p.mode)}`, p.id, p.hue);
            // Muted: kept in the session, left out of the next dialogs; what it said already still plays back.
            const m = muteButton(p.name, !!p.muted, p.muted ? 'it takes part in the next dialogs again' : 'left out of the next dialogs, kept in the session', () => setMuted(p.id, !p.muted));
            c.classList.toggle('muted', !!p.muted);
            if (p.muted) c.title += ' · muted';
            // Standing in for the muted presenter: it says the presenter's lines, in its own voice.
            if (p.id === standIn?.id) {
                c.classList.add('leading');
                c.querySelector('.participant-name')!.prepend(el('span', 'participant-lead', '🎙'));
                c.title += ' · presenting in place of the muted presenter';
            }
            // Its name opens its settings: character, voice, delivery, attitude (a custom one's name and emoji too).
            const name = c.querySelector<HTMLElement>('.participant-name')!;
            name.classList.add('editable');name.tabIndex = 0;name.setAttribute('role', 'button');
            name.title = `Change ${p.name}’s settings`;name.setAttribute('aria-label', name.title);
            const edit = () => { if (editing?.id === p.id && !pop.hidden) close();else void open(p, c); };
            name.addEventListener('click', edit);
            name.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault();edit(); } });
            const x = el('button', 'participant-remove', '×');x.type = 'button';
            x.title = `Remove ${p.name} from the presentation`;x.setAttribute('aria-label', x.title);
            x.addEventListener('click', () => removeFromSession(p.id));
            c.append(m, x);
            items.push(c);
        }
        strip.replaceChildren(...items);
        lightSpeaker(speakingNow());
    };
    /** A chip's mute button: muting only changes what is generated next; what was said plays back as it was. */
    const muteButton = (who: string, muted: boolean, then: string, toggle: () => void) => {
        const m = el('button', 'participant-mute');m.type = 'button';
        m.setAttribute('aria-pressed', String(muted));
        m.innerHTML = muted ? MUTED_ICON : SPEAKER_ICON;
        m.title = `${muted ? 'Unmute' : 'Mute'} ${who}: ${then}`;
        m.setAttribute('aria-label', m.title);
        m.addEventListener('click', toggle);
        // Everyone is muted in solo; their own mute is theirs again after it.
        if (soloOn()) { m.disabled = true;m.title = `Solo is on: ${who} is off until it ends`; }
        return m;
    };
    const lightSpeaker = (id: string | null) => {
        for (const c of strip.querySelectorAll<HTMLElement>('.participant-chip')) {
            const on = !!id && c.dataset.speaker === id;
            c.classList.toggle('speaking', on);
            const dot = c.querySelector<HTMLElement>('.participant-dot');
            if (!dot) continue;
            dot.title = on ? 'Stop speaking' : '';
            dot.setAttribute('role', on ? 'button' : 'presentation');
            dot.setAttribute('aria-label', on ? 'Stop speaking' : '');
        }
    };
    window.addEventListener('algebench:participants', paint);
    // The presenter's character changed (here or in the chat's controls): its chip says so.
    window.addEventListener('algebench:presenter', paint);
    window.addEventListener('algebench:speaker', e => lightSpeaker((e as CustomEvent<{id: string | null}>).detail.id));
    // And kept in step with it: a chip repainted or missed between two changes is lit again within a moment, so the
    // strip shows whoever is sounding wherever the speech comes from (the chat, Type along, a walk-through).
    window.setInterval(() => lightSpeaker(speakingNow()), 300);
    paint();
}

