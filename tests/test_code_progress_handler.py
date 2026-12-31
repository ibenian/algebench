"""The code-progress handler: its inputs and what is kept of the answer; the LM is stubbed."""
from __future__ import annotations

from types import SimpleNamespace

from backend.experts.handlers.code_progress import handler as h
from backend.experts.handlers.code_progress.models import CodeProgressRequest
from backend.experts.modules.code_progress import intent
from backend.experts.modules.code_progress.signature import FIELDS


def _req(**kw) -> CodeProgressRequest:
    return CodeProgressRequest(**{**dict(
        language="python", expected="def f(xs):\n    return sum(xs)", first_line=10, typed="def f(a):\n    return sum(a)",
        parts=[{"title": "The sum", "from_line": 10, "to_line": 11}], of=3,
        concepts=[{"id": "sum", "label": "Sum", "category": "problem", "hops": 0}, {"id": "fold", "label": "Fold", "hops": 1}]), **kw})


def _answers(monkeypatch, moves):
    monkeypatch.setattr(intent, "_judge", lambda: (lambda **_: SimpleNamespace(moves=moves)))


def test_the_inputs_name_the_part_and_the_concepts_around():
    got = h.progress_inputs(_req())
    assert set(got) == set(FIELDS)
    assert '"The sum", lines 10-11' in got["part"] and "1 of the function's 3 parts" in got["part"]
    assert got["concepts"] == "sum | Sum | problem | 0\nfold | Fold |  | 1"


def test_only_the_concepts_it_was_given_move_each_once_by_a_share(monkeypatch):
    _answers(monkeypatch, [{"concept": "sum", "amount": 40}, {"concept": "sum", "amount": 90}, {"concept": "made-up", "amount": 50},
                           {"concept": "fold", "amount": 250}, "junk", {"concept": "fold"}])
    assert h.code_progress(_req()) == {"result": {"moves": [{"concept": "sum", "amount": .4}, {"concept": "fold", "amount": 1.0}]}}


def test_nothing_moves_by_zero(monkeypatch):
    _answers(monkeypatch, [{"concept": "sum", "amount": 0}, {"concept": "fold", "amount": "a lot"}])
    assert h.code_progress(_req()) == {"result": {"moves": []}}


def test_a_failed_call_is_a_reason(monkeypatch):
    def broken(**_):
        raise RuntimeError("no")
    monkeypatch.setattr(intent, "_judge", lambda: broken)
    assert "reason" in h.code_progress(_req())
