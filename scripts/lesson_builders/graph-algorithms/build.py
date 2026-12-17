"""Write scenes/draft/graph-algorithms.json: graph algorithms for coding interviews. An index scene (a clickable
map of every algorithm, most important first) and one scene per algorithm, each a placeholder until it gets its
visualization.

Run: ./run.sh scripts/lesson_builders/graph-algorithms/build.py
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path[:0] = [str(ROOT), str(ROOT / 'scripts')]
from _json_format import dumps_compact_leaves  # noqa: E402
from backend.visual_identity import stamped  # noqa: E402

GOLD, BLUE, GREY = '#f1c65b', '#9dbde3', '#7f93aa'
PALE = "'#3b4654'"   # a node peeled off its graph (degree peeling, Kahn's taken nodes), as an expression literal
RANGE = [[-7, 10], [-5, 5], [-2, 2]]
grid = {'id': 'grid', 'type': 'grid', 'plane': 'xy', 'range': [[-7, 10], [-5, 5]], 'divisions': [17, 10], 'opacity': 0.09}
cam = {'position': [1.5, 0, 15], 'target': [1.5, 0, 0]}

# In learning order: each algorithm comes after everything it builds on (builds: scene ids), simplest first.
# tier is its interview importance, shown as colour: 0 core (expect it), 1 common, 2 advanced (rare, senior or
# specialist rounds). Each: id, short name, title, tier, builds on, signal, idea, cost, practice.
ALGORITHMS = [
    ("representations", "Representations", "Store a graph (adjacency list, matrix, edge list)", 0, [],
     "any graph problem: the first decision is how to hold the edges.",
     "An **adjacency list** maps each node to its neighbours: compact for sparse graphs and the default in interviews. An **adjacency matrix** answers \"is there an edge?\" in O(1) but costs O(V²) space. An **edge list** suits algorithms that sort or scan edges (Kruskal, Bellman-Ford). Many problems hand you edges or a grid; building the list is step one.",
     "Build: O(V + E) for a list, O(V²) for a matrix.",
     ["Find if Path Exists in Graph", "Clone Graph", "Find the Town Judge"]),
    ("dfs", "DFS", "Go deep first (depth-first search)", 0, ["representations"],
     "explore everything reachable, count components, find any path, or anything that backtracks.",
     "Follow one path as far as it goes, then back up and try the next branch, with recursion or an explicit stack. Mark nodes visited so cycles do not loop forever. DFS is the engine under cycle detection, topological sort, components, bridges and strongly connected components.",
     "O(V + E) time, O(V) space for the visited set and the recursion stack.",
     ["Number of Connected Components", "Clone Graph", "All Paths From Source to Target", "Keys and Rooms"]),
    ("bfs", "BFS", "Level by level (breadth-first search)", 0, ["representations"],
     "shortest path in steps on an unweighted graph, \"minimum moves\", nearest X, or anything level by level.",
     "A queue visits nodes in order of distance from the start: all nodes one step away, then two, and so on. Mark a node visited when it is **enqueued**, not when it is dequeued, or it is queued twice. The first time BFS reaches a node is along a shortest path. **Multi-source BFS** starts with every source in the queue (rotting oranges, distance to the nearest gate).",
     "O(V + E) time, O(V) space for the queue and the visited set.",
     ["Word Ladder", "Rotting Oranges", "Shortest Path in Binary Matrix", "Open the Lock"]),
    ("grid-graphs", "Grid graphs", "A grid is a graph (islands, flood fill)", 0, ["bfs", "dfs"],
     "a 2D grid of cells with moves up, down, left and right.",
     "Each cell is a node and each allowed move an edge, so BFS and DFS work unchanged; no adjacency list is needed, just the four direction offsets and a bounds check. Mark cells visited in place or in a set. Counting islands is counting connected components.",
     "O(rows × cols) time and space.",
     ["Number of Islands", "Max Area of Island", "Flood Fill", "Pacific Atlantic Water Flow", "Surrounded Regions"]),
    ("state-space", "State-space search", "The graph is not given (state-space search)", 0, ["bfs", "grid-graphs"],
     "the fewest moves to turn X into Y, where nothing in the problem looks like a graph.",
     "Name the **state** (a word, a lock setting, a board), the **moves** between states, the start and the goal: that is a graph. Run BFS on it with a **neighbour function** that generates the states one move away instead of an adjacency list, and a **set** of seen states instead of a visited array. Put everything that matters into the state (position **and** keys held).",
     "O(states × moves per state).",
     ["Word Ladder", "Open the Lock", "Minimum Genetic Mutation", "Sliding Puzzle", "Shortest Path to Get All Keys"]),
    ("bipartite", "Bipartite check", "Two teams (bipartite check)", 1, ["bfs", "dfs"],
     "split into two groups with every edge between groups, two-colouring, \"possible bipartition\".",
     "Colour the start node, then colour each neighbour the opposite colour with BFS or DFS. A neighbour that already has the same colour is an odd cycle: not bipartite. Run it from every uncoloured node, since the graph may be disconnected.",
     "O(V + E).",
     ["Is Graph Bipartite?", "Possible Bipartition"]),
    ("degrees", "Count degrees", "Count degrees (in, out, and peeling)", 0, ["representations"],
     "a node defined by how many edges touch it (\"trusted by everyone\", \"the centre\"), sources and sinks, or peeling a graph layer by layer.",
     "One pass over the edges counts each node's **in-degree** and **out-degree**, with no traversal. Sometimes the counts are the answer: the town judge has in-degree n − 1 and out-degree 0; nodes nothing points at (in-degree 0) are the ones every search must start from. Degrees also prove shape: they sum to 2E, a tree has V − 1 edges, and an Euler path needs balanced degrees. **Peeling** repeatedly removes the nodes whose degree hits a threshold: leaves (degree 1) layer by layer find a tree's centre, and nodes with in-degree 0 give Kahn's topological sort.",
     "O(V + E) to count; peeling is O(V + E) too.",
     ["Find the Town Judge", "Find Center of Star Graph", "Minimum Number of Vertices to Reach All Nodes", "Maximal Network Rank", "Minimum Height Trees"]),
    ("cycle-detection", "Cycle detection", "Is there a cycle?", 0, ["dfs", "degrees"],
     "can every task finish, is the graph a tree, deadlock, or a \"redundant\" edge.",
     "**Directed:** DFS with three colours: white (new), grey (on the current path), black (done); reaching a grey node is a cycle. **Undirected:** DFS that ignores the edge back to its parent, or union-find: an edge whose ends are already connected closes a cycle. A graph is a tree exactly when it is connected and has V − 1 edges.",
     "O(V + E).",
     ["Course Schedule", "Graph Valid Tree", "Redundant Connection", "Find Eventual Safe States"]),
    ("topological-sort", "Topo sort (Kahn / DFS)", "Order by dependencies (topological sort)", 0, ["degrees", "bfs", "dfs", "cycle-detection"],
     "prerequisites, build order, task scheduling: \"in what order can everything run?\"",
     "**Kahn's algorithm** counts in-degrees and repeatedly takes a node that waits on nothing. **DFS** appends a node after everything that depends on it and reverses the list. Both detect a cycle: Kahn by leftover nodes, DFS by meeting a node still on its path. The common algorithm patterns lesson plays both step by step.",
     "O(V + E).",
     ["Course Schedule II", "Alien Dictionary", "Parallel Courses", "Minimum Height Trees"]),
    ("union-find", "Union-find", "Group as edges arrive (union-find)", 0, ["representations"],
     "connectivity that grows edge by edge, counting groups, \"are these two connected?\", merging accounts.",
     "Each node points to a parent; following parents reaches the group's root. **Union** links one root under another; **find** returns the root. With path compression and union by rank both are almost O(1). It answers connectivity questions without traversing the graph again after each edge.",
     "About O(α(n)) per operation: effectively constant.",
     ["Number of Provinces", "Redundant Connection", "Accounts Merge", "Number of Connected Components"]),
    ("mst", "Kruskal / Prim", "Connect everything cheaply (minimum spanning tree)", 1, ["union-find"],
     "connect all points or cities at the lowest total cost.",
     "**Kruskal** sorts edges by weight and adds each one that does not close a cycle (union-find tells). **Prim** grows one tree from a start node, always adding the cheapest edge that leaves it (a min-heap). Both are greedy and both are correct because the cheapest edge across any cut is safe.",
     "Kruskal O(E log E); Prim O(E log V).",
     ["Min Cost to Connect All Points", "Connecting Cities With Minimum Cost"]),
    ("zero-one-bfs", "0-1 BFS", "Weights of 0 or 1 (0-1 BFS)", 1, ["bfs"],
     "shortest path where every edge costs 0 or 1: free moves and paid moves.",
     "BFS with a **deque**: push a node reached by a 0-edge to the **front** and one reached by a 1-edge to the **back**. The deque stays sorted by distance, so the closest node is always taken next. A node can now be reached again more cheaply, so its distance is lowered when that happens: the step Dijkstra builds on.",
     "O(V + E).",
     ["Minimum Cost to Make at Least One Valid Path", "Minimum Obstacle Removal"]),
    ("dijkstra", "Dijkstra", "Cheapest route (Dijkstra)", 1, ["bfs", "zero-one-bfs"],
     "shortest or cheapest path when edges have non-negative weights.",
     "A **min-heap** of (distance, node) always pops the closest unsettled node, which is then final; relaxing its edges may improve its neighbours. It is BFS with a priority queue instead of a plain queue: 0-1 BFS kept two distances in order with a deque, a heap keeps any. Skip stale heap entries whose distance is worse than the one recorded. Negative edges break it.",
     "O((V + E) log V) with a binary heap.",
     ["Network Delay Time", "Path with Minimum Effort", "Cheapest Flights Within K Stops", "Swim in Rising Water"]),
    ("a-star", "A*", "Guided search (A*)", 2, ["dijkstra"],
     "shortest path with a good estimate of the remaining distance, such as grid pathfinding.",
     "Dijkstra ordered by distance so far **plus** a heuristic estimate of the distance left. With an admissible heuristic (never overestimating, like Manhattan distance on a grid) the first time the goal is popped is optimal, and far fewer nodes are explored.",
     "Same worst case as Dijkstra; usually much faster.",
     ["Shortest Path in a Grid with Obstacles Elimination", "Sliding Puzzle"]),
    ("bellman-ford", "Bellman-Ford", "Negative edges (Bellman-Ford)", 1, ["dijkstra"],
     "weights can be negative, at most k edges, or \"detect a negative cycle\".",
     "Relax every edge V − 1 times; after round i, every shortest path that uses at most i edges is found. If a round V still improves something, there is a negative cycle. Limiting the rounds to k (relaxing from a copy of the last round's distances) gives \"cheapest with at most k stops\".",
     "O(V · E).",
     ["Cheapest Flights Within K Stops", "Network Delay Time"]),
    ("floyd-warshall", "Floyd-Warshall", "Every pair at once (Floyd-Warshall)", 2, ["bellman-ford"],
     "shortest distances between every pair of nodes, on a small graph.",
     "Dynamic programming over intermediate nodes: for each k, allow paths through node k and update dist[i][j] = min(dist[i][j], dist[i][k] + dist[k][j]). Three nested loops, k outermost.",
     "O(V³) time, O(V²) space.",
     ["Find the City With the Smallest Number of Neighbors at a Threshold Distance", "Course Schedule IV"]),
    ("shortest-path-choice", "Which shortest path?", "Which shortest-path algorithm?", 0,
     ["bfs", "zero-one-bfs", "dijkstra", "a-star", "bellman-ford", "floyd-warshall"],
     "a shortest-path problem, and the question is which of the six tools it needs.",
     "Three facts about the problem pick the algorithm: whether it asks about **every pair** of nodes, whether any edge is **negative**, and what the **weights** are (all equal, 0 or 1, or anything non-negative). A fourth, one goal with a good estimate of the distance left, upgrades Dijkstra to A*.",
     "From O(V + E) (BFS) to O(V³) (Floyd-Warshall).",
     ["Shortest Path in Binary Matrix", "Minimum Obstacle Removal to Reach Corner", "Network Delay Time", "Cheapest Flights Within K Stops"]),
    ("bridges", "Bridges (Tarjan)", "Critical edges (Tarjan's bridge-finding algorithm)", 2, ["dfs"],
     "edges or nodes whose removal disconnects the graph: \"critical connections\".",
     "One DFS records each node's discovery time and **low-link**, the earliest time reachable from its subtree with one back edge. Edge (u, v) is a bridge when low[v] > disc[u]: nothing below v climbs back above u.",
     "O(V + E).",
     ["Critical Connections in a Network"]),
    ("scc", "Kosaraju / Tarjan", "Mutual reachability (strongly connected components)", 2, ["dfs", "bridges"],
     "groups where every node reaches every other in a directed graph; condensing a graph into a DAG.",
     "**Kosaraju:** DFS for finish order, reverse the edges, then DFS in reverse finish order; each search is one component. **Tarjan:** one DFS with discovery times and low-links; a node whose low-link equals its own time roots a component.",
     "O(V + E).",
     ["Critical Connections in a Network (related)", "Count the Number of Complete Components"]),
    ("euler-path", "Euler path (Hierholzer)", "Use every edge once (Hierholzer)", 2, ["degrees", "dfs"],
     "use every edge exactly once: itineraries, domino chains, \"valid arrangement of pairs\".",
     "A path exists when at most one node has out-degree − in-degree = 1 (the start) and one has −1 (the end). **Hierholzer:** walk unused edges until stuck, append the stuck node, then back up; reverse at the end.",
     "O(E).",
     ["Reconstruct Itinerary", "Valid Arrangement of Pairs"]),
    ("max-flow", "Max flow (Edmonds-Karp)", "Push as much as fits (max flow, matching)", 2, ["bfs"],
     "capacities on edges, assignments, bipartite matching.",
     "Repeatedly find a path from source to sink with spare capacity in the **residual graph** (BFS: Edmonds-Karp) and push flow along it. Max flow equals min cut. Bipartite matching is max flow with unit capacities. Rare in interviews; worth recognizing.",
     "Edmonds-Karp O(V · E²).",
     ["Maximum Students Taking Exam (matching)"]),
]
TIERS = [('Core', GOLD, 'expect these'), ('Common', BLUE, 'often asked'), ('Advanced', GREY, 'rare; worth recognizing')]

scenes = []

# ── Index: every algorithm as a node, in importance order, three columns; a click opens its scene ──
cols, rows = 3, (len(ALGORITHMS) + 2) // 3
index_rows = [{'id': a[0], 'name': f'{i + 1}. {a[1]}', 'tier': a[3],
               'x': -4.6 + (i // rows) * 6.1, 'y': 4.1 - (i % rows) * (1.35 if rows <= 7 else 1.2)} for i, a in enumerate(ALGORITHMS)]
SHORT = {a[0]: a[1] for a in ALGORITHMS}
builds = lambda a: ', '.join(SHORT[b] for b in a[4]) or '—'
table = '\n'.join(f'| {i + 1} | {a[2]} | {TIERS[a[3]][0]} | {builds(a)} | {a[5][0].upper() + a[5][1:]} | {a[7]} |' for i, a in enumerate(ALGORITHMS))
scenes.append({
    'id': 'index', 'title': 'Graph algorithms: where to start', 'description': 'Every graph algorithm in this lesson, in learning order.',
    'range': RANGE, 'camera': cam, 'data': {'index': index_rows},
    'markdown': f"""# Graph algorithms

Graphs show up in interviews as networks, dependencies, grids, maps and social connections, often in disguise. Most problems need only a handful of algorithms; the rest are worth recognizing.

The map lists them **in learning order**: each one builds on those before it, so read down the columns. Colour shows how often interviews ask for it: **gold** core (expect these), **blue** common, **grey** advanced (worth recognizing). Click one to open it.

| # | Algorithm | Tier | Builds on | Signal | Cost |
| --- | --- | --- | --- | --- | --- |
{table}

Each scene starts with the signal to look for and the idea, then plays the algorithm on a small example, one line of code at a time. Scene 17 is a recap: which shortest-path algorithm a problem needs.""",
    'prompt': 'Help the learner choose where to start among these graph algorithms, and how to recognize which one a problem needs.',
    'elements': [grid],
    'steps': [{
        'id': 'map', 'title': 'The map', 'description': 'Click an algorithm to open it.',
        'add': [{
            'id': 'algorithms', 'type': 'graph', 'label': 'graph algorithms', 'lengthExpr': str(len(ALGORITHMS)),
            'valueExpr': "dataTable('index', idx, 'name')", 'itemType': 'string',
            'positionExpr': ["dataTable('index', idx, 'x')", "dataTable('index', idx, 'y')", '0'],
            'nodeShape': 'rect', 'nodeWidth': 5.4, 'nodeHeight': 1.05, 'nodeCornerRadius': 0.25, 'valueLabel': 'inside',
            'showIndices': False, 'axisLabels': 'plane',
            'colorExpr': f"dataTable('index', idx, 'tier') == 0 ? '{GOLD}' : (dataTable('index', idx, 'tier') == 1 ? '{BLUE}' : '{GREY}')",
            'onClick': [{'action': 'goToScene', 'sceneExpr': "dataTable('index', idx, 'id')"}],
        }],
    }],
})

# ── Recorded runs: each scene plays a trace (one frame per executed line) with the Code panel following it ──
def recorder(state):
    """emit(line, message, returns) appends a frame: a copy of the state with the line and the message, and what the
    calls on the line returned ({'h(start)': 6}, keyed by each call's source without spaces) when given."""
    trace = []
    def emit(line, message, returns=None):
        trace.append({**{k: (list(v) if isinstance(v, list) else v) for k, v in state.items()}, 'line': line, 'message': message,
                      **({'returns': returns} if returns else {})})
    return trace, emit


def code_ref(file, table, call_entry=None, trace=(), names=None):
    """A run's codeRef: its file and executing line, the waiting call sites for a recursive one (call_entry: its
    function's line), and the values calls returned when the trace records any. A frame with none gets {} so every
    row has the column. names (codeNames) gives a value to a name the code's conditions read that the trace does
    not record: a constant, or an expression over the scene's data ({'target': '5'})."""
    col = lambda c: f"dataTable('{table}', frame, '{c}')"
    returns = any('returns' in f for f in trace)
    for f in trace if returns else ():
        f.setdefault('returns', {})
    return {'file': file, 'lineExpr': col('line'), **({'callsExpr': col('calls'), 'callEntryLine': call_entry} if call_entry else {}),
            **({'returnsExpr': col('returns')} if returns else {}), **({'codeNames': names} if names else {})}


def line_of(source, text, after=None):
    """The 1-based line of source holding text, so traces never hard-code line numbers; after (a text) starts the
    search at the line holding it, to tell apart lines that read the same in two functions."""
    lines = source.split('\n')
    start = next(i for i, l in enumerate(lines) if after in l) if after else 0
    return next(i + 1 for i, l in enumerate(lines) if i >= start and text in l)


def section(source, id, title, start, end, after=None, hint=None, prompt=None):
    """One section of a code file's teaching structure: the lines from the one holding start to the one holding end
    (both searched from after, a text, to tell functions apart), a short title, and optionally a hint that stands
    without the code and the tutor's prompt."""
    a = line_of(source, start, after)
    lines = source.split('\n')
    find = lambda text, k: next(i + 1 for i, l in enumerate(lines) if i >= k - 1 and text in l)
    # end may be (text, anchor): the text found from the line holding anchor, for a text that repeats.
    b = (find(end[0], find(end[1], a)) if isinstance(end, tuple) else find(end, a)) if end else a
    return {'id': id, 'title': title, 'from': a, 'to': b,
            **({'hint': hint} if hint else {}), **({'prompt': prompt} if prompt else {})}


tr = lambda col: f"dataTable('trace', frame, '{col}')"
label = lambda id, text, connect=None, line=None, file=None: {
    'id': id, 'type': 'expression_label', 'position': [7.6, -3.7, 0], 'textExpr': text,
    **({'connectTo': {'object': connect[0], 'indexExpr': connect[1]}} if connect else {}),
    **({'codeRef': {'file': file, 'line': line}} if line else {})}


def retabled(elements, tables, patch=None):
    """A step's elements for another run of the same view: every dataTable('old', …) reads 'new' instead (tables:
    {old: new}), and patch ({element id: fields}) overrides what depends on the run's input, such as a length."""
    text = json.dumps(elements)
    for old, new in tables.items():
        text = text.replace(f"dataTable('{old}'", f"dataTable('{new}'")
    return [{**e, **(patch or {}).get(e['id'], {})} for e in json.loads(text)]


def cover_lines(source, sections):
    """Sections that leave no line out: the first starts at line 1 (taking the imports), each runs on over the blank
    lines after it, and a code line no section holds is an error, so "sections only" never shows a stray line."""
    lines = source.split('\n')
    out = [dict(s) for s in sorted(sections, key=lambda s: s['from'])]
    out[0]['from'] = 1
    for k, s in enumerate(out):
        stop = out[k + 1]['from'] - 1 if k + 1 < len(out) else len(lines)
        while s['to'] < stop and not lines[s['to']].strip():
            s['to'] += 1
    for i, l in enumerate(lines, 1):
        if l.strip() and not any(s['from'] <= i <= s['to'] for s in out):
            raise ValueError(f'line {i} ({l.strip()}) is in no section')
    return out


def doc(name, text, start=None, end=None, source=None):
    """An annotation documenting a name (variable, function, expression key) file-wide, or, with start (and end)
    texts and the source, only on the lines from the one holding start to the one holding end: an override for a
    name that means something else there."""
    if start is None:
        return {'name': name, 'text': text}
    return {'name': name, 'line': line_of(source, start), 'endLine': line_of(source, end or start), 'text': text}


def doc_block(source, start, end, text):
    """An annotation documenting the lines from the one holding start to the one holding end."""
    return {'line': line_of(source, start), 'endLine': line_of(source, end), 'text': text}


def doc_expr(source, line_text, snippet, text):
    """An annotation documenting an expression: snippet, on the line holding line_text."""
    line = line_of(source, line_text)
    col = source.split('\n')[line - 1].index(snippet)
    return {'line': line, 'col': col, 'endCol': col + len(snippet), 'text': text}


def kg(entry, main, *related):
    """Tag an annotation with the Knowledge Graph concepts it explains: its hover note gets a graph button showing main,
    the related concepts and only the concepts linking them."""
    entry['concepts'] = {'main': main, **({'related': list(related)} if related else {})}
    return entry


class Ann:
    """Annotations for a source of several top-level functions that reuse names: a name or an expression is placed within
    one function (named by its header text), so the same name can mean something else in another."""

    def __init__(self, source, *headers):
        self.S, self.lines = source, source.split('\n')
        starts = [line_of(source, h) for h in headers]
        self.span = dict(zip(headers, zip(starts, [k - 1 for k in starts[1:]] + [len(self.lines)])))

    def name(self, fn, name, text):
        a, b = self.span[fn]
        return {'name': name, 'line': a, 'endLine': b, 'text': text}

    def expr(self, fn, line_text, snippet, text):
        line = line_of(self.S, line_text, fn)
        col = self.lines[line - 1].index(snippet)
        return {'line': line, 'col': col, 'endCol': col + len(snippet), 'text': text}

    def block(self, fn, start, end, text):
        a = line_of(self.S, start, fn)
        return {'line': a, 'endLine': next(i + 1 for i in range(a - 1, len(self.lines)) if end in self.lines[i]), 'text': text}


def run_scene(id, title, header, markdown, prompt, file, source, trace, elements, data=None, call_entry=None,
              first=None, more=(), sections=(), annotations=(), names=None):
    """A scene that plays one recorded run: the frame slider, a caption from each frame's message, and the Code
    panel on the executing line (codeRef), with each line linked back to its frames. first retitles the run step
    ({'title', 'description'}); more adds steps that each play their own run from their own table, in the same code
    file, or in their own ('code': its 'id', 'path', 'source', 'sections' and 'annotations', for an algorithm that wants
    its own illustration): {'id', 'title', 'description', 'table', 'trace', 'elements'}, plus 'call_entry' (its function's line) for a
    recursive one, for the Code panel's call arrows, and 'names' (as names). sections is the code's teaching structure
    (see section()); annotations its hover explanations (see doc(), doc_block(), doc_expr()); names the values of names
    the code's conditions read that the run does not record (see code_ref())."""
    sections = sections or code_sections(id)
    codeFiles.append({'id': id, 'path': f'graphs/{file}', 'language': 'python', 'source': source,
                      **({'sections': cover_lines(source, sections)} if sections else {}),
                      **({'annotations': list(annotations)} if annotations else {}),
                      'locations': [{'line': f['line'], 'scene': id, 'step': 'run', 'snapshot': k, 'label': f"{title} · {f['message']}"}
                                    for k, f in enumerate(trace)]
                      + [{'line': f['line'], 'scene': id, 'step': m['id'], 'snapshot': k, 'label': f"{m['title']} · {f['message']}"}
                         for m in more if 'code' not in m for k, f in enumerate(m['trace'])]})
    for m in more:
        if 'code' in m:
            c = m['code']
            codeFiles.append({**c, 'language': 'python', 'sections': cover_lines(c['source'], c['sections']),
                              'locations': [{'line': f['line'], 'scene': id, 'step': m['id'], 'snapshot': k, 'label': f"{m['title']} · {f['message']}"}
                                            for k, f in enumerate(m['trace'])]})
    col = lambda table, c: f"dataTable('{table}', frame, '{c}')"
    extra = [{'id': m['id'], 'title': m['title'], 'description': m['description'], 'descriptionExpr': col(m['table'], 'message'),
              'remove': [{'id': '*'}, {'type': 'slider'}],
              'sliders': [{'id': 'frame', 'label': 'Execution state', 'min': 0, 'max': len(m['trace']) - 1, 'step': 1, 'default': 0}],
              # A recursive run's step names its function's line (call_entry); its table's calls column lists the waiting call sites.
              'codeRef': code_ref(m['code']['id'] if 'code' in m else id, m['table'], m.get('call_entry'), m['trace'], m.get('names')),
              'add': m['elements']} for m in more]
    return {
        'id': id, 'title': title, 'description': trace[0]['message'], 'range': RANGE, 'camera': cam,
        'data': {'trace': trace, **{m['table']: m['trace'] for m in more}, **(data or {})},
        'markdown': f'# {title}\n\n{header}\n\n{markdown}', 'prompt': prompt,
        'elements': [grid],
        'steps': [{'id': 'run', 'title': (first or {}).get('title', 'Run it'), 'description': (first or {}).get('description', 'Step through the run.'),
                   'descriptionExpr': tr('message'),
                   'sliders': [{'id': 'frame', 'label': 'Execution state', 'min': 0, 'max': len(trace) - 1, 'step': 1, 'default': 0}],
                   'add': elements}, *extra],
        'stepPlayback': {'slider': 'frame', 'intervalMs': 1200},
        # call_entry: a recursive run's function line; the trace's calls column lists the waiting call sites.
        'codeRef': code_ref(id, 'trace', call_entry, trace, names),
    }


# ── 1. Representations: one graph built into an adjacency list and an adjacency matrix, edge by edge ──
REPR_SOURCE = """def build(n, edges):
    adj = [[] for _ in range(n)]
    matrix = [[0] * n for _ in range(n)]
    for u, v in edges:
        adj[u].append(v)
        adj[v].append(u)
        matrix[u][v] = matrix[v][u] = 1
    return adj, matrix

def compare(adj, matrix, u, v):
    from_list = adj[u]  # u's neighbours, ready to walk: O(deg u)
    from_matrix = [w for w in range(len(matrix)) if matrix[u][w]]  # the whole row: O(V)
    in_matrix = matrix[u][v] == 1  # is (u, v) an edge? one cell: O(1)
    in_list = v in adj[u]  # the same question: scan u's neighbours, O(deg u)
    return from_list, from_matrix, in_matrix, in_list"""
REPR_N, REPR_EDGES = 5, [(0, 1), (0, 2), (1, 2), (1, 3), (2, 4), (3, 4)]
REPR_ASK = (1, 4)   # compare's question: the neighbours of 1, and whether 1 – 4 is an edge (it is not)


def representations_trace(n, edges):
    """Per frame: k, the edge being added (−1 none), u and v its ends; adj0 … adj{n−1}, each node's neighbour list
    so far; m, the matrix flattened row by row; lit, the matrix cells just set (row * n + col)."""
    L = lambda t: line_of(REPR_SOURCE, t)
    state = {'k': -1, 'u': -1, 'v': -1, **{f'adj{i}': [] for i in range(n)}, 'm': [0] * (n * n), 'lit': [], 'hasMatrix': 0}
    trace, emit = recorder(state)
    emit(L('adj = '), f'{n} nodes: one empty neighbour list per node.')
    state['hasMatrix'] = 1
    emit(L('matrix = '), f'An {n} × {n} matrix of zeros: one cell per possible edge, {n * n} cells whatever the graph.')
    for k, (u, v) in enumerate(edges):
        state.update(k=k, u=u, v=v, lit=[])
        emit(L('for u, v in edges'), f'Edge {k}: ({u}, {v}).')
        state[f'adj{u}'] = state[f'adj{u}'] + [v]
        emit(L('adj[u].append(v)'), f'{v} is a neighbour of {u}: adj[{u}] = {state[f"adj{u}"]}.')
        state[f'adj{v}'] = state[f'adj{v}'] + [u]
        emit(L('adj[v].append(u)'), f'Undirected, so {u} is a neighbour of {v} too: adj[{v}] = {state[f"adj{v}"]}. Each edge is stored twice.')
        state['m'] = [1 if c in (u * n + v, v * n + u) else x for c, x in enumerate(state['m'])]
        state['lit'] = [u * n + v, v * n + u]
        emit(L('matrix[u][v]'), f'matrix[{u}][{v}] = matrix[{v}][{u}] = 1: the matrix is symmetric for an undirected graph.')
    state.update(k=-1, u=-1, v=-1, lit=[])
    e = len(edges)
    emit(L('return adj, matrix'), f'Done. The list holds 2E = {2 * e} entries for {e} edges; the matrix always holds V² = {n * n} cells.')
    return trace


def compare_trace(n, edges, built, u, v):
    """compare(adj, matrix, u, v) on the finished build (built: its last frame). Per frame, besides the build's own
    columns: scan (the node whose neighbour list is being read, -1 none), lit (the matrix cells being read), costText
    (what the line had to look at) and answerText (what it found)."""
    L = lambda t: line_of(REPR_SOURCE, t, 'def compare(')
    keep = {k: x for k, x in built.items() if k not in ('line', 'message')}
    st = {**keep, 'k': -1, 'u': u, 'v': v, 'lit': [], 'scan': -1, 'costText': 'looked at: —', 'answerText': 'answer: —'}
    trace, emit = recorder(st)
    adj_u = st[f'adj{u}']
    edge = v in adj_u
    emit(L('def compare('), f'Both forms are built. Ask each the same two questions: who are {u}\'s neighbours, and is {u} – {v} an edge?')
    st.update(scan=u, costText=f'looked at: {len(adj_u)} list entries', answerText=f'answer: {adj_u}')
    emit(L('from_list = adj[u]'), f'From the list: adj[{u}] is the answer, {adj_u}. Walking it costs {len(adj_u)} steps, one per neighbour: O(deg u).')
    st.update(scan=-1, lit=[u * n + w for w in range(n)], costText=f'looked at: {n} matrix cells')
    emit(L('from_matrix = ['), f'From the matrix: every cell of row {u} must be read to find the {len(adj_u)} ones, {n} cells however few neighbours there are: O(V). '
         f'On a graph of 100 000 nodes that is 100 000 cells per node.')
    st.update(lit=[u * n + v], costText='looked at: 1 matrix cell', answerText=f'answer: {edge}')
    emit(L('in_matrix = matrix[u][v]'), f'Is {u} – {v} an edge? The matrix reads one cell, matrix[{u}][{v}] = {1 if edge else 0}: {"yes" if edge else "no"}. O(1).')
    st.update(scan=u, lit=[], costText=f'looked at: {len(adj_u)} list entries')
    emit(L('in_list = v in adj[u]'), f'The list must scan adj[{u}] = {adj_u} for {v}: {len(adj_u)} entries, {"found" if edge else "not found"}. O(deg u). '
         f'A set per node (adj[u] as a set) makes this O(1) too.')
    st.update(scan=-1, costText='looked at: —')
    emit(L('return from_list'), 'The list wins on neighbours, which is what every traversal asks; the matrix wins on single edge checks. That is the whole trade-off.')
    return trace


def representations_annotations():
    """The Code panel's hover docs for the Store a graph scene."""
    S = REPR_SOURCE
    return [
        doc('build', 'Turns an edge list into an adjacency list and an adjacency matrix. Returns both: the list takes '
            '$O(V + E)$ time and space, the matrix $O(V^2)$.'),
        doc('n', 'How many nodes the graph has, numbered `0` to `n - 1`.'),
        kg(doc('edges', 'The **edge list**: pairs `(u, v)`, one per connection. It is the form problems usually give.'),
           'dsa.edge-list', 'dsa.adjacency-list', 'dsa.adjacency-matrix'),
        kg(doc('adj', 'The **adjacency list**: `adj[u]` holds the neighbours of `u`. Listing them costs $O(\\deg u)$ steps.'),
           'dsa.adjacency-list', 'dsa.edge-list'),
        kg(doc('matrix', 'The **adjacency matrix**: `matrix[u][v]` is `1` when the edge exists, so checking one edge is $O(1)$.'),
           'dsa.adjacency-matrix', 'dsa.adjacency-list'),
        doc('u', 'The node whose neighbours are asked for, and one end of the edge being checked.', 'def compare(', 'return from_list', S),
        doc('v', 'The other end of the edge being checked.', 'def compare(', 'return from_list', S),
        doc('u', 'One end of the current edge.'),
        doc('v', 'The other end of the current edge.'),
        doc('compare', 'Asks both forms the same two questions, to compare what each costs: the neighbours of `u`, and whether `(u, v)` is an edge.'),
        doc('w', 'Each node in turn, as a possible neighbour of `u`: the matrix has to try them all.'),
        doc_expr(S, 'adj = [[]', '[[] for _ in range(n)]', 'One new empty list per node. `[[]] * n` would make every '
                 'entry the same list, so one append would show up for all nodes. This form needs nodes numbered `0` to `n - 1`. '
                 'For any other labels (words, city names, objects) use `adj = defaultdict(list)` and append the same way. '
                 'For a weighted graph store pairs: `adj[u].append((v, w))`.'),
        doc_expr(S, 'matrix = [[0]', '[[0] * n for _ in range(n)]', 'A separate row per node, $V^2$ cells before any '
                 'edge is added. `[[0] * n] * n` would repeat one row, so setting a cell would change its whole column.'),
        kg(doc_block(S, 'adj[u].append(v)', 'adj[v].append(u)', 'The graph is **undirected**, so each edge goes into both '
                  'lists and the lists hold $2E$ entries in all. For a directed graph, drop the second line.'),
           'dsa.undirected-graph', 'dsa.directed-graph', 'dsa.adjacency-list'),
        doc_expr(S, 'matrix[u][v] = matrix[v][u]', 'matrix[u][v] = matrix[v][u] = 1', 'Both cells, which keeps the '
                 'matrix symmetric. A directed graph sets only `matrix[u][v]`.'),
        doc_expr(S, 'return adj, matrix', 'adj, matrix', 'Both are returned here to compare them. A real solution '
                 'usually builds only one, and the adjacency list by default.'),
    ]


def representations_scene(header):
    n, edges = REPR_N, REPR_EDGES
    trace = representations_trace(n, edges)
    L = lambda t: line_of(REPR_SOURCE, t)
    import math
    pos = [(-4.4 + 1.9 * math.cos(math.pi / 2 + 2 * math.pi * i / n), 2.0 + 1.9 * math.sin(math.pi / 2 + 2 * math.pi * i / n)) for i in range(n)]
    current = f"(idx == {tr('u')} and to == {tr('v')}) or (idx == {tr('v')} and to == {tr('u')})"
    edge_text = [f'({u}, {v})' for u, v in edges]
    elements = [
        # The graph as drawn: each node's edges are its neighbour list so far; the edge being added is lit.
        {'id': 'graph', 'type': 'graph', 'label': 'graph', 'lengthExpr': str(n), 'valueExpr': 'idx',
         'positionExpr': ["dataTable('nodes', idx, 'x')", "dataTable('nodes', idx, 'y')", '0'],
         'nodeShape': 'rect', 'nodeWidth': 0.8, 'nodeHeight': 0.8, 'nodeCornerRadius': 0.4, 'valueLabel': 'inside', 'showIndices': False,
         'colorExpr': f"idx == {tr('u')} or idx == {tr('v')} ? '{GOLD}' : ''",
         'connectTo': {'indexExpr': f"dataTable('trace', frame, concat('adj', idx))", 'pinned': True, 'bendExpr': '0', 'color': '#7f93aa',
                       'colorExpr': f"{current} ? '{GOLD}' : ''", 'highlightExpr': current}},
        # The input: the edge list, with the edge being read marked.
        {'id': 'edges', 'type': 'array', 'label': 'edges', 'labelSide': 'left', 'itemType': 'text', 'values': edge_text,
         'origin': [-5.2, -3.0, 0], 'cellSize': 1.35, 'fontSize': 16, 'indexFontSize': 10, 'axisLabels': 'plane',
         'highlightExpr': f"idx == {tr('k')}",
         'markers': [{'type': 'step_marker', 'indexName': 'k', 'indexExpr': tr('k'), 'visibleExpr': f"{tr('k')} >= 0", 'color': GOLD}]},
        # adj: one neighbour list per node, as Python holds it: adj[u] is a list.
        *[{'id': f'adj-{i}', 'type': 'array', 'label': f'adj[{i}]', 'labelSide': 'left', 'origin': [1.9, 3.7 - 1.05 * i, 0],
           'cellSize': 1.0, 'fontSize': 15, 'indexFontSize': 9, 'axisLabels': 'plane',
           'lengthExpr': f"arrayCount({tr(f'adj{i}')})", 'valueExpr': f"arrayAt({tr(f'adj{i}')}, idx)",
           # The neighbour just appended to this list.
           'highlightExpr': f"idx == arrayCount({tr(f'adj{i}')}) - 1 and (({i} == {tr('u')} and {tr('line')} == {L('adj[u].append(v)')}) or ({i} == {tr('v')} and {tr('line')} == {L('adj[v].append(u)')}))"}
          for i in range(n)],
        # matrix: cell (u, v) is 1 when there is an edge; the two cells just set are lit.
        {'id': 'matrix', 'type': 'tensor', 'label': 'matrix', 'shape': [n, n], 'origin': [6.6, 0.4, 0], 'cellSize': 0.9,
         'shader': {'ignorePlaneOpacity': True},
         # 0 no edge, 1 an edge, 2 an edge just set (lit).
         'valueExpr': f"keyIndex({tr('lit')}, row * {n} + col) >= 0 ? 2 : (arrayAt({tr('m')}, row * {n} + col) == 0 ? 0 : 1)",
         'visibleExpr': f"{tr('hasMatrix')} == 1",
         'textExpr': f"arrayAt({tr('m')}, row * {n} + col)",
         'colorMap': {'stops': [{'t': 0, 'color': '#2a3644'}, {'t': 0.5, 'color': FW_STOP}, {'t': 1, 'color': GOLD}]}, 'colorDomain': [0, 2],
         'axes': [{'labels': [str(i) for i in range(n)], 'title': 'u'}, {'labels': [str(i) for i in range(n)], 'title': 'v'}]},
        label('u', f"{tr('u')} < 0 ? 'u: —' : concat('u = ', {tr('u')})", ['graph', tr('u')], L('for u, v in edges'), 'representations'),
        label('v', f"{tr('v')} < 0 ? 'v: —' : concat('v = ', {tr('v')})", ['graph', tr('v')], L('for u, v in edges'), 'representations'),
    ]
    # The second step asks both forms questions: the same view, with the list or the matrix cells being read lit.
    a = lambda col: f"dataTable('repr_ask', frame, '{col}')"
    LA = lambda t: line_of(REPR_SOURCE, t, 'def compare(')
    ask_trace = compare_trace(n, edges, trace[-1], *REPR_ASK)
    ask_elements = retabled(elements, {'trace': 'repr_ask'},
                            {f'adj-{i}': {'highlightExpr': f"{a('scan')} == {i}"} for i in range(n)}) + [
        label('cost', a('costText'), None, LA('from_list = adj[u]'), 'representations'),
        label('answer', a('answerText'), None, LA('from_list = adj[u]'), 'representations')]
    return run_scene('representations', 'Store a graph (adjacency list, matrix, edge list)', header, f"""**Signal:** any graph problem: the first decision is how to hold the edges.

Problems usually hand you an **edge list**: pairs `(u, v)`, one per connection. It is easy to store but slow to ask "who are `u`'s neighbours?", so step one is almost always to build one of these:

- **Adjacency list** (`adj[u]` = the neighbours of `u`): space O(V + E), and listing a node's neighbours costs exactly as many steps as it has. The default for interviews, since most graphs are sparse.
- **Adjacency matrix** (`matrix[u][v]` = 1 for an edge): "is there an edge?" in O(1), but O(V²) space and O(V) to list neighbours, however few there are. Fine for small, dense graphs.

The run builds both from the edge list, one edge at a time. The graph is **undirected**, so each edge goes into two lists (`adj[u]` and `adj[v]`) and two matrix cells, which is why the matrix is symmetric. For a directed graph, drop the second line: store `u → v` only.

**The second step asks both the same two questions** (`compare`): who are 1's neighbours, and is 1 – 4 an edge? The list answers the first by walking 3 entries, the matrix by reading all 5 cells of a row; the matrix answers the second from one cell, the list by scanning. Traversals ask the first question at every node, which is why the list is the default.

**Variants you will need:**

- **Nodes that are not 0 … n − 1** (words, city names, objects): `adj = defaultdict(list)`, appended to the same way.
- **Weighted edges:** store pairs, `adj[u].append((v, w))`. The shortest-path scenes use this form.
- **Fast edge checks on a sparse graph:** a set per node, `adj[u].add(v)`, gives O(1) checks without the V² matrix.

| | Edge list | Adjacency list | Adjacency matrix |
| --- | --- | --- | --- |
| Space | O(E) | O(V + E) | O(V²) |
| Neighbours of u | O(E) | O(deg u) | O(V) |
| Is (u, v) an edge? | O(E) | O(deg u) | O(1) |
| Best for | scanning or sorting edges | traversals (BFS, DFS) | dense graphs, quick edge checks |

Use the execution player to step through, or open **Code** to follow the active line.

**Practice:** Find if Path Exists in Graph, Clone Graph, Find the Town Judge.""",
        'Explain why problems give an edge list but algorithms want an adjacency list, and when a matrix wins. Ask the learner to predict which lists and cells change before each edge is added. In the second step both forms answer the same two questions (the neighbours of a node, and whether two nodes share an edge): ask what each form has to look at, and which question each one answers faster.',
        'build_graph.py', REPR_SOURCE, trace, elements, annotations=representations_annotations(),
        data={'nodes': [{'x': round(x, 3), 'y': round(y, 3)} for x, y in pos]},
        first={'title': 'Build both from the edge list', 'description': 'One edge at a time, into the list and the matrix.'},
        more=[{'id': 'ask', 'title': 'Ask both the same questions', 'description': 'Neighbours of a node, and "is this an edge?": what each form has to look at.',
               'table': 'repr_ask', 'trace': ask_trace, 'elements': ask_elements}])


# ── 2. DFS: go deep first, recursively, on an undirected graph with a cycle ──
DFS_SOURCE = """def dfs_order(n, adj):
    visited = [False] * n
    order = []
    components = 0

    def dfs(u):
        visited[u] = True
        order.append(u)
        for v in adj[u]:
            if not visited[v]:
                dfs(v)

    for s in range(n):
        if not visited[s]:
            components += 1  # nothing reached s: a new piece
            dfs(s)
    return order, components

def all_paths(adj, start, target):
    paths = []
    path = [start]

    def walk(u):
        if u == target:
            paths.append(path[:])  # a copy: path keeps changing
            return
        for v in adj[u]:
            if v not in path:  # only this path's own nodes are off limits
                path.append(v)
                walk(v)
                path.pop()  # undo: v is free for other paths

    walk(start)
    return paths"""
DFS_TARGET = 4   # all_paths' target, from node 0: two paths reach it, both through node 3
# Two pieces: 0 … 5 with a cycle (0 – 1 – 3 – 2), and 6 – 7, which no search from 0 reaches. BFS uses the same graph.
DFS_N, DFS_EDGES = 8, [(0, 1), (0, 2), (1, 3), (2, 3), (3, 4), (2, 5), (6, 7)]
DFS_POS = [(-5.6, 2.2), (-3.6, 3.4), (-3.6, 1.0), (-1.6, 2.2), (0.4, 3.4), (-1.6, -0.2), (0.8, 1.3), (0.8, -0.3)]


def adjacency(n, edges):
    adj = [[] for _ in range(n)]
    for u, v in edges:
        adj[u].append(v); adj[v].append(u)
    return [sorted(a) for a in adj]


def dfs_trace(n, edges):
    """Recursive DFS from node 0. Per frame: u, the call the code is in (−1 none); v, the neighbour being looked at
    (vi its place in adj[u]; −1 none); check, the last `not visited[v]` (−1 none, 0 visited, 1 new); visited (0/1
    per node), order, stack (the nodes of the calls not yet returned, outermost first) and calls (their call-site
    lines); parent (per node, the node it was discovered from; −1 none) and kids0 … kids{n−1} (each node's
    discovered children, for the tree edges); done (0/1 per node: its call returned)."""
    adj = adjacency(n, edges)
    L = lambda t: line_of(DFS_SOURCE, t)
    st = {'u': -1, 'v': -1, 'vi': -1, 'check': -1, 'visited': [0] * n, 'order': [], 'stack': [], 'calls': [],
          'parent': [-1] * n, **{f'kids{i}': [] for i in range(n)}, 'done': [0] * n, 'adjU': [], 'vTip': '',
          's': -1, 'components': 0}   # s: the node the loop at the bottom is at (-1 before it)
    trace, emit = recorder(st)
    # vTip: every value v takes in the current call's loop, the current one in gold bold (LaTeX, for the v row's
    # tooltip in the Code panel).
    def tip():
        u, vi = st['u'], st['vi']
        if u < 0: return ''
        cells = [rf'\textcolor{{#f1c65b}}{{\mathbf{{{x}}}}}' if k == vi else str(x) for k, x in enumerate(adj[u])]
        return rf'v \in [{", ".join(cells)}]'
    emit0 = emit
    def emit(line, message):
        st['vTip'] = tip(); emit0(line, message)
    emit(L('visited = [False]'), f'No node visited yet. adj lists each node\'s neighbours: {adj}.')
    emit(L('order = []'), 'order will record nodes in the order DFS first reaches them.')
    emit(L('components = 0'), 'components will count the separate pieces of the graph.')

    def dfs(u, site):
        st['stack'] = st['stack'] + [u]; st['calls'] = st['calls'] + [site]
        st.update(u=u, v=-1, vi=-1, check=-1, adjU=adj[u])
        st['visited'] = [1 if i == u else x for i, x in enumerate(st['visited'])]
        emit(L('visited[u] = True'), f'Visit {u}: mark it visited first, so no other path enters it again.')
        st['order'] = st['order'] + [u]
        emit(L('order.append(u)'), f'order = {st["order"]}.')
        for vi, v in enumerate(adj[u]):
            st.update(u=u, v=v, vi=vi, check=-1, adjU=adj[u])
            emit(L('for v in adj[u]'), f'Neighbour {vi + 1} of {len(adj[u])} of {u}: {v}.')
            new = not st['visited'][v]
            st['check'] = 1 if new else 0
            depth = len(st['stack']) - 1   # edges walked from the search's start to u
            emit(L('if not visited[v]'), f'{v} is new: go deeper before trying {u}\'s other neighbours.' if new
                 else f'{v} is already visited' + (' (it is where we came from)' if st['parent'][u] == v else ': an edge back into explored territory, a cycle') + '. Skip it.'
                 + (f' Note: DFS reached {u} in {depth} steps ({" → ".join(map(str, st["stack"]))}), yet this edge puts it 1 step from {v}. DFS finds a path, not the shortest one.'
                    if st['parent'][u] != v and v == st['stack'][0] and depth > 1 else ''))
            if new:
                st['parent'] = [u if i == v else x for i, x in enumerate(st['parent'])]
                st[f'kids{u}'] = st[f'kids{u}'] + [v]
                emit(L('dfs(v)'), f'Call dfs({v}): {u} waits until everything reachable from {v} is done.')
                dfs(v, L('dfs(v)'))
                emit(L('dfs(v)'), f'dfs({v}) has run out of neighbours and returns to dfs({u}), which '
                     + ('goes on to its next neighbour.' if vi < len(adj[u]) - 1 else 'has no neighbours left either.'))
                st.update(u=u, v=v, vi=vi, check=1, adjU=adj[u])
        # The loop asks for one more neighbour and finds none: the call ends here, before the caller resumes.
        st.update(u=u, v=-1, vi=-1, check=-1, adjU=adj[u])
        emit(L('for v in adj[u]'), f'{u} has no neighbours left to try: dfs({u}) returns.')
        st['done'] = [1 if i == u else x for i, x in enumerate(st['done'])]
        st['stack'] = st['stack'][:-1]; st['calls'] = st['calls'][:-1]
        back = st['stack'][-1] if st['stack'] else -1
        st.update(u=back, v=-1, vi=-1, check=-1, adjU=adj[back] if back >= 0 else [])

    for s0 in range(n):
        st.update(s=s0, u=-1, v=-1, vi=-1, check=-1, adjU=[])
        if st['visited'][s0]:
            emit(L('if not visited[s]'), f'{s0} is visited already: an earlier search reached it, so it belongs to a piece already counted.')
            continue
        emit(L('if not visited[s]'), 'Start at node 0: nothing is visited yet.' if s0 == 0 else
             f'{s0} is still unvisited: no search so far could reach it. It is in another piece of the graph.')
        st['components'] += 1
        emit(L('components += 1'), f'A new piece: components = {st["components"]}.')
        emit(L('dfs(s)'), f'Call dfs({s0}): it will visit everything reachable from {s0}.')
        dfs(s0, L('dfs(s)'))
        st.update(s=s0)
        emit(L('dfs(s)'), f'dfs({s0}) returns: everything reachable from {s0} is visited.')
    st.update(s=-1)
    emit(L('return order'), f'Done: order = {st["order"]}, in {st["components"]} pieces. Each node was visited once, and each edge looked at twice, once from each end: O(V + E).')
    return trace, adj


def all_paths_trace(n, edges, start, target):
    """all_paths from start to target. Per frame: u, v, vi, adjU, vTip as in dfs_trace; path (the nodes on the current
    path) and nxt (per node, the next node on the path, −1 none: the path's arrows); calls (call-site lines); check
    (−1 none, 0 v is on the path, 1 free); paths (the paths found, as texts) and found (how many)."""
    adj = adjacency(n, edges)
    L = lambda t: line_of(DFS_SOURCE, t, 'def all_paths')
    st = {'u': -1, 'v': -1, 'vi': -1, 'check': -1, 'path': [], 'nxt': [-1] * n, 'calls': [], 'paths': [], 'found': 0,
          'adjU': [], 'vTip': ''}
    trace, emit0 = recorder(st)
    def emit(line, message):
        st['vTip'] = loop_tip(adj[st['u']], st['vi']) if st['u'] >= 0 else ''
        st['nxt'] = [next((b for a, b in zip(st['path'], st['path'][1:]) if a == i), -1) for i in range(n)]
        emit0(line, message)
    arrow = lambda p: ' → '.join(map(str, p))
    emit(L('paths = []'), f'The first step visited each node once. Now the question is different: list **every** path from {start} to {target} that repeats no node.')
    st['path'] = [start]
    emit(L('path = [start]'), f'path holds the route being tried. It starts at {start}.')

    def walk(u, site):
        st['calls'] = st['calls'] + [site]
        st.update(u=u, v=-1, vi=-1, check=-1, adjU=adj[u])
        if u == target:
            st['paths'] = st['paths'] + [arrow(st['path'])]; st['found'] += 1
            emit(L('paths.append(path[:])'), f'{u} is the target: {arrow(st["path"])} is a path. Save a copy (path itself is about to change) and go back.')
            st['calls'] = st['calls'][:-1]
            return
        emit(L('if u == target'), f'walk({u}): not the target. Try each neighbour that is not already on the path {arrow(st["path"])}.')
        for vi, v in enumerate(adj[u]):
            st.update(u=u, v=v, vi=vi, adjU=adj[u])
            if v in st['path']:
                st['check'] = 0
                emit(L('if v not in path'), f'{v} is on the current path: going there would repeat a node. Skip it.')
                continue
            st['check'] = 1
            emit(L('if v not in path'), f'{v} is not on the path {arrow(st["path"])}: it is free.')
            st['path'] = st['path'] + [v]
            before = v in seen
            seen.add(v)
            emit(L('path.append(v)'), f'{v} is free: extend the path to {arrow(st["path"])}.'
                 + ((f' Node {v} was walked through before, on another route, and taken off again. A permanent visited mark would block it now, and every route through it would be lost.'
                     if not noted else f' ({v} again, on a new route.)') if before else ''))
            if before: noted.append(v)
            walk(v, L('walk(v)'))
            st.update(u=u, v=v, vi=vi, check=-1, adjU=adj[u])
            st['path'] = st['path'][:-1]
            emit(L('path.pop()'), f'Back in walk({u}): take {v} off the path again. That is the backtracking step: {v} is free for other routes.')
        st.update(u=u, v=-1, vi=-1, check=-1, adjU=adj[u])
        emit(line_of(DFS_SOURCE, 'for v in adj[u]', 'def walk(u)'), f'walk({u}) has tried every neighbour: it returns.')
        st['calls'] = st['calls'][:-1]

    seen, noted = {start}, []
    emit(L('walk(start)'), f'Call walk({start}).')
    walk(start, L('walk(start)'))
    st.update(u=-1, v=-1, vi=-1, check=-1, adjU=[])
    emit(L('return paths'), f'{st["found"]} paths: {"; ".join(st["paths"])}. Node 3 is on both: it was entered more than once, which a plain visited array forbids. '
         'The price is time: a graph can hold exponentially many paths, so this is for small inputs, or DAGs, where "list them all" is the question.')
    return trace


def dfs_annotations():
    """The Code panel's hover docs for the depth-first search scene."""
    S = DFS_SOURCE
    return [
        doc('dfs_order', 'Returns the nodes in the order DFS reaches them, and how many separate pieces (connected components) '
            'the graph has. $O(V + E)$ time, $O(V)$ space.'),
        kg(doc('components', 'How many separate pieces the graph has: one more each time the loop finds a node no earlier search reached.'),
           'dsa.connected-components', 'dsa.dfs'),
        doc('s', 'Each node in turn, as a possible start for a new search.'),
        doc('n', 'How many nodes the graph has, numbered `0` to `n - 1`.'),
        doc('adj', 'The adjacency list: `adj[u]` holds the neighbours of `u`.'),
        kg(doc('visited', '`visited[u]` is `True` once DFS has reached `u`. Without it, a cycle would keep the walk going forever.'),
           'dsa.visited-set', 'dsa.dfs'),
        doc('order', 'The nodes in the order they were first reached.'),
        doc('dfs', 'Explores everything reachable from `u` that is still unvisited. It is nested, so it can use `adj`, '
            '`visited` and `order` without taking them as arguments.'),
        doc('u', 'The node this call is exploring.'),
        doc('v', 'A neighbour of `u`, tried in the order `adj[u]` lists them.'),
        doc_expr(S, 'visited[u] = True', 'visited[u] = True', 'Marked on arrival, before any neighbour is tried, so a '
                 'path that leads back here finds `u` already visited.'),
        kg(doc_expr(S, 'order.append(u)', 'order.append(u)', 'Recording on arrival gives **preorder**. Recording after the '
                 'loop gives **postorder**, which topological sort uses.'),
           'dsa.dfs-finish-order', 'dsa.dfs', 'dsa.topological-sort'),
        doc_expr(S, 'if not visited[v]', 'not visited[v]', 'Only unvisited neighbours get a call, so each node gets '
                 'exactly one `dfs` call. A visited neighbour other than the parent means this edge closes a cycle.'),
        kg(doc_expr(S, '                dfs(v)', 'dfs(v)', 'Goes deep: this call waits on the stack until everything '
                 'reachable from `v` is done. Its return is the backing up. A very deep graph can overflow the stack.'),
           'dsa.recursion', 'dsa.dfs'),
        doc_block(S, 'for v in adj[u]', '                dfs(v)', 'Each list is read once across the whole run, so '
                  'this loop runs $2E$ times in total on an undirected graph. With $V$ calls, that gives $O(V + E)$.'),
        kg(doc_expr(S, 'if not visited[s]', 'not visited[s]', 'One start reaches only its own piece of the graph. Calling just '
                 '`dfs(0)` is the standard bug: nodes in other pieces are never visited. So try every node, and start a search '
                 'only from one still unvisited: each such start is a new component.'),
           'dsa.connected-components', 'dsa.dfs'),
        kg(doc('all_paths', 'Returns every path from `start` to `target` that repeats no node. A DFS that **undoes** its mark on the way back: backtracking. The number of paths can be exponential.'),
           'dsa.backtracking', 'dsa.dfs'),
        doc('path', 'The nodes on the route being tried, in order. It is also the visited mark, but only for this route.'),
        doc('paths', 'Every complete path found so far.'),
        doc('walk', 'Extends the current path from `u` in every possible way.'),
        doc('target', 'The node every path must end at.'),
        doc_expr(S, 'paths.append(path[:])', 'path[:]', 'A copy. Appending `path` itself would store the same list several times, and it ends up back at `[start]`.'),
        doc_expr(S, 'if v not in path', 'v not in path', 'Scans the path, $O(\\text{length})$. A boolean array `on_path` set before the call and cleared after it does the same test in $O(1)$.'),
        kg(doc_expr(S, 'path.pop()', 'path.pop()', 'The undo. `dfs_order` never unmarks a node, because one visit is all it needs; here a node must be usable again on a different route.'),
           'dsa.backtracking', 'dsa.dfs'),
    ]


def dfs_scene(header):
    n, edges = DFS_N, DFS_EDGES
    trace, adj = dfs_trace(n, edges)
    L = lambda t: line_of(DFS_SOURCE, t)
    on = lambda col, i: f"arrayAt({tr(col)}, {i}) == 1"
    current = f"(idx == {tr('u')} and to == {tr('v')}) or (idx == {tr('v')} and to == {tr('u')})"
    elements = [
        # Every edge, grey; the DFS tree's edges (discovered through) brighter; the edge being looked at lit.
        {'id': 'graph', 'type': 'graph', 'label': 'graph', 'lengthExpr': str(n), 'valueExpr': 'idx',
         'positionExpr': ["dataTable('nodes', idx, 'x')", "dataTable('nodes', idx, 'y')", '0'],
         'nodeShape': 'rect', 'nodeWidth': 0.8, 'nodeHeight': 0.8, 'nodeCornerRadius': 0.4, 'valueLabel': 'inside', 'showIndices': False,
         'colorExpr': f"idx == {tr('u')} ? '{GOLD}' : (keyIndex({tr('stack')}, idx) >= 0 ? '#e67db0' : ({on('done', 'idx')} ? '#77bfae' : ''))",
         'connectTo': [
             {'indexExpr': "dataTable('nodes', idx, 'adj')", 'pinned': True, 'bendExpr': '0', 'color': '#4a5868',
              'colorExpr': f"{current} ? '{GOLD}' : ''", 'highlightExpr': current},
             # The DFS tree: an arrow from each node to the children it discovered.
             {'indexExpr': f"dataTable('trace', frame, concat('kids', idx))", 'pinned': True, 'arrow': True, 'bendExpr': '0', 'color': '#77bfae',
              'highlightExpr': 'true'}]},
        # The current node's neighbour list, with v walking along it.
        {'id': 'adj-u', 'type': 'array', 'label': 'adj[u]', 'codeSymbol': 'adj[u]', 'labelSide': 'left', 'origin': [4.6, 3.4, 0], 'cellSize': 1.1,
         'fontSize': 16, 'indexFontSize': 10, 'axisLabels': 'plane',
         'lengthExpr': f"arrayCount({tr('adjU')})", 'valueExpr': f"arrayAt({tr('adjU')}, idx)",
         'highlightExpr': f"idx == {tr('vi')}",
         # Each neighbour links to its node in the graph; the one being looked at is lit.
         'connectTo': {'object': 'graph', 'indexExpr': 'value', 'pinned': True, 'arrow': True, 'color': '#8aa0b8',
                       'highlightExpr': f"idx == {tr('vi')}"},
         # The marker sits on v's place in the list and names its value.
         'markers': [{'type': 'step_marker', 'indexName': 'v', 'indexExpr': tr('vi'), 'valueExpr': tr('v'), 'visibleExpr': f"{tr('vi')} >= 0", 'color': GOLD}]},
        {'id': 'visited', 'type': 'array', 'label': 'visited', 'labelSide': 'left', 'origin': [-4.4, -2.2, 0], 'cellSize': 1.15,
         'itemType': 'text', 'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane', 'lengthExpr': str(n),
         'valueExpr': f"{on('visited', 'idx')} ? 'T' : 'F'", 'highlightExpr': f"idx == {tr('v')} and {tr('check')} >= 0",
         'colorExpr': f"{on('visited', 'idx')} ? '#77bfae' : ''"},
        {'id': 'stack', 'type': 'stack', 'arrayLayout': 'horizontal', 'label': 'call stack', 'origin': [-4.4, -3.6, 0], 'cellSize': 1.15,
         'showTop': False, 'containerColor': '#e67db0', 'fontSize': 15, 'axisLabels': 'plane', 'color': '#e67db0',
         'lengthExpr': f"arrayCount({tr('stack')})", 'valueExpr': f"arrayAt({tr('stack')}, idx)",
         'highlightExpr': f"idx == arrayCount({tr('stack')}) - 1"},
        {'id': 'order', 'type': 'array', 'label': 'order', 'labelSide': 'left', 'origin': [4.6, 1.6, 0], 'cellSize': 1.1,
         'fontSize': 16, 'indexFontSize': 10, 'axisLabels': 'plane', 'color': '#b69bea',
         'lengthExpr': f"arrayCount({tr('order')})", 'valueExpr': f"arrayAt({tr('order')}, idx)",
         'highlightExpr': f"idx == arrayCount({tr('order')}) - 1 and {tr('line')} == {L('order.append(u)')}"},
        label('s', f"{tr('s')} < 0 ? 's: —' : concat('s = ', {tr('s')})", ['graph', tr('s')], L('for s in range(n)'), 'dfs'),
        label('components', f"concat('components = ', {tr('components')})", None, L('components = 0'), 'dfs'),
        label('u', f"{tr('u')} < 0 ? 'u: —' : concat('u = ', {tr('u')})", ['graph', tr('u')], L('def dfs(u)'), 'dfs'),
        {**label('v', f"{tr('v')} < 0 ? 'v: —' : concat('v = ', {tr('v')})", ['graph', tr('v')], L('for v in adj[u]'), 'dfs'),
         'tooltipExpr': tr('vTip')},
        {**label('check', f"{tr('check')} < 0 ? 'not visited[v]: —' : ({tr('check')} == 1 ? 'not visited[v] → True' : 'not visited[v] → False')",
                 ['visited', f"{tr('check')} >= 0 ? {tr('v')} : -1"], L('if not visited[v]'), 'dfs'),
         'highlightExpr': f"{tr('line')} == {L('if not visited[v]')}"},
    ]
    # The all-paths step: the same graph; the route being tried is pink with arrows, and found paths are listed.
    atrace = all_paths_trace(n, edges, 0, DFS_TARGET)
    ap = lambda col: f"dataTable('dfs_paths', frame, '{col}')"
    LA = lambda t: line_of(DFS_SOURCE, t, 'def all_paths')
    base = {e['id']: e for e in retabled(elements, {'trace': 'dfs_paths'})}
    a_current = f"(idx == {ap('u')} and to == {ap('v')}) or (idx == {ap('v')} and to == {ap('u')})"
    paths_elements = [
        {**base['graph'],
         'colorExpr': f"idx == {ap('u')} ? '{GOLD}' : (keyIndex({ap('path')}, idx) >= 0 ? '#e67db0' : (idx == {DFS_TARGET} ? '#b69bea' : ''))",
         'connectTo': [
             {'indexExpr': "dataTable('nodes', idx, 'adj')", 'pinned': True, 'bendExpr': '0', 'color': '#4a5868',
              'colorExpr': f"{a_current} ? ({ap('check')} == 0 ? '#e06c75' : '{GOLD}') : ''", 'highlightExpr': a_current},
             {'indexExpr': f"arrayAt({ap('nxt')}, idx)", 'pinned': True, 'arrow': True, 'bendExpr': '0', 'color': '#e67db0',
              'highlightExpr': 'true'}]},
        base['adj-u'],
        {'id': 'path', 'type': 'stack', 'arrayLayout': 'horizontal', 'label': 'path', 'codeSymbol': 'path', 'origin': [-4.4, -2.2, 0], 'cellSize': 1.15,
         'showTop': False, 'containerColor': '#e67db0', 'fontSize': 15, 'axisLabels': 'plane', 'color': '#e67db0',
         'lengthExpr': f"arrayCount({ap('path')})", 'valueExpr': f"arrayAt({ap('path')}, idx)",
         'highlightExpr': f"idx == arrayCount({ap('path')}) - 1"},
        {'id': 'paths', 'type': 'array', 'label': 'paths', 'codeSymbol': 'paths', 'labelSide': 'left', 'itemType': 'text', 'origin': [-3.2, -3.7, 0],
         'cellSize': 3.4, 'cellHeight': 1.0, 'fontSize': 14, 'indexFontSize': 10, 'axisLabels': 'plane', 'color': '#b69bea',
         'lengthExpr': f"arrayCount({ap('paths')})", 'valueExpr': f"arrayAt({ap('paths')}, idx)",
         'highlightExpr': f"idx == arrayCount({ap('paths')}) - 1 and {ap('line')} == {LA('paths.append(path[:])')}"},
        label('u', f"{ap('u')} < 0 ? 'u: —' : concat('u = ', {ap('u')})", ['graph', ap('u')], LA('def walk(u)'), 'dfs'),
        {**label('v', f"{ap('v')} < 0 ? 'v: —' : concat('v = ', {ap('v')})", ['graph', ap('v')], LA('for v in adj[u]'), 'dfs'),
         'tooltipExpr': ap('vTip')},
        label('target', "'target = %d'" % DFS_TARGET, ['graph', str(DFS_TARGET)], LA('if u == target'), 'dfs'),
        {**label('check', f"{ap('check')} < 0 ? 'v not in path: —' : ({ap('check')} == 1 ? 'v not in path → True' : 'v not in path → False')",
                 None, LA('if v not in path'), 'dfs'),
         'highlightExpr': f"{ap('check')} >= 0"},
        label('found', f"concat('paths found: ', {ap('found')})", None, LA('paths = []'), 'dfs'),
    ]
    return run_scene('dfs', 'Go deep first (depth-first search)', header, """**Signal:** explore everything reachable, count components, find any path, or anything that backtracks.

DFS follows one path as far as it goes, then **backs up** to the last node with an untried neighbour and goes deep again. Recursion does the backing up for free: each `dfs(v)` call waits on the stack until everything reachable from `v` is done.

**Mark a node visited the moment you reach it.** A graph, unlike a tree, has cycles and several paths into one node; without `visited`, DFS would walk round a cycle forever. Here node 2 sees 0 again through the edge 0–2: already visited, so it is skipped, and that edge closes a cycle. It also shows what DFS does **not** give: 2 was reached in three steps (0 → 1 → 3 → 2) although it is one step from 0. DFS finds *a* path, not the shortest; that is BFS, next.

**One search covers one piece.** The graph here is in two pieces: 6 – 7 cannot be reached from 0. Calling only `dfs(0)` would never visit them, the standard bug. So the loop at the bottom tries every node and starts a new search from each one still unvisited; the number of searches it starts is the number of **connected components**.

The arrows show the **DFS tree**: each node points to the nodes it discovered. Gold is the call running now, pink calls wait on the stack (the current path from 0), teal calls have returned. Open **Code** to see each waiting `dfs(v)` call's arrow into the function, the call stack drawn in the code.

**Backtracking: every path, not every node** (second step, `all_paths`). "Explore everything reachable" needs each node once, so the mark is permanent. "List every route from 0 to 4" is a different question: a node may lie on several routes. The fix is to mark a node only **while it is on the current route**: add it to `path` before the recursive call, and take it off again after. That undo is what "backtracking" means. Here node 3 is walked through on both paths; with a permanent mark the second would be lost. The cost is no longer O(V + E): a graph can hold exponentially many paths.

**Cost:** each node is visited once and each adjacency list read once: O(V + E) time, O(V) space for `visited` and the recursion. On a very deep graph the recursion can overflow; an explicit stack does the same walk iteratively.

**Practice:** Number of Connected Components, Clone Graph, All Paths From Source to Target, Keys and Rooms.""",
        'Explain going deep, backing up, why visited must be marked on arrival, and why the loop over every node is needed to cover a graph in pieces. Ask the learner to predict which node DFS visits next, what happens when a neighbour is already visited, and how many searches the loop starts. In the all-paths step, explain backtracking: a node is marked only while it is on the current route and unmarked on the way back, so it can be used again on another route. Ask why a permanent visited mark would lose the second path, and what that freedom costs.',
        'dfs.py', DFS_SOURCE, trace, elements, annotations=dfs_annotations(),
        data={'nodes': [{'x': x, 'y': y, 'adj': a} for (x, y), a in zip(DFS_POS, adj)]}, call_entry=line_of(DFS_SOURCE, 'def dfs(u)'),
        first={'title': 'Visit everything, one piece at a time', 'description': 'Deep first, with a permanent visited mark.'},
        more=[{'id': 'all-paths', 'title': 'Every path (backtracking)', 'description': f'All routes from 0 to {DFS_TARGET}: mark a node only while it is on the route.',
               'table': 'dfs_paths', 'trace': atrace, 'elements': paths_elements, 'call_entry': line_of(DFS_SOURCE, 'def walk(u)'),
               'names': {'target': str(DFS_TARGET)}}])


def loop_tip(values, vi):
    """LaTeX for a loop variable's tooltip: every value it takes, the current one in gold bold."""
    cells = [rf'\textcolor{{#f1c65b}}{{\mathbf{{{x}}}}}' if k == vi else str(x) for k, x in enumerate(values)]
    return rf'v \in [{", ".join(cells)}]'


# ── 3. BFS: level by level from node 0, on the DFS scene's graph, so the two orders can be compared ──
BFS_SOURCE = """from collections import deque

def bfs(n, adj, start):
    dist = [-1] * n
    dist[start] = 0
    queue = deque([start])
    while queue:
        u = queue.popleft()
        for v in adj[u]:
            if dist[v] == -1:
                dist[v] = dist[u] + 1
                queue.append(v)
    return dist

def bfs_path(n, adj, start, target):
    parent = [-1] * n
    seen = [False] * n
    seen[start] = True
    queue = deque([start])
    while queue:
        u = queue.popleft()
        if u == target:
            break  # taken from the queue: nothing nearer is left
        for v in adj[u]:
            if not seen[v]:
                seen[v] = True
                parent[v] = u  # v was first reached from u
                queue.append(v)
    if not seen[target]:
        return []  # no path
    path = [target]
    while path[-1] != start:
        path.append(parent[path[-1]])
    return path[::-1]"""
BFS_TARGET = 5   # bfs_path's target: taken from the queue while node 4 still waits


def bfs_trace(n, edges, start=0):
    """BFS from start. Per frame: u, the node just taken from the queue (−1 none); v and vi as in DFS; check, the
    last `dist[v] == -1` (−1 none, 0 already reached, 1 new); dist (−1 unreached); queue, front first; order, the
    nodes in the order they leave the queue; state per node (0 unreached, 1 queued, 2 processed); kids0 … the
    BFS tree; adjU, adj[u]; vTip, v's tooltip."""
    adj = adjacency(n, edges)
    L = lambda t: line_of(BFS_SOURCE, t)
    st = {'u': -1, 'v': -1, 'vi': -1, 'check': -1, 'dist': [-1] * n, 'queue': [], 'order': [], 'state': [0] * n,
          **{f'kids{i}': [] for i in range(n)}, 'adjU': [], 'vTip': ''}
    trace, emit0 = recorder(st)
    def emit(line, message):
        st['vTip'] = loop_tip(adj[st['u']], st['vi']) if st['u'] >= 0 else ''
        emit0(line, message)
    emit(L('dist = [-1] * n'), 'dist = -1 everywhere: no node reached yet. dist doubles as "visited".')
    st['dist'] = [0 if i == start else d for i, d in enumerate(st['dist'])]
    emit(L('dist[start] = 0'), f'The start, {start}, is 0 steps from itself.')
    st['queue'] = [start]; st['state'] = [1 if i == start else x for i, x in enumerate(st['state'])]
    emit(L('queue = deque'), f'The queue holds the frontier: nodes reached but not yet processed. It starts with {start}.')
    while st['queue']:
        st.update(u=-1, v=-1, vi=-1, check=-1, adjU=[])
        emit(L('while queue'), f'The queue holds {st["queue"]}: keep going.')
        u = st['queue'][0]; st['queue'] = st['queue'][1:]
        st['order'] = st['order'] + [u]
        st.update(u=u, adjU=adj[u])
        emit(L('u = queue.popleft()'), f'Take {u} from the front: it is {st["dist"][u]} step{"" if st["dist"][u] == 1 else "s"} from {start}, and every node nearer was taken before it.')
        for vi, v in enumerate(adj[u]):
            st.update(v=v, vi=vi, check=-1)
            emit(L('for v in adj[u]'), f'Neighbour {vi + 1} of {len(adj[u])} of {u}: {v}.')
            new = st['dist'][v] == -1
            st['check'] = 1 if new else 0
            emit(L('if dist[v] == -1'), f'{v} has not been reached: it is one step further than {u}.' if new
                 else (f'{v} was already reached (dist {st["dist"][v]}) and is still waiting in the queue. Its mark was set when it joined, '
                       f'so it is skipped; marked only on leaving, it would be queued a second time here.' if st['state'][v] == 1
                       else f'{v} was already reached (dist {st["dist"][v]}): a shorter or equal path got there first. Skip it.'))
            if new:
                st['dist'] = [st['dist'][u] + 1 if i == v else d for i, d in enumerate(st['dist'])]
                st[f'kids{u}'] = st[f'kids{u}'] + [v]
                emit(L('dist[v] = dist[u] + 1'), f'dist[{v}] = {st["dist"][v]}, set now, as {v} joins the queue: no later path can be shorter.')
                st['queue'] = st['queue'] + [v]; st['state'] = [1 if i == v else x for i, x in enumerate(st['state'])]
                emit(L('queue.append(v)'), f'{v} joins the back of the queue: queue = {st["queue"]}.')
        st['state'] = [2 if i == u else x for i, x in enumerate(st['state'])]
    st.update(u=-1, v=-1, vi=-1, check=-1, adjU=[])
    emit(L('while queue'), 'The queue is empty: every node reachable from the start has been processed.')
    lost = [i for i, d in enumerate(st['dist']) if d == -1]
    emit(L('return dist'), f'dist = {st["dist"]}: the fewest edges from {start} to each node. O(V + E).'
         + (f' {" and ".join(map(str, lost))} still hold -1: no path from {start} leads there, they are in another piece.' if lost else ''))
    return trace, adj


def bfs_path_trace(n, edges, start, target):
    """bfs_path from start to target. Per frame: u, v, vi, adjU, vTip, queue, state and kids0 … as in bfs_trace;
    parent (−1 none); path (the nodes collected walking back, then reversed); walk (the node the walk back is at,
    −1 none); found (1 once the target is taken); seen, the code's seen (state > 0)."""
    adj = adjacency(n, edges)
    L = lambda t: line_of(BFS_SOURCE, t, 'def bfs_path')
    st = {'u': -1, 'v': -1, 'vi': -1, 'parent': [-1] * n, 'queue': [], 'state': [0] * n, 'path': [], 'walk': -1, 'found': 0,
          **{f'kids{i}': [] for i in range(n)}, 'adjU': [], 'vTip': '', 'seen': [False] * n}
    trace, emit0 = recorder(st)
    def emit(line, message):
        st['vTip'] = loop_tip(adj[st['u']], st['vi']) if st['u'] >= 0 else ''
        st['seen'] = [x > 0 for x in st['state']]  # the code's seen: reached (queued or processed)
        emit0(line, message)
    emit(L('parent = [-1] * n'), f'The plain BFS returns how far each node is, not how to get there. To rebuild a path, remember for each node where it was first reached from: parent, -1 for "none yet".')
    st['state'] = [1 if i == start else x for i, x in enumerate(st['state'])]
    emit(L('seen[start] = True'), f'With no dist array, a separate mark says which nodes were reached. The start, {start}, is.')
    st['queue'] = [start]
    emit(L('queue = deque'), f'The queue starts with {start}. The target is {target}.')
    while st['queue']:
        u = st['queue'][0]; st['queue'] = st['queue'][1:]
        st.update(u=u, v=-1, vi=-1, adjU=adj[u])
        emit(L('u = queue.popleft()'), f'Take {u} from the front.' + ('' if u == target else f' Not the target, {target}.'))
        if u == target:
            emit(L('if u == target'), f'{u} is the target.')
            st['found'] = 1
            emit(L('break  # taken'), f'{u} is the target. It left the queue, so every nearer node left before it: its path is a shortest one. Stop here: '
                 + (f'{" and ".join(map(str, st["queue"]))} still wait{"s" if len(st["queue"]) == 1 else ""} in the queue and never need{"s" if len(st["queue"]) == 1 else ""} processing.' if st['queue'] else 'the queue is empty anyway.'))
            break
        for vi, v in enumerate(adj[u]):
            st.update(v=v, vi=vi)
            if st['state'][v]:
                emit(L('if not seen[v]'), f'{v} was already reached' + (f' (from {st["parent"][v]})' if st['parent'][v] >= 0 else '') + ': its parent stays as it is. The first way in is the shortest.')
                continue
            emit(L('if not seen[v]'), f'{v} has not been reached yet.')
            st['state'] = [1 if i == v else x for i, x in enumerate(st['state'])]
            st['parent'] = [u if i == v else x for i, x in enumerate(st['parent'])]
            st[f'kids{u}'] = st[f'kids{u}'] + [v]
            st['queue'] = st['queue'] + [v]
            emit(L('parent[v] = u'), f'{v} is new: parent[{v}] = {u}, and {v} joins the queue. The arrow {u} → {v} is one edge of the BFS tree.')
        st['state'] = [2 if i == u else x for i, x in enumerate(st['state'])]
    st.update(v=-1, vi=-1, adjU=[])
    emit(L('if not seen[target]'), f'{target} was reached, so a path exists. Had the queue emptied first, there would be none: return [].')
    st.update(path=[target], walk=target)
    emit(L('path = [target]'), f'Rebuild the path backwards: start at the target, {target}.')
    while st['path'][-1] != start:
        nxt = st['parent'][st['path'][-1]]
        st.update(path=st['path'] + [nxt], walk=nxt)
        emit(L('path.append(parent[path[-1]])'), f'parent[{st["path"][-2]}] = {nxt}: step back to {nxt}.' + (' That is the start: the walk back is done.' if nxt == start else ''))
    back = st['path']
    st.update(path=back[::-1], walk=-1, u=-1)
    emit(L('return path[::-1]'), f'The walk collected {back}, target first. Reversed: {st["path"]}, a shortest path with {len(back) - 1} edges. '
         f'Parents only point one way, back toward the start, which is why the path is read backwards.')
    return trace


# Iterative deepening, the BFS scene's third step: in a file of its own, so it has its own illustration and recipe.
IDDFS_SOURCE = """def iddfs(adj, start, target, max_depth):
    def dls(u, limit, path):
        if u == target:
            return True
        if limit == 0:
            return False  # as deep as this round goes
        for v in adj[u]:
            if v not in path:
                path.add(v)
                found = dls(v, limit - 1, path)
                path.discard(v)
                if found:
                    return True
        return False
    for limit in range(max_depth + 1):
        if dls(start, limit, {start}):
            return limit  # the first round that finds it: the fewest edges
    return -1"""


def iddfs_trace(n, edges, start, target):
    """iddfs from start to target, rounds of depth-limited DFS. Per frame: u, v, vi, adjU, vTip as in bfs_trace;
    limit (the round's depth limit, −1 before the first); left (u's limit: how many more edges it may go, −1 none);
    path (the nodes on the route being tried, start first) and nxt (per node, the next on it, −1 none: its arrows);
    reached (per node, 1 when this round has entered it); calls (the waiting call sites); visits (dls calls so far,
    every round); rounds (each finished round's visits, as text); found (the answer once known, −1 before)."""
    adj = adjacency(n, edges)
    L = lambda t: line_of(IDDFS_SOURCE, t)
    st = {'u': -1, 'v': -1, 'vi': -1, 'limit': -1, 'left': -1, 'path': [], 'nxt': [-1] * n, 'reached': [0] * n,
          'calls': [], 'visits': 0, 'rounds': [], 'found': -1, 'adjU': [], 'vTip': ''}
    trace, emit0 = recorder(st)
    def emit(line, message):
        st['vTip'] = loop_tip(adj[st['u']], st['vi']) if st['u'] >= 0 else ''
        st['nxt'] = [next((b for a, b in zip(st['path'], st['path'][1:]) if a == i), -1) for i in range(n)]
        emit0(line, message)
    arrow = lambda p: ' → '.join(map(str, p))

    def dls(u, left, site):
        st['calls'] = st['calls'] + [site]
        st['visits'] += 1
        st['reached'] = [1 if i == u else x for i, x in enumerate(st['reached'])]
        st.update(u=u, v=-1, vi=-1, left=left, adjU=adj[u])
        if u == target:
            best[:] = st['path']
            emit(L('return True'), f'dls({u}, {left}): {u} is the target, reached along {arrow(st["path"])}. Return True all the way up.')
            st['calls'] = st['calls'][:-1]
            return True
        emit(L('if u == target'), f'dls({u}, {left}): not the target.')
        if left == 0:
            emit(L('return False  # as deep'), f'The limit is used up at {u}: this round goes no deeper. Back up.')
            st['calls'] = st['calls'][:-1]
            return False
        emit(L('if limit == 0'), f'{left} more edge{"" if left == 1 else "s"} allowed below {u}: try its neighbours.')
        for vi, v in enumerate(adj[u]):
            st.update(u=u, v=v, vi=vi, left=left, adjU=adj[u])
            if v in st['path']:
                emit(L('if v not in path'), f'{v} is already on the route {arrow(st["path"])}: skip it, or the walk would go round in circles.')
                continue
            st['path'] = st['path'] + [v]
            emit(L('path.add(v)'), f'Go to {v}: the route is {arrow(st["path"])}.')
            found = dls(v, left - 1, L('found = dls('))
            st.update(u=u, v=v, vi=vi, left=left, adjU=adj[u])
            st['path'] = st['path'][:-1]
            emit(L('path.discard(v)'), f'Back in dls({u}): take {v} off the route' + (' and pass the find up.' if found else '; it may be on another route.'))
            if found:
                st['calls'] = st['calls'][:-1]
                return True
        st.update(u=u, v=-1, vi=-1, left=left, adjU=adj[u])
        emit(line_of(IDDFS_SOURCE, 'return False', 'if found:'), f'dls({u}): no neighbour leads to {target} within the limit.')
        st['calls'] = st['calls'][:-1]
        return False

    best = []   # the route the target was reached along, drawn again at the end
    emit(L('def iddfs'), f'Find the fewest edges from {start} to {target}, keeping only the current route in memory: a depth-first search, allowed one more edge each round.')
    for limit in range(n):
        before = st['visits']
        st.update(limit=limit, u=-1, v=-1, vi=-1, left=-1, adjU=[], path=[start], reached=[0] * n)
        emit(L('for limit in range'), f'Round {limit}: search depth first, but never more than {limit} edge{"" if limit == 1 else "s"} from {start}. Start again from scratch.')
        found = dls(start, limit, L('if dls(start'))
        st.update(u=-1, v=-1, vi=-1, left=-1, adjU=[], path=list(best) if found else [start])
        k = st['visits'] - before
        st['rounds'] = st['rounds'] + [f'limit {limit}: {k} visit{"" if k == 1 else "s"}']
        if found:
            st['found'] = limit
            emit(L('return limit'), f'Found in round {limit}, the first that reached it: {target} is {limit} edges from {start} ({arrow(best)}), as BFS said. '
                 f'{st["visits"]} visits in all; the shallow rounds were done again each time, which costs little when each level is wider than the ones above it.')
            break
        emit(L('if dls(start'), f'Round {limit} did not reach {target} ({k} visit{"" if k == 1 else "s"}): nothing within {limit} edge{"" if limit == 1 else "s"}. Allow one more.')
    return trace


def iddfs_annotations():
    """The Code panel's hover docs for iddfs.py."""
    S = IDDFS_SOURCE
    return [
        doc('iddfs', 'Iterative deepening DFS: depth-first searches limited to 0, 1, 2, … edges, until one finds `target`. Returns the fewest edges, as BFS does, '
            'holding only the current route: $O(d)$ memory for an answer $d$ edges away. Each round redoes the shallower ones.'),
        doc('dls', 'Depth-limited search: DFS from `u` that may go `limit` more edges. True when it reaches `target`.'),
        doc('limit', 'In `iddfs`, the round\'s depth limit; in `dls`, how many more edges this call may go.'),
        doc('max_depth', 'The deepest round to try. `n - 1` always suffices: no shortest path is longer.'),
        doc_expr(S, 'if v not in path', 'v not in path', 'Only the nodes on the current route are excluded, as in backtracking: a node reached in one branch can be reached again in another. A global visited mark would need the shortest way in first, which DFS does not promise.'),
        doc_expr(S, 'for limit in range(max_depth + 1)', 'range(max_depth + 1)', 'Rounds 0, 1, 2, …: the first that finds the target has the fewest edges, since every shallower round failed.'),
        doc_block(S, 'def iddfs', 'return -1', 'With branching $b$ and the target $d$ edges away, the rounds cost $O(b^d)$ together, about $b/(b-1)$ times the last round alone. '
                  'Memory is $O(d)$ against BFS\'s $O(b^d)$ queue: the reason to use it on huge or implicit graphs (game trees, puzzles).'),
        doc('adj', 'The adjacency list: `adj[u]` holds the neighbours of `u`.'),
        doc('start', 'The node every round begins from.'),
        doc('target', 'The node to reach.'),
        doc('path', 'The nodes on the route being tried, `start` included: all that is remembered.'),
        doc('found', 'Whether the call just made reached `target`.'),
        doc('u', 'The node this call is at.'),
        doc('v', 'A neighbour of `u`.'),
    ]


def iddfs_sections():
    S = lambda *a, **k: section(IDDFS_SOURCE, *a, **k)
    return [
        S('i-dls', 'A DFS that may go only so deep', 'def iddfs(', 'return False  # as deep',
          hint='dls(u, limit, path) succeeds at the target, and fails once the limit is used up.'),
        S('i-branch', 'Try each neighbour not on the route', 'for v in adj[u]', ('return False', 'if found'),
          hint='For each neighbour not on the route: add it, go one edge deeper with one less to spend, take it off again; pass a find straight up.',
          prompt='Explain why only the route is excluded, not every node reached, and what a global visited mark would get wrong here.'),
        S('i-deepen', 'Deepen one edge a round', 'for limit in range', 'return -1',
          hint='Try limits 0, 1, 2, …; the first that finds the target is the answer. Nothing within max_depth: -1.',
          prompt='Explain why the first round that finds the target gives the fewest edges, and why redoing the shallow rounds costs so little.'),
    ]


def bfs_annotations():
    """The Code panel's hover docs for the breadth-first search scene."""
    S = BFS_SOURCE
    return [
        kg(doc('deque', 'A double-ended queue: adding and removing at either end are $O(1)$. `list.pop(0)` would be $O(n)$ each time.'),
           'dsa.deque', 'dsa.bfs'),
        doc('bfs', 'Returns the distance in steps from `start` to every node, `-1` for a node it can\'t reach. '
            '$O(V + E)$ time, $O(V)$ space.'),
        doc('n', 'How many nodes the graph has, numbered `0` to `n - 1`.'),
        doc('adj', 'The adjacency list: `adj[u]` holds the neighbours of `u`.'),
        doc('start', 'The node the search begins from, at distance `0`.'),
        kg(doc('dist', '`dist[v]` is the fewest steps from `start` to `v`. It also serves as the visited mark.'),
           'dsa.visited-set', 'dsa.bfs'),
        doc('queue', 'Nodes reached but not yet processed, nearest first. It only ever holds nodes from two neighbouring '
            'levels, $d$ and $d + 1$.'),
        doc('u', 'The node being processed, the nearest one still waiting.'),
        doc('v', 'A neighbour of `u`.'),
        kg(doc_expr(S, 'dist = [-1]', '[-1] * n', '`-1` means unreached. A node still `-1` at the end is in another component.'),
           'dsa.sentinel', 'dsa.bfs'),
        kg(doc_expr(S, 'queue = deque([start])', 'deque([start])', 'Starts with one node. **Multi-source BFS** starts with '
                 'several, all at distance `0`, for "distance to the nearest gate".'),
           'dsa.multi-source-bfs', 'dsa.bfs'),
        doc_expr(S, 'u = queue.popleft()', 'queue.popleft()', 'Takes the oldest entry in $O(1)$. Nodes leave in the order '
                 'they joined, so nearer nodes are always processed first. For one target, `if u == target: return dist[u]` '
                 'goes right after this: no need to finish the rest.'),
        kg(doc_expr(S, 'if dist[v] == -1', 'dist[v] == -1', 'True only the first time `v` is reached, and because of the '
                 'order above, that first time is along a shortest path.'),
           'dsa.bfs', 'dsa.shortest-path'),
        doc_expr(S, 'dist[v] = dist[u] + 1', 'dist[u] + 1', 'One step further than `u`. This value is final: no later '
                 'path to `v` can be shorter. To rebuild the path itself, also record `parent[v] = u` here and follow it back from the target.'),
        doc_expr(S, 'queue.append(v)', 'queue.append(v)', '`dist[v]` was set just before this, so `v` is marked as it '
                 'joins. Marking it on leaving would let other nodes queue it again.'),
        doc_block(S, 'while queue', 'queue.append(v)', 'Each node joins the queue at most once and each adjacency list '
                  'is read once, which gives $O(V + E)$ despite the nested loops.'),
        doc('bfs_path', 'Returns the nodes of a shortest path from `start` to `target`, both included, or `[]` when there is none. $O(V + E)$.'),
        doc('target', 'The node to reach.'),
        doc('parent', '`parent[v]` is the node `v` was first reached from, `-1` for none. Following parents from any reached node leads back to `start` along a shortest path.'),
        doc('seen', 'Whether each node has been reached: the visited mark, which `dist` doubled as in `bfs`.'),
        doc('path', 'The path being rebuilt, from the target backwards.'),
        doc_expr(S, 'if u == target', 'u == target', 'Tested when a node is **taken** from the queue. Testing it when the node is discovered also works and stops a little sooner; either way the path found is a shortest one.'),
        doc_expr(S, 'parent[v] = u', 'parent[v] = u', 'Set once, when `v` is first reached, together with its mark. A later way into `v` never overwrites it.'),
        doc_expr(S, 'path.append(parent[path[-1]])', 'parent[path[-1]]', 'The node before the last one collected: one step back toward the start.'),
        doc_expr(S, 'return path[::-1]', 'path[::-1]', 'The path was collected target first, so reverse it.'),
    ]


def bfs_scene(header):
    n, edges = DFS_N, DFS_EDGES
    trace, adj = bfs_trace(n, edges)
    ptrace = bfs_path_trace(n, edges, 0, BFS_TARGET)
    L = lambda t: line_of(BFS_SOURCE, t)
    LP = lambda t: line_of(BFS_SOURCE, t, 'def bfs_path')
    state = lambda i, k: f"arrayAt({tr('state')}, {i}) == {k}"
    current = f"(idx == {tr('u')} and to == {tr('v')}) or (idx == {tr('v')} and to == {tr('u')})"
    reached = f"arrayAt({tr('dist')}, idx) >= 0"
    elements = [
        {'id': 'graph', 'type': 'graph', 'label': 'graph', 'lengthExpr': str(n), 'valueExpr': 'idx',
         'positionExpr': ["dataTable('nodes', idx, 'x')", "dataTable('nodes', idx, 'y')", '0'],
         'nodeShape': 'rect', 'nodeWidth': 0.8, 'nodeHeight': 0.8, 'nodeCornerRadius': 0.4, 'valueLabel': 'inside', 'showIndices': False,
         'colorExpr': f"idx == {tr('u')} ? '{GOLD}' : ({state('idx', 1)} ? '#e67db0' : ({state('idx', 2)} ? '#77bfae' : ''))",
         'connectTo': [
             {'indexExpr': "dataTable('nodes', idx, 'adj')", 'pinned': True, 'bendExpr': '0', 'color': '#4a5868',
              'colorExpr': f"{current} ? '{GOLD}' : ''", 'highlightExpr': current},
             # The BFS tree: an arrow from each node to the nodes it reached first.
             {'indexExpr': "dataTable('trace', frame, concat('kids', idx))", 'pinned': True, 'arrow': True, 'bendExpr': '0',
              'color': '#77bfae', 'highlightExpr': 'true'}]},
        {'id': 'adj-u', 'type': 'array', 'label': 'adj[u]', 'codeSymbol': 'adj[u]', 'labelSide': 'left', 'origin': [4.6, 3.4, 0],
         'cellSize': 1.1, 'fontSize': 16, 'indexFontSize': 10, 'axisLabels': 'plane',
         'lengthExpr': f"arrayCount({tr('adjU')})", 'valueExpr': f"arrayAt({tr('adjU')}, idx)", 'highlightExpr': f"idx == {tr('vi')}",
         'connectTo': {'object': 'graph', 'indexExpr': 'value', 'pinned': True, 'arrow': True, 'color': '#8aa0b8',
                       'highlightExpr': f"idx == {tr('vi')}"},
         'markers': [{'type': 'step_marker', 'indexName': 'v', 'indexExpr': tr('vi'), 'valueExpr': tr('v'), 'visibleExpr': f"{tr('vi')} >= 0", 'color': GOLD}]},
        # The frontier, front on the left: nodes leave from the front and join at the back.
        {'id': 'queue', 'type': 'array', 'label': 'queue', 'labelSide': 'left', 'origin': [4.6, 1.6, 0], 'cellSize': 1.1,
         'fontSize': 16, 'indexFontSize': 10, 'axisLabels': 'plane', 'color': '#e67db0',
         'lengthExpr': f"arrayCount({tr('queue')})", 'valueExpr': f"arrayAt({tr('queue')}, idx)",
         'highlightExpr': f"idx == arrayCount({tr('queue')}) - 1 and {tr('line')} == {L('queue.append(v)')}",
         'connectTo': {'object': 'graph', 'indexExpr': 'value', 'pinned': True, 'arrow': True, 'color': '#e67db0'}},
        {'id': 'dist', 'type': 'array', 'label': 'dist', 'labelSide': 'left', 'origin': [-4.4, -2.2, 0], 'cellSize': 1.15,
         'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane', 'lengthExpr': str(n),
         'valueExpr': f"arrayAt({tr('dist')}, idx)", 'colorExpr': f"{reached} ? '#77bfae' : ''",
         'highlightExpr': f"idx == {tr('v')} and {tr('check')} >= 0"},
        {'id': 'order', 'type': 'array', 'label': 'order', 'labelSide': 'left', 'origin': [-4.4, -3.6, 0], 'cellSize': 1.15,
         'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane', 'color': '#b69bea',
         'lengthExpr': f"arrayCount({tr('order')})", 'valueExpr': f"arrayAt({tr('order')}, idx)",
         'highlightExpr': f"idx == arrayCount({tr('order')}) - 1 and {tr('line')} == {L('u = queue.popleft()')}"},
        label('u', f"{tr('u')} < 0 ? 'u: —' : concat('u = ', {tr('u')})", ['graph', tr('u')], L('u = queue.popleft()'), 'bfs'),
        {**label('v', f"{tr('v')} < 0 ? 'v: —' : concat('v = ', {tr('v')})", ['graph', tr('v')], L('for v in adj[u]'), 'bfs'),
         'tooltipExpr': tr('vTip')},
        {**label('check', f"{tr('check')} < 0 ? 'dist[v] == -1: —' : ({tr('check')} == 1 ? 'dist[v] == -1 → True' : 'dist[v] == -1 → False')",
                 ['dist', f"{tr('check')} >= 0 ? {tr('v')} : -1"], L('if dist[v] == -1'), 'bfs'),
         'highlightExpr': f"{tr('line')} == {L('if dist[v] == -1')}"},
    ]
    # The path step: the same graph and queue; parent replaces dist, and the path found is drawn in gold.
    pt = lambda col: f"dataTable('bfs_path', frame, '{col}')"
    on_path = f"keyIndex({pt('path')}, idx) >= 0"
    base = {e['id']: e for e in retabled(elements, {'trace': 'bfs_path'})}
    path_elements = [
        {**base['graph'], 'colorExpr': f"idx == {pt('walk')} ? '{GOLD}' : ({on_path} ? '#f0b35c' : ({base['graph']['colorExpr']}))"},
        base['adj-u'],
        {**base['queue'], 'highlightExpr': f"idx == arrayCount({pt('queue')}) - 1 and {pt('line')} == {LP('parent[v] = u')}"},
        {'id': 'parent', 'type': 'array', 'label': 'parent', 'codeSymbol': 'parent', 'labelSide': 'left', 'origin': [-4.4, -2.2, 0], 'cellSize': 1.15,
         'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane', 'lengthExpr': str(n),
         'valueExpr': f"arrayAt({pt('parent')}, idx)", 'colorExpr': f"arrayAt({pt('parent')}, idx) >= 0 ? '#77bfae' : ''",
         'highlightExpr': f"(idx == {pt('v')} and {pt('line')} == {LP('parent[v] = u')}) or (arrayCount({pt('path')}) > 1 and {pt('walk')} >= 0 and idx == arrayAt({pt('path')}, arrayCount({pt('path')}) - 2))"},
        {'id': 'path', 'type': 'array', 'label': 'path', 'codeSymbol': 'path', 'labelSide': 'left', 'origin': [-4.4, -3.6, 0], 'cellSize': 1.15,
         'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane', 'color': '#f0b35c',
         'lengthExpr': f"arrayCount({pt('path')})", 'valueExpr': f"arrayAt({pt('path')}, idx)",
         'highlightExpr': f"{pt('walk')} >= 0 and idx == arrayCount({pt('path')}) - 1"},
        label('u', f"{pt('u')} < 0 ? 'u: —' : concat('u = ', {pt('u')})", ['graph', pt('u')], LP('u = queue.popleft()'), 'bfs'),
        {**label('v', f"{pt('v')} < 0 ? 'v: —' : concat('v = ', {pt('v')})", ['graph', pt('v')], LP('for v in adj[u]'), 'bfs'),
         'tooltipExpr': pt('vTip')},
        {**label('target', f"{pt('found')} == 1 ? 'target = {BFS_TARGET}: reached' : 'target = {BFS_TARGET}'", ['graph', str(BFS_TARGET)], LP('if u == target'), 'bfs'),
         'highlightExpr': f"{pt('line')} == {LP('if u == target')}"},
    ]
    # The iterative deepening step: the same graph; the route being tried pink with arrows, this round's nodes teal.
    itrace = iddfs_trace(n, edges, 0, BFS_TARGET)
    it = lambda col: f"dataTable('bfs_iddfs', frame, '{col}')"
    LI = lambda t: line_of(IDDFS_SOURCE, t)
    base = {e['id']: e for e in retabled(elements, {'trace': 'bfs_iddfs'})}
    i_current = f"(idx == {it('u')} and to == {it('v')}) or (idx == {it('v')} and to == {it('u')})"
    iddfs_elements = [
        {**base['graph'],
         'colorExpr': f"idx == {it('u')} ? '{GOLD}' : (keyIndex({it('path')}, idx) >= 0 ? '#e67db0' : (arrayAt({it('reached')}, idx) == 1 ? '#77bfae' : (idx == {BFS_TARGET} ? '#b69bea' : '')))",
         'connectTo': [
             {'indexExpr': "dataTable('nodes', idx, 'adj')", 'pinned': True, 'bendExpr': '0', 'color': '#4a5868',
              'colorExpr': f"{i_current} ? '{GOLD}' : ''", 'highlightExpr': i_current},
             {'indexExpr': f"arrayAt({it('nxt')}, idx)", 'pinned': True, 'arrow': True, 'bendExpr': '0', 'color': '#e67db0',
              'highlightExpr': 'true'}]},
        base['adj-u'],
        {'id': 'path', 'type': 'stack', 'arrayLayout': 'horizontal', 'label': 'path', 'codeSymbol': 'path', 'origin': [-4.4, -2.2, 0], 'cellSize': 1.15,
         'showTop': False, 'containerColor': '#e67db0', 'fontSize': 15, 'axisLabels': 'plane', 'color': '#e67db0',
         'lengthExpr': f"arrayCount({it('path')})", 'valueExpr': f"arrayAt({it('path')}, idx)",
         'highlightExpr': f"idx == arrayCount({it('path')}) - 1"},
        {'id': 'rounds', 'type': 'array', 'label': 'rounds', 'labelSide': 'left', 'itemType': 'text', 'origin': [-3.2, -3.7, 0],
         'cellSize': 2.9, 'cellHeight': 1.0, 'fontSize': 13, 'indexFontSize': 10, 'axisLabels': 'plane', 'color': '#b69bea',
         'lengthExpr': f"arrayCount({it('rounds')})", 'valueExpr': f"arrayAt({it('rounds')}, idx)"},
        {**label('limit', f"{it('limit')} < 0 ? 'limit: —' : concat('round: limit = ', {it('limit')}, {it('left')} >= 0 ? concat(', left = ', {it('left')}) : '')",
                 None, LI('for limit in range'), 'iddfs'), 'position': [4.6, -0.2, 0]},
        {**label('visits', f"concat('dls calls: ', {it('visits')})", None, LI('def dls('), 'iddfs'), 'position': [4.6, -1.0, 0]},
        label('u', f"{it('u')} < 0 ? 'u: —' : concat('u = ', {it('u')})", ['graph', it('u')], LI('def dls('), 'iddfs'),
        {**label('v', f"{it('v')} < 0 ? 'v: —' : concat('v = ', {it('v')})", ['graph', it('v')], LI('for v in adj[u]'), 'iddfs'),
         'tooltipExpr': it('vTip')},
    ]
    return run_scene('bfs', 'Level by level (breadth-first search)', header, """**Signal:** shortest path in steps on an unweighted graph, "minimum moves", nearest X, or anything level by level.

BFS explores in rings: first every node one step from the start, then every node two steps away, and so on. A **queue** makes that happen: nodes leave from the front in the order they joined at the back, so nearer nodes are always processed first.

**Mark a node when it joins the queue, not when it leaves.** Here `dist` is the mark: `-1` means unreached. Setting `dist[v]` at the moment `v` is queued stops another node from queueing it again, and the first time BFS reaches a node is along a **shortest** path, so its distance is final then.

This is the DFS scene's graph, from the same start. DFS went 0, 1, 3, 2, 5, 4, deep before wide; BFS goes 0, 1, 2, 3, 5, 4, near before far. DFS reached node 2 after three steps; BFS gives `dist[2] = 1`. Watch node 2 look at node 3 while 3 is **still in the queue**: that is the moment the marking rule matters. Nodes 6 and 7 are in another piece, so they keep `-1`: unreachable. Gold is the node being processed, pink nodes wait in the queue, teal nodes are done; the arrows are the **BFS tree**, and following them from 0 gives a shortest path to every node.

**Variants interviews ask for:**

- **One target:** return `dist[u]` as soon as the target is taken from the queue (Word Ladder, Shortest Path in Binary Matrix).
- **The path itself** (second step, `bfs_path`): record `parent[v] = u` when v is queued, then follow parents back from the target and reverse. It also stops as soon as the target is taken from the queue.
- **Level by level:** `for _ in range(len(queue))` processes exactly one level per pass, for "minimum number of moves" counted in rounds (the Count degrees scene peels leaves this way).
- **Multi-source BFS** starts with several nodes in the queue at distance 0, for "distance to the nearest gate" or "rotting oranges".
- **Iterative deepening DFS** (third step, `iddfs`) gets the same fewest-edges answer without the queue: depth-first searches limited to 0, 1, 2, … edges, until one reaches the target. It holds only the current route, O(d) memory against BFS's whole frontier, at the price of redoing the shallow levels each round. Rare in interviews; it is how huge or implicit graphs (game trees, puzzles) are searched.

**Cost:** O(V + E) time, O(V) space for the queue and `dist`.

**Practice:** Word Ladder, Rotting Oranges, Shortest Path in Binary Matrix, Open the Lock.""",
        'Explain why a queue gives shortest paths in steps, and why a node is marked when queued. Ask the learner to predict the queue after each node is processed, and each new dist value. In the path step, explain how a parent per node is enough to rebuild a shortest path, why it is read backwards, and why the search can stop when the target is taken. In the iterative deepening step, explain how depth-limited DFS rounds find the same fewest edges with only the route in memory, ask the learner to predict which nodes each round reaches, and why the repeated shallow rounds cost little.',
        'bfs.py', BFS_SOURCE, trace, elements, annotations=bfs_annotations(),
        data={'nodes': [{'x': x, 'y': y, 'adj': a} for (x, y), a in zip(DFS_POS, adj)]},
        first={'title': 'Distances, level by level', 'description': 'A queue hands nodes out in order of distance.'},
        more=[{'id': 'path', 'title': 'Rebuild the path', 'description': f'Record each node\'s parent, stop at the target ({BFS_TARGET}), and walk back.',
               'table': 'bfs_path', 'trace': ptrace, 'elements': path_elements, 'names': {'target': str(BFS_TARGET)}},
              {'id': 'iddfs', 'title': 'The same answer with DFS (iterative deepening)', 'description': f'Depth-first rounds limited to 0, 1, 2 edges, until one reaches {BFS_TARGET}.',
               'table': 'bfs_iddfs', 'trace': itrace, 'elements': iddfs_elements, 'call_entry': line_of(IDDFS_SOURCE, 'def dls('),
               'code': {'id': 'iddfs', 'path': 'graphs/iddfs.py', 'source': IDDFS_SOURCE, 'sections': iddfs_sections(), 'annotations': iddfs_annotations()},
               'names': {'target': str(BFS_TARGET)}}])


# ── 4. Count degrees: read the counts (the town judge), then peel by degree (a tree's centre) ──
DEGREES_SOURCE = """from collections import deque

def find_judge(n, trust):
    indeg = [0] * n
    outdeg = [0] * n
    for a, b in trust:
        outdeg[a] += 1
        indeg[b] += 1
    for p in range(n):
        if indeg[p] == n - 1 and outdeg[p] == 0:
            return p
    return -1

def tree_centers(n, edges):
    if n == 1:
        return [0]  # a single node has no leaf to peel
    adj = [[] for _ in range(n)]
    degree = [0] * n
    for u, v in edges:
        adj[u].append(v)
        adj[v].append(u)
        degree[u] += 1
        degree[v] += 1
    leaves = deque(i for i in range(n) if degree[i] == 1)
    remaining = n
    while remaining > 2:
        for _ in range(len(leaves)):
            leaf = leaves.popleft()
            remaining -= 1
            for nb in adj[leaf]:
                degree[nb] -= 1
                if degree[nb] == 1:
                    leaves.append(nb)
    return list(leaves)"""
JUDGE_N, JUDGE_TRUST = 4, [(0, 2), (1, 2), (3, 2), (0, 1)]
JUDGE_POS = [(-5.6, 3.4), (-5.6, 0.6), (-3.2, 2.0), (-0.8, 3.4)]
TREE_N, TREE_EDGES = 7, [(0, 3), (1, 3), (2, 3), (3, 4), (4, 5), (5, 6)]
# The same tree without node 6: its longest path has an odd number of edges, so two centres are left.
TREE2_N, TREE2_EDGES = 6, TREE_EDGES[:-1]
# Everyone trusts 2, but 2 trusts 3: in-degree alone would name 2 the judge.
JUDGE2_TRUST = [(0, 2), (1, 2), (3, 2), (2, 3)]
TREE_POS = [(-5.0, 2.7), (-5.4, 1.2), (-5.0, -0.3), (-3.5, 1.2), (-2.0, 1.2), (-0.5, 1.2), (1.0, 1.2)]


def judge_trace(n, trust):
    """Per frame: k, the trust pair being counted (−1 none), a and b its ends; indeg and outdeg; counted (the trust
    edges counted into an indegree so far); p, the person
    being checked (−1 none); ok, that check (−1 none, 0 no, 1 yes); result ('—' before the end)."""
    L = lambda t: line_of(DEGREES_SOURCE, t, 'def find_judge')
    st = {'k': -1, 'a': -1, 'b': -1, 'indeg': [0] * n, 'outdeg': [0] * n, 'counted': [], 'p': -1, 'ok': -1, 'result': '—'}
    trace, emit = recorder(st)
    emit(L('indeg = [0] * n'), f'{n} people. indeg counts how many trust each person; it starts at 0.')
    emit(L('outdeg = [0] * n'), 'outdeg counts how many each person trusts.')
    for k, (a, b) in enumerate(trust):
        st.update(k=k, a=a, b=b)
        emit(L('for a, b in trust'), f'{a} trusts {b}: an edge {a} → {b}.')
        st['outdeg'] = [x + 1 if i == a else x for i, x in enumerate(st['outdeg'])]
        emit(L('outdeg[a] += 1'), f'outdeg[{a}] = {st["outdeg"][a]}: {a} trusts {st["outdeg"][a]} {"person" if st["outdeg"][a] == 1 else "people"}.')
        st['indeg'] = [x + 1 if i == b else x for i, x in enumerate(st['indeg'])]
        st['counted'] = st['counted'] + [[a, b]]
        emit(L('indeg[b] += 1'), f'indeg[{b}] = {st["indeg"][b]}: {st["indeg"][b]} {"person trusts" if st["indeg"][b] == 1 else "people trust"} {b}.')
    st.update(k=-1, a=-1, b=-1)
    for p in range(n):
        st.update(p=p, ok=-1)
        emit(L('for p in range(n)'), f'Check {p}: the judge is trusted by everyone else ({n - 1}) and trusts no one.')
        ok = st['indeg'][p] == n - 1 and st['outdeg'][p] == 0
        st['ok'] = 1 if ok else 0
        trusted = st['indeg'][p] == n - 1
        emit(L('if indeg[p] == n - 1'), f'indeg[{p}] = {st["indeg"][p]}, outdeg[{p}] = {st["outdeg"][p]}: ' + ('both fit.' if ok else
             (f'everyone else trusts {p}, but {p} trusts someone too. Not the judge: the in-degree alone would have got this wrong.' if trusted
              else f'not everyone trusts {p}. Not the judge.')))
        if ok:
            st['result'] = str(p)
            emit(L('return p'), f'{p} is the judge, found from the counts alone: one pass over the edges and one over the people, O(V + E).')
            return trace
    st.update(p=-1, ok=-1, result='-1')
    emit(L('return -1'), 'No one fits: there is no judge.')
    return trace


def centers_trace(n, edges):
    """Every line the code runs. Per frame: degree; leaves (the queue); k, u and v, the edge being counted (−1
    none); i and ci, the node the leaves line checks and its `degree[i] == 1` (−1 none, 0 no, 1 yes); leaf, the leaf
    being removed (−1 none); nb and ni, its neighbour and that neighbour's place in adj[leaf] (−1 none); cnb, the
    last `degree[nb] == 1` (−1 none); counted (the edges counted into both ends' degrees so far); removed (0/1 per node) and round (the peeling round each removed node left
    in, −1 not yet); remaining; rnd, the round now (0 before the loop); adjLeaf, adj[leaf]; result."""
    L = lambda t: line_of(DEGREES_SOURCE, t, 'def tree_centers')
    adj = adjacency(n, edges)
    st = {'degree': [0] * n, 'leaves': [], 'k': -1, 'u': -1, 'v': -1, 'i': -1, 'ci': -1, 'leaf': -1, 'nb': -1, 'ni': -1,
          'cnb': -1, 'removed': [0] * n, 'round': [-1] * n, 'remaining': n, 'rnd': 0, 'adjLeaf': [], 'result': '—',
          'adjU': [], 'adjV': [], 'counted': []}
    trace, emit = recorder(st)
    built = [[] for _ in range(n)]   # adj as the counting loop fills it; adjU / adjV show adj[u] / adj[v]
    bump = lambda node, by, base=None: [d + by if j == node else d for j, d in enumerate(base or st['degree'])]
    emit(L('if n == 1'), f'{n} nodes. A single node would be its own centre, with no leaf to peel: that case returns at once.')
    emit(L('adj = [[] for _ in range(n)]'), f'{n} empty neighbour lists.')
    emit(L('degree = [0] * n'), 'Every degree starts at 0.')
    # Building the lists is the first scene's subject: here each edge is one frame, its four lines done.
    for k, (u, v) in enumerate(edges):
        built[u].append(v); built[v].append(u)
        st['degree'] = bump(v, 1, bump(u, 1))
        st['counted'] = st['counted'] + [[u, v]]
        st.update(k=k, u=u, v=v, adjU=list(built[u]), adjV=list(built[v]))
        emit(L('degree[v] += 1'), f'Edge {u}–{v}: each joins the other\'s neighbour list, and both degrees go up: '
             f'degree[{u}] = {st["degree"][u]}, degree[{v}] = {st["degree"][v]}.')
    st.update(k=-1, u=-1, v=-1, adjU=[], adjV=[])
    for i in range(n):
        leaf_now = st['degree'][i] == 1
        st.update(i=i, ci=1 if leaf_now else 0)
        if leaf_now: st['leaves'] = st['leaves'] + [i]
        emit(L('leaves = deque'), f'degree[{i}] = {st["degree"][i]}: ' + ('a leaf, queued.' if leaf_now else 'not a leaf.'))
    st.update(i=-1, ci=-1)
    emit(L('remaining = n'), f'The leaves {st["leaves"]} can never be a centre: a tree is tallest from them. {n} nodes remain.')
    while True:
        more = st['remaining'] > 2
        emit(L('while remaining > 2'), f'{st["remaining"]} remain, more than 2: peel round {st["rnd"] + 1} removes every current leaf.' if more
             else f'{st["remaining"]} remain: stop.')
        if not more: break
        st['rnd'] += 1
        for _ in range(len(st['leaves'])):
            leaf = st['leaves'][0]; st['leaves'] = st['leaves'][1:]
            st['removed'] = [1 if j == leaf else x for j, x in enumerate(st['removed'])]
            st['round'] = [st['rnd'] if j == leaf else x for j, x in enumerate(st['round'])]
            st.update(leaf=leaf, nb=-1, ni=-1, cnb=-1, adjLeaf=adj[leaf])
            emit(L('leaf = leaves.popleft()'), f'Peel leaf {leaf}.')
            st['remaining'] -= 1
            emit(L('remaining -= 1'), f'{st["remaining"]} remain.')
            # Every neighbour, as the code does: one already peeled drops to 0 and never becomes a leaf again.
            for ni, nb in enumerate(adj[leaf]):
                st.update(nb=nb, ni=ni, cnb=-1)
                if st['removed'][nb]:
                    # A neighbour peeled earlier changes nothing: its three lines are one frame.
                    st['degree'] = bump(nb, -1)
                    st['cnb'] = 0
                    emit(L('degree[nb] -= 1'), f'Neighbour {nb} was peeled already: its count drops to {st["degree"][nb]}, never back to 1, so it stays out.')
                    continue
                emit(L('for nb in adj[leaf]'), f'Neighbour {ni + 1} of {len(adj[leaf])} of {leaf}: {nb}.')
                st['degree'] = bump(nb, -1)
                emit(L('degree[nb] -= 1'), f'{nb} loses an edge: degree[{nb}] = {st["degree"][nb]}.' if not st['removed'][nb]
                     else f'{nb} was peeled already: its count drops to {st["degree"][nb]}, and it stays out.')
                st['cnb'] = 1 if st['degree'][nb] == 1 else 0
                emit(L('if degree[nb] == 1'), f'degree[{nb}] is 1: {nb} has just become a leaf.' if st['cnb'] else f'degree[{nb}] is {st["degree"][nb]}: not a leaf.')
                if st['cnb']:
                    st['leaves'] = st['leaves'] + [nb]
                    emit(L('leaves.append(nb)'), f'{nb} waits for the next round. leaves = {st["leaves"]}.')
        st.update(leaf=-1, nb=-1, ni=-1, cnb=-1, adjLeaf=[])
    st['result'] = str(st['leaves'])
    emit(L('return list(leaves)'), (f'{st["leaves"]} is the centre: rooting the tree there gives the smallest height.' if len(st['leaves']) == 1 else
         f'{st["leaves"]}: two centres. The longest path has an odd number of edges, so its middle is an edge, and either end of it gives the smallest height.')
         + ' Each node and edge is handled once: O(V).')
    return trace, adj


def degrees_annotations():
    """The Code panel's hover docs for the degrees scene: the town judge, then the tree centres."""
    S = DEGREES_SOURCE
    judge = ('def find_judge', 'return -1')
    tree = ('def tree_centers', 'return list(leaves)')
    return [
        doc('deque', 'A double-ended queue: adding and removing at either end are $O(1)$.'),
        # The town judge
        doc('find_judge', 'Returns the one person everyone trusts and who trusts nobody, or `-1`. $O(V + E)$ time, $O(V)$ space.'),
        doc('n', 'How many people there are, numbered `0` to `n - 1`. LeetCode numbers them `1` to `n`: size the arrays '
                 '`n + 1` and scan `1` to `n`, or an index is out of range.', *judge, S),
        doc('trust', 'The directed edges: a pair `(a, b)` means `a` trusts `b`. Pairs are assumed distinct, or the counts would be too high.'),
        kg(doc('indeg', '`indeg[p]` is the **in-degree** of `p`: how many people trust them.'),
           'dsa.in-degree', 'dsa.degree'),
        doc('outdeg', '`outdeg[p]` is the **out-degree** of `p`: how many people they trust.'),
        doc('a', 'The person giving trust: the edge leaves `a`.'),
        doc('b', 'The person receiving trust: the edge enters `b`.'),
        doc('p', 'The person being checked.'),
        doc_block(S, 'outdeg[a] += 1', 'indeg[b] += 1', 'Each edge adds one to both counts, so the two arrays each sum '
                  'to $E$. The edge itself is never stored: the counts are all this problem needs.'),
        kg(doc_expr(S, 'if indeg[p] == n - 1', 'indeg[p] == n - 1 and outdeg[p] == 0', 'Trusted by all $n - 1$ others, '
                 'trusting nobody. Both halves are needed: someone everyone trusts who trusts back is not a judge. At most one '
                 'person can pass: a second judge would have to be trusted by the first, who trusts nobody. One array is '
                 'enough: `score[b] += 1; score[a] -= 1`, and the judge is whoever scores $n - 1$.'),
           'dsa.town-judge', 'dsa.in-degree'),
        # The tree centres
        kg(doc('tree_centers', 'Returns the centre of a tree, the one or two nodes with the shortest distance to their '
            'farthest node, by peeling leaves round by round. $O(V)$ time and space, since a tree has $V - 1$ edges.'),
           'dsa.degree-peeling', 'dsa.degree'),
        doc('n', 'How many nodes the tree has, numbered `0` to `n - 1`.', *tree, S),
        doc('edges', 'The tree\'s edges, as undirected pairs `(u, v)`.'),
        doc('adj', 'The adjacency list: `adj[u]` holds the neighbours of `u`.'),
        doc('degree', '`degree[u]` counts the neighbours of `u` still in the tree. It falls as leaves are peeled.'),
        doc('u', 'One end of the current edge.'),
        doc('v', 'The other end of the current edge.'),
        doc('leaves', 'The nodes to peel, the current round at the front and the next round joining at the back.'),
        doc('i', 'A node being tested for being a leaf.'),
        doc('remaining', 'How many nodes are still in the tree.'),
        doc('leaf', 'The node being peeled now.'),
        doc('nb', 'A neighbour of `leaf`.'),
        doc_expr(S, 'leaves = deque', 'i for i in range(n) if degree[i] == 1', 'A generator expression: it hands the '
                 'nodes of degree 1 to `deque` one at a time. As the only argument, it needs no brackets of its own.'),
        doc_expr(S, 'while remaining > 2', 'remaining > 2', 'A tree has one centre or two. Three or more nodes left '
                 'always include a leaf that is not a centre, so peeling goes on.'),
        doc_expr(S, 'for _ in range(len(leaves))', 'range(len(leaves))', 'Counted once, before the round starts, so '
                 'this peels only the current leaves. Those that join during the round wait for the next one. Peeling '
                 'in whole rounds keeps every side shrinking at the same rate.'),
        doc_expr(S, 'degree[nb] -= 1', 'degree[nb] -= 1', 'The leaf is gone, so `nb` has one neighbour fewer. A neighbour '
                 'peeled earlier just drops below 1, and the check below ignores it.'),
        kg(doc_expr(S, 'if degree[nb] == 1', 'degree[nb] == 1', 'Exactly one neighbour left: `nb` has just become a leaf. '
                 'Its count passes 1 only once, so it joins the queue only once.'),
           'dsa.degree-peeling'),
        doc_expr(S, 'return list(leaves)', 'list(leaves)', 'The one or two nodes left: one when the longest path has an '
                 'even number of edges, two when it is odd.'),
        doc_block(S, 'if n == 1', 'return [0]', 'A one-node tree has no node of degree 1, so the queue would start empty '
                  'and the function would return `[]`. Its only node is its centre. This is the test Minimum Height Trees '
                  'is best known for failing.'),
    ]


def degrees_scene(header):
    jt, (ct, tadj) = judge_trace(JUDGE_N, JUDGE_TRUST), centers_trace(TREE_N, TREE_EDGES)
    jt2, (ct2, tadj2) = judge_trace(JUDGE_N, JUDGE2_TRUST), centers_trace(TREE2_N, TREE2_EDGES)
    outs2 = [[b for a, b in JUDGE2_TRUST if a == i] for i in range(JUDGE_N)]
    LJ = lambda t: line_of(DEGREES_SOURCE, t, 'def find_judge')
    LC = lambda t: line_of(DEGREES_SOURCE, t, 'def tree_centers')
    n = JUDGE_N
    outs = [[b for a, b in JUDGE_TRUST if a == i] for i in range(n)]
    cur = f"idx == {tr('a')} and to == {tr('b')}"
    judge_elements = [
        # Who trusts whom: an arrow a → b per trust pair; the pair being counted lit.
        {'id': 'people', 'type': 'graph', 'label': 'trust', 'lengthExpr': str(n), 'valueExpr': 'idx',
         'positionExpr': ["dataTable('people', idx, 'x')", "dataTable('people', idx, 'y')", '0'],
         'nodeShape': 'rect', 'nodeWidth': 0.8, 'nodeHeight': 0.8, 'nodeCornerRadius': 0.4, 'valueLabel': 'inside', 'showIndices': False,
         'colorExpr': f"idx == {tr('p')} ? ({tr('ok')} == 1 ? '#77bfae' : '{GOLD}') : (idx == {tr('a')} or idx == {tr('b')} ? '{GOLD}' : '')",
         'connectTo': {'indexExpr': "dataTable('people', idx, 'out')", 'pinned': True, 'arrow': True, 'bendExpr': '0', 'color': '#7f93aa',
                       'colorExpr': f"{cur} ? '{GOLD}' : ''", 'highlightExpr': cur,
                       # A counted trust edge is thick and carries its target's indegree so far.
                       'widthExpr': f"keyIndex({tr('counted')}, [idx, to]) >= 0 ? 2.6 : 1.2",
                       'labelExpr': f"keyIndex({tr('counted')}, [idx, to]) >= 0 ? concat(arrayAt({tr('indeg')}, to)) : ''"}},
        {'id': 'trust', 'type': 'array', 'label': 'trust', 'labelSide': 'left', 'itemType': 'text', 'origin': [2.6, 3.4, 0], 'cellSize': 1.35,
         'values': [f'({a}, {b})' for a, b in JUDGE_TRUST], 'fontSize': 16, 'indexFontSize': 10, 'axisLabels': 'plane',
         'highlightExpr': f"idx == {tr('k')}"},
        {'id': 'indeg', 'type': 'array', 'label': 'indeg', 'labelSide': 'left', 'origin': [-3.2, -1.6, 0], 'cellSize': 1.2,
         'fontSize': 16, 'indexFontSize': 10, 'axisLabels': 'plane', 'lengthExpr': str(n), 'valueExpr': f"arrayAt({tr('indeg')}, idx)",
         'highlightExpr': f"(idx == {tr('b')} and {tr('line')} == {LJ('indeg[b] += 1')}) or idx == {tr('p')}",
         'markers': [{'type': 'step_marker', 'indexName': 'p', 'indexExpr': tr('p'), 'visibleExpr': f"{tr('p')} >= 0", 'color': GOLD}]},
        {'id': 'outdeg', 'type': 'array', 'label': 'outdeg', 'labelSide': 'left', 'origin': [-3.2, -3.2, 0], 'cellSize': 1.2,
         'fontSize': 16, 'indexFontSize': 10, 'axisLabels': 'plane', 'lengthExpr': str(n), 'valueExpr': f"arrayAt({tr('outdeg')}, idx)",
         'highlightExpr': f"(idx == {tr('a')} and {tr('line')} == {LJ('outdeg[a] += 1')}) or idx == {tr('p')}"},
        label('a', f"{tr('a')} < 0 ? 'a: —' : concat('a = ', {tr('a')})", ['people', tr('a')], LJ('for a, b in trust'), 'degrees'),
        label('b', f"{tr('b')} < 0 ? 'b: —' : concat('b = ', {tr('b')})", ['people', tr('b')], LJ('for a, b in trust'), 'degrees'),
        # The counts the code reads and writes, each wired to its cell.
        *[label(f'{arr}-{v}', f"{tr(v)} < 0 ? '{arr}[{v}]: —' : concat('{arr}[{v}] = ', arrayAt({tr(arr)}, {tr(v)}))", [arr, tr(v)], LJ(line), 'degrees')
          for arr, v, line in [('outdeg', 'a', 'outdeg[a] += 1'), ('indeg', 'b', 'indeg[b] += 1'),
                               ('indeg', 'p', 'if indeg[p] == n - 1'), ('outdeg', 'p', 'if indeg[p] == n - 1')]],
        {**label('cond', f"{tr('ok')} < 0 ? 'indeg[p] == n - 1 and outdeg[p] == 0: —' : ({tr('ok')} == 1 ? 'indeg[p] == n - 1 and outdeg[p] == 0 → True' : 'indeg[p] == n - 1 and outdeg[p] == 0 → False')",
                 ['people', tr('p')], LJ('if indeg[p] == n - 1'), 'degrees'), 'highlightExpr': f"{tr('line')} == {LJ('if indeg[p] == n - 1')}"},
    ]
    c = lambda col: f"dataTable('deg_peel', frame, '{col}')"
    removed = f"arrayAt({c('removed')}, idx) == 1"
    pair = lambda a, b: f"((idx == {c(a)} and to == {c(b)}) or (idx == {c(b)} and to == {c(a)}))"
    edge_now = f"{pair('u', 'v')} or ({c('nb')} >= 0 and {pair('leaf', 'nb')})"
    tree_live = (f"(keyIndex({c('counted')}, [idx, to]) >= 0 or keyIndex({c('counted')}, [to, idx]) >= 0)"
                 f" and arrayAt({c('removed')}, idx) == 0 and arrayAt({c('removed')}, to) == 0")
    tn = TREE_N
    center_elements = [
        # The tree: removed nodes dim by the round they left in; the leaf being peeled gold, queued leaves pink.
        {'id': 'tree', 'type': 'graph', 'label': 'tree', 'lengthExpr': str(tn), 'valueExpr': 'idx',
         'positionExpr': ["dataTable('treeNodes', idx, 'x')", "dataTable('treeNodes', idx, 'y')", '0'],
         'nodeShape': 'rect', 'nodeWidth': 0.8, 'nodeHeight': 0.8, 'nodeCornerRadius': 0.4, 'valueLabel': 'inside', 'showIndices': False,
         'colorExpr': f"idx == {c('leaf')} ? '{GOLD}' : ({removed} ? '#3b4654' : (keyIndex({c('leaves')}, idx) >= 0 ? '#e67db0' : (idx == {c('nb')} ? '#9dbde3' : '')))",
         # The edge being counted (u–v), or the one a peeled leaf drops (leaf–nb), lit; peeled edges dim.
         'connectTo': {'indexExpr': "dataTable('treeNodes', idx, 'adj')", 'pinned': True, 'bendExpr': '0', 'color': '#7f93aa',
                       'colorExpr': f"{edge_now} ? '{GOLD}' : ({removed} or arrayAt({c('removed')}, to) == 1 ? '#2c3540' : '')",
                       'highlightExpr': edge_now,
                       # A counted edge still in the tree is thick; once (from its smaller end) it carries both ends'
                       # degrees, so a leaf's edge reads 1 at one end.
                       'widthExpr': f"({tree_live}) ? 2.6 : 1.2",
                       'labelExpr': f"({tree_live}) and idx < to ? concat(arrayAt({c('degree')}, idx), ' · ', arrayAt({c('degree')}, to)) : ''"}},
        # While counting: adj[u] and adj[v] as they fill, the neighbour just appended lit.
        *[{'id': f'adj-{w}', 'type': 'array', 'label': f'adj[{w}]', 'codeSymbol': f'adj[{w}]', 'labelSide': 'left',
           'origin': [6.6, y, 0], 'cellSize': 1.15, 'fontSize': 16, 'indexFontSize': 10, 'axisLabels': 'plane',
           'visibleExpr': f"{c('u')} >= 0", 'lengthExpr': f"arrayCount({c(col)})", 'valueExpr': f"arrayAt({c(col)}, idx)",
           'highlightExpr': f"idx == arrayCount({c(col)}) - 1 and {c('line')} == {LC(line)}",
           'connectTo': {'object': 'tree', 'indexExpr': 'value', 'pinned': True, 'arrow': True, 'color': '#8aa0b8'}}
          for w, col, y, line in [('u', 'adjU', 1.8, 'adj[u].append(v)'), ('v', 'adjV', 0.6, 'adj[v].append(u)')]],
        # The leaf's neighbours, nb's cell lit as it walks along them, each linked to its node (no marker: the title
        # sits above the row, and nb is the lit cell's own value).
        # Alone on the tree's right while peeling, so its long title goes above the row, clear of the tree.
        {'id': 'adj-leaf', 'visibleExpr': f"{c('leaf')} >= 0", 'type': 'array', 'label': 'adj[leaf]', 'codeSymbol': 'adj[leaf]', 'labelSide': 'top', 'origin': [4.0, 1.2, 0],
         'cellSize': 1.15, 'fontSize': 16, 'indexFontSize': 10, 'axisLabels': 'plane',
         'lengthExpr': f"arrayCount({c('adjLeaf')})", 'valueExpr': f"arrayAt({c('adjLeaf')}, idx)", 'highlightExpr': f"idx == {c('ni')}",
         'connectTo': {'object': 'tree', 'indexExpr': 'value', 'pinned': True, 'arrow': True, 'color': '#8aa0b8',
                       'highlightExpr': f"idx == {c('ni')}"}},
        {'id': 'tree-edges', 'type': 'array', 'label': 'edges', 'labelSide': 'left', 'itemType': 'text', 'origin': [-3.4, 4.3, 0],
         'cellSize': 1.3, 'values': [f'({u}, {v})' for u, v in TREE_EDGES], 'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane',
         'highlightExpr': f"idx == {c('k')}"},
        {'id': 'degree', 'type': 'array', 'label': 'degree', 'labelSide': 'left', 'origin': [-3.4, -2.6, 0], 'cellSize': 1.05,
         'fontSize': 16, 'indexFontSize': 10, 'axisLabels': 'plane', 'lengthExpr': str(tn), 'valueExpr': f"arrayAt({c('degree')}, idx)",
         'colorExpr': f"{removed} ? '#3b4654' : ''",
         'highlightExpr': f"idx == {c('nb')} or (idx == {c('leaf')} and {c('nb')} < 0) or idx == {c('i')} or idx == {c('u')} or idx == {c('v')}"},
        {'id': 'leaves', 'type': 'array', 'label': 'leaves', 'labelSide': 'left', 'origin': [-3.4, -3.8, 0], 'cellSize': 1.05,
         'fontSize': 16, 'indexFontSize': 10, 'axisLabels': 'plane', 'color': '#e67db0',
         'lengthExpr': f"arrayCount({c('leaves')})", 'valueExpr': f"arrayAt({c('leaves')}, idx)",
         'connectTo': {'object': 'tree', 'indexExpr': 'value', 'pinned': True, 'arrow': True, 'color': '#e67db0'}},
        label('uv', f"{c('u')} < 0 ? '(u, v): —' : concat('(u, v) = (', {c('u')}, ', ', {c('v')}, ')')", ['tree-edges', c('k')], LC('for u, v in edges'), 'degrees'),
        label('degree-u', f"{c('u')} < 0 ? 'degree[u]: —' : concat('degree[u] = ', arrayAt({c('degree')}, {c('u')}))", ['degree', c('u')], LC('degree[u] += 1'), 'degrees'),
        label('degree-v', f"{c('v')} < 0 ? 'degree[v]: —' : concat('degree[v] = ', arrayAt({c('degree')}, {c('v')}))", ['degree', c('v')], LC('degree[v] += 1'), 'degrees'),
        label('i', f"{c('i')} < 0 ? 'i: —' : concat('i = ', {c('i')})", ['tree', c('i')], LC('leaves = deque'), 'degrees'),
        {**label('ci', f"{c('ci')} < 0 ? 'degree[i] == 1: —' : ({c('ci')} == 1 ? 'degree[i] == 1 → True' : 'degree[i] == 1 → False')",
                 ['degree', c('i')], LC('leaves = deque'), 'degrees'), 'highlightExpr': f"{c('ci')} >= 0"},
        label('leaf', f"{c('leaf')} < 0 ? 'leaf: —' : concat('leaf = ', {c('leaf')})", ['tree', c('leaf')], LC('leaf = leaves.popleft()'), 'degrees'),
        label('nb', f"{c('nb')} < 0 ? 'nb: —' : concat('nb = ', {c('nb')})", ['tree', c('nb')], LC('for nb in adj[leaf]'), 'degrees'),
        label('degree-nb', f"{c('nb')} < 0 ? 'degree[nb]: —' : concat('degree[nb] = ', arrayAt({c('degree')}, {c('nb')}))",
              ['degree', c('nb')], LC('degree[nb] -= 1'), 'degrees'),
        {**label('cnb', f"{c('cnb')} < 0 ? 'degree[nb] == 1: —' : ({c('cnb')} == 1 ? 'degree[nb] == 1 → True' : 'degree[nb] == 1 → False')",
                 ['degree', f"{c('cnb')} >= 0 ? {c('nb')} : -1"], LC('if degree[nb] == 1'), 'degrees'), 'highlightExpr': f"{c('line')} == {LC('if degree[nb] == 1')}"},
        label('remaining', f"concat('remaining = ', {c('remaining')})", None, LC('remaining = n'), 'degrees'),
        label('round', f"{c('rnd')} < 1 ? 'round: —' : concat('round = ', {c('rnd')})", None, LC('while remaining > 2'), 'degrees'),
    ]
    return run_scene('degrees', 'Count degrees (in, out, and peeling)', header, """**Signal:** a node defined by how many edges touch it ("trusted by everyone", "the centre"), sources and sinks, or peeling a graph layer by layer.

A node's **degree** is how many edges touch it. In a directed graph it splits in two: **in-degree** (edges arriving) and **out-degree** (edges leaving). One pass over the edge list counts them all, with no traversal: O(V + E).

## 1. Read the counts (this step)

In Find the Town Judge, an edge `a → b` means "a trusts b". The judge is trusted by everyone else and trusts no one: in-degree n − 1, out-degree 0. Count, then scan; no search needed.

## 2. Both halves matter (second step)

Change one pair: everyone still trusts 2, but now 2 trusts 3. The in-degree alone would name 2 the judge; the out-degree rules it out, and the answer is −1. (LeetCode numbers people from 1: size the arrays n + 1.)

## 3. Peel by degree (third and fourth steps)

Repeatedly remove the nodes whose degree has hit a threshold, updating their neighbours as you go. Peeling a tree's **leaves** (degree 1) round by round, with a queue, closes in from every side at once; the one or two nodes left last are the tree's **centre**, the roots that make it shortest (Minimum Height Trees). The third step's tree has one centre; the fourth drops a node, so the longest path has an odd number of edges and **two** are left. A one-node tree has no leaf at all, so the code returns it at once. Removed nodes dim; pink nodes are queued for the next round.

## Where degree counting is used

- **The counts are the answer:** the town judge (in n − 1, out 0); the centre of a star graph (degree n − 1); the smallest set of starting points that reach everything (in a DAG, exactly the nodes with in-degree 0); maximal network rank (two degrees added, minus 1 if the two are joined).
- **The counts prove a shape:** degrees always add up to 2E (each edge has two ends); a connected graph is a tree exactly when it has V − 1 edges; a path has two nodes of degree 1 and the rest degree 2; an **Euler path** needs balanced degrees (in = out everywhere, except one start and one end), which tells you up front whether an itinerary can use every ticket.
- **Peeling:** Kahn's **topological sort** peels nodes with in-degree 0 (leftovers mean a cycle); **eventual safe states** peels out-degree 0 on the reversed graph; **parallel courses** counts the peeling rounds (one per semester); and the tree centre above.

**Practice:** Find the Town Judge, Find Center of Star Graph, Minimum Number of Vertices to Reach All Nodes, Maximal Network Rank, Minimum Height Trees.""",
        'Explain in-degree and out-degree, and peeling by degree. Ask the learner to predict the counts after each edge, who the judge is, and which nodes become leaves after each peeling round. In the no-judge step ask which count rules each candidate out. In the two-centres step ask why a tree has one centre or two and never more, and what decides which.',
        'degrees.py', DEGREES_SOURCE, jt, judge_elements, annotations=degrees_annotations(),
        data={'people': [{'x': x, 'y': y, 'out': o} for (x, y), o in zip(JUDGE_POS, outs)],
              'people2': [{'x': x, 'y': y, 'out': o} for (x, y), o in zip(JUDGE_POS, outs2)],
              'treeNodes': [{'x': x, 'y': y, 'adj': a} for (x, y), a in zip(TREE_POS, tadj)],
              'treeNodes2': [{'x': x, 'y': y, 'adj': a} for (x, y), a in zip(TREE_POS, tadj2)]},
        first={'title': 'Read the counts (town judge)', 'description': 'Count in- and out-degrees, then find who everyone trusts.'},
        names={'n': str(JUDGE_N)},
        more=[{'id': 'no-judge', 'title': 'Both halves matter (no judge)', 'description': 'Everyone trusts 2, but 2 trusts back: the out-degree decides.',
               'table': 'deg_nojudge', 'trace': jt2, 'names': {'n': str(JUDGE_N)},
               'elements': retabled(judge_elements, {'trace': 'deg_nojudge', 'people': 'people2'},
                                    {'trust': {'values': [f'({a}, {b})' for a, b in JUDGE2_TRUST]}})},
              {'id': 'peel', 'title': 'Peel by degree (tree centre)', 'description': "Peel a tree's leaves round by round to find its centre.",
               'table': 'deg_peel', 'trace': ct, 'elements': center_elements, 'names': {'n': str(TREE_N)}},
              {'id': 'two-centres', 'title': 'A tree with two centres', 'description': 'One node fewer: the longest path has an odd number of edges.',
               'table': 'deg_peel2', 'trace': ct2, 'names': {'n': str(TREE2_N)},
               'elements': retabled(center_elements, {'deg_peel': 'deg_peel2', 'treeNodes': 'treeNodes2'},
                                    {'tree': {'lengthExpr': str(TREE2_N)}, 'degree': {'lengthExpr': str(TREE2_N)},
                                     'tree-edges': {'values': [f'({u}, {v})' for u, v in TREE2_EDGES]}})}])


# ── 5. A grid is a graph: flood fill, a recursive DFS whose neighbours come from four offsets ──
GRID_SOURCE = """from collections import deque

def flood_fill(image, sr, sc, color):
    rows, cols = len(image), len(image[0])
    old = image[sr][sc]
    if old == color:
        return image

    def fill(r, c):
        if not (0 <= r < rows and 0 <= c < cols) or image[r][c] != old:
            return
        image[r][c] = color
        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            fill(r + dr, c + dc)

    fill(sr, sc)
    return image

def flood_fill_bfs(image, sr, sc, color):
    rows, cols = len(image), len(image[0])
    old = image[sr][sc]
    if old == color:
        return image
    image[sr][sc] = color
    queue = deque([(sr, sc)])
    while queue:
        r, c = queue.popleft()
        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nr, nc = r + dr, c + dc
            if 0 <= nr < rows and 0 <= nc < cols and image[nr][nc] == old:
                image[nr][nc] = color
                queue.append((nr, nc))
    return image

def minutes_to_rot(grid):
    rows, cols = len(grid), len(grid[0])
    queue = deque()
    fresh = 0
    for r in range(rows):
        for c in range(cols):
            if grid[r][c] == 2:
                queue.append((r, c))  # every source starts in the queue
            elif grid[r][c] == 1:
                fresh += 1
    minutes = 0
    while queue and fresh:
        for _ in range(len(queue)):  # one whole ring per minute
            r, c = queue.popleft()
            for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nr, nc = r + dr, c + dc
                if 0 <= nr < rows and 0 <= nc < cols and grid[nr][nc] == 1:
                    grid[nr][nc] = 2
                    fresh -= 1
                    queue.append((nr, nc))
        minutes += 1
    return minutes if fresh == 0 else -1"""
# Rotting oranges: 2 rotten, 1 fresh, 0 empty. Two rotten ones in opposite corners, so two fronts spread and meet.
ORANGES = [[2, 1, 1, 1, 0, 1],
           [1, 1, 0, 1, 1, 1],
           [1, 0, 1, 1, 1, 1],
           [1, 1, 1, 0, 1, 2]]
# A winding region of 1s around a 0 hole it encloses (left alone: another colour), and a block of 1s at the bottom
# left that touches the region only at a corner (left alone: corners are not neighbours).
IMAGE = [[1, 1, 0, 2, 2, 2],
         [0, 1, 1, 1, 0, 2],
         [0, 0, 1, 0, 1, 1],
         [1, 0, 1, 1, 1, 0],
         [1, 1, 0, 0, 1, 0],
         [1, 1, 0, 1, 1, 1]]
FILL_START, FILL_COLOR = (1, 1), 3
DIRS = [(1, 0), (-1, 0), (0, 1), (0, -1)]


def grid_recorder(st, name, rows, cols):
    """recorder(st) for a grid run whose frames also record the grid as the code holds it: name (image, grid), the
    flattened img column cut back into rows, so the code's conditions can read name[r][c]."""
    trace, emit0 = recorder(st)
    def emit(line, message):
        st[name] = [st['img'][k:k + cols] for k in range(0, rows * cols, cols)]
        emit0(line, message)
    return trace, emit


def grid_trace(image, start, color):
    """Flood fill by recursive DFS. Cells are numbered row by row (r * cols + c). Per frame: img, the pixel values
    flattened; r, c, the call the code is in, and cur its cell (−1 off the grid or none); d, the direction being
    called (−1 none); from, the cell that made the current call (−1 none); ok (−1 none, 0 returned at once, 1
    filled) and checkText; stack, the waiting calls as "(r, c)" texts, and calls their call-site lines."""
    rows, cols = len(image), len(image[0])
    L = lambda t: line_of(GRID_SOURCE, t)
    img = [x for row in image for x in row]
    sr, sc = start
    old = img[sr * cols + sc]
    st = {'img': list(img), 'r': -1, 'c': -1, 'cur': -1, 'd': -1, 'from': -1, 'ok': -1, 'checkText': 'check: —',
          'stack': [], 'calls': [], 'old': old}
    trace, emit = grid_recorder(st, 'image', rows, cols)
    emit(L('rows, cols ='), f'A {rows} × {cols} image. Fill the region around ({sr}, {sc}) with colour {color}.')
    emit(L('old = image[sr][sc]'), f'old = {old}: the colour being replaced. The region is every cell of colour {old} joined to the start side by side.')
    emit(L('if old == color'), f'{old} is not {color}, so there is work to do (filling with the same colour would never stop marking).')

    def fill(r, c, site, caller):
        inside = 0 <= r < rows and 0 <= c < cols
        st['stack'] = st['stack'] + [f'({r}, {c})']; st['calls'] = st['calls'] + [site]
        st.update(r=r, c=c, cur=r * cols + c if inside else -1, d=-1, **{'from': caller})
        why = 'off the image' if not inside else (f'colour {st["img"][r * cols + c]}, not {old}' if st['img'][r * cols + c] != old else '')
        st['ok'] = 0 if why else 1
        st['checkText'] = ('✗ ' + why) if why else f'✓ colour {old}: fill it'
        emit(L('if not (0 <= r < rows'), f'fill({r}, {c}): ' + (f'{why}.' if why else f'colour {old}, part of the region.'))
        if why:
            emit(line_of(GRID_SOURCE, 'return', 'def fill(r, c)'), f'fill({r}, {c}) returns at once: nothing to fill there.')
        else:
            st['img'] = [color if i == r * cols + c else x for i, x in enumerate(st['img'])]
            emit(L('image[r][c] = color'), f'Colour ({r}, {c}) with {color}. It no longer matches {old}, so no other path can enter it again: the colour is the visited mark.')
            for d, (dr, dc) in enumerate(DIRS):
                st.update(r=r, c=c, cur=r * cols + c, d=d, ok=-1, checkText='check: —', **{'from': caller})
                emit(L('fill(r + dr, c + dc)'), f'Try the neighbour in direction ({dr}, {dc}): ({r + dr}, {c + dc}).')
                fill(r + dr, c + dc, L('fill(r + dr, c + dc)'), r * cols + c)
            # A filled call finishes too: shown while it is still on the stack, so each pop is visible.
            st.update(r=r, c=c, cur=r * cols + c, d=-1, ok=-1, checkText='check: —', **{'from': caller})
            back = st['stack'][-2] if len(st['stack']) > 1 else None
            emit(L('for dr, dc in'), f'fill({r}, {c}) has tried all four neighbours: it returns' + (f' to fill{back}.' if back else ', and the fill is complete.'))
        st['stack'] = st['stack'][:-1]; st['calls'] = st['calls'][:-1]

    fill(sr, sc, L('fill(sr, sc)'), -1)
    st.update(r=-1, c=-1, cur=-1, d=-1, ok=-1, checkText='check: —', **{'from': -1})
    filled = sum(1 for a, b in zip(img, st['img']) if a != b)
    emit(line_of(GRID_SOURCE, 'return image', 'fill(sr, sc)'),
         f'Done: {filled} cells filled. The 0 the region encloses is another colour, so it stays; the block of {old}s at the bottom left touches the region only at a corner, and corners are not neighbours, so it keeps its colour too. O(rows × cols).')
    return trace


def grid_bfs_trace(image, start, color):
    """Flood fill by BFS. Per frame: img; r, c and cur, the cell just taken from the queue (−1 none); d, nr, nc
    and nbr, the neighbour being tried (nbr −1 off the image); ok and checkText, as in the DFS run; queue as
    "(r, c)" texts, front first."""
    rows, cols = len(image), len(image[0])
    L = lambda t: line_of(GRID_SOURCE, t, 'def flood_fill_bfs')
    img = [x for row in image for x in row]
    sr, sc = start
    old = img[sr * cols + sc]
    at = lambda r, c: r * cols + c
    st = {'img': list(img), 'r': -1, 'c': -1, 'cur': -1, 'd': -1, 'nr': -1, 'nc': -1, 'nbr': -1, 'ok': -1,
          'checkText': 'check: —', 'queue': [], 'old': old,
          'ring': [-1] * (rows * cols)}   # each painted cell's distance from the start, in steps: its ring
    trace, emit = grid_recorder(st, 'image', rows, cols)
    paint = lambda i: [color if j == i else x for j, x in enumerate(st['img'])]
    def set_ring(i, k): st['ring'] = [k if j == i else x for j, x in enumerate(st['ring'])]
    emit(L('rows, cols ='), f'The same image, filled level by level from ({sr}, {sc}).')
    emit(L('old = image[sr][sc]'), f'old = {old}.')
    emit(L('if old == color'), f'{old} is not {color}: there is work to do.')
    st['img'] = paint(at(sr, sc)); set_ring(at(sr, sc), 0)
    emit(L('image[sr][sc] = color'), f'Paint the start as it joins the queue: as in BFS, a cell is marked when queued, so it is never queued twice. Each painted cell shows its ring: how many steps it is from the start. The start is ring 0.')
    q = [(sr, sc)]; st['queue'] = [f'({sr}, {sc})']
    emit(L('queue = deque'), 'The queue holds the cells painted but not yet expanded.')
    while q:
        st.update(r=-1, c=-1, cur=-1, d=-1, nr=-1, nc=-1, nbr=-1, ok=-1, checkText='check: —')
        emit(L('while queue'), f'The queue holds {len(q)} cell{"" if len(q) == 1 else "s"}: keep going.')
        r, c = q.pop(0); st['queue'] = st['queue'][1:]
        st.update(r=r, c=c, cur=at(r, c))
        emit(L('r, c = queue.popleft()'), f'Take ({r}, {c}) from the front.')
        for d, (dr, dc) in enumerate(DIRS):
            nr, nc = r + dr, c + dc
            inside = 0 <= nr < rows and 0 <= nc < cols
            st.update(d=d, nr=nr, nc=nc, nbr=at(nr, nc) if inside else -1, ok=-1, checkText='check: —')
            why = 'off the image' if not inside else (f'colour {st["img"][at(nr, nc)]}, not {old}' if st['img'][at(nr, nc)] != old else '')
            st['ok'] = 0 if why else 1
            st['checkText'] = ('✗ ' + why) if why else f'✓ colour {old}: paint and queue it'
            # One frame per neighbour: the step and its check together.
            emit(L('if 0 <= nr < rows'), f'Direction ({dr}, {dc}): ({nr}, {nc}) is {why}: skip it.' if why
                 else f'Direction ({dr}, {dc}): ({nr}, {nc}) has colour {old}: part of the region.')
            if not why:
                k = st['ring'][at(r, c)] + 1
                st['img'] = paint(at(nr, nc)); set_ring(at(nr, nc), k)
                emit(L('image[nr][nc] = color'), f'Paint ({nr}, {nc}) now, as it is queued: ring {k}, one step further than ({r}, {c}).')
                q.append((nr, nc)); st['queue'] = st['queue'] + [f'({nr}, {nc})']
                emit(L('queue.append((nr, nc))'), f'({nr}, {nc}) joins the back of the queue.')
    st.update(r=-1, c=-1, cur=-1, d=-1, nr=-1, nc=-1, nbr=-1, ok=-1, checkText='check: —')
    emit(L('while queue'), 'The queue is empty.')
    filled = sum(1 for a, b in zip(img, st['img']) if a != b)
    far = max(st['ring'])
    emit(L('return image'), f'Done: the same {filled} cells as the DFS run, reached ring by ring: every cell of ring k was painted before any of ring k + 1, out to ring {far}. '
         f'Those numbers are shortest distances from the start, which the DFS run cannot give. O(rows × cols), with a queue in place of the call stack.')
    return trace


# Counting islands, the grid scene's third step: in a file of its own, so it has its own illustration and recipe.
ISLANDS_SOURCE = """def count_islands(grid):
    rows, cols = len(grid), len(grid[0])
    count = 0

    def sink(r, c):
        if not (0 <= r < rows and 0 <= c < cols) or grid[r][c] != 1:
            return
        grid[r][c] = 0  # visited: sunk, so it is never counted again
        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            sink(r + dr, c + dc)

    for r in range(rows):
        for c in range(cols):
            if grid[r][c] == 1:
                count += 1  # land no fill has reached: a new island
                sink(r, c)
    return count"""


def islands_trace(image):
    """count_islands on image, a grid of 1 (land) and 0 (water). Per frame: img (the grid, flattened: sunk land is 0, as the code leaves
    it); isle (per cell, the island it was counted in, 0 none), for the colours; r, c and cur (the cell the scan is
    at, -1 none); count; size (cells in the island just sunk); checkText.

    The scan gets a frame at each land cell of the original image (water is passed over). A fill gets a frame per
    cell it sinks (calls that return at once are not shown: the first step plays those), then one back in the scan."""
    rows, cols = len(image), len(image[0])
    L = lambda t: line_of(ISLANDS_SOURCE, t)
    img = [x for row in image for x in row]
    at = lambda r, c: r * cols + c
    st = {'img': list(img), 'isle': [0] * (rows * cols), 'r': -1, 'c': -1, 'cur': -1, 'count': 0, 'size': 0, 'checkText': 'check: —'}
    trace, emit = grid_recorder(st, 'grid', rows, cols)
    emit(L('rows, cols ='), 'The same shapes as a map of 1s and 0s: 1 is land, 0 is water (the cells that held the other colour are water now). How many islands (groups of land joined side by side)?')
    emit(L('count = 0'), 'No island counted yet.')
    def sink(r, c, cells, frm=None):
        if not (0 <= r < rows and 0 <= c < cols) or st['img'][at(r, c)] != 1:
            return
        st['img'][at(r, c)] = 0; cells.append(at(r, c))
        st['isle'] = [st['count'] if i == at(r, c) else x for i, x in enumerate(st['isle'])]
        st.update(r=r, c=c, cur=at(r, c), size=len(cells))
        emit(L('grid[r][c] = 0'), f'sink({r}, {c}): land, so it is sunk (set to 0). Its four neighbours are tried next.' if frm is None
             else f'sink({r}, {c}), called from ({frm[0]}, {frm[1]}): land, so it is sunk too. {len(cells)} cells so far.')
        for dr, dc in DIRS: sink(r + dr, c + dc, cells, (r, c))
    for r in range(rows):
        for c in range(cols):
            if img[at(r, c)] != 1:
                continue   # water in the original image: the scan passes over it
            st.update(r=r, c=c, cur=at(r, c), size=0)
            if st['img'][at(r, c)] != 1:
                st['checkText'] = f'grid[{r}][{c}] = 0: sunk'
                emit(L('if grid[r][c] == 1'), f'({r}, {c}) was land, but an earlier fill sank it: it belongs to island {st["isle"][at(r, c)]}, already counted.')
                continue
            st['checkText'] = f'grid[{r}][{c}] = 1: new land'
            emit(L('if grid[r][c] == 1'), f'({r}, {c}) is land that no fill has reached: it must be a new island.')
            st['count'] += 1
            emit(L('count += 1'), f'count = {st["count"]}.')
            cells = []
            sink(r, c, cells)
            st.update(r=r, c=c, cur=at(r, c), size=len(cells), checkText='check: —')
            emit(L('                sink(r, c)'), f'Back in the scan: sink({r}, {c}) has returned. It was the flood fill of the first step, and it sank all {len(cells)} cells of this island, so the scan never counts them again.')
    st.update(r=-1, c=-1, cur=-1, size=0, checkText='check: —')
    emit(L('return count'), f'{st["count"]} islands. Each cell is scanned once and sunk at most once: O(rows × cols). The scan over every cell is the loop over every node of the DFS scene: one fill covers one piece.')
    return trace


def rot_trace(grid):
    """minutes_to_rot on grid. Per frame: img (flattened); ring (per cell, the minute it rotted: 0 a source, −1 not
    rotten) and src (which source's front reached it: 1, 2, … in scan order; 0 none); r, c, cur (the cell taken from
    the queue, −1 none) and nbr (the cell it just rotted, −1 none); queue as "(r, c)" texts; fresh; minutes.

    The scan gets a frame per source and one for the count; the spread, a frame per ring, one per orange rotted
    (a cell that rots nothing is not shown) and one per minute counted."""
    rows, cols = len(grid), len(grid[0])
    L = lambda t: line_of(GRID_SOURCE, t, 'def minutes_to_rot')
    at = lambda r, c: r * cols + c
    img = [x for row in grid for x in row]
    st = {'img': list(img), 'ring': [-1] * (rows * cols), 'src': [0] * (rows * cols), 'r': -1, 'c': -1, 'cur': -1, 'nbr': -1,
          'queue': [], 'fresh': 0, 'minutes': 0}
    trace, emit = recorder(st)
    put = lambda col, i, k: st.update({col: [k if j == i else x for j, x in enumerate(st[col])]})
    emit(L('rows, cols ='), 'A crate of oranges: 2 is rotten, 1 fresh, 0 an empty slot. Each minute, every rotten orange rots the fresh ones next to it. How long until none is fresh?')
    emit(L('queue = deque()'), 'The queue starts empty: this time there is not one start, but several.')
    q = []
    for r in range(rows):
        for c in range(cols):
            if img[at(r, c)] == 2:
                q.append((r, c)); put('ring', at(r, c), 0); put('src', at(r, c), len(q))
                st.update(r=r, c=c, cur=at(r, c), queue=st['queue'] + [f'({r}, {c})'])
                emit(L('queue.append((r, c))  #'), f'({r}, {c}) is rotten: a source. It joins the queue at minute 0'
                     + ('.' if len(q) == 1 else ', beside the first: every source starts in the queue together.'))
    st.update(r=-1, c=-1, cur=-1, fresh=sum(1 for x in img if x == 1))
    emit(L('fresh += 1'), f'The same scan counts the fresh oranges: {st["fresh"]}. The count tells when to stop, and at the end whether any was never reached.')
    emit(L('minutes = 0'), 'No minute has passed.')
    while q and st['fresh']:
        k = st['minutes'] + 1
        st.update(r=-1, c=-1, cur=-1, nbr=-1)
        emit(L('for _ in range(len(queue))'), f'Minute {k}. The queue holds exactly the {len(q)} orange{"" if len(q) == 1 else "s"} that rotted in minute {k - 1}: '
             f'process those {len(q)} and no more, so one pass of this loop is one minute.')
        for _ in range(len(q)):
            r, c = q.pop(0); st['queue'] = st['queue'][1:]
            st.update(r=r, c=c, cur=at(r, c), nbr=-1)
            for dr, dc in DIRS:
                nr, nc = r + dr, c + dc
                if 0 <= nr < rows and 0 <= nc < cols and st['img'][at(nr, nc)] == 1:
                    put('img', at(nr, nc), 2); put('ring', at(nr, nc), k); put('src', at(nr, nc), st['src'][at(r, c)])
                    q.append((nr, nc))
                    st.update(nbr=at(nr, nc), fresh=st['fresh'] - 1, queue=st['queue'] + [f'({nr}, {nc})'])
                    emit(L('grid[nr][nc] = 2'), f'({r}, {c}) rots ({nr}, {nc}) in minute {k}. Marked as it is queued; {st["fresh"]} fresh left.')
        st.update(r=-1, c=-1, cur=-1, nbr=-1, minutes=k)
        emit(L('minutes += 1'), f'Minute {k} is over: minutes = {k}.' + (f' {st["fresh"]} fresh left.' if st['fresh'] else ' None is fresh.'))
    emit(L('while queue and fresh'), 'No fresh orange is left, so the loop stops. Without `and fresh` it would run one more pass over the last ring, rot nothing, and count a minute too many.'
         if not st['fresh'] else 'The queue is empty but fresh oranges remain: no front can reach them.')
    emit(L('return minutes if fresh == 0'), (f'{st["minutes"]} minutes. Each cell shows the minute it rotted: its distance to the **nearest** source. '
         'The two fronts (purple and orange) spread at the same speed and stop where they meet, as if one BFS had started from a hidden node joined to every source. '
         'A fresh orange walled off from every source would leave fresh above 0: return -1.') if not st['fresh']
         else f'{st["fresh"]} oranges can never rot: return -1.')
    return trace


def islands_annotations():
    """The Code panel's hover docs for count_islands.py."""
    S = ISLANDS_SOURCE
    return [
        kg(doc('count_islands', 'How many groups of land (`1`) cells joined side by side the grid holds. Scans every cell and '
            'flood-fills from each land cell not yet reached. Changes `grid`: sunk land becomes `0`. $O(R \\cdot C)$.'),
           'dsa.flood-fill', 'dsa.connected-components'),
        doc('grid', 'The map, a list of rows: `1` is land, anything else is water.'),
        doc('rows', 'How many rows the map has: valid row indices are `0` to `rows - 1`.'),
        doc('cols', 'How many columns the map has: valid column indices are `0` to `cols - 1`.'),
        doc('count', 'The islands found so far: one more each time the scan meets land no fill has reached.'),
        doc('sink', 'Flood fill that turns an island into water, cell by cell. Sinking is the visited mark: to keep the '
            'grid unchanged, use a `visited` set instead.'),
        doc('dr', 'The row step: `1` down, `-1` up, `0` for a step sideways.'),
        doc('dc', 'The column step: `1` right, `-1` left, `0` for a step up or down.'),
        doc('r', 'This call\'s row. It may be off the map: the check below decides.', 'def sink(r, c)', 'sink(r + dr, c + dc)', S),
        doc('c', 'This call\'s column. It may be off the map: the check below decides.', 'def sink(r, c)', 'sink(r + dr, c + dc)', S),
        doc('r', 'The row the scan is at.', 'for r in range(rows)', 'return count', S),
        doc('c', 'The column the scan is at.', 'for r in range(rows)', 'return count', S),
        doc_expr(S, 'if not (0 <= r < rows', '0 <= r < rows and 0 <= c < cols', 'On the map. This must come before `grid[r][c]`: `-1` would '
                 'not fail, since Python reads it as the last row or column.'),
        kg(doc_expr(S, 'if not (0 <= r < rows', 'grid[r][c] != 1', 'Water, or land already sunk: both read `0`, and both end this branch.'),
           'dsa.visited-set', 'dsa.flood-fill'),
        doc_expr(S, 'for dr, dc in', '((1, 0), (-1, 0), (0, 1), (0, -1))', 'Down, up, right, left: the four neighbours. Cells that touch only at a '
                 'corner are not joined.'),
        kg(doc_expr(S, 'sink(r + dr, c + dc)', 'sink(r + dr, c + dc)', 'Called without checking: the new call checks its cell first thing. A large '
                 'island can go deeper than Python\'s default recursion limit of 1000; a queue avoids that.'),
           'dsa.recursion', 'dsa.flood-fill'),
        doc_block(S, 'for r in range(rows)', '                sink(r, c)', 'Two loops with a fill inside, and still $O(R \\cdot C)$: a cell is sunk at most '
                  'once, so all the fills together do no more than one pass over the grid.'),
    ]


def islands_sections():
    S = lambda *a, **k: section(ISLANDS_SOURCE, *a, **k)
    return [
        S('i-setup', 'No island counted yet', 'def count_islands(', 'count = 0',
          hint='Read the grid\'s size and start the count at 0.'),
        S('i-sink', 'Sink one island: a flood fill', 'def sink(r, c)', 'sink(r + dr, c + dc)',
          hint='A flood fill that turns land into water: off the grid or not land, return; otherwise sink the cell and spread to its four neighbours.'),
        S('i-scan', 'Scan every cell; each unsunk land cell is a new island', 'for r in range(rows)', 'return count',
          hint='Visit every cell. Land that no fill has reached starts a new island: count it, then sink the whole island.',
          prompt='Explain why scanning every cell and filling from each unvisited land cell counts the islands, and how sinking a cell serves as the visited mark.'),
    ]


def grid_annotations():
    """The Code panel's hover docs for the grid scene: flood fill by recursion, then by a queue."""
    S = GRID_SOURCE
    fill = ('def fill(r, c)', 'fill(r + dr, c + dc)')
    bfs = ('def flood_fill_bfs', 'queue.append((nr, nc))')
    return [
        doc('deque', 'A double-ended queue: adding and removing at either end are $O(1)$.'),
        kg(doc('flood_fill', 'Paints the region of same-coloured cells around `(sr, sc)` with `color`, by recursive DFS. '
            'Changes `image` in place and returns it. $O(R \\cdot C)$ time, and up to $O(R \\cdot C)$ recursion depth.'),
           'dsa.flood-fill', 'dsa.dfs'),
        kg(doc('flood_fill_bfs', 'The same fill with a queue: the region grows in rings from the start. '
            '$O(R \\cdot C)$ time and space, with no recursion.'),
           'dsa.flood-fill', 'dsa.bfs'),
        kg(doc('image', 'The grid of colours, a list of rows. Each cell is a node, joined to the cells above, below, left and right.'),
           'dsa.grid-traversal', 'dsa.graph'),
        doc('sr', 'The starting cell\'s row.'),
        doc('sc', 'The starting cell\'s column.'),
        doc('color', 'The new colour to paint the region with.'),
        doc('rows', 'How many rows the image has: valid row indices are `0` to `rows - 1`.'),
        doc('cols', 'How many columns the image has: valid column indices are `0` to `cols - 1`.'),
        doc('old', 'The colour being replaced: the starting cell\'s colour. A cell belongs to the region if it has this colour.'),
        doc('fill', 'Paints `(r, c)` and everything connected to it in the old colour. It is nested, so it can use '
            '`image`, `old`, `color`, `rows` and `cols` without taking them as arguments.'),
        doc('dr', 'The row step: `1` down, `-1` up, `0` for a step sideways.'),
        doc('dc', 'The column step: `1` right, `-1` left, `0` for a step up or down.'),
        doc('r', 'This call\'s row. It may be off the image: the check below decides.', *fill, S),
        doc('c', 'This call\'s column. It may be off the image: the check below decides.', *fill, S),
        doc('r', 'The row of the cell just taken from the queue.', *bfs, S),
        doc('c', 'The column of the cell just taken from the queue.', *bfs, S),
        doc('nr', 'The neighbour\'s row. It may be off the image, which the next line checks.'),
        doc('nc', 'The neighbour\'s column. It may be off the image, which the next line checks.'),
        doc('queue', 'Cells already painted whose neighbours are still to be checked, oldest first.'),
        doc_expr(S, 'if old == color', 'old == color', 'Painting with the colour already there would leave every cell '
                 'still `old`. Nothing would count as visited, and the fill would go round forever.'),
        doc_expr(S, 'if not (0 <= r < rows', '0 <= r < rows and 0 <= c < cols', 'Inside the image. This must come '
                 'before `image[r][c]`: `-1` would not fail, since Python reads it as the last row or column.'),
        kg(doc_expr(S, 'if not (0 <= r < rows', 'image[r][c] != old', 'Another colour, or a cell already painted. '
                 'Painting is the visited mark, so no separate `visited` grid is needed.'),
           'dsa.visited-set', 'dsa.flood-fill'),
        doc_expr(S, '        image[r][c] = color', 'image[r][c] = color', 'Painted before spreading, so a neighbour '
                 'that reaches back here finds the new colour and stops.'),
        doc_expr(S, 'for dr, dc in', '((1, 0), (-1, 0), (0, 1), (0, -1))', 'Down, up, right, left: the four '
                 'neighbours. Diagonals are not included, so cells that touch only at a corner are not connected.'),
        kg(doc_expr(S, 'fill(r + dr, c + dc)', 'fill(r + dr, c + dc)', 'Called without checking: the new call checks its '
                 'cell first thing. A long winding region can go deeper than Python\'s default recursion limit of '
                 '1000, which the queue version avoids.'),
           'dsa.recursion', 'dsa.flood-fill'),
        doc_expr(S, '    fill(sr, sc)', 'fill(sr, sc)', 'One call fills the whole region, through the calls it makes.'),
        doc_expr(S, '    image[sr][sc] = color', 'image[sr][sc] = color', 'Painted as it is queued, like every cell '
                 'below, so no cell can be queued twice.'),
        doc_expr(S, 'queue = deque([(sr, sc)])', 'deque([(sr, sc)])', 'The queue starts with the start cell. The cells '
                 'are `(row, column)` tuples.'),
        doc_expr(S, 'r, c = queue.popleft()', 'queue.popleft()', 'Takes the oldest cell, so cells are handled in order '
                 'of their distance from the start.'),
        doc_expr(S, 'if 0 <= nr < rows', '0 <= nr < rows and 0 <= nc < cols and image[nr][nc] == old',
                 'Checked before queueing, unlike the recursive version, which checks on arrival. The bounds come first, '
                 'so `image[nr][nc]` is never read off the image.'),
        doc_block(S, 'while queue', 'queue.append((nr, nc))', 'Each cell is queued at most once and checks four '
                  'neighbours, so the loop does $O(R \\cdot C)$ work.'),
        kg(doc('minutes_to_rot', 'Rotting Oranges: how many minutes until no orange is fresh, or `-1` when some can never rot. A **multi-source BFS**: $O(R \\cdot C)$.'),
           'dsa.multi-source-bfs', 'dsa.bfs'),
        doc('grid', 'The crate, a list of rows: `2` is a rotten orange, `1` a fresh one, `0` an empty place. It is changed in place.'),
        doc('fresh', 'How many fresh oranges are left. It stops the loop, and at the end tells whether any was unreachable.'),
        doc('minutes', 'Minutes passed: the number of whole rings processed.'),
        kg(doc_expr(S, 'queue.append((r, c))  #', 'queue.append((r, c))', 'Every source goes in before the search starts, all at distance 0. From then on it is ordinary BFS: the result is each cell\'s distance to its **nearest** source.'),
           'dsa.multi-source-bfs', 'dsa.bfs'),
        doc_expr(S, 'while queue and fresh', 'queue and fresh', 'Stops when nothing is left to spread from, or nothing left to rot. Without `and fresh` the last ring would be processed too, adding a minute in which nothing happens.'),
        doc_expr(S, 'for _ in range(len(queue))', 'range(len(queue))', 'The length is read **once**, before the pass. Cells queued during the pass belong to the next ring and wait for the next minute. This is how BFS counts in levels.'),
        doc_expr(S, 'return minutes if fresh == 0', 'minutes if fresh == 0 else -1', 'A fresh orange cut off from every rotten one is never reached.'),
    ]


def grid_scene(header):
    image, (sr, sc), color = IMAGE, FILL_START, FILL_COLOR
    rows, cols = len(image), len(image[0])
    trace = grid_trace(image, (sr, sc), color)
    bfs_trace = grid_bfs_trace(image, (sr, sc), color)
    # The islands step reads the image as a map of 1s and 0s: the other colour (2) becomes water, so no cell is left unexplained.
    isl_trace = islands_trace([[1 if x == 1 else 0 for x in row] for row in image])
    L = lambda t: line_of(GRID_SOURCE, t)
    LI = lambda t: line_of(ISLANDS_SOURCE, t)
    LB = lambda t: line_of(GRID_SOURCE, t, 'def flood_fill_bfs')
    cell = 1.0
    cells = [{'x': round(-5.6 + c * cell, 3), 'y': round(3.5 - r * cell, 3)} for r in range(rows) for c in range(cols)]
    g = lambda col: f"dataTable('cells', idx, '{col}')"
    px = f"arrayAt({tr('img')}, idx)"
    palette = {0: '#3a4a5e', 1: '#9dbde3', 2: '#77bfae', 3: '#b69bea'}
    pal = ' : '.join(f"({px} == {k} ? '{v}'" for k, v in palette.items()) + " : ''" + ')' * len(palette)
    on_stack = f"keyIndex({tr('stack')}, concat('(', floor(idx / {cols}), ', ', mod(idx, {cols}), ')')) >= 0"
    elements = [
        # The image as a graph: one node per pixel, coloured by its value; the call running now gold, calls waiting on
        # the stack outlined by their pink path. The edge from the calling cell to the one being called is lit.
        {'id': 'grid', 'type': 'graph', 'label': 'image', 'lengthExpr': str(rows * cols), 'valueExpr': px,
         'positionExpr': [g('x'), g('y'), '0'],
         'nodeShape': 'rect', 'nodeWidth': 0.88, 'nodeHeight': 0.88, 'nodeCornerRadius': 0.12, 'valueLabel': 'inside', 'showIndices': False,
         'axisLabels': 'plane',
         'colorExpr': f"idx == {tr('cur')} ? '{GOLD}' : ({on_stack} ? '#e67db0' : {pal})",
         'connectTo': {'indexExpr': f"idx == {tr('from')} and {tr('cur')} >= 0 ? {tr('cur')} : -1", 'pinned': True, 'arrow': True,
                       'bendExpr': '0', 'color': '#7f93aa',
                       'colorExpr': f"{tr('ok')} == 1 ? '{GOLD}' : ({tr('ok')} == 0 ? '#e06c75' : '')", 'highlightExpr': 'true'}},
        {'id': 'dirs', 'type': 'array', 'label': 'dirs', 'labelSide': 'left', 'itemType': 'text', 'origin': [2.6, 3.0, 0], 'cellSize': 1.3,
         'values': [f'({dr}, {dc})' for dr, dc in DIRS], 'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane',
         'highlightExpr': f"idx == {tr('d')}"},
        # The recursion: each waiting fill(r, c), outermost first; the top is the call running now.
        {'id': 'calls', 'type': 'stack', 'arrayLayout': 'horizontal', 'label': 'call stack', 'itemType': 'text', 'origin': [-3.6, -3.1, 0],
         'cellSize': 1.05, 'showTop': False, 'containerColor': '#e67db0',
         'fontSize': 13, 'axisLabels': 'plane', 'color': '#e67db0',
         'lengthExpr': f"arrayCount({tr('stack')})", 'valueExpr': f"arrayAt({tr('stack')}, idx)",
         'highlightExpr': f"idx == arrayCount({tr('stack')}) - 1"},
        # The variables box sits right of the grid (labels at one position merge), leaving the bottom to the stack.
        *[{**l, 'position': [7.6, 0.6, 0]} for l in [
        label('rc', f"{tr('r')} == -1 and {tr('c')} == -1 ? '(r, c): —' : concat('(r, c) = (', {tr('r')}, ', ', {tr('c')}, ')')", ['grid', tr('cur')], L('def fill(r, c)'), 'grid-graphs'),
        label('old', f"concat('old = ', {tr('old')})", None, L('old = image[sr][sc]'), 'grid-graphs'),
        {**label('check', tr('checkText'), None, L('if not (0 <= r < rows'), 'grid-graphs'), 'highlightExpr': f"{tr('line')} == {L('if not (0 <= r < rows')}"}]],
    ]
    # The BFS step: the same image, a queue instead of the call stack; the cell just taken gold, queued cells pink.
    b = lambda col: f"dataTable('ff_bfs', frame, '{col}')"
    bpx = f"arrayAt({b('img')}, idx)"
    bpal = ' : '.join(f"({bpx} == {k} ? '{v}'" for k, v in palette.items()) + " : ''" + ')' * len(palette)
    in_queue = f"keyIndex({b('queue')}, concat('(', floor(idx / {cols}), ', ', mod(idx, {cols}), ')')) >= 0"
    bfs_elements = [
        # A painted cell shows its ring (its distance from the start in steps) in place of its colour's number.
        {**elements[0], 'valueExpr': f"arrayAt({b('ring')}, idx) >= 0 ? arrayAt({b('ring')}, idx) : {bpx}",
         'colorExpr': f"idx == {b('cur')} ? '{GOLD}' : ({in_queue} ? '#e67db0' : {bpal})",
         'connectTo': {'indexExpr': f"idx == {b('cur')} ? {b('nbr')} : -1", 'pinned': True, 'arrow': True, 'bendExpr': '0', 'color': '#7f93aa',
                       'colorExpr': f"{b('ok')} == 1 ? '{GOLD}' : ({b('ok')} == 0 ? '#e06c75' : '')", 'highlightExpr': f"{b('ok')} >= 0"}},
        {**elements[1], 'highlightExpr': f"idx == {b('d')}"},
        # The frontier, front on the left: cells painted but not yet expanded.
        {'id': 'queue', 'type': 'array', 'label': 'queue', 'labelSide': 'left', 'itemType': 'text', 'origin': [-3.6, -3.1, 0],
         'cellSize': 1.05, 'fontSize': 13, 'axisLabels': 'plane', 'color': '#e67db0',
         'lengthExpr': f"arrayCount({b('queue')})", 'valueExpr': f"arrayAt({b('queue')}, idx)",
         'highlightExpr': f"idx == arrayCount({b('queue')}) - 1 and {b('line')} == {LB('queue.append((nr, nc))')}"},
        *[{**l, 'position': [7.6, 0.6, 0]} for l in [
            label('rc', f"{b('r')} < 0 ? '(r, c): —' : concat('(r, c) = (', {b('r')}, ', ', {b('c')}, ')')", ['grid', b('cur')], LB('r, c = queue.popleft()'), 'grid-graphs'),
            label('nrnc', f"{b('d')} < 0 ? '(nr, nc): —' : concat('(nr, nc) = (', {b('nr')}, ', ', {b('nc')}, ')')", ['grid', b('nbr')], LB('nr, nc = r + dr'), 'grid-graphs'),
            label('old', f"concat('old = ', {b('old')})", None, LB('old = image[sr][sc]'), 'grid-graphs'),
            {**label('check', b('checkText'), None, LB('if 0 <= nr < rows'), 'grid-graphs'), 'highlightExpr': f"{b('line')} == {LB('if 0 <= nr < rows')}"}]],
    ]
    # Row numbers down the left, column numbers along the top: cells are named (r, c) in the code.
    marks = [*[{'id': f'ff-row-{r}', 'type': 'text', 'text': str(r), 'position': [round(-5.6 - 0.8 * cell, 3), round(3.5 - r * cell, 3), 0],
                'color': '#8aa0b8', 'fontSize': 12} for r in range(rows)],
             *[{'id': f'ff-col-{k}', 'type': 'text', 'text': str(k), 'position': [round(-5.6 + k * cell, 3), round(3.5 + 0.75 * cell, 3), 0],
                'color': '#8aa0b8', 'fontSize': 12} for k in range(cols)],
             {'id': 'ff-row-head', 'type': 'text', 'text': 'r \\ c', 'position': [round(-5.6 - 0.8 * cell, 3), round(3.5 + 0.75 * cell, 3), 0],
              'color': '#6b7a8c', 'fontSize': 10}]
    # The islands step: the same image; each island takes a colour as it is counted and sunk.
    i = lambda col: f"dataTable('ff_islands', frame, '{col}')"
    ipx = f"arrayAt({i('img')}, idx)"
    ipal = ' : '.join(f"({ipx} == {k} ? '{v}'" for k, v in palette.items()) + " : ''" + ')' * len(palette)
    isle = f"arrayAt({i('isle')}, idx)"
    island_elements = [
        {**elements[0], 'valueExpr': ipx,
         'colorExpr': f"idx == {i('cur')} ? '{GOLD}' : ({isle} == 1 ? '#b69bea' : ({isle} == 2 ? '#e5a65c' : {ipal}))",
         'connectTo': {'indexExpr': '-1', 'pinned': True}},
        *[{**l, 'position': [7.6, 0.6, 0]} for l in [
            label('rc', f"{i('r')} < 0 ? '(r, c): —' : concat('(r, c) = (', {i('r')}, ', ', {i('c')}, ')')", ['grid', i('cur')], LI('for c in range(cols)'), 'count-islands'),
            label('count', f"concat('count = ', {i('count')})", None, LI('count = 0'), 'count-islands'),
            label('size', f"{i('size')} < 1 ? 'cells sunk: —' : concat('cells sunk: ', {i('size')})", None, LI('                sink(r, c)'), 'count-islands'),
            {**label('check', i('checkText'), None, LI('if grid[r][c] == 1'), 'count-islands'), 'highlightExpr': f"{i('line')} == {LI('if grid[r][c] == 1')}"}]],
    ]
    elements += marks
    bfs_elements += marks
    island_elements += marks
    # The multi-source step: its own crate. A rotten cell shows the minute it rotted and takes its source's colour.
    rtrace = rot_trace(ORANGES)
    orows, ocols = len(ORANGES), len(ORANGES[0])
    LM = lambda t: line_of(GRID_SOURCE, t, 'def minutes_to_rot')
    ocells = [{'x': round(-5.6 + c * cell, 3), 'y': round(2.9 - r * cell, 3)} for r in range(orows) for c in range(ocols)]
    o = lambda col: f"dataTable('ff_rot', frame, '{col}')"
    oc = lambda col: f"dataTable('orangeCells', idx, '{col}')"
    oring, osrc, opx = f"arrayAt({o('ring')}, idx)", f"arrayAt({o('src')}, idx)", f"arrayAt({o('img')}, idx)"
    rot_elements = [
        {'id': 'crate', 'type': 'graph', 'label': 'grid', 'lengthExpr': str(orows * ocols), 'itemType': 'string',
         'valueExpr': f"{oring} >= 0 ? concat({oring}) : ({opx} == 1 ? '·' : '')",
         'positionExpr': [oc('x'), oc('y'), '0'],
         'nodeShape': 'rect', 'nodeWidth': 0.88, 'nodeHeight': 0.88, 'nodeCornerRadius': 0.12, 'valueLabel': 'inside', 'showIndices': False,
         'axisLabels': 'plane',
         'colorExpr': f"idx == {o('cur')} or idx == {o('nbr')} ? '{GOLD}' : ({osrc} == 1 ? '#b69bea' : ({osrc} == 2 ? '#e5a65c' : ({opx} == 1 ? '#9dbde3' : '#3a4a5e')))",
         'connectTo': {'indexExpr': f"idx == {o('cur')} ? {o('nbr')} : -1", 'pinned': True, 'arrow': True, 'bendExpr': '0', 'color': '{GOLD}'.format(GOLD=GOLD),
                       'highlightExpr': 'true'}},
        {'id': 'queue', 'type': 'array', 'label': 'queue', 'labelSide': 'left', 'itemType': 'text', 'origin': [-3.6, -2.4, 0],
         'cellSize': 1.05, 'fontSize': 13, 'axisLabels': 'plane', 'color': '#e67db0',
         'lengthExpr': f"arrayCount({o('queue')})", 'valueExpr': f"arrayAt({o('queue')}, idx)",
         'highlightExpr': f"idx == arrayCount({o('queue')}) - 1 and ({o('line')} == {LM('grid[nr][nc] = 2')} or {o('line')} == {LM('queue.append((r, c))  #')})"},
        *[{**l, 'position': [7.6, 0.6, 0]} for l in [
            label('rc', f"{o('r')} < 0 ? '(r, c): —' : concat('(r, c) = (', {o('r')}, ', ', {o('c')}, ')')", ['crate', o('cur')], LM('r, c = queue.popleft()'), 'grid-graphs'),
            label('fresh', f"concat('fresh = ', {o('fresh')})", None, LM('fresh = 0'), 'grid-graphs'),
            {**label('minutes', f"concat('minutes = ', {o('minutes')})", None, LM('minutes = 0'), 'grid-graphs'),
             'highlightExpr': f"{o('line')} == {LM('minutes += 1')}"}]],
        *[{'id': f'or-row-{r}', 'type': 'text', 'text': str(r), 'position': [round(-5.6 - 0.8 * cell, 3), round(2.9 - r * cell, 3), 0],
           'color': '#8aa0b8', 'fontSize': 12} for r in range(orows)],
        *[{'id': f'or-col-{k}', 'type': 'text', 'text': str(k), 'position': [round(-5.6 + k * cell, 3), round(2.9 + 0.75 * cell, 3), 0],
           'color': '#8aa0b8', 'fontSize': 12} for k in range(ocols)],
        {'id': 'or-row-head', 'type': 'text', 'text': 'r \\ c', 'position': [round(-5.6 - 0.8 * cell, 3), round(2.9 + 0.75 * cell, 3), 0],
         'color': '#6b7a8c', 'fontSize': 10},
    ]
    return run_scene('grid-graphs', 'A grid is a graph (islands, flood fill)', header, f"""**Signal:** a 2D grid of cells, with moves up, down, left and right: flood fill, islands, mazes, rotting oranges.

A grid **is** a graph, just not written as one: every cell is a node, and two cells are joined when they touch side by side. There is no adjacency list to build. The neighbours of `(r, c)` come from four offsets, `(1, 0)`, `(-1, 0)`, `(0, 1)` and `(0, -1)`, and a test: inside the grid, and the right kind of cell. Every traversal from the earlier scenes then works unchanged.

This run is **flood fill** (the paint bucket): recolour every cell of the start's colour that is joined to it side by side. It is a DFS. `fill(r, c)` returns at once when the cell is off the image or a different colour; otherwise it paints the cell and calls itself on the four neighbours. Painting the cell **is** the visited mark: it no longer matches the old colour, so no path enters it twice.

Gold is the call running now, pink cells wait on the call stack, and the edge from the calling cell to the one being called is lit gold when it is filled and red when the call returns at once. Two kinds of cell are left alone: the **0 the region encloses** (another colour, so `fill` returns at once), and the **block of 1s at the bottom left**, which touches the region only at a corner: corners are not neighbours.

**The BFS version** (second step) fills the same cells with a queue instead of the call stack: each cell is painted as it is **queued**, so it is never queued twice, and the region grows in **rings** around the start rather than down one path at a time. Each painted cell shows its ring number, its distance from the start in steps: every cell of one ring is painted before any of the next. Either works for flood fill; BFS also avoids deep recursion on large images, and its ring numbers are shortest distances.

**Islands** (third step, `count_islands`): read the same shapes as a map of 1s and 0s: 1 is land, 0 is water (the cells of the other colour are now water). Scan every cell; each land cell that no fill has reached is a **new island**: count it, then flood-fill it away (sink it) so it is never counted again. The map holds two: the winding region, and the block at the bottom left that touches it only at a corner. This is the DFS scene's loop over every node, on a grid: one fill covers one piece.

**Many starts at once** (fourth step, `minutes_to_rot`): Rotting Oranges. Every rotten orange is a start, so they **all** go into the queue before the search begins. From then on it is plain BFS, and each cell ends up with its distance to the **nearest** source: the fronts spread at the same speed and stop where they meet. Two details carry the problem: `for _ in range(len(queue))` processes exactly one ring per pass, so passes count minutes; and a count of fresh oranges says when to stop and whether any was never reached (`-1`).

**Variations:**
- **Max Area of Island:** have the fill return how many cells it sank, and keep the largest.
- **Shortest path in a maze:** BFS, since it reaches cells in order of distance (the ring numbers); DFS would not.
- **Distance to the nearest gate, 01 Matrix:** the same multi-source BFS as the fourth step, keeping each cell's ring number instead of the last one.
- **Diagonal moves:** eight offsets instead of four.

**Cost:** each cell is painted once and tries 4 neighbours: O(rows × cols) time, and up to O(rows × cols) recursion depth, which an explicit stack avoids on large images.

**Practice:** Flood Fill, Number of Islands, Max Area of Island, Surrounded Regions, Rotting Oranges, Shortest Path in Binary Matrix.""",
        'Explain how a grid is a graph with neighbours from four offsets, how flood fill uses the new colour as its visited mark, how scanning every cell and filling from each unreached land cell counts islands, and how a BFS with every source queued at the start gives distances to the nearest source, one ring per minute. Ask the learner to predict which calls return at once and why, and why the enclosed 0 and the bottom-left block stay unfilled.',
        'flood_fill.py', GRID_SOURCE, trace, elements, annotations=grid_annotations(),
        data={'cells': cells, 'orangeCells': ocells}, call_entry=line_of(GRID_SOURCE, 'def fill(r, c)'),
        first={'title': 'Flood fill by DFS (recursion)', 'description': 'Flood fill with a recursive DFS: one path deep, then back up.'},
        names={'color': str(color), 'rows': str(rows), 'cols': str(cols)},
        more=[{'id': 'bfs', 'title': 'Flood fill by BFS (queue)', 'description': 'The same fill with a queue: the region grows in rings.',
               'table': 'ff_bfs', 'trace': bfs_trace, 'elements': bfs_elements, 'names': {'color': str(color), 'rows': str(rows), 'cols': str(cols)}},
              {'id': 'islands', 'title': 'Count the islands', 'description': 'Scan every cell; fill from each land cell not yet reached.',
               'table': 'ff_islands', 'trace': isl_trace, 'elements': island_elements, 'names': {'rows': str(rows), 'cols': str(cols)},
               'code': {'id': 'count-islands', 'path': 'graphs/count_islands.py', 'source': ISLANDS_SOURCE, 'sections': islands_sections(), 'annotations': islands_annotations()}},
              {'id': 'multi-source', 'title': 'Many starts at once (rotting oranges)', 'description': 'Every source in the queue first; one ring per minute.',
               'table': 'ff_rot', 'trace': rtrace, 'elements': rot_elements}])


# ── A graph that is not given: Word Ladder. The nodes are words, the edges a rule; BFS generates them as it goes ──
WL_SOURCE = """from collections import deque

def ladder_length(begin, end, words):
    words = set(words)  # the nodes, with O(1) lookup
    if end not in words:
        return 0
    queue = deque([(begin, 1)])
    seen = {begin}
    while queue:
        word, steps = queue.popleft()
        if word == end:
            return steps
        for i in range(len(word)):
            for ch in 'abcdefghijklmnopqrstuvwxyz':
                nxt = word[:i] + ch + word[i + 1:]  # one letter changed
                if nxt in words and nxt not in seen:
                    seen.add(nxt)
                    queue.append((nxt, steps + 1))
    return 0

def open_lock(deadends, target, digits=10):
    start = '0' * len(target)
    seen = set(deadends)  # blocked states: never to be entered
    if start in seen:
        return -1
    seen.add(start)
    queue = deque([(start, 0)])
    while queue:
        state, turns = queue.popleft()
        if state == target:
            return turns
        for i in range(len(state)):
            for step in (1, -1):
                d = (int(state[i]) + step) % digits  # the dial wraps round
                nxt = state[:i] + str(d) + state[i + 1:]
                if nxt not in seen:
                    seen.add(nxt)
                    queue.append((nxt, turns + 1))
    return -1"""
# open_lock's run: two dials of three digits (9 states); both states next to the start on the way to the target are dead ends.
LOCK_DIGITS, LOCK_TARGET, LOCK_DEAD = 3, '11', ['01', '10']
# Dial values in the order they are drawn (dial 1 across, dial 2 down).
LOCK_COLS, LOCK_ROWS = [0, 1, 2], [2, 0, 1]
LOCK_STATES = [f'{a}{b}' for b in LOCK_ROWS for a in LOCK_COLS]
WL_BEGIN, WL_END = 'hit', 'cog'
WL_WORDS = ['hot', 'dot', 'dog', 'lot', 'log', 'cog']
# Every word the search can meet, laid out by its distance from the start; nothing is drawn until it is discovered.
WL_NODES = ['hit', 'hot', 'dot', 'lot', 'dog', 'log', 'cog']
WL_POS = [(-5.8, 2.6), (-3.8, 2.6), (-1.8, 3.6), (-1.8, 1.6), (0.2, 3.6), (0.2, 1.6), (2.2, 2.6)]


def ladder_trace(begin, end, words):
    """ladder_length(begin, end, words). Per frame: cur (the node of the word taken from the queue, −1 none), word and
    steps; i (the letter position being changed, −1 none) and pattern (the word with that letter blanked); matches
    (what the 26 candidates at that position hit in the word list); shown (per node, its word once it is known, else
    ''); state (per node: 0 unknown, 1 queued, 2 processed); queue as "word:steps" texts; kids0 … (who discovered
    whom); adj0 … (every edge of the graph, empty until the last frame reveals them); result."""
    L = lambda t, after=None: line_of(WL_SOURCE, t, after)
    n = len(WL_NODES)
    node = WL_NODES.index
    wordset = set(words)
    assert all(w in WL_NODES for w in wordset)
    one_apart = lambda a, b: sum(x != y for x, y in zip(a, b)) == 1
    shown0 = [w if w in (begin, end) else '' for w in WL_NODES]
    st = {'cur': -1, 'word': '—', 'steps': 0, 'i': -1, 'pattern': '—', 'matches': '—', 'shown': shown0, 'state': [0] * n,
          'queue': [], **{f'kids{k}': [] for k in range(n)}, **{f'adj{k}': [] for k in range(n)}, 'result': '—',
          'wseen': [0] * len(words), 'whit': [0] * len(words)}   # per word of the sorted list: discovered; hit by the pattern in hand
    trace, emit0 = recorder(st)
    listed = sorted(wordset)
    def emit(line, message):
        hits = st['matches'].split(', ') if st['i'] >= 0 else []
        st['wseen'] = [1 if w in st['shown'] and (w != end or st['state'][node(end)] > 0) else 0 for w in listed]
        st['whit'] = [1 if w in hits else 0 for w in listed]
        emit0(line, message)
    put = lambda col, k, v: st.update({col: [v if j == k else x for j, x in enumerate(st[col])]})
    emit(L('def ladder_length('), f'Change "{begin}" into "{end}" one letter at a time, where every word on the way must be in the list. How many words long is the shortest chain? '
         'No graph is given: only two words, a list, and a rule.')
    emit(L('words = set(words)'), f'The list becomes a set: {", ".join(sorted(wordset))}. These are the nodes. Two words are joined when they differ in exactly one letter, but nobody has listed those edges.')
    emit(L('if end not in words'), f'"{end}" is in the list, so it can be reached at all.')
    q = [(begin, 1)]
    st['queue'] = [f'{begin}:1']; put('state', node(begin), 1)
    emit(L('queue = deque([(begin, 1)])'), f'Plain BFS from here on. The queue holds (word, chain length so far); "{begin}" alone is a chain of 1.')
    emit(L('seen = {begin}'), 'seen is the visited mark: a set of words, since the nodes are not numbered.')
    seen = {begin}
    while q:
        word, steps = q.pop(0); st['queue'] = st['queue'][1:]
        st.update(cur=node(word), word=word, steps=steps, i=-1, pattern='—', matches='—')
        emit(L('word, steps = queue.popleft()'), f'Take "{word}", a chain of {steps} word{"" if steps == 1 else "s"} from "{begin}".')
        if word == end:
            st['result'] = str(steps)
            emit(L('return steps'), f'"{word}" is the target, and BFS takes words in order of distance: the shortest chain has {steps} words.')
            break
        for i in range(len(word)):
            pattern = word[:i] + '_' + word[i + 1:]
            hits = sorted(w for w in wordset if w != word and w[:i] == word[:i] and w[i + 1:] == word[i + 1:])
            new = [w for w in hits if w not in seen]
            old = [w for w in hits if w in seen]
            st.update(i=i, pattern=pattern, matches=', '.join(hits) or 'none')
            emit(L('nxt = word[:i] + ch'), f'Letter {i + 1}: {pattern}. ' + ('Try all 26 letters in the gap and look each result up in the set. ' if word == begin and i == 0 else '')
                 + ('None is a word.' if not hits else
                    (f'New: {", ".join(new)}. ' if new else '') + (f'Already seen: {", ".join(old)}.' if old else '')).strip())
            for w in new:
                seen.add(w); q.append((w, steps + 1))
                put('shown', node(w), w); put('state', node(w), 1)
                st[f'kids{node(word)}'] = st[f'kids{node(word)}'] + [node(w)]
                st['queue'] = st['queue'] + [f'{w}:{steps + 1}']
                emit(L('queue.append((nxt, steps + 1))'), f'"{w}" is a word and not seen: an edge {word} – {w} of the graph, found by generating it. Mark it and queue it with chain length {steps + 1}.')
        put('state', node(word), 2)
    for k, a in enumerate(WL_NODES):
        st[f'adj{k}'] = [j for j, b in enumerate(WL_NODES) if j > k and one_apart(a, b)]
    edges = sum(len(st[f'adj{k}']) for k in range(n))
    st.update(i=-1, pattern='—', matches='—')
    emit(L('return steps'), f'Only now is the whole graph drawn (grey): {n} words and {edges} edges. The code never built or stored it. It kept a queue and a set, '
         f'and asked "which words are one letter away?" each time it needed neighbours: 26 tries for each of the {len(begin)} letters.')
    return trace


def ladder_annotations():
    S = WL_SOURCE
    return [
        doc('deque', 'A double-ended queue: adding and removing at either end are $O(1)$.'),
        kg(doc('ladder_length', 'Word Ladder: the number of words in the shortest chain from `begin` to `end`, changing one letter at a time through words of the list; `0` when there is none. BFS over a graph that is never built.'),
           'dsa.implicit-graph', 'dsa.bfs', 'dsa.shortest-path'),
        doc('begin', 'The word to start from. It need not be in the list.'),
        doc('end', 'The word to reach. It must be in the list.'),
        doc('words', 'The allowed words: the nodes of the graph. As a set, "is this a word?" is $O(1)$.'),
        doc('queue', 'Words discovered but not yet expanded, each with the length of the chain that reached it.'),
        doc('seen', 'Every word discovered so far: the visited mark. A set, because the nodes are strings, not numbers `0` to `n - 1`.'),
        doc('word', 'The word being expanded: the nearest one still waiting.'),
        doc('steps', 'How many words the chain from `begin` to `word` holds, both included.'),
        doc('i', 'The position of the letter being changed.'),
        doc('ch', 'The letter tried at position `i`.'),
        doc('nxt', 'A candidate neighbour: `word` with one letter replaced. Most candidates are not words.'),
        kg(doc_expr(S, 'words = set(words)', 'set(words)', 'With a list, each lookup would scan every word. This one line is the difference between passing and timing out.'),
           'dsa.implicit-graph', 'dsa.visited-set'),
        doc_expr(S, 'queue = deque([(begin, 1)])', '(begin, 1)', 'The distance travels in the queue with the node. A `dist` dictionary keyed by word works as well.'),
        doc_expr(S, 'if word == end', 'word == end', 'Tested when the word is taken from the queue, so the count is the shortest: every shorter chain was taken before.'),
        kg(doc_expr(S, 'nxt = word[:i] + ch', "word[:i] + ch + word[i + 1:]", 'The neighbour function. This expression **is** the edge list: instead of storing which words touch, it generates every string one letter away and lets the set say which ones are nodes.'),
           'dsa.implicit-graph', 'dsa.bfs'),
        doc_expr(S, 'if nxt in words and nxt not in seen', 'nxt in words and nxt not in seen', 'A real node, and a new one. `word` itself comes up here too (when `ch` is its own letter) and is skipped as seen.'),
        doc_expr(S, 'seen.add(nxt)', 'seen.add(nxt)', 'Marked when queued, as in every BFS, so no word is queued twice.'),
        doc_block(S, 'for i in range(len(word))', 'queue.append((nxt, steps + 1))', 'For a word of length $L$: $26L$ candidates, each built in $O(L)$. Over $N$ words that is $O(N \\cdot 26 \\cdot L^2)$. Comparing every pair of words instead would be $O(N^2 L)$: worse when the list is long.'),
        kg(doc('open_lock', 'Open the Lock: the fewest single-click turns from all zeros to `target`, never showing a state in `deadends`; `-1` when it cannot be done. The states are never listed: each one\'s neighbours are computed from its digits.'),
           'dsa.implicit-graph', 'dsa.bfs', 'dsa.shortest-path'),
        doc('deadends', 'States the lock must never show.'),
        doc('target', 'The state to reach, as a string of digits.'),
        doc('digits', 'How many digits each dial has: 10 on the real lock, 3 in this run so the whole state space fits on screen.'),
        doc('start', 'All zeros, with as many dials as `target` has.'),
        doc('state', 'The state being expanded: the nearest one still waiting.'),
        doc('turns', 'How many moves from the start reached `state`.'),
        doc('step', 'The direction of the turn: `1` up, `-1` down.'),
        doc('d', 'The digit dial `i` shows after the turn.'),
        kg(doc_expr(S, 'seen = set(deadends)', 'set(deadends)', 'The whole treatment of blocked states. A dead end is "already seen", so it is never queued and never expanded. No second test is needed in the loop.'),
           'dsa.visited-set', 'dsa.implicit-graph'),
        doc_expr(S, 'if start in seen', 'start in seen', 'The one case the trick does not cover by itself: the start is queued without being tested.'),
        doc_expr(S, 'd = (int(state[i]) + step) % digits', '(int(state[i]) + step) % digits', 'The wrap: one up from the last digit is 0, and one down from 0 is the last digit. Python\'s `%` returns a non-negative result for `-1`.'),
        kg(doc_expr(S, 'nxt = state[:i] + str(d) + state[i + 1:]', 'state[:i] + str(d) + state[i + 1:]', 'The neighbour function: every state has exactly two neighbours per dial. A string, so it can go in a set.'),
           'dsa.implicit-graph', 'dsa.bfs'),
        doc_block(S, 'for i in range(len(state))', 'queue.append((nxt, turns + 1))', 'With $D$ dials of 10 digits there are $10^D$ states, each with $2D$ neighbours built in $O(D)$: $O(10^D \\cdot D^2)$. For the real lock, 10,000 states and 8 moves each.'),
    ]


def lock_trace(deadends, target, digits):
    """open_lock(deadends, target, digits). Per frame: cur (the node of the state taken; −1 none), state and turns;
    mark (per node: 0 unseen, 1 queued, 2 expanded, 3 a dead end); kids0 … (per node, the nodes it discovered);
    queue (as 'state:turns'); nxt (the candidate, or —) and nxtAt (its node; −1 none); test; result; seen (the code's
    seen set, sorted; [] before it exists)."""
    L = lambda t: line_of(WL_SOURCE, t, 'def open_lock(')
    at = {x: k for k, x in enumerate(LOCK_STATES)}
    N = len(LOCK_STATES)
    st = {'cur': -1, 'state': '—', 'turns': 0, 'mark': [0] * N, 'queue': [], 'nxt': '—', 'nxtAt': -1, 'test': '', 'result': '—',
          **{f'kids{i}': [] for i in range(N)}, 'seen': []}
    trace, emit0 = recorder(st)
    def emit(line, message):
        st['seen'] = sorted(seen) if seen is not None else []   # the code's seen set, once it exists
        emit0(line, message)
    seen = None
    setm = lambda x, v: [v if k == at[x] else y for k, y in enumerate(st['mark'])]
    start = '0' * len(target)
    emit(L('def open_lock('), f'A lock with {len(target)} dials of {digits} digits each, showing {start}. One move turns one dial one click, either way, and it wraps round. '
         f'Reach {target} in the fewest moves without ever showing a dead end ({", ".join(deadends)}). No list of states is given, only the rule.')
    emit(L("start = '0' * len(target)"), f'The start state is {start}. There are {digits ** len(target)} states in all; the picture leaves room for each, but the code never lists them.')
    seen = set(deadends)
    for x in deadends: st['mark'] = setm(x, 3)
    emit(L('seen = set(deadends)'), f'Put the dead ends in seen before the search begins. The check that stops a state being queued twice now also keeps the search out of them, with no extra code.')
    emit(L('if start in seen'), f'{start} is not a dead end, so there is something to search.')
    seen.add(start); st['mark'] = setm(start, 1)
    queue = [(start, 0)]; st['queue'] = [f'{a}:{b}' for a, b in queue]
    came = {}
    emit(L('queue = deque([(start, 0)])'), f'Queue {start} with 0 turns. This problem counts moves, so it starts at 0; Word Ladder counted words and started at 1.')
    while queue:
        state, turns = queue.pop(0)
        st.update(cur=at[state], state=state, turns=turns, queue=[f'{a}:{b}' for a, b in queue], nxt='—', nxtAt=-1, test='')
        emit(L('state, turns = queue.popleft()'), f'Take {state}, {turns} turn{"" if turns == 1 else "s"} from the start.')
        st['test'] = f"'{state}' == '{target}' → {state == target}"
        if state == target:
            emit(L('if state == target'), f'{state} is the target.')
            st['result'] = str(turns); st['test'] = ''
            route = [state]
            while route[-1] != start: route.append(came[route[-1]])
            emit(L('return turns'), f'{turns} turns: {" → ".join(reversed(route))}. Without the dead ends it would be 2 (00 → 10 → 11); with both blocked, BFS went the other way round dial 1, where 0 wraps to 2, '
                 f'without being told how. It expanded {sum(1 for m in st["mark"] if m == 2)} of the {digits ** len(target) - len(deadends)} open states.')
            return trace
        emit(L('if state == target'), f'{state} is not the target: generate its neighbours, two per dial.')
        for i in range(len(state)):
            for step in (1, -1):
                d = (int(state[i]) + step) % digits
                nxt = state[:i] + str(d) + state[i + 1:]
                new = nxt not in seen
                st.update(nxt=nxt, nxtAt=at[nxt], test=f"'{nxt}' not in seen → {new}")
                how = f'dial {i + 1} {"up" if step == 1 else "down"}: {state[i]} → {d}' + (' (wraps)' if abs(int(state[i]) - d) > 1 else '')
                if not new:
                    emit(L('if nxt not in seen'), f'{how} gives {nxt}, ' + ('a dead end: it was put in seen at the start. Skip it.' if nxt in deadends else 'already seen. Skip it.'))
                    continue
                emit(L('if nxt not in seen'), f'{how} gives {nxt}: not seen yet.')
                seen.add(nxt); queue.append((nxt, turns + 1)); came[nxt] = state
                st['mark'] = setm(nxt, 1); st[f'kids{at[state]}'] = st[f'kids{at[state]}'] + [at[nxt]]
                st['queue'] = [f'{a}:{b}' for a, b in queue]
                emit(L('queue.append((nxt, turns + 1))'), f'{how} gives {nxt}: new. Mark it and queue it at {turns + 1} turn{"" if turns == 0 else "s"}.')
        st['mark'] = setm(state, 2)
        st.update(nxt='—', nxtAt=-1, test='')
    return trace


def text_literal(value):
    """A string, or a list of strings, written as a math.js literal for a codeRef's codeNames."""
    if isinstance(value, str):
        return "'" + value + "'"
    return '[' + ', '.join(text_literal(v) for v in value) + ']'


def ladder_sections():
    S = lambda *a, **k: section(WL_SOURCE, *a, **k)
    return [
        S('s-setup', 'The nodes as a set; the start in the queue', 'def ladder_length(', 'seen = {begin}',
          hint='Turn the list into a set, give up if the target is not a word, then queue the start with a chain length of 1 and mark it seen.'),
        S('s-take', 'Take the nearest word; stop at the target', 'while queue', 'return steps',
          hint='Take from the front. If it is the target, its chain length is the answer.'),
        S('s-moves', 'Generate the neighbours: one letter changed', 'for i in range(len(word))', 'queue.append((nxt, steps + 1))',
          hint='For each position and each letter, build the changed word; if it is in the set and not seen, mark it and queue it one step further.',
          prompt='Explain how this loop stands in for an adjacency list: what the nodes and edges are, why the neighbours are generated rather than stored, and what one expansion costs.'),
        S('s-fail', 'The queue ran out: no chain', 'return 0', None, 'queue.append((nxt, steps + 1))',
          hint='If every reachable word was expanded without meeting the target, there is no chain.'),
        S('l-setup', 'Dead ends go into seen first', 'def open_lock(', 'queue = deque([(start, 0)])',
          hint='The start is all zeros. Put the blocked states into the seen set; if the start is one of them give up, otherwise mark it and queue it with 0 turns.'),
        S('l-take', 'Take the nearest state; stop at the target', 'while queue', 'return turns', after='def open_lock(',
          hint='Take from the front. If it is the target, its number of turns is the answer.'),
        S('l-moves', 'Generate the neighbours: one dial, one click', 'for i in range(len(state))', 'queue.append((nxt, turns + 1))',
          hint='For each dial and each direction, compute the new digit (wrapping round) and build the new state; if it is not seen, mark it and queue it one turn further.',
          prompt='Explain how arithmetic on the digits stands in for an adjacency list here, how many neighbours a state has, and why putting the dead ends in seen is all the blocking that is needed.'),
        S('l-fail', 'The queue ran out: the target is walled off', 'return -1', None, 'queue.append((nxt, turns + 1))',
          hint='If the queue empties without meeting the target, it cannot be reached.'),
    ]


def state_space_scene(header):
    trace = ladder_trace(WL_BEGIN, WL_END, WL_WORDS)
    L = lambda t, after=None: line_of(WL_SOURCE, t, after)
    n = len(WL_NODES)
    state = lambda k: f"arrayAt({tr('state')}, idx) == {k}"
    shown = f"arrayAt({tr('shown')}, idx)"
    is_end = f"idx == {WL_NODES.index(WL_END)}"
    elements = [
        # The graph as the search knows it: a word appears when it is discovered; the edges drawn are who found whom.
        # The last frame adds every edge the rule defines, in grey.
        {'id': 'graph', 'type': 'graph', 'label': 'discovered so far', 'lengthExpr': str(n), 'itemType': 'string', 'valueExpr': shown,
         'positionExpr': ["dataTable('wlNodes', idx, 'x')", "dataTable('wlNodes', idx, 'y')", '0'],
         'nodeShape': 'rect', 'nodeWidth': 1.35, 'nodeHeight': 0.8, 'nodeCornerRadius': 0.3, 'valueLabel': 'inside', 'showIndices': False,
         'axisLabels': 'plane',
         'colorExpr': f"idx == {tr('cur')} ? '{GOLD}' : ({state(1)} ? '#e67db0' : ({state(2)} ? '#77bfae' : ({is_end} ? '#b69bea' : '#1f2937')))",
         'connectTo': [
             {'indexExpr': "dataTable('trace', frame, concat('adj', idx))", 'pinned': True, 'bendExpr': '0', 'color': '#5a6b80'},
             {'indexExpr': "dataTable('trace', frame, concat('kids', idx))", 'pinned': True, 'arrow': True, 'bendExpr': '0',
              'color': '#77bfae', 'highlightExpr': 'true'}]},
        # What the problem actually hands over: a list of words. No edges.
        {'id': 'words', 'type': 'array', 'label': 'words', 'codeSymbol': 'words', 'labelSide': 'left', 'itemType': 'text', 'origin': [-4.6, -0.6, 0],
         'cellSize': 1.3, 'fontSize': 15, 'axisLabels': 'plane', 'showIndices': False, 'values': sorted(WL_WORDS),
         'colorExpr': f"arrayAt({tr('wseen')}, idx) == 1 ? '#77bfae' : ''",
         'highlightExpr': f"arrayAt({tr('whit')}, idx) == 1"},
        {'id': 'queue', 'type': 'array', 'label': 'queue', 'codeSymbol': 'queue', 'labelSide': 'left', 'itemType': 'text', 'origin': [-4.6, -2.2, 0],
         'cellSize': 1.6, 'fontSize': 15, 'axisLabels': 'plane', 'showIndices': False, 'color': '#e67db0',
         'lengthExpr': f"arrayCount({tr('queue')})", 'valueExpr': f"arrayAt({tr('queue')}, idx)",
         'highlightExpr': f"idx == arrayCount({tr('queue')}) - 1 and {tr('line')} == {L('queue.append((nxt, steps + 1))')}"},
        label('word', f"concat('word = ', {tr('word')})", ['graph', tr('cur')], L('word, steps = queue.popleft()'), 'state-space'),
        label('steps', f"{tr('cur')} < 0 ? 'steps: —' : concat('steps = ', {tr('steps')})", None, L('word, steps = queue.popleft()'), 'state-space'),
        {**label('pattern', f"concat('one letter changed: ', {tr('pattern')})", None, L('nxt = word[:i] + ch'), 'state-space'),
         'highlightExpr': f"{tr('i')} >= 0"},
        {**label('matches', f"concat('in words: ', {tr('matches')})", None, L('if nxt in words and nxt not in seen'), 'state-space'),
         'highlightExpr': f"{tr('i')} >= 0"},
        label('result', f"concat('result: ', {tr('result')})", None, L('return steps'), 'state-space'),
    ]
    # The lock step: all 16 states laid out by their dials; arrows are who discovered whom.
    ltrace = lock_trace(LOCK_DEAD, LOCK_TARGET, LOCK_DIGITS)
    lk = lambda col: f"dataTable('lock', frame, '{col}')"
    LL = lambda t: line_of(WL_SOURCE, t, 'def open_lock(')
    m = f"arrayAt({lk('mark')}, idx)"
    target_at = LOCK_STATES.index(LOCK_TARGET)
    lock_elements = [
        {'id': 'graph', 'type': 'graph', 'label': 'every state (never stored)', 'lengthExpr': str(len(LOCK_STATES)), 'itemType': 'string',
         'valueExpr': "dataTable('lockNodes', idx, 'name')",
         'positionExpr': ["dataTable('lockNodes', idx, 'x')", "dataTable('lockNodes', idx, 'y')", '0'],
         'nodeShape': 'rect', 'nodeWidth': 1.2, 'nodeHeight': 0.8, 'nodeCornerRadius': 0.3, 'valueLabel': 'inside', 'showIndices': False,
         'axisLabels': 'plane',
         'colorExpr': f"idx == {lk('cur')} ? '{GOLD}' : (idx == {lk('nxtAt')} ? '#e5a65c' : ({m} == 3 ? '#e06c75' : ({m} == 1 ? '#e67db0' : ({m} == 2 ? '#77bfae' : (idx == {target_at} ? '#b69bea' : '#1f2937')))))",
         'connectTo': {'indexExpr': "dataTable('lock', frame, concat('kids', idx))", 'pinned': True, 'arrow': True, 'bendExpr': '0',
                       'color': '#77bfae', 'highlightExpr': 'true'}},
        {'id': 'queue', 'type': 'array', 'label': 'queue', 'codeSymbol': 'queue', 'labelSide': 'left', 'itemType': 'text', 'origin': [-4.4, -2.2, 0],
         'cellSize': 1.5, 'fontSize': 15, 'axisLabels': 'plane', 'showIndices': False, 'color': '#e67db0',
         'lengthExpr': f"arrayCount({lk('queue')})", 'valueExpr': f"arrayAt({lk('queue')}, idx)",
         'highlightExpr': f"idx == arrayCount({lk('queue')}) - 1 and {lk('line')} == {LL('queue.append((nxt, turns + 1))')}"},
        label('state', f"concat('state = ', {lk('state')})", ['graph', lk('cur')], LL('state, turns = queue.popleft()'), 'state-space'),
        label('turns', f"{lk('cur')} < 0 ? 'turns: —' : concat('turns = ', {lk('turns')})", None, LL('state, turns = queue.popleft()'), 'state-space'),
        label('target', f"'target = {LOCK_TARGET},  dead ends: {', '.join(LOCK_DEAD)}'", ['graph', str(target_at)], LL('def open_lock('), 'state-space'),
        label('nxt', f"concat('nxt = ', {lk('nxt')})", ['graph', lk('nxtAt')], LL('nxt = state[:i]'), 'state-space'),
        {**label('test', f"equalText({lk('test')}, '') ? '—' : {lk('test')}", None, LL('if nxt not in seen'), 'state-space'),
         'highlightExpr': f"not equalText({lk('test')}, '')"},
        label('result', f"concat('result: ', {lk('result')})", None, LL('return turns'), 'state-space'),
    ]
    return run_scene('state-space', 'The graph is not given (state-space search)', header, f"""**Signal:** "the fewest moves to turn X into Y", where a move is a small change: one letter, one dial click, one slide of a tile, one pour. No nodes or edges appear in the problem, and yet it is a shortest-path question.

Most graph problems in interviews do not look like graphs. The skill is to **see the graph**, and it always takes the same four answers:

| Question | Word Ladder | Open the Lock | Sliding Puzzle |
| --- | --- | --- | --- |
| What is a **state** (a node)? | a word | the four dials, e.g. `"0201"` | the board |
| What is a **move** (an edge)? | change one letter | turn one dial one click | slide a tile into the gap |
| **Start** and **goal**? | `begin`, `end` | `"0000"`, the target | the given board, the solved one |
| What is **not allowed**? | words not in the list | the dead ends | nothing |

Once those are answered, the code is BFS with two changes. There is no adjacency list: a **neighbour function** generates the states one move away, and they are checked as they are made. And the visited mark is a **set of states**, because the nodes are strings or tuples, not numbers 0 to n − 1.

**This run** is Word Ladder: from **{WL_BEGIN}** to **{WL_END}** through the words {", ".join(sorted(WL_WORDS))}. Watch the picture: it starts with only the two given words, and each word **appears when the search discovers it**. The arrows show who found whom. For each word taken from the queue, the code blanks one letter at a time, tries all 26 letters in the gap, and asks the set whether the result is a word. The last frame draws, in grey, the whole graph the rule defines; the code never built it.

**Second step, Open the Lock.** Here there is not even a list: a state is the string of digits the dials show, and its neighbours come from arithmetic (one dial, one click up or down, wrapping round). The run uses two dials of three digits so that all 9 states fit on screen, laid out by their dials. The target is 11, and both states on the short ways to it, 01 and 10, are dead ends. Two things to watch: the dead ends are put into `seen` **before** the search, so the ordinary "not seen" test keeps the search out of them with no extra code; and the count starts at 0, because this problem counts moves, not states.

**Why generate instead of build?** Comparing every pair of words to build the edges first costs O(N² · L). Generating 26 · L candidates per word costs O(N · 26 · L²), which wins when the list is long. For the lock or a puzzle there is no list at all: the states exist only as a rule, and there can be far too many to list (10,000 lock settings, 362,880 puzzle boards), so generating on demand is the only way.

**Pitfalls:**
- **Put everything that matters in the state.** If the same position can be worth more or less depending on what you carry (keys held, walls you may still break, fuel left), the state is the pair: `(position, keys)`. Marking only the position visited loses the better route.
- **Make states hashable:** strings and tuples, not lists.
- **Mark when queued**, as in every BFS.
- **Count what is asked:** this problem counts words in the chain (start at 1); most count moves (start at 0).

**Variations:**
- **Blocked states** (Open the Lock): put the dead ends in `seen` before starting.
- **Bidirectional BFS:** search from both ends and stop where they meet; with a large branching factor it explores far fewer states.
- **Weighted moves:** the same idea with Dijkstra instead of BFS, or A* when the distance left can be estimated (the Sliding Puzzle).

**Cost:** O(states × moves per state × cost of making a move). Here O(N · 26 · L²).

**Practice:** Word Ladder, Open the Lock, Minimum Genetic Mutation, Sliding Puzzle, Shortest Path to Get All Keys, Water and Jug Problem.""",
        'Explain how to recognise a graph that is not given: name the state, the move, the start and goal, and what is not allowed. Then explain how a neighbour function replaces the adjacency list and a set of states replaces the visited array. Ask the learner to predict which words each blanked pattern finds, and to model another problem (a puzzle, a grid with keys) by naming its states and moves. In the lock step, explain how arithmetic on the digits generates the neighbours, why putting the dead ends in seen before the search is all the blocking needed, and why this count starts at 0 where Word Ladder started at 1. Ask which states the start can reach in one move.',
        'word_ladder.py', WL_SOURCE, trace, elements, sections=ladder_sections(), annotations=ladder_annotations(),
        data={'wlNodes': [{'x': x, 'y': y} for x, y in WL_POS],
              # The middle column sits higher, so an arrow between the outer columns (a dial wrapping round) passes under it.
              'lockNodes': [{'name': x, 'x': -5.2 + 2.2 * (k % 3), 'y': 3.4 - 1.5 * (k // 3) + (0.6 if k % 3 == 1 else 0)} for k, x in enumerate(LOCK_STATES)]},
        first={'title': 'Word Ladder: generate the neighbours', 'description': 'BFS over words; each word appears when it is discovered.'},
        names={'begin': text_literal(WL_BEGIN), 'end': text_literal(WL_END), 'words': text_literal(sorted(set(WL_WORDS)))},
        more=[{'id': 'lock', 'title': 'Open the Lock: states from arithmetic, dead ends in seen',
               'description': 'Two dials of three digits; both short ways to the target are blocked.', 'table': 'lock', 'trace': ltrace, 'elements': lock_elements,
               'names': {'target': text_literal(LOCK_TARGET), 'start': text_literal('0' * len(LOCK_TARGET)), 'digits': str(LOCK_DIGITS),
                         'deadends': text_literal(LOCK_DEAD)}}])


# ── 6. Is there a cycle? DFS with three states on a directed graph, then DFS that skips its parent on an undirected one ──
CYCLE_SOURCE = """from collections import deque

def has_cycle(n, adj):
    state = [0] * n  # 0 new, 1 on the path, 2 done

    def dfs(u):
        state[u] = 1
        for v in adj[u]:
            if state[v] == 1:
                return True
            if state[v] == 0 and dfs(v):
                return True
        state[u] = 2
        return False

    for u in range(n):
        if state[u] == 0 and dfs(u):
            return True
    return False

def has_cycle_undirected(n, adj):
    visited = [False] * n

    def dfs(u, parent):
        visited[u] = True
        for v in adj[u]:
            if v == parent:
                continue
            if visited[v] or dfs(v, u):
                return True
        return False

    for u in range(n):
        if not visited[u] and dfs(u, -1):
            return True
    return False

def has_cycle_kahn(n, adj):
    indeg = [0] * n
    for u in range(n):
        for v in adj[u]:
            indeg[v] += 1
    queue = deque(u for u in range(n) if indeg[u] == 0)
    taken = 0
    while queue:
        u = queue.popleft()
        taken += 1
        for v in adj[u]:
            indeg[v] -= 1
            if indeg[v] == 0:
                queue.append(v)
    return taken < n"""
# Directed, in two pieces as seen from 0: the search from 0 (0 → 1 → 2) finds nothing, so the loop over the nodes
# must start a second one at 3. There 3 → 2 reaches a node the first search finished (not a cycle) before
# 3 → 4 → 5 → 3 closes one.
CYC_N, CYC_EDGES = 6, [(0, 1), (1, 2), (3, 2), (3, 4), (4, 5), (5, 3)]
CYC_POS = [(-5.6, 2.0), (-3.6, 3.3), (-1.6, 3.3), (-3.6, 0.7), (-1.6, 0.7), (-2.6, -0.8)]
# Undirected, two pieces: 0 – 1 – 2 is a tree (the walk back to the parent is not a cycle), and the cycle
# 3 – 4 – 5 – 3 is in the piece only a second search reaches.
UND_N, UND_EDGES = 6, [(0, 1), (1, 2), (3, 4), (4, 5), (5, 3)]


def cycle_trace(n, edges, directed):
    """DFS cycle detection. Per frame: u (the call running, −1 none), v and vi (the neighbour and its place in
    adj[u], −1 none), adjU and vTip; state (directed: 0 new, 1 on the path, 2 done; undirected: 0/1 visited, with
    on-path nodes as 1 too) and path (the nodes of the calls not yet returned); parent (undirected); visited
    (undirected: the code's visited, state == 1); checkText;
    calls (call-site lines); kids0 … (the DFS tree); cyc (the edges of the cycle found, as [u, v] pairs) and
    result."""
    fn = 'def has_cycle(' if directed else 'def has_cycle_undirected('
    lines = CYCLE_SOURCE.split('\n')
    def L(text, after=None):
        # The line holding text inside this function; after (a text) starts the search at the line holding it.
        i = next(k for k, l in enumerate(lines) if fn in l)
        if after: i = next(k for k, l in enumerate(lines) if k >= i and after in l)
        return next(k + 1 for k, l in enumerate(lines) if k >= i and text in l)
    adj = [[] for _ in range(n)]
    for a, b in edges:
        adj[a].append(b)
        if not directed: adj[b].append(a)
    adj = [a if directed else sorted(a) for a in adj]
    st = {'u': -1, 'v': -1, 'vi': -1, 'adjU': [], 'vTip': '', 'state': [0] * n, 'path': [], 'parent': -1, 'checkText': 'check: —',
          'calls': [], **{f'kids{i}': [] for i in range(n)}, 'cyc': [], 'result': '—', **({} if directed else {'visited': [False] * n})}
    trace, emit0 = recorder(st)
    def emit(line, message, tip=True):
        st['vTip'] = loop_tip(adj[st['u']], st['vi']) if st['u'] >= 0 and tip else ''
        if not directed:
            st['visited'] = [x == 1 for x in st['state']]   # the code's visited
        emit0(line, message)
    setstate = lambda i, k: [k if j == i else x for j, x in enumerate(st['state'])]
    emit(L('state = [0]' if directed else 'visited = [False]'), 'Every node starts new.' if directed else 'No node visited yet.')

    def dfs(u, parent, site):
        st['path'] = st['path'] + [u]; st['calls'] = st['calls'] + [site]
        st.update(u=u, v=-1, vi=-1, adjU=adj[u], parent=parent, checkText='check: —')
        st['state'] = setstate(u, 1)
        emit(L('state[u] = 1' if directed else 'visited[u] = True'),
             f'Visit {u}: it is on the current path now.' if directed else f'Visit {u}' + (f', reached from {parent}.' if parent >= 0 else '.'))
        for vi, v in enumerate(adj[u]):
            st.update(u=u, v=v, vi=vi, adjU=adj[u], parent=parent)
            emit(L('for v in adj[u]'), f'Edge {u} → {v}.' if directed else f'Edge {u} – {v}.')
            if directed:
                on_path, new = st['state'][v] == 1, st['state'][v] == 0
                st['checkText'] = (f'state[{v}] = 1: on the path' if on_path else f'state[{v}] = {st["state"][v]}: ' + ('new' if new else 'done, no loop through it'))
                emit(L('if state[v] == 1'), f'{v} is on the current path: {u} → {v} leads back into it. A cycle!' if on_path
                     else (f'{v} is new.' if new else f'{v} is done: everything reachable from it was explored and returned (maybe by an earlier search), so this edge closes no loop.'))
                if on_path: return close(u, v)
                if not new: continue
                st['checkText'] = f'state[{v}] == 0: explore {v}'
                emit(L('if state[v] == 0 and dfs(v)'), f'Go deeper: call dfs({v}).')
                st[f'kids{u}'] = st[f'kids{u}'] + [v]
                if dfs(v, u, L('if state[v] == 0 and dfs(v)')): return unwind(u)
            else:
                if v == parent:
                    st['checkText'] = f'{v} is the parent: skip'
                    emit(L('if v == parent'), f'{v} is where {u} was reached from: the same edge walked back, not a cycle. Skip it.')
                    emit(L('continue'), 'Next neighbour.')
                    continue
                seen = st['state'][v] == 1
                st['checkText'] = f'visited[{v}] = True: a second way in' if seen else f'visited[{v}] = False: explore it'
                emit(L('if visited[v] or dfs(v, u)'), f'{v} was visited already, and not through this edge: a second way to reach it. A cycle!' if seen
                     else f'{v} is new: call dfs({v}, {u}).')
                if seen: return close(u, v)
                st[f'kids{u}'] = st[f'kids{u}'] + [v]
                if dfs(v, u, L('if visited[v] or dfs(v, u)')): return unwind(u)
        st.update(u=u, v=-1, vi=-1, adjU=adj[u], parent=parent, checkText='check: —')
        if directed:
            st['state'] = setstate(u, 2)
            emit(L('state[u] = 2'), f'Every edge out of {u} is explored: {u} is done.')
        emit(L('return False'), f'dfs({u}) found no cycle below {u}.')
        st['path'] = st['path'][:-1]; st['calls'] = st['calls'][:-1]
        back = st['path'][-1] if st['path'] else -1
        st.update(u=back, v=-1, vi=-1, adjU=adj[back] if back >= 0 else [])
        return False

    def close(u, v):
        # The cycle: the path from v down to u, then the edge u → v.
        p = st['path']; loop = p[p.index(v):]
        st['cyc'] = [[loop[k], loop[k + 1]] for k in range(len(loop) - 1)] + [[u, v]]
        emit(L('return True'), f'The cycle: {(" → " if directed else " – ").join(map(str, loop + [v]))}. Return True.')
        st['path'] = st['path'][:-1]; st['calls'] = st['calls'][:-1]
        return True

    def unwind(u):
        st.update(u=u, v=-1, vi=-1, adjU=adj[u])
        emit(L('return True', 'dfs(v)' if directed else 'dfs(v, u)'), f'dfs({u}) passes True back up.')
        st['path'] = st['path'][:-1]; st['calls'] = st['calls'][:-1]
        return True

    for s0 in range(n):
        st.update(u=-1, v=-1, vi=-1, adjU=[], checkText='check: —')
        if st['state'][s0]:
            st['checkText'] = (f'state[{s0}] = {st["state"][s0]}: not new' if directed else f'visited[{s0}] = True')
            st['u'] = s0   # the loop's u, which the check reads
            emit(L('if state[u] == 0 and dfs(u)' if directed else 'if not visited[u] and dfs(u, -1)'),
                 f'{s0} was reached by an earlier search, which found no cycle through it: no new search from it.', tip=False)
            continue
        emit(L('for u in range(n)'), f'Start a search from {s0}.' if s0 == 0 else
             f'{s0} is still new: the earlier search never reached it. The graph is in pieces, so start another search from {s0}.')
        if dfs(s0, -1, L('dfs(u)' if directed else 'dfs(u, -1)', 'for u in range(n)')):
            st.update(u=-1, v=-1, vi=-1, adjU=[], result='True')
            emit(L('return True', 'for u in range(n)'), 'There is a cycle. O(V + E): each node and edge is looked at once.')
            return trace, adj
    st['result'] = 'False'
    emit(L('return False', 'for u in range(n)'), 'No cycle.')
    return trace, adj


def kahn_cycle_trace(n, edges):
    """Cycle check by indegree counting (Kahn). Per frame: u, v, vi, adjU, vTip as in the DFS runs; indeg, queue,
    taken (how many nodes came off the queue) and removed (which); checkText; left, 1 on the last frames, when the
    nodes never taken (and the edges among them) are the ones on or behind a cycle; result."""
    L = lambda t, a=None: line_of(CYCLE_SOURCE, t, a or 'def has_cycle_kahn(')
    adj = [[] for _ in range(n)]
    for a, b in edges: adj[a].append(b)
    st = {'u': -1, 'v': -1, 'vi': -1, 'adjU': [], 'vTip': '', 'indeg': [0] * n, 'queue': [], 'taken': 0, 'removed': [],
          'checkText': 'check: —', 'left': 0, 'counted': [], 'used': [], 'result': '—'}
    trace, emit0 = recorder(st)
    def emit(line, message):
        st['vTip'] = loop_tip(adj[st['u']], st['vi']) if st['u'] >= 0 else ''
        emit0(line, message)
    emit(L('indeg = [0] * n'), 'indeg[v] counts the edges coming into v: the things v still waits for.')
    for u in range(n):
        for vi, v in enumerate(adj[u]):
            st['indeg'] = [x + 1 if i == v else x for i, x in enumerate(st['indeg'])]
            st['counted'] = st['counted'] + [[u, v]]
            st.update(u=u, v=v, vi=vi, adjU=adj[u])
            emit(L('indeg[v] += 1'), f'Edge {u} → {v}: indeg[{v}] = {st["indeg"][v]}.')
    st.update(u=-1, v=-1, vi=-1, adjU=[])
    st['queue'] = [u for u in range(n) if st['indeg'][u] == 0]
    emit(L('queue = deque('), f'Nodes with nothing coming in can go first: {", ".join(map(str, st["queue"]))}.')
    emit(L('taken = 0'), 'taken counts the nodes that come off the queue.')
    while st['queue']:
        emit(L('while queue'), f'The queue holds {", ".join(map(str, st["queue"]))}.')
        u = st['queue'][0]; st['queue'] = st['queue'][1:]
        st.update(u=u, v=-1, vi=-1, adjU=adj[u], checkText='check: —')
        emit(L('u = queue.popleft()'), f'Take {u}: everything it waits for is done.')
        st['taken'] += 1; st['removed'] = st['removed'] + [u]
        emit(L('taken += 1'), f'taken = {st["taken"]}.')
        for vi, v in enumerate(adj[u]):
            st.update(v=v, vi=vi)
            emit(L('for v in adj[u]', 'taken += 1'), f'Edge {u} → {v}.')
            st['indeg'] = [x - 1 if i == v else x for i, x in enumerate(st['indeg'])]
            st['used'] = st['used'] + [[u, v]]
            emit(L('indeg[v] -= 1'), f'{u} is done, so {v} waits for one thing fewer: indeg[{v}] = {st["indeg"][v]}.')
            free = st['indeg'][v] == 0
            st['checkText'] = f'indeg[{v}] = {st["indeg"][v]}: ' + ('free, queue it' if free else 'still waiting')
            emit(L('if indeg[v] == 0'), f'{v} has nothing left to wait for.' if free else f'{v} still waits for {st["indeg"][v]} more.')
            if free:
                st['queue'] = st['queue'] + [v]
                emit(L('queue.append(v)'), f'Queue {v}.')
        st.update(v=-1, vi=-1, checkText='check: —')
    left = [u for u in range(n) if u not in st['removed']]
    st.update(u=-1, adjU=[], left=1, result='True' if left else 'False')
    emit(L('while queue'), 'The queue is empty.' + (f' {", ".join(map(str, left))} never got free: each still waits on another node that waits too.' if left else ''))
    emit(L('return taken < n'), f'taken = {st["taken"]} < {n}: there is a cycle. Every node never taken lies on a cycle or behind one (2 only waits on 3).'
         if left else f'taken = {n}: every node got free, no cycle.')
    return trace, adj


def cycle_sections():
    """cycle.py's teaching structure: each function split into the steps of its idea."""
    S = lambda *a, **k: section(CYCLE_SOURCE, *a, **k)
    D, U, K = 'def has_cycle(', 'def has_cycle_undirected(', 'def has_cycle_kahn('
    return [
        S('d-init', 'Every node starts new', 'def has_cycle(', 'state = [0]',
          hint='Keep one of three states per node: new, on the current path, or done. All start new.'),
        S('d-enter', 'Enter u: it joins the path', 'def dfs(u)', 'state[u] = 1', D,
          hint='When the search arrives at u, mark it as on the current path.'),
        S('d-edges', 'Follow each edge out of u', 'for v in adj[u]', ('return True', 'and dfs(v)'), D,
          hint='For each neighbour: one already on the path closes a loop; a new one is explored deeper, passing True back up.',
          prompt='Explain this loop over the edges of u: why reaching a node that is on the current path means a cycle, why a node that is done does not, and why the result of the deeper call is passed straight back.'),
        S('d-leave', 'Leave u: it is done', 'state[u] = 2', 'return False', D,
          hint='Once every edge out of u is explored, mark u done: no cycle passes through it.'),
        S('d-roots', 'Start a search from every new node', 'for u in range(n)', 'return False', D,
          hint='The graph may be in pieces: start a search from every node not reached yet.'),
        S('u-init', 'Nothing visited yet', 'def has_cycle_undirected(', 'visited = [False]',
          hint='Undirected edges need only visited or not, plus where each visit came from.'),
        S('u-edges', 'Visit u, skipping the edge back', 'def dfs(u, parent)', 'return False', U,
          hint='Every edge runs both ways: skip the one back to the parent; any other visited neighbour is a second way in.',
          prompt='Explain why the edge back to the parent must be skipped in an undirected graph, and why any other visited neighbour means a cycle.'),
        S('u-roots', 'Start from every unvisited node', 'for u in range(n)', 'return False', U,
          hint='Search each piece of the graph, starting with no parent.'),
        S('k-count', 'Count incoming edges', 'def has_cycle_kahn(', 'indeg[v] += 1', K,
          hint='For every node, count the edges that point at it: the things it waits for.'),
        S('k-queue', 'Queue the free nodes', 'queue = deque(', 'taken = 0', K,
          hint='Nodes that wait for nothing can be taken now; count how many get taken.'),
        S('k-take', 'Take a node, free its neighbours', 'while queue', 'queue.append(v)', K,
          hint='Take a free node; each edge out of it is one wait fewer for its target, which is queued once it waits for nothing.',
          prompt='Explain this loop: why taking u lowers the indegree of each node it points to, and why a node on a cycle can never reach 0.'),
        S('k-verdict', 'Some node never freed: a cycle', 'return taken < n', None, K,
          hint='If not every node was taken, the ones left wait on each other in a loop.'),
    ]


def cycle_annotations():
    """The Code panel's hover docs for cycle.py. Its three functions reuse u, v and dfs, so those are documented per function."""
    S = CYCLE_SOURCE
    lines = S.split('\n')
    D, U, K = 'def has_cycle(', 'def has_cycle_undirected(', 'def has_cycle_kahn('
    span = {D: (line_of(S, D), line_of(S, U) - 1), U: (line_of(S, U), line_of(S, K) - 1), K: (line_of(S, K), len(lines))}

    def name(fn, n, text):
        a, b = span[fn]
        return {'name': n, 'line': a, 'endLine': b, 'text': text}

    def expr(fn, line_text, snippet, text):
        line = line_of(S, line_text, fn)
        col = lines[line - 1].index(snippet)
        return {'line': line, 'col': col, 'endCol': col + len(snippet), 'text': text}

    def block(fn, start, end, text):
        a = line_of(S, start, fn)
        return {'line': a, 'endLine': next(i + 1 for i in range(a - 1, len(lines)) if end in lines[i]), 'text': text}

    return [
        doc('deque', 'A double-ended queue: adding and removing at either end are $O(1)$.'),
        doc('has_cycle', 'Whether a directed graph has a cycle, by DFS with three states per node. '
            '$O(V + E)$ time, $O(V)$ space for the states and the recursion.'),
        doc('has_cycle_undirected', 'Whether an undirected graph has a cycle, by DFS that skips the edge back to the parent. $O(V + E)$ time.'),
        kg(doc('has_cycle_kahn', 'Whether a directed graph has a cycle, with no recursion: peel off nodes that wait for nothing (Kahn\'s algorithm) '
            'and see whether any are left. $O(V + E)$ time.'),
           'dsa.kahn', 'dsa.graph-cycle-detection'),
        doc('n', 'How many nodes the graph has, numbered `0` to `n - 1`.'),
        doc('adj', 'The adjacency list: `adj[u]` lists the nodes `u` has an edge to. In an undirected graph each edge is listed under both ends.'),
        kg(doc('state', 'One state per node: `0` new, `1` on the current path (pink), `2` done (teal). Three states, because a node '
            'reached again counts as a cycle only if it is still on the path.'),
           'dsa.three-state-dfs', 'dsa.graph-cycle-detection'),
        doc('visited', 'Whether each node has been reached. Undirected edges need no third state: the parent check does that job.'),
        doc('parent', 'The node this call came from, so the edge back to it is not taken for a cycle. `-1` for a start node.'),
        doc('indeg', 'Each node\'s indegree: how many edges point at it that are still in play, the things it still waits for.'),
        doc('queue', 'Nodes whose indegree has reached `0`: free to be taken, oldest first.'),
        doc('taken', 'How many nodes have been taken from the queue so far.'),
        name(D, 'dfs', 'Explores everything reachable from `u`, and returns `True` as soon as an edge leads back onto the current path. '
             'Nested, so it uses `state` and `adj` without taking them as arguments.'),
        name(U, 'dfs', 'Explores everything reachable from `u`, and returns `True` as soon as it finds a second way into a visited node.'),
        name(D, 'u', 'The node being explored, or in the loop at the bottom, a node to start a search from.'),
        name(U, 'u', 'The node being explored, or in the loop at the bottom, a node to start a search from.'),
        name(K, 'u', 'While counting, each node in turn; in the main loop, the free node just taken from the queue.'),
        name(D, 'v', 'A node `u` has an edge to.'),
        name(U, 'v', 'A neighbour of `u`. The edges run both ways, so one of them is the parent.'),
        name(K, 'v', 'A node `u` points to: its indegree counts the edge `u → v`.'),
        expr(D, 'state = [0] * n', '[0] * n', 'Every node starts new.'),
        expr(D, 'state[u] = 1', 'state[u] = 1', '`u` joins the current path: the chain of calls still running.'),
        kg(expr(D, 'if state[v] == 1', 'state[v] == 1', '`v` is on the current path, an ancestor of `u` in this search. The edge `u → v` leads back '
             'into the path, so the path loops: a cycle.'),
           'dsa.back-edge', 'dsa.three-state-dfs', 'dsa.graph-cycle-detection'),
        expr(D, 'if state[v] == 0 and dfs(v)', 'state[v] == 0 and dfs(v)', 'Goes deeper only into a new node, and `and` stops `dfs` from running '
             'otherwise. A done node (`2`) is skipped: everything past it was searched and holds no cycle, so `3 → 2` is no cycle.'),
        expr(D, 'state[u] = 2', 'state[u] = 2', 'Every edge out of `u` is explored and none closed a loop: `u` leaves the path, done. '
             'Leaving it `1` would report false cycles (an edge into it later, like `3 → 2`, would look like a way back into the path). '
             'Resetting it to `0` stays correct but explores the same nodes again from every way in: exponential in the worst case. '
             '`2` is the memo that keeps the search $O(V + E)$.'),
        expr(D, 'if state[u] == 0 and dfs(u)', 'state[u] == 0 and dfs(u)', 'A new search only from a node no earlier search reached. The graph '
             'may be in pieces, and a cycle may sit in a piece the first search never reaches.'),
        kg(expr(U, 'if v == parent', 'v == parent', 'The edge just walked, seen from its other end. Without this skip, every edge would look like a '
             'two-node cycle. Two edges joining the same pair are still caught with a list: the parent meets the child a second '
             'time, already visited. They are **missed** when neighbours are kept in a set (the doubled edge is stored once); '
             'the robust form skips the **edge** just used (its id), not the parent node.'),
           'dsa.skip-parent', 'dsa.undirected-graph'),
        expr(U, 'if visited[v] or dfs(v, u)', 'visited[v]', 'Visited, and not the parent: `v` was already reached another way, so this edge '
             'makes a second way in, which closes a loop.'),
        expr(U, 'if visited[v] or dfs(v, u)', 'dfs(v, u)', 'Goes deeper with `u` as the parent, so the edge back to `u` is skipped there.'),
        kg(expr(U, 'if not visited[u] and dfs(u, -1)', 'dfs(u, -1)', '`-1` is no node, so a start node has no edge to skip.'),
           'dsa.sentinel', 'dsa.skip-parent'),
        block(K, 'for u in range(n)', 'indeg[v] += 1', 'Each edge `u → v` adds one to `indeg[v]`. Every edge is looked at once: $O(V + E)$.'),
        expr(K, 'queue = deque(', 'u for u in range(n) if indeg[u] == 0', 'The nodes with no incoming edge: they wait for nothing, so they can go first.'),
        expr(K, 'indeg[v] -= 1', 'indeg[v] -= 1', '`u` is taken, so its edge to `v` no longer counts: `v` waits for one fewer.'),
        expr(K, 'if indeg[v] == 0', 'indeg[v] == 0', 'The last thing `v` waited for is gone: queue it. A count reaches `0` only once, so no node is queued twice. '
             'On a cycle each node waits on the one before it, so its count never gets there.'),
        kg(expr(K, 'return taken < n', 'taken < n', 'Fewer taken than there are nodes: the rest lie on a cycle, or wait on a node that does.'),
           'dsa.kahn', 'dsa.graph-cycle-detection'),
    ]


def cycle_scene(header):
    dtrace, dadj = cycle_trace(CYC_N, CYC_EDGES, True)
    utrace, uadj = cycle_trace(UND_N, UND_EDGES, False)
    LD = lambda t: line_of(CYCLE_SOURCE, t, 'def has_cycle(')
    LU = lambda t: line_of(CYCLE_SOURCE, t, 'def has_cycle_undirected(')

    def elements(c, directed, LL):
        on = lambda k: f"arrayAt({c('state')}, idx) == {k}"
        cur = f"(idx == {c('u')} and to == {c('v')})" + ('' if directed else f" or (idx == {c('v')} and to == {c('u')})")
        incyc = "keyIndex(" + c('cyc') + ", [idx, to]) >= 0" + ('' if directed else " or keyIndex(" + c('cyc') + ", [to, idx]) >= 0")
        done_col = "'#77bfae'"
        return [
            {'id': 'graph', 'type': 'graph', 'label': 'graph', 'lengthExpr': str(CYC_N), 'valueExpr': 'idx',
             'positionExpr': ["dataTable('cycNodes', idx, 'x')", "dataTable('cycNodes', idx, 'y')", '0'],
             'nodeShape': 'rect', 'nodeWidth': 0.8, 'nodeHeight': 0.8, 'nodeCornerRadius': 0.4, 'valueLabel': 'inside', 'showIndices': False,
             'colorExpr': f"idx == {c('u')} ? '{GOLD}' : (keyIndex({c('path')}, idx) >= 0 ? '#e67db0' : ({on(2) if directed else on(1)} ? {done_col} : ''))",
             # Every edge; the one being looked at gold, the cycle's edges red once found.
             'connectTo': {'indexExpr': f"dataTable('{'cycNodes' if directed else 'undNodes'}', idx, 'adj')", 'pinned': True, 'arrow': directed,
                           'bendExpr': '0.12' if directed else '0', 'color': '#7f93aa',
                           'colorExpr': f"{incyc} ? '#e06c75' : ({cur} ? '{GOLD}' : '')", 'highlightExpr': f"{incyc} or {cur}"}},
            {'id': 'adj-u', 'type': 'array', 'label': 'adj[u]', 'codeSymbol': 'adj[u]', 'labelSide': 'left', 'origin': [3.4, 3.0, 0],
             'cellSize': 1.1, 'fontSize': 16, 'indexFontSize': 10, 'axisLabels': 'plane',
             'lengthExpr': f"arrayCount({c('adjU')})", 'valueExpr': f"arrayAt({c('adjU')}, idx)", 'highlightExpr': f"idx == {c('vi')}",
             'connectTo': {'object': 'graph', 'indexExpr': 'value', 'pinned': True, 'arrow': True, 'color': '#8aa0b8', 'highlightExpr': f"idx == {c('vi')}"},
             'markers': [{'type': 'step_marker', 'indexName': 'v', 'indexExpr': c('vi'), 'valueExpr': c('v'), 'visibleExpr': f"{c('vi')} >= 0", 'color': GOLD}]},
            {'id': 'state' if directed else 'visited', 'type': 'array', 'label': 'state' if directed else 'visited', 'labelSide': 'left',
             'origin': [-2.4, -2.4, 0], 'cellSize': 1.15, 'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane', 'lengthExpr': str(CYC_N),
             **({'valueExpr': f"arrayAt({c('state')}, idx)"} if directed else {'itemType': 'text', 'valueExpr': f"{on(1)} ? 'T' : 'F'"}),
             'colorExpr': f"{on(1)} and keyIndex({c('path')}, idx) >= 0 ? '#e67db0' : ({on(2) if directed else on(1)} ? {done_col} : '')",
             'highlightExpr': f"idx == {c('v')}"},
            {'id': 'stack', 'type': 'stack', 'arrayLayout': 'horizontal', 'label': 'call stack', 'origin': [-2.4, -3.8, 0], 'cellSize': 1.15,
             'showTop': False, 'containerColor': '#e67db0', 'fontSize': 15, 'axisLabels': 'plane', 'color': '#e67db0',
             'lengthExpr': f"arrayCount({c('path')})", 'valueExpr': f"arrayAt({c('path')}, idx)",
             'highlightExpr': f"idx == arrayCount({c('path')}) - 1"},
            label('u', f"{c('u')} < 0 ? 'u: —' : concat('u = ', {c('u')})", ['graph', c('u')], LL('def dfs('), 'cycle-detection'),
            {**label('v', f"{c('v')} < 0 ? 'v: —' : concat('v = ', {c('v')})", ['graph', c('v')], LL('for v in adj[u]'), 'cycle-detection'), 'tooltipExpr': c('vTip')},
            {**label('state-v', f"{c('v')} < 0 ? '{'state' if directed else 'visited'}[v]: —' : concat('{'state' if directed else 'visited'}[', {c('v')}, '] = ', "
                     + (f"arrayAt({c('state')}, {c('v')}))" if directed else f"arrayAt({c('state')}, {c('v')}) == 1 ? 'True' : 'False')"),
                     ['state' if directed else 'visited', c('v')], LL('if state[v] == 1' if directed else 'if visited[v]'), 'cycle-detection'),
             'highlightExpr': f"{c('v')} >= 0"},
            *([] if directed else [label('parent', f"{c('parent')} < 0 ? 'parent: —' : concat('parent = ', {c('parent')})", ['graph', c('parent')], LL('def dfs('), 'cycle-detection')]),
            {**label('check', c('checkText'), None, LL('for v in adj[u]') + 1, 'cycle-detection'), 'highlightExpr': f"not equalText({c('checkText')}, 'check: —')"},
            label('result', f"concat('result: ', {c('result')})", None, LL('return False'), 'cycle-detection'),
        ]

    ktrace, _ = kahn_cycle_trace(CYC_N, CYC_EDGES)
    LK = lambda t: line_of(CYCLE_SOURCE, t, 'def has_cycle_kahn(')
    k = lambda col: f"dataTable('cyc_kahn', frame, '{col}')"
    gone = lambda i: f"keyIndex({k('removed')}, {i}) >= 0"
    kahn = [
        {'id': 'graph', 'type': 'graph', 'label': 'graph', 'lengthExpr': str(CYC_N), 'valueExpr': 'idx',
         'positionExpr': ["dataTable('cycNodes', idx, 'x')", "dataTable('cycNodes', idx, 'y')", '0'],
         'nodeShape': 'rect', 'nodeWidth': 0.8, 'nodeHeight': 0.8, 'nodeCornerRadius': 0.4, 'valueLabel': 'inside', 'showIndices': False,
         # Gold the node taken, pale the ones peeled off, pink the queued; at the end red the ones never freed.
         'colorExpr': f"idx == {k('u')} ? '{GOLD}' : ({gone('idx')} ? {PALE} : (keyIndex({k('queue')}, idx) >= 0 ? '#e67db0' : ({k('left')} == 1 ? '#e06c75' : '')))",
         # An edge out of a taken node is used up: dim it. At the end, the edges among the nodes never taken turn red.
         'connectTo': {'indexExpr': "dataTable('cycNodes', idx, 'adj')", 'pinned': True, 'arrow': True, 'bendExpr': '0.12', 'color': '#7f93aa',
                       'colorExpr': f"idx == {k('u')} and to == {k('v')} ? '{GOLD}' : ({gone('idx')} ? '#3d4858' : ({k('left')} == 1 ? '#e06c75' : ''))",
                       'highlightExpr': f"(idx == {k('u')} and to == {k('v')}) or ({k('left')} == 1 and not ({gone('idx')}))",
                       **edge_counts(k)}},
        {'id': 'adj-u', 'type': 'array', 'label': 'adj[u]', 'codeSymbol': 'adj[u]', 'labelSide': 'left', 'origin': [3.4, 3.0, 0],
         'cellSize': 1.1, 'fontSize': 16, 'indexFontSize': 10, 'axisLabels': 'plane',
         'lengthExpr': f"arrayCount({k('adjU')})", 'valueExpr': f"arrayAt({k('adjU')}, idx)", 'highlightExpr': f"idx == {k('vi')}",
         'connectTo': {'object': 'graph', 'indexExpr': 'value', 'pinned': True, 'arrow': True, 'color': '#8aa0b8', 'highlightExpr': f"idx == {k('vi')}"},
         'markers': [{'type': 'step_marker', 'indexName': 'v', 'indexExpr': k('vi'), 'valueExpr': k('v'), 'visibleExpr': f"{k('vi')} >= 0", 'color': GOLD}]},
        {'id': 'indeg', 'type': 'array', 'label': 'indeg', 'codeSymbol': 'indeg', 'labelSide': 'left', 'origin': [-2.4, -2.4, 0], 'cellSize': 1.15,
         'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane', 'lengthExpr': str(CYC_N), 'valueExpr': f"arrayAt({k('indeg')}, idx)",
         'colorExpr': f"{gone('idx')} ? {PALE} : ({k('left')} == 1 ? '#e06c75' : '')", 'highlightExpr': f"idx == {k('v')}"},
        {'id': 'queue', 'type': 'array', 'label': 'queue', 'codeSymbol': 'queue', 'labelSide': 'left', 'origin': [-2.4, -3.8, 0], 'cellSize': 1.15,
         'fontSize': 15, 'axisLabels': 'plane', 'color': '#e67db0', 'showIndices': False,
         'lengthExpr': f"arrayCount({k('queue')})", 'valueExpr': f"arrayAt({k('queue')}, idx)",
         'highlightExpr': f"idx == arrayCount({k('queue')}) - 1 and {k('line')} == {LK('queue.append(v)')}"},
        label('u', f"{k('u')} < 0 ? 'u: —' : concat('u = ', {k('u')})", ['graph', k('u')], LK('u = queue.popleft()'), 'cycle-detection'),
        {**label('v', f"{k('v')} < 0 ? 'v: —' : concat('v = ', {k('v')})", ['graph', k('v')], LK('for v in adj[u]'), 'cycle-detection'), 'tooltipExpr': k('vTip')},
        label('n', "'n = %d'" % CYC_N, None, LK('def has_cycle_kahn('), 'cycle-detection'),
        {**label('indeg-v', f"{k('v')} < 0 ? 'indeg[v]: —' : concat('indeg[v] = ', arrayAt({k('indeg')}, {k('v')}))",
                 ['indeg', k('v')], LK('indeg[v] -= 1'), 'cycle-detection'), 'highlightExpr': f"{k('v')} >= 0"},
        label('queue-len', f"concat('len(queue) = ', arrayCount({k('queue')}))", ['queue', '0'], LK('while queue'), 'cycle-detection'),
        label('taken', f"concat('taken = ', {k('taken')})", None, LK('taken += 1'), 'cycle-detection'),
        {**label('taken-n', f"concat('taken < n: ', {k('taken')}, ' < {CYC_N} → ', ({k('taken')} < {CYC_N} ? 'True' : 'False'))",
                 None, LK('return taken < n'), 'cycle-detection'), 'highlightExpr': f"{k('left')} == 1"},
        {**label('check', k('checkText'), None, LK('if indeg[v] == 0'), 'cycle-detection'), 'highlightExpr': f"not equalText({k('checkText')}, 'check: —')"},
        label('result', f"concat('result: ', {k('result')})", None, LK('return taken < n'), 'cycle-detection'),
    ]
    pos = lambda adj: [{'x': x, 'y': y, 'adj': a} for (x, y), a in zip(CYC_POS, adj)]
    return run_scene('cycle-detection', 'Is there a cycle?', header, """**Signal:** can every task finish, is this graph a tree, deadlock, or a "redundant" edge that closes a loop.

A cycle is a path that leads back to where it started. DFS finds one by noticing an edge that leads **back into the current path**; what counts as "back" depends on whether edges have a direction.

## 1. Directed graph: three states (this step)

Each node is **new** (0), **on the current path** (1, pink) or **done** (2, teal). Reaching a node that is on the path means the path loops back into itself: a cycle. Reaching a node that is **done** is not one: everything reachable from it was explored and returned. Two states (just "visited") would wrongly call that a cycle.

The graph is in **two pieces** as seen from 0: the search from 0 covers 0 → 1 → 2 and finds nothing. Calling only `dfs(0)` would stop there and miss the cycle, so the loop over every node starts a second search at 3. There `3 → 2` meets a node the first search finished (no cycle), then `3 → 4 → 5 → 3` closes a loop, drawn red.

## 2. Undirected graph: skip the parent (next step)

Every edge appears in both directions, so the walk straight back to the node you came from is not a cycle: skip the **parent**. Any other already-visited neighbour is a second way in, so it closes a cycle. Here too the graph is in two pieces: 0 – 1 – 2 is a tree, and the cycle 3 – 4 – 5 – 3 is found only by the second search. (Union-find spots the same thing as edges arrive: an edge whose ends are already joined closes a loop.)

## 3. Directed graph: count indegrees (third step)

No recursion: count each node's incoming edges (**indegree**, the things it waits for), queue the nodes with none, and take them one by one; taking u frees each v it points to by one. A node on a cycle waits on the node before it, which waits on it in turn, so its indegree never reaches 0: it is never taken. **taken < n means a cycle.** This is the topological sort's queue (Kahn's algorithm) used as a test; the nodes left over are on a cycle or behind one (here 2, waiting on 3). It tells whether there is a cycle, not which edges form it; DFS finds the loop itself.

A graph is a **tree** exactly when it is connected and has no cycle: equivalently, connected with V − 1 edges.

**Cost:** O(V + E) for all three: each node is visited once and each edge looked at once (twice when undirected).

**Practice:** Course Schedule, Find Eventual Safe States, Graph Valid Tree, Redundant Connection.""",
        'Explain why a directed cycle needs three states while an undirected one needs only the parent. Ask the learner to predict, for each edge, whether it closes a cycle. In the third step the same question is answered without DFS, by peeling nodes of in-degree 0 (Kahn): ask why the nodes left over at the end are exactly the ones on or behind a cycle.',
        'cycle.py', CYCLE_SOURCE, dtrace, elements(tr, True, LD),
        sections=cycle_sections(), annotations=cycle_annotations(),
        data={'cycNodes': pos(dadj), 'undNodes': pos(uadj)}, call_entry=LD('def dfs(u)'),
        first={'title': 'Directed: three states', 'description': 'A node on the current path, reached again, closes a cycle.'},
        more=[{'id': 'undirected', 'title': 'Undirected: skip the parent', 'description': 'Any visited neighbour other than the parent closes a cycle.',
               'table': 'cyc_und', 'trace': utrace, 'call_entry': LU('def dfs(u, parent)'), 'elements': elements(lambda col: f"dataTable('cyc_und', frame, '{col}')", False, LU)},
              {'id': 'indegree', 'title': 'Directed: count indegrees', 'description': 'Peel off nodes with nothing left to wait for; what never frees up is stuck on a cycle.',
               'table': 'cyc_kahn', 'trace': ktrace, 'elements': kahn}])


# ── 7. Two teams: colour by BFS, the opposite team for every neighbour; an odd cycle forces a clash ──
BIP_SOURCE = """from collections import deque

def is_bipartite(n, adj):
    color = [-1] * n  # -1 no team yet, 0 and 1 the two teams

    for s in range(n):
        if color[s] != -1:
            continue
        color[s] = 0
        queue = deque([s])
        while queue:
            u = queue.popleft()
            for v in adj[u]:
                if color[v] == -1:
                    color[v] = 1 - color[u]
                    queue.append(v)
                elif color[v] == color[u]:
                    return False
    return True

def is_bipartite_dfs(n, adj):
    color = [-1] * n

    def dfs(u, c):
        color[u] = c
        for v in adj[u]:
            if color[v] == -1:
                if not dfs(v, 1 - c):
                    return False
            elif color[v] == c:
                return False
        return True

    for s in range(n):
        if color[s] == -1 and not dfs(s, 0):
            return False
    return True"""
BIP_N = 7
# Two teams: a square with a tail, and a separate pair (the search starts again there).
BIP_EDGES = [(0, 1), (0, 3), (1, 2), (2, 3), (2, 4), (5, 6)]
# The same square, with 4 joined to 2 and 3: the triangle 2 – 3 – 4 is an odd cycle.
ODD_EDGES = [(0, 1), (0, 3), (1, 2), (2, 3), (2, 4), (3, 4), (5, 6)]
TEAM = ['#6ea8e0', '#e5a65c']
# Rows: a node waits on the top row until it gets a team, then drops to its team's row, so the split shows as
# two rows with every edge running between them (an edge inside a row is a clash).
BIP_ROWS = {-1: 3.6, 0: 1.6, 1: -0.4}


def bipartite_trace(n, edges):
    """BFS two-colouring. Per frame: s (the search's start, −1 none), u, v, vi, adjU, vTip; color (−1 none, 0, 1);
    queue; checkText; odd (the edges of the odd cycle found, as [a, b] pairs) and result."""
    L = lambda t, a=None: line_of(BIP_SOURCE, t, a)
    adj = [[] for _ in range(n)]
    for a, b in edges: adj[a].append(b); adj[b].append(a)
    adj = [sorted(a) for a in adj]
    st = {'s': -1, 'u': -1, 'v': -1, 'vi': -1, 'adjU': [], 'vTip': '', 'color': [-1] * n, 'queue': [], 'checkText': 'check: —',
          'odd': [], 'result': '—'}
    trace, emit0 = recorder(st)
    def emit(line, message):
        st['vTip'] = loop_tip(adj[st['u']], st['vi']) if st['u'] >= 0 else ''
        emit0(line, message)
    paint = lambda i, k: [k if j == i else x for j, x in enumerate(st['color'])]
    name = lambda k: 'team 0 (blue)' if k == 0 else 'team 1 (orange)'
    emit(L('color = [-1] * n'), 'Nobody is on a team yet.')
    for s in range(n):
        st.update(s=s, u=-1, v=-1, vi=-1, adjU=[], checkText='check: —')
        emit(L('for s in range(n)'), f'Is {s} on a team?')
        if st['color'][s] != -1:
            emit(L('continue'), f'{s} already is: it was reached from an earlier start.')
            continue
        st['color'] = paint(s, 0)
        emit(L('color[s] = 0'), f'{s} has no team: a new piece of the graph. Put {s} on {name(0)}; either team would do.')
        st['queue'] = [s]
        emit(L('queue = deque([s])'), f'Queue {s}: its neighbours get the other team.')
        while st['queue']:
            emit(L('while queue'), f'The queue holds {", ".join(map(str, st["queue"]))}.')
            u = st['queue'][0]; st['queue'] = st['queue'][1:]
            st.update(u=u, v=-1, vi=-1, adjU=adj[u], checkText='check: —')
            emit(L('u = queue.popleft()'), f'Take {u}, on {name(st["color"][u])}.')
            for vi, v in enumerate(adj[u]):
                st.update(v=v, vi=vi)
                emit(L('for v in adj[u]'), f'Edge {u} – {v}.')
                cu, cv = st['color'][u], st['color'][v]
                if cv == -1:
                    st['checkText'] = f'color[{v}] = -1: no team yet'
                    emit(L('if color[v] == -1'), f'{v} has no team yet.')
                    st['color'] = paint(v, 1 - cu)
                    emit(L('color[v] = 1 - color[u]'), f'{v} goes on the other team from {u}: {name(1 - cu)}.')
                    st['queue'] = st['queue'] + [v]
                    emit(L('queue.append(v)'), f'Queue {v}.')
                    continue
                st['checkText'] = f'color[{v}] = {cv}: ' + ('same team as u!' if cv == cu else 'other team, fine')
                emit(L('if color[v] == -1'), f'{v} already has a team: {name(cv)}.')
                emit(L('elif color[v] == color[u]'), f'{u} and {v} are on the same team, yet an edge joins them. No split can work.' if cv == cu
                     else f'{u} and {v} are on opposite teams: this edge is fine.')
                if cv == cu:
                    loop = shortest_odd_cycle(adj, u, v)
                    st['odd'] = [[loop[k], loop[k + 1]] for k in range(len(loop) - 1)] + [[loop[-1], loop[0]]]
                    st['result'] = 'False'
                    emit(L('return False'), f'The odd cycle: {" – ".join(map(str, loop + [loop[0]]))}, {len(loop)} edges. '
                         'Around a cycle the teams must alternate, and an odd one cannot: not bipartite.')
                    return trace, adj
            st.update(v=-1, vi=-1, checkText='check: —')
    st.update(s=-1, u=-1, adjU=[], result='True')
    emit(L('return True'), 'Every edge joins the two teams: bipartite. O(V + E): each node and edge looked at once (each edge from both ends).')
    return trace, adj


def dfs_line(text, after=None):
    """The line of text inside is_bipartite_dfs, searched from the line holding after (inside it too) when given:
    the BFS version above repeats many of its lines."""
    lines = BIP_SOURCE.split('\n')
    k = next(i for i, l in enumerate(lines) if 'def is_bipartite_dfs(' in l)
    if after: k = next(i for i, l in enumerate(lines) if i >= k and after in l)
    return next(i + 1 for i, l in enumerate(lines) if i >= k and text in l)


def bipartite_dfs_trace(n, edges):
    """Two-colouring by recursive DFS. Per frame: s, u (the call running), c (its team), v, vi, adjU, vTip; color;
    path (the calls not yet returned) and calls (their call-site lines, for the Code panel's call arrows); checkText; odd
    and result, as in the BFS run."""
    L = lambda t, a=None: dfs_line(t, a)
    adj = [[] for _ in range(n)]
    for a, b in edges: adj[a].append(b); adj[b].append(a)
    adj = [sorted(a) for a in adj]
    st = {'s': -1, 'u': -1, 'c': -1, 'v': -1, 'vi': -1, 'adjU': [], 'vTip': '', 'color': [-1] * n, 'path': [], 'calls': [], 'checkText': 'check: —',
          'odd': [], 'result': '—'}
    trace, emit0 = recorder(st)
    def emit(line, message):
        st['vTip'] = loop_tip(adj[st['u']], st['vi']) if st['u'] >= 0 else ''
        emit0(line, message)
    name = lambda k: 'team 0 (blue)' if k == 0 else 'team 1 (orange)'
    emit(L('color = [-1] * n'), 'Nobody is on a team yet.')

    def dfs(u, c, site):
        st['path'] = st['path'] + [u]; st['calls'] = st['calls'] + [site]
        st.update(u=u, c=c, v=-1, vi=-1, adjU=adj[u], checkText='check: —')
        st['color'] = [c if j == u else x for j, x in enumerate(st['color'])]
        emit(L('color[u] = c'), f'dfs({u}, {c}): {u} joins {name(c)}.')
        for vi, v in enumerate(adj[u]):
            st.update(u=u, c=c, v=v, vi=vi, adjU=adj[u])
            emit(L('for v in adj[u]'), f'Edge {u} – {v}.')
            cv = st['color'][v]
            if cv == -1:
                st['checkText'] = f'color[{v}] = -1: no team yet'
                emit(L('if color[v] == -1'), f'{v} has no team yet.')
                emit(L('if not dfs(v, 1 - c)'), f'Go deeper: {v} must be on the other team, so call dfs({v}, {1 - c}).')
                if not dfs(v, 1 - c, L('if not dfs(v, 1 - c)')):
                    st.update(u=u, c=c, v=v, vi=vi, adjU=adj[u])
                    emit(L('return False', 'if not dfs(v, 1 - c)'), f'dfs({u}) passes the clash back up: False.')
                    st['path'] = st['path'][:-1]; st['calls'] = st['calls'][:-1]
                    return False
                st.update(u=u, c=c, v=v, vi=vi, adjU=adj[u], checkText='check: —')
                emit(L('if not dfs(v, 1 - c)'), f'dfs({v}) came back True: back in {u}.')
                continue
            st['checkText'] = f'color[{v}] = {cv}: ' + ('same team as u!' if cv == c else 'other team, fine')
            emit(L('if color[v] == -1'), f'{v} already has a team: {name(cv)}.')
            emit(L('elif color[v] == c'), f'{u} and {v} are on the same team, yet an edge joins them.' if cv == c
                 else f'{v} is on the other team: this edge is fine.')
            if cv == c:
                loop = shortest_odd_cycle(adj, u, v)
                st['odd'] = [[loop[k], loop[k + 1]] for k in range(len(loop) - 1)] + [[loop[-1], loop[0]]]
                emit(L('return False', 'elif color[v] == c'), f'The odd cycle: {" – ".join(map(str, loop + [loop[0]]))}. Return False.')
                st['path'] = st['path'][:-1]; st['calls'] = st['calls'][:-1]
                return False
        st.update(v=-1, vi=-1, checkText='check: —')
        emit(L('return True', 'elif color[v] == c'), f'Every edge out of {u} checks out: dfs({u}) returns True.')
        st['path'] = st['path'][:-1]; st['calls'] = st['calls'][:-1]
        return True

    for s in range(n):
        st.update(s=s, u=-1, c=-1, v=-1, vi=-1, adjU=[], checkText='check: —')
        if st['color'][s] != -1:
            emit(L('if color[s] == -1 and not dfs(s, 0)'), f'{s} already has a team: skip it.')
            continue
        emit(L('if color[s] == -1 and not dfs(s, 0)'), f'{s} has no team: start a search there, on team 0.')
        if not dfs(s, 0, L('if color[s] == -1 and not dfs(s, 0)')):
            st.update(u=-1, c=-1, v=-1, vi=-1, adjU=[], result='False')
            emit(L('return False', 'for s in range(n)'), 'Not bipartite. The DFS found the same clash as BFS, in a different order.')
            return trace, adj
    st.update(s=-1, u=-1, adjU=[], result='True')
    emit(L('return True', 'for s in range(n)'), 'Every edge joins the two teams: bipartite.')
    return trace, adj


def shortest_odd_cycle(adj, u, v):
    """The shortest cycle through the edge u – v with an odd number of edges: a shortest path from v back to u of
    even length that avoids that edge, by BFS over (node, parity). Returns its nodes in order, from u."""
    from collections import deque
    start, prev = (v, 0), {(v, 0): None}
    queue = deque([start])
    while queue:
        x, par = queue.popleft()
        if (x, par) == (u, 0):
            break
        for y in adj[x]:
            if {x, y} == {u, v} or (y, 1 - par) in prev:
                continue
            prev[(y, 1 - par)] = (x, par)
            queue.append((y, 1 - par))
    path, at = [], (u, 0)
    while at:
        path.append(at[0]); at = prev[at]
    return path   # u … v; the edge v – u closes it


def bipartite_annotations():
    """The Code panel's hover docs for bipartite.py: two-colouring by BFS, then by DFS."""
    A = Ann(BIP_SOURCE, 'def is_bipartite(', 'def is_bipartite_dfs(')
    B, D = 'def is_bipartite(', 'def is_bipartite_dfs('
    return [
        doc('deque', 'A double-ended queue: adding and removing at either end are $O(1)$.'),
        kg(doc('is_bipartite', 'Whether the nodes split into two teams with every edge between the teams, by colouring with BFS. '
            'True exactly when the graph has no odd cycle. $O(V + E)$ time.'),
           'dsa.bipartite', 'dsa.two-colouring', 'dsa.bfs'),
        doc('is_bipartite_dfs', 'The same test, colouring along DFS paths instead of in rings. $O(V + E)$ time, recursion up to $O(V)$ deep.'),
        doc('n', 'How many nodes the graph has, numbered `0` to `n - 1`.'),
        doc('adj', 'The adjacency list: `adj[u]` lists the neighbours of `u`, each edge listed under both ends.'),
        kg(doc('color', 'Each node\'s team: `0` or `1`, or `-1` while it has none. Having a team is also the visited mark.'),
           'dsa.two-colouring', 'dsa.sentinel', 'dsa.visited-set'),
        doc('s', 'A node to start colouring from: one per piece of the graph, since the graph may be in pieces.'),
        doc('queue', 'Coloured nodes whose neighbours are still to be checked, oldest first.'),
        A.name(B, 'u', 'The node just taken from the queue: its neighbours get the other team.'),
        A.name(D, 'u', 'The node being coloured now.'),
        doc('v', 'A neighbour of `u`: it must end up on the other team.'),
        doc('c', 'The team `u` gets: `0` or `1`.'),
        doc('dfs', 'Colours `u` with `c` and everything reachable from it, alternating teams; `False` as soon as two neighbours clash.'),
        A.expr(B, 'if color[s] != -1', 'color[s] != -1', 'Already coloured from an earlier start: its piece is done.'),
        A.expr(B, 'color[s] = 0', 'color[s] = 0', 'A new piece: its first node can go on either team. Team 0 is as good as 1.'),
        A.expr(B, 'color[v] = 1 - color[u]', '1 - color[u]', 'The other team: `1 - 0` is `1`, `1 - 1` is `0`.'),
        kg(A.expr(B, 'elif color[v] == color[u]', 'color[v] == color[u]', 'Both ends of the edge on the same team: they can\'t be split, so the graph has an odd cycle.'),
           'dsa.odd-cycle', 'dsa.bipartite'),
        A.expr(D, 'if not dfs(v, 1 - c)', 'not dfs(v, 1 - c)', 'Colour `v` the other team, all the way down; a clash anywhere below comes back as `False` and is passed up.'),
        A.expr(D, 'elif color[v] == c', 'color[v] == c', 'A neighbour already on `u`\'s own team: a clash.'),
        A.expr(D, 'if color[s] == -1 and not dfs(s, 0)', 'color[s] == -1 and not dfs(s, 0)', 'Each uncoloured piece is coloured from its own start; `and` skips `dfs` for a node already done.'),
    ]


def bipartite_sections():
    S = lambda *a, **k: section(BIP_SOURCE, *a, **k)
    return [
        S('p-init', 'Nobody is on a team yet', 'def is_bipartite(', 'color = [-1]',
          hint='Keep a team per node: -1 for none yet, 0 and 1 for the two teams.'),
        S('p-start', 'Start each untouched piece on team 0', 'for s in range(n)', 'queue = deque([s])',
          hint='The graph may come in pieces: from every node with no team yet, put it on team 0 and start a BFS there.'),
        S('p-spread', 'Each new neighbour joins the other team', 'while queue', 'queue.append(v)',
          hint='Take a node; a neighbour with no team goes on the opposite team and joins the queue.',
          prompt='Explain why the neighbour must go on the opposite team, and why the first choice of team at each start does not matter.'),
        S('p-clash', 'Same team on both ends: not bipartite', 'elif color[v] == color[u]', 'return False',
          hint='A neighbour already on the same team means an edge inside one team: no split works.',
          prompt='Explain why two neighbours on the same team mean an odd cycle, and why an odd cycle can never be split into two teams.'),
        S('p-ok', 'No clash anywhere: two teams', 'return True', None, 'return False',
          hint='If every edge joins the two teams, the colouring is the split.'),
        S('q-init', 'Nobody is on a team yet', 'def is_bipartite_dfs(', 'color = [-1]',
          hint='The same team per node as the BFS version.'),
        S('q-enter', 'Join the team you are given', 'def dfs(u, c)', 'color[u] = c', 'def is_bipartite_dfs(',
          hint='The call carries the team: u joins team c.'),
        S('q-edges', 'Each neighbour: go deeper on the other team, or check it', 'for v in adj[u]', ('return False', 'elif color[v] == c'), 'def is_bipartite_dfs(',
          hint='A neighbour with no team is explored on team 1 - c, passing a clash back up; one with a team must not be on team c.',
          prompt='Explain how the recursive call carries the team, why a False from deeper is passed straight back, and how this finds the same clashes as the BFS version.'),
        S('q-done', 'Every edge out of u checks out', 'return True', None, 'def dfs(u, c)',
          hint='No clash below u: return True.'),
        S('q-roots', 'Start each untouched piece on team 0', 'for s in range(n)', 'return True', 'def is_bipartite_dfs(',
          hint='Start a search from every node with no team; any False means not bipartite.'),
    ]


def bipartite_scene(header):
    btrace, badj = bipartite_trace(BIP_N, BIP_EDGES)
    otrace, oadj = bipartite_trace(BIP_N, ODD_EDGES)
    L = lambda t: line_of(BIP_SOURCE, t)

    def elements(c, nodes):
        team = lambda i: f"arrayAt({c('color')}, {i})"
        cur = f"(idx == {c('u')} and to == {c('v')}) or (idx == {c('v')} and to == {c('u')})"
        odd = f"keyIndex({c('odd')}, [idx, to]) >= 0 or keyIndex({c('odd')}, [to, idx]) >= 0"
        fill = lambda i: f"{team(i)} == 0 ? '{TEAM[0]}' : ({team(i)} == 1 ? '{TEAM[1]}' : '')"
        return [
            {'id': 'graph', 'type': 'graph', 'label': 'graph', 'lengthExpr': str(BIP_N), 'valueExpr': 'idx',
             'positionExpr': [f"dataTable('{nodes}', idx, 'x')",
                              f"{team('idx')} == 0 ? {BIP_ROWS[0]} : ({team('idx')} == 1 ? {BIP_ROWS[1]} : dataTable('{nodes}', idx, 'wait'))", '0'],
             'nodeShape': 'rect', 'nodeWidth': 0.72, 'nodeHeight': 0.72, 'nodeCornerRadius': 0.36, 'valueLabel': 'inside', 'showIndices': False,
             # A node takes its team's colour (the u label points at the one being processed; its edge in turn is gold).
             'colorExpr': fill('idx'),
             'connectTo': {'indexExpr': f"dataTable('{nodes}', idx, 'adj')", 'pinned': True, 'arrow': False, 'color': '#7f93aa',
                           'colorExpr': f"{odd} ? '#e06c75' : ({cur} ? '{GOLD}' : '')", 'highlightExpr': f"{odd} or {cur}"}},
            {'id': 'adj-u', 'type': 'array', 'label': 'adj[u]', 'codeSymbol': 'adj[u]', 'labelSide': 'left', 'origin': [6.4, 3.0, 0],
             'cellSize': 1.1, 'fontSize': 16, 'indexFontSize': 10, 'axisLabels': 'plane',
             'lengthExpr': f"arrayCount({c('adjU')})", 'valueExpr': f"arrayAt({c('adjU')}, idx)", 'highlightExpr': f"idx == {c('vi')}",
             'connectTo': {'object': 'graph', 'indexExpr': 'value', 'pinned': True, 'arrow': True, 'color': '#8aa0b8', 'highlightExpr': f"idx == {c('vi')}"},
             'markers': [{'type': 'step_marker', 'indexName': 'v', 'indexExpr': c('vi'), 'valueExpr': c('v'), 'visibleExpr': f"{c('vi')} >= 0", 'color': GOLD}]},
            {'id': 'color', 'type': 'array', 'label': 'color', 'codeSymbol': 'color', 'labelSide': 'left', 'origin': [-2.3, -2.4, 0], 'cellSize': 1.15,
             'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane', 'lengthExpr': str(BIP_N), 'valueExpr': f"{team('idx')}",
             'colorExpr': fill('idx'), 'highlightExpr': f"idx == {c('v')}"},
            {'id': 'queue', 'type': 'array', 'label': 'queue', 'codeSymbol': 'queue', 'labelSide': 'left', 'origin': [-2.3, -3.8, 0], 'cellSize': 1.15,
             'fontSize': 15, 'axisLabels': 'plane', 'color': '#8aa0b8', 'showIndices': False,
             'lengthExpr': f"arrayCount({c('queue')})", 'valueExpr': f"arrayAt({c('queue')}, idx)",
             'highlightExpr': f"idx == arrayCount({c('queue')}) - 1 and {c('line')} == {L('queue.append(v)')}"},
            *[{'id': f'row-{k}', 'type': 'text', 'text': t, 'position': [-4.4, y, 0], 'color': col, 'fontSize': 13, 'align': 'right'}
              for k, (t, y, col) in enumerate([('team 0', BIP_ROWS[0], TEAM[0]), ('team 1', BIP_ROWS[1], TEAM[1])])],
            label('s', f"{c('s')} < 0 ? 's: —' : concat('s = ', {c('s')})", ['graph', c('s')], L('for s in range(n)'), 'bipartite'),
            label('u', f"{c('u')} < 0 ? 'u: —' : concat('u = ', {c('u')})", ['graph', c('u')], L('u = queue.popleft()'), 'bipartite'),
            {**label('v', f"{c('v')} < 0 ? 'v: —' : concat('v = ', {c('v')})", ['graph', c('v')], L('for v in adj[u]'), 'bipartite'), 'tooltipExpr': c('vTip')},
            {**label('color-u', f"{c('u')} < 0 ? 'color[u]: —' : concat('color[u] = ', {team(c('u'))})",
                     ['color', c('u')], L('color[v] = 1 - color[u]'), 'bipartite'), 'highlightExpr': f"{c('u')} >= 0"},
            {**label('color-v', f"{c('v')} < 0 ? 'color[v]: —' : concat('color[v] = ', {team(c('v'))})",
                     ['color', c('v')], L('if color[v] == -1'), 'bipartite'), 'highlightExpr': f"{c('v')} >= 0"},
            # The other team, as the code computes it for each new neighbour.
            {**label('other', f"{c('u')} < 0 ? '1 - color[u]: —' : concat('1 - color[u] = 1 - ', {team(c('u'))}, ' = ', 1 - {team(c('u'))})",
                     None, L('color[v] = 1 - color[u]'), 'bipartite'), 'highlightExpr': f"{c('line')} == {L('color[v] = 1 - color[u]')}"},
            label('queue-len', f"concat('len(queue) = ', arrayCount({c('queue')}))", ['queue', '0'], L('while queue'), 'bipartite'),
            {**label('check', c('checkText'), None, L('elif color[v] == color[u]'), 'bipartite'), 'highlightExpr': f"not equalText({c('checkText')}, 'check: —')"},
            label('result', f"concat('result: ', {c('result')})", None, L('return True'), 'bipartite'),
        ]

    dtrace, dadj = bipartite_dfs_trace(BIP_N, ODD_EDGES)
    LD = dfs_line

    def dfs_elements(c, nodes):
        # The BFS view, with the call stack in place of the queue and labels tied to the DFS version's lines.
        keep = [e for e in elements(c, nodes) if e['id'] in ('graph', 'adj-u', 'color', 'row-0', 'row-1')]
        team = lambda i: f"arrayAt({c('color')}, {i})"
        return keep + [
            {'id': 'stack', 'type': 'stack', 'arrayLayout': 'horizontal', 'label': 'call stack', 'origin': [-2.3, -3.8, 0], 'cellSize': 1.15,
             'showTop': False, 'containerColor': '#e67db0', 'fontSize': 15, 'axisLabels': 'plane', 'color': '#e67db0',
             'lengthExpr': f"arrayCount({c('path')})", 'valueExpr': f"arrayAt({c('path')}, idx)",
             'highlightExpr': f"idx == arrayCount({c('path')}) - 1"},
            label('s', f"{c('s')} < 0 ? 's: —' : concat('s = ', {c('s')})", ['graph', c('s')], LD('for s in range(n)'), 'bipartite'),
            label('u', f"{c('u')} < 0 ? 'u: —' : concat('u = ', {c('u')})", ['graph', c('u')], LD('def dfs(u, c)'), 'bipartite'),
            label('c', f"{c('c')} < 0 ? 'c: —' : concat('c = ', {c('c')})", None, LD('color[u] = c'), 'bipartite'),
            {**label('other', f"{c('c')} < 0 ? '1 - c: —' : concat('1 - c = 1 - ', {c('c')}, ' = ', 1 - {c('c')})",
                     None, LD('if not dfs(v, 1 - c)'), 'bipartite'), 'highlightExpr': f"{c('line')} == {LD('if not dfs(v, 1 - c)')}"},
            {**label('v', f"{c('v')} < 0 ? 'v: —' : concat('v = ', {c('v')})", ['graph', c('v')], LD('for v in adj[u]'), 'bipartite'), 'tooltipExpr': c('vTip')},
            {**label('color-v', f"{c('v')} < 0 ? 'color[v]: —' : concat('color[v] = ', {team(c('v'))})",
                     ['color', c('v')], LD('if color[v] == -1'), 'bipartite'), 'highlightExpr': f"{c('v')} >= 0"},
            {**label('check', c('checkText'), None, LD('elif color[v] == c'), 'bipartite'), 'highlightExpr': f"not equalText({c('checkText')}, 'check: —')"},
            label('result', f"concat('result: ', {c('result')})", None, LD('return True', 'for s in range(n)'), 'bipartite'),
        ]

    def pos(trace, adj):
        # Each node's column: the order the run gives it a team, so a row reads in BFS order and nodes never share a column.
        first = lambda i: next((k for k, f in enumerate(trace) if f['color'][i] != -1), len(trace))
        order = sorted(range(BIP_N), key=first)
        # On the top row the nodes zigzag up and down a little, so the edges among them stand apart.
        return [{'x': -3.8 + order.index(i) * 1.0, 'wait': BIP_ROWS[-1] + (0.45 if order.index(i) % 2 else -0.15), 'adj': a}
                for i, a in enumerate(adj)]
    return run_scene('bipartite', 'Two teams (bipartite check)', header, """**Signal:** split the nodes into two groups so that every edge runs between the groups: two-colouring, "possible bipartition", people who dislike each other in different rooms.

A graph is **bipartite** when its nodes fit on two teams with no edge inside a team. You don't have to search for the split: **the first choice forces everything else.** Put one node on team 0; each neighbour must then be on team 1, each of theirs on team 0, and so on. BFS (or DFS) spreads that rule outwards.

## 1. Colour by BFS (this step)

`color[v]` is `-1` until `v` gets a team. Taking `u` off the queue, every neighbour with no team joins **the other team**, `1 - color[u]`, and the queue. A neighbour that already has a team is checked: **the other team is fine; the same team is a clash.** Each node waits on the top row until it gets a team, then drops to that team's row, so the split builds up as two rows. Here every check passes: when the run ends, **every edge runs between the two rows** and none lies inside one. That picture is what bipartite means.

The graph has two pieces. When the first BFS runs dry, node 5 still has no team, so the outer loop starts a new search there: **every untouched node starts a new piece**, as in counting components.

## 2. An odd cycle (next step)

Join 4 to 3 as well, and the triangle 2 – 3 – 4 appears. Around a cycle the teams must alternate, blue, orange, blue, …, which only closes up when the cycle has an **even** number of edges. On a cycle of 3, the third node meets a neighbour on its own team: an edge **inside a row**, the clash, drawn red with the cycle it closes.

**A graph is bipartite exactly when it has no odd cycle.** Trees and grids always are; anything with a triangle is not.

## 3. Colour by DFS (third step)

The rule doesn't care about order, so DFS works as well as BFS. The recursive call carries the team: `dfs(u, c)` puts `u` on team `c` and calls `dfs(v, 1 - c)` for each neighbour with no team. A clash returns `False`, and every call waiting on the stack passes it straight back up. On the odd graph, DFS walks 0 → 1 → 2 → 3 → 4 and meets the same clash, 4 – 2, from the other end.

**Cost:** O(V + E): each node is coloured once and each edge checked from both ends.

**Practice:** Is Graph Bipartite?, Possible Bipartition.""",
        'Explain why the first team choice forces every other node, and why an odd cycle makes a clash unavoidable. Ask the learner to predict each new node\'s team, and on the second graph, which edge will clash. In the DFS step, the same check runs recursively: ask what stays the same (the opposite colour for each neighbour, a clash on an edge inside one team) and what changes (the order nodes are coloured in).',
        'bipartite.py', BIP_SOURCE, btrace, elements(tr, 'bipNodes'),
        sections=bipartite_sections(), annotations=bipartite_annotations(),
        data={'bipNodes': pos(btrace, badj), 'oddNodes': pos(otrace, oadj), 'dfsNodes': pos(dtrace, dadj)},
        first={'title': 'Colour by BFS', 'description': 'Every neighbour goes on the other team.'},
        more=[{'id': 'odd', 'title': 'An odd cycle: a clash', 'description': 'A cycle of three cannot alternate two teams.',
               'table': 'bip_odd', 'trace': otrace, 'elements': elements(lambda col: f"dataTable('bip_odd', frame, '{col}')", 'oddNodes')},
              {'id': 'dfs', 'title': 'Colour by DFS', 'description': 'The same rule, spread by recursion: the call carries the team.',
               'table': 'bip_dfs', 'trace': dtrace, 'call_entry': dfs_line('def dfs(u, c)'), 'elements': dfs_elements(lambda col: f"dataTable('bip_dfs', frame, '{col}')", 'dfsNodes')}])


# ── 8. Order by dependencies: Kahn's queue order, then DFS finish order reversed; both end lined up in order ──
TOPO_SOURCE = """from collections import deque

def topo_dfs(n, adj):
    state = [0] * n  # 0 new, 1 on the path, 2 done
    order = []

    def dfs(u):
        state[u] = 1
        for v in adj[u]:
            if state[v] == 1:
                return False
            if state[v] == 0 and not dfs(v):
                return False
        state[u] = 2
        order.append(u)
        return True

    for u in range(n):
        if state[u] == 0 and not dfs(u):
            return []
    return order[::-1]

def topo_kahn(n, adj):
    indeg = [0] * n
    for u in range(n):
        for v in adj[u]:
            indeg[v] += 1
    queue = deque(u for u in range(n) if indeg[u] == 0)
    order = []
    while queue:
        u = queue.popleft()
        order.append(u)
        for v in adj[u]:
            indeg[v] -= 1
            if indeg[v] == 0:
                queue.append(v)
    return order if len(order) == n else []

def longest_path(n, adj):
    order = topo_kahn(n, adj)
    if not order:
        return -1  # a cycle: no order, no answer
    depth = [1] * n  # alone, every task fits in the first term
    for u in order:
        for v in adj[u]:
            depth[v] = max(depth[v], depth[u] + 1)  # v comes after u
    return max(depth)"""
# Tasks and what must come first: 0 and 5 wait on nothing; 4 needs 1 and 2; 3 comes last. The first DFS start, 0, is
# a source with a chain below it (0 → 2 → 4 → 3), so the recursion goes four deep before anything finishes.
TOPO_N, TOPO_EDGES = 6, [(5, 2), (0, 2), (0, 1), (2, 4), (1, 4), (4, 3)]
TOPO_POS = [(-5.6, 3.0), (-3.6, 3.0), (-3.6, 1.0), (0.4, 2.0), (-1.6, 2.0), (-5.6, 1.0)]


def edge_counts(c):
    """Indegree on the edges themselves: an edge counted into its target's indegree and not yet taken off it is drawn
    thick and labelled with that indegree, so the thick edges into a node are what it still waits for."""
    live = f"keyIndex({c('counted')}, [idx, to]) >= 0 and keyIndex({c('used')}, [idx, to]) < 0"
    return {'widthExpr': f"{live} ? 3 : 1.2", 'labelExpr': f"{live} ? concat(arrayAt({c('indeg')}, to)) : ''"}


def topo_line(fn, text, after=None):
    """The line of text inside function fn (searched from the line holding after, when given)."""
    lines = TOPO_SOURCE.split('\n')
    k = next(i for i, l in enumerate(lines) if f'def {fn}(' in l)
    if after: k = next(i for i, l in enumerate(lines) if i >= k and after in l)
    return next(i + 1 for i, l in enumerate(lines) if i >= k and text in l)


def topo_adj():
    adj = [[] for _ in range(TOPO_N)]
    for a, b in TOPO_EDGES: adj[a].append(b)
    return adj


def ranks(order):
    return [order.index(i) if i in order else -1 for i in range(TOPO_N)]


def topo_kahn_trace():
    """Kahn's algorithm. Per frame: u, v, vi, adjU, vTip; indeg; queue; order; checkText; counted and used (the edges
    counted into an indegree, and those taken off it again); rank (each node's place in
    the result, −1 until the end) and lined (1 on the last frames, when the nodes line up in that order); result."""
    L = lambda t, a=None: topo_line('topo_kahn', t, a)
    adj = topo_adj()
    st = {'u': -1, 'v': -1, 'vi': -1, 'adjU': [], 'vTip': '', 'indeg': [0] * TOPO_N, 'queue': [], 'order': [], 'checkText': 'check: —',
          'counted': [], 'used': [], 'rank': [-1] * TOPO_N, 'lined': 0, 'result': '—'}
    trace, emit0 = recorder(st)
    def emit(line, message):
        st['vTip'] = loop_tip(adj[st['u']], st['vi']) if st['u'] >= 0 else ''
        emit0(line, message)
    emit(L('indeg = [0] * n'), 'indeg[v] counts what v waits for: the edges coming into it.')
    for u in range(TOPO_N):
        for vi, v in enumerate(adj[u]):
            st['indeg'] = [x + 1 if i == v else x for i, x in enumerate(st['indeg'])]
            st['counted'] = st['counted'] + [[u, v]]
            st.update(u=u, v=v, vi=vi, adjU=adj[u])
            emit(L('indeg[v] += 1'), f'{u} → {v}: {v} waits for {u}. indeg[{v}] = {st["indeg"][v]}.')
    st.update(u=-1, v=-1, vi=-1, adjU=[])
    st['queue'] = [u for u in range(TOPO_N) if st['indeg'][u] == 0]
    emit(L('queue = deque('), f'{" and ".join(map(str, st["queue"]))} wait for nothing: they can go first.')
    emit(L('order = []'), 'The order starts empty.')
    while st['queue']:
        emit(L('while queue'), f'Ready now: {", ".join(map(str, st["queue"]))}.')
        u = st['queue'][0]; st['queue'] = st['queue'][1:]
        st.update(u=u, v=-1, vi=-1, adjU=adj[u], checkText='check: —')
        emit(L('u = queue.popleft()'), f'Take {u}: everything it needs is done.')
        st['order'] = st['order'] + [u]
        emit(L('order.append(u)'), f'{u} is next in the order.')
        for vi, v in enumerate(adj[u]):
            st.update(v=v, vi=vi)
            emit(L('for v in adj[u]', 'order.append(u)'), f'{u} → {v}: {v} was waiting for {u}.')
            st['indeg'] = [x - 1 if i == v else x for i, x in enumerate(st['indeg'])]
            st['used'] = st['used'] + [[u, v]]
            emit(L('indeg[v] -= 1'), f'{u} is done, so {v} waits for one thing fewer: indeg[{v}] = {st["indeg"][v]}.')
            free = st['indeg'][v] == 0
            st['checkText'] = f'indeg[{v}] = {st["indeg"][v]}: ' + ('ready, queue it' if free else 'still waiting')
            emit(L('if indeg[v] == 0'), f'Nothing left for {v} to wait for.' if free else f'{v} still waits for {st["indeg"][v]} more.')
            if free:
                st['queue'] = st['queue'] + [v]
                emit(L('queue.append(v)'), f'Queue {v}.')
        st.update(v=-1, vi=-1, checkText='check: —')
    st.update(u=-1, adjU=[])
    emit(L('while queue'), 'Nothing is left waiting.')
    st.update(rank=ranks(st['order']), lined=1, result=str(st['order']))
    emit(L('return order if'), f'All {TOPO_N} placed: {", ".join(map(str, st["order"]))}. A different order from the DFS one, and just as valid: every arrow points forward.')
    return trace, adj


def topo_dfs_trace():
    """DFS topological sort. Per frame: u, v, vi, adjU, vTip; state (0 new, 1 on the path, 2 done); path (the calls
    waiting) and calls (their call-site lines, for the Code panel's call arrows); order (finish order); checkText; rank,
    lined and result as in Kahn's run."""
    L = lambda t, a=None: topo_line('topo_dfs', t, a)
    adj = topo_adj()
    st = {'u': -1, 'v': -1, 'vi': -1, 'adjU': [], 'vTip': '', 'state': [0] * TOPO_N, 'path': [], 'calls': [], 'order': [], 'checkText': 'check: —',
          'rank': [-1] * TOPO_N, 'lined': 0, 'result': '—'}
    trace, emit0 = recorder(st)
    def emit(line, message):
        st['vTip'] = loop_tip(adj[st['u']], st['vi']) if st['u'] >= 0 else ''
        emit0(line, message)
    put = lambda i, k: [k if j == i else x for j, x in enumerate(st['state'])]
    emit(L('state = [0] * n'), 'Every task starts new.')
    emit(L('order = []'), 'order collects tasks as they finish: each after everything that depends on it.')

    def dfs(u, site):
        st['path'] = st['path'] + [u]; st['calls'] = st['calls'] + [site]
        st.update(u=u, v=-1, vi=-1, adjU=adj[u], checkText='check: —')
        st['state'] = put(u, 1)
        emit(L('state[u] = 1'), f'Visit {u}: on the current path.')
        for vi, v in enumerate(adj[u]):
            st.update(u=u, v=v, vi=vi, adjU=adj[u])
            emit(L('for v in adj[u]'), f'{u} → {v}: {v} depends on {u}.')
            sv = st['state'][v]
            st['checkText'] = f'state[{v}] = {sv}: ' + ('new, go deeper' if sv == 0 else 'done already' if sv == 2 else 'on the path!')
            emit(L('if state[v] == 1'), f'{v} is ' + ('new.' if sv == 0 else 'done: it is in the order already.'))
            if sv == 0:
                emit(L('if state[v] == 0 and not dfs(v)'), f'Finish {v} first: call dfs({v}).')
                dfs(v, L('if state[v] == 0 and not dfs(v)'))
                st.update(u=u, v=v, vi=vi, adjU=adj[u], checkText='check: —')
                emit(L('if state[v] == 0 and not dfs(v)'), f'Back in {u}: {v} is finished.')
        st.update(v=-1, vi=-1, checkText='check: —')
        st['state'] = put(u, 2)
        emit(L('state[u] = 2'), f'Everything after {u} is finished: {u} is done.')
        st['order'] = st['order'] + [u]
        emit(L('order.append(u)'), f'Append {u}: after every task that depends on it.')
        emit(L('return True', 'order.append(u)'), f'dfs({u}) returns.')
        st['path'] = st['path'][:-1]; st['calls'] = st['calls'][:-1]
        back = st['path'][-1] if st['path'] else -1
        st.update(u=back, adjU=adj[back] if back >= 0 else [])
        return True

    for s0 in range(TOPO_N):
        st.update(u=-1, v=-1, vi=-1, adjU=[], checkText='check: —')
        if st['state'][s0]:
            emit(L('if state[u] == 0 and not dfs(u)'), f'{s0} is done already.')
            continue
        emit(L('if state[u] == 0 and not dfs(u)'), f'{s0} is new: start a search there.')
        dfs(s0, L('if state[u] == 0 and not dfs(u)'))
    result = st['order'][::-1]
    st.update(u=-1, adjU=[], rank=ranks(result), lined=1, result=str(result))
    emit(L('return order[::-1]'), f'Finish order {", ".join(map(str, st["order"]))}, reversed: {", ".join(map(str, result))}. '
         'Lined up in that order, every arrow points forward.')
    return trace, adj


def topo_annotations():
    """The Code panel's hover docs for topo.py: topological order by DFS finishing times, then by Kahn's algorithm."""
    F, K = 'def topo_dfs(', 'def topo_kahn('
    A = Ann(TOPO_SOURCE, F, K)
    return [
        doc('deque', 'A double-ended queue: adding and removing at either end are $O(1)$.'),
        kg(doc('topo_dfs', 'An order of the nodes with every edge pointing forward, from DFS finishing times; `[]` if there is a cycle. $O(V + E)$.'),
           'dsa.topological-sort', 'dsa.dfs-finish-order', 'dsa.dag'),
        kg(doc('topo_kahn', 'The same kind of order by peeling off nodes that wait for nothing (Kahn\'s algorithm); `[]` if there is a cycle. $O(V + E)$.'),
           'dsa.kahn', 'dsa.topological-sort', 'dsa.in-degree'),
        doc('n', 'How many nodes the graph has, numbered `0` to `n - 1`.'),
        doc('adj', 'The adjacency list: `adj[u]` lists the nodes `u` points to, the ones that must come after it. Mind the '
                   'input\'s direction: Course Schedule gives pairs `[course, prerequisite]`, so the edge is prerequisite → course, '
                   '`adj[b].append(a)`. Built the other way round, the result is a valid-looking order, reversed.'),
        doc('state', 'One state per node: `0` new, `1` on the current path, `2` done. Reaching a node still on the path means a cycle.'),
        doc('indeg', 'Each node\'s indegree: how many nodes still to be placed point at it.'),
        doc('queue', 'Nodes with nothing left to wait for, ready to be placed, oldest first.'),
        A.name(F, 'order', 'Nodes as they finish: each after everything it points to. Reversed at the end, it is the order.'),
        A.name(K, 'order', 'Nodes in the order they are placed: each only once all that points at it is placed.'),
        A.name(F, 'dfs', 'Finishes everything after `u`, then `u` itself; `False` if it runs into a cycle.'),
        A.name(F, 'u', 'The node being explored, or in the loop at the bottom, a node to start from.'),
        A.name(K, 'u', 'While counting, each node in turn; in the main loop, the node just placed.'),
        doc('v', 'A node `u` points to: it must come after `u`.'),
        kg(A.expr(F, 'if state[v] == 1', 'state[v] == 1', '`v` is still on the path that led here: the path loops, and no order exists.'),
           'dsa.back-edge', 'dsa.topological-sort'),
        A.expr(F, 'if state[v] == 0 and not dfs(v)', 'state[v] == 0 and not dfs(v)', 'Goes deeper into a new node only; a cycle found below is passed straight up.'),
        A.expr(F, 'order.append(u)', 'order.append(u)', '`u` finishes after everything it points to, so it goes in after them: the list is the order backwards.'),
        kg(A.expr(F, 'return order[::-1]', 'order[::-1]', 'Reversed: the last to finish comes first. A node always finishes after everything it points to.'),
           'dsa.dfs-finish-order', 'dsa.topological-sort'),
        A.expr(F, 'return []', '[]', 'A cycle: no order can put every edge forward.'),
        A.block(K, 'for u in range(n)', 'indeg[v] += 1', 'Each edge `u → v` adds one to what `v` waits for.'),
        A.expr(K, 'queue = deque(', 'u for u in range(n) if indeg[u] == 0', 'The nodes nothing points at: free to go first.'),
        A.expr(K, 'indeg[v] -= 1', 'indeg[v] -= 1', '`u` is placed, so `v` waits for one fewer.'),
        A.expr(K, 'if indeg[v] == 0', 'indeg[v] == 0', 'Everything before `v` is placed: it can be queued.'),
        kg(A.expr(K, 'return order if len(order) == n else []', 'len(order) == n', 'Every node placed. If not, the rest wait on each other around a cycle.'),
           'dsa.kahn', 'dsa.graph-cycle-detection'),
        doc('longest_path', 'Parallel Courses: the fewest terms needed when each task takes one term and must follow its prerequisites. That is the number of tasks on the longest chain. `-1` on a cycle. $O(V + E)$.'),
        doc('depth', '`depth[v]` is the earliest term task `v` can run in: one more than the latest of its prerequisites.'),
        doc_expr(TOPO_SOURCE, 'order = topo_kahn(n, adj)', 'topo_kahn(n, adj)', 'Any topological order will do; the DFS one works as well.'),
        doc_expr(TOPO_SOURCE, 'depth[v] = max(', 'max(depth[v], depth[u] + 1)', 'Relaxing the edge `u → v`, keeping the **larger** value. `depth[u]` is final here, because everything before `u` in the order was already handled. With `min` and edge weights, the same loop gives shortest paths in a DAG, negative weights included.'),
    ]


def topo_longest_trace():
    """longest_path on the scene's graph. Per frame: order; pos (the place in order the loop is at, −1 none); u, v, vi,
    adjU, vTip; depth; rank and lined (the nodes stand in topological order once it is known); checkText; result."""
    adj = topo_adj()
    L = lambda t: topo_line('longest_path', t)
    n = TOPO_N
    order, indeg = [], [sum(1 for a in adj if v in a) for v in range(n)]
    queue = [u for u in range(n) if indeg[u] == 0]
    while queue:
        u = queue.pop(0); order.append(u)
        for v in adj[u]:
            indeg[v] -= 1
            if indeg[v] == 0: queue.append(v)
    st = {'order': [], 'pos': -1, 'u': -1, 'v': -1, 'vi': -1, 'adjU': [], 'vTip': '', 'depth': [0] * n,
          'rank': [-1] * n, 'lined': 0, 'checkText': 'check: —', 'result': '—'}
    trace, emit0 = recorder(st)
    def emit(line, message):
        st['vTip'] = loop_tip(adj[st['u']], st['vi']) if st['u'] >= 0 else ''
        emit0(line, message)
    emit(L('def longest_path('), 'Each task takes one term, and a task can only run in a term after all its prerequisites. Tasks with nothing between them can share a term. How many terms are needed?')
    st.update(order=order, rank=[order.index(i) for i in range(n)], lined=1)
    emit(L('order = topo_kahn(n, adj)'), f'First a topological order: {", ".join(map(str, order))}, from the step before. Lined up in it, every arrow points right.')
    emit(L('if not order'), 'The order is not empty, so there is no cycle. With one, some task would wait forever: no schedule at all.')
    st['depth'] = [1] * n
    emit(L('depth = [1] * n'), 'depth[v] will be the earliest term task v can run in. With no prerequisite counted yet, that is term 1 for everyone.')
    for pos, u in enumerate(order):
        st.update(pos=pos, u=u, v=-1, vi=-1, adjU=adj[u], checkText='check: —')
        emit(L('for u in order'), f'Task {u}, in order. Every task it waits on stands to its left and was already handled, so depth[{u}] = {st["depth"][u]} is final.'
             + ('' if adj[u] else ' Nothing waits on it.'))
        for vi, v in enumerate(adj[u]):
            old, new = st['depth'][v], max(st['depth'][v], st['depth'][u] + 1)
            st.update(v=v, vi=vi, checkText=f'max({old}, {st["depth"][u]} + 1) = {new}')
            st['depth'] = [new if i == v else x for i, x in enumerate(st['depth'])]
            emit(L('depth[v] = max('), f'{u} → {v}: task {v} must come after task {u}, so no earlier than term {st["depth"][u] + 1}. '
                 + (f'That raises depth[{v}] from {old} to {new}.' if new > old else f'depth[{v}] is already {old}: another prerequisite set it at least as late.'))
    st.update(pos=-1, u=-1, v=-1, vi=-1, adjU=[], checkText='check: —', result=str(max(st['depth'])))
    longest = max(st['depth'])
    emit(L('return max(depth)'), f'{longest} terms: the longest chain of prerequisites has {longest} tasks, and each needs its own term. Node colours show the terms. '
         'One pass over the edges in topological order: O(V + E). This is the pattern for any best path in a DAG (longest, shortest, number of paths): '
         'when a node is reached, everything that leads into it is already final.')
    return trace


def topo_sections():
    S = lambda *a, **k: section(TOPO_SOURCE, *a, **k)
    K, D = 'def topo_kahn(', 'def topo_dfs('
    return [
        S('d-init', 'Every task new, nothing finished', D, 'order = []',
          hint='Track each task as new, on the current path, or done; collect tasks as they finish.'),
        S('d-visit', 'Finish everything after u first', 'def dfs(u)', ('return False', 'not dfs(v)'), D,
          hint='Mark u on the path, then finish each task that depends on it; meeting the path again is a cycle.',
          prompt='Explain why u can only be appended after every task that depends on it is finished, and what meeting a task on the current path means.'),
        S('d-finish', 'Done: append u', 'state[u] = 2', 'return True', D,
          hint='Once everything after u is finished, u is done and goes into the order.'),
        S('d-roots', 'Every task, then reverse', 'for u in range(n)', 'return order[::-1]', D,
          hint='Start from every task not yet done; the finish order reversed puts each task before what depends on it.'),
        S('k-count', 'Count what each task waits for', K, 'indeg[v] += 1',
          hint='For each edge u → v, v waits for one more task.'),
        S('k-start', 'Queue what waits for nothing', 'queue = deque(', 'order = []', K,
          hint='Tasks with no prerequisites can start now; the order starts empty.'),
        S('k-take', 'Take a ready task; free what waited on it', 'while queue', 'queue.append(v)', K,
          hint='The taken task goes next in the order; each task it unblocks waits for one fewer, and joins the queue at zero.',
          prompt='Explain why a task can be placed once its indegree reaches 0, and why every edge then points forward in the order.'),
        S('k-check', 'All placed, or a cycle', 'return order if', None, K,
          hint='If some task never got free, it waits on a cycle: no order exists.'),
        S('l-order', 'A topological order first', 'def longest_path(', 'return -1', 'def longest_path(',
          hint='Get a topological order; an empty one means a cycle, so there is no answer.'),
        S('l-relax', 'In that order, push each task\'s depth to what depends on it', 'depth = [1] * n', 'depth[v] = max(', 'def longest_path(',
          hint='Every task starts at depth 1. Going through the order, each task says to those after it: you come at least one later than me.',
          prompt='Explain why processing the tasks in topological order makes each depth final by the time it is used, and why that fails on a graph with a cycle.'),
        S('l-return', 'The deepest task is the answer', 'return max(depth)', None, 'def longest_path(',
          hint='The largest depth is the length of the longest chain.'),
    ]


def topo_scene(header):
    ktrace, adj = topo_kahn_trace()
    dtrace, _ = topo_dfs_trace()
    LK = lambda t, a=None: topo_line('topo_kahn', t, a)
    LD = lambda t, a=None: topo_line('topo_dfs', t, a)

    def graph(c, fill, counts=False):
        lined = f"{c('lined')} == 1"
        return {'id': 'graph', 'type': 'graph', 'label': 'graph', 'lengthExpr': str(TOPO_N), 'valueExpr': 'idx',
                # Lined up at the end: each task at its place in the result, so every arrow points to the right.
                'positionExpr': [f"{lined} ? -5.6 + arrayAt({c('rank')}, idx) * 1.5 : dataTable('topoNodes', idx, 'x')",
                                 f"{lined} ? 2.0 : dataTable('topoNodes', idx, 'y')", '0'],
                'nodeShape': 'rect', 'nodeWidth': 0.8, 'nodeHeight': 0.8, 'nodeCornerRadius': 0.4, 'valueLabel': 'inside', 'showIndices': False,
                # Kahn's placed tasks are pale while peeling; lined up at the end, the order is shown in full colour.
                'colorExpr': f"{lined} ? '#77bfae' : ({fill})" if counts else fill,
                'connectTo': {'indexExpr': "dataTable('topoNodes', idx, 'adj')", 'pinned': True, 'arrow': True,
                              'bendExpr': f"{lined} ? 0.35 : 0.08", 'color': '#7f93aa',
                              'colorExpr': f"idx == {c('u')} and to == {c('v')} ? '{GOLD}' : ''", 'highlightExpr': f"idx == {c('u')} and to == {c('v')}",
                              **(edge_counts(c) if counts else {})}}

    def common(c, L):
        return [
            {'id': 'adj-u', 'type': 'array', 'label': 'adj[u]', 'codeSymbol': 'adj[u]', 'labelSide': 'left', 'origin': [6.4, 3.0, 0],
             'cellSize': 1.1, 'fontSize': 16, 'indexFontSize': 10, 'axisLabels': 'plane',
             'lengthExpr': f"arrayCount({c('adjU')})", 'valueExpr': f"arrayAt({c('adjU')}, idx)", 'highlightExpr': f"idx == {c('vi')}",
             'connectTo': {'object': 'graph', 'indexExpr': 'value', 'pinned': True, 'arrow': True, 'color': '#8aa0b8', 'highlightExpr': f"idx == {c('vi')}"},
             'markers': [{'type': 'step_marker', 'indexName': 'v', 'indexExpr': c('vi'), 'valueExpr': c('v'), 'visibleExpr': f"{c('vi')} >= 0", 'color': GOLD}]},
            {'id': 'order', 'type': 'array', 'label': 'order', 'codeSymbol': 'order', 'labelSide': 'left', 'origin': [-2.3, -3.8, 0], 'cellSize': 1.15,
             'fontSize': 15, 'axisLabels': 'plane', 'color': '#77bfae',
             'lengthExpr': f"arrayCount({c('order')})", 'valueExpr': f"arrayAt({c('order')}, idx)",
             'highlightExpr': f"idx == arrayCount({c('order')}) - 1 and {c('line')} == {L('order.append(u)')}"},
            label('u', f"{c('u')} < 0 ? 'u: —' : concat('u = ', {c('u')})", ['graph', c('u')], L('def dfs(u)') if L is LD else L('u = queue.popleft()'), 'topological-sort'),
            {**label('v', f"{c('v')} < 0 ? 'v: —' : concat('v = ', {c('v')})", ['graph', c('v')], L('for v in adj[u]'), 'topological-sort'), 'tooltipExpr': c('vTip')},
            label('order-len', f"concat('len(order) = ', arrayCount({c('order')}))", ['order', '0'], L('order.append(u)'), 'topological-sort'),
            {**label('check', c('checkText'), None, L('if state[v] == 1') if L is LD else L('if indeg[v] == 0'), 'topological-sort'),
             'highlightExpr': f"not equalText({c('checkText')}, 'check: —')"},
            label('result', f"concat('result: ', {c('result')})", None, L('return order'), 'topological-sort'),
        ]

    k = lambda col: f"dataTable('topo_kahn', frame, '{col}')"
    taken = lambda i: f"keyIndex({k('order')}, {i}) >= 0"
    # Peeled off (placed in the order) the nodes go pale, as the degree scene's peeled leaves do.
    kahn = [graph(k, f"idx == {k('u')} ? '{GOLD}' : ({taken('idx')} ? {PALE} : (keyIndex({k('queue')}, idx) >= 0 ? '#e67db0' : ''))", counts=True),
            *common(k, LK),
            {'id': 'indeg', 'type': 'array', 'label': 'indeg', 'codeSymbol': 'indeg', 'labelSide': 'left', 'origin': [-2.3, -1.0, 0], 'cellSize': 1.15,
             'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane', 'lengthExpr': str(TOPO_N), 'valueExpr': f"arrayAt({k('indeg')}, idx)",
             'colorExpr': f"{taken('idx')} ? {PALE} : (arrayAt({k('indeg')}, idx) == 0 ? '#e67db0' : '')", 'highlightExpr': f"idx == {k('v')}"},
            {'id': 'queue', 'type': 'array', 'label': 'queue', 'codeSymbol': 'queue', 'labelSide': 'left', 'origin': [-2.3, -2.4, 0], 'cellSize': 1.15,
             'fontSize': 15, 'axisLabels': 'plane', 'color': '#e67db0', 'showIndices': False,
             'lengthExpr': f"arrayCount({k('queue')})", 'valueExpr': f"arrayAt({k('queue')}, idx)",
             'highlightExpr': f"idx == arrayCount({k('queue')}) - 1 and {k('line')} == {LK('queue.append(v)')}"},
            {**label('indeg-v', f"{k('v')} < 0 ? 'indeg[v]: —' : concat('indeg[v] = ', arrayAt({k('indeg')}, {k('v')}))",
                     ['indeg', k('v')], LK('indeg[v] -= 1'), 'topological-sort'), 'highlightExpr': f"{k('v')} >= 0"},
            label('queue-len', f"concat('len(queue) = ', arrayCount({k('queue')}))", ['queue', '0'], LK('while queue'), 'topological-sort')]
    d = tr
    on = lambda i, v: f"arrayAt({d('state')}, {i}) == {v}"
    dfs = [graph(d, f"idx == {d('u')} ? '{GOLD}' : ({on('idx', 1)} ? '#e67db0' : ({on('idx', 2)} ? '#77bfae' : ''))"),
           *common(d, LD),
           {'id': 'state', 'type': 'array', 'label': 'state', 'codeSymbol': 'state', 'labelSide': 'left', 'origin': [-2.3, -1.0, 0], 'cellSize': 1.15,
            'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane', 'lengthExpr': str(TOPO_N), 'valueExpr': f"arrayAt({d('state')}, idx)",
            'colorExpr': f"{on('idx', 1)} ? '#e67db0' : ({on('idx', 2)} ? '#77bfae' : '')", 'highlightExpr': f"idx == {d('v')}"},
           {'id': 'stack', 'type': 'stack', 'arrayLayout': 'horizontal', 'label': 'call stack', 'origin': [-2.3, -2.4, 0], 'cellSize': 1.15,
            'showTop': False, 'containerColor': '#e67db0', 'fontSize': 15, 'axisLabels': 'plane', 'color': '#e67db0',
            'lengthExpr': f"arrayCount({d('path')})", 'valueExpr': f"arrayAt({d('path')}, idx)", 'highlightExpr': f"idx == arrayCount({d('path')}) - 1"},
           {**label('state-v', f"{d('v')} < 0 ? 'state[v]: —' : concat('state[v] = ', arrayAt({d('state')}, {d('v')}))",
                    ['state', d('v')], LD('if state[v] == 1'), 'topological-sort'), 'highlightExpr': f"{d('v')} >= 0"}]
    # The longest-path step: the tasks stand in topological order; a task's colour is its term.
    ltrace = topo_longest_trace()
    lp = lambda col: f"dataTable('topo_longest', frame, '{col}')"
    LL = lambda t: topo_line('longest_path', t)
    dep = f"arrayAt({lp('depth')}, idx)"
    term = f"({dep} == 1 ? '#77bfae' : ({dep} == 2 ? '#6ea8e0' : ({dep} == 3 ? '#e5a65c' : ({dep} == 4 ? '#b69bea' : ''))))"
    longest = [
        graph(lp, f"idx == {lp('u')} ? '{GOLD}' : {term}"),
        {'id': 'adj-u', 'type': 'array', 'label': 'adj[u]', 'codeSymbol': 'adj[u]', 'labelSide': 'left', 'origin': [6.4, 3.0, 0],
         'cellSize': 1.1, 'fontSize': 16, 'indexFontSize': 10, 'axisLabels': 'plane',
         'lengthExpr': f"arrayCount({lp('adjU')})", 'valueExpr': f"arrayAt({lp('adjU')}, idx)", 'highlightExpr': f"idx == {lp('vi')}",
         'connectTo': {'object': 'graph', 'indexExpr': 'value', 'pinned': True, 'arrow': True, 'color': '#8aa0b8', 'highlightExpr': f"idx == {lp('vi')}"},
         'markers': [{'type': 'step_marker', 'indexName': 'v', 'indexExpr': lp('vi'), 'valueExpr': lp('v'), 'visibleExpr': f"{lp('vi')} >= 0", 'color': GOLD}]},
        {'id': 'depth', 'type': 'array', 'label': 'depth', 'codeSymbol': 'depth', 'labelSide': 'left', 'origin': [-2.3, -1.0, 0], 'cellSize': 1.15,
         'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane', 'lengthExpr': str(TOPO_N), 'valueExpr': dep,
         'colorExpr': term, 'highlightExpr': f"idx == {lp('v')}"},
        {'id': 'order', 'type': 'array', 'label': 'order', 'codeSymbol': 'order', 'labelSide': 'left', 'origin': [-2.3, -3.4, 0], 'cellSize': 1.15,
         'fontSize': 15, 'axisLabels': 'plane', 'color': '#77bfae',
         'lengthExpr': f"arrayCount({lp('order')})", 'valueExpr': f"arrayAt({lp('order')}, idx)", 'highlightExpr': f"idx == {lp('pos')}",
         'markers': [{'type': 'step_marker', 'indexName': 'u', 'indexExpr': lp('pos'), 'valueExpr': lp('u'), 'visibleExpr': f"{lp('pos')} >= 0", 'color': GOLD}]},
        label('u', f"{lp('u')} < 0 ? 'u: —' : concat('u = ', {lp('u')})", ['graph', lp('u')], LL('for u in order'), 'topological-sort'),
        {**label('v', f"{lp('v')} < 0 ? 'v: —' : concat('v = ', {lp('v')})", ['graph', lp('v')], LL('for v in adj[u]'), 'topological-sort'), 'tooltipExpr': lp('vTip')},
        {**label('check', lp('checkText'), ['depth', lp('v')], LL('depth[v] = max('), 'topological-sort'),
         'highlightExpr': f"not equalText({lp('checkText')}, 'check: —')"},
        label('result', f"concat('terms: ', {lp('result')})", None, LL('return max(depth)'), 'topological-sort'),
    ]
    return run_scene('topological-sort', 'Order by dependencies (topological sort)', header, """**Signal:** prerequisites, build order, task scheduling: "in what order can everything run?"

An edge **u → v** means *u must come before v* (a course before the one that needs it, a library before the code that uses it). A **topological order** lists every node so that **every edge points forward**. It exists exactly when there is no cycle, and there is usually more than one.

**Mind the direction when you build the graph.** Course Schedule gives pairs `[course, prerequisite]`: the edge runs **prerequisite → course**, so it is `adj[b].append(a)` for a pair `[a, b]`. Building it the other way round is the most common mistake on these problems, and it is easy to miss: the result is a valid-looking order, exactly reversed.

## 1. DFS: finish order, reversed (this step)

DFS finishes a task only after **everything that depends on it** has finished, so appending each task when it finishes lists them dependents-first. Reversed, that puts every task before what depends on it. Watch the first search: it goes 0 → 2 → 4 → 3, four calls deep, and 3 (which nothing depends on) is the **first** to finish, while 0 finishes only after everything below it. Meeting a task that is still on the current path is a cycle: `dfs` returns False, and the function returns `[]`.

## 2. Kahn: take what waits for nothing (next step)

Count each task's **indegree**, the number of things it waits for. Tasks at 0 are ready: queue them. Take one, append it to the order, and remove its edges: each task it unblocks waits for one fewer, and joins the queue when it reaches 0. Pink tasks are ready; a placed task goes pale, peeled off the graph like the degree scene's leaves, and the thick edges into a task are the ones it still waits for. Here 0 and 5 start; 1 is freed by 0, 2 needs both 0 and 5, 4 needs 1 and 2, and 3 comes last.

If the queue empties before every task is placed, the rest wait on each other in a loop: a cycle, and no order exists. That is the `len(order) == n` test on the last line, and what Course Schedule II asks for (return `[]`). The cycle scene's third step plays exactly that case.

DFS gives **5, 0, 1, 2, 4, 3** and Kahn gives **0, 5, 1, 2, 4, 3**: both have every arrow pointing forward. At the end of each step the tasks line up in their order, so you can check it.

## 3. What the order is for: the longest chain (third step)

An order is rarely the final answer; it is what makes other questions easy. **Parallel Courses** asks for the fewest terms when each course takes one term: that is the number of courses on the **longest chain** of prerequisites. `longest_path` goes through the tasks in topological order and tells each task's dependents "you come at least one later than me". Because everything a task waits on stands earlier in the order, its own value is **final** by the time it is used, so one pass over the edges is enough.

The same loop with `min` and edge weights gives **shortest paths in a DAG** in O(V + E), negative weights included, with no heap; with a sum it counts paths. Any "best path through dependencies" is this pattern.

**Cost:** O(V + E) for both.

**Practice:** Course Schedule II, Alien Dictionary, Parallel Courses, Minimum Height Trees.""",
        'Explain what a topological order is and why it exists exactly when there is no cycle. Ask the learner to predict which task finishes next in DFS, and which task is ready next in Kahn. In the third step, explain why going through the tasks in topological order makes each depth final before it is used, and how that gives the longest chain in one pass.',
        'topo.py', TOPO_SOURCE, dtrace, dfs,
        sections=topo_sections(), annotations=topo_annotations(), call_entry=topo_line('topo_dfs', 'def dfs(u)'),
        data={'topoNodes': [{'x': x, 'y': y, 'adj': a} for (x, y), a in zip(TOPO_POS, adj)]},
        first={'title': 'DFS: finish order, reversed', 'description': 'A task finishes after everything that depends on it.'},
        more=[{'id': 'kahn', 'title': "Kahn: take what waits for nothing", 'description': 'Indegrees, a queue of ready tasks, and the order they leave in.',
               'table': 'topo_kahn', 'trace': ktrace, 'elements': kahn},
              {'id': 'longest', 'title': 'Use the order: the longest chain', 'description': 'In topological order, each task pushes its depth to what depends on it.',
               'table': 'topo_longest', 'trace': ltrace, 'elements': longest}])


# ── 9. Union-find: edges arrive one by one; each node points to a parent, and the parent pointers form a forest ──
UF_SOURCE = """def count_groups(n, edges):
    parent = list(range(n))  # each node starts as its own root
    rank = [0] * n

    def find(x):
        if parent[x] != x:
            parent[x] = find(parent[x])  # path compression
        return parent[x]

    def union(a, b):
        ra, rb = find(a), find(b)
        if ra == rb:
            return False  # already connected: the edge closes a cycle
        if rank[ra] < rank[rb]:
            ra, rb = rb, ra
        parent[rb] = ra  # the shorter tree goes under the taller
        if rank[ra] == rank[rb]:
            rank[ra] += 1
        return True

    groups = n
    for a, b in edges:
        if union(a, b):
            groups -= 1
    return groups"""
UF_N = 9
UF_EDGES = [(0, 1), (2, 3), (0, 2), (4, 5), (5, 6), (3, 1), (6, 3), (7, 6)]
UF_POS = [(-6.0, 3.6), (-4.4, 3.6), (-6.0, 2.0), (-4.4, 2.0), (-2.8, 3.6), (-1.2, 3.6), (-2.8, 2.0), (-2.8, 0.5), (-1.2, 0.5)]
UF_PALETTE = ['#6ea8e0', '#e5a65c', '#77bfae', '#e67db0', '#b39ddb', '#d4c86a', '#7fc8e8', '#e0896e', '#a3b86c']
UF_ROW, UF_X0, UF_DX = (3.55, 2.2, 0.85), 0.8, 0.95


def uf_forest(parent):
    """Where each node sits in the parent-pointer forest: roots on the top row in index order, each child a row
    below its parent, every tree as wide as its leaves."""
    kids = [[] for _ in parent]
    for i, p in enumerate(parent):
        if p != i: kids[p].append(i)
    width = lambda i: max(1, sum(width(k) for k in kids[i]))
    xs, ys = [0.0] * len(parent), [0.0] * len(parent)
    def place(i, left, depth):
        xs[i] = UF_X0 + (left + (width(i) - 1) / 2) * UF_DX
        ys[i] = UF_ROW[min(depth, len(UF_ROW) - 1)]
        for k in kids[i]:
            place(k, left, depth + 1); left += width(k)
    left = 0
    for r in (i for i, p in enumerate(parent) if p == i):
        place(r, left, 0); left += width(r)
    return xs, ys


def uf_trace():
    """count_groups on UF_EDGES. Per frame: parent, rank, groups; ei (the edge being processed), a, b; x and path (the
    find calls waiting, their arguments) with calls (their call-site lines, for the Code panel's call arrows); ra, rb;
    changed (the node whose pointer just moved); merged and redundant (edges as [a, b]); root (each node's group root,
    for its colour); fx, fy (forest layout); checkText; result."""
    L = lambda t: line_of(UF_SOURCE, t)
    st = {'parent': list(range(UF_N)), 'rank': [0] * UF_N, 'groups': '—', 'ei': -1, 'a': -1, 'b': -1, 'x': -1, 'path': [], 'calls': [],
          'ra': -1, 'rb': -1, 'changed': -1, 'merged': [], 'redundant': [], 'root': list(range(UF_N)), 'fx': [], 'fy': [],
          'checkText': 'check: —', 'result': '—'}
    trace, emit0 = recorder(st)
    def root_of(i):
        while st['parent'][i] != i: i = st['parent'][i]
        return i
    def emit(line, message):
        st['root'] = [root_of(i) for i in range(UF_N)]
        st['fx'], st['fy'] = uf_forest(st['parent'])
        emit0(line, message)
    def setp(i, v): st['parent'] = [v if j == i else p for j, p in enumerate(st['parent'])]

    emit(L('parent = list(range(n))'), f'Every node is its own root: {UF_N} groups of one.')
    emit(L('rank = [0] * n'), 'rank bounds each tree\'s height; every tree starts at height 0.')

    def find(x, site):
        st['path'] = st['path'] + [x]; st['calls'] = st['calls'] + [site]; st['x'] = x
        p = st['parent'][x]
        if p == x:
            emit(L('if parent[x] != x'), f'parent[{x}] = {x}: {x} is a root. find returns {x}.')
            r = x
        else:
            emit(L('if parent[x] != x'), f'parent[{x}] = {p}: not a root. Ask {p} for the root.')
            r = find(p, L('parent[x] = find(parent[x])'))
            st['x'] = x
            if p != r:
                setp(x, r); st['changed'] = x
                emit(L('parent[x] = find(parent[x])'), f'Path compression: {x} now points straight at the root {r}, skipping {p}.')
                st['changed'] = -1
            else:
                emit(L('return parent[x]'), f'{x}\'s parent {p} is the root. find returns {r}.')
        st['path'] = st['path'][:-1]; st['calls'] = st['calls'][:-1]
        st['x'] = st['path'][-1] if st['path'] else -1
        return r

    st['groups'] = UF_N
    emit(L('groups = n'), f'groups = {UF_N}: no edge has joined anything yet.')
    for ei, (a, b) in enumerate(UF_EDGES):
        st.update(ei=ei, a=a, b=b, ra=-1, rb=-1, checkText='check: —')
        emit(L('for a, b in edges'), f'Edge {a} – {b} arrives.')
        site = L('ra, rb = find(a), find(b)')
        ra = find(a, site); st['ra'] = ra
        rb = find(b, site); st['rb'] = rb
        emit(L('ra, rb = find(a), find(b)'), f'{a}\'s root is {ra}; {b}\'s root is {rb}.')
        if ra == rb:
            st['checkText'] = f'ra = rb = {ra}: already connected'
            emit(L('if ra == rb'), f'Both are in {ra}\'s group already: the edge closes a cycle.')
            st['redundant'] = st['redundant'] + [[a, b]]
            emit(L('return False  # already'), f'{a} – {b} is redundant: nothing to merge. groups stays {st["groups"]}.')
            continue
        st['checkText'] = f'ra = {ra}, rb = {rb}: different groups'
        emit(L('if ra == rb'), 'Different roots: two groups to merge.')
        rk = st['rank']
        emit(L('if rank[ra] < rank[rb]'), f'rank[{ra}] = {rk[ra]}, rank[{rb}] = {rk[rb]}: ' + ('swap, so ra is the taller tree.' if rk[ra] < rk[rb] else 'ra is at least as tall.'))
        if rk[ra] < rk[rb]:
            ra, rb = rb, ra; st.update(ra=ra, rb=rb)
            emit(L('ra, rb = rb, ra'), f'Now ra = {ra}, rb = {rb}.')
        setp(rb, ra); st['changed'] = rb
        st['merged'] = st['merged'] + [[a, b]]
        emit(L('parent[rb] = ra'), f'Link root {rb} under {ra}: one group now.')
        st['changed'] = -1
        # The test that decides whether the rank grows: shown on every merge, since raising it always is the usual mistake.
        equal = st['rank'][ra] == st['rank'][rb]
        st['checkText'] = f'rank[{ra}] = {st["rank"][ra]}, rank[{rb}] = {st["rank"][rb]}: ' + ('equal' if equal else 'not equal')
        emit(L('if rank[ra] == rank[rb]'), f'rank[{ra}] = {st["rank"][ra]}, rank[{rb}] = {st["rank"][rb]}: ' +
             ('two trees of the same height, so the joined one is a level taller.' if equal else
              f'the taller tree took in the shorter one, which fits under it: the height does not change, and rank[{ra}] stays {st["rank"][ra]}.'))
        if equal:
            st['rank'] = [r + 1 if j == ra else r for j, r in enumerate(st['rank'])]
            emit(L('rank[ra] += 1'), f'Equal heights, so the joined tree is one taller: rank[{ra}] = {st["rank"][ra]}.')
        st['groups'] -= 1; st['checkText'] = 'check: —'
        emit(L('groups -= 1'), f'Two groups became one: groups = {st["groups"]}.')
    st.update(ei=-1, a=-1, b=-1, ra=-1, rb=-1, result=str(st['groups']))
    emit(L('return groups'), f'{st["groups"]} groups: {{0, 1, 2, 3, 4, 5, 6, 7}} and {{8}}, which no edge touched.')
    return trace


def uf_annotations():
    """The Code panel's hover docs for union_find.py."""
    S = UF_SOURCE
    return [
        kg(doc('count_groups', 'How many connected groups `n` nodes form once `edges` join them, by union-find. Nearly $O(1)$ per edge.'),
           'dsa.union-find', 'dsa.connected-components'),
        doc('n', 'How many nodes there are, numbered `0` to `n - 1`.'),
        doc('edges', 'The connections, as `(a, b)` pairs.'),
        doc('parent', 'Each node\'s parent in its group\'s tree; a root is its own parent. Two nodes are in one group when they share a root.'),
        kg(doc('rank', 'An upper bound on each root\'s tree height, so the shorter tree goes under the taller and trees stay flat.'),
           'dsa.union-by-rank', 'dsa.union-find'),
        doc('find', 'The root of `x`\'s group, flattening the path on the way so the next `find` is quicker.'),
        doc('union', 'Joins the groups of `a` and `b`; `False` if they were already one group.'),
        doc('x', 'The node whose root is wanted.'),
        doc('a', 'One end of an edge.'),
        doc('b', 'The other end of the edge.'),
        doc('ra', 'The root of `a`\'s group: after the swap, the taller tree\'s root.'),
        doc('rb', 'The root of `b`\'s group: after the swap, the shorter tree\'s root.'),
        doc('groups', 'How many groups there are so far: `n` at first, one fewer for each edge that joins two.'),
        doc_expr(S, 'parent = list(range(n))', 'list(range(n))', 'Every node its own root: `n` groups of one.'),
        kg(doc_expr(S, 'parent[x] = find(parent[x])', 'parent[x] = find(parent[x])', 'Path compression: `x` points straight at its root from now on, and so does every node on the way.'),
           'dsa.path-compression', 'dsa.union-find'),
        kg(doc_expr(S, 'if ra == rb', 'ra == rb', 'Same root: `a` and `b` are already connected, so this edge closes a cycle.'),
           'dsa.union-find', 'dsa.graph-cycle-detection'),
        kg(doc_expr(S, 'if rank[ra] < rank[rb]', 'rank[ra] < rank[rb]', 'Union by rank: `ra` should be the taller tree, so swap if it isn\'t.'),
           'dsa.union-by-rank', 'dsa.union-find'),
        doc_expr(S, 'parent[rb] = ra', 'parent[rb] = ra', 'One root under the other: the two groups are one.'),
        doc_expr(S, 'if rank[ra] == rank[rb]', 'rank[ra] == rank[rb]', 'Equal heights: the joined tree is one taller. Only then: a shorter tree fits under a taller one without adding a level. Raising the rank on every merge is the usual mistake, and it loses the $\\log n$ height bound.'),
        doc_expr(S, 'if union(a, b)', 'union(a, b)', '`True` only when the edge joined two groups, so the count drops.'),
    ]


def uf_sections():
    S = lambda *a, **k: section(UF_SOURCE, *a, **k)
    return [
        S('u-init', 'Every node its own root', 'def count_groups(', 'rank = [0] * n',
          hint='Each node points at itself: n groups of one, every tree of height 0.'),
        S('u-find', 'find: follow parents to the root, then point straight at it', 'def find(x)', 'return parent[x]',
          hint='A root points at itself; anything else asks its parent, and on the way back points directly at the root.',
          prompt='Explain how find reaches the root, and why pointing every node on the way straight at the root makes later finds faster.'),
        S('u-same', 'union: same root means already connected', 'def union(a, b)', 'return False',
          hint='Find both roots; if they are the same, the two are in one group already and the edge closes a cycle.'),
        S('u-link', 'Link the shorter tree under the taller', 'if rank[ra] < rank[rb]', 'return True', 'def union(a, b)',
          hint='Hang the shorter tree\'s root under the taller one\'s, so trees stay shallow; equal heights grow by one.',
          prompt='Explain why linking by rank keeps every tree\'s height at most log n, and what would happen if roots were linked the other way.'),
        S('u-count', 'Each merge removes one group', 'groups = n', 'return groups',
          hint='Start with n groups; every edge that joins two different groups leaves one fewer.'),
    ]


def uf_scene(header):
    trace = uf_trace()
    L = lambda t: line_of(UF_SOURCE, t)
    c = tr
    group = lambda i: f"dataTable('ufPalette', arrayAt({c('root')}, {i}), 'c')"
    cur = f"idx == {c('a')} and to == {c('b')}"
    merged = f"keyIndex({c('merged')}, [idx, to]) >= 0"
    redundant = f"keyIndex({c('redundant')}, [idx, to]) >= 0"
    adj = [[b for a, b in UF_EDGES if a == i] for i in range(UF_N)]
    node = {'nodeShape': 'rect', 'nodeWidth': 0.72, 'nodeHeight': 0.72, 'nodeCornerRadius': 0.36, 'valueLabel': 'inside', 'showIndices': False}
    elements = [
        {'id': 'graph', 'type': 'graph', 'label': 'graph', 'lengthExpr': str(UF_N), 'valueExpr': 'idx', **node,
         'positionExpr': ["dataTable('ufNodes', idx, 'x')", "dataTable('ufNodes', idx, 'y')", '0'],
         # Each node takes its group's colour; edges still to come are faint.
         'colorExpr': group('idx'),
         'connectTo': {'indexExpr': "dataTable('ufNodes', idx, 'adj')", 'pinned': True, 'arrow': False, 'color': '#323a45',
                       'colorExpr': f"{cur} ? '{GOLD}' : ({redundant} ? '#e06c75' : ({merged} ? {group('idx')} : ''))",
                       'highlightExpr': f"{cur} or {redundant}",
                       'widthExpr': f"{cur} or {merged} or {redundant} ? 2.4 : 1"}},
        {'id': 'forest', 'type': 'graph', 'label': 'parent pointers', 'lengthExpr': str(UF_N), 'valueExpr': 'idx', **node,
         'positionExpr': [f"arrayAt({c('fx')}, idx)", f"arrayAt({c('fy')}, idx)", '0'],
         'colorExpr': f"idx == {c('x')} ? '{GOLD}' : {group('idx')}",
         # A root's rank on its corner (a non-root's rank no longer matters).
         'badgeExpr': f"arrayAt({c('parent')}, idx) == idx ? concat('r', arrayAt({c('rank')}, idx)) : ''",
         # Each node's arrow points at its parent; a root points at itself and draws none.
         'connectTo': {'indexExpr': f"arrayAt({c('parent')}, idx) == idx ? -1 : arrayAt({c('parent')}, idx)", 'pinned': True, 'arrow': True,
                       'color': '#8aa0b8', 'colorExpr': f"idx == {c('changed')} ? '{GOLD}' : ''", 'highlightExpr': f"idx == {c('changed')}"}},
        *[{'id': f'title-{k}', 'type': 'text', 'text': t, 'position': [x, 4.7, 0], 'color': '#8aa0b8', 'fontSize': 13}
          for k, (t, x) in enumerate([('edges arrive', -3.6), ('parent pointers: a forest of roots', 4.6)])],
        {'id': 'parent', 'type': 'array', 'label': 'parent', 'codeSymbol': 'parent', 'labelSide': 'left', 'origin': [-2.3, -1.2, 0], 'cellSize': 1.0,
         'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane', 'lengthExpr': str(UF_N), 'valueExpr': f"arrayAt({c('parent')}, idx)",
         'colorExpr': group('idx'), 'highlightExpr': f"idx == {c('changed')} or idx == {c('x')}"},
        {'id': 'rank', 'type': 'array', 'label': 'rank', 'codeSymbol': 'rank', 'labelSide': 'left', 'origin': [-2.3, -2.5, 0], 'cellSize': 1.0,
         'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane', 'lengthExpr': str(UF_N), 'valueExpr': f"arrayAt({c('rank')}, idx)",
         'highlightExpr': f"idx == {c('ra')} and {c('line')} == {L('rank[ra] += 1')}"},
        {'id': 'edges', 'type': 'array', 'label': 'edges', 'codeSymbol': 'edges', 'labelSide': 'left', 'origin': [-2.3, -3.8, 0], 'cellSize': 1.15,
         'fontSize': 16, 'indexFontSize': 10, 'axisLabels': 'plane', 'itemType': 'text', 'lengthExpr': str(len(UF_EDGES)),
         'valueExpr': "dataTable('ufEdges', idx, 'name')",
         'colorExpr': f"keyIndex({c('redundant')}, dataTable('ufEdges', idx, 'pair')) >= 0 ? '#e06c75' : "
                      f"(keyIndex({c('merged')}, dataTable('ufEdges', idx, 'pair')) >= 0 ? '#77bfae' : '')",
         'highlightExpr': f"idx == {c('ei')}"},
        {'id': 'stack', 'type': 'stack', 'arrayLayout': 'horizontal', 'label': 'find', 'origin': [6.0, -0.1, 0], 'cellSize': 0.95,
         'showTop': False, 'containerColor': '#e67db0', 'fontSize': 15, 'axisLabels': 'plane', 'color': '#e67db0',
         'lengthExpr': f"arrayCount({c('path')})", 'valueExpr': f"arrayAt({c('path')}, idx)", 'highlightExpr': f"idx == arrayCount({c('path')}) - 1"},
        label('a', f"{c('a')} < 0 ? 'a: —' : concat('a = ', {c('a')})", ['graph', c('a')], L('for a, b in edges'), 'union-find'),
        label('b', f"{c('b')} < 0 ? 'b: —' : concat('b = ', {c('b')})", ['graph', c('b')], L('for a, b in edges'), 'union-find'),
        label('x', f"{c('x')} < 0 ? 'x: —' : concat('x = ', {c('x')})", ['forest', c('x')], L('def find(x)'), 'union-find'),
        {**label('parent-x', f"{c('x')} < 0 ? 'parent[x]: —' : concat('parent[x] = ', arrayAt({c('parent')}, {c('x')}))",
                 ['parent', c('x')], L('if parent[x] != x'), 'union-find'), 'highlightExpr': f"{c('x')} >= 0"},
        label('ra', f"{c('ra')} < 0 ? 'ra: —' : concat('ra = ', {c('ra')})", ['parent', c('ra')], L('ra, rb = find(a), find(b)'), 'union-find'),
        label('rb', f"{c('rb')} < 0 ? 'rb: —' : concat('rb = ', {c('rb')})", ['parent', c('rb')], L('ra, rb = find(a), find(b)'), 'union-find'),
        {**label('check', c('checkText'), None, L('if ra == rb'), 'union-find'), 'highlightExpr': f"not equalText({c('checkText')}, 'check: —')"},
        label('groups', f"concat('groups = ', {c('groups')})", None, L('groups -= 1'), 'union-find'),
        label('result', f"concat('result: ', {c('result')})", None, L('return groups'), 'union-find'),
    ]
    return run_scene('union-find', 'Group as edges arrive (union-find)', header, """**Signal:** connectivity that grows edge by edge: counting groups, "are these two connected?", a redundant edge, merging accounts.

Union-find keeps a **group label that can merge**. Every node points to a **parent**; following parents ends at the group's **root**, a node that points at itself. Two nodes are connected exactly when they reach the same root. The left shows the graph as its edges arrive; the right shows the parent pointers, a **forest** with one tree per group and its root on top.

- **find(x)** follows parents up to the root. On the way back it points every node it passed **straight at the root** (path compression), so the next find is one hop.
- **union(a, b)** finds both roots. The same root means a and b are already connected: the edge closes a **cycle** (drawn red). Different roots: hang one root under the other, and two groups become one.

**Union by rank** hangs the **shorter** tree under the taller one, so no tree grows taller than log n; equal heights grow by one. Each root's rank shows on its corner in the forest (r0, r1, r2). Watch 3 → 2 → 0: when edge 3 – 1 arrives, find(3) climbs two hops and then points 3 straight at 0. Edge 3 – 1 itself is redundant: 3 and 1 already share root 0.

Counting is free: start with n groups and subtract one per successful union. Here 9 nodes and 7 merges leave **2 groups**; node 8 never meets an edge.

**Cost:** with both tricks, about O(α(n)) per operation, effectively constant. No traversal is repeated as edges arrive.

**Practice:** Number of Provinces, Redundant Connection, Accounts Merge, Number of Connected Components.""",
        'Explain how parent pointers represent groups, why path compression and union by rank keep the trees flat, and how an edge whose ends share a root closes a cycle. Ask the learner to predict each find\'s root and which edge will be redundant.',
        'union_find.py', UF_SOURCE, trace, elements,
        sections=uf_sections(), annotations=uf_annotations(), call_entry=line_of(UF_SOURCE, 'def find(x)'),
        data={'ufNodes': [{'x': x, 'y': y, 'adj': a} for (x, y), a in zip(UF_POS, adj)],
              'ufEdges': [{'name': f'{a}–{b}', 'pair': [a, b]} for a, b in UF_EDGES],
              'ufPalette': [{'c': col} for col in UF_PALETTE]},
        first={'title': 'Merge groups as edges arrive', 'description': 'find climbs to the root; union links two roots.'})


# ── 10. Minimum spanning tree: Kruskal (sorted edges + union-find), then Prim (a min-heap growing one tree) ──
MST_SOURCE = """import heapq

def kruskal(n, edges):
    parent = list(range(n))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]  # path halving
            x = parent[x]
        return x

    tree, cost = [], 0
    for w, a, b in sorted(edges):
        ra, rb = find(a), find(b)
        if ra == rb:
            continue  # would close a cycle
        parent[rb] = ra
        tree.append((a, b))
        cost += w
        if len(tree) == n - 1:
            break
    return (cost, tree) if len(tree) == n - 1 else None  # None: not connected

def prim(n, adj):
    seen = [False] * n
    heap = [(0, 0, -1)]  # (weight, node, reached from)
    tree, cost = [], 0
    while heap and len(tree) < n - 1:
        w, u, p = heapq.heappop(heap)
        if seen[u]:
            continue  # a cheaper edge reached u first
        seen[u] = True
        cost += w
        if p >= 0:
            tree.append((p, u))
        for v, wv in adj[u]:
            if not seen[v]:
                heapq.heappush(heap, (wv, v, u))
    return (cost, tree) if len(tree) == n - 1 else None  # None: not connected"""
MST_N = 7
# Sorted, 2 – 5 (6) and 2 – 4 (7) both come after 2 is joined through 1 – 2 (5): two edges are rejected as cycles
# before 0 – 3 (8) completes the tree.
MST_EDGES = [(0, 1, 4), (1, 2, 5), (0, 3, 8), (1, 4, 2), (2, 4, 7), (2, 5, 6), (3, 4, 9), (4, 5, 1), (3, 6, 3), (4, 6, 10), (5, 6, 11)]
MST_POS = [(-6.0, 3.4), (-3.6, 4.1), (-1.2, 3.4), (-6.0, 1.0), (-3.6, 1.8), (-1.2, 1.0), (-3.6, -0.4)]
MST_TREE, MST_REJECT, MST_FRONTIER = '#4fdca4', '#e06c75', '#e67db0'


def mst_line(fn, text, after=None):
    """The line of text inside function fn (searched from the line holding after, when given)."""
    lines = MST_SOURCE.split('\n')
    k = next(i for i, l in enumerate(lines) if f'def {fn}(' in l)
    if after: k = next(i for i, l in enumerate(lines) if i >= k and after in l)
    return next(i + 1 for i, l in enumerate(lines) if i >= k and text in l)


def kruskal_trace():
    """Kruskal on MST_EDGES. Per frame: ei (place in the sorted list), w, a, b, ra, rb; parent; root (each node's
    root, for its colour); tree and rejected (edges as [a, b]); cost; checkText; result."""
    L = lambda t, a=None: mst_line('kruskal', t, a)
    st = {'ei': -1, 'w': -1, 'a': -1, 'b': -1, 'ra': -1, 'rb': -1, 'parent': list(range(MST_N)), 'root': list(range(MST_N)),
          'tree': [], 'rejected': [], 'cost': 0, 'checkText': 'check: —', 'result': '—'}
    trace, emit0 = recorder(st)
    def find(x):
        while st['parent'][x] != x:
            st['parent'] = [st['parent'][st['parent'][x]] if j == x else p for j, p in enumerate(st['parent'])]
            x = st['parent'][x]
        return x
    def emit(line, message):
        root = lambda i: i if st['parent'][i] == i else root(st['parent'][i])
        st['root'] = [root(i) for i in range(MST_N)]
        emit0(line, message)
    emit(L('parent = list(range(n))'), f'Every node is its own group: {MST_N} pieces, no edge chosen.')
    emit(L('tree, cost = [], 0'), 'The tree starts empty, at cost 0.')
    for ei, (w, a, b) in enumerate(sorted((w, a, b) for a, b, w in MST_EDGES)):
        st.update(ei=ei, w=w, a=a, b=b, ra=-1, rb=-1, checkText='check: —')
        emit(L('for w, a, b in sorted(edges)'), f'Next cheapest edge: {a} – {b}, weight {w}.')
        ra, rb = find(a), find(b)
        st.update(ra=ra, rb=rb)
        emit(L('ra, rb = find(a), find(b)'), f'{a} is in {ra}\'s group, {b} in {rb}\'s.')
        if ra == rb:
            st['checkText'] = f'ra = rb = {ra}: same group'
            st['rejected'] = st['rejected'] + [[a, b]]
            emit(L('continue  # would close'), f'{a} and {b} are joined already: {a} – {b} would close a cycle. Skip it.')
            continue
        st['checkText'] = f'ra = {ra}, rb = {rb}: different groups'
        emit(L('if ra == rb'), 'Different groups: the edge joins two pieces, so it is safe to take.')
        st['parent'] = [ra if j == rb else p for j, p in enumerate(st['parent'])]
        emit(L('parent[rb] = ra'), f'Merge: {rb}\'s group joins {ra}\'s.')
        st['tree'] = st['tree'] + [[a, b]]
        emit(L('tree.append((a, b))'), f'Take {a} – {b}.')
        st['cost'] += w; st['checkText'] = 'check: —'
        emit(L('cost += w'), f'cost = {st["cost"]}.')
        if len(st['tree']) == MST_N - 1:
            emit(L('break'), f'{MST_N - 1} edges join all {MST_N} nodes: the tree is complete. The rest are never looked at.')
            break
    st.update(ei=-1, w=-1, a=-1, b=-1, ra=-1, rb=-1, result=f'cost {st["cost"]}')
    emit(L('return (cost, tree)'), f'{len(st["tree"])} edges for {MST_N} nodes, so everything is connected: the minimum spanning tree, total weight {st["cost"]}. '
         f'With fewer than {MST_N - 1} edges the graph would be in pieces, and there is no spanning tree: None.')
    return trace


def prim_trace(adj):
    """Prim from node 0. Per frame: w, u, p (the popped entry); v, wv (the neighbour and its edge's weight); heap (entries [w, v, from], sorted); seen; tree
    (edges as [from, to]); cost; checkText; result."""
    L = lambda t, a=None: mst_line('prim', t, a)
    st = {'w': -1, 'u': -1, 'p': -1, 'v': -1, 'wv': -1, 'heap': [], 'seen': [0] * MST_N, 'tree': [], 'cost': 0, 'checkText': 'check: —', 'result': '—'}
    trace, emit = recorder(st)
    emit(L('seen = [False] * n'), 'No node is in the tree yet.')
    st['heap'] = [[0, 0, -1]]
    emit(L('heap = [(0, 0, -1)]'), 'Start at node 0: it costs nothing to reach, and `-1` is a sentinel: reached from no node.')
    emit(L('tree, cost = [], 0'), 'The tree starts empty, at cost 0.')
    while st['heap'] and len(st['tree']) < MST_N - 1:
        emit(L('while heap'), f'{len(st["heap"])} candidate edge{"s" if len(st["heap"]) > 1 else ""} in the heap, {len(st["tree"])} of {MST_N - 1} edges taken.')
        (w, u, p), st['heap'] = st['heap'][0], st['heap'][1:]
        st.update(w=w, u=u, p=p, v=-1)
        emit(L('w, u, p = heapq.heappop(heap)'), f'Pop the cheapest: reach {u}' + (f' from {p} for {w}.' if p >= 0 else '.'))
        if st['seen'][u]:
            st['checkText'] = f'seen[{u}]: already in the tree'
            emit(L('continue  # a cheaper'), f'{u} is in the tree already, through a cheaper edge: skip this stale entry.')
            st['checkText'] = 'check: —'
            continue
        st['checkText'] = f'seen[{u}] = False: new'
        st['seen'] = [1 if j == u else s for j, s in enumerate(st['seen'])]
        emit(L('seen[u] = True'), f'{u} joins the tree.')
        st['cost'] += w; st['checkText'] = 'check: —'
        emit(L('cost += w'), f'cost = {st["cost"]}.')
        if p >= 0:
            st['tree'] = st['tree'] + [[p, u]]
            emit(L('tree.append((p, u))'), f'Take {p} – {u}: the cheapest edge leaving the tree.')
        for v, wv in adj[u]:
            st['v'], st['wv'] = v, wv
            if st['seen'][v]:
                continue
            st['heap'] = sorted(st['heap'] + [[wv, v, u]])
            emit(L('heapq.heappush(heap, (wv, v, u))'), f'{u} – {v} leaves the tree: push it, weight {wv}.')
        st.update(v=-1, wv=-1)
    st.update(w=-1, u=-1, p=-1)
    left = len(st['heap'])
    emit(L('while heap'), f'{MST_N - 1} edges join all {MST_N} nodes: the tree is complete. The {left} entr{"ies" if left != 1 else "y"} left in the heap '
         f'all lead to nodes already in the tree, and are never looked at.')
    st['result'] = f'cost {st["cost"]}'
    emit(L('return (cost, tree)'), f'Same total as Kruskal: {st["cost"]}. Had the heap run out before {MST_N - 1} edges, the graph would be in pieces: None.')
    return trace


def mst_annotations():
    """The Code panel's hover docs for mst.py: Kruskal's cheapest-edges-first, then Prim's growing tree."""
    K, P = 'def kruskal(', 'def prim('
    A = Ann(MST_SOURCE, K, P)
    return [
        doc('heapq', 'Python\'s binary heap: the smallest item comes off first; push and pop are $O(\\log n)$.'),
        kg(doc('kruskal', 'A minimum spanning tree from the cheapest edges first, skipping any that closes a cycle. $O(E \\log E)$ for the sort.'),
           'dsa.kruskal', 'dsa.mst', 'dsa.union-find'),
        kg(doc('prim', 'A minimum spanning tree grown from node `0`, always adding the cheapest edge leaving it. $O(E \\log V)$.'),
           'dsa.prim', 'dsa.mst', 'dsa.heap'),
        doc('n', 'How many nodes there are, numbered `0` to `n - 1`.'),
        doc('edges', 'Every edge as `(weight, a, b)`, so sorting puts the cheapest first.'),
        doc('adj', 'The adjacency list: `adj[u]` holds `(v, weight)` for each edge at `u`.'),
        doc('tree', 'The edges chosen so far.'),
        doc('cost', 'The total weight of the edges chosen so far.'),
        doc('parent', 'Union-find parents: two nodes are already connected by the tree when they share a root.'),
        doc('find', 'The root of `x`\'s group, halving the path as it goes.'),
        doc('x', 'The node whose root is wanted.'),
        doc('seen', 'Whether each node is in the tree yet.'),
        doc('heap', 'Edges leaving the tree, as `(weight, node, reached from)`, cheapest on top.'),
        A.name(K, 'w', 'This edge\'s weight.'),
        A.name(P, 'w', 'The weight of the edge that reached `u`.'),
        doc('a', 'One end of the edge.'),
        doc('b', 'The other end of the edge.'),
        doc('ra', 'The root of `a`\'s group.'),
        doc('rb', 'The root of `b`\'s group.'),
        doc('u', 'The node just taken off the heap: the cheapest to reach from the tree.'),
        doc('p', 'The tree node `u` was reached from; `-1` for the start.'),
        doc('v', 'A neighbour of `u`.'),
        doc('wv', 'The weight of the edge from `u` to `v`.'),
        kg(A.expr(K, 'parent[x] = parent[parent[x]]', 'parent[x] = parent[parent[x]]', 'Path halving: each node on the way skips to its grandparent, so later finds are shorter.'),
           'dsa.path-compression', 'dsa.union-find', 'dsa.kruskal'),
        kg(A.expr(K, 'for w, a, b in sorted(edges)', 'sorted(edges)', 'Cheapest first: a cheap edge is never passed over for a dearer one doing the same job.'),
           'dsa.kruskal', 'dsa.cut-property', 'dsa.mst'),
        kg(A.expr(K, 'if ra == rb', 'ra == rb', 'Already connected through the tree: this edge would close a cycle.'),
           'dsa.union-find', 'dsa.kruskal', 'dsa.graph-cycle-detection'),
        A.expr(K, 'if len(tree) == n - 1', 'len(tree) == n - 1', 'A tree on `n` nodes has `n - 1` edges: done, the rest need not be looked at.'),
        kg(A.expr(P, 'heap = [(0, 0, -1)]', '(0, 0, -1)', 'Node `0` reached for free from nowhere (`-1`, a sentinel: no node): the tree\'s first node.'),
           'dsa.sentinel', 'dsa.prim', 'dsa.heap'),
        kg(A.expr(P, 'if seen[u]', 'seen[u]', 'Already in the tree, reached by a cheaper edge earlier: this one is stale.'),
           'dsa.visited-set', 'dsa.prim'),
        kg(A.expr(P, 'heapq.heappush(heap, (wv, v, u))', '(wv, v, u)', 'Every edge out of the tree goes on the heap; the cheapest comes off next.'),
           'dsa.prim', 'dsa.heap', 'dsa.cut-property'),
    ]


def mst_sections():
    S = lambda *a, **k: section(MST_SOURCE, *a, **k)
    K, P = 'def kruskal(', 'def prim('
    return [
        S('k-init', 'Every node its own group', K, 'return x', K,
          hint='Union-find over the nodes: find follows parents to a group\'s root.'),
        S('k-scan', 'Cheapest edge first', 'tree, cost = [], 0', 'ra, rb = find(a), find(b)', K,
          hint='Look at the edges from cheapest to dearest, and find the groups of their two ends.'),
        S('k-take', 'Take it unless it closes a cycle', 'if ra == rb', 'break', K,
          hint='An edge inside one group would close a cycle; any other joins two pieces, so take it, until n - 1 are taken.',
          prompt='Explain why the cheapest edge joining two different groups is always safe to take (the cut property), and why an edge within a group is never needed.'),
        S('k-return', 'The total and the tree', 'return (cost, tree)', None, K),
        S('p-init', 'Start at node 0', P, 'tree, cost = [], 0', P,
          hint='A min-heap of candidate edges, starting with node 0 at no cost.'),
        S('p-pop', 'Pop the cheapest edge; skip it if stale', 'while heap', 'continue', P,
          hint='The cheapest candidate reaches a node; if that node is in the tree already, the entry is stale.'),
        S('p-add', 'Add the node; push its edges out', 'seen[u] = True', 'heapq.heappush', P,
          hint='Add the node and its edge to the tree, then push every edge from it to a node outside.',
          prompt='Explain why the cheapest edge leaving the tree is always safe, and why stale heap entries are skipped rather than removed.'),
        S('p-return', 'The total and the tree', 'return (cost, tree)', None, P),
    ]


def mst_scene(header):
    ktrace = kruskal_trace()
    adj = [[] for _ in range(MST_N)]
    for a, b, w in MST_EDGES:
        adj[a].append((b, w)); adj[b].append((a, w))
    ptrace = prim_trace(adj)
    LK = lambda t, a=None: mst_line('kruskal', t, a)
    LP = lambda t, a=None: mst_line('prim', t, a)
    weights = [[next((w for a, b, w in MST_EDGES if {a, b} == {i, j}), 0) for j in range(MST_N)] for i in range(MST_N)]
    nodes = [{'x': x, 'y': y, 'adj': [b for a, b, _ in MST_EDGES if a == i], 'w': weights[i]} for i, (x, y) in enumerate(MST_POS)]
    either = lambda col: f"(keyIndex({col}, [idx, to]) >= 0 or keyIndex({col}, [to, idx]) >= 0)"
    node = {'nodeShape': 'rect', 'nodeWidth': 0.72, 'nodeHeight': 0.72, 'nodeCornerRadius': 0.36, 'valueLabel': 'inside', 'showIndices': False}

    def graph(fill, cur, tree, other, other_color):
        return {'id': 'graph', 'type': 'graph', 'label': 'graph', 'lengthExpr': str(MST_N), 'valueExpr': 'idx', **node,
                'positionExpr': ["dataTable('mstNodes', idx, 'x')", "dataTable('mstNodes', idx, 'y')", '0'], 'colorExpr': fill,
                # Every edge is labelled with its weight; the tree's edges are thick.
                'connectTo': {'indexExpr': "dataTable('mstNodes', idx, 'adj')", 'pinned': True, 'arrow': False, 'color': '#3e4855',
                              'colorExpr': f"{cur} ? '{GOLD}' : ({tree} ? '{MST_TREE}' : ({other} ? '{other_color}' : ''))",
                              # The tree glows, so it stands out from the edges still undecided.
                              'highlightExpr': f"{cur} or {tree}", 'widthExpr': f"{tree} ? 5 : ({cur} ? 2.4 : 1.2)",
                              'labelExpr': "concat(arrayAt(dataTable('mstNodes', idx, 'w'), to))"}}

    def pairs(id, label, col, y, color):
        return {'id': id, 'type': 'array', 'label': label, 'codeSymbol': id, 'labelSide': 'left', 'origin': [-2.3, y, 0], 'cellSize': 1.15,
                'fontSize': 16, 'axisLabels': 'plane', 'itemType': 'text', 'color': color, 'showIndices': False,
                'lengthExpr': f"arrayCount({col})", 'valueExpr': f"arrayAt({col}, idx)"}

    k = tr
    kcur = f"((idx == {k('a')} and to == {k('b')}) or (idx == {k('b')} and to == {k('a')}))"
    sorted_edges = sorted((w, a, b) for a, b, w in MST_EDGES)
    # An edge's colour once Kruskal has decided it (taken or skipped), keyed by its [a, b] in the given table.
    decided = lambda table: (f"keyIndex({k('tree')}, dataTable('{table}', idx, 'pair')) >= 0 ? '{MST_TREE}' : "
                             f"(keyIndex({k('rejected')}, dataTable('{table}', idx, 'pair')) >= 0 ? '{MST_REJECT}' : '')")
    kruskal = [
        graph(f"dataTable('ufPalette', arrayAt({k('root')}, idx), 'c')", kcur, either(k('tree')), either(k('rejected')), MST_REJECT),
        # The input as given, (w, a, b) per edge in no order; sorted below is the same list by weight.
        {'id': 'edges', 'type': 'array', 'label': 'edges', 'codeSymbol': 'edges', 'labelSide': 'left', 'origin': [-2.3, -1.7, 0],
         'cellSize': 1.0, 'fontSize': 12, 'indexFontSize': 10, 'axisLabels': 'plane', 'itemType': 'text', 'lengthExpr': str(len(MST_EDGES)),
         'valueExpr': "dataTable('mstEdges', idx, 'name')", 'colorExpr': decided('mstEdges'),
         'highlightExpr': f"{k('ei')} >= 0 and keyIndex([dataTable('mstEdges', idx, 'pair')], [{k('a')}, {k('b')}]) >= 0"},
        {'id': 'sorted', 'type': 'array', 'label': 'sorted', 'codeSymbol': 'sorted(edges)', 'labelSide': 'left', 'origin': [-2.3, -3.0, 0],
         'cellSize': 1.0, 'fontSize': 12, 'indexFontSize': 10, 'axisLabels': 'plane', 'itemType': 'text', 'lengthExpr': str(len(sorted_edges)),
         'valueExpr': "dataTable('mstSorted', idx, 'name')",
         'colorExpr': decided('mstSorted'),
         'highlightExpr': f"idx == {k('ei')}"},
        {'id': 'parent', 'type': 'array', 'label': 'parent', 'codeSymbol': 'parent', 'labelSide': 'left', 'origin': [-2.3, -4.3, 0], 'cellSize': 1.0,
         'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane', 'lengthExpr': str(MST_N), 'valueExpr': f"arrayAt({k('parent')}, idx)",
         'colorExpr': f"dataTable('ufPalette', arrayAt({k('root')}, idx), 'c')", 'highlightExpr': f"idx == {k('rb')} and {k('line')} == {LK('parent[rb] = ra')}"},
        pairs('tree', 'tree', k('treeNames'), -5.6, MST_TREE),
        label('n', f"'n = {MST_N}'", None, LK('def kruskal('), 'mst'),
        label('w', f"{k('w')} < 0 ? 'w: —' : concat('w = ', {k('w')})", None, LK('for w, a, b in sorted(edges)'), 'mst'),
        label('a', f"{k('a')} < 0 ? 'a: —' : concat('a = ', {k('a')})", ['graph', k('a')], LK('for w, a, b in sorted(edges)'), 'mst'),
        label('b', f"{k('b')} < 0 ? 'b: —' : concat('b = ', {k('b')})", ['graph', k('b')], LK('for w, a, b in sorted(edges)'), 'mst'),
        label('ra', f"{k('ra')} < 0 ? 'ra: —' : concat('ra = ', {k('ra')})", ['parent', k('ra')], LK('ra, rb = find(a), find(b)'), 'mst'),
        label('rb', f"{k('rb')} < 0 ? 'rb: —' : concat('rb = ', {k('rb')})", ['parent', k('rb')], LK('ra, rb = find(a), find(b)'), 'mst'),
        {**label('check', k('checkText'), None, LK('if ra == rb'), 'mst'), 'highlightExpr': f"not equalText({k('checkText')}, 'check: —')"},
        label('cost', f"concat('cost = ', {k('cost')})", None, LK('cost += w'), 'mst'),
        label('tree-len', f"concat('len(tree) = ', arrayCount({k('tree')}))", ['tree', '0'], LK('if len(tree) == n - 1'), 'mst'),
        label('result', f"concat('result: ', {k('result')})", None, LK('return (cost, tree)'), 'mst'),
    ]
    p = lambda col: f"dataTable('mst_prim', frame, '{col}')"
    pcur = f"((idx == {p('p')} and to == {p('u')}) or (idx == {p('u')} and to == {p('p')}))"
    frontier = f"(keyIndex({p('heapPairs')}, [idx, to]) >= 0 or keyIndex({p('heapPairs')}, [to, idx]) >= 0)"
    prim = [
        graph(f"idx == {p('u')} ? '{GOLD}' : (arrayAt({p('seen')}, idx) == 1 ? '{MST_TREE}' : '')", pcur, either(p('tree')), frontier, MST_FRONTIER),
        {'id': 'heap', 'type': 'array', 'label': 'heap', 'codeSymbol': 'heap', 'labelSide': 'left', 'origin': [-2.3, -1.7, 0], 'cellSize': 1.0,
         'fontSize': 14, 'axisLabels': 'plane', 'itemType': 'text', 'color': MST_FRONTIER, 'showIndices': False,
         'lengthExpr': f"arrayCount({p('heapNames')})", 'valueExpr': f"arrayAt({p('heapNames')}, idx)",
         'highlightExpr': f"idx == 0 and {p('line')} == {LP('w, u, p = heapq.heappop(heap)')}"},
        {'id': 'seen', 'type': 'array', 'label': 'seen', 'codeSymbol': 'seen', 'labelSide': 'left', 'origin': [-2.3, -3.0, 0], 'cellSize': 1.0,
         'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane', 'lengthExpr': str(MST_N), 'valueExpr': f"arrayAt({p('seen')}, idx)",
         'colorExpr': f"arrayAt({p('seen')}, idx) == 1 ? '{MST_TREE}' : ''", 'highlightExpr': f"idx == {p('u')}"},
        pairs('tree', 'tree', p('treeNames'), -4.3, MST_TREE),
        label('n', f"'n = {MST_N}'", None, LP('def prim('), 'mst'),
        label('w', f"{p('w')} < 0 ? 'w: —' : concat('w = ', {p('w')})", None, LP('w, u, p = heapq.heappop(heap)'), 'mst'),
        label('u', f"{p('u')} < 0 ? 'u: —' : concat('u = ', {p('u')})", ['graph', p('u')], LP('w, u, p = heapq.heappop(heap)'), 'mst'),
        # p is -1 for the start entry (0, 0, -1), reached from no node: shown as -1 once an entry is popped.
        label('p', f"{p('u')} < 0 ? 'p: —' : concat('p = ', {p('p')})", ['graph', p('p')], LP('w, u, p = heapq.heappop(heap)'), 'mst'),
        label('v', f"{p('v')} < 0 ? 'v: —' : concat('v = ', {p('v')})", ['graph', p('v')], LP('for v, wv in adj[u]'), 'mst'),
        label('wv', f"{p('wv')} < 0 ? 'wv: —' : concat('wv = ', {p('wv')})", None, LP('for v, wv in adj[u]'), 'mst'),
        label('seen-u', f"{p('u')} < 0 ? 'seen[u]: —' : concat('seen[u] = ', arrayAt({p('seen')}, {p('u')}) == 1 ? 'True' : 'False')", None, LP('if seen[u]'), 'mst'),
        {**label('check', p('checkText'), None, LP('if seen[u]'), 'mst'), 'highlightExpr': f"not equalText({p('checkText')}, 'check: —')"},
        label('cost', f"concat('cost = ', {p('cost')})", None, LP('cost += w'), 'mst'),
        label('heap-len', f"concat('len(heap) = ', arrayCount({p('heapNames')}))", ['heap', '0'], LP('while heap'), 'mst'),
        label('result', f"concat('result: ', {p('result')})", None, LP('return (cost, tree)'), 'mst'),
    ]
    for f in ptrace:
        # The heap's entries and the tree's edges as text, for the arrays (a cell holds a string, not a pair).
        f['heapPairs'] = [[fr, v] for _, v, fr in f['heap'] if fr >= 0]
        f['heapNames'] = [f'{w}→{v}' for w, v, _ in f['heap']]
    for f in ktrace + ptrace:
        f['treeNames'] = [f'{a}–{b}' for a, b in f['tree']]
    return run_scene('mst', 'Connect everything cheaply (minimum spanning tree)', header, """**Signal:** connect all points or cities at the lowest total cost; "minimum cost to connect", a network with no wasted link.

A **spanning tree** uses n − 1 edges to connect all n nodes with no cycle. The **minimum** one has the smallest total weight. Both algorithms are greedy, and both rest on one fact, the **cut property**: split the nodes into two sides any way you like, and the cheapest edge crossing between the sides is safe to take.

## 1. Kruskal: cheapest edge first (this step)

Sort the edges by weight and walk the list. An edge whose ends are already in one group would close a **cycle** (red): skip it. Any other joins two pieces, so take it (green) and merge the groups, with **union-find** from the previous scene. Nodes are coloured by group, so you can watch the pieces merge. Here 2 – 5 and 2 – 4 are both skipped: by then 2, 4 and 5 are in one group, joined through cheaper edges. Stop once n − 1 edges are taken: edge 0 – 3 completes the tree and the three dearest edges are never looked at.

## 2. Prim: grow one tree (next step)

Start from node 0 and keep a **min-heap** of edges leaving the tree (pink). Pop the cheapest; if it reaches a node already in the tree it is **stale**, skip it. Otherwise add the node and its edge, and push its edges to nodes outside. Like Kruskal, it stops at n − 1 edges; whatever is left in the heap is stale. The heap is shown sorted; a real heap only keeps its minimum at the front.

Both find the same total, **23**, here even the same tree: with distinct weights the minimum spanning tree is unique.

**Not connected:** a graph in pieces has no spanning tree. Both functions then end with fewer than n − 1 edges and return `None`. That check is the whole point of Connecting Cities With Minimum Cost (answer −1).

**Cost:** Kruskal O(E log E) for the sort; Prim O(E log V) with a binary heap: the same order, since log E is at most 2 log V. Kruskal suits an edge list; Prim suits an adjacency list. On a **complete** graph (Min Cost to Connect All Points: every pair of points is an edge, E ≈ V²) neither is the best choice: there is no edge list to sort, and the heap fills with up to E stale entries. Use Prim **without a heap**: keep each outside node's cheapest edge to the tree in an array and scan it for the minimum, O(V²).

**Practice:** Min Cost to Connect All Points, Connecting Cities With Minimum Cost.""",
        'Explain the cut property and why each greedy choice is safe. Ask the learner to predict which edge Kruskal takes or skips next, and which edge Prim pops next.',
        'mst.py', MST_SOURCE, ktrace, kruskal, sections=mst_sections(), annotations=mst_annotations(),
        data={'mstNodes': nodes, 'mstSorted': [{'name': f'{w}:{a}–{b}', 'pair': [a, b]} for w, a, b in sorted_edges],
              'mstEdges': [{'name': f'{w}:{a}–{b}', 'pair': [a, b]} for a, b, w in MST_EDGES],
              'ufPalette': [{'c': col} for col in UF_PALETTE]},
        first={'title': 'Kruskal: cheapest edge first', 'description': 'Take each edge that joins two groups.'},
        names={'n': str(MST_N)},
        more=[{'id': 'prim', 'title': 'Prim: grow one tree', 'description': 'Always add the cheapest edge leaving the tree.',
               'table': 'mst_prim', 'trace': ptrace, 'elements': prim, 'names': {'n': str(MST_N)}}])


# ── 11. Dijkstra: a min-heap pops the closest unsettled node; relaxing its edges may shorten its neighbours' distances ──
# float('inf') as the trace records it (JSON has no infinity): larger than any distance, so the code's own conditions
# (`d + w < dist[v]`) evaluate as they run. distText shows it as ∞.
UNREACHED = 10 ** 9
DIJ_SOURCE = """import heapq

def dijkstra(n, adj, src):
    dist = [float('inf')] * n
    prev = [-1] * n
    dist[src] = 0
    heap = [(0, src)]
    while heap:
        d, u = heapq.heappop(heap)
        if d > dist[u]:
            continue  # stale: u was reached more cheaply
        for v, w in adj[u]:
            if d + w < dist[v]:
                dist[v] = d + w  # relax: a shorter way to v
                prev[v] = u
                heapq.heappush(heap, (dist[v], v))
    return dist, prev"""
DIJ_N = 6
DIJ_EDGES = [(0, 1, 7), (0, 2, 2), (2, 1, 3), (1, 3, 1), (2, 3, 8), (2, 4, 5), (4, 3, 2), (3, 5, 4), (4, 5, 6)]
DIJ_POS = [(-6.0, 2.1), (-3.5, 3.6), (-3.5, 0.6), (-1.0, 3.6), (-1.0, 0.6), (1.5, 2.1)]
DIJ_DONE, DIJ_HEAP = '#77bfae', '#e67db0'


def dijkstra_trace(n=None, edges=None, negative=False):
    """Dijkstra from 0. Per frame: d, u (the popped entry); v, w, vi; dist (UNREACHED until reached) and distText ('∞'); prev;
    done (settled nodes, 1/0); heap (entries [d, v], sorted) and heapNames; adjU and adjV (u's edges as text, and
    their nodes); checkText; result."""
    n, edges = n or DIJ_N, edges or DIJ_EDGES
    L = lambda t: line_of(DIJ_SOURCE, t)
    adj = [[(b, w) for a, b, w in edges if a == i] for i in range(n)]
    pops = [0] * n   # how many times each node passed the stale check
    INF = float('inf')
    st = {'d': -1, 'u': -1, 'v': -1, 'w': -1, 'vi': -1, 'dist': [INF] * n, 'prev': [-1] * n, 'done': [0] * n,
          'heap': [], 'checkText': 'check: —', 'result': '—'}
    trace, emit0 = recorder(st)
    def emit(line, message):
        emit0(line, message)
        f = trace[-1]
        f['distText'] = ['∞' if x == INF else str(x) for x in f['dist']]
        f['dist'] = [UNREACHED if x == INF else x for x in f['dist']]
        f['heapNames'] = [f'{d}:{v}' for d, v in f['heap']]
        f['inHeap'] = sorted({v for _, v in f['heap']})
        # adj[u] as (v, w) pairs for the array (a cell holds text), and its nodes for the links to the graph.
        out = adj[f['u']] if f['u'] >= 0 else []
        f['adjU'] = [f'({v}, {w})' for v, w in out]
        f['adjV'] = [v for v, _ in out]
    def put(key, i, x): st[key] = [x if j == i else y for j, y in enumerate(st[key])]
    emit(L('dist = [float'), 'Every distance starts unknown: ∞.')
    emit(L('prev = [-1] * n'), 'prev[v] will hold the node v is reached from, to rebuild the path.')
    put('dist', 0, 0)
    emit(L('dist[src] = 0'), 'The source is 0 away from itself.')
    st['heap'] = [[0, 0]]
    emit(L('heap = [(0, src)]'), 'The heap holds (distance, node) pairs; it starts with the source.')
    while st['heap']:
        emit(L('while heap'), f'{len(st["heap"])} entr{"ies" if len(st["heap"]) > 1 else "y"} waiting in the heap.')
        (d, u), st['heap'] = st['heap'][0], st['heap'][1:]
        st.update(d=d, u=u, v=-1, w=-1, vi=-1)
        emit(L('d, u = heapq.heappop(heap)'), f'Pop the closest: {u} at distance {d}.')
        if d > st['dist'][u]:
            st['checkText'] = f'd = {d} > dist[{u}] = {st["dist"][u]}: stale'
            emit(L('continue  # stale'), f'{u} was already reached for {st["dist"][u]}: this entry is stale, skip it.')
            st['checkText'] = 'check: —'
            continue
        put('done', u, 1)
        pops[u] += 1
        st['checkText'] = f'd = {d} = dist[{u}]: settled'
        emit(L('if d > dist[u]'), (f'dist[{u}] = {d} is final: nothing left in the heap is closer, and no edge is negative.' if not negative else
             f'{u} is back: it was settled once already, and now passes the stale check again at {d}. Its edges are relaxed a second time.' if pops[u] > 1 else
             f'Nothing left in the heap is closer than {u} at {d}, so Dijkstra takes dist[{u}] = {d} as final. That holds only when no edge is negative.'))
        for vi, (v, w) in enumerate(adj[u]):
            st.update(v=v, w=w, vi=vi)
            nd, old = d + w, st['dist'][v]
            oldText = '∞' if old == INF else str(old)
            st['checkText'] = f'd + w = {d} + {w} = {nd} ' + ('<' if nd < old else '≥') + f' dist[{v}] = {oldText}'
            emit(L('if d + w < dist[v]'), f'Through {u}, {v} is {nd} away; ' + (f'better than {oldText}.' if nd < old else f'no better than {oldText}.'))
            if nd < old:
                beaten = st['done'][v] == 1   # only a negative edge can lower a settled node
                put('dist', v, nd)
                if beaten: put('done', v, 0)
                emit(L('dist[v] = d + w'), f'Relax: dist[{v}] = {nd}' + ('.' if old == INF else f', down from {old}.')
                     + (f' But {v} was already settled at {old}: the negative edge {u} → {v} beat a "final" distance.' if beaten else ''))
                put('prev', v, u)
                emit(L('prev[v] = u'), f'The best way to {v} now comes from {u}.')
                st['heap'] = sorted(st['heap'] + [[nd, v]])
                emit(L('heapq.heappush(heap, (dist[v], v))'), f'Push ({nd}, {v})' + ('.' if old == INF else f'; the old ({old}, {v}) stays behind, stale.'))
            st['checkText'] = 'check: —'
        st.update(v=-1, w=-1, vi=-1)
    st.update(d=-1, u=-1, result=str(st['dist']))
    if negative:
        # What the common variant returns: a settled set, so a node's edges are relaxed only once.
        seen, vd, heap = [False] * n, [INF] * n, [(0, 0)]
        vd[0] = 0
        while heap:
            heap.sort()
            (d, u), heap = heap[0], heap[1:]
            if seen[u]: continue
            seen[u] = True
            for v, w in adj[u]:
                if d + w < vd[v]:
                    vd[v] = d + w
                    heap.append((vd[v], v))
        again = ', '.join(str(k) for k in range(n) if pops[k] > 1)
        emit(L('return dist, prev'), f'{", ".join(map(str, st["dist"]))}: right, but only because this version has no settled set and relaxed {again} twice. '
             f'With a settled set (the common version) the answer would be {", ".join(map(str, vd))}: wrong. With a negative cycle this version never ends. Use Bellman-Ford.')
        return trace, adj
    emit(L('return dist, prev'), f'Shortest distances from 0: {", ".join(map(str, st["dist"]))}. Following prev back gives each path.')
    return trace, adj


def dijkstra_annotations():
    """The Code panel's hover docs for dijkstra.py."""
    S = DIJ_SOURCE
    return [
        doc('heapq', 'Python\'s binary heap: the smallest item comes off first; push and pop are $O(\\log n)$.'),
        kg(doc('dijkstra', 'The shortest distance from `src` to every node, with no negative weights, and each node\'s previous node on that path. $O(E \\log V)$.'),
           'dsa.dijkstra', 'dsa.shortest-path', 'dsa.heap'),
        doc('n', 'How many nodes there are, numbered `0` to `n - 1`.'),
        doc('adj', 'The adjacency list: `adj[u]` holds `(v, weight)` for each edge out of `u`.'),
        doc('src', 'The node distances are measured from.'),
        doc('dist', 'The shortest distance found so far to each node; final once the node comes off the heap.'),
        doc('prev', 'The node before each node on its shortest path; follow it back to `src` to get the path.'),
        doc('heap', 'Nodes to visit as `(distance, node)`, nearest on top. A node may be in it more than once.'),
        doc('d', 'The distance `u` had when it was pushed. To stop at one target, `if u == target: return d` goes right after the stale check.'),
        doc('u', 'The nearest node not finished yet: with no negative edge, its distance is final.'),
        doc('v', 'A neighbour of `u`.'),
        doc('w', 'The weight of the edge from `u` to `v`.'),
        kg(doc_expr(S, "dist = [float('inf')] * n", "[float('inf')] * n", 'Every node unreached: infinitely far.'),
           'dsa.sentinel', 'dsa.dijkstra'),
        kg(doc_expr(S, 'if d > dist[u]', 'd > dist[u]', 'A stale entry: `u` was pushed again with a shorter distance, which came off first.'),
           'dsa.heap', 'dsa.dijkstra'),
        kg(doc_expr(S, 'if d + w < dist[v]', 'd + w < dist[v]', 'Through `u` is shorter than the best way to `v` so far.'),
           'dsa.relaxation', 'dsa.dijkstra', 'dsa.bellman-ford'),
        doc_expr(S, 'dist[v] = d + w', 'dist[v] = d + w', 'Relax: the shorter way is kept.'),
        kg(doc_expr(S, 'heapq.heappush(heap, (dist[v], v))', '(dist[v], v)', 'Pushed again with its new distance; the old entry stays and is skipped as stale.'),
           'dsa.heap', 'dsa.dijkstra'),
        kg(doc_block(S, 'while heap', 'heapq.heappush(heap, (dist[v], v))', 'Each node is finished once and each edge relaxed at most once per finish: $O(E \\log V)$ with the heap.'),
           'dsa.dijkstra', 'cs.time-complexity', 'dsa.heap'),
    ]


def dijkstra_sections():
    S = lambda *a, **k: section(DIJ_SOURCE, *a, **k)
    return [
        S('j-init', 'Distances unknown; the source at 0 in the heap', 'def dijkstra(', 'heap = [(0, src)]',
          hint='Every distance starts at infinity except the source; the heap holds (distance, node) and starts with the source.'),
        S('j-pop', 'Pop the closest; skip a stale entry', 'while heap', 'continue',
          hint='The smallest distance in the heap is final for its node, unless the node was already reached more cheaply.',
          prompt='Explain why the node popped with the smallest distance is final when no edge is negative, and why stale entries are skipped rather than removed.'),
        S('j-relax', 'Relax each edge: a shorter way?', 'for v, w in adj[u]', 'heapq.heappush', None,
          hint='If going through u is shorter than what v has, lower v\'s distance, remember u, and push the new entry.',
          prompt='Explain relaxation, and why pushing a new entry instead of updating the old one is correct.'),
        S('j-return', 'Distances and the path tree', 'return dist, prev', None),
    ]


def dijkstra_scene(header):
    trace, adj = dijkstra_trace()
    # The Bellman-Ford scene's graph, with its negative edge 2 → 1: the code as shown, where "final when popped" fails.
    ntrace, nadj = dijkstra_trace(BF_N, BF_EDGES, negative=True)
    L = lambda t: line_of(DIJ_SOURCE, t)
    def node_table(n, edges, adj, pos):
        weights = [[next((w for a, b, w in edges if (a, b) == (i, j)), 0) for j in range(n)] for i in range(n)]
        return [{'x': x, 'y': y, 'adj': [b for b, _ in adj[i]], 'w': weights[i]} for i, (x, y) in enumerate(pos)]
    nodes, neg_nodes = node_table(DIJ_N, DIJ_EDGES, adj, DIJ_POS), node_table(BF_N, BF_EDGES, nadj, BF_POS)
    def elements_for(table, nt, n):
        c = lambda col: f"dataTable('{table}', frame, '{col}')"
        cur = f"idx == {c('u')} and to == {c('v')}"
        path = f"arrayAt({c('prev')}, to) == idx"
        fill = (f"idx == {c('u')} ? '{GOLD}' : (arrayAt({c('done')}, idx) == 1 ? '{DIJ_DONE}' : "
                f"(keyIndex({c('inHeap')}, idx) >= 0 ? '{DIJ_HEAP}' : ''))")
        return [
            {'id': 'graph', 'type': 'graph', 'label': 'graph', 'lengthExpr': str(n), 'valueExpr': 'idx',
             'nodeShape': 'rect', 'nodeWidth': 0.75, 'nodeHeight': 0.75, 'nodeCornerRadius': 0.375, 'valueLabel': 'inside', 'showIndices': False,
             'positionExpr': [f"dataTable('{nt}', idx, 'x')", f"dataTable('{nt}', idx, 'y')", '0'], 'colorExpr': fill,
             # The edge each node's best distance comes through (prev) is thick: together they form the shortest-path tree.
             'connectTo': {'indexExpr': f"dataTable('{nt}', idx, 'adj')", 'pinned': True, 'arrow': True, 'color': '#4a5563',
                           'colorExpr': f"{cur} ? '{GOLD}' : ({path} ? '{DIJ_DONE}' : '')", 'highlightExpr': cur,
                           'widthExpr': f"{path} ? 3.2 : ({cur} ? 2.4 : 1.2)",
                           'labelExpr': f"concat(arrayAt(dataTable('{nt}', idx, 'w'), to))"}},
            {'id': 'heap', 'type': 'array', 'label': 'heap', 'codeSymbol': 'heap', 'labelSide': 'left', 'origin': [-2.3, -1.7, 0], 'cellSize': 1.0,
             'fontSize': 15, 'axisLabels': 'plane', 'itemType': 'text', 'color': DIJ_HEAP, 'showIndices': False,
             'lengthExpr': f"arrayCount({c('heapNames')})", 'valueExpr': f"arrayAt({c('heapNames')}, idx)",
             'highlightExpr': f"idx == 0 and {c('line')} == {L('while heap')}"},
            # The popped node's edges, with (v, w) walking along them; each links to its node in the graph.
            {'id': 'adj-u', 'type': 'array', 'label': 'adj[u]', 'codeSymbol': 'adj[u]', 'labelSide': 'left', 'origin': [3.4, 5.0, 0], 'cellSize': 1.25,
             'fontSize': 13, 'indexFontSize': 10, 'axisLabels': 'plane', 'itemType': 'text',
             'lengthExpr': f"arrayCount({c('adjU')})", 'valueExpr': f"arrayAt({c('adjU')}, idx)", 'highlightExpr': f"idx == {c('vi')}",
             'connectTo': {'object': 'graph', 'indexExpr': f"arrayAt({c('adjV')}, idx)", 'pinned': True, 'arrow': True, 'color': '#8aa0b8',
                           'highlightExpr': f"idx == {c('vi')}"}},
            {'id': 'dist', 'type': 'array', 'label': 'dist', 'codeSymbol': 'dist', 'labelSide': 'left', 'origin': [-2.3, -3.0, 0], 'cellSize': 1.0,
             'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane', 'itemType': 'text', 'lengthExpr': str(n),
             'valueExpr': f"arrayAt({c('distText')}, idx)", 'colorExpr': f"arrayAt({c('done')}, idx) == 1 ? '{DIJ_DONE}' : ''",
             'highlightExpr': f"idx == {c('v')} or idx == {c('u')}"},
            {'id': 'prev', 'type': 'array', 'label': 'prev', 'codeSymbol': 'prev', 'labelSide': 'left', 'origin': [-2.3, -4.3, 0], 'cellSize': 1.0,
             'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane', 'lengthExpr': str(n), 'valueExpr': f"arrayAt({c('prev')}, idx)",
             'highlightExpr': f"idx == {c('v')} and {c('line')} == {L('prev[v] = u')}"},
            label('src', "'src = 0'", ['graph', '0'], L('def dijkstra('), 'dijkstra'),
            label('d', f"{c('d')} < 0 ? 'd: —' : concat('d = ', {c('d')})", None, L('d, u = heapq.heappop(heap)'), 'dijkstra'),
            label('u', f"{c('u')} < 0 ? 'u: —' : concat('u = ', {c('u')})", ['graph', c('u')], L('d, u = heapq.heappop(heap)'), 'dijkstra'),
            label('dist-u', f"{c('u')} < 0 ? 'dist[u]: —' : concat('dist[u] = ', arrayAt({c('distText')}, {c('u')}))", ['dist', c('u')], L('if d > dist[u]'), 'dijkstra'),
            label('v', f"{c('v')} < 0 ? 'v: —' : concat('v = ', {c('v')})", ['graph', c('v')], L('for v, w in adj[u]'), 'dijkstra'),
            label('w', f"{c('w')} < 0 ? 'w: —' : concat('w = ', {c('w')})", None, L('for v, w in adj[u]'), 'dijkstra'),
            label('d-plus-w', f"{c('w')} < 0 ? 'd + w: —' : concat('d + w = ', {c('d')} + {c('w')})", None, L('if d + w < dist[v]'), 'dijkstra'),
            # Named as the code writes it, so it shows on every line that reads or sets dist[v].
            {**label('dist-v', f"{c('v')} < 0 ? 'dist[v]: —' : concat('dist[v] = ', arrayAt({c('distText')}, {c('v')}))",
                     ['dist', c('v')], L('if d + w < dist[v]'), 'dijkstra'), 'highlightExpr': f"{c('v')} >= 0"},
            {**label('check', c('checkText'), None, L('if d + w < dist[v]'), 'dijkstra'), 'highlightExpr': f"not equalText({c('checkText')}, 'check: —')"},
            label('heap-len', f"concat('len(heap) = ', arrayCount({c('heapNames')}))", ['heap', '0'], L('while heap'), 'dijkstra'),
            label('result', f"concat('result: ', {c('result')})", None, L('return dist, prev'), 'dijkstra'),
        ]
    elements = elements_for('trace', 'dijNodes', DIJ_N)
    return run_scene('dijkstra', 'Cheapest route (Dijkstra)', header, """**Signal:** shortest or cheapest path when edges have **non-negative** weights: travel time, network delay, "minimum effort".

BFS finds shortest paths when every edge costs the same: nodes leave the queue in order of distance. 0-1 BFS kept that order for two costs with a deque. With any non-negative weights the waiting nodes can sit at many distances, so Dijkstra uses a **min-heap** of (distance, node): it always pops the **closest** node not yet settled.

- **Settle:** when a node is popped, its distance is **final**. Anything still in the heap is at least as far, and with no negative edges a detour through it can only add. Settled nodes are green.
- **Relax:** for each edge u → v of weight w, if `dist[u] + w` beats `dist[v]`, lower it, record `prev[v] = u`, and push the new entry. Pink nodes wait in the heap.
- **Stale entries:** an improved node keeps its old, larger entry in the heap. When it is popped later, `d > dist[u]` gives it away: skip it. That is cheaper than finding and updating it.

Here the direct edge 0 → 1 costs 7, but 0 → 2 → 1 costs 2 + 3 = **5**, so 1 is relaxed twice and its (7, 1) entry turns stale; 3 drops from 10 to **6** the same way. The thick edges are each node's `prev`: the **shortest-path tree**, and following them back from any node gives its path.

**Negative edges break "final when popped"** (second step). On the next scene's graph, node 1 is settled at 4 and then beaten at **3** through the edge 2 → 1 of weight −2. What happens next depends on the version:

- **This code** has no settled set, so it pushes 1 again and relaxes its edges a second time. The answer comes out right, but nodes can be re-expanded exponentially often, and with a negative cycle it never ends.
- **With a settled set** (`if u in visited: continue`), the common version, node 1's edges are never relaxed again and the answer is **wrong**.

Either way, use Bellman-Ford.

**Variants interviews ask for:**

- **One target:** return as soon as the target is popped; its distance is final then.
- **A limit on stops** (Cheapest Flights Within K Stops): pruning on `dist[v]` is wrong, because a dearer path with fewer stops may be the only one that gets there in time. The state is (node, stops used), or use Bellman-Ford's rounds.
- **Min-max paths** (Path with Minimum Effort, Swim in Rising Water): a path costs its **largest** edge, so relax with `max(d, w)` in place of `d + w`. The same proof holds, because the cost still never decreases along a path.

**Cost:** O((V + E) log V) with a binary heap.

**Practice:** Network Delay Time (as shown), Path with Minimum Effort and Swim in Rising Water (min-max), Cheapest Flights Within K Stops (state with stops).""",
        'Explain why the popped node\'s distance is final when no edge is negative, what relaxation does, and why stale heap entries appear. Ask the learner to predict which node pops next and whether a relaxation improves the distance. In the negative-edge step Dijkstra returns a wrong distance: ask which node was settled too early, which edge would have improved it, and what to use instead (Bellman-Ford).',
        'dijkstra.py', DIJ_SOURCE, trace, elements, sections=dijkstra_sections(), annotations=dijkstra_annotations(),
        data={'dijNodes': nodes, 'dijNegNodes': neg_nodes},
        first={'title': 'Settle the closest, relax its edges', 'description': 'A min-heap pops the closest unsettled node.'},
        more=[{'id': 'negative-edge', 'title': 'A negative edge: popped is not final', 'description': 'Node 1 is settled at 4, then beaten at 3 through 2 → 1 (−2).',
               'table': 'dij_neg', 'trace': ntrace, 'elements': elements_for('dij_neg', 'dijNegNodes', BF_N)}])


# ── 12. 0-1 BFS: a deque in place of Dijkstra's heap; a 0-edge goes to the front, a 1-edge to the back ──
ZOB_SOURCE = """from collections import deque

def zero_one_bfs(n, adj, src):
    dist = [float('inf')] * n
    dist[src] = 0
    dq = deque([src])
    while dq:
        u = dq.popleft()
        for v, w in adj[u]:
            if dist[u] + w < dist[v]:
                dist[v] = dist[u] + w
                if w == 0:
                    dq.appendleft(v)  # as close as u: the front
                else:
                    dq.append(v)  # one step further: the back
    return dist"""
ZOB_N = 7
# Two nodes are reached twice. 1: by the paid edge 0 → 1, then for free through 2 and 4 (to the front, at distance 0).
# 6: by two paid edges through 3 (distance 2, to the back), then through the free edge 5 → 6 (distance 1, to the front,
# ahead of the nodes waiting at 1 … and of its own stale entry).
ZOB_EDGES = [(0, 1, 1), (0, 2, 0), (2, 3, 1), (2, 4, 0), (4, 1, 0), (1, 5, 1), (3, 6, 1), (5, 6, 0)]
ZOB_POS = [(-6.0, 2.1), (-3.6, 3.7), (-3.6, 0.5), (-1.6, -0.6), (-1.6, 2.1), (0.8, 3.7), (0.8, 0.5)]
ZOB_LEVEL = ['#77bfae', '#6ea8e0', '#e5a65c']   # distance 0, 1, 2
ZOB_FREE = '#5fb3a3'                           # a 0-edge


def zero_one_trace():
    """0-1 BFS from 0. Per frame: u; v, w; dist (UNREACHED for ∞) and distText; dq (the deque's nodes, front first) with dqNames
    ('dist:node' as pushed); end (1 front, 2 back: where the last push went, 0 none); checkText; result."""
    L = lambda t: line_of(ZOB_SOURCE, t)
    adj = [[(b, w) for a, b, w in ZOB_EDGES if a == i] for i in range(ZOB_N)]
    INF = float('inf')
    st = {'u': -1, 'v': -1, 'w': -1, 'dist': [INF] * ZOB_N, 'dq': [], 'end': 0, 'checkText': 'check: —', 'result': '—'}
    trace, emit0 = recorder(st)
    def emit(line, message):
        emit0(line, message)
        f = trace[-1]
        f['distText'] = ['∞' if x == INF else str(x) for x in f['dist']]
        f['dist'] = [UNREACHED if x == INF else x for x in f['dist']]
        f['dqNames'] = [f'{d}:{v}' for d, v in f['dq']]
        f['dq'] = [v for _, v in f['dq']]
    def put(i, x): st['dist'] = [x if j == i else y for j, y in enumerate(st['dist'])]
    emit(L('dist = [float'), 'Every distance starts unknown: ∞.')
    put(0, 0)
    emit(L('dist[src] = 0'), 'The source is 0 away from itself.')
    st['dq'] = [[0, 0]]
    emit(L('dq = deque([src])'), 'The deque starts with the source. It stays sorted by distance: front closest.')
    while st['dq']:
        st['end'] = 0
        emit(L('while dq'), f'{len(st["dq"])} waiting; the front is the closest.')
        (pushed, u), st['dq'] = st['dq'][0], st['dq'][1:]
        st.update(u=u, v=-1, w=-1)
        emit(L('u = dq.popleft()'), f'Take {u} from the front: distance {st["dist"][u]}.' if pushed == st['dist'][u] else
             f'Take {u} again: an old entry, pushed at {pushed} before {u} was reached for {st["dist"][u]}. Its edges improve nothing now.')
        for v, w in adj[u]:
            st.update(v=v, w=w)
            du, old = st['dist'][u], st['dist'][v]
            oldText = '∞' if old == INF else str(old)
            better = du + w < old
            st['checkText'] = f'dist[u] + w = {du} + {w} = {du + w} ' + ('<' if better else '≥') + f' dist[{v}] = {oldText}'
            emit(L('if dist[u] + w < dist[v]'), f'{u} → {v} costs {w}: {v} would be {du + w} away; ' + ('better.' if better else f'no better than {oldText}.'))
            if not better:
                continue
            put(v, du + w)
            emit(L('dist[v] = dist[u] + w'), f'dist[{v}] = {du + w}' + ('.' if old == INF else f', down from {old}.'))
            st['checkText'] = 'check: —'
            if w == 0:
                st['dq'] = [[du, v]] + st['dq']; st['end'] = 1
                emit(L('dq.appendleft(v)'), f'A free edge: {v} is as close as {u}, so it goes to the front.')
            else:
                st['dq'] = st['dq'] + [[du + 1, v]]; st['end'] = 2
                emit(L('dq.append(v)'), f'A paid edge: {v} is one further, so it goes to the back.')
            st['end'] = 0
        st.update(v=-1, w=-1, checkText='check: —')
    st.update(u=-1, result=str(st['dist']))
    emit(L('return dist'), f'Distances from 0: {", ".join(map(str, st["dist"]))}. Only the paid edges count.')
    return trace, adj


def zero_one_annotations():
    """The Code panel's hover docs for zero_one_bfs.py."""
    S = ZOB_SOURCE
    return [
        doc('deque', 'A double-ended queue: adding and removing at either end are $O(1)$.'),
        kg(doc('zero_one_bfs', 'Shortest distances from `src` when every edge weighs 0 or 1, with a deque: BFS that can also take free edges. $O(V + E)$.'),
           'dsa.zero-one-bfs', 'dsa.dijkstra', 'dsa.deque'),
        doc('n', 'How many nodes there are, numbered `0` to `n - 1`.'),
        doc('adj', 'The adjacency list: `adj[u]` holds `(v, weight)`, each weight 0 or 1.'),
        doc('src', 'The node distances are measured from.'),
        doc('dist', 'The shortest distance found so far to each node.'),
        doc('dq', 'Nodes in order of distance: the front is never further than the back, and the two differ by at most 1.'),
        doc('u', 'The nearest node in the deque.'),
        doc('v', 'A neighbour of `u`.'),
        doc('w', 'The edge\'s weight: `0` or `1`.'),
        doc_expr(S, "dist = [float('inf')] * n", "[float('inf')] * n", 'Every node unreached: infinitely far.'),
        doc_expr(S, 'if dist[u] + w < dist[v]', 'dist[u] + w < dist[v]', 'Through `u` is shorter than the best way to `v` so far, so lower it: this is **relaxing** the edge. BFS never needs it, because there the first way found is the shortest.'),
        doc_expr(S, 'dq.appendleft(v)', 'dq.appendleft(v)', 'A 0-edge: `v` is as close as `u`, so it goes in front, where the nearest nodes are.'),
        kg(doc_expr(S, '                    dq.append(v)', 'dq.append(v)', 'A 1-edge: `v` is one further, so it goes at the back. The deque stays in order of distance with no sorting at all. With larger weights that takes a heap: Dijkstra.'),
           'dsa.zero-one-bfs', 'dsa.deque', 'dsa.heap'),
    ]


def zero_one_sections():
    S = lambda *a, **k: section(ZOB_SOURCE, *a, **k)
    return [
        S('z-init', 'Distances unknown; the source in the deque', 'def zero_one_bfs(', 'dq = deque([src])',
          hint='Every distance is infinity but the source\'s; the deque starts with the source.'),
        S('z-take', 'Take the closest from the front', 'while dq', 'u = dq.popleft()',
          hint='The front of the deque is always the closest node waiting.'),
        S('z-relax', 'A shorter way? Front for free, back for one', 'for v, w in adj[u]', 'dq.append(v)',
          hint='If going through u is shorter, lower v\'s distance; a free edge puts v at the front, a paid one at the back.',
          prompt='Explain why pushing 0-edges to the front and 1-edges to the back keeps the deque sorted by distance, so the closest node is always at the front.'),
        S('z-return', 'Every distance from the source', 'return dist', None),
    ]


def zero_one_scene(header):
    trace, adj = zero_one_trace()
    L = lambda t: line_of(ZOB_SOURCE, t)
    c = tr
    weights = [[next((w for a, b, w in ZOB_EDGES if (a, b) == (i, j)), 0) for j in range(ZOB_N)] for i in range(ZOB_N)]
    nodes = [{'x': x, 'y': y, 'adj': [b for b, _ in adj[i]], 'w': weights[i]} for i, (x, y) in enumerate(ZOB_POS)]
    cur = f"idx == {c('u')} and to == {c('v')}"
    free = "arrayAt(dataTable('zobNodes', idx, 'w'), to) == 0"
    level = lambda i: f"arrayAt({c('dist')}, {i})"
    fill = f"idx == {c('u')} ? '{GOLD}' : ({level('idx')} == 0 ? '{ZOB_LEVEL[0]}' : ({level('idx')} == 1 ? '{ZOB_LEVEL[1]}' : ({level('idx')} >= 2 and {level('idx')} < {UNREACHED} ? '{ZOB_LEVEL[2]}' : '')))"
    dq_last = f"arrayCount({c('dq')}) - 1"
    elements = [
        {'id': 'graph', 'type': 'graph', 'label': 'graph', 'lengthExpr': str(ZOB_N), 'valueExpr': 'idx',
         'nodeShape': 'rect', 'nodeWidth': 0.75, 'nodeHeight': 0.75, 'nodeCornerRadius': 0.375, 'valueLabel': 'inside', 'showIndices': False,
         'positionExpr': ["dataTable('zobNodes', idx, 'x')", "dataTable('zobNodes', idx, 'y')", '0'],
         # A node takes its distance's colour: green 0, blue 1, orange 2.
         'colorExpr': fill,
         # Free edges (weight 0) are teal, paid ones (weight 1) grey; each is labelled with its weight.
         'connectTo': {'indexExpr': "dataTable('zobNodes', idx, 'adj')", 'pinned': True, 'arrow': True, 'color': '#5a6573',
                       'colorExpr': f"{cur} ? '{GOLD}' : ({free} ? '{ZOB_FREE}' : '')", 'highlightExpr': cur,
                       'widthExpr': f"{cur} ? 2.6 : ({free} ? 2 : 1.2)",
                       'labelExpr': "concat(arrayAt(dataTable('zobNodes', idx, 'w'), to))"}},
        {'id': 'dq', 'type': 'array', 'label': 'dq', 'codeSymbol': 'dq', 'labelSide': 'left', 'origin': [-2.3, -2.0, 0], 'cellSize': 1.05,
         'fontSize': 15, 'axisLabels': 'plane', 'itemType': 'text', 'color': '#e67db0', 'showIndices': False,
         'lengthExpr': f"arrayCount({c('dqNames')})", 'valueExpr': f"arrayAt({c('dqNames')}, idx)",
         # The cell just pushed: the front for a free edge, the back for a paid one.
         'highlightExpr': f"({c('end')} == 1 and idx == 0) or ({c('end')} == 2 and idx == {dq_last})"},
        {'id': 'dist', 'type': 'array', 'label': 'dist', 'codeSymbol': 'dist', 'labelSide': 'left', 'origin': [-2.3, -3.6, 0], 'cellSize': 1.0,
         'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane', 'itemType': 'text', 'lengthExpr': str(ZOB_N),
         'valueExpr': f"arrayAt({c('distText')}, idx)", 'colorExpr': fill.replace(f"idx == {c('u')} ? '{GOLD}' : ", ''),
         'highlightExpr': f"idx == {c('v')} or idx == {c('u')}"},
        *[{'id': f'dq-{k}', 'type': 'text', 'text': t, 'position': [x, -1.3, 0], 'color': '#8aa0b8', 'fontSize': 11}
          for k, (t, x) in enumerate([('front ←', -2.3), ('→ back', 2.4)])],
        label('u', f"{c('u')} < 0 ? 'u: —' : concat('u = ', {c('u')})", ['graph', c('u')], L('u = dq.popleft()'), 'zero-one-bfs'),
        label('v', f"{c('v')} < 0 ? 'v: —' : concat('v = ', {c('v')})", ['graph', c('v')], L('for v, w in adj[u]'), 'zero-one-bfs'),
        label('w', f"{c('w')} < 0 ? 'w: —' : concat('w = ', {c('w')})", None, L('for v, w in adj[u]'), 'zero-one-bfs'),
        label('dist-u-plus-w', f"{c('w')} < 0 ? 'dist[u] + w: —' : concat('dist[u] + w = ', arrayAt({c('dist')}, {c('u')}) + {c('w')})",
              ['dist', c('u')], L('if dist[u] + w < dist[v]'), 'zero-one-bfs'),
        {**label('dist-v', f"{c('v')} < 0 ? 'dist[v]: —' : concat('dist[v] = ', arrayAt({c('distText')}, {c('v')}))",
                 ['dist', c('v')], L('dist[v] = dist[u] + w'), 'zero-one-bfs'), 'highlightExpr': f"{c('v')} >= 0"},
        {**label('check', c('checkText'), None, L('if dist[u] + w < dist[v]'), 'zero-one-bfs'), 'highlightExpr': f"not equalText({c('checkText')}, 'check: —')"},
        label('dq-len', f"concat('len(dq) = ', arrayCount({c('dq')}))", ['dq', '0'], L('while dq'), 'zero-one-bfs'),
        label('result', f"concat('result: ', {c('result')})", None, L('return dist'), 'zero-one-bfs'),
    ]
    return run_scene('zero-one-bfs', 'Weights of 0 or 1 (0-1 BFS)', header, """**Signal:** shortest path where every edge costs **0 or 1**: free moves and paid moves. "Minimum obstacles to remove", "minimum arrows to flip", walls you may break.

BFS works because its queue holds the waiting nodes **in order of distance**: every edge costs one step, so a new node always belongs at the back. Give some edges a cost of 0 and that breaks: a node reached for free is as close as the one being processed, and must not wait behind nodes that are further. A **deque** (a queue open at both ends) puts it right:

- **Free edge (0):** v is exactly as far as u, the closest waiting node. It belongs at the **front**: `appendleft`.
- **Paid edge (1):** v is one further. Nothing waiting is further than that, so it belongs at the **back**: `append`.

So the deque only ever holds two distances, d at the front and d + 1 behind them, and `popleft` always takes the closest node. Each cell reads **distance:node**.

**One thing is new compared with BFS.** There a node was labelled once, the first time it was seen, and never again. Here the first way found is not always the cheapest, so the code tests `dist[u] + w < dist[v]` and **lowers** the distance whenever a cheaper way turns up. Lowering a distance along an edge is called **relaxing** the edge; every weighted shortest-path algorithm from here on is built from it.

Here 1 is first reached by the paid edge 0 → 1 at distance 1, then by the free path 0 → 2 → 4 → 1 at distance **0**. It goes to the front, and its old entry at the back is taken later and finds nothing to improve: a node can sit in the deque twice, harmlessly.

The same happens one level on. Node 6 is first reached through 3 by a second paid edge, at distance **2** (orange), and goes to the back. Then the free edge 5 → 6 lowers it to **1**: it goes to the **front**, ahead of its own old entry. So the rule holds at every level, not only next to the start: the deque holds distance d at the front and d + 1 behind.

Teal edges are free; a node's colour is its distance (green 0, blue 1, orange 2).

With every weight 1, this is plain BFS. With weights larger than 1 a deque is not enough: the waiting nodes can be at many different distances, and keeping those in order takes a heap. That is **Dijkstra**, the next scene.

**Cost:** O(V + E).

**Practice:** Minimum Cost to Make at Least One Valid Path in a Grid, Minimum Obstacle Removal to Reach Corner.""",
        'Explain why a free edge goes to the front and a paid edge to the back, and why that keeps the deque sorted by distance, so the closest node is always taken next. Point out that a distance can now be lowered after it is first set (relaxing), which BFS never does. Ask the learner to predict where each push goes and which node is taken next.',
        'zero_one_bfs.py', ZOB_SOURCE, trace, elements, sections=zero_one_sections(), annotations=zero_one_annotations(),
        data={'zobNodes': nodes},
        first={'title': 'Free edges to the front, paid to the back', 'description': 'A deque that stays sorted by distance.'})


# ── 13. A*: Dijkstra ordered by distance so far plus an estimate of the distance left (Manhattan on a grid) ──
AST_SOURCE = """import heapq

def a_star(grid, start, goal):
    rows, cols = len(grid), len(grid[0])
    def h(cell):  # Manhattan distance: never more than the real cost
        return abs(cell[0] - goal[0]) + abs(cell[1] - goal[1])
    g = {start: 0}
    prev = {start: None}
    heap = [(h(start), h(start), 0, start)]  # (f, h, g, cell): equal f, nearer the goal first
    while heap:
        f, _, d, cell = heapq.heappop(heap)
        if cell == goal:
            return d  # the goal's first pop is optimal
        if d > g[cell]:
            continue  # stale: cell was reached more cheaply
        r, c = cell
        for nb in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            nr, nc = nb
            if not (0 <= nr < rows and 0 <= nc < cols) or grid[nr][nc]:
                continue  # off the grid, or a wall
            nd = d + 1
            if nd < g.get(nb, float('inf')):
                g[nb] = nd
                prev[nb] = cell
                heapq.heappush(heap, (nd + h(nb), h(nb), nd, nb))
    return -1"""
AST_GRID = ['........',
            '..####..',
            'S.#.....',
            '..#..G..',
            '........']
AST_ROWS, AST_COLS = len(AST_GRID), len(AST_GRID[0])
AST_START = next((r, row.index('S')) for r, row in enumerate(AST_GRID) if 'S' in row)
AST_GOAL = next((r, row.index('G')) for r, row in enumerate(AST_GRID) if 'G' in row)
AST_CLOSED, AST_OPEN, AST_PATH, AST_WALL, AST_UNSEEN = '#77bfae', '#e67db0', '#f1c65b', '#14181e', '#3d4a5a'


def a_star_search(heuristic, record=None):
    """The search in AST_SOURCE over AST_GRID, with heuristic(cell) for h. record(event, **state) sees each step; returns
    (cost, cells popped)."""
    rows, cols = AST_ROWS, AST_COLS
    wall = lambda r, c: AST_GRID[r][c] == '#'
    g, prev = {AST_START: 0}, {AST_START: None}
    heap = [(heuristic(AST_START), heuristic(AST_START), 0, AST_START)]
    popped = 0
    rec = record or (lambda *a, **k: None)
    rec('init', g=g, prev=prev, heap=heap)
    while heap:
        rec('while', heap=heap)
        heap.sort()
        f, _, d, cell = heap.pop(0)
        popped += 1
        rec('pop', f=f, d=d, cell=cell, heap=heap, popped=popped)
        if cell == AST_GOAL:
            rec('goal', d=d, cell=cell, prev=prev)
            return d, popped
        if d > g[cell]:
            rec('stale', d=d, cell=cell)
            continue
        rec('expand', cell=cell)
        r, c = cell
        for nb in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            nr, nc = nb
            if not (0 <= nr < rows and 0 <= nc < cols) or wall(nr, nc):
                rec('blocked', nb=nb)
                continue
            nd = d + 1
            old = g.get(nb)
            better = old is None or nd < old
            rec('check', nb=nb, nd=nd, old=old, better=better)
            if better:
                g[nb] = nd
                prev[nb] = cell
                heap.append((nd + heuristic(nb), heuristic(nb), nd, nb))
                heap.sort()
                rec('push', nb=nb, nd=nd, f=nd + heuristic(nb), old=old, heap=heap)
    return -1, popped


def a_star_trace():
    """A* from S to G on AST_GRID. Per frame (cells as indices r * cols + c, -1 for none): cell (the popped one), f, d;
    nb, nd, hn (h of nb), fn (nd + hn); g (UNREACHED until reached) and gText; closed (expanded cells, 1/0); prev;
    heap (entries [f, h, d, r, c], sorted) with heapNames and inHeap; path (the goal's prev chain, once found); popped;
    checkText; result."""
    L = lambda t: line_of(AST_SOURCE, t)
    n = AST_ROWS * AST_COLS
    at = lambda rc: rc[0] * AST_COLS + rc[1]
    h = lambda rc: abs(rc[0] - AST_GOAL[0]) + abs(rc[1] - AST_GOAL[1])
    st = {'cell': -1, 'f': -1, 'd': -1, 'nb': -1, 'nd': -1, 'hn': -1, 'fn': -1, 'nbText': '—', 'cellText': '—',
          'g': [UNREACHED] * n, 'closed': [0] * n, 'prev': [-1] * n, 'heap': [], 'path': [], 'popped': 0,
          'dij': [],   # on the last frame: the cells Dijkstra (h = 0) pops before the goal that A* never popped
          'checkText': 'check: —', 'result': '—'}
    trace, emit0 = recorder(st)
    def emit(line, message, returns=None):
        emit0(line, message, returns)
        f = trace[-1]
        f['gText'] = ['' if x == UNREACHED else str(x) for x in f['g']]
        f['heapNames'] = [f'{e[0]}:{e[3]},{e[4]}' for e in f['heap']]
        f['inHeap'] = sorted({e[3] * AST_COLS + e[4] for e in f['heap']})
    rc_text = lambda rc: f'({rc[0]}, {rc[1]})'
    def sync(g=None, prev=None, heap=None):
        if g is not None: st['g'] = [g.get((i // AST_COLS, i % AST_COLS), UNREACHED) for i in range(n)]
        if prev is not None: st['prev'] = [at(prev[(i // AST_COLS, i % AST_COLS)]) if prev.get((i // AST_COLS, i % AST_COLS)) else -1 for i in range(n)]
        if heap is not None: st['heap'] = [[f, hh, d, r, c] for f, hh, d, (r, c) in sorted(heap)]
    def record(event, **k):
        if event == 'init':
            emit(L('rows, cols ='), f'A {AST_ROWS} by {AST_COLS} grid: start {rc_text(AST_START)}, goal {rc_text(AST_GOAL)}, a wall between them.')
            emit(L('def h(cell)'), f'h guesses the distance left: rows apart plus columns apart. From the start it says {h(AST_START)}; the wall makes the real cost more, never less.')
            sync(g=k['g'])
            emit(L('g = {start: 0}'), 'g holds the best known cost to each cell; the start costs 0.')
            sync(prev=k['prev'])
            emit(L('prev = {start: None}'), 'prev remembers where each cell was reached from, to rebuild the path.')
            sync(heap=k['heap'])
            emit(L('heap = [(h(start)'), f'The heap holds (f, h, g, cell), f = g + h; on equal f the cell nearer the goal comes first. The start: f = 0 + {h(AST_START)}.',
                 {'h(start)': h(AST_START)})
        elif event == 'while':
            st.update(cell=-1, f=-1, d=-1, nb=-1, nd=-1, hn=-1, fn=-1, nbText='—', cellText='—', checkText='check: —')
            emit(L('while heap'), f'{len(k["heap"])} waiting. The heap orders them by f, the estimated cost of a whole path through each.')
        elif event == 'pop':
            cell = k['cell']
            sync(heap=k['heap'])
            st.update(cell=at(cell), f=k['f'], d=k['d'], cellText=rc_text(cell), popped=k['popped'])
            emit(L('f, _, d, cell = heapq.heappop'), f'Pop the most promising: {rc_text(cell)} with f = {k["d"]} + {h(cell)} = {k["f"]}.')
        elif event == 'goal':
            path, x = [], k['cell']
            while x is not None:
                path.append(at(x)); x = k['prev'][x]
            st.update(path=path, result=str(k['d']), checkText=f'cell = goal: done')
            emit(L('return d  #'), f'The goal is popped: cost {k["d"]}, after expanding {st["popped"] - 1} cells. Its f was exact, and nothing left can beat it.')
        elif event == 'stale':
            st['checkText'] = f'd = {k["d"]} > g = {st["g"][at(k["cell"])]}: stale'
            emit(L('continue  # stale'), f'{rc_text(k["cell"])} was reached more cheaply since: this entry is stale, skip it.')
        elif event == 'expand':
            st['closed'] = [1 if i == st['cell'] else x for i, x in enumerate(st['closed'])]
            emit(L('r, c = cell'), f'Expand {st["cellText"]}: its cost {st["d"]} is final. Try its four neighbours.')
        elif event == 'blocked':
            nb = k['nb']
            inside = 0 <= nb[0] < AST_ROWS and 0 <= nb[1] < AST_COLS
            st.update(nb=at(nb) if inside else -1, nbText=rc_text(nb), nd=-1, hn=-1, fn=-1, checkText='check: —')
            emit(L('continue  # off'), f'{rc_text(nb)} is ' + ('a wall.' if inside else 'off the grid.'))
        elif event == 'check':
            nb, nd, old = k['nb'], k['nd'], k['old']
            st.update(nb=at(nb), nbText=rc_text(nb), nd=nd, hn=h(nb), fn=nd + h(nb))
            st['checkText'] = f'nd = {nd} ' + ('< ∞' if old is None else ('<' if k['better'] else '≥') + f' g = {old}')
            emit(L('if nd < g.get'), f'{rc_text(nb)} is {nd} step{"s" if nd > 1 else ""} from the start this way; ' +
                 ('first time reached.' if old is None else ('better.' if k['better'] else f'no better than {old}.')))
        elif event == 'push':
            sync(g=None, heap=k['heap'])
            nb = k['nb']
            st['g'] = [k['nd'] if i == at(nb) else x for i, x in enumerate(st['g'])]
            st['prev'] = [st['cell'] if i == at(nb) else x for i, x in enumerate(st['prev'])]
            emit(L('heapq.heappush'), f'g = {k["nd"]}, h = {h(nb)}: push it with f = {k["f"]}, reached from {st["cellText"]}.',
                 {'h(nb)': h(nb)})
    cost, popped = a_star_search(h, record)
    # The same search with h = 0 is Dijkstra: which cells it pops before the goal.
    dij_cells = []
    _, dij_popped = a_star_search(lambda rc: 0, lambda event, **k: dij_cells.append(at(k['cell'])) if event == 'pop' else None)
    mine = {i for i, x in enumerate(st['closed']) if x} | set(st['path'])
    st['dij'] = sorted(set(dij_cells) - mine)
    emit(L('return d  #'), f'For comparison, the blue cells are the {len(st["dij"])} more that Dijkstra (h = 0) pops before it reaches the goal: '
         f'{dij_popped} pops against {popped}. It spreads evenly from the start; h kept A* from looking there.')
    return trace, cost, popped, dij_popped


def a_star_sections():
    S = lambda *a, **k: section(AST_SOURCE, *a, **k)
    return [
        S('a-init', 'The estimate, and the start in the heap', 'def a_star(', 'heap = [(h(start)',
          hint='h guesses the distance left without overestimating; g is the known cost so far; the heap is ordered by f = g + h.',
          prompt='Explain what the heuristic estimates, why Manhattan distance never overestimates on a 4-way grid, and why the heap is ordered by g + h.'),
        S('a-pop', 'Pop the lowest f; stop at the goal', 'while heap', 'continue  # stale',
          hint='The entry with the smallest estimated total goes first; popping the goal ends the search, and a stale entry is skipped.',
          prompt='Explain why the first time the goal is popped its cost is optimal when the heuristic is admissible.'),
        S('a-expand', 'Try each neighbour: a cheaper way?', 'r, c = cell', 'heapq.heappush', 'continue  # stale',
          hint='Skip walls and cells off the grid; a neighbour reached more cheaply gets its new g, its prev, and a push with f = g + h.'),
        S('a-none', 'No way through', 'return -1', None, 'heapq.heappush'),
    ]


def a_star_annotations():
    """What a_star.py's names, its key expressions and its blocks mean, for hover."""
    S = AST_SOURCE
    return [
        kg(doc('a_star', 'Shortest path from `start` to `goal` on a grid, searching the most promising cells first. Returns '
                      'the number of steps, or $-1$ when the goal cannot be reached.'),
           'dsa.a-star', 'dsa.dijkstra', 'dsa.heuristic'),
        doc('grid', 'The map, a list of rows: a truthy cell is a wall, a falsy one is open.'),
        doc('start', 'The `(row, column)` cell the search starts from.'),
        doc('goal', 'The `(row, column)` cell to reach: the search stops the first time it is popped.'),
        doc('rows', 'How many rows the grid has: valid row indices are $0$ to rows $- 1$.'),
        doc('cols', 'How many columns the grid has: valid column indices are $0$ to cols $- 1$.'),
        doc('r', "The popped cell's row."),
        doc('c', "The popped cell's column."),
        doc('nr', "The neighbour's row; it may be off the grid, which the next line checks."),
        doc('nc', "The neighbour's column; it may be off the grid, which the next line checks."),
        kg(doc('h', "**Heuristic** $h(\\text{cell})$: a guess at the cost still to go, here the **Manhattan distance** "
                 "(rows apart plus columns apart). It never overestimates on a 4-way grid, so the first time the goal "
                 "is popped its cost is optimal."),
           'dsa.heuristic', 'dsa.a-star', 'dsa.admissible-heuristic'),
        doc('cell', "`h`'s own parameter: the cell being estimated, not the loop's popped cell.", 'def h(cell)', 'return abs(cell[0]', S),
        doc('cell', 'The cell just popped from the heap: the most promising one, with the smallest $f$.'),
        doc('g', 'The best known cost from the start to each cell reached so far: **g** in $f = g + h$.'),
        doc('prev', 'Where each cell was reached from: follow it back from the goal to rebuild the path.'),
        doc('heap', 'The frontier, as `(f, h, g, cell)` entries: `heappop` always takes the smallest $f$, and on a tie '
                    'the smaller $h$, the cell nearer the goal.'),
        doc('f', '$f = g + h$: the estimated cost of a whole path through this cell.'),
        doc('d', "The popped entry's $g$: its cost when it was pushed."),
        doc('nb', 'A neighbour of the popped cell: one step down, up, right or left.'),
        doc('nd', "The neighbour's cost through the popped cell: one more step."),
        doc_expr(S, 'heap = [(h(start)', '(h(start), h(start), 0, start)',
                 'The start\'s entry: $f = 0 + h$, its $h$, $g = 0$, and the cell.'),
        doc_expr(S, 'if not (0 <= nr', '(0 <= nr < rows and 0 <= nc < cols)', 'Inside the grid.'),
        doc_expr(S, 'if nd < g.get', "g.get(nb, float('inf'))", 'The best cost known for the neighbour; infinity if it was never reached.'),
        kg(doc_block(S, 'if d > g[cell]', 'continue  # stale',
                  'A **stale** entry: the cell was pushed again later with a lower cost and already expanded. Skip it '
                  'instead of deleting old entries from the heap.'),
           'dsa.heap', 'dsa.a-star'),
        kg(doc_block(S, 'for nb in', 'heapq.heappush',
                  '**Relax** the four neighbours: skip walls and cells off the grid; a neighbour reached more cheaply '
                  'than before gets the new cost, remembers where it came from, and goes into the heap with its $f$.'),
           'dsa.relaxation', 'dsa.a-star'),
    ]


def a_star_scene(header):
    trace, cost, popped, dij_popped = a_star_trace()
    L = lambda t: line_of(AST_SOURCE, t)
    c = tr
    cells = [{'x': round(-6.2 + col * 1.2, 3), 'y': round(4.2 - r * 1.2, 3), 'wall': 1 if AST_GRID[r][col] == '#' else 0,
              'h': abs(r - AST_GOAL[0]) + abs(col - AST_GOAL[1])} for r in range(AST_ROWS) for col in range(AST_COLS)]
    cell = lambda col: f"dataTable('astCells', idx, '{col}')"
    gk = f"arrayAt({c('g')}, idx)"
    known = f"{gk} < {UNREACHED}"
    on_path = f"keyIndex({c('path')}, idx) >= 0"
    start, goal = AST_START[0] * AST_COLS + AST_START[1], AST_GOAL[0] * AST_COLS + AST_GOAL[1]
    # On the last frame, the cells only Dijkstra would have popped are blue.
    fill = (f"{cell('wall')} == 1 ? '{AST_WALL}' : ({on_path} ? '{AST_PATH}' : (idx == {c('cell')} ? '{GOLD}' : "
            f"(arrayAt({c('closed')}, idx) == 1 ? '{AST_CLOSED}' : (keyIndex({c('dij')}, idx) >= 0 ? '{BLUE}' : "
            f"(keyIndex({c('inHeap')}, idx) >= 0 ? '{AST_OPEN}' : '{AST_UNSEEN}')))))")
    elements = [
        # One node per cell. Inside, g + h once the cell is reached; the corner tag marks the start and the goal.
        {'id': 'grid-cells', 'type': 'graph', 'label': 'grid', 'codeSymbol': 'grid', 'lengthExpr': str(AST_ROWS * AST_COLS),
         'valueExpr': f"{cell('wall')} == 1 or not ({known}) ? '' : concat({gk}, '+', {cell('h')})",
         'positionExpr': [cell('x'), cell('y'), '0'],
         'nodeShape': 'rect', 'nodeWidth': 0.82, 'nodeHeight': 0.82, 'nodeCornerRadius': 0.12, 'valueLabel': 'inside', 'showIndices': False,
         'axisLabels': 'plane', 'colorExpr': fill,
         'badgeExpr': f"idx == {start} ? 'S' : (idx == {goal} ? 'G' : '')",
         # Each reached cell's link to the cell it came from (prev): the search tree; on the goal's chain, the path.
         'connectTo': {'indexExpr': f"arrayAt({c('prev')}, idx)", 'pinned': True, 'arrow': True, 'bendExpr': '0', 'color': '#5d6b7c',
                       'colorExpr': f"{on_path} ? '{AST_PATH}' : (idx == {c('nb')} and to == {c('cell')} ? '{GOLD}' : '')",
                       'widthExpr': f"{on_path} ? 3.2 : 1.4", 'highlightExpr': f"{on_path} or (idx == {c('nb')} and to == {c('cell')})"}},
        {'id': 'heap', 'type': 'array', 'label': 'heap', 'codeSymbol': 'heap', 'labelSide': 'left', 'origin': [-4.6, -2.7, 0], 'cellSize': 1.25,
         'fontSize': 13, 'axisLabels': 'plane', 'itemType': 'text', 'color': AST_OPEN, 'showIndices': False,
         'lengthExpr': f"arrayCount({c('heapNames')})", 'valueExpr': f"arrayAt({c('heapNames')}, idx)",
         'highlightExpr': f"idx == 0 and {c('line')} == {L('while heap')}"},
        # Row numbers down the left, column numbers along the top: cells are named (row, col) in the code.
        *[{'id': f'ast-row-{r}', 'type': 'text', 'text': str(r), 'position': [-7.0, round(4.2 - r * 1.2, 3), 0], 'color': '#8aa0b8', 'fontSize': 12}
          for r in range(AST_ROWS)],
        *[{'id': f'ast-col-{k}', 'type': 'text', 'text': str(k), 'position': [round(-6.2 + k * 1.2, 3), 4.95, 0], 'color': '#8aa0b8', 'fontSize': 12}
          for k in range(AST_COLS)],
        {'id': 'ast-row-head', 'type': 'text', 'text': 'r \\ c', 'position': [-7.0, 4.95, 0], 'color': '#6b7a8c', 'fontSize': 10},
        {'id': 'heap-key', 'type': 'text', 'text': 'each entry: f : row, col', 'position': [-4.6, -1.8, 0], 'color': '#8aa0b8', 'fontSize': 11},
        label('start', f"'start = {AST_START}'", ['grid-cells', str(start)], L('def a_star('), 'a-star'),
        label('goal', f"'goal = {AST_GOAL}'", ['grid-cells', str(goal)], L('def a_star('), 'a-star'),
        label('cell', f"{c('cell')} < 0 ? 'cell: —' : concat('cell = ', {c('cellText')})", ['grid-cells', c('cell')], L('f, _, d, cell = heapq.heappop'), 'a-star'),
        label('f', f"{c('cell')} < 0 ? 'f: —' : concat('f = ', {c('f')})", None, L('f, _, d, cell = heapq.heappop'), 'a-star'),
        label('d', f"{c('cell')} < 0 ? 'd: —' : concat('d = ', {c('d')})", None, L('f, _, d, cell = heapq.heappop'), 'a-star'),
        label('nb', f"equalText({c('nbText')}, '—') ? 'nb: —' : concat('nb = ', {c('nbText')})", ['grid-cells', c('nb')], L('for nb in'), 'a-star'),
        label('nd', f"{c('nd')} < 0 ? 'nd: —' : concat('nd = ', {c('nd')})", None, L('nd = d + 1'), 'a-star'),
        label('h-nb', f"{c('hn')} < 0 ? 'h(nb): —' : concat('h(nb) = ', {c('hn')})", None, L('heapq.heappush'), 'a-star'),
        label('f-nb', f"{c('fn')} < 0 ? 'nd + h(nb): —' : concat('nd + h(nb) = ', {c('fn')})", None, L('heapq.heappush'), 'a-star'),
        {**label('check', c('checkText'), None, L('if nd < g.get'), 'a-star'), 'highlightExpr': f"not equalText({c('checkText')}, 'check: —')"},
        label('popped', f"concat('cells popped = ', {c('popped')})", None, L('f, _, d, cell = heapq.heappop'), 'a-star'),
        label('heap-len', f"concat('len(heap) = ', arrayCount({c('heapNames')}))", ['heap', '0'], L('while heap'), 'a-star'),
        label('result', f"concat('result: ', {c('result')})", None, L('return d  #'), 'a-star'),
    ]
    saved = dij_popped - popped
    scene = run_scene('a-star', 'Guided search (A*)', header, f"""**Signal:** shortest path to **one goal** when you can estimate how far is left: grid and map pathfinding, puzzles with a distance-like measure.

Dijkstra pops the cell **closest to the start**, so it spreads out evenly in every direction, even away from the goal. A* pops the cell with the smallest **f = g + h**:

- **g:** the known cost from the start, exactly as in Dijkstra.
- **h:** a guess at the cost still to go. On a 4-way grid, the **Manhattan distance** (rows apart plus columns apart) is a good one.

So A* prefers cells that look like they lie on a short **whole** path. When two cells tie on f, the one with the smaller h (nearer the goal) goes first, so A* keeps pressing on instead of widening. Each cell shows **g+h**; pink cells wait in the heap, green ones are expanded, and the gold chain is the path found.

- **Admissible:** h must never **overestimate**. Manhattan distance can't: every step moves one row or one column, and walls only add steps. Then the first time the goal is popped, its cost is optimal.
- **Consistent:** h never drops by more than the cost of the step taken (`h(a) ≤ cost(a, b) + h(b)`). Manhattan distance is. Then f never decreases along a path, so every cell's cost is **final when it is popped** and no cell is expanded twice.
- **The pitfall:** many versions keep a `visited` set and never look at a popped cell again. That is only safe with a **consistent** h. With one that is admissible but not consistent, a cell can be popped before its best cost is known, and the closed-set version returns a wrong answer. This code is safe either way: it compares against `g` and re-pushes a cell reached more cheaply.
- **h = 0** turns A* back into Dijkstra. The better h is (closer to the real cost, still never over), the fewer cells A* expands.

Here a wall stands in the way, so A* first heads straight at it, then works round its lower end, and reaches the goal at cost **{cost}** after popping **{popped}** cells. Dijkstra on the same grid pops **{dij_popped}** cells before reaching the goal: {saved} more. The **last frame** shows them in blue: everything Dijkstra would have looked at and A* did not.

**Cost:** the same worst case as Dijkstra, O((V + E) log V); usually far fewer cells.

**Practice:** Shortest Path in a Grid with Obstacles Elimination, Sliding Puzzle, Shortest Path in Binary Matrix.""",
        'Explain how f = g + h orders the heap, why an admissible heuristic like Manhattan distance keeps the first goal pop optimal, and why A* expands fewer cells than Dijkstra. Ask the learner to predict which cell pops next and its f.',
        'a_star.py', AST_SOURCE, trace, elements, sections=a_star_sections(), annotations=a_star_annotations(),
        data={'astCells': cells},
        first={'title': 'Expand the most promising cell', 'description': 'A heap ordered by f = g + h.'})
    scene['proof'] = a_star_proof(cost, popped, dij_popped)
    return scene


def a_star_proof(cost, popped, dij_popped):
    """Why A* with an admissible heuristic returns a shortest path the first time it pops the goal."""
    h0 = abs(AST_START[0] - AST_GOAL[0]) + abs(AST_START[1] - AST_GOAL[1])
    return {
        'id': 'a-star-optimal', 'title': 'Why the first pop of the goal is optimal',
        'technique': 'contradiction',
        'techniqueHint': 'Assume the goal comes off the heap with too high a cost, and show some cell on a shortest path would have come off first.',
        'goal': r"With $h$ admissible, the first time the goal $t$ is popped, $g(t) = C^*$, the cost of a shortest path.",
        'sceneStep': 0,
        'prompt': 'Walk through why A* is optimal with an admissible heuristic: f = g + h, admissibility, the cell on a shortest path waiting in the heap, and the contradiction; then what a consistent heuristic adds, and why A* pops fewer cells than Dijkstra. Tie it to the grid in the scene (h(start) = ' + str(h0) + ', C* = ' + str(cost) + f', {popped} cells popped against {dij_popped} for Dijkstra).',
        'steps': [
            {'id': 'a-def', 'type': 'definition', 'label': 'Cost so far, estimate left, and their sum',
             'math': r"f(n) = \htmlClass{hl-g}{g(n)} + \htmlClass{hl-h}{h(n)}",
             'highlights': {'g': {'color': 'green', 'label': 'known cost from the start to $n$'},
                            'h': {'color': 'orange', 'label': 'estimated cost from $n$ to the goal'}},
             'justification': 'The heap pops the entry with the smallest $f$.',
             'explanation': 'In the code, `g` is the dictionary of best known costs and `h` is the Manhattan distance; each heap entry starts with $f = nd + h(nb)$.'},
            {'id': 'a-admissible', 'type': 'assumption', 'label': 'Admissible: the estimate never overshoots',
             'math': r"h(n) \le h^*(n) \quad \text{for every } n, \qquad h(t) = 0",
             'justification': '$h^*(n)$ is the true cheapest cost from $n$ to the goal $t$.'},
            {'id': 'a-manhattan', 'type': 'lemma', 'label': 'Manhattan distance is admissible on a 4-way grid',
             'math': r"h(r, c) = |r - r_t| + |c - c_t| \le h^*(r, c)",
             'justification': 'Each move changes the row or the column by one, so it lowers $|r - r_t| + |c - c_t|$ by at most 1; walls only add moves.',
             'explanation': f'In the scene, $h$ of the start is {h0}, while the wall makes the real cost {cost}: an underestimate, as it must be.'},
            {'id': 'a-frontier', 'type': 'lemma', 'label': 'A shortest path always has a cell waiting in the heap',
             'math': r"\exists\, n \in P^* \text{ in the heap with } g(n) = g^*(n)",
             'justification': 'Until $t$ is popped, walk along a shortest path $P^*$ from the start and take the first cell $n$ that has not yet been popped with its optimal cost. The cell before it on $P^*$ was popped with its optimal cost, and expanding it pushed $n$ with $g(n) = g^*(n)$. That entry is still in the heap.',
             'explanation': 'The start is on every path and enters the heap with $g = 0 = g^*$, so such a cell always exists. Here $g^*(n)$ is the true cheapest cost from the start to $n$.'},
            {'id': 'a-bound', 'type': 'step', 'label': 'That cell\'s f is at most the optimal cost',
             'math': r"f(n) = g^*(n) + h(n) \le g^*(n) + h^*(n) = C^*",
             'justification': 'The inequality is admissibility. The last equality holds because $n$ lies on $P^*$: the cheapest cost to $n$ plus the cheapest cost on from $n$ is the length of $P^*$.'},
            {'id': 'a-assume', 'type': 'assumption', 'label': 'Suppose the goal came off with too high a cost',
             'math': r"f(t) = g(t) + h(t) = g(t) > C^*",
             'justification': '$h(t) = 0$, so the goal\'s $f$ is its cost. This is the assumption to refute.'},
            {'id': 'a-contradiction', 'type': 'step', 'label': 'Then the heap would have popped n first',
             'math': r"f(n) \le C^* < f(t)",
             'justification': 'The heap pops the smallest $f$, so $n$ comes off before $t$: $t$ could not have been popped yet. Contradiction.'},
            {'id': 'a-conclusion', 'type': 'conclusion', 'label': 'The first pop of the goal is optimal',
             'math': r"g(t) = C^*",
             'justification': f'In the scene, the goal pops with cost {cost}: every entry still in the heap has $f \\ge {cost}$, so no path through it can be cheaper.'},
            {'id': 'a-consistent', 'type': 'lemma', 'label': 'Consistent: f never falls along a step',
             'math': r"h(n) \le c(n, n') + h(n') \;\Longrightarrow\; f(n') = g(n) + c(n, n') + h(n') \ge g(n) + h(n) = f(n)",
             'justification': 'A consistent $h$ drops by at most the cost of the step taken. Then $f$ never decreases along a path, the heap pops cells in order of $f$, and the first pop of **every** cell (not only the goal) carries its optimal cost.',
             'explanation': 'Manhattan distance changes by exactly one per move, so it is consistent. That is what makes a version with a `visited` set correct. With an $h$ that is admissible but not consistent, only the goal\'s first pop is guaranteed; this code stays correct anyway, because it compares against `g` and pushes a cell again when it is reached more cheaply.'},
            {'id': 'a-fewer', 'type': 'theorem', 'label': 'Why A* pops fewer cells than Dijkstra',
             'math': r"\text{popped} \subseteq \{\, n : g^*(n) + h(n) \le C^* \,\}",
             'justification': 'A cell is only popped while its $f$ is at most $C^*$, and $f(n) \\ge g^*(n) + h(n)$. With $h = 0$ the set is every cell no farther from the start than the goal: that is Dijkstra. A larger admissible $h$ pushes more cells over the bound, so they are never popped.',
             'explanation': f'In the scene, A* pops {popped} cells and Dijkstra {dij_popped}: the last frame shows the difference in blue. Those cells are no farther from the start than the goal, but their $g + h$ exceeds {cost}.'},
        ],
    }


# ── 14. Bellman-Ford: relax every edge, round after round; a round that still improves after n - 1 means a negative cycle ──
BF_SOURCE = """def bellman_ford(n, edges, src):
    dist = [float('inf')] * n
    prev = [-1] * n
    dist[src] = 0
    for i in range(n - 1):
        changed = False
        for u, v, w in edges:
            if dist[u] + w < dist[v]:
                dist[v] = dist[u] + w  # relax
                prev[v] = u
                changed = True
        if not changed:
            break  # a quiet round: every distance is final
    for u, v, w in edges:
        if dist[u] + w < dist[v]:
            return None  # still improving: a negative cycle
    return dist, prev


def cheapest_within_k(n, edges, src, k):
    dist = [float('inf')] * n
    dist[src] = 0
    for _ in range(k):
        last = dist[:]  # the distances before this round
        for u, v, w in edges:
            if last[u] + w < dist[v]:
                dist[v] = last[u] + w
    return dist"""
BF_N = 5
# Listed so each round fixes one more edge of the path 0 → 2 → 1 → 3 → 4: it needs all n - 1 rounds.
BF_EDGES = [(3, 4, 2), (1, 3, 3), (2, 1, -2), (0, 1, 4), (0, 2, 5), (2, 4, 8)]
# The same graph with 3 → 2 of weight -5: the cycle 2 → 1 → 3 → 2 sums to -2 + 3 - 5 = -4.
BF_CYCLE_EDGES = BF_EDGES + [(3, 2, -5)]
# The same edges listed along the path 0 → 2 → 1 → 3 → 4: one round finds everything, the second is quiet.
BF_LUCKY_EDGES = [(0, 2, 5), (2, 1, -2), (1, 3, 3), (3, 4, 2), (0, 1, 4), (2, 4, 8)]
BF_K = 2   # cheapest_within_k's bound in its step
BF_POS = [(-6.0, 2.1), (-3.5, 3.6), (-3.5, 0.6), (-1.0, 3.6), (1.5, 2.1)]
BF_FIXED = '#77bfae'


def bellman_ford_trace(edges):
    """Bellman-Ford from 0 over edges. Per frame: i (the round, -1 outside), phase (0 relaxing, 1 the check pass);
    ei (the edge in hand) with u, v, w; dist (UNREACHED until reached) and distText; prev; changed (-1 before the
    round's flag, else 0/1) and improved (the nodes lowered this round, 1/0); checkText; result."""
    L = lambda t, after=None: line_of(BF_SOURCE, t, after)
    INF = float('inf')
    n = BF_N
    st = {'i': -1, 'phase': 0, 'ei': -1, 'u': -1, 'v': -1, 'w': 0, 'dist': [INF] * n, 'prev': [-1] * n, 'changed': -1,
          'improved': [0] * n, 'checkText': 'check: —', 'result': '—'}
    trace, emit0 = recorder(st)
    def emit(line, message):
        emit0(line, message)
        f = trace[-1]
        f['distText'] = ['∞' if x == INF else str(x) for x in f['dist']]
        f['dist'] = [UNREACHED if x == INF else x for x in f['dist']]
    def put(key, i, x): st[key] = [x if j == i else y for j, y in enumerate(st[key])]
    text = lambda x: '∞' if x == INF else str(x)
    emit(L('dist = [float'), 'Every distance starts unknown: ∞.')
    emit(L('prev = [-1] * n'), 'prev[v] will hold the node v is reached from, to rebuild the path.')
    put('dist', 0, 0)
    emit(L('dist[src] = 0'), 'The source is 0 away from itself.')
    for i in range(n - 1):
        st.update(i=i, changed=-1, improved=[0] * n, ei=-1, u=-1, v=-1, w=0)
        emit(L('for i in range(n - 1)'), f'Round {i + 1} of {n - 1}: after it, every shortest path of at most {i + 1} edge{"s" if i else ""} is found '
             f'(and maybe longer ones: a distance lowered in this round is used at once).')
        st['changed'] = 0
        emit(L('changed = False'), 'Nothing improved in this round yet.')
        for ei, (u, v, w) in enumerate(edges):
            st.update(ei=ei, u=u, v=v, w=w)
            du, dv = st['dist'][u], st['dist'][v]
            better = du + w < dv
            st['checkText'] = (f'dist[{u}] = ∞: skip' if du == INF else
                               f'dist[u] + w = {du} + {w} = {du + w} ' + ('<' if better else '≥') + f' dist[{v}] = {text(dv)}')
            emit(L('if dist[u] + w < dist[v]'), f'Edge {u} → {v} ({w}): ' + (f'{u} is not reached yet, nothing to offer.' if du == INF else
                 f'through {u}, {v} is {du + w} away; ' + (f'better than {text(dv)}.' if better else f'no better than {text(dv)}.')))
            if better:
                ahead = st['improved'][u] == 1   # dist[u] was itself lowered in this round
                put('dist', v, du + w)
                put('improved', v, 1)
                emit(L('dist[v] = dist[u] + w'), f'Relax: dist[{v}] = {du + w}' + ('.' if dv == INF else f', down from {dv}.')
                     + (f' dist[{u}] was itself lowered in this round, so this path is longer than the round guarantees: relaxing in place runs ahead.' if ahead else ''))
                put('prev', v, u)
                emit(L('prev[v] = u'), f'The best way to {v} now comes from {u}.')
                st['changed'] = 1
                emit(L('changed = True'), 'This round improved something: another round may improve more.')
            st['checkText'] = 'check: —'
        st.update(ei=-1, u=-1, v=-1, w=0)
        emit(L('if not changed'), f'Round {i + 1} ' + ('lowered ' + ', '.join(str(k) for k, x in enumerate(st['improved']) if x)
                                                        + (': keep going.' if i < n - 2 else ': that was the last round.')
                                                        if st['changed'] else 'changed nothing: every distance is final.'))
        if not st['changed']:
            emit(L('break  #'), 'Stop early: another round would find nothing either.')
            break
    st.update(i=-1, phase=1, improved=[0] * n)
    emit(L('for u, v, w in edges:', 'break  #'), (f'A quiet round: every distance is final. One more pass confirms it: can anything still improve?' if not st['changed'] else
          f'If no negative cycle is reachable, {n - 1} rounds have settled every shortest path (each has at most {n - 1} edges). One more pass checks: can anything still improve?'))
    for ei, (u, v, w) in enumerate(edges):
        st.update(ei=ei, u=u, v=v, w=w)
        du, dv = st['dist'][u], st['dist'][v]
        better = du + w < dv
        st['checkText'] = f'dist[u] + w = {du} + {w} = {du + w} ' + ('<' if better else '≥') + f' dist[{v}] = {text(dv)}'
        emit(L('if dist[u] + w < dist[v]', 'break  #'), f'Edge {u} → {v} ({w}): ' + ('it still improves!' if better else 'no improvement.'))
        if better:
            st['result'] = 'None (negative cycle)'
            emit(L('return None'), f'After {n - 1} rounds a shortest path cannot improve, unless it can loop forever: a cycle with negative total weight is reachable. Every round kept lowering the nodes on it.')
            return trace
        st['checkText'] = 'check: —'
    st.update(ei=-1, u=-1, v=-1, w=0, phase=1, result=str([text(x) for x in st['dist']]).replace("'", ''))
    emit(L('return dist, prev'), f'No negative cycle. Shortest distances from 0: {", ".join(text(x) for x in st["dist"])}; following prev back gives each path.')
    return trace


def within_k_trace(edges, k):
    """cheapest_within_k from 0 over edges. Per frame: r (the round, -1 outside); ei, u, v, w; dist and last
    (UNREACHED until reached) with distText and lastText; improved (lowered this round); checkText; result."""
    F = 'def cheapest_within_k('
    L = lambda t: line_of(BF_SOURCE, t, F)
    INF = float('inf')
    n = BF_N
    text = lambda x: '∞' if x == INF else str(x)
    st = {'r': -1, 'ei': -1, 'u': -1, 'v': -1, 'w': 0, 'dist': [INF] * n, 'last': [INF] * n, 'improved': [0] * n,
          'checkText': 'check: —', 'result': '—'}
    trace, emit0 = recorder(st)
    def emit(line, message):
        emit0(line, message)
        f = trace[-1]
        for key in ('dist', 'last'):
            f[key + 'Text'] = [text(x) for x in f[key]]
            f[key] = [UNREACHED if x == INF else x for x in f[key]]
    def put(key, i, x): st[key] = [x if j == i else y for j, y in enumerate(st[key])]
    emit(L('dist = [float'), f'Cheapest way to each node using at most k = {k} edges. Every distance starts unknown.')
    put('dist', 0, 0)
    emit(L('dist[src] = 0'), 'The source is 0 away from itself, with no edges.')
    for r in range(k):
        st.update(r=r, improved=[0] * n, ei=-1, u=-1, v=-1, w=0)
        emit(L('for _ in range(k)'), f'Round {r + 1} of {k}: after it, dist must hold paths of at most {r + 1} edge{"s" if r else ""}, and no longer ones.')
        st['last'] = list(st['dist'])
        emit(L('last = dist[:]'), f'Copy the distances as they stand: paths of at most {r} edge{"s" if r != 1 else ""}. This round reads only the copy, so each new path adds exactly one edge.')
        for ei, (u, v, w) in enumerate(edges):
            st.update(ei=ei, u=u, v=v, w=w)
            lu, du, dv = st['last'][u], st['dist'][u], st['dist'][v]
            better = lu + w < dv
            st['checkText'] = (f'last[{u}] = ∞: skip' if lu == INF else
                               f'last[u] + w = {lu} + {w} = {lu + w} ' + ('<' if better else '≥') + f' dist[{v}] = {text(dv)}')
            if lu == INF and du != INF:
                msg = (f'Edge {u} → {v} ({w}): last[{u}] is ∞, because {u} was only reached in this round. Reading dist[{u}] = {du} instead '
                       f'would set dist[{v}] = {du + w}, a path of {r + 2} edges in round {r + 1}. The copy prevents it.')
            elif lu == INF:
                msg = f'Edge {u} → {v} ({w}): {u} is not reached yet, nothing to offer.'
            else:
                msg = f'Edge {u} → {v} ({w}): through {u}, {v} is {lu + w} away; ' + (f'better than {text(dv)}.' if better else f'no better than {text(dv)}.')
            emit(L('if last[u] + w < dist[v]'), msg)
            if better:
                put('dist', v, lu + w)
                put('improved', v, 1)
                emit(L('dist[v] = last[u] + w'), f'dist[{v}] = {lu + w}' + ('.' if dv == INF else f', down from {dv}.'))
            st['checkText'] = 'check: —'
    st.update(r=-1, ei=-1, u=-1, v=-1, w=0, improved=[0] * n, result=str([text(x) for x in st['dist']]).replace("'", ''))
    emit(L('return dist'), f'With at most {k} edges: {", ".join(text(x) for x in st["dist"])}. A node still ∞ needs more than {k} edges.')
    return trace


def bellman_ford_sections():
    S = lambda *a, **k: section(BF_SOURCE, *a, **k)
    return [
        S('b-init', 'Distances unknown; the source at 0', 'def bellman_ford(', 'dist[src] = 0',
          hint='Every distance starts at infinity except the source, which is 0 away from itself.'),
        S('b-rounds', 'Relax every edge, n - 1 rounds', 'for i in range(n - 1)', 'break  #',
          hint='In each round, try every edge: if going through u is shorter than what v has, lower v\'s distance and remember u. Stop early when a round changes nothing.',
          prompt='Explain why n - 1 rounds of relaxing every edge are enough, and why a round that changes nothing means every distance is final.'),
        S('b-check', 'One more pass: a negative cycle?', 'for u, v, w in edges:', 'return None', after='break  #',
          hint='If any edge can still lower a distance after n - 1 rounds, a negative cycle is reachable and there is no shortest path.',
          prompt='Explain why an improvement in the extra pass proves a negative cycle.'),
        S('b-return', 'Distances and the path tree', 'return dist, prev', None),
        S('b-k', 'At most k edges: relax from a copy', 'def cheapest_within_k(', 'return dist', after='def cheapest_within_k(',
          hint='Run k rounds, but in each one read the distances from a copy made before the round, so a path grows by one edge per round.',
          prompt='Explain why "at most k edges" needs a copy of the previous round\'s distances, and what goes wrong when relaxing in place.'),
    ]


def bellman_ford_annotations():
    """What bellman_ford.py's names, key expressions and blocks mean, for hover."""
    S = BF_SOURCE
    return [
        kg(doc('bellman_ford', 'Shortest distances from `src` when edges may be **negative**. Returns `(dist, prev)`, or `None` '
                            'when a negative cycle is reachable from `src`.'),
           'dsa.bellman-ford', 'dsa.negative-cycle', 'dsa.shortest-path'),
        doc('n', 'The number of nodes, $0$ to $n - 1$.'),
        doc('edges', 'Every directed edge as `(u, v, w)`: from `u` to `v` with weight `w`, which may be negative. '
                     'Bellman-Ford needs only this list, no adjacency list.'),
        doc('src', 'The node every distance is measured from.'),
        doc('dist', 'The best known distance from `src` to each node; $\\infty$ until reached.'),
        doc('prev', 'The node each node\'s best distance comes from: follow it back to rebuild the path.'),
        doc('i', 'The round, $0$ to $n - 2$. After round $i$, every shortest path of at most $i + 1$ edges is found. Longer '
                 'ones may be found too: a distance lowered earlier in the round is used at once.'),
        doc('k', 'The most edges a path may use. "At most k stops" is $k + 1$ edges.'),
        doc('last', 'The distances as they were **before this round**. Reading these (not `dist`) means a path found in this '
                    'round cannot be extended again in the same round: each round adds exactly one edge.'),
        kg(doc('cheapest_within_k', 'The cheapest path from `src` to each node using **at most `k` edges** (Cheapest Flights '
                                    'Within K Stops, with `k + 1` edges). Bellman-Ford\'s rounds, each relaxing from a copy.'),
           'dsa.bellman-ford', 'dsa.shortest-path'),
        doc('changed', 'Whether this round lowered any distance. A quiet round means the next one would find nothing either.'),
        doc('u', 'The edge\'s tail: where it starts.'),
        doc('v', 'The edge\'s head: where it ends.'),
        doc('w', 'The edge\'s weight; negative weights are allowed.'),
        kg(doc_expr(S, 'for i in range(n - 1)', 'range(n - 1)',
                 'A shortest path visits each node at most once, so it has at most $n - 1$ edges: $n - 1$ rounds are enough.'),
           'dsa.bellman-ford', 'dsa.shortest-path'),
        kg(doc_expr(S, 'if dist[u] + w < dist[v]', 'dist[u] + w < dist[v]',
                 'The **relaxation** test: is going to `v` through `u` shorter than the best known way? With `dist[u]` still $\\infty$ it never is.'),
           'dsa.relaxation', 'dsa.bellman-ford', 'dsa.dijkstra'),
        doc_block(S, 'for u, v, w in edges:', 'changed = True',
                  'One **round**: relax every edge once, in the list\'s order. The order decides how much a round achieves, '
                  'not whether the result is right.'),
        doc_block(S, 'if not changed', 'break  #',
                  'Early exit: if a whole round improved nothing, every distance is already final.'),
        {**kg(doc_block(S, 'return None', 'return None', 'After $n - 1$ rounds no shortest path can improve. If one still does, it can '
                     'keep improving forever by going round a **negative cycle**: shortest distances do not exist.'),
              'dsa.negative-cycle', 'dsa.bellman-ford')},
    ]


def bellman_ford_proof(dist):
    """Why n - 1 rounds suffice, and why an improvement after them proves a negative cycle."""
    return {
        'id': 'bellman-ford-rounds', 'title': 'Why n − 1 rounds are enough, and what a further improvement means',
        'technique': 'induction',
        'techniqueHint': 'Induct on the number of edges a path uses: after round i, every path of at most i edges is matched.',
        'goal': r"After $i$ rounds, $\mathrm{dist}[v] \le \delta_i(v)$, the cheapest path from $s$ to $v$ with at most $i$ edges; so $n - 1$ rounds give $\delta(v)$ when no negative cycle is reachable.",
        'sceneStep': 0,
        'prompt': 'Walk through the induction on the number of edges, why n - 1 rounds suffice, why a round that changes nothing ends the work, why the extra pass finds an improvement exactly when a negative cycle is reachable, and why relaxing from a copy gives the at-most-k-edges answer. Tie it to the scene: the path 0 → 2 → 1 → 3 → 4 has 4 edges and is found in round 4; final distances ' + str(dist) + '.',
        'steps': [
            {'id': 'b-def', 'type': 'definition', 'label': 'Cheapest path with at most i edges',
             'math': r"\delta_i(v) = \min \{\, w(P) : P \text{ a path } s \to v \text{ with at most } i \text{ edges} \,\}",
             'justification': '$\\delta_0(s) = 0$ and $\\delta_0(v) = \\infty$ for every other $v$: with no edges, only the source is reached.'},
            {'id': 'b-relax', 'type': 'definition', 'label': 'Relaxing an edge',
             'math': r"\mathrm{dist}[v] \leftarrow \min\bigl(\mathrm{dist}[v],\ \htmlClass{hl-du}{\mathrm{dist}[u]} + \htmlClass{hl-w}{w(u, v)}\bigr)",
             'highlights': {'du': {'color': 'green', 'label': 'best known distance to $u$'},
                            'w': {'color': 'orange', 'label': 'the edge\'s weight, possibly negative'}},
             'justification': 'Each finite `dist` value is the length of some real walk from $s$: relaxing only ever adds one edge to a walk already found. So with no negative cycle it never drops below the true distance $\\delta(v)$.'},
            {'id': 'b-base', 'type': 'step', 'label': 'Base case: before any round',
             'math': r"\mathrm{dist}[v] = \delta_0(v)",
             'justification': 'The code sets `dist[src] = 0` and everything else to $\\infty$.'},
            {'id': 'b-step', 'type': 'step', 'label': 'Inductive step: one more round, one more edge',
             'math': r"\mathrm{dist}[v] \le \mathrm{dist}[u] + w(u, v) \le \delta_{i}(u) + w(u, v) = \delta_{i+1}(v)",
             'justification': 'Assume $\\mathrm{dist}[u] \\le \\delta_i(u)$ for every $u$ after round $i$. Take a cheapest path to $v$ with at most $i + 1$ edges, and $u$ its last node before $v$: the part up to $u$ has at most $i$ edges. Round $i + 1$ relaxes the edge $(u, v)$, so $\\mathrm{dist}[v]$ drops to at most that path\'s length. If the path has no edges ($v = s$), the bound already held.',
             'explanation': 'Distances only fall, so the bound survives any edge order. It is an upper bound, not an equality: relaxing in place can run ahead. In the first run, round 1 already sets dist[4] = 13 over the two edges 0 → 2 → 4, and in the path-order step a single round follows all four edges of 0 → 2 → 1 → 3 → 4.'},
            {'id': 'b-simple', 'type': 'lemma', 'label': 'Without a negative cycle, a shortest path has at most n − 1 edges',
             'math': r"\delta(v) = \delta_{n-1}(v)",
             'justification': 'A path with $n$ or more edges repeats a node, so it contains a cycle; with no negative cycle, cutting the cycle out does not make it longer.'},
            {'id': 'b-enough', 'type': 'conclusion', 'label': 'n − 1 rounds give every shortest distance',
             'math': r"\delta(v) \le \mathrm{dist}[v] \le \delta_{n-1}(v) = \delta(v)",
             'justification': f'The lower bound holds because every `dist` is a real path\'s length. In the scene, the path 0 → 2 → 1 → 3 → 4 has 4 edges: round 4 is the one that lowers dist[4] to 8. Final distances: {dist}.'},
            {'id': 'b-early', 'type': 'remark', 'label': 'A round that changes nothing ends the work',
             'math': r"\mathrm{dist}[v] \le \mathrm{dist}[u] + w(u, v) \ \text{ for every edge } (u, v)",
             'justification': 'A round with no improvement leaves `dist` as it was, so the next round would test the same values and change nothing either. The `break` is safe, and it also rules out a negative cycle: the check pass would find nothing.',
             'explanation': 'In the path-order step, round 1 finds every distance and round 2 changes nothing, so the loop stops after 2 rounds instead of 4.'},
            {'id': 'b-cycle', 'type': 'theorem', 'label': 'An improvement after n − 1 rounds proves a negative cycle',
             'math': r"\exists (u, v):\ \mathrm{dist}[u] + w(u, v) < \mathrm{dist}[v] \;\Longrightarrow\; \text{a negative cycle is reachable from } s",
             'justification': 'Suppose no negative cycle were reachable. Then every distance would already equal $\\delta(v)$, and $\\delta(v) \\le \\delta(u) + w(u, v)$ for every edge (the triangle inequality), so no edge could improve anything. Contradiction.',
             'explanation': 'This direction says the function never returns None by mistake.'},
            {'id': 'b-cycle-found', 'type': 'theorem', 'label': 'And a reachable negative cycle is always caught',
             'math': r"\sum_{i=1}^{m} \mathrm{dist}[v_i] \le \sum_{i=1}^{m} \bigl(\mathrm{dist}[v_{i-1}] + w(v_{i-1}, v_i)\bigr) \;\Longrightarrow\; 0 \le \sum_{i=1}^{m} w(v_{i-1}, v_i)",
             'justification': 'Let $v_0, v_1, \\ldots, v_m = v_0$ be a cycle reachable from $s$; after $n - 1$ rounds its distances are finite. If no edge of it could improve, $\\mathrm{dist}[v_i] \\le \\mathrm{dist}[v_{i-1}] + w(v_{i-1}, v_i)$ would hold all the way round. Add the $m$ inequalities: both sides sum the same distances, which cancel, leaving the cycle\'s weight $\\ge 0$. So on a negative cycle some edge must still improve.',
             'explanation': 'In the negative-cycle step, the cycle 2 → 1 → 3 → 2 sums to −4: each lap lowers the distances again, so the check pass finds an improvement and the function returns None. Together with the step before: None is returned exactly when a negative cycle is reachable.'},
            {'id': 'b-k', 'type': 'lemma', 'label': 'At most k edges: relax from a copy',
             'math': r"\mathrm{dist}_k[v] = \min\Bigl(\mathrm{dist}_{k-1}[v],\ \min_{(u, v)} \mathrm{dist}_{k-1}[u] + w(u, v)\Bigr) = \delta_k(v)",
             'justification': 'When every relaxation in round $k$ reads the copy `last` (the distances after round $k - 1$), a round extends each path by **exactly one** edge. That turns the upper bound of the inductive step into an equality: after $k$ rounds, `dist[v]` is the cheapest path with at most $k$ edges, and nothing cheaper that needs more.',
             'explanation': 'In place, a round can chain several edges, so `dist[v]` may already belong to a path with too many edges: after one in-place round of the first run, dist[4] = 13 uses two edges, while the true answer for at most one edge is ∞. The at-most-k step plays `cheapest_within_k`; it is the fix for Cheapest Flights Within K Stops (K stops is K + 1 edges).'},
            {'id': 'b-cost', 'type': 'step', 'label': 'Cost',
             'math': r"O(V \cdot E)",
             'justification': '$n - 1$ rounds, each relaxing all $E$ edges, then one more pass for the check. With the copy, $k$ rounds cost $O(k \\cdot (V + E))$.'},
        ],
    }


def bellman_ford_scene(header):
    L = lambda t, after=None: line_of(BF_SOURCE, t, after)
    trace, ctrace = bellman_ford_trace(BF_EDGES), bellman_ford_trace(BF_CYCLE_EDGES)
    ltrace, ktrace = bellman_ford_trace(BF_LUCKY_EDGES), within_k_trace(BF_EDGES, BF_K)
    def nodes(edges):
        out = [[(b, w) for a, b, w in edges if a == i] for i in range(BF_N)]
        weights = [[next((w for a, b, w in edges if (a, b) == (i, j)), 0) for j in range(BF_N)] for i in range(BF_N)]
        return [{'x': x, 'y': y, 'adj': [b for b, _ in out[i]], 'w': weights[i]} for i, (x, y) in enumerate(BF_POS)]
    # Each edge as u→v: a cell fits its text, and the weight is on the graph's edge and in the w label.
    def elist(edges):
        return [{'name': f'{u}→{v}'} for u, v, w in edges]
    def elements(table, nodes_table, edges_table, edges, step):
        c = lambda col: f"dataTable('{table}', frame, '{col}')"
        cur = f"idx == {c('u')} and to == {c('v')}"
        path = f"arrayAt({c('prev')}, to) == idx"
        fill = (f"idx == {c('v')} ? '{GOLD}' : (arrayAt({c('improved')}, idx) == 1 ? '{BF_FIXED}' : "
                f"(arrayAt({c('dist')}, idx) < {UNREACHED} ? '{BLUE}' : ''))")
        node = lambda col: f"dataTable('{nodes_table}', idx, '{col}')"
        return [
            {'id': 'graph', 'type': 'graph', 'label': 'graph', 'lengthExpr': str(BF_N), 'valueExpr': 'idx',
             'nodeShape': 'rect', 'nodeWidth': 0.75, 'nodeHeight': 0.75, 'nodeCornerRadius': 0.375, 'valueLabel': 'inside', 'showIndices': False,
             'positionExpr': [node('x'), node('y'), '0'], 'colorExpr': fill,
             # The edge being relaxed is gold; each node's prev edge is thick: together, the shortest-path tree.
             'connectTo': {'indexExpr': node('adj'), 'pinned': True, 'arrow': True, 'color': '#4a5563',
                           'colorExpr': f"{cur} ? '{GOLD}' : ({path} ? '{BF_FIXED}' : '')", 'highlightExpr': cur,
                           'widthExpr': f"{path} ? 3.2 : ({cur} ? 2.4 : 1.2)",
                           'labelExpr': f"concat(arrayAt({node('w')}, to))"}},
            # The edge list, walked left to right each round; the edge in hand links to its tail and head.
            {'id': 'edges', 'type': 'array', 'label': 'edges', 'codeSymbol': 'edges', 'labelSide': 'left', 'origin': [-4.6, -1.5, 0],
             'cellSize': 1.2, 'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane', 'itemType': 'text', 'lengthExpr': str(len(edges)),
             'valueExpr': f"dataTable('{edges_table}', idx, 'name')", 'highlightExpr': f"idx == {c('ei')}",
             'colorExpr': f"idx == {c('ei')} ? '{GOLD}' : ''"},
            {'id': 'dist', 'type': 'array', 'label': 'dist', 'codeSymbol': 'dist', 'labelSide': 'left', 'origin': [-4.6, -2.9, 0], 'cellSize': 1.0,
             'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane', 'itemType': 'text', 'lengthExpr': str(BF_N),
             'valueExpr': f"arrayAt({c('distText')}, idx)", 'colorExpr': f"arrayAt({c('improved')}, idx) == 1 ? '{BF_FIXED}' : ''",
             'highlightExpr': f"idx == {c('v')} or idx == {c('u')}"},
            {'id': 'prev', 'type': 'array', 'label': 'prev', 'codeSymbol': 'prev', 'labelSide': 'left', 'origin': [-4.6, -4.2, 0], 'cellSize': 1.0,
             'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane', 'lengthExpr': str(BF_N), 'valueExpr': f"arrayAt({c('prev')}, idx)",
             'highlightExpr': f"idx == {c('v')} and {c('line')} == {L('prev[v] = u')}"},
            label('src', "'src = 0'", ['graph', '0'], L('def bellman_ford('), step),
            label('i', f"{c('phase')} == 1 ? 'i: — (check pass)' : ({c('i')} < 0 ? 'i: —' : concat('i = ', {c('i')}, '  (round ', {c('i')} + 1, ' of {BF_N - 1})'))",
                  None, L('for i in range(n - 1)'), step),
            label('changed', f"{c('changed')} < 0 ? 'changed: —' : ({c('changed')} == 1 ? 'changed = True' : 'changed = False')", None, L('changed = False'), step),
            label('u', f"{c('u')} < 0 ? 'u: —' : concat('u = ', {c('u')})", ['graph', c('u')], L('for u, v, w in edges'), step),
            label('v', f"{c('v')} < 0 ? 'v: —' : concat('v = ', {c('v')})", ['graph', c('v')], L('for u, v, w in edges'), step),
            label('w', f"{c('ei')} < 0 ? 'w: —' : concat('w = ', {c('w')})", None, L('for u, v, w in edges'), step),
            label('du-plus-w', f"{c('ei')} < 0 ? 'dist[u] + w: —' : (arrayAt({c('dist')}, {c('u')}) >= {UNREACHED} ? 'dist[u] + w = ∞' : "
                               f"concat('dist[u] + w = ', arrayAt({c('dist')}, {c('u')}) + {c('w')}))", None, L('if dist[u] + w < dist[v]'), step),
            # Named as the code writes them, so they show on every line that reads or sets dist[u] and dist[v].
            label('dist-u', f"{c('u')} < 0 ? 'dist[u]: —' : concat('dist[u] = ', arrayAt({c('distText')}, {c('u')}))",
                  ['dist', c('u')], L('if dist[u] + w < dist[v]'), step),
            {**label('dist-v', f"{c('v')} < 0 ? 'dist[v]: —' : concat('dist[v] = ', arrayAt({c('distText')}, {c('v')}))",
                     ['dist', c('v')], L('if dist[u] + w < dist[v]'), step), 'highlightExpr': f"{c('v')} >= 0"},
            {**label('check', c('checkText'), None, L('if dist[u] + w < dist[v]'), step), 'highlightExpr': f"not equalText({c('checkText')}, 'check: —')"},
            label('result', f"concat('result: ', {c('result')})", None, L('return dist, prev'), step),
        ]
    # Both runs share bellman_ford.py, so the code ref and the labels name the same file.
    file = 'bellman-ford'
    def k_elements(table, step):
        """cheapest_within_k's view: the graph, the edge list, and last above dist (the copy the round reads)."""
        KL = lambda t: line_of(BF_SOURCE, t, 'def cheapest_within_k(')
        c = lambda col: f"dataTable('{table}', frame, '{col}')"
        cur = f"idx == {c('u')} and to == {c('v')}"
        node = lambda col: f"dataTable('bfNodes', idx, '{col}')"
        fill = (f"idx == {c('v')} ? '{GOLD}' : (arrayAt({c('improved')}, idx) == 1 ? '{BF_FIXED}' : "
                f"(arrayAt({c('dist')}, idx) < {UNREACHED} ? '{BLUE}' : ''))")
        row = lambda id, y, extra: {'id': id, 'type': 'array', 'label': id, 'codeSymbol': id, 'labelSide': 'left', 'origin': [-4.6, y, 0],
                                    'cellSize': 1.0, 'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane', 'itemType': 'text',
                                    'lengthExpr': str(BF_N), 'valueExpr': f"arrayAt({c(id + 'Text')}, idx)", **extra}
        return [
            {'id': 'graph', 'type': 'graph', 'label': 'graph', 'lengthExpr': str(BF_N), 'valueExpr': 'idx',
             'nodeShape': 'rect', 'nodeWidth': 0.75, 'nodeHeight': 0.75, 'nodeCornerRadius': 0.375, 'valueLabel': 'inside', 'showIndices': False,
             'positionExpr': [node('x'), node('y'), '0'], 'colorExpr': fill,
             'connectTo': {'indexExpr': node('adj'), 'pinned': True, 'arrow': True, 'color': '#4a5563',
                           'colorExpr': f"{cur} ? '{GOLD}' : ''", 'highlightExpr': cur, 'widthExpr': f"{cur} ? 2.4 : 1.2",
                           'labelExpr': f"concat(arrayAt({node('w')}, to))"}},
            {'id': 'edges', 'type': 'array', 'label': 'edges', 'codeSymbol': 'edges', 'labelSide': 'left', 'origin': [-4.6, -1.5, 0],
             'cellSize': 1.2, 'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane', 'itemType': 'text', 'lengthExpr': str(len(BF_EDGES)),
             'valueExpr': "dataTable('bfEdges', idx, 'name')", 'highlightExpr': f"idx == {c('ei')}",
             'colorExpr': f"idx == {c('ei')} ? '{GOLD}' : ''"},
            # last is what the round reads (its u cell lit); dist is what it writes (its v cell lit).
            row('last', -2.9, {'highlightExpr': f"idx == {c('u')}", 'colorExpr': f"idx == {c('u')} ? '{BLUE}' : ''"}),
            row('dist', -4.2, {'highlightExpr': f"idx == {c('v')}", 'colorExpr': f"arrayAt({c('improved')}, idx) == 1 ? '{BF_FIXED}' : ''"}),
            label('src', "'src = 0'", ['graph', '0'], KL('def cheapest_within_k('), step),
            label('k', f"'k = {BF_K}'", None, KL('def cheapest_within_k('), step),
            label('round', f"{c('r')} < 0 ? 'round: —' : concat('round ', {c('r')} + 1, ' of {BF_K}')", None, KL('for _ in range(k)'), step),
            label('u', f"{c('u')} < 0 ? 'u: —' : concat('u = ', {c('u')})", ['graph', c('u')], KL('for u, v, w in edges'), step),
            label('v', f"{c('v')} < 0 ? 'v: —' : concat('v = ', {c('v')})", ['graph', c('v')], KL('for u, v, w in edges'), step),
            label('w', f"{c('ei')} < 0 ? 'w: —' : concat('w = ', {c('w')})", None, KL('for u, v, w in edges'), step),
            label('last-u', f"{c('u')} < 0 ? 'last[u]: —' : concat('last[u] = ', arrayAt({c('lastText')}, {c('u')}))",
                  ['last', c('u')], KL('if last[u] + w < dist[v]'), step),
            {**label('dist-v', f"{c('v')} < 0 ? 'dist[v]: —' : concat('dist[v] = ', arrayAt({c('distText')}, {c('v')}))",
                     ['dist', c('v')], KL('if last[u] + w < dist[v]'), step), 'highlightExpr': f"{c('v')} >= 0"},
            {**label('check', c('checkText'), None, KL('if last[u] + w < dist[v]'), step), 'highlightExpr': f"not equalText({c('checkText')}, 'check: —')"},
            label('result', f"concat('result: ', {c('result')})", None, KL('return dist'), step),
        ]
    scene = run_scene(file, 'Negative edges (Bellman-Ford)', header, f"""**Signal:** shortest paths when weights can be **negative**; "at most k edges" or "k stops"; "detect a negative cycle" (arbitrage, impossible schedules).

Dijkstra trusts that the closest node in the heap is final. A negative edge breaks that: a node settled early can be beaten later by a detour through a negative edge. Bellman-Ford trusts nothing early. It simply **relaxes every edge, round after round**:

- **Round i** fixes one more edge of every shortest path: after round $i$, every shortest path that uses at most $i$ edges is found. It may find longer ones too: a distance lowered early in a round is used by the edges after it in the same round.
- A shortest path visits each node at most once, so it has at most **n − 1 edges**: n − 1 rounds are enough. A round that changes nothing means everything is final already, so the loop can stop early.
- **One more pass** checks the result: if an edge can still lower a distance, the path can keep improving by going round a **negative cycle**, and shortest distances do not exist.

Here the edges are listed in an unlucky order, so each round reaches only one more edge along the path 0 → 2 → 1 → 3 → 4 (weights 5, −2, 3, 2): dist[1] drops from 4 to **3** through the negative edge, and dist[4] from 13 to 9 to **8**, needing all 4 rounds. Green marks what a round lowered; the thick edges are each node's `prev`, the shortest-path tree.

Four steps:

1. **The unlucky order** above: all 4 rounds are needed. Even so, round 1 already sets dist[4] = 13 through 0 → 2 → 4, a **two-edge** path, because dist[2] had just been lowered: relaxing in place runs ahead of the guarantee.
2. **The same edges in path order:** round 1 finds every final distance, round 2 changes nothing, and the loop **stops early**. The order decides how fast, never whether the answer is right.
3. **A negative cycle:** adding 3 → 2 of weight −5 makes the cycle 2 → 1 → 3 → 2 sum to **−4**. Every round keeps lowering it, and the check pass returns `None`.
4. **At most k edges** (`cheapest_within_k`): running ahead is harmless for shortest paths but **wrong** when the number of edges is limited. With k = 1, relaxing in place would report node 4 at 13, which takes two edges. Each round must read a **copy** of the distances made before it, so a path grows by exactly one edge per round. "At most k stops" is k + 1 edges.

**Cost:** O(V · E): n − 1 rounds of E relaxations.

**Practice:** Cheapest Flights Within K Stops (step 4, with k + 1 rounds), Network Delay Time, detecting arbitrage.""",
        'Explain why relaxing every edge n − 1 times finds every shortest path even with negative edges, why the edge order changes only how fast, how the extra pass detects a negative cycle, and why "at most k edges" must relax from a copy of the previous round. Ask the learner to predict which distances the next round lowers.',
        'bellman_ford.py', BF_SOURCE, trace, elements('trace', 'bfNodes', 'bfEdges', BF_EDGES, file),
        sections=bellman_ford_sections(), annotations=bellman_ford_annotations(),
        data={'bfNodes': nodes(BF_EDGES), 'bfCycleNodes': nodes(BF_CYCLE_EDGES), 'bfEdges': elist(BF_EDGES), 'bfCycleEdges': elist(BF_CYCLE_EDGES),
              'bfLuckyEdges': elist(BF_LUCKY_EDGES)},
        first={'title': 'Relax every edge, round after round', 'description': 'n − 1 rounds over the edge list, then a check pass.'},
        more=[{'id': 'path-order', 'title': 'The same edges in path order', 'description': 'One round finds everything; a quiet second round stops the loop.',
               'table': 'bf_lucky', 'trace': ltrace, 'elements': elements('bf_lucky', 'bfNodes', 'bfLuckyEdges', BF_LUCKY_EDGES, file)},
              {'id': 'negative-cycle', 'title': 'A negative cycle', 'description': 'Add 3 → 2 (−5): the cycle 2 → 1 → 3 → 2 sums to −4.',
               'table': 'bf_cycle', 'trace': ctrace, 'elements': elements('bf_cycle', 'bfCycleNodes', 'bfCycleEdges', BF_CYCLE_EDGES, file)},
              {'id': 'within-k', 'title': 'At most k edges: relax from a copy', 'description': f'k = {BF_K}: each round reads the distances from before it.',
               'table': 'bf_k', 'trace': ktrace, 'elements': k_elements('bf_k', file)}])
    final = [x for x in trace[-1]['distText']]
    scene['proof'] = bellman_ford_proof(', '.join(final))
    return scene


# ── 15. Floyd-Warshall: every pair at once, by allowing one more stop at a time ──
FW_SOURCE = """def floyd_warshall(n, edges):
    dist = [[float('inf')] * n for _ in range(n)]
    nxt = [[-1] * n for _ in range(n)]  # nxt[i][j]: the node after i on the way to j
    for i in range(n):
        dist[i][i] = 0
        nxt[i][i] = i
    for u, v, w in edges:
        dist[u][v] = w
        nxt[u][v] = v
    for k in range(n):
        for i in range(n):
            for j in range(n):
                if dist[i][k] + dist[k][j] < dist[i][j]:
                    dist[i][j] = dist[i][k] + dist[k][j]
                    nxt[i][j] = nxt[i][k]  # set off as if going to k
    return dist, nxt

def path(nxt, u, v):
    if nxt[u][v] == -1:
        return []  # v cannot be reached from u
    route = [u]
    while u != v:
        u = nxt[u][v]
        route.append(u)
    return route"""
FW_FROM, FW_TO = 0, 3   # the pair whose path the second step rebuilds
FW_N = 4
# A directed cycle 0 → 1 → 2 → 3 → 0 (4, −2, 3, 2: total 7, so no negative cycle) and two chords; every k improves something.
FW_EDGES = [(0, 1, 4), (1, 2, -2), (2, 3, 3), (3, 0, 2), (0, 2, 6), (1, 3, 5)]
# 0, 1, 2 a triangle with 3 inside, so no two edges cross.
FW_POS = [(-6.6, -0.6), (-4.1, 3.9), (-1.6, -0.6), (-4.1, 1.0)]
FW_STOP = '#e5a65c'   # node k, the stop being allowed, and its row and column in dist


def floyd_warshall_trace():
    """Per frame: k (the stop now allowed, -1 before), i (the row, -1 outside) and j (the pair's end, -1 when the row is
    taken in one frame); d, the matrix flattened row by row (UNREACHED for ∞) and dText; improved, the cells lowered
    while this k was allowed (1/0); via and cur, the graph's edges (flattened u * n + v, 1/0) on the path through k
    and on the best path known from i to j; checkText.

    The checks that cannot change anything are not stepped one by one: a row whose i is k or cannot reach k is one
    frame, and the pair ending at k (j == k) is left out."""
    L = lambda t: line_of(FW_SOURCE, t)
    INF, n = float('inf'), FW_N
    d = [[INF] * n for _ in range(n)]
    nxt = [[None] * n for _ in range(n)]          # nxt[u][v]: the node after u on the best path known to v
    text = lambda x: '∞' if x == INF else str(x)
    term = lambda x: f'({x})' if x < 0 else str(x)   # a negative operand in a sum
    none = [0] * (n * n)
    def edges_on(u, v):
        on = [0] * (n * n)
        while u != v and d[u][v] != INF:
            on[u * n + nxt[u][v]] = 1
            u = nxt[u][v]
        return on
    st = {'k': -1, 'i': -1, 'j': -1, 'improved': list(none), 'via': list(none), 'cur': list(none), 'checkText': 'check: —'}
    trace, emit0 = recorder(st)
    def emit(line, message):
        flat = [x for row in d for x in row]
        emit0(line, message)
        trace[-1].update(d=[UNREACHED if x == INF else x for x in flat], dText=[text(x) for x in flat])
    emit(L('dist = [['), f'An {n} × {n} table: dist[i][j], the best known distance from i to j. Nothing is known yet: ∞.')
    for i in range(n):
        d[i][i], nxt[i][i] = 0, i
    emit(L('dist[i][i] = 0'), 'Each node is 0 away from itself: the diagonal.')
    for u, v, w in FW_EDGES:
        d[u][v], nxt[u][v] = w, v
    emit(L('dist[u][v] = w'), 'Each edge is a path with no stops in between: dist[u][v] = w. This is the table allowing no stops at all.')
    inner_i = line_of(FW_SOURCE, 'for i in range(n)', 'for k in range(n)')
    for k in range(n):
        st.update(k=k, i=-1, j=-1, improved=list(none), via=list(none), cur=list(none), checkText='check: —')
        allowed = ', '.join(str(x) for x in range(k + 1))
        emit(L('for k in range(n)'), f'Allow {k} as a stop. After this pass, dist[i][j] is the shortest path whose stops are all among '
             f'{{{allowed}}}. Row {k} and column {k} cannot change in this pass (going through {k} to reach {k} gains nothing), '
             f'so every check reads settled values.')
        for i in range(n):
            ik = d[i][k]
            st.update(i=i, j=-1, cur=list(none), via=edges_on(i, k))
            if i == k:
                st['checkText'] = f'row {k}: dist[{k}][{k}] + dist[{k}][j] = dist[{k}][j]'
                emit(inner_i, f'i = {k} is the stop itself: every check in row {k} is 0 + dist[{k}][j], which is dist[{k}][j]. Nothing changes.')
                continue
            if ik == INF:
                st['checkText'] = f'row {i}: dist[{i}][{k}] = ∞, skip'
                emit(inner_i, f'{i} cannot reach {k} yet (dist[{i}][{k}] = ∞), so no pair starting at {i} can go through {k}. Row {i} stays.')
                continue
            for j in range(n):
                if j == k:
                    continue
                kj, ij = d[k][j], d[i][j]
                st.update(j=j, cur=edges_on(i, j))
                if kj == INF:
                    st['via'] = edges_on(i, k)
                    st['checkText'] = f'{term(ik)} + ∞ = ∞: skip'
                    emit(L('if dist[i][k] + dist[k][j]'), f'{i} → {j} through {k}: {k} cannot reach {j} yet.')
                    continue
                via = ik + kj
                better = via < ij
                st['via'] = [x or y for x, y in zip(edges_on(i, k), edges_on(k, j))]
                st['checkText'] = f'{term(ik)} + {term(kj)} = {via} ' + ('<' if better else '≥') + f' {text(ij)}'
                emit(L('if dist[i][k] + dist[k][j]'), f'{i} → {j} through {k}: {term(ik)} + {term(kj)} = {via}, '
                     + (f'shorter than {text(ij)}.' if better else f'no shorter than {text(ij)}.'))
                if better:
                    d[i][j], nxt[i][j] = via, nxt[i][k]
                    st['improved'] = [1 if c == i * n + j else x for c, x in enumerate(st['improved'])]
                    st['cur'] = edges_on(i, j)
                    emit(L('dist[i][j] = dist[i][k]'), f'dist[{i}][{j}] = {via}' + ('.' if ij == INF else f', down from {ij}.')
                         + f' The best way from {i} to {j} now stops at {k}.')
                    emit(L('nxt[i][j] = nxt[i][k]'), f'nxt[{i}][{j}] = nxt[{i}][{k}] = {nxt[i][j]}: to go from {i} to {j}, set off as you would towards {k}. '
                         'One number per pair is enough to rebuild any path later.')
        lowered = sum(st['improved'])
        st.update(i=-1, j=-1, via=list(none), cur=list(none), checkText='check: —')
        emit(L('for k in range(n)'), f'Pass k = {k} done: {lowered} distance{"s" if lowered != 1 else ""} lowered by stopping at {k}.'
             if k < n - 1 else f'Pass k = {k} done: {lowered} lowered. Every node is now allowed as a stop.')
    st.update(k=-1, improved=list(none))
    emit(L('return dist'), 'Every pair\'s shortest distance, after n passes of n² checks: O(n³). A negative number on the diagonal would mean a negative cycle. '
         'nxt holds the first step of each of those paths: the next step walks it.')
    return trace, d, nxt


def fw_path_trace(d, nxt, a, b):
    """path(nxt, a, b). Per frame: u, v; route; hit (the nxt cell read, flattened; −1 none); walked (the graph's edges
    walked so far, flattened u * n + v, 1/0); nxtText (the table, flattened, · for −1); test."""
    n = FW_N
    L = lambda t: line_of(FW_SOURCE, t, 'def path(')
    st = {'u': a, 'v': b, 'route': [], 'hit': -1, 'walked': [0] * (n * n), 'test': '',
          'nxtText': ['·' if x is None else str(x) for row in nxt for x in row]}
    trace, emit = recorder(st)
    emit(L('def path('), f'dist[{a}][{b}] = {d[a][b]}, but which nodes does that path go through? The table nxt has the answer. '
         f'Before stepping: nxt[{a}][{b}] = {nxt[a][b]}. Follow the table yourself from there and predict the route.')
    st.update(hit=a * n + b, test=f'nxt[{a}][{b}] == -1 → False')
    emit(L('if nxt[u][v] == -1'), f'nxt[{a}][{b}] = {nxt[a][b]}, not −1: {b} can be reached from {a}.')
    u = a
    st.update(route=[u], hit=-1, test='')
    emit(L('route = [u]'), f'The route starts at {u}.')
    while True:
        st.update(u=u, hit=-1, test=f'u != v: {u} != {b} → {u != b}')
        if u == b:
            emit(L('while u != v'), f'u = {b} = v: arrived.')
            break
        emit(L('while u != v'), f'{u} is not {b} yet.')
        w = nxt[u][b]
        st.update(hit=u * n + b, test='')
        st['walked'] = [1 if k == u * n + w else x for k, x in enumerate(st['walked'])]
        emit(L('u = nxt[u][v]'), f'nxt[{u}][{b}] = {w}: from {u}, the best way to {b} begins with the edge {u} → {w}. The column stays at {b}; only the row moves.')
        u = w
        st.update(u=u, route=st['route'] + [u], hit=-1)
        emit(L('route.append(u)'), f'route = {st["route"]}.')
    st.update(hit=-1, test='')
    route = st['route']
    weights = {(x, y): w for x, y, w in FW_EDGES}
    parts = [weights[(route[k], route[k + 1])] for k in range(len(route) - 1)]
    emit(L('return route'), f'{" → ".join(map(str, route))}: {" + ".join(f"(−{-w})" if w < 0 else str(w) for w in parts)} = {sum(parts)}, which is dist[{a}][{b}]. '
         f'The direct-looking 0 → 2 → 3 costs 9. Each step is one table lookup, so a path of L nodes takes O(L).')
    return trace


def floyd_warshall_sections():
    S = lambda *a, **k: section(FW_SOURCE, *a, **k)
    return [
        S('f-init', 'Start from the edges alone', 'def floyd_warshall(', 'nxt[u][v] = v',
          hint='Fill an n by n table: 0 on the diagonal, each edge\'s weight where there is one, infinity elsewhere.'),
        S('f-passes', 'Allow one more stop per pass', 'for k in range(n)', 'nxt[i][j] = nxt[i][k]',
          hint='For each node k in turn, let every pair i, j go through k when that is shorter: dist[i][k] + dist[k][j].',
          prompt='Explain why k must be the outer loop, and what dist[i][j] means after the pass for k.'),
        S('f-return', 'Every pair\'s distance', 'return dist', None),
        S('p-walk', 'Rebuild a path: follow the next hops', 'def path(', 'return route',
          hint='If the table has no next hop for the pair, there is no path. Otherwise start at u and keep replacing u with the next hop towards v, recording each node, until u is v.'),
    ]


def floyd_warshall_annotations():
    """What floyd_warshall.py's names, key expressions and blocks mean, for hover."""
    S = FW_SOURCE
    return [
        kg(doc('floyd_warshall', 'Shortest distances between **every pair** of nodes. Returns the $n \\times n$ table `dist`. '
                                 'Negative edges are fine; a negative cycle shows up as a negative `dist[i][i]`.'),
           'dsa.floyd-warshall', 'dsa.all-pairs-shortest-paths', 'dsa.shortest-path'),
        doc('n', 'The number of nodes, $0$ to $n - 1$.'),
        doc('edges', 'Every directed edge as `(u, v, w)`: from `u` to `v` with weight `w`.'),
        kg(doc('dist', '`dist[i][j]`: the shortest known distance from `i` to `j`. After the pass for `k`, it is the shortest '
                       'path whose stops (the nodes between `i` and `j`) are all among $0 \\ldots k$.'),
           'dsa.floyd-warshall', 'dsa.adjacency-matrix'),
        doc('k', 'The node being allowed as a stop in this pass. It must be the **outer** loop: every pair is updated for '
                 'one `k` before the next is allowed.'),
        doc('i', 'Where the path starts.'),
        doc('j', 'Where the path ends.'),
        doc('u', 'The edge\'s tail.'),
        doc('v', 'The edge\'s head.'),
        doc('w', 'The edge\'s weight; negative weights are allowed.'),
        doc_expr(S, 'dist = [[', "[[float('inf')] * n for _ in range(n)]", 'A separate row per node, all $\\infty$. '
                 "`[[float('inf')] * n] * n` would repeat one row, so setting a cell would change its whole column."),
        doc_block(S, 'for i in range(n):', 'dist[i][i] = 0', 'A node is $0$ away from itself.'),
        doc_block(S, 'for u, v, w in edges:', 'dist[u][v] = w', 'Paths with **no stops**: just the direct edges. With '
                  'parallel edges, keep the smallest: `dist[u][v] = min(dist[u][v], w)`.'),
        kg(doc_expr(S, 'if dist[i][k] + dist[k][j]', 'dist[i][k] + dist[k][j] < dist[i][j]',
                    'Is going **through k** shorter? Both halves already use only stops below `k`, so this is the best path '
                    'that may also stop at `k`. With either half $\\infty$, it never is.'),
           'dsa.relaxation', 'dsa.floyd-warshall'),
        kg(doc_block(S, 'for k in range(n)', 'dist[i][j] = dist[i][k]',
                     'Dynamic programming over the stops: $d_k[i][j] = \\min(d_{k-1}[i][j],\\ d_{k-1}[i][k] + d_{k-1}[k][j])$. '
                     'One table is enough, because row `k` and column `k` do not change during the pass for `k`. '
                     '$n$ passes of $n^2$ checks: $O(n^3)$.'),
           'dsa.floyd-warshall', 'dsa.all-pairs-shortest-paths'),
        doc('nxt', '`nxt[i][j]`: the node that comes right after `i` on the shortest known path to `j`; `-1` when there is none. One number per pair, $O(n^2)$ space, is enough to rebuild every path.'),
        doc('path', 'Rebuilds the shortest path from `u` to `v` out of the next-hop table, as a list of nodes; `[]` when `v` cannot be reached. $O(\\text{length})$.'),
        doc('route', 'The nodes of the path, in order.'),
        doc_expr(S, 'nxt[u][v] = v', 'nxt[u][v] = v', 'Along an edge the next node is its other end.'),
        doc_expr(S, 'nxt[i][j] = nxt[i][k]', 'nxt[i][j] = nxt[i][k]', 'The new best path is `i → … → k → … → j`, so its first step is the first step towards `k`. Storing `k` itself (the stop) also works, but then rebuilding needs recursion on both halves.'),
        doc_expr(S, 'u = nxt[u][v]', 'nxt[u][v]', 'The column stays at `v`: every node on a shortest path to `v` knows its own next step towards `v`.'),
    ]


def floyd_warshall_proof():
    return {
        'id': 'floyd-warshall-stops', 'title': 'Why allowing one stop at a time finds every shortest path',
        'technique': 'induction',
        'techniqueHint': 'Induct on k: after the pass for k, each entry is the shortest path whose stops all lie in {0, …, k}.',
        'goal': r"After the pass for $k$, $\mathrm{dist}[i][j] = d_k(i, j)$, the shortest path from $i$ to $j$ whose intermediate nodes are all in $\{0, \ldots, k\}$; after $k = n - 1$ that is the shortest path.",
        'sceneStep': 0,
        'prompt': 'Walk through the induction on k (base case, the split at k, the conclusion after the last pass), why one table is enough, why k must be the outer loop, and how a negative diagonal entry reveals a negative cycle. Tie it to the scene: dist[1][0] = 3 is set in pass 3 from dist[1][3] = 1, which pass 2 lowered, so each pass builds on the one before.',
        'steps': [
            {'id': 'f-def', 'type': 'definition', 'label': 'Shortest path with stops below a bound',
             'math': r"d_k(i, j) = \min \{\, w(P) : P \text{ a path } i \to j \text{ with every intermediate node in } \{0, \ldots, k\} \,\}",
             'justification': 'An intermediate node (a stop) is any node of the path other than its two ends.'},
            {'id': 'f-base', 'type': 'step', 'label': 'Base case: no stops allowed',
             'math': r"d_{-1}(i, j) = \begin{cases} 0 & i = j \\ w(i, j) & \text{an edge } i \to j \\ \infty & \text{otherwise} \end{cases}",
             'justification': 'With no stops, a path is a single edge or stays where it is. That is exactly the table the code builds before the first pass.'},
            {'id': 'f-split', 'type': 'step', 'label': 'A best path either avoids k or stops at k once',
             'math': r"d_k(i, j) = \min\bigl(d_{k-1}(i, j),\ \htmlClass{hl-ik}{d_{k-1}(i, k)} + \htmlClass{hl-kj}{d_{k-1}(k, j)}\bigr)",
             'highlights': {'ik': {'color': 'blue', 'label': 'from $i$ to $k$, stops below $k$'},
                            'kj': {'color': 'orange', 'label': 'from $k$ to $j$, stops below $k$'}},
             'justification': 'Inductive step. If the best path does not stop at $k$, it is counted in $d_{k-1}(i, j)$. If it does, it stops at $k$ once (with no negative cycle, a loop back to $k$ never helps), and the parts before and after $k$ only stop at nodes below $k$: the best such parts are $d_{k-1}(i, k)$ and $d_{k-1}(k, j)$.',
             'explanation': 'This is the `if` in the code: `dist[i][k] + dist[k][j] < dist[i][j]`. In the scene the two cells it reads are highlighted, and the path through $k$ is drawn orange on the graph.'},
            {'id': 'f-one-table', 'type': 'step', 'label': 'One table is enough',
             'math': r"d_k(i, k) = d_{k-1}(i, k), \quad d_k(k, j) = d_{k-1}(k, j)",
             'justification': 'The recurrence reads the table from before the pass, but the code updates one table in place. That is safe: with no negative cycle $\\mathrm{dist}[k][k] = 0$, so stopping at $k$ on the way to $k$ (or from it) gains nothing. Row $k$ and column $k$ do not change during the pass for $k$, and those are the only cells the pass reads.'},
            {'id': 'f-order', 'type': 'remark', 'label': 'Why k is the outer loop',
             'math': r"\text{for } k:\ \text{for } i:\ \text{for } j",
             'justification': 'The recurrence needs every $d_{k-1}$ entry before any $d_k$ entry. With $k$ inside, `dist[i][j]` would be final before the paths through later stops were known.',
             'explanation': 'In the scene, pass 3 sets dist[1][0] = 3 from dist[1][3] = 1, a value pass 2 had lowered: each pass builds on the one before.'},
            {'id': 'f-all', 'type': 'conclusion', 'label': 'After the last pass, every stop is allowed',
             'math': r"\mathrm{dist}[i][j] = d_{n-1}(i, j) = \delta(i, j)",
             'justification': 'After the pass for $k = n - 1$ any node may be a stop, so the restriction is gone: every entry is a shortest distance, for all pairs at once.'},
            {'id': 'f-negative', 'type': 'remark', 'label': 'A negative diagonal entry means a negative cycle',
             'math': r"\mathrm{dist}[i][i] < 0 \iff i \text{ lies on a negative cycle}",
             'justification': 'The diagonal starts at 0, and it only drops when a path from $i$ back to $i$ costs less than nothing. The steps above assumed no such cycle; checking the diagonal after the passes tells you whether the table can be trusted.'},
            {'id': 'f-cost', 'type': 'step', 'label': 'Cost',
             'math': r"O(n^3) \text{ time}, \quad O(n^2) \text{ space}",
             'justification': '$n$ passes of $n^2$ checks. Good for small dense graphs; with non-negative weights and a sparse graph, Dijkstra from every node costs $O(n \\cdot m \\log n)$ for $m$ edges instead.'},
        ],
    }


def floyd_warshall_scene(header):
    L = lambda t: line_of(FW_SOURCE, t)
    n = FW_N
    trace, final_d, final_nxt = floyd_warshall_trace()
    c = tr
    out = [[(b, w) for a, b, w in FW_EDGES if a == i] for i in range(n)]
    weights = [[next((w for a, b, w in FW_EDGES if (a, b) == (i, j)), 0) for j in range(n)] for i in range(n)]
    nodes = [{'x': x, 'y': y, 'adj': [b for b, _ in out[i]], 'w': weights[i]} for i, (x, y) in enumerate(FW_POS)]
    node = lambda col: f"dataTable('fwNodes', idx, '{col}')"
    cell = f'row * {n} + col'
    active = f"{c('j')} >= 0"
    # 0 not yet reached, 1 known, 2 row or column k (settled in this pass), 3 the two cells the check reads,
    # 4 lowered in this pass, 5 the pair in hand.
    shade = (f"({active} and row == {c('i')} and col == {c('j')}) ? 5 : "
             f"((({c('i')} >= 0 and row == {c('i')} and col == {c('k')}) or ({active} and row == {c('k')} and col == {c('j')})) ? 3 : "
             f"(arrayAt({c('improved')}, {cell}) == 1 ? 4 : "
             f"(({c('k')} >= 0 and (row == {c('k')} or col == {c('k')})) ? 2 : "
             f"(arrayAt({c('d')}, {cell}) >= {UNREACHED} ? 0 : 1))))")
    edge = 'idx * %d + to' % n
    on_via, on_cur = f"arrayAt({c('via')}, {edge}) == 1", f"arrayAt({c('cur')}, {edge}) == 1"
    FW_J = '#6ea8e0'   # node j, so the two ends of the pair can be told apart
    fill = (f"idx == {c('i')} ? '{GOLD}' : (idx == {c('j')} ? '{FW_J}' : (idx == {c('k')} ? '{FW_STOP}' : ''))")
    elements = [
        # The graph: of the pair in hand, i is gold and j blue; the stop being allowed is orange (as in the matrix). The edges of the
        # path being tested, i → k → j, are orange; those of the best path known from i to j, gold.
        {'id': 'graph', 'type': 'graph', 'label': 'graph', 'lengthExpr': str(n), 'valueExpr': 'idx',
         'nodeShape': 'rect', 'nodeWidth': 0.9, 'nodeHeight': 0.9, 'nodeCornerRadius': 0.45, 'valueLabel': 'inside', 'showIndices': False,
         'positionExpr': [node('x'), node('y'), '0'], 'colorExpr': fill,
         'connectTo': {'indexExpr': node('adj'), 'pinned': True, 'arrow': True, 'color': '#7f93aa',
                       'bendExpr': '0',
                       'colorExpr': f"{on_via} ? '{FW_STOP}' : ({on_cur} ? '{GOLD}' : '')",
                       'highlightExpr': f"{on_via} or {on_cur}", 'widthExpr': f"({on_via} or {on_cur}) ? 2.6 : 1.2",
                       'labelExpr': f"concat(arrayAt({node('w')}, to))"}},
        {'id': 'dist', 'type': 'tensor', 'label': 'dist', 'codeSymbol': 'dist', 'shape': [n, n], 'origin': [2.4, 1.8, 0], 'cellSize': 1.25,
         'shader': {'ignorePlaneOpacity': True},
         'valueExpr': shade, 'textExpr': f"arrayAt({c('dText')}, {cell})",
         'colorMap': {'stops': [{'t': 0, 'color': '#2a3644'}, {'t': 0.2, 'color': '#3d4b5c'}, {'t': 0.4, 'color': '#6f5a41'},
                                {'t': 0.6, 'color': FW_STOP}, {'t': 0.8, 'color': BF_FIXED}, {'t': 1, 'color': GOLD}]}, 'colorDomain': [0, 5],
         'axes': [{'labels': [str(i) for i in range(n)], 'title': 'i (from)'}, {'labels': [str(i) for i in range(n)], 'title': 'j (to)'}]},
        label('k', f"{c('k')} < 0 ? 'k: —' : ({c('k')} == 0 ? 'k = 0  (stops allowed: 0)' : concat('k = ', {c('k')}, '  (stops allowed: 0 … ', {c('k')}, ')'))", ['graph', c('k')], L('for k in range(n)'), 'floyd-warshall'),
        label('i', f"{c('i')} < 0 ? 'i: —' : concat('i = ', {c('i')})", ['graph', c('i')], line_of(FW_SOURCE, 'for i in range(n)', 'for k in range(n)'), 'floyd-warshall'),
        label('j', f"{c('j')} < 0 ? 'j: —' : concat('j = ', {c('j')})", ['graph', c('j')], L('for j in range(n)'), 'floyd-warshall'),
        # The three cells the check reads, as the code names them, each wired to its cell in the matrix.
        *[{**label(f'dist-{a}{b}', f"{c('j')} < 0 ? 'dist[{a}][{b}]: —' : concat('dist[{a}][{b}] = dist[', {c(a)}, '][', {c(b)}, '] = ', "
                                 f"arrayAt({c('dText')}, {c(a)} * {n} + {c(b)}))",
                 ['dist', f"{c('j')} < 0 ? -1 : {c(a)} * {n} + {c(b)}"], L('if dist[i][k] + dist[k][j]'), 'floyd-warshall'),
           'highlightExpr': f"{c('j')} >= 0" + (f" and {c('line')} == {L('dist[i][j] = dist[i][k]')}" if (a, b) == ('i', 'j') else '')}
          for a, b in (('i', 'k'), ('k', 'j'), ('i', 'j'))],
        {**label('check', c('checkText'), None, L('if dist[i][k] + dist[k][j]'), 'floyd-warshall'),
         'highlightExpr': f"not equalText({c('checkText')}, 'check: —')"},
    ]
    # The path step: the next-hop table, the cell being read, and the edges walked so far.
    ptrace = fw_path_trace(final_d, final_nxt, FW_FROM, FW_TO)
    pc = lambda col: f"dataTable('fw_path', frame, '{col}')"
    LP = lambda t: line_of(FW_SOURCE, t, 'def path(')
    walked = f"arrayAt({pc('walked')}, {edge}) == 1"
    path_elements = [
        {'id': 'graph', 'type': 'graph', 'label': 'graph', 'lengthExpr': str(n), 'valueExpr': 'idx',
         'nodeShape': 'rect', 'nodeWidth': 0.9, 'nodeHeight': 0.9, 'nodeCornerRadius': 0.45, 'valueLabel': 'inside', 'showIndices': False,
         'positionExpr': [node('x'), node('y'), '0'],
         'colorExpr': f"idx == {pc('u')} ? '{GOLD}' : (idx == {pc('v')} ? '{FW_J}' : (keyIndex({pc('route')}, idx) >= 0 ? '{BF_FIXED}' : ''))",
         'connectTo': {'indexExpr': node('adj'), 'pinned': True, 'arrow': True, 'color': '#7f93aa', 'bendExpr': '0',
                       'colorExpr': f"{walked} ? '{GOLD}' : ''", 'highlightExpr': walked, 'widthExpr': f"{walked} ? 3 : 1.2",
                       'labelExpr': f"concat(arrayAt({node('w')}, to))"}},
        {'id': 'nxt', 'type': 'tensor', 'label': 'nxt (next hop)', 'codeSymbol': 'nxt', 'shape': [n, n], 'origin': [2.4, 1.8, 0], 'cellSize': 1.25,
         'shader': {'ignorePlaneOpacity': True},
         'valueExpr': f"{cell} == {pc('hit')} ? 3 : (col == {pc('v')} ? 2 : (equalText(arrayAt({pc('nxtText')}, {cell}), '·') ? 0 : 1))",
         'textExpr': f"arrayAt({pc('nxtText')}, {cell})",
         'colorMap': {'stops': [{'t': 0, 'color': '#2a3644'}, {'t': 0.34, 'color': '#3d4b5c'}, {'t': 0.67, 'color': '#35607f'}, {'t': 1, 'color': GOLD}]},
         'colorDomain': [0, 3],
         'axes': [{'labels': [str(i) for i in range(n)], 'title': 'i (from)'}, {'labels': [str(i) for i in range(n)], 'title': 'j (to)'}]},
        {'id': 'route', 'type': 'array', 'label': 'route', 'codeSymbol': 'route', 'labelSide': 'left', 'origin': [-4.4, -2.6, 0], 'cellSize': 1.15,
         'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane', 'color': BF_FIXED,
         'lengthExpr': f"arrayCount({pc('route')})", 'valueExpr': f"arrayAt({pc('route')}, idx)",
         'highlightExpr': f"idx == arrayCount({pc('route')}) - 1 and {pc('line')} == {LP('route.append(u)')}"},
        label('u', f"concat('u = ', {pc('u')})", ['graph', pc('u')], LP('def path('), 'floyd-warshall'),
        label('v', f"concat('v = ', {pc('v')})", ['graph', pc('v')], LP('def path('), 'floyd-warshall'),
        {**label('nxt-uv', f"concat('nxt[u][v] = nxt[', {pc('u')}, '][', {pc('v')}, '] = ', arrayAt({pc('nxtText')}, {pc('u')} * {n} + {pc('v')}))",
                 ['nxt', pc('hit')], LP('u = nxt[u][v]'), 'floyd-warshall'), 'highlightExpr': f"{pc('hit')} >= 0"},
        {**label('test', f"equalText({pc('test')}, '') ? '—' : {pc('test')}", None, LP('while u != v'), 'floyd-warshall'),
         'highlightExpr': f"not equalText({pc('test')}, '')"},
    ]
    scene = run_scene('floyd-warshall', 'Every pair at once (Floyd-Warshall)', header, f"""**Signal:** shortest distances between **every pair** of nodes on a **small** graph (n up to a few hundred): "the city with the fewest neighbours within a distance", "can course a reach course b?" for many queries, transitive closure.

Bellman-Ford and Dijkstra answer "from one source". Floyd-Warshall fills a whole table, `dist[i][j]` for every pair, by **dynamic programming over the stops**:

- Start from paths with **no stops**: the edges themselves, 0 on the diagonal, ∞ elsewhere.
- Then allow node **k = 0** as a stop, then 1, and so on. Allowing k, a pair can only improve by going **i → k → j**, so each cell checks `dist[i][k] + dist[k][j]`, both of which use only earlier stops.
- After the pass for k = n − 1, every node is allowed and the table is final.

**k must be the outer loop.** Each pass needs the whole table from the previous one; with k inside, a cell is settled before the paths through later stops exist. One table is enough because row k and column k do not change during pass k.

In the matrix, the **gold** cell is the pair in hand; in the graph its start i is **gold** and its end j **blue**. The dim **orange** row and column are k's (node k is orange): they do not change in this pass, and the two **bright orange** cells in them are the halves the check reads. **Green** cells are the ones lowered in this pass. In the graph, the **orange** edges are the path being tested, i → k → j, and the **gold** edges the best path known from i to j.

Checks that cannot change anything are taken a row at a time: the row of k itself, and any row whose node cannot reach k yet.

Watch dist[1][0]: only node 3 has an edge into 0, so the cell stays ∞ until k = 3. It is then set to **3**, not to 7 (1 → 3 → 0 by the direct edges), because pass 2 had already lowered dist[1][3] to 1 through node 2: each pass builds on the one before. The edge 1 → 2 weighs **−2**: negative edges are fine. A negative cycle would show up as a negative number on the diagonal.

**Which path, not only how long** (second step, `path`). The table of distances says 0 reaches 3 at cost 5, not how. A second table fixes that: `nxt[i][j]` is the node right after i on the best way to j. An edge sets it to its own end; when going through k improves a pair, the pair takes k's first step, `nxt[i][j] = nxt[i][k]`. Rebuilding a path is then a walk: from u, go to `nxt[u][v]`, and repeat until v. The step opens with the first lookup only: **predict the route before stepping.**

**Cost:** O(n³) time, O(n²) space: n passes of n² checks.

**Practice:** Find the City With the Smallest Number of Neighbors at a Threshold Distance, Course Schedule IV (with `or` / `and` in place of `min` / `+`: transitive closure).""",
        'Explain how Floyd-Warshall builds all-pairs distances by allowing one more stop per pass, why k is the outer loop, and why one table is enough. Ask the learner to predict which cells the next k lowers. In the path step, explain the next-hop table: why nxt[i][j] takes nxt[i][k] when k improves the pair, and how following it rebuilds a path one lookup at a time. Ask the learner to read the route from 0 to 3 off the table before stepping.',
        'floyd_warshall.py', FW_SOURCE, trace, elements,
        sections=floyd_warshall_sections(), annotations=floyd_warshall_annotations(),
        data={'fwNodes': nodes},
        first={'title': 'Allow one more stop per pass', 'description': 'Start from the edges, then let each node in turn be a stop.'},
        # The code's dist: the flattened d column as rows, with UNREACHED read as float('inf').
        names={'dist': '[' + ', '.join('[' + ', '.join(
            f"(arrayAt({tr('d')}, {r * FW_N + c}) >= {UNREACHED} ? Infinity : arrayAt({tr('d')}, {r * FW_N + c}))" for c in range(FW_N)) + ']'
            for r in range(FW_N)) + ']'},
        more=[{'id': 'path', 'title': 'Which path? Follow the next hops', 'description': 'Rebuild the path from 0 to 3 out of one table.',
               'table': 'fw_path', 'trace': ptrace, 'elements': path_elements,
               # path() only reads the finished table: the code's nxt, with -1 for no path.
               'names': {'nxt': str([[-1 if x is None else x for x in row] for row in final_nxt])}}])
    scene['proof'] = floyd_warshall_proof()
    return scene


# ── Bridges: one DFS with discovery times and low-links, on two triangles joined by an edge, with a tail ──
BR_SOURCE = """def find_bridges(n, adj):
    disc = [-1] * n  # when DFS first reached each node
    low = [-1] * n  # the earliest time its subtree can reach
    bridges = []
    timer = 0

    def dfs(u, parent):
        nonlocal timer
        disc[u] = low[u] = timer
        timer += 1
        for v in adj[u]:
            if v == parent:
                continue  # the edge we came in by
            if disc[v] != -1:
                low[u] = min(low[u], disc[v])  # a back edge: a way up
            else:
                dfs(v, u)
                low[u] = min(low[u], low[v])  # what v's subtree reaches, u reaches
                if low[v] > disc[u]:
                    bridges.append((u, v))  # nothing below v climbs to u or above

    for s in range(n):
        if disc[s] == -1:
            dfs(s, -1)
    return bridges"""
# Two triangles (0 1 2 and 3 4 5) joined by the edge 1 – 3, and a tail 5 – 6: the joining edge and the tail are the bridges.
BR_N, BR_EDGES = 7, [(0, 1), (1, 2), (2, 0), (1, 3), (3, 4), (4, 5), (5, 3), (5, 6)]
# The graph sits above the rows (the view shows more height than the grid's ±5), leaving the right for the DFS tree.
BR_POS = [(-5.8, 6.5), (-4.0, 5.4), (-5.8, 4.3), (-2.0, 5.4), (-0.2, 6.5), (-0.2, 4.3), (1.6, 4.3)]
BR_RED = '#e06c75'
BR_PURPLE, BR_SUBTREE = '#c58af9', '#a8904a'   # a back edge and the cycle it closes; the running node's subtree


def bridges_trace(n, edges):
    """Recursive DFS. Per frame: u, v (vi its place in adj[u]), parent (of the running call); disc and low (−1 unset);
    timer; stack and calls (the waiting calls and their call sites); kids0 … (tree edges) and br0 … (bridges found,
    parent → child); bridges (as text); done (0/1 per node); test (the comparison just made, as text); adjU.

    The DFS tree view reads the same frames. Its nodes are numbered by discovery (order: the node at each place), so
    it grows as nodes are reached: tk0 … (tree edges), tb0 … (back edges, from the lower end up to the ancestor) and
    tbr0 … (bridges), all between places; sub (the places in the running node's subtree, itself included); and, while
    a back edge is looked at, the cycle it closes: cyc (places) and cycN (nodes) on the tree path between its ends,
    cycA and cycD (the places of the ancestor and the descendant; −1 otherwise).

    Returns the trace, the adjacency list, and each node's (parent, children) in the finished DFS forest."""
    adj = adjacency(n, edges)
    L = lambda t: line_of(BR_SOURCE, t)
    st = {'u': -1, 'v': -1, 'vi': -1, 'parent': -1, 'disc': [-1] * n, 'low': [-1] * n, 'timer': 0, 'stack': [], 'calls': [],
          **{f'kids{i}': [] for i in range(n)}, **{f'br{i}': [] for i in range(n)}, 'bridges': [], 'done': [0] * n,
          'test': '', 'adjU': [], 'lowHit': -1, 's': -1,
          'order': [], **{f'tk{i}': [] for i in range(n)}, **{f'tb{i}': [] for i in range(n)}, **{f'tbr{i}': [] for i in range(n)},
          'sub': [], 'cyc': [], 'cycN': [], 'cycA': -1, 'cycD': -1}
    trace, record = recorder(st)
    par = [-1] * n
    kids = [[] for _ in range(n)]
    pos = {}   # node → its place in the DFS tree view (its discovery number)

    def below(u):
        return [u] + [x for k in kids[u] for x in below(k)]

    def emit(line, message):
        # The running node's subtree so far, as places in the tree view.
        st['sub'] = sorted(pos[x] for x in below(st['u']) if x in pos) if st['u'] >= 0 else []
        record(line, message)

    def cycle(u, v):
        """Mark the cycle the back edge u – v closes: the tree path between its ends."""
        low_end, top = (u, v) if st['disc'][u] > st['disc'][v] else (v, u)
        path = [low_end]
        while path[-1] != top:
            path.append(par[path[-1]])
        st.update(cyc=sorted(pos[x] for x in path), cycN=sorted(path), cycA=pos[top], cycD=pos[low_end])
        return low_end, top

    clear = lambda: st.update(cyc=[], cycN=[], cycA=-1, cycD=-1)
    emit(L('def find_bridges(n, adj)'), f'This works on an **undirected** graph: every edge is stored in both lists (1 is in adj[0] and 0 is in adj[1]) and can be crossed either way. adj = {adj}.')
    emit(L('disc = [-1] * n'), 'disc[u] will hold the time DFS first reaches u; −1 means not reached.')
    emit(L('low = [-1] * n'), 'low[u] will hold the earliest discovery time reachable from u\'s subtree, going down tree edges and then up at most one back edge.')
    emit(L('bridges = []'), 'An edge is a bridge when removing it disconnects the graph. The list starts empty.')
    emit(L('timer = 0'), 'timer counts discoveries: the next node reached gets time 0.')
    setl = lambda arr, i, x: [x if k == i else y for k, y in enumerate(st[arr])]

    def dfs(u, parent, site):
        st['stack'] = st['stack'] + [u]; st['calls'] = st['calls'] + [site]
        st.update(u=u, v=-1, vi=-1, parent=parent, test='', adjU=adj[u], lowHit=u)
        st['disc'] = setl('disc', u, st['timer']); st['low'] = setl('low', u, st['timer'])
        pos[u] = len(st['order']); st['order'] = st['order'] + [u]
        if parent >= 0:
            st[f'tk{pos[parent]}'] = st[f'tk{pos[parent]}'] + [pos[u]]
        emit(L('disc[u] = low[u] = timer'), f'Reach {u} at time {st["timer"]}: disc[{u}] = low[{u}] = {st["timer"]}. So far the earliest node {u} can reach is itself.'
             + (f' In the DFS tree, {u} hangs below its parent {parent}.' if parent >= 0 else f' {u} is the root of the DFS tree on the right.'))
        st['timer'] += 1; st['lowHit'] = -1
        emit(L('timer += 1'), f'timer = {st["timer"]} for the next discovery.')
        for vi, v in enumerate(adj[u]):
            st.update(u=u, v=v, vi=vi, parent=parent, test='', adjU=adj[u], lowHit=-1)
            emit(L('for v in adj[u]'), f'Neighbour {vi + 1} of {len(adj[u])} of {u}: {v}.')
            if v == parent:
                st['test'] = f'v == parent: {v} == {parent} → True'
                emit(L('if v == parent'), f'{v} is the node {u} was reached from. Going back along that same edge is not a second way up, so it does not count.')
                emit(L('continue'), f'Skip {v}.')
                continue
            st['test'] = f'v == parent: {v} == {parent} → False'
            emit(L('if v == parent'), f'{v} is not where {u} came from.')
            if st['disc'][v] != -1:
                st['test'] = f'disc[{v}] != -1 → True'
                low_end, top = cycle(u, v)
                first = pos[top] not in st[f'tb{pos[low_end]}']
                if first:
                    st[f'tb{pos[low_end]}'] = st[f'tb{pos[low_end]}'] + [pos[top]]
                emit(L('if disc[v] != -1'), f'{v} was already reached, at time {st["disc"][v]}: the edge {u} – {v} is a **back edge**, a second way to reach {v}.'
                     + (f' The tree draws it dashed, from {low_end} up to its ancestor {top}: with the tree path between them it closes a cycle.' if first
                        else f' It is the dashed edge the tree already shows, met again from its upper end.'))
                old = st['low'][u]; new = min(old, st['disc'][v])
                st['low'] = setl('low', u, new); st['lowHit'] = u
                st['test'] = f'min({old}, {st["disc"][v]}) = {new}'
                emit(L('low[u] = min(low[u], disc[v])'), f'low[{u}] = min({old}, disc[{v}] = {st["disc"][v]}) = {new}.'
                     + (f' From {u} there is a way up to time {new}, around a cycle.' if new < old else f' No improvement: {u} already reaches time {old}.'))
                st['lowHit'] = -1; clear()
                continue
            st['test'] = f'disc[{v}] != -1 → False'
            emit(L('if disc[v] != -1'), f'{v} has not been reached: {u} – {v} becomes a **tree edge**.')
            par[v] = u; kids[u].append(v)
            st[f'kids{u}'] = st[f'kids{u}'] + [v]
            emit(L('dfs(v, u)'), f'Call dfs({v}, {u}): explore everything below {v}, then come back to judge the edge {u} – {v}.')
            dfs(v, u, L('dfs(v, u)'))
            st.update(u=u, v=v, vi=vi, parent=parent, test='', adjU=adj[u], lowHit=-1)
            emit(L('dfs(v, u)'), f'dfs({v}) has returned to dfs({u}) with low[{v}] = {st["low"][v]}: the earliest time anything at or below {v} reaches.')
            old = st['low'][u]; new = min(old, st['low'][v])
            st['low'] = setl('low', u, new); st['lowHit'] = u
            st['test'] = f'min({old}, {st["low"][v]}) = {new}'
            emit(L('low[u] = min(low[u], low[v])'), f'low[{u}] = min({old}, low[{v}] = {st["low"][v]}) = {new}. Whatever {v}\'s subtree reaches, {u} reaches through it.')
            st['lowHit'] = -1
            is_bridge = st['low'][v] > st['disc'][u]
            st['test'] = f'low[{v}] > disc[{u}]: {st["low"][v]} > {st["disc"][u]} → {is_bridge}'
            emit(L('if low[v] > disc[u]'), (f'low[{v}] = {st["low"][v]} is later than disc[{u}] = {st["disc"][u]}: nothing at or below {v} climbs back to {u} or above. '
                                             f'The edge {u} – {v} is the only link.') if is_bridge else
                 (f'low[{v}] = {st["low"][v]} is not later than disc[{u}] = {st["disc"][u]}: something below {v} climbs back to {u} or above by another route. '
                  f'Cut {u} – {v} and that route still connects them: not a bridge.'))
            if is_bridge:
                st['bridges'] = st['bridges'] + [f'{u} – {v}']; st[f'br{u}'] = st[f'br{u}'] + [v]
                st[f'tbr{pos[u]}'] = st[f'tbr{pos[u]}'] + [pos[v]]
                emit(L('bridges.append((u, v))'), f'{u} – {v} is a bridge. bridges = [{", ".join(st["bridges"])}].')
        st['done'] = setl('done', u, 1)
        st['stack'] = st['stack'][:-1]; st['calls'] = st['calls'][:-1]

    for s0 in range(n):
        st.update(s=s0, u=-1, v=-1, vi=-1, parent=-1, test='', adjU=[], lowHit=-1)
        if st['disc'][s0] != -1:
            if s0 == 1:
                emit(L('if disc[s] == -1'), f'{s0} was reached by the search from 0, and so was every other node here: one search covers a connected graph. The loop is for graphs in pieces.')
            continue
        emit(L('if disc[s] == -1'), f'{s0} has not been reached: start a search from it.')
        emit(L('dfs(s, -1)'), f'Call dfs({s0}, −1): the start has no parent.')
        dfs(s0, -1, L('dfs(s, -1)'))
    # The same numbers give the articulation points: a non-root u with a child v where low[v] >= disc[u]; a root with two children.
    low, disc = st['low'], st['disc']
    cut = sorted(u for u in range(n) if (par[u] == -1 and len(kids[u]) > 1) or (par[u] != -1 and any(low[v] >= disc[u] for v in kids[u])))
    st.update(u=-1, v=-1, vi=-1, parent=-1, test='', adjU=[], lowHit=-1)
    emit(L('return bridges'), f'{len(st["bridges"])} bridges: {", ".join(st["bridges"])}. Every other edge lies on a triangle. '
         f'The same disc and low give the **articulation points** (nodes whose removal disconnects the graph): {", ".join(map(str, cut))}. Here each is an end of a bridge; the joint of two cycles is one too, with no bridge at all.')
    return trace, adj, (par, kids)


def forest_layout(par, kids, x0, y0, dx, dy):
    """Where each node of a DFS forest is drawn: a leaf takes the next column, a parent sits over the middle of its
    children, and each level is one row lower. Roots (and their trees) follow each other left to right."""
    at, column = {}, [0]
    def place(u, depth):
        for k in kids[u]:
            place(k, depth + 1)
        if kids[u]:
            x = sum(at[k][0] for k in kids[u]) / len(kids[u])
        else:
            x = x0 + column[0] * dx; column[0] += 1
        at[u] = (round(x, 3), round(y0 - depth * dy, 3))
    for u in range(len(par)):
        if par[u] == -1:
            place(u, 0)
    return [at[u] for u in range(len(par))]


def bridges_annotations():
    S = BR_SOURCE
    return [
        kg(doc('find_bridges', 'Returns every **bridge**: an edge whose removal disconnects the graph. One DFS, $O(V + E)$. This is Tarjan\'s bridge-finding algorithm.'),
           'dsa.bridge', 'dsa.dfs', 'dsa.low-link'),
        doc('n', 'How many nodes the graph has, numbered `0` to `n - 1`.'),
        doc('adj', 'The adjacency list of an **undirected** graph: `adj[u]` holds the neighbours of `u`.'),
        doc('disc', '`disc[u]` is the **discovery time** of `u`: the value of `timer` when DFS first reached it. `-1` means not reached, so it doubles as the visited mark.'),
        kg(doc('low', '`low[u]` is the **low-link** of `u`: the earliest discovery time reachable from `u` by going down tree edges and then along at most one back edge.'),
           'dsa.low-link', 'dsa.dfs'),
        doc('bridges', 'The bridges found, each as `(u, v)` with `u` the end nearer the start of the search.'),
        doc('timer', 'Counts discoveries. It only grows, so an earlier time means a node higher on the current path or in a finished part.'),
        doc('dfs', 'Explores everything below `u`, and sets `low[u]`. `parent` is the node `u` was reached from.'),
        doc('u', 'The node this call is exploring.'),
        doc('v', 'A neighbour of `u`, tried in the order `adj[u]` lists them.'),
        doc('parent', 'The node this call was made from; `-1` for the start of a search.'),
        doc('s', 'Each node in turn, as a possible start: a graph in several pieces needs one search per piece.'),
        doc_expr(S, 'nonlocal timer', 'nonlocal timer', '`timer` is assigned inside the nested function, so Python needs to be told it is the outer variable. The lists are only mutated, so they need no declaration.'),
        doc_expr(S, 'disc[u] = low[u] = timer', 'disc[u] = low[u] = timer', 'On arrival the earliest node `u` can reach is itself. `low[u]` can only go down from here.'),
        doc_expr(S, 'if v == parent', 'v == parent', 'The edge back to the parent is the tree edge itself, not a second route. With **parallel edges** this test is wrong: two edges between the same pair are two routes. Then skip by edge id, not by parent node.'),
        doc_expr(S, 'if disc[v] != -1', 'disc[v] != -1', 'In an undirected DFS a visited neighbour that is not the parent is always an **ancestor** on the current path, or a descendant already finished: there are no cross edges.'),
        kg(doc_expr(S, 'low[u] = min(low[u], disc[v])', 'min(low[u], disc[v])', 'A back edge: `u` can reach `v` directly. It uses `disc[v]`, not `low[v]`: one back edge, not a chain of them. (For bridges either gives the right answer; for articulation points only `disc[v]` does.)'),
           'dsa.low-link', 'dsa.bridge'),
        doc_expr(S, 'low[u] = min(low[u], low[v])', 'min(low[u], low[v])', 'After the child returns: anything its subtree reaches, `u` reaches by going down to it first.'),
        kg(doc_expr(S, 'if low[v] > disc[u]', 'low[v] > disc[u]', 'The bridge test. `low[v] > disc[u]` says nothing at or below `v` reaches `u` or anything earlier, so the tree edge `u – v` is the only link. With `>=` instead it is the test for `u` being an **articulation point** (for a non-root `u`).'),
           'dsa.bridge', 'dsa.low-link', 'dsa.articulation-point'),
        doc_block(S, 'for v in adj[u]', 'bridges.append((u, v))', 'Each adjacency list is read once, so the loop runs $2E$ times in total: $O(V + E)$, the same as a plain DFS.'),
    ]


def bridges_sections():
    S = lambda *a, **k: section(BR_SOURCE, *a, **k)
    return [
        S('b-init', 'Two numbers per node, and a clock', 'def find_bridges(', 'timer = 0',
          hint='Keep a discovery time and a low-link for every node (−1: not reached), a list for the bridges, and a counter.'),
        S('b-enter', 'Arrive: stamp the time', 'def dfs(u, parent)', 'timer += 1',
          hint='On arrival, a node\'s discovery time and its low-link are both the current time; then advance the clock.'),
        S('b-skip', 'Do not go back the way you came', 'for v in adj[u]', 'continue',
          hint='For each neighbour: the one you came from is skipped.'),
        S('b-back', 'A visited neighbour: a way up', 'if disc[v] != -1', 'low[u] = min(low[u], disc[v])',
          hint='A neighbour already reached is a back edge: lower this node\'s low-link to that neighbour\'s discovery time.'),
        S('b-tree', 'A new neighbour: recurse, then judge the edge', 'else:', 'bridges.append((u, v))',
          hint='Otherwise recurse into it; afterwards take the smaller low-link, and if the child\'s low-link is later than this node\'s discovery time, the edge is a bridge.'),
        S('b-start', 'Search every piece', 'for s in range(n)', 'return bridges',
          hint='Start a search from every node not yet reached, with no parent; return the list.'),
    ]


def bridges_scene(header):
    n = BR_N
    trace, adj, (par, kids) = bridges_trace(n, BR_EDGES)
    tree_at = forest_layout(par, kids, 5.4, 7.6, 3.2, 1.3)
    root_x, root_y = tree_at[next(u for u in range(n) if par[u] == -1)]
    L = lambda t: line_of(BR_SOURCE, t)
    current = f"(idx == {tr('u')} and to == {tr('v')}) or (idx == {tr('v')} and to == {tr('u')})"
    is_bridge = "keyIndex(dataTable('trace', frame, concat('br', idx)), to) >= 0"
    # The cycle a back edge closes: the tree edges between two nodes of its path (cycN in the graph, cyc in the tree).
    on_cycle = lambda col: f"(keyIndex({tr(col)}, idx) >= 0 and keyIndex({tr(col)}, to) >= 0)"
    # The DFS tree view: its nodes are numbered by discovery, so `node` is the graph node at a place.
    node = f"arrayAt({tr('order')}, idx)"
    found = f"arrayCount({tr('order')})"
    tree_bridge = "keyIndex(dataTable('trace', frame, concat('tbr', idx)), to) >= 0"
    in_subtree = f"keyIndex({tr('sub')}, idx) >= 0"
    # A value on its way into low[u]: disc[v] on a back edge, low[v] when a child returns. Drawn as flowing dashes
    # from the cell read to the cell written, in the rows and beside the tree.
    back_line, child_line = L('low[u] = min(low[u], disc[v])'), L('low[u] = min(low[u], low[v])')
    carry = lambda at, line, to, color, obj=None: {
        **({'object': obj} if obj else {}), 'indexExpr': f"({at} == {tr('v')} and {tr('line')} == {line}) ? {to} : -1",
        'pinned': True, 'arrow': True, 'flow': True, 'color': color, 'widthExpr': '2.2', 'highlightExpr': 'true'}
    u_place = f"keyIndex({tr('order')}, {tr('u')})"
    chip = lambda id, name, dx, color, lit, link: {
        'id': id, 'type': 'graph', 'label': name, 'lengthExpr': found, 'valueExpr': f"arrayAt({tr(name)}, {node})",
        'positionExpr': [f"dataTable('brTree', {node}, 'x') + {dx}", f"dataTable('brTree', {node}, 'y')", '0'],
        'nodeShape': 'rect', 'nodeWidth': 0.56, 'nodeHeight': 0.52, 'nodeCornerRadius': 0.1, 'valueLabel': 'inside', 'showIndices': False,
        'color': color, 'highlightExpr': lit, 'connectTo': link}
    num = lambda col: f"arrayAt({tr(col)}, idx) < 0 ? '·' : concat(arrayAt({tr(col)}, idx))"
    row = lambda id, y, color, extra: {
        'id': id, 'type': 'array', 'label': id, 'codeSymbol': id, 'labelSide': 'left', 'origin': [-4.4, y, 0], 'cellSize': 1.15,
        'itemType': 'text', 'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane', 'lengthExpr': str(n), 'valueExpr': num(id),
        'colorExpr': f"arrayAt({tr(id)}, idx) >= 0 ? '{color}' : ''", **extra}
    elements = [
        # Every edge grey; tree edges as teal arrows; bridges red and thick; the edge being looked at gold.
        {'id': 'graph', 'type': 'graph', 'label': 'graph', 'lengthExpr': str(n), 'valueExpr': 'idx',
         'positionExpr': ["dataTable('brNodes', idx, 'x')", "dataTable('brNodes', idx, 'y')", '0'],
         'nodeShape': 'rect', 'nodeWidth': 0.8, 'nodeHeight': 0.8, 'nodeCornerRadius': 0.4, 'valueLabel': 'inside', 'showIndices': False,
         'colorExpr': f"idx == {tr('u')} ? '{GOLD}' : (keyIndex({tr('stack')}, idx) >= 0 ? '#e67db0' : (arrayAt({tr('done')}, idx) == 1 ? '#77bfae' : ''))",
         'connectTo': [
             {'indexExpr': "dataTable('brNodes', idx, 'adj')", 'pinned': True, 'bendExpr': '0', 'color': '#4a5868',
              'colorExpr': f"{current} ? '{GOLD}' : ''", 'highlightExpr': current},
             {'indexExpr': "dataTable('trace', frame, concat('kids', idx))", 'pinned': True, 'arrow': True, 'bendExpr': '0', 'color': '#77bfae',
              'colorExpr': f"{is_bridge} ? '{BR_RED}' : ({on_cycle('cycN')} ? '{BR_PURPLE}' : '')",
              'widthExpr': f"{is_bridge} ? 4.5 : ({on_cycle('cycN')} ? 3.5 : 2)", 'highlightExpr': 'true'}]},
        # The DFS tree: the same nodes, only the tree edges (solid, parent → child), growing as nodes are reached. Back
        # edges are dashed, from the lower end up to its ancestor. Colours match the graph: the running node gold, its
        # ancestors (the waiting calls) pink, finished nodes teal; the running node's subtree is tinted.
        {'id': 'tree', 'type': 'graph', 'label': 'DFS tree', 'lengthExpr': found, 'valueExpr': node,
         'positionExpr': ["dataTable('brTree', value, 'x')", "dataTable('brTree', value, 'y')", '0'],
         'nodeShape': 'rect', 'nodeWidth': 0.72, 'nodeHeight': 0.72, 'nodeCornerRadius': 0.36, 'valueLabel': 'inside', 'showIndices': False,
         'colorExpr': f"value == {tr('u')} ? '{GOLD}' : ({in_subtree} ? '{BR_SUBTREE}' : (keyIndex({tr('stack')}, value) >= 0 ? '#e67db0' : (arrayAt({tr('done')}, value) == 1 ? '#77bfae' : '')))",
         'highlightExpr': f"idx == {tr('cycA')}",
         'connectTo': [
             {'indexExpr': "dataTable('trace', frame, concat('tk', idx))", 'pinned': True, 'arrow': True, 'bendExpr': '0', 'color': '#77bfae',
              'colorExpr': f"{tree_bridge} ? '{BR_RED}' : ({on_cycle('cyc')} ? '{BR_PURPLE}' : ({in_subtree} ? '{BR_SUBTREE}' : ''))",
              'widthExpr': f"{tree_bridge} ? 4.5 : ({on_cycle('cyc')} ? 3.5 : 2)", 'highlightExpr': 'true'},
             {'indexExpr': "dataTable('trace', frame, concat('tb', idx))", 'pinned': True, 'arrow': True, 'dashed': True, 'bendExpr': '0.3', 'color': BR_PURPLE,
              'widthExpr': f"(idx == {tr('cycD')} and to == {tr('cycA')}) ? 3 : 1.8", 'highlightExpr': f"idx == {tr('cycD')} and to == {tr('cycA')}"}]},
        # disc and low beside each tree node, in the colours of the two rows.
        chip('tree-disc', 'disc', -1.75, '#6ea8e0', f"({node} == {tr('u')} and {tr('line')} == {L('if low[v] > disc[u]')}) or ({node} == {tr('v')} and {tr('line')} == {L('low[u] = min(low[u], disc[v])')})",
             carry(node, back_line, u_place, '#6ea8e0', 'tree-low')),
        chip('tree-low', 'low', -1.05, '#e5a65c', f"{node} == {tr('lowHit')} or ({node} == {tr('v')} and ({tr('line')} == {L('if low[v] > disc[u]')} or {tr('line')} == {L('low[u] = min(low[u], low[v])')}))",
             carry(node, child_line, u_place, '#e5a65c')),
        {'id': 'tree-title', 'type': 'text', 'text': 'DFS tree', 'position': [round(root_x, 3), round(root_y + 2.5, 3), 0], 'color': '#c9d4e0', 'fontSize': 13},
        {'id': 'tree-key', 'type': 'text', 'text': 'dashed: back edge', 'position': [round(root_x, 3), round(root_y + 1.75, 3), 0], 'color': BR_PURPLE, 'fontSize': 10},
        {'id': 'tree-cols', 'type': 'text', 'text': 'disc  low', 'position': [round(root_x - 1.4, 3), round(root_y + 0.85, 3), 0], 'color': '#8aa0b8', 'fontSize': 10},
        {'id': 'adj-u', 'type': 'array', 'label': 'adj[u]', 'codeSymbol': 'adj[u]', 'labelSide': 'left', 'origin': [-3.4, 2.3, 0], 'cellSize': 1.1,
         'fontSize': 16, 'indexFontSize': 10, 'axisLabels': 'plane',
         'lengthExpr': f"arrayCount({tr('adjU')})", 'valueExpr': f"arrayAt({tr('adjU')}, idx)",
         'highlightExpr': f"idx == {tr('vi')}",
         'connectTo': {'object': 'graph', 'indexExpr': 'value', 'pinned': True, 'arrow': True, 'color': '#8aa0b8',
                       'highlightExpr': f"idx == {tr('vi')}"},
         'markers': [{'type': 'step_marker', 'indexName': 'v', 'indexExpr': tr('vi'), 'valueExpr': tr('v'), 'visibleExpr': f"{tr('vi')} >= 0", 'color': GOLD}]},
        {'id': 'bridges', 'type': 'array', 'label': 'bridges', 'codeSymbol': 'bridges', 'labelSide': 'left', 'itemType': 'text', 'origin': [3.2, 2.3, 0],
         'cellSize': 1.5, 'fontSize': 15, 'axisLabels': 'plane', 'showIndices': False, 'color': BR_RED,
         'lengthExpr': f"arrayCount({tr('bridges')})", 'valueExpr': f"arrayAt({tr('bridges')}, idx)",
         'highlightExpr': f"idx == arrayCount({tr('bridges')}) - 1 and {tr('line')} == {L('bridges.append((u, v))')}"},
        row('disc', -0.9, '#6ea8e0', {'connectTo': carry('idx', back_line, tr('u'), '#6ea8e0', 'low'), 'highlightExpr': f"(idx == {tr('u')} and {tr('line')} == {L('if low[v] > disc[u]')}) or (idx == {tr('v')} and {tr('line')} == {L('low[u] = min(low[u], disc[v])')})"}),
        row('low', -2.3, '#e5a65c', {'connectTo': carry('idx', child_line, tr('u'), '#e5a65c', 'low'), 'highlightExpr': f"idx == {tr('lowHit')} or (idx == {tr('v')} and ({tr('line')} == {L('if low[v] > disc[u]')} or {tr('line')} == {L('low[u] = min(low[u], low[v])')}))"}),
        {'id': 'stack', 'type': 'stack', 'arrayLayout': 'horizontal', 'label': 'call stack', 'origin': [-4.4, -3.8, 0], 'cellSize': 1.15,
         'showTop': False, 'containerColor': '#e67db0', 'fontSize': 15, 'axisLabels': 'plane', 'color': '#e67db0',
         'lengthExpr': f"arrayCount({tr('stack')})", 'valueExpr': f"arrayAt({tr('stack')}, idx)",
         'highlightExpr': f"idx == arrayCount({tr('stack')}) - 1"},
        label('s', f"{tr('s')} < 0 ? 's: —' : concat('s = ', {tr('s')})", ['graph', tr('s')], L('for s in range(n)'), 'bridges'),
        label('u', f"{tr('u')} < 0 ? 'u: —' : concat('u = ', {tr('u')})", ['graph', tr('u')], L('def dfs(u, parent)'), 'bridges'),
        label('parent', f"{tr('u')} < 0 ? 'parent: —' : concat('parent = ', {tr('parent')})", None, L('def dfs(u, parent)'), 'bridges'),
        label('v', f"{tr('v')} < 0 ? 'v: —' : concat('v = ', {tr('v')})", ['graph', tr('v')], L('for v in adj[u]'), 'bridges'),
        label('timer', f"concat('timer = ', {tr('timer')})", None, L('timer += 1'), 'bridges'),
        {**label('test', f"equalText({tr('test')}, '') ? '—' : {tr('test')}", None, L('if low[v] > disc[u]'), 'bridges'),
         'highlightExpr': f"not equalText({tr('test')}, '')"},
    ]
    return run_scene('bridges', "Critical edges (Tarjan's bridge-finding algorithm)", header, """**Signal:** "critical connections", a single point of failure, an edge or a node whose removal splits the network.

**This is for an undirected graph.** Every edge can be crossed either way, and "disconnects" means no path is left in either direction. (For a directed graph the matching question is strongly connected components, the next scene.)

A **bridge** is an edge that is the only link between two parts of the graph. Equivalently: an edge that lies on **no cycle**. An edge on a cycle can be cut and the rest of the cycle still connects its ends.

Trying each edge (remove it, run a search, see if the graph fell apart) costs O(E · (V + E)). **Tarjan's bridge-finding algorithm** does it in one DFS, O(V + E), with two numbers per node:

- **`disc[u]`**: the time DFS first reached `u`. Earlier means higher up.
- **`low[u]`**: the earliest time reachable from `u` by going **down** tree edges and then **up one back edge**. It answers "how high can anything at or below `u` climb without using the edge it came in by?"

A DFS on an undirected graph sorts every edge into two kinds. A **tree edge** leads to a new node. A **back edge** leads to a node already reached, which is always an ancestor on the current path: a second way up, and so a cycle.

**The DFS tree (on the right)** is the same graph, redrawn the way the search saw it: the same nodes with the same numbers, and only the tree edges, each a solid arrow from a **parent** down to its **child**. It grows as nodes are reached. The nodes on the way up from a node to the root are its **ancestors** (pink: their calls are waiting), and everything hanging below a node is its **subtree** (tinted while that node is the running one). A back edge is an edge of the original graph that is not in the tree: it is drawn **dashed**, from a node up to an ancestor, and it changes nobody's parent. When one is found, the tree path it closes into a cycle lights up. Beside each node are its `disc` and `low`: a back edge pulls `low` down at its lower end, and the value is then handed up the tree, one returning call at a time.

**The test.** When `dfs(v)` returns to `u` along the tree edge u – v:

- `low[v] > disc[u]`: nothing at or below `v` climbs back to `u` or above. Cut u – v and `v`'s whole subtree is cut off. **Bridge.**
- `low[v] <= disc[u]`: some back edge from below `v` reaches `u` or higher. The edge is on a cycle. Not a bridge.

**This run:** two triangles, 0 1 2 and 3 4 5, joined by the edge 1 – 3, with a tail 5 – 6. Watch the `low` row: inside a triangle, a back edge pulls `low` down to the triangle's first node, and that value is passed up as calls return. At 6 nothing pulls it down, and at 3 nothing pulls it below 3: those are the two bridges, drawn in red.

**Articulation points** (critical nodes) come from the same numbers. A node `u` that is not the start of the search is one when some child `v` has `low[v] >= disc[u]`: `v`'s subtree cannot get above `u` without passing through it. (`>=`, not `>`: reaching `u` itself does not help once `u` is removed.) The start of the search is one when it has **two or more children** in the DFS tree. Here they are 1, 3 and 5.

**Pitfalls:**
- **Skipping the parent** must skip one edge, not every edge to the parent. With parallel edges (two cables between the same pair), neither is a bridge; pass the edge's id instead of the parent node.
- **`disc[v]`, not `low[v]`, on a back edge.** For bridges both happen to work; for articulation points only `disc[v]` is right.
- **A graph in pieces** needs the loop over every start.
- **Deep recursion:** a path of 100,000 nodes overflows Python's default stack; raise the limit or use an explicit stack.

**Cost:** O(V + E) time, O(V) space.

**Practice:** Critical Connections in a Network, Minimum Number of Days to Disconnect Island (articulation points on a grid).""",
        'Explain bridges: an edge on no cycle, found in one DFS by comparing low[v] with disc[u] when the call for v returns. Make sure the learner can say what low means in words (the earliest time reachable going down and then up one back edge). Ask them to predict low for a node before its call returns, and whether an edge will be a bridge. Then ask how the test changes for articulation points and why the search root is a special case. The DFS tree on the right draws tree edges solid and back edges dashed, with disc and low beside each node: use it to ask which nodes are a node\'s ancestors, what its subtree is, and which tree path a back edge closes into a cycle.',
        'bridges.py', BR_SOURCE, trace, elements, sections=bridges_sections(), annotations=bridges_annotations(),
        data={'brNodes': [{'x': x, 'y': y, 'adj': a} for (x, y), a in zip(BR_POS, adj)],
              'brTree': [{'x': x, 'y': y} for x, y in tree_at]}, call_entry=line_of(BR_SOURCE, 'def dfs(u, parent)'),
        first={'title': "Tarjan's bridge-finding: one DFS, discovery times and low-links", 'description': 'Two triangles joined by an edge, with a tail: which edges are critical?'})


# ── Before bridges: the three ideas the algorithm rests on, each as a short animation on the same graph ──
BI_POS = [(-3.7, 4.6), (-1.2, 3.1), (-3.7, 1.6), (1.6, 3.1), (4.1, 4.6), (4.1, 1.6), (6.6, 1.6)]


def bridge_ideas_scene(header):
    """Three steps on the bridges scene's graph, graphs only: cut each edge and see whether the graph falls apart
    (critical edge); walk a DFS and stamp each node as it is reached (discovery time); then, on the DFS tree, see
    how far each subtree can climb (low-link) and read the critical edges off it."""
    n, edges = BR_N, BR_EDGES
    trace, adj, (par, kids) = bridges_trace(n, edges)
    disc, low = trace[-1]['disc'], trace[-1]['low']
    name = lambda a, b: f'{a} – {b}'
    col = lambda table: (lambda c: f"dataTable('{table}', frame, '{c}')")
    lists = lambda key, pairs: {f'{key}{i}': [b for a, b in pairs if a == i] for i in range(n)}
    per_node = lambda table, key: f"dataTable('{table}', frame, concat('{key}', idx))"
    PINK, TEAL, DIM, EDGE = '#e67db0', '#77bfae', '#4a5868', '#6b7c90'
    node = lambda id, label, pos, extra: {
        'id': id, 'type': 'graph', 'label': label, 'lengthExpr': str(n), 'valueExpr': 'idx', 'positionExpr': pos,
        'nodeShape': 'rect', 'nodeWidth': 0.9, 'nodeHeight': 0.9, 'nodeCornerRadius': 0.45, 'valueLabel': 'inside', 'showIndices': False, **extra}
    at = lambda table: [f"dataTable('{table}', idx, 'x')", f"dataTable('{table}', idx, 'y')", '0']

    # ── 1. Critical edge: cut each edge in turn ──
    def reach(start, without):
        seen, todo, prev = {start}, [start], {}
        for u in todo:
            for v in adj[u]:
                if v not in seen and {u, v} != set(without):
                    seen.add(v); prev[v] = u; todo.append(v)
        return seen, prev
    critical = [e for e in edges if e[1] not in reach(e[0], e)[0]]
    plain = [BLUE] * n
    cut = [{'message': 'A **critical edge** (a **bridge**) is an edge whose removal splits the graph in two. Here is a small network. Step forward: each edge is cut in turn. Decide first whether the graph falls apart.',
            **lists('e', edges), **lists('x', []), **lists('d', []), **lists('c', []), 'ask': [-1, -1], 'colors': plain}]
    for a, b in edges:
        rest = [e for e in edges if e != (a, b)]
        cut.append({'message': f'Cut {name(a, b)}. Is every node still reachable from every other? Decide, then step.',
                    **lists('e', edges), **lists('x', []), **lists('d', []), **lists('c', []), 'ask': [a, b], 'colors': plain})
        side, prev = reach(a, (a, b))
        if b in side:
            path = [b]
            while path[-1] != a:
                path.append(prev[path[-1]])
            path.reverse()
            cut.append({'message': f'Still in one piece: {a} reaches {b} the other way round, {" → ".join(map(str, path))}. The edge {name(a, b)} lies on a cycle, so it is **not critical**.',
                        **lists('e', rest), **lists('x', [(a, b)]), **lists('d', list(zip(path, path[1:]))), **lists('c', []), 'ask': [-1, -1], 'colors': plain})
        else:
            cut.append({'message': f'It falls in two: {{{", ".join(map(str, sorted(side)))}}} and {{{", ".join(str(x) for x in range(n) if x not in side)}}}. Nothing else joins them, so {name(a, b)} is a **critical edge**.',
                        **lists('e', rest), **lists('x', [(a, b)]), **lists('d', []), **lists('c', []), 'ask': [-1, -1],
                        'colors': ['#6ea8e0' if x in side else '#e5a65c' for x in range(n)]})
    cut.append({'message': f'{len(critical)} critical edges: {" and ".join(name(a, b) for a, b in critical)}. Each is the only link between two parts; every other edge lies on a cycle. Checking them one at a time costs a whole search per edge. The next two ideas find them all in a single search.',
                **lists('e', [e for e in edges if e not in critical]), **lists('x', []), **lists('d', []), **lists('c', critical), 'ask': [-1, -1], 'colors': plain})
    c = col('cut')
    asked = f"((idx == arrayAt({c('ask')}, 0) and to == arrayAt({c('ask')}, 1)))"
    step_cut = [node('net', 'network', at('biNodes'), {
        'colorExpr': f"arrayAt({c('colors')}, idx)",
        'connectTo': [
            {'indexExpr': per_node('cut', 'e'), 'pinned': True, 'bendExpr': '0', 'color': EDGE, 'colorExpr': f"{asked} ? '{GOLD}' : ''",
             'widthExpr': f"{asked} ? 4 : 2", 'highlightExpr': asked},
            {'indexExpr': per_node('cut', 'x'), 'pinned': True, 'dashed': True, 'bendExpr': '0', 'color': BR_RED, 'widthExpr': '1.6'},
            {'indexExpr': per_node('cut', 'd'), 'pinned': True, 'arrow': True, 'flow': True, 'bendExpr': '0', 'color': TEAL, 'widthExpr': '3', 'highlightExpr': 'true'},
            {'indexExpr': per_node('cut', 'c'), 'pinned': True, 'bendExpr': '0', 'color': BR_RED, 'widthExpr': '4.5', 'highlightExpr': 'true'}]})]

    # ── 2. Discovery time: one DFS, each node stamped as it is reached ──
    order = sorted(range(n), key=lambda x: disc[x])
    back = [(a, b) if disc[a] > disc[b] else (b, a) for a, b in edges if par[a] != b and par[b] != a]   # lower end → ancestor
    walk, w = [], {'u': -1, 'disc': [-1] * n, 'stack': [], 'done': [0] * n, 'tree': [], 'back': [], 'go': []}
    def shot(message, go=()):
        known = {frozenset(e) for e in w['tree'] + w['back']}
        walk.append({'message': message, 'u': w['u'], 'disc': list(w['disc']), 'stack': list(w['stack']), 'done': list(w['done']),
                     **lists('e', [e for e in edges if frozenset(e) not in known]), **lists('t', w['tree']), **lists('b', w['back']), **lists('g', list(go))})
    shot('One depth-first search visits every node. A clock starts at 0, and each node is stamped with the time the search **first reaches** it: its **discovery time**. Step forward to walk the search from node 0.')
    def visit(u, parent):
        w['disc'][u] = len([d for d in w['disc'] if d >= 0]); w['u'] = u; w['stack'] = w['stack'] + [u]
        if parent >= 0:
            w['tree'] = w['tree'] + [(parent, u)]
        shot(f'Reach {u} at time {w["disc"][u]}: its discovery time is {w["disc"][u]}.' + ('' if parent >= 0 else ' It is where the search starts.')
             + (f' The edge {name(parent, u)} was walked to get here: a **tree edge**.' if parent >= 0 else ''), [(parent, u)] if parent >= 0 else [])
        for v in adj[u]:
            if v == parent:
                continue
            if w['disc'][v] >= 0:
                if (u, v) in back and (u, v) not in w['back']:
                    w['back'] = w['back'] + [(u, v)]
                    shot(f'From {u}, the edge to {v} leads to a node already reached, at time {w["disc"][v]}. It is not walked. It is a **back edge**, drawn dashed: it points back up to an earlier node.')
                continue
            visit(v, u)
            w['u'] = u
            shot(f'Everything reachable from {v} is done. Back to {u}.')
        w['done'][u] = 1; w['stack'] = w['stack'][:-1]
    visit(order[0], -1)
    w['u'] = -1
    shot('Every node has its time. Follow the solid arrows away from 0 and the times only grow, so a smaller time means "reached earlier", and every node the search passed through on the way to a node is earlier than it. Each dashed edge points from a later node back to an earlier one on that way. The times turn "above" and "below" into numbers that can be compared.')
    k = col('walk')
    step_walk = [node('search', 'search', at('biNodes'), {
        'colorExpr': f"idx == {k('u')} ? '{GOLD}' : (keyIndex({k('stack')}, idx) >= 0 ? '{PINK}' : (arrayAt({k('done')}, idx) == 1 ? '{TEAL}' : '{DIM}'))",
        'badgeExpr': f"arrayAt({k('disc')}, idx) < 0 ? '' : concat('t = ', arrayAt({k('disc')}, idx))",
        'connectTo': [
            {'indexExpr': per_node('walk', 'e'), 'pinned': True, 'bendExpr': '0', 'color': DIM, 'widthExpr': '1.6'},
            {'indexExpr': per_node('walk', 't'), 'pinned': True, 'arrow': True, 'bendExpr': '0', 'color': TEAL, 'widthExpr': '2.4', 'highlightExpr': 'true'},
            {'indexExpr': per_node('walk', 'b'), 'pinned': True, 'arrow': True, 'dashed': True, 'bendExpr': '0', 'color': BR_PURPLE, 'widthExpr': '2', 'highlightExpr': 'true'},
            {'indexExpr': per_node('walk', 'g'), 'pinned': True, 'arrow': True, 'flow': True, 'bendExpr': '0', 'color': GOLD, 'widthExpr': '3.5', 'highlightExpr': 'true'}]})]

    # ── 3. Low-link: on the DFS tree, how high each subtree can climb ──
    tree_at = forest_layout(par, kids, 0.2, 7.4, 3.6, 1.55)
    below = lambda u: [u] + [x for kid in kids[u] for x in below(kid)]
    def way_down(u, x):
        path = [x]
        while path[-1] != u:
            path.append(par[path[-1]])
        return list(zip(path[::-1], path[::-1][1:]))
    climb, lw = [], [-1] * n
    def frame(message, u=-1, sub=(), down=(), up=(), hit=-1, crit=()):
        climb.append({'message': message, 'u': u, 'sub': sorted(sub), 'low': list(lw), 'hit': hit,
                      **lists('r', list(down)), **lists('k', list(up)), **lists('c', list(crit))})
    frame('The same search, redrawn as its **DFS tree**: each node hangs under the node that reached it. Solid arrows are tree edges, dashed arrows are back edges, and the blue tag is the discovery time. One number per node is still missing.')
    frame('The **low-link** of a node is the earliest discovery time that can be reached from it by going **down** tree edges and then **up one back edge**. It says how high the node\'s subtree can climb without using the edge it hangs from. Step forward: it is worked out for each node, deepest first.')
    done_order = []   # each node after everything below it
    def finish(u):
        for kid in kids[u]:
            finish(kid)
        done_order.append(u)
    finish(order[0])
    for u in done_order:
        sub = below(u)
        frame(f'Node {u}, reached at time {disc[u]}. Its subtree is {{{", ".join(map(str, sorted(sub)))}}}. How early a time can anything in it reach?', u, sub)
        ways = sorted(((disc[b], a, b) for a, b in back if a in sub), key=lambda t: t[0])
        lw[u] = low[u]
        if not ways:
            frame(f'No back edge leaves the subtree of {u}: there is no way up at all. The earliest it reaches is itself: low-link = {low[u]}.', u, sub, hit=u)
            continue
        _, x, top = ways[0]
        down = way_down(u, x)
        going = 'Its own back edge' if x == u else f'Down to {x}, then its back edge'
        if top == u:
            frame(f'{going} comes up to {u} itself, and no higher. low-link = {low[u]}, its own time.', u, sub, down, [(x, top)], top)
        else:
            frame(f'{going} goes up to {top}, reached at time {disc[top]}. Nothing reaches earlier: low-link = {low[u]}.', u, sub, down, [(x, top)], top)
    verdict = lambda a, b: f'low-link of {b} is {low[b]}, discovery time of {a} is {disc[a]}'
    crit = []
    for a, b in [e for e in sorted(((par[v], v) for v in range(n) if par[v] >= 0), key=lambda e: disc[e[1]]) if low[e[1]] > disc[e[0]]]:
        crit.append((a, b))
        frame(f'Now read a tree edge, {name(a, b)}: {verdict(a, b)}. {low[b]} is later than {disc[a]}, so nothing under {b} climbs back to {a} or above. Cut {name(a, b)} and the subtree of {b} is cut off: a **critical edge**.',
              b, below(b), crit=crit)
    safe = next(((par[v], v) for v in order if par[v] >= 0 and low[v] <= disc[par[v]] and low[v] == disc[par[v]]), None)
    if safe:
        a, b = safe
        x, top = next((x, t) for _, x, t in sorted((disc[t], x, t) for x, t in back if x in below(b)))
        frame(f'Compare {name(a, b)}: {verdict(a, b)}. Not later: the subtree of {b} climbs back to {a} by another road, so cutting {name(a, b)} leaves it attached. **Not critical.**',
              b, below(b), way_down(b, x), [(x, top)], top, crit)
    frame(f'That is the whole test: a tree edge is critical exactly when the low-link below it is **later** than the discovery time above it. It finds {" and ".join(name(a, b) for a, b in crit)}, the same two edges as cutting every edge by hand. The next scene computes both numbers during the search itself: Tarjan\'s algorithm.', crit=crit)
    m = col('climb')
    in_sub = f"keyIndex({m('sub')}, idx) >= 0"
    tag = lambda id, label, dx, color, value, lit: {
        'id': id, 'type': 'graph', 'label': label, 'lengthExpr': str(n), 'valueExpr': value,
        'positionExpr': [f"dataTable('biTree', idx, 'x') + {dx}", "dataTable('biTree', idx, 'y')", '0'],
        'nodeShape': 'rect', 'nodeWidth': 0.7, 'nodeHeight': 0.62, 'nodeCornerRadius': 0.12, 'valueLabel': 'inside', 'showIndices': False,
        'color': color, 'highlightExpr': lit}
    step_climb = [
        node('dfs-tree', 'DFS tree', at('biTree'), {
            'colorExpr': f"idx == {m('u')} ? '{GOLD}' : ({in_sub} ? '{BR_SUBTREE}' : '{TEAL}')", 'highlightExpr': f"idx == {m('hit')}",
            'connectTo': [
                {'indexExpr': "dataTable('biTree', idx, 'kids')", 'pinned': True, 'arrow': True, 'bendExpr': '0', 'color': TEAL,
                 'colorExpr': f"{in_sub} ? '{BR_SUBTREE}' : ''", 'widthExpr': '2.2', 'highlightExpr': 'true'},
                {'indexExpr': "dataTable('biTree', idx, 'back')", 'pinned': True, 'arrow': True, 'dashed': True, 'bendExpr': '0.3', 'color': BR_PURPLE, 'widthExpr': '2'},
                {'indexExpr': per_node('climb', 'c'), 'pinned': True, 'arrow': True, 'bendExpr': '0', 'color': BR_RED, 'widthExpr': '5', 'highlightExpr': 'true'},
                {'indexExpr': per_node('climb', 'r'), 'pinned': True, 'arrow': True, 'flow': True, 'bendExpr': '0', 'color': '#e5a65c', 'widthExpr': '3.5', 'highlightExpr': 'true'},
                {'indexExpr': per_node('climb', 'k'), 'pinned': True, 'arrow': True, 'flow': True, 'bendExpr': '0.3', 'color': '#e5a65c', 'widthExpr': '3.5', 'highlightExpr': 'true'}]}),
        tag('tree-time', 'discovery time', -2.0, '#6ea8e0', "dataTable('biTree', idx, 'disc')", f"idx == {m('hit')}"),
        tag('tree-link', 'low-link', -1.2, '#e5a65c', f"arrayAt({m('low')}, idx) < 0 ? '·' : concat(arrayAt({m('low')}, idx))", f"idx == {m('u')} and arrayAt({m('low')}, idx) >= 0"),
    ]
    # Captions, as in the bridges scene: what the view is, what a dashed edge is, and what the two tags are.
    text = lambda id, words, x, y, color, size: {'id': id, 'type': 'text', 'text': words, 'position': [round(x, 3), round(y, 3), 0], 'color': color, 'fontSize': size}
    root_x, root_y = tree_at[order[0]]
    step_climb += [
        text('bi-tree-title', 'DFS tree', root_x, root_y + 2.5, '#c9d4e0', 13),
        text('bi-tree-key', 'dashed: back edge', root_x, root_y + 1.75, BR_PURPLE, 10),
        text('bi-tree-cols', 'time  low-link', root_x - 1.6, root_y + 0.9, '#8aa0b8', 10)]
    mid_x = sum(x for x, _ in BI_POS) / n
    top_y = max(y for _, y in BI_POS)
    step_walk += [
        text('bi-walk-title', 'Depth-first search from 0', mid_x, top_y + 3.0, '#c9d4e0', 13),
        text('bi-walk-key', 't = discovery time   ·   solid arrow: tree edge', mid_x, top_y + 2.2, '#8aa0b8', 10),
        text('bi-walk-back', 'dashed: back edge', mid_x, top_y + 1.5, BR_PURPLE, 10)]
    step_cut += [
        text('bi-cut-title', 'Cut one edge at a time', mid_x, top_y + 3.0, '#c9d4e0', 13),
        text('bi-cut-key', 'dashed red: the edge that was cut', mid_x, top_y + 2.2, BR_RED, 10),
        text('bi-cut-way', 'moving dashes: another way round', mid_x, top_y + 1.5, '#77bfae', 10)]
    title = 'Three ideas behind finding critical edges'
    frames_slider = lambda rows: [{'id': 'frame', 'label': 'Step', 'min': 0, 'max': len(rows) - 1, 'step': 1, 'default': 0}]
    step = lambda id, t, d, table, rows, elements, first=False: {
        'id': id, 'title': t, 'description': d, 'descriptionExpr': f"dataTable('{table}', frame, 'message')",
        **({} if first else {'remove': [{'id': '*'}, {'type': 'slider'}]}), 'sliders': frames_slider(rows), 'add': elements}
    return {
        'id': 'bridge-ideas', 'title': title, 'description': cut[0]['message'], 'range': RANGE, 'camera': cam,
        'data': {'cut': cut, 'walk': walk, 'climb': climb,
                 'biNodes': [{'x': x, 'y': y} for x, y in BI_POS],
                 'biTree': [{'x': x, 'y': y, 'kids': kids[u], 'back': [b for a, b in back if a == u], 'disc': disc[u]} for u, (x, y) in enumerate(tree_at)]},
        'markdown': f"""# {title}

{header}

The next scene finds every critical edge of a network in one search. It rests on three ideas, shown here one at a time on the same small graph, before any code. **Play each step, or step through it and decide before each answer.**

**1. Critical edge (bridge).** An edge is critical when removing it splits the graph in two: it is the only link between two parts. An edge on a cycle is never critical, because the rest of the cycle still joins its ends. Testing this directly means cutting an edge and searching again, once per edge.

**2. Discovery time.** Run one depth-first search and stamp each node with the time the search first reaches it: 0, 1, 2, … The edges the search walks are **tree edges**. An edge that leads to a node already reached is not walked: it is a **back edge**, and it always points from a later node to an earlier one that the search passed through on its way. Smaller time means earlier, and earlier means higher up.

**3. Low-link.** Redraw the search as a tree. The low-link of a node is the earliest discovery time reachable from it by going down tree edges and then up **one** back edge. It measures how high the node's subtree can climb without the edge it hangs from.

**Putting them together.** Take a tree edge from a parent to a child. If the child's low-link is **later** than the parent's discovery time, nothing under the child climbs back to the parent or above: the edge is the only way in, so it is critical. Otherwise some back edge gives a second road, and the edge is on a cycle.

**Colours:** gold is the node being looked at, pink the nodes the search is still inside, teal a finished node, olive the subtree of the node being looked at. Red marks a critical edge, dashed purple a back edge, and moving dashes show a route being followed.""",
        'prompt': 'Teach three ideas before the bridge-finding algorithm, with no code: a critical edge (removing it disconnects the graph; an edge on a cycle never is), discovery time (when a DFS first reaches a node; tree edges are walked, back edges lead to an earlier node on the current path), and low-link (the earliest discovery time reachable from a node by going down tree edges and then up one back edge). In the first step ask the learner to predict, for each edge, whether cutting it splits the graph, and why. In the second, ask what time the next node gets and whether an edge will be a tree edge or a back edge. In the third, ask for a node\'s low-link before it is shown, and finally why a child\'s low-link later than its parent\'s discovery time means the edge between them is critical. Use the graph on screen: two triangles 0 1 2 and 3 4 5 joined by 1 – 3, with a tail 5 – 6.',
        'elements': [grid],
        'steps': [
            step('critical-edge', 'Critical edge: cut it and see', 'Each edge is cut in turn: does the graph fall apart?', 'cut', cut, step_cut, True),
            step('discovery-time', 'Discovery time: when the search first arrives', 'One depth-first search stamps each node with its time.', 'walk', walk, step_walk),
            step('low-link', 'Low-link: how high a subtree can climb', 'On the DFS tree: down tree edges, then up one back edge.', 'climb', climb, step_climb),
        ],
        'stepPlayback': {'slider': 'frame', 'intervalMs': 1800},
    }


# ── Strongly connected components: Tarjan's one DFS with a stack of nodes not yet assigned ──
SCC_SOURCE = """def tarjan_scc(n, adj):
    disc = [-1] * n  # when DFS first reached each node
    low = [-1] * n  # the earliest time it can reach, within its component
    on_stack = [False] * n
    stack = []  # reached, but not yet in a component
    components = []
    timer = 0

    def dfs(u):
        nonlocal timer
        disc[u] = low[u] = timer
        timer += 1
        stack.append(u)
        on_stack[u] = True
        for v in adj[u]:
            if disc[v] == -1:
                dfs(v)
                low[u] = min(low[u], low[v])
            elif on_stack[v]:
                low[u] = min(low[u], disc[v])  # v can still reach u
        if low[u] == disc[u]:  # nothing below u climbs above it
            component = []
            while True:
                w = stack.pop()
                on_stack[w] = False
                component.append(w)
                if w == u:
                    break
            components.append(component)

    for s in range(n):
        if disc[s] == -1:
            dfs(s)
    return components


def condensation(n, adj):
    components = tarjan_scc(n, adj)
    comp = [-1] * n  # each node's component
    for i, members in enumerate(components):
        for u in members:
            comp[u] = i

    dag = [set() for _ in components]  # one node per component
    for u in range(n):
        for v in adj[u]:
            if comp[u] != comp[v]:  # the edge leaves u's component
                dag[comp[u]].add(comp[v])  # a set: parallel edges merge
    return dag"""
# Directed: a cycle 0 → 1 → 2 → 0, a cycle 3 → 4 → 5 → 3 reached by 1 → 3, and node 6 reached from both (2 → 6, 5 → 6).
SCC_N, SCC_EDGES = 7, [(0, 1), (1, 2), (2, 0), (2, 6), (1, 3), (3, 4), (4, 5), (5, 3), (5, 6)]
SCC_POS = [(-5.8, 3.5), (-4.0, 2.4), (-5.8, 1.3), (-2.0, 2.4), (-0.2, 3.5), (-0.2, 1.3), (-3.0, 0.0)]
SCC_PALETTE = ['#77bfae', '#6ea8e0', '#e5a65c']


def scc_trace(n, edges):
    """Tarjan's algorithm. Per frame: u, v (vi its place in adj[u]); disc, low (−1 unset); onStack (0/1); stack (the
    nodes not yet assigned); cstack and calls (the waiting calls and their call sites); comp (per node, its
    component's number; −1 none) and components (as text); timer; test; adjU; lowHit, w (the node just popped);
    kids0 … (tree edges); s, the node the loop at the bottom is at (−1 before it)."""
    adj = [sorted(v for a, v in edges if a == u) for u in range(n)]
    L = lambda t: line_of(SCC_SOURCE, t)
    st = {'u': -1, 'v': -1, 'vi': -1, 'disc': [-1] * n, 'low': [-1] * n, 'onStack': [0] * n, 'stack': [], 'cstack': [], 'calls': [],
          'comp': [-1] * n, 'components': [], 'timer': 0, 'test': '', 'adjU': [], 'lowHit': -1, 'w': -1,
          **{f'kids{i}': [] for i in range(n)}, 's': -1}   # s: the node the loop at the bottom is at (-1 before it)
    trace, emit = recorder(st)
    setl = lambda arr, i, x: [x if k == i else y for k, y in enumerate(st[arr])]
    emit(L('disc = [-1] * n'), f'disc[u]: the time DFS first reaches u, −1 until then. The edges are directed: adj = {adj}.')
    emit(L('low = [-1] * n'), 'low[u]: the earliest discovery time u can reach among nodes still waiting for a component.')
    emit(L('on_stack = [False] * n'), 'on_stack[u] answers in O(1) whether u is on the stack below.')
    emit(L('stack = []'), 'The stack holds every node reached but not yet placed in a component. It is not the call stack: a node stays on it after its call returns.')
    emit(L('components = []'), 'A strongly connected component is a largest group in which every node reaches every other.')
    emit(L('timer = 0'), 'timer counts discoveries.')

    def dfs(u, site):
        st['cstack'] = st['cstack'] + [u]; st['calls'] = st['calls'] + [site]
        st.update(u=u, v=-1, vi=-1, test='', adjU=adj[u], lowHit=u, w=-1)
        st['disc'] = setl('disc', u, st['timer']); st['low'] = setl('low', u, st['timer'])
        emit(L('disc[u] = low[u] = timer'), f'Reach {u} at time {st["timer"]}: disc[{u}] = low[{u}] = {st["timer"]}.')
        st['timer'] += 1; st['lowHit'] = -1
        emit(L('timer += 1'), f'timer = {st["timer"]}.')
        st['stack'] = st['stack'] + [u]
        emit(L('stack.append(u)'), f'Push {u}: stack = {st["stack"]}. It waits there until its component is known.')
        st['onStack'] = setl('onStack', u, 1)
        emit(L('on_stack[u] = True'), f'on_stack[{u}] = True.')
        if not adj[u]:
            emit(L('for v in adj[u]'), f'{u} has no outgoing edges: it reaches nobody.')
        for vi, v in enumerate(adj[u]):
            st.update(u=u, v=v, vi=vi, test='', adjU=adj[u], lowHit=-1, w=-1)
            emit(L('for v in adj[u]'), f'Edge {vi + 1} of {len(adj[u])} out of {u}: {u} → {v}.')
            if st['disc'][v] == -1:
                st['test'] = f'disc[{v}] == -1 → True'
                emit(L('if disc[v] == -1'), f'{v} has not been reached: a tree edge.')
                st[f'kids{u}'] = st[f'kids{u}'] + [v]
                emit(L('dfs(v)'), f'Call dfs({v}).')
                dfs(v, L('dfs(v)'))
                st.update(u=u, v=v, vi=vi, test='', adjU=adj[u], lowHit=-1, w=-1)
                emit(L('dfs(v)'), f'dfs({v}) has returned to dfs({u}) with low[{v}] = {st["low"][v]}.'
                     + (f' {v} is still on the stack: it found a way back up, so it belongs with {u} or something above.' if st['onStack'][v] else
                        f' {v} is off the stack: its component is complete, and nothing in it leads back to {u}.'))
                old = st['low'][u]; new = min(old, st['low'][v])
                st['low'] = setl('low', u, new); st['lowHit'] = u
                st['test'] = f'min({old}, {st["low"][v]}) = {new}'
                emit(L('low[u] = min(low[u], low[v])'), f'low[{u}] = min({old}, low[{v}] = {st["low"][v]}) = {new}.'
                     + (f' Through {v}, {u} reaches back to time {new}.' if new < old else f' No change: {v} reached nothing earlier than {u} already does.'))
                st['lowHit'] = -1
                continue
            st['test'] = f'disc[{v}] == -1 → False'
            emit(L('if disc[v] == -1'), f'{v} was already reached, at time {st["disc"][v]}.')
            if st['onStack'][v]:
                st['test'] = f'on_stack[{v}] → True'
                emit(L('elif on_stack[v]'), f'{v} is on the stack, so it has no component yet and it can reach {u} (it came before {u} and led to it). With {u} → {v} they reach each other: one component.')
                old = st['low'][u]; new = min(old, st['disc'][v])
                st['low'] = setl('low', u, new); st['lowHit'] = u
                st['test'] = f'min({old}, {st["disc"][v]}) = {new}'
                emit(L('low[u] = min(low[u], disc[v])'), f'low[{u}] = min({old}, disc[{v}] = {st["disc"][v]}) = {new}.')
                st['lowHit'] = -1
            else:
                st['test'] = f'on_stack[{v}] → False'
                emit(L('elif on_stack[v]'), f'{v} is not on the stack: its component is already complete. {u} reaches {v}, but if {v} reached {u} back, {u} would have been in that component. Ignore the edge.')
        st.update(u=u, v=-1, vi=-1, adjU=adj[u], lowHit=-1, w=-1)
        root = st['low'][u] == st['disc'][u]
        st['test'] = f'low[{u}] == disc[{u}]: {st["low"][u]} == {st["disc"][u]} → {root}'
        emit(L('if low[u] == disc[u]'), (f'low[{u}] = disc[{u}] = {st["disc"][u]}: nothing reached from {u} climbs above it. {u} is the first node of its component, and the rest of it sits above {u} on the stack.') if root else
             (f'low[{u}] = {st["low"][u]} is earlier than disc[{u}] = {st["disc"][u]}: {u} reaches a node above it, so its component is not complete. {u} stays on the stack as its call returns.'))
        if root:
            k = len(st['components'])
            emit(L('component = []'), f'Collect component {k + 1}.')
            members = []
            while True:
                w = st['stack'][-1]
                st['stack'] = st['stack'][:-1]; st['w'] = w
                emit(L('w = stack.pop()'), f'Pop {w}: stack = {st["stack"]}.')
                st['onStack'] = setl('onStack', w, 0)
                emit(L('on_stack[w] = False'), f'on_stack[{w}] = False: later edges into {w} will be ignored.')
                members.append(w); st['comp'] = setl('comp', w, k)
                emit(L('component.append(w)'), f'component = {members}.')
                st['test'] = f'w == u: {w} == {u} → {w == u}'
                emit(L('if w == u'), f'{w} is {u} itself: the component is complete.' if w == u else f'{w} is not {u} yet: keep popping.')
                if w == u:
                    emit(L('break'), 'Stop popping.')
                    break
            st['components'] = st['components'] + [' '.join(map(str, members))]
            st['test'] = ''
            emit(L('components.append(component)'), f'Component {k + 1}: {{{", ".join(map(str, sorted(members)))}}}.'
                 + (' A single node is a component of its own.' if len(members) == 1 else ' Each of them reaches every other around the cycle.'))
        st['cstack'] = st['cstack'][:-1]; st['calls'] = st['calls'][:-1]

    first_skip = True
    for s0 in range(n):
        st.update(u=-1, v=-1, vi=-1, test='', adjU=[], lowHit=-1, w=-1, s=s0)
        if st['disc'][s0] != -1:
            if first_skip:
                emit(L('if disc[s] == -1'), f'{s0} was reached by the search from 0, as was every other node. On a directed graph one start often does not reach everything, so the loop tries them all.')
                first_skip = False
            continue
        emit(L('if disc[s] == -1'), f'{s0} has not been reached: start a search from it.')
        emit(L('dfs(s)'), f'Call dfs({s0}).')
        dfs(s0, L('dfs(s)'))
    st.update(u=-1, v=-1, vi=-1, test='', adjU=[], lowHit=-1, w=-1)
    comps = ['{' + ', '.join(sorted(c.split())) + '}' for c in st['components']]
    emit(L('return components'), f'{len(comps)} components, in the order found: {", ".join(comps)}. That order is a **reverse topological order** of the components: '
         'the one nothing leaves came first. Shrinking each component to one node leaves a DAG.')
    return trace, adj


def scc_annotations():
    S = SCC_SOURCE
    return [
        kg(doc('tarjan_scc', 'Returns the **strongly connected components** of a directed graph: the largest groups in which every node reaches every other. Tarjan\'s algorithm: one DFS, $O(V + E)$.'),
           'dsa.scc', 'dsa.dfs', 'dsa.low-link'),
        doc('n', 'How many nodes the graph has, numbered `0` to `n - 1`.'),
        doc('adj', 'The adjacency list of a **directed** graph: `adj[u]` holds the nodes `u` has an edge to.'),
        doc('disc', '`disc[u]` is the **discovery time** of `u`; `-1` means not reached.'),
        kg(doc('low', '`low[u]` is the **low-link** of `u`: the earliest discovery time reachable from `u` among nodes still on the stack.'),
           'dsa.low-link', 'dsa.scc'),
        doc('on_stack', '`on_stack[u]` is `True` while `u` is on `stack`: reached, but not yet placed in a component.'),
        doc('stack', 'Every node reached and not yet assigned, in discovery order. A component is always a block at its top.'),
        doc('components', 'The components found, each a list of nodes. They come out in reverse topological order.'),
        doc('component', 'The component being collected from the top of the stack.'),
        doc('timer', 'Counts discoveries.'),
        doc('dfs', 'Explores everything reachable from `u`, sets `low[u]`, and collects a component if `u` is its first node.'),
        doc('u', 'The node this call is exploring.'),
        doc('v', 'A node `u` has an edge to.'),
        doc('w', 'The node just popped.'),
        doc('s', 'Each node in turn, as a possible start.'),
        doc_expr(S, 'stack.append(u)', 'stack.append(u)', 'Pushed on arrival and popped only when its component is complete, which can be long after `dfs(u)` returns.'),
        doc_expr(S, 'low[u] = min(low[u], low[v])', 'min(low[u], low[v])', 'After a tree edge: whatever `v` reaches, `u` reaches through it. If `v`\'s component was completed inside the call, `low[v]` equals `disc[v]`, which is later than `disc[u]`, so this changes nothing.'),
        kg(doc_expr(S, 'elif on_stack[v]', 'on_stack[v]', 'The difference from bridge-finding. A visited node **off** the stack is in a finished component that cannot reach back, so the edge is ignored. A plain `visited` test here gives wrong components.'),
           'dsa.scc', 'dsa.low-link'),
        doc_expr(S, 'low[u] = min(low[u], disc[v])', 'min(low[u], disc[v])', '`v` is on the stack, so `v` reaches `u`; this edge closes the loop.'),
        kg(doc_expr(S, 'if low[u] == disc[u]', 'low[u] == disc[u]', '`u` is the **root** of its component: the first of its nodes that DFS reached. Everything above it on the stack is the rest.'),
           'dsa.scc', 'dsa.low-link'),
        doc_block(S, 'while True', 'break', 'Pops down to and including `u`. Every node is pushed once and popped once, so all the pops together cost $O(V)$.'),
        kg(doc('condensation', 'Returns the **condensation** of a directed graph: one node per strongly connected component, and an edge wherever some edge of the graph crosses from one component to another. It is always a DAG. $O(V + E)$.'),
           'dsa.condensation', 'dsa.scc', 'dsa.dag'),
        doc('comp', '`comp[u]` is the number of the component `u` is in: its position in `components`.'),
        doc('members', 'The nodes of component `i`.'),
        doc('i', 'The number of the component being labelled.'),
        kg(doc('dag', 'The condensation as an adjacency list of sets: `dag[c]` holds the components that component `c` has an edge to.'), 'dsa.condensation', 'dsa.dag'),
        kg(doc_expr(S, 'components = tarjan_scc(n, adj)', 'tarjan_scc(n, adj)', 'The components come first. Tarjan numbers them in reverse topological order, so every edge of the condensation will run from a higher number to a lower one.'),
           'dsa.tarjan-scc', 'dsa.condensation'),
        kg(doc_expr(S, 'if comp[u] != comp[v]', 'comp[u] != comp[v]', 'The edge **crosses** components. An edge with both ends in one component vanishes when that component becomes a single node.'),
           'dsa.condensation'),
        doc_expr(S, 'dag[comp[u]].add(comp[v])', 'dag[comp[u]].add(comp[v])', 'The edge between nodes becomes an edge between their components. Several edges can join the same two components; the set keeps one.'),
    ]


def scc_sections():
    S = lambda *a, **k: section(SCC_SOURCE, *a, **k)
    return [
        S('t-init', 'Times, low-links, and a stack of unassigned nodes', 'def tarjan_scc(', 'timer = 0',
          hint='A discovery time and a low-link per node, a stack of nodes with a flag saying who is on it, the list of components, and a counter.'),
        S('t-enter', 'Arrive: stamp the time and push', 'def dfs(u)', 'on_stack[u] = True',
          hint='On arrival set both numbers to the current time, advance the clock, and push the node, marking it on the stack.'),
        S('t-tree', 'A new node: recurse, then take its low-link', 'for v in adj[u]', 'low[u] = min(low[u], low[v])',
          hint='For each outgoing edge to a node not yet reached: recurse, then keep the smaller low-link.'),
        S('t-back', 'A node still on the stack: a way back', 'elif on_stack[v]', 'low[u] = min(low[u], disc[v])',
          hint='An edge to a node still on the stack lowers this node\'s low-link to that node\'s discovery time. An edge to a node off the stack is ignored.'),
        S('t-root', 'The first node of a component: pop it off', 'if low[u] == disc[u]', 'components.append(component)',
          hint='If the low-link still equals the discovery time, pop the stack down to and including this node: that is one component.'),
        S('t-start', 'Search from every node', 'for s in range(n)', 'return components',
          hint='Start a search from every node not yet reached; return the components.'),
        S('c-label', 'Condensation: number every node by its component', 'def condensation(', 'comp[u] = i',
          hint='A second function. Get the components from the first one; then, for each component and each node in it, record the component\'s position in the list as that node\'s number.'),
        S('c-edges', 'Keep the edges that cross components', 'dag = [set()', 'return dag',
          hint='One empty set per component. For every edge whose two ends have different component numbers, add the head\'s number to the tail\'s set. Return the sets.'),
    ]


# ── Kosaraju: two plain searches (finish order, then the reversed graph), on the same graph as Tarjan's run ──
KOS_SOURCE = """def kosaraju_scc(n, adj):
    visited = [False] * n
    order = []  # nodes as their searches finish, earliest first

    def finish(u):
        visited[u] = True
        for v in adj[u]:
            if not visited[v]:
                finish(v)
        order.append(u)  # everything u reaches is done

    for s in range(n):
        if not visited[s]:
            finish(s)

    radj = [[] for _ in range(n)]  # every edge reversed
    for u in range(n):
        for v in adj[u]:
            radj[v].append(u)

    comp = [-1] * n  # each node's component; -1: none yet
    components = []

    def collect(u, component):
        comp[u] = len(components)
        component.append(u)
        for v in radj[u]:
            if comp[v] == -1:
                collect(v, component)

    for s in reversed(order):
        if comp[s] == -1:
            component = []
            collect(s, component)
            components.append(component)
    return components"""


def kosaraju_trace(n, edges):
    """Kosaraju's algorithm. Per frame: phase (1 the first search, 2 reversing, 3 collecting) and passText; s, u, v;
    visited (0/1); order (finish order); oi (the place in order the last loop is at; −1); comp (−1 none) and
    components (as text); cstack (the waiting calls); e0 … (edges still pointing forwards) and r0 … (edges reversed,
    from the node they now leave); test."""
    adj = [sorted(v for a, v in edges if a == u) for u in range(n)]
    L = lambda t, after=None: line_of(KOS_SOURCE, t, after)
    st = {'phase': 1, 'passText': 'pass 1: record finish order', 's': -1, 'u': -1, 'v': -1, 'visited': [0] * n, 'order': [], 'oi': -1,
          'comp': [-1] * n, 'components': [], 'cstack': [], 'test': '',
          **{f'e{i}': list(adj[i]) for i in range(n)}, **{f'r{i}': [] for i in range(n)}}
    trace, emit = recorder(st)
    setl = lambda arr, i, x: [x if k == i else y for k, y in enumerate(st[arr])]
    emit(L('visited = [False] * n'), f'The edges are directed: adj = {adj}. visited[u] will say whether the first search has reached u.')
    emit(L('order = []'), 'order will list the nodes as their searches finish, earliest first. A node finishes when everything it reaches is done.')

    def finish(u):
        st['cstack'] = st['cstack'] + [u]
        st.update(u=u, v=-1, test=''); st['visited'] = setl('visited', u, 1)
        emit(L('visited[u] = True'), f'Reach {u}: visited[{u}] = True.')
        for v in adj[u]:
            st.update(u=u, v=v, test='')
            emit(L('for v in adj[u]', 'def finish'), f'Edge {u} → {v}.')
            new = not st['visited'][v]
            st['test'] = f'not visited[{v}] → {new}'
            emit(L('if not visited[v]'), f'{v} has not been reached: search it first.' if new else f'{v} was already reached: nothing to do.')
            if new:
                emit(L('finish(v)'), f'Call finish({v}).')
                finish(v)
                st.update(u=u, v=v, test='')
                emit(L('finish(v)'), f'finish({v}) has returned to finish({u}).')
        st.update(u=u, v=-1, test=''); st['order'] = st['order'] + [u]
        emit(L('order.append(u)'), f'Everything {u} reaches is done, so {u} finishes: order = {st["order"]}.')
        st['cstack'] = st['cstack'][:-1]

    skipped = False
    for s0 in range(n):
        st.update(s=s0, u=-1, v=-1, test='')
        if st['visited'][s0]:
            if not skipped:
                st['test'] = f'not visited[{s0}] → False'
                emit(L('if not visited[s]'), f'{s0} was reached by the search from 0, as was every other node here. On a directed graph one start may not reach everything, so the loop tries them all.')
                skipped = True
            continue
        st['test'] = f'not visited[{s0}] → True'
        emit(L('if not visited[s]'), f'{s0} has not been reached: start the first search from it.')
        emit(L('finish(s)'), f'Call finish({s0}).')
        finish(s0)
    last = st['order'][-1]
    st.update(s=-1, u=-1, v=-1, test='', phase=2, passText='reverse every edge')
    emit(L('radj = [[] for _ in range(n)]'), f'The node that finished last, {last}, lies in a component that nothing else leads into. Now reverse every edge. Reversing changes nothing about who reaches whom **both ways**, so the components stay the same, but a search can no longer leave a component the way it could before.')
    for u in range(n):
        for v in adj[u]:
            st.update(u=u, v=v)
            st[f'e{u}'] = [x for x in st[f'e{u}'] if x != v]; st[f'r{v}'] = st[f'r{v}'] + [u]
            emit(L('radj[v].append(u)'), f'{u} → {v} becomes {v} → {u}: radj[{v}] = {st[f"r{v}"]}.')
    st.update(u=-1, v=-1, phase=3, passText='pass 2: collect on the reversed graph')
    emit(L('comp = [-1] * n'), 'comp[u] will hold the number of u\'s component; −1 means none yet.')
    emit(L('components = []'), 'The second search runs on the reversed graph and takes its starts from the end of order: latest finish first.')

    def collect(u, members):
        k = len(st['components'])
        st['cstack'] = st['cstack'] + [u]
        st.update(u=u, v=-1, test=''); st['comp'] = setl('comp', u, k)
        emit(L('comp[u] = len(components)'), f'{u} joins component {k + 1}.')
        members.append(u)
        emit(L('component.append(u)'), f'component = {members}.')
        for v in st[f'r{u}']:
            st.update(u=u, v=v, test='')
            emit(L('for v in radj[u]'), f'Reversed edge {u} → {v} (it was {v} → {u}).')
            free = st['comp'][v] == -1
            st['test'] = f'comp[{v}] == -1 → {free}'
            emit(L('if comp[v] == -1'), f'{v} has no component yet: it joins this one.' if free else
                 (f'{v} is already in this component.' if st['comp'][v] == k else
                  f'{v} already belongs to component {st["comp"][v] + 1}, found earlier. The search stops there: this is what keeps it from leaking out of its own component.'))
            if free:
                emit(L('collect(v, component)'), f'Call collect({v}).')
                collect(v, members)
                st.update(u=u, v=v, test='')
        st['cstack'] = st['cstack'][:-1]

    for oi in range(n - 1, -1, -1):
        s0 = st['order'][oi]
        st.update(s=s0, oi=oi, u=-1, v=-1, test='')
        emit(L('for s in reversed(order)'), f'Next start, latest finish first: {s0}.')
        free = st['comp'][s0] == -1
        st['test'] = f'comp[{s0}] == -1 → {free}'
        emit(L('if comp[s] == -1'), f'{s0} has no component yet: it starts a new one.' if free else f'{s0} is already in component {st["comp"][s0] + 1}: skip it.')
        if not free:
            continue
        members = []
        emit(L('component = []'), f'Collect component {len(st["components"]) + 1}.')
        emit(L('collect(s, component)'), f'Call collect({s0}).')
        collect(s0, members)
        st.update(s=s0, u=-1, v=-1, test='')
        st['components'] = st['components'] + [' '.join(map(str, members))]
        emit(L('components.append(component)'), f'Component {len(st["components"])}: {{{", ".join(map(str, sorted(members)))}}}.'
             + (' A single node is a component of its own.' if len(members) == 1 else ' Each of them reaches every other.'))
    st.update(s=-1, oi=-1, u=-1, v=-1, test='')
    comps = ['{' + ', '.join(sorted(c.split())) + '}' for c in st['components']]
    emit(L('return components'), f'{len(comps)} components: {", ".join(comps)}. They come out in **topological order** of the components, sources first, '
         'the opposite of Tarjan\'s. Two plain searches and one reversed graph, with no low-links.')
    return trace, adj


def kosaraju_annotations():
    S = KOS_SOURCE
    return [
        kg(doc('kosaraju_scc', 'Returns the **strongly connected components** of a directed graph, by Kosaraju\'s algorithm: a search for finish order, then a search of the reversed graph in that order. $O(V + E)$.'),
           'dsa.kosaraju', 'dsa.scc', 'dsa.dfs-finish-order'),
        doc('n', 'How many nodes the graph has, numbered `0` to `n - 1`.'),
        doc('adj', 'The adjacency list of a **directed** graph: `adj[u]` holds the nodes `u` has an edge to.'),
        doc('visited', '`visited[u]` is `True` once the first search has reached `u`.'),
        kg(doc('order', 'The nodes in the order their searches **finish**, earliest first. The last one lies in a component no other component leads into.'),
           'dsa.dfs-finish-order', 'dsa.kosaraju'),
        doc('finish', 'The first search: explores everything `u` reaches, then records `u` in `order`.'),
        doc('radj', 'The **reversed graph**: `radj[v]` holds every `u` with an edge `u → v`. It has the same components as the graph.'),
        doc('comp', '`comp[u]` is the number of the component `u` is in; `-1` means none yet, so it doubles as the visited mark of the second search.'),
        doc('components', 'The components found, each a list of nodes, in topological order: sources first.'),
        doc('component', 'The component being collected.'),
        doc('collect', 'The second search, on the reversed graph: everything it reaches that has no component yet joins this one.'),
        doc('u', 'The node this call is exploring.'),
        doc('v', 'A node `u` has an edge to (in `radj`: a node with an edge to `u`).'),
        doc('s', 'A start: each node in turn in the first loop, each node latest finish first in the last.'),
        doc_expr(S, 'order.append(u)', 'order.append(u)', 'Appended **after** the loop, not on arrival: this is finish order, not discovery order.'),
        doc_expr(S, 'radj[v].append(u)', 'radj[v].append(u)', 'The edge `u → v` stored as `v → u`.'),
        kg(doc_expr(S, 'for s in reversed(order)', 'reversed(order)', 'Latest finish first. That start lies in a component with nothing leading in, so on the reversed graph nothing leads out: the search collects exactly that component.'),
           'dsa.kosaraju', 'dsa.dfs-finish-order'),
        doc_expr(S, 'if comp[v] == -1', 'comp[v] == -1', 'A node that already has a component is not entered. Earlier components act as walls, which is why each search stays inside one component.'),
    ]


def kosaraju_sections():
    S = lambda *a, **k: section(KOS_SOURCE, *a, **k)
    return [
        S('k-init', 'A visited flag and a finish list', 'def kosaraju_scc(', 'order = []',
          hint='A visited flag per node, and an empty list that will hold the nodes in the order they finish.'),
        S('k-finish', 'First search: record each node as it finishes', 'def finish(u)', 'order.append(u)',
          hint='A plain depth-first search that marks the node, searches every unvisited neighbour, and only then appends the node to the list.'),
        S('k-starts', 'Run it from every node', 'for s in range(n)', 'finish(s)',
          hint='Start the first search from every node not yet visited.'),
        S('k-reverse', 'Reverse every edge', 'radj = [[]', 'radj[v].append(u)',
          hint='Build a second adjacency list in which each edge points the other way.'),
        S('k-comp', 'A component number per node', 'comp = [-1] * n', 'components = []',
          hint='A component number per node, −1 for none yet, and the list of components.'),
        S('k-collect', 'Second search: gather one component', 'def collect(u, component)', 'collect(v, component)',
          hint='A depth-first search on the reversed graph: number the node, add it to the component, and go on to every neighbour that has no number yet.'),
        S('k-order', 'Start from the latest finish', 'for s in reversed(order)', 'return components',
          hint='Take the nodes latest finish first; each one with no component yet starts a new component and collects it. Return the components.'),
    ]


def kosaraju_step():
    """The scene's first step: Kosaraju's run, with its own code file. Returns the step and its trace."""
    n = SCC_N
    trace, adj = kosaraju_trace(n, SCC_EDGES)
    L = lambda t, after=None: line_of(KOS_SOURCE, t, after)
    k = lambda col: f"dataTable('kosaraju', frame, '{col}')"
    current = f"idx == {k('u')} and to == {k('v')}"
    comp = f"arrayAt({k('comp')}, idx)"
    # The same colour for the same component as in Tarjan's step, which finds them in the opposite order.
    comp_color = lambda c: f"({c} == 0 ? '{SCC_PALETTE[2]}' : ({c} == 1 ? '{SCC_PALETTE[1]}' : '{SCC_PALETTE[0]}'))"
    lbl = lambda id, text, connect, line: {**label(id, text, connect, line, 'kosaraju'), 'textExpr': text}
    codeFiles.append({'id': 'kosaraju', 'path': 'graphs/kosaraju_scc.py', 'language': 'python', 'source': KOS_SOURCE,
                      'sections': cover_lines(KOS_SOURCE, kosaraju_sections()), 'annotations': kosaraju_annotations(),
                      'locations': [{'line': f['line'], 'scene': 'scc', 'step': 'kosaraju', 'snapshot': i, 'label': f"Kosaraju: two searches · {f['message']}"}
                                    for i, f in enumerate(trace)]})
    elements = [
        # Gold: the running call. Pink: its waiting callers. Grey: finished by the first search. In the second search a
        # node without a component yet is dim, and a component takes its colour.
        # Edges point forwards until they are reversed, then they are redrawn the other way in purple.
        {'id': 'graph', 'type': 'graph', 'label': 'graph', 'lengthExpr': str(n), 'valueExpr': 'idx',
         'positionExpr': ["dataTable('sccNodes', idx, 'x')", "dataTable('sccNodes', idx, 'y')", '0'],
         'nodeShape': 'rect', 'nodeWidth': 0.8, 'nodeHeight': 0.8, 'nodeCornerRadius': 0.4, 'valueLabel': 'inside', 'showIndices': False,
         'colorExpr': f"idx == {k('u')} ? '{GOLD}' : ({comp} >= 0 ? {comp_color(comp)} : (keyIndex({k('cstack')}, idx) >= 0 ? '#e67db0' : "
                      f"(({k('phase')} == 1 and keyIndex({k('order')}, idx) >= 0) ? '{GREY}' : ({k('phase')} == 3 ? '#56657a' : ''))))",
         # A node's place in the finish order, once it has one.
         'badgeExpr': f"keyIndex({k('order')}, idx) >= 0 ? concat('#', keyIndex({k('order')}, idx) + 1) : ''",
         'connectTo': [
             {'indexExpr': "dataTable('kosaraju', frame, concat('e', idx))", 'pinned': True, 'arrow': True, 'bendExpr': '0', 'color': '#5a6b80',
              'colorExpr': f"{current} ? '{GOLD}' : ''", 'widthExpr': f"{current} ? 3 : 1.4", 'highlightExpr': current},
             {'indexExpr': "dataTable('kosaraju', frame, concat('r', idx))", 'pinned': True, 'arrow': True, 'bendExpr': '0', 'color': BR_PURPLE,
              'colorExpr': f"({current} and {k('phase')} == 3) ? '{GOLD}' : ''",
              'widthExpr': f"(({current} and {k('phase')} == 3) or (to == {k('u')} and idx == {k('v')} and {k('phase')} == 2)) ? 3 : 1.6",
              'highlightExpr': f"({current} and {k('phase')} == 3) or (to == {k('u')} and idx == {k('v')} and {k('phase')} == 2)"}]},
        {'id': 'order', 'type': 'array', 'label': 'order', 'codeSymbol': 'order', 'labelSide': 'left', 'origin': [3.9, 3.4, 0], 'cellSize': 0.85,
         'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane',
         'lengthExpr': f"arrayCount({k('order')})", 'valueExpr': f"arrayAt({k('order')}, idx)",
         'highlightExpr': f"idx == {k('oi')} or (idx == arrayCount({k('order')}) - 1 and {k('line')} == {L('order.append(u)')})",
         'markers': [{'type': 'step_marker', 'indexName': 's', 'indexExpr': k('oi'), 'valueExpr': k('s'), 'visibleExpr': f"{k('oi')} >= 0", 'color': GOLD}]},
        {'id': 'components', 'type': 'array', 'label': 'components', 'codeSymbol': 'components', 'labelSide': 'left', 'itemType': 'text', 'origin': [5.6, 1.5, 0],
         'cellSize': 1.7, 'fontSize': 15, 'axisLabels': 'plane', 'showIndices': False,
         'lengthExpr': f"arrayCount({k('components')})", 'valueExpr': f"arrayAt({k('components')}, idx)",
         'colorExpr': comp_color('idx'),
         'highlightExpr': f"idx == arrayCount({k('components')}) - 1 and {k('line')} == {L('components.append(component)')}"},
        {'id': 'call-stack', 'type': 'stack', 'arrayLayout': 'horizontal', 'label': 'call stack', 'origin': [5.6, -0.4, 0], 'cellSize': 0.95,
         'showTop': False, 'containerColor': '#e67db0', 'fontSize': 14, 'axisLabels': 'plane', 'color': '#e67db0',
         'lengthExpr': f"arrayCount({k('cstack')})", 'valueExpr': f"arrayAt({k('cstack')}, idx)",
         'highlightExpr': f"idx == arrayCount({k('cstack')}) - 1"},
        lbl('pass', k('passText'), None, None),
        lbl('s', f"{k('s')} < 0 ? 's: —' : concat('s = ', {k('s')})", ['graph', k('s')], L('for s in range(n)')),
        lbl('u', f"{k('u')} < 0 ? 'u: —' : concat('u = ', {k('u')})", ['graph', k('u')], L('def finish(u)')),
        lbl('v', f"{k('v')} < 0 ? 'v: —' : concat('v = ', {k('v')})", ['graph', k('v')], L('for v in adj[u]', 'def finish')),
        {**lbl('test', f"equalText({k('test')}, '') ? '—' : {k('test')}", None, L('if not visited[v]')), 'highlightExpr': f"not equalText({k('test')}, '')"},
    ]
    step = {'id': 'kosaraju', 'title': 'Kosaraju: two searches and a reversed graph', 'description': 'Search for finish order, reverse the edges, search again.',
            'descriptionExpr': k('message'),
            'sliders': [{'id': 'frame', 'label': 'Execution state', 'min': 0, 'max': len(trace) - 1, 'step': 1, 'default': 0}],
            'codeRef': code_ref('kosaraju', 'kosaraju', None, trace), 'add': elements}
    return step, trace


# Where each component's node sits, in the order Tarjan's run finds them: {6}, {3, 4, 5}, {0, 1, 2}.
CON_POS = [(6.5, 1.0), (8.4, 3.4), (4.6, 3.4)]


def tarjan_components(n, adj):
    """What the lesson's own tarjan_scc returns: the input of the condensation step."""
    scope = {}
    exec(SCC_SOURCE, scope)
    return scope['tarjan_scc'](n, adj)


def condensation_trace(n, edges):
    """Builds the condensation from Tarjan's components. Per frame: i, u, v; comp (−1 none); dagN (how many nodes
    the condensation has yet); d0 … (its edges) and dagText (each set as text); ci, cj (the edge just added; −1);
    e0 … (the graph's edges not found crossing) and x0 … (those found crossing); test."""
    adj = [sorted(v for a, v in edges if a == u) for u in range(n)]
    components = tarjan_components(n, adj)
    m = len(components)
    L = lambda t: line_of(SCC_SOURCE, t, 'def condensation')
    st = {'i': -1, 'u': -1, 'v': -1, 'comp': [-1] * n, 'dagN': 0, 'dagText': [], 'ci': -1, 'cj': -1, 'test': '',
          **{f'd{i}': [] for i in range(m)}, **{f'e{i}': list(adj[i]) for i in range(n)}, **{f'x{i}': [] for i in range(n)}}
    trace, emit = recorder(st)
    name = lambda c: '{' + ', '.join(map(str, sorted(components[c]))) + '}'
    emit(L('components = tarjan_scc(n, adj)'), f'The condensation starts from the components, so it calls tarjan_scc: the run of the previous step. It returns {components}.')
    emit(L('comp = [-1] * n'), 'comp[u] will hold the number of the component u is in.')
    comp = [-1] * n
    for i, members in enumerate(components):
        st.update(i=i, u=-1)
        emit(L('for i, members in enumerate(components)'), f'Component {i} is {name(i)}.')
        for u in members:
            comp[u] = i
            st.update(u=u, comp=list(comp))
            emit(L('comp[u] = i'), f'comp[{u}] = {i}.')
    st.update(i=-1, u=-1, dagN=m, dagText=['{}'] * m)
    emit(L('dag = [set() for _ in components]'), f'The condensation gets one node per component, {m} here, and no edges yet. dag[c] will be the set of components that c has an edge to.')
    dag = [set() for _ in range(m)]
    for u in range(n):
        for v in adj[u]:
            st.update(u=u, v=v, test='', ci=-1, cj=-1)
            emit(L('for v in adj[u]'), f'Edge {u} → {v}.')
            cross = comp[u] != comp[v]
            st['test'] = f'comp[{u}] != comp[{v}] → {cross}'
            emit(L('if comp[u] != comp[v]'), f'{u} is in component {comp[u]} and {v} is in component {comp[v]}: the edge crosses, so the condensation gets it.' if cross else
                 f'Both ends are in component {comp[u]}: the edge stays inside it and disappears when the component shrinks to one node.')
            if cross:
                dag[comp[u]].add(comp[v])
                st[f'e{u}'] = [x for x in st[f'e{u}'] if x != v]; st[f'x{u}'] = st[f'x{u}'] + [v]
                st[f'd{comp[u]}'] = sorted(dag[comp[u]])
                st.update(ci=comp[u], cj=comp[v], dagText=['{' + ', '.join(map(str, sorted(d))) + '}' for d in dag])
                emit(L('dag[comp[u]].add(comp[v])'), f'{name(comp[u])} → {name(comp[v])}: dag[{comp[u]}] = {st["dagText"][comp[u]]}. Because it is a set, a second edge between the same two components would add nothing.')
    st.update(u=-1, v=-1, test='', ci=-1, cj=-1)
    crossing = sum(len(d) for d in dag)
    emit(L('return dag'), f'{m} nodes and {crossing} edges, from {n} nodes and {len(edges)} edges. No cycle is left: a cycle through two components would have made them one. '
         'Every edge points from a higher component number to a lower one, because Tarjan numbers the components in **reverse topological order**.')
    return trace, adj, components


def condensation_step():
    """The scene's third step: the components shrink to single nodes, by a second function in Tarjan's file that
    calls it. Returns the step and the tables it reads."""
    n = SCC_N
    trace, adj, components = condensation_trace(n, SCC_EDGES)
    m = len(components)
    L = lambda t: line_of(SCC_SOURCE, t, 'def condensation')
    k = lambda col: f"dataTable('condense', frame, '{col}')"
    current = f"idx == {k('u')} and to == {k('v')}"
    added = f"idx == {k('ci')} and to == {k('cj')}"
    comp = f"arrayAt({k('comp')}, idx)"
    # The colours of Tarjan's step, whose component numbers these are.
    comp_color = lambda c: f"({c} == 0 ? '{SCC_PALETTE[0]}' : ({c} == 1 ? '{SCC_PALETTE[1]}' : '{SCC_PALETTE[2]}'))"
    lbl = lambda id, text, connect, line: {**label(id, text, connect, line, 'scc'), 'textExpr': text}
    # Tarjan's file, registered by the scene, gains this step's lines.
    next(f for f in codeFiles if f['id'] == 'scc')['locations'] += [
        {'line': f['line'], 'scene': 'scc', 'step': 'condensation', 'snapshot': i, 'label': f"Condensation: one node per component · {f['message']}"}
        for i, f in enumerate(trace)]
    elements = [
        # A node takes its component's colour once it is numbered. An edge found crossing turns purple.
        {'id': 'graph', 'type': 'graph', 'label': 'graph', 'lengthExpr': str(n), 'valueExpr': 'idx',
         'positionExpr': ["dataTable('sccNodes', idx, 'x')", "dataTable('sccNodes', idx, 'y')", '0'],
         'nodeShape': 'rect', 'nodeWidth': 0.8, 'nodeHeight': 0.8, 'nodeCornerRadius': 0.4, 'valueLabel': 'inside', 'showIndices': False,
         'colorExpr': f"{comp} >= 0 ? {comp_color(comp)} : ''",
         'highlightExpr': f"idx == {k('u')} or (idx == {k('v')} and {k('v')} >= 0)",
         'connectTo': [
             {'indexExpr': "dataTable('condense', frame, concat('e', idx))", 'pinned': True, 'arrow': True, 'bendExpr': '0', 'color': '#5a6b80',
              'colorExpr': f"{current} ? '{GOLD}' : ''", 'widthExpr': f"{current} ? 3 : 1.4", 'highlightExpr': current},
             {'indexExpr': "dataTable('condense', frame, concat('x', idx))", 'pinned': True, 'arrow': True, 'bendExpr': '0', 'color': BR_PURPLE,
              'colorExpr': f"{current} ? '{GOLD}' : ''", 'widthExpr': f"{current} ? 3 : 2.2", 'highlightExpr': current}]},
        # The condensation: it has no nodes until the code creates them, and gains an edge for each crossing edge.
        {'id': 'dag-graph', 'type': 'graph', 'label': 'condensation', 'lengthExpr': k('dagN'), 'itemType': 'text',
         'valueExpr': "dataTable('dagNodes', idx, 'name')",
         'positionExpr': ["dataTable('dagNodes', idx, 'x')", "dataTable('dagNodes', idx, 'y')", '0'],
         'nodeShape': 'rect', 'nodeWidth': 2.0, 'nodeHeight': 0.9, 'nodeCornerRadius': 0.45, 'valueLabel': 'inside', 'showIndices': False,
         'colorExpr': comp_color('idx'), 'highlightExpr': f"idx == {k('ci')} or idx == {k('cj')}",
         'connectTo': [
             {'indexExpr': "dataTable('condense', frame, concat('d', idx))", 'pinned': True, 'arrow': True, 'bendExpr': '0', 'color': BR_PURPLE,
              'colorExpr': f"{added} ? '{GOLD}' : ''", 'widthExpr': f"{added} ? 3 : 2.2", 'highlightExpr': added}]},
        {'id': 'comp', 'type': 'array', 'label': 'comp', 'codeSymbol': 'comp', 'labelSide': 'left', 'origin': [-4.4, -1.6, 0], 'cellSize': 1.15,
         'itemType': 'text', 'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane', 'lengthExpr': str(n),
         'valueExpr': f"{comp} < 0 ? '·' : concat({comp})", 'colorExpr': f"{comp} >= 0 ? {comp_color(comp)} : ''",
         'highlightExpr': f"idx == {k('u')} or (idx == {k('v')} and {k('v')} >= 0)"},
        {'id': 'components', 'type': 'array', 'label': 'components', 'codeSymbol': 'components', 'labelSide': 'left', 'itemType': 'text', 'origin': [-2.6, -3.4, 0],
         'cellSize': 1.7, 'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane',
         'lengthExpr': str(m), 'valueExpr': "dataTable('dagNodes', idx, 'members')", 'colorExpr': comp_color('idx'),
         'highlightExpr': f"idx == {k('i')}"},
        {'id': 'dag', 'type': 'array', 'label': 'dag', 'codeSymbol': 'dag', 'labelSide': 'left', 'itemType': 'text', 'origin': [5.6, -1.0, 0],
         'cellSize': 1.7, 'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane',
         'lengthExpr': f"arrayCount({k('dagText')})", 'valueExpr': f"arrayAt({k('dagText')}, idx)", 'colorExpr': comp_color('idx'),
         'highlightExpr': f"idx == {k('ci')}"},
        lbl('i', f"{k('i')} < 0 ? 'i: —' : concat('i = ', {k('i')})", None, L('for i, members in enumerate(components)')),
        lbl('u', f"{k('u')} < 0 ? 'u: —' : concat('u = ', {k('u')})", ['graph', k('u')], L('for u in range(n)')),
        lbl('v', f"{k('v')} < 0 ? 'v: —' : concat('v = ', {k('v')})", ['graph', k('v')], L('for v in adj[u]')),
        {**lbl('test', f"equalText({k('test')}, '') ? '—' : {k('test')}", None, L('if comp[u] != comp[v]')), 'highlightExpr': f"not equalText({k('test')}, '')"},
    ]
    step = {'id': 'condensation', 'title': 'Condensation: one node per component', 'description': 'Number the nodes by component, then keep the edges that cross.',
            'descriptionExpr': k('message'), 'remove': [{'id': '*'}, {'type': 'slider'}],
            'sliders': [{'id': 'frame', 'label': 'Execution state', 'min': 0, 'max': len(trace) - 1, 'step': 1, 'default': 0}],
            'codeRef': code_ref('scc', 'condense', None, trace), 'add': elements}
    tables = {'condense': trace,
              'dagNodes': [{'x': x, 'y': y, 'name': '{' + ', '.join(map(str, sorted(c))) + '}', 'members': ' '.join(map(str, c))}
                           for (x, y), c in zip(CON_POS, components)]}
    return step, tables


def scc_scene(header):
    n = SCC_N
    trace, adj = scc_trace(n, SCC_EDGES)
    L = lambda t: line_of(SCC_SOURCE, t)
    current = f"idx == {tr('u')} and to == {tr('v')}"
    comp = f"arrayAt({tr('comp')}, idx)"
    comp_color = f"({comp} == 0 ? '{SCC_PALETTE[0]}' : ({comp} == 1 ? '{SCC_PALETTE[1]}' : '{SCC_PALETTE[2]}'))"
    num = lambda col: f"arrayAt({tr(col)}, idx) < 0 ? '·' : concat(arrayAt({tr(col)}, idx))"
    row = lambda id, y, color, extra: {
        'id': id, 'type': 'array', 'label': id, 'codeSymbol': id, 'labelSide': 'left', 'origin': [-4.4, y, 0], 'cellSize': 1.15,
        'itemType': 'text', 'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane', 'lengthExpr': str(n), 'valueExpr': num(id),
        'colorExpr': f"arrayAt({tr(id)}, idx) >= 0 ? '{color}' : ''", **extra}
    elements = [
        # Gold: the running call. Pink: on the stack, no component yet. A finished component takes its own colour.
        {'id': 'graph', 'type': 'graph', 'label': 'graph', 'lengthExpr': str(n), 'valueExpr': 'idx',
         'positionExpr': ["dataTable('sccNodes', idx, 'x')", "dataTable('sccNodes', idx, 'y')", '0'],
         'nodeShape': 'rect', 'nodeWidth': 0.8, 'nodeHeight': 0.8, 'nodeCornerRadius': 0.4, 'valueLabel': 'inside', 'showIndices': False,
         'colorExpr': f"idx == {tr('u')} ? '{GOLD}' : ({comp} >= 0 ? {comp_color} : (arrayAt({tr('onStack')}, idx) == 1 ? '#e67db0' : ''))",
         'connectTo': [
             {'indexExpr': "dataTable('sccNodes', idx, 'adj')", 'pinned': True, 'arrow': True, 'bendExpr': '0', 'color': '#5a6b80',
              'colorExpr': f"{current} ? '{GOLD}' : ''", 'widthExpr': f"{current} ? 3 : 1.4", 'highlightExpr': current}]},
        {'id': 'adj-u', 'type': 'array', 'label': 'adj[u]', 'codeSymbol': 'adj[u]', 'labelSide': 'left', 'origin': [4.6, 3.4, 0], 'cellSize': 1.1,
         'fontSize': 16, 'indexFontSize': 10, 'axisLabels': 'plane',
         'lengthExpr': f"arrayCount({tr('adjU')})", 'valueExpr': f"arrayAt({tr('adjU')}, idx)",
         'highlightExpr': f"idx == {tr('vi')}",
         'connectTo': {'object': 'graph', 'indexExpr': 'value', 'pinned': True, 'arrow': True, 'color': '#8aa0b8',
                       'highlightExpr': f"idx == {tr('vi')}"},
         'markers': [{'type': 'step_marker', 'indexName': 'v', 'indexExpr': tr('vi'), 'valueExpr': tr('v'), 'visibleExpr': f"{tr('vi')} >= 0", 'color': GOLD}]},
        {'id': 'components', 'type': 'array', 'label': 'components', 'codeSymbol': 'components', 'labelSide': 'left', 'itemType': 'text', 'origin': [5.6, 1.5, 0],
         'cellSize': 1.7, 'fontSize': 15, 'axisLabels': 'plane', 'showIndices': False,
         'lengthExpr': f"arrayCount({tr('components')})", 'valueExpr': f"arrayAt({tr('components')}, idx)",
         'colorExpr': f"idx == 0 ? '{SCC_PALETTE[0]}' : (idx == 1 ? '{SCC_PALETTE[1]}' : '{SCC_PALETTE[2]}')",
         'highlightExpr': f"idx == arrayCount({tr('components')}) - 1 and {tr('line')} == {L('components.append(component)')}"},
        {'id': 'call-stack', 'type': 'stack', 'arrayLayout': 'horizontal', 'label': 'call stack', 'origin': [5.6, -0.4, 0], 'cellSize': 0.95,
         'showTop': False, 'containerColor': '#8aa0b8', 'fontSize': 14, 'axisLabels': 'plane', 'color': '#8aa0b8',
         'lengthExpr': f"arrayCount({tr('cstack')})", 'valueExpr': f"arrayAt({tr('cstack')}, idx)",
         'highlightExpr': f"idx == arrayCount({tr('cstack')}) - 1"},
        row('disc', -1.3, '#6ea8e0', {'highlightExpr': f"(idx == {tr('u')} and {tr('line')} == {L('if low[u] == disc[u]')}) or (idx == {tr('v')} and {tr('line')} == {L('low[u] = min(low[u], disc[v])')})"}),
        row('low', -2.6, '#e5a65c', {'highlightExpr': f"idx == {tr('lowHit')} or (idx == {tr('u')} and {tr('line')} == {L('if low[u] == disc[u]')}) or (idx == {tr('v')} and {tr('line')} == {L('low[u] = min(low[u], low[v])')})"}),
        {'id': 'stack', 'type': 'stack', 'arrayLayout': 'horizontal', 'label': 'stack', 'codeSymbol': 'stack', 'origin': [-4.4, -4.0, 0], 'cellSize': 1.15,
         'showTop': False, 'containerColor': '#e67db0', 'fontSize': 15, 'axisLabels': 'plane', 'color': '#e67db0',
         'lengthExpr': f"arrayCount({tr('stack')})", 'valueExpr': f"arrayAt({tr('stack')}, idx)",
         'highlightExpr': f"idx == arrayCount({tr('stack')}) - 1"},
        label('u', f"{tr('u')} < 0 ? 'u: —' : concat('u = ', {tr('u')})", ['graph', tr('u')], L('def dfs(u)'), 'scc'),
        label('v', f"{tr('v')} < 0 ? 'v: —' : concat('v = ', {tr('v')})", ['graph', tr('v')], L('for v in adj[u]'), 'scc'),
        label('w', f"{tr('w')} < 0 ? 'w: —' : concat('w = ', {tr('w')})", ['graph', tr('w')], L('w = stack.pop()'), 'scc'),
        label('timer', f"concat('timer = ', {tr('timer')})", None, L('timer += 1'), 'scc'),
        {**label('test', f"equalText({tr('test')}, '') ? '—' : {tr('test')}", None, L('if low[u] == disc[u]'), 'scc'),
         'highlightExpr': f"not equalText({tr('test')}, '')"},
    ]
    scene = run_scene('scc', 'Mutual reachability (strongly connected components)', header, """**Signal:** a **directed** graph and groups in which everyone reaches everyone: mutual dependencies, cycles of imports, "can every city reach every other", or shrinking a graph with cycles into a DAG so that topological order or DP applies.

In an undirected graph, "connected" is simple: a search from any node finds its whole piece. With directions it splits in two: `u` may reach `v` without `v` reaching `u`. A **strongly connected component** (SCC) is a largest set of nodes that all reach each other. Every node is in exactly one; a node on no cycle is a component of its own.

The scene shows two algorithms on the same graph (two cycles, 0 → 1 → 2 → 0 and 3 → 4 → 5 → 3, joined by 1 → 3, and node 6 with edges in from both). **Kosaraju's** comes first because it needs nothing beyond a plain DFS; **Tarjan's** does the job in one pass.

**Kosaraju's algorithm (first step)** is two plain searches:

1. **Search the graph and record finish order.** A node finishes when everything it reaches is done, so the node that finishes **last** lies in a component that no other component leads into.
2. **Reverse every edge.** Mutual reachability does not care about direction, so the components are unchanged. But a component nothing led into is now one nothing leads **out of**.
3. **Search the reversed graph, latest finish first.** The first search starts in that sealed component and collects exactly it. Each later search is walled in by the components already numbered, so it too collects exactly one.

The components come out in topological order, sources first. It is easy to remember and has no low-links, at the price of two passes and a second copy of the graph. **Watch for:** the edges flipping one at a time, then 3 looking at 1 in the second search and stopping, because 1 already has a component.

**Tarjan's algorithm (second step)** is the bridge-finding DFS with one addition: a **stack** of nodes that have been reached but not yet placed in a component.

- On arrival, stamp `disc[u] = low[u]` and **push** `u`.
- A **tree edge** to a new node: recurse, then `low[u] = min(low[u], low[v])`.
- An edge to a node **on the stack**: that node came earlier and led here, so it reaches `u`; with this edge they reach each other. `low[u] = min(low[u], disc[v])`.
- An edge to a node **off the stack**: ignore it. That node's component is finished and it cannot reach back.
- When the loop ends, **`low[u] == disc[u]`** means nothing below `u` climbs above it: `u` is the first node of its component, and the rest of the component is exactly what sits above `u` on the stack. Pop down to `u`.

**The stack is not the call stack.** A node stays on it after its call returns, until the first node of its component finishes. Watch 2 in this run: `dfs(2)` returns, but 2 waits on the stack until `dfs(0)` ends.

**Tarjan's run:** node 6 finishes first, alone. When 5 later looks at 6, it is off the stack and the edge is ignored: the frame to watch. Then {3, 4, 5} comes off, then {0, 1, 2}.

**The order they come out in** is a reverse topological order of the components: the one with no edges leaving it first. Shrink each component to a single node and what remains, the **condensation**, is always a DAG.

**Building the condensation (third step)** is a second function in Tarjan's file. It calls `tarjan_scc` for the components (Kosaraju's would do as well) and then needs one pass over the edges:

1. **Number every node by its component:** `comp[u]`.
2. **Keep an edge `u → v` only when `comp[u] != comp[v]`,** as the edge `comp[u] → comp[v]`. An edge inside a component disappears with it.
3. **Collect them in a set,** since several edges can join the same two components.

It is also called the **component graph**. It cannot contain a cycle: a cycle through two components would make their nodes mutually reachable, so they would have been one component. That is what makes it useful: topological order and DP over a DAG now apply to a graph that had cycles. **Watch for:** the three edges that turn purple, and the six that do not.

**Pitfalls:**
- **Testing `visited` instead of `on_stack`.** An edge into a finished component would pull `low[u]` down and merge components that are not mutually reachable.
- **Popping when the call returns.** Pop only at the root of a component.
- **Using it on an undirected graph.** There every connected piece is one component; a plain DFS or union-find is the tool.

**Cost:** O(V + E) time, O(V) space.

**Practice:** Course Schedule (a cycle exists exactly when some component has more than one node, or a self-loop), Critical Connections in a Network (the undirected cousin), Maximum Employees to Be Invited to a Meeting, Minimum Edge Reversals / "make the graph strongly connected" problems on the condensation.""",
        'Explain strongly connected components and Tarjan\'s algorithm: the stack of unassigned nodes, why an edge to a node on the stack lowers low[u] and an edge to a node off the stack is ignored, and why low[u] == disc[u] marks the first node of a component. Ask the learner to predict which nodes are popped, and what would go wrong with a plain visited test. In the first step (Kosaraju), ask why the node that finishes last is a safe place to start the second search, what reversing the edges changes and what it leaves alone, and why a search on the reversed graph cannot leak into a component already numbered. Then compare the two: Kosaraju is two plain passes and a reversed copy, Tarjan one pass with low-links, and they report the components in opposite orders. Compare both with bridge-finding. In the third step (the condensation), ask which edges survive and why, why a set is used, and why the result can never contain a cycle; ask what it is good for (topological order and DP on a graph that had cycles).',
        'tarjan_scc.py', SCC_SOURCE, trace, elements, sections=scc_sections(), annotations=scc_annotations(),
        data={'sccNodes': [{'x': x, 'y': y, 'adj': a} for (x, y), a in zip(SCC_POS, adj)]}, call_entry=line_of(SCC_SOURCE, 'def dfs(u)'),
        first={'title': 'Tarjan: one DFS and a stack', 'description': 'Two cycles and a sink: which nodes reach each other?'},
        names={'on_stack': tr('onStack')})   # recorded as onStack, 0/1
    # Kosaraju's run comes first: it needs nothing beyond a plain DFS. Tarjan's step then clears the view for its own
    # run and names its own code file, which was the scene's.
    first, kosaraju = kosaraju_step()
    tarjan = scene['steps'][0]
    tarjan.update(remove=[{'id': '*'}, {'type': 'slider'}], codeRef=scene['codeRef'])
    # Last, the components Tarjan's run returned shrink to single nodes.
    third, tables = condensation_step()
    scene['steps'] = [first, tarjan, third]
    scene['codeRef'] = first['codeRef']
    scene['description'] = kosaraju[0]['message']
    scene['data']['kosaraju'] = kosaraju
    scene['data'].update(tables)
    return scene


# ── Euler path: Hierholzer's walk on a directed graph where the first walk gets stuck with edges unused ──
EUL_SOURCE = """def euler_path(n, edges):
    adj = [[] for _ in range(n)]
    diff = [0] * n  # out-degree minus in-degree
    for u, v in edges:
        adj[u].append(v)
        diff[u] += 1
        diff[v] -= 1
    start = 0
    for u in range(n):
        if diff[u] == 1:
            start = u  # one more edge out than in

    path = []

    def walk(u):
        while adj[u]:
            v = adj[u].pop()  # use this edge; it is gone
            walk(v)
        path.append(u)  # no edge left out of u

    walk(start)
    if len(path) != len(edges) + 1:
        return []  # some edge was never reached
    return path[::-1]"""
# Two triangles (0 1 2 and 3 5 6) joined by 0 → 3, and a dead end 3 → 4. The walk reaches 4 with the first triangle unused.
EUL_N, EUL_EDGES = 7, [(0, 1), (1, 2), (2, 0), (0, 3), (3, 4), (3, 5), (5, 6), (6, 3)]
EUL_POS = [(-4.0, 2.5), (-5.8, 3.6), (-5.8, 1.4), (-1.8, 2.5), (-0.6, 1.0), (-0.6, 4.0), (0.8, 2.5)]


def euler_trace(n, edges):
    """Hierholzer's algorithm. Per frame: u, v (the running call's node and the edge end just taken; −1 none); eu, ev
    (the edge being added or used); diff; adjU (what is left of adj[u]); used0 … (per node, the edge ends used so
    far); ord0 … (per node, aligned with its full list: the edge's place in the final path, '' until the end);
    stack and calls; path; start; test; scan (the node the start loop checks; u too, while it runs); adj (what is
    left of every list)."""
    full = [[v for a, v in edges if a == u] for u in range(n)]
    L = lambda t: line_of(EUL_SOURCE, t)
    st = {'u': -1, 'v': -1, 'eu': -1, 'ev': -1, 'diff': [0] * n, 'adjU': [], 'stack': [], 'calls': [], 'path': [], 'start': -1, 'test': '',
          'scan': -1, **{f'used{i}': [] for i in range(n)}, **{f'ord{i}': [''] * len(full[i]) for i in range(n)}, 'adj': [[] for _ in range(n)]}
    trace, emit0 = recorder(st)
    def emit(line, message):
        st['adj'] = [list(a) for a in adj]   # the code's adj: what is left of every list
        emit0(line, message)
    adj = [[] for _ in range(n)]
    emit(L('adj = [[] for _ in range(n)]'), f'An Euler path uses every edge exactly once. The {len(edges)} edges are directed. First build the lists.')
    emit(L('diff = [0] * n'), 'diff[u] will be out-degree minus in-degree: how many more edges leave u than enter it.')
    for u, v in edges:
        adj[u].append(v)
        d = list(st['diff']); d[u] += 1; d[v] -= 1
        st.update(eu=u, ev=v, diff=d)
        emit(L('adj[u].append(v)'), f'Edge {u} → {v}: adj[{u}] = {adj[u]}; one more out of {u} (diff {d[u]:+d}), one more into {v} (diff {d[v]:+d}).')
    st.update(eu=-1, ev=-1)
    st['start'] = 0
    emit(L('start = 0'), f'diff = {st["diff"]}. A path that uses every edge enters and leaves each node equally often, except that it leaves its first node once more and enters its last once more. '
         'If every diff is 0, any node with an edge can start (and the path is a circuit).')
    for u in range(n):
        st.update(scan=u, u=u)   # the loop's u, which the check reads
        if st['diff'][u] == 1:
            st['test'] = f'diff[{u}] == 1 → True'
            emit(L('if diff[u] == 1'), f'diff[{u}] = +1: one more edge out than in. The path must start at {u}.')
            st['start'] = u
            emit(L('start = u'), f'start = {u}.')
        elif st['diff'][u] == -1:
            st['test'] = f'diff[{u}] == 1 → False'
            emit(L('if diff[u] == 1'), f'diff[{u}] = −1: one more edge in than out. The path must end at {u}.')
    st.update(scan=-1, u=-1, test='')
    emit(L('path = []'), f'Exactly one +1 and one −1, all others 0: a path can exist. It starts at {st["start"]}.')

    def walk(u, site):
        st['stack'] = st['stack'] + [u]; st['calls'] = st['calls'] + [site]
        st.update(u=u, v=-1, adjU=adj[u], test='')
        while True:
            st.update(u=u, adjU=list(adj[u]))
            st['test'] = f'adj[{u}] = {adj[u]} → {bool(adj[u])}'
            if not adj[u]:
                emit(L('while adj[u]'), f'No unused edge leaves {u}: the walk is stuck here.')
                break
            emit(L('while adj[u]'), f'{u} still has {len(adj[u])} unused edge{"s" if len(adj[u]) > 1 else ""}: {", ".join(f"{u} → {x}" for x in adj[u])}.')
            v = adj[u].pop()
            st[f'used{u}'] = st[f'used{u}'] + [v]
            st.update(v=v, eu=u, ev=v, adjU=list(adj[u]), test='')
            emit(L('v = adj[u].pop()'), f'Take {u} → {v} and remove it: an edge is used once.')
            emit(L('walk(v)'), f'Call walk({v}).')
            walk(v, L('walk(v)'))
            st.update(u=u, v=v, eu=u, ev=v, adjU=list(adj[u]), test='')
            emit(L('walk(v)'), f'walk({v}) has returned to walk({u}). ' + (f'{u} still has an unused edge: a detour that starts and ends at {u}, to be walked before {u} is written down.'
                                                                      if adj[u] else f'Nothing is left at {u}.'))
        st['path'] = st['path'] + [u]
        st.update(v=-1, eu=-1, ev=-1)
        emit(L('path.append(u)'), f'Write {u} down: path = {st["path"]}. A node is written only when it is stuck, so the path is built **from its end backwards**.')
        st['stack'] = st['stack'][:-1]; st['calls'] = st['calls'][:-1]

    emit(L('walk(start)'), f'Call walk({st["start"]}).')
    walk(st['start'], L('walk(start)'))
    st.update(u=-1, v=-1, adjU=[], eu=-1, ev=-1)
    st['test'] = f'len(path) != len(edges) + 1: {len(st["path"])} != {len(edges) + 1} → {len(st["path"]) != len(edges) + 1}'
    emit(L('if len(path) != len(edges) + 1'), f'{len(edges)} edges make a path of {len(edges) + 1} nodes, and path has {len(st["path"])}: every edge was used. '
         'A shorter path would mean some edges were out of reach.')
    order = st['path'][::-1]
    seen = [0] * n
    for k in range(len(order) - 1):
        a, b = order[k], order[k + 1]
        i = [j for j, x in enumerate(full[a]) if x == b and st[f'ord{a}'][j] == ''][0]
        st[f'ord{a}'] = [str(k + 1) if j == i else x for j, x in enumerate(st[f'ord{a}'])]
    st['test'] = ''
    emit(L('return path[::-1]'), f'Reversed: {" → ".join(map(str, order))}. The numbers on the edges are the order they are used in. '
         'The first walk went 0 → 3 → 5 → 6 → 3 → 4 and stuck with the triangle 0 → 1 → 2 → 0 unused; backing up to 0 spliced it in before 0 → 3.')
    return trace, full


def euler_annotations():
    S = EUL_SOURCE
    return [
        kg(doc('euler_path', 'Returns an **Euler path** of a directed graph: a walk that uses every edge exactly once, as a list of nodes, or `[]` if there is none. Hierholzer\'s algorithm, $O(V + E)$.'),
           'dsa.euler-path', 'dsa.hierholzer', 'dsa.dfs'),
        doc('n', 'How many nodes the graph has.'),
        doc('edges', 'The directed edges, as `(u, v)` pairs. The same pair may appear twice.'),
        doc('adj', '`adj[u]` holds the ends of the edges out of `u` that have **not been used yet**. The walk empties it.'),
        kg(doc('diff', '`diff[u]` is out-degree minus in-degree. An Euler path needs every value 0, except possibly one `+1` (the start) and one `-1` (the end).'),
           'dsa.degree', 'dsa.euler-path'),
        doc('start', 'Where the path must begin: the node with one more edge out than in, or node 0 when there is none.'),
        doc('path', 'The nodes of the path, **in reverse**: a node is appended when no edge is left out of it.'),
        doc('walk', 'Uses every edge still reachable from `u`, then writes `u` down.'),
        doc('u', 'The node this call is at.'),
        doc('v', 'The end of the edge just taken.'),
        doc_expr(S, 'start = 0', 'start = 0', 'The default when every `diff` is 0: then an Euler **circuit** exists and any node with an edge can start. If node 0 may have no edges, pick a node that has one.'),
        doc_expr(S, 'v = adj[u].pop()', 'adj[u].pop()', 'Removing the edge is the visited mark: edges are used once, nodes many times. `pop()` is $O(1)$; for the smallest itinerary in lexical order, sort each list in reverse first so `pop()` takes the smallest.'),
        kg(doc_expr(S, 'path.append(u)', 'path.append(u)', '**After** the loop, not before: postorder. A node is written when it is stuck, and the first node to get stuck is the end of the path. Detours found while backing up are written before the node they hang off, which splices them in.'),
           'dsa.hierholzer', 'dsa.dfs-finish-order'),
        doc_expr(S, 'if len(path) != len(edges) + 1', 'len(path) != len(edges) + 1', 'The connectivity check. The degrees can be right while some edges sit in a separate piece the walk never reaches.'),
        doc_expr(S, 'return path[::-1]', 'path[::-1]', 'The path was built from its end, so reverse it.'),
        doc_block(S, 'def walk(u)', 'path.append(u)', 'Every edge is popped exactly once and every call appends once: $O(E)$. The recursion can be $E$ deep; an explicit stack does the same.'),
    ]


def euler_sections():
    S = lambda *a, **k: section(EUL_SOURCE, *a, **k)
    return [
        S('e-build', 'Build the lists and count out minus in', 'def euler_path(', 'diff[v] -= 1',
          hint='Build an adjacency list, and for each node count edges out minus edges in.'),
        S('e-start', 'Find where the path must start', 'start = 0', 'start = u',
          hint='Start at the node with one more edge out than in; if there is none, start at node 0.'),
        S('e-walk', 'Walk until stuck, then write the node down', 'path = []', 'path.append(u)',
          hint='A recursive walk: while the node has an unused edge, remove one and walk from its end; when none is left, append the node to the path.'),
        S('e-return', 'Check every edge was used; reverse', 'walk(start)', 'return path[::-1]',
          hint='Walk from the start. If the path does not have one node more than there are edges, return an empty list; otherwise return it reversed.'),
    ]


def euler_scene(header):
    n = EUL_N
    trace, full = euler_trace(n, EUL_EDGES)
    L = lambda t: line_of(EUL_SOURCE, t)
    current = f"idx == {tr('eu')} and to == {tr('ev')}"
    used = "keyIndex(dataTable('trace', frame, concat('used', idx)), to) >= 0"
    d = f"arrayAt({tr('diff')}, idx)"
    elements = [
        # Unused edges grey; used ones teal; the edge being taken gold. The last frame numbers the edges in path order.
        {'id': 'graph', 'type': 'graph', 'label': 'graph', 'lengthExpr': str(n), 'valueExpr': 'idx',
         'positionExpr': ["dataTable('eulNodes', idx, 'x')", "dataTable('eulNodes', idx, 'y')", '0'],
         'nodeShape': 'rect', 'nodeWidth': 0.8, 'nodeHeight': 0.8, 'nodeCornerRadius': 0.4, 'valueLabel': 'inside', 'showIndices': False,
         'colorExpr': f"idx == {tr('u')} ? '{GOLD}' : (keyIndex({tr('stack')}, idx) >= 0 ? '#e67db0' : (keyIndex({tr('path')}, idx) >= 0 ? '#77bfae' : ''))",
         'connectTo': [
             {'indexExpr': "dataTable('eulNodes', idx, 'adj')", 'pinned': True, 'arrow': True, 'bendExpr': '0', 'color': '#5a6b80',
              'colorExpr': f"{current} ? '{GOLD}' : ({used} ? '#77bfae' : '')", 'widthExpr': f"{current} ? 3.4 : ({used} ? 2.6 : 1.3)",
              'highlightExpr': f"{current} or {used}",
              'labelExpr': "arrayAt(dataTable('trace', frame, concat('ord', idx)), keyIndex(dataTable('eulNodes', idx, 'adj'), to))"}]},
        {'id': 'adj-u', 'type': 'array', 'label': 'adj[u]', 'codeSymbol': 'adj[u]', 'labelSide': 'left', 'origin': [4.6, 3.4, 0], 'cellSize': 1.1,
         'fontSize': 16, 'indexFontSize': 10, 'axisLabels': 'plane',
         'lengthExpr': f"arrayCount({tr('adjU')})", 'valueExpr': f"arrayAt({tr('adjU')}, idx)",
         'highlightExpr': f"idx == arrayCount({tr('adjU')}) - 1 and {tr('line')} == {L('while adj[u]')}",
         'connectTo': {'object': 'graph', 'indexExpr': 'value', 'pinned': True, 'arrow': True, 'color': '#8aa0b8'}},
        {'id': 'diff', 'type': 'array', 'label': 'diff', 'codeSymbol': 'diff', 'labelSide': 'left', 'origin': [-4.4, -1.1, 0], 'cellSize': 1.15,
         'itemType': 'text', 'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane', 'lengthExpr': str(n),
         'valueExpr': f"{d} > 0 ? concat('+', {d}) : concat({d})",
         'colorExpr': f"{d} > 0 ? '#6ea8e0' : ({d} < 0 ? '#e5a65c' : '')",
         'highlightExpr': f"idx == {tr('eu')} or idx == {tr('ev')} or idx == {tr('scan')}"},
        {'id': 'path', 'type': 'array', 'label': 'path', 'codeSymbol': 'path', 'labelSide': 'left', 'origin': [-4.4, -2.5, 0], 'cellSize': 1.15,
         'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane', 'color': '#77bfae',
         'lengthExpr': f"arrayCount({tr('path')})", 'valueExpr': f"arrayAt({tr('path')}, idx)",
         'highlightExpr': f"idx == arrayCount({tr('path')}) - 1 and {tr('line')} == {L('path.append(u)')}"},
        {'id': 'stack', 'type': 'stack', 'arrayLayout': 'horizontal', 'label': 'call stack', 'origin': [-4.4, -3.9, 0], 'cellSize': 1.15,
         'showTop': False, 'containerColor': '#e67db0', 'fontSize': 15, 'axisLabels': 'plane', 'color': '#e67db0',
         'lengthExpr': f"arrayCount({tr('stack')})", 'valueExpr': f"arrayAt({tr('stack')}, idx)",
         'highlightExpr': f"idx == arrayCount({tr('stack')}) - 1"},
        label('start', f"{tr('start')} < 0 ? 'start: —' : concat('start = ', {tr('start')})", ['graph', tr('start')], L('start = 0'), 'euler-path'),
        label('u', f"{tr('u')} < 0 ? 'u: —' : concat('u = ', {tr('u')})", ['graph', tr('u')], L('def walk(u)'), 'euler-path'),
        label('v', f"{tr('v')} < 0 ? 'v: —' : concat('v = ', {tr('v')})", ['graph', tr('v')], L('v = adj[u].pop()'), 'euler-path'),
        {**label('test', f"equalText({tr('test')}, '') ? '—' : {tr('test')}", None, L('while adj[u]'), 'euler-path'),
         'highlightExpr': f"not equalText({tr('test')}, '')"},
    ]
    return run_scene('euler-path', 'Use every edge once (Hierholzer)', header, """**Signal:** use every **edge** exactly once: an itinerary that uses every ticket, a chain of dominoes, arranging pairs so each one's end matches the next one's start, drawing a figure without lifting the pen.

Visiting every **node** once (a Hamiltonian path) is a hard problem with no fast algorithm. Using every **edge** once is easy, and it starts with counting degrees.

**Does one exist?** Each time the path passes through a node it uses one edge in and one edge out. So in a directed graph:

- every node has in-degree = out-degree, **except** possibly
- one node with one extra edge **out** (the start) and one with one extra edge **in** (the end);
- and all the edges are in one connected piece.

With no exceptions the path returns to where it began: an **Euler circuit**. For an **undirected** graph the rule is: zero or two nodes of odd degree.

**Hierholzer's algorithm** finds it in one pass:

1. Start at the node with the extra out-edge (or anywhere, for a circuit).
2. **Walk**, removing each edge as it is used, until the current node has none left.
3. That node is **stuck**: write it down and step back.
4. On the way back, a node that still has an unused edge starts a **detour**, which is walked in full before that node is written.
5. Reverse what was written.

**Why write a node only when stuck?** The first node to get stuck must be the end of the path: it is the only node that can run out of exits while edges elsewhere remain. Everything written after it comes earlier in the path. A detour from `u` always comes back to `u` (every other node on it has matching ins and outs), so writing it before `u` splices a loop into the path at `u`.

**This run:** two triangles joined by 0 → 3, and a dead end 3 → 4. The walk goes 0 → 3 → 5 → 6 → 3 → 4 and gets stuck with the whole triangle 0 → 1 → 2 → 0 unused. A walk that stopped there would be wrong. Backing up, 4, 3, 6, 5 and 3 are written; at 0 an edge is left, the detour 0 → 1 → 2 → 0 is walked, and only then is 0 written. Reversed, the detour lands at the front.

**Pitfalls:**
- **Appending on the way in** (preorder). It works only when the walk never gets stuck early; a single dead end breaks it.
- **Marking nodes visited.** Nodes repeat; edges are what get used up. Remove the edge.
- **Scanning for an unused edge** with a loop over a boolean list: O(E) per step, O(E²) in all. `pop()` or an index that only moves forward keeps it O(E).
- **Forgetting connectivity.** Right degrees with the edges in two pieces give a short path; compare its length with the edge count.
- **Lexical order** (Reconstruct Itinerary): sort each list in reverse and `pop()` takes the smallest next stop.
- **Undirected graphs:** each edge is in two lists; mark it used by id so the other copy is skipped.

**Cost:** O(V + E): every edge is popped once.

**Practice:** Reconstruct Itinerary, Valid Arrangement of Pairs, Cracking the Safe (an Euler circuit on a de Bruijn graph).""",
        'Explain Euler paths: the degree condition for one to exist, and Hierholzer\'s algorithm, which writes a node down only when no edge is left out of it and reverses at the end. Ask the learner where the path must start and end from the degrees, to predict which node is written first, and why appending on the way in fails here. Contrast using every edge once with visiting every node once.',
        'euler_path.py', EUL_SOURCE, trace, elements, sections=euler_sections(), annotations=euler_annotations(),
        data={'eulNodes': [{'x': x, 'y': y, 'adj': a} for (x, y), a in zip(EUL_POS, full)]}, call_entry=line_of(EUL_SOURCE, 'def walk(u)'),
        first={'title': 'Hierholzer: walk until stuck, write backwards', 'description': 'Two triangles, a link and a dead end: use all eight edges once.'},
        names={'edges': str([list(e) for e in EUL_EDGES])})


# ── Max flow: Edmonds-Karp on a residual capacity matrix; the second path has to undo part of the first ──
MF_SOURCE = """from collections import deque

def max_flow(n, cap, s, t):
    flow = 0
    while True:
        parent = [-1] * n
        parent[s] = s
        queue = deque([s])
        while queue and parent[t] == -1:
            u = queue.popleft()
            for v in range(n):
                if cap[u][v] > 0 and parent[v] == -1:
                    parent[v] = u
                    queue.append(v)
        if parent[t] == -1:
            return flow  # no path with room left
        push = float('inf')
        v = t
        while v != s:
            push = min(push, cap[parent[v]][v])
            v = parent[v]
        v = t
        while v != s:
            cap[parent[v]][v] -= push
            cap[v][parent[v]] += push  # room to undo
            v = parent[v]
        flow += push"""
# Source 0, sink 5. The shortest path 0 → 1 → 3 → 5 fills 3 → 5, which 2's flow also needs: the next path has to
# send 1's flow round by 4 instead, by going backwards along 1 → 3.
MF_N, MF_S, MF_T = 6, 0, 5
MF_EDGES = [(0, 1, 3), (0, 2, 2), (1, 3, 3), (1, 4, 2), (2, 3, 2), (3, 5, 3), (4, 5, 2)]
MF_POS = [(-6.2, 1.8), (-4.2, 3.4), (-4.2, 0.2), (-1.8, 0.2), (-1.8, 3.4), (0.2, 1.8)]
MF_UNDO = '#e06c75'


def max_flow_trace():
    """Edmonds-Karp. Per frame: u, v; parent (−1 unset); queue; flow; pushText; round; capText (the residual matrix,
    flattened) and capOn (0/1 per cell: has room); hit (the flat cell being read or written; −1 none) and hit2 (its
    mirror, when both are written); changed (0/1 per cell, in this round's update); fl0 … (per node, the flow on each
    of its original edges, as 'flow / capacity'); mark (flat, per original edge: 0 none, 1 in the BFS tree, 2 in it
    backwards, 3 on the path, 4 on the path backwards); test; cap (the residual matrix as the code holds it)."""
    n, s, t = MF_N, MF_S, MF_T
    L = lambda text, after=None: line_of(MF_SOURCE, text, after)
    orig = {(a, b): c for a, b, c in MF_EDGES}
    out = [[b for a, b, _ in MF_EDGES if a == u] for u in range(n)]
    cap = [[orig.get((i, j), 0) for j in range(n)] for i in range(n)]
    st = {'u': -1, 'v': -1, 'parent': [-1] * n, 'queue': [], 'flow': 0, 'pushText': '—', 'round': 0, 'capText': [], 'capOn': [],
          'hit': -1, 'hit2': -1, 'changed': [0] * (n * n), 'mark': [0] * (n * n), 'test': '', **{f'fl{i}': [] for i in range(n)}}
    trace, emit0 = recorder(st)
    parent = [-1] * n
    path = []   # the augmenting path's residual edges, (a, b), once found

    def emit(line, message):
        st['capText'] = [str(x) for row in cap for x in row]
        st['cap'] = [list(row) for row in cap]   # the code's cap, as rows
        st['capOn'] = [1 if x > 0 else 0 for row in cap for x in row]
        for i in range(n):
            st[f'fl{i}'] = [f'{orig[(i, b)] - cap[i][b]} / {orig[(i, b)]}' for b in out[i]]
        mark = [0] * (n * n)
        for (a, b) in orig:
            if parent[b] == a and b != s: mark[a * n + b] = 1
            elif parent[a] == b and a != s: mark[a * n + b] = 2
        for a, b in path:
            if (a, b) in orig: mark[a * n + b] = 3
            else: mark[b * n + a] = 4
        st['mark'] = mark; st['parent'] = list(parent)
        emit0(line, message)

    name = lambda a, b: f'{a} → {b}'
    emit(L('flow = 0'), f'Send as much as possible from {s} to {t}; each edge is labelled flow / capacity. cap is the **residual** matrix: cap[u][v] is how much more can go from u to v. It starts as the capacities.')
    rnd = 0
    while True:
        rnd += 1
        st.update(round=rnd, u=-1, v=-1, queue=[], pushText='—', hit=-1, hit2=-1, changed=[0] * (n * n), test='')
        path = []
        parent[:] = [-1] * n
        emit(L('parent = [-1] * n'), f'Round {rnd}: look for a path from {s} to {t} along which every edge has room left. parent doubles as the visited mark.')
        parent[s] = s
        queue = [s]; st['queue'] = list(queue)
        emit(L('queue = deque([s])'), f'A BFS from {s}: it finds a path with the fewest edges, which is what bounds the number of rounds.')
        while queue and parent[t] == -1:
            u = queue.pop(0)
            st.update(u=u, v=-1, queue=list(queue), hit=-1, test='')
            room = [v for v in range(n) if cap[u][v] > 0]
            emit(L('u = queue.popleft()'), f'Take {u}. Row {u} of cap has room towards: {", ".join(f"{v} ({cap[u][v]})" for v in room) or "nobody"}.')
            for v in room:
                new = parent[v] == -1
                st.update(v=v, hit=u * n + v, test=f'{cap[u][v]} > 0 and parent[{v}] == -1 → {new}')
                back = (u, v) not in orig
                if not new:
                    emit(L('if cap[u][v] > 0 and parent[v] == -1'), f'{u} → {v} has room, but {v} was already reached. Skip it.')
                    continue
                emit(L('if cap[u][v] > 0 and parent[v] == -1'), (f'{u} → {v} is not an edge of the graph: it is the **reverse** of {v} → {u}, which carries {cap[u][v]}. '
                     f'Room here means that flow can be taken back.') if back else f'{u} → {v} has room for {cap[u][v]} more, and {v} is new.')
                parent[v] = u; queue.append(v); st['queue'] = list(queue)
                emit(L('parent[v] = u'), f'parent[{v}] = {u}; queue = {queue}.' + (f' {t} is reached: the search stops.' if v == t else ''))
                if v == t: break
        st.update(u=-1, v=-1, hit=-1)
        found = parent[t] != -1
        st['test'] = f'parent[{t}] == -1 → {not found}'
        if not found:
            reached = [x for x in range(n) if parent[x] != -1]
            cut = [(a, b) for (a, b) in orig if a in reached and b not in reached]
            emit(L('if parent[t] == -1'), f'The search ended without reaching {t}: no path has room left.')
            st['test'] = ''
            emit(L('return flow'), f'Maximum flow = {st["flow"]}. The search reached only {{{", ".join(map(str, reached))}}}; the edges leaving that set, {", ".join(name(a, b) for a, b in cut)}, '
                 f'are all full and their capacities add up to {sum(orig[e] for e in cut)}. That is a **cut**, and no flow can exceed a cut: {st["flow"]} is optimal.')
            return trace, out
        v = t
        while v != s:
            path.append((parent[v], v)); v = parent[v]
        route = [s] + [b for a, b in reversed(path)]
        emit(L('if parent[t] == -1'), f'{t} was reached. Following parent back from {t} gives the path {" → ".join(map(str, route))}'
             + (', which runs **backwards** along ' + ', '.join(name(b, a) for a, b in path if (a, b) not in orig) + '.' if any(e not in orig for e in path) else '.'))
        push = float('inf'); st['pushText'] = '∞'; st['test'] = ''
        emit(L("push = float('inf')"), 'How much fits along the whole path? As much as its tightest edge allows.')
        for a, b in path:
            old = push; push = min(push, cap[a][b])
            st.update(u=a, v=b, hit=a * n + b, pushText=str(push), test=f'min({"∞" if old == float("inf") else old}, cap[{a}][{b}] = {cap[a][b]}) = {push}')
            emit(L('push = min(push, cap[parent[v]][v])'), f'{a} → {b} has room for {cap[a][b]}: push = {push}.')
        st.update(u=-1, v=-1, hit=-1, test='')
        changed = [0] * (n * n)
        for a, b in path:
            cap[a][b] -= push; cap[b][a] += push
            changed[a * n + b] = changed[b * n + a] = 1
            st.update(u=a, v=b, hit=a * n + b, hit2=b * n + a, changed=list(changed))
            emit(L('cap[parent[v]][v] -= push'), (f'{a} → {b}: {push} more flows along it. cap[{a}][{b}] = {cap[a][b]}, and cap[{b}][{a}] = {cap[b][a]}: that much could be taken back later.')
                 if (a, b) in orig else
                 (f'{a} → {b} is the reverse of {b} → {a}: {push} of the flow on {b} → {a} is **cancelled**. cap[{a}][{b}] = {cap[a][b]}, cap[{b}][{a}] = {cap[b][a]}. '
                  f'Those units now leave {b} another way; nothing is lost.'))
        st.update(u=-1, v=-1, hit=-1, hit2=-1)
        st['flow'] += push
        emit(L('flow += push'), f'{push} more units reach {t}: flow = {st["flow"]}.')


def max_flow_annotations():
    S = MF_SOURCE
    return [
        kg(doc('max_flow', 'Returns the most that can be sent from `s` to `t` without exceeding any edge\'s capacity. Edmonds-Karp: repeat a BFS for a path with room and push along it. $O(V \\cdot E^2)$; with this matrix each BFS is $O(V^2)$.'),
           'dsa.max-flow', 'dsa.augmenting-path', 'dsa.bfs'),
        doc('n', 'How many nodes the graph has.'),
        kg(doc('cap', 'The **residual** capacities, changed in place: `cap[u][v]` is how much more can be sent from `u` to `v`. For an edge of the graph it is the unused capacity; for the reverse of an edge it is the flow that could be taken back.'),
           'dsa.residual-graph', 'dsa.max-flow'),
        doc('s', 'The source: where the flow starts.'),
        doc('t', 'The sink: where it must arrive.'),
        doc('flow', 'The total sent so far.'),
        doc('parent', '`parent[v]` is the node the BFS reached `v` from; `-1` means not reached. Following it back from `t` gives the path.'),
        doc('queue', 'The BFS queue.'),
        doc('u', 'The node taken from the queue.'),
        doc('v', 'In the search, a candidate next node; afterwards, the node being walked back from `t`.'),
        doc('push', 'The **bottleneck** of the path: the smallest room on any of its edges.'),
        doc_expr(S, 'while queue and parent[t] == -1', 'parent[t] == -1', 'Stop as soon as the sink is reached: one path is all a round needs.'),
        kg(doc_expr(S, 'if cap[u][v] > 0 and parent[v] == -1', 'cap[u][v] > 0', 'Room left, in the residual sense. This is true for a reverse edge that carries flow, which is how a later path can redirect an earlier one.'),
           'dsa.residual-graph', 'dsa.augmenting-path'),
        doc_expr(S, 'return flow', 'return flow', 'No path with room: the flow is maximum. The nodes the last BFS reached and the rest form a **minimum cut**, whose capacity equals the flow.'),
        doc_expr(S, 'push = min(push, cap[parent[v]][v])', 'min(push, cap[parent[v]][v])', 'A path carries only as much as its tightest edge.'),
        kg(doc_expr(S, 'cap[v][parent[v]] += push', 'cap[v][parent[v]] += push', 'The step that makes the greedy choice safe: every unit sent can be sent back. Without it, a bad first path would block the best answer for good.'),
           'dsa.residual-graph', 'dsa.max-flow'),
        doc_block(S, 'while queue and parent[t] == -1', 'queue.append(v)', 'BFS, so each path found has the fewest edges possible. That choice bounds the number of rounds by $O(V \\cdot E)$ whatever the capacities are; a DFS (Ford-Fulkerson) can need as many rounds as the flow\'s value.'),
    ]


def max_flow_sections():
    S = lambda *a, **k: section(MF_SOURCE, *a, **k)
    return [
        S('f-round', 'Each round: start a search from the source', 'def max_flow(', 'queue = deque([s])',
          hint='Start the total at zero. Then repeat: clear the parent of every node, mark the source as its own parent, and queue it.'),
        S('f-bfs', 'BFS along edges that still have room', 'while queue and parent[t] == -1', 'queue.append(v)',
          hint='A BFS that stops when the sink is reached: from each node, go to every node not yet reached that there is still room towards, recording where it was reached from.'),
        S('f-done', 'No path left: the flow is maximum', 'if parent[t] == -1', 'return flow',
          hint='If the sink was not reached, return the total.'),
        S('f-push', 'The tightest edge on the path', "push = float('inf')", ('v = parent[v]', 'push = min'),
          hint='Walk back from the sink along the parents and take the smallest room seen.'),
        S('f-update', 'Push: less room forward, more room back', 'v = t', 'flow += push', after='push = min',
          hint='Walk back again: take that amount off the room of each edge on the path and add it to the room of its reverse. Add it to the total.'),
    ]


def max_flow_scene(header):
    n = MF_N
    trace, out = max_flow_trace()
    L = lambda text, after=None: line_of(MF_SOURCE, text, after)
    cell = f'row * {n} + col'
    mark = f"arrayAt({tr('mark')}, idx * {n} + to)"
    on_path = f"keyIndex({tr('queue')}, idx) >= 0"
    # 0 no room, 1 room, 2 changed in this round, 3 the cell being read or written.
    shade = (f"({cell} == {tr('hit')} or {cell} == {tr('hit2')}) ? 3 : (arrayAt({tr('changed')}, {cell}) == 1 ? 2 : (arrayAt({tr('capOn')}, {cell}) == 1 ? 1 : 0))")
    elements = [
        # Edges carry flow / capacity. Pink: in this round's BFS tree (purple: used backwards). Gold: on the path found; red: flow being cancelled.
        {'id': 'graph', 'type': 'graph', 'label': 'graph', 'lengthExpr': str(n), 'valueExpr': 'idx',
         'positionExpr': ["dataTable('mfNodes', idx, 'x')", "dataTable('mfNodes', idx, 'y')", '0'],
         'nodeShape': 'rect', 'nodeWidth': 0.85, 'nodeHeight': 0.85, 'nodeCornerRadius': 0.42, 'valueLabel': 'inside', 'showIndices': False,
         'colorExpr': f"idx == {tr('u')} ? '{GOLD}' : (idx == {tr('v')} ? '#e5a65c' : (arrayAt({tr('parent')}, idx) >= 0 ? '#e67db0' : ''))",
         'connectTo': {'indexExpr': "dataTable('mfNodes', idx, 'adj')", 'pinned': True, 'arrow': True, 'bendExpr': '0', 'color': '#5a6b80',
                       'colorExpr': f"{mark} == 4 ? '{MF_UNDO}' : ({mark} == 3 ? '{GOLD}' : ({mark} == 2 ? '#b69bea' : ({mark} == 1 ? '#e67db0' : '')))",
                       'widthExpr': f"{mark} >= 3 ? 3.6 : ({mark} >= 1 ? 2.4 : 1.3)", 'highlightExpr': f"{mark} >= 3",
                       'labelExpr': "arrayAt(dataTable('trace', frame, concat('fl', idx)), keyIndex(dataTable('mfNodes', idx, 'adj'), to))"}},
        {'id': 'cap', 'type': 'tensor', 'label': 'cap (room left)', 'codeSymbol': 'cap', 'shape': [n, n], 'origin': [3.0, 3.0, 0], 'cellSize': 0.95,
         'shader': {'ignorePlaneOpacity': True},
         'valueExpr': shade, 'textExpr': f"arrayAt({tr('capText')}, {cell})",
         'colorMap': {'stops': [{'t': 0, 'color': '#2a3644'}, {'t': 0.34, 'color': '#3f6f78'}, {'t': 0.67, 'color': '#77bfae'}, {'t': 1, 'color': GOLD}]},
         'colorDomain': [0, 3],
         'axes': [{'labels': [str(i) for i in range(n)], 'title': 'u (from)'}, {'labels': [str(i) for i in range(n)], 'title': 'v (to)'}]},
        {'id': 'parent', 'type': 'array', 'label': 'parent', 'codeSymbol': 'parent', 'labelSide': 'left', 'origin': [-4.4, -1.9, 0], 'cellSize': 1.1,
         'itemType': 'text', 'fontSize': 15, 'indexFontSize': 10, 'axisLabels': 'plane', 'lengthExpr': str(n),
         'valueExpr': f"arrayAt({tr('parent')}, idx) < 0 ? '·' : concat(arrayAt({tr('parent')}, idx))",
         'colorExpr': f"arrayAt({tr('parent')}, idx) >= 0 ? '#e67db0' : ''",
         'highlightExpr': f"idx == {tr('v')} and {tr('line')} == {L('parent[v] = u')}"},
        {'id': 'queue', 'type': 'array', 'label': 'queue', 'codeSymbol': 'queue', 'labelSide': 'left', 'origin': [-4.4, -3.5, 0], 'cellSize': 1.1,
         'fontSize': 15, 'axisLabels': 'plane', 'showIndices': False, 'color': '#e67db0',
         'lengthExpr': f"arrayCount({tr('queue')})", 'valueExpr': f"arrayAt({tr('queue')}, idx)",
         'highlightExpr': f"idx == arrayCount({tr('queue')}) - 1 and {tr('line')} == {L('parent[v] = u')}"},
        label('round', f"concat('round ', {tr('round')})", None, L('while True'), 'max-flow'),
        label('flow', f"concat('flow = ', {tr('flow')})", None, L('flow += push'), 'max-flow'),
        label('s-t', f"'s = {MF_S},  t = {MF_T}'", None, L('def max_flow('), 'max-flow'),
        label('u', f"{tr('u')} < 0 ? 'u: —' : concat('u = ', {tr('u')})", ['graph', tr('u')], L('u = queue.popleft()'), 'max-flow'),
        label('v', f"{tr('v')} < 0 ? 'v: —' : concat('v = ', {tr('v')})", ['graph', tr('v')], L('for v in range(n)'), 'max-flow'),
        label('push', f"concat('push = ', {tr('pushText')})", None, L("push = float('inf')"), 'max-flow'),
        {**label('test', f"equalText({tr('test')}, '') ? '—' : {tr('test')}", None, L('if cap[u][v] > 0 and parent[v] == -1'), 'max-flow'),
         'highlightExpr': f"not equalText({tr('test')}, '')"},
    ]
    return run_scene('max-flow', 'Push as much as fits (max flow, matching)', header, f"""**Signal:** edges have **capacities** and the question is how much can get through: bandwidth, pipes, traffic. Or it is in disguise: **assign** workers to jobs, students to seats, as many pairs as possible (**bipartite matching**); or find the cheapest set of edges whose removal **separates** two nodes (a minimum cut).

A **flow** sends units from a source `s` to a sink `t`. Two rules: no edge carries more than its capacity, and whatever enters a node leaves it (except at `s` and `t`).

**The obvious greedy fails.** Find a path with room, push as much as fits, repeat: a poor early choice can use up an edge that a better arrangement needed, and block it for good.

**The fix is the residual graph.** Alongside each edge keep a **reverse edge** whose room is the flow already sent. Pushing along a reverse edge **takes flow back**. Now every decision can be undone by a later path, and the same greedy becomes correct:

1. Search for any path from `s` to `t` along edges with room left (an **augmenting path**).
2. Find its tightest edge (the **bottleneck**) and push that much: room forward goes down, room backward goes up.
3. Repeat until no path is left.

Searching with **BFS** makes it **Edmonds-Karp**: the shortest path each time, which bounds the rounds at O(V · E) whatever the capacities.

**This run:** source {MF_S}, sink {MF_T}. Round 1 takes the shortest path 0 → 1 → 3 → 5 and pushes 3, filling 3 → 5. Now node 2's flow has nowhere to go: its only route is through 3, and 3 → 5 is full. Round 2 finds 0 → 2 → 3 **→ 1** → 4 → 5: it goes **backwards** along 1 → 3, cancelling 2 of the units sent there. Read it as: node 2's flow takes over the exit 3 → 5, and the 2 units node 1 had been sending that way leave by 4 instead. Flow rises to 5. Round 3 finds nothing.

The matrix on the right is `cap`, the room left, which is the only thing the code keeps. The cell of an edge's reverse (row v, column u) starts at 0 and fills up as flow is sent.

**Max flow = min cut.** When the search fails, the nodes it reached and the rest split the graph, and every edge crossing forward is full. No flow can exceed the capacity of a cut, and this flow equals one: so it is maximum, and that cut is minimum. Here the cut is 0 → 1 and 0 → 2, capacity 5.

**Bipartite matching** is max flow with every capacity 1: a source feeding each left node, each allowed pair an edge, each right node feeding the sink. The flow is the number of pairs. In an interview the usual code is the direct form (for each left node, try to find it a partner, re-seating earlier ones: Kuhn's algorithm), which is this same augmenting-path idea.

**Pitfalls:**
- **No reverse edges.** The plain greedy; it returns too little.
- **An adjacency list without paired reverse edges.** Each edge needs to find its reverse in O(1): store them at indices `i` and `i ^ 1`.
- **DFS instead of BFS** (Ford-Fulkerson): correct, but the number of rounds can grow with the size of the flow.
- **Antiparallel edges** (u → v and v → u both present): in a matrix their rooms share cells, which is still correct for the flow's value; with edge lists keep them as separate pairs.
- **Reaching for it too soon.** It is rare in interviews. Recognise the shape, say "this is max flow / matching", and write Kuhn's or Edmonds-Karp only if asked.

**Cost:** O(V · E²) with adjacency lists; each BFS over this matrix is O(V²). Dinic's algorithm is faster, O(V² · E), and is the competitive-programming default.

**Practice:** Maximum Students Taking Exam, Maximum Number of Accepted Invitations (matching), Minimum Number of Days to Disconnect Island and "minimum edges to cut" problems (min cut).""",
        'Explain max flow with Edmonds-Karp: capacities, augmenting paths found by BFS, the bottleneck, and above all why a reverse edge is needed so that a later path can take flow back. Ask the learner what the plain greedy would return here, to predict the bottleneck of each path, and to read round 2\'s backward step in words. Then connect the end state to the minimum cut and to bipartite matching.',
        'max_flow.py', MF_SOURCE, trace, elements, sections=max_flow_sections(), annotations=max_flow_annotations(),
        data={'mfNodes': [{'x': x, 'y': y, 'adj': a} for (x, y), a in zip(MF_POS, out)]},
        first={'title': 'Edmonds-Karp: find a path, push, repeat', 'description': 'Three rounds; the second has to undo part of the first.'},
        names={'n': str(MF_N), 's': str(MF_S), 't': str(MF_T)})


# ── Which shortest-path algorithm? A decision tree over the six, and six problems to place on it ──
# Tree nodes: (text, scene to open on a click, x, y, children as (node, edge label)).
SP_TREE = [
    ('Every pair of nodes?', '', -3.5, 3.8, [(4, 'yes'), (1, 'no')]),
    ('Any negative edge?', '', -3.5, 1.6, [(5, 'yes'), (2, 'no')]),
    ('What are the weights?', '', -3.5, -0.6, [(6, 'all equal'), (7, '0 or 1'), (3, 'any ≥ 0')]),
    ('One goal and an estimate?', '', -3.5, -3.3, [(8, 'yes'), (9, 'no')]),
    ('Floyd-Warshall', 'floyd-warshall', 4.5, 3.8, []),
    ('Bellman-Ford', 'bellman-ford', 4.5, 1.6, []),
    ('BFS', 'bfs', 4.5, 0.2, []),
    ('0-1 BFS', 'zero-one-bfs', 4.5, -1.4, []),
    ('A*', 'a-star', 4.5, -2.7, []),
    ('Dijkstra', 'dijkstra', 4.5, -3.9, []),
]
# Problems: (the problem, the facts that decide it, the path through the tree, why).
SP_CASES = [
    ('A knight on a chessboard: the fewest moves to reach a given square.',
     'One start. Every move costs the same.', [0, 1, 2, 6],
     'BFS. Every edge costs 1, so the level a square is found on is its distance. O(V + E).'),
    ('A grid of open cells and walls: reach the far corner breaking as few walls as possible.',
     'One start. Stepping onto an open cell is free (0); onto a wall costs 1.', [0, 1, 2, 7],
     '0-1 BFS. A free move goes to the front of the deque and a paid one to the back, so the deque stays in distance order. O(V + E), with no heap.'),
    ('A signal leaves one server; each cable has a delay. When has every server received it?',
     'One start. Delays differ and none is negative.', [0, 1, 2, 3, 9],
     'Dijkstra. Unequal weights need a heap to find the closest unsettled node; with no negative edge, that node is final. The answer is the largest distance. O((V + E) log V).'),
    ('A robot on a large grid with obstacles: the shortest route from its cell to one target cell.',
     'One start, one goal. Steps cost 1 or more, and the Manhattan distance never overestimates what is left.', [0, 1, 2, 3, 8],
     'A*. Dijkstra would find it too, but it spreads in every direction; ordering by distance so far plus the estimate searches toward the goal.'),
    ('Currency exchange: each trade multiplies by a rate. Is there a loop of trades that ends with more than it began with?',
     'With the logarithm of each rate as the weight, a profitable loop is a negative cycle.', [0, 1, 5],
     'Bellman-Ford. Negative edges break Dijkstra, and only Bellman-Ford reports a negative cycle: a round V that still improves something. O(V · E).'),
    ('For each of 100 cities, count the cities within distance T; return the city with the fewest.',
     'Distances between every pair are needed, and the graph is small.', [0, 4],
     'Floyd-Warshall. Three loops fill the whole table in O(V³): a million steps for 100 cities, with far less code than Dijkstra from every city.'),
]


def shortest_path_choice_scene(header):
    frames = [{'message': 'Four questions pick the algorithm. Read the tree from the top, then step forward: each problem is posed first. Decide before the next frame.',
               'path': [], 'answer': -1, 'problem': '—', 'facts': '—'}]
    for k, (problem, facts, path, why) in enumerate(SP_CASES):
        frames.append({'message': f'Problem {k + 1} of {len(SP_CASES)}. {problem} {facts} Which algorithm?',
                       'path': [], 'answer': -1, 'problem': f'{k + 1} of {len(SP_CASES)}', 'facts': facts})
        frames.append({'message': f'Problem {k + 1}: {why}', 'path': path, 'answer': path[-1],
                       'problem': f'{k + 1} of {len(SP_CASES)}', 'facts': facts})
    f = lambda col: f"dataTable('choice', frame, '{col}')"
    on_path = f"keyIndex({f('path')}, idx) >= 0"
    edge_on = f"{on_path} and keyIndex({f('path')}, to) >= 0"
    is_answer = 'idx >= 4'
    elements = [
        {'id': 'tree', 'type': 'graph', 'label': 'which algorithm?', 'lengthExpr': str(len(SP_TREE)), 'itemType': 'string',
         'valueExpr': "dataTable('spTree', idx, 'name')",
         'positionExpr': ["dataTable('spTree', idx, 'x')", "dataTable('spTree', idx, 'y')", '0'],
         'nodeShape': 'rect', 'nodeWidth': 5.4, 'nodeHeight': 1.0, 'nodeCornerRadius': 0.25, 'valueLabel': 'inside', 'showIndices': False,
         'axisLabels': 'plane',
         'colorExpr': f"idx == {f('answer')} ? '{GOLD}' : ({on_path} ? '#77bfae' : ({is_answer} ? '#6ea8e0' : '#1f2937'))",
         'connectTo': {'indexExpr': "dataTable('spTree', idx, 'to')", 'pinned': True, 'arrow': True, 'bendExpr': '0', 'color': '#5a6b80',
                       'colorExpr': f"{edge_on} ? '{GOLD}' : ''", 'widthExpr': f"{edge_on} ? 3.2 : 1.2", 'highlightExpr': edge_on,
                       'labelExpr': "arrayAt(dataTable('spTree', idx, 'labels'), keyIndex(dataTable('spTree', idx, 'to'), to))"},
         'onClick': [{'action': 'goToScene', 'sceneExpr': "dataTable('spTree', idx, 'scene')"}]},
        {'id': 'problem', 'type': 'expression_label', 'position': [8.6, 4.2, 0], 'textExpr': f"concat('problem: ', {f('problem')})"},
        {'id': 'answer', 'type': 'expression_label', 'position': [8.6, 4.2, 0],
         'textExpr': f"{f('answer')} < 0 ? 'answer: ?' : concat('answer: ', dataTable('spTree', {f('answer')}, 'name'))",
         'highlightExpr': f"{f('answer')} >= 0"},
    ]
    title = 'Which shortest-path algorithm?'
    return {
        'id': 'shortest-path-choice', 'title': title, 'description': frames[0]['message'], 'range': RANGE, 'camera': cam,
        'data': {'choice': frames,
                 'spTree': [{'name': name, 'scene': scene, 'x': x, 'y': y, 'to': [c for c, _ in kids], 'labels': [l for _, l in kids]}
                            for name, scene, x, y, kids in SP_TREE]},
        'markdown': f"""# {title}

{header}

**Signal:** the problem is a shortest-path problem; what is left is to choose the tool. Six scenes each taught one. They differ in what they assume, and using one outside its assumptions gives a wrong answer (Dijkstra with a negative edge) or wastes time (Bellman-Ford where BFS would do).

**Ask in this order:**

1. **Every pair of nodes, on a small graph?** Floyd-Warshall.
2. **Any negative edge, or a negative cycle to detect?** Bellman-Ford.
3. **What are the weights?** All equal: BFS. Only 0 and 1: 0-1 BFS. Anything non-negative: Dijkstra.
4. **One goal, and an estimate of the distance left that never overestimates?** A* instead of Dijkstra.

The tree on the left is those four questions. Step through the run: each problem is posed on one frame and answered on the next, with its path through the tree lit. **Decide before you step.** Click an algorithm to open its scene.

| Algorithm | Weights | Answers | Data structure | Cost |
| --- | --- | --- | --- | --- |
| **BFS** | all equal | one source to all | queue | O(V + E) |
| **0-1 BFS** | 0 or 1 | one source to all | deque | O(V + E) |
| **Dijkstra** | any ≥ 0 | one source to all | min-heap | O((V + E) log V) |
| **A\\*** | any ≥ 0, plus an estimate | one source to one goal | min-heap | Dijkstra's worst case; usually far less |
| **Bellman-Ford** | any; reports a negative cycle | one source to all | the edge list | O(V · E) |
| **Floyd-Warshall** | any; no negative cycle | every pair | V × V table | O(V³) |

**The ladder.** Read down the first three rows: each drops an assumption of the one above and pays for it with a heavier data structure. Equal weights keep a queue in distance order for free. Two weights need a deque with two ends. Any weights need a heap. Negative weights break the idea that the closest node is final, so Bellman-Ford gives it up and relaxes every edge, round after round.

**When the tree is not enough:**
- **A limit on the number of edges** ("at most k stops"): Bellman-Ford stopped after k + 1 rounds, relaxing from a copy; or Dijkstra over the state `(node, stops used)`.
- **A DAG:** relax the edges in topological order, O(V + E), even with negative weights. The same pass finds the **longest** path, which is hard on a general graph.
- **Extra things to carry** (keys, fuel, walls you may break): they go into the state, and the choice is then made on the state graph.
- **Many sources, the nearest one:** put them all in the queue or the heap at distance 0.
- **"Minimise the largest edge on the path"** instead of the sum: Dijkstra with `max` in place of `+`, or binary search on the answer with a BFS.
- **All pairs on a large sparse graph:** Dijkstra from every node, O(V · (V + E) log V), beats O(V³).

**Pitfalls:**
- **Dijkstra with a negative edge.** It can settle a node too early and never corrects it.
- **BFS on a weighted graph.** Fewest edges is not cheapest.
- **A heap where a queue would do.** Correct, but slower and more code; say why you do not need it.
- **Reading the answer wrong.** "When has everyone heard" is the largest distance; "is it reachable" needs no distances at all.

**Practice:** Shortest Path in Binary Matrix (BFS), Minimum Obstacle Removal to Reach Corner (0-1 BFS), Network Delay Time (Dijkstra), Cheapest Flights Within K Stops (Bellman-Ford with k rounds), Find the City With the Smallest Number of Neighbors at a Threshold Distance (Floyd-Warshall).""",
        'prompt': 'Help the learner choose among BFS, 0-1 BFS, Dijkstra, A*, Bellman-Ford and Floyd-Warshall. For each problem in the run, ask which facts decide it (every pair? a negative edge? what weights? one goal with an estimate?) before giving the answer, and ask what goes wrong with the neighbouring choice. Offer further problems to classify, including ones the tree does not cover: a limit on edges, a DAG, extra state.',
        'elements': [grid],
        'steps': [{'id': 'choose', 'title': 'Six problems: decide, then step', 'description': 'Each problem is posed, then answered on the tree.',
                   'descriptionExpr': f('message'),
                   'sliders': [{'id': 'frame', 'label': 'Problem', 'min': 0, 'max': len(frames) - 1, 'step': 1, 'default': 0}],
                   'add': elements}],
    }


def code_sections(scene_id):
    """The teaching structure of each scene's code file (cycle.py has its own, cycle_sections)."""
    if scene_id == 'representations':
        S = lambda *a, **k: section(REPR_SOURCE, *a, **k)
        return [
            S('r-empty', 'Start empty: a list per node, a grid of zeros', 'def build(', 'matrix = [[0]',
              hint='Make room for n nodes twice: an empty neighbour list for each, and an n by n grid of zeros.'),
            S('r-edges', 'Record each edge both ways', 'for u, v in edges', 'matrix[u][v]',
              hint='An undirected edge joins u and v in both directions: add each to the other\'s list and set both grid cells.',
              prompt='Explain why each edge is recorded twice, in both the list and the matrix, and what each form costs in space and in lookup time.'),
            S('r-return', 'Hand back both forms', 'return adj, matrix', None,
              hint='Return the adjacency list and the matrix.'),
            S('r-ask', 'Ask each form the same questions', 'def compare(', 'return from_list',
              hint='Get a node\'s neighbours from the list and from the matrix, then check one edge in the matrix and in the list.',
              prompt='Explain what each form has to look at to list a node\'s neighbours and to check one edge, and why traversals prefer the list.'),
        ]
    if scene_id == 'dfs':
        S = lambda *a, **k: section(DFS_SOURCE, *a, **k)
        return [
            S('d-init', 'Nothing visited, no order yet', 'def dfs_order(', 'components = 0',
              hint='Remember which nodes were visited, the order they were reached in, and how many pieces were found.'),
            S('d-visit', 'Visit u: mark it, record it', 'def dfs(u)', 'order.append(u)',
              hint='On arriving at u, mark it visited at once, so no other path enters it again, and record it.'),
            S('d-deeper', 'Go deeper into each new neighbour', 'for v in adj[u]', 'dfs(v)',
              hint='For each neighbour not seen yet, go all the way down from it before trying the next one.',
              prompt='Explain how this loop and the recursive call make the search go deep first, and what the call stack holds while it does.'),
            S('d-start', 'Search from every node not yet reached', 'for s in range(n)', 'return order',
              hint='Try every node as a start; one not yet visited begins a new piece of the graph. Count the pieces.',
              prompt='Explain why one call to dfs is not enough for a graph in several pieces, and how the loop counts the components.'),
            S('a-init', 'No path found yet; the route starts at the start', 'def all_paths(', 'path = [start]',
              hint='Keep the list of paths found, and the route being tried, which begins at the start.'),
            S('a-found', 'At the target: save a copy of the route', 'def walk(u)', 'return', 'def all_paths(',
              hint='Reaching the target completes a path: store a copy and go back.'),
            S('a-extend', 'Extend to each free neighbour, then undo', 'for v in adj[u]', 'path.pop()', 'def all_paths(',
              hint='For each neighbour not on the route: add it, explore from it, then take it off again.',
              prompt='Explain why the node is removed from the path after the recursive call, and what would be lost with a permanent visited mark.'),
            S('a-start', 'Start from the start node', 'walk(start)', 'return paths', 'def all_paths(',
              hint='Walk from the start and return every path collected.'),
        ]
    if scene_id == 'bfs':
        S = lambda *a, **k: section(BFS_SOURCE, *a, **k)
        return [
            S('b-init', 'The start: distance 0, waiting in the queue', 'def bfs(', 'queue = deque',
              hint='Every distance starts unknown (-1); the start is 0 away and is the first to wait in the queue.'),
            S('b-take', 'Take the node that waited longest', 'while queue', 'u = queue.popleft()',
              hint='While anything waits, take from the front: the queue hands nodes out in order of distance.'),
            S('b-discover', 'Discover each new neighbour one step further', 'for v in adj[u]', 'queue.append(v)',
              hint='A neighbour with no distance yet is one step further than u: set it, and queue it.',
              prompt='Explain why setting the distance when a node is queued (not when it is taken) keeps it from being queued twice, and why the first distance found is the shortest.'),
            S('b-return', 'Every distance from the start', 'return dist', None,
              hint='Return the distances; -1 marks a node that cannot be reached.'),
            S('p-init', 'Remember where each node was reached from', 'def bfs_path(', 'queue = deque', 'def bfs_path(',
              hint='Keep a parent for every node (-1 for none), mark the start as seen, and queue it.'),
            S('p-take', 'Take the nearest; stop at the target', 'while queue', 'break', 'def bfs_path(',
              hint='Take from the front; if it is the target, stop: nothing nearer is left.'),
            S('p-discover', 'Record the parent as each node is discovered', 'for v in adj[u]', 'queue.append(v)', 'def bfs_path(',
              hint='A neighbour not seen yet: mark it, record that it was reached from u, and queue it.',
              prompt='Explain why the parent is set only the first time a node is reached, and why following parents back gives a shortest path.'),
            S('p-walk', 'Walk the parents back, then reverse', 'if not seen[target]', 'return path[::-1]', 'def bfs_path(',
              hint='If the target was never seen there is no path. Otherwise follow parents from the target to the start, and reverse.'),
        ]
    if scene_id == 'degrees':
        S = lambda *a, **k: section(DEGREES_SOURCE, *a, **k)
        return [
            S('j-count', 'Count edges in and out', 'def find_judge(', 'indeg[b] += 1',
              hint='For each trust pair a → b, a trusts one more person and b is trusted by one more.'),
            S('j-test', 'Find who all trust and who trusts no one', 'for p in range(n)', 'return -1',
              hint='The judge is trusted by the other n - 1 and trusts nobody; if no one fits, there is none.'),
            S('t-build', 'Build the tree and each node\'s degree', 'def tree_centers(', 'degree[v] += 1',
              hint='Record each edge in both lists, and count how many edges touch each node.'),
            S('t-leaves', 'Start from the leaves', 'leaves = deque(', 'remaining = n',
              hint='The nodes with a single edge are the outer layer; n nodes remain.'),
            S('t-peel', 'Peel one layer of leaves at a time', 'while remaining > 2', 'leaves.append(nb)',
              hint='Remove the whole current layer; a neighbour left with one edge becomes a leaf of the next layer.',
              prompt='Explain why peeling the leaves layer by layer ends at the centre of the tree, and why at most two nodes can remain.'),
            S('t-centers', 'What is left is the centre', 'return list(leaves)', None,
              hint='When two or fewer nodes remain, they are the centre.'),
        ]
    if scene_id == 'grid-graphs':
        S = lambda *a, **k: section(GRID_SOURCE, *a, **k)
        F, B = 'def flood_fill(', 'def flood_fill_bfs('
        return [
            S('f-guard', 'Note the old colour; stop if it is already the new one', F, 'return image',
              hint='Remember the colour being replaced; if it already is the new colour, nothing would ever stop the fill.'),
            S('f-stop', 'Stop outside the image or at another colour', 'def fill(r, c)', 'return', F,
              hint='A cell off the image, or one not of the old colour, ends this branch of the fill.'),
            S('f-paint', 'Paint the cell, spread to its four neighbours', 'image[r][c] = color', 'fill(r + dr, c + dc)', F,
              hint='Painting a cell also marks it visited; then try the cells below, above, right and left.',
              prompt='Explain why painting the cell before the recursive calls keeps the fill from looping, and how the four calls cover the whole region.'),
            S('f-start', 'Start the fill at the chosen cell', 'fill(sr, sc)', 'return image', F,
              hint='Fill from the starting cell and return the image.'),
            S('q-guard', 'Note the old colour; stop if it is already the new one', B, 'return image', B,
              hint='The same check as the recursive version.'),
            S('q-seed', 'Paint the start and queue it', 'image[sr][sc] = color', 'queue = deque', B,
              hint='Paint the start cell when it is queued, so it is never queued again.'),
            S('q-spread', 'Take a cell, paint and queue its same-coloured neighbours', 'while queue', 'queue.append((nr, nc))', B,
              hint='Take the oldest cell; each neighbour inside the image with the old colour is painted and queued.',
              prompt='Explain why this version paints a cell when it is queued rather than when it is taken, and how its order of painting differs from the recursive fill.'),
            S('q-return', 'Return the painted image', 'return image', None, 'queue.append((nr, nc))',
              hint='When the queue is empty the region is painted.'),
            S('m-scan', 'Queue every source; count what is fresh', 'def minutes_to_rot(', 'fresh += 1', 'def minutes_to_rot(',
              hint='Scan the grid once: every rotten orange joins the queue, and the fresh ones are counted.'),
            S('m-rings', 'Spread one whole ring per minute', 'minutes = 0', 'minutes += 1', 'def minutes_to_rot(',
              hint='While anything can still spread and something is still fresh: process exactly the cells queued so far, rotting their fresh neighbours, then count a minute.',
              prompt='Explain why starting with every source in the queue gives each cell its distance to the nearest source, and how reading the queue length once makes one pass equal one minute.'),
            S('m-return', 'The minutes, or -1 if some stayed fresh', 'return minutes if fresh == 0', None, 'def minutes_to_rot(',
              hint='If no fresh orange is left, return the minutes; otherwise some could never be reached.'),
        ]
    return []


# ── Proofs for the scenes whose builders return run_scene directly ──
def dijkstra_proof():
    """Why a node's distance is final when it is popped, and where a negative edge breaks the argument."""
    return {
        'id': 'dijkstra-final', 'title': 'Why a popped distance is final',
        'technique': 'induction',
        'techniqueHint': 'Induct on the order of the pops: assume every earlier pop was final, and squeeze the next one between two bounds.',
        'goal': r"With no negative edge, when $u$ is popped with $d = \mathrm{dist}[u]$, then $\mathrm{dist}[u] = \delta(u)$, the true shortest distance from the source.",
        'sceneStep': 0,
        'prompt': 'Walk through why Dijkstra is correct: dist is always a real path length, the first unpopped node on a shortest path, where non-negative weights are used, the heap minimum, and the squeeze. Then show exactly which step a negative edge breaks. Tie it to the scene: final distances 0, 5, 2, 6, 7, 10, the stale entries (7, 1) and (10, 3), and the negative-edge step where node 1 is popped at 4 but is really 3 away.',
        'steps': [
            {'id': 'dj-def', 'type': 'definition', 'label': 'True distance, and the bound that always holds',
             'math': r"\delta(v) \le \mathrm{dist}[v]",
             'justification': r"$\delta(v)$ is the weight of a shortest path from the source to $v$. Every finite `dist[v]` was set by relaxing along real edges, so it is the weight of some real path: it can be too high, never too low."},
            {'id': 'dj-hyp', 'type': 'assumption', 'label': 'Induction: every earlier pop was final',
             'math': r"\mathrm{dist}[x] = \delta(x) \quad \text{for every } x \text{ popped before } u",
             'justification': r"The first pop is the source at distance 0, which is right: with no negative edge, no path back to the source costs less than nothing. Now let $u$ be the next node popped with a current (not stale) entry."},
            {'id': 'dj-first', 'type': 'lemma', 'label': 'On a shortest path to u, look at the first node not yet popped',
             'math': r"\mathrm{dist}[y] \le \htmlClass{hl-x}{\delta(x)} + \htmlClass{hl-w}{w(x, y)} = \delta(y)",
             'highlights': {'x': {'color': 'green', 'label': 'final, by the induction'},
                            'w': {'color': 'orange', 'label': 'the edge of the shortest path from $x$ to $y$'}},
             'justification': r"Take a shortest path $P$ from the source to $u$. Let $y$ be its first node not yet popped ($y$ may be $u$ itself) and $x$ the node before it. $x$ was popped with its true distance, and popping it relaxed the edge $(x, y)$. The equality holds because a piece of a shortest path is itself shortest.",
             'explanation': r"Relaxing the edge also pushed an entry for $y$ with this value, so $y$ is waiting in the heap."},
            {'id': 'dj-nonneg', 'type': 'step', 'label': 'No negative edge: y is no farther than u',
             'math': r"\delta(y) \le \delta(u)",
             'justification': r"$y$ comes before $u$ on $P$, and the rest of $P$ from $y$ to $u$ has weight at least 0. **This is the only place the proof uses non-negative weights.**"},
            {'id': 'dj-heap', 'type': 'step', 'label': 'The heap popped u, not y',
             'math': r"\mathrm{dist}[u] \le \mathrm{dist}[y]",
             'justification': r"Both have entries in the heap, and the heap pops the smallest."},
            {'id': 'dj-squeeze', 'type': 'conclusion', 'label': 'Squeezed: the popped distance is the true one',
             'math': r"\delta(u) \le \mathrm{dist}[u] \le \mathrm{dist}[y] \le \delta(y) \le \delta(u)",
             'justification': r"The chain starts and ends at $\delta(u)$, so every term is equal: $\mathrm{dist}[u] = \delta(u)$. By induction every pop is final.",
             'explanation': r"In the scene the pops come in order of distance, 0, 2, 5, 6, 7, 10 (nodes 0, 2, 1, 3, 4, 5), and each caption says the popped distance is final. The result is 0, 5, 2, 6, 7, 10."},
            {'id': 'dj-stale', 'type': 'remark', 'label': 'Stale entries are safe to skip',
             'math': r"d > \mathrm{dist}[u] \;\Longrightarrow\; \text{skip}",
             'justification': r"A heap has no cheap way to lower an entry, so relaxing pushes a new one and leaves the old behind. `dist[u]` only falls, so an entry with a larger $d$ belongs to a worse path that was already beaten.",
             'explanation': r"In the scene, (7, 1) is left behind when node 1 is lowered to 5, and (10, 3) when node 3 is lowered to 6: both are popped later and skipped."},
            {'id': 'dj-negative', 'type': 'remark', 'label': 'Where a negative edge breaks it',
             'math': r"w < 0 \;\Longrightarrow\; \delta(y) \le \delta(u) \text{ can fail}",
             'justification': r"With a negative edge the rest of the path after $y$ can have negative weight, so a node farther along can be **closer** than $y$. The heap minimum is then no longer final.",
             'explanation': r"In the negative-edge step, node 1 is popped at 4 (the edge 0 → 1), but 0 → 2 → 1 costs 5 − 2 = 3. A version with a settled set never looks at node 1 again and returns 0, 3, 5, 7, 9: wrong. This code relaxes node 1 a second time and recovers, at the price of repeated work, and it never ends on a negative cycle."},
            {'id': 'dj-cost', 'type': 'step', 'label': 'Cost',
             'math': r"O((V + E) \log V)",
             'justification': r"Each edge pushes at most one entry, so the heap holds at most $E$ entries, and each push or pop costs $O(\log E) = O(\log V)$."},
        ],
    }


def mst_proof():
    """The cut property, and why it makes both Kruskal and Prim correct."""
    return {
        'id': 'mst-cut', 'title': 'Why the cheapest edge across a cut is always safe',
        'technique': 'contradiction',
        'techniqueHint': 'Assume a minimum spanning tree leaves the edge out, swap it in for a dearer edge, and get a cheaper tree.',
        'goal': r"For any split of the nodes into two sides, the cheapest edge crossing it belongs to the minimum spanning tree. Kruskal and Prim only ever take such an edge.",
        'sceneStep': 0,
        'prompt': 'Walk through the cut property with the exchange argument, then show that every edge Kruskal takes and every edge Prim takes is the cheapest edge across some cut. Tie it to the scene: Kruskal takes 4 – 5 (1) first, rejects 2 – 5 (6) and 2 – 4 (7), and both algorithms reach total 23.',
        'steps': [
            {'id': 'ms-cut', 'type': 'definition', 'label': 'A cut, and the edges crossing it',
             'math': r"V = S \,\cup\, (V \setminus S), \qquad e = (a, b) \text{ crosses when } a \in S,\ b \notin S",
             'justification': r"A cut is any split of the nodes into two non-empty sides. A spanning tree connects everything, so it must use at least one crossing edge."},
            {'id': 'ms-distinct', 'type': 'assumption', 'label': 'Take the weights to be distinct',
             'math': r"w(e) \ne w(f) \quad \text{for } e \ne f",
             'justification': r"This keeps the argument short and makes the minimum spanning tree unique. The last step says what changes with ties."},
            {'id': 'ms-suppose', 'type': 'assumption', 'label': 'Suppose a minimum spanning tree T leaves out the cheapest crossing edge e',
             'math': r"e \notin T",
             'justification': r"This is the assumption to refute."},
            {'id': 'ms-cycle', 'type': 'step', 'label': 'Adding e to T closes a cycle that crosses the cut again',
             'math': r"T + e \text{ has one cycle, containing } e \text{ and another crossing edge } \htmlClass{hl-f}{f}",
             'highlights': {'f': {'color': 'orange', 'label': 'in $T$, crossing the same cut, so $w(f) > w(e)$'}},
             'justification': r"$T$ already joins the two ends of $e$ by a path, so $e$ closes a cycle. A cycle that crosses from $S$ to the other side must cross back, so it holds a second crossing edge $f$. Since $e$ is the cheapest crossing edge, $w(f) > w(e)$."},
            {'id': 'ms-swap', 'type': 'step', 'label': 'Swap f for e: a cheaper spanning tree',
             'math': r"w(T - f + e) = w(T) - w(f) + w(e) < w(T)",
             'justification': r"Removing an edge of the cycle keeps everything connected, with $n - 1$ edges again: a spanning tree. It is cheaper than $T$, which was supposed to be minimum. Contradiction."},
            {'id': 'ms-lemma', 'type': 'lemma', 'label': 'The cut property',
             'math': r"e = \arg\min \{\, w(f) : f \text{ crosses } S \,\} \;\Longrightarrow\; e \in \text{MST}",
             'justification': r"So the cheapest edge across **any** cut is in the minimum spanning tree. An algorithm that only takes such edges can never take a wrong one."},
            {'id': 'ms-kruskal', 'type': 'step', 'label': 'Kruskal: each edge taken is the cheapest out of a group',
             'math': r"S = \text{the group of } a \text{ when } (a, b) \text{ is taken}",
             'justification': r"Kruskal takes $(a, b)$ when `find(a)` and `find(b)` differ, so the edge crosses out of $a$'s group. Could a cheaper edge cross out of it? It came earlier in the sorted order, and its ends were in different groups then too (groups only merge). So it would have been taken and its ends joined. None is left: $(a, b)$ is the cheapest.",
             'explanation': r"In the scene the first edge taken is 4 – 5 (weight 1): the cheapest edge out of the group {4}. The rejected edges 2 – 5 (6) and 2 – 4 (7) have both ends in one group already, so they cross no cut between groups; each would only close a cycle on which it is the dearest edge."},
            {'id': 'ms-prim', 'type': 'step', 'label': 'Prim: each edge taken is the cheapest out of the tree',
             'math': r"S = \text{the nodes already in the tree}",
             'justification': r"The heap holds the edges leaving the tree. Entries whose far end is already `seen` are skipped, so the first one kept is the cheapest edge from the tree to a node outside it: the cheapest edge across the cut $S$."},
            {'id': 'ms-done', 'type': 'conclusion', 'label': 'Both build the minimum spanning tree',
             'math': r"n - 1 \text{ safe edges, no cycle} \;\Longrightarrow\; \text{the MST}",
             'justification': r"Every edge taken belongs to the minimum spanning tree, and that tree has exactly $n - 1$ edges. So once $n - 1$ are taken, they **are** the tree.",
             'explanation': r"In the scene both runs end with 6 edges for 7 nodes and total weight 23, by different routes: Kruskal by weight across the whole graph, Prim outwards from node 0."},
            {'id': 'ms-ties', 'type': 'remark', 'label': 'With equal weights',
             'math': r"w(f) \ge w(e) \;\Longrightarrow\; w(T - f + e) \le w(T)",
             'justification': r"With ties the swap gives a tree that is no dearer, so **some** minimum spanning tree contains $e$. There can be several such trees; the two algorithms may return different ones, always with the same total."},
            {'id': 'ms-cost', 'type': 'step', 'label': 'Cost',
             'math': r"O(E \log E)",
             'justification': r"Kruskal: the sort dominates. Prim with a heap: each edge is pushed at most twice."},
        ],
    }


def topo_proof():
    """Why reversed finishing order is a valid order, and why Kahn places every node exactly when there is no cycle."""
    return {
        'id': 'topo-order', 'title': 'Why both orders put every edge forwards',
        'technique': 'cases',
        'techniqueHint': 'For the DFS, look at the state of v when the edge u → v is examined: each state says v finishes before u, or exposes a cycle.',
        'goal': r"If the graph has no cycle, both functions return an order with $u$ before $v$ for every edge $u \to v$. If it has one, both return the empty list.",
        'sceneStep': 0,
        'prompt': 'Walk through why reversing the DFS finishing order gives a valid order (the three states of v when u → v is examined), why a state-1 neighbour means no order exists, and why Kahn places all n nodes exactly when there is no cycle. Tie it to the scene: finish order 3, 4, 2, 1, 0, 5 reversed is 5, 0, 1, 2, 4, 3; Kahn gives 0, 5, 1, 2, 4, 3.',
        'steps': [
            {'id': 'tp-def', 'type': 'definition', 'label': 'A valid order',
             'math': r"\mathrm{pos}(u) < \mathrm{pos}(v) \quad \text{for every edge } u \to v",
             'justification': r"An edge $u \to v$ means $u$ must come first. A graph can have many valid orders."},
            {'id': 'tp-none', 'type': 'lemma', 'label': 'A cycle rules out every order',
             'math': r"v_0 \to v_1 \to \cdots \to v_m = v_0 \;\Longrightarrow\; \mathrm{pos}(v_0) < \mathrm{pos}(v_0)",
             'justification': r"Follow the inequality round the cycle: each node would have to come before itself. So returning the empty list on a cycle is the right answer, not a failure of the method."},
            {'id': 'tp-cases', 'type': 'step', 'label': 'DFS: when u → v is examined, v is in one of three states',
             'math': r"\mathrm{state}[v] = \begin{cases} 0 & \text{new: } \mathtt{dfs(v)} \text{ runs inside } \mathtt{dfs(u)} \text{ and returns first} \\ 2 & \text{done: } v \text{ finished earlier} \\ 1 & \text{on the path: a cycle} \end{cases}",
             'justification': r"State 1 means $v$ is still on the call stack, so the calls trace a path from $v$ to $u$; with the edge $u \to v$ that is a cycle, and the function returns the empty list. In the other two cases $v$ is appended to `order` before $u$ is."},
            {'id': 'tp-finish', 'type': 'lemma', 'label': 'With no cycle, v always finishes before u',
             'math': r"u \to v \;\Longrightarrow\; \mathrm{finish}(v) < \mathrm{finish}(u)",
             'justification': r"That is the last step with state 1 ruled out. A node is appended only after every node it points to."},
            {'id': 'tp-reverse', 'type': 'conclusion', 'label': 'Reversing the finishing order gives a valid order',
             'math': r"\mathrm{pos}(u) < \mathrm{pos}(v) \quad \text{in } \mathtt{order[::-1]}",
             'justification': r"Later to finish means earlier in the reversed list.",
             'explanation': r"In the scene the nodes finish in the order 3, 4, 2, 1, 0, 5: node 3, with nothing after it, finishes first. Reversed: 5, 0, 1, 2, 4, 3, and every arrow points forward."},
            {'id': 'tp-kahn', 'type': 'step', 'label': 'Kahn: a node is placed only after everything before it',
             'math': r"\mathrm{indeg}[v] = 0 \iff \text{every } u \text{ with } u \to v \text{ is already placed}",
             'justification': r"`indeg[v]` counts the prerequisites of $v$ not yet placed: placing $u$ lowers it by one for each edge $u \to v$. A node joins the queue only at 0, so it is placed after all of them: the order is valid.",
             'explanation': r"In the scene Kahn gives 0, 5, 1, 2, 4, 3: a different order from the DFS one, and just as valid."},
            {'id': 'tp-all', 'type': 'theorem', 'label': 'Kahn places all n nodes exactly when there is no cycle',
             'math': r"\mathrm{len}(\mathtt{order}) = n \iff \text{no cycle}",
             'justification': r"A node on a cycle always waits on the node before it on the cycle, so its count never reaches 0: it is never placed. Conversely, if some nodes are left when the queue empties, each of them still waits on another left-over node; walking backwards along those edges never leaves the left-over set, so in a finite graph the walk repeats a node: a cycle.",
             'explanation': r"The cycle scene uses this as its third method: 2 nodes placed out of 6 there, so there is a cycle."},
            {'id': 'tp-cost', 'type': 'step', 'label': 'Cost',
             'math': r"O(V + E)",
             'justification': r"Either way each node is handled once and each edge once."},
        ],
    }


def bfs_proof():
    """Why the distance BFS writes the first time it reaches a node is the fewest edges."""
    return {
        'id': 'bfs-shortest', 'title': 'Why the first reach is the shortest',
        'technique': 'invariant',
        'techniqueHint': 'Show the queue always holds distances in order, at most two neighbouring values, then argue that a too-large label would break that order.',
        'goal': r"When BFS ends, $\mathrm{dist}[v] = \delta(v)$, the fewest edges from the start to $v$, and $-1$ exactly for the nodes with no path.",
        'sceneStep': 0,
        'prompt': 'Walk through the queue invariant (distances in order, at most two neighbouring values), why nodes are therefore popped in order of distance, and the contradiction that shows no label is too large. Tie it to the scene: dist = [0, 1, 1, 2, 3, 2, -1, -1], node 3 labelled 2 from node 1, and nodes 6 and 7 left at -1. End with why the same invariant with a deque gives 0-1 BFS.',
        'steps': [
            {'id': 'bq-def', 'type': 'definition', 'label': 'Fewest edges, and the bound that always holds',
             'math': r"\delta(v) \le \mathrm{dist}[v]",
             'justification': r"$\delta(v)$ is the number of edges on a shortest path from the start. A label is set as `dist[u] + 1` along a real edge, so it counts the edges of a real path: never too small."},
            {'id': 'bq-inv', 'type': 'lemma', 'label': 'The queue holds distances in order, at most two values',
             'math': r"\text{queue} = [\,\underbrace{d, \ldots, d}_{\text{front}},\ \underbrace{d + 1, \ldots, d + 1}_{\text{back}}\,]",
             'justification': r"True at the start: the queue is just the start node, at 0. Popping a node at distance $d$ from the front appends its new neighbours at $d + 1$ to the back, which keeps the shape. When the last $d$ leaves, the queue is all $d + 1$, and the next pops append $d + 2$."},
            {'id': 'bq-order', 'type': 'step', 'label': 'So nodes are popped in order of their labels',
             'math': r"u \text{ popped before } x \;\Longrightarrow\; \mathrm{dist}[u] \le \mathrm{dist}[x]",
             'justification': r"A queue pops in the order of arrival, and by the invariant the labels arrive in non-decreasing order."},
            {'id': 'bq-suppose', 'type': 'assumption', 'label': 'Suppose some label is too large',
             'math': r"\mathrm{dist}[v] > \delta(v) = k",
             'justification': r"Take such a $v$ with $k$ as small as possible, and let $u$ be the node before $v$ on a shortest path. Then $\delta(u) = k - 1$, and $u$ is labelled correctly: $\mathrm{dist}[u] = k - 1$."},
            {'id': 'bq-contra', 'type': 'step', 'label': 'Then v was labelled by a node popped before u, yet farther than u',
             'math': r"\mathrm{dist}[x] = \mathrm{dist}[v] - 1 \ge k > k - 1 = \mathrm{dist}[u]",
             'justification': r"When $u$ is popped it looks at $v$. Had $v$ still been unlabelled, it would get $k$. So $v$ was labelled earlier, by some $x$ popped before $u$. But then $x$ has the larger label and was popped first: against the order of the last step. Contradiction."},
            {'id': 'bq-done', 'type': 'conclusion', 'label': 'Every label is the fewest edges',
             'math': r"\mathrm{dist}[v] = \delta(v)",
             'justification': r"That is why the label is written once, when the node is first reached, and never revised: the test `dist[v] == -1` is both the visited mark and the proof that the first value is final.",
             'explanation': r"In the scene dist = [0, 1, 1, 2, 3, 2, -1, -1]. Node 3 is reached from node 1 at distance 2; when node 2 looks at it later it is already labelled, and node 2 could not have done better."},
            {'id': 'bq-unreached', 'type': 'remark', 'label': 'A label of −1 means no path',
             'math': r"\mathrm{dist}[v] = -1 \iff v \text{ is not reachable from the start}",
             'justification': r"Every labelled node is popped and looks at all its neighbours, so a node with a path to it cannot be missed. In the scene nodes 6 and 7 sit in another piece and keep −1."},
            {'id': 'bq-deque', 'type': 'remark', 'label': 'The same invariant gives 0-1 BFS',
             'math': r"w = 0:\ \text{front (distance } d) \qquad w = 1:\ \text{back (distance } d + 1)",
             'justification': r"With edge weights 0 or 1, a free edge reaches a node as close as $u$ itself, so it goes to the **front** of a deque; a paid edge goes to the back. The deque keeps the shape above, so the first pop of a node is final, as in Dijkstra, without a heap.",
             'explanation': r"The 0-1 BFS scene plays this: node 6 is first reached at distance 2, then a free edge lowers it to 1 and puts it at the front."},
            {'id': 'bq-cost', 'type': 'step', 'label': 'Cost',
             'math': r"O(V + E)",
             'justification': r"Each node is queued once, and each edge is looked at once from each end."},
        ],
    }


def cycle_proof():
    """Why meeting a node on the current path is exactly what a cycle looks like to a DFS."""
    return {
        'id': 'cycle-back-edge', 'title': 'Why a node on the current path means a cycle, and only that',
        'technique': 'equivalence',
        'techniqueHint': 'Show a state-1 neighbour gives a cycle, then that every cycle produces a state-1 neighbour.',
        'goal': r"`has_cycle` returns True exactly when the directed graph has a cycle: the search meets a node in state 1 if and only if a cycle exists.",
        'sceneStep': 0,
        'prompt': 'Walk through both directions: a state-1 neighbour closes a cycle with the call stack, and any cycle must produce one. Explain why a done node (state 2) is not a cycle and why two states are not enough, why every node must be tried as a start, and how the undirected and in-degree versions follow. Tie it to the scene: the cycle 3 → 4 → 5 → 3 is found by the second search, and the edge 3 → 2 meets a done node.',
        'steps': [
            {'id': 'cy-states', 'type': 'definition', 'label': 'Three states',
             'math': r"\mathrm{state}[v] \in \{\, 0 \text{ new},\ 1 \text{ on the path},\ 2 \text{ done} \,\}",
             'justification': r"State 1 means `dfs(v)` has started and not returned. The nodes in state 1 are exactly the nodes on the call stack, and the calls trace a path through them, in order."},
            {'id': 'cy-sound', 'type': 'step', 'label': 'A neighbour on the path closes a cycle',
             'math': r"u \to v,\ \mathrm{state}[v] = 1 \;\Longrightarrow\; v \to \cdots \to u \to v",
             'justification': r"$v$ is on the call stack below $u$, so the calls give a path from $v$ to $u$. The edge $u \to v$ leads back to its start: a cycle. So True is never returned by mistake."},
            {'id': 'cy-complete', 'type': 'theorem', 'label': 'Every cycle is found',
             'math': r"\text{a cycle exists} \;\Longrightarrow\; \text{some edge is examined with } \mathrm{state}[v] = 1",
             'justification': r"Let $v$ be the first node of the cycle that the search enters, and $u$ the node just before it on the cycle. When `dfs(v)` starts, the other nodes of the cycle are all new, and $u$ is reachable from $v$ along the cycle. A DFS explores everything new that is reachable before it returns, so the edge $u \to v$ is examined while `dfs(v)` is still running: $v$ is in state 1. (If the search stops earlier, it has already found another cycle.)"},
            {'id': 'cy-done', 'type': 'remark', 'label': 'A done node is not a cycle: why two states are not enough',
             'math': r"u \to v,\ \mathrm{state}[v] = 2 \;\not\Longrightarrow\; \text{a cycle}",
             'justification': r"A done node was fully explored and nothing led back to the path, so reaching it again is only a second way in. With a plain visited flag, states 1 and 2 look the same and that second way in would be reported as a cycle.",
             'explanation': r"In the scene, the edge 3 → 2 meets node 2, which the first search finished: two paths arrive at 2 (from 1 and from 3), but nothing leads from 2 back to 3."},
            {'id': 'cy-outer', 'type': 'remark', 'label': 'Every node must be tried as a start',
             'math': r"\text{for } s \text{ in } 0 \ldots n - 1:\ \text{if state}[s] = 0",
             'justification': r"A search from one node only sees what that node reaches. The theorem above needs the search to enter the cycle at all.",
             'explanation': r"In the scene the search from 0 finishes 0, 1 and 2 and finds nothing. The cycle 3 → 4 → 5 → 3 is only found by the second search, from 3."},
            {'id': 'cy-undirected', 'type': 'step', 'label': 'Undirected: a visited neighbour that is not the parent',
             'math': r"u - v,\ v \text{ visited},\ v \ne \mathrm{parent}(u) \;\Longrightarrow\; \text{a cycle}",
             'justification': r"In an undirected search every visited node in the same piece is joined to $u$ by tree edges. The edge $u - v$ is not one of them (the only tree edge back from $u$ leads to its parent), so it closes a loop with the tree path. Conversely, with no such edge every edge is a tree edge, and a tree has no cycle.",
             'explanation': r"The parent has to be skipped because each undirected edge is stored in both lists. In the second step the triangle 3 – 4 – 5 is caught this way."},
            {'id': 'cy-kahn', 'type': 'step', 'label': 'The in-degree version',
             'math': r"\text{taken} < n \iff \text{a cycle}",
             'justification': r"Repeatedly take a node that waits on nothing. A node on a cycle always waits on the one before it, so it is never taken; and if nodes are left over, each waits on another left-over node, which in a finite graph forces a cycle.",
             'explanation': r"In the third step only 2 of the 6 nodes are taken. The topological-sort scene proves this in full."},
            {'id': 'cy-cost', 'type': 'step', 'label': 'Cost',
             'math': r"O(V + E)",
             'justification': r"Each node changes state at most twice and each edge is examined once (twice when undirected)."},
        ],
    }


def centres_proof():
    """Why peeling the leaves of a tree, layer by layer, ends on its centre."""
    return {
        'id': 'tree-centres', 'title': 'Why peeling leaves finds the centre',
        'technique': 'invariant',
        'techniqueHint': 'Show one round of peeling lowers the height from every surviving node by exactly one, so the best root does not change.',
        'goal': r"`tree_centers` returns the nodes $v$ with the smallest $\mathrm{ecc}(v)$, the distance from $v$ to the node farthest from it: the roots that give the tree its minimum height. There are one or two.",
        'sceneStep': 2,
        'prompt': 'Walk through why the farthest node from anywhere is a leaf, why a leaf is never a centre in a tree of more than two nodes, why removing every leaf lowers every remaining eccentricity by exactly one, and why the loop stops at one or two nodes. Tie it to the scene: the 7-node tree peels 0, 1, 2, 6, then 3 and 5, leaving [4]; the 6-node tree leaves [3, 4].',
        'steps': [
            {'id': 'tc-def', 'type': 'definition', 'label': 'Eccentricity: how far the farthest node is',
             'math': r"\mathrm{ecc}(v) = \max_{x} \mathrm{d}(v, x)",
             'justification': r"Rooting the tree at $v$ gives height $\mathrm{ecc}(v)$. A **centre** is a node where this is smallest."},
            {'id': 'tc-far', 'type': 'lemma', 'label': 'The farthest node from anywhere is a leaf',
             'math': r"\mathrm{d}(v, x) = \mathrm{ecc}(v) \;\Longrightarrow\; x \text{ is a leaf}",
             'justification': r"If $x$ had a second neighbour, the path from $v$ could be extended through it by one edge, and that node would be farther. (In a tree the path between two nodes is unique, so the extension really is longer.)"},
            {'id': 'tc-leaf', 'type': 'lemma', 'label': 'With more than two nodes, a leaf is never a centre',
             'math': r"\mathrm{ecc}(\ell) = \mathrm{ecc}(p) + 1",
             'justification': r"Every path out of a leaf $\ell$ goes through its one neighbour $p$, so every other node is one edge farther from $\ell$ than from $p$. With more than two nodes, $p$ has a node at distance at least 1 besides $\ell$, so the formula holds and $p$ is strictly better."},
            {'id': 'tc-peel', 'type': 'step', 'label': 'Remove every leaf: each remaining height drops by exactly one',
             'math': r"\mathrm{ecc}_{T'}(v) = \mathrm{ecc}_{T}(v) - 1 \quad \text{for every } v \text{ left in } T'",
             'justification': r"Let $T'$ be the tree with all leaves removed. The farthest node from $v$ was a leaf, so it is gone, and the path to it now ends one edge earlier, at a node that is still there. Nothing farther remains, so the maximum drops by exactly one, for every $v$ at once.",
             'explanation': r"That is why the code peels a whole layer per round (`for _ in range(len(leaves))`): removing only some of the leaves would lower the heights unevenly."},
            {'id': 'tc-same', 'type': 'conclusion', 'label': 'So the centre survives each round',
             'math': r"\arg\min_{v \in T} \mathrm{ecc}_{T}(v) = \arg\min_{v \in T'} \mathrm{ecc}_{T'}(v)",
             'justification': r"The centres are not leaves, so they are still in $T'$; and subtracting one from every remaining height does not change which is smallest. The tree shrinks, its centre stays."},
            {'id': 'tc-stop', 'type': 'step', 'label': 'Stop at one or two nodes',
             'math': r"\text{remaining} \le 2",
             'justification': r"A tree with one node is its own centre. With two nodes, both have height 1 from either end: both are centres. Peeling further would remove the answer, which is why the loop runs `while remaining > 2`.",
             'explanation': r"In the scene the 7-node tree loses 0, 1, 2 and 6, then 3 and 5, leaving [4]. The 6-node tree loses 0, 1, 2 and 5 and stops with [3, 4]."},
            {'id': 'tc-two', 'type': 'remark', 'label': 'One centre or two',
             'math': r"\text{longest path has an even number of edges} \iff \text{one centre}",
             'justification': r"The centre is the middle of a longest path. With an even number of edges the middle is a node; with an odd number it is an edge, and both ends of that edge are centres."},
            {'id': 'tc-cost', 'type': 'step', 'label': 'Cost',
             'math': r"O(V)",
             'justification': r"Each node is removed at most once and each edge lowers a degree once."},
        ],
    }


def bridges_proof():
    """Why the tree edge u - v is a bridge exactly when low[v] > disc[u]."""
    return {
        'id': 'bridge-low-link', 'title': 'Why low[v] > disc[u] means a bridge, and only that',
        'technique': 'equivalence',
        'techniqueHint': 'Show a child that cannot climb to u leaves no second way out of its subtree, then that a child that can climb puts the edge on a cycle.',
        'goal': r"`find_bridges` returns exactly the bridges of an undirected graph: the tree edge $u - v$ is a bridge if and only if $\mathrm{low}[v] > \mathrm{disc}[u]$, and no other edge is one.",
        'sceneStep': 0,
        'prompt': 'Walk through why an undirected DFS has only tree edges and back edges to an ancestor, what low[v] is once dfs(v) returns, and both directions of the test: low[v] > disc[u] leaves no edge out of v\'s subtree but u - v, and low[v] <= disc[u] puts u - v on a cycle. Explain why a back edge is never a bridge, so only tree edges are tested. Tie it to the scene: disc is 0 to 6 and low ends as [0, 0, 0, 3, 3, 3, 6], so 1 - 3 and 5 - 6 pass the test and the triangle edges do not. Then how >= gives articulation points.',
        'steps': [
            {'id': 'br-def', 'type': 'definition', 'label': 'A bridge, and the subtree of v',
             'math': r"T(v) = \{\, v \text{ and every node discovered during } \mathrm{dfs}(v) \,\}",
             'justification': r"A **bridge** is an edge whose removal leaves its two ends with no path between them. $\mathrm{disc}[x]$ is the time the search first reached $x$. When `dfs(u)` calls `dfs(v)`, $u - v$ is a **tree edge**, $u$ is the parent of $v$, and $T(v)$ is everything found before that call returns."},
            {'id': 'br-nocross', 'type': 'lemma', 'label': 'Every other edge joins a node to one of its ancestors',
             'math': r"x - y \text{ not a tree edge},\ \mathrm{disc}[x] < \mathrm{disc}[y] \;\Longrightarrow\; y \in T(x)",
             'justification': r"When `dfs(x)` starts, $y$ is still new, and $y$ is a neighbour of $x$. `dfs(x)` looks at every neighbour before it returns, so $y$ is discovered while that call is running, somewhere below $x$. An undirected DFS therefore has no edge between two separate branches: a non-tree edge always goes straight up the current path. These are the **back edges**."},
            {'id': 'br-low', 'type': 'lemma', 'label': 'What low[v] holds when dfs(v) returns',
             'math': r"\mathrm{low}[v] = \min\Bigl(\mathrm{disc}[v],\ \min\{\, \mathrm{disc}[w] : x - w \text{ a back edge},\ x \in T(v) \,\}\Bigr)",
             'justification': r"By induction on the calls, deepest first. A node starts with its own time. Each back edge it meets lowers the value to the other end's time (`min(low[u], disc[v])`), and each child that returns hands up its own minimum (`min(low[u], low[v])`). So the value covers every back edge leaving any node of $T(v)$. The edge to the parent is skipped: it is a tree edge, not a second way up."},
            {'id': 'br-sound', 'type': 'step', 'label': 'A child that cannot climb to u: the edge is a bridge',
             'math': r"\mathrm{low}[v] > \mathrm{disc}[u] \;\Longrightarrow\; u - v \text{ is the only edge leaving } T(v)",
             'justification': r"Suppose another edge $x - w$ leaves $T(v)$, with $x$ inside and $w$ outside. It is not a tree edge (tree edges from $T(v)$ stay inside, except $u - v$), so it is a back edge and $w$ is an ancestor of $x$. An ancestor of $x$ outside $T(v)$ is $u$ or above it, so $\mathrm{disc}[w] \le \mathrm{disc}[u]$. Then the lemma gives $\mathrm{low}[v] \le \mathrm{disc}[w] \le \mathrm{disc}[u]$, against the assumption. With $u - v$ the only edge out, removing it cuts $T(v)$ off from $u$."},
            {'id': 'br-complete', 'type': 'step', 'label': 'A child that can climb to u or above: the edge is on a cycle',
             'math': r"\mathrm{low}[v] \le \mathrm{disc}[u] \;\Longrightarrow\; w \to \cdots \to u \to v \to \cdots \to x \to w",
             'justification': r"Since $\mathrm{disc}[v] > \mathrm{disc}[u]$, the minimum comes from a back edge $x - w$ with $x \in T(v)$ and $\mathrm{disc}[w] \le \mathrm{disc}[u]$. $w$ is an ancestor of $x$ that is no later than $u$, so it is $u$ or above it. Tree edges lead down from $w$ to $u$, across $u - v$, and down to $x$; the back edge closes the loop. Remove $u - v$ and its ends are still joined the other way round: from $v$ down to $x$, up the back edge to $w$, and down to $u$. Not a bridge."},
            {'id': 'br-test', 'type': 'theorem', 'label': 'The test',
             'math': r"u - v \text{ is a bridge} \iff \mathrm{low}[v] > \mathrm{disc}[u]",
             'justification': r"The last two steps are the two directions, and one of the two conditions always holds. The test is made when `dfs(v)` returns, which is the moment $\mathrm{low}[v]$ is final."},
            {'id': 'br-back', 'type': 'remark', 'label': 'Only tree edges need testing',
             'math': r"x - w \text{ a back edge} \;\Longrightarrow\; x - w \text{ is on a cycle}",
             'justification': r"A back edge joins $x$ to an ancestor $w$, and tree edges already lead from $w$ down to $x$. Together they form a cycle, so a back edge is never a bridge. Every edge is a tree edge or a back edge, so the code has judged them all."},
            {'id': 'br-scene', 'type': 'remark', 'label': 'In this run',
             'math': r"\mathrm{low}[3] = 3 > \mathrm{disc}[1] = 1, \qquad \mathrm{low}[6] = 6 > \mathrm{disc}[5] = 5",
             'justification': r"The search reaches the nodes in order, so $\mathrm{disc}$ is 0 to 6, and $\mathrm{low}$ ends as $[0, 0, 0, 3, 3, 3, 6]$. Nothing in the second triangle climbs above node 3, and nothing at node 6 climbs at all: 1 – 3 and 5 – 6 are bridges.",
             'explanation': r"Inside a triangle the test fails. For the tree edge 3 – 4, $\mathrm{low}[4] = 3 \le \mathrm{disc}[3] = 3$: the back edge 5 – 3 gives a second way round."},
            {'id': 'br-artic', 'type': 'remark', 'label': 'Articulation points: the same argument with ≥',
             'math': r"\mathrm{low}[v] \ge \mathrm{disc}[u] \;\Longrightarrow\; \text{removing } u \text{ cuts off } T(v)",
             'justification': r"Removing the node $u$ also removes every back edge that ends at $u$, so reaching $u$ itself no longer helps: $T(v)$ needs a way strictly above $u$. That holds when $u$ is not the start of the search. The start has nothing above it, and is critical exactly when it has two or more children, since no edge joins two of its subtrees.",
             'explanation': r"This is also why a back edge must use `disc[v]` and not `low[v]`: for bridges both give the same answers, but for articulation points `low[v]` can report a climb that passes through $u$."},
            {'id': 'br-cost', 'type': 'step', 'label': 'Cost',
             'math': r"O(V + E)",
             'justification': r"One DFS: each node is entered once and each edge is looked at once from each end."},
        ],
    }


EXTRA_PROOFS = {'dijkstra': dijkstra_proof, 'mst': mst_proof, 'topological-sort': topo_proof, 'bfs': bfs_proof,
                'cycle-detection': cycle_proof, 'degrees': centres_proof, 'bridges': bridges_proof}


# ── One scene per algorithm: a built one where there is a builder, else a placeholder ──
codeFiles = []
BUILT = {'representations': representations_scene, 'dfs': dfs_scene, 'bfs': bfs_scene, 'degrees': degrees_scene, 'grid-graphs': grid_scene,
         'state-space': state_space_scene,
         'cycle-detection': cycle_scene, 'bipartite': bipartite_scene, 'topological-sort': topo_scene,
         'union-find': uf_scene, 'mst': mst_scene,
         'dijkstra': dijkstra_scene, 'zero-one-bfs': zero_one_scene, 'a-star': a_star_scene,
         'bellman-ford': bellman_ford_scene, 'floyd-warshall': floyd_warshall_scene,
         'shortest-path-choice': shortest_path_choice_scene, 'bridges': bridges_scene, 'scc': scc_scene, 'euler-path': euler_scene, 'max-flow': max_flow_scene}
for i, (sid, short, title, tier, after, signal, idea, cost, practice) in enumerate(ALGORITHMS):
    header = f"**Tier:** {TIERS[tier][0]} ({TIERS[tier][2]})" + (' · **Builds on:** ' + ', '.join(SHORT[b] for b in after) if after else '')
    if sid in BUILT:
        # Not an algorithm of its own (so not on the map): the ideas the bridges scene rests on, shown just before it.
        if sid == 'bridges':
            scenes.append(bridge_ideas_scene(header))
        scenes.append(BUILT[sid](header))
        if sid in EXTRA_PROOFS: scenes[-1]['proof'] = EXTRA_PROOFS[sid]()
        continue
    scenes.append({
        'id': sid, 'title': title, 'description': f'Signal: {signal}', 'range': RANGE, 'camera': cam,
        'markdown': f"""# {title}

{header}

**Signal:** {signal}

{idea}

**Cost:** {cost}

*Visualization coming soon.*

**Practice:** {', '.join(practice)}.""",
        'prompt': f'Explain {short}: when a problem calls for it, the core idea, and the common mistakes. This scene has no visualization yet.',
        'elements': [grid, {'id': 'placeholder', 'type': 'text', 'text': 'Visualization coming soon', 'position': [1.5, 0, 0], 'color': BLUE}],
    })

# ── Alternatives: functions in the lesson that solve the same problem another way, for Type along's Alternatives view.
# Each group is declared on the file of its first member; a member names its file when it lives elsewhere. ──
def member(function, label, approach, when, file=None):
    return {**({'file': file} if file else {}), 'function': function, 'label': label, 'approach': approach, 'when': when}


ALTERNATIVES = {
    'dfs': [{'id': 'traverse', 'title': 'Visit every reachable node',
             'prompt': 'Compare depth first against breadth first: the order nodes are reached in, the stack against the queue, what each one\'s order is good for (paths and nesting against distances), and the memory each holds on a deep or a wide graph.',
             'members': [member('dfs_order', 'DFS (recursion)', 'Goes as deep as it can along one path, then backs up; the call stack holds the path. O(V + E).',
                                'For anything about paths, nesting or finishing order: cycles, topological order, components.'),
                         member('bfs', 'BFS (queue)', 'Reaches nodes in rings by distance from the start; a queue holds the frontier. O(V + E).',
                                'For fewest-edges distances, and on deep graphs where recursion would overflow.', 'bfs'),
                         member('iddfs', 'Iterative deepening DFS', 'Depth-first rounds limited to 0, 1, 2, … edges until the target is reached: the fewest edges, as BFS, with only the route in memory. Redoes the shallow levels each round.',
                                'Huge or implicit graphs where a BFS frontier would not fit in memory: game trees, puzzles.', 'iddfs')]}],
    'grid-graphs': [{'id': 'flood-fill', 'title': 'Flood fill a region',
                     'prompt': 'Compare the recursive fill with the queue fill: where each checks a cell (on arrival against before queueing), the order the region fills in, and the recursion depth limit on a large region.',
                     'members': [member('flood_fill', 'DFS (recursion)', 'Paints a cell, then calls itself on the four neighbours; each call checks its cell on arrival. Recursion can go R·C deep.',
                                        'Short to write; fine for small regions.'),
                                 member('flood_fill_bfs', 'BFS (queue)', 'Paints cells as they are queued and checks neighbours before queueing; the region grows in rings. No recursion.',
                                        'Large regions, where recursion depth would overflow.')]}],
    'cycle-detection': [{'id': 'detect-cycle', 'title': 'Detect a cycle',
                         'prompt': 'Compare how each one recognises a cycle: what counts as an edge leading back, why a directed graph needs three states while an undirected one needs only the parent, and why a node on a cycle never frees up in the indegree count. Say which works on which kind of graph, and which can name the cycle.',
                         'members': [member('has_cycle', 'Directed: DFS, three states', 'Marks nodes new, on the current path, or done; an edge to a node on the path closes a cycle. O(V + E).',
                                            'A directed graph when you also want the cycle itself, or are already running DFS.'),
                                     member('has_cycle_undirected', 'Undirected: DFS, skip the parent', 'Visited or not, plus where each visit came from; any visited neighbour other than the parent closes a cycle. O(V + E).',
                                            'An undirected graph, e.g. "is this a tree?".'),
                                     member('has_cycle_kahn', 'Directed: count indegrees (Kahn)', 'Peels off nodes that wait for nothing; nodes on a cycle never reach indegree 0, so fewer than n get taken. No recursion. O(V + E).',
                                            'A directed graph when you need a topological order anyway, or recursion is too deep.')]}],
    'bipartite': [{'id': 'two-colour', 'title': 'Split into two teams',
                   'prompt': 'Compare colouring by BFS with colouring by DFS: where each detects a clash, the order nodes get coloured, and why both must start from every uncoloured node.',
                   'members': [member('is_bipartite', 'BFS colouring', 'Colours each piece of the graph ring by ring from a start, giving every neighbour the other team; a neighbour on the same team is a clash. O(V + E).',
                                      'The usual choice: no recursion depth to worry about.'),
                               member('is_bipartite_dfs', 'DFS colouring', 'Colours along a path, the other team at each step, and reports a clash back up the calls. O(V + E).',
                                      'When the code is already a DFS, or the graph is small.')]}],
    'topological-sort': [{'id': 'topo-order', 'title': 'Order tasks before what depends on them',
                          'prompt': 'Compare the DFS finishing order with Kahn\'s peeling: why reversing finish times gives an order, how each notices a cycle, and which order each produces.',
                          'members': [member('topo_dfs', 'DFS finishing order', 'Adds a node once everything after it is done, then reverses the list. O(V + E).',
                                             'Short to write when you already have DFS; needs a separate cycle check.'),
                                      member('topo_kahn', 'Kahn: count indegrees', 'Repeatedly takes a node with nothing left to wait for; if some never free up, there is a cycle. O(V + E).',
                                             'When you need cycle detection built in, or a level-by-level order.')]}],
    'mst': [{'id': 'mst', 'title': 'Connect every node as cheaply as possible',
             'prompt': 'Compare Kruskal with Prim: global edge order against growing one tree, union-find against a heap, and which suits sparse or dense graphs.',
             'members': [member('kruskal', 'Kruskal: cheapest edges first', 'Sorts every edge and keeps each one that joins two separate groups, tracked by union-find. O(E log E).',
                                'Edges given as a list, or a sparse graph.'),
                         member('prim', 'Prim: grow one tree', 'Grows a tree from one node, always adding the cheapest edge leaving it, from a heap. O(E log V).',
                                'An adjacency list, or a dense graph.')]}],
    'dijkstra': [{'id': 'shortest-path', 'title': 'Shortest paths from a source',
                  'prompt': 'Compare these shortest-path methods: the weights each allows (none, 0 or 1, non-negative, any), the structure that picks the next node (queue, deque, heap, none), whether a node is final when first taken, and what each costs.',
                  'members': [member('dijkstra', 'Dijkstra (heap)', 'Takes the closest unfinished node from a heap; with no negative weights its distance is then final. O(E log V).',
                                     'Non-negative weights: the default.'),
                              member('bfs', 'BFS (unweighted)', 'Every edge costs 1, so the queue reaches nodes in order of distance. O(V + E).', 'Unweighted graphs.', 'bfs'),
                              member('zero_one_bfs', '0-1 BFS (deque)', 'Weights 0 or 1 only: a 0-edge goes to the front of a deque, a 1-edge to the back, keeping it in distance order. O(V + E).',
                                     'Weights that are only 0 and 1.', 'zero-one-bfs'),
                              member('a_star', 'A* (heap + heuristic)', 'Dijkstra steered toward one goal: the heap orders by distance so far plus an estimate that never overshoots. Explores fewer nodes.',
                                     'One goal and a good estimate of the remaining distance, as on a grid.', 'a-star'),
                              member('bellman_ford', 'Bellman-Ford (relax all edges)', 'Relaxes every edge V − 1 times, then once more to catch a negative cycle. O(V · E).',
                                     'Negative weights, or to detect a negative cycle.', 'bellman-ford')]}],
}
for f in codeFiles:
    if f['id'] in ALTERNATIVES:
        f['alternatives'] = ALTERNATIVES[f['id']]



def _g(markdown, aliases=None, term=None):
    return {**({'term': term} if term else {}), **({'aliases': aliases} if aliases else {}), 'markdown': markdown}


# Hoverable terms in the scene text: each linked at its first appearance in a paragraph (automatic matching).
GLOSSARY = {
    'adjacency list': _g('For each node, the list of its neighbours. Space $O(V + E)$, and visiting a node\'s edges costs its degree: the usual choice for sparse graphs.', ['adjacency lists']),
    'adjacency matrix': _g('A $V \\times V$ table where cell $(u, v)$ says whether (or how heavily) $u$ links to $v$. $O(1)$ edge lookup, but $O(V^2)$ space and $O(V)$ to list a node\'s neighbours.', ['adjacency matrices']),
    'edge list': _g('Just the list of edges $(u, v)$, or $(u, v, w)$ with weights. Compact, and what Kruskal and Bellman-Ford iterate over.', ['edge lists']),
    'directed': _g('Edges have a direction: $u \\to v$ does not imply $v \\to u$.', ['directed graph']),
    'undirected': _g('Edges go both ways: an edge $u - v$ is stored in both adjacency lists.', ['undirected graph']),
    'degree': _g('The number of edges at a node. In a directed graph, in-degree counts edges coming in and out-degree edges going out.', ['degrees', 'out-degree']),
    'in-degree': _g("The number of edges coming into a node: how many prerequisites it still waits on. Kahn's algorithm starts from the nodes with in-degree 0.", ['in-degrees', 'indegree']),
    'DFS': _g('Depth-first search: follow one path as deep as it goes before backing up, by recursion or an explicit stack. $O(V + E)$.', ['depth-first search', 'depth-first']),
    'BFS': _g('Breadth-first search: visit everything one edge away, then two, and so on, using a queue. In an unweighted graph it finds shortest paths in $O(V + E)$.', ['breadth-first search', 'breadth-first']),
    'sentinel': _g('A special value that cannot be real data, standing for "none" or "not yet": `-1` for no parent or '
                   'not reached (a node index is never negative), $\\infty$ for a distance not found yet. One array, or '
                   'one heap entry, then carries the special case, so the loop needs no separate branch for it, as in '
                   "Prim's `(0, 0, -1)`: the start, reached at no cost from no node.", ['sentinels', 'sentinel value', 'sentinel values']),
    'visited': _g('The set (or array) of nodes already reached. Checking it before entering a node keeps a traversal from going round a cycle forever and visits each node once.', ['visited set']),
    'connected component': _g('A largest group of nodes all reachable from each other in an undirected graph. One traversal from an unvisited node marks a whole component.', ['connected components', 'component', 'components']),
    'flood fill': _g('Marking every cell reachable from a start cell through matching neighbours, by DFS or BFS on the grid: counting islands is a flood fill from each unvisited land cell.'),
    'backtracking': _g('A depth-first search that undoes each choice on the way back, so the same node or value can be used again on another branch. It lists every arrangement (all paths, all subsets) rather than visiting each node once.', ['backtrack', 'backtracks']),
    'implicit graph': _g('A graph that is never stored: its nodes are states (a word, a board, a lock setting) and its edges are given by a rule that generates the states one move away. Also called a state space.', ['state space', 'state-space', 'implicit graphs']),
    'multi-source BFS': _g('BFS started from many nodes at once, all in the queue at distance 0. It gives each node its distance to the nearest source in one pass.', ['multi-source']),
    'cycle': _g('A path that returns to where it started. In a directed graph, DFS finds one as an edge to a node still on the current path (a back edge).', ['cycles']),
    'back edge': _g('In a DFS, an edge to an ancestor still on the current path (a "gray" node). In a directed graph it is exactly a cycle.', ['back edges']),
    'bipartite': _g('A graph whose nodes split into two sides with every edge going across. Equivalently, it can be 2-coloured, and it has no odd cycle.', ['bipartite graph', 'two-coloring', '2-coloring']),
    'odd cycle': _g('A cycle with an odd number of edges. Colours must alternate around a cycle, so an odd one forces two neighbours to share a colour: exactly what makes a graph not bipartite.', ['odd cycles']),
    'DAG': _g('Directed acyclic graph: a directed graph with no cycle. Exactly the graphs that have a topological order.', ['directed acyclic graph']),
    'topological sort': _g('An ordering of a DAG where every edge points forward: each node comes after everything it depends on.', ['topological order', 'topological sorting']),
    "Kahn's algorithm": _g('Topological sort by repeatedly taking a node with in-degree 0 and removing its outgoing edges. If nodes remain that never reach 0, the graph has a cycle.', ['Kahn'], "Kahn's algorithm"),
    'union-find': _g('A structure for grouping items into disjoint sets: `find` returns a set\'s representative (root) and `union` merges two sets. With path compression and union by rank each operation is nearly $O(1)$.', ['disjoint set union', 'disjoint-set', 'DSU']),
    'path compression': _g('During `find`, pointing every node on the path straight at the root, so later finds on those nodes take one step.'),
    'union by rank': _g('When merging two trees, hanging the shorter under the taller, so trees stay shallow ($O(\\log n)$ height even without path compression).', ['union by size']),
    'minimum spanning tree': _g('A set of edges connecting every node of a weighted undirected graph with the smallest total weight. It has $V - 1$ edges and no cycle.', ['MST', 'spanning tree']),
    "Kruskal's algorithm": _g('MST by taking edges from lightest to heaviest and keeping each one that joins two different components (checked with union-find). $O(E \\log E)$.', ['Kruskal'], "Kruskal's algorithm"),
    "Prim's algorithm": _g('MST grown from one node: repeatedly add the lightest edge leaving the tree, kept in a heap. $O(E \\log V)$.', ['Prim'], "Prim's algorithm"),
    'cut property': _g('For any split of the nodes into two sides, the lightest edge crossing it belongs to some minimum spanning tree. It is why the greedy choices of Kruskal and Prim are safe.'),
    'heap': _g('A priority queue: the smallest item is always on top, and push and pop cost $O(\\log n)$ (Python `heapq`). Dijkstra and Prim pop the closest or cheapest next item from it.', ['heaps', 'priority queue', 'min-heap']),
    'deque': _g('A double-ended queue: push and pop at both ends in $O(1)$ (Python `collections.deque`). 0-1 BFS pushes 0-weight edges to the front and 1-weight edges to the back.', ['deques']),
    'shortest path': _g('A path between two nodes with the least total weight (or the fewest edges, when unweighted).', ['shortest paths']),
    'relax': _g('Trying an edge $u \\to v$ as a shortcut: if $d[u] + w < d[v]$, lower $d[v]$ to $d[u] + w$ (and record $u$ as its parent). Every shortest-path algorithm is a schedule of relaxations.', ['relaxation', 'relaxes', 'relaxed', 'relaxing']),
    "Dijkstra's algorithm": _g('Shortest paths from one source with non-negative weights: repeatedly pop the closest unsettled node from a heap and relax its edges. Once popped, a node\'s distance is final. $O(E \\log V)$.', ['Dijkstra'], "Dijkstra's algorithm"),
    '0-1 BFS': _g('Shortest paths when every weight is 0 or 1: a deque keeps nodes in distance order, 0-edges to the front and 1-edges to the back, in $O(V + E)$ with no heap.'),
    'A*': _g('Dijkstra guided by a heuristic: nodes are popped by $g + h$, the distance so far plus an estimate of the distance left. With an admissible heuristic it still finds a shortest path, usually exploring far less.', ['A-star', 'A star']),
    'heuristic': _g('An estimate $h(v)$ of the remaining distance to the goal, such as straight-line or Manhattan distance on a grid.', ['heuristics']),
    'admissible': _g('A heuristic is admissible when it never overestimates the true remaining distance. That is what keeps A* correct.', ['admissible heuristic']),
    'Bellman-Ford': _g('Shortest paths that allow negative weights: relax every edge $V - 1$ times. If an edge can still be relaxed after that, a negative cycle is reachable. $O(VE)$.'),
    'negative cycle': _g('A cycle whose weights sum below zero: going round it again makes any path cheaper, so shortest paths through it are undefined.', ['negative cycles']),
    'Floyd-Warshall': _g('All-pairs shortest paths by dynamic programming: for each node $k$, allow it as a stop on every path, $d[i][j] = \\min(d[i][j],\\, d[i][k] + d[k][j])$. $O(V^3)$.'),
    'bridge': _g('An edge whose removal disconnects the graph. In a DFS, a tree edge $u - v$ is a bridge when nothing in $v$\'s subtree reaches back above $v$: $\\text{low}[v] > \\text{disc}[u]$.', ['bridges']),
    'articulation point': _g('A node whose removal disconnects the graph (a cut vertex). Found in the same DFS as bridges, from discovery times and low-links.', ['articulation points', 'cut vertex']),
    'low-link': _g('For a node in a DFS, the earliest discovery time reachable from its subtree using at most one back edge. Comparing it with discovery times finds bridges, articulation points and SCCs.', ['low link', 'low value', 'low-links']),
    'strongly connected component': _g('In a directed graph, a largest group of nodes each reachable from every other. Collapsing each one to a node leaves a DAG. Tarjan or Kosaraju find them in $O(V + E)$.', ['strongly connected components', 'SCC', 'SCCs']),
    'Euler path': _g('A path that uses every edge exactly once. It exists when the graph is connected and 0 or 2 nodes have odd degree (directed: in- and out-degree balance except at the ends).', ['Eulerian path', 'Euler circuit', 'Eulerian circuit']),
    "Hierholzer's algorithm": _g('Builds an Euler path by walking unused edges until stuck, then splicing in detours from earlier nodes; in practice a DFS that appends each node once its edges run out, reversed at the end. $O(E)$.', ['Hierholzer'], "Hierholzer's algorithm"),
    'max flow': _g('The most that can be sent from a source to a sink when each edge carries at most its capacity. It equals the capacity of the smallest cut separating them (max-flow min-cut).', ['maximum flow', 'max-flow']),
    'augmenting path': _g('A source-to-sink path in the residual graph with spare capacity on every edge. Pushing flow along it raises the total; when none is left, the flow is maximum.', ['augmenting paths']),
    'residual graph': _g('What can still change: each edge\'s unused capacity forward, plus a reverse edge for the flow already sent, so a later path can undo an earlier choice.', ['residual capacity', 'residual']),
    'bipartite matching': _g('Pairing nodes across the two sides of a bipartite graph, each used at most once. Maximum matching is a max flow with unit capacities.', ['matching']),
    "Tarjan's algorithm": _g('Strongly connected components in one DFS: each node gets a discovery time and a low-link, waits on a stack, and a node whose low-link equals its own discovery time closes a component, popped off the stack. $O(V + E)$.', ['Tarjan']),
    "Kosaraju's algorithm": _g('Strongly connected components in two DFS passes: record the finish order on the graph, then search the reversed graph in decreasing finish order; each tree of the second pass is one component. $O(V + E)$.', ['Kosaraju']),
    'condensation': _g('The graph left when each strongly connected component is collapsed to a single node. It is always a DAG, so it can be sorted topologically.', ['condensation graph', 'component graph']),
    'discovery time': _g('The step at which a DFS first reaches a node, counted up from 0. An ancestor always has a smaller one than its descendants.', ['discovery times']),
    'Ford-Fulkerson': _g('The max-flow method: while the residual graph has an augmenting path, push its bottleneck along it. How the path is found is left open; with BFS it is Edmonds-Karp.', ['Ford-Fulkerson method']),
    'Edmonds-Karp': _g('Ford-Fulkerson with each augmenting path found by BFS, so always a shortest one. That bounds the rounds: $O(V \\cdot E^2)$ whatever the capacities.'),
    'minimum cut': _g('The cheapest set of edges whose removal separates the source from the sink, counted by capacity. Its capacity equals the max flow; after the last round, it is the saturated edges leaving the nodes still reachable from the source.', ['min cut', 'min-cut']),
    'next hop': _g('For a pair $(u, v)$, the first node to go to after $u$ on a shortest path to $v$. Keeping one per pair is enough to rebuild any path: follow next hops until $v$.', ['next-hop']),
}

# The Knowledge Graph: the algorithms, the structures and ideas they rest on, and the problems they solve. Ids are
# shared with other lessons (dsa.graph, dsa.dfs, dsa.bfs, dsa.union-find, dsa.heap...) so the global graph merges
# them. Each algorithm is referenced at its scene (listed before the problems, so it wins the scene's opening view),
# and later steps name what they teach, so the focus follows navigation.
def _at(scene, step=None, label=None):
    """A place in the lesson, by scene id and step id, so it survives reordering: stored as their indices."""
    k = next(i for i, sc in enumerate(scenes) if sc['id'] == scene)
    ref = {'scene': k}
    if step is not None:
        ref['step'] = next(i for i, st in enumerate(scenes[k]['steps']) if st['id'] == step)
    if label:
        ref['label'] = label
    return ref


def _c(cid, label, category, glossary=None, definition=None, refs=None):
    c = {'id': cid, 'label': label, 'category': category}
    if glossary:
        c['glossary'] = glossary
    if definition:
        c['definition'] = definition
    if refs:
        c['refs'] = refs
    return c


CONCEPTS = [
    _c('dsa.graph-algorithm-map', 'Choosing a Graph Algorithm', 'technique',
       definition='Reading the question (reach? order? cheapest? every pair? capacities?) to pick the graph algorithm that fits.',
       refs=[_at('index', None, 'The map')]),
    # Representations and basic ideas
    _c('dsa.graph', 'Graph', 'data-structure', definition='Nodes joined by edges, directed or not, weighted or not. Every algorithm here walks one.'),
    _c('dsa.adjacency-list', 'Adjacency List', 'data-structure', 'adjacency list', refs=[_at('representations', None, 'Store a graph')]),
    _c('dsa.adjacency-matrix', 'Adjacency Matrix', 'data-structure', 'adjacency matrix'),
    _c('dsa.edge-list', 'Edge List', 'data-structure', 'edge list'),
    _c('dsa.directed-graph', 'Directed Graph', 'concept', 'directed'),
    _c('dsa.undirected-graph', 'Undirected Graph', 'concept', 'undirected'),
    _c('dsa.dag', 'Directed Acyclic Graph', 'data-structure', 'DAG'),
    _c('dsa.degree', 'Degree', 'concept', 'degree', refs=[_at('degrees', None, 'Count degrees')]),
    _c('dsa.in-degree', 'In-Degree', 'concept', 'in-degree', refs=[_at('degrees', 'run', 'Town judge')]),
    _c('dsa.degree-peeling', 'Peeling by Degree', 'technique',
       definition='Repeatedly removing the nodes of degree 1 (the leaves), layer by layer, until the centre is left.',
       refs=[_at('degrees', 'peel', 'Tree centre')]),
    _c('dsa.visited-set', 'Visited Set', 'invariant', 'visited'),
    _c('dsa.sentinel', 'Sentinel Value', 'technique', 'sentinel'),
    # Traversals
    _c('dsa.dfs', 'Depth-First Search', 'technique', 'DFS', refs=[_at('dfs', None, 'Go deep first')]),
    _c('dsa.bfs', 'Breadth-First Search', 'technique', 'BFS', refs=[_at('bfs', None, 'Level by level')]),
    _c('dsa.recursion', 'Recursion', 'technique', definition='A function calling itself on a smaller problem; recursive DFS uses the call stack as its stack.'),
    _c('dsa.deque', 'Deque', 'data-structure', 'deque'),
    _c('dsa.multi-source-bfs', 'Multi-Source BFS', 'technique', 'multi-source BFS', refs=[_at('grid-graphs', 'multi-source', 'Rotting oranges')]),
    _c('dsa.implicit-graph', 'Implicit Graph (State Space)', 'concept', 'implicit graph', refs=[_at('state-space', None, 'The graph is not given'), _at('state-space', 'lock', 'Open the Lock')]),
    _c('dsa.backtracking', 'Backtracking', 'technique', 'backtracking', refs=[_at('dfs', 'all-paths', 'Every path')]),
    _c('dsa.grid-traversal', 'Grid Traversal', 'technique',
       definition='Treating a matrix as a graph whose nodes are cells and whose edges join neighbours, then flooding it with DFS or BFS.',
       refs=[_at('grid-graphs', None, 'A grid is a graph')]),
    _c('dsa.flood-fill', 'Flood Fill', 'technique', 'flood fill', refs=[_at('grid-graphs', 'run', 'By DFS'), _at('grid-graphs', 'bfs', 'By BFS')]),
    _c('dsa.connected-components', 'Connected Components', 'problem', 'connected component'),
    # Cycles and colouring
    _c('dsa.graph-cycle-detection', 'Cycle Detection in a Graph', 'technique', 'cycle',
       refs=[_at('cycle-detection', None, 'Is there a cycle?')]),
    _c('dsa.three-state-dfs', 'Three-State DFS', 'technique',
       definition='Marking nodes new, in progress and done: meeting an in-progress node again is a back edge, so a cycle.',
       refs=[_at('cycle-detection', 'run', 'Directed: three states')]),
    _c('dsa.back-edge', 'Back Edge', 'concept', 'back edge'),
    _c('dsa.skip-parent', 'Skipping the Parent', 'technique',
       definition='In an undirected graph each edge is seen from both ends; the edge back to the parent is not a cycle.',
       refs=[_at('cycle-detection', 'undirected', 'Undirected: skip the parent')]),
    _c('dsa.bipartite', 'Bipartite Graph', 'concept', 'bipartite', refs=[_at('bipartite', None, 'Two teams')]),
    _c('dsa.two-colouring', 'Two-Colouring', 'technique',
       definition='Giving each node one of two colours so every edge joins different colours, by BFS or DFS; a clash means an odd cycle.',
       refs=[_at('bipartite', 'run', 'Colour by BFS'), _at('bipartite', 'dfs', 'Colour by DFS')]),
    _c('dsa.odd-cycle', 'Odd Cycle', 'concept', 'odd cycle', refs=[_at('bipartite', 'odd', 'An odd cycle')]),
    # Ordering and grouping
    _c('dsa.topological-sort', 'Topological Sort', 'technique', 'topological sort', refs=[_at('topological-sort', None, 'Order by dependencies')]),
    _c('dsa.dfs-finish-order', 'DFS Finish Order', 'technique',
       definition="A node finishes after everything it reaches; listing nodes by finish time, reversed, gives a topological order.",
       refs=[_at('topological-sort', 'run', 'Finish order, reversed')]),
    _c('dsa.kahn', "Kahn's Algorithm", 'technique', "Kahn's algorithm", refs=[_at('topological-sort', 'kahn', 'Kahn'), _at('cycle-detection', 'indegree', 'Count indegrees')]),
    _c('dsa.union-find', 'Union-Find', 'data-structure', 'union-find', refs=[_at('union-find', None, 'Group as edges arrive')]),
    _c('dsa.path-compression', 'Path Compression', 'technique', 'path compression'),
    _c('dsa.union-by-rank', 'Union by Rank', 'technique', 'union by rank'),
    # Spanning trees
    _c('dsa.mst', 'Minimum Spanning Tree', 'problem', 'minimum spanning tree', refs=[_at('mst', None, 'Connect everything cheaply')]),
    _c('dsa.kruskal', "Kruskal's Algorithm", 'technique', "Kruskal's algorithm", refs=[_at('mst', 'run', 'Cheapest edge first')]),
    _c('dsa.prim', "Prim's Algorithm", 'technique', "Prim's algorithm", refs=[_at('mst', 'prim', 'Grow one tree')]),
    _c('dsa.cut-property', 'Cut Property', 'invariant', 'cut property'),
    # Shortest paths
    _c('dsa.shortest-path', 'Shortest Path', 'problem', 'shortest path', refs=[_at('shortest-path-choice', None, 'Which algorithm?')]),
    _c('dsa.relaxation', 'Edge Relaxation', 'technique', 'relax'),
    _c('dsa.dijkstra', "Dijkstra's Algorithm", 'technique', "Dijkstra's algorithm", refs=[_at('dijkstra', None, 'Cheapest route')]),
    _c('dsa.heap', 'Heap', 'data-structure', 'heap'),
    _c('dsa.zero-one-bfs', '0-1 BFS', 'technique', '0-1 BFS', refs=[_at('zero-one-bfs', None, 'Weights of 0 or 1')]),
    _c('dsa.a-star', 'A* Search', 'technique', 'A*', refs=[_at('a-star', None, 'Guided search')]),
    _c('dsa.heuristic', 'Heuristic', 'concept', 'heuristic'),
    _c('dsa.admissible-heuristic', 'Admissible Heuristic', 'invariant', 'admissible'),
    _c('dsa.bellman-ford', 'Bellman-Ford', 'technique', 'Bellman-Ford', refs=[_at('bellman-ford', None, 'Negative edges')]),
    _c('dsa.negative-cycle', 'Negative Cycle', 'concept', 'negative cycle', refs=[_at('bellman-ford', 'negative-cycle', 'A negative cycle')]),
    _c('dsa.floyd-warshall', 'Floyd-Warshall', 'technique', 'Floyd-Warshall', refs=[_at('floyd-warshall', None, 'Every pair at once')]),
    _c('dsa.path-reconstruction', 'Path Reconstruction', 'technique', 'next hop',
       definition='Keeping, beside each distance, the choice that produced it (a parent, or a next hop), so the path itself can be read back.',
       refs=[_at('floyd-warshall', 'path', 'Rebuild the path')]),
    _c('dsa.all-pairs-shortest-paths', 'All-Pairs Shortest Paths', 'problem',
       definition='The shortest distance between every pair of nodes.', refs=[_at('floyd-warshall', None, 'Every pair')]),
    # Connectivity
    _c('dsa.bridge', 'Bridge', 'concept', 'bridge', refs=[_at('bridge-ideas', 'critical-edge', 'What a critical edge is'), _at('bridges', None, 'Critical edges')]),
    _c('dsa.articulation-point', 'Articulation Point', 'concept', 'articulation point', refs=[_at('bridges', None, 'Critical nodes')]),
    _c('dsa.low-link', 'Low-Link Values', 'technique', 'low-link', refs=[_at('bridge-ideas', 'low-link', 'How high a subtree can climb')]),
    _c('dsa.discovery-time', 'Discovery Time', 'concept', 'discovery time', refs=[_at('bridge-ideas', 'discovery-time', 'When the search first arrives')]),
    _c('dsa.scc', 'Strongly Connected Component', 'concept', 'strongly connected component', refs=[_at('scc', None, 'Mutual reachability')]),
    _c('dsa.tarjan-scc', "Tarjan's SCC Algorithm", 'technique', "Tarjan's algorithm", refs=[_at('scc', 'run', 'One DFS and a stack')]),
    _c('dsa.kosaraju', "Kosaraju's Algorithm", 'technique', "Kosaraju's algorithm", refs=[_at('scc', 'kosaraju', 'Two searches and a reversed graph')]),
    _c('dsa.condensation', 'Condensation Graph', 'concept', 'condensation', refs=[_at('scc', 'condensation', 'One node per component')]),
    # Euler paths and flow
    _c('dsa.hierholzer', "Hierholzer's Algorithm", 'technique', "Hierholzer's algorithm", refs=[_at('euler-path', None, 'Use every edge once')]),
    _c('dsa.euler-path', 'Euler Path', 'problem', 'Euler path', refs=[_at('euler-path', None, 'Euler path')]),
    _c('dsa.max-flow', 'Maximum Flow', 'problem', 'max flow', refs=[_at('max-flow', None, 'Push as much as fits')]),
    _c('dsa.augmenting-path', 'Augmenting Path', 'technique', 'augmenting path'),
    _c('dsa.residual-graph', 'Residual Graph', 'concept', 'residual graph'),
    _c('dsa.ford-fulkerson', 'Ford-Fulkerson Method', 'technique', 'Ford-Fulkerson'),
    _c('dsa.edmonds-karp', 'Edmonds-Karp', 'technique', 'Edmonds-Karp', refs=[_at('max-flow', 'run', 'Shortest augmenting paths')]),
    _c('dsa.min-cut', 'Minimum Cut', 'problem', 'minimum cut'),
    _c('dsa.bipartite-matching', 'Bipartite Matching', 'problem', 'bipartite matching', refs=[_at('max-flow', None, 'Matching')]),
    # Problems the scenes solve
    _c('dsa.town-judge', 'Find the Town Judge', 'problem',
       definition='Find the one person everyone trusts who trusts nobody: in-degree n − 1, out-degree 0.', refs=[_at('degrees', None, 'Town judge')]),
    _c('dsa.course-schedule', 'Course Schedule', 'problem',
       definition='Order courses so each comes after its prerequisites, or report that a cycle makes it impossible.',
       refs=[_at('topological-sort', None, 'Course order')]),
    _c('cs.time-complexity', 'Time Complexity', 'analysis', definition='How the running time grows with the input size, in big-O.'),
]


def _r(source, rtype, target, description=None):
    r = {'source': source, 'target': target, 'type': rtype}
    if description:
        r['description'] = description
    return r


RELATIONS = [
    *[_r('dsa.graph-algorithm-map', 'related-to', t) for t in (
        'dsa.dfs', 'dsa.bfs', 'dsa.topological-sort', 'dsa.union-find', 'dsa.mst', 'dsa.shortest-path',
        'dsa.scc', 'dsa.euler-path', 'dsa.max-flow')],
    _r('dsa.graph-algorithm-map', 'uses', 'cs.time-complexity', 'The graph size says which algorithm is fast enough.'),
    # Representations
    _r('dsa.adjacency-list', 'part-of', 'dsa.graph', 'One way to store it: each node with its neighbours.'),
    _r('dsa.adjacency-matrix', 'part-of', 'dsa.graph'),
    _r('dsa.edge-list', 'part-of', 'dsa.graph'),
    _r('dsa.directed-graph', 'specializes', 'dsa.graph'),
    _r('dsa.undirected-graph', 'specializes', 'dsa.graph'),
    _r('dsa.dag', 'specializes', 'dsa.directed-graph'),
    _r('dsa.in-degree', 'specializes', 'dsa.degree'),
    _r('dsa.degree-peeling', 'uses', 'dsa.degree'),
    _r('dsa.town-judge', 'uses', 'dsa.in-degree'),
    _r('dsa.adjacency-list', 'prerequisite-of', 'dsa.dfs'),
    _r('dsa.adjacency-list', 'prerequisite-of', 'dsa.bfs'),
    _r('dsa.bfs', 'uses', 'dsa.sentinel', 'dist = -1 marks a node not reached yet, so dist doubles as the visited set.'),
    _r('dsa.two-colouring', 'uses', 'dsa.sentinel', 'color = -1: no team yet.'),
    _r('dsa.prim', 'uses', 'dsa.sentinel', 'The start entry (0, 0, -1) is reached from no node: it goes through the same loop and adds no edge.'),
    _r('dsa.dijkstra', 'uses', 'dsa.sentinel', 'Every distance starts at infinity: not found yet.'),
    _r('dsa.bellman-ford', 'uses', 'dsa.sentinel', 'Distances start at infinity; an edge from a node still at infinity is skipped.'),
    _r('dsa.sentinel', 'related-to', 'dsa.visited-set'),
    # Traversals
    _r('dsa.dfs', 'uses', 'dsa.visited-set'),
    _r('dsa.bfs', 'uses', 'dsa.visited-set'),
    _r('dsa.dfs', 'uses', 'dsa.recursion'),
    _r('dsa.bfs', 'uses', 'dsa.deque', 'The frontier is a queue.'),
    _r('dsa.bfs', 'solves', 'dsa.shortest-path', 'On unweighted graphs: the level is the distance.'),
    _r('dsa.multi-source-bfs', 'specializes', 'dsa.bfs'),
    _r('dsa.bfs', 'solves', 'dsa.implicit-graph', 'Fewest moves between two states, with neighbours generated on demand.'),
    _r('dsa.backtracking', 'uses', 'dsa.dfs', 'A DFS whose visited mark is undone when the call returns.'),
    _r('dsa.grid-traversal', 'uses', 'dsa.dfs'),
    _r('dsa.grid-traversal', 'uses', 'dsa.bfs'),
    _r('dsa.flood-fill', 'specializes', 'dsa.grid-traversal'),
    _r('dsa.dfs', 'solves', 'dsa.connected-components'),
    _r('dsa.union-find', 'solves', 'dsa.connected-components', 'Grouping as edges arrive, without a traversal.'),
    # Cycles and colouring
    _r('dsa.three-state-dfs', 'specializes', 'dsa.dfs'),
    _r('dsa.three-state-dfs', 'solves', 'dsa.graph-cycle-detection', 'In a directed graph.'),
    _r('dsa.three-state-dfs', 'uses', 'dsa.back-edge'),
    _r('dsa.skip-parent', 'solves', 'dsa.graph-cycle-detection', 'In an undirected graph.'),
    _r('dsa.kahn', 'solves', 'dsa.graph-cycle-detection', 'Nodes left with in-degree above 0 sit on a cycle.'),
    _r('dsa.union-find', 'solves', 'dsa.graph-cycle-detection', 'An edge joining two nodes already in one group closes a cycle.'),
    _r('dsa.two-colouring', 'solves', 'dsa.bipartite'),
    _r('dsa.two-colouring', 'uses', 'dsa.bfs'),
    _r('dsa.two-colouring', 'uses', 'dsa.dfs'),
    _r('dsa.odd-cycle', 'related-to', 'dsa.bipartite', 'A graph is bipartite exactly when it has no odd cycle.'),
    # Ordering and grouping
    _r('dsa.topological-sort', 'uses', 'dsa.dag', 'It exists exactly when the graph has no cycle.'),
    _r('dsa.topological-sort', 'solves', 'dsa.course-schedule'),
    _r('dsa.dfs-finish-order', 'specializes', 'dsa.topological-sort'),
    _r('dsa.dfs-finish-order', 'uses', 'dsa.dfs'),
    _r('dsa.kahn', 'specializes', 'dsa.topological-sort'),
    _r('dsa.kahn', 'uses', 'dsa.in-degree'),
    _r('dsa.kahn', 'uses', 'dsa.bfs'),
    _r('dsa.graph-cycle-detection', 'prerequisite-of', 'dsa.topological-sort'),
    _r('dsa.union-find', 'uses', 'dsa.path-compression'),
    _r('dsa.union-find', 'uses', 'dsa.union-by-rank'),
    # Spanning trees
    _r('dsa.kruskal', 'solves', 'dsa.mst'),
    _r('dsa.prim', 'solves', 'dsa.mst'),
    _r('dsa.kruskal', 'uses', 'dsa.union-find', 'Skip an edge whose ends are already joined.'),
    _r('dsa.kruskal', 'uses', 'dsa.edge-list', 'Sorted by weight.'),
    _r('dsa.prim', 'uses', 'dsa.heap'),
    _r('dsa.kruskal', 'maintains', 'dsa.cut-property'),
    _r('dsa.prim', 'maintains', 'dsa.cut-property'),
    _r('dsa.prim', 'related-to', 'dsa.dijkstra', 'Same loop; Prim keys by edge weight, Dijkstra by distance.'),
    # Shortest paths
    _r('dsa.dijkstra', 'solves', 'dsa.shortest-path', 'Non-negative weights.'),
    _r('dsa.dijkstra', 'uses', 'dsa.heap'),
    _r('dsa.dijkstra', 'uses', 'dsa.relaxation'),
    _r('dsa.zero-one-bfs', 'solves', 'dsa.shortest-path', 'Weights of 0 or 1.'),
    _r('dsa.zero-one-bfs', 'uses', 'dsa.deque', 'Free edges to the front, paid to the back.'),
    _r('dsa.zero-one-bfs', 'specializes', 'dsa.dijkstra', 'The same order of processing, kept by a deque because there are only two costs.'),
    _r('dsa.a-star', 'specializes', 'dsa.dijkstra', 'Priority = distance so far + a heuristic estimate of what is left.'),
    _r('dsa.a-star', 'uses', 'dsa.heuristic'),
    _r('dsa.a-star', 'uses', 'dsa.admissible-heuristic', 'An estimate that never overshoots keeps the answer optimal.'),
    _r('dsa.admissible-heuristic', 'specializes', 'dsa.heuristic'),
    _r('dsa.bellman-ford', 'solves', 'dsa.shortest-path', 'Negative edges allowed.'),
    _r('dsa.bellman-ford', 'uses', 'dsa.relaxation'),
    _r('dsa.bellman-ford', 'solves', 'dsa.negative-cycle', 'An edge still relaxing after n − 1 rounds.'),
    _r('dsa.floyd-warshall', 'solves', 'dsa.all-pairs-shortest-paths'),
    _r('dsa.floyd-warshall', 'uses', 'dsa.path-reconstruction', 'A next-hop table beside the distances.'),
    _r('dsa.path-reconstruction', 'solves', 'dsa.shortest-path', 'The route, not only its length.'),
    _r('dsa.all-pairs-shortest-paths', 'specializes', 'dsa.shortest-path'),
    _r('dsa.relaxation', 'prerequisite-of', 'dsa.dijkstra'),
    # Connectivity
    _r('dsa.low-link', 'uses', 'dsa.dfs'),
    _r('dsa.low-link', 'solves', 'dsa.bridge'),
    _r('dsa.low-link', 'solves', 'dsa.articulation-point'),
    _r('dsa.low-link', 'solves', 'dsa.scc', "Tarjan's algorithm."),
    _r('dsa.low-link', 'uses', 'dsa.discovery-time', 'The earliest one reachable from the subtree.'),
    _r('dsa.tarjan-scc', 'solves', 'dsa.scc'),
    _r('dsa.tarjan-scc', 'uses', 'dsa.low-link', 'A node whose low-link is its own discovery time roots a component.'),
    _r('dsa.kosaraju', 'solves', 'dsa.scc', 'Two passes: finish order, then the reversed graph.'),
    _r('dsa.kosaraju', 'uses', 'dsa.dfs-finish-order'),
    _r('dsa.condensation', 'uses', 'dsa.scc', 'One node per component.'),
    _r('dsa.condensation', 'specializes', 'dsa.dag'),
    _r('dsa.tarjan-scc', 'related-to', 'dsa.condensation', 'Its components come out in reverse topological order of the condensation.'),
    _r('dsa.kosaraju', 'related-to', 'dsa.condensation', 'Its components come out in topological order of the condensation.'),
    _r('dsa.scc', 'related-to', 'dsa.dag', 'Contracting each component gives a DAG.'),
    _r('dsa.scc', 'specializes', 'dsa.connected-components', 'For directed graphs: every node reaches every other.'),
    # Euler paths and flow
    _r('dsa.hierholzer', 'solves', 'dsa.euler-path'),
    _r('dsa.hierholzer', 'uses', 'dsa.dfs'),
    _r('dsa.euler-path', 'uses', 'dsa.degree', 'It exists only when at most two nodes have odd degree (or in ≠ out).'),
    _r('dsa.augmenting-path', 'solves', 'dsa.max-flow'),
    _r('dsa.augmenting-path', 'uses', 'dsa.residual-graph'),
    _r('dsa.augmenting-path', 'uses', 'dsa.bfs', 'Edmonds-Karp finds each path by BFS.'),
    _r('dsa.ford-fulkerson', 'solves', 'dsa.max-flow'),
    _r('dsa.ford-fulkerson', 'uses', 'dsa.augmenting-path', 'Push along one until none is left.'),
    _r('dsa.edmonds-karp', 'specializes', 'dsa.ford-fulkerson', 'Each path found by BFS.'),
    _r('dsa.edmonds-karp', 'uses', 'dsa.bfs'),
    _r('dsa.min-cut', 'related-to', 'dsa.max-flow', 'Equal in value: max-flow min-cut.'),
    _r('dsa.min-cut', 'uses', 'dsa.residual-graph', 'Read off what the source can still reach.'),
    _r('dsa.max-flow', 'solves', 'dsa.bipartite-matching', 'Source to one side, other side to sink, capacity 1.'),
    _r('dsa.bipartite-matching', 'uses', 'dsa.bipartite'),
]

KNOWLEDGE_GRAPH = {'mainConcept': 'dsa.graph-algorithm-map', 'concepts': CONCEPTS, 'relations': RELATIONS}

# Each code file's Illustration and Algorithm Recipe (structure diagrams), written in illustrations.ts beside this file
# (it shares the recipe helper with the TypeScript lesson builders): run it and attach both by code file id.
def illustrations():
    import subprocess
    raw = subprocess.run(['node', '--experimental-strip-types', '--no-warnings', '--import', './scripts/register-test-resolver.mjs',
                          'scripts/lesson_builders/graph-algorithms/illustrations.ts'], cwd=ROOT, check=True, capture_output=True, text=True).stdout
    return json.loads(raw)


ILLUSTRATIONS = illustrations()
for f in codeFiles:
    if f['id'] in ILLUSTRATIONS:
        f.update(ILLUSTRATIONS[f['id']])
missing = [f['id'] for f in codeFiles if f['id'] not in ILLUSTRATIONS]
assert not missing, f'code files without an illustration: {missing}'

lesson = {'title': 'Graph algorithms', 'glossary': GLOSSARY, 'knowledgeGraph': KNOWLEDGE_GRAPH, 'codeFiles': codeFiles, 'scenes': scenes}
out = ROOT / 'scenes/draft/graph-algorithms.json'
out.write_text(dumps_compact_leaves(stamped(lesson, out.stem)) + '\n')
print('wrote', out, len(scenes), 'scenes')
