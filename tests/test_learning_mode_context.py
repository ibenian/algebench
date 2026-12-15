"""Learning Mode (Teach, Mentor, Quiz) is the app's state, sent in the context every turn: the prompt follows it, not
the chat history. Quiz Mode keeps its rules and lifecycle as before the generalization."""
import pytest
from backend.agent_tools import (quiz_answer_tool_result, ALL_TOOL_DECLS, LEARNING_MODE_LIFECYCLE, MENTOR_MODE_RULES, QUIZ_GRAPH_RULES,
                                 SHOW_WHERE_TAUGHT, graph_moved_from_scope, knowledge_graph_section, tour_text,
                                 QUIZ_MODE_RULES, TEACH_MODE_RULES, build_system_prompt, learning_mode_section,
                                 learning_mode_tool_result, learning_scope_text, learning_state_note)


def _prompt(mode, scope=None, **runtime):
    return build_system_prompt({'currentScene': {}, 'runtime': {'learningMode': {'mode': mode, 'scope': scope}, **runtime}})


def _line(prompt):
    """The Learning Mode section: its lines, from LEARNING MODE: to the next heading."""
    lines = prompt.splitlines()
    start = next(i for i, line in enumerate(lines) if 'LEARNING MODE:' in line)
    end = next((i for i in range(start + 1, len(lines)) if lines[i].startswith('#')), len(lines))
    return '\n'.join(lines[start:end])


def test_the_scope_comes_first_right_under_the_mode():
    section = _line(_prompt('teach', {'source': 'graph_concept', 'topic': 'BFS', 'graph': {'concept': 'BFS'}}))
    first, second = section.splitlines()[:2]
    assert first == '- **LEARNING MODE: TEACH MODE ON**'
    assert second.startswith('- **Learning Scope**') and 'concept BFS' in second
    assert section.index('Learning Scope') < section.index('TOUR GUIDE')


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


def test_its_own_section_right_after_the_presenter():
    prompt = _prompt('quiz', activeTab='chat', presenter=True)
    assert prompt.index('## PRESENTER MODE IS ON') < prompt.index('## QUIZ MODE IS ON — ') < prompt.index('## Instructions')
    assert prompt.index('## QUIZ MODE IS ON') < prompt.index('LEARNING MODE: QUIZ MODE ON') < prompt.index('## Instructions')
    plain = _prompt('teach', activeTab='chat')
    assert '## PRESENTER MODE IS ON' not in plain and plain.index('## TEACH MODE IS ON') < plain.index('## Instructions')
    assert '## MENTOR MODE IS ON — ' in _prompt('mentor') and '## LEARNING MODE IS OFF — ' in _prompt('none')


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


# ---- recording quiz answers ----

def test_quiz_answers_are_recorded_by_a_tool_the_quiz_rules_ask_for():
    assert 'record_quiz_answer' in {d.name for d in ALL_TOOL_DECLS}
    assert 'record_quiz_answer' in QUIZ_MODE_RULES
    assert 'record_quiz_answer' not in TEACH_MODE_RULES + MENTOR_MODE_RULES


def test_quiz_answer_result_normalizes_and_refuses_an_unknown_verdict():
    args = {'verdict': ' Partly ', 'concepts': ['Union-Find', '', 3, 'a', 'b', 'c']}
    assert quiz_answer_tool_result(args)['status'] == 'success'
    assert args == {'verdict': 'partly', 'concepts': ['Union-Find', 'a', 'b']}
    assert quiz_answer_tool_result({'verdict': 'maybe'})['status'] == 'error'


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


# ---- the view matches what is taught ----

@pytest.mark.parametrize('mode', ['teach', 'mentor'])
def test_teach_and_mentor_go_where_the_lesson_shows_a_concept(mode):
    line = _line(_prompt(mode, {'source': 'graph_route'}))
    assert SHOW_WHERE_TAUGHT in line
    assert 'navigate_to' in SHOW_WHERE_TAUGHT and "don't `present_walkthrough` it over the scene on screen" in SHOW_WHERE_TAUGHT


def test_lesson_quiz_rules_stay_as_they_were_and_graph_quiz_goes_there_too():
    assert SHOW_WHERE_TAUGHT not in _line(_prompt('quiz', {'source': 'lesson'}))
    assert 'never over a scene that doesn\'t show it' in QUIZ_GRAPH_RULES


def test_scope_and_graph_section_say_where_concepts_are_shown():
    scope = {'source': 'graph_route', 'graph': {'route': {'stops': ['Deadlock', 'Backoff'], 'concepts': ['Deadlock', 'Backoff'], 'hops': []},
                                                'shownAt': {'Deadlock': ['scene 8, step 1'], 'Backoff': ['scene 9, step 2']}}}
    assert 'shown in this lesson at (`navigate_to` scene, step): Deadlock → scene 8, step 1; Backoff → scene 9, step 2' in learning_scope_text(scope)
    section = knowledge_graph_section({'open': True, 'visibleConcepts': [{'label': 'Deadlock'}],
                                       'shownAt': {'Deadlock': ['scene 8, step 1', 'scene 8, step 2']}})
    assert 'Deadlock → scene 8, step 1 / scene 8, step 2' in section


# ---- the learner moving the Knowledge Graph out of the scope ----

LIVELOCK = {'source': 'graph_concept', 'graph': {'concept': 'Livelock'}}


def _kg(**kw):
    return {'knowledgeGraph': {'open': True, 'opened': True, **kw}}


def test_a_new_focus_outside_the_scope_is_a_move():
    assert graph_moved_from_scope(_kg(focus={'label': 'BFS'}), LIVELOCK) == 'BFS'
    assert graph_moved_from_scope(_kg(focus={'label': 'livelock'}), LIVELOCK) is None, 'inside: no move'
    assert graph_moved_from_scope(_kg(focus={'label': 'BFS'}, selected={'label': 'Livelock'}), LIVELOCK) is None, \
        'the selection wins over the focus'
    route_scope = {'source': 'graph_route', 'graph': {'route': {'stops': ['Deadlock', 'Backoff']}}}
    assert graph_moved_from_scope(_kg(route={'stops': ['BFS', 'Dijkstra']}), route_scope) == 'the route BFS → Dijkstra'
    assert graph_moved_from_scope(_kg(route={'stops': ['Deadlock', 'Backoff']}), route_scope) is None
    assert graph_moved_from_scope(_kg(route={'stops': ['BFS', 'Dijkstra']}, focus={'label': 'Livelock'}), LIVELOCK) is None, \
        'a concept scope taken with a route on: the route is no move'


def test_no_move_without_an_opened_graph_or_a_known_scope():
    assert graph_moved_from_scope({'knowledgeGraph': {'opened': False, 'focus': {'label': 'BFS'}}}, LIVELOCK) is None
    assert graph_moved_from_scope({}, LIVELOCK) is None
    assert graph_moved_from_scope(_kg(focus={'label': 'BFS'}), {'source': 'lesson'}) is None, 'nothing known to compare'


def test_a_lesson_scope_covers_the_concepts_the_lesson_shows():
    shown = {'Deadlock': ['scene 8, step 1'], 'Livelock': ['scene 9, step 1']}
    assert graph_moved_from_scope(_kg(focus={'label': 'Deadlock'}, shownAt=shown), {'source': 'lesson'}) is None
    assert graph_moved_from_scope(_kg(focus={'label': 'BFS'}, shownAt=shown), {'source': 'lesson'}) == 'BFS'


@pytest.mark.parametrize('mode', ['teach', 'mentor', 'quiz'])
def test_the_prompt_and_the_note_tell_the_tutor_to_follow(mode):
    runtime = {'learningMode': {'mode': mode, 'scope': LIVELOCK}, **_kg(focus={'label': 'BFS'})}
    line = _line(build_system_prompt({'currentScene': {}, 'runtime': runtime}))
    assert 'The learner has moved the Knowledge Graph' in line and 'now on BFS' in line
    assert f'with mode "{mode}"' in line
    note = learning_state_note({'runtime': runtime})
    assert 'moved the Knowledge Graph to BFS' in note and 'follow them' in note
    still = {'learningMode': {'mode': mode, 'scope': LIVELOCK}, **_kg(focus={'label': 'Livelock'})}
    assert 'moved' not in learning_state_note({'runtime': still})


# ---- Teach Mode: a guided tour the app keeps ----

def test_the_tour_line_ticks_covered_stops_and_names_the_next():
    text = tour_text({'tour': {'stops': ['Race Condition', 'Mutex', 'Deadlock'], 'at': 1}})
    assert '1. Race Condition ✓ 2. Mutex ← NEXT 3. Deadlock' in text
    assert 'next stop: Mutex (2 of 3); covered: Race Condition' in text
    assert 'every stop is covered' in tour_text({'tour': {'stops': ['A', 'B'], 'at': 2}})
    assert tour_text({}) == ''


def test_the_tour_is_in_the_teach_line():
    line = _line(_prompt('teach', {'source': 'graph_view', 'tour': {'stops': ['Mutex', 'Deadlock'], 'at': 0}}))
    assert 'TOUR GUIDE' in line and 'next stop: Mutex (1 of 2)' in line


def test_teach_tool_takes_a_plan_and_starts_at_its_first_stop():
    args = {'mode': 'teach', 'source': 'graph_view', 'plan': ['Mutex', ' ', 'Deadlock', 7]}
    out = learning_mode_tool_result(args)
    assert args['plan'] == ['Mutex', 'Deadlock']
    assert 'The tour: Mutex → Deadlock' in out['message'] and 'the first stop, Mutex' in out['message']
    assert 'You gave no plan' in learning_mode_tool_result({'mode': 'teach'})['message']
    quiz = {'mode': 'quiz', 'plan': ['x']}
    learning_mode_tool_result(quiz)
    assert 'plan' not in quiz, 'only Teach Mode has a tour'
    decl = next(d for d in ALL_TOOL_DECLS if d.name == 'set_learning_mode')
    assert 'plan' in decl.parameters.properties


def test_the_tutors_own_graph_moves_and_tour_stops_are_no_move():
    scope = {'source': 'graph_concept', 'graph': {'concept': 'Livelock'},
             'tour': {'stops': ['Livelock', 'Deadlock', 'Backoff'], 'at': 2}, 'shown': ['Lock Ordering']}
    assert graph_moved_from_scope(_kg(focus={'label': 'Deadlock'}), scope) is None, 'a tour stop'
    assert graph_moved_from_scope(_kg(focus={'label': 'Lock Ordering'}), scope) is None, 'shown by the tutor'
    assert graph_moved_from_scope(_kg(focus={'label': 'BFS'}), scope) == 'BFS', 'the learner moving it still counts'
    lesson = {'source': 'lesson', 'tour': {'stops': ['Mutex'], 'at': 0}}
    assert graph_moved_from_scope(_kg(focus={'label': 'Mutex'}, shownAt={'Deadlock': ['scene 8, step 1']}), lesson) is None


def test_teach_prompts_lead_with_continuing_the_tour_in_the_tutors_words():
    assert 'FIRST a prompt to continue the tour that names its next stop' in TEACH_MODE_RULES
    assert 'never a set phrase' in TEACH_MODE_RULES


def test_other_lessons_places_reach_the_scope_and_the_graph_section():
    from backend.agent_tools import knowledge_graph_section, learning_scope_text, SHOW_WHERE_TAUGHT
    where = {'BFS': ['"Graph search" (lesson draft/graphs), scene 2, step 1']}
    assert 'shown only in other lessons at (`open_lesson` lesson, scene, step): BFS → "Graph search" (lesson draft/graphs), scene 2, step 1' \
        in learning_scope_text({'source': 'graph_concept', 'graph': {'concept': 'BFS', 'shownElsewhere': where}})
    assert 'Shown only in other lessons (`open_lesson`' in knowledge_graph_section(
        {'opened': True, 'context': 'global', 'visibleConcepts': [], 'shownElsewhere': where})
    assert '`open_lesson`' in SHOW_WHERE_TAUGHT


def test_open_lesson_is_a_tool():
    from backend.agent_tools import ALL_TOOL_DECLS
    assert 'open_lesson' in [d.name for d in ALL_TOOL_DECLS]


def test_the_next_stop_says_where_to_go():
    from backend.agent_tools import place_of
    kg = {'shownAt': {'Deadlock': ['scene 8, step 1']},
          'shownElsewhere': {'BFS': ['"Graph algorithms" (lesson draft/graph-algorithms), scene 4, step 0']}}
    assert place_of('deadlock', kg) == '`navigate_to` scene 8, step 1'
    assert place_of('BFS', kg) == '`open_lesson` "Graph algorithms" (lesson draft/graph-algorithms), scene 4, step 0'
    assert place_of('Mutex', kg) == ''
    text = tour_text({'tour': {'stops': ['Deadlock', 'BFS', 'Mutex'], 'at': 1}}, kg)
    assert 'next stop: BFS (2 of 3), go where it is shown first: `open_lesson` "Graph algorithms"' in text
    assert 'next stop: Mutex (1 of 1); covered' in tour_text({'tour': {'stops': ['Mutex'], 'at': 0}}, kg), 'none known: none said'
    result = learning_mode_tool_result({'mode': 'teach', 'source': 'graph_concept', 'plan': ['BFS', 'Deadlock']}, kg)
    assert '`open_lesson` "Graph algorithms"' in str(result)
