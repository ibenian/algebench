// "Lock Types and Escalation": which lock a statement takes on its rows and on the table, and when many row locks become
// one lock on the table. Its own small model (dbEscTrace in the domain) and board: one table of 10,000 rows.
import { DB, LAB, T, slider, codeColorMap } from './util.mjs';
import { decisionDag, GRANTED, WAITS } from './algorithms.mjs';
import { escalationPicture } from './sqlpictures.mjs';

const { FRAMES, ESC_LOADS, ESC_COLS } = LAB.limits;
const CASE = Object.fromEntries(LAB.ESC_CASES.map((c, i) => [c.id, i]));
const [SQLSERVER, POSTGRES] = [0, 1], REPEATABLE_READ = 2;

export const ESC_TREE = {
    blocks: [
        ['ask', 'A statement runs', 'ask', [1.5, 0], 'client', 'what does it do?'],
        ['read', 'READS', 'take-read', [0, 1], 'processor', 'S on rows, IS on table'],
        ['update', 'READS, WILL WRITE', 'take-update', [1, 1], 'processor', 'U on rows, IX on table'],
        ['write', 'WRITES', 'take-write', [2, 1], 'processor', 'X on rows, IX on table'],
        ['whole', 'ONE TABLE LOCK', 'take-table', [3, 1], 'store', 'asks for the whole table'],
        ['many', '5,000 row locks?', 'many?', [1, 2], 'gateway', 'by one statement'],
        ['stay', 'KEEPS ROW LOCKS', 'stay', [0, 3], 'store', 'other rows stay free', GRANTED],
        ['others', 'Others in the way?', 'others?', [2, 3], 'gateway', 'a conflicting table lock'],
        ['escalated', 'ESCALATED', 'escalated', [1, 4], 'worker', 'one lock, whole table', WAITS],
        ['refused', 'REFUSED', 'refused', [3, 4], 'store', 'again after 1,250 more', GRANTED],
    ],
    edges: [
        ['ask', 's', 'read', 'n'], ['ask', 's', 'update', 'n'], ['ask', 's', 'write', 'n'], ['ask', 's', 'whole', 'n'],
        ['read', 's', 'many', 'n'], ['update', 's', 'many', 'n'], ['write', 's', 'many', 'n'],
        ['many', 's', 'stay', 'n', 'no'], ['many', 's', 'others', 'n', 'yes'], ['others', 's', 'escalated', 'n', 'no'], ['others', 's', 'refused', 'n', 'yes'],
    ],
};
const tree = () => decisionDag(ESC_TREE, [-10.5, 6, 0], { id: 'esc-tree', label: 'Which lock, and when it escalates',
    prompt: 'Explain this decision tree of SQL Server locking. First, what the statement does decides its lock on each row (S to read, U to read and then write, X to write) and its intent lock on the table (IS or IX), or it asks for the whole table at once. Second, once one statement holds 5,000 row locks on the table, the database tries to replace them with one table lock; that succeeds unless another transaction holds a conflicting lock on the table. Walk the highlighted path.' });

// T1's lock on its rows as a state diagram (row.statePath), one per isolation level: only the changes that level has,
// read from the engine over every case and amount of rows. Here is only where a state or an arrow is drawn, and its words.
export const LEVELS = [0, 1, 2, 3, 4].map(n => DB.dbLevel(n));
const READ_COMMITTED = LEVELS.indexOf('Read Committed'), SNAPSHOT = LEVELS.indexOf('Snapshot');
const STATE_BLOCKS = [
    ['none', 'NO LOCK', 'none', [1.5, 0], 'client', 'nothing locked'],
    ['u', 'U', 'u', [1.5, 1], 'processor', 'until it writes'],
    ['s', 'S', 's', [0.5, 2], 'processor', 'until commit'],
    ['aborted', 'ABORTED', 'aborted', [0.5, 2], 'store', 'the row changed since', '#e0675a'],
    ['x', 'X', 'x', [2.5, 2], 'processor', 'until commit, always'],
    ['tableS', 'S ON THE TABLE', 'tableS', [0.1, 3], 'worker', 'one lock, until commit', WAITS],
    ['tableX', 'X ON THE TABLE', 'tableX', [2.9, 3], 'worker', 'one lock, until commit', WAITS],
    ['released', 'RELEASED', 'released', [1.5, 4], 'store', 'others may go on', GRANTED],
];
// The ports and words of each arrow.
const STATE_ARROWS = {
    'none>s': ['w', 'n', 'read'], 'none>u': ['s', 'n', 'read to write'], 'none>x': ['e', 'n', 'write'], 'none>aborted': ['w', 'n', 'conflict'],
    'u>x': ['s-right', 'w-up', 'write'], 's>x': ['e-down', 'w-down', 'write: upgrade'], 'u>tableX': ['s-left', 'w', '5,000 rows'],
    's>tableS': ['s-out-left', 'n', '5,000 rows'], 'x>tableX': ['s-out-right', 'n', '5,000 rows'],
    's>released': ['s-right', 'w', 'commit'], 'x>released': ['s-left', 'e', 'commit'], 'tableS>released': ['s', 'w', 'commit'], 'tableX>released': ['s', 'e', 'commit'],
};
// A port per arrow, so that no two share a line; the table locks are straight below the outer edges of S and X.
const STATE_PORTS = [['s-left', 'bottom', -0.5], ['s-right', 'bottom', 0.5], ['s-out-left', 'bottom', -0.874], ['s-out-right', 'bottom', 0.874],
    ['w-up', 'left', 0.7], ['w-down', 'left', -0.7], ['e-down', 'right', -0.7]].map(([id, side, offset]) => ({ id, side, offset }));
/** Every change of T1's row lock the engine makes at one level, each 'from>to', in the order of STATE_ARROWS. */
export function lockMoves(level, db = SQLSERVER) {
    const seen = new Set();
    for (const c of LAB.ESC_CASES) for (let load = 0; load <= ESC_LOADS; load++) for (const { statePath: path } of DB.dbEscTrace(c.id, load, db, level))
        for (let i = 1; i < path.length; i++) seen.add(`${path[i - 1]}>${path[i]}`);
    const stray = [...seen].filter(move => !STATE_ARROWS[move]);
    if (stray.length) throw new Error(`no arrow drawn for [${stray}]`);
    return Object.keys(STATE_ARROWS).filter(move => seen.has(move));
}
/** One level's diagram (PostgreSQL has one for all its levels: its locks do not depend on them). */
export function stateTree(level, db = SQLSERVER) {
    const pg = db === POSTGRES;
    // The engine plays one transaction's locks, not a write conflict: this arrow is Snapshot's own rule.
    const moves = [...lockMoves(level, db), ...(level === SNAPSHOT && !pg ? ['none>aborted'] : [])], used = new Set(moves.flatMap(m => m.split('>')));
    return {
        ports: STATE_PORTS,
        blocks: STATE_BLOCKS.filter(([id]) => used.has(id)),
        edges: moves.map(move => {
            const [from, to] = move.split('>'), [out, into, words] = STATE_ARROWS[move];
            const soon = move === 's>released' && level === READ_COMMITTED && !pg;
            return [from, out, to, into, soon ? 'row read' : move === 'none>s' && pg ? 'FOR SHARE' : words];
        }),
    };
}
// Below the board, which stays: the step that shows them moves the camera here, and the next one takes them away. All in one place, one shown at a time.
const STATES_AT = [-6.5, -30, 0], STATES_TARGET = [4, -38.6];
const stateView = { name: 'Lock states', position: [...STATES_TARGET, 21], target: [...STATES_TARGET, 0] };
const PROMPT = 'Explain this state diagram of one transaction\'s lock on its rows. It holds only the changes possible at this isolation level; another level has another diagram. Say which state T1 is in now and which arrows leave it. Compare the read side with another level: no S at Read Uncommitted and Snapshot, S let go after the read at Read Committed, S kept until commit at Repeatable Read and Serializable, so that it can be upgraded or escalate. The write side (U, X, X on the table) is the same at every level.';
const shownAt = level => `dbms == 0 and level == ${level}`;
const states = () => [
    ...[...LEVELS.map((name, level) => [level, name, shownAt(level)]), ['pg', 'PostgreSQL, every level', 'dbms == 1']].map(([id, text, visibleExpr]) =>
        ({ type: 'text', id: `esc-states-title-${id}`, text, position: [4, -28.2, 0.1], color: '#ffd166', visibleExpr })),
    ...LEVELS.map((name, level) => ({ ...decisionDag(stateTree(level), STATES_AT, { id: `esc-states-${level}`, label: `${name}: T1's lock on its rows`, path: 'statePath', info: 'stateInfo', prompt: PROMPT }),
        visibleExpr: shownAt(level) })),
    { ...decisionDag(stateTree(REPEATABLE_READ, POSTGRES), STATES_AT, { id: 'esc-states-pg', label: 'PostgreSQL: T1\'s lock on its rows', path: 'statePath', info: 'stateInfo',
        prompt: 'Explain this state diagram of one transaction\'s lock on its rows in PostgreSQL: a plain read locks nothing, SELECT FOR SHARE takes S, a write takes X, and all are kept until commit. There is no U lock and no arrow to a table lock, because PostgreSQL never escalates. It is the same at every isolation level.' }), visibleExpr: 'dbms == 1' },
];

const plane = { plane: 'xy', textColor: 'auto', opacity: 0.95, shader: { ignorePlaneOpacity: true }, axisLabels: 'plane' };
// Cell colors, by code: free, S, U, T1's X, T2's X, under a table lock, changed and committed, T2 waits for it.
const CELLS = ['#1c2631', '#4f8fc0', '#8a7bc0', '#b5524f', '#c561b5', '#d9a441', '#2f6b4f', '#ffffff'];
// Elements inside a block are placed from its center.
function board() {
    const state = (id, x) => ({ id, label: id.toUpperCase(), kind: 'client', position: [x, 5.1, 0], size: [6.4, 1.8, 0.16],
        ports: [{ id: 's', side: 'bottom', offset: 0 }], textExpr: T(id + 'State'), highlightExpr: T(id + 'Runs') });
    return [{
        type: 'system_dag', id: 'esc-board', label: 'Locks on the orders table', pipeRadius: 0.04, origin: [0, 0, 0],
        blocks: [state('t1', -6.6), state('t2', 0.6),
            { id: 'locks', label: 'Lock manager · who holds what', kind: 'processor', position: [-3, -1, 0], size: [13.6, 7, 0.16],
                ports: [{ id: 'a', side: 'top', offset: -0.53 }, { id: 'b', side: 'top', offset: 0.53 }, { id: 'e', side: 'right', offset: 0 }],
                elements: [{ type: 'tensor', id: 'esc-locks', shape: [2, 3], origin: [-2.5, -3.2, 0.2], cellSize: 2.2, gap: 0.08, ...plane,
                    valueExpr: `dbCell(${T('lockCodes')}, row, col)`, textExpr: `dbText(${T('lockGrid')}, row, col)`,
                    colorMap: codeColorMap(['#1f2b37', '#4f8fc0', '#8a7bc0', '#9a5f4c', '#b5524f', '#d9a441']), colorDomain: [0, 5],
                    axes: [{ labels: ['T1', 'T2'], color: '#b8cee0' }, { labels: ['on the table', 'on rows', 'waits for'], color: '#b8cee0' }],
                    prompt: 'Explain the locks each transaction holds now: on the table (IS or IX say it uses rows of it; S or X is the whole table), on rows with how many, and whom it waits for. Say why the two table locks do or do not go together.' }] },
            { id: 'table', label: 'orders · 10,000 rows', kind: 'database', position: [11.2, 0.6, 0], size: [13.4, 10.8, 0.16],
                ports: [{ id: 'w', side: 'left', offset: -0.296 }],
                elements: [{ type: 'tensor', id: 'esc-rows', shape: [ESC_LOADS, ESC_COLS], origin: [-3.6, -4.7, 0.2], cellSize: 0.98, gap: 0.05, ...plane,
                    valueExpr: `dbCell(${T('cellCodes')}, row, col)`, textExpr: `dbText(${T('cellText')}, row, col)`,
                    colorMap: codeColorMap(CELLS), colorDomain: [0, CELLS.length - 1],
                    axes: [{ labels: Array.from({ length: ESC_LOADS }, (_, i) => `to ${((i + 1) * 1250).toLocaleString('en-US')}`), color: '#b8cee0' }, {}],
                    label: '125 rows per cell',
                    prompt: 'Explain this picture of the table: each cell is 125 rows, each line 1,250. Blue is locked to read (S), violet to read and then write (U), red to write (X), magenta is T2\'s write lock, amber everything covered by one table lock, green changed and committed, white the row T2 waits for. Compare how much of the table is locked with how many rows the statement needs.' }] }],
        connections: [
            { id: 'a', from: { block: 't1', port: 's' }, to: { block: 'locks', port: 'a' }, activeExpr: T('t1Runs') },
            { id: 'b', from: { block: 't2', port: 's' }, to: { block: 'locks', port: 'b' }, activeExpr: T('t2Runs') },
            { id: 'c', from: { block: 'locks', port: 'e' }, to: { block: 'table', port: 'w' }, activeExpr: `${T('t1Runs')} + ${T('t2Runs')}` }],
    }, {
        id: 'esc-metrics', type: 'tensor', shape: [1, 4], origin: [4.6, -9, 0], cellSize: 3.2, gap: 0.06, ...plane,
        valueExpr: `col == 0 ? ${T('m_locks')} : col == 1 ? ${T('m_escalations')} : col == 2 ? ${T('m_refused')} : ${T('m_waits')}`, textExpr: 'value', textColor: '#edf4ff',
        colorMap: { stops: [{ t: 0, color: '#22384d' }, { t: 1, color: '#22384d' }] }, colorDomain: [0, 1],
        axes: [{}, { labels: ['Locks in memory', 'Escalations', 'Refused', 'Wait ticks'], color: '#b8cee0', labelBand: 0.35 }],
        prompt: 'Explain these counters: how many locks the lock manager keeps in memory now, escalations that happened, escalations refused, and ticks spent waiting. Escalation trades memory for waiting.',
    }];
}

const MD = `### Which lock, and how big?

The last scene had two locks on one row. A real database also has to decide two more things: **what to lock** (a row, or the whole table), and what to do when one statement locks **very many rows**.

**Which lock does a statement take?**

| The statement | On each row | On the table | When to use it |
|---|---|---|---|
| reads | **S**, shared | **IS** | just reading |
| reads a row it will write | **U**, update | **IX** | \`WITH (UPDLOCK)\`: read, decide, then write |
| writes | **X**, exclusive | **IX** | \`INSERT\`, \`UPDATE\`, \`DELETE\` |
| uses the whole table | none | **S** or **X** | \`WITH (TABLOCK)\`, some bulk work |

**How long is the row lock kept?** Writes lock the same way at every isolation level. The read side depends on it: whether a plain read locks at all, and when that lock is let go:

| Level | A plain read | S released | X released | Also |
|---|---|---|---|---|
| **Read Uncommitted** | no lock | never taken | commit | |
| **Read Committed** | S | after the read | commit | |
| **Repeatable Read** | S | commit | commit | |
| **Serializable** | S, and on ranges | commit | commit | no new row can appear in the range |
| **Snapshot** | no lock, an old version | never taken | commit | the writer is aborted if the row changed since |

This is SQL Server with its default settings. With many rows, only the levels that **keep** S can escalate a read.

**Intent locks (IS, IX)** go on the table and say "I have locks on some rows in here". Whoever wants the whole table looks at **one** lock instead of checking 10,000 rows.

**The update lock (U)** is a shared lock that says "I will write this". Readers may join it, but **only one** transaction can hold it. That prevents the upgrade deadlock of the last scene.

**Which table locks go together?**

| asks for ↓ · held → | IS | IX | S | X |
|---|---|---|---|---|
| **IS** | ✅ | ✅ | ✅ | ⏳ |
| **IX** | ✅ | ✅ | ⏳ | ⏳ |
| **S** | ✅ | ⏳ | ✅ | ⏳ |
| **X** | ⏳ | ⏳ | ⏳ | ⏳ |

### Lock escalation

Each row lock takes memory. In **SQL Server**, when one statement holds about **5,000** locks on a table, the database tries to swap them for **one table lock**:

| Before | After |
|---|---|
| IS on the table, many S on rows | **S** on the table |
| IX on the table, many X (or U) on rows | **X** on the table |

- It looks every **1,250** new locks, and goes straight from rows to the **whole table** (or a partition, if so configured), never to a page.
- If another transaction's table lock is in the way, escalation is **refused**. The statement does not wait: it keeps its row locks and tries again after 1,250 more.
- It also happens when locks use too much memory overall.

**The price:** everyone else now waits, even for rows the statement never touches.

**How to avoid it**

1. **Work in batches** well below 5,000 rows, and commit after each one.
2. Use an index, so the statement locks only the rows it needs.
3. Turn it off for one table: \`ALTER TABLE orders SET (LOCK_ESCALATION = DISABLE)\`. The locks then keep using memory.

**Other databases**

| Database | Escalates? |
|---|---|
| **SQL Server** | yes, rows to table |
| **Db2** | yes, when its lock memory runs low |
| **PostgreSQL** | no: a row lock is written on the row itself |
| **MySQL / InnoDB** | no: row locks are stored as compact bitmaps |
| **Oracle** | no: row locks are stored in the data block |

> *Escalation* is not the *upgrade* of the last scene. An **upgrade** makes a lock **stronger** on the same row (S to X). **Escalation** makes it **bigger** (rows to table).

**The board.** Left: the locks T1 and T2 hold. Right: the table, 125 rows per cell. Amber means one table lock covers everything. It is a simplified model: page locks are left out, and the newest SQL Server versions can avoid most row locks (*optimized locking*).

> Next scene: what goes wrong when locks are missing, or are released too early.`;

const guided = [
    { id: 'which-lock', title: 'Which lock, and when it escalates', case: 'bulk-update', rows: 6,
        guide: 'Read the tree from the top. **What the statement does** picks the lock: S to read, U to read and then write, X to write. **How many rows it locks** decides the rest: at 5,000, the database tries to swap them for one lock on the table. Press ▶ to light the path, and move **Case** or **Rows T1 uses** to try another.',
        prompt: 'Give the overview before the details. The top of the tree picks the lock type from what the statement does; the bottom decides whether the row locks stay or become one table lock. Say that escalation makes a lock bigger, while the upgrade in the last scene made it stronger. Let the learner predict the leaf for another case before pressing play.' },
    { id: 'read-lock', title: 'Reading: S on the row, IS on the table', case: 'read-rows', rows: 0,
        guide: 'T1 reads one row. It takes **IS** on the table ("I am reading some rows here"), then **S** on the row. T2 does the same, and **nobody waits**: IS goes with IS, and S with S.',
        prompt: 'Introduce the two levels: an intent lock on the table, then the real lock on the row. Show both transactions holding IS and S at once. Mention that under Read Committed the S lock is dropped right after the read; here REPEATABLEREAD keeps it, so we can see it.' },
    { id: 'intent-lock', title: 'Writing: X on the row, IX on the table', case: 'write-rows', rows: 0,
        guide: 'T1 changes one row: **IX** on the table, **X** on the row. T2 wants to read the **whole table**, so it asks for **S** on it. T1\'s IX says "a row in here is being changed", so T2 **waits**, without checking a single row.',
        prompt: 'Explain why intent locks exist: without IX, T2 would have to look at every row lock to know whether the table is free. Ask what T2 would see if it did not wait. Then ask whether IX would stop another writer of a different row (no: IX goes with IX).' },
    { id: 'update-lock', title: 'Reading to write: U prevents the upgrade deadlock', case: 'read-to-write', rows: 0,
        guide: 'Last scene, two readers both wanted to write, and **deadlocked**. Here each reads with an **update lock (U)**. Only one can hold it, so T2 waits **before it reads**. T1\'s U becomes X, T1 commits, and T2 goes on. **No deadlock.**',
        prompt: 'Connect to the upgrade deadlock of the previous scene. U is compatible with S, so plain readers are not blocked, but not with another U, so only one transaction can be on its way to writing. Compare with FOR UPDATE in PostgreSQL, which takes a stronger lock at once; the Database slider shows it.' },
    { id: 'lock-states', title: 'How a lock changes, at each isolation level', case: 'one-row', rows: 0,
        guide: 'Each isolation level has **its own diagram**: only the changes that can happen there. The lit box is the lock T1 holds now. Here, at **Repeatable Read**, S is kept, so it can be **upgraded** to X or grow to the table. Move **Isolation** to *Read Committed*: S can only be released. At *Read Uncommitted* there is no S at all. The **write side** is the same everywhere: X is always kept until commit.',
        prompt: 'There is one state diagram per isolation level, and the Isolation slider shows the one for the chosen level. Have the learner replay the case at Read Uncommitted, Read Committed, Repeatable Read, Snapshot and Serializable, and say which states and arrows appear or disappear, and why. Ask which diagrams allow an upgrade deadlock (those with an arrow from S to X: Repeatable Read and Serializable) and which allow a lost update instead (Read Committed). Snapshot is different: it aborts a writer whose row changed meanwhile. Moving Case and Rows lights other arrows, such as the escalation to a table lock.' },
    { id: 'many-rows', title: 'Many rows, below the limit', case: 'bulk-update', rows: 3,
        guide: 'T1 updates **3,750 rows** in one transaction and holds 3,750 row locks. That is below 5,000, so they stay **row locks**. T2 updates row 9,999 and **does not wait**.',
        prompt: 'Show the cost and the benefit of row locks: thousands of locks in memory, but the rest of the table stays free. Ask the learner to predict what changes with 7,500 rows.' },
    { id: 'escalation', title: 'Escalation: row locks become one table lock', case: 'bulk-update', rows: 6,
        guide: 'Same statement, **7,500 rows**. At 5,000 row locks the database swaps them all for **one X lock on the table**. Memory drops from 5,001 locks to 1, but T2 now **waits** for row 9,999, which T1 never touches.',
        prompt: 'Walk through the escalation tick: 5,000 row locks dropped, IX on the table becomes X, the whole picture turns amber. Then show T2 waiting for a row that T1 never uses. Ask why the database accepts that. Let the learner set Case to the first one with 8 steps of rows: reads escalate to S, and other readers still get in.' },
    { id: 'escalation-refused', title: 'Escalation refused: someone is in the table', case: 'busy-table', rows: 7,
        guide: 'T2 has already changed row 9,999, so it holds **IX** on the table. At 5,000 locks T1 asks for X on the table and is **refused**. It **does not wait**: it keeps its row locks and tries again at 6,250, and at 7,500, when T2 has gone and it succeeds.',
        prompt: 'Explain that escalation is an optimization, not a requirement: if it cannot be had at once, the statement carries on with row locks and tries again after 1,250 more. Point out that the same UPDATE can therefore block others one day and not the next, depending on who else was in the table.' },
    { id: 'in-batches', title: 'Avoid it: work in batches', case: 'batches', rows: 6,
        guide: 'The same 7,500 rows, **2,500 at a time** with a commit after each. T1 never holds more than 2,500 row locks, so it **never escalates**, and T2 **does not wait**.',
        prompt: 'Explain the standard fix for large updates and deletes: small batches, each its own transaction. Ask what is lost: the whole job is no longer atomic, so it must be safe to stop in the middle and continue.' },
    { id: 'never-escalates', title: 'PostgreSQL: row locks stay row locks', case: 'bulk-update', rows: 6, db: POSTGRES,
        guide: 'The same 7,500-row update on **PostgreSQL**. A row lock is **written on the row itself**, not kept in lock memory, so there is nothing to save and **no escalation**. T2 does not wait. MySQL/InnoDB and Oracle do not escalate either.',
        prompt: 'Contrast the designs: SQL Server keeps every row lock in memory, so it limits them; PostgreSQL marks the row version, which costs a disk write but no lock memory. Be precise: PostgreSQL calls the table-level intent lock ROW EXCLUSIVE, and its Serializable predicate locks (which never block) can be promoted from rows to pages to tables.' },
];
const sliders = st => [
    slider('frame', 'Tick', 0, FRAMES, 0),
    slider('lockcase', 'Case', 0, LAB.ESC_CASES.length - 1, CASE[st.case], { valueExpr: 'dbEscCase(lockcase)' }),
    slider('rows', 'Rows T1 uses', 0, ESC_LOADS, st.rows, { valueExpr: 'dbEscRows(rows)' }),
    slider('level', 'Isolation', 0, 4, st.level ?? REPEATABLE_READ, { valueExpr: 'dbLevel(level)' }),
    slider('dbms', 'Database', 0, 1, st.db ?? SQLSERVER, { valueExpr: 'dbEscDb(dbms)' }),
];

export function escalationScene() {
    const boardView = { name: 'Board', position: [4, -2.4, 25], target: [4, -2.4, 0] };
    const first = tree(), statesStep = guided.findIndex(st => st.id === 'lock-states');
    return {
        id: 'lock-escalation', title: 'Lock Types and Escalation',
        description: 'Which lock each kind of statement takes, on its rows and on the table, and when thousands of row locks become one lock on the whole table.',
        markdown: MD,
        prompt: 'You are a patient database-systems mentor. The learner has just met shared and exclusive row locks. Teach which lock a statement takes (S, U, X on rows; IS, IX, S, X on the table), why intent locks exist, why the update lock prevents the upgrade deadlock, and lock escalation: SQL Server checks every 1,250 new locks and, from 5,000 held by one statement on one table, replaces them with one table lock, or carries on if it cannot. Never confuse escalation (bigger) with upgrade (stronger). Say that PostgreSQL, InnoDB and Oracle do not escalate row locks. Use the live board as evidence and ask for a prediction before revealing.',
        codeRef: { fileExpr: "concat('esc-', dbEscCaseId(lockcase))", lineExpr: `dbEscLine(lockcase, lockcase, ${T('opref')})` },
        promptExpr: "dbEscContext(frame, dataTable('db'), rows)",
        range: [[-12, 19], [-45, 8], [-6, 6]],
        camera: { position: boardView.position, target: boardView.target },
        views: [boardView],
        stepPlayback: { slider: 'frame', intervalMs: 1400, speedControl: true },
        data: { guides: guided.map(st => ({ id: st.id, text: st.guide })) },
        tableBindings: [{ table: 'db', rowsExpr: 'dbEscTrace(lockcase, rows, dbms, level)' }],
        elements: [],
        steps: guided.map((st, i) => ({
            id: st.id, title: st.title, description: st.guide,
            descriptionExpr: `dbEscCaption(frame, dataTable('db'), dataTable('guides', ${i}, 'text'))`,
            prompt: st.prompt,
            // A later step keeps the last camera, so the diagram's step moves it and the next one moves it back.
            ...(i === 0 ? { camera: { position: [0, -4.7, 18.5], target: [0, -4.7, 0] } } : i === statesStep ? { camera: { position: stateView.position, target: stateView.target } } : i === 1 || i === statesStep + 1 ? { camera: { position: boardView.position, target: boardView.target } } : {}),
            sliders: sliders(st),
            ...(i === 0 ? { add: [first] } : i === 1 ? { add: board(), remove: [{ id: first.id }] } : i === statesStep ? { add: states() } : i === statesStep + 1 ? { remove: states().map(({ id }) => ({ id })) } : {}),
        })),
    };
}

/** One SQL file per case, its lines linked to every step, and worded for PostgreSQL where the Database slider says so. */
export function escalationCodeFiles(scene) {
    return LAB.ESC_CASES.map((c, i) => {
        const { source, lines, postgres, levels } = LAB.renderEscSql(c.id), text = source.split('\n');
        return {
            id: 'esc-' + c.id, path: `database_lab/sql/escalation/${c.id}.sql`, language: 'sql', source, structure: escalationPicture(c),
            lineTexts: Object.entries(postgres).map(([line, sql]) => ({ line: Number(line), scene: scene.id,
                textExpr: `dbms == 1 ? ${JSON.stringify(sql)} : ${(levels[line] ?? []).map((text, at) => `level == ${at} ? ${JSON.stringify(text)} : `).join('')}0` })),
            activeLineExpr: `[dbEscLine(${i}, lockcase, ${T('opref')})]`,
            locations: scene.steps.flatMap(st => Object.entries(lines).map(([ref, line]) => ({ line, scene: scene.id, step: st.id, label: `${ref.split(':')[0]} · ${text[line - 1].replace(/\s+--.*$/, '')}` }))),
        };
    });
}
