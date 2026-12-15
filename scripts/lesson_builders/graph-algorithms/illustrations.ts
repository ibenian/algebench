// The Illustrations and Algorithm Recipes (structure diagrams, docs/structure-diagrams.md) of the graph-algorithms
// lesson's code files, by code file id. An illustration is a still of the idea the code rests on, mid-run on a small
// graph; a file of several functions draws one framed part per function (`function`), so Type along's Visual Cue shows
// the one being typed. A recipe is the code's steps as a cheat sheet (../recipe.ts).
//
// build.py runs this module and attaches both to the code files: it prints {id: {structure, recipe}} as JSON.
import { recipe } from '../recipe.js';

type Json = Record<string, unknown>;

/** A cell with a tone, else the bare value. */
const t = (value: unknown, tone?: string): unknown => (tone ? { value, tone } : value);
const arr = (id: string, label: string, items: unknown[], extra: Json = {}): Json => ({ kind: 'array', id, label, labelAt: 'left', items, ...extra });
const val = (id: string, label: string, value: unknown, tone?: string, extra: Json = {}): Json => ({ kind: 'value', id, label, value, ...(tone ? { tone } : {}), ...extra });
/** One function's part: framed, titled, and named so Visual Cue shows it only while that function is typed. */
const part = (fn: string, title: string, items: Json[], extra: Json = {}): Json =>
    ({ kind: 'group', id: `part_${fn}`, function: fn, frame: true, title, layout: 'column', align: 'start', gap: 'sm', items, ...extra });
const row = (id: string, items: Json[], extra: Json = {}): Json => ({ kind: 'group', id, layout: 'row', align: 'start', gap: 'md', items, ...extra });
/** Nodes 0..n-1, each with its tone (if any). */
const nodes = (n: number, tone: (i: number) => string | undefined = () => undefined) =>
    Array.from({ length: n }, (_, i) => ({ id: String(i), ...(tone(i) ? { tone: tone(i) } : {}) }));
const edges = (list: [number, number, number?][]) => list.map(([a, b, w]) => (w === undefined ? [String(a), String(b)] : [String(a), String(b), w]));
const INF = '∞';

const ILL: Record<string, { structure: Json; recipe: Json }> = {};

// ── Store a graph ──
ILL['representations'] = {
    structure: {
        title: 'build: every edge goes into both stores, both ways',
        layout: 'column', gap: 'md', given: ['g', 'edges'],
        items: [
            row('input', [
                { kind: 'graph', id: 'g', label: 'the graph', nodes: nodes(4), edges: edges([[0, 1], [0, 2], [1, 2], [2, 3]]) },
                arr('edges', 'edges', ['0–1', '0–2', '1–2', t('2–3', 'accent')], { dir: 'column', indices: false }),
            ], { gap: 'lg', align: 'center' }),
            row('stores', [
                { kind: 'map', id: 'adj', label: 'adj (adjacency list)', header: ['node', 'neighbours'], entries: [
                    { key: 0, value: '1, 2' }, { key: 1, value: '0, 2' }, { key: 2, value: '0, 1, 3' }, { key: 3, value: '2' }] },
                { kind: 'matrix', id: 'matrix', label: 'matrix (adjacency matrix)', indices: true,
                    rows: [[0, 1, 1, 0], [1, 0, 1, 0], [1, 1, 0, t(1, 'accent')], [0, 0, t(1, 'accent'), 0]] },
            ], { gap: 'lg' }),
            part('compare', 'compare(adj, matrix, 1, 3): the same questions, two costs', [
                val('from_list', 'from_list', 'adj[1] = [0, 2]  · O(deg u)'),
                val('from_matrix', 'from_matrix', 'row 1, every cell  · O(V)'),
                val('in_matrix', 'in_matrix', 'matrix[1][3] == 1 → False  · O(1)', 'good'),
                val('in_list', 'in_list', '3 in adj[1] → False  · O(deg u)', 'warn'),
            ]),
        ],
        // Edge 2–3, the last one added, in all three: twice in the list, twice in the matrix.
        highlights: [{ targets: ['g.2-3', 'adj.2.value', 'adj.3.value'], tone: 'accent' }],
        caption: 'The list keeps only real neighbours (O(V + E) space); the matrix keeps every pair (O(V²)) but answers "is u–v an edge?" in one cell.',
    },
    recipe: recipe('build / compare: one graph, two stores', [
        { fn: 'build', steps: [
            { do: 'Empty stores', how: 'adj = [[] …], matrix = [[0] * n …]' },
            { loop: 'each edge (u, v)', steps: [
                { do: 'List both ways', how: 'adj[u].append(v); adj[v].append(u)', key: true },
                { do: 'Matrix both cells', how: 'matrix[u][v] = matrix[v][u] = 1' }] },
            { do: 'Return adj, matrix' }] },
        { fn: 'compare', steps: [
            { do: 'Neighbours: the list', how: 'adj[u]  · O(deg u)' },
            { do: 'Is u–v an edge? the matrix', how: 'matrix[u][v] == 1  · O(1)', key: true },
            { do: 'Return the four answers' }] },
    ], 'Undirected: store every edge twice. Walk neighbours with the list; test an edge with the matrix.'),
};

// ── Depth-first search ──
ILL['dfs'] = {
    structure: {
        title: 'Depth first: as deep as it can go, then back up',
        layout: 'column', gap: 'md', given: ['g'],
        items: [
            { kind: 'graph', id: 'g', label: 'adj', nodes: nodes(7, i => (i === 3 ? 'accent' : i < 2 ? 'good' : undefined)),
                edges: edges([[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [5, 6]]) },
            row('parts', [
                part('dfs_order', 'dfs_order: inside dfs(3)', [
                    arr('visited', 'visited', [t('T', 'good'), t('T', 'good'), 'F', t('T', 'accent'), 'F', 'F', 'F']),
                    arr('order', 'order', [0, 1, t(3, 'accent')], { indices: false }),
                    { kind: 'stack', id: 'calls', label: 'calls', items: ['dfs(0)', 'dfs(1)', t('dfs(3)', 'accent')] },
                    val('components', 'components', 1, undefined, { note: '5 and 6 start the second' }),
                ]),
                part('all_paths', 'all_paths(0 → 4): the second route', [
                    { kind: 'stack', id: 'path', label: 'path', items: [0, 2, t(3, 'accent')] },
                    arr('paths', 'paths', [t('0→1→3→4', 'good')], { indices: false }),
                ]),
            ]),
        ],
        links: [{ id: 'deeper', from: 'g.1', to: 'g.3', label: 'deeper first', tone: 'accent' }],
        caption: 'Go to an unvisited neighbour at once, back up only when none is left. All paths: unmark on the way back (pop), so other routes may pass.',
    },
    recipe: recipe('dfs_order / all_paths: deep first, back up when stuck', [
        { fn: 'dfs_order', steps: [
            { do: 'Nothing visited', how: 'visited = [False] * n' },
            { fn: 'dfs(u)', steps: [
                { do: 'Mark and record u', how: 'visited[u] = True; order.append(u)' },
                { loop: 'each neighbour v', steps: [{ do: 'Unvisited? go deep', how: 'if not visited[v]: dfs(v)', key: true }] }] },
            { loop: 'each s not yet visited', steps: [{ do: 'A new component', how: 'components += 1; dfs(s)' }] },
            { do: 'Return order, components' }] },
        { fn: 'all_paths', steps: [
            { do: 'Start the path', how: 'path = [start]' },
            { test: 'u == target ?', yes: { do: 'Save a copy', how: 'paths.append(path[:])' },
                no: { do: 'Try each v not on path', how: 'append, walk(v), pop', key: true } },
            { do: 'Return paths' }] },
    ], 'Mark, then recurse into each unmarked neighbour. For every path, unmark (pop) on the way back.'),
};

// ── Breadth-first search ──
ILL['bfs'] = {
    structure: {
        title: 'Breadth first: level by level, from a queue',
        layout: 'column', gap: 'md', given: ['g'],
        items: [
            { kind: 'graph', id: 'g', label: 'adj (from 0)', nodes: nodes(6, i => (i === 2 ? 'accent' : i === 5 ? 'good' : i === 4 ? undefined : 'info')),
                edges: edges([[0, 1], [0, 2], [1, 3], [2, 3], [2, 5], [3, 4]]) },
            row('parts', [
                part('bfs', 'bfs: u = 2, dist[u] = 1', [
                    arr('dist', 'dist', [0, 1, t(1, 'accent'), 2, -1, t(2, 'good')]),
                    { kind: 'queue', id: 'queue', label: 'queue', items: [3, t(5, 'good')] },
                ]),
                part('bfs_path', 'bfs_path(0 → 4)', [
                    arr('parent', 'parent', [-1, 0, 0, 1, t(3, 'accent'), 2]),
                    arr('path', 'path', [0, 1, 3, t(4, 'good')], { indices: false, note: '4 → 3 → 1 → 0, reversed' }),
                ]),
            ]),
        ],
        links: [{ id: 'next-level', from: 'g.2', to: 'g.5', label: 'dist 1 + 1', tone: 'good' }],
        caption: 'The queue holds the nodes in order of distance, so a node is first reached by a shortest path. parent records that path, backwards.',
    },
    recipe: recipe('bfs / bfs_path: level by level from start', [
        { fn: 'bfs', steps: [
            { do: 'Start at 0 steps', how: 'dist = [-1] * n; dist[start] = 0; queue = [start]' },
            { loop: 'while the queue has nodes', steps: [
                { do: 'Take the nearest', how: 'u = queue.popleft()' },
                { loop: 'each v not reached', steps: [{ do: 'One step further; queue it', how: 'dist[v] = dist[u] + 1', key: true }] }] },
            { do: 'Return dist' }] },
        { fn: 'bfs_path', steps: [
            { do: 'Search as bfs, mark seen on queueing', how: 'parent[v] = u  (v first reached from u)', key: true },
            { do: 'Stop when target is taken', how: 'if u == target: break' },
            { do: 'Walk back from target', how: 'path.append(parent[path[-1]])' },
            { do: 'Return path reversed' }] },
    ], 'A queue gives nodes in distance order: the first time you reach a node is by a shortest path.'),
};

// ── Iterative deepening ──
ILL['iddfs'] = {
    structure: {
        title: 'iddfs(0 → 5): DFS again and again, one edge deeper each round',
        layout: 'column', gap: 'md', given: ['g'],
        items: [
            row('top', [
                { kind: 'graph', id: 'g', label: 'adj (from 0)', nodes: nodes(6, i => (i === 5 ? 'good' : i === 0 || i === 2 ? 'accent' : i === 4 ? undefined : 'info')),
                    edges: edges([[0, 1], [0, 2], [1, 3], [2, 3], [2, 5], [3, 4]]) },
                { kind: 'stack', id: 'path', label: 'path', items: [t(0, 'accent'), t(2, 'accent'), t(5, 'good')] },
            ], { gap: 'lg', align: 'center' }),
            // Every round starts again from 0; 3 comes up twice in round 2, once on each route to it.
            { kind: 'table', id: 'rounds', label: 'rounds', columns: ['limit', 'dls reaches, in order', 'found 5'],
                rows: [[0, '0', 'no'], [1, '0, 1, 2', 'no'], { id: 'hit', cells: [2, '0, 1, 3, 2, 3, 5', 'yes: return 2'], tone: 'good' }] },
        ],
        highlights: [{ targets: ['g.0-2', 'g.2-5'], tone: 'accent' }],
        caption: 'The first round that finds the target has the fewest edges. Only the route is kept: O(d) memory, paid for by redoing the shallow levels.',
    },
    recipe: recipe('iddfs: the distance of BFS, the memory of DFS', [
        { loop: 'limit = 0, 1, 2, … max_depth', steps: [
            { fn: 'dls(u, limit, path)', steps: [
                { do: 'At the target? Found', how: 'if u == target: return True' },
                { do: 'Limit used up? Back up', how: 'if limit == 0: return False' },
                { loop: 'each v not on path', steps: [
                    { do: 'One edge deeper, one less to spend', how: 'add v, dls(v, limit - 1, path), discard v', key: true }] }] },
            { do: 'Found? Return limit' }] },
        { do: 'Return -1' },
    ], 'DFS with a depth limit; raise the limit by one until it finds the target.'),
};

// ── Grids ──
const IMAGE = [[2, 2, 0], [t(1, 'accent'), 0, 0], [1, 0, 1]];
ILL['grid-graphs'] = {
    structure: {
        title: 'A grid is a graph: each cell is a node, its 4 neighbours the edges',
        layout: 'grid', columns: 2, gap: 'lg',
        items: [
            part('flood_fill', 'flood_fill (DFS): fill(1, 0), color 1 → 2', [
                { kind: 'matrix', id: 'image', label: 'image', rows: IMAGE, indices: true },
                { kind: 'stack', id: 'fills', label: 'calls', items: ['fill(0, 0)', t('fill(1, 0)', 'accent')] },
            ]),
            part('flood_fill_bfs', 'flood_fill_bfs: colour when queued', [
                { kind: 'matrix', id: 'image2', label: 'image', rows: [[2, 2, 0], [2, 0, 0], [1, 0, 1]], indices: true },
                { kind: 'queue', id: 'cells', label: 'queue', items: [t('(1, 0)', 'accent')] },
            ]),
            part('minutes_to_rot', 'minutes_to_rot: after minute 1', [
                { kind: 'matrix', id: 'oranges', label: 'grid', rows: [[2, t(2, 'warn'), 1], [t(2, 'warn'), 1, 0], [0, 1, 1]], indices: true },
                row('rot-state', [val('minutes', 'minutes', 1), val('fresh', 'fresh', 4)], { gap: 'sm' }),
                { kind: 'queue', id: 'ring', label: 'queue', items: ['(0, 1)', '(1, 0)'], note: 'one whole ring per minute' },
            ]),
        ],
        links: [{ id: 'down', from: 'image.0.0', to: 'image.1.0', label: 'down', tone: 'accent' }],
        caption: 'No visited array: changing a cell (new colour, rotten) is the mark. Check the bounds before reading a neighbour.',
    },
    recipe: recipe('grid search: 4 neighbours, the cell itself as the mark', [
        { fn: 'flood_fill', steps: [
            { do: 'Same colour? done', how: 'if old == color: return image' },
            { fn: 'fill(r, c)', steps: [
                { do: 'Off grid or not old? stop', how: 'not in bounds or image[r][c] != old', trap: true },
                { do: 'Colour it, fill the 4 neighbours', how: 'image[r][c] = color', key: true }] },
            { do: 'fill(sr, sc); return image' }] },
        { fn: 'flood_fill_bfs', steps: [
            { do: 'Colour the start, queue it', how: 'image[sr][sc] = color' },
            { loop: 'while the queue has cells', steps: [{ do: 'Each in-bounds old neighbour: colour, queue', how: 'colour when queued', key: true }] },
            { do: 'Return image' }] },
        { fn: 'minutes_to_rot', steps: [
            { do: 'Queue every rotten, count fresh', how: 'many starts at once' },
            { loop: 'while queue and fresh', steps: [
                { do: 'One ring: rot fresh neighbours', how: 'for _ in range(len(queue))', key: true },
                { do: 'A minute passes', how: 'minutes += 1' }] },
            { do: 'Return minutes, or -1 if fresh left' }] },
    ], 'Bounds first, then the cell. Mark by changing the cell. Many starts: queue them all before the first pop.'),
};

// ── Counting islands ──
const sunk = t(0, 'good');
ILL['count-islands'] = {
    structure: {
        title: 'count_islands: the scan meets a 1 that no fill has reached',
        layout: 'row', gap: 'lg', align: 'center',
        items: [
            { kind: 'matrix', id: 'grid', label: 'grid', rows: [[sunk, sunk, 0, 0], [sunk, 0, 0, t(1, 'accent')], [0, 0, 1, 1]], indices: true, note: 'island 1 sunk to 0' },
            { kind: 'group', id: 'state', layout: 'column', gap: 'md', align: 'start', items: [
                val('count', 'count', '1 → 2', 'accent'),
                { kind: 'stack', id: 'calls', label: 'calls', items: [t('sink(1, 3)', 'accent')], note: 'next: (2, 3), then (2, 2)' },
            ] },
        ],
        links: [{ from: 'grid.1.3', to: 'count', label: 'a new island', tone: 'accent' }],
        caption: 'The scan sinks each island at its first cell, so it meets every island as a 1 exactly once: that is the count.',
    },
    recipe: recipe('count_islands: count it, then sink it', [
        { loop: 'each cell of the grid', steps: [
            { do: 'Still land? A new island', how: 'if grid[r][c] == 1: count += 1', key: true },
            { do: 'Sink all of it', how: 'sink(r, c)' }] },
        { fn: 'sink(r, c)', steps: [
            { do: 'Off the grid or not land? stop', how: 'not in bounds or grid[r][c] != 1', trap: true },
            { do: 'Sink it, then its 4 neighbours', how: 'grid[r][c] = 0', key: true }] },
        { do: 'Return count' },
    ], 'One fill covers one island, so the fills started are the islands.'),
};

// ── State-space search ──
ILL['state-space'] = {
    structure: {
        title: 'The graph is not given: generate each state\'s neighbours',
        layout: 'column', gap: 'md',
        items: [
            part('ladder_length', 'ladder_length(hit → cog): change one letter a step', [
                { kind: 'graph', id: 'words', layout: 'row', nodes: [{ id: 'hit', tone: 'good' }, { id: 'hot', tone: 'good' }, { id: 'dot', tone: 'accent' }, { id: 'lot', tone: 'accent' },
                    { id: 'dog' }, { id: 'log' }, { id: 'cog' }],
                edges: [['hit', 'hot'], ['hot', 'dot'], ['hot', 'lot'], ['dot', 'dog'], ['lot', 'log'], ['dog', 'cog'], ['log', 'cog']] },
                row('ladder-state', [
                    { kind: 'queue', id: 'queue', label: 'queue', items: [t('(dot, 3)', 'accent'), t('(lot, 3)', 'accent')] },
                    { kind: 'set', id: 'seen', label: 'seen', items: ['hit', 'hot', 'dot', 'lot'] },
                ]),
            ]),
            part('open_lock', 'open_lock: 8 neighbours, each dial ±1', [
                { kind: 'graph', id: 'dials', layout: 'circle', nodes: [{ id: 's0000', tone: 'accent' }, { id: 's1000' }, { id: 's9000' }, { id: 's0100' }, { id: 's0900' },
                    { id: 's0010' }, { id: 's0090' }, { id: 's0001', tone: 'bad' }, { id: 's0009' }],
                edges: ['s1000', 's9000', 's0100', 's0900', 's0010', 's0090', 's0001', 's0009'].map(s => ['s0000', s]),
                note: 's0001 is a dead end: in seen from the start' },
                { kind: 'set', id: 'deadends', label: 'seen at start (deadends)', items: [t('0001', 'bad')] },
            ]),
        ],
        caption: 'Each state is a node; an edge is one allowed move. BFS still finds the fewest moves; seen keeps both visited and forbidden states.',
    },
    recipe: recipe('state-space BFS: make the neighbours as you go', [
        { fn: 'ladder_length', steps: [
            { do: 'Words as a set; end missing? 0', how: 'words = set(words)' },
            { do: 'Start', how: 'queue = [(begin, 1)]; seen = {begin}' },
            { loop: 'while the queue has words', steps: [
                { do: 'At end? return steps', how: 'if word == end' },
                { do: 'Each one-letter change in words, unseen: queue', how: 'word[:i] + ch + word[i+1:]', key: true }] },
            { do: 'Return 0' }] },
        { fn: 'open_lock', steps: [
            { do: 'Dead ends are seen from the start', how: 'seen = set(deadends)', key: true },
            { loop: 'while the queue has states', steps: [
                { do: 'At target? return turns' },
                { do: 'Each dial ±1 (wrapping), unseen: queue', how: '(int(d) + step) % 10' }] },
            { do: 'Return -1' }] },
    ], 'Don\'t build the graph: generate a state\'s neighbours when you pop it. Put forbidden states in seen.'),
};

// ── Bipartite ──
ILL['bipartite'] = {
    structure: {
        title: 'Two teams: every neighbour gets the other one',
        layout: 'column', gap: 'md', given: ['g'],
        items: [
            { kind: 'graph', id: 'g', label: 'adj', nodes: nodes(5, i => (i === 0 || i === 2 ? 'info' : i === 4 ? 'accent' : 'warn')),
                edges: edges([[0, 1], [1, 2], [2, 3], [3, 0], [2, 4]]) },
            row('parts', [
                part('is_bipartite', 'is_bipartite (BFS): u = 2', [
                    arr('color', 'color', [t(0, 'info'), t(1, 'warn'), t(0, 'info'), t(1, 'warn'), t(1, 'accent')]),
                    { kind: 'queue', id: 'queue', label: 'queue', items: [t(4, 'accent')] },
                ]),
                part('is_bipartite_dfs', 'is_bipartite_dfs: dfs(v, 1 - c)', [
                    { kind: 'stack', id: 'calls', label: 'calls', items: ['dfs(0, 0)', 'dfs(1, 1)', t('dfs(2, 0)', 'accent')] },
                ]),
            ]),
        ],
        links: [{ id: 'other-team', from: 'g.2', to: 'g.4', label: '1 − color[2]', tone: 'accent' }],
        caption: 'A neighbour with no team gets the other one; a neighbour on the SAME team is a clash: an odd cycle, not bipartite.',
    },
    recipe: recipe('is_bipartite: two teams, neighbours opposite', [
        { fn: 'is_bipartite', steps: [
            { do: 'No teams yet', how: 'color = [-1] * n' },
            { loop: 'each uncoloured start s', steps: [
                { do: 'Team 0; queue it', how: 'color[s] = 0' },
                { loop: 'each popped u, each neighbour v', steps: [
                    { test: 'v uncoloured ?', yes: { do: 'Other team; queue', how: 'color[v] = 1 - color[u]', key: true },
                        no: { do: 'Same team? False', how: 'color[v] == color[u]', trap: true } }] }] },
            { do: 'Return True' }] },
        { fn: 'is_bipartite_dfs', steps: [
            { fn: 'dfs(u, c)', steps: [
                { do: 'Colour u', how: 'color[u] = c' },
                { do: 'Uncoloured v: dfs(v, 1 - c); same colour: False', key: true }] },
            { do: 'Each uncoloured s: dfs(s, 0) or False' },
            { do: 'Return True' }] },
    ], 'Colour a start, give every neighbour the other colour; meeting your own colour means an odd cycle.'),
};

// ── Degrees ──
ILL['degrees'] = {
    structure: {
        title: 'Count what goes in and out, or peel the leaves',
        layout: 'row', gap: 'lg', align: 'start',
        items: [
            part('find_judge', 'find_judge: trusted by all, trusts no one', [
                { kind: 'graph', id: 'trust', label: 'a → b: a trusts b', directed: true, nodes: nodes(4, i => (i === 2 ? 'good' : undefined)),
                    edges: edges([[0, 2], [1, 2], [3, 2]]) },
                arr('indeg', 'indeg', [0, 0, t(3, 'good'), 0]),
                arr('outdeg', 'outdeg', [1, 1, t(0, 'good'), 1]),
            ]),
            part('tree_centers', 'tree_centers: peel leaves, layer by layer', [
                { kind: 'graph', id: 'tree', nodes: nodes(6, i => (i === 2 ? 'good' : [0, 4, 5].includes(i) ? 'muted' : undefined)),
                    edges: edges([[0, 1], [1, 2], [2, 3], [3, 4], [2, 5]]) },
                arr('degree', 'degree', [t(0, 'muted'), 1, 1, 1, t(0, 'muted'), t(0, 'muted')]),
                { kind: 'queue', id: 'leaves', label: 'leaves', items: [1, 3], note: 'remaining = 3' },
            ]),
        ],
        caption: 'The judge: in-degree n − 1 and out-degree 0. A tree\'s centre: peel degree-1 leaves until at most 2 nodes remain.',
    },
    recipe: recipe('degrees: count, then read or peel', [
        { fn: 'find_judge', steps: [
            { loop: 'each trust (a, b)', steps: [{ do: 'Count both ends', how: 'outdeg[a] += 1; indeg[b] += 1' }] },
            { do: 'Return p with indeg n−1 and outdeg 0', how: 'indeg[p] == n - 1 and outdeg[p] == 0', key: true },
            { do: 'Else -1' }] },
        { fn: 'tree_centers', steps: [
            { do: 'One node: [0]' },
            { do: 'Build adj and degree; queue every leaf', how: 'degree[i] == 1' },
            { loop: 'while remaining > 2', steps: [
                { do: 'Pop one whole layer of leaves', how: 'remaining -= 1 each', key: true },
                { do: 'A neighbour down to 1 is a new leaf', how: 'degree[nb] -= 1' }] },
            { do: 'Return the leaves left' }] },
    ], 'Judge: in n−1, out 0. Centre: peel leaves a layer at a time until one or two remain.'),
};

// ── Cycle detection ──
ILL['cycle-detection'] = {
    structure: {
        title: 'A cycle: an edge back to a node still on the path',
        layout: 'column', gap: 'md', given: ['g'],
        items: [
            { kind: 'graph', id: 'g', label: 'adj (directed)', directed: true, nodes: nodes(5, i => (i === 4 ? undefined : i === 3 ? 'accent' : 'warn')),
                edges: edges([[0, 1], [1, 2], [2, 3], [3, 1], [0, 4]]) },
            row('parts', [
                part('has_cycle', 'has_cycle: three states', [
                    arr('state', 'state', [t('path', 'warn'), t('path', 'warn'), t('path', 'warn'), t('path', 'accent'), 'new'], { note: 'new · on the path · done' }),
                ]),
                part('has_cycle_undirected', 'has_cycle_undirected: skip the parent', [
                    val('rule', 'v == parent', 'the edge back: skip it'),
                    val('cycle', 'visited v', 'any other: a cycle', 'bad'),
                ]),
                part('has_cycle_kahn', 'has_cycle_kahn: some never freed', [
                    arr('indeg', 'indeg', [0, t(1, 'bad'), t(1, 'bad'), t(1, 'bad'), 0]),
                    val('taken', 'taken', '2 < 5', 'bad'),
                ]),
            ]),
        ],
        highlights: [{ targets: 'g.3-1', tone: 'bad' }],
        caption: 'Directed: reaching a node that is on the path closes a loop. Kahn: nodes on a cycle never reach in-degree 0.',
    },
    recipe: recipe('has_cycle: back edge, or nodes never freed', [
        { fn: 'has_cycle', steps: [
            { fn: 'dfs(u)', steps: [
                { do: 'On the path', how: 'state[u] = 1' },
                { do: 'v on the path? cycle', how: 'state[v] == 1 → True', key: true },
                { do: 'New v: dfs(v); then done', how: 'state[u] = 2' }] },
            { do: 'Each new u: dfs(u)' }] },
        { fn: 'has_cycle_undirected', steps: [
            { fn: 'dfs(u, parent)', steps: [{ do: 'Skip parent; visited v? cycle', how: 'if v == parent: continue', key: true }] },
            { do: 'Each unvisited u: dfs(u, -1)' }] },
        { fn: 'has_cycle_kahn', steps: [
            { do: 'Count indegrees; queue the 0s' },
            { loop: 'while the queue has nodes', steps: [{ do: 'Take it; free its targets', how: 'indeg[v] -= 1 → 0: queue', key: true }] },
            { do: 'Return taken < n' }] },
    ], 'Directed: a back edge to an on-path node. Undirected: any visited node but the parent. Kahn: not all taken.'),
};

// ── Topological sort ──
ILL['topological-sort'] = {
    structure: {
        title: 'Order by dependencies: every edge points forward',
        layout: 'column', gap: 'md', given: ['g'],
        items: [
            { kind: 'graph', id: 'g', label: 'u → v: u before v', directed: true, nodes: nodes(5, i => (i === 0 ? 'good' : i < 3 ? 'accent' : undefined)),
                edges: edges([[0, 1], [0, 2], [1, 3], [2, 3], [3, 4]]) },
            row('parts', [
                part('topo_kahn', 'topo_kahn: 0 taken', [
                    arr('indeg', 'indeg', [t(0, 'muted'), t(0, 'good'), t(0, 'good'), 2, 1]),
                    { kind: 'queue', id: 'queue', label: 'queue', items: [1, 2] },
                    arr('order', 'order', [t(0, 'good')], { indices: false }),
                ]),
                part('topo_dfs', 'topo_dfs: finished first, listed last', [
                    arr('finished', 'order', [4, 3, t(1, 'accent')], { indices: false, note: 'reversed at the end' }),
                ]),
                part('longest_path', 'longest_path: depth along the order', [
                    arr('depth', 'depth', [1, 2, 2, 3, t(4, 'good')]),
                ]),
            ]),
        ],
        caption: 'Kahn takes what waits for nothing. DFS adds a node after all it leads to, so reversed it is an order. Along an order, DP is one pass.',
    },
    recipe: recipe('topological sort: free first, or finish first', [
        { fn: 'topo_dfs', steps: [
            { fn: 'dfs(u)', steps: [
                { do: 'On path; v on path? cycle', how: 'state[v] == 1 → False' },
                { do: 'After its successors: append u', how: 'state[u] = 2; order.append(u)', key: true }] },
            { do: 'Return order reversed' }] },
        { fn: 'topo_kahn', steps: [
            { do: 'Count indegrees; queue the 0s' },
            { loop: 'while the queue has nodes', steps: [{ do: 'Take u; free its targets', how: 'indeg[v] -= 1 → 0: queue', key: true }] },
            { do: 'Return order if all n are in it' }] },
        { fn: 'longest_path', steps: [
            { do: 'Order it; none? -1' },
            { do: 'depth[v] from each u before it', how: 'depth[v] = max(depth[v], depth[u] + 1)', key: true },
            { do: 'Return max(depth)' }] },
    ], 'Kahn: take in-degree 0, free its targets. DFS: append when finished, reverse. DP along the order.'),
};

// ── Union-find ──
ILL['union-find'] = {
    structure: {
        title: 'count_groups: each group is a tree, named by its root',
        layout: 'column', gap: 'md', given: ['edges'],
        items: [
            arr('edges', 'edges', ['0–1', '2–3', '1–2', '4–5', t('0–3', 'bad')], { indices: false }),
            { kind: 'graph', id: 'forest', label: 'parent links (x → parent[x])', directed: true,
                nodes: nodes(6, i => (i === 0 || i === 4 ? 'good' : undefined)), edges: edges([[1, 0], [2, 0], [3, 0], [5, 4]]) },
            row('state', [
                arr('parent', 'parent', [t(0, 'good'), 0, 0, t(0, 'accent'), t(4, 'good'), 4]),
                arr('rank', 'rank', [2, 0, 1, 0, 1, 0]),
                val('groups', 'groups', 2, 'accent'),
            ]),
        ],
        pointers: [{ id: 'compressed', to: 'parent.3', label: 'compressed', side: 'bottom', tone: 'accent' }],
        caption: '0–3: find gives root 0 for both, so it closes a cycle and merges nothing. find points nodes straight at their root as it climbs.',
    },
    recipe: recipe('count_groups: merge roots as edges arrive', [
        { do: 'Each node its own root', how: 'parent = list(range(n)); rank = [0] * n' },
        { fn: 'find(x)', steps: [{ do: 'Climb to the root, pointing x at it', how: 'parent[x] = find(parent[x])', key: true }] },
        { fn: 'union(a, b)', steps: [
            { test: 'same root ?', yes: { do: 'Return False (a cycle)' }, no: { do: 'Shorter tree under the taller', how: 'parent[rb] = ra', key: true } }] },
        { loop: 'each edge', steps: [{ do: 'A merge: one group fewer', how: 'if union(a, b): groups -= 1' }] },
        { do: 'Return groups' },
    ], 'Same root: already connected. Else hang the shorter tree under the taller. Compress on find.'),
};

// ── Minimum spanning tree ──
ILL['mst'] = {
    structure: {
        title: 'Minimum spanning tree: always the cheapest safe edge',
        layout: 'column', gap: 'md', given: ['g'],
        items: [
            { kind: 'graph', id: 'g', label: 'weighted', nodes: nodes(4), edges: edges([[0, 1, 1], [1, 2, 2], [0, 2, 3], [2, 3, 4], [1, 3, 5]]) },
            row('parts', [
                part('kruskal', 'kruskal: sorted edges, (3, 0, 2) next', [
                    arr('sorted', 'sorted', [t('1: 0–1', 'good'), t('2: 1–2', 'good'), t('3: 0–2', 'bad'), '4: 2–3', '5: 1–3'], { indices: false }),
                    val('cost', 'cost', 3),
                ]),
                part('prim', 'prim: grow from 0, cheapest edge out', [
                    { kind: 'heap', id: 'heap', label: 'heap (w, v, from)', items: ['(2, 2, 1)', '(3, 2, 0)', '(5, 3, 1)'] },
                    arr('seen', 'seen', [t('T', 'good'), t('T', 'good'), 'F', 'F']),
                ]),
            ]),
        ],
        highlights: [{ targets: ['g.0-1', 'g.1-2'], tone: 'good' }, { targets: 'g.0-2', tone: 'bad' }],
        caption: '0–2 would join 0 and 2, already in one tree: a cycle, skipped. Kruskal sorts every edge; Prim keeps a heap of edges leaving the tree.',
    },
    recipe: recipe('mst: always the cheapest safe edge', [
        { fn: 'kruskal', steps: [
            { do: 'Union-find over the nodes', how: 'parent = list(range(n))' },
            { loop: 'each edge, cheapest first', steps: [
                { test: 'same root ?', yes: { do: 'Skip: a cycle', trap: true }, no: { do: 'Join; take it', how: 'cost += w', key: true } }] },
            { do: 'Return cost, tree (None if < n−1 edges)' }] },
        { fn: 'prim', steps: [
            { do: 'Heap of (w, node, from)', how: 'heap = [(0, 0, -1)]' },
            { loop: 'while heap and tree < n−1', steps: [
                { do: 'Pop; seen? skip', how: 'heapq.heappop(heap)' },
                { do: 'Take it; push its edges out', how: 'heappush((wv, v, u))', key: true }] },
            { do: 'Return cost, tree' }] },
    ], 'Kruskal: sort edges, take each that joins two trees. Prim: grow one tree by its cheapest outgoing edge.'),
};

// ── 0-1 BFS ──
ILL['zero-one-bfs'] = {
    structure: {
        title: 'zero_one_bfs: free edges to the front, paid to the back',
        layout: 'column', gap: 'md', given: ['g'],
        items: [
            { kind: 'graph', id: 'g', label: 'edge weights 0 or 1', directed: true, nodes: nodes(5, i => (i === 0 ? 'good' : i === 1 ? 'accent' : i === 2 ? 'info' : undefined)),
                edges: edges([[0, 1, 0], [0, 2, 1], [1, 3, 1], [2, 3, 0], [3, 4, 1]]) },
            arr('dist', 'dist', [0, t(0, 'accent'), t(1, 'info'), INF, INF]),
            { kind: 'deque', id: 'dq', label: 'dq', items: [t(1, 'accent'), t(2, 'info')] },
        ],
        pointers: [{ id: 'front', to: 'dq.0', label: 'w = 0: front', side: 'top', tone: 'accent' }, { id: 'back', to: 'dq.1', label: 'w = 1: back', side: 'bottom', tone: 'info' }],
        caption: 'The deque stays sorted by distance (two values at most): a 0 edge keeps u\'s distance, so v goes first. Dijkstra without a heap.',
    },
    recipe: recipe('zero_one_bfs: a deque instead of a heap', [
        { do: 'Start', how: 'dist[src] = 0; dq = [src]' },
        { loop: 'while dq has nodes', steps: [
            { do: 'Take the front', how: 'u = dq.popleft()' },
            { loop: 'each (v, w) that improves', steps: [
                { do: 'Relax', how: 'dist[v] = dist[u] + w' },
                { test: 'w == 0 ?', yes: { do: 'Front', how: 'dq.appendleft(v)', key: true }, no: { do: 'Back', how: 'dq.append(v)' } }] }] },
        { do: 'Return dist' },
    ], 'Weight 0 to the front, weight 1 to the back: the deque stays in distance order.'),
};

// ── Dijkstra ──
ILL['dijkstra'] = {
    structure: {
        title: 'dijkstra: 2 is settled; its edges relax 1 and 3',
        layout: 'column', gap: 'md', given: ['g'],
        items: [
            { kind: 'graph', id: 'g', label: 'weighted, directed', directed: true, nodes: nodes(4, i => (i === 0 ? 'good' : i === 2 ? 'accent' : 'info')),
                edges: edges([[0, 1, 4], [0, 2, 1], [2, 1, 2], [1, 3, 1], [2, 3, 5]]) },
            row('state', [
                arr('dist', 'dist', [0, t(3, 'info'), t(1, 'accent'), t(6, 'info')]),
                arr('prev', 'prev', [-1, t(2, 'info'), 0, t(2, 'info')]),
            ]),
            { kind: 'heap', id: 'heap', label: 'heap (d, u)', items: ['(3, 1)', t('(4, 1)', 'muted'), '(6, 3)'], note: '(4, 1) is stale: skipped when popped' },
        ],
        highlights: [{ targets: ['g.2-1', 'g.2-3'], tone: 'info' }],
        caption: 'Pop the closest; with no negative edges, nothing found later is shorter, so it is final. Relax its edges: d + w < dist[v].',
    },
    recipe: recipe('dijkstra: settle the closest, relax its edges', [
        { do: 'Start', how: 'dist[src] = 0; heap = [(0, src)]' },
        { loop: 'while the heap has entries', steps: [
            { do: 'Pop the closest', how: 'd, u = heappop(heap)' },
            { do: 'Stale? skip', how: 'if d > dist[u]: continue', trap: true },
            { loop: 'each edge (v, w)', steps: [{ do: 'Shorter? relax and push', how: 'dist[v] = d + w; prev[v] = u', key: true }] }] },
        { do: 'Return dist, prev' },
    ], 'Pop the closest, skip it if stale, relax its edges. Needs weights ≥ 0.'),
};

// ── A* ──
ILL['a-star'] = {
    structure: {
        title: 'a_star: expand the cell with the lowest f = g + h',
        layout: 'column', gap: 'md', given: ['grid'],
        items: [
            { kind: 'matrix', id: 'grid', label: 'grid (S start, G goal, # wall)', indices: true,
                rows: [[t('S', 'good'), t(1, 'good'), '#', '·'], ['·', t(2, 'accent'), '#', '·'], ['·', '·', '·', t('G', 'good')]] },
            row('state', [
                val('f', 'f(1, 1)', 'g 2 + h 3 = 5', 'accent'),
                { kind: 'heap', id: 'heap', label: 'heap: f, h → cell', items: ['5, 3 → (2, 1)', '5, 4 → (1, 0)'] },
            ]),
        ],
        caption: 'g: steps so far; h: Manhattan distance to the goal, never too much. Equal f: nearer the goal first. The goal\'s first pop is optimal.',
    },
    recipe: recipe('a_star: Dijkstra, ordered by g + h', [
        { do: 'h = Manhattan distance to goal', how: 'never more than the real cost', key: true },
        { do: 'Start', how: 'g = {start: 0}; heap = [(h, h, 0, start)]' },
        { loop: 'while the heap has cells', steps: [
            { do: 'Pop the lowest f; goal? return g', how: 'the first pop is optimal' },
            { do: 'Stale? skip' },
            { loop: 'each open in-grid neighbour', steps: [{ do: 'Shorter? record, push f = g + h', how: 'g[nb] = d + 1' }] }] },
        { do: 'Return -1' },
    ], 'Dijkstra with f = g + h: a heuristic that never overestimates keeps it optimal.'),
};

// ── Bellman-Ford ──
ILL['bellman-ford'] = {
    structure: {
        title: 'Relax every edge, round after round',
        layout: 'column', gap: 'md', given: ['edges'],
        items: [
            { kind: 'table', id: 'edges', label: 'edges', columns: ['u', 'v', 'w'],
                rows: [[0, 1, 4], [0, 2, 5], { id: 'neg', cells: [1, 2, -3], tone: 'accent' }, [2, 3, 2]] },
            row('parts', [
                part('bellman_ford', 'bellman_ford: after round 1', [
                    arr('dist', 'dist', [0, 4, t(1, 'accent'), 3]),
                    val('changed', 'changed', 'True: another round'),
                ]),
                part('cheapest_within_k', 'cheapest_within_k: read last, write dist', [
                    arr('last', 'last', [0, INF, INF, INF], { note: 'before this round' }),
                    arr('dist2', 'dist', [0, 4, 5, INF], { note: 'one more edge at most' }),
                ]),
            ]),
        ],
        caption: 'A shortest path has at most n − 1 edges: n − 1 rounds suffice. Still improving after that: a negative cycle. Within k: relax from a copy.',
    },
    recipe: recipe('bellman_ford: relax all edges, round after round', [
        { fn: 'bellman_ford', steps: [
            { do: 'Start', how: 'dist[src] = 0' },
            { loop: 'n − 1 rounds', steps: [
                { do: 'Relax every edge', how: 'dist[u] + w < dist[v]', key: true },
                { do: 'Nothing changed? stop early' }] },
            { do: 'Any edge still improves? None', how: 'a negative cycle', trap: true },
            { do: 'Return dist, prev' }] },
        { fn: 'cheapest_within_k', steps: [
            { loop: 'k rounds', steps: [
                { do: 'Copy first', how: 'last = dist[:]', key: true },
                { do: 'Relax from the copy', how: 'last[u] + w < dist[v]' }] },
            { do: 'Return dist' }] },
    ], 'Relax every edge n − 1 times; one more improvement means a negative cycle. At most k edges: read last round\'s copy.'),
};

// ── Floyd-Warshall ──
ILL['floyd-warshall'] = {
    structure: {
        title: 'Every pair: let each node in turn be a stop',
        layout: 'column', gap: 'md', given: ['g'],
        items: [
            { kind: 'graph', id: 'g', label: 'edges', directed: true, nodes: nodes(4, i => (i === 1 ? 'accent' : undefined)),
                edges: edges([[0, 1, 3], [1, 2, 1], [0, 2, 7], [2, 3, 2]]) },
            row('parts', [
                part('floyd_warshall', 'floyd_warshall: dist[0][2] via 1', [
                    { kind: 'matrix', id: 'dist', label: 'dist', indices: true,
                        rows: [[0, 3, t(4, 'accent'), INF], [INF, 0, 1, INF], [INF, INF, 0, 2], [INF, INF, INF, 0]] },
                    { kind: 'matrix', id: 'nxt', label: 'nxt', indices: true,
                        rows: [[0, 1, t(1, 'accent'), -1], [-1, 1, 2, -1], [-1, -1, 2, 3], [-1, -1, -1, 3]] },
                ]),
                part('path', 'path(nxt, 0, 2)', [
                    arr('route', 'route', [0, 1, t(2, 'good')], { indices: false, note: 'follow nxt[u][2]' }),
                ]),
            ]),
        ],
        links: [{ id: 'via', from: 'dist.0.1', to: 'dist.0.2', label: '3 + 1 < 7', tone: 'accent' }],
        caption: 'Pass k lets paths stop at k too: dist[i][j] = min(dist[i][j], dist[i][k] + dist[k][j]). nxt[i][j] remembers the first hop.',
    },
    recipe: recipe('floyd_warshall: one more allowed stop per pass', [
        { fn: 'floyd_warshall', steps: [
            { do: 'dist: 0 on the diagonal, w per edge, else ∞', how: 'nxt[u][v] = v' },
            { loop: 'k, then i, then j', steps: [
                { do: 'Through k shorter? take it', how: 'dist[i][k] + dist[k][j] < dist[i][j]', key: true },
                { do: 'Set off as if to k', how: 'nxt[i][j] = nxt[i][k]' }] },
            { do: 'Return dist, nxt' }] },
        { fn: 'path', steps: [
            { do: 'Unreachable? []', how: 'nxt[u][v] == -1' },
            { do: 'Follow the first hops', how: 'u = nxt[u][v]' },
            { do: 'Return route' }] },
    ], 'k outermost: after pass k, paths may stop at 0..k. nxt keeps the first hop to rebuild a path.'),
};

// ── Bridges ──
ILL['bridges'] = {
    structure: {
        title: 'find_bridges: nothing below v climbs to u or above',
        layout: 'column', gap: 'md', given: ['g'],
        items: [
            { kind: 'graph', id: 'g', label: 'adj', nodes: nodes(5, i => (i === 3 ? 'accent' : undefined)), edges: edges([[0, 1], [1, 2], [2, 0], [1, 3], [3, 4]]) },
            row('state', [
                arr('disc', 'disc', [0, 1, 2, t(3, 'accent'), 4]),
                arr('low', 'low', [0, 0, 0, t(3, 'accent'), 4]),
                arr('bridges', 'bridges', [t('(3, 4)', 'bad'), t('(1, 3)', 'bad')], { indices: false }),
            ]),
        ],
        highlights: [{ targets: ['g.1-3', 'g.3-4'], tone: 'bad' }],
        caption: 'low[v] > disc[u]: v\'s subtree has no edge back to u or higher, so removing u–v cuts it off. 0–1–2 is a cycle: no bridges there.',
    },
    recipe: recipe('find_bridges: one DFS, disc and low', [
        { fn: 'dfs(u, parent)', steps: [
            { do: 'Time it', how: 'disc[u] = low[u] = timer; timer += 1' },
            { loop: 'each v but the parent', steps: [
                { test: 'v reached already ?', yes: { do: 'Back edge: a way up', how: 'low[u] = min(low[u], disc[v])' },
                    no: { do: 'dfs(v, u); take its low', how: 'low[u] = min(low[u], low[v])' } },
                { do: 'low[v] > disc[u]? a bridge', how: 'bridges.append((u, v))', key: true }] }] },
        { do: 'Each undiscovered s: dfs(s, -1)' },
        { do: 'Return bridges' },
    ], 'low = the earliest time a subtree can reach. If v\'s low is after u\'s discovery, u–v is a bridge.'),
};

// ── Strongly connected components ──
const SCC_EDGES: [number, number][] = [[0, 1], [1, 2], [2, 0], [2, 3], [3, 4], [4, 3]];
ILL['scc'] = {
    structure: {
        title: 'Strongly connected components, and the DAG they make',
        layout: 'column', gap: 'md', given: ['g'],
        items: [
            { kind: 'graph', id: 'g', label: 'adj (directed)', directed: true, nodes: nodes(5, i => (i >= 3 ? 'good' : 'warn')), edges: edges(SCC_EDGES) },
            row('parts', [
                part('tarjan_scc', 'tarjan_scc: back at dfs(3)', [
                    arr('disc', 'disc', [0, 1, 2, t(3, 'accent'), 4]),
                    arr('low', 'low', [0, 0, 0, t(3, 'accent'), 3]),
                    { kind: 'stack', id: 'stack', label: 'stack', items: [0, 1, 2, t(3, 'good'), t(4, 'good')] },
                    arr('components', 'components', [t('[4, 3]', 'good')], { indices: false }),
                ]),
                part('condensation', 'condensation: one node per component', [
                    { kind: 'graph', id: 'dag', directed: true, nodes: [{ id: 'C0', tone: 'good' }, { id: 'C1', tone: 'warn' }], edges: [['C1', 'C0']],
                        note: 'C0 = {3, 4}, C1 = {0, 1, 2}' },
                ]),
            ]),
        ],
        caption: 'A node whose low equals its own disc heads a component: everything above it on the stack is that component. Condensed, it is a DAG.',
    },
    recipe: recipe('tarjan_scc: one DFS and a stack', [
        { fn: 'tarjan_scc', steps: [
            { fn: 'dfs(u)', steps: [
                { do: 'Time it; push it', how: 'disc[u] = low[u] = timer; stack.append(u)' },
                { loop: 'each v', steps: [
                    { test: 'v new ?', yes: { do: 'dfs(v); low from v', how: 'low[u] = min(low[u], low[v])' },
                        no: { do: 'On stack: low from disc[v]', how: 'low[u] = min(low[u], disc[v])' } }] },
                { do: 'low[u] == disc[u]: pop to u, a component', how: 'nothing below climbs above u', key: true }] },
            { do: 'Each undiscovered s: dfs(s)' }] },
        { fn: 'condensation', steps: [
            { do: 'comp[u] for every node' },
            { do: 'Edge across components: one DAG edge', how: 'dag[comp[u]].add(comp[v])', key: true },
            { do: 'Return dag' }] },
    ], 'Push on entry; a node whose low is its own disc pops its component. Condense: one node per component.'),
};

ILL['kosaraju'] = {
    structure: {
        title: 'kosaraju_scc: finish order, then search the reversed graph',
        layout: 'column', gap: 'md', given: ['g'],
        items: [
            row('graphs', [
                { kind: 'graph', id: 'g', label: 'adj', directed: true, nodes: nodes(5), edges: edges(SCC_EDGES) },
                { kind: 'graph', id: 'r', label: 'radj (every edge reversed)', directed: true, nodes: nodes(5, i => (i < 3 ? 'good' : undefined)),
                    edges: edges(SCC_EDGES.map(([a, b]) => [b, a])) },
            ], { gap: 'lg' }),
            row('state', [
                arr('order', 'order', [4, 3, 2, 1, t(0, 'accent')], { indices: false, note: 'finished first → last; taken from the end' }),
                arr('comp', 'comp', [t(0, 'good'), t(0, 'good'), t(0, 'good'), -1, -1]),
            ]),
        ],
        caption: 'The last to finish lies in a source component. Reversed, its edges lead only into its own component: one search collects exactly it.',
    },
    recipe: recipe('kosaraju_scc: two searches, one reversal', [
        { do: 'DFS everything; append each node when finished', how: 'order.append(u)' },
        { do: 'Reverse every edge', how: 'radj[v].append(u)' },
        { loop: 'each s from the end of order', steps: [
            { do: 'Unassigned? collect it in radj: a component', how: 'collect(s, component)', key: true }] },
        { do: 'Return components' },
    ], 'Finish order first; then, latest finished first, search the reversed graph: each search is one component.'),
};

// ── Euler path ──
ILL['euler-path'] = {
    structure: {
        title: 'euler_path: walk until stuck, write the path backwards',
        layout: 'column', gap: 'md', given: ['g'],
        items: [
            { kind: 'graph', id: 'g', label: 'edges (directed)', directed: true, nodes: nodes(4, i => (i === 0 ? 'accent' : i === 3 ? 'good' : undefined)),
                edges: edges([[0, 1], [1, 2], [2, 0], [0, 3]]) },
            row('state', [
                arr('diff', 'diff (out − in)', [t(1, 'accent'), 0, 0, t(-1, 'good')]),
                arr('path', 'path', [t(3, 'good'), 0], { indices: false, note: 'reversed: 0 → 1 → 2 → 0 → 3' }),
            ]),
        ],
        caption: 'Start where out − in = 1. Use each edge as you take it (pop); when a node has none left, it goes on the path. Reverse at the end.',
    },
    recipe: recipe('euler_path (Hierholzer): use edges up, record on the way back', [
        { do: 'Build adj and diff = out − in' },
        { do: 'Start where diff is 1, else 0' },
        { fn: 'walk(u)', steps: [
            { loop: 'while u has an edge left', steps: [{ do: 'Use it; walk on', how: 'v = adj[u].pop(); walk(v)' }] },
            { do: 'Stuck: append u', how: 'path.append(u)', key: true }] },
        { do: 'Not every edge used? []', how: 'len(path) != len(edges) + 1', trap: true },
        { do: 'Return path reversed' },
    ], 'Take edges until stuck, append the node on the way back, reverse at the end.'),
};

// ── Max flow ──
ILL['max-flow'] = {
    structure: {
        title: 'max_flow: a BFS path with room, push its smallest room',
        layout: 'column', gap: 'md', given: ['g'],
        items: [
            { kind: 'graph', id: 'g', label: 'room left (cap)', directed: true, nodes: nodes(4, i => (i === 0 || i === 3 ? 'good' : i === 1 ? 'accent' : undefined)),
                edges: edges([[0, 1, 1], [0, 2, 2], [1, 2, 1], [1, 3, 0], [2, 3, 3], [1, 0, 2], [3, 1, 2]]) },
            row('state', [
                arr('parent', 'parent', [0, t(0, 'accent'), 0, t(1, 'accent')]),
                val('push', 'push', 'min(3, 2) = 2', 'accent'),
                val('flow', 'flow', 2, 'good'),
            ]),
        ],
        highlights: [{ targets: ['g.1-0', 'g.3-1'], tone: 'info' }],
        caption: 'Path 0 → 1 → 3 had room 3 and 2: push 2. Each edge loses 2; its reverse gains 2, room to undo it later. No path left: flow is max.',
    },
    recipe: recipe('max_flow (Edmonds-Karp): BFS a path, push, repeat', [
        { loop: 'until no path', steps: [
            { do: 'BFS from s over edges with room', how: 'cap[u][v] > 0', key: true },
            { do: 't not reached? return flow' },
            { do: 'push = smallest room on the path', how: 'walk parent back from t' },
            { do: 'Use it, and allow undoing it', how: 'cap[u][v] -= push; cap[v][u] += push', key: true },
            { do: 'flow += push' }] },
    ], 'Find a path with room, push its bottleneck, add reverse room. No path left: the flow is maximum.'),
};

export const GRAPH_ILLUSTRATIONS = ILL;

// Run directly (build.py): print them as JSON.
if (process.argv[1]?.endsWith('illustrations.ts')) process.stdout.write(JSON.stringify(ILL));
