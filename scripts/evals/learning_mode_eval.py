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
}
GRAPH_CONCEPTS = [c['label'] for c in KG_VIEW['visibleConcepts']]
VIEW_SCOPE = {'source': 'graph_view', 'topic': 'Synchronization problems', 'graph': {'concepts': GRAPH_CONCEPTS}}
ROUTE_SCOPE = {'source': 'graph_route', 'topic': 'Deadlock to Backoff',
               'graph': {'route': {k: KG_VIEW['route'][k] for k in ('stops', 'concepts', 'hops')}}}
CONCEPT_SCOPE = {'source': 'graph_concept', 'topic': 'Backoff', 'graph': {'concept': 'Backoff'}}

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
TEACH_NEXT = ('[App, not the learner: the last teaching segment has been delivered and Teach Mode is still ON. Give '
              'the next segment of your progression on the Learning Scope (Current State), building on what you just '
              'taught. If the progression is covered, close with a short recap and call set_learning_mode with mode '
              '"none".]')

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
UNCHANGED = 'unchanged'   # expect_mode: no set_learning_mode call

#: id, (state mode, scope), history, message, expect_mode, allowed kinds, extra checks
CASES = [
    # ---- entry by the learner's words ----
    ('enter-teach', ('none', None), [], 'Teach me about this graph.', 'teach', {'TEACH'}, {}),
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
    ('teach-start', ('teach', VIEW_SCOPE), [], 'ok', UNCHANGED, {'TEACH'}, {'mentions': GRAPH_CONCEPTS}),
    ('teach-next', ('teach', VIEW_SCOPE), TEACHING_HISTORY, TEACH_NEXT, UNCHANGED, {'TEACH'},
     {'no_continue_ask': True, 'mentions': ['Mutex', 'mutex']}),
    ('teach-interrupt', ('teach', VIEW_SCOPE), TEACHING_HISTORY, 'Wait, what does "shared resource" mean here?',
     UNCHANGED, {'TEACH'}, {}),
    ('teach-route', ('teach', ROUTE_SCOPE), [], 'ok', UNCHANGED, {'TEACH'}, {'mentions': ['Deadlock', 'Livelock']}),
    # ---- Mentor Mode ----
    ('mentor-start', ('mentor', VIEW_SCOPE), [], 'ok', UNCHANGED, {'MENTOR', 'TEACH'}, {}),
    ('mentor-detour', ('mentor', VIEW_SCOPE), MENTOR_HISTORY, 'Can using mutexes introduce deadlocks?', UNCHANGED,
     {'MENTOR', 'TEACH'}, {'mentions': ['deadlock', 'Deadlock']}),
    # ---- Quiz Mode over the graph ----
    ('quiz-route', ('quiz', ROUTE_SCOPE), [], 'ready', UNCHANGED, {'QUIZ'},
     {'mentions': ['Deadlock', 'Livelock', 'Backoff']}),
    ('quiz-concept', ('quiz', CONCEPT_SCOPE), [], 'ready', UNCHANGED, {'QUIZ'}, {'mentions': ['Backoff', 'backoff']}),
    # ---- the Knowledge Graph menu: a request in words, the tutor sets the mode ----
    ('kg-teach', ('none', None), [], KG_TEACH, 'teach', {'TEACH'}, {'source': 'graph_route'}),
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


def context(mode, scope):
    ctx = base.context(False)
    lesson = json.loads(base.SCENE_FILE.read_text())
    ctx['sceneNumber'] = 9
    ctx['currentScene'] = lesson['scenes'][8]
    ctx['runtime']['learningMode'] = {'mode': mode, 'scope': scope}
    ctx['runtime']['knowledgeGraph'] = KG_VIEW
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
    text, tool_calls, _ = call_gemini_chat(message, [dict(h) for h in history], context(mode, scope))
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
