"""Concurrency limit: cap how many of a user's requests are in flight, whatever their rate."""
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
