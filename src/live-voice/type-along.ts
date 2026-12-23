import { elementIds, normalizeDiagram } from '/structure/model.js';
import type { StructureSurface } from '/structure/ask-message.js';

/** Only disclose elements already visible. Full display and earned progress are separate. */
export function visualProgress(surfaces: readonly StructureSurface[]) {
    return surfaces.filter(s => s.visible && s.where.startsWith('Visual Cue')).map(s => {
        const model = normalizeDiagram(s.diagram);
        const ids = new Set(elementIds(model));
        const given = new Set(model.diagram?.given ?? []);
        const revealed = [...new Set(s.revealed)].filter(id => ids.has(id));
        const shown = s.mode === 'full' ? [...ids] : revealed;
        return {
            kind: s.recipe ? 'Algorithm Recipe' : 'Illustration', file: s.path,
            title: s.title || (s.diagram as {title?: string} | null)?.title,
            mode: s.mode, total: ids.size, revealed: revealed.length,
            initially_shown: revealed.filter(id => given.has(id)).length,
            unlocked_elements: revealed.filter(id => !given.has(id)).slice(-40),
            visible_count: shown.length, visible_elements: shown.slice(-40),
        };
    });
}

/** Default to text even when Live uses look after an ambiguous request. */
export function typeAlongNeedsPicture(target: unknown): boolean {
    return target === 'typealong';
}
