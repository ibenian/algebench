"""Write scenes/draft/rate-limiter.json: rate limiting, one mechanism per scene, as traced pseudocode.

The Code panel shows structured English pseudocode (docs/pseudocode-language.md). What runs, here and now, is the
Python simulation in each mechanism's module; each frame it records names the pseudocode line it shows, so the panel
follows the run as it follows Python. The lesson carries the pseudocode and the traces, never the Python.

Run: ./run.sh scripts/lesson_builders/rate-limiter/build.py
"""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT / 'scripts'))
sys.path.insert(0, str(HERE))
from _json_format import dumps_compact_leaves  # noqa: E402
import knowledge  # noqa: E402
import atomic, concurrency, concurrency_redis, fixed_window, gcra, gcra_redis, leaky_bucket, leaky_bucket_redis, sliding_counter_redis, sliding_counter, sliding_log, sliding_log_redis, token_bucket, token_bucket_redis  # noqa: E402,E401

#: The scenes, in teaching order: each one answers what the one before it leaves open.
MECHANISMS = [fixed_window, sliding_log, sliding_counter, token_bucket, leaky_bucket, gcra, concurrency, atomic]
#: Code a scene shows in a step of its own (the mechanism as written for Redis), listed after its scene's file.
ALSO = {sliding_log: sliding_log_redis, sliding_counter: sliding_counter_redis, token_bucket: token_bucket_redis, leaky_bucket: leaky_bucket_redis,
        gcra: gcra_redis, concurrency: concurrency_redis}
FILES = [f for m in MECHANISMS for f in (m, ALSO.get(m)) if f]
OUT = ROOT / 'scenes' / 'draft' / 'rate-limiter.json'
GREEN, RED = '#77bfae', '#e8776f'
RANGE = [[-9, 9], [-12, 6], [-2, 2]]


def line_of(source, text):
    found = [i + 1 for i, line in enumerate(source.split('\n')) if text in line]
    if len(found) != 1:
        raise ValueError(f'{text!r} names {len(found)} pseudocode lines')
    return found[0]


def sections(mod):
    """The code's teaching structure: each section from its first line to its last, running on over blank lines."""
    lines = mod.PSEUDOCODE.split('\n')
    out = [{'id': i, 'title': t, 'from': line_of(mod.PSEUDOCODE, a), 'to': line_of(mod.PSEUDOCODE, b), 'hint': h} for i, t, a, b, h in mod.SECTIONS]
    for k, s in enumerate(out):
        stop = out[k + 1]['from'] - 1 if k + 1 < len(out) else len(lines)
        while s['to'] < stop and not lines[s['to']].strip():
            s['to'] += 1
    covered = [n for s in out for n in range(s['from'], s['to'] + 1)]
    assert covered == list(range(1, len(lines) + 1)), f'{mod.ID}: sections leave lines out or overlap'
    return out


def elements(table, shown, labels, pair=False):
    """What a step draws: the diagram, the store entry by entry, the log of decisions, and the function's names.
    `shown` is the module whose code the step runs (its file and names); `pair`: two limiter servers, A and B."""
    col = lambda c: f"dataTable('{table}', frame, '{c}')"
    ref = lambda text: {'file': shown.ID, 'line': line_of(shown.PSEUDOCODE, text)}
    heading = shown.PSEUDOCODE.split('\n')[0]
    port = lambda id, side, offset=0: {'id': id, 'side': side, 'offset': offset}
    block = lambda id, label, kind, x, y, text, ports, w=3.6: {
        'id': id, 'label': label, 'kind': kind, 'position': [x, y, 0], 'size': [w, 1.9, 0.18], 'textExpr': col(text), 'ports': ports,
        'codeRef': {'file': shown.ID, 'line': 1}}
    wire = lambda id, a, b, flow, **more: {'id': id, 'from': {'block': a[0], 'port': a[1]}, 'to': {'block': b[0], 'port': b[1]}, 'activeExpr': col(flow), **more}
    drop = -3.6 if pair else -0.6   # room under the diagram; two limiters stand one above the other, so more
    # Code written for Redis says so in the diagram too: the store is Redis.
    on_redis = '[REDIS]' in shown.PSEUDOCODE
    if pair:
        blocks = [
            block('client', 'Client', 'client', -5.8, 2.0, 'clientText', [port('a', 'right', 0.5), port('b', 'right', -0.5)]),
            block('a', 'Limiter A', 'gateway', 0.0, 3.7, 'aText', [port('in', 'left', 0.45), port('out', 'right'), port('store', 'left', -0.45)]),
            block('b', 'Limiter B', 'gateway', 0.0, 0.3, 'bText', [port('in', 'left'), port('out', 'right'), port('store', 'bottom', -0.6)]),
            block('api', 'API', 'service', 5.8, 2.0, 'apiText', [port('a', 'left', 0.5), port('b', 'left', -0.5)]),
            block('store', 'Redis (shared)' if on_redis else 'Shared store', 'database', -2.9, -3.2, 'storeText', [port('a', 'top', -0.7), port('b', 'top', 0.7)]),
        ]
        wires = [wire(f'request-{x}', ('client', x), (x, 'in'), f'flow_in_{x}') for x in 'ab']
        wires += [wire(f'forward-{x}', (x, 'out'), ('api', x), f'flow_api_{x}', activeColor=GREEN) for x in 'ab']
        wires += [wire(f'counter-{x}', (x, 'store'), ('store', x), f'flow_store_{x}') for x in 'ab']
    else:
        blocks = [
            block('client', 'Client', 'client', -5.8, 3.2, 'clientText', [port('out', 'right', 0.35), port('back', 'right', -0.35)]),
            block('limiter', 'Rate limiter', 'gateway', 0.0, 3.2, 'limiterText', [port('in', 'left', 0.35), port('refuse', 'left', -0.35), port('out', 'right'), port('store', 'bottom', -0.6)]),
            block('api', 'API', 'service', 5.8, 3.2, 'apiText', [port('in', 'left')]),
            block('store', 'Redis' if on_redis else 'Store', 'database', -2.9, -0.5, 'storeText', [port('io', 'top')]),
        ]
        wires = [wire('request', ('client', 'out'), ('limiter', 'in'), 'flow_in'), wire('refuse', ('limiter', 'refuse'), ('client', 'back'), 'flow_reject', activeColor=RED),
                 wire('forward', ('limiter', 'out'), ('api', 'in'), 'flow_api', activeColor=GREEN), wire('counter', ('limiter', 'store'), ('store', 'io'), 'flow_store')]
    names = [n for n, _ in shown.NAMES]
    return [
        {'id': 'system', 'type': 'system_dag', 'label': 'Rate limiter in front of the API', 'pipeRadius': 0.055, 'blocks': blocks, 'connections': wires},
        # The store, entry by entry, the one in hand lit.
        {'id': 'store-entries', 'type': 'dict', 'label': labels[0], 'labelPosition': [-3.4, -1.75 + drop, 0], 'origin': [-5.2, -2.9 + drop, 0], 'cellSize': 2.6,
         'lengthExpr': f"arrayCount({col('keys')})", 'keyExpr': f"arrayAt({col('keys')}, idx)", 'valueExpr': f"arrayAt({col('vals')}, idx)",
         'highlightExpr': f"idx == {col('active')}", 'axisLabels': 'plane'},
        {'id': 'store-notes', 'type': 'array', 'itemType': 'string', 'origin': [-5.2, -4.2 + drop, 0], 'cellSize': 2.6, 'fontSize': 13,
         'showIndices': False, 'lengthExpr': f"arrayCount({col('notes')})", 'valueExpr': f"arrayAt({col('notes')}, idx)", 'axisLabels': 'plane', 'color': '#8fa8be'},
        # Every request so far, tagged with when it came: green got through, red was refused. A list, not a dictionary
        # (two requests may share a tag), so an array whose cells show a tag where an array shows its index.
        {'id': 'decisions', 'type': 'array', 'label': 'served requests so far', 'labelPosition': [-3.4, -5.6 + drop, 0], 'itemType': 'string', 'origin': [-6.0, -6.7 + drop, 0],
         'cellSize': 1.5, 'lengthExpr': f"arrayCount({col('log')})", 'keyExpr': f"arrayAt({col('logTag')}, idx)", 'valueExpr': f"arrayAt({col('log')}, idx)",
         'axisLabels': 'plane', 'colorExpr': f"arrayAt({col('logOk')}, idx) == 1 ? '{GREEN}' : '{RED}'"},
        # The function's names: the Code panel reads these rows and shows each value beside the line that last set it (ln_<name>).
        *[{'id': name, 'type': 'expression_label', 'position': [4.4, -2.0 + drop, 0], 'textExpr': col(f'{name}Text'),
           'codeRef': {'file': shown.ID, 'lineExpr': col(f'ln_{name}')}} for name in names],
        # The command a tagged line really sent, with values in place of names, beside that line in the Code panel.
        # In the view it stands alone above the diagram, so the names' panel keeps its width.
        *([{'id': 'sent', 'type': 'expression_label', 'position': [0, 6.4 if pair else 5.6, 0], 'textExpr': col('sentText'),
            'codeRef': {'file': shown.ID, 'lineExpr': col('ln_sent')}}] if on_redis else []),
        # Summaries: not names of the function, so tied to no line.
        *([{'id': 'server', 'type': 'expression_label', 'position': [4.4, -2.0 + drop, 0], 'textExpr': col('serverText')}] if pair else []),
        {'id': 'tally', 'type': 'expression_label', 'position': [4.4, -2.0 + drop, 0], 'textExpr': col('tallyText')},
    ]


def camera(pair):
    y = -3.0 if pair else -1.8
    return {'position': [0, y, 22 if pair else 19], 'target': [0, y, 0]}


def markdown(mod, k):
    first = 2 if hasattr(mod, 'explore') else 1   # a playground step comes before the run's steps
    leaps = '\n'.join(f"{n}. **{x['title']}** (step {n + first - 1}, “{mod.STEPS[x['step']][0]}”). {x['problem']} {x['insight']}" for n, x in enumerate(mod.LEAPS, 1))
    order = ''
    if k == 0:
        rows = '\n'.join(f"| {n} | {m.TITLE} | {m.DESCRIPTION} |" for n, m in enumerate(MECHANISMS, 1))
        order = f"\n\n**The lesson, in order.** Each scene answers what the one before leaves open.\n\n| # | Mechanism | Idea |\n| --- | --- | --- |\n{rows}"
    return (f"# {mod.TITLE}\n\n{mod.INTRO}\n\nThe Code panel shows the limiter as pseudocode. Step through the run: each state lights the line that describes what "
            f"the limiter just did, and the diagram shows where the request and the stored state are.\n\n**Conceptual leaps: {len(mod.LEAPS)}.** Each step of the run brings up one.\n\n"
            f"{leaps}\n\n**What this version leaves open.** {mod.LEAVES_OPEN}{order}")


def visible(col, when, others):
    """One panel at a time: a panel tied to a request shows while that request is decided, the step's own panel otherwise."""
    if when is not None:
        return {'visibleExpr': f"{col('now')} == {when}"}
    return {'visibleExpr': ' and '.join(f"{col('now')} != {w}" for w in others)} if others else {}


def annotation(mod, name, text):
    """A hover note; one that explains a concept of the Knowledge Graph says which, and gets a button to it. The
    note on a script's EVAL also opens the real script, where the module keeps one."""
    concepts = knowledge.annotation_concepts(mod.ID, name, mod.FUNCTIONS)
    see = {'file': f'{mod.ID}-lua', 'label': 'the real Lua script'} if name == 'REDIS EVAL' and hasattr(mod, 'LUA') else None
    return {'name': name, 'text': text, **({'concepts': concepts} if concepts else {}), **({'see': see} if see else {})}


def reference(mod):
    """The real script behind a pseudocode file: a code file of its own, shown for reference, with the way back."""
    back = {'file': mod.ID, 'line': line_of(mod.PSEUDOCODE, '[REDIS] EVAL'), 'label': 'the pseudocode'}
    return {'id': f'{mod.ID}-lua', 'path': mod.LUA_PATH, 'language': 'lua', 'source': mod.LUA, 'locations': [],
            'annotations': [{'line': 1, 'endLine': 2, 'see': back,
                             'text': 'The real script for this step: what Redis runs when the limiter sends `EVAL`. The pseudocode\'s indented block says the same thing in plain words.'}]}


def build():
    by_id = {m.ID: m for m in FILES}
    files = {m.ID: {'id': m.ID, 'path': m.PATH, 'language': 'pseudocode', 'source': m.PSEUDOCODE, 'sections': sections(m),
                    'annotations': [annotation(m, n, t) for n, t in [*m.FUNCTIONS.items(), *m.NAMES, *getattr(m, 'NOTES', [])]], 'locations': []} for m in FILES}
    scenes = []
    for k, mod in enumerate(MECHANISMS):
        run = mod.run()
        shows = run.get('files', {})
        pair = mod is atomic
        steps, data = [], {}
        for n, (part, frames) in enumerate(run['frames'].items()):
            table = 'trace' if n == 0 else part
            shown = by_id[shows.get(part, mod.ID)]
            title, description = mod.STEPS[part]
            leap = next(x for x in mod.LEAPS if x['step'] == part)
            col = lambda c, table=table: f"dataTable('{table}', frame, '{c}')"
            data[table] = frames
            files[shown.ID]['locations'] += [{'line': f['line'], 'scene': mod.ID, 'step': part, 'snapshot': i, 'label': f"{mod.TITLE} · {title} · {f['message']}"}
                                             for i, f in enumerate(frames)]
            steps.append({
                'id': part, 'title': title, 'description': description, 'descriptionExpr': col('message'),
                'remove': [{'id': '*'}, {'type': 'slider'}],
                'sliders': [{'id': 'frame', 'label': 'Execution state', 'min': 0, 'max': len(frames) - 1, 'step': 1, 'default': 0},
                            *(mod.bound_sliders(col) if hasattr(mod, 'bound_sliders') else [])],
                'codeRef': {'file': shown.ID, 'lineExpr': col('line')},
                'prompt': (f"This step is about one design decision of a rate limiter ({mod.TITLE.lower()}): {leap['title']}. The problem it answers: {leap['problem']} "
                           f"The insight: {leap['insight']} Lead the learner to it with questions about what they see in the run (what is read, what is written, what the "
                           "store holds) before stating it. The code is pseudocode: talk about what the system does, not about syntax."),
                # A mechanism may explain a step's idea in panels over the view; one tied to a request shows while it is decided.
                **({'info': [{'id': f'{mod.ID}-{part}-info-{i}', 'title': t, 'position': getattr(mod, 'INFO_AT', 'bottom-left'), 'content': text,
                              **visible(col, when, [w for _, _, w in mod.INFO[part] if w is not None])}
                             for i, (t, text, when) in enumerate(mod.INFO[part])]} if part in getattr(mod, 'INFO', {}) else {}),
                # ... and may draw something of its own beside the usual layout.
                'add': elements(table, shown, (shown.STORE_LABEL, shown.NOTES_LABEL) if shown is not fixed_window or mod is fixed_window else (mod.STORE_LABEL, mod.NOTES_LABEL), pair)
                       + (mod.timeline(col, frames) if hasattr(mod, 'timeline') else []),
            })
        # A mechanism may open with a step that has sliders of its own in place of a run.
        if hasattr(mod, 'explore'):
            # It has a camera of its own, so the steps after it say theirs: a step keeps the last camera set.
            for st in steps:
                st['camera'] = getattr(mod, 'VIEW', {}).get('camera', camera(pair))
            steps.insert(0, mod.explore(mod.ID, line_of(mod.PSEUDOCODE, mod.EXPLORE_LINE)))
            # What it draws may be simulated at build time for every setting of its sliders: a table of its own.
            if hasattr(mod, 'PLAY'):
                data[f"{mod.ID.split('-')[0]}Play"] = mod.PLAY
        first = by_id[shows.get(next(iter(run['frames'])), mod.ID)]
        # A mechanism may carry derivations (PROOFS); their steps name scene steps by id.
        index = {st['id']: i for i, st in enumerate(steps)}
        proof = [{**pf, 'steps': [{**ps, 'sceneStep': index[ps['sceneStep']]} if 'sceneStep' in ps else ps for ps in pf['steps']]}
                 for pf in getattr(mod, 'PROOFS', [])]
        scenes.append({
            'id': mod.ID, 'title': mod.TITLE, 'description': mod.DESCRIPTION, 'range': RANGE, 'camera': camera(pair), **getattr(mod, 'VIEW', {}), 'data': data, 'markdown': markdown(mod, k),
            'prompt': (f"A rate limiter ({mod.TITLE.lower()}), shown as structured English pseudocode traced by a real simulation. Help the learner see why each line is "
                       "there: what would go wrong without it. The pseudocode is not Python: never ask for syntax, and accept the learner's own wording."),
            'elements': [], 'steps': steps, 'stepPlayback': {'slider': 'frame', 'intervalMs': 1300},
            'codeRef': {'file': first.ID, 'lineExpr': "dataTable('trace', frame, 'line')"},
            **({'proof': proof} if proof else {}),
        })
    # A real script is listed right after the pseudocode it stands behind.
    listed = [f for m in FILES for f in (files[m.ID], reference(m) if hasattr(m, 'LUA') else None) if f]
    return {'title': 'Rate Limiter', 'glossary': knowledge.GLOSSARY, 'knowledgeGraph': knowledge.knowledge_graph(scenes),
            'codeFiles': listed,
            # A mechanism may say how its code is derived from another's (docs/code-derivations.md).
            'codeDerivations': [d for m in MECHANISMS for d in getattr(m, 'CODE_DERIVATIONS', [])],
            'scenes': scenes}


if __name__ == '__main__':
    lesson = build()
    OUT.write_text(dumps_compact_leaves(lesson) + '\n', encoding='utf-8')
    print('wrote', OUT.relative_to(ROOT), len(lesson['scenes']), 'scenes,', sum(len(v) for s in lesson['scenes'] for v in s['data'].values()), 'frames')
