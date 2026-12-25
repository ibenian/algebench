/** The current number travels only as pixels, never in a prompt or tool result. */
export class PictureReceipt {
    private latest?: { code: string; source: string };
    private used = new Set<string>();

    nextCode(): string {
        let code: string;
        do { code = String(1000 + Math.floor(Math.random() * 9000)); } while (this.used.has(code));
        this.used.add(code);
        return code;
    }

    sent(code: string, source: string): void { this.latest = { code, source }; }

    verify(value: unknown) {
        const ok = !!this.latest && String(value ?? '').trim() === this.latest.code;
        return ok ? { ok, source: this.latest?.source } :
            { ok, note: 'These are not the digits of the newest picture. Call look once more and read them there; describe only a picture that matches.' };
    }
}
