"""Number of Islands (LeetCode 200): the steps of its scene, the code they run, and the recorded runs.

One grid plays every step: three islands of three cells. Two of them touch only at a corner, so the picture itself asks
whether diagonals count (they do not).

    1 1 0 0 1
    1 0 0 1 1
    0 0 1 0 0
    0 0 1 1 0

- brute force: from every land cell, search its whole island from scratch; count the island at its first cell.
- insight: sink an island the first time it is touched, and it can never be counted again.
- optimal: scan the grid; each '1' still there is a new island, sunk by a DFS.
- union-find (LeetCode 305): cells turn to land one at a time; each joins the islands beside it.

A queue version of the optimal one (num_islands_bfs) is there to compare with, for grids too large to recurse on.
Each frame records the line it ran (found by its text, never a number) and what the step draws.
"""
from lru_cache import BLUE, GOLD, PINK, TEAL, VIOLET, col, cover, hoverable, line_of, note, recipe

SCENE = 'number-of-islands'
GRID = ['11001', '10011', '00100', '00110']
ROWS, COLS = len(GRID), len(GRID[0])
EXPECTED = 3
WATER, ORANGE, RED, TEXT = '#2c3b4e', '#e5a65c', '#e0645c', '#c9d4e2'
ISLE = [VIOLET, ORANGE, TEAL]                      # the islands' colours, in the order the scan finds them
X0, Y0 = -0.2, 3.6                                 # the middle of cell (0, 0); cells are 1 apart, the grid centred in the view
POSITIONS = [(0, 0), (0, 1), (1, 3), (2, 2), (1, 2), (1, 1), (0, 1)]   # union-find's land, as it appears (the last again)
COUNTS = [1, 1, 2, 3, 2, 1, 1]

SOURCE = """def num_islands(grid):
    rows, cols = len(grid), len(grid[0])

    def sink(r, c):
        if not (0 <= r < rows and 0 <= c < cols) or grid[r][c] != '1':
            return
        grid[r][c] = '0'            # visited: it can never be counted again
        sink(r + 1, c)
        sink(r - 1, c)
        sink(r, c + 1)
        sink(r, c - 1)

    count = 0
    for r in range(rows):
        for c in range(cols):
            if grid[r][c] == '1':
                count += 1          # land no island so far has reached
                sink(r, c)
    return count
"""

BRUTE_SOURCE = """def num_islands_brute(grid):
    rows, cols = len(grid), len(grid[0])

    def island_of(r, c):            # its whole island, searched from scratch
        seen, stack = {(r, c)}, [(r, c)]
        while stack:
            x, y = stack.pop()
            for near in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                nr, nc = near
                if 0 <= nr < rows and 0 <= nc < cols and grid[nr][nc] == '1' and near not in seen:
                    seen.add(near)
                    stack.append(near)
        return seen

    count = 0
    for r in range(rows):
        for c in range(cols):
            if grid[r][c] == '1' and min(island_of(r, c)) == (r, c):
                count += 1          # count an island once, at its first cell
    return count
"""

BFS_SOURCE = """from collections import deque


def num_islands_bfs(grid):
    rows, cols = len(grid), len(grid[0])
    count = 0
    for r in range(rows):
        for c in range(cols):
            if grid[r][c] != '1':
                continue
            count += 1
            grid[r][c] = '0'
            queue = deque([(r, c)])
            while queue:
                x, y = queue.popleft()
                for nr, nc in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                    if 0 <= nr < rows and 0 <= nc < cols and grid[nr][nc] == '1':
                        grid[nr][nc] = '0'      # sunk when queued, not when taken
                        queue.append((nr, nc))
    return count
"""

UNION_SOURCE = """def num_islands2(rows, cols, positions):
    parent = {}                     # land cell -> its parent; a root is its own

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]   # halve the path on the way up
            x = parent[x]
        return x

    count, counts = 0, []
    for r, c in positions:
        if (r, c) not in parent:    # the same cell may come twice
            parent[(r, c)] = (r, c)
            count += 1              # an island of its own, until it touches one
            for near in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
                if near in parent:
                    a, b = find((r, c)), find(near)
                    if a != b:
                        parent[a] = b
                        count -= 1  # two islands become one
        counts.append(count)
    return counts
"""


def run(source, name, *args):
    space = {}
    exec(source, space)   # our own source, above
    return space[name](*args)


def fresh():
    return [list(row) for row in GRID]


for _s, _f in ((SOURCE, 'num_islands'), (BRUTE_SOURCE, 'num_islands_brute'), (BFS_SOURCE, 'num_islands_bfs')):
    assert run(_s, _f, fresh()) == EXPECTED, _f
assert run(UNION_SOURCE, 'num_islands2', ROWS, COLS, POSITIONS) == COUNTS

TABLE, UNION, CELLS = 'ni_dfs', 'ni_union', 'ni_cells'
idx = lambda r, c: r * COLS + c
cell = lambda r, c: f'({r}, {c})'
NEAR = [('r + 1, c', 1, 0, 'below'), ('r - 1, c', -1, 0, 'above'), ('r, c + 1', 0, 1, 'right'), ('r, c - 1', 0, -1, 'left')]


def islands():
    """Per cell, the island it is in (0, 1, 2 in scan order), −1 for water."""
    isle, k = [-1] * (ROWS * COLS), 0
    for r in range(ROWS):
        for c in range(COLS):
            if GRID[r][c] == '1' and isle[idx(r, c)] < 0:
                todo = [(r, c)]
                while todo:
                    x, y = todo.pop()
                    if 0 <= x < ROWS and 0 <= y < COLS and GRID[x][y] == '1' and isle[idx(x, y)] < 0:
                        isle[idx(x, y)] = k
                        todo += [(x + dr, y + dc) for _, dr, dc, _ in NEAR]
                k += 1
    return isle


ISLES = islands()
LAND = sum(i >= 0 for i in ISLES)
FIRSTS = [ISLES.index(k) for k in range(EXPECTED)]
VISITS = [ISLES.count(i) if i >= 0 else 0 for i in ISLES]        # how often the brute force's searches enter each cell


def dfs_trace():
    """The scan and its sinks. Per frame: cur (the cell looked at, −1 none, also for one off the grid); r, c (the code's,
    −1 before the scan); grid (the rows as the code holds them) and flat (the same, one list); isle (per cell, the island it was sunk with, −1 none); stack (the waiting calls, as cells and as texts);
    calls (their call sites, for the Code panel); count. The refused calls are shown for the first island only."""
    L = lambda text, after=None: line_of(SOURCE, text, after)
    grid = fresh()
    st = {'cur': -1, 'isle': [-1] * (ROWS * COLS), 'stack': [], 'calls': [], 'count': 0, 'result': '', 'r': -1, 'c': -1}
    frames = []

    def emit(line, message):
        frames.append({'line': line, 'message': message, 'cur': st['cur'], 'r': st['r'], 'c': st['c'],
                       'grid': [list(row) for row in grid], 'flat': [v for row in grid for v in row], 'isle': list(st['isle']),
                       'stack': [idx(*x) for x in st['stack']], 'stackText': [cell(*x) for x in st['stack']], 'calls': list(st['calls']),
                       'count': st['count'], 'result': st['result']})

    def sink(r, c, site):
        st['stack'].append((r, c))
        st['calls'].append(site)
        inside = 0 <= r < ROWS and 0 <= c < COLS
        st.update(cur=idx(r, c) if inside else -1, r=r, c=c)
        if not inside or grid[r][c] != '1':
            if st['count'] == 1:
                why = 'off the grid' if not inside else 'already sunk' if st['isle'][idx(r, c)] >= 0 else 'water'
                emit(L('return', 'if not (0 <= r'), f'sink{cell(r, c)}: {why}. Return.')
        else:
            grid[r][c] = '0'
            st['isle'][idx(r, c)] = st['count'] - 1
            land = [(r + dr, c + dc, side) for _, dr, dc, side in NEAR
                    if 0 <= r + dr < ROWS and 0 <= c + dc < COLS and grid[r + dr][c + dc] == '1']
            emit(L("grid[r][c] = '0'"), f'Sink {cell(r, c)}: it belongs to island {st["count"]}. ' +
                 (f'Land beside it: {", ".join(f"{cell(x, y)} {side}" for x, y, side in land)}.' if land else 'No land left beside it: go back.'))
            for text, dr, dc, _ in NEAR:
                sink(r + dr, c + dc, L(f'sink({text})'))
        st['stack'].pop()
        st['calls'].pop()

    emit(L('count = 0'), f'{ROWS} rows, {COLS} columns. Look at every cell once, left to right, top to bottom.')
    for r in range(ROWS):
        for c in range(COLS):
            st.update(cur=idx(r, c), r=r, c=c)
            if grid[r][c] == '1':
                st['count'] += 1
                emit(L('count += 1'), f'{cell(r, c)} is still 1: no island so far reached it, so it is a new one. count = {st["count"]}. Sink all of it.')
                sink(r, c, L('sink(r, c)', 'count += 1'))
            else:
                emit(L("if grid[r][c] == '1'"), f'{cell(r, c)} is 0: ' + (f'sunk with island {ISLES[idx(r, c)] + 1}, already counted.' if GRID[r][c] == '1' else 'water.'))
    st.update(cur=-1, result=str(st['count']))
    emit(L('return count'), f'{st["count"]} islands. Each cell is scanned once and sunk at most once: O(R · C).')
    assert st['count'] == EXPECTED
    return frames


def union_trace():
    """Land added one cell at a time. Per frame: cur (the cell being added) and r, c (the code's, −1 before the first);
    parent (the land cells, its keys); nb (the neighbour being joined, −1 none);
    up (per cell, its parent's index, −1 for water and for a root: the arrows); isle (per cell, its island's colour);
    count; counts; at (the place in positions)."""
    L = lambda text, after=None: line_of(UNION_SOURCE, text, after)
    parent, tint, frames = {}, {}, []
    st = {'cur': -1, 'nb': -1, 'count': 0, 'counts': [], 'at': -1, 'r': -1, 'c': -1}

    def root(x):
        while parent[x] != x:
            x = parent[x]
        return x

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def emit(line, message):
        cells = [(r, c) for r in range(ROWS) for c in range(COLS)]
        frames.append({'line': line, 'message': message, 'cur': st['cur'], 'r': st['r'], 'c': st['c'], 'parent': [list(x) for x in parent], 'nb': st['nb'], 'count': st['count'], 'counts': list(st['counts']), 'at': st['at'],
                       'up': [idx(*parent[x]) if x in parent and parent[x] != x else -1 for x in cells],
                       'isle': [tint[root(x)] if x in parent else -1 for x in cells]})

    emit(L('parent = {}'), 'All water. Cells turn to land one at a time; after each one, how many islands are there?')
    for k, p in enumerate(POSITIONS):
        st.update(cur=idx(*p), nb=-1, at=k, r=p[0], c=p[1])
        if p in parent:
            emit(L('if (r, c) not in parent'), f'{cell(*p)} is land already: nothing changes.')
        else:
            parent[p] = p
            # A colour no other island is using.
            tint[p] = next(i for i in range(9) if i not in {tint[root(x)] for x in parent if x != p})
            st['count'] += 1
            emit(L('count += 1'), f'{cell(*p)} turns to land: an island of its own, its own root. count = {st["count"]}.')
            for _, dr, dc, side in NEAR:
                near = (p[0] + dr, p[1] + dc)
                if near in parent:
                    a, b = find(p), find(near)
                    st['nb'] = idx(*near)
                    if a != b:
                        parent[a] = b
                        st['count'] -= 1
                        emit(L('parent[a] = b'), f'Land {side}, {cell(*near)}, in another island: root {cell(*a)} now points to root {cell(*b)}. Two islands become one: count = {st["count"]}.')
                    else:
                        emit(L('if a != b'), f'Land {side}, {cell(*near)}, has the same root: already one island.')
        st['counts'] = st['counts'] + [st['count']]
        st['nb'] = -1
        emit(L('counts.append(count)'), f'After {cell(*p)}: {st["count"]} island{"" if st["count"] == 1 else "s"}.')
    st['cur'] = -1
    emit(L('return counts'), f'{st["counts"]}: the count after each cell, without ever scanning the grid again.')
    assert st['counts'] == COUNTS
    return frames


# ── What the steps draw ──
def board(value, color, connect=None, size=0.92):
    """The grid where the step colours it, one square a cell, with its row and column numbers."""
    d = lambda c: f"dataTable('{CELLS}', idx, '{c}')"
    return [
        {'id': 'ni-grid', 'type': 'graph', 'label': '', 'codeSymbol': 'grid', 'lengthExpr': str(ROWS * COLS), 'valueExpr': value, 'itemType': 'string',
         'positionExpr': [d('x'), d('y'), '0'], 'nodeShape': 'rect', 'nodeWidth': size, 'nodeHeight': size, 'nodeCornerRadius': 0.12,
         'valueLabel': 'inside', 'showIndices': False, 'axisLabels': 'plane', 'colorExpr': color, **({'connectTo': connect} if connect else {})},
        *[note(f'ni-row-{r}', str(r), [X0 - 0.85, Y0 - r, 0], '#8fa3ba', 11) for r in range(ROWS)],
        *[note(f'ni-col-{c}', str(c), [X0 + c, Y0 + 0.8, 0], '#8fa3ba', 11) for c in range(COLS)],
    ]


def isle_color(isle, other):
    """An expression: the colour of island number `isle`, else `other`."""
    return f"{isle} == 0 ? '{ISLE[0]}' : ({isle} == 1 ? '{ISLE[1]}' : ({isle} == 2 ? '{ISLE[2]}' : {other}))"


OWN = f"dataTable('{CELLS}', idx, 'isle')"
PLAIN = f"dataTable('{CELLS}', idx, 'v')"
LEGENDS = {'ni_key_dfs': [('water', WATER), ('land', BLUE), ('looking at', GOLD), ('call waiting', PINK)],
           'ni_key_union': [('water', WATER), ('new land', GOLD), ('neighbour', PINK), ('an island', VIOLET)]}


def legend(table):
    return {'id': 'ni-legend', 'type': 'graph', 'label': '', 'lengthExpr': str(len(LEGENDS[table])),
            'valueExpr': f"dataTable('{table}', idx, 'text')", 'itemType': 'string',
            'positionExpr': ['-2.25 + idx * 2.7', '-4.9', '0'], 'nodeShape': 'rect', 'nodeWidth': 2.5, 'nodeHeight': 0.5, 'nodeCornerRadius': 0.15,
            'valueLabel': 'inside', 'showIndices': False, 'axisLabels': 'plane', 'colorExpr': f"dataTable('{table}', idx, 'color')"}


def dfs_elements():
    c = lambda name: col(TABLE, name)
    v, isle = f"arrayAt({c('flat')}, idx)", f"arrayAt({c('isle')}, idx)"
    land = f"(equalText({v}, '1') ? '{BLUE}' : '{WATER}')"
    color = f"idx == {c('cur')} ? '{GOLD}' : (keyIndex({c('stack')}, idx) >= 0 ? '{PINK}' : ({isle_color(isle, land)}))"
    return [
        *board(v, color),
        {'id': 'ni-stack', 'type': 'stack', 'arrayLayout': 'horizontal', 'label': 'calls', 'itemType': 'text', 'origin': [-0.2, -1.9, 0], 'cellSize': 1.3,
         'showTop': False, 'containerColor': PINK, 'fontSize': 14, 'axisLabels': 'plane', 'color': PINK,
         'lengthExpr': f"arrayCount({c('stackText')})", 'valueExpr': f"arrayAt({c('stackText')}, idx)"},
        {'id': 'ni-count', 'type': 'expression_label', 'position': [1.8, 5.6, 0],
         'textExpr': f"equalText({c('result')}, '') ? concat('count = ', string({c('count')})) : concat('islands: ', {c('result')})"},
        note('ni-sunk', 'sunk: 0, in its island\'s colour', [1.8, -0.4, 0], TEXT, 11),
        legend('ni_key_dfs'),
    ]


def union_elements():
    c = lambda name: col(UNION, name)
    isle = f"arrayAt({c('isle')}, idx)"
    color = f"idx == {c('cur')} ? '{GOLD}' : (idx == {c('nb')} ? '{PINK}' : ({isle_color(isle, chr(39) + WATER + chr(39))}))"
    arr = lambda id, label, n, value, y, **rest: {
        'id': id, 'type': 'array', 'itemType': 'text', 'label': label, 'labelSide': 'left', 'origin': [-1.65, y, 0], 'cellSize': 1.15, 'fontSize': 14,
        'axisLabels': 'plane', 'labelSize': 0.42, 'lengthExpr': n, 'valueExpr': value, 'showIndices': False, 'codeSymbol': label, **rest}
    return [
        *board(f"{isle} >= 0 ? '1' : ''", color,
               {'indexExpr': f"arrayAt({c('up')}, idx)", 'pinned': True, 'arrow': True, 'color': '#e8eef6', 'widthExpr': '2.4'}, size=0.66),   # room between the cells for the arrows
        arr('ni-positions', 'positions', str(len(POSITIONS)), "dataTable('ni_positions', idx, 't')", -1.5,
            colorExpr=f"idx == {c('at')} ? '{GOLD}' : (idx < {c('at')} ? '{BLUE}' : '#56677c')"),
        arr('ni-counts', 'counts', f"arrayCount({c('counts')})", f"concat('', arrayAt({c('counts')}, idx))", -2.9, color=TEAL),
        {'id': 'ni-count', 'type': 'expression_label', 'position': [1.8, 5.6, 0], 'textExpr': f"concat('count = ', string({c('count')}))"},
        note('ni-arrow', 'arrow: a cell to its parent. A root has none', [1.8, -0.4, 0], TEXT, 11),
        legend('ni_key_union'),
    ]


# ── The Code panel: sections, hovers, illustrations ──
def sections():
    s = SOURCE
    return [
        {'id': 'ni-stop', 'title': 'Where a sink stops', 'from': line_of(s, 'def num_islands'), 'to': line_of(s, 'return', 'if not (0 <= r'),
         'hint': 'Off the grid, water, or sunk already: nothing to do. Check the bounds before reading the cell.'},
        {'id': 'ni-sink', 'title': 'Sink it, then its four neighbours', 'from': line_of(s, "grid[r][c] = '0'"), 'to': line_of(s, 'sink(r, c - 1)'),
         'hint': 'Sink the cell first, then call on each side. No diagonals.',
         'prompt': 'Explain why the cell must be sunk before the four calls: what would two neighbouring land cells do to each other otherwise?'},
        {'id': 'ni-scan', 'title': 'Each land cell left is a new island', 'from': line_of(s, 'count = 0'), 'to': line_of(s, 'return count'),
         'hint': 'Scan every cell. A 1 still there belongs to no island counted so far: count it, and sink all of it.',
         'prompt': 'Explain why a 1 met by the scan is always a new island, and why two nested loops with a search inside still cost O(R · C).'},
    ]


def annotations():
    s = SOURCE
    return [
        {'name': 'num_islands', 'text': 'Counts groups of `1`s joined up, down, left or right. $O(R \\cdot C)$ time; the recursion can hold $O(R \\cdot C)$ calls. It sinks the caller\'s grid.',
         'concepts': {'main': 'dsa.number-of-islands', 'related': ['dsa.flood-fill', 'dsa.dfs', 'dsa.visited-set']}, 'see': {'file': 'islands-bfs', 'label': 'with a queue'}},
        {'name': 'grid', 'text': "Rows of `'1'` (land) and `'0'` (water). LeetCode gives **strings**, not numbers: comparing with `1` would find no land at all."},
        {'name': 'sink', 'text': 'Turns the whole island holding `(r, c)` to water: a flood fill.', 'concepts': {'main': 'dsa.flood-fill', 'related': ['dsa.dfs']}},
        {'name': 'count', 'text': 'Islands found so far.'},
        {'line': line_of(s, 'if not (0 <= r'), 'text': 'The bounds come first: `grid[-1][c]` is not an error in Python, it reads the last row, and would join the top edge to the bottom one.'},
        {'line': line_of(s, "grid[r][c] = '0'"), 'text': 'The visited mark, kept in the grid itself. If the input must not change, keep a `seen` set instead: $O(R \\cdot C)$ more memory.', 'concepts': {'main': 'dsa.visited-set'}},
        {'line': line_of(s, 'sink(r, c)', 'count += 1'), 'text': 'On an all-land 300 × 300 grid this can go 90,000 calls deep; Python stops at about 1,000. Use a queue or your own stack there.'},
    ]


def structure():
    grid = [[{'value': GRID[r][c], 'tone': 'accent'} if ISLES[idx(r, c)] == 1 else {'value': '0', 'tone': 'good'} if ISLES[idx(r, c)] == 0 else GRID[r][c]
             for c in range(COLS)] for r in range(ROWS)]
    return {
        'title': 'num_islands: the scan has just met the second island',
        'layout': 'row', 'gap': 'lg', 'align': 'center',
        'items': [
            {'kind': 'matrix', 'id': 'grid', 'label': 'grid', 'rows': grid, 'indices': True},
            {'kind': 'group', 'id': 'now', 'layout': 'column', 'gap': 'md', 'align': 'start', 'items': [
                {'kind': 'value', 'id': 'first', 'label': 'island 1', 'value': 'sunk, 3 cells', 'tone': 'good'},
                {'kind': 'value', 'id': 'count', 'label': 'count', 'value': '1 → 2', 'tone': 'accent'},
            ]},
        ],
        'links': [{'from': 'grid.0.4', 'to': 'count', 'label': 'still 1: new', 'tone': 'accent'}],
        'caption': 'Sunk cells read 0, so the scan passes over them: every 1 it meets is a new island.',
    }


def recipe_dfs():
    return recipe('Number of Islands: scan, count, sink', [
        {'title': 'Scan every cell', 'text': "grid[r][c] == '1' → a new island: count += 1"},
        {'title': 'Sink all of it', 'text': "sink(r, c): off the grid or not '1' → return", 'tone': 'accent'},
        {'title': 'Mark, then spread', 'text': "grid[r][c] = '0' · sink the 4 neighbours"},
        {'title': 'Return count', 'text': 'O(R · C): each cell sunk at most once', 'tone': 'good'},
    ], 'Touch an island, sink it. What is still land when you get there is new.')


def sections_brute():
    s = BRUTE_SOURCE
    return [
        {'id': 'ni-b-search', 'title': 'Search a whole island', 'from': line_of(s, 'def num_islands_brute'), 'to': line_of(s, 'return seen'),
         'hint': 'A stack and a seen set of its own, thrown away after each search.'},
        {'id': 'ni-b-count', 'title': 'From every land cell', 'from': line_of(s, 'count = 0'), 'to': line_of(s, 'return count'),
         'hint': 'An island is counted by one of its cells only: the first in scan order.',
         'prompt': 'Explain how often an island of k cells is searched, and what that costs when the whole grid is land.'},
    ]


def annotations_brute():
    s = BRUTE_SOURCE
    return [
        {'name': 'num_islands_brute', 'text': 'Searches the island again from every one of its cells. An island of $k$ cells costs $k^2$ visits: $O((R \\cdot C)^2)$ when all is land.',
         'concepts': {'main': 'dsa.number-of-islands', 'related': ['dsa.dfs', 'cs.time-complexity']}, 'see': {'file': 'islands', 'label': 'each cell once'}},
        {'name': 'island_of', 'text': 'Every cell of the island holding `(r, c)`, found with a stack.'},
        {'name': 'seen', 'text': 'The cells this search has reached. Forgotten when it returns, which is the waste.', 'concepts': {'main': 'dsa.visited-set'}},
        {'line': line_of(s, 'min(island_of'), 'text': 'Tuples compare row first, then column, so `min` is the island\'s first cell in scan order.'},
    ]


def structure_brute():
    rows = [[str(VISITS[idx(r, c)]) if VISITS[idx(r, c)] else '' for c in range(COLS)] for r in range(ROWS)]
    return {
        'title': 'num_islands_brute: how often each cell is visited',
        'layout': 'row', 'gap': 'lg', 'align': 'center',
        'items': [
            {'kind': 'matrix', 'id': 'visits', 'label': 'visits', 'rows': rows, 'indices': True},
            {'kind': 'box', 'id': 'cost', 'title': f'{sum(VISITS)} visits', 'text': f'{LAND} searches for {LAND} land cells', 'tone': 'bad'},
        ],
        'caption': 'Every cell of an island starts a search of the whole island: k cells, k² visits.',
    }


def recipe_brute():
    return recipe('Number of Islands the slow way', [
        {'title': 'Every land cell', 'text': 'search its whole island, from scratch'},
        {'title': 'Count it once', 'text': 'only when this is the island\'s first cell', 'tone': 'accent'},
        {'title': 'Cost', 'text': 'an island of k cells: k searches of k cells', 'tone': 'bad'},
    ], 'Right, but each search forgets what it saw. What if the mark stayed?')


def sections_bfs():
    s = BFS_SOURCE
    return [
        {'id': 'ni-q-scan', 'title': 'Scan for land', 'from': line_of(s, 'from collections'), 'to': line_of(s, 'continue'),
         'hint': 'As in the recursive version: every cell once, water and sunk cells skipped.'},
        {'id': 'ni-q-start', 'title': 'A new island', 'from': line_of(s, 'count += 1'), 'to': line_of(s, 'queue = deque'),
         'hint': 'Count it, sink its first cell, and queue that cell.'},
        {'id': 'ni-q-spread', 'title': 'Spread from the queue', 'from': line_of(s, 'while queue'), 'to': line_of(s, 'return count'),
         'hint': 'Take a cell; sink and queue each land neighbour.',
         'prompt': 'Explain why a cell is sunk when it is queued: how many times could one cell enter the queue if it were sunk only when taken?'},
    ]


def annotations_bfs():
    s = BFS_SOURCE
    return [
        {'name': 'num_islands_bfs', 'text': 'The same scan and sink, with a queue in place of recursion: nothing to overflow. $O(R \\cdot C)$ time; the queue holds about $\\min(R, C)$ cells.',
         'concepts': {'main': 'dsa.number-of-islands', 'related': ['dsa.flood-fill', 'dsa.bfs', 'dsa.queue']}, 'see': {'file': 'islands', 'label': 'with recursion'}},
        {'name': 'queue', 'text': 'Cells sunk whose neighbours are still to be looked at.', 'concepts': {'main': 'dsa.queue', 'related': ['dsa.bfs']}},
        {'line': line_of(s, "grid[nr][nc] = '0'"), 'text': 'Marked as it joins. Marked only on leaving, a cell with two queued neighbours would be queued twice.', 'concepts': {'main': 'dsa.visited-set'}},
    ]


def structure_bfs():
    return {
        'title': 'num_islands_bfs: the first island, from (0, 0)',
        'layout': 'row', 'gap': 'lg', 'align': 'center',
        'items': [
            {'kind': 'matrix', 'id': 'grid', 'label': 'grid', 'indices': True,
             'rows': [[{'value': '0', 'tone': 'good'} if ISLES[idx(r, c)] == 0 else GRID[r][c] for c in range(COLS)] for r in range(ROWS)]},
            {'kind': 'queue', 'id': 'queue', 'label': 'queue', 'items': [{'value': '(1, 0)', 'tone': 'good'}, {'value': '(0, 1)', 'tone': 'good'}]},
        ],
        'caption': 'Both neighbours are sunk the moment they are queued. No recursion, so a 300 × 300 island is no problem.',
    }


def recipe_bfs():
    return recipe('Number of Islands with a queue', [
        {'title': "Scan: '1' is a new island", 'text': 'count += 1 · sink it · queue = [it]'},
        {'title': 'While the queue has cells', 'text': 'take one, look at its 4 neighbours'},
        {'title': 'Land? Sink it and queue it', 'text': 'at once, so it is queued only once', 'tone': 'accent'},
        {'title': 'Return count', 'text': 'O(R · C), no recursion', 'tone': 'good'},
    ], 'Sink when queued, not when taken.')


def sections_union():
    s = UNION_SOURCE
    return [
        {'id': 'ni-u-find', 'title': 'Find a cell\'s root', 'from': line_of(s, 'def num_islands2'), 'to': line_of(s, 'return x'),
         'hint': 'Follow parents up to the cell that is its own parent. Two cells with one root are one island.'},
        {'id': 'ni-u-add', 'title': 'New land is a new island', 'from': line_of(s, 'count, counts = 0, []'), 'to': line_of(s, 'count += 1'),
         'hint': 'Skip a cell that is land already; otherwise it starts as its own root and the count goes up.'},
        {'id': 'ni-u-join', 'title': 'Join the islands beside it', 'from': line_of(s, 'for near in'), 'to': line_of(s, 'return counts'),
         'hint': 'For each land neighbour with a different root: point one root at the other, and the count goes down.',
         'prompt': 'Explain why the count goes down by one only when the roots differ, and how one new cell can bring it down by three in total.'},
    ]


def annotations_union():
    s = UNION_SOURCE
    return [
        {'name': 'num_islands2', 'text': 'Number of Islands II (LC 305): the count after each cell turns to land. A few finds per cell, $O(\\log(R \\cdot C))$ each on average, instead of a scan of the grid per cell.',
         'concepts': {'main': 'dsa.union-find', 'related': ['dsa.number-of-islands']}, 'see': {'file': 'islands', 'label': 'one fixed grid'}},
        {'name': 'positions', 'text': 'The cells in the order they turn to land. One may appear twice.'},
        {'name': 'parent', 'text': 'Land cell → its parent in its island\'s tree. Holds only land, so it also says which cells are land.', 'concepts': {'main': 'dsa.union-find'}},
        {'name': 'find', 'text': 'The root of the cell\'s tree: the one cell that stands for the whole island.', 'concepts': {'main': 'dsa.union-find'}},
        {'name': 'counts', 'text': 'The answer: one count per position.'},
        {'line': line_of(s, 'parent[x] = parent[parent[x]]'), 'text': 'Each cell passed on the way up is pointed at its grandparent, so the next find is shorter. Hanging the smaller tree under the larger as well makes a find almost $O(1)$.'},
        {'line': line_of(s, 'if a != b'), 'text': 'The same root: the two are one island already, through another neighbour.'},
    ]


def structure_union():
    return {
        'title': 'num_islands2: (1, 2) joins two islands',
        'layout': 'row', 'gap': 'lg', 'align': 'center',
        'items': [
            {'kind': 'tree', 'id': 'before', 'label': 'root (2, 2)', 'root': {'value': '(2, 2)', 'children': [{'value': '(1, 2)', 'tone': 'accent'}]}},
            {'kind': 'box', 'id': 'other', 'title': '(1, 3)', 'text': 'the root of the other island'},
            {'kind': 'value', 'id': 'count', 'label': 'count', 'value': '4 → 3 → 2', 'tone': 'good'},
        ],
        'links': [{'from': 'before', 'to': 'other', 'label': 'parent[(2, 2)] = (1, 3)', 'tone': 'accent'}],
        'caption': 'New land adds one; each neighbour under a different root takes one away.',
    }


def recipe_union():
    return recipe('Islands that appear: union-find', [
        {'title': 'New land', 'text': 'parent[cell] = cell · count += 1 (land already: skip)'},
        {'title': 'Each land neighbour', 'text': 'a = find(cell) · b = find(near)'},
        {'title': 'Roots differ: join', 'text': 'parent[a] = b · count -= 1', 'tone': 'accent'},
        {'title': 'Record', 'text': 'counts.append(count)', 'tone': 'good'},
    ], 'Plus one for the new cell, minus one for every island it connects.')


def steps(card_ids, keep):
    """The scene's steps: (codeFiles, data, steps). keep: elements every step shows."""
    dfs, union = dfs_trace(), union_trace()
    clear = [{'id': '*'}, {'type': 'slider'}]
    slider = lambda trace: [{'id': 'frame', 'label': 'Execution state', 'min': 0, 'max': len(trace) - 1, 'step': 1, 'default': 0, 'reset': True}]
    data = {CELLS: [{'x': X0 + c, 'y': Y0 - r, 'v': GRID[r][c], 'isle': ISLES[idx(r, c)], 'visits': str(VISITS[idx(r, c)]) if VISITS[idx(r, c)] else ''}
                    for r in range(ROWS) for c in range(COLS)],
            TABLE: dfs, UNION: union, 'ni_positions': [{'t': cell(*p)} for p in POSITIONS],
            **{k: [{'text': t, 'color': h} for t, h in v] for k, v in LEGENDS.items()}}
    played = lambda trace, step, name: [{'line': f['line'], 'scene': SCENE, 'step': step, 'snapshot': k, 'label': f"{name} · {f['message']}"} for k, f in enumerate(trace)]
    file = lambda id, name, source, secs, notes, struct, rec, **rest: {
        'id': id, 'path': f'interview/{name}.py', 'language': 'python', 'source': source, 'sections': cover(source, secs),
        'annotations': hoverable(source, notes), 'structure': struct, 'recipe': rec, **rest}
    files = [
        file('islands', 'num_islands', SOURCE, sections(), annotations(), structure(), recipe_dfs(), locations=played(dfs, 'optimal', 'Scan and sink')),
        file('islands-brute', 'num_islands_brute', BRUTE_SOURCE, sections_brute(), annotations_brute(), structure_brute(), recipe_brute()),
        file('islands-bfs', 'num_islands_bfs', BFS_SOURCE, sections_bfs(), annotations_bfs(), structure_bfs(), recipe_bfs()),
        file('islands-union', 'num_islands2', UNION_SOURCE, sections_union(), annotations_union(), structure_union(), recipe_union(),
             locations=played(union, 'union-find', 'Union-find')),
    ]
    side = lambda prefix, items, x=1.8, y=-0.9, gap=0.85: [note(f'{prefix}-{i}', t, [x, y - gap * i, 0], c, 12) for i, (t, c) in enumerate(items)]
    by_value = f"equalText({PLAIN}, '1') ? '{BLUE}' : '{WATER}'"
    first = ' or '.join(f'idx == {i}' for i in FIRSTS)
    k2 = (300 * 300) ** 2 / 1e9
    steps = [
        {'id': 'problem', 'title': 'The problem',
         'description': 'A grid of land (1) and water (0). Land cells joined up, down, left or right form an island. How many islands are there (LC 200)? Corners do not join.',
         'prompt': 'Teach LeetCode 200 from this grid. Ask the learner to count the islands by eye, then whether (1, 3) and (2, 2) are one island (no: they touch only at a corner). Ask what the cells and their sides are in graph terms (nodes and edges), and what is being counted (connected components).',
         'remove': clear, 'add': [*keep, *board(PLAIN, by_value),
                                  *side('ni-q', [('1 = land, 0 = water', TEXT), ('joined: up, down, left, right. Not corners', TEXT),
                                                 ('Are (1, 3) and (2, 2) one island?', TEXT), ('How many islands?', GOLD)])]},
        {'id': 'brute-force', 'title': 'Brute force first',
         'description': f'From every land cell, search its whole island from scratch, and count the island only at its first cell. The numbers are how often each cell is visited: {sum(VISITS)} visits for {LAND} land cells. An island of k cells costs k².',
         'prompt': 'Have the learner state the brute force and say why an island of k cells is searched k times. Ask for the cost when a 300 × 300 grid is all land (90,000 squared, about 8 billion visits), then what each search knows that the next one has to find again.',
         'codeRef': {'file': 'islands-brute', 'line': line_of(BRUTE_SOURCE, 'min(island_of')},
         'remove': clear, 'add': [*keep, *board(f"dataTable('{CELLS}', idx, 'visits')", by_value),
                                  *side('ni-b', [(f'visits per cell: {LAND} searches, {sum(VISITS)} visits', TEXT),
                                                 (f'300 × 300, all land: {k2:.1f} billion visits', RED),
                                                 ('each search forgets what it saw', TEXT),
                                                 ('What could one search leave for the next?', GOLD)])]},
        {'id': 'insight', 'title': 'The insight',
         'description': 'Leave a mark. The first time an island is touched, sink all of it: turn its cells to 0. Whatever is still 1 when the scan gets there belongs to no island counted so far, so it starts a new one. The number of times that happens is the answer.',
         'prompt': 'The gold cells are where the scan first touches each island. Ask the learner why the scan meets the rest of each island as 0, and so why counting the gold cells counts the islands. Ask what to do if the grid must not be changed (a seen set).',
         'codeRef': {'file': 'islands', 'line': line_of(SOURCE, 'count += 1')},
         'remove': clear, 'add': [*keep, *board(PLAIN, f"({first}) ? '{GOLD}' : ({isle_color(OWN, chr(39) + WATER + chr(39))})"),
                                  *side('ni-i', [('gold: where the scan first meets an island', GOLD), ('sink the rest at once: it is never counted again', TEXT),
                                                 ('still 1 when the scan gets there = a new island', TEAL),
                                                 ('each cell sunk at most once: O(R · C)', TEXT)])]},
        {'id': 'optimal', 'title': 'The optimal solution',
         'description': 'Scan the grid. Each 1 is a new island: count it, and sink all of it with a DFS. O(R · C) time. On a large grid the recursion can go too deep: the queue version does the same without it.',
         'descriptionExpr': col(TABLE, 'message'),
         'prompt': 'Step through. Before each scan step, ask whether the cell will be counted. In the first island, ask what each refused call found (off the grid, water, already sunk). At (0, 1), ask why it is not a second island. At the end, ask what breaks on a 300 × 300 grid of land (recursion depth) and have the learner rewrite sink with a queue: num_islands_bfs.',
         'sliders': slider(dfs), 'codeRef': {'file': 'islands', 'lineExpr': col(TABLE, 'line'), 'callsExpr': col(TABLE, 'calls'), 'callEntryLine': line_of(SOURCE, 'def sink')},
         'remove': clear, 'add': [*keep, *dfs_elements()]},
        {'id': 'union-find', 'title': 'Follow-up: islands that appear one by one',
         'description': 'Cells turn to land one at a time; report the count after each (LC 305). Scanning again each time is O(R · C) per cell. Union-find keeps the islands instead: a new cell adds one, and each neighbour in a different island takes one away.',
         'descriptionExpr': col(UNION, 'message'),
         'prompt': 'Step through. Before each cell, ask the learner to predict the count. At (2, 2), ask why it does not join (1, 3). At (1, 2), ask why one cell lowers the count twice. At the repeated (0, 1), ask what would go wrong without the check.',
         'sliders': slider(union), 'codeRef': {'file': 'islands-union', 'lineExpr': col(UNION, 'line')},
         'remove': clear, 'add': [*keep, *union_elements()]},
        {'id': 'practice', 'title': 'Practice next',
         'description': 'LeetCode 200 Number of Islands, then 695 Max Area of Island (make sink return how many cells it sank), 130 Surrounded Regions (start from the border), 694 Number of Distinct Islands (record each island\'s shape), and 305 Number of Islands II (union-find).',
         'prompt': 'Suggest 200 from memory, then 695 and 130 (the same fill, with one change each), then 694 and 305. For each, ask what changes: what the fill returns, where it starts, or what it records.',
         'remove': clear, 'add': [*keep, *side('ni-pr', [
             ('200 Number of Islands: this one, from memory', GOLD), ('695 Max Area of Island: sink returns a size', GOLD),
             ('130 Surrounded Regions: start from the border', TEXT), ('694 Distinct Islands: record the shape', TEXT),
             ('305 Number of Islands II: union-find', TEAL)], y=3.6, gap=0.9)]},
    ]
    return files, data, steps
