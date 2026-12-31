"""The pseudocode-generation handler: its rule-based section checks and its bounded retry; the LM is stubbed."""
from __future__ import annotations

from backend.experts.handlers.pseudocode_generation import handler as h
from backend.experts.handlers.pseudocode_generation.models import PseudocodeGenerationRequest
from backend.experts.modules.pseudocode_generation.intent import PseudocodeDraft
from backend.experts.modules.pseudocode_generation.signature import INPUT_FIELDS

SOURCE = "class B:\n    def __init__(self):\n        self.b = {}\n\n    def allow(self, u):\n        t = self.b.get(u, 3)\n        return t >= 1"
SECTIONS = [{"id": "init", "title": "One map", "from": 1, "to": 3}, {"id": "decide", "title": "Decide", "from": 5, "to": 7, "hint": "At least one"}]
PSEUDO = "Function Create():\n    b ← an empty map\n\nFunction Allow(u):\n    t ← the user's tokens, else 3\n    Return t ≥ 1"


def _req(sections=SECTIONS) -> PseudocodeGenerationRequest:
    return PseudocodeGenerationRequest(source=SOURCE, language="python", path="x/b.py", sections=sections)


def test_inputs_cover_the_signature_with_the_sections_listed():
    inputs = h.render_inputs(_req())
    assert set(inputs) == set(INPUT_FIELDS)
    assert "init | One map | lines 1–3" in inputs["sections"] and "decide | Decide | lines 5–7 | At least one" in inputs["sections"]
    assert "1 | class B:" in inputs["source"] and h.render_inputs(_req([]))["sections"] == "none"
MARKED = "@section init\nFunction Create():\n    b ← an empty map\n\n@section decide\nFunction Allow(u):\n    t ← the user's tokens, else 3\n    Return t ≥ 1"


def test_markers_give_the_ranges_and_are_removed():
    text, secs = h.split_marked(MARKED)
    assert text == PSEUDO and secs == [("init", 1, 2), ("decide", 4, 6)]
    assert h.problems_of(text, secs, ["init", "decide"], cover=True) == []


def test_blank_lines_and_a_leading_marker_are_trimmed_and_an_empty_section_is_named():
    text, secs = h.split_marked("\n@section init\n\nFunction Create():\n\n@section decide\n\n")
    assert text == "Function Create():" and secs == [("init", 1, 1), ("decide", 0, -1)]
    assert 'section "decide" has no lines under its @section marker' in h.problems_of(text, secs, ["init", "decide"])


def test_missing_extra_and_duplicate_ids_are_each_named():
    text, secs = h.split_marked("@section init\nA\n@section init\nB\n@section extra\nC")
    p = "\n".join(h.problems_of(text, secs, ["init", "decide"]))
    assert 'section "decide" is missing' in p and 'section "extra" is not one of' in p and 'section "init" is given 2 times' in p


def test_lines_before_the_first_marker_open_the_first_section():
    text, secs = h.split_marked("Function Create():\n@section init\n    b ← an empty map\n@section decide\n    Return b")
    assert secs == [("init", 1, 2), ("decide", 3, 3)] and h.problems_of(text, secs, ["init", "decide"], cover=True) == []


def test_a_line_in_no_section_is_a_problem_when_the_program_is_all_sections():
    gap = h.problems_of(PSEUDO, [("init", 1, 2), ("decide", 4, 5)], ["init", "decide"], cover=True)
    assert len(gap) == 1 and 'line 6 ("Return t ≥ 1") is in no section' in gap[0]


def test_no_source_sections_needs_none():
    assert h.problems_of(PSEUDO, [], []) == []
    assert h.problems_of("  ", [], []) == ["pseudocode: it is empty"]


def test_when_the_program_is_all_sections():
    from backend.experts.handlers.pseudocode_generation.models import SourceSection
    assert h.covers_all(SOURCE, [SourceSection(**x) for x in SECTIONS])
    assert not h.covers_all(SOURCE, [SourceSection(**SECTIONS[0])])


def _stub(monkeypatch, drafts):
    calls = []

    def write(**inputs):
        calls.append(inputs)
        return drafts[len(calls) - 1]
    monkeypatch.setattr(h, "write", write)
    return calls


def test_a_failed_check_is_fed_back_and_the_clean_retry_is_returned(monkeypatch):
    calls = _stub(monkeypatch, [PseudocodeDraft(pseudocode=MARKED.replace("@section decide", "@section refill")),
                                PseudocodeDraft(pseudocode="```\n" + MARKED + "\n```")])
    out = h.pseudocode_generation(_req())
    assert len(calls) == 2 and calls[0]["feedback"] == "none"
    assert 'section "decide" is missing' in calls[1]["feedback"] and "@section refill" in calls[1]["feedback"]
    assert out["result"]["pseudocode"] == PSEUDO
    assert out["result"]["sections"] == [{"id": "init", "title": "One map", "from": 1, "to": 2},
                                         {"id": "decide", "title": "Decide", "from": 4, "to": 6, "hint": "At least one"}]
    assert out["result"]["annotations"] == []


def test_retries_are_bounded_and_end_in_a_reason(monkeypatch):
    calls = _stub(monkeypatch, [PseudocodeDraft(pseudocode="@section init\nA")] * h.MAX_ATTEMPTS)
    assert h.pseudocode_generation(_req()) == {"reason": h.FAILED} and len(calls) == h.MAX_ATTEMPTS


def test_without_source_sections_markers_are_dropped(monkeypatch):
    _stub(monkeypatch, [PseudocodeDraft(pseudocode=MARKED)])
    assert h.pseudocode_generation(_req([])) == {"result": {"pseudocode": PSEUDO, "sections": [], "annotations": []}}


def test_a_failed_call_is_its_reason(monkeypatch):
    _stub(monkeypatch, [PseudocodeDraft(error="quota")])
    assert h.pseudocode_generation(_req()) == {"reason": "quota"}


def test_notes_by_name_quoted_block_and_quoted_expression():
    own = [h.SourceAnnotation(name="b", text="Each user's tokens.", concepts={"main": "sysd.token-bucket"})]
    notes, bad = h.parse_annotations("b | The tokens each user has.\n`Function Allow(u):` .. `Return t ≥ 1` | Decide.\n`t ≥ 1` | One left.", PSEUDO, own)
    assert bad == []
    col = PSEUDO.split("\n")[5].index("t ≥ 1")
    assert notes == [{"name": "b", "text": "The tokens each user has.", "concepts": {"main": "sysd.token-bucket"}},
                     {"line": 4, "endLine": 6, "text": "Decide."},
                     {"line": 6, "col": col, "endCol": col + 5, "text": "One left."}]


def test_notes_that_do_not_hold_are_problems():
    _, bad = h.parse_annotations("rate | No such name.\nb | Once.\nb | Twice.\n`Nope` .. `Return t ≥ 1` | Block.\n`t > 1` | Not there.\n`u` | Many.\nno separator", PSEUDO)
    text = "\n".join(bad)
    assert 'annotation "rate": no such name' in text and 'annotation "b" is given twice' in text
    assert "`Nope` is not a whole line" in text and "`t > 1`: it is not written" in text and "`u`: it is written" in text
    assert "is not `target | text`" in text
    assert h.has_name(PSEUDO, "b") and not h.has_name(PSEUDO, "Allo")


def test_a_bad_note_is_dropped_without_another_call(monkeypatch):
    calls = _stub(monkeypatch, [PseudocodeDraft(pseudocode=MARKED, annotations="zz | Nope.\nb | The map.")])
    out = h.pseudocode_generation(_req())
    assert len(calls) == 1 and out["result"]["annotations"] == [{"name": "b", "text": "The map."}]


def test_a_section_retry_carries_the_notes_problems_too(monkeypatch):
    calls = _stub(monkeypatch, [PseudocodeDraft(pseudocode="@section init\nA", annotations="zz | Nope."), PseudocodeDraft(pseudocode=MARKED)])
    h.pseudocode_generation(_req())
    assert len(calls) == 2 and 'annotation "zz"' in calls[1]["feedback"] and 'section "decide" is missing' in calls[1]["feedback"]


def test_the_codes_own_notes_are_sent():
    req = PseudocodeGenerationRequest(source=SOURCE, sections=SECTIONS, annotations=[{"name": "u", "text": "The  user."}, {"line": 5, "endLine": 7, "text": "Allow."}])
    assert h.render_inputs(req)["annotations"] == "u | The user.\nlines 5-7 | Allow."


def test_a_repeated_block_end_is_placed_by_the_other_end():
    text = "Function A():\n    Take the lock:\n        x ← 1\nFunction B():\n    Take the lock:\n        y ← 2"
    notes, bad = h.parse_annotations("`Take the lock:` .. `y ← 2` | B's part.\n`Function A():` .. `Take the lock:` | A's start.", text)
    assert bad == [] and notes == [{"line": 5, "endLine": 6, "text": "B's part."}, {"line": 1, "endLine": 2, "text": "A's start."}]
    _, bad = h.parse_annotations("`Take the lock:` .. `Take the lock:` | Both repeat.", text)
    assert bad and "2 lines of the pseudocode" in bad[0]


def test_an_unquoted_phrase_written_once_is_kept_as_an_expression():
    notes, bad = h.parse_annotations("Allow(u) | The check.", PSEUDO)
    assert bad == [] and notes == [{"line": 4, "col": 9, "endCol": 17, "text": "The check."}]


def _program(path, **kw) -> dict:
    return {"source": SOURCE, "language": "python", "path": path, "sections": SECTIONS, **kw}


def test_several_programs_are_written_in_one_call_each_with_its_own(monkeypatch):
    from backend.experts.modules.pseudocode_generation.signature import PseudocodeBatchSig
    calls = _stub(monkeypatch, [PseudocodeDraft(pseudocode=f"@program 1\n{MARKED}\n@program 2\n{MARKED.replace('Allow', 'Admit')}",
                                                annotations="@program 1\nb | the buckets\n@program 2\nt | the tokens")])
    out = h.pseudocode_generation(PseudocodeGenerationRequest(programs=[_program("a.py"), _program("b.py")]))["results"]
    assert len(calls) == 1 and set(calls[0]) == set(PseudocodeBatchSig.input_fields)
    assert "=== @program 2" in calls[0]["programs"] and "File: b.py" in calls[0]["programs"]
    assert ["Admit" in r["result"]["pseudocode"] for r in out] == [False, True]
    assert [r["result"]["annotations"][0]["name"] for r in out] == ["b", "t"]
    assert [s["id"] for s in out[1]["result"]["sections"]] == ["init", "decide"]


def test_a_batch_retries_only_what_failed_and_keeps_the_rest(monkeypatch):
    bad = MARKED.replace("@section decide", "@section refill")
    calls = _stub(monkeypatch, [PseudocodeDraft(pseudocode=f"@program 1\n{MARKED}\n@program 2\n{bad}")] + [PseudocodeDraft(pseudocode=f"@program 2\n{bad}")] * 2)
    out = h.pseudocode_generation(PseudocodeGenerationRequest(programs=[_program("a.py"), _program("b.py")]))["results"]
    assert len(calls) == h.MAX_ATTEMPTS and "a.py" not in calls[1]["programs"] and "@program 2\nsection" in calls[1]["feedback"]
    assert out[0]["result"]["pseudocode"] == PSEUDO and out[1] == {"reason": h.FAILED}


def test_a_request_is_one_program_or_several():
    import pytest
    from pydantic import ValidationError
    for bad in ({}, {"source": SOURCE, "programs": [_program("a.py")]}):
        with pytest.raises(ValidationError):
            PseudocodeGenerationRequest(**bad)


# --- Written again (Regenerate) ------------------------------------------------------------------------------------


def test_regenerating_sends_the_pseudocode_there_is_and_what_is_wanted(monkeypatch):
    seen = []
    monkeypatch.setattr(h, "write", lambda **kw: seen.append(kw) or PseudocodeDraft(pseudocode=MARKED))
    base = _req().model_dump(by_alias=True, exclude={"programs"})
    out = h.pseudocode_generation(PseudocodeGenerationRequest(**{**base, "current": PSEUDO, "instructions": " Shorter names. "}))
    assert out["result"]["pseudocode"] == PSEUDO and [s["id"] for s in out["result"]["sections"]] == ["init", "decide"]
    assert (seen[0]["current"], seen[0]["wanted"]) == (PSEUDO, "Shorter names.") and "1 | class B:" in seen[0]["source"]
    h.pseudocode_generation(PseudocodeGenerationRequest(**{**base, "current": PSEUDO}))
    assert seen[1]["wanted"] == "none"
    h.pseudocode_generation(_req())
    assert set(seen[2]) == set(INPUT_FIELDS), "a first writing is asked exactly as before"


def test_a_regeneration_that_loses_a_section_is_asked_again_then_fails_with_a_reason(monkeypatch):
    seen = []
    monkeypatch.setattr(h, "write", lambda **kw: seen.append(kw) or PseudocodeDraft(pseudocode="@section init\nFunction Create():"))
    out = h.pseudocode_generation(PseudocodeGenerationRequest(**{**_req().model_dump(by_alias=True, exclude={"programs"}), "current": PSEUDO}))
    assert out == {"reason": h.FAILED} and len(seen) == h.MAX_ATTEMPTS
    assert all(kw["current"] == PSEUDO for kw in seen) and "decide" in seen[1]["feedback"]


def test_the_rewriters_signature_keeps_the_algorithm_and_every_rule_of_the_writer():
    from backend.experts.modules.pseudocode_generation import intent, signature
    sig = intent._writer(again=True).predict.signature
    assert set(sig.input_fields) == set(INPUT_FIELDS) | {"current", "wanted"}
    assert signature.PseudocodeGenerationSig.instructions in sig.instructions and "the algorithm stays the one in" in sig.instructions
    assert "WRITTEN AGAIN" not in intent._writer().predict.signature.instructions


def test_instructions_need_the_current_pseudocode_of_one_program():
    import pytest
    from pydantic import ValidationError
    for bad in ({"source": SOURCE, "instructions": "x"}, {"programs": [{"source": SOURCE}], "current": PSEUDO}):
        with pytest.raises(ValidationError):
            PseudocodeGenerationRequest(**bad)


def test_a_function_note_says_what_it_returns():
    notes, problems = h.parse_annotations("Allow | Decides one request.\nreturns Allow | Whether it goes through.\nu | Who asks.", PSEUDO)
    assert problems == [] and notes == [{"name": "Allow", "text": "Decides one request.", "returns": "Whether it goes through."}, {"name": "u", "text": "Who asks."}]
    _, problems = h.parse_annotations("returns Create | Nothing.", PSEUDO)
    assert "Create has no note of its own" in problems[0]


def test_the_programs_function_notes_reach_the_writer_whole():
    req = PseudocodeGenerationRequest(source=SOURCE, annotations=[{"name": "allow", "text": "Decides.", "args": {"u": "Who asks."}, "returns": "True or False."}])
    assert h.render_inputs(req)["annotations"] == "allow | Decides. · u: Who asks. · returns: True or False."


# ── A proof in place of a program (its proof text) ──────────────────────────────────────────────────────────────────

PROOF = {"language": "proof", "path": "proofs/p.proof", "source": "Proof: P\nGoal: x\n1. [step] A\n   Because: b",
         "sections": [{"id": "proof-goal", "title": "The claim", "from": 1, "to": 2}, {"id": "p-1", "title": "A", "from": 3, "to": 4}]}


def test_a_proof_text_is_checked_section_for_step(monkeypatch):
    seen = _stub(monkeypatch, [PseudocodeDraft(pseudocode="@section proof-goal\nClaim: x"),
                               PseudocodeDraft(pseudocode="@section proof-goal\nClaim: x\n@section p-1\n    So x, because b ∎", annotations="`because b` | why")])
    out = h.pseudocode_generation(PseudocodeGenerationRequest(**PROOF))["result"]
    assert [(s["id"], s["from"], s["to"]) for s in out["sections"]] == [("proof-goal", 1, 1), ("p-1", 2, 2)]
    assert out["annotations"][0]["line"] == 2 and 'section "p-1" is missing' in seen[1]["feedback"] and seen[0]["language"] == "proof"


def test_a_proof_has_its_own_writer_with_the_same_fields():
    from backend.experts.modules.pseudocode_generation import intent
    from backend.experts.modules.pseudocode_generation.signature import ProofTextRewriteSig, ProofTextSig, PseudocodeGenerationSig
    assert tuple(ProofTextSig.input_fields) == INPUT_FIELDS and tuple(ProofTextSig.output_fields) == tuple(PseudocodeGenerationSig.output_fields)
    assert "`Where:`" in ProofTextSig.instructions
    assert "no LaTeX" in ProofTextSig.instructions and ProofTextRewriteSig.instructions.startswith(ProofTextSig.instructions)
    assert intent._writer(proof=True).predict.signature.instructions == ProofTextSig.instructions


def test_a_proof_is_not_one_of_several_programs():
    import pytest
    with pytest.raises(ValueError):
        PseudocodeGenerationRequest(programs=[PROOF])


def test_a_typed_proof_is_judged_by_its_argument():
    from backend.experts.handlers.code_compare.handler import exercise
    from backend.experts.handlers.code_practice.handler import PROOF_NOTE, PSEUDOCODE_NOTE, is_pseudocode, prose_note
    assert is_pseudocode("proof") and prose_note("proof") == PROOF_NOTE and prose_note("pseudocode") == PSEUDOCODE_NOTE
    assert exercise("proof").startswith("PROOF EXERCISE") and exercise("pseudocode").startswith("PSEUDOCODE EXERCISE") and exercise("python") == ""
