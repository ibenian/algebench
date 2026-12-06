import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isThreadTrace, threadTrace, localFrame, threadLine, runningAt, stateChanges, segments, isParallel, describeFrame, describeThread, describeSync, threadIds,
    syncRelations, guardRelations, protectedNames, columnsRead } from '/thread-trace.js';
import { execTree } from '/exec-tree.js';

type Row = Record<string, unknown>;

test('a trace is a thread trace only with a thread column naming two or more threads', () => {
    assert.equal(isThreadTrace([{ line: 1 }, { line: 2 }]), false);
    assert.equal(isThreadTrace([{ line: 1, thread: 'A' }, { line: 2, thread: 'A' }]), false);
    assert.equal(isThreadTrace([{ line: 1, thread: 'A' }, { line: 2, thread: 'B' }]), true);
    // A thread named only in the snapshot (not started yet) counts too.
    assert.equal(isThreadTrace([{ line: 1, thread: 'main', threads: { main: { state: 'running' }, W: { state: 'new' } } }]), true);
    assert.equal(isThreadTrace(undefined), false);
    assert.deepEqual(threadIds([{ thread: 'B' }, { thread: 'A', parallel: [{ thread: 'C', line: 1 }] }]), ['B', 'A', 'C']);
});

// Two threads on one core, no snapshot: states are derived from when each steps.
const BARE: Row[] = [{ thread: 'A', line: 2 }, { thread: 'A', line: 3 }, { thread: 'B', line: 2 }, { thread: 'A', line: 4 }, { thread: 'B', line: 3 }];

test('without a snapshot, a thread runs while it steps, is ready between, new before and done after', () => {
    const t = threadTrace(BARE);
    assert.deepEqual(t.ids, ['A', 'B']);
    assert.deepEqual(t.states.map(s => `${s.A!.state}/${s.B!.state}`), ['running/new', 'running/new', 'runnable/running', 'running/runnable', 'done/running']);
    assert.deepEqual([...t.switches], [2, 3, 4]);
    assert.deepEqual(runningAt(t, 2), ['B']);
    assert.equal(isParallel(t), false);
});

test('each thread has its own frames, mapped to the run\'s, and its own place in the code', () => {
    const t = threadTrace(BARE);
    assert.deepEqual(t.own.get('A'), { frames: [{ line: 2 }, { line: 3 }, { line: 4 }], global: [0, 1, 3] });
    assert.deepEqual([0, 1, 2, 3, 4].map(f => localFrame(t, 'B', f)), [-1, -1, 0, 0, 1]);
    // A waits at line 3 while B runs: its place is kept, not lost to the switch.
    assert.deepEqual(threadLine(t, 'A', 2), { line: 3, file: undefined });
    assert.equal(threadLine(t, 'B', 0), null, 'not started: nowhere');
    assert.equal(threadLine(t, 'A', 4), null, 'done: nowhere');
});

test('a context switch says who stopped, who started and why', () => {
    const rows: Row[] = [
        { thread: 'T1', line: 5, threads: { T1: { state: 'running' }, T2: { state: 'runnable' } }, sync: { lock: { kind: 'mutex', owner: 'T1', waiters: [] } } },
        { thread: 'T2', line: 5, threads: { T1: { state: 'runnable', reason: 'time slice over' }, T2: { state: 'blocked', on: 'lock', reason: 'lock is held by T1' } },
            event: { kind: 'block', thread: 'T2', object: 'lock', text: 'T2 blocks: lock is held by T1' }, sync: { lock: { kind: 'mutex', owner: 'T1', waiters: ['T2'] } } },
        { thread: 'T1', line: 6, threads: { T1: { state: 'running' }, T2: { state: 'blocked', on: 'lock', reason: 'lock is held by T1' } }, sync: { lock: { kind: 'mutex', owner: 'T1', waiters: ['T2'] } } },
    ];
    const t = threadTrace(rows);
    assert.deepEqual(stateChanges(t, 1), [{ thread: 'T1', from: 'running', to: 'runnable', reason: 'time slice over' }, { thread: 'T2', from: 'runnable', to: 'blocked', reason: 'lock is held by T1' }]);
    // The block event tells T2's change: it is not said twice.
    assert.equal(describeFrame(t, 1), '⇄ T1 → T2 (T1 ready: time slice over) · T2 blocks: lock is held by T1');
    assert.equal(describeFrame(t, 2), '⇄ T2 → T1 (T2 blocked: lock is held by T1)');
    assert.equal(describeThread(t, 'T2', 2), 'blocked on lock (held by T1) · line 5');
    assert.equal(describeSync(t, t.sync[2]!.lock!), 'held by T1 · T2 waiting');
    assert.deepEqual(segments(t, 'T2').map(s => [s.from, s.to, s.state]), [[0, 0, 'runnable'], [1, 2, 'blocked']]);
});

test('a snapshot that leaves a thread out keeps it as it was', () => {
    const t = threadTrace([
        { thread: 'A', line: 1, threads: { A: { state: 'running' }, B: { state: 'waiting', on: 'cv' } } },
        { thread: 'A', line: 2, threads: { A: { state: 'running' } } },
    ]);
    assert.equal(t.states[1]!.B!.state, 'waiting');
    assert.equal(t.states[1]!.B!.on, 'cv');
});

test('threads stepping in the same frame run in parallel; that is no context switch', () => {
    const t = threadTrace([
        { thread: 'A', line: 2, parallel: [{ thread: 'B', line: 2 }] },
        { thread: 'A', line: 3, parallel: [{ thread: 'B', line: 3 }] },
    ]);
    assert.deepEqual(t.states.map(s => runningAtIds(s)), ['A,B', 'A,B']);
    assert.equal(t.switches.size, 0);
    assert.equal(isParallel(t), true);
    assert.deepEqual(t.own.get('B')!.frames, [{ line: 2 }, { line: 3 }]);
});
const runningAtIds = (s: Record<string, { state: string }>) => Object.keys(s).filter(k => s[k]!.state === 'running').join(',');

test('each thread\'s tree is the execution tree of its own frames: a switch never replaces it', () => {
    const SRC = 'def work():\n    for i in range(2):\n        x = i\n    return x';
    const t = threadTrace([{ thread: 'A', line: 2 }, { thread: 'A', line: 3 }, { thread: 'B', line: 2 }, { thread: 'A', line: 2 }, { thread: 'A', line: 3 }, { thread: 'B', line: 3 }]);
    const own = t.own.get('A')!;
    const tree = execTree(SRC, own.frames, localFrame(t, 'A', 5));
    assert.equal(tree.nodes[0]!.label, 'work()');
    assert.equal(tree.nodes[1]!.iterations, 2, 'A\'s loop counts A\'s iterations only');
    const b = execTree(SRC, t.own.get('B')!.frames, localFrame(t, 'B', 5));
    assert.equal(b.nodes[1]!.iterations, 1);
});

test('an event of no thread (a deadlock) and a frame where none steps', () => {
    const t = threadTrace([
        { thread: 'T1', line: 6, threads: { T1: { state: 'blocked', on: 'b' }, T2: { state: 'blocked', on: 'a' } } },
        { line: 0, threads: { T1: { state: 'blocked', on: 'b' }, T2: { state: 'blocked', on: 'a' } }, event: [{ kind: 'deadlock', text: 'Deadlock.' }] },
    ]);
    assert.deepEqual(t.steps[1], []);
    assert.equal(t.switches.has(1), false);
    assert.equal(describeFrame(t, 1), 'Deadlock.');
    assert.deepEqual(threadLine(t, 'T1', 1), { line: 6, file: undefined }, 'a blocked thread stays where it blocked');
});

test('names and colours come from the snapshot when given, else the id and a palette colour', () => {
    const t = threadTrace([{ thread: 'a', line: 1, threads: { a: { state: 'running', name: 'Producer', color: '#123456' }, b: { state: 'runnable' } } }, { thread: 'b', line: 1 }]);
    assert.equal(t.name('a'), 'Producer');
    assert.equal(t.color('a'), '#123456');
    assert.equal(t.name('b'), 'b');
    assert.match(t.color('b'), /^#[0-9a-f]{6}$/);
});

// A lock guarding counter and the map object; a semaphore; a join.
const GUARDED: Row[] = [
    { thread: 'T1', line: 3, threads: { T1: { state: 'running' }, T2: { state: 'runnable' }, M: { state: 'waiting', on: 'T1' } },
        sync: { lock: { kind: 'mutex', owner: null, waiters: [], protects: ['counter', 'cache-map'] } } },
    { thread: 'T1', line: 4, threads: { T1: { state: 'running' }, T2: { state: 'runnable' }, M: { state: 'waiting', on: 'T1' } },
        sync: { lock: { kind: 'mutex', owner: 'T1', waiters: [], protects: ['counter', 'cache-map'] }, pool: { kind: 'semaphore', count: 0, size: 1, holders: ['T1'], waiters: [] } } },
    { thread: 'T2', line: 4, threads: { T1: { state: 'runnable' }, T2: { state: 'blocked', on: 'lock' }, M: { state: 'waiting', on: 'T1' } },
        sync: { lock: { kind: 'mutex', owner: 'T1', waiters: ['T2'], protects: ['counter', 'cache-map'] } } },
    { thread: 'T2', line: 4, threads: { T1: { state: 'done' }, T2: { state: 'running' }, M: { state: 'runnable' } },
        sync: { lock: { kind: 'mutex', owner: 'T2', waiters: [], protects: ['counter', 'cache-map'] } } },
];

test('sync relations: who has acquired what, who waits for what (a join waits for a thread)', () => {
    const t = threadTrace(GUARDED);
    const said = (f: number) => syncRelations(t, f).map(r => `${r.thread} ${r.rel} ${r.sync}${r.mode ? ` (${r.mode})` : ''}`);
    assert.deepEqual(said(0), ['M waiting T1']);
    assert.deepEqual(said(1), ['T1 acquired lock', 'T1 acquired pool (permit)', 'M waiting T1']);
    // Switched out, T1 still owns the lock: a context switch is no change of owner.
    assert.deepEqual(said(2), ['T1 acquired lock', 'T2 waiting lock', 'M waiting T1']);
    assert.equal(syncRelations(t, 2).find(r => r.sync === 'T1')!.kind, 'thread');
    assert.deepEqual(said(3), ['T2 acquired lock']);
});

test('what a lock protects shows its relations, at any frame, seeking either way', () => {
    const t = threadTrace(GUARDED);
    const on = (f: number, ref: string) => guardRelations(t, f, [ref]).map(r => `${r.thread} ${r.rel}`);
    assert.deepEqual(on(2, 'counter'), ['T1 acquired', 'T2 waiting']);
    assert.deepEqual(on(2, 'cache-map'), ['T1 acquired', 'T2 waiting']);
    assert.deepEqual(on(3, 'counter'), ['T2 acquired'], 'the waiting thread now holds it');
    assert.deepEqual(on(1, 'counter'), ['T1 acquired'], 'back again: rebuilt from the frame alone');
    assert.deepEqual(on(2, 'tmp'), [], 'not protected: nothing');
    assert.deepEqual(on(0, 'counter'), [], 'protected, but free: nothing to show');
    assert.deepEqual([...protectedNames(t)], ['counter', 'cache-map']);
});

test('the columns an expression reads from the playing table', () => {
    assert.deepEqual(columnsRead("concat('counter = ', dataTable('trace', frame, 'counter'))", 'trace'), ['counter']);
    assert.deepEqual(columnsRead("dataTable(\"trace\", frame, 'a') + dataTable('other', frame, 'b')", 'trace'), ['a']);
    assert.deepEqual(columnsRead(undefined, 'trace'), []);
});
