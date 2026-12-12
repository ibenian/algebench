/**
 * A code file's teaching structure (codeFiles[].sections): consecutive line ranges, each a step of the idea
 * with a short title, an optional hint that stands without the code, and an optional tutor prompt. The Code
 * panel paints them (the structure modes in its title bar) and the tutor answers about a section rather than loose lines; a later
 * write-and-reveal mode will show the titles and hints first and the code one section at a time.
 */
import type { CodeFile } from '/types/lesson.js';
import type { CodePrompt } from '/code-prompts.js';

export type CodeSection = NonNullable<CodeFile['sections']>[number];

/** How the panel shows the code, from least structured to most: plain code, titles over the code, titles over
 *  blocks the size of the hidden code, or titles only. */
export type StructureMode = 'plain' | 'code' | 'blocks' | 'outline';
export const STRUCTURE_MODES: StructureMode[] = ['plain', 'code', 'blocks', 'outline'];

/**
 * The sections a file can show, in line order: ranges clipped to the file, and any that is inverted, outside
 * it, or overlapping the one before it left out (an author's slip should hide a section, not break the panel).
 */
export function codeSections(file: Pick<CodeFile, 'sections' | 'source'>): CodeSection[] {
    const count = file.source.split('\n').length;
    const out: CodeSection[] = [];
    for (const s of [...(file.sections ?? [])].sort((a, b) => a.from - b.from)) {
        const to = Math.min(s.to, count);
        if (!Number.isInteger(s.from) || !Number.isInteger(s.to) || s.from < 1 || s.from > to) continue;
        if (out.length && s.from <= out[out.length - 1]!.to) continue;
        out.push(to === s.to ? s : {...s, to});
    }
    return out;
}

/** The section holding a line, or null. */
export function sectionAt(sections: CodeSection[], line: number): CodeSection | null {
    return sections.find(s => line >= s.from && line <= s.to) ?? null;
}

/** The structure as the tutor reads it: one line per section, its range and title. */
export function sectionsOutline(sections: CodeSection[]): string {
    return sections.map(s => `${s.from === s.to ? `line ${s.from}` : `lines ${s.from}–${s.to}`}: ${s.title}`).join('\n');
}

/** What the tutor is asked about one section: its own prompt, else a general one built from its title. */
export function sectionPrompt(section: CodeSection): CodePrompt {
    return {label: section.title, prompt: section.prompt ?? `Explain the section "${section.title}" of this code: what it achieves, why the code needs it at this point, and how it does it, using the values on screen right now.`};
}

/**
 * Code and its pseudocode, section for section (docs/pseudocode-language.md): a section of one stands for the
 * section of the other with the same id, whatever their lines, names or order. Only ids pair sections, never their
 * order or titles. An id used twice in a file, or a section whose range is invalid, pairs with nothing; a section
 * with no partner (missing from the pseudocode, or extra in it) is left out. Each such case is a warning; the
 * valid pairs still work.
 */
export interface SectionMap {
    /** The pseudocode's sections as it shows them (codeSections), in line order: extras included, so they split regions. */
    pseudo: CodeSection[];
    /** The code's sections as it shows them. */
    code: CodeSection[];
    /** The ids paired in both files. */
    ids: Set<string>;
    warnings: string[];
}
export function sectionMap(code: Pick<CodeFile, 'sections' | 'source' | 'path'>, pseudo: Pick<CodeFile, 'sections' | 'source' | 'path'>): SectionMap {
    const warnings: string[] = [];
    const usable = (file: Pick<CodeFile, 'sections' | 'source' | 'path'>) => {
        const shown = codeSections(file), raw = file.sections ?? [];
        const seen = new Map<string, number>();
        for (const s of raw) seen.set(s.id, (seen.get(s.id) ?? 0) + 1);
        const twice = new Set([...seen].filter(([, n]) => n > 1).map(([id]) => id));
        for (const id of twice) warnings.push(`${file.path}: section id "${id}" is used more than once; it is not paired`);
        for (const s of raw) if (!twice.has(s.id) && !shown.some(k => k.id === s.id)) warnings.push(`${file.path}: section "${s.id}" has an invalid or overlapping range (${s.from}–${s.to}); it is not paired`);
        return {shown, ids: new Set(shown.map(s => s.id).filter(id => !twice.has(id)))};
    };
    const c = usable(code), p = usable(pseudo);
    const ids = new Set([...c.ids].filter(id => p.ids.has(id)));
    for (const id of c.ids) if (!ids.has(id) && !p.ids.has(id)) warnings.push(`${pseudo.path}: no section "${id}" for ${code.path}'s; that code maps to no pseudocode`);
    for (const id of p.ids) if (!ids.has(id) && !c.ids.has(id)) warnings.push(`${pseudo.path}: section "${id}" has no partner in ${code.path}; it is left out of the mapping`);
    return {pseudo: p.shown, code: c.shown, ids, warnings};
}
/**
 * The pseudocode region for a range of the code (the running function): the paired sections that range overlaps,
 * as one run of consecutive pseudocode sections. Where they fall apart (another section between), the run holding
 * the section of the code line `at` (the executing one), else the first. `executing`: that line's section, when paired.
 * Null when nothing in the range is paired: no other region is put in its place.
 */
export function mapRegion(map: SectionMap, range: {from: number; to: number}, at?: number): {from: number; to: number; ids: string[]; executing: string | null} | null {
    const ids = new Set(map.code.filter(s => s.to >= range.from && s.from <= range.to && map.ids.has(s.id)).map(s => s.id));
    if (!ids.size) return null;
    const hit = at != null ? sectionAt(map.code, at)?.id : undefined;
    const executing = hit && ids.has(hit) ? hit : null;
    const runs: CodeSection[][] = [];
    let run: CodeSection[] = [];
    for (const s of map.pseudo) {
        if (ids.has(s.id)) run.push(s);
        else if (run.length) { runs.push(run);run = []; }
    }
    if (run.length) runs.push(run);
    const chosen = (executing && runs.find(r => r.some(s => s.id === executing))) || runs[0]!;
    return {from: chosen[0]!.from, to: chosen[chosen.length - 1]!.to, ids: chosen.map(s => s.id), executing: executing && chosen.some(s => s.id === executing) ? executing : null};
}
