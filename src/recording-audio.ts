/**
 * The sound of a video recording (ui.ts): one track that everything heard is mixed into, so that a voice which starts or
 * ends while it records is in it from then until then.
 *
 * Each is taken from its source, never from the shared tab's sound: the browser cancels echo and noise in that, and the
 * live voice can go missing from it. The learner's microphone is recorded while Live Voice has it open, and only then
 * (nothing here opens a microphone), silent while it is muted there, and left out when they choose so (setRecordMic).
 */

export type LiveSpeaker = 'learner' | 'model';

const live = new Map<LiveSpeaker, MediaStream>();
let modelVolume = 1;
let changed: (() => void) | null = null;

const MIC_KEY = 'algebenchRecordMic';

/** Whether the learner's microphone is recorded: their choice, kept, and yes until they say no. */
export function recordsMic(): boolean {
    try { return localStorage.getItem(MIC_KEY) !== 'off'; } catch { return true; }
}

/** Takes effect at once, also in a recording under way. The live voice hears them either way. */
export function setRecordMic(on: boolean): void {
    try { localStorage.setItem(MIC_KEY, on ? 'on' : 'off'); } catch { /* not saved */ }
    changed?.();
}

/** A live voice session has this voice (LiveClient), or no longer has it. */
export function setLiveVoice(who: LiveSpeaker, stream: MediaStream | null): void {
    if (stream) live.set(who, stream); else live.delete(who);
    changed?.();
}

/** How loud the page plays the model: 0 while the app itself speaks. */
export function setLiveVolume(volume: number): void {
    modelVolume = volume;
    changed?.();
}

export interface RecordingAudio { track: MediaStreamTrack; stop(): void }

/** The app's own sounds have a stream from the first one on: looked for this often. */
const LOOK_MS = 200;

/**
 * `app`: the app's own sounds by name (its speech, its chimes), null while there has been none. One recording at a time.
 */
export function startRecordingAudio(app: Readonly<Record<string, () => MediaStream | null>>): RecordingAudio {
    const ctx = new AudioContext(), out = ctx.createMediaStreamDestination();
    // With nothing connected the track gives no sound at all, not silence: the recording's sound would start late.
    const silence = ctx.createConstantSource();
    silence.offset.value = 0;
    silence.connect(out);
    silence.start();
    const inputs = new Map<string, { stream: MediaStream; source: AudioNode; gain: GainNode }>();
    const put = (name: string, stream: MediaStream | null, volume = 1) => {
        let input = inputs.get(name);
        if (input && input.stream !== stream) {
            input.source.disconnect();
            input.gain.disconnect();
            inputs.delete(name);
            input = undefined;
        }
        if (!stream) return;
        if (!input) {
            const source = ctx.createMediaStreamSource(stream), gain = ctx.createGain();
            source.connect(gain).connect(out);
            inputs.set(name, input = { stream, source, gain });
        }
        input.gain.gain.value = volume;
    };
    const update = () => {
        for (const [name, stream] of Object.entries(app)) put(`app ${name}`, stream());
        put('learner', recordsMic() ? live.get('learner') ?? null : null);
        put('model', live.get('model') ?? null, modelVolume);
    };
    update();
    changed = update;
    const looking = setInterval(update, LOOK_MS);
    void ctx.resume();
    return {
        track: out.stream.getAudioTracks()[0]!,   // a stream destination always has one
        stop() {
            clearInterval(looking);
            if (changed === update) changed = null;
            void ctx.close();
        },
    };
}
