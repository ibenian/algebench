/**
 * Short synthesized cues (no audio files), at the speech volume and silent while speech is muted.
 *
 * - join / leave: as in a conference call, two soft notes a fifth apart, rising as a participant joins and falling
 *   as one leaves.
 * - achieve: microfeedback's (code-microfeedback.ts), unlike those on purpose: a quick, quieter sparkle of three
 *   bell-like notes rising up a major chord, so a celebration is never heard as someone joining.
 * - line: Type along's, a line typed exactly right (its ✓): one quick, light "ding" of two high notes, the smallest
 *   reward, quieter than achieve so a run of lines never tires the ear.
 * - reveal: Visual Cue's, an element of the structure diagram appearing: two soft rounded notes a fourth apart, lower
 *   and gentler than achieve's sparkle, so a reveal after a celebration is heard as its own small step.
 */

let ctx: AudioContext | null = null;

interface Cue {
    notes: readonly number[];
    /** Seconds between two notes, and how long each rings. */
    step: number; ring: number;
    wave: OscillatorType;
    /** How loud, at full speech volume. */
    peak: number;
}

const CUES = {
    /** G5 and C6: bright enough to notice over speech, soft enough not to startle. */
    join: {notes: [784, 1046.5], step: 0.13, ring: 0.42, wave: 'sine', peak: 0.18},
    leave: {notes: [1046.5, 784], step: 0.13, ring: 0.42, wave: 'sine', peak: 0.18},
    /** E6, G♯6, B6: a fast major arpeggio, a triangle wave's bell, short and soft: a small moment. */
    achieve: {notes: [1318.5, 1661.2, 1975.5], step: 0.065, ring: 0.3, wave: 'triangle', peak: 0.09},
    /** G6 then C7, almost together: a light ding, sine, soft. */
    line: {notes: [1568, 2093], step: 0.045, ring: 0.2, wave: 'sine', peak: 0.06},
    /** D6, G6: a rounded "here it is", sine, soft. */
    reveal: {notes: [1174.7, 1568], step: 0.08, ring: 0.38, wave: 'sine', peak: 0.08},
} as const satisfies Record<string, Cue>;

export function playChime(kind: keyof typeof CUES): void {
    const volume = window.algebenchSpeechVolume?.() ?? 0.5;
    if (volume <= 0) return;
    const cue: Cue = CUES[kind];
    try {
        ctx ??= new AudioContext();
        if (ctx.state === 'suspended') void ctx.resume();
        const t0 = ctx.currentTime + 0.02, peak = cue.peak * volume;
        cue.notes.forEach((freq, i) => {
            const osc = ctx!.createOscillator(), gain = ctx!.createGain();
            osc.type = cue.wave;osc.frequency.value = freq;
            const at = t0 + i * cue.step;
            gain.gain.setValueAtTime(0, at);
            gain.gain.linearRampToValueAtTime(peak, at + 0.012);
            gain.gain.exponentialRampToValueAtTime(0.0001, at + cue.ring);
            osc.connect(gain).connect(ctx!.destination);
            osc.start(at);osc.stop(at + cue.ring + 0.03);
        });
    } catch { /* no audio here: what it marks is still shown */ }
}
