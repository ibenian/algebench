/**
 * Threads in a recorded run. A thread-aware trace is an ordinary trace table (one row per frame, as the Code panel
 * steps through it) with a few reserved columns; nothing else about the table changes, and a table without them is
 * the single-threaded run it always was. See docs/thread-trace.md for the conventions.
 *
 * - `thread`   the thread that steps at this frame; the row's `line` (and `calls`) are its.
 * - `parallel` other threads stepping at the same frame, on other cores: `[{thread, line, calls?}]`.
 * - `threads`  every thread's state at this frame: `{id: {state, reason?, on?, name?, color?, cpu?, vars?}}`.
 * - `event`    what happened at this frame (one object, or a list): `{kind, thread?, object?, text?}`.
 * - `sync`     the synchronization objects at this frame: `{id: {kind, owner?, holders?, waiters?, count?, value?}}`.
 *
 * Only `thread` is required. Without `threads` each thread's state is derived from when it steps (running while it
 * steps, runnable in between, new before its first step, done after its last); without `event` context switches are
 * still found, from the change of which threads step. Pure, so it is testable.
 */

import type { ExecFrame } from './exec-tree.js';

export type ThreadState = 'new' | 'runnable' | 'running' | 'blocked' | 'waiting' | 'done';
export const THREAD_STATES: readonly ThreadState[] = ['new', 'runnable', 'running', 'blocked', 'waiting', 'done'];

export interface ThreadInfo {
    state: ThreadState;
    /** Why it is in this state: "waiting for lock", "time slice over", "notified". */
    reason?: string;
    /** The sync object it is blocked or waiting on. */
    on?: string;
    name?: string;
    color?: string;
    /** The core it runs on, for parallel runs. */
    cpu?: number;
    /** Its own variables (locals), apart from the shared ones in the row's other columns. */
    vars?: Record<string, unknown>;
}
export interface ThreadEvent { kind: string; thread?: string; object?: string; text?: string }
export interface SyncObject {
    kind: string;
    label?: string;
    /** A lock's holder (null: free). */
    owner?: string | null;
    /** Holders of a shared lock or semaphore permits. */
    holders?: string[];
    /** Threads queued on it. */
    waiters?: string[];
    /** A semaphore's permits left, a barrier's arrivals, a counter. */
    count?: number;
    /** A semaphore's permits in all, a barrier's parties. */
    size?: number;
    value?: unknown;
    /**
     * What it guards, by name: a variable (a column of the trace) or a visualization object (its element id). A
     * logical relation (threads that follow the protocol take it before touching these), not a pointer.
     */
    protects?: string[];
}
/** One thread's step at a frame. */
export interface ThreadStep { thread: string; line: number; calls?: number[]; file?: string }
/** A change of state from the frame before. */
export interface StateChange { thread: string; from: ThreadState; to: ThreadState; reason?: string }

export interface ThreadTrace {
    /** The threads, in the order they first appear. */
    ids: string[];
    name: (id: string) => string;
    color: (id: string) => string;
    /** Per frame: the threads stepping at it (the row's own `thread` first). */
    steps: ThreadStep[][];
    /** Per frame: every thread's state. */
    states: Record<string, ThreadInfo>[];
    /** Per frame: its events. */
    events: ThreadEvent[][];
    /** Per frame: its sync objects. */
    sync: Record<string, SyncObject>[];
    /** Per thread: its own frames, and the frame of the whole run each one is. */
    own: Map<string, { frames: ExecFrame[]; global: number[] }>;
    /** Frames where a thread steps that did not step before: a context switch (the first frame is none). */
    switches: Set<number>;
}

/** Thread colours, in order of appearance: no gold (the running node), no red (blocked). */
export const THREAD_COLORS = ['#4f9de0', '#e0875a', '#4fb39a', '#b69bea', '#d36ba6', '#8fbf5a', '#5ac3c9', '#c9a35a'];

type Row = Record<string, unknown>;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const idOf = (v: unknown): string | null => typeof v === 'string' && v ? v : typeof v === 'number' ? String(v) : null;

function stepsOf(row: Row, lineColumn: string, callsColumn?: string): ThreadStep[] {
    const out: ThreadStep[] = [];
    const own = idOf(row.thread);
    if (own) {
        const calls = callsColumn && Array.isArray(row[callsColumn]) ? row[callsColumn] as number[] : undefined;
        out.push({ thread: own, line: Number(row[lineColumn]) || 0, calls, file: typeof row.file === 'string' ? row.file : undefined });
    }
    if (Array.isArray(row.parallel)) for (const p of row.parallel) {
        const id = isObj(p) ? idOf(p.thread) : null;
        if (!id || out.some(s => s.thread === id)) continue;
        out.push({ thread: id, line: Number(p.line) || 0, calls: Array.isArray(p.calls) ? p.calls as number[] : undefined, file: typeof p.file === 'string' ? p.file : undefined });
    }
    return out;
}

/** The thread ids a table names, in order of appearance. */
export function threadIds(rows: readonly Row[]): string[] {
    const ids: string[] = [];
    const add = (id: string | null) => { if (id && !ids.includes(id)) ids.push(id); };
    for (const row of rows) {
        add(idOf(row.thread));
        if (Array.isArray(row.parallel)) row.parallel.forEach(p => add(isObj(p) ? idOf(p.thread) : null));
        if (isObj(row.threads)) Object.keys(row.threads).forEach(add);
    }
    return ids;
}

/** Whether a trace table is a run of two or more threads: the visualizer shows its threads only then. */
export function isThreadTrace(rows: readonly Row[] | undefined): boolean {
    return !!rows && rows.some(r => idOf(r.thread) != null) && threadIds(rows).length >= 2;
}

const STATE_SET = new Set<string>(THREAD_STATES);

export function threadTrace(rows: readonly Row[], lineColumn = 'line', callsColumn?: string): ThreadTrace {
    const ids = threadIds(rows);
    const steps = rows.map(r => stepsOf(r, lineColumn, callsColumn));
    // Each thread's first and last step, for states that are not recorded.
    const first = new Map<string, number>(), last = new Map<string, number>();
    steps.forEach((s, f) => s.forEach(({ thread }) => { if (!first.has(thread)) first.set(thread, f);last.set(thread, f); }));
    const names = new Map<string, string>(), colors = new Map<string, string>();
    const states: Record<string, ThreadInfo>[] = [];
    let previous: Record<string, ThreadInfo> = {};
    rows.forEach((row, f) => {
        const given = isObj(row.threads) ? row.threads : {};
        const stepping = new Set(steps[f]!.map(s => s.thread));
        const now: Record<string, ThreadInfo> = {};
        for (const id of ids) {
            const g = given[id];
            if (isObj(g) && typeof g.state === 'string' && STATE_SET.has(g.state)) {
                const info: ThreadInfo = { state: g.state as ThreadState };
                if (typeof g.reason === 'string') info.reason = g.reason;
                if (typeof g.on === 'string') info.on = g.on;
                if (typeof g.cpu === 'number') info.cpu = g.cpu;
                if (isObj(g.vars)) info.vars = g.vars;
                now[id] = info;
            } else if (isObj(given) && Object.keys(given).length && previous[id] && !stepping.has(id)) {
                // A snapshot that leaves a thread out: it is as it was, unless it steps now.
                now[id] = { ...previous[id]! };
            } else {
                const a = first.get(id), b = last.get(id);
                const state: ThreadState = stepping.has(id) ? 'running' : a == null || f < a ? 'new' : f > b! ? 'done' : 'runnable';
                now[id] = { state };
            }
            if (isObj(g)) {
                if (typeof g.name === 'string' && !names.has(id)) names.set(id, g.name);
                if (typeof g.color === 'string' && !colors.has(id)) colors.set(id, g.color);
            }
        }
        states.push(now);previous = now;
    });
    const events = rows.map(r => (Array.isArray(r.event) ? r.event : Array.isArray(r.events) ? r.events : r.event != null ? [r.event] : [])
        .filter(isObj).filter(e => typeof e.kind === 'string')
        .map(e => ({ kind: e.kind as string, ...(idOf(e.thread) ? { thread: idOf(e.thread)! } : {}), ...(typeof e.object === 'string' ? { object: e.object } : {}),
            ...(typeof e.text === 'string' ? { text: e.text } : {}) })));
    const sync = rows.map(r => {
        const out: Record<string, SyncObject> = {};
        if (isObj(r.sync)) for (const [k, v] of Object.entries(r.sync)) if (isObj(v) && typeof v.kind === 'string') out[k] = v as unknown as SyncObject;
        return out;
    });
    const own = new Map<string, { frames: ExecFrame[]; global: number[] }>(ids.map(id => [id, { frames: [], global: [] }]));
    steps.forEach((s, f) => s.forEach(st => {
        const o = own.get(st.thread)!;
        o.frames.push(st.calls ? { line: st.line, calls: st.calls } : { line: st.line });o.global.push(f);
    }));
    // A context switch: a thread steps that did not step last time any did (frames where none steps, as when every
    // thread is blocked, are skipped; a core going idle is none), or the row says so.
    const switches = new Set<number>();
    let before: string[] | null = null;
    steps.forEach((s, f) => {
        const now = s.map(x => x.thread);
        if ((before && now.some(id => !before!.includes(id))) || events[f]!.some(e => e.kind === 'switch')) switches.add(f);
        if (now.length) before = now;
    });
    const index = (id: string) => Math.max(0, ids.indexOf(id));
    return {
        ids, steps, states, events, sync, own, switches,
        name: id => names.get(id) ?? id,
        color: id => colors.get(id) ?? THREAD_COLORS[index(id) % THREAD_COLORS.length]!,
    };
}

/** A thread's own frame at a frame of the whole run: its last step by then (-1 before its first). */
export function localFrame(trace: ThreadTrace, id: string, frame: number): number {
    const global = trace.own.get(id)?.global ?? [];
    let lo = 0, hi = global.length - 1, at = -1;
    while (lo <= hi) { const mid = (lo + hi) >> 1;if (global[mid]! <= frame) { at = mid;lo = mid + 1; } else hi = mid - 1; }
    return at;
}

/** Where a thread is at a frame: the line it last stepped (and in which file), or null before it starts and once done. */
export function threadLine(trace: ThreadTrace, id: string, frame: number): { line: number; file?: string } | null {
    const st = trace.states[frame]?.[id]?.state;
    if (!st || st === 'new' || st === 'done') return null;
    const local = localFrame(trace, id, frame);
    if (local < 0) return null;
    const global = trace.own.get(id)!.global[local]!;
    const step = trace.steps[global]!.find(s => s.thread === id)!;
    return { line: step.line, file: step.file };
}

/** The threads running at a frame. */
export function runningAt(trace: ThreadTrace, frame: number): string[] {
    return trace.ids.filter(id => trace.states[frame]?.[id]?.state === 'running');
}

/** What changed into a frame: each thread whose state is not what it was the frame before. */
export function stateChanges(trace: ThreadTrace, frame: number): StateChange[] {
    if (frame <= 0 || frame >= trace.states.length) return [];
    const was = trace.states[frame - 1]!, now = trace.states[frame]!;
    return trace.ids.filter(id => was[id]!.state !== now[id]!.state)
        .map(id => ({ thread: id, from: was[id]!.state, to: now[id]!.state, ...(now[id]!.reason ? { reason: now[id]!.reason } : {}) }));
}

/** A thread's states over the run as runs of frames: what a timeline lane draws. */
export interface Segment { from: number; to: number; state: ThreadState; reason?: string; on?: string }
export function segments(trace: ThreadTrace, id: string): Segment[] {
    const out: Segment[] = [];
    trace.states.forEach((s, f) => {
        const info = s[id]!, prev = out[out.length - 1];
        if (prev && prev.state === info.state && prev.reason === info.reason && prev.on === info.on && prev.to === f - 1) prev.to = f;
        else out.push({ from: f, to: f, state: info.state, ...(info.reason ? { reason: info.reason } : {}), ...(info.on ? { on: info.on } : {}) });
    });
    return out;
}

/** Whether two or more threads ran at the same frame anywhere in the run: parallel, not just concurrent. */
export function isParallel(trace: ThreadTrace): boolean {
    return trace.states.some(s => Object.values(s).filter(i => i.state === 'running').length > 1);
}

const STATE_WORDS: Record<ThreadState, string> = { new: 'not started', runnable: 'ready', running: 'running', blocked: 'blocked', waiting: 'waiting', done: 'done' };
export const stateWord = (s: ThreadState) => STATE_WORDS[s];

/** A thread's state at a frame in words: "blocked on lock (held by T1) · line 6". */
export function describeThread(trace: ThreadTrace, id: string, frame: number): string {
    const info = trace.states[frame]?.[id];
    if (!info) return '';
    return [stateWord(info.state), threadDetail(trace, id, frame)].filter(Boolean).join(' ');
}

/** What a thread's state word leaves out: what it waits on and who holds it, why, and its line. */
export function threadDetail(trace: ThreadTrace, id: string, frame: number): string {
    const info = trace.states[frame]?.[id];
    if (!info) return '';
    const parts: string[] = [];
    if (info.on) {
        const obj = trace.sync[frame]?.[info.on];
        const holder = obj?.owner ? ` held by ${trace.name(obj.owner)}` : obj?.holders?.length ? ` held by ${obj.holders.map(trace.name).join(', ')}` : '';
        parts.push(`on ${obj?.label ?? info.on}${holder ? ` (${holder.trim()})` : ''}`);
    }
    // The live holder says more than the reason given when it blocked, which may be out of date.
    if (info.reason && !(info.on && (info.reason.includes(info.on) || /held by/.test(parts[parts.length - 1]!)))) parts.push(`${parts.length ? '· ' : ''}${info.reason}`);
    const at = threadLine(trace, id, frame);
    if (at) parts.push(`${parts.length ? '· ' : ''}line ${at.line}`);
    return parts.join(' ');
}

/**
 * What happened at a frame, in a sentence a learner reads: the context switch (who stopped, who started, and why),
 * the other state changes, and the events. Empty when nothing did.
 */
export function describeFrame(trace: ThreadTrace, frame: number): string {
    const changes = stateChanges(trace, frame);
    const out: string[] = [];
    if (trace.switches.has(frame)) {
        const now = trace.steps[frame]!.map(s => s.thread);
        let f = frame - 1;
        while (f >= 0 && !trace.steps[f]!.length) f--;
        const was = f >= 0 ? trace.steps[f]!.map(s => s.thread) : [];
        const off = was.filter(id => !now.includes(id)), on = now.filter(id => !was.includes(id));
        // Why the one switched out stopped: its state now.
        const why = off.map(id => { const i = trace.states[frame]![id]!;return i.state === 'running' ? '' : `${trace.name(id)} ${stateWord(i.state)}${i.reason ? `: ${i.reason}` : ''}`; }).filter(Boolean);
        if (off.length || on.length) out.push(`⇄ ${off.map(trace.name).join(', ') || '—'} → ${on.map(trace.name).join(', ') || '—'}${why.length ? ` (${why.join('; ')})` : ''}`);
    }
    // A change an event of the thread already tells (it blocks, waits, wakes, finishes) is not said twice.
    const told = new Set((trace.events[frame] ?? []).filter(e => e.thread && /^(block|wait|wake|exit|sleep|spawn)$/.test(e.kind)).map(e => e.thread!));
    for (const c of changes) {
        if (told.has(c.thread)) continue;
        // Said by the switch already: the one switched in starting, the one switched out stopping.
        if (trace.switches.has(frame) && (c.to === 'running' || (c.from === 'running' && !trace.steps[frame]!.some(s => s.thread === c.thread)))) continue;
        out.push(`${trace.name(c.thread)} ${stateWord(c.from)} → ${stateWord(c.to)}${c.reason ? `: ${c.reason}` : ''}`);
    }
    for (const e of trace.events[frame] ?? []) out.push(e.text ?? `${e.thread ? `${trace.name(e.thread)} ` : ''}${e.kind}${e.object ? ` ${e.object}` : ''}`);
    return out.join(' · ');
}

/** A sync object at a frame in words: "held by T1 · T2 waiting", "1 of 2 permits free", "ready = True". */
export function describeSync(trace: ThreadTrace, o: SyncObject): string {
    const names = (ids?: string[]) => (ids ?? []).map(trace.name).join(', ');
    const parts: string[] = [];
    switch (o.kind) {
        case 'mutex': parts.push(o.owner ? `held by ${trace.name(o.owner)}` : 'free');break;
        case 'semaphore': parts.push(`${o.count ?? 0}${o.size != null ? ` of ${o.size}` : ''} permit${o.count === 1 ? '' : 's'} free`);if (o.holders?.length) parts.push(`held by ${names(o.holders)}`);break;
        case 'rwlock': parts.push(o.owner ? `${trace.name(o.owner)} writing` : o.holders?.length ? `${names(o.holders)} reading` : 'free');break;
        case 'barrier': parts.push(`${o.count ?? 0}${o.size != null ? ` of ${o.size}` : ''} arrived`);break;
        case 'condition': break;
        default:
            if (o.owner !== undefined) parts.push(o.owner ? `held by ${trace.name(o.owner)}` : 'free');
            if (o.count != null) parts.push(`count ${o.count}`);
    }
    if (o.value !== undefined) parts.push(`= ${typeof o.value === 'boolean' ? (o.value ? 'True' : 'False') : JSON.stringify(o.value)}`);
    if (o.waiters?.length) parts.push(`${names(o.waiters)} waiting`);
    else if (o.kind === 'condition') parts.push('no one waiting');
    return parts.join(' · ');
}

/**
 * A thread's relation to a sync object at a frame: it has `acquired` it (a lock's owner, a permit's or a read lock's
 * holder) or is `waiting` for it (queued, blocked or waiting on it). A thread waiting for another to finish (a join)
 * has the other thread as its object, of kind `thread`. These are synchronization relations, not execution states:
 * a thread holding a lock may be switched out, and stays its owner.
 */
export type Hold = 'acquired' | 'waiting';
export interface Relation { thread: string; sync: string; kind: string; rel: Hold; mode?: 'read' | 'write' | 'permit' }

export function syncRelations(trace: ThreadTrace, frame: number): Relation[] {
    const out: Relation[] = [];
    const seen = new Set<string>();
    const add = (r: Relation) => { const k = `${r.thread}|${r.sync}`;if (!seen.has(k) && trace.ids.includes(r.thread)) { seen.add(k);out.push(r); } };
    const objects = trace.sync[frame] ?? {};
    for (const [id, o] of Object.entries(objects)) {
        if (o.owner) add({ thread: o.owner, sync: id, kind: o.kind, rel: 'acquired', ...(o.kind === 'rwlock' ? { mode: 'write' as const } : {}) });
        for (const h of o.holders ?? []) add({ thread: h, sync: id, kind: o.kind, rel: 'acquired', ...(o.kind === 'rwlock' ? { mode: 'read' as const } : o.kind === 'semaphore' ? { mode: 'permit' as const } : {}) });
    }
    // Waiting comes after holding: a thread listed both ways (re-entering) shows as holding.
    for (const [id, o] of Object.entries(objects)) for (const w of o.waiters ?? []) add({ thread: w, sync: id, kind: o.kind, rel: 'waiting' });
    // A blocked or waiting thread names what it waits on, even when the row records no queue: a sync object, or a thread (join).
    for (const id of trace.ids) {
        const info = trace.states[frame]?.[id];
        if (!info?.on || (info.state !== 'blocked' && info.state !== 'waiting')) continue;
        add({ thread: id, sync: info.on, kind: objects[info.on]?.kind ?? (trace.ids.includes(info.on) ? 'thread' : 'object'), rel: 'waiting' });
    }
    const order = (r: Relation) => (r.rel === 'acquired' ? 0 : 1) * 1000 + trace.ids.indexOf(r.thread);
    return out.sort((a, b) => order(a) - order(b));
}

/** The sync objects guarding something at a frame: those whose `protects` names any of `refs`. */
export function guardsOf(trace: ThreadTrace, frame: number, refs: readonly string[]): string[] {
    return Object.entries(trace.sync[frame] ?? {}).filter(([, o]) => o.protects?.some(p => refs.includes(p))).map(([id]) => id);
}

/** The relations on whatever guards `refs` at a frame: who has acquired it, who waits for it. */
export function guardRelations(trace: ThreadTrace, frame: number, refs: readonly string[]): Relation[] {
    const guards = new Set(guardsOf(trace, frame, refs));
    return guards.size ? syncRelations(trace, frame).filter(r => guards.has(r.sync)) : [];
}

/** Every name any sync object protects anywhere in the run: what may show threading at all (fixed for the run). */
const protectedCache = new WeakMap<ThreadTrace, Set<string>>();
export function protectedNames(trace: ThreadTrace): Set<string> {
    let out = protectedCache.get(trace);
    if (out) return out;
    out = new Set<string>();
    for (const objects of trace.sync) for (const o of Object.values(objects)) o.protects?.forEach(p => out!.add(p));
    protectedCache.set(trace, out);
    return out;
}

/** The columns of `table` an expression reads at the playing frame: `dataTable('trace', frame, 'counter')` → counter. */
export function columnsRead(expr: string | undefined, table: string): string[] {
    if (!expr) return [];
    const esc = table.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`dataTable\\(\\s*['"]${esc}['"]\\s*,\\s*frame\\s*,\\s*['"]([^'"]+)['"]`, 'g');
    return [...expr.matchAll(re)].map(m => m[1]!);
}

/** A thread's latest access to a shared value: a read, a write, or an atomic update (one change). */
export interface Access { thread: string; kind: 'read' | 'write' | 'update'; frame: number }
const ACCESS: Record<string, Access['kind']> = { read: 'read', write: 'write', update: 'update', atomic: 'update' };

/** Every name two or more threads read or write in the run (access events): a shared value, guarded or not. */
const sharedCache = new WeakMap<ThreadTrace, Set<string>>();
export function sharedNames(trace: ThreadTrace): Set<string> {
    let out = sharedCache.get(trace);
    if (out) return out;
    const by = new Map<string, Set<string>>();
    for (const events of trace.events) for (const e of events) {
        if (!ACCESS[e.kind] || !e.object || !e.thread) continue;
        if (!by.has(e.object)) by.set(e.object, new Set());
        by.get(e.object)!.add(e.thread);
    }
    out = new Set([...by].filter(([, threads]) => threads.size > 1).map(([name]) => name));
    sharedCache.set(trace, out);
    return out;
}

/** Each thread's latest access to any of `refs` up to and including `frame`, in the threads' order. */
export function accessesAt(trace: ThreadTrace, frame: number, refs: readonly string[]): Access[] {
    const last = new Map<string, Access>();
    for (let f = 0; f <= frame && f < trace.events.length; f++) for (const e of trace.events[f]!) {
        const kind = ACCESS[e.kind];
        if (kind && e.thread && e.object && refs.includes(e.object)) last.set(e.thread, { thread: e.thread, kind, frame: f });
    }
    return trace.ids.filter(id => last.has(id)).map(id => last.get(id)!);
}
