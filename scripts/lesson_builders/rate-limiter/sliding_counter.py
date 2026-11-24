"""Sliding window counter: two fixed-window counters, the older one weighted by how much of it still counts."""
from fractions import Fraction

import runcharts as rc
import sliding_counter_redis as on_redis
from common import LIMIT, REJECT, WINDOW, Sim, fmt, run_parts

ID, TITLE = "sliding-counter", "Sliding window counter"
DESCRIPTION = "Estimate the last ten seconds from the current window's counter and a share of the previous one's."
PATH = "rate_limiter/sliding_window_counter.pseudo"

PSEUDOCODE = f"""Function Allow-Request(user, now):
    window ← the {WINDOW}-second window that now falls in
    Read the counter for (user, window) into current
    Read the counter for (user, window - 1) into previous
    overlap ← the share of the previous window still inside the last {WINDOW} seconds
    estimate ← current + previous × overlap
    If estimate ≥ limit:
        {REJECT}
        Return rejected
    Increment the counter for (user, window)
    Forward the request to the API
    Return allowed"""

FUNCTIONS = {"Allow-Request": f"Decides one request. About {LIMIT} requests per user in any {WINDOW} seconds, estimated from two counters."}
NAMES = [
    ("user", "Who is asking: the limit is per user."),
    ("now", "The time the request arrives, in seconds."),
    ("limit", f"How many requests a user may make in any {WINDOW} seconds: {LIMIT} here."),
    ("window", f"Which {WINDOW}-second stretch of the clock `now` is in."),
    ("current", "How many of this user's requests were let through in the current window so far."),
    ("previous", "How many were let through in the window before it."),
    ("overlap", f"How much of the previous window still lies inside the last {WINDOW} seconds: 1 at the start of the current window, 0 at its end."),
    ("estimate", f"The estimated number of requests in the last {WINDOW} seconds: all of the current window's, and the overlapping share of the previous one's."),
]
CONSTANTS = {"limit": (LIMIT, "If estimate ≥ limit")}
SECTIONS = [
    ("two-counters", "Two counters", "Function Allow-Request", "into previous", "This window's count and the one before it."),
    ("estimate", "Estimate the last ten seconds", "overlap ←", "estimate ←", "Weigh the previous window by how much of it still counts."),
    ("decide", "Decide, then count", "If estimate ≥ limit", "Return allowed", "Refuse at the limit; otherwise count in the current window and forward."),
]
STORE_LABEL, NOTES_LABEL = "counters", "window"

INTRO = (f"The log answers exactly, at the price of one stored time per request. This version goes back to counters: the fixed window's two "
         f"nearest ones, combined into an estimate of the last {WINDOW} seconds.")
LEAPS = [
    {"step": "weigh", "title": "Weigh the previous window by its overlap",
     "problem": f"A fixed window forgets the previous window entirely at its edge; the log remembers every request. Is there something in between?",
     "insight": f"The last {WINDOW} seconds cover all of the current window so far and the tail of the previous one. Count the previous window's requests in proportion to how much of it is still inside: estimate = current + previous × overlap."},
    {"step": "approximate", "title": "An estimate, on purpose",
     "problem": "The previous window's counter says how many requests there were, not when in the window they came.",
     "insight": "The estimate assumes they were spread evenly. When they were bunched late, it undercounts a little and lets one through that the log would refuse. Two numbers per user buy an answer that is close, and the error shrinks as limits grow."},
]
STEPS = {
    "weigh": ("Two counters, one estimate", "ada fills one window (bob's one request has its own counter), then sends early in the next. Watch the estimate at t = 11 s."),
    "approximate": ("Where the estimate is off", "The log refused the request at t = 11 s; the estimate let it through. Watch the estimate as the window moves on."),
}
LEAVES_OPEN = ("Counting what happened, exactly or roughly, treats every moment alike: there is no way to say “short bursts are fine, as long as the long-run "
               "rate holds”. The next scene stops counting the past and keeps an allowance instead.")
LEAPS.append(on_redis.LEAP)
STEPS["redis"] = on_redis.STEP
PARTS = [
    ("weigh", [("ada", 6), ("ada", 8), ("bob", 9), ("ada", 9), ("ada", 11)]),
    ("approximate", [("ada", 12), ("ada", 13), ("ada", 16), ("ada", 17)]),
]

#: Info panels per step, each (title, markdown, when): short, since they lie over the view. `when` names the request
#: time a panel belongs to (it shows only while that request is being decided), or None for the whole step.
_AT, _PREV = 11, 3
_SHARE = 1 - Fraction(_AT % WINDOW, WINDOW)
EXPLORE_LINE = "estimate ←"   # the line the playground step stands on
INFO_AT = "top-left"   # the bottom-left corner holds this scene's sliders
INFO = {
    "weigh": [
        ("The estimate",
         "$\\text{estimate} = \\text{current} + \\text{previous} \\times \\text{overlap}$\n\n"
         f"$\\text{{overlap}} = 1 - \\dfrac{{t \\bmod {WINDOW}}}{{{WINDOW}}}$\n\n"
         f"**overlap**: the share of the previous window still inside the last {WINDOW} seconds, amber on the timeline. The dots are when this user's requests really came.", None),
        (f"At t = {_AT} s",
         f"The last {WINDOW} seconds run from {_AT - WINDOW} to {_AT}: {fmt(_SHARE * WINDOW)} of the previous window's {WINDOW} seconds are still inside, so overlap = {fmt(_SHARE)}.\n\n"
         f"$0 + {_PREV} \\times {fmt(_SHARE)} = {fmt(_PREV * _SHARE)} < {LIMIT}$: allowed.", _AT),
    ],
    "approximate": [
        ("Why it is only an estimate",
         "A counter says **how many** requests a window had, not **when**. The estimate assumes they were spread evenly.\n\n"
         f"ada's {_PREV} came late (6, 8, 9 s), so at t = {_AT} s all {_PREV} were under {WINDOW} seconds old: the log counts {_PREV} and refuses, "
         f"the estimate says {fmt(_PREV * _SHARE)} and allows.\n\nThe gain: two numbers per user, not one stored time per request.", None),
    ],
}

def allow_request(store: dict, sim: Sim, user: str, now: int) -> bool:
    sim.begin(user, now, "Function Allow-Request")
    sim.emit("Function Allow-Request", f"{user} sends request {sim.request['n']} at t = {now} s.", flow_in=1)
    window = now // WINDOW
    sim.emit("window ←", f"t = {now} s is in window {window} (seconds {window * WINDOW} to {(window + 1) * WINDOW - 1}).", sets={"window": window}, say=f"window {window}")
    key = f"{user} · w{window}"
    current = store.get((user, window), 0)
    sim.emit("into current", f"Window {window}'s counter for {user}: {current}.", sets={"current": current}, say=f"current {current}", active=key, flow_store=1)
    before = f"{user} · w{window - 1}"
    previous = store.get((user, window - 1), 0)
    sim.emit("into previous", f"Window {window - 1}'s counter for {user}: {previous}" + ("." if (user, window - 1) in store else " (no such counter)."),
             sets={"previous": previous}, say=f"previous {previous}", active=before, flow_store=1)
    overlap = 1 - Fraction(now % WINDOW, WINDOW)
    sim.emit("overlap ←", f"The last {WINDOW} seconds run from t = {now - WINDOW} s to t = {now} s. Of window {window - 1}, the part from t = {now - WINDOW} s on is still inside: "
             f"{fmt(overlap * WINDOW)} of its {WINDOW} seconds, so {fmt(overlap)}.", sets={"overlap": overlap}, say=f"overlap {fmt(overlap)}")
    estimate = current + previous * overlap
    sim.emit("estimate ←", f"{current} + {previous} × {fmt(overlap)} = {fmt(estimate)}: about that many requests in the last {WINDOW} seconds, if window {window - 1}'s were spread evenly.",
             sets={"estimate": estimate}, say=f"estimate {fmt(estimate)}")
    if estimate >= LIMIT:
        sim.emit("If estimate ≥ limit", f"{fmt(estimate)} ≥ {LIMIT}: over the limit by the estimate.", say=f"{fmt(estimate)} of {LIMIT}")
        sim.decide(False)
        sim.emit(REJECT, f"{user} gets “429 Too Many Requests”.", verdict="rejected", flow_reject=1)
        sim.emit("Return rejected", "Nothing was written. As time passes the overlap shrinks, and with it the estimate.", verdict="rejected")
        return False
    sim.emit("If estimate ≥ limit", f"{fmt(estimate)} < {LIMIT}: there is room by the estimate.", say=f"{fmt(estimate)} of {LIMIT}")
    store[(user, window)] = current + 1
    sim.emit("Increment the counter", f"Window {window}'s counter for {user} is now {current + 1}.", sets={"current": current + 1}, say=f"current {current + 1}", active=key, flow_store=1)
    sim.decide(True)
    sim.emit("Forward the request", f"The API serves {user}'s request.", verdict="allowed", active=key, flow_api=1)
    sim.emit("Return allowed", f"Allowed, with an estimate of {fmt(estimate)} before it.", verdict="allowed", active=key)
    return True


# ── Two charts, shared by the playground step and the traced steps ──
# The timeline: the clock's windows, the last ten seconds sliding over them, and requests. The curve: the estimate as a
# request comes later in the window. In the playground three sliders drive them; in a traced step the run does.

T0, T1 = 0, 2 * WINDOW                # the stretch of time both charts show: two windows
# In a traced step the charts stand to the right of the usual layout, and the view widens to take them in.
VIEW = {"range": [[-9, 21], [-12, 6], [-2, 2]], "camera": {"position": [5.8, -1.8, 23.5], "target": [5.8, -1.8, 0]}}
_MARKS = 6                            # at most this many of one user's requests are drawn
AMBER, BLUE, PALE, GREEN, RED = "#e0b060", "#6fa8dc", "#8fa8be", "#77bfae", "#e8776f"


DIM = "#6c7f8f"   # a request outside the last ten seconds
#: Whether the request at `at` is inside the ten seconds up to `now`: what the true count counts.
inside = lambda at, now: f"({at} > {now} - {WINDOW}) and ({at} <= {now})"


def edge_labels(y) -> list[dict]:
    """What the line at each window's edge is, written beside it at height `y`: a point too small to see, for its label."""
    return [{"id": f"edge-{e}-label", "color": "#ffffff", "kind": "points", "size": 1, "x": [e, e], "y": [y, y], "pointLabelWidth": 4,
             "pointLabelExpr": "i == 0 ? 'window edge' : ''"} for e in range(T0 + WINDOW, T1, WINDOW)]


def timeline_chart(now: str, edge: str, requests: list[dict], origin, size, lanes: list[str]) -> dict:
    """A chart of time. `now` and `edge` (where the current window starts) are expressions; `requests` are the sets of
    bars on the request lanes at the bottom, which `lanes` names from the top one down. Above them come the clock's
    windows and the last ten seconds."""
    base = len(lanes)                     # the request lanes are 0 to base - 1; the windows stand on lane `base`
    one = lambda label, color, start, end, lane, **more: {"label": label, "color": color, "countExpr": "1", "startExpr": start, "endExpr": end, "lane": lane, **more}
    return {
        "id": "timeline", "type": "chart", "origin": origin, "size": size, "xDomain": [T0, T1], "yDomain": [-0.5, base + 1.5],
        "axes": [{"ticks": 6, "title": "time (s)"}, {"ticks": base + 3, "labels": [*reversed(lanes), "windows", f"last {WINDOW} s"]}],
        "intervals": [
            {"id": "windows", "color": PALE, "opacity": 0.2, "start": [w + 0.06 for w in range(T0, T1, WINDOW)], "end": [w + WINDOW - 0.06 for w in range(T0, T1, WINDOW)], "lane": base},
            one(f"the last {WINDOW} seconds", GREEN, f"max({now} - {WINDOW}, {T0})", now, base + 1, opacity=0.7),
            one("overlap (of the previous window)", AMBER, f"max({now} - {WINDOW}, {T0})", f"max({edge}, {T0})", base),
            one("time elapsed (current window)", BLUE, edge, now, base),
            *requests,
            # Where one clock window ends and the next begins: a bright line across the rows.
            {"id": "edges", "color": "#ffffff", "opacity": 0.8, "thickness": base + 1.9, "start": [e - 0.05 for e in range(T0 + WINDOW, T1, WINDOW)],
             "end": [e + 0.05 for e in range(T0 + WINDOW, T1, WINDOW)], "lane": (base + 1) / 2},
        ],
        "series": edge_labels(base + 1.35),
    }


def estimate_chart(now: str, estimate, true, origin, size) -> dict:
    """The estimate and the true count over the same two windows of time as the timeline, with a dot on each at `now`.
    `estimate(t)` and `true(t)` are the expressions for their values at time `t`."""
    # One label for both dots, on the estimate's: two labels land on each other whenever the values are close.
    fixed = lambda y, digits: f"format({y}, {{notation: 'fixed', precision: {digits}}})"
    both = f"i == 0 ? concat('estimate ', {fixed(estimate(f'({now})'), 1)}, ', true ', {fixed(true(f'({now})'), 0)}) : ''"
    dot = lambda id, label, color, y, said: {"id": id, "label": label, "color": color, "kind": "points", "size": 12, "n": 2, "xExpr": now, "yExpr": y,
                                             **({"pointLabelExpr": said, "pointLabelWidth": 5} if said else {})}
    line = lambda id, label, color, y: {"id": id, "label": label, "color": color, "n": 161, "xExpr": f"{T0} + i * {T1 - T0} / 160", "yExpr": y}
    return {
        "id": "estimate-curve", "type": "chart", "origin": origin, "size": size, "xDomain": [T0, T1], "yDomain": [0, 8],
        "axes": [{"ticks": 5, "title": "time (s)"}, {"ticks": 5, "title": f"requests in the last {WINDOW} s"}],
        "series": [
            # Where one clock window ends and the next begins.
            *[{"id": f"edge-{e}", "color": "#ffffff", "width": 1.5, "opacity": 0.6, "x": [e, e], "y": [0, 8]} for e in range(T0 + WINDOW, T1, WINDOW)],
            *edge_labels(7.5),
            # The true count moves in steps: up as a request comes, down as one turns ten seconds old.
            line("true", "true count", GREEN, true("x")),
            # The estimate follows the counter while a window runs, then lets that window fade over the next one.
            line("estimate", "estimate", AMBER, estimate("x")),
            dot("true-here", "true count now", GREEN, true(f"({now})"), None),
            dot("here", "estimate now", AMBER, estimate(f"({now})"), both),
        ],
        "hlines": [{"y": LIMIT, "color": RED, "width": 2}],
        "bands": [{"lo": LIMIT, "hi": 8, "color": RED, "opacity": 0.1}],
    }


def _curves(count: int, when, live=lambda i: "1"):
    """(estimate, true, current, previous) as expressions of time, for `count` requests at `when(i)`; `live(i)` says whether request i is there.
    The first window is seconds 0 to 10, the second 10 to 20; a comparison counts as 1 or 0."""
    each = lambda term: "(" + " + ".join(term(i) for i in range(count)) + ")"
    has = live
    first = lambda t: each(lambda i: f"{has(i)} * ({when(i)} >= 0) * ({when(i)} < {WINDOW}) * ({when(i)} <= {t})")      # window 0's counter at t
    whole = each(lambda i: f"{has(i)} * ({when(i)} >= 0) * ({when(i)} < {WINDOW})")                                 # window 0's counter at its end
    second = lambda t: each(lambda i: f"{has(i)} * ({when(i)} >= {WINDOW}) * ({when(i)} <= {t})")                       # window 1's counter at t
    estimate = lambda t: f"(({t} < {WINDOW}) * {first(t)} + ({t} >= {WINDOW}) * ({second(t)} + {whole} * (1 - ({t} - {WINDOW}) / {WINDOW})))"
    true = lambda t: each(lambda i: f"{has(i)} * ({when(i)} > {t} - {WINDOW}) * ({when(i)} <= {t})")
    current = lambda t: f"(({t} < {WINDOW}) * {first(t)} + ({t} >= {WINDOW}) * {second(t)})"   # the counter of t's own window
    previous = lambda t: f"(({t} >= {WINDOW}) * {whole})"                                        # the counter of the window before it
    return estimate, true, current, previous


#: In a traced step the charts stand to the right of the usual layout (runcharts.py), with every user of the run on them.
def timeline(col, frames: list[dict]) -> list[dict]:
    """The traced steps' charts, bound to the run: `col(name)` is the expression for a column of the step's trace."""
    users = rc.charted(frames)
    color = dict(zip(users, rc.USER_COLORS))
    now = col("now")
    at = lambda user, i: f"arrayAt({col(f'rcOkAt_{user}')}, {i})"
    # A lane of requests per user, the first on top. A request is lit while it is inside the last ten seconds, and
    # goes back to its user's colour as the window slides past it.
    lanes = [{"label": f"{user}'s requests (lit: in the last {WINDOW} s)", "color": color[user], "countExpr": col(f"rcOkCount_{user}"),
              "startExpr": f"{at(user, 'i')} - 0.12", "endExpr": f"{at(user, 'i')} + 0.12", "lane": len(users) - 1 - k, "highlightExpr": inside(at(user, "i"), now)}
             for k, user in enumerate(users)]
    # A user's estimate at `t`: the counter of the window `t` is in, plus the previous window's by its overlap. Beside
    # it, thinner, the true count: their requests less than ten seconds old.
    start = lambda t: f"({WINDOW} * floor({t} / {WINDOW}))"
    estimate = lambda of, t: ("(" + rc.total(lambda i: f"({of('OkAt', i)} >= {start(t)}) * ({of('OkAt', i)} <= {t})") + " + "
                              + rc.total(lambda i: f"({of('OkAt', i)} >= {start(t)} - {WINDOW}) * ({of('OkAt', i)} < {start(t)})") + f" * (1 - ({t} - {start(t)}) / {WINDOW}))")
    true = lambda of, t: rc.total(lambda i: f"({of('OkAt', i)} > {t} - {WINDOW}) * ({of('OkAt', i)} <= {t})")
    edges = [*[{"id": f"edge-{e}", "color": "#ffffff", "width": 1.5, "opacity": 0.6, "x": [e, e], "y": [0, LIMIT + 3]} for e in range(T0 + WINDOW, T1, WINDOW)],
             *edge_labels(LIMIT + 2.6)]
    curve = rc.charts(col, frames, value=estimate, title=f"each user's estimate for the last {WINDOW} s", top=LIMIT + 3, digits=1, more=edges,
                      thin=true, thin_label="thin: the true count", lines=[{"y": LIMIT, "color": RED, "width": 2}],
                      bands=[{"lo": LIMIT, "hi": LIMIT + 3, "color": RED, "opacity": 0.1}])[1]
    return [timeline_chart(now, f"({col('tlWindow')} * {WINDOW})", lanes, rc.TIMELINE_AT[0], [5.4, 2.6], users), {**curve, "id": "estimate-curve"}]


def bound_sliders(col) -> list[dict]:
    """The playground's sliders again in a traced step, each held at the run's own value: its range narrows to that
    one value at every frame, so the slider shows where the run is and cannot be moved away from it."""
    held = lambda id, label, top, value: {"id": id, "label": label, "min": 0, "max": top, "step": 1, "default": 0, "minExpr": value, "maxExpr": value}
    return [held("tnow", "Time t, in seconds (from the run)", T1, col("now")),
            held("prev", "previous (from the run)", _MARKS, col("tlPrev")),
            held("cur", "current (from the run)", _MARKS, col("tlCur"))]


# ── The playground: the scene's first step, sliders in place of a run ──

#: When the first window's request i of `prev` came, by the `late` slider: evenly spread at 0, bunched at the
#: window's end toward 1 and at its start toward -1. The first window is seconds 0 to 10, the second 10 to 20.
_WHEN = lambda i: f"({WINDOW} * (({i} + 0.5) / max(prev, 1)) ^ (2 ^ (-2 * late)))"
#: The second window's request j of `cur`: evenly spread over seconds 10 to 20, so each counts from when it comes.
_LATER = lambda j: f"({WINDOW} + ({j} + 0.5) * {WINDOW} / max(cur, 1))"
# Both windows' requests as one list for the curves: the first _MARKS are the first window's, the rest the second's.
_ESTIMATE, _TRUE, _CURRENT, _PREVIOUS = _curves(2 * _MARKS, lambda i: _WHEN(i) if i < _MARKS else _LATER(i - _MARKS),
                           lambda i: f"({i} < prev)" if i < _MARKS else f"({i - _MARKS} < cur)")


def explore(file_id: str, line: int) -> dict:
    """The learner sets the time, the two windows' requests, and when the first window's came; the second window's come evenly."""
    mark = lambda label, count, at: {"label": label, "color": DIM, "countExpr": count, "startExpr": f"{at} - 0.12", "endExpr": f"{at} + 0.12", "lane": 0,
                                     "highlightExpr": inside(at, "tnow")}
    came, later = mark(f"requests (lit: in the last {WINDOW} s)", "prev", _WHEN("i")), mark("", "cur", _LATER("i"))
    del later["label"]   # one legend entry for both windows' marks
    estimate, true = _ESTIMATE("tnow"), _TRUE("tnow")
    into = f"(tnow - {WINDOW} * floor(tnow / {WINDOW}))"
    live = lambda expr: "{{" + expr + "}}"   # a number the panel keeps up to date
    overlap = f"1 - {into} / {WINDOW}"
    say = (f"$\\text{{overlap}} = 1 - \\dfrac{{t \\bmod {WINDOW}}}{{{WINDOW}}} = 1 - \\dfrac{{ {live(into)} }}{{{WINDOW}}} = {live(overlap)}$\n\n"
           f"$\\text{{estimate}} = \\text{{current}} + \\text{{previous}} \\times \\text{{overlap}} = {live(_CURRENT('tnow'))} + {live(_PREVIOUS('tnow'))} \\times {live(overlap)} = {live(estimate)}$\n\n"
           f"**current**, **previous**: the requests in $t$'s window so far, and in the window before. **overlap**: the share of that window still in the last {WINDOW} s.\n\n"
           f"**true count** $= {live(true)}$ (the log's count). Limit: {LIMIT}.")
    verdict = lambda id, title, text, when: {"id": id, "title": title, "position": "top-right", "content": text, "visibleExpr": when}
    under, over = f"{estimate} < {LIMIT}", f"{estimate} >= {LIMIT}"
    return {
        "id": "play", "title": "Estimating the sliding window count",
        "description": "Move the sliders: the time, how many requests each window had, and when the first window's came.",
        "remove": [{"id": "*"}, {"type": "slider"}],
        "sliders": [
            {"id": "tnow", "label": "Time t, in seconds", "min": T0, "max": T1, "step": 0.5, "default": 11},
            {"id": "prev", "label": "Requests in the first window (0 to 10 s)", "min": 0, "max": _MARKS, "step": 1, "default": 3},
            {"id": "cur", "label": "Requests in the second window (10 to 20 s), evenly spread", "min": 0, "max": _MARKS, "step": 1, "default": 0},
            {"id": "late", "label": "The first window's requests came: early (-1), evenly (0), late (1)", "min": -1, "max": 1, "step": 0.25, "default": 1},
        ],
        "camera": {"position": [0, 2.0, 17], "target": [0, 2.0, 0]},
        "codeRef": {"file": file_id, "line": line},
        "prompt": ("A step to play in, before the run: sliders set the time t (0 to 20 s, two windows), how many requests the first window and the second had, and "
                   "when in the first window its requests came (early, evenly, late). The top chart is time: the last ten seconds over the windows, amber being "
                   "the overlap with the previous window, the white marks the first window's requests. The bottom chart, on the same time axis, compares the "
                   "estimate (it follows the counter, then slopes down) with the true count (steps), with the limit as a red line. Ask the learner to predict "
                   "before they move a slider: when does a full previous window stop blocking a new request? When does the estimate undercount, and when does "
                   "it overcount? Why does the limiter not just use the true count?"),
        "info": [
            {"id": "play-numbers", "title": "Estimate and true count, live", "position": "top-left", "content": say},
            verdict("play-allowed", "Allowed", "The true count agrees.", f"{under} and {true} < {LIMIT}"),
            verdict("play-allowed-wrongly", "Allowed, wrongly", "The estimate **undercounts**:\n\nthe log would refuse.", f"{under} and {true} >= {LIMIT}"),
            verdict("play-refused", "Refused", "The true count agrees.", f"{over} and {true} >= {LIMIT}"),
            verdict("play-refused-wrongly", "Refused, wrongly", "The estimate **overcounts**:\n\nthe log would allow.", f"{over} and {true} < {LIMIT}"),
        ],
        "add": [timeline_chart("tnow", f"(floor(tnow / {WINDOW}) * {WINDOW})", [came, later], [-6.4, 2.6, 0], [11.4, 2.3], ["requests"]),
                estimate_chart("tnow", _ESTIMATE, _TRUE, [-6.4, -5.2, 0], [11.4, 4.6])],
    }


def run() -> dict:
    store: dict = {}
    view = lambda: ([f"{u} · w{w}" for u, w in store], list(store.values()), [f"s {w * WINDOW}–{(w + 1) * WINDOW - 1}" for _, w in store])
    sim = Sim(PSEUDOCODE, [n for n, _ in NAMES], view, CONSTANTS)
    out = run_parts(sim, PARTS, lambda e: allow_request(store, sim, *e))
    chart_fields(sim.frames, lambda user, window: f"{user} · w{window}")
    rc.fields(sim.frames)
    # A last step plays the same mechanism as it is written for Redis, on its own code and its own run; the charts follow it too.
    frames, decisions = on_redis.run_part()
    chart_fields(frames, lambda user, window: f"rate:{user}:w{window}")
    rc.fields(frames)
    out["frames"]["redis"], out["files"], out["redis_decisions"] = frames, {"redis": on_redis.ID}, decisions
    return out


def chart_fields(frames: list[dict], key) -> None:
    """What the charts draw, added to each frame from what it already says: the window, the seconds of the previous one
    still inside the last ten, and the times of this user's requests that got through. `key(user, window)` is how
    the run names a counter in its store."""
    for f in frames:
        times = [int(tag.split()[0]) for who, tag, ok in zip(f["log"], f["logTag"], f["logOk"]) if who == f["user"] and ok]
        assert len(times) <= _MARKS
        # Every dot always has a place to stand (a hidden one waits at the left end), so its position never fails to evaluate.
        f.update(tlWindow=f["now"] // WINDOW, tlInside=WINDOW - f["now"] % WINDOW, tlShown=len(times), tlTimes=times + [-WINDOW] * (_MARKS - len(times)))
        # The two counters as the store holds them now, for the estimate chart.
        held = dict(zip(f["keys"], f["vals"]))
        f.update(tlCur=held.get(key(f["user"], f["tlWindow"]), 0), tlPrev=held.get(key(f["user"], f["tlWindow"] - 1), 0))
        # The exact count the log would give at this moment: this user's requests less than ten seconds old.
        f["tlTrue"] = sum(1 for t in times if f["now"] - t < WINDOW)
