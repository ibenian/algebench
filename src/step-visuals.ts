// What a lesson's steps show from their code files: the Algorithm Recipe and the Illustration (structure diagram), read
// from the lesson as the Code panel reads them. No DOM: the scene tree's previews (step-preview.ts) and the scene's
// actions (scene-actions.ts) both read through here.

import { withoutIdentity } from '/visual-identity.js';
import { definitionAt } from '/code-symbols.js';

export type PreviewKind = 'recipe' | 'structure';

/** The slice of the lesson a preview reads: the step's code file, as the Code panel resolves it. */
export interface PreviewSpec {
    codeFiles?: { id: string; path: string; source?: string; structure?: unknown; recipe?: unknown; illustrations?: unknown; locations?: { scene?: string; step?: string; line?: number }[] }[];
    scenes?: { id?: string; codeRef?: { file?: string; fileExpr?: string }; steps?: { id?: string; title?: string; structure?: unknown; illustrations?: unknown; codeRef?: { file?: string; fileExpr?: string; line?: number; lineExpr?: string } }[] }[];
}

/** The code file a step shows: its own codeRef, else its scene's (as the Code panel follows it). Step -1: the scene's.
 *  A step whose file follows its run (codeRef.fileExpr, no file) shows the first file that has a place in that step. */
export function stepCodeFile(spec: PreviewSpec, sceneIdx: number, stepIdx: number) {
    const scene = spec.scenes?.[sceneIdx];
    const step = scene?.steps?.[stepIdx], ref = step ? step.codeRef : scene?.codeRef;
    if (ref?.fileExpr && !ref.file && step?.id)
        return spec.codeFiles?.find(f => f.locations?.some(l => l.scene === scene?.id && l.step === step.id)) ?? null;
    const file = step?.codeRef?.file ?? scene?.codeRef?.file;
    return file ? spec.codeFiles?.find(f => f.id === file) ?? null : null;
}

/** A definition's header on one line, without its colon: `def solve(n, k=2) -> int`. It ends at the colon outside every bracket. */
function signature(source: string, line: number): string {
    const text = source.split('\n').slice(line - 1).map(l => l.replace(/#.*$/, '').trim()).join(' ');
    let depth = 0, end = 0;
    for (; end < text.length; end++) {
        const c = text[end]!;
        if ('([{'.includes(c)) depth++;
        else if (')]}'.includes(c)) depth--;
        else if (c === ':' && !depth) break;
    }
    return text.slice(0, end).replace(/([([{]) +/g, '$1').replace(/,? +([)\]}])/g, '$1');
}

/** The top-level function (or class) a step is about, its signature, and the line it starts on: the one its run begins in, else the one
 *  holding the line its own codeRef names. Null when there is none (no code, a script, a language without `def`). */
export function stepFunction(spec: PreviewSpec, sceneIdx: number, stepIdx: number): {fileId: string; name: string; signature: string; line: number} | null {
    const scene = spec.scenes?.[sceneIdx], step = scene?.steps?.[stepIdx], file = stepCodeFile(spec, sceneIdx, stepIdx);
    if (!step || !file?.source) return null;
    const run = step.id && scene?.id ? file.locations?.filter(l => l.scene === scene.id && l.step === step.id) ?? [] : [];
    for (const {line} of run.length ? run : [{line: step.codeRef?.line}]) {
        // Up to the nearest line at the margin (a header's own closing bracket and comments aside): the function's
        // header, or that of the class or function around it; else the line is the script's own.
        const lines = file.source.split('\n');
        let at = line ?? 0;
        while (at > 0 && /^(\s|$|[)#])/.test(lines[at - 1] ?? '')) at--;
        const def = at > 0 ? definitionAt(file.source, at) : null;
        if (def) return {fileId: file.id, name: def.name, signature: signature(file.source, at), line: at};
    }
    return null;
}

/** The step whose row carries a code file's pictures: the first step that runs it (its line or file follows the run),
 *  else the first step that shows it. A step that only points into the file (an insight showing one line of the
 *  solution) does not take them from the step that plays the solution. -1 when no step shows the file. */
export function previewStep(spec: PreviewSpec, sceneIdx: number, file: object): number {
    const steps = spec.scenes?.[sceneIdx]?.steps ?? [];
    const showing = steps.map((_, k) => k).filter(k => stepCodeFile(spec, sceneIdx, k) === file);
    const runs = (k: number) => {const r = steps[k]?.codeRef;return !!(r?.lineExpr || r?.fileExpr);};
    return showing.find(runs) ?? showing[0] ?? -1;
}

export type Diagram = Record<string, unknown>;

/** The illustration a step carries itself (its `structure`), not its code file's; null without one. */
export function stepIllustration(spec: PreviewSpec | null | undefined, sceneIdx: number, stepIdx: number): Diagram | null {
    const d = spec?.scenes?.[sceneIdx]?.steps?.[stepIdx]?.structure;
    return d && typeof d === 'object' && !Array.isArray(d) ? d as Diagram : null;
}

/** The further illustrations a step or a code file lists beside its `structure`, in order; [] without any. */
export function moreIllustrations(of: {illustrations?: unknown} | null | undefined): Diagram[] {
    const list = of?.illustrations;
    return Array.isArray(list) ? list.filter((d): d is Diagram => !!d && typeof d === 'object' && !Array.isArray(d)) : [];
}

/** Every illustration a step carries itself: its `structure`, then its `illustrations`. */
export function stepIllustrations(spec: PreviewSpec | null | undefined, sceneIdx: number, stepIdx: number): Diagram[] {
    const own = stepIllustration(spec, sceneIdx, stepIdx);
    return [...(own ? [own] : []), ...moreIllustrations(spec?.scenes?.[sceneIdx]?.steps?.[stepIdx])];
}

/** Every visualization of one kind a code file has: its recipe, or its `structure`, then its `illustrations`. */
function fileVisuals(file: {structure?: unknown; recipe?: unknown; illustrations?: unknown} | null, kind: PreviewKind): Diagram[] {
    const first = file?.[kind] as Diagram | undefined;
    return [...(first ? [first] : []), ...(kind === 'structure' ? moreIllustrations(file) : [])];
}

/** What a step's row previews of one kind (the first of them): its own illustration, else its code file's, on the one step that carries it. */
export function previewDiagram(spec: PreviewSpec, sceneIdx: number, stepIdx: number, kind: PreviewKind): Diagram | null {
    const own = kind === 'structure' ? stepIllustrations(spec, sceneIdx, stepIdx)[0] : null;
    if (own) return own;
    const file = stepCodeFile(spec, sceneIdx, stepIdx);
    return file && previewStep(spec, sceneIdx, file) === stepIdx ? fileVisuals(file, kind)[0] ?? null : null;
}

/** A scene's visualizations of one kind, in lesson order (the scene's own code file, then each step's), each once:
 *  a file several steps show, or one drawn twice under two names, counts once, from the step previewStep names. A step's
 *  own illustration comes first at its step, with no path (it is the step's, not a file's). */
export function sceneVisuals(spec: PreviewSpec, sceneIdx: number, kind: PreviewKind): {diagram: Diagram; path: string; step: number}[] {
    const steps = spec.scenes?.[sceneIdx]?.steps?.length ?? 0, seen = new Set<string>(), out: {diagram: Diagram; path: string; step: number}[] = [];
    for (let j = -1; j < steps; j++) {
        const add = (diagram: Diagram, path: string, step: number) => {
            const key = JSON.stringify(withoutIdentity(diagram));
            if (!seen.has(key)) {seen.add(key);out.push({diagram, path, step});}
        };
        if (kind === 'structure') for (const d of stepIllustrations(spec, sceneIdx, j)) add(d, '', j);
        const file = stepCodeFile(spec, sceneIdx, j);
        if (!file) continue;
        // The scene's own file: from the first step that shows it, else the scene's base view (-1).
        const owner = previewStep(spec, sceneIdx, file), step = owner >= 0 ? owner : j;
        for (const d of fileVisuals(file, kind)) add(d, file.path, step);
    }
    return out;
}

