"""The signature of the judge of what finished code shows. Every input is ``str`` (see ``handlers/code_progress/handler.py``)."""
from __future__ import annotations

import dspy


class CodeProgressSig(dspy.Signature):
    """A learner is writing a function from memory, part by part, and has just finished the part(s) in `part`, correctly.
    `concepts` lists what the lesson teaches at this point (0 steps away) and the concepts around it in the Knowledge
    Graph. Decide which of them writing THIS part is evidence of, and how much, so that the learner's progress on each
    can move by it.

    - A concept counts only if someone who didn't understand it could hardly have written this part. Being related to
      it, near it in the graph, or a prerequisite in general is not enough. Most of the list usually gets nothing.
    - `amount` is how much of a full demonstration of the concept this part is, 1 to 100. The whole function is a full
      demonstration (100) of the problem it solves and of its main technique; a part of it is only its share, so that
      all the parts of the function together come to about 100: more for the part that carries the idea, little for
      set-up or for returning the result. A tool it merely uses, such as a data structure, gets a small amount.
    - Judge by what the code does, in their own names or another right way of writing it. How much help they had is
      counted elsewhere: leave it out."""

    language: str = dspy.InputField(desc="the programming language")
    function: str = dspy.InputField(desc="the whole function as the lesson has it, with line numbers")
    part: str = dspy.InputField(desc="the part(s) just finished: title and lines of `function`, and how many parts it has")
    typed: str = dspy.InputField(desc="the learner's own code so far")
    concepts: str = dspy.InputField(desc="one a line: id | name | kind | steps away in the graph")

    moves: list[dict] = dspy.OutputField(desc='JSON list of {"concept": an id from `concepts`, "amount": 1-100}, only those that count; [] if none')


FIELDS = tuple(CodeProgressSig.input_fields)
