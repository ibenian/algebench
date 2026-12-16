// One illustration per step of the database lab (docs/structure-diagrams.md, "A step's own illustration"): the idea of
// the step on the values its run ends up with, drawn first on the Code panel's Illustration tab. The same SQL runs in
// several steps at different isolation levels, so the picture belongs to the step, not to its code file.
//
// The values are the engine's (illustrations.test.ts replays every step and checks them); the tables of outcomes are
// read from it here.
import { DB } from './util.mjs';
import { LEVELS, lockMoves } from './escalation.mjs';
import { PAIR_LEVELS, pairIllustrations, pairOutcome } from './pairs.mjs';

const box = (id, title, text, tone, extra = {}) => ({ kind: 'box', id, title, ...(text ? { text } : {}), ...(tone ? { tone } : {}), ...extra });
const group = (id, title, items, extra = {}) => ({ kind: 'group', id, title, frame: true, layout: 'column', gap: 'sm', align: 'center', items, ...extra });
const plain = (id, items, extra = {}) => ({ kind: 'group', id, layout: 'column', gap: 'md', align: 'center', items, ...extra });
const link = (from, to, label, tone, extra = {}) => ({ from, to, ...(label ? { label } : {}), ...(tone ? { tone } : {}), ...extra });
const row = (id, cells, tone) => ({ id, cells, ...(tone ? { tone } : {}) });
const table = (id, label, columns, rows) => ({ kind: 'table', id, label, columns, rows });
/** A row's committed versions, oldest first: each [id, value, what wrote it, tone]. */
const versions = (id, label, items) => ({ kind: 'list', id, label, null: false, head: false,
    items: items.map(([vid, value, by, tone]) => ({ id: vid, fields: [{ name: 'value', value }, { name: 'by', value: by }], ...(tone ? { tone } : {}) })) });
/** A timeline: sessions and rows as lifelines, statements as messages in the order they ran. */
const timeline = (participants, messages) => ({ kind: 'sequence', id: 'run', numbered: true,
    participants: participants.map(([id, name, actor]) => ({ id, name, ...(actor ? { type: 'actor' } : {}) })), messages });
const call = (from, to, text, tone) => ({ from, to, text, ...(tone ? { tone } : {}) });
const reply = (from, to, text, tone) => ({ from, to, text, type: 'return', ...(tone ? { tone } : {}) });
const note = (over, text, tone) => ({ note: text, over, ...(tone ? { tone } : {}) });

// What the engine's matrix cells say, spelled out, with a tone: a guarantee, a wait, an abort, or the anomaly.
const OUTCOME = { '✓': 'prevented', waits: 'waits', abort: 'aborts one', deadlock: 'deadlock, aborts one' };
const outcome = cell => OUTCOME[cell] ?? (cell.startsWith('✗') ? '✗ happens' : cell);
const toneOf = cell => cell.startsWith('✗') ? 'bad' : cell === '✓' || cell === 'waits' ? 'good' : 'warn';
const LOST_UPDATE = 2, WRITE_SKEW = 6, TEXTBOOK = 0;

/** Who holds the lock on A, who asks, and the answer; the cell of the rule that decides it. */
const lockRule = (cell, tone) => ({
    ...table('rule', 'is the new lock granted?', ['asks_for', 'S_held', 'X_held'],
        [row('S', ['S, to read', 'yes', 'waits']), row('X', ['X, to write', 'waits', 'waits'])]),
    highlight: { targets: [`rule.${cell}`], tone, style: 'outline' },
});
const lockPicture = ({ title, held, asks, label, cell, tone, caption }) => {
    const { highlight, ...rule } = lockRule(cell, tone);
    return {
        title, layout: 'column', gap: 'lg', align: 'center',
        items: [plain('txs', [box('T1', 'T1', held), box('A', 'row A', undefined, 'accent'), box('T2', 'T2', asks, tone)], { layout: 'row', gap: 'lg' }), rule],
        links: [link('T1', 'A', 'holds'), link('T2', 'A', label, tone, tone === 'warn' ? { line: 'dashed' } : {})],
        highlights: [highlight], caption,
    };
};
const leaf = (choose, why, tone) => ({ choose, why, tone });
const PAIR_TONE = { 'deadlock, one aborted': 'warn', 'update lost': 'bad', 'one aborted': 'warn' };
const LOCKS = {
    'two-transactions': {
        title: 'How it ends when T1 and T2 meet', layout: 'column', gap: 'lg', align: 'center',
        items: [table('ends', 'two transactions, one row', ['level', 'T1 read, T2 writes', 'T1 wrote, T2 reads', 'both write', 'both read, then write'], PAIR_LEVELS.map((name, level) => {
            const cells = ['shared-exclusive', 'exclusive-shared', 'exclusive-exclusive', 'lock-upgrade'].map(id => pairOutcome(id, level));
            return row('l' + level, [name, ...cells], PAIR_TONE[cells.at(-1)]);
        }))],
        // Where the first two levels part: the same read, dirty at one and kept waiting at the other.
        highlights: [{ targets: ['ends.l0.2'], tone: 'bad', style: 'outline' }, { targets: ['ends.l1.2'], tone: 'good', style: 'outline' }],
        legend: ['T1 is first, and has not committed when T2 comes', 'dirty read: T2 reads what T1 has not committed', 'Snapshot: T2 does not wait, and reads the last committed value',
            'Repeatable Read and Serializable: the same on one row; they differ when new rows appear'],
        caption: 'Read Uncommitted and Read Committed differ in one place: reading what T1 has just written. One reads it, the other waits. Both can lose an update.',
    },
    'lock-cases': {
        title: 'Who waits? Every case, and its result',
        items: [{ kind: 'decision', id: 'cases', root: { question: 'Is the row locked?', branches: [
            { label: 'no', then: leaf('Granted', 'nobody is there', 'good') },
            { label: 'S held', then: { question: 'You want?', branches: [
                { label: 'S', then: leaf('Granted', 'both read', 'good') },
                { label: 'X', then: { question: 'Do both want X?', branches: [
                    { label: 'no', then: leaf('Writer waits', 'for the reader', 'warn') },
                    { label: 'yes', then: leaf('Deadlock', 'one is aborted', 'bad') }] } }] } },
            { label: 'X held', then: { question: 'You want?', branches: [
                { label: 'S', then: leaf('Reader waits', 'for the writer', 'warn') },
                { label: 'X', then: leaf('Writer waits', 'for the writer', 'warn') }] } }] } }],
        legend: ['S: shared lock, to read', 'X: exclusive lock, to write', 'locked: by another transaction'],
        caption: 'Only reading together is free. How long the first lock is held decides how long the others wait.',
    },
    'shared-shared': lockPicture({ title: 'Two readers share the row', held: 'S lock, reading', asks: 'S lock, reading', label: 'granted', cell: 'S.S_held', tone: 'good',
        caption: 'Reading changes nothing, so readers cannot disturb each other. This is the only pair that goes together.' }),
    'shared-exclusive': lockPicture({ title: 'A writer waits for the reader', held: 'S lock, reading', asks: 'wants X, to write 70', label: 'waits', cell: 'X.S_held', tone: 'warn',
        caption: 'While T1 holds its shared lock, A stays 100 for T1. T2 writes once T1 has committed.' }),
    'exclusive-shared': lockPicture({ title: 'A reader waits for the writer', held: 'X lock, wrote 70', asks: 'wants S, to read', label: 'waits', cell: 'S.X_held', tone: 'warn',
        caption: 'T1 could still roll back, so its 70 is not ready to be read. T2 reads 70 after T1 commits.' }),
    'exclusive-exclusive': lockPicture({ title: 'Two writers take turns', held: 'X lock, wrote 70', asks: 'wants X, to write 80', label: 'waits', cell: 'X.X_held', tone: 'warn',
        caption: 'One writer per row at a time. T2 writes 80 after T1 commits its 70.' }),
    'lock-duration': {
        title: 'Same statements: when does T1 let go of its S lock?', layout: 'column', gap: 'lg', align: 'center',
        items: [table('levels', 'locks held, by level', ['level', 'S lock, to read', 'X lock, to write', 'T2’s write here'], [
            row('ru', ['Read Uncommitted', 'not taken', 'until commit', 'does not wait']),
            row('rc', ['Read Committed', 'while reading', 'until commit', 'does not wait'], 'accent'),
            row('rr', ['Repeatable Read', 'until commit', 'until commit', 'waits for T1'], 'warn'),
            row('ser', ['Serializable', 'until commit', 'until commit', 'waits for T1'], 'warn')])],
        caption: 'The X lock is always kept until commit. How long the S lock is kept is what separates these levels. Serializable also locks the condition.',
    },
    'lock-upgrade': {
        title: 'Two upgrades wait for each other', layout: 'column', gap: 'lg', align: 'center',
        items: [box('A', 'row A = 100', 'S lock: T1 and T2', 'accent'),
            plain('txs', [box('T1', 'T1', 'has S, wants X', 'warn'), box('T2', 'T2', 'has S, wants X: aborted', 'bad')], { layout: 'row', gap: 'lg' })],
        links: [link('T1', 'T2', 'waits for its S', 'warn'), link('T2', 'T1', 'waits for its S', 'warn')],
        caption: 'X needs every other S lock gone, and neither lets go. The database aborts T2, then T1 writes 70. Reading with FOR UPDATE takes X at once and avoids this.',
    },
};

const ESCALATION = {
    'which-lock': {
        title: 'Which lock, and when it escalates',
        items: [{ kind: 'decision', id: 'cases', root: { question: 'Row locks held by one statement?', branches: [
            { label: 'below 5,000', then: leaf('Row locks stay', 'S, U or X on each row', 'good') },
            { label: '5,000 or more', then: { question: 'Conflicting lock on the table?', branches: [
                { label: 'no', then: leaf('Escalated', 'one S or X on the table', 'warn') },
                { label: 'yes', then: leaf('Refused', 'row locks stay, tries again', 'good') }] } }] } }],
        legend: ['S: to read', 'U: to read, then write', 'X: to write'],
        caption: 'What the statement does picks the lock. How many rows it locks decides whether it grows to the table.',
    },
    'read-lock': {
        title: 'A small lock on the table, the real one on the row', layout: 'column', gap: 'lg', align: 'center',
        items: [table('locks', 'locks held', ['who', 'on_the_table', 'on_row_1'], [row('T1', ['T1', 'IS', 'S'], 'good'), row('T2', ['T2', 'IS', 'S'], 'good')])],
        caption: 'IS goes with IS, and S goes with S, so any number of readers share the row.',
    },
    'intent-lock': {
        title: 'IX answers for all 10,000 rows', layout: 'column', gap: 'lg', align: 'center',
        items: [plain('txs', [box('T1', 'T1', 'changes row 1'), box('T2', 'T2', 'wants S on the table', 'warn')], { layout: 'row', gap: 'lg' }),
            group('orders', 'orders', [box('tab', 'the table', 'IX by T1', 'accent'), box('r1', 'row 1', 'X by T1', 'bad'), box('rest', 'rows 2 to 10,000', 'not locked')])],
        links: [link('T1', 'tab', 'IX first'), link('T2', 'tab', 'waits here', 'warn', { line: 'dashed' })],
        caption: 'T2 looks at one lock on the table and knows a row inside is being changed. It never searches the rows.',
    },
    'update-lock': {
        title: 'Only one transaction may plan to write', layout: 'column', gap: 'lg', align: 'center',
        items: [table('rule', 'is the new lock granted?', ['asks_for', 'S_held', 'U_held', 'X_held'],
            [row('S', ['S, to read', 'yes', 'yes', 'waits']), row('U', ['U, to read, then write', 'yes', 'waits', 'waits']), row('X', ['X, to write', 'waits', 'waits', 'waits'])])],
        highlights: [{ targets: ['rule.U.U_held'], tone: 'warn', style: 'outline' }],
        caption: 'With S, both would read first and then block each other. With U, T2 waits before it reads, so there is no deadlock.',
    },
    'lock-states': {
        title: 'The isolation level decides when S is let go', layout: 'column', gap: 'lg', align: 'center',
        items: [table('levels', 'T1 reads row 1, then writes it', ['level', 'after_the_read', 'at_the_write', 'at_commit'], [
            row('ru', ['Read Uncommitted', 'no lock', 'takes X', 'X released']),
            row('rc', ['Read Committed', 'S released', 'takes X', 'X released'], 'accent'),
            row('rr', ['Repeatable Read', 'S kept', 'S becomes X', 'X released'], 'warn'),
            row('si', ['Snapshot', 'no lock', 'takes X', 'X released']),
            row('ser', ['Serializable', 'S kept, and the gap', 'S becomes X', 'X released'], 'warn')])],
        caption: 'Only a level that keeps S has an upgrade, and so an upgrade deadlock. X is kept until commit at every level.',
    },
    'many-rows': {
        title: '3,750 row locks, and room for T2', layout: 'column', gap: 'lg', align: 'center',
        items: [group('orders', 'orders', [box('t1', 'rows 1 to 3,750', 'X × 3,750 by T1', 'bad'), box('free', 'rows 3,751 to 9,998', 'not locked'), box('t2', 'row 9,999', 'X by T2: no waiting', 'good')])],
        caption: 'Below 5,000, every row keeps its own lock. That uses memory, but leaves the other rows free.',
    },
    escalation: {
        title: 'Escalation: 5,000 small locks become one big one', layout: 'column', gap: 'lg', align: 'center',
        items: [plain('swap', [group('before', 'before', [box('b1', 'the table', 'IX'), box('b2', 'rows 1 to 5,000', 'X × 5,000', 'bad')]),
            group('after', 'after', [box('a1', 'the table', 'X: all 10,000 rows', 'warn'), box('a2', 'rows', 'no locks needed')])], { layout: 'row', gap: 'lg' }),
            box('T2', 'T2', 'wants row 9,999: waits', 'warn')],
        links: [link('before', 'after', 'swap'), link('T2', 'a1', 'blocked by', 'warn', { line: 'dashed' })],
        caption: 'The database saves memory. The price is that T2 waits for a row that T1 never uses.',
    },
    'escalation-refused': {
        title: 'Refused twice, then granted', layout: 'column', gap: 'lg', align: 'center',
        items: [table('tries', 'T1 asks for X on the table', ['row_locks', 'T2_holds', 'answer'], [
            row('a', ['5,000', 'IX', 'refused, goes on'], 'warn'), row('b', ['6,250', 'IX', 'refused, goes on'], 'warn'), row('c', ['7,500', 'nothing', 'escalated'], 'accent')])],
        caption: 'T1 never waits for the table lock. Between the second and third try, T2 commits.',
    },
    'in-batches': {
        title: 'Three small transactions instead of a big one', layout: 'column', gap: 'lg', align: 'center',
        items: [table('batches', 'T1, one batch at a time', ['batch', 'rows', 'locks_at_most', 'then'], [
            row('b1', ['1', '1 to 2,500', '2,500', 'commit'], 'good'), row('b2', ['2', '2,501 to 5,000', '2,500', 'commit'], 'good'), row('b3', ['3', '5,001 to 7,500', '2,500', 'commit'], 'good')])],
        caption: 'Each commit lets every lock go, so the count never reaches 5,000. The job is no longer all-or-nothing.',
    },
    'never-escalates': {
        title: 'Where is the row lock kept?', layout: 'column', gap: 'lg', align: 'center',
        items: [table('dbs', 'one UPDATE of 7,500 rows', ['database', 'row_lock_kept', 'escalates', 'T2_row_9999'], [
            row('ss', ['SQL Server', 'in lock memory', 'yes, at 5,000', 'waits'], 'warn'), row('pg', ['PostgreSQL', 'on the row itself', 'never', 'does not wait'], 'good')])],
        caption: 'No lock memory is used per row, so PostgreSQL has nothing to save. InnoDB and Oracle keep row locks too.',
    },
};

// One state diagram per isolation level (SQL Server): the same changes as the 3D diagrams (lockMoves), all
// levels at once. Only where a state is drawn and how an arrow is worded is written here.
const LOCK_STATES = [['none', 'no lock', [1.3, 0]], ['u', 'U on each row', [1.3, 1]], ['s', 'S on each row', [0, 1.8]], ['x', 'X on each row', [2.6, 1.8]],
    ['tableS', 'S on the table', [0, 3.3], 'warn'], ['tableX', 'X on the table', [2.6, 3.3], 'warn'], ['released', 'released', [1.3, 4.3], 'good']];
const LOCK_MOVES = { 'none>s': 'read', 'none>u': 'read to write', 'none>x': 'write', 'u>x': 'write', 's>x': 'write' };
const LEVEL_NOTES = [
    'A read takes no lock, so it can never escalate. Writes lock and escalate as at every level.',
    'S goes as soon as the row is read. The count of S locks never grows, so a read never escalates.',
    'S stays until commit. So 5,000 rows read become one S on the table, and a later write has to upgrade S to X.',
    'A read uses an old version and takes no lock. A write to a row that changed since the snapshot aborts T1.',
    'The same arrows as Repeatable Read. S also covers the gaps between the rows, so no new row can appear.',
];
const SNAPSHOT = LEVELS.indexOf('Snapshot'), READ_COMMITTED = LEVELS.indexOf('Read Committed');
/** What the symbols stand for: only those the level's diagram has. */
const lockLegend = used => [
    ...(used.has('s') ? ['S: shared lock, to read'] : []), 'U: update lock, to read and then write', 'X: exclusive lock, to write',
    'yellow: escalated, one lock on the table instead of 5,000 on rows', 'commit: T1 ends and lets its locks go',
    ...(used.has('aborted') ? ['dashed red: the write is refused, T1 starts again'] : []),
];
const lockStateDiagram = level => {
    const moves = lockMoves(level).map(m => m.split('>')), used = new Set(moves.flat()), conflict = level === SNAPSHOT;
    const label = (from, to) => to.startsWith('table') ? '5,000 rows' : to !== 'released' ? LOCK_MOVES[`${from}>${to}`] : from === 's' && level === READ_COMMITTED ? 'row read' : 'commit';
    return {
        type: 'state', title: `${LEVELS[level]}: how T1's row locks change`,
        items: [{ kind: 'graph', id: 'locks', directed: true, layout: 'grid',
            nodes: [...LOCK_STATES.filter(([id]) => used.has(id)).map(([id, name, at, tone]) => ({ id, label: name, at, ...(tone ? { tone } : {}) })),
                // The engine plays one transaction's locks, not a write conflict: this one is the level's own rule.
                ...(conflict ? [{ id: 'aborted', label: 'T1 aborted', at: [0, 1.8], tone: 'bad' }] : [])],
            edges: [...moves.map(([from, to]) => ({ from, to, label: label(from, to), ...(to.startsWith('table') ? { tone: 'warn' } : {}) })),
                ...(conflict ? [{ from: 'none', to: 'aborted', label: 'row changed', tone: 'bad', line: 'dashed' }] : [])] }],
        legend: lockLegend(new Set([...used, ...(conflict ? ['aborted'] : [])])),
        caption: LEVEL_NOTES[level],
    };
};
/** Further illustrations of a step (its `illustrations`), drawn under its first one. */
const MORE = { 'lock-states': LEVELS.map((_, level) => lockStateDiagram(level)), 'two-transactions': pairIllustrations() };

const ANOMALIES = {
    predict: {
        title: 'Two withdrawals, one balance: what is left?',
        items: [timeline([['T1', 'T1: withdraw 30', 1], ['A', 'A = 100'], ['T2', 'T2: withdraw 20', 1]], [
            call('T1', 'A', 'read A'), reply('A', 'T1', '100'),
            call('T2', 'A', 'read A'), reply('A', 'T2', '100'),
            call('T1', 'A', 'write A = what T1 read − 30'),
            note('T1', 'T1 commits'),
            call('T2', 'A', 'write A = what T2 read − 20'),
            note('T2', 'T2 commits'),
            note('A', 'A = ?', 'accent'),
        ])],
        caption: 'Work out each write from what that session read, then commit to a number for A before you press play.',
    },
    'lost-update': {
        title: 'Lost update: T2 writes over a change it never saw', layout: 'column', gap: 'lg', align: 'center',
        items: [
            versions('A', 'committed versions of A', [['v0', 100, 'start'], ['v1', 70, 'T1', 'muted'], ['v2', 80, 'T2', 'bad']]),
            plain('txs', [box('T1', 'T1', '100 − 30 = 70'), box('T2', 'T2', '100 − 20 = 80', 'bad')], { layout: 'row', gap: 'lg' }),
        ],
        links: [link('A.v0', 'T1', 'read'), link('T1', 'A.v1', 'wrote'), link('A.v0', 'T2', 'read (now stale)', 'bad', { line: 'dashed' }), link('T2', 'A.v2', 'wrote', 'bad')],
        caption: 'Both started from 100, so T1’s withdrawal vanishes: 80 is left, not 50. T2 overwrote committed data, from a stale read.',
    },
    'dirty-write': {
        title: 'Dirty write: the sale splits between two buyers', layout: 'column', gap: 'lg', align: 'center',
        items: [
            plain('buyers', [box('alice', 'T1 · Alice', 'writes 1'), box('bob', 'T2 · Bob', 'writes 2')], { layout: 'row', gap: 'lg' }),
            table('car', 'one car, two rows', [{ name: 'row', key: 'pk' }, 'ends up', 'buyer'],
                [row('listing', ['listing', '2', 'Bob'], 'bad'), row('invoice', ['invoice', '1', 'Alice'], 'bad')]),
        ],
        links: [link('alice', 'car.listing', 'first, uncommitted', undefined, { line: 'dashed' }), link('bob', 'car.listing', 'overwrites it', 'bad'),
            link('alice', 'car.invoice', 'writes last', 'bad')],
        caption: 'Bob overwrote a value Alice had not committed. A write lock held until commit makes him wait, so every isolation level forbids this.',
    },
    'dirty-read': {
        title: 'Dirty read: a report built on a value that never existed',
        items: [timeline([['T1', 'T1: debit 60', 1], ['A', 'A = 100'], ['T2', 'T2: report', 1], ['B', 'B (report)']], [
            call('T1', 'A', 'write 40'),
            call('T2', 'A', 'read A'), reply('A', 'T2', '40, uncommitted', 'bad'),
            call('T2', 'B', 'write 40', 'bad'),
            call('T1', 'A', 'ROLLBACK', 'warn'),
            note('A', 'A = 100 again', 'good'), note(['T2', 'B'], 'T2 commits B = 40', 'bad'),
        ])],
        caption: 'T1 took its 40 back, but the report had already copied it. No committed state ever held A = 40.',
    },
    'non-repeatable-read': {
        title: 'Non-repeatable read: same row, two answers', layout: 'column', gap: 'lg', align: 'center',
        items: [
            versions('A', 'committed versions of A', [['v0', 100, 'start'], ['v1', 70, 'T2', 'warn']]),
            plain('T1', [box('r1', 'T1 · first read', 'A = 100'), box('r2', 'T1 · second read', 'A = 70', 'bad')], { layout: 'row', gap: 'lg' }),
        ],
        links: [link('r1', 'A.v0', 'sees'), link('r2', 'A.v1', 'sees', 'bad')],
        caption: 'T2 committed 70 between the two reads. Each read was of committed data, yet T1 cannot rely on what it read first.',
    },
    'read-skew': {
        title: 'Read skew: half the sum from before, half from after', layout: 'column', gap: 'md', align: 'center',
        items: [
            table('db', 'what is committed', ['state', 'A', 'B', 'A + B'],
                [row('before', ['before the transfer', '50', '50', '100']), row('after', ['after the transfer', '30', '70', '100'])]),
            box('audit', 'T1 · the auditor adds', '50 + 70 = 120', 'bad'),
        ],
        links: [link('db.before.A', 'audit', 'read first', 'bad'), link('db.after.B', 'audit', 'read later', 'bad')],
        highlights: [{ targets: ['db.before.A', 'db.after.B'], tone: 'bad', style: 'outline' }],
        caption: 'Every row in the table adds up to 100. The auditor’s 120 mixes two of them: 20 counted twice.',
    },
    phantom: {
        title: 'Phantom read: a row that was not there before', layout: 'row', gap: 'lg', align: 'center',
        items: [
            table('orders', 'orders', [{ name: 'id', key: 'pk' }, 'v'], [row('o1', ['o1', '40']), row('o2', ['o2', '60']), row('o3', ['o3', '30'], 'bad')]),
            plain('sums', [box('s1', 'T1 · first SUM', 'o1, o2 = 100'), box('t2', 'T2 · INSERT o3', 'and commits', 'warn'), box('s2', 'T1 · second SUM', 'o1, o2, o3 = 130', 'bad')]),
        ],
        links: [link('t2', 'orders.o3', 'new row', 'bad')],
        caption: 'No existing row changed, so a lock on o1 and o2 could not help. T1 would need a lock on the condition itself: every order, present or not.',
    },
    'write-skew': {
        title: 'Write skew: two fair checks, one broken rule', layout: 'column', gap: 'lg', align: 'center',
        items: [
            table('doctors', 'doctors', [{ name: 'id', key: 'pk' }, 'on call'], [row('alice', ['alice', '1 → 0'], 'warn'), row('bob', ['bob', '1 → 0'], 'warn')]),
            plain('txs', [box('T1', 'T1 · Alice', 'saw 2 on call'), box('T2', 'T2 · Bob', 'saw 2 on call')], { layout: 'row', gap: 'lg' }),
        ],
        links: [link('T1', 'doctors.alice', 'sets to 0', 'bad'), link('T2', 'doctors.bob', 'sets to 0', 'bad')],
        caption: 'They wrote different rows, so nothing collided. Each check was true when made; together they leave 0 doctors on call.',
    },
    'fix-lost-update': {
        title: 'Repeatable Read: T2 aborts instead of erasing 70',
        items: [timeline([['T1', 'T1: withdraw 30', 1], ['A', 'A = 100'], ['T2', 'T2: withdraw 20', 1]], [
            call('T1', 'A', 'read 100, keep the S lock'),
            call('T2', 'A', 'read 100, keep the S lock'),
            call('T1', 'A', 'write? T1 waits for T2', 'warn'),
            call('T2', 'A', 'write? T2 waits for T1', 'warn'),
            note('T2', 'deadlock: T2 aborts', 'bad'),
            call('T1', 'A', 'write 70, COMMIT', 'good'),
            note('T2', 'retry: would read 70,\nthen write 50', 'good'),
        ])],
        legend: ['S: shared lock, for reading; it blocks writers'],
        caption: 'Same schedule, but a row someone has read cannot be changed under them. One withdrawal fails loudly, so the application can run it again.',
    },
    'fix-dirty-write': {
        title: 'A write lock: Bob waits until Alice has finished',
        items: [timeline([['T1', 'T1: Alice', 1], ['L', 'listing'], ['I', 'invoice'], ['T2', 'T2: Bob', 1]], [
            call('T1', 'L', 'write 1, take the X lock'),
            call('T2', 'L', 'write? T2 waits', 'warn'),
            call('T1', 'I', 'write 1'),
            note('T1', 'T1 commits,\nfrees its locks'),
            call('T2', 'L', 'write 2', 'good'),
            call('T2', 'I', 'write 2', 'good'),
            note(['L', 'I'], 'both name Bob', 'good'),
        ])],
        legend: ['X: exclusive lock, for writing'],
        caption: 'The lock lasts until commit, not just for one statement. Read Uncommitted already does this, so every level is safe from dirty writes.',
    },
    'fix-dirty-read': {
        title: 'Read Committed: the report copies a real value',
        items: [timeline([['T1', 'T1: debit 60', 1], ['A', 'A = 100'], ['T2', 'T2: report', 1], ['B', 'B (report)']], [
            call('T1', 'A', 'write 40, take the X lock'),
            call('T2', 'A', 'read? T2 waits', 'warn'),
            call('T1', 'A', 'ROLLBACK, free the lock'),
            reply('A', 'T2', '100, committed', 'good'),
            call('T2', 'B', 'write 100', 'good'),
        ])],
        legend: ['X: exclusive lock, for writing'],
        caption: 'T2 cannot look until T1 has made up its mind. The 40 is gone before anyone reads it, so the report holds 100.',
    },
    'fix-non-repeatable-read': {
        title: 'Repeatable Read: A holds still until T1 is done',
        items: [timeline([['T1', 'T1: reads twice', 1], ['A', 'A = 100'], ['T2', 'T2: withdraw 30', 1]], [
            call('T1', 'A', 'read, keep the S lock'), reply('A', 'T1', '100'),
            call('T2', 'A', 'write? T2 waits', 'warn'),
            call('T1', 'A', 'read again'), reply('A', 'T1', '100', 'good'),
            note('T1', 'T1 commits,\nfrees its lock'),
            call('T2', 'A', 'write 70', 'good'),
        ])],
        legend: ['S: shared lock, for reading; it blocks writers'],
        caption: 'Read Committed frees the read lock after each statement, which lets T2 in between. Keeping it until commit closes that gap.',
    },
    'fix-read-skew-snapshot': {
        title: 'Snapshot: the auditor stays on one row of history', layout: 'column', gap: 'md', align: 'center',
        items: [
            table('db', 'versions of the database', ['state', 'A', 'B', 'A + B'],
                [row('before', ['T1’s snapshot', '50', '50', '100'], 'good'), row('after', ['after the transfer', '30', '70', '100'])]),
            box('audit', 'T1 · the auditor adds', '50 + 50 = 100', 'good'),
        ],
        links: [link('db.before.A', 'audit', 'read first', 'good'), link('db.before.B', 'audit', 'read later', 'good')],
        highlights: [{ targets: ['db.before.A', 'db.before.B'], tone: 'good', style: 'outline' }],
        caption: 'The transfer commits in between, but T1 keeps reading the versions from when it began. Both reads agree, and nobody waits.',
    },
    'fix-phantom-serializable': {
        title: 'Serializable: the new order has to wait',
        items: [timeline([['T1', 'T1: SUM twice', 1], ['O', 'every order,\npresent or not'], ['T2', 'T2: new order', 1]], [
            call('T1', 'O', 'SUM, lock the condition'), reply('O', 'T1', '100'),
            call('T2', 'O', 'INSERT o3? T2 waits', 'warn'),
            call('T1', 'O', 'SUM again'), reply('O', 'T1', '100', 'good'),
            note('T1', 'T1 commits,\nfrees the lock'),
            call('T2', 'O', 'INSERT o3', 'good'),
        ])],
        caption: 'A lock on the condition covers orders that do not exist yet. Repeatable Read locks only the rows it found, so o3 would slip in.',
    },
    'fix-write-skew': {
        title: 'Read locks: what you checked cannot change',
        items: [timeline([['T1', 'T1: Alice leaves', 1], ['D', 'doctors'], ['T2', 'T2: Bob leaves', 1]], [
            call('T1', 'D', '2 on call, keep the locks'),
            call('T2', 'D', '2 on call, keep the locks'),
            call('T1', 'D', 'alice = 0? T1 waits', 'warn'),
            call('T2', 'D', 'bob = 0? T2 waits', 'warn'),
            note('T2', 'deadlock: T2 aborts', 'bad'),
            call('T1', 'D', 'alice = 0, COMMIT', 'good'),
            note('D', 'Bob stays:\n1 on call', 'good'),
        ])],
        caption: 'Each write would change a row the other one checked, so they block each other and one aborts. A Repeatable Read that reads a snapshot keeps no such locks.',
    },
    'fix-lost-update-snapshot': {
        title: 'Snapshot: T2’s write finds a newer version', layout: 'column', gap: 'lg', align: 'center',
        items: [
            versions('A', 'committed versions of A', [['v0', 100, 'start'], ['v1', 70, 'T1', 'good']]),
            plain('t2', [box('read', 'T2 · read', 'its snapshot: 100'), box('write', 'T2 · write 80?', 'A has a newer version: abort', 'bad'), box('retry', 'T2 · retry', 'reads 70, writes 50', 'good')], { layout: 'row', gap: 'lg' }),
        ],
        links: [link('read', 'A.v0', 'sees'), link('write', 'A.v1', 'committed after its snapshot', 'bad', { line: 'dashed' }), link('write', 'retry')],
        caption: 'No one waited for a lock. The check happens at the write: a row changed since your snapshot may not be overwritten.',
    },
    'fix-lost-update-for-update': {
        title: 'FOR UPDATE: the lock comes with the read',
        items: [timeline([['T1', 'T1: withdraw 30', 1], ['A', 'A = 100'], ['T2', 'T2: withdraw 20', 1]], [
            call('T1', 'A', 'read 100 FOR UPDATE, take the X lock'),
            call('T2', 'A', 'read FOR UPDATE? T2 waits', 'warn'),
            call('T1', 'A', 'write 70, COMMIT'),
            reply('A', 'T2', '70, fresh', 'good'),
            call('T2', 'A', 'write 50, COMMIT', 'good'),
        ])],
        legend: ['X: exclusive lock, for writing'],
        caption: 'T2 waits before it reads, not after, so it never holds a stale 100. Both withdrawals count, and nobody has to retry.',
    },
    'fix-lost-update-atomic': {
        title: 'Atomic UPDATE: no copy that could go stale', layout: 'column', gap: 'lg', align: 'center',
        items: [
            plain('txs', [box('T1', 'T1', 'SET v = v − 30'), box('T2', 'T2', 'waits, then SET v = v − 20')], { layout: 'row', gap: 'lg' }),
            versions('A', 'committed versions of A', [['v0', 100, 'start'], ['v1', 70, 'T1'], ['v2', 50, 'T2', 'good']]),
        ],
        links: [link('T1', 'A.v1', '100 − 30'), link('T2', 'A.v2', '70 − 20', 'good')],
        caption: 'Read, subtract and write are one statement under one lock. The application sends “take 30”, not a balance it worked out earlier.',
    },
    'fix-lost-update-compare-and-set': {
        title: 'Optimistic concurrency: write only if nothing changed', layout: 'column', gap: 'lg', align: 'center',
        items: [
            table('tries', 'UPDATE … WHERE id = A AND v = what I read', ['who', 'it read', 'A now', 'rows changed'],
                [row('t1', ['T1', '100', '100', '1'], 'good'), row('t2', ['T2', '100', '70', '0'], 'bad')]),
            box('retry', 'T2 · rolls back and retries', 'reads 70, writes 50', 'good'),
        ],
        links: [link('tries.t2', 'retry', '0 rows: someone was faster', 'warn')],
        caption: 'The database reports 0 rows as a success, so the application must check the count. A version column is safer than the value itself.',
    },
    'fix-dirty-write-snapshot': {
        title: 'Snapshot: Bob waits, then is turned away',
        items: [timeline([['T1', 'T1: Alice', 1], ['L', 'listing'], ['I', 'invoice'], ['T2', 'T2: Bob', 1]], [
            call('T1', 'L', 'write 1, take the X lock'),
            call('T2', 'L', 'write? T2 waits', 'warn'),
            call('T1', 'I', 'write 1'),
            note('T1', 'T1 commits,\nfrees its locks'),
            note('T2', 'listing is newer than his\nsnapshot: T2 aborts', 'bad'),
            note(['L', 'I'], 'both name Alice', 'good'),
        ])],
        legend: ['X: exclusive lock, for writing'],
        caption: 'The same write lock stops the dirty write. The snapshot adds a check after the wait, so Bob cannot replace a sale he never saw.',
    },
    'fix-dirty-read-snapshot': {
        title: 'Snapshot: the report reads the version before', layout: 'column', gap: 'lg', align: 'center',
        items: [
            versions('A', 'versions of A', [['v0', 100, 'committed', 'good'], ['v1', 40, 'T1, uncommitted', 'muted']]),
            plain('txs', [box('T2', 'T2 · the report', 'copies 100', 'good'), box('T1', 'T1', 'writes 40, then rolls back', 'warn')], { layout: 'row', gap: 'lg' }),
        ],
        links: [link('T2', 'A.v0', 'reads, no waiting', 'good'), link('T1', 'A.v1', 'only T1 can see it', undefined, { line: 'dashed' })],
        caption: 'A new version does not replace the old one until it commits. Readers get the last committed value, and the writer is not held up either.',
    },
    'fix-non-repeatable-read-snapshot': {
        title: 'Snapshot: A changes, but not for T1', layout: 'column', gap: 'lg', align: 'center',
        items: [
            versions('A', 'committed versions of A', [['v0', 100, 'start', 'good'], ['v1', 70, 'T2']]),
            plain('T1', [box('r1', 'T1 · first read', 'A = 100'), box('r2', 'T1 · second read', 'A = 100', 'good')], { layout: 'row', gap: 'lg' }),
        ],
        links: [link('r1', 'A.v0', 'sees'), link('r2', 'A.v0', 'sees again', 'good')],
        caption: 'T2 committed 70 without waiting. T1 stays on the version from its snapshot, so its reads agree, though 100 is no longer the latest.',
    },
    'fix-non-repeatable-read-for-update': {
        title: 'A locking read: hold just this one row',
        items: [timeline([['T1', 'T1: reads twice', 1], ['A', 'A = 100'], ['T2', 'T2: withdraw 30', 1]], [
            call('T1', 'A', 'read FOR UPDATE, take the X lock'), reply('A', 'T1', '100'),
            call('T2', 'A', 'read? T2 waits', 'warn'),
            call('T1', 'A', 'read again'), reply('A', 'T1', '100', 'good'),
            note('T1', 'T1 commits,\nfrees its lock'),
            call('T2', 'A', 'read 100, write 70', 'good'),
        ])],
        legend: ['X: exclusive lock, for writing'],
        caption: 'The level is still Read Committed: only the row this query names holds still. FOR SHARE would do, and would let other readers in.',
    },
    'fix-read-skew': {
        title: 'Repeatable Read: the transfer waits for the audit',
        items: [timeline([['T1', 'T1: auditor', 1], ['A', 'A = 50'], ['B', 'B = 50'], ['T2', 'T2: move 20', 1]], [
            call('T1', 'A', 'read 50, keep the S lock'),
            call('T2', 'A', 'write 30? T2 waits', 'warn'),
            call('T1', 'B', 'read 50', 'good'),
            note('T1', '50 + 50 = 100,\nT1 commits', 'good'),
            call('T2', 'A', 'write 30', 'good'),
            call('T2', 'B', 'write 70', 'good'),
        ])],
        legend: ['S: shared lock, for reading; it blocks writers'],
        caption: 'The transfer cannot start changing things while the auditor is between its reads. It costs the transfer a wait.',
    },
    'fix-read-skew-one-query': {
        title: 'One query: no gap for a transfer to land in', layout: 'column', gap: 'md', align: 'center',
        items: [
            table('db', 'A and B while the transfer runs', ['moment', 'A', 'B', 'A + B'],
                [row('mid', ['in the middle, uncommitted', '30', '50', '80'], 'warn'), row('after', ['after it commits', '30', '70', '100'], 'good')]),
            box('audit', 'T1 · one SELECT SUM(v)', 'waits, then 100', 'good'),
        ],
        links: [link('db.after', 'audit', 'reads both at once', 'good')],
        caption: 'With two SELECTs a commit can fall between them. One statement waits for the transfer here; PostgreSQL would show it the state before, also 100.',
    },
    'fix-phantom': {
        title: 'Snapshot: the new order is too new to see', layout: 'row', gap: 'lg', align: 'center',
        items: [
            table('orders', 'orders', [{ name: 'id', key: 'pk' }, 'v', 'T1 sees it'], [row('o1', ['o1', '40', 'yes'], 'good'), row('o2', ['o2', '60', 'yes'], 'good'), row('o3', ['o3', '30', 'no: newer'], 'muted')]),
            plain('sums', [box('s1', 'T1 · first SUM', 'o1, o2 = 100'), box('t2', 'T2 · INSERT o3', 'commits, no waiting'), box('s2', 'T1 · second SUM', 'o1, o2 = 100', 'good')]),
        ],
        links: [link('t2', 'orders.o3', 'after T1’s snapshot')],
        caption: 'The order exists, T1 just looks at an earlier moment. That keeps a report consistent; it does not stop anyone from adding orders.',
    },
    'fix-phantom-parent-lock': {
        title: 'A parent row: lock something that exists',
        items: [timeline([['T1', 'T1: SUM twice', 1], ['D', 'the row “day”'], ['O', 'its orders'], ['T2', 'T2: new order', 1]], [
            call('T1', 'D', 'FOR UPDATE, take the X lock'),
            call('T1', 'O', 'SUM'), reply('O', 'T1', '100'),
            call('T2', 'D', 'FOR UPDATE? T2 waits', 'warn'),
            call('T1', 'O', 'SUM again'), reply('O', 'T1', '100', 'good'),
            note('T1', 'T1 commits,\nfrees the lock'),
            call('T2', 'O', 'INSERT o3', 'good'),
        ])],
        legend: ['X: exclusive lock, for writing'],
        caption: 'The new order has no row to lock yet, but its day has. It works only if everyone who adds an order locks the day first.',
    },
    'fix-write-skew-serializable': {
        title: 'Serializable: the only level that always stops it', layout: 'column', gap: 'md', align: 'center',
        items: [
            table('levels', 'two doctors leave at once', ['isolation level', 'what it protects', 'outcome'],
                [['rr', 2, 'the rows you read'], ['si', 3, 'only the rows you write'], ['ser', 4, 'all you read, and new rows']].map(([id, level, what]) => {
                    const cell = DB.dbMatrixText(TEXTBOOK, WRITE_SKEW, level);
                    return row(id, [LEVELS[level], what, outcome(cell)], toneOf(cell));
                })),
            box('insert', 'a rule that an insert can break', 'only Serializable covers it', 'good'),
        ],
        links: [link('levels.ser', 'insert', undefined, 'good')],
        caption: 'Repeatable Read locks the two doctors’ rows, so it is enough here. A rule such as “one booking per room” is broken by a new row, which it does not lock.',
    },
    'fix-write-skew-for-update': {
        title: 'FOR UPDATE: Bob counts after Alice has left',
        items: [timeline([['T1', 'T1: Alice leaves', 1], ['D', 'doctors'], ['T2', 'T2: Bob leaves', 1]], [
            call('T1', 'D', '2 on call, lock both rows'),
            call('T2', 'D', 'count? T2 waits', 'warn'),
            call('T1', 'D', 'alice = 0, COMMIT'),
            reply('D', 'T2', '1 on call', 'good'),
            note('T2', '1 is fewer than 2:\nBob stays', 'good'),
        ])],
        caption: 'Both lock every row they check, so the checks run one after the other. The second sees the first one’s result and decides correctly.',
    },
    'your-schedule': {
        title: 'Same six statements, two orders', layout: 'column', gap: 'lg', align: 'start',
        items: [
            { kind: 'array', id: 'serial', label: 'serial: T1, then T2', indices: 1, items: ['R1', 'W1', 'C1', 'R2', 'W2', 'C2'].map(v => ({ value: v, tone: v.endsWith('1') ? 'info' : 'accent' })), note: 'T2 reads 70, A ends at 50 ✓' },
            { kind: 'array', id: 'mixed', label: 'interleaved', indices: 1, items: ['R1', 'R2', 'W1', 'C1', 'W2', 'C2'].map(v => ({ value: v, tone: v.endsWith('1') ? 'info' : 'accent' })), note: 'T2 reads 100, A ends at 80 ✗' },
        ],
        highlights: [{ targets: ['serial.3'], tone: 'good', style: 'outline' }, { targets: ['mixed.1'], tone: 'bad', style: 'outline' }],
        legend: ['R1: T1 reads A', 'W1: T1 writes A', 'C1: T1 commits'],
        caption: 'Only R2, T2’s read, moved: from after C1 to before W1. A schedule is safe when its result matches some serial order.',
    },
};

const ISOLATION = {
    ansi: {
        title: 'Two withdrawals, one isolation level at a time',
        items: [table('levels', 'lost update under textbook locking', ['isolation level', 'read locks', 'the lost update'],
            [['ru', 0, 'none'], ['rc', 1, 'released after each read'], ['rr', 2, 'held until commit'], ['ser', 4, 'held, plus predicates']].map(([id, level, locks]) => {
                const cell = DB.dbMatrixText(TEXTBOOK, LOST_UPDATE, level);
                return row(id, [LEVELS[level], locks, outcome(cell)], toneOf(cell));
            }))],
        caption: 'From Repeatable Read on, both sessions keep their read lock on A, so neither can write it. The deadlock aborts one, and no withdrawal is lost in silence.',
    },
    dirty: {
        title: 'Read Committed: T2 waits for the writer',
        items: [timeline([['T1', 'T1: debit 60', 1], ['A', 'A = 100'], ['T2', 'T2: report', 1]], [
            call('T1', 'A', 'write 40, takes the X lock'),
            call('T2', 'A', 'read A, needs an S lock', 'warn'),
            note('T2', 'T2 waits', 'warn'),
            call('T1', 'A', 'ROLLBACK, frees the lock'),
            reply('A', 'T2', '100, committed', 'good'),
        ])],
        legend: ['X: exclusive lock, for writing', 'S: shared lock, for reading'],
        caption: 'With locks, the reader waits until the value is settled. PostgreSQL gives the same guarantee without waiting: it shows T2 the last committed version.',
    },
    'rr-phantom': {
        title: 'Row locks cover rows, not the gap', layout: 'column', gap: 'lg', align: 'center',
        items: [
            plain('levels', [
                group('rr', 'Repeatable Read', [table('rows', 'orders', ['id', 'lock'], [row('o1', ['o1', '🔒 T1'], 'good'), row('o2', ['o2', '🔒 T1'], 'good'), row('o3', ['o3', 'no lock'], 'bad')])]),
                group('ser', 'Serializable', [table('pred', 'orders', ['id', 'lock'], [row('o1', ['o1', '🔒 T1'], 'good'), row('o2', ['o2', '🔒 T1'], 'good'), row('gap', ['any new order', '🔒 T1'], 'good')])]),
            ], { layout: 'row', gap: 'lg' }),
            box('t2', 'T2', 'INSERT o3'),
        ],
        links: [link('t2', 'rows.o3', 'goes in', 'bad'), link('t2', 'pred.gap', 'waits', 'good', { line: 'dashed' })],
        caption: 'T1 locked the two orders it read; o3 did not exist yet, so nothing stopped it. A predicate lock covers every row that could match.',
    },
    'pg-write-skew': {
        title: 'PostgreSQL: a snapshot is not serializable', layout: 'column', gap: 'lg', align: 'center',
        items: [
            plain('snaps', [box('T1', 'T1 · Alice leaves', 'her snapshot: 2 on call'), box('T2', 'T2 · Bob leaves', 'his snapshot: 2 on call')], { layout: 'row', gap: 'lg' }),
            table('levels', 'both try to commit', ['isolation level', 'T1', 'T2', 'on call'],
                [row('rr', ['Repeatable Read', 'commits', 'commits', '0'], 'bad'), row('ser', ['Serializable', 'commits', 'aborts (40001)', '1'], 'good')]),
        ],
        links: [link(['T1', 'T2'], 'levels')],
        caption: 'Repeatable Read looks only for two writes to one row: there are none. Serializable also tracks reads, and aborts T2, which the application must retry.',
    },
    'mysql-lost-update': {
        title: 'InnoDB: reads the old version, writes the newest', layout: 'column', gap: 'lg', align: 'center',
        items: [
            versions('A', 'versions of A', [['v0', 100, 'start'], ['v1', 70, 'T1'], ['v2', 80, 'T2', 'bad']]),
            plain('t2', [box('sel', 'T2 · SELECT', 'from its snapshot: 100', 'warn'), box('upd', 'T2 · UPDATE', 'on the newest row: 80', 'bad')], { layout: 'row', gap: 'lg' }),
        ],
        links: [link('sel', 'A.v0', 'reads'), link('upd', 'A.v2', 'replaces 70, no error', 'bad'), link('sel', 'upd', '100 − 20')],
        caption: 'The SELECT and the UPDATE look at different versions, and InnoDB does not complain. PostgreSQL’s Repeatable Read aborts T2 here.',
    },
    fixes: {
        title: 'Three ways to keep both withdrawals', layout: 'column', gap: 'md', align: 'center',
        items: [table('fix', 'A starts at 100; T1 takes 30, T2 takes 20', ['the fix', 'what T2 does', 'A'], [
            row('lock', ['SELECT … FOR UPDATE', 'waits, then reads 70', '50'], 'good'),
            row('atomic', ['UPDATE … SET v = v − 20', 'waits, then subtracts from 70', '50'], 'good'),
            row('level', ['a stricter level + retry', 'aborts, reruns, reads 70', '50'], 'good'),
        ])],
        caption: 'All three make T2 work from 70. Let SQL do the sum when it can, lock when the application must decide, and retry when conflicts are rare.',
    },
    'sqlite-mongo': {
        title: 'Two doctors leaving, two databases', layout: 'row', gap: 'lg', align: 'start',
        items: [
            group('sqlite', 'SQLite · one writer', [box('s1', 'T1 takes the write lock', 'alice = 0, commits'), box('s2', 'T2 waits, then aborts', 'its snapshot is stale', 'warn'), box('s3', '1 on call', 'the rule holds', 'good')]),
            group('mongo', 'MongoDB · snapshots', [box('m1', 'T1 writes alice', 'alice = 0, commits'), box('m2', 'T2 writes bob', 'another document, no conflict', 'warn'), box('m3', '0 on call', 'write skew', 'bad')]),
        ],
        links: [link('s1', 's2'), link('s2', 's3'), link('m1', 'm2'), link('m2', 'm3')],
        caption: 'SQLite locks the whole database for writing, so T2’s old snapshot is noticed. MongoDB compares only the documents written.',
    },
    matrix: {
        title: '“Repeatable Read” means something else in each database',
        items: [table('rr', 'Repeatable Read, as each one runs it', ['anomaly', 'Textbook', 'PostgreSQL', 'MySQL'],
            [[2, 'lost'], [5, 'phantom'], [6, 'skew']].map(([anomaly, id]) => row(id, [DB.dbMatrixRow(anomaly), ...[0, 1, 2].map(p => outcome(DB.dbMatrixText(p, anomaly, 2)).replace('deadlock, aborts one', 'deadlock'))])))],
        highlights: [{ targets: [[2, 'lost'], [5, 'phantom'], [6, 'skew']].flatMap(([anomaly, id]) => ['Textbook', 'PostgreSQL', 'MySQL']
            .filter((_, p) => DB.dbMatrixText(p, anomaly, 2).startsWith('✗')).map(name => `rr.${id}.${name}`)), tone: 'bad', style: 'fill' }],
        caption: 'Read a row across: one name, three behaviours. Check what your database does at a level, not what the level is called.',
    },
};

const MECHANISMS = {
    '2pl': {
        title: 'Deadlock: each holds the lock the other needs', layout: 'row', gap: 'lg', align: 'center',
        items: [
            plain('left', [box('T1', 'T1', 'A to B', 'warn'), box('B', '🔒 B', 'held by T2')], { gap: 'lg' }),
            plain('right', [box('A', '🔒 A', 'held by T1'), box('T2', 'T2 · the victim', 'B to A', 'bad')], { gap: 'lg' }),
        ],
        links: [link('T1', 'A', 'holds'), link('T2', 'B', 'holds'), link('T1', 'B', 'waits for', 'warn', { line: 'dashed' }), link('T2', 'A', 'waits for', 'bad', { line: 'dashed' })],
        caption: 'Follow the arrows and you come back to where you began, so nobody can move. One is aborted and retried. If both locked A before B, the cycle could not form.',
    },
    occ: {
        title: 'Optimistic: everyone writes in private, one gets in', layout: 'column', gap: 'lg', align: 'center',
        items: [
            box('start', 'hits = 100', 'all three read this'),
            plain('tx', [box('T1', 'T1 · private', 'hits = 110'), box('T2', 'T2 · private', 'hits = 110'), box('T3', 'T3 · private', 'hits = 110')], { layout: 'row', gap: 'md' }),
            plain('end', [box('ok', 'commits', 'hits = 110', 'good'), box('no', 'validation fails', 'hits changed: retry', 'bad')], { layout: 'row', gap: 'lg' }),
        ],
        links: [link('start', ['T1', 'T2', 'T3']), link('T1', 'ok', 'first', 'good'), link(['T2', 'T3'], 'no', undefined, 'bad')],
        caption: 'Nobody waits, and the check comes only at commit. On a row this busy, two of the three did their work for nothing.',
    },
    mvcc: {
        title: 'MVCC: the auditor keeps reading the old versions', layout: 'column', gap: 'lg', align: 'center',
        items: [
            table('v', 'versions kept of each row', ['row', 'in T1’s snapshot', 'added by T2'],
                [row('A', ['A', '50', '30']), row('B', ['B', '50', '70'])]),
            plain('who', [box('T1', 'T1 · the auditor', '50 + 50 = 100', 'good'), box('T2', 'T2 · the transfer', 'adds versions, waits for no one')], { layout: 'row', gap: 'lg' }),
        ],
        links: [link('T1', 'v.B.1', 'reads this column', 'good'), link('T2', 'v.B.2', 'writes this one')],
        caption: 'T2 does not overwrite: it adds. T1 stays on its column and its sum is right. The price is keeping old versions until no snapshot needs them.',
    },
    ssi: {
        title: 'What SSI watches: who read what the other wrote', layout: 'column', gap: 'lg', align: 'center',
        items: [
            plain('txs', [box('T1', 'T1', 'sets alice to 0'), box('T2', 'T2', 'sets bob to 0')], { layout: 'row', gap: 'lg' }),
            table('end', 'T2 asks to commit', ['mechanism', 'sees the cycle?', 'T2', 'on call'],
                [row('si', ['snapshot isolation', 'no', 'commits', '0'], 'bad'), row('ssi', ['SSI', 'yes', 'aborts', '1'], 'good')]),
        ],
        links: [link('T1', 'T2', 'read bob first', 'warn', { route: 'curved', fromSide: 'top', toSide: 'top' }), link('T2', 'T1', 'read alice first', 'warn', { route: 'straight', fromSide: 'left', toSide: 'right' })],
        caption: 'Each must come before the other, so no serial order exists. Snapshot isolation never asks; SSI does, and stops the commit that would close the cycle.',
    },
    single: {
        title: 'One write lock for the whole database',
        items: [timeline([['T1', 'T1', 1], ['db', 'write lock'], ['T2', 'T2', 1]], [
            note(['T1', 'T2'], 'both read A = 100 from the same snapshot'),
            call('T1', 'db', 'take it, write A = 70'),
            call('T1', 'db', 'COMMIT, give it back'),
            call('T2', 'db', 'take it?', 'warn'),
            reply('db', 'T2', 'no: your snapshot is stale', 'bad'),
            note('T2', 'restart, read 70,\nthen write 50', 'good'),
        ])],
        caption: 'With one writer at a time, writes are already in serial order. It suits an embedded, read-heavy database; many writers would queue.',
    },
    tradeoffs: {
        title: 'What each mechanism pays with', layout: 'column', gap: 'md', align: 'center',
        items: [table('cost', 'when two transactions conflict', ['mechanism', 'on a conflict', 'the price'], [
            row('lock', ['two-phase locking', 'the later one waits', 'waits, and deadlocks']),
            row('occ', ['optimistic', 'found at commit', 'work thrown away and redone']),
            row('si', ['MVCC snapshot', 'the second writer aborts', 'old versions, and write skew']),
            row('ssi', ['MVCC + SSI', 'a cycle aborts', 'tracking reads, some retries']),
            row('single', ['single writer', 'writers queue', 'one write at a time']),
        ])],
        caption: 'Ask how often they conflict. Often, and waiting beats redoing; rarely, and checking late is almost free. Long reports want versions.',
    },
};

const INSIDE = {
    'inside-2pl': {
        title: 'Tick 6: the lock table and the cycle it hides', layout: 'column', gap: 'lg', align: 'center',
        items: [
            table('lock_table', 'lock_table', ['row', 'granted', 'waiting'], [row('A', ['A', 'T1 (X)', 'T2 (S)']), row('B', ['B', 'T2 (X)', 'T1 (S)'])]),
            { kind: 'graph', id: 'wait_for_graph', label: 'wait_for_graph', labelAt: 'left', directed: true, layout: 'row', nodes: [{ id: 'T1', value: 'T1' }, { id: 'T2', value: 'T2', tone: 'bad' }], edges: [['T1', 'T2'], ['T2', 'T1']] },
        ],
        links: [link('lock_table', 'wait_for_graph', 'who waits for whom')],
        legend: ['X: exclusive lock, held by a writer', 'S: shared lock, asked for by a reader'],
        caption: 'Each waiting entry adds an edge from the waiter to the holder. T2’s request closes the loop, so has_cycle_through(T2) is true and T2 is aborted.',
    },
    'inside-occ': {
        title: 'Validating T2: did anything it read change?', layout: 'column', gap: 'lg', align: 'center',
        items: [
            group('tx', 'T2, at commit', [
                { kind: 'value', id: 'start', label: 'tx.start', labelAt: 'left', value: 0 },
                { kind: 'map', id: 'read_set', label: 'read_set', header: ['row', 'commit_ts'], entries: [{ key: 'hits', value: 0 }] },
                { kind: 'map', id: 'write_set', label: 'write_set (private)', header: ['row', 'value'], entries: [{ key: 'hits', value: 110 }] },
            ], { layout: 'row', gap: 'lg' }),
            box('latest', 'hits, as committed now', 'value 110 · commit_ts 1 (T1)', 'warn'),
            box('verdict', '1 > 0: validation failed', 'drop write_set and retry', 'bad'),
        ],
        links: [link('read_set.hits', 'latest', 'look up again'), link('latest', 'verdict', 'newer than tx.start', 'bad')],
        caption: 'T2 read version 0 and T1 has since committed version 1. Its private 110 is thrown away; nobody ever saw it.',
    },
    'inside-si': {
        title: 'T2 may read the old version, not write over the new', layout: 'column', gap: 'lg', align: 'center',
        items: [
            versions('versions', 'row A: versions', [['v0', 100, 'ts 0', 'good'], ['v1', 70, 'ts 1 · T1', 'bad']]),
            plain('t2', [box('read', 'read(T2, A)', 'newest with ts ≤ 0: 100', 'good'), box('write', 'write(T2, A, 80)', 'latest ts 1 > 0: abort', 'bad')], { layout: 'row', gap: 'lg' }),
            { kind: 'value', id: 'snapshot', label: 'T2.snapshot', labelAt: 'left', value: 0 },
        ],
        links: [link('read', 'versions.v0', 'returns', 'good'), link('write', 'versions.v1', 'compares with', 'bad')],
        legend: ['ts: commit timestamp, 0 for the starting data'],
        caption: 'Reading picks a version and never waits. Writing needs the newest one to be inside the snapshot: the first updater wins.',
    },
    'inside-ssi': {
        title: 'The commit check: does T2 close a cycle?', layout: 'column', gap: 'lg', align: 'center',
        items: [
            table('sets', 'what each one touched', ['tx', 'read', 'wrote', 'state'], [row('T1', ['T1', 'alice, bob', 'alice', 'committed'], 'good'), row('T2', ['T2', 'alice, bob', 'bob', 'committing'], 'warn')]),
            { kind: 'graph', id: 'deps', label: 'must come before', labelAt: 'left', directed: true, layout: 'row', nodes: [{ id: 'T1', value: 'T1' }, { id: 'T2', value: 'T2', tone: 'bad' }], edges: [['T1', 'T2'], ['T2', 'T1']] },
            box('verdict', 'closes_dependency_cycle(T2)', 'true: serialization failure', 'bad'),
        ],
        links: [link('sets', 'deps', 'read it before the other wrote it'), link('deps', 'verdict')],
        caption: 'The write checks passed, as the rows differ. Reading a row the other then changed puts you before it, and here that holds both ways.',
    },
    'inside-single': {
        title: 'The lock is free, but T2 is looking at the past', layout: 'column', gap: 'lg', align: 'center',
        items: [
            plain('state', [
                { kind: 'value', id: 'holder', label: 'writer_lock.holder', value: 'None', tone: 'good' },
                { kind: 'value', id: 'last', label: 'last_commit_ts', value: 1 },
                { kind: 'value', id: 'snap', label: 'T2.snapshot', value: 0, tone: 'bad' },
            ], { layout: 'row', gap: 'lg' }),
            plain('checks', [box('c1', '1. held by another?', 'no: go on', 'good'), box('c2', '2. snapshot < last commit?', '0 < 1: SQLITE_BUSY_SNAPSHOT', 'bad')], { layout: 'row', gap: 'lg' }),
            { kind: 'array', id: 'wal', label: 'wal', items: [{ id: 't1', value: 'A = 70' }, { id: 'c', value: 'commit T1' }], indices: false },
        ],
        links: [link('holder', 'c1'), link(['last', 'snap'], 'c2', undefined, 'bad')],
        caption: 'T2’s read of 100 is missing from this log, so a write based on it would lose T1’s. T2 begins again with snapshot 1 and reads 70.',
    },
};

const ILLUSTRATIONS = { locks: LOCKS, 'lock-escalation': ESCALATION, anomalies: ANOMALIES, 'isolation-levels': ISOLATION, 'concurrency-control': MECHANISMS, algorithms: INSIDE };

/** The scenes with each step's illustration on it; throws when a step and its illustration don't match up. */
export function withIllustrations(scenes) {
    for (const scene of scenes) {
        const drawn = ILLUSTRATIONS[scene.id] ?? {}, steps = scene.steps.map(s => s.id);
        const missing = steps.filter(id => !drawn[id]), stray = Object.keys(drawn).filter(id => !steps.includes(id));
        if (missing.length || stray.length) throw new Error(`${scene.id}: no illustration for [${missing}], none of its steps is [${stray}]`);
        for (const step of scene.steps) {
            step.structure = drawn[step.id];
            if (MORE[step.id]) step.illustrations = MORE[step.id];
        }
    }
    return scenes;
}
