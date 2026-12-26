"""Inputs -> a question set up, or an answer judged. The one place an LM is called.

Requires DSPy to be configured first (``init_experts()`` / ``configure_dspy()``).
"""
from __future__ import annotations

import logging
from functools import cache

import dspy
from pydantic import BaseModel, Field, SerializeAsAny

from backend.experts.alternatives import with_solutions
from backend.experts.llm_config import make_adapter, retry_on_parse_error, scoped_lm
from backend.experts.modules.code_assist.intent import _clean, clean_steps
from backend.experts.modules.code_assist.signature import AssistStep
from backend.experts.participants import PAIRED, with_participants
from backend.util.model_errors import model_error_message

from .signature import QuizAskSig, QuizGradeSig

log = logging.getLogger(__name__)

KINDS = ("type", "answer")
VERDICTS = ("correct", "partly", "incorrect", "question")
MAX_SETUP, MAX_POINTS = 4, 4
#: The longest question or answer key returned: the grade request sends them back, and its model accepts this much.
MAX_TEXT = 6000

#: The learner waits for the question, and for its verdict: answer quickly.
_LM = scoped_lm(reasoning_effort="low")

CALL_FAILED = "I couldn't come up with a question this time. Try again."
GRADE_FAILED = "I couldn't judge that answer this time. Try again."


class QuizQuestion(BaseModel):
    plan: str = ""
    #: Serialized as what they are: with participants, each is a spoken step (it names its speaker).
    steps: list[SerializeAsAny[AssistStep]] = Field(default_factory=list)
    question: str = ""
    kind: str = "answer"
    answer_key: str = ""
    error: str = ""


class QuizVerdict(BaseModel):
    verdict: str = "incorrect"
    #: Serialized as what they are: with participants, each is a spoken step (it names its speaker).
    steps: list[SerializeAsAny[AssistStep]] = Field(default_factory=list)
    feedback: str = ""
    error: str = ""


class _Predict(dspy.Module):
    def __init__(self, sig):
        super().__init__()
        self.predict = dspy.Predict(sig)

    def forward(self, **inputs):
        with _LM(), dspy.context(adapter=make_adapter(restore_first_header=True)):
            return self.predict(**inputs)


#: With participants: how the floor is shared in a quiz, on top of what every presentation with them is told.
QUIZ_FLOOR = """
Here the steps set the question up (or explain the verdict); a participant may chip in a step of its own there, by its
tendency and as the moment fits (a doubt about the code, another way to see it, a follow-up on the learner's answer),
typing nothing. `plan`, `question` and `feedback` are yours, and a participant never gives the answer away, nor
asks your question for you or in other words. """ + PAIRED
#: With participants: the most steps their lines add.
SHARED_EXTRA_STEPS = 3


#: Allow alternatives: what it means for a question, and for judging its answer.
ASK_SOLUTIONS = ("Ask about the solution they are writing, from what is in their code. While it is open, ask only what holds for every solution (the "
                 "problem, an input, what a line of theirs does), never something whose answer belongs to one.")
GRADE_SOLUTIONS = ("An answer that is right for the solution their code follows is right, even where `answer_key` has another one in mind.")


@cache
def _asker(shared: bool = False, solutions: bool = False) -> _Predict:
    sig = with_participants(QuizAskSig, AssistStep, QUIZ_FLOOR) if shared else QuizAskSig
    return _Predict(with_solutions(sig, context=ASK_SOLUTIONS) if solutions else sig)


@cache
def _grader(shared: bool = False, solutions: bool = False) -> _Predict:
    sig = with_participants(QuizGradeSig, AssistStep, QUIZ_FLOOR) if shared else QuizGradeSig
    return _Predict(with_solutions(sig, context=GRADE_SOLUTIONS) if solutions else sig)


def ask_question(editor_text: str = "", speakers: set[str] | None = None, **inputs) -> QuizQuestion:
    """A question and the moves that set it up; one more ask if the answer was malformed. ``speakers``: the invited
    participants' ids, when ``inputs`` brief them (``participants``): each step names who says it."""
    shared = bool(speakers) and bool(inputs.get("participants"))
    try:
        out = retry_on_parse_error(lambda: _asker(shared, *((True,) if "alternatives" in inputs else ()))(**inputs), label="code_quiz")
    except Exception as e:
        log.exception("code_quiz: the model call failed")
        return QuizQuestion(error=model_error_message(e) or f"{CALL_FAILED} ({type(e).__name__})")
    kind = _clean(out.kind).lower().strip('"')
    return QuizQuestion(plan=_clean(out.plan), steps=clean_steps(out.steps, drafts=False, editor=editor_text, speakers=speakers if shared else None)[:MAX_SETUP + (SHARED_EXTRA_STEPS if shared else 0)],
                        question=_clean(out.question)[:MAX_TEXT], kind=kind if kind in KINDS else "answer",
                        answer_key=_clean(out.answer_key)[:MAX_TEXT])


def grade_answer(editor_text: str = "", speakers: set[str] | None = None, **inputs) -> QuizVerdict:
    """The verdict on an answer, and what to point at (and comment or type) while explaining it. ``speakers``: as
    :func:`ask_question`."""
    shared = bool(speakers) and bool(inputs.get("participants"))
    try:
        out = retry_on_parse_error(lambda: _grader(shared, *((True,) if "alternatives" in inputs else ()))(**inputs), label="code_quiz")
    except Exception as e:
        log.exception("code_quiz: the grading call failed")
        return QuizVerdict(error=model_error_message(e) or f"{GRADE_FAILED} ({type(e).__name__})")
    verdict = _clean(out.verdict).lower().strip('"')
    verdict = verdict if verdict in VERDICTS else "partly"
    steps = clean_steps(out.steps, drafts=False, editor=editor_text, speakers=speakers if shared else None)[:MAX_POINTS + (SHARED_EXTRA_STEPS if shared else 0)]
    # A question back leaves the question open: its answer may point, but nothing is typed into their editor.
    if verdict == "question":
        steps = [s.model_copy(update={"code": ""}) for s in steps]
    return QuizVerdict(verdict=verdict, steps=steps, feedback=_clean(out.feedback))
