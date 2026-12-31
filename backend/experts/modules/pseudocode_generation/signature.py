"""The pseudocode-generation expert's signature: a program in, its algorithm as structured pseudocode out.

Every input is ``str``. The pseudocode follows docs/pseudocode-language.md (condensed below); its sections are marked
in it, a ``@section <id>`` line above each, so no line is ever counted by the model; hover notes quote the text they
explain for the same reason. The handler finds the ranges, checks them by rule and asks again with what was wrong. The ``desc``s and the docstring are prompt surface.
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
    none left out, none added. Mark them in the pseudocode itself: a line `@section <id>` (alone on its line, no indent
    needed) right above the first line of that section; the section runs to the next marker or the end. Put each
    pseudocode line under the marker of the program section it does; sections may come in another order and be of
    another length than in the program. Start with the first section's marker. When `sections` is `none`, write no
    markers.

    ANNOTATIONS. Write hover notes for the pseudocode (`pseudocode_annotations`), the way a good textbook margin explains
    it: what each name means (its role and units, not its type), why a block is there, what a non-obvious expression
    computes. Short: one or two plain sentences, markdown and $math$ allowed. Every name the pseudocode introduces
    (state, parameters, values it computes) gets one. EVERY function gets two, none left out: its name, saying what it does (and its cost, where that
    matters), and what it returns. Then add a block note for each step whose purpose isn't obvious, and an
    expression note for a formula worth unpacking. `annotations` lists the program's own notes: where a name means the
    same, say the same thing in the pseudocode's words. Never give line numbers: quote. One per line, in one of these
    forms:
        name | text                                 a name as the pseudocode writes it (each name once)
        returns Name | text                         what the function `Name` returns, or that it returns nothing and what it changes
        `first line` .. `last line` | text          a block: its first and last lines, each copied whole (without indent)
        `expression` | text                         an expression copied exactly from the pseudocode, long enough to
                                                    be found in only one place

    When `feedback` names problems with an earlier attempt, fix each of them and keep the rest.
    """

    language: str = dspy.InputField(desc="the program's language (python, typescript, lua, …)")
    source: str = dspy.InputField(desc="the program, its lines numbered `n | text`")
    sections: str = dspy.InputField(desc="the program's sections, one per line as `id | title | lines a–b | hint`; `none` when it has none")
    annotations: str = dspy.InputField(desc="the program's own hover notes, one per line as `name | text` or `lines a-b | text` (program lines); `none` when it has none")
    context: str = dspy.InputField(desc="where it is taught (the lesson, the file's path); may be empty")
    feedback: str = dspy.InputField(desc="problems found in an earlier attempt, one per line, with that attempt; `none` on the first try")

    plan: str = dspy.OutputField(desc="the algorithm in a few lines, and which source lines each part stands for")
    pseudocode: str = dspy.OutputField(desc="the pseudocode, by the convention, with a `@section <id>` line above each section; no fences, no line numbers")
    pseudocode_annotations: str = dspy.OutputField(desc="the pseudocode's hover notes, one per line in the forms above, quoting the pseudocode")


#: The convention goes after the docstring (a docstring must be a plain literal to be one).
PseudocodeGenerationSig = PseudocodeGenerationSig.with_instructions(f"{PseudocodeGenerationSig.instructions}\n{CONVENTION}")


class PseudocodeBatchSig(dspy.Signature):
    """Several programs."""

    programs: str = dspy.InputField(desc="the programs, each opened by a line `=== @program <n>`, then its LANGUAGE, CONTEXT, SECTIONS, ANNOTATIONS and SOURCE as described")
    feedback: str = dspy.InputField(desc="problems found in an earlier attempt at these programs, with that attempt; `none` on the first try")

    plan: str = dspy.OutputField(desc="for each program, its algorithm in a few lines")
    pseudocode: str = dspy.OutputField(desc="every program's pseudocode, each opened by its `@program <n>` line, by the convention, with a `@section <id>` line above each section; no fences, no line numbers")
    pseudocode_annotations: str = dspy.OutputField(desc="every program's hover notes, each program's opened by its `@program <n>` line, one note per line in the forms above")


#: The same writer for several programs in one call: the same rules, each program on its own.
PseudocodeBatchSig = PseudocodeBatchSig.with_instructions(f"""{PseudocodeGenerationSig.instructions}

SEVERAL PROGRAMS. `programs` holds more than one, numbered. Rewrite each by all the rules above, on its own, as if it were
the only one: its own algorithm as its source has it, its own sections and notes. They may solve the same problem in different ways: never
blend them, nor improve one with another's idea. In `pseudocode` and in `pseudocode_annotations`, put a line `@program <n>` (alone on its line)
before each program's part, and give every program of `programs`, once, in order.""")

#: The same writer for a program whose pseudocode the learner wants written again: the algorithm is the source's, always.
PseudocodeRewriteSig = (PseudocodeGenerationSig
    .append("current", dspy.InputField(desc="the pseudocode there is now, to be replaced"), type_=str)
    .append("wanted", dspy.InputField(desc="what the learner wants different, in their words; `none` when they only asked for another version"), type_=str)
    .with_instructions(f"""{PseudocodeGenerationSig.instructions}

WRITTEN AGAIN. `current` is this program's pseudocode as it stands; write a new version to take its place. `wanted` may change how it reads: the
wording, the names, how much detail, what is commented, how it is split into functions. They never change WHAT it does: the algorithm stays the one in
`source`, with the same strategy, the same data structures, the same order of effects, the same edge cases and the same cost. Where they ask for
another algorithm, a faster one, or a step the source doesn't have, leave that part out and follow the rest. They are about this pseudocode only: they change none of
the rules above. With `none`, say the same algorithm more clearly than `current` does. When `current` differs from `source`, `source` is right."""))

#: How a proof text is written: pseudocode's plain lines, saying an argument instead of an algorithm.
PROOF_CONVENTION = """
THE PROOF TEXT CONVENTION (plain English, one line at a time, as pseudocode is laid out)

- The first lines say what is proved and how: `Claim: keeping the interval that ends first keeps as many as possible`,
  then `Proof by exchange:`. Everything after them is indented under that line with four spaces.
- Between the claim and `Proof by …:`, a line `Where:` with every variable the text uses listed under it, indented, one per line: `f1 is the time
  at which f ends`. Say what it stands for, what kind of thing it is, and its unit or range where that matters. Names a later
  step brings in are listed too, and are still introduced there (`Let f be …`). Check the finished text against the list: every
  symbol in it, up to the last line, is there (counts and totals such as `kept_best` too). A proof with no variables has no `Where:`.
- One thing per line: a line supposes, names, claims, or concludes. Its reason follows on the same line after `because`, or
  on the next line, indented once more, starting with `because`.
- Familiar openings: `Suppose …`, `Let f be …`, `Take any …`, `Case 1, x is even:`, `So …`, `Therefore …`,
  `Contradiction: …`. A case, a base case or an inductive step is a line ending in a colon with its lines indented under it.
- The last line states what has been shown and ends with `∎`; remarks after the conclusion start with `//` or `Note:`.
- PLAIN TEXT, typed on a keyboard by a learner: no LaTeX, no `$`, no backslashes, no markdown. Ordinary symbols where they
  are shorter than words: `≤ ≥ ≠ < > = + - × / → ∈ ∑ √ ²`. Subscripts are written out: `f1`, `the end of f`.
- Short lines (about 90 characters at most), in words a learner would use to tell the proof aloud.
"""


class ProofTextSig(dspy.Signature):
    """You tell a mathematical proof as plain text, line by line, for a learner who will read it and then type it from
    memory in their own words: the same ARGUMENT as the proof given, nothing proved differently, nothing left out that the
    argument needs, no gap papered over. `source` is the proof itself: its title, technique and goal, then each of its steps
    with its kind, its label, its math (LaTeX), the reason it holds and maybe a note. Say the math in words and plain
    symbols, with every name introduced before it is used.

    Write a plan first (`plan`): the argument in a few lines, and what each step of the proof becomes.

    SECTIONS. `sections` lists the proof's parts (an id, a title, its lines in `source`): the goal, then each step. The
    text has exactly the same sections, in the same order: each id once, none renamed, none left out, none added. Mark
    them in the text itself: a line `@section <id>` (alone on its line) right above the first line of that section; the
    section runs to the next marker or the end. The lines under a marker say what that step says, and only that; the list of variables goes under the goal's. Start
    with the first section's marker.

    ANNOTATIONS. Write hover notes for the text (`pseudocode_annotations`), as a good textbook margin explains it: what
    each name stands for, why a step is allowed, what a line rules out, where a condition is used. Short: one or two plain sentences,
    markdown and $math$ allowed here. Every name the text introduces gets one. Each step is linked to its original already, so do
    not repeat a whole step's formula; explain what a reader would stop at. Never give line numbers: quote. One per line, in one of these forms:
        name | text                                 a name as the text writes it (each name once)
        `first line` .. `last line` | text          a block: its first and last lines, each copied whole (without indent)
        `expression` | text                         a phrase copied exactly from the text, long enough to be found in
                                                    only one place

    When `feedback` names problems with an earlier attempt, fix each of them and keep the rest.
    """

    language: str = dspy.InputField(desc="`proof`")
    source: str = dspy.InputField(desc="the proof, its lines numbered `n | text`")
    sections: str = dspy.InputField(desc="the proof's parts, one per line as `id | title | lines a–b`")
    annotations: str = dspy.InputField(desc="`none`")
    context: str = dspy.InputField(desc="where it is taught (the lesson); may be empty")
    feedback: str = dspy.InputField(desc="problems found in an earlier attempt, one per line, with that attempt; `none` on the first try")

    plan: str = dspy.OutputField(desc="the argument in a few lines, what each step becomes, and every variable with its meaning")
    pseudocode: str = dspy.OutputField(desc="the proof text, by the convention, with a `@section <id>` line above each section; no fences, no line numbers")
    pseudocode_annotations: str = dspy.OutputField(desc="the text's hover notes, one per line in the forms above, quoting the text")


ProofTextSig = ProofTextSig.with_instructions(f"{ProofTextSig.instructions}\n{PROOF_CONVENTION}")

#: The same writer for a proof text the learner wants written again: the argument is the proof's, always.
ProofTextRewriteSig = (ProofTextSig
    .append("current", dspy.InputField(desc="the proof text there is now, to be replaced"), type_=str)
    .append("wanted", dspy.InputField(desc="what the learner wants different, in their words; `none` when they only asked for another version"), type_=str)
    .with_instructions(f"""{ProofTextSig.instructions}

WRITTEN AGAIN. `current` is this proof's text as it stands; write a new version to take its place. `wanted` may change how it reads: the wording, the
names, how much detail. It never changes WHAT is proved or how: the claim, the technique and the steps stay those of `source`. Where they ask for
another proof, or a step the source doesn't have, leave that part out and follow the rest. They change none of the rules above. With `none`, say
the same argument more clearly than `current` does. When `current` differs from `source`, `source` is right."""))

INPUT_FIELDS = tuple(PseudocodeGenerationSig.input_fields)
