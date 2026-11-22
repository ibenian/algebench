"""Leaky bucket: requests wait in a bucket that drains at a steady rate; a full bucket overflows."""
from fractions import Fraction

from common import LIMIT, REJECT, Sim, fmt, run_parts

ID, TITLE = "leaky-bucket", "Leaky bucket"
DESCRIPTION = "Queue requests in a bucket that drains at a steady rate, so the API never sees a burst."
PATH = "rate_limiter/leaky_bucket.pseudo"
CAPACITY = LIMIT
INTERVAL = 2                  # seconds between two requests let out
RATE = Fraction(1, INTERVAL)  # requests drained per second

PSEUDOCODE = f"""Function Allow-Request(user, now):
    // One request out every interval, as requests per second.
    rate ← 1 ÷ interval
    Read the bucket for user into level and last
    level ← level - (now - last) × rate, but at least 0
    last ← now
    If level + 1 > capacity:
        Write the drained level and last back to the bucket
        {REJECT}
        Return rejected
    wait ← level / rate
    level ← level + 1
    Write the new level and last back to the bucket
    Forward the request to the API after wait seconds
    Return allowed"""

FUNCTIONS = {"Allow-Request": f"Decides one request. Accepted requests wait their turn: the bucket holds up to {CAPACITY} and lets one out every {fmt(1 / RATE)} seconds."}
NAMES = [
    ("user", "Who is asking: each user has their own bucket."),
    ("now", "The time the request arrives, in seconds."),
    ("interval", f"The time between two requests the bucket lets out: {INTERVAL} seconds here."),
    ("rate", f"How fast a bucket drains: one request per interval, {fmt(RATE)} requests a second here. It is the steady rate the API sees."),
    ("capacity", f"How many requests may wait in a bucket: {CAPACITY}. One more overflows."),
    ("level", "How full the bucket is: the requests still waiting ahead, counting a part-drained one as a fraction."),
    ("last", "When the bucket was last brought up to date."),
    ("wait", "How long this request waits before the API gets it: the time the requests ahead of it take to drain."),
]
CONSTANTS = {"interval": (INTERVAL, "rate ←"), "capacity": (CAPACITY, "If level + 1 > capacity")}
SECTIONS = [
    ("drain", "Bring the bucket up to date", "Function Allow-Request", "last ←", "Work out the drain rate, then take off what has drained since last time."),
    ("overflow", "Would it overflow?", "If level + 1 > capacity", "Return rejected", "No room for one more: refuse."),
    ("queue", "Take its place in line", "wait ←", "Return allowed", "It waits behind what is in the bucket, then goes through."),
]
STORE_LABEL, NOTES_LABEL = "level of each bucket", "last updated"

INTRO = ("The token bucket bounds a burst but still sends it through at once. This version turns the bucket around: requests go in, and they come out "
         f"at a fixed rate, one every {fmt(1 / RATE)} seconds, however fast they arrived.")
LEAPS = [
    {"step": "smooth", "title": "Delay, not just refuse",
     "problem": "A limiter that only says yes or no passes a burst straight on: three requests in a second are three calls to the API in a second.",
     "insight": "Hold accepted requests in a bucket that drains at a fixed rate. A request's wait is the time the ones ahead of it take to drain, so the API sees a steady stream whatever the arrivals look like."},
    {"step": "overflow", "title": "A full bucket overflows",
     "problem": "A queue that takes everything grows without bound, and a request that waits a minute is worse than a refusal.",
     "insight": "Give the bucket a capacity. A request that would overflow it is refused at once, which also bounds the longest wait: capacity ÷ rate."},
]
STEPS = {
    "smooth": ("A burst is smoothed", "ada sends three requests in three seconds. Watch the wait each one is given; bob, alone in his bucket, does not wait."),
    "overflow": ("The bucket overflows", "More arrive than drain. Watch the level reach the capacity."),
}
LEAVES_OPEN = ("A token bucket and a leaky bucket each keep two numbers per user and need a refill or drain computed from elapsed time. The next scene gets "
               "the same burst-then-steady behaviour from a single stored time.")
PARTS = [
    ("smooth", [("ada", 1), ("ada", 2), ("ada", 3), ("bob", 3)]),
    ("overflow", [("ada", 4), ("ada", 5), ("ada", 6), ("bob", 7), ("ada", 9)]),
]


def allow_request(store: dict, sim: Sim, user: str, now: int) -> bool:
    sim.begin(user, now, "Function Allow-Request")
    sim.emit("Function Allow-Request", f"{user} sends request {sim.request['n']} at t = {now} s.", flow_in=1)
    sim.emit("rate ←", f"One request every {INTERVAL} seconds is 1 ÷ {INTERVAL} = {fmt(RATE)} requests a second.", sets={"rate": RATE}, say=f"rate {fmt(RATE)}")
    new = user not in store
    level, last = store.get(user, (Fraction(0), now))
    sim.emit("Read the bucket", (f"{user} has no bucket yet: a new one starts empty." if new else f"{user}'s bucket: level {fmt(level)} as of t = {last} s."),
             sets={"level": level, "last": last}, say=f"level {fmt(level)}", active=user, flow_store=1)
    drained = (now - last) * RATE
    left = max(Fraction(0), level - drained)
    sim.emit("level ← level - (", f"{now - last} s since the last update × {fmt(RATE)} a second = {fmt(drained)} drained: {fmt(level)} − {fmt(drained)}"
             + (" would be below 0, so 0." if level - drained < 0 else f" = {fmt(left)}."), sets={"level": left}, say=f"level {fmt(left)}", active=user)
    level = left
    sim.emit("last ←", f"The bucket is now up to date as of t = {now} s.", sets={"last": now}, say=f"level {fmt(level)}", active=user)
    if level + 1 > CAPACITY:
        sim.emit("If level + 1 > capacity", f"{fmt(level)} + 1 = {fmt(level + 1)} > {CAPACITY}: one more would overflow.", say=f"level {fmt(level)}", active=user)
        store[user] = (level, now)
        sim.emit("Write the drained level", f"Saved: level {fmt(level)} as of t = {now} s. The draining is kept; the request is not added.", say=f"level {fmt(level)}", active=user, flow_store=1)
        sim.decide(False)
        sim.emit(REJECT, f"{user} gets “429 Too Many Requests” at once, instead of a long wait.", verdict="rejected", active=user, flow_reject=1)
        sim.emit("Return rejected", f"There will be room when the level is {CAPACITY - 1} or less: in {fmt((level - (CAPACITY - 1)) / RATE)} s.", verdict="rejected", active=user)
        return False
    sim.emit("If level + 1 > capacity", f"{fmt(level)} + 1 = {fmt(level + 1)} ≤ {CAPACITY}: there is room.", say=f"level {fmt(level)}", active=user)
    wait = level / RATE
    sim.emit("wait ←", f"{fmt(level)} ahead of it ÷ {fmt(RATE)} a second = {fmt(wait)} s to wait" + (": the bucket is empty, so it goes at once." if not wait else "."),
             sets={"wait": wait}, say=f"wait {fmt(wait)} s", active=user)
    level += 1
    sim.emit("level ← level + 1", f"This request takes its place: level {fmt(level)}.", sets={"level": level}, say=f"level {fmt(level)}", active=user)
    store[user] = (level, now)
    sim.emit("Write the new level", f"Saved: level {fmt(level)} as of t = {now} s.", say=f"level {fmt(level)}", active=user, flow_store=1)
    sim.decide(True, tag=f"{now} s" if not wait else f"{now}→{fmt(now + wait)} s")
    sim.emit("Forward the request", f"The API gets {user}'s request at t = {fmt(now + wait)} s" + (", " + fmt(wait) + " s after it arrived." if wait else ", as it arrives."),
             verdict="allowed", active=user, flow_api=1)
    sim.emit("Return allowed", f"Accepted. However they arrive, the API gets {user}'s requests at least {fmt(1 / RATE)} s apart.", verdict="allowed", active=user)
    return True


def run() -> dict:
    store: dict = {}
    view = lambda: (list(store), [round(float(level), 2) for level, _ in store.values()], [f"at {at} s" for _, at in store.values()])
    sim = Sim(PSEUDOCODE, [n for n, _ in NAMES], view, CONSTANTS)
    return run_parts(sim, PARTS, lambda e: allow_request(store, sim, *e))
