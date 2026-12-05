"""LRU Cache (question 1): the steps of its scene, the code they run, and the recorded runs behind them.

The run is LeetCode 146's example with distinct values (capacity 2): put(1,10) put(2,20) get(1) put(3,30) get(2)
put(4,40) get(1) get(3) get(4). Two versions play it:

- brute force: a dict of values and a Python list of keys in recency order; every touch scans the list (O(n)).
- optimal: a dict from key to node and a doubly linked list with head and tail sentinels; every touch rewires four
  pointers (O(1)). The run is simulated with real Node objects, so a frame draws exactly the pointers the code has
  set: a node just unlinked still points at its old neighbours, and half-done relinks show as they are.

Each frame records the line it ran (found by its text, never a number) and what the scene draws.
"""
import copy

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
        })

    def remove(node, why):
        node.prev.next, node.next.prev = node.next, node.prev
        emit(L('node.prev.next, node.next.prev'), f'_remove({node.text}): its neighbours now point past it. {why}')

    def add_front(node):
        node.prev, node.next = head, head.next
        emit(L('node.prev, node.next = self.head'), f'_add_front({node.text}): it points back at head and on at the old first node.')
        head.next.prev = node
        emit(L('self.head.next.prev = node'), 'The old first node points back at it.')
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
            emit(L('if len(self.map) > self.capacity'), f'{len(cache)} keys, capacity {CAPACITY}: ' + ('one too many, evict.' if over else 'room left.'))
            if over:
                st['lru'] = tail.prev
                emit(L('lru = self.tail.prev'), f'The least recent node sits just before tail: {tail.prev.text}.')
                remove(st['lru'], 'It leaves the list.')
                del cache[st['lru'].key]
                st['key'] = None
                emit(L('del self.map[lru.key]'), f'Its key {st["lru"].key} leaves the map: evicted.')
            results.append('null')
    st.update(op=len(OPS), node=None, lru=None, key=None, ret='')
    emit(L('del self.map[lru.key]'), 'Done: every call answered in O(1), and the map and list always agree.')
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
                      'checks': st['checks'], 'ret': st['ret']})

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
                emit(L('lru = self.order.pop(0)'), f'{len(vals)} keys, capacity {CAPACITY}: pop(0) takes the least recent key, {order[0]}.')
                lru = order.pop(0)
                st['checks'] += len(order)
                st['scan'] = -1
                emit(L('lru = self.order.pop(0)'), f'{lru} is out; the {len(order)} keys after it each shifted left.')
                del vals[lru]
                emit(L('del self.vals[lru]'), f'{lru} is evicted.')
            results.append('null')
    st.update(op=len(OPS), scan=-1, ret='')
    emit(L('del self.vals[lru]'), f'Done: right answers, but each touch scanned the list ({st["checks"]} steps for 9 calls; it grows with capacity).')
    assert results == EXPECTED, results
    return trace


# ── Scene elements ──
col = lambda table, c: f"dataTable('{table}', frame, '{c}')"


def ops_rows(table):
    """The calls in a row, the current one lit, and under each the answer once it is given."""
    return [
        {'id': 'ops', 'type': 'graph', 'label': 'calls', 'lengthExpr': str(len(OPS)), 'valueExpr': "arrayAt(dataTable('lru_input', 0, 'calls'), idx)",
         'positionExpr': ['-4.2 + idx * 1.5', '4.3', '0'], 'nodeShape': 'rect', 'nodeWidth': 1.42, 'nodeHeight': 0.55, 'nodeCornerRadius': 0.15,
         'valueLabel': 'inside', 'showIndices': False, 'axisLabels': 'plane',
         'colorExpr': f"idx == {col(table, 'op')} ? '{GOLD}' : (idx < {col(table, 'op')} ? '{DONE}' : '{GREY}')"},
        {'id': 'answers', 'type': 'graph', 'label': 'answers', 'lengthExpr': str(len(OPS)), 'valueExpr': f"arrayAt({col(table, 'results')}, idx)",
         'positionExpr': ['-4.2 + idx * 1.5', '3.55', '0'], 'nodeShape': 'rect', 'nodeWidth': 1.42, 'nodeHeight': 0.45, 'nodeCornerRadius': 0.15,
         'valueLabel': 'inside', 'showIndices': False, 'axisLabels': 'plane',
         'colorExpr': f"arrayAt({col(table, 'results')}, idx) == '' ? '#1f262f' : (arrayAt({col(table, 'results')}, idx) == '-1' ? '#7a3550' : '#2c5a4c')"},
    ]


def optimal_elements(table='trace'):
    c = lambda name: col(table, name)
    at = lambda name: f"arrayAt({c(name)}, idx)"
    return [
        *ops_rows(table),
        {'id': 'list', 'type': 'graph', 'label': 'recency list (most recent first)', 'lengthExpr': c('n'), 'valueExpr': at('texts'),
         'idExpr': at('ids'), 'animateMoves': True, 'animationMs': 500,
         'positionExpr': [at('xs'), at('ys'), '0'], 'nodeShape': 'rect', 'nodeWidth': 1.45, 'nodeHeight': 0.72, 'nodeCornerRadius': 0.18,
         'valueLabel': 'inside', 'showIndices': False, 'axisLabels': 'plane',
         'colorExpr': f"idx == {c('lru')} ? '{PINK}' : (idx == {c('node')} ? '{GOLD}' : (arrayAt({c('ids')}, idx) == 'head' or arrayAt({c('ids')}, idx) == 'tail' ? '{GREY}' : '{BLUE}'))",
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
         'textExpr': f"{c('ret')} == '' ? '' : concat('returns ', {c('ret')})"},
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
         'textExpr': f"{c('ret')} == '' ? '' : concat('returns ', {c('ret')})"},
    ]


def note(id, text, position, color='#c9d4e2', size=13):
    return {'id': id, 'type': 'text', 'text': text, 'position': position, 'color': color, 'fontSize': size}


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
        {'name': 'map', 'text': 'Key → node. Finds the node in O(1), so get never searches the list.'},
        {'name': 'head', 'text': 'Sentinel before the most recent node. Never removed.'},
        {'name': 'tail', 'text': 'Sentinel after the least recent node: `tail.prev` is the one to evict.'},
        {'name': '_remove', 'text': 'Unlinks a node in O(1): its neighbours point past it. The node keeps its own pointers until relinked.'},
        {'name': '_add_front', 'text': 'Links a node right after head: four pointer writes, O(1).'},
        {'name': 'lru', 'text': 'The least recently used node: the last real node, just before tail.'},
        {'line': line_of(s, 'del self.map[lru.key]'), 'text': 'Why a node stores its key: eviction starts from the list and must find the map entry to delete.'},
    ]


def steps(card_ids, keep):
    """The scene's steps: (codeFiles, data, steps). keep: elements every step shows (the grid, the way back and on)."""
    optimal, brute = optimal_trace(), brute_trace()
    clear = [{'id': '*'}, {'type': 'slider'}]
    slider = lambda trace: [{'id': 'frame', 'label': 'Execution state', 'min': 0, 'max': len(trace) - 1, 'step': 1, 'default': 0}]
    code_ref = lambda file, table: {'file': file, 'lineExpr': col(table, 'line')}
    files = [
        {'id': 'lru-brute', 'path': 'interview/lru_cache_list.py', 'language': 'python', 'source': BRUTE_SOURCE,
         'locations': [{'line': f['line'], 'scene': 'lru-cache', 'step': 'brute-force', 'snapshot': k, 'label': f"Brute force · {f['message']}"} for k, f in enumerate(brute)]},
        {'id': 'lru-cache', 'path': 'interview/lru_cache.py', 'language': 'python', 'source': OPTIMAL_SOURCE,
         'sections': cover(OPTIMAL_SOURCE, sections_optimal()), 'annotations': annotations_optimal(),
         'locations': [{'line': f['line'], 'scene': 'lru-cache', 'step': 'optimal', 'snapshot': k, 'label': f"Optimal · {f['message']}"} for k, f in enumerate(optimal)]},
        {'id': 'lru-locked', 'path': 'interview/lru_cache_locked.py', 'language': 'python', 'source': LOCKED_SOURCE},
    ]
    # The insight shows one moment of the optimal run: just after get(1) moved node 1 to the front.
    moment = next(k for k, f in enumerate(optimal) if f['op'] == 2 and 'most recent' in f['message'])
    final = optimal[-1]
    problem_answers = {'id': 'answers', 'type': 'graph', 'label': 'expected', 'lengthExpr': str(len(OPS)),
                       'valueExpr': "arrayAt(dataTable('lru_input', 0, 'expected'), idx)",
                       'positionExpr': ['-4.2 + idx * 1.5', '3.55', '0'], 'nodeShape': 'rect', 'nodeWidth': 1.42, 'nodeHeight': 0.45, 'nodeCornerRadius': 0.15,
                       'valueLabel': 'inside', 'showIndices': False, 'axisLabels': 'plane',
                       'colorExpr': "arrayAt(dataTable('lru_input', 0, 'expected'), idx) == '-1' ? '#7a3550' : (arrayAt(dataTable('lru_input', 0, 'expected'), idx) == 'null' ? '#1f262f' : '#2c5a4c')"}
    data = {'trace': optimal, 'brute': brute, 'lru_input': [{'calls': [call(op) for op in OPS], 'expected': EXPECTED}]}
    return files, data, [
        {'id': 'problem', 'title': 'The problem',
         'description': f'Capacity {CAPACITY}. Nine calls; under each, what it must return. get gives the value or -1; put inserts or updates, and when a new key would make it {CAPACITY + 1}, the least recently used key goes. Both must be O(1).',
         'prompt': 'Teach the LRU Cache problem from these nine calls. Ask the learner to predict each answer, especially get(2) after put(3, 30) and get(1) after put(4, 40), before revealing. Make clear that a get also counts as a use.',
         'remove': clear, 'sliders': [{'id': 'frame', 'label': 'Execution state', 'min': 0, 'max': 0, 'step': 1, 'default': 0}],
         'add': [*keep, *[e for e in ops_rows('trace') if e['id'] == 'ops'], problem_answers,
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
         'remove': clear, 'sliders': [{'id': 'frame', 'label': 'Execution state', 'min': moment, 'max': moment, 'step': 1, 'default': moment}],
         'add': [*keep, *[e for e in optimal_elements() if e['id'] in ('list', 'map')],
                 note('why-map', 'map: key → node, found in O(1)', [4.6, -2.3, 0], BLUE),
                 note('why-list', 'list: order = recency; unlink and relink in O(1)', [1.8, 3.4, 0], TEAL),
                 note('why-key', 'a node keeps its key: eviction deletes it from the map', [1.8, -3.4, 0])]},
        {'id': 'optimal', 'title': 'The optimal solution', 'description': 'Step through the nine calls.',
         'descriptionExpr': col('trace', 'message'),
         'prompt': 'The learner is stepping through the hash map + doubly linked list version. At each pointer write, ask what the list looks like after it; at each put, ask whether it evicts and which node.',
         'remove': clear, 'sliders': slider(optimal), 'codeRef': code_ref('lru-cache', 'trace'), 'add': [*keep, *optimal_elements()]},
        {'id': 'thread-safe', 'title': 'Follow-up: make it thread-safe',
         'description': 'One lock around get and put. Even get must take it: it moves a node, so a read is a write here.',
         'prompt': 'Netflix and Apple ask this follow-up. Explain the race: two threads in _add_front at once can both read head.next and lose a node. Then discuss one lock, why a read-write lock does not help (get writes), and sharding the cache by key to cut contention.',
         'remove': clear, 'codeRef': {'file': 'lru-locked', 'line': line_of(LOCKED_SOURCE, 'with self.lock:')},
         'add': [*keep,
                 note('race', 'Without a lock: two threads in _add_front.', [1.8, 3.0, 0], PINK, 15),
                 note('race1', 'Both read the same head.next,', [1.8, 2.3, 0]),
                 note('race2', 'the second write wins: one node', [1.8, 1.7, 0]),
                 note('race3', 'leaves the list but stays in the map,', [1.8, 1.1, 0]),
                 note('race4', 'so a later _remove corrupts the list.', [1.8, 0.5, 0]),
                 note('fix', 'Fix: one lock around get and put.', [1.8, -0.6, 0], GOLD, 14),
                 note('fix1', 'get moves a node, so it locks too.', [1.8, -1.2, 0], GOLD, 13),
                 note('scale', 'At scale: shard by hash(key),', [1.8, -2.2, 0], TEAL, 13),
                 note('scale1', 'one lock per shard.', [1.8, -2.8, 0], TEAL, 13)]},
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
