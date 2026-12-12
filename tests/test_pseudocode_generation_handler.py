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


def test_exact_ids_on_valid_ranges_pass():
    secs, bad = h.parse_sections("init: 1-2\ndecide: 4–6")
    assert bad == [] and h.problems_of(PSEUDO, secs, ["init", "decide"]) == []


def test_missing_extra_duplicate_and_bad_ranges_are_each_named():
    secs, _ = h.parse_sections("init: 1-2\ninit: 4-4\nextra: 5-6\nwhere: 0-9")
    p = "\n".join(h.problems_of(PSEUDO, secs, ["init", "decide"]))
    assert 'section "decide" is missing' in p
    assert 'section "extra" is not one of' in p and 'section "where" is not one of' in p
    assert 'section "init" is given 2 times' in p
    assert 'section "where": lines 0–9 are not a range' in p


def test_overlaps_blank_ranges_and_unreadable_lines_are_problems():
    secs, bad = h.parse_sections("init: 1-4\ndecide: 3-6\nthe rest")
    assert bad and "is not `id: from-to`" in bad[0]
    assert any("overlap" in x for x in h.problems_of(PSEUDO, secs, ["init", "decide"]))
    secs, _ = h.parse_sections("init: 3-3\ndecide: 4-6")
    assert any("are blank" in x for x in h.problems_of(PSEUDO, secs, ["init", "decide"]))


def test_no_source_sections_needs_none():
    assert h.problems_of(PSEUDO, [], []) == []
    assert h.problems_of("  ", [], []) == ["pseudocode: it is empty"]


def _stub(monkeypatch, drafts):
    calls = []

    def write(**inputs):
        calls.append(inputs)
        return drafts[len(calls) - 1]
    monkeypatch.setattr(h, "write", write)
    return calls


def test_a_failed_check_is_fed_back_and_the_clean_retry_is_returned(monkeypatch):
    calls = _stub(monkeypatch, [PseudocodeDraft(pseudocode=PSEUDO, sections="init: 1-2\nrefill: 4-6"),
                                PseudocodeDraft(pseudocode="```\n" + PSEUDO + "\n```", sections="decide: 4-6\ninit: 1-2")])
    out = h.pseudocode_generation(_req())
    assert len(calls) == 2 and calls[0]["feedback"] == "none"
    assert 'section "decide" is missing' in calls[1]["feedback"] and 'section "refill" is not one of' in calls[1]["feedback"]
    assert out["result"]["pseudocode"] == PSEUDO
    assert out["result"]["sections"] == [{"id": "init", "title": "One map", "from": 1, "to": 2},
                                         {"id": "decide", "title": "Decide", "from": 4, "to": 6, "hint": "At least one"}]


def test_retries_are_bounded_and_end_in_a_reason(monkeypatch):
    bad = PseudocodeDraft(pseudocode=PSEUDO, sections="init: 1-2")
    calls = _stub(monkeypatch, [bad] * h.MAX_ATTEMPTS)
    out = h.pseudocode_generation(_req())
    assert len(calls) == h.MAX_ATTEMPTS and out == {"reason": h.FAILED}


def test_without_source_sections_any_written_sections_are_dropped(monkeypatch):
    _stub(monkeypatch, [PseudocodeDraft(pseudocode=PSEUDO, sections="made-up: 1-2")])
    assert h.pseudocode_generation(_req([])) == {"result": {"pseudocode": PSEUDO, "sections": []}}


def test_a_failed_call_is_its_reason(monkeypatch):
    _stub(monkeypatch, [PseudocodeDraft(error="quota")])
    assert h.pseudocode_generation(_req()) == {"reason": "quota"}
