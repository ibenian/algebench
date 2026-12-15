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
