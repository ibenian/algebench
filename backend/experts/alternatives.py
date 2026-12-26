"""Allow alternatives: the other accepted solutions to the problem a learner is writing. The lesson says which they are
(``codeFiles[].alternatives``); the client sends each one's reference text, and the ``solution`` theirs was last
recognised as. Nothing is kept here between calls.

Two kinds of expert take them, each as a signature of its own, so without them it is asked exactly what it always was:

- those that JUDGE their work against a reference (the review, Compare; ``with_alternatives``) choose the solution it fits
  and answer with it (``reference``);
- those that HELP with it (Help me, pairing, the quiz; ``with_solutions``) work towards the one already recognised, which
  ``follow`` puts in the place of ``expected``.
"""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

MAX_ALTERNATIVES = 8
#: ``reference`` when the text the exercise started from fits best.
EXPECTED = "expected"


class Alternative(BaseModel):
    """Another accepted solution, as the lesson's group names it."""
    model_config = ConfigDict(extra="forbid")

    #: The client's id for it, given back as ``reference``.
    id: str = Field(min_length=1, max_length=300)
    label: str = Field(default="", max_length=200)
    approach: str = Field(default="", max_length=600)
    code: str = Field(min_length=1, max_length=12_000)
    #: "program": the learner writes pseudocode, and this one's isn't there (still being written, or it failed), so
    #: ``code`` is its program instead. It is accepted all the same.
    form: Literal["same", "program"] = "same"


def _name(k: int) -> str:
    return f"A{k}"


#: Said over an alternative given as its program.
AS_PROGRAM = ("(Its pseudocode is not available, so this is its program. It is accepted as much as the rest: pseudocode that does what this "
              "program does, in the same way, follows it. Not looking like code, or leaving out its plumbing, is no fault.)")
#: Said after them, when theirs was recognised before.
RECOGNISED = ("Recognised before: {name}. Theirs stays that one for as long as the text still fits it; name another only when they have plainly "
              "moved to another approach.")


def alternatives_input(alternatives: list[Alternative], numbered, solution: str = "") -> str:
    """The others for the model, each under a short name of its own (A1, A2, …), its lines numbered from 1; last, the
    ``solution`` (the client's id) theirs was recognised as before, if any."""
    known = EXPECTED if solution == EXPECTED else next((_name(k) for k, a in enumerate(alternatives, 1) if a.id == solution), "")
    return "\n\n".join(["\n".join(filter(None, [f"=== {_name(k)}: {a.label or 'another solution'}", AS_PROGRAM if a.form == "program" else "",
                                                a.approach, numbered(a.code)]))
                        for k, a in enumerate(alternatives, 1)] + ([RECOGNISED.format(name=known)] if known else []))


def chosen(reference: str, alternatives: list[Alternative]) -> tuple[str, Alternative | None]:
    """The model's ``reference`` as the client reads it: an alternative's id with the alternative, ``expected``, or empty
    while the text fits several (or the model named none)."""
    name = str(reference or "").strip().strip('"`').casefold()
    for k, a in enumerate(alternatives, 1):
        if name == _name(k).casefold():
            return a.id, a
    return (EXPECTED if name == EXPECTED else ""), None


RULES = """ALTERNATIVES ALLOWED. `{own}` is only one of several accepted solutions to the same problem; `alternatives` holds
the others, each under its name (A1, A2, …) with its own line numbers. The learner may write any ONE of them, was not asked to say which, and
may change their mind on the way. These rules come before what is said above about `{own}`:
- Weigh ALL of `typed` against each solution on its own, then judge it by the single one it fits best. Name that one in `reference`:
  "{expected}" for `{own}`, else A1, A2, …. It is chosen by what they have written of the solution's own idea: how it picks what to do next.
  Preparation is no choice yet: reading the input, or collecting it in a map or list (what each item needs, what follows it), could lead into
  several, even when one solution's first lines say it most alike. Until that idea shows, `reference` is empty: judge only what is there, name no
  approach, and never list the ways open to them ("a queue or a depth-first search"). What comes next is then one open question about the
  problem ("which course can safely come first, and how would you know?"), not a step of any solution.
- Wherever the rules above say `{own}`, read the solution in `reference`. Differing from the others, `{own}` included, is never a
  mistake, and a correct start on any one of them is valid progress, however little it looks like `{own}`.
- One solution at a time. Never take a step from one to fill a gap in another: a part that belongs to a different solution
  and does not work with the rest of theirs is wrong, and you say what it breaks. The text is complete, or behaves the same, only when it does
  everything ONE solution does.
- What you ask for next must work with what they have: where their version of the approach differs from the reference (they keep the links
  the other way round, so the order needs no reversing), follow theirs through.
- Judge them by the approach they are on now, not the one an earlier version of their text was on.
- Speak as if theirs were the only solution: never mention `alternatives`, their names (A1, …), or that you are choosing between them, and never
  steer them to another approach while the one they are on can work."""

ALTERNATIVES_DESC = "the other accepted solutions to the same problem, each with its name and numbered lines"
REFERENCE_DESC = ('the one solution `typed` fits best: "expected" for `{own}`, or an alternative\'s name (A1, A2, …); empty while it fits '
                  'two or more equally well')


def with_alternatives(sig, own: str, context: str = ""):
    """``sig`` for text that may follow any accepted solution. ``own``: the field holding the one the exercise started from.
    ``context``: what this means for the expert's own answers. The choice is made first, before anything is judged by it."""
    import dspy   # here, not at the top: the request models import this module, and DSPy is slow to load
    rules = RULES.format(own=own, expected=EXPECTED)
    return (sig.append("alternatives", dspy.InputField(desc=ALTERNATIVES_DESC), type_=str)
            .prepend("reference", dspy.OutputField(desc=REFERENCE_DESC.format(own=own)), type_=str)
            .with_instructions("\n\n".join(filter(None, [sig.instructions, rules, context]))))


HELP_RULES = """ALTERNATIVES ALLOWED. The learner may solve this in any ONE of several accepted ways: `{own}` is one, `alternatives` holds the others.
`solution` says what is known of theirs. These rules come before what is said above about `{own}`:
- "recognised": theirs is `{own}`. All you write, ask, point at or judge belongs to it. Only if `typed` by now plainly follows another
  one's own idea do you go by that one instead.
- "open": theirs is not known. See which single solution `typed` fits by its own idea (how it picks what to do next), and go by it. While it could
  still become several (nothing typed yet, or only preparation), do not choose for them: a hint or a question stays about the problem itself and
  holds whichever way they go. Only when you are to write the solution yourself and nothing typed points elsewhere, write `{own}`.
- Differing from `{own}`, or from any one of them, is never a mistake. What they have is complete when it does everything ONE solution does.
- One solution at a time: never fill a gap in one with a step of another. Where their version of the approach differs from the reference, follow
  theirs through.
- Never mention `alternatives`, `solution` or the names in them, and never steer them to another approach while theirs can work. Only when they ask
  for other ways to solve it do you speak of those."""

SOLUTION_DESC = 'whether the solution the learner is writing is known: "recognised" (it is `{own}`) or "open"'
OPEN, KNOWN = "open", "recognised"


def follow(req, numbered) -> tuple:
    """A help request turned to the learner's own solution, and the inputs that say so (none without alternatives).
    Recognised as an alternative, that one becomes ``expected`` (its lines from 1, with none of the block's sections)
    and the block's own joins the others."""
    if not req.alternatives:
        return req, {}
    theirs = next((a for a in req.alternatives if a.id == req.solution), None)
    status = KNOWN if theirs or req.solution == EXPECTED else OPEN
    if theirs:
        own = Alternative(id=EXPECTED, label="another solution", code=req.expected)
        if theirs.form == "program":
            status += (". Its pseudocode is not available, so `expected` is its program: whatever you type stays pseudocode, in the words and "
                       "style of `typed`")
        req = req.model_copy(update={"expected": theirs.code, "first_line": 1, "section": None,
                                     "alternatives": [own, *(a for a in req.alternatives if a is not theirs)]})
    return req, {"alternatives": alternatives_input(req.alternatives, numbered), "solution": status}


def with_solutions(sig, own: str = "expected", context: str = ""):
    """``sig``, an expert that helps, for a learner who may be writing any accepted solution (see ``follow``)."""
    import dspy   # as in with_alternatives
    return (sig.append("alternatives", dspy.InputField(desc=ALTERNATIVES_DESC), type_=str)
            .append("solution", dspy.InputField(desc=SOLUTION_DESC.format(own=own)), type_=str)
            .with_instructions("\n\n".join(filter(None, [sig.instructions, HELP_RULES.format(own=own), context]))))
