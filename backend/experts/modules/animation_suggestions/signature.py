"""What the animation-suggestions expert is told: the code, its run, where it is taught, and what an animation can show.
The ``desc``s are prompt surface."""
from __future__ import annotations

import dspy
from pydantic import BaseModel, ConfigDict, Field

#: What the animation expert (``structure_animation``) can draw and do, so a suggestion asks only for what it can make.
CAPABILITIES = """An animation is a small scene of one to three data structures and six to twelve narrated steps, one
action each, on a small example (three to six elements). Shapes: array, stack, queue, deque, set, hash map, linked
list, heap, graph, tree, trie, matrix, table, string, or a named value; the code's own diagram's shapes can be reused.
Actions: an array's insert, append and remove (later elements shift, counted as the O(n) work); push and pop,
enqueue and dequeue, a deque's ends; a map's put, get and remove and a set's add, has and remove (at once); a linked
list's insert and remove (walk, then link); a heap's push and pop (sift by swaps); a trie's insert, search and
starts_with; a table's select, insert, update and delete (by key through the index, otherwise a full scan); setting
values, copying a cell, swapping; highlight, compare, note, show and hide. A step can say which line of the code it
does, and the code panel follows. The state can be saved and gone back to, to play two ways from one point (the
right way and a wrong one, two approaches)."""


class AnimSuggestion(BaseModel):
    """One animation worth making."""

    model_config = ConfigDict(extra="ignore")

    label: str = Field(description="what the learner sees in the menu: what it animates, in at most about six words "
                                   "(\"Refill after a long idle\", \"Two servers race for the last token\")")
    prompt: str = Field(description="the request for the animation, sent unseen as if the learner had typed it: what "
                                    "to animate in this code's own names (its structures, variables, functions), the "
                                    "small example with its values, the steps that matter and what to say about them, "
                                    "and which lines they do; 60 to 120 words")


class AnimationSuggestionsSig(dspy.Signature):
    """You suggest animations a learner could make of the code they are studying, for a menu beside the Animate
    button. Each suggestion is a short label and the detailed request behind it.

    Suggest what is worth seeing in THIS code, as it is written and as it ran (`trace`): its core logic on a small
    example; its data structure operations and what they cost; a branch and the case that takes it; base cases, entry
    and exit conditions; an invariant kept as it runs; a state change; an edge case (empty, full, a tie, a value at
    the boundary); an optimization and the work it saves, or a wrong way beside the right one. These are ideas, not a
    list to fill: pick the four to seven that teach most for this code, each about something different, most
    important first. When `already` lists suggestions made before, suggest only new ones: about something else in
    the code, not the same animation in other words.

    Each request must be one animation the animation expert can make (`capabilities`): a small scene, one example,
    a few steps. Name the code's own structures, values and lines; give the example's values; never ask for things it
    cannot draw (charts, timelines, many structures at once)."""

    code: str = dspy.InputField(desc="the code: its file name, then its lines numbered as `n: text`")
    trace: str = dspy.InputField(desc="the lesson's run of this code, frame by frame: the line and what happened; may be none")
    context: str = dspy.InputField(desc="the lesson, scene and step it is taught in, and the code's diagram's caption")
    capabilities: str = dspy.InputField(desc="what an animation can show and do")
    already: str = dspy.InputField(desc="suggestions already made for this code, a label a line; none when this is the first ask")

    suggestions: list[AnimSuggestion] = dspy.OutputField(desc="four to seven suggestions, most important first")


INPUT_FIELDS = tuple(AnimationSuggestionsSig.input_fields)
