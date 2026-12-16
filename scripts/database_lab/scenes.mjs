// Scene definitions for the database lab. Transaction scenes share one board and one
// trace table (`db`); sliders are the simulation inputs, and steps set them.
import { DB, LAB, SCENARIO, T, slider } from './util.mjs';
import { board, matrix } from './board.mjs';
import { algorithmDag, lockTreeDag } from './algorithms.mjs';
import { escalationScene } from './escalation.mjs';
import { pairStates, PAIR_CAMERA } from './pairs.mjs';
import { anomalyPairs, CONDITIONS_TABLE, LEVELS_TABLE, QUERY_TABLE } from './anomalies.mjs';

const { FRAMES, ORDER_SLOTS } = LAB.limits;

// ── Sliders ──────────────────────────────────────────────────────────────────
const S = {
    frame: () => slider('frame', 'Tick', 0, FRAMES, 0),
    scenario: (id, { label, min = 0, max }) => slider('scenario', label, min, max, SCENARIO[id], { valueExpr: 'dbScenario(scenario)' }),
    // max: the most transactions any scenario of the scene has, so a slot cannot name one that does not exist.
    order: (id, max) => ({ id: 'order', kind: 'tensor', shape: [ORDER_SLOTS], label: 'Schedule: which transaction runs in each slot (0 = skip)', min: 0, max, step: 1,
        default: DB.dbOrder(SCENARIO[id]), reset: true }),
    level: d => slider('level', 'Isolation level', 0, 4, d, { valueExpr: 'dbLevel(level)' }),
    // No isolation, or a textbook level: an anomaly step sets 0, and each of its fix steps a level.
    guard: d => slider('guard', 'Isolation', 0, 5, d, { valueExpr: 'dbGuard(guard)' }),
    profile: d => slider('profile', 'Database', 0, 4, d, { valueExpr: 'dbProfile(profile)' }),
    mechanism: d => slider('mechanism', 'Concurrency control', 0, 4, d, { valueExpr: 'dbMechanism(mechanism)' }),
    retry: d => slider('retry', 'Retry aborted transactions', 0, 1, d, { valueExpr: "retry ? 'yes' : 'no'" }),
};
/** Sliders that move together when a step loads a scenario. */
const load = (scene, id, extra = []) => [S.frame(), S.scenario(id, scene), S.order(id, Math.max(...LAB.SCENARIOS.slice(scene.min ?? 0, scene.max + 1).map(sc => sc.tx.length))), ...extra];
/** What each scene's Scenario slider offers: a prefix of the domain's scenario list (see SCENARIOS there), or from `min` on. */
export const PICK = {
    locks: { label: 'Access', min: SCENARIO['shared-shared'], max: SCENARIO['lock-upgrade'] },
    anomalies: { label: 'Anomaly', max: SCENARIO['write-skew-for-update'] },
    isolation: { label: 'Scenario', max: 8 },
    cc: { label: 'Workload', max: SCENARIO['hot-counter'] },
};

// ── Shared transaction scene builder ─────────────────────────────────────────
// The Code tab follows the scenario: its SQL, marked at the statement running now. (In the isolation scene each session's
// BEGIN also sets the level as the selected database writes it: lineTexts, build_lesson.mjs.)
const SCENARIO_SQL = { fileExpr: "concat('sql-', dbScenarioId(scenario))", lineExpr: `dbSqlLine(scenario, scenario, ${T('opref')})` };
// Or the mechanism: its algorithm, which marks the lines its path went through itself (activeLineExpr), so no line here.
const ALGORITHM = { fileExpr: "concat('algo-', dbFamily(mechanism))", lineExpr: '0' };
function txScene({ id, title, description, markdown, prompt, trace, sliders, steps, extras = [], opening = null, openingCamera, views = [], range, camera, everything, codeRef = SCENARIO_SQL, tickFirst = false }) {
    // `everything`: a view that becomes the opening camera, listed first.
    const allViews = [...(everything ? [everything] : []), { name: 'Board', position: [1, -9, 44], target: [1, -9, 0] }, ...views];
    return {
        id, title, description, markdown, prompt,
        codeRef,
        promptExpr: `dbContext(frame, dataTable('db'), concat('Schedule: ', dbOrderText(scenario, order), '.'))`,
        range: range ?? [[-22, 24], [-17, 13], [-6, 6]],
        camera: camera ?? { position: allViews[0].position, target: allViews[0].target },
        views: allViews,
        stepPlayback: { slider: 'frame', intervalMs: 1100, speedControl: true },
        // Step guidance lives in a data table, not in expression strings, so captions stay pure math.js.
        data: { guides: steps.map(step => ({ id: step.id, text: step.guide })) },
        tableBindings: [{ table: 'db', rowsExpr: trace }],
        elements: [],
        steps: steps.map((step, i) => ({
            id: step.id, title: step.title, description: step.guide,
            descriptionExpr: `dbCaption(frame, dataTable('db'), dataTable('guides', ${i}, 'text')${tickFirst ? ', 1' : ''})`,
            prompt: step.prompt ?? step.guide,
            ...(step.camera ? { camera: step.camera } : {}),
            ...(opening && i < 2 ? { camera: i ? { position: allViews[0].position, target: allViews[0].target } : openingCamera } : {}),
            ...(i === 0 ? { sliders, add: opening ?? [...board(), ...extras, ...(step.add ?? [])] } : {
                ...(step.sliders ? { sliders: step.sliders } : {}),
                // `opening`: what the first step shows in the board's place; the second step swaps the board in.
                ...(opening && i === 1 ? { add: [...board(), ...extras], remove: opening.map(el => ({ id: el.id })) } : step.add ? { add: step.add } : {}),
            }),
            ...(step.remove ? { remove: step.remove.map(id => ({ id })) } : {}),
        })),
    };
}

// ── Shared and exclusive locks ───────────────────────────────────────────────
const MD_LOCKS = `### Shared and exclusive locks

When two transactions use the same row at the same time, the database can make one of them **wait**. It does this with a **lock**: a note that says who is using the row, and how.

| Lock | Taken to | What it says |
|---|---|---|
| **Shared (S)**, or read lock | read a row | others may read it too, nobody may change it |
| **Exclusive (X)**, or write lock | write a row | nobody else may lock it |

**The one rule.** A lock is granted only if it is compatible with the locks other transactions already hold on that row:

| T2 asks for ↓ · T1 holds → | nothing | S | X |
|---|---|---|---|
| **S** (to read) | ✅ granted | ✅ granted | ⏳ waits |
| **X** (to write) | ✅ granted | ⏳ waits | ⏳ waits |

Only **S with S** go together. Locks on **different rows** never conflict here.

**How long is a lock held?** This is what the isolation levels change:

| Level (with locks) | Shared lock | Exclusive lock |
|---|---|---|
| **Read Uncommitted** | not taken | until commit |
| **Read Committed** | only while the statement reads | until commit |
| **Repeatable Read** | until commit | until commit |
| **Serializable** | until commit, and also on the *condition* | until commit |

The exclusive lock is **always** kept until the transaction ends. The shared lock is the part that varies.

**Which statement takes which lock?**

| Statement | Lock |
|---|---|
| \`SELECT\` | shared, in a database that reads with locks |
| \`SELECT … FOR SHARE\` | shared, until commit |
| \`SELECT … FOR UPDATE\` | **exclusive**, although it only reads |
| \`INSERT\`, \`UPDATE\`, \`DELETE\` | exclusive |

**In practice.** PostgreSQL and MySQL/InnoDB normally serve a plain \`SELECT\` from a **snapshot**, without a row lock, so readers and writers do not wait for each other. SQL Server reads with shared locks by default (Azure SQL does not). In all three, **two writers of the same row** still meet at an exclusive lock. Real engines also have more kinds of lock than these two.

**The decision tree** (first step) has every case: follow the questions down to the result. The lit path is the latest request's.

**The state diagrams** (last step) show both transactions together, one diagram per isolation level: who reads, who writes, who waits, and how it ends.

**The board** (the steps between). The *lock table* (lower left) has one line per row: who holds **X**, who holds **S**, and who **waits**. An amber statement is waiting.

> Next scene: the other kinds of lock, and what happens when one statement locks thousands of rows.`;

const RC = 2, RR = 3; // `guard` values
const lockSteps = [
    { id: 'lock-cases', title: 'Every case on one decision tree', scenario: 'shared-exclusive', guard: RR,
        guide: 'Read the tree from the top: **is the row locked by someone else, with which lock, and what do you want?** Each leaf is a result: granted, waits, or deadlock. Press ▶ to light the path of each request, and move **Access** to try another case. The next steps take them one by one.',
        prompt: 'Give the overview before the details. Read the decision tree top down and name its six results: no lock held means granted; S held and S wanted means both read; S held and X wanted means the writer waits; X held means reader or writer waits; two readers who both want X deadlock. Let the learner pick a case with the Access slider and predict the leaf before pressing play.' },
    { id: 'shared-shared', title: 'Shared + shared: both read', guard: RR,
        guide: 'To read A, each transaction takes a **shared (S) lock**. Two shared locks are **compatible**, so T1 and T2 hold one at the same time and nobody waits.',
        prompt: 'Introduce the shared lock: it means others may read the row too but nobody may change it. Point at the lock table, where T1 and T2 both appear under S. Ask the learner why two readers can never harm each other.' },
    { id: 'shared-exclusive', title: 'Shared, then exclusive: the writer waits', guard: RR,
        guide: 'T1 is reading A. To write A, T2 needs an **exclusive (X) lock**, which is compatible with nothing. T2 **waits** until T1 commits and releases its shared lock.',
        prompt: 'Introduce the exclusive lock: needed to write, and compatible with no other lock on the row. Show T2 under waits while T1 holds S, and the X lock granted once T1 commits. Ask what T1 could have seen if T2 had not waited.' },
    { id: 'exclusive-shared', title: 'Exclusive, then shared: the reader waits', guard: RR,
        guide: 'T1 has written A but not committed, and holds the **exclusive lock**. T2 only wants to read, yet it **waits**, then reads the committed 70.',
        prompt: 'Explain why a reader waits for a writer: the new value is not committed and could still be rolled back. Then say that databases with row versions (PostgreSQL, InnoDB) avoid this wait for a plain SELECT by showing the last committed value.' },
    { id: 'exclusive-exclusive', title: 'Exclusive + exclusive: one writer at a time', guard: RR,
        guide: 'Both want to write A. Only one transaction can hold the **exclusive lock**, so T2 **waits** for T1 to commit, then writes 80.',
        prompt: 'Explain that two writers of one row always queue, at every isolation level and in practically every database, including those that read from snapshots. The exclusive lock is kept until commit so that nobody builds on a value that may be rolled back.' },
    { id: 'lock-duration', title: 'How long a shared lock is held', scenario: 'shared-exclusive', guard: RC,
        guide: 'The same read and write as *Shared, then exclusive*, now at **Read Committed**. T1 lets its shared lock go **as soon as it has read**, so T2 does not wait. Move **Isolation** to Repeatable Read: the lock stays until commit, and T2 waits again.',
        prompt: 'Explain that with locking, isolation levels differ mainly in how long shared locks are held: not taken at Read Uncommitted, for one statement at Read Committed, until commit at Repeatable Read. The exclusive lock is held until commit at every level. Ask what T1 would see if it read A a second time here (a non-repeatable read, shown in the next scene).' },
    { id: 'lock-upgrade', title: 'Shared to exclusive: the upgrade deadlock', guard: RR,
        guide: 'Both read A, so both hold a **shared lock**. Now each wants the **exclusive** one, and waits for the other to let go. Neither can: a **deadlock**. The database aborts T2, and T1 goes on.',
        prompt: 'Explain the lock upgrade: a transaction that read a row and now writes it turns S into X, which needs every other S on the row gone. Two upgrades wait for each other. Ask how to avoid it, then reveal SELECT … FOR UPDATE: take the exclusive lock at the read, so the second transaction waits before it has read anything.' },
    { id: 'two-transactions', title: 'When two transactions meet, at each isolation level', scenario: 'lock-upgrade', guard: RR, fromLevel: 1, camera: PAIR_CAMERA,
        guide: 'Now **both transactions together**: each box is what the two of them do on one row, and the lit box is where they are now. Here, at **Repeatable Read**, both read and then both want to write: **deadlock**, so the database **aborts one** and the other goes on. Press ▶, then move **Isolation**. At *Read Committed* there is no way to a deadlock, but one update is lost. At *Snapshot* the second writer is **aborted** too, but without a deadlock: the row has changed. Move **Access** to take another way through the diagram.',
        prompt: 'This is the summary of the scene: the joint state of two transactions on one row, with one state diagram per isolation level, chosen by the Isolation slider. Have the learner play "both read, then both write" at every level and name the ending: a lost update at Read Uncommitted and Read Committed, a deadlock that ends with one of them aborted at Repeatable Read and Serializable, an abort without a deadlock at Snapshot. Keep cause and result apart: the deadlock is why, the abort is how the database ends it. Ask which states exist at one level and not at another, and why (how long S is held decides it). The Access and Schedule sliders take other ways through the same diagram.' },
].map(st => ({ scenario: st.id, ...st }));

// ── Scene 4 · Concurrency anomalies ──────────────────────────────────────────
const MD_ANOMALIES = `### What goes wrong without isolation, and what prevents it

Each scenario is two short transactions and a **schedule**: the order in which their statements reach the database. For every anomaly, the first step shows it with **no isolation at all**: when it happens, which levels allow it and which prevent it. The steps after it each show **one way to prevent it**. There is usually more than one.

${CONDITIONS_TABLE}

**Which levels prevent it.** The **minimum level** is the weakest one that is enough for this schedule. Stronger levels usually prevent it too, sometimes by another mechanism.

${LEVELS_TABLE}

★ the minimum level · ✓ also prevents it · ✗ allows it. *RU* Read Uncommitted, *RC* Read Committed, *RR* Repeatable Read, *Snap* Snapshot, *SER* Serializable.

These are the textbook levels, run by this lab: locks everywhere except **Snapshot**, which keeps versions. They are **not a simple ladder**: Repeatable Read with locks prevents this write skew but not phantoms, and Snapshot the reverse.

**In the query, at Read Committed.** Raising the level is not the only way:

${QUERY_TABLE}

**How each mechanism prevents it**

| Mechanism | What it does | What the other transaction notices |
|---|---|---|
| **Write lock until commit** | nobody else writes the row, or reads it with a lock | it waits |
| **Read lock until commit** | nobody changes what you read | it waits, or a deadlock aborts one |
| **Predicate lock** | nobody adds a row that matches your condition | its insert waits |
| **Snapshot** | you read one past moment | nothing; but a second writer of the same row aborts |
| **In the query** | \`FOR UPDATE\`, one atomic statement, or a check in the \`WHERE\` | it waits, or changes 0 rows |

An abort is not a failure of the fix: the application **retries** the transaction, which then sees the new data.

**The same name, another mechanism**

| Level | PostgreSQL | MySQL / InnoDB | SQL Server |
|---|---|---|---|
| **Read Uncommitted** | runs as Read Committed | dirty reads | dirty reads |
| **Read Committed** | a snapshot per statement | a snapshot per statement | read locks, or a snapshot per statement if enabled |
| **Repeatable Read** | a snapshot: no phantoms, aborts a lost update, allows write skew | a snapshot for plain reads: allows lost updates and write skew | read locks, as here: allows phantoms |
| **Serializable** | a snapshot that also tracks reads, aborts | reads take locks, with index ranges | read locks, with index ranges |

Move the **Isolation** slider to check any level on any schedule. The next scene replays them under a model of each database.

**The board.** *Sessions* (top) shows each transaction's statements: blue ran, **white** is running now, amber is waiting, green committed, red aborted, magenta caused an anomaly. *Storage* (right) shows every version of every row. *Conflict graph* records, for committed transactions, who must come before whom.

**Edit the schedule.** The *Schedule* slider is a row of 12 slots. Hover a cell and set it to 1 or 2 to decide which transaction sends its next statement. Each slot runs **one** statement, so with six statements only the first six filled slots matter. Leftover statements run in turn after the last slot. Change the order and watch whether the anomaly survives.

> The ground truth is the **serializability check** at the end: does *any* one-at-a-time order of the same transactions produce the same reads and the same final table? An anomaly is precisely a schedule where the answer is no.`;

const anomalySteps = [
    { id: 'predict', title: 'Predict', scenario: 'lost-update',
        guide: 'Two withdrawals of 30 and 20 from A = 100 run interleaved. **Predict the final balance**, then press ▶ or step with ▷.',
        prompt: 'Ask the learner to predict the final balance of A after two concurrent withdrawals of 30 and 20 from 100, interleaved R1 R2 W1 W2. Do not reveal the answer until they commit to a number.' },
    ...anomalyPairs,
    { id: 'your-schedule', title: 'Edit the schedule', scenario: 'lost-update', order: [1, 1, 1, 2, 2, 2],
        guide: 'This schedule runs T1 to completion, then T2: **serial**. Pick any scenario, then edit the Schedule cells to find the interleavings that break it.',
        prompt: 'Coach the learner to find, for the selected scenario, the minimal reordering that creates or removes the anomaly. Use the conflict graph and the serializability verdict to justify each answer.' },
];

// ── Scene 5 · Isolation levels ───────────────────────────────────────────────
const MD_ISOLATION = `### Isolation levels on different databases

An isolation level is a promise about **which anomalies cannot happen**. This scene replays the **same anomaly schedules** from the previous scene — what changes is the database underneath. Pick an anomaly, keep its schedule, and move **Isolation level** and **Database**: the same statements now meet locks, snapshots or aborts. Two extra scenarios show the lost update fixed in the query itself (\`FOR UPDATE\`, atomic \`UPDATE\`).

| Level (ANSI / textbook) | Prevents | Typical mechanism |
|---|---|---|
| Read Uncommitted | dirty writes | exclusive write locks held to commit |
| Read Committed | + dirty reads | readers wait for, or skip, uncommitted versions |
| Repeatable Read | + non-repeatable reads, lost updates | shared locks held to commit |
| Snapshot | reads from one consistent snapshot | MVCC + first-updater-wins |
| Serializable | everything | predicate locks, or SSI |

**Setting the level.** Each transaction asks for its level when it starts. The **Code** tab shows the statement for the selected database and level, and it changes as you move the sliders.

**Same names, different products.** The **Database** slider replays the schedule under a model of each product's documented behaviour:

- **PostgreSQL** never shows uncommitted data. *Repeatable Read* is snapshot isolation: a concurrent update aborts with \`40001\`, but **write skew is allowed**. *Serializable* is SSI: it aborts the write skew too.
- **MySQL / InnoDB** *Repeatable Read* (the default) reads a snapshot, but \`UPDATE\` acts on the newest row without a conflict check, so the read-modify-write **lost update succeeds silently**. Use \`SELECT … FOR UPDATE\` or \`SET v = v - 30\`.
- **SQLite** is always serializable: one writer at a time, and a reader whose snapshot is stale cannot become the writer (\`SQLITE_BUSY_SNAPSHOT\`).
- **MongoDB** transactions read a snapshot and abort immediately on a write conflict (\`TransientTransactionError\`); write skew is possible.

The **isolation matrix** (right) runs every anomaly scenario at every level for the selected database. Nothing in it is typed in: each cell is the result of running the engine. ✗ = anomaly happened · *abort* / *deadlock* = prevented by aborting one transaction · *waits* = prevented by blocking · ✓ = prevented without either.

> These are models of documented behaviour, simplified to single-row values and statement-level ticks. They reproduce each product's visible outcome for these schedules, not its internals.`;

const isoSteps = [
    { id: 'ansi', title: 'Lost update: Read Committed is not enough', scenario: 'lost-update', level: 1, profile: 0,
        guide: 'Textbook locking at **Read Committed**: the lost update still happens. Move **Isolation level** to Repeatable Read and replay.',
        prompt: 'Have the learner raise the isolation level one notch at a time on the lost-update schedule and explain what changed: at RR shared locks are held, so the two upgrades deadlock and one transaction aborts.' },
    { id: 'dirty', title: 'Dirty read: Read Committed makes T2 wait', scenario: 'dirty-read', level: 1, profile: 0,
        guide: 'With locking Read Committed, T2\'s read **waits** for T1\'s exclusive lock and then sees the committed value.',
        prompt: 'Contrast the locking way (reader waits) with the MVCC way (reader sees the last committed version without waiting). Switch Database to PostgreSQL to show the MVCC behaviour.' },
    { id: 'rr-phantom', title: 'Phantom read: Repeatable Read is not enough', scenario: 'phantom', level: 2, profile: 0,
        guide: 'Row locks protect existing rows, not **new** ones. Raise the level to Serializable: the insert waits on a predicate lock.',
        prompt: 'Explain predicate (range / next-key) locks and why Repeatable Read under locking still admits phantoms. Then show that a snapshot (level Snapshot) hides the phantom without any lock.' },
    { id: 'pg-write-skew', title: 'Write skew: PostgreSQL needs Serializable', scenario: 'write-skew', level: 2, profile: 1,
        guide: 'PostgreSQL **Repeatable Read** is snapshot isolation: both doctors leave. Switch the level to **Serializable**.',
        prompt: 'Explain why snapshot isolation allows write skew (no write-write conflict) and how SSI detects the rw-antidependency cycle and aborts one transaction with SQLSTATE 40001. Emphasise that the application must retry.' },
    { id: 'mysql-lost-update', title: 'Lost update: InnoDB loses it silently', scenario: 'lost-update', level: 2, profile: 2,
        guide: 'MySQL\'s default **Repeatable Read**: reads come from a snapshot, but UPDATE writes on the newest row. The withdrawal is **lost with no error**.',
        prompt: 'Contrast with PostgreSQL Repeatable Read, which aborts the same schedule. Ask the learner how to fix it in MySQL without changing the isolation level.' },
    { id: 'fixes', title: 'Lost update: fix it in the query', scenario: 'for-update', level: 2, profile: 2,
        guide: '**SELECT … FOR UPDATE** locks the row at read time, so T2 waits and reads 70. Also try *Lost update fixed with an atomic UPDATE*.',
        prompt: 'Compare the three fixes for the lost update: a locking read (pessimistic), an atomic UPDATE computed by the database, and a higher isolation level with retries. Discuss when each is appropriate.' },
    { id: 'sqlite-mongo', title: 'Write skew: SQLite stops it, MongoDB lets it in', scenario: 'write-skew', level: 2, profile: 3,
        guide: '**SQLite** serializes writers, so the second doctor\'s snapshot is stale and it cannot write. Switch Database to **MongoDB**: snapshot reads, and write skew is back.',
        prompt: 'Explain SQLite\'s single-writer design (serializable by construction, low write concurrency) and MongoDB\'s snapshot transactions (no isolation levels; write conflicts abort immediately). Neither uses the ANSI level names meaningfully.' },
    { id: 'matrix', title: 'Every anomaly at every level', scenario: 'write-skew', level: 4, profile: 0,
        guide: 'Each cell ran the engine. Flip **Database** and compare the matrices: where do products differ from the textbook?',
        prompt: 'Walk through the computed isolation matrix for the selected database. Ask the learner to explain two cells that surprise them, using the board to replay those cases.' },
];

// ── Scene 6 · Concurrency control mechanisms ─────────────────────────────────
const MD_CC = `### Concurrency control: wait, abort, or keep versions

Isolation says *what* is promised; concurrency control is *how*. Every mechanism below gives serializable results (except plain snapshot isolation), but they pay in different currencies.

| Mechanism | Conflicts are handled by | Costs |
|---|---|---|
| **Two-phase locking** | waiting for locks; deadlocks abort a victim | blocking, deadlocks, readers block writers |
| **Optimistic (OCC)** | validating at commit; stale readers abort | wasted work under contention |
| **MVCC · snapshot isolation** | versions for readers; first-updater-wins for writers | write skew, old versions to clean up |
| **MVCC · SSI** | SI + dependency tracking; cycles abort at commit | some false-positive aborts |
| **Single writer** | one writer at a time | no write concurrency at all |

Turn on **Retry aborted transactions** to see what an application does after \`40001\` / \`40P01\`: run the whole transaction again (see \`retry.py\` in the **Code** tab).

**In real systems**

- **PostgreSQL** — MVCC with tuple versions in the heap (old ones removed by \`VACUUM\`); row locks for writers; SSI at Serializable; deadlock detector aborts a victim.
- **MySQL / InnoDB** — MVCC through the undo log; record and **next-key (gap) locks** for locking reads and Serializable; a deadlock detector rolls back the smaller transaction.
- **SQLite** — a database-level write lock; in WAL mode readers keep a snapshot and never block the writer.
- **MongoDB (WiredTiger)** — document-level MVCC; a conflicting write aborts with \`WriteConflict\` and the driver's \`withTransaction\` retries.
- **DynamoDB** — no interactive transactions. Optimistic control is a **conditional write** on a version attribute; \`TransactWriteItems\` applies up to 100 actions atomically or cancels them all.
- **Redis** — commands run one at a time; \`WATCH\` + \`MULTI/EXEC\` is optimistic (EXEC fails if a watched key changed), and there is no rollback.

The **mechanism matrix** (right) runs the contention scenarios under every mechanism with retries on: *ticks to finish · aborts · wait ticks*, or ✗ when an anomaly survived.`;

const ccSteps = [
    { id: '2pl', title: 'Two-phase locking and deadlock', scenario: 'deadlock', mechanism: 0, retry: 1,
        guide: 'T1 and T2 lock A and B in **opposite order**. Watch the lock table fill, the wait-for cycle form, and one transaction become the victim.',
        prompt: 'Explain strict two-phase locking: locks grow until commit, then all are released. Show the deadlock in the lock table, why the lock manager must abort one transaction, and how a consistent lock order (always A before B) would avoid it.' },
    { id: 'occ', title: 'Optimistic: validate at commit', scenario: 'hot-counter', mechanism: 1, retry: 1,
        guide: 'Three increments run with **no locks**. Writes stay private (violet) until commit; a stale reader fails validation and retries.',
        prompt: 'Explain OCC read, validate and write phases. Under low contention it never waits; on a hot row most attempts are wasted. Relate to DynamoDB conditional writes and Redis WATCH.' },
    { id: 'mvcc', title: 'MVCC: readers never wait', scenario: 'read-skew', mechanism: 2, retry: 0,
        guide: 'The auditor reads A and B from **one snapshot** while the transfer commits a new version of each. No locks, no waits, no read skew.',
        prompt: 'Explain how version chains let readers see a consistent past state without blocking writers, and what that costs: old versions must be kept until no snapshot needs them (VACUUM, purge).' },
    { id: 'ssi', title: 'Snapshot vs serializable snapshot', scenario: 'write-skew', mechanism: 2, retry: 0,
        guide: 'Snapshot isolation lets the write skew through. Switch **Concurrency control** to SSI: the second commit would close a dependency cycle, so it aborts.',
        prompt: 'Compare SI and SSI on write skew. Explain the rw-antidependency (each read a row the other then wrote) and why SSI aborts at commit rather than blocking.' },
    { id: 'single', title: 'Single writer', scenario: 'lost-update', mechanism: 4, retry: 1,
        guide: 'SQLite-style: one write lock for the whole database. T2 waits for it, then finds its snapshot stale and **must restart**.',
        prompt: 'Explain why a single writer is serializable by construction and when that is the right trade-off (embedded, read-heavy, one process). Contrast write throughput with row-level locking.' },
    { id: 'tradeoffs', title: 'Compare the mechanisms', scenario: 'hot-counter', mechanism: 0, retry: 1,
        guide: 'The matrix shows **ticks · aborts · waits** per scenario and mechanism. Which mechanism would you choose for a hot counter? For read-heavy reports?',
        prompt: 'Interview drill: have the learner pick a mechanism for (a) a hot counter, (b) long read-only reports alongside writes, (c) rare conflicts at high throughput, and justify the choice with the matrix and the board.' },
];

// Right of the storage block (which ends at x = 22), leaving room for the matrix row labels.
// ── Scene 7 · Inside the algorithms ──────────────────────────────────────────
const MD_ALGORITHMS = `### Inside the algorithms

The board shows *what* happens; the flowchart beside it shows *how the algorithm decides*. Every tick, the statement that runs walks a path through the flowchart: the blocks it visits glow, the pipes between them light, and each block says what happened there ("T2 wants X(A); conflicts with S:T1"). Blocks it did not visit show what they are for.

Each step starts with one algorithm; move **Concurrency control** to switch the flowchart (and the simulation) to another, and change the **Workload** and **Schedule** freely. Open the **Code** tab for each algorithm's pseudocode: the lines of every visited block are highlighted, and clicking a block opens its line.

| Algorithm | The decision that matters |
|---|---|
| **Two-phase locking** | *Compatible with held locks?* — if not, wait; and every wait asks *is there a cycle?* |
| **Optimistic (OCC)** | Nothing is decided until commit: *did anything I read change since I started?* |
| **MVCC** | Reads pick a version and never wait; writes ask *did someone commit this row after my snapshot?* SSI adds *would my commit close a dependency cycle?* |
| **Single writer** | *Is the write lock free?* and *is my snapshot still current?* |

> These are teaching sketches of the algorithms. Real engines add many refinements (lock upgrades and intention locks, predicate locks at index granularity, SIREAD locks, group commit, …).`;

// All four flowcharts share one place; each shows only while the slider selects its algorithm.
const FAMILY_OF_MECHANISM = { lock: 'mechanism == 0', occ: 'mechanism == 1', mvcc: 'mechanism == 2 or mechanism == 3', single: 'mechanism == 4' };
// Below the board, aligned with it: the flowchart's left edge is the Sessions block's (x = -17), it spans
// the board's width (see SPAN in algorithms.mjs), and its top row sits under the metrics strip (y = -16.6).
const ALGO_ORIGIN = [-17, -21.5, 0];
const ALGO_DAGS = Object.entries(FAMILY_OF_MECHANISM).map(([family, visibleExpr]) => ({ ...algorithmDag(family, ALGO_ORIGIN), visibleExpr }));
const algoSteps = [
    { id: 'inside-2pl', title: 'Two-phase locking', scenario: 'deadlock', mech: 0, retry: 1,
        guide: 'Each statement requests a lock. Follow **T1** and **T2** to the *Deadlock cycle?* check at tick 6: the answer is yes, so one becomes the victim.',
        prompt: 'Walk through the two-phase locking flowchart tick by tick: lock request, compatibility, grant or wait, and the deadlock check on every wait. At the deadlock tick, ask the learner to predict which transaction is the victim and why the algorithm must abort one.' },
    { id: 'inside-occ', title: 'Optimistic validation', scenario: 'hot-counter', mech: 1, retry: 1,
        guide: 'Reads and writes never wait: writes go to a **private buffer**. At commit, *Changed since?* decides — the first committer wins, the others are thrown away and retried.',
        prompt: 'Explain the OCC read, validate and write phases from the flowchart. Point out how much work is wasted on the hot counter, and ask when OCC is the right choice.' },
    { id: 'inside-si', title: 'MVCC · first-updater-wins', scenario: 'lost-update', mech: 2, retry: 1,
        guide: 'Reads take the *visible version* and never wait. The second writer passes the row lock but fails *Newer commit?* — first-updater-wins aborts it.',
        prompt: 'Use the MVCC flowchart to contrast the read path (version selection, no waiting) with the write path (row lock, first-updater-wins). Ask the learner why the check compares commit time with the snapshot rather than with the read.' },
    { id: 'inside-ssi', title: 'MVCC · the SSI commit check', scenario: 'write-skew', mech: 3, retry: 0,
        guide: 'Write skew passes every write check. Under **SSI** the commit asks *Cycle?* — T2 would close one, so it aborts. Switch to snapshot isolation to see it commit.',
        prompt: 'Explain why write skew passes the first-updater-wins check (different rows) and how the SSI commit check catches it. Have the learner switch the mechanism between snapshot isolation and SSI and compare the commit paths.' },
    { id: 'inside-single', title: 'Single writer', scenario: 'lost-update', mech: 4, retry: 1,
        guide: 'Only one writer at a time. T2 finds the write lock free but its **snapshot stale** — T1 committed since — so it must restart before it may write.',
        prompt: 'Walk through the single-writer flowchart. Explain why a stale snapshot must not become the writer, and contrast this whole-database lock with row locks.' },
].map(st => ({ ...st, sliders: [...load(PICK.cc, st.scenario), S.mechanism(st.mech), S.retry(st.retry)] }));

const MATRIX_ORIGIN = [32, -6, 0];
const LEVEL_LABELS = ['RU', 'RC', 'RR', 'Snap', 'SER'];
const MECH_LABELS = ['2PL', 'OCC', 'SI', 'SSI', '1-writer'];

export const SCENES = [
    () => txScene({
        id: 'locks', title: 'Shared and Exclusive Locks',
        description: 'The two locks everything else builds on: who may read or write a row while someone else is using it, and for how long.',
        markdown: MD_LOCKS,
        prompt: 'You are a patient database-systems mentor, and this is the learner\'s first scene: assume no knowledge of locks or isolation levels. Teach the shared lock, the exclusive lock, the compatibility rule (only shared with shared), how long each is held, and the upgrade deadlock. Use the live lock table as the evidence. Ask whether the second transaction will wait before revealing it. Say that PostgreSQL and InnoDB serve plain reads from a snapshot without a row lock.',
        trace: 'dbGuardTrace(scenario, guard, order)',
        sliders: [...load(PICK.locks, 'shared-exclusive'), S.guard(RR)],
        opening: [lockTreeDag([-10.5, 6, 0])], openingCamera: { position: [0, -4.7, 18.5], target: [0, -4.7, 0] },
        // The last step shows the state diagrams in the board's place. They start at the first level: without isolation nothing is locked.
        steps: lockSteps.map(st => ({ ...st, sliders: [...load(PICK.locks, st.scenario), { ...S.guard(st.guard), min: st.fromLevel ?? 0 }],
            ...(st.id === 'two-transactions' ? { add: pairStates(), remove: board().map(el => el.id) } : {}) })),
        views: [{ name: 'Lock table', position: [-9, -5, 22], target: [-9, -5, 0] }],
    }),
    escalationScene,
    () => txScene({
        id: 'anomalies', title: 'Concurrency Anomalies', tickFirst: true, // long guides: levels and conditions
        description: 'Watch each classic anomaly happen with no isolation, see which levels allow or prevent it, and replay it with each way to prevent it.',
        markdown: MD_ANOMALIES,
        prompt: 'You are a database-systems mentor. Each anomaly is shown with no isolation, then with each distinct way to prevent it: the minimum isolation level, other levels that work by another mechanism, and fixes in the query itself. Never suggest that the minimum level is the only solution, and say when a product\'s level of the same name behaves differently. Ground every claim in the live state (versions, conflict graph, serializability verdict). Ask the learner to predict before revealing. Be precise about the difference between the anomalies, and flag that this is a simplified teaching model.',
        trace: 'dbGuardTrace(scenario, guard, order)',
        sliders: [...load(PICK.anomalies, 'lost-update'), S.guard(0)],
        steps: anomalySteps.map(st => ({ ...st, sliders: [...load(PICK.anomalies, st.scenario), S.guard(st.guard ?? 0)].map(s => (s.id === 'order' && st.order ? { ...s, default: st.order.concat(Array(ORDER_SLOTS - st.order.length).fill(0)) } : s)) })),
    }),
    () => txScene({
        id: 'isolation-levels', title: 'Isolation Levels on Different Databases',
        description: 'Replay the same schedule at each isolation level, under textbook locking and modelled PostgreSQL, MySQL, SQLite and MongoDB.',
        markdown: MD_ISOLATION,
        prompt: 'You are a database-systems mentor preparing the learner for senior system-design interviews. Use the live board and the computed isolation matrix. Distinguish ANSI definitions from product behaviour precisely (PostgreSQL RR = snapshot isolation, InnoDB RR lost update, SQLite single writer, MongoDB snapshot transactions). Always say these are models of documented behaviour.',
        trace: 'dbLevelTrace(scenario, profile, level, order, 0)',
        sliders: [...load(PICK.isolation, 'lost-update'), S.level(1), S.profile(0)],
        steps: isoSteps.map(st => ({ ...st, sliders: [...load(PICK.isolation, st.scenario), S.level(st.level), S.profile(st.profile)] })),
        extras: [matrix({ id: 'iso-matrix', origin: MATRIX_ORIGIN, rows: 7, cols: 5, valueExpr: 'dbMatrix(profile, row, col)', textExpr: 'dbMatrixText(profile, row, col)',
            rowLabelExpr: 'dbMatrixRow(row)', colLabels: LEVEL_LABELS, label: 'Isolation matrix (computed) · selected database',
            prompt: 'Explain this computed isolation matrix for the selected database: each cell ran the anomaly scenario (row) at the isolation level (column). Explain how each cell was prevented or why the anomaly happened.' })],
        views: [{ name: 'Isolation matrix', position: [34, -2, 29], target: [34, -2, 0] }, { name: 'Everything', position: [13, -7, 66], target: [13, -7, 0] }],
        range: [[-22, 46], [-17, 13], [-6, 6]],
    }),
    () => txScene({
        id: 'concurrency-control', title: 'Concurrency Control Mechanisms',
        description: 'Two-phase locking, optimistic validation, MVCC snapshots, SSI and a single writer on the same transactions.',
        markdown: MD_CC,
        prompt: 'You are a database-systems mentor. Compare concurrency-control mechanisms using the live lock table, version chains, waits, aborts and retries. Push the learner to reason about trade-offs under contention, and map each mechanism to real systems (PostgreSQL, InnoDB, SQLite, MongoDB, DynamoDB, Redis) without overstating the model.',
        trace: 'dbMechTrace(scenario, mechanism, order, retry)',
        sliders: [...load(PICK.cc, 'deadlock'), S.mechanism(0), S.retry(1)],
        steps: ccSteps.map(st => ({ ...st, sliders: [...load(PICK.cc, st.scenario), S.mechanism(st.mechanism), S.retry(st.retry)] })),
        extras: [matrix({ id: 'cc-matrix', origin: MATRIX_ORIGIN, rows: 5, cols: 5, valueExpr: 'dbMechMatrix(row, col)', textExpr: 'dbMechMatrixText(row, col)',
            rowLabelExpr: 'dbMechMatrixRow(row)', colLabels: MECH_LABELS, label: 'Mechanisms (computed, retries on): ticks · aborts · waits', cellSize: 2.9,
            prompt: 'Explain this computed comparison: each cell ran the scenario (row) under the mechanism (column) with retries. Relate ticks, aborts and waits to the mechanism, and explain any ✗.' })],
        views: [{ name: 'Mechanism matrix', position: [37, -1, 26], target: [37, -1, 0] }, { name: 'Everything', position: [14, -7, 68], target: [14, -7, 0] }],
        range: [[-22, 48], [-17, 13], [-6, 6]],
    }),
    () => txScene({
        id: 'algorithms', title: 'Inside the Algorithms',
        codeRef: ALGORITHM,
        description: 'Each concurrency-control algorithm as a flowchart: the path every statement takes lights up as the schedule runs.',
        markdown: MD_ALGORITHMS,
        prompt: 'You are a database-internals mentor. The learner sees one concurrency-control algorithm as a flowchart beside the transaction board. Ground every explanation in the highlighted path and the block texts for the current tick. Ask the learner to predict which branch the next statement will take before revealing it. Connect each decision to the pseudocode in the Code tab, and say clearly that these are teaching sketches of the algorithms, not product source code.',
        trace: 'dbMechTrace(scenario, mechanism, order, retry)',
        sliders: [...load(PICK.cc, 'deadlock'), S.mechanism(0), S.retry(1)],
        steps: algoSteps,
        extras: ALGO_DAGS,
        // Distances calibrated by eye in the app (named views): board + flowchart ≈ 52 units tall.
        views: [{ name: 'Algorithm', position: [2.5, ALGO_ORIGIN[1] - 9, 32], target: [2.5, ALGO_ORIGIN[1] - 9, 0] }],
        everything: { name: 'Board + algorithm', position: [2.5, -14, 52], target: [2.5, -14, 0] },
        range: [[-22, 24], [-44, 13], [-6, 6]],
    }),
];
