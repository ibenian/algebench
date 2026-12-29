"""Minimum Window Substring and its relatives (LeetCode 76, 3, 438, 340): the steps of the sliding-window scene, the
code they run, and the recorded runs.

- "ADOBECODEBANC" with t = "ABC": the brute force and the optimal window run on it. The brute force leaves one bar per
  start, the first window from there that covers t; the insight is read off those bars: their right ends never step back.
- "tmmzuxt": the longest window with no repeat (the same loop, keeping the longest valid window).
- "cbaebabacd" with p = "abc": a window of fixed size (every anagram), counting what is missing, then what is matched.
- "ecebbaab" with k = 2: at most k distinct letters, told by the keys of a dict, then by a number of its own.

        A D O B E C O D E B A N C        s, a letter a cell; left and right mark the ends of the window
        |A D O B E C|                    a bar: the first window from a start that covers t

Each frame records the line it ran (found by its text, never a number) and what the step draws.
"""
from collections import Counter

from lru_cache import GOLD, PINK, TEAL, col, color_key, cover, hoverable, line_of, note, recipe
from serialize_tree import GAP, NODE, NODE_DONE, NODE_NOW, NODE_OVER, NODE_WAIT, RED, SOFT, TEXT, row
from word_break import label, nodes

SCENE = 'sliding-window'
S, T = 'ADOBECODEBANC', 'ABC'
UNIQUE = 'tmmzuxt'
ANAGRAMS, P = 'cbaebabacd', 'abc'
DISTINCT, K = 'ecebbaab', 2
N = len(S)
X0 = 1.8 - N / 2       # the left edge of the first letter; one unit a letter

BRUTE_SOURCE = """from collections import Counter


def covers(window, t):
    return not Counter(t) - Counter(window)     # nothing of t is left over


def min_window_brute(s, t):
    best = ''
    for left in range(len(s)):
        for right in range(left, len(s)):
            window = s[left:right + 1]
            if covers(window, t):
                if not best or len(window) < len(best):
                    best = window
                break                           # a longer one from here is no better
    return best
"""

#: One loop: each turn moves one end.
SINGLE_SOURCE = """from collections import Counter


def min_window_single(s, t):
    need = Counter(t)                   # above 0: still missing; below 0: to spare
    missing = len(t)                    # letters of t the window still lacks
    left = right = start = 0            # the window is s[left:right]
    size = len(s) + 1                   # the shortest window so far: none yet
    while missing == 0 or right < len(s):
        if missing > 0:                 # something is missing: grow
            if need[s[right]] > 0:
                missing -= 1
            need[s[right]] -= 1
            right += 1
        else:                           # it covers t: keep it if shorter, then shrink
            if right - left < size:
                start, size = left, right - left
            need[s[left]] += 1
            if need[s[left]] > 0:
                missing += 1
            left += 1
    return s[start:start + size] if size <= len(s) else ''
"""

#: The same window with a for and an inner while, the form the other questions use.
SOURCE = """from collections import Counter


def min_window(s, t):
    need = Counter(t)                   # above 0: still missing; below 0: to spare
    missing = len(t)                    # letters of t the window still lacks
    left = start = 0
    size = len(s) + 1                   # the shortest window so far: none yet
    for right, ch in enumerate(s):
        if need[ch] > 0:
            missing -= 1
        need[ch] -= 1
        while missing == 0:             # it covers t: keep it if shorter, then shrink
            if right - left + 1 < size:
                start, size = left, right - left + 1
            need[s[left]] += 1
            if need[s[left]] > 0:
                missing += 1
            left += 1
    return s[start:start + size] if size <= len(s) else ''
"""

LONGEST_SOURCE = """from collections import Counter


def longest_unique(s):
    count = Counter()                   # the letters in the window
    left = best = 0
    for right, ch in enumerate(s):
        count[ch] += 1
        while count[ch] > 1:            # ch is in it twice: shrink
            count[s[left]] -= 1
            left += 1
        best = max(best, right - left + 1)
    return best
"""

FIXED_SOURCE = """from collections import Counter


def find_anagrams(s, p):
    need = Counter(p)
    missing = len(p)
    found = []
    for right, ch in enumerate(s):
        if need[ch] > 0:
            missing -= 1
        need[ch] -= 1
        if right >= len(p):             # one letter too many: drop the oldest
            out = s[right - len(p)]
            need[out] += 1
            if need[out] > 0:
                missing += 1
        if missing == 0:
            found.append(right - len(p) + 1)
    return found
"""

#: The same window counted forwards: what it has, not what it lacks.
MATCHED_SOURCE = """from collections import Counter


def find_anagrams_matched(s, p):
    target = Counter(p)
    have = Counter()                    # the letters in the window
    matched = 0                         # how many of them p asks for
    found = []
    for right, ch in enumerate(s):
        have[ch] += 1
        if have[ch] <= target[ch]:
            matched += 1
        if right >= len(p):             # one letter too many: drop the oldest
            out = s[right - len(p)]
            if have[out] <= target[out]:
                matched -= 1
            have[out] -= 1
        if matched == len(p):
            found.append(right - len(p) + 1)
    return found
"""

DISTINCT_SOURCE = """def longest_k_distinct(s, k):
    count = {}                          # the letters in the window
    left = best = 0
    for right, ch in enumerate(s):
        count[ch] = count.get(ch, 0) + 1
        while len(count) > k:           # too many different letters: shrink
            out = s[left]
            count[out] -= 1
            if count[out] == 0:
                del count[out]          # so that len(count) counts only what is there
            left += 1
        best = max(best, right - left + 1)
    return best
"""

#: The same window with the number of different letters kept beside the counts.
COUNTED_SOURCE = """from collections import Counter


def longest_k_distinct_counted(s, k):
    count = Counter()                   # a letter that has left stays, at 0
    distinct = 0                        # how many letters are above 0
    left = best = 0
    for right, ch in enumerate(s):
        if count[ch] == 0:              # not in the window yet
            distinct += 1
        count[ch] += 1
        while distinct > k:             # too many different letters: shrink
            out = s[left]
            count[out] -= 1
            if count[out] == 0:         # that was the last one
                distinct -= 1
            left += 1
        best = max(best, right - left + 1)
    return best
"""


# ── The code, run on the strings the steps draw ──
def function(source, name):
    space = {}
    exec(source, space)   # our own source, above
    return space[name]


ANSWER = 'BANC'
assert function(BRUTE_SOURCE, 'min_window_brute')(S, T) == function(SOURCE, 'min_window')(S, T) == function(SINGLE_SOURCE, 'min_window_single')(S, T) == ANSWER
assert function(LONGEST_SOURCE, 'longest_unique')(UNIQUE) == 5
assert function(FIXED_SOURCE, 'find_anagrams')(ANAGRAMS, P) == function(MATCHED_SOURCE, 'find_anagrams_matched')(ANAGRAMS, P) == [0, 6]
assert function(DISTINCT_SOURCE, 'longest_k_distinct')(DISTINCT, K) == function(COUNTED_SOURCE, 'longest_k_distinct_counted')(DISTINCT, K) == 5


def covering_bars():
    """The first window from each start that covers T: {left, right, n (its length), t, x, k}; none from the last starts."""
    covers, out = function(BRUTE_SOURCE, 'covers'), []
    for left in range(N):
        right = next((r for r in range(left, N) if covers(S[left:r + 1], T)), None)
        if right is not None:
            out.append({'k': len(out), 'left': left, 'right': right, 'n': right - left + 1, 't': S[left:right + 1], 'x': round(X0 + (left + right + 1) / 2, 3)})
    return out


BARS = covering_bars()
LENGTHS = sorted({b['n'] for b in BARS})          # a graph has one node width, so one graph per length
ENDS = [b['right'] for b in BARS]
assert [b['left'] for b in BARS] == list(range(len(BARS))) and ENDS == sorted(ENDS) and BARS[-1]['t'] == ANSWER
letters_word = lambda n: f'{n} letter' + ('' if n == 1 else 's')
SEEN, NOW_BAR, BEST_BAR = range(3)                # a bar's state


# ── Every start, every end ──
def brute_trace():
    """min_window_brute: every window from the first start, then one frame for each further start, and each new best."""
    L = lambda text: line_of(BRUTE_SOURCE, text)
    frames, tried, best, shown = [], 0, -1, 0

    def emit(line, message, left=-1, right=-1, now=-1):
        frames.append({'line': line, 'message': message, 'left': left, 'right': right, 'tried': tried, 'hit': int(now >= 0),
                       'shown': [sum(b['n'] == n for b in BARS[:shown]) for n in LENGTHS],
                       'bars': [NOW_BAR if b['k'] == now else BEST_BAR if b['k'] == best else SEEN for b in BARS],
                       'window': S[left:right + 1] if left >= 0 else '', 'best': BARS[best]['t'] if best >= 0 else ''})

    emit(L("best = ''"), f'Find the shortest piece of "{S}" that has an A, a B and a C. Try every start, and from each every end.')
    for left in range(N):
        bar = BARS[left] if left < len(BARS) else None
        last = bar['right'] if bar else N - 1
        for right in range(left, last + 1):
            tried += 1
            if left == 0 and right < last:
                lacks = ' or '.join((Counter(T) - Counter(S[:right + 1])).keys())
                emit(L('if covers(window, t)'), f'"{S[:right + 1]}": no {lacks} yet. Counted from scratch.', left, right)
        if not bar:
            emit(L('if covers(window, t)'), f'From {left} on, "{S[left:]}" never covers t: {N - left} more window{'s' if N - left > 1 else ''} for nothing.', left, N - 1)
            continue
        shown = left + 1
        if best < 0 or bar['n'] < BARS[best]['n']:
            emit(L('if covers(window, t)'), f'From {left}, the first window that covers t ends at {last}: "{bar["t"]}", {letters_word(bar["n"])}.', left, last, left)
            best = left
            emit(L('best = window'), f'The shortest so far: {letters_word(bar["n"])}.', left, last, left)
        else:
            emit(L('if covers(window, t)'), f'From {left}, the first one ends at {last}: {letters_word(bar["n"])}, not shorter than {BARS[best]["n"]}.', left, last, left)
    emit(L('return best'), f'"{ANSWER}", after {tried} windows, each counted letter by letter. Look at where the bars end.')
    assert BARS[best]['t'] == ANSWER
    return frames


# ── The window, with counts ──
def frame(line, message, left, right, lo, hi, tally, gone=-1, ok=0, **rest):
    """What every window step draws: the ends, the best window so far (lo to hi), the counts by letter as the code's
    dict holds them, the letter that just left, and whether the window is valid."""
    return {'line': line, 'message': message, 'left': left, 'right': right, 'lo': lo, 'hi': hi, 'keys': list(tally), 'counts': list(tally.values()),
            'tally': dict(tally), 'gone': gone, 'ok': ok, **rest}


def single_trace():
    """min_window_single: a frame as each letter comes in, and two for each letter dropped (is this one shorter? drop it).
    right is the code's: the next letter to take; last is the one before it, the newest in the window."""
    L = lambda text: line_of(SINGLE_SOURCE, text)
    need, missing, left, right, start, size, frames = Counter(T), len(T), 0, 0, 0, N + 1, []

    def emit(line, message, gone=-1):
        frames.append(frame(line, message, left, right, start, start + size - 1 if size <= N else -1, need, gone, int(missing == 0),
                            last=right - 1, start=start, size=size, missing=missing, moves=left + right))

    emit(L('size = len(s) + 1'), f'need holds one each of A, B and C; {missing} letters are missing. No window yet.')
    while missing == 0 or right < N:
        if missing > 0:
            ch = S[right]
            wanted = need[ch] > 0
            if wanted:
                missing -= 1
            need[ch] -= 1
            right += 1
            what = (f'{ch} was needed: ' + (f'{missing} still missing.' if missing else 'nothing is missing, so the window covers t.')) if wanted else \
                f'{ch} is one more than needed.' if ch in T else f'{ch} is not in t: it only makes the window longer.'
            emit(L('right += 1'), f'Take {ch}. {what}')
        else:
            length = right - left
            emit(L('if right - left < size'), f'"{S[left:right]}" covers t with {letters_word(length)}: '
                 + ('the first one, so keep it.' if size > N else f'shorter than {size}, so keep it.' if length < size else f'not shorter than {size}.'))
            if length < size:
                start, size = left, length
            out, gone = S[left], left
            need[out] += 1
            if need[out] > 0:
                missing += 1
            left += 1
            emit(L('left += 1'), f'Drop {out}. ' + (f'That was the last {out}: one is missing again' + (', so the next turn grows.' if right < N else ', and no letter is left to take.') if missing else
                                                 f'Another {out} is still inside: t is still covered.' if out in T else 't does not need it: still covered.'), gone)
    emit(L('return s[start'), f'"{S[start:start + size]}". {left + right} turns in all, one step of left or right each, and neither ever went back.')
    assert S[start:start + size] == ANSWER
    return frames


def window_trace():
    """min_window: a frame as each letter comes in, and two for each letter dropped (is this one shorter? drop it)."""
    L = lambda text: line_of(SOURCE, text)
    need, missing, left, start, size, frames, moves = Counter(T), len(T), 0, 0, N + 1, [], 0

    def emit(line, message, right, gone=-1):
        frames.append(frame(line, message, left, right, start, start + size - 1 if size <= N else -1, need, gone, int(missing == 0),
                            ch=S[right] if right >= 0 else None, start=start, size=size, missing=missing, moves=moves))

    emit(L('size = len(s) + 1'), f'need holds one each of A, B and C; {missing} letters are missing. No window yet.', -1)
    for right, ch in enumerate(S):
        wanted = need[ch] > 0
        if wanted:
            missing -= 1
        need[ch] -= 1
        moves += 1
        what = (f'{ch} was needed: ' + (f'{missing} still missing.' if missing else 'nothing is missing, so the window covers t.')) if wanted else \
            f'{ch} is one more than needed.' if ch in T else f'{ch} is not in t: it only makes the window longer.'
        emit(L('need[ch] -= 1'), f'Take {ch}. {what}', right)
        while missing == 0:
            length = right - left + 1
            shorter = length < size
            emit(L('if right - left + 1 < size'), f'"{S[left:right + 1]}" covers t with {letters_word(length)}: '
                 + ('the first one, so keep it.' if size > N else f'shorter than {size}, so keep it.' if shorter else f'not shorter than {size}.'), right)
            if shorter:
                start, size = left, length
            out, gone = S[left], left
            need[out] += 1
            if need[out] > 0:
                missing += 1
            left += 1
            moves += 1
            emit(L('left += 1'), f'Drop {out}. ' + (f'That was the last {out}: one is missing again, so stop shrinking.' if missing else
                                                 f'Another {out} is still inside: t is still covered.' if out in T else 't does not need it: still covered.'), right, gone)
    emit(L('return s[start'), f'"{S[start:start + size]}". left and right took {moves} steps in all, and neither ever went back.', N - 1)
    assert S[start:start + size] == ANSWER
    return frames


def longest_trace():
    """longest_unique: one frame a letter, and more where a repeat makes the window shrink."""
    L = lambda text: line_of(LONGEST_SOURCE, text)
    s, count, left, best, lo, hi, frames = UNIQUE, Counter(), 0, 0, 0, -1, []

    def emit(line, message, right, gone=-1, ok=1):
        frames.append(frame(line, message, left, right, lo, hi, count, gone, ok, ch=s[right] if right >= 0 else None, best=best))

    emit(L('left = best = 0'), f'The longest piece of "{s}" with no letter twice. The window is valid until a letter repeats.', -1)
    for right, ch in enumerate(s):
        count[ch] += 1
        if count[ch] > 1:
            emit(L('while count[ch] > 1'), f'Take {ch}: it is inside twice. Shrink from the left until one is gone.', right, ok=0)
            while count[ch] > 1:
                out, gone = s[left], left
                count[out] -= 1
                left += 1
                emit(L('left += 1'), f'Drop {out}. ' + (f'{ch} is still there twice.' if count[ch] > 1 else f'Only one {ch} is left: valid again.'), right, gone, int(count[ch] == 1))
        length, longer = right - left + 1, right - left + 1 > best
        if longer:
            best, lo, hi = length, left, right
        again = ch in s[:left] and count[ch] == 1 and s.index(ch) < left - 1
        emit(L('best = max('), f'"{s[left:right + 1]}" has no repeat: {letters_word(length)}' + (', the longest so far.' if longer else f'; the best stays {best}.')
             + (f' The earlier {ch} is outside the window, so it does not count.' if again else ''), right)
    emit(L('return best'), f'{best}: "{s[lo:hi + 1]}". Here the answer is read after shrinking, when the window is valid.', len(s) - 1)
    assert best == function(LONGEST_SOURCE, 'longest_unique')(s)
    return frames


def fixed_trace():
    """find_anagrams: a frame as a letter comes in, one as the oldest goes out, one for each anagram."""
    L = lambda text: line_of(FIXED_SOURCE, text)
    s, need, missing, found, frames, m = ANAGRAMS, Counter(P), len(P), [], [], len(P)

    def emit(line, message, left, right, gone=-1, out=None):
        frames.append(frame(line, message, left, right, -1, -1, need, gone, int(missing == 0 and right - left + 1 == m), ch=s[right] if right >= 0 else None,
                            out=out, missing=missing, found=list(found)))

    emit(L('found = []'), f'Where in "{s}" does some order of "{P}" start? An anagram has exactly {m} letters, so the window has too.', 0, -1)
    for right, ch in enumerate(s):
        wanted = need[ch] > 0
        missing -= wanted
        need[ch] -= 1
        emit(L('need[ch] -= 1'), f'Take {ch}: ' + (f'needed, {missing} missing.' if wanted else 'one more than needed.' if ch in P else 'not in p.'), max(0, right - m), right)
        if right >= m:
            out = s[right - m]
            need[out] += 1
            missing += need[out] > 0
            emit(L('need[out] += 1'), f'{m + 1} letters are one too many: drop the oldest, {out}. ' + (f'{missing} missing.' if missing else 'Nothing is missing.'), right - m + 1, right, right - m, out)
        if missing == 0:
            found.append(right - m + 1)
            emit(L('found.append('), f'Nothing is missing in {m} letters, so none is to spare either: "{s[right - m + 1:right + 1]}" is an anagram, at {right - m + 1}.', right - m + 1, right)
    emit(L('return found'), f'Anagrams start at {" and ".join(map(str, found))}. One letter in and one out for each step.', len(s) - m, len(s) - 1)
    assert found == function(FIXED_SOURCE, 'find_anagrams')(s, P)
    return frames


def matched_trace():
    """find_anagrams_matched: the same moves as fixed_trace, counted up. want: what target asks for of each letter of have."""
    L = lambda text: line_of(MATCHED_SOURCE, text)
    s, target, have, matched, found, frames, m = ANAGRAMS, Counter(P), Counter(), 0, [], [], len(P)

    def emit(line, message, left, right, gone=-1, out=None):
        frames.append(frame(line, message, left, right, -1, -1, have, gone, int(matched == m and right - left + 1 == m), ch=s[right] if right >= 0 else None,
                            out=out, matched=matched, want=[target[k] for k in have], found=list(found)))

    emit(L('found = []'), f'The same question, counted up. target says what "{P}" asks for and never changes; have starts empty.', 0, -1)
    for right, ch in enumerate(s):
        have[ch] += 1
        counts = have[ch] <= target[ch]
        matched += counts
        emit(L('matched += 1' if counts else 'if have[ch] <= target[ch]'),
             f'Take {ch}: ' + (f'p has room for it, {matched} matched.' if counts else 'one more than p asks for.' if ch in P else 'not in p.'), max(0, right - m), right)
        if right >= m:
            out = s[right - m]
            lost = have[out] <= target[out]
            matched -= lost
            have[out] -= 1
            emit(L('have[out] -= 1'), f'{m + 1} letters are one too many: drop the oldest, {out}. ' + (f'It was a match: {matched} left.' if lost else f'It was not a match: still {matched}.'),
                 right - m + 1, right, right - m, out)
        if matched == m:
            found.append(right - m + 1)
            emit(L('found.append('), f'All {m} letters match: "{s[right - m + 1:right + 1]}" is an anagram, at {right - m + 1}.', right - m + 1, right)
    emit(L('return found'), f'Anagrams start at {" and ".join(map(str, found))}, as before. matched was {m} wherever missing was 0.', len(s) - m, len(s) - 1)
    assert found == function(MATCHED_SOURCE, 'find_anagrams_matched')(s, P)
    return frames


def distinct_trace():
    """longest_k_distinct: one frame a letter, and more where a letter too many makes the window shrink."""
    L = lambda text: line_of(DISTINCT_SOURCE, text)
    s, count, left, best, lo, hi, frames = DISTINCT, {}, 0, 0, 0, -1, []

    def emit(line, message, right, gone=-1, ok=1):
        frames.append(frame(line, message, left, right, lo, hi, count, gone, ok, ch=s[right] if right >= 0 else None, best=best))

    emit(L('left = best = 0'), f'The longest piece of "{s}" with at most {K} different letters. The number of keys in count says how many there are.', -1)
    for right, ch in enumerate(s):
        count[ch] = count.get(ch, 0) + 1
        if len(count) > K:
            emit(L('while len(count) > k'), f'Take {ch}: {len(count)} different letters, one too many. Shrink from the left.', right, ok=0)
            while len(count) > K:
                out, gone = s[left], left
                count[out] -= 1
                if count[out] == 0:
                    del count[out]
                left += 1
                emit(L('left += 1'), f'Drop {out}. ' + (f'That was the last {out}: its key goes, and {len(count)} are left.' if out not in count else f'Another {out} is still inside: still {len(count)} different letters.'),
                     right, gone, int(len(count) <= K))
        length, longer = right - left + 1, right - left + 1 > best
        if longer:
            best, lo, hi = length, left, right
        emit(L('best = max('), f'"{s[left:right + 1]}": {letters_word(length)}, {len(count)} different' + (', the longest so far.' if longer else f'; the best stays {best}.'), right)
    emit(L('return best'), f'{best}: "{s[lo:hi + 1]}". Only the test changed from the version without repeats.', len(s) - 1)
    assert best == function(DISTINCT_SOURCE, 'longest_k_distinct')(s, K)
    return frames


def counted_trace():
    """longest_k_distinct_counted: the frames of distinct_trace, with distinct beside the counts and no key deleted."""
    L = lambda text: line_of(COUNTED_SOURCE, text)
    s, count, distinct, left, best, lo, hi, frames = DISTINCT, Counter(), 0, 0, 0, 0, -1, []

    def emit(line, message, right, gone=-1, ok=1):
        frames.append(frame(line, message, left, right, lo, hi, count, gone, ok, ch=s[right] if right >= 0 else None, best=best, distinct=distinct))

    emit(L('left = best = 0'), f'The same question, "{s}" with at most {K} different letters. Now distinct says how many there are, and the test reads it.', -1)
    for right, ch in enumerate(s):
        new, back = count[ch] == 0, ch in count
        distinct += new
        count[ch] += 1
        if distinct > K:
            emit(L('while distinct > k'), f'Take {ch}: {"back from 0 to 1" if back else "from 0 to 1"}, so distinct is {distinct}, one too many. Shrink from the left.', right, ok=0)
            while distinct > K:
                out, gone = s[left], left
                count[out] -= 1
                distinct -= count[out] == 0
                left += 1
                emit(L('left += 1'), f'Drop {out}. ' + (f'It is at 0, so distinct goes down to {distinct}. Its key stays.' if count[out] == 0 else f'Another {out} is still inside: distinct stays {distinct}.'),
                     right, gone, int(distinct <= K))
        length, longer = right - left + 1, right - left + 1 > best
        if longer:
            best, lo, hi = length, left, right
        emit(L('best = max('), f'"{s[left:right + 1]}": {letters_word(length)}, distinct = {distinct}' + (', the longest so far.' if longer else f'; the best stays {best}.'), right)
        assert distinct == sum(v > 0 for v in count.values())
    emit(L('return best'), f'{best}: "{s[lo:hi + 1]}", as before. distinct was len(count) of the other version at every step.', len(s) - 1)
    assert best == function(COUNTED_SOURCE, 'longest_k_distinct_counted')(s, K)
    return frames


BRUTE, SINGLE, WINDOW, LONGEST, FIXED, MATCHED, KDIST, COUNTED = 'mw_brute', 'mw_single', 'mw_window', 'mw_longest', 'mw_fixed', 'mw_matched', 'mw_distinct', 'mw_counted'


# ── What the steps draw ──
LEGENDS = {'mw_key_brute': [('this start', NODE_NOW), ('shortest yet', NODE_DONE), ('longer', NODE)],
           'mw_key_window': [('just taken', GOLD), ('in the window', PINK), ('covers t', TEAL), ('just dropped', RED)],
           'mw_key_valid': [('just taken', GOLD), ('not valid', PINK), ('valid', TEAL), ('just dropped', RED)],
           'mw_key_fixed': [('just taken', GOLD), ('in the window', PINK), ('an anagram', TEAL), ('just dropped', RED)]}


def legend(key):
    return color_key('mw-legend', LEGENDS[key])


def string_row(text, y, color, **rest):
    """The string, one letter a cell, with its indices."""
    return row('mw-s', 's', str(len(text)), f"dataTable('mw_s_{text}', idx, 't')", y, len(text), size=1.0, codeSymbol='s', colorExpr=color) | {'showIndices': True, 'focus': 'always'} | rest


def wanted_row(text, y, name='t'):
    """The letters looked for, small, in the middle above the string: every step that needs them keeps them in sight."""
    return row('mw-t', name, str(len(text)), f"dataTable('mw_s_{text}', idx, 't')", y, len(text), size=0.8, codeSymbol=name, colorExpr=f"'{PINK}'") | {'labelSide': 'left', 'focus': 'always'}


def bars(count, color):
    """The first covering window of each start, as wide as its letters, one start below the other."""
    d = lambda n, c: f"dataTable('mw_bars{n}', idx, '{c}')"
    return [nodes(f'mw-bars-{n}', f'mw_bars{n}', count(i), d(n, 't'), d(n, 'x'), f"3.5 - 0.62 * {d(n, 'left')}", color(d(n, 'k')), n - 0.12, 0.52)
            for i, n in enumerate(LENGTHS)]


def brute_elements():
    c = lambda name: col(BRUTE, name)
    inside = f"{c('left')} >= 0 and idx >= {c('left')} and idx <= {c('right')}"
    return [wanted_row(T, 7.0), string_row(S, 5.2, f"{inside} ? ({c('hit')} == 1 ? '{TEAL}' : '{PINK}') : '{SOFT}'", labelSide='left'),
            *bars(lambda i: f"arrayAt({c('shown')}, {i})", lambda k: f"dataTable('mw_bar_tone', arrayAt({c('bars')}, {k}), 'c')"),
            label('mw-tried', f"concat('windows tried: ', string({c('tried')}))", [1.8, -3.2, 0]),
            label('mw-best', f"equalText({c('best')}, '') ? 'best: none yet' : concat('best: ', {c('best')})", [1.8, -4.0, 0]), legend('mw_key_brute')]


def window_elements(table, text, key, counts, y=4.4, answer=True, last=None):
    """The window over the string, the best one so far under it, and the code's counts by letter. counts: the name of
    the dict and the colour of an entry, given its value's expression. last: the column of the newest letter in the
    window, when the code's right is the place after it."""
    c = lambda name: col(table, name)
    left, right, end = c('left'), c('right'), c(last or 'right')
    name, tone = counts
    size = max(len(set(text)), len(set(T))) * 1.2
    out = [string_row(text, y, f"idx == {c('gone')} ? '{RED}' : (idx < {left} or idx > {end} ? '{SOFT}' : ({c('ok')} == 1 ? '{TEAL}' : (idx == {end} ? '{GOLD}' : '{PINK}')))",
                      markers=[{'type': 'step_marker', 'indexName': 'left', 'indexExpr': left, 'visibleExpr': f"{right} >= 0 and {left} < {len(text)}", 'color': PINK},
                               {'type': 'step_marker', 'indexName': 'right', 'indexExpr': right, 'visibleExpr': f'{right} >= 0 and {right} < {len(text)}', 'color': GOLD}]) | {'labelSide': 'left'},   # over the cells the markers would hide it
           {'id': 'mw-counts', 'type': 'dict', 'itemType': 'number', 'label': name, 'codeSymbol': name, 'origin': [round(1.8 - (size - 1.2) / 2, 3), -0.7, 0], 'cellSize': 1.2,
            'fontSize': 16, 'indexFontSize': 12, 'axisLabels': 'plane', 'labelSide': 'left', 'lengthExpr': f"arrayCount({c('keys')})", 'keyExpr': f"arrayAt({c('keys')}, idx)",
            'valueExpr': f"arrayAt({c('counts')}, idx)", 'colorExpr': tone(f"arrayAt({c('counts')}, idx)")},
           legend(key)]
    if answer:
        out.append(row('mw-best', 'best', str(len(text)), f"idx >= {c('lo')} and idx <= {c('hi')} ? dataTable('mw_s_{text}', idx, 't') : ''", y - 2.6, len(text), size=1.0,
                       colorExpr=f"idx >= {c('lo')} and idx <= {c('hi')} ? '{TEAL}' : '{GAP}'") | {'labelSide': 'left'})
    return out


NEED = ('need', lambda v: f"{v} > 0 ? '{PINK}' : ({v} == 0 ? '{TEAL}' : '{SOFT}')")
COUNT = ('count', lambda v: f"{v} > 1 ? '{PINK}' : ({v} == 1 ? '{TEAL}' : '{SOFT}')")
PRESENT = ('count', lambda v: f"{v} > 0 ? '{TEAL}' : '{SOFT}'")


def min_elements(table, **rest):
    c = lambda name: col(table, name)
    return [wanted_row(T, 7.0), *window_elements(table, S, 'mw_key_window', NEED, **rest),
            label('mw-missing', f"concat('missing: ', string({c('missing')}), '     shortest so far: ', {c('size')} > {N} ? 'none' : string({c('size')}))", [1.8, -2.5, 0]),
            note('mw-need-note', 'need: above 0 still missing, below 0 to spare', [1.8, -3.7, 0], SOFT, 12)]


def longest_elements(table, text, counts, limited=None):
    """limited: the code's name for the number of different letters and its value, for a version that tests it against
    k. Both expressions of the test are shown as the code writes them, a row each."""
    rows = [('best', f"string({col(table, 'best')})")]
    if limited:
        name, value = limited
        rows = [(name, f'string({value})'), (f'{name} > k', f"{value} > {K} ? 'True' : 'False'"), *rows]
    return [*window_elements(table, text, 'mw_key_valid', counts), *([limit_cell(value)] if limited else []),
            *(label(f'mw-longest-{i}', f"concat('{name} = ', {shown})", [1.8, round(-2.5 - 0.8 * i, 3), 0]) for i, (name, shown) in enumerate(rows))]


def limit_cell(different):
    """k beside the counts it limits: pink while there are more different letters than that."""
    over = f"{different} > {K}"
    return row('mw-k', 'k', '1', str(K), -0.7, 1, size=1.0, codeSymbol='k', colorExpr=f"{over} ? '{PINK}' : '{GOLD}'") | {'itemType': 'number', 'labelSide': 'left', 'origin': [5.8, -0.7, 0]}


def found_row(table):
    c = lambda name: col(table, name)
    return row('mw-found', 'found', f"arrayCount({c('found')})", f"arrayAt({c('found')}, idx)", 1.8, 2, size=1.0, codeSymbol='found', colorExpr=f"'{TEAL}'") | {'itemType': 'number'}


def fixed_elements():
    c = lambda name: col(FIXED, name)
    return [wanted_row(P, 7.0, 'p'), *window_elements(FIXED, ANAGRAMS, 'mw_key_fixed', NEED, answer=False), found_row(FIXED),
            label('mw-missing', f"concat('missing: ', string({c('missing')}))", [1.8, -2.5, 0]),
            note('mw-need-note', 'need: above 0 still missing, below 0 to spare', [1.8, -3.7, 0], SOFT, 12)]


def matched_elements():
    """As fixed_elements, with target, which never changes, under have."""
    c = lambda name: col(MATCHED, name)
    want = f"arrayAt({c('want')}, idx)"
    have = ('have', lambda v: f"{want} == 0 or {v} > {want} ? '{SOFT}' : ({v} == {want} ? '{TEAL}' : '{PINK}')")
    window = window_elements(MATCHED, ANAGRAMS, 'mw_key_fixed', have, answer=False)
    counts = next(e for e in window if e['id'] == 'mw-counts')
    counts['origin'] = [counts['origin'][0], 0.0, 0]
    d = lambda name: f"dataTable('mw_target', idx, '{name}')"
    target = counts | {'id': 'mw-target', 'label': 'target', 'codeSymbol': 'target', 'origin': [counts['origin'][0], -1.8, 0], 'lengthExpr': str(len(set(P))),
                       'keyExpr': d('k'), 'valueExpr': d('v'), 'colorExpr': f"'{GOLD}'"}
    return [wanted_row(P, 7.0, 'p'), *window, target, found_row(MATCHED),
            label('mw-matched', f"concat('matched: ', string({c('matched')}), ' of {len(P)}')", [1.8, -3.1, 0])]


# ── The Code panel: sections, hovers, illustrations ──
def cells(prefix, values, tones=None):
    return [{'id': f'{prefix}{k}', 'value': v, **({'tone': tones[k]} if tones and k in tones else {})} for k, v in enumerate(values)]


def picture(title, items, caption, **rest):
    return {'title': title, 'layout': 'column', 'gap': 'lg', 'align': 'center', 'items': items, 'caption': caption, **rest}


def string_item(text, tones, id='s', name='s'):
    return {'kind': 'array', 'id': id, 'label': name, 'indices': True, 'items': cells('c', text, tones)}


def counts_item(name, header, entries):
    return {'kind': 'map', 'id': name, 'label': name, 'header': header, 'entries': [{'key': k, 'value': str(v), **({'tone': t} if t else {})} for k, v, t in entries]}


def structure_insight():
    """The insight step's own illustration: where the first covering window of each start ends."""
    return picture('The first window that covers t, from each start',
                   [string_item(S, {k: 'accent' for k in sorted(set(ENDS))}),
                    {'kind': 'array', 'id': 'ends', 'label': 'where it ends (index: the start)', 'indices': True,
                     'items': cells('e', map(str, ENDS), {k: 'good' if k == len(ENDS) - 1 else 'accent' for k in range(len(ENDS)) if k == 0 or ENDS[k] != ENDS[k - 1] or k == len(ENDS) - 1})}],
                   'The ends only go up: 5, 10, 12. So right never has to go back when left moves on.')


def sections_brute():
    s = BRUTE_SOURCE
    return [
        {'id': 'mw-b-covers', 'title': 'Does a window cover t?', 'from': line_of(s, 'def covers'), 'to': line_of(s, 'return not Counter'), 'hint': 'Take the window\'s letters away from those of t: nothing may be left.'},
        {'id': 'mw-b-loops', 'title': 'Every start, every end', 'from': line_of(s, 'def min_window_brute'), 'to': line_of(s, '  break'),
         'hint': 'From each start, the first end that covers t is the best for that start.',
         'prompt': 'Explain why the inner loop may stop at the first window that covers t, and what is counted again and again.'},
        {'id': 'mw-b-answer', 'title': 'The shortest', 'from': line_of(s, 'return best'), 'to': line_of(s, 'return best'), 'hint': 'The empty string when nothing covers t.'},
    ]


def annotations_brute():
    s = BRUTE_SOURCE
    return [
        {'line': line_of(s, 'def min_window_brute'), 'text': 'About $n^2/2$ windows, and counting one takes up to $n$ steps: $O(n^3)$ at worst.',
         'concepts': {'main': 'dsa.minimum-window-substring', 'related': ['cs.time-complexity']}, 'see': {'file': 'mw', 'label': 'one pass'}},
        {'line': line_of(s, 'return not Counter'), 'text': 'Subtracting Counters keeps only what is above 0, so what remains is what the window lacks. Repeated letters count: `AABC` needs two `A`s.', 'concepts': {'main': 'dsa.frequency-count'}},
        {'line': line_of(s, '  break'), 'text': 'A window that covers `t` still covers it when it grows, so a later end can only give a longer one.'},
    ]


def structure_brute():
    return picture('min_window_brute: one start, end after end', [string_item(S, {k: 'accent' for k in range(6)})],
                   f'From start 0 the sixth window is the first that covers t. Over all starts: {sum(b["n"] for b in BARS) + sum(N - k for k in range(len(BARS), N))} windows.',
                   ranges=[{'id': 'a', 'from': 's.c0', 'to': 's.c4', 'label': 'no C yet', 'side': 'bottom'},
                           {'id': 'b', 'from': 's.c0', 'to': 's.c5', 'label': 'covers ABC', 'side': 'top', 'tone': 'good'}])


def recipe_brute():
    return recipe('Minimum window, the plain way', [
        {'title': 'For each start', 'text': 'left = 0 … n - 1'},
        {'title': 'For each end from there', 'text': 'count the window from scratch', 'tone': 'bad'},
        {'title': 'The first that covers t', 'text': 'keep it if shorter · go to the next start', 'tone': 'accent'},
        {'title': 'Answer: the shortest', 'text': 'O(n²) windows · O(n³) steps'},
    ], 'Which letters does the next window share with this one?')


def sections_single():
    s = SINGLE_SOURCE
    return [
        {'id': 'mw-1-setup', 'title': 'What is needed', 'from': line_of(s, 'def min_window_single'), 'to': line_of(s, 'size = len(s) + 1'), 'hint': 'right is the place after the window, so its length is right - left.'},
        {'id': 'mw-1-loop', 'title': 'One end moves each turn', 'from': line_of(s, 'while missing == 0'), 'to': line_of(s, 'while missing == 0'),
         'hint': 'Go on while there is a letter to take or a window to shrink.',
         'prompt': 'Explain the condition: what would be missed with only right < len(s), when the last letter completes the window.'},
        {'id': 'mw-1-grow', 'title': 'Something is missing: grow', 'from': line_of(s, 'if missing > 0'), 'to': line_of(s, 'right += 1'),
         'hint': 'A letter lowers missing only while it is needed.'},
        {'id': 'mw-1-shrink', 'title': 'Nothing is missing: record, shrink', 'from': line_of(s, 'else:   '), 'to': line_of(s, 'left += 1'),
         'hint': 'One letter goes; the next turn asks again.',
         'prompt': 'Explain why the window is recorded before the letter is dropped.'},
        {'id': 'mw-1-answer', 'title': 'Cut it out once', 'from': line_of(s, 'return s[start'), 'to': line_of(s, 'return s[start'), 'hint': 'size is still len(s) + 1 when nothing covered t.'},
    ]


def annotations_single():
    s = SINGLE_SOURCE
    return [
        {'line': line_of(s, 'def min_window_single'), 'text': 'Every turn moves one end one place forward, and neither ever steps back: at most $2n$ turns. $O(n + m)$ time, seen at a glance.',
         'concepts': {'main': 'dsa.minimum-window-substring', 'related': ['dsa.sliding-window', 'cs.amortized-analysis']}, 'see': {'file': 'mw', 'label': 'with a for and a while'}},
        {'name': 'need', 'text': 'For each letter, how many more the window needs. Below 0 it has that many to spare, or the letter is not in `t` at all.', 'concepts': {'main': 'dsa.frequency-count', 'related': ['dsa.hash-map']}},
        {'name': 'missing', 'text': 'How many letters of `t` are still lacking, copies counted. It alone decides which end moves.'},
        {'name': 'right', 'text': 'The place just after the window: the next letter to take. The last letter inside is at `right - 1`.'},
        {'name': 'size', 'text': 'The length of the shortest window so far. Only its place is kept: slicing every new best out of `s` could cost $O(n^2)$ in all.'},
        {'line': line_of(s, 'while missing == 0'), 'text': '`missing == 0` keeps it going after the last letter: here the final C completes the window, and `BANC` is found only by shrinking after it.', 'concepts': {'main': 'dsa.sliding-window'}},
        {'line': line_of(s, 'if need[s[left]] > 0'), 'text': 'Above 0 means the letter dropped was not to spare: `t` is no longer covered, so the next turn grows.'},
    ]


def structure_single():
    return picture('min_window_single: all letters taken', [
        string_item(S, {**{k: 'muted' for k in range(9)}, **{k: 'good' for k in range(9, 13)}}),
        counts_item('need', ['letter', 'still needed'], [('A', 0, 'good'), ('B', 0, 'good'), ('C', 0, 'good'), ('N', -1, None)])],
        'right is past the end, but nothing is missing: the loop goes on, records B A N C and drops B.',
        pointers=[{'to': 's.c9', 'label': 'left'}, {'to': 's.c12', 'label': 'right - 1'}])


def recipe_single():
    return recipe('Minimum window in one loop', [
        {'title': 'need = Counter(t)', 'text': 'missing = len(t)'},
        {'title': 'Each turn: is a letter missing?', 'text': 'until none is left to take and t is not covered', 'tone': 'accent'},
        {'title': 'Yes: take s[right]', 'text': 'needed? missing -= 1 · right += 1'},
        {'title': 'No: record, drop s[left]', 'text': 'it was needed? missing += 1 · left += 1'},
        {'title': 'One end moves each turn', 'text': 'at most 2n turns · O(n + m)', 'tone': 'good'},
    ], 'Missing something? Grow. Otherwise shrink.')


def sections_min():
    s = SOURCE
    return [
        {'id': 'mw-setup', 'title': 'What is needed', 'from': line_of(s, 'def min_window'), 'to': line_of(s, 'size = len(s) + 1'), 'hint': 'need counts letter by letter; missing sums up what is lacking in one number.'},
        {'id': 'mw-grow', 'title': 'Grow on the right', 'from': line_of(s, 'for right, ch'), 'to': line_of(s, 'need[ch] -= 1'),
         'hint': 'A letter lowers missing only while it is needed.', 'prompt': 'Explain why need may go below 0, and what such a value means.'},
        {'id': 'mw-shrink', 'title': 'Shrink on the left', 'from': line_of(s, 'while missing == 0'), 'to': line_of(s, 'left += 1'),
         'hint': 'As long as t is covered: record, then drop a letter.',
         'prompt': 'Explain why the window is recorded before the letter is dropped, and when dropping one makes a letter missing.'},
        {'id': 'mw-answer', 'title': 'Cut it out once', 'from': line_of(s, 'return s[start'), 'to': line_of(s, 'return s[start'), 'hint': 'size is still len(s) + 1 when nothing covered t.'},
    ]


def annotations_min():
    s = SOURCE
    return [
        {'line': line_of(s, 'def min_window'), 'text': 'Each letter comes in once and goes out at most once: at most $2n$ moves, plus counting $t$. $O(n + m)$ time; the counts take a place per different letter. `t` must have at least one letter, as LeetCode promises.',
         'concepts': {'main': 'dsa.minimum-window-substring', 'related': ['dsa.sliding-window', 'cs.amortized-analysis']}, 'see': {'file': 'mw-brute', 'label': 'the plain way'}},
        {'name': 'need', 'text': 'For each letter, how many more the window needs. Below 0 it has that many to spare, or the letter is not in `t` at all.', 'concepts': {'main': 'dsa.frequency-count', 'related': ['dsa.hash-map']}},
        {'name': 'missing', 'text': 'How many letters of `t` are still lacking, copies counted. It saves comparing the two counts at every step.'},
        {'name': 'size', 'text': 'The length of the shortest window so far. Only its place is kept: slicing every new best out of `s` could cost $O(n^2)$ in all.'},
        {'line': line_of(s, 'while missing == 0'), 'text': 'A `while`, not an `if`: one new letter on the right can let many go on the left.', 'concepts': {'main': 'dsa.sliding-window'}, 'see': {'file': 'mw-single', 'label': 'the same in one loop'}},
        {'line': line_of(s, 'if need[s[left]] > 0'), 'text': 'Above 0 means the letter dropped was not to spare: `t` is no longer covered.'},
    ]


def structure_min():
    return picture('min_window: the window B A N C', [
        string_item(S, {**{k: 'muted' for k in range(9)}, **{k: 'good' for k in range(9, 13)}}),
        counts_item('need', ['letter', 'still needed'], [('A', 0, 'good'), ('B', 0, 'good'), ('C', 0, 'good'), ('N', -1, None)])],
        'A, B and C are at 0: exactly enough. N is below 0: t has none. Dropping B would make one missing.',
        pointers=[{'to': 's.c9', 'label': 'left'}, {'to': 's.c12', 'label': 'right'}])


def recipe_min():
    return recipe('Minimum window in one pass', [
        {'title': 'need = Counter(t)', 'text': 'missing = len(t)'},
        {'title': 'Take s[right]', 'text': 'needed? missing -= 1 · need -= 1'},
        {'title': 'While nothing is missing', 'text': 'record if shorter · drop s[left]', 'tone': 'accent'},
        {'title': 'Dropped one that was needed', 'text': 'missing += 1: grow again'},
        {'title': 'Each end moves forward only', 'text': 'O(n + m)', 'tone': 'good'},
    ], 'Grow until it covers t, shrink until it no longer does.')


def sections_longest():
    s = LONGEST_SOURCE
    return [
        {'id': 'mw-l-setup', 'title': 'The letters inside', 'from': line_of(s, 'def longest_unique'), 'to': line_of(s, 'left = best = 0'), 'hint': 'An empty window is valid.'},
        {'id': 'mw-l-loop', 'title': 'Grow; shrink while a letter repeats', 'from': line_of(s, 'for right, ch'), 'to': line_of(s, 'best = max('),
         'hint': 'Only the letter just taken can be there twice.',
         'prompt': 'Compare with min_window: when each one shrinks, and why this one records its answer after shrinking and not while.'},
        {'id': 'mw-l-answer', 'title': 'The length', 'from': line_of(s, 'return best'), 'to': line_of(s, 'return best'), 'hint': '0 for the empty string.'},
    ]


def annotations_longest():
    s = LONGEST_SOURCE
    return [
        {'line': line_of(s, 'def longest_unique'), 'text': 'LeetCode 3. $O(n)$: each letter comes in once and goes out at most once.',
         'concepts': {'main': 'dsa.longest-substring-without-repeats', 'related': ['dsa.sliding-window']}, 'see': {'file': 'mw', 'label': 'the shortest that covers t'}},
        {'name': 'count', 'text': 'How often each letter is in the window. A set would do here; counts carry over to the other questions.', 'concepts': {'main': 'dsa.frequency-count'}},
        {'line': line_of(s, 'while count[ch] > 1'), 'text': 'Shrinks while the window is *not* valid. `min_window` shrinks while it *is*.', 'concepts': {'main': 'dsa.sliding-window'}},
        {'line': line_of(s, 'best = max('), 'text': 'After the `while` the window is valid, and the longest valid one that ends here.'},
    ]


def structure_longest():
    return picture('longest_unique: "mzuxt"', [string_item(UNIQUE, {0: 'muted', 1: 'muted', **{k: 'good' for k in range(2, 7)}})],
                   'The t at 0 is no repeat: it left the window long before the second t came in.',
                   ranges=[{'id': 'w', 'from': 's.c2', 'to': 's.c6', 'label': '5 letters, none twice', 'side': 'top', 'tone': 'good'}],
                   pointers=[{'to': 's.c2', 'label': 'left'}, {'to': 's.c6', 'label': 'right'}])


def recipe_longest():
    return recipe('Longest window with no repeat', [
        {'title': 'Take s[right]', 'text': 'count[ch] += 1'},
        {'title': 'While ch is there twice', 'text': 'drop s[left]', 'tone': 'accent'},
        {'title': 'Now it is valid', 'text': 'best = max(best, right - left + 1)', 'tone': 'good'},
    ], 'Longest: shrink until valid, then record. Shortest: record while valid, then shrink.')


def sections_fixed():
    s = FIXED_SOURCE
    return [
        {'id': 'mw-f-setup', 'title': 'What is needed', 'from': line_of(s, 'def find_anagrams'), 'to': line_of(s, 'found = []'), 'hint': 'The same need and missing as in min_window.'},
        {'id': 'mw-f-in', 'title': 'One letter in', 'from': line_of(s, 'for right, ch'), 'to': line_of(s, 'need[ch] -= 1'), 'hint': 'As before.'},
        {'id': 'mw-f-out', 'title': 'One letter out', 'from': line_of(s, 'if right >= len(p)'), 'to': line_of(s, 'missing += 1'), 'hint': 'An if in place of the while: the size decides, not the contents.',
         'prompt': 'Explain why there is no left variable and no inner loop here.'},
        {'id': 'mw-f-found', 'title': 'Nothing missing: an anagram', 'from': line_of(s, 'if missing == 0'), 'to': line_of(s, 'return found'), 'hint': 'len(p) letters that cover p are exactly those of p.'},
    ]


def annotations_fixed():
    s = FIXED_SOURCE
    return [
        {'line': line_of(s, 'def find_anagrams'), 'text': 'LeetCode 438. $O(n + m)$: one letter in and one out for each step, whatever the size of the window.',
         'concepts': {'main': 'dsa.find-anagrams', 'related': ['dsa.sliding-window', 'dsa.frequency-count']}, 'see': {'file': 'mw', 'label': 'a window that grows and shrinks'}},
        {'name': 'out', 'text': 'The oldest letter, `len(p)` places behind `right`: the window is `s[right - len(p) + 1:right + 1]` once it is gone.'},
        {'line': line_of(s, 'if missing == 0'), 'text': 'The window has `len(p)` letters. If none of `p` is missing there is no room for any other letter.'},
    ]


def structure_fixed():
    return picture('find_anagrams: one in, one out', [string_item(ANAGRAMS, {5: 'bad', 6: 'good', 7: 'good', 8: 'good'})],
                   'c comes in at 8 and the a at 5 goes out: what is left, "bac", has every letter of p.',
                   ranges=[{'id': 'w', 'from': 's.c6', 'to': 's.c8', 'label': 'always 3 letters', 'side': 'top', 'tone': 'good'}],
                   pointers=[{'to': 's.c5', 'label': 'out'}, {'to': 's.c8', 'label': 'right'}])


def recipe_fixed():
    return recipe('A window of fixed size', [
        {'title': 'Take s[right]', 'text': 'needed? missing -= 1 · need -= 1'},
        {'title': 'More than m letters?', 'text': 'put back s[right - m]', 'tone': 'accent'},
        {'title': 'Nothing missing', 'text': 'an anagram starts at right - m + 1', 'tone': 'good'},
    ], 'm = len(p). The size is known, so nothing has to be searched for.')


def sections_matched():
    s = MATCHED_SOURCE
    return [
        {'id': 'mw-m-setup', 'title': 'What is asked for, what is there', 'from': line_of(s, 'def find_anagrams_matched'), 'to': line_of(s, 'found = []'), 'hint': 'target never changes; have and matched start at nothing.'},
        {'id': 'mw-m-in', 'title': 'One letter in', 'from': line_of(s, 'for right, ch'), 'to': line_of(s, 'matched += 1'), 'hint': 'Count it first, then ask whether p has room for it.'},
        {'id': 'mw-m-out', 'title': 'One letter out', 'from': line_of(s, 'if right >= len(p)'), 'to': line_of(s, 'have[out] -= 1'), 'hint': 'Ask first, then take it off the count: the other way round from a letter coming in.',
         'prompt': 'Explain why the test comes after the count when a letter comes in, and before it when a letter goes out.'},
        {'id': 'mw-m-found', 'title': 'All matched: an anagram', 'from': line_of(s, 'if matched == len(p)'), 'to': line_of(s, 'return found'), 'hint': 'Every letter in the window is one that p asks for.'},
    ]


def annotations_matched():
    s = MATCHED_SOURCE
    return [
        {'line': line_of(s, 'def find_anagrams_matched'), 'text': 'LeetCode 438, counted forwards. $O(n + m)$, as with `need` and `missing`.',
         'concepts': {'main': 'dsa.find-anagrams', 'related': ['dsa.sliding-window', 'dsa.frequency-count']}, 'see': {'file': 'mw-fixed', 'label': 'the same, counting what is missing'}},
        {'name': 'target', 'text': 'How often `p` has each letter. It never changes; a letter that is not in `p` counts 0.', 'concepts': {'main': 'dsa.frequency-count'}},
        {'name': 'have', 'text': 'How often each letter is in the window. Where the other version keeps `need`, this is `target - need`.', 'concepts': {'main': 'dsa.frequency-count'}},
        {'name': 'matched', 'text': 'How many letters of the window `p` asks for, copies included: `len(p) - missing` of the other version.'},
        {'name': 'out', 'text': 'The oldest letter, `len(p)` places behind `right`.'},
        {'line': line_of(s, 'if have[ch] <= target[ch]'), 'text': 'Counted already: up to `target[ch]` copies match, any more are to spare.'},
        {'line': line_of(s, 'if have[out] <= target[out]'), 'text': 'Not taken off yet: if there are more copies than `p` asks for, a spare one goes and nothing is lost.'},
        {'line': line_of(s, 'if matched == len(p)'), 'text': 'The window has `len(p)` letters and all of them match, so it is `p` in some order.'},
    ]


def structure_matched():
    return picture('find_anagrams_matched: count what is there', [string_item(ANAGRAMS, {5: 'bad', 6: 'good', 7: 'good', 8: 'good'})],
                   'c comes in at 8 and matches; the a at 5 was one of two, so it goes out as a spare. matched is 3.',
                   ranges=[{'id': 'w', 'from': 's.c6', 'to': 's.c8', 'label': 'matched = 3 = len(p)', 'side': 'top', 'tone': 'good'}],
                   pointers=[{'to': 's.c5', 'label': 'out'}, {'to': 's.c8', 'label': 'right'}])


def recipe_matched():
    return recipe('A fixed window, counted forwards', [
        {'title': 'Take s[right]', 'text': 'have += 1 · still within target? matched += 1'},
        {'title': 'More than m letters?', 'text': 'within target? matched -= 1 · have -= 1', 'tone': 'accent'},
        {'title': 'matched is m', 'text': 'an anagram starts at right - m + 1', 'tone': 'good'},
    ], 'm = len(p). In: count, then test. Out: test, then count.')


def sections_distinct():
    s = DISTINCT_SOURCE
    return [
        {'id': 'mw-k-setup', 'title': 'The letters inside', 'from': line_of(s, 'def longest_k_distinct'), 'to': line_of(s, 'left = best = 0'), 'hint': 'One key for each different letter.'},
        {'id': 'mw-k-loop', 'title': 'Grow; shrink while there are too many', 'from': line_of(s, 'for right, ch'), 'to': line_of(s, 'best = max('),
         'hint': 'The loop of longest_unique with another test.',
         'prompt': 'Explain why a letter has to be deleted when its count reaches 0, and what would go wrong if it stayed.'},
        {'id': 'mw-k-answer', 'title': 'The length', 'from': line_of(s, 'return best'), 'to': line_of(s, 'return best'), 'hint': '0 when k is 0.'},
    ]


def annotations_distinct():
    s = DISTINCT_SOURCE
    return [
        {'line': line_of(s, 'def longest_k_distinct'), 'text': 'LeetCode 340 (and 904, with $k = 2$). $O(n)$ time; never more than $k + 1$ keys.',
         'concepts': {'main': 'dsa.longest-k-distinct', 'related': ['dsa.sliding-window', 'dsa.hash-map']}, 'see': {'file': 'mw-longest', 'label': 'no letter twice'}},
        {'name': 'count', 'text': 'A plain dict: its number of keys is the number of different letters in the window.', 'concepts': {'main': 'dsa.frequency-count', 'related': ['dsa.hash-map']}},
        {'line': line_of(s, 'del count[out]'), 'text': 'Without this, a letter that has left would still be counted, and the window would shrink too far.'},
    ]


def structure_distinct():
    return picture('longest_k_distinct: "bbaab", k = 2', [
        string_item(DISTINCT, {**{k: 'muted' for k in range(3)}, **{k: 'good' for k in range(3, 8)}}),
        counts_item('count', ['letter', 'in the window'], [('b', 3, 'good'), ('a', 2, 'good')])],
        'Two keys, so two different letters. e and c have left, and their keys with them.',
        pointers=[{'to': 's.c3', 'label': 'left'}, {'to': 's.c7', 'label': 'right'}])


def recipe_distinct():
    return recipe('At most k different letters', [
        {'title': 'Take s[right]', 'text': 'count[ch] += 1'},
        {'title': 'While len(count) > k', 'text': 'drop s[left] · delete its key at 0', 'tone': 'accent'},
        {'title': 'Now it is valid', 'text': 'best = max(best, right - left + 1)', 'tone': 'good'},
    ], 'The same loop; only the test for a valid window is new.')


def sections_counted():
    s = COUNTED_SOURCE
    return [
        {'id': 'mw-c-setup', 'title': 'The letters inside, and how many differ', 'from': line_of(s, 'def longest_k_distinct_counted'), 'to': line_of(s, 'left = best = 0'), 'hint': 'distinct is the number of counts above 0.'},
        {'id': 'mw-c-in', 'title': 'A letter comes in', 'from': line_of(s, 'for right, ch'), 'to': line_of(s, 'count[ch] += 1'),
         'hint': 'Test, then count.', 'prompt': 'Explain why count[ch] is tested before it is raised.'},
        {'id': 'mw-c-shrink', 'title': 'Shrink while there are too many', 'from': line_of(s, 'while distinct > k'), 'to': line_of(s, 'left += 1'),
         'hint': 'Count, then test.', 'prompt': 'Explain why count[out] is tested after it is lowered, and why no key has to be deleted.'},
        {'id': 'mw-c-answer', 'title': 'The length', 'from': line_of(s, 'best = max('), 'to': line_of(s, 'return best'), 'hint': '0 when k is 0.'},
    ]


def annotations_counted():
    s = COUNTED_SOURCE
    return [
        {'line': line_of(s, 'def longest_k_distinct_counted'), 'text': 'LeetCode 340 again. $O(n)$ time; a key for every different letter of $s$, not only those in the window.',
         'concepts': {'main': 'dsa.longest-k-distinct', 'related': ['dsa.sliding-window', 'dsa.frequency-count']}, 'see': {'file': 'mw-distinct', 'label': 'len(count) as the test'}},
        {'name': 'count', 'text': 'A `Counter` answers 0 for a letter it has not seen, so no `get` is needed.', 'concepts': {'main': 'dsa.frequency-count', 'related': ['dsa.hash-map']}},
        {'name': 'distinct', 'text': 'Changes only when a count leaves 0 or returns to it. The same idea as `missing` in min_window.'},
    ]


def structure_counted():
    return picture('longest_k_distinct_counted: "bbaab", k = 2', [
        string_item(DISTINCT, {**{k: 'muted' for k in range(3)}, **{k: 'good' for k in range(3, 8)}}),
        counts_item('count', ['letter', 'in the window'], [('e', 0, 'muted'), ('c', 0, 'muted'), ('b', 3, 'good'), ('a', 2, 'good')])],
        'Four keys, but only two above 0: distinct is 2. e and c have left and stay at 0.',
        pointers=[{'to': 's.c3', 'label': 'left'}, {'to': 's.c7', 'label': 'right'}])


def recipe_counted():
    return recipe('At most k different letters, counted', [
        {'title': 'Take s[right]', 'text': 'was it at 0? distinct += 1 · count += 1'},
        {'title': 'While distinct > k', 'text': 'drop s[left]: count -= 1 · now at 0? distinct -= 1', 'tone': 'accent'},
        {'title': 'Now it is valid', 'text': 'best = max(best, right - left + 1)', 'tone': 'good'},
    ], 'In: test, then count. Out: count, then test.')


def steps(card_ids, keep):
    """The scene's steps: (codeFiles, data, steps). keep: elements every step shows."""
    brute, single, window, longest, fixed, matched, distinct, counted = brute_trace(), single_trace(), window_trace(), longest_trace(), fixed_trace(), matched_trace(), distinct_trace(), counted_trace()
    tried, moves = brute[-1]['tried'], window[-1]['moves']
    clear = [{'id': '*'}, {'type': 'slider'}]
    slider = lambda trace: [{'id': 'frame', 'label': 'Execution state', 'min': 0, 'max': len(trace) - 1, 'step': 1, 'default': 0, 'reset': True}]
    data = {BRUTE: brute, SINGLE: single, WINDOW: window, LONGEST: longest, FIXED: fixed, MATCHED: matched, KDIST: distinct, COUNTED: counted,
            'mw_target': [{'k': k, 'v': v} for k, v in Counter(P).items()],
            **{f'mw_s_{text}': [{'t': ch} for ch in text] for text in (S, T, UNIQUE, ANAGRAMS, P, DISTINCT)},
            **{f'mw_bars{n}': [b for b in BARS if b['n'] == n] for n in LENGTHS},
            'mw_bar_tone': [{'c': c} for c in (NODE, NODE_NOW, NODE_DONE)]}
    at = lambda trace, step, name: [{'line': f['line'], 'scene': SCENE, 'step': step, 'snapshot': k, 'label': f"{name} · {f['message']}"} for k, f in enumerate(trace)]
    file = lambda id, name, source, secs, notes, struct, rec, **rest: {
        'id': id, 'path': f'interview/{name}.py', 'language': 'python', 'source': source, 'sections': cover(source, secs),
        'annotations': hoverable(source, notes), 'structure': struct, 'recipe': rec, **rest}
    files = [
        file('mw', 'min_window', SOURCE, sections_min(), annotations_min(), structure_min(), recipe_min(), locations=at(window, 'optimal', 'Window')),
        file('mw-single', 'min_window_single', SINGLE_SOURCE, sections_single(), annotations_single(), structure_single(), recipe_single(), locations=at(single, 'single-loop', 'One loop')),
        file('mw-brute', 'min_window_brute', BRUTE_SOURCE, sections_brute(), annotations_brute(), structure_brute(), recipe_brute(), locations=at(brute, 'brute-force', 'Brute force')),
        file('mw-longest', 'longest_unique', LONGEST_SOURCE, sections_longest(), annotations_longest(), structure_longest(), recipe_longest(), locations=at(longest, 'longest', 'Longest')),
        file('mw-fixed', 'find_anagrams', FIXED_SOURCE, sections_fixed(), annotations_fixed(), structure_fixed(), recipe_fixed(), locations=at(fixed, 'fixed-window', 'Anagrams')),
        file('mw-matched', 'find_anagrams_matched', MATCHED_SOURCE, sections_matched(), annotations_matched(), structure_matched(), recipe_matched(), locations=at(matched, 'matched-window', 'Anagrams, matched')),
        file('mw-distinct', 'longest_k_distinct', DISTINCT_SOURCE, sections_distinct(), annotations_distinct(), structure_distinct(), recipe_distinct(), locations=at(distinct, 'k-distinct', 'k distinct')),
        file('mw-distinct-counted', 'longest_k_distinct_counted', COUNTED_SOURCE, sections_counted(), annotations_counted(), structure_counted(), recipe_counted(), locations=at(counted, 'k-distinct-counted', 'k distinct, counted')),
    ]
    side = lambda prefix, items, y, gap=0.8: [note(f'{prefix}-{i}', t, [1.8, round(y - gap * i, 3), 0], c, 12) for i, (t, c) in enumerate(items)]
    # The code's inputs and its dict of counts, which a run records under names of its own. target has the letters of s
    # that p lacks too, at 0, as a Counter answers for them.
    names = {BRUTE: {'s': repr(S), 't': repr(T)}, SINGLE: {'s': repr(S), 't': repr(T), 'need': col(SINGLE, 'tally')}, WINDOW: {'s': repr(S), 't': repr(T), 'need': col(WINDOW, 'tally')}, LONGEST: {'s': repr(UNIQUE), 'count': col(LONGEST, 'tally')},
             FIXED: {'s': repr(ANAGRAMS), 'p': repr(P), 'need': col(FIXED, 'tally')}, MATCHED: {'s': repr(ANAGRAMS), 'p': repr(P), 'target': repr({ch: P.count(ch) for ch in sorted(set(P + ANAGRAMS))}), 'have': col(MATCHED, 'tally')}, KDIST: {'s': repr(DISTINCT), 'k': str(K), 'count': col(KDIST, 'tally')},
             COUNTED: {'s': repr(DISTINCT), 'k': str(K), 'count': col(COUNTED, 'tally')}}
    follow = lambda name, file_id: {'file': file_id, 'lineExpr': col(name, 'line'), 'codeNames': names[name]}
    final = len(BARS) - 1
    steps = [
        {'id': 'problem', 'title': 'The problem',
         'description': 'Find the shortest piece of s that contains every letter of t, copies included, in any order (LC 76). If there is none, return the empty string.',
         'prompt': 'Teach LeetCode 76 from this string. Have the learner find a window with an A, a B and a C by eye, then a shorter one. Agree on the details: the letters may come in any order, other letters may lie between them, and a letter that is twice in t is needed twice. A substring is one unbroken piece. Say that the same method also gives the longest substring without a repeat (LC 3), later in this scene.',
         'remove': clear, 'add': [*keep, string_row(S, 4.0, f"'{SOFT}'"), row('mw-t', 't', str(len(T)), f"dataTable('mw_s_{T}', idx, 't')", 1.6, len(T), size=1.0, codeSymbol='t', colorExpr=f"'{PINK}'"),
                                  *side('mw-q', [('min_window(s, t) → the shortest piece of s with every letter of t', TEXT), ('any order, other letters allowed in between', TEXT),
                                                 ('Which is the shortest you can see?', GOLD)], -0.4, 0.9)]},
        {'id': 'brute-force', 'title': 'Brute force first',
         'description': 'From every start, try every end until the window covers t, and keep the shortest. There are O(n²) windows, and each one is counted from scratch: O(n³) at worst.',
         'descriptionExpr': col(BRUTE, 'message'),
         'prompt': f'Step through. From start 0 every end is shown; after that, one frame for each start. Each bar is the first window from that start that covers t. Ask what changes between two windows tried one after the other (one letter), and how much is counted again. At the end ({tried} windows) ask what the learner notices about where the bars end.',
         'sliders': slider(brute), 'codeRef': follow(BRUTE, 'mw-brute'), 'remove': clear, 'add': [*keep, *brute_elements()]},
        {'id': 'insight', 'title': 'The insight',
         'description': 'The right ends never step back: 5, then 10, then 12. If the window from left needs to reach right, the window from left + 1 has fewer letters and needs to reach at least as far. So both ends only move forward.',
         'prompt': 'Each bar is the first window from its start that covers t. Ask where they end, and why the end cannot move back when the start moves on: if s[left + 1..r] covers t, so does s[left..r], which is longer. Then ask what that saves: right never restarts, so one pass is enough. Last, ask what has to be known to tell whether the window still covers t after a letter leaves.',
         'structure': structure_insight(), 'codeRef': {'file': 'mw-single', 'line': line_of(SINGLE_SOURCE, 'if missing > 0')},
         'remove': clear, 'add': [*keep, wanted_row(T, 7.0), string_row(S, 5.2, f"idx == 5 or idx == 10 or idx == 12 ? '{GOLD}' : '{SOFT}'", labelSide='left'),
                                  *bars(lambda i: str(sum(b['n'] == LENGTHS[i] for b in BARS)), lambda k: f"{k} == {final} ? '{NODE_DONE}' : '{NODE}'"),
                                  *side('mw-i', [('The right ends (gold) never step back', GOLD), ('Grow on the right until t is covered; shrink on the left while it is', TEXT),
                                                 (f'At most {2 * N} moves in place of {tried} windows counted from scratch', TEAL)], -3.0)]},
        {'id': 'single-loop', 'title': 'One loop, one move a turn',
         'description': f'Each turn asks one question: is a letter missing? If so, take the next one on the right. If not, record the window and drop its left letter. Each turn moves one end forward: {single[-1]["moves"]} turns here, O(n + m) in general.',
         'descriptionExpr': col(SINGLE, 'message'),
         'prompt': 'Step through. Before each turn ask which end moves, and whether missing changes. right marks the next letter to take, so the window is s[left:right]. At the first full window ask why it is recorded before a letter is dropped. When the second A comes in, ask how many letters can now go. Ask what a value below 0 in need means. Once the last letter is in, ask why the loop must go on (its condition: missing == 0). At the end ask how many turns there can be at most.',
         'sliders': slider(single), 'codeRef': follow(SINGLE, 'mw-single'), 'remove': clear, 'add': [*keep, *min_elements(SINGLE, last='last')]},
        {'id': 'optimal', 'title': 'The optimal solution',
         'description': f'The same moves, grouped by letter: a for takes the letters, an inner while shrinks. Take letters on the right until nothing is missing; then record the window and drop letters on the left while t is still covered. Each end only moves forward: {moves} moves here, O(n + m) in general.',
         'descriptionExpr': col(WINDOW, 'message'),
         'prompt': 'The same algorithm as the step before, in the form seen most often and used by the next steps. Ask what in it plays the part of each branch of min_window_single, and why right is now the last letter inside (right - left + 1). Step through. Before each letter comes in, ask whether missing goes down. At the first full window ask what to do next, and why it is recorded before a letter is dropped. When the second A comes in, ask how many letters can now go, and why the first B may leave. Ask what a value below 0 in need means. At the end ask why a loop inside a loop is still O(n).',
         'sliders': slider(window), 'codeRef': follow(WINDOW, 'mw'), 'remove': clear, 'add': [*keep, *min_elements(WINDOW)]},
        {'id': 'longest', 'title': 'The longest window: no repeats',
         'description': 'The other half of the question (LC 3): the longest piece with no letter twice. The same loop, turned round: shrink while the window is not valid, and record once it is.',
         'descriptionExpr': col(LONGEST, 'message'),
         'prompt': 'Step through and compare with the step before. Ask when each version shrinks (this one while the window is not valid, min_window while it is) and where each records its answer. When the last t comes in, ask whether it is a repeat: the first t has already left. Ask why only the letter just taken can be there twice.',
         'sliders': slider(longest), 'codeRef': follow(LONGEST, 'mw-longest'), 'remove': clear,
         'add': [*keep, *longest_elements(LONGEST, UNIQUE, COUNT)]},
        {'id': 'fixed-window', 'title': 'Follow-up: a fixed-size window',
         'description': 'Find every anagram of p in s (LC 438). An anagram has exactly len(p) letters, so the window keeps that size: for each letter that comes in, the oldest goes out.',
         'descriptionExpr': col(FIXED, 'message'),
         'prompt': 'Step through. Ask why the window never needs another size, and which letter goes out as each comes in. When nothing is missing, ask why the window cannot hold any extra letter. Compare with min_window: the while became an if, and left is worked out from right.',
         'sliders': slider(fixed), 'codeRef': follow(FIXED, 'mw-fixed'), 'remove': clear, 'add': [*keep, *fixed_elements()]},
        {'id': 'matched-window', 'title': 'The same window, counting what matches',
         'description': 'The same moves, counted the other way: target holds what p asks for and never changes, have holds what is in the window, and matched counts up to len(p) where missing counted down to 0.',
         'descriptionExpr': col(MATCHED, 'message'),
         'prompt': 'Step through and compare with the step before: the window makes the same moves and finds the same places. Before each letter comes in, ask whether matched goes up. When a letter comes in that p already has enough of, ask why it does not count. Before the oldest goes out, ask whether matched goes down, and why have[out] is tested before it is lowered while have[ch] is tested after it is raised. At the end ask what need and missing are in terms of target, have and matched (need = target - have, missing = len(p) - matched).',
         'sliders': slider(matched), 'codeRef': follow(MATCHED, 'mw-matched'), 'remove': clear, 'add': [*keep, *matched_elements()]},
        {'id': 'k-distinct', 'title': 'Follow-up: at most k distinct letters',
         'description': f'The longest piece with at most k different letters (LC 340), here k = {K}. The loop of the longest window, with one test changed: too many keys in the dict.',
         'descriptionExpr': col(KDIST, 'message'),
         'prompt': 'Step through. Before each letter, ask whether the window stays valid. When the third letter comes in, ask how far left has to go. Ask why a key is deleted when its count reaches 0. Then have the learner state the general pattern: what makes a window valid, what to keep to know it, and when to record.',
         'sliders': slider(distinct), 'codeRef': follow(KDIST, 'mw-distinct'), 'remove': clear,
         'add': [*keep, *longest_elements(KDIST, DISTINCT, PRESENT, ('len(count)', f"arrayCount({col(KDIST, 'keys')})"))]},
        {'id': 'k-distinct-counted', 'title': 'The same window, counting distinct letters',
         'description': 'The same moves with a Counter, and the number of different letters kept beside it in distinct: up when a count leaves 0, down when one returns to 0. No key is deleted.',
         'descriptionExpr': col(COUNTED, 'message'),
         'prompt': 'Step through and compare with the step before: the window makes the same moves. Before each letter comes in, ask whether distinct goes up, and why count[ch] is tested before it is raised. Before one goes out, ask whether distinct goes down, and why count[out] is tested after it is lowered. When c has left, point at its key, still there at 0, and ask why len(count) could no longer be used. Then ask what each version pays: this one keeps a key for every letter ever seen, the other never more than k + 1.',
         'sliders': slider(counted), 'codeRef': follow(COUNTED, 'mw-distinct-counted'), 'remove': clear,
         'add': [*keep, *longest_elements(COUNTED, DISTINCT, PRESENT, ('distinct', col(COUNTED, 'distinct')))]},
        {'id': 'practice', 'title': 'Practice next',
         'description': 'LeetCode 3 and 76 from memory, then 567 (is some anagram inside?), 209 (the shortest sum of at least a target, positive numbers), 904 (k = 2) and 424 (longest repeat after k changes).',
         'prompt': 'Suggest 3 and 76 from memory, then 567, 209, 904 and 424. For each, ask three things: what makes a window valid, what must be kept to know it, and whether the answer is recorded while shrinking (shortest) or after (longest). For 209 ask why negative numbers would break the window.',
         'remove': clear, 'add': [*keep, *side('mw-pr', [
             ('3 Longest Substring Without Repeats: from memory', GOLD), ('76 Minimum Window Substring: from memory', GOLD),
             ('567 Permutation in String: the fixed window, yes or no', TEXT), ('209 Minimum Size Subarray Sum: a sum in place of counts', TEXT),
             ('904 Fruit Into Baskets: at most 2 distinct', TEXT), ('424 Character Replacement: k changes allowed', TEAL)], 3.8, 0.9)]},
    ]
    return files, data, steps
