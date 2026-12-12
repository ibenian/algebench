"""The wire shape of ``POST /api/expert/pseudocode_generation``. Nothing here is stored."""
from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field


class SourceSection(BaseModel):
    """One of the program's sections (codeFiles[].sections), as the lesson defines it."""
    model_config = ConfigDict(extra="ignore")

    id: str = Field(min_length=1, max_length=200)
    title: str = Field(default="", max_length=500)
    #: 1-based, inclusive, on the program's lines.
    from_: int = Field(alias="from")
    to: int
    hint: str = Field(default="", max_length=1000)


class PseudocodeGenerationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    #: The whole program.
    source: str = Field(min_length=1, max_length=40_000)
    #: Its language (python, typescript, lua, …).
    language: str = Field(default="", max_length=40)
    #: Its path in the lesson, for context.
    path: str = Field(default="", max_length=400)
    #: Its sections, when it has any: the pseudocode gets exactly these ids.
    sections: list[SourceSection] = Field(default_factory=list, max_length=200)
    #: Anything else that helps: the lesson, what the code is for.
    context: str = Field(default="", max_length=4000)
