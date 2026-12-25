"""Allow alternatives: the other accepted solutions to the problem a learner is writing, for every expert that judges
their work against a reference (the review, Compare). The lesson says which they are (``codeFiles[].alternatives``); the
client sends each one's reference text. Nothing is kept between calls: each looks at the whole text afresh.

An expert is given them as a signature of its own (``with_alternatives``), so without them it is asked exactly what it
always was.
"""
from __future__ import annotations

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


def _name(k: int) -> str:
    return f"A{k}"


def alternatives_input(alternatives: list[Alternative], numbered) -> str:
    """The others for the model, each under a short name of its own (A1, A2, …), its lines numbered from 1."""
    return "\n\n".join("\n".join(filter(None, [f"=== {_name(k)}: {a.label or 'another solution'}", a.approach, numbered(a.code)]))
                       for k, a in enumerate(alternatives, 1))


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
