"""The leaky bucket on Redis: read, drain, take a place in line and write, as one script that answers with the wait."""
from fractions import Fraction

from common import LIMIT, REJECT, Sim, fmt

ID, TITLE = "leaky-bucket-redis", "Leaky bucket on Redis"
PATH = "rate_limiter/leaky_bucket.redis.pseudo"
CAPACITY, INTERVAL = LIMIT, 2
RATE = Fraction(1, INTERVAL)

PSEUDOCODE = f"""Function Allow-Request(user, now):
    // One request out every interval, as requests per second.
    rate ← 1 ÷ interval
    bucketKey ← the key of user's bucket in Redis
    // Run the indented lines in Redis as one script.
    [REDIS] EVAL script 1 bucketKey now rate capacity
        // Read both fields of the hash.
        level, last ← [REDIS] HMGET bucketKey "level" "last"
        level ← level - (now - last) × rate, but at least 0
        If level + 1 > capacity:
            answer ← "full"
        Otherwise:
            // The seconds this request waits behind the ones ahead of it.
            answer ← level / rate
            level ← level + 1
        // Write both fields back to the hash.
        [REDIS] HSET bucketKey "level" level "last" now
    If answer = "full":
        {REJECT}
        Return rejected
    Forward the request to the API after answer seconds
    Return allowed"""

FUNCTIONS = {"Allow-Request": f"The leaky bucket, with the whole read, drain, queue and write run inside Redis as one script. Up to {CAPACITY} waiting, one let out every {INTERVAL} seconds."}
NAMES = [
    ("user", "Who is asking: each user has their own bucket."),
    ("now", "The time the request arrives, in seconds."),
    ("interval", f"The time between two requests the bucket lets out: {INTERVAL} seconds here."),
    ("rate", f"How fast a bucket drains: one request per interval, {fmt(RATE)} requests a second here."),
    ("capacity", f"How many requests may wait in a bucket: {CAPACITY}. One more overflows."),
    ("bucketKey", "The key (name) of this user's bucket in Redis: a hash with two fields, level and last."),
    ("level", "How full the bucket is, inside the script: read from Redis, drained, perhaps raised by one, and written back."),
    ("last", "When the bucket was last brought up to date, as Redis holds it."),
    ("answer", "What the script returns to the limiter: the seconds this request must wait, or “full”. It is the only thing that crosses the network back."),
]
CONSTANTS = {"interval": (INTERVAL, "rate ←"), "capacity": (CAPACITY, "If level + 1 > capacity")}
SECTIONS = [
    ("script", "One script in the store", "Function Allow-Request", "[REDIS] HSET", "Read the bucket, drain it, take a place in line if there is room, write it back: all inside Redis."),
    ("decide", "Act on the answer", 'If answer = "full"', "Return allowed", "The script said full: refuse. Otherwise forward after the wait it gave."),
]
STORE_LABEL, NOTES_LABEL = "level of each bucket", "last updated"
NOTES = [("REDIS EVAL", "`EVAL` (Redis): runs a script inside Redis from start to finish. Redis does one thing at a time, so no other server's command can run between the "
                        "script's read and its write: the indented lines behave as a single step. Here the script also hands back the wait, so the limiter learns "
                        "this request's place in line in the same round trip that takes it.")]
#: The script as Redis really runs it: Lua. The pseudocode's indented block says the same thing; this file is kept
#: beside it for reference and is not traced. tests/test_rate_limiter_lesson.py runs it on a real Redis when one is installed.
LUA_PATH = "rate_limiter/leaky_bucket.lua"
LUA = """-- The leaky bucket's script, as sent with: EVAL script 1 bucketKey now rate capacity
-- KEYS[1] is the bucket's key; ARGV holds now, rate and capacity, in that order.
local now, rate, capacity = tonumber(ARGV[1]), tonumber(ARGV[2]), tonumber(ARGV[3])

-- Read both fields of the hash. A bucket that does not exist yet is empty, as of now.
local fields = redis.call('HMGET', KEYS[1], 'level', 'last')
local level = tonumber(fields[1]) or 0
local last = tonumber(fields[2]) or now

-- Take off what has drained since the last update.
level = math.max(0, level - (now - last) * rate)

local answer
if level + 1 > capacity then
  answer = 'full'
else
  -- The seconds this request waits behind the ones ahead of it.
  -- As text: Redis would cut a number down to a whole one on the way back.
  answer = tostring(level / rate)
  level = level + 1
end

-- Write both fields back to the hash. The numbers go as text, in full.
redis.call('HSET', KEYS[1], 'level', tostring(level), 'last', tostring(now))
return answer"""
LEAP = {"step": "redis", "title": "A place in line, taken in one step",
        "problem": "The bucket must be read, drained, checked and written back. With two limiter servers both can read the same level before either writes: two "
                   "requests are given the same place in line, the same wait, and reach the API together. The smoothing is gone.",
        "insight": "Run the steps inside the store as one script, and let the script answer with the wait. Each request then reads the level the one before it "
                   "left, so no two share a place, and the limiter needs only one round trip to learn how long to hold the request."}
STEP = ("On Redis", "The same bucket, run inside Redis as one script that answers with the wait. Hover a tag or a command to see what it does.")
EVENTS = [("ada", 1), ("ada", 2), ("ada", 3), ("ada", 4), ("ada", 5), ("ada", 6)]


def allow_request(store: dict, sim: Sim, user: str, now: int) -> bool:
    sim.begin(user, now, "Function Allow-Request")
    sim.emit("Function Allow-Request", f"{user} sends request {sim.request['n']} at t = {now} s.", flow_in=1)
    sim.emit("rate ←", f"One request every {INTERVAL} seconds is 1 ÷ {INTERVAL} = {fmt(RATE)} requests a second.", sets={"rate": RATE}, say=f"rate {fmt(RATE)}")
    key = f"bucket:{user}"
    sim.emit("bucketKey ←", f"The key “{key}” names {user}'s bucket in Redis, a hash.", sets={"bucketKey": key}, say=key, active=key)
    sim.emit("[REDIS] EVAL", f"Sent to Redis: EVAL script 1 {key} {now} {fmt(RATE)} {CAPACITY}. " + "The limiter sends the script and the values it needs (now, rate, capacity) in one round trip. From here to the HSET, Redis runs nothing else.",
             say="script running", active=key, flow_store=1)
    new = key not in store
    level, last = store.get(key, (Fraction(0), now))
    sim.emit("[REDIS] HMGET", f"The script runs: HMGET {key} level last. " + (f"No such hash yet: a new bucket is empty, as of now." if new else f"The hash holds level {fmt(level)}, last updated at t = {last} s."),
             sets={"level": level, "last": last}, say=f"level {fmt(level)}", active=key)
    drained = (now - last) * RATE
    left = max(Fraction(0), level - drained)
    sim.emit("level ← level - (", f"{now - last} s × {fmt(RATE)} = {fmt(drained)} drained: level {fmt(left)}" + (", empty." if level - drained <= 0 else "."),
             sets={"level": left}, say=f"level {fmt(left)}", active=key)
    level = left
    if level + 1 > CAPACITY:
        sim.emit("If level + 1 > capacity", f"{fmt(level)} + 1 = {fmt(level + 1)} > {CAPACITY}: one more would overflow.", say=f"level {fmt(level)}", active=key)
        sim.emit('answer ← "full"', "The script will answer full. Nothing is added.", sets={"answer": "full"}, say="full", active=key)
        wait = None
    else:
        sim.emit("If level + 1 > capacity", f"{fmt(level)} + 1 = {fmt(level + 1)} ≤ {CAPACITY}: there is room.", say=f"level {fmt(level)}", active=key)
        sim.emit("Otherwise:", "It takes a place in line.", say=f"level {fmt(level)}", active=key)
        wait = level / RATE
        sim.emit("answer ← level / rate", f"{fmt(level)} ahead of it ÷ {fmt(RATE)} a second = {fmt(wait)} s: the script will answer {fmt(wait)}.", sets={"answer": wait}, say=f"wait {fmt(wait)} s", active=key)
        level += 1
        sim.emit("level ← level + 1", f"Its place is taken: level {fmt(level)}.", sets={"level": level}, say=f"level {fmt(level)}", active=key)
    store[key] = (level, now)
    sim.emit("[REDIS] HSET", f"The script runs: HSET {key} level {fmt(level)} last {now}. " + f"The hash now holds level {fmt(level)} as of t = {now} s. The script ends; other commands may run again.", say=f"level {fmt(level)}", active=key)
    if wait is None:
        sim.emit('If answer = "full"', "Redis answered full.", say="full", active=key, flow_store=1)
        sim.decide(False)
        sim.emit(REJECT, f"{user} gets “429 Too Many Requests” at once, instead of a long wait.", verdict="rejected", active=key, flow_reject=1)
        sim.emit("Return rejected", "One round trip to Redis decided it.", verdict="rejected", active=key)
        return False
    sim.emit('If answer = "full"', f"Redis answered {fmt(wait)}: a wait, not “full”.", say=f"wait {fmt(wait)} s", active=key, flow_store=1)
    sim.decide(True, tag=f"{now} s" if not wait else f"{now}→{fmt(now + wait)} s")
    sim.emit("Forward the request", f"The API gets {user}'s request at t = {fmt(now + wait)} s" + (", " + fmt(wait) + " s after it arrived." if wait else ", as it arrives."),
             verdict="allowed", active=key, flow_api=1)
    sim.emit("Return allowed", f"Accepted, with level {fmt(level)} left in Redis for the next request to read.", verdict="allowed", active=key)
    return True


def run_part():
    store: dict = {}
    view = lambda: (list(store), [round(float(level), 2) for level, _ in store.values()], [f"at {at} s" for _, at in store.values()])
    sim = Sim(PSEUDOCODE, [n for n, _ in NAMES], view, CONSTANTS)
    return sim.frames, [(u, t, allow_request(store, sim, u, t)) for u, t in EVENTS]
