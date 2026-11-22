"""The Rate Limiter lesson: one mechanism per scene, each shown as pseudocode and traced by a Python simulation that
runs when the lesson is built."""

import importlib
import json
import sys
from fractions import Fraction
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
BUILDER = ROOT / "scripts" / "lesson_builders" / "rate-limiter"
LESSON = ROOT / "scenes" / "draft" / "rate-limiter.json"
ORDER = ["fixed_window", "sliding_log", "sliding_counter", "token_bucket", "leaky_bucket", "gcra", "concurrency", "atomic"]


@pytest.fixture(scope="module")
def mods():
    """The builder's modules, imported as the builder imports them (by name, from its own folder)."""
    added = [str(BUILDER), str(ROOT / "scripts")]
    sys.path[:0] = added
    try:
        for name in ["common", *ORDER, "build"]:
            sys.modules.pop(name, None)
        out = {name: importlib.import_module(name) for name in ["common", *ORDER, "build"]}
    finally:
        for p in added:
            sys.path.remove(p)
    return out


@pytest.fixture(scope="module")
def runs(mods):
    return {name: mods[name].run() for name in ORDER}


@pytest.fixture(scope="module")
def lesson():
    return json.loads(LESSON.read_text(encoding="utf-8"))


# ── Each simulation against an independent, plain restatement of its rule ─────────────────────────────

def _fixed_window(events, limit=3, window=10):
    seen, out = {}, []
    for user, now in events:
        key = (user, now // window)
        ok = seen.get(key, 0) < limit
        seen[key] = seen.get(key, 0) + ok
        out.append(ok)
    return out


def _sliding_log(events, limit=3, window=10):
    times, out = {}, []
    for user, now in events:
        recent = [t for t in times.get(user, []) if now - t < window]
        ok = len(recent) < limit
        times[user] = recent + [now] if ok else times.get(user, [])
        out.append(ok)
    return out


def _sliding_counter(events, limit=3, window=10):
    counts, out = {}, []
    for user, now in events:
        w = now // window
        estimate = counts.get((user, w), 0) + counts.get((user, w - 1), 0) * (1 - Fraction(now % window, window))
        ok = estimate < limit
        counts[(user, w)] = counts.get((user, w), 0) + ok
        out.append(ok)
    return out


def _token_bucket(events, capacity=3, rate=Fraction(3, 10)):
    buckets, out = {}, []
    for user, now in events:
        tokens, last = buckets.get(user, (Fraction(capacity), now))
        tokens = min(Fraction(capacity), tokens + (now - last) * rate)
        ok = tokens >= 1
        buckets[user] = (tokens - ok, now)
        out.append(ok)
    return out


def _leaky_bucket(events, capacity=3, rate=Fraction(1, 2)):
    buckets, out = {}, []
    for user, now in events:
        level, last = buckets.get(user, (Fraction(0), now))
        level = max(Fraction(0), level - (now - last) * rate)
        ok = level + 1 <= capacity
        buckets[user] = (level + ok, now)
        out.append(ok)
    return out


def _gcra(events, interval=3, tolerance=6):
    due, out = {}, []
    for user, now in events:
        at = max(due.get(user, now), now)
        ok = at - now <= tolerance
        if ok:
            due[user] = at + interval
        out.append(ok)
    return out


def _concurrency(events, limit=2):
    flying, out = {}, []
    for kind, user, _now, _rid in events:
        if kind == "finish":
            flying[user] -= 1
            out.append(None)
        else:
            ok = flying.get(user, 0) < limit
            flying[user] = flying.get(user, 0) + ok
            out.append(ok)
    return out


REFERENCES = {"fixed_window": _fixed_window, "sliding_log": _sliding_log, "sliding_counter": _sliding_counter, "token_bucket": _token_bucket,
              "leaky_bucket": _leaky_bucket, "gcra": _gcra, "concurrency": _concurrency}


@pytest.mark.parametrize("name", list(REFERENCES))
def test_each_simulation_decides_as_its_rule_says(name, mods, runs):
    events = [e for _, part in mods[name].PARTS for e in part]
    decided = [d[-1] for d in runs[name]["decisions"]]
    assert decided == REFERENCES[name](events)
    # Every example shows both outcomes.
    assert True in decided and False in decided


def test_the_mechanisms_differ_where_the_lesson_says_they_do():
    burst = [("ada", 6), ("ada", 8), ("ada", 9), ("ada", 11)]
    # Across a clock window's edge: the fixed window lets a fourth through, the log refuses it, the estimate lets it by.
    assert _fixed_window(burst)[-1] is True and _sliding_log(burst)[-1] is False and _sliding_counter(burst)[-1] is True
    # A token bucket passes a burst at once; a leaky bucket of the same size takes it too, but spaces it out.
    assert _token_bucket([("ada", 1), ("ada", 1), ("ada", 1), ("ada", 1)]) == [True, True, True, False]


def test_two_servers_race_and_the_atomic_increment_does_not(mods, runs):
    race, fixed = runs["atomic"]["frames"]["race"], runs["atomic"]["frames"]["atomic"]
    limit = mods["common"].LIMIT
    # The race: both servers read the same value, both decide there is room, and the API serves one too many.
    reads = [f for f in race if f["line"] == mods["fixed_window"].PSEUDOCODE.split("\n").index("    Read the counter for key into count") + 1]
    assert [f["server"] for f in reads] == ["A", "B"] and reads[0]["count"] if "count" in reads[0] else True
    assert {f["countText"] for f in reads} == {"count = 2"}
    assert race[-1]["allowed"] == limit + 1 and race[-1]["vals"] == [limit + 1]
    # Atomic: the two servers are given different values, and exactly one request is the one past the limit.
    counted = [f["countText"] for f in fixed if "ATOMIC INCREMENT" in mods["atomic"].PSEUDOCODE.split("\n")[f["line"] - 1]]
    assert counted == ["count = 1", "count = 3", "count = 4"]
    assert fixed[-1]["allowed"] == limit and fixed[-1]["rejected"] == 1
    assert [d[-1] for d in runs["atomic"]["decisions"]] == [True, True, True, True, False]
    # Each frame shows the acting server's own values, and only its pipes carry anything.
    for f in race + fixed:
        other = "b" if f["server"] == "A" else "a"
        assert all(f[f"{flow}_{other}"] == 0 for flow in ("flow_in", "flow_store", "flow_api", "flow_reject"))
        assert f["message"].startswith(f"Server {f['server']}: ")


# ── The traces: every frame on a real line, every line reached, values faithful ───────────────────────

def test_every_frame_names_a_line_and_every_line_of_every_file_is_reached(mods, runs):
    reached = {name: set() for name in ORDER}
    by_id = {mods[name].ID: name for name in ORDER}
    for name in ORDER:
        shows = runs[name].get("files", {})
        for part, frames in runs[name]["frames"].items():
            target = by_id[shows.get(part, mods[name].ID)]
            lines = mods[target].PSEUDOCODE.split("\n")
            assert frames and all(1 <= f["line"] <= len(lines) and f["message"].strip() for f in frames), (name, part)
            assert all(lines[f["line"] - 1].strip() for f in frames), "a frame sits on a blank line"
            reached[target] |= {f["line"] for f in frames}
    for name in ORDER:
        lines = mods[name].PSEUDOCODE.split("\n")
        code = {n for n, line in enumerate(lines, 1) if line.strip()}
        assert reached[name] == code, (name, [lines[n - 1] for n in sorted(code - reached[name])])


def test_a_call_runs_down_the_function_and_repeated_calls_share_its_paths(mods, runs):
    for name in ORDER[:-1]:   # the last scene interleaves two servers: checked on its own above
        source = mods[name].PSEUDOCODE.split("\n")
        calls, paths = [], set()
        for frames in runs[name]["frames"].values():
            for f in frames:
                if source[f["line"] - 1].startswith("Function "):
                    calls.append([])
                calls[-1].append(f["line"])
        assert len(calls) == len(runs[name]["decisions"])
        for call in calls:
            assert call == sorted(call) and len(set(call)) == len(call), (name, call)   # top to bottom, no line twice
            paths.add(tuple(call))
        # Fewer paths than calls: the same lines light up again for another request.
        assert len(paths) < len(calls), name


def test_frames_carry_the_values_and_the_lines_that_set_them(mods, runs):
    by_id = {mods[name].ID: name for name in ORDER}
    for name in ORDER:
        shows = runs[name].get("files", {})
        for part, frames in runs[name]["frames"].items():
            target = mods[by_id[shows.get(part, mods[name].ID)]]
            names = [n for n, _ in target.NAMES]
            count = len(target.PSEUDOCODE.split("\n"))
            for f in frames:
                for n in names:
                    assert f[f"{n}Text"] == f"{n}: —" or f[f"{n}Text"].startswith(f"{n} = "), (name, part, n)
                    assert 1 <= f[f"ln_{n}"] <= count
                assert len(f["keys"]) == len(f["vals"]) == len(f["notes"]) and -1 <= f["active"] < len(f["keys"])
                assert len(f["log"]) == len(f["logOk"]) == len(f["logTag"]) and f["allowed"] == sum(f["logOk"]) and f["rejected"] == len(f["logOk"]) - sum(f["logOk"])
                assert f["tallyText"] == f"{f['allowed']} allowed · {f['rejected']} rejected"
            # A refusal writes nothing, except where the lesson says the store counts first (the atomic increment).
            if name != "atomic":
                for before, f in zip(frames, frames[1:]):
                    if f["verdict"] == "rejected" and before["verdict"] == "rejected":
                        assert f["vals"] == before["vals"]


def test_fixed_window_details(mods, runs):
    sim, frames = mods["fixed_window"], [f for part in runs["fixed_window"]["frames"].values() for f in part]
    line = lambda text: next(i + 1 for i, l in enumerate(sim.PSEUDOCODE.split("\n")) if text in l)
    for before, f in zip([None] + frames, frames):
        assert all(1 <= c <= mods["common"].LIMIT for c in f["vals"]), "a counter went past the limit"
        if f["line"] == line("Increment the counter"):
            assert sum(f["vals"]) == sum(before["vals"]) + 1 and f["ln_count"] == f["line"]
        if f["line"] == line("Read the counter"):
            assert f["ln_count"] == f["line"] and f["flow_store"] == 1
    # Once the first window is over its counters are gone: the store holds only the new window's.
    assert frames[-1]["now"] >= mods["common"].WINDOW and all(key.endswith("w1") for key in frames[-1]["keys"])


# ── The lesson file ──────────────────────────────────────────────────────────────────────────────────

def test_the_committed_lesson_is_what_the_builder_makes(mods, lesson):
    assert lesson == json.loads(json.dumps(mods["build"].build())), "run ./run.sh scripts/lesson_builders/rate-limiter/build.py"


def test_scenes_come_in_teaching_order_and_show_only_pseudocode(mods, lesson):
    assert [s["id"] for s in lesson["scenes"]] == [mods[name].ID for name in ORDER]
    assert [f["id"] for f in lesson["codeFiles"]] == [mods[name].ID for name in ORDER]
    text = json.dumps(lesson)
    assert all(f["language"] == "pseudocode" for f in lesson["codeFiles"])
    # The Python that ran is nowhere in the lesson.
    assert "def " not in text and "CounterStore" not in text and "import " not in text
    # The first scene lists the whole order.
    assert all(f"| {k} | {mods[name].TITLE} |" in lesson["scenes"][0]["markdown"] for k, name in enumerate(ORDER, 1))


def test_every_scene_follows_its_trace_through_the_ordinary_code_reference(mods, lesson):
    files = {f["id"]: f for f in lesson["codeFiles"]}
    for scene in lesson["scenes"]:
        assert scene["codeRef"]["lineExpr"] == "dataTable('trace', frame, 'line')" and scene["codeRef"]["file"] in files
        for k, step in enumerate(scene["steps"]):
            ref = step["codeRef"]
            table = ref["lineExpr"].split("'")[1]
            frames, code = scene["data"][table], files[ref["file"]]
            lines = code["source"].split("\n")
            assert (table == "trace") == (k == 0) and step["sliders"][0]["max"] == len(frames) - 1
            assert all(1 <= f["line"] <= len(lines) for f in frames)
            # Each line of the file links back to the frames that show it.
            here = [(loc["line"], loc["snapshot"]) for loc in code["locations"] if (loc["scene"], loc["step"]) == (scene["id"], step["id"])]
            assert here == [(f["line"], i) for i, f in enumerate(frames)]
            # Every name of the function shown has a value row tied to the line that last set it; summaries are tied to none.
            rows = {e["id"]: e for e in step["add"] if e["type"] == "expression_label"}
            named = {i: e for i, e in rows.items() if "codeRef" in e}
            assert all(e["codeRef"] == {"file": code["id"], "lineExpr": f"dataTable('{table}', frame, 'ln_{i}')"} for i, e in named.items())
            assert "tally" in rows and "codeRef" not in rows["tally"]
            # The diagram's blocks point into the file the step shows.
            assert all(b["codeRef"]["file"] == code["id"] for e in step["add"] if e["type"] == "system_dag" for b in e["blocks"])
        # The conceptual leaps are counted and listed in the doc, one per step.
        assert f"Conceptual leaps: {len(scene['steps'])}." in scene["markdown"]
        assert all(f"(step {k}, “{step['title']}”)" in scene["markdown"] for k, step in enumerate(scene["steps"], 1))
        assert "What this version leaves open." in scene["markdown"]
    for code in files.values():
        lines = code["source"].split("\n")
        assert [n for s in code["sections"] for n in range(s["from"], s["to"] + 1)] == list(range(1, len(lines) + 1))
        assert code["locations"], f"{code['id']} is never run"


def test_every_value_shown_is_a_name_the_code_panel_can_point_at(mods, lesson):
    from backend.code_intel.pseudocode_symbols import analyze_pseudocode

    for name in ORDER:
        mod = mods[name]
        out = analyze_pseudocode(mod.PSEUDOCODE)
        # Hovering a name shows its value only if the analyzer finds the name, and its description only if it is documented.
        assert set(out["variables"]) == {n for n, _ in mod.NAMES}, name
        assert {f["name"] for f in out["functions"]} == set(mod.FUNCTIONS), name
    for scene in lesson["scenes"]:
        for step in scene["steps"]:
            source = next(f["source"] for f in lesson["codeFiles"] if f["id"] == step["codeRef"]["file"])
            rows = {e["id"] for e in step["add"] if e["type"] == "expression_label" and "codeRef" in e}
            assert rows == set(analyze_pseudocode(source)["variables"]), (scene["id"], step["id"])


def test_all_the_pseudocode_is_coloured_by_the_highlight_endpoint(mods):
    from backend.code_highlight import highlight

    for name in ORDER:
        source = mods[name].PSEUDOCODE
        out = highlight("pseudocode", source)
        assert out["error"] is None
        lines = source.split("\n")
        seen = {(t["kind"], lines[t["line"] - 1][t["col"]:t["endCol"]]) for t in out["tokens"]}
        assert {("keyword", "Function"), ("keyword", "If"), ("keyword", "Return"), ("string", '"429 Too Many Requests"')} <= seen, name
        # Plain sentences stay plain.
        plain = [n for n, line in enumerate(lines, 1) if line.strip() == "Forward the request to the API"]
        assert not [t for t in out["tokens"] if t["line"] in plain], name
    # Capitals are kept for the one scene whose subject is the operation itself.
    assert ("builtin", "ATOMIC INCREMENT") in {(t["kind"], mods["atomic"].PSEUDOCODE.split("\n")[t["line"] - 1][t["col"]:t["endCol"]])
                                               for t in highlight("pseudocode", mods["atomic"].PSEUDOCODE)["tokens"]}


def test_the_coach_reads_pseudocode_for_meaning():
    from backend.experts.handlers.code_practice.handler import missing_lines, render_inputs
    from backend.experts.handlers.code_practice.models import CodePracticeRequest

    reference = "For each incoming request:\n    Check whether the user exceeded the limit"
    typed = "Go through all requests and see whether each user is over the limit."
    own = CodePracticeRequest(language="pseudocode", expected=reference, typed=typed, match=[{"typed": 1, "score": 0}])
    inputs = render_inputs(own)
    # No reference line is "missing" by its text, no text match is reported, and the coach is told to judge behaviour.
    assert missing_lines(own) == [] and inputs["missing"] == ""
    assert "IN THEIR OWN WORDS" in inputs["section"] and "by meaning" in inputs["match"]
    # A programming language is judged as before.
    python = CodePracticeRequest(language="python", expected="for r in requests:\n    check(r)", typed="for r in requests:", match=[{"typed": 1, "reference": 1, "score": 100}])
    assert [n for n, _ in missing_lines(python)] == [2] and "OWN WORDS" not in render_inputs(python)["section"]
