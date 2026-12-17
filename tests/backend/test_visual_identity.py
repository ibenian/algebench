"""The ids of lesson illustrations: the server's twin of src/visual-identity.ts, the committed lessons, and
/api/visuals, which says where an id is."""

import json
from pathlib import Path

from fastapi.testclient import TestClient

import backend.server as server
from backend.visual_identity import is_visual_id, lesson_ids, lesson_visuals, stamp_lesson, stamped

ROOT = Path(__file__).resolve().parents[2]
FIXTURE = json.loads((ROOT / "tests" / "fixtures" / "visual-ids.json").read_text(encoding="utf-8"))


def test_the_twin_names_a_lesson_as_the_browser_does():
    ids = {address: own for own, address in lesson_ids(FIXTURE["lesson"], FIXTURE["lessonId"]).items()}
    assert ids == FIXTURE["ids"]


def test_stamping_changes_only_ids_and_only_once():
    lesson = json.loads(json.dumps(FIXTURE["lesson"]))
    assert stamp_lesson(lesson, FIXTURE["lessonId"]) == len(FIXTURE["ids"]) - 1  # one had its own
    assert {a: d["id"] for a, d in lesson_visuals(lesson)} == FIXTURE["ids"]
    assert stamp_lesson(lesson, FIXTURE["lessonId"]) == 0


def test_an_illustration_put_first_does_not_take_the_id_of_the_one_it_moves():
    lesson = stamped({"scenes": [{"id": "s", "steps": [{"id": "t", "illustrations": [{"title": "a"}]}]}]}, "l")
    items = lesson["scenes"][0]["steps"][0]["illustrations"]
    first = items[0]["id"]
    items.insert(0, {"title": "new"})
    assert stamp_lesson(lesson, "l") == 1
    assert items[1]["id"] == first != items[0]["id"]


def test_a_builder_may_share_one_object_between_places():
    shared = {"title": "same"}
    lesson = stamped({"codeFiles": [{"id": "a", "structure": shared}, {"id": "b", "structure": shared}]}, "l")
    assert lesson["codeFiles"][0]["structure"]["id"] != lesson["codeFiles"][1]["structure"]["id"]
    assert shared == {"title": "same"}


def test_every_committed_illustration_has_an_id_no_other_has():
    """Missing one? ./run.sh scripts/stamp_visual_ids.py"""
    seen: dict[str, str] = {}
    for path in sorted((ROOT / "scenes").rglob("*.json")):
        for address, content in lesson_visuals(json.loads(path.read_text(encoding="utf-8"))):
            where, own = f"{path.name} {address}", content.get("id")
            assert is_visual_id(own), f"{where} has no id"
            assert own not in seen, f"{where} has the id of {seen[own]}"
            seen[own] = where
    assert seen


def test_the_endpoint_says_where_an_illustration_is(tmp_path, monkeypatch):
    monkeypatch.setattr(server, "scenes_dir", tmp_path)
    monkeypatch.setattr(server, "_lesson_summary_cache", {})
    (tmp_path / "draft").mkdir()
    lesson = {"title": "T", "scenes": [{"id": "s", "steps": [{"id": "t", "structure": {"title": "no id in the file"}}]}]}
    (tmp_path / "draft" / "l.json").write_text(json.dumps(lesson), encoding="utf-8")
    (own,) = lesson_ids(lesson, "draft/l")
    client = TestClient(server.create_app())
    assert client.get(f"/api/visuals/{own}").json() == {"lesson": "draft/l", "address": "scenes/s/steps/t/structure"}
    assert client.get("/api/visuals/illustration-" + "0" * 32).status_code == 404
    assert client.get("/api/visuals/nonsense").status_code == 404
    assert all(not k.startswith("_") for row in client.get("/api/scenes").json()["lessons"] for k in row)
