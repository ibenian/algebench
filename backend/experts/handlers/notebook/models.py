"""The wire shapes of the Notebook's three operations (docs/notebook.md §6). Nothing here is stored: the notebook lives
in the browser, which sends each operation only the context it needs, already in words."""
from __future__ import annotations

from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

#: A diagram sent for an animation to reuse, at most this large.
MAX_STRUCTURE_CHARS = 16_000


class _Request(BaseModel):
    model_config = ConfigDict(extra="forbid")


class NotebookQuestionRequest(_Request):
    #: The concepts to explore, one per line (`id: label - definition`).
    scope: str = Field(default="", max_length=8000)
    #: The concept ids the scope names: concepts the answer may assess (others are dropped).
    scope_ids: list[str] = Field(default_factory=list, max_length=200)
    working_context: str = Field(default="", max_length=10000)
    #: Notebook cells the student put in scope (a code snippet, an explanation, a diagram), in full.
    material: str = Field(default="", max_length=12000)
    history: str = Field(default="", max_length=10000)
    progress: str = Field(default="", max_length=6000)
    direction: str = Field(default="", max_length=1000)
    #: The chat's instructions, with the specifics it sees on screen (the lesson step, the code line, the values).
    focus: str = Field(default="", max_length=4000)
    #: What to assess, chosen by the app (src/notebook/objectives.ts): the learning objective, the question pattern,
    #: its one-shot example and quality criterion.
    objective: str = Field(default="", max_length=2000)
    #: `interview`: an established interview problem, talked through in the chat (it comes back as a `free` question).
    kind: Literal["any", "single", "multiple", "free", "code", "next-move", "interview"] = "any"
    #: A Next Move question only: an earlier scenario and the one change to make to it.
    vary: str = Field(default="", max_length=3000)


class NotebookEvaluateRequest(_Request):
    question: str = Field(min_length=1, max_length=8000)
    answer_key: str = Field(default="", max_length=4000)
    #: The assessed concepts, one per line (`id: label`).
    concepts: str = Field(default="", max_length=4000)
    concept_ids: list[str] = Field(default_factory=list, max_length=20)
    response: str = Field(min_length=1, max_length=4000)
    #: An interview question: judged on its conversation (a line a message), with how the student got there.
    interview: bool = False
    conversation: str = Field(default="", max_length=14000)
    #: The question's diagram, for an animation of the mistake to reuse.
    structure: Optional[dict[str, Any]] = None


class NotebookExplainRequest(_Request):
    question: str = Field(min_length=1, max_length=2000)
    form: Literal["explanation", "card"] = "explanation"
    #: The chat's instructions, with the specifics it sees on screen (the lesson step, the code line, the values).
    focus: str = Field(default="", max_length=4000)
    working_context: str = Field(default="", max_length=10000)
    #: Notebook cells the student put in scope, in full.
    material: str = Field(default="", max_length=12000)
    scope: str = Field(default="", max_length=8000)
    scope_ids: list[str] = Field(default_factory=list, max_length=200)
