"""Animation suggestions: the expert behind the Animation tab's ⋯ menu.

The model is stubbed; what is checked is the wire: the inputs the model gets (the code, the run, `none` without one,
the animation expert's capabilities), the answer's shape, and the cleaning (no label twice, none without a request)."""
from __future__ import annotations

import pytest
from pydantic import ValidationError

from backend.experts.handlers.animation_suggestions import handler as h
from backend.experts.handlers.animation_suggestions.models import AnimationSuggestionsRequest
from backend.experts.modules.animation_suggestions.intent import MAX_SUGGESTIONS, AnimationSuggestions, clean_suggestions
from backend.experts.modules.animation_suggestions.signature import CAPABILITIES, INPUT_FIELDS, AnimSuggestion

CODE = "interview/rate_limiter_log.py\n1: class SlidingLog:\n2:     def allow(self, user, now):"


def _run(monkeypatch, out, **kw):
    seen = {}
    monkeypatch.setattr(h, "suggest", lambda **inputs: seen.update(inputs) or out)
    return h.animation_suggestions(AnimationSuggestionsRequest(**{"code": CODE, **kw})), seen


def test_the_model_gets_the_code_its_run_the_lesson_and_what_an_animation_can_do(monkeypatch):
    out = AnimationSuggestions(suggestions=[AnimSuggestion(label="Old times leave the log", prompt="Animate popleft on logs['ada'] ...")])
    res, seen = _run(monkeypatch, out, trace="0: line 7 · an empty log", context="Lesson: interview questions")
    assert set(seen) == set(INPUT_FIELDS)
    assert seen["code"] == CODE and seen["trace"] == "0: line 7 · an empty log" and seen["capabilities"] == CAPABILITIES
    assert res == {"result": {"suggestions": [{"label": "Old times leave the log", "prompt": "Animate popleft on logs['ada'] ..."}]}}
    first = _run(monkeypatch, out)[1]
    assert first["trace"] == "none" and first["already"] == "none"


def test_asking_for_more_tells_the_model_what_was_made_and_drops_repeats(monkeypatch):
    out = AnimationSuggestions(suggestions=[AnimSuggestion(label="Refill", prompt="p"), AnimSuggestion(label="A tie at the boundary", prompt="q")])
    res, seen = _run(monkeypatch, out, already=["Refill", "Empty log"])
    assert seen["already"] == "Refill\nEmpty log"
    assert [s["label"] for s in res["result"]["suggestions"]] == ["A tie at the boundary"]


def test_no_suggestions_or_a_failed_call_is_a_reason(monkeypatch):
    assert _run(monkeypatch, AnimationSuggestions())[0] == {"reason": h.NOTHING}
    assert _run(monkeypatch, AnimationSuggestions(error="boom"))[0] == {"reason": "boom"}


def test_cleaning_drops_repeats_and_empty_ones_and_caps_the_list():
    raw = [AnimSuggestion(label="Refill.", prompt="a"), AnimSuggestion(label="refill", prompt="b"), AnimSuggestion(label="No request", prompt=" "),
           *[AnimSuggestion(label=f"S{i}", prompt="p") for i in range(10)]]
    got = clean_suggestions(raw)
    assert got[0].label == "Refill" and "refill" not in [s.label for s in got[1:]] and "No request" not in [s.label for s in got]
    assert len(got) == MAX_SUGGESTIONS


def test_the_request_needs_code():
    with pytest.raises(ValidationError):
        AnimationSuggestionsRequest(code="")
