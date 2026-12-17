"""Mastery-oriented plans: objectives, sub-plans, assess steps, other lessons, and revising after an assessment.

The LM is stubbed; what's under test is what code makes of its answer.
"""
from __future__ import annotations

import pytest
from pydantic import ValidationError

import backend.server  # noqa: F401 — gives the graph index its lessons
from backend.experts.handlers.learning_plan import catalog as C
from backend.experts.handlers.learning_plan import handler as H
from backend.experts.handlers.learning_plan.catalog import Entry
from backend.experts.handlers.learning_plan.models import LearningPlanRequest, PlanSnapshot
from backend.experts.handlers.learning_plan.revision import MAX_OPS, revision_ops
from backend.experts.handlers.learning_plan.validate import plan_objectives, plan_steps
from backend.experts.learning_context import ConceptProgress, LearningContext
from backend.experts.modules.learning_plan.intent import PlanProposal, RevisionProposal
from backend.experts.modules.learning_plan.signature import (INPUT_FIELDS, REVISE_INPUT_FIELDS, LearningPlanSig, PlanObjective,
                                                             PlanPick, RevisePlanSig, RevisionOp)
from backend.knowledge_graph import KnowledgeIndex

DB = "draft/database-systems-lab"


def _entry(n, lesson="les"):
    return Entry(kind="step", title=f"Step {n}", detail="", ref={"lesson": lesson, "sc": "s", "st": f"t{n}"})


SHOWN = {f"L1.S1.T{n}": _entry(n) for n in range(1, 20)}
CTX = LearningContext(KnowledgeIndex.build([{"id": "les", "knowledgeGraph": {
    "concepts": [{"id": "a", "label": "A"}, {"id": "b", "label": "B"}]}}]).subgraph(["a", "b"]))
OBJ = plan_objectives([PlanObjective(key="O1", text="explain A", kind="concept", criterion="names the cause", concepts="C1")], CTX)


def learn(n, **kw):
    return PlanPick(handle=f"L1.S1.T{n}", why=f"why {n}", **kw)


def assess(**kw):
    return PlanPick(**{"activity": "assess", "title": "Check", "why": "before going on", "criterion": "explains it", **kw})


def sub(key, **kw):
    return PlanPick(**{"activity": "subplan", "key": key, "title": f"Sub {key}", "why": "first this", **kw})


# ---- the prompt ----

def test_the_signatures_carry_their_instructions_and_fields():
    for sig, fields in ((LearningPlanSig, INPUT_FIELDS), (RevisePlanSig, REVISE_INPUT_FIELDS)):
        assert set(sig.input_fields) == set(fields)
        assert "Having opened a lesson step is never evidence" in sig.instructions
        assert "You CHOOSE lesson content" in sig.instructions


# ---- objectives, assess steps, sub-plans ----

def test_objectives_keep_known_kinds_and_real_concepts():
    out = plan_objectives([PlanObjective(key="O1", text="trace X", kind="Invariant", concepts="C1, C9"),
                           PlanObjective(key="O1", text="again"), PlanObjective(key="O2", text=" "),
                           PlanObjective(key="", text="derive Y", kind="vibes")], CTX)
    assert list(out) == ["O1", "O4"]
    assert out["O1"]["kind"] == "invariant" and out["O1"]["concepts"] == ["a"]
    assert out["O4"]["kind"] == "concept"


def test_an_assessment_is_a_step_with_purpose_criterion_and_concepts():
    steps, problems = plan_steps([learn(1), assess(objectives="O1, O7", mode="chat", questions="99")], SHOWN, CTX, OBJ)
    assert not problems
    a = steps[1]
    assert a == {"title": "Check", "why": "before going on", "activity": {"type": "assessment", "mode": "chat", "questions": 5,
                                                                           "criterion": "explains it"}, "objectives": ["O1"], "concepts": ["a"]}


def visual(**kw):
    return PlanPick(**{"activity": "visual", "title": "See it", "why": "to see the cycle", "instructions": "draw two transactions", **kw})


def test_a_visual_step_keeps_its_concepts_and_objectives_in_the_activity():
    steps, problems = plan_steps([learn(1), visual(concepts="C1, C9", objectives="O1, O7", handle="L1.S1.T1")], SHOWN, CTX, OBJ, {"les": "The lesson"})
    assert not problems        # the place it builds on may be another step's
    assert steps[1] == {"title": "See it", "why": "to see the cycle", "activity": {
        "type": "generative-visual-learning", "instructions": "draw two transactions", "criterion": "names the cause",
        "concepts": ["a"], "objectives": ["O1"], "ref": {"lesson": "les", "sc": "s", "st": "t1"}, "lessonTitle": "The lesson"}}


def test_a_visual_step_needs_no_place_but_does_need_instructions():
    steps, problems = plan_steps([visual(handle="L9.S9", criterion="says why"), visual(instructions=" ")], SHOWN, CTX, OBJ)
    assert [s["activity"] for s in steps] == [{"type": "generative-visual-learning", "instructions": "draw two transactions",
                                               "criterion": "says why", "concepts": [], "objectives": []}]
    assert "needs instructions" in problems[0]


def test_a_revision_may_add_a_visual_step_for_the_plans_own_objectives():
    step = {"activity": {"type": "generative-visual-learning", "objectives": ["O1"]}}
    sub_step = {"subplan": {"steps": [{"activity": {"type": "assessment"}, "objectives": ["O1"]}]}}
    for s in (step, sub_step):
        H._own_objective_ids(s, {"O1": {"key": "o-77"}})
    assert step["activity"]["objectives"] == ["o-77"]
    assert sub_step["subplan"]["steps"][0]["objectives"] == ["o-77"]


def test_an_assessment_without_a_criterion_takes_its_objectives_or_is_dropped():
    steps, problems = plan_steps([assess(criterion="", objectives="O1"), assess(criterion="")], SHOWN, CTX, OBJ)
    assert [s["activity"]["criterion"] for s in steps] == ["names the cause"]
    assert "needs a criterion" in problems[0]


def test_subplans_nest_whatever_the_order():
    steps, problems = plan_steps([learn(1), learn(2, parent="A"), sub("A"), learn(3, parent="A"), sub("B", parent="A"),
                                  learn(4, parent="B"), learn(5, parent="B"), learn(6)], SHOWN, CTX, OBJ)
    assert not problems
    assert [s["title"] for s in steps] == ["Step 1", "Sub A", "Step 6"]
    inner = steps[1]["subplan"]["steps"]
    assert [s["title"] for s in inner] == ["Step 2", "Step 3", "Sub B"]
    assert [s["title"] for s in inner[2]["subplan"]["steps"]] == ["Step 4", "Step 5"]


def test_a_flat_plan_stays_flat_and_needless_subplans_go():
    steps, _ = plan_steps([learn(1), learn(2)], SHOWN, CTX, OBJ)
    assert [s["activity"]["type"] for s in steps] == ["explain", "explain"]
    steps, problems = plan_steps([sub("A"), learn(1, parent="A"), sub("B")], SHOWN, CTX, OBJ)
    assert [s["title"] for s in steps] == ["Step 1"]            # one step is that step, none is nothing
    assert any("no usable steps" in p for p in problems)


def test_subplans_that_cannot_be_walked_are_refused():
    steps, problems = plan_steps([sub("A", parent="B"), sub("B", parent="A"), learn(1, parent="A"), learn(2)], SHOWN)
    assert [s["title"] for s in steps] == ["Step 2"] and any("inside itself" in p for p in problems)
    deep = [sub("A"), sub("B", parent="A"), sub("C", parent="B"), learn(1, parent="C"), learn(2, parent="B"), learn(3, parent="B"), learn(4, parent="A")]
    _, problems = plan_steps(deep, SHOWN)
    assert any("too deep" in p for p in problems)


# ---- generating, end to end but for the model ----

def _generate(monkeypatch, picks, objectives=(), **req):
    seen = {}

    def stub(**inputs):
        seen.update(inputs)
        return PlanProposal(is_plan=True, title="T", objectives=list(objectives), steps=picks(inputs))
    monkeypatch.setattr(H, "propose_plan", stub)
    return H.learning_plan(LearningPlanRequest.model_validate({"target": "lock escalation", **req})), seen


def _first(catalog, title):
    return next(line.split()[0] for line in catalog.splitlines() if f"] {title}" in line)


def test_the_planner_sees_the_subgraph_with_the_learners_standing(monkeypatch):
    ctx = {"criteria": {"lookups": [{"terms": ["lock escalation"], "depth": 1}]},
           "progress": {"db.lock-escalation": {"band": "low", "mastery": .3, "evaluated": 2}}}
    out, seen = _generate(monkeypatch, lambda i: [], context=ctx)
    assert "Lock Escalation" in seen["concepts"] and "needs reinforcement (30%, 2 answers)" in seen["concepts"]
    assert "taught at L" in seen["concepts"] and "prerequisite of" in seen["relations"]
    assert len(seen["concepts"].splitlines()) <= 30


def test_an_older_client_still_gets_a_plan(monkeypatch):
    out, seen = _generate(monkeypatch, lambda i: [PlanPick(handle=i["catalog"].split("\n")[1].split()[0], why="w")])
    assert "learner: unknown" in seen["concepts"]
    assert out["result"]["steps"][0]["activity"]["type"] == "explain"


def test_a_concept_taught_in_another_lesson_brings_that_place_in(monkeypatch):
    """The lesson isn't near the words asked for; the graph says it teaches the concept."""
    ctx = {"criteria": {"lookups": [{"terms": ["token bucket"], "depth": 0}]}, "progress": {}}
    _, seen = _generate(monkeypatch, lambda i: [], target="eigenvalues", context=ctx)
    assert "oken bucket" in seen["catalog"]
    assert "taught at L" in seen["concepts"]


def test_steps_say_which_lesson_they_are_in(monkeypatch):
    out, _ = _generate(monkeypatch, lambda i: [PlanPick(handle=h, why="w") for h in [x.split()[0] for x in i["catalog"].splitlines() if " [step] " in x][:1]])
    s = out["result"]["steps"][0]["activity"]
    assert s["lessonTitle"] and s["ref"]["lesson"]


# ---- revising ----

def _snapshot(states="dvttt", depth=0, checkpoint="s2"):
    names = {"d": "done", "v": "visited", "t": "todo", "s": "skipped"}
    steps = [{"id": f"s{i}", "title": f"Old {i}", "why": "w", "state": names[s],
              "activity": {"type": "assessment"} if f"s{i}" == checkpoint else {"type": "explain", "ref": {"lesson": "les", "sc": "s", "st": f"t{i}"}}} for i, s in enumerate(states, 1)]
    return {"title": "T", "checkpoint": checkpoint, "depth": depth, "steps": steps,
            "objectives": [{"id": "obj-1", "text": "explain A", "criterion": "names the cause", "concepts": ["a"]}],
            "assessment": {"outcome": "failed", "score": .2, "criterion": "explains it",
                           "items": [{"question": "Why?", "feedback": "The cause is missing.", "score": .2, "concepts": ["a"]}]}}


def ch(op, **kw):
    return RevisionOp(**{"op": op, "why": "it helps", **kw})


def _ops(changes, **kw):
    objectives = {"O1": {"key": "obj-1", "criterion": "names the cause", "concepts": ["a"]}}
    return revision_ops(changes, PlanSnapshot.model_validate(_snapshot(**kw)), SHOWN, CTX, objectives, {"les": "Les"})


def test_every_kind_of_change_after_the_assessment():
    ops, problems = _ops([
        ch("insert", handle="L1.S1.T11", after="P2", concepts="C1", objectives="O1"),
        ch("replace", step="P3", handle="L1.S1.T12"), ch("remove", step="P4"),
        ch("move", step="P5", after="P2")])
    assert not problems
    assert [(o["op"], o.get("step"), o.get("after")) for o in ops] == [
        ("insert", None, "s2"), ("replace", "s3", None), ("remove", "s4", None), ("move", "s5", "s2")]
    assert ops[0]["new"]["concepts"] == ["a"] and ops[0]["new"]["activity"]["ref"]["st"] == "t11"


def test_what_is_behind_or_started_cannot_be_touched():
    ops, problems = _ops([ch("remove", step="P1"), ch("remove", step="P2"), ch("replace", step="P3", handle="L1.S1.T12"),
                          ch("insert", handle="L1.S1.T13", after="P1"), ch("remove", step="P9"), ch("explode", step="P4")],
                         states="dvvtt")
    assert ops == [] and len(problems) == 6


def test_one_change_per_step_and_what_is_ahead_is_not_added_again():
    ops, problems = _ops([ch("remove", step="P3"), ch("move", step="P3", after="P4"),
                          ch("insert", handle="L1.S1.T4"),                      # P4 already shows it
                          ch("insert", handle="L1.S1.T1", after="P2")])         # covered before: may be revisited
    assert [o["op"] for o in ops] == ["remove", "insert"]
    assert any("changed twice" in p for p in problems) and any("repeats a step" in p for p in problems)


def test_after_the_step_just_added_means_right_after_it():
    ops, problems = _ops([ch("insert", handle="L1.S1.T11", after="P3"), ch("insert", handle="L1.S1.T12", after="L1.S1.T11"),
                          ch("insert", activity="assess", title="Again")])     # checks what was checked, with no criterion of its own
    assert not problems
    assert [(o["after"], o["new"]["title"]) for o in ops] == [("s3", "Step 11"), ("s3", "Step 12"), ("s2", "Again")]
    assert ops[2]["new"]["activity"]["criterion"] == "explains it"


def test_what_the_outer_plan_brings_anyway_is_not_added():
    snap = {**_snapshot(), "later": [{"title": "Step 11", "ref": {"lesson": "les", "sc": "s", "st": "t11"}}]}
    ops, problems = revision_ops([ch("insert", handle="L1.S1.T11"), ch("insert", handle="L1.S1.T12")], PlanSnapshot.model_validate(snap), SHOWN, CTX, {}, {})
    assert [o["new"]["title"] for o in ops] == ["Step 12"] and "repeats a step" in problems[0]


def test_an_insert_after_a_removed_step_lands_where_it_was():
    ops, _ = _ops([ch("remove", step="P3"), ch("insert", handle="L1.S1.T11", after="P3"), ch("insert", handle="L1.S1.T12")])
    assert [o.get("after") for o in ops] == [None, "s2", "s2"]


def test_a_subplan_is_one_change_unless_it_could_not_be_entered():
    changes = [ch("insert", activity="subplan", key="A", title="Locks first", after="P2"),
               ch("insert", handle="L1.S1.T11", parent="A"), ch("insert", activity="assess", parent="A", title="Check", criterion="c")]
    ops, problems = _ops(changes)
    assert not problems and len(ops) == 1
    assert [s["activity"]["type"] for s in ops[0]["new"]["subplan"]["steps"]] == ["explain", "assessment"]
    ops, problems = _ops(changes, depth=3)
    assert ops == [] and any("too deep" in p for p in problems)


def test_a_revision_stays_small():
    ops, _ = _ops([ch("insert", handle=f"L1.S1.T{n}") for n in range(6, 18)])
    assert len(ops) == MAX_OPS


def _revise(monkeypatch, *answers):
    asked = []
    it = iter(answers)

    def stub(**inputs):
        asked.append(inputs)
        a = next(it)
        return a(inputs) if callable(a) else a
    monkeypatch.setattr(H, "propose_revision", stub)
    snap = _snapshot()
    out = H.learning_plan(LearningPlanRequest.model_validate({"operation": "revise", "target": "lock escalation", "where": {"lesson": DB},
        "context": {"criteria": {"lookups": []}, "seeds": ["db.lock-upgrade"], "progress": {}}, "plan": snap}))
    return out, asked


def test_revise_answers_ops_by_step_id_and_objective_id(monkeypatch):
    out, asked = _revise(monkeypatch, lambda i: RevisionProposal(needed=True, rationale="The cause was missing.", changes=[
        ch("insert", handle=_first(i["catalog"], "Shared to exclusive"), after="P2", objectives="O1", concepts="C1")]))
    op = out["revision"]["ops"][0]
    assert out["revision"]["rationale"] == "The cause was missing."
    assert op["after"] == "s2" and op["new"]["objectives"] == ["obj-1"] and op["new"]["concepts"] == ["db.lock-upgrade"]
    plan = asked[0]["plan"].splitlines()
    assert "THE ASSESSMENT JUST DONE" in plan[1] and "PENDING" in plan[2] and "PENDING" not in plan[0]
    assert "The cause is missing." in asked[0]["assessment"]


def test_no_change_is_an_answer(monkeypatch):
    out, _ = _revise(monkeypatch, RevisionProposal(needed=False, rationale="The next step covers it."))
    assert out == {"no_change": "The next step covers it."}


def test_an_unusable_revision_is_asked_again_once_then_given_up(monkeypatch):
    bad = RevisionProposal(needed=True, rationale="r", changes=[ch("remove", step="P1")])
    out, asked = _revise(monkeypatch, bad, bad)
    assert out == {"reason": H.NO_REVISION}
    assert len(asked) == 2 and "P1 is not a PENDING step" in asked[1]["refused"]


def test_a_failed_call_says_so(monkeypatch):
    out, asked = _revise(monkeypatch, RevisionProposal(error="busy"))
    assert out == {"reason": "busy"} and len(asked) == 1


def test_revise_needs_a_plan():
    with pytest.raises(ValidationError):
        LearningPlanRequest.model_validate({"operation": "revise", "target": "x"})


def test_standing_reaches_the_revision_too():
    ctx = LearningContext(CTX.subgraph, {"a": ConceptProgress(band="mid", mastery=.5, evaluated=2)})
    assert "partly understood (50%, 2 answers)" in ctx.concepts_text()


def test_a_step_is_one_activity_or_a_subplan_and_reads_as_what_it_is():
    from backend.experts.handlers.learning_plan.format import format_plan_steps
    from backend.experts.handlers.learning_plan.models import StepSnapshot
    from pydantic import ValidationError
    base = {"id": "s1", "title": "T", "why": "", "state": "todo"}
    for bad in ({}, {"activity": {"type": "explain"}, "subplan": {}}, {"activity": {"type": "reflect"}}, {"kind": "step"}):
        with pytest.raises(ValidationError):
            StepSnapshot.model_validate({**base, **bad})
    of = lambda **kw: StepSnapshot.model_validate({**base, **kw})
    explain = lambda **ref: of(activity={"type": "explain", "ref": {"lesson": "l", **ref}})
    steps = [explain(sc="a"), explain(sc="a", st="b"), explain(pf="p"), explain(pf="p", ps="q"), explain(glossary="g"),
             of(activity={"type": "assessment"}), of(subplan={"contains": ["x", "y"]})]
    lines = format_plan_steps(steps, "none").splitlines()
    assert [ln.split("[")[1].split("]")[0] for ln in lines] == ["scene", "step", "proof", "proof step", "term", "assess", "subplan"]
    assert "(contains: x; y)" in lines[-1]
