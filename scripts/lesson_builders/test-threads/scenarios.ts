// Thread scenarios: one per concurrency concept, the problem and then its fix where there is one. Each is a small
// Python file and a deterministic interleaving of its threads, recorded by the shared scheduler (../threads.ts) as a
// thread-aware trace (docs/thread-trace.md).

import { Scheduler, at, type RwPrefer, type Step } from '../threads.js';

type Json = Record<string, unknown>;
export interface Scenario {
    id: string;
    title: string;
    /** The concepts it shows, for the lesson's index and the tests. */
    concepts: string[];
    /** What to look for, shown above the run. */
    description: string;
    /** The tutor's brief for this scene. */
    prompt: string;
    file: { id: string; path: string; source: string; alternatives?: Json[] };
    /** The shared variables shown as labels: column name → caption. */
    shows: Record<string, string>;
    rows: Json[];
    /** Other scene objects (arrays, maps, lists, graphs) bound to the run's columns. */
    objects?: Json[];
    /** Draw a Resource Allocation Graph of the run (threads, locks, what they guard), laid out as given. */
    /** The Resource Allocation Graph's layout; `board` makes it one board with the objects (threads.ts ragColumns). */
    rag?: { x?: [number, number, number]; top?: number; gap?: number; board?: boolean };
    /**
     * Runs that share a scene, each as one of its steps (step: the step's id), in the order scenarios() lists them;
     * the scene takes its id, title, description, concepts and brief from here. Without it a run is a scene of its own.
     */
    scene?: { id: string; step: string; title: string; description: string; prompt: string; concepts: string[] };
}

/** The 1-based line holding `text` (the nth such line). */
export function lineOf(source: string, text: string, nth = 1): number {
    let seen = 0;
    const lines = source.split('\n');
    for (let i = 0; i < lines.length; i++) if (lines[i]!.includes(text) && ++seen === nth) return i + 1;
    throw new Error(`no line ${nth} with "${text}"`);
}

const code = (...lines: string[]) => lines.join('\n');

/** A scene several runs share, one step each (build.ts): the scene's text, and a step id per run. */
const sharedScene = (id: string, title: string, concepts: string[], description: string, prompt: string) =>
    (step: string) => ({ id, title, concepts, description, prompt, step });
const CORES = sharedScene('cores', 'Concurrency and parallelism: one core, then two', ['context switching', 'concurrency', 'parallelism'],
    'The same two threads on one core, then on two. One core: they take turns, and only one runs at a time. Two cores: they run in the same frames, side by side.',
    'Play the one-core step, then the two-core step. Ask what is the same (both threads in progress, each with its own place and i) and what changes (whether they run at the same instant).');
const RACE_SCENE = sharedScene('race', 'Race condition: a lost update, and two fixes', ['race condition', 'lost update', 'critical section', 'mutex', 'atomic operations'],
    'The same two increments three times. Unguarded, a switch between read and write loses an update. A mutex makes the read-add-write one critical section; an atomic makes the increment one step.',
    'Start with the lost update and have the learner predict the counter. Then compare the two fixes: what the mutex costs (T2 waits) and when the atomic is enough (one value, one operation).');
const WAIT_SCENE = sharedScene('waiting', 'Waiting for work: spinning, then wait and notify', ['busy waiting', 'condition variables', 'wait/notify', 'blocking'],
    'A consumer waits for a producer\'s job. Spinning, it burns turns checking an empty list. With a condition, it sleeps until notified and P runs alone.',
    'Count C\'s wasted checks in the first step, then show them gone in the second. Ask why wait must release the lock and why C still checks in a while loop.');
const DEADLOCK_SCENE = sharedScene('deadlock', 'Deadlock: two locks, opposite orders', ['deadlock', 'lock ordering'],
    'T1 takes a then b, T2 takes b then a: each holds one and waits for the other, forever. Taking them in one order breaks the cycle.',
    'In the first step, read the cycle in the Resource Allocation Graph at the last frame. In the second, show where the cycle would have closed and why it cannot.');
const LIVELOCK_SCENE = sharedScene('livelock', 'Livelock: busy, but no progress', ['livelock', 'backoff'],
    'Two polite threads keep stepping aside in lockstep, running all the time yet getting nowhere. Backing off for different times breaks the symmetry.',
    'Contrast the first step with deadlock: the lanes run, but tries keep rising. In the second, ask why different back-off times end it.');
const VISIBILITY_SCENE = sharedScene('visibility', 'Memory visibility: a write the reader never sees', ['memory visibility', 'atomic operations', 'happens-before'],
    'R tests its own copy of ready and never sees W\'s write. An atomic (volatile) flag makes every check read memory and publishes data with it.',
    'Show R\'s seen beside memory\'s ready in the first step. In the second, explain happens-before: the atomic write of ready publishes the earlier write of data.');

// ── Lifecycle ────────────────────────────────────────────────────────────
function lifecycle(): Scenario {
    const source = code(
        'import threading',
        '',
        'def work(name):',
        '    total = 0',
        '    for i in range(3):',
        '        total += i',
        '    return total',
        '',
        'def main():',
        "    a = threading.Thread(target=work, args=('A',))",
        "    b = threading.Thread(target=work, args=('B',))",
        '    a.start()',
        '    b.start()',
        '    a.join()',
        '    b.join()',
        "    print('both done')");
    const L = (t: string, n = 1) => lineOf(source, t, n);
    const s = new Scheduler();
    const work = (name: string) => function* (self: { vars: Json }) {
        self.vars.name = name;
        yield at(L('total = 0'), `${name} starts: total = 0.`, () => { self.vars.total = 0; });
        for (let i = 0; i < 3; i++) {
            yield at(L('for i in'), `${name}: i = ${i}.`, () => { self.vars.i = i; });
            yield at(L('total += i'), `${name}: total = ${(self.vars.total as number) + i}.`, () => { self.vars.total = (self.vars.total as number) + i; });
        }
        yield at(L('return total'), `${name} returns ${self.vars.total} and finishes.`);
    };
    s.thread('main', function* () {
        yield at(L('a = threading'), 'main makes thread A: it exists but has not started (new).');
        yield at(L('b = threading'), 'main makes thread B: new too.');
        yield { line: L('a.start()'), op: 'start', on: 'A', text: 'main starts A: A is now ready to run (runnable).' };
        yield { line: L('b.start()'), op: 'start', on: 'B', text: 'main starts B.' };
        yield { line: L('a.join()'), op: 'join', on: 'A', text: 'main joins A: it waits until A finishes.' };
        yield { line: L('b.join()'), op: 'join', on: 'B', text: 'main joins B.' };
        yield at(L("print('both done')"), 'Both threads have finished: main goes on.');
    });
    s.thread('A', work('A'), { started: false });
    s.thread('B', work('B'), { started: false });
    return {
        id: 'lifecycle', title: 'Thread lifecycle', concepts: ['thread lifecycle', 'join'],
        description: 'A thread is made (new), started (runnable), scheduled (running) and finishes (done). main waits for both with join.',
        prompt: 'Walk the learner through the states of a thread: new, runnable, running, waiting (main in join), done. Ask them at each switch which threads exist and which one runs.',
        file: { id: 'threads-lifecycle', path: 'threads/lifecycle.py', source }, shows: {}, rows: s.run(['main', 'main', 'main', 'main', 'A', 'A', 'main'], 2),
        rag: { x: [-3, 0, 3], top: -1.8, gap: 0.95 },
    };
}

// ── Concurrency vs parallelism ───────────────────────────────────────────
const COUNT = code(
    'def count(name):',
    '    for i in range(3):',
    '        step = i * i',
    '        print(name, step)');
function counter(name: string, L: (t: string) => number) {
    return function* (self: { vars: Json }) {
        self.vars.name = name;
        for (let i = 0; i < 3; i++) {
            yield at(L('for i in'), `${name}: i = ${i}.`, () => { self.vars.i = i; });
            yield at(L('step = i'), `${name}: step = ${i * i}.`, () => { self.vars.step = i * i; });
            yield at(L('print(name'), `${name} prints ${i * i}.`);
        }
    };
}
function concurrent(): Scenario {
    const L = (t: string) => lineOf(COUNT, t);
    const s = new Scheduler();
    s.thread('A', counter('A', L));s.thread('B', counter('B', L));
    return {
        id: 'concurrency', title: 'Concurrency: one core, taking turns', concepts: ['context switching', 'concurrency'],
        description: 'One core: only one thread runs at a time. The scheduler switches between them (⇄ on the timeline); each keeps its own place and its own i.',
        prompt: 'Point out that A and B are both in progress but never at the same instant. At each ⇄ ask where the other thread is and how it will know where to continue (its own frame: line and locals).',
        file: { id: 'threads-concurrency', path: 'threads/count.py', source: COUNT }, shows: {}, rows: s.run([], 2), scene: CORES('one-core'),
    };
}
function parallel(): Scenario {
    const L = (t: string) => lineOf(COUNT, t);
    const s = new Scheduler({}, 2);
    s.thread('A', counter('A', L));s.thread('B', counter('B', L));
    return {
        id: 'parallelism', title: 'Parallelism: two cores at once', concepts: ['parallelism', 'concurrency'],
        description: 'Two cores: A and B run in the same frames, side by side. Both trees grow together, and both lanes are running at once.',
        prompt: 'Contrast this with the one-core run: the same code, half the frames. Ask what changes for shared data when two threads truly run at the same instant.',
        file: { id: 'threads-parallel', path: 'threads/count.py', source: COUNT }, shows: {}, rows: s.run(), scene: CORES('two-cores'),
    };
}

// ── Race condition and its fixes ─────────────────────────────────────────
const RACE = code(
    'counter = 0',
    '',
    'def increment():',
    '    global counter',
    '    for _ in range(2):',
    '        tmp = counter      # read the shared value',
    '        tmp = tmp + 1      # add one, in this thread',
    '        counter = tmp      # write it back');
function racer(mem: Json, L: (t: string) => number, lock?: { acquire: number; release: number; id: string }) {
    return function* (self: { vars: Json }) {
        self.vars.done = 0;
        for (let k = 0; k < 2; k++) {
            yield at(L('for _ in'), `iteration ${k + 1}.`);
            if (lock) yield { line: lock.acquire, op: 'lock', on: lock.id, text: 'Take the lock before touching counter.' } as Step;
            const tmp = (yield { ...at(L('tmp = counter'), undefined, () => (self.vars.tmp = mem.counter as number)), reads: ['counter'] }) as number;
            yield at(L('tmp = tmp + 1'), `tmp = ${tmp + 1} (counter in memory: ${'{c}'}).`, () => { self.vars.tmp = tmp + 1; });
            yield { ...at(L('counter = tmp'), `Writes counter = ${tmp + 1}.`, () => { mem.counter = tmp + 1;self.vars.done = (self.vars.done as number) + 1; }), writes: ['counter'] };
            if (lock) yield { line: lock.release, op: 'unlock', on: lock.id, text: 'Let the lock go.' } as Step;
        }
    };
}
/** Messages that quote the counter get its value at that frame; the increments done so far are added up. */
function finish(rows: Json[]): Json[] {
    return rows.map(r => {
        const done = Object.values(r.threads as Record<string, { vars?: Json }>).reduce((n, t) => n + Number(t.vars?.done ?? 0), 0);
        return { ...r, message: String(r.message).replace('{c}', String(r.counter)), increments: done };
    });
}
function lostUpdate(): Scenario {
    const L = (t: string) => lineOf(RACE, t);
    const mem: Json = { counter: 0 };
    const s = new Scheduler(mem);
    s.thread('T1', racer(mem, L));s.thread('T2', racer(mem, L));
    // T1 reads, is switched out before it writes; T2 does a whole increment; T1 writes its stale value.
    const rows = s.run(['T1', 'T1', 'T2', 'T2', 'T2', 'T2', 'T1', 'T1'], 4);
    return {
        id: 'lost-update', title: 'Race condition: a lost update', concepts: ['race condition', 'lost update'],
        description: 'counter = counter + 1 is three steps: read, add, write. T1 is switched out between its read and its write; T2 increments meanwhile, and T1 then writes back a stale value. Four increments, counter ends at 3.',
        prompt: 'Have the learner predict the final counter before playing. At the frame where T1 writes, ask what T1 believes counter is and what it really is. Name it: a race condition, the result depends on the interleaving.',
        file: { id: 'threads-race', path: 'threads/race.py', source: RACE }, shows: { counter: 'counter', increments: 'increments done' }, rows: finish(rows), scene: RACE_SCENE('lost-update'),
    };
}
const MUTEX = code(
    'counter = 0',
    'lock = threading.Lock()',
    '',
    'def increment():',
    '    global counter',
    '    for _ in range(2):',
    '        lock.acquire()     # one thread at a time from here',
    '        tmp = counter',
    '        tmp = tmp + 1',
    '        counter = tmp',
    '        lock.release()     # to here: the critical section');
function mutexFix(): Scenario {
    const L = (t: string) => lineOf(MUTEX, t);
    const mem: Json = { counter: 0 };
    const s = new Scheduler(mem);
    s.mutex('lock');s.protect('lock', 'counter');
    const lock = { acquire: L('lock.acquire()'), release: L('lock.release()'), id: 'lock' };
    s.thread('T1', racer(mem, L, lock));s.thread('T2', racer(mem, L, lock));
    // The same switch as the race: T1 is switched out inside the critical section, and T2 must wait for the lock.
    const rows = s.run(['T1', 'T1', 'T1', 'T2', 'T2', 'T1', 'T1', 'T1'], 5);
    return {
        id: 'mutex', title: 'Fix: a mutex around the critical section', concepts: ['critical section', 'mutex', 'contention'],
        description: 'The same switch happens, but T1 holds the lock: T2 blocks at lock.acquire() (contention) until T1 releases it. The read-add-write cannot be split, and counter ends at 4.',
        prompt: 'Show where T2 blocks and why (the lock, held by T1). Ask what the lock costs (T2 waits, doing nothing) and what it buys. Point out that the critical section should be as short as possible.',
        file: { id: 'threads-mutex', path: 'threads/mutex.py', source: MUTEX }, shows: { counter: 'counter', increments: 'increments done' }, rows: finish(rows), scene: RACE_SCENE('mutex'),
    };
}
const ATOMIC = code(
    'import atomics',
    '',
    '# width is in bytes, not bits: 8 bytes = a 64-bit integer',
    'counter = atomics.atomic(width=8, atype=atomics.INT)   # read, add and write as one step',
    '',
    'def increment():',
    '    for _ in range(2):',
    '        counter.inc()   # no thread can step in between');
function atomicFix(): Scenario {
    const L = (t: string) => lineOf(ATOMIC, t);
    const mem: Json = { counter: 0 };
    const s = new Scheduler(mem);
    s.variable('counter', 'atomic');
    const inc = function* (self: { vars: Json }) {
        self.vars.done = 0;
        for (let k = 0; k < 2; k++) {
            yield at(L('for _ in'), `iteration ${k + 1}.`);
            yield { line: L('counter.inc()'), op: 'atomic', on: 'counter', do: () => { mem.counter = (mem.counter as number) + 1;self.vars.done = (self.vars.done as number) + 1; } } as Step;
        }
    };
    s.thread('T1', inc);s.thread('T2', inc);
    return {
        id: 'atomic', title: 'Fix: an atomic operation', concepts: ['atomic operations', 'race condition'],
        description: 'The increment is one indivisible step: the threads switch after every step, and still no update is lost. No lock, no blocking.',
        prompt: 'Compare with the race: the switches are as frequent, but there is no gap between read and write to switch into. Ask when an atomic is enough and when a lock is still needed (several variables changed together).',
        file: { id: 'threads-atomic', path: 'threads/atomic.py', source: ATOMIC }, shows: { counter: 'counter', increments: 'increments done' }, rows: finish(s.run()), scene: RACE_SCENE('atomic'),
    };
}

// ── Semaphore ────────────────────────────────────────────────────────────
const SEM = code(
    'pool = threading.Semaphore(2)   # two database connections',
    '',
    'def handle(request):',
    '    pool.acquire()      # wait for a free connection',
    '    rows = query(request)',
    '    send(rows)',
    '    pool.release()      # give it back');
function semaphore(): Scenario {
    const L = (t: string) => lineOf(SEM, t);
    // The two connections: which request is using each (— for free).
    const mem: Json = { connections: ['—', '—'] };
    const s = new Scheduler(mem);
    s.semaphore('pool', 2, 'pool');s.protect('pool', 'connections');
    const conns = () => mem.connections as string[];
    const handle = (name: string) => function* (self: { vars: Json }) {
        self.vars.request = name;
        yield { line: L('pool.acquire()'), op: 'acquire', on: 'pool' } as Step;
        yield { ...at(L('rows = query'), `${name} queries on a free connection.`, () => { const c = [...conns()];c[c.indexOf('—')] = name;mem.connections = c; }), writes: ['connections'] };
        yield { ...at(L('send(rows)'), `${name} sends the rows and is done with its connection.`, () => { mem.connections = conns().map(c => c === name ? '—' : c); }), writes: ['connections'] };
        yield { line: L('pool.release()'), op: 'release', on: 'pool' } as Step;
    };
    for (const id of ['R1', 'R2', 'R3']) s.thread(id, handle(id));
    return {
        id: 'semaphore', title: 'Semaphore: two permits for three threads', concepts: ['semaphore', 'blocking'],
        description: 'A semaphore counts permits. Two requests take the two connections; the third blocks at acquire until one is given back.',
        prompt: 'Ask how a semaphore differs from a lock: it lets up to N in, not one, and any thread may release. Have the learner predict which frame R3 gets in.',
        file: { id: 'threads-semaphore', path: 'threads/semaphore.py', source: SEM }, shows: {}, rows: s.run(['R1', 'R2', 'R3', 'R1', 'R2', 'R1', 'R1'], 1),
        objects: [{ id: 'connections', type: 'array', itemType: 'text', label: 'connections', origin: [-1.2, 1.4, 0], cellSize: 1.2, fontSize: 15, indexFontSize: 11,
            axisLabels: 'plane', threading: true, lengthExpr: '2', valueExpr: "arrayAt(dataTable('trace', frame, 'connections'), idx)" }],
        rag: { x: [-3.7, 0, 3.7], top: -1.6, gap: 0.95 },
    };
}

// ── Read-write lock, starvation ──────────────────────────────────────────
const RW = code(
    'from readerwriterlock import rwlock',
    '',
    "resource = {'data': 'old'}   # the shared resource rw protects",
    'rw = rwlock.RWLockRead()      # readers share; a writer waits for them all',
    '',
    'def reader():',
    '    rlock = rw.gen_rlock()     # this thread\'s read side of rw',
    '    rlock.acquire()      # many readers at once',
    "    value = resource['data']",
    '    rlock.release()',
    '',
    'def writer():',
    '    wlock = rw.gen_wlock()     # this thread\'s write side of rw',
    '    wlock.acquire()     # waits until no one reads or writes',
    "    resource['data'] = 'new'",
    '    wlock.release()');
function rwlock(): Scenario {
    const L = (t: string) => lineOf(RW, t);
    const mem: Json = { data: 'old' };
    const s = new Scheduler(mem, 2);
    s.rwlock('rw', 'readers');s.protect('rw', 'resource');
    const reader = function* (self: { vars: Json }) {
        yield { line: L('rlock.acquire()'), op: 'readLock', on: 'rw' } as Step;
        yield { ...at(L("value = resource"), undefined, () => { self.vars.value = mem.data; }), reads: ['resource'] };
        yield { line: L('rlock.release()'), op: 'readUnlock', on: 'rw' } as Step;
    };
    const writer = function* () {
        yield { line: L('wlock.acquire()'), op: 'writeLock', on: 'rw' } as Step;
        yield { ...at(L("resource['data'] ="), "W sets data = 'new'.", () => { mem.data = 'new'; }), writes: ['resource'] };
        yield { line: L('wlock.release()'), op: 'writeUnlock', on: 'rw' } as Step;
    };
    s.thread('R1', reader);s.thread('R2', reader);s.thread('W', writer);
    return {
        id: 'rwlock', title: 'Read-write lock: readers share, a writer waits', concepts: ['read-write locks', 'parallelism'],
        description: 'On two cores R1 and R2 read at the same time under the read lock. W needs the lock alone: it blocks until both have stopped reading.',
        prompt: 'Ask why readers may share (nothing changes while they read) and why the writer must wait for all of them. Point out the frames where both readers run in parallel.',
        file: { id: 'threads-rwlock', path: 'threads/rwlock.py', source: RW }, shows: {},
        rows: s.run([['R1', 'R2'], ['W', 'R1'], ['R1', 'R2'], ['R2'], ['W'], ['W'], ['W']]).map(r => {
            // Who touches the resource now, and how: its entry is drawn in that thread's colour (quieter for a read).
            const e = ((r.event ?? []) as { kind: string; thread?: string; object?: string }[]).find(x => (x.kind === 'read' || x.kind === 'write') && x.object === 'resource');
            return { ...r, resource_by: [e?.thread ?? ''], resource_how: [e ? e.kind : ''] };
        }),
        // resource is a dict, so it is drawn as one (its single 'data' entry), guarded by rw.
        objects: [{ id: 'resource', type: 'dict', itemType: 'text', label: 'resource', origin: [0.4, 1.2, 0], cellSize: 1.3, fontSize: 15, indexFontSize: 12,
            axisLabels: 'plane', threading: true, lengthExpr: '1', keyExpr: "'data'", valueExpr: "dataTable('trace', frame, 'data')",
            colorExpr: "equalText(arrayAt(dataTable('trace', frame, 'resource_by'), idx), '') ? '#2b3a4d' : threadColor(arrayAt(dataTable('trace', frame, 'resource_by'), idx), equalText(arrayAt(dataTable('trace', frame, 'resource_how'), idx), 'read') ? 0.5 : 1)" }],
    };
}
/** Each lock's constructor, and what its comment says about who goes first. */
// ── Starvation on a mutex ────────────────────────────────────────────────
const UNFAIR_MUTEX = code(
    'import threading',
    '',
    'def unfair_mutex():',
    '    # unfair: whoever asks while it is free gets it, even the thread that just let go',
    '    return threading.Lock()',
    '',
    'lock = unfair_mutex()',
    '',
    'def worker():',
    '    for _ in range(3):',
    '        lock.acquire()',
    '        use_resource()',
    '        lock.release()');
// Python has no fair lock built in: a ticket lock serves the threads in the order they took a ticket.
const FAIR_MUTEX = code(
    'import threading',
    '',
    'class TicketLock:',
    '    def __init__(self):',
    '        self.cond = threading.Condition()',
    '        self.next_ticket = 0',
    '        self.serving = 0',
    '',
    '    def acquire(self):',
    '        with self.cond:',
    '            ticket = self.next_ticket',
    '            self.next_ticket += 1',
    '            while ticket != self.serving:',
    '                self.cond.wait()',
    '',
    '    def release(self):',
    '        with self.cond:',
    '            self.serving += 1',
    '            self.cond.notify_all()',
    '',
    'def fair_mutex():',
    '    # fair: each thread takes a ticket and is served in that order',
    '    return TicketLock()',
    '',
    'lock = fair_mutex()',
    '',
    'def worker():',
    '    for _ in range(3):',
    '        lock.acquire()',
    '        use_resource()',
    '        lock.release()');
const MUTEX_FAIRNESS: Json = {
    id: 'mutex-fairness',
    title: 'Who gets a mutex next',
    prompt: 'Compare an unfair lock with a fair (ticket) lock: who gets the lock when its holder lets go and asks again at once, '
        + 'who can starve under each, and what fairness costs (a hand-off to a thread that must first wake up, instead of the one already running).',
    members: [
        { function: 'unfair_mutex', label: 'Unfair (threading.Lock)', approach: 'Whoever asks while the lock is free gets it. The thread that just released it is still running, so it often wins it straight back.',
            when: 'Usually: it is faster, since the running thread goes on without a hand-off. A thread that keeps coming back can starve the others.' },
        { file: 'threads-starvation-mutex-fair', function: 'fair_mutex', label: 'Fair (ticket lock)', approach: 'Each thread takes a ticket when it asks and is served in ticket order, so a waiting thread goes before one that asks later.',
            when: 'No thread may wait without bound; each hand-off waits for the next thread to wake up.' },
    ],
};
/** The mutex runs' objects: who used the resource, in order, and who waits for the lock, in the order they wait. */
const MUTEX_STARVE_OBJECTS: Json[] = [
    { id: 'resource', type: 'array', itemType: 'text', label: 'resource: used by, in order', origin: [2.4, 0.6, 0], cellSize: 0.75, fontSize: 13, indexFontSize: 10, axisLabels: 'plane', labelSize: 0.4,
        lengthExpr: "arrayCount(dataTable('trace', frame, 'turns'))", valueExpr: "arrayAt(dataTable('trace', frame, 'turns'), idx)",
        colorExpr: "equalText(arrayAt(dataTable('trace', frame, 'turns'), idx), '—') ? '#9aa7b6' : threadColor(arrayAt(dataTable('trace', frame, 'turns'), idx))" },
    { id: 'waiting', type: 'array', itemType: 'text', label: 'queue', origin: [-0.8, -1.6, 0], cellSize: 0.75, fontSize: 13, indexFontSize: 10, axisLabels: 'plane', labelSize: 0.4,
        lengthExpr: "arrayCount(dataTable('trace', frame, 'waiting'))", valueExpr: "arrayAt(dataTable('trace', frame, 'waiting'), idx)",
        colorExpr: "equalText(arrayAt(dataTable('trace', frame, 'waiting'), idx), '—') ? '#9aa7b6' : threadColor(arrayAt(dataTable('trace', frame, 'waiting'), idx))" },
];
/** Who is waiting for a lock, in the order they wait (— when no one). */
function waitingFor(r: Json, lock: string): string[] {
    const o = (r.sync as Record<string, { waiters?: string[]; queue?: string[] }>)[lock]!;
    const w = o.queue ?? o.waiters ?? [];
    return w.length ? w : ['—'];
}
function mutexStarvation(fair: boolean): Scenario {
    const source = fair ? FAIR_MUTEX : UNFAIR_MUTEX;
    const L = (t: string) => lineOf(source, t);
    const mem: Json = { turns: [] };
    const s = new Scheduler(mem);
    s.mutex('lock', undefined, fair);s.protect('lock', 'resource');
    const worker = (who: string) => function* () {
        for (let k = 0; k < 3; k++) {
            yield at(L('for _ in'));
            yield { line: L('lock.acquire()'), op: 'lock', on: 'lock' } as Step;
            yield { ...at(L('use_resource()'), `${who} uses the resource.`, () => { (mem.turns as string[]).push(who); }), writes: ['resource'] };
            yield { line: L('lock.release()'), op: 'unlock', on: 'lock' } as Step;
        }
    };
    s.thread('T1', worker('T1'));s.thread('T2', worker('T2'));
    // T2 asks while T1 holds the lock. Each time T1 lets go it wakes T2, but T1 is still running and asks again first.
    const prefix = ['T1', 'T1', 'T2', 'T2', 'T1', 'T1', 'T1', 'T1', 'T2', 'T1', 'T1', 'T1', 'T1', 'T2', 'T1', 'T1'];
    // On the fair lock, T1's second ask already waits behind T2; from there the threads simply take turns.
    const rows = s.run(fair ? prefix.slice(0, 8) : prefix, 4).map(r => ({ ...r, turns: (r.turns as string[]).length ? r.turns : ['—'], waiting: waitingFor(r, 'lock') }));
    return {
        id: fair ? 'starvation-mutex-fair' : 'starvation-mutex',
        title: fair ? 'Fair mutex: a ticket lock' : 'Unfair mutex: the thread that lets go wins it back',
        concepts: fair ? ['starvation', 'mutex', 'fairness'] : ['starvation', 'mutex'],
        description: fair
            ? 'The same two workers on a ticket lock. When T1 lets go and asks again, T2 has been waiting longer, so T1 waits behind it: they take turns.'
            : 'Two workers each use the resource three times. Whenever T1 releases the lock it wakes T2, but T1 is still running and takes the lock again before T2 gets a turn. T2 waits until T1 is done.',
        prompt: fair
            ? 'Find the frame where T1 is refused although the lock is free: T2 came first. Compare the order in "resource used by" with the unfair run, and ask what the hand-off costs.'
            : 'Find the frames where T2 wakes and is refused again. Ask why T1 keeps winning (it is already running; T2 must first be scheduled) and what would happen if T1 never stopped.',
        file: fair
            ? { id: 'threads-starvation-mutex-fair', path: 'threads/starvation_mutex_fair.py', source }
            : { id: 'threads-starvation-mutex', path: 'threads/starvation_mutex.py', source, alternatives: [MUTEX_FAIRNESS] },
        shows: {}, objects: MUTEX_STARVE_OBJECTS, rag: STARVE_RAG,
        scene: { ...STARVE_SCENE, step: fair ? 'fair-mutex' : 'unfair-mutex' },
        rows,
    };
}

const STARVE_LOCK: Record<RwPrefer, { fn: string; comment: string; make: string }> = {
    readers: { fn: 'readers_first_lock', comment: 'prefers readers: a new reader gets in whenever only readers hold it', make: 'rwlock.RWLockRead()' },
    writers: { fn: 'writers_first_lock', comment: 'prefers writers: once a writer waits, new readers queue behind it', make: 'rwlock.RWLockWrite()' },
    fair: { fn: 'fair_lock', comment: 'fair: threads get in in the order they arrive, so no one starves', make: 'rwlock.RWLockFair()' },
};
const STARVE = (prefer: RwPrefer) => code(
    'from readerwriterlock import rwlock',
    '',
    `def ${STARVE_LOCK[prefer].fn}():`,
    `    # ${STARVE_LOCK[prefer].comment}`,
    `    return ${STARVE_LOCK[prefer].make}`,
    '',
    `rw = ${STARVE_LOCK[prefer].fn}()`,
    '',
    'def reader():',
    '    rlock = rw.gen_rlock()',
    '    for _ in range(3):',
    '        rlock.acquire()',
    '        read_resource()',
    '        rlock.release()',
    '',
    'def writer():',
    '    wlock = rw.gen_wlock()',
    '    wlock.acquire()',
    '    write_resource()',
    '    wlock.release()');
const STARVE_ALTERNATIVES: Json = {
    id: 'rw-preference',
    title: 'Who goes first on a read-write lock',
    prompt: 'Compare preferring readers, preferring writers and arrival order: who waits when a writer arrives while readers hold the lock, '
        + 'who can starve under each (the writer under readers-first, readers under a stream of writers, no one under fair), and what each costs in read throughput.',
    members: [
        { function: 'readers_first_lock', label: 'Readers first', approach: 'RWLockRead lets a new reader in whenever only readers hold the lock, so reads never wait on a waiting writer.',
            when: 'Reads vastly outnumber writes and a late write is acceptable; a steady stream of readers can starve the writer.' },
        { file: 'threads-starvation-fix', function: 'writers_first_lock', label: 'Writers first', approach: 'RWLockWrite stops new readers once a writer waits; the readers inside finish, the writer writes, then reading resumes.',
            when: 'Writes must not be delayed indefinitely; a steady stream of writers can starve the readers instead.' },
        { file: 'threads-starvation-fair', function: 'fair_lock', label: 'Fair (arrival order)', approach: 'RWLockFair lets threads in in the order they arrive: a reader that came before a waiting writer goes first, one that came after waits behind it.',
            when: 'Neither side may starve; it gives up some read concurrency, since a waiting writer splits the readers into batches.' },
    ],
};
/** The one scene the mutex and read-write runs share, a step each. */
const STARVE_SCENE = {
    id: 'starvation', title: 'Starvation: a thread that never gets its turn', concepts: ['starvation', 'fairness', 'mutex', 'read-write locks'],
    description: 'A thread starves when it is ready but always passed over. On an unfair mutex, the thread that lets go wins it straight back; a ticket lock serves threads in order. On a read-write lock, readers can keep a writer out (readers first), a waiting writer can go next (writers first), or everyone goes in arrival order (fair).',
    prompt: 'Walk the steps in order. For each lock, have the learner find how long the starving thread waits on its lane, and ask what the fair version gives up. Point out that it is the same problem each time: an unfair choice of who goes next.',
};
/** The starvation runs' objects: the resource rw guards, and the threads waiting for rw in the order they wait. */
const STARVE_OBJECTS: Json[] = [
    { id: 'resource', type: 'dict', itemType: 'text', label: 'resource', labelSide: 'top', origin: [4.6, 0.6, 0], cellSize: 1.1, fontSize: 13, indexFontSize: 10, axisLabels: 'plane', labelSize: 0.4,
        // On the board, the graph's edges say who holds and who waits, so no threading badge repeats it.
        lengthExpr: '1', keyExpr: "'data'", valueExpr: "dataTable('trace', frame, 'data')",
        colorExpr: "equalText(arrayAt(dataTable('trace', frame, 'resource_by'), idx), '') ? '#9aa7b6' : threadColor(arrayAt(dataTable('trace', frame, 'resource_by'), idx), equalText(arrayAt(dataTable('trace', frame, 'resource_how'), idx), 'read') ? 0.5 : 1)" },
    { id: 'waiting', type: 'array', itemType: 'text', label: 'queue', origin: [-0.8, -1.6, 0], cellSize: 0.75, fontSize: 13, indexFontSize: 10, axisLabels: 'plane', labelSize: 0.4,
        lengthExpr: "arrayCount(dataTable('trace', frame, 'waiting'))", valueExpr: "arrayAt(dataTable('trace', frame, 'waiting'), idx)",
        colorExpr: "equalText(arrayAt(dataTable('trace', frame, 'waiting'), idx), '—') ? '#9aa7b6' : threadColor(arrayAt(dataTable('trace', frame, 'waiting'), idx))" },
];
/** The Resource Allocation Graph's place: under the resource and the queue. */
const STARVE_RAG = { x: [-5, -0.8, 0] as [number, number, number], top: 0.6, gap: 1.0, board: true };
/** A starvation frame with what its objects read: who touches the resource and how, and who waits for rw (— when no one). */
function starveColumns(r: Json): Json {
    const e = ((r.event ?? []) as { kind: string; thread?: string; object?: string }[]).find(x => (x.kind === 'read' || x.kind === 'write') && x.object === 'resource');
    const rw = (r.sync as Record<string, { waiters?: string[]; queue?: string[] }>).rw!;
    const waiting = rw.queue ?? rw.waiters ?? [];
    return { ...r, resource_by: [e?.thread ?? ''], resource_how: [e ? e.kind : ''], waiting: waiting.length ? waiting : ['—'] };
}
function starvation(prefer: RwPrefer): Scenario {
    const source = STARVE(prefer);
    const L = (t: string) => lineOf(source, t);
    // The resource's data is a version: each write makes the next one.
    const mem: Json = { data: 'v1' };
    const s = new Scheduler(mem);
    s.rwlock('rw', prefer);s.protect('rw', 'resource');
    const reader = function* () {
        for (let k = 0; k < 3; k++) {
            yield at(L('for _ in'));
            yield { line: L('rlock.acquire()'), op: 'readLock', on: 'rw' } as Step;
            yield { ...at(L('read_resource()')), reads: ['resource'] };
            yield { line: L('rlock.release()'), op: 'readUnlock', on: 'rw' } as Step;
        }
    };
    const writer = (who: string) => function* () {
        yield { line: L('wlock.acquire()'), op: 'writeLock', on: 'rw' } as Step;
        yield { ...at(L('write_resource()'), `${who} writes the resource: a new version of data.`, () => { mem.data = `v${Number(String(mem.data).slice(1)) + 1}`; }), writes: ['resource'] };
        yield { line: L('wlock.release()'), op: 'writeUnlock', on: 'rw' } as Step;
    };
    const file = (id: string, extra: Json = {}) => ({ id, path: `threads/starvation_${prefer}.py`, source, ...extra });
    if (prefer === 'fair') {
        // Arrival order R1, W1, R2, W2: R2 came after W1, so it waits behind it; W2 came after R2, so it waits for R2;
        // and R1, back for another read, waits behind W2. No one jumps the queue, so no one starves.
        s.thread('R1', reader);s.thread('R2', reader);s.thread('W1', writer('W1'));s.thread('W2', writer('W2'));
        return {
            id: 'starvation-fair', title: 'Fair: in the order they arrive', concepts: ['starvation', 'read-write locks', 'fairness'],
            description: 'R1 reads; W1 arrives, then R2, then W2. R2 waits behind W1 although only a reader holds the lock, W2 waits for R2, and R1, back for more, waits behind W2: each gets in in the order it arrived.',
            prompt: 'Have the learner find the frame where W2 waits for R2: under writers first, W2 would have gone before R2. Ask what the fair lock costs the readers (they get in in batches, between writers).',
            file: file('threads-starvation-fair'), shows: {}, objects: STARVE_OBJECTS, rag: STARVE_RAG,
            scene: { ...STARVE_SCENE, step: 'fair' },
            rows: s.run(['R1', 'R1', 'W1', 'R2', 'R2', 'W2', 'R1', 'R1', 'W1', 'W1', 'W1', 'R2', 'R2', 'W2', 'R1', 'R1', 'R2', 'R2', 'W2', 'W2', 'W2', 'R1', 'R1', 'R2', 'R2'], 2).map(starveColumns),
        };
    }
    s.thread('R1', reader);s.thread('R2', reader);s.thread('W', writer('W'));
    const fixed = prefer === 'writers';
    return {
        id: fixed ? 'starvation-fix' : 'starvation', title: fixed ? 'Writers first: a waiting writer goes next' : 'Readers first: the writer starves',
        concepts: fixed ? ['starvation', 'read-write locks', 'fairness'] : ['starvation', 'read-write locks'],
        description: fixed
            ? 'The lock now prefers writers: once W waits, a new reader queues behind it. As soon as the current readers leave, W gets in.'
            : 'The readers take turns so that one of them always holds the read lock. W is ready the whole time, but the lock is never free: it starves until the readers stop.',
        prompt: fixed
            ? 'Show the frame where R1 is refused although only readers hold the lock: a writer is waiting. Ask what this costs the readers, and what a steady stream of writers would do to them.'
            : 'Have the learner find how long W waits on its lane. Ask why each reader is allowed in (readers may share) and why that is unfair to W.',
        // Readers first, writers first and fair are three answers to one question; Type along's Alternatives sets them side by side.
        file: fixed ? file('threads-starvation-fix') : file('threads-starvation', { alternatives: [STARVE_ALTERNATIVES] }), shows: {}, objects: STARVE_OBJECTS, rag: STARVE_RAG,
        scene: { ...STARVE_SCENE, step: fixed ? 'writers-first' : 'readers-first' },
        rows: (fixed ? s.run(['R1', 'R1', 'R2', 'R2', 'W', 'R1', 'R1', 'R1', 'R2', 'R2', 'W', 'W', 'W'], 2)
            : s.run(['R1', 'R1', 'R2', 'R2', 'W', 'R1', 'R1', 'R1', 'R1', 'R2', 'R2', 'R2', 'R2', 'R1', 'R1', 'R1', 'R1'], 2)).map(starveColumns),
    };
}

// ── Condition variables ──────────────────────────────────────────────────
const SPIN = code(
    'items = []',
    '',
    'def consumer():',
    '    while not items:      # checks again and again',
    '        pass',
    '    item = items.pop(0)',
    '',
    'def producer():',
    '    for step in range(3):',
    '        work()',
    "    items.append('job')");
function spinning(): Scenario {
    const L = (t: string) => lineOf(SPIN, t);
    const mem: Json = { items: [] };
    const s = new Scheduler(mem);
    s.thread('C', function* (self) {
        self.vars.checks = 0;
        for (;;) {
            const empty = (yield at(L('while not items'), undefined, () => { self.vars.checks = (self.vars.checks as number) + 1;return !(mem.items as string[]).length; })) as boolean;
            if (!empty) break;
            yield at(L('pass'), 'C finds no item and checks again: a wasted time slice.');
        }
        yield at(L('item = items.pop'), 'C finally takes the job.', () => { self.vars.item = (mem.items as string[]).shift(); });
    });
    s.thread('P', function* () {
        for (let k = 0; k < 3; k++) { yield at(L('for step in')); yield at(L('work()'), `P works (${k + 1} of 3).`); }
        yield at(L("items.append('job')"), 'P adds the job.', () => { (mem.items as string[]).push('job'); });
    });
    return {
        id: 'spinning', title: 'Busy waiting: the consumer spins', concepts: ['condition variables', 'busy waiting'],
        description: 'C has nothing to do until P produces, yet it keeps the CPU checking an empty list: half the frames are wasted turns of its loop.',
        prompt: 'Count with the learner how many of C\'s turns did nothing. Ask how C could sleep until there is something to take, without missing the moment it arrives.',
        file: { id: 'threads-spin', path: 'threads/spin.py', source: SPIN }, shows: {}, scene: WAIT_SCENE('spinning'),
        rows: spinColumns(s.run([], 2), L('while not items')),
        objects: checkObjects(false),
    };
}
/**
 * The busy-waiting scenes' objects: the items list (guarded, so it shows who holds its lock, when `guarded`) and C's
 * checks of it so far.
 */
function checkObjects(guarded: boolean): Json[] {
    const col = (c: string) => `dataTable('trace', frame, '${c}')`;
    const cell = (c: string) => `arrayAt(${col(c)}, idx)`;
    return [
        { id: 'items', type: 'array', itemType: 'text', label: 'items', origin: guarded ? [0.4, 2.8, 0] : [-1.2, 1.6, 0], cellSize: 1.2, fontSize: 15, indexFontSize: 11,
            ...(guarded ? { threading: true } : {}),
            lengthExpr: `arrayCount(${col('items_cells')})`, valueExpr: cell('items_cells'),
            colorExpr: `equalText(${cell('items_cells')}, '') ? '#9aa7b6' : threadColor('P')` },
        { id: 'checks', type: 'array', itemType: 'text', label: "C's checks of items", origin: guarded ? [-1.2, 0.7, 0] : [-3.2, -1.2, 0], cellSize: 1.1, fontSize: 18, indexFontSize: 11,
            lengthExpr: `arrayCount(${col('checks')})`, valueExpr: cell('checks'),
            colorExpr: `equalText(${cell('checks')}, '✗') ? '${WASTED}' : equalText(${cell('checks')}, '✓') ? '${USEFUL}' : '#9aa7b6'` },
    ];
}
/** A wasted turn, and a useful one, in the checks row. */
const WASTED = '#e07a5f', USEFUL = '#81b29a';
/**
 * The spinning run's frames with what its objects read: `items_cells`, the list as cells (one empty cell when it is
 * empty), and `checks`, each check C has made so far: ✗ when the list was empty (a wasted turn), ✓ when it held the job.
 */
function spinColumns(rows: Json[], checkLine: number): Json[] {
    const log: string[] = [];
    return rows.map(r => {
        const items = r.items as string[];
        if (r.thread === 'C' && r.line === checkLine) log.push(items.length ? '✓' : '✗');
        return { ...r, items_cells: items.length ? [...items] : [''], checks: log.length ? [...log] : ['—'] };
    });
}
const COND = code(
    'items = []',
    'lock = threading.Lock()',
    'ready = threading.Condition(lock)',
    '',
    'def consumer():',
    '    lock.acquire()',
    '    while not items:',
    '        ready.wait()       # sleeps and lets go of the lock',
    '    item = items.pop(0)',
    '    lock.release()',
    '',
    'def producer():',
    '    for step in range(3):',
    '        work()',
    '    lock.acquire()',
    "    items.append('job')",
    '    ready.notify()         # wakes the consumer',
    '    lock.release()');
function condition(): Scenario {
    const L = (t: string, n = 1) => lineOf(COND, t, n);
    const mem: Json = { items: [] };
    const s = new Scheduler(mem);
    // ready before lock: the graph lists it first, level with C, so C's long wait on it is a straight edge.
    s.condition('ready', 'lock');s.mutex('lock');s.protect('lock', 'items');
    s.thread('C', function* (self) {
        yield { line: L('lock.acquire()'), op: 'lock', on: 'lock' } as Step;
        for (;;) {
            const empty = (yield at(L('while not items'), undefined, () => !(mem.items as string[]).length)) as boolean;
            if (!empty) break;
            yield { line: L('ready.wait()'), op: 'wait', on: 'ready', text: 'Nothing yet: C waits on ready, off the CPU.' } as Step;
        }
        yield { ...at(L('item = items.pop'), 'C takes the job.', () => { self.vars.item = (mem.items as string[]).shift(); }), writes: ['items'] };
        yield { line: L('lock.release()'), op: 'unlock', on: 'lock' } as Step;
    });
    s.thread('P', function* () {
        for (let k = 0; k < 3; k++) { yield at(L('for step in')); yield at(L('work()'), `P works (${k + 1} of 3).`); }
        yield { line: L('lock.acquire()', 2), op: 'lock', on: 'lock' } as Step;
        yield { ...at(L("items.append('job')"), 'P adds the job.', () => { (mem.items as string[]).push('job'); }), writes: ['items'] };
        yield { line: L('ready.notify()'), op: 'notify', on: 'ready' } as Step;
        yield { line: L('lock.release()', 2), op: 'unlock', on: 'lock' } as Step;
    });
    return {
        id: 'condition', title: 'Fix: wait and notify', concepts: ['condition variables', 'wait/notify', 'blocking'],
        description: 'C waits on the condition: it gives up the lock and the CPU, and P runs alone. P\'s notify wakes C, which must take the lock back (it blocks until P releases it) and checks again.',
        prompt: 'Ask why wait must release the lock (or P could never add), why C re-checks in a while loop after waking, and what would happen if P notified before C waited.',
        file: { id: 'threads-condition', path: 'threads/condition.py', source: COND }, shows: {}, scene: WAIT_SCENE('wait-notify'),
        // C is scheduled right after the notify, while P still holds the lock: it blocks taking it back.
        rows: spinColumns(s.run(['C', 'C', 'C', 'P', 'P', 'P', 'P', 'P', 'P', 'P', 'P', 'P', 'C', 'P'], 2), L('while not items')),
        objects: checkObjects(true),
        // Under the list and the checks: who holds lock, who waits for it, and that it guards items.
        rag: { x: [-4.2, 0, 4.2], top: -2.5, gap: 1.1 },
    };
}

// ── Deadlock ─────────────────────────────────────────────────────────────
const DEAD = (fixed: boolean) => code(
    'a = threading.Lock()   # guards src',
    'b = threading.Lock()   # guards dst',
    '',
    'def task1():',
    '    a.acquire()',
    '    b.acquire()',
    '    move()',
    '    b.release()',
    '    a.release()',
    '',
    'def task2():',
    ...(fixed
        ? ['    a.acquire()       # the same order as task1', '    b.acquire()', '    move()', '    b.release()', '    a.release()']
        : ['    b.acquire()', '    a.acquire()       # the opposite order', '    move()', '    a.release()', '    b.release()']));
function deadlock(fixed: boolean): Scenario {
    const source = DEAD(fixed);
    const L = (t: string, n = 1) => lineOf(source, t, n);
    const mem: Json = { src: 100, dst: 0 };
    const s = new Scheduler(mem);
    s.mutex('a');s.mutex('b');s.protect('a', 'src');s.protect('b', 'dst');
    const task = (first: string, second: string, n: number) => function* () {
        yield { line: L(`${first}.acquire()`, n), op: 'lock', on: first } as Step;
        yield { line: L(`${second}.acquire()`, n), op: 'lock', on: second } as Step;
        yield { ...at(L('move()', n), 'Holds both: moves 10 from src to dst.', () => { mem.src = (mem.src as number) - 10;mem.dst = (mem.dst as number) + 10; }), writes: ['src', 'dst'] };
        yield { line: L(`${second}.release()`, n), op: 'unlock', on: second } as Step;
        yield { line: L(`${first}.release()`, n), op: 'unlock', on: first } as Step;
    };
    s.thread('T1', task('a', 'b', 1));
    s.thread('T2', fixed ? task('a', 'b', 2) : task('b', 'a', 2));
    return {
        scene: DEADLOCK_SCENE(fixed ? 'lock-order' : 'opposite-orders'),
        id: fixed ? 'deadlock-fix' : 'deadlock', title: fixed ? 'Fix: one lock order' : 'Deadlock: two locks, opposite orders',
        concepts: fixed ? ['deadlock', 'lock ordering'] : ['deadlock'],
        description: fixed
            ? 'Both tasks take a before b. T2 blocks on a while T1 holds it, but T1 can always finish and let go: no cycle, no deadlock.'
            : 'T1 holds a and waits for b; T2 holds b and waits for a. Each waits for the other forever: every lane ends blocked.',
        prompt: fixed
            ? 'Ask why one global order makes a cycle of waits impossible. Compare the last frames with the deadlocked run.'
            : 'At the last frame, have the learner read who holds what and who waits for what, and draw the cycle. Ask which single change breaks it.',
        file: { id: fixed ? 'threads-deadlock-fix' : 'threads-deadlock', path: `threads/deadlock${fixed ? '_fixed' : ''}.py`, source }, shows: { src: 'src', dst: 'dst' },
        rows: s.run(['T1', 'T2', 'T1'], 2), rag: { x: [-3.7, 0, 3.7], top: -1.9, gap: 1 },
    };
}

// ── Livelock ─────────────────────────────────────────────────────────────
const LIVE = (fixed: boolean) => code(
    `def polite(first, second${fixed ? ', pause' : ''}):`,
    '    while True:',
    '        first.acquire()',
    '        got = second.acquire(blocking=False)',
    '        if got:',
    '            break             # got both',
    '        first.release()       # back off and try again',
    ...(fixed ? ['        sleep(pause)          # each for a different time'] : []),
    '    move()',
    '    second.release()',
    '    first.release()');
const LIVELOCK_THREADS = ['T1', 'T2'];
/** Each thread's tries so far, in its colour; the cell of a thread that just failed to get its second lock goes red. */
const LIVELOCK_OBJECTS: Json[] = [
    { id: 'tries', type: 'dict', itemType: 'number', label: 'tries', origin: [-0.6, 1.4, 0], cellSize: 1.1, fontSize: 15, indexFontSize: 12, axisLabels: 'plane',
        lengthExpr: '2', keyExpr: "idx == 0 ? 'T1' : 'T2'", valueExpr: "arrayAt(dataTable('trace', frame, 'tries_all'), idx)",
        colorExpr: "arrayAt(dataTable('trace', frame, 'tries_failed'), idx) == 1 ? '#c0392b' : threadColor(idx == 0 ? 'T1' : 'T2', 0.6)" },
];
function livelock(fixed: boolean): Scenario {
    const source = LIVE(fixed);
    const L = (t: string) => lineOf(source, t);
    const mem: Json = { moves: 0 };
    const s = new Scheduler(mem);
    s.mutex('a');s.mutex('b');
    const polite = (first: string, second: string, pause: number) => function* (self: { vars: Json }) {
        self.vars.first = first;self.vars.second = second;self.vars.tries = 0;self.vars.got = false;
        if (fixed) self.vars.pause = pause;
        for (;;) {
            yield at(L('while True'), undefined, () => { self.vars.tries = (self.vars.tries as number) + 1; });
            yield { line: L('first.acquire()'), op: 'lock', on: first } as Step;
            const got = (yield { line: L('got = second.acquire'), op: 'tryLock', on: second } as Step) as boolean;
            self.vars.got = got;
            yield at(L('if got'));
            if (got) { yield at(L('break'), 'Got both locks.');break; }
            yield { line: L('first.release()       # back off'), op: 'unlock', on: first, text: 'Backs off: lets go and tries again.' } as Step;
            if (fixed) yield { line: L('sleep(pause)'), op: 'sleep', frames: pause } as Step;
        }
        yield at(L('move()'), 'Moves.', () => { mem.moves = (mem.moves as number) + 1; });
        yield { line: L('second.release()'), op: 'unlock', on: second } as Step;
        yield { line: L('    first.release()', ), op: 'unlock', on: first } as Step;
    };
    s.thread('T1', polite('a', 'b', 1), { vars: {} });
    s.thread('T2', polite('b', 'a', 3), { vars: {} });
    // Lockstep: each takes its first lock, fails on the other, backs off, again and again.
    const lockstep = Array.from({ length: fixed ? 8 : 20 }, (_, k) => (k % 2 ? 'T2' : 'T1'));
    // Per frame: each thread's tries, and who just failed to get its second lock (its cell flashes).
    const rows = (fixed ? s.run(lockstep, 1) : s.play(lockstep)).map(r => {
        const snap = r.threads as Record<string, { vars?: Json }>;
        const failed = ((Array.isArray(r.event) ? r.event : r.event ? [r.event] : []) as { kind: string; thread?: string }[])
            .find(e => e.kind === 'fail')?.thread ?? '';
        return { ...r, tries_all: LIVELOCK_THREADS.map(t => Number(snap[t]?.vars?.tries ?? 0)), tries_failed: LIVELOCK_THREADS.map(t => t === failed ? 1 : 0) };
    });
    return {
        scene: LIVELOCK_SCENE(fixed ? 'backoff' : 'lockstep'),
        id: fixed ? 'livelock-fix' : 'livelock', title: fixed ? 'Fix: back off for different times' : 'Livelock: busy, but no progress',
        concepts: fixed ? ['livelock', 'backoff'] : ['livelock'],
        description: fixed
            ? 'After backing off, each sleeps for a different time. T1 wakes first, finds b free and takes both; the symmetry is broken.'
            : 'Neither thread is blocked: both run all the time. Each takes its first lock, fails to get the second, politely lets go, and tries again, in step with the other, forever.',
        prompt: fixed
            ? 'Ask why different (or random) back-off times end the livelock, and why lock ordering would also have avoided it.'
            : 'Contrast with deadlock: here the lanes are running, not blocked, yet tries keeps rising and move() is never reached. Ask what both threads keep doing that the other undoes.',
        file: { id: fixed ? 'threads-livelock-fix' : 'threads-livelock', path: `threads/livelock${fixed ? '_fixed' : ''}.py`, source }, shows: { moves: 'moves done' }, rows,
        objects: LIVELOCK_OBJECTS, rag: { x: [-3.7, 0, 3.7], top: -1.9, gap: 1 },
    };
}

// ── Memory visibility ────────────────────────────────────────────────────
const VIS = (fixed: boolean) => code(
    'data = 0',
    fixed ? 'ready = AtomicBool(False)  # each read goes to memory' : 'ready = False             # a plain variable',
    '',
    'def writer():',
    '    data = 42',
    fixed ? '    ready.set(True)' : '    ready = True',
    '',
    'def reader():',
    fixed ? '    seen = ready.get()      # reads memory every time' : '    seen = ready          # kept in a register (or a core\'s cache)',
    fixed ? '    while not seen:' : '    while not seen:       # never reads memory again',
    fixed ? '        seen = ready.get()' : '        pass',
    '    print(data)');
function visibility(fixed: boolean): Scenario {
    const source = VIS(fixed);
    const L = (t: string) => lineOf(source, t);
    const mem: Json = { data: 0, ready: false };
    const s = new Scheduler(mem, 2);
    s.variable('data', 'variable');s.variable('ready', fixed ? 'atomic' : 'variable');
    s.thread('W', function* () {
        yield at(L('data = 42'), 'W writes data = 42.', () => { mem.data = 42; });
        yield at(L(fixed ? 'ready.set(True)' : '    ready = True'), 'W writes ready = True to memory.', () => { mem.ready = true; });
    });
    s.thread('R', function* (self) {
        if (fixed) {
            yield at(L('seen = ready.get()'), 'R reads ready from memory.', () => { self.vars.seen = mem.ready; });
            for (;;) {
                yield at(L('while not seen'));
                if (self.vars.seen) break;
                yield { ...at(L('        seen = ready.get()'), 'R reads ready from memory again.', () => { self.vars.seen = mem.ready; }) };
            }
        } else {
            yield at(L('seen = ready'), 'R copies ready into a register: False.', () => { self.vars.seen = mem.ready; });
            for (let k = 0; k < 6; k++) {
                yield at(L('while not seen'), 'R checks its own copy: still False, though memory says True.');
                yield at(L('pass'));
            }
        }
        if (fixed) yield at(L('print(data)'), 'R sees ready and prints 42: the write to data happened before.', () => { self.vars.printed = mem.data; });
    });
    // Two cores: W and R run at the same time.
    const rows = fixed ? s.run([['R', 'W'], ['R', 'W']]) : s.play([['R', 'W'], ['R', 'W'], 'R', 'R', 'R', 'R', 'R', 'R', 'R', 'R', 'R', 'R']);
    return {
        scene: VISIBILITY_SCENE(fixed ? 'volatile' : 'stale-copy'),
        id: fixed ? 'visibility-fix' : 'visibility', title: fixed ? 'Fix: an atomic (volatile) flag' : 'Memory visibility: a write the reader never sees',
        concepts: fixed ? ['memory visibility', 'atomic operations', 'happens-before'] : ['memory visibility'],
        description: fixed
            ? 'Each check reads memory, and the atomic write and read order data before ready: once R sees ready it also sees data = 42.'
            : 'W sets ready in memory (see the sync panel), but R tests its own copy, made before the write: it spins forever. Compilers and CPUs may keep such a copy unless told the variable is shared (C++, Java, Go).',
        prompt: fixed
            ? 'Explain happens-before: the atomic write of ready publishes the earlier write of data. Ask what a lock would do here instead.'
            : 'Show R\'s seen beside memory\'s ready. Ask why a compiler may hoist the read out of the loop, and why Python\'s GIL happens to hide this.',
        file: { id: fixed ? 'threads-visibility-fix' : 'threads-visibility', path: `threads/visibility${fixed ? '_fixed' : ''}.py`, source }, shows: { ready: 'ready (memory)', data: 'data' }, rows,
    };
}

// ── Barrier ──────────────────────────────────────────────────────────────
const BAR = code(
    'barrier = threading.Barrier(3)',
    '',
    'def worker(part):',
    '    load(part)          # phase 1',
    '    barrier.wait()      # no one goes on until all three arrive',
    '    combine(part)       # phase 2');
function barrier(): Scenario {
    const L = (t: string) => lineOf(BAR, t);
    const s = new Scheduler();
    s.barrier('barrier', 3);
    const worker = (part: number, slow: number) => function* (self: { vars: Json }) {
        self.vars.part = part;
        for (let k = 0; k < slow; k++) yield at(L('load(part)'), `W${part} loads part ${part}${slow > 1 ? ` (${k + 1} of ${slow})` : ''}.`);
        yield { line: L('barrier.wait()'), op: 'arrive', on: 'barrier' } as Step;
        yield at(L('combine(part)'), `W${part} combines.`);
    };
    s.thread('W1', worker(1, 1));s.thread('W2', worker(2, 2));s.thread('W3', worker(3, 3));
    return {
        id: 'barrier', title: 'Barrier: all arrive, then all go on', concepts: ['barriers'],
        description: 'Each worker loads its part, then waits at the barrier. The fast ones wait for the slowest; when W3 arrives the barrier opens for all three.',
        prompt: 'Ask the learner to predict the frame the barrier opens. Ask what phase 2 could get wrong without it (combining parts not yet loaded).',
        file: { id: 'threads-barrier', path: 'threads/barrier.py', source: BAR }, shows: {}, rows: s.run([], 1),
    };
}

export function scenarios(): Scenario[] {
    return [lifecycle(), concurrent(), parallel(), lostUpdate(), mutexFix(), atomicFix(), semaphore(), rwlock(), mutexStarvation(false), mutexStarvation(true), starvation('readers'), starvation('writers'), starvation('fair'),
        spinning(), condition(), deadlock(false), deadlock(true), livelock(false), livelock(true), visibility(false), visibility(true), barrier(), lruSafe()];
}

// ── A thread-safe LRU cache ──────────────────────────────────────────────
const LRU = code(
    'lock = threading.Lock()    # guards the map and the list',
    'cache = LRUCache(2)        # holds 2 (most recent) and 1',
    '',
    'def get(key):',
    '    lock.acquire()',
    '    node = cache.map.get(key)            # reads the map',
    '    if node is not None:',
    '        cache.list.move_to_front(node)   # writes the list',
    '    lock.release()',
    '    return node.value if node else -1',
    '',
    'def put(key, value):',
    '    lock.acquire()',
    '    full = len(cache.map) == cache.capacity   # reads the map',
    '    if full:',
    '        lru = cache.list.pop_back()        # evicts the least recent',
    '        del cache.map[lru.key]',
    '    node = cache.list.push_front(key, value)',
    '    cache.map[key] = node',
    '    lock.release()');
/** Values by key, for the list's node texts. */
const LRU_VALUES: Record<number, number> = { 1: 10, 2: 20, 3: 30 };
function lruSafe(): Scenario {
    const L = (t: string) => lineOf(LRU, t);
    // map_keys / map_vals: the hash map; order: the list's keys, most recent first. map_at / list_at: the cell the
    // step touches (-2: all of it); the builder turns them, with the step's read/write events, into access colours.
    const mem: Json = { map_keys: [1, 2], map_vals: [10, 20], order: [2, 1], map_at: -1, list_at: -1 };
    const s = new Scheduler(mem);
    s.mutex('lock');s.protect('lock', 'map', 'list');
    const keys = () => mem.map_keys as number[], order = () => mem.order as number[];
    s.thread('T1', function* (self) {
        self.vars.key = 1;
        yield { line: L('    lock.acquire()'), op: 'lock', on: 'lock' } as Step;
        yield { ...at(L('node = cache.map.get(key)'), 'T1 looks key 1 up in the map: found.', () => { mem.map_at = keys().indexOf(1);self.vars.node = 'Node(1, 10)'; }), reads: ['map'] };
        yield at(L('if node is not None'));
        yield { ...at(L('move_to_front(node)'), 'T1 moves key 1 to the front of the list: now the most recent.', () => { mem.order = [1, ...order().filter(k => k !== 1)];mem.list_at = 0; }), writes: ['list'] };
        yield { line: L('    lock.release()'), op: 'unlock', on: 'lock' } as Step;
        yield at(L('return node.value'), 'T1 returns 10.');
    });
    s.thread('T2', function* (self) {
        self.vars.key = 3;self.vars.value = 30;
        yield { line: lineOf(LRU, 'lock.acquire()', 2), op: 'lock', on: 'lock' } as Step;
        yield { ...at(L('full = len(cache.map)'), 'T2 checks the size: the map is full (2 of 2).', () => { mem.map_at = -2;self.vars.full = keys().length === 2; }), reads: ['map'] };
        yield at(L('    if full:'));
        yield { ...at(L('pop_back()'), `T2 takes the least recent node off the back of the list: key ${order()[order().length - 1]}.`, () => { self.vars.lru = order()[order().length - 1];mem.order = order().slice(0, -1);mem.list_at = -2; }), writes: ['list'] };
        yield { ...at(L('del cache.map[lru.key]'), 'T2 deletes that key from the map.', () => { const k = keys().indexOf(self.vars.lru as number);mem.map_keys = keys().filter((_, i) => i !== k);mem.map_vals = (mem.map_vals as number[]).filter((_, i) => i !== k);mem.map_at = -2; }), writes: ['map'] };
        yield { ...at(L('push_front(key, value)'), 'T2 puts key 3 at the front of the list.', () => { mem.order = [3, ...order()];mem.list_at = 0; }), writes: ['list'] };
        yield { ...at(L('cache.map[key] = node'), 'T2 adds key 3 to the map.', () => { mem.map_keys = [...keys(), 3];mem.map_vals = [...(mem.map_vals as number[]), 30];mem.map_at = keys().length - 1; }), writes: ['map'] };
        yield { line: lineOf(LRU, 'lock.release()', 2), op: 'unlock', on: 'lock' } as Step;
    });
    const rows = s.run(['T1', 'T1', 'T2', 'T1', 'T1', 'T1'], 3).map(r => accessColumns(r));
    const tr = (c: string) => `dataTable('trace', frame, '${c}')`;
    // A cell accessed now is drawn in the accessing thread's colour: full for a write, quieter for a read.
    const accessColor = (by: string, how: string, base: string) =>
        `equalText(arrayAt(${tr(by)}, idx), '') ? '${base}' : threadColor(arrayAt(${tr(by)}, idx), equalText(arrayAt(${tr(how)}, idx), 'read') ? 0.5 : 1)`;
    return {
        id: 'lru-safe', title: 'A thread-safe LRU cache', concepts: ['critical section', 'mutex', 'protected data structures'],
        description: 'One lock guards both the map and the list: T1 (get) holds it while it reads the map and moves a node, so T2 (put) waits, then evicts and inserts with the structures consistent again.',
        prompt: 'Ask why one lock must guard both the map and the list (they must change together), and what could go wrong if T2 evicted while T1 was moving a node.',
        file: { id: 'threads-lru', path: 'threads/lru_safe.py', source: LRU }, shows: {}, rows,
        objects: [
            { id: 'map', type: 'dict', itemType: 'number', label: 'map', origin: [-0.9, 1.4, 0], cellSize: 1.1, fontSize: 15, indexFontSize: 12,
                axisLabels: 'plane', threading: true, lengthExpr: `arrayCount(${tr('map_keys')})`, keyExpr: `arrayAt(${tr('map_keys')}, idx)`, valueExpr: `arrayAt(${tr('map_vals')}, idx)`,
                colorExpr: accessColor('map_by', 'map_how', '#2b3a4d'),
                connectTo: { object: 'list', indexExpr: `arrayAt(${tr('map_link')}, idx)`, arrow: true, pinned: true, color: '#7f93aa' } },
            { id: 'list', type: 'graph', label: 'recency list (most recent first)', lengthExpr: `arrayCount(${tr('order')})`, valueExpr: `arrayAt(${tr('list_text')}, idx)`,
                idExpr: `arrayAt(${tr('order')}, idx)`, animateMoves: true, animationMs: 450, threading: true,
                positionExpr: ['-0.4 + idx * 1.8', '-0.35', '0'], nodeShape: 'rect', nodeWidth: 1.3, nodeHeight: 0.62, nodeCornerRadius: 0.16,
                valueLabel: 'inside', showIndices: false, axisLabels: 'plane', colorExpr: accessColor('list_by', 'list_how', '#2c4a6b'),
                connectTo: [{ indexExpr: `idx + 1 < arrayCount(${tr('order')}) ? idx + 1 : -1`, arrow: true, pinned: true, color: '#4fb39a', labelExpr: "'next'" }] },
            // A graph draws no title of its own (a map's is part of it): the list is named by a text above it.
            { id: 'list-title', type: 'text', position: [0.5, 0.2, 0], text: 'recency list (most recent first)', color: '#b5c1cf', cssClass: 'object-title' },
        ],
        rag: { x: [-3.7, 0, 3.7], top: -2.2, gap: 0.95 },
    };
}

/** The cells a frame's read or write touches, per cell: the thread (or '') and how ('read' / 'write' / ''). */
function accessColumns(r: Json): Json {
    const events = (Array.isArray(r.event) ? r.event : r.event ? [r.event] : []) as { kind: string; thread?: string; object?: string }[];
    const out: Json = { ...r };
    const cells = (object: string, n: number, at: number) => {
        const e = events.find(x => (x.kind === 'read' || x.kind === 'write' || x.kind === 'update') && x.object === object);
        const hit = (i: number) => !!e && (at === -2 || at === i);
        out[`${object}_by`] = Array.from({ length: n }, (_, i) => hit(i) ? e!.thread ?? '' : '');
        out[`${object}_how`] = Array.from({ length: n }, (_, i) => hit(i) ? (e!.kind === 'read' ? 'read' : 'write') : '');
    };
    const keys = r.map_keys as number[], order = r.order as number[];
    cells('map', keys.length, r.map_at as number);
    cells('list', order.length, r.list_at as number);
    out.list_text = order.map(k => `${k}: ${LRU_VALUES[k]}`);
    out.map_link = keys.map(k => order.indexOf(k));
    return out;
}
