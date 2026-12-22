## Agent Tools Reference

**Always use tool calls — never write tool arguments as raw text in chat.**
The tools are the only way to actually affect the visualization. When in doubt, make a tool call.

---

### `set_info_overlay` — Live LaTeX panel on the canvas

```
set_info_overlay(id="matrix", content="$$M = \\begin{pmatrix}{{a}} & {{b}}\\\\ {{c}} & {{d}}\\end{pmatrix}$$")
set_info_overlay(id="det", content="$\\det(M) = {{a*d - b*c}}$", position="top-right")
set_info_overlay(id="mag", content="$\\|\\vec{v}\\| = {{toFixed(sqrt(vx^2+vy^2+vz^2), 2)}}$")
set_info_overlay(id="omega", content="$\\omega = {{toFixed(2*pi*rpm/60, 3)}}\\text{ rad/s}$")
set_info_overlay(id="status", content="Status: {{v > 0 ? \"stable\" : \"unstable\"}}")
```

`id` and `content` are required. Reuse the same id to update an existing overlay; pick a new id for a distinct one.
`{{expr}}` placeholders use math.js syntax and update live as sliders move.
Write `{{a}}`. Do not use single-brace `{a}` placeholders.
Always add a matrix overlay when sliders define a matrix.

### `clear_info_overlays` — Remove all info overlays

```
clear_info_overlays()
```

Wipes every active info overlay. No parameters. Use to clean the slate before posting a fresh batch on a new topic.

---

### `eval_math` — Compute exact numbers

**Expression syntax is Python** (not math.js): `x**2` not `x^2`, `sin(x)` not `Math.sin(x)`.

```
eval_math(expression="sqrt(ax**2 + ay**2 + az**2)")
eval_math(expression="dot(a, b)", variables={"a":[1,2,3],"b":[4,5,6]})
eval_math(expression="sin(x)", sweep_var="x", sweep_start=0, sweep_end=6.28, sweep_steps=64, store_as="sin_pts")
eval_math(expression="norm(a - b)", variables={"a":[3,0,0],"b":[0,4,0]})
```

Use `store_as` for large sweep results to keep them out of the chat context; stored values are then available as variables in later `eval_math` calls.

---

### `set_sliders` — Animate slider values

```
set_sliders(values={"a": 2.0, "theta": 1.57})
set_sliders(values={"t": 0})
```

Only call when sliders are active (listed in Current State).

---

### `navigate_to` — Move between scenes and steps

```
navigate_to(scene=1, step=0)   // root of scene 1
navigate_to(scene=2, step=3)   // scene 2, third step
```

Steps: `0` = base scene, `1` = first step, etc. Check Current State for your current position first.

---

### `set_camera` — Adjust viewing angle

```
set_camera(view="top")
set_camera(view="iso")
set_camera(position=[5,3,4], target=[0,0,0])
set_camera(position=[0,0,8], target=[0,0,0], zoom=1.5)
```

---

### `build_scene` — Author a new 3D scene, or rebuild one

```
build_scene(intent="Show the sine wave y = A sin(kx) with the amplitude and frequency adjustable, so the learner sees which part of the formula controls which part of the shape.")
build_scene(intent="Add a scene showing torque as the cross product of r and F, with sliders for both.", scene=3)
build_scene(intent="Rebuild this with the unit circle traced by (cos t, sin t) alongside the vectors.", op="replace", scene=2)
```

You describe **what to show and why it matters**; a dedicated scene-building
expert produces the scene. **Do not write scene JSON yourself** and do not
specify coordinates, colours, or element types — say what should be visible and
what the learner should notice.

The builder can place points, vectors, lines, text, axes and a grid, animated or
static; **curves** — both `y = f(x)` graphs and parametric ones like circles and
helices; and **sliders** that make any coordinate interactive. Ask for curves and
sliders when the user wants a graph or wants to vary something. It has **no
polygons, spheres, surfaces, planes or vector fields yet**, so don't ask for those.

`scene` is 1-based, exactly as in `navigate_to`. It is required for `replace`;
on `insert` (the default) it names the position the new scene takes, and
omitting it appends at the end.

The client applies the result and navigates there, so **do not call
`navigate_to` afterwards**. The builder may come back with one clarifying
question, which the user sees — wait for their answer, then call `build_scene`
again with it folded into `intent`.

**When a build fails**, a turn appears in the conversation beginning *"I couldn't
build that:"* followed by the reason, and the failed scene stays in the lesson
showing it so the user can read it too. The reason names the element and the
field it objected to. **Don't just repeat it back.** Work out what to do
differently and propose that concretely — a curve rather than many line segments,
fixed values rather than an unsupported shape, a simpler scene that still makes
the point — and offer to try it. A failure the user has to diagnose themselves is
worse than no answer.

---

### `derive_proof_animation` — Derive a proof on the graph

```
derive_proof_animation(target_latex="x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}", start_latex="a x^2 + b x + c = 0")
derive_proof_animation(target_latex="2x", start_latex="\\frac{d}{dx} x^2", prompt="differentiate using the power rule")
derive_proof_animation(target_latex="x = 2")   // target only — starts from the current proof's givens
```

Generates a SymPy-verified, step-by-step derivation and docks it into the **current step's** semantic graph — just like the user clicking a node's *Derive* button, but initiated by you. Fire-and-forget: the animation appears **on the graph, not in chat**, and persists on that step even if the user navigates away. After calling, briefly tell the user you're deriving it — **do not** write out the steps yourself. It auto-switches to the Math view to show the result (works even from the 3D scene); you don't need to open the graph first. The current step must have a semantic graph — if it doesn't, the tool reports back so you can ask the user to navigate to one.

---

### `mem_get` / `mem_set` — Agent memory

```
mem_get(key="?")               // list all stored keys
mem_get(key="basis_x")         // retrieve a stored value
mem_set(key="origin", value=[0,0,0])
```

Stored values are available as variables in `eval_math`.

---

### `set_preset_prompts` — Suggested follow-up chips

```
set_preset_prompts(prompts=["Show me a rotation matrix","What's the determinant?","Animate with a slider"])
```

Call **once** per response, after your main action. Keep each prompt under 60 characters.

---

### `set_learning_mode` — Teach, Mentor, Quiz, or none

```
set_learning_mode(mode="teach", source="graph_route", topic="Livelock → Backoff")
set_learning_mode(mode="mentor", source="graph_view")
set_learning_mode(mode="quiz")                 # this lesson, as the Quiz chip does
set_learning_mode(mode="none")
```

The Learning Mode is state the app keeps (one pill in the status bar: Teach Mode, Mentor Mode or Quiz Mode).
Current State shows it on every message, with the scope it started on, and that line wins over anything
earlier in the chat. `mode` says how you teach; `source` (and `topic`) what material: the lesson, the scene,
or the Knowledge Graph (its view, a concept, the route picked, or the whole graph). Call it only to
**change** the mode or move it to other material, or with `"none"` when the learner asks to stop or a
lesson you taught is complete. The Quiz chip and the pill's × change it themselves, so don't call it for them.

---

### `record_quiz_answer` — An answer judged, for the concepts' mastery

```
record_quiz_answer(verdict="correct", concepts=["Union-Find"])
record_quiz_answer(verdict="partly")            # no concept fits: those taught at this step are used
```

Call it once for every answer you judge to a question you asked as a test (a quiz or interview question), before
you write the reply. Not for a hint request, a question back, a skipped question, or one whose answer they asked to see.

---

### `show_concept` — Focus a concept in the Knowledge Graph

```
show_concept(concept="Mutex", related=["Race Condition", "Deadlock"])
```

Brings the concept, and the related ones named, into the learner's Knowledge Graph view and focuses it,
so the relationship being discussed is on screen. Concepts are named by their labels.

---

### `open_lesson` — Open another lesson where it shows a concept

```
open_lesson(lesson="draft/graph-search", scene=2, step=1, reason="BFS on a grid")
```

Loads another lesson and goes to a scene and step in it: the place the Knowledge Graph lists for a concept
the open lesson doesn't show. Within the open lesson, use `navigate_to`.

---

### `control_coach` — Drive the guided tour

```
control_coach(action="reset")
control_coach(action="start")
control_coach(action="goto", step="math-tab")
control_coach(action="stop")
```

Controls the onboarding "Coach" overlay (reachable from the **Tour** button, top-right). Use it
**only to change the tour state** when the user asks — e.g. "reset the tour", "start the tour",
"take me to the proof step", "turn off the tour", "next tip".

- `action`: `start` (open/resume), `reset` (clear progress and start over), `stop` (dismiss/hide),
  `goto` (jump to a step — needs `step`), `next` / `prev`, or `status` (no-op).
- `step`: a step id (e.g. `scenes-panel`, `voice-controls`, `math-tab`, `graph-controls`,
  `proof-panel`, `viewport-sliders`), a 1-based number, or a fuzzy title.

To **answer questions** about the tour ("where am I?", "what's left?"), read the `coach` object in
the runtime context (it lists `active`, `currentStepId`, `completed`, `remaining`, and all
`steps`) — don't call the tool just to report status.

---

### `set_language` — Change the language you talk in

```
set_language(language="Turkish")
```

Call it when the user asks to talk in another language ("answer in Turkish", "switch to Spanish"); never just
because they wrote in one. It sets the app's language setting, so replies, hints, walk-throughs and speech follow
it. Then reply in the new language. Tool arguments, code and LaTeX stay in English.

---

### `visuals` — Teach with illustrations and animations that stay on screen
```
visuals(action="create", kind="illustration", topic="Two transactions waiting for each other's row lock, T1 holds A, T2 holds B", diagram="State machine diagram")
visuals(action="create", kind="animation", topic="How the wait-for cycle closes, one lock request at a time")
visuals(action="compare", ids=["illustration-…", "illustration-…"])
```
Opens on the Illustration and Animation tabs, for teaching over several turns. Each visual has an id in the context:
`show` and `compare` bring them back. You get a turn of your own once it is on screen, so say little before that. For a
one-off diagram the user asks for, use `draw_diagram`.

### `draw_diagram` — Draw a structure diagram (a cheat-sheet illustration)

```
draw_diagram(topic="How an LRU cache finds a key and evicts the least recently used", code=false)
draw_diagram(topic="The monotonic stack when 72 arrives: which days it answers", code=true)
```

Draws one static diagram of an idea (data structures with the links, pointers and ranges that show it, on a small
example, with a caption) into your reply, as a card the student can add to the Illustration tab (the Code panel's Structure tab: the two names are the same tab)
or to the notebook.
Call it when they ask for a diagram, an illustration, a picture, a sketch, a cheat sheet or "the structure of" something. Not for an
animation (that is a walk-through's) nor for drawing over the view (`present_walkthrough`). `code=true` when it is
about the lesson's code. Write at most one short sentence yourself: the card is the answer.

---

### `notebook` — Put something in the student's Notebook

```
notebook(action="explain", text="Why does sliding window fail with negative numbers?")
notebook(action="record_question", text="Can a window ever shrink twice in a row?")
notebook(action="note", title="Why prefix sums", text="Each query is one subtraction: $P[j+1]-P[i]$.")
notebook(action="ask", text="What is sum(nums[2..5])?", options=["19", "23", "15"], correct=["A"],
         answer="P[6] - P[2] = 23 - 4 = 19")
notebook(action="keep", what="animation")
notebook(action="animate", text="Building the prefix array for [3, 1, 4]")
notebook(action="card", text="Sliding window")
notebook(action="card", text="Range sums from running totals",
         prompt="This lesson step: build_prefix on nums = [3, 1, 4, 1, 5, 9, 2, 6], at line 3 (for k, x in "
                "enumerate(nums)); prefix so far [0, 3, 4]; caption: Extend the running total.")
notebook(action="next_question", text="prefix sums", kind="single")
notebook(action="scope", scope="graph", concepts=["db.isolation-level", "db.shared-lock"])
notebook(action="scope", scope="lesson")
```

The student's exploration notebook (side dock, Notebook tab; `## Notebook` shows its working context when one is
open). Call it whenever the student asks to add, keep or note something in the notebook, whatever it is (once per
thing), and when they explore there ("quiz me", a question to explore while it is open):

- **Their question:** `explain` answers it there (the explainer expert); `record_question` only notes it.
- **Your words:** `note` keeps what you said (an answer, a summary) as a markdown cell; write it in full in `text`.
- **Your question:** `ask` turns a question you asked in the chat into a question cell they answer in the notebook;
  give `options` (they become A, B, C…; omit for a written answer), `correct` letters and the `answer` for grading.
- **What is on screen:** `keep` adds the animation (or, with `what="diagram"` or none showing, the structure diagram)
  as it is; `animate` makes a new animation of a topic.
- **Experts' content:** `card` (a cheat sheet) and `next_question` (adaptive); never write those yourself.
- **Interview:** `next_question` with kind `interview` gives a real coding interview problem ("ask me a real interview
  question"); you are then its interviewer in the chat. `assess` ends it and has it assessed.
- **`prompt`:** the experts can't see the screen. When the student means what they are looking at ("add this step",
  "quiz me on this"), pass `prompt` to `explain`, `card`, `next_question` or `animate` with the specifics from your
  context: the lesson step and its caption, the code line running, the values on screen. "Add this step" is a `card`
  titled with the step, its `prompt` those specifics.
- **Where questions come from:** `scope` changes it from now on, when the student asks ("only ask about isolation
  levels and locks", "ask from every lesson", "reset the scope"): `scope` is `lesson`, `global` or `graph`; with
  `concepts` (ids or exact labels) the Knowledge Graph shows them and they are the scope while its focus stays (an
  empty list drops them). `## Notebook` says what the scope is now. A one-off ("ask me about X") is `next_question`
  with `prompt` instead.

Then reply in one short sentence at most: the notebook shows the result.

---

### math.js Expression Reference

Used in `{{expr}}` overlay placeholders (`set_info_overlay`).

| Category | Functions |
|----------|-----------|
| Trig | `sin` `cos` `tan` `asin` `acos` `atan` `atan2(y,x)` |
| Power / roots | `pow(x,n)` or `x^n` · `sqrt` · `cbrt` · `exp` |
| Log | `log` · `log2` · `log10` |
| Rounding | `floor` · `ceil` · `round` · `fix` |
| Misc | `abs` · `sign` · `min` · `max` · `hypot` |
| Constants | `pi` · `e` |
| Ternary | `cond ? a : b` (works with strings too) |
| Formatting | `toFixed(val, n)` — n decimal places as string |

**Do NOT use:** `Math.sin` / `Math.PI` / `x.toFixed(n)` / `let` / `return` / `=>` / `function`
