/** The spoken parts of a recording, the silence between them left out, so that what was said is passed on without the wait. */
const WINDOW_S = 0.03;
/** Louder than this is speech: the microphone's own noise and echo suppression leave the rest quieter. */
export const LOUD = 0.012;
/** Shorter sounds are a cough or a click, or what is left of the app's own voice. */
const MIN_SPEECH_S = 0.2;
/** Kept around each part, so that no word loses its start or end. */
const PAD_S = 0.3;

export function speechParts(samples: Float32Array, rate: number): Float32Array<ArrayBuffer> {
    const size = Math.max(1, Math.round(WINDOW_S * rate)), pad = Math.round(PAD_S * rate);
    const parts: { from: number; to: number; loud: number }[] = [];
    for (let at = 0; at < samples.length; at += size) {
        const end = Math.min(samples.length, at + size);
        let sum = 0;
        for (let i = at; i < end; i++) sum += samples[i]! ** 2;
        if (Math.sqrt(sum / (end - at)) < LOUD) continue;
        const from = Math.max(0, at - pad), to = Math.min(samples.length, end + pad), last = parts.at(-1);
        if (last && from <= last.to) { last.to = to; last.loud += end - at; } else parts.push({ from, to, loud: end - at });
    }
    const kept = parts.filter(p => p.loud >= MIN_SPEECH_S * rate);
    const out = new Float32Array(kept.reduce((n, p) => n + p.to - p.from, 0));
    let at = 0;
    for (const p of kept) { out.set(samples.subarray(p.from, p.to), at); at += p.to - p.from; }
    return out;
}
