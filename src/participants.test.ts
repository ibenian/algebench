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

const skeptic: import('./participants.ts').Role = {id: 'skeptic', label: 'Skeptic', summary: '', character: 'skeptic', voice: 'Orus', mode: 'read', emoji: '🤨'};
const student: import('./participants.ts').Role = {id: 'curious_student', label: 'Curious Student', summary: '', character: 'giggly', voice: 'Leda', mode: 'perform', emoji: '🙋'};

test('a role starts from its defaults, and what the learner changes is remembered for it alone', () => {
    assert.deepEqual(P.roleConfig(skeptic), {character: 'skeptic', voice: 'Orus', mode: 'read'});
    P.saveRoleConfig(skeptic, {character: 'junior', voice: 'Orus', mode: 'silent'});
    assert.deepEqual(P.roleConfig(skeptic), {character: 'junior', voice: 'Orus', mode: 'silent'});
    assert.deepEqual(P.roleConfig(student), {character: 'giggly', voice: 'Leda', mode: 'perform'});
    // Only the difference is kept: the voice left as the default follows the default.
    assert.deepEqual(JSON.parse(localStorage.getItem('algebench-participant-prefs')!), {skeptic: {character: 'junior', mode: 'silent'}});
    assert.equal(P.isDefault(skeptic, P.roleConfig(skeptic)), false);
    // Set back to the defaults: forgotten.
    P.saveRoleConfig(skeptic, {character: 'skeptic', voice: 'Orus', mode: 'read'});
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
    assert.deepEqual(P.forExpert(), [{id: 'skeptic', role: 'skeptic', name: 'Skeptic'}, {id: 'skeptic-2', role: 'skeptic', name: 'Skeptic 2'}]);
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
    // The lead says the presenter's lines, so the expert writes no separate lines for it.
    assert.deepEqual(P.forExpert().map(p => p.id), [b.id]);
    // A dialog's presenter lines become the lead's; a participant's stay its own.
    const cast = P.participants();
    assert.deepEqual(P.withLead([{say: 'x', speaker: ''}, {say: 'y', speaker: b.id}, {say: 'z'}], cast).map(s => s.speaker), [a.id, b.id, a.id]);
    // The first one muted: the next unmuted one leads.
    P.setMuted(a.id, true);
    assert.equal(P.lead()?.id, b.id);
    assert.deepEqual(P.forExpert(), []);
    // No one unmuted: the presenter presents anyway.
    P.setMuted(b.id, true);
    assert.equal(P.lead(), null);
    assert.deepEqual(P.withLead([{say: 'x', speaker: ''}]).map(s => s.speaker), ['']);
    P.setPresenterMuted(false);
    P.setMuted(a.id, false);
    assert.equal(P.lead(), null);
    assert.deepEqual(P.forExpert().map(p => p.id), [a.id]);
    for (const p of P.participants()) P.remove(p.id);
});
