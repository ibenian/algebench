"""The request and the catalog -> the strings the planner reads.

Every input is a bounded plain string, for the reason ``build_scene/format.py``
gives: a non-``str`` DSPy input is rendered as JSON, which doubles every
backslash in the lesson's LaTeX. Lesson text and the learner's words both go
through ``_line``, which drops newlines and DSPy field markers, so neither can
forge a catalog line or end a field early.

Catalog entries get opaque handles (``L1.S2.T3``) numbered per request. The
model answers with handles only; ``validate.py`` maps them back to refs, so
an id or link the model makes up never reaches the client.
"""
from __future__ import annotations

from typing import Optional

from backend.experts.handlers.build_scene.format import _clip, _line

from backend.experts.learning_context import LearningContext

from .catalog import Entry, LessonCatalog
from .models import AssessmentResult, Clarification, LearningPlanRequest, ObjectiveSnapshot, StepSnapshot

MAX_TITLE = 120
MAX_DETAIL = 120
#: Entries shown per lesson. The busiest lesson (interview questions) has about 630, its proofs' steps included.
MAX_ENTRIES = 700
MAX_KNOWN = 30

_KIND_LABEL = {"scene": "scene", "step": "step", "proof": "proof",
               "proofStep": "proof step", "glossary": "term", "assessment": "assess", "visual": "visual", "subplan": "subplan"}


def _flat(text: str, limit: int) -> str:
    return _line(" ".join(str(text or "").split()), limit)


def handles_for(cats: list[LessonCatalog]) -> list[tuple[str, Entry, LessonCatalog]]:
    """Every entry with its handle, in catalog order.

    Handles encode the nesting so the model can read structure from them:
    ``L1.S2`` a scene, ``L1.S2.T3`` its step, ``L1.P1`` a proof, ``L1.P1.4``
    its step, ``L1.G5`` a glossary term.
    """
    out = []
    for li, cat in enumerate(cats, 1):
        s = t = p = q = g = 0
        for e in cat.entries:
            if e.kind == "scene":
                s, t = s + 1, 0
                h = f"L{li}.S{s}"
            elif e.kind == "step":
                t += 1
                h = f"L{li}.S{s}.T{t}"
            elif e.kind == "proof":
                p, q = p + 1, 0
                h = f"L{li}.P{p}"
            elif e.kind == "proofStep":
                q += 1
                h = f"L{li}.P{p}.{q}"
            else:
                g += 1
                h = f"L{li}.G{g}"
            out.append((h, e, cat))
    return out


def format_catalog(cats: list[LessonCatalog]) -> tuple[str, dict[str, Entry], str]:
    """The catalog text, the handles it showed, and what was left out."""
    lines: list[str] = []
    shown: dict[str, Entry] = {}
    omitted: list[str] = []
    by_lesson: dict[str, list] = {}
    for h, e, cat in handles_for(cats):
        by_lesson.setdefault(cat.lesson, []).append((h, e))
    for li, cat in enumerate(cats, 1):
        lines.append(f"L{li} — {_flat(cat.title, MAX_TITLE)}")
        rows = by_lesson.get(cat.lesson, [])
        for h, e in rows[:MAX_ENTRIES]:
            detail = _flat(e.detail, MAX_DETAIL)
            pad = "  " * (e.depth + 1)
            lines.append(f"{pad}{h} [{_KIND_LABEL[e.kind]}] {_flat(e.title, MAX_TITLE)}"
                         + (f" — {detail}" if detail else ""))
            shown[h] = e
        if len(rows) > MAX_ENTRIES:
            lines.append(f"  … (+{len(rows) - MAX_ENTRIES} more entries)")
            omitted.append(f"{len(rows) - MAX_ENTRIES} entries of L{li}")
        lines.append("")
    return "\n".join(lines).strip(), shown, "; ".join(omitted)


def format_where(req: LearningPlanRequest, cats: list[LessonCatalog]) -> str:
    """Where the learner is, as titles from the catalog. Ids that don't match
    the lesson are dropped rather than shown as raw ids."""
    w = req.where
    if not w.lesson:
        return ""
    cat = next((c for c in cats if c.lesson == w.lesson), None)
    if cat is None:
        return "in a lesson that is not in the catalog"

    def find(kind: str, **ids) -> str:
        for e in cat.entries:
            if e.kind == kind and all(e.ref.get(k) == v for k, v in ids.items()):
                return _flat(e.title, MAX_TITLE)
        return ""

    parts = [f"lesson: {_flat(cat.title, MAX_TITLE)}"]
    if w.sc and (t := find("scene", sc=w.sc)):
        parts.append(f"scene: {t}")
        if w.st and (t := find("step", sc=w.sc, st=w.st)):
            parts.append(f"step: {t}")
    if w.pf and (t := find("proof", pf=w.pf)):
        parts.append(f"proof: {t}")
        if w.ps and (t := find("proofStep", pf=w.pf, ps=w.ps)):
            parts.append(f"proof step: {t}")
    return " › ".join(parts)


def format_known(known: list[str]) -> str:
    rows = [r for r in (_flat(k, MAX_TITLE) for k in known) if r][:MAX_KNOWN]
    extra = len([k for k in known if isinstance(k, str) and k.strip()]) - len(rows)
    return "\n".join([f"- {r}" for r in rows] + ([f"- … (+{extra} more)"] if extra > 0 else []))


def format_clarifications(rounds: list[Clarification]) -> str:
    return "\n".join(f"Q: {_flat(c.question, 300)}\nA: {_flat(c.answer, 300)}" for c in rounds)


def format_refused(problems: list[str]) -> str:
    return _clip("; ".join(problems), 600)


def taught_at(shown: dict[str, Entry], limit: int = 4):
    """``concept -> "L1.S2.T3, …"``: the catalog handles of the places that teach it."""
    by_place = {(e.ref["lesson"], *e.at): h for h, e in shown.items() if e.at}

    def at(concept) -> str:
        found = dict.fromkeys(h for p in concept.places if (h := by_place.get((p.lesson, p.scene, p.step))))
        return ", ".join(list(found)[:limit])

    return at


def render_inputs(req: LearningPlanRequest, cats: list[LessonCatalog],
                  ctx: Optional[LearningContext] = None) -> tuple[dict, dict[str, Entry]]:
    """Every input field of the signature, plus the handles the catalog showed."""
    catalog, shown, omitted = format_catalog(cats)
    ctx = ctx or LearningContext()
    return {
        "target": _flat(req.target, 500),
        "where": format_where(req, cats),
        "known": format_known(req.known),
        "clarifications": format_clarifications(req.clarifications),
        "catalog": catalog,
        "concepts": ctx.concepts_text(taught_at(shown)),
        "relations": ctx.relations_text(),
        "omitted": omitted,
        "refused": "",
    }, shown


# ---- the revision's inputs ----

def step_handles(steps: list[StepSnapshot]) -> dict[str, StepSnapshot]:
    return {f"P{i}": s for i, s in enumerate(steps, 1)}


def pending_handles(steps: list[StepSnapshot], checkpoint: str) -> list[str]:
    """The steps a revision may change: after the assessment, and not started."""
    at = next((i for i, s in enumerate(steps) if s.id == checkpoint), len(steps))
    return [f"P{i + 1}" for i, s in enumerate(steps) if i > at and s.state == "todo"]


def format_plan_steps(steps: list[StepSnapshot], checkpoint: str) -> str:
    pending = set(pending_handles(steps, checkpoint))
    lines = []
    for h, s in step_handles(steps).items():
        mark = "THE ASSESSMENT JUST DONE" if s.id == checkpoint else "PENDING" if h in pending else s.state
        contains = s.subplan.contains if s.subplan else []
        inside = f" (contains: {'; '.join(_flat(t, 80) for t in contains)})" if contains else ""
        lines.append(_line(f"{h} [{_KIND_LABEL.get(s.what, s.what)}] {mark}: {_flat(s.title, MAX_TITLE)}{inside}"
                           + (f" — {_flat(s.why, 200)}" if s.why else ""), 900))
    return "\n".join(lines)


def format_objectives(objectives: list[ObjectiveSnapshot], ctx: LearningContext) -> str:
    out = []
    for i, o in enumerate(objectives, 1):
        about = ", ".join(h for c in o.concepts if (h := ctx.handle(c)))
        out.append(f"O{i} {_flat(o.text, 300)}" + (f" | shown by: {_flat(o.criterion, 300)}" if o.criterion else "")
                   + (f" | concepts: {about}" if about else ""))
    return "\n".join(out)


def format_assessment(a: AssessmentResult, ctx: LearningContext) -> str:
    lines = [f"Outcome: {a.outcome} ({round(a.score * 100)}%)"]
    if a.criterion:
        lines.append(f"Criterion: {_flat(a.criterion, 400)}")
    for i, it in enumerate(a.items, 1):
        about = ", ".join(h for c in it.concepts if (h := ctx.handle(c)))
        lines.append(f"Question {i} ({round(it.score * 100)}%{f', on {about}' if about else ''}): "
                     f"{_flat(it.question, 500) or '(asked in chat)'}"
                     + (f" | Feedback: {_flat(it.feedback, 600)}" if it.feedback else ""))
    return "\n".join(lines)


def render_revision(req: LearningPlanRequest, cats: list[LessonCatalog],
                    ctx: LearningContext) -> tuple[dict, dict[str, Entry]]:
    plan = req.plan
    catalog, shown, _ = format_catalog(cats)
    return {
        "target": _flat(req.target, 500),
        "plan": format_plan_steps(plan.steps, plan.checkpoint) + "".join(
            f"\n(after this sub-plan, already planned: {_flat(s.title, MAX_TITLE)})" for s in plan.later),
        "objectives": format_objectives(plan.objectives, ctx),
        "assessment": format_assessment(plan.assessment, ctx),
        "concepts": ctx.concepts_text(taught_at(shown)),
        "relations": ctx.relations_text(),
        "catalog": catalog,
        "refused": "",
    }, shown
