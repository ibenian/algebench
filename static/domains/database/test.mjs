// node --test static/domains/database/test.mjs
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const sandbox = { window: { AlgeBenchDomains: { register: (name, functions) => { assert.equal(name, 'database'); sandbox.api = functions; } } } };
sandbox.globalThis = sandbox;
vm.runInNewContext(readFileSync(new URL('./index.js', import.meta.url), 'utf8'), sandbox);
const { api } = sandbox;
const lab = sandbox.__databaseLab;
const last = (scenario, engine, opts = {}) => api.dbTrace(scenario, engine, opts.order ?? 0, opts.retry ?? 0, opts.errors).at(-1);
const PG = 1, MYSQL = 2, SQLITE = 3, MONGO = 4;
const [RU, RC, RR, SI, SER] = [0, 1, 2, 3, 4];
const level = (scenario, profile, lvl) => api.dbLevelTrace(scenario, profile, lvl, 0, 0).at(-1);

test('a trace has one row per tick plus tick 0, and every scenario finishes', () => {
    for (const sc of lab.SCENARIOS) for (const engine of Object.keys(lab.ENGINES)) {
        const rows = api.dbTrace(sc.id, engine, 0, 0);
        assert.equal(rows.length, lab.limits.FRAMES + 1);
        assert.equal(rows.at(-1).done, 1, `${sc.id} under ${engine} did not finish`);
    }
});

test('with no isolation, each anomaly scenario produces its anomaly and is not serializable', () => {
    for (const id of ['lost-update', 'dirty-write', 'dirty-read', 'non-repeatable-read', 'read-skew', 'phantom', 'write-skew']) {
        const r = last(id, 'none');
        assert.ok(r.anomalies.includes(id), `${id}: ${r.anomalies}`);
        assert.equal(r.serialOk, 0, id);
        assert.equal(r.invariantOk, 0, `${id} invariant: ${r.invariant}`);
    }
});

test('serial schedules are serializable under every engine', () => {
    for (const sc of lab.SCENARIOS) {
        const serial = sc.tx.flatMap((ops, i) => ops.map(() => i + 1));
        for (const engine of Object.keys(lab.ENGINES)) {
            const r = last(sc.id, engine, { order: serial });
            assert.equal(r.serialOk, 1, `${sc.id} under ${engine}: ${r.serial}`);
            assert.equal(r.m_aborts, 0, `${sc.id} under ${engine} aborted a serial schedule`);
        }
    }
});

test('the lost-update scenario is a pure lost update: no uncommitted data is overwritten', () => {
    assert.deepEqual([...last('lost-update', 'none').anomalies], ['lost-update']);
});

test('dirty write: interleaved uncommitted writes leave listing and invoice naming different buyers', () => {
    const r = last('dirty-write', 'none');
    assert.ok(r.anomalies.includes('dirty-write'));
    assert.deepEqual([...r.values], [2, 1]);
    assert.equal(r.invariantOk, 0);
    for (const engine of ['lock-ru', 'mvcc-rc', 'mvcc-si', 'single']) {
        const ok = last('dirty-write', engine);
        assert.equal(ok.invariantOk, 1, engine);
        assert.equal(ok.serialOk, 1, engine);
    }
});

test('lost update: the second commit overwrites the first; A ends at 80, not 50', () => {
    const r = last('lost-update', 'lock-rc');
    assert.deepEqual([...r.values], [80]);
    assert.ok(r.anomalies.includes('lost-update'));
});

test('locking Read Committed prevents dirty reads by waiting', () => {
    const r = last('dirty-read', 'lock-rc');
    assert.ok(!r.anomalies.includes('dirty-read'));
    assert.ok(r.m_waits > 0);
    assert.equal(r.serialOk, 1);
});

test('two-phase locking turns the lost update into a deadlock and aborts one side', () => {
    const r = last('lost-update', 'lock-rr');
    assert.equal(r.m_deadlocks, 1);
    assert.equal(r.m_aborts, 1);
    assert.equal(r.serialOk, 1);
});

test('locking Repeatable Read still lets phantoms in; predicate locks stop them', () => {
    assert.ok(last('phantom', 'lock-rr').anomalies.includes('phantom'));
    const ser = last('phantom', 'lock-ser');
    assert.ok(!ser.anomalies.includes('phantom'));
    assert.ok(ser.m_waits > 0, 'the insert must wait for the predicate lock');
});

test('snapshot isolation: no read anomalies, first-updater-wins aborts, write skew survives', () => {
    for (const id of ['dirty-read', 'non-repeatable-read', 'read-skew', 'phantom']) {
        const r = last(id, 'mvcc-si');
        assert.equal(r.anomalies.length, 0, id);
        assert.equal(r.m_waits, 0, `${id}: snapshot readers never wait`);
    }
    const lu = last('lost-update', 'mvcc-si');
    assert.equal(lu.m_aborts, 1);
    assert.equal(lu.serialOk, 1);
    const ws = last('write-skew', 'mvcc-si');
    assert.ok(ws.anomalies.includes('write-skew'));
    assert.equal(ws.invariantOk, 0, 'nobody is on call');
});

test('SSI aborts write skew with a serialization failure', () => {
    const r = last('write-skew', 'ssi', { errors: 'postgres' });
    assert.equal(r.m_aborts, 1);
    assert.equal(r.serialOk, 1);
    assert.equal(r.invariantOk, 1);
    assert.match(r.text + api.dbTrace('write-skew', 'ssi', 0, 0, 'postgres').map(x => x.text).join(' '), /read\/write dependencies/);
});

test('PostgreSQL: RR aborts the lost update; Serializable aborts write skew; RU never reads dirty data', () => {
    assert.ok(level('lost-update', PG, RC).anomalies.includes('lost-update'));
    assert.equal(level('lost-update', PG, RR).m_aborts, 1);
    assert.ok(level('write-skew', PG, RR).anomalies.includes('write-skew'));
    assert.equal(level('write-skew', PG, SER).m_aborts, 1);
    assert.ok(!level('dirty-read', PG, RU).anomalies.includes('dirty-read'));
});

test('MySQL/InnoDB Repeatable Read: snapshot reads, but the read-modify-write lost update succeeds silently', () => {
    const r = level('lost-update', MYSQL, RR);
    assert.ok(r.anomalies.includes('lost-update'));
    assert.equal(r.m_aborts, 0);
    assert.equal(level('non-repeatable-read', MYSQL, RR).anomalies.length, 0);
    assert.equal(level('phantom', MYSQL, RR).anomalies.length, 0);
    assert.ok(level('dirty-read', MYSQL, RU).anomalies.includes('dirty-read'));
});

test('FOR UPDATE and atomic UPDATE fix the lost update without aborting under InnoDB RR and PostgreSQL RC', () => {
    for (const id of ['for-update', 'atomic-update']) for (const engine of ['innodb-rr', 'mvcc-rc']) {
        const r = last(id, engine);
        assert.deepEqual([...r.values], [50], `${id} under ${engine}`);
        assert.equal(r.m_aborts, 0);
        assert.equal(r.serialOk, 1);
    }
});

test('SQLite is serializable at every level; MongoDB aborts write conflicts without waiting', () => {
    for (let l = 0; l < 5; l++) for (const id of ['lost-update', 'write-skew', 'read-skew', 'phantom']) assert.equal(level(id, SQLITE, l).serialOk, 1, `${id} @ ${l}`);
    const m = level('lost-update', MONGO, SI);
    assert.equal(m.m_aborts, 1);
    assert.equal(m.m_waits, 0);
    assert.ok(level('write-skew', MONGO, SER).anomalies.includes('write-skew'));
});

test('opposite-order transfers deadlock under 2PL; retries finish with the money conserved', () => {
    const r = last('deadlock', 'lock-ser', { retry: 1 });
    assert.ok(r.m_deadlocks >= 1);
    assert.ok(r.m_retries >= 1);
    assert.equal(r.invariantOk, 1);
    assert.deepEqual([...r.values], [100, 100]);
    assert.equal(r.serialOk, 1);
});

test('OCC never waits; it aborts at validation and anomalies seen by aborted transactions are discarded', () => {
    for (const id of ['lost-update', 'read-skew', 'phantom', 'write-skew']) {
        const r = last(id, 'occ');
        assert.equal(r.m_waits, 0, id);
        assert.equal(r.m_aborts, 1, id);
        assert.equal(r.anomalies.length, 0, id);
        assert.equal(r.serialOk, 1, id);
    }
});

test('hot counter: every serializable mechanism with retries reaches 130', () => {
    for (let m = 0; m < 5; m++) {
        const r = api.dbMechTrace('hot-counter', m, 0, 1).at(-1);
        assert.deepEqual([...r.values], [130], api.dbMechanism(m));
    }
});

test('matrices are computed from the engine', () => {
    assert.equal(api.dbMatrixText(0, 5, 2), '✗ phantom');
    assert.equal(api.dbMatrix(1, 6, 4), 1); // PostgreSQL Serializable aborts write skew
    assert.equal(api.dbMatrix(2, 2, 2), 0); // InnoDB RR loses the update
    for (let p = 0; p < 5; p++) for (let l = 0; l < 5; l++) assert.notEqual(api.dbMatrix(p, 0, l), 0, `dirty write prevented at every level (${p}, ${l})`);
    assert.match(api.dbMechMatrixText(3, 2), /anomaly/); // SI lets write skew through
});

test('SQL rendering maps every statement to a line, and the code line follows the trace', () => {
    for (let i = 0; i < lab.SCENARIOS.length; i++) {
        const { source, lines } = lab.renderSql(i);
        const n = source.split('\n').length;
        lab.SCENARIOS[i].tx.forEach((ops, t) => ops.forEach((_, k) => assert.ok(lines[`T${t + 1}:${k}`] > 0 && lines[`T${t + 1}:${k}`] <= n)));
    }
    const rows = api.dbTrace('lost-update', 'none', 0, 0);
    assert.ok(api.dbSqlLine('lost-update', 'lost-update', rows[1].opref) > 0);
    assert.equal(api.dbSqlLine('phantom', 'lost-update', rows[1].opref), 0);
});

test('each database is told the isolation level in its own words, on one line', () => {
    const [TEXT, PROFILES] = [0, [0, PG, MYSQL, SQLITE, MONGO]];
    for (const p of PROFILES) for (const l of [RU, RC, RR, SI, SER]) assert.doesNotMatch(api.dbBegin(p, l), /\n/);
    assert.equal(api.dbBegin(TEXT, RC), 'START TRANSACTION ISOLATION LEVEL READ COMMITTED;  -- standard SQL');
    assert.match(api.dbBegin(PG, SER), /^BEGIN ISOLATION LEVEL SERIALIZABLE;/);
    assert.match(api.dbBegin(MYSQL, RR), /^SET TRANSACTION ISOLATION LEVEL REPEATABLE READ; START TRANSACTION;/);
    assert.match(api.dbBegin(SQLITE, RR), /^BEGIN;/);
});

test('fixes in the query prevent their anomaly at every level, and a retried compare-and-set keeps both withdrawals', () => {
    for (const id of ['for-update', 'atomic-update', 'compare-and-set', 'locking-reads', 'parent-lock', 'write-skew-for-update']) for (let guard = 1; guard <= 5; guard++) {
        const r = api.dbGuardTrace(id, guard, 0).at(-1);
        assert.deepEqual([r.anomalies.length, r.serialOk, r.invariantOk], [0, 1, 1], `${id} at ${api.dbGuard(guard)}`);
    }
    // One statement sees one committed state from Read Committed up; Read Uncommitted still shows it a half-done transfer.
    assert.deepEqual([1, 2, 3, 4, 5].map(g => api.dbGuardTrace('one-query', g, 0).at(-1).invariantOk), [0, 1, 1, 1, 1]);
    for (const engine of ['lock-rc', 'mvcc-rc', 'innodb-rr']) assert.deepEqual([...last('compare-and-set', engine, { retry: 1 }).values], [50], engine);
    // FOR UPDATE on every row checked: T2 counts again after the wait, and its own check says no.
    const r = last('write-skew-for-update', 'mvcc-rc');
    assert.deepEqual([r.m_aborts, r.m_rollbacks, ...r.values], [0, 1, 0, 1]);
});

test('every anomaly happens with no isolation, and its fix is the guard that stops it on the same schedule', () => {
    assert.equal(api.dbGuard(0), 'No isolation'); assert.equal(api.dbGuard(1), 'Read Uncommitted'); assert.equal(api.dbGuard(5), 'Serializable');
    const last = (sc, guard) => api.dbGuardTrace(sc, guard, api.dbOrder(sc)).at(-1);
    // [scenario, the guard that fixes it, a weaker one that does not]
    for (const [sc, fix, weaker] of [[0, 3, 2], [1, 1, 0], [2, 2, 1], [3, 3, 2], [4, 4, 2], [5, 5, 3], [6, 5, 4]]) {
        assert.ok(last(sc, 0).anomalies.length, api.dbScenario(sc)); assert.ok(last(sc, weaker).anomalies.length, api.dbScenario(sc));
        assert.equal(last(sc, fix).anomalies.length, 0, api.dbScenario(sc)); assert.equal(last(sc, fix).serialOk, 1, api.dbScenario(sc));
    }
});

test('a caption puts the tick after the guide, or first when asked', () => {
    const rows = api.dbTrace('lost-update', 'none', 0, 0);
    const order = first => { const c = api.dbCaption(1, rows, 'GUIDE', first); return c.indexOf('GUIDE') - c.indexOf('Tick 1'); };
    assert.ok(order() < 0); assert.ok(order(1) > 0);
    assert.equal(api.dbCaption(0, rows, 'GUIDE', 1), 'GUIDE');
});

test('each mechanism names the algorithm it runs', () => {
    assert.deepEqual([0, 1, 2, 3, 4].map(m => api.dbFamily(m)), ['lock', 'occ', 'mvcc', 'mvcc', 'single']);
});

test('an edited schedule changes the outcome: serial order removes the anomaly', () => {
    assert.ok(last('lost-update', 'none', { order: [1, 2, 1, 2, 1, 2] }).anomalies.includes('lost-update'));
    assert.equal(last('lost-update', 'none', { order: [1, 1, 1, 2, 2, 2] }).anomalies.length, 0);
    assert.equal(api.dbOrderText(0, [2, 2, 0, 1, 9]), 'T2 T2 T1');
});

test('schedule slots naming a transaction the scenario lacks are skipped, and the trace says so', () => {
    const rows = api.dbTrace('lost-update', 'none', [1, 3, 2, 1, 2, 3, 1, 2], 0);
    const r = rows.at(-1);
    assert.match(r.scheduleNote, /slots 2, 6 name T3/);
    assert.equal(r.laneRows[2], 'T3 n/a');
    assert.match(api.dbCaption(0, rows, ''), /skipped/);
    // The skipped slots do not change what runs.
    assert.deepEqual([...r.values], [...last('lost-update', 'none', { order: [1, 2, 1, 2, 1, 2] }).values]);
    // A valid schedule carries no note and no padded lane.
    const ok = last('lost-update', 'none');
    assert.equal(ok.scheduleNote, '');
    assert.equal(ok.laneRows.length, 2);
    // Hot counter really has T3.
    assert.equal(last('hot-counter', 'none', { order: [3, 3, 3] }).scheduleNote, '');
});

test('each case of the lock decision tree ends at its own leaf, and every row lock request walks the tree', () => {
    const leaves = (scenario, guard) => [...api.dbGuardTrace(scenario, guard, 0)].filter(r => r.flow_op && !r.ops.some(o => /:commit$/.test(o))).map(r => r.lockPath.at(-1));
    const RR = 3;
    assert.deepEqual(leaves('shared-shared', RR), ['free', 'share']);
    assert.deepEqual(leaves('shared-exclusive', RR), ['free', 'wait-readers', 'free']);
    assert.deepEqual(leaves('exclusive-shared', RR), ['free', 'wait-read', 'free']);
    assert.deepEqual(leaves('exclusive-exclusive', RR), ['free', 'wait-write', 'free']);
    assert.deepEqual(leaves('lock-upgrade', RR), ['free', 'share', 'wait-readers', 'deadlocked', 'free']);
    // Read Committed has let the S lock go; with no isolation nobody asks for one.
    assert.deepEqual(leaves('shared-exclusive', 2), ['free', 'free']);
    assert.deepEqual(leaves('shared-exclusive', 0), ['ask', 'ask']);
});

test('slots after the last statement have no effect, and the trace says so', () => {
    const base = [1, 2, 2, 2, 1, 1], at = order => api.dbTrace('non-repeatable-read', 'none', order, 0).at(-1);
    assert.equal(at(base).scheduleNote, '');
    const late = at([...base, 0, 0, 1, 2]);
    assert.match(late.scheduleNote, /slots 9, 10 have no effect: all 6 statements/);
    assert.deepEqual([...late.values], [...at(base).values]);
    // No scenario's own schedule earns the note, under any engine.
    for (const sc of lab.SCENARIOS) for (const engine of Object.keys(lab.ENGINES)) assert.equal(api.dbTrace(sc.id, engine, 0, 0)[0].scheduleNote, '', `${sc.id} ${engine}`);
});

test('a schedule with every slot cleared runs round-robin, not the scenario default', () => {
    const ran = rows => [...rows.slice(1, 7).map(r => r.opref)];
    // Round-robin from T1: T1, T2, T1, T2, … — not the scenario's default T1 T2 T1 T1 T2 T2.
    assert.deepEqual(ran(api.dbTrace('lost-update', 'none', Array(12).fill(0), 0)), ['T1:0', 'T2:0', 'T1:1', 'T2:1', 'T1:2', 'T2:2']);
    assert.deepEqual(ran(api.dbTrace('lost-update', 'none', 0, 0)), ['T1:0', 'T2:0', 'T1:1', 'T1:2', 'T2:1', 'T2:2']);
    assert.equal(api.dbOrderText(0, Array(12).fill(0)), '');
    // No schedule at all still means the scenario's own.
    assert.equal(api.dbOrderText(0, 0), 'T1 T2 T1 T1 T2 T2');
});

const escEnd = (id, load, db = 0) => api.dbEscTrace(id, load, db).at(-1);
const escText = (id, load, db = 0) => [...api.dbEscTrace(id, load, db)].map(r => r.text).join('\n');

test('every escalation case finishes at every size, on both databases, with all locks released', () => {
    for (const c of lab.ESC_CASES) for (let load = 0; load <= lab.limits.ESC_LOADS; load++) for (const db of [0, 1]) {
        const rows = api.dbEscTrace(c.id, load, db), r = rows.at(-1);
        assert.equal(rows.length, lab.limits.FRAMES + 1);
        assert.equal(r.done, 1, `${c.id} ${load} ${db}`);
        assert.equal(r.m_locks, 0);
        assert.deepEqual([r.t1State, r.t2State], ['committed', c.other === 'none' ? 'not here' : 'committed']);
    }
});

test('row locks escalate from 5,000 up, in one transaction, on SQL Server only', () => {
    for (let load = 0; load <= 8; load++) {
        const many = load * 1250 >= 5000;
        for (const id of ['read-rows', 'bulk-update', 'read-to-write']) assert.equal(escEnd(id, load).m_escalations, many ? 1 : 0, `${id} ${load}`);
        assert.equal(escEnd('batches', load).m_escalations, 0);
        for (const c of lab.ESC_CASES) assert.equal(escEnd(c.id, load, 1).m_escalations, 0);
    }
    // Reads end as S on the table, which another reader may join; writes as X, which nobody may.
    assert.match(escText('read-rows', 8), /IS on the table becomes \*\*S\*\*/);
    assert.equal(escEnd('read-rows', 8).m_waits, 0);
    assert.ok(escEnd('bulk-update', 6).m_waits > 0);
    assert.equal(escEnd('bulk-update', 3).m_waits, 0);
    assert.equal(escEnd('bulk-update', 6, 1).m_waits, 0);
    // PostgreSQL's row locks take no lock memory.
    assert.equal(escEnd('bulk-update', 6, 1).m_peak, 2);
});

test('a refused escalation does not wait: the statement goes on and tries again', () => {
    const r = escEnd('busy-table', 7);
    assert.deepEqual([r.m_refused, r.m_escalations, r.m_waits], [2, 1, 0]);
});

test('two transactions that read to write never deadlock, and each case has its running SQL line', () => {
    assert.match(escText('read-to-write', 0), /T2 waits, before it has read anything/);
    for (const c of lab.ESC_CASES) {
        const { source, lines } = lab.renderEscSql(c.id), text = source.split('\n');
        for (const r of api.dbEscTrace(c.id, 6, 0)) if (r.opref) assert.ok(text[lines[r.opref] - 1], `${c.id} ${r.opref}`);
    }
});

test('the isolation level decides whether a read locks and when S is released; X always stays until commit', () => {
    const ways = (level, db = 0) => [...api.dbEscTrace('one-row', 0, db, level)].map(r => r.statePath.join('>')).filter(p => p.includes('>'));
    const [RU, RC, RR, SI, SER] = [0, 1, 2, 3, 4], fresh = ['none>x', 'x>released'], upgrade = ['none>s', 's>x', 'x>released'];
    assert.deepEqual([RU, RC, RR, SI, SER].map(l => ways(l)), [fresh, ['none>s>released', ...fresh], upgrade, fresh, upgrade]);
    // With many rows, a kept S and an X each grow to their own kind of table lock.
    const grown = (id, l) => [...api.dbEscTrace(id, 8, 0, l)].flatMap(r => r.statePath).filter(s => s.startsWith('table'));
    assert.deepEqual([...new Set([...grown('read-rows', RR), ...grown('read-rows', RC)])], ['tableS']);
    assert.deepEqual([...new Set(grown('bulk-update', RC))], ['tableX']);
    // PostgreSQL's plain SELECT locks no row at any level.
    for (const l of [RU, RC, RR, SI, SER]) assert.deepEqual(ways(l, 1), fresh);
    // Only a read that keeps its locks can escalate.
    assert.deepEqual([RU, RC, RR, SI, SER].map(l => api.dbEscTrace('read-rows', 8, 0, l).at(-1).m_escalations), [0, 0, 1, 0, 1]);
    // Writes and update locks do the same at every level.
    for (const id of ['write-rows', 'read-to-write', 'bulk-update', 'busy-table', 'batches']) for (const l of [RU, RC, SI, SER])
        assert.deepEqual([...api.dbEscTrace(id, 6, 0, l)].map(r => r.text), [...api.dbEscTrace(id, 6, 0, RR)].map(r => r.text), `${id} ${l}`);
    for (const c of lab.ESC_CASES) for (let load = 0; load <= 8; load++) for (const l of [RU, RC, RR, SI, SER]) {
        const r = api.dbEscTrace(c.id, load, 0, l).at(-1);
        assert.deepEqual([r.done, r.m_locks], [1, 0], `${c.id} ${load} ${l}`);
    }
});

test('two transactions on one row: the state of the pair, and how it ends, at each level', () => {
    const at = id => lab.SCENARIOS.findIndex(s => s.id === id);
    const way = (id, guard) => [...api.dbGuardTrace(at(id), guard, api.dbOrder(at(id)))].map(r => r.pairPath.join('>')).filter(p => p.includes('>'));
    const [RU, RC, RR, SI, SER] = [1, 2, 3, 4, 5], queue = ['none>x', 'x>xw', 'xw>turn'], lost = 'turn>released>lost';
    assert.deepEqual(way('lock-upgrade', RR), ['none>s', 's>ss', 'ss>ssw', 'ssw>dead>aborted', 'dead>turn', 'turn>released']);
    assert.deepEqual(way('lock-upgrade', SER), way('lock-upgrade', RR));
    assert.deepEqual(way('lock-upgrade', RU), [...queue, lost]);
    assert.deepEqual(way('lock-upgrade', RC), ['none>s>released', 'none>s>released', ...queue, lost]);
    // Two who only write lose nothing: the second never read the first one's row.
    for (const g of [RU, RC, RR]) assert.deepEqual(way('exclusive-exclusive', g), [...queue, 'turn>released']);
    assert.deepEqual(way('lock-upgrade', SI), ['none>x', 'x>xw', 'xw>turn', 'turn>aborted']);
    assert.deepEqual(way('shared-exclusive', RR), ['none>s', 's>sw', 'sw>turn', 'turn>released']);
    assert.deepEqual(way('shared-shared', RR), ['none>s', 's>ss', 'ss>s', 's>released']);
    // The waiter's turn says what it does: it writes, it reads, or (its row changed under a snapshot) it only tries to.
    const turns = (id, guard) => [...api.dbGuardTrace(at(id), guard, api.dbOrder(at(id)))].map(r => r.pairInfo.turn).filter(Boolean);
    assert.deepEqual(turns('lock-upgrade', RR), ['T1 writes, holds X']);
    assert.deepEqual(turns('shared-exclusive', RR), ['T2 is next: write', 'T2 writes, holds X']);
    assert.deepEqual(turns('exclusive-shared', RR), ['T2 is next: read', 'T2 reads, holds S']);
    assert.deepEqual(turns('exclusive-shared', RC), ['T2 is next: read', 'T2 reads']);
    assert.deepEqual(turns('lock-upgrade', SI), ['T2 is next: write', 'T2 tries to write']);
    // Nothing is locked without isolation, so an update is simply lost; and somebody waits exactly when the state says so.
    for (const id of ['shared-shared', 'shared-exclusive', 'exclusive-shared', 'exclusive-exclusive', 'lock-upgrade']) {
        assert.deepEqual(way(id, 0), id === 'lock-upgrade' ? ['none>lost'] : []);
        for (const g of [RU, RC, RR, SI, SER]) for (const r of api.dbGuardTrace(at(id), g, api.dbOrder(at(id))))
            assert.equal(['sw', 'xw', 'ssw'].includes(r.pairPath.at(-1)), r.flow_wait === 1 && !/T\d commits/.test(r.text) && !/Deadlock/.test(r.text), `${id} ${g} t${r.tick}`);
    }
});

test('a slider that changes nothing in a case is explained in the caption, once it is moved', () => {
    const caption = (...args) => api.dbEscCaption(0, api.dbEscTrace(...args), '');
    for (const c of lab.ESC_CASES) assert.equal(caption(c.id, 0, 0, 2), '');
    assert.match(caption('one-row', 6, 0, 2), /uses \*\*one row\*\*/);
    assert.match(caption('bulk-update', 6, 0, 1), /X is kept until commit at every level/);
    assert.match(caption('read-to-write', 0, 0, 1), /U and X are kept/);
    assert.equal(caption('read-rows', 6, 0, 1), '');
    assert.match(caption('read-rows', 6, 1, 1), /FOR SHARE/);
});
