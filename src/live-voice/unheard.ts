/**
 * What the app said aloud while the live voice was silenced: it cannot hear that, and the session takes no text. So the
 * page gives it the words afterwards, as a picture of them at once (unheardCard) and in full with its next tool result.
 */
export interface Said { who: string; text: string }

/** Kept in full, the latest; a tool's result stays in the session and is paid for again on every turn. */
const MAX = 4_000;
/** On the picture: as much as stays readable in one message to Google. */
const CARD_MAX = 1_200;
const MAX_BYTES = 46_000;

export class Unheard {
    private lines: Said[] = [];

    add(who: string, text: string): void {
        const said = text.replace(/\s+/g, ' ').trim();
        if (said) this.lines = latest([...this.lines, { who, text: said }], MAX);
    }

    get some(): boolean { return this.lines.length > 0; }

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

/** The words as a picture: a base64 JPEG small enough for one message. */
export function unheardCard(lines: readonly Said[]): string {
    const canvas = document.createElement('canvas'), draw = canvas.getContext('2d')!;
    const width = 960, margin = 28, line = 34, font = '25px sans-serif';
    draw.font = font;
    const rows: { text: string; bold?: boolean }[] = [{ text: 'SAID WHILE YOU WERE SILENT', bold: true }];
    for (const { who, text } of latest(lines, CARD_MAX)) {
        rows.push({ text: `${who}:`, bold: true });
        let row = '';
        for (const word of text.split(' ')) {
            if (row && draw.measureText(`${row} ${word}`).width > width - 2 * margin) { rows.push({ text: row }); row = word; }
            else row = row ? `${row} ${word}` : word;
        }
        rows.push({ text: row });
    }
    const height = rows.length * line + 2 * margin;
    for (let scale = 1; ; scale *= 0.85) {
        canvas.width = Math.round(width * scale);
        canvas.height = Math.round(height * scale);
        draw.scale(scale, scale);
        draw.fillStyle = '#fff';
        draw.fillRect(0, 0, width, height);
        draw.fillStyle = '#000';
        draw.textBaseline = 'top';
        rows.forEach((r, i) => { draw.font = r.bold ? `bold ${font}` : font; draw.fillText(r.text, margin, margin + i * line); });
        for (const quality of [0.8, 0.6, 0.45]) {
            const jpeg = canvas.toDataURL('image/jpeg', quality).split(',')[1]!;
            if (jpeg.length * 0.75 <= MAX_BYTES) return jpeg;
        }
    }
}
