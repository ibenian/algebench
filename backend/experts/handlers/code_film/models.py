"""The wire shape of ``POST /api/expert/code_film``. The recording stays in the learner's browser: what comes is its
timeline in words, and nothing here is stored."""
from __future__ import annotations

from typing import Literal, Optional

from pydantic import ConfigDict, Field

from backend.experts.alternatives import MAX_ALTERNATIVES, Alternative
from backend.experts.handlers.code_practice.models import MAX_CODE_CHARS, PracticeSection
from backend.experts.participants import MAX_STYLE
from backend.live_names import SessionContext

MAX_TIMELINE = 80_000
MAX_MOMENTS = 240


class CodeFilmRequest(SessionContext):
    model_config = ConfigDict(extra="forbid")

    #: review: the whole session. reply: the learner answered a question asked over the film.
    mode: Literal["review", "reply"] = "review"
    language: str = Field(default="", max_length=40)
    title: str = Field(default="", max_length=200)
    expected: str = Field(min_length=1, max_length=MAX_CODE_CHARS)
    first_line: int = Field(default=1, ge=1)
    #: Allow alternatives: the other solutions accepted beside ``expected``; the session is read by the one that is theirs.
    alternatives: list[Alternative] = Field(default_factory=list, max_length=MAX_ALTERNATIVES)
    solution: str = Field(default="", max_length=300)
    section: Optional[PracticeSection] = None
    #: The editor at the end of the session (review), or at the moment asked about (reply).
    typed: str = Field(default="", max_length=MAX_CODE_CHARS)
    stats: str = Field(default="", max_length=2000)
    #: The session as numbered moments (src/practice-film.ts), and how many there are.
    timeline: str = Field(min_length=1, max_length=MAX_TIMELINE)
    moments: int = Field(default=0, ge=0, le=MAX_MOMENTS)
    question: str = Field(default="", max_length=2000)
    answer: str = Field(default="", max_length=3000)
    #: The learner's style for the presenter, on top of its voice character.
    presenter_style: str = Field(default="", max_length=MAX_STYLE)
