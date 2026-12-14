"""Rate limiter (question 3): the steps of its scene, the code they run, and the recorded runs.

One stream of requests plays every limiter, so their answers can be compared: one user, limit 3 per 10 seconds, seven
requests at t = 7, 8, 9, 10, 11, 12, 17 (TIMES). Five limiters, and they disagree:

- fixed window: one counter per clock window. Cheap, but lets six through in six seconds, twice the limit, across the edge at 10.
- sliding window log (stage 1): a deque of request times. Exact, one number per request.
- token bucket (stage 2): an allowance that refills. Two numbers per user; bursts on purpose.
- GCRA: the token bucket's answers from one number per user, the time the next request is due (TAT).
- sliding window counter (stage 3): two fixed counters, the older one weighted by its overlap. Close to the log.

Then the follow-ups: two threads racing for the last token and the lock that stops it (rate_limiter_threads.ts, on
the threads lesson's scheduler), and two servers sharing a bucket in Redis through one atomic script.

The answers come from running the code shown (RUN_CODE): each trace must agree with it. A frame records the line it
ran (found by its text, never a number) and what the scene draws.
"""
import json
import subprocess
from fractions import Fraction

from lfu_cache import at_frame
from lru_cache import BLUE, DONE, GOLD, GREY, PINK, ROOT, TEAL, VIOLET, col, cover, hoverable, line_of, note, recipe

SCENE = 'rate-limiter'
LIMIT, WINDOW, RATE = 3, 10, Fraction(3, 10)
TIMES = [7, 8, 9, 10, 11, 12, 17]   # a full burst on each side of the window edge at 10, then one later
END = 20               # seconds the charts show
FAR = 999              # where an unused entry of a list of times stands: off the chart
RED, SOFT, TEXT = '#e0645c', '#8aa0b8', '#c9d4e2'
FIXED, LOG, BUCKET, GCRA, COUNTER, REDIS = 'rl_fixed', 'rl_log', 'rl_token', 'rl_gcra', 'rl_counter', 'rl_redis'
INTERVAL = Fraction(WINDOW, LIMIT)   # GCRA: the seconds each request costs
TOLERANCE = WINDOW - INTERVAL        # GCRA: how far ahead of the clock a user may run, the burst

FIXED_SOURCE = '''class FixedWindow:
    def __init__(self, limit, window):
        self.limit, self.window = limit, window
        self.counts = {}                       # (user, window number) -> requests let through

    def allow(self, user, now):
        key = (user, now // self.window)       # which window of the clock
        count = self.counts.get(key, 0)
        if count >= self.limit:
            return False
        self.counts[key] = count + 1
        return True
'''

LOG_SOURCE = '''from collections import defaultdict, deque


class SlidingLog:
    def __init__(self, limit, window):
        self.limit, self.window = limit, window
        self.logs = defaultdict(deque)         # user -> times let through, oldest first

    def allow(self, user, now):
        log = self.logs[user]
        while log and log[0] <= now - self.window:
            log.popleft()                      # too old to count
        if len(log) >= self.limit:
            return False
        log.append(now)
        return True
'''

BUCKET_SOURCE = '''class TokenBucket:
    def __init__(self, capacity, rate):
        self.capacity, self.rate = capacity, rate   # most tokens; tokens per second
        self.buckets = {}                           # user -> (tokens, last update)

    def allow(self, user, now):
        tokens, last = self.buckets.get(user, (self.capacity, now))
        tokens = min(self.capacity, tokens + (now - last) * self.rate)
        allowed = tokens >= 1
        if allowed:
            tokens -= 1
        self.buckets[user] = (tokens, now)
        return allowed
'''

# The token bucket in structured pseudocode (docs/pseudocode-language.md): the same steps as BUCKET_SOURCE, line for
# line in meaning. Paired with it by name (rate_limiter_bucket.py ↔ .pseudo), the Code panel switches between the two.
BUCKET_PSEUDO = '''Function Create-Token-Bucket(capacity, rate):
    // capacity: the most tokens a user can save up; rate: tokens added per second
    buckets ← an empty map from user to (tokens, last update)

Function Allow-Request(user, now):
    If the user has no bucket yet:
        tokens ← capacity        // a new user starts full
        last ← now
    Otherwise:
        (tokens, last) ← the user's bucket
    // Refill with no timer: the seconds since the last update × the rate, never above the capacity
    tokens ← min(capacity, tokens + (now - last) × rate)
    allowed ← tokens ≥ 1
    If allowed:
        tokens ← tokens - 1      // spend one
    Save (tokens, now) as the user's bucket        // even when refused
    Return allowed
'''

GCRA_SOURCE = '''class GCRA:
    def __init__(self, limit, window):
        self.interval = window / limit             # the seconds each request costs
        self.tolerance = window - self.interval    # how far ahead of the clock a user may run: the burst
        self.tats = {}                             # user -> when their next request is due (theoretical arrival time)

    def allow(self, user, now):
        tat = max(self.tats.get(user, now), now)   # due in the past is due now: idle time is not saved up
        if tat - now > self.tolerance:
            return False
        self.tats[user] = tat + self.interval
        return True
'''

COUNTER_SOURCE = '''class SlidingCounter:
    def __init__(self, limit, window):
        self.limit, self.window = limit, window
        self.counts = {}                       # (user, window number) -> requests let through

    def allow(self, user, now):
        w = now // self.window
        current = self.counts.get((user, w), 0)
        previous = self.counts.get((user, w - 1), 0)
        overlap = 1 - (now % self.window) / self.window
        estimate = current + previous * overlap
        if estimate >= self.limit:
            return False
        self.counts[(user, w)] = current + 1
        return True
'''

LOCKED_SOURCE = '''import threading


class SafeTokenBucket:
    def __init__(self, capacity, rate):
        self.capacity, self.rate = capacity, rate
        self.buckets = {}
        self.lock = threading.Lock()

    def allow(self, user, now):
        with self.lock:                        # read, decide and write as one step
            tokens, last = self.buckets.get(user, (self.capacity, now))
            tokens = min(self.capacity, tokens + (now - last) * self.rate)
            allowed = tokens >= 1
            if allowed:
                tokens -= 1
            self.buckets[user] = (tokens, now)
        return allowed
'''

# The token bucket as a Lua script, in a file of its own (rate_limiter_redis.lua) as it would be in a project: Lua
# highlighting and hovers, and the Python file stays Python. The run steps through both.
LUA_SOURCE = '''-- The token bucket, run inside Redis: one script at a time, so nothing comes between the read and the write.
-- KEYS[1]: the user's bucket. ARGV: capacity, rate. Returns 1 to let the request through, 0 to refuse it.
local capacity, rate = tonumber(ARGV[1]), tonumber(ARGV[2])
local t = redis.call('TIME')                   -- one clock for every server
local now = t[1] + t[2] / 1000000
local b = redis.call('HMGET', KEYS[1], 'tokens', 'last')
local tokens, last = tonumber(b[1]) or capacity, tonumber(b[2]) or now
tokens = math.min(capacity, tokens + (now - last) * rate)
local allowed = 0
if tokens >= 1 then
    tokens, allowed = tokens - 1, 1
end
redis.call('HSET', KEYS[1], 'tokens', tokens, 'last', now)
redis.call('EXPIRE', KEYS[1], math.ceil(capacity / rate))
return allowed
'''

REDIS_SOURCE = '''from pathlib import Path

import redis

SCRIPT = (Path(__file__).parent / 'rate_limiter_redis.lua').read_text()


class RedisTokenBucket:
    def __init__(self, client, capacity, rate):     # client: with a short timeout
        self.capacity, self.rate = capacity, rate
        self.script = client.register_script(SCRIPT)

    def allow(self, user):
        try:
            return self.script(keys=[f'bucket:{user}'], args=[self.capacity, self.rate]) == 1
        except redis.RedisError:
            return True                        # Redis is down or slow: fail open
'''


def run_code(source, name, *args):
    """The answers the code shown gives to the stream."""
    space = {}
    exec(source, space)   # our own source, above
    limiter = space[name](*args)
    return [limiter.allow('ada', t) for t in TIMES]


EXPECTED = {
    FIXED: run_code(FIXED_SOURCE, 'FixedWindow', LIMIT, WINDOW),
    LOG: run_code(LOG_SOURCE, 'SlidingLog', LIMIT, WINDOW),
    BUCKET: run_code(BUCKET_SOURCE, 'TokenBucket', LIMIT, float(RATE)),
    GCRA: run_code(GCRA_SOURCE, 'GCRA', LIMIT, WINDOW),
    COUNTER: run_code(COUNTER_SOURCE, 'SlidingCounter', LIMIT, WINDOW),
}
assert run_code(LOCKED_SOURCE, 'SafeTokenBucket', LIMIT, float(RATE)) == EXPECTED[BUCKET]
assert EXPECTED[GCRA] == EXPECTED[BUCKET]   # the same limiter, kept as one number


def num(x):
    """A number as the scene shows it: whole ones plain, others to two places."""
    return str(int(x)) if x == int(x) else f'{float(x):.2f}'.rstrip('0')


def plural(n, word):
    return f'{n} {word}' + ('' if n == 1 else 's')


class Trace:
    """A run's frames: the request in hand, the answers so far, and what the scene draws of them."""

    def __init__(self, source, table):
        self.source, self.table, self.frames, self.answers, self.req = source, table, [], [], -1

    def emit(self, text, message, after=None, **fields):
        ok = [t for t, a in zip(TIMES, self.answers) if a]
        no = [t for t, a in zip(TIMES, self.answers) if not a]
        pad = lambda xs: xs + [FAR] * (len(TIMES) - len(xs))
        now = TIMES[max(0, min(self.req, len(TIMES) - 1))] if self.req >= 0 else 0
        self.frames.append({
            'line': line_of(self.source, text, after), 'message': message, 'req': self.req, 'now': now, 'user': 'ada',
            'results': ['✓' if a else '429' for a in self.answers] + [''] * (len(TIMES) - len(self.answers)),
            'self': {'limit': LIMIT, 'window': WINDOW, 'capacity': LIMIT, 'rate': float(RATE), 'interval': float(INTERVAL), 'tolerance': float(TOLERANCE)},   # what the code's conditions read
            'okAt': pad(ok), 'okN': len(ok), 'noAt': pad(no), 'noN': len(no),
            # Let through in the ten seconds up to now: what the rule is about, whatever the limiter believes.
            'recent': sum(now - WINDOW < t for t in ok), **fields})

    def done(self):
        assert self.answers == EXPECTED[self.table], (self.table, self.answers)
        return self.frames


def fixed_trace():
    t, counts = Trace(FIXED_SOURCE, FIXED), {}

    def emit(text, message, count=None, w=0):
        t.emit(text, message, count=count, keys=[f'ada, {k}' for k in counts], vals=list(counts.values()), look=list(counts).index(w) if w in counts else -1,
               w=w, inWindow=counts.get(w, 0))
    emit('self.counts = {}', f'FixedWindow({LIMIT}, {WINDOW}): at most {LIMIT} per {WINDOW}-second window of the clock. No counters yet.')
    for k, now in enumerate(TIMES):
        t.req, w = k, now // WINDOW
        emit('def allow', f'A request from ada at t = {now}.', w=w)
        emit('key = (user', f'{now} // {WINDOW} = {w}: window {w}, seconds {w * WINDOW} to {w * WINDOW + WINDOW}.', w=w)
        count = counts.get(w, 0)
        emit('count = self.counts.get', f'{plural(count, "request")} let through in window {w} so far.', count, w)
        if count >= LIMIT:
            emit('if count >= self.limit', f'{count} of {LIMIT}: the window is full.', count, w)
            t.answers.append(False)
            emit('return False', f't = {now}: refused, since window {w} is full.' + (' Had the limiter kept to the rule, this one would be allowed: it paid for the extra three at the edge.' if EXPECTED[LOG][k] else ''), count, w)
            continue
        emit('if count >= self.limit', f'{count} of {LIMIT}: room left.', count, w)
        counts[w] = count + 1
        emit('self.counts[key] = count + 1', f'Window {w} has now let {counts[w]} through.', count, w)
        t.answers.append(True)
        recent = [x for x, a in zip(TIMES, t.answers) if a and x > now - WINDOW]
        emit('return True', f't = {now}: allowed.' + (f' But that is {len(recent)} in the last {WINDOW} seconds (t = {", ".join(map(str, recent))}): the limit is {LIMIT}! It should have been refused, but the new window forgot the old one.' if len(recent) > LIMIT else ''), count, w)
    t.req = len(TIMES)
    emit('return False', f'Done. Two windows, {LIMIT} each, yet six got through in six seconds (t = 7 to 12): twice the limit. The edge at t = {WINDOW} is the hole.', w=1)
    return t.done()


def log_trace():
    t, log = Trace(LOG_SOURCE, LOG), []

    def emit(text, message, after=None):
        t.emit(text, message, after, log=list(log))
    emit('self.logs = defaultdict', f'SlidingLog({LIMIT}, {WINDOW}): at most {LIMIT} in any {WINDOW} seconds. An empty log for each user.')
    for k, now in enumerate(TIMES):
        t.req, cut = k, now - WINDOW
        emit('def allow', f'A request from ada at t = {now}.')
        emit('log = self.logs[user]', f"ada's log: {log}.")
        while True:
            old = bool(log) and log[0] <= cut
            emit('while log and', f'Oldest: {log[0]}. {now} - {WINDOW} = {cut}: ' + ('too old to count.' if old else f'still inside the last {WINDOW} seconds.') if log else 'The log is empty: nothing to drop.')
            if not old:
                break
            gone = log.pop(0)
            emit('log.popleft()', f'{gone} leaves the log: it was {now - gone} seconds ago.')
        full = len(log) >= LIMIT
        emit('if len(log) >= self.limit', f'{len(log)} in the last {WINDOW} seconds: ' + ('full.' if full else 'room left.'))
        if full:
            t.answers.append(False)
            emit('return False', f't = {now}: refused. Next chance at t = {log[0] + WINDOW}, when {log[0]} is {WINDOW} seconds old.')
            continue
        log.append(now)
        emit('log.append(now)', f'Remember {now}: the log is {log}.')
        t.answers.append(True)
        emit('return True', f't = {now}: allowed.')
    t.req = len(TIMES)
    emit('return True', f'Done: never more than {LIMIT} in any {WINDOW} seconds. Exact, at one stored time per request let through.')
    return t.done()


def bucket_trace():
    t, st = Trace(BUCKET_SOURCE, BUCKET), {'bucket': None, 'tokens': None, 'allowed': None}
    times, after_ = [], []

    def emit(text, message, after=None):
        now = TIMES[min(t.req, len(TIMES) - 1)] if t.req >= 0 else 0
        level = st['tokens'] if st['tokens'] is not None else (st['bucket'][0] if st['bucket'] else Fraction(LIMIT))
        pad = lambda xs, fill: [round(float(x), 4) for x in xs] + [fill] * (len(TIMES) - len(xs))
        t.emit(text, message, after, tokens=round(float(st['tokens']), 4) if st['tokens'] is not None else None, allowed=st['allowed'],
               level=round(float(level), 4), levelText=num(level), bucketText=f'tokens {num(st["bucket"][0])}, last update t = {st["bucket"][1]}' if st['bucket'] else 'none yet: starts full',
               atT=pad(times, FAR), left=pad(after_, 0), chartNow=now)
    emit('self.buckets = {}', f'TokenBucket({LIMIT}, {num(RATE)}): room for {LIMIT} tokens, refilled {num(RATE)} a second, which is {LIMIT} every {WINDOW} seconds.')
    for k, now in enumerate(TIMES):
        t.req = k
        st.update(tokens=None, allowed=None)
        # Until the refill is worked out the chart's dot waits where the last request left it.
        st['tokens'] = None
        emit('def allow', f'A request from ada at t = {now}.')
        tokens, last = st['bucket'] or (Fraction(LIMIT), now)
        st['tokens'] = tokens
        emit('tokens, last = self.buckets.get', f'No bucket yet: a new one is full, {LIMIT} tokens.' if not st['bucket'] else f'The bucket: {num(tokens)} tokens at t = {last}.')
        gained = (now - last) * RATE
        st['tokens'] = min(Fraction(LIMIT), tokens + gained)
        emit('tokens = min(', f'{now - last} s × {num(RATE)} = {num(gained)} tokens gained: {num(tokens)} + {num(gained)} = {num(st["tokens"])}.' if last != now else 'No time has passed: nothing to add.')
        ok = st['allowed'] = st['tokens'] >= 1
        emit('allowed = tokens >= 1', f'{num(st["tokens"])} tokens: ' + ('at least one, so yes.' if ok else 'less than one, so no.'))
        emit('if allowed:', 'Spend a token.' if ok else 'No token to spend.')
        if ok:
            st['tokens'] -= 1
            emit('tokens -= 1', f'{num(st["tokens"])} left.')
        st['bucket'] = (st['tokens'], now)
        times.append(now); after_.append(st['tokens'])
        emit('self.buckets[user] = (tokens, now)', f'Saved: {num(st["tokens"])} tokens at t = {now}.')
        t.answers.append(ok)
        emit('return allowed', f't = {now}: ' + ('allowed.' if ok else f'refused. A whole token again in {num((1 - st["tokens"]) / RATE)} s.'))
    t.req = len(TIMES)
    emit('return allowed', f'Done: two numbers per user. Bursts up to {LIMIT}, and {num(RATE)} a second in the long run. The count in one {WINDOW}-second stretch may pass {LIMIT}: a burst plus the refill.')
    return t.done()


def gcra_trace():
    t, tats, st = Trace(GCRA_SOURCE, GCRA), {}, {}

    def emit(text, message):
        tat, now = st.get('tat'), TIMES[min(t.req, len(TIMES) - 1)] if t.req >= 0 else 0
        ahead = tat - now if tat is not None else None
        t.emit(text, message, tat=float(tat) if tat is not None else None, tatText=num(tat) if tat is not None else '—',
               ahead=float(ahead) if ahead is not None else None, aheadText=num(ahead) if ahead is not None else '—', fits=1 if ahead is not None and ahead <= TOLERANCE else 0, has=1 if ahead is not None and 0 <= t.req < len(TIMES) else 0,
               reach=float(now + TOLERANCE), saved=f'TAT {num(tats["ada"])}' if tats else 'none yet')
    emit('self.tats = {}', f'GCRA({LIMIT}, {WINDOW}): each request costs {WINDOW} / {LIMIT} = {num(INTERVAL)} s, and a user may run up to {num(TOLERANCE)} s ahead of the clock. One number per user.')
    for k, now in enumerate(TIMES):
        t.req = k
        st.clear()
        emit('def allow', f'A request from ada at t = {now}.')
        before = tats.get('ada')
        st['tat'] = max(before if before is not None else Fraction(now), Fraction(now))
        emit('tat = max(', f'No TAT yet: due now, t = {now}.' if before is None else
             f'Her next request was due at {num(before)}' + (f', still {num(before - now)} s ahead.' if before > now else f', already past: due now, t = {now}.'))
        ahead = st['tat'] - now
        ok = ahead <= TOLERANCE
        emit('if tat - now > self.tolerance', f'{num(st["tat"])} − {now} = {num(ahead)} s ahead: ' + (f'within {num(TOLERANCE)}, room left.' if ok else f'more than {num(TOLERANCE)}, too far ahead.'))
        if not ok:
            t.answers.append(False)
            emit('return False', f't = {now}: refused. Allowed again at t = {num(st["tat"] - TOLERANCE)}, when she is {num(TOLERANCE)} s ahead.')
            continue
        tats['ada'] = st['tat'] + INTERVAL
        emit('self.tats[user] = tat + self.interval', f'{num(st["tat"])} + {num(INTERVAL)} = {num(tats["ada"])}: the next request is due then.')
        st['tat'] = tats['ada']
        t.answers.append(True)
        emit('return True', f't = {now}: allowed.')
    t.req = len(TIMES)
    st['tat'] = tats['ada']
    emit('return True', f'Done: the token bucket\'s answers, from one number per user. A TAT {num(TOLERANCE)} s ahead is a bucket with no tokens; one at now or earlier, a full bucket.')
    return t.done()


def counter_trace():
    t, counts, st = Trace(COUNTER_SOURCE, COUNTER), {}, {}

    def emit(text, message, w=0, look=-1):
        keys = list(counts)
        c, p, o, e = (st.get(x) for x in ('current', 'previous', 'overlap', 'estimate'))
        formula = 'estimate = current + previous × overlap' if o is None else f'estimate = {c} + {p} × {num(o)}' + (f' = {num(e)}' if e is not None else '')
        t.emit(text, message, keys=[f'ada, {k}' for k in keys], vals=[counts[k] for k in keys], look=keys.index(look) if look in keys else -1, w=w,
               current=c, previous=p, overlap=float(o) if o is not None else None, estimate=float(e) if e is not None else None, formula=formula)
    emit('self.counts = {}', f'SlidingCounter({LIMIT}, {WINDOW}): the fixed windows again, but two of them decide.')
    exact = EXPECTED[LOG]
    for k, now in enumerate(TIMES):
        t.req, w = k, now // WINDOW
        st.clear()
        emit('def allow', f'A request from ada at t = {now}.', w)
        emit('w = now // self.window', f't = {now} is in window {w}.', w)
        st['current'] = counts.get(w, 0)
        emit('current = self.counts.get', f'Window {w} has let {st["current"]} through so far.', w, w)
        st['previous'] = counts.get(w - 1, 0)
        emit('previous = self.counts.get', f'The window before it let {st["previous"]} through.', w, w - 1)
        st['overlap'] = 1 - Fraction(now % WINDOW, WINDOW)
        emit('overlap = 1 -', f'{now % WINDOW} s into this window: the last {WINDOW} seconds still cover {num(st["overlap"] * 100)}% of the one before.', w)
        st['estimate'] = st['current'] + st['previous'] * st['overlap']
        emit('estimate = current', f'{st["current"]} + {st["previous"]} × {num(st["overlap"])} = {num(st["estimate"])}.', w)
        ok = st['estimate'] < LIMIT
        emit('if estimate >= self.limit', f'{num(st["estimate"])} of {LIMIT}: ' + ('room left.' if ok else 'full.'), w)
        if not ok:
            t.answers.append(False)
            emit('return False', f't = {now}: refused.', w)
            continue
        counts[w] = counts.get(w, 0) + 1
        emit('self.counts[(user, w)] = current + 1', f'Window {w} has now let {counts[w]} through.', w, w)
        t.answers.append(True)
        emit('return True', f't = {now}: allowed.' + ('' if exact[k] else f' The log refused this one: {st["previous"]} requests really were in the last {WINDOW} seconds, all near the end of window {w - 1}, but the estimate assumed they were spread evenly.'), w)
    t.req = len(TIMES)
    wrong = sum(a != b for a, b in zip(t.answers, exact))
    emit('return True', f'Done: at most two counters per user, and {len(TIMES) - wrong} of {len(TIMES)} answers the same as the exact log.', 1)
    return t.done()


# ── Scene elements ──
OPS_X = '-2.9 + idx * 1.55'
LANE_X, LANE_W = -2.9, 11.0


def stream_rows(table):
    """The requests in a row, the one in hand lit, and under each its answer once given."""
    c = lambda name: col(table, name)
    answer = f"arrayAt({c('results')}, idx)"
    base = {'type': 'graph', 'lengthExpr': str(len(TIMES)), 'nodeShape': 'rect', 'nodeWidth': 1.35, 'nodeCornerRadius': 0.15, 'valueLabel': 'inside',
            'showIndices': False, 'axisLabels': 'plane'}
    return [
        {**base, 'id': 'ops', 'label': 'requests', 'valueExpr': "concat('t = ', dataTable('rl_input', idx, 't'))", 'positionExpr': [OPS_X, '4.75', '0'], 'nodeHeight': 0.55,
         'colorExpr': f"idx == {c('req')} ? '{GOLD}' : (idx < {c('req')} ? '{DONE}' : '{GREY}')"},
        {**base, 'id': 'answers', 'label': 'answers', 'valueExpr': answer, 'itemType': 'string', 'positionExpr': [OPS_X, '4.0', '0'], 'nodeHeight': 0.45,
         'colorExpr': f"equalText({answer}, '') ? '#1f262f' : (equalText({answer}, '429') ? '#7a3550' : '#2c5a4c')"},
        *row_labels()]


def row_labels():
    return [note('rl-ops-label', 'ada asks', [-4.6, 4.75, 0], SOFT, 12), note('rl-answers-label', 'answer', [-4.6, 4.0, 0], SOFT, 12)]


def timeline(table, windows=False):
    """Time, 0 to 20 s: the requests so far (green: let through, red: refused), the last ten seconds sliding up to the
    request in hand, and, for the limiters that count by the clock, its windows."""
    c = lambda name: col(table, name)
    now = c('now')
    marks = lambda n, at, hue: {'color': hue, 'countExpr': c(n), 'startExpr': f"arrayAt({c(at)}, i) - 0.13", 'endExpr': f"arrayAt({c(at)}, i) + 0.13", 'lane': 0}
    lanes = ['requests', f'last {WINDOW} s'] + (['windows'] if windows else [])
    return {
        'id': 'rl-timeline', 'type': 'chart', 'origin': [LANE_X, 1.3 if windows else 1.6, 0], 'size': [LANE_W, 1.9 if windows else 1.6], 'xDomain': [0, END], 'yDomain': [-0.5, len(lanes) - 0.5],
        'axes': [{'ticks': 11, 'title': 'time (s)'}, {'ticks': len(lanes) + 1, 'labels': lanes}],
        'intervals': [
            *([{'id': 'windows', 'color': BLUE, 'opacity': 0.35, 'thickness': 0.85, 'start': [0.06, WINDOW + 0.06], 'end': [WINDOW - 0.06, END - 0.06], 'lane': 2, 'labelExpr': "concat('window ', i)"}] if windows else []),
            {'color': GOLD, 'opacity': 0.8, 'countExpr': '1', 'thickness': 0.85, 'startExpr': f'max({now} - {WINDOW}, 0)', 'endExpr': now, 'lane': 1, 'labelExpr': f"concat({c('recent')}, ' allowed in the last {WINDOW} s')"},
            marks('okN', 'okAt', TEAL), marks('noN', 'noAt', RED),
            {'color': '#ffffff', 'opacity': 0.5, 'thickness': len(lanes) - 0.1, 'countExpr': '1', 'startExpr': f'{now} - 0.04', 'endExpr': f'{now} + 0.04', 'lane': (len(lanes) - 1) / 2},
        ]}


def params(text, first):
    """What the limiter was built with, first in the Labels panel: the numbers every figure is worked out from. Placed a
    row above the step's first label (at height `first`), so the two share one panel."""
    assert "'" not in text
    return label('rl-params', f"'{text}'", [2.6, first + 0.8, 0])


def label(id, text, position):
    return {'id': id, 'type': 'expression_label', 'position': position, 'textExpr': text}


def counts_dict(table):
    c = lambda name: col(table, name)
    return {'id': 'counts', 'type': 'dict', 'itemType': 'number', 'label': 'counts', 'labelSide': 'left', 'origin': [-1.6, -1.6, 0], 'cellSize': 1.5, 'fontSize': 16, 'indexFontSize': 11,
            'axisLabels': 'plane', 'lengthExpr': f"arrayCount({c('keys')})", 'keyExpr': f"arrayAt({c('keys')}, idx)", 'valueExpr': f"arrayAt({c('vals')}, idx)",
            'highlightExpr': f"idx == {c('look')}"}


def fixed_timeline():
    """The clock's windows, the one in hand filled up to now: all this limiter counts. The ten seconds up to now, which
    the rule is about, show (in red) only once the rule is broken, so they do not pass for something the code keeps."""
    c = lambda name: col(FIXED, name)
    chart = timeline(FIXED, True)
    chart['origin'] = [LANE_X, 0.7, 0]   # below the third row
    chart['axes'][1]['labels'] = ['requests', 'any 10 s', 'windows']
    k = next(k for k, x in enumerate(chart['intervals']) if x.get('lane') == 1)
    chart['intervals'][k] |= {'color': RED, 'countExpr': f"{c('recent')} > {LIMIT} ? 1 : 0", 'labelExpr': f"concat({c('recent')}, ' in {WINDOW} s: over the limit')"}
    chart['intervals'].insert(1, {'color': GOLD, 'opacity': 0.8, 'countExpr': '1', 'thickness': 0.85, 'startExpr': f"{c('w')} * {WINDOW}", 'endExpr': c('now'), 'lane': 2, 'labelExpr': f"concat('window ', {c('w')}, ': ', {c('inWindow')}, ' of {LIMIT}')"})
    chart['intervals'][0] |= {'labelExpr': f"i == {c('w')} ? '' : concat('window ', i)"}
    return chart


def fixed_elements():
    c = lambda name: col(FIXED, name)
    should = "dataTable('rl_input', idx, 'should')"
    given = f"arrayAt({c('results')}, idx)"
    exact = {'id': 'rl-should', 'type': 'graph', 'label': 'what each answer should be', 'lengthExpr': str(len(TIMES)), 'itemType': 'string', 'valueExpr': should,
             'positionExpr': [OPS_X, '3.35', '0'], 'nodeShape': 'rect', 'nodeWidth': 1.35, 'nodeHeight': 0.45, 'nodeCornerRadius': 0.15, 'valueLabel': 'inside', 'showIndices': False, 'axisLabels': 'plane',
             # Quiet until answered; then dim where the limiter was right, red where it was wrong.
             'colorExpr': f"equalText({given}, '') ? '#1f262f' : (equalText({given}, {should}) ? '#33414f' : '#c2352c')"}
    return [params(f'FixedWindow(limit={LIMIT}, window={WINDOW}): {LIMIT} per {WINDOW} s window of the clock', -3.5), *stream_rows(FIXED), exact, note('rl-should-label', 'should be', [-4.6, 3.35, 0], SOFT, 12), fixed_timeline(), counts_dict(FIXED),
            label('rl-window', f"concat('window ', {c('w')}, ': ', {c('inWindow')}, ' of {LIMIT}')", [2.6, -3.5, 0]),
            label('rl-recent', f"{c('recent')} > {LIMIT} ? concat('rule broken: ', {c('recent')}, ' allowed in the last {WINDOW} s') : 'rule kept so far'", [2.6, -4.3, 0])]


def log_elements():
    c = lambda name: col(LOG, name)
    return [params(f'SlidingLog(limit={LIMIT}, window={WINDOW}): at most {LIMIT} in any {WINDOW} s', -3.3), *stream_rows(LOG), timeline(LOG),
            {'id': 'log', 'type': 'array', 'itemType': 'number', 'label': 'log', 'labelSide': 'left', 'origin': [-1.6, -1.3, 0], 'cellSize': 1.35, 'fontSize': 16, 'indexFontSize': 11,
             'axisLabels': 'plane', 'animateMoves': True, 'lengthExpr': f"arrayCount({c('log')})",
             'markers': [{'type': 'step_marker', 'indexName': 'oldest', 'indexExpr': '0', 'valueExpr': f"arrayAt({c('log')}, 0)", 'visibleExpr': f"arrayCount({c('log')}) > 0", 'color': PINK},
                         {'type': 'step_marker', 'indexName': 'newest', 'indexExpr': f"arrayCount({c('log')}) - 1", 'valueExpr': f"arrayAt({c('log')}, arrayCount({c('log')}) - 1)", 'visibleExpr': f"arrayCount({c('log')}) > 1", 'color': TEAL}], 'valueExpr': f"arrayAt({c('log')}, idx)",
             'colorExpr': f"arrayAt({c('log')}, idx) <= {c('now')} - {WINDOW} ? '{PINK}' : '{BLUE}'"},
            label('rl-cut', f"{c('req')} < 0 ? 'drop times up to: —' : concat('drop times up to: now - {WINDOW} = ', {c('now')} - {WINDOW})", [2.6, -3.3, 0]),
            label('rl-size', f"concat('in the log: ', arrayCount({c('log')}), ' of {LIMIT}')", [2.6, -4.1, 0])]


def bucket_elements():
    c = lambda name: col(BUCKET, name)
    at = lambda name, i: f"arrayAt({c(name)}, {i})"
    n = len(TIMES)
    # The tokens at time x: full before the first request, then what each left plus what has dripped in since.
    piece = lambda j: f"({at('atT', j)} <= x) * " + (f"(x < {at('atT', j + 1)}) * " if j + 1 < n else '') + f"min({LIMIT}, {at('left', j)} + (x - {at('atT', j)}) * {float(RATE)})"
    tokens = f"((x < {at('atT', 0)}) * {LIMIT} + " + ' + '.join(piece(j) for j in range(n)) + ')'
    return [params(f'TokenBucket(capacity={LIMIT}, rate={num(RATE)}): {LIMIT} tokens, +{num(RATE)} a second ({LIMIT} per {WINDOW} s)', -5.6), *stream_rows(BUCKET), timeline(BUCKET), {
        'id': 'rl-tokens', 'type': 'chart', 'origin': [LANE_X, -3.1, 0], 'size': [LANE_W, 3.2], 'xDomain': [0, END], 'yDomain': [0, LIMIT + 0.6],
        'axes': [{'ticks': 11, 'title': 'time (s)'}, {'ticks': LIMIT + 1, 'title': 'tokens'}],
        'series': [
            {'id': 'tokens', 'color': TEAL, 'n': 161, 'xExpr': f"min(i * {END} / 160, {c('now')})", 'yExpr': tokens},
            {'id': 'now', 'color': '#ffffff', 'kind': 'points', 'size': 12, 'n': 2, 'xExpr': c('now'), 'yExpr': c('level'), 'pointLabelWidth': 5, 'pointLabelExpr': f"i == 0 ? concat('tokens ', {c('levelText')}) : ''"}],
        'hlines': [{'y': LIMIT, 'color': GOLD, 'width': 2}, {'y': 1, 'color': RED, 'width': 2}],
        'bands': [{'lo': 0, 'hi': 1, 'color': RED, 'opacity': 0.1}]},
        note('rl-full', f'full: {LIMIT}', [LANE_X + LANE_W + 1.1, -3.1 + 3.2 * LIMIT / (LIMIT + 0.6), 0], GOLD, 12), note('rl-one', 'needs 1', [LANE_X + LANE_W + 1.1, -3.1 + 3.2 / (LIMIT + 0.6), 0], RED, 12),
        label('rl-bucket', f"concat('saved bucket: ', {c('bucketText')})", [2.6, -5.6, 0])]


def gcra_elements():
    """The requests and the last ten seconds, then the one number GCRA keeps: how far ahead of now the next request is
    due (green while within the tolerance, red past it), against the furthest ahead it may be."""
    c = lambda name: col(GCRA, name)
    tat, now = c('tat'), c('now')
    # math.js only: nested ternaries, no && or string comparisons.
    bar = lambda fits, hue: {'color': hue, 'opacity': 0.85, 'thickness': 0.7, 'lane': 0, 'countExpr': f"{c('has')} == 1 ? ({c('fits')} == {fits} ? 1 : 0) : 0",
                             'startExpr': now, 'endExpr': f'min(max({tat}, {now} + 0.12), {END})', 'labelExpr': f"concat('TAT ', {c('tatText')}, ': ', {c('aheadText')}, ' s ahead')"}
    chart = {'id': 'rl-tat', 'type': 'chart', 'origin': [LANE_X, -2.6, 0], 'size': [LANE_W, 1.6], 'xDomain': [0, END], 'yDomain': [-0.5, 1.5],
             'axes': [{'ticks': 11, 'title': 'time (s)'}, {'ticks': 3, 'labels': ['TAT', 'may run to']}],
             'intervals': [
                 {'color': GOLD, 'opacity': 0.45, 'thickness': 0.7, 'lane': 1, 'countExpr': f"{c('req')} >= 0 ? ({c('req')} < {len(TIMES)} ? 1 : 0) : 0",
                  'startExpr': now, 'endExpr': f"min({c('reach')}, {END})", 'labelExpr': f"concat('now + {num(TOLERANCE)}')"},
                 bar(1, TEAL), bar(0, RED),
                 {'color': '#ffffff', 'opacity': 0.5, 'thickness': 1.9, 'countExpr': '1', 'startExpr': f'{now} - 0.04', 'endExpr': f'{now} + 0.04', 'lane': 0.5}]}
    return [params(f'GCRA(limit={LIMIT}, window={WINDOW}): interval {WINDOW} ÷ {LIMIT} = {num(INTERVAL)} s, tolerance {num(TOLERANCE)} s', -4.4),
            *stream_rows(GCRA), timeline(GCRA), chart,
            label('rl-gcra-saved', f"concat('saved: ', {c('saved')})", [2.6, -4.4, 0]),
            label('rl-gcra-rule', f"'allowed while TAT − now ≤ {num(TOLERANCE)} s'", [2.6, -5.2, 0])]


def counter_elements():
    c = lambda name: col(COUNTER, name)
    return [params(f'SlidingCounter(limit={LIMIT}, window={WINDOW}): at most {LIMIT} in about {WINDOW} s', -3.5), *stream_rows(COUNTER), timeline(COUNTER, True), counts_dict(COUNTER),
            label('rl-formula', c('formula'), [2.6, -3.5, 0]),
            label('rl-limit', f"concat('allowed while the estimate is under {LIMIT}')", [2.6, -4.3, 0])]


# ── Two servers, one Redis ──
REDIS_NODES = [('ada', -4.0, 1.6), ('server A', -0.4, 3.2), ('server B', -0.4, 0.0), ('Redis', 4.0, 1.6)]


def redis_trace():
    frames = []
    st = {'tokens': '1', 'a': '—', 'b': '—', 'runs': 'idle', 'lit': [0, 0, 0, 0], 'down': 0}

    def emit(text, message, after=None, lit=None, **more):
        # lit: ada → A, ada → B, A → Redis, B → Redis. A line of the script is in the .lua file, the rest in the .py.
        st.update(lit=lit or [0, 0, 0, 0], **more)
        lua = any(text in l for l in LUA_SOURCE.split('\n')) and not any(text in l for l in REDIS_SOURCE.split('\n'))
        frames.append({'file': 'rl-redis-lua' if lua else 'rl-redis', 'line': line_of(LUA_SOURCE if lua else REDIS_SOURCE, text, after), 'message': message,
                       **{k: (list(v) if isinstance(v, list) else v) for k, v in st.items()}})
    call, refill, take, save = 'return self.script(', 'tokens = math.min(', 'if tokens >= 1 then', "redis.call('HSET'"
    emit('self.script = client.register_script', "Both servers loaded the same script. ada's bucket lives in Redis, with one token left.")
    emit('def allow', 'Two requests from ada at the same moment: one reaches server A, the other server B.', lit=[1, 1, 0, 0], a='asking', b='asking')
    emit(call, 'Both servers ask Redis to run the script on bucket:ada.', lit=[0, 0, 1, 1])
    emit("local b = redis.call('HMGET'", "Redis runs one script at a time. A's goes first: it reads 1 token. B's waits.", lit=[0, 0, 1, 0], runs="A's script; B's waits")
    emit(refill, 'No time has passed: still 1 token.', lit=[0, 0, 1, 0])
    emit(take, 'A token is there: take it.', lit=[0, 0, 1, 0])
    emit(save, 'The bucket now holds 0 tokens. Nothing could come between the read and this write.', lit=[0, 0, 1, 0], tokens='0')
    emit('return allowed', 'The script answers 1 to server A.', lit=[0, 0, 1, 0], runs='idle', a='allowed')
    emit("local b = redis.call('HMGET'", "Now B's script: it reads what A's left, 0 tokens.", lit=[0, 0, 0, 1], runs="B's script")
    emit(take, 'No token: the answer stays 0.', lit=[0, 0, 0, 1])
    emit(save, 'B saves the bucket, still 0.', lit=[0, 0, 0, 1])
    emit('return allowed', 'The script answers 0 to server B.', lit=[0, 0, 0, 1], runs='idle', b='refused, 429')
    emit(call, 'One token, one request let through, with no lock between the servers. Later, Redis stops answering: what should server A do?', lit=[0, 0, 1, 0], runs='down', down=1, tokens='?', a='asking', b='—')
    emit('except redis.RedisError', 'The call fails after its short timeout, so ada is not left hanging.', lit=[0, 0, 1, 0], a='no answer')
    emit('return True', 'Fail open: let the request through. A limiter that is down should not take the API down. (To guard logins or payments, fail closed.)', a='allowed (unlimited)')
    return frames


def redis_elements(still=False):
    c = lambda name: col(REDIS, name)
    lit = lambda k: f"arrayAt({c('lit')}, {k})"
    on = lambda k: '0' if still else lit(k)
    edge = lambda to, cond: {'indexExpr': to, 'arrow': True, 'pinned': True, 'colorExpr': f"({cond}) == 1 ? '{GOLD}' : '#4a5a6c'", 'widthExpr': f"({cond}) == 1 ? 3 : 1.6"}
    nodes = {'id': 'rl-servers', 'type': 'graph', 'label': '', 'lengthExpr': str(len(REDIS_NODES)), 'itemType': 'string', 'valueExpr': "dataTable('rl_nodes', idx, 'name')",
             'positionExpr': ["dataTable('rl_nodes', idx, 'x')", "dataTable('rl_nodes', idx, 'y')", '0'], 'nodeShape': 'rect', 'nodeWidth': 2.0, 'nodeHeight': 0.8, 'nodeCornerRadius': 0.2,
             'valueLabel': 'inside', 'showIndices': False, 'axisLabels': 'plane',
             'colorExpr': f"idx == 3 ? ({'0' if still else c('down')} == 1 ? '{RED}' : '{VIOLET}') : (idx == 0 ? '{GREY}' : '{BLUE}')",
             'connectTo': [edge('idx == 0 ? 1 : (idx == 1 or idx == 2 ? 3 : -1)', f"idx == 0 ? {on(0)} : (idx == 1 ? {on(2)} : {on(3)})"), edge('idx == 0 ? 2 : -1', on(1))]}
    if still:
        return [nodes]
    return [nodes,
            label('rl-a', f"concat('server A: ', {c('a')})", [-0.4, 4.3, 0]), label('rl-b', f"concat('server B: ', {c('b')})", [-0.4, -1.1, 0]),
            label('rl-store', f"concat('bucket:ada tokens = ', {c('tokens')})", [5.2, 3.0, 0]), label('rl-runs', f"concat('Redis runs: ', {c('runs')})", [5.2, 0.2, 0])]


# ── What the Code panel shows with each file ──
USER = {'name': 'user', 'text': 'Who is asking. Each user is limited apart from the others.'}
NOW = {'name': 'now', 'text': 'When the request arrives, in seconds. Passed in, not read from the clock, so the limiter can be tested.'}


def bucket_pseudo_sections():
    """The pseudocode's sections, with the ids of the code's (sections(BUCKET)): the Code panel pairs them by id, so
    the code's running function shows as its pseudocode region. Lines and titles are the pseudocode's own."""
    s = BUCKET_PSEUDO
    plan = [('b-init', 'Two numbers per user', 'Function Create-Token-Bucket', 'buckets ←', 'How many tokens, and when that was true.'),
            ('b-refill', 'Refill for the time that passed', 'Function Allow-Request', 'tokens ← min(', 'Worked out when a request comes: nothing runs in between.'),
            ('b-spend', 'Spend one if there is one', 'allowed ← tokens', 'Return allowed', 'The bucket is saved either way, so the refill is not lost.')]
    return [{'id': i, 'title': t, 'from': line_of(s, a), 'to': line_of(s, b, a), 'hint': h} for i, t, a, b, h in plan]


def sections(kind):
    s = {FIXED: FIXED_SOURCE, LOG: LOG_SOURCE, BUCKET: BUCKET_SOURCE, GCRA: GCRA_SOURCE, COUNTER: COUNTER_SOURCE, 'race': BUCKET_SOURCE, 'locked': LOCKED_SOURCE, REDIS: REDIS_SOURCE,
         'lua': LUA_SOURCE}[kind]
    plan = {
        FIXED: [('f-init', 'One counter per user per window', 'class', 'self.counts = {}', 'The key holds the window number, so a new window starts a new counter.'),
                ('f-count', 'Which window, and how full?', 'def allow', 'count = self.counts.get', None),
                ('f-decide', 'Refuse at the limit, else count it', 'if count >=', 'return True', 'Only requests let through are counted.')],
        LOG: [('g-init', 'A queue of times per user', 'class', 'self.logs =', 'Times arrive in order, so the oldest is always at the front.'),
              ('g-drop', 'Forget what is too old', 'def allow', 'log.popleft()', 'The window slides with each request: no timer needed.'),
              ('g-decide', 'Refuse if full, else remember it', 'if len(log) >=', 'return True', None)],
        BUCKET: [('b-init', 'Two numbers per user', 'class', 'self.buckets = {}', 'How many tokens, and when that was true.'),
                 ('b-refill', 'Refill for the time that passed', 'def allow', 'tokens = min(', 'Worked out when a request comes: nothing runs in between.'),
                 ('b-spend', 'Spend one if there is one', 'allowed = tokens >= 1', 'return allowed', 'The bucket is saved either way, so the refill is not lost.')],
        GCRA: [('q-init', 'One due time per user', 'class', 'self.tats = {}', 'The interval and the tolerance are the rate and the burst, as times.'),
               ('q-check', 'How far ahead is the user?', 'def allow', 'return False', 'A due time in the past counts as now.'),
               ('q-move', 'Move the schedule on', 'self.tats[user] =', 'return True', None)],
        COUNTER: [('c-init', 'The fixed window\'s counters', 'class', 'self.counts = {}', None),
                  ('c-estimate', 'Estimate the last window', 'def allow', 'estimate = current', 'All of this window, and the part of the one before that still overlaps.'),
                  ('c-decide', 'Refuse at the limit, else count it', 'if estimate >=', 'return True', None)],
        'race': [('a-init', 'The bucket both threads share', 'class', 'self.buckets = {}', None),
                 ('a-read', 'Read: each thread takes its own copy', 'def allow', 'tokens = min(', 'From here to the write, the copy can go out of date.'),
                 ('a-write', 'Decide on the copy, then write it back', 'allowed = tokens >= 1', 'return allowed', 'The write replaces whatever another thread wrote meanwhile.')],
        'locked': [('k-init', 'The bucket, plus one lock', 'class', 'self.lock = ', None),
                   ('k-allow', 'Read, decide and write under the lock', 'def allow', 'return allowed', 'A second thread waits at the with, then reads what the first one wrote.')],
        'lua': [('r-read', 'Read the bucket', '-- The token bucket', 'local tokens, last', 'Redis runs the whole script as one step.'),
                ('r-spend', 'Refill, spend, save', 'tokens = math.min(', 'return allowed', 'The same token bucket, written in Lua.')],
        REDIS: [('r-load', 'The script, from its own file', 'from pathlib', 'SCRIPT = ', 'Read once, when the module loads.'),
                ('r-init', 'Every server loads the script', 'class RedisTokenBucket', 'self.script = ', None),
                ('r-allow', 'Run it, and fail open', 'def allow', 'return True ', 'If Redis does not answer, let the request through.')],
    }[kind]
    last = lambda a, b: line_of(s, b, a) if b != '"""' else [i + 1 for i, l in enumerate(s.split('\n')) if l == '"""'][0]
    return cover(s, [{'id': i, 'title': t, 'from': line_of(s, a), 'to': last(a, b), **({'hint': h} if h else {})} for i, t, a, b, h in plan])


def annotations():
    rate = lambda *related: {'main': 'sysd.rate-limiting', 'related': list(related)}
    ref = lambda main, *related: {'main': main, **({'related': list(related)} if related else {})}
    ln = line_of
    common = [USER, NOW]
    window = {'name': 'window', 'text': f'How long the limit counts over, in seconds: {WINDOW} here.'}
    limit = {'name': 'limit', 'text': f'The most requests a user may make per window: {LIMIT} here.'}
    tokens = {'name': 'tokens', 'text': 'How many requests the user could make right now. Often a fraction, as it refills.', 'concepts': ref('sysd.token-bucket')}
    allowed = {'name': 'allowed', 'text': 'Is there a whole token to spend?'}
    cap = {'name': 'capacity', 'text': 'The most tokens a bucket holds: the biggest burst.'}
    per = {'name': 'rate', 'text': f'Tokens added per second. {LIMIT} per {WINDOW} seconds is {num(RATE)}.'}
    return {
        FIXED: [*common, window, limit,
                {'name': 'FixedWindow', 'text': 'One counter per window of the clock. $O(1)$, but up to twice the limit can pass around an edge.', 'concepts': rate('sysd.fixed-window-counter'), 'see': {'file': 'rl-log', 'label': 'the exact version'}},
                {'name': 'counts', 'text': '(user, window number) → requests let through. Old windows are never read again, but stay here until deleted: in production, let them expire.', 'concepts': ref('sysd.fixed-window-counter', 'dsa.hash-map')},
                {'line': ln(FIXED_SOURCE, 'key = (user'), 'text': 'Integer division numbers the windows: 0 to 9 → 0, 10 to 19 → 1. This is the hole: at t = 10 everything before it is forgotten.', 'concepts': ref('sysd.fixed-window-counter')},
                {'line': ln(FIXED_SOURCE, 'if count >='), 'text': '`>=`, because this request is not counted yet.'}],
        LOG: [*common, window, limit,
              {'name': 'SlidingLog', 'text': 'Keeps the time of every request let through. Exact; up to `limit` numbers per user.', 'concepts': rate('sysd.sliding-window-log', 'dsa.deque'), 'see': {'file': 'rl-bucket', 'label': 'two numbers per user'}},
              {'name': 'logs', 'text': 'user → their times, oldest first. `defaultdict` starts a new user with an empty deque.'},
              {'name': 'log', 'text': 'This user\'s times: a deque, so the front comes off in $O(1)$.', 'concepts': ref('dsa.deque', 'sysd.sliding-window-log')},
              {'line': ln(LOG_SOURCE, 'while log and'), 'endLine': ln(LOG_SOURCE, 'log.popleft()'), 'text': 'Each time is added once and dropped once, so this is $O(1)$ a request on average.', 'concepts': ref('cs.time-complexity', 'dsa.sliding-window')},
              {'line': ln(LOG_SOURCE, 'log.append(now)'), 'text': 'Only requests let through are remembered: someone who keeps hammering is not locked out forever.'}],
        BUCKET: [*common, tokens, allowed, cap, per,
                 {'name': 'TokenBucket', 'text': 'An allowance that refills. $O(1)$ time and two numbers per user; a burst up to `capacity` is allowed on purpose.', 'concepts': rate('sysd.token-bucket'), 'see': {'file': 'rl-locked', 'label': 'made thread-safe'}},
                 {'name': 'buckets', 'text': 'user → (tokens, when that was true).', 'concepts': ref('dsa.hash-map')},
                 {'name': 'last', 'text': 'When the bucket was last updated.'},
                 {'line': ln(BUCKET_SOURCE, 'tokens = min('), 'text': 'The refill, with no timer: the seconds that passed × the rate, and never above the capacity.', 'concepts': ref('sysd.token-bucket')},
                 {'line': ln(BUCKET_SOURCE, 'self.buckets[user] = '), 'text': 'Saved even when refused, or the tokens gained so far would be counted twice or lost.'}],
        GCRA: [*common, window, limit,
               {'name': 'GCRA', 'text': 'The Generic Cell Rate Algorithm: the token bucket kept as one number, when the next request is due. $O(1)$ time, one number per user.', 'concepts': rate('sysd.gcra', 'sysd.token-bucket'), 'see': {'file': 'rl-bucket', 'label': 'the same limiter, as tokens'}},
               {'name': 'interval', 'text': f'What a request costs: window ÷ limit = {num(INTERVAL)} s. Each request let through moves the due time on by this much.'},
               {'name': 'tolerance', 'text': f'How far ahead of the clock the due time may be: {num(TOLERANCE)} s here, room for {LIMIT} at once. A bucket\'s capacity, as time.', 'concepts': ref('sysd.gcra')},
               {'name': 'tats', 'text': 'user → their theoretical arrival time (TAT): when the next request would be on schedule.', 'concepts': ref('sysd.gcra', 'dsa.hash-map')},
               {'name': 'tat', 'text': 'The due time, never in the past: time spent idle is not saved beyond a full burst.'},
               {'line': ln(GCRA_SOURCE, 'if tat - now >'), 'text': 'How far ahead the user is: their bucket\'s missing tokens, × the interval. Past the tolerance, the bucket is empty.', 'concepts': ref('sysd.gcra', 'sysd.token-bucket')},
               {'line': ln(GCRA_SOURCE, 'self.tats[user] = '), 'text': 'Only a request let through moves the schedule on. A refused one changes nothing: no write at all.'}],
        COUNTER: [*common, window, limit,
                  {'name': 'SlidingCounter', 'text': 'The fixed window\'s counters with a smooth edge. At most two counters per user matter; close to the log, not exact.', 'concepts': rate('sysd.sliding-window-counter'), 'see': {'file': 'rl-log', 'label': 'the exact version'}},
                  {'name': 'counts', 'text': '(user, window number) → requests let through. Only this window and the one before are read; older ones can expire.', 'concepts': ref('sysd.fixed-window-counter')},
                  {'name': 'w', 'text': 'The number of the clock window `now` is in.'},
                  {'name': 'current', 'text': 'Let through in this window so far.'}, {'name': 'previous', 'text': 'Let through in the whole window before.'},
                  {'name': 'overlap', 'text': 'How much of the window before is still within the last `window` seconds: 1 at the start of this one, falling to 0.'},
                  {'name': 'estimate', 'text': 'About how many in the last `window` seconds. It assumes the window before was spread evenly; that guess is the only error.', 'concepts': ref('sysd.sliding-window-counter')}],
        'race': [*common, allowed, cap, per,
                 {'name': 'TokenBucket', 'text': 'The stage 2 code, unchanged: right on one thread, wrong on two.', 'concepts': ref('sysd.race-condition', 'sysd.token-bucket'), 'see': {'file': 'rl-locked', 'label': 'the version that is safe'}},
                 {'name': 'buckets', 'text': 'Shared by every thread. That is what makes this dangerous.', 'concepts': ref('sysd.race-condition')},
                 {'name': 'tokens', 'text': "This thread's own copy, taken at the read. Another thread may change the bucket after that, and this copy will not know."},
                 {'line': ln(BUCKET_SOURCE, 'tokens, last = '), 'endLine': ln(BUCKET_SOURCE, 'self.buckets[user] = '), 'text': 'From the read to the write must be one step. Here a thread can be paused anywhere in between.', 'concepts': ref('cs.critical-section', 'sysd.race-condition')}],
        'locked': [*common, tokens, allowed, cap, per,
                   {'name': 'SafeTokenBucket', 'text': 'The token bucket with one lock around read, decide and write.', 'concepts': ref('cs.mutex', 'sysd.token-bucket', 'sysd.race-condition'), 'see': {'file': 'rl-race', 'label': 'the version that races'}},
                   {'name': 'lock', 'text': 'Held by one thread at a time. With many users, one lock per user (or per shard) keeps them from waiting for each other.', 'concepts': ref('cs.mutex', 'cs.critical-section')},
                   {'line': ln(LOCKED_SOURCE, 'with self.lock'), 'text': 'Takes the lock, and always gives it back, even on an exception.', 'concepts': ref('cs.critical-section', 'cs.mutex')},
                   {'line': ln(LOCKED_SOURCE, 'tokens = min('), 'text': 'With threads, `now` can be a little older than `last`. Real code reads the clock inside the lock, so time never goes backwards.'}],
        'lua': [{'name': 'capacity', 'text': 'The most tokens a bucket holds: the biggest burst. Passed in by the caller (ARGV), so one script serves any limit.'},
                {'name': 'rate', 'text': f'Tokens added per second: {num(RATE)} here.'},
                {'name': 'tokens', 'text': 'How many requests ada could make right now: read from the bucket, refilled, spent, saved.', 'concepts': ref('sysd.token-bucket')},
                {'name': 'allowed', 'text': 'The answer: 1 lets the request through, 0 refuses it.'},
                {'line': ln(LUA_SOURCE, '-- The token bucket'), 'text': 'The whole file runs inside Redis, start to finish with nothing in between: that is what makes it safe for any number of servers.', 'concepts': ref('sysd.server-side-script', 'sysd.atomic-operation', 'sysd.redis')},
                {'line': ln(LUA_SOURCE, "local t = redis.call('TIME')"), 'text': 'Redis\'s clock, not each server\'s: theirs differ by some milliseconds.'},
                {'line': ln(LUA_SOURCE, "redis.call('HSET'"), 'text': 'The write. Nothing has run since the read above, so no one else can have spent this token.', 'concepts': ref('sysd.atomic-operation', 'sysd.race-condition')},
                {'line': ln(LUA_SOURCE, "redis.call('EXPIRE'"), 'text': 'After capacity ÷ rate seconds idle the bucket would be full again, the same as a new one: let Redis delete it.', 'concepts': ref('sysd.redis')}],
        REDIS: [USER, {'name': 'SCRIPT', 'text': 'The token bucket in Lua, read from rate_limiter_redis.lua. Redis runs a script start to finish with nothing in between: that is what makes it safe for any number of servers.',
                       'concepts': ref('sysd.server-side-script', 'sysd.atomic-operation', 'sysd.redis'), 'see': {'file': 'rl-redis-lua', 'label': 'the script'}},
                {'name': 'RedisTokenBucket', 'text': 'The token bucket shared by every server: the state and the decision live in Redis.', 'concepts': ref('sysd.token-bucket', 'sysd.redis', 'sysd.server-side-script'), 'see': {'file': 'rl-locked', 'label': 'the one-server version'}},
                {'line': ln(REDIS_SOURCE, 'return self.script('), 'text': 'One round trip to Redis. The script runs there, on bucket:<user>.', 'concepts': ref('sysd.server-side-script')},
                {'line': ln(REDIS_SOURCE, 'return True '), 'text': 'Fail open, so an outage of the limiter is not an outage of the API. For logins or payments, return False: fail closed.'}],
    }


def structure_fixed():
    cells = [{'id': f't{t}', 'value': t} | ({'tone': 'bad'} if not a else {}) for t, a in zip(TIMES, EXPECTED[FIXED])]
    return {'title': f'The hole in a fixed window (limit {LIMIT} per {WINDOW} s)', 'gap': 'lg',
            'items': [{'kind': 'array', 'id': 'a', 'label': 'request times (red: refused)', 'items': cells},
                      {'kind': 'map', 'id': 'counts', 'label': 'self.counts', 'header': ['window', 'count'], 'dir': 'row', 'entries': [{'key': 0, 'value': 3}, {'key': 1, 'value': 3}]}],
            'ranges': [{'id': 'w0', 'from': 'a.t7', 'to': 'a.t9', 'label': 'window 0: 3, fine', 'side': 'top'}, {'id': 'w1', 'from': 'a.t10', 'to': 'a.t12', 'label': 'window 1: 3, fine', 'side': 'top'},
                       {'id': 'burst', 'from': 'a.t7', 'to': 'a.t12', 'label': '6 in six seconds: twice the limit', 'side': 'bottom', 'tone': 'bad'}],
            'caption': 'Each window keeps its limit, yet six get through in six seconds across the edge at t = 10.'}


def structure_log():
    return {'title': 'A request at t = 17', 'gap': 'lg',
            'items': [{'kind': 'deque', 'id': 'log', 'label': "ada's log, oldest first", 'items': [{'id': 't7', 'value': 7, 'tone': 'bad'}, {'id': 't8', 'value': 8}, {'id': 't9', 'value': 9}, {'id': 't17', 'value': 17, 'tone': 'good'}]}],
            'pointers': [{'id': 'old', 'to': 'log.t7', 'label': '7 ≤ 17 − 10: popleft', 'side': 'bottom', 'tone': 'bad'}, {'id': 'new', 'to': 'log.t17', 'label': '2 left < 3: append', 'side': 'top', 'tone': 'good'}],
            'caption': 'Old times leave at the front, new ones join at the back. What is left is exactly the last ten seconds.'}


def structure_bucket():
    return {'title': 'One bucket, at t = 8', 'gap': 'md', 'align': 'center',
            'items': [{'kind': 'map', 'id': 'was', 'label': 'saved at t = 7', 'header': False, 'dir': 'row', 'entries': [{'key': 'tokens', 'value': 2}, {'key': 'last', 'value': 7}]},
                      {'kind': 'box', 'id': 'refill', 'title': 'refill', 'text': '2 + 1 s × 0.3 = 2.3', 'tone': 'accent'},
                      {'kind': 'box', 'id': 'spend', 'title': '2.3 ≥ 1: spend one', 'text': 'allowed', 'tone': 'good'},
                      {'kind': 'map', 'id': 'is', 'label': 'saved at t = 8', 'header': False, 'dir': 'row', 'entries': [{'key': 'tokens', 'value': 1.3}, {'key': 'last', 'value': 8}]}],
            'links': [{'from': 'was', 'to': 'refill'}, {'from': 'refill', 'to': 'spend'}, {'from': 'spend', 'to': 'is'}],
            'caption': 'Two numbers per user. The refill is worked out from the time that passed, never by a timer.'}


def structure_gcra():
    return {'title': 'One number, at t = 11', 'gap': 'md', 'align': 'center',
            'items': [{'kind': 'map', 'id': 'was', 'label': 'saved after t = 9', 'header': False, 'dir': 'row', 'entries': [{'key': 'TAT', 'value': 17}]},
                      {'kind': 'box', 'id': 'check', 'title': '17 − 11 = 6 s ahead', 'text': '6 ≤ 6.67: allowed', 'tone': 'good'},
                      {'kind': 'box', 'id': 'move', 'title': 'move it on', 'text': '17 + 3.33 = 20.33', 'tone': 'accent'},
                      {'kind': 'map', 'id': 'is', 'label': 'saved after t = 11', 'header': False, 'dir': 'row', 'entries': [{'key': 'TAT', 'value': 20.33}]}],
            'links': [{'from': 'was', 'to': 'check'}, {'from': 'check', 'to': 'move'}, {'from': 'move', 'to': 'is'}],
            'caption': 'At t = 10 she was 7 s ahead, past the 6.67 allowed: refused, and nothing saved. A second later she is 6 s ahead.'}


def structure_counter():
    return {'title': 'A request at t = 12: what is in the last 10 s?', 'gap': 'lg', 'given': ['s'],
            'items': [{'kind': 'array', 'id': 's', 'label': 'seconds, two at a time', 'items': [{'id': f's{k}', 'value': f'{k}–{k + 2}'} | ({'tone': 'warn'} if 2 <= k < 10 else {'tone': 'accent'} if k == 10 else {}) for k in range(0, 20, 2)]},
                      {'kind': 'box', 'id': 'e', 'title': 'estimate = 1 + 3 × 0.8 = 3.4', 'text': '3.4 ≥ 3: refused', 'tone': 'bad'}],
            'ranges': [{'id': 'w0', 'from': 's.s0', 'to': 's.s8', 'label': 'window 0: 3 let through', 'side': 'top'}, {'id': 'w1', 'from': 's.s10', 'to': 's.s18', 'label': 'window 1: 1 so far', 'side': 'top'},
                       {'id': 'last', 'from': 's.s2', 'to': 's.s10', 'label': 'last 10 s: 80% of window 0, and window 1', 'side': 'bottom', 'tone': 'accent'}],
            'caption': 'Count window 1 in full, and window 0 by the share still inside. It assumes window 0 was spread evenly.'}


def structure_race():
    """The interleaving, read down: both threads read before either writes."""
    return {'title': 'Read, read, write, write', 'gap': 'md',
            'items': [{'kind': 'table', 'id': 't', 'label': "ada's bucket starts with 1 token", 'columns': ['T1', 'T2', 'bucket'],
                       'rows': [{'id': 'r1', 'cells': ['reads 1', '', '1']}, {'id': 'r2', 'cells': ['(paused)', 'reads 1', '1'], 'tone': 'warn'}, {'id': 'w2', 'cells': ['', 'writes 0, True', '0']},
                                {'id': 'w1', 'cells': ['writes 0, True', '', '0'], 'tone': 'bad'}]}],
            'caption': 'T1 decides on a 1 that is already spent. One token, two requests let through.'}


def structure_locked():
    return {'title': 'Two threads, one token', 'layout': 'row', 'gap': 'lg', 'align': 'center',
            'items': [{'kind': 'group', 'id': 'ts', 'layout': 'column', 'items': [{'kind': 'box', 'id': 't1', 'title': 'T1', 'text': 'has the lock', 'tone': 'good'}, {'kind': 'box', 'id': 't2', 'title': 'T2', 'text': 'waits', 'tone': 'warn'}]},
                      {'kind': 'group', 'id': 'cs', 'frame': True, 'title': 'with self.lock', 'layout': 'column', 'items': [{'kind': 'box', 'id': 'rd', 'title': 'read: 1 token'}, {'kind': 'box', 'id': 'dc', 'title': 'decide: yes'}, {'kind': 'box', 'id': 'wr', 'title': 'write: 0 tokens'}]}],
            'links': [{'from': 't1', 'to': 'rd', 'tone': 'good'}, {'from': 'rd', 'to': 'dc'}, {'from': 'dc', 'to': 'wr'}, {'from': 't2', 'to': 'rd', 'line': 'dashed', 'tone': 'warn'}],
            'caption': 'T2 gets in only after the write, so it reads 0 and is refused. Without the lock it could read 1 as well.'}


def structure_redis():
    return {'title': 'Many servers, one bucket', 'layout': 'row', 'gap': 'lg', 'align': 'center',
            'items': [{'kind': 'group', 'id': 'srv', 'layout': 'column', 'items': [{'kind': 'box', 'id': 'a', 'title': 'server A'}, {'kind': 'box', 'id': 'b', 'title': 'server B'}]},
                      {'kind': 'group', 'id': 'r', 'frame': True, 'title': 'Redis: one script at a time', 'layout': 'column', 'items': [
                          {'kind': 'box', 'id': 'script', 'title': 'script', 'text': 'read · refill · spend · save', 'tone': 'accent'},
                          {'kind': 'map', 'id': 'bucket', 'label': 'bucket:ada', 'header': False, 'entries': [{'key': 'tokens', 'value': 0}, {'key': 'last', 'value': 't'}]}]}],
            'links': [{'from': 'a', 'to': 'script', 'label': '1: allowed', 'tone': 'good'}, {'from': 'b', 'to': 'script', 'label': '0: refused', 'tone': 'bad'}, {'from': 'script', 'to': 'bucket', 'arrow': 'both'}],
            'caption': 'The servers keep nothing. Redis holds the bucket and decides, one script at a time, so no two spend the same token.'}


def structure_lua():
    """The run inside Redis, read down: the race's reads and writes, but one script at a time."""
    return {'title': 'Inside Redis: one script at a time', 'gap': 'md',
            'items': [{'kind': 'table', 'id': 't', 'label': "ada's bucket starts with 1 token", 'columns': ["A's script", "B's script", 'bucket:ada'],
                       'rows': [{'id': 'ra', 'cells': ['reads 1', 'waits', '1'], 'tone': 'accent'}, {'id': 'wa', 'cells': ['takes it, saves 0', 'waits', '0']},
                                {'id': 'oa', 'cells': ['answers 1: allowed', '', '0'], 'tone': 'good'},
                                {'id': 'rb', 'cells': ['', 'reads 0', '0']}, {'id': 'ob', 'cells': ['', 'answers 0: refused', '0'], 'tone': 'warn'}]}],
            'caption': "The same reads and writes as the race, but B's read cannot come between A's read and its write. One token, one request."}


RECIPES = {
    FIXED: ('Fixed window', [{'title': 'Which window?', 'text': 'key = (user, now // window)'}, {'title': 'Full?', 'text': 'counts[key] ≥ limit → refuse', 'tone': 'accent'}, {'title': 'Count it', 'text': 'counts[key] += 1 → allow', 'tone': 'good'}], 'O(1), but up to 2 × limit can pass around an edge.'),
    LOG: ('Sliding window log', [{'title': 'Drop the old', 'text': 'while front ≤ now − window: popleft'}, {'title': 'Full?', 'text': 'len(log) ≥ limit → refuse', 'tone': 'accent'}, {'title': 'Remember it', 'text': 'append(now) → allow', 'tone': 'good'}], 'Exact. Up to limit numbers per user.'),
    BUCKET: ('Token bucket', [{'title': 'Refill', 'text': 'tokens = min(capacity, tokens + elapsed × rate)'}, {'title': 'A whole token?', 'text': 'tokens ≥ 1 → spend one, allow', 'tone': 'accent'}, {'title': 'Save', 'text': 'bucket = (tokens, now)', 'tone': 'good'}], 'Two numbers per user. capacity sets the burst, rate the long run.'),
    GCRA: ('GCRA', [{'title': 'Due when?', 'text': 'tat = max(saved, now)'}, {'title': 'Too far ahead?', 'text': 'tat − now > tolerance → refuse', 'tone': 'accent'}, {'title': 'Move on', 'text': 'saved = tat + interval → allow', 'tone': 'good'}], 'One number per user; the token bucket\'s answers.'),
    COUNTER: ('Sliding window counter', [{'title': 'Two counters', 'text': 'this window, and the one before'}, {'title': 'Estimate', 'text': 'current + previous × overlap', 'tone': 'accent'}, {'title': 'Decide', 'text': 'under the limit → count it, allow', 'tone': 'good'}], 'Two numbers per user, close to exact.'),
    'race': ('How the race happens', [{'title': 'Both read', 'text': 'T1: 1 token · T2: 1 token', 'tone': 'accent'}, {'title': 'Both decide', 'text': '1 ≥ 1: yes, and yes'}, {'title': 'Both write', 'text': '0, then 0 again: one update lost', 'tone': 'bad'}], 'Any read, decide, write that can be interrupted has this bug.'),
    'locked': ('Thread-safe limiter', [{'title': 'Take the lock', 'text': 'with self.lock:'}, {'title': 'Read, decide, write', 'text': 'the token bucket, unchanged', 'tone': 'accent'}, {'title': 'Let it go', 'text': 'then return the answer', 'tone': 'good'}], 'Many users: a lock per user or per shard.'),
    'lua': ('The script inside Redis', [{'title': 'Read', 'text': 'HMGET bucket: tokens, last'}, {'title': 'Refill', 'text': 'tokens = min(capacity, tokens + elapsed × rate)'},
                                        {'title': 'Spend', 'text': 'tokens ≥ 1 → take one, answer 1', 'tone': 'accent'}, {'title': 'Save', 'text': 'HSET, and EXPIRE when idle', 'tone': 'good'}],
            'Redis runs it whole: no other script comes in between.'),
    REDIS: ('Distributed limiter', [{'title': 'State in Redis', 'text': 'bucket:<user> → tokens, last'}, {'title': 'One atomic script', 'text': 'read · refill · spend · save', 'tone': 'accent'}, {'title': 'Redis down?', 'text': 'short timeout, then fail open', 'tone': 'good'}], 'The store decides, so any number of servers agree.'),
}


def threaded_runs():
    out = subprocess.run(
        ['node', '--experimental-strip-types', '--no-warnings', '--import', './scripts/register-test-resolver.mjs',
         'scripts/lesson_builders/interview-questions-2026/rate_limiter_threads.ts', json.dumps({'bucket': BUCKET_SOURCE, 'locked': LOCKED_SOURCE})],
        cwd=ROOT, check=True, capture_output=True, text=True).stdout
    return json.loads(out)


def race_columns(rows):
    """What race_elements draws: each thread's own copy of the tokens, and which of them touches the bucket now."""
    for r in rows:
        copies = []
        for t in ('T1', 'T2'):
            v = r['threads'][t].get('vars') or {}
            copies.append(f"{t}: {'True, let in' if r['threads'][t]['state'] == 'done' else 'sees ' + num(v['tokens']) if 'tokens' in v else '—'}")
        now = r.get('event') or []
        now = now if isinstance(now, list) else [now]
        touch = {(e.get('thread'), e['kind']) for e in now if e['kind'] in ('read', 'write')}
        r['rc_text'] = [copies[0], f"bucket: {r['bucket']}", copies[1]]
        r['rc_read'] = [1 if (t, 'read') in touch else 0 for t in ('T1', 'T2')]
        r['rc_write'] = [1 if (t, 'write') in touch else 0 for t in ('T1', 'T2')]


def race_elements(table, last):
    c = lambda name: col(table, name)
    return [{'id': 'rl-race', 'type': 'graph', 'label': '', 'lengthExpr': '3', 'itemType': 'string', 'valueExpr': f"arrayAt({c('rc_text')}, idx)", 'positionExpr': ['(idx - 1) * 3.6', '-0.9', '0'],
             'nodeShape': 'rect', 'nodeWidth': 2.2, 'nodeHeight': 0.75, 'nodeCornerRadius': 0.2, 'valueLabel': 'inside', 'showIndices': False, 'axisLabels': 'plane',
             'colorExpr': f"idx == 1 ? '#2b3a4d' : threadColor(idx == 0 ? 'T1' : 'T2')",
             'connectTo': [
                 {'indexExpr': f"idx == 1 ? (arrayAt({c('rc_read')}, 0) == 1 ? 0 : (arrayAt({c('rc_read')}, 1) == 1 ? 2 : -1)) : -1", 'arrow': True, 'pinned': True, 'color': TEAL, 'labelExpr': "'read'"},
                 {'indexExpr': f"idx == 0 ? (arrayAt({c('rc_write')}, 0) == 1 ? 1 : -1) : (idx == 2 ? (arrayAt({c('rc_write')}, 1) == 1 ? 1 : -1) : -1)", 'arrow': True, 'pinned': True, 'color': PINK, 'labelExpr': "'write'"}]},
            {**note('rl-race-end', 'One token, two requests let through', [0, -2.1, 0], RED, 14), 'visibleExpr': f'frame >= {last}'}]


COMPARE = [('fixed window', FIXED), ('sliding log', LOG), ('token bucket', BUCKET), ('GCRA', GCRA), ('sliding counter', COUNTER)]
COMPARE_NOTE = {FIXED: '1 counter; leaks at the edge', LOG: 'exact; a time per request', BUCKET: '2 numbers; allows bursts', GCRA: '1 number; the bucket\'s answers',
                COUNTER: '2 counters; close to exact'}


def compare_elements():
    """Every limiter's answers to the same stream, a row each. Gold: where it differs from the exact log."""
    base = {'type': 'graph', 'nodeShape': 'rect', 'nodeWidth': 1.15, 'nodeHeight': 0.5, 'nodeCornerRadius': 0.15, 'valueLabel': 'inside', 'showIndices': False, 'axisLabels': 'plane', 'label': ''}
    n = len(TIMES)
    out = [{**base, 'id': 'rl-cmp-times', 'lengthExpr': str(n), 'valueExpr': "concat('t = ', dataTable('rl_input', idx, 't'))", 'positionExpr': ['-1.6 + idx * 1.3', '3.9', '0'], 'colorExpr': f"'{GREY}'"},
           {**base, 'id': 'rl-cmp', 'lengthExpr': str(n * len(COMPARE)), 'itemType': 'string', 'valueExpr': "dataTable('rl_compare', idx, 'text')",
            'positionExpr': [f'-1.6 + mod(idx, {n}) * 1.3', f'2.8 - floor(idx / {n}) * 1.3', '0'], 'colorExpr': "dataTable('rl_compare', idx, 'color')"}]
    for k, (name, table) in enumerate(COMPARE):
        out += [note(f'rl-cmp-{k}', name, [-4.0, 2.8 - 1.3 * k, 0], TEXT, 13), note(f'rl-cmp-why-{k}', COMPARE_NOTE[table], [2.3, 2.2 - 1.3 * k, 0], SOFT, 11)]
    return [*out, note('rl-cmp-key', 'gold: not what the exact log says', [2.3, 2.2 - 1.3 * len(COMPARE), 0], GOLD, 12)]


def bucket_proofs():
    """The token bucket's two facts, proved: the one-line refill is exact (no timer), and what it lets through in any
    stretch of time is at most a burst plus the refill, C + rT."""
    C, r, T = LIMIT, num(RATE), WINDOW
    most = LIMIT + RATE * WINDOW
    return [
        {'id': 'bucket-lazy-refill', 'title': 'Why no timer is needed', 'technique': 'induction', 'domain': 'algorithms',
         'techniqueHint': 'A timer would add tokens in many small ticks; induction on the ticks shows one update at the request gives the same number.',
         'goal': r'Refilling once, at the request, for all the time since $t_0$ gives the tokens a timer ticking in between would: $\min(C, \tau_0 + \Delta t\, r)$',
         'prompt': 'Prove that the lazy refill on line 7 of the token bucket equals a timer that refills continuously, capped at the capacity. Have the learner check the key lemma with numbers first (capacity 3: tokens 2.8, add 0.5 then 0.5, versus 1.0 at once), and only then read the two cases.',
         'steps': [
             {'id': 'timer', 'type': 'definition', 'label': 'What a timer would do',
              'math': r'\tau_k = \min(C, \tau_{k-1} + \delta_k r)',
              'justification': r'Tick $k$ adds $\delta_k$ seconds of refill, capped at the capacity $C$; the ticks add up to the time since the last request, $\delta_1 + \cdots + \delta_n = \Delta t$. Between two requests nothing is spent',
              'explanation': f'Here $C = {C}$ tokens and $r = {r}$ tokens a second. The code instead does one update when the request comes: `tokens = min(self.capacity, tokens + (now - last) * self.rate)`.'},
             {'id': 'lemma', 'type': 'lemma', 'label': 'Two capped refills are one',
              'math': r'\min(C, \min(C, a) + b) = \min(C, a + b)',
              'justification': r'For any $b \ge 0$. If $a \le C$, the inner cap does nothing and both sides read $\min(C, a + b)$. If $a > C$, both sides are $C$: the left is $\min(C, C + b)$, the right has $a + b > C$',
              'explanation': 'The cap can be applied once, at the end, instead of after every tick: adding more never brings a full bucket below full.',
              'prompt': 'Have the learner try both cases with numbers before reading them: a = 2.8 and a = 3.4, with C = 3 and b = 0.5.'},
             {'id': 'induct', 'type': 'step', 'label': 'Merge the ticks one at a time',
              'math': r'\min(C, \min(C, \tau_0 + \delta_1 r) + \delta_2 r) = \min(C, \tau_0 + (\delta_1 + \delta_2) r)',
              'justification': r'The lemma, with $a = \tau_0 + \delta_1 r$ and $b = \delta_2 r$. Repeating it merges every tick into one',
              'explanation': 'After $k$ ticks the bucket holds $\\min(C, \\tau_0 + (\\delta_1 + \\cdots + \\delta_k) r)$, whatever the ticks were: that is the induction.'},
             {'id': 'exact', 'type': 'conclusion', 'label': 'One update is exact',
              'math': r'\tau = \min(C, \tau_0 + r \Delta t)',
              'justification': 'The same number of tokens as any timer, with no timer and no work while the user is idle',
              'explanation': 'This is why the bucket keeps two numbers per user, the tokens and when they were counted, and touches them only when that user asks.'},
         ]},
        {'id': 'bucket-burst-bound', 'title': f'At most C + rT in any T seconds', 'technique': 'invariant', 'domain': 'algorithms',
         'techniqueHint': 'Count tokens in and out over the stretch: the bucket never goes below zero and never starts above full.',
         'goal': rf'In any $T$ seconds the bucket lets through at most $C + rT$ requests: here ${C} + {r} \times {T} = {num(most)}$ in any {T} seconds',
         'prompt': f'Prove the token bucket\'s guarantee: over any stretch of T seconds at most C + rT requests get through. Then connect it to the step: the rule was {LIMIT} in any {WINDOW} seconds, the bucket allows up to {num(most)}, which is the burst it allows on purpose. Ask the learner to build the worst case (start full, spend all, then one each 1/r seconds).',
         'steps': [
             {'id': 'balance', 'type': 'definition', 'label': 'Tokens in, tokens out',
              'math': r'\tau_{\text{end}} = \tau_{\text{start}} + R - A',
              'justification': r'Over the stretch: $R$ tokens refilled, $A$ requests let through, one token each',
              'explanation': 'Only two things change the bucket: the refill adds, a request let through takes one away.'},
             {'id': 'bounds', 'type': 'step', 'label': 'What each term can be',
              'math': r'R \le r T',
              'justification': r'The refill is at most the rate times the time (less when the cap stops it). And $\tau_{\text{start}} \le C$: the bucket is never above full; $\tau_{\text{end}} \ge 0$: a token is spent only when there is a whole one',
              'explanation': '`allowed = tokens >= 1` is what keeps the tokens from going negative: the invariant $\\tau \\ge 0$ holds after every request.'},
             {'id': 'bound', 'type': 'conclusion', 'label': 'The bound',
              'math': r'A = \tau_{\text{start}} + R - \tau_{\text{end}} \le C + r T',
              'justification': 'Rearrange the balance and use the three bounds',
              'explanation': f'With $C = {C}$, $r = {r}$ and $T = {T}$: at most ${num(most)}$ in any {T} seconds, twice the rule\'s {LIMIT}. Over a long time $A / T \\le r + C / T$, which tends to $r$: the burst is a one-off.'},
             {'id': 'tight', 'type': 'step', 'label': 'It can be reached',
              'math': rf'A = C + r T = {num(most)}',
              'justification': r'Requests at $t = 0, 0, 0, \tfrac{10}{3}, \tfrac{20}{3}, 10$: start full and spend all three at once, then one each time a whole token has dripped in ($1 / r$ seconds). All six get through in $[0, 10]$',
              'explanation': 'So the bound is not loose: a token bucket really does allow a burst of $C$ on top of the rate. When the rule must hold exactly, use the sliding log or the sliding counter instead.'},
         ]},
    ]


def steps(card_ids, keep):
    """The scene's steps: (codeFiles, data, steps). keep: elements every step shows."""
    runs = {FIXED: fixed_trace(), LOG: log_trace(), BUCKET: bucket_trace(), GCRA: gcra_trace(), COUNTER: counter_trace(), REDIS: redis_trace()}
    threads = threaded_runs()
    race_rows = threads['race']['rows']
    race_columns(race_rows)
    notes = annotations()
    clear = [{'id': '*'}, {'type': 'slider'}]
    play = lambda table, file, elements: {
        'descriptionExpr': col(table, 'message'), 'remove': clear, 'codeRef': {'file': file, 'lineExpr': col(table, 'line')}, 'add': [*keep, *elements],
        'sliders': [{'id': 'frame', 'label': 'Execution state', 'min': 0, 'max': len(runs[table]) - 1, 'step': 1, 'default': 0, 'reset': True}]}
    where = lambda table, step, name, file=None: [{'line': f['line'], 'scene': SCENE, 'step': step, 'snapshot': k, 'label': f"{name} · {f['message']}"}
                                                  for k, f in enumerate(runs[table]) if file is None or f['file'] == file]

    def file(id, path, source, kind, structure, locations):
        title, boxes, caption = RECIPES[kind]
        return {'id': id, 'path': f'interview/{path}.py', 'language': 'python', 'source': source, 'sections': sections(kind), 'annotations': hoverable(source, notes[kind]),
                'structure': structure, 'recipe': recipe(title, boxes, caption), 'locations': locations}
    files = [
        file('rl-fixed', 'rate_limiter_fixed', FIXED_SOURCE, FIXED, structure_fixed(), where(FIXED, 'fixed-window', 'Fixed window')),
        file('rl-log', 'rate_limiter_log', LOG_SOURCE, LOG, structure_log(), where(LOG, 'sliding-log', 'Log')),
        file('rl-bucket', 'rate_limiter_bucket', BUCKET_SOURCE, BUCKET, structure_bucket(), where(BUCKET, 'token-bucket', 'Bucket')),
        {'id': 'rl-bucket-pseudo', 'path': 'interview/rate_limiter_bucket.pseudo', 'language': 'pseudocode', 'source': BUCKET_PSEUDO, 'sections': bucket_pseudo_sections()},
        file('rl-gcra', 'rate_limiter_gcra', GCRA_SOURCE, GCRA, structure_gcra(), where(GCRA, 'gcra', 'GCRA')),
        file('rl-counter', 'rate_limiter_counter', COUNTER_SOURCE, COUNTER, structure_counter(), where(COUNTER, 'sliding-counter', 'Counter')),
        file('rl-race', 'rate_limiter_race', BUCKET_SOURCE, 'race', structure_race(), [{'line': r['line'], 'scene': SCENE, 'step': 'race', 'snapshot': k, 'label': f"Two threads, no lock · {r['message']}"} for k, r in enumerate(threads['race']['rows'])]),
        file('rl-locked', 'rate_limiter_locked', LOCKED_SOURCE, 'locked', structure_locked(), [{'line': r['line'], 'scene': SCENE, 'step': 'concurrency', 'snapshot': k, 'label': f"One lock · {r['message']}"} for k, r in enumerate(threads['locked']['rows'])]),
        file('rl-redis', 'rate_limiter_redis', REDIS_SOURCE, REDIS, structure_redis(), where(REDIS, 'distributed', 'Redis', 'rl-redis')),
        {'id': 'rl-redis-lua', 'path': 'interview/rate_limiter_redis.lua', 'language': 'lua', 'source': LUA_SOURCE, 'sections': sections('lua'),
         'annotations': hoverable(LUA_SOURCE, notes['lua']), 'structure': structure_lua(), 'recipe': recipe(*RECIPES['lua']),
         'locations': where(REDIS, 'distributed', 'Redis script', 'rl-redis-lua')},
    ]
    data = {**runs, threads['race']['table']: threads['race']['rows'], threads['locked']['table']: threads['locked']['rows'],
            'rl_input': [{'t': t, 'should': '✓' if a else '429'} for t, a in zip(TIMES, EXPECTED[LOG])], 'rl_nodes': [{'name': n, 'x': x, 'y': y} for n, x, y in REDIS_NODES],
            'rl_compare': [{'text': '✓' if a else '429', 'color': '#8a6a12' if a != b else '#2c5a4c' if a else '#7a3550'} for _, table in COMPARE for a, b in zip(EXPECTED[table], EXPECTED[LOG])]}
    stills = lambda prefix, items, x=1.8, y=2.4, gap=0.85: [note(f'{prefix}-{k}', t, [x, y - gap * k, 0], c, s) for k, (t, c, s) in enumerate(items)]
    end = len(runs[LOG]) - 1
    stream = at_frame([e for e in stream_rows(LOG) if e['id'] in ('ops', 'rl-ops-label')], 0)
    asked_now = [{**e, 'colorExpr': f"'{GREY}'"} if e['id'] == 'ops' else e for e in stream]
    expected = at_frame([e for e in stream_rows(LOG) if e['id'] in ('answers', 'rl-answers-label')], end)
    thread_cam = {'position': [0, 0, 9], 'target': [0, 0, 0]}
    thread_step = lambda run: {'descriptionExpr': run['step']['descriptionExpr'], 'remove': clear, 'sliders': run['step']['sliders'], 'codeRef': run['step']['codeRef'], 'camera': thread_cam}
    return files, data, [
        {'id': 'problem', 'title': 'The problem',
         'description': f'Write allow(user, now): at most {LIMIT} requests per user in any {WINDOW} seconds. Return True to let a request through, False to refuse it (the API answers 429). Seven requests from ada; under each, the answer.',
         'prompt': f'Teach the rate limiter problem from this stream. Have the learner clarify first (per user? exact or close enough? one server?), then predict each answer, especially t = 10 and t = 17. Do not name an algorithm yet.',
         'remove': clear, 'add': [*keep, *asked_now, *expected, *stills('rl-p', [
             (f'At most {LIMIT} in any {WINDOW} seconds, per user', TEXT, 15), ('t = 10: 7, 8 and 9 are still recent, so no', TEXT, 13),
             ('t = 17: 7 is ten seconds old, so yes', TEXT, 13), ('What must you remember about each user?', GOLD, 15)])]},
        {'id': 'fixed-window', 'title': 'First idea: a fixed window',
         'description': f'Cut time into {WINDOW}-second windows, 0 to {WINDOW} and {WINDOW} to {2 * WINDOW}, and count the requests in each. Red in the third row: the limiter got it wrong.',
         'prompt': f'The learner is watching the fixed window. Before t = 10, ask what the counter will say. At t = 12, ask how many got through in the last {WINDOW} seconds, and why the counter does not know. Name the weakness: up to twice the limit around an edge.',
         **play(FIXED, 'rl-fixed', fixed_elements())},
        {'id': 'sliding-log', 'title': 'Stage 1: sliding window log',
         'description': f'Remember when each request came, and count the ones in the last {WINDOW} seconds.',
         'prompt': 'Step through. At each request ask which times are too old to count. At t = 17, ask why exactly one drops out. At the end, ask what this costs with a limit of 10,000 an hour and a million users.',
         **play(LOG, 'rl-log', log_elements())},
        {'id': 'token-bucket-problem', 'title': 'Stage 2: less memory, and bursts',
         'description': 'Netflix\'s next question. The log keeps a time for every request: at 10,000 an hour, 10,000 numbers per user. Use a fixed amount of memory per user. Short bursts are welcome, as long as the long-run rate holds.',
         'prompt': 'State the new requirement before solving it: constant memory per user, bursts allowed, the long-run rate held. Ask what could be stored instead of history. Do not name the token bucket yet.',
         'remove': clear, 'add': [*keep, *asked_now, *stills('rl-tq', [
             ('10,000 requests an hour × 1 million users', TEXT, 14), ('= up to 10 billion stored times', RED, 14), ('Now: a few numbers per user, however high the limit', TEXT, 14),
             (f'A burst of {LIMIT} is fine; {LIMIT} per {WINDOW} s in the long run', TEXT, 14), ('What would you store instead of the past?', GOLD, 15)])]},
        {'id': 'token-bucket', 'title': 'Solution: token bucket',
         'description': f'Keep an allowance: up to {LIMIT} tokens, refilled at {num(RATE)} a second. A request spends one.',
         'prompt': 'Step through. Before each refill, have the learner work out the tokens. Ask why t = 11 gets in here but not with the log (the bucket refilled while requests came). Ask which number sets the burst (capacity) and which the long-run rate (rate), and why no timer is needed.',
         'proof': bucket_proofs(),
         **play(BUCKET, 'rl-bucket', bucket_elements())},
        {'id': 'gcra', 'title': 'Variation: GCRA, one number',
         'description': f'The same limiter with one number per user: when her next request is due (the TAT). Each request moves it on {num(INTERVAL)} s; a request is refused when the TAT is more than {num(TOLERANCE)} s ahead of now.',
         'prompt': f'Step through. Before each check, have the learner work out how far ahead the TAT is. Ask why it gives exactly the token bucket\'s answers (a TAT k intervals ahead is a bucket {LIMIT} − k full), why a refused request writes nothing, and why one number makes the Redis version simpler (one GET and one SET, or a single SET with a condition).',
         **play(GCRA, 'rl-gcra', gcra_elements())},
        {'id': 'sliding-counter-problem', 'title': 'Stage 3: small, and close to exact',
         'description': f'Netflix\'s last stage. The token bucket is small, but it let t = 11 through, which the rule "{LIMIT} in any {WINDOW} seconds" forbids. Keep to that rule as closely as you can, still with a fixed amount of memory per user.',
         'prompt': 'State the stage before solving it: hold to the rolling-window rule as closely as possible with constant memory. Remind the learner of the fixed window: one counter, but it forgets everything at the edge. Ask what could be kept so the edge is not a cliff. Do not give the formula yet.',
         'remove': clear, 'add': [*keep, *asked_now, *stills('rl-cq', [
             ('log: exact, but a number per request', TEXT, 14), ('fixed window: one number, but forgets all at the edge', TEXT, 14),
             ('token bucket: two numbers, but a different rule', TEXT, 14), ('Can a few counters get close to the log?', GOLD, 15)])]},
        {'id': 'sliding-counter', 'title': 'Solution: sliding window counter',
         'description': 'Two fixed-window counters. Count the previous one by how much of it still overlaps the last window.',
         'prompt': 'Step through. From t = 11, have the learner work out the overlap and the estimate first. Ask why t = 11 gets in although the log refused it (ada\'s three came late in window 0; the estimate spreads them evenly), and when the estimate would err the other way.',
         **play(COUNTER, 'rl-counter', counter_elements())},
        {'id': 'compare', 'title': 'Which one to pick',
         'description': 'The same seven requests through all five. Gold: an answer the exact log would not give. Default to the token bucket or GCRA (small, bursts on purpose; GCRA in one number); sliding counter when the rolling limit matters; log when it must be exact and the limit is low.',
         'prompt': 'Compare the four rows. Ask the learner to explain each gold answer, then to choose a limiter for: a public API, a login form (5 tries an hour, exact), and a huge API with a strict rolling limit.',
         'remove': clear, 'add': [*keep, *compare_elements()]},
        {'id': 'concurrency-problem', 'title': 'Follow-up: thread safety',
         'description': 'A server handles requests on many threads, all calling allow on one token bucket. Here ada has one token left, and two of her requests arrive together, on T1 and T2. Exactly one may get through.',
         'prompt': 'State the follow-up before solving it: one token, two threads calling allow at once. Ask the learner which results are right (exactly one True), then to look for an order of lines in allow that lets both through. Do not mention the lock yet.',
         'remove': clear, 'add': [*keep, *stills('rl-ts', [
             ("ada's bucket: 1 token", TEXT, 16), ("T1: allow('ada', 20)", TEAL, 15), ("T2: allow('ada', 20)", PINK, 15), ('at the same time, on the same bucket', TEXT, 13), ('Can both get through?', GOLD, 15)], y=3.2, gap=1.1)]},
        {'id': 'race', 'title': 'What goes wrong: a race',
         'description': 'The stage 2 code, unchanged, on two threads. T1 is paused right after it reads the bucket.',
         'prompt': 'The learner is watching two threads run the token bucket with no lock. When T1 is switched out, ask what it believes the bucket holds. When T2 finishes, ask what T1 will do next. Name it: a race condition, read then write with a gap between.',
         **thread_step(threads['race']), 'add': [*keep, *threads['race']['step']['add'], *race_elements(threads['race']['table'], len(race_rows) - 1)]},
        {'id': 'concurrency', 'title': 'Solution: one lock',
         'description': 'One lock makes read, decide and write a single step.',
         'prompt': 'Step through. When T2 reaches the lock, ask why it must wait, and what it will read when it gets in. Then discuss scale: one lock for all users makes strangers wait for each other, so use a lock per user or shard. Ask what the lock cannot do (help a second server).',
         **thread_step(threads['locked']), 'add': [*keep, *threads['locked']['step']['add']]},
        {'id': 'distributed-problem', 'title': 'Follow-up: many servers',
         'description': 'Google\'s and Amazon\'s version. The API runs on many servers, and each request may reach any of them. The limit must hold across all of them, and a lock works inside one process only. Where does the bucket live, and what if that place is down?',
         'prompt': 'State the follow-up before solving it: several servers, one limit per user. Ask what happens if each server keeps its own bucket (the limit times the number of servers), and why a lock in one process does not help. Do not give the script yet.',
         'remove': clear, 'add': [*keep, *at_frame([{**redis_elements(True)[0], 'lengthExpr': '3', 'connectTo': [
             {'indexExpr': 'idx == 0 ? 1 : -1', 'arrow': True, 'pinned': True, 'color': '#7f93aa'}, {'indexExpr': 'idx == 0 ? 2 : -1', 'arrow': True, 'pinned': True, 'color': '#7f93aa'}]}], 0),
             *stills('rl-dq', [('a bucket on each server:', TEXT, 13), (f'ada gets {LIMIT} on A, and {LIMIT} more on B', RED, 13)], x=3.9, y=2.0, gap=0.8),
             *stills('rl-dr', [('One limit, however many servers', TEXT, 14), ('Where should the bucket live?', GOLD, 15)], y=-2.0)]},
        {'id': 'distributed', 'title': 'Solution: one atomic script',
         'description': 'The bucket lives in Redis, and the read, the decision and the write go there as one script.',
         'prompt': 'Step through. When both servers ask at once, have the learner predict what each is told. Ask why two separate commands (read, then write) would race again, and why the script does not. At the end discuss failing open or closed, and a Redis shard per group of users at scale.',
         **play(REDIS, 'rl-redis', redis_elements()), 'codeRef': {'fileExpr': col(REDIS, 'file'), 'lineExpr': col(REDIS, 'line')}},
        {'id': 'practice', 'title': 'Practice next',
         'description': 'LeetCode 933 Number of Recent Calls (the log), 359 Logger Rate Limiter (one time per key), then 362 Design Hit Counter (a window of counts). Then write the token bucket from memory, and add the lock.',
         'prompt': 'Suggest 933, then 359, then 362, then the token bucket from scratch without notes, thread-safe. Ask the learner which stage each LeetCode problem matches. The distributed rate limiter question later in this lesson takes the design further.',
         'remove': clear, 'add': [*keep, *stills('rl-pr', [
             ('933 Number of Recent Calls: the log', GOLD, 14), ('359 Logger Rate Limiter: one time per key', GOLD, 14), ('362 Design Hit Counter: a window of counts', GOLD, 14),
             ('Then: the token bucket from memory', TEXT, 14), ('and add the lock', TEXT, 14)], y=3.0, gap=1.0)]},
    ]
