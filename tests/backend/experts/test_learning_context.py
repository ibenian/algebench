"""Retrieval and the learner's progress, joined for an expert; and the endpoint that starts it."""
from __future__ import annotations

import pytest
from pydantic import ValidationError

from backend import knowledge_graph as K
from backend.experts import learning_context as L
from backend.experts.handlers.learning_context import handler as H
from backend.experts.modules.graph_lookup import intent as I
from backend.experts.modules.graph_lookup.signature import LookupPick


def _graph():
    ids = ["lock", "deadlock", "upgrade", "mvcc"] + [f"x{i}" for i in range(60)]
    return K.KnowledgeIndex.build([{"id": "les", "knowledgeGraph": {
        "concepts": [{"id": i, "label": i.title(), "definition": f"About {i}.", "refs": [{"scene": 0, "step": n}]} for n, i in enumerate(ids)],
        "relations": [{"source": "lock", "target": "deadlock", "type": "prerequisite-of"},
                      {"source": "upgrade", "target": "deadlock", "type": "related-to"}]
                     + [{"source": "lock", "target": f"x{i}", "type": "uses"} for i in range(60)]}}])


def _look(**kw):
    return L.GraphCriteria(lookups=[L.GraphLookup(**kw)])


def test_retrieval_is_bounded_and_keeps_the_seeds():
    g = _graph()
    sub = L.retrieve(_look(terms=["lock"], depth=3), ["mvcc", "not-there"], index=g)
    assert len(sub.concepts) == L.MAX_CONTEXT_CONCEPTS and sub.truncated
    assert sub.ids[0] == "mvcc" and "lock" in sub.ids


def test_every_seed_stays_even_past_the_limit():
    g, seeds = _graph(), [f"x{i}" for i in range(5)]
    sub = L.retrieve(_look(terms=["deadlock"], depth=1), seeds, index=g, limit=3)
    assert sub.ids == seeds == sub.required_ids and sub.truncated
    sub = L.retrieve(_look(terms=["deadlock"], depth=1), ["mvcc"], index=g)
    assert sub.required_ids == ["mvcc"] and sub.seed_ids == ["deadlock"] and not sub.truncated


def test_a_broad_lookup_does_not_crowd_out_a_narrow_one():
    g = _graph()
    c = L.GraphCriteria(lookups=[L.GraphLookup(terms=["lock"], depth=2), L.GraphLookup(terms=["upgrade"], depth=0)])
    assert "upgrade" in L.retrieve(c, index=g, limit=4).ids


def test_standings_tell_assessed_seen_and_unknown_apart():
    sub = _graph().subgraph(["lock", "deadlock", "upgrade", "mvcc"])
    p = L.ConceptProgress
    ctx = L.LearningContext(sub, {"lock": p(band="high", mastery=.82, evaluated=3), "deadlock": p(band="low", mastery=.2, evaluated=1),
                                  "upgrade": p(band="met")})
    assert ctx.standing("lock") == "mastered (82%, 3 answers)"
    assert ctx.standing("deadlock") == "needs reinforcement (20%, 1 answer)"
    assert ctx.standing("upgrade") == "seen but not assessed yet"     # visiting is not mastery
    assert ctx.standing("mvcc") == "no evidence yet"
    assert L.LearningContext(sub, None).standing("lock") == "unknown"
    # A band that claims mastery without a score is not evidence.
    assert L.LearningContext(sub, {"lock": p(band="high")}).standing("lock") == "seen but not assessed yet"


def test_text_uses_handles_never_ids():
    ctx = L.LearningContext(_graph().subgraph(["lock", "deadlock"]), {})
    assert ctx.concepts_text(lambda c: "L1.S1.T1").splitlines()[0] == "C1 Lock | learner: no evidence yet | taught at L1.S1.T1 | About lock."
    assert ctx.relations_text() == "C1 is a prerequisite of C2"
    assert ctx.ids("c2; `C1`, C99, lock") == ["deadlock", "lock"]


def test_followed_relations_are_told_apart_from_the_others():
    g = K.KnowledgeIndex.build([{"id": "les", "knowledgeGraph": {
        "concepts": [{"id": i, "label": i.title()} for i in ("lock", "wait", "deadlock")],
        "relations": [{"source": "lock", "target": "wait", "type": "uses"},
                      {"source": "lock", "target": "deadlock", "type": "related-to"},
                      {"source": "wait", "target": "deadlock", "type": "prerequisite-of"}]}}])
    ctx = L.LearningContext(L.retrieve(_look(terms=["lock"], depth=1), index=g))
    assert ctx.relations_text().splitlines() == [
        L.FOLLOWED, "C1 uses C2", "C1 is related to C3", L.AMONG, "C2 is a prerequisite of C3"]


def test_the_models_lookups_are_data_made_safe():
    c = I.read_lookups([
        LookupPick(terms="lock (a, b); deadlock", relations="prerequisite-of, made-up", direction="IN", depth="9"),
        LookupPick(terms="  ", relations="", direction="", depth=""),
        LookupPick(terms="mvcc", relations="", direction="sideways", depth="deep")])
    assert [x.model_dump() for x in c.lookups] == [
        {"terms": ["lock (a, b)", "deadlock"], "relations": ["prerequisite-of"], "direction": "in", "depth": 3},
        {"terms": ["mvcc"], "relations": [], "direction": "both", "depth": 1}]


def test_a_failed_model_call_falls_back_to_the_targets_words(monkeypatch):
    def boom():
        raise RuntimeError("no model")
    monkeypatch.setattr(I, "_lookups", boom)
    assert I.propose_lookups(target="deadlock") == L.default_criteria("deadlock")


def test_the_endpoint_answers_criteria_and_concept_ids_only(monkeypatch):
    g = _graph()
    monkeypatch.setattr(H, "knowledge_index", lambda: g)
    monkeypatch.setattr(L, "knowledge_index", lambda: g)
    seen = {}
    monkeypatch.setattr(H, "propose_lookups", lambda **kw: seen.update(kw) or _look(terms=["deadlock"], depth=1))
    out = H.learning_context(H.LearningContextRequest(target="what is a deadlock", seeds=["mvcc"]))["result"]
    assert set(out) == {"criteria", "concepts"}
    assert set(out["concepts"]) == {"deadlock", "lock", "upgrade", "mvcc"}
    assert "Deadlock" in seen["nearby"] and "X3" not in seen["nearby"]   # not the whole graph
    # What comes back is accepted as it is by the request it is for.
    assert L.GraphCriteria.model_validate(out["criteria"]).lookups


def test_bad_input_is_refused():
    with pytest.raises(ValidationError):
        H.LearningContextRequest(target="x", seeds=["a b"])
    with pytest.raises(ValidationError):
        L.GraphLookup(terms=["x"], depth=9)
    with pytest.raises(ValidationError):
        L.ConceptProgress(band="high", mastery=1.4)
