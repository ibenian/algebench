// A database table: drawn (columns with keys, partitions, "…" for what isn't drawn) and animated (CRUD, each with
// the work it really does: through the index at once, a partition or the whole table scanned row by row).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeDiagram} from '/structure/model.js';
import {layoutDiagram} from '/structure/layout.js';
import {animationFromExpert, planAnimation, type Plan} from '/structure/animation.js';

const measure = {text: (t: string, size: number) => t.length * size * 0.6, tex: () => ({w: 20, h: 14})};

const USERS = {kind: 'table', id: 'users', label: 'users',
    columns: [{name: 'id', key: 'pk'}, 'name', {name: 'region', key: 'partition'}, '…'],
    rows: [[1, 'Ann', 'EU'], [3, 'Cem', 'EU'], {id: 'b', cells: [2, 'Bob', 'US']}, '…']};

test('a table is drawn with its keys, its partitions and "…" for what is not drawn', () => {
    const n = normalizeDiagram({items: [USERS]});
    assert.deepEqual(n.problems, []);
    const t = n.diagram!.root.items[0]!;
    assert.equal(t.kind, 'table');
    if (t.kind !== 'table') return;
    assert.deepEqual(t.columns.map(c => [c.id, c.key ?? '', !!c.more]), [['id', 'pk', false], ['name', '', false], ['region', 'partition', false], ['more3', '', true]]);
    assert.equal(t.partition, 2);
    assert.deepEqual(t.rows.map(r => r.more ? '…' : r.id), ['0', '1', 'b', '…']);
    assert.ok(n.addresses.has('users.b.name') && n.addresses.has('users.0') && n.addresses.has('users.b'));
    const l = layoutDiagram(n.diagram!, measure as never);
    const texts = l.prims.filter(p => p.t === 'text').map(p => (p as {text: string}).text);
    for (const t of ['users', 'table', 'id', 'PK', 'PARTITION', 'EU', 'US', 'Bob', '⋮', '…']) assert.ok(texts.includes(t), `draws ${t}`);
    // One gutter label per partition, not per row.
    assert.equal(texts.filter(t => t === 'EU').length, 3);   // the gutter's EU, and Ann's and Cem's cells
});

const values = (plan: Plan, k: number) => {
    const t = (plan.frames[k]!.diagram.items as Record<string, unknown>[])[0]!;
    return (t.rows as {cells: string[]; more?: boolean}[]).map(r => r.more ? '…' : r.cells.join(' '));
};
const anim = (steps: object[]) => planAnimation({title: 't', scene: {items: [structuredClone(USERS)]}, steps: steps.map(st => ({say: '', ...st})) as never});
const act = (op: string, m: object = {}) => ({op, target: 'users', targets: [], index: null, index2: null, value: '', key: '', expect: null, ...m});

test('a key found through the index at once; another column scanned row by row; a partition only its own rows', () => {
    const byKey = anim([{actions: [act('select', {key: '2'})]}]);
    assert.deepEqual(byKey.problems, []);
    assert.equal(byKey.steps[0]!.to - byKey.steps[0]!.from, 1);
    assert.match(byKey.frames.at(-1)!.work!.cost, /index/);
    const scan = anim([{actions: [act('select', {key: 'name=Bob'})]}]);
    assert.equal(scan.frames.at(-1)!.work!.count, 3);
    assert.match(scan.frames.at(-1)!.work!.cost, /full scan/);
    assert.ok(scan.frames.filter(f => f.via === 'seq').length === 3);
    const part = anim([{actions: [act('select', {key: 'region=EU'})]}]);
    assert.equal(part.frames.at(-1)!.work!.count, 2);
    assert.match(part.frames.at(-1)!.work!.cost, /partition/);
});

test('insert goes into its partition; a duplicate key is refused; update and delete change what they find', () => {
    const plan = anim([
        {actions: [act('insert', {value: '4, Dia, EU'})]},
        {actions: [act('insert', {value: '1, Eve, US'})]},
        {actions: [act('update', {key: '3', value: 'name=Can'})]},
        {actions: [act('delete', {key: 'name=Bob'})]},
    ]);
    assert.deepEqual(plan.problems, []);
    assert.deepEqual(values(plan, plan.steps[0]!.to), ['1 Ann EU', '3 Cem EU', '4 Dia EU', '2 Bob US', '…']);
    assert.deepEqual(values(plan, plan.steps[1]!.to), ['1 Ann EU', '3 Cem EU', '4 Dia EU', '2 Bob US', '…']);
    assert.ok(plan.frames[plan.steps[1]!.to]!.fx?.some(f => f.kind === 'miss'));
    assert.deepEqual(values(plan, plan.steps[2]!.to), ['1 Ann EU', '3 Can EU', '4 Dia EU', '2 Bob US', '…']);
    assert.deepEqual(values(plan, plan.steps[3]!.to), ['1 Ann EU', '3 Can EU', '4 Dia EU', '…']);
});

test('the expert writes a table flat: columns as name:key, rows by ";"', () => {
    const {animation, problems} = animationFromExpert({shapes: [{id: 'users', kind: 'table', keys: 'id:pk, name, …', values: '1, Ann; 2, Bob; …'}], steps: [{say: 'Find Bob.', action: 'select', target: 'users', key: 'name=Bob'}]});
    assert.deepEqual(problems, []);
    const t = animation.scene.items[0] as Record<string, unknown>;
    assert.deepEqual(t.columns, [{name: 'id', key: 'pk'}, 'name', '…']);
    assert.deepEqual(t.rows, [{cells: ['1', 'Ann']}, {cells: ['2', 'Bob']}, '…']);
    const plan = planAnimation(animation);
    assert.deepEqual(plan.problems, []);
    assert.equal(plan.frames.at(-1)!.work!.count, 2);
});

test('what the model writes loosely still plays: a bare WHERE without a key column, a bare update value, an expect', () => {
    const plan = planAnimation({title: 't', scene: {items: [{kind: 'table', id: 'orders', columns: ['item', 'buyer'], rows: [['listing', '0'], ['invoice', '0']]}]},
        steps: [{say: '', actions: [{op: 'update', target: 'orders', targets: [], index: null, index2: null, value: 'Alice', key: 'listing', expect: ['listing', 'Alice; invoice', '0']}]}]} as never);
    assert.deepEqual(plan.problems, []);
    const t = (plan.frames.at(-1)!.diagram.items as Record<string, unknown>[])[0]!;
    assert.deepEqual((t.rows as {cells: string[]}[]).map(r => r.cells.join(' ')), ['listing Alice', 'invoice 0']);
    assert.match(plan.frames.at(-1)!.work!.cost, /full scan/);
    assert.ok(plan.frames.some(f => f.via === 'seq'));
});

test('a value updated is set', () => {
    const plan = planAnimation({title: 't', scene: {items: [{kind: 'value', id: 'best', value: '-2'}]},
        steps: [{say: '', actions: [{op: 'update', target: 'best', targets: [], index: null, index2: null, value: '3', key: '', expect: null}]}]} as never);
    assert.deepEqual(plan.problems, []);
    assert.equal((plan.frames.at(-1)!.diagram.items as Record<string, unknown>[])[0]!.value, '3');
});
