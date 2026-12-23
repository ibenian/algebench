/**
 * The conversation's words, from the session's transcript events: kept in memory for the session only, so that a
 * change of voice, which needs a new session, can go on from where it was.
 */
import type { LiveEvent } from '/live-voice/tool-calls.js';

const MAX = 6_000;   // the server's limit (AppSessionRequest.earlier)

export class Transcript {
    private lines: { id: string; who: 'Learner' | 'You'; text: string }[] = [];

    add(event: LiveEvent): string | undefined {
        const id = String(event.transcript_id ?? '');
        if (event.event_type === 'output.transcript.start') {
            this.lines.push({ id, who: event.source === 'user' ? 'Learner' : 'You', text: '' });
            if (this.lines.length > 200) this.lines.shift();
            if (event.source === 'user') return '';
        } else if (event.event_type === 'output.transcript.delta') {
            const line = this.lines.find(l => l.id === id);
            if (line) line.text += String(event.text ?? '');
            if (line?.who === 'Learner') return line.text;
        }
    }

    clear(): void { this.lines = []; }

    /** Leave out what the model said: given its own lines, it goes on in the manner they were said in. */
    forgetManner(): void { this.lines = this.lines.filter(l => l.who === 'Learner'); }

    /** The end of it, as far back as fits. */
    tail(): string {
        const text = this.lines.filter(l => l.text.trim()).map(l => `${l.who}: ${l.text.trim()}`).join('\n');
        return text.length <= MAX ? text : text.slice(-MAX);
    }
}
