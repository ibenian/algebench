# Structure diagrams

A declarative language for drawing data structures and how they relate, as a cheat sheet would: arrays, maps,
lists, trees, graphs and free-form blocks, with arrows between any of their elements. Authors, including AI
agents, write JSON that says **what** to draw. The engine decides **how**: sizes, positions, edge routing, styling.
Nothing authored is ever executed or injected as markup.

Phase 1 is static. The diagram is pre-authored in the lesson; drawing it needs no AI call and no code run. The
**Structure** tab of the Code panel shows it for the open file.

```json
"codeFiles": [{
  "id": "lru-cache", "path": "sketches/lru_cache.py", "language": "python", "source": "…",
  "structure": {
    "title": "LRU cache — hash map + doubly linked list",
    "items": [
      {"kind": "map", "id": "cache", "dir": "row", "entries": [{"key": "a", "value": "•"}, {"key": "b", "value": "•"}]},
      {"kind": "list", "id": "list", "doubly": true, "items": [
        {"id": "b", "fields": [{"name": "key", "value": "b"}, {"name": "val", "value": 20}]},
        {"id": "a", "fields": [{"name": "key", "value": "a"}, {"name": "val", "value": 10}]}]}
    ],
    "links": [
      {"from": "cache.a.value", "to": "list.a", "line": "dashed"},
      {"from": "cache.b.value", "to": "list.b", "line": "dashed"}
    ]
  }
}]
```

The reference examples are in `scenes/draft/structure-showcase.json`, built by
`scripts/lesson_builders/structure-showcase/build.py`:

- **Algorithm sketches:** Kadane, Two Sum, LRU cache, binary search, BFS, and a heap shown as both tree and array.
- **Component showcase:** every kind, connection style and emphasis.

Open that lesson, then **Code → Structure**, and pick a file.

**A step's own illustration.** A step may carry a `structure` too (`scenes[].steps[].structure`): for a step without a
code file of its own, or one whose picture differs from the file's (the same SQL at another isolation level). The
Illustration tab draws it first, above the open file's recipe and illustration, and the step's row in the scene tree
previews it. `scripts/database_lab/illustrations.mjs` draws one for every step of the Database Systems Laboratory.

**More than one.** A step or a code file may also carry `illustrations`, a list beside its `structure`: as many further
diagrams as it needs, each exactly like a `structure`, with its own title and caption. They are drawn after the standard
ones, the structure and the recipe, in order (the step's, then the file's), each with its own tools and Ask AI. Any diagram may say what it is with `type` (`state`, `sequence`, `flow`, …: any
lowercase word), shown as a tag beside its title; it does not change the drawing. The standard ones are tagged
`structure` and `recipe` unless they name a type. The database lab's *How a lock changes,
at each isolation level* step has a table as its `structure` and five state diagrams as its `illustrations`.

```json
{"id": "lock-states", "structure": {"title": "…", "items": []},
 "illustrations": [{"type": "state", "title": "Read Committed", "items": []}, {"type": "sequence", "title": "…", "items": []}]}
```

Each diagram has an `id` of its own, written by the lesson's builder or `scripts/stamp_visual_ids.py`, which names it
wherever it is ([visual-identity.md](visual-identity.md)).

## The diagram

| field | what it is |
|---|---|
| `items` | the shapes, top-level (required) |
| `layout`, `gap`, `align`, `columns` | how the top-level items are arranged: `column` (default), `row`, or `grid` |
| `links` | arrows between any two addressed elements |
| `pointers` | named labels pointing at an element (`i`, `lo`, `mid`, `head`) |
| `ranges` | a span of elements: a bracket, a dashed box or a shade |
| `highlights` | emphasis on elements: `fill` (tint) or `outline` (a ring) |
| `title`, `caption` | text over and under the drawing |
| `type` | what kind of picture it is, a tag beside the title (`state`, `sequence`, …) |
| `legend` | what the symbols stand for: `["n: the words in the list", "L: the length of a word"]` (or `{"n": "…"}`), a short key under the caption, shown in every Visual Cue mode. Animations carry one too (the expert's `legend`, kept on the scene) and show it under the stage |
| `given` | Visual Cue: the elements shown from the start, before the learner's code reveals any (the problem's inputs) |

## Shapes

Every shape has a `kind` and an `id`. Optional fields on any shape:

- `label`: shown above the shape; a `value` shows it to its left. `labelAt: "left"` puts any label to the
  left, level with the first row, which keeps the space above free for links arriving from there.
- `note`: shown small, below the shape.
- `function`: the function in the code this part draws (`"two_sum"`), for a file whose diagram draws several. Type
  along's Visual Cue draws only the parts for the function being typed, plus those that name none (`src/structure/scope.ts`).
  The Structure tab draws them all. In a SQL script of several sessions, it is the title of the session's divider
  comment (`"Session T1"` for `-- ── Session T1 ────`).
- `tone`: see Emphasis.
- `at: [col, row]` and `span: [cols, rows]`: its place inside a grid.

| kind | content | addresses inside |
|---|---|---|
| `value` | `value` or `tex`: a named scalar such as `target = 9` | the shape itself |
| `text` | `text` or `tex`, unframed; `size`: `sm`/`md`/`lg` | none |
| `box` | `title`, an optional second line `text`, optional `fields`; `shape`: `round` (default), `rect`, `pill`, `circle` | `box.<field>` |
| `group` | `items`; `layout`: `row`/`column`/`grid`; `frame: true` adds a dashed container and its `title` | none (its shapes keep their own ids) |
| `array` | `items`, `indices` (`true`/`false`/a starting number), `dir: column` to stack the cells | `a.<item>`, `a.<position>` |
| `string` | `text`, one cell per character | `s.<position>` |
| `set` | `items`, drawn as chips | `s.<item>` |
| `stack` | `items`, bottom first; open at the top, with "top" marked | `s.<item>` |
| `queue`, `deque` | `items`, front first, in a tube | `q.<item>` |
| `matrix` | `rows` (a list of lists), `rowLabels`, `colLabels`, `indices` | `m.<row>`, `m.<row>.<col>` |
| `table` | a database table: `columns` (a name, or `{name, key}` with key `pk`, `fk`, `unique`, `index`, `partition` or `sort`, marked under the name), `rows` (a list of cells in column order, or `{id, cells, tone}`), `partitionBy` (the column grouping rows into partitions; default a column keyed `partition`). `"…"` as a column or a row stands for what isn't drawn: draw only what the point needs | `t.<row>`, `t.<row>.<column>` |
| `map` | `entries: [{key, value}]`, drawn as a titled table (the `label` is its title); `header: ["number", "index"]` names the columns (`false` for none); `dir: row` lays it on its side | `m.<key>`, `m.<key>.key`, `m.<key>.value` |
| `list` | `items` (with `fields` for nodes like `[key ∣ val]`), `doubly`, `head`/`tail` (`true` or a label), `null: false` drops ∅ | `l.<node>`, `l.<node>.<field>` |
| `tree` | `root: {value, children}`; with `binary: true`, `left`/`right` and `null` keeps an empty side | `t.<node>` |
| `heap` | `items` in array order, drawn as the complete tree | `h.<position>` |
| `trie` | `words` (or an explicit `root`); `end` marks where a word ends | `t.root`, `t.<prefix>` |
| `graph` | `nodes`, `edges` (`[from, to, weight]` or objects), `directed`; `layout`: `layered` (default), `circle`, `grid` (by `at`), `row` | `g.<node>`, `g.<from>-<to>` |

**Items.** An item is either a bare value or `{id, value, tone, label}`. A value may itself be a shape: an array
of lists, or a map whose values are arrays. A nested shape takes the address of its cell, so its elements read on
from there: `buckets.2.n1`.

**Values.** Numbers, strings and booleans are shown as text, and `null` as ∅. Use `{"tex": "a_{n-1}"}` for a
typeset expression. Symbols and placeholders are just strings (`"x"`, `"?"`, `"…"`).

**Empty.** An empty array, map or list is drawn as an outlined placeholder or as ∅. It is never left blank.

## Addresses

An address is the shape's `id`, then its elements, then their fields, joined by dots: `cache`, `cache.a`,
`cache.a.value`, `list.b.key`, `grid.1.2`.

- **Default names.** An element is named by its own `id` when it has one. Otherwise:
  - a map entry is named by its key;
  - a tree node by its value, when that value is unique in the tree;
  - anything else by its position.
- **Positions always work.** An array-like element can always be reached by its position (`arr.0`), even when it
  has an id.
- **Ids are names.** An id is letters, digits, `_` and `-`, and is unique within its shape. Shape ids are unique
  in the diagram.

**Name what will move.** Give an explicit `id` to anything a later state might move or change. Positions shift
when elements are inserted, but names don't. This is what lets a future animation follow an element from one
state to the next.

## Relationships

- **Connection ids:** a link, pointer or range may have an `id` (`"lookup"`), so it can be referred to apart from what
  it joins (Visual Cue reveals it on its own). Without one it is `link-0`, `pointer-0`, `range-0` by position. It must
  not name a shape or an element.
- **Links:** `{id, from, to, label, line, arrow, tone, route, fromSide, toSide}`.
  - `from` and `to` take one address or several: `{"from": "x", "to": ["fresh", "extend"]}` draws one arrow per
    pair and labels it once.
  - `line`: `solid`, `dashed` or `dotted`.
  - `arrow`: `end`, `start`, `both`, or `none` (undirected).
  - `route`: `auto` (default), `straight`, `curved` or `orthogonal`.
  - `fromSide`/`toSide` fix where the arrow leaves and enters, when that matters.
- **Pointers:** `{id, to, label, side, tone}`. Pointers at the same element from the same side share one label
  (`lo, mid`).
- **Ranges:** `{id, from, to, label, side, style, tone}`. `style` is `bracket` (default), `box` or `shade`. A matrix
  range from `m.0.1` to `m.1.2` boxes that block.
- **Highlights:** `{targets, tone, style}`.

Containment (what is inside what) and reference (what points at what) are separate. A map value can point into a
list that lives elsewhere in the diagram.

## Emphasis

`tone` gives meaning, not decoration. Use it sparingly, on the one or two things the reader should look at:

| tone | meaning |
|---|---|
| `accent` | the focus: the current element |
| `good` | found, done, kept |
| `warn` | being examined |
| `bad` | rejected, a conflict |
| `info` | related |
| `muted` | out of range, discarded (drawn dashed) |

## Algorithm Recipes

A code file's `recipe` is a second structure diagram, beside its `structure`: the algorithm's procedure as a short,
ordered cheat sheet that lets a learner rebuild it from memory at a glance. The Illustration tab draws it first, above
the illustration, with the same renderer.

- **Steps, not a run.** A column of `box`es, each an action (`title`) with its formula (`text`) only where it helps recall:
  initialize, the loop's updates, the return. No sample input, values or trace.
- **Arrows for order.** `links` join each step to the next. A loop is a framed `group` titled `↻ <condition>`; a branch is
  a `pill` test with `yes` / `no` arrows to two boxes side by side. Use them only where the algorithm needs them.
- **Tones.** `accent` on the step the version turns on, `good` on the return.
- **Mnemonic.** One short sentence, as the `caption`.

`scripts/lesson_builders/progressive-algorithm-optimization/recipes.ts` builds them from a short list of steps.

## What the engine guarantees

- **Geometry is its job.** Sizes follow content. A tree is centered over its children, and a binary search tree
  reads sorted left to right. A layered graph is ordered to keep crossings down.
- **Links route around things.** A link starts and ends on its elements' outlines, and its arrowhead touches the
  target. It is chosen among straight, curved and right-angled routes to avoid unrelated cells, nodes, labels and
  earlier links. Links sharing a side of an element spread out along it.
- **Theme-aware.** Colors come from the theme's variables (the `.sv-*` rules in `static/style.css`), so light,
  dark and every palette restyle a drawn diagram without redrawing it.
- **Readable at panel width.** A diagram scales down to fit its pane, but never below 80%; past that the pane
  scrolls instead of shrinking the text.
- **Deterministic.** The same JSON and the same font give the same picture.

## Asking about it

- **Ask AI on hover.** Hovering an element of a drawn diagram outlines it and shows the sparkle Ask-AI button
  beside it. This is the same button as everywhere else (`makeAiAskButton`), and it appears in both the Code panel's
  Structure tab and Visual Cue.
  - A click asks a short question ("What is `seen.2.key` in seen in this structure diagram?"). The details go to the
    tutor with it: the diagram, the file, what the element is and the text it shows.
  - ⌘/Ctrl-click puts the question and its context in the chat input to edit first.
  - Only what shows can be asked about: a part Visual Cue keeps hidden, or draws as a silhouette, gets no button, and
    its text is never put into a question (`src/structure/ask.ts`, `ask-message.ts`).
- **The chat's context.** It depends on whether the diagram is on screen
  (`runtime.structure`, `structure_section` in `backend/agent_tools.py`):
  - **On screen** (the Structure tab is open, or Visual Cue is showing): the diagram goes in whole, under
    "Structure Diagram", and the CTX inspector shows it.
    - In Visual Cue's Hidden and Partial modes, the tutor is also told what the learner can see. It answers about that,
      and never describes a part not yet revealed; it points to Hint or Full instead.
  - **Not on screen:** the tutor is only told that a diagram of the file exists and where to open it. Asked about it,
    it tells the learner to open it first.

## Safety

Structure JSON is untrusted input, often AI-written.

- **Schema.** `$defs/structureDiagram` in `schemas/lesson.schema.json` is closed: every object sets
  `additionalProperties: false`, and kinds, tones, lines and sides are enums.
- **Runtime model.** `src/structure/model.ts` checks everything again when a diagram is drawn:
  - It caps elements (900), nesting (8 levels), items per shape (120) and text length.
  - It drops unknown kinds and addresses that don't resolve.
  - It never throws. What it drops is listed under the diagram as "N problems".
- **Text stays text.** Authored text only ever becomes SVG text nodes, and TeX goes through KaTeX. Classes come
  from the engine's fixed set. No authored script, markup, style or color reaches the page.

## Architecture

All of this is in `src/structure/`, reusable outside the Code panel:

| module | role |
|---|---|
| `model.ts` | `normalizeDiagram(json)`: validation, defaults and addresses. The single source of what an address means |
| `layout.ts` | `layoutDiagram(diagram, measure)`: pure layout into positioned primitives (`rect`, `circle`, `text`, `math`, `path`), each carrying its address |
| `route.ts` | link routing over the laid-out outlines and obstacles |
| `geometry.ts` | rects, segment tests, boundary points, rounded paths |
| `animation.ts`, `animation-view.ts`, `animation-present.ts` | Animation Presentation: semantic operations planned into frames and played over a presentation ([structure-animation.md](structure-animation.md)) |
| `disclosure.ts` | `disclosure(normalized, layout, reveal)`: which drawn parts show when only some elements are revealed (Visual Cue) |
| `view.ts` | `renderStructure(host, json)`: SVG drawing and a measure taken from the page font; `discloseStructure` shows more, or all |

**Progressive disclosure.** Every primitive also carries its owner (`Prim.own`): the element, connection or join it is
drawn for. `disclosure.ts` decides from it what shows for a set of revealed ids, over the same layout, so a revealed
element appears where it always was. Type along uses this for [Visual Cue](visual-cue.md).

**Ready for animation.** Definitions, relationships, layout and drawing are separate stages, and every drawn
primitive carries its element's stable address (`data-id` in the SVG). A future transition can lay out two states
and match them element by element: added, removed, moved, retoned. Phase 1 builds no animation, timeline or
playback.

## Tests

- `src/structure/model.test.ts`:
  - addresses for every kind, aliases and nesting;
  - reference checking;
  - malformed input never throwing;
  - size caps.
- `src/structure/layout.test.ts`:
  - layout is deterministic;
  - every address in every lesson's diagrams has an outline;
  - links are anchored at their elements' outlines and route around cells;
  - content-driven sizing, and binary search trees reading sorted left to right;
  - only engine classes are drawn, and authored text stays text;
  - pointers and ranges.
- `src/structure/disclosure.test.ts`:
  - connection ids;
  - what one revealed element, connection or join shows;
  - `given`.
- `tests/test_structure_schema.py`:
  - the showcase lesson validates;
  - well-formed diagrams pass;
  - anything outside the language is rejected.
