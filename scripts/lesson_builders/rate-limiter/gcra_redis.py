"""GCRA on Redis: one stored time per user, read, compared and moved on inside one script."""
from common import REJECT, Sim

ID, TITLE = "gcra-redis", "GCRA on Redis"
PATH = "rate_limiter/gcra.redis.pseudo"
INTERVAL, TOLERANCE = 3, 6

PSEUDOCODE = f"""Function Allow-Request(user, now):
    dueKey ← the key of user's due time in Redis
    // Run the indented lines in Redis as one script.
    [REDIS] EVAL script 1 dueKey now interval tolerance
        // Read the stored time; no key yet means nothing is owed.
        due ← [REDIS] GET dueKey
        If due is missing or due < now:
            due ← now
        If due - now > tolerance:
            answer ← "no"
        Otherwise:
            due ← due + interval
            // Write the new due time back to the key.
            [REDIS] SET dueKey due
            answer ← "yes"
    If answer = "no":
        {REJECT}
        Return rejected
    Forward the request to the API
    Return allowed"""

FUNCTIONS = {"Allow-Request": f"GCRA, with the read, the comparison and the write run inside Redis as one script. One request every {INTERVAL} seconds in the long run, up to {TOLERANCE} seconds ahead."}
NAMES = [
    ("user", "Who is asking: one stored time per user."),
    ("now", "The time the request arrives, in seconds."),
    ("interval", f"The time one request “costs” at the steady rate: {INTERVAL} seconds."),
    ("tolerance", f"How far ahead of schedule a user may be: {TOLERANCE} seconds."),
    ("dueKey", "The key (name) of this user's due time in Redis: a single number."),
    ("due", "When this user's next request is due, inside the script: read from Redis, brought up to now if it is in the past, and pushed one interval later if the request is accepted."),
    ("answer", "What the script returns to the limiter: yes or no. It is the only thing that crosses the network back."),
]
CONSTANTS = {"interval": (INTERVAL, "due ← due + interval"), "tolerance": (TOLERANCE, "If due - now > tolerance")}
SECTIONS = [
    ("script", "One script in the store", "Function Allow-Request", 'answer ← "yes"', "Read the due time, bring it up to now, refuse if too far ahead, otherwise push it on and write it back: all inside Redis."),
    ("decide", "Act on the answer", 'If answer = "no"', "Return allowed", "The script said no: refuse. Otherwise forward."),
]
STORE_LABEL, NOTES_LABEL = "next request due at", "ahead of now"
NOTES = [("REDIS EVAL", "`EVAL` (Redis): runs a script inside Redis from start to finish. Redis does one thing at a time, so no other server's command can run between the "
                        "script's read and its write: the indented lines behave as a single step. With one number to read and one to write, this is the smallest "
                        "script of the lesson.")]
#: The script as Redis really runs it: Lua. The pseudocode's indented block says the same thing; this file is kept
#: beside it for reference and is not traced. tests/test_rate_limiter_lesson.py runs it on a real Redis when one is installed.
LUA_PATH = "rate_limiter/gcra.lua"
LUA = """-- GCRA's script, as sent with: EVAL script 1 dueKey now interval tolerance
-- KEYS[1] is the key of the user's due time; ARGV holds now, interval and tolerance, in that order.
local now, interval, tolerance = tonumber(ARGV[1]), tonumber(ARGV[2]), tonumber(ARGV[3])

-- Read the stored time. No key yet, or a time in the past, means nothing is owed: due now.
local due = tonumber(redis.call('GET', KEYS[1]))
if not due or due < now then
  due = now
end

-- Too far ahead of schedule: refuse, and write nothing.
if due - now > tolerance then
  return 'no'
end

-- This request uses one interval: the next is due that much later.
redis.call('SET', KEYS[1], tostring(due + interval))
return 'yes'"""
LEAP = {"step": "redis", "title": "One number, still one step",
        "problem": "With a single stored time it is tempting to read it, compare, and write it back with plain commands. Two servers doing that at once both read "
                   "the same due time, both accept, and both write the same new one: two requests for the price of one interval.",
        "insight": "Even one number needs its read and its write to be one step. A short script does it, and because the state is a single value the script is "
                   "nearly nothing: one GET, one comparison, one SET. That smallness is why this algorithm is popular in production limiters."}
STEP = ("On Redis", "The same schedule, kept in one Redis key and moved on by a script. Hover a tag or a command to see what it does.")
EVENTS = [("ada", 1), ("ada", 2), ("ada", 3), ("ada", 4), ("ada", 5), ("ada", 12), ("ada", 20)]


def allow_request(store: dict, sim: Sim, user: str, now: int) -> bool:
    sim.begin(user, now, "Function Allow-Request")
    sim.emit("Function Allow-Request", f"{user} sends request {sim.request['n']} at t = {now} s.", flow_in=1)
    key = f"due:{user}"
    sim.emit("dueKey ←", f"The key “{key}” names {user}'s due time in Redis.", sets={"dueKey": key}, say=key, active=key)
    sim.emit("[REDIS] EVAL", f"Sent to Redis: EVAL script 1 {key} {now} {INTERVAL} {TOLERANCE}. " + "The limiter sends the script and the values it needs (now, interval, tolerance) in one round trip. Until the script ends, Redis runs nothing else.",
             say="script running", active=key, flow_store=1)
    held = store.get(key)
    sim.emit("[REDIS] GET", f"The script runs: GET {key}. " + ("No such key yet: nothing is owed." if held is None else f"Redis holds {held}: the next request is due at t = {held} s."),
             sets={"due": "missing" if held is None else held}, say="no key" if held is None else f"due {held} s", active=key)
    if held is None or held < now:
        sim.emit("If due is missing or due < now", ("There is no due time yet." if held is None else f"{held} < {now}: the due time is in the past; {user} has been idle."), say="due now", active=key)
        due = now
        sim.emit("due ← now", f"The schedule starts from now: due = {now} s.", sets={"due": due}, say=f"due {due} s", active=key)
    else:
        due = held
        sim.emit("If due is missing or due < now", f"{due} ≥ {now}: the due time is not in the past.", say=f"due {due} s", active=key)
    ahead = due - now
    if ahead > TOLERANCE:
        sim.emit("If due - now > tolerance", f"{due} − {now} = {ahead} > {TOLERANCE}: too far ahead of schedule.", say=f"{ahead} s ahead", active=key)
        sim.emit('answer ← "no"', "The script will answer no, and writes nothing.", sets={"answer": "no"}, say="no", active=key)
        sim.emit('If answer = "no"', "Redis answered no.", say="no", active=key, flow_store=1)
        sim.decide(False)
        sim.emit(REJECT, f"{user} gets “429 Too Many Requests”.", verdict="rejected", active=key, flow_reject=1)
        sim.emit("Return rejected", f"One round trip to Redis decided it. A request will be accepted from t = {due - TOLERANCE} s.", verdict="rejected", active=key)
        return False
    sim.emit("If due - now > tolerance", f"{due} − {now} = {ahead} ≤ {TOLERANCE}: within the tolerance.", say=f"{ahead} s ahead", active=key)
    sim.emit("Otherwise:", "The request is accepted.", say=f"{ahead} s ahead", active=key)
    due += INTERVAL
    sim.emit("due ← due + interval", f"This request uses one interval: the next is due at t = {due} s.", sets={"due": due}, say=f"due {due} s", active=key)
    store[key] = due
    sim.emit("[REDIS] SET", f"The script runs: SET {key} {due}. " + f"One number, {due}, is all Redis keeps for {user}.", say=f"due {due} s", active=key)
    sim.emit('answer ← "yes"', "The script will answer yes. It ends; other commands may run again.", sets={"answer": "yes"}, say="yes", active=key)
    sim.emit('If answer = "no"', "Redis answered yes.", say="yes", active=key, flow_store=1)
    sim.decide(True)
    sim.emit("Forward the request", f"The API serves {user}'s request.", verdict="allowed", active=key, flow_api=1)
    sim.emit("Return allowed", f"Allowed. {user} is now {due - now} s ahead of schedule.", verdict="allowed", active=key)
    return True


def run_part():
    store: dict = {}
    sim = None
    def view():
        now = sim.request["now"] if sim else 0
        return (list(store), list(store.values()), [f"{max(0, d - now)} s ahead" for d in store.values()])
    sim = Sim(PSEUDOCODE, [n for n, _ in NAMES], view, CONSTANTS)
    return sim.frames, [(u, t, allow_request(store, sim, u, t)) for u, t in EVENTS]
