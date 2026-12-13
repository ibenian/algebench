"""``POST /api/expert/animation_suggestions``: animations worth making of a piece of code.

Returns ``{"result": {"suggestions": [{label, prompt}]}}``, or ``{"reason": ...}``. A picked suggestion's ``prompt`` goes
to ``structure_animation`` as the learner's own ask would (src/code-panel.ts).
"""
from __future__ import annotations

import logging

from backend.experts.modules.animation_suggestions.intent import suggest
from backend.experts.modules.animation_suggestions.signature import CAPABILITIES
from backend.experts.registry import register_handler

from .models import AnimationSuggestionsRequest

log = logging.getLogger(__name__)

LOG_TAG = "[animation_suggestions]"
NOTHING = "No animation suggestions came back."


def render_inputs(req: AnimationSuggestionsRequest) -> dict:
    already = "\n".join(a.strip()[:80] for a in req.already if a.strip()) or "none"
    return {"code": req.code.strip(), "trace": req.trace.strip() or "none", "context": req.context.strip(), "capabilities": CAPABILITIES, "already": already}


@register_handler("animation_suggestions", request_model=AnimationSuggestionsRequest, speaks=True)
def animation_suggestions(req: AnimationSuggestionsRequest) -> dict:
    out = suggest(**render_inputs(req))
    if out.error:
        return {"reason": out.error}
    # Asked for more: none that only repeats a label already made.
    taken = {a.strip().lower() for a in req.already}
    out.suggestions = [s for s in out.suggestions if s.label.lower() not in taken]
    if not out.suggestions:
        return {"reason": NOTHING}
    log.info("%s %d suggestion(s): %s", LOG_TAG, len(out.suggestions), "; ".join(s.label for s in out.suggestions))
    return {"result": {"suggestions": [s.model_dump() for s in out.suggestions]}}
