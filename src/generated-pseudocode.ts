/**
 * The lifecycle of AI-generated pseudocode for a code file, apart from the panel that shows it. It belongs to the lesson:
 * written once, it is kept with it (pseudocode-store.ts, by lesson and code file) and used again on every later visit.
 *
 * - add: a generation, first or again, is the file's pseudocode from now on, as a pseudocode CodeFile named after its
 *   code (`bucket.py` → `bucket.pseudo`), so it pairs with it like an authored one;
 * - save: kept with the lesson, over the one there was;
 * - discard: gone, from the page and from the store: the file is back to having none;
 * - restore: on a later visit, the kept one is the file's pseudocode again, when it was written for its current source.
 *
 * Authored pseudocode never passes through here, and the lesson's own JSON is never written.
 */
import type { CodeFile } from '/code-panel-model.js';
import { PROOF_LANGUAGE } from '/proof-text.js';
import { pseudocodeWhere, sourceKeyOf, type GeneratedPseudocodeContent, type PseudocodeStore } from '/pseudocode-store.js';

/** The suffix that marks a generated file's id (`<code id>~pseudo`). */
export const GENERATED_SUFFIX = '~pseudo';

/** `code` may also be a proof standing in for a source file (proof-text.ts proofSource): what is written is then its proof text. */
export function pseudocodeFileFor(code: CodeFile, content: GeneratedPseudocodeContent): CodeFile {
    return {id: code.id + GENERATED_SUFFIX, ...(code.proof ? {path: code.path, language: PROOF_LANGUAGE, proof: code.proof}
        : {path: code.path.replace(/\.[^./]*$/, '') + '.pseudo', language: 'pseudocode'}), source: content.pseudocode,
        ...(content.sections.length ? {sections: content.sections} : {}), ...(content.annotations?.length ? {annotations: content.annotations} : {})};
}

export interface GeneratedPseudocode {
    /** This code's generated pseudocode, if any. */
    get(code: CodeFile): CodeFile | undefined;
    /** Whether a file is generated pseudocode (by id): Regenerate and × are only for these. */
    isGenerated(file: CodeFile): boolean;
    /** A generation for this code: its pseudocode from now on, in place of any before it. */
    add(code: CodeFile, content: GeneratedPseudocodeContent): CodeFile;
    /** Keep what is there now with the lesson. Rejects when the browser won't store it: it then lasts as long as the page. */
    save(code: CodeFile): Promise<void>;
    discard(code: CodeFile): Promise<void>;
    /** The one there is, else the one kept for this source; undefined when none. */
    restore(code: CodeFile): Promise<CodeFile | undefined>;
}

export function createGeneratedPseudocode(store: PseudocodeStore, lesson: () => string, now: () => number = Date.now): GeneratedPseudocode {
    const memory = new Map<string, {file: CodeFile; content: GeneratedPseudocodeContent}>(), discarded = new Set<string>();
    const place = (code: CodeFile) => ({lesson: lesson(), path: code.path});
    const key = (code: CodeFile) => `${pseudocodeWhere(place(code))}|${sourceKeyOf(code.source)}`;
    const add = (code: CodeFile, content: GeneratedPseudocodeContent) => {
        const file = pseudocodeFileFor(code, content);
        memory.set(key(code), {file, content: structuredClone(content)});discarded.delete(key(code));
        return file;
    };
    return {
        get: code => memory.get(key(code))?.file,
        isGenerated: file => file.id.endsWith(GENERATED_SUFFIX) && [...memory.values()].some(m => m.file.id === file.id),
        add,
        async save(code) {
            const held = memory.get(key(code));
            if (!held) return;
            await store.save({...place(code), where: pseudocodeWhere(place(code)), sourceKey: sourceKeyOf(code.source),
                content: structuredClone(held.content), savedAt: now()});
        },
        async discard(code) {
            memory.delete(key(code));discarded.add(key(code));   // not brought back on this page, even if the store fails
            await store.delete(place(code));
        },
        async restore(code) {
            const at = place(code), where = key(code), held = memory.get(where);
            if (held) return held.file;
            if (discarded.has(where)) return undefined;
            const rec = await store.get(at);
            // Written, discarded, or another lesson opened, while the store was read.
            if (key(code) !== where) return undefined;
            if (!rec || rec.sourceKey !== sourceKeyOf(code.source) || memory.has(where) || discarded.has(where)) return memory.get(where)?.file;
            return add(code, rec.content);
        },
    };
}
