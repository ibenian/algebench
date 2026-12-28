/**
 * The live model can fall into a loop: it says that it waits for a result, though no tool is running, over and over in
 * the same sentences, and no longer listens to the learner. Told by the repetition alone, in any language: nothing it
 * hears ends it, only a new connection does (button.ts).
 */

/** Sentences said longer ago than this don't count. */
const WINDOW_MS = 120_000;
/** Shorter ones ("Yes, exactly.") may well come again. */
const MIN_WORDS = 3;

/** What two tellings of a sentence have in common; '' for one too short to tell. */
export function sentenceKey(sentence: string): string {
    const words = sentence.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
    return words.length < MIN_WORDS ? '' : words.join(' ');
}
export const sentences = (text: string): string[] => text.match(/[^.!?…。！？]+[.!?…。！？]*\s*/gu) ?? [];

export class Stuck {
    private said: { key: string; at: number }[] = [];
    private open = '';
    private learnerAt = 0;
    private again = 0;

    /** The learner may have asked to hear it once more. */
    learner(now: number): void { this.learnerAt = now; this.again = 0; }
    clear(): void { this.said = []; this.open = ''; this.again = 0; }

    /** More of the model's words, as they come. True once it goes round in circles: two sentences said again since the
     *  learner last spoke, or one for the third time whatever they said. */
    add(text: string, now: number): boolean {
        const parts = sentences(this.open + text);
        this.open = /[.!?…。！？]\s*$/u.test(parts.at(-1) ?? '') ? '' : parts.pop() ?? '';
        this.said = this.said.filter(s => now - s.at < WINDOW_MS);
        let stuck = false;
        for (const key of parts.map(sentenceKey)) {
            if (!key) continue;
            const before = this.said.filter(s => s.key === key);
            if (before.some(s => s.at > this.learnerAt)) this.again++;
            if (this.again >= 2 || before.length >= 2) stuck = true;
            this.said.push({ key, at: now });
        }
        return stuck;
    }
}
