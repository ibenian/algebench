// The thread scenarios: each shows what it claims (the problem happens, the fix prevents it), together they cover the
// concurrency concepts, the scheduler is deterministic, and the committed lesson is what the generator makes.
import { stampLesson } from '../../../src/visual-identity.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scenarios, type Scenario } from './scenarios.js';
import { lesson } from './build.js';
import { Scheduler, at, ragColumns } from '../threads.js';
import { threadTrace, isThreadTrace, isParallel, segments, guardRelations, protectedNames } from '/thread-trace.js';

type Row = Record<string, unknown>;
const all = scenarios();
const by = (id: string): Scenario => all.find(s => s.id === id)!;
const last = (s: Scenario) => s.rows[s.rows.length - 1]!;
const states = (r: Row) => Object.fromEntries(Object.entries(r.threads as Record<string, { state: string }>).map(([k, v]) => [k, v.state]));
const everyDone = (s: Scenario) => Object.values(states(last(s))).every(v => v === 'done');

test('the scenarios cover the concurrency concepts', () => {
    const covered = new Set(all.flatMap(s => s.concepts));
    for (const c of ['thread lifecycle', 'context switching', 'concurrency', 'parallelism', 'race condition', 'lost update', 'critical section', 'mutex', 'contention',
        'semaphore', 'read-write locks', 'condition variables', 'wait/notify', 'deadlock', 'livelock', 'starvation', 'atomic operations', 'memory visibility', 'barriers'])
        assert.ok(covered.has(c), `no scenario shows ${c}`);
});

test('every scenario is a thread trace the visualizer shows', () => {
    for (const s of all) assert.ok(isThreadTrace(s.rows), s.id);
});

test('lost update: four increments, the counter ends at 3; a mutex or an atomic makes it 4', () => {
    assert.equal(last(by('lost-update')).counter, 3);
    assert.equal(last(by('lost-update')).increments, 4);
    for (const id of ['mutex', 'atomic']) { assert.equal(last(by(id)).counter, 4, id);assert.ok(everyDone(by(id)), id); }
    // With the mutex, T2 meets the lock held: contention.
    assert.ok(by('mutex').rows.some(r => states(r).T2 === 'blocked'));
});

test('concurrency takes turns on one core; parallelism runs both at once in fewer frames', () => {
    const one = threadTrace(by('concurrency').rows), two = threadTrace(by('parallelism').rows);
    assert.equal(isParallel(one), false);
    assert.ok(one.switches.size > 0);
    assert.equal(isParallel(two), true);
    assert.ok(by('parallelism').rows.length < by('concurrency').rows.length);
});

test('deadlock: the run ends with every thread blocked and none stepping; the lock order fix finishes', () => {
    const end = last(by('deadlock'));
    assert.deepEqual(states(end), { T1: 'blocked', T2: 'blocked' });
    assert.equal(end.thread, undefined);
    assert.ok((end.event as Row[]).some(e => e.kind === 'deadlock'));
    assert.ok(everyDone(by('deadlock-fix')));
});

test('livelock: both keep running, no one moves; different back-off times end it', () => {
    const live = by('livelock');
    assert.ok(live.rows.every(r => !Object.values(states(r)).some(s => s === 'blocked')), 'never blocked');
    assert.ok(!live.rows.some(r => String(r.message).includes('Moves')), 'never moves');
    assert.ok(everyDone(by('livelock-fix')));
});

test('starvation: the writer waits far longer when readers are preferred than when writers are', () => {
    const waited = (id: string) => segments(threadTrace(by(id).rows), 'W').filter(s => s.state === 'blocked' || s.state === 'runnable').reduce((n, s) => n + s.to - s.from + 1, 0);
    assert.ok(waited('starvation') > 2 * waited('starvation-fix'), `${waited('starvation')} vs ${waited('starvation-fix')}`);
});

test('starvation on a mutex: the unfair lock goes to the thread that just let go; the ticket lock alternates', () => {
    const turns = (id: string) => (by(id).rows.at(-1)!.turns as string[]).join(' ');
    assert.equal(turns('starvation-mutex'), 'T1 T1 T1 T2 T2 T2');
    assert.equal(turns('starvation-mutex-fair'), 'T1 T2 T1 T2 T1 T2');
    assert.ok(by('starvation-mutex-fair').rows.some(r => String(r.message).includes('T1 blocks: T2 came first')), 'T1 waits behind T2 although the lock is free');
});

test('fair read-write lock: threads get in in the order they arrived', () => {
    const fair = by('starvation-fair').rows;
    const firstAt = (msg: string) => fair.findIndex(r => String(r.message).includes(msg));
    // R2 came after W1, so it waits behind it although only R1 reads; W2 came after R2, so R2 reads before W2 writes.
    assert.ok(fair.some(r => String(r.message).includes('R2 blocks: W1 came first')));
    assert.ok(firstAt('W1 writes under') < firstAt('R2 reads under'));
    assert.ok(firstAt('R2 reads under') < firstAt('W2 writes under'));
    assert.ok(fair.some(r => String(r.message).includes('R1 blocks: W2 came first')), 'a returning reader waits behind an earlier writer');
});

test('busy waiting spins; wait/notify sleeps until notified', () => {
    const spins = by('spinning').rows.filter(r => r.thread === 'C').length;
    assert.ok(spins > 6);
    const cond = by('condition').rows;
    assert.ok(cond.some(r => states(r).C === 'waiting'));
    assert.ok(cond.some(r => (r.event as Row[] | undefined)?.some(e => e.kind === 'notify')));
    assert.ok(everyDone(by('condition')));
});

test('memory visibility: the reader never sees the write to memory; the atomic flag does', () => {
    const end = last(by('visibility'));
    assert.equal(end.ready, true);
    assert.equal((end.threads as Record<string, { vars: Row }>).R!.vars.seen, false);
    assert.ok(everyDone(by('visibility-fix')));
});

test('semaphore and barrier: the third waits for a permit; all wait for the last at the barrier', () => {
    assert.ok(by('semaphore').rows.some(r => states(r).R3 === 'blocked'));
    const bar = by('barrier').rows;
    const open = bar.findIndex(r => (r.event as Row[] | undefined)?.some(e => e.kind === 'barrier'));
    assert.ok(open > 0);
    assert.ok(bar.slice(0, open).some(r => states(r).W1 === 'waiting'));
    assert.ok(bar.slice(0, open).every(r => !String(r.message).includes('combines')), 'no one combines before all arrive');
});

test('the scheduler is deterministic and refuses a schedule that runs a blocked thread', () => {
    assert.deepEqual(scenarios().map(s => s.rows), all.map(s => s.rows));
    const s = new Scheduler();
    s.mutex('m');
    s.thread('A', function* () { yield { line: 1, op: 'lock', on: 'm' };yield at(2); });
    s.thread('B', function* () { yield { line: 1, op: 'lock', on: 'm' };yield at(2); });
    assert.throws(() => s.play(['A', 'B', 'B']), /B cannot run/);
});

test('the committed lesson is what the generator makes', () => {
    const committed = JSON.parse(readFileSync(new URL('../../../scenes/draft/test-threads.json', import.meta.url), 'utf8'));
    const made = JSON.parse(JSON.stringify(lesson()));
    stampLesson(made, 'test-threads');   // build.py names its illustrations as it writes it
    assert.deepEqual(committed, made);
});

test('thread-safe LRU: one lock guards map and list; T2 waits while T1 holds it, and the cache ends consistent', () => {
    const s = by('lru-safe'), t = threadTrace(s.rows);
    assert.deepEqual([...protectedNames(t)].sort(), ['list', 'map']);
    // At some frame T1 has acquired the lock guarding the map and T2 waits for it.
    const f = s.rows.findIndex((_, i) => { const r = guardRelations(t, i, ['map']);return r.some(x => x.thread === 'T1' && x.rel === 'acquired') && r.some(x => x.thread === 'T2' && x.rel === 'waiting'); });
    assert.ok(f > 0, 'no frame with T1 holding and T2 waiting');
    // The relation is ownership, not execution: it holds across the switch to T2 and back.
    assert.ok(s.rows.some((r, i) => r.thread === 'T2' && guardRelations(t, i, ['list']).some(x => x.thread === 'T1' && x.rel === 'acquired')));
    const end = last(s);
    assert.deepEqual(end.order, [3, 1]);
    assert.deepEqual([...(end.map_keys as number[])].sort(), [1, 3]);
    assert.ok(everyDone(s));
});

test('RAG columns: deadlock ends in a cycle of waits and allocations; a free lock has no owner colour', () => {
    const rows = ragColumns(by('deadlock').rows), end = rows[rows.length - 1]!;
    const ids = end.rag_ids as string[], at = (id: string) => ids.indexOf(id);
    const edges = (k: string) => (end[k] as number[][]).map(l => l.filter(j => j >= 0));
    const wait = edges('rag_wait'), holds = edges('rag_holds');
    assert.deepEqual(wait[at('T1')], [at('b')]);
    assert.deepEqual(wait[at('T2')], [at('a')]);
    assert.deepEqual(holds[at('T1')], [at('a')]);
    assert.deepEqual(holds[at('T2')], [at('b')]);
    const fixed = ragColumns(by('deadlock-fix').rows), done = fixed[fixed.length - 1]!;
    assert.equal((done.rag_of as string[])[(done.rag_ids as string[]).indexOf('a')], '');
    assert.deepEqual(edges('rag_protects')[at('a')], [at('src')]);
    // Edge tables are rectangular (math.js indexes a node's row).
    for (const k of ['rag_holds', 'rag_wait', 'rag_protects']) assert.equal(new Set((end[k] as number[][]).map(l => l.length)).size, 1);
    // Every node is in every frame, at the same place.
    assert.ok(rows.every(r => JSON.stringify(r.rag_ids) === JSON.stringify(ids) && JSON.stringify(r.rag_x) === JSON.stringify(end.rag_x)));
    // A join: main waits for A to finish.
    const life = ragColumns(by('lifecycle').rows);
    assert.ok(life.some(r => { const i = (r.rag_ids as string[]);return (r.rag_wait as number[][])[i.indexOf('main')]?.includes(i.indexOf('A')); }));
});
