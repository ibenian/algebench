"""✦ Illustrate leaves the kind of diagram open: the expert is given the kinds and says which it chose."""
from backend.experts.handlers.structure_diagram import handler
from backend.experts.handlers.structure_diagram.models import StructureDiagramRequest
from backend.experts.modules.structure_diagram.intent import DiagramDraft

DIAGRAM = '{"title": "t", "items": [{"kind": "value", "id": "x", "value": 1}]}'


def _run(monkeypatch, **req):
    seen = {}

    def draw(**inputs):
        seen.update(inputs)
        return DiagramDraft(takeaway="t", kind="State machine diagram", diagram=DIAGRAM)
    monkeypatch.setattr(handler, "draw", draw)
    return seen, handler.structure_diagram(StructureDiagramRequest(topic="show it", **req))["result"]


def test_the_kinds_reach_the_model_and_the_one_chosen_comes_back(monkeypatch):
    seen, result = _run(monkeypatch, kinds=[{"name": "State machine diagram", "how": "states as boxes"}, {"name": "Flow diagram", "how": "steps"}])
    assert seen["kinds"] == "## State machine diagram\nstates as boxes\n\n## Flow diagram\nsteps"
    assert result["kind"] == "State machine diagram"


def test_without_kinds_the_topic_says_what_to_draw(monkeypatch):
    seen, result = _run(monkeypatch)
    assert seen["kinds"] == "none" and "kind" not in result


def test_a_text_too_long_to_draw_whole_is_a_problem():
    long = "x" * (handler.MAX_TEXT + 1)
    problems = handler.problems_of({"items": [{"kind": "text", "text": "ok"}], "caption": long})
    assert any(p.startswith("caption: 161 characters") for p in problems)
    nested = handler.problems_of({"items": [{"kind": "group", "items": [{"kind": "box", "id": "b", "text": long}]}]})
    assert any(p.startswith("items/0/items/0/text:") for p in nested)
    assert not handler.problems_of({"items": [{"kind": "text", "text": "x" * handler.MAX_TEXT}]})


def test_a_shape_that_fails_its_kind_says_why_not_which_kinds_it_is_not():
    bad = {"items": [{"kind": "group", "id": "g", "layout": "grid", "columns": 3,
                      "items": [{"kind": "group", "id": "p1", "gap": "xs", "items": [{"kind": "text", "text": "x"}]}]}]}
    problems = handler.problems_of(bad)
    assert problems and problems[0].startswith("items/0/items/0/gap: 'xs' is not one of"), problems


def test_the_tutor_can_name_every_illustration_kind_the_app_has():
    import re
    from pathlib import Path

    from backend import activity_chat
    ts = (Path(__file__).resolve().parents[1] / "src" / "illustration-prompts.ts").read_text()
    labels = re.findall(r"\{label: '([^']+)'", ts)
    assert "Cheat sheet" in labels and list(activity_chat.DIAGRAM_KINDS) == labels
