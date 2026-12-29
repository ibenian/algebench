"""A session's timeline -> its review, or a reply on one moment. The one place an LM is called.

Requires DSPy to be configured first (``init_experts()`` / ``configure_dspy()``).
"""
from __future__ import annotations

import logging
from functools import cache

import dspy
from pydantic import BaseModel, Field

from backend.experts.alternatives import with_solutions
from backend.experts.llm_config import make_adapter, retry_on_parse_error, scoped_lm
from backend.experts.modules.code_assist.intent import _clean
from backend.util.model_errors import model_error_message

from .signature import CodeFilmSig, FilmComment, FilmPoint, FilmReplySig, FilmStruggle

log = logging.getLogger(__name__)

KINDS = ("praise", "mistake", "thinking", "tip", "question")
MAX_STRENGTHS, MAX_STRUGGLES, MAX_PRACTICE, MAX_COMMENTS, MAX_QUESTIONS = 4, 5, 4, 16, 3

#: The review reads a whole session and is worth a wait; a reply is part of a conversation.
_REVIEW_LM = scoped_lm(reasoning_effort="medium")
_REPLY_LM = scoped_lm(reasoning_effort="low")

CALL_FAILED = "I couldn't go over the film this time. Try again."
REPLY_FAILED = "I couldn't answer that this time."

#: Allow alternatives: what it means for reading a session.
SOLUTIONS = "Judge the session by the solution their code follows. A change of approach along the way is a decision to talk about, not a mistake in itself."


class FilmReview(BaseModel):
    headline: str = ""
    summary: str = ""
    strengths: list[FilmPoint] = Field(default_factory=list)
    struggles: list[FilmStruggle] = Field(default_factory=list)
    practice: list[str] = Field(default_factory=list)
    comments: list[FilmComment] = Field(default_factory=list)
    #: Set when the CALL failed, so a crash isn't shown as a review.
    error: str = ""


class _Predict(dspy.Module):
    def __init__(self, sig, lm):
        super().__init__()
        self.predict = dspy.Predict(sig)
        self.lm = lm

    def forward(self, **inputs):
        with self.lm(), dspy.context(adapter=make_adapter(restore_first_header=True)):
            return self.predict(**inputs)


@cache
def _reviewer(solutions: bool = False) -> _Predict:
    return _Predict(with_solutions(CodeFilmSig, context=SOLUTIONS) if solutions else CodeFilmSig, _REVIEW_LM)


@cache
def _replier(solutions: bool = False) -> _Predict:
    return _Predict(with_solutions(FilmReplySig, context=SOLUTIONS) if solutions else FilmReplySig, _REPLY_LM)


def _tidy(item: BaseModel) -> dict:
    return {k: v if k == "select" else _clean(v) for k, v in item if isinstance(v, str)}


def clean_comments(comments, moments: int) -> list[FilmComment]:
    """In the film's order, one a moment, on moments there are; a question past the last allowed is dropped."""
    out: dict[int, FilmComment] = {}
    questions = 0
    for c in sorted((c for c in comments or [] if 1 <= c.moment <= moments), key=lambda c: c.moment):
        kind = _clean(c.kind).lower().strip('"')
        kind = kind if kind in KINDS else "tip"
        say = _clean(c.say)
        if not say or c.moment in out or (kind == "question" and questions >= MAX_QUESTIONS):
            continue
        questions += kind == "question"
        out[c.moment] = FilmComment(moment=c.moment, kind=kind, say=say, select=str(c.select or "").strip("\n"))
    return list(out.values())[:MAX_COMMENTS]


def review_film(moments: int, **inputs) -> FilmReview:
    """The review of a session of ``moments`` moments; one more ask if the answer was malformed."""
    try:
        out = retry_on_parse_error(lambda: _reviewer("alternatives" in inputs)(**inputs), label="code_film")
    except Exception as e:
        log.exception("code_film: the review call failed")
        return FilmReview(error=model_error_message(e) or f"{CALL_FAILED} ({type(e).__name__})")

    def placed(items, most):
        kept = [i.model_copy(update={**_tidy(i), "moment": i.moment if 1 <= i.moment <= moments else 0}) for i in items or []]
        return kept[:most]

    return FilmReview(
        headline=_clean(out.headline), summary=_clean(out.summary),
        strengths=[p for p in placed(out.strengths, MAX_STRENGTHS) if p.point],
        struggles=[s for s in placed(out.struggles, MAX_STRUGGLES) if s.title or s.what],
        practice=[p for p in map(_clean, out.practice or []) if p][:MAX_PRACTICE],
        comments=clean_comments(out.comments, moments))


def reply_to(**inputs) -> tuple[str, str]:
    """The coach's reply to what the learner said they were thinking, or why there is none: ``(reply, error)``."""
    try:
        out = retry_on_parse_error(lambda: _replier("alternatives" in inputs)(**inputs), label="code_film")
    except Exception as e:
        log.exception("code_film: the reply call failed")
        return "", model_error_message(e) or f"{REPLY_FAILED} ({type(e).__name__})"
    reply = _clean(out.reply)
    return reply, "" if reply else REPLY_FAILED
