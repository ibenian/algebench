"""The sliding window counter on Redis: both counters in one read, and a counter that outlives its own window."""
from fractions import Fraction

from common import LIMIT, REJECT, WINDOW, Sim, fmt

ID, TITLE = "sliding-counter-redis", "Sliding window counter on Redis"
PATH = "rate_limiter/sliding_window_counter.redis.pseudo"

PSEUDOCODE = f"""Function Allow-Request(user, now):
    window ← the {WINDOW}-second window that now falls in
    currentKey ← the key of the counter for (user, window)
    previousKey ← the key of the counter for (user, window - 1)
    // Read both counters in one round trip.
    current, previous ← [REDIS] MGET currentKey previousKey
    overlap ← the share of the previous window still inside the last {WINDOW} seconds
    estimate ← current + previous × overlap
    If estimate ≥ limit:
        {REJECT}
        Return rejected
    // Add one to this window's counter.
    [REDIS] INCR currentKey
    // Keep it for two windows: the next window reads it as previous.
    [REDIS] EXPIRE currentKey {2 * WINDOW}
    Forward the request to the API
    Return allowed"""

FUNCTIONS = {"Allow-Request": f"The sliding window counter, with Redis holding one counter per user per window. About {LIMIT} requests per user in any {WINDOW} seconds."}
NAMES = [
    ("user", "Who is asking: the limit is per user."),
    ("now", "The time the request arrives, in seconds."),
    ("limit", f"How many requests a user may make in any {WINDOW} seconds: {LIMIT} here."),
    ("window", f"Which {WINDOW}-second stretch of the clock now is in."),
    ("currentKey", "The key (name) of this window's counter for this user in Redis."),
    ("previousKey", "The key (name) of the counter for the window before it."),
    ("current", "This window's counter, as Redis holds it: 0 when the key does not exist yet."),
    ("previous", "The previous window's counter: 0 when that key has expired or never existed."),
    ("overlap", f"How much of the previous window still lies inside the last {WINDOW} seconds: 1 at the start of the current window, 0 at its end."),
    ("estimate", f"The estimated number of requests in the last {WINDOW} seconds: all of the current window's, and the overlapping share of the previous one's."),
]
CONSTANTS = {"limit": (LIMIT, "If estimate ≥ limit")}
SECTIONS = [
    ("two-counters", "Two keys, one read", "Function Allow-Request", "[REDIS] MGET", "Name both counters and read them together."),
    ("estimate", "Estimate the last ten seconds", "overlap ←", "estimate ←", "Weigh the previous window by how much of it still counts."),
    ("decide", "Decide, then count", "If estimate ≥ limit", "Return allowed", "Refuse at the limit; otherwise count in the current window, keep the counter two windows, and forward."),
]
STORE_LABEL, NOTES_LABEL = "counters in Redis", "expires at"
NOTES = [("REDIS MGET", "`MGET` (Redis): reads several keys in one command and returns their values in the same order, with nothing for a key that does not exist. "
                        "Both counters arrive in one round trip, read at the same instant."),
         ("REDIS EXPIRE", f"`EXPIRE` (Redis): gives the key a time to live. Here {2 * WINDOW} seconds, twice the window: the counter must still be there through the whole "
                          "next window, when it is read as the previous one.")]
LEAP = {"step": "redis", "title": "A counter must outlive its own window",
        "problem": "The fixed window let each counter expire when its window ended. This limiter needs that counter for one window more, as “previous”, and it "
                   "needs two counters on every request.",
        "insight": f"Read both keys with one command, and give each counter a life of two windows ({2 * WINDOW} seconds) instead of one. The read and the "
                   "increment are still two steps: with several servers a request can slip in between, which the last scene is about. Here the count is an "
                   "estimate anyway, so many systems accept that."}
STEP = ("On Redis", "The same estimate, from two counters in Redis read with one command. Hover a tag or a command to see what it does.")
EVENTS = [("ada", 6), ("ada", 8), ("ada", 9), ("ada", 11), ("ada", 12)]


def allow_request(store: dict, sim: Sim, user: str, now: int) -> bool:
    sim.begin(user, now, "Function Allow-Request")
    sim.emit("Function Allow-Request", f"{user} sends request {sim.request['n']} at t = {now} s.", flow_in=1)
    window = now // WINDOW
    sim.emit("window ←", f"t = {now} s is in window {window} (seconds {window * WINDOW} to {(window + 1) * WINDOW - 1}).", sets={"window": window}, say=f"window {window}")
    key, before = f"rate:{user}:w{window}", f"rate:{user}:w{window - 1}"
    sim.emit("currentKey ←", f"The key “{key}” names {user}'s counter for window {window}.", sets={"currentKey": key}, say=key, active=key)
    sim.emit("previousKey ←", f"The key “{before}” names the one for window {window - 1}.", sets={"previousKey": before}, say=before, active=before)
    # A key past its expiry is gone: Redis would answer nothing for it.
    for k in [k for k, (_, until) in store.items() if until <= now]:
        del store[k]
    current, previous = store.get(key, (0, 0))[0], store.get(before, (0, 0))[0]
    sim.emit("[REDIS] MGET", f"Sent to Redis: MGET {key} {before}. " + f"Redis answers {current if key in store else 'nothing'} and {previous if before in store else 'nothing'}"
             + ("." if key in store and before in store else ": a key that does not exist counts as 0."),
             sets={"current": current, "previous": previous}, say=f"{current} and {previous}", active=key, flow_store=1)
    overlap = 1 - Fraction(now % WINDOW, WINDOW)
    sim.emit("overlap ←", f"Of window {window - 1}, {fmt(overlap * WINDOW)} of its {WINDOW} seconds are still inside the last {WINDOW}: {fmt(overlap)}.", sets={"overlap": overlap}, say=f"overlap {fmt(overlap)}")
    estimate = current + previous * overlap
    sim.emit("estimate ←", f"{current} + {previous} × {fmt(overlap)} = {fmt(estimate)}.", sets={"estimate": estimate}, say=f"estimate {fmt(estimate)}")
    if estimate >= LIMIT:
        sim.emit("If estimate ≥ limit", f"{fmt(estimate)} ≥ {LIMIT}: over the limit by the estimate.", say=f"{fmt(estimate)} of {LIMIT}")
        sim.decide(False)
        sim.emit(REJECT, f"{user} gets “429 Too Many Requests”.", verdict="rejected", flow_reject=1)
        sim.emit("Return rejected", "Nothing was written to Redis: one read decided it.", verdict="rejected")
        return False
    sim.emit("If estimate ≥ limit", f"{fmt(estimate)} < {LIMIT}: there is room by the estimate.", say=f"{fmt(estimate)} of {LIMIT}")
    store[key] = (current + 1, store.get(key, (0, 0))[1])
    sim.emit("[REDIS] INCR", f"Sent to Redis: INCR {key}. " + f"The counter is now {current + 1}" + ("." if current else ": the key did not exist, so Redis started it from 0."),
             sets={"current": current + 1}, say=f"current {current + 1}", active=key, flow_store=1)
    store[key] = (current + 1, now + 2 * WINDOW)
    sim.emit("[REDIS] EXPIRE", f"Sent to Redis: EXPIRE {key} {2 * WINDOW}. " + f"Redis will delete it at t = {now + 2 * WINDOW} s, after window {window + 1} has had it as its previous counter.",
             say=f"current {current + 1}", active=key, flow_store=1)
    sim.decide(True)
    sim.emit("Forward the request", f"The API serves {user}'s request.", verdict="allowed", active=key, flow_api=1)
    sim.emit("Return allowed", f"Allowed, with an estimate of {fmt(estimate)} before it.", verdict="allowed", active=key)
    return True


def run_part():
    store: dict = {}      # key -> (count, the time Redis deletes it)
    view = lambda: (list(store), [count for count, _ in store.values()], [f"t = {until} s" for _, until in store.values()])
    sim = Sim(PSEUDOCODE, [n for n, _ in NAMES], view, CONSTANTS)
    return sim.frames, [(u, t, allow_request(store, sim, u, t)) for u, t in EVENTS]
