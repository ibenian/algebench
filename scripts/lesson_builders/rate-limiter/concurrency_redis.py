"""The concurrency limit on Redis: each request in flight is a member of a sorted set, scored by its deadline."""
from common import REJECT, Sim

ID, TITLE = "concurrency-redis", "Concurrency limit on Redis"
PATH = "rate_limiter/concurrency_limit.redis.pseudo"
LIMIT, TIMEOUT = 2, 10

PSEUDOCODE = f"""Function Start-Request(user, id, now):
    slotsKey ← the key of user's sorted set of requests in flight
    // Drop members scored -inf to now: lapsed slots.
    [REDIS] ZREMRANGEBYSCORE slotsKey -inf now
    // How many requests are still in flight.
    active ← [REDIS] ZCARD slotsKey
    If active ≥ limit:
        {REJECT}
        Return rejected
    deadline ← now + timeout
    // Take a slot: score = deadline, member = id.
    [REDIS] ZADD slotsKey deadline id
    Forward the request to the API
    Return allowed

Function Finish-Request(user, id):
    slotsKey ← the key of the same sorted set, for user
    // Give this request's slot back.
    [REDIS] ZREM slotsKey id"""

FUNCTIONS = {
    "Start-Request": f"Decides one request when it arrives. At most {LIMIT} of a user's requests in flight, and a slot is never held for more than {TIMEOUT} seconds.",
    "Finish-Request": "Runs when a request ends normally, and gives its slot back at once.",
}
NAMES = [
    ("user", "Who is asking: the limit is per user."),
    ("id", "A unique name for this request, so its own slot can be found and removed."),
    ("now", "The time the request arrives, in seconds."),
    ("limit", f"How many of a user's requests may be in flight at once: {LIMIT} here."),
    ("timeout", f"The longest a request may hold a slot: {TIMEOUT} seconds. After that the slot counts as free, whatever happened to the request."),
    ("slotsKey", "The key (name) of this user's sorted set in Redis. Each member is a request in flight; its score is the time its slot runs out."),
    ("active", "How many of this user's requests are in flight, after the slots that ran out were dropped."),
    ("deadline", f"When this request's slot runs out if it never says it finished: {TIMEOUT} seconds from now."),
]
CONSTANTS = {"limit": (LIMIT, "If active ≥ limit"), "timeout": (TIMEOUT, "deadline ←")}
SECTIONS = [
    ("start", "When a request starts", "Function Start-Request", "Return allowed", "Drop the slots that ran out, count the rest, and take a slot with a deadline."),
    ("finish", "When a request ends", "Function Finish-Request", "[REDIS] ZREM slotsKey", "Remove this request's own slot."),
]
STORE_LABEL, NOTES_LABEL = "requests in flight", "slot runs out at"
NOTES = [("REDIS ZREM", "`ZREM` (Redis): removes a member from a sorted set. Here it gives one request's slot back by name, so a request that finishes late cannot free someone else's slot."),
         ("REDIS ZREMRANGEBYSCORE", "`ZREMRANGEBYSCORE` (Redis): removes every member whose score lies in a range. The scores are deadlines, so this drops every slot whose time has run out: the requests that never said they finished.")]
LEAP = {"step": "redis", "title": "A slot must be able to expire",
        "problem": "A request that crashes, or whose server dies, never calls Finish-Request. A plain counter stays one too high for good, and after enough crashes the user is locked out.",
        "insight": "Store each request in flight by name, with the time its slot runs out. Starting a request first drops the slots past their deadline, so a lost request frees its slot by itself. Finishing removes that one request by name."}
STEP = ("On Redis", "The same limit, with slots that expire. One request here never finishes: watch what happens to its slot.")
#: (kind, user, now, request id). r2 never finishes.
EVENTS = [("start", "ada", 1, "r1"), ("start", "ada", 2, "r2"), ("start", "ada", 3, "r3"), ("finish", "ada", 4, "r1"), ("start", "ada", 5, "r4"),
          ("finish", "ada", 8, "r4"), ("start", "ada", 9, "r5"), ("start", "ada", 10, "r6"), ("start", "ada", 13, "r7")]


def handle(store: dict, sim: Sim, kind: str, user: str, now: int, rid: str):
    key = f"flying:{user}"
    if kind == "finish":
        sim.begin(user, now, "Function Finish-Request", {"user": user, "id": rid})
        sim.request["n"] -= 1
        sim.emit("Function Finish-Request", f"At t = {now} s the API finishes {user}'s request {rid}.", say=f"{rid} done", active=key, flow_api=1)
        sim.emit("the same sorted set", f"The key “{key}” names {user}'s sorted set in Redis.", sets={"slotsKey": key}, say=key, active=key)
        store[key].pop(rid, None)
        sim.emit("[REDIS] ZREM slotsKey", f"Sent to Redis: ZREM {key} {rid}. " + f"{rid} leaves the set: {len(store[key])} in flight.", say=f"{len(store[key])} in flight", active=key, flow_store=1)
        return None
    sim.begin(user, now, "Function Start-Request", {"user": user, "id": rid, "now": now})
    sim.emit("Function Start-Request", f"{user} sends request {rid} at t = {now} s.", flow_in=1)
    sim.emit("requests in flight", f"The key “{key}” names {user}'s sorted set in Redis.", sets={"slotsKey": key}, say=key, active=key)
    slots = store.setdefault(key, {})
    late = [r for r, at in slots.items() if at <= now]
    for r in late:
        del slots[r]
    sim.emit("[REDIS] ZREMRANGEBYSCORE", f"Sent to Redis: ZREMRANGEBYSCORE {key} -inf {now}. " + (f"{' and '.join(late)} had a deadline of t = {now} s or earlier and never finished: Redis drops {'it' if len(late) == 1 else 'them'}. The slot is free again."
                                  if late else f"No slot's deadline is t = {now} s or earlier: nothing to drop."), say=f"{len(slots)} in flight", active=key, flow_store=1)
    active = len(slots)
    sim.emit("active ← [REDIS] ZCARD", f"Sent to Redis: ZCARD {key}. " + f"Redis answers {active}" + (f": {', '.join(slots)}." if active else "."), sets={"active": active}, say=f"{active} in flight", active=key, flow_store=1)
    if active >= LIMIT:
        sim.emit("If active ≥ limit", f"{active} ≥ {LIMIT}: both slots are taken.", say=f"{active} of {LIMIT}", active=key)
        sim.decide(False, rid, f"{now} s")
        sim.emit(REJECT, f"{user} gets “429 Too Many Requests”.", verdict="rejected", active=key, flow_reject=1)
        sim.emit("Return rejected", "Nothing was added.", verdict="rejected", active=key)
        return False
    sim.emit("If active ≥ limit", f"{active} < {LIMIT}: a slot is free.", say=f"{active} of {LIMIT}", active=key)
    sim.emit("deadline ←", f"{now} + {TIMEOUT} = {now + TIMEOUT}: the latest this request may hold its slot.", sets={"deadline": now + TIMEOUT}, say=f"deadline {now + TIMEOUT}", active=key)
    slots[rid] = now + TIMEOUT
    sim.emit("[REDIS] ZADD", f"Sent to Redis: ZADD {key} {now + TIMEOUT} {rid}. " + f"{rid} takes a slot until t = {now + TIMEOUT} s at the latest.", say=f"{len(slots)} in flight", active=key, flow_store=1)
    sim.decide(True, rid, f"{now} s")
    sim.emit("Forward the request", f"The API starts work on {rid}.", verdict="allowed", active=key, flow_api=1)
    sim.emit("Return allowed", f"Allowed. The slot is {rid}'s until it finishes, or until t = {now + TIMEOUT} s.", verdict="allowed", active=key)
    return True


def run_part(Flights=None):
    """The run; `Flights` (concurrency.py) watches who is in flight, for the run's charts."""
    store: dict = {}
    flights = Flights(lambda: {key.split(":")[1]: list(slots) for key, slots in store.items()}) if Flights else None

    def view():
        if flights:
            flights.snap()
        return (list(store), [len(v) for v in store.values()], [", ".join(f"{r}→{at}" for r, at in v.items()) or "none" for v in store.values()])

    sim = Sim(PSEUDOCODE, [n for n, _ in NAMES], view, CONSTANTS)
    if flights:
        flights.sim = sim
    decisions = [(*e, handle(store, sim, *e)) for e in EVENTS]
    if flights:
        flights.fields(sim.frames)
    return sim.frames, decisions
