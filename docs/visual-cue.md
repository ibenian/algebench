# Visual Cue

Progressive disclosure of a code file's pre-authored structure diagram in **Type along**. As the learner writes the
solution, the elements of its diagram appear one by one: the hash map once they create it, the complement once they
compute it, the lookup arrow once their code makes the lookup. The algorithm's structure emerges as they build it.

Visual Cue extends [microfeedback](microfeedback.md) (Instant Feedback). It is not a separate AI feature:

- **The expert decides** what to reveal and when.
- **Instant Feedback carries the events**, in order.
- **The client keeps the disclosure state** and draws the existing diagram ([structure-diagrams.md](structure-diagrams.md)).

## The event sequence

The coach's review (`code_practice`), and the pairing turn (`code_assist`, scope `pair`), already return
`achievements`. That list is now an ordered sequence of two kinds of event:

```json
{"achievements": [
  {"concept": "value-to-index-map", "message": "You initialized a map for previously seen values.", "line": 2, "importance": 2},
  {"visual_cue": "seen"},
  {"concept": "complement-lookup", "message": "You derived the complement of the current value.", "line": 4, "text": "goal - num", "importance": 3},
  {"visual_cue": "other"}
]}
```

The events follow these rules:

- **Two kinds of event.** An event is either a conceptual achievement (as before) or a Visual Cue,
  `{"visual_cue": "<element id>"}`, and nothing else.
- **Free mix.** Cues may follow an achievement, stand alone, or come several in a row. There is no one-to-one
  pairing and no predefined mapping or order: the expert places them.
- **Played in order.** The client plays the events in the order the expert gave them. Past three achievements, the
  least important are left out, and the order stays the expert's.
- **Compatible.** An answer with achievements only plays exactly as before.

A lesson whose code has no diagram never gets a cue.

## What the expert is told

When the file being typed has a `structure`, the request carries
`visual: {diagram, ids, revealed}`:

| field | what it is |
|---|---|
| `diagram` | the structure as the lesson authors it |
| `ids` | every id a cue may name (`elementIds` in `src/structure/model.ts`): each element's address and each connection's id |
| `revealed` | what this attempt has revealed already |

- **Its own context.** The request carries this context itself, separately from the chat panel's global context,
  which is untouched.
- **Always sent.** It goes with every review and pairing turn, whether or not the diagram is on screen.
- **No extra calls.** Revealing adds no AI call.

`backend/experts/microfeedback.py` holds everything both experts share:

- **The input.** `VisualContext`, and `visual_input` renders it for the model as the diagram JSON, `ids:` and
  `revealed:`.
- **The rules.** `VISUAL_CUE_RULES`, appended to the achievement rules:
  - reveal an element only when the learner's own code establishes what it stands for, judged by meaning (names,
    order and style may differ);
  - reveal the smallest true element;
  - reveal a connection only when the code makes that relationship, not just because both its ends are visible;
  - never name an id that is not listed or is already revealed;
  - never invent or describe anything.
- **The checks.** `select_achievements` keeps a cue only when:
  - its id is in `ids`;
  - it is not already in `revealed`;
  - it has not appeared earlier in the same answer;
  - the answer has no more than 8 cues before it.

  A cue's achievement may be dropped while the cue is kept: a concept celebrated before can still reveal what it
  stands for.

The client checks the same things again (`planFeedback` in `src/code-microfeedback.ts`). An invalid cue is skipped and
never interrupts the rest of the sequence.

## Disclosure state

- **Kept on the attempt.** What is revealed is kept on the attempt (`Attempt.revealed` in `src/code-practice.ts`).
  It is persisted with it, one per lesson and block.
- **Reset starts afresh.** Reset, like any new attempt, starts with nothing revealed.
- **Edits hide nothing.** Editing or deleting code never hides what was revealed: disclosure is accumulated
  progress within the attempt.
- **Recorded at once.** A cue is recorded the moment the answer arrives, so it lasts whatever happens to playback.
- **Shown in its turn.** The view shows each cue when its turn comes, after the achievement before it.
  - **On screen:** each reveal fades in, gets a short moment (`CUE_MS`) and plays its own soft chime
    (`playChime('reveal')`) when speech is on. The chime is two notes, lower and gentler than an achievement's
    sparkle, so the two are heard apart.
  - **Off screen:** it costs no time, and the playback runs at its usual pace.
  - **Interrupted:** if the learner types on, what is left is revealed at once.
- **Idempotent.** Revealing an element twice does nothing.
- **Complete code shows it all.** The code is complete when the coach's review says so: its `complete` field is true
  when the WHOLE block is written and correct by meaning, whatever section the review focused on, and never while a
  note is open on any line. The success cheers for the whole block (100% from memory, every line right) count too.
  The attempt is then marked done (`Attempt.visualDone`).
  From then on, Hidden and Partial show the whole diagram as Full does, caption and highlights included. So does the
  Structure tab with the code hidden. The hint is cleared, the coach is told everything is revealed, and Reset hides
  it again.
- **Independent of presentation.** The state does not depend on the tab, docking, panel size, or Hidden/Full mode.

## What a reveal shows

`src/structure/disclosure.ts` decides this. It is pure, and it works over one fixed layout, so nothing moves when an
element appears.

- **An element.** It shows itself and everything inside it, plus the frame, title and label of what contains it. It
  does not show its siblings: revealing `cache.a.value` shows the `cache` table and that cell only.
- **A connection.** A link, pointer, range or graph edge shows itself and the elements it joins, so it never
  dangles. Two visible elements never show the connection between them by themselves.
- **Structural joins.** A tree's edge to a child, or a list's arrow between two nodes, shows once both of its ends
  do.
- **Given elements.** The diagram's `given` elements show from the start. These are the problem's inputs.
- **Kept for the full view.** The caption and highlights mark the solution's story or moment, so they show only in
  the full view.

Every drawn primitive carries its owner (`Prim.own` in `layout.ts`). A hidden part is out of sight, out of
find-in-page and out of the accessibility tree (`.sv-concealed` in `static/style.css`).

## In focus mode

Visual Cue appears in Type along's focus mode when the code has a diagram.
While two versions are compared (Compare, Alternatives) it is a tab, even if docked; it docks again when the comparison closes.

| control | what it does |
|---|---|
| **Your code / Visual Cue** tabs | on the editor's header: one or the other fills the space |
| **Dock** (icon on the Visual Cue bar) | the diagram docks to the right of the code, with a splitter to resize it (double-click resets it); undock returns it to its tab |
| **Hidden / Partial / Full** | how much of the diagram shows (see below) |

The three display modes:

- **Hidden** (the default) shows only what is revealed.
- **Partial** shows the same, plus the silhouette of everything still to come: faint dashed outlines with no text,
  values, formulas or labels (`looks` in `disclosure.ts`). The learner sees how much there is to build, but not what
  it says. Highlights and link-label backings stay hidden in Partial too.
- **Full** shows the whole diagram.

None of the three changes what is revealed.

- **One renderer.** Both layouts share one renderer and one disclosure state.
- **Saved preferences.** The tab, docking, width and mode are view preferences, saved like the editor's own.
- **The Structure tab follows Hide code.** The Code panel's **Structure** tab shows the complete diagram, unless
  the code is hidden (**Hide code**). Then it hides the solution too: it draws as Visual Cue's Partial mode does: what
  Type along has revealed and the given inputs, with everything else as wordless silhouettes. A note says so, and the
  tutor is told only that much.

## The Algorithm Recipe

A code file's `recipe` (its steps as a cheat sheet, drawn under the diagram) is revealed exactly as the diagram is:

- **Told to the expert beside it.** `visual` carries `recipe` next to `diagram` (either may be missing), and `ids`
  lists the recipe's ids with the prefix `recipe:` (`recipe:s2`, `recipe:link-1`). One list, one set of checks: a
  cue, a hint or a reveal names either drawing.
- **One piece of code may reveal both:** the map in the diagram and the recipe step that creates it.
- **The same view.** Hidden, Partial and Full, the hint, the laser pointer, completion and Reset apply to both. A
  recipe with no diagram is revealed too.
- **The Code panel follows it too.** With the code hidden, its recipe shows only what Type along has revealed, as its
  diagram does.

## Authoring

Any diagram works as it is. Three optional fields help Visual Cue:

- **`function`** on a shape or group names the function it draws. In a file whose diagram draws several functions,
  Visual Cue (and the expert) get only the parts for the function being typed, plus those that name none. The rest,
  with their links, pointers and highlights, is left out.

- **`given`** on the diagram lists the elements shown from the start: `["nums", "target"]`.
- **`id`** on a link, pointer or range gives the connection a readable name (`"lookup"`). Without one it is
  `link-0`, `pointer-0`, `range-0`.

## Visual Hint

The **Hint** button on the Visual Cue bar fades in the next element for a moment (about two seconds), then fades it
out again.

- **Named by the expert.** The same answer may end with one `{"next_cue": "<id>"}` event: the element the learner's
  code should establish next, the smallest one, in the order the algorithm builds it. It comes from the review that
  already runs, so there is no extra AI call, no fixed order and no milestone list.
- **Checked.** The server keeps it only when it names an element of the diagram that isn't revealed, isn't given, and
  isn't revealed by this same answer. The client checks this again (`nextCueOf`).
- **Kept on the attempt** (`Attempt.hint`) until another is named or the element is revealed.
- **Reveals nothing.** It never marks the element as revealed or achieved.
- **When disabled.** The button is disabled with no hint, in Full mode, and while a hint is still fading out.

## Not yet: Ghost

A faint outline of the single next element could reuse the same `next_cue`. Partial mode already shows the
silhouettes of everything still to come.

## Tests

- `tests/test_code_practice_microfeedback.py` and `tests/test_code_assist_microfeedback.py` cover:
  - the diagram given to the model;
  - the expert's order kept;
  - compact cues;
  - a cue standing alone, or after a concept celebrated before;
  - unknown, revealed or repeated ids dropped;
  - one hint, last, never on an element that is shown.
- `src/code-microfeedback.test.ts` covers the plan and the hint (`nextCueOf`):
  - order;
  - validation and idempotence;
  - no cues without a diagram;
  - cues not taking the achievements' time.
- `src/structure/disclosure.test.ts` covers disclosure:
  - connection ids;
  - `given`;
  - an element whole, or nested alone with its container's frame;
  - links revealed only on their own, with their ends;
  - list and tree joins;
  - graph edges;
  - positions and repeats;
  - Partial's silhouettes, which are wordless and never include highlights.
