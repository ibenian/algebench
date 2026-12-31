"""The wire shape of ``POST /api/expert/pseudocode_generation``. Nothing here is stored."""
from __future__ import annotations

from typing import Any, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator


class SourceSection(BaseModel):
    """One of the program's sections (codeFiles[].sections), as the lesson defines it."""
    model_config = ConfigDict(extra="ignore")

    id: str = Field(min_length=1, max_length=200)
    title: str = Field(default="", max_length=500)
    #: 1-based, inclusive, on the program's lines.
    from_: int = Field(alias="from")
    to: int
    hint: str = Field(default="", max_length=1000)


class SourceAnnotation(BaseModel):
    """One of the program's hover notes (codeFiles[].annotations): what its names mean, to stay consistent with."""
    model_config = ConfigDict(extra="ignore")

    name: str = Field(default="", max_length=200)
    line: Optional[int] = None
    endLine: Optional[int] = None
    text: str = Field(default="", max_length=2000)
    #: A function's: what each parameter is, by name, and what it returns.
    args: dict[str, str] = Field(default_factory=dict)
    returns: str = Field(default="", max_length=2000)
    concepts: Optional[dict[str, Any]] = None


#: Programs in one request: a lesson's alternatives to one problem, at most.
MAX_PROGRAMS = 8


class Program(BaseModel):
    model_config = ConfigDict(extra="forbid")

    #: The whole program.
    source: str = Field(min_length=1, max_length=40_000)
    #: Its language (python, typescript, lua, …); ``proof`` for a proof, told as text.
    language: str = Field(default="", max_length=40)
    #: Its path in the lesson, for context.
    path: str = Field(default="", max_length=400)
    #: Its sections, when it has any: the pseudocode gets exactly these ids.
    sections: list[SourceSection] = Field(default_factory=list, max_length=200)
    #: Its hover notes, when it has any: the pseudocode's own notes stay consistent with them.
    annotations: list[SourceAnnotation] = Field(default_factory=list, max_length=300)
    #: Anything else that helps: the lesson, what the code is for.
    context: str = Field(default="", max_length=4000)


class PseudocodeGenerationRequest(Program):
    """One program, or several (``programs``) written in one call; or one written again (``current``)."""
    source: str = Field(default="", max_length=40_000)
    programs: list[Program] = Field(default_factory=list, max_length=MAX_PROGRAMS)
    #: Regenerating: the pseudocode there is now, and what the learner wants different (may be empty). One program only.
    current: str = Field(default="", max_length=40_000)
    instructions: str = Field(default="", max_length=1000)

    @model_validator(mode="after")
    def _one_or_several(self):
        if bool(self.source) == bool(self.programs):
            raise ValueError("give one program's source, or programs")
        if self.programs and self.current or self.instructions.strip() and not self.current.strip():
            raise ValueError("instructions go with the current pseudocode of one program")
        if any(p.language.strip().lower() == "proof" for p in self.programs):
            raise ValueError("a proof is written on its own, not among programs")
        return self
