"""The wire shape of ``POST /api/expert/code_hint``. Nothing here is stored."""
from __future__ import annotations

from typing import Optional

from pydantic import BaseModel, ConfigDict, Field

from backend.experts.alternatives import MAX_ALTERNATIVES, Alternative
from backend.experts.handlers.code_practice.models import MAX_CODE_CHARS, PracticeSection
from backend.experts.modules.code_hint.intent import MAX_HINT
from backend.experts.participants import MAX_STYLE
from backend.live_names import SessionContext


class HintIssue(BaseModel):
    model_config = ConfigDict(extra="ignore")

    line: int = Field(ge=1)
    note: str = Field(max_length=2000)


class CodeHintRequest(SessionContext):
    model_config = ConfigDict(extra="forbid")

    language: str = Field(default="", max_length=40)
    expected: str = Field(min_length=1, max_length=MAX_CODE_CHARS)
    first_line: int = Field(default=1, ge=1)
    #: Allow alternatives: the other solutions accepted beside ``expected``; the hints follow the one that is theirs.
    alternatives: list[Alternative] = Field(default_factory=list, max_length=MAX_ALTERNATIVES)
    solution: str = Field(default="", max_length=300)
    section: Optional[PracticeSection] = None
    typed: str = Field(default="", max_length=MAX_CODE_CHARS)
    #: The line of ``typed`` the learner is on (from 1).
    cursor: int = Field(ge=1, le=10_000)
    #: What the coach found wrong on that line.
    issues: list[HintIssue] = Field(default_factory=list, max_length=40)
    #: Hints given on this line already, before they typed on.
    given: list[str] = Field(default_factory=list, max_length=9)
    #: Let me code: the derivation they are working through, as the client's brief.
    derivation: str = Field(default="", max_length=8000)
    presenter_style: str = Field(default="", max_length=MAX_STYLE)


#: Hints come back in ``given``, so none may be longer than it takes.
assert MAX_HINT <= 2000
