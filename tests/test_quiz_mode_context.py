"""Quiz Mode is the app's state, sent in the context every turn: the prompt follows it, not the chat history."""
import pytest
from backend.agent_tools import (ALL_TOOL_DECLS, QUIZ_MODE_RULES, build_system_prompt, quiz_mode_section,
                                 quiz_mode_tool_result)


def _quiz_line(prompt):
    return next(line for line in prompt.splitlines() if 'QUIZ MODE:' in line)


def test_on_carries_the_rules_and_its_authority():
    line = _quiz_line(build_system_prompt({'currentScene': {}, 'runtime': {'quizMode': {'active': True}}}))
    assert 'QUIZ MODE: ON' in line
    assert QUIZ_MODE_RULES in line
    assert 'never overrides' in line
    assert 'active=false' in line


def test_off_says_an_earlier_quiz_is_over():
    line = _quiz_line(build_system_prompt({'currentScene': {}, 'runtime': {'quizMode': {'active': False}}}))
    assert 'QUIZ MODE: OFF' in line
    assert 'is over' in line
    assert 'never overrides' in line
    assert QUIZ_MODE_RULES not in line


def test_state_wins_over_history_in_the_prompt():
    # The history isn't in the system prompt: only the state decides the line, whatever was said before.
    prompt = build_system_prompt({'currentScene': {}, 'runtime': {'quizMode': {'active': False}}})
    assert 'QUIZ MODE: ON' not in prompt


@pytest.mark.parametrize('runtime', [{}, {'quizMode': None}, {'quizMode': 'on'}])
def test_no_line_without_the_state(runtime):
    assert quiz_mode_section(runtime) is None
    assert 'QUIZ MODE:' not in build_system_prompt({'currentScene': {}, 'runtime': runtime})


@pytest.mark.parametrize('active', ['yes', 1, None])
def test_only_true_is_on(active):
    assert 'QUIZ MODE: OFF' in quiz_mode_section({'quizMode': {'active': active}})


def test_line_sits_before_user_viewing():
    prompt = build_system_prompt({'currentScene': {}, 'runtime': {'quizMode': {'active': True}, 'activeTab': 'chat'}})
    assert prompt.index('QUIZ MODE: ON') < prompt.index('USER VIEWING')


def test_tool_is_offered():
    assert any(d.name == 'set_quiz_mode' for d in ALL_TOOL_DECLS)


@pytest.mark.parametrize('given,active', [(True, True), ('true', True), (' True ', True), (False, False),
                                          ('false', False), (None, False)])
def test_tool_result_normalizes_active(given, active):
    args = {'active': given}
    result = quiz_mode_tool_result(args)
    assert args['active'] is active
    assert result['status'] == 'success' and result['active'] is active
    assert (QUIZ_MODE_RULES in result['message']) is active


def test_newest_turn_carries_the_state_as_a_second_part():
    from backend.server import _newest_turn_parts
    parts = _newest_turn_parts('go on', {'runtime': {'quizMode': {'active': False}}})
    assert [p.text for p in parts][0] == 'go on'
    assert len(parts) == 2 and 'Quiz Mode is OFF' in parts[1].text and 'go on' in parts[1].text
    on = _newest_turn_parts('ok', {'runtime': {'quizMode': {'active': True}}})
    assert 'Quiz Mode is ON' in on[1].text


@pytest.mark.parametrize('context', [{}, {'runtime': {}}, {'runtime': {'quizMode': 'on'}}, None])
def test_newest_turn_is_only_the_message_without_the_state(context):
    from backend.server import _newest_turn_parts
    assert [p.text for p in _newest_turn_parts('hi', context)] == ['hi']
