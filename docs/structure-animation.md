# Animation Presentation

A short animated explanation over a small scene of data structures. It plays inside a presentation, at the moment a
concept is explained, with each step narrated as presentation beats are. For example:
- why an array insert is O(n);
- a monotonic stack popping smaller values;
- a hash map filling up;
- the right way compared with a wrong one.

It is a new content type in the existing presentations, not a presentation system of its own.

It is not only for code: any idea where data changes is drawn with the same structures, in any lesson (a database's
lock table as a hash map, transactions waiting as a queue, a conflict graph closing a cycle). An animation is its own
small example, so when the learner asks for one it plays whatever the scene is about.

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
| table (database) | insert, select, update, delete | by its key (pk, unique, index): through the index, at once (O(log n)); by the partition key: that partition's rows scanned one by one; by any other column: every row scanned, one `seq` frame each (O(n), a full scan). Insert lands in its partition, a duplicate key is refused (the table shakes). WHERE is `key`: a key value or `column=value`; an update's `value` is `column=value` |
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

**What a change means** (`Frame.fx`, chosen by the engine for each operation, drawn by the view):

| effect | drawn as | used for |
|---|---|---|
| land | drops in from its side (above; a queue's from the right, a deque's front from the left), overshoots a little, glows, and a ring ripples out | append, push, enqueue, insert's value, a new map entry, a set's new value |
| leave | travels off towards its side and fades (a stack's top up, a queue's front left, a removed cell down) | pop, dequeue, remove |
| hop | lifted over to its new place, not slid: a piece of work done to one element | each shift of an insert or remove |
| arc | the two pass each other on opposite arcs | swap, a heap's sift swaps |
| flash | a glow and a ripple, in place | update, a replaced map value, a value set, a graph node visited |
| probe | a ring closes in on it from outside: reached directly, no path | access, peek, get, has, a set's value found |
| miss | the shape shakes | get or has of what isn't there |
| pulse | a small bump | highlight, compare, each node walked |

Also: a gap opens from nothing; a new link or edge draws itself along its length; what an operation is working on is
drawn with a heavier outline.

**The work meter** (`Frame.work`) under the drawing counts the operation's work as it is done, and says what it
costs: "insert · 3 shifts · O(n)", "append · 1 step · amortized O(1)", "push · 2 swaps · O(log n)", "get · 1 step ·
O(1) average". It ticks with each unit, stays until another operation starts (so the steps that point at the result
still show it), and a jump back clears it. Constant costs are green, the rest amber.

**Motion is the content.** The card plays its motion even with the system's reduced-motion setting on: it is shown
because the learner, or their presenter, asked for it.

Playback is per step: `play(step)` plays its frames, and `show(step)` restores its end state at once.

**Size.** The box is as small as its scene (the drawing at 1.35×, laid out compactly), never larger than its room.
It is placed again when its container resizes, until the learner drags it by its title bar; then it stays where
they put it.

## The card

Its title bar holds the title, an "illustration" tag, and its buttons:
- **▶ / ⏸** plays it by itself, or pauses it where it is. ▶ goes on from the step a pause left it at; at the end
  it is ▶ again, and plays from the start. Pausing a presentation's playing takes the card from the presentation,
  which goes on without it. Paused part way through a change, the drawing settles on the frame it had reached.
- **Go to** (the route icon) lists where it can play on from (`keyPositions`): the start, each step, and the ones
  that matter in a fork, marked: the fork point right after a state was saved (◆), and each branch going back to one
  (↩). A pick plays on from there.
- **🔊** says its words (lit, on by default; one setting for every card). Off, the words are only shown under the
  drawing, for about as long as reading them takes; turned off mid-step, the words stop and the step goes on.
- **Copy** puts the animation's JSON on the clipboard: the scene and steps it was planned from (`plan.source`).
- **{}** shows that JSON in the card in place of the drawing; again, the drawing.
- **Pin** keeps the card on screen: the presenter erasing it, a wipe, Reset or another animation no longer closes
  it, only its ×. It also saves the animation for where it was shown (`animation-store.ts`, IndexedDB `algebench-animations`):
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
- **Staying.** Like what the presenter draws, the card stays after it plays, until the presenter takes it off. It
  is listed with what is on screen by the name `animation` (`on_view` in the chat, `canvas_marks` on the code
  canvas), and erasing that name (`erase_draw`, `erase_marks`, or "all") closes it. It also goes when:
  - another animation takes its place;
  - the view is wiped: another scene or step, the presenter off, Esc, Type along's Reset or another block;
  - the learner closes it with its ×.

  A pinned card goes only with its ×. Type along outside focus mode has no code canvas, so there the assistant
  can't take it off; one of the others does. Its "illustration" tag says it is an example, not the learner's code
  running.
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
  - the work counted as it is done, kept while the result is pointed at, with its cost (shifts, a heap's swaps);
  - each change marked with what it means (hop, land, probe, miss, flash, leave, arc).
- `src/structure/animation-store.test.ts`: pins listed by where they were shown, newest first; unreadable records
  skipped; deleting; no IndexedDB rejecting.
- `tests/test_structure_animation.py`:
  - the expert's inputs and answer;
  - both presenters sharing the field and the rules.
- `tests/test_scene_present_handler.py` covers `animate` kept on a beat.
