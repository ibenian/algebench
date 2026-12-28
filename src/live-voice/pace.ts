/**
 * Keeps the live voice and what it shows together. Two things its model leaves to the app: it talks on while a tool is
 * slow ("still looking at it…", by design: no dead air), and it asks for the next step while still telling this one.
 * So the page listens to how loud the model really is, silences the talk of a long wait after its first sentence, and
 * holds a next step until the words about this one are over.
 */

/** Quieter than this is silence (RMS, 0 to 1). */
const LEVEL = 0.01;
/** A pause this long is the end of what it was saying, not one between two sentences. */
export const DONE_MS = 900;
/** A gap this long is a place to cut in a wait. */
const GAP_MS = 300;
/** Its first sentence in a wait gets no longer than this. */
const FIRST_MS = 5_000;
/** Said just before the call, it was that sentence. */
const JUST_MS = 2_500;
/** A remark nobody asked for is over after this pause, once it said something, and goes on no longer than so many characters. */
const REMARK_GAP_MS = 600, REMARK_MIN = 25, REMARK_MAX = 220;
/** After the result: its answer is waited for, no longer than this. */
const TAIL_MS = 6_000;
/** Quiet for this long without having told a step, it is not going to. */
const START_MS = 6_000;
/** A step is told once this much of what there is to say was said, in characters: a lone "right" is not telling it. */
const enough = (say: string) => Math.min(say.trim().length * 0.4, 120);
/** However long it talks about one: something is wrong. */
const TELL_MS = 60_000;

const sleep = (ms: number) => new Promise<void>(resolve => { setTimeout(resolve, ms); });

/** When the model was last heard, from the sound itself: Google's events don't say when it stops. */
export class Heard {
    /** The last moment it sounded; 0 for not yet. */
    at = 0;
    /** When it began, after a silence. */
    since = 0;
    /** When the learner last spoke. */
    learnerAt = 0;
    private words: { at: number; n: number }[] = [];
    /** Words of the model's that are heard, as they are written down. */
    said(text: string, now: number): void { this.words.push({ at: now, n: text.length }); }
    saidSince(from: number): number { return this.words.reduce((sum, w) => w.at > from ? sum + w.n : sum, 0); }
    note(level: number, now: number): void {
        if (level < LEVEL) return;
        if (now - this.at > GAP_MS) this.since = now;
        this.at = now;
    }
    quietFor(now: number): number { return this.at ? now - this.at : Infinity; }
}

/** A wait for a slow tool: `silent` once the first sentence is said. */
export class Hush {
    silent = false;
    private began = 0;
    private ended = 0;
    private spoke = false;
    /** Not a tool's wait: the model was shown something unasked, and a sentence about it is enough. */
    private remark = false;
    get on(): boolean { return !!this.began; }

    /** Something was shown to it that asks for no answer. Not while it talks, or owes the learner one. */
    unasked(heard: Heard, now: number): void {
        if ((this.on && !this.remark) || heard.quietFor(now) < DONE_MS || heard.learnerAt > heard.at) return;
        this.end(); this.began = now; this.remark = true;
    }
    /** It does something: what comes of it is heard. */
    acts(): void { if (this.remark) this.end(); }

    begin(heard: Heard, now: number): void {
        this.began = now; this.ended = 0; this.silent = this.remark = false;
        this.spoke = heard.quietFor(now) < JUST_MS;
    }
    /** The result is there. `kept`: another call must follow before there is anything to say. */
    result(now: number, kept = false): void { if (this.on) { this.ended = now; this.kept = kept; } }
    private kept = false;
    end(): void { this.began = this.ended = 0; this.silent = this.kept = this.remark = false; }
    /** The learner spoke: they are answered aloud, and it gets a sentence again. */
    learner(now: number): void { if (this.remark) this.end(); else if (this.on) { this.began = now; this.silent = this.spoke = false; } }

    update(heard: Heard, now: number): void {
        if (!this.on) return;
        if (this.remark) {
            const said = heard.saidSince(this.began), quiet = heard.quietFor(now);
            if ((said >= REMARK_MIN && quiet >= REMARK_GAP_MS) || (said >= REMARK_MAX && quiet >= GAP_MS)) this.silent = true;
            return;
        }
        const gap = heard.quietFor(now) >= GAP_MS;
        if (this.ended && ((!this.kept && gap) || now - this.ended > TAIL_MS)) { this.end(); return; }
        if (heard.at > this.began) this.spoke = true;
        if (!this.silent && ((this.spoke && gap) || now - this.began > FIRST_MS)) this.silent = true;
    }
}

/** Quiet for this long, what the learner stopped is over: the next thing it says is another. */
const STOPPED_MS = 2_000;

/** The learner stopped it with a click. Google has no event for that, so the rest is only not heard: until it is over, or,
 *  with more steps to tell (`more`), until they speak. */
export class Stopped {
    on = false;
    private at = 0;
    begin(now: number): void { this.on = true; this.at = now; }
    end(): void { this.on = false; }
    update(heard: Heard, now: number, more: boolean): void {
        if (this.on && !more && now - Math.max(this.at, heard.at) > STOPPED_MS) this.on = false;
    }
}

/** Until what is said about the step that began at `from` is over: `say` was told, and it has been quiet since. Words
 *  already under way at `from` are not about it. False when it stayed quiet instead, unless the learner spoke: they may
 *  have asked to go on. */
export async function untilTold(heard: Heard, from: number, say = '', off: () => boolean = () => false): Promise<boolean> {
    const asked = Date.now();
    for (;;) {
        const now = Date.now();
        if (off() || now - from > TELL_MS) return true;
        if (heard.quietFor(now) >= DONE_MS && ((heard.since > from && heard.saidSince(from) >= enough(say)) || heard.learnerAt > from)) return true;
        if (now - Math.max(asked, heard.at) > START_MS) return false;
        await sleep(50);
    }
}

/** Listens to the model's stream; returns how to stop. */
export function listen(stream: MediaStream, heard: Heard): () => void {
    const ctx = new AudioContext(), ear = ctx.createAnalyser();
    ear.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(ear);
    void ctx.resume().catch(() => {});
    const wave = new Float32Array(ear.fftSize);
    const timer = setInterval(() => {
        ear.getFloatTimeDomainData(wave);
        heard.note(Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length), Date.now());
    }, 40);
    return () => { clearInterval(timer); void ctx.close().catch(() => {}); };
}
