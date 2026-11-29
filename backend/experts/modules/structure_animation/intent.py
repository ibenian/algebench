"""Inputs -> the animation's scene and steps. The one place an LM is called.

Requires DSPy to be configured first (``init_experts()`` / ``configure_dspy()``). The line adapter writes the answer
(no escape layer: speech and values arrive as written); the client validates it again and plans what it shows
(src/structure/animation.ts).
"""
from __future__ import annotations

import logging
import re
from functools import cache

import dspy
from pydantic import BaseModel, Field

from backend.experts.llm_config import make_adapter, retry_on_parse_error, scoped_lm
from backend.util.model_errors import model_error_message

from .signature import AnimShape, AnimStep, StructureAnimationSig

log = logging.getLogger(__name__)

_DSPY_MARKER = re.compile(r"\[\[\s*##.*?##\s*\]\]")
MAX_SHAPES = 8
MAX_STEPS = 20

#: The learner waits while the walk-through plays on: answer quickly.
_LM = scoped_lm(reasoning_effort="low")

CALL_FAILED = "I couldn't put that animation together this time."


class StructureAnimation(BaseModel):
    title: str = ""
    layout: str = "column"
    shapes: list[AnimShape] = Field(default_factory=list)
    steps: list[AnimStep] = Field(default_factory=list)
    #: Set when the CALL failed, so a crash isn't played as an animation.
    error: str = ""


class Animator(dspy.Module):
    def __init__(self):
        super().__init__()
        self.predict = dspy.Predict(StructureAnimationSig)

    def forward(self, **inputs):
        with _LM(), dspy.context(adapter=make_adapter(line_oriented=True)):
            return self.predict(**inputs)


@cache
def _animator() -> Animator:
    return Animator()


def _clean(text) -> str:
    """Spoken text: no markers, and none of the marks that set code or emphasis (they would be read out)."""
    return re.sub(r"[`$]|\*{1,2}(?=\S)|(?<=\S)\*{1,2}", "", _DSPY_MARKER.sub("", str(text or ""))).strip()


def animate(**inputs) -> StructureAnimation:
    """Ask the model for the animation; one more ask if the answer can't be read."""
    try:
        out = retry_on_parse_error(lambda: _animator()(**inputs), label="structure_animation")
    except Exception as e:
        log.exception("structure_animation: the model call failed")
        return StructureAnimation(error=model_error_message(e) or f"{CALL_FAILED} ({type(e).__name__})")
    shapes = [s for s in (getattr(out, "shapes", None) or []) if isinstance(s, AnimShape)][:MAX_SHAPES]
    steps = [s for s in (getattr(out, "steps", None) or []) if isinstance(s, AnimStep)][:MAX_STEPS]
    for s in steps:
        s.say = _clean(s.say)
    return StructureAnimation(title=_clean(getattr(out, "title", ""))[:80], layout="row" if str(getattr(out, "layout", "")).strip() == "row" else "column",
                              shapes=shapes, steps=[s for s in steps if s.say or s.action or s.go])
