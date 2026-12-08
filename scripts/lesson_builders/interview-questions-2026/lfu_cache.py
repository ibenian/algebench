"""LFU Cache (LeetCode 460), the LRU Cache scene's follow-up step: the code, a recorded run, and what the step draws.

The calls are picked so LFU and LRU disagree: key 1 is used three times early, key 2 once just before 3 arrives. LRU
would evict 1 (least recent); LFU evicts 2 (least used). Each key sits in the row of its use count, least recent
first; a use moves it up a row, to the end. The lowest row in use is min_count: eviction takes the front of it.

Each frame records the line it ran (found by its text, never a number) and what the step draws.
"""
from lru_cache import BLUE, DONE, GOLD, GREY, PINK, TEAL, col, cover, hoverable, line_of, note, recipe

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
    st = {'op': -1, 'key': None, 'moving': None, 'evicted': None, 'min': 0, 'ret': ''}
    results, frames = [], []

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
            # What the code's conditions read, so the Code panel can mark them.
            'key': OPS[st['op']][1] if 0 <= st['op'] < len(OPS) else None,
            'self': {'vals': keys, 'capacity': CAPACITY, 'min_count': st['min']},
        })

    def touch(key, after):
        emit(L('self._touch(key)', after), f'{key} was used: it moves up one count.')
        c = counts[key]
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
                emit(L('self.min_count = c + 1'), f'min_count = {c + 1}.')
        counts[key] = c + 1
        emit(L('self.counts[key] = c + 1'), f'{key} has now been used {c + 1} times.')
        groups.setdefault(c + 1, []).append(key);st['moving'] = None
        emit(L('self.groups[c + 1][key] = None'), f'{key} goes to the end of the count-{c + 1} group: its most recent.')

    emit(L('self.min_count = 0'), f'LFUCache({CAPACITY}): no keys, no groups.')
    for k, op in enumerate(OPS):
        name, key, val = op
        st.update(op=k, key=key, moving=None, evicted=None, ret='')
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
            emit(L('self.counts[key] = 1'), f'{key} has been used once.')
            groups.setdefault(1, []).append(key)
            emit(L('self.groups[1][key] = None'), f'{key} joins the count-1 group, at its end.')
            st['min'] = 1
            emit(L('self.min_count = 1'), 'min_count = 1: a new key is always the least used.')
            st['ret'] = 'null';results.append('null')
            emit(frames[-1]['line'], f'{call(op)} is done; put returns nothing (null).')
    st.update(op=len(OPS), key=None, moving=None, evicted=None, ret='')
    emit(frames[-1]['line'], 'Done: every call in O(1). Key 1, used often, outlived 2, used once, though 2 was more recent.')
    assert results == EXPECTED, results
    return frames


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
         'colorExpr': f"{at('results')} == '' ? '#1f262f' : ({at('results')} == '-1' ? '#7a3550' : '#2c5a4c')"},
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
        {'id': 'lfu-returned', 'type': 'expression_label', 'position': [5.6, -2.9, 0], 'textExpr': f"{c('ret')} == '' ? '' : concat('returns ', {c('ret')})"},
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
        {'name': 'min_count', 'text': 'The lowest count that has keys: eviction looks only at that group, so it never searches.'},
        {'name': 'counts', 'text': 'How many times each key has been used: which group it is in.'},
        {'name': '_touch', 'text': 'A use: move the key from group c to the end of group c + 1, and raise min_count if group c was the lowest and is now empty.'},
        {'line': line_of(s, 'popitem(last=False)'), 'text': '`popitem(last=False)` takes the oldest entry: the least recent key of the least used group.'},
        {'line': line_of(s, 'self.min_count = 1'), 'text': 'A new key has count 1, the lowest possible, so min_count is 1 again whatever it was.'},
    ]


def recipe_lfu():
    return recipe('LFU cache in O(1): a group per use count', [
        {'title': 'Setup', 'text': 'vals · counts · groups[count] = OrderedDict · min_count'},
        {'title': 'Use a key (get hit, put update)', 'text': 'out of groups[c] · end of groups[c + 1] · c was min and now empty → min + 1', 'tone': 'accent'},
        {'title': 'put a new key when full', 'text': 'evict front of groups[min_count]', 'tone': 'good'},
        {'title': 'Then add it', 'text': 'count 1 · end of groups[1] · min_count = 1'},
    ], 'LRU inside each group, LFU across groups: the LRU idea, once per count.')


def step_parts():
    """The LFU step's code file, data tables and step (without its view, which lru_cache.steps adds)."""
    frames = trace()
    file = {'id': 'lfu-cache', 'path': 'interview/lfu_cache.py', 'language': 'python', 'source': SOURCE,
            'sections': cover(SOURCE, sections()), 'annotations': hoverable(SOURCE, annotations()), 'recipe': recipe_lfu(),
            'locations': [{'line': f['line'], 'scene': 'lru-cache', 'step': 'lfu', 'snapshot': k, 'label': f"LFU · {f['message']}"} for k, f in enumerate(frames)]}
    data = {TABLE: frames, INPUT: [{'calls': [call(op) for op in OPS], 'expected': EXPECTED}]}
    step = {
        'id': 'lfu', 'title': 'Follow-up: LFU instead of LRU',
        'description': 'Evict the key used least often, the least recent among ties. A group of keys per use count, each in LRU order, and the lowest count in use: every call stays O(1).',
        'descriptionExpr': col(TABLE, 'message'),
        'prompt': 'LeetCode 460, a common follow-up to LRU. Before playing, ask the learner which key LRU and which LFU would evict at put(3, 30) (LRU: 1, the least recent; LFU: 2, used once). Then step through: a use moves a key up one row; eviction takes the front of the min_count row; min_count rises only when its row empties, and a new key resets it to 1. Ask why min_count never needs a search.',
        'sliders': [{'id': 'frame', 'label': 'Execution state', 'min': 0, 'max': len(frames) - 1, 'step': 1, 'default': 0, 'reset': True}],
        'codeRef': {'file': 'lfu-cache', 'lineExpr': col(TABLE, 'line')},
        # Closer than the scene's run view: the rows, the dicts and the calls fill it.
        'camera': {'position': [1.2, 1.2, 11.5], 'target': [1.2, 1.2, 0]},
        'add': elements(),
    }
    return file, data, step
