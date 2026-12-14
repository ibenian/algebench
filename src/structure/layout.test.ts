import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {addressesOf, normalizeDiagram} from '/structure/model.js';
import {layoutDiagram, type Prim} from '/structure/layout.js';
import {type Anchor, type Pt, inflate, segmentHits} from '/structure/geometry.js';

const lay = (raw: unknown) => {
    const n = normalizeDiagram(raw);
    assert.deepEqual(n.problems, []);
    return {n, l: layoutDiagram(n.diagram!)};
};

/** Every diagram authored in a lesson: each code file's illustration and recipe. */
function lessonStructures(): {where: string; structure: unknown}[] {
    const out: {where: string; structure: unknown}[] = [];
    const walk = (dir: string) => {
        for (const name of readdirSync(dir)) {
            const p = join(dir, name);
            if (statSync(p).isDirectory()) walk(p);
            else if (name.endsWith('.json')) {
                const json = JSON.parse(readFileSync(p, 'utf8')) as {codeFiles?: {path: string; structure?: unknown; recipe?: unknown}[]};
                // A file's Algorithm Recipe is a diagram too, drawn by the same renderer.
                for (const f of json.codeFiles ?? []) for (const [field, d] of [['structure', f.structure], ['recipe', f.recipe]] as const)
                    if (d) out.push({where: `${p} ${f.path}${field === 'recipe' ? ' (recipe)' : ''}`, structure: d});
            }
        }
    };
    walk('scenes');
    return out;
}

const LRU = {
    items: [
        {kind: 'map', id: 'cache', dir: 'row', entries: [{key: 'a', value: '•'}, {key: 'b', value: '•'}]},
        {kind: 'list', id: 'list', doubly: true, items: [{id: 'b', fields: [{name: 'key', value: 'b'}]}, {id: 'a', fields: [{name: 'key', value: 'a'}]}]},
    ],
    links: [{from: 'cache.a.value', to: 'list.a'}, {from: 'cache.b.value', to: 'list.b'}],
};

const near = (p: Pt, a: Anchor, tol = 1.5) => a.round
    ? Math.abs(Math.hypot(p.x - (a.x + a.w / 2), p.y - (a.y + a.h / 2)) - a.w / 2) < tol
    : (p.x >= a.x - tol && p.x <= a.x + a.w + tol && p.y >= a.y - tol && p.y <= a.y + a.h + tol)
        && (Math.abs(p.x - a.x) < tol || Math.abs(p.x - a.x - a.w) < tol || Math.abs(p.y - a.y) < tol || Math.abs(p.y - a.y - a.h) < tol);

/** The links' line paths and their arrowheads, in drawing order. */
const linkPaths = (prims: Prim[]) => prims.filter((p): p is Prim & {t: 'path'} => p.t === 'path' && /\bsv-link\b/.test(p.cls));
const heads = (prims: Prim[]) => prims.filter((p): p is Prim & {t: 'path'} => p.t === 'path' && p.kind === 'closed');

test('the same diagram lays out the same way every time', () => {
    assert.deepEqual(lay(LRU).l, lay(LRU).l);
});

test('every address has an outline to link to', () => {
    for (const {where, structure} of lessonStructures()) {
        const n = normalizeDiagram(structure);
        assert.deepEqual(n.problems, [], where);
        const l = layoutDiagram(n.diagram!);
        for (const a of addressesOf(n)) assert.ok(l.anchors.has(a) || /-.+$/.test(a), `${where}: ${a} has no anchor`);
    }
});

test('a link starts on its source\'s outline and its arrowhead touches the target\'s', () => {
    const {l} = lay(LRU);
    const paths = linkPaths(l.prims), tips = heads(l.prims).filter(h => /sv-head/.test(h.cls));
    assert.equal(paths.length, 2);
    LRU.links.forEach((link, i) => {
        assert.ok(near(paths[i]!.pts[0]!, l.anchors.get(link.from)!), `link ${i} starts on ${link.from}`);
        assert.ok(near(tips[tips.length - 2 + i]!.pts[0]!, l.anchors.get(link.to)!), `link ${i} ends on ${link.to}`);
    });
});

test('links go around the cells and nodes they don\'t connect', () => {
    const {l} = lay({
        layout: 'row',
        items: [{kind: 'array', id: 'a', items: [1, 2, 3, 4, 5]}],
        links: [{from: 'a.0', to: 'a.4', route: 'orthogonal'}],
    });
    const [path] = linkPaths(l.prims);
    for (const k of ['a.1', 'a.2', 'a.3']) {
        const cell = inflate(l.anchors.get(k)!, -1);
        for (let i = 1; i < path!.pts.length; i++) assert.ok(!segmentHits(path!.pts[i - 1]!, path!.pts[i]!, cell), `crosses ${k}`);
    }
});

test('cells of an array sit side by side without overlapping, sized to the widest value', () => {
    const {l} = lay({items: [{kind: 'array', id: 'a', items: [1, 'a longer value', 3]}]});
    const cells = [0, 1, 2].map(i => l.anchors.get(`a.${i}`)!);
    assert.ok(cells[0]!.x + cells[0]!.w <= cells[1]!.x && cells[1]!.x + cells[1]!.w <= cells[2]!.x);
    assert.equal(new Set(cells.map(c => c.w)).size, 1);
    assert.equal(new Set(cells.map(c => c.y)).size, 1);
});

test('structures grow with their content', () => {
    const w = (n: number) => lay({items: [{kind: 'array', id: 'a', items: Array.from({length: n}, (_, i) => i)}]}).l.w;
    assert.ok(w(8) > w(4));
    const tree = (depth: number) => {
        let node: unknown = 1;
        for (let i = 0; i < depth; i++) node = {value: i, children: [node, {value: `x${i}`}]};
        return lay({items: [{kind: 'tree', id: 't', root: node}]}).l.h;
    };
    assert.ok(tree(4) > tree(2));
});

test('a binary search tree reads sorted left to right', () => {
    const {l} = lay({items: [{kind: 'tree', id: 't', binary: true, root: {value: 8, left: {value: 3, right: 6}, right: {value: 10, right: 14}}}]});
    const xs = ['3', '6', '8', '10', '14'].map(k => l.anchors.get(`t.${k}`)!.x);
    assert.deepEqual([...xs].sort((a, b) => a - b), xs);
});

test('only the engine\'s own classes are drawn; authored text stays text', () => {
    const {l} = lay({items: [{kind: 'value', id: 'v', label: '<script>alert(1)</script>', value: '"><img onerror=x>'}]});
    for (const p of l.prims) assert.match(p.cls, /^[a-z0-9 -]+$/, p.cls);
    const texts = l.prims.filter(p => p.t === 'text').map(p => (p as {text: string}).text);
    assert.ok(texts.includes('<script>alert(1)</script>'));
});

test('pointers on one element from one side share a label; a range brackets its span', () => {
    const {l} = lay({
        items: [{kind: 'array', id: 'a', items: [1, 2, 3, 4]}],
        pointers: [{to: 'a.1', label: 'lo', side: 'bottom'}, {to: 'a.1', label: 'mid', side: 'bottom'}],
        ranges: [{from: 'a.0', to: 'a.2', label: 'window', side: 'top'}],
    });
    const texts = l.prims.filter(p => p.t === 'text').map(p => (p as {text: string}).text);
    assert.ok(texts.includes('lo, mid') && texts.includes('window'));
    const bracket = l.prims.find(p => p.t === 'path' && /sv-range/.test(p.cls)) as {pts: Pt[]};
    assert.ok(bracket.pts.every(p => p.y < l.anchors.get('a.0')!.y));
});

test('a link into a box under a framed group\'s title comes in through its top, beside the title, not round its side', () => {
    const {l} = lay({layout: 'column', align: 'center', gap: 'md', items: [
        {kind: 'box', id: 'start', title: 'Start too high', text: 'best = n', shape: 'rect'},
        {kind: 'group', id: 'loop', layout: 'column', frame: true, title: '↻ each j < i that reaches i', items: [
            {kind: 'box', id: 'look', title: 'Look up, don\'t recurse', text: 'best = min(best, dp[j] + 1)', shape: 'rect'}]}],
        links: [{from: 'start', to: 'look'}]});
    const look = l.anchors.get('look')!, path = linkPaths(l.prims)[0]!.pts, end = path.at(-1)!, before = path.at(-2)!;
    // It ends on the box's top edge, coming straight down onto it.
    assert.ok(Math.abs(end.y - look.y) < 8 && end.x > look.x && end.x < look.x + look.w, `ends at ${JSON.stringify(end)}`);
    assert.ok(Math.abs(before.x - end.x) < 0.5 && before.y < end.y, 'its last piece runs straight down');
});

test('a link to a cell level with its source comes in from outside, never across the cell to its far border', () => {
    const {l} = lay({layout: 'row', items: [
        {kind: 'matrix', id: 'm', label: 'matrix', indices: true, rows: [[0, 1, 1, 0], [1, 0, 1, 0], [1, 1, 0, 1], [0, 0, 1, 0]]},
        {kind: 'value', id: 'v', label: 'two cells', value: 'two cells'}],
        links: [{from: 'v', to: ['m.2.3', 'm.3.2']}]});
    linkPaths(l.prims).forEach((path, i) => {
        const to = ['m.2.3', 'm.3.2'][i]!, inside = inflate(l.anchors.get(to)!, -1);
        for (let j = 1; j < path.pts.length; j++) assert.ok(!segmentHits(path.pts[j - 1]!, path.pts[j]!, inside), `the link to ${to} crosses it`);
    });
});

const SEQUENCE = {title: 'allow at t = 12', items: [{kind: 'sequence', id: 'seq', participants: [
    {id: 'client', name: 'client', type: 'actor'}, {id: 'lim', name: 'lim: SlidingCounter'}, {id: 'counts', name: 'counts: dict'}],
messages: [
    {from: 'client', to: 'lim', text: "allow('u1', 12)"},
    {from: 'lim', to: 'counts', text: "get(('u1', 1), 0)"},
    {from: 'counts', to: 'lim', text: '1', type: 'return'},
    {note: 'estimate = 1 + 3 × 0.8 = 3.4', over: 'lim'},
    {fragment: 'alt', label: '[estimate ≥ limit]', messages: [{from: 'lim', to: 'client', text: 'False', type: 'return'}],
        else: [{label: '[else]', messages: [{from: 'lim', to: 'lim', text: 'record(u1)'}, {from: 'lim', to: 'client', text: 'True', type: 'return'}]}]},
]}]};

test('a sequence diagram: every participant, message, note and fragment has an address; calls are numbered', () => {
    const {n, l} = lay(SEQUENCE);
    for (const a of ['seq.client', 'seq.lim', 'seq.counts', 'seq.m1', 'seq.m2', 'seq.m3', 'seq.n1', 'seq.f1', 'seq.m4', 'seq.m5', 'seq.m6'])
        assert.ok(addressesOf(n).includes(a), a);
    const texts = l.prims.flatMap(p => p.t === 'text' ? [p.text] : []);
    assert.ok(texts.includes("1: allow('u1', 12)") && texts.includes("2: get(('u1', 1), 0)") && texts.includes('3: record(u1)'));
    assert.ok(texts.includes('1') && texts.includes('False') && texts.includes('alt') && texts.includes('[else]'), 'replies are not numbered');
    // A reply is dashed; a call is solid with a filled head.
    assert.ok(l.prims.some(p => p.t === 'path' && p.own === 'seq.m3' && p.cls.includes('line-dashed')));
    assert.ok(l.prims.some(p => p.t === 'path' && p.kind === 'closed' && p.own === 'seq.m1'));
    // A call opens an activation bar on its receiver.
    assert.ok(l.prims.some(p => p.t === 'rect' && p.cls === 'sv-seq-bar' && p.own === 'seq.lim'));
});

test("a sequence message's label fits between the lifelines it joins, and messages go down in time order", () => {
    const {l} = lay(SEQUENCE);
    const est = (s: string, size: number) => [...s].length * size * 0.56;
    const lifeline = new Map(l.prims.flatMap(p => p.t === 'path' && p.cls.includes('sv-seq-lifeline') ? [[p.own!, p.pts[0]!.x] as const] : []));
    const label = (own: string) => l.prims.find(p => p.t === 'text' && p.own === own && p.cls === 'sv-seq-label') as Prim & {t: 'text'};
    const m1 = label('seq.m1'), m2 = label('seq.m2');
    assert.ok(lifeline.get('seq.lim')! - lifeline.get('seq.client')! >= est(m1.text, 11.5), 'the first call fits');
    assert.ok(lifeline.get('seq.counts')! - lifeline.get('seq.lim')! >= est(m2.text, 11.5));
    assert.ok(m1.y < m2.y && m2.y < label('seq.m3').y);
});

test('a link label gets room between the shapes it joins, so it covers neither', () => {
    const label = 'with lock (__enter__ / __exit__)';
    const {l} = lay({items: [{kind: 'box', id: 'a', title: 'A'}, {kind: 'box', id: 'b', title: 'B'}], layout: 'row', links: [{from: 'a', to: 'b', label}]});
    const a = l.anchors.get('a')!, b = l.anchors.get('b')!;
    assert.ok(b.x - (a.x + a.w) >= [...label].length * 11 * 0.56 + 8, 'the gap is as wide as the label');
    const bg = l.prims.find(p => p.t === 'rect' && p.cls === 'sv-label-bg') as Prim & {t: 'rect'};
    assert.ok(bg.x >= a.x + a.w - 1 && bg.x + bg.w <= b.x + 1, 'the label sits in the gap');
});

test("a sequence note keeps its own line breaks, each line its own row in the box", () => {
    const {l} = lay({items: [{kind: 'sequence', id: 'seq', participants: [{id: 'a'}, {id: 'b'}],
        messages: [{from: 'a', to: 'b', text: 'go()'}, {note: 'tokens = 3\nallowed = True', over: 'b'}]}]});
    const rows = l.prims.filter((p): p is Prim & {t: 'text'} => p.t === 'text' && p.cls === 'sv-seq-note-text');
    assert.deepEqual(rows.map(r => r.text), ['tokens = 3', 'allowed = True']);
    assert.ok(rows[1]!.y > rows[0]!.y);
});

const DECISION = {items: [{kind: 'decision', id: 'dt', root: {question: 'Is the input sorted?', branches: [
    {label: 'yes', then: {choose: 'Two pointers', time: 'O(n)', space: 'O(1)', why: 'walk in from both ends', best: true}},
    {label: 'no', then: {question: 'Memory to spare?', branches: [
        {label: 'yes', then: {choose: 'Hash map', time: 'O(n)', space: 'O(n)', why: 'one pass, look up the complement'}},
        {label: 'no', then: {choose: 'Sort, then two pointers', time: 'O(n log n)', space: 'O(1)', why: 'trade time for memory'}}]}},
]}}]};

test('a decision tree: questions over their answers, leaves as cards with complexity and why, the best marked', () => {
    const {n, l} = lay(DECISION);
    for (const a of ['dt.q1', 'dt.q2', 'dt.l1', 'dt.l2', 'dt.l3']) assert.ok(addressesOf(n).includes(a), a);
    const texts = l.prims.flatMap(p => p.t === 'text' ? [p.text] : []);
    for (const t of ['Is the input sorted?', 'yes', 'no', 'Two pointers', 'time O(n)', 'space O(1)', '★ best']) assert.ok(texts.includes(t), t);
    assert.equal(texts.filter(t => t === '★ best').length, 1);
    assert.ok(l.prims.some(p => p.t === 'rect' && p.id === 'dt.l1' && p.cls.includes('sv-dt-best')));
    // Top down: every answer below its question; siblings side by side without overlapping.
    const box = (a: string) => l.anchors.get(a)!;
    assert.ok(box('dt.l1').y > box('dt.q1').y + box('dt.q1').h && box('dt.q2').y > box('dt.q1').y + box('dt.q1').h);
    assert.ok(box('dt.l2').y > box('dt.q2').y + box('dt.q2').h);
    assert.ok(box('dt.l1').x + box('dt.l1').w <= box('dt.q2').x || box('dt.q2').x + box('dt.q2').w <= box('dt.l1').x, 'siblings do not overlap');
    assert.ok(box('dt.l2').x + box('dt.l2').w <= box('dt.l3').x);
    // Each branch joins its question to its answer, with the answer's label on it.
    assert.deepEqual(l.joins.get('dt.l1#edge'), ['dt.q1', 'dt.l1']);
    assert.ok(l.prims.some(p => p.t === 'text' && p.own === 'dt.q2#edge' && p.text === 'no'));
});

test('more than three leaves under one question are listed in a column, each under its answer, not in a wide row', () => {
    const leaves = ['many servers', 'limit of a million', 'must be exact', 'bursts allowed', 'a stream'].map((label, i) =>
        ({label, then: {choose: `Solution ${i + 1}`, time: 'O(1)', space: 'O(n)', why: 'what changes'}}));
    const {l} = lay({items: [{kind: 'decision', id: 'dt', root: {question: 'As stated: sliding log', branches: leaves}}]});
    const box = (a: string) => l.anchors.get(a)!;
    const q = box('dt.q1'), cards = [1, 2, 3, 4, 5].map(i => box(`dt.l${i}`));
    assert.ok(cards.every(c => c.x === cards[0]!.x), 'one column');
    assert.ok(cards[0]!.y > q.y + q.h && cards.every((c, i) => !i || c.y >= cards[i - 1]!.y + cards[i - 1]!.h), 'top down, no overlap');
    assert.ok(l.w < Math.max(...cards.map(c => c.w)) * 2, 'as narrow as about one card');
    // Each answer sits between the card above and its own card.
    const plate = l.prims.find((p): p is Prim & {t: 'text'} => p.t === 'text' && p.text === 'must be exact')!;
    assert.ok(plate.y < cards[2]!.y && plate.y > cards[1]!.y + cards[1]!.h);
    assert.deepEqual(l.joins.get('dt.l3#edge'), ['dt.q1', 'dt.l3']);
});

test('a long question or justification wraps inside its box', () => {
    const why = 'it reads every element once and keeps only the window it needs, so it never holds the whole stream';
    const {l} = lay({items: [{kind: 'decision', id: 'dt', root: {question: 'Q?', branches: [{label: 'a', then: {choose: 'Sliding window', why}}]}}]});
    const rows = l.prims.filter((p): p is Prim & {t: 'text'} => p.t === 'text' && p.cls === 'sv-dt-why');
    assert.ok(rows.length > 1);
    const leaf = l.anchors.get('dt.l1')!;
    for (const r of rows) assert.ok([...r.text].length * 10.5 * 0.56 <= leaf.w, r.text);
});

test('a tree whose nodes hold phrases is drawn as boxes top down, not as circles as wide as the longest phrase', () => {
    const {l} = lay({items: [{kind: 'tree', id: 't', root: {id: 'a', value: 'Must every window be exact?', children: [
        {id: 'b', value: 'Sliding log, every timestamp kept', edge: 'yes'}, {id: 'c', value: 'Fixed window counter', edge: 'no'}]}}]});
    assert.ok(!l.prims.some(p => p.t === 'circle'), 'no circles');
    for (const a of ['t.a', 't.b', 't.c']) assert.ok(l.prims.some(p => p.t === 'rect' && p.id === a), a);
    assert.ok(l.prims.some(p => p.t === 'text' && p.text === 'yes'), 'the edge label is drawn');
    assert.ok(l.w < 420, `compact: ${l.w}`);
    // A tree of values stays circles.
    const small = lay({items: [{kind: 'tree', id: 't', root: {value: 8, children: [3, 10]}}]}).l;
    assert.equal(small.prims.filter(p => p.t === 'circle').length, 3);
});

test('a graph whose vertices are named by phrases draws boxes as wide as each name, edges meeting their sides', () => {
    const {l} = lay({items: [{kind: 'graph', id: 'g', directed: true, layout: 'layered', nodes: [{id: 'allow', value: 'allow(user)'}, {id: 'script', value: 'self.script'}, {id: 'redis', value: 'redis module'}],
        edges: [['allow', 'script'], ['script', 'redis']]}]});
    assert.ok(!l.prims.some(p => p.t === 'circle'), 'no circles');
    const box = (a: string) => l.anchors.get(a)!;
    for (const a of ['g.allow', 'g.script', 'g.redis']) assert.ok(box(a) && !box(a).round && box(a).h < 40, a);
    assert.ok(box('g.redis').w > box('g.script').w - 30 && box('g.allow').w < 110, 'each box fits its own name');
    assert.ok(box('g.script').y > box('g.allow').y + box('g.allow').h, 'layered: what is depended on sits below');
    // The edge starts at its vertex's box, not inside it.
    const e = l.prims.find(p => p.t === 'path' && p.cls.includes('sv-edge') && (p.pts[0]!.y < box('g.script').y));
    assert.ok(e && e.t === 'path');
    const start = (e as {pts: {x: number; y: number}[]}).pts[0]!, a = box('g.allow');
    assert.ok(Math.abs(start.y - (a.y + a.h)) < 1.5, `starts at the bottom side: ${start.y} vs ${a.y + a.h}`);
    // Short values stay circles.
    const small = lay({items: [{kind: 'graph', id: 'g', nodes: ['A', 'B'], edges: [['A', 'B']]}]}).l;
    assert.equal(small.prims.filter(p => p.t === 'circle').length, 2);
});

test('a graph with shape box draws boxes even for short names, and parts its ranks for edge labels', () => {
    const g = (shape?: string, label = 'registers') => lay({items: [{kind: 'graph', id: 'g', directed: true, ...(shape ? {shape} : {}), nodes: ['init', 'redis'], edges: [{from: 'init', to: 'redis', label}]}]}).l;
    const boxes = g('box');
    assert.ok(!boxes.prims.some(p => p.t === 'circle') && boxes.prims.filter(p => p.t === 'rect' && p.cls.includes('sv-node-box')).length === 2);
    const gap = (l: ReturnType<typeof g>) => l.anchors.get('g.redis')!.y - (l.anchors.get('g.init')!.y + l.anchors.get('g.init')!.h);
    assert.ok(gap(g()) > gap(g(undefined, '4')) + 15, 'a word on the edge gets room, a weight does not need it');
});

test('a link that goes round a box to the one under it still runs an arrow\'s length into its end', () => {
    // A flowchart whose "no" branches go past the narrower boxes under a question, into the wider ones below.
    const box = (id: string, title: string, shape: string, text?: string) => ({kind: 'box', id, title, shape, ...(text ? {text} : {})});
    const {l} = lay({items: [
        box('start', 'Başla: ladder_length', 'round'), box('check_end', 'end not in words?', 'pill'),
        box('init_bfs', 'BFS Başlat', 'round', 'queue = [begin], steps = 1'), box('check_queue', 'queue boş mu?', 'pill'),
        box('pop_word', 'word = queue.popleft()', 'round'), box('check_target', 'word == end?', 'pill'),
        box('expand', 'Her harf için türet: nxt in words?', 'round'), box('ret_steps', 'return steps', 'round'), box('ret_zero', 'return 0', 'round'),
    ], links: [
        {from: 'start', to: 'check_end'}, {from: 'check_end', to: 'ret_zero', label: 'evet', tone: 'bad'}, {from: 'check_end', to: 'init_bfs', label: 'hayır'},
        {from: 'init_bfs', to: 'check_queue'}, {from: 'check_queue', to: 'ret_zero', label: 'evet', tone: 'bad'},
        {from: 'check_queue', to: 'pop_word', label: 'hayır', tone: 'good'}, {from: 'pop_word', to: 'check_target'},
        {from: 'check_target', to: 'ret_steps', label: 'evet', tone: 'good'}, {from: 'check_target', to: 'expand', label: 'hayır'},
        {from: 'expand', to: 'check_queue', label: 'steps += 1', line: 'dashed'},
    ]});
    const paths = linkPaths(l.prims);
    for (const p of paths) {
        const a = p.pts[p.pts.length - 2]!, b = p.pts[p.pts.length - 1]!;
        // The path stops where its arrowhead (7) starts: with it, at least 12 straight into the end.
        assert.ok(Math.hypot(b.x - a.x, b.y - a.y) + 7 >= 11.5, `last piece ${JSON.stringify(p.pts)}`);
    }
    // Nor do two links lie on each other: their straight runs, where they run side by side, keep apart.
    const runs = paths.map(p => p.pts.slice(1).map((q, k) => [p.pts[k]!, q] as const));
    const span = (u: number, v: number) => [Math.min(u, v), Math.max(u, v)] as const;
    for (let i = 0; i < runs.length; i++) for (let j = i + 1; j < runs.length; j++) for (const [p, q] of runs[i]!) for (const [r, t] of runs[j]!) {
        const vertical = Math.abs(p.x - q.x) < .5 && Math.abs(r.x - t.x) < .5, horizontal = Math.abs(p.y - q.y) < .5 && Math.abs(r.y - t.y) < .5;
        if (!vertical && !horizontal) continue;
        const gap = vertical ? Math.abs(p.x - r.x) : Math.abs(p.y - r.y);
        const [a0, a1] = vertical ? span(p.y, q.y) : span(p.x, q.x), [b0, b1] = vertical ? span(r.y, t.y) : span(r.x, t.x);
        const shared = Math.min(a1, b1) - Math.max(a0, b0);
        assert.ok(gap >= 6 || shared <= 12, `links ${paths[i]!.own} and ${paths[j]!.own} lie on each other: ${JSON.stringify([p, q])} ${JSON.stringify([r, t])}`);
    }
});
