# Code Derivations

A **code derivation** is an authored, directed transformation from one implementation to another:
recursive → memoized, memoized → bottom-up, BFS → greedy, complex → simplified. It is structured
guidance that helps a learner see *how* and *why* one solution turns into another. It is not a
patch to apply, and it is not a script the tutor reads out.

Derivations live in a lesson's top-level `codeDerivations` array, next to `codeFiles`. Each one is an
edge between two implementations. Together the edges form a **directed graph**. Any number may
leave or reach the same code, and cycles are allowed (refactor → simplify back), so nothing forces
the learner down one path.

| Code | What it does |
|---|---|
| `schemas/lesson.schema.json` | `codeDerivations`, `codeDerivation`, `codeDerivationStep`, `codeDerivationLeap`, `codeImplementationRef`, `codeDerivationVisualization` |
| `src/code-derivations.ts` | Model: resolving ends, discovery, intent grouping, directed lookup, the tutor's snapshot, the open-derivation store |
| `src/code-derivation-view.ts` | The Derivations section in Type along: intents → targets → derivation card |
| `src/code-practice.ts` | Wiring: the `➜ Derivations` tool, *Code it*, *Side by side* through Alternatives, the intent action in Alternatives |
| `src/chat.ts` → `backend/agent_tools.py` | `runtime.codeDerivations` → the *Code Derivations* system-prompt section |
| `scripts/validate_content.py` | `check_code_derivations` |

## Data model

```jsonc
"codeDerivations": [{
  "id": "fib-recursive-to-memoized",            // stable, unique in the lesson
  "title": "Introduce memoization",             // what it does, as a target to pick
  "from": {"file": "recursion", "function": "fib"},
  "to":   {"file": "recursion", "function": "fib_memo"},
  "intent": "optimize",                         // what it is for (below)
  "description": "…",                           // the transformation as a whole: what it buys, what it costs
  "steps": [                                    // flat and ordered
    {"id": "identify-repetition", "title": "Spot the repeated calls", "description": "…",
     "leap": {                                  // present ⇒ this step is a conceptual leap
       "insight": "…",                          // required: the idea, in one sentence
       "reasoning": "…",                        // why it holds, and why it licenses the change
       "expertPrompt": "…",                     // how the tutor should bring it out (guidance, not a script)
       "verification": "…",                     // what the learner can explain once they have it
       "visualization": {"focus": "…", "scene": "recursion", "step": "fib"}
     }},
    {"id": "add-memo", "title": "Give every call one shared memo", "description": "…",
     "code": "def fib_memo(n, memo): …"}        // optional: the implementation after this step, for Code it
  ],
  "concepts": ["dsa.memoization"],              // optional Knowledge Graph concept ids
  "expert": {"prompt": "…"},                    // optional guidance for the whole derivation
  "visualization": {"focus": "…"}               // optional presentation hints
}]
```

The field names follow AlgeBench's camelCase conventions. The spec's `from_code_ref` and
`to_code_ref` are `from` and `to`, and `knowledge_graph_refs` is `concepts`, the name code
annotations already use for Knowledge Graph ids.

**Implementations.** `from` and `to` are `{file, function?}`, the same shape Alternatives members
use. `function` names a top-level `def`, `function` or `class` in that file, found the way Alternatives
finds it (`topLevelFunctions`). If `function` is omitted, the whole file is the implementation. That
fits lessons where each version is its own file, like the `v1_recursion.py … v6_one_pass.py` chain
in *Progressive Algorithm Optimization*. So no new registry of implementation ids is introduced:
a derivation points at code that already exists in `codeFiles`.

## Intent

`intent` says what the transformation is *for*. It drives how derivations are discovered: the
learner asks to optimize, simplify or refactor, then picks a target. The known intents, in menu order:

| intent | label | meaning |
|---|---|---|
| `optimize` | ⚡ Optimize | Same answers, less time or memory |
| `simplify` | ✂ Simplify | Same behaviour, less to read |
| `refactor` | ♻ Refactor | Same behaviour, better structure |
| `generalize` | ⤢ Generalize | Solve a wider problem |
| `alternative` | ⇋ Alternative | Another way to the same answer |
| `fix` | 🛠 Fix | Same goal, without the bug (a race, a deadlock, a stale read) |

The set is **open**. The schema accepts any kebab-case word, and the menu shows an unknown intent
under its own title-cased name after the known ones (`intentInfo`). The validator only warns on
an unknown intent. To add one to the menu, add it to `DERIVATION_INTENTS` in
`src/code-derivations.ts` and to `KNOWN_DERIVATION_INTENTS` in `scripts/validate_content.py`. A test
keeps the two lists in step.

## Resolving edges

All resolution happens in `src/code-derivations.ts`, and none of it invents an edge:

- **Resolved derivations** (`resolvedDerivations`): only derivations whose two ends are both found in
  the lesson's code are ever offered or told to the tutor.
- **Code in hand** (`CodeAt`): a file and the lines on screen. That is Type along's block, or the
  Code tab's view for the chat.
- **Outgoing** (`outgoingDerivations`): derivations whose `from` is in that file and overlaps those
  lines.
- **By intent** (`groupByIntent`): only intents that have at least one outgoing derivation.
- **Between two implementations** (`derivationBetween(from, to)`): directed. Alternatives looks it up
  both ways round, but always shows the authored direction (`⚡ Optimize: fib → fib_memo`).

## Steps and leaps

A derivation has one flat, ordered list of steps. An **ordinary step** describes a mechanical
change, such as adding a parameter or storing a value. A **leap** is a step that also carries a
`leap` object: the insight a learner needs before the change makes sense. Having a `leap` object is
what makes the step a leap. There is no `isLeap` flag and no separate list of leaps. A derivation
may have zero, one or several leaps.

In the panel, leap steps show **✦ Leap**, and their insight stays folded behind *Reveal the insight*
so the learner gets a chance to reach it first (AlgeBench's predict-before-reveal habit).

### What the tutor must do with leaps

When a derivation is open, the system prompt lists its steps with each leap's insight, reasoning,
expert prompt, verification and view hint. It also states the obligation: **in a complete guided
walk-through the tutor must address every ✦ leap explicitly**. It does so in its own words,
preferably by letting the learner reach the insight and then checking it with the leap's
`verification`. It must never skip a leap silently. Ordinary steps may be brief. The tutor chooses
how to present (chat, presenter walk-through, scene navigation, code pointing) and follows the
learner's questions without losing the derivation.

## The learner's flow

1. **Type along on a block** (for example `fib`). If derivations leave it, the toolbar shows
   `➜ Derivations · N`. The Derivations section opens in Type along like Your code and Coach
   review: its header folds it, and its body scrolls.
   The count and the menu also cover the derivations that **arrive** at the block
   (`incomingDerivations()`).
2. **Derivations** → the intents that apply (`⚡ Optimize 2`), over both directions.
3. **An intent** → its authored targets (`Introduce memoization → fib_memo ✦ 2 leaps`). With
   arriving derivations too, the intent shows two groups: "From fib to…" (targets) and
   "To fib from…" (starting codes, `fib_slow → …`). Either opens the same card; for an arriving
   one, Code it and Let me code stay on this block and put the starting code in the editor.
4. **A target** → the derivation card: the route `fib → fib_memo`, the description, concept chips,
   the steps with leaps marked, and these actions:
   - **✦ Explain**: asks the chat tutor to present it (⌘-click edits the request first).
   - **⌨ Code it**: the assistant does the conversion end to end in Type along, presented like
     Help me's *Write it all and talk me through it*. Type along moves to the target's block (so the
     result is scored against the target) and the source code goes in the editor. When the target
     is in another file, the lesson first goes to the first step that shows that file
     (its `locations`). Then the
     `code_assist` expert is called with scope `all` and a `derivation` brief
     (`derivationBrief()`: the steps in order, each leap's insight, reasoning and check, and any
     authored intermediate `code`). Server-side the brief becomes a director's note: edit the
     source rather than retype it, follow the steps, say each leap's insight before typing the
     change it licenses, never skip a leap, end exactly on the target, and close on the cost. The
     turn plays as any other: it speaks, selects, types, catches slips, adds comments and draws in
     focus mode. It can be replayed and stopped with Take back. The lines it types count as
     AI-typed. **One place per step.** The client also sends `derivation_states` (each step's
     authored `code`, the target last). The server cuts the difference between consecutive states
     into moves (`backend/experts/handlers/code_assist/moves.py`: one rewritten line, or a run of
     added or removed lines, top to bottom) and lists them in the director's note. The model
     writes no code: a step that performs move k sets `code` to `MOVE k`, and every step, talk or
     move, carries `derivation_step` (the derivation step it belongs to). `follow_moves()` gives
     each named move its code and `number_steps()` checks the step numbers against the moves, so a
     step can never change more than its own place and the answer stays short (no whole-editor
     copies, no step cap). Too few moves named: asked once more; none: the moves play with plain
     words. The client selects the code about to change while the step is said, types the change,
     and moves the Derivations progress by the step numbers.
     **Resume.** A Code it stopped partway (Take back, or Question, which pauses it and carries on
     after the answer) leaves `▶ Resume derivation` as the first Help me prompt; typing "resume"
     does the same. It asks the expert again from the code as it is now, with the states that are
     left. "Keep my code", when the target's editor already holds other code, carries on the same
     way. `… from my code` prompts start a derivation from the learner's own version of the source.
     In Let me code the progress follows the step number the assistant reports in its hints, and
     otherwise the state the code is nearest to (line order, spacing and comments apart).
     Every step of an assistant turn (here and in Help me) has its own ↻: it puts the
     editor back to how that step found it and plays the turn on from there (select, say, type,
     step after step through the closing words). The code stays where the replay ends (or is stopped), and work goes on from it. The turn's
     Replay button does the same from the first step. Code
     replaced at the start (the source going in) dims the editor as a planted bug does. If the editor already holds other code for the target, it asks in the coach's thread first (Replace and code it, or Keep my code), and once it starts, the Derivations section folds to its header.
   - **?** on a step: makes it the current step and asks about it.
   - **✎ Let me code**: the same start as Code it (the target's block, a fresh attempt whose
     baseline is the source), but the keyboard is the learner's. They edit the source into the
     target. Every helper is briefed with the derivation (`derivation` on `code_assist` and
     `code_practice`), so Help me, Pair with me, hints and the coach's reviews help with the *next
     derivation step*: they name it, lead to a leap's insight with a question before giving the
     change, and never suggest rewriting from scratch. The Derivations section ticks off ✓ each
     step the code has reached (`derivationProgress`: the editor matches a step's authored `code`,
     or the target at the last step, ignoring comments and blank lines).
   - **⇋ Side by side**: opens the two ends in Alternatives' split view (source left, target right),
     which the `code_alternatives` expert compares.
   - Clicking a step title makes it the current step without asking.
5. **Natural language** works without the panel. *"Let's optimize this"*, *"what can we do next?"*
   and *"how do we get from this to that?"* are resolved by the tutor from `runtime.codeDerivations`:
   the code in hand, what leaves it, the lesson's whole derivation graph (bounded to 30 edges) and
   the open derivation. If nothing authored fits, the tutor must say so. It may still discuss an
   idea, but must label it as its own suggestion and not one of the lesson's.

**Alternatives and Compare (secondary entry).** When Alternatives sets two implementations side by
side and an authored derivation joins them, its bar shows the intent action
(`⚡ Optimize: fib → fib_memo`), which opens the derivation card. Compare (your code vs. the
original) is unchanged.

## Knowledge Graph

The two graphs are kept apart:

| | Nodes | Edges |
|---|---|---|
| **Knowledge Graph** | concepts | relations between concepts (`uses`, `specializes`, …) |
| **Code Derivation graph** | implementations (`{file, function?}`) | derivations (with intent) |
| **Derivation steps** | — | the teaching order within one derivation |
| **Leaps** | — | the conceptual insights within those steps |

A derivation may *cite* concepts in `concepts`. They show as chips on the card and are named in
the tutor's context. A derivation is never a Knowledge Graph edge, and the Knowledge Graph is not
used to find derivations.

## Validation

`./run.sh scripts/validate_content.py lesson.json` runs `check_code_derivations`:

- **Errors:** duplicate derivation id, an end naming a missing file or missing top-level
  function, `from` equal to `to`, an intent that isn't kebab-case, no steps, a duplicate or missing
  step id, a missing step title, a leap without an `insight`.
- **Warnings:** an intent outside the known list, or a concept id not in this lesson's
  `knowledgeGraph` (as for code annotations, another lesson may define it).
- **Not checked, on purpose:** acyclicity or linearity. The graph may branch and cycle; only
  self-loops are rejected.

## Authoring a derivation

1. Make sure both implementations exist in `codeFiles`, as top-level functions or as separate files.
2. Add an entry to `codeDerivations` with a stable `id`, a `title` that reads as a target ("Introduce
   memoization"), `from`, `to` and an `intent`.
3. Write the steps in teaching order. Keep mechanical steps short. Add a `leap` only where the
   learner needs an idea and not just an edit, and state that idea in `insight`.
4. Optionally point a leap's `visualization` at a scene and step that shows it, and cite concepts.
5. Validate with `validate_schema.py` and `validate_content.py`.

## Example: `fib` → `fib_memo`

In `scenes/draft/common-algorithm-patterns.json` (scene *Solve smaller copies (recursion)*), the
`fib-recursive-to-memoized` derivation (intent `optimize`) has **4 steps, 2 of them conceptual leaps**.
That lesson is generated, so the derivation is authored in
`scripts/lesson_builders/common-algorithm-patterns/build.ts` (`CODE_DERIVATIONS`) and written out
by its `build.py`.

The steps:

1. ✦ **Spot the repeated calls** (leap 1). *Insight:* the same subproblem is solved many times, and
   `fib(k)` always has the same answer, so it could be reused instead of recomputed. It points at the
   call tree in step `fib`.
2. **Give every call one shared memo** (mechanical): add the `memo` parameter and pass it to both calls.
3. ✦ **Look in the memo before doing the work** (leap 2). *Insight:* a memo hit replaces an entire
   recursive subtree with one lookup. Because both calls share the memo, every `n` is computed once,
   and the exponential tree collapses into a linear chain. It points at step `fib-memo`.
4. **Store the answer before returning it** (mechanical).

## Toward Math Derivations

Nothing in the model is specific to code except the endpoints. What a derivation shares with any
other kind is a source, a target, an intent, ordered steps, optional leaps, expert guidance and
visualization hints. A future `MathDerivation` could reuse `codeDerivationStep` and
`codeDerivationLeap` as they are (under neutral names such as `derivationStep` and `derivationLeap`),
swapping `codeImplementationRef` for an expression or proof-step reference. The resolution functions
(`groupByIntent`, `derivationBetween`, `leapCount`) depend only on ids and intents, and the prompt
section's step and leap rendering would carry over. That generalization is left until a second kind
exists.

## Open decisions

- **Who edits the code.** *Code it* has the assistant plan and type it (one `code_assist` call).
  A guided mode where the learner makes each step's change, with the tutor checking it, is not
  built yet. The steps and their optional `code` already hold what it would need.
- **An agent tool to open a derivation.** The tutor can name and explain derivations but cannot yet
  open the card itself (e.g. `open_derivation(id)`).
- **Space in Side by side.** The card stays open above the split while comparing and can crowd it.
  Folding it there may help.
- **Branch base.** Built on `feat/code-glossary`, which holds Type along, Alternatives and the
  example lesson. None of those are on `main` yet.
