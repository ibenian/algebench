"""The wire shape of ``POST /api/expert/animation_suggestions``. Nothing here is stored (the client keeps the answer)."""
from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field


class AnimationSuggestionsRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    #: The code: its file name, then its lines numbered (`n: text`).
    code: str = Field(min_length=1, max_length=16_000)
    #: The lesson's run of it, a frame a line (`frame: line n · what happened`); empty when the step has none.
    trace: str = Field(default="", max_length=8000)
    #: Where it is taught: the lesson, scene and step, the diagram's caption.
    context: str = Field(default="", max_length=4000)
    #: The labels of the suggestions already made (asking for more): the new ones are about something else.
    already: list[str] = Field(default_factory=list, max_length=40)
