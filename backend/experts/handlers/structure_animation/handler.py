"""``POST /api/expert/structure_animation``: an Animation Presentation's scene and narrated steps.

Returns ``{"result": {title, layout, shapes: [{id, kind, label, values, keys, edges, order, reuse, note}], steps: [{say,
action, target, targets, index, index2, value, key, tone, expect, save, go}]}}``, or ``{"reason": ...}``. The client
validates it against the scene and plans what it shows (src/structure/animation.ts): nothing here is executed.
"""
from __future__ import annotations

import json
import logging

from backend.experts.modules.structure_animation.intent import animate
from backend.experts.registry import register_handler

from .models import MAX_STRUCTURE_CHARS, StructureAnimationRequest

log = logging.getLogger(__name__)

LOG_TAG = "[structure_animation]"
NOTHING = "I couldn't make an animation of that."


def render_inputs(req: StructureAnimationRequest) -> dict:
    structure = json.dumps(req.structure, ensure_ascii=False, separators=(",", ":"))[:MAX_STRUCTURE_CHARS] if req.structure else "none"
    return {"topic": req.topic.strip(), "context": req.context.strip(), "structure": structure}


@register_handler("structure_animation", request_model=StructureAnimationRequest, speaks=True)
def structure_animation(req: StructureAnimationRequest) -> dict:
    out = animate(**render_inputs(req))
    if out.error:
        return {"reason": out.error}
    if not out.shapes or not out.steps:
        return {"reason": NOTHING}
    log.info("%s %r: %d shape(s), %d step(s), actions: %s", LOG_TAG, out.title, len(out.shapes), len(out.steps),
             ", ".join(s.action for s in out.steps if s.action) or "none")
    return {"result": out.model_dump(exclude={"error"})}
