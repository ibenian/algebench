/**
 * The playback bar's thread view, for a run of several threads: a thin strip under the track coloured, frame by
 * frame, by the thread that steps (several colours where threads step at once on several cores), with a mark at each
 * context switch; and, beside the counter, the thread that owns the frame shown (its circle and name, in its colour)
 * then the other live threads as small circles: filled while running on another core, hollow while ready, outlined
 * red while blocked, amber while waiting. A context switch into the frame shown pulses the pill once.
 *
 * Colours and ids come from the one thread trace of the run (thread-context.ts), so a thread looks the same here as
 * in the Code panel and in every object. Nothing is shown for a run of one thread.
 */

import { activeThreads } from './thread-context.js';
import { stateWord, type ThreadTrace } from './thread-trace.js';

export interface ThreadPlayback {
    /** Shows the run at the playback value, or hides the view when the run playing is not one of several threads. */
    update(value: number, min: number, max: number, slider: string | undefined): void;
}

/** Inset of the strip, so frame f lines up with the track's thumb at f (the thumb's half width). */
const INSET = 8;

export function threadPlayback(track: HTMLInputElement, counter: HTMLElement): ThreadPlayback {
    const wrap = document.createElement('div');wrap.className = 'state-player-track';
    track.replaceWith(wrap);
    const strip = document.createElement('div');strip.className = 'state-player-threads';strip.hidden = true;
    strip.setAttribute('aria-hidden', 'true');
    wrap.append(track, strip);
    const now = document.createElement('span');now.className = 'state-player-thread';now.hidden = true;
    now.setAttribute('aria-live', 'polite');
    counter.after(now);

    let drawn: { trace: ThreadTrace; min: number; max: number } | null = null;
    let lastFrame = -1, lastOwner = '';

    function draw(trace: ThreadTrace, min: number, max: number) {
        strip.replaceChildren();
        const span = Math.max(1, max - min);
        // Frame f covers half a frame on each side of its thumb position.
        const at = (f: number) => `calc(${INSET}px + (100% - ${2 * INSET}px) * ${(f - min - 0.5) / span})`;
        const width = (n: number) => `calc((100% - ${2 * INSET}px) * ${n / span})`;
        const key = (f: number) => (trace.steps[f] ?? []).map(s => s.thread).join(',');
        for (let f = min; f <= max;) {
            const k = key(f);let g = f + 1;
            while (g <= max && key(g) === k && !trace.switches.has(g)) g++;
            if (k) {
                const seg = document.createElement('span');seg.className = 'state-player-seg';
                const ids = k.split(',');
                const colors = ids.map(id => trace.color(id));
                // Threads stepping at once: their colours stacked in bands.
                seg.style.background = colors.length === 1 ? colors[0]!
                    : `linear-gradient(${colors.map((c, i) => `${c} ${(i / colors.length) * 100}%, ${c} ${((i + 1) / colors.length) * 100}%`).join(', ')})`;
                seg.style.left = at(f);seg.style.width = width(g - f);
                if (trace.switches.has(f) && f > min) seg.classList.add('switch');
                seg.title = `${ids.map(id => trace.name(id)).join(' + ')}: frame${g - 1 > f ? `s ${f}–${g - 1}` : ` ${f}`}`;
                strip.append(seg);
            }
            f = g;
        }
        drawn = { trace, min, max };
        // One pill width for the whole run: the longest name, so switching threads never resizes it.
        now.style.setProperty('--owner-ch', String(Math.max(1, ...trace.ids.map(id => trace.name(id).length))));
    }

    function dot(trace: ThreadTrace, id: string, frame: number): HTMLElement {
        const d = document.createElement('span');d.className = 'state-player-other';
        const st = trace.states[frame]?.[id]?.state ?? 'runnable';
        d.dataset.state = st;d.style.setProperty('--thread', trace.color(id));
        d.title = `${trace.name(id)}: ${stateWord(st)}`;
        return d;
    }

    return {
        update(value, min, max, slider) {
            const a = activeThreads();
            if (!a || (slider && a.slider && a.slider !== slider)) {
                strip.hidden = true;now.hidden = true;wrap.classList.remove('has-threads');drawn = null;lastFrame = -1;lastOwner = '';
                return;
            }
            const { trace } = a;
            const redraw = drawn?.trace !== trace || drawn.min !== min || drawn.max !== max;
            if (redraw) { draw(trace, min, max);lastFrame = -1;lastOwner = ''; }
            strip.hidden = false;now.hidden = false;wrap.classList.add('has-threads');
            const frame = Math.max(0, Math.min(trace.steps.length - 1, Math.round(value)));
            // The same frame again (several events announce one move): leave the pill, and its pulse, as it is.
            if (frame === lastFrame) return;
            const arrived = lastFrame >= 0;
            const stepping = (trace.steps[frame] ?? []).map(s => s.thread);
            const owner = stepping[0] ?? '';
            now.replaceChildren();
            if (owner) {
                const pill = document.createElement('span');pill.className = 'state-player-owner';
                pill.style.setProperty('--thread', trace.color(owner));
                const name = document.createElement('b');name.textContent = trace.name(owner);
                pill.append(name);now.append(pill);
                // A context switch into this frame (moving onto it, not standing on it) pulses the pill once.
                if (arrived && trace.switches.has(frame) && owner !== lastOwner) {
                    pill.classList.add('switched');
                }
            } else {
                const idle = document.createElement('span');idle.className = 'state-player-owner idle';idle.textContent = '—';idle.title = 'No thread steps at this frame';
                now.append(idle);
            }
            // The other live threads (started, not finished), in a slot as wide as every other thread's dot needs, so
            // the bar keeps its layout as threads start and finish.
            const others = document.createElement('span');others.className = 'state-player-others';
            others.style.width = `${Math.max(0, trace.ids.length - 1) * 12}px`;
            for (const id of trace.ids) {
                if (id === owner) continue;
                const st = trace.states[frame]?.[id]?.state;
                if (!st || st === 'new' || st === 'done') continue;
                others.append(dot(trace, id, frame));
            }
            now.append(others);
            const live = trace.ids.filter(id => id !== owner && !['new', 'done'].includes(trace.states[frame]?.[id]?.state ?? 'new'));
            now.title = owner
                ? `Frame ${frame} is ${trace.name(owner)}'s step${stepping.length > 1 ? ` (with ${stepping.slice(1).map(id => trace.name(id)).join(', ')} on other cores)` : ''}`
                  + (trace.switches.has(frame) ? ': a context switch' : '')
                  + (live.length ? `. Also live: ${live.map(id => `${trace.name(id)} ${stateWord(trace.states[frame]![id]!.state)}`).join(', ')}` : '')
                : `Frame ${frame}: no thread steps`;
            now.setAttribute('aria-label', now.title);
            lastFrame = frame;lastOwner = owner;
        },
    };
}
