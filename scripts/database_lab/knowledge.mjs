// The lesson's Knowledge Graph: the ideas it teaches, where, and how they connect. Every concept takes its definition from
// the glossary. Steps are named by id and resolved at build time, so adding a step moves nothing. The ids `cs.*` and
// `sysd.*` are the ones other lessons use for the same idea: the graph joins lessons by id.

/** [id, label, category, glossary key, the steps that teach it ('scene/step')] */
const CONCEPTS = [
    ['db.transaction', 'Transaction', 'concept', 'Transaction', ['locks/two-transactions', 'anomalies/predict']],
    ['db.commit', 'Commit and Rollback', 'concept', 'Commit', ['locks/shared-exclusive', 'anomalies/dirty-read']],
    ['db.schedule', 'Schedule', 'concept', 'Schedule', ['anomalies/your-schedule', 'anomalies/predict']],
    ['db.serializability', 'Serializability', 'invariant', 'Serializable', ['anomalies/your-schedule', 'anomalies/fix-write-skew-serializable', 'isolation-levels/matrix']],
    ['db.conflict-graph', 'Conflict Graph', 'analysis', 'Conflict graph', ['concurrency-control/ssi', 'anomalies/your-schedule', 'algorithms/inside-ssi']],
    ['db.concurrency-control', 'Concurrency Control', 'concept', 'Concurrency control', ['concurrency-control/tradeoffs', 'concurrency-control/2pl', 'concurrency-control/occ', 'concurrency-control/mvcc']],
    // Locks
    ['db.row-lock', 'Row Lock', 'concept', 'Row lock', ['locks/lock-cases', 'lock-escalation/many-rows']],
    ['db.shared-lock', 'Shared Lock', 'concept', 'Shared lock', ['locks/shared-shared', 'locks/shared-exclusive', 'locks/lock-duration', 'lock-escalation/read-lock']],
    ['db.exclusive-lock', 'Exclusive Lock', 'concept', 'Exclusive lock', ['locks/exclusive-exclusive', 'locks/exclusive-shared', 'locks/shared-exclusive']],
    ['db.update-lock', 'Update Lock', 'technique', 'Update lock', ['lock-escalation/update-lock', 'lock-escalation/which-lock']],
    ['db.intent-lock', 'Intent Lock', 'technique', 'Intent lock', ['lock-escalation/intent-lock', 'lock-escalation/read-lock', 'lock-escalation/escalation-refused']],
    ['db.table-lock', 'Table Lock', 'concept', 'Table lock', ['lock-escalation/escalation', 'lock-escalation/intent-lock']],
    ['db.predicate-lock', 'Predicate Lock', 'technique', 'Predicate lock', ['isolation-levels/rr-phantom', 'anomalies/fix-phantom-serializable']],
    ['db.lock-upgrade', 'Lock Upgrade', 'concept', 'Lock upgrade', ['locks/lock-upgrade', 'lock-escalation/lock-states']],
    ['db.lock-escalation', 'Lock Escalation', 'technique', 'Lock escalation', ['lock-escalation/escalation', 'lock-escalation/which-lock', 'lock-escalation/escalation-refused', 'lock-escalation/never-escalates']],
    ['db.batching', 'Working in Batches', 'technique', 'Working in batches', ['lock-escalation/in-batches']],
    ['cs.deadlock', 'Deadlock', 'problem', 'Deadlock', ['locks/lock-upgrade', 'concurrency-control/2pl', 'algorithms/inside-2pl', 'locks/two-transactions']],
    ['db.wait-for-graph', 'Wait-For Graph', 'analysis', 'Wait-for graph', ['concurrency-control/2pl', 'algorithms/inside-2pl']],
    // Anomalies
    ['db.anomaly', 'Concurrency Anomaly', 'problem', 'Concurrency anomaly', ['anomalies/predict', 'isolation-levels/matrix']],
    ['cs.lost-update', 'Lost Update', 'problem', 'Lost update', ['anomalies/lost-update', 'anomalies/fix-lost-update', 'isolation-levels/ansi', 'isolation-levels/mysql-lost-update']],
    ['db.dirty-write', 'Dirty Write', 'problem', 'Dirty write', ['anomalies/dirty-write', 'anomalies/fix-dirty-write']],
    ['db.dirty-read', 'Dirty Read', 'problem', 'Dirty read', ['anomalies/dirty-read', 'anomalies/fix-dirty-read', 'isolation-levels/dirty']],
    ['db.non-repeatable-read', 'Non-Repeatable Read', 'problem', 'Non-repeatable read', ['anomalies/non-repeatable-read', 'anomalies/fix-non-repeatable-read', 'anomalies/fix-non-repeatable-read-snapshot']],
    ['db.read-skew', 'Read Skew', 'problem', 'Read skew', ['anomalies/read-skew', 'anomalies/fix-read-skew', 'anomalies/fix-read-skew-snapshot', 'anomalies/fix-read-skew-one-query']],
    ['db.phantom-read', 'Phantom Read', 'problem', 'Phantom', ['anomalies/phantom', 'anomalies/fix-phantom', 'isolation-levels/rr-phantom']],
    ['db.write-skew', 'Write Skew', 'problem', 'Write skew', ['anomalies/write-skew', 'anomalies/fix-write-skew', 'isolation-levels/pg-write-skew', 'isolation-levels/sqlite-mongo']],
    // Isolation levels
    ['db.isolation-level', 'Isolation Level', 'concept', 'Isolation level', ['isolation-levels/matrix', 'isolation-levels/ansi', 'lock-escalation/lock-states', 'locks/two-transactions']],
    ['db.read-uncommitted', 'Read Uncommitted', 'concept', 'Read Uncommitted', ['anomalies/fix-dirty-write', 'lock-escalation/lock-states']],
    ['db.read-committed', 'Read Committed', 'concept', 'Read Committed', ['anomalies/fix-dirty-read', 'locks/lock-duration', 'isolation-levels/ansi', 'isolation-levels/dirty']],
    ['db.repeatable-read', 'Repeatable Read', 'concept', 'Repeatable Read', ['anomalies/fix-non-repeatable-read', 'anomalies/fix-lost-update', 'locks/lock-duration', 'isolation-levels/rr-phantom']],
    ['db.snapshot-isolation', 'Snapshot Isolation', 'technique', 'Snapshot isolation', ['anomalies/fix-phantom', 'anomalies/fix-lost-update-snapshot', 'isolation-levels/pg-write-skew', 'algorithms/inside-si']],
    // Mechanisms
    ['db.two-phase-locking', 'Two-Phase Locking', 'technique', 'Two-phase locking', ['concurrency-control/2pl', 'algorithms/inside-2pl']],
    ['db.occ', 'Optimistic Concurrency Control', 'technique', 'OCC', ['concurrency-control/occ', 'algorithms/inside-occ', 'anomalies/fix-lost-update-compare-and-set']],
    ['db.mvcc', 'MVCC', 'technique', 'MVCC', ['concurrency-control/mvcc', 'algorithms/inside-si', 'anomalies/fix-dirty-read-snapshot']],
    ['db.row-version', 'Row Version', 'concept', 'Row version', ['concurrency-control/mvcc', 'anomalies/fix-dirty-read-snapshot']],
    ['db.ssi', 'Serializable Snapshot Isolation', 'technique', 'SSI', ['concurrency-control/ssi', 'algorithms/inside-ssi', 'isolation-levels/pg-write-skew']],
    ['db.single-writer', 'Single Writer', 'technique', 'Single writer', ['concurrency-control/single', 'algorithms/inside-single', 'isolation-levels/sqlite-mongo']],
    ['db.first-updater-wins', 'First-Updater-Wins', 'technique', 'First-updater-wins', ['algorithms/inside-si', 'anomalies/fix-lost-update-snapshot', 'anomalies/fix-dirty-write-snapshot']],
    // Fixes in the query, and what the application does
    ['db.read-modify-write', 'Read-Modify-Write', 'concept', 'Read-modify-write', ['anomalies/lost-update']],
    ['db.for-update', 'SELECT … FOR UPDATE', 'technique', 'SELECT … FOR UPDATE', ['anomalies/fix-lost-update-for-update', 'anomalies/fix-non-repeatable-read-for-update', 'anomalies/fix-write-skew-for-update', 'isolation-levels/fixes']],
    ['db.atomic-update', 'Atomic UPDATE', 'technique', 'Atomic UPDATE', ['anomalies/fix-lost-update-atomic', 'isolation-levels/fixes']],
    ['db.compare-and-set', 'Compare-and-Set', 'technique', 'Compare-and-set', ['anomalies/fix-lost-update-compare-and-set']],
    ['db.parent-row-lock', 'Parent-Row Lock', 'technique', 'Parent-row lock', ['anomalies/fix-phantom-parent-lock']],
    ['sysd.retry', 'Retry', 'technique', 'Retry', ['anomalies/fix-lost-update-snapshot', 'concurrency-control/occ', 'algorithms/inside-occ']],
    ['cs.lock-contention', 'Lock Contention', 'analysis', 'Lock contention', ['concurrency-control/tradeoffs', 'lock-escalation/escalation']],
];

/** [source, type, target, why]: read "source type target". */
const RELATIONS = [
    ['db.commit', 'part-of', 'db.transaction', 'A transaction ends with one or the other: all of its changes, or none.'],
    ['db.transaction', 'part-of', 'db.schedule', 'A schedule interleaves the statements of several transactions.'],
    ['db.conflict-graph', 'related-to', 'db.schedule', 'One graph per schedule: an arrow for each pair of conflicting statements.'],
    ['db.serializability', 'analyzed-by', 'db.conflict-graph', 'A cycle means that no one-at-a-time order explains the result.'],
    ['db.concurrency-control', 'uses', 'db.transaction', 'It decides which transaction may go on, wait, or must abort.'],
    ['db.isolation-level', 'related-to', 'db.concurrency-control', 'The level is the promise; concurrency control is how the database keeps it.'],
    ['db.anomaly', 'related-to', 'db.serializability', 'An anomaly is a result that no one-at-a-time order could give.'],
    ['db.isolation-level', 'solves', 'db.anomaly', 'Each level rules out some anomalies and allows the rest.'],

    ['db.shared-lock', 'specializes', 'db.row-lock', 'To read: others may read too.'],
    ['db.exclusive-lock', 'specializes', 'db.row-lock', 'To write: nobody else may lock the row.'],
    ['db.update-lock', 'specializes', 'db.row-lock', 'To read now and write next.'],
    ['db.shared-lock', 'prerequisite-of', 'db.lock-upgrade'],
    ['db.exclusive-lock', 'prerequisite-of', 'db.lock-upgrade'],
    ['db.lock-upgrade', 'related-to', 'cs.deadlock', 'Two readers that both upgrade wait for each other.'],
    ['db.update-lock', 'solves', 'cs.deadlock', 'Only one transaction may plan to write, so the upgrade deadlock cannot happen. Others still can.'],
    ['db.intent-lock', 'related-to', 'db.row-lock', 'It tells the table that some of its rows are locked.'],
    ['db.intent-lock', 'related-to', 'db.table-lock', 'Whoever wants the whole table checks this one lock, not every row.'],
    ['db.lock-escalation', 'uses', 'db.table-lock', 'Many row locks become one lock on the table.'],
    ['db.row-lock', 'prerequisite-of', 'db.lock-escalation'],
    ['db.lock-escalation', 'related-to', 'cs.lock-contention', 'It saves memory, but makes others wait for rows it never touched.'],
    ['db.batching', 'related-to', 'db.lock-escalation', 'Small batches stay under the limit, so it never starts.'],
    ['db.batching', 'solves', 'cs.lock-contention', 'A commit after each batch frees its locks early.'],
    ['cs.deadlock', 'analyzed-by', 'db.wait-for-graph', 'A cycle of waits is a deadlock; one transaction in it is aborted.'],
    ['sysd.retry', 'related-to', 'cs.deadlock', 'The aborted transaction must be run again by the application.'],

    ...['cs.lost-update', 'db.dirty-write', 'db.dirty-read', 'db.non-repeatable-read', 'db.read-skew', 'db.phantom-read', 'db.write-skew'].map(a => [a, 'specializes', 'db.anomaly']),
    ['db.read-modify-write', 'related-to', 'cs.lost-update', 'Two of them overlapping on one row is how an update gets lost.'],
    ['db.read-skew', 'related-to', 'db.non-repeatable-read', 'The same cause, seen across two rows instead of one.'],

    ...['db.read-uncommitted', 'db.read-committed', 'db.repeatable-read'].map(l => [l, 'specializes', 'db.isolation-level']),
    ['db.serializability', 'related-to', 'db.isolation-level', 'What the strongest level, Serializable, promises.'],
    ['db.snapshot-isolation', 'related-to', 'db.isolation-level', 'SQL Server offers it as a level of its own; PostgreSQL\'s Repeatable Read is this.'],
    ['db.read-uncommitted', 'solves', 'db.dirty-write', 'Even the weakest level keeps write locks until commit.'],
    ['db.read-committed', 'solves', 'db.dirty-read'],
    ['db.repeatable-read', 'solves', 'db.non-repeatable-read'],
    ['db.repeatable-read', 'solves', 'cs.lost-update', 'With locks, or with first-updater-wins as in PostgreSQL. MySQL\'s loses the update silently.'],
    ['db.repeatable-read', 'solves', 'db.read-skew'],
    ['db.snapshot-isolation', 'solves', 'db.read-skew', 'Every read comes from one moment.'],
    ['db.snapshot-isolation', 'solves', 'db.phantom-read', 'New rows are newer than the snapshot, so reads do not see them.'],
    ['db.snapshot-isolation', 'related-to', 'db.write-skew', 'It allows write skew: the two transactions write different rows.'],
    ['db.ssi', 'solves', 'db.write-skew'],

    ['db.two-phase-locking', 'specializes', 'db.concurrency-control', 'Wait first: lock before touching a row.'],
    ['db.occ', 'specializes', 'db.concurrency-control', 'Run first, check at commit.'],
    ['db.mvcc', 'specializes', 'db.concurrency-control', 'Keep old versions, so readers never wait.'],
    ['db.single-writer', 'specializes', 'db.concurrency-control', 'One write lock for the whole database.'],
    ['db.two-phase-locking', 'uses', 'db.shared-lock'],
    ['db.two-phase-locking', 'uses', 'db.exclusive-lock'],
    ['db.two-phase-locking', 'uses', 'db.predicate-lock', 'Needed to stop phantoms.'],
    ['db.two-phase-locking', 'maintains', 'db.serializability'],
    ['db.two-phase-locking', 'related-to', 'cs.deadlock', 'The price of waiting while holding locks.'],
    ['db.predicate-lock', 'solves', 'db.phantom-read', 'It locks the condition, so also the rows that do not exist yet.'],
    ['db.mvcc', 'uses', 'db.row-version'],
    ['db.snapshot-isolation', 'uses', 'db.mvcc'],
    ['db.snapshot-isolation', 'uses', 'db.first-updater-wins'],
    ['db.first-updater-wins', 'solves', 'cs.lost-update', 'The second writer is aborted instead of overwriting.'],
    ['db.ssi', 'specializes', 'db.snapshot-isolation', 'Adds a check for dependency cycles.'],
    ['db.ssi', 'uses', 'db.conflict-graph', 'It aborts a transaction that would close a cycle.'],
    ['db.ssi', 'maintains', 'db.serializability'],
    ['db.occ', 'uses', 'sysd.retry', 'A transaction that fails its check is run again.'],
    ['db.first-updater-wins', 'uses', 'sysd.retry'],
    ['db.occ', 'related-to', 'cs.lock-contention', 'No waiting, but on a busy row most of the work is thrown away.'],

    ['db.for-update', 'uses', 'db.exclusive-lock', 'Takes the write lock at the read.'],
    ['db.for-update', 'solves', 'cs.lost-update'],
    ['db.for-update', 'solves', 'db.write-skew', 'Only when the rows of the rule already exist.'],
    ['db.atomic-update', 'solves', 'cs.lost-update', 'The database reads and writes in one statement, so no value goes stale.'],
    ['db.compare-and-set', 'solves', 'cs.lost-update', 'The write applies only if the row is unchanged.'],
    ['db.compare-and-set', 'related-to', 'db.occ', 'The same idea, for one row and written in the query.'],
    ['db.parent-row-lock', 'uses', 'db.for-update'],
    ['db.parent-row-lock', 'solves', 'db.phantom-read', 'Both lock a row that does exist, so the insert waits.'],
];

/** The lesson's `knowledgeGraph` block. A step that is not there stops the build. */
export function knowledgeGraph(scenes) {
    const place = path => {
        const [sceneId, stepId] = path.split('/'), scene = scenes.findIndex(s => s.id === sceneId);
        const step = scenes[scene]?.steps.findIndex(s => s.id === stepId) ?? -1;
        if (step < 0) throw new Error(`knowledge graph: no step ${path}`);
        return { scene, step, label: scenes[scene].steps[step].title };
    };
    return {
        mainConcept: 'db.isolation-level',
        concepts: CONCEPTS.map(([id, label, category, glossary, steps]) => ({ id, label, category, glossary, refs: steps.map(place) })),
        relations: RELATIONS.map(([source, type, target, description]) => ({ source, target, type, ...(description ? { description } : {}) })),
    };
}
