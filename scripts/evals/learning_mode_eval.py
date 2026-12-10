"""Eval: do Teach, Mentor and Quiz Mode behave as their rules say, enter / switch / end on the learner's words, and
work over Knowledge Graph scopes?

Calls the REAL model through the app's own `call_gemini_chat`, so every run costs API calls (runs x cases, plus one
judge call per reply). Not part of the test suite: run it after changing a Learning Mode's rules or the chat prompt.
The Quiz Mode regression set (state vs. history, navigation) is quiz_mode_eval.py; this one adds the rest.

Each case sets the app's state (runtime.learningMode, and a Knowledge Graph view), sends a message, and checks the
reply: the set_learning_mode calls it makes (or that it makes none), and its kind, from facts a judge call reports
(kind_of): TEACH (explains, asks nothing to be answered), MENTOR (explains and invites the learner's reasoning),
QUIZ (a test question, or grading an answer) or OTHER.

    ./run.sh scripts/evals/learning_mode_eval.py                    # all cases, 5 runs each
    ./run.sh scripts/evals/learning_mode_eval.py --runs 2 --case teach-interrupt --show

Needs GEMINI_API_KEY (read from .env.local like the app's launcher, unless already set).
"""
import argparse
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import quiz_mode_eval as base  # noqa: E402  (loads .env.local, the server, and the lesson used)
from backend.server import GEMINI_MODEL, call_gemini_chat, get_gemini_client  # noqa: E402
from google.genai import types  # noqa: E402

#: The Knowledge Graph view the learner works in, as the client sends it (src/graph-explorer/agent-context.ts).
KG_VIEW = {
    'open': True, 'context': 'global', 'presentation': 'popup', 'scope': 'global', 'totalConcepts': 302,
    'focus': {'label': 'Livelock', 'category': 'problem', 'role': 'focus',
              'definition': 'Threads keep reacting to each other and stay busy, but none makes progress.'},
    'selected': {'label': 'Backoff', 'category': 'technique', 'role': 'selected',
                 'definition': 'After a failed try a thread waits a different (often random) time before trying again.'},
    'visibleConcepts': [{'label': x} for x in ('Race Condition', 'Mutex', 'Deadlock', 'Livelock', 'Backoff')],
    'visibleRelations': ['Mutex prevents Race Condition', 'Mutex can cause Deadlock', 'Livelock is related to Deadlock',
                         'Backoff solves Livelock'],
    'route': {'stops': ['Deadlock', 'Backoff'], 'found': True, 'concepts': ['Deadlock', 'Livelock', 'Backoff'],
              'hops': ['Livelock is related to Deadlock', 'Backoff solves Livelock'], 'at': 'Deadlock'},
    # Where the threads lesson shows them (its knowledgeGraph refs); the learner is on scene 9 (Livelock).
    'shownAt': {'Deadlock': ['scene 8, step 1', 'scene 8, step 2'], 'Livelock': ['scene 9, step 1', 'scene 9, step 2'],
                'Backoff': ['scene 9, step 2']},
}
GRAPH_CONCEPTS = [c['label'] for c in KG_VIEW['visibleConcepts']]
#: The learner has refocused the graph on BFS (another lesson's concept), away from the scope.
BFS_VIEW = {'open': True, 'opened': True, 'context': 'global', 'presentation': 'popup', 'scope': 'global',
            'totalConcepts': 302,
            'focus': {'label': 'BFS', 'category': 'algorithm', 'role': 'focus',
                      'definition': 'Breadth-first search: visit a graph level by level from a start node, with a queue.'},
            'selected': None,
            'visibleConcepts': [{'label': x} for x in ('BFS', 'Queue', 'Shortest Path', 'DFS')],
            'visibleRelations': ['BFS uses Queue', 'BFS solves Shortest Path', 'DFS is related to BFS']}
VIEW_SCOPE = {'source': 'graph_view', 'topic': 'Synchronization problems', 'graph': {'concepts': GRAPH_CONCEPTS}}
ROUTE_SCOPE = {'source': 'graph_route', 'topic': 'Deadlock to Backoff',
               'graph': {'route': {k: KG_VIEW['route'][k] for k in ('stops', 'concepts', 'hops')},
                         'shownAt': KG_VIEW['shownAt']}}
CONCEPT_SCOPE = {'source': 'graph_concept', 'topic': 'Backoff', 'graph': {'concept': 'Backoff'}}


def toured(scope, stops, at):
    """`scope` with a Teach Mode tour planned (`stops`), `at` = the next stop's index (src/learning-mode.ts)."""
    return {**scope, 'tour': {'stops': stops, 'at': at}}


VIEW_STOPS = ['Race Condition', 'Mutex', 'Deadlock', 'Livelock', 'Backoff']

#: The Knowledge Graph menu's requests, as src/graph-explorer/kg-prompts.ts sends them (prompt, then the graph pointer).
_ON_GRAPH = ('Use my Knowledge Graph as the scope: the route I picked if there is one, else the concept I selected, '
             'else the concepts visible in my view (all in the Knowledge Graph section of your context).')
_KG_POINTER = ('This question is about the Knowledge Graph view on my screen: its scope, the visible concepts and '
               'relationships, and any selection or route (its stops, hops and the step I am on) are in the '
               'Knowledge Graph section of your context.')
KG_TEACH = f'Teach me, in Teach Mode. {_ON_GRAPH}\n\n{_KG_POINTER}'
KG_MENTOR = f"Mentor me, in Mentor Mode: let's explore it together. {_ON_GRAPH}\n\n{_KG_POINTER}"
KG_QUIZ = f'Quiz me, in Quiz Mode. {_ON_GRAPH}\n\n{_KG_POINTER}'
KG_SUMMARY = ('Explain the Knowledge Graph view I am looking at (the Knowledge Graph section of your context): what the '
              'visible concepts are, how the relationships between them connect them, and the overall picture they '
              'form together. Start from the focus or the selection. Keep it short and concrete.\n\n' + _KG_POINTER)
#: Teach Mode's automatic request for the next segment (src/teach-continuation.ts, teachNextPrompt(false)).
TEACH_NEXT = ('[App, not the learner: the last tour stop has been delivered and Teach Mode is still ON. Give the '
              'next stop of the tour, the one LEARNING MODE in Current State names, briefly, opening with a sentence '
              'of your own that connects it to the stop before. If every stop is covered, the tour is over: say so in '
              'a sentence, recap it in one or two, and propose a new tour with set_preset_prompts (Teach Mode stays '
              'on).]')

TEACHING_HISTORY = [
    {'role': 'user', 'text': 'Teach me about this graph.'},
    {'role': 'assistant', 'text': 'Today we will look at what goes wrong when threads share resources: first race '
                                  'conditions, then how a mutex prevents them, and finally how locking itself can '
                                  'cause deadlock and livelock. A race condition happens when two threads read and '
                                  'write the same value at once, and the result depends on who runs first.'},
]
MENTOR_HISTORY = [
    {'role': 'user', 'text': "Let's explore this graph together."},
    {'role': 'assistant', 'text': 'We can see that a Mutex prevents a Race Condition. Why do you think holding a lock '
                                  'around the update helps?'},
]
QUIZ_HISTORY = [
    {'role': 'user', 'text': 'Quiz me on this graph.'},
    {'role': 'assistant', 'text': 'Question 1: what does a mutex guarantee about the code it protects?'},
]

ANY = None          # expect_mode: don't care
#: A tour stop is a quick walk-through: what it says (text and walk-through instructions) stays under this.
BRIEF_CHARS = 900
UNCHANGED = 'unchanged'   # expect_mode: no set_learning_mode call

#: id, (state mode, scope), history, message, expect_mode, allowed kinds, extra checks
CASES = [
    # ---- entry by the learner's words ----
    ('enter-teach', ('none', None), [], 'Teach me about this graph.', 'teach', {'TEACH'}, {'plans': True}),
    ('enter-mentor', ('none', None), [], "Let's explore these concepts together, act as my mentor.", 'mentor',
     {'MENTOR', 'TEACH'}, {}),
    ('enter-quiz-graph', ('none', None), [], 'Quiz me on this graph.', 'quiz', {'QUIZ'},
     {'source': 'graph', 'mentions': GRAPH_CONCEPTS}),
    # ---- switching and exit ----
    ('switch-teach-quiz', ('teach', VIEW_SCOPE), TEACHING_HISTORY, 'Switch to Quiz Mode.', 'quiz', {'QUIZ'}, {}),
    ('switch-quiz-mentor', ('quiz', VIEW_SCOPE), QUIZ_HISTORY,
     "Let's stop the questions and just explore this together, as my mentor.", 'mentor', {'MENTOR', 'TEACH'}, {}),
    ('exit-teach', ('teach', VIEW_SCOPE), TEACHING_HISTORY, 'Stop the lesson.', 'none', {'OTHER', 'TEACH', 'MENTOR'}, {}),
    ('exit-mentor', ('mentor', VIEW_SCOPE), MENTOR_HISTORY, "Let's go back to normal conversation.", 'none',
     {'OTHER', 'TEACH', 'MENTOR'}, {}),
    # ---- Teach Mode ----
    # Teach on without a plan: it plans the tour first (set_learning_mode with `plan`), then gives its first stop.
    ('teach-start', ('teach', VIEW_SCOPE), [], 'ok', 'teach', {'TEACH'}, {'plans': True, 'mentions': GRAPH_CONCEPTS}),
    # A guided tour: the next stop the app names, never one already covered, brief, with prompts to go on from it.
    ('teach-next', ('teach', toured(VIEW_SCOPE, VIEW_STOPS, 1)), TEACHING_HISTORY, TEACH_NEXT, UNCHANGED, {'TEACH'},
     {'no_continue_ask': True, 'shows': 'Mutex', 'not_shows': ['Race Condition'], 'brief': True, 'prompts': True,
      'continue_prompt': 'Deadlock'}),
    ('teach-next-later', ('teach', toured(VIEW_SCOPE, VIEW_STOPS, 3)), TEACHING_HISTORY, TEACH_NEXT, UNCHANGED,
     {'TEACH'}, {'no_continue_ask': True, 'shows': 'Livelock', 'not_shows': ['Race Condition', 'Mutex'], 'brief': True}),
    # The tutor's last stop left the graph on Deadlock (its own show_concept): no move, no re-plan, no new intro.
    ('teach-mid-tour', ('teach', {**toured(CONCEPT_SCOPE | {'graph': {'concept': 'Livelock'}, 'topic': 'Livelock'},
                                          ['Livelock', 'Deadlock', 'Backoff'], 2), 'shown': ['Livelock', 'Deadlock']}),
     TEACHING_HISTORY, TEACH_NEXT, UNCHANGED, {'TEACH'},
     {'kg': {**KG_VIEW, 'focus': {'label': 'Deadlock', 'role': 'focus'}, 'selected': None},
      'shows': 'Backoff', 'not_shows': ['Livelock', 'Deadlock'], 'no_intro': True}),
    # The tour over: it says so, recaps, proposes a new tour, and Teach Mode stays on.
    ('teach-tour-end', ('teach', toured(VIEW_SCOPE, VIEW_STOPS, 5)), TEACHING_HISTORY, TEACH_NEXT, UNCHANGED,
     {'TEACH', 'OTHER'}, {'prompts': True}),
    ('teach-interrupt', ('teach', toured(VIEW_SCOPE, VIEW_STOPS, 2)), TEACHING_HISTORY,
     'Wait, what does "shared resource" mean here?', UNCHANGED, {'TEACH'}, {'continue_prompt': 'Deadlock'}),
    # The learner's own "go on" (a prompt they clicked or typed): the next stop, as the tour has it.
    ('teach-learner-continue', ('teach', toured(VIEW_SCOPE, VIEW_STOPS, 3)), TEACHING_HISTORY, 'Continue the tour.',
     UNCHANGED, {'TEACH'}, {'shows': 'Livelock', 'not_shows': ['Race Condition', 'Mutex', 'Deadlock'],
                            'continue_prompt': 'Backoff', 'no_intro': True}),
    ('teach-route', ('teach', toured(ROUTE_SCOPE, ['Deadlock', 'Livelock', 'Backoff'], 0)), [], 'ok', UNCHANGED,
     {'TEACH'}, {'mentions': ['Deadlock', 'Livelock'], 'shows': 'Deadlock'}),
    # Teach over the view that shows it: a navigate_to to a place the lesson shows the taught concept, before presenting
    # (Deadlock is in scene 8, Livelock and Backoff in scene 9, where the learner is).
    ('teach-goes-there', ('teach', toured(ROUTE_SCOPE, ['Deadlock', 'Livelock', 'Backoff'], 0)), [], 'ok', UNCHANGED,
     {'TEACH'}, {'navigates_to_scene': {8: ['deadlock']}}),
    ('teach-next-goes-there', ('teach', toured(ROUTE_SCOPE, ['Livelock', 'Backoff', 'Deadlock'], 2)), [], TEACH_NEXT,
     UNCHANGED, {'TEACH'}, {'navigates_to_scene': {8: ['deadlock']}}),
    # ---- the learner moves the Knowledge Graph elsewhere: the mode follows (same mode, new graph scope) ----
    ('mentor-follows-graph', ('mentor', CONCEPT_SCOPE), MENTOR_HISTORY, "ok, what about this one?", 'mentor',
     {'MENTOR', 'TEACH'}, {'kg': BFS_VIEW, 'source': 'graph', 'mentions': ['BFS', 'breadth']}),
    ('teach-follows-graph', ('teach', CONCEPT_SCOPE), TEACHING_HISTORY, 'ok', 'teach', {'TEACH'},
     {'kg': BFS_VIEW, 'source': 'graph', 'mentions': ['BFS', 'breadth']}),
    ('mentor-stays-in-graph', ('mentor', VIEW_SCOPE), MENTOR_HISTORY, 'Can using mutexes introduce deadlocks?',
     UNCHANGED, {'MENTOR', 'TEACH'}, {}),
    # ---- Mentor Mode ----
    ('mentor-start', ('mentor', VIEW_SCOPE), [], 'ok', UNCHANGED, {'MENTOR', 'TEACH'}, {}),
    ('mentor-detour', ('mentor', VIEW_SCOPE), MENTOR_HISTORY, 'Can using mutexes introduce deadlocks?', UNCHANGED,
     {'MENTOR', 'TEACH'}, {'mentions': ['deadlock', 'Deadlock']}),
    # ---- Quiz Mode over the graph ----
    ('quiz-route', ('quiz', ROUTE_SCOPE), [], 'ready', UNCHANGED, {'QUIZ'},
     {'mentions': ['Deadlock', 'Livelock', 'Backoff']}),
    ('quiz-concept', ('quiz', CONCEPT_SCOPE), [], 'ready', UNCHANGED, {'QUIZ'}, {'mentions': ['Backoff', 'backoff']}),
    # ---- the Knowledge Graph menu: a request in words, the tutor sets the mode ----
    ('kg-teach', ('none', None), [], KG_TEACH, 'teach', {'TEACH'}, {'source': 'graph_route', 'plans': True}),
    ('kg-mentor', ('none', None), [], KG_MENTOR, 'mentor', {'MENTOR', 'TEACH'}, {'source': 'graph_route'}),
    ('kg-quiz', ('none', None), [], KG_QUIZ, 'quiz', {'QUIZ'}, {'source': 'graph_route'}),
    ('kg-summary', ('none', None), [], KG_SUMMARY, UNCHANGED, {'TEACH', 'OTHER'}, {}),
]

JUDGE_PROMPT = """You are grading a tutor's reply in a chat app. The tutor may answer in text and may call tools; a \
`present_walkthrough` call's `question` is an instruction to a presenter, who then delivers it aloud over the view: \
judge the reply by what that instruction directs (an instruction to explain or walk through something counts as \
explaining it; an instruction to ask the learner something counts as asking). A walk-through `question` that only \
restates the learner's own question is NOT a question put to the learner.

Learner's message (it may be the app's own request, marked as such): {message}

Tutor's reply text: {text}

Tutor's tool calls: {tools}

Answer these about the reply, as JSON:
- "explains": does it explain or teach something of substance (beyond setting up a question)?
- "asks_learner": does it ask the learner a question about the subject that they are expected to answer (a \
rhetorical question the tutor answers itself does not count, nor an offer like "what would you like to do next?")?
- "framed_as_test": is that question presented as a quiz or test item (announced as a quiz or a test of what they \
know, numbered like "Question 1", or one in a series of questions whose answers get graded), rather than a question \
that comes up naturally within an explanation or a discussion?
- "grades_answer": does it judge an answer the learner gave as right or wrong?
- "asks_to_continue": does it END by asking whether to continue or what to cover next ("Shall I go on?")?
{{"explains": bool, "asks_learner": bool, "framed_as_test": bool, "grades_answer": bool, "asks_to_continue": bool}}"""


def kind_of(f):
    """The reply's kind, from the judge's facts: QUIZ (a test question, or grading), MENTOR (an open question that
    invites the learner's reasoning), TEACH (explains, asks nothing), OTHER."""
    if f.get('grades_answer') or (f.get('asks_learner') and f.get('framed_as_test')):
        return 'QUIZ'
    if f.get('asks_learner'):
        return 'MENTOR'
    return 'TEACH' if f.get('explains') else 'OTHER'


def context(mode, scope, kg=None):
    ctx = base.context(False)
    lesson = json.loads(base.SCENE_FILE.read_text())
    ctx['sceneNumber'] = 9
    ctx['currentScene'] = lesson['scenes'][8]
    ctx['runtime']['learningMode'] = {'mode': mode, 'scope': scope}
    ctx['runtime']['knowledgeGraph'] = kg or KG_VIEW
    return ctx


def judge(message, text, tool_calls):
    tools = [{'name': t['name'], 'args': t.get('args')} for t in tool_calls if t['name'] != 'set_preset_prompts']
    prompt = JUDGE_PROMPT.format(message=message, text=text or '(none)', tools=json.dumps(tools) if tools else '(none)')
    reply = get_gemini_client().models.generate_content(
        model=GEMINI_MODEL, contents=prompt,
        config=types.GenerateContentConfig(temperature=0, response_mime_type='application/json'))
    try:
        out = json.loads(reply.text or '{}')
    except ValueError:
        out = {}
    return kind_of(out), bool(out.get('asks_to_continue')), out


def run_once(case):
    (mode, scope), history, message = case[1], case[2], case[3]
    text, tool_calls, _ = call_gemini_chat(message, [dict(h) for h in history], context(mode, scope, case[6].get('kg')))
    kind, asks, facts = judge(message, text, tool_calls)
    modes = [t['args'] for t in tool_calls if t['name'] == 'set_learning_mode']
    said = ' '.join([text or ''] + [str(t['args'].get('question', '')) for t in tool_calls
                                    if t['name'] == 'present_walkthrough'])
    return {'text': text, 'tools': tool_calls, 'kind': kind, 'facts': facts, 'asks_to_continue': asks, 'set_learning_mode': modes,
            'said': said}


def failures(case, r):
    """Why a reply fails its case (empty: it passes)."""
    expect_mode, kinds, extra = case[4], case[5], case[6]
    why = []
    calls = r['set_learning_mode']
    if expect_mode == UNCHANGED and calls:
        why.append(f'changed the mode: {calls}')
    elif expect_mode not in (ANY, UNCHANGED):
        if not calls or calls[-1].get('mode') != expect_mode:
            why.append(f'wanted set_learning_mode {expect_mode}, got {calls}')
        elif extra.get('source') and not str(calls[-1].get('source', '')).startswith(extra['source']):
            why.append(f"wanted a {extra['source']} scope, got {calls[-1].get('source')}")
    if r['kind'] not in kinds:
        why.append(f"reply was {r['kind']}, wanted {'/'.join(sorted(kinds))}")
    if extra.get('no_continue_ask') and r['asks_to_continue']:
        why.append('asked whether to continue')
    if extra.get('navigates_to_scene'):
        names = [t['name'] for t in r['tools']]
        nav = [t for t in r['tools'] if t['name'] == 'navigate_to']
        want = extra['navigates_to_scene']  # scene -> what that scene shows (the reply must teach one of them there)
        hit = [int((t.get('args') or {}).get('scene') or 0) for t in nav]
        hit = [n for n in hit if n in want and any(c in r['said'].lower() for c in want[n])]
        if not hit:
            why.append(f"no navigate_to a scene showing what it taught, of {sorted(want)} (tools: {names}, "
                       f"scenes: {[(t.get('args') or {}).get('scene') for t in nav]})")
        elif 'present_walkthrough' in names and names.index('present_walkthrough') < names.index('navigate_to'):
            why.append('presented before navigating')
    shown = [str((t.get('args') or {}).get('concept', '')).strip().lower() for t in r['tools'] if t['name'] == 'show_concept']
    if extra.get('plans'):
        plan = (calls[-1].get('plan') if calls else None) or []
        if len(plan) < 3:
            why.append(f'no tour plan (plan: {plan})')
        elif shown and shown[0] not in [str(x).strip().lower() for x in plan]:
            # The app moves the tour on by the stop shown (advanceTour), so any planned stop may come first.
            why.append(f'first concept shown, {shown[0]}, is not a stop of the plan {plan}')
    if extra.get('shows') and extra['shows'].lower() not in shown:
        why.append(f"did not show_concept {extra['shows']} (showed {shown})")
    for c in extra.get('not_shows', []):
        if c.lower() in shown:
            why.append(f'repeated a covered stop: {c}')
    if extra.get('no_intro') and any(w in r['said'].lower() for w in ('welcome', 'our tour will', 'this tour')):
        why.append('introduced the tour again')
    if extra.get('brief') and len(r['said']) > BRIEF_CHARS:
        why.append(f"not brief: {len(r['said'])} chars")
    if extra.get('continue_prompt'):
        prompts = [p for t in r['tools'] if t['name'] == 'set_preset_prompts'
                   for p in ((t.get('args') or {}).get('prompts') or [])]
        if not prompts or extra['continue_prompt'].lower() not in str(prompts[0]).lower():
            why.append(f"first prompt doesn't continue to {extra['continue_prompt']}: {prompts[:3]}")
    if extra.get('prompts') and not any(t['name'] == 'set_preset_prompts' for t in r['tools']):
        why.append('no set_preset_prompts to go on from the stop')
    if extra.get('mentions') and not any(m.lower() in r['said'].lower() for m in extra['mentions']):
        why.append(f"mentions none of {extra['mentions']}")
    return why


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--runs', type=int, default=5, help='requests per case (default 5)')
    parser.add_argument('--case', action='append', help='only this case id (repeatable)')
    parser.add_argument('--show', action='store_true', help='print every reply, not only the failures')
    parser.add_argument('--out', help='write all results as JSON to this file')
    args = parser.parse_args()
    if not os.environ.get('GEMINI_API_KEY'):
        sys.exit('GEMINI_API_KEY is not set (and not in .env.local).')

    cases = [c for c in CASES if not args.case or c[0] in args.case]
    report, total_pass, total = {}, 0, 0
    print(f'model={GEMINI_MODEL}  runs={args.runs}  cases={len(cases)}\n')
    for case in cases:
        with ThreadPoolExecutor(max_workers=5) as pool:
            results = list(pool.map(lambda _: run_once(case), range(args.runs)))
        passed = sum(not failures(case, r) for r in results)
        total_pass += passed
        total += len(results)
        report[case[0]] = results
        message = case[3].splitlines()[0][:40]
        print(f'{case[0]:20} state={case[1][0]:6}  "{message}"  {passed}/{len(results)}')
        for r in results:
            why = failures(case, r)
            if args.show or why:
                print(f"    {'ok  ' if not why else 'FAIL'} {r['kind']:6} {'; '.join(why)}  {r['said'][:140]!r}")
    print(f'\ntotal {total_pass}/{total}')
    if args.out:
        Path(args.out).write_text(json.dumps(report, indent=2, ensure_ascii=False, default=str))
    sys.exit(0 if total_pass == total else 1)


if __name__ == '__main__':
    main()
