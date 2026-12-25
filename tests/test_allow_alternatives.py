"""Allow alternatives: the review and Compare judge by any accepted solution; the LM is stubbed."""
from __future__ import annotations

from backend.experts.alternatives import Alternative, alternatives_input, chosen
from backend.experts.handlers.code_compare import handler as compare
from backend.experts.handlers.code_compare.models import CodeCompareRequest
from backend.experts.handlers.code_practice import handler as practice
from backend.experts.handlers.code_practice.models import CodePracticeRequest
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
