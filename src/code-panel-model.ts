/** Display-only code data. No evaluation of source text. */
import type { CodeFile, CodeRef } from '/types/lesson.js';
export type { CodeFile } from '/types/lesson.js';
export interface FileTree { folders: Map<string, FileTree>; files: CodeFile[] }
/**
 * The titled parts of a SQL script, each opened by a divider comment at the margin ("-- ── Session T1 ────"): its title and
 * its lines, from the first with text to the last. Empty for a source without dividers.
 */
export function dividedBlocks(source: string): {name: string; from: number; to: number}[] {
    const out: {name: string; from: number; to: number}[] = [];
    let open: {name: string; from: number; to: number} | null = null;
    source.split('\n').forEach((text, k) => {
        const title = /^-- ─+ (.+?) ─+\s*$/.exec(text)?.[1];
        if (title) { open = {name: title, from: 0, to: 0};out.push(open); }
        else if (open && text.trim()) { open.from ||= k + 1;open.to = k + 1; }
    });
    return out.filter(b => b.from);
}

export function fileTree(files: CodeFile[]): FileTree {
    const root: FileTree = {folders:new Map(),files:[]};
    for (const file of files) {
        const parts=file.path.split('/').filter(Boolean);let node=root;
        for(const part of parts.slice(0,-1)) {
            if(!node.folders.has(part))node.folders.set(part,{folders:new Map(),files:[]});
            node=node.folders.get(part)!; // inserted above
        }
        node.files.push(file);
    }
    return root;
}
export function relatedLocations(file: CodeFile, first: number, last: number) {
    const seen=new Set<string>();
    return (file.locations??[]).filter(location=>{
        const key=JSON.stringify([location.scene,location.step,location.snapshot]);
        if(location.line<first||location.line>last||seen.has(key))return false;
        seen.add(key);return true;
    });
}
/** Split at authored range boundaries; columns are one-based, end-exclusive. */
export function markedSegments(text: string, marks: NonNullable<CodeFile['marks']>) {
    const boundaries=new Set([0,text.length]);
    for(const m of marks) {boundaries.add(Math.max(0,Math.min(text.length,m.startColumn-1)));boundaries.add(Math.max(0,Math.min(text.length,m.endColumn-1)));}
    const offsets=[...boundaries].sort((a,b)=>a-b);
    return offsets.slice(0,-1).map((start,i)=>({text:text.slice(start,offsets[i+1]),color:marks.find(m=>start>=m.startColumn-1&&start<m.endColumn-1)?.color}));
}

/** Accept scalar PCs and simultaneous transitions (math.js arrays are matrices). */
export function activeCodeLines(value: unknown): Set<number> {
    const matrix=value as {toArray?:()=>unknown}|null;
    const raw=matrix && typeof matrix.toArray==='function'?matrix.toArray():value;
    const values=Array.isArray(raw)?raw:[raw];
    return new Set(values.filter((line):line is number=>typeof line==='number'&&Number.isInteger(line)&&line>0));
}

/** Reverse the authored code→step map, optionally narrowing it to live lines. */
export function stepCodeLocations(files: CodeFile[], scene: string, step: string, snapshot?: number,
    active?: (file: CodeFile) => Set<number> | undefined) {
    return files.flatMap(file => {
        const seen = new Set<number>();
        const lines = active?.(file);
        const count = file.source.split('\n').length;
        return (file.locations ?? []).filter(location => {
            if (location.scene !== scene || location.step !== step ||
                (location.snapshot !== undefined && location.snapshot !== snapshot) ||
                !Number.isInteger(location.line) || location.line < 1 || location.line > count ||
                (lines && !lines.has(location.line)) || seen.has(location.line)) return false;
            seen.add(location.line);
            return true;
        }).map(location => ({file, location}));
    });
}

/** Resolve authored source locations without accepting missing files or out-of-range lines. */
export function resolveCodeRef(files: CodeFile[], ref?: CodeRef, evaluate?: (expression: string) => unknown) {
    if (!ref) return null;
    try {
        const fileId = ref.fileExpr !== undefined ? evaluate?.(ref.fileExpr) : ref.file;
        const line = ref.lineExpr !== undefined ? evaluate?.(ref.lineExpr) : ref.line;
        if (typeof fileId !== 'string' || typeof line !== 'number' || !Number.isInteger(line) || line < 1) return null;
        const file = files.find(file => file.id === fileId);
        return file && line <= file.source.split('\n').length ? { file, line } : null;
    } catch { return null; }
}

/**
 * A file's source with its `lineTexts` for `scene` worked out: each line replaced by its expression's text. `authored` is
 * the source as the lesson has it; a line whose expression fails, or gives no single line of text, keeps it.
 */
export function sourceNow(file: CodeFile, authored: string, scene: string | undefined, evaluate: (expression: string) => unknown): string {
    const here = (file.lineTexts ?? []).filter(t => t.scene === scene);
    if (!here.length) return authored;
    const lines = authored.split('\n');
    for (const { line, textExpr } of here) {
        if (line > lines.length) continue;
        try {
            const text = evaluate(textExpr);
            if (typeof text === 'string' && text && !/[\r\n]/.test(text)) lines[line - 1] = text;
        } catch { /* a slider not there yet: the authored line */ }
    }
    return lines.join('\n');
}

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/** Line actions offered for a selection: inside the range, scoped to the scene, and only when every slider exists. */
export function lineActionsFor(file: CodeFile, first: number, last: number, scene: string | undefined, hasSlider: (id: string) => boolean) {
    const seen = new Set<string>();
    return (file.lineActions ?? []).filter(action => {
        if (action.line < first || action.line > last || (action.scene && action.scene !== scene)) return false;
        // Slider ids come from lesson data; never let a prototype key through to setSliderValue.
        const ids = Object.keys(action.set);
        if (ids.some(id => UNSAFE_KEYS.has(id)) || !ids.every(hasSlider) || seen.has(action.label)) return false;
        seen.add(action.label);
        return true;
    });
}

/** A path without its last extension: `a/b.redis.pseudo` → `a/b.redis`. The stem a code file and its pseudocode share. */
const pathStem = (path: string): string => path.replace(/\.[^./]*$/, '');
/** A pseudocode file by its name (`.pseudo`), the convention that pairs it with code. */
export const isPseudoPath = (path: string): boolean => /\.pseudo$/i.test(path);
/**
 * The other side of a code file and its pseudocode, paired by name in the same folder (the whole path but the last
 * extension): `x/bucket.py` ↔ `x/bucket.pseudo`. From pseudocode, the code `prefer` names when it is a counterpart
 * (the code it was opened from), else the first. Null when there is none.
 */
export function pseudoPair(file: CodeFile, files: readonly CodeFile[], prefer?: CodeFile): CodeFile | null {
    const stem = pathStem(file.path);
    if (!isPseudoPath(file.path)) return files.find(f => f !== file && isPseudoPath(f.path) && pathStem(f.path) === stem) ?? null;
    const code = files.filter(f => f !== file && !isPseudoPath(f.path) && pathStem(f.path) === stem);
    return (prefer && code.includes(prefer) ? prefer : code[0]) ?? null;
}
/**
 * Pseudocode with no illustration of its own shows its code's: the same structure diagram (Visual Cue reveals it as
 * the learner writes) and recipe. Line-bound data (sections, annotations, locations) stays each file's own.
 * Unpaired files come back as they are.
 */
export function withPairedVisuals(files: readonly CodeFile[]): CodeFile[] {
    return files.map(file => {
        if (!isPseudoPath(file.path) || (file.structure && file.recipe && file.illustrations)) return file;
        const code = pseudoPair(file, files);
        if (!code || (!code.structure && !code.recipe && !code.illustrations)) return file;
        return {...file, ...(!file.structure && code.structure ? {structure: code.structure} : {}), ...(!file.recipe && code.recipe ? {recipe: code.recipe} : {}),
            ...(!file.illustrations && code.illustrations ? {illustrations: code.illustrations} : {})};
    });
}
