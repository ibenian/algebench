# Lesson builders

Scripts that build **specific lessons**. Each folder generates one lesson's JSON under `scenes/`; none of this
code is loaded by the app, and nothing outside its own folder should import it. General platform features
(new object types, schema properties, renderers) belong in `src/`, not here.

A builder owns everything that only exists to produce its lesson: the generator, any recorded algorithm runs or
example data it reads, and tests that keep the committed JSON in sync with them. `npm test` and the test
type-check include `scripts/lesson_builders/**`, so a builder's tests run with the rest of the suite.

| Folder | Builds | Command |
|---|---|---|
| [`common-algorithm-patterns/`](common-algorithm-patterns/) | `scenes/draft/common-algorithm-patterns.json` | `./run.sh scripts/lesson_builders/common-algorithm-patterns/build.py` |
| [`progressive-algorithm-optimization/`](progressive-algorithm-optimization/) | `scenes/draft/progressive-algorithm-optimization.json` (Progressive Algorithm Optimization: one problem per scene) | `./run.sh scripts/lesson_builders/progressive-algorithm-optimization/build.py` |
| [`test-graph/`](test-graph/) | `scenes/draft/test-graph.json` (graph object test scenes) | `./run.sh scripts/lesson_builders/test-graph/build.py` |
| [`graph-algorithms/`](graph-algorithms/) | `scenes/draft/graph-algorithms.json` (graph algorithms: index and scenes) | `./run.sh scripts/lesson_builders/graph-algorithms/build.py` |
| [`test-array/`](test-array/) | `scenes/draft/test-array.json` (array and dict test scenes) | `./run.sh scripts/lesson_builders/test-array/build.py` |
| [`rate-limiter/`](rate-limiter/) | `scenes/draft/rate-limiter.json` (system design as traced pseudocode: a fixed-window rate limiter) | `./run.sh scripts/lesson_builders/rate-limiter/build.py` |

## Recorded runs: what calls returned

When a recorded run makes a call to one of the code's own functions (`h(start)`, `find(x)`, `dfs(nxt)`), record
what it returned on the frame for that line: `emit(line, message, returns={'h(start)': 6})` in Python builders,
`emit(line, message, status, {'h(start)': 6})` in `algorithms.ts`. The key is the call's source with spaces removed,
exactly as written in the code. The scene's codeRef then gets a `returnsExpr` on its own (`code_ref` /
`returnsRef`), and the Code panel shows `h(start) → 6` beside the call and when the call's name is pointed at. A run
that records none shows nothing, so add them in every new lesson whose code calls its own functions.

## Code annotations: hover explanations

A code file's `annotations` explain its names and parts on hover, under any value the Code panel shows. Document each
function and important variable once by name (`doc('h', ...)` in `graph-algorithms/build.py`), override a name on the
lines where it means something else (a parameter hiding an outer variable: `doc('cell', ..., 'def h(cell)', ..., source)`),
and explain blocks (`doc_block`) and key expressions (`doc_expr`) that deserve it. Write it for every new code file.

## common-algorithm-patterns

- `algorithms.ts`: the Python shown in the Code panel for each pattern, and a recorded run of it: every step's
  variables, the line that last assigned each one (`ln_<var>`), LaTeX explaining how it was computed (`tip_<var>`),
  and each `while`/`if` evaluation.
- `inputs.ts`: the example inputs.
- `build.ts`: lays out the scenes (arrays, labels, wires, charts, docs) from the runs and prints the lesson JSON.
- `build.py`: runs `build.ts` and writes the JSON in the repo's compact-leaves format.
- `algorithms.test.ts`: checks every run against a simple reference, that the committed JSON matches the
  generator, and that every bound expression evaluates.

Set `ARRAY_TEXT=screen` when building to draw array text as screen labels instead of on the arrays' faces.

## progressive-algorithm-optimization

Progressive Algorithm Optimization: one scene per problem. A scene's steps start from a base solution, and each later step
improves it through one conceptual leap, until the final version; prep steps come first when the code needs them.

- `plan.ts`: each problem's discovery plan: the baseline, the target, the versions, and every leap between them
  (prerequisites, the property behind it, the question that opens it, the insight, how it is validated, the complexity
  change, and five tutor hints from an observation to the full explanation).
- `algorithms.ts`: the Python shown for each version and a recorded run of it. A leap's run opens with what to look
  at in the previous version, the leap's question, and its key points, before the improved code runs.
- `build.ts`: lays out the scene. The doc opens with the conceptual-leap count and the ordered list (`leapDoc`); a
  leap's hints go to the tutor as its step's `prompt` (`leapPrompt`).
- `algorithms.test.ts`: every version against an independent breadth-first search (and all versions against each
  other on every small array), the plan's completeness, and that each leap step poses its question before its key points.

## rate-limiter

System design as **traced pseudocode** ([docs/pseudocode-language.md](../../docs/pseudocode-language.md)). The Code
panel shows structured English pseudocode; the Python that actually runs is here and is never part of the lesson.

- `simulation.py`: the pseudocode (`PSEUDOCODE`), a fixed-window limiter in Python (`CounterStore`, `allow_request`),
  and the recorder. Each frame names the pseudocode line it shows by that line's text (`line_of`), with the state the
  simulation held then: the request, the counters and their expiry, which pipes carry something, the decisions so far.
  The example is one run in three parts (`PARTS`), one per step of the scene.
- `build.py`: lays out the one scene (a `system_dag` of client, limiter, API and counter store; the store's counters;
  the log of decisions) and writes the lesson. The doc opens with the conceptual-leap count and the ordered list
  (`LEAPS`), each tied to the step that brings it up; a leap's problem and insight go to the tutor as its step's
  `prompt`.
- Tests: `tests/test_rate_limiter_lesson.py` (the limiter against an independent count; every frame on a real line and
  every line reached; repeated requests on the same lines in order; frames faithful to the store; the committed JSON
  in sync) and `tests/test_pseudocode_lexer.py`.

Other mechanisms (sliding window, token bucket, an atomic distributed limiter) would be further scenes with their own
pseudocode and simulation. Nothing here generalizes over them yet, on purpose.
