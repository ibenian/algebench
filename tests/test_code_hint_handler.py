"""The code-hint handler: its inputs and cleaning; the LM is stubbed."""
from __future__ import annotations

from types import SimpleNamespace

from backend.experts.handlers.code_hint import handler as h
from backend.experts.handlers.code_hint.models import CodeHintRequest
from backend.experts.modules.code_hint import intent
from backend.experts.modules.code_hint.signature import FIELDS

EXPECTED = "def f(xs):\n    total = 0\n    for x in xs:\n        total += x\n    return total"


def _req(**kw) -> CodeHintRequest:
    return CodeHintRequest(**{**dict(language="python", expected=EXPECTED, first_line=10, typed="def f(xs):\n    ", cursor=2), **kw})


def _answers(monkeypatch, **out):
    monkeypatch.setattr(intent, "_writer", lambda solutions=False: (lambda **_: SimpleNamespace(**out)))


def test_the_inputs_name_the_line_the_learner_is_on():
    got = h.hint_inputs(_req())
    assert set(got) == set(FIELDS)
    assert got["line"] == "line 2, still empty"
    assert h.hint_inputs(_req(typed="def f(xs):\n    total =", cursor=2))["line"] == "line 2:     total ="
    assert h.hint_inputs(_req(typed="", cursor=1))["line"] == "line 1, still empty"


def test_what_the_coach_found_and_the_hints_given_go_along():
    got = h.hint_inputs(_req(issues=[{"line": 2, "note": "Starts at one."}], given=["What do you add to?"]))
    assert got["notes"] == "line 2: Starts at one." and got["given"] == "What do you add to?"


def test_three_hints_at_most_and_none_blank(monkeypatch):
    _answers(monkeypatch, state="empty", hints=["a", " ", "b", "c", "d"])
    assert h.code_hint(_req()) == {"result": {"hints": ["a", "b", "c"]}}


def test_a_line_that_is_done_gets_none(monkeypatch):
    _answers(monkeypatch, state="Done", hints=["Well done."])
    assert h.code_hint(_req()) == {"result": {"hints": []}}


def test_a_failed_call_is_a_reason(monkeypatch):
    def broken(**_):
        raise RuntimeError("no")
    monkeypatch.setattr(intent, "_writer", lambda solutions=False: broken)
    assert "reason" in h.code_hint(_req())
