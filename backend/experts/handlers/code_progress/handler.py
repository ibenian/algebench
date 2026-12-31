"""``POST /api/expert/code_progress``: which concepts the part of the code just finished is evidence of, and how much.

The client finds the concepts (those taught there and a few steps around them in the Knowledge Graph); the model
chooses among them. Returns ``{"result": {"moves": [{"concept", "amount"}]}}``, amounts above 0 up to 1;
``{"reason": ...}`` when the model failed.
"""
from __future__ import annotations

import logging

from backend.experts.handlers.code_practice.handler import _numbered
from backend.experts.modules.code_progress.intent import judge_progress
from backend.experts.registry import register_handler

from .models import CodeProgressRequest

log = logging.getLogger(__name__)


def _line(text: str) -> str:
    return " ".join(text.replace("|", "/").split())


def progress_inputs(req: CodeProgressRequest) -> dict[str, str]:
    parts = [f'"{_line(p.title)}", lines {p.from_line}-{p.to_line}' for p in req.parts]
    return {"language": req.language, "function": _numbered(req.expected, req.first_line), "typed": req.typed,
            "part": "\n".join([*parts, f"({len(parts)} of the function's {max(req.of, len(parts))} parts)"]),
            "concepts": "\n".join(f"{c.id} | {_line(c.label)} | {_line(c.category)} | {c.hops}" for c in req.concepts)}


@register_handler("code_progress", request_model=CodeProgressRequest)
def code_progress(req: CodeProgressRequest) -> dict:
    out = judge_progress({c.id for c in req.concepts}, **progress_inputs(req))
    if out.error:
        return {"reason": out.error}
    log.info("[code_progress] %d parts, %d of %d concepts move", len(req.parts), len(out.moves), len(req.concepts))
    return {"result": {"moves": [m.model_dump() for m in out.moves]}}
