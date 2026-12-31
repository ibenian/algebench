"""Inputs -> how much each concept moves. The one place an LM is called.

Requires DSPy to be configured first (``init_experts()`` / ``configure_dspy()``).
"""
from __future__ import annotations

import logging
from functools import cache

import dspy
from pydantic import BaseModel, Field

from backend.experts.llm_config import make_adapter, retry_on_parse_error, scoped_lm
from backend.util.model_errors import model_error_message

from .signature import CodeProgressSig

log = logging.getLogger(__name__)

_LM = scoped_lm(reasoning_effort="low")
CALL_FAILED = "The progress couldn't be judged."


class Move(BaseModel):
    concept: str
    #: How much of a full demonstration of the concept it was, above 0 up to 1.
    amount: float


class Moves(BaseModel):
    moves: list[Move] = Field(default_factory=list)
    error: str = ""


class _Predict(dspy.Module):
    def __init__(self):
        super().__init__()
        self.predict = dspy.Predict(CodeProgressSig)

    def forward(self, **inputs):
        with _LM(), dspy.context(adapter=make_adapter(restore_first_header=True)):
            return self.predict(**inputs)


@cache
def _judge() -> _Predict:
    return _Predict()


def _moves(raw: object, known: set[str]) -> list[Move]:
    """Those about a concept it was given, each once, with a usable amount."""
    out: dict[str, Move] = {}
    for m in raw if isinstance(raw, list) else []:
        concept = str(m.get("concept", "")).strip() if isinstance(m, dict) else ""
        try:
            amount = min(100.0, float(m["amount"])) if concept in known else 0.0
        except (KeyError, TypeError, ValueError):
            continue
        if amount > 0 and concept not in out:
            out[concept] = Move(concept=concept, amount=round(amount / 100, 3))
    return list(out.values())


def judge_progress(known: set[str], **inputs: str) -> Moves:
    try:
        out = retry_on_parse_error(lambda: _judge()(**inputs), label="code_progress")
    except Exception as e:
        log.exception("code_progress: the model call failed")
        return Moves(error=model_error_message(e) or f"{CALL_FAILED} ({type(e).__name__})")
    return Moves(moves=_moves(out.moves, known))
