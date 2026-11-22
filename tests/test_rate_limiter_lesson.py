"""The Rate Limiter lesson: pseudocode in the Code panel, traced by a Python simulation run when the lesson is built."""

import importlib.util
import json
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
BUILDER = ROOT / "scripts" / "lesson_builders" / "rate-limiter"
LESSON = ROOT / "scenes" / "draft" / "rate-limiter.json"


def _load(name: str):
    sys.path.insert(0, str(BUILDER))
    sys.path.insert(0, str(ROOT / "scripts"))
    try:
        spec = importlib.util.spec_from_file_location(f"rate_limiter_{name}", BUILDER / f"{name}.py")
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module
    finally:
        sys.path.remove(str(BUILDER))
        sys.path.remove(str(ROOT / "scripts"))


@pytest.fixture(scope="module")
def sim():
    return _load("simulation")


@pytest.fixture(scope="module")
def run(sim):
    return sim.run()


def per_request(frames):
    """The frames of one part, grouped by request."""
    out = {}
    for f in frames:
        out.setdefault(f["request"], []).append(f)
    return list(out.values())


def test_the_simulation_decides_as_a_fixed_window_limiter_should(sim, run):
    # An independent reference: count what was let through, per user per window.
    seen, want = {}, []
    for user, now in [r for _, requests in sim.PARTS for r in requests]:
        key = (user, now // sim.WINDOW)
        ok = seen.get(key, 0) < sim.LIMIT
        seen[key] = seen.get(key, 0) + ok
        want.append((user, now, ok))
    assert run["decisions"] == want
    # The example shows both outcomes, two users, and a second window.
    assert {ok for _, _, ok in want} == {True, False}
    assert len({user for user, _, _ in want}) == 2 and len({now // sim.WINDOW for _, now, _ in want}) == 2


def test_every_frame_names_a_pseudocode_line_and_every_line_is_reached(sim, run):
    lines = sim.PSEUDOCODE.split("\n")
    frames = [f for part in run["frames"].values() for f in part]
    assert all(1 <= f["line"] <= len(lines) for f in frames)
    assert {f["line"] for f in frames} == set(range(1, len(lines) + 1)), "a pseudocode line the run never shows"
    assert all(f["message"].strip() for f in frames)


def test_repeated_requests_map_to_the_same_lines_in_order(sim, run):
    line = sim.line_of
    head = [line("Procedure Allow-Request"), line("window ←"), line("key ←"), line("READ the counter"), line("If count ≥ limit")]
    refused = head + [line("Reject the request"), line("Return rejected")]
    counted = head + [line("INCREMENT the counter"), line("If this is the key's first request")]
    tail = [line("Forward the request"), line("Return allowed")]
    paths = {"refused": refused, "first": counted + [line("Set the key to expire")] + tail, "again": counted + tail}
    requests = [r for part in run["frames"].values() for r in per_request(part)]
    assert len(requests) == len(run["decisions"])
    taken = [next(name for name, path in paths.items() if [f["line"] for f in r] == path) for r in requests]
    # Every pass through the procedure is one of its three paths, and each path is taken more than once.
    assert all(taken.count(name) >= 2 for name in paths), taken
    for r, (user, now, ok) in zip(requests, run["decisions"]):
        assert {(f["user"], f["now"]) for f in r} == {(user, now)}, "a frame carries another request's context"
        assert r[-1]["verdict"] == ("allowed" if ok else "rejected")


def test_frames_hold_what_the_simulation_held(sim, run):
    frames = [f for part in run["frames"].values() for f in part]
    allowed = rejected = 0
    for before, f in zip([None] + frames, frames):
        assert len(f["keys"]) == len(f["counts"]) == len(f["ttl"]) and len(f["log"]) == len(f["logOk"])
        assert f["allowed"] == sum(f["logOk"]) and f["rejected"] == len(f["logOk"]) - sum(f["logOk"])
        assert all(1 <= c <= sim.LIMIT for c in f["counts"]), "a counter went past the limit"
        if f["line"] == sim.line_of("READ the counter"):
            # What was read is what the store shows for the key in hand (0 when it has none).
            assert f["count"] == (f["counts"][f["active"]] if f["active"] >= 0 else 0) and f["flow_store"] == 1
        if f["line"] == sim.line_of("INCREMENT the counter"):
            assert f["counts"][f["active"]] == f["count"] and sum(f["counts"]) == sum(before["counts"]) + 1
        if f["line"] in (sim.line_of("Reject the request"), sim.line_of("Return rejected")):
            assert f["counts"] == before["counts"], "a refused request changed the store"
        allowed, rejected = max(allowed, f["allowed"]), max(rejected, f["rejected"])
    assert (allowed, rejected) == (sum(ok for _, _, ok in run["decisions"]), sum(not ok for _, _, ok in run["decisions"]))
    # Once the first window is over its counters are gone: the store holds only the new window's.
    last = frames[-1]
    assert last["now"] >= sim.WINDOW and all(key.endswith("w1") for key in last["keys"])


def test_the_committed_lesson_is_what_the_builder_makes():
    lesson = json.loads(LESSON.read_text(encoding="utf-8"))
    assert lesson == json.loads(json.dumps(_load("build").build())), "run ./run.sh scripts/lesson_builders/rate-limiter/build.py"


def test_the_lesson_shows_pseudocode_and_follows_the_trace(sim):
    lesson = json.loads(LESSON.read_text(encoding="utf-8"))
    (code,), (scene,) = lesson["codeFiles"], lesson["scenes"]
    # The learner sees pseudocode; the Python that ran is nowhere in the lesson.
    assert code["language"] == "pseudocode" and code["source"] == sim.PSEUDOCODE
    assert "def " not in json.dumps(lesson) and "CounterStore" not in json.dumps(lesson)
    lines = code["source"].split("\n")
    # The ordinary code reference: the executing line comes from the step's own trace table.
    assert scene["codeRef"] == {"file": code["id"], "lineExpr": "dataTable('trace', frame, 'line')"}
    for step in scene["steps"]:
        table = step["codeRef"]["lineExpr"].split("'")[1]
        frames = scene["data"][table]
        assert step["codeRef"]["file"] == code["id"] and step["sliders"][0]["max"] == len(frames) - 1
        assert all(1 <= f["line"] <= len(lines) for f in frames)
        # Each line of the file links back to the frames that show it.
        here = [(loc["line"], loc["snapshot"]) for loc in code["locations"] if loc["step"] == step["id"]]
        assert here == [(f["line"], k) for k, f in enumerate(frames)]
    # Sections cover the procedure without gaps or overlaps; diagram blocks point at real lines.
    covered = [n for s in code["sections"] for n in range(s["from"], s["to"] + 1)]
    assert covered == list(range(1, len(lines) + 1))
    refs = [b["codeRef"]["line"] for e in scene["steps"][0]["add"] if e["type"] == "system_dag" for b in e["blocks"]]
    assert refs and all(1 <= n <= len(lines) for n in refs)
    # The conceptual leaps are counted and listed in the doc, one per step.
    assert f"Conceptual leaps: {len(scene['steps'])}." in scene["markdown"]
    assert all(f"(step {k}, “{step['title']}”)" in scene["markdown"] for k, step in enumerate(scene["steps"], 1))


def test_the_pseudocode_is_coloured_by_the_highlight_endpoint(sim):
    from backend.code_highlight import highlight

    out = highlight("pseudocode", sim.PSEUDOCODE)
    assert out["error"] is None
    lines = sim.PSEUDOCODE.split("\n")
    seen = {(t["kind"], lines[t["line"] - 1][t["col"]:t["endCol"]]) for t in out["tokens"]}
    assert {("keyword", "Procedure"), ("function", "Allow-Request"), ("keyword", "If"), ("keyword", "Return"), ("builtin", "READ"),
            ("builtin", "INCREMENT"), ("operator", "←"), ("operator", "≥"), ("string", '"429 Too Many Requests"'), ("number", "10"), ("comment", "// 0 when nobody has counted yet")} <= seen
    # Prose stays plain: nothing on the lines that are sentences.
    plain = {sim.line_of("Forward the request"), sim.line_of("Set the key to expire")}
    assert not [t for t in out["tokens"] if t["line"] in plain]


def test_the_coach_reads_pseudocode_for_meaning():
    from backend.experts.handlers.code_practice.handler import missing_lines, render_inputs
    from backend.experts.handlers.code_practice.models import CodePracticeRequest

    reference = "For each incoming request:\n    Check whether the user exceeded the limit"
    typed = "Go through all requests and see whether each user is over the limit."
    match = [{"typed": 1, "score": 0}]
    own = CodePracticeRequest(language="pseudocode", expected=reference, typed=typed, match=match)
    inputs = render_inputs(own)
    # No reference line is "missing" by its text, no text match is reported, and the coach is told to judge behaviour.
    assert missing_lines(own) == [] and inputs["missing"] == ""
    assert "IN THEIR OWN WORDS" in inputs["section"] and "by meaning" in inputs["match"]
    # A programming language is judged as before.
    python = CodePracticeRequest(language="python", expected="for r in requests:\n    check(r)", typed="for r in requests:", match=[{"typed": 1, "reference": 1, "score": 100}])
    assert [n for n, _ in missing_lines(python)] == [2] and "OWN WORDS" not in render_inputs(python)["section"]
