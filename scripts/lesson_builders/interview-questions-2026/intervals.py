"""Merge Intervals and its relatives (LeetCode 56, 57, 986, 435, 253): the steps of the intervals scene, the code they
run, and the recorded runs.

- Six intervals on a line from 0 to 20: the brute force and the merge run on them; the free times are what lies between.
- Insert Interval and Interval List Intersections take lists that are sorted already.
- Non-overlapping Intervals sorts by end: the one that ends first leaves the most room.
- Five meetings: the rooms they need, with a heap of end times, then with +1 / -1 events swept in order. Then daily jobs,
  one of which runs past midnight.

        lane 6  |1---5|                     one lane an interval, in the order the code takes them
        lane 5    |2-4|
        ...
        lane 0  |1-------7| |8----12|       what the code has built so far

Each frame records the line it ran (found by its text, never a number), the variables, and the bars to draw.
"""
import heapq

from lru_cache import GOLD, PINK, TEAL, col, color_key, cover, hoverable, line_of, note, recipe
from min_window import cells, picture
from serialize_tree import NODE, NODE_DONE, NODE_NOW, NODE_OVER, NODE_WAIT, SOFT, TEXT, row
from word_break import label, nodes

SCENE = 'intervals'
INTERVALS = [[8, 10], [1, 5], [15, 18], [2, 4], [4, 7], [9, 12]]
OPENS, CLOSES = 0, 20
CALENDAR, NEW = [[1, 3], [5, 7], [9, 11], [14, 16], [18, 19]], [6, 12]
LIST_A, LIST_B = [[0, 3], [5, 10], [13, 16], [18, 20]], [[1, 6], [8, 12], [15, 19]]
CROWDED = [[1, 10], [2, 4], [3, 5], [4, 7], [6, 8], [8, 10]]
MEETINGS = [[10, 14], [9, 12], [13, 16], [11, 13], [12, 15]]
JOBS = [[22, 4], [1, 6], [3, 9], [8, 23]]          # hours of the day; the first runs past midnight

BRUTE_SOURCE = """def overlapping_pair(intervals):
    for i in range(len(intervals)):
        for j in range(i + 1, len(intervals)):
            a, b = intervals[i], intervals[j]
            if a[0] <= b[1] and b[0] <= a[1]:       # each starts before the other ends
                return i, j
    return None


def merge_brute(intervals):
    merged = list(intervals)
    pair = overlapping_pair(merged)
    while pair:
        i, j = pair
        a, b = merged[i], merged.pop(j)
        merged[i] = [min(a[0], b[0]), max(a[1], b[1])]
        pair = overlapping_pair(merged)             # start over: the new one may touch others
    return sorted(merged)
"""

SOURCE = """def merge(intervals):
    merged = []
    for start, end in sorted(intervals):
        if merged and start <= merged[-1][1]:       # it overlaps the last one: extend it
            merged[-1][1] = max(merged[-1][1], end)
        else:
            merged.append([start, end])
    return merged
"""

GAPS_SOURCE = """def free_times(busy, opens, closes):
    free = []
    until = opens                           # busy up to here, as far as we know
    for start, end in sorted(busy):
        if start > until:                   # nothing covers until..start
            free.append([until, start])
        until = max(until, end)
    if until < closes:
        free.append([until, closes])
    return free
"""

INSERT_SOURCE = """def insert(intervals, new):
    start, end = new
    out = []
    for k, (s, e) in enumerate(intervals):
        if e < start:                       # ends before the new one: untouched
            out.append([s, e])
        elif s <= end:                      # overlaps it: take it in
            start, end = min(start, s), max(end, e)
        else:                               # starts after it: so do all the rest
            return out + [[start, end]] + intervals[k:]
    return out + [[start, end]]
"""

BOTH_SOURCE = """def intersections(a, b):
    i = j = 0
    both = []
    while i < len(a) and j < len(b):
        start = max(a[i][0], b[j][0])       # both have begun
        end = min(a[i][1], b[j][1])         # and neither has ended
        if start <= end:
            both.append([start, end])
        if a[i][1] < b[j][1]:               # the one that ends first is done
            i += 1
        else:
            j += 1
    return both
"""

KEEP_SOURCE = """def erase_overlaps(intervals):
    removed = 0
    until = float('-inf')                   # where the last one kept ends
    for start, end in sorted(intervals, key=lambda x: x[1]):
        if start >= until:                  # room for it: keep it
            until = end
        else:
            removed += 1
    return removed
"""

ROOMS_SOURCE = """import heapq


def min_rooms(meetings):
    ends = []                               # min-heap: when each room is free again
    for start, end in sorted(meetings):
        if ends and ends[0] <= start:       # the first room to empty is free by now
            heapq.heapreplace(ends, end)
        else:                               # every room is taken: open one more
            heapq.heappush(ends, end)
    return len(ends)
"""

SWEEP_SOURCE = """def min_rooms_sweep(meetings):
    events = []
    for start, end in meetings:
        events += [(start, 1), (end, -1)]
    busy = rooms = 0
    for time, change in sorted(events):     # at the same time -1 comes before +1
        busy += change
        rooms = max(rooms, busy)
    return rooms
"""

DAILY_SOURCE = """def servers_daily(jobs, day=24):
    events = []
    for start, end in jobs:
        if start < end:
            pieces = [(start, end)]
        else:                               # past midnight: tonight, then tomorrow morning
            pieces = [(start, day), (0, end)]
        for s, e in pieces:
            events += [(s, 1), (e, -1)]
    busy = servers = 0
    for time, change in sorted(events):
        busy += change
        servers = max(servers, busy)
    return servers
"""


# ── The code, run on the intervals the steps draw ──
def function(source, name):
    space = {}
    exec(source, space)   # our own source, above
    return space[name]


MERGED = function(SOURCE, 'merge')(INTERVALS)
FREE = function(GAPS_SOURCE, 'free_times')(INTERVALS, OPENS, CLOSES)
INSERTED = function(INSERT_SOURCE, 'insert')(CALENDAR, NEW)
BOTH = function(BOTH_SOURCE, 'intersections')(LIST_A, LIST_B)
REMOVED = function(KEEP_SOURCE, 'erase_overlaps')(CROWDED)
ROOMS = function(ROOMS_SOURCE, 'min_rooms')(MEETINGS)
SERVERS = function(DAILY_SOURCE, 'servers_daily')(JOBS)
UNSPLIT = function(SWEEP_SOURCE, 'min_rooms_sweep')(JOBS)      # what the sweep says when midnight is forgotten
assert MERGED == function(BRUTE_SOURCE, 'merge_brute')(INTERVALS) == [[1, 7], [8, 12], [15, 18]]
assert FREE == [[0, 1], [7, 8], [12, 15], [18, 20]] and INSERTED == [[1, 3], [5, 12], [14, 16], [18, 19]]
assert BOTH == [[1, 3], [5, 6], [8, 10], [15, 16], [18, 19]]
assert REMOVED == 3 and ROOMS == function(SWEEP_SOURCE, 'min_rooms_sweep')(MEETINGS) == 3 and (SERVERS, UNSPLIT) == (3, 2)

WAIT, NOW, OTHER, GOOD, GONE, USED = range(6)          # a bar's tone
BAR_COLOR = [NODE, NODE_NOW, NODE_WAIT, NODE_DONE, NODE_OVER, '#3a4757']
text_of = lambda x: f'{x[0]}–{x[1]}'
times = lambda n, word: f'{n} {word}' + ('' if n == 1 else 's')


def frame(line, message, bars, at=None, so_far=(), **values):
    """One state: its line, its bars (interval, lane, tone, and its text when it is not the interval), where the
    dashed line stands, the result so far as text, and the code's variables by name."""
    tones = [[b for b in bars if b[2] == t] for t in range(len(BAR_COLOR))]
    drawn = {}
    for t, bars in enumerate(tones):       # a column each, for arrayAt reads flat arrays only
        drawn |= {f'bS{t}': [b[0][0] for b in bars], f'bE{t}': [b[0][1] for b in bars], f'bL{t}': [b[1] for b in bars], f'bT{t}': [b[3] if len(b) > 3 else text_of(b[0]) for b in bars]}
    return {'line': line, 'message': message, **drawn, 'at': -99 if at is None else at, 'outT': [text_of(x) for x in so_far], **values}


copy = lambda xs: [list(x) for x in xs]


# ── Every pair, until none overlaps ──
def evened(frames):
    """Every frame with the same names, None where one has no value yet: the first frame says what a run records."""
    names = dict.fromkeys(name for f in frames for name in f)
    return [{name: f.get(name) for name in names} for f in frames]


def brute_trace():
    """merge_brute: every test of the first search, then only the pair each further search finds."""
    L = lambda text: line_of(BRUTE_SOURCE, text)
    n, merged, frames, tested, first, asked = len(INTERVALS), copy(INTERVALS), [], 0, True, set()
    lane = lambda k: n - k
    share = lambda a, b: a[0] <= b[1] and b[0] <= a[1]

    def emit(line, message, tones=None, **values):
        frames.append(frame(line, message, [(x, lane(k), (tones or {}).get(k, WAIT)) for k, x in enumerate(merged)], tested=tested, intervals=copy(merged), **values))

    emit(L('merged = list'), f'{n} intervals in no order. Look for two that overlap, merge them, and look again.')
    while True:
        pair, before, again = None, tested, 0
        for i in range(len(merged)):
            for j in range(i + 1, len(merged)):
                tested += 1
                a, b = merged[i], merged[j]
                hit, question = share(a, b), (tuple(a), tuple(b))
                again += question in asked
                asked.add(question)
                if first or hit:
                    emit(L('if a[0] <= b[1]'), f'{text_of(a)} and {text_of(b)}: ' + ('they overlap.' if hit else 'apart.')
                         + ('' if first else f' That took {tested - before} tests, {again} of them asked before.' if again else f' That took {tested - before} tests.'), {i: NOW, j: OTHER}, a=a, b=b)
                if hit:
                    pair = i, j
                    break
            if pair:
                break
        if not pair:
            break
        i, j = pair
        a, b = merged[i], merged.pop(j)
        merged[i] = [min(a[0], b[0]), max(a[1], b[1])]
        emit(L('merged[i] = [min'), f'Merge them: {text_of(merged[i])}. The list has changed, so the search starts over.', {i: NOW})
        first = False
    emit(L('return None'), f'{times(tested - before, "test")} and no pair overlaps: done, after {tested} tests in all.', {k: GOOD for k in range(len(merged))})
    merged.sort()
    emit(L('return sorted'), f'{", ".join(map(text_of, merged))}. Which of those {tested} tests could have been skipped?', {k: GOOD for k in range(len(merged))})
    assert merged == MERGED
    return frames


# ── Sorted by start ──
def merge_trace():
    L = lambda text: line_of(SOURCE, text)
    order, merged, frames = sorted(INTERVALS), [], []
    n = len(order)

    def emit(line, message, k=-1, last=False, **values):
        bars = [(x, n - m, NOW if m == k else USED if m < k else WAIT) for m, x in enumerate(order)]
        bars += [(x, 0, OTHER if last and m == len(merged) - 1 else GOOD) for m, x in enumerate(merged)]
        frames.append(frame(line, message, bars, merged[-1][1] if merged else None, merged, merged=copy(merged), **values))

    emit(L('merged = []'), 'Sorted by start, the intervals form a staircase. Nothing is merged yet.')
    for k, (start, end) in enumerate(order):
        x = text_of((start, end))
        hit = bool(merged) and start <= merged[-1][1]
        emit(L('if merged and'), f'{x}: nothing to compare with yet.' if not merged else
             f'{x} starts at {start}, and the last one ends at {merged[-1][1]}: ' + ('they overlap.' if hit else 'a gap, so nothing before it can reach it either.'), k, True, start=start, end=end)
        if hit:
            was = merged[-1][1]
            merged[-1][1] = max(was, end)
            emit(L('merged[-1][1] = max'), f'The last one now ends at max({was}, {end}) = {merged[-1][1]}.' + (f' {x} lay inside it.' if end <= was else ''), k, True, start=start, end=end)
        else:
            merged.append([start, end])
            emit(L('merged.append'), f'{x} starts a new one.', k, True, start=start, end=end)
    emit(L('return merged'), f'{", ".join(map(text_of, merged))}: one comparison for each interval, after the sort.', n)
    assert merged == MERGED
    return frames


# ── What no interval covers ──
def gaps_trace():
    L = lambda text: line_of(GAPS_SOURCE, text)
    order, free, until, frames = sorted(INTERVALS), [], OPENS, []
    n = len(order)

    def emit(line, message, k=-1, new=False, **values):
        bars = [(x, n - m, NOW if m == k else USED if m < k else WAIT) for m, x in enumerate(order)]
        bars += [(x, 0, OTHER if new and m == len(free) - 1 else GOOD) for m, x in enumerate(free)]
        frames.append(frame(line, message, bars, until, free, free=copy(free), until=until, opens=OPENS, closes=CLOSES, **values))

    emit(L('until = opens'), f'The same staircase; now keep what nothing covers. The day opens at {OPENS}, so nothing is busy up to there.')
    for k, (start, end) in enumerate(order):
        gap = start > until
        emit(L('if start > until'), f'{text_of((start, end))} starts at {start}; busy until {until}: ' + (f'nothing covers {until} to {start}.' if gap else 'no gap.'), k, start=start, end=end)
        if gap:
            free.append([until, start])
            emit(L('free.append([until, start])'), f'{text_of(free[-1])} is free.', k, True, start=start, end=end)
        was, until = until, max(until, end)
        emit(L('until = max'), f'Busy until max({was}, {end}) = {until}.', k, start=start, end=end)
    emit(L('if until < closes'), f'After the last one: busy until {until}, and the day closes at {CLOSES}.', n)
    free.append([until, CLOSES])
    emit(L('free.append([until, closes])'), f'So {text_of(free[-1])} is free too. The end is easy to forget.', n, True)
    emit(L('return free'), f'Free: {", ".join(map(text_of, free))}.', n)
    assert free == FREE
    return frames


# ── One more, into a list that is sorted and has no overlaps ──
def insert_trace():
    L = lambda text: line_of(INSERT_SOURCE, text)
    (start, end), out, frames = NEW, [], []

    def emit(line, message, k=-1, s=None, e=None, taken=True, final=None):
        bars = [(x, 2, NOW if m == k else USED if m < k else WAIT) for m, x in enumerate(CALENDAR)]
        bars += [((start, end), 1, OTHER)] if final is None else []
        bars += [(x, 0, GOOD) for x in (final if final is not None else out)]
        frames.append(frame(line, message, bars, None, final if final is not None else out, start=start, end=end, s=s, e=e, out=copy(out)))

    emit(L('out = []'), f'The list is sorted and nothing in it overlaps. Put {text_of(NEW)} in.')
    for k, (s, e) in enumerate(CALENDAR):
        x = text_of((s, e))
        emit(L('if e < start'), f'{x} ends at {e}' + (f', before {start}: untouched.' if e < start else f'; the new one starts at {start}, so it does not end before it.'), k, s, e)
        if e < start:
            out.append([s, e])
            emit(L('out.append'), f'{x} is copied as it is.', k, s, e)
            continue
        emit(L('elif s <= end'), f'{x} starts at {s}, ' + (f'not after {end}: they overlap.' if s <= end else f'after {end}: from here on nothing can overlap.'), k, s, e)
        if s <= end:
            before, (start, end) = (start, end), (min(start, s), max(end, e))
            emit(L('start, end = min'), f'Take it in: the new one ' + ('is now ' if before != (start, end) else 'stays ') + f'{text_of((start, end))}.', k, s, e)
        else:
            final = out + [[start, end]] + CALENDAR[k:]
            emit(L('return out + [[start, end]] + intervals'), f'What came before, then {text_of((start, end))}, then the rest unread: {", ".join(map(text_of, final))}. No sort, one pass.', k, s, e, final=final)
            break
    assert final == INSERTED
    return frames


# ── What two lists have in common ──
def both_trace():
    L = lambda text, after=None: line_of(BOTH_SOURCE, text, after)
    a, b, i, j, both, frames = LIST_A, LIST_B, 0, 0, [], []

    def emit(line, message, start=None, end=None, new=False):
        tone = lambda m, at: NOW if m == at else USED if m < at else WAIT
        bars = [(x, 2, tone(m, i)) for m, x in enumerate(a)] + [(x, 1, tone(m, j)) for m, x in enumerate(b)]
        bars += [(x, 0, OTHER if new and m == len(both) - 1 else GOOD) for m, x in enumerate(both)]
        frames.append(frame(line, message, bars, None, both, a=a, b=b, i=i, j=j, start=start, end=end, both=copy(both)))

    emit(L('both = []'), 'Two people\'s free times, each list sorted and without overlaps. When are both free? One finger on each list.')
    while i < len(a) and j < len(b):
        start, end = max(a[i][0], b[j][0]), min(a[i][1], b[j][1])
        x, y = text_of(a[i]), text_of(b[j])
        emit(L('if start <= end'), f'{x} and {y}: the later start is {start}, the earlier end {end}. ' + ('They share that much.' if start <= end else 'Nothing in common.'), start, end)
        if start <= end:
            both.append([start, end])
            emit(L('both.append'), f'{text_of((start, end))} is in both.', start, end, True)
        first = a[i][1] < b[j][1]
        emit(L('if a[i][1] < b[j][1]'), f'{x if first else y} ends first, so nothing later in the other list can meet it: move on from it.', start, end)
        if first:
            i += 1
        else:
            j += 1
    emit(L('return both'), f'{", ".join(map(text_of, both))}. One list has run out, so there is nothing more to share.')
    assert both == BOTH
    return frames


# ── Keep as many as possible: by end ──
def keep_trace():
    L = lambda text: line_of(KEEP_SOURCE, text)
    order, until, removed, kept, gone, frames = sorted(CROWDED, key=lambda x: x[1]), None, 0, [], [], []
    n = len(order)

    def emit(line, message, k=-1, **values):
        bars = [(x, n - m, GONE if m in gone else GOOD if m in kept else NOW if m == k else WAIT) for m, x in enumerate(order)]
        # The code's first value is minus infinity; a number below every start stands for it in the record.
        frames.append(frame(line, message, bars, until, [order[m] for m in kept], removed=removed, until=-1 if until is None else until, **values))

    emit(L('until = float'), 'Remove as few as possible, so keep as many as possible. Sorted by end this time.')
    for k, (start, end) in enumerate(order):
        fits, x = until is None or start >= until, text_of((start, end))
        emit(L('if start >= until'), f'{x} starts at {start}; ' + ('nothing is kept yet, so it fits.' if until is None else f'the last one kept ends at {until}: ' + ('it fits (touching is allowed here).' if fits else 'they overlap.')), k, start=start, end=end)
        if fits:
            until = end
            kept.append(k)
            emit(L('until = end'), f'Keep {x}: of all that still fit it ends first, so it leaves the most room.', k, start=start, end=end)
        else:
            removed += 1
            gone.append(k)
            emit(L('removed += 1'), f'Remove {x}. The one kept ends no later, so it can only be better for what follows.', k, start=start, end=end)
    emit(L('return removed'), f'{removed} removed, {len(kept)} kept: {", ".join(text_of(order[m]) for m in kept)}. Sorted by start, 1–10 would have come first and blocked them all.', n)
    assert removed == REMOVED
    return frames


# ── Rooms: a heap of end times ──
def rooms_trace():
    L = lambda text: line_of(ROOMS_SOURCE, text)
    order, ends, frames = sorted(MEETINGS), [], []
    n, held, room_of = len(order), {}, []           # held: room -> its last meeting's end; room_of: only for the drawing
    ROOM = 2                                        # the lane of room 3, the lowest

    def emit(line, message, k=-1, root=0, **values):
        bars = [(x, ROOM + ROOMS + n - m, NOW if m == k else USED if m < k else WAIT) for m, x in enumerate(order)]
        bars += [(order[m], ROOM + ROOMS - 1 - r, NOW if m == k else OTHER if root and ends and held[r] == ends[0] and m == max(q for q, z in enumerate(room_of) if z == r) else GOOD) for m, r in enumerate(room_of)]
        frames.append(frame(line, message, bars, values.get('start'), ends=list(ends), root=root, **values))

    emit(L('ends = []'), 'Sorted by start. ends holds, for each room, when it is free again; the smallest is on top.')
    for k, (start, end) in enumerate(order):
        x, free = text_of((start, end)), bool(ends) and ends[0] <= start
        emit(L('if ends and'), f'{x}: ' + ('no room is open yet.' if not ends else f'the first room to empty is free at {ends[0]}, ' + ('so it can be used again.' if free else f'after {start}: ' + ('the only room is taken.' if len(ends) == 1 else f'all {len(ends)} rooms are taken.'))), k, 1, start=start, end=end)
        if free:
            was = ends[0]
            r = next(r for r, z in held.items() if z == was)
            heapq.heapreplace(ends, end)
            emit_line, message = L('heapq.heapreplace'), f'{x} takes that room: {was} goes out of the heap, {end} goes in. Still {times(len(ends), "room")}.'
        else:
            r = len(held)
            heapq.heappush(ends, end)
            emit_line, message = L('heapq.heappush'), f'Open room {r + 1} for {x}, free again at {end}.'
        held[r] = end
        room_of.append(r)
        emit(emit_line, message, k, start=start, end=end)
    emit(L('return len'), f'{len(ends)} rooms. The heap never shrinks: a room once opened stays, so its size is the most ever in use.', n)
    assert len(ends) == ROOMS
    return frames


# ── Rooms: events in time order ──
def sweep(source, lanes, pieces, total, words):
    """The sweep over the events of `pieces`: a frame an event, with the count as a bar over each stretch of time.
    lanes: the bars above, always shown, as (interval, lane, text). total: the name the code gives the answer."""
    L = lambda text: line_of(source, text)
    events, busy, most, frames, stretches = sorted(e for s, t in pieces for e in ((s, 1), (t, -1))), 0, 0, [], []
    peak = 0

    def emit(line, message, k=-1, time=None, change=None, after=0):
        now = lambda x: NOW if time is not None and x[0] <= time < x[1] else USED if time is not None and x[1] <= time else WAIT
        bars = [(x, lane, now(x), t) for x, lane, t in lanes]
        bars += [((s, e), n - 1, OTHER if n == most else GOOD, str(n)) for s, e, n in stretches if n]
        frames.append(frame(line, message, bars, time, k=k, done=k + after, busy=busy, **{total: most}, time=time, change=change))

    emit(L('events = []') if source is SWEEP_SOURCE else L('events +='), words['first'])
    emit(L('busy = '), f'Sorted by time: {len(events)} events. Now walk through them and keep count.')
    for k, (time, change) in enumerate(events):
        busy += change
        same = change < 0 and (time, 1) in events
        emit(L('busy += change'), f'At {time} ' + (f'one starts: {busy} at once.' if change > 0 else f'one ends: {busy} left.') + (f' It ends before the one that starts at {time} is counted, so they can share.' if same else ''), k, time, change)
        if k + 1 < len(events) and events[k + 1][0] > time:
            stretches.append((time, events[k + 1][0], busy))
        if busy > most:
            most = busy
            emit(L(f'{total} = max'), f'The most so far: {most}.', k, time, change)
    peak = most
    emit(L(f'return {total}'), words['last'], len(events) - 1)
    assert peak == most and busy == 0
    return frames, events


def sweep_trace():
    order = sorted(MEETINGS)
    n = len(order)
    return sweep(SWEEP_SOURCE, [(x, n - m, text_of(x)) for m, x in enumerate(order)], order, 'rooms',
                 {'first': 'Each meeting becomes two events: +1 when it starts, -1 when it ends. Which meeting it was no longer matters.',
                  'last': f'{ROOMS} rooms, as with the heap. This says how many, but not who sits where.'})


def daily_trace():
    n = len(JOBS)
    split = lambda s, e: [(s, e)] if s < e else [(s, 24), (0, e)]
    pieces = [p for s, e in JOBS for p in split(s, e)]
    assert len(pieces) == n + 1
    return sweep(DAILY_SOURCE, [(p, n - m, text_of(j)) for m, j in enumerate(JOBS) for p in split(*j)], pieces, 'servers',
                 {'first': '22–4 runs past midnight, so its end is before its start. Cut it at midnight: 22 to 24, and 0 to 4. Then sweep as before.',
                  'last': f'{SERVERS} servers, needed from 3 to 4 at night. Without the cut the sweep would say {UNSPLIT}.'})


BRUTE, MERGE, GAPS, INSERT, BOTHS, KEEP, HEAP, SWEEP, DAILY = 'iv_brute', 'iv_merge', 'iv_gaps', 'iv_insert', 'iv_both', 'iv_keep', 'iv_rooms', 'iv_sweep', 'iv_daily'

# ── What the steps draw ──
LEGENDS = {'iv_key_brute': [('not looked at', NODE), ('this one', NODE_NOW), ('the other', NODE_WAIT), ('done', NODE_DONE)],
           'iv_key_merge': [('to come', NODE), ('this one', NODE_NOW), ('the last merged', NODE_WAIT), ('merged', NODE_DONE)],
           'iv_key_gaps': [('to come', NODE), ('this one', NODE_NOW), ('new gap', NODE_WAIT), ('free', NODE_DONE)],
           'iv_key_insert': [('to come', NODE), ('this one', NODE_NOW), ('the new one', NODE_WAIT), ('the answer', NODE_DONE)],
           'iv_key_both': [('to come', NODE), ('compared', NODE_NOW), ('just found', NODE_WAIT), ('in both', NODE_DONE)],
           'iv_key_keep': [('to come', NODE), ('this one', NODE_NOW), ('kept', NODE_DONE), ('removed', NODE_OVER)],
           'iv_key_rooms': [('to come', NODE), ('this one', NODE_NOW), ('free first', NODE_WAIT), ('in its room', NODE_DONE)],
           'iv_key_sweep': [('to come', NODE), ('running', NODE_NOW), ('how many', NODE_DONE), ('the most', NODE_WAIT)]}


def legend(key):
    return color_key('iv-legend', LEGENDS[key])


def chart(table, lanes, names, y, height, domain, id='iv-chart', at=True, frame_expr='frame', low=-0.6, ticks=10, tones=range(6)):
    """The time line: one set of bars a tone, their lanes named on the left, and a line at the time the code looks at."""
    c = lambda name, t: f"arrayAt(dataTable('{table}', {frame_expr}, '{name}{t}'), i)"
    named = "''"
    for lane, name in names.items():
        named = f"value == {lane} ? '{name}' : ({named})"
    out = {'id': id, 'type': 'chart', 'origin': [-4.4, y, 0], 'size': [12.6, height], 'xDomain': list(domain), 'yDomain': [low, lanes + 0.6],
           'axes': [{'ticks': ticks}, {'ticks': lanes + 2, 'labelExpr': named}],
           'intervals': [{'color': BAR_COLOR[t], 'thickness': 0.74, 'countExpr': f"arrayCount(dataTable('{table}', {frame_expr}, 'bS{t}'))", 'startExpr': c('bS', t), 'endExpr': c('bE', t),
                          'laneExpr': c('bL', t), 'labelExpr': c('bT', t)} for t in tones]}
    if at:
        out['series'] = [{'color': PINK, 'n': 2, 'width': 3, 'xExpr': col(table, 'at'), 'yExpr': f'i == 0 ? {low} : {lanes + 0.6}'}]
    return out


def result(table, name, places, y=-2.3, symbol=None):
    c = lambda n: col(table, n)
    return row('iv-out', name, f"arrayCount({c('outT')})", f"arrayAt({c('outT')}, idx)", y, places, size=1.5, codeSymbol=symbol or name, colorExpr=f"'{TEAL}'") | {'labelSide': 'left'}


def events_row(table, events_table, n, y):
    """The events in time order: the ones counted, the one now, the ones to come."""
    done = col(table, 'k')
    return row('iv-events', 'events', str(n), f"dataTable('{events_table}', idx, 't')", y, n, size=1.2, codeSymbol='events',
               colorExpr=f"idx == {done} ? '{GOLD}' : (idx < {done} ? '{TEAL}' : '{SOFT}')") | {'labelSide': 'left'}


def brute_elements():
    c = lambda n: col(BRUTE, n)
    n = len(INTERVALS)
    return [chart(BRUTE, n, {n - k: f'[{k}]' for k in range(n)}, -0.9, 7.4, (0, 20), at=False, low=0.4),
            label('iv-tested', f"concat('pairs tested: ', string({c('tested')}))", [1.8, -2.6, 0]), legend('iv_key_brute')]


def merge_elements():
    n = len(INTERVALS)
    return [chart(MERGE, n, {0: 'merged'}, -0.9, 7.6, (0, 20)), result(MERGE, 'merged', len(MERGED)), note('iv-line', 'the line: where the last merged one ends', [1.8, -3.7, 0], PINK, 12), legend('iv_key_merge')]


def gaps_elements():
    n = len(INTERVALS)
    return [chart(GAPS, n, {0: 'free'}, -0.9, 7.6, (0, 20)), result(GAPS, 'free', len(FREE)), note('iv-line', 'the line: busy until here', [1.8, -3.7, 0], PINK, 12), legend('iv_key_gaps')]


def insert_elements():
    return [chart(INSERT, 2, {2: 'intervals', 1: 'new', 0: 'out'}, 0.8, 4.6, (0, 20), at=False), result(INSERT, 'out', len(INSERTED), -1.6), legend('iv_key_insert')]


def both_elements():
    c = lambda n: col(BOTHS, n)
    return [chart(BOTHS, 2, {2: 'a', 1: 'b', 0: 'both'}, 0.8, 4.6, (0, 20), at=False), result(BOTHS, 'both', len(BOTH), -1.6),
            label('iv-ij', f"concat('i = ', string({c('i')}), '     j = ', string({c('j')}))", [1.8, -3.2, 0]), legend('iv_key_both')]


def keep_elements():
    c, n = lambda x: col(KEEP, x), len(CROWDED)
    return [chart(KEEP, n, {}, -0.9, 7.4, (0, 11), low=0.4), label('iv-removed', f"concat('removed: ', string({c('removed')}))", [1.8, -2.6, 0]),
            note('iv-line', 'the line: where the last one kept ends', [1.8, -3.7, 0], PINK, 12), legend('iv_key_keep')]


def rooms_elements():
    c, n = lambda x: col(HEAP, x), len(MEETINGS)
    return [chart(HEAP, 2 + ROOMS + n - 0, {4: 'room 1', 3: 'room 2', 2: 'room 3'}, 0.5, 6.4, (8, 17), low=1.4, ticks=9),
            {'id': 'iv-ends', 'type': 'heap', 'label': 'ends', 'codeSymbol': 'ends', 'itemType': 'number', 'lengthExpr': f"arrayCount({c('ends')})", 'valueExpr': f"arrayAt({c('ends')}, idx)",
             'origin': [-2.6, -2.4, 0], 'cellSize': 1.2, 'fontSize': 16, 'indexFontSize': 10, 'axisLabels': 'plane', 'treeOrigin': [5.6, -1.5, 0], 'treeWidth': 3.6, 'levelGap': 1.35, 'nodeSize': 0.95,
             'colorExpr': f"idx == 0 ? ({c('root')} == 1 ? '{PINK}' : '{GOLD}') : '{SOFT}'"},
            note('iv-heap-note', 'the smallest end on top', [-1.4, -3.7, 0], SOFT, 12), legend('iv_key_rooms')]


def sweep_elements(table, events_table, n_events, lanes, domain, total, ticks, names):
    c = lambda x: col(table, x)
    return [sweep_chart(table, lanes, domain, ticks, names), events_row(table, events_table, n_events, -2.3),
            label('iv-busy', f"concat('busy: ', string({c('busy')}), '     {total}: ', string({c(total)}))", [1.8, -3.6, 0]), legend('iv_key_sweep')]


def sweep_chart(table, lanes, domain, ticks, names):
    return chart(table, lanes, names, -0.9, 7.6, domain, ticks=ticks)


# ── The Code panel: sections, hovers, illustrations ──
def spans(name, xs, tones=None, id='s'):
    return {'kind': 'array', 'id': id, 'label': name, 'indices': True, 'items': cells('c', [text_of(x) for x in xs], tones)}


def structure_insight():
    order = sorted(INTERVALS)
    return picture('Sorted by start', [spans('in the order they start', order, {0: 'good', 1: 'good', 2: 'good', 3: 'accent', 4: 'accent', 5: 'info'})],
                   'Each group of overlapping intervals stands together, so one pass from the left finds them all.',
                   ranges=[{'id': 'a', 'from': 's.c0', 'to': 's.c2', 'label': '1–7', 'side': 'top', 'tone': 'good'},
                           {'id': 'b', 'from': 's.c3', 'to': 's.c4', 'label': '8–12', 'side': 'top', 'tone': 'accent'},
                           {'id': 'c', 'from': 's.c5', 'to': 's.c5', 'label': '15–18', 'side': 'top', 'tone': 'info'}])


def section(source, id, title, first, last, hint, prompt=None, after=None):
    """A section from the line holding `first` to the first line from there holding `last` (None: to the end)."""
    top = line_of(source, first)
    lines = source.split('\n')
    end = next(k for k in range(top, len(lines) + 1) if last in lines[k - 1]) if last else len(source.rstrip().split('\n'))
    return {'id': f'iv-{id}', 'title': title, 'from': top, 'to': end, 'hint': hint, **({'prompt': prompt} if prompt else {})}


#: file id: (sections, annotations, structure, recipe) of each function.
def panel_brute():
    s = BRUTE_SOURCE
    return ([section(s, 'b-pair', 'Do any two overlap?', 'def overlapping_pair', 'return None', 'Two intervals overlap when each starts before the other ends.',
                     'Explain the overlap test, best by its opposite: when are two intervals apart?'),
             section(s, 'b-merge', 'Merge, and ask again', 'def merge_brute', 'return sorted', 'One merge can create a new overlap, so the search starts over.',
                     'Explain why the search has to start over after a merge, and what is asked again and again.')],
            [{'line': line_of(s, 'def merge_brute'), 'text': 'Up to $n - 1$ merges, and a search of up to $n^2/2$ pairs after each: $O(n^3)$ at worst.',
              'concepts': {'main': 'dsa.merge-intervals', 'related': ['cs.time-complexity']}, 'see': {'file': 'iv', 'label': 'sort first'}},
             {'line': line_of(s, 'if a[0] <= b[1]'), 'text': 'They are apart only when one ends before the other starts: `a[1] < b[0]` or `b[1] < a[0]`. This is the opposite of that.', 'concepts': {'main': 'dsa.interval-merging'}},
             {'line': line_of(s, 'pair = overlapping_pair(merged)  '), 'text': 'The merged interval is longer than both, so it may now reach one that neither of them did.'}],
            picture('merge_brute: 8–10 against the rest', [spans('merged', INTERVALS, {0: 'accent', 5: 'good'})], 'In no order the partner may be anywhere: here it is the last one looked at.',
                    pointers=[{'to': 's.c0', 'label': 'i'}, {'to': 's.c5', 'label': 'j'}]),
            recipe('Merge, the plain way', [
                {'title': 'Look for two that overlap', 'text': 'every pair i < j', 'tone': 'bad'},
                {'title': 'Merge them', 'text': 'the earlier start, the later end', 'tone': 'accent'},
                {'title': 'Look again from the start', 'text': 'until no pair overlaps'},
                {'title': 'None left', 'text': 'O(n³) at worst', 'tone': 'good'}], 'In what order would the partner always be next to it?'))


def panel_merge():
    s = SOURCE
    return ([section(s, 'm-sort', 'Take them by start', 'def merge', 'for start, end', 'Sorting puts overlapping ones side by side.', 'Explain what sorting by start guarantees about the intervals already merged.'),
             section(s, 'm-extend', 'Overlaps the last one: extend it', 'if merged and', 'merged[-1][1] = max', 'max, because the new one may lie inside the last.',
                     'Explain why only the last merged interval is looked at, and why the end is a max.'),
             section(s, 'm-new', 'A gap: start a new one', 'else:', 'return merged', 'Nothing merged before can reach this far.')],
            [{'line': line_of(s, 'def merge'), 'text': 'LeetCode 56. $O(n \\log n)$ for the sort, then one pass. The answer can hold all $n$ intervals.',
              'concepts': {'main': 'dsa.merge-intervals', 'related': ['dsa.interval-merging', 'cs.time-complexity']}, 'see': {'file': 'iv-brute', 'label': 'the plain way'}},
             {'name': 'merged', 'text': 'What is merged so far, sorted and without overlaps. Only its last interval can still grow.'},
             {'line': line_of(s, 'if merged and'), 'text': '`<=`: intervals that only touch, like 1–5 and 5–7, are merged too. LeetCode 56 counts them as overlapping; ask in an interview.', 'concepts': {'main': 'dsa.interval-merging'}},
             {'line': line_of(s, 'merged[-1][1] = max'), 'text': 'Without `max`, 2–4 would shorten 1–5 to 1–4. The start needs no `min`: the order gives it.'},
             {'line': line_of(s, 'merged.append'), 'text': 'A new list, so that extending it later does not change the input.'}],
            picture('merge: 9–12 against the last one', [spans('sorted', sorted(INTERVALS), {**{k: 'muted' for k in range(4)}, 4: 'accent'}), spans('merged', [[1, 7], [8, 10]], {0: 'good', 1: 'warn'}, 'm')],
                    '9 is not after 10, so the last one is extended to 8–12. 1–7 can never change again.', links=[{'from': 's.c4', 'to': 'm.c1', 'label': '9 ≤ 10'}]),
            recipe('Merge intervals', [
                {'title': 'Sort by start', 'text': 'O(n log n)'},
                {'title': 'Take the next one', 'text': 'does it start by the end of the last?', 'tone': 'accent'},
                {'title': 'Yes: extend the last', 'text': 'end = max(both ends)'},
                {'title': 'No: start a new one', 'text': 'everything before is final', 'tone': 'good'}], 'After sorting, only the last merged interval can overlap the next.'))


def panel_gaps():
    s = GAPS_SOURCE
    return ([section(s, 'g-setup', 'Busy until the day opens', 'def free_times', 'until = opens', 'The gap before the first one comes out of the same test.'),
             section(s, 'g-loop', 'A gap, or a longer busy stretch', 'for start, end', 'until = max', 'until is the end of the last merged interval; nothing else of it is needed.',
                     'Explain what until stands for in merge, and why the merged intervals need not be stored.'),
             section(s, 'g-tail', 'After the last one', 'if until < closes', 'return free', 'No interval comes after it, so the loop cannot find this gap.')],
            [{'line': line_of(s, 'def free_times'), 'text': '$O(n \\log n)$. The merge of LeetCode 56 with the output turned round: what lies between.', 'concepts': {'main': 'dsa.free-time', 'related': ['dsa.interval-merging']}, 'see': {'file': 'iv', 'label': 'what is covered'}},
             {'name': 'until', 'text': 'How far everything seen so far reaches: `merged[-1][1]` of the merge.'},
             {'line': line_of(s, 'if start > until'), 'text': '`>` and not `>=`: a gap of no length is no gap.'},
             {'line': line_of(s, 'if until < closes'), 'text': 'The gap at the end. Forgetting it is the usual mistake.'}],
            picture('free_times: between the busy stretches', [spans('busy, merged', MERGED, {k: 'muted' for k in range(3)}), spans('free', FREE, {k: 'good' for k in range(4)}, 'f')],
                    f'Three busy stretches in a day from {OPENS} to {CLOSES} leave four gaps, two of them at its ends.'),
            recipe('What nothing covers', [
                {'title': 'until = opens', 'text': 'nothing is busy yet'},
                {'title': 'Next one starts after until?', 'text': 'until..start is free', 'tone': 'good'},
                {'title': 'until = max(until, end)', 'text': 'either way', 'tone': 'accent'},
                {'title': 'At the end', 'text': 'until..closes, if anything is left'}], 'The merge, keeping what it throws away.'))


def panel_insert():
    s = INSERT_SOURCE
    return ([section(s, 'i-setup', 'The new one, still open', 'def insert', 'out = []', 'start and end grow as it takes others in.'),
             section(s, 'i-before', 'Ends before it', 'for k, (s, e)', 'out.append', 'Copied unchanged.'),
             section(s, 'i-overlap', 'Overlaps it', 'elif s <= end', 'start, end = min', 'Here the start needs a min: the new one was not sorted in.',
                     'Explain why the test s <= end is enough here, given that e < start was false.'),
             section(s, 'i-after', 'Starts after it', 'else:', None, 'The rest is sorted, so none of it can overlap: copy it and stop.')],
            [{'line': line_of(s, 'def insert'), 'text': 'LeetCode 57. $O(n)$: the list is sorted already, so sorting again would only cost time.', 'concepts': {'main': 'dsa.insert-interval', 'related': ['dsa.interval-merging', 'cs.time-complexity']}, 'see': {'file': 'iv', 'label': 'when nothing is sorted'}},
             {'name': 'out', 'text': 'What comes before the new interval, untouched.'},
             {'line': len(s.rstrip().split('\n')), 'text': 'Reached when nothing starts after the new one, and for an empty list.'}],
            picture('insert: 6–12 takes in two', [spans('intervals', CALENDAR, {0: 'good', 1: 'accent', 2: 'accent', 3: 'good', 4: 'good'})], '5–7 and 9–11 become one with 6–12: 5–12. The rest stays as it is.',
                    ranges=[{'id': 'a', 'from': 's.c0', 'to': 's.c0', 'label': 'before', 'side': 'bottom'}, {'id': 'b', 'from': 's.c1', 'to': 's.c2', 'label': 'overlap 6–12', 'side': 'top', 'tone': 'accent'},
                            {'id': 'c', 'from': 's.c3', 'to': 's.c4', 'label': 'after', 'side': 'bottom'}]),
            recipe('Insert an interval', [
                {'title': 'Ends before the new one', 'text': 'copy it'},
                {'title': 'Overlaps it', 'text': 'min of the starts, max of the ends', 'tone': 'accent'},
                {'title': 'Starts after it', 'text': 'put the new one, copy the rest, stop', 'tone': 'good'}], 'Three parts: before, overlapping, after. O(n), no sort.'))


def panel_both():
    s = BOTH_SOURCE
    return ([section(s, 'x-setup', 'A finger on each list', 'def intersections', 'both = []', 'Both lists are sorted and have no overlaps of their own.'),
             section(s, 'x-share', 'What these two share', 'while i < len(a)', 'both.append', 'The later start to the earlier end, if that is not backwards.',
                     'Explain why the shared part runs from the later start to the earlier end, and what it means when the start is after the end.'),
             section(s, 'x-move', 'Leave the one that ends first', 'if a[i][1] < b[j][1]', 'return both', 'The other may still meet the next one.',
                     'Explain why the interval that ends first can be left for good, and why the other one must stay.')],
            [{'line': line_of(s, 'def intersections'), 'text': 'LeetCode 986. $O(n + m)$: every turn leaves one interval behind for good.', 'concepts': {'main': 'dsa.interval-intersections', 'related': ['dsa.two-pointers']}, 'see': {'file': 'iv', 'label': 'joining in place of sharing'}},
             {'line': line_of(s, 'if start <= end'), 'text': 'The overlap test once more, and at the same time the answer. `<=` keeps a single shared point, as LeetCode does.', 'concepts': {'main': 'dsa.interval-merging'}},
             {'line': line_of(s, 'if a[i][1] < b[j][1]'), 'text': 'What comes next in the other list starts later still, after this one has ended. When both end together it does not matter which one moves.', 'concepts': {'main': 'dsa.two-pointers'}}],
            picture('intersections: 5–10 stays for the next', [spans('a', LIST_A, {0: 'muted', 1: 'accent'}, 'a'), spans('b', LIST_B, {0: 'muted', 1: 'accent'}, 'b')],
                    '1–6 ended before 5–10 and was left behind. 5–10 goes on to meet 8–12: they share 8–10.', pointers=[{'to': 'a.c1', 'label': 'i'}, {'to': 'b.c1', 'label': 'j'}]),
            recipe('What two sorted lists share', [
                {'title': 'Take one from each', 'text': 'a[i] and b[j]'},
                {'title': 'start = later start', 'text': 'end = earlier end', 'tone': 'accent'},
                {'title': 'start ≤ end?', 'text': 'they share start..end', 'tone': 'good'},
                {'title': 'Move past the one that ends first', 'text': 'until a list runs out · O(n + m)'}], 'Two pointers on time.'))


def panel_keep():
    s = KEEP_SOURCE
    return ([section(s, 'k-setup', 'Nothing kept yet', 'def erase_overlaps', 'until = float', 'Minus infinity, so the first one always fits, whatever its start.'),
             section(s, 'k-loop', 'By end: keep it if it fits', 'for start, end', 'return removed', 'The one that ends first leaves the most room for the others.',
                     'Explain by exchange why keeping the one that ends first is never worse: swap it in for the first one of any best answer.')],
            [{'line': line_of(s, 'def erase_overlaps'), 'text': 'LeetCode 435. $O(n \\log n)$ for the sort. The fewest removed is the most kept.', 'concepts': {'main': 'dsa.non-overlapping-intervals', 'related': ['dsa.greedy']}, 'see': {'file': 'iv', 'label': 'sorted by start'}},
             {'line': line_of(s, 'for start, end in sorted'), 'text': 'Sorted by *end*. By start, one long early interval would be kept and block many short ones.', 'concepts': {'main': 'dsa.greedy'}},
             {'name': 'until', 'text': 'Where the last interval kept ends.'},
             {'line': line_of(s, 'if start >= until'), 'text': 'Here touching is *no* overlap, unlike in LeetCode 56: 2–4 and 4–7 can both stay.'}],
            picture('erase_overlaps: sorted by end', [spans('in the order they end', sorted(CROWDED, key=lambda x: x[1]), {0: 'good', 1: 'bad', 2: 'good', 3: 'bad', 4: 'bad', 5: 'good'})],
                    'Three stay: 2–4, 4–7, 8–10. The long 1–10 comes late in this order and does no harm.'),
            recipe('Keep as many as possible', [
                {'title': 'Sort by end', 'text': 'not by start', 'tone': 'accent'},
                {'title': 'Starts at or after until?', 'text': 'keep it · until = its end', 'tone': 'good'},
                {'title': 'Otherwise', 'text': 'removed += 1', 'tone': 'bad'}], 'Greedy: what ends first can only leave more room.'))


def panel_rooms():
    s = ROOMS_SOURCE
    return ([section(s, 'r-setup', 'When each room is free', 'def min_rooms', 'ends = []', 'One end time for each open room.'),
             section(s, 'r-loop', 'Reuse a room, or open one', 'for start, end', 'heapq.heappush', 'Only the room that empties first has to be asked.',
                     'Explain why, if the room that empties first is still taken, every room is.'),
             section(s, 'r-answer', 'The rooms opened', 'return len(ends)', 'return len(ends)', 'No room is ever taken out, only its end time replaced.')],
            [{'line': line_of(s, 'def min_rooms'), 'text': 'LeetCode 253. $O(n \\log n)$: a sort, then one heap operation for each meeting.', 'concepts': {'main': 'dsa.meeting-rooms', 'related': ['dsa.min-heap']}, 'see': {'file': 'iv-sweep', 'label': 'without a heap'}},
             {'name': 'ends', 'text': 'For each open room, when its last meeting ends. `ends[0]` is the smallest. A room that is free but not yet reused stays in here.', 'concepts': {'main': 'dsa.min-heap'}},
             {'line': line_of(s, 'if ends and'), 'text': '`<=`: a meeting may start the moment another ends. `merge` had one end to look at; here there is one for each room.'},
             {'line': line_of(s, 'heapq.heapreplace'), 'text': '`heapreplace` pops the smallest and pushes the new one in a single sift: the room changes hands.', 'concepts': {'main': 'dsa.min-heap'}}],
            picture('min_rooms: 12–15 arrives', [{'kind': 'heap', 'id': 'h', 'label': 'ends', 'items': cells('n', ['12', '14', '13'], {0: 'accent'})}],
                    'The first room to empty is free at 12, just in time. 12 is replaced by 15, and no fourth room is opened.'),
            recipe('Rooms, with a heap', [
                {'title': 'Sort by start', 'text': 'ends = [] (a min-heap)'},
                {'title': 'Is the first room to empty free?', 'text': 'ends[0] ≤ start', 'tone': 'accent'},
                {'title': 'Yes: use it again', 'text': 'replace its end time'},
                {'title': 'No: all are taken', 'text': 'push a new end time'},
                {'title': 'Answer: len(ends)', 'text': 'O(n log n)', 'tone': 'good'}], 'If the earliest room is not free, none is.'))


def panel_sweep():
    s = SWEEP_SOURCE
    return ([section(s, 's-events', 'Two events a meeting', 'def min_rooms_sweep', 'events +=', 'Who belongs to which event is forgotten: only the count matters.'),
             section(s, 's-walk', 'Walk through time', 'busy = rooms = 0', 'rooms = max', 'busy is how many are running right after the event.',
                     'Explain why at one and the same time the -1 must come before the +1, and how sorting the pairs does that by itself.'),
             section(s, 's-answer', 'The highest count', 'return rooms', 'return rooms', '0 when there is no meeting.')],
            [{'line': line_of(s, 'def min_rooms_sweep'), 'text': '$O(n \\log n)$ to sort $2n$ events. It gives the number of rooms, not which meeting goes where.', 'concepts': {'main': 'dsa.sweep-line', 'related': ['dsa.meeting-rooms']}, 'see': {'file': 'iv-rooms', 'label': 'with a heap, and with the rooms'}},
             {'line': line_of(s, 'for time, change'), 'text': 'Pairs sort by time, then by `change`: `-1` before `1`. So a room is given back before the next meeting takes it. If touching counted as overlap, the starts would have to come first.', 'concepts': {'main': 'dsa.sweep-line'}},
             {'name': 'busy', 'text': 'How many meetings are running now.'}],
            picture('min_rooms_sweep: the count over time', [{'kind': 'array', 'id': 's', 'label': 'events, by time', 'items': cells('c', [f'{t} {"+1" if d > 0 else "-1"}' for t, d in EVENTS], {2: 'accent'})},
                                                             {'kind': 'array', 'id': 'b', 'label': 'busy after it', 'items': cells('c', [str(x) for x in COUNTS], {k: 'accent' for k, x in enumerate(COUNTS) if x == max(COUNTS)})}],
                    'The highest count is the number of rooms.'),
            recipe('Sweep line', [
                {'title': 'Each interval: two events', 'text': '(start, +1) and (end, -1)'},
                {'title': 'Sort the events', 'text': 'at the same time -1 first', 'tone': 'accent'},
                {'title': 'busy += change', 'text': 'keep the highest'},
                {'title': 'Answer: the highest count', 'text': 'O(n log n)', 'tone': 'good'}], 'Count what is going on, not who.'))


def panel_daily():
    s = DAILY_SOURCE
    return ([section(s, 'd-pieces', 'Cut at midnight', 'def servers_daily', "pieces = [(start, day)", 'A job that ends before it starts runs into the next day.',
                     'Explain why cutting the job changes nothing about how many run at any moment, and why no server is counted twice at midnight.'),
             section(s, 'd-events', 'Two events a piece', 'for s, e in pieces', 'events +=', 'As before.'),
             section(s, 'd-walk', 'The same sweep', 'busy = servers = 0', 'return servers', 'One day is enough: the jobs repeat, so every day looks the same.')],
            [{'line': line_of(s, 'def servers_daily'), 'text': '$O(n \\log n)$: at most two pieces a job. A question Google asks as "servers for jobs that run every day".', 'concepts': {'main': 'dsa.sweep-line', 'related': ['dsa.meeting-rooms']}, 'see': {'file': 'iv-sweep', 'label': 'within one day'}},
             {'line': line_of(s, 'if start < end'), 'text': 'When `start == end` the job runs all day: it is cut in two as well, and covers every hour.'},
             {'name': 'pieces', 'text': 'The parts of the job within one day: one, or the evening and the morning.'}],
            picture('servers_daily: 22–4 in two pieces', [spans('jobs', JOBS, {0: 'accent'}), spans('pieces of the first', [(22, 24), (0, 4)], {0: 'good', 1: 'good'}, 'p')],
                    'The morning piece meets 1–6 and 3–9: three servers from 3 to 4.', links=[{'from': 's.c0', 'to': 'p.c0'}, {'from': 's.c0', 'to': 'p.c1'}]),
            recipe('Past midnight', [
                {'title': 'Ends before it starts?', 'text': 'it runs past midnight', 'tone': 'accent'},
                {'title': 'Cut it in two', 'text': 'start..24 and 0..end'},
                {'title': 'Sweep one day', 'text': '+1 and -1, as before'},
                {'title': 'Answer: the highest count', 'text': 'O(n log n)', 'tone': 'good'}], 'Bring it back to the problem already solved.'))


_sweep, EVENTS = sweep_trace()
COUNTS = [sum(d for _, d in EVENTS[:k + 1]) for k in range(len(EVENTS))]


def steps(card_ids, keep):
    """The scene's steps: (codeFiles, data, steps). keep: elements every step shows."""
    brute, merged, gaps, inserted, both, kept, rooms = map(evened, (brute_trace(), merge_trace(), gaps_trace(), insert_trace(), both_trace(), keep_trace(), rooms_trace()))
    swept, events = sweep_trace()
    daily, daily_events = daily_trace()
    tested = brute[-1]['tested']
    n = len(INTERVALS)
    order = sorted(INTERVALS)
    static = {
        'iv_problem': [frame(0, '', [(x, n - k, WAIT) for k, x in enumerate(INTERVALS)])],
        # As sorted, each group in a colour, over what it becomes.
        'iv_sorted': [frame(0, '', [(x, n - k, OTHER if k < 3 else NOW if k < 5 else GOOD) for k, x in enumerate(order)] + [(x, 0, t) for x, t in zip(MERGED, (OTHER, NOW, GOOD))])]}
    clear = [{'id': '*'}, {'type': 'slider'}]
    slider = lambda trace: [{'id': 'frame', 'label': 'Execution state', 'min': 0, 'max': len(trace) - 1, 'step': 1, 'default': 0, 'reset': True}]
    event_rows = lambda evs: [{'t': f'{t} {"+1" if d > 0 else "-1"}'} for t, d in evs]
    data = {BRUTE: brute, MERGE: merged, GAPS: gaps, INSERT: inserted, BOTHS: both, KEEP: kept, HEAP: rooms, SWEEP: swept, DAILY: daily, **static,
            'iv_events': event_rows(events), 'iv_daily_events': event_rows(daily_events)}
    at = lambda trace, step, name: [{'line': f['line'], 'scene': SCENE, 'step': step, 'snapshot': k, 'label': f"{name} · {f['message']}"} for k, f in enumerate(trace)]

    def file(id, name, source, panel, trace, step, title):
        secs, notes, struct, rec = panel
        return {'id': id, 'path': f'interview/{name}.py', 'language': 'python', 'source': source, 'sections': cover(source, secs),
                'annotations': hoverable(source, notes), 'structure': struct, 'recipe': rec, 'locations': at(trace, step, title)}
    files = [file('iv', 'merge_intervals', SOURCE, panel_merge(), merged, 'optimal', 'Merge'),
             file('iv-brute', 'merge_brute', BRUTE_SOURCE, panel_brute(), brute, 'brute-force', 'Brute force'),
             file('iv-gaps', 'free_times', GAPS_SOURCE, panel_gaps(), gaps, 'gaps', 'Free times'),
             file('iv-insert', 'insert_interval', INSERT_SOURCE, panel_insert(), inserted, 'insert', 'Insert'),
             file('iv-both', 'intersections', BOTH_SOURCE, panel_both(), both, 'intersections', 'In both'),
             file('iv-keep', 'erase_overlaps', KEEP_SOURCE, panel_keep(), kept, 'keep-most', 'Keep the most'),
             file('iv-rooms', 'min_rooms', ROOMS_SOURCE, panel_rooms(), rooms, 'meeting-rooms', 'Rooms'),
             file('iv-sweep', 'min_rooms_sweep', SWEEP_SOURCE, panel_sweep(), swept, 'rooms-sweep', 'Sweep'),
             file('iv-daily', 'servers_daily', DAILY_SOURCE, panel_daily(), daily, 'wrap-around', 'Past midnight')]
    side = lambda prefix, items, y, gap=0.8: [note(f'{prefix}-{i}', t, [1.8, round(y - gap * i, 3), 0], c, 12) for i, (t, c) in enumerate(items)]
    follow = lambda table, file_id, **names: {'file': file_id, 'lineExpr': col(table, 'line'), **({'codeNames': {k: repr(v) for k, v in names.items()}} if names else {})}
    played = lambda id, title, table, trace, file_id, description, prompt, elements, **names: {
        'id': id, 'title': title, 'description': description, 'descriptionExpr': col(table, 'message'), 'prompt': prompt, 'sliders': slider(trace),
        'codeRef': follow(table, file_id, **names), 'remove': clear, 'add': [*keep, *elements]}
    steps = [
        {'id': 'problem', 'title': 'The problem',
         'description': 'Merge every group of overlapping intervals into one (LC 56). They come in no order, one may lie inside another, and here two that only touch count as overlapping.',
         'prompt': 'Teach LeetCode 56 from this picture. Have the learner merge the six by eye and say the answer before going on: 1–7, 8–12, 15–18. Ask what they looked at to see that two overlap. Agree on the details an interviewer waits for: are the intervals sorted (no), do 4–7 and one starting at 7 overlap (yes in LC 56), can one lie inside another (yes, 2–4).',
         'remove': clear, 'add': [*keep, chart('iv_problem', n, {n - k: f'[{k}]' for k in range(n)}, -0.9, 7.4, (0, 20), at=False, frame_expr='0', low=0.4),
                                  *side('iv-q', [('merge(intervals) → the same stretches of the line, with no overlaps', TEXT), ('What is left after merging these six?', GOLD)], -2.8, 0.9)]},
        played('brute-force', 'Brute force first', BRUTE, brute, 'iv-brute',
               f'Find any two that overlap, merge them, and search again from the start until no pair is left. Up to n merges, each after a search of all pairs: O(n³) at worst, {tested} tests here.',
               'Step through. First settle the overlap test: ask when two intervals are apart, and turn that round. In the first search every test is shown; after that only the ones that hit. Ask why the search has to start over after a merge, and which questions are asked twice. At the end ask in what order of the intervals the partner would always be easy to find.',
               brute_elements()),
        {'id': 'insight', 'title': 'The insight',
         'description': 'Sort by start, and every group that belongs together stands side by side. When the next one starts after everything so far has ended, all later ones do too: the group is finished. So only the last merged interval can still overlap.',
         'prompt': 'The same six, sorted by start. Ask what the learner notices about the groups (they are neighbours). Then the key question: if the next interval starts after the last merged one ends, could a later one still reach back? No, for it starts later still. And could the next one overlap an earlier merged one but not the last? No: the last one was started because there was a gap. So one comparison is enough.',
         'structure': structure_insight(), 'codeRef': {'file': 'iv', 'line': line_of(SOURCE, 'if merged and')},
         'remove': clear, 'add': [*keep, chart('iv_sorted', n, {0: 'merged'}, -0.9, 7.6, (0, 20), at=False, frame_expr='0'),
                                  *side('iv-i', [('Sorted by start, overlapping intervals are neighbours', GOLD), ('Each new one has to be compared with the last merged one only', TEXT),
                                                 (f'{n} comparisons in place of {tested} tests', TEAL)], -2.5)]},
        played('optimal', 'The optimal solution', MERGE, merged, 'iv',
               'Sort by start. Then for each one: if it starts by the time the last merged one ends, extend that one; if not, start a new one. O(n log n) for the sort, and one pass.',
               'Step through. Before each comparison ask whether the next one overlaps the last merged one. At 2–4 ask what the end becomes and what would go wrong without max. At 8–10 ask why 1–7 is final. Ask why the start never has to change. At the end ask what dominates the cost, and what it would be if the intervals came sorted.',
               merge_elements(), intervals=INTERVALS),
        played('gaps', 'Follow-up: the gaps between', GAPS, gaps, 'iv-gaps',
               f'When is nothing going on between {OPENS} and {CLOSES}? The same pass, keeping what lies between the merged intervals: a gap opens when the next one starts after everything so far has ended.',
               'Google asks this as "safe travel windows". Ask first how to get it from the answer of the step before, then why the merged list need not be kept: one number, until, is enough. Step through; before each interval ask whether there is a gap before it. When the loop is over ask what is still missing (the stretch up to closes), and where the one at the start came from.',
               gaps_elements(), busy=INTERVALS),
        played('insert', 'Insert one more', INSERT, inserted, 'iv-insert',
               f'The list is sorted and has no overlaps; put {text_of(NEW)} in (LC 57). Appending and merging again would cost a sort. Instead one pass: copy what ends before it, take in what overlaps it, copy the rest. O(n).',
               'Ask first what the easy answer is (append, then merge: O(n log n)) and what it wastes. Then have the learner name the three parts of the list: before, overlapping, after. Step through and ask for each interval which part it is in. Ask why the start needs a min here and did not in merge. At the end ask why the rest can be copied unread.',
               insert_elements(), intervals=CALENDAR, new=NEW),
        played('intersections', 'What two lists share', BOTHS, both, 'iv-both',
               'Two sorted lists: find the stretches that are in both (LC 986). One finger on each list. Two intervals share the later start to the earlier end; then the one that ends first is done.',
               'Step through. For each pair ask for the later start and the earlier end before showing them, and what it means when the start is after the end. Then ask which finger moves, and why the other must stay: 5–10 meets both 1–6 and 8–12. At the end ask how many turns there can be (n + m).',
               both_elements()),
        played('keep-most', 'Keep as many as possible', KEEP, kept, 'iv-keep',
               'Remove as few intervals as possible so that none overlap (LC 435). This time sort by end: of all that still fit, the one that ends first leaves the most room. Here touching is allowed.',
               'Ask first which interval the learner would keep, and why; let them try sorting by start and see what 1–10 does. Step through; before each one ask whether it fits. When one is removed ask why it is never better to remove the one kept instead (it ends no later). Compare with merge: by start to join, by end to choose.',
               keep_elements(), intervals=CROWDED),
        played('meeting-rooms', 'Follow-up: rooms needed at once', HEAP, rooms, 'iv-rooms',
               'How many rooms do these meetings need (LC 253)? Take them by start. merge kept the end of one interval; now keep one end for each room, in a min-heap: if the first room to empty is not free yet, none is, and a new one is opened.',
               'Ask how many rooms the learner can see are needed, and at what time. Step through; before each meeting ask whether a room is free, and which end time tells (the smallest). At 12–15 ask why a meeting may start the moment another ends. Ask why the heap never shrinks, and why its size at the end is the answer. Ask what a plain list of ends would cost.',
               rooms_elements(), meetings=MEETINGS),
        played('rooms-sweep', 'The same, by sweeping events', SWEEP, swept, 'iv-sweep',
               'Forget which meeting is which: each is a +1 when it starts and a -1 when it ends. Sort the events and keep count; the highest count is the number of rooms. No heap, still O(n log n).',
               'Step through. Before each event ask what busy becomes. At 12 and at 13 one meeting ends as another starts: ask what would happen if the +1 came first, and why sorting the pairs puts the -1 first. At the end ask what this version cannot tell (who sits in which room), and when that matters.',
               sweep_elements(SWEEP, 'iv_events', len(events), len(MEETINGS), (8, 17), 'rooms', 9, {}), meetings=MEETINGS),
        played('wrap-around', 'Follow-up: past midnight', DAILY, daily, 'iv-daily',
               'Jobs that run every day at the same hours: how many servers? One runs from 22 to 4, so it ends before it starts. Cut it at midnight into 22–24 and 0–4, and sweep one day as before.',
               f'A Google question. Ask what goes wrong if the job 22–4 goes into the sweep as it is: its -1 at 4 comes before its +1 at 22, and the answer would be {UNSPLIT}. Then ask how to turn it into the problem already solved. Step through, and ask where the count is highest. Afterwards ask for the other way: start busy at the number of jobs that are running at midnight, and cut nothing.',
               sweep_elements(DAILY, 'iv_daily_events', len(daily_events), len(JOBS), (0, 24), 'servers', 12, {}), jobs=JOBS, day=24),
        {'id': 'practice', 'title': 'Practice next',
         'description': 'LeetCode 56 and 253 from memory, then 57 and 986 (sorted lists), 435 and 452 (sort by end), 759 (free time of several people) and 1094 (a sweep with numbers of passengers).',
         'prompt': 'Suggest 56 and 253 from memory, then 57, 986, 435, 452, 759 and 1094. For each ask three things: sort by start or by end, or is it sorted already; what has to be kept while passing over them (one end, one end per room, a count); and whether touching counts as overlapping.',
         'remove': clear, 'add': [*keep, *side('iv-pr', [
             ('56 Merge Intervals: from memory', GOLD), ('253 Meeting Rooms II: from memory, both ways', GOLD), ('57 Insert Interval: sorted already, O(n)', TEXT), ('986 Interval List Intersections: two pointers', TEXT),
             ('435 and 452: sort by end, keep the most', TEXT), ('759 Employee Free Time: the gaps, over several people', TEAL), ('1094 Car Pooling: a sweep with more than 1 at a time', TEAL)], 4.2, 0.9)]},
    ]
    return files, data, steps
