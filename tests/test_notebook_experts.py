"""The Notebook's operations (docs/notebook.md §6), with the model stubbed: what each program is given, what the
handler keeps of its answer (concepts only from the scope, option ids, scores in [0, 1]), and that one request runs the
structure-animation program too when the notebook program asks for motion."""
from __future__ import annotations

from types import SimpleNamespace

import pytest

from backend.experts.handlers.notebook import handler as h
from backend.experts.handlers.notebook.models import NotebookEvaluateRequest, NotebookExplainRequest, NotebookQuestionRequest
from backend.experts.modules.notebook.signature import EVALUATE_FIELDS, EXPLAIN_FIELDS, QUESTION_FIELDS, ConceptScore, QOption, Solution, VisualShape
from backend.experts.modules.structure_animation.intent import StructureAnimation
from backend.experts.modules.structure_animation.signature import AnimShape, AnimStep


@pytest.fixture
def stub(monkeypatch):
    seen = {"animate": []}

    def program(name, out):
        def run(**inputs):
            seen[name] = inputs
            return out, ""
        monkeypatch.setattr(h.intent, name, run)

    anim = StructureAnimation(title="Why", shapes=[AnimShape(id="nums", kind="array", values="2, -1, 3")],
                              steps=[AnimStep(say="Watch the sum.", action="highlight", target="nums")])
    monkeypatch.setattr(h, "run_animation", lambda **kw: seen["animate"].append(kw) or anim)
    return SimpleNamespace(program=program, seen=seen)


def test_a_question_keeps_only_scope_concepts_known_options_and_their_shapes(stub):
    stub.program("next_question", SimpleNamespace(
        question_kind="single", prompt="Which window sum comes next?", options=[QOption(id="A", text="7"), QOption(id="B", text="9")],
        correct="B, Z", reasoning="optional", answer="9", criteria="drop left, add right", concepts="dsa.sliding-window, made.up",
        difficulty="Medium", shapes=[VisualShape(id="nums", kind="array", values="1, 3, 5", owner="question"),
                                     VisualShape(id="w", kind="array", values="3, 5", owner="B"),
                                     VisualShape(id="x", kind="array", values="1", owner="Q")]))
    res = h.notebook_question(NotebookQuestionRequest(scope="dsa.sliding-window: Sliding window", scope_ids=["dsa.sliding-window"],
                                                      history="1. question ... evaluation: incorrect", progress="dsa.sliding-window: mastery 0.40",
                                                      direction="negatives", kind="single"))
    assert set(stub.seen["next_question"]) == set(QUESTION_FIELDS)
    assert stub.seen["next_question"]["working_context"] == "none"
    assert stub.seen["next_question"]["focus"] == "none"
    assert stub.seen["next_question"]["objective"] == "none"
    q = res["result"]["question"]
    # The options come back shuffled: the right one is the option saying 9, and its diagram follows it.
    nine = next(o["id"] for o in q["options"] if o["text"] == "9")
    assert (q["kind"], q["correct"], q["concepts"], q["difficulty"]) == ("single", [nine], ["dsa.sliding-window"], "medium")
    assert [s["owner"] for s in res["result"]["shapes"]] == ["question", nine]
    assert stub.seen["animate"] == []


def test_the_apps_objective_and_pattern_reach_the_question_expert(stub):
    stub.program("next_question", SimpleNamespace(question_kind="free", prompt="Why O(n)?", options=[], correct="", reasoning="required",
                                                  answer="each index is pushed and popped once", criteria="counts operations",
                                                  concepts="", difficulty="", shapes=[]))
    brief = "Learning objective: Complexity analysis\nQuestion pattern: Amortized analysis: total cost of repeated operations"
    h.notebook_question(NotebookQuestionRequest(objective=brief))
    assert stub.seen["next_question"]["objective"] == brief


def test_a_choice_question_without_options_becomes_free_form_with_required_reasoning(stub):
    stub.program("next_question", SimpleNamespace(question_kind="single", prompt="Why?", options=[], correct="A", reasoning="none",
                                                  answer="", criteria="", concepts="", difficulty="", shapes=[]))
    q = h.notebook_question(NotebookQuestionRequest())["result"]["question"]
    assert (q["kind"], q["options"], q["correct"], q["reasoning"]) == ("free", [], [], "required")


def _code_question(snippet, language="Python"):
    return SimpleNamespace(question_kind="code", prompt="Complete the update that keeps the invariant.", options=[QOption(id="A", text="x")],
                           correct="A", reasoning="optional", answer="cur = max(x, cur + x)", criteria="any equivalent update",
                           concepts="", difficulty="medium", shapes=[], language=language, snippet=snippet)


def test_a_code_question_keeps_its_snippet_with_the_missing_lines_and_no_options(stub):
    stub.program("next_question", _code_question("```python\ndef kadane(nums):\n    cur = best = nums[0]\n    for x in nums[1:]:\n        ???\n        best = max(best, cur)\n    return best\n```"))
    q = h.notebook_question(NotebookQuestionRequest(kind="code"))["result"]["question"]
    assert (q["kind"], q["options"], q["correct"]) == ("code", [], [])
    assert q["code"] == {"language": "python", "blanks": [3],
                         "lines": ["def kadane(nums):", "    cur = best = nums[0]", "    for x in nums[1:]:", "        ???",
                                   "        best = max(best, cur)", "    return best"]}


def test_a_code_question_without_a_usable_snippet_is_asked_in_words(stub):
    for snippet in ("x = 1\ny = 2", "???\n???\n???\nz = 3", ""):
        stub.program("next_question", _code_question(snippet))
        q = h.notebook_question(NotebookQuestionRequest())["result"]["question"]
        assert (q["kind"], q["reasoning"], "code" in q) == ("free", "required", False), snippet


def test_an_evaluation_scores_each_concept_and_runs_the_animation_it_asks_for_in_the_same_request(stub):
    stub.program("evaluate", SimpleNamespace(verdict="Incorrect", score=1.7, feedback="The window can grow.",
                                             concept_scores=[ConceptScore(concept="a", score=0.0), ConceptScore(concept="b", score=0.8),
                                                             ConceptScore(concept="other", score=1)],
                                             shapes=[VisualShape(id="n", kind="array", values="1", owner="feedback")],
                                             animate="the window shrinking past a negative number"))
    res = h.notebook_evaluate(NotebookEvaluateRequest(question="Which is next?", answer_key="B", concepts="a: A\nb: B", concept_ids=["a", "b"],
                                                      response="chose A", structure={"items": [{"kind": "array", "id": "nums", "items": [1]}]}))
    assert set(stub.seen["evaluate"]) == set(EVALUATE_FIELDS)
    r = res["result"]
    assert (r["verdict"], r["score"]) == ("incorrect", 1.0)
    assert r["concepts"] == [{"id": "a", "score": 0.0}, {"id": "b", "score": 0.8}]
    assert r["animation"]["steps"][0]["say"] == "Watch the sum."
    call = stub.seen["animate"][0]
    assert call["topic"].startswith("the window shrinking")
    assert "chose A" in call["context"] and call["structure"].startswith('{"items"')


def test_an_explanation_or_card_without_motion_makes_no_animation_call(stub):
    stub.program("explain", SimpleNamespace(title="Prefix sums", markdown="Use **prefix sums**.", concepts="p, q",
                                            shapes=[VisualShape(id="pre", kind="array", values="0, 2, 1", owner="question")], animate=""))
    res = h.notebook_explain(NotebookExplainRequest(question="How does prefix sum solve it?", form="card", scope_ids=["p"],
                                                    focus="The step at line 3, prefix so far [0, 3, 4]"))
    assert set(stub.seen["explain"]) == set(EXPLAIN_FIELDS)
    assert stub.seen["explain"]["form"] == "card"
    # The chat's prompt (what the student is looking at) reaches the expert.
    assert stub.seen["explain"]["focus"] == "The step at line 3, prefix so far [0, 3, 4]"
    r = res["result"]
    assert (r["title"], r["concepts"], "animation" in r) == ("Prefix sums", ["p"], False)
    assert r["shapes"][0]["owner"] == "explanation"
    assert stub.seen["animate"] == []


def test_a_failed_call_is_a_reason(stub, monkeypatch):
    monkeypatch.setattr(h.intent, "evaluate", lambda **_: (None, "boom"))
    assert h.notebook_evaluate(NotebookEvaluateRequest(question="q", response="r")) == {"reason": "boom"}


def test_the_handlers_are_registered():
    from backend.experts.registry import HANDLER_REGISTRY
    assert {"notebook_question", "notebook_evaluate", "notebook_explain"} <= set(HANDLER_REGISTRY)


def test_the_chat_gets_the_notebooks_working_context_as_a_compact_section_of_its_prompt():
    from backend.agent_tools import NOTEBOOK_MAX_LINES, NOTEBOOK_TOOL_DECL, build_system_prompt, notebook_section
    nb = {"id": "nb-1", "name": "Algorithm Patterns", "workingCellId": "c0", "total": 30, "omitted": 4,
          "cells": [{"id": f"c{i}", "type": "question", "working": i == 0, "line": "x" * 5000} for i in range(20)]}
    block = notebook_section(nb)
    assert block.startswith('\n## Notebook') and '"Algorithm Patterns"' in block
    assert block.count('\n- question') == NOTEBOOK_MAX_LINES and '[working]' in block and '… 4 more cell(s)' in block
    assert max(len(line) for line in block.split('\n')) < 1300
    assert notebook_section(None) is None and notebook_section({}) is None
    shown = '\n## Notebook\nThe student has the notebook'
    assert shown in build_system_prompt({"lessonTitle": "L", "runtime": {"notebook": nb}})
    assert shown not in build_system_prompt({"lessonTitle": "L", "runtime": {}})
    # The working cell in full: its text (lines kept) and its visual's JSON.
    nb["working"] = {"id": "c0", "type": "code", "text": "Code from a.py (python):\ndef f(x):\n    return x + 1",
                     "visual": {"title": "Recipe", "items": [{"kind": "box", "id": "s0", "title": "Start"}]}}
    block = notebook_section(nb)
    assert '### Working cell (in full)' in block and 'def f(x):\n    return x + 1' in block and '"title":"Start"' in block
    assert set(NOTEBOOK_TOOL_DECL.parameters.properties["action"].enum) == {"explain", "next_question", "card", "record_question", "note", "ask", "keep", "animate", "assess", "scope"}
    assert NOTEBOOK_TOOL_DECL.parameters.properties["scope"].enum == ["lesson", "global", "graph"]


def test_the_chat_sees_where_next_question_draws_from():
    from backend.agent_tools import notebook_section
    nb = {"id": "nb-1", "name": "DB", "cells": [], "total": 0,
          "scope": {"choice": "graph", "source": "graph", "mode": "picked", "omitted": 2,
                    "concepts": ["db.isolation-level (Isolation level)", "db.shared-lock (Shared lock)"]}}
    block = notebook_section(nb)
    assert ("Next question draws from: the concepts you picked (choice: graph): db.isolation-level (Isolation level), "
            "db.shared-lock (Shared lock) and 2 more.") in block
    nb["scope"] = {"choice": "lesson", "source": "lesson", "concepts": [], "omitted": 0,
                   "lessonConcepts": ["db.shared-lock (Shared Lock)", "cs.deadlock (Deadlock)"]}
    block = notebook_section(nb)
    assert "Next question draws from: this lesson's concepts (choice: lesson)." in block
    assert "to pick by id for the scope" in block and "db.shared-lock (Shared Lock); cs.deadlock (Deadlock)" in block


def test_options_are_shuffled_and_lettered_again_with_everything_that_is_theirs():
    import random
    question = {"options": [{"id": "A", "text": "BFS", "why": "levels first: shortest in edges"},
                            {"id": "B", "text": "DFS", "why": "deep first: a long path may come first"},
                            {"id": "C", "text": "Dijkstra", "why": "right, but weights are all 1 here"}],
                "correct": ["A"], "prompt": "Which fits?", "answer": "Level by level.", "criteria": "names the levels"}
    shapes = [{"owner": "question", "id": "g"}, {"owner": "A", "id": "a"}, {"owner": "C", "id": "c"}]
    h._shuffle_options(question, shapes, random.Random(3))
    by_text = {o["text"]: o for o in question["options"]}
    assert [o["id"] for o in question["options"]] == ["A", "B", "C"]
    assert by_text["BFS"]["why"] == "levels first: shortest in edges"
    assert question["correct"] == [by_text["BFS"]["id"]]
    owners = {s["id"]: s["owner"] for s in shapes}
    assert (owners["g"], owners["a"], owners["c"]) == ("question", by_text["BFS"]["id"], by_text["Dijkstra"]["id"])
    # No text is read or rewritten.
    assert (question["prompt"], question["answer"], question["criteria"]) == ("Which fits?", "Level by level.", "names the levels")


def test_over_many_questions_the_right_answer_lands_on_every_letter():
    import random
    rng, seen = random.Random(0), set()
    for _ in range(60):
        q = {"options": [{"id": x, "text": x} for x in "ABCD"], "correct": ["A"], "prompt": "", "answer": "", "criteria": ""}
        h._shuffle_options(q, [], rng)
        seen.add(q["correct"][0])
    assert seen == set("ABCD")


def test_a_graded_question_keeps_its_rubric_and_each_options_credit_which_moves_with_it(stub):
    stub.program("next_question", SimpleNamespace(
        question_kind="single", prompt="Count the subarrays summing to K (negatives allowed). Which approach?",
        options=[QOption(id="A", text="prefix sums + hash map", why="O(n)", score=1),
                 QOption(id="B", text="every start, running sum", why="O(n^2) but right", score=0.6),
                 QOption(id="C", text="sliding window", why="breaks with negatives", score=0)],
        correct="", reasoning="optional", answer="Prefix sums with a count of each.", criteria="names the prefix relation",
        concepts="", difficulty="medium", shapes=[],
        solutions=[Solution(approach="prefix sum + hash map", complexity="O(n)", verdict="optimal", score=1),
                   Solution(approach="brute force with running sum", complexity="O(n^2)", verdict="suboptimal", score=0.6),
                   Solution(approach="sliding window", complexity="O(n)", verdict="wrong", score=0, note="fails with negatives")]))
    q = h.notebook_question(NotebookQuestionRequest())["result"]["question"]
    credit = {o["text"]: o["score"] for o in q["options"]}
    assert credit == {"prefix sums + hash map": 1.0, "every start, running sum": 0.6, "sliding window": 0.0}
    # No `correct` given: the best-scoring option is the right one, wherever the shuffle put it.
    assert q["correct"] == [next(o["id"] for o in q["options"] if o["text"] == "prefix sums + hash map")]
    assert [(s["approach"], s["verdict"], s["score"]) for s in q["rubric"]] == [
        ("prefix sum + hash map", "optimal", 1.0), ("brute force with running sum", "suboptimal", 0.6), ("sliding window", "suboptimal", 0.0)]


def test_a_question_with_one_right_answer_has_no_rubric_and_no_credits(stub):
    stub.program("next_question", SimpleNamespace(question_kind="single", prompt="Which?", options=[QOption(id="A", text="x", score=0.5),
                 QOption(id="B", text="y")], correct="A", reasoning="none", answer="", criteria="", concepts="", difficulty="", shapes=[], solutions=[]))
    q = h.notebook_question(NotebookQuestionRequest())["result"]["question"]
    assert "rubric" not in q and all("score" not in o for o in q["options"])


def test_an_evaluation_tells_correctness_and_efficiency_apart(stub):
    stub.program("evaluate", SimpleNamespace(verdict="partial", score=0.6, feedback="Right, but it redoes work.", concept_scores=[],
                                             shapes=[], animate="", correctness="Correct", efficiency="suboptimal"))
    r = h.notebook_evaluate(NotebookEvaluateRequest(question="Q", answer_key="K", response="brute force"))["result"]
    assert (r["verdict"], r["score"], r["correctness"], r["efficiency"]) == ("partial", 0.6, "correct", "suboptimal")
    stub.program("evaluate", SimpleNamespace(verdict="correct", score=1, feedback="Yes.", concept_scores=[], shapes=[], animate="",
                                             correctness="correct", efficiency="none"))
    r = h.notebook_evaluate(NotebookEvaluateRequest(question="Q", answer_key="K", response="a"))["result"]
    assert "efficiency" not in r


def _move_out(**kw):
    base = dict(title="Dirty read", scenario="T1 sets balance 100 to 150, not committed. T2 reads balance.",
                outcome="T2 waits for T1's lock, then reads the committed value.", prompt="At Read Committed, what does T2 do?",
                options=[QOption(id="A", text="Reads 150", why="a dirty read"), QOption(id="B", text="Reads 100", why="right")],
                correct="B", answer="It reads the committed 100.", criteria="no dirty read", concepts="db.isolation, made.up",
                difficulty="Medium", variations="at Read Uncommitted; T1 commits first;  ")
    return SimpleNamespace(**{**base, **kw})


def _anim(*says):
    return StructureAnimation(title="x", shapes=[AnimShape(id="rows", kind="table", values="id, balance")],
                              steps=[AnimStep(say=s, action="highlight", target="rows") for s in says])


def test_a_next_move_question_is_animated_and_paused_where_the_outcome_starts(stub, monkeypatch):
    from backend.experts.modules.notebook.signature import NEXT_MOVE_FIELDS
    stub.program("next_move", _move_out())
    seen = []
    monkeypatch.setattr(h, "run_animation", lambda **kw: seen.append(kw) or _anim("T1 updates.", "T2 reads. What next?", "next:  T2 waits.", "T1 commits."))
    res = h.notebook_question(NotebookQuestionRequest(scope="db.isolation: Isolation levels", scope_ids=["db.isolation"],
                                                      kind="next-move", vary="earlier scenario; change: at Serializable"))
    assert set(stub.seen["next_move"]) == set(NEXT_MOVE_FIELDS)
    assert stub.seen["next_move"]["vary"] == "earlier scenario; change: at Serializable"
    assert "PART 1" in seen[0]["topic"] and "T1 sets balance" in seen[0]["topic"] and "T2 waits for" in seen[0]["topic"]
    q, anim = res["result"]["question"], res["result"]["animation"]
    assert q["kind"] == "next-move" and q["concepts"] == ["db.isolation"] and q["reasoning"] == "optional"
    assert q["move"] == {"pause": 2, "scenario": _move_out().scenario, "variations": ["at Read Uncommitted", "T1 commits first"]}
    assert [s["say"] for s in anim["steps"]] == ["T1 updates.", "T2 reads. What next?", "NEXT: T2 waits.", "T1 commits."]
    assert anim["title"] == "Dirty read"
    assert q["correct"] == [next(o["id"] for o in q["options"] if o["text"] == "Reads 100")]


def test_a_next_move_without_a_mark_pauses_at_the_last_third(stub, monkeypatch):
    stub.program("next_move", _move_out())
    monkeypatch.setattr(h, "run_animation", lambda **kw: _anim("a", "b", "c", "d", "e", "f"))
    res = h.notebook_question(NotebookQuestionRequest(kind="next-move"))
    assert res["result"]["question"]["move"]["pause"] == 4
    assert res["result"]["animation"]["steps"][4]["say"] == "NEXT: e"


def test_a_next_move_needs_a_key_and_an_animation(stub, monkeypatch):
    stub.program("next_move", _move_out(correct="Z"))
    assert "reason" in h.notebook_question(NotebookQuestionRequest(kind="next-move"))
    stub.program("next_move", _move_out())
    monkeypatch.setattr(h, "run_animation", lambda **kw: _anim("only", "two"))
    assert h.notebook_question(NotebookQuestionRequest(kind="next-move")) == {"reason": h.NO_ANIMATION}


def test_a_real_question_is_its_own_program_and_always_talked_through_in_words(stub, monkeypatch):
    monkeypatch.setattr(h.intent, "next_question", lambda **_: pytest.fail("the usual program ran"))
    stub.program("real_question", SimpleNamespace(
        question_kind="single", prompt="How much water is trapped?", options=[QOption(id="A", text="stack"), QOption(id="B", text="sort")],
        correct="A", reasoning="none", answer="Two pointers.", criteria="the lower wall bounds it", concepts="made.up", difficulty="Hard", shapes=[],
        solutions=[Solution(approach="two pointers", complexity="O(n)", verdict="optimal", score=1)]))
    q = h.notebook_question(NotebookQuestionRequest(kind="interview", scope_ids=["dsa.stack"]))["result"]["question"]
    assert set(stub.seen["real_question"]) == set(QUESTION_FIELDS) and stub.seen["real_question"]["kind"] == "free"
    assert (q["kind"], q["options"], q["correct"], q["reasoning"], q["concepts"]) == ("free", [], [], "required", [])
    assert q["rubric"][0]["approach"] == "two pointers"


def test_an_interview_is_assessed_on_its_conversation_and_tells_discovery_from_guidance(stub, monkeypatch):
    from backend.experts.modules.notebook.signature import INTERVIEW_EVALUATE_FIELDS, InterviewSkill
    monkeypatch.setattr(h.intent, "evaluate", lambda **_: pytest.fail("the usual program ran"))
    stub.program("evaluate_interview", SimpleNamespace(
        verdict="correct", score=0.7, feedback="Sound.", concept_scores=[], shapes=[], animate="", correctness="correct", efficiency="optimal",
        discovery="Guided", assistance="very", skills=[
            InterviewSkill(skill="complexity", score=-1, note="never came up"), InterviewSkill(skill="Discovery", score=0.4, note="after a hint"),
            InterviewSkill(skill="comprehension", score=2), InterviewSkill(skill="charm", score=1)]))
    r = h.notebook_evaluate(NotebookEvaluateRequest(question="Q", response="No written summary", interview=True,
                                                    conversation="Student: the lower wall bounds it"))["result"]
    assert set(stub.seen["evaluate_interview"]) == set(INTERVIEW_EVALUATE_FIELDS)
    assert stub.seen["evaluate_interview"]["conversation"] == "Student: the lower wall bounds it"
    assert r["interview"] == {"discovery": "guided", "assistance": "moderate", "skills": [
        {"skill": "comprehension", "score": 1.0, "note": ""}, {"skill": "discovery", "score": 0.4, "note": "after a hint"}]}


def test_only_the_real_question_programs_carry_the_interview_rules():
    from backend.experts.modules.notebook import signature as s
    assert s.REAL_QUESTION in s.RealQuestionSig.instructions and s.REAL_QUESTION not in s.NextQuestionSig.instructions
    assert s.INTERVIEW_ASSESSMENT in s.InterviewEvaluateSig.instructions and s.INTERVIEW_ASSESSMENT not in s.EvaluateSig.instructions
    assert set(s.InterviewEvaluateSig.output_fields) - set(s.EvaluateSig.output_fields) == {"skills", "discovery", "assistance"}


def test_the_chat_is_the_interviewer_only_while_an_interview_question_is_open():
    from backend.agent_tools import INTERVIEWER_RULES, notebook_section
    nb = {"id": "nb-1", "name": "N", "cells": [], "total": 1, "working": {"id": "c", "type": "question", "text": "Question (free): Q", "interview": True}}
    assert INTERVIEWER_RULES in notebook_section(nb)
    del nb["working"]["interview"]
    assert INTERVIEWER_RULES not in notebook_section(nb)


def test_the_interview_skills_are_the_ones_the_app_shows():
    import pathlib
    import re
    from backend.experts.modules.notebook.signature import INTERVIEW_SKILLS
    ts = (pathlib.Path(__file__).parents[1] / "src/notebook/model.ts").read_text()
    body = re.search(r"INTERVIEW_SKILLS = \{(.*?)\} as const", ts, re.S).group(1)
    assert tuple(re.findall(r"(\w+): '", body)) == INTERVIEW_SKILLS
