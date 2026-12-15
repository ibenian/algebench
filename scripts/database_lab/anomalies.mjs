// The anomaly scene's steps: each anomaly with no isolation (when it happens, and which levels allow or prevent it),
// then one step per way to prevent it. Which levels prevent what is never typed in: it is read from the engine, which
// runs the anomaly's own schedule at every textbook level.
import { DB, SCENARIO } from './util.mjs';

const LEVELS = [1, 2, 3, 4, 5].map(guard => ({ guard, name: DB.dbGuard(guard) }));
const RC = 2, RR = 3, SNAPSHOT = 4, SERIALIZABLE = 5;
const happens = (id, guard) => DB.dbGuardTrace(SCENARIO[id], guard, DB.dbOrder(SCENARIO[id])).at(-1).anomalies.length > 0;

/** The textbook levels that allow an anomaly's schedule and those that prevent it, weakest first. */
export function levelsOf(id) {
    return { allowed: LEVELS.filter(l => happens(id, l.guard)), prevented: LEVELS.filter(l => !happens(id, l.guard)) };
}
const names = levels => levels.map(l => l.name).join(', ');
const allowedText = id => names(levelsOf(id).allowed) || 'no real level, only **No isolation**, a lab setting';
function preventedText(id) {
    const [minimum, ...others] = levelsOf(id).prevented;
    return `**${minimum.name}** (the minimum), ${names(others)}`;
}

/**
 * when: the conditions it needs. fixes: one per mechanism; `level` (a guard) replays the anomaly's own schedule, `scenario`
 * runs changed statements at Read Committed, a level that
 * alone would not be enough.
 * The first fix is always the minimum level. `inQuery` is the Doc's summary of the
 * fixes that need no higher level; without one, no database needs any.
 */
export const ANOMALIES = [
    {
        id: 'lost-update', name: 'Lost update', inQuery: '`FOR UPDATE`, atomic `UPDATE`, optimistic compare-and-set',
        levelsNote: 'MySQL\'s Repeatable Read is an exception: it allows it.',
        guide: 'Both read A = 100. T1 writes 70 and commits; T2 then writes 80 from its **stale** read and erases the committed withdrawal.',
        when: 'two transactions read the same row, compute the new value in the application, and write it back, and the second one read before the first committed.',
        prompt: 'Explain the lost update using the live versions: both transactions read 100, T1 commits 70, T2 writes 80 computed from its stale read. Stress that T2 overwrote COMMITTED data, so this is not a dirty write. Explain why Read Committed allows it: its read lock ends with the statement, so nothing protects the value between the read and the write.',
        fixes: [
            { id: 'fix-lost-update', level: RR, title: 'Repeatable Read (minimum level)',
                guide: '**Repeatable Read** holds read locks until commit, so neither can write over the other\'s read. They deadlock, T2 is **aborted**, and its retry would read 70. Serializable prevents it the same way.\n\n- **In practice:** SQL Server works like this. PostgreSQL\'s Repeatable Read aborts T2 from its snapshot instead. MySQL\'s **does not prevent it**: it reads the old value and writes anyway.',
                prompt: 'Explain the mechanism on the same schedule: both hold a shared lock on A, both need the exclusive lock, the deadlock aborts T2, and no committed withdrawal is lost. Stress that the application must retry T2. This is the minimum textbook level, not the only solution. InnoDB Repeatable Read loses the update silently, so there the fix must be in the query (or Serializable).' },
            { id: 'fix-lost-update-snapshot', level: SNAPSHOT, title: 'Snapshot (also prevents it)',
                guide: 'Nobody waits. At its write, T2 finds that A was committed **after its snapshot**, so it is **aborted** (first-updater-wins) and must retry.\n\n- **In practice:** PostgreSQL\'s Repeatable Read does this (error 40001), as do SQL Server\'s Snapshot and MongoDB transactions.',
                prompt: 'Contrast with the previous step: locks stop T2 by a deadlock, a snapshot stops it by a version check at the write. Both readers read freely; the second updater of the same row aborts. Ask why the check would not help if the two wrote different rows (write skew).' },
            { id: 'fix-lost-update-for-update', scenario: 'for-update', title: 'SELECT … FOR UPDATE (in the query)',
                guide: 'At only **Read Committed**, each reads with `FOR UPDATE`, which takes the write lock **at the read**. T2 waits, then reads 70 and writes 50. Nobody aborts.\n\n- **Use it when** the application must decide between the read and the write. Every transaction that does this must lock.\n- **In practice:** PostgreSQL and MySQL have it; SQL Server writes `WITH (UPDLOCK)`; SQLite has no row locks.',
                prompt: 'Explain that FOR UPDATE moves the exclusive lock from the write to the read, so the read-modify-write becomes one protected section and T2 reads the fresh 70. It is not Repeatable Read: it locks only the rows of this query. At PostgreSQL Repeatable Read, T2 would wait and then abort with 40001, because its snapshot is older than the commit. A writer that skips FOR UPDATE on its own read can still lose an update.' },
            { id: 'fix-lost-update-atomic', scenario: 'atomic-update', title: 'Atomic UPDATE (in the query)',
                guide: '`SET v = v - 30` lets the **database** subtract, from the current row, under its write lock. No stale value exists: T2 waits, subtracts from 70, and leaves 50.\n\n- **Use it when** SQL can do the sum. A condition fits too: `AND v >= 30`.\n- **In practice:** it works at the default level of PostgreSQL, MySQL and SQL Server. At PostgreSQL\'s Repeatable Read, T2 aborts instead.',
                prompt: 'Explain that read and write are one statement, so there is no gap and no application copy of the value. It is usually the simplest and fastest fix. With a guard such as AND v >= 30, the application checks the number of changed rows.' },
            { id: 'fix-lost-update-compare-and-set', scenario: 'compare-and-set', title: 'Optimistic concurrency with compare-and-set (in the query)',
                guide: '**Optimistic concurrency:** lock nothing, and check at the write that nothing changed. Each `UPDATE` adds `AND v = ` the value it read. T2 looks for 100 but finds 70: **0 rows change**, so the application rolls back and retries.\n\n- **Use it when** conflicts are rare, or the user thinks between the read and the write: no lock is held.\n- **In practice:** compare a `version` column, not the value, which could change and change back.',
                prompt: 'Explain optimistic concurrency (also called optimistic locking), done here by the application: no lock is kept between read and write; the compare-and-set in the WHERE clause detects the change. Contrast with FOR UPDATE, the pessimistic way. A database can also do it itself, checking everything a transaction read at commit (OCC, in the Concurrency Control scene); this check covers only the row being written. The database reports success with 0 rows changed, so forgetting to check the row count brings the bug back silently. Explain the ABA problem and why a version column that only grows avoids it. It works across requests, where a database transaction would not stay open. At MySQL Repeatable Read the UPDATE still checks the newest row, so it works, but the retry must be a new transaction to see the new value.' },
        ],
    },
    {
        id: 'dirty-write', name: 'Dirty write',
        guide: 'Alice and Bob buy the same car. Bob overwrites Alice\'s **uncommitted** listing; the listing ends up Bob\'s and the invoice Alice\'s.',
        when: 'a transaction writes a row that another has written but not yet committed. It needs a system that lets go of a row before commit.',
        prompt: 'Explain the dirty write: T2 overwrote a value T1 had not committed. Contrast with the lost update (which overwrites committed data via a stale read). Explain why every isolation level, even Read Uncommitted, forbids dirty writes: rollback and multi-row consistency would be meaningless. "No isolation" is a setting of this lab, not a level a database offers. "Read Uncommitted" loosens what a transaction may READ, not what it may write.',
        fixes: [
            { id: 'fix-dirty-write', level: 1, title: 'write locks, at every level (minimum: Read Uncommitted)',
                guide: 'A **write lock** held until commit prevents it. Bob **waits** for Alice, then writes both rows: one buyer, not two. Every level does this; Read Uncommitted loosens only **reads**, so even it is enough.\n\n- **In practice:** no common relational database allows dirty writes at any level, so you never raise the level for this.',
                prompt: 'Explain the mechanism: T1 keeps the exclusive lock on listing until it commits, so T2 waits and then writes both rows. The fix is the write lock, not something special about Read Uncommitted, which is merely the weakest level that has it. Bob still takes over the sale: that is a serial outcome, T1 then T2. To refuse a sold car he needs a check, such as UPDATE ... WHERE buyer IS NULL.' },
            { id: 'fix-dirty-write-snapshot', level: SNAPSHOT, title: 'Snapshot (also prevents it)',
                guide: 'Bob waits for the same write lock. When he gets it, the listing has a commit **newer than his snapshot**, so he is **aborted** instead of overwriting. The car stays Alice\'s.\n\n- **In practice:** PostgreSQL\'s Repeatable Read and SQL Server\'s Snapshot wait, then abort. MongoDB aborts at once, without waiting.',
                prompt: 'Contrast the two outcomes: with locks alone Bob proceeds after the wait and overwrites a committed value; with a snapshot he aborts. Both are serializable: T1 then T2, or T1 alone. Both prevent the dirty write by the write lock; the snapshot adds the first-updater-wins check.' },
        ],
    },
    {
        id: 'dirty-read', name: 'Dirty read',
        guide: 'T2 copies A into a report while T1\'s debit is **uncommitted**. Then T1 rolls back, so the report holds a value that never existed.',
        when: 'a transaction reads a row that another has changed but not yet committed. If the writer rolls back, or changes the row again, the reader acted on a value that never counted.',
        prompt: 'Explain the dirty read: T2 reads an uncommitted version, T1 rolls back, so T2 committed a value that never existed in any committed state. A transaction always sees its OWN uncommitted writes; that is not a dirty read. Read Uncommitted allows it because its reads take no lock.',
        fixes: [
            { id: 'fix-dirty-read', level: RC, title: 'Read Committed (minimum level)',
                guide: 'At **Read Committed** a read needs a short read lock, which T1\'s write lock blocks. T2 **waits** until T1 rolls back, then sees the committed 100. Repeatable Read and Serializable block it the same way.\n\n- **In practice:** SQL Server waits like this by default. PostgreSQL, MySQL and Oracle do not wait: see the next step.',
                prompt: 'Explain the mechanism: the read needs a shared lock, which T1\'s exclusive lock blocks until it ends. The shared lock is released right after the read, which is enough here but not for a non-repeatable read. PostgreSQL treats Read Uncommitted as Read Committed, so it never shows dirty data; InnoDB Read Uncommitted does.' },
            { id: 'fix-dirty-read-snapshot', level: SNAPSHOT, title: 'Snapshot (also prevents it)',
                guide: 'The database keeps **old versions**. T2 reads the last committed A, 100, at once: T1\'s 40 is invisible to it, and nobody waits.\n\n- **In practice:** PostgreSQL, MySQL and Oracle already read committed versions like this at **Read Committed**, with a new snapshot for each statement. They need no higher level for this.',
                prompt: 'Contrast locks (the reader waits for the writer) with versions (the reader sees the last committed version). Snapshot takes one snapshot per transaction; MVCC Read Committed takes one per statement. Either hides uncommitted data. SQL Server does the same at Read Committed when READ_COMMITTED_SNAPSHOT is on.' },
        ],
    },
    {
        id: 'non-repeatable-read', name: 'Non-repeatable read', inQuery: '`FOR SHARE` or `FOR UPDATE`',
        guide: 'T1 reads A twice. T2 commits a change in between, so T1\'s two reads **disagree**: 100, then 70.',
        when: 'a transaction reads the same row twice, and another one changes that row and commits between the reads.',
        prompt: 'Explain the non-repeatable read and when it matters: a report or a decision that reads the same row twice and must see one consistent value. Both values were committed, so Read Committed keeps its promise and still allows this.',
        fixes: [
            { id: 'fix-non-repeatable-read', level: RR, title: 'Repeatable Read (minimum level)',
                guide: '**Repeatable Read** keeps T1\'s read lock until commit. T2\'s write **waits**, so both reads give 100. Read Committed lets go after each read, which leaves the gap. Serializable keeps the lock too.\n\n- **In practice:** SQL Server does this. PostgreSQL and MySQL use a snapshot at this level, so T2 would not wait.',
                prompt: 'Explain the mechanism on the same schedule: the shared lock on A is held to commit, so T2 cannot change A between the reads. The cost is that readers block writers. Ask why Read Committed, which releases the read lock after each statement, is not enough.' },
            { id: 'fix-non-repeatable-read-snapshot', level: SNAPSHOT, title: 'Snapshot (also prevents it)',
                guide: 'T2 changes A and commits **without waiting**, but T1 keeps reading the version from its snapshot: 100 both times.\n\n- **In practice:** this is what PostgreSQL\'s and MySQL\'s **Repeatable Read** run. T1\'s value is consistent, but it may be old by the time T1 uses it.',
                prompt: 'Contrast with the lock: the row does change, T1 just does not see it. That is fine for a report; for a decision that is written back, the stale value must be checked at the write (first-updater-wins) or locked.' },
            { id: 'fix-non-repeatable-read-for-update', scenario: 'locking-reads', title: 'a locking read (in the query)',
                guide: 'At only **Read Committed**, T1 locks the row with its **first read**. T2 waits until T1 commits, so the second read is still 100.\n\n- **Use it when** one or two rows must hold still, not everything you read. Reading once and keeping the value also works.\n- **In practice:** `FOR SHARE` is enough here, and lets others read. In PostgreSQL and MySQL only T2\'s write waits, not its plain read.',
                prompt: 'Explain that a locking read holds its lock until commit at any level, so it gives Repeatable Read for just these rows. The lab draws FOR UPDATE, an exclusive lock; FOR SHARE takes a shared one and allows other readers. In this textbook locking model even T2\'s plain read waits; under MVCC only the write would.' },
        ],
    },
    {
        id: 'read-skew', name: 'Read skew', inQuery: 'one query instead of two',
        guide: 'An auditor sums A + B while a transfer of 20 commits between its two reads. The money appears to **grow**: 50 + 70 = 120.',
        when: 'a transaction reads **different** rows that belong together, in separate statements, and another one changes them all and commits in between.',
        prompt: 'Explain read skew: each individual read was of committed data, but the two reads come from different database states, so the auditor sees 120 instead of 100. No dirty read and no non-repeatable read happened: no row was read twice. Backups and reports suffer from it most.',
        fixes: [
            { id: 'fix-read-skew', level: RR, title: 'Repeatable Read (minimum level)',
                guide: 'T1 keeps its read lock on A, so the transfer\'s write to A **waits** until the audit is done. T1 reads B = 50 and the sum is **100**. Serializable does the same.\n\n- **The cost:** a long audit blocks every transfer it has read past, and can deadlock with them.\n- **In practice:** SQL Server does this; PostgreSQL and MySQL use a snapshot at this level.',
                prompt: 'Explain the mechanism on the same schedule: the transfer cannot change A while T1 holds its shared lock, so it has changed nothing when T1 reads B. With another schedule (the transfer writes B first) the two can deadlock, and one retries.' },
            { id: 'fix-read-skew-snapshot', level: SNAPSHOT, title: 'Snapshot (also prevents it)',
                guide: 'With **Snapshot** every read of T1 comes from one moment. The transfer commits without waiting, and the audit still adds up to **100**.\n\n- **In practice:** usually the better choice for reports and backups. PostgreSQL and MySQL do it at **Repeatable Read**; their Read Committed takes a new snapshot per statement, so it still allows the skew.',
                prompt: 'Explain the fix on the same schedule: T1 took its snapshot before the transfer committed, so it reads the old version of B. Nobody waits. It is not the minimum level, but it avoids blocking writers.' },
            { id: 'fix-read-skew-one-query', scenario: 'one-query', title: 'one query (in the query)',
                guide: 'One `SELECT SUM(v)` reads both accounts, here in the **middle** of the transfer, at only **Read Committed**. T1 waits for the write lock, then sums a finished transfer: **100**.\n\n- **In practice:** safe in PostgreSQL, MySQL and Oracle, where one statement reads one snapshot. With locking Read Committed (SQL Server\'s default) a long scan can still be overtaken, so use a snapshot there.',
                prompt: 'Explain why a single statement helps: there is no gap between two statements for a commit to land in. The guarantee comes from statement-level snapshots. Be careful: the lab runs a statement in one tick, but a real scan under locking Read Committed releases each row lock as it goes, so a transfer can move money from an unread row to one already read.' },
        ],
    },
    {
        id: 'phantom', name: 'Phantom read', inQuery: 'lock a parent row, or a range',
        levelsNote: 'In PostgreSQL and MySQL, Repeatable Read reads a snapshot, so plain reads see no phantoms there either.',
        guide: 'T1 totals the orders twice. T2 **inserts** a new order in between: no existing row changed, yet the total did.',
        when: 'a transaction runs the same **condition** twice, and another one commits a row that starts (or stops) matching it in between. Locks on the rows already found cannot help.',
        prompt: 'Explain the phantom: row-level locks on existing rows cannot stop an insert of a new row matching the predicate, which is why locking Repeatable Read allows it. Ask what would have to be locked instead (the predicate or the index range).',
        fixes: [
            { id: 'fix-phantom', level: SNAPSHOT, title: 'Snapshot (minimum level)',
                guide: 'T2\'s insert commits without waiting, but the new order is **newer than T1\'s snapshot**, so T1 does not see it: 100 both times.\n\n- **In practice:** PostgreSQL\'s **Repeatable Read** is this snapshot, so it has no phantoms. MySQL\'s is too for plain reads, but a later `UPDATE` or locking read in T1 does meet the new row.',
                prompt: 'Explain that the phantom is hidden, not blocked: the order exists, T1 just reads an older state. Snapshot is the lowest level on this slider that does it, but a snapshot does not stop a decision based on the old set of rows (write skew). The ANSI definition of Repeatable Read permits phantoms; PostgreSQL\'s is stronger than it has to be.' },
            { id: 'fix-phantom-serializable', level: SERIALIZABLE, title: 'Serializable (also prevents it)',
                guide: '**Serializable** locks the condition itself, not only the rows found. T2\'s insert **waits**, so both totals are 100.\n\n- **Why go higher:** the orders really do hold still, so T1 may also **act** on its total.\n- **In practice:** SQL Server and MySQL lock ranges of an index; PostgreSQL does not wait, but aborts one transaction if the result could not be serial.',
                prompt: 'Explain the mechanism on the same schedule: T1 takes a predicate lock on every order, present or not, so the insert waits. Have the learner try Repeatable Read (the phantom returns). InnoDB approximates the predicate with next-key locks and SQL Server with key-range locks, so without a fitting index far more rows are locked.' },
            { id: 'fix-phantom-parent-lock', scenario: 'parent-lock', title: 'lock a parent row (in the query)',
                guide: 'You cannot lock a row that is not there, so both lock one that is: the header row `day`. At only **Read Committed**, T2 **waits** before it may insert.\n\n- **Use it when** the rows have a natural parent: a day, an account, a room. Every writer must lock it first.\n- **In practice:** works in any database with row locks. In MySQL\'s Repeatable Read, `SELECT … FOR UPDATE` on an indexed range blocks inserts by itself.',
                prompt: 'Explain materializing the conflict: an existing row stands for the whole set, so an insert conflicts with the reader through it. It depends on discipline: an INSERT that does not lock the parent still creates a phantom. PostgreSQL FOR UPDATE locks only rows that exist, so there a range lock is not available and the parent row (or an exclusion constraint, or an advisory lock) is the tool.' },
        ],
    },
    {
        id: 'write-skew', name: 'Write skew', inQuery: '`FOR UPDATE` on every row checked',
        guide: 'Each doctor checks "two on call", sees 2, and goes off call. They wrote **different rows**, and now nobody is on call.',
        when: 'two transactions check a rule over the same rows, then each changes a **different** one of them. Nothing collides, so a snapshot\'s write check finds nothing.',
        prompt: 'Explain write skew: no row was written by both transactions, so no lost update or dirty write; each check was valid when made, but the combination breaks the invariant. Point to the rw-rw cycle in the conflict graph. Stress that the levels are not a simple ladder: on this schedule Repeatable Read with locks prevents it while Snapshot, further right on the slider, allows it.',
        levelsNote: 'Snapshot is further along the slider, yet allows it, and so does Repeatable Read in PostgreSQL and MySQL, where it reads a snapshot.',
        fixes: [
            { id: 'fix-write-skew', level: RR, title: 'Repeatable Read with locks (minimum level here)',
                guide: 'Each keeps read locks on **both** rows it checked, so each blocks the other\'s write. They deadlock, T2 is **aborted**, and one doctor stays on call.\n\n- **Only with locks:** PostgreSQL\'s and MySQL\'s Repeatable Read reads a snapshot, so both doctors leave.\n- **Only for rows that exist:** if the rule could be broken by an **insert**, this level is not enough.',
                prompt: 'Explain the mechanism on the same schedule: each transaction holds shared locks on the rows it checked, so the writes block each other and the deadlock aborts T2. This is the minimum for this schedule under textbook locking (SQL Server behaves so). It does not carry over to products whose Repeatable Read is a snapshot, nor to rules that an inserted row can break (two bookings of one room).' },
            { id: 'fix-write-skew-serializable', level: SERIALIZABLE, title: 'Serializable (prevents every form)',
                guide: '**Serializable** protects everything each doctor **read**, including rows that do not exist yet. Here it also ends with T2 **aborted**; be ready to retry.\n\n- **In practice:** the level to ask for in PostgreSQL, which tracks reads and aborts with 40001 (SSI), and in MySQL, which locks reads. Oracle\'s Serializable is really a snapshot, so it **allows** write skew.',
                prompt: 'Explain that Serializable is the only level whose promise covers write skew in all its forms. Textbook: predicate locks. PostgreSQL: SSI, nobody waits, a commit that would close a dependency cycle aborts. Have the learner set the slider to Snapshot: the skew is back, because the two wrote different rows. The next scene replays this under PostgreSQL.' },
            { id: 'fix-write-skew-for-update', scenario: 'write-skew-for-update', title: 'SELECT … FOR UPDATE (in the query)',
                guide: 'At only **Read Committed**, each locks **every row it checks**. T2 waits, then counts again: 1 on call, so its own check fails and Bob stays. Nobody aborts in error.\n\n- **Use it when** the rows of the rule exist and are few. If an insert could break the rule, lock a parent row or use Serializable.\n- **In practice:** read the rows and count in the application: PostgreSQL rejects `FOR UPDATE` with `SUM`.',
                prompt: 'Explain that the lock makes the check and the write one protected section: T2 rereads after T1 commits and its application check rejects the change. It must lock all the rows checked, not only the one it will write. At PostgreSQL Repeatable Read, T2 would abort with 40001 after the wait instead of rereading.' },
        ],
    },
];

const problemGuide = a => `${a.guide}\n\n- **When:** ${a.when}\n- **Allowed by:** ${allowedText(a.id)}.\n- **Prevented by:** ${preventedText(a.id)}.${a.levelsNote ? ' ' + a.levelsNote : ''}`;
const problemPrompt = a => `${a.prompt} Textbook levels that allow it: ${names(levelsOf(a.id).allowed) || 'none'}; that prevent it: ${names(levelsOf(a.id).prevented)}. The next steps show ${a.fixes.length} ways to prevent it; ask the learner to guess one first.`;

/** Each anomaly's problem step, then its fixes. */
export const anomalyPairs = ANOMALIES.flatMap(a => [
    { id: a.id, title: a.name, scenario: a.id, guide: problemGuide(a), prompt: problemPrompt(a) },
    ...a.fixes.map(f => ({ id: f.id, title: `${a.name}: ${f.title}`, scenario: f.scenario ?? a.id, guard: f.level ?? RC, guide: f.guide, prompt: f.prompt })),
]);

// The Doc's tables, from the same data.
export const CONDITIONS_TABLE = ['| Anomaly | When it happens |', '|---|---|',
    ...ANOMALIES.map(a => `| **${a.name}** | ${a.when[0].toUpperCase() + a.when.slice(1)} |`)].join('\n');
const SHORT = ['RU', 'RC', 'RR', 'Snap', 'SER'];
/** Every level for every anomaly: ✗ allows it, ✓ prevents it, ★ the minimum. */
export const LEVELS_TABLE = [`| Anomaly | ${SHORT.join(' | ')} |`, `|---|${SHORT.map(() => ':-:|').join('')}`,
    ...ANOMALIES.map(a => {
        const { allowed, prevented: [minimum] } = levelsOf(a.id);
        return `| **${a.name}** | ${LEVELS.map(l => (allowed.includes(l) ? '✗' : l === minimum ? '★' : '✓')).join(' | ')} |`;
    })].join('\n');
export const QUERY_TABLE = ['| Anomaly | Fix without a higher level |', '|---|---|',
    ...ANOMALIES.filter(a => a.inQuery).map(a => `| **${a.name}** | ${a.inQuery} |`)].join('\n');
