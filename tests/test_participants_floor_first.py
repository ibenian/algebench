"""The presenter does not open before a participant the learner spoke to (code_assist's floor_first guard)."""
from types import SimpleNamespace as S

from backend.experts.participants import Participant, floor_first, floor_note


def _p(pid="challenger", role="critic"):
    return Participant(id=pid, role=role, name="Challenger")


def talk(s):
    return not s.code


def test_the_presenters_opening_talk_is_dropped():
    steps = [S(speaker="", code=""), S(speaker="challenger", code=""), S(speaker="", code="")]
    assert [s.speaker for s in floor_first(steps, [_p()], talk)] == ["challenger", ""]


def test_a_presenter_step_that_types_stays():
    steps = [S(speaker="", code="x = 1"), S(speaker="challenger", code="")]
    assert len(floor_first(steps, [_p()], talk)) == 2


def test_nothing_changes_when_the_participant_never_speaks():
    steps = [S(speaker="", code=""), S(speaker="", code="")]
    assert len(floor_first(steps, [_p()], talk)) == 2


def test_the_note_says_it_speaks_first():
    assert "speaks first" in floor_note([_p()])


def test_a_pairing_turn_now_and_then_nudges_one_participant():
    import random
    from backend.experts.handlers.code_assist.handler import pair_cue
    ps = [_p("challenger", "challenger"), _p("skeptic", "skeptic")]
    cues = [pair_cue(ps, random.Random(n)) for n in range(40)]
    assert any(cues) and not all(cues)
    assert {("challenger" if "`challenger`" in c else "skeptic") for c in cues if c} == {"challenger", "skeptic"}
    assert pair_cue([], random.Random(1)) == ""


def test_the_voice_hears_the_style_without_its_jumps_in():
    from backend.experts.participants import ROLES, voice_style
    assert voice_style("Dry humour. Jumps in: often.") == "Dry humour."
    assert "Jumps in" not in voice_style(ROLES["challenger"].style)
    assert voice_style("Just calm.") == "Just calm."


def test_a_participant_step_that_says_nothing_is_dropped():
    from backend.experts.modules.code_assist.intent import clean_steps
    from backend.experts.modules.code_assist.signature import AssistStep
    from backend.experts.participants import spoken
    Step = spoken(AssistStep)
    steps = clean_steps([Step(speaker="curious_student", say=""), Step(speaker="", say="Done.")], speakers={"curious_student"})
    assert [(s.speaker, s.say) for s in steps] == [("", "Done.")]
