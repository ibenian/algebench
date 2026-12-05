// The thread scenarios: each shows what it claims (the problem happens, the fix prevents it), together they cover the
// concurrency concepts, the scheduler is deterministic, and the committed lesson is what the generator makes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scenarios, type Scenario } from './scenarios.js';
import { lesson } from './build.js';
import { Scheduler, at } from '../threads.js';
import { threadTrace, isThreadTrace, isParallel, segments } from '/thread-trace.js';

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
    assert.deepEqual(committed, JSON.parse(JSON.stringify(lesson())));
});
