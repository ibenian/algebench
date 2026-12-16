// The picture of each SQL file (its `structure`): what every session does, in order, and the rows it touches. Made from the
// same programs as the SQL, so it needs no upkeep. Type along's Visual Cue reveals it piece by piece as the learner types a
// session, drawing that session alone: a session's column names it (`function`) as its divider comment does.
import { LAB } from './util.mjs';

const box = (id, title, text, tone) => ({ kind: 'box', id, title, text, ...(tone ? { tone } : {}) });
const LEGEND = ['arrow: the statement uses that row', 'app: computed by the program, not by the database'];
const sentence = s => s[0].toUpperCase() + s.slice(1);

/** One picture: `sessions` are lists of [box, target, words, tone], the target an address in the table. */
function picture(title, table, sessions) {
    const columns = sessions.map((steps, t) => ({ kind: 'group', id: `T${t + 1}`, function: `Session T${t + 1}`, title: `Session T${t + 1}`, frame: true,
        layout: 'column', gap: 'md', align: 'center', items: steps.map(([b]) => b) }));
    const links = sessions.flat().flatMap(([b, to, label, tone]) => (to ? [{ id: `${b.id}-row`, from: b.id, to, label, ...(tone ? { tone } : {}) }] : []));
    const [first, ...others] = columns;
    return { type: 'sql', title, layout: 'row', gap: 'xl', align: 'center', items: [first, table, ...others], links, given: [table.id], legend: LEGEND };
}
const begin = (t, text) => [box(`T${t}-begin`, 'begin', text)];
const commit = t => [box(`T${t}-commit`, 'commit', 'keeps the changes, frees the locks', 'good')];

function stepOf(op, id) {
    const row = op.key ? `rows.${op.key}` : 'rows', computed = op.expr?.join(' ').replace('-', '−');
    switch (op.kind) {
        case 'read': return [box(id, `read ${op.key}`, op.lock ? 'and lock it for writing' : 'one row'), row, op.lock ? 'reads, locks' : 'reads', op.lock ? 'warn' : undefined];
        case 'write': return [box(id, `write ${op.key}`, op.ifSame ? `${computed}, if unchanged` : `${op.key} = ${computed}, from the app`), row, op.ifSame ? 'checks, writes' : 'writes', 'bad'];
        case 'update': return [box(id, `change ${op.key}`, `v ${op.delta < 0 ? '−' : '+'} ${Math.abs(op.delta)}, in the database`), row, 'reads, writes', 'bad'];
        case 'scan': return [box(id, 'add up the rows', op.lock ? 'locks them, adds in the app' : `every row tagged ${op.tag}`), 'rows', op.lock ? 'reads, locks' : 'reads all', op.lock ? 'warn' : undefined];
        case 'insert': return [box(id, `insert ${op.key}`, `a new row, v = ${op.v}`), 'rows', 'adds a row', 'bad'];
        case 'rollback': return [box(id, 'roll back', 'undoes the changes', 'bad')];
        default: return null;
    }
}
/** The picture of one scenario's SQL. The application's checks are comments there, so they are left out here. */
export function scenarioPicture(index) {
    const sc = LAB.SCENARIOS[index];
    const table = { kind: 'table', id: 'rows', label: sc.table, columns: ['id', 'v'], rows: sc.rows.map(([key, v]) => ({ id: key, cells: [key, String(v)] })) };
    return picture(`${sc.title}: what each session does`, table, sc.tx.map((program, t) => [begin(t + 1, 'at the chosen level'),
        ...program.map(LAB.parseOp).flatMap((op, i) => (op.kind === 'commit' ? [commit(t + 1)] : [stepOf(op, `T${t + 1}-${i + 1}`)].filter(Boolean)))]));
}

/** The picture of one case of the escalation scene: there a session's lock mode decides its statements. */
export function escalationPicture(c) {
    const table = { kind: 'table', id: 'rows', label: 'orders', columns: ['id', 'locked with'], rows: [{ id: 'r1', cells: ['1', ''] }, { id: 'more', cells: ['…', ''] }, { id: 'r9999', cells: ['9999', ''] }] };
    const session = (t, mode, where, rows) => {
        const id = n => `T${t}-${n}`, ops = [begin(t, 'a transaction')];
        if (mode === 'S') ops.push([box(id('read'), `read ${rows}`, 'S on each row'), where, 'S']);
        if (mode === 'U') ops.push([box(id('read'), `read ${rows}`, 'U: will write them'), where, 'U', 'warn']);
        if (mode === 'table') ops.push([box(id('read'), 'add up all rows', 'one lock on the table'), 'rows', 'S', 'warn']);
        if (mode === 'X' || mode === 'U' || mode === 'S' && c.writes) ops.push([box(id('write'), `write ${rows}`, 'X on each row'), where, 'X', 'bad']);
        return [...ops, commit(t)];
    };
    const sessions = [session(1, c.mode, c.single ? 'rows.r1' : 'rows', c.single ? 'row 1' : c.batch ? '2,500 rows' : 'rows 1 to n')];
    if (c.other !== 'none') sessions.push(session(2, c.other === 'same' ? c.mode : c.other === 'table' ? 'table' : 'X', c.other === 'same' ? 'rows.r1' : 'rows.r9999', c.other === 'same' ? 'row 1' : 'row 9,999'));
    return { ...picture(`${sentence(c.title)}: what each session does`, table, sessions), legend: ['S: shared, to read', 'U: update, to read and then write', 'X: exclusive, to write'] };
}
