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
- `say` tells the tutor what to get across at this step: one to three short sentences, as said to the learner. `explain`
  may add the reason behind it. `title` names the step.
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


def _voiced(sig):
    return sig.with_instructions(f"{sig.instructions}\n\n{VOICE_RULES}").with_updated_fields("steps", type_=list[VoiceStep])


CodeAssistVoiceSig = _voiced(CodeAssistSig)
CodeAssistVoiceCanvasSig = _voiced(CodeAssistCanvasSig)
