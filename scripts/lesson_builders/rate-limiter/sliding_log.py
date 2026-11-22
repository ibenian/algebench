"""Sliding window log: remember when each request came, and count the last ten seconds exactly."""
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
    Add `now` to log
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
    ("record", "Remember this one", "Add `now`", "Return allowed", "Its time joins the log; the API serves it."),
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
    sim.emit("Add `now`", f"This request's own time joins the log: {fmt(log)}.", sets={"log": log}, say=f"log {fmt(log)}", active=user)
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
    return out
