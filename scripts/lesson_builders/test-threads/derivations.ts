// The code derivations of the test-threads lesson (docs/code-derivations.md): from a concurrency problem's function to
// the same function in its fix (intent `fix`), so Type along offers "🛠 Fix" on the problem and can walk the change
// step by step, its leap (the idea the fix rests on) folded until the learner asks. Type along types one function at a
// time, so both ends are functions; what a fix adds at module level (a lock, a condition) is said in the steps, and
// the fix's file already has it. Every step with `code` is the whole function after that step; the last is the
// target function itself, so Code it and Let me code end exactly on it (derivations.test.ts checks). A fix that only
// changes the lock (readers first, writers first, fair: the *_lock functions) is an Alternatives group, not a derivation.
import { topLevelFunctions } from '/code-alternatives.js';
import { scenarios } from './scenarios.js';

type Json = Record<string, unknown>;

const step = (id: string, title: string, description: string, rest: Json = {}): Json => ({ id, title, description, ...rest });
/** Where a run (a scenario id) is shown: its scene and step, as build.ts places it. */
function placeOfRun(run: string): { scene: string; step: string } {
    const sc = scenarios().find(x => x.id === run);
    if (!sc) throw new Error(`no run ${run}`);
    return { scene: sc.scene?.id ?? sc.id, step: sc.scene?.step ?? 'run' };
}
const leap = (insight: string, reasoning: string, question: string, verification: string, run: string): Json => ({
    insight, reasoning,
    expertPrompt: `Ask "${question}" and let the learner find it from the run (the Thread Timeline and the shared value's Threading column). Say the idea outright only when they are stuck or ask.`,
    verification, visualization: { focus: 'the Thread Timeline and the Threading column', ...placeOfRun(run) },
});

/** A function of a code file, as Type along and the derivation resolve it: its lines, trailing space trimmed. */
export function functionCode(source: string, name: string): string {
    const fn = topLevelFunctions(source).find(f => f.name === name);
    if (!fn) throw new Error(`no function ${name}`);
    return source.split('\n').slice(fn.from - 1, fn.to).join('\n').replace(/\s+$/, '');
}

const CONSUMER_UNDER_LOCK = `def consumer():
    lock.acquire()
    while not items:      # checks again and again
        pass
    item = items.pop(0)
    lock.release()`;

const READER_GETS_ONCE = `def reader():
    seen = ready.get()      # reads memory every time
    while not seen:
        pass
    print(data)`;

/** The lesson's derivations, each from a problem's function to the same function in its fix. */
export function codeDerivations(): Json[] {
    const src = new Map(scenarios().map(sc => [sc.file.id, sc.file.source]));
    const code = (file: string, fn: string) => functionCode(src.get(file) ?? '', fn);
    const at = (file: string, fn: string) => ({ file, function: fn });
    return [
        {
            id: 'race-to-mutex', title: 'Guard the read-add-write with a mutex', from: at('threads-race', 'increment'), to: at('threads-mutex', 'increment'), intent: 'fix',
            description: 'The increment is three steps, and another thread can run between them, so an update is lost. A lock around the three makes them one critical section: only one thread is inside at a time. It costs a wait when two threads want it at once (contention).',
            steps: [
                step('find-the-section', 'Find the lines that must not be split', 'In the run, where did T2 step in so that T1\'s write was lost? Name the lines that must run with no other thread in between.', {
                    leap: leap('Read, add and write are three steps; another thread can run between the read and the write, so the three must run as one.',
                        'T2 read counter after T1 read it but before T1 wrote it back; both then wrote the same value, and one increment vanished. Any thread between the read and the write can do this.',
                        'Between which two lines did the other thread step in, and why does that lose an update?',
                        'The learner names tmp = counter … counter = tmp as the critical section and says why a thread between them loses an update.', 'lost-update'),
                }),
                step('acquire-release', 'Acquire before the read, release after the write', 'One lock guards the counter (lock = threading.Lock(), made beside it at module level). lock.acquire() just before tmp = counter, lock.release() just after counter = tmp: the critical section and no more, so the other thread waits as little as it can.', { code: code('threads-mutex', 'increment') }),
            ],
        },
        {
            id: 'race-to-atomic', title: 'Make the increment one atomic step', from: at('threads-race', 'increment'), to: at('threads-atomic', 'increment'), intent: 'fix',
            description: 'Instead of a lock, an atomic integer does the read, add and write as one indivisible operation (compare-and-swap in hardware), so there is nothing to interleave. No thread ever waits on a lock; it fits a single value, not a group of changes that must go together.',
            steps: [
                step('one-step', 'Ask for the update as a single operation', 'What if the read, the add and the write could not be pulled apart at all?', {
                    leap: leap('If the whole update is one indivisible operation, no thread can run in the middle of it, so no lock is needed.',
                        'The race needs a moment between the read and the write. An atomic increment (the hardware\'s compare-and-swap) has no such moment: other threads see the value before or after, never halfway.',
                        'Could a single machine operation do the read, the add and the write?',
                        'The learner explains why an atomic increment cannot lose an update, and when a lock is still needed (several values changed together).', 'lost-update'),
                }),
                step('increment-call', 'Replace the three lines with one call', 'The counter becomes an atomic integer from the atomics package (import atomics; counter = atomics.atomic(width=8, atype=atomics.INT)) at module level: Python has no atomic type of its own, and this one is lock-free. In the loop, counter.inc() replaces tmp = counter; tmp = tmp + 1; counter = tmp, and the global goes: the call changes the object, it does not rebind the name.', { code: code('threads-atomic', 'increment') }),
            ],
        },
        {
            id: 'spin-to-wait', title: 'Sleep until notified instead of spinning', from: at('threads-spin', 'consumer'), to: at('threads-condition', 'consumer'), intent: 'fix',
            description: 'The consumer polls an empty list, burning turns of the core the producer needs. A condition variable lets it sleep until the producer says there is work: wait() releases the lock while asleep and takes it back on waking. The check stays in a while loop, since a wakeup is a hint to look again, not a promise.',
            steps: [
                step('sleep-not-poll', 'Wait for a signal, not a state', 'The consumer has nothing to do until the producer appends. Who knows when that happens?', {
                    leap: leap('Only the producer knows when there is work, so the consumer should sleep and the producer should wake it.',
                        'Polling spends the CPU asking a question whose answer only changes when the producer acts. A condition turns that into a signal: wait() sleeps, notify() is sent at the moment of the change.',
                        'Who knows when items stops being empty, and how could they tell the consumer?',
                        'The learner explains why the consumer still checks in a while loop after waking.', 'spinning'),
                }),
                step('under-the-lock', 'Check the list under the lock', 'A lock and a condition on it (lock = threading.Lock(); ready = threading.Condition(lock)) are made at module level. The consumer takes the lock before it looks at items and lets it go after the pop.', { code: CONSUMER_UNDER_LOCK }),
                step('wait', 'Sleep in the loop instead of passing', 'ready.wait() replaces pass: it lets go of the lock while asleep and takes it back when notified, then the loop checks again.', { code: code('threads-condition', 'consumer') }),
            ],
        },
        {
            id: 'spin-to-notify', title: 'Notify the consumer when there is work', from: at('threads-spin', 'producer'), to: at('threads-condition', 'producer'), intent: 'fix',
            description: 'The other half of wait and notify: the producer appends under the same lock and notifies, so a sleeping consumer wakes at the moment there is something to take.',
            steps: [
                step('notify-after', 'Signal at the change', 'When does the consumer need to hear about the job?', {
                    leap: leap('Notify right after the change, under the lock, so the woken consumer is sure to find it.',
                        'A notify before the append would wake the consumer to an empty list; outside the lock, the change and the signal could be split by another thread.',
                        'Why notify after the append, and while still holding the lock?',
                        'The learner explains the order: acquire, append, notify, release.', 'condition'),
                }),
                step('append-notify', 'Append and notify under the lock', "lock.acquire(); items.append('job'); ready.notify(); lock.release().", { code: code('threads-condition', 'producer') }),
            ],
        },
        {
            id: 'deadlock-to-lock-order', title: 'Take the locks in one order', from: at('threads-deadlock', 'task2'), to: at('threads-deadlock-fix', 'task2'), intent: 'fix',
            description: 'task1 takes a then b; task2 takes b then a. Each can hold one and wait forever for the other. Taking every lock in one global order (a before b, everywhere) makes a cycle of waits impossible.',
            steps: [
                step('see-the-cycle', 'Find the cycle of waits', 'In the Resource Allocation Graph, follow the arrows from T1: what does it wait for, who holds that, and what does that one wait for?', {
                    leap: leap('A deadlock is a cycle of threads each waiting for a lock the next one holds; one global lock order makes such a cycle impossible.',
                        'If every thread takes a before b, a thread holding b already holds a, so nobody can hold b while waiting for a. Waits only point from later locks to earlier ones and can never close a loop.',
                        'If both tasks took a first, could T2 ever hold b while waiting for a?',
                        'The learner names the cycle (T1 holds a, waits for b; T2 holds b, waits for a) and says why one order breaks it.', 'deadlock'),
                }),
                step('same-order', 'Make task2 take a, then b', 'Swap task2\'s acquires to a.acquire(); b.acquire(), and release in the reverse order, as task1 does.', { code: code('threads-deadlock-fix', 'task2') }),
            ],
        },
        {
            id: 'livelock-to-backoff', title: 'Back off for different times', from: at('threads-livelock', 'polite'), to: at('threads-livelock-fix', 'polite'), intent: 'fix',
            description: 'Both threads take their first lock, fail to get the second, let go, and retry at the same moment, forever. Pausing after backing off, each for a different time, breaks the symmetry so one gets both locks first.',
            steps: [
                step('break-symmetry', 'See why politeness repeats', 'Both threads run every round and both step aside. What keeps them meeting in the same place?', {
                    leap: leap('The threads retry in lockstep; making them wait different times breaks the symmetry so one goes through first.',
                        'Livelock is a symmetric dance: identical threads with identical timing keep colliding. Different (or random) pauses, as networks use after a collision, let one thread take both locks while the other sleeps.',
                        'What would happen if one of them waited a little longer before trying again?',
                        'The learner explains why identical retries never end and why different pauses fix it.', 'livelock'),
                }),
                step('sleep-pause', 'Pause after backing off, each its own time', 'Give polite a pause parameter and sleep(pause) after first.release(); the two threads start with different pauses.', { code: code('threads-livelock-fix', 'polite') }),
            ],
        },
        {
            id: 'visibility-to-get', title: 'Read the flag from memory every time', from: at('threads-visibility', 'reader'), to: at('threads-visibility-fix', 'reader'), intent: 'fix',
            description: 'The reader reads ready once and spins on its own copy (a register, or a core\'s cache), so it never sees the writer set it. With an atomic flag (ready = AtomicBool(False) at module level), every get() reads memory.',
            steps: [
                step('stale-copy', 'See where the reader looks', 'The writer set ready = True. Where does the reader\'s loop read it from?', {
                    leap: leap('A plain shared variable may be read once and kept in a register or cache; a flag shared between threads must go through memory on every read.',
                        'Nothing tells the compiler or the core that another thread changes ready, so it may keep the first value it read. An atomic (or volatile) variable forbids that, and orders the writes before it.',
                        'Does the reader\'s loop ever read ready again?',
                        'The learner explains why the reader never sees True, and why an atomic flag fixes it.', 'visibility'),
                }),
                step('get-once', 'Read the atomic flag', 'seen = ready.get(): the read goes to memory.', { code: READER_GETS_ONCE }),
                step('get-each-time', 'Read it again on every check', 'Inside the loop, seen = ready.get() instead of pass, so each check sees the writer\'s set.', { code: code('threads-visibility-fix', 'reader') }),
            ],
        },
        {
            id: 'visibility-to-set', title: 'Publish the flag with set()', from: at('threads-visibility', 'writer'), to: at('threads-visibility-fix', 'writer'), intent: 'fix',
            description: 'The writer\'s half: setting the atomic flag with set() makes it visible to every thread, and publishes the data written before it.',
            steps: [
                step('publish', 'Publish, don\'t just assign', 'What must the writer do so the reader is sure to see both ready and data?', {
                    leap: leap('An atomic set() makes the flag visible to all threads, and everything written before it (data = 42) visible with it.',
                        'A plain assignment can sit in a cache or be reordered; an atomic store is a release: other threads that see the flag also see the writes before it.',
                        'If the reader sees ready = True, is it sure to see data = 42?',
                        'The learner explains why the flag is set after the data, with set().', 'visibility-fix'),
                }),
                step('set', 'Set the flag with set()', 'ready.set(True) replaces ready = True, after data = 42.', { code: code('threads-visibility-fix', 'writer') }),
            ],
        },
    ];
}
