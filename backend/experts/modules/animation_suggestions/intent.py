"""Inputs -> a few animation suggestions. The one place an LM is called.

Requires DSPy to be configured first (``init_experts()`` / ``configure_dspy()``).
"""
from __future__ import annotations

import logging
import re
from functools import cache

import dspy
from pydantic import BaseModel, Field

from backend.experts.llm_config import make_adapter, retry_on_parse_error, scoped_lm
from backend.util.model_errors import model_error_message

from .signature import AnimationSuggestionsSig, AnimSuggestion

log = logging.getLogger(__name__)

MAX_SUGGESTIONS = 8
_DSPY_MARKER = re.compile(r"\[\[\s*##.*?##\s*\]\]")

#: Made in the background on the menu's first opening: quick.
_LM = scoped_lm(reasoning_effort="low")

CALL_FAILED = "I couldn't think of animations for this code this time."


class AnimationSuggestions(BaseModel):
    suggestions: list[AnimSuggestion] = Field(default_factory=list)
    #: Set when the CALL failed, so a crash isn't shown as an empty menu.
    error: str = ""


class _Call(dspy.Module):
    def __init__(self):
        super().__init__()
        self.predict = dspy.Predict(AnimationSuggestionsSig)

    def forward(self, **inputs):
        with _LM(), dspy.context(adapter=make_adapter()):
            return self.predict(**inputs)


@cache
def _suggester() -> _Call:
    return _Call()


def _clean(text, cap: int) -> str:
    return " ".join(_DSPY_MARKER.sub("", str(text or "")).split())[:cap].strip()


def clean_suggestions(raw) -> list[AnimSuggestion]:
    """Each with a label and a request, no label twice, at most ``MAX_SUGGESTIONS``."""
    out, seen = [], set()
    for s in raw or []:
        if not isinstance(s, AnimSuggestion):
            continue
        label, prompt = _clean(s.label, 60).rstrip("."), _clean(s.prompt, 900)
        if label and prompt and label.lower() not in seen:
            seen.add(label.lower())
            out.append(AnimSuggestion(label=label, prompt=prompt))
    return out[:MAX_SUGGESTIONS]


def suggest(**inputs) -> AnimationSuggestions:
    """Ask the model for the suggestions; one more ask if the answer can't be read."""
    try:
        out = retry_on_parse_error(lambda: _suggester()(**inputs), label="animation_suggestions")
    except Exception as e:
        log.exception("animation_suggestions: the model call failed")
        return AnimationSuggestions(error=model_error_message(e) or f"{CALL_FAILED} ({type(e).__name__})")
    return AnimationSuggestions(suggestions=clean_suggestions(getattr(out, "suggestions", None)))
