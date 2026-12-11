"""Course Schedule (question 2, LeetCode 207 and 210): the steps of its scene, the code they run, and the recorded runs.

One graph plays every step: six courses, each prerequisite an arrow from the course needed to the course that needs
it. Its columns are its levels (what can be taken together), so the follow-up on parallel levels reads straight off
the picture.

    0 → 1 → 3 → 4
    0 → 2 → 3,  2 → 5

- brute force: try every order of the six (6! = 720) until one keeps each prerequisite first.
- optimal: Kahn's algorithm. indeg[c] counts what c still waits for; a course at 0 goes in the queue; taking it lowers
  the courses that need it. All n taken: an order. Fewer: the rest wait on each other, a cycle.
- levels (Apple: parallel compilation): the same, a whole round of zeros at a time.
- affected (Amazon: a service shuts down): everything reachable from it along the same arrows, by BFS.

Each frame records the line it ran (found by its text, never a number) and what the step draws.
"""
from lfu_cache import at_frame
from lru_cache import BLUE, DONE, GOLD, GREY, PINK, TEAL, VIOLET, col, cover, hoverable, line_of, note, recipe

N = 6
PREREQS = [[1, 0], [2, 0], [3, 1], [3, 2], [4, 3], [5, 2]]   # [course, prerequisite]: take the prerequisite first
ADJ = [[c for c, p in PREREQS if p == u] for u in range(N)]  # prerequisite -> the courses that need it
NODES = [(-4.5, 2.4), (-2.0, 3.5), (-2.0, 1.3), (0.5, 2.4), (3.0, 2.4), (0.5, 0.2)]
XS = [-4.5, -2.0, 0.5, 3.0]   # the level columns
VIEW = {'position': [0.0, -0.3, 15.0], 'target': [0.0, -0.3, 0]}
EXPECTED_ORDER = [0, 1, 2, 3, 5, 4]
EXPECTED_LEVELS = [[0], [1, 2], [3, 5], [4]]
FAILED = 2
EXPECTED_DFS = [0, 2, 5, 1, 3, 4]
CYCLE_EDGE = [1, 4]   # the insight's what-if: 1 also needs 4, so 4 → 1 closes 1 → 3 → 4 → 1
ADJ_CYC = [ADJ[u] + ([CYCLE_EDGE[0]] if u == CYCLE_EDGE[1] else []) for u in range(N)]
EXPECTED_AFFECTED = [3, 5, 4]
LEVEL_TONES = ['#77bfae', BLUE, VIOLET, '#e3b04f']
RED = '#e0645c'

SOURCE = """from collections import deque


def find_order(n, prerequisites):
    adj = [[] for _ in range(n)]    # course -> the courses that need it
    indeg = [0] * n                 # prerequisites each course still waits for
    for course, pre in prerequisites:
        adj[pre].append(course)
        indeg[course] += 1
    queue = deque(c for c in range(n) if indeg[c] == 0)
    order = []
    while queue:
        u = queue.popleft()         # waits for nothing: take it
        order.append(u)
        for v in adj[u]:
            indeg[v] -= 1           # one prerequisite fewer
            if indeg[v] == 0:
                queue.append(v)
    return order if len(order) == n else []   # fewer than n: a cycle


def can_finish(n, prerequisites):
    return len(find_order(n, prerequisites)) == n
"""

BRUTE_SOURCE = """from itertools import permutations


def find_order_brute(n, prerequisites):
    for order in permutations(range(n)):          # n! orders
        pos = {c: i for i, c in enumerate(order)}
        if all(pos[pre] < pos[course] for course, pre in prerequisites):
            return list(order)                    # every prerequisite first
    return []                                     # none works: a cycle
"""

INSIGHT_SOURCE = """def find_order_simple(n, prerequisites):
    waits = {c: set() for c in range(n)}       # course -> what it still waits for
    for course, pre in prerequisites:
        waits[course].add(pre)
    order = []
    while waits:
        free = next((c for c in waits if not waits[c]), None)
        if free is None:
            return []                          # all left wait on each other: a cycle
        del waits[free]                        # waits for nothing: take it
        order.append(free)
        for left in waits.values():
            left.discard(free)                 # one thing fewer to wait for
    return order
"""

DFS_SOURCE = """def find_order_dfs(n, prerequisites):
    adj = [[] for _ in range(n)]
    for course, pre in prerequisites:
        adj[pre].append(course)
    WHITE, GREY, BLACK = 0, 1, 2       # not seen, on the path now, finished
    color = [WHITE] * n
    post = []                          # courses in the order they finish

    def dfs(u):
        color[u] = GREY
        for v in adj[u]:
            if color[v] == GREY:       # back to a course still on the path
                return False           # a cycle
            if color[v] == WHITE and not dfs(v):
                return False
        color[u] = BLACK
        post.append(u)                 # everything that needs u is finished
        return True

    for c in range(n):
        if color[c] == WHITE and not dfs(c):
            return []
    return post[::-1]                  # reversed finish order
"""

LEVELS_SOURCE = """def build_levels(n, prerequisites):
    adj = [[] for _ in range(n)]
    indeg = [0] * n
    for course, pre in prerequisites:
        adj[pre].append(course)
        indeg[course] += 1
    level = [c for c in range(n) if indeg[c] == 0]
    levels = []
    while level:
        levels.append(level)        # all of these can build at once
        nxt = []
        for u in level:
            for v in adj[u]:
                indeg[v] -= 1
                if indeg[v] == 0:
                    nxt.append(v)   # ready once this round is done
        level = nxt
    return levels if sum(map(len, levels)) == n else None   # None: a cycle
"""

AFFECTED_SOURCE = """from collections import deque


def affected(n, dependencies, failed):
    dependents = [[] for _ in range(n)]   # service -> the services that need it
    for service, needs in dependencies:
        dependents[needs].append(service)
    seen = {failed}
    queue = deque([failed])
    while queue:
        u = queue.popleft()
        for v in dependents[u]:
            if v not in seen:             # each service once
                seen.add(v)
                queue.append(v)
    return seen - {failed}                # everything downstream of it
"""

TABLE, LEVELS, DOWN, NODES_TABLE = 'cs_kahn', 'cs_levels', 'cs_affected', 'cs_nodes'
DFS, DFS_CYC, NODES_CYC = 'cs_dfs', 'cs_dfs_cyc', 'cs_nodes_cyc'
COLOR_NAMES = {'WHITE': '0', 'GREY': '1', 'BLACK': '2'}   # the DFS's constants, for the Code panel's ✅ / ❌


def kahn_trace():
    L = lambda text, after=None: line_of(SOURCE, text, after)
    adj, indeg = [[] for _ in range(N)], [0] * N
    st = {'u': -1, 'v': -1, 'queue': [], 'order': [], 'counted': [], 'result': ''}
    frames = []

    def emit(line, message):
        frames.append({'line': line, 'message': message, 'u': st['u'], 'v': st['v'], 'indeg': list(indeg),
                       'queue': list(st['queue']), 'order': list(st['order']), 'counted': [list(e) for e in st['counted']],
                       'result': st['result'], 'n': N})

    emit(L('indeg = [0] * n'), f'{N} courses, {len(PREREQS)} prerequisites. Nothing counted yet.')
    for course, pre in PREREQS:
        st.update(u=pre, v=course)
        adj[pre].append(course)
        emit(L('adj[pre].append(course)'), f'[{course}, {pre}]: {course} needs {pre}. An arrow {pre} → {course}.')
        indeg[course] += 1
        st['counted'].append([pre, course])
        emit(L('indeg[course] += 1'), f'{course} now waits for {indeg[course]} course{"s" if indeg[course] != 1 else ""}.')
    st.update(u=-1, v=-1)
    st['queue'] = [c for c in range(N) if indeg[c] == 0]
    emit(L('queue = deque('), f'Waiting for nothing: {", ".join(map(str, st["queue"]))}. It can be taken now.')
    while True:
        emit(L('while queue'), 'The queue is empty: no course is ready.' if not st['queue'] else f'Ready: {", ".join(map(str, st["queue"]))}.')
        if not st['queue']:
            break
        u = st['queue'].pop(0)
        st.update(u=u, v=-1)
        emit(L('u = queue.popleft()'), f'Take {u}: nothing left before it.')
        st['order'].append(u)
        emit(L('order.append(u)'), f'Order so far: {", ".join(map(str, st["order"]))}.')
        for v in adj[u]:
            st['v'] = v
            indeg[v] -= 1
            emit(L('indeg[v] -= 1'), f'{u} → {v}: {v} waits for one course fewer, {indeg[v]} now.')
            ready = indeg[v] == 0
            emit(L('if indeg[v] == 0'), f'{v} is ready.' if ready else f'{v} still waits for {indeg[v]}.')
            if ready:
                st['queue'].append(v)
                emit(L('queue.append(v)'), f'{v} joins the queue.')
        st['v'] = -1
    st['u'] = -1
    st['result'] = ', '.join(map(str, st['order']))
    emit(L('return order if'), f'{len(st["order"])} of {N} taken: every course can be finished, in the order {st["result"]}.')
    assert st['order'] == EXPECTED_ORDER, st['order']
    return frames


def dfs_trace(adj, expect):
    """The DFS on adj: the expected order, or None when adj has a cycle (then the run stops at the back arrow)."""
    L = lambda text, after=None: line_of(DFS_SOURCE, text, after)
    color = [0] * N
    st = {'u': -1, 'v': -1, 'c': -1, 'path': [], 'post': [], 'back': -1, 'result': ''}
    frames = []
    names = ['not seen', 'on the path', 'finished']
    chain = lambda: ' → '.join(map(str, st['path']))

    def emit(line, message):
        frames.append({'line': line, 'message': message, 'u': st['u'], 'v': st['v'], 'c': st['c'], 'color': list(color),
                       'path': list(st['path']), 'post': list(st['post']), 'back': st['back'], 'result': st['result']})

    emit(L('post = []'), 'Arrows built. Three-colour DFS: every course starts WHITE, not seen yet.')

    def dfs(u):
        color[u] = 1
        st['path'].append(u)
        st.update(u=u, v=-1)
        emit(L('color[u] = GREY'), f'Enter {u}: GREY, on the path {chain()}.')
        for v in adj[u]:
            st.update(u=u, v=v)
            if color[v] == 1:
                st['back'] = v
                emit(L('if color[v] == GREY'), f'{u} → {v}: {v} is GREY, still on the path {chain()}. A back edge.')
                emit(L('return False', 'if color[v] == GREY'), f'A cycle: {chain()} → {v}. No order can put each of these first.')
                return False
            if color[v] == 0:
                emit(L('if color[v] == WHITE'), f'{u} → {v}: {v} is WHITE, not seen. Go into {v} first.')
                if not dfs(v):
                    return False
                st.update(u=u, v=-1)
                emit(L('for v in adj[u]'), f'Back in {u}, on the path {chain()}.')
            else:
                emit(L('if color[v] == WHITE'), f'{u} → {v}: {v} is BLACK, already finished. Nothing to do.')
        color[u] = 2
        st['path'].pop()
        st['post'].append(u)
        st.update(u=u, v=-1)
        emit(L('post.append(u)'), f'{u} finished: BLACK. Everything that needs it is done. post = {st["post"]}.')
        return True

    ok = True
    for c in range(N):
        st.update(u=-1, v=-1, c=c)
        if color[c] == 0:
            emit(L('if color[c] == WHITE'), f'{c} is not seen yet: search from it.')
            if not dfs(c):
                ok = False
                break
        else:
            emit(L('if color[c] == WHITE'), f'{c} is {names[color[c]]} already: skip it.')
    if ok:
        st.update(u=-1, v=-1)
        order = st['post'][::-1]
        st['result'] = ', '.join(map(str, order))
        emit(L('return post[::-1]'), f'The finish order, reversed: {st["result"]}. Each course finished after all that need it, so reversed it comes before them.')
        assert order == expect, order
    else:
        emit(L('return []', 'for c in range(n)'), 'A cycle was found: return [], no order exists.')
        assert expect is None
    return frames


def levels_trace():
    L = lambda text, after=None: line_of(LEVELS_SOURCE, text, after)
    indeg = [sum(1 for c, _ in PREREQS if c == v) for v in range(N)]
    st = {'u': -1, 'v': -1, 'level': [], 'nxt': [], 'levels': [], 'lvl': [-1] * N}
    frames = []

    def emit(line, message):
        frames.append({'line': line, 'message': message, 'u': st['u'], 'v': st['v'], 'indeg': list(indeg),
                       'level': list(st['level']), 'nxt': list(st['nxt']), 'lvl': list(st['lvl']),
                       'levelsText': '  '.join(f'[{", ".join(map(str, l))}]' for l in st['levels']) or '—', 'n': N})

    emit(L('indeg[course] += 1'), 'Arrows and indegrees, as in Kahn: ' + ', '.join(f'indeg[{c}] = {d}' for c, d in enumerate(indeg)) + '.')
    st['level'] = [c for c in range(N) if indeg[c] == 0]
    emit(L('level = [c for c'), f'Round 0: {", ".join(map(str, st["level"]))} waits for nothing.')
    while True:
        emit(L('while level'), 'Nothing left to build.' if not st['level'] else f'This round: {", ".join(map(str, st["level"]))}.')
        if not st['level']:
            break
        k = len(st['levels'])
        st['levels'].append(list(st['level']))
        for c in st['level']:
            st['lvl'][c] = k
        emit(L('levels.append(level)'), f'Level {k}: {", ".join(map(str, st["level"]))}, built together.')
        st['nxt'] = []
        for u in st['level']:
            st['u'] = u
            for v in ADJ[u]:
                st['v'] = v
                indeg[v] -= 1
                emit(L('indeg[v] -= 1', 'for u in level'), f'{u} → {v}: {v} waits for {indeg[v]} more.')
                if indeg[v] == 0:
                    st['nxt'].append(v)
                    emit(L('nxt.append(v)'), f'{v} is ready for the next round.')
            st['v'] = -1
        st['u'] = -1
        st['level'] = st['nxt']
        emit(L('level = nxt'), f'Next round: {", ".join(map(str, st["level"]))}.' if st['level'] else 'No course is ready for another round.')
    emit(L('return levels if'), f'{len(st["levels"])} levels: {frames[-1]["levelsText"]}. With enough workers, {len(st["levels"])} rounds instead of {N}: the longest chain.')
    assert st['levels'] == EXPECTED_LEVELS, st['levels']
    return frames


def affected_trace():
    L = lambda text, after=None: line_of(AFFECTED_SOURCE, text, after)
    st = {'u': -1, 'v': -1, 'seen': [FAILED], 'queue': [FAILED]}
    frames = []

    def emit(line, message, result=''):
        frames.append({'line': line, 'message': message, 'u': st['u'], 'v': st['v'], 'seen': list(st['seen']),
                       'queue': list(st['queue']), 'result': result})

    emit(L('queue = deque([failed])'), f'Service {FAILED} shuts down. Start from it.')
    while True:
        emit(L('while queue'), 'Nothing left to follow.' if not st['queue'] else f'To follow: {", ".join(map(str, st["queue"]))}.')
        if not st['queue']:
            break
        u = st['queue'].pop(0)
        st.update(u=u, v=-1)
        emit(L('u = queue.popleft()'), f'What needs {u}? ' + (', '.join(map(str, ADJ[u])) if ADJ[u] else 'Nothing.'))
        for v in ADJ[u]:
            st['v'] = v
            new = v not in st['seen']
            emit(L('if v not in seen'), f'{v} needs {u}: ' + ('it fails too.' if new else 'already counted.'))
            if new:
                st['seen'].append(v)
                st['queue'].append(v)
                emit(L('queue.append(v)'), f'{v} is down; what needs {v} is next.')
        st['v'] = -1
    st['u'] = -1
    down = [s for s in st['seen'] if s != FAILED]
    emit(L('return seen - {failed}'), f'Down with {FAILED}: {", ".join(map(str, down))}. Services 0 and 1 are upstream and keep running.', ', '.join(map(str, down)))
    assert down == EXPECTED_AFFECTED, down
    return frames


# ── What the steps draw ──
def graph(color, edge_color='', edge_width='1.4', label='pre → course', nodes=NODES_TABLE):
    """The six courses as the run colours them, each prerequisite an arrow to the course that needs it."""
    return {'id': 'cs-graph', 'type': 'graph', 'label': label, 'labelSide': 'top', 'lengthExpr': str(N), 'valueExpr': 'idx',
            'positionExpr': [f"dataTable('{NODES_TABLE}', idx, 'x')", f"dataTable('{NODES_TABLE}', idx, 'y')", '0'],
            'nodeShape': 'rect', 'nodeWidth': 0.85, 'nodeHeight': 0.85, 'nodeCornerRadius': 0.42, 'valueLabel': 'inside', 'showIndices': False,
            'axisLabels': 'plane', 'colorExpr': color,
            'connectTo': {'indexExpr': f"dataTable('{nodes}', idx, 'adj')", 'pinned': True, 'arrow': True, 'bendExpr': '0.06', 'color': '#7f93aa',
                          **({'colorExpr': edge_color, 'highlightExpr': f"not equalText({edge_color}, '')"} if edge_color else {}), 'widthExpr': edge_width}}


def array(id, label, table, field, origin, color=None, highlight=None, length=None, symbol=None, cell_color=None):
    a = f"arrayAt({col(table, field)}, idx)"
    return {'id': id, 'type': 'array', 'label': label, 'labelSide': 'left', 'origin': origin, 'cellSize': 0.95, 'fontSize': 15, 'indexFontSize': 10,
            'axisLabels': 'plane', 'labelSize': 0.42, 'lengthExpr': length or f"arrayCount({col(table, field)})", 'valueExpr': a,
            **({'color': color} if color else {}), **({'colorExpr': cell_color} if cell_color else {}),
            **({'highlightExpr': highlight} if highlight else {}), **({'codeSymbol': symbol} if symbol else {}),
            **({'showIndices': False} if length is None else {})}


# Colour keys, each a data table (a string array literal reads as JavaScript to the trust check).
LEGENDS = {'cs_key_kahn': [('waits', GREY), ('ready (in queue)', PINK), ('taking now', GOLD), ('taken', DONE)],
           'cs_key_dfs': [('WHITE: not seen', GREY), ('GREY: on the path', PINK), ('visiting now', GOLD), ('BLACK: finished', DONE)],
           'cs_key_down': [('failed', RED), ('down too', PINK), ('following', GOLD), ('still up', GREY)]}
TONES = 'cs_tones'


def legend(table, y=-4.9):
    items = LEGENDS[table]
    return {'id': 'cs-legend', 'type': 'graph', 'label': '', 'lengthExpr': str(len(items)),
            'valueExpr': f"dataTable('{table}', idx, 'text')", 'itemType': 'string',
            'positionExpr': ['-4.05 + idx * 2.7', str(y), '0'], 'nodeShape': 'rect', 'nodeWidth': 2.5, 'nodeHeight': 0.5, 'nodeCornerRadius': 0.15,
            'valueLabel': 'inside', 'showIndices': False, 'axisLabels': 'plane',
            'colorExpr': f"dataTable('{table}', idx, 'color')"}


def kahn_elements():
    c = lambda name: col(TABLE, name)
    taken = f"keyIndex({c('order')}, idx) >= 0"
    queued = f"keyIndex({c('queue')}, idx) >= 0"
    color = f"idx == {c('u')} ? '{GOLD}' : ({taken} ? '{DONE}' : ({queued} ? '{PINK}' : (idx == {c('v')} ? '{TEAL}' : '{GREY}')))"
    edge = f"idx == {c('u')} and to == {c('v')} ? '{GOLD}' : ''"
    width = f"keyIndex({c('counted')}, [idx, to]) >= 0 ? 2.2 : 0.6"
    return [
        graph(color, edge, width),
        array('cs-indeg', 'indeg', TABLE, 'indeg', [-3.6, -1.3, 0], length=str(N), symbol='indeg', highlight=f"idx == {c('v')}",
              cell_color=f"{taken} ? '{DONE}' : (arrayAt({c('indeg')}, idx) == 0 ? '{PINK}' : '')"),
        array('cs-queue', 'queue', TABLE, 'queue', [-3.6, -2.5, 0], color=PINK, symbol='queue'),
        array('cs-order', 'order', TABLE, 'order', [-3.6, -3.7, 0], color='#77bfae', symbol='order'),
        {'id': 'cs-u', 'type': 'expression_label', 'position': [3.6, -1.3, 0],
         'textExpr': f"{c('u')} < 0 ? 'u: —' : concat('u = ', string({c('u')}))"},
        {'id': 'cs-v', 'type': 'expression_label', 'position': [3.6, -2.2, 0],
         'textExpr': f"{c('v')} < 0 ? 'v: —' : concat('v = ', string({c('v')}))"},
        {'id': 'cs-result', 'type': 'expression_label', 'position': [3.6, -3.4, 0],
         'textExpr': f"equalText({c('result')}, '') ? '' : concat('order: ', {c('result')})"},
        legend('cs_key_kahn'),
    ]


def dfs_elements(table, nodes=NODES_TABLE):
    c = lambda name: col(table, name)
    state = f"arrayAt({c('color')}, idx)"
    color = (f"idx == {c('back')} ? '{RED}' : (idx == {c('u')} ? '{GOLD}' : ({state} == 2 ? '{DONE}' : "
             f"({state} == 1 ? '{PINK}' : (idx == {c('v')} ? '{TEAL}' : '{GREY}'))))")
    edge = f"idx == {c('u')} and to == {c('v')} ? ({c('back')} >= 0 ? '{RED}' : '{GOLD}') : ''"
    return [
        graph(color, edge, nodes=nodes),
        array('cs-d-color', 'color', table, 'color', [-3.6, -1.3, 0], length=str(N), symbol='color', highlight=f"idx == {c('v')}",
              cell_color=f"{state} == 2 ? '{DONE}' : ({state} == 1 ? '{PINK}' : '')"),
        array('cs-d-path', 'path', table, 'path', [-3.6, -2.5, 0], color=PINK),
        array('cs-d-post', 'post', table, 'post', [-3.6, -3.7, 0], color='#77bfae', symbol='post'),
        {'id': 'cs-u', 'type': 'expression_label', 'position': [4.4, -1.3, 0],
         'textExpr': f"{c('u')} < 0 ? 'u: —' : concat('u = ', string({c('u')}))"},
        {'id': 'cs-v', 'type': 'expression_label', 'position': [4.4, -2.2, 0],
         'textExpr': f"{c('v')} < 0 ? 'v: —' : concat('v = ', string({c('v')}))"},
        {'id': 'cs-result', 'type': 'expression_label', 'position': [4.4, -3.4, 0],
         'textExpr': f"{c('back')} >= 0 ? 'cycle: no order' : (equalText({c('result')}, '') ? '' : concat('order: ', {c('result')}))"},
        legend('cs_key_dfs'),
    ]


def levels_elements():
    c = lambda name: col(LEVELS, name)
    color = (f"idx == {c('u')} ? '{GOLD}' : (arrayAt({c('lvl')}, idx) >= 0 ? dataTable('{TONES}', arrayAt({c('lvl')}, idx), 'color') : "
             f"(keyIndex({c('nxt')}, idx) >= 0 ? '{PINK}' : (idx == {c('v')} ? '{TEAL}' : '{GREY}')))")
    edge = f"idx == {c('u')} and to == {c('v')} ? '{GOLD}' : ''"
    heads = [note(f'cs-level-{k}', f'level {k}', [x, 4.5, 0], LEVEL_TONES[k], 12) for k, x in enumerate(XS)]
    return [
        graph(color, edge, label=''), *heads,
        array('cs-l-indeg', 'indeg', LEVELS, 'indeg', [-3.6, -1.3, 0], length=str(N), symbol='indeg', highlight=f"idx == {c('v')}"),
        array('cs-l-level', 'level', LEVELS, 'level', [-3.6, -2.5, 0], color=GOLD, symbol='level'),
        array('cs-l-nxt', 'nxt', LEVELS, 'nxt', [-3.6, -3.7, 0], color=PINK, symbol='nxt'),
        {'id': 'cs-l-levels', 'type': 'expression_label', 'position': [0.0, -4.9, 0], 'textExpr': f"concat('levels: ', {c('levelsText')})"},
    ]


def affected_elements():
    c = lambda name: col(DOWN, name)
    seen = f"keyIndex({c('seen')}, idx) >= 0"
    color = f"idx == {FAILED} ? '{RED}' : (idx == {c('u')} ? '{GOLD}' : ({seen} ? '{PINK}' : (idx == {c('v')} ? '{TEAL}' : '{GREY}')))"
    edge = f"idx == {c('u')} and to == {c('v')} ? '{GOLD}' : ''"
    return [
        graph(color, edge, label='service → what needs it'),
        array('cs-a-queue', 'queue', DOWN, 'queue', [-3.6, -1.3, 0], color=GOLD, symbol='queue'),
        array('cs-a-seen', 'seen', DOWN, 'seen', [-3.6, -2.5, 0], color=PINK, symbol='seen'),
        {'id': 'cs-a-result', 'type': 'expression_label', 'position': [-1.0, -3.7, 0],
         'textExpr': f"equalText({c('result')}, '') ? '' : concat('down: ', {c('result')})"},
        legend('cs_key_down'),
    ]


# ── The Code panel: sections, hovers, illustrations ──
def sections():
    s = SOURCE
    return [
        {'id': 'cs-build', 'title': 'Arrows and indegrees', 'from': line_of(s, 'def find_order'), 'to': line_of(s, 'indeg[course] += 1'),
         'hint': 'adj[pre] lists the courses that need pre; indeg[c] counts what c waits for.'},
        {'id': 'cs-start', 'title': 'Start from what waits for nothing', 'from': line_of(s, 'queue = deque('), 'to': line_of(s, 'order = []')},
        {'id': 'cs-take', 'title': 'Take one, free what needed it', 'from': line_of(s, 'while queue'), 'to': line_of(s, 'queue.append(v)'),
         'hint': 'Each course is taken once and each arrow followed once: O(V + E).'},
        {'id': 'cs-check', 'title': 'All taken, or a cycle', 'from': line_of(s, 'return order if'), 'to': line_of(s, 'return len(find_order'),
         'hint': 'A course on a cycle never reaches indegree 0, so it is never taken: fewer than n means a cycle.',
         'prompt': "Explain why Kahn's algorithm takes fewer than n courses exactly when the prerequisites have a cycle."},
    ]


def annotations():
    s = SOURCE
    return [
        {'name': 'find_order', 'text': "Kahn's algorithm: a topological order of the courses, or `[]` when the prerequisites have a cycle. $O(V + E)$ time and space.",
         'concepts': {'main': 'dsa.kahn', 'related': ['dsa.topological-sort', 'dsa.in-degree', 'dsa.graph-cycle-detection']}},
        {'name': 'adj', 'text': 'The arrows, stored at their start: `adj[pre]` lists the courses that need `pre`, the ones taking it may free.'},
        {'name': 'indeg', 'text': 'In-degree: how many prerequisites each course still waits for. 0 means it can be taken now.'},
        {'name': 'queue', 'text': 'The courses ready now (indegree 0), first ready first taken. A stack works as well: any ready course can go next.'},
        {'name': 'order', 'text': 'The courses in the order they were taken: every prerequisite before the courses that need it.'},
        {'line': line_of(s, 'return order if'), 'text': 'On a cycle every course waits for another on it: none ever reaches 0, so none is taken.'},
        {'name': 'can_finish', 'text': 'LeetCode 207 asks only yes or no: all n taken.'},
    ]


def structure():
    """The data on the example: the arrows, each course's indegree, and the queue it starts from."""
    indeg = [sum(1 for x, _ in PREREQS if x == c) for c in range(N)]
    return {
        'title': 'adj and indeg for [[1,0],[2,0],[3,1],[3,2],[4,3],[5,2]]',
        'layout': 'row', 'gap': 'lg', 'align': 'start',
        'items': [
            {'kind': 'graph', 'id': 'g', 'label': 'courses', 'directed': True, 'nodes': list(range(N)),
             'edges': [[p, c] for c, p in PREREQS]},
            {'kind': 'map', 'id': 'adj', 'label': 'adj', 'header': ['course', 'needed by'],
             'entries': [{'key': u, 'value': {'kind': 'array', 'id': f'adj{u}', 'items': ADJ[u], 'indices': False}} for u in range(N)]},
            {'kind': 'group', 'id': 'state', 'layout': 'column', 'items': [
                {'kind': 'array', 'id': 'indeg', 'label': 'indeg', 'indices': True,
                 'items': [{'id': f'd{c}', 'value': d} | ({'tone': 'good'} if d == 0 else {}) for c, d in enumerate(indeg)]},
                {'kind': 'queue', 'id': 'q', 'label': 'queue', 'items': [c for c in range(N) if indeg[c] == 0]}]},
        ],
        'links': [{'id': 'start', 'from': 'indeg.d0', 'to': 'q.0', 'line': 'dashed', 'tone': 'good', 'label': 'indeg 0'}],
        'caption': 'Taking a course lowers indeg of each course in its adj list; one that reaches 0 joins the queue.',
    }


def recipe_kahn():
    return recipe("Kahn's algorithm: Course Schedule in O(V + E)", [
        {'title': 'Build', 'text': 'adj[pre].append(course) · indeg[course] += 1'},
        {'title': 'Start', 'text': 'queue = every course with indeg 0'},
        {'title': 'Take u from the queue', 'text': 'order.append(u) · for v in adj[u]: indeg[v] -= 1, at 0 → queue', 'tone': 'accent'},
        {'title': 'Check', 'text': 'len(order) == n → that order · fewer → a cycle', 'tone': 'good'},
    ], 'Nothing on a cycle ever reaches indegree 0: what is left over is the cycle.')


def structure_brute():
    """Two of the n! orders against the arrows: one keeps every prerequisite first, one puts 1 before 0."""
    order = lambda oid, label, items, bad=(): {'kind': 'array', 'id': oid, 'label': label, 'indices': True,
                                                'items': [{'id': f'{oid}{c}', 'value': c} | ({'tone': 'bad'} if c in bad else {}) for c in items]}
    return {
        'title': 'find_order_brute: try every order, check every arrow',
        'layout': 'row', 'gap': 'lg', 'align': 'center',
        'items': [
            {'kind': 'graph', 'id': 'g', 'label': 'pre → course', 'directed': True, 'nodes': list(range(N)),
             'edges': [[p, c] for c, p in PREREQS]},
            {'kind': 'group', 'id': 'tries', 'layout': 'column', 'items': [
                order('ok', 'try 0 1 2 3 4 5: every arrow forward ✓', [0, 1, 2, 3, 4, 5]) | {'tone': 'good'},
                order('no', 'try 1 0 2 3 4 5: 1 before 0 ✗', [1, 0, 2, 3, 4, 5], bad=(0, 1))]},
        ],
        'caption': f'{N} courses: {720} orders, each checked against all {len(PREREQS)} arrows. O(n! · E).',
    }


def recipe_brute():
    return recipe('Brute force: every order', [
        {'title': 'Each order', 'text': 'for order in permutations(range(n))'},
        {'title': 'Positions', 'text': 'pos[c] = where course c sits'},
        {'title': 'Check', 'text': 'all(pos[pre] < pos[course]) → return order', 'tone': 'accent'},
        {'title': 'None works', 'text': 'return [] : a cycle · O(n! · E)', 'tone': 'bad'},
    ], 'Correct but hopeless past about 10 courses: which course could safely go first?')


def sections_dfs():
    s = DFS_SOURCE
    return [
        {'id': 'cs-d-build', 'title': 'Arrows and colours', 'from': line_of(s, 'def find_order_dfs'), 'to': line_of(s, 'post = []'),
         'hint': 'WHITE: not seen; GREY: on the current path; BLACK: finished.'},
        {'id': 'cs-d-dfs', 'title': 'Go deep, finish last', 'from': line_of(s, 'def dfs(u)'), 'to': line_of(s, 'return True'),
         'hint': 'A course finishes only after every course that needs it has. Meeting a GREY course means the path came back to itself: a cycle.',
         'prompt': 'Explain why a GREY neighbour means a cycle but a BLACK one does not.'},
        {'id': 'cs-d-run', 'title': 'Every course, then reverse', 'from': line_of(s, 'for c in range(n)'), 'to': line_of(s, 'return post[::-1]'),
         'hint': 'Reversed finish order puts each course before everything that needs it. O(V + E).'},
    ]


def waits_for(edges, taken=()):
    """What each course not taken still waits for."""
    return {c: [p for x, p in edges if x == c and p not in taken] for c in range(N) if c not in taken}


def structure_insight():
    """The courses left, the free ones green: at the start, once 0 is taken, and where a cycle (1 also needs 4) gets stuck."""
    def left(id, label, edges, taken=(), tone='good'):
        waits = waits_for(edges, taken)
        # Free courses are green; when none is free, all that is left is the cycle.
        marked = [c for c, w in waits.items() if not w] if tone == 'good' else list(waits)
        return {'kind': 'graph', 'id': id, 'label': label, 'directed': True,
                'nodes': [{'id': f'{id}{c}', 'label': str(c)} | ({'tone': tone} if c in marked else {}) for c in waits],
                'edges': [[f'{id}{p}', f'{id}{c}'] for c, p in edges if c in waits and p in waits]}
    looped, taken = [*PREREQS, CYCLE_EDGE], ()
    while free := [c for c, w in waits_for(looped, taken).items() if not w]:
        taken += tuple(free)
    assert sorted(taken) == [0, 2, 5], taken
    return {
        'title': 'Take whatever waits for nothing',
        'layout': 'row', 'gap': 'lg', 'align': 'center',
        'items': [left('a', 'start: 0 is free', PREREQS), left('b', '0 taken: 1 and 2 free', PREREQS, (0,)),
                  left('x', 'if 1 needed 4: stuck', looped, taken, 'bad')],
        'caption': 'Green: no arrow points at it, so take it, and its arrows go too. With the cycle, 0, 2 and 5 go; then 1, 3 and 4 wait on each other forever.',
    }


def structure_dfs():
    post = EXPECTED_DFS[::-1]
    return {
        'title': 'find_order_dfs: the finish order, reversed',
        'layout': 'row', 'gap': 'lg', 'align': 'center',
        'items': [
            {'kind': 'graph', 'id': 'g', 'label': 'pre → course', 'directed': True, 'nodes': list(range(N)),
             'edges': [[p, c] for c, p in PREREQS]},
            {'kind': 'group', 'id': 'out', 'layout': 'column', 'items': [
                {'kind': 'array', 'id': 'post', 'label': 'post: as they finish', 'indices': True, 'items': post},
                {'kind': 'array', 'id': 'order', 'label': 'post[::-1]: the order', 'indices': True, 'tone': 'good', 'items': EXPECTED_DFS}]},
        ],
        'links': [{'from': 'post', 'to': 'order', 'label': 'reversed'}],
        'caption': 'Deepest first: 4 finishes first, 0 last. A GREY course met again is still on the path: a cycle.',
    }


def recipe_dfs():
    return recipe('DFS: finish order, reversed', [
        {'title': 'Start', 'text': 'every course WHITE · post = []'},
        {'title': 'Enter u', 'text': 'color[u] = GREY: on the path'},
        {'title': 'Each v that needs u', 'text': 'GREY → a cycle · WHITE → dfs(v) · BLACK → skip', 'tone': 'accent'},
        {'title': 'Leave u', 'text': 'color[u] = BLACK · post.append(u)'},
        {'title': 'Answer', 'text': 'post[::-1] · O(V + E)', 'tone': 'good'},
    ], 'What finishes last goes first. Kahn, later, builds the order from the front instead.')


def structure_levels():
    level = lambda k, items: {'kind': 'set', 'id': f'l{k}', 'label': f'level {k}', 'items': items} | ({'tone': 'accent'} if k == 0 else {})
    return {
        'title': 'build_levels: each round of zeros builds together',
        'layout': 'row', 'gap': 'lg', 'align': 'center',
        'items': [level(k, items) for k, items in enumerate(EXPECTED_LEVELS)],
        'links': [{'from': f'l{k}', 'to': f'l{k + 1}', 'label': 'then'} for k in range(len(EXPECTED_LEVELS) - 1)],
        'caption': f'{len(EXPECTED_LEVELS)} rounds for {N} courses: the longest chain, 0 → 1 → 3 → 4, sets the count.',
    }


def recipe_levels():
    return recipe('Levels: Kahn a round at a time', [
        {'title': 'Build', 'text': 'adj and indeg, as before'},
        {'title': 'Round 0', 'text': 'level = every course with indeg 0'},
        {'title': 'Each round', 'text': 'levels.append(level) · lower its successors · those at 0 → nxt', 'tone': 'accent'},
        {'title': 'Then', 'text': 'level = nxt, until empty · all n placed, else a cycle', 'tone': 'good'},
    ], 'The number of levels is the longest chain of prerequisites: the least time with unlimited workers.')


def structure_affected():
    return {
        'title': f'affected(failed={FAILED}): everything downstream',
        'layout': 'row', 'gap': 'lg', 'align': 'center',
        'items': [
            {'kind': 'graph', 'id': 'g', 'label': 'service → what needs it', 'directed': True,
             'nodes': [{'id': f's{s}', 'label': str(s)} | ({'tone': 'bad'} if s == FAILED else {'tone': 'warn'} if s in EXPECTED_AFFECTED else {}) for s in range(N)],
             'edges': [[f's{p}', f's{c}'] for c, p in PREREQS]},
            {'kind': 'set', 'id': 'down', 'label': 'returned', 'items': EXPECTED_AFFECTED, 'tone': 'warn'},
        ],
        'caption': 'A BFS along the arrows from the failed service. Reverse the arrows to ask what a service needs instead.',
    }


def recipe_affected():
    return recipe('What fails downstream', [
        {'title': 'Arrows', 'text': 'dependents[needs].append(service)'},
        {'title': 'Start', 'text': 'seen = {failed} · queue = [failed]'},
        {'title': 'BFS', 'text': 'each v that needs u, not seen → seen, queue', 'tone': 'accent'},
        {'title': 'Answer', 'text': 'seen − {failed}: O(V + E)', 'tone': 'good'},
    ], 'Same graph, a different question: reachability, not order.')


def steps(card_ids, keep):
    """The scene's steps: (codeFiles, data, steps). keep: elements every step shows."""
    kahn, levels, down = kahn_trace(), levels_trace(), affected_trace()
    deep, looped = dfs_trace(ADJ, EXPECTED_DFS), dfs_trace(ADJ_CYC, None)
    clear = [{'id': '*'}, {'type': 'slider'}]
    slider = lambda trace: [{'id': 'frame', 'label': 'Execution state', 'min': 0, 'max': len(trace) - 1, 'step': 1, 'default': 0, 'reset': True}]
    still = VIEW
    ready = next(k for k, f in enumerate(kahn) if f['queue'] and not f['order'])
    run = kahn_elements()
    # The still steps draw no highlight: a highlighted part dims what is around it, the notes included.
    calm = {k: v for k, v in run[0]['connectTo'].items() if k not in ('colorExpr', 'highlightExpr')} | {'widthExpr': '1.6'}
    plain = {**run[0], 'colorExpr': f"arrayAt({col(TABLE, 'indeg')}, idx) == 0 ? '{PINK}' : '{GREY}'", 'connectTo': calm}
    grey = {**run[0], 'colorExpr': f"'{GREY}'", 'connectTo': calm}
    indeg = {k: v for k, v in run[1].items() if k != 'highlightExpr'}
    data = {NODES_TABLE: [{'x': x, 'y': y, 'adj': ADJ[i]} for i, (x, y) in enumerate(NODES)], TABLE: kahn, LEVELS: levels, DOWN: down, DFS: deep, DFS_CYC: looped,
            NODES_CYC: [{'x': x, 'y': y, 'adj': ADJ_CYC[i]} for i, (x, y) in enumerate(NODES)],
            TONES: [{'color': t} for t in LEVEL_TONES], **{k: [{'text': t, 'color': h} for t, h in v] for k, v in LEGENDS.items()}}
    files = [
        {'id': 'course-schedule', 'path': 'interview/course_schedule.py', 'language': 'python', 'source': SOURCE,
         'sections': cover(SOURCE, sections()), 'annotations': hoverable(SOURCE, annotations()), 'structure': structure(), 'recipe': recipe_kahn(),
         'locations': [{'line': f['line'], 'scene': 'topological-sort', 'step': 'optimal', 'snapshot': k, 'label': f"Kahn · {f['message']}"} for k, f in enumerate(kahn)]},
        {'id': 'course-schedule-brute', 'path': 'interview/course_schedule_brute.py', 'language': 'python', 'source': BRUTE_SOURCE,
         'annotations': hoverable(BRUTE_SOURCE, [
             {'name': 'find_order_brute', 'text': 'Every order of the n courses until one keeps each prerequisite first: $O(n! \\cdot E)$.'},
             {'line': line_of(BRUTE_SOURCE, 'permutations(range(n))'), 'text': '6 courses: 720 orders; 20 courses: about $2.4 \\times 10^{18}$.'}]),
         'structure': structure_brute(), 'recipe': recipe_brute()},
        {'id': 'course-schedule-simple', 'path': 'interview/course_schedule_simple.py', 'language': 'python', 'source': INSIGHT_SOURCE, 'structure': structure_insight(),
         'annotations': hoverable(INSIGHT_SOURCE, [
             {'name': 'find_order_simple', 'text': 'The insight as plain code: keep taking a course that waits for nothing. It searches all of them each time, $O(V^2 + E)$; Kahn keeps the ready ones in a queue instead.'},
             {'name': 'waits', 'text': 'For each course not taken yet, the prerequisites it still waits for.'},
             {'line': line_of(INSIGHT_SOURCE, 'return []'), 'text': 'Courses are left but none is free: they wait on each other, so there is a cycle.'}])},
        {'id': 'course-schedule-dfs', 'path': 'interview/course_schedule_dfs.py', 'language': 'python', 'source': DFS_SOURCE,
         'sections': cover(DFS_SOURCE, sections_dfs()), 'structure': structure_dfs(), 'recipe': recipe_dfs(),
         'annotations': hoverable(DFS_SOURCE, [
             {'name': 'find_order_dfs', 'text': 'Topological order by depth-first search: reversed finish order, or `[]` on a cycle. $O(V + E)$.',
              'concepts': {'main': 'dsa.dfs', 'related': ['dsa.three-state-dfs', 'dsa.dfs-finish-order', 'dsa.topological-sort', 'dsa.graph-cycle-detection']}},
             {'name': 'color', 'text': 'WHITE (0): not seen. GREY (1): entered, not finished: on the current path. BLACK (2): finished.'},
             {'name': 'post', 'text': 'Courses as they finish. A course finishes after every course that needs it, so reversed it is an order.'},
             {'line': line_of(DFS_SOURCE, 'if color[v] == GREY'), 'text': 'A GREY course is an ancestor on the current path: the arrow back to it closes a cycle. A BLACK one is finished and safe.'},
             {'line': line_of(DFS_SOURCE, 'return post[::-1]'), 'text': 'Reversed: last finished first. Kahn builds the order from the front; DFS from the back.'}]),
         'locations': [{'line': f['line'], 'scene': 'topological-sort', 'step': 'dfs', 'snapshot': k, 'label': f"DFS · {f['message']}"} for k, f in enumerate(deep)]},
        {'id': 'course-levels', 'path': 'interview/course_levels.py', 'language': 'python', 'source': LEVELS_SOURCE,
         'annotations': hoverable(LEVELS_SOURCE, [
             {'name': 'build_levels', 'text': 'Kahn, a whole round of indegree-0 courses at a time: each round can build in parallel.'},
             {'name': 'level', 'text': 'This round: every course whose prerequisites are all in earlier rounds.'},
             {'name': 'nxt', 'text': 'The courses this round frees: the next round.'}]),
         'structure': structure_levels(), 'recipe': recipe_levels()},
        {'id': 'service-affected', 'path': 'interview/affected_services.py', 'language': 'python', 'source': AFFECTED_SOURCE,
         'annotations': hoverable(AFFECTED_SOURCE, [
             {'name': 'affected', 'text': 'Every service that needs the failed one, directly or through others: a BFS along the dependency arrows, $O(V + E)$.'},
             {'name': 'seen', 'text': 'The services already found down: each is queued once, so a diamond (two paths to one service) is not counted twice.'}]),
         'structure': structure_affected(), 'recipe': recipe_affected()},
    ]
    pairs = [note(f'cs-pair-{i}', f'[{c}, {p}]: {c} needs {p}', [-2.6 + 4.6 * (i // 3), -1.0 - 0.85 * (i % 3), 0], '#c9d4e2', 12) for i, (c, p) in enumerate(PREREQS)]
    side = lambda prefix, items, x=-0.5, y=-1.0, gap=0.9: [note(f'{prefix}-{i}', t, [x, y - gap * i, 0], c, 12) for i, (t, c) in enumerate(items)]
    steps = [
        {'id': 'problem', 'camera': still, 'title': 'The problem',
         'description': f'{N} courses and prerequisite pairs [course, pre]: pre must come first. Can every course be finished (LC 207), and in what order (LC 210)?',
         'prompt': 'Teach LeetCode 207 and 210 from this graph. First ask the learner to turn the pairs into arrows (pre → course), then to name a valid order by hand, and what would make the answer "impossible".',
         'remove': clear, 'add': [*keep, at_frame(grey, 0), *pairs,
                                  note('cs-q', 'An order with every arrow pointing forward?', [-0.5, -3.9, 0], GOLD, 13)]},
        {'id': 'brute-force', 'camera': still, 'title': 'Brute force first',
         'description': 'Try every order of the courses until one puts each prerequisite first: n! orders, each checked against every pair. 6 courses: 720 orders; 20 courses: 2.4 × 10¹⁸.',
         'prompt': 'Have the learner state the brute force and its cost, O(n!·E), then ask what a faster method would have to notice: which course could safely go first?',
         'codeRef': {'file': 'course-schedule-brute', 'line': line_of(BRUTE_SOURCE, 'permutations(range(n))')},
         'remove': clear, 'add': [*keep, at_frame(grey, 0),
                                  *side('cs-brute', [('try 0 1 2 3 4 5: every arrow forward ✓', TEAL), ('try 1 0 2 3 4 5: 1 before 0 ✗', RED),
                                                     ('n! orders × E checks: 720 for 6 courses', '#c9d4e2'), ('Which course can safely go first?', GOLD)])]},
        {'id': 'dfs', 'camera': VIEW, 'title': 'The DFS solution',
         'description': 'The intuitive fast answer: a three-colour DFS. Go as deep as the arrows lead; a course finishes once every course that needs it has. Reversed, the finish order is an order. O(V + E).',
         'descriptionExpr': col(DFS, 'message'),
         'prompt': 'Step through. When a course turns BLACK, ask why everything that needs it is already finished. At the end, ask why the finish order is reversed. Later, after Kahn, compare the two orders (both valid, different).',
         'sliders': slider(deep), 'codeRef': {'file': 'course-schedule-dfs', 'lineExpr': col(DFS, 'line'), 'codeNames': COLOR_NAMES},
         'remove': clear, 'add': [*keep, *dfs_elements(DFS)]},
        {'id': 'dfs-cycle', 'camera': VIEW, 'title': 'DFS meets a cycle',
         'description': f'What if {CYCLE_EDGE[0]} also needed {CYCLE_EDGE[1]} (an arrow {CYCLE_EDGE[1]} → {CYCLE_EDGE[0]})? The search walks 0 → 1 → 3 → 4 and meets 1 again while it is still GREY, on the path. That arrow is a back edge: a cycle, so no order exists.',
         'descriptionExpr': col(DFS_CYC, 'message'),
         'prompt': 'Before stepping, ask the learner to predict where the search first meets a GREY course. At the red arrow, ask why GREY means a cycle and BLACK would not (a BLACK course and everything its arrows lead to are finished, so it cannot lead back to the path).',
         'sliders': slider(looped), 'codeRef': {'file': 'course-schedule-dfs', 'lineExpr': col(DFS_CYC, 'line'), 'codeNames': COLOR_NAMES},
         'remove': clear, 'add': [*keep, *dfs_elements(DFS_CYC, NODES_CYC)]},
        {'id': 'insight', 'camera': still, 'title': 'The insight',
         'description': 'A course that waits for nothing (indegree 0, pink) can go now. Taking it frees the courses that needed it. On a cycle every course waits for another, so none of them ever gets to 0: what is never taken is the cycle.',
         'prompt': 'Show the pink course 0: nothing points at it. Ask what taking it changes (1 and 2 each lose a prerequisite). Then ask: if 1 also needed 4, which courses could never be taken (1, 3 and 4 wait on each other), and how would an algorithm notice (they never reach indegree 0)?',
         'codeRef': {'file': 'course-schedule-simple', 'line': line_of(INSIGHT_SOURCE, 'free = next(')},
         'remove': clear, 'add': [*keep, at_frame(plain, ready), at_frame(indeg, ready),
                                  *side('cs-ins', [('pink: indegree 0, take it; that frees 1 and 2', PINK),
                                                   ('if 1 also needed 4: 1 → 3 → 4 → 1 never reach 0', RED),
                                                   ('never taken = on a cycle', GOLD)], y=-2.5)]},
        {'id': 'optimal', 'camera': VIEW, 'title': 'The optimal solution',
         'description': "Kahn's algorithm. Count each course's prerequisites (indeg), queue those at 0, and take them one by one, lowering the courses that need them. All n taken: that is an order. O(V + E).",
         'descriptionExpr': col(TABLE, 'message'),
         'prompt': 'Step through. While the arrows are counted, ask what indeg means. At each take, ask the learner to predict which courses become ready. At the end, ask what len(order) < n would have meant.',
         'sliders': slider(kahn), 'codeRef': {'file': 'course-schedule', 'lineExpr': col(TABLE, 'line')},
         'remove': clear, 'add': [*keep, *run]},
        {'id': 'levels', 'camera': VIEW, 'title': 'Follow-up: levels that run in parallel',
         'description': "Apple's version: order the frameworks so independent ones compile at once. Take every course at indegree 0 together as one level, then the ones they free: 4 levels here, the longest chain.",
         'descriptionExpr': col(LEVELS, 'message'),
         'prompt': 'Step through the rounds. Ask why 3 and 5 can build together but 3 and 4 cannot. Ask how many rounds with unlimited workers (the longest chain of prerequisites) and how the code differs from plain Kahn (a whole level per loop instead of one course).',
         'sliders': slider(levels), 'codeRef': {'file': 'course-levels', 'lineExpr': col(LEVELS, 'line')},
         'remove': clear, 'add': [*keep, *levels_elements()]},
        {'id': 'affected', 'camera': VIEW, 'title': 'Follow-up: what fails downstream',
         'description': f"Amazon's version: service {FAILED} shuts down; which others fail? Everything that needs it, directly or through others: a BFS from it along the dependency arrows. Here {', '.join(map(str, EXPECTED_AFFECTED))}.",
         'descriptionExpr': col(DOWN, 'message'),
         'prompt': 'Step through the BFS. Ask why 0 and 1 survive (they are upstream). Then the other Amazon follow-up: does adding "a needs b" create a cycle? Ask which search answers it (from a along these arrows: if b is reachable, the new arrow b → a closes a cycle).',
         'sliders': slider(down), 'codeRef': {'file': 'service-affected', 'lineExpr': col(DOWN, 'line')},
         'remove': clear, 'add': [*keep, *affected_elements()]},
        {'id': 'practice', 'camera': still, 'title': 'Practice next',
         'description': 'LeetCode 207 Course Schedule, then 210 Course Schedule II (return the order). Then the same idea elsewhere: 269 Alien Dictionary (build the graph from word order), 310 Minimum Height Trees (peel leaves by degree), 2050 Parallel Courses III (levels with durations).',
         'prompt': 'Suggest 207, then 210, then 269 Alien Dictionary and 2050 Parallel Courses III. Ask the learner to also write the DFS version (three colours: a grey node met again is a cycle) and compare it with Kahn.',
         'remove': clear, 'add': [*keep, *side('cs-pr', [
             ('207 Course Schedule: can all be finished?', GOLD), ('210 Course Schedule II: return the order', GOLD),
             ('269 Alien Dictionary: build the graph from word order', '#c9d4e2'), ('310 Minimum Height Trees: peel leaves by degree', '#c9d4e2'),
             ('2050 Parallel Courses III: levels with durations', '#c9d4e2'), ('Also: the DFS version, a grey node met again = a cycle', TEAL)],
             x=-0.5, y=3.6, gap=0.9)]},
    ]
    return files, data, steps
