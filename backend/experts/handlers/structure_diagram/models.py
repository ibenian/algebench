"""The wire shape of ``POST /api/expert/structure_diagram``. Nothing here is stored."""
from __future__ import annotations

from typing import Any, Optional

from pydantic import BaseModel, ConfigDict, Field

#: The lesson's diagram, sent at most this large.
MAX_STRUCTURE_CHARS = 16_000


class DiagramKind(BaseModel):
    """A kind of diagram the expert may choose: its name, and the request that says how to draw it."""

    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=80)
    how: str = Field(min_length=1, max_length=2000)


class StructureDiagramRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    #: What the diagram should explain.
    topic: str = Field(min_length=1, max_length=2000)
    #: Where it is shown: the lesson and step, what the learner studies.
    context: str = Field(default="", max_length=8000)
    #: The code the learner works on: its file name, then its lines numbered (`n: text`); empty when none.
    code: str = Field(default="", max_length=16_000)
    #: The lesson's Structure diagram of that code, when there is one: names and shapes to stay consistent with.
    structure: Optional[dict[str, Any]] = None
    #: Kinds of diagram to choose from, when the topic leaves the kind open; empty when it says what to draw.
    kinds: list[DiagramKind] = Field(default_factory=list, max_length=30)
