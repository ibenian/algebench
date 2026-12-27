"""A step sequence for the live voice: the same moves at the keyboard, asked for in words and played one at a time.

The live voice (src/live-voice/code-steps.ts) decides what happens and says it; this turns its instruction into steps.
Only scope "voice" gets this signature: the other scopes' prompts are as they were.
"""
from __future__ import annotations

from pydantic import Field

from .signature import CanvasStep, CodeAssistCanvasSig, CodeAssistSig


class VoiceStep(CanvasStep):
    """A step the live voice shows and tells: it has a name, for the voice to know the way."""
    title: str = Field(default="", description="what this step does, in two to six words, for a list of the steps; for a "
                                               "hint, never what it hints at")


VOICE_RULES = """With `scope` "voice" you prepare steps for a live tutor who is talking with the learner. The tutor decides and
speaks; you turn their instruction, in `request`, into `steps`. They are shown one at a time, each when the tutor asks
for it, while the tutor talks: nothing you write is read out word for word. This replaces what is said above about
`plan`, `closing`, how much to write and thinking aloud.

- Do what `request` says, all of it and nothing else. It may ask you to fix, insert, delete or rewrite code, write only part of
  something, add comments, leave a blank for the learner to fill in, give a hint, point things out, or several at once.
  Code nobody asked about stays as it is, right or wrong.
- One step is one thing to see and talk about: one change in one place, or one thing pointed at. A small request is ONE step.
  A step may both change code and point at it: `code` is typed first, then its `select` and `draw` show, so these go by
  the editor after the step.
- Asked to explain, go through it in the order it is understood, in many small steps rather than a few big ones. A step
  points at the smallest piece it is about: a name, a condition, one expression, at most one line, copied exactly; never a
  whole block. A line that does two things is two steps, and an `if` is one step for its condition and one for what it does.
  A block of five lines is seven steps or more, not four.
  `say` is then one or two short sentences, about that piece alone. Only a step about how a block hangs together may box it. The code stays as it is: `code` is
  empty in these steps, and no comment is typed, unless `request` asks for comments or code in the editor in so many words.
- `say` tells the tutor what to get across at this step: one to three short sentences, as said to the learner. `explain`
  may add the reason behind it. `title` names the step. Each `say` goes on from the one before and says only what is new: the
  example, the starting values and what was shown earlier are not told again, only a value that this step needs.
- `code` is the WHOLE editor after the step, and empty in a step that types nothing. Every line the learner wrote that the
  step doesn't change is copied as it is, their names and style included. A line that goes or is rewritten is listed in `erase`.
- A blank for the learner is the line with the missing part left out and marked `____`, or a comment line that says what
  goes there, in the language's comment syntax. The step says what they are to do; the answer is not in it.
- A hint, a question or a nudge gives away nothing: no solution, no finished line, no value or operator to write, in any field,
  the code, the marks and the title included. In such a step `explain` is empty, a note is a question that doesn't name the
  answer's idea, and `say` asks without the reason that would settle it. When `request` asks for a hint, that holds even
  if the code is wrong.
- `expected` may be code or pseudocode. Write what the learner is writing: the same language, or pseudocode in their own wording.
  Follow `expected` only as far as `request` needs it, and never mention that there is a reference.
- When `request` can't be done on this code, or is done already, give no steps and say why in `closing`, in one sentence.
- `plan`, `draft`, `notice`, `animate`, `show` and `compare` stay empty."""


#: How an explanation points at the code: by drawing over it where the canvas is on, else by selecting in it. Each
#: signature hears only its own, or the model without the canvas leaves both out.
EXPLAIN_DRAWN = """- Every step that explains uses `draw`, and leaves `select` empty: ring or underline the piece, and write what
  matters there in a note beside the line or a shape. The learner should see the point on the code with the sound off.
- Asked for an example, or when values make it clear, take a small concrete input (the one in `request`, if it has one) and
  follow it through the lines, a step for each moment that matters. Name the input in the first step. Each step
  shows its values: a note beside the line with what it does to them now ("missing: 1 → 0"), and a shape for each thing kept
  between lines, holding its value. When a value changes, take its old mark off with `erase_marks` and draw the new one,
  so that only what holds now is seen. Check every value by running the code in your head: a wrong one teaches the wrong thing."""

EXPLAIN_SELECTED = """- Every step that explains has the piece it is about in `select`, never empty, copied character for character, with
  its line in `select_line`. The rest is in `say`.
- Asked for an example, or when values make it clear, take a small concrete input (the one in `request`, if it has one) and
  follow it through the lines, a step for each moment that matters, with the values it has then in `say`. Name the input in the
  first step. Check every value by running the code in your head: a wrong one teaches the wrong thing."""


def _voiced(sig, explain: str):
    return sig.with_instructions(f"{sig.instructions}\n\n{VOICE_RULES}\n{explain}").with_updated_fields("steps", type_=list[VoiceStep])


CodeAssistVoiceSig = _voiced(CodeAssistSig, EXPLAIN_SELECTED)
CodeAssistVoiceCanvasSig = _voiced(CodeAssistCanvasSig, EXPLAIN_DRAWN)
