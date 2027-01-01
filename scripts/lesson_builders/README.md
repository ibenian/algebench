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
| [`test-threads/`](test-threads/) | `scenes/draft/test-threads.json` (thread scenarios: lifecycle, races, locks, deadlock, … each problem and its fix) | `./run.sh scripts/lesson_builders/test-threads/build.py` |
| [`interview-questions-2026/`](interview-questions-2026/) | `scenes/draft/interview-questions-2026.json` (big-tech interview questions of 2024–2026 worth learning, in study order) | `./run.sh scripts/lesson_builders/interview-questions-2026/build.py` |

## Illustration ids

A builder writes the lesson through `stamped(lesson, OUT.stem)` (`backend/visual_identity.py`), which names each
illustration by its place in the lesson ([docs/visual-identity.md](../../docs/visual-identity.md)).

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

System design as **traced pseudocode** ([docs/pseudocode-language.md](../../docs/pseudocode-language.md)): rate
limiting, one mechanism per scene. The Code panel shows structured English pseudocode; the Python that actually runs
is here and is never part of the lesson.

The scenes, in teaching order (each answers what the one before leaves open):

| # | Module | Mechanism | What it adds |
|---|---|---|---|
| 1 | `fixed_window.py` | Fixed window | a counter per user per clock window |
| 2 | `sliding_log.py` | Sliding window log | the last ten seconds exactly, one stored time per request |
| 3 | `sliding_counter.py` | Sliding window counter | an estimate of the same from two counters |
| 4 | `token_bucket.py` | Token bucket | an allowance instead of a history: bursts up to a capacity |
| 5 | `leaky_bucket.py` | Leaky bucket | bursts delayed to a steady rate, not passed on |
| 6 | `gcra.py` | One timestamp (GCRA) | token-bucket behaviour from a single stored time |
| 7 | `concurrency.py` | Concurrency limit | a cap on requests in flight, not on their rate |
| 8 | `atomic.py` | Two servers | the read-then-write race, and the atomic increment that removes it |

- `common.py`: the recorder (`Sim`). A simulation calls `sim.emit(text, message, sets={...}, …)` as it runs: `text`
  names the pseudocode line (by its text, never a number) and `sets` the names that line just gave a value. Each frame
  snapshots what the scene draws: the diagram's texts and active pipes, the store entry by entry, the log of
  decisions, and every name's value with the line that last set it (`<name>Text`, `ln_<name>`).
- A mechanism module holds its `PSEUDOCODE`, the Python that simulates it, its example (`PARTS`: one run in parts, one
  per step of the scene), its names and their hover text (`NAMES`, `FUNCTIONS`), the code's teaching `SECTIONS`, and
  its conceptual `LEAPS`, each tied to the step that brings it up.
- A module may add `NOTES`: named annotations of its own, such as `("REDIS INCR", …)`, which replace the shared
  catalogue's hover text for a technology tag or command (docs/pseudocode-language.md, Technology annotations).
- `sliding_log_redis.py`, `sliding_counter_redis.py`, `token_bucket_redis.py`, `leaky_bucket_redis.py`, `gcra_redis.py`,
  `concurrency_redis.py`: the same mechanism as it is written for
  Redis, with `[REDIS]` tags and real commands. Each is a code file and a run of its own, shown as its scene's last step
  ("On Redis"), and brings one more conceptual leap: a sorted set as the log, a script for several steps, a script that answers with the wait, a slot that
  expires. A step whose code uses Redis labels the diagram's store "Redis".
- The Redis modules that run a script (both buckets and GCRA) also hold the real script (`LUA`, `LUA_PATH`): the Lua that Redis runs for the
  pseudocode's indented block. The builder lists it as a code file of its own, right after its pseudocode, for
  reference only (it is not traced), and links the two with `see` on their hover notes: from the `EVAL` line to the
  script and from the script's opening lines back. The tests run both scripts on a real Redis when `redis-server` is
  installed, and compare their answers with the simulation's.
- `atomic.py` runs two servers on one store with their steps interleaved. Its first step plays the race on the first
  scene's pseudocode (the fixed window); its second plays the same requests on its own, atomic version, written with `[REDIS] INCR` and `[REDIS] EXPIRE`.
  Its `timeline` draws the race on two charts over the run's execution states: a lane per server (read, decide, write, in
  the order they interleave) and the store's counter, with the value each server decides on held from its read to its
  write. In the race both hold a stale 2 while the counter passes the limit; with `INCR` each read is its write.
- `build.py`: lays out every scene the same way (a `system_dag` of client, limiter, API and store; the store's
  entries; the log of decisions; the function's names as value rows) and writes the lesson. A scene's doc opens with
  the conceptual-leap count and the ordered list; a leap's problem and insight go to the tutor as its step's `prompt`.
- A mechanism may add to the shared layout: `INFO` (short info panels per step, one optionally tied to a request's
  time), `timeline(col)` (extra elements for its traced steps, bound to the trace), `explore(...)` (a first step with
  sliders of its own in place of a run) and `VIEW` (the scene's range and camera). `sliding_counter.py` uses all four:
  its playground step drives a timeline chart and an estimate chart from three sliders, and its traced steps show the
  same two charts bound to the run.
  `leaky_bucket.py` has a playground too (`explore`, `EXPLORE_LINE`). Its charts cannot be computed by an expression,
  since whether a request gets in depends on the ones before it, so every setting of its sliders is simulated when the
  lesson is built (`simulate`, `PLAY`) and the step reads the row for the sliders' values from a data table.
  Every scene but the last now opens with such a playground. `playground.py` holds what the newer ones share (the
  stream of requests, the pieces of a chart, the step around them); the fixed window, the sliding log, GCRA and the
  concurrency limit each add their own `simulate` and their two charts.
- `runcharts.py`: the charts beside a run's steps, with every user of the run on them at once (a timeline lane and a curve per user,
  drawn solid up to the run's clock). Every mechanism but the atomic one uses it through `timeline(col, frames)`; the atomic one draws charts of its own.
- A mechanism may carry derivations (`PROOFS`), shown in the scene's proof panel; its steps name scene steps by id (`sceneStep`) and the
  builder turns them into indices. `leaky_bucket.py` derives the leaky bucket from the token bucket in symbols (level = capacity − tokens).
- A mechanism may also add `CODE_DERIVATIONS` ([docs/code-derivations.md](../../docs/code-derivations.md)), listed in the lesson's `codeDerivations`.
  `leaky_bucket.py` has one from the token bucket's code to its own: `REWRITES` changes a few lines at a time, each step keeps the code
  it ends on (`code`), and the builder checks that the last is the leaky bucket's pseudocode. `LUA_REWRITES` does the same on the two
  Redis scripts (token bucket Lua → leaky bucket Lua); the tests run every step's script on a real Redis and check it accepts what the token bucket does.
  `atomic.py` has one from the fixed window's read-then-write to its atomic increment: count before deciding, then one `INCR`.
  `code_derivation` (in `common.py`) applies a module's `REWRITES`.
- `knowledge.py`: the lesson's `GLOSSARY` (terms the scene text uses, linked where they first appear) and its
  Knowledge Graph (`CONCEPTS`, `RELATIONS`). Concept ids are namespaced `sysd.` (system design), for other
  system-design lessons to reuse. A concept's places are written by scene id and step id and resolved to indices at
  build time. A function's hover note, and a Redis command's, names the concept it explains (`FILE_CONCEPT`,
  `COMMAND_CONCEPT`), which gives the note a Knowledge Graph button.
- Tests: `tests/test_rate_limiter_lesson.py` (each simulation against an independent restatement of its rule; every
  frame on a real line and every line of every file reached; repeated calls on the same paths; values and the lines
  that set them; the race and its fix; the committed JSON in sync), `tests/test_pseudocode_lexer.py`,
  `tests/test_pseudocode_symbols.py`.

To add a mechanism: a new module with the same names, added to `MECHANISMS` in `build.py` and `ORDER` in the test, with
a reference function there.

## interview-questions-2026

The interview questions Meta, Google, Amazon, Apple and Netflix asked in 2024–2026 (and the common one for ML/AI
roles) that are worth learning, picked from a 164-question research report and put in study order.

- `questions.py`: every question in study order: its tier (learn first, learn next, system design, skim), short name
  for the map, difficulty, pattern, why it is in the list, follow-ups, one row per company that asked it (as asked,
  level, round, when reported, kind of evidence), the scenes of other AlgeBench lessons that already teach it, the
  questions it builds on, and the steps its scene will have.
- `build.py`: the index scene (a clickable map coloured by tier, the study-order table, the questions by company, and
  one step per company that lights only that company's questions) and one scene per question (its facts, its
  companies, links to the lessons that teach it and to what it builds on, the way back to the map and on to the next
  question, and its steps, laid out with their visualizations still to come). A question listed in `BUILT` gets its
  steps, data and code files from its own module instead, and its steps keep only the grid.
- `lru_cache.py`: the LRU Cache question built out: the nine calls and what each returns, a run of the brute-force
  version (a dict and an order list), the insight (one frame of the map pointing at list nodes), a run of the optimal
  version that draws the real nodes and their next/prev pointers as they stand after each line, and the thread-safe
  follow-up, with the three Python versions as code files. Each file has sections, annotations (named as the Code
  panel hovers them: `self.map`, not `map`), an illustration (`structure`) and a recipe, and its notes link to the
  Knowledge Graph.
- `serialize_tree.py`: the Serialize a Tree question built out: two trees with one preorder, the markers that part them,
  the recorded write and read of one tree (its links appear as the code sets them), and the follow-ups: level order with
  a queue, a search tree without markers, an N-ary tree with counts. Five Python versions; the tests bring every small
  tree back through each.
- `word_break.py`: the Word Break question built out: the call tree of the plain recursion and of the memoized one (on a
  string that has no split), the table over prefixes with each word drawn as a bar over its letters, and the follow-ups:
  the longest-word limit, a trie, and every sentence (Word Break II). Six Python versions; the tests compare them with
  each other on every short string.
- `min_window.py`: the sliding-window question built out: the brute force that leaves the first covering window of each
  start as a bar, the insight read off their right ends, Minimum Window Substring in one pass (first one loop
  that moves one end a turn, then a for with an inner while), the longest window without repeats, and the follow-ups: a window of fixed size (anagrams) and at most k distinct letters. Eight Python
  versions (the anagrams twice: counting what is missing, or what is matched; k distinct twice: the keys of a dict, or a number beside it); the tests compare them with a plain search on every short string.
- `intervals.py`: the Merge Intervals question built out: the brute force that searches for any two that overlap, the
  sorted pass, the gaps between the merged ones, inserting one more, what two lists share, keeping as many as
  possible, and the rooms needed at once (a heap of end times, a sweep over events, and jobs that run past midnight).
  Nine Python versions; the tests compare them with a count of what covers each point, on every small set.
- `merge_lists.py`: the Merge k Sorted Lists question built out: collect and sort, one list after another, a heap of
  the heads, pairs in rounds, and sorted runs too big for memory. The nodes move as the code links them, and the arrows
  are their real `next` pointers. Five Python versions; the tests compare them on every small input.
- `subarray_sum.py`: the Subarray Sum Equals K question built out: every start and end, the sliding window that misses
  answers when a number is negative (and again on positive numbers, where it is right), the insight with two places to
  move, every pair of prefix sums, one pass with a map, and the follow-ups: the longest one and sums divisible by k.
  Six Python versions; the tests compare them on every short list.
- `trapping_water.py`: the Trapping Rain Water question built out, bars and water drawn as unit cells: a scan to both
  sides, the tallest bars in two lists, the insight with two places to move, two pointers, and the follow-ups: layers
  with a stack, and a grid filled from its border with a heap. Five Python versions; the tests compare them on every
  short row, and the grid one with a slow fill.
- `knowledge.py`: the lesson's glossary and Knowledge Graph. Each question names its main concept and what it uses;
  concepts other lessons already define (`dsa.*`, `sysd.*`, `cs.*`) keep their id and label, so the graph joins
  this lesson to the ones that teach them.
- Tests: `tests/test_interview_questions_lesson.py` (the committed JSON in sync, every question complete, tiers in
  study order, every link opens a scene, shared concepts keep their labels, the graph and glossary resolve, and
  annotation names can be hovered).

To fill in a question, write a module like `lru_cache.py` and add it to `BUILT` in `build.py`; to add one, add it to `QUESTIONS` in its tier.

## Threads: deterministic interleavings

`threads.ts` (shared by builders) runs a scenario's threads in an interleaving the scenario names and records the
thread-aware trace the Execution tab shows (a tree per thread and the Thread Timeline). Threads are generators of
steps; locks, semaphores, read-write locks, conditions, barriers, joins and sleeps block and wake them as real ones
would, and a run where no thread can go on ends in a recorded deadlock. The conventions it writes, and how to use it,
are in [docs/thread-trace.md](../../docs/thread-trace.md); `test-threads/` is the worked example, one scene per concept,
with tests that each problem happens and each fix prevents it. `protect(lock, ...names)` says what a lock guards (the app
then shows threading indicators on those objects), a step's `reads` / `writes` record accesses, and `ragColumns(rows)`
derives a Resource Allocation Graph's columns; `test-threads` uses all three (semaphore, deadlock, the thread-safe LRU
cache).
