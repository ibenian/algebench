"""Allow alternatives: the review and Compare judge by any accepted solution, and Help me, pairing and the quiz follow
the one that is the learner's; the LM is stubbed."""
from __future__ import annotations

from backend.experts.alternatives import Alternative, alternatives_input, chosen, follow
from backend.experts.handlers.code_assist import handler as assist
from backend.experts.handlers.code_assist.models import CodeAssistRequest
from backend.experts.handlers.code_compare import handler as compare
from backend.experts.handlers.code_compare.models import CodeCompareRequest
from backend.experts.handlers.code_practice import handler as practice
from backend.experts.handlers.code_practice.models import CodePracticeRequest
from backend.experts.handlers.code_quiz import handler as quiz
from backend.experts.handlers.code_quiz.models import CodeQuizRequest
from backend.experts.modules.code_assist import intent as assist_intent
from backend.experts.modules.code_assist.intent import CanvasStep, CodeAssist
from backend.experts.modules.code_quiz import intent as quiz_intent
from backend.experts.modules.code_compare import intent as compare_intent
from backend.experts.modules.code_compare import signature as compare_sig
from backend.experts.modules.code_compare.signature import CompareMatch
from backend.experts.modules.code_practice import intent as practice_intent
from backend.experts.modules.code_practice import signature as practice_sig
from backend.experts.modules.code_practice.intent import CodeReview
from backend.experts.modules.code_practice.signature import LineNote

KAHN = {"id": "alt:kahn", "label": "Kahn", "approach": "Count what each waits for.", "code": "Count each course's prerequisites\nTake the zeros\nReturn the order"}
DFS = {"id": "alt:dfs", "label": "DFS", "code": "Visit each course\nReturn the reverse"}
BASE = dict(language="pseudocode", expected="Try every order\nReturn the first that works", typed="Count what each needs")


def test_the_choice_is_read_back_as_the_clients_id():
    alts = [Alternative(**KAHN), Alternative(**DFS)]
    assert chosen("A2", alts) == ("alt:dfs", alts[1]) and chosen(' "a1" ', alts)[0] == "alt:kahn"
    assert chosen("expected", alts) == ("expected", None)
    assert chosen("", alts) == chosen("A9", alts) == chosen("Kahn", alts) == ("", None)
    text = alternatives_input(alts, practice._numbered)
    assert "=== A1: Kahn\nCount what each waits for.\n  1 | Count each" in text and "=== A2: DFS\n  1 | Visit" in text


def test_without_alternatives_the_experts_are_asked_and_answer_as_before(monkeypatch):
    seen = {}
    monkeypatch.setattr(practice, "review_code", lambda **kw: seen.update(kw) or CodeReview(commentary="c"))
    out = practice.code_practice(CodePracticeRequest(**BASE))["result"]
    assert set(seen) == set(practice_sig.INPUT_FIELDS) and "reference" not in out and "settled" not in out
    seen.clear()
    monkeypatch.setattr(compare, "compare_code", lambda *a, **kw: seen.update(kw) or compare_intent.CodeCompare())
    assert "reference" not in compare.code_compare(CodeCompareRequest(**BASE))["result"]
    assert set(seen) == set(compare_sig.INPUT_FIELDS) | {"canvas"}
    for plain in (practice_sig.CodePracticeSig, compare_sig.CodeCompareSig, compare_sig.CodeCompareCanvasSig):
        assert "ALTERNATIVES ALLOWED" not in plain.instructions and "reference" not in plain.output_fields


def test_the_alternatives_signatures_choose_first_and_take_every_input():
    for sig, plain in ((practice_sig.CodePracticeAltSig, practice_sig.CodePracticeSig), (compare_sig.CodeCompareAltSig, compare_sig.CodeCompareSig),
                       (compare_sig.CodeCompareAltCanvasSig, compare_sig.CodeCompareCanvasSig)):
        assert next(iter(sig.output_fields)) == "reference"
        assert set(sig.input_fields) == set(plain.input_fields) | {"alternatives"}
        assert "One solution at a time" in sig.instructions and "{" not in sig.instructions.split("ALTERNATIVES ALLOWED")[1]


def test_a_review_says_which_solution_it_judged_by_and_drops_settled_issues(monkeypatch):
    seen = {}
    monkeypatch.setattr(practice, "review_code", lambda **kw: seen.update(kw) or CodeReview(reference="A1", verdict="partial", settled=[1]))
    req = CodePracticeRequest(**{**BASE, "typed": "one\ntwo\nthree"}, previous="one\ntwo", alternatives=[KAHN, DFS],
                              open_notes=[{"line": 1, "note": "of the old approach"}, {"line": 2, "note": "still wrong"}])
    out = practice.code_practice(req)["result"]
    assert "=== A2: DFS" in seen["alternatives"] and out["reference"] == "alt:kahn"
    assert [n["note"] for n in out["line_notes"]] == ["still wrong"]


def _compare(monkeypatch, reference, alternatives=(KAHN, DFS)):
    from types import SimpleNamespace
    raw = SimpleNamespace(reference=reference, summary="s", closing="c", same_behaviour=False, steps=[], debrief=[],
                          matches=[CompareMatch(original_from=1, original_to=1, yours_from=1, yours_to=1, verdict="equivalent")])
    monkeypatch.setattr(compare_intent, "_comparer", lambda *a: lambda **kw: raw)
    return compare.code_compare(CodeCompareRequest(**BASE, alternatives=list(alternatives)))["result"]


def test_a_comparison_is_placed_on_the_solution_it_chose(monkeypatch):
    out = _compare(monkeypatch, "A1")
    assert out["reference"] == "alt:kahn" and out["matches"][1]["original_to"] == 3, "three lines, as Kahn has"
    out = _compare(monkeypatch, "")
    assert out["reference"] == "" and out["matches"][1]["original_to"] == 2, "undecided: the one it started from"


def test_the_model_call_uses_the_alternatives_signature_only_with_alternatives():
    compare_intent._comparer.cache_clear()
    assert "reference" in compare_intent._comparer(False, True).predict.signature.output_fields
    assert "reference" not in compare_intent._comparer(False, False).predict.signature.output_fields
    assert "settled" in practice_intent._coach(True).predict.signature.output_fields
    assert "settled" not in practice_intent._coach().predict.signature.output_fields


PY_KAHN = {"id": "alt:kahn", "label": "Kahn", "code": "def find_order(n, pre):\n    queue = deque()\n    return list(queue)"}
PY_BASE = dict(language="python", expected="def brute(n, pre):\n    for p in permutations(range(n)):\n        return p", first_line=4,
               typed="def order(n, pre):\n    q = deque()\n    return done", match=[{"typed": 1, "score": 60, "reference": 4}])


def test_code_that_may_be_any_solution_is_not_measured_against_this_one(monkeypatch):
    inputs = practice.render_inputs(CodePracticeRequest(**PY_BASE, alternatives=[PY_KAHN]))
    assert inputs["match"] == inputs["missing"] == practice.ANY_SOLUTION
    assert "`done`" in inputs["name_issues"] and "deque" not in inputs["name_issues"], "another solution's import is no slip"
    monkeypatch.setattr(practice, "review_code", lambda **kw: CodeReview(reference="A1", verdict="correct", score=100, complete=True))
    out = practice.code_practice(CodePracticeRequest(**PY_BASE, alternatives=[PY_KAHN]))["result"]
    assert (out["score"], out["verdict"], out["complete"], out["reference"]) == (100, "correct", True, "alt:kahn")


def test_code_without_alternatives_is_measured_as_before(monkeypatch):
    inputs = practice.render_inputs(CodePracticeRequest(**PY_BASE))
    assert "60% like reference line 4" in inputs["match"] and "line 5:" in inputs["missing"] and "deque" in inputs["name_issues"]
    monkeypatch.setattr(practice, "review_code", lambda **kw: CodeReview(verdict="correct", score=100))
    out = practice.code_practice(CodePracticeRequest(**PY_BASE))["result"]
    assert (out["score"], out["verdict"]) == (90, "close")


# --- What was recognised before, and a solution whose pseudocode isn't there ---------------------------------------


def test_the_judges_are_told_what_was_recognised_and_which_solution_is_given_as_its_program(monkeypatch):
    alts = [Alternative(**KAHN), Alternative(**DFS, form="program")]
    text = alternatives_input(alts, practice._numbered, "alt:dfs")
    assert "=== A2: DFS\n(Its pseudocode is not available" in text and "(Its pseudocode" not in text.split("=== A2")[0]
    assert text.endswith("another approach.") and "Recognised before: A2." in text
    assert "Recognised before: expected." in alternatives_input(alts, practice._numbered, "expected")
    assert "Recognised" not in alternatives_input(alts, practice._numbered) + alternatives_input(alts, practice._numbered, "alt:gone")
    seen = {}
    monkeypatch.setattr(practice, "review_code", lambda **kw: seen.update(kw) or CodeReview(reference="A2", verdict="correct", score=100, complete=True))
    out = practice.code_practice(CodePracticeRequest(**BASE, alternatives=[KAHN, {**DFS, "form": "program"}], solution="alt:kahn"))["result"]
    assert "Recognised before: A1." in seen["alternatives"]
    assert (out["reference"], out["verdict"], out["complete"]) == ("alt:dfs", "correct", True), "accepted by its program alone"


# --- Help me, pairing and the quiz follow the solution that is theirs ----------------------------------------------


def _follow(**kw):
    return follow(CodeAssistRequest(**{**BASE, **kw}), practice._numbered)


def test_help_is_turned_to_the_recognised_solution_and_keeps_the_blocks_own_among_the_others():
    section = {"title": "t", "hint": "", "start": 4, "end": 5}
    req, inputs = _follow(first_line=4, section=section, alternatives=[KAHN, DFS], solution="alt:kahn")
    assert req.expected == KAHN["code"] and req.first_line == 1 and req.section is None
    assert [a.id for a in req.alternatives] == ["expected", "alt:dfs"] and "Try every order" in inputs["alternatives"]
    assert inputs["solution"] == "recognised" and "Kahn" not in inputs["alternatives"]


def test_help_says_when_no_solution_is_recognised_and_is_untouched_without_alternatives():
    req, inputs = _follow(alternatives=[KAHN, DFS])
    assert req.expected == BASE["expected"] and inputs["solution"] == "open"
    assert _follow(alternatives=[KAHN], solution="alt:gone")[1]["solution"] == "open"
    assert _follow(alternatives=[KAHN], solution="expected")[1]["solution"] == "recognised"
    plain = CodeAssistRequest(**BASE)
    assert follow(plain, practice._numbered) == (plain, {})


def test_a_recognised_solution_without_pseudocode_is_followed_by_its_program():
    req, inputs = _follow(alternatives=[{**KAHN, "form": "program"}], solution="alt:kahn")
    assert req.expected == KAHN["code"] and "is its program" in inputs["solution"]


def test_help_me_and_pairing_reach_the_model_with_the_learners_solution(monkeypatch):
    seen = {}
    monkeypatch.setattr(assist, "assist_code", lambda scope, **kw: seen.update(kw) or CodeAssist(
        steps=[CanvasStep(say="Next.", code="Count what each needs\nTake the zeros")]))
    out = assist.code_assist(CodeAssistRequest(**BASE, scope="pair", alternatives=[KAHN, DFS], solution="alt:kahn"))
    assert "Take the zeros" in seen["expected"] and seen["solution"] == "recognised" and "alternatives" in seen
    assert out["result"]["steps"][0]["code"] == "Count what each needs\nTake ", "only a start of THEIR solution's line"
    seen.clear()
    out = assist.code_assist(CodeAssistRequest(**BASE, scope="pair", alternatives=[KAHN, DFS]))
    assert out["result"]["steps"][0]["code"] == "Count what each needs\nTake ", "undecided: a line of any solution is theirs to write"
    seen.clear()
    assist.code_assist(CodeAssistRequest(**BASE, scope="next"))
    assert "alternatives" not in seen and "solution" not in seen


def test_the_quiz_asks_and_judges_by_the_learners_solution(monkeypatch):
    seen = {}
    monkeypatch.setattr(quiz, "ask_question", lambda **kw: seen.update(kw) or quiz_intent.QuizQuestion(question="Why?"))
    quiz.code_quiz(CodeQuizRequest(**BASE, alternatives=[KAHN, DFS], solution="alt:dfs"))
    assert "Visit each course" in seen["expected"] and seen["solution"] == "recognised"
    seen.clear()
    monkeypatch.setattr(quiz, "grade_answer", lambda **kw: seen.update(kw) or quiz_intent.QuizVerdict())
    quiz.code_quiz(CodeQuizRequest(**BASE, mode="grade", question="Why?", answer="So", alternatives=[KAHN, DFS], solution="alt:dfs"))
    assert "Visit each course" in seen["expected"] and "A2" in seen["alternatives"]
    seen.clear()
    quiz.code_quiz(CodeQuizRequest(**BASE, mode="grade", question="Why?", answer="So"))
    assert "alternatives" not in seen and "solution" not in seen


def test_the_helpers_signatures_carry_the_rules_only_with_alternatives():
    for make in (assist_intent._assistant, quiz_intent._asker, quiz_intent._grader):
        plain, own = make().predict.signature, make(solutions=True).predict.signature
        assert set(own.input_fields) == set(plain.input_fields) | {"alternatives", "solution"} and set(own.output_fields) == set(plain.output_fields)
        assert "ALTERNATIVES ALLOWED" in own.instructions and "ALTERNATIVES ALLOWED" not in plain.instructions
        assert "{own}" not in own.instructions
