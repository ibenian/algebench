// The rate limiter's thread-safety runs (rate_limiter.py): two threads ask one token bucket for its last token, first
// with no lock (both are let in), then with one (the second waits, and is refused). The code is rate_limiter.py's:
// it comes as JSON on the command line, {bucket, locked}, and the steps find their lines in it by text.
import { Scheduler, at, type Step } from '../threads.js';
import { exportScenario } from '../test-threads/build.js';
import { lineOf, type Scenario } from '../test-threads/scenarios.js';

type Json = Record<string, unknown>;
const NOW = 20;

function scenario(source: string, locked: boolean): Scenario {
    const L = (t: string) => lineOf(source, t);
    const mem: Json = { bucket: 1, admitted: 0 };
    const s = new Scheduler(mem);
    if (locked) { s.mutex('lock');s.protect('lock', 'bucket'); }
    const ask = (name: string) => function* (self: { vars: Json }) {
        Object.assign(self.vars, { user: 'ada', now: NOW });
        if (locked) yield { line: L('with self.lock:'), op: 'lock', on: 'lock' } as Step;
        const had = (yield { ...at(L('tokens, last = self.buckets.get'), `${name} reads ada's bucket.`, () => {
            Object.assign(self.vars, { tokens: mem.bucket, last: NOW });
            return mem.bucket;
        }), reads: ['bucket'] }) as number;
        yield at(L('tokens = min('), `${name}: no time has passed, so nothing to refill. It has read ${had} token${had === 1 ? '' : 's'}.`);
        const ok = had >= 1;
        yield at(L('allowed = tokens >= 1'), ok ? `${name}: ${had} ≥ 1, so there is a token to take.` : `${name}: ${had} < 1, no token left.`, () => { self.vars.allowed = ok; });
        yield at(L('if allowed:'), ok ? `${name} takes a token.` : `${name} takes nothing.`);
        if (ok) yield at(L('tokens -= 1'), `${name} spends one, in its own copy: 0 left.`, () => { self.vars.tokens = 0; });
        yield { ...at(L('self.buckets[user] = (tokens, now)'), `${name} writes ${had - (ok ? 1 : 0)} back to the bucket.`, () => { mem.bucket = had - (ok ? 1 : 0); }), writes: ['bucket'] };
        if (locked) yield { line: L('with self.lock:'), op: 'unlock', on: 'lock' } as Step;
        yield at(L('return allowed'), `${name} returns ${ok ? 'True: let through' : 'False: refused, 429'}.`, () => { if (ok) mem.admitted = (mem.admitted as number) + 1; });
    };
    s.thread('T1', ask('T1'));s.thread('T2', ask('T2'));
    const rows = locked ? s.run(['T1', 'T1', 'T2', ...Array<string>(7).fill('T1')], 9) : s.run(['T1', 'T1', ...Array<string>(7).fill('T2')], 9);
    return {
        id: locked ? 'rate-locked' : 'rate-race', title: '', concepts: [], description: '', prompt: '',
        file: { id: locked ? 'rl-locked' : 'rl-race', path: '', source },
        shows: { bucket: 'tokens in ada\'s bucket', admitted: 'requests allowed' }, rows,
        ...(locked ? { rag: { x: [-3.7, 0, 3.7] as [number, number, number], top: -0.6, gap: 1.2 } } : {}),
    };
}

const { bucket, locked } = JSON.parse(process.argv[2]!) as { bucket: string; locked: string };
process.stdout.write(JSON.stringify({
    race: exportScenario(scenario(bucket, false), 'rl_race', 'rate-limiter', 'race'),
    locked: exportScenario(scenario(locked, true), 'rl_locked', 'rate-limiter', 'concurrency'),
}));
