"""The code-film handler (Game Film): its inputs, routing and cleaning; the LM is stubbed."""
from __future__ import annotations

from types import SimpleNamespace

import pytest
from pydantic import ValidationError

from backend.experts.handlers.code_film import handler as h
from backend.experts.handlers.code_film.models import CodeFilmRequest
from backend.experts.modules.code_assist.canvas import CanvasMark
from backend.experts.modules.code_film import intent
from backend.experts.modules.code_film.signature import REPLY_FIELDS, REVIEW_FIELDS, FilmBeat, FilmComment, FilmPoint, FilmStruggle

EXPECTED = "def f(xs):\n    return sum(xs)"
BASE = dict(language="python", expected=EXPECTED, first_line=10, typed="def f(xs):", timeline="#1 [0:01] Typed 10 characters", moments=4)


def _req(**kw) -> CodeFilmRequest:
    return CodeFilmRequest(**{**BASE, **kw})


def _comment(moment, kind="tip", say="Look.", **kw):
    return FilmComment(moment=moment, kind=kind, say=say, **kw)


def test_inputs_cover_both_signatures():
    assert set(h.review_inputs(_req())) == set(REVIEW_FIELDS)
    assert set(h.reply_inputs(_req(mode="reply"))) == set(REPLY_FIELDS)
    assert "10 | def f(xs):" in h.review_inputs(_req())["expected"]
    assert h.review_inputs(_req(typed=" "))["typed"] == "(empty)"


def test_comments_are_in_film_order_one_a_moment_and_on_moments_there_are():
    got = intent.clean_comments([_comment(3), _comment(1, "Praise"), _comment(3, say="Again."), _comment(9), _comment(0), _comment(2, "shout"),
                                 _comment(4, say=" ")], moments=4)
    assert [(c.moment, c.kind) for c in got] == [(1, "praise"), (2, "tip"), (3, "tip")]


def test_a_pause_is_told_beside_the_moment_after_it_and_a_walk_is_cleaned():
    walk = [FilmBeat(say="Take k = 2.", draw=[CanvasMark(kind="circle", line=1, text="k"), CanvasMark(kind="smudge")])] + [FilmBeat(say=" ")] + [FilmBeat(say="Next.")] * 9
    got = intent.clean_comments([_comment(2, "mistake", walk=walk), _comment(2, "ahead"), _comment(2, "pause"), _comment(2, "tip")], moments=4)
    assert [(c.moment, c.kind) for c in got] == [(2, "pause"), (2, "ahead"), (2, "mistake")]
    assert len(got[2].walk) == intent.MAX_BEATS and [m.kind for m in got[2].walk[0].draw] == ["circle"]


def test_the_film_stops_for_only_so_many_questions():
    got = intent.clean_comments([_comment(k, "question") for k in range(1, 8)], moments=8)
    assert len(got) == intent.MAX_QUESTIONS


def test_a_review_is_cleaned(monkeypatch):
    out = SimpleNamespace(headline=" Solid. ", opening=" Let's watch it. ", summary="You know the sum.", practice=["Type it again.", " "],
                          strengths=[FilmPoint(point="The signature at once", moment=1), FilmPoint(point="Elsewhere", moment=99)],
                          struggles=[FilmStruggle(title="The sum", moment=2, what="Written twice.")] * 9, comments=[_comment(2, select="    sum(xs)\n")])
    monkeypatch.setattr(intent, "_reviewer", lambda solutions=False: (lambda **_: out))
    got = h.code_film(_req())["result"]
    assert got["opening"] == "Let's watch it."
    assert got["headline"] == "Solid." and got["practice"] == ["Type it again."]
    assert [s["moment"] for s in got["strengths"]] == [1, 0], "a moment that isn't there is no moment"
    assert len(got["struggles"]) == intent.MAX_STRUGGLES
    assert got["comments"][0]["select"] == "    sum(xs)", "the code to light keeps its indentation"


def test_a_reply_needs_an_answer_and_reaches_the_learner(monkeypatch):
    assert h.code_film(_req(mode="reply", question="Why?")) == {"reason": h.NO_ANSWER}
    seen = {}
    monkeypatch.setattr(intent, "_replier", lambda solutions=False: (lambda **kw: seen.update(kw) or SimpleNamespace(reply="Good thinking.")))
    assert h.code_film(_req(mode="reply", question="Why?", answer="A guess")) == {"result": {"reply": "Good thinking."}}
    assert seen["answer"] == "A guess" and "def f(xs):" in seen["editor"]


def test_a_failed_call_is_a_reason_not_a_review(monkeypatch):
    def boom(**_):
        raise RuntimeError("down")
    monkeypatch.setattr(intent, "_reviewer", lambda solutions=False: boom)
    monkeypatch.setattr(intent, "_replier", lambda solutions=False: boom)
    assert intent.CALL_FAILED in h.code_film(_req())["reason"]
    assert intent.REPLY_FAILED in h.code_film(_req(mode="reply", question="Why?", answer="x"))["reason"]


def test_the_wire_shape_is_closed():
    with pytest.raises(ValidationError):
        _req(keystrokes=[1])
    with pytest.raises(ValidationError):
        _req(timeline="")
