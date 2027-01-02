/**
 * Short synthesized cues (no audio files), at the speech volume except for the independent live tool tick.
 *
 * - join / leave: as in a conference call, two soft notes a fifth apart, rising as a participant joins and falling
 *   as one leaves.
 * - achieve: microfeedback's (code-microfeedback.ts), unlike those on purpose: a quick, quieter sparkle of three
 *   bell-like notes rising up a major chord, so a celebration is never heard as someone joining.
 * - line: Type along's, a line typed exactly right (its ✓): one quick, light "ding" of two high notes, the smallest
 *   reward, quieter than achieve so a run of lines never tires the ear.
 * - reveal: Visual Cue's, an element of the structure diagram appearing: two soft rounded notes a fourth apart, lower
 *   and gentler than achieve's sparkle, so a reveal after a celebration is heard as its own small step.
 * - liveStart / liveEnd: the live voice's (live-voice/button.ts), three notes up as it connects and down as it ends.
 *   liveError: two low notes, the second a tritone down: it broke off, or never began.
 *   liveOpen: one very soft note in a long silence, the session is still open.
 *   liveClosing: the same kind of note, a fifth lower, again and again while the session is about to close.
 */

let ctx: AudioContext | null = null;
let heard: MediaStreamAudioDestinationNode | null = null;

/** The cues as a stream, for a video recording; null before the first. */
export const chimeStream = (): MediaStream | null => heard?.stream ?? null;

interface Cue {
    notes: readonly number[];
    /** Seconds between two notes, and how long each rings. */
    step: number; ring: number;
    attack?: number;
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
    /** C5, E5, G5, and back down: a line opening, a line closing. */
    liveStart: {notes: [523.3, 659.3, 784], step: 0.1, ring: 0.36, wave: 'triangle', peak: 0.14},
    liveEnd: {notes: [784, 659.3, 523.3], step: 0.1, ring: 0.36, wave: 'triangle', peak: 0.14},
    /** B4, F4: unlike the end's three, so a failure is not heard as a goodbye. */
    liveError: {notes: [493.9, 349.2], step: 0.18, ring: 0.4, wave: 'triangle', peak: 0.2},
    /** A short, quiet tick when the live voice calls a tool. */
    liveTool: {notes: [1250], step: 0, attack: 0.005, ring: 0.18, wave: 'sine', peak: 0.07},
    /** One low E5: barely there. */
    liveOpen: {notes: [659.3], step: 0, ring: 0.6, wave: 'sine', peak: 0.05},
    /** A4: liveOpen's, lower, and a little louder because low notes sound quieter. */
    liveClosing: {notes: [440], step: 0, ring: 0.6, wave: 'sine', peak: 0.07},
} as const satisfies Record<string, Cue>;

/** Unlock Web Audio during the click, before Live waits for the network. */
export function prepareChimes(): AudioContext | null {
    try {
        if (!ctx || ctx.state === 'closed') {
            ctx = new AudioContext();
            heard = ctx.createMediaStreamDestination();
        }
        if (ctx.state !== 'running') void ctx.resume().catch(() => {});
        return ctx;
    } catch { return null; }
}

export function playChime(kind: keyof typeof CUES): void {
    // Live uses its own audio output independently of chat read-aloud.
    const volume = kind === 'liveTool' ? 1 : (window.algebenchSpeechVolume?.() ?? 0.5);
    if (volume <= 0) return;
    const cue: Cue = CUES[kind];
    try {
        const ctx = prepareChimes();
        if (!ctx) return;
        const t0 = ctx.currentTime + 0.02, peak = cue.peak * volume;
        cue.notes.forEach((freq, i) => {
            const osc = ctx.createOscillator(), gain = ctx.createGain();
            osc.type = cue.wave;osc.frequency.value = freq;
            const at = t0 + i * cue.step;
            gain.gain.setValueAtTime(0, at);
            gain.gain.linearRampToValueAtTime(peak, at + (cue.attack ?? 0.012));
            gain.gain.exponentialRampToValueAtTime(0.0001, at + cue.ring);
            osc.connect(gain).connect(ctx.destination);
            if (heard) gain.connect(heard);
            osc.start(at);osc.stop(at + cue.ring + 0.03);
        });
    } catch { /* no audio here: what it marks is still shown */ }
}
