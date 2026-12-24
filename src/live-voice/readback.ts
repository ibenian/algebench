/** Chat can generate immediately. Only its automatic playback waits for the question. */
let current: { text: string; done: Promise<void> } | undefined;
export function beforeReply(text: string) {
    return current?.text === text ? current.done : undefined;
}

export class Readback {
    finish: () => void = () => {};
    begin(text: string, speak: (done: () => void) => void) {
        this.finish();
        let release!: () => void;
        const pending = { text, done: new Promise<void>(resolve => { release = resolve; }) };
        current = pending;
        const finish = () => {
            clearTimeout(timer);
            if (current === pending) current = undefined;
            release();
        };
        const timer = setTimeout(finish, 30000);
        this.finish = finish;
        try { speak(finish); } catch { finish(); }
    }
}
