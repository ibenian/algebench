// presentation-chips-core.ts — What the chips after a presentation ask for: the Quick check's question and how its
// answer reads, and the animation's topic (pure; presentation-chips.ts).

import { PARTIAL_FROM, PASS_FROM } from '/plan-assess.js';

export type QuickCheckTone = 'passed' | 'partial' | 'failed';

/** How an answer went, as a plan's question pills read it. */
export function quickCheckTone(score: number): QuickCheckTone {
    return score >= PASS_FROM ? 'passed' : score >= PARTIAL_FROM ? 'partial' : 'failed';
}

/** What the question is to be on: the walk-through's own words, nothing beyond them. */
export function quickCheckFocus(asked: string, said: string): string {
    return [
        'A quick check right after a walk-through the student watched. Ask only about what it taught.',
        asked.trim() ? `It answered: ${asked.trim().slice(0, 600)}` : '',
        `What it said: ${said.trim().slice(0, 3000)}`,
        'One short sentence with three very short options, answerable in seconds.',
    ].filter(Boolean).join('\n');
}

/** What the animation is to show: the walk-through's idea, moving, on a small example. */
export function animationTopic(asked: string): string {
    return ['Animate what the walk-through just explained, step by step on a small example, so the idea is seen moving.',
        asked.trim() ? `It answered: ${asked.trim().slice(0, 600)}` : ''].filter(Boolean).join('\n');
}

/** What it said, as the animation's context. */
export function animationFocus(said: string): string {
    return `The walk-through the student just watched said: ${said.trim().slice(0, 6000)}`;
}
