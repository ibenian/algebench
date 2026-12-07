// The Illustrations and Algorithm Recipes (structure diagrams, docs/structure-diagrams.md) of the test-threads
// lesson's code files, by code file id. An illustration is a still of the concurrency idea the scene shows: an
// interleaving as a table (time down, threads across), who holds a lock and who waits, a wait-for cycle. A recipe is
// the code's steps as a cheat sheet (../recipe.ts). build.ts attaches both to the code files.
import { recipe } from '../recipe.js';

type Json = Record<string, unknown>;

const box = (id: string, title: string, text?: string, tone?: string, extra: Json = {}): Json =>
    ({ kind: 'box', id, title, ...(text ? { text } : {}), ...(tone ? { tone } : {}), ...extra });
const row = (id: string, items: Json[], extra: Json = {}): Json => ({ kind: 'group', id, layout: 'row', align: 'center', gap: 'md', items, ...extra });
const col = (id: string, items: Json[], extra: Json = {}): Json => ({ kind: 'group', id, layout: 'column', align: 'start', gap: 'sm', items, ...extra });
/** A run as a table: one row per moment, one column per thread (and any shared value). A row's tone marks it. */
const run = (id: string, label: string, columns: string[], rows: (string[] | [string[], string])[]): Json =>
    ({ kind: 'table', id, label, columns, rows: rows.map((r, i) => (typeof r[1] === 'string' && Array.isArray(r[0]) ? { id: `r${i}`, cells: r[0], tone: r[1] } : { id: `r${i}`, cells: r })) });
const link = (from: string, to: string, label?: string, extra: Json = {}): Json => ({ from, to, ...(label ? { label } : {}), ...extra });

export const THREAD_ILLUSTRATIONS: Record<string, { structure: Json; recipe: Json }> = {};
const ILL = THREAD_ILLUSTRATIONS;

// ── 1. Lifecycle ──
ILL['threads-lifecycle'] = {
    structure: {
        title: 'A thread\'s life: created, started, run in turns, finished, joined',
        layout: 'column', gap: 'lg',
        items: [
            // The states as a loop: start() in at the top, a core given and taken back on the right, out at the bottom.
            { kind: 'group', id: 'states', layout: 'grid', columns: 2, gap: 'lg', items: [
                box('new', 'new', 'Thread(target=work)', undefined, { at: [0, 0] }),
                box('runnable', 'runnable', 'waiting for a core', undefined, { at: [1, 0] }),
                box('done', 'done', 'work returned', 'good', { at: [0, 1] }),
                box('running', 'running', 'on a core', 'accent', { at: [1, 1] }),
            ] },
            col('main', [
                box('m_start', 'main: a.start(), b.start()', 'both runnable now'),
                box('m_join', 'main: a.join(), b.join()', 'blocked until each is done', 'warn'),
                box('m_print', "print('both done')", 'after both finished', 'good'),
            ], { gap: 'md', align: 'center' }),
        ],
        links: [
            link('new', 'runnable', 'start()'), link('runnable', 'running', 'scheduled'),
            link('running', 'runnable', 'time slice over', { route: 'curved' }), link('running', 'done', 'returns'),
            link('m_start', 'm_join'), link('m_join', 'm_print'),
            link('done', 'm_join', 'wakes the join', { line: 'dashed' }),
        ],
        caption: 'start() makes a thread runnable; the scheduler gives it a core in turns; join() blocks the caller until it is done.',
    },
    recipe: recipe('work / main: start threads, then join them', [
        { fn: 'work', steps: [
            { do: 'Sum to total', how: 'for i in range(3): total += i' },
            { do: 'Return total' }] },
        { fn: 'main', steps: [
            { do: 'Create the threads', how: 'Thread(target=work, args=(name,))' },
            { do: 'Start both', how: 'a.start(); b.start()', key: true },
            { do: 'Join both', how: 'a.join(); b.join()  · waits for each' },
            { do: 'Return after both are done' }] },
    ], 'Create, start, join: start runs it alongside you, join waits for it to finish.'),
};

// ── 2. Concurrency, 3. Parallelism (the same code, one core or two) ──
const countRecipe = recipe('count: a small loop per thread', [
    { loop: 'i in range(3)', steps: [
        { do: 'Compute', how: 'step = i * i' },
        { do: 'Print', how: 'print(name, step)', key: true }] },
    { do: 'Return' },
], 'The code is the same; who runs when is up to the scheduler.');
ILL['threads-concurrency'] = {
    structure: {
        title: 'Concurrency: one core, the threads take turns',
        items: [run('turns', 'core 1, over time', ['time', 'core 1', 'A', 'B'], [
            [['t1', 'A', 'i = 0', '·'], 'info'], ['t2', 'B', '·', 'i = 0'], [['t3', 'A', 'i = 1', '·'], 'info'],
            ['t4', 'B', '·', 'i = 1'], [['t5', 'A', 'i = 2', '·'], 'info'], ['t6', 'B', '·', 'i = 2']])],
        caption: 'Both make progress, never at the same instant: each context switch hands the one core to the other thread.',
    },
    recipe: countRecipe,
};
ILL['threads-parallel'] = {
    structure: {
        title: 'Parallelism: two cores, both run at once',
        items: [run('cores', 'two cores, over time', ['time', 'core 1', 'core 2'], [
            [['t1', 'A: i = 0', 'B: i = 0'], 'good'], [['t2', 'A: i = 1', 'B: i = 1'], 'good'], [['t3', 'A: i = 2', 'B: i = 2'], 'good']])],
        caption: 'Each thread has its own core, so the run takes half the time. Concurrency is about structure; parallelism needs hardware.',
    },
    recipe: countRecipe,
};

// ── 4. Race ──
ILL['threads-race'] = {
    structure: {
        title: 'A lost update: two read-add-writes interleave',
        items: [run('race', 'one bad interleaving', ['step', 'T1', 'T2', 'counter'], [
            ['1', 'tmp = counter → 0', '·', '0'],
            [['2', '·', 'tmp = counter → 0', '0'], 'warn'],
            ['3', 'counter = 0 + 1', '·', '1'],
            [['4', '·', 'counter = 0 + 1', '1'], 'bad']])],
        caption: 'Two increments, one result: T2 read before T1 wrote, so T1\'s write is overwritten. The bug depends on timing.',
    },
    recipe: recipe('increment: read, add, write (unguarded)', [
        { loop: '2 times', steps: [
            { do: 'Read', how: 'tmp = counter', trap: true },
            { do: 'Add', how: 'tmp = tmp + 1' },
            { do: 'Write', how: 'counter = tmp', trap: true }] },
        { do: 'Return' },
    ], 'Three steps, not one: another thread can run between the read and the write.'),
};

// ── 5. Mutex ──
ILL['threads-mutex'] = {
    structure: {
        title: 'A mutex: one thread in the critical section at a time',
        layout: 'column', gap: 'lg',
        items: [
            row('who', [
                box('t1', 'T1', 'acquired lock', 'accent'),
                box('lock', '🔒 lock', 'held by T1'),
                box('t2', 'T2', 'waiting for lock', 'warn'),
            ], { gap: 'lg' }),
            run('safe', 'every increment whole', ['step', 'T1', 'T2', 'counter'], [
                ['1', 'acquire; 0 → 1', 'waits', '1'],
                ['2', 'release', 'acquires', '1'],
                [['3', '·', '1 → 2; release', '2'], 'good']]),
        ],
        links: [link('t1', 'lock', 'acquired'), link('t2', 'lock', 'waits for', { line: 'dashed' })],
        caption: 'acquire() blocks while another thread holds the lock, so read-add-write can no longer be split.',
    },
    recipe: recipe('increment: guard the read-add-write', [
        { loop: '2 times', steps: [
            { do: 'Acquire', how: 'lock.acquire()  · waits while held', key: true },
            { do: 'Read, add, write', how: 'tmp = counter; tmp += 1; counter = tmp' },
            { do: 'Release', how: 'lock.release()' }] },
        { do: 'Return' },
    ], 'Lock, change, unlock: keep the critical section as short as the change.'),
};

// ── 6. Atomic ──
ILL['threads-atomic'] = {
    structure: {
        title: 'An atomic operation: read, add and write as one step',
        layout: 'column', gap: 'lg',
        items: [
            row('op', [box('inc', 'counter.inc()', 'read + add + write, indivisible', 'accent'), { kind: 'value', id: 'counter', label: 'counter', value: 2, tone: 'good' }]),
            run('atomic', 'nothing to split', ['step', 'T1', 'T2', 'counter'], [['1', 'inc()', '·', '1'], ['2', '·', 'inc()', '2'], ['3', 'inc()', '·', '3'], [['4', '·', 'inc()', '4'], 'good']]),
        ],
        caption: 'The hardware does the whole update at once (compare-and-swap), so no thread can step in between. No lock needed.',
    },
    recipe: recipe('increment: one atomic call', [
        { loop: '2 times', steps: [{ do: 'Increment atomically', how: 'counter.inc()', key: true }] },
        { do: 'Return' },
    ], 'One step can\'t be interleaved: make the update a single atomic operation.'),
};

// ── 7. Semaphore ──
ILL['threads-semaphore'] = {
    structure: {
        title: 'A semaphore: a counter of permits',
        layout: 'row', gap: 'lg', align: 'center',
        items: [
            { kind: 'array', id: 'permits', label: 'pool: 2 permits, 2 held', items: [{ id: 'p1', value: 'R1', tone: 'accent' }, { id: 'p2', value: 'R2', tone: 'accent' }], indices: false },
            { kind: 'queue', id: 'waiting', label: 'waiting', items: [{ id: 'r3', value: 'R3', tone: 'warn' }] },
        ],
        links: [link('waiting.r3', 'permits', 'acquire() blocks', { line: 'dashed' })],
        caption: 'acquire() takes a permit or waits when none is left; release() gives one back and wakes a waiter. A mutex is a semaphore of 1.',
    },
    recipe: recipe('handle: borrow a connection', [
        { do: 'Acquire a permit', how: 'pool.acquire()  · waits at 0', key: true },
        { do: 'Use the connection', how: 'rows = query(request); send(rows)' },
        { do: 'Release the permit', how: 'pool.release()  · wakes a waiter' },
        { do: 'Return' },
    ], 'At most N at once: take a permit, use it, give it back.'),
};

// ── 8. Read-write lock ──
const rwRules = run('rules', 'who may enter', ['now held by', 'a reader', 'a writer'], [
    [['no one', 'yes', 'yes'], 'good'], ['readers', 'yes, shares', 'waits'], [['a writer', 'waits', 'waits'], 'warn']]);
const rwRecipe = (title: string, mnemonic: string, loop: boolean, key?: string): Json => recipe(title, [
    { fn: 'reader', steps: loop
        ? [{ loop: '3 times', steps: [{ do: 'Acquire read', how: 'rlock.acquire()', key: !!key }, { do: 'Read', how: 'read_resource()' }, { do: 'Release read', how: 'rlock.release()' }] }, { do: 'Return' }]
        : [{ do: 'Acquire read', how: 'rlock.acquire()  · shares with readers' }, { do: 'Read', how: "value = resource['data']" }, { do: 'Release read', how: 'rlock.release()' }, { do: 'Return' }] },
    { fn: 'writer', steps: [
        { do: 'Acquire write', how: key ?? 'wlock.acquire()  · waits until no one reads or writes', key: !key },
        { do: 'Write', how: loop ? 'write_resource()' : "resource['data'] = 'new'" },
        { do: 'Release write', how: 'wlock.release()' },
        { do: 'Return' }] },
], mnemonic);
ILL['threads-rwlock'] = {
    structure: {
        title: 'A read-write lock: readers share, a writer is alone',
        layout: 'column', gap: 'lg',
        items: [
            row('now', [
                { kind: 'set', id: 'readers', label: 'reading together', items: [{ id: 'r1', value: 'R1', tone: 'accent' }, { id: 'r2', value: 'R2', tone: 'accent' }] },
                box('w', 'W', 'waits until no one reads or writes', 'warn'),
            ], { gap: 'lg' }),
            rwRules,
        ],
        links: [link('w', 'readers', undefined, { line: 'dashed' })],
        caption: 'Reads don\'t conflict, so they run in parallel; a write needs everyone out, readers and writers alike.',
    },
    recipe: rwRecipe('reader / writer: shared reads, exclusive writes', 'Many readers or one writer, never both.', false),
};

// ── 9. Starvation, 10. its fix ──
const mutexRecipe = (title: string, mnemonic: string, key: string): Json => recipe(title, [
    { loop: '3 times', steps: [
        { do: 'Acquire', how: key, key: true },
        { do: 'Use the resource', how: 'use_resource()' },
        { do: 'Release', how: 'lock.release()  · and at once asks again' }] },
], mnemonic);
ILL['threads-starvation-mutex'] = {
    structure: {
        title: 'Starvation on an unfair mutex',
        items: [run('barge', 'T1 lets go and takes it straight back', ['time', 'T1', 'T2'], [
            ['t1', 'holds lock', 'waits'], ['t2', 'releases; acquires again', 'wakes'],
            [['t3', 'holds lock', 'refused, waits'], 'bad'], [['t4', 'releases; acquires again', 'wakes'], 'bad'],
            ['t5', 'done', 'finally gets it']])],
        caption: 'An unfair lock goes to whoever asks while it is free: the running thread beats the one still waking up.',
    },
    recipe: mutexRecipe('worker: an unfair lock', 'The thread already running wins an unfair lock.', 'lock.acquire()  · whoever asks while free'),
};
ILL['threads-starvation-mutex-fair'] = {
    structure: {
        title: 'A ticket lock: served in arrival order',
        items: [run('ticket', 'T2 has waited longer, so it goes next', ['time', 'T1', 'T2'], [
            ['t1', 'holds lock', 'waits (ticket 1)'], ['t2', 'releases; asks (ticket 2)', 'wakes'],
            [['t3', 'waits (T2 first)', 'holds lock'], 'good'], [['t4', 'holds lock', 'releases; asks'], 'good']])],
        caption: 'Each thread takes a ticket when it asks and is served in ticket order: they take turns, and no one starves.',
    },
    recipe: mutexRecipe('worker: a ticket lock', 'Take a ticket, wait for your number.', 'lock.acquire()  · waits for its ticket'),
};
ILL['threads-starvation'] = {
    structure: {
        title: 'Starvation: readers keep a writer out',
        items: [run('starve', 'readers overlap, so the lock is never free', ['time', 'R1', 'R2', 'W'], [
            ['t1', 'reading', '·', 'waits'], ['t2', 'reading', 'reading', 'waits'], ['t3', '·', 'reading', 'waits'],
            ['t4', 'reading', 'reading', 'waits'], [['t5', '·', 'reading', 'still waits'], 'bad']])],
        caption: 'Preferring readers lets a new reader in whenever another is reading, so the writer waits for a gap that never comes.',
    },
    recipe: rwRecipe('reader / writer: prefer readers', 'Prefer readers and a steady stream of them starves the writer.', true, 'wlock.acquire()  · waits until no one reads or writes'),
};
ILL['threads-starvation-fix'] = {
    structure: {
        title: 'Writers first: a waiting writer stops new readers',
        items: [run('fair', 'the writer gets its turn', ['time', 'R1', 'R2', 'W'], [
            ['t1', 'reading', '·', 'waits'], ['t2', 'finishes', 'waits (writer first)', 'waits'],
            [['t3', '·', 'waits', 'writes'], 'good'], ['t4', 'reading', 'reading', 'done']])],
        caption: 'Once a writer waits, new readers queue behind it: the readers inside finish, the writer writes, then reading resumes.',
    },
    recipe: rwRecipe('reader / writer: prefer writers', 'A waiting writer closes the door to new readers.', true),
};
ILL['threads-starvation-fair'] = {
    structure: {
        title: 'Fair: in the order they arrive',
        items: [run('fifo', 'arrivals R1, W1, R2, W2: each waits only for those before it', ['time', 'R1', 'R2', 'W1', 'W2'], [
            ['t1', 'reading', '·', 'waits', '·'], ['t2', 'reading', 'waits (W1 first)', 'waits', 'waits'],
            [['t3', '·', 'waits', 'writes', 'waits'], 'good'], [['t4', 'waits (W2 first)', 'reading', 'done', 'waits (R2 first)'], 'good'],
            [['t5', 'waits', '·', 'done', 'writes'], 'good'], ['t6', 'reading', 'reading', 'done', 'done']])],
        caption: 'Each thread waits only for those that arrived before it: no one is passed over, so no one starves.',
    },
    recipe: rwRecipe('reader / writer: in arrival order', 'First come, first served: readers in a batch between writers.', true),
};

// ── 11. Busy waiting, 12. wait and notify ──
ILL['threads-spin'] = {
    structure: {
        title: 'Busy waiting: the consumer burns its turns checking',
        items: [run('spin', 'C has nothing to do but asks anyway', ['time', 'C (consumer)', 'P (producer)', 'items'], [
            [['t1', 'items? no', '·', '[]'], 'warn'], ['t2', '·', 'work()', '[]'], [['t3', 'items? no', '·', '[]'], 'warn'],
            ['t4', '·', 'work()', '[]'], [['t5', 'items? no', '·', '[]'], 'warn'], ['t6', '·', "append('job')", "['job']"], [['t7', 'pop → job', '·', '[]'], 'good']])],
        caption: 'Every check is a wasted turn of the core the producer needs. The consumer should sleep until there is something to take.',
    },
    recipe: recipe('consumer / producer: poll for work', [
        { fn: 'consumer', steps: [
            { loop: 'not items', steps: [{ do: 'Check again', how: 'pass', trap: true }] },
            { do: 'Take one', how: 'item = items.pop(0)' }, { do: 'Return' }] },
        { fn: 'producer', steps: [
            { loop: 'step in range(3)', steps: [{ do: 'Work', how: 'work()' }] },
            { do: 'Add the job', how: "items.append('job')" }, { do: 'Return' }] },
    ], 'Spinning works but wastes the CPU: waiting should sleep, not poll.'),
};
ILL['threads-condition'] = {
    structure: {
        title: 'Wait and notify: sleep until told, then check again',
        items: [run('cond', 'the consumer sleeps instead of spinning', ['time', 'C (consumer)', 'P (producer)'], [
            ['t1', 'empty → wait()', '·'],
            [['t2', 'asleep, lock free', 'work()'], 'info'], [['t3', 'asleep', 'work()'], 'info'],
            ['t4', 'asleep', 'append; notify()'],
            ['t5', 'woken, wants lock', 'release()'],
            [['t6', 're-acquire; pop', '·'], 'good']])],
        caption: 'wait() releases the lock and sleeps in one step; notify() wakes it, and it takes the lock back before going on.',
    },
    recipe: recipe('consumer / producer: wait and notify', [
        { fn: 'consumer', steps: [
            { do: 'Acquire', how: 'lock.acquire()' },
            { loop: 'not items', steps: [{ do: 'Sleep, letting go of the lock', how: 'ready.wait()', key: true }] },
            { do: 'Take one', how: 'item = items.pop(0)' }, { do: 'Release', how: 'lock.release()' }, { do: 'Return' }] },
        { fn: 'producer', steps: [
            { loop: 'step in range(3)', steps: [{ do: 'Work', how: 'work()' }] },
            { do: 'Acquire, add', how: "lock.acquire(); items.append('job')" },
            { do: 'Wake the consumer', how: 'ready.notify()', key: true },
            { do: 'Release', how: 'lock.release()' }, { do: 'Return' }] },
    ], 'Wait in a while loop, notify after the change, both under the lock.'),
};

// ── 13. Deadlock, 14. its fix ──
const lockOrder = (fixed: boolean): Json => recipe(fixed ? 'task1 / task2: one lock order' : 'task1 / task2: two lock orders', [
    { fn: 'task1', steps: [{ do: 'Acquire a, then b', how: 'a.acquire(); b.acquire()' }, { do: 'Move', how: 'move()' }, { do: 'Release b, then a' }, { do: 'Return' }] },
    { fn: 'task2', steps: [
        fixed ? { do: 'Acquire a, then b', how: 'the same order as task1', key: true } : { do: 'Acquire b, then a', how: 'the opposite order', trap: true },
        { do: 'Move', how: 'move()' }, { do: 'Release in reverse' }, { do: 'Return' }] },
], fixed ? 'Every thread takes the locks in one global order, so no cycle can form.' : 'Two locks in opposite orders can each wait on the other forever.');
ILL['threads-deadlock'] = {
    structure: {
        title: 'Deadlock: each holds what the other waits for',
        layout: 'row', gap: 'lg', align: 'center',
        items: [
            col('left', [box('t1', 'T1', 'holds a, wants b', 'bad'), box('b', '🔒 b', 'held by T2')]),
            col('right', [box('a', '🔒 a', 'held by T1'), box('t2', 'T2', 'holds b, wants a', 'bad')]),
        ],
        links: [
            link('t1', 'a', 'acquired'), link('t1', 'b', 'waits for', { line: 'dashed', tone: 'bad' }),
            link('t2', 'b', 'acquired'), link('t2', 'a', 'waits for', { line: 'dashed', tone: 'bad' }),
        ],
        caption: 'A cycle of waits: T1 → b → T2 → a → T1. No thread can go on, and nothing will ever release.',
    },
    recipe: lockOrder(false),
};
ILL['threads-deadlock-fix'] = {
    structure: {
        title: 'One lock order: whoever gets a first gets both',
        layout: 'row', gap: 'lg', align: 'center',
        items: [
            col('left', [box('t1', 'T1', 'holds a and b', 'good')]),
            col('mid', [box('a', '🔒 a', 'held by T1'), box('b', '🔒 b', 'held by T1')]),
            col('right', [box('t2', 'T2', 'waits for a', 'warn')]),
        ],
        links: [link('t1', 'a', 'acquired'), link('t1', 'b', 'acquired'), link('t2', 'a', 'waits for', { line: 'dashed' })],
        caption: 'Waits point only from a lock taken later to one taken earlier, so they can\'t close a cycle. T2 waits, then runs.',
    },
    recipe: lockOrder(true),
};

// ── 15. Livelock, 16. its fix ──
const politeRecipe = (fixed: boolean): Json => recipe(fixed ? 'polite: back off for a different time' : 'polite: back off and retry', [
    { loop: 'True', steps: [
        { do: 'Take the first lock', how: 'first.acquire()' },
        { do: 'Try the second, without waiting', how: 'got = second.acquire(blocking=False)' },
        { test: 'got?', yes: { do: 'Break: hold both' }, no: { do: 'Back off', how: 'first.release()' } },
        ...(fixed ? [{ do: 'Pause, each its own time', how: 'sleep(pause)', key: true }] : []),
    ] },
    { do: 'Move', how: 'move()' },
    { do: 'Release both', how: 'second.release(); first.release()' },
    { do: 'Return' },
], fixed ? 'Back off for different times, so one thread gets in first.' : 'Backing off in lockstep: both keep moving and neither gets anywhere.');
ILL['threads-livelock'] = {
    structure: {
        title: 'Livelock: busy, polite, and no progress',
        items: [run('live', 'the same dance, again and again', ['round', 'T1', 'T2'], [
            ['1', 'a ✓  b ✗ → let a go', 'b ✓  a ✗ → let b go'],
            ['2', 'a ✓  b ✗ → let a go', 'b ✓  a ✗ → let b go'],
            [['3', 'a ✓  b ✗ → let a go', 'b ✓  a ✗ → let b go'], 'bad']])],
        caption: 'Unlike a deadlock nobody is blocked: both run every round, step aside together, and repeat forever.',
    },
    recipe: politeRecipe(false),
};
ILL['threads-livelock-fix'] = {
    structure: {
        title: 'Different pauses break the symmetry',
        items: [run('fix', 'T1 pauses 1, T2 pauses 3', ['round', 'T1', 'T2'], [
            ['1', 'a ✓ b ✗ → sleep 1', 'b ✓ a ✗ → sleep 3'],
            [['2', 'a ✓ b ✓ → both!', 'asleep'], 'good'],
            ['3', 'move; release', 'wakes; b ✓ a ✓']])],
        caption: 'Randomized or different back-off (as networks do after a collision) lets one thread through first.',
    },
    recipe: politeRecipe(true),
};

// ── 17. Visibility, 18. its fix ──
ILL['threads-visibility'] = {
    structure: {
        title: 'A stale read: the reader never looks at memory again',
        layout: 'column', gap: 'lg', align: 'center',
        items: [
            row('top', [box('writer', 'writer', 'data = 42; ready = True'),
                { kind: 'map', id: 'memory', label: 'memory', header: false, entries: [{ key: 'data', value: 42 }, { key: 'ready', value: 'True', tone: 'accent' }] }], { gap: 'lg' }),
            { kind: 'value', id: 'seen', label: "reader's copy: seen", value: 'False', tone: 'bad' },
        ],
        links: [link('writer', 'memory', 'writes'), link('memory', 'seen', 'read once', { line: 'dashed', tone: 'bad' })],
        caption: 'A plain variable may be kept in a register or a core\'s cache, so the reader loops on its old copy forever.',
    },
    recipe: recipe('writer / reader: a plain flag', [
        { fn: 'writer', steps: [{ do: 'Set the data', how: 'data = 42' }, { do: 'Raise the flag', how: 'ready = True' }, { do: 'Return' }] },
        { fn: 'reader', steps: [
            { do: 'Read the flag once', how: 'seen = ready', trap: true },
            { loop: 'not seen', steps: [{ do: 'Spin on the copy', how: 'pass', trap: true }] },
            { do: 'Use the data', how: 'print(data)' }, { do: 'Return' }] },
    ], 'A flag shared between threads must be read from memory each time.'),
};
ILL['threads-visibility-fix'] = {
    structure: {
        title: 'An atomic flag: every read goes to memory',
        layout: 'column', gap: 'lg', align: 'center',
        items: [
            row('top', [box('writer', 'writer', 'data = 42; ready.set(True)'),
                { kind: 'map', id: 'memory', label: 'memory', header: false, entries: [{ key: 'data', value: 42 }, { key: 'ready', value: 'True', tone: 'accent' }] }], { gap: 'lg' }),
            { kind: 'value', id: 'seen', label: 'reader: seen', value: 'True', tone: 'good' },
        ],
        links: [link('writer', 'memory', 'set()'), link('memory', 'seen', 'get() each time', { tone: 'good' })],
        caption: 'An atomic (or volatile) flag is read from memory on every get(), and its set() also publishes the data written before it.',
    },
    recipe: recipe('writer / reader: an atomic flag', [
        { fn: 'writer', steps: [{ do: 'Set the data', how: 'data = 42' }, { do: 'Publish the flag', how: 'ready.set(True)' }, { do: 'Return' }] },
        { fn: 'reader', steps: [
            { do: 'Read the flag', how: 'seen = ready.get()' },
            { loop: 'not seen', steps: [{ do: 'Read memory again', how: 'seen = ready.get()', key: true }] },
            { do: 'Use the data', how: 'print(data)' }, { do: 'Return' }] },
    ], 'Publish with set(), check with get(): both go through memory.'),
};

// ── 19. Barrier ──
ILL['threads-barrier'] = {
    structure: {
        title: 'A barrier: no one starts phase 2 until all finish phase 1',
        items: [run('phases', 'three workers, one meeting point', ['worker', 'phase 1', 'barrier', 'phase 2'], [
            ['W1', 'load ✓', 'arrived, waits', '·'], ['W2', 'load ✓', 'arrived, waits', '·'],
            [['W3', 'load ✓', 'arrives last: 3 of 3', 'all go'], 'good']])],
        caption: 'wait() counts arrivals; the last one to arrive releases everyone, so phase 2 can rely on every part being loaded.',
    },
    recipe: recipe('worker: two phases, one barrier', [
        { do: 'Phase 1', how: 'load(part)' },
        { do: 'Wait for all', how: 'barrier.wait()  · the 3rd arrival frees all', key: true },
        { do: 'Phase 2', how: 'combine(part)' },
        { do: 'Return' },
    ], 'Everyone finishes the phase, then everyone moves on together.'),
};

// ── 20. Thread-safe LRU ──
ILL['threads-lru'] = {
    structure: {
        title: 'One lock guards the map and the list together',
        layout: 'column', gap: 'lg',
        items: [
            box('lock', '🔒 lock', 'every get and put holds it', 'accent'),
            row('cache', [
                { kind: 'map', id: 'map', label: 'cache.map', header: ['key', 'node'], entries: [{ key: 2, value: '•' }, { key: 1, value: '•' }] },
                { kind: 'list', id: 'list', label: 'cache.list (most recent first)', doubly: true, head: true, tail: true,
                    items: [{ id: 'n2', fields: [{ name: 'key', value: 2 }, { name: 'val', value: 20 }] }, { id: 'n1', fields: [{ name: 'key', value: 1 }, { name: 'val', value: 10 }] }] },
            ], { gap: 'lg' }),
        ],
        links: [
            link('map.2.value', 'list.n2', undefined, { line: 'dashed' }), link('map.1.value', 'list.n1', undefined, { line: 'dashed' }),
            link('lock', 'map', 'guards'), link('lock', 'list', 'guards'),
        ],
        caption: 'Even a get writes (it moves the node to the front), and put changes both structures: one lock keeps them in step.',
    },
    recipe: recipe('get / put: the whole operation under one lock', [
        { fn: 'get', steps: [
            { do: 'Acquire', how: 'lock.acquire()', key: true },
            { do: 'Look up', how: 'node = cache.map.get(key)' },
            { do: 'Mark most recent', how: 'cache.list.move_to_front(node)' },
            { do: 'Release', how: 'lock.release()' },
            { do: 'Return node.value or -1' }] },
        { fn: 'put', steps: [
            { do: 'Acquire', how: 'lock.acquire()', key: true },
            { test: 'full?', yes: { do: 'Evict the least recent', how: 'pop_back(); del map[lru.key]' }, no: { do: 'Keep all' } },
            { do: 'Add at the front', how: 'push_front; map[key] = node' },
            { do: 'Release', how: 'lock.release()' },
            { do: 'Return' }] },
    ], 'A compound structure needs one lock around each whole operation, reads included.'),
};
