"""Target -> graph lookups. One model call; anything wrong with it falls back to plain words, so a plan never waits
on this step failing."""
from __future__ import annotations

import logging
import re
from functools import cache

import dspy

from backend.experts.learning_context import GraphCriteria, GraphLookup, MAX_LOOKUPS, default_criteria
from backend.experts.llm_config import make_adapter, scoped_lm

from .signature import GraphLookupSig, LookupPick, RELATION_TYPES_TEXT

log = logging.getLogger(__name__)

#: Naming a few concepts needs no thinking.
_LM = scoped_lm(reasoning_effort="disable")


class Lookups(dspy.Module):
    def __init__(self):
        super().__init__()
        self.predict = dspy.Predict(GraphLookupSig)

    def forward(self, **inputs):
        with _LM(), dspy.context(adapter=make_adapter(line_oriented=True)):
            return self.predict(**inputs)


@cache
def _lookups() -> Lookups:
    return Lookups()


def _list(text: str, n: int) -> list[str]:
    """Split at commas, but not inside a name such as "Race Condition (Read, Decide, Write)"."""
    return [x for x in (p.strip(" `'\"[]") for p in re.split(r"[,;](?![^()]*\))", text or "")) if x][:n]


def read_lookups(picks) -> GraphCriteria:
    """The model's lookups as criteria: unknown relations dropped, numbers bounded, never an error."""
    out = []
    for p in picks or []:
        terms = _list(p.terms, 6) if isinstance(p, LookupPick) else []
        if not terms:
            continue
        direction = p.direction.strip().lower()
        depth = re.search(r"\d", p.depth)
        out.append(GraphLookup(terms=terms, relations=[r.lower() for r in _list(p.relations, 9)],
                               direction=direction if direction in ("in", "out", "both") else "both",
                               depth=min(3, int(depth.group())) if depth else 1))
    return GraphCriteria(lookups=out[:MAX_LOOKUPS])


def propose_lookups(*, target: str, where: str = "", focus: str = "", nearby: str = "") -> GraphCriteria:
    try:
        out = _lookups()(target=target, where=where, focus=focus, nearby=nearby, relation_types=RELATION_TYPES_TEXT)
        criteria = read_lookups(out.lookups)
    except Exception as e:  # noqa: BLE001 — the plan goes on without it
        log.warning("graph_lookup: the model call failed (%s); searching the target's words", type(e).__name__)
        return default_criteria(target)
    return criteria if criteria.lookups else default_criteria(target)
