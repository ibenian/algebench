/**
 * The live voice's `search_lesson`: the whole lesson, asked for a piece at a time. The session itself starts with no
 * more than the names of the scenes (app-context.ts `lessonText`). It searches the lesson's own data in the page, so
 * the answer is there at once.
 */
import type { LibraryItem } from '/live-voice/library.js';

const FOUND_MAX = 8;
/** The best match at length, as it is usually the answer; of the others only the place of the match. */
const BEST_MAX = 900, SNIPPET_MAX = 220;
const DOCUMENT_MAX = 3_000, ABOUT_MAX = 300;

interface Step { title?: unknown; description?: unknown }
interface Scene extends Step { markdown?: unknown; steps?: unknown }
interface Term { aliases?: unknown; markdown?: unknown }
interface Concept { id?: unknown; label?: unknown; refs?: unknown }
interface Relation { source?: unknown; target?: unknown; type?: unknown }
interface Spec { title?: unknown; scenes?: unknown; glossary?: unknown; knowledgeGraph?: { concepts?: unknown; relations?: unknown } }
interface Ref { scene?: unknown; step?: unknown }

interface Entry {
    kind: 'scene' | 'step' | 'term' | 'concept' | LibraryItem['kind'];
    title: string;
    text: string;
    /** What goes with it in an answer: its scene and step, or the item to read. */
    at: Record<string, unknown>;
    scene?: number;
}

/** Which comes first of equal matches: what a thing is, then where it is taught. */
const ORDER: readonly Entry['kind'][] = ['term', 'concept', 'scene', 'step', 'illustration', 'animation', 'code'];

const list = <T>(v: unknown): T[] => Array.isArray(v) ? v as T[] : [];
const clip = (text: string, max: number) => text.length <= max ? text : `${text.slice(0, max - 1)}…`;
/** Lesson text without its {{glossary:key}} markers. */
const plain = (v: unknown) => typeof v === 'string' ? v.replace(/\{\{\w+:([^}|]*)(?:\|([^}]*))?\}\}/g, (_, key: string, shown?: string) => shown || key).trim() : '';
/** Lower case, without accents. Character by character, so that a place in it is the same place in the text. */
const fold = (text: string) => Array.from(text, c => { const f = c.normalize('NFD')[0]!.toLowerCase(); return f.length === c.length ? f : c; }).join('').replaceAll('ı', 'i');

function entries(spec: Spec, items: readonly LibraryItem[]): Entry[] {
    const out: Entry[] = [];
    list<Scene>(spec.scenes).forEach((s, i) => {
        const scene = i + 1;
        out.push({ kind: 'scene', title: plain(s.title), text: `${plain(s.description)}\n${plain(s.markdown)}`.trim(), at: { scene }, scene });
        list<Step>(s.steps).forEach((st, j) => { out.push({ kind: 'step', title: plain(st.title), text: plain(st.description), at: { scene, scene_title: plain(s.title), step: j + 1 }, scene }); });
    });
    for (const [key, term] of Object.entries((spec.glossary ?? {}) as Record<string, Term>)) {
        out.push({ kind: 'term', title: [key, ...list<string>(term.aliases)].join(', '), text: plain(term.markdown), at: {} });
    }
    const concepts = list<Concept>(spec.knowledgeGraph?.concepts), label = new Map(concepts.map(c => [c.id, String(c.label ?? c.id)]));
    for (const c of concepts) {
        const links = list<Relation>(spec.knowledgeGraph?.relations).filter(r => r.source === c.id || r.target === c.id)
            .map(r => `${label.get(r.source) ?? String(r.source)} ${String(r.type)} ${label.get(r.target) ?? String(r.target)}`);
        // A reference counts scenes and steps from 0.
        const taught = list<Ref>(c.refs).slice(0, 8).map(r => ({ scene: Number(r.scene) + 1, ...(r.step === undefined ? {} : { step: Number(r.step) + 1 }) }));
        out.push({ kind: 'concept', title: String(c.label ?? c.id), text: links.join('; '), at: taught.length ? { taught_at: taught } : {} });
    }
    for (const i of items) {
        out.push({ kind: i.kind, title: i.title, text: i.kind === 'code' ? String(i.content.source ?? '') : '', at: { item: i.item, where: i.where }, ...(i.scene ? { scene: i.scene } : {}) });
    }
    return out;
}

/** The text around the first word found in it. */
function snippet(text: string, words: readonly string[], max: number): string {
    if (text.length <= max) return text;
    const folded = fold(text), hits = words.map(w => folded.indexOf(w)).filter(i => i >= 0);
    const from = Math.max(0, Math.min(...(hits.length ? hits : [0])) - Math.floor(max / 4));
    return `${from ? '…' : ''}${clip(text.slice(from), max)}`;
}

function find(all: readonly Entry[], query: string): Record<string, unknown> {
    const words = [...new Set(fold(query).split(/[^\p{L}\p{N}_]+/u).filter(Boolean))];
    const texts = all.map(e => ({ title: fold(e.title), text: fold(e.text) }));
    // A word found everywhere says little, whatever the language.
    const weight = words.map(w => Math.log(1 + all.length / (1 + texts.filter(t => t.title.includes(w) || t.text.includes(w)).length)));
    const found = all.map((e, i) => ({
        e, score: words.reduce((sum, w, k) => sum + weight[k]! * (texts[i]!.title.includes(w) ? 3 : texts[i]!.text.includes(w) ? 1 : 0), 0),
    })).filter(f => f.score > 0).sort((a, b) => b.score - a.score || ORDER.indexOf(a.e.kind) - ORDER.indexOf(b.e.kind));
    if (!found.length) return { found: [], note: 'No match. The lesson is searched in its own language: try one or two other words for it, or leave query out for all the scenes, steps and terms.' };
    return {
        total: found.length,
        found: found.slice(0, FOUND_MAX).map(({ e }, i) => ({
            kind: e.kind, title: e.title, ...e.at,
            // Code only by name: the learner may have hidden it to write it themselves, which get_status minds.
            ...(e.kind === 'code' || !e.text ? {} : { text: snippet(e.text, words, i ? SNIPPET_MAX : BEST_MAX) }),
        })),
    };
}

function whole(value: unknown, max: number, what: string): number | undefined {
    if (value === undefined || value === null || value === '') return undefined;
    const n = Number(value);
    if (!Number.isInteger(n) || n < 1 || n > max) throw new Error(`There is no ${what} ${String(value)}: ${max ? `they go from 1 to ${max}` : 'there are none'}.`);
    return n;
}

export function searchLesson(lesson: unknown, items: readonly LibraryItem[], ask: { query?: unknown; scene?: unknown; step?: unknown }): Record<string, unknown> {
    const spec = (lesson ?? {}) as Spec, scenes = list<Scene>(spec.scenes);
    if (!scenes.length) throw new Error('No lesson is open.');
    const query = typeof ask.query === 'string' ? ask.query.trim() : '';
    const n = whole(ask.scene, scenes.length, 'scene'), scene = n ? scenes[n - 1]! : undefined, steps = list<Step>(scene?.steps);
    const m = scene ? whole(ask.step, steps.length, `step in scene ${n},`) : undefined;
    if (query) return find(entries(spec, items).filter(e => !n || e.scene === n), query);
    if (!scene) {
        return {
            lesson: plain(spec.title), terms: Object.keys((spec.glossary ?? {}) as object).slice(0, 150),
            scenes: scenes.map((s, i) => ({ scene: i + 1, title: plain(s.title), steps: list<Step>(s.steps).map(st => plain(st.title)) })),
        };
    }
    const visuals = items.filter(i => i.scene === n && (!m || i.where === `scene ${n}, step ${m}`)).map(i => ({ item: i.item, kind: i.kind, title: i.title, where: i.where }));
    const at = { scene: n, scene_title: plain(scene.title) }, has = visuals.length ? { visuals } : {};
    if (m) return { ...at, step: m, of_steps: steps.length, title: plain(steps[m - 1]!.title), about: clip(plain(steps[m - 1]!.description), DOCUMENT_MAX), ...has };
    return {
        ...at, about: clip(plain(scene.description), DOCUMENT_MAX), document: clip(plain(scene.markdown), DOCUMENT_MAX),
        steps: steps.map((st, i) => ({ step: i + 1, title: plain(st.title), about: clip(plain(st.description), ABOUT_MAX) })), ...has,
    };
}
