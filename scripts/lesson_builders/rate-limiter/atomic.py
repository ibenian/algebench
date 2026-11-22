"""Two limiter servers, one store: the read-then-write race, and the atomic increment that removes it."""
import fixed_window
from common import LIMIT, REJECT, WINDOW, Sim

ID, TITLE = "atomic", "Two servers: an atomic increment"
DESCRIPTION = "Two limiter servers share the store. Reading and then writing lets both pass the last request; one atomic step does not."
PATH = "rate_limiter/atomic_increment.pseudo"

PSEUDOCODE = f"""Function Allow-Request(user, now):
    window ← the {WINDOW}-second window that now falls in
    counterKey ← (user, window)
    // Add one and get the new value, in one step.
    count ← [REDIS] INCR counterKey
    If count = 1:
        // A new counter: delete it {WINDOW} seconds from now.
        [REDIS] EXPIRE counterKey {WINDOW}
    If count > limit:
        {REJECT}
        Return rejected
    Forward the request to the API
    Return allowed"""

FUNCTIONS = {"Allow-Request": f"Decides one request, safely on any number of servers. At most {LIMIT} requests per user in each {WINDOW}-second window."}
NAMES = [
    ("user", "Who is asking: the limit is per user."),
    ("now", "The time the request arrives, in seconds."),
    ("limit", f"How many requests a user may make per window: {LIMIT} here."),
    ("window", f"Which {WINDOW}-second stretch of time `now` is in."),
    ("counterKey", "The name of one counter in Redis: one user in one window."),
    ("count", "The counter's value after this request was added to it: the store adds one and answers in a single step."),
]
CONSTANTS = {"limit": (LIMIT, "If count > limit")}
SECTIONS = [
    ("which-counter", "Which counter", "Function Allow-Request", "counterKey ←", "The window and the key, as in the fixed window."),
    ("count-first", "Count in one step", "// Add one and get", "[REDIS] EXPIRE", "Add one and learn the new value at once; a new key gets its expiry."),
    ("decide", "Decide from the new value", "If count > limit", "Return allowed", "Past the limit: refuse. Otherwise forward."),
]
STORE_LABEL, NOTES_LABEL = "counters", "expiry"
#: The lesson's own word on a command, in place of the shared catalogue's: why it matters here.
NOTES = [("REDIS INCR", "`INCR` (Redis): adds one to the counter and returns the new value as a single step. Redis runs one command at a time, so two servers that send it at the same moment are given two different numbers. That is the whole fix.")]

INTRO = ("Real limiters run on several servers that share one store. The first scene's limiter reads the counter, decides, and then writes: three "
         "steps. Here two servers run those steps at the same moment.")
LEAPS = [
    {"step": "race", "title": "Read, decide, write is not one step",
     "problem": "Each server's logic is correct alone, yet together they let one request too many through.",
     "insight": "Between one server's read and its write, the other reads the same old value. Both see room for one more, and both take it. The steps are right; it is the gap between them that is wrong."},
    {"step": "atomic", "title": "Let the store count",
     "problem": "The limiter cannot stop another server from reading in between: it does not know the others exist.",
     "insight": "Ask the store to add one and return the new value as a single step that nothing can come between. Each server gets a different number, so exactly one of them is the request past the limit. The price: a refused request is counted too."},
]
STEPS = {
    "race": ("The race", "The counter stands at 2. Two requests reach servers A and B at the same moment, and each runs the fixed-window function."),
    "atomic": ("One atomic step", "First one request alone, then the same two at once, with the store doing the counting."),
}
LEAVES_OPEN = ("The atomic version counts before it decides, so refused requests push the counter up: the opposite of the first scene's “decide before you "
               "count”. When that matters, the read, the decision and the write are sent to the store together as one script that it runs without interruption.")

#: The example: two requests to warm the counter up to 2, then two at the same moment on servers A and B.
WARM_UP = [("ada", 1), ("ada", 2)]
SAME_MOMENT = [("A", "ada", 3), ("B", "ada", 3)]


class Shared:
    """One store, a recorder per code file, and a context per server: whose turn it is decides whose values show."""

    def __init__(self, source, names, constants):
        self.store = fixed_window.CounterStore()
        self.sim = Sim(source, names, self.store.view, constants)
        self.contexts: dict[str, dict] = {}
        self.server = "A"

    def switch(self, server: str, user: str, now: int, n: int):
        """Makes `server` the one acting: its own request and its own values."""
        sim = self.sim
        if server not in self.contexts:
            sim.begin(user, now, "Function Allow-Request")
            self.contexts[server] = dict(values=sim.values, set_on=sim.set_on, request=dict(n=n, user=user, now=now))
        ctx = self.contexts[server]
        sim.values, sim.set_on, sim.request = ctx["values"], ctx["set_on"], ctx["request"]
        self.server = server

    def emit(self, text, message, **kw):
        s = self.server
        flows = {f: kw.pop(f, 0) for f in ("flow_in", "flow_store", "flow_api", "flow_reject")}
        extra = {"server": s, "serverText": f"server {s} is running",
                 "aText": (kw.get("verdict") or kw.get("say", "…")) if s == "A" else self.last.get("A", "…"),
                 "bText": (kw.get("verdict") or kw.get("say", "…")) if s == "B" else self.last.get("B", "…"),
                 **{f"{f}_{x}": (v if x == s.lower() else 0) for f, v in flows.items() for x in "ab"}}
        self.last[s] = kw.get("verdict") or kw.get("say", "…")
        self.sim.emit(text, f"Server {s}: {message}", extra=extra, **flows, **kw)

    last: dict = {}


def warm_up(shared: Shared, skip: int = 0):
    """Ordinary requests through server A, without frames, so the example starts with the counter at 2."""
    for user, now in WARM_UP[skip:]:
        key = (user, now // WINDOW)
        if key not in shared.store.counters:
            shared.store.expires[key] = (now // WINDOW + 1) * WINDOW
        shared.store.increment(key)
        shared.sim.decide(True, user, f"A · {now} s")
        shared.sim.request["n"] += 1


def race() -> tuple[list, list]:
    """The fixed-window function on two servers, their steps interleaved: read, read, decide, decide, write, write."""
    shared = Shared(fixed_window.PSEUDOCODE, [n for n, _ in fixed_window.NAMES], fixed_window.CONSTANTS)
    shared.last = {}
    warm_up(shared)
    store, name = shared.store, lambda key: fixed_window.key_text(key)
    state = {}
    def step(server, user, now, phase):
        shared.switch(server, user, now, 3 if server == "A" else 4)
        window = now // WINDOW
        key = (user, window)
        if phase == "arrive":
            shared.emit("Function Allow-Request", f"{user}'s request arrives at t = {now} s.", flow_in=1)
            shared.emit("window ←", f"window {window}.", sets={"window": window}, say=f"window {window}")
            shared.emit("key ←", f"key “{name(key)}”.", sets={"key": key}, say=name(key), active=name(key))
        elif phase == "read":
            count = store.read(key)
            state[server] = count
            shared.emit("Read the counter", f"reads {count}." + (" The other server has read the same value and has not written yet." if len(state) == 2 else ""),
                        sets={"count": count}, say=f"count {count} of {LIMIT}", active=name(key), flow_store=1)
        elif phase == "decide":
            shared.emit("If count ≥ limit", f"{state[server]} < {LIMIT}: by what it read, there is room for one more.", say=f"count {state[server]} of {LIMIT}", active=name(key))
        elif phase == "write":
            count = store.increment(key)
            shared.emit("Increment the counter", f"adds one: the counter is now {count}." + (f" That is {count - LIMIT} past the limit of {LIMIT}." if count > LIMIT else ""),
                        sets={"count": count}, say=f"count {count} of {LIMIT}", active=name(key), flow_store=1)
            shared.emit("If this is the key's first request", "the key already existed.", say=f"count {count} of {LIMIT}", active=name(key))
        else:
            shared.sim.decide(True, user, f"{server} · {now} s")
            shared.emit("Forward the request", f"forwards {user}'s request to the API.", verdict="allowed", active=name(key), flow_api=1)
            shared.emit("Return allowed", f"allowed. The API has now served {shared.sim.allowed} of {user}'s requests in this window; the limit is {LIMIT}.", verdict="allowed", active=name(key))
    for phase in ("arrive", "read", "decide", "write", "forward"):
        for server, user, now in SAME_MOMENT:
            step(server, user, now, phase)
    return shared.sim.frames, [(s, u, t, True) for s, u, t in SAME_MOMENT]


def atomic() -> tuple[list, list]:
    """The same two requests on the atomic function, interleaved the same way."""
    shared = Shared(PSEUDOCODE, [n for n, _ in NAMES], CONSTANTS)
    shared.last = {}
    store, name = shared.store, lambda key: fixed_window.key_text(key)
    state, decisions = {}, []
    # The window's first request, alone on server A: the one that creates the key and gives it its expiry.
    user, now = WARM_UP[0]
    key = (user, now // WINDOW)
    shared.switch("A", user, now, 1)
    shared.emit("Function Allow-Request", f"{user}'s first request of the window arrives at t = {now} s. No other server is busy.", flow_in=1)
    shared.emit("window ←", f"window {now // WINDOW}.", sets={"window": now // WINDOW}, say=f"window {now // WINDOW}")
    shared.emit("counterKey ←", f"key “{name(key)}”.", sets={"counterKey": key}, say=name(key))
    first = store.increment(key)
    shared.emit("[REDIS] INCR", f"sends INCR {name(key).replace(' · ', ':')}: the store adds one to a counter that did not exist and answers {first}.", sets={"count": first}, say=f"count {first} of {LIMIT}", active=name(key), flow_store=1)
    shared.emit("If count = 1", "1: this request created the key.", say=f"count {first} of {LIMIT}", active=name(key))
    store.expires[key] = now + WINDOW
    shared.emit("[REDIS] EXPIRE", f"sends EXPIRE {name(key).replace(' · ', ':')} {WINDOW}: the store will delete “{name(key)}” at t = {store.expires[key]} s.", say=f"count {first} of {LIMIT}", active=name(key), flow_store=1)
    shared.emit("If count > limit", f"{first} ≤ {LIMIT}: within the limit.", say=f"count {first} of {LIMIT}", active=name(key))
    shared.sim.decide(True, user, f"A · {now} s")
    shared.emit("Forward the request", f"forwards {user}'s request to the API.", verdict="allowed", active=name(key), flow_api=1)
    shared.emit("Return allowed", "allowed.", verdict="allowed", active=name(key))
    decisions.append(("A", user, now, True))
    shared.contexts.clear()
    shared.sim.request["n"] = 1
    warm_up(shared, skip=1)   # a second request, not shown: the counter stands at 2
    def step(server, user, now, phase):
        shared.switch(server, user, now, 3 if server == "A" else 4)
        window = now // WINDOW
        key = (user, window)
        if phase == "arrive":
            shared.emit("Function Allow-Request", f"{user}'s request arrives at t = {now} s.", flow_in=1)
            shared.emit("window ←", f"window {window}.", sets={"window": window}, say=f"window {window}")
            shared.emit("counterKey ←", f"key “{name(key)}”.", sets={"counterKey": key}, say=name(key), active=name(key))
        elif phase == "count":
            count = store.increment(key)
            state[server] = count
            shared.emit("[REDIS] INCR", f"sends INCR {name(key).replace(' · ', ':')}: the store adds one and answers {count}, in one step. No other server can have been given {count}.",
                        sets={"count": count}, say=f"count {count} of {LIMIT}", active=name(key), flow_store=1)
            shared.emit("If count = 1", f"{count} is not 1: the key already existed.", say=f"count {count} of {LIMIT}", active=name(key))
        else:
            count = state[server]
            if count > LIMIT:
                shared.emit("If count > limit", f"{count} > {LIMIT}: this request is the one past the limit.", say=f"count {count} of {LIMIT}", active=name(key))
                shared.sim.decide(False, user, f"{server} · {now} s")
                shared.emit(REJECT, f"{user} gets “429 Too Many Requests”.", verdict="rejected", active=name(key), flow_reject=1)
                shared.emit("Return rejected", f"refused. The counter stays at {store.read(key)}: this refusal was counted.", verdict="rejected", active=name(key))
                decisions.append((server, user, now, False))
            else:
                shared.emit("If count > limit", f"{count} ≤ {LIMIT}: within the limit.", say=f"count {count} of {LIMIT}", active=name(key))
                shared.sim.decide(True, user, f"{server} · {now} s")
                shared.emit("Forward the request", f"forwards {user}'s request to the API.", verdict="allowed", active=name(key), flow_api=1)
                shared.emit("Return allowed", f"allowed. The API has served {shared.sim.allowed} of {user}'s requests in this window: exactly the limit.", verdict="allowed", active=name(key))
                decisions.append((server, user, now, True))
    for phase in ("arrive", "count", "decide"):
        for server, user, now in SAME_MOMENT:
            step(server, user, now, phase)
    return shared.sim.frames, decisions


def run() -> dict:
    race_frames, race_decisions = race()
    atomic_frames, atomic_decisions = atomic()
    return {"frames": {"race": race_frames, "atomic": atomic_frames}, "decisions": race_decisions + atomic_decisions,
            # The race plays on the first scene's code; the fix on this scene's own.
            "files": {"race": fixed_window.ID, "atomic": ID}}
