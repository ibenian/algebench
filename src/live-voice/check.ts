/**
 * After the live voice changes something, only that is read back from the app, and compared with what was asked: the
 * model hears whether it happened, instead of assuming it.
 */
export interface Check { ok: boolean; asked?: unknown; now?: unknown; note?: string }

/** `asked` and `now` by slider id. A slider stands on its nearest step, and never past its ends. */
export function checkSliders(asked: Readonly<Record<string, number>>, now: Readonly<Record<string, AlgeBenchSliderState | undefined>>): Check {
    const off = Object.keys(asked).filter(id => {
        const s = now[id];
        return !s || !(Math.abs(s.value - asked[id]!) <= (s.step ?? 0) / 2 + 1e-6);
    });
    if (!off.length) return { ok: true };
    const pick = <T>(from: (id: string) => T) => Object.fromEntries(off.map(id => [id, from(id)]));
    const past = off.some(id => now[id] && (asked[id]! > now[id]!.max || asked[id]! < now[id]!.min));
    return {
        ok: false, asked: pick(id => asked[id]), now: pick(id => now[id]?.value ?? 'no such slider now'),
        ...(past ? { note: `It goes only so far: ${off.map(id => `${id} from ${now[id]?.min} to ${now[id]?.max}`).join(', ')}.` } : {}),
    };
}

export function checkPlace(asked: { scene: number; step: number }, now: { scene?: number; step?: number }): Check {
    return asked.scene === now.scene && asked.step === now.step ? { ok: true } : { ok: false, asked, now };
}

/** A relative zoom has no absolute camera position, especially in orthographic mode. */
export function checkZoom(factor: unknown, apply: (factor: number) => number | null): Check {
    if (typeof factor !== 'number' || !Number.isFinite(factor) || factor <= 0 || factor === 1) {
        return { ok: false, note: 'No zoom change requested. Use a positive factor below 1 for out, above 1 for in.' };
    }
    const actual = apply(factor);
    if (actual === null) return { ok: false, note: 'The 3D camera is unavailable or still moving. Stop and tell the learner once.' };
    if (Math.abs(actual - factor) <= 1e-6 * factor && actual !== 1) return { ok: true, now: actual };
    return { ok: false, asked: factor, now: actual, note: 'Zoom limited. Report the actual factor once and stop.' };
}

/** Where the camera should stand and where it does, as [x, y, z]; near enough is within a fiftieth of the distance
 *  between it and what it looks at. */
export function checkCamera(asked: readonly number[], now: readonly number[], distance: number): Check {
    const away = Math.hypot(...asked.map((v, i) => v - now[i]!));
    return away <= Math.max(distance, 1e-6) / 50 ? { ok: true } : { ok: false, note: 'The 3D camera did not get there. Something else moved it, or the learner did.' };
}
