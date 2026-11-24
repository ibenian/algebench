"""Sliding window log: remember when each request came, and count the last ten seconds exactly."""
import playground as pg
import runcharts as rc
import sliding_log_redis as on_redis
from common import LIMIT, REJECT, WINDOW, Sim, fmt, run_parts

ID, TITLE = "sliding-log", "Sliding window log"
DESCRIPTION = "Keep the time of every request and count the ones in the last ten seconds."
PATH = "rate_limiter/sliding_window_log.pseudo"

PSEUDOCODE = f"""Function Allow-Request(user, now):
    Read the times kept for user into log
    Drop from log every time that is {WINDOW} seconds old or older
    If the size of log ≥ limit:
        {REJECT}
        Return rejected
    Add now to log
    Write log back to the store
    Forward the request to the API
    Return allowed"""

FUNCTIONS = {"Allow-Request": f"Decides one request. At most {LIMIT} requests per user in any {WINDOW} seconds, measured back from this moment."}
NAMES = [
    ("user", "Who is asking: the limit is per user."),
    ("now", "The time the request arrives, in seconds."),
    ("limit", f"How many requests a user may make in any {WINDOW} seconds: {LIMIT} here."),
    ("log", f"The times of this user's requests that were let through and are still less than {WINDOW} seconds old."),
]
CONSTANTS = {"limit": (LIMIT, "If the size of log ≥ limit")}
SECTIONS = [
    ("recent", "What happened lately", "Function Allow-Request", "Drop from log", "The user's recent request times, with the old ones dropped."),
    ("decide", "Decide", "If the size of log", "Return rejected", "As many recent requests as the limit: refuse."),
    ("record", "Remember this one", "Add now", "Return allowed", "Its time joins the log; the API serves it."),
]
STORE_LABEL, NOTES_LABEL = "times kept per user", "the times"

INTRO = (f"The fixed window let a user have {2 * LIMIT} requests in a few seconds across a window's edge, because it counts by the clock's windows, "
         f"not by the last {WINDOW} seconds. This version measures the last {WINDOW} seconds exactly.")
LEAPS = [
    {"step": "edge", "title": "Measure back from now, not from the clock",
     "problem": f"A window that starts when the clock says so forgets everything at its edge: the requests at seconds 6, 8 and 9 are gone at second {WINDOW}.",
     "insight": f"Keep the time of each request. The question becomes “how many of this user's times are less than {WINDOW} seconds old?”, and the window slides with every request."},
    {"step": "slide", "title": "Forget on the way in",
     "problem": "Times that are too old must leave the log, but nothing runs between requests to remove them.",
     "insight": "Drop the old times at the start of every request, before counting. The log is cleaned by the very requests that read it."},
]
STEPS = {
    "edge": ("Across the old window's edge", "ada sends three requests late in one clock window and one early in the next. bob sends one in between: his log is his own."),
    "slide": ("The window slides", "Time passes. Watch a time leave ada's log, and a request get through because of it, while bob's log goes its own way."),
}
LEAVES_OPEN = (f"The store keeps one time per request: with a limit of 10,000 an hour, that is up to 10,000 numbers per user. "
               "The next scene gets close to the same answer with two counters.")
LEAPS.append(on_redis.LEAP)
STEPS["redis"] = on_redis.STEP
PARTS = [
    ("edge", [("ada", 6), ("ada", 8), ("ada", 9), ("bob", 10), ("ada", 11)]),
    ("slide", [("ada", 13), ("bob", 14), ("ada", 16), ("ada", 17)]),
]


def allow_request(store: dict, sim: Sim, user: str, now: int) -> bool:
    sim.begin(user, now, "Function Allow-Request")
    sim.emit("Function Allow-Request", f"{user} sends request {sim.request['n']} at t = {now} s.", flow_in=1)
    log = list(store.get(user, []))
    sim.emit("Read the times kept", f"The store holds {fmt(log) if log else 'no times'} for {user}.", sets={"log": log}, say=f"log {fmt(log)}", active=user, flow_store=1)
    old = [t for t in log if now - t >= WINDOW]
    log = [t for t in log if now - t < WINDOW]
    sim.emit("Drop from log", (f"{' and '.join(f't = {t} s' for t in old)} {'is' if len(old) == 1 else 'are'} {WINDOW} seconds old or older at t = {now} s: dropped. "
                               if old else f"Every time is newer than t = {now - WINDOW} s: nothing to drop. ")
             + f"What is left happened in the last {WINDOW} seconds.", sets={"log": log}, say=f"log {fmt(log)}", active=user)

    if len(log) >= LIMIT:
        sim.emit("If the size of log", f"{len(log)} ≥ {LIMIT}: {user} has had {LIMIT} requests in the last {WINDOW} seconds, whatever the clock's windows say.", say=f"{len(log)} of {LIMIT}", active=user)
        sim.decide(False)
        sim.emit(REJECT, f"{user} gets “429 Too Many Requests”.", verdict="rejected", active=user, flow_reject=1)
        sim.emit("Return rejected", f"Nothing was written. {user} can try again when the oldest time, t = {log[0]} s, is {WINDOW} seconds old: at t = {log[0] + WINDOW} s.", verdict="rejected", active=user)
        return False
    sim.emit("If the size of log", f"{len(log)} < {LIMIT}: there is room.", say=f"{len(log)} of {LIMIT}", active=user)
    log.append(now)
    sim.emit("Add now", f"This request's own time joins the log: {fmt(log)}.", sets={"log": log}, say=f"log {fmt(log)}", active=user)
    store[user] = log
    sim.emit("Write log back", f"The store now holds {fmt(log)} for {user}: one number per request it let through.", say=f"log {fmt(log)}", active=user, flow_store=1)
    sim.decide(True)
    sim.emit("Forward the request", f"The API serves {user}'s request.", verdict="allowed", active=user, flow_api=1)
    sim.emit("Return allowed", f"Allowed: {len(log)} of {LIMIT} in the last {WINDOW} seconds.", verdict="allowed", active=user)
    return True


def run() -> dict:
    store: dict = {}
    view = lambda: (list(store), [len(v) for v in store.values()], ["t = " + ", ".join(map(str, v)) for v in store.values()])
    sim = Sim(PSEUDOCODE, [n for n, _ in NAMES], view, CONSTANTS)
    out = run_parts(sim, PARTS, lambda e: allow_request(store, sim, *e))
    # A last step plays the same mechanism as it is written for Redis, on its own code and its own run.
    frames, decisions = on_redis.run_part()
    out["frames"]["redis"], out["files"], out["redis_decisions"] = frames, {"redis": on_redis.ID}, decisions
    rc.fields(sim.frames)
    rc.fields(frames)
    return out


# ── The playground: the scene's first step, the log's arithmetic as two charts under sliders ──

_N = 16                                   # requests in the playground's stream
_LIMITS = [1, 2, 3, 4, 5]
_STARTS = [1, 3, 5, 7, 9]                 # when the first request comes
EXPLORE_LINE = "If the size of log ≥ limit"


def simulate(gap, limit: int, start: int) -> dict:
    """One stream of requests through a sliding window log: who gets in."""
    log, ok_at, no_at = [], [], []
    for now in pg.stream(_N, gap, start):
        log = [t for t in log if now - t < WINDOW]
        if len(log) >= limit:
            no_at.append(now)
        else:
            log.append(now)
            ok_at.append(now)
    return {"gap": gap, "limit": limit, "start": start, "okAt": pg.pad(ok_at, _N), "noAt": pg.pad(no_at, _N), "okCount": len(ok_at), "noCount": len(no_at)}


#: The playground's data table: one row per setting of the three sliders, in the order `_ROW` counts them.
PLAY = [simulate(g, l, s) for g in pg.GAPS for l in _LIMITS for s in _STARTS]
_ROW = f"({pg.GAP_INDEX} * {len(_LIMITS) * len(_STARTS)} + (limit - 1) * {len(_STARTS)} + (start - 1) / 2)"
_COL, _AT = pg.table("slidingPlay", _ROW)
_SUM = lambda term: "(" + " + ".join(term(_AT("okAt", i)) for i in range(_N)) + ")"
#: The size of the log at `t`: the logged times less than ten seconds old. And, for contrast, what a fixed window's counter would say.
_SIZE = lambda t: _SUM(lambda at: f"({at} > {t} - {WINDOW}) * ({at} <= {t})")
_CLOCK = lambda t: _SUM(lambda at: f"({at} >= {WINDOW} * floor({t} / {WINDOW})) * ({at} <= {t})")


def explore(file_id: str, line: int) -> dict:
    """The learner sets how fast requests arrive, the limit, and when the stream begins."""
    timeline = {
        "id": "timeline", "type": "chart", "origin": pg.TIMELINE_AT[0], "size": [pg.TIMELINE_AT[1], 2.6], "xDomain": [0, pg.T1], "yDomain": [-0.5, 2.5],
        "axes": [{"ticks": 5, "title": "time (s)"}, {"ticks": 4, "labels": ["to the API", "arriving", f"last {WINDOW} s"]}],
        "intervals": [
            {"label": f"the last {WINDOW} seconds", "color": pg.GREEN, "opacity": 0.7, "countExpr": "1", "startExpr": f"max(tnow - {WINDOW}, 0)", "endExpr": "tnow", "lane": 2},
            # A logged time is lit while it is inside the last ten seconds: those are what the log's size counts.
            pg.marks(f"arrives, logged (lit: in the last {WINDOW} s)", "#6c7f8f", _COL("okCount"), _AT("okAt", "i"), 1,
                     highlightExpr=f"({_AT('okAt', 'i')} > tnow - {WINDOW}) and ({_AT('okAt', 'i')} <= tnow)"),
            pg.marks("arrives, refused (log full)", pg.RED, _COL("noCount"), _AT("noAt", "i"), 1),
            pg.marks("reaches the API, at once", pg.GREEN, _COL("okCount"), _AT("okAt", "i"), 0),
            pg.window_edges(WINDOW, 1, 2.9),
            pg.now_line(1, 2.9),
        ],
        "series": pg.window_edge_labels(WINDOW, 2.35),
    }
    size, clock = _SIZE("tnow"), _CLOCK("tnow")
    curve = {
        "id": "size-curve", "type": "chart", "origin": pg.CURVE_AT[0], "size": pg.CURVE_AT[1], "xDomain": [0, pg.T1], "yDomain": [0, max(_LIMITS) + 2],
        "axes": [{"ticks": 5, "title": "time (s)"}, {"ticks": 6, "title": "requests counted"}],
        "series": [
            *pg.window_edge_lines(WINDOW, max(_LIMITS) + 2),
            pg.line("clock", "a fixed window's counter, for contrast", pg.AMBER, _CLOCK),
            pg.line("size", f"the log: times under {WINDOW} s old", pg.GREEN, _SIZE),
            pg.dot("size-now", "now", pg.GREEN, size, f"concat('log ', {pg.fixed(size, 0)})"),
        ],
        "hlines": [{"yExpr": "limit", "color": pg.RED, "width": 2}],
        "bands": [{"loExpr": "limit", "hi": max(_LIMITS) + 2, "color": pg.RED, "opacity": 0.1}],
    }
    say = (f"$\\text{{cutoff}} = t - {WINDOW} = {pg.live(f'tnow - {WINDOW}')}$ s at $t = {pg.live('tnow')}$ s\n\n"
           f"$\\text{{size}} = $ the logged times after the cutoff $= {pg.live(size)}$ (limit ${pg.live('limit')}$)\n\n"
           f"A request is logged only while $\\text{{size}} < \\text{{limit}}$, and each time leaves the count exactly {WINDOW} s after it came, so the count never "
           f"passes the limit over any {WINDOW} seconds. The price: up to $\\text{{limit}} = {pg.live('limit')}$ stored times per user.")
    return pg.step(
        file_id, line, "The math of the sliding window log", "Move the sliders: how fast requests arrive, the limit, and when the stream begins.",
        [pg.TIME_SLIDER, pg.GAP_SLIDER,
         {"id": "limit", "label": f"limit: requests in any {WINDOW} seconds", "min": _LIMITS[0], "max": _LIMITS[-1], "step": 1, "default": LIMIT},
         {"id": "start", "label": "First request at t (seconds)", "min": _STARTS[0], "max": _STARTS[-1], "step": 2, "default": 7}],
        ("A step to play in, before the run: sixteen requests arrive a fixed gap apart. Sliders set that gap, the limit, when the first request comes, and a "
         "time t to read values at. The top chart is time: the last ten seconds as a bar that follows t, each request as it arrives (white when logged, red "
         "when refused) and when it reaches the API. The bottom chart is the size of the log, the times less than ten seconds old, against the limit as a red "
         "line, with a fixed window's counter drawn for contrast. Ask the learner to predict before they move a slider: can the green line ever pass the red "
         "one? When does a refused user get in again, and why exactly then? Where do the two lines part, and which is right?"),
        ("The log, live", say), [timeline, curve])


# ── The run's charts: the size of every user's log over time, bound to the trace ──

VIEW = rc.VIEW


def timeline(col, frames: list[dict]) -> list[dict]:
    """The size of a user's log at `t`: their logged times less than ten seconds old."""
    size = lambda at, t: rc.total(lambda i: f"({at('OkAt', i)} > {t} - {WINDOW}) * ({at('OkAt', i)} <= {t})")
    return rc.charts(col, frames, value=size, title="size of each user's log", top=LIMIT + 2, ok="logged",
                     lines=[{"y": LIMIT, "color": rc.RED, "width": 2}], bands=[{"lo": LIMIT, "hi": LIMIT + 2, "color": rc.RED, "opacity": 0.1}])
