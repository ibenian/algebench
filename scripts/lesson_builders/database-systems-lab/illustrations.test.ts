// Every step of the Database Systems Laboratory has its own illustration (scripts/database_lab/illustrations.mjs): each
// draws without a problem, no two are alike, and what it claims is what the engine does at that step's own settings.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { elementIds, normalizeDiagram } from '/structure/model.js';
import { scopeDiagram } from '/structure/scope.js';
import { dividedBlocks } from '/code-panel-model.js';

type Row = Record<string, unknown> & { text: string; done: number };
type Step = { id: string; structure?: Record<string, unknown>; illustrations?: Record<string, unknown>[]; sliders?: { id: string; default: unknown }[] };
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
    const rows = 'lockcase' in v ? api.dbEscTrace!(v.lockcase, v.rows, v.dbms, v.level) : 'guard' in v ? api.dbGuardTrace!(v.scenario, v.guard, v.order)
        : 'level' in v ? api.dbLevelTrace!(v.scenario, v.profile, v.level, v.order, v.retry ?? 0)
            : api.dbMechTrace!(v.scenario, v.mechanism, v.order, v.retry);
    const end = rows.findIndex(r => r.done);
    return [...rows.slice(1, end + 1).map(r => r.text), String(rows.at(-1)!.invariant ?? '')].join('\n').replace(/\*\*/g, '');
}

// What each illustration says happened, as the engine words it, in this order.
const CLAIMS: Record<string, string[]> = {
    'lock-cases': ['T1 reads A = 100', 'T2 waits', 'T1 commits', 'T2 writes A = 70', 'Serializable'],
    'shared-shared': ['T1 reads A = 100', 'T2 reads A = 100', 'T1 commits', 'T2 commits', 'Serializable'],
    'shared-exclusive': ['T1 reads A = 100', 'T2 needs an exclusive (X) lock on A', 'T2 waits', 'T1 commits', 'T2 writes A = 70', 'Serializable'],
    'exclusive-shared': ['T1 writes A = 70', 'T2 needs a shared (S) lock on A', 'T2 waits', 'T1 commits', 'T2 reads A = 70', 'Serializable'],
    'exclusive-exclusive': ['T1 writes A = 70', 'T2 needs an exclusive (X) lock on A', 'T2 waits', 'T1 commits', 'T2 writes A = 80', 'Serializable'],
    'lock-duration': ['T1 reads A = 100', 'T2 writes A = 70', 'T1 commits', 'T2 commits', 'Serializable'],
    'lock-upgrade': ['T1 waits', 'T2 waits', 'Deadlock', 'aborting T2', 'T1 writes A = 70', 'T1 commits', 'Serializable'],
    'two-transactions': ['T2 reads A = 100', 'T1 waits', 'Deadlock', 'aborting T2', 'T1 writes A = 70', 'T1 commits'],
    'which-lock': ['5,000 row locks: the limit', 'Escalation.', 'T2 waits'],
    'read-lock': ['T1 takes IS on the table', 'T1 locks row 1 with S', 'T2 takes IS on the table', 'T2 locks row 1 with S, next to T1', 'T2 commits', 'T1 commits'],
    'intent-lock': ['T1 takes IX on the table', 'T1 locks row 1 with X', 'T2 wants S on the whole table', 'T2 waits', 'T1 commits', 'T2 takes S on the whole table'],
    'update-lock': ['T1 locks row 1 with U', 'T2 asks for U on row 1', 'before it has read anything', 'its U becomes X', 'T1 commits', 'T2 locks row 1 with U', 'T2 commits'],
    'lock-states': ['T1 locks row 1 with S and keeps it', 'its S becomes X', 'T1 commits'],
    'many-rows': ['holds 3,750 row locks', 'T2 locks row 9,999 with X', 'does not wait', 'T1 commits and releases all 3,750'],
    escalation: ['5,000 row locks: the limit', 'IX on the table becomes X', '5,000 row locks are dropped', 'no new locks', 'T2 only wants row 9,999', 'T2 waits', 'T1 commits', 'T2 locks row 9,999'],
    'escalation-refused': ['holds 5,000', 'Escalation refused', 'holds 6,250', 'Escalation refused', 'T2 commits', 'holds 7,500', 'Escalation.'],
    'in-batches': ['T1 commits this batch and releases all 2,500', 'rows 2,501 to 3,750', 'T1 commits this batch', 'rows 5,001 to 6,250', 'does not wait', 'T1 commits and releases all 2,500'],
    'never-escalates': ['holds 5,000 row locks, written on the rows', 'holds 7,500', 'T2 locks row 9,999 with X', 'does not wait'],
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
    'fix-read-skew-snapshot': ['T1 reads A = 50', 'T2 commits', 'T1 reads B = 50', 'Serializable', '= 100'],
    'fix-phantom-serializable': ['predicate lock', 'T2 waits', '100 (o1, o2)', 'T1 commits', 'T2 inserts row o3', 'Serializable'],
    'fix-write-skew': ['T1 waits', 'T2 waits', 'T2 is aborted', 'T1 writes alice = 0', 'Serializable', '1 on call'],
    'fix-lost-update-snapshot': ['T2 reads A = 100', 'T1 writes A = 70', 'T1 commits', 'T2 is aborted', 'first-updater-wins', 'Serializable'],
    'fix-lost-update-for-update': ['T1 reads A = 100', 'T2 waits', 'T1 writes A = 70', 'T2 reads A = 70', 'T2 writes A = 50', 'Serializable', '= 50'],
    'fix-lost-update-atomic': ['reads the current version (100) and writes 70', 'T2 waits', 'reads the current version (70) and writes 50', 'Serializable', '= 50'],
    'fix-lost-update-compare-and-set': ['T2 reads A = 100', 'A is still the 100 T1 read', 'T1 commits', 'T2 is aborted by the application', 'A is 70, no longer the 100', 'UPDATE changed 0 rows', 'Serializable'],
    'fix-dirty-write-snapshot': ['T1 writes listing = 1', 'T2 waits', 'T1 writes invoice = 1', 'T1 commits', 'T2 is aborted', 'Serializable', 'listing = 1, invoice = 1'],
    'fix-dirty-read-snapshot': ['T1 writes A = 40', 'T2 reads A = 100', 'T2 writes B = 100', 'T1 rolls back', 'Serializable'],
    'fix-non-repeatable-read-snapshot': ['T1 reads A = 100', 'T2 writes A = 70', 'T2 commits', 'T1 reads A = 100', 'Serializable'],
    'fix-non-repeatable-read-for-update': ['T1 reads A = 100', 'T2 waits', 'T1 reads A = 100', 'T1 commits', 'T2 reads A = 100', 'T2 writes A = 70', 'Serializable'],
    'fix-read-skew': ['T1 reads A = 50', 'T2 waits', 'T1 reads B = 50', 'T1 commits', 'T2 writes A = 30', 'T2 writes B = 70', 'Serializable', '= 100'],
    'fix-read-skew-one-query': ['T2 writes A = 30', 'T1 waits', 'T2 writes B = 70', 'T2 commits', "'acct': 100", 'Serializable', 'one query saw 100'],
    'fix-phantom': ['100 (o1, o2)', 'T2 inserts row o3', 'T2 commits', '100 (o1, o2)', 'Serializable', '100 then 100'],
    'fix-phantom-parent-lock': ['T1 reads day', '100 (o1, o2)', 'T2 waits', '100 (o1, o2)', 'T1 commits', 'T2 inserts row o3', 'Serializable', '100 then 100'],
    'fix-write-skew-serializable': ['T2 is aborted', 'Serializable', '1 on call'],
    'fix-write-skew-for-update': ['2 (alice, bob)', 'T2 waits', 'T1 writes alice = 0', 'T1 commits', '1 (alice, bob)', 'it saw 1', 'T2 rolls back', 'Serializable', '1 on call'],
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
    ['fix-read-skew-one-query: PostgreSQL shows the state before', ['one-query', 1, 1, 0, 0], 'one query saw 100'],
    ['fix-lost-update: MySQL Repeatable Read does not prevent it', ['lost-update', 2, 2, 0, 0], 'Lost update'],
    ['fix-lost-update-atomic: PostgreSQL Repeatable Read aborts T2', ['atomic-update', 1, 2, 0, 0], 'T2 is aborted'],
    ['fix-lost-update-for-update: PostgreSQL Repeatable Read aborts T2', ['for-update', 1, 2, 0, 0], 'T2 is aborted'],
    ['fix-write-skew: PostgreSQL Repeatable Read lets both leave', ['write-skew', 1, 2, 0, 0], '0 on call'],
    ['fix-write-skew: MySQL Repeatable Read lets both leave', ['write-skew', 2, 2, 0, 0], '0 on call'],
    ['fix-phantom: PostgreSQL Repeatable Read has none', ['phantom', 1, 2, 0, 0], '100 then 100'],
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
    for (const more of step.illustrations ?? []) assert.deepEqual(normalizeDiagram(more).problems, []);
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

test('every anomaly is shown, then each way to prevent it, the minimum level first and marked', () => {
    type Said = Step & { title: string; description: string };
    const steps = lesson.scenes.find(s => s.id === 'anomalies')!.steps as Said[];
    const at = (step: Step, id: string) => step.sliders!.find(s => s.id === id)!.default;
    const bad = (s: Step, guard = at(s, 'guard')) => (api.dbGuardTrace!(at(s, 'scenario'), guard, at(s, 'order')).at(-1)!.anomalies as unknown[]).length > 0;
    const nameOf = (guard: number) => api.dbGuard!(guard) as unknown as string;
    const anomalies = steps.filter(s => !['predict', 'your-schedule'].includes(s.id) && !s.id.startsWith('fix-'));
    assert.equal(anomalies.length, 7);
    for (const step of anomalies) {
        // The problem step says when, and sorts every level as the engine does.
        assert.ok(bad(step), step.id);
        const line = (label: string) => step.description.split('\n').find(l => l.startsWith(`- **${label}:**`)) ?? assert.fail(`${step.id}: no "${label}"`);
        line('When');
        const listed = (text: string) => text.split('. ')[0]!;
        const prevents = [1, 2, 3, 4, 5].filter(g => !bad(step, g));
        for (const g of [1, 2, 3, 4, 5]) {
            assert.equal(listed(line('Prevented by')).includes(nameOf(g)), prevents.includes(g), `${step.id}: ${nameOf(g)} prevents`);
            assert.equal(listed(line('Allowed by')).includes(nameOf(g)), !prevents.includes(g), `${step.id}: ${nameOf(g)} allows`);
        }
        assert.ok(line('Prevented by').includes(`**${nameOf(prevents[0]!)}** (the minimum)`), step.id);
        const start = steps.indexOf(step) + 1;
        const fixes = steps.slice(start, steps.findIndex((s, i) => i >= start && !s.id.startsWith('fix-')));
        assert.ok(fixes.length >= 2, `${step.id}: more than one way`);
        fixes.forEach((fix, i) => {
            assert.ok(fix.id.startsWith(`fix-${step.id}`) && fix.title.startsWith(`${step.title}: `), fix.id);
            assert.equal(bad(fix), false, fix.id);
            assert.ok(fix.description.includes('**In practice:**') || fix.description.includes('**Only with locks:**'), `${fix.id}: how databases differ`);
            assert.equal(/minimum/.test(fix.title), i === 0, fix.title);
            const ownSchedule = at(fix, 'scenario') === at(step, 'scenario');
            if (i === 0) assert.deepEqual([ownSchedule, at(fix, 'guard')], [true, prevents[0]], fix.id);
            if (ownSchedule) {
                assert.deepEqual(at(fix, 'order'), at(step, 'order'), fix.id);
                assert.ok(fix.title.includes(nameOf(at(fix, 'guard') as number)), fix.title);
            } else {
                // Changed statements, at a level where the anomaly itself still happens.
                assert.match(fix.title, /\(in the query\)$/);
                assert.ok(bad(step, at(fix, 'guard')), fix.id);
            }
        });
    }
});

test('the locks scene comes first, and its tables of who waits and how long a lock is held are the engine\'s', () => {
    const doc = (lesson.scenes[0] as unknown as { id: string; markdown: string });
    assert.equal(doc.id, 'locks');
    const waits = (scenario: string, guard: number) => api.dbGuardTrace!(scenario, guard, 0).some(r => /waits/.test(r.text));
    const RR = 3;
    assert.deepEqual(['shared-shared', 'shared-exclusive', 'exclusive-shared', 'exclusive-exclusive'].map(s => waits(s, RR)), [false, true, true, true]);
    // Levels 1 RU, 2 RC, 3 RR, 5 Serializable: the shared lock outlives the statement only from RR on, the exclusive lock always does.
    assert.deepEqual([1, 2, 3, 5].map(g => waits('shared-exclusive', g)), [false, false, true, true]);
    assert.deepEqual([1, 2, 3, 5].map(g => waits('exclusive-exclusive', g)), [true, true, true, true]);
});

test('each isolation level has its own state diagram of the lock changes, escalation included', () => {
    const drawn = lesson.scenes.flatMap(s => s.steps).find(s => s.id === 'lock-states')!.illustrations as { type: string; title: string; items: { edges: { from: string; to: string; label: string }[] }[] }[];
    assert.deepEqual(drawn.map(d => [d.type, d.title.split(':')[0]]), ['Read Uncommitted', 'Read Committed', 'Repeatable Read', 'Snapshot', 'Serializable'].map(l => ['state', l]));
    const [ru, rc, rr, si, ser] = drawn.map(d => d.items[0]!.edges.map(e => `${e.from}>${e.to}`)) as string[][];
    const writes = ['none>u', 'none>x', 'u>x', 'u>tableX', 'x>tableX', 'x>released', 'tableX>released'];
    assert.deepEqual(ru!.toSorted(), writes.toSorted());
    assert.deepEqual(si!.toSorted(), [...writes, 'none>aborted'].toSorted());
    assert.deepEqual(rc!.toSorted(), [...writes, 'none>s', 's>released'].toSorted());
    assert.deepEqual(rr!.toSorted(), [...writes, 'none>s', 's>released', 's>x', 's>tableS', 'tableS>released'].toSorted());
    assert.deepEqual(ser, rr);
    // The 3D scene has the same diagrams, one shown per level.
    type Dag = { id: string; visibleExpr?: string; connections?: { from: { block: string }; to: { block: string } }[] };
    const dags = (lesson.scenes.flatMap(s => s.steps).find(s => s.id === 'lock-states') as unknown as { add: Dag[] }).add.filter(e => e.connections);
    const moves = dags.map(d => d.connections!.map(c => `${c.from.block}>${c.to.block}`).toSorted());
    assert.deepEqual(moves.slice(0, 5), [ru, rc, rr, si, ser].map(m => m!.toSorted()));
    assert.deepEqual(dags.map(d => d.visibleExpr), [0, 1, 2, 3, 4].map(l => `dbms == 0 and level == ${l}`).concat('dbms == 1'));
    // PostgreSQL: no U and no table lock.
    assert.deepEqual(moves[5], ['none>s', 'none>x', 's>released', 'x>released']);
    // Each has a legend, of the locks it draws only.
    const legends = drawn.map(d => (d as unknown as { legend: string[] }).legend.map(l => l.split(':')[0]));
    assert.deepEqual(legends.map(l => l.includes('S')), [false, true, true, false, true]);
    assert.ok(legends.every(l => l.includes('U') && l.includes('X')));
    for (const d of drawn) for (const e of d.items[0]!.edges) assert.ok(e.label, `${d.title}: ${e.from}>${e.to}`);
});

test('two transactions meeting have a state diagram per level: the same one in the 3D scene and the Illustration tab', () => {
    type Drawn = { type: string; legend: string[]; items: { edges: { from: string; to: string; label: string }[] }[] };
    type Dag = { visibleExpr?: string; connections?: { from: { block: string }; to: { block: string } }[] };
    const step = lesson.scenes.flatMap(s => s.steps).find(s => s.id === 'two-transactions') as unknown as { illustrations: Drawn[]; add: Dag[] };
    const flat = step.illustrations.map(d => d.items[0]!.edges.map(e => `${e.from}>${e.to}`).toSorted()), dags = step.add.filter(e => e.connections);
    assert.deepEqual(dags.map(d => d.connections!.map(c => `${c.from.block}>${c.to.block}`).toSorted()), flat);
    assert.deepEqual(dags.map(d => d.visibleExpr), [1, 2, 3, 4, 5].map(g => `guard == ${g}`));
    // Read Uncommitted, Read Committed, Repeatable Read, Snapshot, Serializable.
    const has = (move: string) => flat.map(m => m.includes(move));
    assert.deepEqual(has('ssw>dead'), [false, false, true, false, true]);
    assert.deepEqual(has('dead>aborted'), has('ssw>dead'));
    assert.deepEqual(has('released>lost'), [true, true, false, false, false]);
    assert.deepEqual(has('turn>aborted'), [false, false, false, true, false]);
    assert.deepEqual(has('s>sw'), [false, false, true, false, true]);
    assert.deepEqual(has('none>s'), [false, true, true, false, true]);
    assert.ok(has('x>xw').every(Boolean));
    assert.ok(step.illustrations.every(d => d.type === 'state' && d.legend.length >= 3));
    // What the waiter does when its turn comes is written on its state, the same in both.
    const does = ['writes', 'reads or writes', 'reads or writes', 'tries to write', 'reads or writes'];
    type Named = { id: string; label: string };
    assert.deepEqual(step.illustrations.map(d => (d.items[0] as unknown as { nodes: Named[] }).nodes.find(n => n.id === 'turn')!.label), does.map(d => `waiter ${d}`));
    assert.deepEqual(dags.map(d => /'(it [^']+)'\)$/.exec((d as unknown as { blocks: (Named & { textExpr: string })[] }).blocks.find(b => b.id === 'turn')!.textExpr)?.[1]), does.map(d => `it ${d}`));
});

test('the table of endings tells every two levels apart that one row can tell apart', () => {
    type Ends = { items: { rows: { cells: string[] }[] }[] };
    const step = lesson.scenes.flatMap(s => s.steps).find(s => s.id === 'two-transactions') as unknown as { structure?: Ends };
    const file = (lesson as unknown as { codeFiles: { structure?: Ends & { title?: string } }[] }).codeFiles.find(f => f.structure?.title === 'How it ends when T1 and T2 meet');
    const rows = (step.structure ?? file!.structure!).items[0]!.rows.map(r => r.cells);
    assert.deepEqual(rows.map(r => r[2]), ['dirty read', 'waits', 'waits', 'no waiting', 'waits']);
    // Only Repeatable Read and Serializable end alike: one row has no new rows to tell them by.
    const ends = rows.map(r => r.slice(1).join());
    assert.equal(ends[2], ends[4]);
    assert.equal(new Set(ends).size, 4);
});

test('every SQL file has its own picture, and typing a session draws that session alone', () => {
    const files = (lesson as unknown as { codeFiles: { id: string; language: string; source: string; structure?: Record<string, unknown> }[] }).codeFiles.filter(f => f.language === 'sql');
    assert.ok(files.length > 20);
    for (const f of files) {
        const whole = normalizeDiagram(f.structure);
        assert.deepEqual(whole.problems, [], f.id);
        const sessions = dividedBlocks(f.source);
        for (const s of sessions) {
            const ids = elementIds(normalizeDiagram(scopeDiagram(f.structure, s.name))), mine = s.name.replace('Session ', '');
            // One box per statement (a comment is not one), each a cue of its own, and the table they use.
            const statements = f.source.split('\n').slice(s.from - 1, s.to).filter(l => l.trim() && !l.startsWith('--'));
            assert.equal(ids.filter(id => new RegExp(`^${mine}-[a-z0-9]+$`).test(id)).length, statements.length, `${f.id} ${s.name}`);
            assert.ok(ids.includes('rows'));
            assert.ok(!ids.some(id => sessions.some(o => o !== s && id.startsWith(o.name.replace('Session ', '')))), `${f.id} ${s.name}: another session`);
        }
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
