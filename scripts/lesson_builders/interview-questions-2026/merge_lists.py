"""Merge k Sorted Lists (LeetCode 23): the steps of the merge-k-lists scene, the code they run, and the recorded runs.

Four sorted lists of ten nodes in all. A node keeps the colour of its list, and moves when the code links it into the
answer, so what each version touches can be seen:

- the brute force copies the values, sorts them and builds new nodes;
- one list after another: the merged list goes through every later merge again;
- a heap of the k heads: each node goes in once and comes out once;
- pairs, in rounds: each node goes through one merge a round.

Then three sorted runs on disk, merged with a block of each in memory.

The arrows are the `next` pointers as they stand at that line, the ones not yet rewritten included. While an answer is
built, badges say which node `dummy` and `tail` point to: `tail` still at the node before when one is linked. Each frame records
the line it ran (found by its text, never a number).
"""
import heapq

from intervals import evened, section
from lru_cache import GOLD, PINK, TEAL, col, color_key, cover, hoverable, line_of, note, recipe
from min_window import cells, picture
from serialize_tree import NODE, NODE_DONE, NODE_NOW, NODE_WAIT, SOFT, TEXT, row
from word_break import label, nodes

SCENE = 'merge-k-lists'
LISTS = [[1, 4, 7], [1, 3, 8], [2, 6], [5, 9]]
RUNS, SIZE = [[1, 5, 8, 12], [2, 3, 9, 10], [4, 6, 7, 11]], 2
K, N = len(LISTS), sum(map(len, LISTS))

NODE_CLASS = """class ListNode:
    def __init__(self, val=0, next=None):
        self.val, self.next = val, next
"""

BRUTE_SOURCE = NODE_CLASS + """

def merge_k_brute(lists):
    vals = []
    for node in lists:
        while node:
            vals.append(node.val)
            node = node.next
    vals.sort()                             # forgets that each list was sorted
    dummy = tail = ListNode()
    for val in vals:
        tail.next = ListNode(val)
        tail = tail.next
    return dummy.next
"""

MERGE_TWO = """

def merge_two(a, b):
    dummy = tail = ListNode()               # the answer hangs behind dummy
    while a and b:
        if a.val <= b.val:
            tail.next, a = a, a.next
        else:
            tail.next, b = b, b.next
        tail = tail.next
    tail.next = a or b                      # one has run out: the rest of the other
    return dummy.next
"""

CHAIN_SOURCE = NODE_CLASS + MERGE_TWO + """

def merge_one_by_one(lists):
    merged = None
    for head in lists:
        merged = merge_two(merged, head)
    return merged
"""

SOURCE = """import heapq


""" + NODE_CLASS + """

def merge_k_lists(lists):
    heap = []                               # the head of each list: (value, which list, node)
    for i, node in enumerate(lists):
        if node:
            heapq.heappush(heap, (node.val, i, node))
    dummy = tail = ListNode()
    while heap:
        _, i, node = heapq.heappop(heap)    # the smallest of the heads
        tail.next = node
        tail = node
        if node.next:                       # its list goes on: the next one is a head now
            heapq.heappush(heap, (node.next.val, i, node.next))
    return dummy.next
"""

PAIRS_SOURCE = NODE_CLASS + MERGE_TWO + """

def merge_pairs(lists):
    while len(lists) > 1:
        paired = []
        for i in range(0, len(lists) - 1, 2):
            paired.append(merge_two(lists[i], lists[i + 1]))
        if len(lists) % 2:
            paired.append(lists[-1])        # one left over: it waits for the next round
        lists = paired
    return lists[0] if lists else None
"""

RUNS_SOURCE = """import heapq
from itertools import islice


def read_blocks(run, size):
    run = iter(run)
    while True:
        block = list(islice(run, size))     # one read from disk
        if not block:
            return
        yield from block                    # no further read until these are used up


def merge_runs(runs, size):
    readers = [read_blocks(run, size) for run in runs]
    heap = []
    for i, reader in enumerate(readers):
        val = next(reader, None)
        if val is not None:
            heapq.heappush(heap, (val, i))
    while heap:
        val, i = heapq.heappop(heap)
        yield val                           # given out at once, never collected
        val = next(readers[i], None)
        if val is not None:
            heapq.heappush(heap, (val, i))
"""


# ── The code, run on the lists the steps draw ──
def function(source, name):
    """The version as a function of plain lists: it builds the nodes, runs, and reads the answer back."""
    space = {}
    exec(source, space)   # our own source, above
    if name == 'merge_runs':
        return lambda runs, size: list(space[name](runs, size))
    Node = space['ListNode']

    def run(lists):
        heads = []
        for values in lists:
            head = None
            for v in reversed(values):
                head = Node(v, head)
            heads.append(head)
        node, out = space[name](heads), []
        while node:
            out.append(node.val)
            node = node.next
        return out
    return run


VERSIONS = [(BRUTE_SOURCE, 'merge_k_brute'), (CHAIN_SOURCE, 'merge_one_by_one'), (SOURCE, 'merge_k_lists'), (PAIRS_SOURCE, 'merge_pairs')]
ANSWER = sorted(v for values in LISTS for v in values)
assert all(function(source, name)(LISTS) == ANSWER for source, name in VERSIONS)
assert function(RUNS_SOURCE, 'merge_runs')(RUNS, SIZE) == sorted(v for r in RUNS for v in r)

# ── The nodes ──
LIST_COLOR = [NODE, '#7551ab', NODE_DONE, NODE_WAIT]
LIST_TONE = ['info', 'muted', 'good', 'warn']
NODES = [{'id': f'n{i}{p}', 't': str(v), 'v': v, 'list': i, 'p': p} for i, values in enumerate(LISTS) for p, v in enumerate(values)]
AT = {(x['list'], x['p']): k for k, x in enumerate(NODES)}
DUMMY = N                       # the last place in every frame's lists
heads = [AT[i, 0] for i in range(K)]
after = [AT.get((x['list'], x['p'] + 1), -1) for x in NODES] + [-1]
val = lambda k: NODES[k]['v']
times = lambda n, word: f'{n} {word}' + ('' if n == 1 else 's')


def as_node(k, nxt):
    """A node as the Code panel reads it: its value and the nodes after it, which its hover shows as 3 → 4 → 5."""
    return None if k is None or k < 0 else {'val': 0 if k == DUMMY else val(k), 'next': as_node(nxt[k], nxt)}


def as_list(values):
    """Plain values as the nodes of a list."""
    node = None
    for v in reversed(values):
        node = {'val': v, 'next': node}
    return node


def chain(k, nxt):
    out = []
    while k is not None and k >= 0:
        out.append(k)
        k = nxt[k]
    return out


class Picture:
    """Where every node stands, and its next pointer. A frame is a copy of both."""
    def __init__(self, place):
        self.xy = [place(x['list'], x['p']) for x in NODES] + [(-99, -99)]
        self.nxt = list(after)
        self.tail = None        # the node tail points to; None while there is no dummy and no tail
        self.frames = []

    def begin(self, xy):
        """dummy = tail = ListNode(): a new node at xy, both names on it."""
        self.xy[DUMMY], self.nxt[DUMMY], self.tail = xy, -1, DUMMY

    def link(self, k, xy):
        """tail.next = k. tail itself moves on in a line of its own."""
        self.nxt[self.tail], self.xy[k] = k, xy

    def emit(self, line, message, now=(), **values):
        shown = [True] * N + [self.tail is not None]
        self.frames.append({'line': line, 'message': message, 'xs': [round(x, 3) for x, _ in self.xy], 'ys': [round(y, 3) for _, y in self.xy], 'nxt': list(self.nxt),
                            'n': sum(shown), 'tailAt': -1 if self.tail is None else self.tail,
                            'dummy': self.tail is not None and as_node(DUMMY, self.nxt) or None, 'tail': as_node(self.tail, self.nxt), 'now': [int(k in now) for k in range(N + 1)], **values})


# ── Copy, sort, build ──
ROWS_X, ROWS_Y, PITCH, DROP = -3.2, 6.6, 1.35, 1.1
in_rows = lambda i, p: (ROWS_X + p * PITCH, ROWS_Y - i * DROP)


def brute_trace():
    L = lambda text: line_of(BRUTE_SOURCE, text)
    pic, vals, built, end = Picture(in_rows), [], 0, -1       # built: new nodes, dummy included; end: the one tail points to
    new = lambda: {'dummy': as_list([0, *vals][:built]), 'tail': as_list([0, *vals][end:built])} if built else {}
    emit = lambda line, message, now=(), **more: pic.emit(line, message, now, vals=list(vals), built=built, endAt=end, **(new() | more))
    emit(L('vals = []'), f'{K} sorted lists, {N} nodes. The plain way: collect every value, sort them, build a new list.')
    for i in range(K):
        for k in chain(heads[i], after):
            vals.append(val(k))
            emit(L('vals.append'), f'Copy {val(k)} from list {i}.', [k], node=as_node(k, after))
    vals.sort()
    emit(L('vals.sort()'), f'Sort all {N}: O(N log N). That each list was sorted already was of no use.')
    built, end = 1, 0
    emit(L('dummy = tail'), 'One more node to begin with. dummy and tail both point to it: dummy stays, tail moves on.')
    for v in vals:
        built += 1
        if built in (2, 3, N + 1):
            emit(L('tail.next = ListNode(val)'), f'A new node for {v}, linked behind tail' + ('.' if built <= N else f': {N} new nodes beside the {N} old ones.'))
        end += 1
        if built == 2:
            emit(L('tail = tail.next'), f'tail moves on to the {v}: the next node goes behind it.')
    emit(L('return dummy.next'), 'The answer begins behind dummy. Right, and quick to write. What did the lists already know that the sort had to find out again?')
    assert vals == ANSWER
    return pic.frames


# ── Merging two lists, over and over ──
def merge_two_frames(pic, source, a, b, put, state, names):
    """merge_two(a, b) on the nodes themselves, a frame a node; put(m) is where the m-th of the answer goes. Returns the
    head of the answer. state['compared'] counts the comparisons."""
    L = lambda text: line_of(source, text)
    out, first_call = [], not state.get('told')
    state['told'] = True

    def emit(line, message, now=()):
        pic.emit(line, message, now, a=as_node(a, pic.nxt), b=as_node(b, pic.nxt), compared=state['compared'], **names())

    def link(k):
        pic.link(k, put(len(out)))
        out.append(k)
    pic.begin(put(-1))
    emit(L('dummy = tail'), 'merge_two starts with a node of its own. dummy and tail both point to it: dummy stays, tail moves on.' if first_call else 'merge_two again, with a new dummy, and tail on it.')
    while a >= 0 and b >= 0:
        state['compared'] += 1
        first = val(a) <= val(b)
        k, x, y = (a, val(a), val(b)) if first else (b, val(b), val(a))
        link(k)
        emit(L('tail.next, a = a, a.next' if first else 'tail.next, b = b, b.next'), f'{x} or {y}? ' + (f'Both are {x}: take the left one.' if x == y else f'{x} is smaller: link it.'), [k])
        pic.tail = k
        if first_call and len(out) == 1:
            emit(L('tail = tail.next'), f'tail moves on to the {x if first else y}: the next node goes behind it.')
        a, b = (pic.nxt[a], b) if first else (a, pic.nxt[b])
    rest = chain(a if a >= 0 else b, pic.nxt)
    pic.link(rest[0], put(len(out)))
    for k in rest:                          # the rest is linked already; only its picture moves
        pic.xy[k] = put(len(out))
        out.append(k)
    emit(L('tail.next = a or b'), f'One list has run out. The rest, {", ".join(str(val(k)) for k in rest)}, is sorted already and is linked in one go.', rest)
    if first_call:
        emit(L('return dummy.next'), f'The answer is what hangs behind dummy, from the {val(out[0])} on. dummy itself is left behind.', [out[0]])
    pic.tail = None
    return out[0]


SLOT = 1.08
slot_x = lambda s: 1.8 + (s - (N + K - 2) / 2) * SLOT
start_slot = [sum(map(len, LISTS[:i])) + i for i in range(K)]
CHAIN_Y, CHAIN_DROP = 7.0, 2.4          # room between two rows for the badges of dummy and tail, one over the other


def chain_trace():
    L = lambda text: line_of(CHAIN_SOURCE, text)
    pic, state = Picture(lambda i, p: (slot_x(start_slot[i] + p), CHAIN_Y)), {'compared': 0}
    merged = -1
    now_merged = lambda: {'merged': as_node(merged, pic.nxt)}
    emit = lambda line, message, now=(): pic.emit(line, message, now, compared=state['compared'], **now_merged())
    emit(L('merged = None'), 'Now use what the lists know. Two sorted lists merge by looking only at their heads; take the lists one after another.')
    for i in range(K):
        put = lambda m, i=i: (slot_x(m), CHAIN_Y - CHAIN_DROP * (i + 1))
        if merged < 0:
            merged = heads[0]
            for m, k in enumerate(chain(merged, pic.nxt)):
                pic.xy[k] = put(m)
            emit(L('merged = merge_two'), 'Nothing merged yet, so list 0 comes back as it is.', chain(merged, pic.nxt))
            continue
        # The lists are taken apart while they merge, so merged is told as it stood before the call.
        names = (lambda told: lambda: told)(now_merged())
        merged = merge_two_frames(pic, CHAIN_SOURCE, merged, heads[i], put, state, names)
        emit(L('merged = merge_two'), f'List {i} is in: {times(state["compared"], "comparison")} so far.' + (' The merged list was gone through again from its first node.' if i > 1 else ''))
    emit(L('return merged'), f'{state["compared"]} comparisons. Nodes of list 0 went through {K - 1} merges. With k lists, up to k - 1: O(N · k).')
    assert [val(k) for k in chain(merged, pic.nxt)] == ANSWER
    return pic.frames


PAIR_Y, PAIR_DROP = 6.4, 3.0


def pairs_trace():
    L = lambda text: line_of(PAIRS_SOURCE, text)
    pic, state = Picture(lambda i, p: (slot_x(start_slot[i] + p), PAIR_Y)), {'compared': 0}
    lists, turn = list(heads), 0
    told = lambda: {'lists': [as_node(h, pic.nxt) for h in lists]}
    emit = lambda line, message, now=(), **more: pic.emit(line, message, now, compared=state['compared'], **(told() | more))
    emit(L('while len(lists) > 1'), f'The same merge_two, in another order: lists of about the same length, two at a time. {K} lists to start with.')
    while len(lists) > 1:
        turn += 1
        paired, before = [], told()
        for i in range(0, len(lists) - 1, 2):
            size = len(chain(lists[i], pic.nxt)) + len(chain(lists[i + 1], pic.nxt))
            begin = start_slot[i] + 0.5 if turn == 1 else (N + K - 1 - size) / 2       # in the middle under its two lists
            put = lambda m, b=begin, t=turn: (slot_x(b + m), PAIR_Y - PAIR_DROP * t)
            h = merge_two_frames(pic, PAIRS_SOURCE, lists[i], lists[i + 1], put, state, lambda: before)
            paired.append(h)
            emit(L('paired.append(merge_two'), f'Pair {i // 2 + 1} of round {turn} is merged: {size} nodes.', chain(h, pic.nxt), **before)
        lists = paired
        emit(L('lists = paired'), f'Round {turn} is over: {times(len(lists), "list")} left. Every node went through one merge.')
    emit(L('return lists[0]'), f'{state["compared"]} comparisons in {turn} rounds. k lists take log₂ k rounds, each over all N nodes: O(N log k), and no heap.')
    assert [val(k) for k in chain(lists[0], pic.nxt)] == ANSWER
    return pic.frames


# ── The heads, in a heap ──
OUT_X, OUT_Y, OUT_PITCH = -4.9, -1.9, 1.33


def heap_trace():
    L = lambda text: line_of(SOURCE, text)
    pic, heap, out = Picture(in_rows), [], []

    def emit(line, message, now=(), node=None, **more):
        pic.emit(line, message, now, heap=[[v, i, as_node(k, pic.nxt)] for v, i, k in heap], heapT=[f'{v}, {i}' for v, i, _ in heap], heapL=[i for _, i, _ in heap],
                 out=len(out), node=as_node(node, pic.nxt), **more)
    emit(L('heap = []'), 'Only the head of a list can be its smallest. So the next node of the answer is one of the heads: keep them in a min-heap.')
    for i, k in enumerate(heads):
        heapq.heappush(heap, (val(k), i, k))
        emit(L('heapq.heappush(heap, (node.val'), f'The head of list {i} goes in: ({val(k)}, {i}). The second number says which list it is from.', [k], k, i=i)
    pic.begin((OUT_X, OUT_Y))
    emit(L('dummy = tail'), 'A node to hang the answer on, so the first one is no special case. dummy and tail both point to it: dummy stays, tail moves on.')
    while heap:
        tie = len(heap) > 1 and sorted(heap)[1][0] == heap[0][0]
        v, i, k = heapq.heappop(heap)
        emit(L('_, i, node = heapq.heappop'), f'The smallest head is {v}, from list {i}.' + (f' Another {v} is waiting: the list number decides, so two nodes are never compared.' if tie else ''), [k], k, i=i)
        out.append(k)
        pic.link(k, (OUT_X + len(out) * OUT_PITCH, OUT_Y))
        emit(L('tail.next = node'), f'Link {v} behind tail.' + (' Its own next still leads into its list.' if pic.nxt[k] >= 0 and len(out) < 4 else ''), [k], k, i=i)
        pic.tail = k
        if len(out) < 3:
            emit(L('tail = node'), f'tail moves on to the {v} just linked' + (', the last node of the answer. dummy stays where it is.' if len(out) == 1 else '.'), [k], k, i=i)
        m = pic.nxt[k]
        if m >= 0:
            heapq.heappush(heap, (val(m), i, m))
            emit(L('heapq.heappush(heap, (node.next.val'), f'{val(m)} is the head of list {i} now: push it.', [m], k, i=i)
        else:
            emit(L('if node.next'), f'List {i} is used up. {times(len(heap), "head")} left in the heap.', [k], k, i=i)
    emit(L('return dummy.next'), f'The answer begins behind dummy. {N} nodes, each pushed once and popped once from a heap of at most {K}: O(N log k). No node was copied.')
    assert [val(k) for k in chain(pic.nxt[DUMMY], pic.nxt)] == ANSWER
    return pic.frames


# ── Runs on disk ──
DISK, HELD, GIVEN = range(3)


def runs_trace():
    L = lambda text: line_of(RUNS_SOURCE, text)
    state, taken, heap, given, frames, reads = [[DISK] * len(r) for r in RUNS], [0] * len(RUNS), [], [], [], 0
    most = 0

    def emit(line, message, now=-1, value=None, i=None, **more):
        nonlocal most
        held = sum(s.count(HELD) for s in state)
        most = max(most, held)
        frames.append({'line': line, 'message': message, **{f'state{r}': list(s) for r, s in enumerate(state)}, 'heap': [list(x) for x in heap], 'heapT': [f'{v}, {r}' for v, r in heap], 'heapL': [r for _, r in heap],
                       'given': list(given), 'held': held, 'reads': reads, 'now': now, 'val': value, 'i': i, **more})

    def fetch(i):
        """next(readers[i], None): a value, with a read from disk when the block is used up."""
        nonlocal reads
        p = taken[i]
        if p == len(RUNS[i]):
            return None
        if state[i][p] == DISK:
            block = RUNS[i][p:p + SIZE]
            for q in range(p, p + len(block)):
                state[i][q] = HELD
            reads += 1
            emit(L('block = list'), f'Read a block of run {i}: {", ".join(map(str, block))}.', i, i=i, block=block)
        taken[i] += 1
        return RUNS[i][p]
    total = sum(map(len, RUNS))
    emit(L('readers = ['), f'{len(RUNS)} sorted runs on disk, too big to load. Read {SIZE} values of a run at a time. Nothing is read yet.')
    for i in range(len(RUNS)):
        v = fetch(i)
        heapq.heappush(heap, (v, i))
        emit(L('heapq.heappush'), f'{v} goes into the heap as the head of run {i}.', i, v, i)
    while heap:
        v, i = heapq.heappop(heap)
        state[i][RUNS[i].index(v)] = GIVEN
        given.append(v)
        emit(L('yield val'), f'{v} is the smallest head: give it out. It can be written to the output file and forgotten.', i, v, i)
        v = fetch(i)
        if v is not None:
            heapq.heappush(heap, (v, i))
            emit(line_of(RUNS_SOURCE, 'heapq.heappush', 'yield val  '), f'The next of run {i}: {v} goes into the heap.', i, v, i)
        else:
            emit(line_of(RUNS_SOURCE, 'if val is not None', 'yield val  '), f'Run {i} is used up.', i, v, i)
    emit(L('while heap'), f'All {total} given out in order, in {reads} reads, with at most {most} in memory: one block a run.')
    assert given == sorted(given) and len(given) == total and most == len(RUNS) * SIZE
    return frames


BRUTE, CHAIN, HEAP, PAIRS, DISKS = 'mk_brute', 'mk_chain', 'mk_heap', 'mk_pairs', 'mk_runs'
LEGENDS = {'mk_key': [*((f'list {i}', c) for i, c in enumerate(LIST_COLOR)), ('now', NODE_NOW)],
           'mk_key_runs': [('on disk', '#56677c'), ('in memory', NODE_NOW), ('given out', NODE_DONE)]}


def legend(key):
    return color_key('mk-legend', LEGENDS[key])


def pointers(dummy, tail, text):
    """The names dummy and tail, each on the node it points to. dummy, tail: expressions of a node's place, below 0 for none."""
    return [{'type': 'step_marker', 'indexName': name, 'indexExpr': at, 'visibleExpr': f'{at} >= 0', 'valueExpr': text(at), 'color': color}
            for name, at, color in (('dummy', dummy, SOFT), ('tail', tail, PINK))]


def linked(table, frame_expr='frame', width=0.92):
    """Every node of the lists, where it stands now, and its next pointer; on dummy and tail while there are any."""
    c = lambda name: f"dataTable('{table}', {frame_expr}, '{name}')"
    d = lambda name: f"dataTable('mk_nodes', idx, '{name}')"
    return {'id': 'mk-nodes', 'type': 'graph', 'label': '', 'lengthExpr': c('n'), 'valueExpr': d('t'), 'itemType': 'string', 'idExpr': d('key'), 'animateMoves': True, 'animationMs': 500,
            'positionExpr': [f"arrayAt({c('xs')}, idx)", f"arrayAt({c('ys')}, idx)", '0'], 'nodeShape': 'rect', 'nodeWidth': width, 'nodeHeight': 0.66, 'nodeCornerRadius': 0.18,
            'valueLabel': 'inside', 'showIndices': False, 'axisLabels': 'plane', 'colorExpr': f"arrayAt({c('now')}, idx) == 1 ? '{NODE_NOW}' : {d('c')}",
            'connectTo': {'indexExpr': f"arrayAt({c('nxt')}, idx)", 'pinned': True, 'arrow': True, 'bendExpr': '0', 'color': '#7f93aa'},
            'markers': pointers(f"({c('tailAt')} >= 0 ? {DUMMY} : -1)", c('tailAt'), lambda at: f"dataTable('mk_nodes', {at}, 't')")}


def names_of(prefix='lists', n=K, y=ROWS_Y, drop=DROP, x=-5.0):
    return [note(f'mk-name-{i}', f'{prefix}[{i}]', [x, y - i * drop, 0], SOFT, 12) for i in range(n)]


def heap_view(table, origin, tree, width=5.2):
    """The heap as its array and its tree, an entry in the colour of its list."""
    c = lambda name: col(table, name)
    tone = f"arrayAt({c('heapL')}, idx)"
    return {'id': 'mk-heap', 'type': 'heap', 'label': 'heap', 'codeSymbol': 'heap', 'itemType': 'text', 'lengthExpr': f"arrayCount({c('heapT')})", 'valueExpr': f"arrayAt({c('heapT')}, idx)",
            'origin': origin, 'cellSize': 1.3, 'fontSize': 14, 'indexFontSize': 10, 'axisLabels': 'plane', 'treeOrigin': tree, 'treeWidth': width, 'levelGap': 1.4, 'nodeSize': 1.0,
            'colorExpr': f"dataTable('mk_lists', {tone}, 'c')"}


def brute_elements():
    c = lambda n: col(BRUTE, n)
    return [*names_of(), linked(BRUTE), row('mk-vals', 'vals', f"arrayCount({c('vals')})", f"arrayAt({c('vals')}, idx)", 1.2, N, size=1.1, codeSymbol='vals', colorExpr=f"'{GOLD}'") | {'itemType': 'number', 'labelSide': 'left'},
            nodes('mk-built', 'mk_answer', c('built'), "dataTable('mk_answer', idx, 't')", f'{OUT_X} + idx * {OUT_PITCH}', '-1.2', "'#56677c'", 0.92, 0.66,
                  connectTo={'indexExpr': f"idx + 1 < {c('built')} ? idx + 1 : -1", 'pinned': True, 'arrow': True, 'bendExpr': '0', 'color': '#7f93aa'},
                  markers=pointers(f"({c('endAt')} >= 0 ? 0 : -1)", c('endAt'), lambda at: f"dataTable('mk_answer', {at}, 't')")),
            note('mk-new', 'new nodes', [1.8, -2.3, 0], SOFT, 12), legend('mk_key')]


def heap_elements():
    return [*names_of(), linked(HEAP), heap_view(HEAP, [4.0, 1.4, 0], [6.2, 6.6, 0]),
            note('mk-heap-note', 'an entry: its value, then its list', [6.0, 0.3, 0], SOFT, 11), note('mk-answer', 'the answer, behind dummy', [1.8, -3.3, 0], SOFT, 12), legend('mk_key')]


def compared(table, y=-3.5):
    return label('mk-compared', f"concat('comparisons: ', string({col(table, 'compared')}))", [1.8, y, 0])


def chain_elements():
    return [linked(CHAIN, width=0.7), *(note(f'mk-row-{i}', t, [-7.3, CHAIN_Y - CHAIN_DROP * i, 0], SOFT, 11) for i, t in enumerate(['lists', *(f'0 to {i}' if i else 'list 0' for i in range(K))])), compared(CHAIN, -4.1), legend('mk_key')]


def pairs_elements():
    return [linked(PAIRS, width=0.7), *(note(f'mk-row-{i}', t, [-7.3, PAIR_Y - PAIR_DROP * i, 0], SOFT, 11) for i, t in enumerate(['lists', 'round 1', 'round 2'])), compared(PAIRS), legend('mk_key')]


def runs_elements():
    c = lambda n: col(DISKS, n)
    total = sum(map(len, RUNS))
    tone = lambda i: f"arrayAt({c(f'state{i}')}, idx)"
    return [*(row(f'mk-run-{i}', f'runs[{i}]', str(len(r)), f"dataTable('mk_run{i}', idx, 'v')", 6.2 - 1.4 * i, 4, size=1.2,
                  colorExpr=f"{tone(i)} == {HELD} ? '{GOLD}' : ({tone(i)} == {GIVEN} ? '{TEAL}' : '{SOFT}')") | {'itemType': 'number', 'labelSide': 'left', 'origin': [-3.0, 6.2 - 1.4 * i, 0]} for i, r in enumerate(RUNS)),
            heap_view(DISKS, [4.0, 1.4, 0], [6.2, 6.0, 0], 4.2),
            row('mk-given', 'given out', f"arrayCount({c('given')})", f"arrayAt({c('given')}, idx)", -1.0, total, size=1.0, colorExpr=f"'{TEAL}'") | {'itemType': 'number', 'labelSide': 'left'},
            label('mk-memory', f"concat('in memory: ', string({c('held')}), ' of {total}     reads: ', string({c('reads')}))", [1.8, -3.1, 0]), legend('mk_key_runs')]


# ── The Code panel: sections, hovers, illustrations ──
def list_item(name, values, id, tones=None):
    return {'kind': 'list', 'id': id, 'label': name, 'labelAt': 'left', 'items': cells('n', [str(v) for v in values], tones)}


def structure_insight():
    return picture('The next one is one of the heads', [*(list_item(f'lists[{i}]', v, f'l{i}', {0: 'accent'}) for i, v in enumerate(LISTS)),
                                                         {'kind': 'heap', 'id': 'h', 'label': 'the four heads', 'items': cells('n', ['1', '1', '2', '5'], {0: 'good'})}],
                   'Everything behind a head is no smaller than it, so the smallest of all is a head.')


def two_annotations(s):
    return [{'name': 'merge_two', 'text': 'Two sorted lists into one (LeetCode 21): $O(n + m)$, relinking the nodes that are there. On a tie it takes from `a`, so equal values keep their order.',
             'concepts': {'main': 'dsa.merge-two-lists', 'related': ['dsa.linked-list', 'dsa.two-pointers']}},
            {'line': line_of(s, 'dummy = tail'), 'text': 'A node in front of the answer, so linking the first one is no special case.', 'concepts': {'main': 'dsa.sentinel'}},
            {'line': line_of(s, 'tail.next, a = a'), 'text': 'The right side is read before anything is written, so `a.next` is still the old one.'},
            {'line': line_of(s, 'tail.next = a or b'), 'text': 'What is left is sorted, and larger than all that is linked: no need to walk it.'}]


def two_sections(s, p):
    return [section(s, f'{p}-node', 'A node', 'class ListNode', 'self.val, self.next', 'A value and the node after it.'),
            section(s, f'{p}-two', 'Merge two sorted lists', 'def merge_two', 'return dummy.next', 'Only the two heads are ever compared.',
                    'Explain why comparing the two heads is enough, and why the rest can be linked in one go.')]


def fixed_ids(sections):
    return [x | {'id': 'mk' + x['id'][2:]} for x in sections]


def panel_brute():
    s = BRUTE_SOURCE
    return ([section(s, 'b-node', 'A node', 'class ListNode', 'self.val, self.next', 'A value and the node after it.'),
             section(s, 'b-collect', 'Collect every value', 'def merge_k_brute', 'node = node.next', 'Walk each list to its end.'),
             section(s, 'b-sort', 'Sort them', 'vals.sort()', 'vals.sort()', 'The only step that costs more than reading the nodes once.', 'Explain what is known before the sort that the sort does not use.'),
             section(s, 'b-build', 'Build a new list', 'dummy = tail', 'return dummy.next', 'One new node for each value.')],
            [{'line': line_of(s, 'def merge_k_brute'), 'text': '$O(N \\log N)$ time and $O(N)$ extra space, for $N$ nodes in all.', 'concepts': {'main': 'dsa.merge-k-sorted-lists', 'related': ['cs.time-complexity']}, 'see': {'file': 'mk', 'label': 'with a heap of heads'}},
             {'line': line_of(s, 'vals.sort()'), 'text': 'In Python this is better than it looks: its sort (Timsort) finds the sorted stretches and merges them. Say so, but show that you can do the merge yourself.'},
             {'line': line_of(s, 'dummy = tail'), 'text': 'A node in front of the answer, so the first value is no special case.', 'concepts': {'main': 'dsa.sentinel'}}],
            picture('merge_k_brute: collect, sort, build', [{'kind': 'array', 'id': 'v', 'label': 'vals, as collected', 'items': cells('c', [str(v) for x in LISTS for v in x])},
                                                            {'kind': 'array', 'id': 's', 'label': 'vals, sorted', 'items': cells('c', map(str, ANSWER), {k: 'good' for k in range(N)})}],
                    'The four sorted stretches can be seen in the first row. The sort starts as if there were none.',
                    ranges=[{'id': f'r{i}', 'from': f'v.c{sum(map(len, LISTS[:i]))}', 'to': f'v.c{sum(map(len, LISTS[:i + 1])) - 1}', 'label': f'list {i}', 'side': 'bottom'} for i in range(K)]),
            recipe('The plain way', [
                {'title': 'Walk every list', 'text': 'copy the values'},
                {'title': 'Sort them all', 'text': 'O(N log N)', 'tone': 'bad'},
                {'title': 'Build a new list', 'text': 'N new nodes'}], 'What does the sort have to find out again?'))


def panel_chain():
    s = CHAIN_SOURCE
    return ([*two_sections(s, 'c'), section(s, 'c-chain', 'One list after another', 'def merge_one_by_one', 'return merged', 'The merged list grows, and is walked again each time.',
                                             'Explain how many merges a node of the first list goes through, and one of the last.')],
            [*two_annotations(s),
             {'line': line_of(s, 'def merge_one_by_one'), 'text': 'Up to $k - 1$ merges for a node: $O(N \\cdot k)$. No extra space.', 'concepts': {'main': 'dsa.merge-k-sorted-lists', 'related': ['dsa.merge-two-lists']}, 'see': {'file': 'mk-pairs', 'label': 'the same merges, in pairs'}},
             {'name': 'merged', 'text': 'All lists so far as one. `None` is an empty list, and `merge_two` takes it as such.'}],
            picture('merge_two: 1 3 8 and 1 4 7', [list_item('a', [4, 7], 'a', {0: 'accent'}), list_item('b', [8], 'b', {0: 'accent'}), list_item('linked', [0, 1, 1, 3], 'o', {0: 'muted', 1: 'good', 2: 'good', 3: 'good'})],
                    '4 or 8? 4 is linked next. Whatever is smallest of what is left is always one of these two.',
                    pointers=[{'to': 'o.n0', 'label': 'dummy'}, {'to': 'o.n3', 'label': 'tail'}]),
            recipe('One after another', [
                {'title': 'merged = None', 'text': 'nothing yet'},
                {'title': 'Merge the next list in', 'text': 'compare the two heads, link the smaller', 'tone': 'accent'},
                {'title': 'Again for each list', 'text': 'merged is walked every time · O(N · k)', 'tone': 'bad'}], 'Which nodes are passed most often?'))


def panel_heap():
    s = SOURCE
    return ([section(s, 'h-node', 'A node', 'class ListNode', 'self.val, self.next', 'A value and the node after it.'),
             section(s, 'h-fill', 'The k heads', 'def merge_k_lists', 'heapq.heappush(heap, (node.val', 'An empty list has no head to put in.', 'Explain what each of the three parts of a heap entry is for.'),
             section(s, 'h-loop', 'Pop, link, push the next', 'dummy = tail', 'node.next.val', 'The heap always holds one node of each list that is not used up.',
                     'Explain why the smallest node left is always in the heap, and why only the list just popped from has to give a new one.'),
             section(s, 'h-answer', 'Behind the dummy', 'return dummy.next', 'return dummy.next', 'None when every list was empty.')],
            [{'line': line_of(s, 'def merge_k_lists'), 'text': 'LeetCode 23. Each of the $N$ nodes is pushed and popped once, in a heap of at most $k$: $O(N \\log k)$ time, $O(k)$ space.',
              'concepts': {'main': 'dsa.merge-k-sorted-lists', 'related': ['dsa.min-heap', 'cs.time-complexity']}, 'see': {'file': 'mk-pairs', 'label': 'the same cost without a heap'}},
             {'name': 'heap', 'text': 'One entry for each list that is not used up: `(value, which list, node)`. Python compares tuples from the left, so the value decides.', 'concepts': {'main': 'dsa.min-heap'}},
             {'name': 'i', 'text': 'The number of the list. On equal values it decides, so Python never gets to compare two nodes, which it cannot: `TypeError`.'},
             {'line': line_of(s, 'dummy = tail'), 'text': 'A node in front of the answer, so linking the first one is no special case.', 'concepts': {'main': 'dsa.sentinel'}},
             {'line': line_of(s, 'tail.next = node'), 'text': 'The node itself is linked, not a copy. Its own `next` still leads to the rest of its list, and is overwritten when the next node is linked.', 'concepts': {'main': 'dsa.linked-list'}}],
            picture('merge_k_lists: after 1 and 1', [{'kind': 'heap', 'id': 'h', 'label': 'heap: value, list', 'items': cells('n', AFTER_TWO, {0: 'accent'})},
                                                     list_item('linked', [0, 1, 1], 'o', {0: 'muted', 1: 'good', 2: 'good'})],
                    '2 is on top: it is linked next, and 6, the node behind it in list 2, takes its place in the heap.',
                    pointers=[{'to': 'o.n0', 'label': 'dummy'}, {'to': 'o.n2', 'label': 'tail'}]),
            recipe('Merge k lists with a heap', [
                {'title': 'Push the k heads', 'text': '(value, list, node)'},
                {'title': 'Pop the smallest', 'text': 'O(log k)', 'tone': 'accent'},
                {'title': 'Link it behind the answer', 'text': 'tail.next = node'},
                {'title': 'Push the node after it', 'text': 'if its list goes on'},
                {'title': 'Until the heap is empty', 'text': 'O(N log k)', 'tone': 'good'}], 'The smallest left is always one of the heads.'))


#: The heap once both ones are linked and the nodes behind them are in.
AFTER_TWO = next(f['heapT'] for f in heap_trace() if f['out'] == 2 and len(f['heap']) == K)


def panel_pairs():
    s = PAIRS_SOURCE
    return ([*two_sections(s, 'p'), section(s, 'p-rounds', 'Two at a time, in rounds', 'def merge_pairs', 'return lists[0]', 'Each round halves the number of lists.',
                                             'Explain why every node goes through one merge a round, and how many rounds there are.')],
            [*two_annotations(s),
             {'line': line_of(s, 'def merge_pairs'), 'text': '$\\log_2 k$ rounds, each over at most $N$ nodes: $O(N \\log k)$, as with the heap. The nodes are relinked in place.', 'concepts': {'main': 'dsa.divide-and-conquer', 'related': ['dsa.merge-k-sorted-lists', 'dsa.merge-two-lists']}, 'see': {'file': 'mk', 'label': 'all lists at once, with a heap'}},
             {'name': 'paired', 'text': 'The lists of the next round: half as many, rounded up. A new list, so the caller\'s is not changed.'},
             {'line': line_of(s, 'if len(lists) % 2'), 'text': 'An odd one has no partner. It goes on as it is.'},
             {'line': line_of(s, 'return lists[0]'), 'text': '`lists` may be empty: then there is nothing to return.'}],
            picture('merge_pairs: two rounds for four lists', [{'kind': 'tree', 'id': 't', 'label': 'which lists are merged', 'binary': True,
                                                                'root': {'id': 'r', 'value': 'all, 10', 'tone': 'good', 'children': [{'id': 'a', 'value': '0+1, 6', 'tone': 'accent', 'children': [{'id': 'l0', 'value': 'list 0'}, {'id': 'l1', 'value': 'list 1'}]},
                                                                                                                                 {'id': 'b', 'value': '2+3, 4', 'tone': 'accent', 'children': [{'id': 'l2', 'value': 'list 2'}, {'id': 'l3', 'value': 'list 3'}]}]}}],
                    'From the lists up: every node is in one merge on each level, and there are log₂ k levels.'),
            recipe('Merge in pairs', [
                {'title': 'Merge 0 with 1, 2 with 3, …', 'text': 'lists of about the same length', 'tone': 'accent'},
                {'title': 'Half as many lists', 'text': 'an odd one waits'},
                {'title': 'Again, until one is left', 'text': 'log₂ k rounds of N nodes'},
                {'title': 'O(N log k)', 'text': 'no heap', 'tone': 'good'}], 'The merge step of merge sort, from the lists up.'))


def panel_runs():
    s = RUNS_SOURCE
    return ([section(s, 'r-read', 'A block at a time', 'def read_blocks', 'yield from block', 'A generator: it reads when asked, not before.', 'Explain when the next read happens, and why reading one value at a time would be slow.'),
             section(s, 'r-fill', 'The first of each run', 'def merge_runs', 'heapq.heappush', 'As with the lists, with next(...) in place of node.next.'),
             section(s, 'r-loop', 'Give out, take the next', 'while heap', None, 'Nothing is collected, so memory does not grow with the data.',
                     'Explain how much is in memory at any time, and what changes if the values are written to a file.')],
            [{'name': 'merge_runs', 'text': 'The merge of an external sort: $O(N \\log k)$ comparisons, with one block of each run in memory. The standard library has it as `heapq.merge`.',
              'concepts': {'main': 'dsa.external-merge', 'related': ['dsa.min-heap', 'dsa.merge-k-sorted-lists']}, 'see': {'file': 'mk', 'label': 'with everything in memory'}},
             {'name': 'read_blocks', 'text': 'Hands out a run value by value, but reads it a block at a time: a disk is quick at one long read and slow at many short ones.', 'concepts': {'main': 'dsa.external-merge'}},
             {'line': line_of(s, 'heapq.heappush'), 'text': '`(value, run)` is enough here: there is no node to carry along.'},
             {'line': line_of(s, 'yield val  '), 'text': 'The caller gets the value now and the rest later: this function stops here until it is asked again.'}],
            picture('merge_runs: a block of each run', [{'kind': 'array', 'id': f'r{i}', 'label': f'runs[{i}]', 'labelAt': 'left', 'items': cells('c', map(str, r), {0: 'accent', 1: 'accent', 2: 'muted', 3: 'muted'})} for i, r in enumerate(RUNS)],
                    f'Only the coloured blocks are in memory: k · size values, however long the runs are.'),
            recipe('External merge', [
                {'title': 'Sort what fits in memory', 'text': 'write each piece out as a run'},
                {'title': 'Open every run', 'text': 'one block of each in memory', 'tone': 'accent'},
                {'title': 'Merge with a heap', 'text': 'write the smallest, take its next'},
                {'title': 'A block is used up', 'text': 'read the next one of that run'},
                {'title': 'Memory: k blocks', 'text': 'O(N log k) comparisons', 'tone': 'good'}], 'The same heap of heads; only where the next one comes from is new.'))


def steps(card_ids, keep):
    """The scene's steps: (codeFiles, data, steps). keep: elements every step shows."""
    brute, chained, heaped, paired, runs = map(evened, (brute_trace(), chain_trace(), heap_trace(), pairs_trace(), runs_trace()))
    clear = [{'id': '*'}, {'type': 'slider'}]
    slider = lambda trace: [{'id': 'frame', 'label': 'Execution state', 'min': 0, 'max': len(trace) - 1, 'step': 1, 'default': 0, 'reset': True}]
    pic = Picture(in_rows)
    pic.emit(0, '')
    pic.emit(0, '', heads)
    data = {BRUTE: brute, CHAIN: chained, HEAP: heaped, PAIRS: paired, DISKS: runs, 'mk_static': pic.frames,
            'mk_nodes': [{'key': x['id'], 't': x['t'], 'c': LIST_COLOR[x['list']]} for x in NODES] + [{'key': 'dummy', 't': '0', 'c': '#56677c'}],
            'mk_lists': [{'c': c} for c in (NODE, '#9d78d6', TEAL, PINK)], 'mk_answer': [{'t': str(v)} for v in (0, *ANSWER)],
            **{f'mk_run{i}': [{'v': v} for v in r] for i, r in enumerate(RUNS)}}
    at = lambda trace, step, name: [{'line': f['line'], 'scene': SCENE, 'step': step, 'snapshot': k, 'label': f"{name} · {f['message']}"} for k, f in enumerate(trace)]

    def file(id, name, source, panel, trace, step, title):
        secs, notes, struct, rec = panel
        return {'id': id, 'path': f'interview/{name}.py', 'language': 'python', 'source': source, 'sections': cover(source, fixed_ids(secs)),
                'annotations': hoverable(source, notes), 'structure': struct, 'recipe': rec, 'locations': at(trace, step, title)}
    files = [file('mk', 'merge_k_lists', SOURCE, panel_heap(), heaped, 'optimal', 'Heap of heads'),
             file('mk-brute', 'merge_k_brute', BRUTE_SOURCE, panel_brute(), brute, 'brute-force', 'Brute force'),
             file('mk-chain', 'merge_one_by_one', CHAIN_SOURCE, panel_chain(), chained, 'one-by-one', 'One by one'),
             file('mk-pairs', 'merge_pairs', PAIRS_SOURCE, panel_pairs(), paired, 'divide-conquer', 'Pairs'),
             file('mk-runs', 'merge_runs', RUNS_SOURCE, panel_runs(), runs, 'external', 'Runs on disk')]
    side = lambda prefix, items, y, gap=0.8: [note(f'{prefix}-{i}', t, [1.8, round(y - gap * i, 3), 0], c, 12) for i, (t, c) in enumerate(items)]
    follow = lambda table, file_id: {'file': file_id, 'lineExpr': col(table, 'line')}
    played = lambda id, title, table, trace, file_id, description, prompt, elements: {
        'id': id, 'title': title, 'description': description, 'descriptionExpr': col(table, 'message'), 'prompt': prompt, 'sliders': slider(trace),
        'codeRef': follow(table, file_id), 'remove': clear, 'add': [*keep, *elements]}
    one, two = chained[-1]['compared'], paired[-1]['compared']
    steps = [
        {'id': 'problem', 'title': 'The problem',
         'description': f'Merge k sorted linked lists into one sorted list (LC 23). Here k = {K} lists with N = {N} nodes in all.',
         'prompt': 'Teach LeetCode 23 from these four lists. Have the learner write down the merged list by hand, and ask what they looked at each time to find the next number: the front of each list. Agree on the details: a list may be empty, there may be no lists at all, values may repeat. Set the two sizes apart: k lists, N nodes in all.',
         'remove': clear, 'add': [*keep, *names_of(), linked('mk_static', '0'), legend('mk_key'),
                                  *side('mk-q', [('merge_k_lists(lists) → one sorted list with all the nodes', TEXT), (f'k = {K} lists, N = {N} nodes', TEXT), ('How do you find the first number? And the next?', GOLD)], 1.0, 1.0)]},
        played('brute-force', 'Brute force first', BRUTE, brute, 'mk-brute',
               'Copy every value, sort, and build a new list: O(N log N) time and N new nodes. It works, but the sort ignores that each list is sorted.',
               'Step through. Ask what the cost is and what it depends on. When the values are collected, ask the learner to find the four sorted stretches in vals. Ask what a method that used them could save. Mention that Python\'s own sort does find such stretches, and that the interviewer wants to see the merge itself.',
               brute_elements()),
        played('one-by-one', 'Merge one list at a time', CHAIN, chained, 'mk-chain',
               'Two sorted lists merge in one pass, looking only at the two heads. Do that with the first two lists, then merge the third into the result, and so on. The merged list is walked again every time: O(N · k).',
               'First let the learner explain merge_two on one pair: which node comes next, and why the rest can be linked in one go. Point at dummy and tail: which one moves, and what each is for. Step through and watch the nodes of list 0 go down a row at every merge. Ask through how many merges a node of the first list goes, and one of the last. Ask what that gives for 1,000 lists. Then ask: is there a way to look at all the heads at once?',
               chain_elements()),
        {'id': 'insight', 'title': 'The insight',
         'description': f'Everything behind a head is no smaller than the head. So the smallest node left is always one of the k heads. Looking at all k for every node costs O(N · k); a min-heap of the heads hands over the smallest in O(log k).',
         'prompt': 'The gold nodes are the heads. Ask which node of all can be the smallest, and why it must be gold. After it is taken, ask which nodes can be next: the other heads, and the one behind it. So only one candidate changes each time. Ask what structure gives the smallest of k things that change one at a time (a min-heap), and what one look at all heads would cost instead.',
         'structure': structure_insight(), 'codeRef': {'file': 'mk', 'line': line_of(SOURCE, '_, i, node = heapq.heappop')},
         'remove': clear, 'add': [*keep, *names_of(), linked('mk_static', '1'), legend('mk_key'),
                                  *side('mk-i', [('The smallest node left is always one of the heads (gold)', GOLD), ('Take it, and only one head changes: the one behind it moves up', TEXT),
                                                 ('A min-heap of k heads: O(log k) a node, O(N log k) in all', TEAL)], 1.0, 1.0)]},
        played('optimal', 'The optimal solution', HEAP, heaped, 'mk',
               f'Put the k heads into a min-heap. Pop the smallest, link it behind the answer, and push the node after it. Each of the N nodes goes in once and out once: O(N log k) time, O(k) space.',
               'Step through. Before each pop ask which list gives the next node. At the first tie (1 and 1) ask what Python would compare next, and why the list number is in the entry. After a pop ask which node goes into the heap. Follow dummy and tail: both start on one node, tail moves on with every link, dummy stays to find the start again. Point out the arrow from the last node of the answer: it still leads into its old list until the next node is linked. When a list is used up ask what happens to the heap. At the end ask for time and space, and why it is log k and not log N.',
               heap_elements()),
        played('divide-conquer', 'Follow-up: merge in pairs', PAIRS, paired, 'mk-pairs',
               f'Use merge_two again, but on lists of about the same length: 0 with 1, 2 with 3, then the two results. Each round halves the number of lists and passes every node once: O(N log k) without a heap. Here {two} comparisons, against {one} one by one.',
               'Step through and compare with merging one at a time: the code of merge_two is the same, only the order changed. Ask through how many merges a node goes now (the number of rounds). Ask how many rounds 1,000 lists take (10). Ask where the learner has seen this before: merge sort. Compare with the heap: the same cost, no heap, but all lists must be there from the start.',
               pairs_elements()),
        played('external', 'Follow-up: too big for memory', DISKS, runs, 'mk-runs',
               f'The lists are sorted runs on disk and do not fit in memory. The same heap of heads works: keep one block of each run in memory, give each value out at once, and read the next block of a run when its last one is used up. Here at most {len(RUNS) * SIZE} values are in memory.',
               'Set the scene: a file too big to sort in memory is cut into pieces, each is sorted and written out as a run; now the runs are merged. Step through. Ask what has to be in memory (one block of each run, and the heap). Ask when a read happens, and why it reads a block and not one value. Ask why merging in pairs would be worse here (every round reads and writes all the data again). Ask where this is used: databases, log files, the shuffle of a MapReduce job.',
               runs_elements()),
        {'id': 'practice', 'title': 'Practice next',
         'description': 'LeetCode 21 and 23 from memory, then 148 (sort a linked list by merging), 378 (k-th smallest in a sorted matrix), 373 (k pairs with the smallest sums) and 632 (the smallest range that covers k lists).',
         'prompt': 'Suggest 21 and 23 from memory, then 148, 378, 373 and 632. For each ask what the k sorted streams are, what the heap holds, and what goes in when something comes out. In 378 the rows are the lists; in 632 the largest of the heads has to be known too.',
         'remove': clear, 'add': [*keep, *side('mk-pr', [
             ('21 Merge Two Sorted Lists: from memory', GOLD), ('23 Merge k Sorted Lists: from memory, heap and pairs', GOLD), ('148 Sort List: cut in halves, merge back', TEXT),
             ('378 Kth Smallest in a Sorted Matrix: the rows are the lists', TEXT), ('373 Find K Pairs with Smallest Sums', TEAL), ('632 Smallest Range Covering K Lists: hard', TEAL)], 3.8, 0.9)]},
    ]
    return files, data, steps
