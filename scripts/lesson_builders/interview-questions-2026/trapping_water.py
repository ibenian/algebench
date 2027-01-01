"""Trapping Rain Water and its relatives (LeetCode 42, 407): the steps of the trapping-rain-water scene, the code they
run, and the recorded runs.

- Seven bars, [3, 0, 2, 1, 4, 1, 2], which hold 7 units: a scan to both sides from every bar, the tallest bars kept in
  two lists, two pointers that close in from the lower side, and a stack that fills the water layer by layer.
- The same on a grid: LeetCode's example, filled from its border inwards, always over the lowest wall.

                            #
        #   ~   ~   ~   #           # wall, ~ water
        #   ~   #   ~   #   ~   #
        #   ~   #   #   #   #   #
        3   0   2   1   4   1   2

The bars and the water are drawn as unit cells. Each frame records the line it ran (found by its text, never a number),
the variables, and a tone for every cell.
"""
from heapq import heapify, heappop, heappush

from lru_cache import GOLD, PINK, TEAL, VIOLET, col, color_key, cover, hoverable, line_of, note, recipe
from min_window import cells, picture
from serialize_tree import GAP, SOFT, TEXT, row
from subarray_sum import evened, plural
from word_break import label, nodes

SCENE = 'trapping-rain-water'
HEIGHT = [3, 0, 2, 1, 4, 1, 2]
GRID = [[1, 4, 3, 1, 3, 2], [3, 2, 1, 3, 2, 4], [2, 3, 3, 2, 3, 1]]      # the example of LeetCode 407
N, TOP = len(HEIGHT), max(HEIGHT)
ROWS, COLS = len(GRID), len(GRID[0])

BRUTE_SOURCE = """def trap_brute(height):
    water = 0
    for i, h in enumerate(height):
        left = max(height[:i + 1])      # the tallest up to here, this bar included
        right = max(height[i:])         # the tallest from here on
        water += min(left, right) - h
    return water
"""

MAXIMA_SOURCE = """def trap_maxima(height):
    n = len(height)
    left, right = height[:], height[:]
    for i in range(1, n):
        left[i] = max(left[i - 1], height[i])           # the tallest up to bar i
    for i in range(n - 2, -1, -1):
        right[i] = max(right[i + 1], height[i])         # the tallest from bar i on

    water = 0
    for i in range(n):
        water += min(left[i], right[i]) - height[i]
    return water
"""

SOURCE = """def trap(height):
    left, right = 0, len(height) - 1
    high_left = high_right = water = 0
    while left <= right:
        high_left = max(high_left, height[left])
        high_right = max(high_right, height[right])
        if high_left <= high_right:             # the left side is the lower one
            water += high_left - height[left]
            left += 1
        else:
            water += high_right - height[right]
            right -= 1
    return water
"""

STACK_SOURCE = """def trap_stack(height):
    stack = []                          # places of bars that wait for a wall on their right
    water = 0
    for i, h in enumerate(height):
        while stack and height[stack[-1]] <= h:
            floor = height[stack.pop()]
            if stack:
                wall = stack[-1]
                level = min(height[wall], h)
                water += (level - floor) * (i - wall - 1)
        stack.append(i)
    return water
"""

GRID_SOURCE = """from heapq import heapify, heappop, heappush


def trap_grid(heights):
    rows, cols = len(heights), len(heights[0])
    border = [(heights[r][c], r, c) for r in range(rows) for c in range(cols)
              if r in (0, rows - 1) or c in (0, cols - 1)]
    seen = {(r, c) for _, r, c in border}
    heapify(border)

    water = 0
    while border:
        level, r, c = heappop(border)           # the lowest wall
        for nr, nc in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            if 0 <= nr < rows and 0 <= nc < cols and (nr, nc) not in seen:
                seen.add((nr, nc))
                water += max(0, level - heights[nr][nc])
                heappush(border, (max(level, heights[nr][nc]), nr, nc))
    return water
"""


def function(source, name):
    space = {}
    exec(source, space)
    return space[name]


ANSWER = function(SOURCE, 'trap')(HEIGHT)
IN_GRID = function(GRID_SOURCE, 'trap_grid')(GRID)
assert ANSWER == 7 == function(BRUTE_SOURCE, 'trap_brute')(HEIGHT) == function(MAXIMA_SOURCE, 'trap_maxima')(HEIGHT) == function(STACK_SOURCE, 'trap_stack')(HEIGHT)
assert IN_GRID == 4

LEFT = [max(HEIGHT[:i + 1]) for i in range(N)]       # the tallest up to each bar, and from it on
RIGHT = [max(HEIGHT[i:]) for i in range(N)]
HELD = [min(a, b) - h for a, b, h in zip(LEFT, RIGHT, HEIGHT)]

BRUTE, MAXIMA, TWO, LAYERS, FLOOD = 'tr_brute', 'tr_maxima', 'tr_two', 'tr_stack', 'tr_grid'

# A cell's tone in the run tables. WATER was there before this line, FRESH came with it.
PLAIN, NOW, LWALL, RWALL, WATER, FRESH, SKY, DONE, POOL = range(9)
WET, NEW_WET, AHEAD = '#3f8fdc', '#8fd3ff', '#46566a'
MARK = '#8a6a12'                              # behind the light text of a marker under a bar
DEEP = '#2b5f96'                              # water on the grid, where its cells carry numbers
CELL_COLOR = [SOFT, GOLD, PINK, VIOLET, WET, NEW_WET, GAP, GAP, DEEP]


def units(i, low, high):
    """The unit cells over bar i between two levels."""
    return {(i, v) for v in range(low, high)}


def over(i):
    return units(i, HEIGHT[i], HEIGHT[i] + HELD[i])


def frame(line, message, show, tones=None, wet=(), fresh=(), marks=None, **values):
    """One state of the bars. tones: of the bars that are not plain. wet, fresh: the unit cells (bar, level) filled
    before this line and by it. marks: names shown under bars. show: the line of values. values: the code's variables."""
    def tone(i, v):
        if v < HEIGHT[i]:
            return (tones or {}).get(i, PLAIN)
        return FRESH if (i, v) in fresh else WATER if (i, v) in wet else SKY
    marks = marks or {}
    return {'line': line, 'message': message, 'show': show, 'cell': [tone(i, v) for v in range(TOP) for i in range(N)], 'bar': [(tones or {}).get(i, PLAIN) for i in range(N)],
            'mT': list(marks.values()), 'mX': [bar_x(i) for i in marks], **values}


bar_x = lambda i: round(1.8 + i - (N - 1) / 2, 3)
merged = lambda *tones: {i: t for group in tones for i, t in group.items()}


# ── A scan to both sides ──
def brute_trace():
    L = lambda text: line_of(BRUTE_SOURCE, text)
    frames, water, filled = [], 0, set()
    frames.append(frame(L('water = 0'), 'Water can only stand over a bar if there is a higher one on both sides. Take the bars one at a time.', 'water = 0', water=0))
    for i, h in enumerate(HEIGHT):
        left, right = LEFT[i], RIGHT[i]
        at_left, at_right = HEIGHT.index(left), i + HEIGHT[i:].index(right)
        frames.append(frame(L('left = max'), f'Bar {i} is {h} high. The tallest up to here is {left}' + (': the bar itself.' if at_left == i else f', bar {at_left}.'), f'left = {left}     water = {water}',
                            {at_left: LWALL, i: NOW}, set(filled), marks={i: 'i'}, i=i, h=h, left=left, water=water))
        level = min(left, right)
        text = f'The tallest from here on is {right}' + (': the bar itself. ' if at_right == i else f', bar {at_right}. ')
        text += f'Water stands as high as the lower of the two, {level}: {level} - {h} = {level - h}.' if level > h else 'One of the two is no higher than this bar: the water runs off.'
        fresh = units(i, h, level)
        water += level - h
        frames.append(frame(L('water += min'), text, f'left = {left}     right = {right}     water = {water}', {at_left: LWALL, at_right: RWALL, i: NOW}, set(filled), fresh, {i: 'i'}, i=i, h=h, left=left, right=right, water=water))
        filled |= fresh
    frames.append(frame(L('return water'), f'{water} units. Each of the {N} bars looked at the whole row: {N * (N + 1)} looks, O(n²).', f'water = {water}', wet=filled, water=water))
    assert water == ANSWER == len(filled)
    return frames


# ── The tallest bars kept in two lists ──
def maxima_trace():
    L = lambda text: line_of(MAXIMA_SOURCE, text)
    frames, left, right, filled, total = [], HEIGHT[:], HEIGHT[:], set(), None
    shown = {'a': 0, 'b': N}                      # how much of each list is worked out

    def emit(line, message, show, tones=None, fresh=(), la=None, rb=None, **values):
        frames.append(frame(line, message, show, tones, set(filled), fresh, **values) | {
            'vL': [str(x) if k < shown['a'] else '' for k, x in enumerate(left)], 'vR': [str(x) if k >= shown['b'] else '' for k, x in enumerate(right)],
            'cL': [LWALL if k == la else PLAIN if k < shown['a'] else SKY for k in range(N)], 'cR': [RWALL if k == rb else PLAIN if k >= shown['b'] else SKY for k in range(N)],
            'left': left[:], 'right': right[:], 'water': total})

    emit(L('left, right ='), 'Every bar asked for the same two things: the tallest so far, from the left and from the right. Write them down once.', f'n = {N}')
    for i in range(N):
        left[i] = LEFT[i]
        shown['a'] = i + 1
        emit(L('left[i] = max') if i else L('left, right ='), f'The first bar has nothing before it: {left[0]}.' if not i else f'max({left[i - 1]}, {HEIGHT[i]}) = {left[i]}: one comparison, no scan.', f'left[{i}] = {left[i]}', {i: NOW}, la=i, i=i)
    for i in range(N - 1, -1, -1):
        right[i] = RIGHT[i]
        shown['b'] = i
        emit(L('right[i] = max') if i < N - 1 else L('left, right ='), f'Now from the right. The last bar has nothing after it: {right[i]}.' if i == N - 1 else f'max({right[i + 1]}, {HEIGHT[i]}) = {right[i]}.', f'right[{i}] = {right[i]}', {i: NOW}, rb=i, i=i)
    total = 0
    for i, h in enumerate(HEIGHT):
        level = min(left[i], right[i])
        fresh = units(i, h, level)
        total += level - h
        emit(L('water += min'), f'Bar {i}: min({left[i]}, {right[i]}) - {h} = {level - h}.', f'water = {total}', {i: NOW}, fresh, la=i, rb=i, i=i)
        filled |= fresh
    emit(L('return water'), f'{total} again, in three passes: O(n) time. The price is two more lists: O(n) space.', f'water = {total}')
    assert total == ANSWER
    return frames


# ── Two pointers ──
def two_trace():
    L = lambda text: line_of(SOURCE, text)
    frames, water, filled = [], 0, set()
    left, right, high_left, high_right = 0, N - 1, 0, 0

    def emit(line, message, tones=None, fresh=()):
        marks = {left: 'both'} if left == right else {left: 'left', right: 'right'} if left < right else {}
        frames.append(frame(line, message, f'high_left = {high_left}     high_right = {high_right}     water = {water}', tones, set(filled), fresh, marks, left=left, right=right, high_left=high_left, high_right=high_right, water=water))

    emit(L('high_left = high_right'), 'One pointer at each end, and the tallest bar met so far on each side.')
    while left <= right:
        high_left, high_right = max(high_left, HEIGHT[left]), max(high_right, HEIGHT[right])
        walls = {HEIGHT.index(high_left): LWALL, max(i for i in range(right, N) if HEIGHT[i] == high_right): RWALL}
        lower = high_left <= high_right
        now = left if lower else right
        emit(L('high_right = max'), f'Tallest met: {high_left} on the left, {high_right} on the right. ' + (f'The {"left" if lower else "right"} is lower' if high_left != high_right else 'Equal, so the left will do') + f': bar {now} can be settled.', walls)
        held = (high_left if lower else high_right) - HEIGHT[now]
        fresh = units(now, HEIGHT[now], HEIGHT[now] + held)
        water += held
        emit(L('water += high_left') if lower else L('water += high_right'), f'{high_left if lower else high_right} - {HEIGHT[now]} = {held}' + (f' over bar {now}. ' if held else f': bar {now} is the wall itself. ') +
             (f'Move {"left" if lower else "right"} in.' if left < right else 'That was the last bar.'), merged(walls, {now: NOW}), fresh)
        filled |= fresh
        left, right = (left + 1, right) if lower else (left, right - 1)
    emit(L('return water'), f'{water}, in one pass. Each round settles one bar, and only a few numbers are kept: O(n) time, O(1) space.')
    assert water == ANSWER == len(filled)
    return frames


# ── A stack, layer by layer ──
def stack_trace():
    L = lambda text: line_of(STACK_SOURCE, text)
    frames, stack, water, filled = [], [], 0, set()

    def emit(line, message, i=None, tones=None, fresh=(), popped=None, **values):
        waiting = {k: LWALL for k in stack}
        frames.append(frame(line, message, f'water = {water}', merged(waiting, {} if i is None else {i: NOW}, tones or {}), set(filled), fresh, {} if i is None else {i: 'i'}, i=i, stack=stack[:], water=water, **values)
                      | {'vS': [str(k) for k in stack], 'popped': popped})

    emit(L('water = 0'), 'Fill the water in flat layers this time. Bars wait on a stack until a wall comes that is at least as high.')
    for i, h in enumerate(HEIGHT):
        while stack and HEIGHT[stack[-1]] <= h:
            bottom = stack.pop()
            floor = HEIGHT[bottom]
            if not stack:
                emit(L('floor = height'), f'Bar {i} is {h} high. Take bar {bottom} off: nothing is left of it to hold water in.', i, {bottom: RWALL}, h=h, floor=floor)
                continue
            wall = stack[-1]
            level, width = min(HEIGHT[wall], h), i - wall - 1
            fresh = {(k, v) for k in range(wall + 1, i) for v in range(floor, level)}
            water += (level - floor) * width
            emit(L('water += (level'), f'Bar {i} ({h} high) closes a dip. Floor {floor}, walls {HEIGHT[wall]} and {h}: a layer {plural(level - floor, "unit")} high and {width} wide, {len(fresh)} more.', i, {bottom: RWALL}, fresh, h=h, floor=floor, wall=wall, level=level)
            filled |= fresh
        stack.append(i)
        emit(L('stack.append'), f'Bar {i}, {h} high, now waits. ' + ('The waiting bars get lower to the right.' if len(stack) > 1 else 'It is the only one.'), i, h=h)
    emit(L('return water'), f'{water}. The bars still waiting never met a bar on their right that was as high. Each bar went on once and came off at most once: O(n).')
    assert water == ANSWER == len(filled) and filled == set().union(*(over(k) for k in range(N)))
    return frames


# ── On a grid, from the border inwards ──
def grid_trace():
    L = lambda text: line_of(GRID_SOURCE, text)
    border = [(GRID[r][c], r, c) for r in range(ROWS) for c in range(COLS) if r in (0, ROWS - 1) or c in (0, COLS - 1)]
    waiting, done, held, frames, water = {(r, c) for _, r, c in border}, set(), {}, [], 0

    def emit(line, message, show, now=None, fresh=None, **values):
        def tone(r, c):
            at = (r, c)
            return NOW if at == now else WATER if at == fresh and held.get(at) else LWALL if at in waiting else POOL if held.get(at) else DONE if at in done else PLAIN
        frames.append({'line': line, 'message': message, 'show': show, 'cell': [tone(r, c) for r in range(ROWS) for c in range(COLS)],
                       'text': [f'{GRID[r][c]}' + (f'+{held[r, c]}' if held.get((r, c)) else '') for r in range(ROWS) for c in range(COLS)],
                       'heap': [str(x[0]) for x in sorted(border)], 'water': water, **values})

    emit(L('heapify(border)'), 'Each number is the height of one cell, seen from above. On the border water runs off, so the border is the first wall. Put it in a min-heap.', f'water = 0     {len(border)} cells in the heap')
    heapify(border)
    while border:
        level, r, c = heappop(border)
        waiting.discard((r, c))
        done.add((r, c))
        new = [(nr, nc) for nr, nc in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)) if 0 <= nr < ROWS and 0 <= nc < COLS and (nr, nc) not in waiting | done]
        say = f'The lowest wall is {level}, at row {r}, column {c}.'
        if len(waiting | done) == ROWS * COLS and not new:
            emit(L('level, r, c = heappop'), 'Every cell is known now. The rest of the heap comes out, lowest first, with nothing left to fill.', f'level = {level}     water = {water}', (r, c), level=level, r=r, c=c)
            done |= waiting
            waiting.clear()
            border.clear()
            break
        if not new:
            emit(L('level, r, c = heappop'), say + ' All its neighbours are known already.', f'level = {level}     water = {water}', (r, c), level=level, r=r, c=c)
        for nr, nc in new:
            h = GRID[nr][nc]
            more = max(0, level - h)
            water += more
            held[nr, nc] = more
            waiting.add((nr, nc))
            heappush(border, (max(level, h), nr, nc))
            emit(L('water += max'), f'{say} Its neighbour at row {nr}, column {nc} is {h}: ' + (f'the water there stands at {level}, {more} more. It joins the wall, {level} high.' if more else f'no lower, so dry. It joins the wall, {h} high.'),
                 f'level = {level}     water = {water}', (r, c), (nr, nc), level=level, r=r, c=c, nr=nr, nc=nc)
    emit(L('return water'), f'{water} units. Each of the {ROWS * COLS} cells went into the heap once: O(m · n · log(m · n)).', f'water = {water}')
    assert water == IN_GRID and len(done) == ROWS * COLS
    return frames


# ── What the steps draw ──
LEGENDS = {'tr_key_plain': [('bar', SOFT)],
           'tr_key_brute': [('this bar', GOLD), ('tallest on its left', PINK), ('tallest on its right', VIOLET), ('water', WET)],
           'tr_key_maxima': [('this bar', GOLD), ('left: tallest up to it', PINK), ('right: tallest from it on', VIOLET), ('water', WET)],
           'tr_key_try': [('can be settled', GOLD), ('tallest met from the left', PINK), ('tallest met from the right', VIOLET), ('not looked at yet', AHEAD)],
           'tr_key_two': [('settled now', GOLD), ('tallest met from the left', PINK), ('tallest met from the right', VIOLET), ('water', WET)],
           'tr_key_stack': [('this bar', GOLD), ('waiting on the stack', PINK), ('just taken off: the floor', VIOLET), ('water', WET)],
           'tr_key_grid': [('lowest wall, taken off', GOLD), ('the wall, in the heap', PINK), ('just filled', WET), ('water, behind the wall', DEEP), ('dry, behind the wall', GAP), ('not reached yet', SOFT)]}


def legend(key):
    return color_key('tr-legend', LEGENDS[key])


tone_at = lambda table, name: f"dataTable('tr_tone', arrayAt({col(table, name)}, idx), 'c')"


def bars(color):
    """Every unit cell there is room for: wall, water or air."""
    return nodes('tr-bars', 'tr_cells', str(N * TOP), "''", "dataTable('tr_cells', idx, 'x')", "dataTable('tr_cells', idx, 'y')", color, 0.94, 0.94)


def height_row(color):
    """The input, a number under each bar, in every step."""
    return row('tr-height', 'height', str(N), "dataTable('tr_height', idx, 't')", 1.5, N, size=1.0, codeSymbol='height', colorExpr=color) | {'showIndices': True, 'labelSide': 'left', 'focus': 'always', 'fontSize': 16}


def marks(table):
    return nodes('tr-marks', table, f"arrayCount({col(table, 'mT')})", f"arrayAt({col(table, 'mT')}, idx)", f"arrayAt({col(table, 'mX')}, idx)", '0.1', f"'{MARK}'", 0.92, 0.5)


def values_line(table, y):
    return label('tr-values', col(table, 'show'), [1.8, y, 0])


def run_elements(table, key, *more, y=-1.1):
    return [bars(tone_at(table, 'cell')), height_row(tone_at(table, 'bar')), *more, values_line(table, y), legend(key)]


def list_row(id, name, table, values, tones, y):
    return row(id, name, str(N), f"arrayAt({col(table, values)}, idx)", y, N, size=1.0, codeSymbol=name, colorExpr=tone_at(table, tones)) | {'labelSide': 'left', 'fontSize': 16}


def stack_row(y):
    return row('tr-stack', 'stack', f"arrayCount({col(LAYERS, 'vS')})", f"arrayAt({col(LAYERS, 'vS')}, idx)", y, N, size=1.0, codeSymbol='stack', color=PINK) | {'labelSide': 'left', 'fontSize': 16}


def grid_elements():
    return [nodes('tr-grid', FLOOD, str(ROWS * COLS), f"arrayAt({col(FLOOD, 'text')}, idx)", "dataTable('tr_grid_cells', idx, 'x')", "dataTable('tr_grid_cells', idx, 'y')", tone_at(FLOOD, 'cell'), 1.12, 1.12, codeSymbol='heights', focus='always'),
            row('tr-heap', 'border', f"arrayCount({col(FLOOD, 'heap')})", f"arrayAt({col(FLOOD, 'heap')}, idx)", 1.0, 14, size=0.62, codeSymbol='border', color=PINK) | {'labelSide': 'left'},
            note('tr-heap-note', 'border: the heights in the heap, lowest first', [1.8, 0.0, 0], SOFT, 12), values_line(FLOOD, -1.2), legend('tr_key_grid')]


# ── The Code panel: sections, hovers, illustrations ──
def array(id, name, values, tones=None, indices=True):
    return {'kind': 'array', 'id': id, 'label': name, 'indices': indices, 'items': cells('c', [str(v) for v in values], tones)}


def section(source, id, title, first, last, hint, prompt=None):
    """A section from the line holding `first` to the first line from there holding `last`."""
    top = line_of(source, first)
    lines = source.split('\n')
    end = next(k for k in range(top, len(lines) + 1) if last in lines[k - 1])
    return {'id': f'tr-{id}', 'title': title, 'from': top, 'to': end, 'hint': hint, **({'prompt': prompt} if prompt else {})}


def structure_insight():
    return picture('The lower side decides', [array('h', 'height', [3, 0, '?', '?', 4, 1, 2], {0: 'info', 1: 'accent', 2: 'muted', 3: 'muted', 4: 'good'})],
                   'Tallest met: 3 on the left, 4 on the right. Whatever the two bars marked ? are, bar 1 has a 3 on its left and at least a 4 on its right: it holds 3 - 0 = 3.',
                   pointers=[{'to': 'h.c1', 'label': 'left'}, {'to': 'h.c4', 'label': 'right'}])


#: (sections, annotations, structure, recipe) of each function.
def panel_brute():
    s = BRUTE_SOURCE
    return ([section(s, 'b-walls', 'The tallest on each side', 'def trap_brute', 'right = max', 'The bar itself is included, so the difference is never below 0.',
                     'Explain why both scans include the bar itself, and what would go wrong for the tallest bar without it.'),
             section(s, 'b-add', 'The lower one sets the level', 'water += min', 'return water', 'Water runs off over the lower wall.')],
            [{'line': line_of(s, 'def trap_brute'), 'text': 'LeetCode 42. Two scans for each bar: $O(n^2)$ time. The slices are copies, so $O(n)$ space; scanning by index would need $O(1)$.',
              'concepts': {'main': 'dsa.trapping-rain-water', 'related': ['cs.time-complexity']}, 'see': {'file': 'tr', 'label': 'one pass'}},
             {'line': line_of(s, 'left = max'), 'text': '`height[:i + 1]` ends with bar `i` itself.'},
             {'line': line_of(s, 'water += min'), 'text': 'The water over bar `i` stands as high as the lower of the two walls. Over the tallest bar of a side it is 0.'}],
            picture('trap_brute: bar 3', [array('h', 'height', HEIGHT, {0: 'info', 3: 'accent', 4: 'good'})], 'The tallest on the left is 3, on the right 4. Bar 3 holds min(3, 4) - 1 = 2.', pointers=[{'to': 'h.c3', 'label': 'i'}]),
            recipe('Water over each bar', [
                {'title': 'Tallest up to bar i', 'text': 'left = max(height[:i + 1])'},
                {'title': 'Tallest from bar i on', 'text': 'right = max(height[i:])'},
                {'title': 'Add min(left, right) - h', 'text': 'never below 0', 'tone': 'accent'},
                {'title': 'O(n²) time', 'text': 'every bar scans the whole row', 'tone': 'bad'}], 'Ask bar by bar, not puddle by puddle.'))


def panel_maxima():
    s = MAXIMA_SOURCE
    return ([section(s, 'm-left', 'Tallest so far, from the left', 'def trap_maxima', 'left[i] = max', 'Each entry needs only the one before it.'),
             section(s, 'm-right', 'The same from the right', 'for i in range(n - 2', 'right[i] = max', 'Each entry needs only the one after it.'),
             section(s, 'm-add', 'Now add up', 'water = 0', 'return water', 'Both walls of every bar are known.',
                     'Explain which entries of left and right are really needed at the moment bar i is added up, and whether all of them have to be stored.')],
            [{'line': line_of(s, 'def trap_maxima'), 'text': 'Three passes: $O(n)$ time, and $O(n)$ space for the two lists. Often the first good answer in the interview.',
              'concepts': {'main': 'dsa.running-extreme', 'related': ['dsa.trapping-rain-water', 'cs.space-complexity']}, 'see': {'file': 'tr', 'label': 'without the lists'}},
             {'name': 'left', 'text': '`left[i]` is the tallest of the bars `0` to `i`. It never falls from left to right.', 'concepts': {'main': 'dsa.running-extreme'}},
             {'name': 'right', 'text': '`right[i]` is the tallest of the bars `i` to `n - 1`. It never rises from left to right.', 'concepts': {'main': 'dsa.running-extreme'}}],
            picture('trap_maxima', [array('h', 'height', HEIGHT), array('l', 'left', LEFT, {k: 'info' for k in range(N)}), array('r', 'right', RIGHT, {k: 'good' for k in range(N)}), array('w', 'min(left, right) - height', HELD, {k: 'accent' for k in range(N) if HELD[k]}, False)],
                    f'The last row adds up to {ANSWER}.'),
            recipe('The tallest bars, written down', [
                {'title': 'left[i]', 'text': 'max(left[i - 1], height[i])'},
                {'title': 'right[i]', 'text': 'max(right[i + 1], height[i])'},
                {'title': 'Add min(left[i], right[i]) - height[i]', 'text': 'for every bar', 'tone': 'accent'},
                {'title': 'O(n) time, O(n) space', 'text': 'the lists are the price', 'tone': 'good'}], 'The same formula; the scans are done once.'))


def panel_two():
    s = SOURCE
    return ([section(s, 't-setup', 'One pointer at each end', 'def trap', 'high_left = high_right', 'Nothing met yet: both maxima are 0.'),
             section(s, 't-look', 'The tallest met on each side', 'while left <= right', 'high_right = max', 'Both bars at the pointers are included.'),
             section(s, 't-left', 'The left side is lower', 'if high_left', 'left += 1', 'Somewhere on the right there is a wall at least as high.',
                     'Explain why the bar at left can be settled although the bars between the pointers have not been looked at.'),
             section(s, 't-right', 'The right side is lower', 'else:', 'return water', 'The same, mirrored.')],
            [{'line': line_of(s, 'def trap'), 'text': 'LeetCode 42. $O(n)$ time, $O(1)$ space: each round settles one bar and moves one pointer. An empty list gives 0.',
              'concepts': {'main': 'dsa.trapping-rain-water', 'related': ['dsa.two-pointers', 'dsa.running-extreme', 'cs.space-complexity']}, 'see': {'file': 'tr-maxima', 'label': 'with two lists'}},
             {'name': 'high_left', 'text': 'The tallest of the bars `0` to `left`: exactly `left[left]` of the version with lists.', 'concepts': {'main': 'dsa.running-extreme'}},
             {'name': 'high_right', 'text': 'The tallest of the bars `right` to the end. For the bar at `left` it is only a lower limit: there may be a taller one between.', 'concepts': {'main': 'dsa.running-extreme'}},
             {'line': line_of(s, 'if high_left <='), 'text': 'The true wall on the right of bar `left` is at least `high_right`, so `min` of the two walls is `high_left`. With equal heights either side will do.', 'concepts': {'main': 'dsa.two-pointers'}},
             {'line': line_of(s, 'while left <= right'), 'text': '`<=`, so that every bar is settled. The last one is always a tallest bar and holds nothing, so `<` would do as well.'}],
            picture('trap: bar 1 is settled', [array('h', 'height', HEIGHT, {0: 'info', 1: 'accent', 4: 'good'})], 'high_left = 3, high_right = 4. The left is lower: 3 - 0 = 3 units, and left moves in.',
                    pointers=[{'to': 'h.c1', 'label': 'left'}, {'to': 'h.c4', 'label': 'right'}]),
            recipe('Two pointers, from the lower side', [
                {'title': 'left, right at the ends', 'text': 'high_left = high_right = 0'},
                {'title': 'Update both maxima', 'text': 'with the bars at the pointers'},
                {'title': 'The lower side settles its bar', 'text': 'water += its maximum - its height', 'tone': 'accent'},
                {'title': 'That pointer moves in', 'text': 'until they have passed each other'},
                {'title': 'O(n) time, O(1) space', 'text': 'one bar a round', 'tone': 'good'}], 'Only the lower wall matters, and that one is known.'))


def panel_stack():
    s = STACK_SOURCE
    return ([section(s, 's-setup', 'Bars that wait', 'def trap_stack', 'water = 0', 'Their heights fall from the bottom of the stack to its top.'),
             section(s, 's-close', 'A wall closes a dip', 'for i, h', 'water += (level', 'Floor, left wall, right wall: one flat layer.',
                     'Explain the three bars that bound a layer, which of them is popped and which stays on the stack, and why the width is i - wall - 1.'),
             section(s, 's-wait', 'Then it waits itself', 'stack.append', 'return water', 'Everything lower or equal is gone from the stack.')],
            [{'line': line_of(s, 'def trap_stack'), 'text': '$O(n)$ time: each bar is pushed once and popped at most once. $O(n)$ space when the heights only fall.',
              'concepts': {'main': 'dsa.monotonic-stack', 'related': ['dsa.trapping-rain-water', 'cs.amortized-analysis']}, 'see': {'file': 'tr', 'label': 'O(1) space'}},
             {'name': 'stack', 'text': 'Places, not heights: the width of a layer needs them.', 'concepts': {'main': 'dsa.monotonic-stack', 'related': ['dsa.stack']}},
             {'name': 'floor', 'text': 'The height of the bar just popped. Below it the dip is filled already.'},
             {'line': line_of(s, 'if stack'), 'text': 'No bar left on the stack means no wall on the left: the water runs off.'},
             {'line': line_of(s, 'water += (level'), 'text': 'Height of the layer times its width. It is 0 when the new bar is only as high as the floor.'}],
            picture('trap_stack: bar 4 arrives', [array('h', 'height', HEIGHT, {0: 'info', 2: 'good', 4: 'accent'}), {'kind': 'stack', 'id': 's', 'label': 'stack (places)', 'items': cells('p', ['0', '2'], {1: 'good'})}],
                    'Bar 3 has been popped. Bar 2 is popped next: floor 2, walls 3 and 4, so a layer 1 high over bars 1 to 3: 3 units.', pointers=[{'to': 'h.c0', 'label': 'wall'}, {'to': 'h.c4', 'label': 'i'}]),
            recipe('Water in layers', [
                {'title': 'Next bar i', 'text': 'its height is h'},
                {'title': 'Top of the stack ≤ h?', 'text': 'pop it: that is the floor', 'tone': 'accent'},
                {'title': 'A bar left below it?', 'text': '(min(wall, h) - floor) × width', 'tone': 'good'},
                {'title': 'Push i', 'text': 'O(n) time, O(n) space'}], 'The pattern of "next greater bar", with a sum.'))


def panel_grid():
    s = GRID_SOURCE
    return ([section(s, 'g-border', 'The border is the first wall', 'from heapq', 'heapify(border)', 'Water on it runs off.'),
             section(s, 'g-lowest', 'Always the lowest wall', 'water = 0', 'level, r, c = heappop', 'Water leaves over the lowest place.',
                     'Explain what would go wrong if the cells were taken in any order, as in a plain flood fill.'),
             section(s, 'g-in', 'Move the wall inwards', 'for nr, nc', 'return water', 'A lower neighbour fills up to the level; a higher one is a new wall.',
                     'Explain why max(level, height) is pushed and not the height of the cell.')],
            [{'line': line_of(s, 'def trap_grid'), 'text': 'LeetCode 407. Each of the $m \\cdot n$ cells goes into the heap once: $O(mn \\log(mn))$ time, $O(mn)$ space.',
              'concepts': {'main': 'dsa.trapping-rain-water-ii', 'related': ['dsa.min-heap', 'dsa.flood-fill']}, 'see': {'file': 'tr', 'label': 'one row of bars'}},
             {'name': 'border', 'text': 'A min-heap of `(level, row, column)`: the closed wall around the cells not reached yet.', 'concepts': {'main': 'dsa.min-heap'}},
             {'name': 'seen', 'text': 'Cells that are or were part of the wall. Without it a cell would be filled twice.', 'concepts': {'main': 'dsa.visited-set'}},
             {'line': line_of(s, 'heappush(border, (max'), 'text': 'A filled cell is a wall as high as its water, not as high as its ground.'}],
            picture('trap_grid: the cells inside', [{'kind': 'matrix', 'id': 'm', 'label': 'heights', 'rows': [[str(x) for x in r] for r in GRID]}], f'Only the four cells in the middle row can hold water. Three of them do, up to level 3: 1 + 2 + 1 = {IN_GRID}.',
                    highlights=[{'targets': [f'm.1.{c}' for c in (1, 2, 4)], 'style': 'fill'}]),
            recipe('From the border inwards', [
                {'title': 'Put the border in a min-heap', 'text': '(height, row, column)'},
                {'title': 'Pop the lowest wall', 'text': 'its height is the level', 'tone': 'accent'},
                {'title': 'Each new neighbour', 'text': 'water += max(0, level - height)', 'tone': 'good'},
                {'title': 'Push it', 'text': 'max(level, height)'}], 'Two pointers took the lower of two ends. Here the heap finds the lowest of many.'))


def steps(card_ids, keep):
    """The scene's steps: (codeFiles, data, steps). keep: elements every step shows."""
    runs = {name: evened(trace) for name, trace in ((BRUTE, brute_trace()), (MAXIMA, maxima_trace()), (TWO, two_trace()), (LAYERS, stack_trace()), (FLOOD, grid_trace()))}
    data = {**runs, 'tr_height': [{'t': str(h), 'h': h, 'l': LEFT[i], 'r': RIGHT[i], 'li': HEIGHT.index(LEFT[i]), 'ri': i + HEIGHT[i:].index(RIGHT[i])} for i, h in enumerate(HEIGHT)],
            'tr_cells': [{'x': bar_x(i), 'y': round(2.75 + v, 3), 'i': i, 'v': v, 'h': HEIGHT[i]} for v in range(TOP) for i in range(N)],
            'tr_grid_cells': [{'x': round(1.8 + (c - (COLS - 1) / 2) * 1.2, 3), 'y': round(5.4 - 1.2 * r, 3)} for r in range(ROWS) for c in range(COLS)], 'tr_tone': [{'c': c} for c in CELL_COLOR]}
    clear = [{'id': '*'}, {'type': 'slider'}]
    slider = lambda trace: [{'id': 'frame', 'label': 'Execution state', 'min': 0, 'max': len(trace) - 1, 'step': 1, 'default': 0, 'reset': True}]
    at = lambda table, step, name: [{'line': f['line'], 'scene': SCENE, 'step': step, 'snapshot': k, 'label': f"{name} · {f['message']}"} for k, f in enumerate(runs[table])]

    def file(id, name, source, panel, *places):
        secs, notes, struct, rec = panel
        return {'id': id, 'path': f'interview/{name}.py', 'language': 'python', 'source': source, 'sections': cover(source, secs),
                'annotations': hoverable(source, notes), 'structure': struct, 'recipe': rec, 'locations': [x for place in places for x in at(*place)]}
    files = [file('tr', 'trap', SOURCE, panel_two(), (TWO, 'optimal', 'Two pointers')),
             file('tr-brute', 'trap_brute', BRUTE_SOURCE, panel_brute(), (BRUTE, 'brute-force', 'Brute force')),
             file('tr-maxima', 'trap_maxima', MAXIMA_SOURCE, panel_maxima(), (MAXIMA, 'maxima', 'Two lists')),
             file('tr-stack', 'trap_stack', STACK_SOURCE, panel_stack(), (LAYERS, 'stack', 'Stack')),
             file('tr-grid', 'trap_grid', GRID_SOURCE, panel_grid(), (FLOOD, 'grid', 'On a grid'))]
    side = lambda prefix, items, y, gap=0.8: [note(f'{prefix}-{i}', t, [1.8, round(y - gap * i, 3), 0], c, 12) for i, (t, c) in enumerate(items)]
    played = lambda id, title, table, file_id, description, prompt, elements, **names: {
        'id': id, 'title': title, 'description': description, 'descriptionExpr': col(table, 'message'), 'prompt': prompt, 'sliders': slider(runs[table]),
        'codeRef': {'file': file_id, 'lineExpr': col(table, 'line'), 'codeNames': {k: repr(v) for k, v in names.items()}}, 'remove': clear, 'add': [*keep, *elements]}

    # The insight step: what is known from the two ends alone.
    of = lambda place, name: f"dataTable('tr_height', {place}, '{name}')"
    here = lambda name: f"dataTable('tr_cells', idx, '{name}')"
    high_l, high_r = of('lo', 'l'), of('hi', 'r')
    lower = f'{high_l} <= {high_r}'
    settled = f'({lower} ? lo : hi)'
    level = f'({lower} ? {high_l} : {high_r})'
    wall = lambda i: f"{i} == {settled} ? '{GOLD}' : ({i} == {of('lo', 'li')} ? '{PINK}' : ({i} == {of('hi', 'ri')} ? '{VIOLET}' : ({i} > lo and {i} < hi ? '{AHEAD}' : '{SOFT}')))"
    plain_wall = lambda i: f"lo > hi ? '{SOFT}' : ({wall(i)})"
    try_bars = f"{here('v')} < {here('h')} ? ({plain_wall(here('i'))}) : (lo <= hi and {here('i')} == {settled} and {here('v')} < {level} ? '{NEW_WET}' : '{GAP}')"
    try_text = (f"lo > hi ? 'left must not pass right' : concat('high_left = ', string({high_l}), '     high_right = ', string({high_r}), '     bar ', string({settled}), ' holds ', string({level} - {of(settled, 'h')}))")
    steps = [
        {'id': 'problem', 'title': 'The problem',
         'description': 'Bars stand side by side, each one unit wide. It rains, and what can run off runs off. How many units of water stay between the bars (LC 42)?',
         'prompt': 'Teach LeetCode 42 from this picture. Have the learner point at where water can stand and guess how much before going on; do not give the number. Agree on the details: every bar is one unit wide, heights are 0 or more, and water runs off at both ends. Then steer from "how large is this puddle?" to the better question: how much water stands over this one bar?',
         'remove': clear, 'add': [*keep, bars(f"{here('v')} < {here('h')} ? '{SOFT}' : '{GAP}'"), height_row(f"'{SOFT}'"),
                                  *side('tr-q', [('Where does water stay after rain?', TEXT), ('At both ends it runs off.', TEAL), ('How many units are left?', GOLD)], -0.4, 0.9)]},
        played('brute-force', 'Brute force first', BRUTE, 'tr-brute',
               'Take one bar at a time. The water over it stands as high as the lower of two walls: the tallest bar on its left and the tallest on its right. Two scans for each bar: O(n²).',
               'Step through. For each bar ask for the tallest on the left and on the right before showing them, then for the level, then for the water. At bar 4 ask why it holds nothing (it is the tallest itself). Ask why the lower of the two walls counts and not the higher. At the end ask which scans look at the same bars again and again.',
               run_elements(BRUTE, 'tr_key_brute', marks(BRUTE)), height=HEIGHT),
        played('maxima', 'Write the tallest down', MAXIMA, 'tr-maxima',
               'The tallest bar up to i is the tallest up to i − 1, or bar i itself. So one pass from each side gives both walls of every bar, and a third adds up: O(n) time, but O(n) space for two lists.',
               'Ask first what bar 3 has to look at that bar 2 has not seen already (only itself). Let the learner fill in the left list before each step, then the right one from the far end. Ask how the two lists run (left never falls, right never rises). Then the pass that adds up. At the end ask for time and space, and lead on: which entries of the lists are needed when one bar is added up?',
               run_elements(MAXIMA, 'tr_key_maxima', list_row('tr-left', 'left', MAXIMA, 'vL', 'cL', -0.1), list_row('tr-right', 'right', MAXIMA, 'vR', 'cR', -1.3), y=-2.7), height=HEIGHT),
        {'id': 'insight', 'title': 'The insight',
         'description': 'Come in from both ends and keep the tallest bar met on each side. The side with the lower one can settle its bar at once: the bars between do not matter. Move the two places and try.',
         'prompt': 'Put left at 1 and right at 4. Say that the dark bars between have not been looked at. Ask how high the water over bar 1 stands: 3 on the left, and on the right at least 4. Ask whether any bar in between could change that (a taller one only raises the right wall, which is not the lower one; a lower one changes nothing). Then put right at 5: now the right is the lower side, so which bar can be settled? Let the learner state the rule in one sentence before the code is shown.',
         'sliders': [{'id': 'lo', 'label': 'left', 'min': 0, 'max': N - 1, 'step': 1, 'default': 1, 'reset': True}, {'id': 'hi', 'label': 'right', 'min': 0, 'max': N - 1, 'step': 1, 'default': 4, 'reset': True}],
         'structure': structure_insight(), 'codeRef': {'file': 'tr', 'line': line_of(SOURCE, 'if high_left <=')},
         'remove': clear, 'add': [*keep, bars(try_bars), height_row(plain_wall('idx')),
                                  nodes('tr-marks', 'tr_height', "lo == hi ? 1 : 2", "lo == hi ? 'both' : (idx == 0 ? 'left' : 'right')", f"{bar_x(0)} + (idx == 0 ? lo : hi)", '0.1', f"'{MARK}'", 0.92, 0.5),
                                  label('tr-known', try_text, [1.8, -1.0, 0]),
                                  *side('tr-i', [('The lower wall sets the level', GOLD), ('The higher side can only get higher', TEXT), ('So the lower side settles its bar now', TEAL)], -2.0, 0.8), legend('tr_key_try')]},
        played('optimal', 'The optimal solution', TWO, 'tr',
               'Two pointers close in from the ends, each side with the tallest bar it has met. The lower side settles its bar and moves in. One pass, no lists: O(n) time, O(1) space.',
               'Step through. In each round ask for the two maxima, then which side is lower, then which bar is settled and how much it holds. At bar 1 ask how we can be sure although bars 2 and 3 have not been looked at. At bar 4 ask what equal maxima mean (either side will do). At the end ask for time and space, and compare with the two lists: what did each pointer replace? Common slip: comparing the bars at the pointers in one version and the maxima in another and mixing the two.',
               run_elements(TWO, 'tr_key_two', marks(TWO)), height=HEIGHT),
        played('stack', 'Follow-up: with a stack', LAYERS, 'tr-stack',
               'The same water, cut the other way: in flat layers. Bars wait on a stack, lower and lower. A bar at least as high as the top closes a dip, and fills one layer between it and the next waiting bar. O(n) time, O(n) space.',
               'Say first what changes: until now one column at a time, now one layer at a time. Step through. Before each pop ask for the floor, the two walls, the height of the layer and its width. At bar 4 ask why three layers are tried in a row, and why the last pop gives nothing (no wall on the left). Ask why the whole run is O(n) although there is a loop in the loop. Ask where this pattern comes back: next greater element, daily temperatures, largest rectangle (LC 739, 84).',
               run_elements(LAYERS, 'tr_key_stack', marks(LAYERS), stack_row(-1.2), y=-2.5), height=HEIGHT),
        played('grid', 'Follow-up: on a grid', FLOOD, 'tr-grid',
               'Now every cell of a grid has a height (LC 407), and water can run off in four directions. Start with the border as the wall, and always go in over its lowest place: a min-heap. A lower neighbour fills up to that level. O(mn log mn).',
               'Ask first why the formula for one row fails here: the highest cell in each of the four directions is not enough, water can go round a corner. Then ask over which part of the border water would leave first. Step through; at each new neighbour ask for the level, the water and the height it has as a part of the wall (the larger of the two). Ask what goes wrong when the lowest wall is not taken first. Close with the link: two pointers took the lower of two ends, the heap finds the lowest of many.',
               grid_elements(), heights=GRID),
        {'id': 'practice', 'title': 'Practice next',
         'description': 'LeetCode 42 from memory, with two pointers and then with a stack. Then 11 (two pointers, another reason), 238 (a pass from each side), 739 and 84 (the stack), and 407 (the grid).',
         'prompt': 'Suggest 42 from memory in both forms, then 11, 238, 739, 84 and 407. For 11 ask how it differs: there the bars between hold no water back and only the two ends count, yet the lower end moves there too; why? For 238 ask which two lists play the part of left and right, and how one of them can be dropped. For 84 ask what a pop means there.',
         'remove': clear, 'add': [*keep, *side('tr-pr', [
             ('42 Trapping Rain Water: from memory', GOLD), ('11 Container With Most Water: two ends', TEXT), ('238 Product of Array Except Self', TEXT),
             ('739 Daily Temperatures: a stack', TEXT), ('84 Largest Rectangle: a stack', TEAL), ('407 Trapping Rain Water II: a heap', TEAL)], 4.2, 0.9)]},
    ]
    return files, data, steps
