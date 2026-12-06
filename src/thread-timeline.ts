/**
 * The Thread Timeline: a lane per thread across the run's frames, docked under the threads' execution trees. Each
 * lane shows its thread's state at every frame (running filled in its colour, ready as a thin bar, blocked hatched,
 * waiting dotted, done a gray line), context switches as ⇄ marks across the lanes, events as glyphs, and the frame
 * shown as a cursor. Above the lanes: what changed into this frame; under them, the sync objects as they are now.
 *
 * The lanes are drawn once per trace; moving to another frame only moves the cursor and rewrites the two text rows,
 * so playback does not flicker. Clicking or dragging on the lanes picks a frame.
 */

import { describeFrame, describeSync, segments, stateWord, isParallel, type ThreadState, type ThreadTrace } from './thread-trace.js';

const NS = 'http://www.w3.org/2000/svg';
function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
}

/** An event's mark on its lane, most telling first when a frame has several. */
const GLYPHS: [string, string][] = [
    ['deadlock', '☠'], ['block', '⛔'], ['wait', '⏸'], ['wake', '⏵'], ['acquire', '🔒'], ['release', '🔓'], ['notify', '🔔'],
    ['fail', '✗'], ['spawn', '✚'], ['join', '⤵'], ['exit', '✓'], ['atomic', '⚛'], ['barrier', '⫴'], ['sleep', '☾'], ['yield', '↷'],
    ['update', '⟳'], ['write', '✎'], ['read', '◦'],
];
const glyphOf = (kind: string) => GLYPHS.find(([k]) => k === kind)?.[1] ?? '•';
const rank = (kind: string) => { const i = GLYPHS.findIndex(([k]) => k === kind);return i < 0 ? GLYPHS.length : i; };

const LANE = 22, AXIS = 16;

export interface ThreadTimeline {
    /** Shows the run at a frame: the cursor, what changed, the sync objects. */
    update(frame: number): void;
    readonly element: HTMLElement;
}

export function threadTimeline(trace: ThreadTrace, pick?: (frame: number) => void): ThreadTimeline {
    const frames = trace.states.length;
    // Narrower cells for long runs, so more of the run is in view.
    const CW = frames <= 30 ? 20 : frames <= 60 ? 14 : 10;
    const root = document.createElement('div');root.className = 'thread-timeline';
    root.setAttribute('role', 'group');root.setAttribute('aria-label', 'Thread timeline');
    const now = document.createElement('div');now.className = 'thread-timeline-now';now.setAttribute('aria-live', 'polite');
    const body = document.createElement('div');body.className = 'thread-timeline-body';
    const names = document.createElement('div');names.className = 'thread-timeline-names';
    names.style.paddingTop = `${AXIS}px`;
    const lanes = document.createElement('div');lanes.className = 'thread-timeline-scroll';
    const sync = document.createElement('div');sync.className = 'thread-timeline-sync';
    body.append(names, lanes);
    root.append(now, body, sync);

    // The lane names: the thread's colour, its name, and its state now (written by update).
    const stateOf = new Map<string, HTMLElement>();
    for (const id of trace.ids) {
        const row = document.createElement('div');row.className = 'thread-timeline-name';row.style.height = `${LANE}px`;
        row.style.setProperty('--thread', trace.color(id));
        const dot = document.createElement('span');dot.className = 'thread-dot';
        const name = document.createElement('span');name.textContent = trace.name(id);
        const st = document.createElement('span');st.className = 'thread-state';
        row.append(dot, name, st);names.append(row);stateOf.set(id, st);
    }

    const width = frames * CW, height = AXIS + trace.ids.length * LANE + 2;
    const s = svg('svg', { width, height, viewBox: `0 0 ${width} ${height}`, class: 'thread-timeline-svg' });
    const defs = svg('defs', {});
    // Blocked: red hatching; waiting: amber dots.
    const hatch = svg('pattern', { id: 'thread-hatch', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' });
    hatch.append(svg('rect', { width: 6, height: 6, class: 'thread-hatch-bg' }), svg('line', { x1: 0, y1: 0, x2: 0, y2: 6, class: 'thread-hatch-line' }));
    const dots = svg('pattern', { id: 'thread-dots', width: 5, height: 5, patternUnits: 'userSpaceOnUse' });
    dots.append(svg('rect', { width: 5, height: 5, class: 'thread-dots-bg' }), svg('circle', { cx: 2.5, cy: 2.5, r: 1, class: 'thread-dots-dot' }));
    defs.append(hatch, dots);s.append(defs);

    // The axis: a tick every 5 frames, numbered every 10 (every 5 on short runs).
    const every = frames <= 30 ? 5 : 10;
    for (let f = 0; f < frames; f += 5) {
        s.append(svg('line', { x1: f * CW, y1: AXIS - 4, x2: f * CW, y2: AXIS, class: 'thread-axis-tick' }));
        if (f % every === 0) { const t = svg('text', { x: f * CW + 2, y: AXIS - 6, class: 'thread-axis-label' });t.textContent = String(f);s.append(t); }
    }
    const laneY = (k: number) => AXIS + k * LANE;
    trace.ids.forEach((id, k) => {
        const g = svg('g', { class: 'thread-lane' });g.style.setProperty('--thread', trace.color(id));
        g.append(svg('rect', { x: 0, y: laneY(k), width: frames * CW, height: LANE, class: `thread-lane-bg${k % 2 ? ' odd' : ''}` }));
        for (const seg of segments(trace, id)) {
            const x = seg.from * CW, w = (seg.to - seg.from + 1) * CW, y = laneY(k), mid = y + LANE / 2;
            const shape = (state: ThreadState): SVGElement | null => {
                switch (state) {
                    case 'running': return svg('rect', { x: x + 0.5, y: y + 3, width: w - 1, height: LANE - 6, rx: 3, class: 'thread-seg running' });
                    case 'runnable': return svg('rect', { x: x + 0.5, y: mid - 2, width: w - 1, height: 4, rx: 2, class: 'thread-seg runnable' });
                    case 'blocked': return svg('rect', { x: x + 0.5, y: y + 5, width: w - 1, height: LANE - 10, rx: 2, class: 'thread-seg blocked' });
                    case 'waiting': return svg('rect', { x: x + 0.5, y: y + 5, width: w - 1, height: LANE - 10, rx: 2, class: 'thread-seg waiting' });
                    case 'done': return svg('line', { x1: x, y1: mid, x2: x + w, y2: mid, class: 'thread-seg done' });
                    case 'new': return svg('line', { x1: x, y1: mid, x2: x + w, y2: mid, class: 'thread-seg new' });
                }
            };
            const el = shape(seg.state);
            if (!el) continue;
            const tip = svg('title', {});
            tip.textContent = `${trace.name(id)}: ${stateWord(seg.state)}${seg.on ? ` on ${seg.on}` : ''}${seg.reason ? ` (${seg.reason})` : ''}, frame${seg.from === seg.to ? ` ${seg.from}` : `s ${seg.from}–${seg.to}`}`;
            el.append(tip);g.append(el);
        }
        s.append(g);
    });
    // Context switches: a dashed line across the lanes where other threads start stepping.
    for (const f of trace.switches) {
        s.append(svg('line', { x1: f * CW, y1: AXIS - 2, x2: f * CW, y2: height, class: 'thread-switch' }));
        const t = svg('text', { x: f * CW, y: AXIS - 6, 'text-anchor': 'middle', class: 'thread-switch-mark' });t.textContent = '⇄';
        const tip = svg('title', {});tip.textContent = `Frame ${f}: context switch — ${describeFrame(trace, f)}`;t.append(tip);
        s.append(t);
    }
    // Events: the most telling one of each thread at each frame, on its lane; events of no thread on the axis.
    trace.events.forEach((list, f) => {
        const byThread = new Map<string, typeof list>();
        for (const e of list) byThread.set(e.thread ?? '', [...(byThread.get(e.thread ?? '') ?? []), e]);
        for (const [id, es] of byThread) {
            const k = trace.ids.indexOf(id);
            const top = [...es].sort((a, b) => rank(a.kind) - rank(b.kind))[0]!;
            const t = svg('text', { x: f * CW + CW / 2, y: k < 0 ? AXIS - 5 : laneY(k) + LANE / 2 + 4, 'text-anchor': 'middle', class: `thread-event thread-event-${top.kind}` });
            t.textContent = glyphOf(top.kind);
            const tip = svg('title', {});tip.textContent = `Frame ${f}: ${es.map(e => e.text ?? e.kind).join(' · ')}`;t.append(tip);
            s.append(t);
        }
    });
    // The frame shown: a column over every lane.
    const cursor = svg('rect', { x: 0, y: AXIS, width: CW, height: height - AXIS, class: 'thread-cursor' });
    s.append(cursor);
    lanes.append(s);

    // The frame shown, for the keys.
    let shown = 0;
    // Click or drag on the lanes: go to that frame. Once clicked (or tabbed to), ← → step a frame, Home / End go to
    // the first / last.
    if (pick) {
        root.tabIndex = 0;
        root.addEventListener('keydown', e => {
            if (e.altKey || e.ctrlKey || e.metaKey) return;
            const to = e.key === 'ArrowLeft' ? shown - 1 : e.key === 'ArrowRight' ? shown + 1 : e.key === 'Home' ? 0 : e.key === 'End' ? frames - 1 : null;
            if (to == null) return;
            // The keys are the timeline's while it has focus: not the page's scroll, nor the app's own step keys.
            e.preventDefault();e.stopPropagation();
            const f = Math.max(0, Math.min(frames - 1, to));
            if (f !== shown) pick(f);
        });
        const at = (e: PointerEvent) => Math.max(0, Math.min(frames - 1, Math.floor((e.clientX - s.getBoundingClientRect().left) / CW)));
        s.addEventListener('pointerdown', e => {
            if (e.button !== 0) return;
            root.focus({ preventScroll: true });
            let last = at(e);pick(last);
            const move = (ev: PointerEvent) => { const f = at(ev);if (f !== last) { last = f;pick(f); } };
            const up = () => { window.removeEventListener('pointermove', move);window.removeEventListener('pointerup', up); };
            window.addEventListener('pointermove', move);window.addEventListener('pointerup', up);
        });
    }

    const mode = isParallel(trace) ? 'parallel: several run at once' : 'concurrent: one runs at a time';
    root.title = `Threads over time (${mode}). Click or drag on the lanes to go to a frame; then ← → step a frame, Home and End go to the first and last.`;
    return {
        element: root,
        update(frame: number) {
            const f = Math.max(0, Math.min(frames - 1, frame));
            shown = f;
            cursor.setAttribute('x', String(f * CW));
            for (const id of trace.ids) {
                const st = trace.states[f]![id]!.state, el = stateOf.get(id)!;
                el.textContent = stateWord(st);el.dataset.state = st;
            }
            const changed = describeFrame(trace, f);
            now.replaceChildren();
            const label = document.createElement('b');label.textContent = `Frame ${f}`;
            now.append(label, changed ? ` · ${changed}` : ' · no thread changed state');
            sync.replaceChildren(...Object.entries(trace.sync[f] ?? {}).map(([id, o]) => {
                const chip = document.createElement('span');chip.className = `thread-sync thread-sync-${o.kind}`;
                const name = document.createElement('b');name.textContent = o.label ?? id;
                chip.append(name, ` ${o.kind} · ${describeSync(trace, o)}`);
                return chip;
            }));
            sync.hidden = !sync.childElementCount;
            // Keep the cursor in view, scrolling no further than needed.
            const left = f * CW, right = left + CW;
            if (left < lanes.scrollLeft) lanes.scrollLeft = Math.max(0, left - CW * 2);
            else if (right > lanes.scrollLeft + lanes.clientWidth) lanes.scrollLeft = right - lanes.clientWidth + CW * 2;
        },
    };
}
