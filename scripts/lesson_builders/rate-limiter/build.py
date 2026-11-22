"""Write scenes/draft/rate-limiter.json: a fixed-window rate limiter as traced pseudocode.

The Code panel shows structured English pseudocode (docs/pseudocode-language.md). What runs, here and now, is the
Python in simulation.py; each frame it records names the pseudocode line it shows, so the panel follows the run as
it follows Python. The lesson carries the pseudocode and the trace, never the Python.

Run: ./run.sh scripts/lesson_builders/rate-limiter/build.py
"""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT / 'scripts'))
sys.path.insert(0, str(HERE))
from _json_format import dumps_compact_leaves  # noqa: E402
import simulation  # noqa: E402
from simulation import LIMIT, PSEUDOCODE, WINDOW, line_of  # noqa: E402

FILE, SCENE = 'fixed-window', 'fixed-window'
OUT = ROOT / 'scenes' / 'draft' / 'rate-limiter.json'
GREEN, RED, GOLD = '#77bfae', '#e8776f', '#f1cc59'
RANGE = [[-9, 9], [-8, 5], [-2, 2]]
CAMERA = {'position': [0, -0.7, 17], 'target': [0, -0.7, 0]}

# The conceptual leaps, in the order the scene's steps bring them up. A leap is something the design needs that is
# not obvious until the problem it answers is seen.
LEAPS = [
    {'step': 'count', 'title': 'Cut time into windows, and count per window',
     'problem': 'To know whether a user is over the limit you would have to remember when each of their requests came.',
     'insight': 'Cut time into fixed windows and keep one number per user per window. The window is part of the key, so an old window\'s requests stop counting without anyone looking at them again.'},
    {'step': 'limit', 'title': 'Decide before you count',
     'problem': 'If every request is counted first and checked after, a client that keeps retrying pushes its own counter up while it is being refused.',
     'insight': 'Read the counter and decide first. Only a request that is let through is counted, so a refusal costs one read and changes nothing.'},
    {'step': 'forget', 'title': 'Let the store forget',
     'problem': 'One counter per user per window is a new key every ten seconds for every user: the store fills with counters nobody will read again.',
     'insight': 'Give each key an expiry at the end of its own window when it is created. The store deletes it, and the limiter never has to clean up.'},
]

STEPS = {
    'count': ('Count each user in each window', 'Three requests arrive. Watch which counter each one touches.'),
    'limit': ('Reach the limit', 'ada keeps sending. Watch what a refused request does to the store.'),
    'forget': ('A new window', 'Time passes into the next window. Watch what happens to the old counters.'),
}


def section(id, title, start, end, hint):
    return {'id': id, 'title': title, 'from': line_of(start), 'to': line_of(end), 'hint': hint}


SECTIONS = [
    section('which-counter', 'Which counter', 'Procedure Allow-Request', 'key ←', 'The window the time falls in, and the key for this user in it.'),
    section('decide', 'Decide before counting', 'READ the counter', 'Return rejected', 'Read the count; at the limit, refuse and stop, writing nothing.'),
    section('count', 'Count, and let it expire', 'INCREMENT the counter', 'Set the key to expire', 'Count this request; a new key is told when to disappear.'),
    section('forward', 'Let it through', 'Forward the request', 'Return allowed', 'The API serves the request.'),
]

ANNOTATIONS = [
    {'name': 'Allow-Request', 'text': f'Decides one request: let it through to the API, or refuse it. At most {LIMIT} requests per user in each {WINDOW}-second window.'},
    {'name': 'user', 'text': 'Who is asking: the limit is per user.'},
    {'name': 'now', 'text': 'The time the request arrives, in seconds.'},
    {'name': 'window', 'text': f'Which {WINDOW}-second stretch of time `now` is in: 0 for seconds 0 to {WINDOW - 1}, 1 for {WINDOW} to {2 * WINDOW - 1}, and so on.'},
    {'name': 'key', 'text': 'The name of one counter in the store: one user in one window.'},
    {'name': 'count', 'text': 'How many of this user\'s requests were let through in this window so far.'},
    {'name': 'limit', 'text': f'How many requests a user may make per window: {LIMIT} here.'},
]


def elements(table):
    """What the scene draws for one part of the run: the diagram, the store's counters and the log of decisions."""
    col = lambda c: f"dataTable('{table}', frame, '{c}')"
    ref = lambda text: {'file': FILE, 'line': line_of(text)}
    port = lambda id, side, offset=0: {'id': id, 'side': side, 'offset': offset}
    block = lambda id, label, kind, x, y, text, ports, code: {
        'id': id, 'label': label, 'kind': kind, 'position': [x, y, 0], 'size': [4.6, 1.9, 0.18], 'textExpr': col(text), 'ports': ports, 'codeRef': ref(code)}
    wire = lambda id, a, b, flow, **more: {'id': id, 'from': {'block': a[0], 'port': a[1]}, 'to': {'block': b[0], 'port': b[1]}, 'activeExpr': col(flow), **more}
    return [
        {'id': 'system', 'type': 'system_dag', 'label': 'Rate limiter in front of the API', 'pipeRadius': 0.055,
         'blocks': [
             block('client', 'Client', 'client', -6.0, 3.2, 'clientText', [port('out', 'right', 0.35), port('back', 'right', -0.35)], 'Procedure Allow-Request'),
             block('limiter', 'Rate limiter', 'gateway', 0.0, 3.2, 'limiterText', [port('in', 'left', 0.35), port('refuse', 'left', -0.35), port('out', 'right'), port('store', 'bottom')], 'If count ≥ limit'),
             block('api', 'API', 'service', 6.0, 3.2, 'apiText', [port('in', 'left')], 'Forward the request'),
             block('store', 'Counter store', 'database', 0.0, 0.1, 'storeText', [port('io', 'top')], 'READ the counter'),
         ],
         'connections': [
             wire('request', ('client', 'out'), ('limiter', 'in'), 'flow_in'),
             wire('refuse', ('limiter', 'refuse'), ('client', 'back'), 'flow_reject', activeColor=RED),
             wire('forward', ('limiter', 'out'), ('api', 'in'), 'flow_api', activeColor=GREEN),
             wire('counter', ('limiter', 'store'), ('store', 'io'), 'flow_store'),
         ]},
        # The store, entry by entry: one counter per user per window, the one in hand lit.
        {'id': 'counters', 'type': 'dict', 'label': 'counters in the store', 'origin': [0, -2.5, 0], 'cellSize': 2.6,
         'lengthExpr': f"arrayCount({col('keys')})", 'keyExpr': f"arrayAt({col('keys')}, idx)", 'valueExpr': f"arrayAt({col('counts')}, idx)",
         'highlightExpr': f"idx == {col('active')}", 'axisLabels': 'plane', 'codeRef': ref('INCREMENT the counter')},
        {'id': 'expiry', 'type': 'array', 'itemType': 'string', 'origin': [0, -3.8, 0], 'cellSize': 2.6, 'fontSize': 13,
         'showIndices': False, 'lengthExpr': f"arrayCount({col('ttl')})", 'valueExpr': f"arrayAt({col('ttl')}, idx)", 'axisLabels': 'plane',
         'color': '#8fa8be', 'codeRef': ref('Set the key to expire')},
        # Every request so far: green got through, red was refused.
        {'id': 'decisions', 'type': 'array', 'label': 'requests so far', 'itemType': 'string', 'origin': [0, -6.0, 0], 'cellSize': 1.7, 'fontSize': 13,
         'showIndices': False, 'lengthExpr': f"arrayCount({col('log')})", 'valueExpr': f"arrayAt({col('log')}, idx)", 'axisLabels': 'plane',
         'colorExpr': f"arrayAt({col('logOk')}, idx) == 1 ? '{GREEN}' : '{RED}'"},
    ]


def step(id, table, frames):
    title, description = STEPS[id]
    col = lambda c: f"dataTable('{table}', frame, '{c}')"
    leap = next(x for x in LEAPS if x['step'] == id)
    return {
        'id': id, 'title': title, 'description': description, 'descriptionExpr': col('message'),
        'remove': [{'id': '*'}, {'type': 'slider'}],
        'sliders': [{'id': 'frame', 'label': 'Execution state', 'min': 0, 'max': len(frames) - 1, 'step': 1, 'default': 0}],
        'codeRef': {'file': FILE, 'lineExpr': col('line')},
        'prompt': (f"This step is about one design decision of a fixed-window rate limiter: {leap['title']}. The problem it answers: {leap['problem']} "
                   f"The insight: {leap['insight']} Lead the learner to it with questions about what they see in the run (which counter a request touches, "
                   "what a refused request writes, what the store holds) before stating it. The code is pseudocode: talk about what the system does, not about syntax."),
        'add': elements(table),
    }


def markdown():
    leaps = '\n'.join(f"{k}. **{x['title']}** (step {k}, “{STEPS[x['step']][0]}”). {x['problem']} {x['insight']}" for k, x in enumerate(LEAPS, 1))
    return f"""# Rate limiter: a fixed window

A rate limiter stands in front of an API and decides, for every request, whether to let it through. The rule here: **at most {LIMIT} requests per user in any {WINDOW}-second window**.

The Code panel shows the limiter as pseudocode. Step through the run: each state lights the line that describes what the limiter just did, and the diagram shows where the request and the counters are.

**Conceptual leaps: {len(LEAPS)}.** Each step of this scene brings up one.

{leaps}

**What this version leaves open.** A user can send {LIMIT} requests at the end of one window and {LIMIT} more at the start of the next: {2 * LIMIT} in a few seconds. And two limiter servers can both read the same count before either adds to it. Sliding windows, token buckets and an atomic increment answer these; they are other scenes."""


def build():
    run = simulation.run()
    frames = run['frames']
    tables = {'count': 'trace', 'limit': 'limit', 'forget': 'forget'}
    code_file = {
        'id': FILE, 'path': 'rate_limiter/fixed_window.pseudo', 'language': 'pseudocode', 'source': PSEUDOCODE,
        'sections': SECTIONS, 'annotations': ANNOTATIONS,
        'locations': [{'line': f['line'], 'scene': SCENE, 'step': part, 'snapshot': k, 'label': f"{STEPS[part][0]} · {f['message']}"}
                      for part in tables for k, f in enumerate(frames[part])],
    }
    scene = {
        'id': SCENE, 'title': 'Fixed window', 'description': 'A rate limiter that counts each user\'s requests in fixed windows of time.',
        'range': RANGE, 'camera': CAMERA,
        'data': {table: frames[part] for part, table in tables.items()},
        'markdown': markdown(),
        'prompt': ('A fixed-window rate limiter, shown as structured English pseudocode traced by a real simulation. Help the learner see why each '
                   'line is there: what would go wrong without it. The pseudocode is not Python: never ask for syntax, and accept the learner\'s own wording.'),
        'elements': [],
        'steps': [step(part, table, frames[part]) for part, table in tables.items()],
        'stepPlayback': {'slider': 'frame', 'intervalMs': 1300},
        'codeRef': {'file': FILE, 'lineExpr': "dataTable('trace', frame, 'line')"},
    }
    return {'title': 'Rate Limiter', 'codeFiles': [code_file], 'scenes': [scene]}


if __name__ == '__main__':
    lesson = build()
    OUT.write_text(dumps_compact_leaves(lesson) + '\n', encoding='utf-8')
    print('wrote', OUT.relative_to(ROOT), len(lesson['scenes']), 'scene,', sum(len(v) for v in lesson['scenes'][0]['data'].values()), 'frames')
