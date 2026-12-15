// Every step of the Database Systems Laboratory has its own illustration (scripts/database_lab/illustrations.mjs): each
// draws without a problem, no two are alike, and what it claims is what the engine does at that step's own settings.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { normalizeDiagram } from '/structure/model.js';

type Row = Record<string, unknown> & { text: string; done: number };
type Step = { id: string; structure?: Record<string, unknown>; sliders?: { id: string; default: unknown }[] };
type Api = Record<string, (...args: unknown[]) => Row[]>;
const read = (p: string) => readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8');
const lesson = JSON.parse(read('scenes/draft/database-systems-lab.json')) as { scenes: { id: string; steps: Step[] }[] };

const sandbox: Record<string, unknown> & { api?: Api } = { window: { AlgeBenchDomains: { register: (_: string, api: Api) => { sandbox.api = api; } } } };
sandbox.globalThis = sandbox;
vm.runInNewContext(read('static/domains/database/index.js'), sandbox);
const api = sandbox.api!;

/** The step's run at the settings it opens with: what its ticks say, in order, then its final invariant. */
function runOf(scene: string, steps: Step[], step: Step): string {
    const v = Object.fromEntries([...steps[0]!.sliders!, ...(step.sliders ?? [])].map(s => [s.id, s.default]));
    const rows = scene === 'anomalies' ? api.dbGuardTrace!(v.scenario, v.guard, v.order)
        : 'level' in v ? api.dbLevelTrace!(v.scenario, v.profile, v.level, v.order, v.retry ?? 0)
            : api.dbMechTrace!(v.scenario, v.mechanism, v.order, v.retry);
    const end = rows.findIndex(r => r.done);
    return [...rows.slice(1, end + 1).map(r => r.text), String(rows.at(-1)!.invariant)].join('\n').replace(/\*\*/g, '');
}

// What each illustration says happened, as the engine words it, in this order.
const CLAIMS: Record<string, string[]> = {
    'lost-update': ['T2 reads A = 100', 'T1 writes A = 70', 'T2 writes A = 80', 'Lost update', '= 80 (committed work implies 50)'],
    'dirty-write': ['T1 writes listing = 1', 'Dirty write', 'listing = 2, invoice = 1'],
    'dirty-read': ['T1 writes A = 40', 'T2 reads A = 40 (version by T1, uncommitted)', 'T2 writes B = 40', 'T1 rolls back', 'T2 commits'],
    'non-repeatable-read': ['T1 reads A = 100', 'T2 writes A = 70', 'T1 reads A = 70'],
    'read-skew': ['T2 writes A = 30', 'T2 writes B = 70', 'T1 saw A=50 + B=70 = 120'],
    phantom: ['100 (o1, o2)', 'T2 inserts row o3', '130 (o1, o2, o3)'],
    'write-skew': ['T1 writes alice = 0', 'T2 writes bob = 0', '0 on call'],
    'fix-lost-update': ['T1 waits', 'T2 waits', 'T2 is aborted', 'T1 writes A = 70', 'T1 commits', 'Serializable', '= 70 (committed work implies 70)'],
    'fix-dirty-write': ['T1 writes listing = 1', 'T2 waits', 'T1 writes invoice = 1', 'T1 commits', 'T2 writes listing = 2', 'T2 writes invoice = 2', 'Serializable'],
    'fix-dirty-read': ['T1 writes A = 40', 'T2 waits', 'T1 rolls back', 'T2 reads A = 100', 'T2 writes B = 100', 'Serializable'],
    'fix-non-repeatable-read': ['T1 reads A = 100', 'T2 waits', 'T1 reads A = 100', 'T1 commits', 'T2 writes A = 70', 'Serializable'],
    'fix-read-skew': ['T1 reads A = 50', 'T2 commits', 'T1 reads B = 50', 'Serializable', '= 100'],
    'fix-phantom': ['predicate lock', 'T2 waits', '100 (o1, o2)', 'T1 commits', 'T2 inserts row o3', 'Serializable'],
    'fix-write-skew': ['T1 waits', 'T2 waits', 'T2 is aborted', 'T1 writes alice = 0', 'Serializable', '1 on call'],
    'your-schedule': ['T1 commits', 'T2 reads A = 70', 'T2 writes A = 50', 'Serializable'],
    ansi: ['Lost update'],
    dirty: ['needs a shared (S) lock on A', 'T2 waits', 'T1 rolls back', 'T2 reads A = 100'],
    'rr-phantom': ['T2 inserts row o3', 'Phantom read'],
    'pg-write-skew': ['T1 commits', 'T2 commits', '0 on call'],
    'mysql-lost-update': ['T2 reads A = 100', 'T1 writes A = 70', 'T2 writes A = 80', 'Lost update'],
    fixes: ['T2 waits', 'T2 reads A = 70', 'T2 writes A = 50'],
    'sqlite-mongo': ['T1 takes the single write lock', 'T2 waits', 'T1 commits', 'T2 is aborted', '1 on call'],
    matrix: ['Deadlock', '1 on call'],
    '2pl': ['T1 needs a shared (S) lock on B', 'T2 needs a shared (S) lock on A', 'aborting T2'],
    occ: ['T1 writes hits = 110', 'T3 writes hits = 110', 'T1 commits', 'T2 is aborted', 'T3 is aborted'],
    mvcc: ['T2 writes A = 30', 'T2 writes B = 70', 'T2 commits', 'T1 reads B = 50', '= 100'],
    ssi: ['T2 commits', 'Write skew', '0 on call'],
    single: ['T1 writes A = 70', 'T1 commits', 'T2 is aborted', 'may not become the writer'],
    'inside-2pl': ['T1 needs a shared (S) lock on B', 'T2 needs a shared (S) lock on A', 'T2 → T1 → T2'],
    'inside-occ': ['T2 writes hits = 110', 'T1 commits', 'hits was changed by T1 after T2 started'],
    'inside-si': ['T1 writes A = 70', 'T1 commits', 'committed after T2\'s snapshot (first-updater-wins)'],
    'inside-ssi': ['T1 commits', 'close the dependency cycle T2 → T1 → T2', '1 on call'],
    'inside-single': ['T1 commits', 'SQLITE_BUSY_SNAPSHOT'],
};
/** Other settings an illustration speaks of: the outcome the engine gives there (scenario, database, level). */
const ELSEWHERE: [string, unknown[], string][] = [
    ['pg-write-skew: Serializable aborts T2', ['write-skew', 1, 4, 0, 0], '1 on call'],
    ['mysql-lost-update: PostgreSQL aborts T2', ['lost-update', 1, 2, 0, 0], 'T2 is aborted'],
    ['rr-phantom: at Serializable the insert waits', ['phantom', 0, 4, 0, 0], 'T2 waits'],
    ['dirty: PostgreSQL shows the committed value', ['dirty-read', 1, 1, 0, 0], 'T2 reads A = 100'],
    ['fixes: the atomic UPDATE waits, then 50', ['atomic-update', 2, 2, 0, 0], '= 50 (committed work implies 50)'],
    ['fixes: PostgreSQL with a retry ends at 50', ['lost-update', 1, 2, 0, 1], '= 50 (committed work implies 50)'],
    ['sqlite-mongo: MongoDB lets both leave', ['write-skew', 4, 2, 0, 0], '0 on call'],
];

for (const scene of lesson.scenes) for (const step of scene.steps) test(`${scene.id}/${step.id}: its illustration draws, and the engine agrees`, () => {
    assert.ok(step.structure, 'no illustration');
    assert.deepEqual(normalizeDiagram(step.structure).problems, []);
    const said = runOf(scene.id, scene.steps, step);
    let from = 0;
    for (const claim of CLAIMS[step.id] ?? []) {
        const at = said.indexOf(claim, from);
        assert.ok(at >= 0, `the run never says "${claim}" (in order):\n${said}`);
        from = at + claim.length;
    }
    // predict asks for the answer, and tradeoffs compares mechanisms: neither claims an outcome.
    assert.ok(CLAIMS[step.id] || ['predict', 'tradeoffs'].includes(step.id));
});

for (const [what, args, says] of ELSEWHERE) test(what, () => {
    const rows = api.dbLevelTrace!(...args);
    assert.ok([...rows.map(r => r.text.replace(/\*\*/g, '')), String(rows.at(-1)!.invariant)].some(t => t.includes(says)), says);
});

test('every anomaly step is followed by its fix: the same schedule, at the level its title names', () => {
    const steps = lesson.scenes.find(s => s.id === 'anomalies')!.steps as (Step & { title: string })[];
    const at = (step: Step, id: string) => step.sliders!.find(s => s.id === id)!.default;
    const anomalies = steps.filter(s => !['predict', 'your-schedule'].includes(s.id) && !s.id.startsWith('fix-'));
    assert.equal(anomalies.length, 7);
    for (const step of anomalies) {
        const fix = steps[steps.indexOf(step) + 1]!;
        assert.equal(fix.id, `fix-${step.id}`);
        assert.deepEqual([at(fix, 'scenario'), at(fix, 'order')], [at(step, 'scenario'), at(step, 'order')]);
        assert.equal(fix.title, `${step.title} fixed: ${api.dbGuard!(at(fix, 'guard')) as unknown as string}`);
        const bad = (s: Step) => (api.dbGuardTrace!(at(s, 'scenario'), at(s, 'guard'), at(s, 'order')).at(-1)!.anomalies as unknown[]).length;
        assert.deepEqual([bad(step) > 0, bad(fix)], [true, 0], step.id);
    }
});

test('the prediction is not given away by its illustration, and no two steps share one', () => {
    const steps = lesson.scenes.flatMap(s => s.steps);
    assert.doesNotMatch(JSON.stringify(steps.find(s => s.id === 'predict')!.structure), /\b(50|70|80)\b/);
    assert.equal(new Set(steps.map(s => JSON.stringify(s.structure))).size, steps.length);
});

test('the lesson needs no JavaScript: opening it never asks the learner to trust it', async () => {
    // trust.ts loads expr.ts, which sets math.js up from the page's global; the scan itself only reads the text.
    (globalThis as unknown as { math: unknown }).math = { all: {}, create: () => ({ import: () => {}, compile: () => ({ evaluate: () => 0 }) }) };
    const { scanSpecForUnsafeJs } = await import('/trust.js');
    assert.equal(scanSpecForUnsafeJs(lesson), false);
});
