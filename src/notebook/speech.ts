/**
 * What the notebook says aloud for a cell (docs/notebook.md): its words, as the chat speaks a reply (markdown, which
 * the speech path reads as text). Diagrams and code are not read (they are looked at); an animation speaks for itself
 * with its own player. A question is read with its options, never its evaluation (that has its own speaker: read after
 * the question, it sounds like the question being answered) and never the answer key.
 */
import { feedbackBody, type Cell } from './model.js';

/** `evaluation`: only the evaluation of a question (it just arrived). `animation`: play the cell's (last) animation card,
 *  which speaks for itself; nothing to read. `working`: announce that the cell became the working cell. */
export type SpeechPart = 'all' | 'evaluation' | 'animation' | 'working';

/**
 * The notebook's own words around a cell's content, in English with `{name}` placeholders. The view says them in the
 * learner's language (said-lines.ts renders them once); the content itself already comes in that language.
 */
export const SPEECH_LINES = {
    correct: 'Correct.',
    partial: 'Partly right.',
    incorrect: 'Not quite.',
    correctSlow: 'Correct, but not the most efficient way.',
    question: 'Question. {prompt}',
    selectAll: 'Select all that apply.',
    completeCode: 'Complete the missing code.',
    option: 'Option {id}.',
    optionText: 'Option {id}: {text}.',
    youAsked: 'You asked: {text}',
    cheatSheet: 'Cheat sheet: {title}.',
    working: "Working cell set. We'll explore from {what}",
    gistStudent: 'your question: {text}',
    gistText: 'the explanation: {text}',
    gistTitled: 'the explanation "{title}"',
    gistCard: 'the cheat sheet "{title}"',
    gistDiagram: 'the diagram',
    gistDiagramTitled: 'the diagram "{title}"',
    gistAnimation: 'the animation',
    gistAnimationTitled: 'the animation "{title}"',
    gistCode: 'the code',
    gistCodePath: 'the code from {path}',
    gistQuestion: 'the question: {text}',
};
export type SpeechLine = keyof typeof SPEECH_LINES;
export type SpeechSay = (key: SpeechLine, vars?: Record<string, string>) => string;

/** The English lines, filled: what is said until (or unless) they are rendered in the learner's language. */
export const sayEnglish: SpeechSay = (key, vars = {}) => SPEECH_LINES[key].replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m);

/** The first sentence of `md`, short enough to say in passing. */
function gist(md: string, max = 140): string {
    // Markdown emphasis and code go; math ($...$) stays whole for the speech path to read.
    const plain = md.replace(/```[\s\S]*?```/g, ' ').replace(/\*\*|__|[`#>]/g, '').replace(/\s+/g, ' ').trim();
    const first = /^.+?[.?!](?=\s|$)/.exec(plain)?.[0] ?? plain;
    if (first.length <= max) return first;
    let cut = first.slice(0, max).replace(/\s+\S*$/, '');
    // Never stop inside a formula: an odd number of `$` means one is open, so end before it.
    if ((cut.match(/\$/g) ?? []).length % 2) cut = cut.slice(0, cut.lastIndexOf('$')).trimEnd();
    return `${cut.replace(/[\s,;:]+$/, '')}…`;
}

/** What a cell is, in a few words: for announcing it. */
function cellGist(c: Cell, say: SpeechSay): string {
    switch (c.type) {
        case 'student': return say('gistStudent', {text: gist(c.text)});
        case 'text': return c.title ? say('gistTitled', {title: c.title}) : say('gistText', {text: gist(c.markdown)});
        case 'card': return say('gistCard', {title: c.title});
        case 'diagram': return c.title ? say('gistDiagramTitled', {title: c.title}) : say('gistDiagram');
        case 'animation': { const t = c.title ?? c.animation.title;return t ? say('gistAnimationTitled', {title: t}) : say('gistAnimation'); }
        case 'code': return c.path ? say('gistCodePath', {path: c.path}) : say('gistCode');
        case 'question': return say('gistQuestion', {text: gist(c.question.prompt)});
    }
}

/** What is said for `c`: its content, with the notebook's own words from `say` (English by default). */
export function cellSpeech(c: Cell, part: SpeechPart = 'all', say: SpeechSay = sayEnglish): string {
    if (part === 'animation') return '';
    if (part === 'working') return say('working', {what: cellGist(c, say)});
    switch (c.type) {
        case 'student': return say('youAsked', {text: c.text});
        case 'text': return [c.title ? `${c.title}.` : '', c.markdown].filter(Boolean).join('\n\n');
        case 'card': return `${say('cheatSheet', {title: c.title})}\n\n${c.markdown}`;
        case 'question': {
            if (part === 'evaluation') {
                const e = c.evaluation;
                return e ? `${say(e.correctness === 'correct' && e.efficiency === 'suboptimal' ? 'correctSlow' : e.verdict)}\n\n${feedbackBody(e.feedback)}` : '';
            }
            const q = c.question;
            const ask = q.kind === 'multiple' ? say('selectAll') : q.kind === 'code' ? say('completeCode') : '';
            const options = q.options.map(o => o.text ? say('optionText', {id: o.id, text: o.text}) : say('option', {id: o.id})).join('\n');
            return [say('question', {prompt: q.prompt}), ask, options].filter(Boolean).join('\n\n');
        }
        default: return '';
    }
}
