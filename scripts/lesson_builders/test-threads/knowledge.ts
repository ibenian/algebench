// The lesson's Knowledge Graph: one concept per name the runs list in `concepts` (scenarios.ts), with where each is
// taught (the steps whose run lists it) and how the concepts relate. Ids shared with other lessons (cs.mutex,
// sysd.race-condition, sysd.atomic-operation, dsa.lru-cache) keep those lessons' labels, so the global graph merges them.
import type { Scenario } from './scenarios.js';

type Json = Record<string, unknown>;
/** `more`: extra markdown for the glossary only, after the definition (the Knowledge Graph shows the definition). */
interface Concept { id: string; label: string; category: string; definition: string; more?: string }

/** The barrier's glossary entry, after its definition: the kinds, and one that needs no count. */
const BARRIER_MORE = [
    '**Kinds**',
    '',
    '- **Cyclic**: N threads meet, all go on, and it resets for the next round. Python `threading.Barrier(n)`, Java `CyclicBarrier`, C++ `std::barrier`.',
    '- **Latch**: a count goes down to 0 and it opens for good (one-shot). Java `CountDownLatch`, C++ `std::latch`.',
    '- **Phaser**: threads may join and leave between rounds. Java `Phaser`.',
    '- **Tree / tournament**: for very many threads, meeting in log N steps instead of on one counter.',
    '- A **memory barrier** (fence) is something else: it orders memory reads and writes, and no thread waits for another.',
    '',
    'A barrier holds only the threads that call `wait()`, but it must know when everyone is in: it cannot tell a thread',
    'not here yet from one that is not coming. So it is given a count, or threads register. A barrier for every',
    'running thread that uses it, with no count: each thread joins as it starts and leaves as it ends (even on an',
    'error), and it opens when everyone now in has arrived.',
    '',
    '```python',
    'import threading',
    'from contextlib import contextmanager',
    '',
    'class TeamBarrier:',
    '    def __init__(self):',
    '        self.cond = threading.Condition()',
    '        self.members, self.arrived, self.phase = set(), set(), 0',
    '',
    '    @contextmanager',
    '    def member(self):',
    '        me = threading.current_thread()',
    '        with self.cond:',
    '            self.members.add(me)',
    '        try:',
    '            yield self',
    '        finally:                      # done or crashed: no one waits for it',
    '            with self.cond:',
    '                self.members.discard(me)',
    '                self.arrived.discard(me)',
    '                self._open_if_all_in()',
    '',
    '    def wait(self):',
    '        with self.cond:',
    '            phase = self.phase',
    '            self.arrived.add(threading.current_thread())',
    '            self._open_if_all_in()',
    '            while phase == self.phase:',
    '                self.cond.wait()',
    '',
    '    def _open_if_all_in(self):',
    '        if self.members and self.arrived >= self.members:',
    '            self.arrived.clear()',
    '            self.phase += 1',
    '            self.cond.notify_all()',
    '',
    'barrier = TeamBarrier()',
    '',
    'def worker(parts):',
    '    with barrier.member():          # join before the first wait',
    '        for p in parts:',
    '            load(p)',
    '            barrier.wait()          # waits for whoever is in',
    '            combine(p)',
    '```',
    '',
    'A thread must join before the others reach `wait()`, or it is not waited for.',
].join('\n');

/** Each concept name the runs use, as a node. */
export const CONCEPTS: Record<string, Concept> = {
    'thread lifecycle': { id: 'cs.thread-lifecycle', label: 'Thread Lifecycle', category: 'concept',
        definition: 'The states a thread moves through: new, runnable, running, blocked or waiting, and done.' },
    'join': { id: 'cs.thread-join', label: 'Join', category: 'technique',
        definition: 'Waiting until another thread has finished.' },
    'context switching': { id: 'cs.context-switch', label: 'Context Switch', category: 'concept',
        definition: 'The scheduler stops one thread and runs another on the same core, saving and restoring each one\'s place.' },
    'concurrency': { id: 'cs.concurrency', label: 'Concurrency', category: 'concept',
        definition: 'Several threads in progress over the same period, taking turns or running at once.' },
    'parallelism': { id: 'cs.parallelism', label: 'Parallelism', category: 'concept',
        definition: 'Threads running at the same instant, on different cores.' },
    'race condition': { id: 'sysd.race-condition', label: 'Race Condition (Read, Decide, Write)', category: 'problem',
        definition: 'The result depends on how the threads\' steps interleave: a switch between a read and the write built on it breaks the program.' },
    'lost update': { id: 'cs.lost-update', label: 'Lost Update', category: 'problem',
        definition: 'Two threads read the same value and both write back their own result: one write overwrites the other.' },
    'critical section': { id: 'cs.critical-section', label: 'Critical Section', category: 'concept',
        definition: 'Code that touches shared state and must run in one thread at a time.' },
    'mutex': { id: 'cs.mutex', label: 'Lock (Mutex)', category: 'concept',
        definition: 'A lock one thread holds at a time: the others block until it is released.' },
    'contention': { id: 'cs.lock-contention', label: 'Lock Contention', category: 'analysis',
        definition: 'Threads waiting for a lock another thread holds: the cost of making them take turns.' },
    'atomic operations': { id: 'sysd.atomic-operation', label: 'Atomic Operation', category: 'invariant',
        definition: 'An operation no other thread can see half done: its read and write happen as one step.' },
    'semaphore': { id: 'cs.semaphore', label: 'Semaphore', category: 'concept',
        definition: 'A counter of permits: a thread takes one to go on and blocks while none are left.' },
    'blocking': { id: 'cs.blocking', label: 'Blocking', category: 'concept',
        definition: 'A thread stops running until something it waits for happens, using no CPU meanwhile.' },
    'read-write locks': { id: 'cs.read-write-lock', label: 'Read-Write Lock', category: 'concept',
        definition: 'Many readers may hold it together; a writer holds it alone.' },
    'starvation': { id: 'cs.starvation', label: 'Starvation', category: 'problem',
        definition: 'A thread that is ready is passed over again and again, and never gets its turn.' },
    'fairness': { id: 'cs.fairness', label: 'Fairness', category: 'invariant',
        definition: 'Threads are served in the order they asked, so none waits without bound.' },
    'busy waiting': { id: 'cs.busy-waiting', label: 'Busy Waiting', category: 'problem',
        definition: 'A thread checks a condition over and over, burning CPU turns until it holds.' },
    'condition variables': { id: 'cs.condition-variable', label: 'Condition Variable', category: 'concept',
        definition: 'Lets a thread release a lock and sleep until another thread notifies it that a condition may hold.' },
    'wait/notify': { id: 'cs.wait-notify', label: 'Wait and Notify', category: 'technique',
        definition: 'One thread waits on a condition; another changes the state and notifies it to check again.' },
    'deadlock': { id: 'cs.deadlock', label: 'Deadlock', category: 'problem',
        definition: 'Threads each hold a lock another needs and wait for each other forever: a cycle of waits.' },
    'lock ordering': { id: 'cs.lock-ordering', label: 'Lock Ordering', category: 'technique',
        definition: 'Every thread takes the locks in one global order, so no cycle of waits can form.' },
    'livelock': { id: 'cs.livelock', label: 'Livelock', category: 'problem',
        definition: 'Threads keep reacting to each other and stay busy, but none makes progress.' },
    'backoff': { id: 'cs.backoff', label: 'Backoff', category: 'technique',
        definition: 'After a failed try a thread waits before trying again, for a different (often random) time.' },
    'memory visibility': { id: 'cs.memory-visibility', label: 'Memory Visibility', category: 'problem',
        definition: 'A write one thread makes may not be seen by another, which reads a stale copy.' },
    'happens-before': { id: 'cs.happens-before', label: 'Happens-Before', category: 'invariant',
        definition: 'An ordering the memory model guarantees: what a thread did before an atomic write is seen by a thread that reads that write.' },
    'barriers': { id: 'cs.barrier', label: 'Barrier', category: 'concept',
        definition: 'A meeting point: each thread waits there until all have arrived, then all go on.', more: BARRIER_MORE },
    'protected data structures': { id: 'dsa.lru-cache', label: 'LRU Cache', category: 'problem',
        definition: 'A cache that evicts the least recently used entry: a map plus a recency list, kept consistent under one lock when threads share it.' },
};

const id = (name: string) => CONCEPTS[name]!.id;

/** The glossary key a concept is defined under: its name, unless the name is not a term a reader would hover. */
const KEY: Record<string, string> = { 'protected data structures': 'LRU cache', 'barriers': 'barrier', 'read-write locks': 'read-write lock',
    'atomic operations': 'atomic operation', 'condition variables': 'condition variable', 'context switching': 'context switch', 'contention': 'lock contention' };
const keyOf = (name: string) => KEY[name] ?? name;
/** Other spellings the lesson's text uses, matched to the term (none so common it would mark unrelated text: not
 *  "lock", which a read-write lock is too). */
const ALIASES: Record<string, string[]> = {
    'thread lifecycle': ['thread states', 'lifecycle'], 'join': ['joins', 'joined'], 'context switching': ['context switches', 'context switching'],
    'concurrency': ['concurrent', 'concurrently'], 'parallelism': ['parallel', 'in parallel'], 'race condition': ['race conditions', 'data race'],
    'lost update': ['lost updates'], 'critical section': ['critical sections'], 'mutex': ['mutexes'],
    'contention': ['contended'], 'atomic operations': ['atomic', 'atomics', 'atomic operations'], 'semaphore': ['semaphores'],
    'blocking': ['blocked thread'], 'read-write locks': ['read-write locks', 'rw lock', 'read lock', 'write lock'],
    'starvation': ['starves', 'starve', 'starving'], 'fairness': ['fair lock'], 'busy waiting': ['busy wait', 'spinning'],
    'condition variables': ['condition variables'], 'wait/notify': ['wait and notify', 'notify', 'notified'],
    'deadlock': ['deadlocks', 'deadlocked'], 'lock ordering': ['lock order', 'one lock order'], 'livelock': ['livelocks'],
    'backoff': ['back off', 'backing off', 'backs off'], 'memory visibility': ['stale copy'],
    'happens-before': ['happens before'], 'barriers': ['barriers'], 'protected data structures': ['LRU', 'least recently used'],
};
/** Terms the lesson uses that are not concepts of the graph (not "thread": the lesson names one in nearly every line). */
const EXTRA_TERMS: Record<string, { term?: string; aliases: string[]; markdown: string }> = {
    'core': { aliases: ['cores', 'CPU core'], markdown: 'A processor unit that runs one thread at a time. With one core threads take turns; with two, two run at once.' },
    'ticket lock': { aliases: ['ticket locks'], markdown: 'A fair lock: each thread takes a numbered ticket when it asks and is served in ticket order.' },
    'Resource Allocation Graph': { aliases: ['RAG', 'resource allocation graph'], markdown: 'A graph of threads and locks: an edge from a lock to a thread means the thread holds it, from a thread to a lock that it waits for it. A cycle means deadlock.' },
    'volatile': { aliases: ['volatile flag'], markdown: 'A variable every read and write of which goes to memory, so no thread works on a stale copy (Java\'s `volatile`; an atomic in other languages).' },
};
/** How the concepts relate: "source <type> target". */
const RELATIONS: [string, string, string, string][] = [
    ['thread lifecycle', 'join', 'related-to', 'Join waits for a thread to reach done.'],
    ['context switching', 'concurrency', 'part-of', 'On one core, concurrency is threads taking turns.'],
    ['parallelism', 'concurrency', 'specializes', 'Concurrency where the threads run at the same instant.'],
    ['concurrency', 'race condition', 'related-to', 'Interleaved steps on shared state can race.'],
    ['lost update', 'race condition', 'specializes', 'The classic race: read, add, write.'],
    ['critical section', 'race condition', 'solves', 'Run in one thread at a time, its steps cannot interleave.'],
    ['mutex', 'critical section', 'maintains', 'Only the thread holding it is inside.'],
    ['mutex', 'race condition', 'solves', 'The read and the write happen under one lock.'],
    ['atomic operations', 'race condition', 'solves', 'Nothing can come between the read and the write when they are one step.'],
    ['mutex', 'contention', 'measured-by', 'Threads waiting for the lock pay for the safety.'],
    ['mutex', 'blocking', 'uses', 'A thread that cannot take the lock blocks.'],
    ['semaphore', 'mutex', 'related-to', 'A mutex is a semaphore with one permit.'],
    ['semaphore', 'blocking', 'uses', 'With no permit left, a thread blocks.'],
    ['read-write locks', 'mutex', 'specializes', 'A lock that lets readers share.'],
    ['starvation', 'fairness', 'related-to', 'A fair lock serves threads in order, so none starves.'],
    ['fairness', 'starvation', 'solves', 'No thread waits without bound.'],
    ['starvation', 'read-write locks', 'related-to', 'Readers can keep a writer out.'],
    ['starvation', 'mutex', 'related-to', 'An unfair mutex lets the thread that releases it win it back.'],
    ['condition variables', 'busy waiting', 'solves', 'The thread sleeps until notified instead of checking.'],
    ['wait/notify', 'condition variables', 'uses', 'Wait and notify are a condition variable\'s operations.'],
    ['condition variables', 'mutex', 'uses', 'Waiting releases the lock and takes it again on waking.'],
    ['deadlock', 'mutex', 'related-to', 'Two locks taken in opposite orders.'],
    ['lock ordering', 'deadlock', 'solves', 'One order means no cycle of waits.'],
    ['livelock', 'deadlock', 'related-to', 'Like deadlock no progress is made, but the threads keep running.'],
    ['backoff', 'livelock', 'solves', 'Different waits break the lockstep.'],
    ['happens-before', 'memory visibility', 'solves', 'An atomic write publishes what came before it.'],
    ['atomic operations', 'memory visibility', 'solves', 'An atomic (volatile) read always reads memory.'],
    ['barriers', 'blocking', 'uses', 'Threads block at the barrier until all arrive.'],
    ['protected data structures', 'mutex', 'uses', 'One lock guards the map and the list together.'],
    ['protected data structures', 'critical section', 'uses', 'Each get or put is one critical section.'],
];

/** The Knowledge Graph block: refs to each step whose run lists the concept (or, for a concept only the scene lists,
 *  the scene). */
export function knowledgeGraph(groups: Scenario[][]): Json {
    const refs = new Map<string, Json[]>();
    const add = (name: string, ref: Json) => {
        if (!CONCEPTS[name]) throw new Error(`concept "${name}" has no Knowledge Graph entry (knowledge.ts)`);
        const list = refs.get(name) ?? [];
        if (!list.some(r => r.scene === ref.scene && r.step === ref.step)) list.push(ref);
        refs.set(name, list);
    };
    groups.forEach((g, k) => {
        // Step j is the run itself (a scene's base view, before its first step, shows nothing yet).
        g.forEach((sc, j) => sc.concepts.forEach(c => add(c, { scene: k, step: j, label: sc.title })));
        for (const c of g[0]!.scene?.concepts ?? []) if (!refs.get(c)?.some(r => r.scene === k)) add(c, { scene: k, label: g[0]!.scene!.title });
    });
    return {
        mainConcept: id('concurrency'),
        // A concept's definition lives in the glossary it links to (glossary()), so the two never drift.
        concepts: Object.entries(CONCEPTS).filter(([name]) => refs.has(name))
            .map(([name, { definition: _, more: __, ...c }]) => ({ ...c, glossary: keyOf(name), refs: refs.get(name) })),
        relations: RELATIONS.map(([s, t, type, description]) => ({ source: id(s), target: id(t), type, description })),
    };
}

/** The lesson's glossary: each concept under its key (the graph's definition, its aliases), then the other terms. */
export function glossary(): Record<string, Json> {
    const out: Record<string, Json> = {};
    for (const [name, c] of Object.entries(CONCEPTS)) {
        const key = keyOf(name);
        out[key] = { ...(c.label.toLowerCase() !== key.toLowerCase() ? { term: c.label } : {}),
            aliases: (ALIASES[name] ?? []).filter(a => a.toLowerCase() !== key.toLowerCase()), markdown: c.more ? `${c.definition}\n\n${c.more}` : c.definition };
    }
    for (const [key, e] of Object.entries(EXTRA_TERMS)) out[key] = { ...e };
    return out;
}
