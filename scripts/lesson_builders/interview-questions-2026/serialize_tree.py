"""Serialize and Deserialize a Binary Tree (LeetCode 297): the steps of its scene, the code they run, and the recorded
runs.

One tree plays every binary step. It is also a search tree, so the BST follow-up can use it as it is:

            8
          /   \\
         3     10
              /  \\
             9    12

- brute force: preorder alone cannot be undone (two trees share it); preorder and inorder together can, while no value
  repeats.
- insight: write a "#" for every missing child, and preorder alone is enough.
- optimal: write the tree in preorder with "#"; then read the tokens back with the same recursion.
- level order: the same marker with a queue in place of recursion, for a tree too deep to recurse on.
- BST (LeetCode 449): the order of the values says where a subtree ends, so no markers.
- N-ary (LeetCode 428): each node writes how many children it has.

A slot is a place in the tree, a node or a missing child. Slots are numbered in the order the step writes them, so slot k
is token k, and a reader that has taken k tokens has seen the first k slots.
Each frame records the line it ran (found by its text, never a number) and what the step draws.
"""
from lru_cache import BLUE, GOLD, PINK, TEAL, col, cover, hoverable, line_of, note, recipe

SCENE = 'serialize-tree'
TEXT, RED, GAP, SOFT = '#c9d4e2', '#e0645c', '#2c3b4e', '#8296ad'
# A node's fill, under white text; an array's cells keep the light colours, under dark text.
NODE, NODE_NOW, NODE_WAIT, NODE_DONE, NODE_OVER = '#3f6ea8', '#a87a1d', '#a8487a', '#2b8168', '#a83f38'
TREE = (8, (3, None, None), (10, (9, None, None), (12, None, None)))       # (value, left, right)
TWIN = (8, (3, (10, (9, None, None), (12, None, None)), None), None)       # another tree with the same preorder
NARY = (10, [(30, [(50, []), (60, [])]), (20, []), (40, [])])              # (value, children)
DATA = '8,3,#,#,10,9,#,#,12,#,#'
TWIN_DATA = '8,3,10,9,#,#,12,#,#,#,#'
LEVEL_DATA = '8,3,10,#,#,9,12,#,#,#,#'
BST_DATA = '8,3,10,9,12'
NARY_DATA = '10,3,30,2,50,0,60,0,20,0,40,0'
NO_LIMIT = 10 ** 9     # float('inf') as the trace records it (JSON has no infinity): larger than any value here

NODE_CLASS = """class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val, self.left, self.right = val, left, right


"""

SOURCE = NODE_CLASS + """class Codec:
    def serialize(self, root):
        out = []

        def write(node):
            if node is None:
                out.append('#')             # a missing child is written too
                return
            out.append(str(node.val))
            write(node.left)
            write(node.right)

        write(root)
        return ','.join(out)

    def deserialize(self, data):
        tokens = iter(data.split(','))

        def read():
            token = next(tokens)
            if token == '#':
                return None
            node = TreeNode(int(token))
            node.left = read()              # the same order as write
            node.right = read()
            return node

        return read()
"""

BRUTE_SOURCE = NODE_CLASS + """class TwoOrderCodec:                        # only when no value repeats
    def serialize(self, root):
        pre, ino = [], []

        def walk(node):
            if node:
                pre.append(str(node.val))
                walk(node.left)
                ino.append(str(node.val))
                walk(node.right)

        walk(root)
        return ','.join(pre) + '|' + ','.join(ino)

    def deserialize(self, data):
        pre, ino = (part.split(',') if part else [] for part in data.split('|'))

        def build(pre, ino):
            if not pre:
                return None
            k = ino.index(pre[0])           # O(n): search for the root
            node = TreeNode(int(pre[0]))
            node.left = build(pre[1:k + 1], ino[:k])
            node.right = build(pre[k + 1:], ino[k + 1:])
            return node

        return build(pre, ino)
"""

LEVEL_SOURCE = """from collections import deque


""" + NODE_CLASS + """class LevelCodec:
    def serialize(self, root):
        out, queue = [], deque([root])
        while queue:
            node = queue.popleft()
            if node is None:
                out.append('#')
                continue
            out.append(str(node.val))
            queue.append(node.left)
            queue.append(node.right)
        return ','.join(out)

    def deserialize(self, data):
        tokens = iter(data.split(','))

        def make():
            token = next(tokens)
            return None if token == '#' else TreeNode(int(token))

        root = make()
        queue = deque([root] if root else [])
        while queue:
            node = queue.popleft()
            node.left, node.right = make(), make()
            for child in (node.left, node.right):
                if child:
                    queue.append(child)     # its children come later
        return root
"""

BST_SOURCE = """from collections import deque


""" + NODE_CLASS + """class BSTCodec:
    def serialize(self, root):
        out = []

        def write(node):
            if node:                        # no marker for a missing child
                out.append(str(node.val))
                write(node.left)
                write(node.right)

        write(root)
        return ','.join(out)

    def deserialize(self, data):
        values = deque(int(v) for v in data.split(',') if v)

        def read(high):
            if not values or values[0] > high:
                return None                 # it belongs further up
            node = TreeNode(values.popleft())
            node.left = read(node.val)      # only smaller values
            node.right = read(high)
            return node

        return read(float('inf'))
"""

NARY_SOURCE = """class Node:
    def __init__(self, val, children=None):
        self.val, self.children = val, children or []


class NaryCodec:
    def serialize(self, root):
        out = []

        def write(node):
            out.append(str(node.val))
            out.append(str(len(node.children)))
            for child in node.children:
                write(child)

        if root:
            write(root)
        return ','.join(out)

    def deserialize(self, data):
        if not data:
            return None
        tokens = iter(data.split(','))

        def read():
            val, count = int(next(tokens)), int(next(tokens))
            node = Node(val)
            for _ in range(count):          # it knows when to stop
                node.children.append(read())
            return node

        return read()
"""


# ── The code, run on the trees the steps draw ──
def codec(source, name, node='TreeNode'):
    space = {}
    exec(source, space)   # our own source, above
    return space[name](), space[node]


def grow(t, Node):
    return t and Node(t[0], grow(t[1], Node), grow(t[2], Node))


def shape(node):
    return node and (node.val, shape(node.left), shape(node.right))


def round_trip(source, name, tree):
    """The string a codec writes for a tree, checked to read back as the same tree."""
    c, Node = codec(source, name)
    data = c.serialize(grow(tree, Node))
    assert shape(c.deserialize(data)) == tree, (name, data)
    return data


assert round_trip(SOURCE, 'Codec', TREE) == DATA and round_trip(SOURCE, 'Codec', TWIN) == TWIN_DATA
assert round_trip(BRUTE_SOURCE, 'TwoOrderCodec', TREE) == '8,3,10,9,12|3,8,9,10,12'
assert round_trip(BRUTE_SOURCE, 'TwoOrderCodec', TWIN) == '8,3,10,9,12|9,10,12,3,8'
assert round_trip(LEVEL_SOURCE, 'LevelCodec', TREE) == LEVEL_DATA
assert round_trip(BST_SOURCE, 'BSTCodec', TREE) == BST_DATA


def grow_nary(t, Node):
    return Node(t[0], [grow_nary(c, Node) for c in t[1]])


def shape_nary(node):
    return (node.val, [shape_nary(c) for c in node.children])


_nary, _Node = codec(NARY_SOURCE, 'NaryCodec', 'Node')
assert _nary.serialize(grow_nary(NARY, _Node)) == NARY_DATA and shape_nary(_nary.deserialize(NARY_DATA)) == NARY


# ── The slots: where each node and each missing child is drawn ──
def slots(tree, width, top, drop, center=1.8, nulls=True, level=False):
    """A tree's slots in the order they are written (preorder, or level by level), each {t, up (its parent's slot, -1 for
    the root), x, y}. A slot's x is its place in inorder, so no two overlap."""
    found, rank = [], [0]

    def walk(t, path, depth):
        if t:
            walk(t[1], path + 'L', depth + 1)
        found.append((path, str(t[0]) if t else '#', rank[0], depth))
        rank[0] += 1
        if t:
            walk(t[2], path + 'R', depth + 1)
    walk(tree, '', 0)
    last = rank[0] - 1
    # 'L' < 'R' and a prefix comes first: sorting the paths is preorder; by length first, level order.
    found.sort(key=lambda s: (len(s[0]), s[0]) if level else s[0])
    found = [s for s in found if nulls or s[1] != '#']
    at = {s[0]: i for i, s in enumerate(found)}
    return [{'t': t, 'up': at[path[:-1]] if path else -1, 'x': round(center + (r / last - 0.5) * width, 3), 'y': round(top - depth * drop, 3)}
            for path, t, r, depth in found]


PRE, LEVEL = slots(TREE, 9.0, 4.5, 1.3), slots(TREE, 9.0, 4.5, 1.3, level=True)
VALUES = slots(TREE, 9.0, 4.5, 1.3, nulls=False)
A, B = slots(TREE, 4.6, 4.3, 0.95, center=-0.75), slots(TWIN, 4.6, 4.3, 0.95, center=4.35)
A_VALUES, B_VALUES = (slots(t, 4.6, 4.3, 0.95, center=c, nulls=False) for t, c in ((TREE, -0.75), (TWIN, 4.35)))
NARY_SLOTS = [{'t': t, 'up': up, 'x': x, 'y': y, 'n': n} for t, up, x, y, n in
              [('10', -1, 1.8, 4.4, 3), ('30', 0, -1.2, 2.7, 2), ('50', 1, -2.3, 1.0, 0), ('60', 1, -0.1, 1.0, 0), ('20', 0, 1.8, 2.7, 0), ('40', 0, 4.8, 2.7, 0)]]
for _s, _d in ((PRE, DATA), (LEVEL, LEVEL_DATA), (VALUES, BST_DATA), (A, DATA), (B, TWIN_DATA)):
    assert ','.join(s['t'] for s in _s) == _d
assert [s['t'] for s in A_VALUES] == [s['t'] for s in B_VALUES]
SPLIT = next(i for i, (a, b) in enumerate(zip(A, B)) if a['t'] != b['t'])      # where the two marked strings part

# A slot's state, by number.
AHEAD, DONE, NOW, WAIT, EMPTY = range(5)
TONES = [NODE, NODE_DONE, NODE_NOW, NODE_WAIT, GAP]


class Run:
    """The frames of one run. Each holds what the code has (node, token, tokens, out, queue, values, high), and what is
    drawn: seen (how many slots exist), tone (each slot's state), up (each slot's parent once linked, else -1),
    row (the tokens to show) and at (how many of them are written or read), calls and callText (the waiting calls)."""

    def __init__(self, slots, **start):
        self.slots, self.frames = slots, []
        self.st = {'node': None, 'cur': -1, 'at': 0, 'seen': len(slots), 'calls': [], 'callText': [], 'waiting': [], 'done': set(),
                   'up': [s['up'] for s in slots], 'result': '', **start}

    def value(self, k):
        t = self.slots[k]['t']
        return None if k < 0 or t == '#' else {'val': int(t)}

    def emit(self, line, message, **change):
        st = self.st
        st.update(change)
        tone = [NOW if k == st['cur'] else WAIT if k in st['waiting'] else (EMPTY if s['t'] == '#' else DONE) if k in st['done'] else
                (EMPTY if s['t'] == '#' else AHEAD) for k, s in enumerate(self.slots)]
        keep = {k: list(v) if isinstance(v, list) else v for k, v in st.items() if k not in ('waiting', 'done')}
        self.frames.append({'line': line, 'message': message, **keep, 'tone': tone})

    def enter(self, line, text, slot=None):
        self.st['calls'].append(line)
        self.st['callText'].append(text)

    def leave(self):
        self.st['calls'].pop()
        self.st['callText'].pop()


def kids(slots):
    """Per slot, the slots under it, left first."""
    return [[i for i, s in enumerate(slots) if s['up'] == k] for k in range(len(slots))]


def write_trace():
    """serialize, one frame per token."""
    L = lambda text, after=None: line_of(SOURCE, text, after)
    run, under, out = Run(PRE, out=[]), kids(PRE), []

    def write(k, site):
        t = PRE[k]['t']
        run.enter(site, f'write({"None" if t == "#" else t})')
        out.append(t)
        run.st['out'] = list(out)
        now = dict(cur=k, node=run.value(k), at=len(out))
        if t == '#':
            up = PRE[PRE[k]['up']]['t']
            side = 'left' if under[PRE[k]['up']][0] == k else 'right'
            run.emit(L("out.append('#')"), f'{up} has no {side} child: write # in its place.', **now)
        else:
            run.emit(L('out.append(str(node.val))'), f'Write {t} first, then everything on its left, then everything on its right.', **now)
            run.st['waiting'].append(k)
            write(under[k][0], L('write(node.left)'))
            write(under[k][1], L('write(node.right)'))
            run.st['waiting'].remove(k)
        run.st['done'].add(k)
        run.leave()

    run.emit(L('out = []'), 'Walk the tree in preorder: a node, then its left side, then its right side. Nothing is written yet.')
    write(0, L('write(root)'))
    nodes = sum(s['t'] != '#' for s in PRE)
    run.emit(L("return ','.join(out)"), f'{nodes} nodes and {len(PRE) - nodes} markers: a tree of n nodes always has n + 1 missing children. O(n).', cur=-1, node=None, result=','.join(out))
    assert run.st['result'] == DATA
    return run.frames


def read_trace():
    """deserialize: one frame per token, and one as each node is finished. A link appears once the code has set it."""
    L = lambda text, after=None: line_of(SOURCE, text, after or 'def deserialize')
    tokens, under = DATA.split(','), kids(PRE)
    run = Run(PRE, tokens=tokens, token=None, seen=0, up=[-1] * len(PRE))

    def read(site):
        k = run.st['at']
        t = tokens[k]
        run.enter(site, 'read()')
        now = dict(at=k + 1, seen=k + 1, cur=k, token=t)
        if t == '#':
            run.emit(L('return None'), 'Read #: nothing here. Return None, and the caller goes on.', node=None, **now)
        else:
            run.emit(L('node = TreeNode'), f'Read {t}: make the node. The next tokens are its left side, however long it is.', node={'val': int(t)}, **now)
            run.st['callText'][-1] = f'node {t}'
            run.st['waiting'].append(k)
            for child, text in zip(under[k], ('node.left = read()', 'node.right = read()')):
                got = read(L(text))
                assert got == child
                run.st['up'][child] = k
            run.st['waiting'].remove(k)
            both = [tokens[c] for c in under[k]]
            what = 'both sides are missing' if both == ['#', '#'] else f'{both[0]} on its left, {both[1]} on its right'
            run.emit(L('return node'), f'{t} is finished: {what}. Return it.', node={'val': int(t)}, cur=k)
        run.st['done'].add(k)
        run.leave()
        return k

    run.emit(L('tokens = iter'), 'Split the string into tokens. Read them left to right, each once, with the same recursion that wrote them.')
    read(L('return read()'))
    run.emit(L('return read()'), 'Every token is used and the tree is back, the same shape and the same values. O(n).', cur=-1, node=None, result='the same tree')
    assert run.st['up'] == [s['up'] for s in PRE] and run.st['at'] == len(tokens)
    return run.frames


def level_trace():
    """LevelCodec: write level by level, then read it back; both with a queue."""
    W = lambda text, after=None: line_of(LEVEL_SOURCE, text, after)
    R = lambda text: line_of(LEVEL_SOURCE, text, 'def deserialize')
    under, name = kids(LEVEL), lambda k: 'None' if LEVEL[k]['t'] == '#' else LEVEL[k]['t']
    run, out, queue = Run(LEVEL, out=[], tokens=[], queue=[], row=[]), [], [0]
    show = lambda: [name(k) for k in queue]
    run.emit(W('out, queue = [], deque([root])'), 'Write level by level. The queue holds what is still to be written: only the root.', queue=show())
    while queue:
        k = queue.pop(0)
        out.append(LEVEL[k]['t'])
        now = dict(cur=k, node=run.value(k), at=len(out), out=list(out), row=list(out))
        if LEVEL[k]['t'] == '#':
            run.emit(W("out.append('#')"), 'A missing child: write #. It has no children to queue.', queue=show(), **now)
        else:
            queue += under[k]
            run.emit(W('queue.append(node.right)'), f'Take {name(k)}, write it, and queue its two children, missing or not.', queue=show(), **now)
        run.st['done'].add(k)
    run.emit(W("return ','.join(out)"), 'Written: the same 11 tokens as before, in another order.', cur=-1, node=None)
    assert ','.join(out) == LEVEL_DATA

    # Reading: a second run over the same slots, now appearing as their tokens are taken.
    st = run.st
    st['done'] = {0}
    st['up'] = [-1] * len(LEVEL)
    queue = [0]
    run.emit(R('queue = deque([root]'), 'Now read it back. The first token is the root; queue it, for its children come next.', tokens=list(out), row=list(out),
             out=[], at=1, seen=1, cur=-1, queue=show())
    while queue:
        k = queue.pop(0)
        pair = under[k]
        assert pair == [st['at'], st['at'] + 1]        # its children are exactly the next two tokens
        for c in pair:
            st['up'][c] = k
            st['done'].add(c)
        kept = [c for c in pair if LEVEL[c]['t'] != '#']
        run.emit(R('node.left, node.right = make(), make()'), f'Take {name(k)}: the next two tokens are its children, {name(pair[0])} and {name(pair[1])}.', cur=k, node=run.value(k),
                 at=st['at'] + 2, seen=st['at'] + 2, queue=show())
        queue += kept
        if kept:
            run.emit(R('queue.append(child)'), f'Queue {" and ".join(name(c) for c in kept)}: their own children are further along the string.', queue=show())
    run.emit(R('return root'), 'The queue is empty and every token is used. No recursion, so a chain of 10,000 nodes is no problem.', cur=-1, node=None)
    assert st['up'] == [s['up'] for s in LEVEL] and st['at'] == len(out)
    return run.frames


def bst_trace():
    """BSTCodec.deserialize: one frame per call. high is the largest value this subtree may hold; over, the value just
    refused for being above it (-1 none)."""
    L = lambda text: line_of(BST_SOURCE, text, 'def deserialize')
    tokens = [s['t'] for s in VALUES]
    ints = [int(t) for t in tokens]
    run = Run(VALUES, values=ints, over=-1, seen=0, up=[-1] * len(VALUES), high=NO_LIMIT, highText='')
    words = lambda high: 'no limit' if high == NO_LIMIT else str(high)

    def read(high, site, parent, side):
        k = run.st['at']
        run.enter(site, f'read({"∞" if high == NO_LIMIT else high})')
        now = dict(high=high, highText=words(high))
        if k == len(ints) or ints[k] > high:
            why = 'No values are left' if k == len(ints) else f'The next value, {ints[k]}, is over {high}: it belongs further up'
            run.emit(L('return None'), f'{why}. {tokens[parent]} has no {side} child.', cur=-1, node=None, over=k if k < len(ints) else -1, **now)
            got = None
        else:
            run.emit(L('node = TreeNode'), f'Take {tokens[k]}' + (', the root.' if parent is None else f': {"no limit here" if high == NO_LIMIT else f"not over {high}"}, so it is the {side} child of {tokens[parent]}.'),
                     cur=k, node={'val': ints[k]}, at=k + 1, seen=k + 1, values=ints[k + 1:], over=-1, **now)
            run.st['waiting'].append(k)
            for limit, text, where in ((ints[k], 'node.left = read(node.val)', 'left'), (high, 'node.right = read(high)', 'right')):
                child = read(limit, L(text), k, where)
                if child is not None:
                    run.st['up'][child] = k
            run.st['waiting'].remove(k)
            run.st['done'].add(k)
            got = k
        run.leave()
        return got

    run.emit(L('values = deque'), 'The same preorder, with no markers. In a search tree, smaller values are on the left, so the values themselves say where a side ends.')
    read(NO_LIMIT, L("return read(float('inf'))"), None, '')
    run.emit(L("return read(float('inf'))"), '5 tokens in place of 11, and still O(n): each value is taken once.', cur=-1, node=None, high=NO_LIMIT, highText='', over=-1)
    assert run.st['up'] == [s['up'] for s in VALUES]
    return run.frames


def nary_trace():
    """NaryCodec: write each node with its child count, then read it back."""
    W = lambda text: line_of(NARY_SOURCE, text)
    R = lambda text: line_of(NARY_SOURCE, text, 'def deserialize')
    under, name = kids(NARY_SLOTS), lambda k: NARY_SLOTS[k]['t']
    run, out = Run(NARY_SLOTS, out=[], tokens=[], row=[], val=None, count=None), []

    def write(k, site):
        n = len(under[k])
        run.enter(site, f'write({name(k)})')
        out.extend([name(k), str(n)])
        run.emit(W('out.append(str(len(node.children)))'), f'Write {name(k)}, then how many children it has: {n}.' + ('' if n else ' Nothing below it to write.'),
                 cur=k, node={'val': int(name(k)), 'children': [int(name(c)) for c in under[k]]}, at=len(out), out=list(out), row=list(out))
        run.st['waiting'].append(k)
        for c in under[k]:
            write(c, W('write(child)'))
        run.st['waiting'].remove(k)
        run.st['done'].add(k)
        run.leave()

    run.emit(W('out = []'), 'A node can have any number of children, so there is no fixed place for a missing one. Write how many there are instead.')
    write(0, W('            write(root)'))
    run.emit(W("return ','.join(out)"), 'Two tokens a node, and no markers.', cur=-1, node=None)
    assert ','.join(out) == NARY_DATA

    st = run.st
    st['done'], st['up'] = set(), [-1] * len(NARY_SLOTS)
    run.emit(R('tokens = iter'), 'Now read it back: a value, a count, then that many children.', tokens=list(out), row=list(out), out=[], at=0, seen=0)

    def read(site):
        k = st['seen']
        n = int(out[2 * k + 1])
        run.enter(site, 'read()')
        run.emit(R('node = Node(val)'), f'Read {name(k)} and {n}: ' + (f'the next {n} subtrees are its children.' if n else 'no children, so it is finished.'),
                 cur=k, node={'val': int(name(k)), 'children': []}, val=int(name(k)), count=n, at=2 * k + 2, seen=k + 1)
        st['callText'][-1] = f'node {name(k)}'
        st['waiting'].append(k)
        for c in under[k]:
            assert read(R('node.children.append(read())')) == c
            st['up'][c] = k
        st['waiting'].remove(k)
        if n:
            run.emit(R('return node'), f'All {n} children of {name(k)} are read: return it.', cur=k, val=int(name(k)), count=n,
                     node={'val': int(name(k)), 'children': [int(name(c)) for c in under[k]]})
        st['done'].add(k)
        run.leave()
        return k

    read(R('return read()'))
    run.emit(R('return read()'), 'The same tree. The count told each node when its children stop.', cur=-1, node=None, val=None, count=None)
    assert st['up'] == [s['up'] for s in NARY_SLOTS]
    return run.frames


WRITE, READ, LEVELS, BST, NARY_RUN = 'sz_write', 'sz_read', 'sz_level', 'sz_bst', 'sz_nary'


# ── What the steps draw ──
def tree(id, table, color, up=None, count=None, width=0.8, height=0.58, **rest):
    """A tree's slots as a graph, each linked to its parent."""
    d = lambda c: f"dataTable('{table}', idx, '{c}')"
    return {'id': id, 'type': 'graph', 'label': '', 'lengthExpr': count or str(len(TABLES[table])), 'valueExpr': d('t'), 'itemType': 'string',
            'positionExpr': [d('x'), d('y'), '0'], 'nodeShape': 'rect', 'nodeWidth': width, 'nodeHeight': height, 'nodeCornerRadius': 0.2,
            'valueLabel': 'inside', 'showIndices': False, 'axisLabels': 'plane', 'colorExpr': color,
            'connectTo': {'indexExpr': up or d('up'), 'pinned': True, 'bendExpr': '0', 'color': '#7f93aa', 'widthExpr': '2'}, **rest}


TABLES = {'sz_pre': PRE, 'sz_lvl': LEVEL, 'sz_vals': VALUES, 'sz_a': A, 'sz_b': B, 'sz_av': A_VALUES, 'sz_bv': B_VALUES, 'sz_nodes': NARY_SLOTS}
LEGENDS = {'sz_key_write': [('to write', NODE), ('writing', NODE_NOW), ('call waiting', NODE_WAIT), ('written', NODE_DONE)],
           'sz_key_read': [('just read', NODE_NOW), ('call waiting', NODE_WAIT), ('finished', NODE_DONE), ('# missing', GAP)],
           'sz_key_level': [('not yet', NODE), ('taken', NODE_NOW), ('done', NODE_DONE), ('# missing', GAP)],
           'sz_key_bst': [('just taken', NODE_NOW), ('call waiting', NODE_WAIT), ('finished', NODE_DONE), ('over the limit', NODE_OVER)],
           'sz_key_nary': [('not yet', NODE), ('current', NODE_NOW), ('call waiting', NODE_WAIT), ('done', NODE_DONE)]}


def legend(table):
    return {'id': 'sz-legend', 'type': 'graph', 'label': '', 'lengthExpr': str(len(LEGENDS[table])),
            'valueExpr': f"dataTable('{table}', idx, 'text')", 'itemType': 'string',
            'positionExpr': ['-2.1 + idx * 2.6', '-4.9', '0'], 'nodeShape': 'rect', 'nodeWidth': 2.4, 'nodeHeight': 0.5, 'nodeCornerRadius': 0.15,
            'valueLabel': 'inside', 'showIndices': False, 'axisLabels': 'plane', 'colorExpr': f"dataTable('{table}', idx, 'color')"}


def row(id, label, n, value, y, places, size=0.86, **rest):
    """A row of tokens, centred for `places` of them, its name above."""
    return {'id': id, 'type': 'array', 'itemType': 'text', 'label': label, 'origin': [round(1.8 - (places - 1) / 2 * size, 3), y, 0], 'cellSize': size, 'fontSize': 14,
            'axisLabels': 'plane', 'labelSize': 0.42, 'lengthExpr': n, 'valueExpr': value, 'showIndices': False, **rest}


def played(table, slot_table, text):
    """The tree of a run: its slots so far, coloured by state, linked as the code has linked them."""
    c = lambda name: col(table, name)
    return [tree('sz-tree', slot_table, f"dataTable('sz_tone', arrayAt({c('tone')}, idx), 'c')", up=f"arrayAt({c('up')}, idx)", count=c('seen')),
            {'id': 'sz-now', 'type': 'expression_label', 'position': [1.8, 5.7, 0], 'textExpr': text(c)}]


def calls(table, y=-3.2, size=1.75):
    c = lambda name: col(table, name)
    return {'id': 'sz-calls', 'type': 'stack', 'arrayLayout': 'horizontal', 'label': 'calls', 'itemType': 'text', 'origin': [-0.9, y, 0], 'cellSize': size,
            'showTop': False, 'containerColor': PINK, 'fontSize': 14, 'axisLabels': 'plane', 'color': PINK,
            'lengthExpr': f"arrayCount({c('callText')})", 'valueExpr': f"arrayAt({c('callText')}, idx)"}


def reading(table):
    """The colour of a token being read: just taken, used, or still to come."""
    at = col(table, 'at')
    return f"idx == {at} - 1 ? '{GOLD}' : (idx < {at} ? '{TEAL}' : '{SOFT}')"


def write_elements():
    c = lambda name: col(WRITE, name)
    return [*played(WRITE, 'sz_pre', lambda c: f"concat('tokens written: ', string({c('at')}))"),
            row('sz-out', 'out', c('at'), f"arrayAt({c('out')}, idx)", -1.5, len(PRE), codeSymbol='out', colorExpr=f"idx == {c('at')} - 1 ? '{GOLD}' : '{TEAL}'"),
            calls(WRITE), legend('sz_key_write')]


def read_elements():
    c = lambda name: col(READ, name)
    return [*played(READ, 'sz_pre', lambda c: f"concat('tokens read: ', string({c('at')}), ' of {len(PRE)}')"),
            row('sz-tokens', 'tokens', str(len(PRE)), f"arrayAt({c('tokens')}, idx)", -1.5, len(PRE), codeSymbol='tokens', colorExpr=reading(READ)),
            calls(READ), legend('sz_key_read')]


def level_elements():
    c = lambda name: col(LEVELS, name)
    return [*played(LEVELS, 'sz_lvl', lambda c: f"arrayCount({c('tokens')}) > 0 ? 'reading' : 'writing'"),
            row('sz-row', 'tokens', f"arrayCount({c('row')})", f"arrayAt({c('row')}, idx)", -1.5, len(LEVEL), codeSymbol='tokens', colorExpr=reading(LEVELS)),
            row('sz-queue', 'queue', f"arrayCount({c('queue')})", f"arrayAt({c('queue')}, idx)", -3.2, 5, size=1.2, codeSymbol='queue', color=PINK),
            legend('sz_key_level')]


def bst_elements():
    c = lambda name: col(BST, name)
    return [*played(BST, 'sz_vals', lambda c: f"equalText({c('highText')}, '') ? '' : concat('high: ', {c('highText')})"),
            row('sz-values', 'values', str(len(VALUES)), "dataTable('sz_vals', idx, 't')", -1.5, len(VALUES), size=1.1, codeSymbol='values',
                colorExpr=f"idx == {c('over')} ? '{RED}' : (idx == {c('cur')} ? '{GOLD}' : (idx < {c('at')} ? '{TEAL}' : '{SOFT}'))"),
            calls(BST, size=1.5), legend('sz_key_bst')]


def nary_elements():
    c = lambda name: col(NARY_RUN, name)
    return [*played(NARY_RUN, 'sz_nodes', lambda c: f"arrayCount({c('tokens')}) > 0 ? 'reading' : 'writing'"),
            row('sz-row', 'value, count, value, count, ...', f"arrayCount({c('row')})", f"arrayAt({c('row')}, idx)", -1.5, 12, size=0.8, codeSymbol='tokens',
                colorExpr=f"idx < {c('at')} and idx >= {c('at')} - 2 ? '{GOLD}' : (idx < {c('at')} ? '{TEAL}' : '{SOFT}')"),
            calls(NARY_RUN), legend('sz_key_nary')]


# ── The Code panel: sections, hovers, illustrations ──
def node_section(id, s, first='class TreeNode', last='self.val, self.left'):
    return {'id': id, 'title': 'The node', 'from': line_of(s, first), 'to': line_of(s, last), 'hint': 'As LeetCode gives it.'}


def sections():
    s = SOURCE
    return [
        node_section('sz-node', s),
        {'id': 'sz-write', 'title': 'Write: node, left, right', 'from': line_of(s, 'class Codec'), 'to': line_of(s, "return ','.join(out)"),
         'hint': 'Preorder, with # for a missing child, so every node is followed by exactly two subtrees.',
         'prompt': 'Explain why writing # for a missing child makes the string readable: what would the reader not know without it?'},
        {'id': 'sz-read', 'title': 'Read in the same order', 'from': line_of(s, 'def deserialize'), 'to': line_of(s, 'return read()', 'return node'),
         'hint': 'One token makes a node or None; then the left side, then the right. No positions are passed around.',
         'prompt': 'Explain how read knows where the left subtree ends, though nobody tells it how long that is.'},
    ]


def annotations():
    s = SOURCE
    return [
        {'name': 'Codec', 'text': 'Writes a binary tree as a string and reads the same tree back. $O(n)$ time and space each way; the recursion is as deep as the tree.',
         'concepts': {'main': 'dsa.serialize-tree', 'related': ['dsa.preorder', 'dsa.recursion', 'dsa.null-marker']}, 'see': {'file': 'sz-level', 'label': 'without recursion'}},
        {'name': 'out', 'text': 'The tokens so far, joined once at the end. Adding to a string each time would copy it again and again.'},
        {'name': 'write', 'text': 'Writes the subtree at `node`: itself, its left side, its right side.', 'concepts': {'main': 'dsa.preorder', 'related': ['dsa.recursion']}},
        {'name': 'tokens', 'text': 'An iterator: each `next` hands over one token and moves on, so every call shares one place in the string.'},
        {'name': 'read', 'text': 'Reads one whole subtree, whatever its size, and leaves `tokens` just after it.', 'concepts': {'main': 'dsa.recursion', 'related': ['dsa.preorder']}},
        {'line': line_of(s, "out.append('#')"), 'text': 'The marker. $n$ nodes have $n + 1$ missing children, so the string has $2n + 1$ tokens.', 'concepts': {'main': 'dsa.null-marker'}},
        {'line': line_of(s, "return ','.join(out)"), 'text': 'A separator is needed: without it, `1,2` and `12` look the same. It also leaves room for `-5`.'},
        {'line': line_of(s, 'node.left = read()'), 'text': 'Must come before the right side: the left subtree was written first, so its tokens are next.'},
    ]


def token_items(data, tone):
    return [{'id': f't{i}', 'value': t, **({'tone': tone(i, t)} if tone(i, t) else {})} for i, t in enumerate(data.split(','))]


def drawn(t, nulls=True, tones=()):
    """A (value, left, right) tree as a diagram's root; a missing child is a # when nulls."""
    if t is None:
        return {'value': '#', 'tone': 'muted'}
    node = {'value': t[0], **({'tone': dict(tones)[t[0]]} if t[0] in dict(tones) else {})}
    below = [drawn(c, nulls, tones) for c in t[1:]] if nulls else [drawn(c, nulls, tones) for c in t[1:] if c]
    return node | ({'children': below} if below else {})


def structure():
    return {
        'title': 'Codec: preorder with # for every missing child', 'layout': 'column', 'gap': 'lg', 'align': 'center',
        'items': [
            {'kind': 'tree', 'id': 'tree', 'label': 'the tree', 'root': drawn(TREE, tones=((3, 'good'), (10, 'accent')))},
            {'kind': 'array', 'id': 'data', 'label': 'the string, split at its commas', 'items': token_items(DATA, lambda i, t: 'good' if 1 <= i <= 3 else 'accent' if i >= 4 else None)},
        ],
        'ranges': [{'id': 'left', 'from': 'data.t1', 'to': 'data.t3', 'label': 'left side of 8', 'side': 'bottom', 'tone': 'good'},
                   {'id': 'right', 'from': 'data.t4', 'to': 'data.t10', 'label': 'right side of 8', 'side': 'bottom', 'tone': 'accent'}],
        'caption': 'Every node is followed by two whole subtrees, so the reader always knows what comes next.',
    }


def structure_read():
    """Read it back, just before 12 is read: two calls wait, each with its left side done, and the token goes to the
    innermost. The step's own illustration; the file's is the whole string beside the whole tree."""
    call = lambda v, left, right, tone: {'kind': 'box', 'id': f'n{v}', 'title': f'read() of node {v}', 'dir': 'column',
                                         'fields': [{'name': 'left', 'value': left, 'tone': 'good'}, {'name': 'right', 'value': right, 'tone': tone}]}
    return {
        'title': 'Reading back: whose child is the next token?', 'layout': 'column', 'gap': 'lg', 'align': 'center',
        'items': [
            {'kind': 'group', 'id': 'calls', 'title': 'calls still waiting', 'frame': True, 'layout': 'row', 'gap': 'lg', 'align': 'center', 'items': [
                call(8, '3, finished', 'waiting for 10', 'warn'), call(10, '9, finished', '= read()', 'accent')]},
            {'kind': 'array', 'id': 'tokens', 'label': 'tokens', 'items': token_items(DATA, lambda i, t: 'accent' if i == 8 else 'good' if i in (1, 2, 3, 5, 6, 7) else 'muted' if i > 8 else None)},
        ],
        'ranges': [{'id': 'left8', 'from': 'tokens.t1', 'to': 'tokens.t3', 'label': 'left of 8', 'side': 'bottom', 'tone': 'good'},
                   {'id': 'left10', 'from': 'tokens.t5', 'to': 'tokens.t7', 'label': 'left of 10', 'side': 'bottom', 'tone': 'good'}],
        'links': [{'id': 'goes', 'from': 'tokens.t8', 'to': 'n10.right', 'label': 'next(tokens)', 'tone': 'accent'},
                  {'id': 'waits', 'from': 'n8.right', 'to': 'n10', 'line': 'dashed', 'tone': 'warn'}],
        'caption': 'A call returns once its whole subtree is read, so the next token always belongs to the innermost call still waiting: 12 goes to the right of 10.',
    }


def recipe_codec():
    return recipe('Serialize and deserialize a binary tree', [
        {'title': 'Write a node', 'text': 'its value, then its left side, then its right side'},
        {'title': 'Missing child', 'text': "write '#'", 'tone': 'accent'},
        {'title': 'Read a token', 'text': "'#' → None · else make the node"},
        {'title': 'Fill it in the same order', 'text': 'left = read() · right = read()', 'tone': 'good'},
    ], 'The reader is the writer run backwards: same order, same recursion. O(n).')


def sections_brute():
    s = BRUTE_SOURCE
    return [
        node_section('sz-b-node', s),
        {'id': 'sz-b-write', 'title': 'Write two orders', 'from': line_of(s, 'class TwoOrderCodec'), 'to': line_of(s, "return ','.join(pre)"),
         'hint': 'Preorder and inorder of the same tree, side by side.'},
        {'id': 'sz-b-read', 'title': 'Split around the root', 'from': line_of(s, 'def deserialize'), 'to': line_of(s, 'return build(pre, ino)'),
         'hint': 'Preorder says which value is the root; inorder says what is on its left and on its right.',
         'prompt': 'Explain how the two lists together give the tree, what the search and the copies cost, and what goes wrong when a value appears twice.'},
    ]


def annotations_brute():
    s = BRUTE_SOURCE
    return [
        {'name': 'TwoOrderCodec', 'text': 'Right only when no value repeats, which LeetCode 297 does not promise. $O(n^2)$ on a tree that leans one way.',
         'concepts': {'main': 'dsa.serialize-tree', 'related': ['dsa.preorder', 'dsa.inorder']}, 'see': {'file': 'sz', 'label': 'one list with markers'}},
        {'name': 'pre', 'text': 'The values in preorder: the root is always first.', 'concepts': {'main': 'dsa.preorder'}},
        {'name': 'ino', 'text': 'The values in inorder: everything left of the root comes before it.', 'concepts': {'main': 'dsa.inorder'}},
        {'line': line_of(s, 'k = ino.index'), 'text': 'The size of the left side, found by searching. With a repeated value it can find the wrong one.', 'concepts': {'main': 'cs.time-complexity'}},
        {'line': line_of(s, 'node.left = build'), 'endLine': line_of(s, 'node.right = build'), 'text': 'Every level copies its parts of both lists.'},
    ]


def structure_brute():
    return {
        'title': 'TwoOrderCodec: preorder names the root, inorder splits around it', 'layout': 'column', 'gap': 'lg', 'align': 'center',
        'items': [
            {'kind': 'array', 'id': 'pre', 'label': 'pre', 'items': [{'id': f'p{v}', 'value': v, **({'tone': 'accent'} if v == 8 else {})} for v in (8, 3, 10, 9, 12)]},
            {'kind': 'array', 'id': 'ino', 'label': 'ino', 'items': [{'id': f'i{v}', 'value': v, **({'tone': 'accent'} if v == 8 else {})} for v in (3, 8, 9, 10, 12)]},
        ],
        'links': [{'from': 'pre.p8', 'to': 'ino.i8', 'label': 'search: O(n)', 'tone': 'accent'}],
        'ranges': [{'id': 'right', 'from': 'ino.i9', 'to': 'ino.i12', 'label': 'right side', 'side': 'bottom'},
                   {'id': 'left', 'from': 'ino.i3', 'to': 'ino.i3', 'label': 'left', 'side': 'bottom'}],
        'caption': 'Two lists rebuild the tree, but only while every value is different.',
    }


def recipe_brute():
    return recipe('A tree from two orders', [
        {'title': 'Write preorder and inorder', 'text': 'two lists of n values'},
        {'title': 'The root is pre[0]', 'text': 'find it in inorder: O(n)', 'tone': 'bad'},
        {'title': 'Split both lists there', 'text': 'left part, right part, and recurse'},
        {'title': 'Repeated values?', 'text': 'the search may find the wrong one', 'tone': 'bad'},
    ], 'It works while values differ. What is one list missing that the other supplies?')


def sections_level():
    s = LEVEL_SOURCE
    return [
        node_section('sz-l-node', s),
        {'id': 'sz-l-write', 'title': 'Write level by level', 'from': line_of(s, 'class LevelCodec'), 'to': line_of(s, "return ','.join(out)"),
         'hint': 'A queue of what is still to be written, missing children included.'},
        {'id': 'sz-l-read', 'title': 'Hand out children two by two', 'from': line_of(s, 'def deserialize'), 'to': line_of(s, 'return root'),
         'hint': 'Nodes leave the queue in the order they were written, and each takes the next two tokens.',
         'prompt': 'Explain why the next two tokens are always the children of the node at the front of the queue.'},
    ]


def annotations_level():
    s = LEVEL_SOURCE
    return [
        {'name': 'LevelCodec', 'text': 'The same markers, level by level, with a queue instead of recursion: $O(n)$, and no depth limit.',
         'concepts': {'main': 'dsa.serialize-tree', 'related': ['dsa.bfs', 'dsa.queue', 'dsa.null-marker']}, 'see': {'file': 'sz', 'label': 'with recursion'}},
        {'name': 'queue', 'text': 'Writing: what is still to be written. Reading: the nodes still waiting for their children.', 'concepts': {'main': 'dsa.queue', 'related': ['dsa.bfs']}},
        {'name': 'make', 'text': 'One token: a node, or `None` for `#`.', 'concepts': {'main': 'dsa.null-marker'}},
        {'line': line_of(s, "out.append('#')"), 'text': 'LeetCode prints its trees in this order, but drops the `#` at the end of the string.'},
        {'line': line_of(s, 'if child:'), 'text': 'A missing child has no children in the string, so it must not join the queue.'},
    ]


def structure_level():
    return {
        'title': 'LevelCodec: each node takes the next two tokens', 'layout': 'column', 'gap': 'lg', 'align': 'center',
        'items': [
            {'kind': 'array', 'id': 'data', 'label': 'tokens', 'items': token_items(LEVEL_DATA, lambda i, t: 'accent' if i in (5, 6) else 'good' if i < 5 else None)},
            {'kind': 'queue', 'id': 'queue', 'label': 'queue', 'items': [{'id': 'q10', 'value': 10, 'tone': 'accent'}]},
        ],
        'links': [{'from': 'queue.q10', 'to': 'data.t5', 'label': 'its children: 9 and 12', 'tone': 'accent'}],
        'caption': 'Nodes leave the queue in the order they were written, so their children arrive in that order too.',
    }


def recipe_level():
    return recipe('A tree as a string, level by level', [
        {'title': 'Write from a queue', 'text': "take one · write it, or '#' · queue both its children"},
        {'title': 'Read the root', 'text': 'first token; queue it'},
        {'title': 'Take a node from the queue', 'text': 'the next two tokens are its children', 'tone': 'accent'},
        {'title': 'Queue the real ones', 'text': 'until the queue is empty: O(n), no recursion', 'tone': 'good'},
    ], 'First written, first to receive its children.')


def sections_bst():
    s = BST_SOURCE
    return [
        node_section('sz-s-node', s),
        {'id': 'sz-s-write', 'title': 'Write preorder, no markers', 'from': line_of(s, 'class BSTCodec'), 'to': line_of(s, "return ','.join(out)"),
         'hint': 'Only the values.'},
        {'id': 'sz-s-read', 'title': 'Read up to a limit', 'from': line_of(s, 'def deserialize'), 'to': line_of(s, "return read(float('inf'))"),
         'hint': 'A subtree takes values while they are not over its limit; the first one that is belongs to a node further up.',
         'prompt': 'Explain why the left side is read with high = node.val and the right side with the same high as the node itself.'},
    ]


def annotations_bst():
    s = BST_SOURCE
    return [
        {'name': 'BSTCodec', 'text': 'LeetCode 449. Works only on a binary search tree with distinct values: $n$ tokens, $O(n)$ time.',
         'concepts': {'main': 'dsa.serialize-tree', 'related': ['dsa.binary-search-tree', 'dsa.preorder']}, 'see': {'file': 'sz', 'label': 'any binary tree'}},
        {'name': 'values', 'text': 'The values not yet used. `values[0]` can be looked at without taking it, which an iterator does not allow.', 'concepts': {'main': 'dsa.deque'}},
        {'name': 'high', 'text': 'The largest value this subtree may hold.', 'concepts': {'main': 'dsa.binary-search-tree'}},
        {'line': line_of(s, 'node.left = read(node.val)'), 'text': 'Everything on the left is smaller than the node.'},
        {'line': line_of(s, 'node.right = read(high)'), 'text': 'No lower limit is needed: the left side has already taken every smaller value.'},
        {'line': line_of(s, 'values = deque'), 'text': '`if v` handles the empty tree: an empty string splits into one empty piece.'},
    ]


def structure_bst():
    return {
        'title': 'BSTCodec: the values say where a side ends', 'layout': 'column', 'gap': 'lg', 'align': 'center',
        'items': [
            {'kind': 'array', 'id': 'data', 'label': 'values', 'items': token_items(BST_DATA, lambda i, t: 'accent' if i == 0 else 'good' if i == 1 else None)},
            {'kind': 'tree', 'id': 'tree', 'label': 'the tree', 'binary': True, 'root': {'value': 8, 'tone': 'accent', 'left': {'value': 3, 'tone': 'good'}, 'right': {'value': 10, 'left': {'value': 9}, 'right': {'value': 12}}}},
        ],
        'ranges': [{'id': 'left', 'from': 'data.t1', 'to': 'data.t1', 'label': 'below 8', 'side': 'bottom', 'tone': 'good'},
                   {'id': 'right', 'from': 'data.t2', 'to': 'data.t4', 'label': 'over 8: right side', 'side': 'bottom'}],
        'caption': '10 is over 8, so the left side of 8 ended at 3. No marker had to say so.',
    }


def recipe_bst():
    return recipe('A search tree needs no markers', [
        {'title': 'Write preorder', 'text': 'the values only'},
        {'title': 'read(high)', 'text': 'nothing left, or next value over high → None', 'tone': 'accent'},
        {'title': 'Take the value', 'text': 'left = read(its value) · right = read(high)'},
        {'title': 'n tokens', 'text': 'O(n): each value taken once', 'tone': 'good'},
    ], 'Smaller goes left: the order of the values replaces the markers.')


def sections_nary():
    s = NARY_SOURCE
    return [
        node_section('sz-n-node', s, 'class Node', 'self.val, self.children'),
        {'id': 'sz-n-write', 'title': 'Write a value and a count', 'from': line_of(s, 'class NaryCodec'), 'to': line_of(s, "return ','.join(out)"),
         'hint': 'The count goes before the children, so the reader has it in time.'},
        {'id': 'sz-n-read', 'title': 'Read that many children', 'from': line_of(s, 'def deserialize'), 'to': line_of(s, 'return read()', 'return node'),
         'hint': 'Two tokens, then one read per child.',
         'prompt': 'Explain why a # for each missing child does not work here, and compare the count with an end marker after the last child.'},
    ]


def annotations_nary():
    s = NARY_SOURCE
    return [
        {'name': 'NaryCodec', 'text': 'LeetCode 428. Each node writes its value and its number of children: $2n$ tokens, $O(n)$ each way.',
         'concepts': {'main': 'dsa.n-ary-tree', 'related': ['dsa.serialize-tree', 'dsa.preorder', 'dsa.recursion']}, 'see': {'file': 'sz', 'label': 'two children at most'}},
        {'name': 'count', 'text': 'How many children follow. It does for any number what `#` does for two.', 'concepts': {'main': 'dsa.n-ary-tree'}},
        {'name': 'tokens', 'text': 'One iterator shared by every call, as in the binary version.'},
        {'line': line_of(s, 'if root:'), 'text': 'An empty tree has no node to write a count for: it is the empty string.'},
        {'line': line_of(s, 'for _ in range(count)'), 'text': 'The other way is an end marker: write `)` after a node\'s last child, and read children until it comes.'},
    ]


def structure_nary():
    return {
        'title': 'NaryCodec: value, count, then the children', 'layout': 'column', 'gap': 'lg', 'align': 'center',
        'items': [
            {'kind': 'tree', 'id': 'tree', 'label': 'the tree', 'root': {'value': 10, 'tone': 'accent', 'children': [
                {'value': 30, 'children': [{'value': 50}, {'value': 60}]}, {'value': 20}, {'value': 40}]}},
            {'kind': 'array', 'id': 'data', 'label': 'tokens', 'items': token_items(NARY_DATA, lambda i, t: 'accent' if i < 2 else 'muted' if i % 2 else None)},
        ],
        'ranges': [{'id': 'c1', 'from': 'data.t2', 'to': 'data.t7', 'label': 'child 1', 'side': 'bottom'}, {'id': 'c2', 'from': 'data.t8', 'to': 'data.t9', 'label': 'child 2', 'side': 'bottom'},
                   {'id': 'c3', 'from': 'data.t10', 'to': 'data.t11', 'label': 'child 3', 'side': 'bottom'}],
        'caption': '10 says 3, so exactly three subtrees follow it.',
    }


def recipe_nary():
    return recipe('Any number of children: write the count', [
        {'title': 'Write a node', 'text': 'value · number of children · each child'},
        {'title': 'Read a node', 'text': 'value and count: two tokens', 'tone': 'accent'},
        {'title': 'Read count children', 'text': 'one call each, in order'},
        {'title': 'Return it', 'text': '2n tokens · O(n)', 'tone': 'good'},
    ], 'The reader must know when the children stop: tell it before they start.')


def steps(card_ids, keep):
    """The scene's steps: (codeFiles, data, steps). keep: elements every step shows."""
    writes, reads, levels, bst, nary = write_trace(), read_trace(), level_trace(), bst_trace(), nary_trace()
    clear = [{'id': '*'}, {'type': 'slider'}]
    slider = lambda trace: [{'id': 'frame', 'label': 'Execution state', 'min': 0, 'max': len(trace) - 1, 'step': 1, 'default': 0, 'reset': True}]
    data = {**TABLES, WRITE: writes, READ: reads, LEVELS: levels, BST: bst, NARY_RUN: nary, 'sz_tone': [{'c': c} for c in TONES],
            **{k: [{'text': t, 'color': h} for t, h in v] for k, v in LEGENDS.items()}}
    at = lambda trace, step, name: [{'line': f['line'], 'scene': SCENE, 'step': step, 'snapshot': k, 'label': f"{name} · {f['message']}"} for k, f in enumerate(trace)]
    file = lambda id, name, source, secs, notes, struct, rec, **rest: {
        'id': id, 'path': f'interview/{name}.py', 'language': 'python', 'source': source, 'sections': cover(source, secs),
        'annotations': hoverable(source, notes), 'structure': struct, 'recipe': rec, **rest}
    files = [
        file('sz', 'tree_codec', SOURCE, sections(), annotations(), structure(), recipe_codec(),
             locations=at(writes, 'optimal', 'Write') + at(reads, 'read-back', 'Read')),
        file('sz-two', 'tree_codec_two_orders', BRUTE_SOURCE, sections_brute(), annotations_brute(), structure_brute(), recipe_brute()),
        file('sz-level', 'tree_codec_levels', LEVEL_SOURCE, sections_level(), annotations_level(), structure_level(), recipe_level(), locations=at(levels, 'level-order', 'Level order')),
        file('sz-bst', 'bst_codec', BST_SOURCE, sections_bst(), annotations_bst(), structure_bst(), recipe_bst(), locations=at(bst, 'bst', 'Search tree')),
        file('sz-nary', 'nary_codec', NARY_SOURCE, sections_nary(), annotations_nary(), structure_nary(), recipe_nary(), locations=at(nary, 'n-ary', 'N-ary')),
    ]
    side = lambda prefix, items, y, gap=0.8: [note(f'{prefix}-{i}', t, [1.8, round(y - gap * i, 3), 0], c, 12) for i, (t, c) in enumerate(items)]
    follow = lambda trace_table, file_id, entry=None: {'file': file_id, 'lineExpr': col(trace_table, 'line'),
                                                       **({'callsExpr': col(trace_table, 'calls'), 'callEntryLine': entry} if entry else {})}
    small = dict(width=0.56, height=0.48)
    # The first difference, a missing child, a value: in a tree's nodes, and in a row's cells.
    parted = lambda table, now, gap, value: f"idx == {SPLIT} ? '{now}' : (equalText(dataTable('{table}', idx, 't'), '#') ? '{gap}' : '{value}')"
    in_tree, in_row = (lambda table: parted(table, NODE_NOW, GAP, NODE)), (lambda table: parted(table, GOLD, SOFT, BLUE))
    steps = [
        {'id': 'problem', 'title': 'The problem',
         'description': 'Turn a binary tree into a string, and turn that string back into the same tree: same values, same shape (LC 297). You choose the format.',
         'prompt': 'Teach LeetCode 297 from this tree. Ask the learner why a tree in memory cannot simply be saved (its links are addresses that mean nothing elsewhere). Ask what must survive the trip: the values and the shape. Have them propose a format before you show one, and ask what could be ambiguous in it: repeated values, negative or long numbers, an empty tree.',
         'remove': clear, 'add': [*keep, tree('sz-tree', 'sz_vals', f"'{NODE}'"),
                                  *side('sz-q', [('serialize(root) → a string', TEXT), ('deserialize(string) → the same tree', TEXT),
                                                 ('values may repeat, and may be negative', TEXT), ('What would you write?', GOLD)], -0.9)]},
        {'id': 'brute-force', 'title': 'Brute force first',
         'description': 'Write the values in preorder: node, left, right. These two different trees both give 8, 3, 10, 9, 12, so the string cannot be undone. Writing inorder as well tells them apart, but only while no value repeats, and rebuilding searches for each root: O(n²) at worst.',
         'prompt': 'Have the learner read both trees in preorder and find the same list. Ask what the list lost (where each side ends). Then offer inorder as a second list and let them find the root of each side. Ask for two trees that defeat even the two lists: two nodes, both 1, the child on the left or on the right.',
         'codeRef': {'file': 'sz-two', 'line': line_of(BRUTE_SOURCE, 'k = ino.index')},
         'remove': clear, 'add': [*keep, tree('sz-tree-a', 'sz_av', f"'{NODE}'", **small), tree('sz-tree-b', 'sz_bv', f"'{NODE}'", **small),
                                  row('sz-same', 'preorder of both', str(len(VALUES)), "dataTable('sz_vals', idx, 't')", -1.0, 5, size=1.0, color=GOLD),
                                  *side('sz-b', [('inorder of the left tree: 3 8 9 10 12', TEXT), ('inorder of the right tree: 9 10 12 3 8', TEXT),
                                                 ('two lists are enough only if no value repeats', RED), ('What did the one list leave out?', GOLD)], -2.0, 0.72)]},
        {'id': 'insight', 'title': 'The insight',
         'description': 'Write down what is missing too. Put # wherever a node has no child, and the two strings part at once: after 3, one has # and the other 10. Now every node is followed by exactly two subtrees, so the reader always knows what comes next.',
         'prompt': 'Ask the learner to write both trees in preorder with # for a missing child, and to find the first place the strings differ (the gold cells). Ask why this can never be ambiguous: each value promises two subtrees, each # promises none. Then ask how many # a tree of n nodes has (n + 1) and so how long the string is.',
         'codeRef': {'file': 'sz', 'line': line_of(SOURCE, "out.append('#')")},
         'remove': clear, 'add': [*keep, tree('sz-tree-a', 'sz_a', in_tree('sz_a'), **small), tree('sz-tree-b', 'sz_b', in_tree('sz_b'), **small),
                                  row('sz-row-a', 'left tree', str(len(A)), "dataTable('sz_a', idx, 't')", -1.3, len(A), size=0.8, colorExpr=in_row('sz_a')),
                                  row('sz-row-b', 'right tree', str(len(B)), "dataTable('sz_b', idx, 't')", -2.9, len(B), size=0.8, colorExpr=in_row('sz_b')),
                                  *side('sz-i', [('gold: the first place they differ', GOLD), ('n nodes, n + 1 markers: 2n + 1 tokens', TEXT)], -3.9, 0.7)]},
        {'id': 'optimal', 'title': 'The optimal solution',
         'description': 'Write the tree in preorder, with # for every missing child. O(n) time and space.',
         'descriptionExpr': col(WRITE, 'message'),
         'prompt': 'Step through. Before each frame, ask which token is written next. At the first #, ask why nothing more is called below it. While 12 is written, ask which calls are still waiting and what each still has to do. At the end, count values against markers.',
         'sliders': slider(writes), 'codeRef': follow(WRITE, 'sz', line_of(SOURCE, 'def write')),
         'remove': clear, 'add': [*keep, *write_elements()]},
        {'id': 'read-back', 'title': 'Read it back',
         'description': 'Read the tokens in the same order with the same recursion: # is None, a value is a node whose left side comes next, then its right. Each token is read once: O(n).',
         'descriptionExpr': col(READ, 'message'),
         'prompt': 'Step through. Before each token, ask where the node will hang. After the second #, ask how the code knows that 10 goes under 8 and not under 3 (the call for 3 has returned; the one for 8 is waiting). Ask what happens if the right side is read first. Ask why the tokens are an iterator, and what an index would need instead.',
         'sliders': slider(reads), 'structure': structure_read(), 'codeRef': follow(READ, 'sz', line_of(SOURCE, 'def read')),
         'remove': clear, 'add': [*keep, *read_elements()]},
        {'id': 'level-order', 'title': 'Follow-up: level order',
         'description': 'The same markers, level by level, with a queue. Reading, the node at the front takes the next two tokens as its children. No recursion, so a very deep tree cannot overflow the call stack.',
         'descriptionExpr': col(LEVELS, 'message'),
         'prompt': 'Step through. Ask why the recursive version fails on a chain of 10,000 nodes in Python (about 1,000 calls allowed). While writing, ask what joins the queue. While reading, ask before each step whose children the next two tokens are. Ask why a # must not join the queue here though it did while writing.',
         'sliders': slider(levels), 'codeRef': follow(LEVELS, 'sz-level'),
         'remove': clear, 'add': [*keep, *level_elements()]},
        {'id': 'bst', 'title': 'Follow-up: a search tree needs no markers',
         'description': 'In a binary search tree (LC 449) the values say where each side ends: the left side of 8 stops at the first value over 8. Read with an upper limit, and preorder alone is enough.',
         'descriptionExpr': col(BST, 'message'),
         'prompt': 'Step through. Before each value, ask whose child it is, using only its size. At 10, ask why both open calls under 8 refuse it. Ask why the right side keeps its parent\'s limit, and why no lower limit is needed. Then ask why preorder alone failed earlier and works now (the other tree is not a search tree).',
         'sliders': slider(bst), 'codeRef': follow(BST, 'sz-bst', line_of(BST_SOURCE, 'def read')),
         'remove': clear, 'add': [*keep, *bst_elements()]},
        {'id': 'n-ary', 'title': 'Follow-up: an N-ary tree',
         'description': 'A node with any number of children (LC 428). Write each value followed by its number of children; the reader then reads that many subtrees. An end marker after the last child works as well.',
         'descriptionExpr': col(NARY_RUN, 'message'),
         'prompt': 'Step through. First ask why # for a missing child no longer works (how many would be missing?). While writing, ask for each count. While reading, ask how the call for 30 knows that 20 is not its child. Finish by asking for the version with an end marker, and compare the two.',
         'sliders': slider(nary), 'codeRef': follow(NARY_RUN, 'sz-nary', line_of(NARY_SOURCE, 'def read')),
         'remove': clear, 'add': [*keep, *nary_elements()]},
        {'id': 'practice', 'title': 'Practice next',
         'description': 'LeetCode 297 from memory, then 449 (a search tree), 428 (N-ary), 652 Find Duplicate Subtrees (a subtree\'s string is its name), and 105 Construct Binary Tree from Preorder and Inorder (the two lists, done in O(n)).',
         'prompt': 'Suggest 297 from memory, then 449 and 428, then 652 and 105. For each, ask what tells the reader where a subtree ends: a marker, the values, a count, or a second list.',
         'remove': clear, 'add': [*keep, *side('sz-pr', [
             ('297 Binary tree: this one, from memory', GOLD), ('449 Search tree: the values replace the markers', GOLD),
             ('428 N-ary tree: write the count', TEXT), ('652 Duplicate subtrees: a string names a subtree', TEXT),
             ('105 From preorder and inorder: two lists, O(n)', TEAL)], 3.6, 0.9)]},
    ]
    return files, data, steps
