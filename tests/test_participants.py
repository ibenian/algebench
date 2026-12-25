"""Invited participants: the role registry, and how the presenter and Type along attribute their steps.

The LM is stubbed. What matters: a presentation without participants is asked exactly as before; with them, the
expert is given their brief and each step comes back naming its speaker (empty for the presenter).
"""
from __future__ import annotations

import re
from pathlib import Path
from types import SimpleNamespace

import pytest

from backend.experts import participants as P
from backend.experts.handlers.code_assist import handler as ca
from backend.experts.handlers.code_assist.models import CodeAssistRequest
from backend.experts.handlers.participant_roles.handler import ParticipantRolesRequest, participant_roles
from backend.experts.handlers.scene_present import handler as sp
from backend.experts.handlers.scene_present.models import ScenePresentRequest
from backend.experts.modules.code_assist import intent as ca_intent
from backend.experts.modules.code_assist.signature import AssistStep, CodeAssistSig
from backend.experts.modules.scene_present import intent as sp_intent
from backend.experts.modules.scene_present.signature import PresentStep, ScenePresentSig

SKEPTIC = {"id": "skeptic", "role": "skeptic", "name": "Skeptic"}


# ── The registry ──

def test_the_roles_are_registered_with_distinct_voices():
    assert list(P.ROLES) == ["critic", "curious_student", "challenger", "skeptic", "co_explorer", "interviewer", "custom"]
    assert [r.id for r in P.ROLES.values() if r.custom] == ["custom"]
    assert len({r.voice for r in P.ROLES.values()}) == len(P.ROLES)
    assert P.ROLES["curious_student"].character == "giggly"
    assert all(r.mode in P.DELIVERY_MODES for r in P.ROLES.values())


def test_role_defaults_are_characters_and_voices_the_tts_selector_offers():
    import gemini_live_tools
    js = (Path(gemini_live_tools.__file__).parent / "static" / "voice-character-selector.js").read_text()
    characters = set(re.findall(r"\{ id: '([a-z_]+)', label:", js))
    voices = set(re.findall(r"'([A-Z][a-z]+)'", js[js.index("GEMINI_VOICES = ["):]))
    for r in P.ROLES.values():
        assert r.character in characters, r.id
        assert r.voice in voices, r.id


def test_roles_are_extensible_and_checked():
    with pytest.raises(ValueError):
        P.register_role(P.Role("skeptic", "Again", "", "", "skeptic", "Orus"))
    with pytest.raises(ValueError):
        P.register_role(P.Role("Bad Id", "Bad", "", "", "skeptic", "Orus"))
    with pytest.raises(ValueError):
        P.register_role(P.Role("loud", "Loud", "", "", "skeptic", "Orus", mode="shout"))


def test_the_roles_endpoint_lists_them_without_their_prompts():
    roles = participant_roles(ParticipantRolesRequest())["roles"]
    assert [r["id"] for r in roles] == list(P.ROLES)
    assert set(roles[0]) == {"id", "label", "summary", "character", "voice", "mode", "emoji", "custom", "style"}
    assert all(r["style"] for r in roles if not r["custom"]), "every preset role has its attitude"
    assert next(r for r in roles if r["custom"])["style"] == "", "a custom one's is the learner's"


def test_a_custom_participant_is_briefed_by_the_name_the_learner_gave_it():
    p = P.Participant(id="devils_advocate", role="custom", name="Devil's Advocate")
    assert P.brief([p]).startswith("devils_advocate: Devil's Advocate (Custom): The learner made you up and named you")
    assert [x.id for x in P.addressed("Devil's Advocate, what do you think?", [p])] == ["devils_advocate"]


def test_the_brief_gives_each_participant_its_attitude_the_learners_over_the_roles():
    assert "Attitude: Doubtful and persistent" in P.brief([P.Participant(**SKEPTIC)])
    own = P.Participant(**SKEPTIC, style="Gentle,\n  never sarcastic.")
    assert P.brief([own]).endswith("Attitude: Gentle, never sarcastic.")
    assert "Attitude" not in P.brief([P.Participant(id="x", role="custom", name="X")])


def test_the_brief_names_known_participants_once_and_the_speaker_is_one_of_them():
    ps = [P.Participant(**SKEPTIC), P.Participant(id="skeptic", role="critic"), P.Participant(id="ghost", role="nobody"),
          P.Participant(id="presenter", role="critic")]
    assert [p.id for p in P.known(ps)] == ["skeptic"]
    assert P.brief(ps).startswith("skeptic: Skeptic (Skeptic): You look for where it breaks")
    assert P.speaker("Skeptic", {"skeptic"}) == "skeptic"
    assert P.speaker("presenter", {"skeptic"}) == ""
    assert P.speaker("critic", {"skeptic"}) == ""


def test_the_shared_signature_adds_the_participants_and_a_speaker_and_leaves_the_original_alone():
    sig = P.with_participants(ScenePresentSig, PresentStep)
    assert "participants" in sig.input_fields and "participants" not in ScenePresentSig.input_fields
    step = sig.output_fields["steps"].annotation.__args__[0]
    assert "speaker" in step.model_fields and "speaker" not in PresentStep.model_fields
    assert P.SHARED_FLOOR.strip()[:30] in sig.instructions and P.SHARED_FLOOR.strip()[:30] not in ScenePresentSig.instructions
    assert P.with_participants(ScenePresentSig, PresentStep) is sig   # one variant, cached


# ── The walk-through ──

def _present_req(**kw) -> ScenePresentRequest:
    base = dict(question="Why does it work?", lesson="Two Sum", view="seen = {}",
                targets=[{"ref": "nums[2]", "about": "7"}, {"ref": "row:seen"}])
    return ScenePresentRequest(**{**base, **kw})


def test_without_participants_the_walk_through_is_asked_and_answered_as_before(monkeypatch):
    asked = []
    raw = [PresentStep(say="Here.", target="nums[2]")]
    monkeypatch.setattr(sp_intent, "_presenter", lambda shared=False: asked.append(shared) or (lambda **_: SimpleNamespace(steps=raw)))
    inputs = sp.render_inputs(_present_req())
    assert "participants" not in inputs
    out = sp.scene_present(_present_req())["result"]["steps"]
    assert asked == [False] and "speaker" not in out[0]


def test_with_a_participant_each_beat_names_its_speaker(monkeypatch):
    asked, seen = [], {}
    Spoken = P.spoken(PresentStep)
    raw = [Spoken(say="Seven was seen at index two.", target="nums[2]"),
           Spoken(say="What if the list has the same number twice?", speaker="Skeptic", target="nums[2]"),
           Spoken(say="Then the earlier index is kept, and that is fine.", speaker="presenter"),
           Spoken(say="Who am I?", speaker="stranger")]

    def presenter(shared=False):
        asked.append(shared)
        return lambda **inputs: seen.update(inputs) or SimpleNamespace(steps=raw)
    monkeypatch.setattr(sp_intent, "_presenter", presenter)
    out = sp.scene_present(_present_req(participants=[SKEPTIC]))["result"]["steps"]
    assert asked == [True]
    assert seen["participants"].startswith("skeptic: Skeptic (Skeptic):")
    assert [s["speaker"] for s in out] == ["", "skeptic", "", ""]
    assert out[1]["target"] == "nums[2]"


def test_an_unknown_role_is_no_participant(monkeypatch):
    asked = []
    monkeypatch.setattr(sp_intent, "_presenter", lambda shared=False: asked.append(shared) or (lambda **_: SimpleNamespace(steps=[PresentStep(say="Hi.")])))
    out = sp.scene_present(_present_req(participants=[{"id": "x", "role": "jester"}]))["result"]["steps"]
    assert asked == [False] and "speaker" not in out[0]


def test_the_request_rejects_too_many_or_malformed_participants():
    with pytest.raises(ValueError):
        _present_req(participants=[{**SKEPTIC, "id": f"s{k}"} for k in range(P.MAX_PARTICIPANTS + 1)])
    with pytest.raises(ValueError):
        _present_req(participants=[{"id": "Bad Id", "role": "skeptic"}])


# ── Type along ──

def _assist_req(**kw) -> CodeAssistRequest:
    base = dict(language="python", expected="def f(xs):\n    return sum(xs)", typed="def f(xs):", scope="all")
    return CodeAssistRequest(**{**base, **kw})


def _assistant(steps, asked):
    return lambda canvas=False, shared=False, celebrate=False: asked.append(shared) or (lambda **_: SimpleNamespace(plan="Plan.", steps=steps, closing="Over to you."))


def test_type_along_without_participants_is_unchanged(monkeypatch):
    asked = []
    monkeypatch.setattr(ca_intent, "_assistant", _assistant([AssistStep(say="Sum it.", code="def f(xs):\n    return sum(xs)")], asked))
    out = ca.code_assist(_assist_req())["result"]["steps"]
    assert asked == [False] and "speaker" not in out[0]


def test_a_participant_talks_but_never_types_and_is_not_merged_into_the_presenters_step(monkeypatch):
    asked = []
    Spoken = P.spoken(AssistStep)
    steps = [Spoken(say="Sum it.", code="def f(xs):\n    return sum(xs)"),
             Spoken(say="What does it return for an empty list?", speaker="skeptic", code="def f(xs):\n    return 0"),
             Spoken(say="Zero: sum of nothing is zero.", code="")]
    monkeypatch.setattr(ca_intent, "_assistant", _assistant(steps, asked))
    out = ca.code_assist(_assist_req(participants=[SKEPTIC]))["result"]["steps"]
    assert asked == [True]
    # Talk that types nothing joins the step before it only when the same speaker says it: the presenter's answer to
    # the skeptic's question is a step of its own, not the skeptic's explanation.
    assert [(s["speaker"], s["code"], s["say"][:4]) for s in out] == [("", "def f(xs):\n    return sum(xs)", "Sum "), ("skeptic", "", "What"), ("", "", "Zero")]


def test_talk_by_the_same_speaker_still_joins_the_step_before(monkeypatch):
    Spoken = P.spoken(AssistStep)
    steps = [Spoken(say="Sum it.", code="def f(xs):\n    return sum(xs)"), Spoken(say="That is all.", code="")]
    monkeypatch.setattr(ca_intent, "_assistant", _assistant(steps, []))
    out = ca.code_assist(_assist_req(participants=[SKEPTIC]))["result"]["steps"]
    assert len(out) == 1 and out[0]["explain"] == "That is all."


def test_participants_stay_out_of_one_on_one_scopes(monkeypatch):
    asked = []
    monkeypatch.setattr(ca_intent, "_assistant", _assistant([AssistStep(say="Next line.", code="def f(xs):\n    return")], asked))
    req = _assist_req(scope="fix", participants=[SKEPTIC])
    assert "participants" not in ca.render_inputs(req)
    ca.code_assist(req)
    assert asked == [False]


def test_pairing_lets_participants_chip_in_by_their_tendency_without_forcing_them(monkeypatch):
    asked = []
    monkeypatch.setattr(ca_intent, "_assistant", _assistant([AssistStep(say="Next line.", code="def f(xs):\n    return")], asked))
    req = _assist_req(scope="pair", participants=[SKEPTIC])
    inputs = ca.render_inputs(req)
    assert "participants" in inputs
    ca.code_assist(req)
    assert len(asked) == 1   # none of them spoke, and pairing does not ask again for them


# ── Everyone invited is heard ──

STUDENT = {"id": "curious_student", "role": "curious_student", "name": "Curious Student"}


def test_a_walk_through_leaving_a_participant_out_is_asked_again_and_told_who(monkeypatch):
    Spoken = P.spoken(PresentStep)
    answers = [[Spoken(say="It works."), Spoken(say="Because.")],
               [Spoken(say="It works."), Spoken(say="Why?", speaker="skeptic"), Spoken(say="Because."),
                Spoken(say="What is seen?", speaker="curious_student"), Spoken(say="A dict.")]]
    questions = []

    def presenter(shared=False):
        return lambda **inputs: questions.append(inputs["question"]) or SimpleNamespace(steps=answers[len(questions) - 1])
    monkeypatch.setattr(sp_intent, "_presenter", presenter)
    out = sp.scene_present(_present_req(participants=[SKEPTIC, STUDENT]))["result"]["steps"]
    assert len(questions) == 2 and "Curious Student (`curious_student`)" in questions[1] and "Skeptic (`skeptic`)" in questions[1]
    assert [s["speaker"] for s in out] == ["", "skeptic", "", "curious_student", ""]


def test_asked_again_without_a_better_answer_the_first_stands(monkeypatch):
    Spoken = P.spoken(PresentStep)
    first = [Spoken(say="Alone.")]
    calls = []
    monkeypatch.setattr(sp_intent, "_presenter", lambda shared=False: (lambda **_: calls.append(1) or SimpleNamespace(steps=first)))
    out = sp.scene_present(_present_req(participants=[SKEPTIC]))["result"]["steps"]
    assert len(calls) == 2 and [s["say"] for s in out] == ["Alone."]


def test_type_along_leaving_a_participant_out_is_asked_again(monkeypatch):
    Spoken = P.spoken(AssistStep)
    answers = [[Spoken(say="Sum it.", code="def f(xs):\n    return sum(xs)")],
               [Spoken(say="Sum it.", code="def f(xs):\n    return sum(xs)"), Spoken(say="And empty?", speaker="skeptic"), Spoken(say="Zero.")]]
    requests = []

    def assistant(canvas=False, shared=False, celebrate=False):
        return lambda **inputs: requests.append(inputs["request"]) or SimpleNamespace(plan="Plan.", steps=answers[len(requests) - 1], closing="Done.")
    monkeypatch.setattr(ca_intent, "_assistant", assistant)
    out = ca.code_assist(_assist_req(participants=[SKEPTIC]))["result"]["steps"]
    assert len(requests) == 2 and "Skeptic (`skeptic`)" in requests[1]
    assert [s["speaker"] for s in out] == ["", "skeptic", ""]


def test_one_participant_heard_is_a_conversation_not_asked_again(monkeypatch):
    # The learner spoke to the Curious Student: it explains, and the Skeptic, quiet, is not forced in.
    Spoken = P.spoken(PresentStep)
    steps = [Spoken(say="Over to you."), Spoken(say="So we look it up first.", speaker="curious_student")]
    calls = []
    monkeypatch.setattr(sp_intent, "_presenter", lambda shared=False: (lambda **_: calls.append(1) or SimpleNamespace(steps=steps)))
    sp.scene_present(_present_req(participants=[SKEPTIC, STUDENT]))
    assert len(calls) == 1


def test_the_learners_own_words_reach_the_presenter_with_participants_only():
    reworded = "Walk through how Two Sum uses the hash map."
    said = "Curious Student, can you explain this?"
    assert sp.render_inputs(_present_req(question=reworded, asked=said, participants=[STUDENT]))["question"].startswith(f"{reworded}\n\nThe learner's own words (follow them, above all on who should speak): {said}")
    assert sp.render_inputs(_present_req(question=reworded, asked=said))["question"] == reworded
    # Their words already in the question: nothing added.
    assert sp.render_inputs(_present_req(question=said, asked=said, participants=[STUDENT]))["question"].startswith(f"{said}\n\n[The learner is speaking to")


def test_a_participant_spoken_to_is_found_by_name_role_or_id():
    ps = [P.Participant(**SKEPTIC), P.Participant(**STUDENT)]
    assert [p.id for p in P.addressed("Curious Student, can you explain?", ps)] == ["curious_student"]
    assert [p.id for p in P.addressed("let the skeptic answer", ps)] == ["skeptic"]
    assert [p.id for p in P.addressed("curious_student: why?", ps)] == ["curious_student"]
    assert P.addressed("Explain the dictionary.", ps) == []
    assert P.addressed("I'm skeptical", ps) == []


def test_spoken_to_and_not_given_the_floor_the_walk_through_is_asked_again(monkeypatch):
    Spoken = P.spoken(PresentStep)
    answers = [[Spoken(say="Sure."), Spoken(say="First, 9 - 4."), Spoken(say="Then 7.")],
               [Spoken(say="Over to the student."), Spoken(say="First, 9 - 4.", speaker="curious_student"),
                Spoken(say="Then 7 is waiting.", speaker="curious_student")]]
    questions = []

    def presenter(shared=False):
        return lambda **inputs: questions.append(inputs["question"]) or SimpleNamespace(steps=answers[len(questions) - 1])
    monkeypatch.setattr(sp_intent, "_presenter", presenter)
    out = sp.scene_present(_present_req(question="Curious Student explains how seen finds the pair.", participants=[SKEPTIC, STUDENT]))["result"]["steps"]
    assert "`speaker`: `curious_student`" in questions[0]
    assert len(questions) == 2
    assert [s["speaker"] for s in out] == ["", "curious_student", "curious_student"]


def test_type_along_tells_the_assistant_who_was_spoken_to():
    inputs = ca.render_inputs(_assist_req(scope="narrate", request="Skeptic, walk me through it", participants=[SKEPTIC]))
    assert inputs["request"].startswith("Skeptic, walk me through it\n[The learner is speaking to Skeptic")


# ── Joining ──

def test_a_participant_greets_in_one_plain_line_and_always_says_hello(monkeypatch):
    from backend.experts.handlers.participant_roles import greeting as g
    seen = {}
    monkeypatch.setattr(g.dspy, "Predict", lambda sig: (lambda **kw: seen.update(kw) or SimpleNamespace(greeting='**Hi!** I am here to poke holes.\nSecond line.')))
    out = g.participant_greeting(g.ParticipantGreetingRequest(role="skeptic", name="Skeptic", character="Skeptic", topic="Two Sum"))
    assert out == {"greeting": "Hi! I am here to poke holes."}
    assert seen["name"] == "Skeptic" and seen["role"].startswith("You look for where it breaks") and seen["topic"] == "Two Sum"

    def boom(sig):
        raise RuntimeError("down")
    monkeypatch.setattr(g.dspy, "Predict", boom)
    assert g.participant_greeting(g.ParticipantGreetingRequest(role="critic", name="Critic"))["greeting"] == "Hi, I'm the Critic. Glad to join you!"
    # Named by the learner: by that name, not "the Ada".
    assert g.participant_greeting(g.ParticipantGreetingRequest(role="critic", name="Ada"))["greeting"] == "Hi, I'm Ada. Glad to join you!"
    assert "Glad to join" in g.participant_greeting(g.ParticipantGreetingRequest(role="jester"))["greeting"]


# ── The presenter's style ──

def test_the_presenters_style_reaches_the_walk_through_and_type_along_only_when_given():
    assert "manner" not in sp.render_inputs(_present_req())["question"]
    q = sp.render_inputs(_present_req(presenter_style="feels a bit grumpy today"))["question"]
    assert q.startswith("Why does it work?") and "Your manner as the presenter" in q and "feels a bit grumpy today" in q
    assert "grumpy" in ca.render_inputs(_assist_req(request="Explain.", presenter_style="grumpy"))["request"]
    assert "manner" not in ca.render_inputs(_assist_req(request="Explain."))["request"]


def test_styles_have_a_meaningful_limit():
    assert all(len(r.style) <= P.MAX_STYLE for r in P.ROLES.values())
    with pytest.raises(ValueError):
        _present_req(presenter_style="x" * (P.MAX_STYLE + 1))
    with pytest.raises(ValueError):
        P.Participant(id="a", role="critic", style="x" * (P.MAX_STYLE + 1))
