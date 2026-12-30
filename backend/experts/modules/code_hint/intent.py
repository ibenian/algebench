"""Inputs -> the hints. The one place an LM is called.

Requires DSPy to be configured first (``init_experts()`` / ``configure_dspy()``).
"""
from __future__ import annotations

import logging
from functools import cache

import dspy
from pydantic import BaseModel, Field

from backend.experts.alternatives import with_solutions
from backend.experts.llm_config import make_adapter, retry_on_parse_error, scoped_lm
from backend.experts.modules.code_assist.intent import _clean
from backend.util.model_errors import model_error_message

from .signature import CodeHintSig

log = logging.getLogger(__name__)

LEVELS = 3
MAX_HINT = 600
#: The learner is waiting on the line: answer quickly.
_LM = scoped_lm(reasoning_effort="low")
CALL_FAILED = "I couldn't think of a hint this time."


class LineHints(BaseModel):
    hints: list[str] = Field(default_factory=list)
    error: str = ""


class _Predict(dspy.Module):
    def __init__(self, sig):
        super().__init__()
        self.predict = dspy.Predict(sig)

    def forward(self, **inputs):
        with _LM(), dspy.context(adapter=make_adapter(restore_first_header=True)):
            return self.predict(**inputs)


@cache
def _writer(solutions: bool = False) -> _Predict:
    return _Predict(with_solutions(CodeHintSig) if solutions else CodeHintSig)


def write_hints(**inputs) -> LineHints:
    """The hints for the line, fewest words first; none when it is done."""
    try:
        out = retry_on_parse_error(lambda: _writer("alternatives" in inputs)(**inputs), label="code_hint")
    except Exception as e:
        log.exception("code_hint: the model call failed")
        return LineHints(error=model_error_message(e) or f"{CALL_FAILED} ({type(e).__name__})")
    if _clean(out.state).lower().strip('"') == "done":
        return LineHints()
    return LineHints(hints=[h[:MAX_HINT] for h in map(_clean, out.hints or []) if h][:LEVELS])
