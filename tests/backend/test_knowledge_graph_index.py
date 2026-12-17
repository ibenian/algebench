"""The server's Knowledge Graph index: search, bounded traversal, subgraphs."""
from __future__ import annotations

import re
from pathlib import Path

import pytest

from backend import knowledge_graph as K

ROOT = Path(__file__).resolve().parents[2]


def _c(cid, label=None, **kw):
    return {"id": cid, "label": label or cid, **kw}


def _r(s, t, k="prerequisite-of", **kw):
    return {"source": s, "target": t, "type": k, **kw}


LESSONS = [
    {"id": "a", "glossary": {"2pl": {"markdown": "Grow, then shrink."}}, "knowledgeGraph": {
        "concepts": [_c("db.lock", "Lock", refs=[{"scene": 0, "step": 1, "label": "Locks"}, {"scene": "x"}]),
                     _c("db.two-phase-locking", "Two-Phase Locking", glossary="2pl"),
                     _c("db.deadlock", "Deadlock"), {"label": "no id"}, "junk"],
        "relations": [_r("db.lock", "db.two-phase-locking", description="it is made of them"),
                      _r("db.two-phase-locking", "db.deadlock", "related-to"),
                      _r("db.deadlock", "db.lock", "uses"),                 # a cycle
                      _r("db.lock", "nowhere"), _r("db.lock", "db.lock")]}},
    {"id": "b", "knowledgeGraph": {
        "concepts": [_c("db.lock", "Another name", refs=[{"scene": 3}]), _c("os.mutex", "Mutex"), _c("os.unblock", "Unblock")],
        "relations": [_r("os.mutex", "db.lock", "related-to")]}},
]


@pytest.fixture
def g():
    return K.KnowledgeIndex.build(LESSONS)


def test_one_concept_per_id_across_lessons_and_bad_entries_dropped(g):
    assert set(g.concepts) == {"db.lock", "db.two-phase-locking", "db.deadlock", "os.mutex", "os.unblock"}
    lock = g.get("db.lock")
    assert lock.label == "Lock" and lock.lessons == ["a", "b"]
    assert [(p.lesson, p.scene, p.step) for p in lock.places] == [("a", 0, 1), ("b", 3, -1)]
    assert g.get("db.two-phase-locking").definition == "Grow, then shrink."
    assert len(g.relations) == 4


def test_search_by_name_id_and_glossary(g):
    assert [c.id for c in g.search("lock")][0] == "db.lock"
    assert "os.unblock" not in [c.id for c in g.search("lock")]   # from a word's start
    for q in ("two phase locking", "Two-Phase", "2pl", "locking phase"):
        assert [c.id for c in g.search(q)] == ["db.two-phase-locking"], q
    assert g.search("  ") == [] and g.search("nothing here") == []
    assert len(g.search("db", limit=2)) == 2


def test_neighbours_by_direction_and_type(g):
    ids = lambda **kw: {c.id for c, _ in g.neighbours("db.lock", **kw)}
    assert ids() == {"db.two-phase-locking", "db.deadlock", "os.mutex"}
    assert ids(direction="out") == {"db.two-phase-locking"}
    assert ids(direction="in", types=["uses"]) == {"db.deadlock"}
    assert g.neighbours("unknown") == []


def test_traversal_goes_by_depth_and_survives_cycles(g):
    sub = g.traverse(["os.mutex"], depth=1)
    assert sub.ids == ["os.mutex", "db.lock"]
    sub = g.traverse(["os.mutex"], depth=4)
    assert sub.depth == {"os.mutex": 0, "db.lock": 1, "db.two-phase-locking": 2, "db.deadlock": 2}
    assert not sub.truncated
    assert g.traverse(["unknown"]).ids == []
    only = g.traverse(["db.lock"], depth=3, direction="out", types=["prerequisite-of"])
    assert only.ids == ["db.lock", "db.two-phase-locking"] and [r.type for r in only.relations] == ["prerequisite-of"]


def test_traversal_never_exceeds_its_limits():
    n = 400
    g = K.KnowledgeIndex.build([{"id": "x", "knowledgeGraph": {
        "concepts": [_c(f"c{i}") for i in range(n)], "relations": [_r("c0", f"c{i}") for i in range(1, n)]}}])
    sub = g.traverse(["c0"], limit=10)
    assert len(sub.concepts) == 10 and sub.truncated
    assert len(g.traverse(["c0"], depth=99, limit=10_000).concepts) == K.MAX_CONCEPTS
    chain = K.KnowledgeIndex.build([{"id": "x", "knowledgeGraph": {
        "concepts": [_c(f"c{i}") for i in range(20)], "relations": [_r(f"c{i}", f"c{i + 1}") for i in range(19)]}}])
    assert max(chain.traverse(["c0"], depth=99).depth.values()) == K.MAX_DEPTH


def test_traversal_touches_only_what_it_reaches(g, monkeypatch):
    """Through the adjacency index, not over every relation."""
    asked = []
    real = g.neighbours
    monkeypatch.setattr(g, "neighbours", lambda cid, *a: asked.append(cid) or real(cid, *a))
    g.traverse(["os.mutex"], depth=2)
    assert asked == ["os.mutex", "db.lock"]


def _web():
    """a -> b -> d, a -> c -> d, and b - c joined though no walk from a needs it."""
    return K.KnowledgeIndex.build([{"id": "x", "knowledgeGraph": {
        "concepts": [_c(i) for i in "abcdez"],
        "relations": [_r("a", "b"), _r("a", "c", "uses"), _r("b", "c", "related-to"), _r("b", "d"), _r("c", "d"),
                      _r("d", "e"), _r("a", "b", "solves")]}}])


def test_a_walk_records_only_the_relations_that_led_to_a_new_concept():
    sub = _web().traverse(["a"], depth=2)
    assert sub.seed_ids == ["a"] and sub.required_ids == []
    assert sub.traversed_relation_keys == [("a", "prerequisite-of", "b"), ("a", "uses", "c"), ("b", "prerequisite-of", "d")]
    # Everything among them is still there: a second relation to b, b to c, the other way to d.
    assert {r.key for r in sub.relations} - set(sub.traversed_relation_keys) == {
        ("a", "solves", "b"), ("b", "related-to", "c"), ("c", "prerequisite-of", "d")}


def test_a_relation_walked_backwards_keeps_its_own_direction():
    sub = _web().traverse(["d"], depth=1, direction="in")
    assert sub.traversed_relation_keys == [("b", "prerequisite-of", "d"), ("c", "prerequisite-of", "d")]


def test_nothing_is_recorded_where_nothing_was_walked():
    sub = _web().subgraph(["a", "b"])
    assert (sub.seed_ids, sub.traversed_relation_keys, sub.required_ids) == ([], [], [])
    assert sub.depth == {"a": 0, "b": 0}


def test_merging_keeps_starts_relations_and_the_fewest_hops():
    g = _web()
    walks = [g.traverse(["a"], depth=3), g.traverse(["d"], depth=1, direction="out")]
    assert walks[0].depth["d"] == 2 and walks[0].depth["e"] == 3
    sub = g.merge(walks)
    assert sub.ids == ["a", "d", "b", "e", "c"]     # in turn, nearest first
    assert sub.seed_ids == ["a", "d"]
    assert sub.depth == {"a": 0, "b": 1, "c": 1, "d": 0, "e": 1}
    assert sub.traversed_relation_keys == [("a", "prerequisite-of", "b"), ("a", "uses", "c"), ("b", "prerequisite-of", "d"),
                                           ("d", "prerequisite-of", "e")]   # found by both walks, told once
    assert len(sub.relations) == 7 and not sub.truncated


def test_a_merge_cut_short_says_nothing_about_what_it_dropped():
    g = _web()
    walks = [g.traverse(["a"], depth=1), g.traverse(["d"], depth=1), g.traverse(["z"], depth=0)]
    sub = g.merge(walks, limit=2)
    assert sub.ids == ["a", "d"] and sub.truncated
    assert sub.seed_ids == ["a", "d"] and sub.depth == {"a": 0, "d": 0}
    assert sub.relations == [] and sub.traversed_relation_keys == []
    sub = g.merge(walks, limit=4)
    kept = set(sub.ids)
    assert set(sub.depth) == kept and set(sub.seed_ids) <= kept
    assert set(sub.traversed_relation_keys) <= {r.key for r in sub.relations}


def test_required_concepts_are_never_dropped():
    g = _web()
    walk = g.traverse(["a"], depth=1)
    sub = g.merge([walk], ["z", "e", "nowhere", "d", "z"], limit=2)
    assert sub.ids == ["z", "e", "d"] == sub.required_ids and sub.truncated     # a, b and c found no room
    assert sub.seed_ids == [] and sub.depth == {}       # required, but no walk started at or reached them
    assert [r.key for r in sub.relations] == [("d", "prerequisite-of", "e")]
    # More of them than the limit is not a cut by itself.
    assert not g.merge([], ["z", "e", "d"], limit=2).truncated
    # They count in the limit; what was found fills the rest. One of them can also be a start.
    sub = g.merge([walk], ["z", "a"], limit=3)
    assert sub.ids == ["z", "a", "b"] and sub.required_ids == ["z", "a"] and sub.seed_ids == ["a"] and sub.truncated
    assert sub.depth == {"a": 0, "b": 1}


def test_relation_text_and_taught_at(g):
    r = g.out["db.lock"][0]
    assert K.relation_text(r, lambda i: g.get(i).label) == "Lock is a prerequisite of Two-Phase Locking (it is made of them)"
    assert [c.id for c in g.taught_at("a", 0, 1)] == ["db.lock"]
    assert [c.id for c in g.taught_at("a", 0, 5)] == ["db.lock"]   # the scene's, when the step has none
    assert g.taught_at("a", 9, 0) == []


def test_index_is_rebuilt_only_when_a_block_changes(monkeypatch):
    lessons = [dict(x) for x in LESSONS]
    monkeypatch.setattr(K, "_source", lambda: lessons)
    monkeypatch.setattr(K, "_built", ([], K.KnowledgeIndex()))
    first = K.knowledge_index()
    assert K.knowledge_index() is first
    lessons[1] = {**lessons[1], "knowledgeGraph": {"concepts": [_c("new")]}}
    assert "new" in K.knowledge_index().concepts


def test_relation_vocabulary_matches_the_browser():
    src = (ROOT / "src/graph-explorer/knowledge-model.ts").read_text()
    block = src[src.index("export const RELATION_TYPES"):]
    block = block[:block.index("};")]
    found = {k: (v, i) for k, v, i in re.findall(r"'([a-z-]+)':\s*\{ verb: '([^']+)', inverse: '([^']+)'", block)}
    assert found == K.RELATION_TYPES


def test_the_server_gives_the_index_its_lessons():
    import backend.server  # noqa: F401
    g = K.knowledge_index()
    assert g.get("db.lock-escalation") and len({p.lesson for c in g.concepts.values() for p in c.places}) > 1
