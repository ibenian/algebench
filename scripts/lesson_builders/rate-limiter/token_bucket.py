"""Token bucket: an allowance that refills at a steady rate and is spent one token per request."""
from fractions import Fraction

import token_bucket_redis as on_redis
from common import LIMIT, REJECT, WINDOW, Sim, fmt, run_parts

ID, TITLE = "token-bucket", "Token bucket"
DESCRIPTION = "Keep an allowance of tokens that refills steadily; a request spends one."
PATH = "rate_limiter/token_bucket.pseudo"
CAPACITY = LIMIT
RATE = Fraction(LIMIT, WINDOW)   # tokens per second

PSEUDOCODE = f"""Function Allow-Request(user, now):
    // The long-run limit as tokens per second.
    rate ← limit ÷ period
    Read the bucket for user into tokens and last
    tokens ← tokens + (now - last) × rate, but at most capacity
    last ← now
    Write tokens and last back to the bucket
    If tokens < 1:
        {REJECT}
        Return rejected
    tokens ← tokens - 1
    Write the spent tokens back to the bucket
    Forward the request to the API
    Return allowed"""

FUNCTIONS = {"Allow-Request": f"Decides one request. A user's bucket holds up to {CAPACITY} tokens and gains {fmt(RATE)} a second; a request needs one."}
NAMES = [
    ("user", "Who is asking: each user has their own bucket."),
    ("now", "The time the request arrives, in seconds."),
    ("limit", f"How many requests a user may make per period in the long run: {LIMIT} here."),
    ("period", f"The stretch of time the limit is counted over: {WINDOW} seconds here."),
    ("rate", f"How fast a bucket refills: the limit spread over its period, {fmt(RATE)} tokens a second here."),
    ("capacity", f"The most a bucket can hold: {CAPACITY}. It is also the largest burst a user can make at once."),
    ("tokens", "The user's allowance right now: how many requests they could make this instant. It can be a fraction while it refills."),
    ("last", "When the bucket was last brought up to date."),
]
CONSTANTS = {"limit": (LIMIT, "rate ←"), "period": (WINDOW, "rate ←"), "capacity": (CAPACITY, "tokens ← tokens + (")}
SECTIONS = [
    ("refill", "Bring the bucket up to date", "Function Allow-Request", "Write tokens and last back", "Work out the refill rate, then add what has dripped in since last time, up to the capacity."),
    ("decide", "Is there a token?", "If tokens < 1", "Return rejected", "Less than one token: refuse."),
    ("spend", "Spend one", "tokens ← tokens - 1", "Return allowed", "Take a token, save the bucket, forward."),
]
STORE_LABEL, NOTES_LABEL = "tokens in each bucket", "last updated"

INTRO = (f"Every version so far counts requests that already happened. This one keeps what the user may still do: an allowance that refills at a "
         f"steady rate. It allows a burst up to the bucket's capacity and holds the long-run rate at {LIMIT} per {WINDOW} seconds.")
LEAPS = [
    {"step": "burst", "title": "Keep the allowance, not the history",
     "problem": "Counting past requests needs a window, and every window either forgets too soon or remembers too much.",
     "insight": "Store how many requests the user may make right now. Each request spends one token; the bucket holds at most its capacity, so a full bucket is a burst that is allowed on purpose."},
    {"step": "refill", "title": "Refill by the clock, with no timer",
     "problem": "Tokens should drip in continuously for every user, but nothing can run every moment for every bucket.",
     "insight": "Store the time of the last update. On each request, add (now − last) × rate tokens, capped at the capacity. The refill is computed when it is needed, from two numbers."},
]
STEPS = {
    "burst": ("Spend a full bucket", "ada sends three requests in three seconds, then a fourth. bob's first request finds his own bucket full."),
    "refill": ("The bucket refills", "Time passes between requests. Watch tokens grow before each decision."),
}
LEAVES_OPEN = ("A burst goes straight through to the API all at once. When the service behind must never see more than a steady trickle, bursts have to be "
               "smoothed, not just bounded. The next scene queues them.")
LEAPS.append(on_redis.LEAP)
STEPS["redis"] = on_redis.STEP
PARTS = [
    ("burst", [("ada", 1), ("ada", 2), ("ada", 3), ("bob", 3), ("ada", 4)]),
    ("refill", [("ada", 5), ("ada", 6), ("bob", 9), ("ada", 12)]),
]


def allow_request(store: dict, sim: Sim, user: str, now: int) -> bool:
    sim.begin(user, now, "Function Allow-Request")
    sim.emit("Function Allow-Request", f"{user} sends request {sim.request['n']} at t = {now} s.", flow_in=1)
    sim.emit("rate ←", f"{LIMIT} requests per {WINDOW} seconds is {LIMIT} ÷ {WINDOW} = {fmt(RATE)} tokens a second.", sets={"rate": RATE}, say=f"rate {fmt(RATE)}")
    new = user not in store
    tokens, last = store.get(user, (Fraction(CAPACITY), now))
    sim.emit("Read the bucket", (f"{user} has no bucket yet: a new one starts full, {CAPACITY} tokens, as of now." if new
                                 else f"{user}'s bucket: {fmt(tokens)} tokens as of t = {last} s."),
             sets={"tokens": tokens, "last": last}, say=f"{fmt(tokens)} tokens", active=user, flow_store=1)
    gained = (now - last) * RATE
    refilled = min(Fraction(CAPACITY), tokens + gained)
    sim.emit("tokens ← tokens + (", f"{now - last} s since the last update × {fmt(RATE)} a second = {fmt(gained)} tokens dripped in: {fmt(tokens)} + {fmt(gained)} = {fmt(tokens + gained)}"
             + (f", capped at the capacity, {CAPACITY}." if tokens + gained > CAPACITY else "."), sets={"tokens": refilled}, say=f"{fmt(refilled)} tokens", active=user)
    tokens = refilled
    sim.emit("last ←", f"The bucket is now up to date as of t = {now} s.", sets={"last": now}, say=f"{fmt(tokens)} tokens", active=user)
    store[user] = (tokens, now)
    sim.emit("Write tokens and last back", f"Saved: {fmt(tokens)} tokens as of t = {now} s. The refill is kept even if this request is refused.", say=f"{fmt(tokens)} tokens", active=user, flow_store=1)
    if tokens < 1:
        sim.emit("If tokens < 1", f"{fmt(tokens)} < 1: not a whole token.", say=f"{fmt(tokens)} tokens", active=user)
        sim.decide(False)
        sim.emit(REJECT, f"{user} gets “429 Too Many Requests”.", verdict="rejected", active=user, flow_reject=1)
        wait = (1 - tokens) / RATE
        sim.emit("Return rejected", f"No token was spent. One will be whole in {fmt(wait)} s, at t = {fmt(now + wait)} s.", verdict="rejected", active=user)
        return False
    sim.emit("If tokens < 1", f"{fmt(tokens)} ≥ 1: there is a token to spend.", say=f"{fmt(tokens)} tokens", active=user)
    tokens -= 1
    sim.emit("tokens ← tokens - 1", f"This request spends one: {fmt(tokens)} left.", sets={"tokens": tokens}, say=f"{fmt(tokens)} tokens", active=user)
    store[user] = (tokens, now)
    sim.emit("Write the spent tokens back", f"Saved: {fmt(tokens)} tokens as of t = {now} s.", say=f"{fmt(tokens)} tokens", active=user, flow_store=1)
    sim.decide(True)
    sim.emit("Forward the request", f"The API serves {user}'s request.", verdict="allowed", active=user, flow_api=1)
    sim.emit("Return allowed", f"Allowed, with {fmt(tokens)} tokens left for what comes next.", verdict="allowed", active=user)
    return True


def run() -> dict:
    store: dict = {}
    view = lambda: (list(store), [round(float(t), 2) for t, _ in store.values()], [f"at {at} s" for _, at in store.values()])
    sim = Sim(PSEUDOCODE, [n for n, _ in NAMES], view, CONSTANTS)
    out = run_parts(sim, PARTS, lambda e: allow_request(store, sim, *e))
    # A last step plays the same mechanism as it is written for Redis, on its own code and its own run.
    frames, decisions = on_redis.run_part()
    out["frames"]["redis"], out["files"], out["redis_decisions"] = frames, {"redis": on_redis.ID}, decisions
    return out
