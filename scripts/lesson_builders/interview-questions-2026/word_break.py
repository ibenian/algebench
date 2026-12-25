"""Word Break (LeetCode 139, 140): the steps of its scene, the code they run, and the recorded runs.

Two strings play the scene.

- "aaaab" with the words a, aa: no split exists, and plain recursion solves the same suffixes again and again (12 calls
  for 5 suffixes). The brute force and the memoized version run on it, drawn as their call trees.
- "catsanddog" with cat, cats, and, sand, dog: two sentences. The table, the longest-word limit, the trie and Word
  Break II run on it.

        c a t s a n d d o g          a word is a bar under the letters it covers; a sentence is a chain of bars
        |cat|sand   |dog  |          from position 0 to position 10
        |cats |and  |

A position is a place between letters: position i has i letters before it, so ok[i] stands on the line where s[:i] ends.
Each frame records the line it ran (found by its text, never a number) and what the step draws.
"""
from lru_cache import GOLD, PINK, TEAL, col, cover, hoverable, line_of, note, recipe
from serialize_tree import GAP, NODE, NODE_DONE, NODE_NOW, NODE_OVER, NODE_WAIT, RED, SOFT, TEXT, row, tree

SCENE = 'word-break'
S, WORDS = 'catsanddog', ['cat', 'cats', 'and', 'sand', 'dog']
SLOW, SLOW_WORDS = 'aaaab', ['a', 'aa']
N = len(S)
X0 = 1.8 - N / 2       # position 0; one unit a letter

BRUTE_SOURCE = """def word_break_brute(s, words):
    words = set(words)

    def splits(i):                          # can s[i:] be split?
        if i == len(s):
            return True                     # nothing left: it worked
        for j in range(i + 1, len(s) + 1):
            if s[i:j] in words and splits(j):
                return True
        return False

    return splits(0)
"""

MEMO_SOURCE = """from functools import cache


def word_break_memo(s, words):
    words = set(words)

    @cache                                  # each i is worked out once
    def splits(i):                          # can s[i:] be split?
        if i == len(s):
            return True
        for j in range(i + 1, len(s) + 1):
            if s[i:j] in words and splits(j):
                return True
        return False

    return splits(0)
"""

SOURCE = """def word_break(s, words):
    words = set(words)
    ok = [True] + [False] * len(s)          # ok[i]: s[:i] can be split
    for i in range(1, len(s) + 1):
        for j in range(i):
            if ok[j] and s[j:i] in words:
                ok[i] = True                # s[:j] splits, s[j:i] is a word
                break
    return ok[-1]
"""

LONGEST_SOURCE = """def word_break_longest(s, words):
    words = set(words)
    longest = max(map(len, words), default=0)
    ok = [True] + [False] * len(s)          # ok[i]: s[:i] can be split
    for i in range(1, len(s) + 1):
        for j in range(max(0, i - longest), i):
            if ok[j] and s[j:i] in words:
                ok[i] = True
                break
    return ok[-1]
"""

TRIE_SOURCE = """def word_break_trie(s, words):
    root = {}
    for word in words:
        node = root
        for ch in word:
            node = node.setdefault(ch, {})
        node['end'] = True                  # a word stops here

    ok = [True] + [False] * len(s)          # ok[j]: s[:j] can be split
    for j in range(len(s)):
        if not ok[j]:
            continue                        # no split gets here
        node = root
        for i in range(j, len(s)):
            node = node.get(s[i])
            if node is None:
                break                       # no word goes on like this
            if 'end' in node:
                ok[i + 1] = True            # s[j:i + 1] is a word
    return ok[-1]
"""

ALL_SOURCE = """from functools import cache


def word_break_all(s, words):
    words = set(words)

    @cache
    def sentences(i):                       # every way to split s[i:]
        if i == len(s):
            return ['']                     # one way: nothing left
        found = []
        for j in range(i + 1, len(s) + 1):
            if s[i:j] in words:
                for rest in sentences(j):
                    found.append(s[i:j] + (' ' + rest if rest else ''))
        return found

    return sentences(0)
"""


# ── The code, run on the strings the steps draw ──
def function(source, name):
    space = {}
    exec(source, space)   # our own source, above
    return space[name]


YES_NO = [(BRUTE_SOURCE, 'word_break_brute'), (MEMO_SOURCE, 'word_break_memo'), (SOURCE, 'word_break'),
          (LONGEST_SOURCE, 'word_break_longest'), (TRIE_SOURCE, 'word_break_trie')]
SENTENCES = ['cat sand dog', 'cats and dog']
for _source, _name in YES_NO:
    assert function(_source, _name)(S, WORDS) is True and function(_source, _name)(SLOW, SLOW_WORDS) is False
assert function(ALL_SOURCE, 'word_break_all')(S, WORDS) == SENTENCES

# Every place a word fits, with the lane its bar is drawn in: one lane is a sentence, the other joins it at 7.
LANE = {'cat': 0, 'sand': 0, 'dog': 0, 'cats': 1, 'and': 1}
BARS = [{'t': w, 'from': k, 'to': k + len(w), 'k': b, 'x': round(X0 + k + len(w) / 2, 3), 'lane': LANE[w]}
        for b, (k, w) in enumerate((k, w) for k in range(N) for w in WORDS if S.startswith(w, k))]
assert [(b['from'], b['t']) for b in BARS] == [(0, 'cat'), (0, 'cats'), (3, 'sand'), (4, 'and'), (7, 'dog')]
bar_of = {(b['from'], b['to']): b['k'] for b in BARS}
UNLIT, FOUND, LIT = range(3)          # a bar's state


# ── Plain recursion and its call tree ──
AHEAD, SOLVED, NOW, WAIT, AGAIN = range(5)
TONES = [NODE, NODE_DONE, NODE_NOW, NODE_WAIT, NODE_OVER]


def call_tree(memo):
    """The calls on SLOW in the order they are made: {i, t (the suffix asked about), up, x, y, again (asked before)}.
    With memo, one asked before makes no calls of its own. Places are those of the full tree, so the two compare."""
    calls, seen, leaf = [], set(), [0]

    def go(i, up, depth, drawn):
        again = i in seen
        seen.add(i)
        me = None
        if drawn:
            me = len(calls)
            calls.append({'i': i, 't': SLOW[i:], 'up': up, 'depth': depth, 'again': again})
        below = [i + len(w) for w in SLOW_WORDS if SLOW.startswith(w, i)]
        xs = [go(j, me, depth + 1, drawn and not (memo and again)) for j in below]
        if xs:
            x = sum(xs) / len(xs)
        else:
            x = leaf[0]
            leaf[0] += 1
        if drawn:
            calls[me]['x'] = x
        return x

    go(0, -1, 0, True)
    mid = (leaf[0] - 1) / 2
    return [{'t': c['t'], 'up': c['up'], 'x': round(1.8 + (c['x'] - mid) * 1.95, 3), 'y': round(4.5 - 1.25 * c['depth'], 3), 'i': c['i'], 'again': int(c['again'])} for c in calls]


FULL, KEPT = call_tree(False), call_tree(True)


def recursion_trace(source, slots, memo):
    """One frame as each call starts and one as it answers (a single one when no word starts its suffix)."""
    L = lambda text: line_of(source, text)
    frames, st = [], {'calls': [], 'callText': []}
    state, solved, waiting = [AHEAD] * len(slots), set(), []
    site = L('if s[i:j] in words and splits(j)')
    under = [[k for k, s in enumerate(slots) if s['up'] == p] for p in range(len(slots))]
    known = lambda: 'suffix' if len(solved) == 1 else 'suffixes'

    def emit(line, message, cur=-1, seen=0, cached=False):
        tone = [NOW if k == cur else WAIT if k in waiting else state[k] for k in range(len(slots))]
        frames.append({'line': line, 'message': message, 'tone': tone, 'seen': seen, 'suffixes': len({s['i'] for s in slots[:seen]}),
                       'from': slots[cur]['i'] if cur >= 0 else -1,
                       # The code's own i and j: a cached answer is read by the call above it, trying this suffix.
                       'i': slots[slots[cur]['up'] if cached else cur]['i'] if cur >= 0 else None, 'j': slots[cur]['i'] if cached else None, 'calls': list(st['calls']), 'callText': list(st['callText'])})

    def go(k, line):
        s = slots[k]
        text, again = s['t'], bool(s['again'])
        if memo and again:
            state[k] = AGAIN
            emit(site, f'"{text}" again. The cache has the answer, False, so nothing below it is called.', k, k + 1, cached=True)
            return
        st['calls'].append(line)
        st['callText'].append(f"splits({s['i']})")
        words = [w for w in SLOW_WORDS if text.startswith(w)]
        if not words:
            emit(L('return False'), f'No word starts "{text}": False.' + (' It has been worked out before.' if again else ''), k, k + 1)
        else:
            what = ' and '.join(f'"{w}"' for w in words)
            emit(L('for j in range(i + 1'), ('Start with the whole string. ' if s['up'] < 0 else f'"{text}" again: all of its work is done once more. ' if again else f'Can "{text}" be split? ')
                 + f'{what} can come first.', k, k + 1)
            waiting.append(k)
            for child in under[k]:
                go(child, site)
            waiting.remove(k)
            emit(L('return False'), f'Every start of "{text}" has failed: False.' + (' Keep that in the cache.' if memo else ''), k, max(under[k][-1] + 1, last_below(k) + 1))
        state[k] = AGAIN if again else SOLVED
        solved.add(s['i'])
        st['calls'].pop()
        st['callText'].pop()

    def last_below(k):
        return last_below(under[k][-1]) if under[k] else k

    emit(L('words = set(words)'), f'"{SLOW}" with the words {", ".join(SLOW_WORDS)}. Nothing covers the b, so the answer is False. '
         + ('This time each suffix is worked out once.' if memo else 'Watch how often the same suffix is asked about.'))
    go(0, L('return splits(0)'))
    suffixes = len({s['i'] for s in slots})
    emit(L('return splits(0)'), f'False, after {len(slots)} calls. ' + (f'Only {suffixes} did any work: one for each suffix.' if memo else f'There were only {suffixes} different suffixes to ask about.'), seen=len(slots))
    return frames


# ── The table ──
def table_trace(source, limited):
    """word_break: a frame for each slice looked up. A j with ok[j] false costs nothing, so it has no frame."""
    L = lambda text: line_of(source, text)
    longest = max(map(len, WORDS))
    ok, bars, lookups, frames = [True] + [False] * N, [UNLIT] * len(BARS), 0, []

    def emit(line, message, i=-1, j=-1, hit=0):
        lit = bar_of.get((j, i), -1) if hit else -1
        frames.append({'line': line, 'message': message, 'ok': ['T' if v else 'F' for v in ok], 'i': i, 'j': j, 'hit': hit, 'lookups': lookups,
                       'can': list(ok), 'low': max(0, i - longest) if limited and i > 0 else 0, 'bars': [LIT if k == lit else b for k, b in enumerate(bars)],
                       'piece': S[j:i] if j >= 0 else ''})

    emit(L('ok = [True]'), 'ok[0] is true: the empty string needs no words. Fill the rest from left to right.'
         + (f' The longest word has {longest} letters, so look back no further than that.' if limited else ''))
    for i in range(1, N + 1):
        for j in range(max(0, i - longest) if limited else 0, i):
            if not ok[j]:
                continue
            lookups += 1
            piece = S[j:i]
            if piece in WORDS:
                ok[i] = True
                emit(L('ok[i] = True'), f'"{piece}" is a word and ok[{j}] is true, so ok[{i}] is true. One way is enough: stop looking.', i, j, 1)
                bars[bar_of[(j, i)]] = FOUND
                break
            emit(L('if ok[j] and s[j:i] in words'), f'ok[{j}] is true, but "{piece}" is not a word.', i, j)
    emit(L('return ok[-1]'), f'ok[{N}] is true: the whole string can be split. {lookups} slices looked up.')
    assert ok[-1] == function(SOURCE, 'word_break')(S, WORDS)
    return frames


# ── The trie ──
def trie_slots():
    """The trie of WORDS in preorder: {t (a letter), up, x, y, end}, and each prefix's slot."""
    prefixes = sorted({w[:k] for w in WORDS for k in range(1, len(w) + 1)}, key=lambda p: (WORDS.index(next(w for w in WORDS if w[0] == p[0])), len(p)))
    firsts = list(dict.fromkeys(p[0] for p in prefixes))
    at = {'': 0} | {p: k + 1 for k, p in enumerate(prefixes)}
    out = [{'t': 'root', 'up': -1, 'x': 1.8, 'y': 2.0, 'end': 0}]
    for p in prefixes:   # no two words part after their first letter, so each first letter is one column
        out.append({'t': p[-1], 'up': at[p[:-1]], 'x': round(1.8 + (firsts.index(p[0]) - (len(firsts) - 1) / 2) * 2.1, 3), 'y': round(2.0 - 0.95 * len(p), 3), 'end': int(p in WORDS)})
    return out, at


TRIE, TRIE_AT = trie_slots()
assert len({(t['x'], t['y']) for t in TRIE}) == len(TRIE)


def trie_trace():
    """word_break_trie: from each position a split reaches, one frame per letter."""
    L = lambda text, after=None: line_of(TRIE_SOURCE, text, after)
    ok, frames, letters = [True] + [False] * N, [], 0

    def emit(line, message, j=-1, i=-1, prefix=None, miss=0):
        path = [TRIE_AT[prefix[:k]] for k in range(len(prefix) + 1)] if prefix is not None else []
        frames.append({'line': line, 'message': message, 'ok': ['T' if v else 'F' for v in ok], 'j': j, 'i': i, 'miss': miss, 'letters': letters,
                       'can': list(ok), 'at': path[-1] if path else -1, 'path': path})

    emit(L('ok = [True]'), 'The words share one trie: green ends a word. Start at position 0, which needs no words.')
    for j in range(N):
        if not ok[j]:
            continue
        node = ''
        for i in range(j, N):
            letters += 1
            if node + S[i] not in TRIE_AT:
                emit(L('break '), f'No word goes on with "{S[i]}" after "{node}": stop. No longer slice is looked at.', j, i, node, 1)
                break
            node += S[i]
            if node in WORDS:
                was = ok[i + 1]
                ok[i + 1] = True
                emit(L('ok[i + 1] = True'), f'"{node}" ends here, so position {i + 1} can be reached.' + (' It already could.' if was else ''), j, i, node)
            else:
                emit(L('node = node.get(s[i])'), (f'From position {j}: ' if i == j else '') + f'follow "{S[i]}".', j, i, node)
    emit(L('return ok[-1]'), f'Position {N} is reached: true. {letters} letters followed, and no slice was ever copied.')
    assert ok[-1] == function(TRIE_SOURCE, 'word_break_trie')(S, WORDS)
    return frames


# ── Every sentence ──
STOPS = [0, 3, 4, 7, 10]       # the positions sentences(i) is asked about


def all_trace():
    """word_break_all: a frame as each call starts, for the cached answer, for each word's sentences, and as each returns."""
    L = lambda text: line_of(ALL_SOURCE, text)
    frames, calls, texts, memo, waiting, bars, partial = [], [], [], {}, [], [UNLIT] * len(BARS), {}
    site = L('for rest in sentences(j)')
    quoted = lambda found: ' and '.join(f'"{f}"' for f in found)

    def lists():
        return [f'{i}:  ' + (' · '.join(memo[i]) if i in memo and memo[i] != [''] else '(nothing left)' if i in memo else
                             ' · '.join(partial[i]) + ' …' if partial.get(i) else '…' if i in waiting else '') for i in STOPS]

    def emit(line, message, cur=-1, lit=-1):
        frames.append({'line': line, 'message': message, 'cur': cur, 'calls': list(calls), 'callText': list(texts), 'lists': lists(),
                       'stop': [NOW if i == cur else SOLVED if i in memo else WAIT if i in waiting else AHEAD for i in STOPS],
                       'pos': [NOW if i == cur else SOLVED if i in memo else WAIT if i in waiting else AHEAD for i in range(N + 1)],
                       'bars': [LIT if k == lit else b for k, b in enumerate(bars)]})

    def go(i, line):
        calls.append(line)
        texts.append(f'sentences({i})')
        waiting.append(i)
        if i == N:
            memo[i] = ['']
            emit(L("return ['']"), 'Nothing is left, which is one way, not none: a list with one empty sentence.', i)
        else:
            words = [w for w in WORDS if S.startswith(w, i)]
            emit(L('for j in range(i + 1'), f'Every way to split "{S[i:]}": {quoted(words)} can come first.', i)
            partial[i] = []
            for w in sorted(words, key=len):
                j, bar = i + len(w), bar_of[(i, i + len(w))]
                if j in memo:
                    emit(site, f'After "{w}" comes "{S[j:]}" again. Its list is in the cache, so take it.', j, bar)
                else:
                    bars[bar] = LIT
                    go(j, site)
                bars[bar] = FOUND
                new = [w + (' ' + rest if rest else '') for rest in memo[j]]
                partial[i] += new
                emit(L('found.append('), f'Put "{w}" before ' + ('each sentence' if memo[j] != [''] else 'the empty sentence') + f' of position {j}: {quoted(new)}.', i, bar)
            memo[i] = partial[i]
        waiting.remove(i)
        calls.pop()
        texts.pop()

    emit(L('words = set(words)'), 'Now list every sentence. The same recursion on suffixes, but each call returns its sentences instead of yes or no.')
    go(0, L('return sentences(0)'))
    emit(L('return sentences(0)'), f'{len(memo[0])} sentences. "dog" was worked out once and used in both.')
    assert memo[0] == SENTENCES and sorted(memo) == STOPS
    return frames


BRUTE, MEMO, TABLE, LONGEST, TRIE_RUN, ALL = 'wb_brute', 'wb_memo', 'wb_table', 'wb_longest', 'wb_trie_run', 'wb_all'


# ── What the steps draw ──
LEGENDS = {'wb_key_brute': [('asked now', NODE_NOW), ('call waiting', NODE_WAIT), ('worked out', NODE_DONE), ('done again', NODE_OVER)],
           'wb_key_memo': [('asked now', NODE_NOW), ('call waiting', NODE_WAIT), ('worked out', NODE_DONE), ('from the cache', NODE_OVER)],
           'wb_key_table': [('the slice', NODE_NOW), ('ok[j]', NODE_WAIT), ('true / a word', NODE_DONE), ('not looked at', GAP)],
           'wb_key_trie': [('letter now', NODE_NOW), ('from j', NODE_WAIT), ('ends a word', NODE_DONE), ('no such branch', NODE_OVER)],
           'wb_key_all': [('current', NODE_NOW), ('waiting', NODE_WAIT), ('list ready', NODE_DONE), ('not asked yet', NODE)]}
HIT, WAITING = TEAL, PINK


def nodes(id, table, count, text, x, y, color, width, height=0.58, **rest):
    return {'id': id, 'type': 'graph', 'label': '', 'lengthExpr': count, 'valueExpr': text, 'itemType': 'string', 'positionExpr': [x, y, '0'],
            'nodeShape': 'rect', 'nodeWidth': width, 'nodeHeight': height, 'nodeCornerRadius': 0.15, 'valueLabel': 'inside', 'showIndices': False,
            'axisLabels': 'plane', 'colorExpr': color, **rest}


def legend(table):
    d = lambda c: f"dataTable('{table}', idx, '{c}')"
    return nodes('wb-legend', table, str(len(LEGENDS[table])), d('text'), '-2.1 + idx * 2.6', '-4.9', d('color'), 2.4, 0.5)


def label(id, text, position):
    return {'id': id, 'type': 'expression_label', 'position': position, 'textExpr': text}


def letters(y, color, table='wb_s', n=N):
    """The string, a letter between each two positions."""
    return row('wb-s', 's', str(n), f"dataTable('{table}', idx, 't')", y, n, size=1.0, codeSymbol='s', colorExpr=color) | {'focus': 'always'}


def ok_row(table, y, color):
    return row('wb-ok', 'ok', str(N + 1), f"arrayAt({col(table, 'ok')}, idx)", y, N + 1, size=1.0, codeSymbol='ok', colorExpr=color) | {'showIndices': True, 'focus': 'always'}


def bars(y, color):
    """The words where they fit, each as wide as its letters (a graph has one node width, so one graph per length)."""
    d = lambda n, c: f"dataTable('wb_bars{n}', idx, '{c}')"
    return [nodes(f'wb-bars-{n}', f'wb_bars{n}', str(sum(len(b['t']) == n for b in BARS)), d(n, 't'), d(n, 'x'), f"{y} - 0.75 * {d(n, 'lane')}", color(d(n, 'k')), n - 0.12, 0.6)
            for n in sorted({len(b['t']) for b in BARS})]


def bar_state(table):
    return lambda k: f"dataTable('wb_bar_tone', arrayAt({col(table, 'bars')}, {k}), 'c')"


def dictionary(y, color):
    return nodes('wb-words', 'wb_words', str(len(WORDS)), "dataTable('wb_words', idx, 't')", '-2.2 + idx * 2', str(y), color, 1.7)


def tree_elements(table, slots, key):
    c = lambda name: col(table, name)
    # The suffix asked about, lit in the string: what is before it is already taken.
    asked = f"{c('from')} >= 0 and idx >= {c('from')} ? '{GOLD}' : '{SOFT}'"
    return [letters(7.5, asked, 'wb_slow', len(SLOW)) | {'showIndices': True},
            tree('wb-tree', slots, f"dataTable('wb_tone', arrayAt({c('tone')}, idx), 'c')", count=c('seen'), width=1.45, height=0.62),
            label('wb-count', f"concat('calls: ', string({c('seen')}), '   different suffixes: ', string({c('suffixes')}))", [1.8, 5.7, 0]),
            {'id': 'wb-calls', 'type': 'stack', 'arrayLayout': 'horizontal', 'label': 'calls', 'itemType': 'text', 'origin': [-1.5, -2.9, 0], 'cellSize': 1.6,
             'showTop': False, 'containerColor': PINK, 'fontSize': 14, 'axisLabels': 'plane', 'color': PINK,
             'lengthExpr': f"arrayCount({c('callText')})", 'valueExpr': f"arrayAt({c('callText')}, idx)"},
            legend(key)]


def table_elements(table, limited=False):
    c = lambda name: col(table, name)
    i, j, hit = c('i'), c('j'), c('hit')
    true = f"equalText(arrayAt({c('ok')}, idx), 'T')"
    cell = f"idx == {i} ? ({hit} == 1 ? '{HIT}' : '{GOLD}') : (idx == {j} ? '{WAITING}' : ({true} ? '{HIT}' : '{SOFT}'))"
    out = f"{i} > 0 and idx < {c('low')} ? '{GAP}' : ({cell})" if limited else cell
    return [letters(4.4, f"idx >= {j} and idx < {i} ? ({hit} == 1 ? '{HIT}' : '{GOLD}') : '{SOFT}'"),
            ok_row(table, 2.6, out), *bars(1.0, bar_state(table)),
            label('wb-piece', f"{j} < 0 ? 's[j:i]: —' : concat('s[', string({j}), ':', string({i}), '] = ', {c('piece')}, {hit} == 1 ? '  ✓' : '  ✗')", [1.8, -1.0, 0]),
            dictionary(-2.2, f"equalText(dataTable('wb_words', idx, 't'), {c('piece')}) ? '{NODE_DONE}' : '{NODE}'"),
            label('wb-lookups', f"concat('slices looked up: ', string({c('lookups')}))", [1.8, -3.5, 0]), legend('wb_key_table')]


def trie_elements():
    c = lambda name: col(TRIE_RUN, name)
    i, j, miss = c('i'), c('j'), c('miss')
    here = f"idx == {c('at')}"
    return [letters(5.4, f"{i} < 0 ? '{SOFT}' : (idx == {i} ? ({miss} == 1 ? '{RED}' : '{GOLD}') : (idx >= {j} and idx < {i} ? '{WAITING}' : '{SOFT}'))"),
            ok_row(TRIE_RUN, 3.7, f"idx == {j} ? '{WAITING}' : (equalText(arrayAt({c('ok')}, idx), 'T') ? '{HIT}' : '{SOFT}')"),
            tree('wb-trie', 'wb_trie', f"{here} ? ({miss} == 1 ? '{NODE_OVER}' : '{NODE_NOW}') : (keyIndex({c('path')}, idx) >= 0 ? '{NODE_WAIT}' : (dataTable('wb_trie', idx, 'end') == 1 ? '{NODE_DONE}' : '{NODE}'))",
                 count=str(len(TRIE)), width=0.95, height=0.56),
            label('wb-letters', f"concat('letters followed: ', string({c('letters')}))", [1.8, -3.5, 0]), legend('wb_key_trie')]


def all_elements():
    c = lambda name: col(ALL, name)
    return [letters(5.2, f"'{SOFT}'"),
            row('wb-pos', 'position', str(N + 1), 'idx', 3.6, N + 1, size=1.0,
                colorExpr=f"dataTable('wb_light', arrayAt({c('pos')}, idx), 'c')") | {'itemType': 'number'},
            *bars(2.3, bar_state(ALL)),
            {'id': 'wb-lists-head', 'type': 'text', 'text': 'the sentences from each position on', 'position': [1.8, 0.7, 0], 'color': TEXT, 'fontSize': 12},
            nodes('wb-lists', 'wb_stops', str(len(STOPS)), f"arrayAt({c('lists')}, idx)", '1.8', '-0.45 - 0.76 * idx', f"dataTable('wb_tone', arrayAt({c('stop')}, idx), 'c')", 8.6, 0.62),
            legend('wb_key_all')]


# ── The Code panel: sections, hovers, illustrations ──
def cells(prefix, values, tones=None):
    return [{'id': f'{prefix}{k}', 'value': v, **({'tone': tones[k]} if tones and k in tones else {})} for k, v in enumerate(values)]


def position_graph():
    return {'kind': 'graph', 'id': 'g', 'label': 'positions, joined by words', 'directed': True,
            'nodes': [{'id': f'p{i}', 'label': str(i), **({'tone': 'accent'} if i in (0, N) else {})} for i in STOPS],
            'edges': [{'from': f"p{b['from']}", 'to': f"p{b['to']}", 'label': b['t'], 'tone': 'good' if b['lane'] == 0 else 'warn'} for b in BARS]}


def structure_insight():
    """The insight step's own illustration: a split is a path."""
    return {'title': 'A split is a path from 0 to 10', 'layout': 'column', 'gap': 'lg', 'align': 'center', 'items': [position_graph()],
            'caption': 'Each word is an arrow over its letters. Only positions 0, 3, 4, 7 and 10 can be reached. ok says which, and never how.'}


def sections_brute():
    s = BRUTE_SOURCE
    return [
        {'id': 'wb-b-setup', 'title': 'Words in a set', 'from': 1, 'to': line_of(s, 'words = set(words)'), 'hint': 'So that asking whether a slice is a word needs no search.'},
        {'id': 'wb-b-splits', 'title': 'Try every first word', 'from': line_of(s, 'def splits'), 'to': line_of(s, 'return False'),
         'hint': 'Take a word off the front, then ask the same question about the rest.',
         'prompt': 'Explain why the rest is described by one number, i, and what makes this version repeat work.'},
        {'id': 'wb-b-answer', 'title': 'Ask about the whole string', 'from': line_of(s, 'return splits(0)'), 'to': line_of(s, 'return splits(0)'), 'hint': 'Position 0: nothing taken yet.'},
    ]


def annotations_brute():
    s = BRUTE_SOURCE
    return [
        {'line': line_of(s, 'def word_break_brute'), 'text': 'Right, but exponential in the worst case: with $n$ letters `a`, a final `b` and the words `a`, `aa`, `aaa`, … there are $2^{n-1}$ ways to cut the letters `a`, and all of them are tried.',
         'concepts': {'main': 'dsa.word-break', 'related': ['dsa.backtracking', 'dsa.recursion']}, 'see': {'file': 'wb-memo', 'label': 'each suffix once'}},
        {'name': 'splits', 'text': 'Whether `s[i:]` can be split. The answer depends on `i` alone, not on the words taken before it.', 'concepts': {'main': 'dsa.recursion'}},
        {'line': line_of(s, 'if i == len(s)'), 'text': 'Nothing is left to split: every word taken on the way here fits.'},
        {'line': line_of(s, 'if s[i:j] in words'), 'text': 'The slice is checked first, so the recursion only follows real words.'},
    ]


def structure_brute():
    def drawn(k):
        s = FULL[k]
        below = [drawn(c) for c, t in enumerate(FULL) if t['up'] == k]
        return {'value': s['t'], **({'tone': 'bad'} if s['again'] else {}), **({'children': below} if below else {})}
    return {'title': 'word_break_brute: the same suffixes again (red)', 'layout': 'column', 'gap': 'lg', 'align': 'center',
            'items': [{'kind': 'tree', 'id': 'calls', 'label': f'the calls for "{SLOW}" with a, aa', 'root': drawn(0)}],
            'caption': f'{len(FULL)} calls, {len({s["i"] for s in FULL})} different suffixes. Each letter more multiplies the calls by about 1.6.'}


def recipe_brute():
    return recipe('Can it be split? Try every first word', [
        {'title': 'Nothing left', 'text': 'True', 'tone': 'good'},
        {'title': 'For each word at the front', 'text': 's[i:j] in words'},
        {'title': 'Ask about the rest', 'text': 'splits(j)', 'tone': 'accent'},
        {'title': 'No first word works', 'text': 'False: and it may be asked again', 'tone': 'bad'},
    ], 'How many different questions does it ask, and how many times?')


def sections_memo():
    s = MEMO_SOURCE
    return [
        {'id': 'wb-m-setup', 'title': 'Words in a set', 'from': line_of(s, 'def word_break_memo'), 'to': line_of(s, 'words = set(words)'), 'hint': 'And cache, imported from functools.'},
        {'id': 'wb-m-splits', 'title': 'The same recursion, remembered', 'from': line_of(s, '@cache'), 'to': line_of(s, 'return False'),
         'hint': 'One line more than the brute force: the answer for each i is kept.',
         'prompt': 'Explain why it is safe to keep the answer for i, and what the cost becomes.'},
        {'id': 'wb-m-answer', 'title': 'Ask about the whole string', 'from': line_of(s, 'return splits(0)'), 'to': line_of(s, 'return splits(0)'), 'hint': 'Position 0: nothing taken yet.'},
    ]


def annotations_memo():
    s = MEMO_SOURCE
    return [
        {'line': line_of(s, 'def word_break_memo'), 'text': 'Top-down dynamic programming: at most $n + 1$ suffixes, each trying up to $n$ ends, so $O(n^2)$ slices are looked up.',
         'concepts': {'main': 'dsa.memoization', 'related': ['dsa.dynamic-programming', 'dsa.word-break']}, 'see': {'file': 'wb', 'label': 'the same as a table'}},
        {'line': line_of(s, '@cache'), 'text': 'Keeps the result for each argument. Safe because `splits(i)` always gives the same answer: `s` and `words` do not change.', 'concepts': {'main': 'dsa.memoization'}},
        {'name': 'splits', 'text': 'Whether `s[i:]` can be split. It goes at most $n$ calls deep: fine for the 300 letters LeetCode allows, not for 10,000.', 'concepts': {'main': 'dsa.recursion'}},
    ]


def structure_memo():
    return {'title': 'word_break_memo: one answer per position', 'layout': 'column', 'gap': 'lg', 'align': 'center',
            'items': [{'kind': 'array', 'id': 's', 'label': 's', 'items': cells('c', SLOW)},
                      {'kind': 'map', 'id': 'cache', 'label': 'cache', 'header': ['i', 'can s[i:] be split?'],
                       'entries': [{'key': str(i), 'value': f'{SLOW[i:]}: False'} for i in reversed(range(len(SLOW)))]}],
            'caption': 'Filled from the end: the last suffix is answered first, and every other asks only about shorter ones.'}


def recipe_memo():
    return recipe('Remember each suffix', [
        {'title': 'Name the question', 'text': 'splits(i): can s[i:] be split?'},
        {'title': 'Asked before?', 'text': 'answer from the cache', 'tone': 'accent'},
        {'title': 'Else try every first word', 'text': 's[i:j] in words and splits(j)'},
        {'title': 'n + 1 questions, n ends each', 'text': 'O(n²) lookups', 'tone': 'good'},
    ], 'The answer depends on i alone, so one answer per i is enough.')


def sections_table():
    s = SOURCE
    return [
        {'id': 'wb-setup', 'title': 'What ok means', 'from': 1, 'to': line_of(s, 'ok = [True]'), 'hint': 'ok[i]: the first i letters can be split. ok[0] is true, for no letters need no words.'},
        {'id': 'wb-fill', 'title': 'Find a last word for every i', 'from': line_of(s, 'for i in range'), 'to': line_of(s, '  break'),
         'hint': 'Some j where the part before splits and the part after is a word.',
         'prompt': 'Explain why every ok[j] this needs is already final when i is worked out.'},
        {'id': 'wb-answer', 'title': 'The whole string', 'from': line_of(s, 'return ok[-1]'), 'to': line_of(s, 'return ok[-1]'), 'hint': 'The last entry covers every letter.'},
    ]


def annotations_table():
    s = SOURCE
    return [
        {'line': line_of(s, 'def word_break'), 'text': 'Bottom-up dynamic programming: $O(n^2)$ slices looked up, $O(n)$ extra space, no recursion. Copying and hashing a slice also costs its length.',
         'concepts': {'main': 'dsa.word-break', 'related': ['dsa.dynamic-programming']}, 'see': {'file': 'wb-longest', 'label': 'look back less far'}},
        {'name': 'ok', 'text': '`ok[i]`: can the first `i` letters be split? One entry more than there are letters.', 'concepts': {'main': 'dsa.dynamic-programming'}},
        {'name': 'words', 'text': 'A set: `in` hashes the slice once. In a list it would compare with every word.', 'concepts': {'main': 'dsa.hash-map'}},
        {'line': line_of(s, 'if ok[j] and'), 'text': '`ok[j]` first: when it is false, no slice is made at all.'},
        {'line': line_of(s, '  break'), 'text': 'One way is enough for yes or no. Counting the ways, or listing them, would have to go on.'},
    ]


def structure_table():
    ok = ['T' if i in STOPS else 'F' for i in range(N + 1)]
    return {'title': 'word_break: ok[7] from an earlier answer and one word', 'layout': 'column', 'gap': 'lg', 'align': 'center',
            'items': [{'kind': 'array', 'id': 's', 'label': 's', 'items': cells('c', S, {k: 'accent' for k in range(3, 7)})},
                      {'kind': 'array', 'id': 'ok', 'label': 'ok', 'indices': True, 'items': cells('o', ok, {3: 'good', 7: 'accent'})}],
            'ranges': [{'id': 'before', 'from': 's.c0', 'to': 's.c2', 'label': 'ok[3]: it splits', 'side': 'top', 'tone': 'good'},
                       {'id': 'word', 'from': 's.c3', 'to': 's.c6', 'label': 's[3:7]: a word', 'side': 'top', 'tone': 'accent'}],
            'links': [{'id': 'from', 'from': 'ok.o3', 'to': 'ok.o7', 'label': '+ sand', 'tone': 'accent'}],
            'caption': 'ok[i] is true when some ok[j] is true and s[j:i] is a word.'}


def recipe_table():
    return recipe('Word Break as a table', [
        {'title': 'ok[0] = True', 'text': 'no letters need no words', 'tone': 'good'},
        {'title': 'For i = 1 … n', 'text': 'does s[:i] split?'},
        {'title': 'Look for a last word', 'text': 'some j < i: ok[j] and s[j:i] in words', 'tone': 'accent'},
        {'title': 'Answer: ok[n]', 'text': 'O(n²) lookups · O(n) space', 'tone': 'good'},
    ], 'A string splits if it ends in a word and what comes before that word splits.')


def sections_longest():
    s = LONGEST_SOURCE
    return [
        {'id': 'wb-l-setup', 'title': 'The longest word', 'from': 1, 'to': line_of(s, 'ok = [True]'), 'hint': 'No slice longer than this can be a word.'},
        {'id': 'wb-l-fill', 'title': 'Look back that far', 'from': line_of(s, 'for i in range'), 'to': line_of(s, '  break'),
         'hint': 'Only the start of the inner loop changed.', 'prompt': 'Explain why skipping the earlier j can never lose an answer.'},
        {'id': 'wb-l-answer', 'title': 'The whole string', 'from': line_of(s, 'return ok[-1]'), 'to': line_of(s, 'return ok[-1]'), 'hint': 'As before.'},
    ]


def annotations_longest():
    s = LONGEST_SOURCE
    return [
        {'line': line_of(s, 'def word_break_longest'), 'text': 'With $L$ the longest word: at most $n \\cdot L$ slices, none longer than $L$. On LeetCode $n$ is up to 300 and $L$ up to 20.',
         'concepts': {'main': 'dsa.word-break', 'related': ['dsa.dynamic-programming']}, 'see': {'file': 'wb-trie', 'label': 'stop even sooner'}},
        {'name': 'longest', 'text': '`default=0` covers an empty dictionary, where `max` has nothing to compare.'},
        {'line': line_of(s, 'for j in range(max'), 'text': '`max(0, …)` keeps `j` inside the string while `i` is still small.'},
    ]


def structure_longest():
    ok = ['T' if i in STOPS else 'F' for i in range(N + 1)]
    return {'title': 'word_break_longest: only the last 4 positions matter', 'layout': 'column', 'gap': 'lg', 'align': 'center',
            'items': [{'kind': 'array', 'id': 'ok', 'label': 'ok, while i = 10', 'indices': True,
                       'items': cells('o', ok, {k: 'muted' for k in range(6)} | {7: 'good', 10: 'accent'})}],
            'ranges': [{'id': 'skip', 'from': 'ok.o0', 'to': 'ok.o5', 'label': 'too far back for any word', 'side': 'bottom'},
                       {'id': 'look', 'from': 'ok.o6', 'to': 'ok.o9', 'label': 'longest = 4', 'side': 'bottom', 'tone': 'good'}],
            'links': [{'from': 'ok.o7', 'to': 'ok.o10', 'label': '+ dog', 'tone': 'accent'}],
            'caption': 'A last word that started earlier would be longer than every word there is.'}


def recipe_longest():
    return recipe('Look back no further than a word', [
        {'title': 'longest = longest word', 'text': 'one pass over the dictionary'},
        {'title': 'For each i', 'text': 'j from i - longest to i - 1', 'tone': 'accent'},
        {'title': 'The same test', 'text': 'ok[j] and s[j:i] in words'},
        {'title': 'n · L lookups', 'text': 'in place of n²', 'tone': 'good'},
    ], 'One line changes, and a long string costs no more per letter than a short one.')


def sections_trie():
    s = TRIE_SOURCE
    return [
        {'id': 'wb-t-build', 'title': 'Put the words in a trie', 'from': 1, 'to': line_of(s, "node['end'] = True"), 'hint': 'A dict per node, a letter to the next node; "end" marks a whole word.'},
        {'id': 'wb-t-walk', 'title': 'Walk on from every reached position', 'from': line_of(s, 'ok = [True]'), 'to': line_of(s, 'ok[i + 1] = True'),
         'hint': 'Forwards this time: from j, mark every position where a word ends.',
         'prompt': 'Explain why the walk may stop at the first letter with no branch, and why positions with ok[j] false are skipped.'},
        {'id': 'wb-t-answer', 'title': 'The whole string', 'from': line_of(s, 'return ok[-1]'), 'to': line_of(s, 'return ok[-1]'), 'hint': 'As before.'},
    ]


def annotations_trie():
    s = TRIE_SOURCE
    return [
        {'line': line_of(s, 'def word_break_trie'), 'text': 'At most $n \\cdot L$ letters followed, after building the trie once. No slice is copied or hashed, and a walk stops as soon as no word can continue.',
         'concepts': {'main': 'dsa.trie', 'related': ['dsa.word-break', 'dsa.dynamic-programming']}, 'see': {'file': 'wb-longest', 'label': 'with a set'}},
        {'name': 'root', 'text': 'The trie: words that start alike share their first nodes, as `cat` and `cats` do.', 'concepts': {'main': 'dsa.trie'}},
        {'line': line_of(s, "node['end'] = True"), 'text': 'The key `end` has three letters, so it can never be mistaken for a letter of a word.'},
        {'line': line_of(s, 'if not ok[j]'), 'text': 'A word that starts where no split ends is of no use.'},
        {'line': line_of(s, "if 'end' in node"), 'text': 'Do not stop here: a longer word may go on from this one.'},
    ]


def structure_trie():
    def drawn(k):
        below = [drawn(c) for c, t in enumerate(TRIE) if t['up'] == k]
        return {'value': TRIE[k]['t'], **({'tone': 'good'} if TRIE[k]['end'] else {}), **({'children': below} if below else {})}
    return {'title': 'word_break_trie: five words, one trie', 'layout': 'column', 'gap': 'lg', 'align': 'center',
            'items': [{'kind': 'tree', 'id': 'trie', 'label': 'green: a word ends here', 'root': drawn(0)}],
            'caption': 'From one position, a single walk down finds every word that starts there: c, a, t gives cat, and one more letter gives cats.'}


def recipe_trie():
    return recipe('Word Break with a trie', [
        {'title': 'Build the trie', 'text': 'one node per letter · mark where words end'},
        {'title': 'For each reached j', 'text': 'start at the root'},
        {'title': 'Follow s[j], s[j + 1], …', 'text': 'no branch → stop', 'tone': 'accent'},
        {'title': 'A word ends', 'text': 'mark the position after it: ok[i + 1] = True', 'tone': 'good'},
    ], 'The dictionary tells the walk when to stop.')


def sections_all():
    s = ALL_SOURCE
    return [
        {'id': 'wb-a-setup', 'title': 'Words in a set', 'from': line_of(s, 'def word_break_all'), 'to': line_of(s, 'words = set(words)'), 'hint': 'As in the yes-or-no version.'},
        {'id': 'wb-a-lists', 'title': 'The sentences of a suffix', 'from': line_of(s, '@cache'), 'to': line_of(s, 'return found'),
         'hint': 'Each word at the front goes before every sentence of what is left.',
         'prompt': 'Explain why nothing left must give one empty sentence and not an empty list.'},
        {'id': 'wb-a-answer', 'title': 'Of the whole string', 'from': line_of(s, 'return sentences(0)'), 'to': line_of(s, 'return sentences(0)'), 'hint': 'An empty list when there is no split.'},
    ]


def annotations_all():
    s = ALL_SOURCE
    return [
        {'line': line_of(s, 'def word_break_all'), 'text': 'LeetCode 140. The answer itself can hold $2^{n-1}$ sentences, so no method is fast on every input. The cache saves the repeated searching.',
         'concepts': {'main': 'dsa.word-break', 'related': ['dsa.memoization', 'dsa.backtracking']}, 'see': {'file': 'wb-memo', 'label': 'yes or no'}},
        {'name': 'sentences', 'text': 'Every way to split `s[i:]`, as strings. No way gives an empty list.', 'concepts': {'main': 'dsa.memoization', 'related': ['dsa.recursion']}},
        {'line': line_of(s, "return ['']"), 'text': 'One way to split nothing. With `[]` here the loop over the rests would never run, and no sentence would ever be built.'},
        {'line': line_of(s, 'found.append('), 'text': 'The space goes in only when something follows, so no sentence ends in one.'},
        {'name': 'found', 'text': 'Built from the end of the string backwards, so every list kept leads to the end. Building from the front can make huge lists for a string with no answer.'},
    ]


def structure_all():
    memo = {10: '(nothing left)', 7: 'dog', 4: 'and dog', 3: 'sand dog', 0: ' · '.join(SENTENCES)}
    return {'title': 'word_break_all: a list for every position', 'layout': 'column', 'gap': 'lg', 'align': 'center',
            'items': [position_graph(),
                      {'kind': 'map', 'id': 'memo', 'label': 'cache of sentences', 'header': ['i', 'every way to split s[i:]'],
                       'entries': [{'key': str(i), 'value': v, **({'tone': 'accent'} if i == 7 else {})} for i, v in memo.items()]}],
            'caption': 'Each path from 0 to 10 is a sentence. Both go through 7, so its list is made once and used twice.'}


def recipe_all():
    return recipe('Every sentence (Word Break II)', [
        {'title': 'sentences(i), remembered', 'text': 'every way to split s[i:]'},
        {'title': 'Nothing left', 'text': "['']: one empty sentence", 'tone': 'accent'},
        {'title': 'Each word at the front', 'text': 'put it before every sentence of the rest'},
        {'title': 'Return the list', 'text': 'as long as the answer: up to 2ⁿ⁻¹', 'tone': 'good'},
    ], 'The same recursion; a list in place of True and False.')


def steps(card_ids, keep):
    """The scene's steps: (codeFiles, data, steps). keep: elements every step shows."""
    brute, memo = recursion_trace(BRUTE_SOURCE, FULL, False), recursion_trace(MEMO_SOURCE, KEPT, True)
    table, longest, trie, every = table_trace(SOURCE, False), table_trace(LONGEST_SOURCE, True), trie_trace(), all_trace()
    full, short = table[-1]['lookups'], longest[-1]['lookups']
    clear = [{'id': '*'}, {'type': 'slider'}]
    slider = lambda trace: [{'id': 'frame', 'label': 'Execution state', 'min': 0, 'max': len(trace) - 1, 'step': 1, 'default': 0, 'reset': True}]
    data = {BRUTE: brute, MEMO: memo, TABLE: table, LONGEST: longest, TRIE_RUN: trie, ALL: every,
            'wb_full': FULL, 'wb_kept': KEPT, 'wb_trie': TRIE, 'wb_s': [{'t': ch} for ch in S], 'wb_slow': [{'t': ch} for ch in SLOW], 'wb_words': [{'t': w} for w in WORDS],
            **{f'wb_bars{n}': [b for b in BARS if len(b['t']) == n] for n in {len(b['t']) for b in BARS}},
            'wb_tone': [{'c': c} for c in TONES], 'wb_light': [{'c': c} for c in (SOFT, TEAL, GOLD, PINK)],
            'wb_bar_tone': [{'c': c} for c in (GAP, NODE_DONE, NODE_NOW)],
            **{k: [{'text': t, 'color': h} for t, h in v] for k, v in LEGENDS.items()}}
    at = lambda trace, step, name: [{'line': f['line'], 'scene': SCENE, 'step': step, 'snapshot': k, 'label': f"{name} · {f['message']}"} for k, f in enumerate(trace)]
    file = lambda id, name, source, secs, notes, struct, rec, **rest: {
        'id': id, 'path': f'interview/{name}.py', 'language': 'python', 'source': source, 'sections': cover(source, secs),
        'annotations': hoverable(source, notes), 'structure': struct, 'recipe': rec, **rest}
    files = [
        file('wb', 'word_break', SOURCE, sections_table(), annotations_table(), structure_table(), recipe_table(), locations=at(table, 'optimal', 'Table')),
        file('wb-brute', 'word_break_brute', BRUTE_SOURCE, sections_brute(), annotations_brute(), structure_brute(), recipe_brute(), locations=at(brute, 'brute-force', 'Brute force')),
        file('wb-memo', 'word_break_memo', MEMO_SOURCE, sections_memo(), annotations_memo(), structure_memo(), recipe_memo(), locations=at(memo, 'memo', 'Memoized')),
        file('wb-longest', 'word_break_longest', LONGEST_SOURCE, sections_longest(), annotations_longest(), structure_longest(), recipe_longest(), locations=at(longest, 'longest-word', 'Longest word')),
        file('wb-trie', 'word_break_trie', TRIE_SOURCE, sections_trie(), annotations_trie(), structure_trie(), recipe_trie(), locations=at(trie, 'trie', 'Trie')),
        file('wb-all', 'word_break_all', ALL_SOURCE, sections_all(), annotations_all(), structure_all(), recipe_all(), locations=at(every, 'all-sentences', 'All sentences')),
    ]
    side = lambda prefix, items, y, gap=0.8: [note(f'{prefix}-{i}', t, [1.8, round(y - gap * i, 3), 0], c, 12) for i, (t, c) in enumerate(items)]
    # What the code's conditions read that a run doesn't record, or records as the scene draws it (ok as T and F).
    names = lambda name, s, words: {'s': repr(s), 'words': repr(words), **({'ok': col(name, 'can')} if name in (TABLE, LONGEST, TRIE_RUN) else {})}
    follow = lambda name, file_id, entry=None: {'file': file_id, 'lineExpr': col(name, 'line'),
                                                'codeNames': names(name, *((SLOW, SLOW_WORDS) if name in (BRUTE, MEMO) else (S, WORDS))), **({'callsExpr': col(name, 'calls'), 'callEntryLine': entry} if entry else {})}
    plain = f"'{SOFT}'"
    # The insight's example: ok[7] from ok[3] and "sand".
    sand = next(b['k'] for b in BARS if b['t'] == 'sand')
    fixed_ok = row('wb-ok', 'ok', str(N + 1), "dataTable('wb_ok', idx, 't')", 2.6, N + 1, size=1.0, codeSymbol='ok',
                   colorExpr=f"idx == 7 ? '{GOLD}' : (idx == 3 ? '{PINK}' : (equalText(dataTable('wb_ok', idx, 't'), 'T') ? '{TEAL}' : '{SOFT}'))") | {'showIndices': True}
    data['wb_ok'] = [{'t': v} for v in table[-1]['ok']]
    steps = [
        {'id': 'problem', 'title': 'The problem',
         'description': 'Can the string be cut into words of the dictionary, using every letter (LC 139)? A word may be used more than once, and not every word has to be used.',
         'prompt': 'Teach LeetCode 139 from this string. Have the learner cut it by hand and find both ways: cat sand dog, cats and dog. Ask what happens after "cat" and after "cats". Then ask for "catsandog" with the same words: every cut fails, one letter short. Agree on the details: words may repeat, the answer is only yes or no.',
         'remove': clear, 'add': [*keep, letters(4.4, plain), dictionary(2.6, f"'{NODE}'"),
                                  *side('wb-q', [('word_break(s, words) → True or False', TEXT), ('every letter is used; a word may be used again', TEXT),
                                                 ('Where would you cut first?', GOLD)], 0.9)]},
        {'id': 'brute-force', 'title': 'Brute force first',
         'description': 'Take a word off the front and ask the same question about the rest. The worst strings almost work: here the same suffixes are asked about again and again, and the calls grow exponentially.',
         'descriptionExpr': col(BRUTE, 'message'),
         'prompt': f'Step through. Each box is a call, named by the suffix it asks about. Before each red box, ask where that suffix was seen before. At the end compare {len(FULL)} calls with {len({s["i"] for s in FULL})} different suffixes, and ask how the calls grow when one more a is put in front (like Fibonacci).',
         'sliders': slider(brute), 'codeRef': follow(BRUTE, 'wb-brute', line_of(BRUTE_SOURCE, 'def splits')),
         'remove': clear, 'add': [*keep, *tree_elements(BRUTE, 'wb_full', 'wb_key_brute')]},
        {'id': 'memo', 'title': 'Remember each suffix',
         'description': 'The answer for a suffix never changes, so keep it. Each suffix is worked out once and tries at most n ends: O(n²) slices looked up.',
         'descriptionExpr': col(MEMO, 'message'),
         'prompt': 'Step through. Ask why the answer for "ab" cannot depend on how we got there. Before each cached box, ask what the plain recursion would have done under it. Ask which suffix is answered first (the shortest), and let that lead to filling a table in that order without recursion.',
         'sliders': slider(memo), 'codeRef': follow(MEMO, 'wb-memo', line_of(MEMO_SOURCE, 'def splits')),
         'remove': clear, 'add': [*keep, *tree_elements(MEMO, 'wb_kept', 'wb_key_memo')]},
        {'id': 'insight', 'title': 'The insight',
         'description': 'Let ok[i] say whether the first i letters can be split. They can if they end in a word and the part before that word can: ok[7] is true because ok[3] is true and "sand" is a word.',
         'prompt': 'Each number is a position between letters, each bar a word where it fits. Ask the learner to follow the bars from 0 to 10. Ask which positions can be reached, and why 5 cannot. Then ask for the rule in words: some earlier ok[j] is true and s[j:i] is a word. Ask why the words used before position 3 do not matter.',
         'structure': structure_insight(), 'codeRef': {'file': 'wb', 'line': line_of(SOURCE, 'if ok[j] and')},
         'remove': clear, 'add': [*keep, letters(4.4, f"idx >= 3 and idx < 7 ? '{GOLD}' : '{SOFT}'"), fixed_ok, *bars(1.0, lambda k: f"{k} == {sand} ? '{NODE_NOW}' : '{NODE}'"),
                                  *side('wb-i', [('ok[7]: ok[3] is true, and s[3:7] = "sand" is a word', GOLD), ('ok[0] is true: no letters need no words', TEXT),
                                                 ('ok[i] looks only at earlier positions, so fill it left to right', TEXT)], -1.1)]},
        {'id': 'optimal', 'title': 'The optimal solution',
         'description': 'Fill ok from left to right. For each i, look for a j where ok[j] is true and s[j:i] is a word. O(n²) slices looked up, O(n) space.',
         'descriptionExpr': col(TABLE, 'message'),
         'prompt': 'Step through. Before each frame, ask which j are worth trying (the green ones) and what slice each gives. At i = 7 ask why the code stops at "sand" and never tries "and". At i = 9 ask how many slices were looked up and how many could have been a word at all: that leads to the follow-up.',
         'sliders': slider(table), 'codeRef': follow(TABLE, 'wb'), 'remove': clear, 'add': [*keep, *table_elements(TABLE)]},
        {'id': 'longest-word', 'title': 'Follow-up: stop at the longest word',
         'description': f'No word here has more than 4 letters, so a longer slice cannot be one. Look back at most 4 positions: {short} slices in place of {full}, and O(n · L) in general.',
         'descriptionExpr': col(LONGEST, 'message'),
         'prompt': f'Step through and compare with the step before: {short} slices looked up in place of {full}. The dark cells of ok are too far back. Ask why they can be skipped safely. Ask what the saving is for 300 letters and words of at most 20.',
         'sliders': slider(longest), 'codeRef': follow(LONGEST, 'wb-longest'), 'remove': clear, 'add': [*keep, *table_elements(LONGEST, limited=True)]},
        {'id': 'trie', 'title': 'Follow-up: a trie for the dictionary',
         'description': 'Put the words in a trie and walk it from every position a split reaches. One walk finds every word that starts there, and stops at the first letter no word goes on with.',
         'descriptionExpr': col(TRIE_RUN, 'message'),
         'prompt': 'Step through. Before each letter, ask whether the trie has a branch for it. After "cat" ends, ask why the walk goes on. When "and" reaches 7, ask why nothing changes. Then compare with the set: a slice is copied and hashed each time, the trie reads one letter more; the trie costs memory and code. Ask when it pays (many words, long common beginnings).',
         'sliders': slider(trie), 'codeRef': follow(TRIE_RUN, 'wb-trie'), 'remove': clear, 'add': [*keep, *trie_elements()]},
        {'id': 'all-sentences', 'title': 'Follow-up: every sentence (Word Break II)',
         'description': 'Return every sentence, not just yes (LC 140). Each suffix keeps the list of its sentences; a word at the front goes before each of them. The answer itself can be exponential.',
         'descriptionExpr': col(ALL, 'message'),
         'prompt': 'Step through. Ask what sentences(10) must return and why it is not an empty list. Before the cached frame, ask what is already known about "dog". Then ask why no method can always be fast (the answer can hold 2^(n-1) sentences), and why working on suffixes is safer than building sentences from the front ("aaa…ab": huge lists, no answer).',
         'sliders': slider(every), 'codeRef': follow(ALL, 'wb-all', line_of(ALL_SOURCE, 'def sentences')), 'remove': clear, 'add': [*keep, *all_elements()]},
        {'id': 'practice', 'title': 'Practice next',
         'description': 'LeetCode 139 from memory, then 140 (every sentence), 91 Decode Ways (count the splits), 2707 Extra Characters in a String (the fewest letters left over) and 472 Concatenated Words (Word Break on every word).',
         'prompt': 'Suggest 139 from memory, then 140, 91, 2707 and 472. For each, ask what the table holds at position i: yes or no, a list, a count, or a smallest number.',
         'remove': clear, 'add': [*keep, *side('wb-pr', [
             ('139 Word Break: this one, from memory', GOLD), ('140 Word Break II: a list per suffix', GOLD),
             ('91 Decode Ways: a count per position', TEXT), ('2707 Extra Characters: a minimum per position', TEXT),
             ('472 Concatenated Words: word break on each word', TEAL)], 3.6, 0.9)]},
    ]
    return files, data, steps
