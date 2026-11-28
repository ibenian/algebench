"""The coach's signature: what it is told, and what it must answer.

Every input is ``str`` (see ``handlers/code_practice/handler.py``). The
``desc``s are prompt surface, written for the model.
"""
from __future__ import annotations

import dspy
from pydantic import BaseModel, ConfigDict, Field


class LineNote(BaseModel):
    """A remark on one line of what the learner typed."""

    model_config = ConfigDict(extra="ignore")

    line: int = Field(description="the line number in the learner's code, from 1")
    note: str = Field(description="one short sentence on what is wrong or missing on that line")


class Achievement(BaseModel):
    """A conceptual achievement in the learner's code, celebrated on the code itself (microfeedback)."""

    model_config = ConfigDict(extra="ignore")

    concept: str = Field(description="a short stable kebab-case name of the idea itself, independent of the "
                                     "learner's names or layout, e.g. 'sliding-window-invariant', 'complement-lookup'")
    message: str = Field(description="one short sentence naming what they achieved, specifically, e.g. "
                                     "'You established the sliding window invariant.'; never generic praise")
    line: int = Field(description="the line in the learner's typed code that shows it, from 1")
    end_line: int = Field(default=0, description="the last line, when the idea needs a second or third; else 0. "
                                                 "Never the whole function: the smallest piece that shows it")
    text: str = Field(default="", description="the exact piece of that line that shows it (an expression, a "
                                              "condition), copied from the typed code; empty for the whole line")
    importance: int = Field(default=1, description="1 a solid step, 2 an important one, 3 the key insight")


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

    `changes` is what the learner typed since your last review. On the first
    review, review everything typed. After that, review ONLY the changed lines,
    marked `+` in `typed`: `commentary` and `line_notes` are about them alone,
    in one or two sentences; never sum up the code as a whole. The rest was
    reviewed already, so don't praise, restate or re-check it; read it only
    for context (a changed line may fix or break what is around it). `score`
    still rates the whole section. When `changes` says nothing changed, the
    learner asked again: review the section as a whole.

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

    `achievements` is microfeedback: a brief celebration, on the learner's
    own code, of a real CONCEPTUAL achievement shown by what they just wrote
    (on a follow-up, by the + lines): an invariant established, a key
    relationship derived, a fitting data structure chosen, a critical
    operation done right, an edge case handled, an optimization made.
    EVERY key moment of the algorithm is an achievement, celebrated the
    moment its line is written, even when the line is short: creating the
    structure the algorithm turns on (`stack = []` in a monotonic stack, the
    map in a lookup, the window's bounds), the comparison or condition at
    its heart, the update that keeps its invariant (a pop, a push, a pointer
    move), the value it records, the case it must not miss. Ask: would
    someone teaching this algorithm point at this line and say "that's the
    idea"? Then it is one.
    Recognize the idea by meaning, wherever and however they wrote it: their
    names, signature, order or strategy may differ from the reference, and
    an equivalent way earns the same recognition. Each is ONE idea, named
    for what it is ("You kept the window free of repeats.", "You derived
    the complement goal - v."), never a summary of the whole solution ("You
    implemented the algorithm"): separate ideas are separate achievements.
    Point at THEIR code, at the smallest piece that shows it (a line or two
    of `typed`, and the exact expression or condition), never at the
    reference or at the whole function.
    Correcting a CONCEPTUAL mistake counts as much as getting it right first
    time, often more (the right index instead of the wrong one, the
    comparison turned the right way, the popped value kept because it is
    needed, a statement moved to where the logic needs it): they understood
    something. Never celebrate a typo, syntax or indentation-only fix, a
    rename, a reformat, or anything still wrong or only half right (a line
    you have a note on). `achieved` lists what was celebrated already: never again,
    nor the same idea under another name or written another way. Never name
    a part that isn't written yet. An achievement may be on any line just
    written, also one before `section` (the learner moves on to the next
    section as they finish a line), whatever the section's verdict. When a
    real one is there, celebrate it: don't hold it back. Only routine lines
    (a function header, a plain loop over the input, a return of the
    result) get []; at most three, the most meaningful first; don't fill a
    quota.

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
    no name or label inside. A participant's "Jumps in" (in its attitude) is
    a tendency, not a rule: it speaks when its role has something worth
    adding here, else stays quiet. Usually none or one remark; at most two,
    from different participants.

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
    changes: str = dspy.InputField(
        desc="what changed in the typed code since your last review, as + added and - removed lines; "
             "'first review' when there was none. After the first review, comment ONLY on these lines")
    name_issues: str = dspy.InputField(
        desc="names read but never defined in the typed code, by line (found by analysis); may be empty")
    missing: str = dspy.InputField(
        desc="reference lines of the section no typed line stands for yet, by line (found by analysis); may be empty")
    open_issues: str = dspy.InputField(
        desc="issues from your earlier reviews still open on untouched lines, by line; may be empty")
    achieved: str = dspy.InputField(
        desc="conceptual achievements already celebrated on this code, one per line as `concept: what was "
             "recognized`; never celebrate these again, however they are now written; may be empty")
    participants: str = dspy.InputField(
        desc="others invited into the session, one per line: `id: name (role): what they do` and their attitude, "
             "sometimes with a director's note; empty when none")
    notes: str = dspy.InputField(
        desc="the learner's new comments, by line (after the first review only those on changed lines): "
             "explanations or questions to you; may be empty")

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
    achievements: list[Achievement] = dspy.OutputField(
        desc="microfeedback: up to three NEW conceptual achievements shown by what they just wrote, each one idea "
             "on the line or two that show it (never a summary of the whole solution), the most meaningful first, "
             "as a JSON list; [] when the new lines are routine")
    remarks: list[Remark] = dspy.OutputField(
        desc="short lines invited participants say after your review, in their roles, as a JSON list; [] when "
             "`participants` is empty or none has something worth adding (usually none or one, at most two)")
    show: str = dspy.OutputField(
        desc="with the presenter on, and only for a real conceptual gap: a request in English to the AI chat "
             "to explain a concept by showing it on the scene or the scratchpad; empty almost always")


INPUT_FIELDS = tuple(CodePracticeSig.input_fields)
