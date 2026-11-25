"""Two limiter servers, one store: the read-then-write race, and the atomic increment that removes it."""
import fixed_window
from common import LIMIT, REJECT, WINDOW, Sim, code_derivation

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

# The fix as a code derivation (docs/code-derivations.md): the first scene's read-then-write pseudocode, rewritten a few lines at a
# time, ends as this scene's. Each step is (id, title, description, leap or None, [(old text, new text)]).
REWRITES = [
    ("count-first", "Count before you decide",
     "Move the increment above the decision and read the counter after it: the count now includes this request, so the test becomes "
     "count > limit. A refused request is counted too. It is still two commands, so another server's increment can land between them: "
     f"both may read {LIMIT + 1} and both refuse, one too few instead of one too many.",
     {"insight": "Decide on the value your own increment produced, not on a value read before it: then each request's own count tells it whether it is past the limit.",
      "reasoning": "Read, decide, write lets two servers read the same old value and both take the last place. Incrementing first means every request leaves its mark before anyone decides; what is left is to learn the value your own increment made.",
      "expertPrompt": "Replay the race and ask what each server should have decided on. Lead the learner to counting first, then ask what can still go wrong while the increment and the read are two commands.",
      "verification": "The learner can say why the test changes from count ≥ limit to count > limit, and what two servers can still both read.",
      "visualization": {"focus": "the value each server decides on, in the race chart", "scene": ID, "step": "race"}},
     [(f"""    Read the counter for key into count
    If count ≥ limit:
        {REJECT}
        Return rejected
    Increment the counter for key
    If this is the key's first request:
        Set the key to expire when its window ends
""", f"""    Increment the counter for key
    Read the counter for key into count
    If this is the key's first request:
        Set the key to expire when its window ends
    If count > limit:
        {REJECT}
        Return rejected
""")]),
    ("one-step", "Let the store add and answer in one step",
     "Replace the increment and the read with Redis INCR: it adds one and returns the new value as a single command. Redis runs one "
     "command at a time, so two servers that send it together get two different numbers, and exactly one of them is past the limit.",
     {"insight": "Make the increment and the read one indivisible operation in the store, which runs commands one at a time.",
      "reasoning": "A server cannot stop another from acting between two of its commands; it does not even know the others exist. The store sees every command, so only the store can put nothing in between.",
      "expertPrompt": "Ask who could guarantee that nothing happens between the increment and the read: a server, or the store every server talks to?",
      "verification": "The learner can say why two simultaneous INCRs on a counter at 2 return 3 and 4, never 4 and 4.",
      "visualization": {"focus": "INCR answering 3 and 4 in the race chart", "scene": ID, "step": "atomic"}},
     [("    Increment the counter for key\n    Read the counter for key into count\n",
       "    // Add one and get the new value, in one step.\n    count ← [REDIS] INCR key\n")]),
    ("first-from-count", "The answer says whether the key is new",
     "INCR on a key that does not exist creates it at 0 and adds one, so an answer of 1 means this request created the counter. "
     "No separate check is needed.",
     None,
     [("    If this is the key's first request:", "    If count = 1:")]),
    ("expire", "Let the store forget the counter",
     f"Give a new counter an expiry in Redis: EXPIRE deletes the key {WINDOW} seconds after its first request, so old windows clean "
     "themselves up. The key names its window, so a counter that outlives its window is never read again.",
     None,
     [("        Set the key to expire when its window ends", f"        // A new counter: delete it {WINDOW} seconds from now.\n        [REDIS] EXPIRE key {WINDOW}")]),
    ("rename", "Name the key for what it holds",
     "Call the key counterKey: the name of one counter in Redis, one user in one window. Nothing else changes.",
     None,
     [("    key ← (user, window)", "    counterKey ← (user, window)"), ("INCR key\n", "INCR counterKey\n"),
      (f"EXPIRE key {WINDOW}", f"EXPIRE counterKey {WINDOW}")]),
]
_CODE_STEPS, CODE_END = code_derivation(fixed_window.PSEUDOCODE, REWRITES)
assert CODE_END == PSEUDOCODE, "the code derivation must end on the atomic increment's pseudocode"
CODE_DERIVATIONS = [{
    "id": "fixed-window-to-atomic-increment",
    "title": "Make the fixed window safe on many servers",
    "from": {"file": fixed_window.ID},
    "to": {"file": ID},
    "intent": "alternative",
    "description": ("The fixed window reads the counter, decides, and then writes: on two servers both can read the same value and both take "
                    "the last place. Count first, so each request decides on a value that includes itself, then let the store add one and "
                    "answer in a single command (Redis INCR), so no two servers are given the same number. The price: refused requests are "
                    "counted too."),
    "steps": _CODE_STEPS,
    "concepts": ["sysd.fixed-window-counter", "sysd.race-condition", "sysd.atomic-operation"],
    "expert": {"prompt": ("Start from the race the learner has just seen: two servers read 2 and both forward. Two steps carry the idea: counting "
                          "before deciding (which still leaves a gap between two commands, and you should make the learner find it), and "
                          "folding the two commands into one INCR. The rest is tidying up that follows from INCR's answer.")},
}]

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


# ── The race as a chart: who does what in which order, and what the counter is while they do it ──

SERVERS = ("A", "B")
SERVER_COLORS = {"A": "#6fa8dc", "B": "#c9a0e8"}
PALE, CYAN, AMBER, PINK, GREEN, RED, WHITE = "#8fa8be", "#5fd0e0", "#e0b060", "#e08fb0", "#77bfae", "#e8776f", "#ffffff"
#: What a line of either function does, in the order the legend lists them: (kind, the line's opening words, colour, legend label).
KINDS = [
    ("read", ("Read the counter",), CYAN, "read the counter"),
    ("write", ("Increment the counter",), PINK, "write: add one"),
    ("incr", ("count ← [REDIS] INCR",), PINK, "INCR: add one and read, in one step"),
    ("decide", ("If count ≥ limit", "If count > limit"), AMBER, "decide"),
    ("allowed", ("Forward the request", "Return allowed"), GREEN, "allowed"),
    ("refused", (REJECT, "Return rejected"), RED, "refused"),
    ("other", (), PALE, "the rest"),
]
#: Where the two charts stand, right of the diagram: the lanes above, the counter below, on the same x axis.
LANES_AT, COUNTER_AT = ([10.6, 1.4, 0], [8.0, 3.0]), ([10.6, -9.4, 0], [8.0, 8.6])
VIEW = {"range": [[-9, 23], [-14, 8], [-2, 2]], "camera": {"position": [6.8, -3.0, 25], "target": [6.8, -3.0, 0]}}
FAR = 999


def kind_of(text: str) -> str:
    return next((k for k, starts, _, _ in KINDS if any(text.startswith(s) for s in starts)), "other")


def chart_fields(frames: list[dict], source: str) -> None:
    """Adds what the charts draw to every frame of a step: the counter at each state (`rcStore`), the states at which
    each server did each kind of thing (`rcOp_<kind>_<server>`, and how many of them have happened, `rcOpN_…`), and
    each server's read and write of its second-window request: when (`rcReadAt_`, `rcWriteAt_`), the value it decides
    on (`rcHeld_`) and the counter after its write (`rcWrote_`). On the atomic code the read and the write are the one
    INCR, so they fall on the same state."""
    lines = source.splitlines()
    kinds = [kind_of(lines[f["line"] - 1].strip()) for f in frames]
    store = [(f["vals"] or [0])[0] for f in frames]
    ops = {(k, s): [i for i, f in enumerate(frames) if f["server"] == s and kinds[i] == k] for k, *_ in KINDS for s in SERVERS}
    race = any(k == "read" for k in kinds)
    held = {}
    for s in SERVERS:
        if race:
            r, w = ops[("read", s)][-1], ops[("write", s)][-1]
            held[s] = (r, w, int(frames[r]["countText"].split()[-1]), store[w])
        else:
            w = ops[("incr", s)][-1]
            held[s] = (w, w, store[w], store[w])
    for n, f in enumerate(frames):
        f.update({"rcRace": int(race), "rcStore": store})
        for (k, s), at in ops.items():
            f[f"rcOp_{k}_{s}"] = at or [FAR]
            f[f"rcOpN_{k}_{s}"] = sum(i <= n for i in at)
        for s, (r, w, h, after) in held.items():
            f.update({f"rcReadAt_{s}": r, f"rcWriteAt_{s}": w, f"rcHeld_{s}": h, f"rcWrote_{s}": after})


def timeline(col, frames: list[dict]) -> list[dict]:
    """Two charts on one axis of execution states. Above, a lane per server: what it did at each state, so the
    interleaving shows (read, read, decide, decide, write, write). Below, the store's counter, with the value each
    server decides on held from its read to its write: in the race both hold 2 while the counter climbs past the
    limit; with INCR each read is its write, and the two get different numbers."""
    f0, last = frames[0], len(frames) - 1
    race = f0["rcRace"] == 1
    x_dom = [-0.5, last + 0.5]
    axis = {"ticks": 6, "title": "execution state"}
    shown = [(k, color, label) for k, _, color, label in KINDS if any(f0[f"rcOp_{k}_{s}"] != [FAR] for s in SERVERS)]
    lanes = {
        "id": "race-lanes", "type": "chart", "origin": LANES_AT[0], "size": LANES_AT[1], "xDomain": x_dom, "yDomain": [-0.5, 1.5],
        "axes": [axis, {"ticks": 3, "labels": ["server B", "server A"]}],
        "intervals": [
            *[{**({"label": label} if s == next(t for t in SERVERS if f0[f"rcOp_{k}_{t}"] != [FAR]) else {}), "color": color, "thickness": 0.7,
               "countExpr": col(f"rcOpN_{k}_{s}"), "startExpr": f"arrayAt({col(f'rcOp_{k}_{s}')}, i) - 0.42",
               "endExpr": f"arrayAt({col(f'rcOp_{k}_{s}')}, i) + 0.42", "lane": 1 if s == "A" else 0}
              for k, color, label in shown for s in SERVERS if f0[f"rcOp_{k}_{s}"] != [FAR]],
            {"color": WHITE, "opacity": 0.25, "thickness": 1.9, "countExpr": "1", "startExpr": "frame - 0.5", "endExpr": "frame + 0.5", "lane": 0.5},
        ],
    }
    store = col("rcStore")
    at = lambda name, s: col(f"rc{name}_{s}")
    point = lambda id, s, x, y, text, size=9: {
        "id": id, "color": SERVER_COLORS[s], "kind": "points", "size": size, "n": 2, "xExpr": f"frame >= {x} ? {x} : {FAR}", "yExpr": y,
        "pointLabelWidth": 5, "pointLabelExpr": f"i == 0 and frame >= {x} ? {text} : ''"}
    counter = {
        "id": "race-counter", "type": "chart", "origin": COUNTER_AT[0], "size": COUNTER_AT[1], "xDomain": x_dom, "yDomain": [0, LIMIT + 2],
        "axes": [axis, {"ticks": LIMIT + 3, "title": "the counter"}],
        "series": [
            # The store's counter, a step at each state, up to the one shown.
            {"id": "store", "label": "the store's counter", "color": WHITE, "n": 161, "xExpr": f"min(i * {last} / 160, frame)",
             "yExpr": f"arrayAt({store}, floor(x + 0.0001))"},
            # What each server decides on: the value it read, held until it writes. A line in the race, a point with INCR.
            # The two lines are nudged apart, so one held value does not hide the other.
            *[{"id": f"held-{s}", **({"label": "value a server decides on, read to write"} if s == "A" else {}), "color": SERVER_COLORS[s],
               "width": 4, "opacity": 0.9, "n": 2, "yExpr": f"{at('Held', s)} {'+' if s == 'A' else '-'} 0.07",
               "xExpr": f"frame >= {at('ReadAt', s)} ? {at('ReadAt', s)} + i * (min(frame, {at('WriteAt', s)}) - {at('ReadAt', s)}) : {FAR}"} for s in SERVERS],
            *([point(f"read-{s}", s, at("ReadAt", s), at("Held", s), f"concat('{s} reads ', string({at('Held', s)}))") for s in SERVERS] if race else []),
            *[point(f"write-{s}", s, at("WriteAt", s), at("Wrote", s),
                    f"concat('{s} writes ', string({at('Wrote', s)}))" if race else f"concat('{s}: INCR → ', string({at('Wrote', s)}))", 11) for s in SERVERS],
            {"id": "limit-label", "color": RED, "kind": "points", "size": 5, "n": 2, "xExpr": "0", "yExpr": f"{LIMIT}", "pointLabelWidth": 5,
             "pointLabelExpr": f"i == 0 ? 'limit {LIMIT}' : ''"},
            {"id": "now", "color": WHITE, "kind": "points", "size": 8, "n": 2, "xExpr": "frame", "yExpr": f"arrayAt({store}, frame)"},
        ],
        "hlines": [{"y": LIMIT, "color": RED, "width": 2}],
        "bands": [{"lo": LIMIT, "hi": LIMIT + 2, "color": RED, "opacity": 0.1}],
    }
    return [lanes, counter]


def run() -> dict:
    race_frames, race_decisions = race()
    atomic_frames, atomic_decisions = atomic()
    chart_fields(race_frames, fixed_window.PSEUDOCODE)
    chart_fields(atomic_frames, PSEUDOCODE)
    return {"frames": {"race": race_frames, "atomic": atomic_frames}, "decisions": race_decisions + atomic_decisions,
            # The race plays on the first scene's code; the fix on this scene's own.
            "files": {"race": fixed_window.ID, "atomic": ID}}
