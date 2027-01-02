/**
 * The live voice at Type Along's keyboard: a sequence of steps made from its instruction (the `code_assist` expert, scope
 * "voice"), shown one at a time as it asks for them, and told by it. This holds where the sequence is and nothing else:
 * Type Along (code-practice.ts) registers its keyboard here, and does the typing, selecting and drawing as in any other
 * turn of its own.
 *
 * Between steps the keyboard is the learner's. A step's code is the whole editor after it, worked out before they
 * typed; so once they have changed the code, the steps left are not played over it: new ones have to be made.
 */
import { commonLines } from '/code-assist-play.js';

/** A step as the expert gives it: what the voice needs of it (the keyboard plays the rest). */
export interface VoiceStep {
    title?: string; say: string; explain?: string; code: string; clear?: boolean; select?: string; select_line?: number;
    draw?: { kind: string; line?: number; text?: string; label?: string }[]; erase_marks?: string[];
}
/** Type Along, as the sequence uses it. */
export interface Keyboard {
    /** Why it cannot be used now, in words; '' when it can. */
    unavailable(): string;
    /** The block being typed: another one ends the sequence. */
    place(): string;
    text(): string;
    /** It can draw on the code now. */
    draws(): boolean;
    /** Have steps made. */
    ask(instruction: string): Promise<{ steps?: VoiceStep[]; reason?: string }>;
    /** Show one step, silently; false when it was stopped before its end. */
    play(step: VoiceStep, at: number, of: number): Promise<boolean>;
    /** Stop the step being shown. */
    halt(): void;
    /** The sequence is over: the coach may speak again. */
    ended(): void;
    /** Into focus mode, on the code shown; whether it is in it now. */
    focus(): boolean;
    /** Out of focus mode, and folded away; whether it is out now. */
    leave(): boolean;
}

interface Sequence {
    instruction: string; place: string; steps: VoiceStep[];
    /** How many were shown, the one showing included. */
    at: number;
    /** The editor as each step finds it, and at the end. */
    texts: string[];
    /** The editor as the last step left it: the learner's changes are what differs from it. */
    left: string;
    /** The step being shown; null between steps. */
    showing: Promise<void> | null;
    /** A `next` waits for the one showing to end. */
    waiting: boolean;
    /** When the last one shown began. */
    began: number;
    /** The voice was sent back once to tell the one showing: not a second time. */
    reminded: boolean;
}

let keyboard: Keyboard | null = null, sequence: Sequence | null = null, asked = 0, making = false;
/** How the last one ended, for whoever asks later. */
let last: { how: string; titles: string[]; shown: number } | null = null;

export function registerKeyboard(k: Keyboard): void { keyboard = k; }
/** Whether steps can draw over the code now, or only select in it. */
export const stepsCanDraw = (): boolean => !!keyboard?.draws();
/** Open Type Along's focus mode. */
export function openFocus(): Record<string, unknown> {
    if (!keyboard?.focus()) throw new Error('It did not open: there is no code to type at this step. Go to a step with code first.');
    return { focus_mode: 'open', can_draw: keyboard.draws(), ...(keyboard.draws() ? {} : { to_draw: 'Drawing needs Present on: the learner presses it in Type Along\'s toolbar.' }) };
}
/** Leave Type Along: its steps end, its focus mode closes and its panel folds away. What is typed stays. */
export function leaveTypeAlong(): void {
    stopSteps();
    if (keyboard && !keyboard.leave()) throw new Error('Type Along is still open.');
}
/** A sequence is open, or being made: Type Along's own coach keeps quiet. */
export const codeStepsOpen = (): boolean => !!sequence || making;

const tidy = (text: string) => text.split('\n').map(l => l.trimEnd()).join('\n').trimEnd();
const titleOf = (s: VoiceStep) => s.title?.trim() || (s.say.length > 60 ? `${s.say.slice(0, 60).replace(/\s+\S*$/, '')}…` : s.say);
const MAX_LINES = 30;

/** What changes from one text to another, by line, each numbered in the text it is in. */
export function lineChanges(before: string, after: string): { removes?: string[]; adds?: string[] } {
    const a = tidy(before).split('\n'), b = tidy(after).split('\n'), kept = commonLines(a, b);
    const left = (lines: string[], stay: Set<number>) => lines.flatMap((l, i) => stay.has(i) || !l.trim() ? [] : [`${i + 1}: ${l}`]).slice(0, MAX_LINES);
    const removes = left(a, new Set(kept.map(k => k[0]))), adds = left(b, new Set(kept.map(k => k[1])));
    return { ...(removes.length ? { removes } : {}), ...(adds.length ? { adds } : {}) };
}

/** About how long typing a change takes, in seconds, for the voice to talk about as long. */
function secondsFor(before: string, after: string): number {
    const { removes = [], adds = [] } = lineChanges(before, after);
    const typed = adds.join('').length, gone = removes.join('').length;
    return Math.max(1, Math.round((typed * 0.065) + Math.min(gone * 0.03, 3) + 0.8));
}

/** The editor as each step finds it, and as the last leaves it. */
function textsOf(start: string, steps: readonly VoiceStep[]): string[] {
    const out = [start];
    for (const s of steps) out.push(s.clear ? '' : s.code || out.at(-1)!);
    return out;
}

function describe(q: Sequence, i: number) {
    const s = q.steps[i]!, before = q.texts[i]!, after = q.texts[i + 1]!, types = tidy(before) !== tidy(after);
    const draws = (s.draw ?? []).map(m => [m.kind, m.line ? `line ${m.line}` : '', m.text || m.label || ''].filter(Boolean).join(' · '));
    return {
        step: `${i + 1}/${q.steps.length}`, title: titleOf(s), say: s.say, ...(s.explain ? { explain: s.explain } : {}),
        ...(types ? { code_changes: lineChanges(before, after), typing_seconds: secondsFor(before, after) } : { code_changes: 'none' }),
        ...(s.select ? { selects: s.select.slice(0, 300) } : {}), ...(draws.length ? { draws } : {}),
    };
}

/** One still to come: what will happen, but not its words, which come as it begins. Given them now, the voice tells it early. */
function ahead(q: Sequence, i: number) {
    const { say: _say, explain: _explain, ...rest } = describe(q, i);
    return rest;
}

/** What is not in the editor yet, and what puts it there: told only what a step is about, the voice described the code to
 *  come and never had it written. Empty after the last. */
function toCome(q: Sequence): Record<string, unknown> {
    const i = q.at;
    if (i >= q.steps.length) return {};
    const types = tidy(q.texts[i]!) !== tidy(q.texts[i + 1]!);
    return { not_in_the_editor_yet: q.steps.slice(i).map((s, k) => `${i + k + 1}/${q.steps.length} ${titleOf(s)}`),
        to_go_on: `Call next: it ${types ? 'writes' : 'shows'} step ${i + 1}. Nothing else does.` };
}

/** The steps by number and name, with what became of each. */
const names = (q: Sequence) => q.steps.map((s, i) => `${i + 1}/${q.steps.length} ${titleOf(s)}${i + 1 < q.at || (i + 1 === q.at && !q.showing) ? ' (done)' : i + 1 === q.at ? ' (showing)' : ''}`);

/** What the learner changed since the last step left the code; null when nothing did. */
const learnerChanged = (q: Sequence) => tidy(keyboard!.text()) === tidy(q.left) ? null : lineChanges(q.left, keyboard!.text());

function end(how: string): void {
    const q = sequence;
    if (!q) return;
    last = { how, titles: q.steps.map(titleOf), shown: q.at };
    sequence = null;
    keyboard?.ended();
}

function board(): Keyboard {
    if (!keyboard) throw new Error('Type Along is not on this page.');
    return keyboard;
}

/** The sequence, if it still belongs to what the learner is typing. */
function open(): Sequence | null {
    if (sequence && keyboard && keyboard.place() !== sequence.place) {
        keyboard.halt();
        end('The learner went to another piece of code.');
    }
    return sequence;
}

/** Have a sequence made for `instruction`; it takes the place of one still open. Nothing is shown yet. */
export async function prepareSteps(instruction: string): Promise<Record<string, unknown>> {
    const k = board(), turn = ++asked;
    // A step on its way is finished first: the new ones go on from what it leaves.
    await open()?.showing;
    if (turn !== asked) throw new Error('Other steps were asked for meanwhile, or it was stopped.');
    const no = k.unavailable();
    if (no) throw new Error(no);
    end('Other steps took its place.');
    const place = k.place(), text = k.text();
    making = true;
    let out: Awaited<ReturnType<Keyboard['ask']>>;
    try { out = await k.ask(instruction); } finally { if (turn === asked) { making = false; if (!sequence) k.ended(); } }
    if (turn !== asked) throw new Error('Other steps were asked for meanwhile, or it was stopped.');
    if (k.place() !== place) throw new Error('The learner went to another piece of code meanwhile. Prepare again for that one.');
    if (!out.steps?.length) return { prepared: false, reason: out.reason ?? 'No steps came back.' };
    if (tidy(k.text()) !== tidy(text)) return { prepared: false, learner_changed: lineChanges(text, k.text()), reason: 'The learner changed the code meanwhile.' };
    const q: Sequence = { instruction, place, steps: out.steps, at: 0, texts: textsOf(text, out.steps), left: text, showing: null, waiting: false, began: 0, reminded: false };
    sequence = q;
    last = null;
    return { prepared: true, of_steps: q.steps.length, steps: q.steps.map((_, i) => ahead(q, i)), ...toCome(q), can_draw: k.draws() };
}

/** Show the next step, exactly one: answers as it begins, so that it is told while it is shown. The one before is over
 *  first: shown to its end, and told to its end. Not `told` at all, it stays: else the picture runs ahead of the voice,
 *  which then tells an earlier step over a later one. */
export async function nextStep(told: (since: number, say: string, off: () => boolean) => Promise<boolean> = () => Promise.resolve(true)): Promise<Record<string, unknown>> {
    const k = board(), q = open();
    if (!q) throw new Error(`No steps are open. ${last ? `${last.how} ` : ''}Call prepare first.`);
    if (q.waiting) throw new Error('The next step is asked for already: it begins when the one showing is over.');
    if (q.showing || q.at) {
        q.waiting = true;
        let was = true;
        try { await q.showing; was = await told(q.began, q.steps[q.at - 1]!.say, () => sequence !== q); } finally { q.waiting = false; }
        if (open() !== q) throw new Error(`It is over. ${last?.how ?? ''}`.trim());
        if (!was && !q.reminded) {
            q.reminded = true;
            return { shown: false, not_told_yet: true, still_showing: describe(q, q.at - 1) };
        }
    }
    const no = k.unavailable();
    if (no) throw new Error(no);
    const changed = learnerChanged(q);
    if (changed) {
        end('The learner changed the code.');
        return { shown: false, learner_changed: changed, not_shown: q.steps.slice(q.at).map(titleOf) };
    }
    const at = q.at++, step = q.steps[at]!;
    q.began = Date.now();
    q.reminded = false;
    q.showing = k.play(step, at, q.steps.length).catch((e: unknown) => {
        console.warn('[live voice] a code step failed:', e);
        return false;
    }).then(done => {
        q.showing = null;
        if (sequence !== q) return;
        q.left = k.text();
        if (!done) end(`Step ${at + 1} was stopped before its end: the learner took the keyboard back, or something else began to speak.`);
        else if (q.at >= q.steps.length) end('Every step was shown.');
    });
    return { shown: true, ...describe(q, at), steps_left: q.steps.length - at - 1, ...(q.steps[at + 1] ? toCome(q) : { last: true }) };
}

/** Where it is, with every step's contents. */
export function stepsStatus(): Record<string, unknown> {
    const q = open();
    if (making) return { preparing: true };
    if (!q) return { open: false, ...(last ? { last_sequence: { ended: last.how, steps: last.titles, shown: last.shown } } : {}) };
    const changed = q.showing ? null : learnerChanged(q);
    return {
        open: true, instruction: q.instruction, at: `${q.at}/${q.steps.length}`, showing_now: !!q.showing, steps_left: q.steps.length - q.at,
        steps: names(q), coming: q.steps.slice(q.at).map((_, i) => ahead(q, q.at + i)), ...toCome(q), ...(changed ? { learner_changed: changed } : {}), can_draw: board().draws(),
    };
}

/** In short, for the results of other tools; null when none is open. */
export function stepsBrief(): Record<string, unknown> | null {
    const q = keyboard && open();
    return q ? { at: `${q.at}/${q.steps.length}`, steps_left: q.steps.length - q.at, ...(q.steps[q.at] ? { then: titleOf(q.steps[q.at]!), to_go_on: toCome(q).to_go_on } : {}), ...(!q.showing && learnerChanged(q) ? { learner_changed_the_code: true } : {}) } : null;
}

/** End it: what is typed stays, also a step half done. False when there was none. */
export function stopSteps(): boolean {
    asked++;   // one still being made is no longer wanted
    const was = making || !!sequence;
    making = false;
    const showing = !!sequence?.showing;
    if (sequence) end('It was stopped.');
    else if (was) keyboard?.ended();
    if (showing) keyboard?.halt();
    return was;
}
