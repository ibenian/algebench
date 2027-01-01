"""Write scenes/draft/interview-questions-2026.json: the big-tech interview questions of 2024–2026 worth learning, in
study order. An index scene (a clickable map of every question, coloured by tier, with a view per company) and one
scene per question: who asked it, at what level, in which round, when, on what evidence, its follow-ups, and the
AlgeBench scenes that already teach it. Each question's steps are laid out; their visualizations come later.

The questions and what the research reported about them are in questions.py.

Run: ./run.sh scripts/lesson_builders/interview-questions-2026/build.py
"""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path[:0] = [str(ROOT), str(ROOT / 'scripts')]
sys.path.insert(0, str(HERE))
from _json_format import dumps_compact_leaves  # noqa: E402
from backend.visual_identity import stamped  # noqa: E402
import knowledge  # noqa: E402
import lru_cache  # noqa: E402
import number_of_islands  # noqa: E402
import lfu_cache  # noqa: E402
import course_schedule  # noqa: E402
import rate_limiter  # noqa: E402
import serialize_tree  # noqa: E402
import word_break  # noqa: E402
import min_window  # noqa: E402
import intervals  # noqa: E402
import merge_lists  # noqa: E402
import subarray_sum  # noqa: E402
import trapping_water  # noqa: E402
import word_ladder  # noqa: E402
import derivations  # noqa: E402
import function_notes  # noqa: E402
import alternatives  # noqa: E402
import proofs  # noqa: E402
from questions import COMPANIES, COMPANY_COLOR, EVIDENCE, QUESTIONS, TIER_FILL, TIERS  # noqa: E402

OUT = ROOT / 'scenes/draft/interview-questions-2026.json'
RANGE = [[-7, 10], [-5, 5], [-2, 2]]
CAM = {'position': [1.5, 0.2, 14.5], 'target': [1.5, 0.2, 0]}
GRID = {'id': 'grid', 'type': 'grid', 'plane': 'xy', 'range': [[-7, 10], [-5, 5]], 'divisions': [17, 10], 'opacity': 0.09}
DIM = '#252d37'       # a question the chosen company did not ask
LINK = '#8fd3c8'      # a scene of another AlgeBench lesson (heading)
LINK_FILL = '#256b62'
NAV = '#3c4a5c'       # back to the map, on to the next question
TEXT = '#c9d4e2'
ORDER = ['core', 'next', 'design', 'skim']
# Questions whose steps are built (each module's steps(card_ids, keep) gives its code files, data and steps).
BUILT = {'lru-cache': lru_cache.steps, 'topological-sort': course_schedule.steps, 'rate-limiter': rate_limiter.steps, 'word-ladder': word_ladder.steps,
         'number-of-islands': number_of_islands.steps, 'serialize-tree': serialize_tree.steps, 'word-break': word_break.steps, 'sliding-window': min_window.steps,
         'intervals': intervals.steps, 'merge-k-lists': merge_lists.steps, 'subarray-sum-k': subarray_sum.steps,
         'trapping-rain-water': trapping_water.steps}
# Follow-up scenes, each after its question: (its description, scene_parts(keep) giving its code files, data and steps).
FOLLOW_UPS = [(lfu_cache.FOLLOW_UP, lfu_cache.scene_parts)]
FOLLOWS = {f['after']: f for f, _ in FOLLOW_UPS}


def number(q):
    return QUESTIONS.index(q) + 1


def companies(q):
    """The companies that asked it, in the lesson's company order, without repeats."""
    seen = {a['company'] for a in q['asked']}
    return [c for c in COMPANIES if c in seen]


def reported(q):
    return ', '.join(dict.fromkeys(a['reported'] for a in q['asked']))


def evidence(q):
    kinds = {a['evidence'] for a in q['asked']}
    return ', '.join(k for k in EVIDENCE if k in kinds)


def levels(q):
    return '; '.join(f"{a['company']} {a['level']}" for a in q['asked'])


def lc(q):
    return ', '.join(f'{n} {name}' for n, name in q['lc']) or '—'


def study_label(q):
    return ', '.join(label for _, label in q['study']) or '—'


BY_ID = {q['id']: q for q in QUESTIONS}


def index_scene():
    # Columns: learn first; learn next; system design, then skim. Read down each column.
    columns = [[q for q in QUESTIONS if q['tier'] == 'core'], [q for q in QUESTIONS if q['tier'] == 'next'],
               [q for q in QUESTIONS if q['tier'] in ('design', 'skim')]]
    rows = []
    for c, column in enumerate(columns):
        for r, q in enumerate(column):
            asked_by = companies(q)
            rows.append({'id': q['id'], 'name': f"{number(q)}. {q['short']}", 'color': TIER_FILL[q['tier']],
                         'x': -4.6 + c * 6.1, 'y': 4.3 - r * 0.78, **{co.lower().replace('/', ''): int(co in asked_by) for co in COMPANIES}})

    def board(id, company=None):
        key = company.lower().replace('/', '') if company else None
        colour = f"dataTable('index', idx, '{key}') == 1 ? dataTable('index', idx, 'color') : '{DIM}'" if key else "dataTable('index', idx, 'color')"
        return {'id': id, 'type': 'graph', 'label': 'questions', 'lengthExpr': str(len(rows)),
                'valueExpr': "dataTable('index', idx, 'name')", 'itemType': 'string',
                'positionExpr': ["dataTable('index', idx, 'x')", "dataTable('index', idx, 'y')", '0'],
                'nodeShape': 'rect', 'nodeWidth': 5.6, 'nodeHeight': 0.62, 'nodeCornerRadius': 0.2, 'valueLabel': 'inside',
                'showIndices': False, 'axisLabels': 'plane', 'colorExpr': colour,
                'onClick': [{'action': 'goToScene', 'sceneExpr': "dataTable('index', idx, 'id')"}]}

    heads = [{'id': f'head-{i}', 'type': 'text', 'text': text, 'position': [-4.6 + i * 6.1, 4.95, 0], 'color': TIERS[t][0], 'fontSize': 14}
             for i, (t, text) in enumerate([('core', 'Learn first'), ('next', 'Learn next'), ('design', 'System design')])]

    table = '\n'.join(
        f"| {number(q)} | {q['title']} | {TIERS[q['tier']][1]} | {', '.join(companies(q))} | {q['difficulty']} | {levels(q)} | {q['pattern']} | {reported(q)} | {evidence(q)} | {study_label(q)} |"
        for q in QUESTIONS)
    by_company = '\n'.join(
        f"| {c} | " + ' | '.join(', '.join(f"{number(q)}. {q['short']}" for q in QUESTIONS if q['tier'] == t and c in companies(q)) or '—'
                                 for t in ORDER[:3]) + ' |'
        for c in COMPANIES)
    tiers = '\n'.join(f"- **{TIERS[t][1]}** ({'gold' if t == 'core' else 'blue' if t == 'next' else 'violet' if t == 'design' else 'grey'}): {TIERS[t][2]}." for t in ORDER)
    kinds = '\n'.join(f'- **{k}**: {v}.' for k, v in EVIDENCE.items())

    markdown = f"""# Big-tech interview questions (2026): what to study first

The questions Meta, Google, Amazon, Apple and Netflix asked in 2024–2026 (and the common one for ML/AI roles), picked from 164 reported questions and put **in study order**. Start at 1 and go down the columns; click a question to open it.

{tiers}

**How they were picked.** A question ranks higher when **several companies** asked it, when a candidate **reported it first-hand**, when it teaches a **pattern that comes back**, and when it has a **follow-up** that makes it harder (the way interviews actually run).

**By company.** The steps of this scene show one company at a time: its questions keep their colour, the rest go dark.

## Study order

| # | Question | Tier | Asked at | Difficulty | Level | Pattern | Reported | Evidence | In AlgeBench |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
{table}

## By company

| Company | Learn first | Learn next | System design |
| --- | --- | --- | --- |
{by_company}

## How much to trust each row

{kinds}

Most rows come from frequency lists and prep sites; only first-hand reports say for certain that the question was asked. The **level** is the company's own (E3–E6 at Meta, L3–L5 at Google, SDE I–III at Amazon, ICT3–ICT4 at Apple) and often an estimate (~). Questions asked at several companies are the strongest signal here: they were reported independently."""

    company_steps = [{'id': c.lower().replace('/', ''), 'title': f'Asked at {c}',
                      'description': f"Lit: what {c} asked, in study order: " + ', '.join(f"{number(q)}. {q['short']}" for q in QUESTIONS if c in companies(q)) + '.',
                      'remove': [{'id': 'map'}], 'add': [board('map', c)]} for c in COMPANIES]
    return {
        'id': 'index', 'title': 'Interview questions: where to start', 'description': 'Every question worth learning, in study order. Click one to open it.',
        'range': RANGE, 'camera': CAM, 'data': {'index': rows}, 'markdown': markdown,
        'prompt': 'Help the learner plan their interview study from this list: where to start, how long each tier takes, and which questions to favour for the company they are interviewing at.',
        'elements': [GRID, *heads, board('map')],
        'steps': [{'id': 'study-order', 'title': 'Study order', 'description': 'Gold first, then blue, then the design rounds. Click a question to open it.',
                   'remove': [{'id': 'map'}], 'add': [board('map')]},
                  *company_steps],
    }


RUN_CAM = {'position': [1.8, 0.4, 13.5], 'target': [1.8, 0.4, 0]}   # a built step's view: the run fills it
QCAM = {'position': [1.5, 1.1, 15.5], 'target': [1.5, 1.1, 0]}


def question_scene(q, nxt):
    n = number(q)
    colour, tier_name, tier_means = TIERS[q['tier']]
    asked_by = companies(q)

    # Clickable rows, one graph each (a graph has one node width): who asked it, what to study it with, what it builds
    # on, and the way back to the map and on to the next question. A company's node goes nowhere.
    row = lambda items, y, step: [{**it, 'x': 1.5 + (i - (len(items) - 1) / 2) * step, 'y': y} for i, it in enumerate(items)]
    chips = []
    for c in asked_by:
        reports = [a for a in q['asked'] if a['company'] == c]
        chips.append({'id': '', 'name': f"{c} · {reports[0]['level']}" if len(reports) == 1 else f'{c} · {len(reports)} reports', 'color': COMPANY_COLOR[c]})
    groups = [('asked', row(chips, 2.9, 3.3), 3.1),
              ('study', row([{'id': sc, 'name': label, 'color': LINK_FILL} for sc, label in q['study']], 0.6, 4.3), 4.1),
              ('builds', row([{'id': b, 'name': f"Builds on: {number(BY_ID[b])}. {BY_ID[b]['short']}", 'color': TIER_FILL[BY_ID[b]['tier']]}
                              for b in q['builds_on']], -1.0, 6.0), 5.8),
              ('back', [{'id': 'index', 'name': '◀ Study map', 'color': NAV, 'x': -4.6, 'y': -4.3}], 3.0)]
    if q['id'] in FOLLOWS:   # its follow-up scene comes next
        groups.append(('next', [{'id': FOLLOWS[q['id']]['id'], 'name': f"Next, follow-up: {FOLLOWS[q['id']]['short']} ▶", 'color': NAV, 'x': 5.6, 'y': -4.3}], 7.6))
    elif nxt:
        groups.append(('next', [{'id': nxt['id'], 'name': f"Next: {number(nxt)}. {nxt['short']} ▶", 'color': NAV, 'x': 5.6, 'y': -4.3}], 7.6))
    groups = [g for g in groups if g[1]]

    texts = [('title', f"{n}. {q['title']}", [1.5, 6.6, 0], colour, 18),
             ('facts', f"{tier_name} · {q['difficulty']}", [1.5, 5.7, 0], TEXT, 13),
             ('pattern', q['pattern'], [1.5, 5.0, 0], TEXT, 12),
             ('asked-head', 'Asked at', [1.5, 3.8, 0], TEXT, 12)]
    if q['study']:
        texts.append(('study-head', 'Already in AlgeBench (click to open)', [1.5, 1.5, 0], LINK, 12))
    elements = [GRID, *({'id': id, 'type': 'text', 'text': t, 'position': p, 'color': c, 'fontSize': s} for id, t, p, c, s in texts),
                *({'id': name, 'type': 'graph', 'label': name, 'lengthExpr': str(len(rows)),
                   'valueExpr': f"dataTable('{name}', idx, 'name')", 'itemType': 'string',
                   'positionExpr': [f"dataTable('{name}', idx, 'x')", f"dataTable('{name}', idx, 'y')", '0'],
                   'nodeShape': 'rect', 'nodeWidth': width, 'nodeHeight': 0.62, 'nodeCornerRadius': 0.2,
                   'valueLabel': 'inside', 'showIndices': False, 'axisLabels': 'plane', 'colorExpr': f"dataTable('{name}', idx, 'color')",
                   'onClick': [{'action': 'goToScene', 'sceneExpr': f"dataTable('{name}', idx, 'id')"}]} for name, rows, width in groups)]

    asked_rows = '\n'.join(f"| {a['company']} | {a['asked']} | {a['level']} | {a['round']} | {a['reported']} | {a['evidence']} |" for a in q['asked'])
    problems = '\n'.join(f'- LeetCode {num}: {name}' for num, name in q['lc']) or '- Not on LeetCode: practise it from the description.'
    follow = '\n'.join(f'- {f}' for f in q['follow_ups']) or '- None.'
    study = '\n'.join(f'- {label}' for _, label in q['study']) or '- Nothing yet: this lesson will be the first.'
    builds = ', '.join(f"{number(BY_ID[b])}. {BY_ID[b]['title']}" for b in q['builds_on'])
    plan = '\n'.join(f'{i + 1}. **{title}**: {shows}' for i, (_, title, shows) in enumerate(q['steps']))
    markdown = f"""# {n}. {q['title']}

**{tier_name}** ({tier_means}) · **Difficulty:** {q['difficulty']} · **Pattern:** {q['pattern']}{' · **Builds on:** ' + builds if builds else ''}

**Why it is here.** {q['why']}

## Asked at

| Company | As asked | Level | Round | Reported | Evidence |
| --- | --- | --- | --- | --- | --- |
{asked_rows}

## Problems

{problems}

## Follow-ups interviewers ask

{follow}

## Already in AlgeBench

{study}

## The steps of this scene

{plan}

{'*Each step plays its part: use the slider or ▶ to step through a run, with the code following in the Code panel.*' if q['id'] in BUILT else '*The steps are laid out; their visualizations are coming.*'}""" + (f"\n\n**Next:** {number(nxt)}. {nxt['title']}." if nxt else '')

    steps = [{'id': sid, 'title': title, 'description': f'{shows} *(Visualization coming.)*',
              'prompt': f"Interview question: {q['title']} ({q['pattern']}). Teach this step, \"{title}\": {shows} Ask the learner to predict before you explain, and keep to this step.",
              'add': [{'id': f'step-{sid}', 'type': 'text', 'text': f'Step: {title}', 'position': [1.5, -2.6, 0], 'color': colour, 'fontSize': 13}],
              **({'remove': [{'id': f'step-{q["steps"][i - 1][0]}'}]} if i else {})}
             for i, (sid, title, shows) in enumerate(q['steps'])]
    data, files = {name: rows for name, rows, _ in groups}, []
    if q['id'] in BUILT:
        # Every step clears the view and keeps only the grid.
        keep = [e for e in elements if e['id'] in ('grid',)]
        files, extra, steps = BUILT[q['id']]([e['id'] for e in elements], keep)
        assert [s['id'] for s in steps] == [s[0] for s in q['steps']], 'built steps must match the plan in questions.py'
        data.update(extra)
        steps = [{'camera': RUN_CAM, **s} for s in steps]   # a step with a view of its own keeps it
    return files, {
        # No study-order number in the scene's title: the title bar's scene list numbers the scenes itself.
        'id': q['id'], 'title': q['title'], 'description': f"{tier_name} · asked at {', '.join(asked_by)} · {q['difficulty']}",
        'range': RANGE, 'camera': QCAM, 'data': data, 'markdown': markdown,
        'prompt': f"Interview question {n} of the study list: {q['title']}. Pattern: {q['pattern']}. Asked at {', '.join(asked_by)}. {q['why']} Help the learner solve it the way an interview runs: clarify, brute force, the insight, the optimal solution, then the follow-ups ({'; '.join(q['follow_ups']) or 'none'}).",
        'elements': elements, 'steps': steps, **({'stepPlayback': {'slider': 'frame', 'intervalMs': 1200}} if q['id'] in BUILT else {}),
    }


def follow_up_scene(f, parts, nxt):
    """A follow-up's scene, after its question: its title and the way back and on, then its built steps."""
    q = BY_ID[f['after']]
    colour = TIERS[q['tier']][0]
    title = f['title']
    nav = [('back', [{'id': q['id'], 'name': f"◀ {number(q)}. {q['short']}", 'color': NAV, 'x': -4.6, 'y': -4.3}], 3.4)]
    if nxt:
        nav.append(('next', [{'id': nxt['id'], 'name': f"Next: {number(nxt)}. {nxt['short']} ▶", 'color': NAV, 'x': 5.6, 'y': -4.3}], 7.6))
    texts = [('title', title, [1.5, 6.6, 0], colour, 18),
             ('facts', f"Follow-up to {number(q)}. {q['title']} · {f['difficulty']}", [1.5, 5.7, 0], TEXT, 13),
             ('pattern', f['pattern'], [1.5, 5.0, 0], TEXT, 12)]
    elements = [GRID, *({'id': id, 'type': 'text', 'text': t, 'position': p, 'color': c, 'fontSize': s} for id, t, p, c, s in texts),
                *({'id': name, 'type': 'graph', 'label': name, 'lengthExpr': str(len(rows)),
                   'valueExpr': f"dataTable('{name}', idx, 'name')", 'itemType': 'string',
                   'positionExpr': [f"dataTable('{name}', idx, 'x')", f"dataTable('{name}', idx, 'y')", '0'],
                   'nodeShape': 'rect', 'nodeWidth': width, 'nodeHeight': 0.62, 'nodeCornerRadius': 0.2,
                   'valueLabel': 'inside', 'showIndices': False, 'axisLabels': 'plane', 'colorExpr': f"dataTable('{name}', idx, 'color')",
                   'onClick': [{'action': 'goToScene', 'sceneExpr': f"dataTable('{name}', idx, 'id')"}]} for name, rows, width in nav)]
    keep = [e for e in elements if e['id'] in ('grid',)]
    files, data, steps = parts(keep)
    plan = '\n'.join(f"{i + 1}. **{s['title']}**: {s['description']}" for i, s in enumerate(steps))
    problems = '\n'.join(f'- LeetCode {num}: {name}' for num, name in f['lc'])
    markdown = f"""# {title}

**Follow-up to {number(q)}. {q['title']}** · **Difficulty:** {f['difficulty']} · **Pattern:** {f['pattern']}

**Why it is here.** {f['why']}

## {f['key_point'][0]}

{f['key_point'][1]}

## Problems

{problems}

## The steps of this scene

{plan}

*Each step plays its part: use the slider or ▶ to step through a run, with the code following in the Code panel.*""" + (f"\n\n**Next:** {number(nxt)}. {nxt['title']}." if nxt else '')
    return files, {
        'id': f['id'], 'title': title, 'description': f"Follow-up to {number(q)}. {q['short']} · {f['difficulty']}",
        'range': RANGE, 'camera': QCAM, 'data': {**{name: rows for name, rows, _ in nav}, **data}, 'markdown': markdown,
        'prompt': f"A follow-up to interview question {number(q)}, {q['title']}: {f['title']} (LeetCode {f['lc'][0][0]}). Pattern: {f['pattern']}. {f['why']} Help the learner get from LRU to LFU: what changes in the eviction rule, the brute force, the insight, the O(1) solution.",
        'elements': elements, 'steps': [{'camera': RUN_CAM, **s} for s in steps], 'stepPlayback': {'slider': 'frame', 'intervalMs': 1200},
    }


def build():
    scenes, code_files, order = [index_scene()], [], []
    for i, q in enumerate(QUESTIONS):
        nxt = QUESTIONS[i + 1] if i + 1 < len(QUESTIONS) else None
        files, scene = question_scene(q, nxt)
        code_files += files
        scenes.append(scene)
        order.append(q)
        for f, parts in FOLLOW_UPS:
            if f['after'] == q['id']:
                files, scene = follow_up_scene(f, parts, nxt)
                code_files += files
                scenes.append(scene)
                order.append({**f, 'steps': [(s['id'], s['title'], s['description']) for s in scene['steps']]})
    return {'title': 'Big-tech interview questions (2026): what to study first', 'glossary': knowledge.glossary(),
            'knowledgeGraph': knowledge.knowledge_graph(order), 'codeFiles': alternatives.attach(function_notes.attach(code_files)),
            # From one implementation to another (derivations.py): Type along's Derivations.
            'codeDerivations': derivations.code_derivations(), 'scenes': proofs.attach(scenes)}


def render():
    return dumps_compact_leaves(stamped(build(), OUT.stem)) + '\n'


if __name__ == '__main__':
    OUT.write_text(render())
    print('wrote', OUT, len(build()['scenes']), 'scenes')
