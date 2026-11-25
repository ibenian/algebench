"""The Rate Limiter lesson: one mechanism per scene, each shown as pseudocode and traced by a Python simulation that
runs when the lesson is built."""

import importlib
import json
import re
import sys
from fractions import Fraction
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
BUILDER = ROOT / "scripts" / "lesson_builders" / "rate-limiter"
LESSON = ROOT / "scenes" / "draft" / "rate-limiter.json"
ORDER = ["fixed_window", "sliding_log", "sliding_counter", "token_bucket", "leaky_bucket", "gcra", "concurrency", "atomic"]
#: A scene's last step may show the mechanism as written for Redis: its own code file and its own run.
ON_REDIS = {"sliding_log": "sliding_log_redis", "sliding_counter": "sliding_counter_redis", "token_bucket": "token_bucket_redis", "leaky_bucket": "leaky_bucket_redis",
            "gcra": "gcra_redis", "concurrency": "concurrency_redis"}
#: Every code file's module, in the order the lesson lists the files.
FILES = [f for name in ORDER for f in (name, ON_REDIS.get(name)) if f]


@pytest.fixture(scope="module")
def mods():
    """The builder's modules, imported as the builder imports them (by name, from its own folder)."""
    added = [str(BUILDER), str(ROOT / "scripts")]
    sys.path[:0] = added
    try:
        names = ["common", *ON_REDIS.values(), *ORDER, "build"]
        for name in names:
            sys.modules.pop(name, None)
        out = {name: importlib.import_module(name) for name in names}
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


def _concurrency_with_deadlines(events, limit=2, timeout=10):
    slots, out = {}, []
    for kind, user, now, rid in events:
        mine = slots.setdefault(user, {})
        if kind == "finish":
            mine.pop(rid, None)
            out.append(None)
            continue
        for r in [r for r, at in mine.items() if at <= now]:
            del mine[r]
        ok = len(mine) < limit
        if ok:
            mine[rid] = now + timeout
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


@pytest.mark.parametrize("name,reference", [("sliding_log", _sliding_log), ("sliding_counter", _sliding_counter), ("token_bucket", _token_bucket), ("leaky_bucket", _leaky_bucket),
                                            ("gcra", _gcra), ("concurrency", _concurrency_with_deadlines)])
def test_the_redis_version_decides_as_the_same_rule_says(name, reference, mods, runs):
    redis = mods[ON_REDIS[name]]
    decided = [d[-1] for d in runs[name]["redis_decisions"]]
    assert decided == reference(redis.EVENTS) and True in decided and False in decided
    assert runs[name]["files"] == {"redis": redis.ID} and list(runs[name]["frames"])[-1] == "redis"


def test_a_slot_whose_request_never_finishes_frees_itself(mods, runs):
    redis, frames = mods["concurrency_redis"], runs["concurrency"]["frames"]["redis"]
    finished = {e[3] for e in redis.EVENTS if e[0] == "finish"}
    lost = [e[3] for e in redis.EVENTS if e[0] == "start" and e[3] not in finished and runs["concurrency"]["redis_decisions"][redis.EVENTS.index(e)][-1]]
    assert "r2" in lost
    # r2 holds a slot until its deadline, then a later start drops it and gets through.
    drop = next(f for f in frames if "r2" in f["message"] and "never finished" in f["message"])
    assert drop["now"] >= 2 + redis.TIMEOUT and "r2" not in drop["notes"][0]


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
    counted = [f["countText"] for f in fixed if "[REDIS] INCR" in mods["atomic"].PSEUDOCODE.split("\n")[f["line"] - 1]]
    assert counted == ["count = 1", "count = 3", "count = 4"]
    assert fixed[-1]["allowed"] == limit and fixed[-1]["rejected"] == 1
    assert [d[-1] for d in runs["atomic"]["decisions"]] == [True, True, True, True, False]
    # Each frame shows the acting server's own values, and only its pipes carry anything.
    for f in race + fixed:
        other = "b" if f["server"] == "A" else "a"
        assert all(f[f"{flow}_{other}"] == 0 for flow in ("flow_in", "flow_store", "flow_api", "flow_reject"))
        assert f["message"].startswith(f"Server {f['server']}: ")


def test_the_race_chart_shows_the_stale_read(mods, runs):
    race, fixed = runs["atomic"]["frames"]["race"], runs["atomic"]["frames"]["atomic"]
    limit = mods["common"].LIMIT
    for frames in (race, fixed):
        f = frames[-1]
        # The counter at every state is what the store's entry shows there.
        assert f["rcStore"] == [(g["vals"] or [0])[0] for g in frames]
        # Every state is counted once, by the server acting in it, and the counts grow with the state.
        for n, g in enumerate(frames):
            kinds = [k for k, *_ in mods["atomic"].KINDS]
            assert sum(g[f"rcOpN_{k}_{s}"] for k in kinds for s in "AB") == n + 1
            assert all(frames[i]["server"] == s for k in kinds for s in "AB" for i in g[f"rcOp_{k}_{s}"] if i != mods["atomic"].FAR)
    # The race: A reads, B reads the same 2 before A writes, and B's write takes the counter past the limit.
    f = race[-1]
    assert (f["rcReadAt_A"], f["rcReadAt_B"]) < (f["rcWriteAt_A"],) * 2 and f["rcWriteAt_A"] < f["rcWriteAt_B"]
    assert (f["rcHeld_A"], f["rcHeld_B"], f["rcWrote_A"], f["rcWrote_B"]) == (limit - 1, limit - 1, limit, limit + 1)
    assert f["rcOp_read_A"] < f["rcOp_read_B"] < f["rcOp_decide_A"] and f["rcOp_write_B"] > f["rcOp_decide_B"]
    # Atomic: each read is its write, and the two are given different numbers, one past the limit.
    f = fixed[-1]
    assert f["rcReadAt_A"] == f["rcWriteAt_A"] and f["rcReadAt_B"] == f["rcWriteAt_B"]
    assert (f["rcHeld_A"], f["rcHeld_B"]) == (f["rcWrote_A"], f["rcWrote_B"]) == (limit, limit + 1)
    assert f["rcOp_read_A"] == f["rcOp_write_A"] == [mods["atomic"].FAR] and f["rcOpN_refused_B"] == 2


# ── The traces: every frame on a real line, every line reached, values faithful ───────────────────────

def test_every_frame_names_a_line_and_every_line_of_every_file_is_reached(mods, runs):
    reached = {name: set() for name in FILES}
    by_id = {mods[name].ID: name for name in FILES}
    for name in ORDER:
        shows = runs[name].get("files", {})
        for part, frames in runs[name]["frames"].items():
            target = by_id[shows.get(part, mods[name].ID)]
            lines = mods[target].PSEUDOCODE.split("\n")
            assert frames and all(1 <= f["line"] <= len(lines) and f["message"].strip() for f in frames), (name, part)
            assert all(lines[f["line"] - 1].strip() for f in frames), "a frame sits on a blank line"
            reached[target] |= {f["line"] for f in frames}
    for name in FILES:
        lines = mods[name].PSEUDOCODE.split("\n")
        # A line that is only a comment explains the line under it: nothing runs there.
        code = {n for n, line in enumerate(lines, 1) if line.strip() and not line.strip().startswith(("//", "#"))}
        assert reached[name] == code, (name, [lines[n - 1] for n in sorted(code - reached[name])])


def test_a_call_runs_down_the_function_and_repeated_calls_share_its_paths(mods, runs):
    for name in ORDER[:-1]:   # the last scene interleaves two servers: checked on its own above
        source = mods[name].PSEUDOCODE.split("\n")
        calls, paths = [], set()
        for part, frames in runs[name]["frames"].items():
            if part in runs[name].get("files", {}):
                continue   # another file's run: its own lines, checked below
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


def test_the_redis_runs_go_down_their_own_code(mods, runs):
    for name, other in ON_REDIS.items():
        source = mods[other].PSEUDOCODE.split("\n")
        calls = []
        for f in runs[name]["frames"]["redis"]:
            if source[f["line"] - 1].startswith("Function "):
                calls.append([])
            calls[-1].append(f["line"])
        assert len(calls) == len(runs[name]["redis_decisions"])
        assert all(call == sorted(call) and len(set(call)) == len(call) for call in calls), other
        assert len({tuple(c) for c in calls}) < len(calls), other


def test_frames_carry_the_values_and_the_lines_that_set_them(mods, runs):
    by_id = {mods[name].ID: name for name in FILES}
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
    assert [f["id"] for f in _pseudocode(lesson)] == [mods[name].ID for name in FILES]
    text = json.dumps(lesson)
    # The only other files are the real scripts kept beside two of them for reference.
    assert {f["language"] for f in lesson["codeFiles"]} == {"pseudocode", "lua"}
    # The Python that ran is nowhere in the lesson.
    assert "def " not in text and "CounterStore" not in text and "import " not in text
    # The first scene lists the whole order.
    assert all(f"| {k} | {mods[name].TITLE} |" in lesson["scenes"][0]["markdown"] for k, name in enumerate(ORDER, 1))


def _pseudocode(lesson):
    """The lesson's pseudocode files: what the scenes run. A real script kept beside one for reference is not among them."""
    return [f for f in lesson["codeFiles"] if f["language"] == "pseudocode"]


def _traced(scene):
    """A scene's steps that play a run (the frame slider); a playground step has sliders of its own instead."""
    return [st for st in scene["steps"] if st["sliders"][0]["id"] == "frame"]


def test_every_scene_follows_its_trace_through_the_ordinary_code_reference(mods, lesson):
    files = {f["id"]: f for f in lesson["codeFiles"]}
    for scene in lesson["scenes"]:
        assert scene["codeRef"]["lineExpr"] == "dataTable('trace', frame, 'line')" and scene["codeRef"]["file"] in files
        for k, step in enumerate(_traced(scene)):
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
            sent = rows.pop("sent", None)
            # Code written for a system shows each command as it was sent, beside its line.
            assert (sent is not None) == ("[REDIS]" in code["source"])
            named = {i: e for i, e in rows.items() if "codeRef" in e}
            assert all(e["codeRef"] == {"file": code["id"], "lineExpr": f"dataTable('{table}', frame, 'ln_{i}')"} for i, e in named.items())
            assert "tally" in rows and "codeRef" not in rows["tally"]
            # The diagram's blocks point into the file the step shows.
            assert all(b["codeRef"]["file"] == code["id"] for e in step["add"] if e["type"] == "system_dag" for b in e["blocks"])
        # A step whose code is written for Redis shows Redis in the diagram, and no other step does.
        for step in _traced(scene):
            source = files[step["codeRef"]["file"]]["source"]
            store = next(b for e in step["add"] if e["type"] == "system_dag" for b in e["blocks"] if b["id"] == "store")
            assert ("Redis" in store["label"]) == ("[REDIS]" in source), (scene["id"], step["id"])
        # The conceptual leaps are counted and listed in the doc, one per step.
        # One leap per step of the run; a step with sliders of its own (a playground) brings none.
        assert f"Conceptual leaps: {len(_traced(scene))}." in scene["markdown"]
        assert all(f"(step {k}, “{step['title']}”)" in scene["markdown"] for k, step in enumerate(scene["steps"], 1) if step in _traced(scene))
        assert "What this version leaves open." in scene["markdown"]
    for code in _pseudocode(lesson):
        lines = code["source"].split("\n")
        assert [n for s in code["sections"] for n in range(s["from"], s["to"] + 1)] == list(range(1, len(lines) + 1))
        assert code["locations"], f"{code['id']} is never run"


def test_every_value_shown_is_a_name_the_code_panel_can_point_at(mods, lesson):
    from backend.code_intel.pseudocode_symbols import analyze_pseudocode

    for name in FILES:
        mod = mods[name]
        out = analyze_pseudocode(mod.PSEUDOCODE)
        # Hovering a name shows its value only if the analyzer finds the name, and its description only if it is documented.
        assert set(out["variables"]) == {n for n, _ in mod.NAMES}, name
        assert {f["name"] for f in out["functions"]} == set(mod.FUNCTIONS), name
    for scene in lesson["scenes"]:
        for step in _traced(scene):
            source = next(f["source"] for f in lesson["codeFiles"] if f["id"] == step["codeRef"]["file"])
            rows = {e["id"] for e in step["add"] if e["type"] == "expression_label" and "codeRef" in e} - {"sent"}
            assert rows == set(analyze_pseudocode(source)["variables"]), (scene["id"], step["id"])


def test_all_the_pseudocode_is_coloured_by_the_highlight_endpoint(mods):
    from backend.code_highlight import highlight

    for name in FILES:
        source = mods[name].PSEUDOCODE
        out = highlight("pseudocode", source)
        assert out["error"] is None
        lines = source.split("\n")
        seen = {(t["kind"], lines[t["line"] - 1][t["col"]:t["endCol"]]) for t in out["tokens"]}
        assert {("keyword", "Function"), ("keyword", "If"), ("keyword", "Return"), ("string", '"429 Too Many Requests"')} <= seen, name
        # Plain sentences stay plain.
        plain = [n for n, line in enumerate(lines, 1) if line.strip() == "Forward the request to the API"]
        assert not [t for t in out["tokens"] if t["line"] in plain], name
    # The scene whose subject is the store's own operation names the technology and its commands.
    tech = {(t["kind"], mods["atomic"].PSEUDOCODE.split("\n")[t["line"] - 1][t["col"]:t["endCol"]]) for t in highlight("pseudocode", mods["atomic"].PSEUDOCODE)["tokens"]}
    assert {("decorator", "[REDIS]"), ("builtin", "INCR"), ("builtin", "EXPIRE")} <= tech


def test_redis_lines_use_real_commands_and_say_what_they_do(mods):
    import re

    # A Redis command's real shape: its name, then its arguments as Redis takes them.
    real = {"ZREMRANGEBYSCORE": r"ZREMRANGEBYSCORE \S+ -inf \S+$", "ZCARD": r"ZCARD \S+$", "ZADD": r"ZADD \S+ \S+ \S+$", "ZREM": r"ZREM \S+ \S+$",
            "EXPIRE": r"EXPIRE \S+ \d+$", "INCR": r"INCR \S+$", "EVAL": r"EVAL script 1 \S+( \S+)*$", "MGET": r"MGET \S+ \S+$", "GET": r"GET \S+$", "SET": r"SET \S+ \S+$", "HMGET": r'HMGET \S+ "\w+" "\w+"$', "HSET": r'HSET \S+( "\w+" \S+)+$'}
    seen = set()
    for name in [*ON_REDIS.values(), "atomic"]:
        lines = mods[name].PSEUDOCODE.split("\n")
        for n, line in enumerate(lines):
            if "[REDIS]" not in line or line.strip().startswith("//"):
                continue
            command = line.split("[REDIS] ")[1].split()[0]
            assert re.search(real[command], line.strip()), (name, line)
            # The line above explains it in a comment, in plain words.
            assert lines[n - 1].strip().startswith("// ") and len(lines[n - 1].strip()) > 20, (name, line)
            seen.add(command)
    assert seen == set(real)


def test_each_redis_command_is_shown_as_it_was_sent(mods, runs):
    for name in ["sliding_log", "sliding_counter", "token_bucket", "leaky_bucket", "gcra", "concurrency", "atomic"]:
        part = "atomic" if name == "atomic" else "redis"
        source = mods[ON_REDIS.get(name, name)].PSEUDOCODE.split("\n")
        frames = runs[name]["frames"][part]
        for f in frames:
            if "[REDIS]" in source[f["line"] - 1]:
                # On a command's own line the frame says what was sent: the real command, with values, no variable names.
                command = source[f["line"] - 1].split("[REDIS] ")[1].split()[0]
                assert f["sentText"].startswith(f"sent: {command} ") and f["ln_sent"] == f["line"], (name, f["message"])
                assert not re.search(r"\b\w+Key\b|`", f["sentText"]), f["sentText"]
            assert f["sentText"] == "sent: —" or 1 <= f["ln_sent"] <= len(source)
        assert any(f["sentText"] == "sent: —" for f in frames)   # nothing sent yet at the start of a call
    assert runs["sliding_log"]["frames"]["redis"][3]["sentText"] == "sent: ZREMRANGEBYSCORE log:ada -inf -9"
    assert runs["sliding_log"]["frames"]["redis"][4]["sentText"] == "sent: ZCARD log:ada"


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


# ── Glossary and Knowledge Graph ───────────────────────────────────────────────────────────────────────

def test_the_knowledge_graph_is_whole(lesson):
    graph, glossary = lesson["knowledgeGraph"], lesson["glossary"]
    ids = [c["id"] for c in graph["concepts"]]
    assert len(ids) == len(set(ids)) and graph["mainConcept"] in ids
    for c in graph["concepts"]:
        # Each concept is defined, here or by a glossary entry of this lesson, and taught somewhere that exists.
        assert ("definition" in c) != ("glossary" in c), c["id"]
        assert c.get("glossary", next(iter(glossary))) in glossary, c["id"]
        assert c["refs"], c["id"]
        for ref in c["refs"]:
            scene = lesson["scenes"][ref["scene"]]
            assert "step" not in ref or 0 <= ref["step"] < len(scene["steps"]), c["id"]
    # No relation names a concept that is not there, none is stated twice, and nothing is left unconnected.
    ends = [(x["source"], x["target"]) for x in graph["relations"]]
    assert all(a in ids and b in ids and a != b for a, b in ends)
    assert len(ends) == len(set(ends)) and not any((b, a) in ends for a, b in ends)
    assert {i for pair in ends for i in pair} == set(ids)
    # Every mechanism of the lesson is a concept taught at its own scene.
    opening = {c["refs"][0]["scene"] for c in graph["concepts"] if c["category"] == "technique" and "step" not in c["refs"][0]}
    assert opening == set(range(len(lesson["scenes"]) - 1))


def test_glossary_terms_are_used_and_hover_notes_name_real_concepts(lesson):
    text = " ".join(part for s in lesson["scenes"] for part in [s["markdown"], s["description"], *(st["description"] + " " + st["title"] for st in s["steps"])]).lower()
    for key, entry in lesson["glossary"].items():
        assert "_" not in key and entry["markdown"]
        assert any(word.lower() in text for word in [key, *entry.get("aliases", [])]), f"{key!r} appears nowhere in the lesson's text"
    ids = {c["id"] for c in lesson["knowledgeGraph"]["concepts"]}
    tagged = [a for f in lesson["codeFiles"] for a in f["annotations"] if "concepts" in a]
    assert all({a["concepts"]["main"], *a["concepts"].get("related", [])} <= ids for a in tagged)
    # Every function's note opens the graph on its mechanism.
    for f in _pseudocode(lesson):
        heads = [a for a in f["annotations"] if a["name"] in ("Allow-Request", "Start-Request", "Finish-Request")]
        assert heads and all("concepts" in a for a in heads), f["id"]


def test_the_sliding_counter_info_panels_agree_with_the_run(lesson):
    scene = next(s for s in lesson["scenes"] if s["id"] == "sliding-counter")
    play, weigh, approximate, on_redis = scene["steps"]
    always, worked = weigh["info"]
    # One panel at a time: the worked example while its request is decided, the formula otherwise.
    assert always["visibleExpr"] == "dataTable('trace', frame, 'now') != 11" and worked["visibleExpr"] == "dataTable('trace', frame, 'now') == 11"
    # The worked example is this run's own request at t = 11 s: nothing counted yet, three before, nine tenths of them.
    decided = [f for f in scene["data"]["trace"] if f["now"] == 11 and f["verdict"]]
    assert decided and all(f["user"] == "ada" and f["previousText"] == "previous = 3" and f["overlapText"] == "overlap = 0.9"
                           and f["estimateText"] == "estimate = 2.7" and f["verdict"] == "allowed" for f in decided)
    assert "0 + 3 \\times 0.9 = 2.7 < 3" in worked["content"] and "2.7" in approximate["info"][0]["content"]
    # Panels lie over the view, so they stay short.
    assert all(len(p["content"]) < 420 for st in (weigh, approximate) for p in st["info"])


def test_the_sliding_counter_charts_are_the_same_in_the_playground_and_the_run(lesson):
    scene = next(s for s in lesson["scenes"] if s["id"] == "sliding-counter")
    play, *traced = scene["steps"]
    # The playground comes first and is driven by its own three sliders, which open on the run's request at t = 11 s.
    assert play["id"] == "play" and {s["id"]: s["default"] for s in play["sliders"]} == {"tnow": 11, "prev": 3, "cur": 0, "late": 1}
    assert play["title"] == "Estimating the sliding window count"
    charts = lambda step: {e["id"]: e for e in step["add"] if e["type"] == "chart"}
    assert set(charts(play)) == {"timeline", "estimate-curve"}
    for step in traced:
        assert step["sliders"][0]["id"] == "frame" and set(charts(step)) == {"timeline", "estimate-curve"}
        # The same charts on the same time axis: what drives them differs, and the run has a lane and a curve per user.
        for name in ("timeline", "estimate-curve"):
            a, b = charts(play)[name], charts(step)[name]
            assert (a["xDomain"], a["axes"][0]["title"]) == (b["xDomain"], b["axes"][0]["title"])
        assert "frame" in json.dumps(charts(step)) and "frame" not in json.dumps(charts(play))
        table = step["codeRef"]["lineExpr"].split("'")[1]
        users = ["ada", "bob"] if table != "redis" else ["ada"]
        timeline, curve = charts(step)["timeline"], charts(step)["estimate-curve"]
        assert timeline["axes"][1]["labels"] == [*users[::-1], "windows", "last 10 s"]
        lanes = [v for v in timeline["intervals"] if "requests" in v.get("label", "")]
        assert [v["label"].split("'")[0] for v in lanes] == users and all("highlightExpr" in v for v in lanes) and len({v["color"] for v in lanes}) == len(users)
        ids = [x["id"] for x in curve["series"]]
        assert ids == ["edge-10", "edge-10-label", *[f"thin-{u}" for u in users], *[f"value-{u}" for u in users], *[f"ahead-{u}" for u in users], "now"]
        for f in scene["data"][table]:
            for u in users:
                # Each user's lane is their own requests that got through so far, each at its time.
                assert f[f"rcOkAt_{u}"][:f[f"rcOkCount_{u}"]] == [float(tag.split()[0]) for who, tag, ok in zip(f["log"], f["logTag"], f["logOk"]) if who == u and ok]
    for table in scene["data"].values():
        for f in table:
            # The seconds of the previous window still inside the last ten are the overlap the code computes.
            assert f["tlWindow"] == f["now"] // 10 and f["tlInside"] == 10 - f["now"] % 10
            if f["overlapText"] != "overlap: —":
                assert f["overlapText"] == "overlap = " + ("1" if f["tlInside"] == 10 else f"0.{f['tlInside']}")
            # The bars on the bottom lane are this user's own requests that got through, each at its time.
            assert f["tlTimes"][:f["tlShown"]] == [int(tag.split()[0]) for who, tag, ok in zip(f["log"], f["logTag"], f["logOk"]) if who == f["user"] and ok]
            assert len(f["tlTimes"]) == 6
            # The chart's counters are the code's own, once it has read them, and give the estimate it computes.
            if f["previousText"] != "previous: —":
                assert f["previousText"] == f"previous = {f['tlPrev']}" and f["currentText"] == f"current = {f['tlCur']}"
            if f["estimateText"] != "estimate: —" and f["line"] <= 6:
                assert abs(float(f["estimateText"].split("= ")[1]) - (f["tlCur"] + f["tlPrev"] * f["tlInside"] / 10)) < 0.006
    # The estimate chart draws the true count beside the estimate, in both. In the run, at t = 11 s, they part:
    # all three of ada's requests are under ten seconds old, and the estimate says 2.7.
    assert [x["id"] for x in charts(play)["estimate-curve"]["series"]] == ["edge-10", "edge-10-label", "true", "estimate", "true-here", "here"]
    for step in scene["steps"]:
        # ... and says what it is, on both.
        assert [x["id"] for x in charts(step)["timeline"]["series"]] == ["edge-10-label"]
        # The window's edge is drawn on both charts, at the same time.
        edge = next(x for x in charts(step)["estimate-curve"]["series"] if x["id"] == "edge-10")
        bar = next(v for v in charts(step)["timeline"]["intervals"] if v.get("id") == "edges")
        assert edge["x"] == [10, 10] and bar["start"] == [9.95] and bar["end"] == [10.05]
    assert {(f["tlTrue"], f["estimateText"]) for f in scene["data"]["trace"] if f["now"] == 11 and f["user"] == "ada" and f["line"] in (6, 7)} == {(3, "estimate = 2.7")}
    assert all(f["tlTrue"] == sum(1 for t in f["tlTimes"][:f["tlShown"]] if f["now"] - t < 10) for table in scene["data"].values() for f in table)
    # In the playground the default sliders are that same moment: requests bunched late, true count 3, estimate 2.7.
    when = [10 * ((i + 0.5) / 3) ** (2 ** -2) for i in range(3)]
    assert sum(t > 1 for t in when) == 3 and [round(t) for t in when] == [6, 8, 10]
    # The atomic scene has no playground: its charts are the race's own (test_the_race_chart_shows_the_stale_read).
    assert all({e["id"] for e in st["add"] if e["type"] == "chart"} == {"race-lanes", "race-counter"} for s in lesson["scenes"] if s["id"] == "atomic" for st in s["steps"])
    # Every other scene opens with a playground of charts.
    assert all(s["steps"][0]["id"] == "play" and all(e["type"] == "chart" for e in s["steps"][0]["add"]) for s in lesson["scenes"] if s["id"] != "atomic")


def test_the_sliding_counter_charts_share_one_time_axis_and_the_run_steps_show_the_sliders(lesson):
    scene = next(s for s in lesson["scenes"] if s["id"] == "sliding-counter")
    for step in scene["steps"]:
        charts = {e["id"]: e for e in step["add"] if e["type"] == "chart"}
        # Both charts cover the same two windows, seconds 0 to 20, so a window's end is not a jump in the picture.
        assert charts["timeline"]["xDomain"] == charts["estimate-curve"]["xDomain"] == [0, 20]
    for step in scene["steps"][1:]:
        frame, *held = step["sliders"]
        table = step["codeRef"]["lineExpr"].split("'")[1]
        # The playground's sliders again, each held at the run's own value at every frame.
        assert frame["id"] == "frame" and [s["id"] for s in held] == ["tnow", "prev", "cur"]
        assert held[0]["minExpr"] == f"dataTable('{table}', frame, 'now')"   # the time slider is the run's own clock
        assert all(s["minExpr"] == s["maxExpr"] and f"dataTable('{table}', frame, " in s["minExpr"] for s in held)


def test_the_leaky_bucket_playground_is_simulated_for_every_setting_of_its_sliders(mods, lesson):
    scene = next(s for s in lesson["scenes"] if s["id"] == "leaky-bucket")
    play, *traced = scene["steps"]
    assert play["id"] == "play" and play["title"] == "The math of the leaky bucket" and [s["id"] for s in play["sliders"]] == ["tnow", "gap", "interval", "capacity"]
    assert all(st["sliders"][0]["id"] == "frame" and "camera" in st for st in traced)
    assert {e["id"] for e in play["add"]} == {"timeline", "level-curve"} and all(e["type"] == "chart" for e in play["add"])
    rows = scene["data"]["leakyPlay"]
    gap, interval, capacity = (next(s for s in play["sliders"] if s["id"] == name) for name in ("gap", "interval", "capacity"))
    values = lambda s: [s["min"] + k * s["step"] for k in range(round((s["max"] - s["min"]) / s["step"]) + 1)]
    # One row per setting, in the order the step's row expression counts them.
    assert [(r["gap"], r["interval"], r["capacity"]) for r in rows] == [(g, i, c) for g in values(gap) for i in values(interval) for c in values(capacity)]
    for r in rows:
        n = r["okCount"] + r["noCount"]
        arrive = [1 + k * r["gap"] for k in range(n)]
        assert n == 10 and r["arrive"] == arrive
        # Against the plain restatement of the rule: the same requests get in.
        ok = _leaky_bucket([("u", Fraction(t).limit_denominator(2)) for t in arrive], capacity=r["capacity"], rate=Fraction(1, r["interval"]))
        assert [t for t, o in zip(arrive, ok) if o] == r["okAt"][:r["okCount"]] and [t for t, o in zip(arrive, ok) if not o] == r["noAt"][:r["noCount"]]
        out, came = r["outAt"][:r["okCount"]], r["okAt"][:r["okCount"]]
        # What the panel says: the API gets them at least an interval apart, and none waits longer than (capacity - 1) x interval.
        assert all(b - a >= r["interval"] - 1e-3 for a, b in zip(out, out[1:]))
        assert all(-1e-9 <= o - c <= (r["capacity"] - 1) * r["interval"] + 1e-3 for o, c in zip(out, came))
        assert all(0 <= level <= r["capacity"] for level in r["after"])
    # The sliders open on the scene's own settings.
    assert (interval["default"], capacity["default"]) == (mods["leaky_bucket"].INTERVAL, mods["leaky_bucket"].CAPACITY)


def test_the_token_bucket_playground_is_simulated_for_every_setting_of_its_sliders(mods, lesson):
    scene = next(s for s in lesson["scenes"] if s["id"] == "token-bucket")
    play, *traced = scene["steps"]
    assert play["id"] == "play" and play["title"] == "The math of the token bucket" and [s["id"] for s in play["sliders"]] == ["tnow", "gap", "limit", "capacity"]
    assert all(st["sliders"][0]["id"] == "frame" and "camera" in st for st in traced) and [st["id"] for st in traced] == ["burst", "refill", "redis"]
    assert {e["id"] for e in play["add"]} == {"timeline", "tokens-curve"} and all(e["type"] == "chart" for e in play["add"])
    rows = scene["data"]["tokenPlay"]
    gap, limit, capacity = (next(s for s in play["sliders"] if s["id"] == name) for name in ("gap", "limit", "capacity"))
    values = lambda s: [s["min"] + k * s["step"] for k in range(round((s["max"] - s["min"]) / s["step"]) + 1)]
    assert [(r["gap"], r["limit"], r["capacity"]) for r in rows] == [(g, l, c) for g in values(gap) for l in values(limit) for c in values(capacity)]
    for r in rows:
        n = r["okCount"] + r["noCount"]
        arrive = [1 + k * r["gap"] for k in range(n)]
        assert n == 12 and r["arrive"] == arrive
        # Against the plain restatement of the rule: the same requests get a token.
        ok = _token_bucket([("u", Fraction(t).limit_denominator(2)) for t in arrive], capacity=r["capacity"], rate=Fraction(r["limit"], 10))
        assert [t for t, o in zip(arrive, ok) if o] == r["okAt"][:r["okCount"]] and [t for t, o in zip(arrive, ok) if not o] == r["noAt"][:r["noCount"]]
        # What the panel says: never more than the capacity, and over any stretch no more than the burst plus the refill.
        assert all(0 <= t <= r["capacity"] for t in r["after"])
        assert r["okCount"] <= r["capacity"] + (arrive[-1] - arrive[0]) * r["limit"] / 10 + 1e-9
    # The sliders open on the scene's own settings.
    assert (limit["default"], capacity["default"]) == (3, mods["token_bucket"].CAPACITY)


# ── The real scripts behind the two bucket scenes' Redis steps ─────────────────────────────────────────

LUA = {"token_bucket_redis": "token-bucket-redis", "leaky_bucket_redis": "leaky-bucket-redis", "gcra_redis": "gcra-redis"}


def test_each_script_step_links_to_its_real_script_and_back(mods, lesson):
    files = {f["id"]: f for f in lesson["codeFiles"]}
    order = [f["id"] for f in lesson["codeFiles"]]
    for name, file_id in LUA.items():
        pseudo, real = files[file_id], files[f"{file_id}-lua"]
        assert real["language"] == "lua" and real["source"] == mods[name].LUA and real["path"].endswith(".lua")
        assert order.index(real["id"]) == order.index(file_id) + 1
        # From the EVAL line's note to the script, and from the script's opening note back to that line.
        there = next(a for a in pseudo["annotations"] if a.get("name") == "REDIS EVAL")
        assert there["see"] == {"file": real["id"], "label": "the real Lua script"} and "concepts" in there
        back = real["annotations"][0]["see"]
        assert back["file"] == file_id and "[REDIS] EVAL" in pseudo["source"].split("\n")[back["line"] - 1]
        # The script takes what the EVAL line sends, by position, and uses the commands the pseudocode names.
        assert "tonumber(ARGV[1]), tonumber(ARGV[2]), tonumber(ARGV[3])" in real["source"] and "KEYS[1]" in real["source"]
        used = re.findall(r"redis\.call\('(\w+)'", real["source"])
        assert used and set(used) == set(re.findall(r"\[REDIS\] (\w+)", pseudo["source"])) - {"EVAL"}
    # No other note points anywhere.
    assert sum("see" in a for f in lesson["codeFiles"] for a in f["annotations"]) == 2 * len(LUA)


@pytest.fixture(scope="module")
def redis_port(tmp_path_factory):
    """A real Redis on a free local port, for the tests that run the scripts; skipped where Redis is not installed."""
    import shutil, socket, subprocess, time

    server, cli = shutil.which("redis-server"), shutil.which("redis-cli")
    if not server or not cli:
        pytest.skip("redis-server and redis-cli are not installed")
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    proc = subprocess.Popen([server, "--port", str(port), "--bind", "127.0.0.1", "--save", "", "--appendonly", "no", "--dir", str(tmp_path_factory.mktemp("redis"))],
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(50):
            if subprocess.run([cli, "-p", str(port), "ping"], capture_output=True, text=True).stdout.strip() == "PONG":
                break
            time.sleep(0.1)
        else:
            pytest.skip("redis-server did not start")
        yield port
    finally:
        proc.terminate()
        proc.wait(timeout=5)


def _eval(port, script, key, *args):
    import subprocess

    out = subprocess.run(["redis-cli", "-p", str(port), "EVAL", script, "1", key, *map(str, args)], capture_output=True, text=True, check=True)
    assert not out.stdout.startswith("(error)") and "ERR" not in out.stdout, out.stdout
    return out.stdout.strip()


def test_the_token_bucket_script_runs_on_redis_as_the_simulation_does(mods, runs, redis_port):
    redis = mods["token_bucket_redis"]
    said = [_eval(redis_port, redis.LUA, "tokens:ada", now, float(redis.RATE), redis.CAPACITY) for _, now in redis.EVENTS]
    assert said == ["yes" if d[-1] else "no" for d in runs["token_bucket"]["redis_decisions"]] and {"yes", "no"} <= set(said)


def test_the_leaky_bucket_script_runs_on_redis_as_the_simulation_does(mods, runs, redis_port):
    redis = mods["leaky_bucket_redis"]
    said = [_eval(redis_port, redis.LUA, "leaky:ada", now, float(redis.RATE), redis.CAPACITY) for _, now in redis.EVENTS]
    decided = [d[-1] for d in runs["leaky_bucket"]["redis_decisions"]]
    assert [a != "full" for a in said] == decided and "full" in said
    # The waits the script answers with are the ones the run shows: the level ahead of each request, over the rate.
    shown = [f["answerText"] for f in runs["leaky_bucket"]["frames"]["redis"] if f["line"] == redis.PSEUDOCODE.split("\n").index("            answer ← level / rate") + 1]
    assert [float(a) for a in said if a != "full"] == [float(t.split("= ")[1]) for t in shown]


def test_the_gcra_playground_is_simulated_for_every_setting_of_its_sliders(mods, lesson):
    scene = next(s for s in lesson["scenes"] if s["id"] == "gcra")
    play, *traced = scene["steps"]
    assert play["id"] == "play" and play["title"] == "The math of GCRA" and [s["id"] for s in play["sliders"]] == ["tnow", "gap", "interval", "tolerance"]
    assert all(st["sliders"][0]["id"] == "frame" and "camera" in st for st in traced) and [st["id"] for st in traced] == ["schedule", "ahead", "redis"]
    assert {e["id"] for e in play["add"]} == {"timeline", "ahead-curve"} and all(e["type"] == "chart" for e in play["add"])
    rows = scene["data"]["gcraPlay"]
    gap, interval, tolerance = (next(s for s in play["sliders"] if s["id"] == name) for name in ("gap", "interval", "tolerance"))
    values = lambda s: [s["min"] + k * s["step"] for k in range(round((s["max"] - s["min"]) / s["step"]) + 1)]
    assert [(r["gap"], r["interval"], r["tolerance"]) for r in rows] == [(g, i, t) for g in values(gap) for i in values(interval) for t in values(tolerance)]
    for r in rows:
        n = r["okCount"] + r["noCount"]
        arrive = [1 + k * r["gap"] for k in range(n)]
        assert n == 12 and r["arrive"] == arrive
        # Against the plain restatement of the rule: the same requests get in.
        ok = _gcra([("u", Fraction(t).limit_denominator(2)) for t in arrive], interval=r["interval"], tolerance=r["tolerance"])
        assert [t for t, o in zip(arrive, ok) if o] == r["okAt"][:r["okCount"]] and [t for t, o in zip(arrive, ok) if not o] == r["noAt"][:r["noCount"]]
        # What the panel says: the schedule never stands further ahead than the tolerance plus one interval,
        # and when requests come all but at once the burst is floor(tolerance / interval) + 1.
        assert all(0 <= due - at <= r["tolerance"] + r["interval"] for due, at in zip(r["after"], arrive))
        if r["gap"] == 0.5 and r["interval"] >= 2:
            burst = next(k for k, o in enumerate(ok) if not o)
            assert r["tolerance"] // r["interval"] + 1 <= burst <= r["tolerance"] // r["interval"] + 1 + (burst - 1) * 0.5 // r["interval"] + 1
    # The sliders open on the scene's own settings.
    assert (interval["default"], tolerance["default"]) == (mods["gcra"].INTERVAL, mods["gcra"].TOLERANCE)


@pytest.mark.parametrize("scene_id,table,title,reference", [
    ("fixed-window", "fixedPlay", "The math of the fixed window", _fixed_window),
    ("sliding-log", "slidingPlay", "The math of the sliding window log", _sliding_log),
])
def test_the_window_playgrounds_are_simulated_for_every_setting_of_their_sliders(scene_id, table, title, reference, lesson):
    scene = next(s for s in lesson["scenes"] if s["id"] == scene_id)
    play, *traced = scene["steps"]
    assert play["id"] == "play" and play["title"] == title and [s["id"] for s in play["sliders"]] == ["tnow", "gap", "limit", "start"]
    assert all(st["sliders"][0]["id"] == "frame" and "camera" in st for st in traced)
    gap, limit, start = (next(s for s in play["sliders"] if s["id"] == name) for name in ("gap", "limit", "start"))
    values = lambda s: [s["min"] + k * s["step"] for k in range(round((s["max"] - s["min"]) / s["step"]) + 1)]
    rows = scene["data"][table]
    assert [(r["gap"], r["limit"], r["start"]) for r in rows] == [(g, l, s) for g in values(gap) for l in values(limit) for s in values(start)]
    over = 0
    for r in rows:
        n = r["okCount"] + r["noCount"]
        arrive = [r["start"] + k * r["gap"] for k in range(n)]
        assert n == 16
        # Against the plain restatement of the rule: the same requests get in.
        ok = reference([("u", Fraction(t).limit_denominator(2)) for t in arrive], limit=r["limit"])
        got = r["okAt"][:r["okCount"]]
        assert [t for t, o in zip(arrive, ok) if o] == got and [t for t, o in zip(arrive, ok) if not o] == r["noAt"][:r["noCount"]]
        # What the charts show: the most requests let through in any ten seconds.
        most = max(sum(1 for u in got if t - 10 < u <= t) for t in got)
        assert most <= (2 * r["limit"] if scene_id == "fixed-window" else r["limit"])
        over += most > r["limit"]
    # The fixed window's weakness is there to be found with the sliders; the log has none.
    assert (over > 0) == (scene_id == "fixed-window")


def test_the_concurrency_playground_is_simulated_for_every_setting_of_its_sliders(mods, lesson):
    scene = next(s for s in lesson["scenes"] if s["id"] == "concurrency")
    play, *traced = scene["steps"]
    assert play["id"] == "play" and play["title"] == "The math of the concurrency limit" and [s["id"] for s in play["sliders"]] == ["tnow", "gap", "duration", "limit"]
    assert all(st["sliders"][0]["id"] == "frame" and "camera" in st for st in traced)
    gap, duration, limit = (next(s for s in play["sliders"] if s["id"] == name) for name in ("gap", "duration", "limit"))
    values = lambda s: [s["min"] + k * s["step"] for k in range(round((s["max"] - s["min"]) / s["step"]) + 1)]
    rows = scene["data"]["concurrencyPlay"]
    assert [(r["gap"], r["duration"], r["limit"]) for r in rows] == [(g, d, l) for g in values(gap) for d in values(duration) for l in values(limit)]
    for r in rows:
        n, k = r["okCount"] + r["noCount"], r["okCount"]
        assert n == 12
        held = list(zip(r["okAt"][:k], r["endAt"][:k], r["slot"][:k]))
        assert all(end - at == r["duration"] and 0 <= slot < r["limit"] for at, end, slot in held)
        # A request is in only while fewer than the limit are in flight, and no slot holds two at once.
        for at, _, slot in held:
            flying = [(a, e, s) for a, e, s in held if a < at < e]
            assert len(flying) < r["limit"] and all(s != slot for _, _, s in flying)
        # A refused one found every slot taken.
        for at in r["noAt"][:r["noCount"]]:
            assert sum(1 for a, e, _ in held if a <= at < e) == r["limit"]
    assert limit["default"] == mods["concurrency"].LIMIT


def test_the_gcra_script_runs_on_redis_as_the_simulation_does(mods, runs, redis_port):
    redis = mods["gcra_redis"]
    said = [_eval(redis_port, redis.LUA, "due:ada", now, redis.INTERVAL, redis.TOLERANCE) for _, now in redis.EVENTS]
    assert said == ["yes" if d[-1] else "no" for d in runs["gcra"]["redis_decisions"]] and {"yes", "no"} <= set(said)


def test_the_token_bucket_run_charts_follow_the_trace(mods, lesson):
    scene = next(s for s in lesson["scenes"] if s["id"] == "token-bucket")
    play, *traced = scene["steps"]
    files = {c["id"]: c["source"].split("\n") for c in lesson["codeFiles"]}
    for step in traced:
        table = step["codeRef"]["lineExpr"].split("'")[1]
        frames = scene["data"][table]
        users = list(dict.fromkeys(who for f in frames for who in [*f["log"], f["user"]]))
        charts = {e["id"]: e for e in step["add"] if e["type"] == "chart"}
        # The playground's two charts again, on the same axes, driven by the frame instead of the sliders.
        assert set(charts) == {"timeline", "tokens-curve"} and all(f"dataTable('{table}', frame, " in json.dumps(c) for c in charts.values())
        for name in charts:
            mine, theirs = charts[name], next(e for e in play["add"] if e["id"] == name)
            assert mine["xDomain"] == theirs["xDomain"] and mine["axes"][0] == theirs["axes"][0]
        # Every user of the run is on both charts at once, each with a lane, a curve and a colour of their own.
        assert users == (["ada", "bob"] if table != "redis" else ["ada"])
        assert charts["timeline"]["axes"][1]["labels"] == users[::-1]
        curves = {v["id"]: v for v in charts["tokens-curve"]["series"]}
        assert [v["label"] for v in charts["tokens-curve"]["series"] if v["id"].startswith("tokens-") and "ahead" not in v["id"]] == [f"{u}'s tokens" for u in users]
        assert len({curves[f"tokens-{u}"]["color"] for u in users}) == len(users)
        for u in users:
            solid, ahead = curves[f"tokens-{u}"], curves[f"tokens-ahead-{u}"]
            # A curve is solid only up to the run's clock; what the bucket would do after it is drawn apart, and faint.
            assert solid["xExpr"] == f"min(i * 20 / 160, dataTable('{table}', frame, 'now'))" and solid["yExpr"] == ahead["yExpr"]
            assert ahead["opacity"] < 0.5 and ahead["color"] == solid["color"] and ahead["xExpr"].startswith(f"dataTable('{table}', frame, 'now') + ")
        assert "this user" not in json.dumps(charts) and "legendExpr" not in json.dumps(charts)
        for f in frames:
            assert users[f["tbWho"]] == f["user"]
            for u in users:
                decided = [(float(tag.split()[0]), ok) for who, tag, ok in zip(f["log"], f["logTag"], f["logOk"]) if who == u]
                # The marks are each user's own requests so far, each where it came and as it was decided.
                assert f[f"tbOkAt_{u}"][:f[f"tbOkCount_{u}"]] == [t for t, ok in decided if ok] and f[f"tbNoAt_{u}"][:f[f"tbNoCount_{u}"]] == [t for t, ok in decided if not ok]
                assert f[f"tbTimes_{u}"][:len(decided)] == [t for t, _ in decided] and all(0 <= a <= 3 for a in f[f"tbAfter_{u}"][:len(decided)])
                assert f[f"tbTimes_{u}"][len(decided):] == [999.0] * (8 - len(decided))
            # The dot's value, on the curve of the user being decided, is what the code holds once it has refilled.
            u = f["user"]
            decided = [t for who, t in zip(f["log"], f["logTag"]) if who == u]
            if decided and f["tokensText"] != "tokens: —" and "tokens ← tokens + (" in files[step["codeRef"]["file"]][f["line"] - 1]:
                last, left = f[f"tbTimes_{u}"][len(decided) - 1], f[f"tbAfter_{u}"][len(decided) - 1]
                assert abs(min(3, left + (f["now"] - last) * 0.3) - float(f["tokensText"].split("= ")[1])) < 0.006
    # Before anyone's first request both buckets are full and there are no marks.
    first = scene["data"]["trace"][0]
    assert all(first[f"tbOkCount_{u}"] == 0 and first[f"tbNoCount_{u}"] == 0 for u in ("ada", "bob"))


# ── The run's charts: every user of a run on them at once ──────────────────────────────────────────────

RUN_CHARTS = {"fixed-window": "value-curve", "sliding-log": "value-curve", "sliding-counter": "estimate-curve", "token-bucket": "tokens-curve",
              "leaky-bucket": "value-curve", "gcra": "value-curve", "concurrency": "active-curve"}


def test_every_run_step_shows_its_charts_with_all_the_runs_users(lesson):
    for scene in lesson["scenes"]:
        if scene["id"] == "atomic":
            continue
        play, *traced = scene["steps"]
        for step in traced:
            table = step["codeRef"]["lineExpr"].split("'")[1]
            frames = scene["data"][table]
            charts = {e["id"]: e for e in step["add"] if e["type"] == "chart"}
            # Two charts beside the diagram, driven by the frame, on the playground's time axis.
            assert set(charts) == {"timeline", RUN_CHARTS[scene["id"]]}, (scene["id"], step["id"])
            assert all(f"dataTable('{table}', frame, " in json.dumps(c) and c["xDomain"] == [0, 20] for c in charts.values())
            assert step["camera"] == scene["camera"] and scene["camera"]["position"][0] > 4      # the view is widened for them
            if scene["id"] == "token-bucket":
                continue        # its own fields, checked in its own test
            users = [k[len("rcTimes_"):] for k in frames[0] if k.startswith("rcTimes_")]
            assert users and users[0] == "ada" and set(users) <= {"ada", "bob"}
            curve = {x["id"]: x for x in charts[RUN_CHARTS[scene["id"]]]["series"]}
            for u in users:
                # A curve per user in their own colour: solid up to the run's clock, the same curve drawn faint after it.
                solid, ahead = curve[f"value-{u}"], curve[f"ahead-{u}"]
                assert solid["label"] == u and solid["color"] == ahead["color"] and ahead["opacity"] < 0.5
                assert solid["xExpr"] == f"min(i * 20 / 160, dataTable('{table}', frame, 'now'))" and solid["yExpr"] == ahead["yExpr"]
            assert len({curve[f"value-{u}"]["color"] for u in users}) == len(users)
            # The dot is on the curve of the user whose request is being decided.
            assert all(users[f["rcWho"]] == f["user"] for f in frames) and "rcWho" in curve["now"]["yExpr"]
            for f in frames:
                for u in users:
                    if scene["id"] == "concurrency":
                        n = f[f"rcCount_{u}"]
                        bars = list(zip(f[f"rcStart_{u}"][:n], f[f"rcEnd_{u}"][:n], f[f"rcSlot_{u}"][:n]))
                        # A request ends after it starts, and no two of a user's requests hold one slot at once.
                        assert all(a <= b for a, b, _ in bars)
                        assert not any(s1 == s2 and a1 < b2 and a2 < b1 for i, (a1, b1, s1) in enumerate(bars) for a2, b2, s2 in bars[i + 1:])
                        # Never more in flight than the limit, at any start.
                        assert all(sum(1 for a2, b2, _ in bars if a2 <= a < b2) <= 2 for a, _, _ in bars)
                    else:
                        decided = [(float(tag.split()[0].split("→")[0]), ok) for who, tag, ok in zip(f["log"], f["logTag"], f["logOk"]) if who == u]
                        # The marks are each user's requests so far, where they came and as they were decided.
                        assert f[f"rcOkAt_{u}"][:f[f"rcOkCount_{u}"]] == [t for t, ok in decided if ok]
                        assert f[f"rcNoAt_{u}"][:f[f"rcNoCount_{u}"]] == [t for t, ok in decided if not ok]
                        assert f[f"rcTimes_{u}"][len(decided):] == [999.0] * (10 - len(decided))


def test_the_run_charts_values_are_what_the_code_holds(lesson):
    """At the line where the code has just worked a value out, the chart's curve gives the same number at the run's clock."""
    files = {c["id"]: c["source"].split("\n") for c in lesson["codeFiles"]}
    checked = set()
    for scene_id, line, name, value in [
        ("leaky-bucket", "level ← level - (", "level", lambda f, u, k: max(0, f[f"rcAfter_{u}"][k] - (f["now"] - f[f"rcTimes_{u}"][k]) * 0.5)),
        ("sliding-log", "If the size of log ≥ limit", None, None),
    ]:
        scene = next(s for s in lesson["scenes"] if s["id"] == scene_id)
        for step in scene["steps"][1:]:
            table = step["codeRef"]["lineExpr"].split("'")[1]
            source = files[step["codeRef"]["file"]]
            for f in scene["data"][table]:
                u = f["user"]
                decided = [t for who, t in zip(f["log"], f["logTag"]) if who == u]
                if not decided or line not in source[f["line"] - 1]:
                    continue
                if name:
                    shown = float(f[f"{name}Text"].split("= ")[1])
                    assert abs(value(f, u, len(decided) - 1) - shown) < 0.006, (scene_id, table, f["now"])
                else:
                    # The log's size on the chart is the user's logged times under ten seconds old; never above the limit.
                    assert sum(1 for t in f[f"rcOkAt_{u}"][:f[f"rcOkCount_{u}"]] if f["now"] - 10 < t <= f["now"]) <= 3
                checked.add(scene_id)
    assert checked == {"leaky-bucket", "sliding-log"}


def test_the_token_to_leaky_derivation_holds_and_is_on_the_leaky_scene(lesson):
    """The derivation's claim: with the same capacity and rate, a token bucket and a leaky bucket (level = capacity - tokens) accept
    the same requests, and the leaky bucket's wait is level / rate, never more than (capacity - 1) / rate."""
    import random
    rng = random.Random(7)
    for _ in range(200):
        capacity, rate = rng.randint(1, 5), Fraction(rng.randint(1, 4), rng.randint(1, 4))
        times = sorted(Fraction(rng.randint(0, 80), 4) for _ in range(rng.randint(1, 25)))
        tokens, level, t_tok, t_leak = Fraction(capacity), Fraction(0), times[0], times[0]
        for t in times:
            tokens = min(capacity, tokens + (t - t_tok) * rate); t_tok = t
            level = max(Fraction(0), level - (t - t_leak) * rate); t_leak = t
            assert level == capacity - tokens
            token_allows, leaky_allows = tokens >= 1, level + 1 <= capacity
            assert token_allows == leaky_allows
            if leaky_allows:
                assert level / rate <= Fraction(capacity - 1) / rate
                tokens, level = tokens - 1, level + 1
    scene = next(s for s in lesson["scenes"] if s["id"] == "leaky-bucket")
    proofs = {p["id"]: p for p in scene["proof"]}
    ids = [st["id"] for st in scene["steps"]]
    linked = {p["id"]: ids[p["sceneStep"]] for p in proofs["token-to-leaky"]["steps"] if "sceneStep" in p}
    assert linked == {"drain": "smooth", "overflow": "overflow", "wait": "smooth"}


def test_the_code_derivation_runs_from_one_pseudocode_to_the_other(mods, lesson):
    """The token bucket -> leaky bucket code derivation starts on one file's pseudocode and ends on the other's: every step's code is the
    one before it with a few lines changed, and the last is the leaky bucket's code."""
    leaky, token = mods["leaky_bucket"], mods["token_bucket"]
    derivation = next(d for d in lesson["codeDerivations"] if d["id"] == "token-bucket-to-leaky-bucket")
    files = {f["id"]: f["source"] for f in lesson["codeFiles"]}
    assert files[derivation["from"]["file"]] == token.PSEUDOCODE and files[derivation["to"]["file"]] == leaky.PSEUDOCODE
    codes = [token.PSEUDOCODE, *(st["code"] for st in derivation["steps"])]
    assert codes[-1] == leaky.PSEUDOCODE
    assert all(a != b for a, b in zip(codes, codes[1:])), "every step changes the code"
    assert [st["id"] for st in derivation["steps"] if "leap" in st] == ["store-level", "queue"]


def test_the_atomic_derivation_runs_from_the_racy_code_to_the_safe_one(mods, lesson):
    """The fixed window's read-then-write, rewritten a few lines at a time into the atomic increment."""
    fixed, atomic = mods["fixed_window"], mods["atomic"]
    derivation = next(d for d in lesson["codeDerivations"] if d["id"] == "fixed-window-to-atomic-increment")
    files = {f["id"]: f["source"] for f in lesson["codeFiles"]}
    assert files[derivation["from"]["file"]] == fixed.PSEUDOCODE and files[derivation["to"]["file"]] == atomic.PSEUDOCODE
    codes = [fixed.PSEUDOCODE, *(st["code"] for st in derivation["steps"])]
    assert codes[-1] == atomic.PSEUDOCODE
    assert all(a != b for a, b in zip(codes, codes[1:])), "every step changes the code"
    assert [st["id"] for st in derivation["steps"] if "leap" in st] == ["count-first", "one-step"]
    # After the first step the code counts before it decides; after the second, the count and the read are one command.
    first, second = codes[1].split("\n"), codes[2].split("\n")
    assert first.index("    Increment the counter for key") < first.index("    If count > limit:")
    assert not any("Read the counter" in line or "Increment the counter" in line for line in second)
    assert sum("[REDIS] INCR" in line for line in second) == 1


def test_the_lua_derivation_runs_from_one_script_to_the_other(mods, lesson):
    """The same derivation on the Redis scripts: from the token bucket's Lua to the leaky bucket's, a few lines at a time."""
    token, leaky = mods["token_bucket_redis"], mods["leaky_bucket_redis"]
    derivation = next(d for d in lesson["codeDerivations"] if d["id"] == "token-bucket-lua-to-leaky-bucket-lua")
    files = {f["id"]: f for f in lesson["codeFiles"]}
    assert files[derivation["from"]["file"]]["source"] == token.LUA and files[derivation["to"]["file"]]["source"] == leaky.LUA
    assert files[derivation["from"]["file"]]["language"] == files[derivation["to"]["file"]]["language"] == "lua"
    codes = [token.LUA, *(st["code"] for st in derivation["steps"])]
    assert codes[-1] == leaky.LUA
    assert all(a != b for a, b in zip(codes, codes[1:])), "every step changes the code"
    assert [st["id"] for st in derivation["steps"] if "leap" in st] == ["lua-store-level", "lua-answer-wait"]


def test_every_step_of_the_lua_derivation_runs_and_decides_as_the_token_bucket(mods, lesson, redis_port):
    """Each step leaves a script that runs on Redis and accepts the same requests as the token bucket's; only the answer's form changes."""
    token = mods["token_bucket_redis"]
    derivation = next(d for d in lesson["codeDerivations"] if d["id"] == "token-bucket-lua-to-leaky-bucket-lua")
    times = [1, 1, 1, 2, 3, 3, 3, 3, 6, 7, 7, 7, 7, 12]
    def run(script, key):
        return [_eval(redis_port, script, key, now, float(token.RATE), token.CAPACITY) not in ("no", "full") for now in times]
    expected = run(token.LUA, "derive:base")
    assert True in expected and False in expected
    for k, st in enumerate(derivation["steps"]):
        assert run(st["code"], f"derive:{k}") == expected, st["id"]
