/**
 * A code file's annotations: hyper-comments the Code panel shows on hover. An entry with a `name` documents a
 * variable, function, class or expression key wherever it appears; with `line`–`endLine` too it documents that name
 * only on those lines, overriding the file-wide entry (a local `cell` that hides the outer one). An entry without
 * a name documents a region: lines `line`–`endLine` (a block), or columns `col`–`endCol` of `line` (an expression).
 */
import type { CodeAnnotation } from '/types/lesson.js';
export type { CodeAnnotation } from '/types/lesson.js';

const span = (e: CodeAnnotation) => (e.endLine ?? e.line ?? 0) - (e.line ?? 0);
const holds = (e: CodeAnnotation, line: number) => e.line !== undefined && line >= e.line && line <= (e.endLine ?? e.line);

/**
 * The entry documenting the first of `names` that has one at `line` (`g[cell]` before `g`): the narrowest range
 * holding the line, else the file-wide entry. Null when none does.
 */
export function annotationFor(entries: readonly CodeAnnotation[], names: readonly string[], line: number): CodeAnnotation | null {
    for (const name of names) {
        const own = entries.filter(e => e.name === name);
        const scoped = own.filter(e => holds(e, line)).sort((a, b) => span(a) - span(b))[0];
        const found = scoped ?? own.find(e => e.line === undefined);
        if (found) return found;
    }
    return null;
}

/** Unnamed entries over a column range: expressions, wrapped in the line's code. */
export const annotatedExpressions = (entries: readonly CodeAnnotation[]) =>
    entries.filter(e => !e.name && e.line !== undefined && e.col !== undefined && e.endCol !== undefined && e.endCol > e.col);

/** The narrowest unnamed whole-line entry (a block) holding `line`, or null. */
export function annotatedBlockAt(entries: readonly CodeAnnotation[], line: number): CodeAnnotation | null {
    return entries.filter(e => !e.name && e.col === undefined && holds(e, line)).sort((a, b) => span(a) - span(b))[0] ?? null;
}

/** A function's name and its parameters as its heading writes them (`self` left out). */
export interface Signature { name: string; line: number; params: {name: string; written: string}[] }

const HEADING = /^\s*(?:(?:async\s+)?def\s+(\w+)|(?:function|procedure|algorithm)\s+([\w-]+))\s*\(/i;

/** The function whose heading starts on `line` (1-based): a Python `def`, or pseudocode's `Function Name(…):`. */
export function signatureAt(source: string, line: number): Signature | null {
    const lines = source.split('\n'), head = HEADING.exec(lines[line - 1] ?? '');
    if (!head) return null;
    // To the bracket that closes it, over several lines if it is written so; commas inside brackets separate nothing.
    const rest = lines.slice(line - 1).join('\n').slice(head[0].length), parts = [''];
    let depth = 0, quote = '', closed = false;
    for (const ch of rest) {
        if (quote) { if (ch === quote) quote = ''; }
        else if (ch === "'" || ch === '"') quote = ch;
        else if ('([{'.includes(ch)) depth++;
        else if (')]}'.includes(ch) && depth-- === 0) { closed = true;break; }
        else if (ch === ',' && depth === 0) { parts.push('');continue; }
        parts[parts.length - 1] += ch;
    }
    if (!closed) return null;
    const params = parts.map(p => p.replace(/\s+/g, ' ').trim()).filter(p => p && p !== '*' && p !== '/')
        .map(written => ({name: /^\**\s*([\w-]+)/.exec(written)?.[1] ?? written, written}))
        .filter((p, i) => i > 0 || !['self', 'cls'].includes(p.name));
    return {name: head[1] ?? head[2]!, line, params};
}

/** What a function's hover shows: its signature, what it does, the note on its heading line (`heading`), each argument, what it returns (what is known of each). */
export interface FunctionNote { signature: string; entry: CodeAnnotation | null; heading: CodeAnnotation | null; args: {name: string; text: string | null}[]; returns: string | null }

interface Documented { source: string; annotations?: readonly CodeAnnotation[] }
const sameName = (a: string, b: string) => a.toLowerCase().replace(/[-_]/g, '') === b.toLowerCase().replace(/[-_]/g, '');

/**
 * The note on the function defined on `line`. An argument with no text of its own is explained by the note under its
 * name. What pseudocode doesn't say itself comes from the same function of the code it is paired with (`twin`).
 */
export function functionNote(file: Documented, line: number, twin?: Documented | null): FunctionNote | null {
    const sig = signatureAt(file.source, line);
    if (!sig) return null;
    const entries = file.annotations ?? [], own = annotationFor(entries, [sig.name, `self.${sig.name}`], line);
    const same = !twin ? [] : twin.source.split('\n').flatMap((_, i) => signatureAt(twin.source, i + 1) ?? []).filter(s => sameName(s.name, sig.name));
    const other = same.length === 1 ? functionNote(twin!, same[0]!.line) : null;
    return {
        signature: `${sig.name}(${sig.params.map(p => p.written).join(', ')})`,
        entry: own ?? other?.entry ?? null,
        heading: entries.find(e => !e.name && e.col === undefined && e.line === line && (e.endLine ?? line) === line) ?? null,
        args: sig.params.map(({name}) => ({name, text: own?.args?.[name] ?? annotationFor(entries, [name], line)?.text
            ?? other?.args.find(a => sameName(a.name, name))?.text ?? null})),
        returns: own?.returns ?? other?.returns ?? null,
    };
}
