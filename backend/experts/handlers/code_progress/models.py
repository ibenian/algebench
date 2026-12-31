"""The wire shape of ``POST /api/expert/code_progress``. Nothing here is stored."""
from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field

from backend.experts.handlers.code_practice.models import MAX_CODE_CHARS

MAX_CONCEPTS = 60


class NearConcept(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1, max_length=200)
    label: str = Field(default="", max_length=300)
    category: str = Field(default="", max_length=80)
    #: Steps from what the lesson teaches here (0: that itself).
    hops: int = Field(ge=0, le=10)


class FinishedPart(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(default="", max_length=300)
    from_line: int = Field(ge=1)
    to_line: int = Field(ge=1)


class CodeProgressRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    language: str = Field(default="", max_length=40)
    expected: str = Field(min_length=1, max_length=MAX_CODE_CHARS)
    first_line: int = Field(default=1, ge=1)
    typed: str = Field(default="", max_length=MAX_CODE_CHARS)
    parts: list[FinishedPart] = Field(min_length=1, max_length=60)
    #: How many parts the function has.
    of: int = Field(ge=1, le=200)
    concepts: list[NearConcept] = Field(min_length=1, max_length=MAX_CONCEPTS)
