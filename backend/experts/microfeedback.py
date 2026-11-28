"""Microfeedback: conceptual achievements in the learner's code, recognized by an expert in the call it already makes
(the coach's review, a pairing turn) and celebrated on the code by the client (src/code-microfeedback.ts).

One place for what every expert that celebrates shares: the achievement's shape, the rules it is told, and the checks
its answer is held to. Recognizing an achievement is the model's; this only checks what it returned.
"""
from __future__ import annotations

import re

from pydantic import BaseModel, ConfigDict, Field

#: At most this many celebrations an answer, each message this long; this many past ones sent back.
MAX_ACHIEVEMENTS = 3
MAX_ACHIEVEMENT_CHARS = 140
MAX_ACHIEVED = 60


class Achievement(BaseModel):
    """A conceptual achievement in the learner's code, celebrated on the code itself."""

    model_config = ConfigDict(extra="ignore")

    concept: str = Field(description="a short stable kebab-case name of the idea itself, independent of the "
                                     "learner's names or layout, e.g. 'sliding-window-invariant', 'complement-lookup'")
    message: str = Field(description="one short sentence naming what they achieved, specifically, e.g. "
                                     "'You established the sliding window invariant.'; never generic praise")
    line: int = Field(description="the line in the learner's typed code that shows it, from 1")
    end_line: int = Field(default=0, description="the last line, when the idea needs a second or third; else 0. "
                                                 "Never the whole function: the smallest piece that shows it")
    text: str = Field(default="", description="the exact piece of `line` that shows it (an expression, a "
                                              "condition), copied from that ONE line and written on one line, never "
                                              "with a line break; empty for the whole line, or when the piece spans "
                                              "lines (`end_line` says how far)")
    importance: int = Field(default=1, description="1 a solid step, 2 an important one, 3 the key insight")


class Achieved(BaseModel):
    """An achievement already celebrated on this code, as a request sends it back: its concept, and what was said."""

    model_config = ConfigDict(extra="forbid")

    concept: str = Field(min_length=1, max_length=80)
    message: str = Field(default="", max_length=200)


#: The rules, appended to the instructions of each expert that celebrates (with a line on what "just wrote" means there).
ACHIEVEMENT_RULES = """`achievements` is microfeedback: a brief celebration, on the learner's own code, of a real CONCEPTUAL
achievement shown by what they just wrote: an invariant established, a key relationship derived, a fitting data
structure chosen, a critical operation done right, an edge case handled, an optimization made. EVERY key moment
of the algorithm is an achievement, celebrated the moment its line is written, even when the line is short:
creating the structure the algorithm turns on (`stack = []` in a monotonic stack, the map in a lookup, the
window's bounds), the comparison or condition at its heart, the update that keeps its invariant (a pop, a push,
a pointer move), the value it records, the case it must not miss. Ask: would someone teaching this algorithm
point at this line and say "that's the idea"? Then it is one. Recognize the idea by meaning, wherever and
however they wrote it: their names, signature, order or strategy may differ from the reference, and an
equivalent way earns the same recognition. Each is ONE idea, named for what it is ("You kept the window free of
repeats.", "You derived the complement goal - v."), never a summary of the whole solution ("You implemented the
algorithm"): separate ideas are separate achievements. Point at THEIR code, at the smallest piece that shows it
(a line or two of the learner's code, and the exact expression or condition), never at the reference or at the
whole function. Correcting a CONCEPTUAL mistake counts as much as getting it right first time, often more (the
right index instead of the wrong one, the comparison turned the right way, the popped value kept because it is
needed, a statement moved to where the logic needs it): they understood something. Never celebrate a typo,
syntax or indentation-only fix, a rename, a reformat, or anything still wrong or only half right. `achieved`
lists what was celebrated already: never again, nor the same idea under another name or written another way.
Never name a part that isn't written yet. When a real one is there, celebrate it: don't hold it back. Only
routine lines (a function header, a plain loop over the input, a return of the result) get []; at most three,
the most meaningful first; don't fill a quota."""

ACHIEVED_DESC = ("conceptual achievements already celebrated on this code, one per line as `concept: what was "
                 "recognized`; never celebrate these again, however they are now written; may be empty")
ACHIEVEMENTS_DESC = ("microfeedback: up to three NEW conceptual achievements shown by what they just wrote, each one idea "
                     "on the line or two that show it (never a summary of the whole solution), the most meaningful first, "
                     "as a JSON list; [] when the new lines are routine")


def with_achievements(sig, context: str):
    """``sig`` for an expert that celebrates: told what was ``achieved`` already, answering ``achievements``, under the
    shared rules and ``context`` (what "what they just wrote" means for this expert)."""
    import dspy   # here, not at the top: the request models import this module, and DSPy is slow to load
    return (sig.append("achieved", dspy.InputField(desc=ACHIEVED_DESC), type_=str)
            .append("achievements", dspy.OutputField(desc=ACHIEVEMENTS_DESC), type_=list[Achievement])
            .with_instructions(f"{sig.instructions}\n\n{ACHIEVEMENT_RULES}\n{context}"))


def achieved_input(achieved: list[Achieved]) -> str:
    """The celebrated achievements, for the model: one per line as `concept: message`."""
    return "\n".join(f"{a.concept}: {a.message}" if a.message else a.concept for a in achieved)


def concept_key(concept: str) -> str:
    """A concept's stable name, as compared for deduplication: lower-case words joined by '-'."""
    return re.sub(r"[^a-z0-9]+", "-", concept.casefold()).strip("-")[:60]


def select_achievements(found: list[Achievement], typed: str, achieved: list[Achieved],
                        flagged: set[int] = frozenset(), changed: set[int] | None = None) -> list[Achievement]:
    """The model's achievements held to the rules: a new concept (by name, against those already celebrated and each
    other), on a written line of ``typed`` (``text`` kept only when it is really there), never on a ``flagged`` line,
    only where something ``changed`` when that is known, and at most ``MAX_ACHIEVEMENTS``, the most important first."""
    lines = typed.split("\n")
    seen = {concept_key(a.concept) for a in achieved}
    kept: list[Achievement] = []
    for a in found:
        key, message = concept_key(a.concept), re.sub(r"\s+", " ", a.message).strip()
        if not key or key in seen or not message:
            continue
        try:
            line, end = int(a.line), int(a.end_line or 0)
        except (TypeError, ValueError):
            continue
        if not 1 <= line <= len(lines) or not lines[line - 1].strip():
            continue
        end = min(max(end, line), len(lines))
        span = set(range(line, end + 1))
        if span & flagged or (changed is not None and not span & changed):
            continue
        text = a.text.strip()
        if text and text not in "\n".join(lines[line - 1:end]):
            text = ""
        seen.add(key)
        kept.append(Achievement(concept=key, message=message[:MAX_ACHIEVEMENT_CHARS], line=line,
                                end_line=end if end > line else 0, text=text,
                                importance=max(1, min(3, int(a.importance or 1)))))
    kept.sort(key=lambda a: -a.importance)
    return kept[:MAX_ACHIEVEMENTS]
