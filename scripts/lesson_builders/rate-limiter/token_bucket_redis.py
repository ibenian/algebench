"""The token bucket on Redis: read, refill, spend and write as one script."""
from fractions import Fraction

from common import LIMIT, REJECT, WINDOW, Sim, fmt

ID, TITLE = "token-bucket-redis", "Token bucket on Redis"
PATH = "rate_limiter/token_bucket.redis.pseudo"
CAPACITY, RATE = LIMIT, Fraction(LIMIT, WINDOW)

PSEUDOCODE = f"""Function Allow-Request(user, now):
    // The long-run limit as tokens per second.
    rate ← limit ÷ period
    bucketKey ← the key of user's bucket in Redis
    // Run the indented lines in Redis as one script.
    [REDIS] EVAL script 1 bucketKey now rate capacity
        // Read both fields of the hash.
        tokens, last ← [REDIS] HMGET bucketKey "tokens" "last"
        tokens ← tokens + (now - last) × rate, but at most capacity
        If tokens ≥ 1:
            tokens ← tokens - 1
            answer ← "yes"
        Otherwise:
            answer ← "no"
        // Write both fields back to the hash.
        [REDIS] HSET bucketKey "tokens" tokens "last" now
    If answer = "no":
        {REJECT}
        Return rejected
    Forward the request to the API
    Return allowed"""

FUNCTIONS = {"Allow-Request": f"The token bucket, with the whole read, refill, spend and write run inside Redis as one script. Up to {CAPACITY} tokens, {fmt(RATE)} gained a second."}
NAMES = [
    ("user", "Who is asking: each user has their own bucket."),
    ("now", "The time the request arrives, in seconds."),
    ("limit", f"How many requests a user may make per period in the long run: {LIMIT} here."),
    ("period", f"The stretch of time the limit is counted over: {WINDOW} seconds here."),
    ("rate", f"How fast a bucket refills: the limit spread over its period, {fmt(RATE)} tokens a second."),
    ("capacity", f"The most a bucket can hold: {CAPACITY}."),
    ("bucketKey", "The key (name) of this user's bucket in Redis: a hash with two fields, tokens and last."),
    ("tokens", "The user's allowance, inside the script: read from Redis, refilled, perhaps spent, and written back."),
    ("last", "When the bucket was last brought up to date, as Redis holds it."),
    ("answer", "What the script returns to the limiter: yes or no. It is the only thing that crosses the network back."),
]
CONSTANTS = {"limit": (LIMIT, "rate ←"), "period": (WINDOW, "rate ←"), "capacity": (CAPACITY, "tokens ← tokens + (")}
SECTIONS = [
    ("script", "One script in the store", "Function Allow-Request", "[REDIS] HSET", "Read the bucket, refill it, spend a token if there is one, write it back: all inside Redis."),
    ("decide", "Act on the answer", 'If answer = "no"', "Return allowed", "The script said no: refuse. Otherwise forward."),
]
STORE_LABEL, NOTES_LABEL = "tokens in each bucket", "last updated"
NOTES = [("REDIS EVAL", "`EVAL` (Redis): runs a script inside Redis from start to finish. Redis does one thing at a time, so no other server's command can run between the script's read and its write: the indented lines behave as a single step.")]
#: The script as Redis really runs it: Lua. The pseudocode's indented block says the same thing; this file is kept
#: beside it for reference and is not traced. tests/test_rate_limiter_lesson.py runs it on a real Redis when one is installed.
LUA_PATH = "rate_limiter/token_bucket.lua"
LUA = """-- The token bucket's script, as sent with: EVAL script 1 bucketKey now rate capacity
-- KEYS[1] is the bucket's key; ARGV holds now, rate and capacity, in that order.
local now, rate, capacity = tonumber(ARGV[1]), tonumber(ARGV[2]), tonumber(ARGV[3])

-- Read both fields of the hash. A bucket that does not exist yet is full, as of now.
local fields = redis.call('HMGET', KEYS[1], 'tokens', 'last')
local tokens = tonumber(fields[1]) or capacity
local last = tonumber(fields[2]) or now

-- Add what has dripped in since the last update, up to the capacity.
tokens = math.min(capacity, tokens + (now - last) * rate)

local answer
if tokens >= 1 then
  tokens = tokens - 1
  answer = 'yes'
else
  answer = 'no'
end

-- Write both fields back to the hash. The numbers go as text, in full.
redis.call('HSET', KEYS[1], 'tokens', tostring(tokens), 'last', tostring(now))
return answer"""
LEAP = {"step": "redis", "title": "Several steps, one script",
        "problem": "A token bucket must read two values, compute, and write two values back. No single command does that, and with two limiter servers both can read the same tokens before either writes: one token spent twice.",
        "insight": "Send the steps to the store instead of the data to the limiter: a script that Redis runs from start to finish with nothing in between. The limiter gets back one word, yes or no. The last scene shows the race this prevents."}
STEP = ("On Redis", "The same bucket, with its logic run inside Redis as one script. Hover a tag or a command to see what it does.")
EVENTS = [("ada", 1), ("ada", 2), ("ada", 3), ("ada", 4), ("ada", 5)]


def allow_request(store: dict, sim: Sim, user: str, now: int) -> bool:
    sim.begin(user, now, "Function Allow-Request")
    sim.emit("Function Allow-Request", f"{user} sends request {sim.request['n']} at t = {now} s.", flow_in=1)
    sim.emit("rate ←", f"{LIMIT} requests per {WINDOW} seconds is {LIMIT} ÷ {WINDOW} = {fmt(RATE)} tokens a second.", sets={"rate": RATE}, say=f"rate {fmt(RATE)}")
    key = f"bucket:{user}"
    sim.emit("bucketKey ←", f"The key “{key}” names {user}'s bucket in Redis, a hash.", sets={"bucketKey": key}, say=key, active=key)
    sim.emit("[REDIS] EVAL", f"Sent to Redis: EVAL script 1 {key} {now} {fmt(RATE)} {CAPACITY}. " + "The limiter sends the script and the values it needs (now, rate, capacity) in one round trip. From here to the HSET, Redis runs nothing else.",
             say="script running", active=key, flow_store=1)
    new = key not in store
    tokens, last = store.get(key, (Fraction(CAPACITY), now))
    sim.emit("[REDIS] HMGET", f"The script runs: HMGET {key} tokens last. " + (f"No such hash yet: a new bucket is full, {CAPACITY} tokens, as of now." if new else f"The hash holds {fmt(tokens)} tokens, last updated at t = {last} s."),
             sets={"tokens": tokens, "last": last}, say=f"{fmt(tokens)} tokens", active=key)
    gained = (now - last) * RATE
    refilled = min(Fraction(CAPACITY), tokens + gained)
    sim.emit("tokens ← tokens + (", f"{now - last} s × {fmt(RATE)} = {fmt(gained)} dripped in: {fmt(refilled)} tokens" + (", at the capacity." if tokens + gained >= CAPACITY else "."),
             sets={"tokens": refilled}, say=f"{fmt(refilled)} tokens", active=key)
    tokens = refilled
    if tokens >= 1:
        sim.emit("If tokens ≥ 1", f"{fmt(tokens)} ≥ 1: there is a token.", say=f"{fmt(tokens)} tokens", active=key)
        tokens -= 1
        sim.emit("tokens ← tokens - 1", f"Spent: {fmt(tokens)} left.", sets={"tokens": tokens}, say=f"{fmt(tokens)} tokens", active=key)
        sim.emit('answer ← "yes"', "The script will answer yes.", sets={"answer": "yes"}, say="yes", active=key)
        ok = True
    else:
        sim.emit("If tokens ≥ 1", f"{fmt(tokens)} < 1: no whole token.", say=f"{fmt(tokens)} tokens", active=key)
        sim.emit("Otherwise:", "Nothing is spent.", say=f"{fmt(tokens)} tokens", active=key)
        sim.emit('answer ← "no"', "The script will answer no.", sets={"answer": "no"}, say="no", active=key)
        ok = False
    store[key] = (tokens, now)
    sim.emit("[REDIS] HSET", f"The script runs: HSET {key} tokens {fmt(tokens)} last {now}. " + f"The hash now holds {fmt(tokens)} tokens as of t = {now} s. The script ends; other commands may run again.", say=f"{fmt(tokens)} tokens", active=key)
    if not ok:
        sim.emit('If answer = "no"', "Redis answered no.", say="no", active=key, flow_store=1)
        sim.decide(False)
        sim.emit(REJECT, f"{user} gets “429 Too Many Requests”.", verdict="rejected", active=key, flow_reject=1)
        sim.emit("Return rejected", "One round trip to Redis decided it.", verdict="rejected", active=key)
        return False
    sim.emit('If answer = "no"', "Redis answered yes.", say="yes", active=key, flow_store=1)
    sim.decide(True)
    sim.emit("Forward the request", f"The API serves {user}'s request.", verdict="allowed", active=key, flow_api=1)
    sim.emit("Return allowed", f"Allowed, with {fmt(tokens)} tokens left in Redis.", verdict="allowed", active=key)
    return True


def run_part():
    store: dict = {}
    view = lambda: (list(store), [round(float(t), 2) for t, _ in store.values()], [f"at {at} s" for _, at in store.values()])
    sim = Sim(PSEUDOCODE, [n for n, _ in NAMES], view, CONSTANTS)
    return sim.frames, [(u, t, allow_request(store, sim, u, t)) for u, t in EVENTS]
