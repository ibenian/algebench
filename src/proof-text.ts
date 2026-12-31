/**
 * Proof text: a proof told in plain words, line by line, as pseudocode tells a program (docs/pseudocode-language.md,
 * "Proof texts"), so it can be read and typed along in the Code panel. It belongs to one proof, never to code.
 *
 * It is a code file with `proof`, the proof's id, and language `proof`: one in the lesson's codeFiles is used as it is;
 * a missing one is generated, from the proof object itself, through the same steps as pseudocode. For that the proof
 * stands in for the source file (proofSource): its text, with a section for its goal and one for each of its steps. The
 * proof text has the same section ids, so a line of it and a step of the proof always lead to each other.
 */
import type { CodeAnnotation, CodeFile } from '/types/lesson.js';
import type { Proof } from '/proof.js';

/** The section that states the claim: the proof's goal. */
export const GOAL_SECTION = 'proof-goal';
export const PROOF_LANGUAGE = 'proof';

export const isProofText = (file: Pick<CodeFile, 'proof'> | null | undefined): boolean => !!file?.proof;

/** What a proof is known by: its id, or for one with none its title. */
export const proofIdOf = (proof: Proof): string => proof.id || proof.title || '';

/** The section id of each of the proof's steps, by its place: the step's own id, or one from its place when it has none of its own. */
export function stepSections(proof: Proof): string[] {
    const seen = new Set([GOAL_SECTION]);
    return (proof.steps ?? []).map((step, i) => {
        const own = (step.id ?? '').replace(/[\s`]+/g, '-'), id = own && !seen.has(own) ? own : `step-${i + 1}`;
        seen.add(id);
        return id;
    });
}

/** The step a section stands for, by its place; -1 for the goal, null for neither. */
export function stepOfSection(proof: Proof, section: string | undefined): number | null {
    if (section === GOAL_SECTION) return -1;
    const at = section === undefined ? -1 : stepSections(proof).indexOf(section);
    return at < 0 ? null : at;
}

/** The section holding a line (1-based), if any. */
export const sectionOfLine = (file: Pick<CodeFile, 'sections'>, line: number): string | undefined =>
    file.sections?.find(s => line >= s.from && line <= s.to)?.id;

const SYMBOLS: Record<string, string> = {le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', to: '→', in: '∈', cdot: '·', times: '×', sum: '∑', infty: '∞'};
/** A label as a title shown without math: its $…$ in plain characters. */
export const plainLabel = (label: string): string => label.replace(/\$/g, '').replace(/\\([A-Za-z]+)/g, (_, w: string) => SYMBOLS[w] ?? '')
    .replace(/[{}]|\\/g, '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();

const oneLine = (text: string) => text.replace(/\s*\n\s*/g, ' ').trim();

/** The proof as the source its text is written from: a line for each part, and a section over each step's. `clean` tidies its LaTeX. */
export function proofSource(proof: Proof, clean: (tex: string) => string = t => t): CodeFile {
    const id = proofIdOf(proof), lines: string[] = [], sections: NonNullable<CodeFile['sections']> = [];
    const add = (section: string, title: string, rows: string[]) => {
        const from = lines.length + 1;
        lines.push(...rows);
        sections.push({id: section, title, from, to: lines.length});
    };
    const head = [`Proof: ${oneLine(proof.title || id)}`, ...(proof.technique ? [`Technique: ${proof.technique}${proof.techniqueHint ? `. ${oneLine(proof.techniqueHint)}` : ''}`] : []),
        ...(proof.goal ? [`Goal: ${oneLine(clean(proof.goal))}`] : [])];
    add(GOAL_SECTION, 'The claim', head);
    const ids = stepSections(proof);
    (proof.steps ?? []).forEach((step, i) => add(ids[i]!, plainLabel(step.label ?? '') || `Step ${i + 1}`, [
        `${i + 1}. [${step.type || 'step'}] ${oneLine(step.label ?? '')}`,
        ...(step.math ? [`   Math: ${oneLine(clean(step.math))}`] : []),
        ...(step.justification ? [`   Because: ${oneLine(clean(step.justification))}`] : []),
        ...(step.explanation ? [`   Note: ${oneLine(clean(step.explanation))}`] : []),
    ]));
    return {id: `proof:${id}`, path: `proofs/${id.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'proof'}.proof`,
        language: PROOF_LANGUAGE, source: lines.join('\n'), sections, proof: id} as CodeFile;
}

/** What each section of a proof text says in the proof itself, in its own notation: a note over the section's lines. */
export function proofNotes(file: Pick<CodeFile, 'sections'>, proof: Proof): CodeAnnotation[] {
    return (file.sections ?? []).flatMap(({id, from, to}) => {
        const at = stepOfSection(proof, id);
        if (at === null) return [];
        const step = at < 0 ? null : proof.steps?.[at];
        const text = step ? [`**${at + 1}. ${step.label ?? ''}**`, step.math ? `$$${step.math}$$` : '', step.justification ?? '']
            : [`**${proof.title ?? 'The claim'}**`, proof.goal ?? ''];
        return [{line: from, endLine: to, text: text.filter(Boolean).join('\n\n')}];
    });
}
