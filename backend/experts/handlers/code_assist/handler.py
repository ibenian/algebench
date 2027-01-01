"""``POST /api/expert/code_assist``: the steps a pair programmer takes at Type along's keyboard.

Returns ``{"result": {plan, steps: [{say, code, explain}], closing}}`` (with invited participants, each step also
names its ``speaker``: a participant's id, or empty for the assistant), or ``{"reason": ...}`` when the assistant
failed or has only words; pairing's last word adds ``"complete": true`` when the learner's code is done and right,
a pairing turn with nothing to say at its hint level is ``{"quiet": true}``, and a request for a comparison is ``{"compare": true}``, for the client's Compare. Each step's ``code`` is the whole editor after it; the client types the difference, so a step may add,
change or remove lines anywhere.
"""
from __future__ import annotations

import difflib
import random
import logging
import re

from backend.util import reply_language
from backend.experts.alternatives import follow
from backend.experts.handlers.code_practice.handler import _numbered
from backend.experts.handlers.code_practice.names import undefined_names
from backend.experts.modules.code_assist.intent import assist_code
from backend.experts.participants import PAIRED, chip_in_cue, addressed, brief, presenter_manner, floor_note, floor_first, known, monologue, unheard, unheard_note
from backend.experts.microfeedback import achieved_input, select_achievements, visual_input
from backend.experts.registry import register_handler

from .models import CodeAssistRequest
from .moves import Move, derivation_moves, describe

log = logging.getLogger(__name__)

LOG_TAG = "[code_assist]"
NO_STEPS = "I looked, but had nothing to type here: it may already be complete. Ask the coach to check it."
NOTHING_TO_FIX = "I don't see anything wrong in what you've typed so far. Keep going!"
ASK_FIRST = "Tell me what you'd like help with, then send it."
SHOWING = "Let me show you that on the scene."
PLANT_FAILED = "I couldn't slip a bug in this time. Try again."


#: The scopes where invited participants take part: those that present (the assistant shows and talks a while), and
#: pairing, where one may chip in now and then (see PAIR_FLOOR). Fixing, the bug hunt and the fixed lines stay
#: one-on-one.
SHARED_SCOPES = frozenset({"next", "section", "all", "narrate", "think", "debug", "ask", "pair"})
#: Pairing with participants: the turns are short and the learner's, so they chip in only by their tendency.
PAIR_FLOOR = ("[Director's note, never said aloud: pairing turns are short and the learner's, but the participants are "
              "pairing too. When this moment fits a participant's \"Jumps in\" (a slip it would catch, an edge case it "
              "would raise, a choice it would question), it chips in with a short line of its own: an extra step (its id as `speaker`) "
              "before or after your ONE step, which it does not count against, "
              "in its role and attitude, giving no more away than your hint level does; several may. Each is heard "
              "now and then across the pairing, not saved for a perfect moment: a turn often has one (the Challenger "
              "on another way to write this line or what it costs, the Skeptic on an input it could break on), "
              "and a turn without any is fine too. " + PAIRED + " Your step points ahead (the next line, or what to fix); a "
              "participant never does too, or the two say the same thing twice: it takes another angle, on the line just "
              "written or the idea behind it (why it works, an input it may break on, what it costs, another way), and "
              "not the angle it took in `recent_turns`: a fresh one each time, or it stays quiet.]")


def pair_cue(participants, rnd: random.Random | None = None) -> str:
    """Now and then, a nudge for one participant to chip in this pairing turn (participants.chip_in_cue)."""
    return chip_in_cue(participants, rnd)


#: "What should I improve?": how to read the record of their mistakes that comes with it.
IMPROVE = ("Judge by this record of their work on this code, not by guesses. Look for what the mistakes have in common and "
           "name one to three things to work on, the one that costs them most first: a habit or an idea (\"you settle a "
           "loop's bound before saying what it must keep true\"), not a list of lines. For each, the mistake that shows it, "
           "in a few words, and one small exercise to get better at it, something they can do today. Most of it is put right "
           "by now: speak of it as what happened, never as still wrong, unless it is in `issues` or `typed`. Open with one "
           "thing the record or their code shows they do well. When there is little to go by, say so and give the one "
           "thing that is there, or none. Type nothing, leave `show` empty, and answer it all in `closing`, as Markdown: "
           "a sentence on what they do well, then a bulleted list (\"- \"), a bullet for each thing to work on. A bullet "
           "opens with its name in bold, then the mistake that shows it, in one sentence, and under it an indented "
           "bullet with the exercise. Short enough to take in at a glance, and it is read aloud: whole sentences.")


def shared(req: CodeAssistRequest) -> bool:
    """Invited participants take part in this turn."""
    return req.scope in SHARED_SCOPES and bool(known(req.participants))


def render_inputs(req: CodeAssistRequest) -> dict:
    """The assistant's inputs, all ``str``, in the reference file's own line numbers."""
    lines = req.expected.split("\n")
    section = ""
    if req.section:
        s = req.section
        a, b = max(s.start, req.first_line), min(s.end, req.first_line + len(lines) - 1)
        body = _numbered("\n".join(lines[a - req.first_line:b - req.first_line + 1]), a) if a <= b else ""
        section = f"title: {s.title}\n" + (f"hint: {s.hint}\n" if s.hint else "") + f"lines {s.start}-{s.end}:\n{body}"
    return {
        "language": req.language or "unknown",
        "expected": _numbered(req.expected, req.first_line),
        "section": section,
        "typed": _numbered(req.typed) if req.typed.strip() else "(empty)",
        "issues": "\n".join(f"line {n.line}: {n.note}" for n in req.issues),
        "request": "\n".join(filter(None, [req.request.strip(), presenter_manner(req.presenter_style), req.team_note()])),
        "cursor": f"line {req.cursor}" if req.cursor else "unknown",
        "presenter": "on" if req.present else "off",
        "hint_level": req.hint_level,
        "last_said": req.last_said.strip(),
        "recent_turns": req.recent_turns.strip(),
        "problems": "\n".join(f"line {line}: {msg}" for line, msg in undefined_names(req.typed, req.expected, req.language, [a.code for a in req.alternatives])),
        # The code canvas's one input; without it the expert isn't told of drawing at all.
        **({"canvas_marks": "\n".join(req.canvas_marks)} if req.canvas else {}),
        # Animation Presentation: the code's diagram by its shapes, for an animation to reuse (may be empty).
        "structure": req.structure.strip(),
        # Only with someone invited: without it the assistant's prompt is the one it always was.
        **({"participants": brief(req.participants)} if shared(req) else {}),
        # The learner speaking to a participant: it takes the floor.
        **({"request": "\n".join(filter(None, [req.request.strip(), floor_note(to), presenter_manner(req.presenter_style), req.team_note()]))}
           if shared(req) and (to := addressed(req.request, req.participants)) else {}),
    }


#: The start a pair-programming step may type of a line: its indentation and first word or two.
_START = re.compile(r"^(\s*)((?:[A-Za-z_][\w.]*|[\[\](){}]|\S)(?:\s*[\[(]|\s+(?=\S))?)")


def keep_their_lines(code: str, typed: str, erase: set[int]) -> tuple[str, set[str]]:
    """In pair programming a line the learner typed changes only on purpose: the lines ``erase`` lists (numbered from
    1, as in ``typed``) may go or be rewritten; any other the model changed comes back as they typed it. A listed line
    the step left alone stays too, so a wrong number changes nothing. Also returns the lines rewritten on purpose."""
    if not typed.strip():
        return code, set()
    old, new = typed.split("\n"), code.split("\n")
    out: list[str] = []
    rewritten: set[str] = set()
    for op, a1, a2, b1, b2 in difflib.SequenceMatcher(None, old, new, autojunk=False).get_opcodes():
        if op == "equal":
            out += old[a1:a2]
        elif op == "insert":
            out += new[b1:b2]
        else:
            for k in range(max(a2 - a1, b2 - b1)):
                mine = old[a1 + k] if a1 + k < a2 else ""
                fresh = new[b1 + k] if b1 + k < b2 else None
                if mine.strip() and a1 + k + 1 not in erase:
                    out.append(mine)
                elif fresh is not None:
                    out.append(fresh)
                    if mine.strip():
                        rewritten.add(fresh.strip())
    return "\n".join(out), rewritten


def only_starts(code: str, typed: str, expected: str, rewritten: frozenset[str] | set[str] = frozenset()) -> str:
    """In pair programming the learner writes the lines: a step that types a line of the reference, or a long start
    of one, is cut to the line's start (indentation and first word), so there is still something for them to write.
    A line of theirs ``rewritten`` on purpose is whole: cut, it would lose what they had."""
    reference = {line.strip() for line in expected.split("\n") if line.strip()}
    have = {line.strip() for line in typed.split("\n")}
    out = []
    for line in code.split("\n"):
        text = line.strip()
        # A new line that is a reference line, or most of one: only its start stays.
        if text and text not in have and text not in rewritten and any(ref.startswith(text) for ref in reference):
            m = _START.match(line)
            start = (m.group(1) + m.group(2)) if m else line[:len(line) - len(line.lstrip())]
            # Already no more than a start (trailing space aside): left as it is.
            if len(line.rstrip()) > len(start.rstrip()):
                line = start
        out.append(line)
    return "\n".join(out)


def at_cursor(code: str, typed: str, cursor: int) -> str:
    """Pairing starts a line where the learner is: the lines a step only adds go on the ``cursor`` line of ``typed``
    (in place of it when it is blank, else after it), wherever the model put them (it tends to add at the end)."""
    if not cursor or not typed.strip():
        return code
    old, new = typed.split("\n"), code.split("\n")
    added: list[str] = []
    for op, a1, a2, b1, b2 in difflib.SequenceMatcher(None, old, new, autojunk=False).get_opcodes():
        if op == "equal":
            continue
        if any(line.strip() for line in old[a1:a2]):
            return code   # it changed or dropped a line of theirs, not only added: as it is
        added += new[b1:b2]   # added, maybe on a blank line
    added = [line for line in added if line.strip()]
    if not added or cursor > len(old):
        return code
    blank = not old[cursor - 1].strip()
    lines = [line for line in old]
    lines[cursor - 1:cursor] = added if blank else [old[cursor - 1], *added]
    return "\n".join(lines).rstrip("\n ")


#: What starts a comment line, across the languages lessons use.
_COMMENT = ("#", "//", "--", "%", ";")


def only_comments_added(code: str, typed: str) -> bool:
    """Whether ``code`` is ``typed`` with comment lines added and nothing of the learner's changed."""
    old, new = typed.split("\n"), code.split("\n")
    for op, a1, a2, b1, b2 in difflib.SequenceMatcher(None, old, new, autojunk=False).get_opcodes():
        if op == "equal":
            continue
        if any(line.strip() for line in old[a1:a2]):
            return False
        if any(line.strip() and not line.strip().startswith(_COMMENT) for line in new[b1:b2]):
            return False
    return True


def within_hint_level(step, level: str, typed: str) -> None:
    """A pair turn below "direct" writes no code, whatever the model sent: "point" may add a comment and points;
    "question" and "vague" are words alone."""
    if level == "point":
        if step.code and not only_comments_added(step.code, typed):
            step.code, step.cursor_line = "", 0
        return
    step.code, step.select, step.select_line, step.cursor_line, step.draw, step.erase_marks = "", "", 0, 0, [], []


def _code_lines(text: str) -> list[tuple[int, str]]:
    """The lines that are code, numbered from 1, without their trailing comment or surrounding space."""
    out = []
    for n, line in enumerate(text.split("\n"), 1):
        code = re.sub(r"\s+#.*$", "", line).strip()
        if code and not code.startswith(_COMMENT):
            out.append((n, code))
    return out


def candidate_direction(req: CodeAssistRequest) -> str:
    """The stage a candidate's turn is at and the acting it calls for, read off the editor: which of the reference's
    lines are written, and whether a line that isn't the reference's is standing. The model follows a stage far
    better than it chooses one, and left to itself it never takes the wrong turns the mode is for."""
    typed = _code_lines(req.typed)
    turns = req.recent_turns.count("Learner:")
    # The interview opens with the questions and the idea, whatever is in the editor already.
    if not turns:
        return "Stage 1: clarify. Type nothing." + (" The code in the editor is where you start from: you carry it on after." if typed else "")
    if turns == 1:
        return "Stage 2: the brute force, what it costs, and the idea that beats it. Type nothing, or one comment line."
    return _writing_direction(req, 3)


def _writing_direction(req: CodeAssistRequest, stage: int) -> str:
    """The direction once the code is being written (stage `stage`, then the dry run and the edge cases after it):
    how much of the reference stands, and whether a line that isn't the reference's is standing."""
    reference = {code for _, code in _code_lines(req.expected)}
    typed = _code_lines(req.typed)
    written = len({code for _, code in typed} & reference) / max(1, len(reference))
    odd = [(n, code) for n, code in typed if code not in reference]
    if not typed:
        return f"Stage {stage}: the first small piece of the solution (two to four lines)."
    if odd:
        n, code = odd[0]
        if written >= 0.8:
            return (f"Stage {stage + 1}: dry run the code on a small example now. If line {n} (`{code}`) is the mistake you left "
                    "in, the dry run gives a wrong value there: notice it at that point, say what tipped you off, and "
                    "fix it in a step of its own. If that line is right as it is, leave it.")
        return (f"Stage {stage}: the next small piece (two to four lines). Line {n} (`{code}`) stays as it is for now: if it "
                "is the mistake you left in, it is caught later, in the dry run.")
    if written < 0.5:
        return (f"Stage {stage}: the next small piece (two to four lines). In this piece, leave in ONE plausible mistake on "
                "purpose, in `code` itself (a check or a mark made too late, an off-by-one, a missed case), and say "
                "nothing about it: you believe it is right. It is caught later.")
    if written < 0.8:
        return (f"Stage {stage}: the next small piece (two to four lines). Type it wrong first (`draft`, a slip a careful "
                "candidate makes) and catch it at once (`notice`); `code` has it right.")
    if written < 1:
        return f"Stage {stage}: the last piece of the solution."
    return (f"The code is whole. If `recent_turns` shows no dry run yet, stage {stage + 1}: dry run it on a small example. "
            f"Otherwise stage {stage + 2}: the edge cases and the complexity, then `complete`.")


def think_direction(req: CodeAssistRequest) -> str:
    """The stage a think-it-through turn is at, read off the notes it has written in the editor so far: each of the
    first three stages leaves a comment line with its own first word (`Problem:`, `Idea 1:`, `Plan:`), so the stage
    survives whatever else was said on this block. Then the code, as a candidate writes it."""
    notes = [line.strip().lstrip("".join(_COMMENT)).strip().casefold() for line in req.typed.split("\n") if line.strip().startswith(_COMMENT)]
    has = lambda word: any(word in note[:16] for note in notes)
    start = " The code in the editor is where you start from: write your notes above it, and carry it on after." if _code_lines(req.typed) else ""
    if not has("problem"):
        return "Stage 1: understand. Comment lines only: `Problem:`, an example worked by hand, an edge case you are unsure of." + start
    if not has("idea"):
        return "Stage 2: first ideas. Comment lines only, under your notes: `Idea 1:`, tried on your example, its cost, what it wastes or where it breaks."
    if not has("plan"):
        return ("Stage 3: the decision. Comment lines only: the observation that fixes it, checked on the example, then "
                "`Plan:` and the numbered steps. End with a question to the learner in `closing`.")
    return _writing_direction(req, 4) + " Keep every note above the code as it is."


def hunt_direction(req: CodeAssistRequest) -> str:
    """Bug hunt: the planted bug (the client keeps it and sends it back each turn) and where the hunt stands."""
    found = "found" in req.secret[:8].casefold()
    rungs = ["what kind of input to try by hand, nothing about the code",
             "what to watch while tracing that input (which variable, what it should be), still no place in the code",
             "which part of the code to look at: `select` several lines, not the line",
             "the line itself (`select` it) with a question about it, not the fix"]
    stage = ("The bug is found: just talk about it." if found
             else f"The learner has had {req.hints} hint(s) so far. If a hint is asked for now, it is this rung and no further: {rungs[min(req.hints, 3)]}.")
    return f"Your planted bug: {req.secret.strip() or 'unknown: compare `typed` with `expected`'}. {stage}"


def planted(code: str, base: str) -> bool:
    """Whether ``code`` is ``base`` with a small bug put in: the same lines but one or two, comments aside."""
    old, new = [c for _, c in _code_lines(base)], [c for _, c in _code_lines(code)]
    changed = sum(a != b for a, b in zip(old, new)) + abs(len(old) - len(new))
    return 1 <= changed <= 2 and abs(len(old) - len(new)) <= 1


def derivation_direction(req: CodeAssistRequest) -> str:
    """Code it: the editor holds a derivation's source; turn it into ``expected`` along the authored steps."""
    return ("The editor holds the SOURCE implementation of an authored code derivation, and `expected` is its TARGET. "
            "Transform the editor's code into `expected` by editing it in place, never by retyping it: every line a "
            "change does not need stays exactly as it is, character for character.\n"
            "ONE PLACE PER STEP. Each of your steps that changes code changes one place only: one line, or a few "
            "adjacent lines that make no sense apart (a name and its uses on one line, an `if` and its body). A "
            "derivation step that changes several places is several of your steps, one per place, in the order a "
            "person would make them; a rename is its own step, apart from any change of logic. In each such step, "
            "`say` first names the existing code about to change (the learner sees it selected while you talk) and "
            "why it changes, and `code` is the editor after that one change and nothing else. Never fold the change "
            "of a later derivation step into an earlier one. The code may be unfinished between your steps, but "
            "where a derivation step gives its code, the editor must equal that code when the step is done, before "
            "the next one starts.\n"
            "Follow the derivation's steps below in order, and open the first of your steps for each with what that "
            "derivation step is for. A step marked LEAP carries the idea that makes its change possible: say that "
            "insight in your own words, and why it holds, in a step of its own that types nothing and selects the "
            "code that shows it (drawing on it when you can), BEFORE the change. Never skip a leap. A short comment "
            "in the code may mark where an idea lands, but the last step's code must equal `expected` exactly "
            "(remove any teaching comment by then). Close by comparing the cost of the source and the target.\n\n"
            + req.derivation.strip())


def moves_direction(req: CodeAssistRequest, moves: list[Move]) -> str:
    """Code it, move by move: the change is already cut into one-place moves; the assistant talks each one through."""
    return ("The editor holds code partway along an authored code derivation, and `expected` is its TARGET. You turn "
            "one into the other in front of the learner by editing in place, one small move at a time, as a person "
            "refactors: point at a piece, say what is about to change and why, change just that, go on.\n"
            f"The change is already cut into the {len(moves)} MOVES listed at the end, and the app types each one "
            "itself. So in this turn YOU WRITE NO CODE. For the step that performs move k, set `code` to exactly "
            "`MOVE k` (nothing else, never the editor's contents); in a step that only talks, leave `code` empty. "
            "Give every move a step of its own, in order from MOVE 1: never two moves in one step, none skipped. "
            "In a move's step, `say` names the existing code about to change (the learner sees it selected while "
            "you talk) and says why it changes, in one or two short sentences tied to the derivation step it "
            "belongs to. The code may not run between moves; say so only if it matters.\n"
            "Between moves you may add steps that only talk: open each derivation step with what it is for, and "
            "for a step marked LEAP say its insight in your own words, and why it holds, in such a step BEFORE its "
            "first move, with `select` on the code that shows it (drawing on it when you can). Never skip a leap. "
            "Leave `draft`, `notice` and `erase` empty. In EVERY step, talk or move, set `derivation_step` to the "
            "number of the derivation step it belongs to. Close by comparing the cost of the source and the target.\n\n"
            + req.derivation.strip() + "\n\nThe moves, each for the derivation step named:\n" + describe(moves))


def follow_moves(steps: list, moves: list[Move]) -> bool:
    """Gives each step that names a move (``MOVE k``) that move's code: the editor after it. Moves named out of order
    or twice only talk; a move no step named is typed with the next one that is; the last step that types ends on
    the last move. Returns whether most moves had a step of their own (if not, the turn is worth asking for again)."""
    at, typing = 0, []
    for step in steps:
        mark = re.search(r"MOVE (\d+)", step.code or "")
        k = int(mark.group(1)) if mark else 0
        if at < k <= len(moves):
            step.code, at = moves[k - 1].code, k
            typing.append(step)
        else:
            step.code = ""
    if typing and at < len(moves):
        typing[-1].code = moves[-1].code
    return len(typing) * 2 >= len(moves)


def number_steps(steps: list, moves: list[Move]) -> None:
    """Each step's ``derivation_step``: the derivation step it belongs to, for the client's progress. A step that types
    a move gets that move's (worked out here, whatever the model said); a step that only talks keeps the model's
    number when it fits between its neighbours, and otherwise takes the next move's (talk comes before its moves)."""
    stage_of = {m.code: m.stage + 1 for m in reversed(moves)}
    known = [stage_of.get(step.code) if step.code else None for step in steps]
    low = 1
    for k, step in enumerate(steps):
        ahead = next((n for n in known[k:] if n), moves[-1].stage + 1)
        said = step.derivation_step
        step.derivation_step = known[k] or (said if low <= said <= ahead else ahead)
        low = step.derivation_step


def plain_steps(moves: list[Move]) -> list[dict]:
    """The moves as steps with plain words, for when the assistant gave none that could be used: Code it still plays."""
    def one(text: str) -> str:
        line = text.strip().split("\n")[0].strip()
        return f"`{line}`" + (" and the lines with it" if "\n" in text.strip() else "")
    out = []
    for m in moves:
        say = (f"This goes in: {one(m.after)}." if not m.before else f"This is no longer needed: {one(m.before)}." if not m.after
               else f"{one(m.before)} becomes {one(m.after)}.")
        out.append({"say": say, "code": m.code, "explain": "", "derivation_step": m.stage + 1})
    return out


def guided_derivation_direction(req: CodeAssistRequest) -> str:
    """Let me code: the learner is turning a derivation's source into ``expected`` themself; help along its steps."""
    return ("The learner is working through an authored code derivation: the editor started from its SOURCE, and "
            "`expected` is its TARGET. They are transforming the code step by step, editing it, not writing it from "
            "scratch: never suggest retyping it, and keep their surviving lines. Work out from the editor which "
            "derivation steps are done (the steps' code, when given, shows each intermediate state) and help with the "
            "NEXT one only, in your scope's own way. Name the step. For a step marked LEAP, lead the learner to its "
            "insight with a question or a pointer before giving the change; state the insight outright only when "
            "they are stuck or ask. The keyboard is THEIRS: a remark, an answer or a question from them is answered "
            "in words, with no code typed; type only when they ask you to write, fix or finish something. In every "
            "step set `derivation_step` to the number of the derivation step the learner is on NOW: the first one "
            "their code has not finished, judged by what the code does, not by its exact wording (one past the "
            "last step when the code is the target).\n\n"
            + req.derivation.strip())


#: Words by which a learner asks the assistant to write code, in a free-form request (Let me code's guard).
_ASKS_FOR_CODE = re.compile(r"\b(write|type|code it|fix|finish|complete|change|add|insert|do it|do that|show me the code|for me)\b", re.I)


def debug_direction(req: CodeAssistRequest) -> str:
    """The stage a find-the-bug turn is at, read off the notes it has written in the editor: the look leaves a
    `Debug:` line, each test a `Test:` line, the failing one a `Fails:` line and the cause a `Bug:` line. So the
    hunt goes look, test until one fails, pin it down, fix, and never straight to the line."""
    notes = [line.strip().lstrip("".join(_COMMENT)).strip().casefold() for line in req.typed.split("\n") if line.strip().startswith(_COMMENT)]
    has = lambda word: any(note.startswith(word) for note in notes)
    tests = sum(note.startswith("test") for note in notes)
    if not has("debug"):
        return ("Stage 1: a look. `plan` is your first reaction, said as a person mutters it when handed a bug (\"Hmm, "
                "what could be the bug? Let's see what we can do.\"), not a description of what you will do. Then read "
                "the code part by part typing nothing, judge no line yet, and end by adding the `Debug:` comment line. "
                "No test in this turn.")
    if has("bug"):
        return ("Stage 4: the fix, if the learner wants it from you: fix the line in a step of its own, run the failing "
                "test again by hand, then remove your notes and set `complete`. If they said the bug you named is not "
                "theirs, remove the `Bug:` and `Fails:` lines and test again instead.")
    if has("fails"):
        return ("Stage 3: pin it down. Trace the failing input again slowly, a step per line run, saying at each what the "
                "value is and what it must be, up to the FIRST one that differs (at least three steps: do not name the "
                "line in the first). Then `select` the line that produced it, add the `Bug:` comment line (not the "
                "fix), and ask the learner in `closing`.")
    if not tests:
        return "Stage 2: the first test, the plainest case. One `Test:` line, traced by hand, ended `-> ok` or followed by `Fails:`."
    if tests < 5:
        return (f"Stage 2: another test ({tests} so far, none failing). Pick one that goes after what the earlier ones "
                "could not show: a boundary, equal values, the loop's last pass. One `Test:` line, traced by hand.")
    return ("Five tests and none fails. Say plainly that you have not found a bug, what you ruled out and what you would "
            "try next, ask the learner in `closing` for a hint about where to look, and type nothing.")


@register_handler("code_assist", request_model=CodeAssistRequest, speaks=True)
def code_assist(req: CodeAssistRequest) -> dict:
    """A turn; while pairing, with the conceptual achievements in the learner's code (microfeedback) beside it."""
    found: list = []
    reply = _code_assist(req, found)
    if req.scope != "pair" or not found or "compare" in reply:
        return reply
    # The lines the coach still has a note on are wrong, as is the one this turn proposes fixing.
    kept = select_achievements(found, req.typed, req.achieved, {n.line for n in req.issues}, visual=req.visual)
    for a in kept:
        if a.visual_cue or a.next_cue:
            log.info("%s   %s %s", LOG_TAG, "👁" if a.visual_cue else "💡 next:", a.visual_cue or a.next_cue)
        else:
            log.info("%s   ✦ [%d] %s (line %d): %s", LOG_TAG, a.importance, a.concept, a.line, a.message)
    return {**reply, "achievements": [a.model_dump() for a in kept]} if kept else reply


def voice_steps(req: CodeAssistRequest) -> dict:
    """The live voice's instruction as steps, which it shows one at a time and tells itself; or why there are none."""
    if not req.request.strip():
        return {"reason": ASK_FIRST}
    req, solutions = follow(req, _numbered)
    # One voice says it all: no participants, no presenter's manner, only the instruction.
    # The canvas is there only with Present on; told that it is off, the model doesn't draw.
    inputs = {**render_inputs(req), **solutions, "request": req.request.strip(), "presenter": "on" if req.canvas else "off"}
    out = assist_code("voice", editor_text=req.typed, canvas=req.canvas, **inputs)
    if out.error:
        return {"reason": out.error}
    if not req.canvas:   # the canvas is focus mode's alone
        for step in out.steps:
            step.draw, step.erase_marks = [], []
    if not out.steps:
        return {"reason": out.closing or NO_STEPS}
    log.info("%s voice: %d step(s)", LOG_TAG, len(out.steps))
    return {"result": out.model_dump(include={"steps"})}


def _code_assist(req: CodeAssistRequest, found: list) -> dict:
    """The turn itself; a pairing turn's achievements, as the model gave them, are left in ``found``."""
    if req.scope == "ask" and not req.request.strip():
        return {"reason": ASK_FIRST}
    if req.scope == "voice":
        return voice_steps(req)
    if req.scope == "lines":
        # The app's own fixed lines (a nudge, a cheer), in the learner's language; as they are in English, or
        # when the answer does not line up with what was asked.
        asked = [line.strip() for line in req.request.splitlines() if line.strip()]
        if not asked or reply_language.is_default():
            return {"lines": asked}
        out = assist_code("lines", **render_inputs(req))
        got = [line.strip()[:400] for line in (out.plan or "").splitlines() if line.strip()]
        return {"lines": got if len(got) == len(asked) else asked, "translated": len(got) == len(asked)}
    req, solutions = follow(req, _numbered)   # Allow alternatives: from here `expected` is the solution that is theirs
    inputs = {**render_inputs(req), **solutions}
    if req.scope == "plant":
        # One bug, secretly: the code with it and the private note about it, for the client to keep.
        for _ in range(2):
            out = assist_code("plant", editor_text=req.typed, **inputs)
            if out.error:
                return {"reason": out.error}
            code = out.steps[0].code if out.steps else ""
            if code and planted(code, req.typed) and out.closing:
                log.info("%s plant: a bug is in", LOG_TAG)
                return {"planted": code, "secret": out.closing[:600]}
        return {"reason": PLANT_FAILED}
    if req.scope == "hunt":
        inputs["request"] = "\n".join(filter(None, [inputs["request"], f"[Private note, never said aloud: {hunt_direction(req)}]"]))
    moves: list[Move] = []
    if req.derivation.strip() and req.scope not in ("lines", "plant", "hunt"):
        if req.scope == "all" and req.derivation_states:
            moves = derivation_moves(req.typed, [s.code for s in req.derivation_states])
            stages = [s.step for s in req.derivation_states]
            moves = [Move(stages[m.stage] - 1, m.before, m.after, m.code) for m in moves]
        direction = (moves_direction(req, moves) if moves else derivation_direction(req)) if req.scope == "all" else guided_derivation_direction(req)
        inputs["request"] = "\n".join(filter(None, [inputs["request"], f"[Director's note, never said aloud: {direction}]"]))
    if req.scope in ("candidate", "think", "debug"):
        direction = {"candidate": candidate_direction, "think": think_direction, "debug": debug_direction}[req.scope](req)
        inputs["request"] = "\n".join(filter(None, [inputs["request"], f"[Director's note, never said aloud: {direction}]"]))
    if req.record.strip() and req.scope == "ask":
        inputs["request"] = f"{inputs['request']}\n[Director's note, never said aloud: {IMPROVE}\n{req.record.strip()}]"
    speakers = {p.id for p in known(req.participants)} if shared(req) else None
    if speakers and req.scope == "pair":
        inputs["request"] = "\n".join(filter(None, [inputs["request"], PAIR_FLOOR, pair_cue(req.participants)]))
    if req.scope == "pair":
        inputs["achieved"] = achieved_input(req.achieved)
        inputs["visual"] = visual_input(req.visual)
    out = assist_code(req.scope, editor_text=req.typed, canvas=req.canvas, marks=bool(moves), speakers=speakers, **inputs)
    if out.error:
        return {"reason": out.error}
    found[:] = out.achievements
    # Invited, then all left out (a monologue): asked once more, told who; kept if it gives more of them a line.
    missing = monologue(out.steps, req.participants) if speakers and out.steps and req.scope != "pair" else []
    if missing:
        log.info("%s %s: no line for %s; asking again", LOG_TAG, req.scope, [p.id for p in missing])
        told = {**inputs, "request": "\n".join(filter(None, [inputs["request"], unheard_note(missing)]))}
        again = assist_code(req.scope, editor_text=req.typed, canvas=req.canvas, marks=bool(moves), speakers=speakers, **told)
        if not again.error and again.steps and len(unheard(again.steps, req.participants)) < len(missing):
            out = again
    # Spoken to, a participant speaks first: the presenter's plan and talk before its first line are not said.
    to = addressed(req.request, req.participants) if speakers else []
    if to and any(getattr(s, "speaker", "") in {p.id for p in to} for s in out.steps):
        out.plan = ""
        out.steps = floor_first(out.steps, to, lambda s: not getattr(s, "draft", "") and not getattr(s, "draw", None)
                                and (s.code or "").strip() in ("", req.typed.strip()))
    if moves:
        # Each step types its own move, worked out here. Too few moves with a step of their own: asked once more,
        # and failing that the moves play with plain words, so Code it never ends with nothing.
        if not follow_moves(out.steps, moves):
            log.info("%s all: few steps named a move (%d moves); asking again", LOG_TAG, len(moves))
            again = assist_code(req.scope, editor_text=req.typed, canvas=req.canvas, marks=True, speakers=speakers, **inputs)
            if not again.error and follow_moves(again.steps, moves):
                out = again
            elif not any(step.code for step in out.steps):
                log.info("%s all: no step named a move; playing the moves with plain words", LOG_TAG)
                return {"result": {"plan": out.plan, "steps": plain_steps(moves), "closing": out.closing}}
        if not req.canvas:   # the canvas is focus mode's alone
            for step in out.steps:
                step.draw, step.erase_marks = [], []
        log.info("%s all: %d step(s) for %d move(s)", LOG_TAG, len(out.steps), len(moves))
        number_steps(out.steps, moves)
        return {"result": out.model_dump(exclude={"error"})}
    if out.compare and req.scope in ("ask", "pair"):
        return {"compare": True}   # the client runs its Compare
    if out.show and req.present:
        # Shown on the view by the chat, not typed here: what was said, and the request for it.
        return {"reason": out.closing or SHOWING, "show": out.show}
    # The canvas is focus mode's alone.
    if not req.canvas:
        for step in out.steps:
            step.draw, step.erase_marks = [], []
    # An answer is judged, whatever the model sent with it: nothing is typed.
    answered = bool(req.scope == "ask" and req.last_said.strip() and out.answered)
    if answered:
        word = out.closing or " ".join(s.say for s in out.steps)
        return {"reason": word or NO_STEPS, "answered": True}
    if req.derivation.strip() and req.scope == "ask" and not _ASKS_FOR_CODE.search(req.request):
        # Let me code: the learner is coding. A remark or a question is answered in words: nothing is typed.
        for step in out.steps:
            step.code, step.draft, step.notice, step.clear = req.typed, "", "", False
    hinting = req.scope == "pair" and req.hint_level != "direct"
    if hinting and not out.steps and not out.closing:
        return {"quiet": True}   # nothing to say at this level: the learner carries on
    if not out.steps:
        # A fix with nothing to fix, or a question with nothing to type: the answer is all there is.
        if req.scope == "hunt" and (out.plan or out.closing):
            # A turn of talk: whether the bug is found now, and whether it was shown rather than found.
            return {"reason": "\n\n".join(filter(None, [out.plan, out.closing])), **({"complete": True} if out.complete else {}), **({"shown": True} if out.complete and out.needs_fix else {})}
        if req.scope in ("candidate", "think", "debug") and (out.plan or out.closing):
            # A turn of talk alone (the opening questions, a reaction): what the candidate said, as one reply.
            return {"reason": "\n\n".join(filter(None, [out.plan, out.closing])), **({"complete": True} if out.complete else {})}
        if req.scope in ("fix", "ask", "narrate", "pair") and out.closing:
            # Pairing's last word: whether the code is now done and right, for the editor to show.
            return {"reason": out.closing, **({"complete": True} if req.scope == "pair" and out.complete else {})}
        return {"reason": NOTHING_TO_FIX if req.scope == "fix" else NO_STEPS}
    if hinting:
        for step in out.steps:
            within_hint_level(step, req.hint_level, req.typed)
        # What only pointed or typed, and says nothing, is left with nothing to show once the level takes those away.
        out.steps = [s for s in out.steps if s.say or s.explain or s.code]
    elif req.scope == "pair":
        for step in out.steps:
            if step.code:
                code, rewritten = keep_their_lines(step.code, req.typed, set(step.erase))
                accepted = "\n".join([req.expected, *(a.code for a in req.alternatives)])
                step.code = only_starts(at_cursor(code, req.typed, req.cursor), req.typed, accepted, rewritten)
    log.info("%s %s: %d step(s)", LOG_TAG, req.scope, len(out.steps))
    return {"result": out.model_dump(exclude={"error"})}
