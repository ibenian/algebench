"""Inputs -> the Notebook's questions, evaluations and explanations. The one place these programs call an LM.

Requires DSPy to be configured first (``init_experts()``). Each public function asks once more when the answer can't be
read, and returns a result whose ``error`` is set when the call failed (never raises).
"""
from __future__ import annotations

import logging
from functools import cache

import dspy

from backend.experts.llm_config import make_adapter, retry_on_parse_error, scoped_lm
from backend.util.model_errors import model_error_message

from .signature import EvaluateSig, ExplainSig, InterviewEvaluateSig, NextMoveSig, NextQuestionSig, RealQuestionSig

log = logging.getLogger(__name__)

#: The student waits for it: answer quickly.
_LM = scoped_lm(reasoning_effort="low")

CALL_FAILED = "I couldn't do that this time."


class _Program(dspy.Module):
    def __init__(self, sig):
        super().__init__()
        self.predict = dspy.Predict(sig)

    def forward(self, **inputs):
        with _LM(), dspy.context(adapter=make_adapter(line_oriented=True)):
            return self.predict(**inputs)


@cache
def _program(name: str) -> _Program:
    return _Program({"question": NextQuestionSig, "real_question": RealQuestionSig, "next_move": NextMoveSig,
                     "evaluate": EvaluateSig, "evaluate_interview": InterviewEvaluateSig, "explain": ExplainSig}[name])


def _run(name: str, inputs: dict):
    """The program's prediction, or ``(None, error)``."""
    try:
        return retry_on_parse_error(lambda: _program(name)(**inputs), label=f"notebook_{name}"), ""
    except Exception as e:
        log.exception("notebook_%s: the model call failed", name)
        return None, model_error_message(e) or f"{CALL_FAILED} ({type(e).__name__})"


def next_question(**inputs):
    return _run("question", inputs)


def real_question(**inputs):
    return _run("real_question", inputs)


def next_move(**inputs):
    return _run("next_move", inputs)


def evaluate(**inputs):
    return _run("evaluate", inputs)


def evaluate_interview(**inputs):
    return _run("evaluate_interview", inputs)


def explain(**inputs):
    return _run("explain", inputs)
