"""A fixed-window rate limiter, run for real, and the trace of what it did.

The lesson shows PSEUDOCODE; this module is the Python that actually executes when the lesson is built. Every frame
it records names the pseudocode line that describes what just happened (found by the line's text, never a number),
with the state the simulation really held at that moment. The pseudocode is never run, and the Python is never shown.

The two need not look alike: `CounterStore` drops expired keys on its own clock, which the pseudocode states as one
line ("Set the key to expire …") and the learner sees as counters disappearing.
"""

LIMIT = 3      # requests a user may make in one window
WINDOW = 10    # seconds in a window

PSEUDOCODE = """Procedure Allow-Request(user, now):
    window ← the 10-second window that `now` falls in
    key ← (user, window)
    READ the counter for key into count       // 0 when nobody has counted yet
    If count ≥ limit:
        Reject the request with "429 Too Many Requests"
        Return rejected
    INCREMENT the counter for key
    If this is the key's first request:
        Set the key to expire when its window ends
    Forward the request to the API
    Return allowed"""


def line_of(text: str) -> int:
    """The 1-based pseudocode line holding `text`: exactly one line must."""
    found = [i + 1 for i, line in enumerate(PSEUDOCODE.split("\n")) if text in line]
    if len(found) != 1:
        raise ValueError(f"{text!r} names {len(found)} pseudocode lines")
    return found[0]


class CounterStore:
    """The limiter's only state: a counter per key, each with the time it expires (a key-value store with TTLs)."""

    def __init__(self):
        self.counters: dict[tuple[str, int], int] = {}
        self.expires: dict[tuple[str, int], int] = {}

    def drop_expired(self, now: int) -> list[tuple[str, int]]:
        gone = [key for key, at in self.expires.items() if at <= now]
        for key in gone:
            del self.counters[key], self.expires[key]
        return gone

    def read(self, key) -> int:
        return self.counters.get(key, 0)

    def increment(self, key) -> int:
        self.counters[key] = self.counters.get(key, 0) + 1
        return self.counters[key]

    def expire_at(self, key, at: int) -> None:
        self.expires[key] = at


def key_text(key) -> str:
    return f"{key[0]} · window {key[1]}"


class Recorder:
    """The trace: one frame per thing the limiter did, each a snapshot of what the scene draws."""

    def __init__(self, store: CounterStore):
        self.store, self.frames = store, []
        self.log, self.log_ok = [], []       # every request so far, and whether it got through
        self.allowed = self.rejected = 0
        self.request = dict(n=0, user="", now=0)

    def emit(self, text, message, *, window=None, key=None, count=None, verdict="", flow_in=0, flow_store=0, flow_api=0,
             flow_reject=0):
        store, r = self.store, self.request
        keys = list(store.counters)
        self.frames.append({
            "line": line_of(text), "message": message,
            "request": r["n"], "user": r["user"], "now": r["now"],
            "window": -1 if window is None else window,
            "count": -1 if count is None else count,
            "verdict": verdict,
            # What each block of the diagram says now.
            "clientText": f"{r['user']} · t = {r['now']} s",
            "limiterText": (f"{verdict}" if verdict else f"count {count} of {LIMIT}" if count is not None
                            else key_text(key) if key is not None else f"window {window}" if window is not None else "…"),
            "apiText": f"served {self.allowed} · refused {self.rejected}",
            "storeText": f"{len(keys)} key{'' if len(keys) == 1 else 's'}",
            "flow_in": flow_in, "flow_store": flow_store, "flow_api": flow_api, "flow_reject": flow_reject,
            # The store, entry by entry.
            "keys": [f"{k[0]} · w{k[1]}" for k in keys], "counts": [store.counters[k] for k in keys],
            "ttl": [f"until {store.expires[k]} s" if k in store.expires else "no expiry" for k in keys],
            "active": keys.index(key) if key in store.counters else -1,
            "log": list(self.log), "logOk": list(self.log_ok),
            "allowed": self.allowed, "rejected": self.rejected,
        })


def allow_request(store: CounterStore, user: str, now: int, rec: Recorder) -> bool:
    """One request through the limiter. The comments name what a server would really do."""
    rec.request = dict(n=rec.request["n"] + 1, user=user, now=now)
    gone = store.drop_expired(now)   # the store's own clock: nothing the limiter asks for
    forgot = f" The store has dropped {' and '.join(key_text(k) for k in gone)}: {'its window is' if len(gone) == 1 else 'their windows are'} over." if gone else ""
    rec.emit("Procedure Allow-Request", f"{user} sends request {rec.request['n']} at t = {now} s.{forgot}", flow_in=1)

    window = now // WINDOW
    rec.emit("window ←", f"t = {now} s falls in window {window} (seconds {window * WINDOW} to {(window + 1) * WINDOW - 1}). "
             "The window is all the limiter needs to know about time.", window=window)

    key = (user, window)
    rec.emit("key ←", f"The key names one user in one window: “{key_text(key)}”. "
             "Another user, or the same user in another window, is another counter.", window=window, key=key)

    count = store.read(key)
    rec.emit("READ the counter", f"The store holds {count} for “{key_text(key)}”" + ("." if key in store.counters else ": no such key, so 0."),
             window=window, key=key, count=count, flow_store=1)

    if count >= LIMIT:
        rec.emit("If count ≥ limit", f"{count} ≥ {LIMIT}: {user} has used this window's allowance.", window=window, key=key, count=count)
        rec.rejected += 1
        rec.log.append(f"{user} {now}s")
        rec.log_ok.append(0)
        rec.emit("Reject the request", f"{user} gets “429 Too Many Requests”. The API never sees this request.",
                 window=window, key=key, count=count, verdict="rejected", flow_reject=1)
        rec.emit("Return rejected", f"Nothing was written: a rejected request costs the store one read and does not count. "
                 f"{user} can try again in window {window + 1}, from t = {(window + 1) * WINDOW} s.", window=window, key=key, count=count, verdict="rejected")
        return False
    rec.emit("If count ≥ limit", f"{count} < {LIMIT}: there is room for this request.", window=window, key=key, count=count)

    first = key not in store.counters
    count = store.increment(key)
    rec.emit("INCREMENT the counter", f"“{key_text(key)}” is now {count}. Counted before it is forwarded, so the next request already sees it.",
             window=window, key=key, count=count, flow_store=1)

    rec.emit("If this is the key's first request", f"Count {count}: " + ("this request created the key." if first else "the key already existed, and already has its expiry."),
             window=window, key=key, count=count)
    if first:
        store.expire_at(key, (window + 1) * WINDOW)
        rec.emit("Set the key to expire", f"The store will delete “{key_text(key)}” at t = {(window + 1) * WINDOW} s, when window {window} ends. "
                 "Nobody has to clean up after a window.", window=window, key=key, count=count, flow_store=1)

    rec.allowed += 1
    rec.log.append(f"{user} {now}s")
    rec.log_ok.append(1)
    rec.emit("Forward the request", f"The API serves {user}'s request.", window=window, key=key, count=count, verdict="allowed", flow_api=1)
    rec.emit("Return allowed", f"Allowed: {user} has used {count} of {LIMIT} in window {window}.", window=window, key=key, count=count, verdict="allowed")
    return True


#: The example, in three parts that one run goes through in order (the store and the log carry over).
PARTS = [
    ("count", [("ada", 1), ("ada", 3), ("bob", 4)]),
    ("limit", [("ada", 5), ("ada", 6), ("ada", 8), ("bob", 9)]),
    ("forget", [("ada", 11), ("ada", 12)]),
]


def run() -> dict:
    """Runs the example: {'frames': {part: [frame, …]}, 'decisions': [(user, now, allowed), …]}."""
    store = CounterStore()
    rec = Recorder(store)
    frames, decisions = {}, []
    for part, requests in PARTS:
        start = len(rec.frames)
        for user, now in requests:
            decisions.append((user, now, allow_request(store, user, now, rec)))
        frames[part] = rec.frames[start:]
    return {"frames": frames, "decisions": decisions}
