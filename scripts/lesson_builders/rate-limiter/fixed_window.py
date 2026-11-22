"""Fixed window: one counter per user per window of time."""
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
    return run_parts(sim, PARTS, lambda e: allow_request(store, sim, *e))
