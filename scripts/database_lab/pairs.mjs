// Two transactions meeting at one row, as a state diagram: what the pair of them does, where escalation.mjs follows one
// transaction's lock. One diagram per isolation level, with only the states and changes that level has, read from the
// engine (row.pairPath) over every case of the locks scene and every schedule. Here is only where each is drawn, and its words.
import { DB, LAB, SCENARIO } from './util.mjs';
import { decisionDag, GRANTED, WAITS, ABORTED } from './algorithms.mjs';

const CASES = ['shared-shared', 'shared-exclusive', 'exclusive-shared', 'exclusive-exclusive', 'lock-upgrade'], SLOTS = 6;
/** The scene's Isolation slider (`guard`) starts with no isolation, so a level is one further there. */
export const PAIR_LEVELS = [0, 1, 2, 3, 4].map(n => DB.dbLevel(n));
export const guardOf = level => level + 1;
const READ_COMMITTED = PAIR_LEVELS.indexOf('Read Committed');

const BLOCKS = [
    ['none', 'NO LOCK', 'none', [1.5, 0], 'client', 'nobody uses the row'],
    ['s', 'ONE READS', 's', [0.7, 1], 'processor', 'S lock'],
    ['x', 'ONE WRITES', 'x', [2.7, 1], 'processor', 'X lock'],
    ['ss', 'BOTH READ', 'ss', [0, 2], 'processor', 'S and S together'],
    ['sw', 'WRITER WAITS', 'sw', [1.25, 2], 'worker', 'for the reader', WAITS],
    ['xw', 'THE OTHER WAITS', 'xw', [2.4, 2], 'worker', 'for the writer', WAITS],
    ['ssw', 'UPGRADE WAITS', 'ssw', [0, 3], 'worker', 'S to X, other has S', WAITS],
    ['dead', 'DEADLOCK', 'dead', [0, 4], 'worker', 'both wait for ever', ABORTED],
    ['aborted', 'ABORTED', 'aborted', [0, 5], 'store', 'must start again', ABORTED],
    ['lost', 'UPDATE LOST', 'lost', [0, 5], 'store', 'one write is erased', ABORTED],
    ['turn', 'WAITER’S TURN', 'turn', [1.5, 4], 'processor', 'it gets its lock'],
    ['released', 'RELEASED', 'released', [1.5, 5], 'store', 'nobody waits', GRANTED],
];
// The ports and words of each arrow.
const ARROWS = {
    'none>s': ['w', 'n', 'read'], 'none>x': ['e', 'n', 'write'], 'none>aborted': ['w', 'n', 'conflict'],
    's>ss': ['s-far', 'n-right', 'other reads'], 'ss>s': ['n', 'w', 'commit'], 's>sw': ['s-right', 'n-near', 'other writes'], 's>x': ['e', 'w', 'write: upgrade'],
    'x>xw': ['s-left', 'n', 'other comes'], 'ss>ssw': ['s', 'n', 'one writes'], 'ssw>dead': ['s', 'n', 'both write'],
    'dead>aborted': ['s', 'n', 'the victim'], 'dead>turn': ['e', 'w', 'the other'], 'sw>turn': ['s', 'n-left', 'commit'], 'xw>turn': ['s', 'e', 'commit'],
    'turn>aborted': ['w', 'e', 'conflict'], 'turn>released': ['s', 'n', 'commit'],
    's>released': ['s', 'w-up', 'commit'], 'released>lost': ['w-down', 'e-down', 'old value used'], 'x>released': ['s-right', 'e', 'commit'],
};
const PORTS = [['w-up', 'left', 0.45], ['w-down', 'left', -0.45], ['e-down', 'right', -0.45], ['s-left', 'bottom', -0.657], ['s-right', 'bottom', 0.877], ['s-far', 'bottom', -0.877], ['n-left', 'top', -0.548], ['n-near', 'top', -0.329], ['n-right', 'top', 0.657]]
    .map(([id, side, offset]) => ({ id, side, offset }));

const movesAt = new Map(), turnsAt = new Map();
/** Every change the engine makes at one level, each 'from>to', in the order of ARROWS. */
export function pairMoves(level) {
    if (movesAt.has(level)) return movesAt.get(level);
    const seen = new Set(), turns = new Set();
    for (const id of CASES) for (let mask = 0; mask < 1 << SLOTS; mask++) {
        const order = Array.from({ length: LAB.limits.ORDER_SLOTS }, (_, i) => (i < SLOTS ? 1 + (mask >> i & 1) : 0));
        for (const { pairPath: path, pairInfo } of DB.dbGuardTrace(SCENARIO[id], guardOf(level), order)) {
            for (let i = 1; i < path.length; i++) seen.add(`${path[i - 1]}>${path[i]}`);
            const did = /^T\d (reads|writes|tries to write)/.exec(pairInfo.turn ?? '');
            if (did) turns.add(did[1]);
        }
    }
    const stray = [...seen].filter(move => !ARROWS[move]);
    if (stray.length) throw new Error(`no arrow drawn for [${stray}]`);
    turnsAt.set(level, ['reads', 'writes', 'tries to write'].filter(t => turns.has(t)).join(' or '));
    movesAt.set(level, Object.keys(ARROWS).filter(move => seen.has(move)));
    return movesAt.get(level);
}
/** What the one who waited does when its turn comes, at one level: 'writes', 'reads or writes', 'tries to write'. */
export const waiterDoes = level => (pairMoves(level), turnsAt.get(level));
/** The words on an arrow at one level: a short S lock ends with the read, not with the transaction. */
export const pairWords = (move, level) => (move === 's>released' && level === READ_COMMITTED ? 'row read' : ARROWS[move][2]);
function pairTree(level) {
    const moves = pairMoves(level), used = new Set(moves.flatMap(m => m.split('>')));
    return { ports: PORTS, blocks: BLOCKS.filter(([id]) => used.has(id)).map(b => (b[0] === 'turn' ? [...b.slice(0, 5), `it ${waiterDoes(level)}`] : b)),
        edges: moves.map(move => { const [from, to] = move.split('>'), [out, into] = ARROWS[move]; return [from, out, to, into, pairWords(move, level)]; }) };
}

const PROMPT = 'Explain this state diagram of two transactions using the same row. A state is what both do together, not one lock: nobody, one reads, both read, one writes, somebody waits, deadlock, the waiter’s turn (its box says what it does then: read, write, or only try to write). It holds only what can happen at this isolation level. Say which state they are in now, who holds the lock and who waits, and which arrows leave it. Ask for the next state before showing it.';
const shownAt = level => `guard == ${guardOf(level)}`;
/** The five diagrams, all in one place, the level's own shown. */
export const pairStates = () => PAIR_LEVELS.flatMap((name, level) => [
    { type: 'text', id: `pair-title-${level}`, text: name, position: [0, 8.1, 0.1], color: '#ffd166', visibleExpr: shownAt(level) },
    { ...decisionDag(pairTree(level), [-10.5, 6, 0], { id: `pair-states-${level}`, label: `${name}: two transactions, one row`, path: 'pairPath', info: 'pairInfo', prompt: PROMPT }), visibleExpr: shownAt(level) },
]);
export const PAIR_CAMERA = { position: [0, -3.6, 22.5], target: [0, -3.6, 0] };

// ── The same diagrams in the Illustration tab ────────────────────────────────
const NODES = [['none', 'no lock', [1.7, 0]], ['s', 'one reads', [0.8, 1]], ['x', 'one writes', [2.6, 1]], ['ss', 'both read', [0, 2]], ['sw', 'writer waits', [1.7, 2], 'warn'],
    ['xw', 'other waits', [3.2, 2], 'warn'], ['ssw', 'upgrade waits', [0, 3], 'warn'], ['dead', 'deadlock', [0, 4], 'bad'], ['aborted', 'one aborted', [0, 5], 'bad'],
    ['lost', 'update lost', [0, 5], 'bad'], ['turn', 'waiter’s turn', [1.7, 4]], ['released', 'released', [1.7, 5], 'good']];
const NOTES = [
    'A read takes no lock, so only two writers meet. The second waits, then overwrites: if both read before, one update is lost.',
    'S ends with the read. A reader waits for a writer, never a writer for a reader. Two who read and then write can still lose an update.',
    'S stays until commit, so a writer waits for a reader, and two readers who both want to write deadlock. No update is lost.',
    'Readers take no lock. The second writer waits, and is aborted if the first one commits. So it never overwrites what it did not see.',
    'The same states as Repeatable Read on one row. It also locks the condition, so no new row can appear.',
];
const pairLegend = (used, moves) => [
    ...(used.has('s') ? ['one reads: holds an S lock on the row'] : []), 'one writes: holds an X lock on the row', 'yellow: one waits for the other',
    ...(used.has('ssw') ? ['upgrade: a reader that now wants to write'] : []), ...(used.has('dead') ? ['the victim: the one the database aborts, so that the other goes on'] : []),
    ...(used.has('lost') ? ['old value used: it wrote what it had computed before the other committed'] : []),
    ...(moves.includes('turn>aborted') ? ['conflict: the row changed after the snapshot'] : []), 'commit: a transaction ends and lets its locks go',
];
const pairDiagram = level => {
    const moves = pairMoves(level), used = new Set(moves.flatMap(m => m.split('>')));
    const tone = to => (['dead', 'aborted', 'lost'].includes(to) ? { tone: 'bad' } : ['sw', 'xw', 'ssw'].includes(to) ? { tone: 'warn' } : {});
    return {
        type: 'state', title: `${PAIR_LEVELS[level]}: T1 and T2 on one row`,
        items: [{ kind: 'graph', id: 'pair', directed: true, layout: 'grid',
            nodes: NODES.filter(([id]) => used.has(id)).map(([id, label, at, t]) => ({ id, label: id === 'turn' ? `waiter ${waiterDoes(level)}` : label, at, ...(t ? { tone: t } : {}) })),
            edges: moves.map(move => { const [from, to] = move.split('>'); return { from, to, label: pairWords(move, level), ...tone(to) }; }) }],
        legend: pairLegend(used, moves), caption: NOTES[level],
    };
};
export const pairIllustrations = () => PAIR_LEVELS.map((_, level) => pairDiagram(level));

/** How a case ends at a level on its own schedule, as the engine played it. */
export function pairOutcome(id, level) {
    const end = DB.dbGuardTrace(SCENARIO[id], guardOf(level), DB.dbOrder(SCENARIO[id])).at(-1);
    if (end.m_deadlocks) return 'deadlock, one aborted';
    if (end.m_aborts) return 'one aborted';
    if (end.anomalies.includes('lost-update')) return 'update lost';
    if (end.anomalies.length) return end.anomalies[0].replace('-', ' ');
    return end.m_waits ? 'waits' : 'no waiting';
}
