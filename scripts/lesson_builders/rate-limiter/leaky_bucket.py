"""Leaky bucket: requests wait in a bucket that drains at a steady rate; a full bucket overflows."""
from fractions import Fraction

import leaky_bucket_redis as on_redis
import token_bucket
import token_bucket_redis
import runcharts as rc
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
LEAPS.append(on_redis.LEAP)
STEPS["redis"] = on_redis.STEP
PARTS = [
    ("smooth", [("ada", 1), ("ada", 2), ("ada", 3), ("bob", 3)]),
    ("overflow", [("ada", 4), ("ada", 5), ("ada", 6), ("bob", 7), ("ada", 9)]),
]


# From the token bucket to this one, in symbols: the leaky bucket's level is the token bucket's missing tokens. A step's `sceneStep`
# names one of this scene's steps by id; the builder turns it into the step's index.
def _hl(name, tex):
    return rf"\htmlClass{{hl-{name}}}{{{tex}}}"


PROOF = {
    "id": "token-to-leaky",
    "title": "From the token bucket to the leaky bucket",
    "technique": "equivalence",
    "techniqueHint": "One change of variable turns every line of the token bucket into a line of the leaky bucket, so both make the same decisions; only what happens to an accepted request differs.",
    "goal": r"With the same capacity $C$ and rate $r$, set $\ell = C - \tau$: the token bucket's rule on $\tau$ becomes the leaky bucket's rule on $\ell$",
    "prompt": ("A derivation that the leaky bucket is the token bucket seen from the other side: its level is the tokens missing from a full token bucket. "
               "Ask the learner to predict each rewritten line before showing it, and to connect the overflow check and the drain to the lines of the pseudocode. "
               "The one real difference is the wait: the leaky bucket delays an accepted request, the token bucket forwards it at once."),
    "steps": [
        {"id": "token-rule", "type": "definition", "label": "The token bucket",
         "math": r"\tau' = \min(C, \tau + (t - t_0) r)",
         "justification": r"Refill for the time since $t_0$, capped at the capacity ($\tau'$ is the new value); allow if $\tau' \ge 1$, then spend one token",
         "explanation": "This is the previous scene's code: `tokens ← tokens + (now - last) × rate, but at most capacity`, then `If tokens < 1` refuse, else spend one."},
        {"id": "level", "type": "definition", "label": "Count what is missing instead",
         "math": _hl("level", r"\ell") + r" = C - \tau, \qquad \tau = C - \ell",
         "highlights": {"level": {"color": "cyan", "label": "The leaky bucket's level: tokens missing from a full token bucket"}},
         "justification": r"A full token bucket ($\tau = C$) is an empty leaky bucket ($\ell = 0$)",
         "explanation": "Every token spent is one unit of water in the leaky bucket; every token refilled is one unit drained."},
        {"id": "drain", "type": "substitution", "label": "The refill becomes the drain",
         "math": r"\ell' = C - \min(C, C - \ell + (t - t_0) r) = " + _hl("drain", r"\max(0, \ell - (t - t_0) r)"),
         "highlights": {"drain": {"color": "green", "label": "level ← level - (now - last) × rate, but at least 0"}},
         "justification": r"$C - \min(C, x) = \max(0, C - x)$",
         "explanation": "Taking a minimum and subtracting from the capacity turns the cap at `capacity` into a floor at 0: the bucket drains but never below empty.",
         "sceneStep": "smooth"},
        {"id": "overflow", "type": "substitution", "label": "Enough tokens is room in the bucket",
         "math": r"C - \ell \ge 1 \iff " + _hl("room", r"\ell + 1 \le C"),
         "highlights": {"room": {"color": "yellow", "label": "Refused when level + 1 > capacity"}},
         "justification": r"The token test $\tau \ge 1$ with $\tau = C - \ell$, rearranged",
         "explanation": "The token bucket refuses when it has no whole token; the leaky bucket refuses when one more request would overflow it. It is the same test.",
         "sceneStep": "overflow"},
        {"id": "spend", "type": "substitution", "label": "Spending a token is filling one unit",
         "math": r"\ell' = C - (\tau - 1) = \ell + 1",
         "justification": r"Spending sets $\tau' = \tau - 1$; one token fewer is one unit more"},
        {"id": "same", "type": "conclusion", "label": "The same decisions",
         "math": r"\text{allow}_{\text{token}}(t_1, \dots, t_n) = \text{allow}_{\text{leaky}}(t_1, \dots, t_n)",
         "justification": r"Every line maps to a line, so for any arrival times both accept the same requests",
         "explanation": ("With the same capacity and rate, both buckets accept and refuse exactly the same requests. "
                         "(This lesson gives them different settings, so their runs differ: the token bucket refills 1 token a second, the leaky bucket drains one request every 2 s.)")},
        {"id": "wait", "type": "theorem", "label": "What differs: when an accepted request goes",
         "math": r"w = " + _hl("wait", r"\frac{\ell}{r}") + r" \le \frac{C - 1}{r}",
         "highlights": {"wait": {"color": "orange", "label": "wait ← level / rate"}},
         "justification": r"Leaky: an accepted request has $\ell \le C - 1$ ahead of it, draining at $r$ a second. Token: $w = 0$",
         "explanation": ("The leaky bucket, used as a queue, holds the request until what is ahead of it has drained, so the API sees at most one request every 1/r seconds. "
                         "The token bucket forwards it at once, so a burst of up to C reaches the API together. Same admissions, different output."),
         "sceneStep": "smooth"},
    ],
}

# The same idea as a code derivation (docs/code-derivations.md): the token bucket's pseudocode, rewritten a few lines at a time,
# ends as this scene's pseudocode. Each step is (id, title, description, leap or None, [(old lines, new lines)]); its `code` is
# the pseudocode after it, which Code it follows one place at a time. The builder checks that the last one is this scene's code.
REWRITES = [
    ("store-level", "Store the level instead of the tokens",
     "Read the level from the bucket, and for now turn it straight back into tokens, so nothing else has to change yet.",
     {"insight": "A leaky bucket's level is the tokens missing from a full token bucket: level = capacity - tokens.",
      "reasoning": "A full token bucket is an empty leaky bucket, a spent token is one unit of water, a refilled token is one unit drained. Both numbers carry the same information, so storing either one decides the same way.",
      "expertPrompt": "Put the two buckets side by side: ask what a full token bucket would look like as a leaky bucket, and what spending a token does to it. Let the learner find level = capacity - tokens before naming it.",
      "verification": "The learner can say what level 0, level capacity, and one request do in terms of tokens.",
      "visualization": {"focus": "the store's level for each user", "scene": ID, "step": "smooth"}},
     [("    Read the bucket for user into tokens and last",
       "    Read the bucket for user into level and last\n    tokens ← capacity - level")]),
    ("drain", "The refill becomes the drain",
     "Fold the two lines that go from level to tokens and refill them into one line on the level: the cap at capacity becomes a floor at 0, "
     "since capacity - min(capacity, x) = max(0, capacity - x). What is written back is the drained level.",
     None,
     [("    tokens ← capacity - level\n    tokens ← tokens + (now - last) × rate, but at most capacity",
       "    level ← level - (now - last) × rate, but at least 0"),
      ("    Write tokens and last back to the bucket", "    Write the drained level and last back to the bucket")]),
    ("room", "No whole token is no room",
     "Rewrite the test on the level: tokens < 1 is capacity - level < 1, which is level + 1 > capacity. The token bucket refuses when it "
     "has no whole token; the leaky bucket refuses when one more request would overflow it. It is the same test.",
     None,
     [("    If tokens < 1:", "    If level + 1 > capacity:")]),
    ("fill", "Spending a token is filling one unit",
     "One token fewer is one unit more: tokens - 1 becomes level + 1. The code is now a leaky bucket used as a meter, deciding exactly "
     "as the token bucket does, and an accepted request still goes straight on.",
     None,
     [("    tokens ← tokens - 1", "    level ← level + 1"),
      ("    Write the spent tokens back to the bucket", "    Write the new level and last back to the bucket")]),
    ("write-once", "Write once per request",
     "Move the write of the drained level into the refusing branch: an accepted request writes its new level a few lines later anyway. "
     "The store ends the same, with one write fewer.",
     None,
     [("    Write the drained level and last back to the bucket\n    If level + 1 > capacity:\n",
       "    If level + 1 > capacity:\n        Write the drained level and last back to the bucket\n")]),
    ("queue", "Queue instead of passing it on",
     "Work out the wait, level / rate, before the request takes its place, and forward it to the API only after that wait. "
     "This is the one step that changes what the system does.",
     {"insight": "Hold an accepted request until the ones ahead of it have drained: the bucket then lets requests out at a steady rate, whatever the arrivals look like.",
      "reasoning": "The level counts the requests ahead, and they drain at rate a second, so this one can go after level / rate seconds. The decisions stay the same as the token bucket's; only when an accepted request reaches the API changes, from at once to evenly spaced.",
      "expertPrompt": "Show a burst in the run: ask what the API sees from the token bucket (all of it at once) and what it would see if each request waited for the ones ahead. Let the learner work out the wait from the level and the rate.",
      "verification": "The learner can compute a request's wait from the level and the rate, and say why the longest wait is (capacity - 1) / rate.",
      "visualization": {"focus": "the wait each of ada's three requests is given", "scene": ID, "step": "smooth"}},
     [("    level ← level + 1", "    wait ← level / rate\n    level ← level + 1"),
      ("    Forward the request to the API\n", "    Forward the request to the API after wait seconds\n")]),
    ("interval", "Name the rate by its interval",
     "A queue is easier to set by the gap between the requests it lets out: rate = limit ÷ period = 1 ÷ interval. Nothing else changes.",
     None,
     [("    // The long-run limit as tokens per second.\n    rate ← limit ÷ period",
       "    // One request out every interval, as requests per second.\n    rate ← 1 ÷ interval")]),
]


def code_derivation(start: str, rewrites: list = REWRITES) -> tuple[list[dict], str]:
    """The derivation's steps, each with the code as it stands after it, and the code they end on."""
    code, steps = start, []
    for sid, title, description, leap, edits in rewrites:
        for old, new in edits:
            assert code.count(old) == 1, old
            code = code.replace(old, new)
        steps.append({"id": sid, "title": title, "description": description, "code": code, **({"leap": leap} if leap else {})})
    return steps, code


_CODE_STEPS, CODE_END = code_derivation(token_bucket.PSEUDOCODE)
assert CODE_END == PSEUDOCODE, "the code derivation must end on the leaky bucket's pseudocode"

# The same derivation on the Redis scripts: the token bucket's Lua, rewritten until it is the leaky bucket's. Every step leaves a
# script that runs; the same change of variable (level = capacity - tokens) carries it, and the one new behaviour is the answer.
LUA_REWRITES = [
    ("lua-store-level", "Store the level instead of the tokens",
     "Read and write the hash's level field, and turn it into tokens as soon as it is read, so the rest of the script is untouched. "
     "A bucket that does not exist yet is empty (level 0), which is the same as full of tokens.",
     {"insight": "The leaky bucket's level is the tokens missing from a full token bucket: level = capacity - tokens.",
      "reasoning": "Storing either number is enough to rebuild the other, so the script can change what it keeps in Redis without changing a single decision.",
      "expertPrompt": "Ask what the hash should hold for a brand-new bucket in each version, and why capacity tokens and level 0 are the same bucket.",
      "verification": "The learner can say why the default changes from capacity to 0 when the field changes from tokens to level.",
      "visualization": {"focus": "the level field of ada's hash", "scene": ID, "step": "redis"}},
     [("-- The token bucket's script", "-- The leaky bucket's script"),
      ("-- Read both fields of the hash. A bucket that does not exist yet is full, as of now.\nlocal fields = redis.call('HMGET', KEYS[1], 'tokens', 'last')\nlocal tokens = tonumber(fields[1]) or capacity\nlocal last = tonumber(fields[2]) or now\n",
       "-- Read both fields of the hash. A bucket that does not exist yet is empty, as of now.\nlocal fields = redis.call('HMGET', KEYS[1], 'level', 'last')\nlocal level = tonumber(fields[1]) or 0\nlocal last = tonumber(fields[2]) or now\nlocal tokens = capacity - level\n"),
      ("'tokens', tostring(tokens),", "'level', tostring(capacity - tokens),")]),
    ("lua-drain", "The refill becomes the drain",
     "Drain the level before turning it into tokens: capacity - min(capacity, x) = max(0, capacity - x), so math.min on the tokens becomes math.max on the level.",
     None,
     [("local tokens = capacity - level\n\n-- Add what has dripped in since the last update, up to the capacity.\ntokens = math.min(capacity, tokens + (now - last) * rate)\n",
       "\n-- Take off what has drained since the last update.\nlevel = math.max(0, level - (now - last) * rate)\nlocal tokens = capacity - level\n")]),
    ("lua-room", "No whole token is no room",
     "Test the level and put the refusal first: tokens >= 1 is level + 1 <= capacity, so the script refuses when level + 1 > capacity.",
     None,
     [("if tokens >= 1 then\n  tokens = tokens - 1\n  answer = 'yes'\nelse\n  answer = 'no'\nend",
       "if level + 1 > capacity then\n  answer = 'no'\nelse\n  tokens = tokens - 1\n  answer = 'yes'\nend")]),
    ("lua-fill", "Spending a token is filling one unit",
     "tokens - 1 is level + 1. With that the tokens are gone from the script: it keeps, tests and writes only the level, and decides exactly as before.",
     None,
     [("local tokens = capacity - level\n", ""),
      ("  tokens = tokens - 1\n", "  level = level + 1\n"),
      ("tostring(capacity - tokens)", "tostring(level)")]),
    ("lua-answer-wait", "Answer with the wait",
     "Instead of yes, return how long this request waits behind the ones ahead (level / rate, before it takes its place), and call a refusal full. "
     "The limiter learns the wait in the same round trip and holds the request that long: the queue.",
     {"insight": "The level counts the requests ahead, draining at rate a second, so the script already knows the wait; returning it costs nothing.",
      "reasoning": "Computing the wait inside the script reads the level the request before left, so no two requests get the same place in line. It goes back as text, since Redis turns a Lua number into a whole one.",
      "expertPrompt": "Ask what the limiter needs to know to hold an accepted request, and whether it could work that out safely after the script returned.",
      "verification": "The learner can say why the wait is computed before level = level + 1, and why it is returned as a string.",
      "visualization": {"focus": "the wait the script hands back for each of ada's requests", "scene": ID, "step": "redis"}},
     [("  answer = 'no'\n", "  answer = 'full'\n"),
      ("  level = level + 1\n  answer = 'yes'\n",
       "  -- The seconds this request waits behind the ones ahead of it.\n  -- As text: Redis would cut a number down to a whole one on the way back.\n  answer = tostring(level / rate)\n  level = level + 1\n")]),
]
_LUA_STEPS, LUA_END = code_derivation(token_bucket_redis.LUA, LUA_REWRITES)
assert LUA_END == on_redis.LUA, "the Lua derivation must end on the leaky bucket's script"
CODE_DERIVATIONS = [{
    "id": "token-bucket-to-leaky-bucket",
    "title": "Turn the token bucket into a leaky bucket",
    "from": {"file": token_bucket.ID},
    "to": {"file": ID},
    "intent": "alternative",
    "description": ("Store how full the bucket is instead of the tokens left (level = capacity - tokens), and every line of the token bucket "
                    "becomes a line of the leaky bucket: the refill becomes the drain, the token test becomes the overflow test, spending becomes "
                    "filling. Both then accept the same requests. The one change in behaviour is the queue: an accepted request waits until the "
                    "ones ahead have drained, so the API sees a steady rate instead of bursts, at the cost of latency."),
    "steps": _CODE_STEPS,
    "concepts": ["sysd.token-bucket", "sysd.leaky-bucket"],
    "expert": {"prompt": ("Present it as a change of variable, not a rewrite from scratch: most steps keep the decisions exactly the same, and the "
                          "learner should be able to predict each rewritten line from level = capacity - tokens. Only the queue step changes behaviour; "
                          "make sure the learner sees that the two buckets accept the same requests when given the same capacity and rate.")},
}, {
    "id": "token-bucket-lua-to-leaky-bucket-lua",
    "title": "Turn the token bucket's Redis script into the leaky bucket's",
    "from": {"file": f"{token_bucket_redis.ID}-lua"},
    "to": {"file": f"{on_redis.ID}-lua"},
    "intent": "alternative",
    "description": ("The same change of variable on the Lua that Redis runs: keep the level in the hash instead of the tokens, and the refill, the "
                    "test and the spend each turn into their leaky-bucket form while every answer stays the same. The last step makes the script "
                    "answer with the wait instead of yes, which is what lets the limiter queue the request."),
    "steps": _LUA_STEPS,
    "concepts": ["sysd.token-bucket", "sysd.leaky-bucket"],
    "expert": {"prompt": ("Follow the pseudocode derivation, but in Lua: each step leaves a script that runs. Point out that the defaults for a new "
                          "bucket (capacity tokens, level 0) are the same bucket, and that only the last step changes what the script returns.")},
}]
PROOFS = [PROOF]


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
    out = run_parts(sim, PARTS, lambda e: allow_request(store, sim, *e))
    # A last step plays the same mechanism as it is written for Redis, on its own code and its own run.
    frames, decisions = on_redis.run_part()
    out["frames"]["redis"], out["files"], out["redis_decisions"] = frames, {"redis": on_redis.ID}, decisions
    rc.fields(sim.frames, levels)
    rc.fields(frames, levels)
    return out


# ── The playground: the scene's first step, the bucket's arithmetic as two charts under sliders ──
# Every setting of the sliders is simulated here, when the lesson is built, by the same arithmetic as the function
# above; the step reads the row for the sliders' values (PLAY) and draws it.

T1 = 20                                   # seconds of time the charts show
_N = 10                                   # requests in the playground's stream, the first at t = 1 s
_GAPS = [0.5, 1, 1.5, 2, 2.5, 3]          # seconds between arriving requests
_INTERVALS = [1, 2, 3, 4]                 # seconds between requests let out
_CAPACITIES = [1, 2, 3, 4, 5]
EXPLORE_LINE = "wait ←"
BLUE, PALE, GREEN, RED, AMBER = "#6fa8dc", "#8fa8be", "#77bfae", "#e8776f", "#e0b060"


def simulate(gap, interval: int, capacity: int) -> dict:
    """One stream of requests, `gap` seconds apart, through a leaky bucket: who gets in, how long each waits, and
    the level after each arrival. Lists are padded to a fixed length so every bar always has a place to stand."""
    rate, level, last = Fraction(1, interval), Fraction(0), Fraction(1)
    arrive, after, ok_at, out_at, no_at = [], [], [], [], []
    for k in range(_N):
        now = Fraction(1) + k * Fraction(gap).limit_denominator(2)
        level, last = max(Fraction(0), level - (now - last) * rate), now
        if level + 1 > capacity:
            no_at.append(now)
        else:
            ok_at.append(now)
            out_at.append(now + level / rate)
            level += 1
        arrive.append(now)
        after.append(level)
    pad = lambda xs, n: [round(float(x), 4) for x in xs] + [-9.0] * (n - len(xs))
    return {"gap": gap, "interval": interval, "capacity": capacity, "arrive": pad(arrive, _N), "after": pad(after, _N),
            "okAt": pad(ok_at, _N), "outAt": pad(out_at, _N), "noAt": pad(no_at, _N), "okCount": len(ok_at), "noCount": len(no_at)}


#: The playground's data table: one row per setting of the three sliders, in the order `_ROW` counts them.
PLAY = [simulate(g, i, c) for g in _GAPS for i in _INTERVALS for c in _CAPACITIES]
_ROW = f"(round(gap / 0.5 - 1) * {len(_INTERVALS) * len(_CAPACITIES)} + (interval - 1) * {len(_CAPACITIES)} + (capacity - 1))"
_COL = lambda name: f"dataTable('leakyPlay', {_ROW}, '{name}')"
_AT = lambda name, i: f"arrayAt({_COL(name)}, {i})"


def _level(t: str) -> str:
    """The bucket's level at time `t`: the level after the latest arrival, less what has drained since."""
    piece = lambda j: (f"({_AT('arrive', j)} <= {t}) * " + (f"({t} < {_AT('arrive', j + 1)}) * " if j + 1 < _N else "")
                       + f"max(0, {_AT('after', j)} - ({t} - {_AT('arrive', j)}) / interval)")
    return "(" + " + ".join(piece(j) for j in range(_N)) + ")"


def explore(file_id: str, line: int) -> dict:
    """The learner sets how fast requests arrive, how fast the bucket drains and how much it holds, and reads the result."""
    marks = lambda label, color, count, at, lane: {"label": label, "color": color, "countExpr": count, "startExpr": f"{at} - 0.1", "endExpr": f"{at} + 0.1", "lane": lane}
    timeline = {
        "id": "timeline", "type": "chart", "origin": [-6.4, 2.6, 0], "size": [11.4, 2.6], "xDomain": [0, T1], "yDomain": [-0.5, 2.5],
        "axes": [{"ticks": 5, "title": "time (s)"}, {"ticks": 4, "labels": ["to the API", "waiting", "arriving"]}],
        "intervals": [
            marks("arrives, accepted", "#ffffff", _COL("okCount"), _AT("okAt", "i"), 2),
            marks("arrives, refused (bucket full)", RED, _COL("noCount"), _AT("noAt", "i"), 2),
            {"label": "waits in the bucket", "color": BLUE, "opacity": 0.55, "thickness": 0.35, "countExpr": _COL("okCount"),
             "startExpr": _AT("okAt", "i"), "endExpr": _AT("outAt", "i"), "laneExpr": "1 + 0.3 * (mod(i, 3) - 1)"},
            marks("reaches the API", GREEN, _COL("okCount"), _AT("outAt", "i"), 0),
            {"color": PALE, "opacity": 0.35, "thickness": 2.9, "countExpr": "1", "startExpr": "tnow - 0.04", "endExpr": "tnow + 0.04", "lane": 1},
        ],
    }
    level = _level("tnow")
    fixed = lambda y, digits: f"format({y}, {{notation: 'fixed', precision: {digits}}})"
    curve = {
        "id": "level-curve", "type": "chart", "origin": [-6.4, -5.2, 0], "size": [11.4, 4.6], "xDomain": [0, T1], "yDomain": [0, 6],
        "axes": [{"ticks": 5, "title": "time (s)"}, {"ticks": 6, "title": "level: requests in the bucket"}],
        "series": [
            {"id": "level", "label": "level", "color": BLUE, "n": 321, "xExpr": f"i * {T1} / 320", "yExpr": _level("x")},
            {"id": "now", "label": "now", "color": "#ffffff", "kind": "points", "size": 12, "n": 2, "xExpr": "tnow", "yExpr": level, "pointLabelWidth": 5,
             "pointLabelExpr": f"i == 0 ? concat('level ', {fixed(level, 1)}, ', wait ', {fixed(f'{level} * interval', 1)}, ' s') : ''"},
        ],
        "hlines": [{"yExpr": "capacity", "color": RED, "width": 2}],
        "bands": [{"loExpr": "capacity", "hi": 6, "color": RED, "opacity": 0.1}],
    }
    live = lambda expr: "{{" + expr + "}}"
    say = (f"$\\text{{rate}} = \\dfrac{{1}}{{\\text{{interval}}}} = \\dfrac{{1}}{{ {live('interval')} }} = {live('1 / interval')}$ requests a second\n\n"
           f"$\\text{{level}}(t) = \\max\\bigl(0,\\ \\text{{level}}_{{\\text{{last}}}} - (t - \\text{{last}}) \\times \\text{{rate}}\\bigr) = {live(level)}$ at $t = {live('tnow')}$ s\n\n"
           f"$\\text{{wait}} = \\dfrac{{\\text{{level}}}}{{\\text{{rate}}}} = {live(level)} \\times {live('interval')} = {live(f'{level} * interval')}$ s for a request arriving now, if there is room for it\n\n"
           f"Accepted while $\\text{{level}} + 1 \\le \\text{{capacity}} = {live('capacity')}$, so nothing waits longer than "
           f"$(\\text{{capacity}} - 1) \\times \\text{{interval}} = {live('(capacity - 1) * interval')}$ s.")
    return {
        "id": "play", "title": "The math of the leaky bucket",
        "description": "Move the sliders: how fast requests arrive, how fast the bucket drains, and how much it holds.",
        "remove": [{"id": "*"}, {"type": "slider"}],
        "sliders": [
            {"id": "tnow", "label": "Time t, in seconds", "min": 0, "max": T1, "step": 0.5, "default": 4},
            {"id": "gap", "label": "Seconds between arriving requests", "min": _GAPS[0], "max": _GAPS[-1], "step": 0.5, "default": 1},
            {"id": "interval", "label": "interval: seconds between requests let out", "min": _INTERVALS[0], "max": _INTERVALS[-1], "step": 1, "default": INTERVAL},
            {"id": "capacity", "label": "capacity: requests the bucket holds", "min": _CAPACITIES[0], "max": _CAPACITIES[-1], "step": 1, "default": CAPACITY},
        ],
        "camera": {"position": [0, 2.0, 17], "target": [0, 2.0, 0]},
        "codeRef": {"file": file_id, "line": line},
        "prompt": ("A step to play in, before the run: ten requests arrive a fixed gap apart, from t = 1 s. Sliders set that gap, the interval at which the bucket "
                   "lets requests out, the bucket's capacity, and a time t to read values at. The top chart is time: each request as it arrives (white, or red "
                   "when the bucket is full and it is refused), the time it waits (blue), and when it reaches the API (green). The bottom chart is the bucket's "
                   "level: up one at each accepted request, down at the drain rate, with the capacity as a red line. Ask the learner to predict before they "
                   "move a slider: how far apart are the green marks, whatever the arrivals look like? When does the first request get refused? What is the "
                   "longest any request waits, and which two settings fix it?"),
        "info": [{"id": "leaky-play-numbers", "title": "Rate, level and wait, live", "position": "top-left", "content": say}],
        "add": [timeline, curve],
    }


# ── The run's charts: the level of every user's bucket over time, bound to the trace ──

VIEW = rc.VIEW


def levels(decided, user) -> dict:
    """The level each of a user's requests left their bucket at, by the rule, checked against how the run decided it."""
    level, last, after = Fraction(0), None, []
    for at, ok in decided:
        level = max(Fraction(0), level - ((at - last) * RATE if last is not None else 0))
        assert ok == (level + 1 <= CAPACITY), (user, at)
        level, last = level + ok, at
        after.append(level)
    return {"After": after}


def timeline(col, frames: list[dict]) -> list[dict]:
    """A bucket's level at `t`: what the latest request left, less what has drained since; empty before the first."""
    level = lambda at, t: rc.pieces(lambda j: at("Times", j), t, lambda j: f"max(0, {at('After', j)} - ({t} - {at('Times', j)}) * {float(RATE)})")
    return rc.charts(col, frames, value=level, title="level of each user's bucket", top=CAPACITY + 1, digits=1, ok="accepted",
                     lines=[{"y": CAPACITY, "color": rc.RED, "width": 2}])
