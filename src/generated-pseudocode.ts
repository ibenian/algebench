/**
 * The lifecycle of AI-generated pseudocode for a code file, apart from the panel that shows it:
 *
 * - generated: kept in memory, for this page, as a pseudocode CodeFile named after its code (`bucket.py` →
 *   `bucket.pseudo`), so it pairs with it like an authored one;
 * - pin: saved in the store for the lesson and file, overwriting what was pinned there;
 * - unpin: removed from the store, still shown from memory;
 * - discard: dropped from memory only; the pinned record stays, and is not brought back on this page (generating again
 *   and pinning overwrites it);
 * - restore: in a new session, the pinned record becomes the in-memory copy again, when it was written for the
 *   file's current source.
 *
 * Authored pseudocode never passes through here. Nothing is written to the lesson or its files.
 */
import type { CodeFile } from '/code-panel-model.js';
import { pseudocodeWhere, sourceKeyOf, type GeneratedPseudocodeContent, type PseudocodeStore } from '/pseudocode-store.js';

/** The suffix that marks a generated file's id (`<code id>~pseudo`). */
export const GENERATED_SUFFIX = '~pseudo';

export function pseudocodeFileFor(code: CodeFile, content: GeneratedPseudocodeContent): CodeFile {
    return {id: code.id + GENERATED_SUFFIX, path: code.path.replace(/\.[^./]*$/, '') + '.pseudo', language: 'pseudocode', source: content.pseudocode,
        ...(content.sections.length ? {sections: content.sections} : {}), ...(content.annotations?.length ? {annotations: content.annotations} : {})};
}

export interface GeneratedPseudocode {
    /** The in-memory pseudocode for this code, if any. */
    get(code: CodeFile): CodeFile | undefined;
    /** Whether a file is generated pseudocode (by id): the pin and discard controls are only for these. */
    isGenerated(file: CodeFile): boolean;
    /** A fresh generation for this code: now the in-memory copy (not pinned until pinned). */
    add(code: CodeFile, content: GeneratedPseudocodeContent): CodeFile;
    /** Whether the in-memory copy is the one pinned for this code. */
    isPinned(code: CodeFile): Promise<boolean>;
    pin(code: CodeFile): Promise<void>;
    unpin(code: CodeFile): Promise<void>;
    discard(code: CodeFile): void;
    /** The in-memory copy, else the pinned one for this source (unless discarded on this page); undefined when none. */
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
        async isPinned(code) {
            const held = memory.get(key(code)), rec = held ? await store.get(place(code)) : null;
            return !!held && !!rec && rec.sourceKey === sourceKeyOf(code.source) && rec.content.pseudocode === held.content.pseudocode;
        },
        async pin(code) {
            const held = memory.get(key(code));
            if (!held) return;
            await store.save({...place(code), where: pseudocodeWhere(place(code)), sourceKey: sourceKeyOf(code.source),
                content: structuredClone(held.content), savedAt: now()});
        },
        async unpin(code) { await store.delete(place(code)); },
        discard(code) { memory.delete(key(code));discarded.add(key(code)); },
        async restore(code) {
            const held = memory.get(key(code));
            if (held) return held.file;
            if (discarded.has(key(code))) return undefined;
            const rec = await store.get(place(code));
            if (!rec || rec.sourceKey !== sourceKeyOf(code.source) || memory.has(key(code)) || discarded.has(key(code))) return memory.get(key(code))?.file;
            return add(code, rec.content);
        },
    };
}
