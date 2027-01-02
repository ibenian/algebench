/**
 * The microphone as the model hears it. While the app itself speaks (the chat's answer, the presenter) it is held: the
 * model hears silence, and what the learner says is recorded in the page. Once the app is done the model is given that
 * speech, and only then answers it. What is said while it is being given waits its turn behind it.
 *
 * The model is never given what the app says: through the microphone it is the learner's to it. It reads it (unheard.ts).
 * The one exception is `tell`: an open session takes no text, and only a voice wakes it from standby.
 */
import { speechParts } from '/live-voice/speech-parts.js';

/** At most this much of what was said is passed on, the latest: it takes as long to hear as it took to say. */
const MAX_S = 45;

export class HeldMic {
    /** What the session is given. */
    readonly stream: MediaStream;
    private readonly ctx = new AudioContext();
    private readonly out: MediaStreamAudioDestinationNode;
    private readonly live: GainNode;
    private recorder: MediaRecorder | null = null;
    private pending = new Float32Array(0);
    private playing: AudioBufferSourceNode | null = null;
    private held = false;
    private passing = false;
    private closed = false;

    /** `onHeard`: speech was kept and is on its way to the model. */
    constructor(private readonly mic: MediaStream, private readonly onHeard?: () => void) {
        this.out = this.ctx.createMediaStreamDestination();
        this.live = this.ctx.createGain();
        this.ctx.createMediaStreamSource(mic).connect(this.live).connect(this.out);
        this.stream = this.out.stream;
        void this.ctx.resume();
    }

    /** While held, the model hears nothing. */
    hold(on: boolean): void {
        if (on === this.held || this.closed) return;
        this.held = on;
        if (on) {
            this.live.gain.value = 0;
            // The rest of what was being passed on waits for the app too.
            this.playing?.stop();
            if (!this.recorder) this.record();
        } else if (!this.passing) void this.passOn();
    }

    /** Say this to the model alone, in place of the learner, who does not hear it and is not heard from here on. */
    async tell(words: ArrayBuffer): Promise<void> {
        const sound = await this.ctx.decodeAudioData(words);
        if (this.closed) return;
        this.live.gain.value = 0;
        const source = this.ctx.createBufferSource();
        source.buffer = sound;
        source.connect(this.out);
        await new Promise<void>(resolve => { source.onended = () => { resolve(); }; source.start(); });
    }

    close(): void {
        this.closed = true;
        this.playing?.stop();
        if (this.recorder?.state === 'recording') this.recorder.stop();
        this.recorder = null;
        this.pending = new Float32Array(0);
        void this.ctx.close();
    }

    private record(): void {
        try {
            this.recorder = new MediaRecorder(this.mic);
            this.recorder.start();
        } catch (e) { this.recorder = null; console.warn('[live voice] cannot keep what is said meanwhile:', e); }
    }

    /** What was said since the last time; recording goes on. */
    private async take(): Promise<Float32Array> {
        const recorder = this.recorder;
        if (!recorder || recorder.state !== 'recording') return new Float32Array(0);
        const said = this.finish(recorder);
        this.record();
        return said;
    }

    /** Stop a recording and return the speech in it. */
    private async finish(recorder: MediaRecorder): Promise<Float32Array> {
        const parts: Blob[] = [];
        const stopped = new Promise<void>(resolve => { recorder.onstop = () => { resolve(); }; });
        recorder.ondataavailable = e => { parts.push(e.data); };
        recorder.stop();
        await stopped;
        const sound = await this.ctx.decodeAudioData(await new Blob(parts).arrayBuffer());
        return speechParts(sound.getChannelData(0), sound.sampleRate);
    }

    private async passOn(): Promise<void> {
        this.passing = true;
        while (!this.held && !this.closed) {
            const said = await this.take().catch((e: unknown) => {
                if (!this.closed) console.warn('[live voice] what was said meanwhile is lost:', e);
                return new Float32Array(0);
            });
            if (this.closed) break;
            if (said.length) {
                const all = new Float32Array(this.pending.length + said.length);
                all.set(this.pending);
                all.set(said, this.pending.length);
                this.pending = all.slice(-MAX_S * this.ctx.sampleRate);
            }
            if (this.held) break;
            if (!this.pending.length) {
                if (this.recorder?.state === 'recording') this.recorder.stop();
                this.recorder = null;
                this.live.gain.value = 1;
                break;
            }
            this.onHeard?.();
            this.pending = this.pending.slice(await this.play(this.pending));
        }
        this.passing = false;
    }

    /** Give the model this speech; how much of it was given, less than all when the app speaks again. */
    private async play(speech: Float32Array): Promise<number> {
        const sound = this.ctx.createBuffer(1, speech.length, this.ctx.sampleRate);
        sound.getChannelData(0).set(speech);
        const source = this.playing = this.ctx.createBufferSource();
        source.buffer = sound;
        source.connect(this.out);
        const from = this.ctx.currentTime;
        await new Promise<void>(resolve => { source.onended = () => { resolve(); }; source.start(); });
        this.playing = null;
        return this.held ? Math.round((this.ctx.currentTime - from) * this.ctx.sampleRate) : speech.length;
    }
}
