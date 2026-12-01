"""The wire shape of ``POST /api/expert/structure_animation``. Nothing here is stored."""
from __future__ import annotations

from typing import Any, Optional

from pydantic import BaseModel, ConfigDict, Field

#: The lesson's diagram, sent at most this large.
MAX_STRUCTURE_CHARS = 16_000


class StructureAnimationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    #: What to explain with the animation (a walk-through beat's `animate`, or the learner's ask).
    topic: str = Field(min_length=1, max_length=1000)
    #: Where it is explained: the lesson and step, the code, what was just said.
    context: str = Field(default="", max_length=8000)
    #: The code the learner works on: its file name, then its lines numbered (`n: text`); empty when none.
    code: str = Field(default="", max_length=16_000)
    #: The lesson's Structure diagram of the code, when there is one: shapes the animation may reuse.
    structure: Optional[dict[str, Any]] = None
