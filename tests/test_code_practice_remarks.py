"""Participants in the coach review: who is invited reaches the coach, and their remarks are held to the rules."""
from __future__ import annotations

import random

from backend.experts.handlers.code_practice import handler as h
from backend.experts.handlers.code_practice.models import CodePracticeRequest
from backend.experts.modules.code_practice.intent import CodeReview
from backend.experts.modules.code_practice.signature import Remark
from backend.experts.participants import chip_in_cue

EXPECTED = "def f(n):\n    total = 0\n    for i in range(n):\n        total += i\n    return total"
SKEPTIC = {"id": "skeptic", "role": "skeptic", "name": "Skeptic"}
STUDENT = {"id": "student", "role": "curious_student", "name": "Curious Student"}


def _req(**kw) -> CodePracticeRequest:
    return CodePracticeRequest(**{**dict(language="python", expected=EXPECTED, typed="def f(n):\n    total = 0"), **kw})


def _run(monkeypatch, remarks, **kw):
    seen = {}
    monkeypatch.setattr(h, "review_code", lambda **inputs: seen.update(inputs) or CodeReview(
        score=50, verdict="partial", commentary="c", remarks=list(remarks)))
    return h.code_practice(_req(**kw))["result"]["remarks"], seen


def test_without_participants_the_coach_is_told_none_and_no_remark_is_kept(monkeypatch):
    out, seen = _run(monkeypatch, [Remark(speaker="skeptic", say="What if n is 0?")])
    assert seen["participants"] == ""
    assert out == []


def test_the_invited_are_briefed_and_their_remark_kept(monkeypatch):
    out, seen = _run(monkeypatch, [Remark(speaker="skeptic", say="  What if n is 0?  ")], participants=[SKEPTIC])
    assert seen["participants"].startswith("skeptic: Skeptic (")
    assert out == [{"speaker": "skeptic", "say": "What if n is 0?"}]


def test_unknown_or_repeated_speakers_and_empty_lines_are_dropped_at_most_two(monkeypatch):
    found = [Remark(speaker="Presenter", say="mine"), Remark(speaker="skeptic", say="one"), Remark(speaker="skeptic", say="again"),
             Remark(speaker="student", say=" "), Remark(speaker="`student`", say="why?"), Remark(speaker="ghost", say="boo")]
    out, _ = _run(monkeypatch, found, participants=[SKEPTIC, STUDENT])
    assert out == [{"speaker": "skeptic", "say": "one"}, {"speaker": "student", "say": "why?"}]


def test_the_chip_in_nudge_asks_for_a_remark_not_a_step():
    cast = _req(participants=[SKEPTIC]).participants
    cues = [chip_in_cue(cast, rnd=random.Random(seed), as_what="a remark, its id as `speaker`") for seed in range(20)]
    assert any(cues) and all("a remark, its id as `speaker`" in c for c in cues if c)


def test_what_they_said_before_is_told_so_it_is_not_said_again(monkeypatch):
    _, seen = _run(monkeypatch, [], participants=[SKEPTIC], heard=["skeptic: What if two days are equally warm?"])
    assert "Already said by them" in seen["participants"]
    assert "skeptic: What if two days are equally warm?" in seen["participants"]
