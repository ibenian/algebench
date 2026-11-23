"""Concurrency limit: cap how many of a user's requests are in flight, whatever their rate."""
import playground as pg
import concurrency_redis as on_redis
from common import REJECT, Sim, run_parts

ID, TITLE = "concurrency", "Concurrency limit"
DESCRIPTION = "Limit how many requests are in flight at once, not how many start per second."
PATH = "rate_limiter/concurrency_limit.pseudo"
LIMIT = 2   # requests in flight per user

PSEUDOCODE = f"""Function Start-Request(user):
    Read the number in flight for user into active
    If active ≥ limit:
        {REJECT}
        Return rejected
    Increment the number in flight for user
    Forward the request to the API
    Return allowed

Function Finish-Request(user):
    Decrement the number in flight for user"""

FUNCTIONS = {
    "Start-Request": f"Decides one request when it arrives. At most {LIMIT} of a user's requests may be in flight at once.",
    "Finish-Request": "Runs when a request ends, however it ends: answered, failed or timed out. It gives the slot back.",
}
NAMES = [
    ("user", "Who is asking: the limit is per user."),
    ("limit", f"How many of a user's requests may be in flight at once: {LIMIT} here."),
    ("active", "How many of this user's requests the API is working on right now."),
]
CONSTANTS = {"limit": (LIMIT, "If active ≥ limit")}
SECTIONS = [
    ("start", "When a request starts", "Function Start-Request", "Return allowed", "Refuse if the user already has the limit in flight; otherwise count it in and forward."),
    ("finish", "When a request ends", "Function Finish-Request", "Decrement the number in flight", "Count it out, so the slot is free again."),
]
STORE_LABEL, NOTES_LABEL = "in flight", "requests"

INTRO = ("A rate says how often requests may start. It says nothing about how long they run: a few slow requests can hold every worker of a service that "
         "is well inside its rate limit. This version limits the other quantity: how many are in flight.")
LEAPS = [
    {"step": "in-flight", "title": "Limit what is in flight, not what starts",
     "problem": "Requests per second is the wrong measure for a service whose requests take seconds: the load is how many it is working on at once.",
     "insight": "Count a request in when it starts and refuse when the count is at the limit. Time does not appear at all: the limit is on a number that goes up and down."},
    {"step": "release", "title": "Every way out must count down",
     "problem": "A counter that only goes up reaches the limit and stays there: the user is locked out for good.",
     "insight": "Count the request out when it ends, on every path: success, error, timeout, a dropped connection. A slot that is not given back is lost, which is why real systems also give each slot an expiry."},
]
STEPS = {
    "in-flight": ("Slots fill up", "ada starts three slow requests one after another, and bob one. None has finished yet."),
    "release": ("A slot comes back", "One request finishes. Watch what ada can do then."),
}
LEAVES_OPEN = ("Every scene so far had one limiter server. With two, each reads the store, decides, and writes, and their steps can interleave. "
               "The last scene shows what that breaks and how one atomic step fixes it.")
#: (kind, user, now, request id)
LEAPS.append(on_redis.LEAP)
STEPS["redis"] = on_redis.STEP
PARTS = [
    ("in-flight", [("start", "ada", 1, "r1"), ("start", "ada", 2, "r2"), ("start", "bob", 3, "b1"), ("start", "ada", 4, "r3")]),
    ("release", [("finish", "ada", 6, "r1"), ("start", "ada", 7, "r4"), ("finish", "bob", 8, "b1"), ("finish", "ada", 9, "r2")]),
]


def handle(store: dict, flying: dict, sim: Sim, kind: str, user: str, now: int, rid: str):
    if kind == "finish":
        sim.begin(user, now, "Function Finish-Request", {"user": user})
        sim.request["n"] -= 1   # an ending is not a new request
        sim.emit("Function Finish-Request", f"At t = {now} s the API finishes {user}'s request {rid}.", say=f"{rid} done", active=user, flow_api=1)
        store[user] -= 1
        flying[user].remove(rid)
        sim.emit("Decrement the number in flight", f"{user} now has {store[user]} in flight: a slot is free again.", say=f"{store[user]} in flight", active=user, flow_store=1)
        return None
    sim.begin(user, now, "Function Start-Request", {"user": user})
    sim.emit("Function Start-Request", f"{user} sends request {rid} at t = {now} s.", flow_in=1)
    active = store.get(user, 0)
    sim.emit("Read the number in flight", f"{user} has {active} request{'' if active == 1 else 's'} in flight" + (f": {', '.join(flying[user])}." if active else "."),
             sets={"active": active}, say=f"{active} in flight", active=user, flow_store=1)
    if active >= LIMIT:
        sim.emit("If active ≥ limit", f"{active} ≥ {LIMIT}: both of {user}'s slots are taken, however long ago those requests started.", say=f"{active} of {LIMIT}", active=user)
        sim.decide(False, rid, f"{now} s")
        sim.emit(REJECT, f"{user} gets “429 Too Many Requests”.", verdict="rejected", active=user, flow_reject=1)
        sim.emit("Return rejected", "Nothing was written. There is room again as soon as one request in flight ends, not at any fixed time.", verdict="rejected", active=user)
        return False
    sim.emit("If active ≥ limit", f"{active} < {LIMIT}: a slot is free.", say=f"{active} of {LIMIT}", active=user)
    store[user] = active + 1
    flying.setdefault(user, []).append(rid)
    sim.emit("Increment the number in flight", f"{rid} takes a slot: {user} has {active + 1} in flight.", sets={"active": active + 1}, say=f"{active + 1} in flight", active=user, flow_store=1)
    sim.decide(True, rid, f"{now} s")
    sim.emit("Forward the request", f"The API starts work on {rid}. It will take a while.", verdict="allowed", active=user, flow_api=1)
    sim.emit("Return allowed", f"Allowed. The slot stays taken until {rid} finishes.", verdict="allowed", active=user)
    return True


def run() -> dict:
    store, flying = {}, {}
    view = lambda: (list(store), list(store.values()), [", ".join(flying[u]) or "none" for u in store])
    sim = Sim(PSEUDOCODE, [n for n, _ in NAMES], view, CONSTANTS)
    out = run_parts(sim, PARTS, lambda e: handle(store, flying, sim, *e))
    # A last step plays the same mechanism as it is written for Redis, on its own code and its own run.
    frames, decisions = on_redis.run_part()
    out["frames"]["redis"], out["files"], out["redis_decisions"] = frames, {"redis": on_redis.ID}, decisions
    return out


# ── The playground: the scene's first step, the slots as two charts under sliders ──

_N = 12                                   # requests in the playground's stream, the first at t = 1 s
_DURATIONS = [1, 2, 3, 4, 5]              # seconds a request takes
_LIMITS = [1, 2, 3, 4, 5]
EXPLORE_LINE = "If active ≥ limit"


def simulate(gap, duration: int, limit: int) -> dict:
    """One stream of requests, each taking `duration` seconds: which get a slot, which slot, and when they finish."""
    busy = {}                             # slot -> when its request ends
    ok_at, end_at, slot_of, no_at = [], [], [], []
    for now in pg.stream(_N, gap):
        busy = {slot: end for slot, end in busy.items() if end > now}
        if len(busy) >= limit:
            no_at.append(now)
            continue
        slot = next(k for k in range(limit) if k not in busy)
        busy[slot] = now + duration
        ok_at.append(now)
        end_at.append(now + duration)
        slot_of.append(slot)
    return {"gap": gap, "duration": duration, "limit": limit, "okAt": pg.pad(ok_at, _N), "endAt": pg.pad(end_at, _N), "slot": slot_of + [0] * (_N - len(slot_of)),
            "noAt": pg.pad(no_at, _N), "okCount": len(ok_at), "noCount": len(no_at)}


#: The playground's data table: one row per setting of the three sliders, in the order `_ROW` counts them.
PLAY = [simulate(g, d, l) for g in pg.GAPS for d in _DURATIONS for l in _LIMITS]
_ROW = f"({pg.GAP_INDEX} * {len(_DURATIONS) * len(_LIMITS)} + (duration - 1) * {len(_LIMITS)} + (limit - 1))"
_COL, _AT = pg.table("concurrencyPlay", _ROW)
#: How many requests are in flight at `t`: started, not yet finished.
_ACTIVE = lambda t: "(" + " + ".join(f"({_AT('okAt', i)} <= {t}) * ({t} < {_AT('endAt', i)})" for i in range(_N)) + ")"


def explore(file_id: str, line: int) -> dict:
    """The learner sets how fast requests arrive, how long each takes, and how many may be in flight."""
    top = max(_LIMITS)
    timeline = {
        "id": "timeline", "type": "chart", "origin": [-6.4, 2.2, 0], "size": [pg.TIMELINE_AT[1], 3.4], "xDomain": [0, pg.T1], "yDomain": [-0.5, top + 0.5],
        "axes": [{"ticks": 5, "title": "time (s)"}, {"ticks": top + 2, "labels": [*[f"slot {k + 1}" for k in range(top)], "refused"]}],
        "intervals": [
            {"label": "in flight: holds its slot", "color": pg.BLUE, "opacity": 0.75, "thickness": 0.6, "countExpr": _COL("okCount"),
             "startExpr": _AT("okAt", "i"), "endExpr": _AT("endAt", "i"), "laneExpr": _AT("slot", "i")},
            pg.marks("refused (no free slot)", pg.RED, _COL("noCount"), _AT("noAt", "i"), top),
            pg.now_line(top / 2, top + 0.9),
        ],
    }
    active = _ACTIVE("tnow")
    curve = {
        "id": "active-curve", "type": "chart", "origin": [-6.4, -5.6, 0], "size": [11.4, 4.2], "xDomain": [0, pg.T1], "yDomain": [0, top + 1],
        "axes": [{"ticks": 5, "title": "time (s)"}, {"ticks": 6, "title": "requests in flight"}],
        "series": [
            pg.line("active", "in flight", pg.BLUE, _ACTIVE),
            pg.dot("active-now", "now", pg.WHITE, active, f"concat({pg.fixed(active, 0)}, ' in flight')"),
        ],
        "hlines": [{"yExpr": "limit", "color": pg.RED, "width": 2}],
    }
    say = (f"$\\text{{active}} = $ requests started and not yet finished $= {pg.live(active)}$ at $t = {pg.live('tnow')}$ s (limit ${pg.live('limit')}$)\n\n"
           f"A request is let in only while $\\text{{active}} < \\text{{limit}}$, and holds its slot for the ${pg.live('duration')}$ s it takes.\n\n"
           f"So however fast requests arrive, at most $\\dfrac{{\\text{{limit}}}}{{\\text{{duration}}}} = \\dfrac{{ {pg.live('limit')} }}{{ {pg.live('duration')} }} = "
           f"{pg.live('limit / duration')}$ a second get through. Time is not in the rule at all: only the count.")
    return pg.step(
        file_id, line, "The math of the concurrency limit", "Move the sliders: how fast requests arrive, how long each takes, and how many may be in flight.",
        [pg.TIME_SLIDER, pg.GAP_SLIDER,
         {"id": "duration", "label": "Seconds each request takes", "min": _DURATIONS[0], "max": _DURATIONS[-1], "step": 1, "default": 3},
         {"id": "limit", "label": "limit: requests in flight at once", "min": _LIMITS[0], "max": _LIMITS[-1], "step": 1, "default": LIMIT}],
        ("A step to play in, before the run: twelve requests arrive a fixed gap apart, from t = 1 s, each taking the same time. Sliders set that gap, how long "
         "a request takes, the limit on how many may be in flight, and a time t to read values at. The top chart shows each accepted request as a bar on the "
         "slot it holds, from start to finish, and the refused ones as red marks on the top row. The bottom chart is the number in flight over time, with the "
         "limit as a red line. Ask the learner to predict before they move a slider: with slow requests, how many get through per second whatever the "
         "arrival rate? What happens to a rate limit's promise when requests get slower? What would happen to a slot whose request never finishes?"),
        ("In flight, live", say), [timeline, curve])
