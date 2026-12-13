/**
 * The Animation tab's suggestions (its ⋯ menu): animations worth making of the open file at this step, made by the
 * `animation_suggestions` expert from the code, the step's run and the lesson, the first time the menu opens there.
 * They are kept in IndexedDB (animation-store.ts) by lesson, scene/step and file, so every later visit reads them back
 * without asking again. A picked one's request goes to the Animate pipeline as if the learner had typed it. Its last
 * item, Generate more, asks again, telling the expert what was already suggested, and keeps the new ones after them.
 */
import {invokeExpert} from '/expert-client.js';
import {animationStore, type AnimationPlace, type AnimationStore, type AnimationSuggestion} from './animation-store.js';

/** What the expert reads: the code (numbered), the step's run of it, and where it is taught. */
export interface SuggestionsAsk { path: string; source: string; trace: string; context: string; already?: string[] }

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
    const out = await invokeExpert('animation_suggestions', {code, trace: ask.trace, context: ask.context.slice(0, 4000), already: (ask.already ?? []).slice(-40)}) as
        {result?: {suggestions?: AnimationSuggestion[]}; reason?: string};
    const got = (out.result?.suggestions ?? []).filter(s => s && typeof s.label === 'string' && typeof s.prompt === 'string' && s.label && s.prompt);
    if (!got.length) throw new Error(out.reason ?? 'No animation suggestions came back.');
    return got;
}

/** Makes suggestions, told the ones already made (none on the first ask). */
export type MakeSuggestions = (already: AnimationSuggestion[]) => Promise<AnimationSuggestion[]>;

/**
 * The suggestions for a key (`get`): those kept (in this session, else in the store), else made by `make` once and
 * kept. `more` makes new ones after them (a label already there is not kept twice) and keeps them all. Two asks while
 * one is being made share it; a failed one keeps what was there, so the next opening shows it, or asks again.
 */
export function suggestionsSource(store: Pick<AnimationStore, 'suggestions' | 'saveSuggestions'> = animationStore) {
    const known = new Map<string, Promise<AnimationSuggestion[]>>();
    const keep = (key: string, p: Promise<AnimationSuggestion[]>, before?: Promise<AnimationSuggestion[]>) => {
        known.set(key, p);
        p.catch(() => { if (known.get(key) === p) { if (before) known.set(key, before);else known.delete(key); } });
        return p;
    };
    const save = (key: string, suggestions: AnimationSuggestion[]) =>
        store.saveSuggestions({key, suggestions, savedAt: Date.now()}).catch(() => { /* kept for this session only */ });
    const get = (key: string, make: MakeSuggestions): Promise<AnimationSuggestion[]> => known.get(key) ?? keep(key, (async () => {
        const kept = await store.suggestions(key).catch(() => null);
        if (kept) return kept.suggestions;
        const made = await make([]);
        await save(key, made);
        return made;
    })());
    const more = (key: string, make: MakeSuggestions): Promise<AnimationSuggestion[]> => {
        const before = get(key, make);
        return keep(key, (async () => {
            const had = await before;
            const taken = new Set(had.map(s => s.label.toLowerCase()));
            const all = [...had, ...(await make(had)).filter(s => !taken.has(s.label.toLowerCase()) && taken.add(s.label.toLowerCase()))];
            await save(key, all);
            return all;
        })(), before);
    };
    return {get, more};
}

/** The one the app uses. */
export const animationSuggestions = suggestionsSource();
