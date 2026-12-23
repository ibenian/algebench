import { focusTarget } from '/live-voice/focus.js';
import type { PictureTarget } from '/live-voice/picture.js';
/** Explicit requests only. Text arrives in fragments, sometimes mid-word. */
export function asksToLook(text: string): boolean {
    const words = text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/ı/g, 'i')
        .replace(/[^a-z0-9]+/g, ' ').trim();
    return /^(?:(?:lutfen|simdi|bir|bi|tekrar|yeniden|hadi) )*(?:ekrana|ekranima|sahneye|goruntuye) (?:(?:bir|bi|tekrar|yeniden|simdi|lutfen) )*(?:bak|baksana|bakabilir misin|bakar misin|goz at)(?: lutfen)?$/.test(words)
        || /^(?:please )?(?:look at|check) (?:my |the )?(?:screen|scene|viewport)(?: again| now| please)?$/.test(words);
}

/** Coalesce the model's look and the local shortcut for the same utterance.
 * A new learner turn or a second explicit look always requests a fresh frame. */
export class ScreenRequest {
    private timer?: ReturnType<typeof setTimeout>;
    private request?: { source: 'voice' | 'tool'; at: number; target: PictureTarget; result: Promise<string> };
    private readonly capture: (target: PictureTarget) => Promise<string>;
    constructor(capture: (target: PictureTarget) => Promise<string>) { this.capture = capture; }

    reset(): void {
        clearTimeout(this.timer);
        this.request = undefined;
    }

    update(text: string): void {
        clearTimeout(this.timer);
        if (asksToLook(text) && !this.request) {
            this.timer = setTimeout(() => {
                const target = focusTarget();
                if (target === 'typealong') return;
                const result = this.capture(target);
                this.request = { source: 'voice', at: Date.now(), target, result };
                // The capture path shows the failure in the UI.
                void result.catch(() => {});
            }, 200);
        }
    }

    look(target: PictureTarget = focusTarget()): Promise<string> {
        clearTimeout(this.timer);
        const result = this.request?.source === 'voice' && this.request.target === target && Date.now() - this.request.at < 4000
            ? this.request.result : this.capture(target);
        this.request = { source: 'tool', at: Date.now(), target, result };
        return result;
    }
}
