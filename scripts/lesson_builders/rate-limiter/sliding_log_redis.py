"""The sliding window log on Redis: a sorted set per user, with each request's time as its score."""
from common import LIMIT, REJECT, WINDOW, Sim, fmt

ID, TITLE = "sliding-log-redis", "Sliding window log on Redis"
PATH = "rate_limiter/sliding_window_log.redis.pseudo"

PSEUDOCODE = f"""Function Allow-Request(user, now):
    logKey ← the key of user's sorted set of request times
    cutoff ← now - {WINDOW}
    // Drop members scored -inf to cutoff: too old.
    [REDIS] ZREMRANGEBYSCORE logKey -inf cutoff
    // How many members are left.
    count ← [REDIS] ZCARD logKey
    If count ≥ limit:
        {REJECT}
        Return rejected
    // Add it: score and member are its time.
    [REDIS] ZADD logKey now now
    // Delete the set after {WINDOW} idle seconds.
    [REDIS] EXPIRE logKey {WINDOW}
    Forward the request to the API
    Return allowed"""

FUNCTIONS = {"Allow-Request": f"The sliding window log, with Redis doing the dropping and the counting. At most {LIMIT} requests per user in any {WINDOW} seconds."}
NAMES = [
    ("user", "Who is asking: the limit is per user."),
    ("now", "The time the request arrives, in seconds."),
    ("limit", f"How many requests a user may make in any {WINDOW} seconds: {LIMIT} here."),
    ("logKey", "The key (name) of this user's sorted set in Redis. Each member is one request; its score is the time it came."),
    ("cutoff", f"The oldest time that still counts is just after this: anything scored at or below it is {WINDOW} seconds old or older."),
    ("count", f"How many members the set has after the old ones were dropped: the requests of the last {WINDOW} seconds."),
]
CONSTANTS = {"limit": (LIMIT, "If count ≥ limit")}
SECTIONS = [
    ("recent", "Drop the old, count the rest", "Function Allow-Request", "count ← [REDIS] ZCARD", "Redis removes the times that are too old and counts what is left."),
    ("decide", "Decide", "If count ≥ limit", "Return rejected", "As many recent requests as the limit: refuse."),
    ("record", "Remember this one", "// Add it: score and member", "Return allowed", "Add its time to the set, keep the set from living forever, forward."),
]
STORE_LABEL, NOTES_LABEL = "members in each sorted set", "their scores"
NOTES = [("REDIS ZREMRANGEBYSCORE", f"`ZREMRANGEBYSCORE` (Redis): removes every member whose score lies in a range. The scores are request times, so one command drops everything older than {WINDOW} seconds, however many there are, without reading the set."),
         ("REDIS EXPIRE", "`EXPIRE` (Redis): gives the key a time to live. A user who stops sending leaves a set behind; this deletes it once nothing in it can count any more.")]
LEAP = {"step": "redis", "title": "Let the store's data structure do the work",
        "problem": "Read a list, drop the old times, count, append, write it back: five steps, and the whole list crosses the network twice on every request.",
        "insight": "Keep the times in a sorted set, scored by time. Dropping the old ones is one range command, counting is one command, adding is one command. Nothing is read back but a number. With several limiter servers these commands must still run as one unit, which the last scene is about."}
STEP = ("On Redis", "The same mechanism with a Redis sorted set. Hover a tag or a command to see what it does.")
EVENTS = [("ada", 1), ("ada", 2), ("ada", 3), ("ada", 5), ("ada", 12)]


def allow_request(store: dict, sim: Sim, user: str, now: int) -> bool:
    sim.begin(user, now, "Function Allow-Request")
    sim.emit("Function Allow-Request", f"{user} sends request {sim.request['n']} at t = {now} s.", flow_in=1)
    key = f"log:{user}"
    sim.emit("logKey ←", f"The key “{key}” names {user}'s sorted set in Redis.", sets={"logKey": key}, say=key, active=key)
    sim.emit("cutoff ←", f"{now} − {WINDOW} = {now - WINDOW}: a time scored {now - WINDOW} or less is too old to count.", sets={"cutoff": now - WINDOW}, say=f"cutoff {now - WINDOW}", active=key)
    members = store.setdefault(key, [])
    old = [t for t in members if t <= now - WINDOW]
    members[:] = [t for t in members if t > now - WINDOW]
    sim.emit("[REDIS] ZREMRANGEBYSCORE", f"Sent to Redis: ZREMRANGEBYSCORE {key} -inf {now - WINDOW}. " + (f"Redis removes the member{'s' if len(old) > 1 else ''} scored {fmt(old)[1:-1]}: {WINDOW} seconds old or older." if old
                                  else f"No member is scored {now - WINDOW} or less: nothing to remove.") + " One command, whatever the set's size.",
             say=f"{len(members)} left", active=key, flow_store=1)
    count = len(members)
    sim.emit("count ←", f"Sent to Redis: ZCARD {key}. " + f"Redis answers {count}: the size of the set. The members themselves stay in Redis.", sets={"count": count}, say=f"count {count} of {LIMIT}", active=key, flow_store=1)
    if count >= LIMIT:
        sim.emit("If count ≥ limit", f"{count} ≥ {LIMIT}: {user} has had {LIMIT} requests in the last {WINDOW} seconds.", say=f"count {count} of {LIMIT}", active=key)
        sim.decide(False)
        sim.emit(REJECT, f"{user} gets “429 Too Many Requests”.", verdict="rejected", active=key, flow_reject=1)
        sim.emit("Return rejected", "Nothing was added to the set.", verdict="rejected", active=key)
        return False
    sim.emit("If count ≥ limit", f"{count} < {LIMIT}: there is room.", say=f"count {count} of {LIMIT}", active=key)
    members.append(now)
    sim.emit("[REDIS] ZADD", f"Sent to Redis: ZADD {key} {now} {now}. " + f"A member scored {now} joins the set: {fmt(members)}.", say=f"{len(members)} members", active=key, flow_store=1)
    sim.emit("[REDIS] EXPIRE", f"Sent to Redis: EXPIRE {key} {WINDOW}. " + f"If {user} sends nothing more, Redis deletes the whole set at t = {now + WINDOW} s.", say=f"{len(members)} members", active=key, flow_store=1)
    sim.decide(True)
    sim.emit("Forward the request", f"The API serves {user}'s request.", verdict="allowed", active=key, flow_api=1)
    sim.emit("Return allowed", f"Allowed: {len(members)} of {LIMIT} in the last {WINDOW} seconds.", verdict="allowed", active=key)
    return True


def run_part():
    store: dict = {}
    view = lambda: (list(store), [len(v) for v in store.values()], ["scores " + ", ".join(map(str, v)) if v else "empty" for v in store.values()])
    sim = Sim(PSEUDOCODE, [n for n, _ in NAMES], view, CONSTANTS)
    return sim.frames, [(u, t, allow_request(store, sim, u, t)) for u, t in EVENTS]
