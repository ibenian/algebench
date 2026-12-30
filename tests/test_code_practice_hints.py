"""Timed hints in the coach's review: what it is told, and what is kept; the LM is stubbed."""
from __future__ import annotations

from backend.experts.handlers.code_practice import handler as h
from backend.experts.handlers.code_practice.models import CodePracticeRequest
from backend.experts.modules.code_practice.intent import CodeReview
from backend.experts.modules.code_practice.signature import LineHints

EXPECTED = "def f(xs):\n    total = 0\n    for x in xs:\n        total += x\n    return total"


def _req(**kw) -> CodePracticeRequest:
    return CodePracticeRequest(**{**dict(language="python", expected=EXPECTED, typed="def f(xs):\n    ", cursor=2), **kw})


def _kept(monkeypatch, found, **kw):
    monkeypatch.setattr(h, "review_code", lambda **_: CodeReview(
        verdict="partial", line_hints=[LineHints(line=n, hints=hints) for n, hints in found]))
    return h.code_practice(_req(**kw))["result"].get("line_hints")


def test_the_coach_is_told_the_line_they_are_on_and_what_they_heard():
    assert h.cursor_input(_req()) == "line 2, still empty"
    assert h.cursor_input(_req(typed="def f(xs):\n    total =", given=["What do you  add to?"])) == (
        "line 2:     total =\nheard already: What do you add to?")
    assert h.cursor_input(_req(cursor=None)) == ""


def test_none_are_asked_for_or_sent_without_the_line(monkeypatch):
    assert _kept(monkeypatch, [(1, ["a"])], cursor=None) is None


def test_three_at_most_for_a_line_and_none_blank(monkeypatch):
    assert _kept(monkeypatch, [(1, ["a", " ", "b", "c", "d"]), (1, ["again"]), (3, ["next"]), (9, ["nowhere"]), (2, [])],
                 typed="def f(xs):\n    total = 1", cursor=2) == [
        {"line": 1, "hints": ["a", "b", "c"]}, {"line": 3, "hints": ["next"]}]


def test_the_next_step_is_hinted_at_on_the_empty_line_they_are_on(monkeypatch):
    assert _kept(monkeypatch, [(1, ["fix"]), (2, ["next"])], typed="def f(xs):\n\n\n    ", cursor=4) == [
        {"line": 1, "hints": ["fix"]}, {"line": 4, "hints": ["next"]}]


def test_a_name_just_typed_on_their_line_is_no_mistake_yet():
    typed = "def f(xs):\n    total"
    assert h.name_issues(_req(typed=typed, cursor=None))
    assert not h.name_issues(_req(typed=typed, cursor=2))
    assert not h.name_issues(_req(typed="def f(xs):\n    total = best", cursor=2))
    assert h.name_issues(_req(typed=typed + "\n    ", cursor=3))
