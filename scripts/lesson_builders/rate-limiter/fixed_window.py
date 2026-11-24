"""Fixed window: one counter per user per window of time."""
import playground as pg
import runcharts as rc
from common import LIMIT, REJECT, WINDOW, Sim, run_parts

ID, TITLE = "fixed-window", "Fixed window"
DESCRIPTION = "Count each user's requests in fixed windows of time."
PATH = "rate_limiter/fixed_window.pseudo"

PSEUDOCODE = f"""Function Allow-Request(user, now):
    window ← the {WINDOW}-second window that now falls in
    key ← (user, window)
    Read the counter for key into count
    If count ≥ limit:
        {REJECT}
        Return rejected
    Increment the counter for key
    If this is the key's first request:
        Set the key to expire when its window ends
    Forward the request to the API
    Return allowed"""

FUNCTIONS = {"Allow-Request": f"Decides one request: let it through to the API, or refuse it. At most {LIMIT} requests per user in each {WINDOW}-second window."}
NAMES = [
    ("user", "Who is asking: the limit is per user."),
    ("now", "The time the request arrives, in seconds."),
    ("limit", f"How many requests a user may make per window: {LIMIT} here."),
    ("window", f"Which {WINDOW}-second stretch of time `now` is in: 0 for seconds 0 to {WINDOW - 1}, 1 for {WINDOW} to {2 * WINDOW - 1}, and so on."),
    ("key", "The name of one counter in the store: one user in one window."),
    ("count", "How many of this user's requests were let through in this window so far: 0 when the store has no such key yet."),
]
CONSTANTS = {"limit": (LIMIT, "If count ≥ limit")}
SECTIONS = [
    ("which-counter", "Which counter", "Function Allow-Request", "key ←", "The window the time falls in, and the key for this user in it."),
    ("decide", "Decide before counting", "Read the counter", "Return rejected", "Read the count; at the limit, refuse and stop, writing nothing."),
    ("count", "Count, and let it expire", "Increment the counter", "Set the key to expire", "Count this request; a new key is told when to disappear."),
    ("forward", "Let it through", "Forward the request", "Return allowed", "The API serves the request."),
]
STORE_LABEL, NOTES_LABEL = "counters", "expiry"

INTRO = (f"A rate limiter stands in front of an API and decides, for every request, whether to let it through or refuse it with HTTP 429. The rule in every scene of this "
         f"lesson: **at most {LIMIT} requests per user in {WINDOW} seconds**. This first version cuts time into fixed {WINDOW}-second windows and counts.")
LEAPS = [
    {"step": "count", "title": "Cut time into windows, and count per window",
     "problem": "To know whether a user is over the limit you would have to remember when each of their requests came.",
     "insight": "Cut time into fixed windows and keep one number per user per window. The window is part of the key, so an old window's requests stop counting without anyone looking at them again."},
    {"step": "limit", "title": "Decide before you count",
     "problem": "If every request is counted first and checked after, a client that keeps retrying pushes its own counter up while it is being refused.",
     "insight": "Read the counter and decide first. Only a request that is let through is counted, so a refusal costs one read and changes nothing."},
    {"step": "forget", "title": "Let the store forget",
     "problem": "One counter per user per window is a new key every ten seconds for every user: the store fills with counters nobody will read again.",
     "insight": "Give each key an expiry at the end of its own window when it is created. The store deletes it, and the limiter never has to clean up."},
]
STEPS = {
    "count": ("Count each user in each window", "Three requests arrive. Watch which counter each one touches."),
    "limit": ("Reach the limit", "ada keeps sending. Watch what a refused request does to the store."),
    "forget": ("A new window", "Time passes into the next window. Watch what happens to the old counters."),
}
LEAVES_OPEN = (f"A user can send {LIMIT} requests at the end of one window and {LIMIT} more at the start of the next: {2 * LIMIT} in a few seconds, "
               "twice the limit. The next scene counts the last ten seconds exactly.")
PARTS = [
    ("count", [("ada", 1), ("ada", 3), ("bob", 4)]),
    ("limit", [("ada", 5), ("ada", 6), ("ada", 8), ("bob", 9)]),
    ("forget", [("ada", 11), ("ada", 12)]),
]


class CounterStore:
    """A counter per key, each with the time it expires (a key-value store with TTLs)."""

    def __init__(self):
        self.counters, self.expires = {}, {}

    def drop_expired(self, now):
        gone = [key for key, at in self.expires.items() if at <= now]
        for key in gone:
            del self.counters[key], self.expires[key]
        return gone

    def read(self, key):
        return self.counters.get(key, 0)

    def increment(self, key):
        self.counters[key] = self.counters.get(key, 0) + 1
        return self.counters[key]

    def view(self):
        keys = list(self.counters)
        return ([key_text(k) for k in keys], [self.counters[k] for k in keys],
                [f"until {self.expires[k]} s" if k in self.expires else "no expiry" for k in keys])


def key_text(key) -> str:
    return f"{key[0]} · w{key[1]}"


def allow_request(store: CounterStore, sim: Sim, user: str, now: int) -> bool:
    sim.begin(user, now, "Function Allow-Request")
    gone = store.drop_expired(now)   # the store's own clock: nothing the limiter asks for
    forgot = f" The store has dropped {' and '.join(key_text(k) for k in gone)}: {'its window is' if len(gone) == 1 else 'their windows are'} over." if gone else ""
    sim.emit("Function Allow-Request", f"{user} sends request {sim.request['n']} at t = {now} s.{forgot}", flow_in=1)

    window = now // WINDOW
    sim.emit("window ←", f"t = {now} s falls in window {window} (seconds {window * WINDOW} to {(window + 1) * WINDOW - 1}). "
             "The window is all the limiter needs to know about time.", sets={"window": window}, say=f"window {window}")
    key = (user, window)
    name = key_text(key)
    sim.emit("key ←", f"The key names one user in one window: “{name}”. Another user, or the same user in another window, is another counter.",
             sets={"key": key}, say=name, active=name)
    count = store.read(key)
    held = f"The store holds {count} for “{name}”" + ("." if key in store.counters else ": no such key, so 0.")
    sim.emit("Read the counter", held, sets={"count": count}, say=f"count {count} of {LIMIT}", active=name, flow_store=1)

    if count >= LIMIT:
        sim.emit("If count ≥ limit", f"{count} ≥ {LIMIT}: {user} has used this window's allowance.", say=f"count {count} of {LIMIT}", active=name)
        sim.decide(False)
        sim.emit(REJECT, f"{user} gets “429 Too Many Requests”. The API never sees this request.", verdict="rejected", active=name, flow_reject=1)
        sim.emit("Return rejected", f"Nothing was written: a rejected request costs the store one read and does not count. "
                 f"{user} can try again in window {window + 1}, from t = {(window + 1) * WINDOW} s.", verdict="rejected", active=name)
        return False
    sim.emit("If count ≥ limit", f"{count} < {LIMIT}: there is room for this request.", say=f"count {count} of {LIMIT}", active=name)

    first = key not in store.counters
    count = store.increment(key)
    sim.emit("Increment the counter", f"“{name}” is now {count}. Counted before it is forwarded, so the next request already sees it.",
             sets={"count": count}, say=f"count {count} of {LIMIT}", active=name, flow_store=1)
    sim.emit("If this is the key's first request", f"Count {count}: " + ("this request created the key." if first else "the key already existed, and already has its expiry."),
             say=f"count {count} of {LIMIT}", active=name)
    if first:
        store.expires[key] = (window + 1) * WINDOW
        sim.emit("Set the key to expire", f"The store will delete “{name}” at t = {(window + 1) * WINDOW} s, when window {window} ends. "
                 "Nobody has to clean up after a window.", say=f"count {count} of {LIMIT}", active=name, flow_store=1)
    sim.decide(True)
    sim.emit("Forward the request", f"The API serves {user}'s request.", verdict="allowed", active=name, flow_api=1)
    sim.emit("Return allowed", f"Allowed: {user} has used {count} of {LIMIT} in window {window}.", verdict="allowed", active=name)
    return True


def run() -> dict:
    store = CounterStore()
    sim = Sim(PSEUDOCODE, [n for n, _ in NAMES], store.view, CONSTANTS)
    out = run_parts(sim, PARTS, lambda e: allow_request(store, sim, *e))
    rc.fields(sim.frames)
    return out


# ── The playground: the scene's first step, the counter's arithmetic as two charts under sliders ──

_N = 16                                   # requests in the playground's stream
_LIMITS = [1, 2, 3, 4, 5]
_STARTS = [1, 3, 5, 7, 9]                 # when the first request comes: how late in its window the stream begins
EXPLORE_LINE = "If count ≥ limit"


def simulate(gap, limit: int, start: int) -> dict:
    """One stream of requests through a fixed-window counter: who gets in."""
    seen, ok_at, no_at = {}, [], []
    for now in pg.stream(_N, gap, start):
        window = now // WINDOW
        if seen.get(window, 0) >= limit:
            no_at.append(now)
        else:
            seen[window] = seen.get(window, 0) + 1
            ok_at.append(now)
    return {"gap": gap, "limit": limit, "start": start, "okAt": pg.pad(ok_at, _N), "noAt": pg.pad(no_at, _N), "okCount": len(ok_at), "noCount": len(no_at)}


#: The playground's data table: one row per setting of the three sliders, in the order `_ROW` counts them.
PLAY = [simulate(g, l, s) for g in pg.GAPS for l in _LIMITS for s in _STARTS]
_ROW = f"({pg.GAP_INDEX} * {len(_LIMITS) * len(_STARTS)} + (limit - 1) * {len(_STARTS)} + (start - 1) / 2)"
_COL, _AT = pg.table("fixedPlay", _ROW)
_SUM = lambda term: "(" + " + ".join(term(_AT("okAt", i)) for i in range(_N)) + ")"
#: The counter of the clock window `t` is in, as it stands at `t`; and the requests really let through in the ten seconds up to `t`.
_COUNTER = lambda t: _SUM(lambda at: f"({at} >= {WINDOW} * floor({t} / {WINDOW})) * ({at} <= {t})")
_RECENT = lambda t: _SUM(lambda at: f"({at} > {t} - {WINDOW}) * ({at} <= {t})")


def explore(file_id: str, line: int) -> dict:
    """The learner sets how fast requests arrive, the limit, and how late in a window the stream begins."""
    timeline = {
        "id": "timeline", "type": "chart", "origin": pg.TIMELINE_AT[0], "size": [pg.TIMELINE_AT[1], 2.6], "xDomain": [0, pg.T1], "yDomain": [-0.5, 2.5],
        "axes": [{"ticks": 5, "title": "time (s)"}, {"ticks": 4, "labels": ["to the API", "arriving", "windows"]}],
        "intervals": [
            {"id": "windows", "label": "the clock's windows", "color": pg.PALE, "opacity": 0.25, "start": [0.06, WINDOW + 0.06], "end": [WINDOW - 0.06, 2 * WINDOW - 0.06], "lane": 2},
            pg.marks("arrives, counted", pg.WHITE, _COL("okCount"), _AT("okAt", "i"), 1),
            pg.marks("arrives, refused (window full)", pg.RED, _COL("noCount"), _AT("noAt", "i"), 1),
            pg.marks("reaches the API, at once", pg.GREEN, _COL("okCount"), _AT("okAt", "i"), 0),
            pg.window_edges(WINDOW, 1, 2.9),
            pg.now_line(1, 2.9),
        ],
        "series": pg.window_edge_labels(WINDOW, 2.35),
    }
    counter, recent = _COUNTER("tnow"), _RECENT("tnow")
    curve = {
        "id": "count-curve", "type": "chart", "origin": pg.CURVE_AT[0], "size": pg.CURVE_AT[1], "xDomain": [0, pg.T1], "yDomain": [0, 2 * max(_LIMITS) + 1],
        "axes": [{"ticks": 5, "title": "time (s)"}, {"ticks": 6, "title": "requests let through"}],
        "series": [
            *pg.window_edge_lines(WINDOW, 2 * max(_LIMITS) + 1),
            pg.line("recent", f"really, in the last {WINDOW} s", pg.GREEN, _RECENT),
            pg.line("counter", "the window's counter", pg.AMBER, _COUNTER),
            pg.dot("recent-now", "now", pg.GREEN, recent, None),
            pg.dot("counter-now", "now", pg.AMBER, counter, f"concat('counter ', {pg.fixed(counter, 0)}, ', last {WINDOW} s ', {pg.fixed(recent, 0)})"),
        ],
        "hlines": [{"yExpr": "limit", "color": pg.RED, "width": 2}],
        "bands": [{"loExpr": "limit", "hi": 2 * max(_LIMITS) + 1, "color": pg.RED, "opacity": 0.1}],
    }
    say = (f"$\\text{{window}} = \\left\\lfloor \\dfrac{{t}}{{{WINDOW}}} \\right\\rfloor = {pg.live(f'floor(tnow / {WINDOW})')}$ at $t = {pg.live('tnow')}$ s, "
           f"and its counter stands at ${pg.live(counter)}$ (limit ${pg.live('limit')}$)\n\n"
           f"Requests really let through in the last {WINDOW} s: ${pg.live(recent)}$\n\n"
           f"The counter starts from 0 at every window's edge, so a user can have $\\text{{limit}}$ at the end of one window and $\\text{{limit}}$ at the start "
           f"of the next: up to $2 \\times \\text{{limit}} = {pg.live('2 * limit')}$ within moments.")
    return pg.step(
        file_id, line, "The math of the fixed window", "Move the sliders: how fast requests arrive, the limit, and when in its window the stream begins.",
        [pg.TIME_SLIDER, pg.GAP_SLIDER,
         {"id": "limit", "label": f"limit: requests per {WINDOW}-second window", "min": _LIMITS[0], "max": _LIMITS[-1], "step": 1, "default": LIMIT},
         {"id": "start", "label": "First request at t (seconds)", "min": _STARTS[0], "max": _STARTS[-1], "step": 2, "default": 7}],
        ("A step to play in, before the run: sixteen requests arrive a fixed gap apart. Sliders set that gap, the limit, when the first request comes (how "
         "late in its window), and a time t to read values at. The top chart is time: the clock's two windows, each request as it arrives (white when "
         "counted, red when refused) and when it reaches the API. The bottom chart compares the window's counter (it climbs to the limit, then drops to 0 at "
         "the window's edge) with the requests really let through in the last ten seconds, with the limit as a red line. Ask the learner to predict before "
         "they move a slider: where is the green line above the limit, and why? What start time makes it worst? What would a limiter have to remember to "
         "keep the green line under the red one?"),
        ("The window's counter, live", say), [timeline, curve])


# ── The run's charts: every user's counter over time, bound to the trace ──

VIEW = rc.VIEW


def timeline(col, frames: list[dict]) -> list[dict]:
    """A user's counter is the requests of theirs let through in the clock window `t` is in, up to `t`."""
    counter = lambda at, t: rc.total(lambda i: f"({at('OkAt', i)} >= {WINDOW} * floor({t} / {WINDOW})) * ({at('OkAt', i)} <= {t})")
    return rc.charts(col, frames, value=counter, title="each user's counter for the current window", top=LIMIT + 2, ok="counted",
                     lines=[{"y": LIMIT, "color": rc.RED, "width": 2}], bands=[{"lo": LIMIT, "hi": LIMIT + 2, "color": rc.RED, "opacity": 0.1}],
                     more=pg.window_edge_lines(WINDOW, LIMIT + 2))
