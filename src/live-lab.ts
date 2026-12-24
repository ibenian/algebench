/**
 * /live-lab (only with `--live-voice`): the live voice proof of concept. Talk to the model, have it move one slider,
 * and read every event with its time, to judge the connection, the delay and the languages. See docs/live-voice-plan.md.
 */
import { LiveClient, type LiveSession } from '/live-voice/live-client.js';
import type { LiveEvent } from '/live-voice/tool-calls.js';

const MAX_MS = 5 * 60_000;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;   // all in live-lab.html
const talk = $<HTMLButtonElement>('talk'), mute = $<HTMLButtonElement>('mute');
const language = $<HTMLSelectElement>('language'), voice = $<HTMLSelectElement>('voice'), slider = $<HTMLInputElement>('slider');
const status = $('status'), clock = $('clock'), value = $('value'), log = $('log');

let live = false, muted = false, pressedAt = 0, liveAt = 0, ticking = 0;

const showValue = () => { value.textContent = slider.value; };

async function openSession(): Promise<LiveSession> {
    status.textContent = 'Connecting…';   // the client asks for a session once the microphone is open
    const res = await fetch('/api/live/session', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ language: language.value, voice: voice.value }),
    });
    const data = await res.json().catch(() => ({})) as Partial<LiveSession> & { error?: string; detail?: unknown };
    if (!res.ok || !data.interactionId || !data.authToken) {
        throw new Error(data.error ?? (typeof data.detail === 'string' ? data.detail : `The server refused (${res.status}).`));
    }
    return { interactionId: data.interactionId, authToken: data.authToken };
}

function setSlider(args: Record<string, unknown>): { a: number } {
    const wanted = Number(args.value);
    if (args.value === null || args.value === '' || !Number.isFinite(wanted)) throw new Error('value must be a number from 0 to 10.');
    slider.value = String(wanted);   // the input clamps it to its range and step
    showValue();
    return { a: Number(slider.value) };
}

function addLine(direction: 'in' | 'out', event: LiveEvent): void {
    const line = document.createElement('div');
    line.className = direction;
    const { event_type, ...rest } = event;
    line.textContent = `${((performance.now() - pressedAt) / 1000).toFixed(2)}s ${direction === 'in' ? '←' : '→'} ${event_type ?? '?'} ${JSON.stringify(rest).slice(0, 400)}`;
    log.append(line);
    log.scrollTop = log.scrollHeight;
}

const client = new LiveClient({
    openSession, tools: { set_slider: setSlider }, maxMs: MAX_MS, onEvent: addLine,
    onState(state, reason) {
        live = state === 'live';
        clearInterval(ticking);
        if (live) {
            liveAt = performance.now();
            const tick = () => {
                const s = Math.floor((performance.now() - liveAt) / 1000);
                clock.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
            };
            tick();
            ticking = window.setInterval(tick, 1000);
        }
        document.body.dataset.state = state;
        status.textContent = state === 'connecting' ? 'Opening the microphone…'
            : state === 'live' ? `Live, connected in ${((liveAt - pressedAt) / 1000).toFixed(1)}s. Speak when you like.`
            : state === 'ending' ? 'Ending…' : reason || 'Ended.';
        talk.textContent = state === 'idle' ? 'Talk live' : state === 'connecting' ? 'Cancel' : 'End';
        talk.disabled = state === 'ending';
        mute.disabled = !live;
        language.disabled = voice.disabled = state !== 'idle';
        if (state === 'idle') { muted = false; mute.textContent = 'Mute microphone'; mute.setAttribute('aria-pressed', 'false'); }
    },
});

talk.addEventListener('click', () => {
    if (document.body.dataset.state === 'idle') {
        pressedAt = performance.now();
        log.replaceChildren();
        clock.textContent = '';
        void client.start();
    } else void client.stop();
});
mute.addEventListener('click', () => {
    muted = !muted;
    client.setMuted(muted);
    mute.textContent = muted ? 'Unmute microphone' : 'Mute microphone';
    mute.setAttribute('aria-pressed', String(muted));
});
slider.addEventListener('input', showValue);
showValue();
