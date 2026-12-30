"""The wire shape of ``POST /api/expert/code_practice``.

The client sends the reference code it is showing (a lesson's code file, or the
part of it the learner is typing), the section being typed, and what the learner
typed. Nothing here is stored.
"""
from __future__ import annotations

from typing import Optional

from pydantic import BaseModel, ConfigDict, Field

from backend.experts.alternatives import MAX_ALTERNATIVES, Alternative
from backend.experts.microfeedback import MAX_ACHIEVED, Achieved, VisualContext
from backend.live_names import SessionContext
from backend.experts.participants import Participants

MAX_CODE_CHARS = 12_000


class PracticeSection(BaseModel):
    """The section being typed, in the reference's own line numbers."""

    model_config = ConfigDict(extra="forbid")

    title: str = Field(max_length=200)
    hint: str = Field(default="", max_length=600)
    start: int = Field(ge=1)
    end: int = Field(ge=1)


class LineMatch(BaseModel):
    """How one typed line compares with the reference, by text alone (the client measures it)."""

    model_config = ConfigDict(extra="forbid")

    typed: int = Field(ge=1)
    reference: Optional[int] = Field(default=None, ge=1)
    score: int = Field(ge=0, le=100)


class OpenNote(BaseModel):
    """A remark from the last review, on a line of the code as it was then."""

    model_config = ConfigDict(extra="forbid")

    line: int = Field(ge=1)
    note: str = Field(max_length=400)


class CodePracticeRequest(SessionContext):
    model_config = ConfigDict(extra="forbid")

    language: str = Field(default="", max_length=40)
    #: The reference code, and the line number its first line has in the file.
    expected: str = Field(min_length=1, max_length=MAX_CODE_CHARS)
    first_line: int = Field(default=1, ge=1)
    #: Allow alternatives: the other solutions accepted beside ``expected``; the learner may be writing any one of them.
    alternatives: list[Alternative] = Field(default_factory=list, max_length=MAX_ALTERNATIVES)
    #: The one theirs was last recognised as: an alternative's id, "expected", or empty while none was.
    solution: str = Field(default="", max_length=300)
    section: Optional[PracticeSection] = None
    typed: str = Field(default="", max_length=MAX_CODE_CHARS)
    #: What was typed at the last review, so the coach can speak to what changed since; None on a first review.
    previous: Optional[str] = Field(default=None, max_length=MAX_CODE_CHARS)
    #: The last review's line notes, numbered as in ``previous``: those on lines not touched since are still open.
    open_notes: list[OpenNote] = Field(default_factory=list, max_length=40)
    match: list[LineMatch] = Field(default_factory=list, max_length=400)
    attempts: int = Field(default=0, ge=0, le=1000)
    #: Guide the next step (and how to begin, before anything is typed); off, only review what is typed.
    hints: bool = False
    #: Timed hints: the typed line the learner is on, and the hints already given on it. None: none are wanted.
    cursor: Optional[int] = Field(default=None, ge=1)
    given: list[str] = Field(default_factory=list, max_length=12)
    #: The AI presenter is on: the coach may hand a concept to the chat, to be shown on the view or the scratchpad.
    present: bool = False
    #: Let me code: the authored derivation the learner is working through (src/code-derivations.ts
    #: derivationBrief). The typed code started from its source; ``expected`` is its target.
    derivation: str = Field(default="", max_length=8000)
    #: Microfeedback: the conceptual achievements already celebrated on this code in this session, never celebrated again.
    achieved: list[Achieved] = Field(default_factory=list, max_length=MAX_ACHIEVED)
    #: Visual Cue: the code's structure diagram, its element ids and those revealed already; absent without one.
    visual: Optional[VisualContext] = None
    #: Others the learner invited into the session: they may add a remark after the review, in their roles.
    participants: Participants
    #: What the participants already said on this code (the most recent last, ``speaker: line``): never said again.
    heard: list[str] = Field(default_factory=list, max_length=12)
