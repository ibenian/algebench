// quick-check-core.ts — What a presentation's Quick Check asks about, and how its answer reads (pure; quick-check.ts).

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
