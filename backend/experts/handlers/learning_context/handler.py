"""``POST /api/expert/learning_context``: the first half of a personalized expert request.

A model writes the lookups, code runs them, and the reply names the concepts
found: ``{"result": {"criteria": {...}, "concepts": [ids]}}``. The browser then
asks its real question (``learning_plan``, say) with these criteria and the
learner's progress on exactly these concepts. The server keeps nothing between
the two: the second request runs the same criteria again, which costs no model
call and is validated like any input.
"""
from __future__ import annotations

import logging

from pydantic import BaseModel, ConfigDict, Field

from backend.experts.handlers.learning_plan.catalog import catalog_for, words
from backend.experts.handlers.learning_plan.format import _flat, format_where
from backend.experts.handlers.learning_plan.models import MAX_TARGET_CHARS, ConceptId, PlanWhere
from backend.experts.learning_context import retrieve
from backend.experts.modules.graph_lookup.intent import propose_lookups
from backend.experts.registry import register_handler
from backend.knowledge_graph import knowledge_index

log = logging.getLogger(__name__)

#: Concept names shown to the model, so it names things as the graph does.
MAX_NEARBY = 40


class LearningContextRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    target: str = Field(min_length=1, max_length=MAX_TARGET_CHARS)
    where: PlanWhere = Field(default_factory=PlanWhere)
    #: What it is for beyond the target (what an assessment showed).
    focus: str = Field(default="", max_length=2000)
    #: Concepts that must be in it whatever the lookups find.
    seeds: list[ConceptId] = Field(default_factory=list, max_length=20)


def _nearby(target: str, seeds: list[str]) -> list[str]:
    """Names the graph has for the target's words and around the seeds."""
    g = knowledge_index()
    found = dict.fromkeys(g.concepts[s].label for s in seeds if s in g.concepts)
    for w in sorted(words(target, 4), key=len, reverse=True):
        found.update(dict.fromkeys(c.label for c in g.search(w, 8)))
    return list(found)[:MAX_NEARBY]


@register_handler("learning_context", request_model=LearningContextRequest)
def learning_context(req: LearningContextRequest) -> dict:
    if not knowledge_index().concepts:
        return {"result": {"criteria": {"lookups": []}, "concepts": []}}
    cat = catalog_for(req.where.lesson) if req.where.lesson else None
    criteria = propose_lookups(
        target=_flat(req.target, MAX_TARGET_CHARS), where=format_where(req, [cat]) if cat else "",
        focus=_flat(req.focus, 1500), nearby="\n".join(_flat(n, 120) for n in _nearby(req.target, req.seeds)))
    sub = retrieve(criteria, req.seeds)
    log.info("[learning_context] %r: %s -> %d concepts, %d relations", req.target[:120],
             [(x.terms, x.direction, x.depth) for x in criteria.lookups], len(sub.concepts), len(sub.relations))
    return {"result": {"criteria": criteria.model_dump(), "concepts": sub.ids}}
