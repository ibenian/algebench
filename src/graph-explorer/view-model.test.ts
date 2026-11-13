// node:test — exploration / presentation state (no renderer involved).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GraphEngine } from '/graph-explorer/graph-engine.js';
import { GraphViewModel, type ViewPatch } from '/graph-explorer/view-model.js';

type G = GraphEngine<{ label: string }, null>;

/**   a → b → c → d        (chain)
 *    b → e, c → e         (e shared by b and c)
 *    f → a, d → f         (cycle a b c d f)
 *    x → y                (separate component)
 */
function sample(): G {
    const g: G = new GraphEngine();
    g.batch(() => {
        for (const id of ['a', 'b', 'c', 'd', 'e', 'f', 'x', 'y']) g.addNode(id, { label: id.toUpperCase() });
        const E = (s: string, t: string, type = 'uses') => g.addEdge({ id: `${s}|${type}|${t}`, source: s, target: t, type, data: null });
        E('a', 'b'); E('b', 'c'); E('c', 'd'); E('b', 'e'); E('c', 'e'); E('f', 'a', 'part-of'); E('d', 'f'); E('x', 'y');
    });
    return g;
}

function vmOf(g: G, opts: { maxVisible?: number } = {}) {
    const vm = new GraphViewModel(g, { graphType: 'knowledge', contextId: 'test',
        searchText: (n) => n.data.label.toLowerCase(), ...opts });
    const patches: ViewPatch[] = [];
    const states: string[] = [];
    vm.events.on('view', (p) => patches.push(p));
    vm.events.on('state', (s) => states.push(s.reason));
    return { vm, patches, states };
}

const sorted = (s: Iterable<string>) => [...s].sort();

test('focus defaults to a 1-hop neighbourhood and selects the focus', () => {
    const { vm, patches } = vmOf(sample());
    assert.equal(vm.focusOn('b'), true);
    assert.deepEqual(sorted(vm.visibleNodes), ['a', 'b', 'c', 'e']);
    assert.deepEqual(vm.selection, { kind: 'node', id: 'b' });
    assert.deepEqual(sorted(vm.visibleEdges), ['a|uses|b', 'b|uses|c', 'b|uses|e', 'c|uses|e']);
    assert.equal(patches.length, 1);
    assert.equal(patches[0]!.anchor, 'b');
    assert.equal(vm.focusOn('nope'), false);
});

test('depth: expanding the focus to 2 hops, and back down to 0', () => {
    const { vm } = vmOf(sample());
    vm.focusOn('a');
    assert.deepEqual(sorted(vm.visibleNodes), ['a', 'b', 'f']);
    vm.setFocusDepth(2);
    assert.deepEqual(sorted(vm.visibleNodes), ['a', 'b', 'c', 'd', 'e', 'f']);
    assert.equal(vm.focusDepth, 2);
    vm.setFocusDepth(0);
    assert.deepEqual(sorted(vm.visibleNodes), ['a']);
});

test('expand/collapse keeps nodes still needed by another expanded neighbourhood (shared neighbours)', () => {
    const { vm, patches } = vmOf(sample());
    vm.focusOn('b');                  // a b c e
    vm.expand('c');                   // + d (e already shown)
    assert.deepEqual(sorted(vm.visibleNodes), ['a', 'b', 'c', 'd', 'e']);
    const expandPatch = patches.at(-1)!;
    assert.deepEqual(expandPatch.nodesAdded, ['d'], 'no duplicate add for the shared neighbour e');
    assert.equal(expandPatch.anchor, 'c');
    vm.collapse('c');
    assert.deepEqual(sorted(vm.visibleNodes), ['a', 'b', 'c', 'e'], 'e and c stay: the focus still reaches them');
    assert.deepEqual(patches.at(-1)!.nodesRemoved, ['d']);
    assert.equal(vm.collapse('c'), false, 'collapsing twice is a no-op');
});

test('cycles are visited once; no duplicate nodes or edges', () => {
    const { vm } = vmOf(sample());
    vm.focusOn('a', 6);
    assert.deepEqual(sorted(vm.visibleNodes), ['a', 'b', 'c', 'd', 'e', 'f']);
    assert.equal(vm.visibleEdges.size, 7);
});

test('collapsing the focus shrinks it to depth 0 rather than hiding it', () => {
    const { vm } = vmOf(sample());
    vm.focusOn('c');
    vm.collapse('c');
    assert.deepEqual(sorted(vm.visibleNodes), ['c']);
    assert.equal(vm.focus, 'c');
});

test('history: back restores the previous focus, expansions and selection', () => {
    const { vm } = vmOf(sample());
    vm.focusOn('a');
    vm.expand('b');
    vm.select({ kind: 'edge', id: 'a|uses|b' });
    const before = { vis: sorted(vm.visibleNodes), roots: [...vm.roots], sel: vm.selection };
    vm.focusOn('x');
    assert.deepEqual(sorted(vm.visibleNodes), ['x', 'y']);
    assert.equal(vm.canGoBack, true);
    assert.equal(vm.back(), true);
    assert.equal(vm.focus, 'a');
    assert.deepEqual(sorted(vm.visibleNodes), before.vis);
    assert.deepEqual([...vm.roots], before.roots);
    assert.deepEqual(vm.selection, before.sel);
    assert.equal(vm.back(), true, 'then the view before the expand');
    assert.equal(vm.focus, 'a');
    assert.equal(vm.isExpanded('b'), false);
    assert.equal(vm.back(), false, 'nothing before the first focus');
});

test('forward re-applies what back undid; a new focus clears the forward trail', () => {
    const { vm } = vmOf(sample());
    vm.focusOn('a');
    vm.focusOn('c');
    vm.expand('d');
    assert.equal(vm.canGoForward, false);
    vm.back();                               // undoes the expand
    assert.equal(vm.focus, 'c');
    assert.equal(vm.isExpanded('d'), false);
    vm.back();
    assert.equal(vm.focus, 'a');
    assert.equal(vm.canGoForward, true);
    assert.equal(vm.forward(), true);
    assert.equal(vm.focus, 'c');
    assert.equal(vm.forward(), true);
    assert.deepEqual([...vm.roots], [['c', 1], ['d', 1]], 'expansions come back too');
    assert.equal(vm.forward(), false);
    vm.back();
    vm.back();
    assert.equal(vm.back(), false, 'the empty view before the first focus is not history');
    assert.equal(vm.focus, 'a');
    vm.focusOn('x');                         // new navigation: forward history dropped
    assert.equal(vm.canGoForward, false);
    assert.equal(vm.back(), true);
    assert.equal(vm.focus, 'a');
});

test('selection: nodes and edges, invalid ids ignored, re-selecting is silent', () => {
    const { vm, states } = vmOf(sample());
    vm.focusOn('a');
    states.length = 0;
    vm.select({ kind: 'edge', id: 'a|uses|b' });
    vm.select({ kind: 'edge', id: 'a|uses|b' });
    assert.deepEqual(states, ['selection']);
    vm.select({ kind: 'node', id: 'ghost' });
    assert.deepEqual(vm.selection, { kind: 'node', id: 'a' }, 'nothing valid selected → the focus');
});

test('presentation transitions (embedded → popup → fullscreen) never change exploration state', () => {
    const { vm, patches } = vmOf(sample());
    vm.setPresentation('embedded');
    vm.focusOn('b');
    vm.expand('c');
    vm.select({ kind: 'node', id: 'd' });
    vm.saveViewport({ zoom: 1.7, pan: { x: 12, y: -40 } });
    vm.savePosition('d', { x: 5, y: 6 });
    const snapshot = JSON.stringify({ f: vm.focus, r: [...vm.roots], s: vm.selection, v: sorted(vm.visibleNodes),
        e: sorted(vm.visibleEdges), vp: vm.viewport, p: [...vm.positions], h: vm.historyLength });
    const patchCount = patches.length;
    for (const m of ['popup', 'fullscreen', 'popup', 'embedded', 'closed', 'fullscreen'] as const) vm.setPresentation(m);
    assert.equal(vm.presentation, 'fullscreen');
    assert.equal(patches.length, patchCount, 'no view patches from presentation changes');
    assert.equal(JSON.stringify({ f: vm.focus, r: [...vm.roots], s: vm.selection, v: sorted(vm.visibleNodes),
        e: sorted(vm.visibleEdges), vp: vm.viewport, p: [...vm.positions], h: vm.historyLength }), snapshot);
});

test('presentation changes never mutate graph data', () => {
    const g = sample();
    const { vm } = vmOf(g);
    const rev = g.revision;
    vm.focusOn('a'); vm.expand('b'); vm.collapse('b'); vm.select(null); vm.back();
    vm.setPresentation('fullscreen'); vm.saveViewport({ zoom: 2, pan: { x: 0, y: 0 } }); vm.showOverview(3);
    vm.setRelationTypeVisible('uses', false);
    assert.equal(g.revision, rev);
});

test('runtime data change while open: new node + relation appear incrementally, anchored', () => {
    const g = sample();
    const { vm, patches } = vmOf(g);
    vm.focusOn('b');
    const n = patches.length;
    g.batch(() => {
        g.addNode('new', { label: 'New' });
        g.addEdge({ id: 'b|uses|new', source: 'b', target: 'new', type: 'uses', data: null });
    });
    assert.equal(patches.length, n + 1, 'one view patch for the batched change');
    const p = patches.at(-1)!;
    assert.deepEqual(p.nodesAdded, ['new']);
    assert.deepEqual(p.edgesAdded, ['b|uses|new']);
    assert.deepEqual(p.nodesRemoved, []);
    assert.equal(p.anchor, 'b');
    // a node added far from the view is not shown
    g.addNode('far', { label: 'Far' });
    assert.equal(vm.visibleNodes.has('far'), false);
    // an update to a visible node is forwarded
    g.updateNode('c', { label: 'C2' });
    assert.deepEqual(patches.at(-1)!.nodesUpdated, ['c']);
});

test('removing the focused node clears focus/selection and its neighbourhood', () => {
    const g = sample();
    const { vm, states } = vmOf(g);
    vm.focusOn('x');
    g.removeNode('x');
    assert.equal(vm.focus, null);
    assert.equal(vm.selection, null);
    assert.equal(vm.visibleNodes.size, 0);
    assert.ok(states.includes('data'));
});

test('bounded rendering: the cap limits visible nodes and flags truncation; focus survives', () => {
    const g: G = new GraphEngine();
    g.batch(() => {
        g.addNode('hub', { label: 'hub' });
        for (let i = 0; i < 500; i++) {
            g.addNode(`s${i}`, { label: `s${i}` });
            g.addEdge({ id: `h${i}`, source: 'hub', target: `s${i}`, type: 'uses', data: null });
        }
    });
    const { vm } = vmOf(g, { maxVisible: 50 });
    vm.focusOn('hub');
    assert.equal(vm.visibleNodes.size, 50);
    assert.equal(vm.truncated, true);
    assert.ok(vm.visibleNodes.has('hub'));
    vm.showOverview(10);
    assert.equal(vm.visibleNodes.size, 10);
    assert.ok(vm.visibleNodes.has('hub'), 'overview ranks by degree');
    assert.equal(vm.focus, null);
});

test('relation-type filter hides edges and the neighbours reached only through them', () => {
    const { vm } = vmOf(sample());
    vm.focusOn('a');
    assert.ok(vm.visibleNodes.has('f'));
    vm.setRelationTypeVisible('part-of', false);
    assert.equal(vm.visibleNodes.has('f'), false);
    vm.setRelationTypeVisible('part-of', true);
    assert.ok(vm.visibleNodes.has('f'));
});

test('search: prefix matches rank first', () => {
    const g: G = new GraphEngine();
    g.addNode('1', { label: 'monotonic deque' });
    g.addNode('2', { label: 'deque' });
    g.addNode('3', { label: 'stack' });
    const { vm } = vmOf(g);
    assert.deepEqual(vm.search('deque'), ['2', '1']);
    assert.deepEqual(vm.search('  '), []);
});

test('dispose unsubscribes from the engine (no leaked listeners)', () => {
    const g = sample();
    const before = g.listenerCount;
    const { vm } = vmOf(g);
    assert.equal(g.listenerCount, before + 1);
    vm.dispose();
    assert.equal(g.listenerCount, before);
    assert.equal(vm.events.listenerCount(), 0);
    g.addNode('later', { label: 'L' });   // must not throw or notify
});

test('two contexts over one engine keep independent exploration state', () => {
    const g = sample();
    const global = vmOf(g).vm;
    const lesson = vmOf(g).vm;
    global.showOverview(3);
    lesson.focusOn('c');
    lesson.expand('d');
    assert.equal(global.focus, null);
    assert.equal(global.visibleNodes.size, 3);
    g.addNode('n', { label: 'n' });
    g.addEdge({ id: 'd|uses|n', source: 'd', target: 'n', type: 'uses', data: null });
    assert.ok(lesson.visibleNodes.has('n'), 'lesson context sees the update next to its expansion');
});

test('hidden-neighbour count: what an expand would reveal', () => {
    const { vm } = vmOf(sample());
    vm.focusOn('b');                       // a b c e visible
    assert.equal(vm.hiddenNeighborCount('c'), 1, 'd is hidden');
    assert.equal(vm.hiddenNeighborCount('b'), 0);
    assert.equal(vm.hiddenNeighborCount('a'), 1, 'f via the part-of edge');
    vm.setRelationTypeVisible('part-of', false);
    assert.equal(vm.hiddenNeighborCount('a'), 0, 'filtered relation types do not count');
    vm.expand('c');
    assert.equal(vm.hiddenNeighborCount('c'), 0);
});

test('scope: a local scope limits focus neighbourhoods, overview, search and edges; global restores them', () => {
    const g = sample();
    const { vm, patches } = vmOf(g);
    const local = new Set(['a', 'b', 'c']);                 // "this lesson's" concepts
    vm.focusOn('b');                                        // a b c e
    const rev = g.revision;
    vm.setScope('local', (id) => local.has(id));
    assert.equal(vm.scopeId, 'local');
    assert.deepEqual(sorted(vm.visibleNodes), ['a', 'b', 'c']);
    assert.deepEqual(patches.at(-1)!.nodesRemoved, ['e'], 'switching scope is an incremental diff');
    assert.ok([...vm.visibleEdges].every((e) => e.split('|').every((p, i) => i === 1 || local.has(p))), 'no edge leaves the scope');
    assert.deepEqual(vm.search('e'), [], 'search stays in scope');
    assert.equal(vm.hiddenNeighborCount('c'), 0, 'out-of-scope neighbours are not offered');
    vm.showOverview(10);
    assert.deepEqual(sorted(vm.visibleNodes), ['a', 'b', 'c']);
    vm.back();
    vm.setScope('global', null);
    assert.deepEqual(sorted(vm.visibleNodes), ['a', 'b', 'c', 'e'], 'global restores the full neighbourhood');
    assert.equal(g.revision, rev, 'scope is presentation-only: the graph data never changes');
});

test('scope: a focus outside the scope shows nothing until refocused; data added later is classified live', () => {
    const g = sample();
    const { vm } = vmOf(g);
    vm.focusOn('x');
    const local = new Set(['a', 'b']);
    vm.setScope('local', (id) => local.has(id));
    assert.equal(vm.visibleNodes.size, 0);
    vm.focusOn('a');
    assert.deepEqual(sorted(vm.visibleNodes), ['a', 'b']);
    g.addNode('n', { label: 'n' });
    g.addEdge({ id: 'a|uses|n', source: 'a', target: 'n', type: 'uses', data: null });
    assert.equal(vm.visibleNodes.has('n'), false, 'not in scope yet');
    local.add('n');
    g.updateNode('n', { label: 'N' });                      // any data change re-evaluates the scope
    assert.ok(vm.visibleNodes.has('n'));
});

test('clearFocus: no focus or selection, the view stays, Back restores it', () => {
    const { vm, patches } = vmOf(sample());
    vm.focusOn('b');
    const shown = sorted(vm.visibleNodes);
    const n = patches.length;
    assert.equal(vm.clearFocus(), true);
    assert.equal(vm.focus, null);
    assert.equal(vm.selection, null);
    assert.deepEqual(sorted(vm.visibleNodes), shown, 'nothing disappears');
    assert.equal(patches.length, n, 'no view change');
    assert.equal(vm.clearFocus(), false, 'nothing left to clear');
    vm.back();
    assert.equal(vm.focus, 'b');
    assert.deepEqual(vm.selection, { kind: 'node', id: 'b' });
});

test('the focus is selected by default; another click selects something else; clearing falls back to the focus', () => {
    const { vm } = vmOf(sample());
    vm.focusOn('b');
    assert.deepEqual(vm.selection, { kind: 'node', id: 'b' });
    vm.select({ kind: 'node', id: 'c' });
    assert.deepEqual(vm.selection, { kind: 'node', id: 'c' }, 'clicking another concept selects it');
    vm.select({ kind: 'edge', id: 'b|uses|c' });
    assert.equal(vm.selection!.kind, 'edge', 'relationships can be selected too');
    vm.select(null);                                         // e.g. a click on the background
    assert.deepEqual(vm.selection, { kind: 'node', id: 'b' }, 'nothing selected means the focus');
    vm.showOverview(3);
    vm.select(null);
    assert.equal(vm.selection, null, 'no focus (overview): nothing selected');
    vm.back();
    assert.deepEqual(vm.selection, { kind: 'node', id: 'b' });
});

test('revealPath adds a concept with the hops from the shown graph, keeping the focus', () => {
    const { vm, states } = vmOf(sample());
    vm.focusOn('a', 0);                                    // just a
    vm.savePosition('a', { x: 0, y: 0 });
    assert.deepEqual(vm.revealPath('d'), ['f', 'd']);      // a ← f ← d beats a → b → c → d
    assert.deepEqual(sorted(vm.visibleNodes), ['a', 'd', 'f']);
    assert.equal(vm.focus, 'a');
    assert.deepEqual(vm.selection, { kind: 'node', id: 'd' });
    assert.equal(states.at(-1), 'expansion');
    assert.ok(vm.positions.has('f') && vm.positions.has('d'), 'the chain is placed');
    assert.ok(vm.visibleEdges.has('d|uses|f') && vm.visibleEdges.has('f|part-of|a'));
    // Already shown: only selected.
    assert.deepEqual(vm.revealPath('f'), []);
    assert.deepEqual(vm.selection, { kind: 'node', id: 'f' });
    // Not connected to anything shown: added on its own.
    assert.deepEqual(vm.revealPath('y'), ['y']);
    assert.ok(vm.visibleNodes.has('y') && !vm.visibleNodes.has('x'));
    assert.deepEqual(vm.revealPath('nope'), []);
});

test('focusOn with related: the focus, those concepts and the fewest concepts linking them', () => {
    const { vm } = vmOf(sample());
    assert.equal(vm.focusOn('a', 0, { related: ['d', 'e', 'nope', 'x'] }), true);
    // a ← f ← d (2 hops, not a → b → c → d), then e by 2 hops from what is shown (b or c);
    // x is in another component: no chain, so it comes alone.
    const shown = new Set(vm.visibleNodes);
    for (const id of ['a', 'f', 'd', 'e', 'x']) assert.ok(shown.has(id), id);
    assert.equal(shown.size, 6, sorted(shown).join(','));
    assert.ok(shown.has('b') !== shown.has('c'), 'one linking concept for e, not both');
    assert.equal(vm.focus, 'a');
    assert.deepEqual(vm.selection, { kind: 'node', id: 'a' });
    assert.equal(vm.isExpanded('d'), false);
    // One navigation: Back returns to the view before it.
    vm.focusOn('y', 0);
    vm.back();
    assert.equal(vm.focus, 'a');
    assert.equal(vm.visibleNodes.size, 6);
});

test('hubs: the best-connected concepts in scope; showHubs collapses to them and back', () => {
    const { vm } = vmOf(sample());
    // Distinct neighbours: b and c have 3, a d e f have 2, x and y 1; mean 2, sd ≈ 0.71 → only b and c stand
    // out, too few, so the top three (ties by id).
    assert.deepEqual(vm.hubs(), ['b', 'c', 'a']);
    // A weight changes the ranking: "part-of" (f → a) counting nothing leaves a and f with 1.
    const s = vm.hubScores((e) => (e.type === 'part-of' ? 0 : 1));
    assert.equal(s.get('a'), 1);
    assert.equal(s.get('b'), 3);
    // Scope: only x, y in view → their scores only.
    vm.setScope('xy', (id) => id === 'x' || id === 'y');
    assert.deepEqual(sorted(vm.hubScores().keys()), ['x', 'y']);
    vm.setScope('all', null);

    vm.focusOn('d', 2);
    const before = sorted(vm.visibleNodes);
    assert.equal(vm.showHubs(), true);
    assert.equal(vm.focus, 'd');                        // the focus stays
    assert.equal(vm.hubView, true);
    // d, the hubs b c a, and only what links them: c is next to d, b next to c, a next to b.
    assert.deepEqual(sorted(vm.visibleNodes), ['a', 'b', 'c', 'd']);
    // A plain depth leaves the hubs.
    vm.setFocusDepth(1);
    assert.equal(vm.hubView, false);
    assert.deepEqual(sorted(vm.visibleNodes), ['c', 'd', 'f']);
    // Back: the 2-hop view before the hubs (a depth change is not a navigation of its own).
    vm.back();
    assert.deepEqual(sorted(vm.visibleNodes), before);
    assert.equal(vm.hubView, false);
});

test('Back undoes an expand, and Forward redoes it', () => {
    const { vm } = vmOf(sample());
    vm.focusOn('a');
    const before = sorted(vm.visibleNodes);
    assert.ok(vm.expand('b'));
    const after = sorted(vm.visibleNodes);
    assert.notDeepEqual(after, before, 'the expand shows more');
    assert.ok(vm.back());
    assert.deepEqual(sorted(vm.visibleNodes), before, 'Back returns to the view before the expand');
    assert.equal(vm.focus, 'a');
    assert.ok(!vm.isExpanded('b'));
    assert.ok(vm.forward());
    assert.deepEqual(sorted(vm.visibleNodes), after);
});

test('route: the shortest path through the stops in order, with the link into each step', () => {
    const { vm } = vmOf(sample());
    const r = vm.shortestRoute(['a', 'd']);
    assert.ok(r, 'a reaches d');
    assert.equal(r!.nodes[0], 'a');
    assert.equal(r!.nodes.at(-1), 'd');
    assert.equal(r!.edges.length, r!.nodes.length - 1);
    for (let i = 0; i < r!.edges.length; i++) {
        const e = vm.engine.getEdge(r!.edges[i]!)!;
        assert.deepEqual([e.source, e.target].sort(), [r!.nodes[i]!, r!.nodes[i + 1]!].sort(), 'each link joins its two steps');
    }
    assert.equal(vm.shortestRoute(['a', 'x']), null, 'not connected');
    const via = vm.shortestRoute(['a', 'd', 'a'])!;
    assert.deepEqual(via.nodes, [...r!.nodes, ...r!.nodes.slice(0, -1).reverse()], 'stops in order, there and back');
});

test('showAll adds a route\'s missing concepts and keeps the view', () => {
    const { vm } = vmOf(sample());
    vm.focusOn('a', 0);
    const r = vm.shortestRoute(['a', 'd'])!;
    const added = vm.showAll(r.nodes);
    assert.ok(added.length > 0);
    for (const n of r.nodes) assert.ok(vm.visibleNodes.has(n));
    assert.equal(vm.focus, 'a');
});
