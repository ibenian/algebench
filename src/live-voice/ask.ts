/**
 * "Ask the chat ..." said to the live voice, sent by the page itself: the model gets there seconds later, after saying
 * that it is about to. Only the plain form, with the question after the request; anything else is left to the model.
 */
import { addressee, plain } from '/live-voice/greeting.js';

const ASK = new Set('sor sorar sorsana sorabilir'.split(' '));
/** Between the request and the question. */
const LINK = new Set('misin misiniz lutfen bir bi sunu su bakalim benim icin'.split(' '));
/** Said before the request without changing it. */
const LEAD = new Set('lutfen simdi hadi peki tamam evet ya bir bi sen ok okay please now yes can could would you'.split(' '));

/** `name` is empty for the chat itself. The question is in the learner's own words. */
export function askRequest(text: string, names: readonly string[]): { name: string; question: string } | null {
    const words = [...text.matchAll(/[\p{L}\p{N}]+/gu)].map(m => ({ word: plain(m[0]), at: m.index, end: m.index + m[0].length }));
    const verb = words.findIndex((w, i) => i < 9 && (ASK.has(w.word) || w.word === 'ask'));
    if (verb < 0) return null;
    let to: string[], from: number;
    if (words[verb]!.word === 'ask') {
        if (!words.slice(0, verb).every(w => LEAD.has(w.word))) return null;
        const start = words[verb + 1]?.word === 'the' ? verb + 2 : verb + 1;
        // The longest name that fits: "Devil's Advocate" is three words here.
        let n = 3;
        while (n && addressee(words.slice(start, start + n).map(w => w.word).join(' '), names, true) === null) n--;
        if (!n) return null;
        to = words.slice(start, start + n).map(w => w.word);
        from = start + n;
    } else {
        let start = 0;
        while (start < verb && LEAD.has(words[start]!.word)) start++;
        to = words.slice(start, verb).map(w => w.word);
        while (to.length && LINK.has(to.at(-1)!)) to.pop();
        from = verb + 1;
        while (from < words.length && LINK.has(words[from]!.word)) from++;
    }
    const name = addressee(to.join(' '), names);
    // A question of one word is one still being said, or not a question.
    if (name === null || words.length - from < 2) return null;
    const question = text.slice(words[from]!.at).trim();
    return { name, question: question[0]!.toLocaleUpperCase() + question.slice(1) };
}
