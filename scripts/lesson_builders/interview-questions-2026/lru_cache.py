"""LRU Cache (question 1): the steps of its scene, the code they run, and the recorded runs behind them.

The run is LeetCode 146's example with distinct values (capacity 2): put(1,10) put(2,20) get(1) put(3,30) get(2)
put(4,40) get(1) get(3) get(4). Two versions play it:

- brute force: a dict of values and a Python list of keys in recency order; every touch scans the list (O(n)).
- optimal: a dict from key to node and a doubly linked list with head and tail sentinels; every touch rewires four
  pointers (O(1)). The run is simulated with real Node objects, so a frame draws exactly the pointers the code has
  set: a node just unlinked still points at its old neighbours, and half-done relinks show as they are.

Each frame records the line it ran (found by its text, never a number) and what the scene draws.

The thread-safe follow-up plays the threads lesson's run of a locked LRU cache (test-threads, lru-safe): two threads,
one lock over the map and the list, exported by that lesson's builder so the two lessons show the same run.
"""
import copy
import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]

CAPACITY = 2
OPS = [('put', 1, 10), ('put', 2, 20), ('get', 1, None), ('put', 3, 30), ('get', 2, None),
       ('put', 4, 40), ('get', 1, None), ('get', 3, None), ('get', 4, None)]
EXPECTED = ['null', 'null', '10', 'null', '-1', 'null', '-1', '30', '40']

GOLD, PINK, TEAL, GREY, BLUE, VIOLET = '#f1c65b', '#e67db0', '#58c9a3', '#56677c', '#9dbde3', '#ba8bea'
DONE = '#3a4757'

OPTIMAL_SOURCE = """class Node:
    def __init__(self, key=0, val=0):
        self.key, self.val = key, val
        self.prev = self.next = None


class LRUCache:
    def __init__(self, capacity):
        self.capacity = capacity
        self.map = {}                          # key -> node
        self.head, self.tail = Node(), Node()  # sentinels: no edge cases
        self.head.next, self.tail.prev = self.tail, self.head

    def _remove(self, node):
        node.prev.next, node.next.prev = node.next, node.prev

    def _add_front(self, node):
        node.prev, node.next = self.head, self.head.next
        self.head.next.prev = node
        self.head.next = node

    def get(self, key):
        if key not in self.map:
            return -1
        node = self.map[key]
        self._remove(node)
        self._add_front(node)
        return node.val

    def put(self, key, val):
        if key in self.map:
            self._remove(self.map[key])
        node = Node(key, val)
        self.map[key] = node
        self._add_front(node)
        if len(self.map) > self.capacity:
            lru = self.tail.prev
            self._remove(lru)
            del self.map[lru.key]
"""

BRUTE_SOURCE = """class LRUCache:
    def __init__(self, capacity):
        self.capacity = capacity
        self.vals = {}     # key -> value
        self.order = []    # keys, least recent first

    def _touch(self, key):
        if key in self.order:
            self.order.remove(key)   # O(n): scans for the key
        self.order.append(key)

    def get(self, key):
        if key not in self.vals:
            return -1
        self._touch(key)
        return self.vals[key]

    def put(self, key, val):
        self.vals[key] = val
        self._touch(key)
        if len(self.vals) > self.capacity:
            lru = self.order.pop(0)  # O(n): shifts every key left
            del self.vals[lru]
"""

LOCKED_SOURCE = """import threading


class ThreadSafeLRUCache(LRUCache):
    def __init__(self, capacity):
        super().__init__(capacity)
        self.lock = threading.Lock()

    def get(self, key):
        with self.lock:              # get moves the node: a read is a write here
            return super().get(key)

    def put(self, key, val):
        with self.lock:
            super().put(key, val)
"""


def line_of(source, text, after=None):
    lines = source.split('\n')
    start = next(i for i, l in enumerate(lines) if after in l) if after else 0
    return next(i + 1 for i, l in enumerate(lines) if i >= start and text in l)


def keys(n):
    return f'{n} key' + ('' if n == 1 else 's')


def call(op):
    name, key, val = op
    return f'put({key}, {val})' if name == 'put' else f'get({key})'


# ── Optimal: real nodes, drawn as the pointers stand ──
class Node:
    serial = 0

    def __init__(self, key=None, val=None, name=None):
        self.key, self.val, self.prev, self.next = key, val, None, None
        Node.serial += 1
        self.id = name or f'k{key}#{Node.serial}'
        self.text = name or f'{key}:{val}'


LIST_Y, LOOSE_Y, X0, PITCH = 0.6, 2.35, -3.6, 2.7


def optimal_trace():
    Node.serial = 0
    head, tail = Node(name='head'), Node(name='tail')
    head.next, tail.prev = tail, head
    cache, results = {}, []
    trace = []
    L = lambda text, after=None: line_of(OPTIMAL_SOURCE, text, after)
    st = {'op': -1, 'node': None, 'lru': None, 'key': None, 'ret': ''}

    def emit(line, message):
        chain, n = [], head
        while n is not None and n not in chain:
            chain.append(n)
            n = n.next
        loose = [x for x in [st['node'], st['lru'], *cache.values()] if x is not None and x not in chain]
        loose = list(dict.fromkeys(loose))
        drawn = chain + loose
        index = {id(x): i for i, x in enumerate(drawn)}
        # A loose node sits above the list: where it will go (the front) unless it is the one being evicted.
        xs = [X0 + i * PITCH for i in range(len(chain))] + [(X0 + PITCH * (len(chain) - 1) if x is st['lru'] else X0 + PITCH) + 1.8 * k
                                                           for k, x in enumerate(loose)]
        ys = [LIST_Y] * len(chain) + [LOOSE_Y] * len(loose)
        keys = list(cache)

        def arc(i, j):
            # The centre of a shallow arc from node i to node j that bows to the left of travel: next arrows (going
            # right) bow up, prev arrows (going left) bow down, so the two between a pair never cover each other.
            if j < 0:
                return [0, 0, 0]
            dx, dy = xs[j] - xs[i], ys[j] - ys[i]
            length = (dx * dx + dy * dy) ** 0.5 or 1
            return [round((xs[i] + xs[j]) / 2 + dy / length * 0.9 * length, 3), round((ys[i] + ys[j]) / 2 - dx / length * 0.9 * length, 3), 0]
        nxt = [index.get(id(x.next), -1) if x.next else -1 for x in drawn]
        prv = [index.get(id(x.prev), -1) if x.prev else -1 for x in drawn]
        trace.append({
            'line': line, 'message': message, 'op': st['op'], 'results': results + [''] * (len(OPS) - len(results)),
            'n': len(drawn), 'ids': [x.id for x in drawn], 'texts': [x.text for x in drawn], 'xs': xs, 'ys': ys,
            'nxt': nxt, 'prv': prv, 'nxtCx': [arc(i, j)[0] for i, j in enumerate(nxt)], 'nxtCy': [arc(i, j)[1] for i, j in enumerate(nxt)],
            'prvCx': [arc(i, j)[0] for i, j in enumerate(prv)], 'prvCy': [arc(i, j)[1] for i, j in enumerate(prv)],
            'node': index.get(id(st['node']), -1) if st['node'] else -1, 'lru': index.get(id(st['lru']), -1) if st['lru'] else -1,
            'keys': keys, 'refs': [cache[k].text for k in keys], 'targets': [index[id(cache[k])] for k in keys],
            'look': keys.index(st['key']) if st['key'] in cache else -1,
            'size': len(cache), 'ret': st['ret'],
            # What the code's conditions read, so the Code panel can mark `key in self.map` and the capacity check.
            'key': OPS[st['op']][1] if 0 <= st['op'] < len(OPS) else None, 'self': {'map': keys, 'capacity': CAPACITY},
        })

    def remove(node, why):
        node.prev.next, node.next.prev = node.next, node.prev
        emit(L('node.prev.next, node.next.prev'), f'_remove({node.text}): its neighbours now point past it. {why}')

    def add_front(node):
        old = head.next
        node.prev, node.next = head, old
        emit(L('node.prev, node.next = self.head'), f'_add_front({node.text}): it points back at head and on at {old.text}, the old first.')
        head.next.prev = node
        emit(L('self.head.next.prev = node'), f'{old.text} points back at it.')
        head.next = node
        emit(L('self.head.next = node', 'self.head.next.prev = node'), f'head points at it: {node.text} is now the most recent.')

    emit(L('self.head.next, self.tail.prev'), f'LRUCache({CAPACITY}): an empty map, and head and tail pointing at each other.')
    for k, op in enumerate(OPS):
        name, key, val = op
        st.update(op=k, node=None, lru=None, key=key, ret='')
        if name == 'get':
            emit(L('def get'), f'{call(op)}.')
            if key not in cache:
                emit(L('if key not in self.map'), f'{key} is not in the map.')
                st['ret'] = '-1'
                results.append('-1')
                emit(L('return -1'), f'{call(op)} returns -1: not cached.')
                continue
            emit(L('if key not in self.map'), f'{key} is in the map: no search.')
            st['node'] = cache[key]
            emit(L('node = self.map[key]'), f'The map hands over the node {cache[key].text} in O(1).')
            remove(st['node'], 'It is about to move to the front.')
            add_front(st['node'])
            st['ret'] = str(st['node'].val)
            results.append(str(st['node'].val))
            emit(L('return node.val'), f'{call(op)} returns {st["node"].val}.')
        else:
            emit(L('def put'), f'{call(op)}.')
            emit(L('if key in self.map'), f'{key} is new: nothing to replace.' if key not in cache else f'{key} is cached: replace its node.')
            if key in cache:
                remove(cache[key], 'Its node is replaced.')
            st['node'] = Node(key, val)
            emit(L('node = Node(key, val)'), f'A new node {key}:{val}.')
            cache[key] = st['node']
            emit(L('self.map[key] = node'), f'The map points {key} at it.')
            add_front(st['node'])
            over = len(cache) > CAPACITY
            emit(L('if len(self.map) > self.capacity'), f'{keys(len(cache))}, capacity {CAPACITY}: ' + ('one too many, evict.' if over else 'room left.'))
            if over:
                st['lru'] = tail.prev
                emit(L('lru = self.tail.prev'), f'The least recent node sits just before tail: {tail.prev.text}.')
                remove(st['lru'], 'It leaves the list.')
                del cache[st['lru'].key]
                st['key'] = None
                emit(L('del self.map[lru.key]'), f'Its key {st["lru"].key} leaves the map: evicted.')
            results.append('null')
            st['ret'] = 'null'
            emit(trace[-1]['line'], f'{call(op)} is done; put returns nothing (null).')
    st.update(op=len(OPS), node=None, lru=None, key=None, ret='')
    emit(trace[-1]['line'], 'Done: every call answered in O(1), and the map and list always agree.')
    assert results == EXPECTED, results
    return trace


# ── Brute force: a list of keys scanned on every touch ──
def brute_trace():
    trace, vals, order, results = [], {}, [], []
    L = lambda text: line_of(BRUTE_SOURCE, text)
    st = {'op': -1, 'scan': -1, 'checks': 0, 'ret': ''}

    def emit(line, message):
        trace.append({'line': line, 'message': message, 'op': st['op'], 'results': results + [''] * (len(OPS) - len(results)),
                      'order': list(order), 'scan': st['scan'], 'keys': list(vals), 'vals': list(vals.values()),
                      'checks': st['checks'], 'ret': st['ret'],
                      'key': OPS[st['op']][1] if 0 <= st['op'] < len(OPS) else None,
                      'self': {'vals': {str(k): v for k, v in vals.items()}, 'order': list(order), 'capacity': CAPACITY}})

    def touch(key):
        if key in order:
            for i, k in enumerate(order):
                st['scan'], st['checks'] = i, st['checks'] + 1
                emit(L('self.order.remove(key)'), f'remove scans: order[{i}] is {k}' + (', found it.' if k == key else ', not it, keep looking.'))
                if k == key:
                    break
            order.remove(key)
            st['scan'] = -1
            emit(L('self.order.remove(key)'), f'{key} is out of the list; every key after it shifted left.')
        order.append(key)
        emit(L('self.order.append(key)'), f'{key} goes to the end: the most recent.')

    emit(L('self.order = []'), f'LRUCache({CAPACITY}): an empty dict and an empty list.')
    for k, op in enumerate(OPS):
        name, key, val = op
        st.update(op=k, scan=-1, ret='')
        if name == 'get':
            emit(L('def get'), f'{call(op)}.')
            if key not in vals:
                st['ret'] = '-1'
                results.append('-1')
                emit(L('return -1'), f'{call(op)} returns -1.')
                continue
            touch(key)
            st['ret'] = str(vals[key])
            results.append(str(vals[key]))
            emit(L('return self.vals[key]'), f'{call(op)} returns {vals[key]}.')
        else:
            emit(L('def put'), f'{call(op)}.')
            vals[key] = val
            emit(L('self.vals[key] = val'), f'vals[{key}] = {val}.')
            touch(key)
            if len(vals) > CAPACITY:
                st['scan'] = 0
                emit(L('lru = self.order.pop(0)'), f'{keys(len(vals))}, capacity {CAPACITY}: pop(0) takes the least recent key, {order[0]}.')
                lru = order.pop(0)
                st['checks'] += len(order)
                st['scan'] = -1
                emit(L('lru = self.order.pop(0)'), f'{lru} is out; the {len(order)} keys after it each shifted left.')
                del vals[lru]
                emit(L('del self.vals[lru]'), f'{lru} is evicted.')
            results.append('null')
            st['ret'] = 'null'
            emit(trace[-1]['line'], f'{call(op)} is done; put returns nothing (null).')
    st.update(op=len(OPS), scan=-1, ret='')
    emit(trace[-1]['line'], f'Done: right answers, but each touch scanned the list ({st["checks"]} steps for 9 calls; it grows with capacity).')
    assert results == EXPECTED, results
    return trace


# ── Scene elements ──
col = lambda table, c: f"dataTable('{table}', frame, '{c}')"


OPS_X, OPS_W = '-3.5 + idx * 1.4', 1.32


def row_labels():
    """What the two rows are: the calls, and under each what it returns."""
    return [note('calls-label', 'calls', [-5.05, 4.75, 0], '#8aa0b8', 12), note('returns-label', 'returns', [-5.05, 4.0, 0], '#8aa0b8', 12)]


def ops_rows(table):
    """The calls in a row, the current one lit, and under each the answer once it is given."""
    return [
        {'id': 'ops', 'type': 'graph', 'label': 'calls', 'lengthExpr': str(len(OPS)), 'valueExpr': "arrayAt(dataTable('lru_input', 0, 'calls'), idx)",
         'positionExpr': [OPS_X, '4.75', '0'], 'nodeShape': 'rect', 'nodeWidth': OPS_W, 'nodeHeight': 0.55, 'nodeCornerRadius': 0.15,
         'valueLabel': 'inside', 'showIndices': False, 'axisLabels': 'plane',
         'colorExpr': f"idx == {col(table, 'op')} ? '{GOLD}' : (idx < {col(table, 'op')} ? '{DONE}' : '{GREY}')"},
        {'id': 'answers', 'type': 'graph', 'label': 'answers', 'lengthExpr': str(len(OPS)), 'valueExpr': f"arrayAt({col(table, 'results')}, idx)",
         'positionExpr': [OPS_X, '4.0', '0'], 'nodeShape': 'rect', 'nodeWidth': OPS_W, 'nodeHeight': 0.45, 'nodeCornerRadius': 0.15,
         'valueLabel': 'inside', 'showIndices': False, 'axisLabels': 'plane',
         'colorExpr': f"equalText(arrayAt({col(table, 'results')}, idx), '') ? '#1f262f' : (equalText(arrayAt({col(table, 'results')}, idx), '-1') ? '#7a3550' : '#2c5a4c')"},
        *row_labels(),
    ]


def optimal_elements(table='trace'):
    c = lambda name: col(table, name)
    at = lambda name: f"arrayAt({c(name)}, idx)"
    return [
        *ops_rows(table),
        # Its title over the head sentinel, left-aligned with it: above the middle it would meet the markers and the
        # nodes waiting to be linked in (LOOSE_Y).
        {'id': 'list', 'type': 'graph', 'label': 'recency list', 'labelSide': 'top', 'labelSize': 0.45, 'labelPosition': [X0 - 0.725 + 1.08, LIST_Y + 0.85, 0], 'lengthExpr': c('n'), 'valueExpr': at('texts'),
         'idExpr': at('ids'), 'animateMoves': True, 'animationMs': 500,
         'positionExpr': [at('xs'), at('ys'), '0'], 'nodeShape': 'rect', 'nodeWidth': 1.45, 'nodeHeight': 0.72, 'nodeCornerRadius': 0.18,
         'valueLabel': 'inside', 'showIndices': False, 'axisLabels': 'plane',
         'colorExpr': f"idx == {c('lru')} ? '{PINK}' : (idx == {c('node')} ? '{GOLD}' : (equalText(arrayAt({c('ids')}, idx), 'head') or equalText(arrayAt({c('ids')}, idx), 'tail') ? '{GREY}' : '{BLUE}'))",
         'connectTo': [
             {'indexExpr': at('nxt'), 'pinned': True, 'arrow': True, 'arcCenterExpr': [at('nxtCx'), at('nxtCy'), '0'], 'colorExpr': f"'{TEAL}'", 'labelExpr': "'next'"},
             {'indexExpr': at('prv'), 'pinned': True, 'arrow': True, 'arcCenterExpr': [at('prvCx'), at('prvCy'), '0'], 'colorExpr': f"'{VIOLET}'", 'labelExpr': "'prev'"},
         ],
         'markers': [
             {'type': 'step_marker', 'indexName': 'node', 'indexExpr': c('node'), 'visibleExpr': f"{c('node')} >= 0", 'color': GOLD, 'valueExpr': f"arrayAt({c('texts')}, {c('node')})"},
             {'type': 'step_marker', 'indexName': 'lru', 'indexExpr': c('lru'), 'visibleExpr': f"{c('lru')} >= 0", 'color': PINK, 'valueExpr': f"arrayAt({c('texts')}, {c('lru')})"},
         ]},
        {'id': 'map', 'type': 'dict', 'itemType': 'text', 'label': 'map', 'origin': [-2.6, -2.3, 0], 'labelSide': 'left', 'cellSize': 1.3, 'fontSize': 16, 'indexFontSize': 12,
         'axisLabels': 'plane', 'lengthExpr': f"arrayCount({c('keys')})", 'keyExpr': f"arrayAt({c('keys')}, idx)", 'valueExpr': f"arrayAt({c('refs')}, idx)",
         'highlightExpr': f"idx == {c('look')}",
         'connectTo': {'object': 'list', 'indexExpr': f"arrayAt({c('targets')}, idx)", 'arrow': True, 'pinned': True, 'color': '#7f93aa',
                       'highlightExpr': f"idx == {c('look')}"}},
        {'id': 'size', 'type': 'expression_label', 'position': [5.6, -2.3, 0],
         'textExpr': f"concat('size ', {c('size')}, ' / capacity {CAPACITY}')"},
        {'id': 'returned', 'type': 'expression_label', 'position': [6.6, -3.2, 0],
         'textExpr': f"equalText({c('ret')}, '') ? 'returns —' : concat('returns ', {c('ret')})"},
    ]


def brute_elements(table='brute'):
    c = lambda name: col(table, name)
    return [
        *ops_rows(table),
        {'id': 'order', 'type': 'array', 'itemType': 'number', 'label': 'order', 'labelSide': 'left', 'origin': [-2.4, 1.0, 0],
         'cellSize': 1.35, 'fontSize': 16, 'indexFontSize': 11, 'axisLabels': 'plane', 'animateMoves': True,
         'lengthExpr': f"arrayCount({c('order')})", 'valueExpr': f"arrayAt({c('order')}, idx)", 'highlightExpr': f"idx == {c('scan')}",
         'markers': [{'type': 'step_marker', 'indexName': 'scan', 'indexExpr': c('scan'), 'visibleExpr': f"{c('scan')} >= 0", 'color': PINK}]},
        {'id': 'vals', 'type': 'dict', 'itemType': 'number', 'label': 'vals', 'origin': [-2.4, -1.6, 0], 'labelSide': 'left', 'cellSize': 1.3, 'fontSize': 16, 'indexFontSize': 12,
         'axisLabels': 'plane', 'lengthExpr': f"arrayCount({c('keys')})", 'keyExpr': f"arrayAt({c('keys')}, idx)", 'valueExpr': f"arrayAt({c('vals')}, idx)"},
        note('order-note', 'least recent first → most recent last', [1.2, 2.0, 0], '#8aa0b8', 12),
        {'id': 'checks', 'type': 'expression_label', 'position': [6.6, -1.6, 0],
         'textExpr': f"concat('list steps so far: ', {c('checks')})"},
        {'id': 'returned', 'type': 'expression_label', 'position': [6.6, -2.5, 0],
         'textExpr': f"equalText({c('ret')}, '') ? 'returns —' : concat('returns ', {c('ret')})"},
    ]


def color_key(id, items):
    """What the colours of a step mean, in the scene's legend. items: (text, colour)."""
    return {'id': id, 'type': 'legend', 'items': [{'label': t, 'color': c} for t, c in items]}


def note(id, text, position, color='#c9d4e2', size=13):
    return {'id': id, 'type': 'text', 'text': text, 'position': position, 'color': color, 'fontSize': size}


def hoverable(source, entries):
    """Annotations named as the Code panel hovers them: an attribute as `self.map` (its plain name too where the code
    also uses it bare, like the `capacity` parameter), and a class on its `class` line, since a class name has no hover."""
    out = []
    for e in entries:
        name = e.get('name')
        if not name:
            out.append(e)
            continue
        if re.search(rf'^\s*class {re.escape(name)}\b', source, re.M):
            out.append({k: v for k, v in e.items() if k != 'name'} | {'line': line_of(source, f'class {name}')})
            continue
        bare = re.search(rf'(?<![\w.]){re.escape(name)}(?!\w)', source)
        attr = re.search(rf'self\.{re.escape(name)}(?!\w)', source)
        assert bare or attr, f'{name} is not in the code'
        if bare:
            out.append(e)
        if attr:
            out.append(e | {'name': f'self.{name}'})
    return out


def sections_optimal():
    s = OPTIMAL_SOURCE
    return [
        {'id': 'node', 'title': 'A node knows its key', 'from': line_of(s, 'class Node'), 'to': line_of(s, 'self.prev = self.next = None'),
         'hint': 'The key lets eviction delete the map entry of the node it drops.'},
        {'id': 'init', 'title': 'A map and a list with sentinels', 'from': line_of(s, 'class LRUCache'), 'to': line_of(s, 'self.head.next, self.tail.prev'),
         'hint': 'head and tail are never removed, so every real node has two neighbours.'},
        {'id': 'pointers', 'title': 'Unlink and link at the front', 'from': line_of(s, 'def _remove'), 'to': line_of(s, 'self.head.next = node', 'self.head.next.prev'),
         'hint': 'Two writes take a node out; four put it after head.'},
        {'id': 'get', 'title': 'get: look up, then move to front', 'from': line_of(s, 'def get'), 'to': line_of(s, 'return node.val')},
        {'id': 'put', 'title': 'put: insert at front, evict from the back', 'from': line_of(s, 'def put'), 'to': line_of(s, 'del self.map[lru.key]')},
    ]


def cover(source, sections):
    lines = source.split('\n')
    out = sorted((dict(x) for x in sections), key=lambda x: x['from'])
    out[0]['from'] = 1
    for k, x in enumerate(out):
        stop = out[k + 1]['from'] - 1 if k + 1 < len(out) else len(lines)
        while x['to'] < stop and not lines[x['to']].strip():
            x['to'] += 1
    for i, l in enumerate(lines, 1):
        assert not l.strip() or any(x['from'] <= i <= x['to'] for x in out), f'line {i} in no section'
    return out


def annotations_optimal():
    s = OPTIMAL_SOURCE
    return [
        {'name': 'LRUCache', 'text': 'An LRU cache with $O(1)$ `get` and `put`: a hash map to find a node, a doubly linked list to keep nodes in order of use.',
         'concepts': {'main': 'dsa.lru-cache', 'related': ['dsa.hash-map', 'dsa.doubly-linked-list', 'dsa.cache-eviction']},
         'see': {'file': 'lru-brute', 'label': 'the O(n) version'}},
        {'name': 'Node', 'text': 'A list node: `key`, `val`, and `prev` / `next` pointers. Storing the key is what lets eviction find the map entry.',
         'concepts': {'main': 'dsa.doubly-linked-list'}},
        {'name': 'capacity', 'text': 'How many keys fit. One more and the least recently used key goes.'},
        {'name': 'map', 'text': 'Key → node. Finds the node in O(1), so get never searches the list.', 'concepts': {'main': 'dsa.hash-map', 'related': ['dsa.lru-cache']}},
        {'name': 'head', 'text': 'Sentinel before the most recent node. Never removed.', 'concepts': {'main': 'dsa.sentinel'}},
        {'name': 'tail', 'text': 'Sentinel after the least recent node: `tail.prev` is the one to evict.', 'concepts': {'main': 'dsa.sentinel', 'related': ['dsa.cache-eviction']}},
        {'name': '_remove', 'text': 'Unlinks a node in O(1): its neighbours point past it. The node keeps its own pointers until relinked.'},
        {'name': '_add_front', 'text': 'Links a node right after head: four pointer writes, O(1).'},
        {'name': 'lru', 'text': 'The least recently used node: the last real node, just before tail.', 'concepts': {'main': 'dsa.cache-eviction'}},
        {'name': 'get', 'text': 'The value, or -1 if the key is not here. A hit counts as a use, so its node moves to the front.'},
        {'name': 'put', 'text': 'Stores a value as the most recent. If that makes one key too many, the least recently used one goes.'},
        {'line': line_of(s, 'del self.map[lru.key]'), 'text': 'Why a node stores its key: eviction starts from the list and must find the map entry to delete.'},
        {'line': line_of(s, 'if key not in self.map'), 'text': 'One hash lookup: $O(1)$ on average, whatever the cache size.', 'concepts': {'main': 'cs.time-complexity'}},
        {'line': line_of(s, 'node.prev.next, node.next.prev'), 'text': 'Two writes unlink the node; it needs its `prev` pointer to do so, which is why the list is doubly linked.'},
        {'line': line_of(s, 'if key in self.map'), 'endLine': line_of(s, 'self._remove(self.map[key])'), 'text': 'The key is here already: unlink its old node, so the list never holds the key twice. The map entry is overwritten just below.'},
        {'line': line_of(s, 'self.head.next.prev = node'), 'endLine': line_of(s, 'self.head.next = node', 'self.head.next.prev'), 'text': 'Order matters: point the old first node back at `node` before `head.next` changes, or the old first node is lost.'},
    ]


def sections_brute():
    s = BRUTE_SOURCE
    return [
        {'id': 'b-init', 'title': 'A dict of values and a list of keys in recency order', 'from': line_of(s, 'class LRUCache'), 'to': line_of(s, 'self.order = []'),
         'hint': 'The dict answers get; the list remembers which key was used least recently, at its front.'},
        {'id': 'b-touch', 'title': 'A use moves the key to the end: an O(n) scan', 'from': line_of(s, 'def _touch'), 'to': line_of(s, 'self.order.append(key)'),
         'hint': 'list.remove has to find the key first, so every get and put pays for a scan.',
         'prompt': 'Explain why _touch is O(n), and which structure would let us find and move a key in O(1).'},
        {'id': 'b-get', 'title': 'get: miss, or use and return', 'from': line_of(s, 'def get'), 'to': line_of(s, 'return self.vals[key]')},
        {'id': 'b-put', 'title': 'put: store, use, and drop the front when over', 'from': line_of(s, 'def put'), 'to': line_of(s, 'del self.vals[lru]'),
         'hint': 'The front of order is the least recent key; pop(0) shifts every other key left.'},
    ]


def annotations_brute():
    s = BRUTE_SOURCE
    lru = {'main': 'dsa.lru-cache', 'related': ['cs.time-complexity']}
    return [
        {'name': 'LRUCache', 'text': 'A correct LRU cache in a dozen lines, but `get` and `put` are $O(n)$: the version to say out loud first, then improve.', 'concepts': lru,
         'see': {'file': 'lru-cache', 'label': 'the O(1) version'}},
        {'name': 'capacity', 'text': 'How many keys fit. One more and the least recently used key goes.'},
        {'name': 'vals', 'text': 'Key → value. Lookups are $O(1)$; the order of use lives in `order`.', 'concepts': {'main': 'dsa.hash-map'}},
        {'name': 'order', 'text': 'The keys from least to most recently used. The front is the next to evict.'},
        {'name': '_touch', 'text': 'Marks a key as just used: take it out of `order` and append it. The removal is the $O(n)$ step.'},
        {'name': 'lru', 'text': 'The least recently used key: the front of `order`.', 'concepts': {'main': 'dsa.cache-eviction'}},
        {'name': 'get', 'text': 'The value, or -1 if the key is not here. A hit counts as a use.'},
        {'name': 'put', 'text': 'Stores a value and counts it as a use. If that makes one key too many, the front of `order` goes.'},
        {'line': line_of(s, 'self.order.remove(key)'), 'text': '`list.remove` scans from the front until it finds the key, then shifts the rest left: $O(n)$.', 'concepts': {'main': 'cs.time-complexity'}},
        {'line': line_of(s, 'lru = self.order.pop(0)'), 'text': '`pop(0)` shifts every remaining key one place left: $O(n)$ again. A `deque` would make this $O(1)$ but not the `remove`.'},
        {'line': line_of(s, 'if len(self.vals) > self.capacity'), 'text': 'One key too many: evict. It is checked after the new key is stored, so the cache briefly holds capacity + 1.'},
    ]


def sections_locked():
    s = LOCKED_SOURCE
    return [
        {'id': 'l-init', 'title': 'The O(1) cache, plus one lock', 'from': line_of(s, 'import threading'), 'to': line_of(s, 'self.lock = threading.Lock()'),
         'hint': 'Subclass the working cache; the only new state is the lock.'},
        {'id': 'l-ops', 'title': 'Every call takes the lock, even get', 'from': line_of(s, 'def get'), 'to': line_of(s, 'super().put(key, val)'),
         'hint': 'get rewires pointers (it moves the node to the front), so it is a write and must be locked too.',
         'prompt': 'Explain why get needs the lock, why a read-write lock would not help here, and how sharding the cache reduces waiting.'},
    ]


def annotations_locked():
    s = LOCKED_SOURCE
    return [
        {'name': 'ThreadSafeLRUCache', 'text': 'The $O(1)$ cache made safe for many threads: one lock around each call. Simple and correct; under heavy load threads wait in line for it.',
         'concepts': {'main': 'cs.mutex', 'related': ['sysd.race-condition', 'dsa.lru-cache']}, 'see': {'file': 'lru-cache', 'label': 'the cache it wraps'}},
        {'name': 'threading', 'text': "Python's thread module; `threading.Lock()` makes a mutex."},
        {'name': 'lock', 'text': 'Held by one thread at a time. `with self.lock:` takes it and always releases it, even on an exception.', 'concepts': {'main': 'cs.mutex'}},
        {'line': line_of(s, 'with self.lock:              # get moves'), 'text': 'Without the lock two threads can run `_add_front` at once: both read the same `head.next`, and one node drops out of the list while the map still points at it.',
         'concepts': {'main': 'sysd.race-condition', 'related': ['cs.mutex']}},
        {'name': 'super', 'text': 'Calls the plain cache\'s `get` / `put`; this class only adds the locking around them.'},
    ]


def sections_threads(s):
    return [
        {'id': 't-shared', 'title': 'One lock for the cache', 'from': line_of(s, 'lock = threading.Lock()'), 'to': line_of(s, 'cache = LRUCache(2)'),
         'hint': 'The map and the list must agree, so one lock guards both.'},
        {'id': 't-get', 'title': 'get: lock, look up, move, unlock', 'from': line_of(s, 'def get'), 'to': line_of(s, 'return node.value'),
         'hint': 'A hit moves its node to the front: get writes too, so it needs the lock.',
         'prompt': 'Explain why get must hold the lock although it only looks like a read, and what could go wrong if it did not.'},
        {'id': 't-put', 'title': 'put: lock, evict, insert, unlock', 'from': line_of(s, 'def put'), 'to': line_of(s, 'lock.release()', 'def put'),
         'hint': 'Eviction and insertion each change both the map and the list. No other thread may see them halfway.'},
    ]


def annotations_threads(s):
    return [
        {'name': 'lock', 'text': 'Held by one thread at a time. Another that calls `acquire` waits until it is released.', 'concepts': {'main': 'cs.mutex', 'related': ['cs.critical-section', 'sysd.race-condition']}},
        {'name': 'cache', 'text': 'The LRU cache both threads share: a map and a recency list.', 'concepts': {'main': 'dsa.lru-cache'}, 'see': {'file': 'lru-cache', 'label': 'the cache itself'}},
        {'name': 'full', 'text': 'No room left. The lock keeps this true until the eviction below: without it, another thread could change the size in between.', 'concepts': {'main': 'sysd.race-condition'}},
        {'name': 'lru', 'text': 'The least recently used node: the last in the list.', 'concepts': {'main': 'dsa.cache-eviction'}},
        {'line': line_of(s, 'lock.acquire()'), 'text': 'Waits here if the other thread holds the lock. Real code uses `with lock:`, which releases it even on an exception.', 'concepts': {'main': 'cs.mutex'}},
        {'line': line_of(s, 'cache.list.move_to_front'), 'text': 'The reason get needs the lock: it changes the list, so this read is also a write.'},
        {'line': line_of(s, 'lru = cache.list.pop_back()'), 'endLine': line_of(s, 'del cache.map'), 'text': 'Out of the list, then out of the map. Between the two lines they disagree; the lock hides that from other threads.', 'concepts': {'main': 'sysd.race-condition'}},
        {'line': line_of(s, 'def put'), 'text': 'Shortened for the run: it assumes a new key. A full put first checks whether the key is already in the map.'},
    ]


def structure_optimal():
    """The cache just after put(4, 40) evicted 1: the map points into a recency list held between two sentinels."""
    node = lambda k, v, tone=None: {'id': f'n{k}', 'fields': [{'name': 'key', 'value': k}, {'name': 'val', 'value': v}]} | ({'tone': tone} if tone else {})
    sentinel = lambda name: {'id': name, 'fields': [{'name': 'sentinel', 'value': name}]}
    return {
        'title': 'map (key → node) + doubly linked list: find, move and remove in O(1)',
        'gap': 'lg',
        'items': [
            {'kind': 'map', 'id': 'map', 'label': 'self.map', 'header': ['key', 'node'], 'dir': 'row',
             'entries': [{'key': 4, 'value': {'text': '•'}}, {'key': 3, 'value': {'text': '•'}}]},
            {'kind': 'list', 'id': 'list', 'label': 'recency list (head and tail are sentinels)', 'doubly': True, 'null': False, 'head': False, 'tail': False,
             'items': [sentinel('head'), node(4, 40, 'accent'), node(3, 30, 'warn'), sentinel('tail')]},
        ],
        'links': [
            {'id': 'to4', 'from': 'map.4.value', 'to': 'list.n4', 'line': 'dashed', 'tone': 'accent', 'label': 'find: O(1)'},
            {'id': 'to3', 'from': 'map.3.value', 'to': 'list.n3', 'line': 'dashed'},
        ],
        'pointers': [{'id': 'mru', 'to': 'list.n4', 'label': 'head.next: most recent', 'side': 'top', 'tone': 'accent'},
                     {'id': 'lru-ptr', 'to': 'list.n3', 'label': 'tail.prev: evicted next, unlinked in O(1)', 'side': 'bottom', 'tone': 'warn'}],
        'caption': 'All O(1): the map finds the node; unlinking it is two pointer writes, no search, no shift. get moves it after head; put evicts tail.prev.',
    }


def structure_brute():
    return {
        'title': 'vals (key → value) + order (least recent first)',
        'gap': 'lg',
        'items': [
            {'kind': 'map', 'id': 'vals', 'label': 'self.vals', 'header': ['key', 'value'], 'dir': 'row', 'entries': [{'key': 2, 'value': 20}, {'key': 1, 'value': 10}]},
            {'kind': 'array', 'id': 'order', 'label': 'self.order', 'indices': True, 'items': [{'id': 'k2', 'value': 2, 'tone': 'warn'}, {'id': 'k1', 'value': 1}]},
        ],
        'pointers': [{'id': 'front', 'to': 'order.k2', 'label': 'pop(0) evicts this', 'side': 'bottom', 'tone': 'warn'}],
        'ranges': [{'id': 'scan', 'from': 'order.k2', 'to': 'order.k1', 'label': 'remove(key) scans this: O(n)', 'side': 'top', 'style': 'shade'}],
        'caption': 'Correct but O(n): every use searches the list for the key, and every eviction shifts it.',
    }


def structure_locked():
    return {
        'title': 'Two threads in _add_front without a lock',
        'gap': 'lg',
        'items': [
            {'kind': 'list', 'id': 'list', 'label': 'after both threads wrote head.next', 'doubly': True, 'null': False, 'head': False, 'tail': False,
             'items': [{'id': 'head', 'fields': [{'name': 'sentinel', 'value': 'head'}]},
                       {'id': 'b', 'fields': [{'name': 'key', 'value': 'B'}], 'tone': 'accent'},
                       {'id': 'old', 'fields': [{'name': 'key', 'value': 'old'}]}]},
            {'kind': 'box', 'id': 'a', 'title': 'node A', 'text': 'next → old, but nothing points at it', 'tone': 'bad'},
            {'kind': 'map', 'id': 'map', 'label': 'self.map', 'header': ['key', 'node'], 'dir': 'row',
             'entries': [{'key': 'A', 'value': {'text': '•'}}, {'key': 'B', 'value': {'text': '•'}}]},
        ],
        'links': [{'id': 'map-a', 'from': 'map.A.value', 'to': 'a', 'line': 'dashed', 'tone': 'bad', 'label': 'still in the map'},
                  {'id': 'map-b', 'from': 'map.B.value', 'to': 'list.b', 'line': 'dashed'},
                  {'id': 'a-old', 'from': 'a', 'to': 'list.old', 'line': 'dotted'}],
        'caption': 'Both threads read the same head.next; the second write wins and A is lost from the list. One lock around get and put prevents it.',
    }


def recipe(title, steps, caption, links=None):
    """A column of steps joined by arrows (docs/structure-diagrams.md, Algorithm Recipes)."""
    items = []
    for k, st in enumerate(steps):
        items.append({'kind': 'box', 'id': f's{k}', 'shape': 'rect'} | st)
    return {'title': title, 'layout': 'column', 'gap': 'md', 'align': 'center', 'items': items,
            'links': links if links is not None else [{'from': f's{k}', 'to': f's{k + 1}'} for k in range(len(steps) - 1)], 'caption': caption}


def recipe_optimal():
    return recipe('LRU cache in O(1): map + doubly linked list', [
        {'title': 'Setup', 'text': 'map = {} · head ⇄ tail'},
        {'title': 'get(key): miss → -1', 'text': 'hit: map finds node O(1) · unlink O(1) · to front O(1)', 'tone': 'accent'},
        {'title': 'put(key, val)', 'text': 'unlink old node O(1) · new node at front O(1)'},
        {'title': 'Over capacity: evict', 'text': 'unlink tail.prev O(1) · del map[its key] O(1)', 'tone': 'good'},
    ], 'Removing a node is O(1): rewire its prev and next, no search, no shift. Map finds it, list orders it.')


def recipe_brute():
    return recipe('LRU cache the slow way: dict + list', [
        {'title': 'Setup', 'text': 'vals = {} · order = []'},
        {'title': 'Use a key: O(n)', 'text': 'order.remove(key) · append(key)', 'tone': 'accent'},
        {'title': 'Over capacity: evict', 'text': 'del vals[order.pop(0)]', 'tone': 'good'},
    ], 'Right answers, O(n) per call: say it first, then replace the list.')


def recipe_locked():
    return recipe('Thread-safe LRU cache', [
        {'title': 'Wrap the O(1) cache', 'text': 'lock = threading.Lock()'},
        {'title': 'get and put', 'text': 'with lock: call the plain version', 'tone': 'accent'},
        {'title': 'At scale', 'text': 'shard by hash(key), one lock per shard', 'tone': 'good'},
    ], 'get moves a node, so it is a write: lock it too.')


def threaded_run():
    """The threads lesson's locked-LRU run, as this lesson's thread-safe step: its code file, trace and step."""
    out = subprocess.run(
        ['node', '--experimental-strip-types', '--no-warnings', '--import', './scripts/register-test-resolver.mjs',
         'scripts/lesson_builders/test-threads/build.ts', '--run', 'lru-safe', 'lru_threads', 'lru-cache', 'thread-safe'],
        cwd=ROOT, check=True, capture_output=True, text=True).stdout
    return json.loads(out)


def steps(card_ids, keep):
    """The scene's steps: (codeFiles, data, steps). keep: elements every step shows (the grid, the way back and on)."""
    optimal, brute = optimal_trace(), brute_trace()
    clear = [{'id': '*'}, {'type': 'slider'}]
    # reset: going back to a run brings its slider back as it was, not at the position of the step after it.
    slider = lambda trace: [{'id': 'frame', 'label': 'Execution state', 'min': 0, 'max': len(trace) - 1, 'step': 1, 'default': 0, 'reset': True}]

    def at_frame(elements, frame):
        # A still picture of one frame: the run's expressions read that frame, so the step needs no slider.
        return json.loads(json.dumps(elements).replace(', frame, ', f', {frame}, '))
    code_ref = lambda file, table: {'file': file, 'lineExpr': col(table, 'line')}
    files = [
        {'id': 'lru-brute', 'path': 'interview/lru_cache_list.py', 'language': 'python', 'source': BRUTE_SOURCE,
         'sections': cover(BRUTE_SOURCE, sections_brute()), 'annotations': hoverable(BRUTE_SOURCE, annotations_brute()), 'structure': structure_brute(), 'recipe': recipe_brute(),
         'locations': [{'line': f['line'], 'scene': 'lru-cache', 'step': 'brute-force', 'snapshot': k, 'label': f"Brute force · {f['message']}"} for k, f in enumerate(brute)]},
        {'id': 'lru-cache', 'path': 'interview/lru_cache.py', 'language': 'python', 'source': OPTIMAL_SOURCE,
         'sections': cover(OPTIMAL_SOURCE, sections_optimal()), 'annotations': hoverable(OPTIMAL_SOURCE, annotations_optimal()), 'structure': structure_optimal(), 'recipe': recipe_optimal(),
         'locations': [{'line': f['line'], 'scene': 'lru-cache', 'step': 'optimal', 'snapshot': k, 'label': f"Optimal · {f['message']}"} for k, f in enumerate(optimal)]},
        {'id': 'lru-locked', 'path': 'interview/lru_cache_locked.py', 'language': 'python', 'source': LOCKED_SOURCE,
         'sections': cover(LOCKED_SOURCE, sections_locked()), 'annotations': hoverable(LOCKED_SOURCE, annotations_locked()), 'structure': structure_locked(), 'recipe': recipe_locked()},
    ]
    # The insight shows one moment of the optimal run: just after get(1) moved node 1 to the front.
    moment = next(k for k, f in enumerate(optimal) if f['op'] == 2 and 'most recent' in f['message'])
    final = optimal[-1]
    # The thread-safe question starts from a full cache: both puts are done, nothing else is.
    shared = max(k for k, f in enumerate(optimal) if f['op'] == 1)
    problem_answers = {'id': 'answers', 'type': 'graph', 'label': 'expected', 'lengthExpr': str(len(OPS)),
                       'valueExpr': "arrayAt(dataTable('lru_input', 0, 'expected'), idx)",
                       'positionExpr': [OPS_X, '4.0', '0'], 'nodeShape': 'rect', 'nodeWidth': OPS_W, 'nodeHeight': 0.45, 'nodeCornerRadius': 0.15,
                       'valueLabel': 'inside', 'showIndices': False, 'axisLabels': 'plane',
                       'colorExpr': "equalText(arrayAt(dataTable('lru_input', 0, 'expected'), idx), '-1') ? '#7a3550' : (equalText(arrayAt(dataTable('lru_input', 0, 'expected'), idx), 'null') ? '#1f262f' : '#2c5a4c')"}
    threaded = threaded_run()
    files.append(threaded['codeFile'])
    source = threaded['codeFile']['source']
    threaded['codeFile'] |= {'sections': cover(source, sections_threads(source)), 'annotations': hoverable(source, annotations_threads(source))}
    data = {'trace': optimal, 'brute': brute, 'lru_input': [{'calls': [call(op) for op in OPS], 'expected': EXPECTED}],
            threaded['table']: threaded['rows']}
    run = threaded['step']
    return files, data, [
        {'id': 'problem', 'title': 'The problem',
         'description': f'Capacity {CAPACITY}. Nine calls; under each, what it must return. get gives the value or -1; put inserts or updates, and when a new key would make it {CAPACITY + 1}, the least recently used key goes. Both must be O(1).',
         'prompt': 'Teach the LRU Cache problem from these nine calls. Ask the learner to predict each answer, especially get(2) after put(3, 30) and get(1) after put(4, 40), before revealing. Make clear that a get also counts as a use.',
         'remove': clear,
         'add': [*keep, *at_frame([e for e in ops_rows('trace') if e['id'] == 'ops'], 0), problem_answers, *row_labels(),
                 note('rule', 'A get counts as a use:', [1.8, 1.9, 0]),
                 note('rule1', 'get(1) saves 1, so put(3, 30) evicts 2,', [1.8, 1.3, 0]),
                 note('rule2', 'and put(4, 40) evicts 1 (used before 3),', [1.8, 0.7, 0]),
                 note('rule3', 'so get(1) after it is -1.', [1.8, 0.1, 0]),
                 note('target', 'Target: get and put both O(1).', [1.8, -1.0, 0], GOLD, 15)]},
        {'id': 'brute-force', 'title': 'Brute force first', 'description': 'A dict for values and a list of keys in use order.',
         'descriptionExpr': col('brute', 'message'),
         'prompt': 'The learner is watching the list version run. Point at the scan: remove walks the list to find the key, and pop(0) shifts every key. Ask what the cost becomes with capacity 10,000, and what structure would find the key without walking.',
         'remove': clear, 'sliders': slider(brute), 'codeRef': code_ref('lru-brute', 'brute'), 'add': [*keep, *brute_elements()]},
        {'id': 'insight', 'title': 'The insight',
         'description': 'The map finds a node in O(1); the doubly linked list moves or drops a node in O(1). Each does what the other cannot.',
         'prompt': 'Explain why both structures are needed: a map alone has no order; a list alone must be searched. Ask why the list must be doubly linked (unlinking needs the node before it) and why the node stores its key (eviction must delete the map entry).',
         'remove': clear,
         'add': [*keep, *at_frame([e for e in optimal_elements() if e['id'] in ('list', 'map')], moment),
                 note('why-map', 'map: key → node, found in O(1)', [4.6, -2.3, 0], BLUE),
                 note('why-list', 'list: order = recency; unlink and relink in O(1)', [1.8, 3.4, 0], TEAL),
                 note('why-key', 'a node keeps its key: eviction deletes it from the map', [1.8, -3.4, 0])]},
        {'id': 'optimal', 'title': 'The optimal solution', 'description': 'Step through the nine calls.',
         'descriptionExpr': col('trace', 'message'),
         'prompt': 'The learner is stepping through the hash map + doubly linked list version. At each pointer write, ask what the list looks like after it; at each put, ask whether it evicts and which node.',
         'remove': clear, 'sliders': slider(optimal), 'codeRef': code_ref('lru-cache', 'trace'), 'add': [*keep, *optimal_elements()]},
        {'id': 'thread-safe-problem', 'title': 'Follow-up: make it thread-safe',
         'description': 'Many threads now share one cache. Here, with 2 and 1 cached, T1 calls get(1) while T2 calls put(3, 30). Whatever the timing, the result must be as if one call ran after the other, and the map and the list must always agree.',
         'prompt': 'State the follow-up before solving it: several threads call get and put on one cache at the same time. Ask the learner for the two results that are allowed (T1 first: get(1) returns 10 and 2 is evicted; T2 first: 1 is evicted and get(1) returns -1), and what could go wrong if the two calls mix. Do not reveal the lock yet.',
         'remove': clear,
         'add': [*keep, *at_frame([e for e in optimal_elements() if e['id'] in ('list', 'map')], shared),
                 note('ts-t1', 'T1: get(1)', [-0.6, 4.2, 0], TEAL, 15),
                 note('ts-t2', 'T2: put(3, 30)', [4.2, 4.2, 0], PINK, 15),
                 note('ts-same', 'at the same time, on the same cache', [1.8, 3.4, 0]),
                 note('ts-q', 'What could go wrong?', [1.8, -3.6, 0], GOLD, 15)]},
        {'id': 'thread-safe', 'title': 'Solution: one lock',
         'description': 'One lock guards both the map and the list. T1 (get) takes it first, so T2 (put) waits; then T2 evicts and inserts with the two consistent again. get takes the lock too: it moves a node, so a read is a write here.',
         'descriptionExpr': run['descriptionExpr'],
         'prompt': 'Netflix and Apple ask this follow-up. Step through the run: T1 holds the lock while it reads the map and moves a node, and T2 waits on its lane. Explain the race without the lock: two threads in _add_front at once both read head.next, and one node drops out of the list while the map still points at it. Then discuss why a read-write lock does not help (get writes), and sharding the cache by hash(key), one lock per shard, to cut contention.',
         # The threads lesson's view: its run is laid out for it (x ±6, y ±4).
         'camera': {'position': [0, 0, 9], 'target': [0, 0, 0]},
         'remove': clear, 'sliders': run['sliders'], 'codeRef': run['codeRef'], 'add': [*keep, *run['add']]},
        {'id': 'practice', 'title': 'Practice next', 'description': 'LeetCode 146 LRU Cache, then 460 LFU Cache, then 432 All O(1) Data Structure: the same map + linked list idea, harder bookkeeping.',
         'prompt': 'Suggest the practice order: LRU Cache (146) from scratch without notes, then LFU Cache (460), then All O(1) Data Structure (432). Ask the learner what changes in LFU: a list per frequency and a min-frequency pointer.',
         'remove': clear,
         'add': [*keep,
                 note('p1', '1. LeetCode 146: LRU Cache,', [1.8, 2.6, 0], GOLD, 15),
                 note('p1b', 'from scratch, without notes', [1.8, 2.0, 0], GOLD, 13),
                 note('p2', '2. LeetCode 460: LFU Cache', [1.8, 1.1, 0], '#c9d4e2', 14),
                 note('p2b', 'a list per frequency', [1.8, 0.5, 0], '#8aa0b8', 12),
                 note('p3', '3. LeetCode 432: All O(1)', [1.8, -0.4, 0], '#c9d4e2', 14),
                 note('p4', 'Then: a TTL per entry,', [1.8, -1.5, 0], TEAL, 13),
                 note('p4b', 'and make it thread-safe.', [1.8, -2.1, 0], TEAL, 13)]},
    ]
