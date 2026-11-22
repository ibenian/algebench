"""GCRA (generic cell rate algorithm): one stored time per user, the moment their next request is due."""
from common import REJECT, Sim, fmt, run_parts

ID, TITLE = "gcra", "One timestamp (GCRA)"
DESCRIPTION = "Keep a single time per user: when their next request is due."
PATH = "rate_limiter/gcra.pseudo"
INTERVAL = 3     # seconds between requests at the steady rate
TOLERANCE = 6    # how far ahead of schedule a user may run: two requests' worth

PSEUDOCODE = f"""Function Allow-Request(user, now):
    Read the time kept for user into due
    If due < now:
        due ← `now`
    If due - now > tolerance:
        {REJECT}
        Return rejected
    due ← due + `interval`
    Write due back to the store
    Forward the request to the API
    Return allowed"""

FUNCTIONS = {"Allow-Request": f"Decides one request. One request every {INTERVAL} seconds in the long run, with up to {TOLERANCE} seconds of running ahead allowed."}
NAMES = [
    ("user", "Who is asking: one stored time per user."),
    ("now", "The time the request arrives, in seconds."),
    ("interval", f"The time one request “costs” at the steady rate: {INTERVAL} seconds."),
    ("tolerance", f"How far ahead of schedule a user may be: {TOLERANCE} seconds. It sets the burst: {TOLERANCE // INTERVAL} extra requests at once."),
    ("due", "When this user's next request is due if they are keeping to the steady rate. Each accepted request pushes it one interval later."),
]
CONSTANTS = {"interval": (INTERVAL, "due ← due +"), "tolerance": (TOLERANCE, "If due - now > tolerance")}
SECTIONS = [
    ("schedule", "Where the schedule stands", "Function Allow-Request", "due ← `now`", "The time the next request is due; never in the past."),
    ("decide", "Too far ahead?", "If due - now > tolerance", "Return rejected", "Further ahead of schedule than the tolerance: refuse."),
    ("advance", "Push the schedule on", "due ← due +", "Return allowed", "The next one is due an interval later."),
]
STORE_LABEL, NOTES_LABEL = "next request due at", "ahead of now"

INTRO = ("A token bucket stores a level and a time, and refills from elapsed time. This version stores one number: the time the user's next request is due. "
         "It behaves like a token bucket and is what many production limiters actually run.")
LEAPS = [
    {"step": "schedule", "title": "A schedule instead of a level",
     "problem": "Tokens and a last-update time are two numbers that must be read, updated and written together.",
     "insight": "At the steady rate each request “uses up” one interval of time. Keep only the time the next request is due: an accepted request pushes it one interval later, and an idle user's due time simply falls into the past."},
    {"step": "ahead", "title": "Running ahead is the burst",
     "problem": "With only a due time, a strict schedule would refuse any request that comes before it is due: no bursts at all.",
     "insight": "Allow the user to be ahead of schedule by a tolerance. How far due is ahead of now is exactly how much burst they have used; past the tolerance, refuse."},
]
STEPS = {
    "schedule": ("The schedule moves on", "ada sends requests faster than one per interval. Watch her due time run ahead of now; bob has a schedule of his own."),
    "ahead": ("Too far ahead", "ada keeps going, then waits. Watch due − now against the tolerance."),
}
LEAVES_OPEN = ("Every version so far limits how often requests start. None knows how long they take: ten slow requests at once can sink a service that a "
               "rate limit says is fine. The next scene limits what is in flight.")
PARTS = [
    ("schedule", [("ada", 1), ("ada", 2), ("ada", 3), ("bob", 3)]),
    ("ahead", [("ada", 4), ("ada", 5), ("bob", 6), ("ada", 8), ("ada", 20)]),
]


def allow_request(store: dict, sim: Sim, user: str, now: int) -> bool:
    sim.begin(user, now, "Function Allow-Request")
    sim.emit("Function Allow-Request", f"{user} sends request {sim.request['n']} at t = {now} s.", flow_in=1)
    new = user not in store
    due = store.get(user, now)
    sim.emit("Read the time kept", (f"Nothing is kept for {user} yet: their first request is due now, t = {now} s." if new else f"{user}'s next request is due at t = {due} s."),
             sets={"due": due}, say=f"due {due} s", active=user, flow_store=1)
    if due < now:
        sim.emit("If due < now", f"{due} < {now}: the due time is in the past. {user} has been idle and is not behind on anything.", say=f"due {due} s", active=user)
        due = now
        sim.emit("due ← `now`", f"The schedule restarts from now: due = {now} s. Idle time is not saved up beyond this.", sets={"due": due}, say=f"due {due} s", active=user)
    else:
        sim.emit("If due < now", f"{due} ≥ {now}: the due time is not in the past.", say=f"due {due} s", active=user)
    ahead = due - now
    if ahead > TOLERANCE:
        sim.emit("If due - now > tolerance", f"{due} − {now} = {ahead} > {TOLERANCE}: {user} is further ahead of schedule than is allowed.", say=f"{ahead} s ahead", active=user)
        sim.decide(False)
        sim.emit(REJECT, f"{user} gets “429 Too Many Requests”.", verdict="rejected", active=user, flow_reject=1)
        sim.emit("Return rejected", f"Nothing was written: due stays {due} s. A request will be accepted from t = {due - TOLERANCE} s.", verdict="rejected", active=user)
        return False
    sim.emit("If due - now > tolerance", f"{due} − {now} = {ahead} ≤ {TOLERANCE}: within the tolerance.", say=f"{ahead} s ahead", active=user)
    due += INTERVAL
    sim.emit("due ← due +", f"This request uses one interval: the next is due at t = {due} s.", sets={"due": due}, say=f"due {due} s", active=user)
    store[user] = due
    sim.emit("Write due back", f"Saved: one number, {due}, is all the store keeps for {user}.", say=f"due {due} s", active=user, flow_store=1)
    sim.decide(True)
    sim.emit("Forward the request", f"The API serves {user}'s request.", verdict="allowed", active=user, flow_api=1)
    sim.emit("Return allowed", f"Allowed. {user} is now {due - now} s ahead of schedule.", verdict="allowed", active=user)
    return True


def run() -> dict:
    store: dict = {}
    sim = None
    def view():
        now = sim.request["now"] if sim else 0
        return (list(store), list(store.values()), [f"{max(0, d - now)} s ahead" for d in store.values()])
    sim = Sim(PSEUDOCODE, [n for n, _ in NAMES], view, CONSTANTS)
    return run_parts(sim, PARTS, lambda e: allow_request(store, sim, *e))
