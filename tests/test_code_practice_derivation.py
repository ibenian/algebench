"""Let me code: the coach's review is told the derivation the learner is working through (in its section input)."""

from backend.experts.handlers.code_practice.handler import render_inputs
from backend.experts.handlers.code_practice.models import CodePracticeRequest


def _req(**kw):
    return CodePracticeRequest(**{**dict(language="python", expected="def g(n):\n    return n", typed="def f(n):\n    return n"), **kw})


def test_no_derivation_leaves_the_section_alone():
    assert render_inputs(_req())["section"] == ""


def test_derivation_is_added_to_the_section():
    s = render_inputs(_req(derivation="Derivation: memo\n1. LEAP: spot repeats"))["section"]
    assert s.startswith("DERIVATION EXERCISE") and s.endswith("1. LEAP: spot repeats")
    s = render_inputs(_req(derivation="Derivation: memo", section={"title": "Base", "start": 1, "end": 2}))["section"]
    assert s.startswith("title: Base") and "DERIVATION EXERCISE" in s
