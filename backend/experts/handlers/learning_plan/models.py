"""The wire shape of ``POST /api/expert/learning_plan``.

The request says what the learner wants to understand, where they are, and
what they already know. It carries no lesson content: the catalog is built on
the server from its own lesson files, so nothing the client sends becomes a
step the model can pick.
"""
from __future__ import annotations

from typing import Annotated, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from backend.experts.learning_context import CONCEPT_ID, MAX_CONTEXT_CONCEPTS, ConceptProgress, GraphCriteria

MAX_TARGET_CHARS = 500
#: Steps of the plan a revision may be about, and answers of the assessment behind it.
MAX_SNAPSHOT_STEPS = 60
MAX_ITEMS = 12

ConceptId = Annotated[str, StringConstraints(pattern=CONCEPT_ID)]
#: A plan step's or objective's id, as the client mints them (a UUID, or an imported plan's own).
PlanId = Annotated[str, StringConstraints(min_length=1, max_length=200)]
#: The client's own checks (``TOKEN`` and ``LESSON_ID`` in src/plan-core.ts):
#: ids are plain tokens; a lesson id is path segments that can't start with a
#: dot, so ``..`` is refused here rather than only failing the catalog lookup.
_ID = Field(default=None, max_length=200, pattern=r"^[A-Za-z0-9_.:\-]+$")
_LESSON = Field(default=None, max_length=200,
                pattern=r"^[A-Za-z0-9_\-][A-Za-z0-9_.\-]*(/[A-Za-z0-9_\-][A-Za-z0-9_.\-]*)*$")


class PlanWhere(BaseModel):
    """Where the learner is now, as the deep-link ids of their view."""

    model_config = ConfigDict(extra="forbid")

    lesson: Optional[str] = _LESSON
    sc: Optional[str] = _ID
    st: Optional[str] = _ID
    pf: Optional[str] = _ID
    ps: Optional[str] = _ID


class Clarification(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str = Field(max_length=500)
    answer: str = Field(max_length=500)


class LearningContextInput(BaseModel):
    """What ``learning_context`` answered, sent back with the learner's progress on the concepts it named."""

    model_config = ConfigDict(extra="forbid")

    criteria: GraphCriteria
    seeds: list[ConceptId] = Field(default_factory=list, max_length=20)
    #: By concept id; a concept without a record has no evidence.
    progress: dict[ConceptId, ConceptProgress] = Field(default_factory=dict, max_length=MAX_CONTEXT_CONCEPTS)


class ObjectiveSnapshot(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: PlanId
    text: str = Field(max_length=600)
    criterion: str = Field(default="", max_length=600)
    concepts: list[ConceptId] = Field(default_factory=list, max_length=20)


class ActivitySnapshot(BaseModel):
    """What a step has the learner do, told apart by ``type`` (``Activity`` in src/plan-core.ts)."""

    model_config = ConfigDict(extra="forbid")

    type: Literal["explain", "assessment", "generative-visual-learning"]
    #: ``explain``: where it points, so a revision doesn't add what is already ahead.
    ref: dict[str, str] = Field(default_factory=dict, max_length=6)


class SubplanSnapshot(BaseModel):
    model_config = ConfigDict(extra="forbid")

    #: Titles of its steps.
    contains: list[str] = Field(default_factory=list, max_length=30)


class StepSnapshot(BaseModel):
    """One step of the plan being revised: enough to reason about, and to refuse a change it may not take.

    As in the plan itself, it is exactly one of an activity and a sub-plan."""

    model_config = ConfigDict(extra="forbid")

    id: PlanId
    title: str = Field(default="", max_length=600)
    why: str = Field(default="", max_length=600)
    state: Literal["todo", "visited", "done", "skipped"]
    activity: Optional[ActivitySnapshot] = None
    subplan: Optional[SubplanSnapshot] = None

    @model_validator(mode="after")
    def _one_of(self):
        if (self.activity is None) == (self.subplan is None):
            raise ValueError("a step has exactly one of activity and subplan")
        return self

    @property
    def ref(self) -> dict[str, str]:
        return self.activity.ref if self.activity else {}

    @property
    def what(self) -> str:
        """What it is, in a word, for the planner to read: the ref says which content (``contentKind`` in the client)."""
        if self.activity is None:
            return "subplan"
        if self.activity.type == "assessment":
            return "assessment"
        if self.activity.type == "generative-visual-learning":
            return "visual"
        ref = self.activity.ref
        return next((kind for key, kind in (("glossary", "glossary"), ("ps", "proofStep"), ("pf", "proof"), ("st", "step"))
                     if ref.get(key)), "scene")


class AnswerItem(BaseModel):
    """One judged answer. ``question`` and ``feedback`` are as the learner saw them; the answer itself is not sent."""

    model_config = ConfigDict(extra="forbid")

    question: str = Field(default="", max_length=1200)
    feedback: str = Field(default="", max_length=1200)
    score: float = Field(ge=0, le=1)
    concepts: list[ConceptId] = Field(default_factory=list, max_length=20)


class AssessmentResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    outcome: Literal["passed", "partial", "failed"]
    score: float = Field(ge=0, le=1)
    criterion: str = Field(default="", max_length=600)
    items: list[AnswerItem] = Field(default_factory=list, max_length=MAX_ITEMS)


class LaterStep(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(default="", max_length=600)
    ref: dict[str, str] = Field(default_factory=dict, max_length=6)


class PlanSnapshot(BaseModel):
    """The plan to revise, as far as a revision needs it, and the assessment that asks for one."""

    model_config = ConfigDict(extra="forbid")

    title: str = Field(default="", max_length=600)
    objectives: list[ObjectiveSnapshot] = Field(default_factory=list, max_length=20)
    steps: list[StepSnapshot] = Field(min_length=1, max_length=MAX_SNAPSHOT_STEPS)
    #: The assessment step; only what comes after it may change.
    checkpoint: PlanId
    assessment: AssessmentResult
    #: For a sub-plan: what the plans around it still have ahead, which must not be added here again.
    later: list[LaterStep] = Field(default_factory=list, max_length=40)
    #: How deep in sub-plans this plan sits (0: the outermost), so a sub-plan added here can still be entered.
    depth: int = Field(default=0, ge=0, le=8)


class LearningPlanRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    #: ``generate`` a plan, or ``revise`` the one in ``plan`` after an assessment.
    operation: Literal["generate", "revise"] = "generate"
    #: What the learner wants to understand, in their words.
    target: str = Field(min_length=1, max_length=MAX_TARGET_CHARS)
    where: PlanWhere = Field(default_factory=PlanWhere)
    #: Titles of what they've already covered (a parent plan's done steps, for a
    #: sub-plan). Bounded again, per item, when rendered.
    known: list[str] = Field(default_factory=list, max_length=60)
    #: Questions this expert asked and the learner's answers.
    clarifications: list[Clarification] = Field(default_factory=list, max_length=4)
    #: Knowledge Graph lookups and the learner's progress. Absent (an older client): the target's words are looked up,
    #: and nothing is claimed about the learner.
    context: Optional[LearningContextInput] = None
    #: ``revise`` only.
    plan: Optional[PlanSnapshot] = None

    @model_validator(mode="after")
    def _plan_to_revise(self):
        if self.operation == "revise" and self.plan is None:
            raise ValueError("revise needs the plan to revise")
        return self
