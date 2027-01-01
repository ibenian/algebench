"""The interview-questions-2026 lesson: the committed JSON matches its builder, every question is complete, and every
link (to a question of this lesson or a scene of another lesson) opens something that exists."""
import importlib.util
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HERE = ROOT / 'scripts/lesson_builders/interview-questions-2026'


def load(name):
    sys.path.insert(0, str(HERE))
    spec = importlib.util.spec_from_file_location(f'iq2026_{name}', HERE / f'{name}.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


questions = load('questions')
build = load('build')


def test_committed_json_matches_builder():
    assert (ROOT / 'scenes/draft/interview-questions-2026.json').read_text() == build.render(), \
        'run ./run.sh scripts/lesson_builders/interview-questions-2026/build.py'


def test_every_question_is_complete():
    ids = [q['id'] for q in questions.QUESTIONS]
    assert len(ids) == len(set(ids)) and 'index' not in ids
    for q in questions.QUESTIONS:
        assert q['tier'] in questions.TIERS, q['id']
        assert q['short'] and len(q['short']) <= 24, q['id']
        assert q['why'] and q['pattern'] and q['difficulty'], q['id']
        assert q['asked'], q['id']
        for a in q['asked']:
            assert a['company'] in questions.COMPANIES and a['evidence'] in questions.EVIDENCE, (q['id'], a)
            assert all(a[k] for k in ('asked', 'level', 'round', 'reported')), (q['id'], a)
        steps = [s[0] for s in q['steps']]
        assert len(steps) >= 3 and len(steps) == len(set(steps)), q['id']
        assert all(b in ids and ids.index(b) < ids.index(q['id']) for b in q['builds_on']), f"{q['id']} builds on a later question"


def test_tiers_come_in_study_order():
    order = [list(questions.TIERS).index(q['tier']) for q in questions.QUESTIONS]
    assert order == sorted(order)


def test_every_link_opens_a_scene():
    lesson = build.build()
    own = {s['id'] for s in lesson['scenes']}
    for scene in lesson['scenes']:
        for rows in scene.get('data', {}).values():
            for row in rows:
                target = row.get('id')
                if not target:
                    continue
                if '#' in target:
                    other, sid = target.split('#')
                    assert sid in {s['id'] for s in json.loads((ROOT / f'scenes/{other}.json').read_text())['scenes']}, target
                else:
                    assert target in own, target


def other_lessons():
    for path in sorted((ROOT / 'scenes').rglob('*.json')):
        if path.name == 'interview-questions-2026.json':
            continue
        try:
            yield json.loads(path.read_text())
        except (ValueError, UnicodeDecodeError):
            continue


def test_shared_concepts_keep_their_labels():
    # A concept is one concept across lessons by id; the first label wins, so a different label here would be lost
    # (and reported). Every id another lesson also defines must carry the same label, and a category one of them uses.
    ours = {c['id']: c for c in build.build()['knowledgeGraph']['concepts']}
    categories = {}
    for lesson in other_lessons():
        for c in (lesson.get('knowledgeGraph') or {}).get('concepts', []):
            if c['id'] in ours:
                assert ours[c['id']]['label'] == c['label'], c['id']
                if c.get('category'):
                    categories.setdefault(c['id'], set()).add(c['category'])
    for cid, used in categories.items():
        assert ours[cid]['category'] in used, (cid, used)


def test_knowledge_graph_and_glossary_resolve():
    lesson = build.build()
    kg, glossary = lesson['knowledgeGraph'], lesson['glossary']
    ids = {c['id'] for c in kg['concepts']}
    assert kg['mainConcept'] in ids
    for c in kg['concepts']:
        assert not c.get('glossary') or c['glossary'] in glossary, c['id']
        assert c.get('refs'), f"{c['id']} is taught nowhere in the lesson"
        for r in c['refs']:
            scene = lesson['scenes'][r['scene']]
            assert 'step' not in r or r['step'] < len(scene['steps']), (c['id'], r)
    for r in kg['relations']:
        assert r['source'] in ids and r['target'] in ids, r
    aliases = [a.lower() for key, e in glossary.items() for a in [key, *e.get('aliases', [])]]
    assert len(aliases) == len(set(aliases)), 'a glossary term or alias is used twice'
    for f in lesson['codeFiles']:
        for a in f.get('annotations', []):
            for cid in [a.get('concepts', {}).get('main'), *a.get('concepts', {}).get('related', [])]:
                assert cid is None or cid in ids, (f['id'], cid)
            assert 'see' not in a or a['see']['file'] in {x['id'] for x in lesson['codeFiles']}, (f['id'], a['see'])


def test_annotation_names_are_hoverable():
    # The Code panel hovers `self.map` as one symbol and a class name not at all, so a note named `map` or `LRUCache`
    # would never show. A name must occur in the code as written: bare (not after a dot), or whole as `self.x`.
    import re
    for f in build.build()['codeFiles']:
        for a in f.get('annotations', []):
            name = a.get('name')
            if name:
                assert re.search(rf'(?<![\w.]){re.escape(name)}(?!\w)', f['source']), (f['id'], name)
                assert not re.search(rf'^\s*class {re.escape(name)}\b', f['source'], re.M), (f['id'], name)


def test_every_function_has_a_full_note():
    """Its name's hover says what it does, what each argument is, and what it returns."""
    import function_notes
    seen = 0
    for f in build.build()['codeFiles']:
        if f.get('language', 'python') not in ('python', 'pseudocode'):
            continue
        for q, line, params in function_notes.definitions(f['source'], f.get('language', 'python')):
            name, notes = q.split('.')[-1], f['annotations']
            if params is None:
                assert any(a.get('line') == line and 'name' not in a for a in notes), (f['id'], q)
                continue
            note = next(a for a in notes if a.get('name') in (name, f'self.{name}') and a.get('line') in (None, line))
            assert note['text'] and list(note.get('args', {})) == params, (f['id'], q)
            assert note.get('returns') or name == '__init__', (f['id'], q)
            seen += 1
    assert seen > 80


def test_illustration_texts_fit_the_renderer():
    """A structure diagram or recipe text over the renderer's limit (LIMITS.text in src/structure/model.ts) is cut
    short with "…", so a caption like "removing a node is O(1)..." would lose its end."""
    limit = int(__import__('re').search(r'text:\s*(\d+)', (ROOT / 'src/structure/model.ts').read_text().split('export const LIMITS')[1]).group(1))
    lesson = json.loads((ROOT / 'scenes/draft/interview-questions-2026.json').read_text())

    def strings(node, path):
        if isinstance(node, str):
            yield path, node
        elif isinstance(node, dict):
            for k, v in node.items():
                if k not in ('id', 'from', 'to'):
                    yield from strings(v, f'{path}.{k}')
        elif isinstance(node, list):
            for i, v in enumerate(node):
                yield from strings(v, f'{path}[{i}]')

    for f in lesson.get('codeFiles', []):
        for key in ('structure', 'recipe'):
            for path, text in strings(f.get(key) or {}, f"{f['id']}.{key}"):
                assert len(text) <= limit, f'{path}: {len(text)} > {limit}: {text}'
    for scene in lesson['scenes']:
        for st in scene['steps']:       # a step's own illustration
            for path, text in strings(st.get('structure') or {}, f"{scene['id']}.{st['id']}"):
                assert len(text) <= limit, f'{path}: {len(text)} > {limit}: {text}'


def _function_code(source, name):
    """A top-level def or class as Type along resolves it (topLevelFunctions in src/code-alternatives.ts)."""
    import re
    lines, found, end = source.split('\n'), None, None
    for k, text in enumerate(lines):
        if not text.strip() or text[0].isspace() or text[0] in '@#)]}':
            if found is not None and end is not None and text.strip():
                end = k
            continue
        if found is not None and end is not None:
            break
        m = re.match(r'(?:async\s+)?(?:def|class)\s+(\w+)', text)
        if m and m.group(1) == name:
            found = end = k
    assert found is not None, name
    return '\n'.join(lines[found:end + 1]).rstrip()


def test_code_derivations_end_on_their_target():
    lesson = json.loads(build.render())
    files = {f['id']: f['source'] for f in lesson['codeFiles']}
    derivations = lesson['codeDerivations']
    assert {d['id'] for d in derivations} == {'lru-list-to-linked', 'lru-to-lfu', 'wl-pairs-to-neighbours', 'wl-one-end-to-both',
                                             'course-scan-to-kahn', 'rl-fixed-to-log', 'rl-log-to-counter',
                                             'ni-search-to-sink', 'ni-recursion-to-queue', 'ni-fixed-to-growing',
                                             'sz-two-lists-to-markers', 'sz-depth-to-levels', 'sz-search-tree', 'sz-binary-to-nary',
                                             'wb-remember', 'wb-recursion-to-table', 'wb-look-back-less', 'wb-set-to-trie', 'wb-yes-to-sentences',
                                             'mw-starts-to-window', 'mw-one-loop-to-two', 'mw-shortest-to-longest', 'mw-any-to-fixed', 'mw-unique-to-k',
                                             'iv-pairs-to-sorted', 'iv-covered-to-free', 'iv-merge-to-insert', 'iv-start-to-end', 'iv-one-end-to-many', 'iv-heap-to-sweep', 'iv-day-to-daily',
                                             'mk-sort-to-merge', 'mk-two-heads-to-k', 'mk-chain-to-pairs', 'mk-lists-to-runs',
                                             'ss-sums-to-pairs', 'ss-pairs-to-map', 'ss-count-to-longest', 'ss-sum-to-remainder',
                                             'tr-scan-to-maxima', 'tr-maxima-to-pointers', 'tr-columns-to-layers', 'tr-row-to-grid'}
    for d in derivations:
        _function_code(files[d['from']['file']], d['from']['function'])
        target = _function_code(files[d['to']['file']], d['to']['function'])
        coded = [s for s in d['steps'] if 'code' in s]
        assert coded and coded[-1] is d['steps'][-1], d['id']
        assert coded[-1]['code'] == target, f"{d['id']}: the last step must be the target exactly"


def test_alternatives_groups_name_real_functions():
    lesson = json.loads(build.render())
    files = {f['id']: f['source'] for f in lesson['codeFiles']}
    groups = [(f['id'], g) for f in lesson['codeFiles'] for g in f.get('alternatives') or []]
    assert {g['id'] for _, g in groups} == {'lru', 'course-order', 'rate-limit', 'word-ladder', 'islands', 'tree-codec', 'word-break', 'min-window', 'longest-window', 'k-distinct', 'anagrams',
                                         'merge-intervals', 'meeting-rooms', 'merge-k', 'subarray-sum', 'trap-water'}
    for owner, g in groups:
        assert len(g['members']) >= 2, g['id']
        for m in g['members']:
            _function_code(files[m.get('file', owner)], m['function'])


def _trees(depth, values=(1, 2)):
    """Every binary tree up to this depth over a few values, repeated ones included, as (value, left, right)."""
    out = [None]
    for _ in range(depth):
        out = [None] + [(v, a, b) for v in values for a in out for b in out]
    return out


def test_tree_codecs_bring_every_small_tree_back():
    st = load('serialize_tree')
    for t in _trees(3):       # repeated values, chains and the empty tree
        st.round_trip(st.SOURCE, 'Codec', t)
        st.round_trip(st.LEVEL_SOURCE, 'LevelCodec', t)
    # Negative and long values.
    odd = (-15, (1024, None, (-1, None, None)), None)
    for source, name in ((st.SOURCE, 'Codec'), (st.LEVEL_SOURCE, 'LevelCodec'), (st.BRUTE_SOURCE, 'TwoOrderCodec')):
        st.round_trip(source, name, odd)
        st.round_trip(source, name, None)

    def search_trees(low, high):
        yield None
        for v in range(low, high + 1):
            for a in search_trees(low, v - 1):
                for b in search_trees(v + 1, high):
                    yield (v, a, b)
    for t in search_trees(1, 5):
        st.round_trip(st.BST_SOURCE, 'BSTCodec', t)
        st.round_trip(st.BRUTE_SOURCE, 'TwoOrderCodec', t)     # no value repeats here

    # What the lesson says of the others: two lists are not enough once a value repeats, and a search tree is needed.
    for source, name, t in ((st.BRUTE_SOURCE, 'TwoOrderCodec', (1, (1, None, None), None)), (st.BST_SOURCE, 'BSTCodec', st.TWIN)):
        c, Node = st.codec(source, name)
        assert st.shape(c.deserialize(c.serialize(st.grow(t, Node)))) != t, name

    nary, Node = st.codec(st.NARY_SOURCE, 'NaryCodec', 'Node')
    assert nary.serialize(None) == '' and nary.deserialize('') is None
    for t in ((7, []), (7, [(7, [(7, [])])]), st.NARY):
        assert st.shape_nary(nary.deserialize(nary.serialize(st.grow_nary(t, Node)))) == t


def test_level_order_codec_takes_a_very_deep_tree():
    st = load('serialize_tree')
    c, Node = st.codec(st.LEVEL_SOURCE, 'LevelCodec')
    root = None
    for v in range(10_000):
        root = Node(v, root)
    data = c.serialize(root)
    assert c.serialize(c.deserialize(data)) == data


def test_word_break_versions_agree_on_every_short_string():
    from itertools import combinations, product
    wb = load('word_break')
    yes_no = [wb.function(source, name) for source, name in wb.YES_NO]
    every = wb.function(wb.ALL_SOURCE, 'word_break_all')

    def cuts(s, words):
        """Every split, found the plain way: each gap between two letters is cut or not."""
        out = set()
        for gaps in product((0, 1), repeat=max(0, len(s) - 1)):
            parts = ''.join(ch + (' ' if g else '') for ch, g in zip(s, (*gaps, 0)))
            if all(p in words for p in parts.split()):
                out.add(parts)
        return out

    strings = [''.join(p) for n in range(6) for p in product('ab', repeat=n)]
    vocabulary = ['a', 'b', 'aa', 'ab', 'ba', 'aba']
    for k in range(4):
        for words in map(list, combinations(vocabulary, k)):
            for s in strings:
                want = cuts(s, words)
                got = every(s, words)
                assert set(got) == want and len(got) == len(want), (s, words)
                assert [f(s, words) for f in yes_no] == [bool(want)] * len(yes_no), (s, words)


def test_word_break_is_quick_where_the_plain_recursion_is_not():
    wb = load('word_break')
    s, words = 'a' * 299 + 'b', ['a' * k for k in range(1, 21)]      # LeetCode's longest string and words
    for source, name in wb.YES_NO[1:]:
        assert wb.function(source, name)(s, words) is False, name
    assert wb.function(wb.ALL_SOURCE, 'word_break_all')(s, words) == []


def test_window_versions_agree_with_a_plain_search_on_every_short_string():
    from collections import Counter
    from itertools import product
    mw = load('min_window')
    brute, window = mw.function(mw.BRUTE_SOURCE, 'min_window_brute'), mw.function(mw.SOURCE, 'min_window')
    single = mw.function(mw.SINGLE_SOURCE, 'min_window_single')
    unique, anagrams = mw.function(mw.LONGEST_SOURCE, 'longest_unique'), mw.function(mw.FIXED_SOURCE, 'find_anagrams')
    distinct = mw.function(mw.DISTINCT_SOURCE, 'longest_k_distinct')
    counted = mw.function(mw.COUNTED_SOURCE, 'longest_k_distinct_counted')
    matched = mw.function(mw.MATCHED_SOURCE, 'find_anagrams_matched')
    targets = [''.join(p) for n in range(1, 4) for p in product('abc', repeat=n)]
    for s in (''.join(p) for n in range(7) for p in product('abc', repeat=n)):
        pieces = [s[i:j] for i in range(len(s)) for j in range(i + 1, len(s) + 1)]       # by start, then by end
        assert unique(s) == max((len(w) for w in pieces if len(set(w)) == len(w)), default=0), s
        for k in range(4):
            assert distinct(s, k) == counted(s, k) == max((len(w) for w in pieces if len(set(w)) <= k), default=0), (s, k)
        for t in targets:
            covering = [w for w in pieces if all(w.count(ch) >= n for ch, n in Counter(t).items())]
            want = min(covering, key=len, default='')       # the first of the shortest
            assert window(s, t) == single(s, t) == brute(s, t) == want, (s, t)
            assert anagrams(s, t) == matched(s, t) == [i for i in range(len(s) - len(t) + 1) if sorted(s[i:i + len(t)]) == sorted(t)], (s, t)


def test_the_first_covering_window_never_ends_earlier():
    mw = load('min_window')
    assert mw.ENDS == [5, 10, 10, 10, 10, 10, 12, 12, 12, 12]       # what the insight step says of the bars
    assert mw.window_trace()[-1]['moves'] == mw.single_trace()[-1]['moves'] <= 2 * mw.N     # the same moves


def test_every_word_break_step_that_works_on_the_string_shows_it():
    lesson = json.loads(build.render())
    scene = next(s for s in lesson['scenes'] if s.get('id') == 'word-break')
    without = [step['id'] for step in scene['steps'] if not any(e.get('id') == 'wb-s' for e in step['add'])]
    assert without == ['practice'], 'only the list of what to practise next has no string'


def test_interval_versions_agree_with_a_count_of_every_point():
    """Against the plainest answer there is: go through the line in halves of a unit and see what covers each point."""
    from itertools import combinations, permutations
    iv = load('intervals')
    run = {name: iv.function(source, name) for source, name in (
        (iv.SOURCE, 'merge'), (iv.BRUTE_SOURCE, 'merge_brute'), (iv.GAPS_SOURCE, 'free_times'), (iv.INSERT_SOURCE, 'insert'), (iv.BOTH_SOURCE, 'intersections'),
        (iv.KEEP_SOURCE, 'erase_overlaps'), (iv.ROOMS_SOURCE, 'min_rooms'), (iv.SWEEP_SOURCE, 'min_rooms_sweep'), (iv.DAILY_SOURCE, 'servers_daily'))}
    top = 5
    points = range(2 * top + 1)     # point p is at p / 2, so the odd ones lie inside the units

    def stretches(covered):
        """The stretches of a set of points, ends included."""
        out = []
        for p in sorted(covered):
            if out and p == out[-1][1] + 1:
                out[-1][1] = p
            else:
                out.append([p, p])
        return [[a / 2, b / 2] for a, b in out]

    cover = lambda xs: {p for p in points for a, b in xs if 2 * a <= p <= 2 * b}
    every = [[a, b] for a in range(top + 1) for b in range(a + 1, top + 1)]
    apart = lambda xs: all(b < c for (_, b), (c, _) in zip(xs, xs[1:]))
    sets = [list(c) for n in range(4) for c in combinations(every, n)]
    lists = [xs for xs in sets if apart(xs)]
    for xs in sets:
        before = [list(x) for x in xs]
        want = stretches(cover(xs))
        for order in permutations(xs):
            assert run['merge'](list(order)) == run['merge_brute'](list(order)) == want, order
        assert xs == before, 'the input is not changed'
        open_points = [p for p in range(2 * top) if p % 2 and p not in cover(xs)]       # the middles of the free units
        assert run['free_times'](xs, 0, top) == stretches({q for p in open_points for q in (p - 1, p, p + 1)}) or not open_points
        assert sum(b - a for a, b in run['free_times'](xs, 0, top)) == len(open_points), xs
        most = max(sum(2 * a < p < 2 * b for a, b in xs) for p in points)
        assert run['min_rooms'](xs) == run['min_rooms_sweep'](xs) == most, xs
        kept = max(len(c) for n in range(len(xs) + 1) for c in combinations(sorted(xs), n) if all(b <= c for (_, b), (c, _) in zip(c, c[1:])))
        assert run['erase_overlaps'](xs) == len(xs) - kept, xs
    for xs in lists:
        for new in every:
            assert run['insert'](xs, new) == stretches(cover([*xs, new])), (xs, new)
        for ys in lists:
            assert run['intersections'](xs, ys) == stretches(cover(xs) & cover(ys)), (xs, ys)
    # Daily jobs, some past midnight, on a day of five hours; the same start and end is a job that runs all day.
    jobs = [(a, b) for a in range(top) for b in range(top)]
    runs_at = lambda job, h: job[0] <= h < job[1] if job[0] < job[1] else h >= job[0] or h < job[1]
    for n in range(4):
        for js in combinations(jobs, n):
            assert run['servers_daily'](js, top) == max(sum(runs_at(j, h) for j in js) for h in range(top)), js


def test_merge_k_versions_agree_on_every_small_input():
    from itertools import combinations_with_replacement, product
    mk = load('merge_lists')
    versions = [mk.function(source, name) for source, name in mk.VERSIONS]
    runs = mk.function(mk.RUNS_SOURCE, 'merge_runs')
    small = [list(c) for n in range(4) for c in combinations_with_replacement(range(-1, 2), n)]      # empty lists and repeats included
    for k in range(4):
        for lists in product(small, repeat=k):
            want = sorted(v for x in lists for v in x)
            assert all(f(list(lists)) == want for f in versions), lists
            assert runs(lists, 1) == runs(lists, 2) == want, lists
    many = [[i, i + 100, i + 200] for i in range(33)]      # an odd one waits in more than one round
    assert all(f(many) == sorted(v for x in many for v in x) for f in versions)


def test_merging_runs_holds_one_block_of_each():
    mk = load('merge_lists')
    space = {}
    exec(mk.RUNS_SOURCE, space)
    read = []

    def run(values):
        for v in values:
            read.append(v)
            yield v
    out = space['merge_runs']([run(range(i, 300, 3)) for i in range(3)], 10)
    for given, v in enumerate(out, 1):
        assert v == given - 1 and len(read) - given <= 30, 'never more than a block of each run'
    assert given == 300


def test_subarray_sum_versions_agree_on_every_short_list():
    from itertools import product
    ss = load('subarray_sum')
    brute, pairs, one_pass, window, longest, divisible = (ss.function(source, name) for source, name in (
        (ss.BRUTE_SOURCE, 'subarray_sum_brute'), (ss.PAIRS_SOURCE, 'subarray_sum_pairs'), (ss.SOURCE, 'subarray_sum'), (ss.WINDOW_SOURCE, 'subarray_sum_window'),
        (ss.LONGEST_SOURCE, 'longest_sum_k'), (ss.DIVISIBLE_SOURCE, 'subarrays_div_by_k')))
    for n in range(6):
        for nums in product(range(-2, 4), repeat=n):
            sums = [(sum(nums[i:j]), j - i) for i in range(n) for j in range(i + 1, n + 1)]
            for k in range(-3, 5):
                want = [size for total, size in sums if total == k]
                assert brute(nums, k) == pairs(nums, k) == one_pass(nums, k) == len(want), (nums, k)
                assert longest(nums, k) == max(want, default=0), (nums, k)
                if k > 0:
                    assert divisible(nums, k) == sum(total % k == 0 for total, _ in sums), (nums, k)
                    if all(x > 0 for x in nums):
                        assert window(nums, k) == len(want), (nums, k)


def test_every_subarray_sum_run_shows_the_numbers_and_k():
    scene = next(s for s in build.build()['scenes'] if s['id'] == 'subarray-sum-k')
    for step in scene['steps'][:-1]:
        assert {'ss-nums', 'ss-k'} <= {e['id'] for e in step['add']}, step['id']


def test_trapping_water_versions_agree_on_every_short_row():
    from itertools import product
    tr = load('trapping_water')
    brute, maxima, two, stack = (tr.function(source, name) for source, name in (
        (tr.BRUTE_SOURCE, 'trap_brute'), (tr.MAXIMA_SOURCE, 'trap_maxima'), (tr.SOURCE, 'trap'), (tr.STACK_SOURCE, 'trap_stack')))
    for n in range(7):
        for height in map(list, product(range(4), repeat=n)):
            want = sum(any(x > v for x in height[:i]) and any(x > v for x in height[i + 1:]) for i, h in enumerate(height) for v in range(h, 4))
            assert brute(height) == maxima(height) == two(height) == stack(height) == want, height


def test_trapping_water_on_a_grid_matches_a_slow_fill():
    import random
    trap_grid = load('trapping_water')
    trap_grid = trap_grid.function(trap_grid.GRID_SOURCE, 'trap_grid')
    rng = random.Random(7)
    for _ in range(400):
        rows, cols = rng.randint(1, 5), rng.randint(1, 5)
        ground = [[rng.randint(0, 5) for _ in range(cols)] for _ in range(rows)]
        level = [[ground[r][c] if r in (0, rows - 1) or c in (0, cols - 1) else 9 for c in range(cols)] for r in range(rows)]
        changed = True
        while changed:          # let water run off to the lowest neighbour until nothing moves
            changed = False
            for r in range(1, rows - 1):
                for c in range(1, cols - 1):
                    low = max(ground[r][c], min(level[r + 1][c], level[r - 1][c], level[r][c + 1], level[r][c - 1]))
                    if low < level[r][c]:
                        level[r][c], changed = low, True
        assert trap_grid(ground) == sum(map(sum, level)) - sum(map(sum, ground)), ground


def test_every_trapping_water_run_shows_its_input():
    scene = next(s for s in build.build()['scenes'] if s['id'] == 'trapping-rain-water')
    for step in scene['steps'][:-1]:
        assert {e['id'] for e in step['add']} & {'tr-height', 'tr-grid'}, step['id']


def test_every_algorithm_step_has_its_proof():
    """A step that shows an algorithm says why its rule is right. The exceptions follow no rule of choice: a lock or a
    script around code proved elsewhere, a brute force that tries everything, and an insight its solution step proves."""
    without = {('lru-cache', 'brute-force'), ('lru-cache', 'thread-safe'), ('topological-sort', 'brute-force'), ('word-ladder', 'brute-force'), ('word-ladder', 'insight'),
               ('word-break', 'insight'), ('sliding-window', 'brute-force'), ('merge-k-lists', 'brute-force'), ('number-of-islands', 'insight'), ('subarray-sum-k', 'brute-force'),
               ('rate-limiter', 'race'), ('rate-limiter', 'concurrency'), ('rate-limiter', 'distributed')}
    steps = {(scene['id'], step['id']): step for scene in build.build()['scenes'] for step in scene['steps'] if 'codeRef' in step}
    assert {key for key, step in steps.items() if 'proof' not in step} == without
    proofs = [p for step in steps.values() for p in step.get('proof', [])]
    ids = [p['id'] for p in proofs]
    assert len(ids) == len(set(ids))
    for p in proofs:
        assert p['goal'] and p['prompt'] and len(p['steps']) >= 2, p['id']
        for text in [p['goal'], *(s[k] for s in p['steps'] for k in ('math', 'justification', 'explanation'))]:
            assert text and text.count('$') % 2 == 0 and "\\'" not in text and text.count('`') % 2 == 0, (p['id'], text)
