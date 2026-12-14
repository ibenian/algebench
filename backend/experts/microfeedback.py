"""Microfeedback: conceptual achievements in the learner's code, recognized by an expert in the call it already makes
(the coach's review, a pairing turn) and celebrated on the code by the client (src/code-microfeedback.ts).

Visual Cue rides on the same answer: when the code being typed has a pre-authored structure diagram, the expert is
shown it, and its `achievements` become an ordered sequence of events, a conceptual achievement or a `visual_cue`
naming one element of that diagram for the learner to see now (docs/visual-cue.md). The diagram itself, its layout and
its connections are never the model's: a cue only names an element that is already there.

One place for what every expert that celebrates shares: the achievement's shape, the rules it is told, and the checks
its answer is held to. Recognizing an achievement is the model's; this only checks what it returned.
"""
from __future__ import annotations

import json
import re
from typing import Any, Optional

from pydantic import BaseModel, ConfigDict, Field, SerializationInfo, SerializerFunctionWrapHandler, model_serializer

#: At most this many celebrations an answer, each message this long; this many past ones sent back.
MAX_ACHIEVEMENTS = 3
MAX_ACHIEVEMENT_CHARS = 140
MAX_ACHIEVED = 60
#: Visual Cue: at most this many elements revealed by one answer; the diagram and its ids, sent this large at most.
MAX_CUES = 8
MAX_VISUAL_CHARS = 24_000
MAX_VISUAL_IDS = 1000


class Achievement(BaseModel):
    """One microfeedback event: a conceptual achievement in the learner's code, celebrated on the code itself, or (Visual
    Cue) ``visual_cue``, the id of an element of the code's structure diagram to reveal now. An event is one or the
    other; the answer's list is played in its order."""

    model_config = ConfigDict(extra="ignore")

    concept: str = Field(default="", description="a short stable kebab-case name of the idea itself, independent of the "
                                                 "learner's names or layout, e.g. 'sliding-window-invariant', "
                                                 "'complement-lookup'; empty on a visual_cue event")
    message: str = Field(default="", description="one short sentence naming what they achieved, specifically, e.g. "
                                                 "'You established the sliding window invariant.'; never generic praise")
    line: int = Field(default=0, description="the line in the learner's typed code that shows it, from 1")
    end_line: int = Field(default=0, description="the last line, when the idea needs a second or third; else 0. "
                                                 "Never the whole function: the smallest piece that shows it")
    text: str = Field(default="", description="the exact piece of `line` that shows it (an expression, a "
                                              "condition), copied from that ONE line and written on one line, never "
                                              "with a line break; empty for the whole line, or when the piece spans "
                                              "lines (`end_line` says how far)")
    importance: int = Field(default=1, description="1 a solid step, 2 an important one, 3 the key insight")
    visual_cue: str = Field(default="", description="Visual Cue: the id of ONE element of `visual` to reveal now, "
                                                    "exactly as listed there; such an event has no other field")
    next_cue: str = Field(default="", description="Visual Hint: the id of the ONE element of `visual` their code should "
                                                  "establish next, not revealed; one such event at most, last, with no "
                                                  "other field")

    @model_serializer(mode="wrap")
    def _compact(self, handler: SerializerFunctionWrapHandler, info: SerializationInfo) -> dict[str, Any]:
        # A cue goes on the wire as itself alone; an achievement as it always did.
        if self.visual_cue:
            return {"visual_cue": self.visual_cue}
        if self.next_cue:
            return {"next_cue": self.next_cue}
        out = handler(self)
        out.pop("visual_cue", None)
        out.pop("next_cue", None)
        return out


#: Visual Cue: the Algorithm Recipe's ids carry this prefix, so one list of ids names elements of both drawings.
RECIPE_PREFIX = "recipe:"


class VisualContext(BaseModel):
    """Visual Cue, as a request sends it: the code's pre-authored structure diagram and its Algorithm Recipe (as the
    lesson has them; either may be missing), the ids of their elements a cue may name (the recipe's prefixed with
    ``RECIPE_PREFIX``), and those revealed already in this session."""

    model_config = ConfigDict(extra="forbid")

    diagram: Optional[dict[str, Any]] = None
    recipe: Optional[dict[str, Any]] = None
    ids: list[str] = Field(default_factory=list, max_length=MAX_VISUAL_IDS)
    revealed: list[str] = Field(default_factory=list, max_length=MAX_VISUAL_IDS)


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

#: Visual Cue: the rules, told with the achievement rules (they apply only when `visual` holds a diagram).
VISUAL_CUE_RULES = """`visual` may hold a structure diagram of this code (VISUAL CUE): the data structures, values and connections the
algorithm turns on, pre-authored and hidden from the learner; and its ALGORITHM RECIPE, the steps of the solution as a
short cheat sheet, also hidden. Each element of either they have shown they understand is revealed, one by one, as
they write it: the two work the same way, and one piece of code may reveal elements of both (the map in the diagram
and the recipe step that creates it). The recipe's ids start with `recipe:`; reveal a recipe step once their code
does what it says, by meaning. To reveal an element, put an event `visual_cue: <id>` in `achievements`, in
the order things should appear (an achievement, then what it reveals, is the usual rhythm; a cue may also stand alone,
and one achievement may reveal several elements or none). The ids are exactly those listed under `ids`: an element of a
structure (`seen`, `seen.a.value`), a whole shape, a group, a label or formula shape, or a connection (a link,
pointer or range id). Reveal an element only when THEIR code establishes what it stands for, by meaning, however they
named or ordered it: the map once they create it, the formula once they compute it, a connection only once their code
makes that relationship (a lookup, an assignment, a pointer), never because both its ends are visible. Reveal the
smallest element that is true now, not a whole structure when only part of it is established: a shape's own id
(`g`, `seen`) shows ALL of it at once, every node, edge, cell and entry, so name it only when the code has built the
whole of it; for a structure the code builds or walks part by part, reveal its parts (`g.0`, `g.0-2`). Never reveal an id under
`revealed`, never an id not listed, never what isn't written yet; never invent an element or describe the diagram.
Then, for a hint the learner may ask for, end the list with ONE event `next_cue: <id>`: the element their code should
establish next, the smallest one, in the order the algorithm builds it (never one revealed, nor one this answer
reveals). It reveals nothing; leave it out when everything is revealed. With no diagram in `visual`, never return a
visual_cue or a next_cue."""

ACHIEVED_DESC = ("conceptual achievements already celebrated on this code, one per line as `concept: what was "
                 "recognized`; never celebrate these again, however they are now written; may be empty")
ACHIEVEMENTS_DESC = ("microfeedback: up to three NEW conceptual achievements shown by what they just wrote, each one idea "
                     "on the line or two that show it (never a summary of the whole solution), the most meaningful first, "
                     "with any Visual Cue events (`visual_cue`) placed where they should play; [] when the new lines "
                     "are routine and reveal nothing")
VISUAL_DESC = ("Visual Cue: the code's structure diagram as JSON (`diagram:`), its Algorithm Recipe as JSON (`recipe:`, "
               "its ids prefixed `recipe:`), then `ids:` the element ids a visual_cue may name, then `revealed:` those "
               "already shown; empty when this code has neither")


def with_achievements(sig, context: str):
    """``sig`` for an expert that celebrates: told what was ``achieved`` already, answering ``achievements``, under the
    shared rules and ``context`` (what "what they just wrote" means for this expert)."""
    import dspy   # here, not at the top: the request models import this module, and DSPy is slow to load
    return (sig.append("achieved", dspy.InputField(desc=ACHIEVED_DESC), type_=str)
            .append("visual", dspy.InputField(desc=VISUAL_DESC), type_=str)
            .append("achievements", dspy.OutputField(desc=ACHIEVEMENTS_DESC), type_=list[Achievement])
            .with_instructions(f"{sig.instructions}\n\n{ACHIEVEMENT_RULES}\n{context}\n\n{VISUAL_CUE_RULES}"))


def achieved_input(achieved: list[Achieved]) -> str:
    """The celebrated achievements, for the model: one per line as `concept: message`."""
    return "\n".join(f"{a.concept}: {a.message}" if a.message else a.concept for a in achieved)


def visual_input(visual: VisualContext | None) -> str:
    """The diagram for the model: its JSON (compact, capped), the ids a cue may name and those already revealed; empty
    without one."""
    if visual is None or (visual.diagram is None and visual.recipe is None):
        return ""
    def body(d: dict[str, Any] | None) -> str:
        return json.dumps(d, ensure_ascii=False, separators=(",", ":"))[:MAX_VISUAL_CHARS] if d else "none"
    revealed = set(visual.revealed)
    return "\n".join(["diagram: " + body(visual.diagram), "recipe: " + body(visual.recipe), "ids: " + ", ".join(visual.ids),
                      "revealed: " + (", ".join(i for i in visual.ids if i in revealed) or "none")])


def concept_key(concept: str) -> str:
    """A concept's stable name, as compared for deduplication: lower-case words joined by '-'."""
    return re.sub(r"[^a-z0-9]+", "-", concept.casefold()).strip("-")[:60]


def select_achievements(found: list[Achievement], typed: str, achieved: list[Achieved],
                        flagged: set[int] = frozenset(), changed: set[int] | None = None,
                        visual: VisualContext | None = None) -> list[Achievement]:
    """The model's events held to the rules, in the model's order.

    An achievement: a new concept (by name, against those already celebrated and each other), on a written line of
    ``typed`` (``text`` kept only when it is really there), never on a ``flagged`` line, only where something
    ``changed`` when that is known; at most ``MAX_ACHIEVEMENTS``, the most important kept.

    A Visual Cue: an id of ``visual`` not revealed already, each once; at most ``MAX_CUES``. A Visual Hint
    (``next_cue``): the first valid one, kept last, only when that element isn't revealed (nor by this answer). Whether the code shows it
    is the model's to judge; the cue is independent of any achievement dropped here (a concept celebrated before may
    still reveal what it stands for)."""
    lines = typed.split("\n")
    seen = {concept_key(a.concept) for a in achieved}
    ids = set(visual.ids) if visual else set()
    shown = set(visual.revealed) if visual else set()
    kept: list[Achievement] = []
    upcoming = ""
    for a in found:
        nxt = (a.next_cue or "").strip()
        if nxt:
            upcoming = upcoming or (nxt if nxt in ids else "")
            continue
        cue = (a.visual_cue or "").strip()
        if cue:
            if cue in ids and cue not in shown and sum(1 for k in kept if k.visual_cue) < MAX_CUES:
                shown.add(cue)
                kept.append(Achievement(visual_cue=cue))
            continue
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
    # Past the cap, the least important achievements go (the latest first among equals); the order stays the model's.
    concepts = [k for k in kept if not k.visual_cue]
    dropped = {id(k) for k in sorted(concepts, key=lambda k: -k.importance)[MAX_ACHIEVEMENTS:]}
    out = [k for k in kept if id(k) not in dropped]
    # Visual Hint: the one element expected next, last, when it isn't shown already (nor revealed by this answer).
    if upcoming and upcoming not in shown:
        out.append(Achievement(next_cue=upcoming))
    return out
