"""Inputs -> the coach's review. The one place an LM is called.

Requires DSPy to be configured first (``init_experts()`` / ``configure_dspy()``).
"""
from __future__ import annotations

import logging
import re
from functools import cache

import dspy
from pydantic import BaseModel, ConfigDict, Field

from backend.experts.llm_config import make_adapter, retry_on_parse_error, scoped_lm
from backend.util.model_errors import model_error_message

from backend.experts.microfeedback import Achievement

from .signature import CodePracticeAltSig, CodePracticeSig, LineHints, LineNote, Remark

log = logging.getLogger(__name__)

_DSPY_MARKER = re.compile(r"\[\[\s*##.*?##\s*\]\]")

VERDICTS = ("correct", "close", "partial", "off_track", "empty")
MAX_NOTES = 12

#: A review runs while the learner types: it must come back fast.
_LM = scoped_lm(reasoning_effort="low")

CALL_FAILED = "The coach couldn't review this one. Keep typing and try again."


class CodeReview(BaseModel):
    model_config = ConfigDict(extra="ignore")

    score: int = 0
    verdict: str = "empty"
    commentary: str = ""
    direction: str = ""
    reply: str = ""
    reminder: str = ""
    show: str = ""
    #: A new note asks for a comparison with the reference: the editor's Compare does that, not this review.
    compare: bool = False
    #: The whole block is written and correct (not just the focused section): the client's complete signal.
    complete: bool = False
    line_notes: list[LineNote] = Field(default_factory=list)
    #: Bugs on lines reviewed before that the earlier review missed (the handler adds them to ``line_notes``).
    overlooked: list[LineNote] = Field(default_factory=list)
    #: Microfeedback: conceptual achievements to celebrate on the learner's code (checked by the handler).
    achievements: list[Achievement] = Field(default_factory=list)
    #: What invited participants say after the review, in their roles (checked by the handler).
    remarks: list[Remark] = Field(default_factory=list)
    #: Hints for the lines still to put right or to write, for the client to give in time (checked by the handler).
    line_hints: list[LineHints] = Field(default_factory=list)
    #: Allow alternatives: the solution it was judged by, as the model names it (empty while it fits several), and the lines
    #: of open issues that are no mistake in that one.
    reference: str = ""
    settled: list[int] = Field(default_factory=list)
    #: Set when the CALL failed, so a crash isn't shown as a review.
    error: str = ""


class Coach(dspy.Module):
    def __init__(self, signature=CodePracticeSig):
        super().__init__()
        self.predict = dspy.Predict(signature)

    def forward(self, **inputs):
        with _LM(), dspy.context(adapter=make_adapter()):
            return self.predict(**inputs)


@cache
def _coach(alternatives: bool = False) -> Coach:
    return Coach(CodePracticeAltSig if alternatives else CodePracticeSig)


def _clean(text) -> str:
    return _DSPY_MARKER.sub("", str(text or "")).strip()


def _request(text) -> str:
    """A request to another AI, empty when the model wrote a null for "no request" ("None", "null")."""
    text = _clean(text)
    return "" if text.casefold() in {"none", "null", "n/a"} else text


def review_code(**inputs) -> CodeReview:
    """Ask the model for a review; one more ask if the answer was malformed."""
    try:
        out = retry_on_parse_error(lambda: _coach("alternatives" in inputs)(**inputs), label="code_practice")
    except Exception as e:
        log.exception("code_practice: the model call failed")
        return CodeReview(error=model_error_message(e) or f"{CALL_FAILED} ({type(e).__name__})")
    verdict = _clean(out.verdict).lower().replace(" ", "_")
    try:
        score = int(out.score)
    except (TypeError, ValueError):
        score = 0
    return CodeReview(
        score=max(0, min(100, score)),
        verdict=verdict if verdict in VERDICTS else "partial",
        commentary=_clean(out.commentary),
        direction=_clean(out.direction),
        reply=_clean(out.reply),
        reminder=_clean(out.reminder),
        show=_request(getattr(out, "show", "")),
        compare=getattr(out, "compare", False) is True,
        complete=getattr(out, "complete", False) is True,
        reference=_clean(getattr(out, "reference", "")),
        settled=[n for n in (getattr(out, "settled", None) or []) if isinstance(n, int)],
        line_notes=[n for n in (out.line_notes or []) if isinstance(n, LineNote)][:MAX_NOTES],
        overlooked=[n for n in (getattr(out, "overlooked", None) or []) if isinstance(n, LineNote)][:MAX_NOTES],
        achievements=[a for a in (getattr(out, "achievements", None) or []) if isinstance(a, Achievement)],
        remarks=[r for r in (getattr(out, "remarks", None) or []) if isinstance(r, Remark)],
        line_hints=[n for n in (getattr(out, "line_hints", None) or []) if isinstance(n, LineHints)],
    )
