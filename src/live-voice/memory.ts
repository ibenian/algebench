/**
 * What was talked about with the live voice, per lesson, in this browser: the last turns word for word, and one short
 * summary of all before them, brought up to date by the server when enough new turns have gathered. The next session
 * is given both. The learner can read it in the live voice's menu, and delete it there.
 */
import { sentenceKey, sentences } from '/live-voice/stuck.js';

export interface MemoryLine { who: 'Learner' | 'You' | 'Team' | 'Did'; text: string; /** The character `You` spoke as. */ as?: string }
export interface Memory { /** New after a deletion, so that a summary still being made does not bring back the old. */ id: string; at: number; summary: string; lines: MemoryLine[] }

/** Turns kept word for word once older ones are summed up, and how many gather before that is worth a request. */
const KEEP = 12, FULL = 20;
/** The server's limits (MemorySummaryRequest.lines, AppSessionRequest.before). */
const CHUNK_MAX = 30_000, RECENT_MAX = 6_000;
const PREFIX = 'algebench.liveMemory.';

const spoken = (l: MemoryLine) => l.who !== 'Did';

/** One line a turn: what one speaker said in several pieces is joined. */
export function turns(lines: readonly MemoryLine[]): MemoryLine[] {
    const out: MemoryLine[] = [];
    for (const l of lines) {
        const text = l.text.trim(), last = out.at(-1);
        if (!text) continue;
        if (last && spoken(l) && last.who === l.who && last.as === l.as) last.text += ` ${text}`;
        else out.push({ ...l, text });
    }
    return out;
}

/** How many lines, from the oldest, are to be summed up now: none until there are more than FULL turns. */
export function overdue(lines: readonly MemoryLine[]): number {
    const at = lines.flatMap((l, i) => spoken(l) ? [i] : []);
    if (at.length <= FULL) return 0;
    let end = at[at.length - KEEP]!;
    // A question is not parted from its answer: what is kept begins with the learner.
    const asked = lines.slice(0, end + 1).map(l => l.who).lastIndexOf('Learner');
    if (asked > 0) end = asked;
    // A long conversation is summed up a part at a time.
    let size = 0;
    for (let i = 0; i < end; i++) {
        size += asText([lines[i]!]).length + 1;
        if (size > CHUNK_MAX) return Math.max(1, i);
    }
    return end;
}

export const asText = (lines: readonly MemoryLine[]) => lines.map(l => `${l.who}: ${l.text}`).join('\n');

/** Without the sentences the model said more than once: talk of a wait, or a loop it was caught in. Given them again, it
 *  takes them up where it left off. */
export function withoutRepeats<T extends MemoryLine>(lines: readonly T[]): T[] {
    const count = new Map<string, number>();
    const own = lines.filter(l => l.who === 'You');
    for (const key of own.flatMap(l => sentences(l.text)).map(sentenceKey)) if (key) count.set(key, (count.get(key) ?? 0) + 1);
    const again = (s: string) => (count.get(sentenceKey(s)) ?? 0) > 1;
    return lines.map(l => {
        if (l.who !== 'You') return l;
        const all = sentences(l.text), from = all.findIndex(again);
        // Several in one turn: it was in the loop from there on, whatever else is in it.
        const kept = all.filter(again).length > 1 ? all.slice(0, from) : all.filter(s => !again(s));
        return { ...l, text: kept.join('').trim() };
    }).filter(l => l.text);
}

/** The last turns for a new session, without what was said as another character: given that, it goes on in its manner. */
export function recent(lines: readonly MemoryLine[], character: string): string {
    return asText(withoutRepeats(lines).filter(l => l.who !== 'You' || (l.as ?? '') === character)).slice(-RECENT_MAX);
}

export function loadMemory(lesson: string): Memory | null {
    try {
        const m = JSON.parse(localStorage.getItem(PREFIX + lesson) ?? 'null') as Memory | null;
        return m && typeof m.summary === 'string' && Array.isArray(m.lines) ? m : null;
    } catch { return null; }
}

export function saveMemory(lesson: string, m: Memory): void {
    try { localStorage.setItem(PREFIX + lesson, JSON.stringify(m)); } catch (e) { console.warn('[live voice] the conversation is not kept:', e); }
}

export function deleteMemory(lesson: string): void {
    try { localStorage.removeItem(PREFIX + lesson); } catch { /* storage blocked: nothing was kept */ }
}

const folding = new Map<string, Promise<number>>();

/** Sum up what is overdue; how many lines were. When that fails the turns stay as they are, for the next time. */
export function foldMemory(lesson: string, summarise: (summary: string, lines: string) => Promise<string>): Promise<number> {
    const running = folding.get(lesson);
    if (running) return running;
    let done = 0;
    const work = (async () => {
        for (let m = loadMemory(lesson); m; m = loadMemory(lesson)) {
            const n = overdue(m.lines);
            if (!n) return;
            // One turn can be longer than the server takes.
            const summary = await summarise(m.summary, asText(withoutRepeats(m.lines.slice(0, n))).slice(0, CHUNK_MAX));
            const now = loadMemory(lesson);
            // Deleted meanwhile, or no longer beginning with what was summed up.
            if (now?.id !== m.id || now.summary !== m.summary || !summary) return;
            saveMemory(lesson, { ...now, summary, lines: now.lines.slice(n) });
            done += n;
        }
    })().catch((e: unknown) => { console.warn('[live voice] no summary of the earlier conversation:', e); })
        .then(() => { folding.delete(lesson); return done; });
    folding.set(lesson, work);
    return work;
}
