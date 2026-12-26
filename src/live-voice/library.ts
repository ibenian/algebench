/**
 * What the lesson has besides its scenes, for the live voice's `get_status` "library": its illustrations, animations
 * and code files as a list, and one of them with its content. Items go by a short name (`i3`, `a1`, `c2`), as a visual's
 * own id is 32 digits nobody should have to repeat.
 */
import { lessonVisuals, notebookVisuals, visualIdOf, type VisualContent, type VisualKind } from '/visual-identity.js';

const LIST_MAX = 60;
const CONTENT_MAX = 6_000;
const SOURCE_MAX = 8_000;
const HIDDEN = 'The learner hid this code to write it themselves: give hints, not the code.';

export interface LibraryItem {
    item: string;
    kind: VisualKind | 'code';
    title: string;
    /** In words: the scene and step, or the code file, it belongs to. */
    where: string;
    scene?: number;
    /** The visual's own id, or the code file's path: what `Shown` names. */
    key: string;
    content: VisualContent;
}

/** An illustration or animation the lesson itself does not have: made here, or pinned by the learner. */
export interface KeptVisual { kind: VisualKind; content: VisualContent; where: string }

/** The open notebook's own pictures. Those of a question's options, evaluation and attempts are left out: they can give
 *  its answer away. */
export const notebookKept = (notebook: { name?: string } | null): KeptVisual[] => notebookVisuals(notebook)
    .filter(v => /^cells\/[^/]+\/(diagram|animation)$/.test(v.address))
    .map(({ kind, content }) => ({ kind, content, where: `the notebook "${notebook?.name ?? ''}"` }));

/** What is on screen: visuals by id or title (a drawn one may have lost its id), the open code file, and the title of the
 *  illustration in front of the learner. */
export interface Shown { visuals: ReadonlySet<string>; code?: string; looking?: string }

interface Named { id?: unknown; title?: unknown; path?: unknown; steps?: unknown }
const list = (v: unknown): Named[] => Array.isArray(v) ? v as Named[] : [];

export function libraryItems(spec: unknown, kept: readonly KeptVisual[] = []): LibraryItem[] {
    const lesson = (spec ?? {}) as { scenes?: unknown; codeFiles?: unknown }, files = list(lesson.codeFiles);
    /** An address names its scene, step or file by id, or by position. */
    const find = (entries: Named[], segment = '') => {
        const token = decodeURIComponent(segment), i = entries.findIndex(e => e?.id === token);
        return i >= 0 ? i : Number(token);
    };
    const out: LibraryItem[] = [], count = { illustration: 0, animation: 0 }, seen = new Set<string>();
    const add = (kind: VisualKind, content: VisualContent, where: string, scene?: number) => {
        const key = visualIdOf(content) ?? String(content.title ?? '');
        if (key && seen.has(key)) return;
        seen.add(key);
        out.push({
            item: `${kind[0]}${++count[kind]}`, kind, title: String(content.title ?? kind), where, key, content,
            ...(scene ? { scene } : {}),
        });
    };
    for (const { address, kind, content } of lessonVisuals(spec)) {
        const [place, a, , b] = address.split('/');
        if (place === 'scenes') {
            const s = find(list(lesson.scenes), a), st = find(list(list(lesson.scenes)[s]?.steps), b);
            add(kind, content, `scene ${s + 1}, step ${st + 1}`, s + 1);
        } else add(kind, content, `code file ${String(files[find(files, a)]?.path ?? a)}`);
    }
    for (const k of kept) add(k.kind, k.content, k.where);
    files.forEach((f, i) => {
        const path = String(f.path ?? f.id ?? `file ${i + 1}`);
        out.push({ item: `c${i + 1}`, kind: 'code', title: path, where: 'the lesson', key: path, content: f as VisualContent });
    });
    return out;
}

const onScreen = (i: LibraryItem, shown: Shown) => i.kind === 'code' ? i.key === shown.code : shown.visuals.has(i.key) || shown.visuals.has(i.title);

const lookedAt = (i: LibraryItem, shown: Shown) => i.kind === 'illustration' && i.title === shown.looking && onScreen(i, shown);

/** The list: what is on screen first, then the open scene's, then the rest. */
export function libraryList(items: readonly LibraryItem[], shown: Shown, scene?: number): Record<string, unknown> {
    const rank = (i: LibraryItem) => lookedAt(i, shown) ? -1 : onScreen(i, shown) ? 0 : i.scene === scene ? 1 : 2;
    const of = (kind: LibraryItem['kind'], max: number) => {
        const all = items.filter(i => i.kind === kind).sort((a, b) => rank(a) - rank(b));
        return {
            total: all.length, ...(all.length > max ? { not_listed: `${all.length - max}: search for them with a word in \`item\`` } : {}),
            items: all.slice(0, max).map(i => ({ item: i.item, title: i.title.slice(0, 100), where: i.where, ...(onScreen(i, shown) ? { on_screen: true } : {}), ...(lookedAt(i, shown) ? { looking_at: true } : {}) })),
        };
    };
    return { illustrations: of('illustration', LIST_MAX), animations: of('animation', LIST_MAX), code: of('code', LIST_MAX) };
}

/** The item of this name; else those whose title or place has all these words: one with its content, several as a list. */
export function libraryFind(items: readonly LibraryItem[], asked: string, shown: Shown, codeHidden = false): Record<string, unknown> {
    const words = asked.toLowerCase().split(/\s+/).filter(Boolean);
    if (items.some(i => i.item === words.join(' '))) return libraryItem(items, asked, shown, codeHidden);
    const found = items.filter(i => { const text = `${i.title} ${i.where}`.toLowerCase(); return words.every(w => text.includes(w)); });
    if (found.length > 1) return { found: libraryList(found, shown) };
    return libraryItem(items, found[0]?.item ?? asked, shown, codeHidden);
}

/** One item with what is in it. `codeHidden`: the learner hid the open file's code, to write it themselves. */
export function libraryItem(items: readonly LibraryItem[], name: string, shown: Shown, codeHidden = false): Record<string, unknown> {
    const i = items.find(x => x.item === name.trim().toLowerCase());
    if (!i) throw new Error(`Nothing here is called ${name}. Titles are in the lesson's language: try one word of it, or call get_status "library" without an item for the list.`);
    const is = onScreen(i, shown), about = { item: i.item, kind: i.kind, title: i.title, where: i.where, on_screen: is };
    if (i.kind === 'code') {
        const source = String(i.content.source ?? '');
        return {
            ...about, language: i.content.language,
            ...(is && codeHidden ? { hidden: HIDDEN } : {}),
            source: source.length > SOURCE_MAX ? `${source.slice(0, SOURCE_MAX)}…` : source,
        };
    }
    return { ...about, content: visualText(i.content) };
}

/** What is in a visual, besides its title. */
export function visualText(content: VisualContent): unknown {
    const { id: _id, title: _title, ...rest } = content, json = JSON.stringify(rest);
    return json.length > CONTENT_MAX ? `${json.slice(0, CONTENT_MAX)}…` : rest;
}

/** What is told of the open code, without its text when the learner hid it. */
export function withoutHiddenCode(status: Record<string, unknown>, hidden: boolean): Record<string, unknown> {
    if (!hidden) return status;
    const { attention, code, ...rest } = status as { attention?: Record<string, unknown>; code?: { file?: unknown; section?: unknown } };
    const { running: _running, ...focus } = attention ?? {};
    return { ...rest, ...(attention ? { attention: focus } : {}), ...(code ? { code: { file: code.file, section: code.section, hidden: HIDDEN } } : {}) };
}

/** The open code file as text, to go with a picture of it, which shows only the lines scrolled to. Whole lines only. */
export function openCode(path: string, source: string, running: readonly number[] = [], hidden = false): Record<string, unknown> {
    if (hidden) return { file: path, hidden: HIDDEN };
    const lines = source.replace(/\n$/, '').split('\n');
    let text = '', n = 0;
    while (n < lines.length && text.length + lines[n]!.length < SOURCE_MAX) { text += `${n + 1}: ${lines[n]}\n`; n++; }
    return {
        file: path, ...(n < lines.length ? { lines: lines.length, only_up_to_line: n } : { whole_file: true, lines: lines.length }),
        ...(running.length ? { running_now: [...running] } : {}), source: text,
    };
}
