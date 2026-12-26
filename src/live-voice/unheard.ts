/**
 * What the app said aloud while the live voice was silenced. It is not played to the model, which takes every voice it
 * hears for the learner's: the model reads it with get_status, section chat.
 */
export interface Said { who: string; text: string }

/** Kept in full, the latest: a tool's result stays in the session and is paid for again on every turn. */
const MAX = 4_000;

export class Unheard {
    private lines: Said[] = [];

    add(who: string, text: string): void {
        const said = text.replace(/\s+/g, ' ').trim();
        if (said) this.lines = latest([...this.lines, { who, text: said }], MAX);
    }

    read(): Said[] { return this.lines.map(l => ({ ...l })); }

    clear(): void { this.lines = []; }
}

/** The end of it, as far back as `max` characters go. */
export function latest(lines: readonly Said[], max: number): Said[] {
    const out: Said[] = [];
    let left = max;
    for (const l of [...lines].reverse()) {
        if (left <= 0) break;
        out.unshift(l.text.length <= left ? l : { who: l.who, text: `…${l.text.slice(-left)}` });
        left -= l.text.length;
    }
    return out;
}
