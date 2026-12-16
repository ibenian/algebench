"""The model's changes to a plan -> a revision proposal, in code.

Each change is checked against the plan as the learner has it: only steps that
are pending after the assessment may be replaced, removed or moved, each at
most once, and something new goes after the assessment or later. The browser
checks again before applying (``applyRevision`` in src/plan-core.ts): the plan
may have moved on while this was written.
"""
from __future__ import annotations

from typing import Optional

from backend.experts.learning_context import LearningContext

from .catalog import Entry
from .format import pending_handles, step_handles
from .models import PlanSnapshot
from .validate import MAX_SUBPLAN_DEPTH, MAX_WHY, StepBuilder, _flat, _handles

#: Changes in one proposal. More than this is a new plan, not a revision.
MAX_OPS = 8
#: Frames the navigator can walk (MAX_PLAN_DEPTH in src/plan-core.ts).
MAX_PLAN_DEPTH = 4
OPS = ("insert", "replace", "remove", "move")


def _one(text) -> str:
    return (_handles(text) or [""])[0]


def revision_ops(changes, plan: PlanSnapshot, shown: dict[str, Entry], ctx: Optional[LearningContext],
                 objectives: dict[str, dict], titles: dict[str, str]) -> tuple[list[dict], list[str]]:
    """``(ops, problems)``. Ops name plan steps by id; a new step comes whole, sub-plans holding theirs."""
    steps = step_handles(plan.steps)
    pending = set(pending_handles(plan.steps, plan.checkpoint))
    at = next(i for i, s in enumerate(plan.steps) if s.id == plan.checkpoint)
    checkpoint = f"P{at + 1}"
    anchors = {checkpoint, *(h for i, h in enumerate(steps) if i > at)}
    problems: list[str] = []

    gone = {_one(c.step) for c in changes if c.op.strip().lower() in ("remove", "replace")}
    b = StepBuilder(shown, ctx, objectives, titles=titles,
                    ahead=[s.ref for h, s in steps.items() if h in pending and h not in gone and s.ref]
                    + [s.ref for s in plan.later if s.ref],
                    max_depth=max(0, min(MAX_SUBPLAN_DEPTH, MAX_PLAN_DEPTH - 1 - plan.depth)),
                    criterion=plan.assessment.criterion)
    new = {id(pick): step for pick, step in b.build([c for c in changes if c.op.strip().lower() in ("insert", "replace", "")])}
    problems += b.problems

    ops: list[dict] = []
    touched: set[str] = set()
    last = checkpoint
    for c in changes:
        op, why = c.op.strip().lower() or "insert", _flat(c.why, MAX_WHY)
        if op not in OPS:
            problems.append(f"{op!r} is not a change")
            continue
        step, after = _one(c.step), _one(c.after) or checkpoint
        if op in ("insert", "replace") and id(c) not in new:
            continue    # a sub-plan's child (it is in its sub-plan), or refused above with its reason
        if op != "insert":
            if step not in pending:
                problems.append(f"{step or '(no step)'} is not a PENDING step")
                continue
            if step in touched:
                problems.append(f"{step} is changed twice")
                continue
            if not why:
                problems.append(f"{op} {step} has no why")
                continue
        if op == "insert" and after not in steps:
            after = last    # "after the step I just added", named by its catalog handle: consecutive inserts keep their order
        if op in ("insert", "move") and (after not in anchors or after == step):
            problems.append(f"{after} is not a step something can go after: use {checkpoint} or a later one")
            continue
        if op == "insert":
            last = after
        else:
            touched.add(step)
        out = {"op": op, "why": why}
        if op != "insert":
            out["step"] = steps[step].id
        if op in ("insert", "move"):
            out["after"] = steps[after].id
        if op in ("insert", "replace"):
            out["new"] = new[id(c)]
        ops.append(out)
        if len(ops) == MAX_OPS:
            break
    # A change anchored on a step that is taken out lands where that step was. (After a replaced one: after its
    # replacement, which the browser knows by the old step's id.)
    leaving = {o["step"] for o in ops if o["op"] == "remove"}
    for o in ops:
        if o.get("after") in leaving:
            i = next(i for i, s in enumerate(plan.steps) if s.id == o["after"])
            while plan.steps[i].id in leaving:
                i -= 1
            o["after"] = plan.steps[i].id
    return ops, problems
