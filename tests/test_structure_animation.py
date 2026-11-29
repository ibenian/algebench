"""Animation Presentation: the shared structure_animation expert, and both presentation experts told of it.

The model is stubbed; what is checked is the wire: the request, the inputs the model gets (the lesson's diagram as
JSON, `none` without one), the answer's shape, and that the chat's walk-through and Type along's assistant share one
description and one set of rules for animations."""
from __future__ import annotations

from backend.experts.animation_rules import ANIMATE_DESC, ANIMATION_RULES
from backend.experts.handlers.structure_animation import handler as h
from backend.experts.handlers.structure_animation.models import StructureAnimationRequest
from backend.experts.modules.structure_animation.intent import StructureAnimation
from backend.experts.modules.structure_animation.signature import INPUT_FIELDS, AnimShape, AnimStep

DIAGRAM = {"items": [{"kind": "map", "id": "seen", "entries": [{"key": 2, "value": 0}]}]}


def _run(monkeypatch, out, **kw):
    seen = {}
    monkeypatch.setattr(h, "animate", lambda **inputs: seen.update(inputs) or out)
    return h.structure_animation(StructureAnimationRequest(**{"topic": "insert 99 at index 1", **kw})), seen


def test_the_model_gets_the_topic_the_context_and_the_lessons_diagram(monkeypatch):
    out = StructureAnimation(shapes=[AnimShape(id="nums", kind="array", values="10, 20, 30")],
                             steps=[AnimStep(say="Insert 99.", action="insert", target="nums", index=1, value="99")])
    res, seen = _run(monkeypatch, out, context="Two Sum", structure=DIAGRAM)
    assert set(seen) == set(INPUT_FIELDS)
    assert seen["structure"] == '{"items":[{"kind":"map","id":"seen","entries":[{"key":2,"value":0}]}]}'
    step = res["result"]["steps"][0]
    assert (step["action"], step["index"], step["value"]) == ("insert", 1, "99")
    _, none = _run(monkeypatch, out)
    assert none["structure"] == "none"


def test_nothing_to_show_or_a_failed_call_is_a_reason_not_an_animation(monkeypatch):
    assert "reason" in _run(monkeypatch, StructureAnimation(shapes=[], steps=[]))[0]
    assert _run(monkeypatch, StructureAnimation(error="boom"))[0] == {"reason": "boom"}


def test_both_presentations_are_told_of_animations_in_the_same_words():
    from backend.experts.modules.code_assist.signature import CanvasStep, CodeAssistCanvasSig
    from backend.experts.modules.scene_present.signature import PresentStep, ScenePresentSig
    for step in (PresentStep, CanvasStep):
        assert step.model_fields["animate"].description == ANIMATE_DESC
    for sig in (ScenePresentSig, CodeAssistCanvasSig):
        assert ANIMATION_RULES in sig.instructions
    assert "structure" in CodeAssistCanvasSig.input_fields
