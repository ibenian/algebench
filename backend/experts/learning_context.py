"""What an expert may know about a subject and its learner: a Knowledge Graph
subgraph, with the learner's progress on its concepts.

Shared by any expert (the learning plan today). Two steps, kept apart because
the learner's progress lives in their browser, not here:

1. ``retrieve(criteria, seeds)`` runs the lookups an expert asked for against
   the server's graph (``backend/knowledge_graph.py``). Deterministic, bounded,
   no model.
2. ``LearningContext(subgraph, progress)`` joins it with the progress records
   the browser sent for exactly those concept ids.

The lookups come from ``modules/graph_lookup`` (a model writes them as data) or
from ``default_criteria`` (plain words). The whole graph never reaches a
prompt, nor does the learner's history: only these concepts, as handles
(``C1``…) mapped back to ids here.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Iterable, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from backend.experts.handlers.build_scene.format import _line
from backend.knowledge_graph import (RELATION_TYPES, Concept, KnowledgeIndex, Subgraph, knowledge_index,
                                     relation_text)

#: Concepts one context may hold, and relations shown with them.
MAX_CONTEXT_CONCEPTS = 30
MAX_CONTEXT_RELATIONS = 60
MAX_LOOKUPS = 4
#: Concepts one search term may start a traversal from.
HITS_PER_TERM = 3
MAX_DEFINITION = 160

#: Headings of the two kinds of relations in a prompt (``LearningContext.relations_text``).
FOLLOWED = "Followed from the target to find these concepts:"
AMONG = "Also true between them:"

CONCEPT_ID = r"^[A-Za-z0-9][A-Za-z0-9_.:\-]{0,199}$"


class GraphLookup(BaseModel):
    """One search and the walk from what it finds."""

    model_config = ConfigDict(extra="forbid")

    terms: list[str] = Field(default_factory=list, max_length=6)
    #: Relation types to follow; empty: all.
    relations: list[str] = Field(default_factory=list, max_length=len(RELATION_TYPES))
    direction: Literal["in", "out", "both"] = "both"
    depth: int = Field(default=1, ge=0, le=3)

    @field_validator("terms")
    @classmethod
    def _terms(cls, v):
        return [t for t in (" ".join(str(x).split())[:120] for x in v) if t]

    @field_validator("relations")
    @classmethod
    def _relations(cls, v):
        return [r for r in dict.fromkeys(v) if r in RELATION_TYPES]


class GraphCriteria(BaseModel):
    model_config = ConfigDict(extra="forbid")

    lookups: list[GraphLookup] = Field(default_factory=list, max_length=MAX_LOOKUPS)


def default_criteria(target: str) -> GraphCriteria:
    """Lookups without a model: the target's own words, what rests under them, and what they touch."""
    words = " ".join(target.split())[:120]
    return GraphCriteria(lookups=[
        GraphLookup(terms=[words], relations=["prerequisite-of"], direction="in", depth=2),
        GraphLookup(terms=[words], depth=1)] if words else [])


#: The learner's standing on a concept, as the browser's own bands (``masteryBand`` in
#: src/graph-explorer/mastery.ts) and what each means to an expert. One set of thresholds, kept there.
BANDS: dict[str, str] = {
    "high": "mastered",
    "mid": "partly understood",
    "low": "needs reinforcement",
    "met": "seen but not assessed yet",
    "none": "no evidence yet",
}


class ConceptProgress(BaseModel):
    """One concept's record, reduced to what an expert needs: no answers, no history."""

    model_config = ConfigDict(extra="forbid")

    band: Literal["high", "mid", "low", "met", "none"]
    mastery: Optional[float] = Field(default=None, ge=0, le=1)
    evaluated: int = Field(default=0, ge=0)

    @property
    def standing(self) -> str:
        # A band that claims a score without one is not evidence of anything.
        band = self.band if self.mastery is not None or self.band in ("met", "none") else "met"
        words = BANDS[band]
        if self.mastery is None or band in ("met", "none"):
            return words
        return f"{words} ({round(self.mastery * 100)}%, {self.evaluated} answer{'' if self.evaluated == 1 else 's'})"


def retrieve(criteria: GraphCriteria, seeds: Iterable[str] = (), *, limit: int = MAX_CONTEXT_CONCEPTS,
             index: Optional[KnowledgeIndex] = None) -> Subgraph:
    """The subgraph the lookups find, with every known one of ``seeds`` in it, even past ``limit``.

    ``seeds`` are concepts the caller must have (the result's ``required_ids``); the walks start from what the
    lookups' terms match (its ``seed_ids``). How they share the limit: ``KnowledgeIndex.merge``.
    """
    g = index or knowledge_index()
    walks: list[Subgraph] = []
    for look in criteria.lookups:
        starts = dict.fromkeys(c.id for t in look.terms for c in g.search(t, HITS_PER_TERM))
        walks.append(g.traverse(starts, depth=look.depth, direction=look.direction, types=look.relations or None,
                                limit=limit))
    return g.merge(walks, seeds, limit=limit)


@dataclass
class LearningContext:
    """A subgraph joined with the learner's progress, and the handles a prompt names its concepts by."""

    subgraph: Subgraph = field(default_factory=Subgraph)
    #: By concept id. None: the browser sent none, so nothing is claimed about the learner.
    progress: Optional[dict[str, ConceptProgress]] = None

    def __post_init__(self) -> None:
        self.handles: dict[str, Concept] = {f"C{i}": c for i, c in enumerate(self.subgraph.concepts, 1)}
        self._handle = {c.id: h for h, c in self.handles.items()}

    def handle(self, concept_id: str) -> str:
        return self._handle.get(concept_id, "")

    def standing(self, concept_id: str) -> str:
        if self.progress is None:
            return "unknown"
        p = self.progress.get(concept_id)
        return p.standing if p else BANDS["none"]

    def ids(self, text: str) -> list[str]:
        """The concepts a model named (``"C1, C4"``), as ids; anything else in there is dropped."""
        found = (self.handles.get(x.strip(" `'\"[]().").upper()) for x in str(text or "").replace(";", ",").split(","))
        return list(dict.fromkeys(c.id for c in found if c))

    def concepts_text(self, taught=lambda c: "") -> str:
        """One line per concept: handle, name, the learner's standing, definition, and where it is taught
        (``taught``, in the caller's own handles)."""
        lines = []
        for h, c in self.handles.items():
            at = taught(c)
            lines.append(_line(f"{h} {c.label}" + (f" [{c.category}]" if c.category else "")
                               + f" | learner: {self.standing(c.id)}"
                               + (f" | taught at {at}" if at else "")
                               + (f" | {_short(c.definition)}" if c.definition else ""), 500))
        return "\n".join(lines)

    def relations_text(self) -> str:
        """One line per relation: those the search followed to find these concepts, then the others among them."""
        led = set(self.subgraph.traversed_relation_keys)
        # Prerequisites first: they order a path, and must survive the cap. Then what the search followed.
        rels = sorted(self.subgraph.relations, key=lambda r: (r.type != "prerequisite-of", r.key not in led))
        shown = rels[:MAX_CONTEXT_RELATIONS]
        lines: list[str] = []
        for title, group in ((FOLLOWED, [r for r in shown if r.key in led]), (AMONG, [r for r in shown if r.key not in led])):
            if group and led:   # nothing was followed: nothing to tell apart
                lines.append(title)
            lines += [_line(relation_text(r, lambda i: self.handle(i)), 240) for r in group]
        if len(rels) > MAX_CONTEXT_RELATIONS:
            lines.append(f"… (+{len(rels) - MAX_CONTEXT_RELATIONS} more)")
        return "\n".join(lines)


def _short(text: str) -> str:
    return text if len(text) <= MAX_DEFINITION else text[:MAX_DEFINITION].rsplit(" ", 1)[0] + "…"
