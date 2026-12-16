"""Structure diagrams (`codeFiles[].structure`): the schema accepts the reference examples and rejects what isn't
in the language (unknown kinds, stray properties, raw markup slots). The renderer re-checks everything at runtime
(src/structure/model.ts); these tests keep authored lessons honest before they get there."""
from __future__ import annotations

import json
from pathlib import Path

import jsonschema
import pytest

ROOT = Path(__file__).resolve().parents[1]
SCHEMA = json.loads((ROOT / "schemas" / "lesson.schema.json").read_text())
SHOWCASE = ROOT / "scenes" / "draft" / "structure-showcase.json"


def _validator(defn: str) -> jsonschema.Draft202012Validator:
    # Only the definition asked for: the root's own lesson-or-scene choice is left out.
    root = {k: v for k, v in SCHEMA.items() if k in ("$schema", "$defs")}
    return jsonschema.Draft202012Validator({**root, "$ref": f"#/$defs/{defn}"})


def test_the_showcase_lesson_is_valid():
    lesson = json.loads(SHOWCASE.read_text())
    errors = list(_validator("lessonFormat").iter_errors(lesson))
    assert not errors, [e.message[:200] for e in errors]
    assert all("structure" in f for f in lesson["codeFiles"])


@pytest.mark.parametrize("structure", [
    {"items": [{"kind": "array", "id": "a", "items": [1, {"id": "x", "value": 2, "tone": "accent"}]}]},
    {"items": [{"kind": "map", "id": "m", "dir": "row", "entries": [{"key": "k", "value": {"kind": "list", "items": [1]}}]}],
     "links": [{"from": "m.k.value", "to": ["m.k.key"], "line": "dashed", "arrow": "both"}]},
    {"items": [{"kind": "tree", "id": "t", "binary": True, "root": {"value": 1, "left": None, "right": 2}}]},
    {"items": [{"kind": "graph", "id": "g", "directed": True, "nodes": ["A", {"id": "B", "at": [1, 0]}], "edges": [["A", "B", 3]]}]},
    {"items": [{"kind": "text", "tex": "O(n)"}], "pointers": [{"to": "x", "label": "i"}]},
    # A diagram of several functions: each part names the one it draws.
    {"items": [{"kind": "group", "id": "two_sum", "function": "two_sum", "items": [{"kind": "array", "id": "nums", "items": [1], "function": "two_sum"}]}]},
    # Visual Cue: connections named on their own; what shows from the start.
    {"items": [{"kind": "array", "id": "nums", "items": [2, 7]}, {"kind": "map", "id": "seen", "entries": []}], "given": ["nums"],
     "links": [{"id": "lookup", "from": "nums.0", "to": "seen"}], "pointers": [{"id": "i", "to": "nums.1", "label": "i"}],
     "ranges": [{"id": "window", "from": "nums.0", "to": "nums.1"}]},
])
def test_well_formed_structures_validate(structure):
    assert not list(_validator("structureDiagram").iter_errors(structure))


@pytest.mark.parametrize("structure", [
    {"items": []},
    {"items": [{"kind": "svg", "id": "s", "markup": "<script/>"}]},
    {"items": [{"kind": "array", "id": "a", "items": [1], "style": "fill:red"}]},
    {"items": [{"kind": "array", "id": "has space", "items": [1]}]},
    {"items": [{"kind": "value", "id": "v", "tone": "neon"}]},
    {"items": [{"kind": "box", "id": "b"}], "links": [{"from": "b", "to": "b", "color": "#f00"}]},
    {"items": [{"kind": "box", "id": "b"}], "links": [{"id": "not a name", "from": "b", "to": "b"}]},
])
def test_structures_outside_the_language_are_rejected(structure):
    assert list(_validator("structureDiagram").iter_errors(structure))


def test_a_step_and_a_file_take_any_number_of_typed_illustrations():
    one = {"type": "state", "title": "t", "items": [{"kind": "text", "id": "a", "text": "x"}]}
    for defn, base in (("step", {"id": "s", "title": "s"}), ("codeFile", {"id": "f", "path": "f.py", "language": "python", "source": "x"})):
        check = _validator(defn)
        assert not list(check.iter_errors({**base, "structure": one, "illustrations": [one] * 7}))
        assert list(check.iter_errors({**base, "illustrations": one}))
        assert list(check.iter_errors({**base, "illustrations": [{**one, "type": "Not A Word"}]}))
