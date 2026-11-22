"""Sliding window counter: two fixed-window counters, the older one weighted by how much of it still counts."""
from fractions import Fraction

from common import LIMIT, REJECT, WINDOW, Sim, fmt, run_parts

ID, TITLE = "sliding-counter", "Sliding window counter"
DESCRIPTION = "Estimate the last ten seconds from the current window's counter and a share of the previous one's."
PATH = "rate_limiter/sliding_window_counter.pseudo"

PSEUDOCODE = f"""Function Allow-Request(user, now):
    window ← the {WINDOW}-second window `now` is in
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
PARTS = [
    ("weigh", [("ada", 6), ("ada", 8), ("bob", 9), ("ada", 9), ("ada", 11)]),
    ("approximate", [("ada", 12), ("ada", 13), ("ada", 16), ("ada", 17)]),
]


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


def run() -> dict:
    store: dict = {}
    view = lambda: ([f"{u} · w{w}" for u, w in store], list(store.values()), [f"s {w * WINDOW}–{(w + 1) * WINDOW - 1}" for _, w in store])
    sim = Sim(PSEUDOCODE, [n for n, _ in NAMES], view, CONSTANTS)
    return run_parts(sim, PARTS, lambda e: allow_request(store, sim, *e))
