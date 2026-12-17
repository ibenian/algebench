"""Schema-validate every published scene (lesson) file.

Ensures every ``scenes/*.json`` conforms to ``schemas/lesson.schema.json``.
Drafts under ``scenes/draft/`` are intentionally skipped — they are WIP and
allowed to lag behind the schema. Mirrors ``test_semantic_graph_themes.py``
for scenes.

The CI workflow (.github/workflows/validate-data.yml) runs the same check
against changed files on every PR; this test catches regressions locally
and gives devs a single ``pytest`` invocation that covers all data-shape
invariants for published content.
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import pytest
from jsonschema import Draft202012Validator

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

REPO_ROOT = Path(__file__).parent.parent
SCENES_DIR = REPO_ROOT / "scenes"
SCHEMA_PATH = REPO_ROOT / "schemas" / "lesson.schema.json"


@pytest.fixture(scope="module")
def schema() -> dict:
    with open(SCHEMA_PATH) as f:
        return json.load(f)


@pytest.fixture(scope="module")
def validator(schema: dict) -> Draft202012Validator:
    Draft202012Validator.check_schema(schema)
    return Draft202012Validator(schema)


def scene_files() -> list[Path]:
    """Published scene files only — drafts under scenes/draft/ are WIP
    and allowed to lag behind the schema."""
    files = sorted(SCENES_DIR.glob("*.json"))
    assert files, f"No scene files found under {SCENES_DIR}"
    return files


def test_schema_is_well_formed(schema: dict) -> None:
    Draft202012Validator.check_schema(schema)


@pytest.mark.parametrize("fields,valid", [
    ({"values": []}, True),
    ({"values": [0, "(", True, None]}, True),
    ({"lengthExpr": "n", "valueExpr": "idx"}, True),
    ({"shape": [1], "valueExpr": "idx"}, True),
    ({"shape": [0], "valueExpr": "idx"}, False),
    ({}, False),
    ({"shape": [2, 2], "valueExpr": "idx"}, False),
    ({"values": [0] * 257}, False),
    ({"values": [{}]}, False),
])
def test_stack_schema(schema: dict, fields: dict, valid: bool) -> None:
    """Stacks accept empty primitives but reject unusable cell sources."""
    element_validator = Draft202012Validator({
        "$defs": schema["$defs"], "$ref": "#/$defs/element",
    })
    assert element_validator.is_valid({"type": "stack", **fields}) is valid


@pytest.mark.parametrize("scene_path", scene_files(), ids=lambda p: str(p.relative_to(Path(__file__).parent.parent)))
def test_scene_matches_schema(scene_path: Path, validator: Draft202012Validator) -> None:
    with open(scene_path) as f:
        data = json.load(f)

    errors = sorted(validator.iter_errors(data), key=lambda e: list(e.absolute_path))
    if errors:
        lines = [f"{scene_path.name} failed schema validation:"]
        for error in errors:
            location = " > ".join(str(p) for p in error.absolute_path) or "(root)"
            lines.append(f"  [{location}] {error.message}")
        pytest.fail("\n".join(lines))


@pytest.mark.parametrize("imports,valid", [
    ([], True),
    (["habitats/rotating-drum"], True),
    (["habitats/rotating-drum", "habitats/rotating-drum"], False),
    ("habitats/rotating-drum", False),
    (["../habitats/rotating-drum"], False),
    (["space/orbitalLighting"], False),
    (None, False),
])
def test_visual_imports_are_root_lists(validator, imports, valid):
    scene = {"title": "Scene", "elements": [], "visualBindings": {"person_walk": "pilot"}}
    root = {"title": "Lesson", "scenes": [scene]}
    assert validator.is_valid({**scene, "import-visual": imports}) is valid
    assert validator.is_valid({**root, "import-visual": imports}) is valid
    assert not validator.is_valid({
        **root, "scenes": [{**scene, "import-visual": imports}],
    })
