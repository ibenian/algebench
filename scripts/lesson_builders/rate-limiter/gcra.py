"""GCRA (generic cell rate algorithm): one stored time per user, the moment their next request is due."""
from fractions import Fraction

import gcra_redis as on_redis
import runcharts as rc
from common import REJECT, Sim, fmt, run_parts

ID, TITLE = "gcra", "One timestamp (GCRA)"
DESCRIPTION = "Keep a single time per user: when their next request is due."
PATH = "rate_limiter/gcra.pseudo"
INTERVAL = 3     # seconds between requests at the steady rate
TOLERANCE = 6    # how far ahead of schedule a user may run: two requests' worth

PSEUDOCODE = f"""Function Allow-Request(user, now):
    Read the time kept for user into due
    If due < now:
        due ← now
    If due - now > tolerance:
        {REJECT}
        Return rejected
    due ← due + interval
    Write due back to the store
    Forward the request to the API
    Return allowed"""

FUNCTIONS = {"Allow-Request": f"Decides one request. One request every {INTERVAL} seconds in the long run, with up to {TOLERANCE} seconds of running ahead allowed."}
NAMES = [
    ("user", "Who is asking: one stored time per user."),
    ("now", "The time the request arrives, in seconds."),
    ("interval", f"The time one request “costs” at the steady rate: {INTERVAL} seconds."),
    ("tolerance", f"How far ahead of schedule a user may be: {TOLERANCE} seconds. It sets the burst: {TOLERANCE // INTERVAL} extra requests at once."),
    ("due", "When this user's next request is due if they are keeping to the steady rate. Each accepted request pushes it one interval later."),
]
CONSTANTS = {"interval": (INTERVAL, "due ← due +"), "tolerance": (TOLERANCE, "If due - now > tolerance")}
SECTIONS = [
    ("schedule", "Where the schedule stands", "Function Allow-Request", "due ← now", "The time the next request is due; never in the past."),
    ("decide", "Too far ahead?", "If due - now > tolerance", "Return rejected", "Further ahead of schedule than the tolerance: refuse."),
    ("advance", "Push the schedule on", "due ← due +", "Return allowed", "The next one is due an interval later."),
]
STORE_LABEL, NOTES_LABEL = "next request due at", "ahead of now"

INTRO = ("A token bucket stores a level and a time, and refills from elapsed time. This version stores one number: the time the user's next request is due. "
         "It behaves like a token bucket and is what many production limiters actually run.")
LEAPS = [
    {"step": "schedule", "title": "A schedule instead of a level",
     "problem": "Tokens and a last-update time are two numbers that must be read, updated and written together.",
     "insight": "At the steady rate each request “uses up” one interval of time. Keep only the time the next request is due: an accepted request pushes it one interval later, and an idle user's due time simply falls into the past."},
    {"step": "ahead", "title": "Running ahead is the burst",
     "problem": "With only a due time, a strict schedule would refuse any request that comes before it is due: no bursts at all.",
     "insight": "Allow the user to be ahead of schedule by a tolerance. How far due is ahead of now is exactly how much burst they have used; past the tolerance, refuse."},
]
STEPS = {
    "schedule": ("The schedule moves on", "ada sends requests faster than one per interval. Watch her due time run ahead of now; bob has a schedule of his own."),
    "ahead": ("Too far ahead", "ada keeps going, then waits. Watch due − now against the tolerance."),
}
LEAVES_OPEN = ("Every version so far limits how often requests start. None knows how long they take: ten slow requests at once can sink a service that a "
               "rate limit says is fine. The next scene limits what is in flight.")
LEAPS.append(on_redis.LEAP)
STEPS["redis"] = on_redis.STEP
PARTS = [
    ("schedule", [("ada", 1), ("ada", 2), ("ada", 3), ("bob", 3)]),
    ("ahead", [("ada", 4), ("ada", 5), ("bob", 6), ("ada", 8), ("ada", 20)]),
]


def allow_request(store: dict, sim: Sim, user: str, now: int) -> bool:
    sim.begin(user, now, "Function Allow-Request")
    sim.emit("Function Allow-Request", f"{user} sends request {sim.request['n']} at t = {now} s.", flow_in=1)
    new = user not in store
    due = store.get(user, now)
    sim.emit("Read the time kept", (f"Nothing is kept for {user} yet: their first request is due now, t = {now} s." if new else f"{user}'s next request is due at t = {due} s."),
             sets={"due": due}, say=f"due {due} s", active=user, flow_store=1)
    if due < now:
        sim.emit("If due < now", f"{due} < {now}: the due time is in the past. {user} has been idle and is not behind on anything.", say=f"due {due} s", active=user)
        due = now
        sim.emit("due ← now", f"The schedule restarts from now: due = {now} s. Idle time is not saved up beyond this.", sets={"due": due}, say=f"due {due} s", active=user)
    else:
        sim.emit("If due < now", f"{due} ≥ {now}: the due time is not in the past.", say=f"due {due} s", active=user)
    ahead = due - now
    if ahead > TOLERANCE:
        sim.emit("If due - now > tolerance", f"{due} − {now} = {ahead} > {TOLERANCE}: {user} is further ahead of schedule than is allowed.", say=f"{ahead} s ahead", active=user)
        sim.decide(False)
        sim.emit(REJECT, f"{user} gets “429 Too Many Requests”.", verdict="rejected", active=user, flow_reject=1)
        sim.emit("Return rejected", f"Nothing was written: due stays {due} s. A request will be accepted from t = {due - TOLERANCE} s.", verdict="rejected", active=user)
        return False
    sim.emit("If due - now > tolerance", f"{due} − {now} = {ahead} ≤ {TOLERANCE}: within the tolerance.", say=f"{ahead} s ahead", active=user)
    due += INTERVAL
    sim.emit("due ← due +", f"This request uses one interval: the next is due at t = {due} s.", sets={"due": due}, say=f"due {due} s", active=user)
    store[user] = due
    sim.emit("Write due back", f"Saved: one number, {due}, is all the store keeps for {user}.", say=f"due {due} s", active=user, flow_store=1)
    sim.decide(True)
    sim.emit("Forward the request", f"The API serves {user}'s request.", verdict="allowed", active=user, flow_api=1)
    sim.emit("Return allowed", f"Allowed. {user} is now {due - now} s ahead of schedule.", verdict="allowed", active=user)
    return True


def run() -> dict:
    store: dict = {}
    sim = None
    def view():
        now = sim.request["now"] if sim else 0
        return (list(store), list(store.values()), [f"{max(0, d - now)} s ahead" for d in store.values()])
    sim = Sim(PSEUDOCODE, [n for n, _ in NAMES], view, CONSTANTS)
    out = run_parts(sim, PARTS, lambda e: allow_request(store, sim, *e))
    # A last step plays the same mechanism as it is written for Redis, on its own code and its own run.
    frames, decisions = on_redis.run_part()
    out["frames"]["redis"], out["files"], out["redis_decisions"] = frames, {"redis": on_redis.ID}, decisions
    for fs in (sim.frames, frames):
        rc.fields(fs, dues)
        due_at(fs)
    return out


def due_at(frames: list[dict]) -> None:
    """Adds `rcDue_<user>` to each frame: when that user's next request is due as the code stands at this line. The user
    being decided has the value of the function's own `due` once a line has set it; everyone else, what the store holds."""
    for f in frames:
        stored = {key.split(":")[-1]: val for key, val in zip(f["keys"], f["vals"])}
        for user in rc.charted(frames):
            live = f["dueText"].split("= ")[-1] if user == f["user"] and "= " in f["dueText"] else None
            value = live if live is not None and live.replace(".", "").replace("/", "").isdigit() else stored.get(user)
            f[f"rcDue_{user}"] = round(float(Fraction(str(value))), 4) if value is not None else rc.FAR
    # The interval an accepted request adds: from the line that adds it to the end of that request, `rcJumpFrom` and `rcJumpTo`
    # are the due time before and after it (FAR before that line, and for a request that is refused).
    jump, request, before = None, None, None
    for f in frames:
        if f["request"] != request:
            jump, request, before = None, f["request"], None
        live = f["dueText"].split("= ")[-1] if "= " in f["dueText"] else ""
        now_due = Fraction(live) if live.replace(".", "").replace("/", "").isdigit() else None
        if now_due is not None and before is not None and now_due - before == INTERVAL:
            jump = (before, now_due)
        before = now_due if now_due is not None else before
        f["rcJumpFrom"], f["rcJumpTo"] = (round(float(jump[0]), 4), round(float(jump[1]), 4)) if jump else (rc.FAR, rc.FAR)


# ── The playground: the scene's first step, the schedule's arithmetic as two charts under sliders ──
# Whether a request gets in depends on the ones before it, so every setting of the sliders is simulated here, when
# the lesson is built, by the same arithmetic as the function above; the step reads the row for the sliders' values
# (PLAY) and draws it.

T1 = 20                                   # seconds of time the charts show
_N = 12                                   # requests in the playground's stream, the first at t = 1 s
_GAPS = [0.5, 1, 1.5, 2, 2.5, 3]          # seconds between arriving requests
_INTERVALS = [1, 2, 3, 4]                 # seconds one request "costs"
_TOLERANCES = [0, 2, 4, 6, 8]             # seconds a user may run ahead of schedule
EXPLORE_LINE = "If due - now > tolerance"
BLUE, PALE, GREEN, RED, AMBER = "#6fa8dc", "#8fa8be", "#77bfae", "#e8776f", "#e0b060"


def simulate(gap, interval: int, tolerance: int) -> dict:
    """One stream of requests, `gap` seconds apart, against one schedule: who gets in, and when the next request is
    due after each arrival. Lists are padded to a fixed length so every bar always has a place to stand."""
    due = None
    arrive, after, ok_at, no_at = [], [], [], []
    for k in range(_N):
        now = Fraction(1) + k * Fraction(gap).limit_denominator(2)
        due = now if due is None or due < now else due
        if due - now > tolerance:
            no_at.append(now)
        else:
            ok_at.append(now)
            due += interval
        arrive.append(now)
        after.append(due)
    pad = lambda xs, n: [round(float(x), 4) for x in xs] + [-9.0] * (n - len(xs))
    return {"gap": gap, "interval": interval, "tolerance": tolerance, "arrive": pad(arrive, _N), "after": pad(after, _N),
            "okAt": pad(ok_at, _N), "noAt": pad(no_at, _N), "okCount": len(ok_at), "noCount": len(no_at)}


#: The playground's data table: one row per setting of the three sliders, in the order `_ROW` counts them.
PLAY = [simulate(g, i, t) for g in _GAPS for i in _INTERVALS for t in _TOLERANCES]
_ROW = f"(round(gap / 0.5 - 1) * {len(_INTERVALS) * len(_TOLERANCES)} + (interval - 1) * {len(_TOLERANCES)} + round(tolerance / 2))"
_COL = lambda name: f"dataTable('gcraPlay', {_ROW}, '{name}')"
_AT = lambda name, i: f"arrayAt({_COL(name)}, {i})"


def _ahead(t: str) -> str:
    """How far ahead of now the schedule stands at time `t`: the due time the latest arrival left, less `t`, never below 0."""
    piece = lambda j: (f"({_AT('arrive', j)} <= {t}) * " + (f"({t} < {_AT('arrive', j + 1)}) * " if j + 1 < _N else "")
                       + f"max(0, {_AT('after', j)} - {t})")
    return "(" + " + ".join(piece(j) for j in range(_N)) + ")"


def explore(file_id: str, line: int) -> dict:
    """The learner sets how fast requests arrive, what one request costs and how far ahead a user may run."""
    marks = lambda label, color, count, at, lane: {"label": label, "color": color, "countExpr": count, "startExpr": f"{at} - 0.1", "endExpr": f"{at} + 0.1", "lane": lane}
    timeline = {
        "id": "timeline", "type": "chart", "origin": [-6.4, 2.6, 0], "size": [11.4, 2.0], "xDomain": [0, T1], "yDomain": [-0.5, 1.5],
        "axes": [{"ticks": 5, "title": "time (s)"}, {"ticks": 3, "labels": ["to the API", "arriving"]}],
        "intervals": [
            marks("arrives, accepted", "#ffffff", _COL("okCount"), _AT("okAt", "i"), 1),
            marks("arrives, refused (too far ahead)", RED, _COL("noCount"), _AT("noAt", "i"), 1),
            marks("reaches the API, at once", GREEN, _COL("okCount"), _AT("okAt", "i"), 0),
            {"color": PALE, "opacity": 0.35, "thickness": 1.9, "countExpr": "1", "startExpr": "tnow - 0.04", "endExpr": "tnow + 0.04", "lane": 0.5},
        ],
    }
    ahead = _ahead("tnow")
    fixed = lambda y, digits: f"format({y}, {{notation: 'fixed', precision: {digits}}})"
    top = max(_TOLERANCES) + max(_INTERVALS) + 1
    curve = {
        "id": "ahead-curve", "type": "chart", "origin": [-6.4, -5.2, 0], "size": [11.4, 4.6], "xDomain": [0, T1], "yDomain": [0, top],
        "axes": [{"ticks": 5, "title": "time (s)"}, {"ticks": 6, "title": "due - now: seconds ahead of schedule"}],
        "series": [
            {"id": "ahead", "label": "due - now", "color": BLUE, "n": 321, "xExpr": f"i * {T1} / 320", "yExpr": _ahead("x")},
            {"id": "now", "label": "now", "color": "#ffffff", "kind": "points", "size": 12, "n": 2, "xExpr": "tnow", "yExpr": ahead, "pointLabelWidth": 5,
             "pointLabelExpr": f"i == 0 ? concat({fixed(ahead, 1)}, ' s ahead') : ''"},
        ],
        # A request that arrives while the line is above the tolerance is refused.
        "hlines": [{"yExpr": "tolerance", "color": RED, "width": 2}],
        "bands": [{"loExpr": "tolerance", "hi": top, "color": RED, "opacity": 0.1}],
    }
    live = lambda expr: "{{" + expr + "}}"
    say = (f"$\\text{{due}} \\leftarrow \\max(\\text{{due}},\\ \\text{{now}}) + \\text{{interval}}$ for each accepted request, with interval $= {live('interval')}$ s\n\n"
           f"$\\text{{due}} - \\text{{now}} = {live(ahead)}$ s ahead of schedule at $t = {live('tnow')}$ s\n\n"
           f"Accepted while $\\text{{due}} - \\text{{now}} \\le \\text{{tolerance}} = {live('tolerance')}$ s. From an idle start that lets "
           f"$\\left\\lfloor \\dfrac{{\\text{{tolerance}}}}{{\\text{{interval}}}} \\right\\rfloor + 1 = {live('floor(tolerance / interval) + 1')}$ through at once; "
           f"after that, one every {live('interval')} s.")
    return {
        "id": "play", "title": "The math of GCRA",
        "description": "Move the sliders: how fast requests arrive, what one request costs in time, and how far ahead of schedule a user may run.",
        "remove": [{"id": "*"}, {"type": "slider"}],
        "sliders": [
            {"id": "tnow", "label": "Time t, in seconds", "min": 0, "max": T1, "step": 0.5, "default": 4},
            {"id": "gap", "label": "Seconds between arriving requests", "min": _GAPS[0], "max": _GAPS[-1], "step": 0.5, "default": 1},
            {"id": "interval", "label": "interval: seconds one request costs", "min": _INTERVALS[0], "max": _INTERVALS[-1], "step": 1, "default": INTERVAL},
            {"id": "tolerance", "label": "tolerance: seconds a user may run ahead", "min": _TOLERANCES[0], "max": _TOLERANCES[-1], "step": 2, "default": TOLERANCE},
        ],
        "camera": {"position": [0, 2.0, 17], "target": [0, 2.0, 0]},
        "codeRef": {"file": file_id, "line": line},
        "prompt": ("A step to play in, before the run: twelve requests arrive a fixed gap apart, from t = 1 s, for a user whose schedule starts idle. Sliders set "
                   "that gap, the interval (the time one request costs), the tolerance (how far ahead of schedule the user may run), and a time t to read values "
                   "at. The top chart is time: each request as it arrives (white when accepted, red when refused) and, below, when it reaches the API, which is "
                   "at once. The bottom chart is due minus now, how far ahead of schedule the user stands: up one interval at each accepted request, down one "
                   "second per second, never below zero, with the tolerance as a red line. Ask the learner to predict before they move a slider: how many get "
                   "through at once from an idle start? With the tolerance at 0, what is left of the burst? Which slider sets the long-run rate? How does this "
                   "chart compare with the token bucket's, and what plays the part of the tokens?"),
        "info": [{"id": "gcra-play-numbers", "title": "The schedule, live", "position": "top-left", "content": say}],
        "add": [timeline, curve],
    }


# ── The run's charts: how far ahead of schedule every user stands, bound to the trace ──

VIEW = rc.VIEW


def dues(decided, user) -> dict:
    """When a user's next request was due after each of theirs, by the rule, checked against how the run decided it."""
    due, after = None, []
    for at, ok in decided:
        due = at if due is None or due < at else due
        assert ok == (due - at <= TOLERANCE), (user, at)
        due += INTERVAL if ok else 0
        after.append(due)
    return {"After": after}


def timeline(col, frames: list[dict]) -> list[dict]:
    """How far ahead of `t` a user's schedule stands: the due time their latest request left, less `t`, never below 0."""
    ahead = lambda at, t: rc.pieces(lambda j: at("Times", j), t, lambda j: f"max(0, {at('After', j)} - {t})")
    top = TOLERANCE + INTERVAL + 1
    # The step `due ← due + interval` takes, as a segment from the old due time to the new one, just under the user's due label.
    y = f"{top} * (0.86 - 0.09 * {col('rcWho')})"
    lo, hi = col("rcJumpFrom"), col("rcJumpTo")
    jump = [{"id": "jump", "label": "+ interval: one accepted request", "color": rc.AMBER, "width": 2.5, "n": 2, "xExpr": f"{lo} + i * ({hi} - {lo})", "yExpr": y},
            {"id": "jump-ends", "color": rc.AMBER, "kind": "points", "size": 6, "n": 2, "xExpr": f"{lo} + i * ({hi} - {lo})", "yExpr": y,
             "pointLabelWidth": 4, "pointLabelExpr": f"i == 0 ? '+ interval = {INTERVAL} s' : ''"}]
    return rc.charts(col, frames, value=ahead, title="due - now: seconds each user is ahead", top=top, digits=1, unit=" s", ok="accepted", mark="Due", mark_label="due: when the next request is due", mark_tag="due", more=jump,
                     lines=[{"y": TOLERANCE, "color": rc.RED, "width": 2}], bands=[{"lo": TOLERANCE, "hi": top, "color": rc.RED, "opacity": 0.1}])
