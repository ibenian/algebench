/**
 * A live voice session with Gemini Live Duplex, from the browser to Google over WebRTC: the microphone and the model's
 * voice as audio tracks, everything else as JSON on the `events` data channel. Plain fetch and RTCPeerConnection, no SDK.
 *
 * Generic on purpose (docs/live-voice-plan.md moves it to gemini-live-tools): the app says how to get a session from
 * its server and which tools it answers. A connected session is billed per minute, silence included, so every way out
 * of one goes through `stop`. An app that ends one nobody uses (silence.ts) needs no limit; another gives `maxMs`.
 */
import { HeldMic } from '/live-voice/held-mic.js';
import { setLiveVoice, setLiveVolume } from '/recording-audio.js';
import { answerToolCall, type LiveEvent, type ToolHandler } from '/live-voice/tool-calls.js';

const API = 'https://generativelanguage.googleapis.com/v1beta';
const CONNECT_MS = 20_000;
/** An allowed microphone opens in a second or two; one still silent after this is stuck, often a Bluetooth headset. */
const MIC_MS = 10_000;
/** The same while the browser may be asking the learner, who needs time to answer. */
const MIC_PROMPT_MS = 60_000;
/** How long to look for network routes before offering the ones found. */
const ICE_MS = 2_000;
/** How long a session told to end has to say it did, before the connection is closed anyway. */
const COMPLETE_MS = 3_000;

export type LiveState = 'idle' | 'connecting' | 'live' | 'ending';
export interface LiveSession { interactionId: string; authToken: string }

export interface LiveClientOptions {
    openSession: () => Promise<LiveSession>;
    tools: Readonly<Record<string, ToolHandler>>;
    /** End every session after this long. */
    maxMs?: number;
    /** `reason` says why a session ended or never started; empty when the learner ended it. */
    onState?: (state: LiveState, reason: string) => void;
    /** What the learner said while the microphone was held is now given to the model. */
    onHeard?: () => void;
    /** The app's own speech, whose last words the model may be given as its cue; `onCue`: it is given them, for so many ms. */
    appVoice?: () => MediaStream | null;
    onCue?: (ms: number) => void;
    /** Every event, both ways: for a log. */
    onEvent?: (direction: 'in' | 'out', event: LiveEvent) => void;
}

const sleep = (ms: number) => new Promise<void>(resolve => { setTimeout(resolve, ms); });

function iceReady(pc: RTCPeerConnection): Promise<void> {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    const complete = new Promise<void>(resolve => {
        pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') resolve(); });
    });
    return Promise.race([complete, sleep(ICE_MS)]);
}

async function micAllowed(): Promise<boolean> {
    try {
        return (await navigator.permissions.query({ name: 'microphone' as PermissionName })).state === 'granted';
    } catch { return false; }   // a browser that cannot say: assume it will ask
}

const MIC_ERRORS: Readonly<Record<string, string>> = {
    NotAllowedError: 'The microphone is not allowed.',
    NotFoundError: 'No microphone was found.',
    NotReadableError: 'The microphone could not be opened. Another app may be using it.',
};

export class LiveClient {
    private state: LiveState = 'idle';
    private pc: RTCPeerConnection | null = null;
    private events: RTCDataChannel | null = null;
    private mic: MediaStream | null = null;
    private held: HeldMic | null = null;
    private readonly audio = new Audio();
    private timer = 0;
    private completed: (() => void) | null = null;
    /** Goes up with each start and each close, so work awaited for an earlier session knows it is over. */
    private run = 0;

    constructor(private readonly options: LiveClientOptions) {
        this.audio.autoplay = true;
        // A closing page must not leave a session billing until the server notices.
        window.addEventListener('pagehide', () => { this.send({ event_type: 'interaction.complete' }); this.close(''); });
    }

    async start(): Promise<void> {
        if (this.state !== 'idle') return;
        const run = ++this.run;
        const over = () => run !== this.run;
        this.setState('connecting');
        try {
            const micMs = await micAllowed() ? MIC_MS : MIC_PROMPT_MS;
            if (over()) return;
            this.timer = window.setTimeout(() => this.close(
                'The microphone did not open. End other voice calls, reconnect the headset or choose another microphone, then try again.',
            ), micMs);
            const mic = await navigator.mediaDevices.getUserMedia({
                audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
            });
            if (over()) { mic.getTracks().forEach(t => t.stop()); return; }
            this.mic = mic;
            setLiveVoice('learner', mic);
            this.held = new HeldMic(mic, this.options.onHeard, this.options.appVoice, this.options.onCue);
            // From here, not from the start: the microphone has its own limit above.
            clearTimeout(this.timer);
            this.timer = window.setTimeout(() => this.close('Connecting took too long.'), CONNECT_MS);
            // Only now that there is a microphone: a refused one costs no session.
            const session = await this.options.openSession();
            if (over()) return;
            await this.connect(session, over);
        } catch (e) {
            if (over()) return;
            const mic = e instanceof DOMException && !this.mic ? MIC_ERRORS[e.name] : undefined;
            this.close(mic ?? (e instanceof Error ? e.message : String(e)));
        }
    }

    /** End the session: ask Google to complete it, then close. */
    async stop(reason = ''): Promise<void> {
        if (this.state === 'connecting') { this.close(reason); return; }
        if (this.state !== 'live') return;
        const run = this.run;
        this.setState('ending');
        this.mic?.getTracks().forEach(t => t.stop());
        const completed = new Promise<void>(resolve => { this.completed = resolve; });
        this.send({ event_type: 'interaction.complete' });
        await Promise.race([completed, sleep(COMPLETE_MS)]);
        if (run === this.run) this.close(reason);
    }

    setMuted(muted: boolean): void {
        this.mic?.getAudioTracks().forEach(t => { t.enabled = !muted; });
    }

    /** While held, the model hears nothing; what the learner says is kept, and given to it afterwards. */
    holdMic(on: boolean, cue = false): void { this.held?.hold(on, cue); }

    /** Let it hear the app's last words as they sound (HeldMic.cueNow). */
    cueNow(volume: number): boolean { return this.held?.cueNow(volume) ?? false; }

    repeatCue(): void { this.held?.repeatCue(); }

    /** Put a picture in the model's view: a base64 JPEG, under 48 KiB, at most one a second. */
    showPicture(jpeg: string): boolean { return this.send({ event_type: 'input.video.append', mime_type: 'image/jpeg', data: jpeg }); }

    /** How loud the model speaks, 0 to 1. */
    setVolume(volume: number): void { this.audio.volume = volume; setLiveVolume(volume); }

    private async connect({ interactionId, authToken }: LiveSession, over: () => boolean): Promise<void> {
        const pc = this.pc = new RTCPeerConnection();
        // Two channels named `events`: ours, which the offer must have and which carries what we send, and one Google
        // opens, which carries what it sends.
        const listen = (channel: RTCDataChannel) => {
            channel.binaryType = 'arraybuffer';
            channel.onmessage = e => { void this.receive(e.data); };
            channel.onclose = () => { if (!over()) this.close('The connection was closed.'); };
        };
        listen(this.events = pc.createDataChannel('events'));
        pc.ondatachannel = e => listen(e.channel);
        pc.onconnectionstatechange = () => {
            if (!over() && pc.connectionState === 'failed') this.close('The connection was lost.');
        };
        pc.ontrack = e => {
            const voice = e.streams[0] ?? new MediaStream([e.track]);
            this.audio.srcObject = voice;
            setLiveVoice('model', voice);
            this.audio.play().catch(() => { if (!over()) void this.stop('The browser blocked the sound.'); });
        };
        const heard = this.held!.stream;
        for (const track of heard.getAudioTracks()) pc.addTrack(track, heard);   // start() has just set it
        await pc.setLocalDescription(await pc.createOffer());
        await iceReady(pc);
        if (over()) return;
        const res = await fetch(`${API}/interactions/${encodeURIComponent(interactionId)}:webrtc?auth_token=${encodeURIComponent(authToken)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ offer_sdp: pc.localDescription!.sdp }),   // set by setLocalDescription above
        });
        const answer = await res.json().catch(() => null) as { answer_sdp?: string; error?: { message?: string } } | null;
        if (over()) return;
        if (!res.ok || !answer?.answer_sdp) throw new Error(answer?.error?.message ?? `Google refused the connection (${res.status}).`);
        await pc.setRemoteDescription({ type: 'answer', sdp: answer.answer_sdp });
    }

    private async receive(data: unknown): Promise<void> {
        let event: LiveEvent;
        try {
            event = JSON.parse(typeof data === 'string' ? data : new TextDecoder().decode(data as ArrayBuffer)) as LiveEvent;
        } catch { return; }
        const run = this.run;
        this.options.onEvent?.('in', event);
        if (event.event_type === 'interaction.connected' && this.state === 'connecting') {
            clearTimeout(this.timer);
            if (this.options.maxMs) this.timer = window.setTimeout(() => { void this.stop('The time limit was reached.'); }, this.options.maxMs);
            this.setState('live');
        } else if (event.event_type === 'interaction.completed') {
            if (this.completed) this.completed(); else this.close('The session ended.');
        }
        const result = await answerToolCall(event, this.options.tools);
        if (result && run === this.run) this.send(result);
    }

    private send(event: LiveEvent): boolean {
        if (this.events?.readyState !== 'open') return false;
        this.events.send(JSON.stringify(event));
        this.options.onEvent?.('out', event);
        return true;
    }

    private close(reason: string): void {
        if (this.state === 'idle') return;
        this.run++;
        clearTimeout(this.timer);
        this.mic?.getTracks().forEach(t => t.stop());
        this.held?.close();
        this.pc?.close();
        this.audio.srcObject = null;
        setLiveVoice('learner', null);
        setLiveVoice('model', null);
        this.pc = this.events = this.mic = this.held = this.completed = null;
        this.setState('idle', reason);
    }

    private setState(state: LiveState, reason = ''): void {
        this.state = state;
        this.options.onState?.(state, reason);
    }
}
