# Notebook and adaptive exploration

The Notebook is the student's own learning surface: named notebooks of **cells** that keep what an exploration
produced — questions (the student's and the AI's), answers, expert evaluations, explanations, structure diagrams,
animations, code snippets and cheat-sheet cards — with references back to where each came from. It is global (not
part of a lesson), persists in the browser (IndexedDB), and works with the existing Chat as its conversational side.
A separate, global **Concept Progress Index** records, per Knowledge Graph concept, how much the student has met and
demonstrated it; the expert that writes the next question reads it.

This document is the design (§1–§8), the first-iteration plan (§9), and the planned next iteration (§10).

## 1. What already exists, and what is reused

| Need | Reused as is | Where |
|---|---|---|
| Static visualizations | Structure diagram schema and renderer (`renderStructure`, `normalizeDiagram`) | `src/structure/model.ts`, `view.ts` |
| A diagram *from an LM* | The animation expert's shape vocabulary (`AnimShape`: id, kind, label, values, keys, edges…) and its client-side validation (`animationFromExpert`), which turns shapes into a structure diagram | `backend/experts/modules/structure_animation/signature.py`, `src/structure/animation.ts` |
| Animations | The `structure_animation` expert (`animate()`), the planner (`planAnimation`) and the animation card (`openAnimationOverlay`) with its own player, steps, seek, voice | `modules/structure_animation/intent.py`, `src/structure/animation-present.ts` |
| Markdown + math | `renderMarkdown(md, {untrusted: true})` | `src/labels.ts` |
| Code snippets | `highlightCode` / `paintTokens` | `src/code-highlight.ts` |
| Expert framework | `@register_handler`, `POST /api/expert/{name}`, `scoped_lm`, `make_adapter(line_oriented=True)`, `retry_on_parse_error`, `speaks=True` | `backend/experts/` |
| Client expert call | `invokeExpert(name, body)` | `src/expert-client.ts` |
| Chat context per turn | `buildChatContext()` → `runtime.*` → `build_system_prompt` sections (fresh every request, never in history) | `src/chat.ts`, `backend/agent_tools.py` |
| CTX inspector | The status bar's CTX popup lists the system prompt's `## ` sections; a `## Notebook` section shows up there by itself | `src/json-browser.ts` |
| Chat tools | `FunctionDeclaration` + server ack + client branch (as `set_language`) | `backend/agent_tools.py`, `server.py`, `src/chat.ts` |
| KG scope | `getKnowledgeGraphContext()` (visible concepts, focus, scope) and `knowledgeStore` (concept labels, definitions, lessons) | `src/graph-explorer/knowledge-app.ts` |
| Navigation | `applyViewState` + `pushView` (lesson/scene/step), `revealCodeLines` (code), `openConcept` (KG) — as the Learning Plan does | `src/view-state-bridge.ts`, `src/code-panel.ts`, `knowledge-app.ts`, `src/plan-ui.ts` |
| IndexedDB | The stores' pattern (lazy connection, injectable factory for tests, reject when unavailable) | `src/structure/animation-store.ts`, `src/plan-store.ts` |
| A global panel | The left dock's tabs (`data-dock-tab`, `#dock-tab-<name>`, `setDockTab`) | `static/index.html`, `src/graph-view.ts` |

**Not found, so made new (small):** no generic "structured question" schema, no expert that writes a static
diagram, no cheat-sheet card component. Questions and evaluations are new expert programs; their diagrams use the
animation expert's shape vocabulary (so there is still one visual language); a cheat-sheet card is a cell of
markdown plus an optional diagram, drawn by the existing renderers.

## 2. Architecture and data flow

```
 Notebook tab (left dock) ──ops──▶ notebook/ops.ts ──invokeExpert──▶ POST /api/expert/notebook_question
        ▲                              │   ▲                         POST /api/expert/notebook_evaluate
        │ render (existing renderers)  │   │                         POST /api/expert/notebook_explain
        │                              ▼   │                         POST /api/expert/structure_animation (Animate)
  notebook/store.ts (IndexedDB: notebooks, progress)
        ▲
 Chat agent ── tool `notebook` ──▶ chat.ts dispatch ──▶ the same notebook/ops.ts functions
 buildChatContext() ── runtime.notebook (compact, per turn) ──▶ agent_tools.notebook_section → "## Notebook"
 Animation cards, Structure tab ── contributeToNotebook(cell) ──▶ appended to the active notebook
```

- **One request per logical operation.** Generating a question, evaluating an answer, and explaining each go to one
  backend handler, which runs every DSPy program the operation needs (the question/evaluation/explanation program,
  then `structure_animation.animate()` when it asked for an animation) and returns a complete result.
- **Manual and conversational entry points converge** on `notebook/ops.ts`: the tab's buttons and the chat tool call
  the same functions.
- **The chat can add anything** with its `notebook` tool (`runNotebookTool`): the student's question, answered
  (`explain`) or only noted (`record_question`); its own words (`note`, a text cell); a question it asked in the chat
  (`ask`: options lettered A, B, C…, its key by letter, a question cell the student answers here); the animation or
  diagram on screen as it is (`keep`); a new animation of a topic (`animate`); a card; the next question. The experts
  can't see the screen, so for what the student is looking at ("add this step", "quiz me on this") the chat passes a
  `prompt` with its specifics (the lesson step and caption, the code line, the values), which reaches the question,
  explanation/card and animation experts as their `focus`; "add this step" is a card on that step.

## 3. Notebook and cell model

```ts
Notebook { id, name, createdAt, updatedAt, workingCellId: string | null, cells: Cell[] }

Cell = { id, createdAt, source?: SourceRef, concepts?: string[] } & one of
  {type: 'text',     title?, markdown}                         // explanation / note
  {type: 'student',  text}                                     // the student's question
  {type: 'question', question: Question, response?, evaluation?}  // an AI question, answered and evaluated in place
  {type: 'diagram',  title?, diagram}                          // structure diagram JSON (model.ts), as authored
  {type: 'animation', title?, animation}                       // Animation (scene + steps), re-planned to play
  {type: 'code',     path?, language, code}
  {type: 'card',     title, markdown, diagram?}                // cheat-sheet card

Visual   = { diagram?: StructureDiagram; animation?: Animation }   // what questions, options and evaluations carry
Question = { kind: 'single' | 'multiple' | 'free', prompt: string (markdown), visual?: Visual,
             options: {id, text, visual?}[], reasoning: 'none' | 'optional' | 'required',
             concepts: string[], difficulty?, key: {correct: string[], answer: string, criteria: string} }
Response   = { choices: string[], text: string, at }
Evaluation = { id, score: 0..1, verdict: 'correct' | 'partial' | 'incorrect', feedback (markdown),
               concepts: {id, score}[], visual?: Visual, at }
SourceRef  = { lesson?, lessonTitle?, scene?, step?, code?: {path, from?, to?}, concept? }
```

- **Snapshots.** A cell keeps the *content* (diagram JSON, the animation's scene and steps), never a reference to
  lesson state; later edits to a scene don't change it. An animation is re-planned from its source when drawn
  (`planAnimation`), exactly as a pinned animation is brought back, so it keeps the card's interactive player.
- **The answer key** (`question.key`) is stored with the question but never drawn until the question is evaluated,
  and is only sent back to the evaluator.
- No `learningContext` field: what to do next is decided each time from the notebook, the index and the student.

## 4. Persistence

IndexedDB database `algebench-notebook` (v1), in `src/notebook/store.ts`, following the existing stores' pattern
(lazy connection, injectable factory, reject when unavailable):

| store | key | holds |
|---|---|---|
| `notebooks` | `id` (index `updatedAt`) | one record per notebook, cells inline (a notebook is a few hundred KB at most) |
| `progress` | `concept` | the Concept Progress Index (§7) |

The active notebook id is a UI preference in `localStorage` (`algebench.activeNotebook`), as the active plan is.
Each change to a notebook saves the whole record (one put); searching is by name over the listed records.

## 5. Working cell and context lifecycle

- `workingCellId` is part of the notebook record, so reopening restores it.
- **Rules** (pure functions in `notebook/model.ts`, unit-tested):
  - appending a cell that *starts a context* — a student question, a generated question — sets it as the working cell;
  - appending supporting content (explanation, diagram, animation, code, card, a captured item) never changes it;
  - the student can set any cell as working (cell menu ▸ *Set as working cell*); clicking, reading, playing don't;
  - deleting the working cell moves it to the nearest earlier context-starting cell (or none).
- **Working context** = the working cell and the cells after it, in order.
- **Chat context** (`runtime.notebook`, rebuilt for every chat request by `notebookChatContext()`, deterministic,
  never stored in chat history): the notebook's name and id, the working cell id, and one short line per cell of the
  working context (at most 12): a question's prompt and option texts, the student's choices and reasoning, the
  verdict, score and feedback; a diagram's or animation's title and shapes; source references. No diagram JSON, no
  frames. `notebook_section()` re-caps it server-side and renders `## Notebook` — which is also what the CTX popup
  shows.

## 6. Expert orchestration

Three handlers in `backend/experts/handlers/notebook/` (one per operation, each one request), with their programs in
`backend/experts/modules/notebook/`:

| handler | programs run | returns |
|---|---|---|
| `notebook_question` | `NextQuestionSig` (question, options, key, concepts, shapes for the question and each option); `animate()` if it asks for an animation in the prompt | `{question}` |
| `notebook_evaluate` | `EvaluateSig` (verdict, score, per-concept scores, feedback, shapes); `animate()` when it decides an animation explains the mistake | `{evaluation}` |
| `notebook_explain` | `ExplainSig` (markdown, shapes, concepts, `form`: explanation or card); `animate()` when it asks for one | `{cells: [...]}` |

The *Animate explanation* action needs no new endpoint: it is one call to the existing `structure_animation`.

- **Visuals.** A program returns `shapes: list[VisualShape]` — the animation expert's `AnimShape` plus `owner`
  (`question`, an option id, `feedback`). The client groups them by owner and turns each group into a structure
  diagram with `animationFromExpert` (the validation the animation pipeline already runs), so a diagram from these
  experts is checked and drawn exactly as an animation's scene is. When a program wants motion, it says so in one
  field (`animate`: what to show); the handler then calls `structure_animation.intent.animate` with that topic and
  the operation's context, and returns the animation's shapes and steps.
- **Expert context** is task-specific, never the chat history or the whole notebook:
  - question: the scope's concepts (id, label, definition), the working context in full (questions with options,
    responses, evaluations), a compact history of earlier questions with their responses and evaluations (also
    outside the working context), the scope's Concept Progress records, the student's direction, a requested kind;
  - evaluation: the question, options, answer key and criteria, the response, the concepts;
  - explanation: the student's question or topic, the working context, the scope.
- Concept ids an expert returns are kept only when they are in the scope it was given.

### Learning objectives and question patterns

**The application decides what to assess; the expert decides how.** A *learning objective* is the cognitive skill a
question assesses: pattern recognition, algorithm selection, invariant reasoning, conceptual transfer, complexity
analysis, trade-off analysis, misconception detection, dry run (tracing an algorithm on a small input). It is independent of the
concept (Monotonic Stack) and of the format (multiple choice). Each objective has *question patterns*, strategies for
assessing it (Complexity analysis: code analysis, amortized analysis, worst-case reasoning, ...), each with a stable
id, a name, an instruction, a one-shot example and, where it helps, a quality criterion.

- **Catalog:** `src/notebook/objectives.ts`, one entry per pattern. Adding a pattern is adding an entry; nothing else
  changes. Examples span domains so the expert doesn't anchor on one algorithm. *Pattern in disguise* (pattern
  recognition) poses a learned problem as a new one, in another domain and wording, without naming its pattern; its
  criterion asks for a key that maps the new problem back, so the feedback explains the transfer.
- **Code completion** is a fourth answer kind (`code`) beside single, multiple and free: a short snippet with one or
  two lines missing (`???` in the expert's `snippet`), which the student writes in place. A pattern lists it in
  `answers` when its activity is writing the key line (solution reconstruction, broken invariant, missing insight,
  incorrect solution, complexity improvement); its brief then says code completion fits, and the expert chooses it
  when the subject has code. The handler keeps a snippet with one or two missing lines, else asks in words. The
  response's `choices` are the written lines; the evaluator judges them by what they do in the snippet, so
  equivalent code counts.
- **Several valid solutions.** Most questions have one right answer and are scored right or wrong. When a question
  asks for an approach that several valid approaches meet with different efficiency, the question expert grades it:
  `solutions` lists the known approaches (complexity, verdict optimal / suboptimal / incorrect, a score it sets for
  the question), and in a choice question each option carries its `score` (its credit). The rubric goes into the
  evaluator's key as a guide: the evaluator judges correctness and efficiency apart (`correctness`, `efficiency`),
  scores an approach the rubric doesn't list on its merits, judges chosen options together as one solution, and points
  a suboptimal answer at its cost without naming the better approach. A correct but suboptimal answer shows (and is
  said) as "Correct · not optimal" with its score; the reference answer lists the rubric.
- **Choice:** the footer's objective button (beside the scope) opens a popup, the scope popup's kind: an objective or
  🎲 Random, and under a chosen objective its question patterns (from the catalog, a pattern's instruction and example
  in its tooltip) with All patterns first, the default. Both are kept per viewer; the button shows the pattern when
  one is chosen. Random takes the objective least used in the last dozen questions, never the previous one, and
  weights dry-run lower so it doesn't dominate; it has no pattern to choose. All patterns takes the objective's one
  used longest ago. A chosen pattern is used every time (`choosePattern`'s rotation never overrides it), and its brief
  asks the expert to make each question differ from earlier ones with the pattern. Changing the objective keeps the
  chosen pattern if the objective has it, by id or by name (Constraint mutation and Generalization are under several),
  else falls back to All patterns (`carryPattern`), so no objective is paired with another's pattern. All of it is
  plain functions of the notebook's question history, independent of the LM, and simple on purpose: an adaptive
  choice can replace `chooseObjective` later.
- **Expert:** the same `NextQuestionSig`, with one more input, `objective`: the objective, pattern, example and
  criterion as a brief. Its instructions say to assess that objective with that pattern, to treat the example as
  guidance (never reproduced with other numbers, names or inputs), to choose the breadth the objective needs, to mix
  presentation (verbal, code, scenario, diagram, comparison, a broken solution), and to raise difficulty by depth,
  not by bigger inputs or longer code. An explicit direction or focus from the student or the chat still wins.
- **Stored:** each question keeps `objective` and `pattern` ids (no new store). The history the expert reads names
  the pattern, so it varies the cognitive step. The objective shows in the question's meta line, the pattern in its
  tooltip. The Concept Progress Index is unchanged; mastery by objective can build on these ids later.

### Next Move questions

A Next Move question (`kind: 'next-move'`) predicts an outcome. A short animated scenario plays and stops at the
critical moment. The student picks what happens next. Once the answer is evaluated, the animation plays on from where
it stopped and shows what really happens, then the evaluation is read. Everything happens in the question's own cell.

- **Asked for:** it is the Dry run objective's Next move pattern (`kind: 'next-move'` on the pattern): chosen in the
  objective picker, or taken in turn by Dry run and Random. The chat's `notebook` tool (`next_question`, kind
  `next-move`) asks one by name, as Quiz Mode does when a prediction tests the idea best.
- **Made:** `notebook_question` with kind `next-move` runs `NextMoveSig` (the scenario up to the critical moment, the
  outcome, the question and options, the key, and what-ifs). It then runs the structure-animation program on both
  parts. The first outcome step's words begin with `NEXT:`; the client removes the mark and pauses there
  (`splitNextMove`). Without a mark, the handler marks the last third.
- **Stored:** the question's `visual.animation` is the whole scenario; `move` holds `pause`, `scenario` and
  `variations`. Before an answer the card holds only the setup steps, so nothing ahead can be peeked at.
- **Follow-ups:** each what-if (another isolation level, the operations in the other order) asks a new Next Move
  question on the same scenario with that one change (`varyNextMove`, the request's `vary`).

### Real question (interview questions)

A Pattern recognition pattern in the other direction: from an established interview problem to its pattern. The student
discovers the approach by talking it through in the chat, with the tutor as interviewer; no code is asked for.

- **Asked for:** the objective's *Real question* pattern (`kind: 'interview'` on it), chosen in the picker, taken in
  turn, or by name from the chat (`next_question`, kind `interview`). Never for a plan's assessment or a check, which
  must be about their own concepts; with cells in scope or a focus, only when the student chose the pattern.
- **Made:** `notebook_question` with kind `interview` runs `RealQuestionSig`: the question program with its own rules
  (the problem comes from the model's knowledge of interviews, and the scope only tells the student's level; nothing
  hints at the pattern). It is stored as a `free` question; its pattern makes it an interview (`isInterview`).
- **Talked through:** while it is the working cell and not assessed (`openInterview`), `runtime.notebook.working` says
  `interview`, and the chat's prompt carries `INTERVIEWER_RULES`. The agent isn't given the answer key. Each exchange is
  kept in the cell's `discussion` (`interviewTurn`), so a reload or a trimmed chat loses nothing.
- **Assessed:** by *Finish and assess*, or by the interviewer closing (`notebook` action `assess`). `notebook_evaluate`
  with `interview` runs `InterviewEvaluateSig`: the usual evaluation, on the conversation, plus a score for each skill
  (comprehension, discovery, reduction, strategy, correctness and efficiency, complexity), whether the solution was
  found independently or with guidance, and how much help it took.

### After a presentation: Quick check and Animation

When a walk-through has played, two chips come first in the suggested prompts (`src/presentation-chips.ts`). That is a
walk-through the chat answered with (`present_walkthrough`), or one the presenter narrated as the lesson played
(`step-player.ts`): each narrated state offers its own, replacing the last. Nothing is made in advance: a click makes
it, and the chip becomes the way back to it. Later clicks show the same one; it is made again only if it is gone. Both read as a learning plan step's question row (`plan-questions.ts`): a pill in the plan's colours
and a link, with a spinner while it is made.

- **Quick check:** one check question (`nextQuestion({kind: 'single', check: true})`, the same short kind a learning
  plan step ends with), on what the walk-through said. Before an answer the pill is the accent's (*Quick check · Ask
  it*, then *Quick check: to answer · Go to the question*); after, it says how it went: *✓ Quick check answered*,
  *◐ partly right* or *✗ not right yet · Answer it again* (`PASS_FROM` / `PARTIAL_FROM`). The notebook judges it as
  any question; a check question's feedback is one short sentence.
- **Animation:** an animation of what the walk-through explained, on a small example (`animateInTab` in
  `visual-tools.ts`: the structure-animation expert, with what it said as context). It is docked in the Code panel's
  Animation tab and played, not put in the notebook: the card's notebook button keeps it there. *Animation · Animate
  it*, then *🎬 Animation · See the animation* (`showVisuals` by its id).
- **Scope:** one set at a time, for the latest presentation, shown only while its step is on screen. Code-practice
  walk-throughs do not offer them.

## 7. Concept Progress Index

Global (not per notebook), keyed by KG concept id, never written into the Knowledge Graph:

```ts
ConceptProgress { concept, exposures, evaluated, mastery: number | null, lastEvaluatedAt: number | null, applied: string[] }
```

- **Exposure** counts cells that presented the concept (a question asked about it, an explanation of it); one per
  cell (key `x:<cellId>`).
- **Mastery** is an EMA of evaluation scores in [0, 1]: `m' = (1 − α)·m + α·score`, α = 0.4 (`MASTERY_ALPHA`).
  A concept never evaluated has `mastery: null` (distinct from low mastery); its first update starts from 0, so one
  correct answer gives 0.4, then 0.64, 0.784, 0.870.
- **Per-concept scores.** The evaluator scores each assessed concept separately (`concepts: [{id, score}]`); a
  concept it did not score falls back to the overall score.
- **Weight.** Evidence of only part of a concept moves mastery by less: `α_w = 1 − (1 − α)^w`, so weights adding up to
  1 move it exactly as one whole answer. `evidence` adds the weights up; under 1, a colour band judges mastery against
  how far it could have come.
- **Idempotent.** Each update is keyed (`e:<evaluationId>`) and recorded in `applied`; applying the same key again
  changes nothing.
- **From outside the notebooks** (`recordOutside` in `ops.ts`), each an exposure and, when judged, a score:
  - *Code finished in Type along* (`code`), section by section, each once per attempt (Reset or emptying the editor
    starts another); finishing the block counts what is left of it, and a block without sections counts as one. The
    candidates are the concepts taught there and those within two links of them in the Knowledge Graph
    (`conceptsNearHere`); the `code_progress` expert chooses which of them the part is evidence of and how much
    (`weight`, up to 1, a whole answer). If it fails, the concepts taught there get the part's share of the block. The
    score is the learner's own: the
    practice score when it matches the lesson's code, else the coach's score less the help taken
    (`finishedScore`). Under 0.4, most of it was the AI's, so it is an exposure only.
  - *A question answered in Type along* (`code-quiz`) and *a quiz answer the tutor judged in chat* (`chat-quiz`, its
    `record_quiz_answer` tool): correct 1, partly 0.5, incorrect 0. A question skipped or shown counts for nothing.
  - Concepts: the ones the tutor names in chat; else `conceptsTaughtAt` — what the lesson maps to this very step and
    the scene's problem, not the scene's whole background.
  - The evidence is kept in the record (`outside`), and `rebuildProgress(notebooks, α, index)` replays it.
- **Derived.** `rebuildProgress(notebooks)` recomputes the whole index from the notebooks' questions and evaluations
  (kept as evidence), so the scoring can change later.
- **Used by** *Generate next question*: the records of the scope's concepts go to the expert, which reads them with
  the actual questions, responses and evaluations, not alone.

## 8. Exploration scope, UI and capture

- **Scope** = the Knowledge Graph's visible concepts when the explorer is open (`getKnowledgeGraphContext()`), else
  the current lesson's concepts (`knowledgeStore`), else none (the expert works from the direction and the notebook).
- **Notebook tab** (left dock, beside Scenes · Math · Code): a header with the notebook picker (search, open, new,
  rename, delete), an auto-speak toggle (on by default; turned off, it stays off) and *Next question*; the cells below. *Next question* asks for no kind: the
  expert picks the kind that tests the idea best (a kind the student asks for in the chat is passed on). Each cell has
  a ○ mark (click: make it the working cell; ● on the working cell, which also has an accent edge), a speaker, and one
  ⋯ menu (*Set as working cell*, *Animate*, *Go to source*, *Delete*). While a question or explanation is being
  written, a placeholder cell at the end says so, and the list jumps to it.
- **Question cell:** prompt (markdown, diagram), options (radio or checkbox, each with its own diagram when it has
  one), reasoning box when allowed, *Submit*; after evaluation: verdict and score, feedback, the evaluation's diagram
  or animation, and *Animate explanation* when there is no animation yet. The cell's speaker reads the question and
  its options only, as written (never rewritten in character first: a rewrite can drop the options' words or answer
  the question); the evaluation has its own speaker (read after the question, it would sound like the answer).
- **Capture** (`contributeToNotebook(cell)`, `src/notebook/contribute.ts`): one mechanism for every activity. It
  appends to the active notebook (creating one when there is none). Wired in this iteration: the animation card's
  title bar (📓) and the Code panel's Structure tab (📓, the diagram with its source). Other activities call the same
  function.
- **Chat tool** `notebook` (`action`: `explain` | `next_question` | `card`, `text`, `kind`): the agent calls it when
  the student explores in the notebook ("why does sliding window fail with negatives?", "ask me a question", "make a
  cheat sheet for this"). The client runs the same op as the buttons; the agent's own reply stays one short line.
- **Scope from the chat:** `notebook` action `scope` sets where Next question draws from, from now on: `scope`
  (`lesson`, `global`, `graph`) and, for named concepts, `concepts`. Concepts are picked in the Knowledge Graph
  (`pickConcepts`, knowledge-app.ts): the graph view shows them, the first focused and the rest around it, and they are
  the scope (mode `picked`) while that focus stays. The learner moving the focus, picking a route or selecting another
  concept takes the scope back. `runtime.notebook.scope` tells the chat what the scope is now.

## 9. First iteration: plan

1. `src/notebook/model.ts` — types, cell ids, append/working-cell rules, delete, compact chat context, expert
   history, visuals from shapes; `progress.ts` — EMA, idempotent apply, rebuild. Unit tests.
2. `src/notebook/store.ts` — IndexedDB (notebooks, progress). Unit test with an in-memory factory.
3. Backend: `modules/notebook/` signatures + intents, `handlers/notebook/` three handlers; tests with the intent
   monkeypatched (as `test_structure_animation.py`).
4. `src/notebook/ops.ts` — create/open/rename/delete, append, set working, next question, explain, submit/evaluate
   (+ progress update), animate explanation, capture.
5. `src/notebook/view.ts` — the tab: picker, cells, question cell, renderers reused. `static/style.css`.
6. Chat: `runtime.notebook` + `notebook_section`; `notebook` tool (declaration, ack, client dispatch, chip).
7. Capture buttons on animation cards and the Structure tab; `embedded` option on the animation card (no dock, pin
   or ×, in the flow) for cells.
8. Validation: JS tests, backend tests, build, browser check of the acceptance list.

## 10. Next iteration (designed, not built)

- **Presentation from a cell.** Every cell keeps a `SourceRef` (lesson, scene, step, code, concept) and its content;
  the existing presenter (`presentQuestion` → `scene_present`) can take a cell's question/evaluation and its source as
  the topic and place, navigate there, and present with the notebook's working context. No new presentation system.
- **KG mastery overlay.** Built: see *Mastery colours* in `docs/knowledge-graph-explorer.md`.
- **Knowledge tracing.** The notebooks keep every question, response, evaluation and concept score with timestamps,
  and the index is rebuildable (`rebuildProgress`), so EMA can be replaced (e.g. BKT) without losing history.

## 11. First iteration: status

**Built** as designed in §2–§8: `src/notebook/` (`model.ts`, `progress.ts`, `store.ts`, `ops.ts`, `contribute.ts`,
`view.ts`), `backend/experts/{modules,handlers}/notebook/`, the chat's `runtime.notebook` / `## Notebook` section and
`notebook` tool, the 📓 capture buttons (animation cards, the Structure tab, selected code lines), and the animation
card's `embedded` mode for cells.

**Deviations from the design, and why**

- *Questions carry static diagrams only* (the question and each option); evaluations and explanations may carry
  animations. A still state is what a question needs to show; motion belongs to explaining.
- *Try again* keeps the earlier attempt in the cell (`attempts`), so the evidence the index is built from is never
  lost, and the chat and the next question see earlier attempts.
- Each question's context line puts the student's answer and the evaluation right after the prompt (before the
  options), so capping a long line never drops them.
- Naming a notebook uses the browser's prompt/confirm dialogs (the existing pattern for a one-field ask).

**Limits**

- The scope is the Knowledge Graph's visible concepts (at most 40), else the lesson's concepts; with neither, the
  expert works from the direction and the notebook alone.
- `rebuildProgress` exists and is tested but has no UI yet (it is for a scoring change).
- The four IndexedDB stores still each carry their own copy of the small IDB helpers; a shared helper is a refactor
  for later, not part of this feature.
