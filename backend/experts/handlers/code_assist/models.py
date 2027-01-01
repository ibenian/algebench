"""The wire shape of ``POST /api/expert/code_assist``.

The client sends the reference code the learner is typing, the section they are on, what they typed, and how much
help they asked for. Nothing here is stored.
"""
from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator

from backend.experts.alternatives import MAX_ALTERNATIVES, Alternative
from backend.experts.microfeedback import MAX_ACHIEVED, Achieved, VisualContext
from backend.live_names import SessionContext
from backend.experts.participants import MAX_STYLE, Participants

from backend.experts.handlers.code_practice.models import MAX_CODE_CHARS, OpenNote, PracticeSection


class DerivationState(BaseModel):
    """The code an authored derivation has reached after one of its steps (the last one's is its target)."""

    model_config = ConfigDict(extra="forbid")

    step: int = Field(ge=1, le=40)
    code: str = Field(min_length=1, max_length=MAX_CODE_CHARS)


class CodeAssistRequest(SessionContext):
    model_config = ConfigDict(extra="forbid")

    language: str = Field(default="", max_length=40)
    #: The reference code, and the line number its first line has in the file.
    expected: str = Field(min_length=1, max_length=MAX_CODE_CHARS)
    first_line: int = Field(default=1, ge=1)
    #: Allow alternatives: the other solutions accepted beside ``expected``; help follows the one that is theirs.
    alternatives: list[Alternative] = Field(default_factory=list, max_length=MAX_ALTERNATIVES)
    #: The one theirs was last recognised as: an alternative's id, "expected", or empty while none was.
    solution: str = Field(default="", max_length=300)
    section: Optional[PracticeSection] = None
    typed: str = Field(default="", max_length=MAX_CODE_CHARS)
    #: The coach's open remarks on the typed code (its line notes), numbered as in ``typed``.
    issues: list[OpenNote] = Field(default_factory=list, max_length=40)
    #: The next logical piece, the rest of the section, the rest of the block, only fixes to what is typed, or what
    #: the learner asked for in ``request``.
    scope: Literal["next", "section", "all", "fix", "narrate", "pair", "ask", "candidate", "think", "debug", "plant", "hunt", "lines", "voice"] = "next"
    #: Bug hunt: the bug the assistant planted (the line and what it does wrong), kept by the client, never shown.
    secret: str = Field(default="", max_length=600)
    #: Bug hunt: how many hints the learner has had so far.
    hints: int = Field(default=0, ge=0, le=50)
    #: The learner's own words: what "ask" does, or how to go about another scope. With "voice", the live voice's
    #: instruction, which may be longer (see ``_length``).
    request: str = Field(default="", max_length=2500)
    #: What went wrong on this code so far, in words (src/practice-slips.ts), for a request about what to work on.
    record: str = Field(default="", max_length=6000)
    #: An authored code derivation, as the client's brief (src/code-derivations.ts derivationBrief): the editor
    #: started from its source and ``expected`` is its target. With "all" (Code it) the assistant transforms one into
    #: the other along the steps; with any other scope (Let me code) the learner is doing that, and help follows the
    #: derivation step they are on.
    derivation: str = Field(default="", max_length=8000)
    #: Code it: the derivation's authored states, in order, ending at ``expected``. With them the change is cut into
    #: moves of one place each (see ``moves.py``) and every step's code is one move: the assistant only talks.
    derivation_states: list[DerivationState] = Field(default_factory=list, max_length=40)
    #: The line of ``typed`` the learner's cursor is on (from 1); 0 when not known.
    cursor: int = Field(default=0, ge=0, le=10_000)
    #: How much a pairing turn helps: starts lines and hints plainly, points without writing, only asks, or only warns.
    hint_level: Literal["direct", "point", "question", "vague"] = "direct"
    #: Pairing: what the assistant just said to the learner, so that ``request`` can be read as a reply to it.
    last_said: str = Field(default="", max_length=600)
    #: The last few exchanges on this block, oldest first, so that "yeah, but draw it" has something to refer to.
    recent_turns: str = Field(default="", max_length=3000)
    #: Focus mode: the assistant can draw on the code (its code canvas).
    canvas: bool = False
    #: What is on the code canvas now, each by its name, one line each.
    canvas_marks: list[str] = Field(default_factory=list, max_length=40)
    #: The code's structure diagram by its shapes (structure/animation-present.ts structureSummary),
    #: for an animation to reuse; the animation expert gets the diagram itself.
    structure: str = Field(default="", max_length=4000)
    #: The AI presenter is on: an idea can be handed to the chat, to show on the scene or its scratchpad.
    present: bool = False
    #: Invited participants (Critic, Skeptic, ...): in a presenting scope (see ``handler.SHARED_SCOPES``) the turn
    #: writes their lines too, each step naming its speaker. None: the assistant alone, exactly as before.
    participants: Participants
    #: The presenter's style as the learner wrote it ("feels a bit grumpy today"), on top of its voice character.
    presenter_style: str = Field(default="", max_length=MAX_STYLE)
    #: Pairing: the conceptual achievements already celebrated on this code (microfeedback), never celebrated again.
    achieved: list[Achieved] = Field(default_factory=list, max_length=MAX_ACHIEVED)
    #: Pairing, Visual Cue: the code's structure diagram, its element ids and those revealed already; absent without one.
    visual: Optional[VisualContext] = None

    @model_validator(mode="after")
    def _length(self) -> "CodeAssistRequest":
        if self.scope != "voice" and len(self.request) > 600:
            raise ValueError("request is at most 600 characters")
        return self
