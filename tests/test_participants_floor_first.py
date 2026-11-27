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
