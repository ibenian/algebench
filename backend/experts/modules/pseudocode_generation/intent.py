"""Inputs -> pseudocode (its sections marked in it) and its notes, as written. The one place an LM is called.

Requires DSPy to be configured first (``init_experts()`` / ``configure_dspy()``). The line adapter writes the answer
(no escape layer: the text arrives as written); the handler checks it.
"""
from __future__ import annotations

import logging
from functools import cache

import dspy
from pydantic import BaseModel

from backend.experts.llm_config import make_adapter, retry_on_parse_error, scoped_lm
from backend.util.model_errors import model_error_message

from .signature import ProofTextRewriteSig, ProofTextSig, PseudocodeBatchSig, PseudocodeGenerationSig, PseudocodeRewriteSig

log = logging.getLogger(__name__)

#: Asked for and waited on: a little thought for a correct one.
_LM = scoped_lm(reasoning_effort="low")

CALL_FAILED = "I couldn't write the pseudocode this time."


class PseudocodeDraft(BaseModel):
    plan: str = ""
    pseudocode: str = ""
    annotations: str = ""
    #: Set when the CALL failed.
    error: str = ""


class Writer(dspy.Module):
    def __init__(self, signature=PseudocodeGenerationSig):
        super().__init__()
        self.predict = dspy.Predict(signature)

    def forward(self, **inputs):
        with _LM(), dspy.context(adapter=make_adapter(line_oriented=True)):
            return self.predict(**inputs)


@cache
def _writer(batch: bool = False, again: bool = False, proof: bool = False) -> Writer:
    if proof:
        return Writer(ProofTextRewriteSig if again else ProofTextSig)
    return Writer(PseudocodeBatchSig if batch else PseudocodeRewriteSig if again else PseudocodeGenerationSig)


def write(**inputs) -> PseudocodeDraft:
    """Ask the model for the pseudocode (of several, given ``programs``; written again, given ``current``; a proof's text, for the language ``proof``); one more ask if the answer can't be read."""
    try:
        out = retry_on_parse_error(lambda: _writer("programs" in inputs, "current" in inputs, inputs.get("language") == "proof")(**inputs), label="pseudocode_generation")
    except Exception as e:
        log.exception("pseudocode_generation: the model call failed")
        return PseudocodeDraft(error=model_error_message(e) or f"{CALL_FAILED} ({type(e).__name__})")
    return PseudocodeDraft(plan=str(getattr(out, "plan", "") or "").strip(), pseudocode=str(getattr(out, "pseudocode", "") or "").rstrip(),
                           annotations=str(getattr(out, "pseudocode_annotations", "") or "").strip())
