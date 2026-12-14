"""Word Ladder (LeetCode 127): the steps of its scene, the code they run, and the recorded runs.

One word graph plays every step, though the problem never gives it: two words are joined when they differ in one
letter. Its columns are the ladder lengths from hit, so a BFS reads off the picture ring by ring.

    hit - hot - dot - dog - cog
              \\  |     |  /
                lot - log

- brute force: compare every pair of words to build the graph (n² pairs × L letters), then BFS on it.
- insight: never build it. A word's neighbours are made on the spot: each place, each letter, kept if it is a word.
- optimal: BFS level by level from begin, removing a word from the set when it is queued (the visited set).
- bidirectional: two searches, from both ends, always growing the smaller frontier; they meet in the middle.

Each frame records the line it ran (found by its text, never a number) and what the step draws.
"""
from string import ascii_lowercase

from lru_cache import BLUE, DONE, GOLD, GREY, PINK, TEAL, VIOLET, col, cover, hoverable, line_of, note, recipe

SCENE = 'word-ladder'
BEGIN, END = 'hit', 'cog'
WORDS = ['hot', 'dot', 'dog', 'lot', 'log', 'cog']
NODES = ['hit', 'hot', 'dot', 'lot', 'dog', 'log', 'cog']        # every word, begin first
XS = [-4.0, -1.1, 1.8, 4.7, 7.6]                                 # the columns: ladder length 1 to 5 from hit (centred on the camera)
SPOT = {'hit': (XS[0], 2.4), 'hot': (XS[1], 2.4), 'dot': (XS[2], 3.5), 'lot': (XS[2], 1.3),
        'dog': (XS[3], 3.5), 'log': (XS[3], 1.3), 'cog': (XS[4], 2.4)}
EXPECTED = 5
RED = '#e0645c'
TEXT = '#c9d4e2'


def one_apart(a, b):
    return sum(x != y for x, y in zip(a, b)) == 1


IDX = {w: i for i, w in enumerate(NODES)}
EDGES = [(a, b) for i, a in enumerate(NODES) for b in NODES[i + 1:] if one_apart(a, b)]
ADJ = [[IDX[b] for a, b in EDGES if a == w] for w in NODES]      # each edge once, from the word listed first
PAIRS = len(NODES) * (len(NODES) - 1) // 2

SOURCE = """from collections import deque
from string import ascii_lowercase


def ladder_length(begin, end, word_list):
    words = set(word_list)              # is it a word? O(1)
    if end not in words:
        return 0
    queue = deque([begin])
    steps = 1                           # words in the ladder so far
    while queue:
        for _ in range(len(queue)):     # one level: every word steps away
            word = queue.popleft()
            if word == end:
                return steps
            for i in range(len(word)):
                for c in ascii_lowercase:
                    nxt = word[:i] + c + word[i + 1:]
                    if nxt in words:
                        words.remove(nxt)   # reached: never queued twice
                        queue.append(nxt)
        steps += 1                      # the next level is one change further
    return 0                            # end never reached
"""

BRUTE_SOURCE = """from collections import deque


def one_apart(a, b):
    return sum(x != y for x, y in zip(a, b)) == 1


def ladder_length_brute(begin, end, word_list):
    words = [begin] + word_list
    adj = {w: [v for v in words if one_apart(w, v)] for w in words}   # every pair: n² · L
    dist = {begin: 1}
    queue = deque([begin])
    while queue:
        word = queue.popleft()
        if word == end:
            return dist[word]
        for v in adj[word]:
            if v not in dist:
                dist[v] = dist[word] + 1
                queue.append(v)
    return 0
"""

BIDIR_SOURCE = """from string import ascii_lowercase


def ladder_length_bidir(begin, end, word_list):
    if end not in word_list:
        return 0
    words = set(word_list) - {begin, end}   # reached by neither search yet
    front, back = {begin}, {end}
    steps = 1
    while front and back:
        if len(front) > len(back):
            front, back = back, front       # always grow the smaller side
        nxt = set()
        for word in front:
            for i in range(len(word)):
                for c in ascii_lowercase:
                    cand = word[:i] + c + word[i + 1:]
                    if cand in back:
                        return steps + 1    # the two searches meet
                    if cand in words:
                        words.remove(cand)
                        nxt.add(cand)
        front = nxt
        steps += 1
    return 0
"""


def run(source, name):
    space = {}
    exec(source, space)   # our own source, above
    return space[name](BEGIN, END, list(WORDS))


assert run(SOURCE, 'ladder_length') == run(BRUTE_SOURCE, 'ladder_length_brute') == run(BIDIR_SOURCE, 'ladder_length_bidir') == EXPECTED

TABLE, BIDIR, NODES_TABLE = 'wl_bfs', 'wl_bidir', 'wl_nodes'


def neighbours(word, i, words):
    """The words one letter from word at place i, in the order the loop over the letters finds them."""
    return [w for c in ascii_lowercase if (w := word[:i] + c + word[i + 1:]) in words]


def pattern(word, i):
    return word[:i] + '?' + word[i + 1:]


def bfs_trace():
    L = lambda text, after=None: line_of(SOURCE, text, after)
    words = list(WORDS)
    st = {'word': -1, 'nxt': -1, 'queue': [], 'done': [], 'steps': 0, 'try': '', 'result': ''}
    frames = []

    def emit(line, message):
        frames.append({'line': line, 'message': message, 'begin': BEGIN, 'end': END, 'word': st['word'], 'nxt': st['nxt'], 'queue': list(st['queue']),
                       'queueIdx': [IDX[w] for w in st['queue']], 'done': list(st['done']), 'words': list(words),
                       'steps': st['steps'], 'try': st['try'], 'result': st['result']})

    emit(L('words = set(word_list)'), f'{len(words)} words in a set: asking "is this a word?" costs O(1).')
    emit(L('if end not in words'), f'{END} is in the list, so a ladder may exist.')
    st['queue'] = [BEGIN]
    emit(L('queue = deque([begin])'), f'Start from {BEGIN}. The graph is never built: each word\'s neighbours are made when it is taken.')
    st['steps'] = 1
    emit(L('steps = 1'), f'A ladder of 1 word so far: {BEGIN} itself.')
    while True:
        emit(L('while queue'), f'Level {st["steps"]}: ' + ', '.join(st['queue']) + f', each {st["steps"]} word{"s" if st["steps"] != 1 else ""} into a ladder.')
        for _ in range(len(st['queue'])):
            word = st['queue'].pop(0)
            st.update(word=IDX[word], nxt=-1)
            if word == END:
                st['result'] = str(st['steps'])
                emit(L('return steps'), f'{word} is the end: the shortest ladder has {st["steps"]} words. BFS reaches each word first by a shortest path.')
                assert st['steps'] == EXPECTED
                return frames
            emit(L('word = queue.popleft()'), f'Take {word}. Not the end: make its neighbours.')
            for i in range(len(word)):
                st['try'] = pattern(word, i)
                found = neighbours(word, i, words)
                st['nxt'] = -1
                emit(L('nxt = word[:i]'), f'Change place {i + 1}, {st["try"]}: 26 letters, ' +
                     (f'{", ".join(found)} {"is a word" if len(found) == 1 else "are words"} not reached yet.' if found else 'no word left to reach.'))
                for w in found:
                    words.remove(w)
                    st['queue'].append(w)
                    st['nxt'] = IDX[w]
                    emit(L('words.remove(nxt)'), f'{w}: out of the set, into the queue. Removing it is the visited check: it can never be queued twice.')
            st['done'].append(IDX[word])
            st.update(nxt=-1, **{'try': ''})
        st['word'] = -1
        st['steps'] += 1
        emit(L('steps += 1'), f'Level done. Everything queued now is one change further: steps = {st["steps"]}.')


def bidir_trace():
    L = lambda text, after=None: line_of(BIDIR_SOURCE, text, after)
    words = [w for w in WORDS if w not in (BEGIN, END)]
    front, back = [BEGIN], [END]
    owner = [0] * len(NODES)            # 1: reached from begin, 2: from end
    owner[IDX[BEGIN]], owner[IDX[END]] = 1, 2
    side = [1]                          # which search the front belongs to
    st = {'word': -1, 'cand': -1, 'steps': 1, 'met': -1, 'result': ''}
    frames = []
    name = lambda s: BEGIN if s == 1 else END

    def emit(line, message):
        frames.append({'line': line, 'message': message, 'owner': list(owner), 'word': st['word'], 'cand': st['cand'], 'met': st['met'],
                       'front': list(front), 'back': list(back), 'words': list(words), 'steps': st['steps'], 'side': name(side[0]),
                       'result': st['result']})

    emit(L('words = set(word_list)'), f'{END} is a word. The middle words, {", ".join(words)}, are reached by neither search yet.')
    emit(L('front, back = {begin}, {end}'), f'Two searches: one from {BEGIN}, one from {END}.')
    while front and back:
        if len(front) > len(back):
            front, back = back, front
            side[0] = 3 - side[0]
            emit(L('front, back = back, front'), f'The {name(3 - side[0])} side has {len(back)} words, the {name(side[0])} side {len(front)}: grow the smaller one, from {name(side[0])}.')
        else:
            emit(L('if len(front) > len(back)'), f'Grow the side from {name(side[0])}: {", ".join(front)} ({len(front)} vs {len(back)}).')
        nxt = []
        for word in front:
            st.update(word=IDX[word], cand=-1)
            for i in range(len(word)):
                for c in ascii_lowercase:
                    cand = word[:i] + c + word[i + 1:]
                    if cand in back:
                        st.update(cand=IDX[cand], met=IDX[cand], result=str(st['steps'] + 1))
                        emit(L('return steps + 1'), f'{pattern(word, i)} gives {cand}, which the other search already reached: they meet. {st["steps"]} + 1 = {st["steps"] + 1} words.')
                        assert st['steps'] + 1 == EXPECTED
                        return frames
                    if cand in words:
                        words.remove(cand)
                        nxt.append(cand)
                        owner[IDX[cand]] = side[0]
                        st['cand'] = IDX[cand]
                        emit(L('nxt.add(cand)'), f'{word} → {cand} ({pattern(word, i)}): reached from {name(side[0])}.')
        front = nxt
        st.update(word=-1, cand=-1)
        st['steps'] += 1
        emit(L('steps += 1'), f'This side moved one change on: {", ".join(front) or "nothing"}. steps = {st["steps"]}.')
    return frames


# ── What the steps draw ──
def graph(color, edge_color='', edge_width='1.6', field='adj'):
    """The seven words where the run colours them, each pair one letter apart joined."""
    d = lambda c: f"dataTable('{NODES_TABLE}', idx, '{c}')"
    return {'id': 'wl-graph', 'type': 'graph', 'label': '', 'lengthExpr': str(len(NODES)), 'valueExpr': d('w'), 'itemType': 'string',
            'positionExpr': [d('x'), d('y'), '0'], 'nodeShape': 'rect', 'nodeWidth': 1.25, 'nodeHeight': 0.78, 'nodeCornerRadius': 0.3,
            'valueLabel': 'inside', 'showIndices': False, 'axisLabels': 'plane', 'colorExpr': color,
            'connectTo': {'indexExpr': d(field), 'pinned': True, 'arrow': False, 'color': '#7f93aa', 'widthExpr': edge_width,
                          **({'colorExpr': edge_color, 'highlightExpr': f"not equalText({edge_color}, '')"} if edge_color else {})}}


def words_array(id, label, table, field, origin, color=None, symbol=None):
    a = f"arrayAt({col(table, field)}, idx)"
    return {'id': id, 'type': 'array', 'itemType': 'text', 'label': label, 'labelSide': 'left', 'origin': origin, 'cellSize': 1.2, 'fontSize': 15,
            'axisLabels': 'plane', 'labelSize': 0.42, 'lengthExpr': f"arrayCount({col(table, field)})", 'valueExpr': a, 'showIndices': False,
            **({'color': color} if color else {}), **({'codeSymbol': symbol} if symbol else {})}


LEGENDS = {'wl_key_bfs': [('not reached', GREY), ('in the queue', PINK), ('taking now', GOLD), ('done', DONE)],
           'wl_key_bidir': [(f'reached from {BEGIN}', BLUE), (f'reached from {END}', VIOLET), ('growing from', GOLD), ('where they meet', TEAL)]}


def legend(table, y=-4.9):
    items = LEGENDS[table]
    return {'id': 'wl-legend', 'type': 'graph', 'label': '', 'lengthExpr': str(len(items)),
            'valueExpr': f"dataTable('{table}', idx, 'text')", 'itemType': 'string',
            'positionExpr': ['-2.25 + idx * 2.7', str(y), '0'], 'nodeShape': 'rect', 'nodeWidth': 2.5, 'nodeHeight': 0.5, 'nodeCornerRadius': 0.15,
            'valueLabel': 'inside', 'showIndices': False, 'axisLabels': 'plane', 'colorExpr': f"dataTable('{table}', idx, 'color')"}


def heads():
    return [note(f'wl-len-{k}', f'length {k + 1}', [x, 4.6, 0], '#8fa3ba', 11) for k, x in enumerate(XS)]


def touches(a, b):
    """An edge colour test: the edge between nodes a and b, stored once, from either end."""
    return f"((idx == {a} and to == {b}) or (idx == {b} and to == {a}))"


def bfs_elements():
    c = lambda name: col(TABLE, name)
    queued = f"keyIndex({c('queueIdx')}, idx) >= 0"
    done = f"keyIndex({c('done')}, idx) >= 0"
    color = f"idx == {c('word')} ? '{GOLD}' : ({done} ? '{DONE}' : ({queued} ? '{PINK}' : '{GREY}'))"
    edge = f"{touches(c('word'), c('nxt'))} ? '{GOLD}' : ''"
    return [
        graph(color, edge), *heads(),
        words_array('wl-words', 'words', TABLE, 'words', [-3.6, -1.3, 0], symbol='words'),
        words_array('wl-queue', 'queue', TABLE, 'queue', [-3.6, -2.5, 0], color=PINK, symbol='queue'),
        {'id': 'wl-word', 'type': 'expression_label', 'position': [6.4, -1.3, 0],
         'textExpr': f"{c('word')} < 0 ? 'word: —' : concat('word = ', dataTable('{NODES_TABLE}', {c('word')}, 'w'))"},
        {'id': 'wl-try', 'type': 'expression_label', 'position': [6.4, -2.2, 0],
         'textExpr': f"equalText({c('try')}, '') ? 'trying: —' : concat('trying: ', {c('try')})"},
        {'id': 'wl-steps', 'type': 'expression_label', 'position': [1.8, -3.7, 0],
         'textExpr': f"equalText({c('result')}, '') ? concat('steps = ', string({c('steps')})) : concat('shortest ladder: ', {c('result')}, ' words')"},
        legend('wl_key_bfs'),
    ]


def bidir_elements():
    c = lambda name: col(BIDIR, name)
    own = f"arrayAt({c('owner')}, idx)"
    color = (f"idx == {c('met')} ? '{TEAL}' : (idx == {c('word')} ? '{GOLD}' : "
             f"({own} == 1 ? '{BLUE}' : ({own} == 2 ? '{VIOLET}' : '{GREY}')))")
    edge = f"{touches(c('word'), c('cand'))} ? ({c('met')} >= 0 ? '{TEAL}' : '{GOLD}') : ''"
    return [
        graph(color, edge), *heads(),
        words_array('wl-front', 'front', BIDIR, 'front', [-3.6, -1.3, 0], color=GOLD, symbol='front'),
        words_array('wl-back', 'back', BIDIR, 'back', [-3.6, -2.5, 0], symbol='back'),
        {'id': 'wl-side', 'type': 'expression_label', 'position': [6.4, -1.3, 0], 'textExpr': f"concat('growing from ', {c('side')})"},
        {'id': 'wl-steps', 'type': 'expression_label', 'position': [1.8, -3.7, 0],
         'textExpr': f"equalText({c('result')}, '') ? concat('steps = ', string({c('steps')})) : concat('they meet: ', {c('result')}, ' words')"},
        legend('wl_key_bidir'),
    ]


# ── The Code panel: sections, hovers, illustrations ──
def sections():
    s = SOURCE
    return [
        {'id': 'wl-set', 'title': 'The words as a set', 'from': line_of(s, 'def ladder_length'), 'to': line_of(s, 'return 0', 'if end not in words'),
         'hint': 'A set answers "is this a word?" in O(1). No end word, no ladder.'},
        {'id': 'wl-start', 'title': 'Start from begin', 'from': line_of(s, 'queue = deque([begin])'), 'to': line_of(s, 'steps = 1')},
        {'id': 'wl-level', 'title': 'One level at a time', 'from': line_of(s, 'while queue'), 'to': line_of(s, 'return steps'),
         'hint': 'Everything in the queue when a level starts is the same number of changes from begin.'},
        {'id': 'wl-next', 'title': 'Make the neighbours', 'from': line_of(s, 'for i in range(len(word))'), 'to': line_of(s, 'queue.append(nxt)'),
         'hint': 'Each place, each letter: L × 26 tries, each a set lookup. Removing a word as it is queued is the visited set.',
         'prompt': 'Explain why the neighbours are made by changing letters instead of comparing with every word, and why the word is removed from the set when it is queued rather than when it is taken.'},
        {'id': 'wl-count', 'title': 'The next level', 'from': line_of(s, 'steps += 1'), 'to': line_of(s, 'return 0', 'steps += 1')},
    ]


def annotations():
    s = SOURCE
    return [
        {'name': 'ladder_length', 'text': 'BFS on a graph that is never built: a word\'s neighbours are made when it is taken. $O(n \\cdot L \\cdot 26)$ tries, each an $O(L)$ string.',
         'concepts': {'main': 'dsa.word-ladder', 'related': ['dsa.bfs', 'dsa.implicit-graph', 'dsa.visited-set']}},
        {'name': 'words', 'text': 'The words not reached yet. Removing one when it is queued marks it visited: the same set does both jobs.', 'concepts': {'main': 'dsa.visited-set'}},
        {'name': 'queue', 'text': 'The words reached but not yet taken, nearest first.', 'concepts': {'main': 'dsa.deque', 'related': ['dsa.bfs']}},
        {'name': 'steps', 'text': 'How many words the ladder has at this level. LeetCode counts words, not changes: hit → hot is 2.'},
        {'name': 'nxt', 'text': '`word` with letter `i` changed to `c`: a candidate neighbour, kept only if it is a word not reached yet.', 'concepts': {'main': 'dsa.implicit-graph'}},
        {'name': 'ascii_lowercase', 'text': "`'abcdefghijklmnopqrstuvwxyz'`: the 26 letters to try at each place."},
        {'line': line_of(s, 'for _ in range(len(queue))'), 'text': 'Only the words queued before this level began: the ones added meanwhile wait for the next level.'},
        {'line': line_of(s, 'if word == end'), 'text': 'BFS takes words in order of distance, so the first time it takes `end` is by a shortest ladder.', 'concepts': {'main': 'dsa.bfs'}},
        {'line': line_of(s, 'words.remove(nxt)'), 'text': 'Checked when queued, not when taken: a word is never in the queue twice. Two words can both lead to it in the same level.'},
    ]


def structure():
    levels = [['hit'], ['hot'], ['dot', 'lot'], ['dog', 'log'], ['cog']]
    level = lambda k, items: {'kind': 'set', 'id': f'l{k}', 'label': f'length {k + 1}', 'items': items} | ({'tone': 'accent'} if k == len(levels) - 1 else {})
    return {
        'title': 'ladder_length: BFS, one change further each level',
        'layout': 'row', 'gap': 'lg', 'align': 'center',
        'items': [level(k, items) for k, items in enumerate(levels)],
        'links': [{'from': f'l{k}', 'to': f'l{k + 1}', 'label': 'one letter'} for k in range(len(levels) - 1)],
        'caption': f'{END} is first reached at length {EXPECTED}: the shortest ladder, {BEGIN} → hot → dot → dog → {END}.',
    }


def recipe_bfs():
    return recipe('Word Ladder: BFS on the words', [
        {'title': 'Set', 'text': 'words = set(word_list) · end missing → 0'},
        {'title': 'Start', 'text': 'queue = [begin] · steps = 1'},
        {'title': 'Take each word of the level', 'text': 'end → return steps', 'tone': 'accent'},
        {'title': 'Neighbours', 'text': 'each place, each letter · a word → remove it, queue it'},
        {'title': 'Next level', 'text': 'steps += 1 · O(n · L · 26)', 'tone': 'good'},
    ], 'The graph is never built: the words one letter away are made on the spot.')


def sections_brute():
    s = BRUTE_SOURCE
    return [
        {'id': 'wl-b-apart', 'title': 'One letter apart?', 'from': line_of(s, 'from collections'), 'to': line_of(s, 'return sum(')},
        {'id': 'wl-b-build', 'title': 'Build the whole graph first', 'from': line_of(s, 'def ladder_length_brute'), 'to': line_of(s, 'adj = {'),
         'hint': 'Every word against every word: n² pairs, L letters each.',
         'prompt': 'Explain what building the graph costs for 5,000 words of 5 letters, and how much of that work the search actually uses.'},
        {'id': 'wl-b-bfs', 'title': 'Then a plain BFS', 'from': line_of(s, 'dist = {begin: 1}'), 'to': line_of(s, 'return 0'),
         'hint': 'dist doubles as the visited set.'},
    ]


def annotations_brute():
    s = BRUTE_SOURCE
    return [
        {'name': 'ladder_length_brute', 'text': 'Build the graph by comparing every pair of words, then BFS. Correct, but $O(n^2 \\cdot L)$ before the search starts.',
         'concepts': {'main': 'dsa.word-ladder', 'related': ['dsa.bfs', 'cs.time-complexity']}, 'see': {'file': 'word-ladder', 'label': 'without building the graph'}},
        {'name': 'one_apart', 'text': 'Do two words of the same length differ in exactly one place?'},
        {'name': 'adj', 'text': 'Every word → the words one letter from it. Most of the n² comparisons say no.'},
        {'name': 'dist', 'text': 'Word → its ladder length from begin. A word in it is visited.', 'concepts': {'main': 'dsa.visited-set'}},
        {'line': line_of(s, 'adj = {'), 'text': f'{len(NODES)} words: {PAIRS} pairs. 5,000 words of 5 letters: about 12.5 million pairs, 62 million letter checks.'},
    ]


def structure_brute():
    return {
        'title': 'ladder_length_brute: compare every pair first',
        'layout': 'row', 'gap': 'lg', 'align': 'center',
        'items': [
            {'kind': 'graph', 'id': 'g', 'label': 'one letter apart', 'nodes': NODES, 'edges': [[a, b] for a, b in EDGES]},
            {'kind': 'box', 'id': 'cost', 'title': f'{PAIRS} pairs checked', 'text': f'{len(EDGES)} are one letter apart', 'tone': 'bad'},
        ],
        'caption': 'Most comparisons find nothing, and the search may never visit most of the graph it paid for.',
    }


def recipe_brute():
    return recipe('Brute force: build the graph, then search', [
        {'title': 'Every pair', 'text': 'one_apart(w, v) for all w, v'},
        {'title': 'Graph', 'text': 'adj[w] = the words one letter away · O(n² · L)', 'tone': 'bad'},
        {'title': 'BFS', 'text': 'dist[begin] = 1 · first time at end → dist[end]', 'tone': 'good'},
    ], 'The search is fast; building the graph is not. Which neighbours does a word really have?')


def sections_bidir():
    s = BIDIR_SOURCE
    return [
        {'id': 'wl-d-start', 'title': 'Two searches', 'from': line_of(s, 'from string'), 'to': line_of(s, 'steps = 1'),
         'hint': 'One frontier from each end; the middle words are reached by neither yet.'},
        {'id': 'wl-d-pick', 'title': 'Grow the smaller side', 'from': line_of(s, 'while front and back'), 'to': line_of(s, 'front, back = back, front'),
         'hint': 'The cost of a round is the size of the frontier grown, so grow the smaller one.'},
        {'id': 'wl-d-grow', 'title': 'One level further, or meet', 'from': line_of(s, 'nxt = set()'), 'to': line_of(s, 'return 0', 'steps += 1'),
         'hint': 'A neighbour already in the other frontier joins the two halves of a ladder.',
         'prompt': 'Explain why meeting the other frontier gives a shortest ladder, and why two searches of depth d/2 cost far less than one of depth d.'},
    ]


def annotations_bidir():
    s = BIDIR_SOURCE
    return [
        {'name': 'ladder_length_bidir', 'text': 'BFS from both ends at once, growing the smaller frontier each round. With branching b and distance d, about $2 b^{d/2}$ words instead of $b^d$.',
         'concepts': {'main': 'dsa.bidirectional-bfs', 'related': ['dsa.bfs', 'dsa.word-ladder']}, 'see': {'file': 'word-ladder', 'label': 'one search'}},
        {'name': 'front', 'text': 'The level being grown this round, from whichever end is smaller.'},
        {'name': 'back', 'text': 'The other search\'s last level: a neighbour in it means the searches meet.'},
        {'name': 'words', 'text': 'The words neither search has reached: removing one marks it visited for both.', 'concepts': {'main': 'dsa.visited-set'}},
        {'name': 'cand', 'text': '`word` with one letter changed: a candidate, as in the one-sided search.'},
        {'line': line_of(s, 'if end not in word_list'), 'text': 'The back search starts from `end`, so it must be a word.'},
        {'line': line_of(s, 'return steps + 1'), 'text': '`steps` words lead to `word` on one side; `cand` on the other side completes the ladder.'},
    ]


def structure_bidir():
    s = lambda id, label, items, tone=None: {'kind': 'set', 'id': id, 'label': label, 'items': items} | ({'tone': tone} if tone else {})
    return {
        'title': 'ladder_length_bidir: two searches meet in the middle',
        'layout': 'row', 'gap': 'lg', 'align': 'center',
        'items': [s('b1', f'from {BEGIN}', [BEGIN]), s('b2', '1 change', ['hot']), s('b3', '2 changes', ['dot', 'lot'], 'accent'),
                  s('e2', '1 change back', ['dog', 'log'], 'accent'), s('e1', f'from {END}', [END])],
        'links': [{'from': 'b1', 'to': 'b2'}, {'from': 'b2', 'to': 'b3'}, {'from': 'b3', 'to': 'e2', 'label': 'dog → dot: meet', 'tone': 'good'},
                  {'from': 'e1', 'to': 'e2'}],
        'caption': 'Each side goes about half the distance. On a big dictionary the frontiers stay far smaller than one search\'s last level.',
    }


def recipe_bidir():
    return recipe('Bidirectional BFS', [
        {'title': 'Two frontiers', 'text': 'front = {begin} · back = {end}'},
        {'title': 'Pick', 'text': 'grow whichever is smaller'},
        {'title': 'Grow one level', 'text': 'a neighbour in back → meet: steps + 1', 'tone': 'accent'},
        {'title': 'Else', 'text': 'new words → the next front · steps += 1', 'tone': 'good'},
    ], 'Same answer as one BFS; far fewer words looked at when the graph branches a lot.')


def steps(card_ids, keep):
    """The scene's steps: (codeFiles, data, steps). keep: elements every step shows."""
    bfs, bidir = bfs_trace(), bidir_trace()
    clear = [{'id': '*'}, {'type': 'slider'}]
    slider = lambda trace: [{'id': 'frame', 'label': 'Execution state', 'min': 0, 'max': len(trace) - 1, 'step': 1, 'default': 0, 'reset': True}]
    hot = IDX['hot']
    # fromHot: only the edges at hot, each once (hit's row holds hit - hot; hot's row the words after it).
    at_hot = lambda w: [hot] if w == BEGIN else [IDX[b] for a, b in EDGES if a == w] if w == 'hot' else []
    data = {NODES_TABLE: [{'w': w, 'x': SPOT[w][0], 'y': SPOT[w][1], 'adj': ADJ[i], 'none': [], 'fromHot': at_hot(w)} for i, w in enumerate(NODES)],
            TABLE: bfs, BIDIR: bidir, **{k: [{'text': t, 'color': h} for t, h in v] for k, v in LEGENDS.items()}}
    ends = f"idx == 0 ? '{BLUE}' : (idx == {IDX[END]} ? '{VIOLET}' : '{GREY}')"
    files = [
        {'id': 'word-ladder', 'path': 'interview/word_ladder.py', 'language': 'python', 'source': SOURCE,
         'sections': cover(SOURCE, sections()), 'annotations': hoverable(SOURCE, annotations()), 'structure': structure(), 'recipe': recipe_bfs(),
         'locations': [{'line': f['line'], 'scene': SCENE, 'step': 'optimal', 'snapshot': k, 'label': f"BFS · {f['message']}"} for k, f in enumerate(bfs)]},
        {'id': 'word-ladder-brute', 'path': 'interview/word_ladder_brute.py', 'language': 'python', 'source': BRUTE_SOURCE,
         'sections': cover(BRUTE_SOURCE, sections_brute()), 'annotations': hoverable(BRUTE_SOURCE, annotations_brute()),
         'structure': structure_brute(), 'recipe': recipe_brute()},
        {'id': 'word-ladder-bidir', 'path': 'interview/word_ladder_bidir.py', 'language': 'python', 'source': BIDIR_SOURCE,
         'sections': cover(BIDIR_SOURCE, sections_bidir()), 'annotations': hoverable(BIDIR_SOURCE, annotations_bidir()),
         'structure': structure_bidir(), 'recipe': recipe_bidir(),
         'locations': [{'line': f['line'], 'scene': SCENE, 'step': 'bidirectional', 'snapshot': k, 'label': f"Bidirectional · {f['message']}"} for k, f in enumerate(bidir)]},
    ]
    side = lambda prefix, items, x=1.8, y=-0.9, gap=0.85: [note(f'{prefix}-{i}', t, [x, y - gap * i, 0], c, 12) for i, (t, c) in enumerate(items)]
    steps = [
        {'id': 'problem', 'title': 'The problem',
         'description': f'begin = {BEGIN}, end = {END}, words = {", ".join(WORDS)}. Change one letter at a time, and every word on the way must be in the list. How many words are in the shortest ladder (LC 127)? 0 if there is none.',
         'prompt': 'Teach LeetCode 127 from these words. Ask the learner for a ladder by hand, then whether it is the shortest, and what the words and the one-letter changes are in graph terms (words are nodes, a one-letter change is an edge). Point out that no edges are given.',
         'remove': clear, 'add': [*keep, graph(ends, field='none'), *heads(),
                                  *side('wl-q', [(f'begin = {BEGIN}   end = {END}', TEXT), (f'words: {"  ".join(WORDS)}', TEXT),
                                                 ('change one letter; every word must be in the list', TEXT),
                                                 ('Fewest words in a ladder?', GOLD)])]},
        {'id': 'brute-force', 'title': 'Brute force first',
         'description': f'Build the graph: compare every pair of words and join those one letter apart, then BFS. {len(NODES)} words make {PAIRS} pairs; 5,000 words of 5 letters make 12.5 million pairs, 62 million letter checks, before the search starts.',
         'prompt': 'Have the learner state the brute force and its cost, O(n²·L) to build the graph, then ask: for one word, what are the only words that could be its neighbours, and how many candidates are there?',
         'codeRef': {'file': 'word-ladder-brute', 'line': line_of(BRUTE_SOURCE, 'adj = {')},
         'remove': clear, 'add': [*keep, graph(ends), *heads(),
                                  *side('wl-b', [(f'every pair compared: {PAIRS} pairs, {len(EDGES)} edges', TEXT),
                                                 ('5,000 words: 12.5 million pairs × 5 letters', RED),
                                                 ('most pairs differ in more than one letter', TEXT),
                                                 ('Which words can be hot\'s neighbours at all?', GOLD)])]},
        {'id': 'insight', 'title': 'The insight',
         'description': 'A word\'s neighbours can be made, not searched for: change each place to each of 26 letters and keep what is in the word set. hot: ?ot gives dot and lot, h?t gives hit, ho? gives nothing. L × 26 lookups instead of n comparisons. And fewest changes means fewest edges: BFS.',
         'prompt': 'Show hot and its three neighbours. Ask how many candidates a word of length L has (25 · L), what each costs with a set (O(L) to build the string, O(1) to look up), and why BFS rather than DFS gives the fewest changes.',
         'codeRef': {'file': 'word-ladder', 'line': line_of(SOURCE, 'nxt = word[:i]')},
         'remove': clear, 'add': [*keep, *heads(),
                                  graph(f"idx == {hot} ? '{GOLD}' : (keyIndex([0, {IDX['dot']}, {IDX['lot']}], idx) >= 0 ? '{TEAL}' : '{GREY}')", field='fromHot'),
                                  *side('wl-i', [('?ot: aot, bot, … dot ✓ … lot ✓ … zot', TEAL), ('h?t: hit ✓ (begin)   ho?: no word', TEAL),
                                                 ('3 places × 26 letters, each a set lookup', TEXT),
                                                 ('fewest changes = fewest edges: BFS', GOLD)])]},
        {'id': 'optimal', 'title': 'The optimal solution',
         'description': 'BFS from begin, one level at a time, making each word\'s neighbours as it is taken. A word leaves the set when it is queued, so it is never queued twice. The level at which end is taken is the answer. O(n · L · 26) lookups.',
         'descriptionExpr': col(TABLE, 'message'),
         'prompt': 'Step through. At each level, ask the learner to predict which words join the queue. When log is taken and finds nothing, ask why cog is not queued again. At the end, ask why the first time cog is taken is the shortest ladder.',
         'sliders': slider(bfs), 'codeRef': {'file': 'word-ladder', 'lineExpr': col(TABLE, 'line')},
         'remove': clear, 'add': [*keep, *bfs_elements()]},
        {'id': 'bidirectional', 'title': 'Follow-up: search from both ends',
         'description': f'Search from {BEGIN} and from {END} at once, always growing the smaller frontier. They meet when a word one side makes is already in the other side\'s frontier. Each goes about half the distance, so far fewer words are made on a big dictionary.',
         'descriptionExpr': col(BIDIR, 'message'),
         'prompt': 'Step through. When the sides swap, ask why the smaller frontier is grown. At the meeting, ask the learner to put the ladder together from both halves, and why the count is steps + 1. Then ask about Word Ladder II (LC 126): what must be kept to list every shortest ladder (each word\'s parents in the BFS).',
         'sliders': slider(bidir), 'codeRef': {'file': 'word-ladder-bidir', 'lineExpr': col(BIDIR, 'line')},
         'remove': clear, 'add': [*keep, *bidir_elements()]},
        {'id': 'practice', 'title': 'Practice next',
         'description': 'LeetCode 127 Word Ladder, then 433 Minimum Genetic Mutation (the same with 8-letter genes over A, C, G, T), 752 Open the Lock (a lock\'s wheels as the letters), then 126 Word Ladder II (every shortest ladder). Also try wildcard buckets: group the words by h*t patterns once, instead of trying 26 letters.',
         'prompt': 'Suggest 127, then 433 and 752 (same implicit-graph BFS), then 126 Word Ladder II. Ask the learner to write the wildcard-bucket version and compare its cost with trying 26 letters.',
         'remove': clear, 'add': [*keep, *side('wl-pr', [
             ('127 Word Ladder: this one, from memory', GOLD), ('433 Minimum Genetic Mutation: A, C, G, T', GOLD),
             ('752 Open the Lock: wheels instead of letters', TEXT), ('126 Word Ladder II: every shortest ladder', TEXT),
             ('Also: wildcard buckets (h*t) instead of 26 letters', TEAL)], y=3.6, gap=0.9)]},
    ]
    return files, data, steps
