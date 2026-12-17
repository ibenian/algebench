"""The model's picks -> plan steps, in code.

The model names catalog handles; this is where each becomes a ref. A handle
that wasn't in the catalog sent is dropped (so an invented one never reaches
the client), as is a repeat of a step already in the plan and a step with no
``why``. Titles come from the catalog, not the model. Concepts and objectives
are named by handle too (``C3``, ``O1``), and anything else in there is dropped.

Sub-plans arrive flat (a step names its ``parent``) and leave nested. A step leaves with exactly one of ``activity``
(``explain``, ``assessment`` or ``generative-visual-learning``, its own fields inside) and ``subplan``, as plans keep them (src/plan-core.ts).
"""
from __future__ import annotations

from typing import Optional

from backend.experts.handlers.build_scene.format import _line

from backend.experts.learning_context import LearningContext

from .catalog import Entry

#: Steps of one plan, and of one sub-plan. Longer than this is a course, not a path to one idea.
MAX_PLAN_STEPS = 12
MAX_SUBPLAN_STEPS = 8
#: Steps in all, sub-plans' included.
MAX_TOTAL_STEPS = 30
#: Sub-plans inside sub-plans a new plan may have. The navigator walks 4 plans deep (MAX_PLAN_DEPTH in
#: src/plan-core.ts), so a learner can still add one of their own at the bottom.
MAX_SUBPLAN_DEPTH = 2
MAX_OBJECTIVES = 6
MAX_WHY = 300
MAX_TITLE = 200
MAX_CRITERION = 400
MAX_INSTRUCTIONS = 1000
VISUAL_LEARNING = "generative-visual-learning"
MAX_QUESTIONS = 5
KINDS_OF_OBJECTIVE = ("concept", "reasoning", "application", "algorithm", "invariant", "implementation", "transfer")


def _flat(text, limit: int) -> str:
    return _line(" ".join(str(text or "").split()), limit)


def _handles(text) -> list[str]:
    return [x for x in (p.strip(" `'\"[]().").upper() for p in str(text or "").replace(";", ",").split(",")) if x]


def plan_objectives(picks, ctx: Optional[LearningContext] = None) -> dict[str, dict]:
    """Objectives by handle (``O1``). One without a statement is dropped, as is a repeated key."""
    out: dict[str, dict] = {}
    for n, o in enumerate(picks or [], 1):
        text = _flat(getattr(o, "text", ""), MAX_WHY)
        key = (_handles(getattr(o, "key", "")) or [f"O{n}"])[0]
        if not text or key in out:
            continue
        kind = str(getattr(o, "kind", "")).strip().lower()
        out[key] = {"key": key, "text": text, "kind": kind if kind in KINDS_OF_OBJECTIVE else "concept",
                    "criterion": _flat(getattr(o, "criterion", ""), MAX_CRITERION),
                    "concepts": ctx.ids(o.concepts) if ctx else []}
        if len(out) == MAX_OBJECTIVES:
            break
    return out


class StepBuilder:
    """Turns picks into steps, one plan's worth at a time.

    ``objectives`` are the ones a step may serve, by handle. ``ahead`` are refs
    of content already in the plan, which no new step may repeat.
    """

    def __init__(self, shown: dict[str, Entry], ctx: Optional[LearningContext] = None,
                 objectives: Optional[dict[str, dict]] = None, ahead: Optional[list[dict]] = None,
                 titles: Optional[dict[str, str]] = None, max_depth: int = MAX_SUBPLAN_DEPTH,
                 criterion: str = ""):
        self.shown, self.ctx, self.objectives = shown, ctx, objectives or {}
        self.titles, self.max_depth = titles or {}, max_depth
        #: What an assess step checks when neither it nor its objectives say (a reassessment: what was checked before).
        self.criterion = _flat(criterion, MAX_CRITERION)
        self.problems: list[str] = []
        self._refs: list[dict] = [dict(r) for r in ahead or []]

    def build(self, picks) -> list[tuple[object, dict]]:
        """``(pick, step)`` for each usable step of the plan itself, sub-plans holding theirs."""
        top: list[tuple[object, dict]] = []
        subs: dict[str, dict] = {}        # a sub-plan's key -> its step
        held: dict[str, list[dict]] = {}  # a sub-plan's key -> the steps that go in it
        depth: dict[str, int] = {}
        total = 0
        # Sub-plans first, parents before children, so a step may name one that comes later in the list.
        declared = {}
        for p in picks:
            if self._activity(p) == "subplan":
                key = (_handles(getattr(p, "key", "")) or [""])[0]
                if not key or key in declared:
                    self.problems.append(f"a subplan needs a key of its own ({key or 'it has none'})")
                    continue
                declared[key] = p
        for key, p in declared.items():
            d, at, seen = 1, self._parent(p), {key}
            while at in declared and at not in seen:
                seen.add(at)
                d, at = d + 1, self._parent(declared[at])
            if at in seen:
                self.problems.append(f"subplan {key} is inside itself")
            elif d > self.max_depth:
                self.problems.append(f"subplan {key} is nested too deep here: make its steps part of the plan")
            else:
                depth[key] = d
        for p in picks:
            if total == MAX_TOTAL_STEPS:
                break
            parent = self._parent(p)
            if parent and parent not in declared:
                self.problems.append(f"{parent} is not the key of a subplan")
                parent = ""
            if parent and parent not in depth:
                continue    # its sub-plan was refused
            if self._activity(p) == "subplan":
                key = (_handles(getattr(p, "key", "")) or [""])[0]
                if declared.get(key) is not p or key not in depth:
                    continue
                step = self._subplan(p, key)
                if step is None:
                    depth.pop(key)
                    continue
                subs[key] = step
            else:
                make = {"assess": self._assessment, "visual": self._visual}.get(self._activity(p), self._content)
                step = make(p)
                if step is None:
                    continue
            total += 1
            if not parent:
                if len(top) < MAX_PLAN_STEPS:
                    top.append((p, step))
            else:
                # Held aside until every sub-plan is known: a child may come before its parent.
                held.setdefault(parent, []).append(step)
        for key in depth:
            if key in subs:
                subs[key]["subplan"]["steps"] = held.get(key, [])[:MAX_SUBPLAN_STEPS]
        return self._settle(top)

    def _settle(self, pairs):
        """Sub-plans that ended up empty are dropped, and one holding a single step is that step."""
        out = []
        for pick, step in pairs:
            if "subplan" in step:
                inside = step["subplan"]["steps"] = [s for _, s in self._settle([(None, s) for s in step["subplan"]["steps"]])]
                if not inside:
                    self.problems.append(f"subplan “{step['title']}” has no usable steps")
                    continue
                if len(inside) == 1:
                    step = inside[0]
            out.append((pick, step))
        return out

    @staticmethod
    def _activity(p) -> str:
        a = str(getattr(p, "activity", "") or "").strip().lower()
        return a if a in ("assess", "visual", "subplan") else "learn"

    @staticmethod
    def _parent(p) -> str:
        return (_handles(getattr(p, "parent", "")) or [""])[0]

    def _extras(self, p) -> dict:
        """The concepts and objectives a step names, when it names any that exist."""
        out = {}
        concepts = self.ctx.ids(getattr(p, "concepts", "")) if self.ctx else []
        objectives = [h for h in dict.fromkeys(_handles(getattr(p, "objectives", ""))) if h in self.objectives]
        if concepts:
            out["concepts"] = concepts
        if objectives:
            out["objectives"] = objectives
        return out

    def _content(self, pick) -> Optional[dict]:
        handle = _flat(getattr(pick, "handle", ""), 40).strip(" `'\"[]")
        entry = self.shown.get(handle)
        if entry is None:
            self.problems.append(f"{handle or '(empty)'} is not a handle in the catalog")
            return None
        # Repeats count as dropped picks, so an answer that is mostly one step
        # said three times still earns the retry (see `mostly_invalid`).
        if any(entry.ref == r for r in self._refs):
            self.problems.append(f"{handle} repeats a step already in the plan")
            return None
        why = _flat(getattr(pick, "why", ""), MAX_WHY)
        if not why:
            self.problems.append(f"{handle} has no why")
            return None
        if any(_contains(r, entry.ref) or _contains(entry.ref, r) for r in self._refs):
            self.problems.append(f"{handle} covers the same content as a step already in the plan")
            return None
        self._refs.append(dict(entry.ref))
        lesson = self.titles.get(entry.ref.get("lesson", ""), "")
        return {"title": _flat(entry.title, MAX_TITLE), "why": why,
                "activity": {"type": "explain", "ref": {k: v for k, v in entry.ref.items() if v},
                             **({"lessonTitle": _flat(lesson, MAX_TITLE)} if lesson else {})}, **self._extras(pick)}

    def _assessment(self, p) -> Optional[dict]:
        title, why = _flat(getattr(p, "title", ""), MAX_TITLE), _flat(getattr(p, "why", ""), MAX_WHY)
        extras = self._extras(p)
        served = [self.objectives[h] for h in extras.get("objectives", [])]
        criterion = _flat(getattr(p, "criterion", ""), MAX_CRITERION) or next((o["criterion"] for o in served if o["criterion"]), self.criterion)
        if not why or not criterion:
            self.problems.append(f"assess step “{title or '(untitled)'}” needs {'a why' if not why else 'a criterion'}")
            return None
        if "concepts" not in extras:   # what it checks, from the objectives it checks
            ids = list(dict.fromkeys(c for o in served for c in o.get("concepts", [])))
            if ids:
                extras["concepts"] = ids
        digits = "".join(ch for ch in str(getattr(p, "questions", "")) if ch.isdigit())[:2]
        return {"title": title or "Check your understanding", "why": why, "activity": {
            "type": "assessment", "mode": "chat" if str(getattr(p, "mode", "")).strip().lower() == "chat" else "notebook",
            "questions": max(1, min(MAX_QUESTIONS, int(digits or 2))), "criterion": criterion}, **extras}

    def _visual(self, p) -> Optional[dict]:
        """A step the tutor teaches with visuals made for this learner. Its concepts and objectives are the activity's."""
        title, why = _flat(getattr(p, "title", ""), MAX_TITLE), _flat(getattr(p, "why", ""), MAX_WHY)
        instructions = _flat(getattr(p, "instructions", ""), MAX_INSTRUCTIONS)
        if not title or not why or not instructions:
            self.problems.append(f"visual step “{title or '(untitled)'}” needs {'a title' if not title else 'a why' if not why else 'instructions'}")
            return None
        extras = self._extras(p)
        served = [self.objectives[h] for h in extras.get("objectives", [])]
        activity = {"type": VISUAL_LEARNING, "instructions": instructions,
                    "criterion": _flat(getattr(p, "criterion", ""), MAX_CRITERION) or next((o["criterion"] for o in served if o["criterion"]), ""),
                    "concepts": extras.get("concepts", []), "objectives": extras.get("objectives", [])}
        # Where it starts from is optional, and may be a place another step opens: it is another way in, not a repeat.
        entry = self.shown.get(_flat(getattr(p, "handle", ""), 40).strip(" `'\"[]"))
        if entry is not None and entry.kind != "glossary":
            activity["ref"] = {k: v for k, v in entry.ref.items() if v}
            lesson = self.titles.get(entry.ref.get("lesson", ""), "")
            if lesson:
                activity["lessonTitle"] = _flat(lesson, MAX_TITLE)
        return {"title": title, "why": why, "activity": activity}

    def _subplan(self, p, key: str) -> Optional[dict]:
        title = _flat(getattr(p, "title", ""), MAX_TITLE)
        if not title:
            self.problems.append(f"subplan {key} has no title")
            return None
        return {"title": title, "why": _flat(getattr(p, "why", ""), MAX_WHY), "subplan": {"steps": []},
                **self._extras(p)}


def plan_steps(picks, shown: dict[str, Entry], ctx: Optional[LearningContext] = None,
               objectives: Optional[dict[str, dict]] = None,
               titles: Optional[dict[str, str]] = None) -> tuple[list[dict], list[str]]:
    """``(steps, problems)``: the valid steps in order, and why others were dropped."""
    b = StepBuilder(shown, ctx, objectives, titles=titles)
    return [s for _, s in b.build(picks)], b.problems


def _contains(outer: dict, inner: dict) -> bool:
    """True when ``inner`` is part of ``outer``: a step of its scene, a proof
    step of its proof, a proof of its scene. A plan keeps whichever came first,
    so a proof after two of its own steps, or a scene's step after the whole
    scene, is dropped rather than sending the learner through it twice."""
    return len(inner) > len(outer) and all(inner.get(k) == v for k, v in outer.items())


def mostly_invalid(steps: list[dict], problems: list[str]) -> bool:
    """Worth one more ask: nothing usable, or more dropped than kept."""
    return not steps or len(problems) > len(steps)
