"""``POST /api/expert/learning_plan``: a path through existing lessons to a concept.

Two operations. A fixed sequence either way, never a loop: the caller asks
``learning_context`` which concepts matter, sends back those lookups with the
learner's progress on them, and here code runs the lookups again, joins the
progress, and asks the planner once (once more if what came back was mostly
unusable).

``generate`` has four outcomes, mutually exclusive:

======================  ==================================================
``fallback_to_chat``    not a request to learn something; send it to chat
``question``            too vague to choose lessons for; one question back
``result``              ``{title, objectives, steps}``: content steps, assess
                        steps and sub-plans holding steps of their own
                        (``validate.py``), plus ``caveat`` when coverage is
                        partial
``reason``              no plan: nothing covers it, or the planner failed
======================  ==================================================

``revise`` answers ``{"revision": {rationale, ops}}`` (``revision.py``), or
``{"no_change": why}``, or ``{"reason"}`` when it couldn't.

The model picks catalog handles; code turns them into refs (``validate.py``)
and the client turns refs into views. This endpoint stores nothing: plans live
in the learner's browser.
"""
from __future__ import annotations

import logging

from backend.experts.learning_context import LearningContext, default_criteria, retrieve
from backend.experts.modules.learning_plan.intent import propose_plan, propose_revision
from backend.experts.registry import register_handler

from .catalog import LessonCatalog, preselect, with_places
from .format import _flat, format_refused, render_inputs, render_revision
from .models import LearningPlanRequest
from .revision import revision_ops
from .validate import mostly_invalid, plan_objectives, plan_steps

log = logging.getLogger(__name__)

LOG_TAG = "[learning_plan]"
#: Questions the planner may ask before it must commit.
MAX_CLARIFICATIONS = 1

NOT_COVERED = "AlgeBench doesn't have lessons on that yet."
NO_PLAN = "I couldn't put a plan together from the lessons for that. Try naming the idea differently."


#: Why a revision with nothing usable in it is none at all.
NO_REVISION = "I couldn't work out a change that would help from here. You can keep going, or try the assessment again."


def _gather(req: LearningPlanRequest) -> tuple[list[LessonCatalog], LearningContext]:
    """The lessons to choose from and the learner's context, both bounded: the lessons closest to the target, plus the
    places other lessons teach a retrieved concept at."""
    # An answer to the planner's question can name the actual subject ("explain
    # it" → "terminal velocity"), so it picks lessons along with the target.
    said = " ".join([req.target] + [c.answer for c in req.clarifications])
    c = req.context
    sub = retrieve(c.criteria, c.seeds) if c else retrieve(default_criteria(said))
    cats = with_places(preselect(said, req.where.lesson),
                       [(p.lesson, p.scene, p.step) for concept in sub.concepts for p in concept.places])
    return cats, LearningContext(sub, c.progress if c else None)


@register_handler("learning_plan", request_model=LearningPlanRequest, speaks=True)
def learning_plan(req: LearningPlanRequest) -> dict:
    return _revise(req) if req.operation == "revise" else _generate(req)


def _generate(req: LearningPlanRequest) -> dict:
    cats, ctx = _gather(req)
    if not cats:
        # No lesson matches, so there is nothing for the model to choose.
        log.info("%s no lessons match %r", LOG_TAG, req.target[:120])
        return {"reason": NOT_COVERED}

    inputs, shown = render_inputs(req, cats, ctx)
    titles = {c.lesson: c.title for c in cats}
    log.info("%s %r from %s: %d lesson(s), %d entries, %d concept(s)", LOG_TAG, req.target[:120],
             req.where.lesson or "-", len(cats), len(shown), len(ctx.handles))

    proposal = propose_plan(**inputs)
    if proposal.error:
        return {"reason": proposal.error}
    if not proposal.is_plan:
        return {"fallback_to_chat": True}
    if proposal.question and len(req.clarifications) < MAX_CLARIFICATIONS:
        return {"question": proposal.question}

    objectives = plan_objectives(proposal.objectives, ctx)
    steps, problems = plan_steps(proposal.steps, shown, ctx, objectives, titles)
    if not proposal.steps and proposal.reason:
        # The planner says the catalog doesn't cover it. Believe it rather than
        # asking again for a plan it already declined to pad.
        return {"reason": proposal.reason}
    if mostly_invalid(steps, problems):
        log.info("%s %d kept, %d dropped (%s); asking again", LOG_TAG, len(steps),
                 len(problems), "; ".join(problems[:3]))
        retry = propose_plan(**{**inputs, "refused": format_refused(
            problems or ["the plan had no steps"])})
        if not retry.error and retry.is_plan:
            again_objectives = plan_objectives(retry.objectives, ctx)
            again, again_problems = plan_steps(retry.steps, shown, ctx, again_objectives, titles)
            if len(again) > len(steps):
                proposal, objectives, steps, problems = retry, again_objectives, again, again_problems
    if not steps:
        return {"reason": proposal.reason or NO_PLAN}

    out: dict = {"result": {
        "title": _flat(proposal.title, 120) or _flat(req.target, 120),
        "objectives": list(objectives.values()),
        "steps": steps,
    }}
    if proposal.reason:
        out["caveat"] = proposal.reason
    log.info("%s planned %r: %d step(s)%s", LOG_TAG, out["result"]["title"], len(steps),
             f", {len(problems)} dropped" if problems else "")
    return out


def _revise(req: LearningPlanRequest) -> dict:
    plan = req.plan
    if not any(s.id == plan.checkpoint for s in plan.steps):
        return {"reason": "The assessment this is about isn't in the plan any more."}
    cats, ctx = _gather(req)
    inputs, shown = render_revision(req, cats, ctx)
    titles = {c.lesson: c.title for c in cats}
    # By the handles the prompt showed (O1…), each carrying the plan's own id for the objective.
    objectives = {f"O{i}": {"key": o.id, "criterion": _flat(o.criterion, 400), "concepts": o.concepts}
                  for i, o in enumerate(plan.objectives, 1)}

    proposal = propose_revision(**inputs)
    if proposal.error:
        return {"reason": proposal.error}
    if not proposal.needed:
        log.info("%s %r after %s: no change needed", LOG_TAG, plan.title[:80], plan.assessment.outcome)
        return {"no_change": _flat(proposal.rationale, 600)}
    ops, problems = revision_ops(proposal.changes, plan, shown, ctx, objectives, titles)
    if mostly_invalid(ops, problems):
        log.info("%s revision: %d kept, %d dropped (%s); asking again", LOG_TAG, len(ops), len(problems),
                 "; ".join(problems[:3]))
        retry = propose_revision(**{**inputs, "refused": format_refused(problems or ["it had no changes"])})
        if not retry.error and not retry.needed:
            return {"no_change": _flat(retry.rationale, 600)}
        if not retry.error:
            again, again_problems = revision_ops(retry.changes, plan, shown, ctx, objectives, titles)
            if len(again) > len(ops):
                proposal, ops, problems = retry, again, again_problems
    if not ops:
        return {"reason": NO_REVISION}
    for op in ops:
        _own_objective_ids(op.get("new"), objectives)
    log.info("%s revision of %r after %s: %s%s", LOG_TAG, plan.title[:80], plan.assessment.outcome,
             ", ".join(o["op"] for o in ops), f" (dropped: {'; '.join(problems[:5])})" if problems else "")
    return {"revision": {"rationale": _flat(proposal.rationale, 900), "ops": ops}}


def _own_objective_ids(step, objectives: dict[str, dict]) -> None:
    """A new step's objectives as the plan's ids, not this prompt's handles."""
    if not step:
        return
    if "objectives" in step:
        step["objectives"] = [objectives[h]["key"] for h in step["objectives"]]
    # A visual-learning activity keeps its own.
    if "objectives" in step.get("activity", {}):
        step["activity"]["objectives"] = [objectives[h]["key"] for h in step["activity"]["objectives"]]
    for child in step.get("subplan", {}).get("steps", []):
        _own_objective_ids(child, objectives)
