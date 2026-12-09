"""Learning Mode (Teach, Mentor, Quiz) is the app's state, sent in the context every turn: the prompt follows it, not
the chat history. Quiz Mode keeps its rules and lifecycle as before the generalization."""
import pytest
from backend.agent_tools import (ALL_TOOL_DECLS, LEARNING_MODE_LIFECYCLE, MENTOR_MODE_RULES, QUIZ_GRAPH_RULES,
                                 QUIZ_MODE_RULES, TEACH_MODE_RULES, build_system_prompt, learning_mode_section,
                                 learning_mode_tool_result, learning_scope_text, learning_state_note)


def _prompt(mode, scope=None, **runtime):
    return build_system_prompt({'currentScene': {}, 'runtime': {'learningMode': {'mode': mode, 'scope': scope}, **runtime}})


def _line(prompt):
    return next(line for line in prompt.splitlines() if 'LEARNING MODE:' in line)


# ---- Quiz Mode: unchanged behaviour inside Learning Mode ----

def test_quiz_on_carries_the_rules_and_its_authority():
    line = _line(_prompt('quiz', {'source': 'lesson'}))
    assert 'LEARNING MODE: QUIZ MODE ON' in line
    assert QUIZ_MODE_RULES in line
    assert 'never overrides' in line
    assert 'an answer is judged and followed by the next question' in line
    assert '"none"' in line
    assert QUIZ_GRAPH_RULES not in line, 'a lesson quiz is the quiz it always was'


def test_off_says_an_earlier_quiz_lesson_or_mentoring_is_over():
    line = _line(_prompt('none'))
    assert 'LEARNING MODE: OFF' in line
    assert 'is over' in line and 'quiz' in line and 'lesson' in line and 'mentoring' in line
    assert 'never overrides' in line
    for rules in (QUIZ_MODE_RULES, TEACH_MODE_RULES, MENTOR_MODE_RULES):
        assert rules not in line


def test_state_wins_over_history_in_the_prompt():
    # The history isn't in the system prompt: only the state decides the line, whatever was said before.
    assert ' ON** — ' not in _line(_prompt('none'))


@pytest.mark.parametrize('runtime', [{}, {'learningMode': None}, {'learningMode': 'quiz'}])
def test_no_line_without_the_state(runtime):
    assert learning_mode_section(runtime) is None
    assert 'LEARNING MODE:' not in build_system_prompt({'currentScene': {}, 'runtime': runtime})


@pytest.mark.parametrize('mode', ['Quiz', 'yes', 1, None, 'teacher'])
def test_only_a_known_mode_is_on(mode):
    assert 'LEARNING MODE: OFF' in learning_mode_section({'learningMode': {'mode': mode}})


def test_line_sits_before_user_viewing():
    prompt = _prompt('quiz', activeTab='chat')
    assert prompt.index('LEARNING MODE: QUIZ MODE ON') < prompt.index('USER VIEWING')


# ---- each mode: its own rules, one shared lifecycle ----

@pytest.mark.parametrize('mode,name,rules', [('teach', 'TEACH MODE', TEACH_MODE_RULES),
                                             ('mentor', 'MENTOR MODE', MENTOR_MODE_RULES),
                                             ('quiz', 'QUIZ MODE', QUIZ_MODE_RULES)])
def test_each_mode_has_its_rules_and_the_shared_lifecycle(mode, name, rules):
    line = _line(_prompt(mode, {'source': 'lesson'}))
    assert f'LEARNING MODE: {name} ON' in line
    assert rules in line
    assert LEARNING_MODE_LIFECYCLE in line
    others = {TEACH_MODE_RULES, MENTOR_MODE_RULES, QUIZ_MODE_RULES} - {rules}
    assert not any(o in line for o in others), 'only the active mode\'s rules'


def test_teach_does_not_quiz_and_mentor_is_not_a_quiz():
    assert 'Do NOT quiz' in TEACH_MODE_RULES and "Don't ask whether to go on" in TEACH_MODE_RULES
    assert 'set_learning_mode' in TEACH_MODE_RULES   # closes the lesson itself when it is covered
    assert 'This is not a quiz' in MENTOR_MODE_RULES


def test_an_interruption_does_not_end_a_mode():
    assert 'does not end it' in LEARNING_MODE_LIFECYCLE


# ---- scope: separate from the mode, kept as it started ----

def test_graph_quiz_draws_its_questions_from_the_graph():
    line = _line(_prompt('quiz', {'source': 'graph_route', 'graph': {'route': {
        'concepts': ['Livelock', 'Backoff'], 'hops': ['Backoff solves Livelock']}}}))
    assert QUIZ_MODE_RULES in line and QUIZ_GRAPH_RULES in line
    assert 'route Livelock → Backoff' in line and 'hops: Backoff solves Livelock' in line


def test_scope_text_names_the_source_topic_place_and_graph():
    text = learning_scope_text({'source': 'graph_view', 'topic': 'Synchronization', 'lesson': {
        'title': 'Threads', 'scene': 9, 'sceneTitle': 'Livelock'}, 'graph': {'concepts': ['Mutex', 'Deadlock']}})
    assert text.startswith('the Knowledge Graph view — Synchronization')
    assert 'started in Threads, scene 9 "Livelock"' in text
    assert 'concepts Mutex, Deadlock' in text
    assert learning_scope_text({'source': 'graph_concept', 'graph': {'concept': 'Mutex'}}).endswith('concept Mutex')
    assert learning_scope_text({}) == 'this lesson'


def test_scope_lists_are_capped():
    many = [f'c{i}' for i in range(100)]
    text = learning_scope_text({'source': 'graph_view', 'graph': {'concepts': many}})
    assert 'c39' in text and 'c40' not in text


# ---- the tool ----

def test_tool_is_offered_and_the_quiz_only_tool_is_gone():
    names = {d.name for d in ALL_TOOL_DECLS}
    assert 'set_learning_mode' in names and 'show_concept' in names
    assert 'set_quiz_mode' not in names


@pytest.mark.parametrize('given,mode', [('teach', 'teach'), (' Mentor ', 'mentor'), ('QUIZ', 'quiz'), ('none', 'none'),
                                        ('', 'none'), (None, 'none'), ('lecture', 'none')])
def test_tool_result_normalizes_the_mode(given, mode):
    args = {'mode': given}
    result = learning_mode_tool_result(args)
    assert args['mode'] == mode
    assert result['status'] == 'success' and result['mode'] == mode


def test_tool_result_carries_the_rules_of_the_mode_started():
    assert QUIZ_MODE_RULES in learning_mode_tool_result({'mode': 'quiz'})['message']
    assert 'Ask the first question now' in learning_mode_tool_result({'mode': 'quiz'})['message']
    assert TEACH_MODE_RULES in learning_mode_tool_result({'mode': 'teach'})['message']
    assert MENTOR_MODE_RULES in learning_mode_tool_result({'mode': 'mentor'})['message']
    graph = learning_mode_tool_result({'mode': 'quiz', 'source': 'graph_concept'})
    assert QUIZ_GRAPH_RULES in graph['message'] and graph['source'] == 'graph_concept'


def test_tool_result_defaults_the_source_and_drops_it_for_none():
    args = {'mode': 'teach', 'source': 'nowhere'}
    assert learning_mode_tool_result(args)['source'] == 'lesson' and args['source'] == 'lesson'
    off = {'mode': 'none', 'source': 'graph_view', 'topic': 'x'}
    assert 'off' in learning_mode_tool_result(off)['message'] and 'source' not in off and 'topic' not in off


# ---- the state restated on the newest turn ----

def test_newest_turn_carries_the_state_as_a_second_part():
    from backend.server import _newest_turn_parts
    parts = _newest_turn_parts('go on', {'runtime': {'learningMode': {'mode': 'none'}}})
    assert [p.text for p in parts][0] == 'go on'
    assert len(parts) == 2 and 'Learning Mode is OFF' in parts[1].text and 'go on' in parts[1].text
    on = _newest_turn_parts('ok', {'runtime': {'learningMode': {'mode': 'quiz'}}})
    assert 'Quiz Mode is ON' in on[1].text and 'Keep quizzing' in on[1].text
    assert 'Keep teaching' in learning_state_note({'runtime': {'learningMode': {'mode': 'teach'}}})
    assert 'Keep mentoring' in learning_state_note({'runtime': {'learningMode': {'mode': 'mentor'}}})


@pytest.mark.parametrize('context', [{}, {'runtime': {}}, {'runtime': {'learningMode': 'quiz'}}, None])
def test_newest_turn_is_only_the_message_without_the_state(context):
    from backend.server import _newest_turn_parts
    assert [p.text for p in _newest_turn_parts('hi', context)] == ['hi']


def test_off_note_still_lets_the_learner_start_a_mode():
    note = learning_state_note({'runtime': {'learningMode': {'mode': 'none'}}})
    assert 'even after "go on"' in note and 'Only if this message asks to be taught, mentored or quizzed now' in note


def test_mentor_starts_with_substance():
    assert 'Start now with substance' in learning_mode_tool_result({'mode': 'mentor'})['message']
