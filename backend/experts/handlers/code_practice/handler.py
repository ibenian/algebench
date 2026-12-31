"""``POST /api/expert/code_practice``: a coach's review of code the learner typed.

Returns ``{"result": {score, verdict, commentary, direction, line_notes}}``, or
``{"reason": ...}`` when there is nothing to review or the coach failed. The
text match the learner sees as they type is measured on the client; this adds
the judgement by meaning that text alone can't give.
"""
from __future__ import annotations

import difflib
import logging
import re

from backend.experts.alternatives import alternatives_input, chosen
from backend.experts.modules.code_practice.intent import review_code
from backend.experts.registry import register_handler

from backend.experts.microfeedback import achieved_input, select_achievements, visual_input
from backend.experts.modules.code_practice.signature import LineHints, LineNote, Remark
from backend.experts.participants import brief, chip_in_cue, known, speaker

from .models import CodePracticeRequest
from .names import undefined_names

log = logging.getLogger(__name__)

LOG_TAG = "[code_practice]"
NOTHING_TYPED = "Type some code first, then ask for a review, or turn on hints for a start."


def _numbered(code: str, first: int = 1, marked: set[int] | None = None) -> str:
    """Numbered lines; with ``marked``, those lines carry ``+`` and the rest a space (a follow-up's focus)."""
    def mark(n: int) -> str:
        return "" if marked is None else ("+ " if n in marked else "  ")
    return "\n".join(f"{mark(first + i)}{first + i:>3} | {line}" for i, line in enumerate(code.split("\n")))


#: A comment: a line that is one (``# …``, ``// …``), or one after code, set off by a space.
_COMMENT = re.compile(r"(?:^|\s)(?:#|//)\s?(.*)$")


def learner_notes(typed: str, only: set[int] | None = None) -> str:
    """The learner's comments, one per line, with the line they are on: what they say to the coach.
    ``only``: just those lines (the ones changed since the last review, so an answered note isn't answered again)."""
    out = []
    for i, line in enumerate(typed.split("\n"), 1):
        if only is not None and i not in only:
            continue
        m = _COMMENT.search(line)
        if m and m.group(1).strip():
            out.append(f"line {i}: {m.group(1).strip()}")
    return "\n".join(out)


FIRST_REVIEW = "first review"
NOTHING_CHANGED = "nothing changed since your last review: review the section as a whole again"


def diff_lines(previous: str, typed: str) -> tuple[list[str], set[int]]:
    """The change since the last review as ``- line n: …`` / ``+ line n: …`` rows (whitespace-only lines
    left out, trailing spaces ignored), and the typed line numbers that are new or changed."""
    before = [t.rstrip() for t in previous.split("\n")]
    after = [t.rstrip() for t in typed.split("\n")]
    rows, added = [], set()
    for op, a1, a2, b1, b2 in difflib.SequenceMatcher(None, before, after, autojunk=False).get_opcodes():
        if op in ("replace", "delete"):
            rows += [f"- line {a1 + k + 1}: {t}" for k, t in enumerate(before[a1:a2]) if t.strip()]
        if op in ("replace", "insert"):
            for k, t in enumerate(after[b1:b2]):
                if t.strip():
                    rows.append(f"+ line {b1 + k + 1}: {t}")
                    added.add(b1 + k + 1)
    return rows, added


def carried_notes(previous: str | None, typed: str, notes) -> list[LineNote]:
    """The last review's notes still open: on lines unchanged since, renumbered to where those lines are now.
    A note on a changed line is dropped: that line is reviewed afresh."""
    if previous is None or not notes:
        return []
    before = [t.rstrip() for t in previous.split("\n")]
    after = [t.rstrip() for t in typed.split("\n")]
    moved = {}
    for op, a1, a2, b1, _ in difflib.SequenceMatcher(None, before, after, autojunk=False).get_opcodes():
        if op == "equal":
            moved.update({a1 + k + 1: b1 + k + 1 for k in range(a2 - a1)})
    return [LineNote(line=moved[n.line], note=n.note) for n in notes if n.line in moved]


def changes_since(previous: str | None, typed: str) -> str:
    """What changed since the last review, in the typed code's own line numbers."""
    if previous is None:
        return FIRST_REVIEW
    rows, _ = diff_lines(previous, typed)
    return "\n".join(rows) or NOTHING_CHANGED


def changed_lines(previous: str | None, typed: str) -> set[int] | None:
    """The typed lines a follow-up review is about; None when the review covers everything (the first,
    or a re-check with nothing changed)."""
    if previous is None:
        return None
    rows, added = diff_lines(previous, typed)
    return added if rows else None


def is_pseudocode(language: str) -> bool:
    """Structured English pseudocode (docs/pseudocode-language.md), a proof text too: the learner writes it in their own words."""
    return language.strip().lower() in ("pseudocode", "pseudo") or is_proof(language)


def is_proof(language: str) -> bool:
    """A proof text (src/proof-text.ts): a proof told in plain lines."""
    return language.strip().lower() == "proof"


#: With alternatives, how alike the text is to `expected` says nothing, and must not pull the choice towards it.
ANY_SOLUTION = "not measured: theirs may be any accepted solution, so judge by reading it"


PSEUDOCODE_NOTE = (
    "PSEUDOCODE EXERCISE: `expected` is structured English pseudocode, not a programming language, and the learner "
    "is writing the same mechanism IN THEIR OWN WORDS. Judge meaning only. Their sentences, line breaks, names and "
    "order of independent steps may all differ from the reference; one of their lines may cover several reference "
    "lines, or several of theirs one. \"Go through all requests and see whether each user is over the limit\" is "
    "the same as \"For each incoming request: / Check whether the user exceeded the limit\". Never ask for the "
    "reference's wording, capitals, keywords, colons, indentation or symbols (←, ≥): there is no syntax to get "
    "wrong. What counts as missing or wrong is BEHAVIOUR: a step, a decision or a case of the reference that their "
    "text does not say (or says differently, so the system would behave differently), or an order that changes "
    "what happens. Name such a gap by what the system would do wrong, not by the reference line. It is correct "
    "and complete when every behaviour of the reference is said.")

PROOF_NOTE = (
    "PROOF EXERCISE: `expected` is a mathematical proof told in plain text, and the learner is writing the same proof IN "
    "THEIR OWN WORDS. Judge the argument only. Their sentences, line breaks, names and symbols may all differ from the "
    "reference (`<=`, `≤` and \"at most\" are the same); one of their lines may cover several reference lines, or several of "
    "theirs one. Never ask for the reference's wording, notation, indentation, `∎` or remarks, nor for its list of what the variables "
    "stand for (`Where:`): a name only has to be clear where they use it. What counts as missing or wrong is "
    "REASONING: an assumption, a case, a step or the reason it holds that the argument needs and their text does not "
    "say; a claim that is false, or does not follow from what they have said; assuming what is to be proved; an order in which "
    "something is used before it is known. Name such a gap by what is left unjustified, not by the reference line. "
    "Another valid way to justify a step is right. It is correct and complete when the claim follows from what they wrote.")


def prose_note(language: str) -> str:
    """How what is written in the learner's own words is judged: a proof by its argument, pseudocode by its behaviour."""
    return PROOF_NOTE if is_proof(language) else PSEUDOCODE_NOTE


def missing_lines(req: CodePracticeRequest) -> list[tuple[int, str]]:
    """The reference lines of the section (or the whole block) that no typed line stands for, by the client's
    match: ``(file line, text)``. Blank and comment lines aside. Code still missing them is not finished."""
    lines = req.expected.split("\n")
    a, b = req.first_line, req.first_line + len(lines) - 1
    if req.section:
        a, b = max(a, req.section.start), min(b, req.section.end)
    if is_pseudocode(req.language) or req.alternatives:
        # Own words, or maybe another solution: no reference line is "missing" by its text; the coach reads for meaning.
        return []
    covered = {m.reference for m in req.match if m.reference}
    return [(n, lines[n - req.first_line].strip()) for n in range(a, b + 1)
            if n not in covered and lines[n - req.first_line].strip()
            and not lines[n - req.first_line].lstrip().startswith(("#", "//"))]


#: Only a name, or names assigned to one another: `left`, `left = best`.
_BARE_NAME = re.compile(r"\s*\w+(\s*=\s*\w+)*\s*$")


def name_issues(req: CodePracticeRequest) -> list[tuple[int, str]]:
    """Names the typed code reads but never defines, which no accepted solution leaves undefined either."""
    found = undefined_names(req.typed, req.expected, req.language, [a.code for a in req.alternatives])
    if req.cursor is None or req.cursor > len(lines := req.typed.split("\n")) or not _BARE_NAME.match(lines[req.cursor - 1]):
        return found
    return [(line, msg) for line, msg in found if line != req.cursor]   # the start of an assignment, still being typed


#: At most this many participants' remarks after a review, each this long.
MAX_REMARKS = 2
MAX_REMARK_CHARS = 300


def cast_inputs(req: CodePracticeRequest) -> str:
    """The invited participants for the coach, and now and then a nudge for one to add a remark; empty when none."""
    if not known(req.participants):
        return ""
    heard = [" ".join(h.split())[:400] for h in req.heard if h.strip()]
    said = ("Already said by them on this code (never again, by the same voice or another, nor the same idea in other "
            "words; build on it or say something new):\n" + "\n".join(heard)) if heard else ""
    return "\n".join(filter(None, [brief(req.participants), said,
                                   chip_in_cue(req.participants, as_what="a remark, its id as `speaker`")]))


def select_remarks(found: list[Remark], req: CodePracticeRequest) -> list[Remark]:
    """The participants' remarks kept: by an invited participant (each one once), something said, at most ``MAX_REMARKS``."""
    ids, kept, spoke = {p.id for p in known(req.participants)}, [], set()
    for r in found:
        who, say = speaker(r.speaker, ids), " ".join(r.say.split())
        if not who or who in spoke or not say:
            continue
        spoke.add(who)
        kept.append(Remark(speaker=who, say=say[:MAX_REMARK_CHARS]))
    return kept[:MAX_REMARKS]


#: Timed hints: at most this many for a line, each this long, on at most this many lines.
HINT_LEVELS = 3
MAX_HINT_CHARS = 600
MAX_HINTED_LINES = 6


def cursor_input(req: CodePracticeRequest) -> str:
    """Where the learner is, and what they were hinted at there; empty when no hints are wanted."""
    if req.cursor is None:
        return ""
    lines = req.typed.split("\n")
    text = lines[req.cursor - 1] if req.cursor <= len(lines) else ""
    return "\n".join([f"line {req.cursor}" + (f": {text}" if text.strip() else ", still empty"),
                      *(f"heard already: {' '.join(g.split())}" for g in req.given if g.strip())])


def select_hints(found: list[LineHints], req: CodePracticeRequest) -> list[LineHints]:
    """The hints kept, once a line. Those for the next step belong to the empty line the learner is on, whichever
    empty line (or the one after the last) the model put them on."""
    if req.cursor is None:
        return []
    lines = req.typed.split("\n")

    def empty(n: int) -> bool:
        return n > len(lines) or not lines[n - 1].strip()
    kept: dict[int, LineHints] = {}
    for h in found:
        hints = [text[:MAX_HINT_CHARS] for text in (" ".join(t.split()) for t in h.hints) if text][:HINT_LEVELS]
        line = req.cursor if empty(h.line) and empty(req.cursor) else h.line
        if hints and 1 <= line <= len(lines) + 1:
            kept.setdefault(line, LineHints(line=line, hints=hints))
    return list(kept.values())[:MAX_HINTED_LINES]


def render_inputs(req: CodePracticeRequest) -> dict:
    """The coach's inputs, all ``str``, in the reference file's own line numbers."""
    lines = req.expected.split("\n")
    section = ""
    if req.section:
        s = req.section
        a, b = max(s.start, req.first_line), min(s.end, req.first_line + len(lines) - 1)
        body = _numbered("\n".join(lines[a - req.first_line:b - req.first_line + 1]), a) if a <= b else ""
        section = f"title: {s.title}\n" + (f"hint: {s.hint}\n" if s.hint else "") + f"lines {s.start}-{s.end}:\n{body}"
    if req.derivation.strip():
        # Let me code: the review follows the derivation the learner is working through, not a write-from-scratch.
        section = "\n\n".join(filter(None, [section, (
            "DERIVATION EXERCISE: the learner did not start from an empty editor. It began with the derivation's "
            "SOURCE, and they are editing it into `expected` (the TARGET) along the steps below. Lines of the source "
            "that are still there are their starting point, not mistakes. Judge progress by derivation step: say "
            "which step they are on, and with hints on, guide only the next step (for a LEAP, lead them to its "
            "insight before the change).\n" + req.derivation.strip())]))
    if is_pseudocode(req.language):
        section = "\n\n".join(filter(None, [section, prose_note(req.language)]))
    match = "" if is_pseudocode(req.language) or req.alternatives else "\n".join(
        f"typed line {m.typed}: " + (f"{m.score}% like reference line {m.reference}" if m.reference else "no matching reference line")
        for m in req.match)
    return {
        "language": req.language or "unknown",
        "expected": _numbered(req.expected, req.first_line),
        "section": section,
        "typed": _numbered(req.typed, marked=changed_lines(req.previous, req.typed)),
        "match": match or ("not measured: it is compared by meaning" if is_pseudocode(req.language)
                           else ANY_SOLUTION if req.alternatives else "not measured"),
        "attempts": str(req.attempts),
        "hints": "on" if req.hints else "off",
        "cursor": cursor_input(req),
        "presenter": "on" if req.present else "off",
        "notes": learner_notes(req.typed, changed_lines(req.previous, req.typed)),
        "changes": changes_since(req.previous, req.typed),
        "name_issues": "\n".join(f"line {line}: {msg}" for line, msg in name_issues(req)),
        "missing": ANY_SOLUTION if req.alternatives and not is_pseudocode(req.language)
                   else "\n".join(f"line {n}: {text}" for n, text in missing_lines(req)),
        "open_issues": "\n".join(f"line {n.line}: {n.note}" for n in carried_notes(req.previous, req.typed, req.open_notes)),
        "participants": "\n".join(filter(None, [cast_inputs(req), req.team_note()])),
        "achieved": achieved_input(req.achieved),
        "visual": visual_input(req.visual),
    }


@register_handler("code_practice", request_model=CodePracticeRequest, speaks=True)
def code_practice(req: CodePracticeRequest) -> dict:
    if not req.typed.strip() and not req.hints:
        return {"reason": NOTHING_TYPED}
    inputs = render_inputs(req)
    if req.alternatives:
        inputs["alternatives"] = alternatives_input(req.alternatives, _numbered, req.solution)
    review = review_code(**inputs)
    if review.error:
        return {"reason": review.error}
    if review.compare and inputs["notes"]:
        return {"compare": True}   # the client runs its Compare
    if not inputs["notes"]:
        # No new note: comments already answered are not answered again.
        review.reply = ""
    focus = changed_lines(req.previous, req.typed)
    if focus is not None:
        # A follow-up is about what changed: remarks on lines already reviewed are dropped, and the issues
        # still open there are carried over (kept on their lines, hinted at in `reminder`).
        # A name left undefined breaks its line wherever the change was (a parameter renamed above it).
        broken = {line for line, _ in name_issues(req)}
        fresh = [n for n in review.line_notes if n.line in focus or n.line in broken]
        still = [n for n in carried_notes(req.previous, req.typed, req.open_notes) if n.line not in focus and n.line not in broken
                 and n.line not in review.settled]
        # A bug the earlier reviews missed counts wherever it is, once per line.
        noted, last = {n.line for n in fresh + still}, len(req.typed.split("\n"))
        fresh += [n for n in {n.line: n for n in review.overlooked}.values() if n.line not in noted and 1 <= n.line <= last]
        # The whole block judged written and correct, with nothing new to say: the issues carried from before were
        # seen (they are in `open_issues`) and are resolved, though their own lines didn't change (a fix on the line
        # above settles a note on the line below). Kept, they would hold the code back from complete.
        if review.complete and not fresh and not review.overlooked:
            still = []
        review.line_notes = sorted(fresh + still, key=lambda n: n.line)
    if not inputs["open_issues"]:
        review.reminder = ""
    if review.line_notes or (missing_lines(req) and req.match):
        # A line still to write, or one with a bug, in this section or another: not correct, nor 100, however right the rest is.
        review.score = min(review.score, 90)
        if review.verdict == "correct":
            review.verdict = "close"
    review.remarks = select_remarks(review.remarks, req)
    review.line_hints = select_hints(review.line_hints, req)
    # Complete means nothing is wrong anywhere: a review with a note open on any line isn't.
    review.complete = review.complete and not review.line_notes
    # A line the review has a note on is still wrong; a follow-up celebrates only what changed. The verdict is not a
    # gate: it judges the focused section, and the line just finished may be in the one before it.
    review.achievements = select_achievements(review.achievements, req.typed, req.achieved,
                                              {n.line for n in review.line_notes}, focus, req.visual)
    if not req.present:
        # No presenter to show it: the coach explains in words.
        review.show = ""
    if not req.hints:
        # Asked for no guidance: what to write next is never shown, whatever the model said.
        review.direction = ""
    log.info("%s %s: %d%% (%s), %d note(s), %d achievement(s), %d remark(s), hints on lines %s%s", LOG_TAG, req.section.title if req.section else "whole block",
             review.score, review.verdict, len(review.line_notes), len(review.achievements), len(review.remarks),
             [h.line for h in review.line_hints],
             ", complete" if review.complete else "")
    for a in review.achievements:
        if a.visual_cue or a.next_cue:
            log.info("%s   %s %s", LOG_TAG, "👁" if a.visual_cue else "💡 next:", a.visual_cue or a.next_cue)
            continue
        log.info("%s   ✦ [%d] %s (line %d%s%s): %s", LOG_TAG, a.importance, a.concept, a.line,
                 f"-{a.end_line}" if a.end_line else "", f", {a.text!r}" if a.text else "", a.message)
    for r in review.remarks:
        log.info("%s   💬 %s: %s", LOG_TAG, r.speaker, r.say)
    review.reference = chosen(review.reference, req.alternatives)[0]
    return {"result": review.model_dump(exclude={"error", "compare", "settled", "overlooked"} | (set() if req.alternatives else {"reference"})
                                        | (set() if req.cursor is not None else {"line_hints"}))}
