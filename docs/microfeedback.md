# Microfeedback

Small, immediate moments of recognition in **Type along**. When the code a learner wrote shows a real
*conceptual* achievement, that piece of code gets a short glow, a one-line tag and a soft chime. Examples are
establishing an invariant, deriving a key relationship, choosing a fitting data structure, getting a critical
operation right, handling an edge case, or making an optimization. The coach's review plays right after.

> "You derived the complement `goal - v`."  rather than  "Great job!"

## How it works

**One expert call.** Microfeedback rides on the coach's existing review (`POST /api/expert/code_practice`), which
runs when the learner presses Enter, presses Cmd/Ctrl+Enter, or pauses. There is no extra AI call and no per-keystroke
evaluation. The same review that scores the code also returns `achievements`.

```
typed code ──► code_practice (one LM call) ──► review + achievements
                                                     │
                     client: plan (dedupe, order, timing)
                                                     │
                 celebrate #1 ─► #2 ─► #3 ─► review shown and read
```

### Server: recognition is the AI's, the rules are checked

- `backend/experts/modules/code_practice/signature.py`: the coach's signature gains:
  - an `achieved` input, listing what was celebrated already;
  - an `achievements` output, a list of `Achievement`.

  Each `Achievement` has these fields:

  | field | meaning |
  |---|---|
  | `concept` | a stable kebab-case name of the *idea*, independent of names and layout: the deduplication key |
  | `message` | one specific sentence naming the achievement |
  | `line`, `end_line` | where it is in the **learner's** typed code (not the reference) |
  | `text` | the exact expression or condition on that line, when the idea is narrower than the line |
  | `importance` | 1 a solid step, 2 an important one, 3 the key insight |

  The prompt asks for recognition by meaning. Other names, signatures and strategies earn the same recognition. It
  never celebrates typo fixes, renames, reformatting, moved lines, syntax-only steps, anything the review flags, or
  parts not yet written. Most reviews have none.

- `backend/experts/handlers/code_practice/handler.py` `select_achievements` holds the model's answer to the hard
  limits. It decides nothing about meaning. It drops:
  - a concept already in `achieved`, or one named twice in the same review (compared by normalized name);
  - any achievement on a blank or unwritten line;
  - any achievement on a line the review has a note on;
  - on a follow-up review, any achievement not on a changed line.

  It also clears `text` when that text is not on the line, so the whole line is highlighted instead. It keeps at most
  **3**, the most important first. The verdict is not a gate: it judges the focused section, and the line just finished may be in the one before it.

### Client: playback is deterministic

- `src/code-microfeedback.ts`
  - `planMicrofeedback(achievements, celebrated)` is pure and tested. It skips concepts celebrated before, orders
    by importance, caps at 3, and splits about **2.7 s** between them (each 0.85–1.4 s, with a short gap between).
  - `createMicrofeedback(...)` paints one celebration at a time in the editor. It marks the exact piece of code
    (found with the code canvas's `resolveSpan`/`spanBox`) with a pulse that settles into a soft highlighter mark,
    and puts the `✦` message beside the line, to the right of the code, so nothing is covered. Each mark and message
    stays `LINGER_MS` (7 s) after its turn, while the review plays, then fades; they follow the code as it is edited. It scrolls the line into
    view if needed and plays its own cue, `playChime('achieve')` (a quick three-note sparkle, unlike the join/leave chime), when speech is on. With `prefers-reduced-motion`, nothing animates.
- `src/code-practice.ts` `review()` does the following:
  1. It sends `achieved`.
  2. It plans the returned achievements.
  3. It records them on the attempt (`Attempt.achieved`, persisted; Reset clears it).
  4. It plays them, and only then calls `showReview`, which shows and speaks the review as before.

  Typing during playback ends the sequence at once (the review follows); what is shown stays. Reset or another block clears it. The review also keeps a quiet `✦` list of what was just celebrated, which
  is not read aloud.

### A section judged correct

The first time the coach judges a section fully correct (Correct · 100%), its lines on the code get the same kind of
mark in green, with "✓ Correct: section title" beside them (`markDone` in `code-practice.ts`, once per attempt, kept in
`Attempt.celebrated`). It plays after any achievements and before the review. It is not an achievement: the
section may hold none that is new (the idea in it was celebrated already), and it is still worth marking done.

## Deduplication

Deduplication happens at the level of the concept, in two layers:

1. **The model.** It sees `achieved` (each concept and its message) and is told never to celebrate the same idea
   again, however it is now written. This catches a rename, a reformat or an equivalent rewrite under a new name.
2. **The concept key.** The server and the client both drop a concept whose normalized name was already celebrated.

What has been celebrated is kept in the block's persisted attempt (`Attempt.achieved`, in IndexedDB
`algebench-practice`), so it lasts across reloads. Within an attempt, the same idea is celebrated once. Reset starts a
new attempt, and its achievements can be celebrated again.

## Participants in the coach review

Invited participants (the Skeptic, the Curious Student, …) take part in the same `code_practice` call. The request
sends `participants` (as `forExpert()` gives them) and `heard`, the last few lines they already said on this code.
The coach's answer gains `remarks: [{speaker, say}]`: none, one or two short lines, each in a participant's role,
reacting to what was just written or to an achievement. A remark never states the next line of code, never
contradicts the review's correctness, and never repeats a heard idea. Now and then `chip_in_cue` nudges one
participant to speak. The handler keeps only invited speakers, one remark each, at most two (`select_remarks`).
The client shows each remark as that participant's message and speaks it in their voice after the coach's review.
A concept handed to the chat comes after them. Reset forgets what was heard.

## Pair mode

Pairing celebrates too, in the turn it already makes: when the learner finishes a line, the `code_assist` pair turn
is sent `achieved` and returns `achievements` beside its steps. They play on the code before the partner speaks.
`backend/experts/microfeedback.py` holds what both experts share: the `Achievement` shape, the rules the model is
told (`ACHIEVEMENT_RULES`, appended to each expert's instructions with a line on what "just wrote" means there) and
`select_achievements`. The client's `celebrate()` in `code-practice.ts` plays both experts' achievements and records
them on the same attempt, so one celebrated in a review is never celebrated again while pairing, and the other way
round. Microfeedback never costs the turn: when the model's answer can't be read with achievements (after the usual re-ask), the turn is asked once more without them. Only the pair scope is asked: Help me, Fix, Next step and the rest are the assistant's own typing, nothing
the learner achieved.

## Visual Cue

When the code being typed has a structure diagram, the same `achievements` list also carries Visual Cue events,
`{"visual_cue": "<element id>"}`. Each reveals one element of the diagram in its place in the sequence. The events play
in the expert's order, which is also why past three achievements the least important are dropped without reordering.
See [visual-cue.md](visual-cue.md).

## Scope

Microfeedback rides on the coach's review and on pairing. Quizzes and the bug hunt keep their own turns. Out of
scope: rule-based correctness, per-keystroke evaluation, and visual dry runs or execution traces.

## Tests

- `tests/test_code_practice_microfeedback.py` covers the server rules: the inputs, new concepts only, the exact piece
  of code, the cap and the expert's order, flagged lines, changed lines on a follow-up, and empty reviews.
- `tests/test_code_assist_microfeedback.py` covers pairing: the turn is told what was celebrated, returns only new
  achievements, skips flagged lines, and other scopes are never asked.
- `src/code-microfeedback.test.ts` covers the playback plan: ordering, the cap, the time budget and deduplication.
