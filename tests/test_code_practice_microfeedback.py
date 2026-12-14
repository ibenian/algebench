"""Microfeedback: the coach's one review also names conceptual achievements, held here to the feature's rules.

Recognizing an achievement is the model's (stubbed here); the handler only checks what it returned: new concepts
only, on the learner's own written lines, never on a flagged line, on a follow-up only where something changed, at
most three, the most important kept, in the coach's order. Visual Cue events ride in the same list.
"""
from __future__ import annotations

from backend.experts.handlers.code_practice import handler as h
from backend.experts.handlers.code_practice.models import CodePracticeRequest
from backend.experts.modules.code_practice.intent import CodeReview
from backend.experts.microfeedback import Achievement
from backend.experts.modules.code_practice.signature import INPUT_FIELDS, LineNote

EXPECTED = ("def two_sum(nums, target):\n    seen = {}\n    for i, x in enumerate(nums):\n"
            "        if target - x in seen:\n            return [seen[target - x], i]\n        seen[x] = i")
# The learner's own way: other names, a different signature, the same idea.
TYPED = ("def pair_sum(values, goal):\n    index_of = {}\n    for j, v in enumerate(values):\n"
         "        need = goal - v\n        if need in index_of:\n            return index_of[need], j\n        index_of[v] = j")


def _req(**kw) -> CodePracticeRequest:
    return CodePracticeRequest(**{**dict(language="python", expected=EXPECTED, typed=TYPED), **kw})


def _ach(concept, line, importance=1, text="", message=None, end_line=0):
    return Achievement(concept=concept, message=message or f"You got {concept}.", line=line, end_line=end_line,
                       text=text, importance=importance)


def _run(monkeypatch, achievements, notes=(), verdict="partial", **kw):
    seen = {}
    monkeypatch.setattr(h, "review_code", lambda **inputs: seen.update(inputs) or CodeReview(
        score=70, verdict=verdict, commentary="c", line_notes=list(notes), achievements=list(achievements)))
    return h.code_practice(_req(**kw))["result"]["achievements"], seen


def test_the_model_is_told_what_was_celebrated_already(monkeypatch):
    _, seen = _run(monkeypatch, [], achieved=[{"concept": "complement-lookup", "message": "You derived the complement."}])
    assert set(seen) == set(INPUT_FIELDS)
    assert seen["achieved"] == "complement-lookup: You derived the complement."


def test_an_achievement_on_the_learners_own_code_is_kept_with_its_exact_piece(monkeypatch):
    out, _ = _run(monkeypatch, [_ach("Complement Lookup", 4, 3, text="goal - v")])
    assert out == [{"concept": "complement-lookup", "message": "You got Complement Lookup.", "line": 4,
                    "end_line": 0, "text": "goal - v", "importance": 3}]


def test_a_piece_not_on_that_line_falls_back_to_the_whole_line(monkeypatch):
    # The reference's expression, not the learner's: they never wrote `target - x`.
    out, _ = _run(monkeypatch, [_ach("complement", 4, text="target - x")])
    assert out[0]["text"] == ""


def test_at_most_three_the_most_important_kept_in_the_coachs_order(monkeypatch):
    found = [_ach("a", 2, 1), _ach("b", 3, 2), _ach("c", 4, 3), _ach("d", 5, 2), _ach("e", 7, 1)]
    out, _ = _run(monkeypatch, found)
    assert [a["concept"] for a in out] == ["b", "c", "d"]


# Visual Cue: the code's structure diagram, and the events that reveal its elements.
VISUAL = {"diagram": {"items": [{"kind": "map", "id": "seen", "entries": []}, {"kind": "text", "id": "need", "tex": "goal - v"}],
                      "links": [{"id": "lookup", "from": "need", "to": "seen"}]},
          "ids": ["seen", "need", "lookup"], "revealed": []}


def _cue(id_):
    return Achievement(visual_cue=id_)


def test_without_a_diagram_the_model_is_told_none_and_no_cue_survives(monkeypatch):
    out, seen = _run(monkeypatch, [_ach("value-to-index-map", 2, 2), _cue("seen")])
    assert seen["visual"] == ""
    assert out == [{"concept": "value-to-index-map", "message": "You got value-to-index-map.", "line": 2,
                    "end_line": 0, "text": "", "importance": 2}]


def test_the_model_is_shown_the_diagram_its_ids_and_what_is_revealed(monkeypatch):
    _, seen = _run(monkeypatch, [], visual={**VISUAL, "revealed": ["seen"]})
    diagram, recipe, ids, revealed = seen["visual"].split("\n")
    assert diagram.startswith("diagram: ") and '"id":"lookup"' in diagram and recipe == "recipe: none"
    assert ids == "ids: seen, need, lookup" and revealed == "revealed: seen"


RECIPE = {"items": [{"kind": "list", "id": "steps", "items": ["make a map", "look up goal - v"]}]}


def test_the_recipe_is_revealed_as_the_diagram_is(monkeypatch):
    """The recipe goes to the model beside the diagram; its ids (prefixed `recipe:`) are cued, checked and hinted the
    same way, and the code may reveal elements of both."""
    visual = {**VISUAL, "recipe": RECIPE, "ids": [*VISUAL["ids"], "recipe:steps.0", "recipe:steps.1"],
              "revealed": ["recipe:steps.0"]}
    out, seen = _run(monkeypatch, [_cue("seen"), _cue("recipe:steps.0"), _cue("recipe:steps.1"), _cue("recipe:ghost"),
                                   Achievement(next_cue="lookup")], visual=visual)
    lines = seen["visual"].split("\n")
    assert lines[1].startswith('recipe: {"items"') and "recipe:steps.1" in lines[2] and lines[3] == "revealed: recipe:steps.0"
    assert out == [{"visual_cue": "seen"}, {"visual_cue": "recipe:steps.1"}, {"next_cue": "lookup"}]


def test_a_recipe_alone_is_still_revealed(monkeypatch):
    visual = {"recipe": RECIPE, "ids": ["recipe:steps.0"], "revealed": []}
    out, seen = _run(monkeypatch, [_cue("recipe:steps.0")], visual=visual)
    assert seen["visual"].startswith("diagram: none\nrecipe: ")
    assert out == [{"visual_cue": "recipe:steps.0"}]


def test_cues_and_achievements_keep_the_experts_order_and_a_cue_is_compact(monkeypatch):
    found = [_ach("value-to-index-map", 2, 2), _cue("seen"), _ach("complement", 4, 3, text="goal - v"), _cue("need"), _cue("lookup")]
    out, _ = _run(monkeypatch, found, visual=VISUAL)
    assert [a.get("concept") or a["visual_cue"] for a in out] == ["value-to-index-map", "seen", "complement", "need", "lookup"]
    assert out[1] == {"visual_cue": "seen"}


def test_a_cue_stands_alone_or_follows_a_concept_dropped_as_celebrated_before(monkeypatch):
    out, _ = _run(monkeypatch, [_ach("complement", 4), _cue("need")], visual=VISUAL,
                  achieved=[{"concept": "complement", "message": "m"}])
    assert out == [{"visual_cue": "need"}]


def test_unknown_revealed_and_repeated_cues_are_dropped(monkeypatch):
    out, _ = _run(monkeypatch, [_cue("nope"), _cue("seen"), _cue("need"), _cue("need"), _cue("")],
                  visual={**VISUAL, "revealed": ["seen"]})
    assert out == [{"visual_cue": "need"}]


def test_a_concept_celebrated_before_is_not_celebrated_again(monkeypatch):
    # Celebrated once; the learner renamed a variable since, and the model names the same idea again.
    out, _ = _run(monkeypatch, [_ach("complement_lookup", 4), _ach("hash-map-index", 2)],
                  achieved=[{"concept": "complement-lookup"}])
    assert [a["concept"] for a in out] == ["hash-map-index"]


def test_the_same_concept_twice_in_one_review_is_one(monkeypatch):
    out, _ = _run(monkeypatch, [_ach("early-return", 6, 2), _ach("Early return", 5, 1)])
    assert [a["line"] for a in out] == [6]


def test_nothing_is_celebrated_on_a_line_the_review_flags(monkeypatch):
    out, _ = _run(monkeypatch, [_ach("seen-map", 2, end_line=3), _ach("complement", 4)],
                  notes=[LineNote(line=3, note="j is off by one")])
    assert [a["concept"] for a in out] == ["complement"]


def test_a_follow_up_celebrates_only_what_changed(monkeypatch):
    previous = TYPED.replace("        need = goal - v\n", "")
    out, _ = _run(monkeypatch, [_ach("seen-map", 2), _ach("complement", 4)], previous=previous)
    assert [a["concept"] for a in out] == ["complement"]


def test_blank_or_unwritten_lines_and_empty_messages_are_dropped(monkeypatch):
    out, _ = _run(monkeypatch, [_ach("beyond", 40), _ach("blank", 0), Achievement(concept="quiet", message="  ", line=2),
                                Achievement(concept="  ", message="x", line=2)])
    assert out == []


def test_a_line_just_finished_is_celebrated_though_the_focused_section_is_empty(monkeypatch):
    # The caret moved on to the next section, still empty: the line just written before it still counts.
    previous = TYPED.replace("    index_of = {}\n", "")
    assert [a["concept"] for a in _run(monkeypatch, [_ach("hash-map-index", 2)], verdict="empty", previous=previous)[0]] == ["hash-map-index"]
    assert _run(monkeypatch, [])[0] == []


def test_a_span_is_kept_within_the_typed_code(monkeypatch):
    out, _ = _run(monkeypatch, [_ach("scan", 3, end_line=99)])
    assert out[0]["end_line"] == len(TYPED.split("\n"))


def test_the_hint_names_one_element_expected_next_last_and_never_one_shown(monkeypatch):
    found = [Achievement(next_cue="lookup"), _ach("map", 2, 2), _cue("seen"), Achievement(next_cue="need")]
    out, _ = _run(monkeypatch, found, visual=VISUAL)
    assert out == [{"concept": "map", "message": "You got map.", "line": 2, "end_line": 0, "text": "", "importance": 2},
                   {"visual_cue": "seen"}, {"next_cue": "lookup"}]
    # One this answer reveals, one revealed already, or one not in the diagram: no hint.
    for nxt, revealed in (("seen", []), ("need", ["need"]), ("nope", [])):
        out, _ = _run(monkeypatch, [_cue("seen"), Achievement(next_cue=nxt)], visual={**VISUAL, "revealed": revealed})
        assert all("next_cue" not in a for a in out), nxt


def test_the_coach_says_when_the_whole_block_is_complete_and_never_with_a_note_open(monkeypatch):
    def run(complete, notes=()):
        monkeypatch.setattr(h, "review_code", lambda **inputs: CodeReview(score=100, verdict="correct", commentary="c",
                                                                           line_notes=list(notes), complete=complete))
        return h.code_practice(_req())["result"]["complete"]
    assert run(True) is True
    assert run(False) is False
    assert run(True, [LineNote(line=4, note="off by one")]) is False
