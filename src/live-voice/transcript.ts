/**
 * The conversation's words, from the session's transcript events, and what was done in it: a change of voice, which needs
 * a new session, goes on from where it was, and the next conversation remembers it (memory.ts).
 */
import { asText, turns, type MemoryLine } from '/live-voice/memory.js';
import type { LiveEvent } from '/live-voice/tool-calls.js';

const MAX = 6_000;   // the server's limit (AppSessionRequest.earlier)

export class Transcript {
    private lines: (MemoryLine & { id: string; at: number; /** This much of it was said before a tool's result. */ early?: number })[] = [];
    /** The character the model speaks as now; '' for none. */
    character = '';
    /** Goes up with each change. */
    version = 0;

    add(event: LiveEvent): string | undefined {
        const id = String(event.transcript_id ?? '');
        if (event.event_type === 'function_call') this.guessed();
        if (event.event_type?.startsWith('output.transcript.')) this.version++;
        if (event.event_type === 'output.transcript.start') {
            this.lines.push(event.source === 'user' ? { id, at: Date.now(), who: 'Learner', text: '' }
                : { id, at: Date.now(), who: 'You', text: '', ...(this.character ? { as: this.character } : {}) });
            if (event.source === 'user') return '';
        } else if (event.event_type === 'output.transcript.delta') {
            const line = [...this.lines].reverse().find(l => l.id === id);
            if (line) line.text += String(event.text ?? '');
            if (line?.who === 'Learner' || line?.who === 'Team') return line.text;
        }
    }

    /** What the model has said since it was last spoken to came before the tool it is calling only now: a guess, often a
     * wrong one ("I cannot see that"). Remembered, it would be taken for a fact and said again. */
    private guessed(): void {
        for (const l of [...this.lines].reverse()) {
            if (l.who === 'Learner' || l.who === 'Team') return;
            if (l.who === 'You') l.early = l.text.length;
        }
    }

    clear(): void { this.lines = []; }

    /** What was just heard is the app's own voice, not the learner. */
    byTeam(): void { const last = [...this.lines].reverse().find(l => l.who === 'Learner'); if (last) last.who = 'Team'; }

    /** Whether this event is about the model's own words. */
    isModel(event: LiveEvent): boolean { return [...this.lines].reverse().find(l => l.id === String(event.transcript_id ?? ''))?.who === 'You'; }

    did(text: string): void { this.lines.push({ id: '', at: Date.now(), who: 'Did', text }); this.version++; }

    /** As it went, for the learner to read: each piece on its own, with when it began. */
    log(): readonly (MemoryLine & { at: number })[] { return this.lines; }

    all(): MemoryLine[] { return turns(this.lines.map(({ who, text, as, early }) => ({ who, text: text.slice(early ?? 0), ...(as ? { as } : {}) }))); }

    /** The end of it, as far back as fits, without what was said as another character: given that, it goes on in its manner. */
    tail(): string {
        const text = asText(this.all().filter(l => l.who !== 'You' || (l.as ?? '') === this.character));
        return text.length <= MAX ? text : text.slice(-MAX);
    }
}
