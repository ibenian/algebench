"""``POST /api/expert/code_hint``: hints for the line a learner has paused on, for the client to give one at a time.

Returns ``{"result": {"hints": [...]}}``, from a nudge to nearly the line; none when the line needs nothing more.
``{"reason": ...}`` when the model failed.
"""
from __future__ import annotations

import logging

from backend.experts.alternatives import follow
from backend.experts.handlers.code_assist.handler import render_inputs as assist_inputs
from backend.experts.handlers.code_assist.models import CodeAssistRequest
from backend.experts.handlers.code_practice.handler import _numbered
from backend.experts.modules.code_hint.intent import write_hints
from backend.experts.participants import presenter_manner
from backend.experts.registry import register_handler

from .models import CodeHintRequest

log = logging.getLogger(__name__)


def hint_inputs(req: CodeHintRequest) -> dict:
    base = assist_inputs(CodeAssistRequest(language=req.language, expected=req.expected, first_line=req.first_line,
                                           section=req.section, typed=req.typed))
    lines = req.typed.split("\n")
    text = lines[req.cursor - 1] if req.cursor <= len(lines) else ""
    notes = [f"line {n.line}: {n.note}" for n in req.issues]
    if req.derivation.strip():
        notes.append("They are changing given code along this derivation, not writing from nothing:\n" + req.derivation.strip())
    return {"language": base["language"], "expected": base["expected"], "section": base["section"], "typed": base["typed"],
            "line": f"line {req.cursor}: {text}" if text.strip() else f"line {req.cursor}, still empty",
            "notes": "\n".join(notes), "given": "\n".join(req.given), "manner": presenter_manner(req.presenter_style) or ""}


@register_handler("code_hint", request_model=CodeHintRequest, speaks=True)
def code_hint(req: CodeHintRequest) -> dict:
    req, solutions = follow(req, _numbered)   # Allow alternatives: from here `expected` is the solution that is theirs
    out = write_hints(**hint_inputs(req), **solutions)
    if out.error:
        return {"reason": out.error}
    log.info("[code_hint] line %d: %d hints", req.cursor, len(out.hints))
    return {"result": {"hints": out.hints}}
