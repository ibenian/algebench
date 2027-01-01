"""Subarray Sum Equals K and its relatives (LeetCode 560, 325, 974): the steps of the subarray-sum-k scene, the code
they run, and the recorded runs.

- Six numbers, one of them negative, and k = 3: every start and end, a sliding window (which misses two of the six
  answers), every pair of prefix sums, and one pass with a map of the prefix sums seen.
- The window again on six positive numbers, where it is right and needs no memory.
- The longest such subarray (the map keeps where each prefix sum was first seen), and sums divisible by k (the map
  counts remainders), on LeetCode's own example.

        nums         1   2  -3   3   1   2          k = 3
        prefix     0   1   3   0   3   4   6        one between any two numbers, one at each end
                   |-------|                        one bar for each subarray found
        seen       {0: 2, 1: 1, 3: 2, 4: 1}

Each frame records the line it ran (found by its text, never a number), the variables, and a tone for every cell.
"""
from lru_cache import GOLD, PINK, TEAL, col, color_key, cover, hoverable, line_of, note, recipe
from min_window import cells, picture
from serialize_tree import GAP, NODE_DONE, NODE_NOW, NODE_OVER, RED, SOFT, TEXT, row
from word_break import label, nodes

SCENE = 'subarray-sum-k'
NUMS, K = [1, 2, -3, 3, 1, 2], 3
POSITIVE = [1, 2, 1, 1, 3, 2]               # the same k
MIXED, DIVISOR = [4, 5, 0, -2, -3, 1], 5    # the example of LeetCode 974

BRUTE_SOURCE = """def subarray_sum_brute(nums, k):
    count = 0
    for i in range(len(nums)):
        total = 0
        for j in range(i, len(nums)):
            total += nums[j]            # now the sum of nums[i..j]
            if total == k:
                count += 1
    return count
"""

WINDOW_SOURCE = """def subarray_sum_window(nums, k):       # positive numbers only
    count = total = left = 0
    for right, x in enumerate(nums):
        total += x
        while total > k:
            total -= nums[left]
            left += 1
        if total == k:
            count += 1
    return count
"""

PAIRS_SOURCE = """def subarray_sum_pairs(nums, k):
    prefix = [0]                        # prefix[j]: the sum of the first j numbers
    for x in nums:
        prefix.append(prefix[-1] + x)

    count = 0
    for j in range(1, len(prefix)):
        for i in range(j):
            if prefix[j] - prefix[i] == k:      # the sum of nums[i:j]
                count += 1
    return count
"""

SOURCE = """def subarray_sum(nums, k):
    seen = {0: 1}                       # prefix sum -> how often it has come up
    prefix = count = 0
    for x in nums:
        prefix += x
        count += seen.get(prefix - k, 0)        # one subarray for each of them
        seen[prefix] = seen.get(prefix, 0) + 1
    return count
"""

LONGEST_SOURCE = """def longest_sum_k(nums, k):
    first = {0: 0}                      # prefix sum -> after how many numbers it first came up
    prefix = best = 0
    for n, x in enumerate(nums, 1):
        prefix += x
        if prefix - k in first:
            best = max(best, n - first[prefix - k])
        first.setdefault(prefix, n)             # a later one would only be shorter
    return best
"""

DIVISIBLE_SOURCE = """def subarrays_div_by_k(nums, k):
    seen = {0: 1}                       # remainder -> how often it has come up
    rest = count = 0
    for x in nums:
        rest = (rest + x) % k
        count += seen.get(rest, 0)              # equal remainders: the difference divides by k
        seen[rest] = seen.get(rest, 0) + 1
    return count
"""


def function(source, name):
    space = {}
    exec(source, space)
    return space[name]


ANSWER = function(SOURCE, 'subarray_sum')(NUMS, K)
WINDOWED = function(WINDOW_SOURCE, 'subarray_sum_window')(NUMS, K)
IN_POSITIVE = function(WINDOW_SOURCE, 'subarray_sum_window')(POSITIVE, K)
LONGEST = function(LONGEST_SOURCE, 'longest_sum_k')(NUMS, K)
DIVISIBLE = function(DIVISIBLE_SOURCE, 'subarrays_div_by_k')(MIXED, DIVISOR)
assert ANSWER == function(BRUTE_SOURCE, 'subarray_sum_brute')(NUMS, K) == function(PAIRS_SOURCE, 'subarray_sum_pairs')(NUMS, K) == 6
assert WINDOWED == 4 and IN_POSITIVE == function(SOURCE, 'subarray_sum')(POSITIVE, K) == 3 and LONGEST == 4 and DIVISIBLE == 7

BRUTE, WINDOW, PAIRS, MAP, STILL, FIRST, REST = 'ss_brute', 'ss_window', 'ss_pairs', 'ss_map', 'ss_positive', 'ss_longest', 'ss_divisible'

# A cell's tone in the run tables, and a bar's.
PLAIN, IN, NOW, HIT, OUT, DIM = range(6)
CELL_COLOR = [SOFT, PINK, GOLD, TEAL, RED, GAP]
OLD, NEW, MISSED = range(3)
BAR_COLOR = [NODE_DONE, NODE_NOW, NODE_OVER]
CELL = 1.2                                   # the width of a cell, and so of one number under a bar


def prefixes(nums):
    out = [0]
    for x in nums:
        out.append(out[-1] + x)
    return out


def spans(nums, good):
    """Every (i, j) with nums[i:j] not empty and good(its sum), in the order of their ends, then of their starts."""
    P = prefixes(nums)
    return [(i, j) for j in range(1, len(P)) for i in range(j) if good(P[j] - P[i])]


def joined(nums, span):
    return ', '.join(map(str, nums[slice(*span)]))


def plural(n, word):
    return f'{n} {word}' + ('' if n == 1 else 's')


def frame(line, message, nums, show, tones=None, found=(), fresh=0, missed=(), P=(), marks=None, table=None, hit=None, **values):
    """One state. tones: the cells of nums that are not plain. found: the subarrays found so far, the last `fresh` of
    them just now; missed: answers it never finds. P: the prefix sums so far, marks: their tones. table: the map, hit:
    the tones of its entries by key. show: the line of values under the picture. values: the code's variables."""
    bars = [*found, *missed]
    tone = lambda b: MISSED if b >= len(found) else NEW if b >= len(found) - fresh else OLD
    return {'line': line, 'message': message, 'show': show, 'cN': [(tones or {}).get(k, PLAIN) for k in range(len(nums))],
            'bS': [b[0] for b in bars], 'bE': [b[1] for b in bars], 'bC': [tone(b) for b in range(len(bars))],
            'vP': [str(p) for p in P], 'cP': [(marks or {}).get(k, PLAIN) for k in range(len(P))],
            'keys': list(table or {}), 'vals': [str(v) for v in (table or {}).values()], 'cK': [(hit or {}).get(key, PLAIN) for key in table or {}], **values}


def evened(frames):
    """Every frame with the same names, None where one has no value yet: the first frame says what a run records."""
    names = dict.fromkeys(name for f in frames for name in f)
    return [{name: f.get(name) for name in names} for f in frames]


window_tones = lambda left, right, hit: {k: HIT if hit else NOW if k == right else IN for k in range(left, right + 1)}


# ── Every start, every end ──
def brute_trace():
    L = lambda text: line_of(BRUTE_SOURCE, text)
    frames, found, tried = [], [], 0

    def emit(line, message, tones=None, fresh=0, **values):
        shown = f"total = {values['total']}     " if values.get('total') is not None else ''
        frames.append(frame(line, message, NUMS, f'{shown}count = {len(found)}', tones, list(found), fresh, count=len(found), tried=tried, **values))

    emit(L('count = 0'), f'Six numbers, k = {K}. Try every start i, and from each every end j.')
    for i in range(len(NUMS)):
        total = 0
        emit(L('total = 0'), f'Start at index {i}, with an empty sum.', i=i, total=total)
        for j in range(i, len(NUMS)):
            total += NUMS[j]
            tried += 1
            hit = total == K
            emit(L('total += nums[j]'), (f'{joined(NUMS, (i, j + 1))}: the sum is {total}' if i == j else f'Add {NUMS[j]}: the sum is {total}') + (f', which is k.' if hit else '.'),
                 window_tones(i, j, hit), i=i, j=j, total=total)
            if hit:
                found.append((i, j + 1))
                more = ' Do not stop here: a later end can sum to k again.' if len(found) == 1 else ''
                emit(L('count += 1'), f'{joined(NUMS, found[-1])} sums to {K}: count is {len(found)}.{more}', window_tones(i, j, True), 1, i=i, j=j, total=total)
    emit(L('return count'), f'{ANSWER} subarrays, after {tried} sums. For a thousand numbers it would be half a million.')
    assert sorted(found) == sorted(spans(NUMS, lambda s: s == K))
    return frames


# ── A sliding window ──
def window_trace(nums):
    L = lambda text: line_of(WINDOW_SOURCE, text)
    every = spans(nums, lambda s: s == K)
    frames, found, total, left = [], [], 0, 0

    def emit(line, message, right=None, tones=None, fresh=0, missed=(), **values):
        frames.append(frame(line, message, nums, f'total = {total}     count = {len(found)}', tones, list(found), fresh, missed, left=left, right=right, total=total, count=len(found), **values))

    emit(L('count = total = left = 0'), f'Keep one window. Too big: drop from the left. Equal to {K}: count it.')
    for right, x in enumerate(nums):
        total += x
        emit(L('total += x'), f'Take {x}: the sum is {total}.' + (f' Above {K}, so numbers must go on the left.' if total > K else
             f' It went down. Numbers dropped or passed over before may be needed after all, but the window never goes back.' if x < 0 else ''), right, window_tones(left, right, total == K), x=x)
        while total > K:
            gone = left
            total -= nums[left]
            left += 1
            emit(L('left += 1'), f'Drop {nums[gone]}: the sum is {total}.', right, {**window_tones(left, right, total == K), gone: OUT}, x=x)
        if total == K:
            found.append((left, right + 1))
            emit(L('count += 1'), f'{joined(nums, found[-1])} sums to {K}: count is {len(found)}.', right, window_tones(left, right, True), 1, x=x)
    missed = [b for b in every if b not in found]
    emit(L('return count'), (f'It says {len(found)}, but there are {len(every)}: it never saw ' + ' and '.join(f'[{joined(nums, b)}]' for b in missed) + '.') if missed else
         f'{len(found)}, and that is all of them. Each number came in once and left at most once: O(n), with no map.', missed=missed)
    return frames


# ── Every pair of prefix sums ──
def pairs_trace():
    L = lambda text: line_of(PAIRS_SOURCE, text)
    prefix, found, frames = [0], [], []

    def emit(line, message, show, tones=None, fresh=0, marks=None, **values):
        frames.append(frame(line, message, NUMS, show, tones, list(found), fresh, P=prefix, marks=marks, prefix=list(prefix), **values))

    emit(L('prefix = [0]'), 'Before any number the sum is 0. This 0 stands for "start at the very beginning".', 'prefix = [0]', marks={0: NOW})
    for k, x in enumerate(NUMS):
        prefix.append(prefix[-1] + x)
        emit(L('prefix.append'), f'{prefix[-2]} + {x} = {prefix[-1]}: the sum of the first {plural(k + 1, "number") if k else "number"}.'.replace('+ -', '- '), f'prefix[{k + 1}] = {prefix[-1]}', {k: NOW}, marks={k + 1: NOW}, x=x)
    for j in range(1, len(prefix)):
        for i in range(j):
            hit = prefix[j] - prefix[i] == K
            if hit:
                found.append((i, j))
            value = f'prefix[{j}] - prefix[{i}] = {prefix[j]} - {prefix[i]} = {prefix[j] - prefix[i]}'
            emit(L('count += 1') if hit else L('if prefix[j]'), (f'{prefix[j]} - {prefix[i]} = {K}: so {joined(NUMS, (i, j))}, the numbers between the two, sum to {K}.' if hit else
                 f'{prefix[j]} - {prefix[i]} = {prefix[j] - prefix[i]}: no.'), f'{value}     count = {len(found)}', {k: HIT if hit else IN for k in range(i, j)}, int(hit),
                 {j: NOW, i: HIT if hit else IN}, i=i, j=j, count=len(found))
    emit(L('return count'), f'{len(found)} again. Every sum is now one subtraction, but there are still {len(prefix) * (len(prefix) - 1) // 2} pairs.', f'count = {len(found)}', count=len(found))
    assert found == spans(NUMS, lambda s: s == K)
    return frames


# ── One pass and a map ──
def map_trace():
    L = lambda text: line_of(SOURCE, text)
    seen, prefix, found, frames, P = {0: 1}, 0, [], [], [0]

    def emit(line, message, show, tones=None, fresh=0, marks=None, hit=None, **values):
        frames.append(frame(line, message, NUMS, show, tones, list(found), fresh, P=P, marks=marks, table=seen, hit=hit, seen=dict(seen), prefix=prefix, count=len(found), **values))

    emit(L('seen = {0: 1}'), 'The prefix sum 0 has come up once: before the first number.', 'prefix = 0     count = 0', marks={0: NOW}, hit={0: NOW})
    for j, x in enumerate(NUMS, 1):
        prefix += x
        P.append(prefix)
        want = prefix - K
        emit(L('prefix += x'), f'Add {x}: the prefix sum is {prefix}. Which earlier one would make the difference {K}?', f'prefix = {prefix}     prefix - k = {want}     count = {len(found)}', {j - 1: NOW}, marks={j: NOW}, x=x)
        starts = [i for i in range(j) if P[i] == want]
        found += [(i, j) for i in starts]
        emit(L('count += seen.get'), (f'{want} has come up {"once" if len(starts) == 1 else "twice"}: {plural(len(starts), "subarray")} ending here, {" and ".join(f"[{joined(NUMS, (i, j))}]" for i in starts)}.' if starts else
             f'{want} has not come up: no subarray ending here sums to {K}.'), f'prefix = {prefix}     prefix - k = {want}     count = {len(found)}', {k: HIT for k in range(min(starts, default=j), j)} or {j - 1: NOW}, len(starts),
             {j: NOW, **{i: HIT for i in starts}}, {want: HIT}, x=x)
        again = prefix in seen
        seen[prefix] = seen.get(prefix, 0) + 1
        emit(L('seen[prefix] ='), f'Write down {prefix}' + (f' again: {seen[prefix]} times now.' if again else '.') + ' Only after looking, so no subarray is empty.' * (j == 1),
             f'prefix = {prefix}     count = {len(found)}', {j - 1: NOW}, marks={j: NOW}, hit={prefix: NOW}, x=x)
    emit(L('return count'), f'{len(found)}, with {len(NUMS)} look-ups in place of {len(P) * (len(P) - 1) // 2} pairs.', f'count = {len(found)}')
    assert found == spans(NUMS, lambda s: s == K)
    return frames


# ── The longest one ──
def longest_trace():
    L = lambda text: line_of(LONGEST_SOURCE, text)
    first, prefix, best, kept, frames, P = {0: 0}, 0, 0, [], [], [0]

    def emit(line, message, show, tones=None, fresh=0, marks=None, hit=None, **values):
        frames.append(frame(line, message, NUMS, show, tones, list(kept), fresh, P=P, marks=marks, table=first, hit=hit, first=dict(first), prefix=prefix, best=best, **values))

    emit(L('first = {0: 0}'), 'Now keep a place, not a count: the prefix sum 0 came up after 0 numbers.', 'prefix = 0     best = 0', marks={0: NOW}, hit={0: NOW})
    for n, x in enumerate(NUMS, 1):
        prefix += x
        P.append(prefix)
        want = prefix - K
        emit(L('prefix += x'), f'Add {x}: the prefix sum is {prefix} after {plural(n, "number")}. Is {want} in the map?', f'prefix = {prefix}     prefix - k = {want}     best = {best}', {n - 1: NOW}, marks={n: NOW}, n=n, x=x)
        if want in first:
            start, was = first[want], best
            best = max(best, n - start)
            if best > was:
                kept = [(start, n)]
            emit(L('best = max'), f'{want} first came up after {plural(start, "number")}: [{joined(NUMS, (start, n))}] has length {n} - {start} = {n - start}' + (', the longest so far.' if best > was else f'; best stays {best}.'),
                 f'prefix = {prefix}     prefix - k = {want}     best = {best}', {k: HIT for k in range(start, n)}, int(best > was), {n: NOW, start: HIT}, {want: HIT}, n=n, x=x)
        known = prefix in first
        first.setdefault(prefix, n)
        emit(L('first.setdefault'), f'{prefix} is there already, from {first[prefix]}. Keep that one: an earlier start is longer.' if known else f'{prefix} is new: first seen after {plural(n, "number")}.',
             f'prefix = {prefix}     best = {best}', {n - 1: NOW}, marks={n: NOW}, hit={prefix: IN if known else NOW}, n=n, x=x)
    emit(L('return best'), f'{best}. The map holds one entry for each different prefix sum, never changed once written.', f'best = {best}')
    assert best == LONGEST == max(j - i for i, j in spans(NUMS, lambda s: s == K))
    return frames


# ── Sums divisible by k ──
def divisible_trace():
    L = lambda text: line_of(DIVISIBLE_SOURCE, text)
    seen, rest, found, frames, R = {0: 1}, 0, [], [], [0]

    def emit(line, message, tones=None, fresh=0, marks=None, hit=None, **values):
        frames.append(frame(line, message, MIXED, f'rest = {rest}     count = {len(found)}', tones, list(found), fresh, P=R, marks=marks, table=seen, hit=hit, seen=dict(seen), rest=rest, count=len(found), **values))

    emit(L('seen = {0: 1}'), f'k = {DIVISOR}. Keep only the remainder of each prefix sum. Before the first number it is 0.', marks={0: NOW}, hit={0: NOW})
    for j, x in enumerate(MIXED, 1):
        was, rest = rest, (rest + x) % DIVISOR
        R.append(rest)
        emit(L('rest = (rest + x)'), f'{was} + {x} = {was + x}'.replace('+ -', '- ') + f', remainder {rest}.' + (' In Python % never goes below 0 for a positive k; in Java or C++ it can, so add k there.' if was + x < 0 else ''), {j - 1: NOW}, marks={j: NOW}, x=x)
        starts = [i for i in range(j) if R[i] == rest]
        found += [(i, j) for i in starts]
        emit(L('count += seen.get'), (f'Remainder {rest} has come up {plural(len(starts), "time")}: the sum since then divides by {DIVISOR}. ' + f'{len(starts)} more.' if starts else f'Remainder {rest} is new: nothing ending here divides by {DIVISOR}.'),
             {k: HIT for k in range(min(starts, default=j), j)} or {j - 1: NOW}, len(starts), {j: NOW, **{i: HIT for i in starts}}, {rest: HIT}, x=x)
        seen[rest] = seen.get(rest, 0) + 1
        emit(L('seen[rest] ='), f'Write down remainder {rest}: {plural(seen[rest], "time")} now.', {j - 1: NOW}, marks={j: NOW}, hit={rest: NOW}, x=x)
    emit(L('return count'), f'{len(found)}. There are only {DIVISOR} remainders, so the map never holds more than {DIVISOR} entries.')
    assert found == spans(MIXED, lambda s: s % DIVISOR == 0) and len(found) == DIVISIBLE
    return frames


# ── What the steps draw ──
LEGENDS = {'ss_key_brute': [('in the sum', PINK), ('just added', GOLD), ('sums to k', TEAL)],
           'ss_key_window': [('in the window', PINK), ('just taken', GOLD), ('sums to k', TEAL), ('just dropped', RED)],
           'ss_key_missed': [('in the window', PINK), ('just taken', GOLD), ('sums to k', TEAL), ('just dropped, or never found', RED)],
           'ss_key_pairs': [('prefix[j]', GOLD), ('prefix[i]', PINK), ('difference is k', TEAL)],
           'ss_key_map': [('now', GOLD), ('earlier, k less than now', TEAL)],
           'ss_key_longest': [('now', GOLD), ('first time it was k less', TEAL), ('there already, kept', PINK)],
           'ss_key_divisible': [('now', GOLD), ('earlier, with the same remainder', TEAL)],
           'ss_key_try': [('the two prefix sums', GOLD), ('the numbers between them', PINK), ('their sum is k', TEAL)]}


def legend(key):
    return color_key('ss-legend', LEGENDS[key])


tone_of = lambda index: f"dataTable('ss_tone', {index}, 'c')"
cell_tone = lambda table, name: tone_of(f"arrayAt({col(table, name)}, idx)")


def nums_row(name, n, y, color):
    """The numbers, with their indices, in every step."""
    return row('ss-nums', 'nums', str(n), f"dataTable('{name}', idx, 't')", y, n, size=CELL, codeSymbol='nums', colorExpr=color) | {'showIndices': True, 'labelSide': 'left', 'focus': 'always', 'fontSize': 16}


def k_cell(y, k=K):
    """k, beside the numbers: every step keeps it in sight."""
    return row('ss-k', 'k', '1', f"'{k}'", y, 1, size=CELL, codeSymbol='k', colorExpr=f"'{GOLD}'") | {'origin': [7.0, y, 0], 'labelSide': 'left', 'focus': 'always', 'fontSize': 16}


def prefix_row(table, y, name='prefix', symbol='prefix'):
    """One cell more than the numbers, so each stands between two of them (or at an end)."""
    return row('ss-prefix', name, f"arrayCount({col(table, 'vP')})", f"arrayAt({col(table, 'vP')}, idx)", y, 7, size=CELL, colorExpr=cell_tone(table, 'cP')) | {'labelSide': 'left', **({'codeSymbol': symbol} if symbol else {})}


def bar_rows(nums, trace):
    """Where each bar of a run goes: the subarrays in the order they are drawn, under their numbers, one lane each. Of
    the longest-subarray run only the one it holds is drawn, so its bars share a lane."""
    out = {}
    for f in trace:
        for lane, span in enumerate(zip(f['bS'], f['bE'])):
            out.setdefault(span, lane)
    return [{'i': i, 'j': j, 'n': j - i, 'lane': lane, 't': joined(nums, (i, j)), 'x': round(1.8 + ((i + j) / 2 - len(nums) / 2) * CELL, 3)} for (i, j), lane in out.items()]


def bars(table, rows, top, step=0.56):
    """A bar under the numbers of each subarray found, as wide as they are: a graph for each width. A bar's rank among
    those of its width is where its graph finds it; `bR<n>` says which bars of that width are up in a frame."""
    return [nodes(f'ss-bars-{n}', f'{table}_b', f"arrayCount({col(table, f'bR{n}')})", f"dataTable('{table}_b', arrayAt({col(table, f'bR{n}')}, idx), 't')",
                  f"dataTable('{table}_b', arrayAt({col(table, f'bR{n}')}, idx), 'x')", f"{top} - {step} * dataTable('{table}_b', arrayAt({col(table, f'bR{n}')}, idx), 'lane')",
                  f"dataTable('ss_bar_tone', arrayAt({col(table, f'bT{n}')}, idx), 'c')", round(n * CELL - 0.14, 2), 0.46)
            for n in sorted({r['n'] for r in rows})]


def with_bars(trace, rows):
    """The frames with, for each width, the rows of the bars that are up and their tones (arrayAt reads flat arrays)."""
    at = {(r['i'], r['j']): k for k, r in enumerate(rows)}
    out = []
    for f in trace:
        up = [(at[i, j], j - i, c) for i, j, c in zip(f['bS'], f['bE'], f['bC'])]
        rest = {name: v for name, v in f.items() if name not in ('bS', 'bE', 'bC')}
        out.append(rest | {f'bR{n}': [k for k, m, _ in up if m == n] for n in sorted({r['n'] for r in rows})} | {f'bT{n}': [c for _, m, c in up if m == n] for n in sorted({r['n'] for r in rows})})
    return out


def map_dict(table, name, n, y):
    """The code's map: each key over its value."""
    return {'id': 'ss-map', 'type': 'dict', 'itemType': 'text', 'label': name, 'codeSymbol': name, 'origin': [round(1.8 - (n - 1) / 2 * CELL, 3), y, 0], 'cellSize': CELL, 'fontSize': 16, 'indexFontSize': 12,
            'axisLabels': 'plane', 'labelSide': 'left', 'lengthExpr': f"arrayCount({col(table, 'keys')})", 'keyExpr': f"arrayAt({col(table, 'keys')}, idx)", 'valueExpr': f"arrayAt({col(table, 'vals')}, idx)",
            'colorExpr': cell_tone(table, 'cK')}


def values_line(table, y):
    return label('ss-values', col(table, 'show'), [1.8, y, 0])


def plain_elements(table, rows, key, nums='ss_nums'):
    return [nums_row(nums, 6, 6.0, cell_tone(table, 'cN')), k_cell(6.0), *bars(table, rows, 4.2), values_line(table, -0.4), legend(key)]


def pairs_elements(rows):
    return [nums_row('ss_nums', 6, 6.0, cell_tone(PAIRS, 'cN')), k_cell(6.0), prefix_row(PAIRS, 4.4), *bars(PAIRS, rows, 3.3), values_line(PAIRS, -1.0), legend('ss_key_pairs')]


def map_elements(table, rows, name, places, key, notes, nums='ss_nums', k=K, top='prefix sums'):
    """top: the name of the row of prefix sums. The code keeps only the last of them; the row is there to see."""
    return [nums_row(nums, 6, 6.0, cell_tone(table, 'cN')), k_cell(6.0, k), prefix_row(table, 4.4, top, None), *bars(table, rows, 3.3, 0.52), map_dict(table, name, places, -1.6), values_line(table, -3.1),
            note('ss-note', notes, [1.8, -4.1, 0], SOFT, 12), legend(key)]


# ── The Code panel: sections, hovers, illustrations ──
def array(id, name, values, tones=None, indices=True):
    return {'kind': 'array', 'id': id, 'label': name, 'indices': indices, 'items': cells('c', [str(v) for v in values], tones)}


def pieces(id, name, entries, tones=None):
    return {'kind': 'array', 'id': id, 'label': name, 'items': cells('c', [f'{a}: {b}' for a, b in entries], tones)}


def structure_insight():
    return picture('The sum between two places', [array('p', 'prefix', prefixes(NUMS), {1: 'accent', 5: 'accent'}), array('n', 'nums', NUMS, {k: 'good' for k in range(1, 5)})],
                   'prefix[5] - prefix[1] = 4 - 1 = 3: the sum of nums[1:5]. What came before index 1 is in both, and cancels.',
                   pointers=[{'to': 'p.c1', 'label': 'i'}, {'to': 'p.c5', 'label': 'j'}])


def section(source, id, title, first, last, hint, prompt=None):
    """A section from the line holding `first` to the first line from there holding `last`."""
    top = line_of(source, first)
    lines = source.split('\n')
    end = next(k for k in range(top, len(lines) + 1) if last in lines[k - 1])
    return {'id': f'ss-{id}', 'title': title, 'from': top, 'to': end, 'hint': hint, **({'prompt': prompt} if prompt else {})}


#: (sections, annotations, structure, recipe) of each function.
def panel_brute():
    s = BRUTE_SOURCE
    return ([section(s, 'b-start', 'Every start', 'def subarray_sum_brute', 'total = 0', 'A new start needs a new sum.'),
             section(s, 'b-end', 'Every end, with a running sum', 'for j in range', 'return count', 'One more number, one more addition.',
                     'Explain why the sum need not be added up again for each end, and why the loop goes on after a hit.')],
            [{'line': line_of(s, 'def subarray_sum_brute'), 'text': 'LeetCode 560. $n(n+1)/2$ subarrays, one addition each: $O(n^2)$ time, $O(1)$ space. Adding each one up from scratch would be $O(n^3)$.',
              'concepts': {'main': 'dsa.subarray-sum-k', 'related': ['cs.time-complexity']}, 'see': {'file': 'ss', 'label': 'one pass'}},
             {'name': 'total', 'text': 'The sum of `nums[i..j]`, both ends included.'},
             {'line': line_of(s, 'if total == k'), 'text': 'No `break` after a hit: with negative numbers or zeros the sum can come back to `k` further on.'}],
            picture('subarray_sum_brute: from index 1', [array('n', 'nums', NUMS, {1: 'good', 2: 'good', 3: 'good', 4: 'good'})], '2 - 3 + 3 + 1 = 3. The sum went 2, -1, 2, 3 on the way.', pointers=[{'to': 'n.c1', 'label': 'i'}, {'to': 'n.c4', 'label': 'j'}]),
            recipe('Every start, every end', [
                {'title': 'For each start i', 'text': 'total = 0'},
                {'title': 'Move the end j', 'text': 'total += nums[j]', 'tone': 'accent'},
                {'title': 'total == k?', 'text': 'count it, and go on', 'tone': 'good'},
                {'title': 'O(n²) time, O(1) space', 'text': 'right for any numbers'}], 'What does a new start add up that the one before had already?'))


def panel_window():
    s = WINDOW_SOURCE
    return ([section(s, 'w-take', 'Take a number', 'def subarray_sum_window', 'total += x', 'The window grows on the right.'),
             section(s, 'w-drop', 'Too big: drop from the left', 'while total > k', 'left += 1', 'Right only if every number is positive.',
                     'Explain which two things this loop takes for granted: that dropping a number lowers the sum, and that a number once dropped is never needed again.'),
             section(s, 'w-count', 'Equal: count it', 'if total == k', 'return count', 'With positive numbers at most one start fits each end.')],
            [{'line': line_of(s, 'def subarray_sum_window'), 'text': f'$O(n)$ time and $O(1)$ space, but only for positive numbers and $k \\ge 1$. On the numbers of this scene, one of them negative, it finds {WINDOWED} of {ANSWER}.',
              'concepts': {'main': 'dsa.sliding-window', 'related': ['dsa.subarray-sum-k', 'dsa.two-pointers']}, 'see': {'file': 'ss', 'label': 'right for any numbers'}},
             {'line': line_of(s, 'while total > k'), 'text': 'With only positive numbers, a sum above `k` stays above it however far the window grows, so this start is finished. A negative number later on breaks that.'},
             {'line': line_of(s, 'if total == k'), 'text': 'One start at most is counted for each end. Zeros alone break it: in `[0, 3]` both `[0, 3]` and `[3]` sum to 3.'}],
            picture('subarray_sum_window: why it misses [3]', [array('n', 'nums', NUMS, {0: 'warn', 1: 'warn', 2: 'warn', 3: 'good'})], '1 + 2 - 3 is 0, so the window holds all four numbers and sums to 3. It counts that one. [3] alone also fits, but left does not move on a sum of 3.',
                    pointers=[{'to': 'n.c0', 'label': 'left'}, {'to': 'n.c3', 'label': 'right'}]),
            recipe('Window, for positive numbers', [
                {'title': 'Take the next number', 'text': 'total += x'},
                {'title': 'While total > k', 'text': 'drop from the left', 'tone': 'accent'},
                {'title': 'total == k?', 'text': 'count it', 'tone': 'good'},
                {'title': 'A zero or a negative number?', 'text': 'do not use this', 'tone': 'bad'}], 'Growing must raise the sum, shrinking must lower it.'))


def panel_pairs():
    s = PAIRS_SOURCE
    return ([section(s, 'p-build', 'Add up once', 'def subarray_sum_pairs', 'prefix.append', 'One entry more than there are numbers: the sum of none is 0.',
                     'Explain why the list starts with 0, and which subarrays would be lost without it.'),
             section(s, 'p-pairs', 'Every pair of places', 'count = 0', 'return count', 'A subarray is the stretch between two places.',
                     'Explain why prefix[j] - prefix[i] is the sum of nums[i:j], and why i stays below j.')],
            [{'line': line_of(s, 'def subarray_sum_pairs'), 'text': 'Still $O(n^2)$, and $O(n)$ space for the list. But the question has changed: it is now about pairs of numbers in a list.', 'concepts': {'main': 'dsa.prefix-sum', 'related': ['dsa.subarray-sum-k']},
              'see': {'file': 'ss', 'label': 'without the inner loop'}},
             {'name': 'prefix', 'text': '`prefix[j]` is the sum of the first `j` numbers, so `prefix[0]` is 0.', 'concepts': {'main': 'dsa.prefix-sum'}},
             {'line': line_of(s, 'if prefix[j] - prefix[i]'), 'text': 'Turn it round: `prefix[i] == prefix[j] - k`. For a given `j` we know what we are looking for, and how often it comes up is all that counts.'}],
            picture('subarray_sum_pairs: from place 1 to place 5', [array('p', 'prefix', prefixes(NUMS), {1: 'accent', 5: 'accent'}), array('n', 'nums', NUMS, {k: 'good' for k in range(1, 5)})], '4 - 1 = 3, the sum of the four numbers between.',
                    pointers=[{'to': 'p.c1', 'label': 'i'}, {'to': 'p.c5', 'label': 'j'}]),
            recipe('Pairs of prefix sums', [
                {'title': 'prefix = [0]', 'text': 'then add each number'},
                {'title': 'For each j, every i < j', 'text': 'prefix[j] - prefix[i]', 'tone': 'accent'},
                {'title': 'Equal to k?', 'text': 'nums[i:j] sums to k', 'tone': 'good'},
                {'title': 'Still O(n²)', 'text': 'the inner loop is a search', 'tone': 'bad'}], 'A search for a known value: what makes that O(1)?'))


SEEN_AT_4 = [(0, 2), (1, 1), (3, 1)]          # the map just before the fourth number's prefix sum goes in


def panel_map():
    s = SOURCE
    return ([section(s, 's-setup', 'One prefix sum seen: 0', 'def subarray_sum', 'prefix = count = 0', 'It stands for the subarrays that start at index 0.',
                     'Explain what goes wrong with seen = {}: which subarrays would never be counted?'),
             section(s, 's-look', 'Look for prefix - k', 'for x in nums', 'count += seen.get', 'Each earlier prefix sum equal to prefix - k starts one subarray that ends here.',
                     'Explain why count goes up by how often prefix - k was seen, and not by 1.'),
             section(s, 's-write', 'Then write this one down', 'seen[prefix] =', 'return count', 'After the look-up, so the empty subarray is not counted when k is 0.')],
            [{'line': line_of(s, 'def subarray_sum'), 'text': 'LeetCode 560. $O(n)$ time on average and $O(n)$ space: one look-up and one update for each number. Negative numbers and zeros are fine.',
              'concepts': {'main': 'dsa.subarray-sum-k', 'related': ['dsa.prefix-sum', 'dsa.hash-map-lookup', 'cs.time-complexity']}, 'see': {'file': 'ss-pairs', 'label': 'the same with two loops'}},
             {'name': 'seen', 'text': 'For each prefix sum so far, how often it came up. Where it came up does not matter for a count.', 'concepts': {'main': 'dsa.hash-map-lookup', 'related': ['dsa.hash-map', 'dsa.frequency-count']}},
             {'name': 'prefix', 'text': 'The sum of all numbers up to and including `x`. Only the last one is kept; the earlier ones live on in `seen`.', 'concepts': {'main': 'dsa.prefix-sum'}},
             {'line': line_of(s, 'count += seen.get'), 'text': 'An earlier prefix sum `p` with `prefix - p == k` is one equal to `prefix - k`. `get(..., 0)` adds nothing when there is none.'},
             {'line': line_of(s, 'seen[prefix] ='), 'text': 'Must come after the look-up. The other way round, `k = 0` would find the prefix sum just written and count an empty subarray.'}],
            picture('subarray_sum: the fourth number', [array('p', 'prefix sums so far', prefixes(NUMS)[:5], {0: 'good', 3: 'good', 4: 'accent'}), pieces('m', 'seen', SEEN_AT_4, {0: 'good'})],
                    'prefix is 3, so look for 3 - 3 = 0. It came up twice, so two subarrays end here: [1, 2, -3, 3] and [3].', links=[{'from': 'p.c4', 'to': 'm.c0', 'label': '3 - k'}]),
            recipe('Count subarrays with sum k', [
                {'title': 'seen = {0: 1}', 'text': 'the sum of no numbers'},
                {'title': 'prefix += x', 'text': 'for each number'},
                {'title': 'count += seen[prefix - k]', 'text': 'as often as it came up', 'tone': 'accent'},
                {'title': 'seen[prefix] += 1', 'text': 'after the look-up'},
                {'title': 'Answer: count', 'text': 'O(n) time, O(n) space', 'tone': 'good'}], 'Look back for what makes the difference k.'))


def panel_longest():
    s = LONGEST_SOURCE
    return ([section(s, 'l-setup', '0 came up first, after no numbers', 'def longest_sum_k', 'prefix = best = 0', 'The value is now a place, so it starts at 0 and not at 1.'),
             section(s, 'l-look', 'How far back does it reach?', 'for n, x', 'best = max', 'From the first time prefix - k came up to here.'),
             section(s, 'l-write', 'Keep the first time only', 'first.setdefault', 'return best', 'The earlier the start, the longer the subarray.',
                     'Explain why overwriting the entry would be wrong here, and why in the counting version every time mattered.')],
            [{'line': line_of(s, 'def longest_sum_k'), 'text': 'LeetCode 325. $O(n)$ time and space. 0 when no subarray sums to `k`.', 'concepts': {'main': 'dsa.longest-subarray-sum-k', 'related': ['dsa.prefix-sum', 'dsa.hash-map-lookup']}, 'see': {'file': 'ss', 'label': 'counting them'}},
             {'name': 'first', 'text': 'For each prefix sum, after how many numbers it came up the first time.', 'concepts': {'main': 'dsa.hash-map-lookup'}},
             {'name': 'n', 'text': 'How many numbers have been read, counted from 1.'},
             {'line': line_of(s, 'first.setdefault'), 'text': '`setdefault` writes only when the key is not there yet.'}],
            picture('longest_sum_k: 3 again, after four numbers', [array('p', 'prefix sums so far', prefixes(NUMS)[:5], {0: 'good', 3: 'muted', 4: 'accent'}), pieces('m', 'first', [(0, 0), (1, 1), (3, 2)], {0: 'good'})],
                    '0 came up after 0 numbers and after 3. The first is kept: length 4 - 0 = 4, not 4 - 3 = 1.', links=[{'from': 'p.c4', 'to': 'm.c0', 'label': '3 - k'}]),
            recipe('Longest subarray with sum k', [
                {'title': 'first = {0: 0}', 'text': 'prefix sum → numbers read'},
                {'title': 'prefix - k in first?', 'text': 'length = n - first[prefix - k]', 'tone': 'accent'},
                {'title': 'Keep the longest', 'text': 'best = max(...)', 'tone': 'good'},
                {'title': 'Write prefix only if new', 'text': 'the first time reaches furthest'}], 'Count: how often. Longest: the first. Shortest: the last.'))


def panel_divisible():
    s = DIVISIBLE_SOURCE
    return ([section(s, 'd-setup', 'Remainder 0 seen once', 'def subarrays_div_by_k', 'rest = count = 0', 'The sum of no numbers divides by everything.'),
             section(s, 'd-look', 'Look for the same remainder', 'for x in nums', 'count += seen.get', 'Nothing to subtract: the remainders have to be equal.',
                     'Explain why two prefix sums with the same remainder have a difference that divides by k, and why it does not matter how large they are.'),
             section(s, 'd-write', 'Then write it down', 'seen[rest] =', 'return count', 'At most k different keys.')],
            [{'line': line_of(s, 'def subarrays_div_by_k'), 'text': 'LeetCode 974. $O(n)$ time, and $O(\\min(n, k))$ space: there are only `k` remainders.', 'concepts': {'main': 'dsa.subarray-sum-divisible-k', 'related': ['dsa.prefix-sum', 'dsa.hash-map-lookup']}, 'see': {'file': 'ss', 'label': 'sum exactly k'}},
             {'name': 'rest', 'text': 'The prefix sum modulo `k`, always from 0 to `k - 1`.', 'concepts': {'main': 'dsa.prefix-sum'}},
             {'line': line_of(s, 'rest = (rest + x) % k'), 'text': 'In Python `-3 % 5` is 2. In Java, C++ and JavaScript it is -3, so write `((rest + x) % k + k) % k` there.'}],
            picture('subarrays_div_by_k: equal remainders', [array('p', 'prefix sums', prefixes(MIXED)), array('r', f'remainder by {DIVISOR}', [p % DIVISOR for p in prefixes(MIXED)], {1: 'good', 2: 'good', 3: 'good', 5: 'good', 0: 'info', 6: 'info'})],
                    'Any two of the four 4s enclose a sum that divides by 5: 6 subarrays. The two 0s give one more: 7.'),
            recipe('Sums divisible by k', [
                {'title': 'seen = {0: 1}', 'text': 'remainder → how often'},
                {'title': 'rest = (rest + x) % k', 'text': 'never negative', 'tone': 'accent'},
                {'title': 'count += seen[rest]', 'text': 'equal remainders', 'tone': 'good'},
                {'title': 'seen[rest] += 1', 'text': 'O(n) time, at most k keys'}], 'The same pass; only the key has changed.'))


def steps(card_ids, keep):
    """The scene's steps: (codeFiles, data, steps). keep: elements every step shows."""
    runs = {BRUTE: (NUMS, brute_trace()), WINDOW: (NUMS, window_trace(NUMS)), STILL: (POSITIVE, window_trace(POSITIVE)), PAIRS: (NUMS, pairs_trace()), MAP: (NUMS, map_trace()), FIRST: (NUMS, longest_trace()),
            REST: (MIXED, divisible_trace())}
    bar = {name: bar_rows(nums, trace) for name, (nums, trace) in runs.items()}
    runs = {name: evened(with_bars(trace, bar[name])) for name, (_, trace) in runs.items()}
    tried, looked = runs[BRUTE][-1]['tried'], len(NUMS)
    n = len(NUMS)
    texts = lambda values: [{'t': str(v)} for v in values]
    data = {**runs, **{f'{name}_b': rows for name, rows in bar.items()}, 'ss_nums': texts(NUMS), 'ss_positive_nums': texts(POSITIVE), 'ss_mixed': texts(MIXED), 'ss_prefix': [{'t': str(p), 'v': p} for p in prefixes(NUMS)],
            'ss_tone': [{'c': c} for c in CELL_COLOR], 'ss_bar_tone': [{'c': c} for c in BAR_COLOR]}
    clear = [{'id': '*'}, {'type': 'slider'}]
    slider = lambda trace: [{'id': 'frame', 'label': 'Execution state', 'min': 0, 'max': len(trace) - 1, 'step': 1, 'default': 0, 'reset': True}]
    at = lambda table, step, name: [{'line': f['line'], 'scene': SCENE, 'step': step, 'snapshot': k, 'label': f"{name} · {f['message']}"} for k, f in enumerate(runs[table])]

    def file(id, name, source, panel, *places):
        secs, notes, struct, rec = panel
        return {'id': id, 'path': f'interview/{name}.py', 'language': 'python', 'source': source, 'sections': cover(source, secs),
                'annotations': hoverable(source, notes), 'structure': struct, 'recipe': rec, 'locations': [x for place in places for x in at(*place)]}
    files = [file('ss', 'subarray_sum', SOURCE, panel_map(), (MAP, 'optimal', 'One pass')),
             file('ss-brute', 'subarray_sum_brute', BRUTE_SOURCE, panel_brute(), (BRUTE, 'brute-force', 'Brute force')),
             file('ss-window', 'subarray_sum_window', WINDOW_SOURCE, panel_window(), (WINDOW, 'negatives', 'Window, a negative number'), (STILL, 'positives', 'Window, positive numbers')),
             file('ss-pairs', 'subarray_sum_pairs', PAIRS_SOURCE, panel_pairs(), (PAIRS, 'pairs', 'Pairs')),
             file('ss-longest', 'longest_sum_k', LONGEST_SOURCE, panel_longest(), (FIRST, 'longest', 'Longest')),
             file('ss-divisible', 'subarrays_div_by_k', DIVISIBLE_SOURCE, panel_divisible(), (REST, 'divisible', 'Divisible'))]
    side = lambda prefix, items, y, gap=0.8: [note(f'{prefix}-{i}', t, [1.8, round(y - gap * i, 3), 0], c, 12) for i, (t, c) in enumerate(items)]
    follow = lambda table, file_id, **names: {'file': file_id, 'lineExpr': col(table, 'line'), 'codeNames': {k: repr(v) for k, v in names.items()}}
    played = lambda id, title, table, file_id, description, prompt, elements, **names: {
        'id': id, 'title': title, 'description': description, 'descriptionExpr': col(table, 'message'), 'prompt': prompt, 'sliders': slider(runs[table]),
        'codeRef': follow(table, file_id, **names), 'remove': clear, 'add': [*keep, *elements]}
    at_place = lambda place: f"dataTable('ss_prefix', {place}, 'v')"
    between = f"({at_place('stop')} - {at_place('start')})"
    steps = [
        {'id': 'problem', 'title': 'The problem',
         'description': f'Count the unbroken pieces of a list that sum to exactly k (LC 560). Here k is {K}. The numbers can be negative, and one number may be in several pieces.',
         'prompt': f'Teach LeetCode 560 from this picture. Have the learner look for pieces that sum to {K} and say how many they find before going on; there are {ANSWER}, and the longer ones are easy to miss. Agree on the details an interviewer waits for: a subarray is unbroken and not empty; numbers can be negative or zero; the answer is how many, not which; the same numbers at two places count twice.',
         'remove': clear, 'add': [*keep, nums_row('ss_nums', n, 4.4, f"'{SOFT}'"), k_cell(4.4),
                                  *side('ss-q', [('How many unbroken pieces sum to k?', TEXT), ('1, 2 is one of them. So is 2, -3, 3, 1.', TEAL), ('How many can you find?', GOLD)], 1.6, 1.0)]},
        played('brute-force', 'Brute force first', BRUTE, 'ss-brute',
               f'Every start, and from each every end. Adding one number at a time keeps the sum up to date, so each of the n(n + 1)/2 pieces costs one addition: O(n²), {tried} sums here.',
               'Step through. Before each number ask what the sum becomes. At the first hit ask whether this start is finished (no: 1, 2, -3, 3 sums to 3 as well). Ask how the cubic version would differ, which adds up each piece from scratch. At the end ask which additions are done again and again for different starts.',
               plain_elements(BRUTE, bar[BRUTE], 'ss_key_brute'), nums=NUMS, k=K),
        played('negatives', 'Why not a sliding window?', WINDOW, 'ss-window',
               f'The first idea of many: one window, shrink it when the sum is above k. But a negative number makes the sum fall as the window grows, so a start given up or passed over can still be needed. It finds {WINDOWED} of {ANSWER}.',
               'Let the learner propose the window if they think of it, and run it here in earnest. Step through. When -3 comes in ask what has just happened to the sum although the window grew. At the 3 after it ask which pieces ending here sum to 3 ([1, 2, -3, 3] and [3]) and which the window counts. At the end ask for the rule in one sentence: growing must raise the sum and shrinking must lower it. Saying this out loud, before coding, is what interviewers want to hear.',
               plain_elements(WINDOW, bar[WINDOW], 'ss_key_missed'), nums=NUMS, k=K),
        {'id': 'insight', 'title': 'The insight',
         'description': 'prefix[j] is the sum of the first j numbers. The sum of any piece is the difference of two of them. So a piece sums to k exactly when two prefix sums differ by k. Move the two places and try.',
         'prompt': 'Start with what the prefix row means: each value stands between two numbers and is the sum of everything to its left; the first is 0, the sum of nothing. Have the learner move the sliders and say the sum of the numbers between before they read it. Ask why the numbers before the first place do not matter (they are in both, and cancel). Then the key question: standing at one place with prefix sum 4, which earlier value are you looking for if k is 3? And if it came up twice?',
         'sliders': [{'id': 'start', 'label': 'from place', 'min': 0, 'max': n - 1, 'step': 1, 'default': 1, 'reset': True}, {'id': 'stop', 'label': 'to place', 'min': 1, 'max': n, 'step': 1, 'default': 4, 'reset': True}],
         'structure': structure_insight(), 'codeRef': {'file': 'ss-pairs', 'line': line_of(PAIRS_SOURCE, 'if prefix[j] - prefix[i]')},
         'remove': clear, 'add': [*keep, nums_row('ss_nums', n, 6.0, f"idx >= start and idx < stop ? ({between} == {K} ? '{TEAL}' : '{PINK}') : '{SOFT}'"), k_cell(6.0),
                                  row('ss-prefix', 'prefix', str(n + 1), "dataTable('ss_prefix', idx, 't')", 4.2, n + 1, size=CELL, codeSymbol='prefix', colorExpr=f"idx == start or idx == stop ? '{GOLD}' : '{SOFT}'") | {'showIndices': True, 'labelSide': 'left'},
                                  label('ss-between', f"stop > start ? concat('sum between = ', string({at_place('stop')}), ' - ', {at_place('start')} < 0 ? '(' : '', string({at_place('start')}), {at_place('start')} < 0 ? ')' : '', ' = ', string{between}, {between} == {K} ? '  = k' : '') : 'the first place must come before the second'", [1.8, 2.0, 0]),
                                  *side('ss-i', [('sum of nums[i:j] = prefix[j] - prefix[i]', GOLD), ('It is k when prefix[i] = prefix[j] - k', TEXT), ('So: how often did that value come up before?', TEAL)], 0.3, 0.9), legend('ss_key_try')]},
        played('pairs', 'Look for the pairs', PAIRS, 'ss-pairs',
               'The same answer, asked of the prefix sums: for each j, try every earlier i and subtract. Each sum is now a single subtraction, but the pairs are as many as before: O(n²).',
               'Step through the prefix sums first and let the learner work out each one. Ask why the list starts with 0 (without it no piece could start at index 0). Then, for each j, ask which value they are looking for before the pairs are tried: prefix[j] - 3. After a few, ask what the inner loop really does: it looks for a known value among the earlier ones, and counts how often it is there. Which structure answers that at once?',
               pairs_elements(bar[PAIRS]), nums=NUMS, k=K),
        played('optimal', 'The optimal solution', MAP, 'ss',
               'One pass. Keep the running sum, and a map of how often each prefix sum came up, starting with {0: 1}. At each number add how often prefix − k was seen, then write prefix down. O(n) time, O(n) space.',
               f'Step through. At each number ask for prefix, then for prefix - k, then how often that is in seen, before showing it. At the fourth number 0 is there twice: ask which two pieces that gives, and why a set would not do. Ask what goes wrong with an empty map at the start, and with writing down before looking up (k = 0). At the end compare: {looked} look-ups in place of {tried} sums. Ask for the worst case of the space (all prefix sums different).',
               map_elements(MAP, bar[MAP], 'seen', 5, 'ss_key_map', 'seen: prefix sum → how often it came up'), nums=NUMS, k=K),
        played('positives', 'When the window is right', STILL, 'ss-window',
               'The same window, on positive numbers only. Now growing always raises the sum and shrinking always lowers it, so a start that is given up is never needed again: O(n) time and no map at all.',
               'A good follow-up to have ready: "and if all numbers are positive?" Step through, and after each drop ask why this start cannot be needed later (every later end only makes its sum larger). Ask how many starts can fit one end (one: a shorter piece has a smaller sum). Then ask what a single zero would do: in [0, 3] two pieces sum to 3, and the window counts one. Zeros and negatives: use the map.',
               plain_elements(STILL, bar[STILL], 'ss_key_window', 'ss_positive_nums'), nums=POSITIVE, k=K),
        played('longest', 'Follow-up: the longest one', FIRST, 'ss-longest',
               'How long is the longest piece with sum k (LC 325)? The same pass, but the map keeps where each prefix sum came up first: the earlier the start, the longer the piece. Later ones are not written.',
               'Ask first what the map has to hold now: how often is no longer enough, it has to be a place. Then which place, when a prefix sum comes up twice: the first. Step through; before each look-up ask for prefix - k and for the length. At the second 0 and the second 3 ask why they are not written down. Afterwards ask what to change for the shortest piece (keep the last place), and how LC 525 fits in (turn each 0 into -1 and look for sum 0).',
               map_elements(FIRST, bar[FIRST], 'first', 5, 'ss_key_longest', 'first: prefix sum → numbers read by then'), nums=NUMS, k=K),
        played('divisible', 'Follow-up: divisible by k', REST, 'ss-divisible',
               f'How many pieces have a sum that k divides (LC 974)? Now k is {DIVISOR}. Two prefix sums have a difference that divides by k exactly when they leave the same remainder. So count remainders, not sums.',
               'Ask first what "the difference is a multiple of 5" says about the two prefix sums: 4 and 9, 9 and 4, 0 and 5. Let the learner find the word remainder. Step through; before each look-up ask for the remainder and how often it came up. At 9 then 7 then 4 ask whether the size of the prefix sum still matters. Ask what -1 % 5 is in Python and in Java. At the end count the other way: a remainder that came up m times gives m(m - 1)/2 pieces, here 4 · 3/2 + 2 · 1/2 = 7.',
               map_elements(REST, bar[REST], 'seen', 3, 'ss_key_divisible', 'seen: remainder → how often it came up', 'ss_mixed', DIVISOR, 'remainders'), nums=MIXED, k=DIVISOR),
        {'id': 'practice', 'title': 'Practice next',
         'description': 'LeetCode 560 from memory, then 974 and 523 (remainders), 525 and 325 (the first place), 930 (zeros and ones, both ways), 1248 (odd numbers) and 1074 (the same in a matrix).',
         'prompt': 'Suggest 560 from memory, then 974, 523, 525, 930, 1248 and 1074. For each ask three things before coding: what is the running value (a sum, a remainder, a difference of two counts), what does the map keep for it (how often, the first place), and what does the map hold before the first number. For 930 and 1248 ask also why a window with "at most k" works there.',
         'remove': clear, 'add': [*keep, *side('ss-pr', [
             ('560 Subarray Sum Equals K: from memory', GOLD), ('974 Sums Divisible by K: remainders', TEXT), ('523 Continuous Subarray Sum: first place', TEXT),
             ('525 Contiguous Array: 0 counts as -1', TEXT), ('930 Binary Subarrays With Sum: both ways', TEXT), ('1248 Nice Subarrays: odd is 1, even is 0', TEAL),
             ('1074 Submatrices: fix two rows, then this', TEAL)], 4.2, 0.9)]},
    ]
    return files, data, steps
