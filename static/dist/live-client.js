//#region src/live-voice/farewell.ts
/** Only the two automatic stops get a spoken sign-off. */
var SILENCE_END = "It ended by itself after two minutes of silence.";
var TIME_END = "The time limit was reached.";
var phrases = /* @__PURE__ */ new Map([
	["Turkish", ["tr-TR", "Görüşürüz!"]],
	["Türkçe", ["tr-TR", "Görüşürüz!"]],
	["English (UK)", ["en-GB", "See you soon!"]],
	["Spanish", ["es", "¡Hasta pronto!"]],
	["Chinese (Simplified)", ["zh-CN", "再见！"]],
	["Hindi", ["hi", "फिर मिलेंगे।"]],
	["Arabic", ["ar", "إلى اللقاء!"]],
	["French", ["fr", "À bientôt !"]],
	["Bengali", ["bn", "আবার দেখা হবে।"]],
	["Portuguese", ["pt", "Até logo!"]],
	["Russian", ["ru", "До встречи!"]],
	["Urdu", ["ur", "پھر ملیں گے۔"]],
	["Indonesian", ["id", "Sampai jumpa!"]],
	["German", ["de", "Bis bald!"]],
	["Japanese", ["ja", "またね！"]],
	["Korean", ["ko", "또 만나요!"]],
	["Vietnamese", ["vi", "Hẹn gặp lại!"]],
	["Italian", ["it", "A presto!"]],
	["Persian", ["fa", "خداحافظ!"]],
	["Polish", ["pl", "Do zobaczenia!"]],
	["Dutch", ["nl", "Tot ziens!"]],
	["Swedish", ["sv", "Vi ses!"]],
	["Norwegian", ["nb", "Vi sees!"]],
	["Finnish", ["fi", "Nähdään!"]],
	["Hungarian", ["hu", "Viszlát!"]],
	["Hebrew", ["he", "להתראות!"]]
]);
function farewell(reason, language) {
	if (reason !== "It ended by itself after two minutes of silence." && reason !== "The time limit was reached.") return null;
	return phrases.get(language) ?? ["en-US", "See you soon!"];
}
/** The mic and billed session are already closed. Never delay a stop for speech. */
function signOff(reason, language, chime) {
	const words = farewell(reason, language);
	if (!words) return chime();
	try {
		const synth = window.speechSynthesis;
		if (!synth || synth.speaking || synth.pending) return chime();
		const utterance = new SpeechSynthesisUtterance(words[1]);
		utterance.lang = words[0];
		utterance.onend = utterance.onerror = chime;
		synth.speak(utterance);
	} catch {
		chime();
	}
}
//#endregion
//#region src/live-voice/speech-parts.ts
/** The spoken parts of a recording, the silence between them left out, so that what was said is passed on without the wait. */
var WINDOW_S = .03;
/** Louder than this is speech: the microphone's own noise and echo suppression leave the rest quieter. */
var LOUD = .012;
/** Shorter sounds are a cough or a click, or what is left of the app's own voice. */
var MIN_SPEECH_S = .2;
/** Kept around each part, so that no word loses its start or end. */
var PAD_S = .3;
function speechParts(samples, rate) {
	const size = Math.max(1, Math.round(WINDOW_S * rate)), pad = Math.round(PAD_S * rate);
	const parts = [];
	for (let at = 0; at < samples.length; at += size) {
		const end = Math.min(samples.length, at + size);
		let sum = 0;
		for (let i = at; i < end; i++) sum += samples[i] ** 2;
		if (Math.sqrt(sum / (end - at)) < LOUD) continue;
		const from = Math.max(0, at - pad), to = Math.min(samples.length, end + pad), last = parts.at(-1);
		if (last && from <= last.to) {
			last.to = to;
			last.loud += end - at;
		} else parts.push({
			from,
			to,
			loud: end - at
		});
	}
	const kept = parts.filter((p) => p.loud >= MIN_SPEECH_S * rate);
	const out = new Float32Array(kept.reduce((n, p) => n + p.to - p.from, 0));
	let at = 0;
	for (const p of kept) {
		out.set(samples.subarray(p.from, p.to), at);
		at += p.to - p.from;
	}
	return out;
}
//#endregion
//#region src/live-voice/held-mic.ts
/**
* The microphone as the model hears it. While the app itself speaks (the chat's answer, the presenter) it is held: the
* model hears silence, and what the learner says is recorded in the page. Once the app is done the model is given that
* speech, and only then answers it. What is said while it is being given waits its turn behind it.
*
* When the learner said nothing meanwhile, the model can be given the last words the app spoke instead: only speech
* wakes it from standby (a picture or a tone does not), and hearing a colleague finish is its cue to join in.
*/
/** As loud as a voice at the microphone, whatever volume the app's own voice is set to. */
var TAIL_PEAK = .5;
var HeldMic = class {
	/** `onHeard`: speech was kept and is on its way to the model. `appVoice`: the app's own speech; `onCue`: its last
	*  words are on their way to the model, for so many ms. */
	constructor(mic, onHeard, appVoice, onCue) {
		this.mic = mic;
		this.onHeard = onHeard;
		this.appVoice = appVoice;
		this.onCue = onCue;
		this.ctx = new AudioContext();
		this.recorder = null;
		this.appRecorder = null;
		this.cue = false;
		this.tail = /* @__PURE__ */ new Float32Array(0);
		this.pending = /* @__PURE__ */ new Float32Array(0);
		this.playing = null;
		this.held = false;
		this.passing = false;
		this.closed = false;
		this.out = this.ctx.createMediaStreamDestination();
		this.live = this.ctx.createGain();
		this.ctx.createMediaStreamSource(mic).connect(this.live).connect(this.out);
		this.stream = this.out.stream;
		this.ctx.resume();
	}
	/** `cue`: on release, let the model hear the app's last words unless the learner has spoken. */
	hold(on, cue = false) {
		if (on === this.held || this.closed) return;
		this.held = on;
		this.cue = cue;
		if (on) {
			this.live.gain.value = 0;
			this.playing?.stop();
			if (!this.recorder) this.record();
			this.recordApp();
		} else if (!this.passing) this.passOn();
	}
	/** The app's last words once more: the model fell asleep as it was given them. */
	repeatCue() {
		if (this.held || this.closed || !this.tail.length) return;
		this.onCue?.(this.tail.length / this.ctx.sampleRate * 1e3);
		const speech = this.tail;
		this.tail = /* @__PURE__ */ new Float32Array(0);
		this.play(speech);
	}
	close() {
		this.closed = true;
		this.playing?.stop();
		if (this.recorder?.state === "recording") this.recorder.stop();
		this.recorder = null;
		if (this.appRecorder?.state === "recording") this.appRecorder.stop();
		this.appRecorder = null;
		this.pending = /* @__PURE__ */ new Float32Array(0);
		this.ctx.close();
	}
	record() {
		try {
			this.recorder = new MediaRecorder(this.mic);
			this.recorder.start();
		} catch (e) {
			this.recorder = null;
			console.warn("[live voice] cannot keep what is said meanwhile:", e);
		}
	}
	recordApp() {
		if (this.appRecorder?.state === "recording") this.appRecorder.stop();
		this.appRecorder = null;
		const voice = this.appVoice?.();
		if (!voice) return;
		try {
			this.appRecorder = new MediaRecorder(voice);
			this.appRecorder.start();
		} catch (e) {
			this.appRecorder = null;
			console.warn("[live voice] cannot keep what the app says:", e);
		}
	}
	/** What was said since the last time; recording goes on. */
	async take() {
		const recorder = this.recorder;
		if (!recorder || recorder.state !== "recording") return /* @__PURE__ */ new Float32Array(0);
		const said = this.finish(recorder);
		this.record();
		return said;
	}
	/** The app's last words, as loud as a voice at the microphone; empty when it was not heard at all. */
	async appTail() {
		const recorder = this.appRecorder;
		this.appRecorder = null;
		if (!recorder || recorder.state !== "recording") return /* @__PURE__ */ new Float32Array(0);
		const tail = (await this.finish(recorder)).slice(-3 * this.ctx.sampleRate);
		const peak = tail.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
		return peak ? tail.map((v) => v * TAIL_PEAK / peak) : tail;
	}
	/** Stop a recording and return the speech in it. */
	async finish(recorder) {
		const parts = [];
		const stopped = new Promise((resolve) => {
			recorder.onstop = () => {
				resolve();
			};
		});
		recorder.ondataavailable = (e) => {
			parts.push(e.data);
		};
		recorder.stop();
		await stopped;
		const sound = await this.ctx.decodeAudioData(await new Blob(parts).arrayBuffer());
		return speechParts(sound.getChannelData(0), sound.sampleRate);
	}
	async passOn() {
		this.passing = true;
		while (!this.held && !this.closed) {
			const said = await this.take().catch((e) => {
				if (!this.closed) console.warn("[live voice] what was said meanwhile is lost:", e);
				return /* @__PURE__ */ new Float32Array(0);
			});
			if (this.closed) break;
			if (said.length) {
				const all = new Float32Array(this.pending.length + said.length);
				all.set(this.pending);
				all.set(said, this.pending.length);
				this.pending = all.slice(-45 * this.ctx.sampleRate);
			}
			if (this.held) break;
			const cue = this.cue;
			this.cue = false;
			if (this.appRecorder) this.tail = await this.appTail().catch(() => /* @__PURE__ */ new Float32Array(0));
			const tail = this.tail;
			if (this.closed || this.held) break;
			if (cue && !this.pending.length && tail.length) {
				this.onCue?.(tail.length / this.ctx.sampleRate * 1e3);
				await this.play(tail);
				continue;
			}
			if (!this.pending.length) {
				if (this.recorder?.state === "recording") this.recorder.stop();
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
	async play(speech) {
		const sound = this.ctx.createBuffer(1, speech.length, this.ctx.sampleRate);
		sound.getChannelData(0).set(speech);
		const source = this.playing = this.ctx.createBufferSource();
		source.buffer = sound;
		source.connect(this.out);
		const from = this.ctx.currentTime;
		await new Promise((resolve) => {
			source.onended = () => {
				resolve();
			};
			source.start();
		});
		this.playing = null;
		return this.held ? Math.round((this.ctx.currentTime - from) * this.ctx.sampleRate) : speech.length;
	}
};
//#endregion
//#region src/live-voice/tool-calls.ts
/** A call's arguments, sent as an object or as its JSON. Null when they are neither. */
function parseArgs(raw) {
	let args = raw ?? {};
	if (typeof args === "string") try {
		args = args.trim() ? JSON.parse(args) : {};
	} catch {
		return null;
	}
	return args !== null && typeof args === "object" && !Array.isArray(args) ? args : null;
}
function isToolCall(event) {
	return event.event_type === "function_call" && typeof event.call_id === "string";
}
/** Run the tool a `function_call` names. Always an answer, errors included: a call left unanswered leaves the model
*  waiting, or inventing a result. Null for an event with no call to answer. */
async function answerToolCall(event, handlers) {
	if (!isToolCall(event)) return null;
	const name = String(event.name ?? "");
	const answer = (result, is_error = false) => ({
		event_type: "function_result",
		call_id: event.call_id,
		name,
		is_error,
		result
	});
	if (!Object.hasOwn(handlers, name)) return answer({ error: `There is no tool named ${name}.` }, true);
	const args = parseArgs(event.arguments);
	if (!args) return answer({ error: "The arguments were not a JSON object." }, true);
	try {
		const result = await handlers[name](args);
		const check = result?.check;
		if (check && !check.ok) return answer({
			...result,
			error: "Result not verified. Do not claim success or repeat the action."
		}, true);
		return answer(result ?? { ok: true });
	} catch (e) {
		return answer({ error: e instanceof Error ? e.message : String(e) }, true);
	}
}
//#endregion
//#region src/live-voice/live-client.ts
/**
* A live voice session with Gemini Live Duplex, from the browser to Google over WebRTC: the microphone and the model's
* voice as audio tracks, everything else as JSON on the `events` data channel. Plain fetch and RTCPeerConnection, no SDK.
*
* Generic on purpose (docs/live-voice-plan.md moves it to gemini-live-tools): the app says how to get a session from
* its server and which tools it answers. A connected session is billed per minute, silence included, so every way out
* of one goes through `stop`, and one left open ends by itself after `maxMs`.
*/
var API = "https://generativelanguage.googleapis.com/v1beta";
var CONNECT_MS = 2e4;
/** An allowed microphone opens in a second or two; one still silent after this is stuck, often a Bluetooth headset. */
var MIC_MS = 1e4;
/** The same while the browser may be asking the learner, who needs time to answer. */
var MIC_PROMPT_MS = 6e4;
/** How long to look for network routes before offering the ones found. */
var ICE_MS = 2e3;
/** How long a session told to end has to say it did, before the connection is closed anyway. */
var COMPLETE_MS = 3e3;
var sleep = (ms) => new Promise((resolve) => {
	setTimeout(resolve, ms);
});
function iceReady(pc) {
	if (pc.iceGatheringState === "complete") return Promise.resolve();
	const complete = new Promise((resolve) => {
		pc.addEventListener("icegatheringstatechange", () => {
			if (pc.iceGatheringState === "complete") resolve();
		});
	});
	return Promise.race([complete, sleep(ICE_MS)]);
}
async function micAllowed() {
	try {
		return (await navigator.permissions.query({ name: "microphone" })).state === "granted";
	} catch {
		return false;
	}
}
var MIC_ERRORS = {
	NotAllowedError: "The microphone is not allowed.",
	NotFoundError: "No microphone was found.",
	NotReadableError: "The microphone could not be opened. Another app may be using it."
};
var LiveClient = class {
	constructor(options) {
		this.options = options;
		this.state = "idle";
		this.pc = null;
		this.events = null;
		this.mic = null;
		this.held = null;
		this.audio = new Audio();
		this.timer = 0;
		this.completed = null;
		this.run = 0;
		this.audio.autoplay = true;
		window.addEventListener("pagehide", () => {
			this.send({ event_type: "interaction.complete" });
			this.close("");
		});
	}
	async start() {
		if (this.state !== "idle") return;
		const run = ++this.run;
		const over = () => run !== this.run;
		this.setState("connecting");
		try {
			const micMs = await micAllowed() ? MIC_MS : MIC_PROMPT_MS;
			if (over()) return;
			this.timer = window.setTimeout(() => this.close("The microphone did not open. End other voice calls, reconnect the headset or choose another microphone, then try again."), micMs);
			const mic = await navigator.mediaDevices.getUserMedia({ audio: {
				echoCancellation: true,
				noiseSuppression: true,
				autoGainControl: true
			} });
			if (over()) {
				mic.getTracks().forEach((t) => t.stop());
				return;
			}
			this.mic = mic;
			this.held = new HeldMic(mic, this.options.onHeard, this.options.appVoice, this.options.onCue);
			clearTimeout(this.timer);
			this.timer = window.setTimeout(() => this.close("Connecting took too long."), CONNECT_MS);
			const session = await this.options.openSession();
			if (over()) return;
			await this.connect(session, over);
		} catch (e) {
			if (over()) return;
			const mic = e instanceof DOMException && !this.mic ? MIC_ERRORS[e.name] : void 0;
			this.close(mic ?? (e instanceof Error ? e.message : String(e)));
		}
	}
	/** End the session: ask Google to complete it, then close. */
	async stop(reason = "") {
		if (this.state === "connecting") {
			this.close(reason);
			return;
		}
		if (this.state !== "live") return;
		const run = this.run;
		this.setState("ending");
		this.mic?.getTracks().forEach((t) => t.stop());
		const completed = new Promise((resolve) => {
			this.completed = resolve;
		});
		this.send({ event_type: "interaction.complete" });
		await Promise.race([completed, sleep(COMPLETE_MS)]);
		if (run === this.run) this.close(reason);
	}
	setMuted(muted) {
		this.mic?.getAudioTracks().forEach((t) => {
			t.enabled = !muted;
		});
	}
	/** While held, the model hears nothing; what the learner says is kept, and given to it afterwards. */
	holdMic(on, cue = false) {
		this.held?.hold(on, cue);
	}
	repeatCue() {
		this.held?.repeatCue();
	}
	/** Put a picture in the model's view: a base64 JPEG, under 48 KiB, at most one a second. */
	showPicture(jpeg) {
		return this.send({
			event_type: "input.video.append",
			mime_type: "image/jpeg",
			data: jpeg
		});
	}
	/** How loud the model speaks, 0 to 1. */
	setVolume(volume) {
		this.audio.volume = volume;
	}
	async connect({ interactionId, authToken }, over) {
		const pc = this.pc = new RTCPeerConnection();
		const listen = (channel) => {
			channel.binaryType = "arraybuffer";
			channel.onmessage = (e) => {
				this.receive(e.data);
			};
			channel.onclose = () => {
				if (!over()) this.close("The connection was closed.");
			};
		};
		listen(this.events = pc.createDataChannel("events"));
		pc.ondatachannel = (e) => listen(e.channel);
		pc.onconnectionstatechange = () => {
			if (!over() && pc.connectionState === "failed") this.close("The connection was lost.");
		};
		pc.ontrack = (e) => {
			this.audio.srcObject = e.streams[0] ?? new MediaStream([e.track]);
			this.audio.play().catch(() => {
				if (!over()) this.stop("The browser blocked the sound.");
			});
		};
		const heard = this.held.stream;
		for (const track of heard.getAudioTracks()) pc.addTrack(track, heard);
		await pc.setLocalDescription(await pc.createOffer());
		await iceReady(pc);
		if (over()) return;
		const res = await fetch(`${API}/interactions/${encodeURIComponent(interactionId)}:webrtc?auth_token=${encodeURIComponent(authToken)}`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ offer_sdp: pc.localDescription.sdp })
		});
		const answer = await res.json().catch(() => null);
		if (over()) return;
		if (!res.ok || !answer?.answer_sdp) throw new Error(answer?.error?.message ?? `Google refused the connection (${res.status}).`);
		await pc.setRemoteDescription({
			type: "answer",
			sdp: answer.answer_sdp
		});
	}
	async receive(data) {
		let event;
		try {
			event = JSON.parse(typeof data === "string" ? data : new TextDecoder().decode(data));
		} catch {
			return;
		}
		const run = this.run;
		this.options.onEvent?.("in", event);
		if (event.event_type === "interaction.connected" && this.state === "connecting") {
			clearTimeout(this.timer);
			this.timer = window.setTimeout(() => {
				this.stop(TIME_END);
			}, this.options.maxMs);
			this.setState("live");
		} else if (event.event_type === "interaction.completed") {
			if (this.completed) this.completed();
			else this.close("The session ended.");
		}
		const result = await answerToolCall(event, this.options.tools);
		if (result && run === this.run) this.send(result);
	}
	send(event) {
		if (this.events?.readyState !== "open") return false;
		this.events.send(JSON.stringify(event));
		this.options.onEvent?.("out", event);
		return true;
	}
	close(reason) {
		if (this.state === "idle") return;
		this.run++;
		clearTimeout(this.timer);
		this.mic?.getTracks().forEach((t) => t.stop());
		this.held?.close();
		this.pc?.close();
		this.audio.srcObject = null;
		this.pc = this.events = this.mic = this.held = this.completed = null;
		this.setState("idle", reason);
	}
	setState(state, reason = "") {
		this.state = state;
		this.options.onState?.(state, reason);
	}
};
//#endregion
export { signOff as a, SILENCE_END as i, isToolCall as n, parseArgs as r, LiveClient as t };

//# sourceMappingURL=live-client.js.map