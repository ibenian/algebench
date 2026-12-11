"""LFU Cache (LeetCode 460), the LRU Cache scene's follow-up step: the code, a recorded run, and what the step draws.

The calls are picked so LFU and LRU disagree: key 1 is used three times early, key 2 once just before 3 arrives. LRU
would evict 1 (least recent); LFU evicts 2 (least used). Each key sits in the row of its use count, least recent
first; a use moves it up a row, to the end. The lowest row in use is min_count: eviction takes the front of it.

Each frame records the line it ran (found by its text, never a number) and what the step draws.
"""
import json

from lru_cache import BLUE, DONE, GOLD, GREY, PINK, TEAL, VIOLET, col, cover, hoverable, line_of, note, recipe

CAPACITY = 2
OPS = [('put', 1, 10), ('get', 1, None), ('get', 1, None), ('put', 2, 20), ('put', 3, 30),
       ('get', 1, None), ('get', 2, None), ('get', 3, None)]
EXPECTED = ['null', '10', '10', 'null', 'null', '10', '-1', '30']

SOURCE = """from collections import defaultdict, OrderedDict


class LFUCache:
    def __init__(self, capacity):
        self.capacity = capacity
        self.vals = {}                          # key -> value
        self.counts = {}                        # key -> times used
        self.groups = defaultdict(OrderedDict)  # count -> its keys, least recent first
        self.min_count = 0                      # the lowest count in use

    def _touch(self, key):
        c = self.counts[key]
        del self.groups[c][key]                 # out of its group ...
        if not self.groups[c]:
            del self.groups[c]
            if self.min_count == c:
                self.min_count = c + 1
        self.counts[key] = c + 1
        self.groups[c + 1][key] = None          # ... into the next, as its most recent

    def get(self, key):
        if key not in self.vals:
            return -1
        self._touch(key)
        return self.vals[key]

    def put(self, key, value):
        if key in self.vals:
            self.vals[key] = value
            self._touch(key)
            return
        if len(self.vals) == self.capacity:
            old, _ = self.groups[self.min_count].popitem(last=False)
            if not self.groups[self.min_count]:
                del self.groups[self.min_count]
            del self.vals[old]
            del self.counts[old]
        self.vals[key] = value
        self.counts[key] = 1
        self.groups[1][key] = None
        self.min_count = 1
"""

TABLE, INPUT = 'lfu', 'lfu_input'
ROWS = 4                                     # the counts drawn: 1 (bottom) to 4
ROW_Y0, ROW_GAP, KEY_X0, KEY_PITCH = -2.2, 1.2, -2.3, 1.75
OPS_X, OPS_W = '-3.5 + idx * 1.4', 1.32


def call(op):
    name, key, val = op
    return f'put({key}, {val})' if name == 'put' else f'get({key})'


def row_y(c):
    return round(ROW_Y0 + (c - 1) * ROW_GAP, 3)


def trace():
    L = lambda text, after=None: line_of(SOURCE, text, after)
    vals, counts, groups = {}, {}, {}        # groups: count -> [keys], least recent first
    st = {'op': -1, 'key': None, 'moving': None, 'evicted': None, 'min': 0, 'ret': '', 'c': None, 'chg': ''}
    results, frames = [], []
    # The chart's history: each key's count and min_count after every finished call (the first entry: before any).
    done = []
    snapshot = lambda: {'min': st['min'], **{f'k{k}': counts.get(k, 0) for k in CHART_KEYS}}

    def emit(line, message):
        # Every key where it is drawn: in its row; one moving between rows sits above the end of its old row; one
        # being evicted keeps its place at the front of its row until it is gone.
        ids, texts, xs, ys = [], [], [], []
        for c in sorted(groups):
            row = list(groups[c])
            if st['evicted'] is not None and st['evicted'][1] == c:
                row = [st['evicted'][0], *row]
            for i, k in enumerate(row):
                ids.append(f'k{k}');texts.append(f'{k}:{vals.get(k, st["evicted"][2] if st["evicted"] and st["evicted"][0] == k else "")}')
                xs.append(round(KEY_X0 + i * KEY_PITCH, 3));ys.append(row_y(c))
        if st['evicted'] is not None and st['evicted'][1] not in groups:
            k, c, v = st['evicted']
            ids.append(f'k{k}');texts.append(f'{k}:{v}');xs.append(KEY_X0);ys.append(row_y(c))
        if st['moving'] is not None:
            k, c = st['moving']
            ids.append(f'k{k}');texts.append(f'{k}:{vals[k]}')
            xs.append(round(KEY_X0 + len(groups.get(c + 1, [])) * KEY_PITCH, 3));ys.append(round(row_y(c) + ROW_GAP / 2, 3))
        tone = ['pink' if st['evicted'] and i == f'k{st["evicted"][0]}' else 'gold' if st['key'] is not None and i == f'k{st["key"]}' else 'blue' for i in ids]
        keys = list(vals)
        frames.append({
            'line': line, 'message': message, 'op': st['op'], 'results': results + [''] * (len(OPS) - len(results)),
            'n': len(ids), 'ids': ids, 'texts': texts, 'xs': xs, 'ys': ys, 'tone': tone,
            'keys': keys, 'vals': [vals[k] for k in keys], 'counts': [counts.get(k, 0) for k in keys],
            'look': keys.index(st['key']) if st['key'] in vals else -1,
            'rowsUsed': [1 if c in groups else 0 for c in range(1, ROWS + 1)],
            'min': st['min'], 'ret': st['ret'],
            # The chart: entry j is the state after call j (0: before any), the call in progress live, the rest the same.
            'cur': len(done), 'chg': st['chg'],
            **{f'h{name}': [(done + [snapshot()])[min(j, len(done))][name] for j in range(len(OPS) + 1)] for name in ['min', *[f'k{k}' for k in CHART_KEYS]]},
            # What the code's conditions read, so the Code panel can mark them.
            'key': OPS[st['op']][1] if 0 <= st['op'] < len(OPS) else None, 'c': st['c'],
            'self': {'vals': keys, 'capacity': CAPACITY, 'min_count': st['min'], 'groups': {str(g): list(groups[g]) for g in sorted(groups)}},
        })

    def touch(key, after):
        emit(L('self._touch(key)', after), f'{key} was used: it moves up one count.')
        c = counts[key];st['c'] = c
        emit(L('c = self.counts[key]'), f'{key} has been used {c} time{"s" if c != 1 else ""}.')
        groups[c].remove(key);st['moving'] = (key, c)
        emit(L('del self.groups[c][key]'), f'{key} leaves the count-{c} group (O(1): an OrderedDict deletes by key).')
        empty = not groups[c]
        emit(L('if not self.groups[c]'), f'The count-{c} group is ' + ('now empty.' if empty else f'not empty: {", ".join(map(str, groups[c]))} still in it.'))
        if empty:
            del groups[c]
            emit(L('del self.groups[c]', 'if not self.groups[c]'), f'The empty count-{c} group goes.')
            emit(L('if self.min_count == c'), f'min_count is {st["min"]}: ' + ('it was the lowest group, so the lowest is now one up.' if st['min'] == c else 'not this group, it stays.'))
            if st['min'] == c:
                st['min'] = c + 1
                st['chg'] = f'min_count {c} → {c + 1}: group {c} emptied'
                emit(L('self.min_count = c + 1'), f'min_count = {c + 1}.')
        counts[key] = c + 1
        st['chg'] = f'key {key}: {c} → {c + 1}  (+1)' + (st['chg'] and '; ' + st['chg'])
        emit(L('self.counts[key] = c + 1'), f'{key} has now been used {c + 1} times.')
        groups.setdefault(c + 1, []).append(key);st['moving'] = None
        emit(L('self.groups[c + 1][key] = None'), f'{key} goes to the end of the count-{c + 1} group: its most recent.')

    emit(L('self.min_count = 0'), f'LFUCache({CAPACITY}): no keys, no groups.')
    done.append(snapshot())
    for k, op in enumerate(OPS):
        name, key, val = op
        if k:
            done.append(snapshot())
        st.update(op=k, key=key, moving=None, evicted=None, ret='', c=None, chg='')
        if name == 'get':
            emit(L('def get'), f'{call(op)}.')
            if key not in vals:
                emit(L('if key not in self.vals'), f'{key} is not cached.')
                st['ret'] = '-1';results.append('-1')
                emit(L('return -1'), f'{call(op)} returns -1.' + (' Under LRU it would still be cached: 2 was used more recently than 1.' if key == 2 else ''))
                continue
            emit(L('if key not in self.vals'), f'{key} is cached.')
            touch(key, 'def get')
            st['ret'] = str(vals[key]);results.append(str(vals[key]))
            emit(L('return self.vals[key]'), f'{call(op)} returns {vals[key]}.')
        else:
            emit(L('def put'), f'{call(op)}.')
            if key in vals:
                emit(L('if key in self.vals'), f'{key} is cached: a new value, and it counts as a use.')
                vals[key] = val
                emit(L('self.vals[key] = value', 'if key in self.vals'), f'{key} now holds {val}.')
                touch(key, 'def put')
                st['ret'] = 'null';results.append('null')
                emit(L('return', 'if key in self.vals'), f'{call(op)} is done.')
                continue
            emit(L('if key in self.vals'), f'{key} is new.')
            full = len(vals) == CAPACITY
            emit(L('if len(self.vals) == self.capacity'), f'{len(vals)} of {CAPACITY} keys: ' + ('full, one must go.' if full else 'room left.'))
            if full:
                m = st['min'];old = groups[m].pop(0)
                st['evicted'] = (old, m, vals[old])
                st['chg'] = f'evict {old}: count {m} → 0  (−{m})'
                lru = 'LRU would evict ' + ('1 instead (least recent), though it was used three times.' if old == 2 else f'{old} too.')
                emit(L('old, _ = self.groups[self.min_count].popitem'), f'The least used keys are in the count-{m} group; its front, {old}, is the least recent of them: evict {old}. {lru}')
                empty = not groups[m]
                emit(L('if not self.groups[self.min_count]'), f'The count-{m} group is ' + ('now empty.' if empty else 'not empty.'))
                if empty:
                    del groups[m]
                    emit(L('del self.groups[self.min_count]'), f'The empty count-{m} group goes.')
                del vals[old]
                emit(L('del self.vals[old]'), f'{old} leaves vals.')
                del counts[old];st['evicted'] = None
                emit(L('del self.counts[old]'), f'{old} leaves counts: evicted.')
            vals[key] = val
            emit(L('self.vals[key] = value', 'del self.counts[old]'), f'{key} is stored with {val}.')
            counts[key] = 1
            st['chg'] = (st['chg'] + '; ' if st['chg'] else '') + f'key {key}: new, count 1'
            emit(L('self.counts[key] = 1'), f'{key} has been used once.')
            groups.setdefault(1, []).append(key)
            emit(L('self.groups[1][key] = None'), f'{key} joins the count-1 group, at its end.')
            st['chg'] += f'; min_count {st["min"]} → 1' if st['min'] != 1 else ''
            st['min'] = 1
            emit(L('self.min_count = 1'), 'min_count = 1: a new key is always the least used.')
            st['ret'] = 'null';results.append('null')
            emit(frames[-1]['line'], f'{call(op)} is done; put returns nothing (null).')
    done.append(snapshot())
    st.update(op=len(OPS), key=None, moving=None, evicted=None, ret='', chg='')
    emit(frames[-1]['line'], 'Done: every call in O(1). Key 1, used often, outlived 2, used once, though 2 was more recent.')
    assert results == EXPECTED, results
    return frames


CHART_KEYS = (1, 2, 3)
CHART_AT, CHART_SIZE, CHART_TOP = [-4.6, -7.8, 0], [9.6, 3.2], 4.5


def chart(c):
    """Counts over the run: a step line per key (+1 at each use, down to 0 when evicted) and min_count in gold, drawn
    up to the call in progress; a dot on it names the call's change."""
    cur = c('cur')
    n = 2 * len(OPS) + 1
    # Two points per call, (k, v_k) and (k + 1, v_k): steps with upright risers. A thick line draws a sharp turn as a
    # spike and a zero-length piece as a spike too, so the corners stay square and no two points coincide: where a
    # count stays the same, the point after the riser moves a hair right; past the call in progress the rest spread
    # along a sliver after it.
    e = 0.02
    def step(name, depth):
        h = c(name)
        k = "floor(i / 2)"
        same = f"(arrayAt({h}, {k}) == arrayAt({h}, max({k} - 1, 0)) ? {e} : 0)"
        return {'n': n, 'depth': depth,
                'xExpr': f"i > 2 * {cur} ? {cur} + {e} + (i - 2 * {cur}) * 0.002 : (mod(i, 2) == 0 ? {k} + {same} : {k} + 1)",
                'yExpr': f"arrayAt({h}, min({k}, {cur}))"}
    keys = {1: BLUE, 2: TEAL, 3: VIOLET}
    labels = ['start', *[f"{name} {key}" for name, key, _ in OPS]]
    return {
        'id': 'lfu-chart', 'type': 'chart', 'origin': CHART_AT, 'size': CHART_SIZE, 'xDomain': [-0.3, len(OPS) + 0.3], 'yDomain': [0, CHART_TOP],
        'axes': [{'ticks': len(OPS) + 1, 'labels': labels}, {'ticks': 5, 'title': 'count'}],
        'series': [
            # Lines that run along each other stand at different depths off the chart: seen at an angle they part.
            # min_count is the deepest and widest; each key a step nearer the viewer.
            {'id': 'min-count', 'label': 'min_count', 'color': '#8a7536', 'width': 6, **step('hmin', 0)},   # a darker gold, opaque: no overlap shading at its joins
            *[{'id': f'count-{k}', 'label': f'key {k}', 'color': hue, 'width': 2.5, **step(f'hk{k}', 0.25 * k)} for k, hue in keys.items()],
            # The call in progress, a dot along the top (what it changed is written above the chart).
            {'id': 'now', 'kind': 'points', 'color': '#ffffff', 'size': 8, 'n': 2, 'xExpr': cur, 'yExpr': str(CHART_TOP - 0.3)},
        ],
    }


def elements():
    c = lambda name: col(TABLE, name)
    at = lambda name: f"arrayAt({c(name)}, idx)"
    tone = f"equalText({at('tone')}, 'pink') ? '{PINK}' : (equalText({at('tone')}, 'gold') ? '{GOLD}' : '{BLUE}')"
    return [
        {'id': 'lfu-ops', 'type': 'graph', 'label': 'calls', 'lengthExpr': str(len(OPS)), 'valueExpr': f"arrayAt(dataTable('{INPUT}', 0, 'calls'), idx)",
         'positionExpr': [OPS_X, '4.75', '0'], 'nodeShape': 'rect', 'nodeWidth': OPS_W, 'nodeHeight': 0.55, 'nodeCornerRadius': 0.15,
         'valueLabel': 'inside', 'showIndices': False, 'axisLabels': 'plane',
         'colorExpr': f"idx == {c('op')} ? '{GOLD}' : (idx < {c('op')} ? '{DONE}' : '{GREY}')"},
        {'id': 'lfu-answers', 'type': 'graph', 'label': 'answers', 'lengthExpr': str(len(OPS)), 'valueExpr': at('results'),
         'positionExpr': [OPS_X, '4.0', '0'], 'nodeShape': 'rect', 'nodeWidth': OPS_W, 'nodeHeight': 0.45, 'nodeCornerRadius': 0.15,
         'valueLabel': 'inside', 'showIndices': False, 'axisLabels': 'plane',
         'colorExpr': f"equalText({at('results')}, '') ? '#1f262f' : (equalText({at('results')}, '-1') ? '#7a3550' : '#2c5a4c')"},
        note('lfu-calls-label', 'calls', [-5.05, 4.75, 0], '#8aa0b8', 12), note('lfu-returns-label', 'returns', [-5.05, 4.0, 0], '#8aa0b8', 12),
        # One row per use count, the lowest in use (min_count) in gold; a count with no keys, dim.
        {'id': 'lfu-rows', 'type': 'graph', 'label': 'self.groups: each row least recent first', 'labelSide': 'top', 'labelSize': 0.45,
         'labelPosition': [-2.35, round(row_y(ROWS) + 0.85, 3), 0], 'lengthExpr': str(ROWS),
         'valueExpr': "concat('used ', string(idx + 1), '×')", 'positionExpr': ['-4.35', f'{ROW_Y0} + idx * {ROW_GAP}', '0'],
         'nodeShape': 'rect', 'nodeWidth': 1.5, 'nodeHeight': 0.5, 'nodeCornerRadius': 0.12, 'valueLabel': 'inside', 'showIndices': False, 'axisLabels': 'plane',
         'colorExpr': f"idx + 1 == {c('min')} ? '{GOLD}' : (arrayAt({c('rowsUsed')}, idx) == 1 ? '{GREY}' : '#252d37')"},
        # The keys, each in the row of its count, least recent first: a use glides it up a row, to the end.
        {'id': 'lfu-keys', 'type': 'graph', 'label': 'keys', 'lengthExpr': c('n'), 'valueExpr': at('texts'), 'idExpr': at('ids'),
         'animateMoves': True, 'animationMs': 500, 'positionExpr': [at('xs'), at('ys'), '0'],
         'nodeShape': 'rect', 'nodeWidth': 1.45, 'nodeHeight': 0.62, 'nodeCornerRadius': 0.18, 'valueLabel': 'inside', 'showIndices': False, 'axisLabels': 'plane',
         'colorExpr': tone},
        {'id': 'lfu-vals', 'type': 'dict', 'itemType': 'number', 'label': 'self.vals', 'origin': [5.3, 1.6, 0], 'labelSide': 'left', 'cellSize': 1.1,
         'fontSize': 15, 'indexFontSize': 12, 'axisLabels': 'plane', 'labelSize': 0.45,
         'lengthExpr': f"arrayCount({c('keys')})", 'keyExpr': at('keys'), 'valueExpr': at('vals'), 'highlightExpr': f"idx == {c('look')}"},
        {'id': 'lfu-counts', 'type': 'dict', 'itemType': 'number', 'label': 'self.counts', 'origin': [5.3, -0.2, 0], 'labelSide': 'left', 'cellSize': 1.1,
         'fontSize': 15, 'indexFontSize': 12, 'axisLabels': 'plane', 'labelSize': 0.45,
         'lengthExpr': f"arrayCount({c('keys')})", 'keyExpr': at('keys'), 'valueExpr': at('counts'), 'highlightExpr': f"idx == {c('look')}"},
        {'id': 'lfu-min', 'type': 'expression_label', 'position': [5.6, -1.7, 0], 'textExpr': f"concat('self.min_count = ', string({c('min')}))"},
        {'id': 'lfu-returned', 'type': 'expression_label', 'position': [5.6, -2.9, 0], 'textExpr': f"equalText({c('ret')}, '') ? 'returns —' : concat('returns ', {c('ret')})"},
        chart(c),
        {'id': 'lfu-change', 'type': 'expression_label', 'position': [CHART_AT[0] + 0.4, CHART_AT[1] + CHART_SIZE[1] + 0.55, 0],
         'textExpr': f"equalText({c('chg')}, '') ? 'counts over the run: +1 per use, 0 when evicted' : {c('chg')}"},
    ]


def sections():
    s = SOURCE
    return [
        {'id': 'lfu-init', 'title': 'Values, counts, and a group per count', 'from': line_of(s, 'class LFUCache'), 'to': line_of(s, 'self.min_count = 0'),
         'hint': 'groups[c] holds the keys used c times, least recent first; min_count names the lowest group in use.'},
        {'id': 'lfu-touch', 'title': 'A use moves a key up one group', 'from': line_of(s, 'def _touch'), 'to': line_of(s, 'self.groups[c + 1][key] = None'),
         'hint': 'Out of group c, into the end of group c + 1; if group c empties and was the lowest, min_count goes up one.'},
        {'id': 'lfu-get', 'title': 'get: a hit is a use', 'from': line_of(s, 'def get'), 'to': line_of(s, 'return self.vals[key]')},
        {'id': 'lfu-put', 'title': 'put: evict the least used, oldest first', 'from': line_of(s, 'def put'), 'to': line_of(s, 'self.min_count = 1'),
         'hint': 'Full: pop the front of group min_count, the least recent of the least used. A new key starts at count 1, so min_count becomes 1.'},
    ]


def annotations():
    s = SOURCE
    return [
        {'name': 'LFUCache', 'text': 'Evicts the key used least often; among those, the least recently used. Every call is $O(1)$.',
         'concepts': {'main': 'dsa.lfu-cache', 'related': ['dsa.lru-cache', 'dsa.cache-eviction']}, 'see': {'file': 'lru-cache', 'label': 'the LRU cache it extends'}},
        {'name': 'groups', 'text': 'A group of keys per use count. Each group is an `OrderedDict`: it keeps insertion order (least recent first) and deletes any key in $O(1)$, as the LRU list does.'},
        {'name': 'min_count', 'text': 'The lowest count that has keys: eviction looks only at that group, so it never searches. It stays right without a search because the only calls are get and put: a use raises it by exactly 1 (the key that emptied its group is now one up), a new key sets it to 1. A `remove` could empty the lowest group with no key moving up, and then the next lowest would have to be searched for.'},
        {'name': 'counts', 'text': 'How many times each key has been used: which group it is in.'},
        {'name': '_touch', 'text': 'A use: move the key from group c to the end of group c + 1, and raise min_count if group c was the lowest and is now empty.'},
        {'name': 'capacity', 'text': 'How many keys fit. A new key when full makes one go.'},
        {'name': 'vals', 'text': 'Key → value. Lookups are $O(1)$; which key goes next is decided by `groups`.', 'concepts': {'main': 'dsa.hash-map'}},
        {'name': 'get', 'text': 'The value, or -1 if the key is not here. A hit counts as a use, so the key moves up a group.'},
        {'name': 'put', 'text': 'An existing key gets its new value and counts as a use. A new one first makes room if the cache is full.'},
        {'name': 'old', 'text': 'The evicted key: least used, and of those the least recently used.', 'concepts': {'main': 'dsa.cache-eviction'}},
        {'line': line_of(s, 'if self.min_count == c'), 'endLine': line_of(s, 'self.min_count = c + 1'), 'text': 'Its group was the lowest and is now empty. The key just moved to `c + 1`, so that is the new lowest.'},
        {'line': line_of(s, 'if len(self.vals) == self.capacity'), 'text': 'Make room before adding. Evicting after would throw out the new key itself: its count of 1 is often the lowest.'},
        {'line': line_of(s, 'popitem(last=False)'), 'text': '`popitem(last=False)` takes the oldest entry: the least recent key of the least used group.'},
        {'line': line_of(s, 'self.min_count = 1'), 'text': 'A new key has count 1, the lowest possible, so min_count is 1 again whatever it was.'},
    ]


def structure_lfu():
    """The two levels of self.groups: a defaultdict from use count to an OrderedDict of that count's keys, each in
    LRU order (a hash map threaded on a doubly linked list), with min_count naming the lowest."""
    group = lambda c, keys, tone=None: {'kind': 'list', 'id': f'g{c}', 'doubly': True, 'null': False, 'head': False, 'tail': False,
                                        'items': [{'id': f'k{k}', 'value': k} | ({'tone': tone} if tone and i == 0 else {}) for i, k in enumerate(keys)]}
    # The diagram's pointers can't reach into a nested list's cells without stretching its row: the evicted key is told
    # by its tone and the note.
    return {
        'title': 'self.groups = defaultdict(OrderedDict): count → its keys, least recent first',
        'layout': 'row', 'gap': 'lg', 'align': 'start',
        'items': [
            {'kind': 'value', 'id': 'min', 'label': 'self.min_count', 'value': 1, 'tone': 'warn'},
            {'kind': 'map', 'id': 'groups', 'label': 'self.groups  (defaultdict)', 'header': ['count', 'OrderedDict of keys'],
             'note': 'front = least recent: popitem(last=False) evicts it',
             'entries': [{'key': 1, 'value': group(1, [3], 'warn')}, {'key': 2, 'value': group(2, [2, 4])}, {'key': 5, 'value': group(5, [1])}]},
        ],
        'links': [{'id': 'lowest', 'from': 'min', 'to': 'groups.1.key', 'line': 'dashed', 'tone': 'warn', 'label': 'lowest'}],
        'caption': 'A dict by count, an OrderedDict per count: delete, append, pop the front, all O(1). A new count starts as an empty OrderedDict().',
    }


def recipe_lfu():
    return recipe('LFU cache in O(1): a group per use count', [
        {'title': 'Setup', 'text': 'vals · counts · groups[count] = OrderedDict · min_count'},
        {'title': 'Use a key (get hit, put update)', 'text': 'out of groups[c] · end of groups[c + 1] · c was min and now empty → min + 1', 'tone': 'accent'},
        {'title': 'put a new key when full', 'text': 'evict front of groups[min_count]', 'tone': 'good'},
        {'title': 'Then add it', 'text': 'count 1 · end of groups[1] · min_count = 1'},
        {'title': 'Why min_count never searches', 'text': 'only get and put: min goes up 1 or back to 1 · a remove would break it', 'tone': 'warn'},
    ], 'LRU inside each group, LFU across groups: the LRU idea, once per count.')


SCENE = 'lfu-cache'
# A follow-up scene (build.py FOLLOW_UPS): not a question of its own, since we found no recent first-hand reports of LFU
# asked on its own at the companies in the list; it comes up as LRU Cache's follow-up.
FOLLOW_UP = {'id': SCENE, 'after': 'lru-cache', 'short': 'LFU Cache', 'title': 'LFU Cache', 'lc': [(460, 'LFU Cache')], 'difficulty': 'Hard',
             'pattern': 'Hash map + a doubly linked list per use count',
             'why': 'The follow-up interviewers ask after LRU Cache: the same O(1) idea, with frequency on top of recency. We found no recent reports of it asked on its own at these companies, so it has no Asked-at table.',
             # The point the scene must make plain: why min_count is enough, and when it is not.
             'key_point': ('Why min_count needs no search', '''Eviction reads `groups[min_count]` and nothing else, so `min_count` must always name the lowest count in use. It never searches for it, because **the only operations are `get` and `put`**, and each one changes the lowest count in a way we can see:

- **A use** (a `get` hit or a `put` on a cached key) moves its key from count `c` to `c + 1`. If that empties group `c` and `c` was the lowest, the key that left is now in `c + 1`: the new lowest is `min_count + 1`, never further.
- **A new key** starts at count 1, the lowest possible: `min_count = 1`. Eviction only happens just before one, so it never needs the next count up either.

| call | groups | min_count |
| --- | --- | --- |
| put A, put B | {1: [A, B]} | 1 |
| get A, get B | {2: [A, B]}: no group 1 | 2 (group 1 emptied, B went to 2) |
| put C | evict A, then {1: [C], 2: [B]} | 1 (a new key) |

**This is why LFU has no `remove`.** A `remove(key)` could empty the lowest group with no key moving up and no new key coming in, and the next lowest count could be anywhere: `{1: [A], 50: [B]}`, remove A, and the minimum is 50. Finding it means a search: `min(self.groups)` looks at every group, O(n) in the worst case, or a sorted structure, O(log n). That is the extra complexity `remove` adds (the scene's remove step shows it). To keep `remove` O(1), put the groups themselves in a doubly linked list ordered by count, unlinking each group as it empties: the lowest is always the first group. That is LeetCode 432, All O(1) Data Structure.''')}


# The follow-up remove(key): the one place min_count can no longer follow along, so it must look for the lowest group.
REMOVE_SOURCE = """class LFUCache:
    # ... __init__, _touch, get and put as before ...

    def remove(self, key):
        if key not in self.vals:
            return
        c = self.counts.pop(key)
        del self.vals[key]
        del self.groups[c][key]
        if not self.groups[c]:
            del self.groups[c]
            if self.min_count == c:
                # No key moved up and none came in: the next count in use could be any of them.
                self.min_count = min(self.groups) if self.groups else 0   # O(groups), up to O(n)"""


def sections_remove():
    s = REMOVE_SOURCE
    return [
        {'id': 'lfu-rm-miss', 'title': 'A missing key: nothing to remove', 'from': line_of(s, 'class LFUCache'), 'to': line_of(s, 'return'),
         'hint': 'The cache holds only what vals holds: a key not there has no count and no group.'},
        {'id': 'lfu-rm-out', 'title': 'Out of vals, counts and its group', 'from': line_of(s, 'c = self.counts.pop(key)'), 'to': line_of(s, 'del self.groups[c][key]'),
         'hint': 'Three O(1) deletes: the count says which group the key is in, and an OrderedDict deletes any key.'},
        {'id': 'lfu-rm-min', 'title': 'The lowest group emptied: search for the next', 'from': line_of(s, 'if not self.groups[c]'), 'to': line_of(s, 'min(self.groups)'),
         'hint': 'No key moved up and none came in, so min_count cannot follow along: the next count in use could be any of them.',
         'prompt': 'Explain why remove, unlike get and put, has to search for the new min_count, what that costs, and how keeping the groups in a linked list by count makes it O(1).'},
    ]


def annotations_remove():
    s = REMOVE_SOURCE
    return [
        {'name': 'remove', 'text': 'Deletes a key: $O(1)$, except when it empties the lowest group, where finding the next lowest is $O(\\text{groups})$, up to $O(n)$.',
         'concepts': {'main': 'dsa.lfu-cache', 'related': ['dsa.cache-eviction']}, 'see': {'file': 'lfu-cache', 'label': 'the LFU cache it extends'}},
        {'name': 'counts', 'text': 'How many times each key has been used. `pop` reads the key\'s count, which names its group, and forgets it.'},
        {'name': 'groups', 'text': 'Count → an `OrderedDict` of the keys used that many times. Deleting a key from its group is $O(1)$.'},
        {'name': 'min_count', 'text': 'The lowest count in use: what eviction reads. get and put keep it right by +1 or a reset to 1; remove can leave a gap of any size below the next count.'},
        {'name': 'vals', 'text': 'Key → value.', 'concepts': {'main': 'dsa.hash-map'}},
        {'line': line_of(s, 'if self.min_count == c'), 'text': 'Only an emptied *lowest* group matters: emptying any other leaves min_count right.'},
        {'line': line_of(s, 'min(self.groups)'), 'text': '`min(self.groups)` looks at every count in use: $O(\\text{groups})$, up to $O(n)$. With the groups in a linked list ordered by count, the next lowest is the next node: $O(1)$ (LeetCode 432).'},
    ]


def structure_remove():
    """remove(3) on the run's final state: the lowest group empties, and min_count must jump past an unused count. Then
    the O(1) fix: the groups in a doubly linked list by count, so the next lowest is the next node."""
    def groups(sid, entries):
        return {'kind': 'map', 'id': sid, 'label': 'self.groups', 'header': ['count', 'keys'],
                'entries': [{'key': c, 'value': {'kind': 'list', 'id': f'{sid}-g{c}', 'doubly': True, 'null': False, 'head': False, 'tail': False,
                                                 'items': [{'id': f'k{k}', 'value': k} | ({'tone': tone} if tone else {}) for k, tone in keys]}}
                            for c, keys in entries]}
    bucket = lambda c, keys, tone=None: {'id': f'c{c}', 'fields': [{'name': 'count', 'value': c}, {'name': 'keys', 'value': keys}]} | ({'tone': tone} if tone else {})
    return {
        'title': 'remove(3): the lowest group empties, and no key moves up',
        'layout': 'column', 'gap': 'lg', 'align': 'center',
        'items': [
            {'kind': 'group', 'id': 'states', 'layout': 'row', 'items': [
                {'kind': 'group', 'id': 'before', 'frame': True, 'title': 'before remove(3)', 'layout': 'row', 'items': [
                    {'kind': 'value', 'id': 'min-before', 'label': 'self.min_count', 'value': 2, 'tone': 'warn'},
                    groups('g-before', [(2, [(3, 'bad')]), (4, [(1, None)])])]},
                {'kind': 'group', 'id': 'after', 'frame': True, 'title': 'after: min(self.groups)', 'layout': 'row', 'items': [
                    {'kind': 'value', 'id': 'min-after', 'label': 'self.min_count', 'value': 4, 'tone': 'good'},
                    groups('g-after', [(4, [(1, None)])])],
                 'note': 'count 3 has no keys: a search, O(groups), finds 4'},
            ]},
            {'kind': 'group', 'id': 'fix', 'frame': True, 'title': 'O(1) remove: the groups in a doubly linked list by count (LeetCode 432)', 'items': [
                {'kind': 'list', 'id': 'buckets', 'doubly': True, 'null': False, 'head': 'min', 'tail': False,
                 'items': [bucket(2, '3', 'muted'), bucket(4, '1', 'good')],
                 'note': 'group 2 empties: unlink it, and the head is the new lowest'}]},
        ],
        'links': [{'id': 'lowest', 'from': 'min-before', 'to': 'g-before.2.key', 'line': 'dashed', 'tone': 'warn', 'label': 'lowest'},
                  {'id': 'next-lowest', 'from': 'min-after', 'to': 'g-after.4.key', 'line': 'dashed', 'tone': 'good', 'label': 'found'}],
        'caption': 'get and put move min_count by +1 or back to 1; remove can leave a gap, so it searches, unless the groups are linked in count order.',
    }


def recipe_remove():
    return recipe('remove(key) on the LFU cache', [
        {'title': 'Missing key', 'text': 'not in vals → return'},
        {'title': 'Take it out', 'text': 'c = counts.pop(key) · del vals[key] · del groups[c][key]: O(1)'},
        {'title': 'Group c empty?', 'text': 'del groups[c]'},
        {'title': 'It was the lowest', 'text': 'min_count = min(groups): O(groups), up to O(n)', 'tone': 'accent'},
        {'title': 'O(1) instead', 'text': 'groups in a doubly linked list by count · unlink the empty one · head = lowest', 'tone': 'good'},
    ], 'Only remove can empty the lowest group with nothing moving up: that is where the search comes back.')


def at_frame(elements, frame):
    """Elements read at one frame of the run: a still picture, for a step without the slider."""
    return json.loads(json.dumps(elements).replace(', frame, ', f', {frame}, '))


def scene_parts(keep):
    """The LFU scene's code file, data tables and steps (problem, brute force, insight, the run, practice).
    keep: the elements every step shows."""
    frames = trace()
    evict = next(k for k, f in enumerate(frames) if 'popitem' in SOURCE.split('\n')[f['line'] - 1])
    file = {'id': 'lfu-cache', 'path': 'interview/lfu_cache.py', 'language': 'python', 'source': SOURCE,
            'sections': cover(SOURCE, sections()), 'annotations': hoverable(SOURCE, annotations()), 'structure': structure_lfu(), 'recipe': recipe_lfu(),
            'locations': [{'line': f['line'], 'scene': SCENE, 'step': 'run', 'snapshot': k, 'label': f"LFU · {f['message']}"} for k, f in enumerate(frames)]}
    data = {TABLE: frames, INPUT: [{'calls': [call(op) for op in OPS], 'expected': EXPECTED}]}
    run = elements()
    pick = lambda *ids: [e for e in run if e['id'] in ids]
    clear = [{'id': '*'}, {'type': 'slider'}]
    answers = {**pick('lfu-answers')[0], 'valueExpr': f"arrayAt(dataTable('{INPUT}', 0, 'expected'), idx)",
               'colorExpr': f"equalText(arrayAt(dataTable('{INPUT}', 0, 'expected'), idx), '-1') ? '#7a3550' : '#2c5a4c'"}
    still = {'position': [1.0, 0.9, 14.5], 'target': [1.0, 0.9, 0]}   # the steps without the run: no chart below
    steps = [
        {'id': 'problem', 'camera': still, 'title': 'The problem',
         'description': f'Capacity {CAPACITY}. get and put in O(1); when full, evict the key used the fewest times, and among those the least recent. A get hit and a put on a cached key each count as a use.',
         'prompt': 'Teach LeetCode 460 from these eight calls. Ask the learner to predict each answer, especially at put(3, 30): which key goes, and would LRU pick the same one? (LFU drops 2, used once; LRU would drop 1, the least recent.)',
         'remove': clear, 'add': [*keep, *at_frame(pick('lfu-ops', 'lfu-calls-label', 'lfu-returns-label'), 0), answers]},
        {'id': 'brute-force', 'camera': still, 'title': 'Brute force: count, then scan',
         'description': 'Keep each key\'s use count and the time of its last use. To evict, scan every key for the smallest count, the oldest last use among ties: O(n) per put that evicts.',
         'prompt': 'Have the learner write the brute force: vals, counts, and a last-use clock. Then ask what an eviction costs with a million keys, and what we would need to find the least used key without scanning.',
         'remove': clear, 'add': [*keep, *at_frame(pick('lfu-ops', 'lfu-vals', 'lfu-counts', 'lfu-calls-label'), evict),
                                  *[note(f'lfu-scan-{k}', text, [-0.9, 2.6 - 0.7 * k, 0], size=12) for k, text in enumerate([
                                      'put(3, 30), cache full:', 'scan every key for the least count', '1 → 3 uses, 2 → 1 use: evict 2', 'n keys → n checks per eviction'])],
                                  note('lfu-scan-4', 'Can every call be O(1)?', [-0.9, -0.5, 0], GOLD, 13)]},
        {'id': 'insight', 'camera': still, 'title': 'The insight: a group per count',
         'description': 'groups[c]: the keys used c times, least recent first. Evict the front of groups[min_count]: no search. min_count stays right because the only calls are get and put: a use raises it by at most 1, a new key resets it to 1. A remove would break this.',
         'prompt': 'Show the rows at the moment of eviction: the gold row is min_count, its front key is the one to evict. Ask how min_count can stay right without a search (it only rises by one, when its group empties because its key moved up one; a new key sets it back to 1). Then ask what would break if the cache also had remove(key): the lowest group could empty with no key moving up, so the next lowest is unknown. Make this point explicitly: it is why the O(1) design works.',
         'remove': clear, 'add': [*keep, *at_frame(pick('lfu-ops', 'lfu-rows', 'lfu-keys', 'lfu-min', 'lfu-calls-label'), evict),
                                  note('lfu-front', "↑ min_count's row: its front goes", [-1.4, -2.95, 0], GOLD, 12)]},
        {'id': 'run', 'title': 'Run it: counts and min_count',
         'description': 'Step through the eight calls: keys glide up a row per use; the chart below plots each key\'s count (+1 per use, 0 when evicted) and min_count in gold, with what each call changed written above it.',
         'descriptionExpr': col(TABLE, 'message'),
         'prompt': 'Step through. At each use, point at the +1 on the chart and the key moving up a row. At put(3, 30), ask which key goes and why min_count stays 1. At get(3), show min_count rising to 2 because group 1 emptied. Ask why min_count never needs a search.',
         'sliders': [{'id': 'frame', 'label': 'Execution state', 'min': 0, 'max': len(frames) - 1, 'step': 1, 'default': 0, 'reset': True}],
         'codeRef': {'file': 'lfu-cache', 'lineExpr': col(TABLE, 'line')},
         # Closer than the scene's run view: the rows, the dicts, the calls and the chart below fill it.
         'camera': {'position': [0.8, -2.2, 16.5], 'target': [0.8, -2.2, 0]},
         'remove': clear, 'add': [*keep, *run]},
        {'id': 'remove-problem', 'camera': still, 'title': 'Follow-up: add remove(key)',
         'description': f'Add a third call, remove(key): delete the key from the cache, or do nothing if it is not there. get and put stay O(1), and the next eviction must still drop the least used key. Here 1 has been used 4 times and 3 twice. Now call remove(3): what must change?',
         'prompt': 'State the follow-up before solving it: remove(key) deletes a key at any time, and evictions must stay correct. Ask the learner what remove(3) must change here (the value, the count, the group, and something else), and let them find out that min_count is the hard part. Do not reveal it.',
         'remove': clear, 'add': [*keep, *at_frame(pick('lfu-rows', 'lfu-keys', 'lfu-min'), len(frames) - 1),
                                  *[note(f'lfu-rq-{k}', text, [0.6, 5.4 - 0.78 * k, 0], size=12) for k, text in enumerate([
                                      'remove(key): delete it,', 'or do nothing if it is missing', 'get and put stay O(1)'])],
                                  note('lfu-rq-q', 'remove(3): what must change?', [0.6, 5.4 - 0.78 * 3, 0], GOLD, 13)]},
        {'id': 'remove', 'title': 'Solution: find the next lowest group',
         'description': 'remove(3) here empties group 2, the lowest, and no key moves up: the next lowest is 4, not 3. min_count can no longer follow along, so remove must look for it: min(self.groups), O(n). An O(1) remove needs more structure: the groups in a linked list by count.',
         'prompt': 'The extra complexity of remove: with only get and put, min_count changes by +1 (a use) or to 1 (a new key), so it never searches. remove(key) can empty the lowest group with no key moving up and none coming in, so the next lowest count could be any of them: min(self.groups) is O(number of groups), up to O(n). Ask the learner where the next lowest is after remove(3) here (4: counts 3 is empty), then how to make it O(1) again: keep the groups themselves in a doubly linked list ordered by count, unlinking a group when it empties; the lowest is always the first group (LeetCode 432).',
         'camera': still, 'codeRef': {'file': 'lfu-remove', 'line': REMOVE_SOURCE.split('\n').index(next(l for l in REMOVE_SOURCE.split('\n') if 'min(self.groups)' in l)) + 1},
         'remove': clear, 'add': [*keep, *at_frame(pick('lfu-rows', 'lfu-keys', 'lfu-min'), len(frames) - 1),
                                  *[note(f'lfu-rm-{k}', text, [0.6, 5.4 - 0.78 * k, 0], size=12) for k, text in enumerate([
                                      'remove(3): group 2 empties', 'no key moved up: min = ?', 'next in use is 4, not 3', 'search: min(groups), O(n)'])],
                                  note('lfu-rm-fix', 'O(1): groups in a linked list', [3.9, 1.1, 0], GOLD, 12),
                                  note('lfu-rm-fix-2', 'by count (LeetCode 432)', [3.9, 0.05, 0], GOLD, 12)]},
        {'id': 'practice', 'title': 'Practice next',
         'description': 'LeetCode 460 LFU Cache from scratch, first with OrderedDict, then with a hand-made doubly linked list per count. Then add remove(key) and keep it O(1): the groups themselves in a linked list ordered by count, the idea of 432 All O(1) Data Structure.',
         'prompt': 'Suggest writing LFU twice: with defaultdict(OrderedDict), then without it (a doubly linked list per count, like the LRU\'s Node). Then LeetCode 432, which keeps buckets by count in a linked list so both min and max are O(1).',
         'remove': clear, 'add': [*keep]},
    ]
    remove = {'id': 'lfu-remove', 'path': 'interview/lfu_remove.py', 'language': 'python', 'source': REMOVE_SOURCE,
              'sections': cover(REMOVE_SOURCE, sections_remove()), 'annotations': hoverable(REMOVE_SOURCE, annotations_remove()),
              'structure': structure_remove(), 'recipe': recipe_remove()}
    return [file, remove], data, steps
