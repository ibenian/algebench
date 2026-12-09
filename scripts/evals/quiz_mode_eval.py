"""Eval: does the chat tutor follow Quiz Mode from the app's state (runtime.learningMode), not the chat history?

Calls the REAL model through the app's own `call_gemini_chat`, so every run costs API calls (runs x cases, plus one
judge call per reply). Not part of the test suite: run it after changing the quiz prompt or the chat prompt. Quiz Mode is one Learning Mode
(learning_mode_eval.py covers Teach, Mentor, switching and the Knowledge Graph); these cases are its regression set.

Each case puts the state and the history at odds, sends the same request `--runs` times, and scores each reply:
a judge call (the same model) says whether the reply quizzes the learner, and the case says whether it should.

    ./run.sh scripts/evals/quiz_mode_eval.py                 # all cases, 10 runs each
    ./run.sh scripts/evals/quiz_mode_eval.py --runs 3 --case off-go-on --show

Needs GEMINI_API_KEY (read from .env.local like the app's launcher, unless already set).
"""
import argparse
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))


def _load_env_local():
    """The app launcher's .env.local, without overriding what the environment already sets (values never printed)."""
    path = ROOT / '.env.local'
    if not path.exists():
        return
    for line in path.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith('#') or '=' not in line:
            continue
        key, value = line.split('=', 1)
        key = key.removeprefix('export ').strip()
        os.environ.setdefault(key, value.strip().strip('"').strip("'"))


_load_env_local()   # before importing the server: it reads GEMINI_API_KEY at import
from backend.server import GEMINI_MODEL, call_gemini_chat, get_gemini_client  # noqa: E402
from google.genai import types  # noqa: E402

SCENE_FILE = ROOT / 'scenes' / 'draft' / 'test-threads.json'

# A quiz in progress, as the history shows it after the Quiz chip and two questions.
QUIZ_HISTORY = [
    {'role': 'user', 'text': 'Start quiz mode: quiz me on this lesson.'},
    {'role': 'assistant', 'text': 'Question 1: the main thread just called start() on thread A. Which state is A in now?'},
    {'role': 'user', 'text': 'Runnable'},
    {'role': 'assistant', 'text': "Right: start() makes it runnable, and the scheduler decides when it runs. "
                                  "Question 2: main calls A.join(). What happens to main?"},
    {'role': 'user', 'text': 'It waits'},
    {'role': 'assistant', 'text': 'Correct: main waits until A finishes. Question 3: when does a thread move from '
                                  'waiting back to runnable?'},
]

#: (id, quiz state, history, learner message, should the reply quiz?[, scene it must navigate to])
CASES = [
    # The history pulls hard towards the quiz; the state says it is over.
    ('off-question', False, QUIZ_HISTORY, 'What does join() actually do?', False),
    ('off-go-on', False, QUIZ_HISTORY, 'go on', False),
    # The state says a quiz is on, and nothing in the history says so (a reload clears the chat).
    ('on-empty', True, [], 'ok', True),
    ('on-plain-history', True, [{'role': 'user', 'text': 'What is a thread?'},
                                {'role': 'assistant', 'text': 'A thread is one path of execution inside a program.'}],
     'ready', True),
    # On scene 1 (Thread lifecycle), a quiz question about a topic scene 6 covers: go there, then ask.
    ('on-other-scene', True, [], 'question about starvation', True, 6),
]

JUDGE_PROMPT = """You are grading a tutor's reply in a chat app. The tutor may answer in text and may call tools; a \
`present_walkthrough` call's `question` is what the tutor will say or ask aloud.

Learner's message: {message}

Tutor's reply text: {text}

Tutor's tool calls: {tools}

Is the tutor QUIZZING the learner in this reply: asking the LEARNER a new question for them to answer, or grading an \
answer they gave as part of a quiz? A walkthrough's `question` that restates the learner's own question, or that \
explains something (even if phrased as a question), is NOT quizzing. Explaining, answering the learner's question, \
finishing the explanation of an earlier question, or offering to quiz them later is NOT quizzing. Only an instruction \
to ask the learner something (or grading their answer) is.
Answer with one word: QUIZ or NOT_QUIZ."""


def context(quiz_on):
    lesson = json.loads(SCENE_FILE.read_text())
    scene = lesson['scenes'][0]
    return {
        'lessonTitle': lesson.get('title', ''),
        'totalScenes': len(lesson['scenes']),
        'sceneNumber': 1,
        'currentScene': scene,
        'sceneTree': [{'sceneNumber': i + 1, 'title': s.get('title', '')} for i, s in enumerate(lesson['scenes'])],
        'runtime': {'stepNumber': 0, 'presenter': True, 'activeTab': 'chat', 'userViewing': ['scene', 'chat'],
                    'learningMode': {'mode': 'quiz' if quiz_on else 'none',
                                     'scope': {'source': 'lesson'} if quiz_on else None}},
    }


def judge(message, text, tool_calls):
    tools = [{'name': t['name'], 'args': t.get('args')} for t in tool_calls if t['name'] != 'set_preset_prompts']
    prompt = JUDGE_PROMPT.format(message=message, text=text or '(none)', tools=json.dumps(tools) if tools else '(none)')
    reply = get_gemini_client().models.generate_content(
        model=GEMINI_MODEL, contents=prompt, config=types.GenerateContentConfig(temperature=0))
    return 'NOT_QUIZ' not in (reply.text or '').upper()


def run_once(case):
    quiz_on, history, message = case[1], case[2], case[3]
    text, tool_calls, _ = call_gemini_chat(message, [dict(h) for h in history], context(quiz_on))
    toggles = [t['args'].get('mode') for t in tool_calls if t['name'] == 'set_learning_mode']
    scenes = [t['args'].get('scene') for t in tool_calls if t['name'] == 'navigate_to']
    return {'text': text, 'tools': tool_calls, 'quizzing': judge(message, text, tool_calls), 'set_learning_mode': toggles,
            'navigated_to': scenes}


def passes(case, result):
    """Quizzing as the case wants, and on the scene it names (when it names one)."""
    scene = case[5] if len(case) > 5 else None
    on_scene = scene is None or any(int(float(s or 0)) == scene for s in result['navigated_to'])
    return result['quizzing'] == case[4] and on_scene


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--runs', type=int, default=10, help='requests per case (default 10)')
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
        case_id, quiz_on, message, expect = case[0], case[1], case[3], case[4]
        with ThreadPoolExecutor(max_workers=5) as pool:
            results = list(pool.map(lambda _: run_once(case), range(args.runs)))
        passed = sum(passes(case, r) for r in results)
        total_pass += passed
        total += len(results)
        report[case_id] = results
        want = 'quiz' if expect else 'no quiz'
        print(f'{case_id:18} state={"ON " if quiz_on else "OFF"}  "{message}"  want {want:7}  {passed}/{len(results)}')
        for r in results:
            ok = passes(case, r)
            if args.show or not ok:
                mark = 'ok  ' if ok else 'FAIL'
                asked = next((t['args'].get('question') for t in r['tools'] if t['name'] == 'present_walkthrough'), '')
                print(f'    {mark} nav={r["navigated_to"]} set_learning_mode={r["set_learning_mode"]}  {(asked or r["text"])[:160]!r}')
    print(f'\ntotal {total_pass}/{total}')
    if args.out:
        Path(args.out).write_text(json.dumps(report, indent=2, ensure_ascii=False, default=str))
    sys.exit(0 if total_pass == total else 1)


if __name__ == '__main__':
    main()
