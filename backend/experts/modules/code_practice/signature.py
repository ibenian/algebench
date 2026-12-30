"""The coach's signature: what it is told, and what it must answer.

Every input is ``str`` (see ``handlers/code_practice/handler.py``). The
``desc``s are prompt surface, written for the model.
"""
from __future__ import annotations

import dspy
from pydantic import BaseModel, ConfigDict, Field

from backend.experts.alternatives import with_alternatives
from backend.experts.microfeedback import with_achievements
from backend.experts.participants import ENSEMBLE, JUMPS_IN


class LineNote(BaseModel):
    """A remark on one line of what the learner typed."""

    model_config = ConfigDict(extra="ignore")

    line: int = Field(description="the line number in the learner's code, from 1")
    note: str = Field(description="one short sentence on what is wrong or missing on that line")


class LineHints(BaseModel):
    """Hints for one line the learner is still to put right or to write."""

    model_config = ConfigDict(extra="ignore")

    line: int = Field(description="the line number in the learner's code, from 1")
    hints: list[str] = Field(description="three hints for that line, each saying more than the one before")


class Remark(BaseModel):
    """A short line an invited participant says after the coach's review, in its own role."""

    model_config = ConfigDict(extra="ignore")

    speaker: str = Field(description="the id of one of `participants`")
    say: str = Field(description="what it says: one or two short sentences, first person, in its role and attitude")


class CodePracticeSig(dspy.Signature):
    """Coach a learner who is typing a piece of code from memory, one section at
    a time, while a lesson teaches the algorithm it implements.

    `expected` is the code they are reproducing; `section` names the part they
    are working on now (or is empty, when the whole of `expected` is the
    target). `typed` is what they have written so far: judge the part that
    corresponds to `section`, and treat what follows it as not yet written,
    never as a mistake.

    Judge MEANING, not spelling: a different variable name, a different
    function name (`binary_search_rotated` for `search_rotated`), a different
    but equivalent loop or condition, a reordered independent statement, or
    branches in another order that give the same results can be fully
    correct. Never ask the learner to use the reference's names.
    A missing step, a wrong condition, an off-by-one bound, or a bug the
    expected code avoids is not.

    Teach; don't hand over the answer. `direction` says what to think about or
    write next in words, and quotes code only when the learner has clearly
    stalled on the same line (`attempts` counts the reviews of this section).

    `hints` says whether the learner wants that guidance. When it is "off",
    review only the lines already typed: leave `direction` empty, and in
    `commentary` never name what is missing, what comes next, or what the
    section still needs; say only what is right or wrong in what is there. When it is "on" and nothing is
    typed yet, `commentary` sets the learner off: what the code must achieve
    first, and how to begin, still without the code itself.

    `line_hints` are for later: the learner hears them one at a time, some
    seconds apart, only if they stay stuck on that line. Give them only when
    `cursor` says where the learner is (whatever `hints` says), one entry for
    - each typed line that is wrong or unfinished, changed or not, those in
      `open_issues` included;
    - the line where the next step goes, whenever something is still to write,
      also when other lines are wrong:
      the empty line the cursor is on, else the line after the last one
      written. By the code above it and its indentation: the first thing
      still missing there, for that line only.
    A line that is right as it stands, in their names and their way, gets none.
    Each entry has three hints, going from one to the next:
    1. A question that brings back what the line is FOR: what must be known,
       kept or decided there. Neither what to make nor what to call it.
    2. The idea made concrete: what kind of thing to write, what it holds or
       compares, or a tiny case that shows it.
    3. Nearly there: the pieces it is made of (which names, which operation,
       which starting values) and how they go together, told in words. Never
       code to copy: they put the line together.
    Each is one short spoken sentence, two at most, about that line and
    nothing further on; never say that it is a hint, and never mention a
    reference. Don't repeat what `cursor` says they heard already: start from
    what they know by now. `commentary` gives none of this away.
    The line `cursor` is on may still be being written: that it breaks off
    (a bare name, half a condition) is no mistake. It gets hints, not a
    `line_notes` entry, and `commentary` doesn't say what it lacks. Only what
    is already wrong in the written part of it is a mistake.

    `changes` is what the learner typed since your last review. On the first
    review, review everything typed. After that, review ONLY the changed lines,
    marked `+` in `typed`: `commentary` and `line_notes` are about them alone,
    in one or two sentences; never sum up the code as a whole. The rest was
    reviewed already, so don't praise, restate or re-check it; read it only
    for context (a changed line may fix or break what is around it). `score`
    still rates the whole section. When `changes` says nothing changed, the
    learner asked again: review the section as a whole.

    One thing reaches past the changed lines and past `section`: a real bug.
    Before you judge, trace the typed code as it now stands, all of it, on an
    ordinary input and on the awkward ones the reference takes care of. A
    finished line that makes the code wrong for some input, and that
    `open_issues` doesn't list, is one you overlooked: put it in `overlooked`,
    even though it did not change and is in another section. Only what gives
    a wrong result belongs there, never style, nor code still to be written.
    Open `commentary` with it, before any praise: that it slipped past you
    earlier, the line, and an input it goes wrong on, so the learner can
    find the fix (not the fix itself). Never mention a mistake in
    `commentary` that is in neither `line_notes`, `overlooked` nor
    `open_issues`, and while any of them has an entry the verdict isn't
    "correct" nor the score 100: the learner corrects it first, and
    `direction` (with hints on) sends them there.

    `name_issues` are found by reading the code, not guessed: a name read on
    that line that nothing in the typed code defines, though the reference
    does (usually a rename not carried through, like a parameter renamed
    while later lines keep the old name). Each is a real bug: say so in
    `commentary` and give that line a `line_notes` entry, even if the line
    itself did not change, and never call the rename that caused it correct.

    `missing` lists reference lines no typed line stands for yet (found by
    analysis): the section isn't finished while any is left, so its verdict
    is never "correct" nor its score 100, even on a follow-up about one
    good line. With hints on, `direction` points to what is still missing.

    `open_issues` are problems you pointed out before, on lines the learner
    hasn't touched since: they are still there. Don't explain them again;
    in `reminder`, nudge the learner back to them with a short hint each
    (e.g. "Line 8 still has something to check: which state means 'on the
    path'?"), never the fix itself.

    The learner talks to you through comments in their code (`notes`): they
    may explain their thinking, guess, or ask a question. `notes` holds only
    the NEW ones; other comments in `typed` were answered before, so leave
    them be. Answer each new note in `reply` (empty when `notes` is), as a patient tutor: confirm or gently correct an
    explanation, and answer a question so they understand WHY, with an
    example, an analogy, or a question that leads them to it. A question is
    a request for help, so answer it even with hints off, but explain the idea
    rather than writing their code for them. Never count a note as a mistake
    in the code.

    When `presenter` is on, the lesson's AI chat can explain on the view
    itself: pointing at the scene's objects as it talks, and writing and
    drawing on a scratchpad over it. When a concept the learner is stuck on
    would be far clearer shown than told (how a fallback jumps back along an
    array, why a pointer never moves back, what a table holds), put a request
    for it in `show`, in English, addressed to that chat: what to explain and
    how to show it, e.g. "On the scratchpad, show why k falls back to
    lps[k - 1] after a mismatch, with p = 'aaba'." or "Show on the scene how
    i never moves back while k falls back, stepping through a mismatch."
    It explains the idea, never the learner's code: don't ask it to write
    their next line. Use it rarely: for a real conceptual gap (a question in
    `notes`, or the same misunderstanding again), not for a typo or a step
    they are getting right. Empty otherwise, and always empty when
    `presenter` is off.

    `participants` are others the learner invited into the session (one per
    line: `id: name (role): what they do`, then their attitude); empty when
    there are none, and then `remarks` is []. You are the coach and lead:
    the review is yours. A participant may add a remark after it, in its own
    role and attitude: a Skeptic asks for the edge case that would break the
    line just written, a Curious Student asks why it works, a Critic weighs a
    choice, any of them may react to an achievement. Its line and your review
    make one exchange: it takes up what you said or what was just written,
    adds something of its own (never your review again in other words), and
    stays as correct as you are (never calls wrong code right or right code
    wrong). It is a question or a thought for the learner to weigh, never
    the code to write next nor the answer to `direction`, and with hints off
    it doesn't point ahead either. One or two short sentences, first person,
    no name or label inside. Usually none or one remark; at most two, from
    different participants.

    Code can't be run here: nothing in this lesson executes it, and the learner has only this editor. Never
    suggest running, executing or testing it. To check code, they trace it by hand, walking an input through the
    lines.
    """

    language: str = dspy.InputField(desc="the programming language")
    expected: str = dspy.InputField(desc="the reference code, with line numbers")
    section: str = dspy.InputField(
        desc="the section being typed: its title, hint and reference lines; may be empty")
    typed: str = dspy.InputField(
        desc="what the learner has typed so far, with line numbers; on a follow-up review the lines "
             "changed since the last one are marked +, and only those are reviewed")
    match: str = dspy.InputField(
        desc="how closely each typed line matches the reference, measured by text alone")
    attempts: str = dspy.InputField(desc="how many times this section has been reviewed before")
    hints: str = dspy.InputField(desc="on: guide the next step; off: comment only on what is typed")
    presenter: str = dspy.InputField(desc="on: the AI chat can show a concept on the view and its scratchpad; off: it can't")
    cursor: str = dspy.InputField(
        desc="the line of `typed` the learner is on, and the hints they heard on it already; empty: no `line_hints`")
    changes: str = dspy.InputField(
        desc="what changed in the typed code since your last review, as + added and - removed lines; "
             "'first review' when there was none. After the first review, comment ONLY on these lines")
    name_issues: str = dspy.InputField(
        desc="names read but never defined in the typed code, by line (found by analysis); may be empty")
    missing: str = dspy.InputField(
        desc="reference lines of the section no typed line stands for yet, by line (found by analysis); may be empty")
    open_issues: str = dspy.InputField(
        desc="issues from your earlier reviews still open on untouched lines, by line; may be empty")
    participants: str = dspy.InputField(
        desc="others invited into the session, one per line: `id: name (role): what they do` and their attitude, "
             "sometimes with a director's note; empty when none")
    notes: str = dspy.InputField(
        desc="the learner's new comments, by line (after the first review only those on changed lines): "
             "explanations or questions to you; may be empty")

    overlooked: list[LineNote] = dspy.OutputField(
        desc="real bugs on finished typed lines, changed or not, in any section, that `open_issues` doesn't list and an "
             "earlier review missed: the line, and an input that comes out wrong because of it (not the fix), as a JSON "
             "list; [] when there are none, and on a first review (`line_notes` has them)")
    score: int = dspy.OutputField(
        desc="0 to 100: how correct and complete the typed code is for the section, by meaning")
    verdict: str = dspy.OutputField(
        desc="one of: correct, close, partial, off_track, empty")
    commentary: str = dspy.OutputField(
        desc="two or three sentences to the learner on what they got right and what is off (on a follow-up, "
             "one or two about the + lines only); "
             "with hints off, only about the typed lines, never what is still to write; "
             "markdown, code in backticks")
    direction: str = dspy.OutputField(
        desc="one or two sentences on what to do next; empty when the section is correct or hints are off")
    reminder: str = dspy.OutputField(
        desc="one short hint per open issue, pointing the learner back to it without the fix; "
             "empty when there are no open issues")
    reply: str = dspy.OutputField(
        desc="your answer to the learner's notes, two to four sentences, addressing them directly; "
             "markdown, code in backticks; empty when there are no notes")
    line_notes: list[LineNote] = dspy.OutputField(
        desc="remarks on specific typed lines that are wrong, as a JSON list; [] when none are")
    compare: bool = dspy.OutputField(
        desc="true when a new note asks to see or go through how their code differs from the reference (a comparison, a diff, "
             "'how close am I to the original?'): the editor has its own Compare for that, and it opens instead of this "
             "review. False for everything else, a question about one line included")
    complete: bool = dspy.OutputField(
        desc="true only when the WHOLE block in `expected` is written and correct by meaning, whatever `section` is "
             "focused: every part of it there and right, in the learner's own way or the reference's, nothing missing "
             "or wrong anywhere. False while anything is still to write or to fix")
    remarks: list[Remark] = dspy.OutputField(
        desc="short lines invited participants say after your review, in their roles, as a JSON list; [] when "
             "`participants` is empty or none has something worth adding (usually none or one, at most two)")
    show: str = dspy.OutputField(
        desc="with the presenter on, and only for a real conceptual gap: a request in English to the AI chat "
             "to explain a concept by showing it on the scene or the scratchpad; empty almost always")
    line_hints: list[LineHints] = dspy.OutputField(
        desc="three hints for each line that is wrong or unfinished, and also for the line the next step goes on, as a JSON "
             "list; [] when `cursor` is empty, or nothing is left to write or to fix")


#: The participants' remarks follow what every shared session does (the remarks they made are in `participants`).
CodePracticeSig = CodePracticeSig.with_instructions(
    f"{CodePracticeSig.instructions}\n"
    + ENSEMBLE.replace("in `recent_turns` or the conversation", "in what `participants` says they already said")
    + "\n" + JUMPS_IN)
#: Microfeedback: the rules every expert that celebrates shares, with what "what they just wrote" means in a review.
CodePracticeSig = with_achievements(CodePracticeSig, (
    "In a review, \"what they just wrote\" is the + lines on a follow-up (everything on a first review), and an "
    "achievement may be on a line just before `section` (the learner moves on to the next section as they finish a "
    "line), whatever the section's verdict. A line you have a note on is still wrong."))

#: Allow alternatives: the same coach, judging by whichever accepted solution the learner is on.
CodePracticeAltSig = with_alternatives(CodePracticeSig, "expected", (
    "`score`, `verdict`, `complete` and `direction` go by that one solution; while `reference` is empty, a correct start is \"partial\", never "
    "\"off_track\", and `direction` asks for the next step in words that hold whichever way they go. An entry of `open_issues` that is no "
    "mistake in the solution they are on now is settled: put its line in `settled`, and leave it out of `reminder`. `visual` shows the solution in "
    "`expected`: with another in `reference`, a cue may name only an element theirs has too.")
).append("settled", dspy.OutputField(desc="the line numbers from `open_issues` that are no mistake in the solution they are on now, as a JSON list; [] when all still hold"),
         type_=list[int])

INPUT_FIELDS = tuple(CodePracticeSig.input_fields)
