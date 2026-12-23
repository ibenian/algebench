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
		for (const track of this.mic.getAudioTracks()) pc.addTrack(track, this.mic);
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
		this.pc?.close();
		this.audio.srcObject = null;
		this.pc = this.events = this.mic = this.completed = null;
		this.setState("idle", reason);
	}
	setState(state, reason = "") {
		this.state = state;
		this.options.onState?.(state, reason);
	}
};
//#endregion
export { signOff as i, isToolCall as n, SILENCE_END as r, LiveClient as t };

//# sourceMappingURL=live-client.js.map