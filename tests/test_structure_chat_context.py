"""Structure diagrams in the tutor's context: a diagram on screen goes in whole (in Visual Cue, with what the learner
can see); one that isn't is only named, so the tutor asks the learner to open it rather than describing it."""
from __future__ import annotations

from backend.agent_tools import build_system_prompt, structure_section

DIAGRAM = {"items": [{"kind": "map", "id": "seen", "entries": []}, {"kind": "text", "id": "need", "tex": "goal - v"}],
           "links": [{"id": "lookup", "from": "need", "to": "seen"}]}


def _prompt(structure):
    return build_system_prompt({"runtime": {"structure": structure}})


def test_a_diagram_on_screen_goes_in_whole():
    p = _prompt({"visible": [{"where": "the Code panel's Structure tab", "path": "two_sum.py", "visible": True, "diagram": DIAGRAM}],
                 "available": []})
    assert "Structure diagram on screen:** `two_sum.py`" in p
    assert "## Structure Diagram" in p and '"id":"lookup"' in p
    assert "Visual Cue" not in p


def test_in_visual_cue_the_tutor_is_told_what_the_learner_can_see():
    p = _prompt({"visible": [{"where": "Visual Cue", "path": "two_sum.py", "visible": True, "diagram": DIAGRAM,
                              "revealed": ["seen"], "mode": "hidden"}], "available": []})
    assert "They see ONLY these elements now (and what each contains): seen" in p
    assert "Never describe, name or quote a part they can't see yet" in p
    partial = _prompt({"visible": [{"where": "Visual Cue", "path": "x.py", "visible": True, "diagram": DIAGRAM,
                                    "revealed": [], "mode": "partial"}], "available": []})
    assert "silhouettes" in partial
    full = _prompt({"visible": [{"where": "Visual Cue", "path": "x.py", "visible": True, "diagram": DIAGRAM,
                                 "revealed": [], "mode": "full"}], "available": []})
    assert "They see ONLY" not in full


def test_a_diagram_not_on_screen_is_only_named_with_where_to_open_it():
    p = _prompt({"visible": [], "available": [{"where": "the Code panel's Structure tab", "path": "two_sum.py"}]})
    assert "exists but is NOT on screen (open it in the Code panel's Structure tab)" in p
    assert "tell them to open it first" in p
    assert "## Structure Diagram" not in p and "lookup" not in p


def test_nothing_without_diagrams_and_one_on_screen_is_not_also_named_as_closed():
    assert structure_section(None) is None and structure_section({"visible": [], "available": []}) is None
    both = structure_section({"visible": [{"where": "w", "path": "a.py", "diagram": DIAGRAM}], "available": [{"where": "v", "path": "a.py"}]})
    assert len(both[0]) == 1
