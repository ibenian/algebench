"""Inputs -> one diagram, as written. The one place an LM is called.

Requires DSPy to be configured first (``init_experts()`` / ``configure_dspy()``). The line adapter writes the answer
(no escape layer: the JSON arrives as written); the handler parses and checks it.
"""
from __future__ import annotations

import logging
from functools import cache

import dspy
from pydantic import BaseModel

from backend.experts.llm_config import make_adapter, retry_on_parse_error, scoped_lm
from backend.util.model_errors import model_error_message

from .signature import StructureDiagramSig

log = logging.getLogger(__name__)

#: A diagram is asked for and waited on: a little thought for a correct one.
_LM = scoped_lm(reasoning_effort="low")

CALL_FAILED = "I couldn't draw that diagram this time."


class DiagramDraft(BaseModel):
    takeaway: str = ""
    #: The kind of diagram it chose, when it was given kinds to choose from.
    kind: str = ""
    plan: str = ""
    diagram: str = ""
    #: Set when the CALL failed.
    error: str = ""


class Illustrator(dspy.Module):
    def __init__(self):
        super().__init__()
        self.predict = dspy.Predict(StructureDiagramSig)

    def forward(self, **inputs):
        with _LM(), dspy.context(adapter=make_adapter(line_oriented=True)):
            return self.predict(**inputs)


@cache
def _illustrator() -> Illustrator:
    return Illustrator()


def draw(**inputs) -> DiagramDraft:
    """Ask the model for the diagram; one more ask if the answer can't be read."""
    try:
        out = retry_on_parse_error(lambda: _illustrator()(**inputs), label="structure_diagram")
    except Exception as e:
        log.exception("structure_diagram: the model call failed")
        return DiagramDraft(error=model_error_message(e) or f"{CALL_FAILED} ({type(e).__name__})")
    return DiagramDraft(takeaway=str(getattr(out, "takeaway", "") or "").strip(), kind=str(getattr(out, "kind", "") or "").strip(),
                        plan=str(getattr(out, "plan", "") or "").strip(),
                        diagram=str(getattr(out, "diagram", "") or "").strip())
