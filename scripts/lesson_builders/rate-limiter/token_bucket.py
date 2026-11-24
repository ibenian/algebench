"""Token bucket: an allowance that refills at a steady rate and is spent one token per request."""
from fractions import Fraction

import token_bucket_redis as on_redis
from common import LIMIT, REJECT, WINDOW, Sim, fmt, run_parts

ID, TITLE = "token-bucket", "Token bucket"
DESCRIPTION = "Keep an allowance of tokens that refills steadily; a request spends one."
PATH = "rate_limiter/token_bucket.pseudo"
CAPACITY = LIMIT
RATE = Fraction(LIMIT, WINDOW)   # tokens per second

PSEUDOCODE = f"""Function Allow-Request(user, now):
    // The long-run limit as tokens per second.
    rate ← limit ÷ period
    Read the bucket for user into tokens and last
    tokens ← tokens + (now - last) × rate, but at most capacity
    last ← now
    Write tokens and last back to the bucket
    If tokens < 1:
        {REJECT}
        Return rejected
    tokens ← tokens - 1
    Write the spent tokens back to the bucket
    Forward the request to the API
    Return allowed"""

FUNCTIONS = {"Allow-Request": f"Decides one request. A user's bucket holds up to {CAPACITY} tokens and gains {fmt(RATE)} a second; a request needs one."}
NAMES = [
    ("user", "Who is asking: each user has their own bucket."),
    ("now", "The time the request arrives, in seconds."),
    ("limit", f"How many requests a user may make per period in the long run: {LIMIT} here."),
    ("period", f"The stretch of time the limit is counted over: {WINDOW} seconds here."),
    ("rate", f"How fast a bucket refills: the limit spread over its period, {fmt(RATE)} tokens a second here."),
    ("capacity", f"The most a bucket can hold: {CAPACITY}. It is also the largest burst a user can make at once."),
    ("tokens", "The user's allowance right now: how many requests they could make this instant. It can be a fraction while it refills."),
    ("last", "When the bucket was last brought up to date."),
]
CONSTANTS = {"limit": (LIMIT, "rate ←"), "period": (WINDOW, "rate ←"), "capacity": (CAPACITY, "tokens ← tokens + (")}
SECTIONS = [
    ("refill", "Bring the bucket up to date", "Function Allow-Request", "Write tokens and last back", "Work out the refill rate, then add what has dripped in since last time, up to the capacity."),
    ("decide", "Is there a token?", "If tokens < 1", "Return rejected", "Less than one token: refuse."),
    ("spend", "Spend one", "tokens ← tokens - 1", "Return allowed", "Take a token, save the bucket, forward."),
]
STORE_LABEL, NOTES_LABEL = "tokens in each bucket", "last updated"

INTRO = (f"Every version so far counts requests that already happened. This one keeps what the user may still do: an allowance that refills at a "
         f"steady rate. It allows a burst up to the bucket's capacity and holds the long-run rate at {LIMIT} per {WINDOW} seconds.")
LEAPS = [
    {"step": "burst", "title": "Keep the allowance, not the history",
     "problem": "Counting past requests needs a window, and every window either forgets too soon or remembers too much.",
     "insight": "Store how many requests the user may make right now. Each request spends one token; the bucket holds at most its capacity, so a full bucket is a burst that is allowed on purpose."},
    {"step": "refill", "title": "Refill by the clock, with no timer",
     "problem": "Tokens should drip in continuously for every user, but nothing can run every moment for every bucket.",
     "insight": "Store the time of the last update. On each request, add (now − last) × rate tokens, capped at the capacity. The refill is computed when it is needed, from two numbers."},
]
STEPS = {
    "burst": ("Spend a full bucket", "ada sends three requests in three seconds, then a fourth. bob's first request finds his own bucket full."),
    "refill": ("The bucket refills", "Time passes between requests. Watch tokens grow before each decision."),
}
LEAVES_OPEN = ("A burst goes straight through to the API all at once. When the service behind must never see more than a steady trickle, bursts have to be "
               "smoothed, not just bounded. The next scene queues them.")
LEAPS.append(on_redis.LEAP)
STEPS["redis"] = on_redis.STEP
PARTS = [
    ("burst", [("ada", 1), ("ada", 2), ("ada", 3), ("bob", 3), ("ada", 4)]),
    ("refill", [("ada", 5), ("ada", 6), ("bob", 9), ("ada", 12)]),
]


def allow_request(store: dict, sim: Sim, user: str, now: int) -> bool:
    sim.begin(user, now, "Function Allow-Request")
    sim.emit("Function Allow-Request", f"{user} sends request {sim.request['n']} at t = {now} s.", flow_in=1)
    sim.emit("rate ←", f"{LIMIT} requests per {WINDOW} seconds is {LIMIT} ÷ {WINDOW} = {fmt(RATE)} tokens a second.", sets={"rate": RATE}, say=f"rate {fmt(RATE)}")
    new = user not in store
    tokens, last = store.get(user, (Fraction(CAPACITY), now))
    sim.emit("Read the bucket", (f"{user} has no bucket yet: a new one starts full, {CAPACITY} tokens, as of now." if new
                                 else f"{user}'s bucket: {fmt(tokens)} tokens as of t = {last} s."),
             sets={"tokens": tokens, "last": last}, say=f"{fmt(tokens)} tokens", active=user, flow_store=1)
    gained = (now - last) * RATE
    refilled = min(Fraction(CAPACITY), tokens + gained)
    sim.emit("tokens ← tokens + (", f"{now - last} s since the last update × {fmt(RATE)} a second = {fmt(gained)} tokens dripped in: {fmt(tokens)} + {fmt(gained)} = {fmt(tokens + gained)}"
             + (f", capped at the capacity, {CAPACITY}." if tokens + gained > CAPACITY else "."), sets={"tokens": refilled}, say=f"{fmt(refilled)} tokens", active=user)
    tokens = refilled
    sim.emit("last ←", f"The bucket is now up to date as of t = {now} s.", sets={"last": now}, say=f"{fmt(tokens)} tokens", active=user)
    store[user] = (tokens, now)
    sim.emit("Write tokens and last back", f"Saved: {fmt(tokens)} tokens as of t = {now} s. The refill is kept even if this request is refused.", say=f"{fmt(tokens)} tokens", active=user, flow_store=1)
    if tokens < 1:
        sim.emit("If tokens < 1", f"{fmt(tokens)} < 1: not a whole token.", say=f"{fmt(tokens)} tokens", active=user)
        sim.decide(False)
        sim.emit(REJECT, f"{user} gets “429 Too Many Requests”.", verdict="rejected", active=user, flow_reject=1)
        wait = (1 - tokens) / RATE
        sim.emit("Return rejected", f"No token was spent. One will be whole in {fmt(wait)} s, at t = {fmt(now + wait)} s.", verdict="rejected", active=user)
        return False
    sim.emit("If tokens < 1", f"{fmt(tokens)} ≥ 1: there is a token to spend.", say=f"{fmt(tokens)} tokens", active=user)
    tokens -= 1
    sim.emit("tokens ← tokens - 1", f"This request spends one: {fmt(tokens)} left.", sets={"tokens": tokens}, say=f"{fmt(tokens)} tokens", active=user)
    store[user] = (tokens, now)
    sim.emit("Write the spent tokens back", f"Saved: {fmt(tokens)} tokens as of t = {now} s.", say=f"{fmt(tokens)} tokens", active=user, flow_store=1)
    sim.decide(True)
    sim.emit("Forward the request", f"The API serves {user}'s request.", verdict="allowed", active=user, flow_api=1)
    sim.emit("Return allowed", f"Allowed, with {fmt(tokens)} tokens left for what comes next.", verdict="allowed", active=user)
    return True


def run() -> dict:
    store: dict = {}
    view = lambda: (list(store), [round(float(t), 2) for t, _ in store.values()], [f"at {at} s" for _, at in store.values()])
    sim = Sim(PSEUDOCODE, [n for n, _ in NAMES], view, CONSTANTS)
    out = run_parts(sim, PARTS, lambda e: allow_request(store, sim, *e))
    # A last step plays the same mechanism as it is written for Redis, on its own code and its own run.
    frames, decisions = on_redis.run_part()
    out["frames"]["redis"], out["files"], out["redis_decisions"] = frames, {"redis": on_redis.ID}, decisions
    chart_fields(sim.frames)
    chart_fields(frames)
    return out


# ── The run's charts: the playground's two, bound to the trace ──
# Each frame carries the history of the user whose request is being decided, as the log has it so far: when their
# requests came, which got a token, and the tokens each left. The charts draw that, with a dot at the run's clock.

_HISTORY = 8                              # at most this many requests of one user are drawn
_FAR = 999.0                              # where an unused place in a list of times stands: after everything
#: In a traced step the charts stand to the right of the usual layout, and the view widens to take them in.
VIEW = {"range": [[-9, 21], [-12, 6], [-2, 2]], "camera": {"position": [5.8, -1.8, 23.5], "target": [5.8, -1.8, 0]}}


#: Each user's own colour on the charts, in the order the run meets them.
USER_COLORS = ["#6fa8dc", "#c9a0e8", "#e0b060", "#77bfae"]


def users_of(frames: list[dict]) -> list[str]:
    """Everyone a run's frames know of, in the order they first appear: each gets a lane and a curve."""
    return list(dict.fromkeys(who for f in frames for who in [*f["log"], f["user"]]))


def chart_fields(frames: list[dict]) -> None:
    """What the charts draw, added to each frame from the decisions logged so far: every user's history, side by side."""
    users = users_of(frames)
    fill = lambda xs: [round(float(x), 4) for x in xs] + [_FAR] * (_HISTORY - len(xs))
    for f in frames:
        f["tbWho"] = users.index(f["user"])     # whose request is being decided: their curve carries the dot
        for user in users:
            theirs = [(Fraction(tag.split()[0]), bool(ok)) for who, tag, ok in zip(f["log"], f["logTag"], f["logOk"]) if who == user]
            assert len(theirs) <= _HISTORY
            tokens, last, after = Fraction(CAPACITY), None, []
            for at, ok in theirs:
                tokens = min(Fraction(CAPACITY), tokens + ((at - last) * RATE if last is not None else 0))
                # The log and the rule must tell the same story: a request got a token exactly when one was there.
                assert ok == (tokens >= 1), (user, at)
                tokens, last = tokens - ok, at
                after.append(tokens)
            f.update({f"tbTimes_{user}": fill([at for at, _ in theirs]), f"tbAfter_{user}": fill(after),
                      f"tbOkAt_{user}": fill([at for at, ok in theirs if ok]), f"tbNoAt_{user}": fill([at for at, ok in theirs if not ok]),
                      f"tbOkCount_{user}": sum(ok for _, ok in theirs), f"tbNoCount_{user}": sum(not ok for _, ok in theirs)})


def timeline(col, frames: list[dict]) -> list[dict]:
    """The traced steps' charts: `col(name)` is the expression for a column of the step's trace. Every user of the
    run is on them at once, each in their own colour: a lane of requests on the first, a bucket on the second."""
    users = users_of(frames)
    color = dict(zip(users, USER_COLORS))
    at = lambda name, i: f"arrayAt({col(name)}, {i})"
    now = col("now")
    marks = lambda label, hue, count, where, lane: {**({"label": label} if label else {}), "color": hue, "countExpr": count, "startExpr": f"{where} - 0.1",
                                                    "endExpr": f"{where} + 0.1", "lane": lane}
    lane = {user: len(users) - 1 - k for k, user in enumerate(users)}     # the first user on top
    chart = {
        "id": "timeline", "type": "chart", "origin": [10.6, 2.0, 0], "size": [5.4, 2.0], "xDomain": [0, T1], "yDomain": [-0.5, len(users) - 0.5],
        "axes": [{"ticks": 5, "title": "time (s)"}, {"ticks": len(users) + 1, "labels": list(reversed(users))}],
        "intervals": [
            *[marks(f"{user}: got a token", color[user], col(f"tbOkCount_{user}"), at(f"tbOkAt_{user}", "i"), lane[user]) for user in users],
            *[marks("refused" if k == 0 else "", RED, col(f"tbNoCount_{user}"), at(f"tbNoAt_{user}", "i"), lane[user]) for k, user in enumerate(users)],
            {"color": PALE, "opacity": 0.35, "thickness": len(users) - 0.1, "countExpr": "1", "startExpr": f"{now} - 0.04", "endExpr": f"{now} + 0.04", "lane": (len(users) - 1) / 2},
        ],
    }

    def tokens(user: str, t: str) -> str:
        """Full before the user's first request; after each one, what it left plus what has dripped in since."""
        times, after = f"tbTimes_{user}", f"tbAfter_{user}"
        piece = lambda j: (f"({at(times, j)} <= {t}) * " + (f"({t} < {at(times, j + 1)}) * " if j + 1 < _HISTORY else "")
                           + f"min({CAPACITY}, {at(after, j)} + ({t} - {at(times, j)}) * {float(RATE)})")
        return f"(({t} < {at(times, 0)}) * {CAPACITY} + " + " + ".join(piece(j) for j in range(_HISTORY)) + ")"

    # The dot rides the curve of the user whose request is being decided.
    here = "(" + " + ".join(f"({col('tbWho')} == {k}) * {tokens(user, f'({now})')}" for k, user in enumerate(users)) + ")"
    curve = {
        "id": "tokens-curve", "type": "chart", "origin": [10.6, -6.4, 0], "size": [5.4, 6.2], "xDomain": [0, T1], "yDomain": [0, CAPACITY + 1],
        "axes": [{"ticks": 5, "title": "time (s)"}, {"ticks": CAPACITY + 2, "title": "tokens in each bucket"}],
        "series": [
            # Up to the run's clock, what happened. After it, what a bucket would do if no more requests came: the
            # refill, at its own slow rate. Drawn faint, so it is not read as part of the run.
            # (A solid line's samples stop at the clock: the ones past it all stand on its last point.)
            *[{"id": f"tokens-{user}", "label": f"{user}'s tokens", "color": color[user], "n": 321, "xExpr": f"min(i * {T1} / 320, {now})", "yExpr": tokens(user, "x")}
              for user in users],
            *[{"id": f"tokens-ahead-{user}", **({"label": "ahead, if no more come"} if k == 0 else {}), "color": color[user], "opacity": 0.35, "width": 1.5, "n": 161,
               "xExpr": f"{now} + i * ({T1} - {now}) / 160", "yExpr": tokens(user, "x")} for k, user in enumerate(users)],
            {"id": "now", "label": "now: the request being decided", "color": "#ffffff", "kind": "points", "size": 12, "n": 2, "xExpr": now, "yExpr": here, "pointLabelWidth": 5,
             "pointLabelExpr": f"i == 0 ? concat({col('user')}, ' ', format({here}, {{notation: 'fixed', precision: 2}})) : ''"},
        ],
        "hlines": [{"y": CAPACITY, "color": AMBER, "width": 2}, {"y": 1, "color": RED, "width": 2}],
        "bands": [{"lo": 0, "hi": 1, "color": RED, "opacity": 0.1}],
    }
    return [chart, curve]


# ── The playground: the scene's first step, the bucket's arithmetic as two charts under sliders ──
# Whether a request gets a token depends on the ones before it, so every setting of the sliders is simulated here,
# when the lesson is built, by the same arithmetic as the function above; the step reads the row for the sliders'
# values (PLAY) and draws it.

T1 = 20                                   # seconds of time the charts show
_N = 12                                   # requests in the playground's stream, the first at t = 1 s
_GAPS = [0.5, 1, 1.5, 2, 2.5, 3]          # seconds between arriving requests
_LIMITS = [1, 2, 3, 4, 5]                 # requests per period in the long run
_CAPACITIES = [1, 2, 3, 4, 5]
EXPLORE_LINE = "tokens ← tokens + ("
BLUE, PALE, GREEN, RED, AMBER = "#6fa8dc", "#8fa8be", "#77bfae", "#e8776f", "#e0b060"


def simulate(gap, limit: int, capacity: int) -> dict:
    """One stream of requests, `gap` seconds apart, through a token bucket that starts full: who gets a token, and
    the tokens left after each arrival. Lists are padded to a fixed length so every bar always has a place to stand."""
    rate, tokens, last = Fraction(limit, WINDOW), Fraction(capacity), Fraction(1)
    arrive, after, ok_at, no_at = [], [], [], []
    for k in range(_N):
        now = Fraction(1) + k * Fraction(gap).limit_denominator(2)
        tokens, last = min(Fraction(capacity), tokens + (now - last) * rate), now
        if tokens < 1:
            no_at.append(now)
        else:
            ok_at.append(now)
            tokens -= 1
        arrive.append(now)
        after.append(tokens)
    pad = lambda xs, n: [round(float(x), 4) for x in xs] + [-9.0] * (n - len(xs))
    return {"gap": gap, "limit": limit, "capacity": capacity, "arrive": pad(arrive, _N), "after": pad(after, _N),
            "okAt": pad(ok_at, _N), "noAt": pad(no_at, _N), "okCount": len(ok_at), "noCount": len(no_at)}


#: The playground's data table: one row per setting of the three sliders, in the order `_ROW` counts them.
PLAY = [simulate(g, l, c) for g in _GAPS for l in _LIMITS for c in _CAPACITIES]
_ROW = f"(round(gap / 0.5 - 1) * {len(_LIMITS) * len(_CAPACITIES)} + (limit - 1) * {len(_CAPACITIES)} + (capacity - 1))"
_COL = lambda name: f"dataTable('tokenPlay', {_ROW}, '{name}')"
_AT = lambda name, i: f"arrayAt({_COL(name)}, {i})"
_RATE = f"(limit / {WINDOW})"


def _tokens(t: str) -> str:
    """The tokens in the bucket at time `t`: full before the first request, then what the latest arrival left plus
    what has dripped in since, up to the capacity."""
    piece = lambda j: (f"({_AT('arrive', j)} <= {t}) * " + (f"({t} < {_AT('arrive', j + 1)}) * " if j + 1 < _N else "")
                       + f"min(capacity, {_AT('after', j)} + ({t} - {_AT('arrive', j)}) * {_RATE})")
    return f"(({t} < {_AT('arrive', 0)}) * capacity + " + " + ".join(piece(j) for j in range(_N)) + ")"


def explore(file_id: str, line: int) -> dict:
    """The learner sets how fast requests arrive, the long-run limit and the bucket's capacity, and reads the result."""
    marks = lambda label, color, count, at, lane: {"label": label, "color": color, "countExpr": count, "startExpr": f"{at} - 0.1", "endExpr": f"{at} + 0.1", "lane": lane}
    timeline = {
        "id": "timeline", "type": "chart", "origin": [-6.4, 2.6, 0], "size": [11.4, 2.0], "xDomain": [0, T1], "yDomain": [-0.5, 1.5],
        "axes": [{"ticks": 5, "title": "time (s)"}, {"ticks": 3, "labels": ["to the API", "arriving"]}],
        "intervals": [
            marks("arrives, gets a token", "#ffffff", _COL("okCount"), _AT("okAt", "i"), 1),
            marks("arrives, refused (no whole token)", RED, _COL("noCount"), _AT("noAt", "i"), 1),
            marks("reaches the API, at once", GREEN, _COL("okCount"), _AT("okAt", "i"), 0),
            {"color": PALE, "opacity": 0.35, "thickness": 1.9, "countExpr": "1", "startExpr": "tnow - 0.04", "endExpr": "tnow + 0.04", "lane": 0.5},
        ],
    }
    tokens = _tokens("tnow")
    fixed = lambda y, digits: f"format({y}, {{notation: 'fixed', precision: {digits}}})"
    curve = {
        "id": "tokens-curve", "type": "chart", "origin": [-6.4, -5.2, 0], "size": [11.4, 4.6], "xDomain": [0, T1], "yDomain": [0, 6],
        "axes": [{"ticks": 5, "title": "time (s)"}, {"ticks": 6, "title": "tokens in the bucket"}],
        "series": [
            {"id": "tokens", "label": "tokens", "color": BLUE, "n": 321, "xExpr": f"i * {T1} / 320", "yExpr": _tokens("x")},
            {"id": "now", "label": "now", "color": "#ffffff", "kind": "points", "size": 12, "n": 2, "xExpr": "tnow", "yExpr": tokens, "pointLabelWidth": 5,
             "pointLabelExpr": f"i == 0 ? concat('tokens ', {fixed(tokens, 2)}) : ''"},
        ],
        # The capacity is the ceiling; below one whole token a request is refused.
        "hlines": [{"yExpr": "capacity", "color": AMBER, "width": 2}, {"y": 1, "color": RED, "width": 2}],
        "bands": [{"lo": 0, "hi": 1, "color": RED, "opacity": 0.1}],
    }
    live = lambda expr: "{{" + expr + "}}"
    say = (f"$\\text{{rate}} = \\dfrac{{\\text{{limit}}}}{{\\text{{period}}}} = \\dfrac{{ {live('limit')} }}{{{WINDOW}}} = {live(_RATE)}$ tokens a second\n\n"
           f"$\\text{{tokens}}(t) = \\min\\bigl(\\text{{capacity}},\\ \\text{{tokens}}_{{\\text{{last}}}} + (t - \\text{{last}}) \\times \\text{{rate}}\\bigr) = {live(tokens)}$ "
           f"at $t = {live('tnow')}$ s\n\n"
           f"A request needs $\\text{{tokens}} \\ge 1$ and spends one. A full bucket lets $\\text{{capacity}} = {live('capacity')}$ through at once; "
           f"after that, one every $\\dfrac{{\\text{{period}}}}{{\\text{{limit}}}} = {live(f'{WINDOW} / limit')}$ s.")
    return {
        "id": "play", "title": "The math of the token bucket",
        "description": "Move the sliders: how fast requests arrive, the long-run limit, and how much the bucket holds.",
        "remove": [{"id": "*"}, {"type": "slider"}],
        "sliders": [
            {"id": "tnow", "label": "Time t, in seconds", "min": 0, "max": T1, "step": 0.5, "default": 4},
            {"id": "gap", "label": "Seconds between arriving requests", "min": _GAPS[0], "max": _GAPS[-1], "step": 0.5, "default": 1},
            {"id": "limit", "label": f"limit: requests per {WINDOW} seconds in the long run", "min": _LIMITS[0], "max": _LIMITS[-1], "step": 1, "default": LIMIT},
            {"id": "capacity", "label": "capacity: tokens the bucket holds", "min": _CAPACITIES[0], "max": _CAPACITIES[-1], "step": 1, "default": CAPACITY},
        ],
        "camera": {"position": [0, 2.0, 17], "target": [0, 2.0, 0]},
        "codeRef": {"file": file_id, "line": line},
        "prompt": ("A step to play in, before the run: twelve requests arrive a fixed gap apart, from t = 1 s, at a bucket that starts full. Sliders set that "
                   "gap, the long-run limit (which gives the refill rate), the bucket's capacity, and a time t to read values at. The top chart is time: each "
                   "request as it arrives (white when it gets a token, red when it is refused) and, below, when it reaches the API, which is at once. The "
                   "bottom chart is the tokens in the bucket: down one at each accepted request, up at the refill rate, never above the capacity, with a red "
                   "line at one token. Ask the learner to predict before they move a slider: how many get through at once from a full bucket? Once the burst "
                   "is spent, how far apart are the requests that get through? Which slider sets the burst and which the long-run rate?"),
        "info": [{"id": "token-play-numbers", "title": "Rate and tokens, live", "position": "top-left", "content": say}],
        "add": [timeline, curve],
    }
