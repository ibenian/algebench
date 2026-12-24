/**
 * The microphone as the model hears it. While the app itself speaks (the chat's answer, the presenter) it is held: the
 * model hears silence, and what the learner says is recorded in the page. Once the app is done the model is given that
 * speech, and only then answers it. What is said while it is being given waits its turn behind it.
 *
 * When the learner said nothing meanwhile, the model can be given the last words the app spoke instead: only speech
 * wakes it from standby (a picture or a tone does not), and hearing a colleague finish is its cue to join in. It
 * hears them as they sound when their end is known in advance (cueNow), otherwise a recording of them afterwards.
 */
import { LOUD, speechParts } from '/live-voice/speech-parts.js';

/** At most this much of what was said is passed on, the latest: it takes as long to hear as it took to say. */
const MAX_S = 45;
/** The end of what the app said: enough to wake the model and to be heard as speech, short enough not to be waited for. */
const TAIL_S = 2;
/** The learner has spoken once the microphone was loud for this long while held: less may be an echo of the app. */
const SPOKE_MS = 600, LISTEN_MS = 100;
/** As loud as a voice at the microphone, whatever volume the app's own voice is set to. */
const TAIL_PEAK = 0.5;

export class HeldMic {
    /** What the session is given. */
    readonly stream: MediaStream;
    private readonly ctx = new AudioContext();
    private readonly out: MediaStreamAudioDestinationNode;
    private readonly live: GainNode;
    private recorder: MediaRecorder | null = null;
    private appRecorder: MediaRecorder | null = null;
    private cue = false;
    private readonly ear: AnalyserNode;
    private listening = 0;
    private loudMs = 0;
    private cueing: AudioNode[] = [];
    private tail: Float32Array = new Float32Array(0);
    private pending = new Float32Array(0);
    private playing: AudioBufferSourceNode | null = null;
    private held = false;
    private passing = false;
    private closed = false;

    /** `onHeard`: speech was kept and is on its way to the model. `appVoice`: the app's own speech; `onCue`: its last
     *  words are on their way to the model, for so many ms. */
    constructor(private readonly mic: MediaStream, private readonly onHeard?: () => void,
        private readonly appVoice?: () => MediaStream | null, private readonly onCue?: (ms: number) => void) {
        this.out = this.ctx.createMediaStreamDestination();
        this.live = this.ctx.createGain();
        this.ctx.createMediaStreamSource(mic).connect(this.live).connect(this.out);
        this.ear = this.ctx.createAnalyser();
        this.ctx.createMediaStreamSource(mic).connect(this.ear);
        this.stream = this.out.stream;
        void this.ctx.resume();
    }

    /** `cue`: on release, let the model hear the app's last words unless the learner has spoken. */
    hold(on: boolean, cue = false): void {
        if (on === this.held || this.closed) return;
        this.held = on;
        this.endCue();
        clearInterval(this.listening);
        this.cue = cue;
        if (on) {
            this.live.gain.value = 0;
            // The rest of what was being passed on waits for the app too.
            this.playing?.stop();
            if (!this.recorder) this.record();
            this.recordApp();
            this.loudMs = 0;
            this.listening = window.setInterval(() => { if (this.loud()) this.loudMs += LISTEN_MS; }, LISTEN_MS);
        } else if (!this.passing) void this.passOn();
    }

    /** Let the model hear the app from now until it is done; false when it cannot, or the learner has spoken and is to
     *  be answered instead. `volume`: the app's own, evened out here. */
    cueNow(volume: number): boolean {
        const voice = this.appVoice?.();
        if (!this.held || this.closed || !voice || !volume || this.loudMs >= SPOKE_MS) return false;
        const source = this.ctx.createMediaStreamSource(voice), gain = this.ctx.createGain();
        gain.gain.value = TAIL_PEAK / volume;
        source.connect(gain).connect(this.out);
        this.cueing = [source, gain];
        return true;
    }

    private endCue(): void {
        for (const node of this.cueing) node.disconnect();
        this.cueing = [];
    }

    private loud(): boolean {
        const samples = new Float32Array(this.ear.fftSize);
        this.ear.getFloatTimeDomainData(samples);
        return Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length) >= LOUD;
    }

    /** The app's last words once more: the model fell asleep as it was given them. */
    repeatCue(): void {
        if (this.held || this.closed || !this.tail.length) return;
        this.onCue?.(this.tail.length / this.ctx.sampleRate * 1000);
        const speech = this.tail;
        this.tail = new Float32Array(0);
        void this.play(speech);
    }

    close(): void {
        this.closed = true;
        clearInterval(this.listening);
        this.endCue();
        this.playing?.stop();
        if (this.recorder?.state === 'recording') this.recorder.stop();
        this.recorder = null;
        if (this.appRecorder?.state === 'recording') this.appRecorder.stop();
        this.appRecorder = null;
        this.pending = new Float32Array(0);
        void this.ctx.close();
    }

    private record(): void {
        try {
            this.recorder = new MediaRecorder(this.mic);
            this.recorder.start();
        } catch (e) { this.recorder = null; console.warn('[live voice] cannot keep what is said meanwhile:', e); }
    }

    private recordApp(): void {
        if (this.appRecorder?.state === 'recording') this.appRecorder.stop();
        this.appRecorder = null;
        const voice = this.appVoice?.();
        if (!voice) return;
        try {
            this.appRecorder = new MediaRecorder(voice);
            this.appRecorder.start();
        } catch (e) { this.appRecorder = null; console.warn('[live voice] cannot keep what the app says:', e); }
    }

    /** What was said since the last time; recording goes on. */
    private async take(): Promise<Float32Array> {
        const recorder = this.recorder;
        if (!recorder || recorder.state !== 'recording') return new Float32Array(0);
        const said = this.finish(recorder);
        this.record();
        return said;
    }

    /** The app's last words, as loud as a voice at the microphone; empty when it was not heard at all. */
    private async appTail(): Promise<Float32Array> {
        const recorder = this.appRecorder;
        this.appRecorder = null;
        if (!recorder || recorder.state !== 'recording') return new Float32Array(0);
        const tail = (await this.finish(recorder)).slice(-TAIL_S * this.ctx.sampleRate);
        const peak = tail.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
        return peak ? tail.map(v => v * TAIL_PEAK / peak) : tail;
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
            const cue = this.cue;
            this.cue = false;
            if (this.appRecorder) this.tail = await this.appTail().catch(() => new Float32Array(0));
            const tail = this.tail;
            if (this.closed || this.held) break;
            if (cue && !this.pending.length && tail.length) {
                this.onCue?.(tail.length / this.ctx.sampleRate * 1000);
                await this.play(tail);
                continue;
            }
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
