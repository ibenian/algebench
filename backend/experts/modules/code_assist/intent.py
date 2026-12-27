"""Inputs -> the pair programmer's steps. The one place an LM is called.

Requires DSPy to be configured first (``init_experts()`` / ``configure_dspy()``).
"""
from __future__ import annotations

import difflib
import logging
import re
import textwrap
from functools import cache

import dspy
from dspy.utils.exceptions import AdapterParseError
from pydantic import BaseModel, Field, SerializeAsAny

from backend.experts.alternatives import with_solutions
from backend.experts.llm_config import make_adapter, retry_on_parse_error, scoped_lm
from backend.experts.microfeedback import Achievement, with_achievements
from backend.experts.participants import speaker as speaker_of, spoken, with_participants
from backend.util.model_errors import model_error_message

from .canvas import clean_marks
from .signature import AssistStep, CanvasStep, CodeAssistCanvasSig, CodeAssistSig
from .voice import CodeAssistVoiceCanvasSig, CodeAssistVoiceSig, VoiceStep

log = logging.getLogger(__name__)

_DSPY_MARKER = re.compile(r"\[\[\s*##.*?##\s*\]\]")
_FENCE = re.compile(r"^\s*```[\w+-]*\n(.*?)\n?```\s*$", re.S)
#: The numbering the model is shown its inputs in ("  3 | code", "+   3 | code"), copied back by mistake.
_NUMBERED = re.compile(r"^[+ ]?\s*\d+ \| ?")

MAX_STEPS = 14
#: How many steps each scope may take: "next" is one move (and a fix before it).
STEP_LIMIT = {"next": 2, "section": MAX_STEPS, "all": MAX_STEPS, "fix": MAX_STEPS, "ask": MAX_STEPS, "narrate": MAX_STEPS, "pair": 1,
              # A candidate's turn is one stage of the interview: a few moves, then the interviewer's turn.
              "candidate": 3,
              # Thinking it through: one stage of the reasoning, written into the editor, then a pause.
              "think": 4,
              # Finding a bug: one stage of the hunt (a look, a test traced by hand, the trace that pins it down).
              "debug": 8,
              # Bug hunt: one step plants the bug; a turn of the hunt points at code and talks.
              "plant": 1, "hunt": 4, "lines": 0,
              # The live voice shows them one at a time, and may ask for more after them.
              "voice": 14}

#: The learner waits with the keyboard handed over: answer quickly.
_LM = scoped_lm(reasoning_effort="low")

CALL_FAILED = "I couldn't take the keyboard this time. Try Help me again."


#: With participants: the most steps their lines add to a scope's limit.
SHARED_EXTRA_STEPS = 4

#: How the floor is shared at the keyboard, on top of what every presentation with participants is told.
SHARED_KEYBOARD = """
You do all the typing: a participant's step types nothing (its `code` empty, no `draft`); it may select or point at
code it asks about. `plan` and `closing` are yours. Keep to the scope's stages: a participant's line belongs to the
stage it is about."""


class CodeAssist(BaseModel):
    plan: str = ""
    #: Serialized as what they are: with participants, each is a spoken step (it names its speaker).
    steps: list[SerializeAsAny[CanvasStep]] = Field(default_factory=list)
    closing: str = ""
    #: The model's word that the learner's code is complete and correct.
    complete: bool = False
    #: The model's word that this pairing turn points at code to fix first: Finish does that fix before the line.
    needs_fix: bool = False
    #: The learner's words were their answer to what the assistant said: judged, nothing written.
    answered: bool = False
    #: The learner asked for a comparison with the reference: the editor's Compare does that, not these steps.
    compare: bool = False
    #: A request to the lesson's AI chat to show the idea on the scene or its scratchpad, instead of steps here.
    show: str = ""
    #: Pairing: conceptual achievements in the learner's code, to celebrate on it (checked by the handler).
    achievements: list[Achievement] = Field(default_factory=list)
    #: Set when the CALL failed, so a crash isn't played as help.
    error: str = ""


class Assistant(dspy.Module):
    def __init__(self, signature=CodeAssistSig):
        super().__init__()
        self.predict = dspy.Predict(signature)

    def forward(self, **inputs):
        with _LM(), dspy.context(adapter=make_adapter(line_oriented=True)):
            return self.predict(**inputs)


#: Pairing's own context for microfeedback, after the rules every expert that celebrates shares.
PAIR_ACHIEVEMENTS = ("While pairing, \"what they just wrote\" is the line they just finished (the one before `cursor`) "
                     "and any other line they changed since `recent_turns`; your own steps are not theirs to be "
                     "celebrated for. Celebrate it whatever your step says next, but never a line your step points at "
                     "as wrong.")


@cache
def _assistant(canvas: bool = False, shared: bool = False, celebrate: bool = False, solutions: bool = False) -> Assistant:
    """The assistant's signature: with the code canvas, with invited participants, (pairing) with microfeedback, and
    (Allow alternatives) with the other accepted solutions."""
    sig, step = (CodeAssistCanvasSig, CanvasStep) if canvas else (CodeAssistSig, AssistStep)
    sig = with_participants(sig, step, SHARED_KEYBOARD) if shared else sig
    sig = with_achievements(sig, PAIR_ACHIEVEMENTS) if celebrate else sig
    return Assistant(with_solutions(sig) if solutions else sig)


@cache
def _voice_assistant(canvas: bool = False, solutions: bool = False) -> Assistant:
    """The assistant preparing steps for the live voice (scope "voice")."""
    sig = CodeAssistVoiceCanvasSig if canvas else CodeAssistVoiceSig
    return Assistant(with_solutions(sig) if solutions else sig)


def _ask(scope: str, canvas: bool, shared: bool, celebrate: bool, inputs: dict):
    """One turn from the model, re-asked on a response that can't be read. Microfeedback is a bonus, never worth the
    turn: when the answer still can't be read with achievements, it is asked once more without them."""
    solutions = (True,) if "alternatives" in inputs else ()
    if scope == "voice":
        return retry_on_parse_error(lambda: _voice_assistant(canvas, *solutions)(scope=scope, **inputs), label="code_assist")
    try:
        return retry_on_parse_error(lambda: _assistant(canvas, shared, celebrate, *solutions)(scope=scope, **inputs), label="code_assist")
    except AdapterParseError:
        if not celebrate:
            raise
        log.warning("code_assist: unreadable with achievements; asking again without them")
        plain = {k: v for k, v in inputs.items() if k not in ("achieved", "visual")}
        return retry_on_parse_error(lambda: _assistant(canvas, shared, False, *solutions)(scope=scope, **plain), label="code_assist")


def _clean(text) -> str:
    return _DSPY_MARKER.sub("", str(text or "")).strip()


def _request(text) -> str:
    """A request to another AI, empty when the model wrote a null for "no request" ("None", "null")."""
    text = _clean(text)
    return "" if text.casefold() in {"none", "null", "n/a"} else text


def clean_code(code: str) -> str:
    """A step's editor text: no fences, no line numbers copied from the inputs, no trailing spaces, no blank lines
    at the end."""
    code = _DSPY_MARKER.sub("", str(code or ""))
    m = _FENCE.match(code)
    if m:
        code = m.group(1)
    lines = code.split("\n")
    marks = [m for m in (_NUMBERED.match(line) for line in lines) if m]
    # Numbered 1, 2, 3... in order: the numbering was copied. The numbers go, and a line added without one (a
    # comment under them) loses as much indent.
    if marks and [int(m.group(0).strip(" +|")) for m in marks] == list(range(1, len(marks) + 1)):
        pad = " " * len(marks[0].group(0))
        code = "\n".join(_NUMBERED.sub("", line, count=1) if _NUMBERED.match(line)
                         else line[len(pad):] if line.startswith(pad) else line for line in lines)
        # A space too many after each "|" leaves every line indented by it: code has a line at the margin, so the
        # indent all lines share is the copy's, not the code's.
        code = textwrap.dedent(code)
    return "\n".join(line.rstrip() for line in code.replace("\t", "    ").split("\n")).strip("\n")


def keep_lines(code: str, before: str, erase: frozenset[int] | set[int] = frozenset()) -> str:
    """``code`` with every line that is, spacing aside, a line of ``before`` (in the same order) taken from
    ``before`` as it is. A step's code is the whole editor, copied by the model: copying, it may re-indent or
    re-space the learner's lines, which would then be erased and retyped. Only what it really changed is typed.

    But indentation is code: a line moved in or out of a block is a real change. It stays when the step lists it in
    ``erase``, or when only some lines moved. Most of them moved is the copy's doing, not a fix."""
    if not code or not before:
        return code
    new, old = code.split("\n"), before.split("\n")
    out = list(new)
    indent = lambda line: line[:len(line) - len(line.lstrip())]
    matcher = difflib.SequenceMatcher(None, [l.strip() for l in old], [l.strip() for l in new], autojunk=False)
    pairs = [(a + k, b + k) for a, b, size in matcher.get_matching_blocks() for k in range(size) if old[a + k].strip()]
    moved = {(a, b) for a, b in pairs if indent(old[a]) != indent(new[b])}
    meant = len(moved) * 2 <= len(pairs)
    for op, a1, _, b1, b2 in matcher.get_opcodes():
        if op == "equal":
            out[b1:b2] = old[a1:a1 + b2 - b1]
    for a, b in moved:
        if meant or a + 1 in erase:
            out[b] = new[b]
    return "\n".join(out)


def keep_unerased(code: str, before: str, erase: set[int]) -> str:
    """``code`` with the lines of ``before`` it drops put back, unless ``erase`` lists them (numbered from 1): a step
    sending only its new line (pairing's next line) must not wipe the learner's code, though a step may erase a line
    on purpose. A dropped line that a new line in its place resembles was rewritten, not dropped; a blank one goes."""
    if not code or not before:
        return code
    old, new = before.split("\n"), code.split("\n")
    out: list[str] = []
    matcher = difflib.SequenceMatcher(None, [l.strip() for l in old], [l.strip() for l in new], autojunk=False)
    for op, a1, a2, b1, b2 in matcher.get_opcodes():
        if op in ("delete", "replace"):
            out += [line for k, line in enumerate(old[a1:a2], a1 + 1) if line.strip() and k not in erase
                    and not any(difflib.SequenceMatcher(None, line.strip(), n.strip()).ratio() >= .6 for n in new[b1:b2])]
        if op != "delete":
            out += new[b1:b2]
    return "\n".join(out)


def clean_steps(raw, *, talk_only: bool = False, drafts: bool = True, editor: str = "", speakers: set[str] | None = None, voice: bool = False) -> list[AssistStep]:
    """The model's steps made safe to play: code cleaned, the learner's lines kept as they typed them (``editor``,
    the editor before the first step), talk with nothing typed or pointed at joined to the step before, drafts kept
    only as slips caught. ``talk_only``: the steps type nothing (they select and talk). ``speakers``: the invited
    participants' ids; with them each step names who says it, a participant's step types nothing, and talk is joined
    only to a step of the same speaker. ``voice``: the live voice's steps keep their titles, and talk stays a step."""
    steps: list[AssistStep] = []
    before = editor
    step_model = spoken(CanvasStep) if speakers else VoiceStep if voice else CanvasStep
    for s in raw or []:
        if not isinstance(s, AssistStep):
            continue
        who = speaker_of(getattr(s, "speaker", ""), speakers) if speakers else ""
        code, select = clean_code(s.code), str(s.select or "").strip("\n")
        if talk_only or who:
            code = ""
        # A participant's step that says nothing is nothing: it would show as an empty bubble with its name.
        if who and not _clean(s.say) and not _clean(s.explain):
            continue
        erase = {int(k) for k in (s.erase or []) if str(k).lstrip("-").isdigit()}
        # Emptying the editor, as the learner asked: the one step whose empty code is typed (everything deleted).
        clear = bool(getattr(s, "clear", False)) and not talk_only and not who and bool(before.strip())
        if clear:
            code = ""
        elif code:
            code = keep_lines(keep_unerased(code, before, erase), before, erase)
        # Typing nothing and pointing at nothing is talk alone: it joins the step before.
        typed_nothing = not clear and (not code or (steps and not steps[-1].clear and code == steps[-1].code))
        marks = clean_marks(getattr(s, "draw", None))
        gone = [str(name).strip() for name in (getattr(s, "erase_marks", None) or []) if str(name).strip()]
        if voice and not (_clean(s.say) or _clean(s.explain) or select or marks or gone) and typed_nothing:
            continue
        if not voice and steps and typed_nothing and not select and not marks and not gone and who == getattr(steps[-1], "speaker", ""):
            steps[-1].explain = " ".join(filter(None, [steps[-1].explain, _clean(s.say), _clean(s.explain)]))
            continue
        draft = keep_lines(keep_unerased(clean_code(s.draft), before, erase), before, erase) if s.draft and not clear else ""
        if code or clear:
            before = code
        # A draft is a slip caught: one that is the fix already, or comes with nothing noticed, is no draft.
        keep = drafts and code and draft and draft != code and _clean(s.notice)
        try:
            line = max(0, int(s.select_line or 0)) if select else 0
        except (TypeError, ValueError):
            line = 0
        try:
            number = max(0, int(getattr(s, "derivation_step", 0) or 0))
        except (TypeError, ValueError):
            number = 0
        steps.append(step_model(**({"speaker": who} if speakers else {}), **({"title": _clean(getattr(s, "title", ""))[:80]} if voice else {}), say=_clean(s.say), code=code, clear=clear, derivation_step=number, draw=marks, erase_marks=gone, erase=sorted(erase), select=select, select_line=line, explain=_clean(s.explain),
                                cursor_line=max(0, int(s.cursor_line or 0)), draft=draft if keep else "", notice=_clean(s.notice) if keep else "",
                                animate="" if voice else _clean(getattr(s, "animate", ""))[:400]))
    return steps


def partial_steps(raw, editor: str) -> list[int]:
    """The steps (from 1) whose code leaves out lines of the editor before them that their ``erase`` doesn't list:
    part of the editor sent for the whole of it."""
    out, before = [], editor
    for k, s in enumerate(raw or [], 1):
        if not isinstance(s, AssistStep) or not clean_code(s.code):
            continue
        code = clean_code(s.code)
        erase = {int(n) for n in (s.erase or []) if str(n).lstrip("-").isdigit()}
        if keep_unerased(code, before, erase) != code:
            out.append(k)
        before = code
    return out


#: A step's `code` when the code of each step is worked out by the caller: the move it performs, by number.
MOVE_MARK = re.compile(r"\bMOVE\s*(\d+)\b", re.I)


def marked_steps(raw, speakers: set[str] | None = None) -> list[AssistStep]:
    """The steps of a turn that writes no code: each keeps its words and what it points at, and its ``code`` is the
    mark of the move it performs (``MOVE 3``) or empty. Nothing is joined or dropped: the caller pairs them with moves.
    ``speakers``: as :func:`clean_steps`; a participant's step performs no move."""
    steps: list[AssistStep] = []
    step_model = spoken(CanvasStep) if speakers else CanvasStep
    for s in raw or []:
        if not isinstance(s, AssistStep) or not (_clean(s.say) or _clean(s.explain)):
            continue
        who = speaker_of(getattr(s, "speaker", ""), speakers) if speakers else ""
        mark = None if who else MOVE_MARK.search(str(s.code or ""))
        select = str(s.select or "").strip("\n")
        try:
            line = max(0, int(s.select_line or 0)) if select else 0
        except (TypeError, ValueError):
            line = 0
        try:
            number = max(0, int(getattr(s, "derivation_step", 0) or 0))
        except (TypeError, ValueError):
            number = 0
        steps.append(step_model(**({"speaker": who} if speakers else {}), say=_clean(s.say), code=f"MOVE {int(mark.group(1))}" if mark else "", derivation_step=number, draw=clean_marks(getattr(s, "draw", None)),
                                erase_marks=[str(n).strip() for n in (getattr(s, "erase_marks", None) or []) if str(n).strip()],
                                select=select, select_line=line, explain=_clean(s.explain), animate=_clean(getattr(s, "animate", ""))[:400]))
    return steps


def assist_code(scope: str, editor_text: str = "", canvas: bool = False, marks: bool = False, speakers: set[str] | None = None,
                **inputs) -> CodeAssist:
    """Ask the model for the steps; one more ask if the answer was malformed, or sent part of the editor for the
    whole of it (the code must stay whole: lines leave only when a step erases them on purpose). ``marks``: the
    caller works out each step's code itself, so the steps only name their move (see :func:`marked_steps`): the
    answer is short, and nothing about its code is checked or limited here. ``speakers``: the invited participants'
    ids, when ``inputs`` brief them (``participants``): each step names who says it."""
    shared = bool(speakers) and bool(inputs.get("participants"))
    speakers = speakers if shared else None
    # Microfeedback rides on a turn that is told what was celebrated already (pairing).
    celebrate = "achieved" in inputs
    if marks:
        try:
            out = _ask(scope, canvas, shared, celebrate, inputs)
        except Exception as e:
            log.exception("code_assist: the model call failed")
            return CodeAssist(error=model_error_message(e) or f"{CALL_FAILED} ({type(e).__name__})")
        return CodeAssist(plan=_clean(out.plan), steps=marked_steps(out.steps, speakers), closing=_clean(out.closing))
    try:
        out = _ask(scope, canvas, shared, celebrate, inputs)
        partial = [] if scope in ("narrate", "hunt", "lines") else partial_steps(out.steps, editor_text)
        if partial:
            log.info("code_assist: step(s) %s sent part of the editor; asking again", partial)
            again = {**inputs, "request": "\n".join(filter(None, [inputs.get("request", ""),
                     f"(Your last answer's step(s) {', '.join(map(str, partial))} left out lines of the editor without "
                     "listing them in `erase`. Each step's `code` must be the WHOLE editor: every line, changed only "
                     "where the step types.)"]))}
            out = _ask(scope, canvas, shared, celebrate, again)
    except Exception as e:
        log.exception("code_assist: the model call failed")
        return CodeAssist(error=model_error_message(e) or f"{CALL_FAILED} ({type(e).__name__})")
    # Narrating types nothing; a fix shows the fix, not a new slip on the way to it.
    steps = clean_steps(out.steps, talk_only=scope in ("narrate", "hunt"), drafts=scope not in ("fix", "narrate", "pair", "plant", "hunt", "voice"), editor=editor_text, speakers=speakers, voice=scope == "voice")
    return CodeAssist(plan=_clean(out.plan), steps=steps[:STEP_LIMIT.get(scope, MAX_STEPS) + (SHARED_EXTRA_STEPS if speakers else 0)], closing=_clean(out.closing),
                      complete=bool(getattr(out, "complete", False)), needs_fix=bool(getattr(out, "needs_fix", False)), answered=bool(getattr(out, "answered", False)), compare=getattr(out, "compare", False) is True, show=_request(getattr(out, "show", "")),
                      achievements=[a for a in (getattr(out, "achievements", None) or []) if isinstance(a, Achievement)] if celebrate else [])
