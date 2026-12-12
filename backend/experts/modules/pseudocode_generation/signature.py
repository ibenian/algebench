"""The pseudocode-generation expert's signature: a program in, its algorithm as structured pseudocode out.

Every input is ``str``. The pseudocode follows docs/pseudocode-language.md (condensed below); the sections are written
one per line as ``id: from-to``, with the program's own ids. The handler checks them by rule and asks again with what
was wrong. The ``desc``s and the docstring are prompt surface.
"""
from __future__ import annotations

import dspy

#: The convention, condensed from docs/pseudocode-language.md.
CONVENTION = """
THE PSEUDOCODE CONVENTION (structured English, as in an algorithms textbook, loosened for systems)

- Plain English first: a statement is a sentence about what the program does ("Find the user's bucket").
- Familiar control flow, indented under a line ending in a colon: `Function Allow-Request(user, now):`,
  `If the count has reached the limit:`, `Otherwise:` (or `Else if …:`), `For each incoming request:`,
  `While the queue is not empty:`, `Return allowed`.
- A named piece of logic is `Function Name-With-Hyphens(params):`. A class becomes the functions that matter, with the
  state it keeps said in words (`buckets ← an empty map from user to (tokens, last update)`).
- Give a value a name with `←`: `window ← the minute that now falls in`. Comparisons `≥ ≤ ≠`, or words.
- Comments with `//`, on the line or above it, for the why.
- One observable thing per line: a line reads state, changes state, decides, or returns. Bookkeeping a reader would not
  see from outside (imports, type annotations, getters, logging, language plumbing) is left out.
- Operations of a particular system may be tagged: `[REDIS] INCR the counter for key`, `[SQL] SELECT …`, `[HTTP] 429`.
- Formulas stay exact where they are the algorithm: `tokens ← min(capacity, tokens + (now - last) × rate)`.
- Indent with four spaces. No code syntax of the source language (no `self.`, `def`, braces, semicolons).
"""


class PseudocodeGenerationSig(dspy.Signature):
    """You rewrite a program as structured English pseudocode for a learner: the ALGORITHM it carries out, at the
    level a textbook would state it, not a line-by-line translation. Several source lines that do one thing become one
    statement; plumbing disappears; what decides, changes state or returns stays, in order. It must stay correct: a
    reader following the pseudocode does exactly what the program does, including its edge cases (a new key, an empty
    collection, a refusal), its order of effects, and its formulas.

    Write a plan first (`plan`): the program's algorithm in a few lines, and which source lines each part of the
    pseudocode stands for.

    SECTIONS. `sections` lists the program's sections (an id, a title, its lines, maybe a hint): the steps of the idea a
    lesson teaches. When it is not `none`, the pseudocode has exactly the same sections: each id once, none renamed,
    none left out, none added, each covering the pseudocode lines that do what that section of the program does. They
    may be in another order and of another length than in the program. Ranges are 1-based, inclusive, counted on the
    pseudocode as you write it (blank lines count), do not overlap, and may leave blank lines between them. Write them
    in `pseudocode_sections`, one per line, as `id: from-to`. When `sections` is `none`, write `none` there.

    When `feedback` names problems with an earlier attempt, fix each of them and keep the rest.
    """

    language: str = dspy.InputField(desc="the program's language (python, typescript, lua, …)")
    source: str = dspy.InputField(desc="the program, its lines numbered `n | text`")
    sections: str = dspy.InputField(desc="the program's sections, one per line as `id | title | lines a–b | hint`; `none` when it has none")
    context: str = dspy.InputField(desc="where it is taught (the lesson, the file's path); may be empty")
    feedback: str = dspy.InputField(desc="problems found in an earlier attempt, one per line, with that attempt; `none` on the first try")

    plan: str = dspy.OutputField(desc="the algorithm in a few lines, and which source lines each part stands for")
    pseudocode: str = dspy.OutputField(desc="the pseudocode, by the convention, and nothing else: no fences, no line numbers")
    pseudocode_sections: str = dspy.OutputField(desc="one line per section, `id: from-to` on the pseudocode's lines; `none` when `sections` is `none`")


#: The convention goes after the docstring (a docstring must be a plain literal to be one).
PseudocodeGenerationSig = PseudocodeGenerationSig.with_instructions(f"{PseudocodeGenerationSig.instructions}\n{CONVENTION}")

INPUT_FIELDS = tuple(PseudocodeGenerationSig.input_fields)
