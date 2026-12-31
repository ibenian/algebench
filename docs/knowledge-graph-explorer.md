# Knowledge Graph Explorer

A reusable, reactive graph explorer, with one implemented graph type: the
**Knowledge Graph** of concepts that lessons teach. It opens from the status bar
(**Knowledge Graph**) as a cross-lesson graph, and from a lesson's Doc tab (**Knowledge
Graph** section) when that lesson has a `knowledgeGraph` block.

Demo lesson: `scenes/draft/parenthesis-validation.json`
(`?builtin=draft/parenthesis-validation`, launch config `knowledge-graph-demo`). Every one
of its 14 scenes is referenced by a concept, so the focus follows navigation
through the whole lesson.

## Architecture

AlgeBench owns the knowledge data, the engine manages that data and its
changes, the view model manages exploration state, and Cytoscape only draws
the result.

```
lesson JSON ──► /api/knowledge-graph ─┐
lesson load ──► algebench:lessonload ─┤   parse + validate (knowledge-model.ts)
runtime update ► applyUpdate() ───────┘            │ one batch
                                                   ▼
                        GraphEngine  (graph-engine.ts)  ← source of truth
                          │ GraphPatch (ids added/updated/removed)
              ┌───────────┴───────────┐
              ▼                       ▼
     GraphViewModel "global"   GraphViewModel "lesson:<id>"   (view-model.ts)
              │ ViewPatch (visible-subgraph diff, anchor)
              ▼
     CytoscapeGraphView (cy-view.ts)  ←→  GraphExplorer UI (explorer.ts)
              ▲                                │ mount(host, mode)
     GraphTypeAdapter (knowledge-adapter.ts)   ▼
                                   embedded slot │ popup │ fullscreen
```

| Layer | File | Owns | Knows about Cytoscape? |
|---|---|---|---|
| Graph engine | `src/graph-explorer/graph-engine.ts` | nodes, typed directed edges, adjacency indexes, batching, subscriptions | no |
| Knowledge model | `src/graph-explorer/knowledge-model.ts` | concept/relation payloads, lesson-block validation, cross-lesson merge | no |
| View model | `src/graph-explorer/view-model.ts` | focus, selection, expansions, visible subgraph, history, filters, presentation mode, viewport, positions | no |
| Graph-type adapter | `src/graph-explorer/graph-type.ts`, `knowledge-adapter.ts` | labels, classes, search text, details HTML, legend | no |
| Element conversion | `src/graph-explorer/cy-elements.ts` | records → Cytoscape element definitions; stable ring placement | shape only (no import) |
| View | `src/graph-explorer/cy-view.ts` | the Cytoscape instance, incremental sync, gestures | **yes — the only module** |
| Component | `src/graph-explorer/explorer.ts` | toolbar, search, details panel, keyboard, mode buttons | via the view |
| App wiring | `src/graph-explorer/knowledge-app.ts` | the shared store, status-bar entry, lesson section, layer, navigation | no |

### Graph engine

- `Map` for nodes and edges, plus `out`/`in` adjacency indexes (node id → edge
  ids). Lookup and one-hop neighbours are O(1) per hop; a mutation touches only
  the records involved — nothing copies the graph.
- `addNode`/`addEdge` reject invalid or duplicate ids; `upsertNode`/`upsertEdge`
  merge through a caller-supplied function; an edge id reused for a different
  `(source, type, target)` is an error.
- `removeNode` removes incident edges. Removed records travel whole in the patch
  so a renderer can still clean up.
- `batch(fn)` coalesces any number of mutations into **one** `GraphPatch`
  (add+remove inside a batch cancels). Lesson merges and runtime updates are
  single batches.
- `neighborhood(seeds, depth, {dir, limit, edgeFilter})`: BFS that visits each
  node once (cycles, shared neighbours) and stops at `limit`.

### View model

One instance per explorer context (`global`, `lesson:<id>`), all over the same
engine. Visibility is the **union** of the expanded neighbourhoods (`roots`:
node id → hop radius; the focus is one of them), recomputed on change and
published as a diff. Collapsing therefore never removes a node another
expansion still reaches. Visible nodes are capped (`maxVisible`, default 250);
when the cap bites, the focus's own neighbourhood survives and the status line
says the view is limited.

Data mutations (engine patches) and presentation changes are separate paths:
`setPresentation`, `saveViewport`, `savePosition`, selection, and back/forward history never
touch the engine, and engine changes never reset exploration state (they only
repair it if, say, the focused node is removed).

### Mastery colours

The toolbar's graduation cap recolours the concepts by how well the student has
answered questions about them, from the notebook's Concept Progress Index
(`docs/notebook.md` §7). Off by default; the choice is kept in this browser and
shared by every explorer. `mastery.ts` turns a record into a band:

| Band | Mastery | Colour |
|---|---|---|
| Strong | ≥ 0.7 (three right answers in a row) | green |
| Developing | 0.4–0.7 (one right answer gives 0.4) | amber |
| Needs work | < 0.4 | red |
| Met, not tested | exposures, no evaluation | grey |
| Not met yet | no record | empty outline |

The **shape** stays the category's. A key on the canvas names the colours and
counts the concepts in view per band. The details panel shows a selected
concept's band, score, how often it was tested and when, with the colours on or
off; with nothing selected and the colours on, it explains the bands. The colours follow new answers as they are scored
(`onProgressSaved` in `src/notebook/store.ts`), in this tab or another. It is an overlay only: a
`NodeOverlay` (`graph-type.ts`) gives each drawn node one `ov-*` class, and
neither the graph nor the index is written.

### Presentation modes

One `GraphExplorer` per context, moved between hosts by `mount(host, mode)`:

- **embedded** — the lesson's Doc tab (`#lesson-kg-slot`), compact toolbar. The section folds to its header like the chat panel's Proof and Chat (header or chevron; remembered, folded by default so Cytoscape loads only on first open).
- **popup** — floating panel above the status bar (`#kg-layer`) with a title
  bar: drag the title bar (or an empty toolbar spot) to move it, the
  bottom-right grip to resize it. Kept on screen, minimum 380×260; position
  and size are remembered. The window buttons (lesson panel / popup / fullscreen /
  close) sit on the title bar; in the lesson panel they stay in the toolbar.
  A drag also ends if the button is released outside the window (lost
  capture, a buttonless move, or window blur), so it never sticks.
- **fullscreen** — the same layer, viewport-sized.

**Either docked or popped out, never both.** While any graph is up in the
popup / fullscreen layer (the lesson's own, or the global one), the Doc tab's
Knowledge Graph section is removed; it returns when the layer closes or the
graph is docked. Both views share one focus. The window buttons (dock ·
compact · fullscreen · close, current one pressed) sit on the popup's title bar,
or on the section header when docked.

Moving between modes re-parents the root element; the Cytoscape instance is
**kept** and only `resize()`d around the current view centre, so selection,
expansions, history, node positions and zoom all survive. Closing destroys the
Cytoscape instance (listeners and canvas released) but keeps the view model,
whose saved positions and viewport restore the same picture on reopen. Esc
closes a popup or fullscreen graph from anywhere (a lesson's graph returns to
its panel); a non-empty search box or another open dialog takes the Esc first.

### Interaction

Zoom and pan match the semantic-graph view (`src/graph-panel/d3-semantic-graph.ts`):
trackpad two-finger scroll pans; pinch, Ctrl+scroll or a mouse wheel zooms
around the cursor (d3-zoom's rate); drag the background to pan; double-click
the background or the live zoom % to fit; range 15–500 %, buttons step 1.2×.
Fit pads 40 px and never zooms past 150 %. Click a concept to inspect it;
its **+N** button (N hidden neighbours), a double-click or **]** shows its
neighbours; once shown, the button turns to **−**, which (like a double-click
or **[**) hides them again. The buttons are HTML over the canvas, follow pan,
zoom and drags; below 60 % zoom only the focus and the selected concept keep
theirs. **Focus here**, search, or **Enter** re-centres; **‹ ›** (Alt+←/→) walk
the focus history like a browser. A search result can instead be *added* to
the current view — its **+** or **Shift+Enter** (`GraphViewModel.revealPath`):
the concept comes in with every concept on a shortest path to it from what is
already shown, laid out as a chain from where the path leaves the graph, and
the focus stays. **Hubs** (toolbar) collapses a crowded view to its
best-connected concepts (`GraphViewModel.showHubs`): each concept in scope is
scored by its distinct neighbours through shown relation types (`hubScores`; a
`related-to` link counts half, via the adapter's `hubWeight`), the hubs are
the scores at least one standard deviation above the mean (the top three when
none stand out), at most 12, and the view becomes the focus, those hubs and only
the concepts linking them (`focusOn` with `related`), laid out afresh. The
depth label reads **hubs**; each hub's **+N** expands from there, a depth
change leaves the hubs for that neighbourhood, and Back returns to the view
before. Every concept and relationship has an
**Ask AI** button. It sends just the question: the graph view (the focus, the
selected concept or relationship with its definition, the visible concepts and
relationships) already reaches the tutor through its context (CTX), below.

### Tutor context (CTX)

The AI tutor sees the Knowledge Graph view the learner last explored, via the
chat context (`runtime.knowledgeGraph`, viewable in the CTX popup):

- `agent-context.ts` `snapshotKnowledgeView` (pure, tested) — open/closed,
  which explorer and mode, scope, the focus and the selection (with short
  definitions; a selected relationship as "A uses B" plus its description),
  visible concepts (focus first, expanded flagged) and visible relationships as
  sentences, earlier foci, and the store size. Bounded: 40 concepts, 60
  relations, 300-char definitions, remainder counted.
- `knowledge-app.ts` tracks the last explorer the learner *used* (user-visible
  focus / selection / expansion / scope / mode changes — not background data
  patches) and keeps it after the explorer closes, flagged `open: false`, so
  the tutor still knows what was studied. `chat.ts` adds it to every turn's
  context and lists "knowledge graph (popup)" in USER VIEWING while open.
- `backend/agent_tools.py` `knowledge_graph_section` renders it into the system
  prompt ("## Knowledge Graph — OPEN now …" / "— closed — this is the LAST view
  …"), re-capping every list server-side. Nothing is sent until a graph has
  been opened; nothing persists across a page reload.

### Scopes: Local and Global

Both explorers have a **Local | Global** switch. **Local** shows only the open
lesson's concepts — those its `knowledgeGraph` names, plus runtime additions
linked to one of them; **Global** shows concepts from every lesson. A lesson's
own graph opens Local, the status-bar graph opens Global.

Scope is presentation-only (`GraphViewModel.setScope(id, predicate)`): the
engine is untouched, and focus neighbourhoods, overview, search, edges and the
"+N" hidden-neighbour buttons all respect it. Switching scope is an incremental
diff; if the focus falls outside the new scope (or nothing is left on screen)
the view re-centres on the lesson's main concept, otherwise it stays put. In
the global graph, Local means the *current* lesson: it follows lesson changes,
and in a lesson without a knowledge graph it is empty, with a message pointing
to Global (it never silently shows other lessons' concepts).

The status line follows the scope: Global reports coverage ("knowledge graphs
from 2 of 36 lessons"), Local counts only the lesson's concepts and names the
lesson ("4 of 14 concepts shown · local: Parenthesis validation").

### Setting the focus (standard entry point)

`focusKnowledgeConcept(id, { source })` (`knowledge-app.ts`, also
`window.algebenchKnowledgeGraph.focusConcept`) is the one way to set the
Knowledge Graph's current focus from outside the explorer — lesson navigation
uses it, and a tutor tool or another feature should too. It focuses every
explorer that can show the concept (the lesson graph when the concept is in its
scope, the global graph), each pushing its own history so Back returns to what
the learner had.

**Scene/step navigation** calls it on every `algebench:navchange`. The concept
comes from the lesson's `refs`
(`conceptAtPlace`, `knowledge-model.ts`): a concept referenced at exactly that
step; else the nearest earlier step in the scene; else the scene's own
reference; ties go to the concept whose ref says `"main": true` (what that
place is mainly about), then the lesson's `mainConcept`, then authored order. When the
new place maps to the same concept as the previous one, nothing moves, so the
learner's own exploration survives steps that stay on one topic. A lesson
loads focused on the concept of its starting place.

The open view follows every focus change (navigation, search, Focus here,
Back/Forward, `focusKnowledgeConcept`): the visible nodes are re-arranged in
rings around the new focus and the view re-centres, animated unless reduced
motion is on. Expand/collapse keep the focus and never re-lay out, so
exploration stays stable. A view that was closed while the focus moved is
arranged around the new focus when it reopens (`GraphViewModel.layoutFocus`). Every focus
change ends with a fit, and a new focus layout cancels any layout or viewport
animation still running, so fast navigation always settles in frame. A graph
with no size (the lesson graph while the Doc tab is hidden) defers its layout
and fit until it is shown again.

**Glossary.** A glossary tooltip shows a Knowledge Graph button when a concept
of the current lesson explicitly links that glossary key (`"glossary": "<key>"`;
`conceptForGlossaryKey`) — never by matching labels, and never across lessons.
It opens the global graph focused on that concept.

**Code annotations.** A Code-tab hover note (a `codeFiles[].annotations`
entry) may name the concepts it explains:
`"concepts": {"main": "dsa.kruskal", "related": ["dsa.cut-property", "dsa.mst"]}`.
Its tooltip then has a Knowledge Graph button beside the ✦, which calls
`openConcept(main, 'popup', related)`: the global graph focuses `main` at
depth 0 and adds each related concept joined by a shortest chain of
relationships (`GraphViewModel.focusOn(id, depth, { related })`), each chain
grown from everything shown so far, so the view is the main concept, the
related ones and only the concepts linking them. It is one navigation (Back
returns to the previous view); a related concept with no path comes alone, an
unknown id is skipped with a console warning, and the scope switches to Global
when any of them is outside Local. `validate_content.py` warns about ids that
aren't in the lesson's own `knowledgeGraph` (they may still resolve from
another lesson). Lesson builders tag an entry with `kg(entry, main, *related)`
(`scripts/lesson_builders/graph-algorithms/build.py`).

**Keys** (focus must be in the graph; clicking the canvas takes it — Cytoscape
blurs on mousedown, so the explorer focuses on pointer release): `/` search,
`Enter` focus the selection, `]`/`[` expand/collapse, `Alt+←/→` or
`Backspace` back/forward, `+`/`−` zoom, `F` fit, `Esc` close.

### Stale focus is cleared

A focus or selection that doesn't belong to the open lesson is stale context —
for the learner and for the tutor's CTX. It is cleared (`GraphViewModel.clearFocus`:
no focus, no selection, the view stays; Back restores it):

- on a lesson change to a lesson with no concept of its own;
- on a scene/step change, inside a lesson with a knowledge graph, to a place no
  concept refers to (the next mapped place focuses again).

In lessons without a graph, step changes leave the graph alone, so free
exploration there isn't undone on every step. A selected concept from elsewhere
next to an in-lesson focus only loses the selection.

### Following the open lesson

The lesson section always shows the loaded lesson's graph (it is rebuilt on
every `algebench:lessonload`). The global graph re-focuses on a newly opened
lesson's main concept once per lesson — the previous view stays on Back, and
the learner's exploration afterwards is left alone. A lesson opened *from* the
graph keeps the concept the learner came from. When the open lesson has no
`knowledgeGraph`, the status line says so.

### State management decision

AlgeBench has no store library: app state is plain module singletons
(`src/state.ts`) and cross-module signals are `window` CustomEvents. Neither
fits per-instance, typed, unsubscribable graph notifications, and adding
Zustand/Redux/MobX/Immer for one feature would be an app-wide precedent. The
explorer uses a ~40-line typed `Emitter` (`emitter.ts`) plus the engine's own
subscription list. App integration stays on the existing convention: one new
`algebench:lessonload` CustomEvent from `loadLesson`.

### State isolation

Opening, closing, resizing or switching modes writes nothing outside the
explorer. The only path into lesson state is an explicit **go to** button in
the details panel (`openLesson` → `loadBuiltinScene` / `navigateTo`). Verified
in the browser: lesson URL, scene and step are unchanged through every mode
switch, a runtime update, and the global explorer.

## Data model

A lesson may add an optional, validated `knowledgeGraph` block
(`schemas/lesson.schema.json` → `knowledgeGraph`, `knowledgeConcept`,
`knowledgeRelation`, `knowledgePlaceRef`). Lessons without it are untouched.

```json
"knowledgeGraph": {
  "mainConcept": "dsa.balanced-brackets",
  "concepts": [
    { "id": "dsa.stack", "label": "Stack", "category": "data-structure",
      "glossary": "stack", "refs": [{ "scene": 0, "step": 0, "label": "Stack of opener positions" }] }
  ],
  "relations": [
    { "source": "dsa.stack", "target": "dsa.deque", "type": "specializes" }
  ]
}
```

- **`mainConcept`** is what the lesson is mainly about — the default focus
  whenever nothing more specific applies (a place no concept refers to, a tie
  at one place, switching to Local scope, the global graph's start). Defaults to
  the first concept. `focus` is accepted as a deprecated alias.
- **Identity is the explicit `id` only.** The same id in two lessons is one
  concept (lesson references are unioned; first label/definition wins, a label
  disagreement is reported). Similar labels, glossary aliases and shared
  glossary keys never merge anything.
- **`aliases`** are other names of a concept, such as the function that solves
  a problem (`erase_overlaps`) or its LeetCode number: its details show them, and
  the search finds it by them. It also finds a concept by the title of a scene
  or step that teaches it, after matches on names.
- **No fabricated relations.** Relations come only from authored data; one
  whose endpoint is unknown is dropped with an issue, never auto-created.
- **Relation types** read "source *type* target": `prerequisite-of`,
  `specializes`, `part-of`, `uses`, `maintains`, `solves`, `analyzed-by`,
  `measured-by`, `related-to`. Each has an inverse reading for incoming edges.
  The vocabulary is open (lowercase-kebab); unknown types draw neutrally.
- **Stable edge ids** are derived: `source|type|target`.
- **Definitions**: the concept's own `definition`, else the lesson glossary entry
  it names explicitly with `"glossary": "<key>"`. Rendered as untrusted
  markdown (raw HTML shown as text) because runtime updates may supply them.
- **Validation never throws**: a malformed entry costs that entry; issues are
  logged to the console with the lesson id.

`GET /api/knowledge-graph` returns every lesson's block (from the same
mtime-cached index as the lesson picker; blocks over 256 KB are skipped) plus
`lessonCount`, so the explorer can state its coverage honestly ("knowledge graphs
from 2 of 36 lessons").

### Runtime updates

Runtime updates never touch lesson JSON or the lesson schema:

```
applyKnowledgeUpdate → GraphEngine → GraphPatch → GraphViewModel → ViewPatch → CytoscapeGraphView
```

`applyRuntimeUpdate(store, {concepts, relations})` (`knowledge-model.ts`, pure)
validates the payload with the same rules as lesson content and merges it in
one batch; `applyKnowledgeUpdate` (`knowledge-app.ts`, also
`window.algebenchKnowledgeGraph.applyUpdate`) applies it to the app's shared
store. Every open view gets one incremental patch, placed beside the node it
connects to; nothing is rebuilt. Runtime records carry no lesson reference and
are tagged `origin: "runtime"` (dashed outline / accent edges, "live update"
chip). An existing id is merged — a runtime update can fill a missing
definition, category or relation description, never overwrite lesson-authored
content — and re-sending the same payload is a no-op.

This is the boundary a future tutor / Expert integration uses: e.g. a learner
on Parenthesis validation asks how HTML checks its tags, and the Expert
proposes the concept and its relations. The payload is treated as untrusted:
malformed entries are dropped with an issue, relations must join concepts that
exist (in the store or the same payload), definitions render as untrusted
markdown. Neither the Expert integration nor persistence is implemented.

**Dev demo.** That example lives in
`src/graph-explorer/fixtures/html-tag-matching.ts` — used by
`runtime-update.test.ts` and never imported by app code, so it is not in the
bundle (the test checks `static/dist`). To see it live, open the demo lesson's
graph and run in the DevTools console:

```js
algebenchKnowledgeGraph.applyUpdate({
  concepts: [{ id: "dsa.html-tag-matching", label: "HTML Tag Matching", category: "problem",
               definition: "Check that every opening tag is closed by its own closing tag, innermost first." }],
  relations: [
    { source: "dsa.html-tag-matching", target: "dsa.stack", type: "uses" },
    { source: "dsa.html-tag-matching", target: "dsa.lifo-order", type: "uses" },
    { source: "dsa.html-tag-matching", target: "dsa.balanced-brackets", type: "related-to" }
  ]
})
```

## Extending to other graph types

`GraphEngine<N, E>`, `GraphViewModel<N, E>`, `CytoscapeGraphView` and
`GraphExplorer` are generic. A new graph type (expression graph, code graph,
lesson/scene graph, system design graph) supplies:

1. its own payload types `N`, `E` and loader into a `GraphEngine` — no shared
   universal schema;
2. a `GraphTypeAdapter` (labels, classes, search text, details HTML, legend);
3. stylesheet rules for its classes (the stylesheet builder is per view today;
   move it onto the adapter when the second type lands).

Cross-graph references are modelled as `CrossGraphRef` on concept data and
`crossLinks()` on the adapter, with `DetailsActions.openCrossLink` for the
future drill-down. Each context keeps its own view model, so a tabbed
multi-graph UI preserves each graph's exploration state. The existing math
Semantic Graph panel is unchanged.

## Dependency security (Cytoscape.js)

| Check | Result (2026-11-09) |
|---|---|
| Version | `cytoscape@3.34.4` — `latest` dist-tag, published 2026-10-15 (25 days old), pinned exactly |
| Advisories | OSV (`npm/cytoscape`): none. GitHub Advisory DB: none. `npm audit`: 0 vulnerabilities after install |
| Dependencies | none (zero runtime dependencies; nothing transitive added) |
| Provenance | registry signatures verified (`npm audit signatures`); SLSA v1 provenance attestation published |
| License / maintenance | MIT; maintained by the Cytoscape consortium, releases every few weeks in 2026 |
| Loading | bundled by Vite into its own lazy chunk (`static/dist/cytoscape.esm.js`), imported on first graph display — never from a CDN; no extensions or plugins |

## Performance

Model + view model (Node, `src/graph-explorer/perf.test.ts`; random graph,
~3 relations per concept): building the store is ~3.5 ms at 1,000 concepts;
focus / 2-hop / expand / runtime update / overview all stay under ~1 ms.

Renderer (Chromium, real explorer, synchronous work only — measured in a
background tab, so paint is excluded):

| Concepts (relations) | ingest | overview sync (all shown) | full re-layout | focus 1-hop | expand | live add | reopen from saved state |
|---|---|---|---|---|---|---|---|
| 20 (35) | 0.4 ms | 10 ms | 5 ms | 0.5 ms | 1 ms | 0.7 ms | 22 ms |
| 100 (193) | 0.6 ms | 29 ms | 26 ms | 3 ms | 1.5 ms | 0.6 ms | 42 ms |
| 500 (998) | 3.8 ms | 120 ms | 41 ms | 22 ms | 3.9 ms | 2 ms | 145 ms |
| 1,000 (1,998) | 3.2 ms | 217 ms | 82 ms | 54 ms | 3.5 ms | 1.4 ms | 282 ms |

A live update costs about the same at every size because only the changed
elements are touched. Showing *everything* grows roughly linearly with what is
drawn (plus a quadratic collision check in the placement of many new nodes at
once), which is why the default view is bounded (`maxVisible` 250, overview of
the 40 best-connected concepts) and exploration is progressive.

**Resizing without flicker.** Resizing a canvas element clears it, and Cytoscape
redraws only on its next frame, so each `cy.resize()` shows one blank frame —
continuous resizing (the grip, a mode transition) flickered. The view draws
synchronously right after each resize (`renderNow`, the renderer's own
`render()`); measured 0 of 20 blank frames versus 20 of 20 before. Hover
cursor/tooltip live on the container's parent, because Cytoscape treats any
attribute change on its container as a resize.

## Known limitations

- Only two lessons carry a `knowledgeGraph` block today (the demo and
  `draft/parenthesis-validation`); the explorer says so in its status line.
- Lessons opened from a local file contribute to the store for the session but
  cannot be navigated back to by id.
- Placement of new nodes is a deterministic ring around the anchor, not a force
  layout; very dense expansions can need the explicit re-layout button.
- Node positions/viewport persist for the session only (not across reloads).
- The popup is fixed-position (no drag/resize), matching the app's other
  status-bar popups; the embedded slot is vertically resizable.
- No automated browser tests: the repo has no browser test runner. The UI flow
  was verified by hand in the in-app browser (see the PR's test plan).
