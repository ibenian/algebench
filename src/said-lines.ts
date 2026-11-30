/**
 * The lines the app itself says (not written by the AI on the spot: "Question.", "Not quite.", a nudge), in the
 * learner's language (language.ts). In another language the assistant renders a module's lines once (the
 * `code_assist` expert's `lines` scope), and they are kept per language in localStorage; until then, and in English,
 * the English lines are said. A line may hold `{name}` placeholders, filled when said; a translation that loses one
 * is not used.
 */
import { invokeExpert } from '/expert-client.js';
import { getLanguage, onLanguageChange } from '/language.js';

export type Say<K extends string> = (key: K, vars?: Record<string, string>) => string;

/** Fill `{name}` placeholders. */
export function fill(line: string, vars: Record<string, string> = {}): string {
    return line.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m);
}

const placeholders = (line: string) => [...line.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(',');

/** `say(key, vars)` for `lines`, in the current language once rendered; `store` names where they are kept. */
export function saidLines<K extends string>(store: string, lines: Record<K, string>): Say<K> {
    const keys = Object.keys(lines) as K[];
    const source = keys.map(k => lines[k]).join('\n');
    let rendered: {lang: string; lines: string[]} = {lang: '', lines: []};
    let loading = '';
    const usable = (got: string[] | undefined): got is string[] =>
        !!got && got.length === keys.length && got.every((l, i) => placeholders(l) === placeholders(lines[keys[i]!]));
    async function load(): Promise<void> {
        const lang = getLanguage();
        if (/^english\b/i.test(lang) || rendered.lang === lang || loading === lang) return;
        const key = `algebench.${store}.said.${lang}`;
        try {
            const kept = JSON.parse(localStorage.getItem(key) ?? 'null') as {source?: string; lines?: string[]} | null;
            if (kept?.source === source && usable(kept.lines)) { rendered = {lang, lines: kept.lines};return; }
        } catch { /* nothing kept: ask */ }
        loading = lang;
        try {
            const out = await invokeExpert('code_assist', {expected: '-', scope: 'lines', request: source}) as {lines?: string[]; translated?: boolean};
            if (out.translated && usable(out.lines) && getLanguage() === lang) {
                rendered = {lang, lines: out.lines};
                try { localStorage.setItem(key, JSON.stringify({source, lines: out.lines})); } catch { /* not kept */ }
            }
        } catch { /* the English lines stay */ } finally { if (loading === lang) loading = ''; }
    }
    void load();onLanguageChange(() => void load());
    return (k, vars) => fill((rendered.lang === getLanguage() && rendered.lines[keys.indexOf(k)]) || lines[k], vars);
}
