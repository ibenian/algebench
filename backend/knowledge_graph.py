"""The global Knowledge Graph on the server: search, traversal, subgraphs.

A query layer over the lessons' authored ``knowledgeGraph`` blocks (the same
ones ``/api/knowledge-graph`` serves), for any expert that needs concepts and
how they relate. It holds no state of its own beyond an index: concepts by id,
relations by id, and the relations leaving and entering each concept, so a
traversal touches only the concepts it reaches. The browser keeps the same
indexes for its own view (``src/graph-explorer/graph-engine.ts``), and the two
agree on what a concept is:

* identity is the authored ``id``: the same id in two lessons is one concept;
* the first definition and label win, lesson references add up;
* a malformed entry is dropped, never the lesson.

The index is rebuilt only when a lesson's block changed. Its source is
registered by the server (``set_source``), which already parses every lesson
once; tests give their own.

Concept ids never reach a model as paths or links: callers render what they
need (``experts/learning_context.py``).
"""
from __future__ import annotations

import re
import threading
from collections import deque
from dataclasses import dataclass, field
from typing import Callable, Iterable, Literal, Optional

Direction = Literal["in", "out", "both"]

#: "source <verb> target", and how it reads from the target's side.
#: Twin of RELATION_TYPES in src/graph-explorer/knowledge-model.ts (a test holds them together).
RELATION_TYPES: dict[str, tuple[str, str]] = {
    "prerequisite-of": ("is a prerequisite of", "requires"),
    "specializes": ("specializes", "is generalized by"),
    "part-of": ("is part of", "has part"),
    "uses": ("uses", "is used by"),
    "maintains": ("maintains", "is maintained by"),
    "solves": ("solves", "is solved by"),
    "analyzed-by": ("is analyzed by", "analyzes"),
    "measured-by": ("is measured by", "measures"),
    "related-to": ("is related to", "is related to"),
}

#: Ceilings no caller can raise, whatever limits it asks for.
MAX_DEPTH = 4
MAX_CONCEPTS = 120
MAX_HITS = 25

_ID = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.:\-]{0,199}$")
_TYPE = re.compile(r"^[a-z][a-z0-9-]{0,47}$")
_WORD = re.compile(r"[a-z0-9]+")


@dataclass(frozen=True)
class Place:
    """Where a concept is taught: scene and step positions, 0-based (step -1: the scene itself)."""

    lesson: str
    scene: int
    step: int = -1
    label: str = ""


@dataclass
class Concept:
    id: str
    label: str
    category: str = ""
    definition: str = ""
    glossary: str = ""
    places: list[Place] = field(default_factory=list)
    #: Every lesson that names it, with or without a place.
    lessons: list[str] = field(default_factory=list)


@dataclass(frozen=True)
class Relation:
    source: str
    type: str
    target: str
    description: str = ""

    @property
    def key(self) -> tuple[str, str, str]:
        return (self.source, self.type, self.target)


@dataclass
class Subgraph:
    """Concepts in the order they were reached, and every relation among them."""

    concepts: list[Concept] = field(default_factory=list)
    relations: list[Relation] = field(default_factory=list)
    #: Hops from the nearest start, per concept id. In a merged subgraph, a required concept no walk reached has none.
    depth: dict[str, int] = field(default_factory=dict)
    #: A limit cut the traversal short: there was more.
    truncated: bool = False
    #: Concepts a traversal started from. Empty when nothing was walked.
    seed_ids: list[str] = field(default_factory=list)
    #: ``Relation.key`` of each relation that led a traversal to a concept it hadn't met, in that order. The other
    #: ``relations`` are context: they join two concepts found some other way.
    traversed_relation_keys: list[tuple[str, str, str]] = field(default_factory=list)
    #: Concepts the caller demanded (``merge``), whatever was found. Not where a walk started, unless one did.
    required_ids: list[str] = field(default_factory=list)

    @property
    def ids(self) -> list[str]:
        return [c.id for c in self.concepts]


def _text(v, cap: int = 4000) -> str:
    return " ".join(v.split())[:cap] if isinstance(v, str) else ""


def _norm(text: str) -> str:
    """Lowercased words: "Two-Phase Locking", "two phase locking" and an id's "two-phase-locking" are the same."""
    return " ".join(_WORD.findall(text.lower()))


class KnowledgeIndex:
    """One built graph. Immutable once built: share it freely between requests."""

    def __init__(self) -> None:
        self.concepts: dict[str, Concept] = {}
        self.relations: dict[tuple, Relation] = {}
        self.out: dict[str, list[Relation]] = {}
        self.into: dict[str, list[Relation]] = {}
        self._search: dict[str, tuple[str, str]] = {}

    # ---- building ----

    @classmethod
    def build(cls, lessons: Iterable[dict]) -> "KnowledgeIndex":
        """From ``{"id", "knowledgeGraph", "glossary"}`` records (``list_lesson_knowledge_graphs``)."""
        g = cls()
        lessons = [x for x in lessons if isinstance(x, dict) and isinstance(x.get("knowledgeGraph"), dict)]
        # Concepts of every lesson first: a relation may join concepts two lessons define.
        for x in lessons:
            g._add_concepts(x)
        for x in lessons:
            g._add_relations(x["knowledgeGraph"].get("relations"))
        for c in g.concepts.values():
            g._search[c.id] = (_norm(c.label), _norm(f"{c.label} {c.id} {c.category} {c.glossary}"))
        return g

    def _add_concepts(self, lesson: dict) -> None:
        raw, lid = lesson["knowledgeGraph"].get("concepts"), str(lesson.get("id") or "")
        glossary = lesson.get("glossary") if isinstance(lesson.get("glossary"), dict) else {}
        for r in raw if isinstance(raw, list) else []:
            if not isinstance(r, dict) or not isinstance(r.get("id"), str) or not _ID.match(r["id"]) or not _text(r.get("label")):
                continue
            c = self.concepts.setdefault(r["id"], Concept(r["id"], _text(r["label"], 200)))
            key = _text(r.get("glossary"), 200)
            entry = glossary.get(key) if key else None
            c.definition = c.definition or _text(r.get("definition")) or _text((entry or {}).get("markdown"))
            c.category = c.category or _text(r.get("category"), 80)
            c.glossary = c.glossary or key
            if lid and lid not in c.lessons:
                c.lessons.append(lid)
            for p in r.get("refs") if isinstance(r.get("refs"), list) else []:
                if not isinstance(p, dict):
                    continue
                scene, step = p.get("scene"), p.get("step", -1)
                if type(scene) is not int or type(step) is not int or scene < 0 or step < -1:
                    continue
                if not any((q.lesson, q.scene, q.step) == (lid, scene, step) for q in c.places):
                    c.places.append(Place(lid, scene, step, _text(p.get("label"), 200)))

    def _add_relations(self, raw) -> None:
        for r in raw if isinstance(raw, list) else []:
            if not isinstance(r, dict):
                continue
            s, t, k = r.get("source"), r.get("target"), r.get("type")
            if s not in self.concepts or t not in self.concepts or s == t or not isinstance(k, str) or not _TYPE.match(k):
                continue   # relations never create concepts
            if (s, k, t) in self.relations:
                continue
            rel = Relation(s, k, t, _text(r.get("description"), 1000))
            self.relations[rel.key] = rel
            self.out.setdefault(s, []).append(rel)
            self.into.setdefault(t, []).append(rel)

    # ---- lookups ----

    def get(self, concept_id: str) -> Optional[Concept]:
        return self.concepts.get(concept_id)

    def search(self, query: str, limit: int = 8) -> list[Concept]:
        """Concepts whose name, id, category or glossary term holds ``query``; then, when nothing holds it whole,
        those holding every word of it. Names that start with it come first, then shorter names (closer to it)."""
        q = _norm(query)
        if not q:
            return []
        limit = max(1, min(limit, MAX_HITS))
        qwords = set(q.split())

        def rank(cid: str) -> Optional[tuple]:
            label, text = self._search[cid]
            if label == q:
                return (0, 0, cid)
            at = f" {text} ".find(f" {q}")   # from a word's start: "lock" finds "locking", not "block"
            if at >= 0:
                return (1 if label.startswith(q) else 2, len(label), cid)
            return (3, len(label), cid) if qwords <= set(text.split()) else None

        hits = sorted((r, cid) for cid in self._search if (r := rank(cid)) is not None)
        return [self.concepts[cid] for _, cid in hits[:limit]]

    def neighbours(self, concept_id: str, direction: Direction = "both",
                   types: Optional[Iterable[str]] = None) -> list[tuple[Concept, Relation]]:
        """What ``concept_id`` is directly joined to: ``in``, relations pointing at it; ``out``, leaving it."""
        keep = set(types) if types else None
        rels: list[Relation] = []
        if direction != "in":
            rels += self.out.get(concept_id, ())
        if direction != "out":
            rels += self.into.get(concept_id, ())
        return [(self.concepts[r.target if r.source == concept_id else r.source], r)
                for r in rels if keep is None or r.type in keep]

    def traverse(self, starts: Iterable[str], *, depth: int = 1, direction: Direction = "both",
                 types: Optional[Iterable[str]] = None, limit: int = 30) -> Subgraph:
        """Breadth first from ``starts`` through the adjacency index, nearest concepts first; never more than
        ``limit`` concepts nor ``depth`` hops. Cycles are walked once."""
        depth, limit = max(0, min(depth, MAX_DEPTH)), max(1, min(limit, MAX_CONCEPTS))
        types = list(types) if types else None
        far: dict[str, int] = {}
        led: list[tuple[str, str, str]] = []
        truncated = False
        queue: deque[str] = deque()
        for s in starts:
            if s in self.concepts and s not in far:
                if len(far) >= limit:
                    truncated = True
                    break
                far[s] = 0
                queue.append(s)
        seeds = list(far)
        while queue:
            cur = queue.popleft()
            if far[cur] >= depth:
                continue
            for other, rel in self.neighbours(cur, direction, types):
                if other.id in far:
                    continue
                if len(far) >= limit:
                    truncated = True
                    break
                far[other.id] = far[cur] + 1
                led.append(rel.key)
                queue.append(other.id)
        sub = self.subgraph(far, types)
        sub.depth, sub.truncated, sub.seed_ids, sub.traversed_relation_keys = far, truncated, seeds, led
        return sub

    def merge(self, walks: Iterable[Subgraph], required: Iterable[str] = (), *, limit: int = 30) -> Subgraph:
        """Several traversals as one subgraph, with every relation among its concepts.

        ``required`` concepts come first and are never dropped, even when they alone are more than ``limit``; what the
        walks found fills the rest of it. Every walk gets its turn at that room: nearest first, one walk after another,
        so a broad one can't crowd out the rest. What the walks recorded (starts, the relations that led on, the
        fewest hops) is kept for the concepts that made it in.
        """
        walks = list(walks)
        must = dict.fromkeys(i for i in required if i in self.concepts)
        found = dict(must)
        orders = [w.ids for w in walks]
        for i in range(max(map(len, orders), default=0)):
            found.update(dict.fromkeys(ids[i] for ids in orders if i < len(ids)))
        keep = list(found)[:max(limit, len(must))]
        sub = self.subgraph(keep)
        sub.required_ids = list(must)
        sub.truncated = len(found) > len(keep) or any(w.truncated for w in walks)
        inside = set(keep)
        sub.seed_ids = list(dict.fromkeys(i for w in walks for i in w.seed_ids if i in inside))
        sub.traversed_relation_keys = list(dict.fromkeys(
            k for w in walks for k in w.traversed_relation_keys if k[0] in inside and k[2] in inside))
        sub.depth = {i: min(hops) for i in keep if (hops := [w.depth[i] for w in walks if i in w.depth])}
        return sub

    def subgraph(self, ids: Iterable[str], types: Optional[Iterable[str]] = None) -> Subgraph:
        """The concepts ``ids`` (unknown ones skipped) and every relation joining two of them."""
        keep = dict.fromkeys(i for i in ids if i in self.concepts)
        allowed = set(types) if types else None
        rels = [r for i in keep for r in self.out.get(i, ())
                if r.target in keep and (allowed is None or r.type in allowed)]
        return Subgraph([self.concepts[i] for i in keep], rels, {i: 0 for i in keep})

    def taught_at(self, lesson: str, scene: int, step: int) -> list[Concept]:
        """The concepts a lesson maps to this very step, else those of the scene."""
        here = [c for c in self.concepts.values() if any(p.lesson == lesson and p.scene == scene for p in c.places)]
        exact = [c for c in here if any((p.lesson, p.scene, p.step) == (lesson, scene, step) for p in c.places)]
        return exact or here


def relation_text(r: Relation, name: Callable[[str], str]) -> str:
    """"A is a prerequisite of B", with the relation's own description when it has one."""
    verb = RELATION_TYPES.get(r.type, (r.type.replace("-", " "), ""))[0]
    return f"{name(r.source)} {verb} {name(r.target)}" + (f" ({r.description})" if r.description else "")


# ---- the shared index ----

_source: Callable[[], list[dict]] = lambda: []
_built: tuple[list, KnowledgeIndex] = ([], KnowledgeIndex())
_lock = threading.Lock()


def set_source(source: Callable[[], list[dict]]) -> None:
    """Where the lessons' blocks come from (the server's mtime-cached lesson index)."""
    global _source
    _source = source


def knowledge_index() -> KnowledgeIndex:
    """The index of every lesson's graph, rebuilt only when a block changed.

    The source hands back the very same block object until its file changes,
    so identity says whether anything did, without comparing content.
    """
    global _built
    lessons = _source()
    blocks = [x["knowledgeGraph"] for x in lessons]
    with _lock:
        known, index = _built
        if len(known) == len(blocks) and all(a is b for a, b in zip(known, blocks)):
            return index
        index = KnowledgeIndex.build(lessons)
        _built = (blocks, index)
        return index
