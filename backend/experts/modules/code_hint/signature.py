"""The hint writer's signature. Every input is ``str`` (see ``handlers/code_hint/handler.py``)."""
from __future__ import annotations

import dspy


class CodeHintSig(dspy.Signature):
    """A learner is typing a piece of code from memory while a lesson teaches the algorithm it implements. They have
    paused on one line. Write three hints for THAT line, spoken to them one at a time, some seconds apart, for as long
    as they stay stuck; each is heard after the ones before it, so it goes on from them and says clearly more.

    First see, in `state`, what the line still needs, judging by meaning, not by the reference's wording: their own
    names, and another way to write the same thing, are right.
    - "empty": what comes next there, going by the code above it and its indentation: the first thing the reference
      does that theirs does not yet. A step the reference spreads over several lines is hinted at for this line only.
    - "unfinished": what is still missing on it.
    - "wrong": what is wrong with it. `notes` may say what the coach found.
    - "done": the line is right as it stands, or it is empty and nothing more belongs there. Then there are no hints.

    The hints:
    1. A question that brings back what the line is FOR: what must be known, kept or decided at this point for the code
       to go on. It leaves the answer to them: neither what to make nor what to call it.
    2. The idea made concrete: what kind of thing to write, what it holds or compares, or a tiny case that shows it.
    3. Nearly there: the pieces it is made of (which names, which operation, which starting values) and how they go
       together, in words. Still not the line written out: they write it.

    Each is one short spoken sentence, two at most, in plain warm words, about this line and nothing further on. Don't
    say that it is a hint, which one it is, or that they are stuck or slow. Never read out a line of the reference, nor
    mention that there is one. `given` are hints they had on this line before they typed on: don't repeat them; start
    from what they know by now. Code can't be run here: never suggest running or testing it."""

    language: str = dspy.InputField(desc="the programming language")
    expected: str = dspy.InputField(desc="the reference code, with line numbers; the learner doesn't see it")
    section: str = dspy.InputField(desc="the section they are on: its title, hint and reference lines; may be empty")
    typed: str = dspy.InputField(desc="the learner's editor now, with its own line numbers")
    line: str = dspy.InputField(desc="the line of `typed` they are on, with its indentation: what the hints are for")
    notes: str = dspy.InputField(desc="what the coach found wrong on the line, and what else to know; may be empty")
    given: str = dspy.InputField(desc="hints already given on this line, in order; may be empty")
    manner: str = dspy.InputField(desc="how you speak; may be empty")

    state: str = dspy.OutputField(desc='"empty", "unfinished", "wrong" or "done"')
    hints: list[str] = dspy.OutputField(desc="the three hints, in order, as a JSON list of strings; [] when `state` is \"done\"")


FIELDS = tuple(CodeHintSig.input_fields)
