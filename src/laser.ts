/**
 * The one laser pointer on screen. Two things draw one: the presenter's hand (presenter.ts) and each animation card
 * (structure/animation-view.ts). Whoever shows its own takes it here, and the one showing before goes at once, so the
 * eye never has two to follow.
 */
let hideShown: (() => void) | null = null;

/** Show a laser: `hide` is how to take it off at once when another is shown. Taking it again keeps it. */
export function takeLaser(hide: () => void): void {
    if (hideShown === hide) return;
    const before = hideShown;
    hideShown = hide;
    before?.();
}

/** The laser shown with `hide` has gone by itself; nothing to take off any more. */
export function releaseLaser(hide: () => void): void {
    if (hideShown === hide) hideShown = null;
}

/** The animation cards playing now: each points with its own laser, so the presenter's stays off meanwhile. */
const playing = new Set<{readonly isConnected: boolean}>();
/** `card` starts playing: the presenter's laser goes, and stays off until the card stops (or leaves the page). */
export function cardPlays(card: {readonly isConnected: boolean}): void {
    playing.add(card);
    const before = hideShown;
    hideShown = null;
    before?.();
}
export function cardStops(card: {readonly isConnected: boolean}): void { playing.delete(card); }
export function cardPointing(): boolean {
    for (const c of playing) if (!c.isConnected) playing.delete(c);
    return playing.size > 0;
}

/**
 * The presenter's one hand, taken in turn. A beat may ring one thing while it draws an arrow to another: both moved the
 * one pointer at once, back and forth every frame, which looked like two. Who asks first has it, the next waits for it.
 */
export function createHand(): () => Promise<() => void> {
    let last: Promise<void> = Promise.resolve();
    return async () => {
        const before = last;
        let free!: () => void;
        last = new Promise<void>(res => { free = res; });
        await before;
        return free;
    };
}
