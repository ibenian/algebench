// What a lesson's steps show from their code files: the Algorithm Recipe and the Illustration (structure diagram), read
// from the lesson as the Code panel reads them. No DOM: the scene tree's previews (step-preview.ts) and the scene's
// actions (scene-actions.ts) both read through here.

export type PreviewKind = 'recipe' | 'structure';

/** The slice of the lesson a preview reads: the step's code file, as the Code panel resolves it. */
export interface PreviewSpec {
    codeFiles?: { id: string; path: string; structure?: unknown; recipe?: unknown; locations?: { scene?: string; step?: string }[] }[];
    scenes?: { id?: string; codeRef?: { file?: string; fileExpr?: string }; steps?: { id?: string; codeRef?: { file?: string; fileExpr?: string } }[] }[];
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

export type Diagram = Record<string, unknown>;

/** A scene's visualizations of one kind, in lesson order (the scene's own code file, then each step's), each once:
 *  a file several steps show, or one drawn twice under two names, counts once, from the first step that shows it. */
export function sceneVisuals(spec: PreviewSpec, sceneIdx: number, kind: PreviewKind): {diagram: Diagram; path: string; step: number}[] {
    const steps = spec.scenes?.[sceneIdx]?.steps?.length ?? 0, seen = new Set<string>(), out: {diagram: Diagram; path: string; step: number}[] = [];
    for (let j = -1; j < steps; j++) {
        const file = stepCodeFile(spec, sceneIdx, j), diagram = file?.[kind] as Diagram | undefined;
        if (!file || !diagram) continue;
        const key = JSON.stringify(diagram);
        if (seen.has(key)) continue;
        // The scene's own file: from the first step that shows it, else the scene's base view (-1).
        let step = j;
        if (j < 0) for (let k = 0; k < steps; k++) if (stepCodeFile(spec, sceneIdx, k) === file) {step = k;break;}
        seen.add(key);out.push({diagram, path: file.path, step});
    }
    return out;
}

