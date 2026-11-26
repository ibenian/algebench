/**
 * Join and leave signals, as in a conference call: two soft notes, rising as a participant joins and falling as one
 * leaves. Synthesized (no audio files), at the speech volume, and silent while speech is muted.
 */

let ctx: AudioContext | null = null;

/** C6 and G5 (a fifth apart): bright enough to notice over speech, soft enough not to startle. */
const NOTES = {join: [784, 1046.5], leave: [1046.5, 784]} as const;

export function playChime(kind: keyof typeof NOTES): void {
    const volume = window.algebenchSpeechVolume?.() ?? 0.5;
    if (volume <= 0) return;
    try {
        ctx ??= new AudioContext();
        if (ctx.state === 'suspended') void ctx.resume();
        const t0 = ctx.currentTime + 0.02, peak = 0.18 * volume;
        NOTES[kind].forEach((freq, i) => {
            const osc = ctx!.createOscillator(), gain = ctx!.createGain();
            osc.type = 'sine';osc.frequency.value = freq;
            const at = t0 + i * 0.13;
            gain.gain.setValueAtTime(0, at);
            gain.gain.linearRampToValueAtTime(peak, at + 0.015);
            gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.42);
            osc.connect(gain).connect(ctx!.destination);
            osc.start(at);osc.stop(at + 0.45);
        });
    } catch { /* no audio here: the strip still shows who joined */ }
}
