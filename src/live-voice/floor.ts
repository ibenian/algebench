/**
 * One voice at a time: while the app speaks (the chat reading its answer, the presenter walking through one), the live
 * voice is silenced and its microphone held, so it neither talks over it nor answers it.
 */
/** The live voice, unheard, is waited for no longer than this: Google does not always say when it stopped. */
const LIVE_MS = 4_000;

export class Floor {
    /** The app has the floor. */
    taken = false;
    private appAt = 0;

    /** `speaking`: the app's voice sounds now. `presenting`: a walk-through is under way, silent between its steps too.
     *  `live`: the live voice is saying something, unheard: it gets the floor back once that is over, not mid-sentence. */
    update(speaking: boolean, presenting: boolean, live: boolean, now: number): boolean {
        if (speaking || (this.taken && presenting)) { this.taken = true; this.appAt = now; }
        else if (!live || now - this.appAt > LIVE_MS) this.taken = false;
        return this.taken;
    }
}
