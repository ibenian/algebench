"""What to look up in the Knowledge Graph for a target. The ``desc``s are prompt surface, written for the model."""
from __future__ import annotations

import dspy
from pydantic import BaseModel, ConfigDict, Field

from backend.knowledge_graph import RELATION_TYPES


class LookupPick(BaseModel):
    model_config = ConfigDict(extra="ignore")

    terms: str = Field(description="one to four short concept names to search for, separated by commas, as a textbook "
                                   "index would list them, e.g. Two-Phase Locking, Deadlock")
    relations: str = Field(default="", description="relation types to follow from what is found, separated by commas; "
                                                   "empty: all")
    direction: str = Field(default="both", description="in: what points AT the concepts found; out: what they point to; "
                                                       "both")
    depth: str = Field(default="1", description="how many relations away to go: 0 (only what is found), 1, 2 or 3")


class GraphLookupSig(dspy.Signature):
    """Decide what to look up in a Knowledge Graph before planning how a
    learner should reach a target.

    The graph holds concepts and authored relations between them. Your lookups
    are run by code, once: you won't see the result or get another try, so cover
    what the planner will need in one to four lookups:

    - the target itself, and the concepts it is made of;
    - what it RESTS ON: relation prerequisite-of, direction in, depth 2;
    - when it helps, what it is contrasted with, used by, or often confused with.

    Search matches words in a concept's name, so give names, not sentences, and
    a synonym when the idea goes by two names. Keep it to this subject: a
    broad term brings in noise.
    """

    target: str = dspy.InputField(desc="what the learner wants to understand")
    where: str = dspy.InputField(desc="the lesson place the learner is at; may be empty")
    focus: str = dspy.InputField(desc="what the lookup is for beyond the target, e.g. what an answer showed they are "
                                      "missing; may be empty")
    nearby: str = dspy.InputField(desc="concept names the graph has near this target or place, to show how it names "
                                       "things; not all it has; may be empty")
    relation_types: str = dspy.InputField(desc="the relation types there are, each with how it reads")

    lookups: list[LookupPick] = dspy.OutputField(desc="one to four lookups")


INPUT_FIELDS = tuple(GraphLookupSig.input_fields)

RELATION_TYPES_TEXT = "\n".join(f"{t}: source {verb} target" for t, (verb, _) in RELATION_TYPES.items())
