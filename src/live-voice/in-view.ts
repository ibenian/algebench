/** Which of the drawings on a scrolled page the learner has in front of them: the one with most of it in view. */
export interface Box { left: number; top: number; right: number; bottom: number }

const shownArea = (b: Box, frame: Box) =>
    Math.max(0, Math.min(b.right, frame.right) - Math.max(b.left, frame.left)) * Math.max(0, Math.min(b.bottom, frame.bottom) - Math.max(b.top, frame.top));

/** The first of the drawings with the largest area inside `frame`, null when none is. */
export function mostInView<T extends { box: Box }>(drawings: readonly T[], frame: Box): T | null {
    let best: T | null = null, most = 0;
    for (const d of drawings) {
        const area = shownArea(d.box, frame);
        if (area > most) { best = d; most = area; }
    }
    return best;
}
