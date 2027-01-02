/**
 * When to send the live voice a new picture of the scene without being asked: as the session starts, and each time the
 * view has changed and settled. A view that keeps changing (a run playing) is sent now and then on the way.
 */
/** Longer than the move to another step or camera view takes, so the picture is of where it ended. */
const SETTLED_MS = 1_000;
const MOVING_MS = 4_000;

export class ViewWatch {
    private sent: string | null = null;
    private retryAt = 0;
    private latest = '';

    /** Only a frame accepted by the open data channel counts as sent. */
    delivered(view: string): void {
        this.sent = view;
        this.movingSince = 0;
        this.retryAt = 0;
    }

    failed(now: number): void { this.retryAt = now + MOVING_MS; }

    private changedAt = 0;
    /** When it began to differ from the one sent; 0 while it does not. */
    private movingSince = 0;

    /** Whether to send one now. `view`: anything that differs when the view does. */
    due(view: string, now: number): boolean {
        if (view !== this.latest) { this.latest = view; this.changedAt = now; }
        if (view === this.sent) { this.movingSince = 0; return false; }
        this.movingSince ||= now;
        if (this.sent !== null && now - this.changedAt < SETTLED_MS && now - this.movingSince < MOVING_MS) return false;
        return now >= this.retryAt;
    }
}

/** Google tells the model that its video is off about 8 seconds after the last picture, and it then says so, again and
 *  again. So the last one is repeated before that, while the talk goes on. */
const REPEAT_MS = 4_000;
/** Quiet for longer, nothing is repeated: it is to fall asleep, at a lower price, 15 seconds after the last word. */
const TALK_MS = 12_000;
export const repeatDue = (sentAt: number, quiet: number, now: number): boolean => now - sentAt >= REPEAT_MS && quiet < TALK_MS;

/** Snapshot by value, including tensor cells edited in place. */
export function sliderKey(sliders: Record<string, Pick<AlgeBenchSliderState, 'value' | 'values'>>): string {
    return JSON.stringify(Object.entries(sliders).map(([id, s]) => [id, s.values ?? s.value]));
}
