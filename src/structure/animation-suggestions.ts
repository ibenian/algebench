/**
 * The Animation tab's suggestions (its ⋯ menu): animations worth making of the open file at this step, made by the
 * `animation_suggestions` expert from the code, the step's run and the lesson, the first time the menu opens there.
 * They are kept in IndexedDB (animation-store.ts) by lesson, scene/step and file, so every later visit reads them back
 * without asking again. A picked one's request goes to the Animate pipeline as if the learner had typed it.
 */
import {invokeExpert} from '/expert-client.js';
import {animationStore, type AnimationPlace, type AnimationStore, type AnimationSuggestion} from './animation-store.js';

/** What the expert reads: the code (numbered), the step's run of it, and where it is taught. */
export interface SuggestionsAsk { path: string; source: string; trace: string; context: string }

const MAX_CODE_LINES = 400, MAX_TRACE_FRAMES = 60;

export const suggestionsKey = (at: AnimationPlace, path: string): string => `${at.lesson}|${at.place}|${path}`;

/** The step's run, a frame a line (`frame: line n · what happened`), from its trace table's rows; '' without one. */
export function traceText(rows: Record<string, unknown>[] | undefined): string {
    if (!rows?.length) return '';
    const said = (v: unknown) => typeof v === 'string' ? v : '';
    return rows.slice(0, MAX_TRACE_FRAMES).map((r, i) => {
        const line = Number(r.line);
        return [`${i}:`, Number.isFinite(line) && line > 0 ? `line ${line}` : '', said(r.message) && `· ${said(r.message)}`].filter(Boolean).join(' ');
    }).join('\n').slice(0, 8000);
}

/** Ask the expert; the suggestions, or an error with its reason. */
export async function requestAnimationSuggestions(ask: SuggestionsAsk): Promise<AnimationSuggestion[]> {
    const code = [ask.path, ...ask.source.split('\n').slice(0, MAX_CODE_LINES).map((l, i) => `${i + 1}: ${l}`)].join('\n').slice(0, 16_000);
    const out = await invokeExpert('animation_suggestions', {code, trace: ask.trace, context: ask.context.slice(0, 4000)}) as
        {result?: {suggestions?: AnimationSuggestion[]}; reason?: string};
    const got = (out.result?.suggestions ?? []).filter(s => s && typeof s.label === 'string' && typeof s.prompt === 'string' && s.label && s.prompt);
    if (!got.length) throw new Error(out.reason ?? 'No animation suggestions came back.');
    return got;
}

/**
 * The suggestions for `key`: those kept (in this session, else in the store), else made by `make` once and kept.
 * Two asks while one is being made share it; a failed one is not kept, so the next opening asks again.
 */
export function suggestionsSource(store: Pick<AnimationStore, 'suggestions' | 'saveSuggestions'> = animationStore) {
    const known = new Map<string, Promise<AnimationSuggestion[]>>();
    return (key: string, make: () => Promise<AnimationSuggestion[]>): Promise<AnimationSuggestion[]> => {
        let p = known.get(key);
        if (!p) {
            p = (async () => {
                const kept = await store.suggestions(key).catch(() => null);
                if (kept) return kept.suggestions;
                const made = await make();
                await store.saveSuggestions({key, suggestions: made, savedAt: Date.now()}).catch(() => { /* kept for this session only */ });
                return made;
            })();
            known.set(key, p);
            p.catch(() => { if (known.get(key) === p) known.delete(key); });
        }
        return p;
    };
}

/** The one the app uses. */
export const animationSuggestions = suggestionsSource();
