# Animation Presentation

A short animated explanation over a small scene of data structures. It plays inside a presentation, at the moment a
concept is explained, with each step narrated as presentation beats are. For example:
- why an array insert is O(n);
- a monotonic stack popping smaller values;
- a hash map filling up;
- the right way compared with a wrong one.

It is a new content type in the existing presentations, not a presentation system of its own.

## Where it plays

- **The chat's walk-through** (`presenter.ts`, `scene_present`).
  - A beat may carry `animate`, a sentence or two on what to show and on what small example.
  - The animation plays in the view's top-left corner (`#viewport`) after the beat's own words.
  - Its steps are said into the walk-through's message.
- **Type along's presentation** (`code-practice.ts`, `code_assist`): any turn of the assistant, presenter on or off,
  focus mode or not. The Dry run preset asks for one.
  - A step may carry `animate`.
  - Outside focus mode it plays over the main view, as the chat's do: there is room there.
  - In focus mode, where the code is all there is to see, it plays in the code, as the presentation's other drawings
    do: beside the line it is about (or under it when there is no room to its right), scrolling with the code.
  - With the code folded, it plays at the top of Type along's body instead.
  - Its steps are said in the step's voice.
  - It never plays in Visual Cue or the Structure tab.

Both surfaces share everything below them: the field and the rules the presenters are told
(`backend/experts/animation_rules.py`), the expert that plans the animation (`structure_animation`), the engine
(`src/structure/animation.ts`), the view (`animation-view.ts`), and the overlay and playback
(`animation-present.ts`). Only the context each sends, and where the overlay sits, differ.

## Triggers

- **AI-initiated.** The presenter decides an animation explains better than words or a still picture. Examples:
  movement, cost, a dry run, an invariant, a comparison, a skipped step. At most one or two per presentation.
- **User-initiated.** The learner asks: "animate the insertion", "visually dry-run this". Two paths carry the request:
  - The chat agent's `present_walkthrough` tool is told it can animate, so it passes "animate ..." on rather than
    asking for drawings.
  - In Type along, the request reaches `code_assist` directly.

Each animation is requested as soon as the beats or steps arrive, so it is usually ready by the time its beat plays.

## What the expert writes

`structure_animation` (backend `handlers/structure_animation`, `modules/structure_animation`) answers in the line
adapter's flat format: no escape layer, one level deep.

| field | what it is |
|---|---|
| `title`, `layout` | a short title; `column` or `row` |
| `shapes[]` | `{id, kind, label, values, keys, edges, order, reuse, note}`: each data structure as it starts, values comma-separated. `reuse` copies a shape of the lesson's Structure diagram by id (its kind, label, header) with `values`/`keys` as the example's |
| `steps[]` | `{say, action, target, targets, index, index2, value, key, tone, expect, save, go}`: one or two spoken sentences and at most one action |

**What it is given:**
- the topic;
- the context: the lesson, the question, what was just said, the code;
- the lesson's Structure diagram, when the code has one: the Code panel's file in the chat, or the scoped Visual
  Cue diagram in Type along.

The presenters themselves get only a one-line-per-shape summary (`structureSummary`), enough to name shapes to reuse.

## The engine: semantic actions, complexity- and abstraction-aware

`planAnimation` turns the steps into frames: logical states of the scene, each entered in one of three ways.

| entered | meaning |
|---|---|
| `seq` | one piece of an operation's work, in its turn |
| `together` | a change of no order (a highlight, a layout adjusting) |
| `jump` | a state set directly (back to a fork point) |

What each operation shows:

| structure | operations | what is shown |
|---|---|---|
| array | insert, append, remove, update, swap, access, copy | insert: room opens at the end, then each later element shifts right, last first, one `seq` frame each, then the value lands. append: placed, nothing moves (amortized O(1)). remove: closes the gap leftwards. copy: one cell's value written over another's (for wrong-way counterfactuals) |
| stack | push, pop, peek | at the top, at once |
| queue, deque | enqueue, dequeue, push/pop front/back, peek | at their end, at once; the others closing up is one `together` frame (layout, not work) |
| hash map | put, get, remove | at once, by key: no buckets, hashing or scan |
| set | add, has, remove | at once, by value |
| linked list | insert, append, remove, traverse | walks to the place node by node, then links at once |
| heap (min or max) | push, pop, peek | sift up / down, one swap per `seq` frame (O(log n)) |
| graph, tree | visit, traverse, add_edge, remove_edge | marks the node or edge |
| value, text | set | the value changes |
| any shape | set_values | its contents set directly: a state change, no work shown |
| anything | highlight, unhighlight, compare, show, hide, note | attention, no data |

**How frames are built:**
- **Identity.** Every element gets a stable id when the scene is prepared, so the view follows it as it moves.
- **Gaps.** A gap opened for an insert is drawn dashed. It is a place, so it never moves itself.
- **Reserved room.** Room each structure grows into is reserved in every frame, as hidden padding. Nothing moves
  just because something beside it grew.
- **Expected state.** `expect` on a step is checked against the action's result. When they differ, the expected state
  is shown as a plain state change, never as the action's wrong work, and the mismatch is listed.

**States and forks.** `save` names the state a step ends in, and `go` jumps back to it before a step (`start` is
always saved). A fork is planned as start → right → start → wrong and played linearly.

**Extending.** Add an operation to `OPERATIONS[kind]` and a case to `act` that mutates the scene and emits its
frames. Every operation is generic to its structure, never to an algorithm.

## The view

`createAnimationStage` lays out every frame up front with the existing layout (`layout.ts`) and drawing (`view.ts`
`draw`).

**Layout:**
- **Scale.** The whole animation keeps one scale, the union of all frames.
- **Placement.** A frame whose layout moved as a whole is shifted back, by the median movement of what persists, so
  what stays, stays.

**Transitions** (Web Animations API; the browser interpolates):
- **Persisting parts.** A part in both frames, with the same size and text, slides from where it was and changes
  colour.
- **New parts** fade in.
- **Removed parts** fade out where they were.
- **Jumps.** A `jump` cross-fades the whole picture.

Playback is per step: `play(step)` plays its frames, and `show(step)` restores its end state at once.

**Size.** The box is as small as its scene (the drawing at 1.35×, laid out compactly), never larger than its room.
It is placed again when its container resizes, until the learner drags it by its title bar; then it stays where
they put it.

## The card

Its title bar holds the title, an "illustration" tag, and four buttons:
- **Copy** puts the animation's JSON on the clipboard: the scene and steps it was planned from (`plan.source`).
- **{}** shows that JSON in the card in place of the drawing; again, the drawing.
- **Pin** keeps the card on screen: the presentation ending, Reset or another animation no longer closes it, only
  its ×. It also saves the animation for where it was shown (`animation-store.ts`, IndexedDB `algebench-animations`):
  the lesson, the scene and the step. Unpinning removes it.
- **×** closes it, pinned or not.

**Bringing one back.** Visual Cue's bar and the Code panel's Structure tab show a ⋯ button with a count when
animations were pinned for this step. It lists them, newest first; a click brings one back, pinned, and plays it once,
each step's words said in the chat's voice and shown under the drawing. Closing the card stops its voice; anyone else
starting to speak stops the replay. Type along brings it back where its own would play, the
Structure tab over the main view. Each row's × removes the pin. The record keeps the scene and steps, never the
frames: it is planned again when it comes back.

## Speech and lifecycle

`playAnimation` plays each step's frames and says its words, and moves on when both are done:
- **Voice.** The surface's own speech is used: the presenter's `speak` in the chat, Type along's `say`. The next
  line's audio is prepared ahead.
- **Stopping.** Stopping the presentation stops the animation.
- **Closing.** The overlay closes a moment after the presentation ends, or with its ×, unless it is pinned. Its
  "illustration" tag says it is an example, not the learner's code running.
- **Nothing else changes.** The lesson's diagram, Visual Cue, the code and the run are untouched.

## Safety

The expert's answer is untrusted data:
- **Fixed vocabulary.** Kinds and actions come from fixed sets, and ids must be names.
- **Valid targets.** Targets must be shapes of the scene.
- **Bounds.** Numbers are bounded and integer, and text is capped.
- **Limits.** At most 8 shapes, 24 items per shape, 30 steps, 8 actions per step, 260 frames and 12 saved states.
- **Never fatal.** An action that can't be done, or that trips over anything, is skipped and listed (`plan.problems`,
  in the console); the rest plays.
- **Nothing executed.** Nothing is executed or injected: shapes are drawn by the structure renderer, text only as
  text.

## Not yet

- **Step replay.** Replaying a Type along step replays its words and marks, not its animation. A chat walk-through's
  Replay does replay its animations, with the plans cached on the beats.
- **Trace-derived animations.** None from a real execution trace yet: every animation is an illustration. The model
  can take states from a trace later, since the engine is independent of where its states come from.

## Tests

- `src/structure/animation.test.ts`:
  - insert shifts one at a time, last first, and its work grows with the elements after the index;
  - append moves nothing;
  - hash map operations happen at once;
  - a monotonic stack; a heap sift;
  - a fork with a jump and a wrong-way overwrite;
  - expect mismatches; refused actions;
  - sound frames with reserved room;
  - the expert's answer to a scene, with a reused shape copied and the source untouched.
- `src/structure/animation-store.test.ts`: pins listed by where they were shown, newest first; unreadable records
  skipped; deleting; no IndexedDB rejecting.
- `tests/test_structure_animation.py`:
  - the expert's inputs and answer;
  - both presenters sharing the field and the rules.
- `tests/test_scene_present_handler.py` covers `animate` kept on a beat.
