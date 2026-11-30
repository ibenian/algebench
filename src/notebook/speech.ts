/**
 * What the notebook says aloud for a cell (docs/notebook.md): its words, as the chat speaks a reply (markdown, which
 * the speech path reads as text). Diagrams and code are not read (they are looked at); an animation speaks for itself
 * with its own player. A question is read with its options, and its evaluation once there is one; the answer key never.
 */
import { feedbackBody, type Cell } from './model.js';

/** `evaluation`: only the evaluation of a question (it just arrived). `animation`: play the cell's (last) animation card,
 *  which speaks for itself; nothing to read. */
export type SpeechPart = 'all' | 'evaluation' | 'animation';

const VERDICT = {correct: 'Correct.', partial: 'Partly right.', incorrect: 'Not quite.'} as const;

export function cellSpeech(c: Cell, part: SpeechPart = 'all'): string {
    if (part === 'animation') return '';
    switch (c.type) {
        case 'student': return `You asked: ${c.text}`;
        case 'text': return [c.title ? `${c.title}.` : '', c.markdown].filter(Boolean).join('\n\n');
        case 'card': return `Cheat sheet: ${c.title}.\n\n${c.markdown}`;
        case 'question': {
            const ev = c.evaluation ? `${VERDICT[c.evaluation.verdict]}\n\n${feedbackBody(c.evaluation.feedback)}` : '';
            if (part === 'evaluation') return ev;
            const q = c.question;
            const ask = q.kind === 'multiple' ? 'Select all that apply.' : '';
            const options = q.options.map(o => `Option ${o.id}${o.text ? `: ${o.text}` : ''}.`).join('\n');
            return [`Question. ${q.prompt}`, ask, options, ev].filter(Boolean).join('\n\n');
        }
        default: return '';
    }
}
