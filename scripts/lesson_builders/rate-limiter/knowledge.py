"""The Rate Limiter lesson's glossary and Knowledge Graph.

GLOSSARY: the terms the scene text uses, hoverable where they first appear in a paragraph (automatic matching).
CONCEPTS and RELATIONS: what the lesson teaches and how the ideas depend on each other. Ids are namespaced `sysd.`
(system design) and are meant to be reused by other system-design lessons, so the global graph merges them. A
concept's places are written as (scene id, step id or None, label); build.py turns them into indices.
ANNOTATION_CONCEPTS: which concept a hover note in the Code panel explains, by file id or by command.
"""
from common import LIMIT, WINDOW

g = lambda markdown, aliases=None, term=None: {**({'term': term} if term else {}), **({'aliases': aliases} if aliases else {}), 'markdown': markdown}

GLOSSARY = {
    'rate limiter': g(f'A component in front of a service that decides, for each request, whether to let it through, so that no client can send more than an agreed amount. Here: at most {LIMIT} requests per user in {WINDOW} seconds.',
                      ['rate limiters', 'rate limiting', 'rate limit']),
    'HTTP 429': g('The HTTP status code *429 Too Many Requests*: the server understood the request and refuses it because the client has sent too many in a given time. A reply often carries a `Retry-After` header saying when to try again.',
                  ['429 Too Many Requests'], 'HTTP 429 Too Many Requests'),
    'fixed window': g('Time cut into equal stretches that start when the clock says so (seconds 0 to 9, 10 to 19, ...), with one counter per user per stretch. Cheap, but a user can send a full limit at the end of one window and another at the start of the next.',
                      ['fixed windows', 'fixed-window', 'clock window']),
    'sliding window log': g(f'A limiter that stores the time of every request and counts the ones less than {WINDOW} seconds old. Exact, at the price of one stored time per request.', ['sliding log']),
    'sliding window counter': g('A limiter that estimates the last window from two fixed-window counters: the current one, plus the previous one weighted by how much of it still overlaps. Two numbers per user, and an answer that is close but not exact.',
                                ['sliding counter']),
    'token bucket': g('A limiter that keeps an allowance: the bucket holds up to its capacity in tokens, gains them at a steady rate, and each request spends one. A full bucket is a burst that is allowed on purpose; the refill rate is the long-run limit.',
                      ['token buckets']),
    'leaky bucket': g('A limiter that queues accepted requests and lets them out at a fixed rate, so the service behind sees a steady stream. A request that would overflow the bucket is refused, which bounds the longest wait at capacity ÷ rate.',
                      ['leaky buckets']),
    'GCRA': g('The generic cell rate algorithm: a limiter that stores one time per user, when their next request is due. An accepted request pushes it one interval later; a request is refused when it would put the user further ahead of schedule than a tolerance allows. It behaves like a token bucket with a single stored number.',
              ['generic cell rate algorithm']),
    'concurrency limit': g('A limit on how many of a user\'s requests are being worked on at the same time, rather than on how many start per second. A request takes a slot when it starts and gives it back when it ends.',
                           ['concurrency limits']),
    'in flight': g('Started and not yet finished. The requests in flight are the load a service is carrying right now, however long ago they began.', ['in-flight']),
    'burst': g('Several requests arriving close together, faster than the long-run rate. A limiter either refuses a burst, allows it up to a bound (token bucket, GCRA), or accepts it and spreads it out (leaky bucket).', ['bursts']),
    'expiry': g('A time to live set on a stored key: when it runs out the store deletes the key by itself. It lets a limiter leave cleanup to the store, and makes anything that was never given back disappear eventually.',
                ['time to live', 'TTL', 'expires']),
    'atomic': g('Done as a single step that nothing else can come between: other clients see the state before it or after it, never halfway. "Add one and return the new value" as one atomic step gives two servers two different numbers.',
                ['atomic step', 'atomic increment', 'atomically']),
    'race': g('A race condition: the result depends on how the steps of two things running at the same time happen to interleave. Here, two servers both read the counter before either writes it, and both let the last request through.',
              ['race condition', 'race conditions'], 'race condition'),
    'Redis': g('An in-memory data store that many limiters use as their shared state. It runs one command at a time, so each command is atomic, and it has counters, key expiry, sorted sets and server-side scripts built in.'),
    'sorted set': g('A Redis collection of distinct members, each with a numeric score, kept in score order. With request times as scores, "drop everything older than the window" and "how many are left" are one command each.',
                    ['sorted sets']),
    'Lua script': g('A small program sent to Redis and run inside it from start to finish, with no other command in between (`EVAL`). It turns several steps (read, compute, write) into one atomic step, and only the answer crosses the network.',
                    ['one script', 'server-side script']),
}

MAIN = 'sysd.rate-limiting'
#: (id, label, category, {glossary | definition}, [(scene id, step id or None, label)])
CONCEPTS = [
    (MAIN, 'Rate Limiting', 'problem', {'glossary': 'rate limiter'}, [('fixed-window', None, f'The rule: {LIMIT} per {WINDOW} seconds')]),
    ('sysd.http-429', 'HTTP 429 Too Many Requests', 'concept', {'glossary': 'HTTP 429'}, [('fixed-window', 'limit', 'A request is refused')]),
    # The mechanisms, in the lesson's order.
    ('sysd.fixed-window-counter', 'Fixed Window Counter', 'technique', {'glossary': 'fixed window'}, [('fixed-window', None, 'Fixed window'), ('fixed-window', 'count', 'Count per window')]),
    ('sysd.sliding-window-log', 'Sliding Window Log', 'technique', {'glossary': 'sliding window log'}, [('sliding-log', None, 'Sliding window log'), ('sliding-log', 'slide', 'The window slides')]),
    ('sysd.sliding-window-counter', 'Sliding Window Counter', 'technique', {'glossary': 'sliding window counter'}, [('sliding-counter', None, 'Sliding window counter'), ('sliding-counter', 'weigh', 'Two counters, one estimate')]),
    ('sysd.token-bucket', 'Token Bucket', 'technique', {'glossary': 'token bucket'}, [('token-bucket', None, 'Token bucket'), ('token-bucket', 'burst', 'Spend a full bucket')]),
    ('sysd.leaky-bucket', 'Leaky Bucket', 'technique', {'glossary': 'leaky bucket'}, [('leaky-bucket', None, 'Leaky bucket')]),
    ('sysd.gcra', 'GCRA (One Timestamp)', 'technique', {'glossary': 'GCRA'}, [('gcra', None, 'One timestamp'), ('gcra', 'schedule', 'The schedule moves on')]),
    ('sysd.concurrency-limit', 'Concurrency Limit', 'technique', {'glossary': 'concurrency limit'}, [('concurrency', None, 'Concurrency limit'), ('concurrency', 'in-flight', 'Slots fill up')]),
    # The ideas the mechanisms rest on.
    ('sysd.decide-before-count', 'Decide Before You Count', 'invariant',
     {'definition': 'Read the counter and decide first; count only a request that is let through. A refusal then costs one read and changes nothing, so a client that keeps retrying cannot push its own counter up.'},
     [('fixed-window', 'limit', 'Reach the limit')]),
    ('sysd.key-expiry', 'Key Expiry (TTL)', 'technique', {'glossary': 'expiry'}, [('fixed-window', 'forget', 'Let the store forget'), ('sliding-log', 'redis', 'EXPIRE on the log'), ('sliding-counter', 'redis', 'A counter that outlives its window')]),
    ('sysd.window-edge-burst', 'Burst Across a Window Edge', 'problem',
     {'definition': f'A fixed window forgets everything at its edge, so a user can send {LIMIT} requests at the end of one window and {LIMIT} at the start of the next: twice the limit in a few seconds.'},
     [('sliding-log', 'edge', "Across the old window's edge")]),
    ('sysd.lazy-update', 'Update on Request, No Timer', 'technique',
     {'definition': 'State that changes with time (old entries to drop, tokens to add, slots past their deadline) is brought up to date at the start of each request, from the time that has passed. Nothing has to run between requests.'},
     [('sliding-log', 'slide', 'Forget on the way in'), ('token-bucket', 'refill', 'Refill by the clock'), ('concurrency', 'redis', 'Drop the expired slots')]),
    ('sysd.accuracy-vs-memory', 'Accuracy vs. Memory', 'analysis',
     {'definition': 'The log is exact and stores one time per request; the sliding counter stores two numbers and assumes the previous window\'s requests were spread evenly, so it can be off by a little. The error shrinks as limits grow.'},
     [('sliding-counter', 'approximate', 'Where the estimate is off')]),
    ('sysd.burst', 'Burst', 'concept', {'glossary': 'burst'}, [('token-bucket', 'burst', 'A burst allowed on purpose'), ('gcra', 'ahead', 'Running ahead is the burst')]),
    ('sysd.traffic-shaping', 'Smoothing: Delay, Not Just Refuse', 'technique',
     {'definition': 'Holding accepted requests and releasing them at a fixed rate, so the service behind sees a steady stream whatever the arrivals look like.'},
     [('leaky-bucket', 'smooth', 'A burst is smoothed')]),
    ('sysd.bounded-queue', 'Bounded Queue', 'data-structure',
     {'definition': 'A queue with a capacity: what would overflow it is refused at once. The capacity bounds both memory and the longest wait (capacity ÷ drain rate).'},
     [('leaky-bucket', 'overflow', 'The bucket overflows')]),
    ('sysd.slot-lease', 'Slot with a Deadline', 'technique',
     {'definition': 'Each request in flight holds a named slot that runs out at a deadline. A request that crashes never gives its slot back, but the slot expires by itself, so the user is not locked out.'},
     [('concurrency', 'release', 'A slot comes back'), ('concurrency', 'redis', 'A slot that expires')]),
    # Several servers, one store.
    ('sysd.shared-store', 'Shared Store', 'concept',
     {'definition': 'One store that every limiter server reads and writes, so all of them enforce the same limit. Whatever the limiter must not get wrong under concurrency has to be done by the store.'},
     [('atomic', None, 'Two servers, one store')]),
    ('sysd.race-condition', 'Race Condition (Read, Decide, Write)', 'problem', {'glossary': 'race'}, [('atomic', 'race', 'The race')]),
    ('sysd.atomic-operation', 'Atomic Operation', 'invariant', {'glossary': 'atomic'}, [('atomic', 'atomic', 'One atomic step')]),
    ('sysd.server-side-script', 'Server-Side Script', 'technique', {'glossary': 'Lua script'}, [('token-bucket', 'redis', 'Several steps, one script'), ('leaky-bucket', 'redis', 'A place in line, in one step'), ('gcra', 'redis', 'One number, still one step')]),
    ('sysd.redis', 'Redis', 'system', {'glossary': 'Redis'}, [('sliding-log', 'redis', 'Sliding log on Redis'), ('token-bucket', 'redis', 'Token bucket on Redis'), ('leaky-bucket', 'redis', 'Leaky bucket on Redis'), ('sliding-counter', 'redis', 'Sliding counter on Redis'), ('gcra', 'redis', 'GCRA on Redis'), ('concurrency', 'redis', 'Concurrency limit on Redis')]),
    ('sysd.redis-sorted-set', 'Sorted Set', 'data-structure', {'glossary': 'sorted set'}, [('sliding-log', 'redis', 'The log as a sorted set'), ('concurrency', 'redis', 'Slots scored by deadline')]),
]

r = lambda source, kind, target, description: {'source': source, 'target': target, 'type': kind, 'description': description}
RELATIONS = [
    *[r(f'sysd.{m}', 'solves', MAIN, why) for m, why in [
        ('fixed-window-counter', 'One counter per user per clock window.'),
        ('sliding-window-log', 'Counts the requests of the last window exactly.'),
        ('sliding-window-counter', 'Estimates the last window from two counters.'),
        ('token-bucket', 'Bounds the burst by the capacity and the long-run rate by the refill.'),
        ('leaky-bucket', 'Accepts up to a capacity and releases at a fixed rate.'),
        ('gcra', 'One due time per user, with a tolerance for running ahead.'),
    ]],
    r('sysd.concurrency-limit', 'related-to', MAIN, 'Limits how many requests are in flight rather than how often they start: the load a rate limit does not see.'),
    r('sysd.http-429', 'part-of', MAIN, 'What a refused request is answered with.'),
    # The order of the lesson: each mechanism answers what the one before leaves open.
    r('sysd.fixed-window-counter', 'prerequisite-of', 'sysd.sliding-window-log', 'The log exists to fix the fixed window\'s edge.'),
    r('sysd.fixed-window-counter', 'prerequisite-of', 'sysd.sliding-window-counter', 'The estimate is built from two fixed-window counters.'),
    r('sysd.sliding-window-log', 'prerequisite-of', 'sysd.sliding-window-counter', 'The counter approximates what the log measures exactly.'),
    r('sysd.token-bucket', 'prerequisite-of', 'sysd.leaky-bucket', 'The same bucket turned around: requests go in instead of tokens.'),
    r('sysd.token-bucket', 'prerequisite-of', 'sysd.gcra', 'GCRA gives the token bucket\'s behaviour from one stored time.'),
    # What each rests on.
    r('sysd.fixed-window-counter', 'maintains', 'sysd.decide-before-count', 'It reads and decides first, and counts only what it lets through.'),
    r('sysd.fixed-window-counter', 'uses', 'sysd.key-expiry', 'Each counter expires at the end of its own window.'),
    r('sysd.window-edge-burst', 'related-to', 'sysd.fixed-window-counter', 'The weakness of counting by the clock\'s windows.'),
    r('sysd.sliding-window-log', 'solves', 'sysd.window-edge-burst', 'It measures back from now, so there is no edge to cross.'),
    r('sysd.sliding-window-counter', 'solves', 'sysd.window-edge-burst', 'The previous window still counts, by its overlap.'),
    r('sysd.sliding-window-log', 'uses', 'sysd.lazy-update', 'Old times are dropped at the start of every request.'),
    r('sysd.token-bucket', 'uses', 'sysd.lazy-update', 'Tokens are added on each request, from the time since the last one.'),
    r('sysd.slot-lease', 'uses', 'sysd.lazy-update', 'Slots past their deadline are dropped when the next request starts.'),
    r('sysd.sliding-window-log', 'analyzed-by', 'sysd.accuracy-vs-memory', 'Exact, one stored time per request.'),
    r('sysd.sliding-window-counter', 'analyzed-by', 'sysd.accuracy-vs-memory', 'Two numbers per user, and an estimate.'),
    r('sysd.token-bucket', 'related-to', 'sysd.burst', 'A full bucket is a burst allowed on purpose.'),
    r('sysd.gcra', 'related-to', 'sysd.burst', 'How far the due time runs ahead of now is the burst used so far.'),
    r('sysd.leaky-bucket', 'uses', 'sysd.traffic-shaping', 'Its drain rate is what the service behind sees.'),
    r('sysd.leaky-bucket', 'uses', 'sysd.bounded-queue', 'The bucket is a queue with a capacity.'),
    r('sysd.traffic-shaping', 'related-to', 'sysd.burst', 'A burst is accepted and spread out instead of passed on.'),
    r('sysd.concurrency-limit', 'uses', 'sysd.slot-lease', 'Every way out must give the slot back; the deadline covers the ways that do not.'),
    r('sysd.slot-lease', 'related-to', 'sysd.key-expiry', 'The same idea per slot: what is never given back disappears by itself.'),
    # One store, several servers.
    r('sysd.race-condition', 'related-to', 'sysd.shared-store', 'It appears as soon as two servers read and write the same state.'),
    r('sysd.atomic-operation', 'solves', 'sysd.race-condition', 'Nothing can come between the read and the write when they are one step.'),
    r('sysd.server-side-script', 'specializes', 'sysd.atomic-operation', 'An atomic step you write yourself, for logic no single command covers.'),
    r('sysd.token-bucket', 'uses', 'sysd.server-side-script', 'Read, refill, spend and write must be one unit.'),
    r('sysd.leaky-bucket', 'uses', 'sysd.server-side-script', 'Read, drain, take a place in line and write must be one unit, and the script answers with the wait.'),
    r('sysd.decide-before-count', 'related-to', 'sysd.atomic-operation', 'An atomic increment counts first and decides after: it gives this up, unless the whole decision runs as one script.'),
    r('sysd.redis', 'uses', 'sysd.shared-store', 'The store the limiter servers share in this lesson.'),
    r('sysd.redis-sorted-set', 'part-of', 'sysd.redis', 'One of its built-in data structures.'),
    r('sysd.server-side-script', 'part-of', 'sysd.redis', 'Run with EVAL, from start to finish with nothing in between.'),
    r('sysd.key-expiry', 'part-of', 'sysd.redis', 'Set with EXPIRE; the store deletes the key itself.'),
    r('sysd.sliding-window-log', 'uses', 'sysd.redis-sorted-set', 'Request times as scores: drop a range, count, add.'),
    r('sysd.slot-lease', 'uses', 'sysd.redis-sorted-set', 'Slots as members, deadlines as scores.'),
]

#: The mechanism each file's function implements: its hover note opens the graph there.
FILE_CONCEPT = {
    'fixed-window': ('sysd.fixed-window-counter', ['sysd.decide-before-count', 'sysd.key-expiry']),
    'sliding-log': ('sysd.sliding-window-log', ['sysd.window-edge-burst', 'sysd.lazy-update']),
    'sliding-log-redis': ('sysd.sliding-window-log', ['sysd.redis-sorted-set', 'sysd.key-expiry']),
    'sliding-counter': ('sysd.sliding-window-counter', ['sysd.fixed-window-counter', 'sysd.accuracy-vs-memory']),
    'sliding-counter-redis': ('sysd.sliding-window-counter', ['sysd.key-expiry', 'sysd.redis']),
    'token-bucket': ('sysd.token-bucket', ['sysd.burst', 'sysd.lazy-update']),
    'token-bucket-redis': ('sysd.token-bucket', ['sysd.server-side-script', 'sysd.atomic-operation']),
    'leaky-bucket': ('sysd.leaky-bucket', ['sysd.traffic-shaping', 'sysd.bounded-queue']),
    'leaky-bucket-redis': ('sysd.leaky-bucket', ['sysd.server-side-script', 'sysd.atomic-operation']),
    'gcra': ('sysd.gcra', ['sysd.token-bucket', 'sysd.burst']),
    'gcra-redis': ('sysd.gcra', ['sysd.server-side-script', 'sysd.atomic-operation']),
    'concurrency': ('sysd.concurrency-limit', ['sysd.slot-lease']),
    'concurrency-redis': ('sysd.concurrency-limit', ['sysd.slot-lease', 'sysd.redis-sorted-set']),
    'atomic': ('sysd.atomic-operation', ['sysd.race-condition', 'sysd.fixed-window-counter']),
}
#: The concept a Redis command's hover note explains.
COMMAND_CONCEPT = {
    'INCR': ('sysd.atomic-operation', ['sysd.race-condition']),
    'EXPIRE': ('sysd.key-expiry', []),
    'EVAL': ('sysd.server-side-script', ['sysd.atomic-operation']),
    'ZREMRANGEBYSCORE': ('sysd.redis-sorted-set', ['sysd.lazy-update']),
    'ZREM': ('sysd.redis-sorted-set', ['sysd.slot-lease']),
}


def annotation_concepts(file_id: str, name: str, functions) -> dict | None:
    """The `concepts` of one named annotation, or None when it explains an ordinary name."""
    found = FILE_CONCEPT[file_id] if name in functions else COMMAND_CONCEPT.get(name.removeprefix('REDIS '))
    return {'main': found[0], **({'related': found[1]} if found[1] else {})} if found else None


def knowledge_graph(scenes: list[dict]) -> dict:
    """The lesson's knowledgeGraph, each place resolved to its scene and step index."""
    index = {s['id']: k for k, s in enumerate(scenes)}

    def place(scene, step, label):
        k = index[scene]
        at = {} if step is None else {'step': next(i for i, st in enumerate(scenes[k]['steps']) if st['id'] == step)}
        return {'scene': k, **at, 'label': label}

    concepts = [{'id': cid, 'label': label, 'category': category, **how, 'refs': [place(*p) for p in places]} for cid, label, category, how, places in CONCEPTS]
    return {'mainConcept': MAIN, 'concepts': concepts, 'relations': RELATIONS}
