"""The code-practice handler's routing and the inputs it renders; the LM is stubbed."""
from __future__ import annotations

import subprocess
import sys

from backend.experts.handlers.code_practice import handler as h
from backend.experts.handlers.code_practice.models import CodePracticeRequest
from backend.experts.modules.code_practice.intent import CodeReview
from backend.experts.modules.code_practice.signature import INPUT_FIELDS, LineNote

EXPECTED = "def f(n):\n    total = 0\n    for i in range(n):\n        total += i\n    return total"


def _req(**kw) -> CodePracticeRequest:
    base = dict(language="python", expected=EXPECTED, first_line=10, typed="def f(n):\n    total = 0")
    return CodePracticeRequest(**{**base, **kw})


def test_the_endpoint_exists_via_discovery():
    out = subprocess.run(
        [sys.executable, "-c",
         "from backend.experts.handlers import discover_handlers;"
         "discover_handlers();"
         "from backend.experts.registry import HANDLER_REGISTRY;"
         "print('code_practice' in HANDLER_REGISTRY)"],
        capture_output=True, text=True, check=True)
    assert out.stdout.strip() == "True"


def test_nothing_typed_is_not_sent_to_the_model(monkeypatch):
    monkeypatch.setattr(h, "review_code", lambda **_: (_ for _ in ()).throw(AssertionError("called")))
    assert h.code_practice(_req(typed="  \n")) == {"reason": h.NOTHING_TYPED}


def test_a_review_is_returned_without_its_error_field(monkeypatch):
    seen = {}

    def stub(**inputs):
        seen.update(inputs)
        return CodeReview(score=40, verdict="partial", commentary="Good start.", direction="Add the loop.",
                          reply="", reminder="", line_notes=[LineNote(line=2, note="fine")])

    monkeypatch.setattr(h, "review_code", stub)
    out = h.code_practice(_req(hints=True))
    assert out == {"result": {"score": 40, "verdict": "partial", "commentary": "Good start.",
                              "direction": "Add the loop.", "reply": "", "reminder": "", "show": "", "complete": False,
                              "line_notes": [{"line": 2, "note": "fine"}], "achievements": [], "remarks": []}}
    assert set(seen) == set(INPUT_FIELDS)


def test_without_hints_there_is_no_direction_and_nothing_typed_is_refused(monkeypatch):
    monkeypatch.setattr(h, "review_code", lambda **kw: CodeReview(score=10, verdict="partial", commentary="ok",
                                                                    direction="Write the loop."))
    assert h.code_practice(_req())["result"]["direction"] == ""
    assert h.code_practice(_req(hints=True))["result"]["direction"] == "Write the loop."


def test_with_hints_an_empty_editor_gets_a_start(monkeypatch):
    seen = {}
    monkeypatch.setattr(h, "review_code", lambda **kw: seen.update(kw) or CodeReview(verdict="empty", commentary="Begin by…"))
    out = h.code_practice(_req(typed="", hints=True))
    assert out["result"]["commentary"] == "Begin by…" and seen["hints"] == "on"


def test_the_learners_comments_are_notes_to_the_coach():
    typed = "def f(n):  # takes the count\n    # why start at zero?\n    s = '#x'\n    #"
    assert h.learner_notes(typed) == "line 1: takes the count\nline 2: why start at zero?"
    assert h.render_inputs(_req(typed=typed))["notes"].startswith("line 1:")


def test_changes_since_the_last_review_are_marked():
    assert h.changes_since(None, "x = 1") == "first review"
    assert h.changes_since("a = 1\nb = 2", "a = 1\nb = 2   ") == h.NOTHING_CHANGED
    assert h.changes_since("a = 1\nb = 2", "a = 1\nb = 3\nc = 4") == "- line 2: b = 2\n+ line 2: b = 3\n+ line 3: c = 4"
    assert h.render_inputs(_req(previous="def f(n):"))["changes"] == "+ line 2:     total = 0"


def test_a_follow_up_is_about_the_changed_lines(monkeypatch):
    previous = "def f(n):  # what is n?"
    typed = "def f(n):  # what is n?\n    total = 0  # start empty\n    x"
    assert h.changed_lines(previous, typed) == {2, 3}
    assert h.changed_lines(previous, previous) is None and h.changed_lines(None, typed) is None
    inputs = h.render_inputs(_req(typed=typed, previous=previous))
    assert inputs["notes"] == "line 2: start empty", "an answered note isn't asked again"
    assert [l[:2] for l in inputs["typed"].splitlines()] == ["  ", "+ ", "+ "]
    assert h.render_inputs(_req(typed=typed))["typed"].startswith("  1 |"), "a first review marks nothing"
    monkeypatch.setattr(h, "review_code", lambda **_: CodeReview(score=30, verdict="partial", commentary="c",
                                                                 line_notes=[LineNote(line=1, note="old"), LineNote(line=3, note="new")]))
    assert h.code_practice(_req(typed=typed, previous=previous))["result"]["line_notes"] == [{"line": 3, "note": "new"}]
    monkeypatch.setattr(h, "review_code", lambda **_: CodeReview(commentary="c", reply="u is the node"))
    assert h.code_practice(_req(typed=previous + "\nx = 1", previous=previous))["result"]["reply"] == "", "no new note, no reply"


def test_an_unfixed_issue_is_carried_and_hinted_at(monkeypatch):
    previous = "def f(n):\n    if x == 2:\n        return False\n    y = 1"
    typed = "def f(n):\n    if x == 1:\n        return False\n    y = 1\n    z = 2"
    notes = [{"line": 2, "note": "wrong state"}, {"line": 3, "note": "wrong value"}]
    # Line 2 was edited (reviewed afresh); line 3 is untouched, so its issue is still open.
    assert [(n.line, n.note) for n in h.carried_notes(previous, typed, h.CodePracticeRequest(
        expected="x", previous=previous, typed=typed, open_notes=notes).open_notes)] == [(3, "wrong value")]
    seen = {}
    monkeypatch.setattr(h, "review_code", lambda **kw: seen.update(kw) or CodeReview(
        commentary="Fixed.", reminder="Line 3: look at what it returns.", line_notes=[LineNote(line=5, note="new")]))
    out = h.code_practice(_req(typed=typed, previous=previous, open_notes=notes))["result"]
    assert seen["open_issues"] == "line 3: wrong value"
    assert out["reminder"] == "Line 3: look at what it returns."
    assert out["line_notes"] == [{"line": 3, "note": "wrong value"}, {"line": 5, "note": "new"}]
    monkeypatch.setattr(h, "review_code", lambda **kw: CodeReview(reminder="stray"))
    assert h.code_practice(_req(typed=typed, previous=previous))["result"]["reminder"] == "", "no open issue, no reminder"


def test_a_block_judged_complete_drops_the_issues_carried_from_before(monkeypatch):
    # The count moved above the return settles the note on the return, though the return's own line didn't change.
    previous = "def f(n):\n    if n > 3:\n        return False\n    return True"
    typed = "def f(n):\n    if n > 3:\n        return False\n    count += 1\n    return True"
    notes = [{"line": 4, "note": "count it before you allow it"}]
    monkeypatch.setattr(h, "review_code", lambda **kw: CodeReview(score=100, verdict="correct", commentary="ok", complete=True))
    out = h.code_practice(_req(typed=typed, previous=previous, open_notes=notes))["result"]
    assert out["line_notes"] == [] and out["complete"] is True
    # Not judged complete: the issue stays open, on its line as it is now.
    monkeypatch.setattr(h, "review_code", lambda **kw: CodeReview(score=90, verdict="close", commentary="ok"))
    out = h.code_practice(_req(typed=typed, previous=previous, open_notes=notes))["result"]
    assert out["line_notes"] == [{"line": 5, "note": "count it before you allow it"}] and out["complete"] is False
    # Something new is wrong: complete is withdrawn, and the carried issue stays with it.
    monkeypatch.setattr(h, "review_code", lambda **kw: CodeReview(score=90, verdict="close", commentary="ok", complete=True,
                                                                    line_notes=[LineNote(line=4, note="count is not defined")]))
    out = h.code_practice(_req(typed=typed, previous=previous, open_notes=notes))["result"]
    assert [n["line"] for n in out["line_notes"]] == [4, 5] and out["complete"] is False


def test_a_bug_an_earlier_review_missed_holds_the_verdict_back(monkeypatch):
    previous = "def f(xs):\n    for a, b in xs:\n        last = b"
    typed = previous + "\n    return last"
    found = [LineNote(line=3, note="[1, 10] then [2, 5] takes it back"), LineNote(line=9, note="no such line")]
    monkeypatch.setattr(h, "review_code", lambda **kw: CodeReview(score=100, verdict="correct", commentary="c", complete=True, overlooked=found))
    out = h.code_practice(_req(typed=typed, previous=previous))["result"]
    assert out["line_notes"] == [{"line": 3, "note": "[1, 10] then [2, 5] takes it back"}]
    assert (out["verdict"], out["score"], out["complete"]) == ("close", 90, False) and "overlooked" not in out
    # Said before and still there: the open issue is kept as it was worded, and the verdict stays back.
    out = h.code_practice(_req(typed=typed, previous=previous, open_notes=[{"line": 3, "note": "said before"}]))["result"]
    assert out["line_notes"] == [{"line": 3, "note": "said before"}] and out["verdict"] == "close"


def test_a_rename_not_carried_through_is_found_on_the_old_line(monkeypatch):
    from backend.experts.handlers.code_practice.names import undefined_names
    expected = "def f(n, adj):\n    for v in adj[n]:\n        print(v)"
    typed = "def f(n, adj_list):\n    for v in adj[n]:\n        print(v)"
    assert undefined_names(typed, expected, "python") == [(2, "`adj` is read here, but nothing in this code defines it")]
    assert undefined_names(expected, expected, "python") == []
    assert undefined_names(typed, expected, "javascript") == []
    assert undefined_names(typed + "\n    if v", expected, "python")[0][0] == 2, "an unfinished last line is tolerated"
    # Line 2 is unchanged since the last review, but the coach may still mark it: the rename above broke it.
    monkeypatch.setattr(h, "review_code", lambda **kw: CodeReview(commentary="c", line_notes=[LineNote(line=2, note="adj is gone")]))
    out = h.code_practice(_req(expected=expected, typed=typed, previous="def f(n, adj):\n    for v in adj[n]:\n        print(v)"))
    assert out["result"]["line_notes"] == [{"line": 2, "note": "adj is gone"}]


def test_a_failed_call_is_a_reason(monkeypatch):
    monkeypatch.setattr(h, "review_code", lambda **_: CodeReview(error="nope"))
    assert h.code_practice(_req()) == {"reason": "nope"}


def test_inputs_use_the_files_line_numbers_and_name_the_section():
    inputs = h.render_inputs(_req(section={"title": "Sum the range", "hint": "add each i", "start": 12, "end": 13},
                                  match=[{"typed": 1, "reference": 10, "score": 100}, {"typed": 2, "score": 0}]))
    assert inputs["expected"].splitlines()[0] == " 10 | def f(n):"
    assert inputs["section"].splitlines() == ["title: Sum the range", "hint: add each i", "lines 12-13:",
                                              " 12 |     for i in range(n):", " 13 |         total += i"]
    assert inputs["match"] == "typed line 1: 100% like reference line 10\ntyped line 2: no matching reference line"
    assert inputs["typed"].splitlines()[1] == "  2 |     total = 0"


def test_a_concept_goes_to_the_chat_only_with_the_presenter_on(monkeypatch):
    seen = {}

    def stub(**inputs):
        seen.update(inputs)
        return CodeReview(score=40, verdict="partial", show="On the scratchpad, show why k falls back to lps[k - 1].")

    monkeypatch.setattr(h, "review_code", stub)
    assert h.code_practice(_req(hints=True, present=True))["result"]["show"].startswith("On the scratchpad")
    assert seen["presenter"] == "on"
    assert h.code_practice(_req(hints=True))["result"]["show"] == ""
    assert seen["presenter"] == "off"


def test_code_with_a_line_still_missing_is_never_correct(monkeypatch):
    seen = {}

    def stub(**inputs):
        seen.update(inputs)
        return CodeReview(score=100, verdict="correct", commentary="Great.")

    monkeypatch.setattr(h, "review_code", stub)
    lines = EXPECTED.split("\n")
    some = [{"typed": k + 1, "reference": 10 + k, "score": 100} for k in range(len(lines) - 1)]
    out = h.code_practice(_req(match=some))["result"]
    assert (out["verdict"], out["score"]) == ("close", 90)
    assert f"line {9 + len(lines)}" in seen["missing"]
    every = [{"typed": k + 1, "reference": 10 + k, "score": 100} for k in range(len(lines))]
    assert h.code_practice(_req(match=every))["result"]["verdict"] == "correct"
