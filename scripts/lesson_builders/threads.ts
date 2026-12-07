// A deterministic thread scheduler for lesson builders: runs a scenario's threads in an interleaving the scenario
// names, frame by frame, and records the thread-aware trace the Code panel's Execution tab shows
// (docs/thread-trace.md). Nothing is left to chance: the same scenario and schedule give the same trace.
//
// A thread is a generator yielding the steps it executes, one per frame. A step is a line of the code and what it
// does: `do` runs when the step executes (not when it blocks), and what it returns is the value of the `yield`, so a
// thread reads shared memory as `const x = yield { line: 4, do: () => mem.counter }`. Keep shared reads and writes in
// `do`: the code between two yields runs right after the first one executes, in the same frame.
//
// A step may be a synchronization operation (`op`) on an object (`on`) made with mutex(), semaphore(), rwlock(),
// condition(), barrier() or a thread id; the scheduler blocks, queues and wakes the threads as the object says.

type Json = Record<string, unknown>;
export type ThreadState = 'new' | 'runnable' | 'running' | 'blocked' | 'waiting' | 'done';
export type Op = 'lock' | 'unlock' | 'tryLock' | 'readLock' | 'readUnlock' | 'writeLock' | 'writeUnlock' | 'acquire' | 'release'
    | 'wait' | 'notify' | 'notifyAll' | 'arrive' | 'join' | 'start' | 'atomic' | 'yield' | 'sleep';
export interface Step {
    line: number;
    /** What the step does, in words: the row's message. */
    text?: string;
    do?: () => unknown;
    op?: Op;
    on?: string;
    /**
     * What it touches, by name (a trace column or an element id), recorded as `read` / `write` events when it
     * executes: the app and lessons may show the access. An `atomic` step records an `update` of its `on`.
     */
    reads?: string[];
    writes?: string[];
    /** A sleep's length, in frames. */
    frames?: number;
    /** The call sites waiting to return (for code with calls inside the thread). */
    calls?: number[];
}
export type Program = (self: ThreadHandle) => Generator<Step, void, unknown>;
export interface ThreadHandle { id: string; vars: Json }

interface Sync { kind: string; label?: string; owner?: string | null; holders?: string[]; waiters: string[]; count?: number; size?: number;
    lock?: string; writer?: string | null; readers?: string[]; prefer?: RwPrefer; queue?: string[]; value?: unknown; protects?: string[] }
interface Thread { id: string; name?: string; state: ThreadState; reason?: string; on?: string; vars: Json; gen: Generator<Step, void, unknown>;
    next: Step | null; pending: Step | null; joiners: string[]; wakeAt?: number }

/**
 * Who a read-write lock lets in first. readers: a reader gets in whenever no one writes. writers: once a writer waits,
 * new readers wait behind it. fair: in order of arrival, so a reader that came before a waiting writer goes first.
 */
export type RwPrefer = 'readers' | 'writers' | 'fair';

const RESERVED = new Set(['line', 'thread', 'parallel', 'threads', 'event', 'events', 'sync', 'message', 'calls', 'file']);

export class Scheduler {
    readonly mem: Json;
    readonly rows: Json[] = [];
    private threads = new Map<string, Thread>();
    private objects = new Map<string, Sync>();
    private events: Json[] = [];
    private lastStepped: string[] = [];
    readonly cpus: number;
    constructor(shared: Json = {}, cpus = 1) {
        this.cpus = cpus;
        for (const k of Object.keys(shared)) if (RESERVED.has(k)) throw new Error(`shared variable "${k}" is a reserved trace column`);
        this.mem = shared;
    }

    // ── Sync objects ─────────────────────────────────────────────────────
    /** A mutex. Unfair by default, as most are: whoever asks while it is free gets it, even the thread that just let go.
     *  A fair one (a ticket lock) lets threads in in the order they arrived. */
    mutex(id: string, label?: string, fair = false) { this.objects.set(id, { kind: 'mutex', label, owner: null, waiters: [], ...(fair ? { queue: [] } : {}) });return id; }
    semaphore(id: string, permits: number, label?: string) { this.objects.set(id, { kind: 'semaphore', label, count: permits, size: permits, holders: [], waiters: [] });return id; }
    rwlock(id: string, prefer: RwPrefer = 'readers', label?: string) { this.objects.set(id, { kind: 'rwlock', label, writer: null, readers: [], waiters: [], prefer, ...(prefer === 'fair' ? { queue: [] } : {}) });return id; }
    condition(id: string, lock: string, label?: string) { this.objects.set(id, { kind: 'condition', label, lock, waiters: [] });return id; }
    barrier(id: string, parties: number, label?: string) { this.objects.set(id, { kind: 'barrier', label, count: 0, size: parties, waiters: [] });return id; }
    /** A shared variable shown with the sync objects (an atomic, a volatile flag): its value is read from mem. */
    variable(id: string, kind: 'atomic' | 'variable' = 'atomic', label?: string) { this.objects.set(id, { kind, label, waiters: [] });return id; }

    /**
     * Names what a sync object guards: variables (trace columns) or visualization objects (element ids). Recorded in
     * every frame's `sync`, so the app marks those variables and objects with who has acquired it and who waits.
     */
    protect(id: string, ...names: string[]) {
        const o = this.objects.get(id);
        if (!o) throw new Error(`no sync object ${id}`);
        o.protects = [...new Set([...(o.protects ?? []), ...names])];
        return id;
    }

    /** A thread: started at once unless `started` is false (then a `start` step by another thread starts it). */
    thread(id: string, program: Program, opts: { name?: string; started?: boolean; vars?: Json } = {}) {
        const vars = { ...(opts.vars ?? {}) };
        const t: Thread = { id, name: opts.name, state: opts.started === false ? 'new' : 'runnable', vars, gen: program({ id, vars }), next: null, pending: null, joiners: [] };
        const first = t.gen.next();
        t.next = first.done ? null : first.value;
        if (!t.next) t.state = 'done';
        this.threads.set(id, t);
        return id;
    }

    private event(kind: string, thread?: string, object?: string, text?: string) {
        this.events.push({ kind, ...(thread ? { thread } : {}), ...(object ? { object } : {}), ...(text ? { text } : {}) });
    }
    private label(id: string) { return this.objects.get(id)?.label ?? this.threads.get(id)?.name ?? id; }
    private wake(ids: string[], reason: string, object?: string) {
        for (const id of ids) {
            const t = this.threads.get(id)!;
            if (t.state !== 'blocked' && t.state !== 'waiting') continue;
            t.state = 'runnable';t.reason = reason;t.on = undefined;
            this.event('wake', id, object, `${this.label(id)} wakes: ${reason}`);
        }
    }
    private block(t: Thread, step: Step, state: 'blocked' | 'waiting', on: string, reason: string) {
        t.state = state;t.on = on;t.reason = reason;t.pending = step;
        const o = this.objects.get(on);
        if (o && !o.waiters.includes(t.id)) o.waiters.push(t.id);
        // A fair lock remembers the order threads arrived in, across wake-ups, until each gets in.
        if (o?.queue && !o.queue.includes(t.id)) o.queue.push(t.id);
        this.event(state === 'blocked' ? 'block' : 'wait', t.id, on, `${this.label(t.id)} ${state === 'blocked' ? 'blocks' : 'waits'}: ${reason}`);
    }
    private unqueue(o: Sync, id: string) { o.waiters = o.waiters.filter(w => w !== id);if (o.queue) o.queue = o.queue.filter(w => w !== id); }
    /** On a fair lock: the threads that arrived before `me` and still wait (all that wait, if `me` has not queued yet). */
    private ahead(o: Sync, me: string): string[] {
        if (!o.queue) return [];
        const at = o.queue.indexOf(me);
        return at < 0 ? [...o.queue] : o.queue.slice(0, at);
    }
    private wantsWrite(id: string, lock: string): boolean { const t = this.threads.get(id);return t?.pending?.op === 'writeLock' && t.pending.on === lock; }

    /** Executes a sync step; false when the thread blocks instead (it retries the same step when woken). */
    private sync(t: Thread, s: Step): { ok: boolean; result?: unknown } {
        const id = s.on!, o = this.objects.get(id), me = t.id, name = this.label(id);
        switch (s.op) {
            case 'lock': case 'tryLock': {
                if (!o) throw new Error(`no mutex ${id}`);
                // On a fair mutex, a thread that arrived earlier and still waits goes first, even while the lock is free.
                const first = this.ahead(o, me)[0];
                if (o.owner == null && !first) { o.owner = me;this.unqueue(o, me);this.event('acquire', me, id, `${this.label(me)} acquires ${name}`);return { ok: true, result: true }; }
                if (o.owner === me) throw new Error(`${me} locks ${id} twice (not reentrant)`);
                const why = o.owner != null ? `${name} is held by ${this.label(o.owner)}` : `${this.label(first!)} came first`;
                if (s.op === 'tryLock') { this.event('fail', me, id, `${this.label(me)} tries ${name}: ${o.owner != null ? `held by ${this.label(o.owner)}` : why}`);return { ok: true, result: false }; }
                this.block(t, s, 'blocked', id, why);return { ok: false };
            }
            case 'unlock': {
                if (o?.owner !== me) throw new Error(`${me} unlocks ${id} it does not hold`);
                o.owner = null;this.event('release', me, id, `${this.label(me)} releases ${name}`);
                this.wake([...o.waiters], `${name} is free`, id);o.waiters = [];
                return { ok: true };
            }
            case 'acquire': {
                if (o!.count! > 0) { o!.count!--;o!.holders!.push(me);this.unqueue(o!, me);this.event('acquire', me, id, `${this.label(me)} takes a permit of ${name} (${o!.count} left)`);return { ok: true }; }
                this.block(t, s, 'blocked', id, `no permit of ${name} left`);return { ok: false };
            }
            case 'release': {
                const at = o!.holders!.indexOf(me);if (at >= 0) o!.holders!.splice(at, 1);
                o!.count!++;this.event('release', me, id, `${this.label(me)} gives a permit of ${name} back (${o!.count} left)`);
                this.wake([...o!.waiters], `a permit of ${name} is free`, id);o!.waiters = [];
                return { ok: true };
            }
            case 'readLock': {
                const writerWaits = o!.prefer === 'writers' && [...this.threads.values()].some(w => w.id !== me && w.pending?.op === 'writeLock' && w.pending.on === id);
                const writerFirst = this.ahead(o!, me).find(w => this.wantsWrite(w, id));
                if (o!.writer == null && !writerWaits && !writerFirst) { o!.readers!.push(me);this.unqueue(o!, me);this.event('acquire', me, id, `${this.label(me)} reads under ${name} (${o!.readers!.length} reading)`);return { ok: true }; }
                this.block(t, s, 'blocked', id, o!.writer ? `${this.label(o!.writer)} is writing` : writerFirst ? `${this.label(writerFirst)} came first` : `a writer is waiting for ${name}`);return { ok: false };
            }
            case 'readUnlock': {
                o!.readers = o!.readers!.filter(r => r !== me);this.event('release', me, id, `${this.label(me)} stops reading (${o!.readers.length} reading)`);
                if (!o!.readers.length) { this.wake([...o!.waiters], `no one is reading ${name}`, id);o!.waiters = []; }
                return { ok: true };
            }
            case 'writeLock': {
                const first = this.ahead(o!, me)[0];
                if (o!.writer == null && !o!.readers!.length && !first) { o!.writer = me;this.unqueue(o!, me);this.event('acquire', me, id, `${this.label(me)} writes under ${name}`);return { ok: true }; }
                this.block(t, s, 'blocked', id, o!.writer ? `${this.label(o!.writer)} is writing` : !o!.readers!.length && first ? `${this.label(first)} came first` : `${o!.readers!.map(r => this.label(r)).join(', ')} ${o!.readers!.length === 1 ? 'is' : 'are'} reading`);return { ok: false };
            }
            case 'writeUnlock': {
                o!.writer = null;this.event('release', me, id, `${this.label(me)} stops writing`);
                this.wake([...o!.waiters], `${name} is free`, id);o!.waiters = [];
                return { ok: true };
            }
            case 'wait': {
                const lock = this.objects.get(o!.lock!)!;
                if (lock.owner !== me) throw new Error(`${me} waits on ${id} without holding ${o!.lock}`);
                lock.owner = null;this.event('release', me, o!.lock, `${this.label(me)} releases ${this.label(o!.lock!)} while it waits`);
                this.wake([...lock.waiters], `${this.label(o!.lock!)} is free`, o!.lock);lock.waiters = [];
                // When notified it must take the lock again before it goes on: that is the step it retries.
                this.block(t, { ...s, op: 'lock', on: o!.lock, text: `${this.label(me)} takes ${this.label(o!.lock!)} back after the notify` }, 'waiting', id, `waiting on ${name} for a notify`);
                return { ok: false };
            }
            case 'notify': case 'notifyAll': {
                const woken = s.op === 'notify' ? o!.waiters.slice(0, 1) : [...o!.waiters];
                o!.waiters = o!.waiters.filter(w => !woken.includes(w));
                this.event('notify', me, id, woken.length ? `${this.label(me)} notifies ${woken.map(w => this.label(w)).join(', ')}` : `${this.label(me)} notifies ${name}: no one is waiting, the notify is lost`);
                this.wake(woken, `notified on ${name}`, id);
                return { ok: true };
            }
            case 'arrive': {
                o!.count!++;
                if (o!.count! < o!.size!) { this.block(t, { line: s.line, text: `${this.label(me)} passes ${name}` }, 'waiting', id, `at ${name}: ${o!.count} of ${o!.size} arrived`);return { ok: false }; }
                this.event('barrier', me, id, `${this.label(me)} arrives last at ${name}: all ${o!.size} go on`);
                o!.count = 0;this.wake([...o!.waiters], `all ${o!.size} reached ${name}`, id);o!.waiters = [];
                return { ok: true };
            }
            case 'join': {
                const other = this.threads.get(id)!;
                if (other.state === 'done') { this.event('join', me, id, `${this.label(me)} joins ${this.label(id)}: it has finished`);return { ok: true }; }
                other.joiners.push(me);this.block(t, s, 'waiting', id, `waiting for ${this.label(id)} to finish`);return { ok: false };
            }
            case 'start': {
                const other = this.threads.get(id)!;
                if (other.state === 'new') { other.state = other.next ? 'runnable' : 'done';other.reason = `started by ${this.label(me)}`; }
                this.event('spawn', me, id, `${this.label(me)} starts ${this.label(id)}`);
                return { ok: true };
            }
            case 'atomic': this.event('atomic', me, id, s.text ?? `${this.label(me)} updates ${name} atomically`);return { ok: true, result: s.do?.() };
            case 'sleep': {
                // Asleep, off the CPU, until the frames pass; then it goes on after the sleep.
                const n = s.frames ?? 1;
                t.state = 'waiting';t.reason = `sleeping ${n} frame${n === 1 ? '' : 's'}`;t.wakeAt = this.rows.length + 1 + n;
                this.event('sleep', me, undefined, `${this.label(me)} sleeps`);
                return { ok: false, result: undefined };
            }
            case 'yield': t.reason = 'yielded the CPU';this.event('yield', me, undefined, `${this.label(me)} yields the CPU`);return { ok: true };
        }
        return { ok: true };
    }

    /** One thread executes its next step at this frame: the step it executes (it may block on it). */
    private step(id: string): Step {
        const t = this.threads.get(id);
        if (!t) throw new Error(`no thread ${id}`);
        if (t.state !== 'runnable' && t.state !== 'running') throw new Error(`${id} cannot run at frame ${this.rows.length}: it is ${t.state}${t.reason ? ` (${t.reason})` : ''}`);
        const s = t.pending ?? t.next!;
        t.pending = null;t.state = 'running';t.reason = undefined;t.on = undefined;
        let result: unknown;
        if (s.op) {
            const r = this.sync(t, s);
            if (!r.ok && s.op !== 'sleep') return s;
            result = r.result;
        } else result = s.do?.();
        for (const o of s.reads ?? []) this.event('read', id, o);
        for (const o of s.writes ?? []) this.event('write', id, o);
        if (s.op === 'atomic') this.event('update', id, s.on);
        const after = t.gen.next(result);
        t.next = after.done ? null : after.value;
        if (!t.next) {
            if (s.op === 'sleep') throw new Error(`${id} ends on a sleep`);
            t.state = 'done';t.reason = 'finished';
            this.event('exit', id, undefined, `${this.label(id)} finishes`);
            const joiners = t.joiners;t.joiners = [];
            this.wake(joiners, `${this.label(id)} finished`, id);
        }
        return s;
    }

    /** Sleepers whose time is up wake at the frame about to be recorded. */
    private timers() {
        for (const t of this.threads.values()) if (t.wakeAt != null && t.wakeAt <= this.rows.length) {
            t.wakeAt = undefined;t.state = 'runnable';t.reason = 'slept enough';
            this.event('wake', t.id, undefined, `${this.label(t.id)} wakes from its sleep`);
        }
    }

    private runnable() { return [...this.threads.values()].filter(t => t.state === 'runnable' || t.state === 'running').map(t => t.id); }

    /** Records one frame: these threads step (one per core). */
    frame(ids: string[], note?: string) {
        if (ids.length > this.cpus) throw new Error(`${ids.length} threads at once on ${this.cpus} core${this.cpus === 1 ? '' : 's'}`);
        this.events = [];
        this.timers();
        // Those that stepped last and are not stepping now, still able to: their time slice is over.
        for (const id of this.lastStepped) {
            const t = this.threads.get(id)!;
            if (!ids.includes(id) && (t.state === 'running' || t.state === 'runnable')) { t.state = 'runnable';t.reason ??= 'time slice over'; }
        }
        const steps = ids.map(id => ({ id, s: this.step(id) }));
        // A yield, or a block, leaves the thread not running once its step is done.
        for (const { id, s } of steps) { const t = this.threads.get(id)!;if (s.op === 'yield' && t.state === 'running') t.state = 'runnable'; }
        this.lastStepped = ids;
        const [main, ...rest] = steps;
        // What the steps say; failing that, what happened (the events), so no frame goes without words.
        const said = [...steps.map(({ s }) => s.text).filter(Boolean), note].filter(Boolean);
        const message = (said.length ? said : this.events.filter(e => e.text).map(e => `${e.text}.`)).join(' ');
        this.record(main ? { thread: main.id, line: main.s.line, ...(main.s.calls ? { calls: main.s.calls } : {}) } : { line: 0 },
            rest.map(({ id, s }) => ({ thread: id, line: s.line, ...(s.calls ? { calls: s.calls } : {}) })), message);
    }

    private record(head: Json, parallel: Json[], message: string) {
        const threads: Json = {};
        for (const t of this.threads.values()) threads[t.id] = { state: t.state, ...(t.reason ? { reason: t.reason } : {}), ...(t.on ? { on: t.on } : {}),
            ...(t.name ? { name: t.name } : {}), vars: structuredClone(t.vars) };
        const sync: Json = {};
        for (const [id, o] of this.objects) {
            const out: Json = { kind: o.kind, ...(o.label ? { label: o.label } : {}), ...(o.protects ? { protects: [...o.protects] } : {}) };
            if (o.kind === 'mutex') { out.owner = o.owner ?? null;if (o.queue) out.queue = [...o.queue]; }
            if (o.kind === 'semaphore') { out.count = o.count;out.size = o.size;out.holders = [...o.holders!]; }
            if (o.kind === 'rwlock') { out.owner = o.writer ?? null;out.holders = [...o.readers!];if (o.queue) out.queue = [...o.queue]; }
            if (o.kind === 'barrier') { out.count = o.count;out.size = o.size; }
            if (o.kind === 'atomic' || o.kind === 'variable') out.value = structuredClone(this.mem[id]);
            if (o.kind !== 'atomic' && o.kind !== 'variable') out.waiters = [...o.waiters];
            sync[id] = out;
        }
        // The loose columns are what the stepping thread sees: shared memory, and its own variables over it (a local
        // hides a global of the same name), so the Code panel's values and conditions read as for one thread.
        const own = head.thread ? this.threads.get(String(head.thread))!.vars : {};
        for (const k of Object.keys(own)) if (RESERVED.has(k)) throw new Error(`thread variable "${k}" is a reserved trace column`);
        this.rows.push({ ...head, ...(parallel.length ? { parallel } : {}), threads, ...(this.events.length ? { event: this.events } : {}), sync, message,
            ...structuredClone(this.mem), ...structuredClone(own) });
    }

    /** Records the schedule's frames, and no more: each entry the thread (or threads, one per core) stepping. */
    play(schedule: (string | string[])[]): Json[] {
        for (const entry of schedule) this.frame(Array.isArray(entry) ? entry : [entry]);
        return this.rows;
    }

    /**
     * Plays a schedule, then lets the runnable threads take turns (`quantum` frames each; on several cores, up to one
     * per core at every frame) until all are done, or none can run: a deadlock, recorded as a last frame where none
     * steps. While every thread able to go on is asleep, a frame passes with none stepping.
     */
    run(schedule: (string | string[])[] = [], quantum = 1, limit = 500): Json[] {
        this.play(schedule);
        let turn = this.lastStepped[this.lastStepped.length - 1] ?? '';
        while (this.rows.length < limit) {
            const ready = this.runnable();
            const sleeping = [...this.threads.values()].some(t => t.wakeAt != null);
            if (!ready.length && sleeping) { this.idle();continue; }
            if (!ready.length) {
                const stuck = [...this.threads.values()].filter(t => t.state === 'blocked' || t.state === 'waiting');
                if (stuck.length) {
                    this.events = [{ kind: 'deadlock', text: `No thread can run: ${stuck.map(t => `${this.label(t.id)} waits because ${t.reason}`).join('; ')}. Deadlock.` }];
                    this.lastStepped = [];
                    this.record({ line: 0 }, [], String(this.events[0]!.text));
                }
                break;
            }
            // The runnable threads after the last one to run, in the order threads were made.
            const ids = [...this.threads.keys()], from = ids.indexOf(turn);
            const order = [...ids.slice(from + 1), ...ids.slice(0, from + 1)].filter(id => ready.includes(id));
            if (this.cpus > 1) { const now = order.slice(0, this.cpus);this.frame(now);turn = now[now.length - 1]!;continue; }
            const next = order[0]!;
            for (let q = 0; q < quantum && this.runnable().includes(next) && this.rows.length < limit; q++) this.frame([next]);
            turn = next;
        }
        return this.rows;
    }

    /** A frame where no thread steps: all are asleep or waiting. */
    idle(note = 'No thread is ready: the CPU idles.') {
        this.events = [];this.timers();
        for (const id of this.lastStepped) { const t = this.threads.get(id)!;if (t.state === 'running') { t.state = 'runnable';t.reason ??= 'time slice over'; } }
        this.lastStepped = [];
        this.record({ line: 0 }, [], note);
    }
}

/** A plain step: a line and what it does. */
export const at = (line: number, text?: string, fn?: () => unknown): Step => ({ line, ...(text ? { text } : {}), ...(fn ? { do: fn } : {}) });

/**
 * Resource Allocation Graph columns for a recorded run, to draw with an ordinary `graph` element (docs/thread-trace.md,
 * "Resource Allocation Graph"). Every thread, every lock (mutex, read-write lock, semaphore), every condition (which a
 * thread waits on for a notify, holding nothing) and every name the locks
 * protect is a node in every frame, laid out in three columns (threads, locks, resources), so nothing jumps.
 *
 * Per row, each a list by node: `rag_ids`, `rag_kind` (thread · mutex · rwlock · semaphore · condition · resource), `rag_text`,
 * `rag_of` (whose colour: the thread itself; a lock's owner, '' when free; '' for a semaphore, a condition and a resource, which no
 * one owns), `rag_x`, `rag_y`, and the edges, each a list of node indexes:
 * `rag_holds` (thread → each lock it has acquired, as its code says `lock.acquire()`: an owner, a reader, a permit holder),
 * `rag_wait` (thread → the lock it waits for, or the thread it waits to finish), `rag_protects` (lock → what it guards);
 * each node's list is padded with -1 (no edge) to one width.
 * The rows are derived from the snapshots alone, so seeking anywhere draws the graph as it was.
 */
/**
 * `board`: the graph is one board with the scene's own data objects. What the locks guard is then not drawn as nodes:
 * the data objects stand in the third column, and `rag_guards` names, per node, the element a lock protects (its
 * first protected name; '' for none), for an edge to the object itself. Thread nodes also say the thread's state.
 */
export function ragColumns(rows: Json[], layout: { x?: [number, number, number]; top?: number; gap?: number; board?: boolean } = {}): Json[] {
    const [xt, xl, xr] = layout.x ?? [-3, 0, 3];
    const top = layout.top ?? 0, gap = layout.gap ?? 1;
    const threads: string[] = [], locks: string[] = [], kinds = new Map<string, string>(), resources: string[] = [];
    const add = (list: string[], id: string) => { if (!list.includes(id)) list.push(id); };
    for (const r of rows) {
        for (const id of Object.keys((r.threads ?? {}) as Json)) add(threads, id);
        for (const [id, o] of Object.entries((r.sync ?? {}) as Record<string, Json>)) {
            if (!['mutex', 'rwlock', 'semaphore', 'condition'].includes(String(o.kind))) continue;
            add(locks, id);kinds.set(id, String(o.kind));
            for (const p of (o.protects as string[] | undefined) ?? []) add(resources, p);
        }
    }
    const ids = [...threads, ...locks, ...(layout.board ? [] : resources)];
    const index = (id: string) => ids.indexOf(id);
    const kindOf = (id: string) => threads.includes(id) ? 'thread' : kinds.get(id) ?? 'resource';
    // Each column centred on `top`, first at the top.
    const column = (list: string[], x: number) => list.map((_, k) => ({ x, y: top + ((list.length - 1) / 2 - k) * gap }));
    const at = [...column(threads, xt), ...column(locks, xl), ...column(resources, xr)];
    const out = rows.map(r => {
        const sync = (r.sync ?? {}) as Record<string, Json>;
        const snap = (r.threads ?? {}) as Record<string, Json>;
        const holders = (id: string): string[] => {
            const o = sync[id];
            if (!o) return [];
            return [...new Set([...(o.owner ? [String(o.owner)] : []), ...((o.holders as string[] | undefined) ?? [])])];
        };
        // Each node says what it is (its kind, by word and icon) and its name, so R1 reads as a thread and pool as a
        // semaphore without a legend; a semaphore adds its free permits.
        const text = ids.map(id => {
            const k = kindOf(id), o = sync[id];
            const name = String(o?.label ?? id);
            // Permits held (size − free), so it counts the same as the `acquired` arrows into it: two arrows, 2/2 held.
            if (k === 'semaphore') return `🚦 semaphore\n${name}${o ? ` ${Number(o.size) - Number(o.count)}/${String(o.size)} held` : ''}`;
            if (k === 'mutex') return `🔒 mutex\n${name}`;
            if (k === 'rwlock') return `📖 rw-lock\n${name}`;
            if (k === 'condition') return `🔔 condition\n${name}`;
            if (k === 'thread') return `🧵 ${layout.board ? '' : 'thread\n'}${String((snap[id]?.name as string | undefined) ?? id)}${layout.board ? `\n${String(snap[id]?.state ?? '')}` : ''}`;
            return `📦 data\n${id}`;
        });
        const of = ids.map(id => {
            const k = kindOf(id);
            if (k === 'thread') return id;
            if (k === 'mutex') return String(sync[id]?.owner ?? '');
            if (k === 'rwlock') return String(sync[id]?.owner ?? ((sync[id]?.holders as string[] | undefined)?.length === 1 ? (sync[id]!.holders as string[])[0] : ''));
            return '';
        });
        const lockIds = ids.filter(id => !['thread', 'resource'].includes(kindOf(id)));
        const holds = ids.map(id => (kindOf(id) === 'thread' ? lockIds.filter(l => holders(l).includes(id)).map(index) : []));
        const wait = ids.map(id => {
            const t = snap[id];
            if (kindOf(id) !== 'thread' || !t || !['blocked', 'waiting'].includes(String(t.state)) || !t.on) return [];
            const j = index(String(t.on));
            return j < 0 ? [] : [j];
        });
        const protects = ids.map(id => ((sync[id]?.protects as string[] | undefined) ?? []).map(index).filter(j => j >= 0));
        const guards = ids.map(id => String(((sync[id]?.protects as string[] | undefined) ?? [])[0] ?? ''));
        return { ...r, ...(layout.board ? { rag_guards: guards } : {}), rag_ids: ids, rag_kind: ids.map(kindOf), rag_text: text, rag_of: of, rag_x: at.map(p => p.x), rag_y: at.map(p => p.y),
            rag_holds: holds, rag_wait: wait, rag_protects: protects };
    });
    // Edge lists as a table, one row per node padded with -1 to one width for the whole run: a binding reads a node's
    // targets as a row, dataTable('trace', frame, 'rag_holds')[idx + 1, :] (math.js indexes a rectangular table only).
    for (const key of ['rag_holds', 'rag_wait', 'rag_protects']) {
        const width = Math.max(1, ...out.flatMap(r => (r[key] as number[][]).map(l => l.length)));
        for (const r of out) r[key] = (r[key] as number[][]).map(l => [...l, ...Array(width - l.length).fill(-1)]);
    }
    return out;
}
