"""Microfeedback while pairing: the pair turn's one call also names achievements, held to the same rules as the coach's."""
from __future__ import annotations

from backend.experts.handlers.code_assist import handler as h
from backend.experts.handlers.code_assist.models import CodeAssistRequest
from backend.experts.microfeedback import Achievement
from backend.experts.modules.code_assist.intent import CodeAssist
from backend.experts.modules.code_assist.signature import CanvasStep

EXPECTED = "def f(xs):\n    seen = set()\n    for x in xs:\n        if x in seen:\n            return x\n        seen.add(x)"
TYPED = "def f(values):\n    met = set()\n    for v in values:\n        if v in met:\n            "


def _req(**kw) -> CodeAssistRequest:
    return CodeAssistRequest(**{**dict(language="python", expected=EXPECTED, typed=TYPED, scope="pair", cursor=5), **kw})


def _run(monkeypatch, found, **kw):
    seen = {}

    def stub(scope, **inputs):
        seen.update(inputs, scope=scope)
        return CodeAssist(steps=[CanvasStep(say="What do you return here?", code=TYPED)], achievements=list(found))
    monkeypatch.setattr(h, "assist_code", stub)
    return h.code_assist(_req(**kw)), seen


def _ach(concept, line, importance=1, text=""):
    return Achievement(concept=concept, message=f"You got {concept}.", line=line, text=text, importance=importance)


def test_a_pairing_turn_is_told_what_was_celebrated_and_returns_new_achievements(monkeypatch):
    out, seen = _run(monkeypatch, [_ach("seen-set", 2, 2, text="set()"), _ach("membership-check", 4, 3)],
                     achieved=[{"concept": "seen-set", "message": "You chose a set."}])
    assert seen["achieved"] == "seen-set: You chose a set."
    assert out["achievements"] == [{"concept": "membership-check", "message": "You got membership-check.", "line": 4,
                                    "end_line": 0, "text": "", "importance": 3}]
    assert out["result"]["steps"]   # the turn itself is unchanged


def test_a_pairing_turn_reveals_visual_cue_elements_in_order(monkeypatch):
    visual = {"diagram": {"items": [{"kind": "set", "id": "met", "items": []}]}, "ids": ["met"], "revealed": []}
    out, seen = _run(monkeypatch, [_ach("seen-set", 2, 2), Achievement(visual_cue="met"), Achievement(visual_cue="ghost")],
                     visual=visual)
    assert seen["visual"].startswith('diagram: {"items"')
    assert [a.get("visual_cue") or a["concept"] for a in out["achievements"]] == ["seen-set", "met"]


def test_nothing_new_leaves_the_turn_as_it_was(monkeypatch):
    out, _ = _run(monkeypatch, [])
    assert "achievements" not in out


def test_a_line_the_coach_flags_is_not_celebrated(monkeypatch):
    out, _ = _run(monkeypatch, [_ach("membership-check", 4)], issues=[{"line": 4, "note": "met is never filled"}])
    assert "achievements" not in out


def test_other_scopes_are_not_asked_to_celebrate(monkeypatch):
    out, seen = _run(monkeypatch, [_ach("membership-check", 4)], scope="next")
    assert "achieved" not in seen and "achievements" not in out


def test_an_unreadable_answer_with_achievements_is_asked_again_without_them(monkeypatch):
    """Microfeedback never costs the turn: a response that can't be read with achievements is asked for without."""
    from dspy.utils.exceptions import AdapterParseError

    from backend.experts.modules.code_assist import intent
    calls = []

    def assistant(canvas=False, shared=False, celebrate=False):
        def call(**inputs):
            calls.append((celebrate, "achieved" in inputs))
            if celebrate:
                raise AdapterParseError(adapter_name="LineAdapter", signature=intent.CodeAssistSig, lm_response="",
                                        message="achievements: a value must not span lines")
            return type("Out", (), {"plan": "", "steps": [], "closing": "Go on."})()
        return call
    monkeypatch.setattr(intent, "_assistant", assistant)
    out = intent.assist_code("pair", editor_text=TYPED, achieved="seen-set: You chose a set.")
    assert out.error == "" and out.closing == "Go on." and out.achievements == []
    assert calls[-1] == (False, False) and (True, True) in calls
