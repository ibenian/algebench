// Invited participants (participants.ts): role preferences over defaults, the session's participants, who says a
// step. Browser storage and window events are stubbed.
import test from 'node:test';
import assert from 'node:assert/strict';

class MemoryStorage {
    private m = new Map<string, string>();
    getItem(k: string) { return this.m.get(k) ?? null; }
    setItem(k: string, v: string) { this.m.set(k, String(v)); }
    removeItem(k: string) { this.m.delete(k); }
    clear() { this.m.clear(); }
}
const g = globalThis as unknown as Record<string, unknown>;
const events: string[] = [];
const target = new EventTarget();
g.window ??= globalThis;
g.localStorage = new MemoryStorage();
g.sessionStorage = new MemoryStorage();
(g.window as {dispatchEvent: (e: Event) => boolean}).dispatchEvent = (e: Event) => { events.push(e.type);return target.dispatchEvent(e); };

const P = await import('./participants.ts');

const skeptic: import('./participants.ts').Role = {id: 'skeptic', label: 'Skeptic', summary: '', character: 'skeptic', voice: 'Orus', mode: 'read', emoji: '🤨', style: 'Doubtful.'};
const student: import('./participants.ts').Role = {id: 'curious_student', label: 'Curious Student', summary: '', character: 'giggly', voice: 'Leda', mode: 'perform', emoji: '🙋', style: ''};

test('a role starts from its defaults, and what the learner changes is remembered for it alone', () => {
    assert.deepEqual(P.roleConfig(skeptic), {character: 'skeptic', voice: 'Orus', mode: 'read', style: 'Doubtful.'});
    P.saveRoleConfig(skeptic, {character: 'junior', voice: 'Orus', mode: 'silent', style: 'Gentle.'});
    assert.deepEqual(P.roleConfig(skeptic), {character: 'junior', voice: 'Orus', mode: 'silent', style: 'Gentle.'});
    assert.deepEqual(P.roleConfig(student), {character: 'giggly', voice: 'Leda', mode: 'perform', style: ''});
    // Only the difference is kept: the voice left as the default follows the default.
    assert.deepEqual(JSON.parse(localStorage.getItem('algebench-participant-prefs')!), {skeptic: {character: 'junior', mode: 'silent', style: 'Gentle.'}});
    assert.equal(P.isDefault(skeptic, P.roleConfig(skeptic)), false);
    // Set back to the defaults: forgotten.
    P.saveRoleConfig(skeptic, {character: 'skeptic', voice: 'Orus', mode: 'read', style: ' Doubtful. '});
    assert.deepEqual(JSON.parse(localStorage.getItem('algebench-participant-prefs')!), {});
});

test('participants join with their own id, name and colour, and leave', () => {
    events.length = 0;
    const a = P.invite(skeptic, P.roleConfig(skeptic))!;
    const b = P.invite(skeptic, {character: 'junior', voice: 'Leda', mode: 'perform'})!;
    assert.equal(a.id, 'skeptic');
    assert.equal(b.id, 'skeptic-2');
    assert.equal(b.name, 'Skeptic 2');
    assert.notEqual(a.hue, b.hue);
    // Each carries its attitude to the expert: the role's, unless the learner gave another.
    assert.deepEqual(P.forExpert(), [{id: 'skeptic', role: 'skeptic', name: 'Skeptic', style: 'Doubtful.'}, {id: 'skeptic-2', role: 'skeptic', name: 'Skeptic 2'}]);
    assert.ok(events.includes('algebench:participants'));
    // Kept for the tab's session.
    assert.equal(JSON.parse(sessionStorage.getItem('algebench-participants')!).length, 2);
    P.remove('skeptic-2');
    assert.deepEqual(P.participants().map(p => p.id), ['skeptic']);
});

test('the session takes a few participants at most', () => {
    while (P.participants().length < P.MAX_PARTICIPANTS) assert.ok(P.invite(student, P.roleConfig(student)));
    assert.equal(P.invite(student, P.roleConfig(student)), null);
    for (const p of P.participants()) P.remove(p.id);
    assert.deepEqual(P.participants(), []);
});

test('a step is said by its speaker as cast when the presentation was asked, else by the presenter', () => {
    const p = P.invite(student, {character: 'junior', voice: 'Leda', mode: 'silent'})!;
    const cast = P.participants();
    assert.equal(P.speakerOf('', cast), null);
    assert.equal(P.speakerOf('presenter', cast), null);
    assert.equal(P.speakerOf(p.id, cast)?.character, 'junior');
    assert.deepEqual(P.voiceOf(P.speakerOf(p.id, cast)), {character: 'junior', voice: 'Leda', mode: 'silent', speaker: p.id});
    assert.equal(P.voiceOf(null), null);
    // Removed while it plays: it still says its lines, as it was.
    P.remove(p.id);
    assert.equal(P.speakerOf(p.id), null);
    assert.equal(P.speakerOf(p.id, cast)?.name, 'Curious Student');
    assert.equal(P.attributed('Why?', P.speakerOf(p.id, cast)), 'Curious Student: Why?');
    assert.equal(P.attributed('Because.', null), 'Because.');
});

test('who is speaking is announced once per change', () => {
    events.length = 0;
    P.setSpeaking('presenter');P.setSpeaking('presenter');P.setSpeaking(null);
    assert.deepEqual(events.filter(e => e === 'algebench:speaker').length, 2);
    assert.equal(P.speakingNow(), null);
});

test('a muted participant stays in the session but is left out of what is generated next', () => {
    for (const p of P.participants()) P.remove(p.id);
    const a = P.invite(skeptic, P.roleConfig(skeptic))!;
    const b = P.invite(student, P.roleConfig(student))!;
    P.setMuted(a.id, true);
    assert.deepEqual(P.participants().map(p => [p.id, !!p.muted]), [[a.id, true], [b.id, false]]);
    assert.deepEqual(P.forExpert().map(p => p.id), [b.id]);
    // Its lines already said still play in its voice: the cast keeps it.
    assert.equal(P.voiceOf(P.speakerOf(a.id, P.participants()))?.voice, 'Orus');
    P.setMuted(a.id, false);
    assert.deepEqual(P.forExpert().map(p => p.id), [a.id, b.id]);
    for (const p of P.participants()) P.remove(p.id);
});

test('the presenter muted, the first unmuted participant presents in its place', () => {
    for (const p of P.participants()) P.remove(p.id);
    assert.equal(P.lead(), null, 'nobody muted: the presenter presents');
    const a = P.invite(skeptic, P.roleConfig(skeptic))!;
    const b = P.invite(student, P.roleConfig(student))!;
    P.setPresenterMuted(true);
    assert.equal(P.presenterMuted(), true);
    assert.equal(sessionStorage.getItem('algebench-presenter-muted'), 'true');
    assert.equal(P.lead()?.id, a.id);
    assert.equal(P.liveContext().roster?.find(p => p.presenting)?.name, a.name);
    assert.equal(P.liveContext().roster?.find(p => p.id === 'presenter')?.muted, true);
    // The lead says the presenter's lines, so the expert writes no separate lines for it.
    assert.deepEqual(P.forExpert().map(p => p.id), [b.id]);
    // A dialog's presenter lines become the lead's; a participant's stay its own.
    const cast = P.participants();
    assert.deepEqual(P.withLead([{say: 'x', speaker: ''}, {say: 'y', speaker: b.id}, {say: 'z'}], cast).map(s => s.speaker), [a.id, b.id, a.id]);
    // The first one muted: the next unmuted one leads.
    P.setMuted(a.id, true);
    assert.equal(P.lead()?.id, b.id);
    assert.deepEqual(P.forExpert(), []);
    // With no stand-in the presenter still supplies text, without audio.
    assert.equal(P.presenterSpeechMuted(), true);
    assert.equal(P.presenterSpeechMuted('presenter'), true);
    assert.equal(P.presenterSpeechMuted('guest'), false);
    P.setMuted(b.id, true);
    assert.equal(P.lead(), null);
    assert.deepEqual(P.withLead([{say: 'x', speaker: ''}]).map(s => s.speaker), ['']);
    P.setPresenterMuted(false);
    assert.equal(P.presenterSpeechMuted(), false);
    P.setMuted(a.id, false);
    assert.equal(P.lead(), null);
    assert.deepEqual(P.forExpert().map(p => p.id), [a.id]);
    for (const p of P.participants()) P.remove(p.id);
});

test('a custom participant goes by the name and emoji the learner gave it, and its record goes with it', () => {
    for (const p of P.participants()) P.remove(p.id);
    const custom: import('./participants.ts').Role = {id: 'custom', label: 'Custom', summary: '', character: 'curious', voice: 'Puck', mode: 'read', emoji: '✨', style: '', custom: true};
    assert.equal(P.invite(custom, P.roleConfig(custom), {name: '  ', emoji: '🦉'}), null, 'no name, no participant');
    const a = P.invite(custom, P.roleConfig(custom), {name: 'Devil’s Advocate', emoji: '🦉'})!;
    assert.deepEqual([a.id, a.name, a.emoji, a.role], ['devils_advocate', 'Devil’s Advocate', '🦉', 'custom']);
    assert.equal(a.style, '', 'no attitude given: none');
    // A name someone has already (whatever the case), or a role's, is not taken again.
    assert.equal(P.invite(custom, P.roleConfig(custom), {name: 'devil’s  advocate', emoji: ''}), null);
    assert.ok(P.nameTaken('skeptic', [skeptic]) && P.nameTaken(' Presenter ') && !P.nameTaken('Grandma', [skeptic]));
    // An id made from a name clashing with another's gets a number; the name stays as given.
    const b = P.invite(custom, {...P.roleConfig(custom), style: '  Argues the other side.  '}, {name: 'Devils Advocate', emoji: ''})!;
    assert.deepEqual([b.id, b.name, b.emoji, b.style], ['devils_advocate-2', 'Devils Advocate', '✨', 'Argues the other side.']);
    assert.equal(P.forExpert().find(p => p.id === b.id)?.style, 'Argues the other side.');
    assert.equal(P.idFromName('Tutor'), 'custom', "the presenter's names are not a participant's");
    assert.equal(P.idFromName('3 Wise Owls!'), 'wise_owls');
    assert.equal(P.idFromName('Öğretmen'), 'ogretmen');
    // Kept in the session like any participant.
    assert.ok(JSON.parse(sessionStorage.getItem('algebench-participants')!).some((p: {id: string}) => p.id === 'devils_advocate'));
    const c = P.invite(custom, P.roleConfig(custom), {name: 'Grandma', emoji: '👵', saved: 'own-1'})!;
    assert.equal(c.saved, 'own-1');
    assert.equal(P.update(c.id, P.roleConfig(custom), {name: 'Nana', emoji: '👵'})?.saved, 'own-1', 'renamed, still that one');
    assert.equal(a.saved, undefined);
    for (const p of P.participants()) P.remove(p.id);
});

test('a ready-made role goes by its label until the learner names it', () => {
    for (const p of P.participants()) P.remove(p.id);
    assert.equal(P.roleName(skeptic), 'Skeptic');
    const a = P.invite(skeptic, P.roleConfig(skeptic), {name: 'Ada', emoji: ''})!;
    // Named, it is still the Skeptic to the expert, and keeps the role's emoji and id.
    assert.deepEqual([a.id, a.role, a.name, a.emoji, a.saved], ['skeptic', 'skeptic', 'Ada', '🤨', undefined]);
    assert.deepEqual(P.forExpert()[0], {id: 'skeptic', role: 'skeptic', name: 'Ada', style: 'Doubtful.'});
    assert.equal(P.invite(student, P.roleConfig(student), {name: 'ada', emoji: ''}), null, 'a name is one participant’s');
    // It may go by its own role's label, not by another's.
    assert.equal(P.update(a.id, P.roleConfig(skeptic), {name: 'Curious Student', emoji: ''}, [skeptic, student]), null);
    assert.equal(P.update(a.id, P.roleConfig(skeptic), {name: 'Skeptic', emoji: ''}, [skeptic, student])?.name, 'Skeptic');
    // The learner's name for a role is remembered with its other preferences, and numbered when in the session.
    P.saveRoleConfig(skeptic, {...P.roleConfig(skeptic), name: ' Ada '});
    P.saveRoleConfig(skeptic, {...P.roleConfig(skeptic), voice: 'Leda'});
    assert.equal(P.roleName(skeptic), 'Ada', 'another change leaves the name');
    assert.equal(P.invite(skeptic, P.roleConfig(skeptic))?.name, 'Ada');
    assert.equal(P.invite(skeptic, P.roleConfig(skeptic))?.name, 'Ada 2');
    assert.equal(P.isDefault(skeptic, {...skeptic, name: 'Ada'}), false);
    P.saveRoleConfig(skeptic, {...skeptic, name: ''});
    assert.equal(P.roleName(skeptic), 'Skeptic', 'no name: its label again');
    for (const p of P.participants()) P.remove(p.id);
});

test('the custom participant remembered in the old place is moved once', () => {
    const custom: import('./participants.ts').Role = {id: 'custom', label: 'Custom', summary: '', character: 'curious', voice: 'Puck', mode: 'read', emoji: '✨', style: '', custom: true};
    localStorage.setItem('algebench-custom-participant', JSON.stringify({name: ' Grandma ', emoji: '👵'}));
    P.saveRoleConfig(custom, {character: 'curious', voice: 'Leda', mode: 'read', style: 'Plain words.'});
    assert.deepEqual(P.takeOldCustom(custom), {name: 'Grandma', emoji: '👵', character: 'curious', voice: 'Leda', mode: 'read', style: 'Plain words.'});
    assert.equal(P.takeOldCustom(custom), null);
    assert.equal(P.roleConfig(custom).voice, 'Puck', 'a new custom one starts from the defaults');
});

test('an invited participant can be reconfigured; it keeps its id, role and colour', () => {
    for (const p of P.participants()) P.remove(p.id);
    const custom: import('./participants.ts').Role = {id: 'custom', label: 'Custom', summary: '', character: 'curious', voice: 'Puck', mode: 'read', emoji: '✨', style: '', custom: true};
    const a = P.invite(skeptic, P.roleConfig(skeptic))!;
    const c = P.invite(custom, P.roleConfig(custom), {name: 'Grandma', emoji: '👵'})!;
    const a2 = P.update(a.id, {character: 'junior', voice: 'Leda', mode: 'perform', style: ' Gentler. '})!;
    assert.deepEqual([a2.id, a2.role, a2.hue, a2.name, a2.character, a2.voice, a2.mode, a2.style], [a.id, 'skeptic', a.hue, 'Skeptic', 'junior', 'Leda', 'perform', 'Gentler.']);
    assert.equal(P.forExpert().find(p => p.id === a.id)?.style, 'Gentler.');
    // A custom one may be renamed, but not to a name taken; keeping its own name is fine.
    assert.equal(P.update(c.id, P.roleConfig(custom), {name: 'skeptic', emoji: '👵'}, [skeptic, custom]), null);
    assert.equal(P.update(c.id, P.roleConfig(custom), {name: 'Grandma', emoji: '🦉'}, [skeptic, custom])?.emoji, '🦉');
    assert.equal(P.update(c.id, P.roleConfig(custom), {name: 'Nana', emoji: ''}, [skeptic, custom])?.name, 'Nana');
    assert.equal(P.participants().find(p => p.id === c.id)?.id, 'grandma', 'its id stays: what it said is still its own');
    assert.equal(P.update('nobody', P.roleConfig(skeptic)), null);
    // Kept in the session.
    assert.equal(JSON.parse(sessionStorage.getItem('algebench-participants')!).find((p: {id: string}) => p.id === a.id).voice, 'Leda');
    for (const p of P.participants()) P.remove(p.id);
});

test("the presenter's style is optional, and set aside while someone stands in for it", () => {
    for (const p of P.participants()) P.remove(p.id);
    assert.equal(P.presenterStyle(), '');
    P.setPresenterStyle('  feels a bit grumpy today ');
    assert.equal(P.presenterStyle(), 'feels a bit grumpy today');
    assert.equal(P.presenterStyleNow(), 'feels a bit grumpy today');
    const a = P.invite(skeptic, P.roleConfig(skeptic))!;
    P.setPresenterMuted(true);
    assert.equal(P.presenterStyleNow(), '', 'the lead speaks in its own style');
    assert.equal(P.voiceOf(P.lead())?.style, 'Doubtful.', "the lead's voice carries its style to TTS");
    P.setPresenterMuted(false);
    P.setPresenterStyle('x'.repeat(500));
    assert.equal(P.presenterStyle().length, P.MAX_STYLE);
    P.setPresenterStyle('');
    assert.equal(P.presenterStyle(), '');
    P.remove(a.id);
});


test('live voice name follows the connection and is never cast in a scripted dialog', () => {
    const cast = P.forExpert();
    P.setLiveVoiceName('Kore');
    assert.equal(P.liveContext().live_voice, 'Kore');
    assert.deepEqual(P.liveContext().roster, P.voiceRoster());
    assert.deepEqual(P.forExpert(), cast);
    assert.deepEqual(P.voiceRoster().map(p => p.name), ['Presenter', ...P.participants().map(p => p.name)]);
    P.setLiveVoiceName('Puck');
    assert.equal(P.liveVoiceName(), 'Natural');
    P.setLiveVoiceName('');
    assert.equal(P.liveContext().live_voice, undefined);
});

test('voice status reads current guests and distinguishes microphone mute from playback', () => {
    for (const p of P.participants()) P.remove(p.id);
    const state = { waiting: false, muted: true, asleep: false, speaking: true };
    P.setLiveVoiceName('Kore');
    assert.equal(P.voiceStatus(state).speaking_now, 'Natural');
    assert.equal(P.voiceStatus(state).live?.microphone_muted, true);
    const guest = P.invite(skeptic, P.roleConfig(skeptic))!;
    P.setSpeaking(guest.id);
    const waiting = P.voiceStatus({...state, waiting: true});
    assert.equal(waiting.live?.status, 'waiting');
    assert.equal(waiting.speaking_now, guest.name);
    P.setSpeaking(null);
    P.setMuted(guest.id, true);
    assert.equal(P.voiceStatus(state).others.find(p => p.id === guest.id)?.status, 'muted');
    P.remove(guest.id);
    assert.equal(P.voiceStatus(state).others.length, 1);
    P.setLiveVoiceName('');
    assert.equal(P.voiceStatus(state).live, null);
});

test('handoffs contain only the visible name and question', async () => {
    const { addressedMessage } = await import('./live-voice/chat-target.js');
    const guest = P.invite(skeptic, P.roleConfig(skeptic))!;
    assert.equal(addressedMessage(undefined, 'Normal chat'), null);
    assert.equal(addressedMessage('', 'Normal chat'), null);
    const expected = guest.name + ', What do you think?';
    assert.equal(addressedMessage(guest.name, 'What do you think?')?.text, expected);
    assert.equal(addressedMessage(undefined, expected)?.text, expected);
    assert.equal(addressedMessage(guest.name, expected)?.text, expected);
    P.setMuted(guest.id, true);
    assert.throws(() => addressedMessage(guest.name, 'Hi'), /muted/);
    P.remove(guest.id);
    assert.throws(() => addressedMessage(guest.name, 'Hi'), /clarify.*Presenter/);
});

test('character is the display name while the selected voice stays available for audio', () => {
    P.setLiveVoiceName('Kore', 'Southern Cowboy');
    const status = P.voiceStatus({waiting:false, muted:false, asleep:false, speaking:true});
    assert.equal(status.your_name, 'Southern Cowboy');
    assert.equal(status.live?.voice, 'Kore');
    assert.equal(status.speaking_now, 'Southern Cowboy');
    P.setLiveVoiceName('Fola');
    assert.equal(P.liveVoiceName(), 'Natural');
    assert.equal(P.liveContext().live_character, 'Natural');
    P.setLiveVoiceName('');
});

test('solo: the live voice alone, and everyone as they were afterwards', async () => {
    const { addressedMessage } = await import('./live-voice/chat-target.js');
    for (const p of P.participants()) P.remove(p.id);
    const a = P.invite(skeptic, P.roleConfig(skeptic))!, b = P.invite(student, P.roleConfig(student))!;
    P.setMuted(b.id, true);
    P.setLiveVoiceName('Puck', 'Natural');
    P.setSolo(true);
    assert.deepEqual(P.forExpert(), []);
    assert.ok(P.voiceRoster().every(p => p.muted));
    assert.equal(P.lead(), null);
    assert.ok(P.presenterSpeechMuted());
    assert.ok(P.presenterSpeechMuted(a.id));
    // The learner's words read out for them, and an animation's steps, are the live voice's.
    assert.equal(P.presenterSpeechMuted('live'), false);
    P.setLiveSoundOff(true);
    assert.equal(P.presenterSpeechMuted('live'), true, 'its sound turned off, what the app reads in its voice is too');
    P.setLiveSoundOff(false);
    assert.equal(P.soloVoice()?.voice, 'Puck');
    assert.throws(() => addressedMessage('Presenter', 'Hello'), /muted/);
    // Someone who joins meanwhile, or a reload, keeps their own mute only.
    assert.deepEqual(JSON.parse(sessionStorage.getItem('algebench-participants')!).map((p: {muted?: boolean}) => !!p.muted), [false, true]);
    P.setSolo(false);
    assert.deepEqual(P.participants().map(p => !!p.muted), [false, true]);
    assert.equal(P.presenterMuted(), false);
    assert.equal(P.soloVoice(), null);
    P.setLiveVoiceName('');
    for (const p of P.participants()) P.remove(p.id);
});
