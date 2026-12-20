# Contributing to AlgeBench

## Vision

My ultimate goal is to create an agentic system that can genuinely engage in the tangible learning process — fostering that explorative, experimental mindset, willing and courageous enough to ask daring questions freely, supported by an infinitely patient tutor that can meet you exactly where you are and take you wherever you want to go.

Every contribution brings that vision closer to reality.

---

## Project Stage

AlgeBench is in early and active development. The codebase is evolving quickly — APIs, scene format fields, and rendering behavior can change between commits. Keep this in mind if you are building on top of it.

## Where Help Is Most Needed

**The scene library is the heart of the project.** The most valuable thing you can contribute right now is a new lesson scene.

My belief, at this stage of the project, is that the best contributions come from people who are already working on a real math problem or teaching a real concept — not from someone looking for something to contribute. If you are using AlgeBench to explore a topic (orbital mechanics, Fourier analysis, linear algebra, differential equations, machine learning, whatever it may be) and find yourself wanting something the tool does not yet support, that is the right moment to engage:

- **Feature request** — open an issue describing your use case and what you were trying to visualize. The context of a real problem makes the request concrete and actionable.
- **Pull request** — if you built something that works and want to share it, submit it. A scene contributed from genuine use is almost always better than one written speculatively.

This context-driven model keeps collaboration grounded. A contributor who says "I am teaching a course on rotating reference frames and built this scene" is far easier to collaborate with than an abstract feature request in isolation.

**Most contributions don't require touching any Python or JavaScript.**
The two most impactful things you can contribute are new scenes and new voice characters.

## Adding a Scene

Scenes are plain JSON files in `scenes/`. Each one is a self-contained interactive lesson.

### How to Build a Scene

The recommended workflow for building a full-featured scene is to work collaboratively with a coding agent using the **`algebench-scene-builder`** skill for Claude Code. This skill gives the agent full knowledge of the scene format, element types, expression sandbox, slider system, animation model, and best practices — so you can describe what you want to visualize and iterate on the JSON together through conversation.

Start by describing your math topic and what you want to show. The agent will propose a scene structure, you review it, and you refine it together — adjusting element placement, step flow, slider ranges, labels, and the markdown explanation until it matches your intent. This back-and-forth is how the existing built-in scenes were built.

**Why not build scenes inside AlgeBench directly?**

The long-term goal is to build scenes entirely within AlgeBench through the embedded AI chat. The AI agent can already create scenes, set sliders, and adjust the camera in real time. However, at this stage the agentic capabilities are not yet sophisticated enough to produce the level of quality and depth needed for full-featured scenes — multi-step progressive reveals, well-tuned physics simulations, clean markdown explanations, and carefully designed slider interactions. Building that quality interactively requires a tighter iteration loop and better context than the in-app agent currently supports.

Until that gap closes, a coding agent with the `algebench-scene-builder` skill is the most productive path to a polished scene.

**Minimal scene:**

```json
{
  "title": "My Scene",
  "description": "A short description shown below the title.",
  "markdown": "## My Scene\n\nExplanation text with $\\LaTeX$ math support.",
  "range": [[-4, 4], [-4, 4], [-4, 4]],
  "camera": { "position": [2, 2, 3], "target": [0, 0, 0] },
  "views": [],
  "elements": [],
  "steps": []
}
```

**Scene fields:**

| Field | Type | Description |
|-------|------|-------------|
| `title` | string | Shown in the title bar |
| `description` | string | Short subtitle shown in UI |
| `markdown` | string | Full lesson text, rendered in the Doc panel. Supports LaTeX math (`$...$`) and Markdown. |
| `range` | `[[xmin,xmax],[ymin,ymax],[zmin,zmax]]` | Axis bounds |
| `camera` | `{position, target}` | Initial camera position |
| `visualBindings` | object, optional | Map imported visual roles to element IDs in this scene. |
| `elements` | array | Objects to display (vectors, planes, points, etc.) |
| `steps` | array | Progressive reveal steps for narrated walkthroughs |

### Optional visual templates

Declare visual templates once at the lesson root alongside `import`. A single-scene file also takes the list at its root.
The [Rotating Habitat lesson](scenes/rotating-habitat.json) uses this field.

```json
"import-visual": ["habitats/rotating-drum"]
```

Each scene supplies its own geometry, expressions and sliders. The drum uses
`hull_shell` and `strut_e_top` by default. A scene with different element IDs can
set `"visualBindings": {"hull_shell": "outer_wall", "strut_e_top": "rim_marker"}`.
A scene without the required geometry keeps its usual Scientific view.

Omit `import-visual` or use an empty list to skip visual packages. Only registered
names pass validation. The runtime ignores unknown names from unvalidated sources.

- The [AlgeBench viewer](src/visuals/core/viewer.ts) owns one toolbar, renderer, shared light, mode transition and flight camera per active view. Fit frames all visible bounding spheres in world space. The first visible sky supplies the background.
- [Adapters](src/visuals/adapters) bind lesson roles to model inputs and expose availability, local bounds and optional flight cameras, sky and X-Ray hints. They never create controls.
- [Flight cameras](src/visuals/core/flight.ts) are independent of lesson views. Each object can supply a named set with a home camera and optional additional cameras. Each camera samples a local point, up and forward at a distance in model units. Initial yaw and pitch are radians. The viewer applies the object transform and temporarily replaces the visible camera list. Reset returns to the entry camera and its initial offset and orientation. Exit restores the lesson panel.
- [Shared assets](src/visuals/shared) provide instanced geometry, cleanup and cached procedural materials.
- [Habitats](src/visuals/packages/habitats/docs.json) generates geometry and samples the curved promenade. [Space](src/visuals/packages/space/docs.json) generates the orbital sky. Keep UI, camera control, lesson IDs and application state outside asset packages.

To add a template, export a procedural factory from the package's `index.ts`,
document its inputs in `docs.json`, and register a lazy adapter
in [the registry](src/visuals/core/registry.ts). Add its name to the
`visualTemplate` enum in `schemas/lesson.schema.json` and run `npm run types:generate`.
An adapter returns a scene object from `mount` only for compatible scenes.
The registry detaches objects on navigation and releases cached assets on lesson change.
The drum retains up to three radius variants to bound GPU memory.

**Glossary (hoverable term definitions):**

A lesson (or single scene) can define a `glossary` at its root. Any rendered text — doc panel, captions, info overlays, proof steps, chat — links a term, and hovering, focusing or tapping it shows the definition with an Ask AI button.

```json
"glossary": {
  "RBF": {
    "term": "Gaussian RBF kernel",
    "aliases": ["radial basis function"],
    "markdown": "$k_\\gamma(x,x') = e^{-\\gamma\\lVert x-x'\\rVert^2}$ — a choice, not a result.",
    "prompt": "Explain the Gaussian RBF kernel and the inductive bias it encodes."
  }
}
```

- **Explicit:** `{{glossary:RBF}}` or `{{glossary:RBF|RBF kernels}}` (shown text). Always linked; resolves by key, term or alias.
- **Automatic:** any key, term or alias at least `glossaryMatchThreshold` characters long is linked too (lesson root, once for the whole lesson; default `2`, `0` turns it off) — first appearance per paragraph (each list item, table row and heading counts as one), longest match wins, all-caps acronyms match their exact case only. Math, code, links and HTML tags are never matched.
- **Domains:** an imported domain can ship a `glossary` in `static/domains/<name>/docs.json`; the lesson's own entry replaces a domain entry with the same key.
- `./run.sh scripts/validate_content.py` flags explicit markers with no entry.

**Choosing between static and animated elements**

Every element type comes in two flavors — static and animated. Picking the right one matters both for correctness and performance.

A **static** element is built once when the scene loads. Its position, size, and shape are fixed — they do not respond to slider changes or animation time. Use static elements for anything that does not need to move or update: a reference axis, a fixed plane, a sphere representing a planet, a background grid.

An **animated** element is re-evaluated on every frame. Its geometry is driven by **expression strings** — small math formulas that reference slider values (by their `id`) and the animation clock (`t`). Whenever a slider moves, the expressions are re-evaluated and the element updates in real time. Use animated elements whenever the shape or position should change live.

```
// Static — position is hardcoded, never changes
{ "type": "vector", "from": [0,0,0], "to": [1,0,0] }

// Animated — tip tracks slider values a, b, c in real time
{ "type": "animated_vector", "fromExpr": ["0","0","0"], "expr": ["a","b","c"] }
```

If a position could be hardcoded, use the static type. If it needs to respond to sliders or time, use the animated type. Unnecessary animated elements add per-frame evaluation cost that accumulates across a scene.

**Static element types** — built once, zero per-frame cost:

| Type | Description |
|---|---|
| `axis` | Coordinate axis line |
| `grid` | Reference grid on xy, xz, or yz plane |
| `vector` | Arrow from `from` to `to` |
| `vectors` | Batch of arrows from `froms`/`tos` arrays |
| `vector_field` | Dense arrow field from `fx`, `fy`, `fz` expressions |
| `point` | One or more points |
| `line` | Polyline through a list of points |
| `plane` | Finite plane by normal and point |
| `polygon` | Flat filled polygon from vertices |
| `cylinder` | Cylinder between two endpoints |
| `sphere` | Sphere mesh |
| `ellipsoid` | Ellipsoid with per-axis radii |
| `surface` | Height surface `z = f(x, y)` |
| `parametric_curve` | Curve from `x(t)`, `y(t)`, `z(t)` expressions |
| `parametric_surface` | Surface from `x(u,v)`, `y(u,v)`, `z(u,v)` expressions |
| `text` | 3D text label |
| `skybox` | Background — solid color, starfield, or gradient |

**Animated element types** — re-evaluated every frame, driven by slider values and time `t`:

| Type | Description |
|---|---|
| `animated_vector` | Arrow driven by `expr`/`fromExpr` expressions |
| `animated_point` | Point driven by `expr` position expressions |
| `animated_line` | Polyline with per-vertex `points` expression arrays |
| `animated_cylinder` | Cylinder driven by `fromExpr`/`toExpr`/`radiusExpr` |
| `animated_polygon` | Filled polygon with per-vertex `vertices` expression arrays |

**How a scene is built from root to steps**

Understanding this model is essential for designing scenes correctly.

When a scene loads, the renderer first builds the **root layer** — all elements defined in the top-level `elements` array. This is the permanent base of the scene: axes, the planet sphere, a reference grid, background elements that should always be visible.

Steps are then applied **incrementally on top**. Each step has two operations that happen in order:
1. **`remove`** — hide elements from previous layers that are no longer needed
2. **`add`** — render new elements for this step, register new sliders

This means elements accumulate by default. An element added in step 1 is still visible in step 2, step 3, and beyond — unless explicitly removed. The scene at any step is the result of the root layer plus every step applied so far.

```
Root elements:   [axis, sphere, grid]
After step 1:    [axis, sphere, grid] + [vector_a, vector_b]
After step 2:    [axis, sphere, grid] + [vector_a, vector_b] + [plane]     ← remove: nothing
After step 3:    [axis, sphere] + [result_vector]                          ← remove: grid, vector_a, vector_b, plane
```

Navigating **forward** applies the next step's removes and adds on top of the current state.
Navigating **backward** automatically undoes the last step — its added elements are hidden and its removes are restored. This makes the scene fully reversible without any extra authoring work.

**Practical implications:**
- Put permanent context (axes, reference objects, background) in the root `elements` — never in steps
- Only add to steps what is specific to that conceptual moment
- Be explicit about removes — if an element has served its purpose, remove it before the next idea
- Don't rely on elements disappearing automatically — they persist until removed

**Steps (progressive reveal):**

```json
{
  "steps": [
    {
      "caption": "Start with a vector **v**.",
      "add": ["v1"],
      "remove": [],
      "sliders": []
    },
    {
      "caption": "Now add a second vector **w**.",
      "add": ["v2"],
      "remove": [],
      "sliders": []
    }
  ]
}
```

**Using `remove` to keep steps focused**

Each step can remove elements that are no longer relevant before introducing new ones. This is important — a cluttered canvas confuses the viewer. Every element on screen competes for attention, so a good scene only shows what is needed for the current idea.

`remove` is an array of targets. Each target is matched by `id`, by `type`, or with a wildcard:

```json
{ "remove": [
    { "id": "intro_vector" },        // hide a specific element
    { "type": "animated_line" },     // hide all elements of a type
    { "type": "slider" },            // hide all sliders
    { "id": "*" }                    // hide everything (clean slate)
] }
```

Removes are automatically undone when the user navigates backward, so the scene stays consistent in both directions.

**Scene hygiene principles:**
- Each step should show only the elements relevant to the concept being introduced at that moment
- Remove helper elements (construction lines, intermediate annotations) once they have served their purpose
- A clean canvas at the start of a new idea is almost always better than carrying everything forward
- Use `{"id": "*"}` at the start of a step when you want a full reset before introducing a new concept

Use the built-in scenes in `scenes/` as reference — `eigenvalues.json` and `matrix-transformations.json` show sliders and animated elements.

**Tips:**
- `caption` supports Markdown and LaTeX math
- Use `"remove": ["*"]` to clear all elements in a step
- Sliders: add `"sliders": [{"id": "t", "label": "t", "min": 0, "max": 1, "value": 0.5}]`
- Animated sliders: add `"animate": true, "duration": 2000` to a slider def
- Tensor sliders: `{"id": "wq", "kind": "tensor", "label": "$W_Q$", "shape": [4, 2], "min": -3, "max": 3, "step": 0.1, "default": [[0,0],[0,0],[3,0],[0,1]]}` holds a whole matrix — in expressions `wq` is a matrix (`wq[row + 1, col + 1]`, `x * wq`), the panel shows it as a grid whose cells open a slider on hover, and a `tensor` element with `"bind": "wq"` shows and edits it in place
- Dynamic labels: add `"labelExpr": "'Value: ' + toFixed(x*100, 1) + '%'"` to any animated element — the label text updates each frame based on slider values and time

---

## Ideas and Roadmap

If you are looking for inspiration, or want a sense of the directions the project is considering:

- **[docs/feature-ideas.md](docs/feature-ideas.md)** — Platform and UX feature ideas: AI pedagogy, visualization element types, scene architecture, and longer-shot experimental ideas.
- **[docs/lesson-ideas.md](docs/lesson-ideas.md)** — Lesson concepts and content proposals: probability & statistics, machine learning, calculus, linear algebra, physics, complex analysis, and more.

Nothing in those documents is committed to — they are collections of seeds. If something there resonates with your interests or expertise, that is a good signal that a contribution in that area would be genuinely useful rather than speculative.

For system architecture and technical reference, see [docs/architecture.md](docs/architecture.md).

---

## Adding a Voice Character

Voice characters are defined in [`gemini-live-tools`](https://github.com/ibenian/gemini-live-tools) — see the contributing guide there and open a PR.

---

## License

By submitting a contribution (including pull requests), you agree that your contribution will be licensed under the same MIT License that covers this project.

### System architecture objects

Use `system_dag` for reusable architecture diagrams. `blocks` form a containment tree; `connections` define directed flow independently, including feedback such as retries. Each block has a unique `id`, `label`, `size: [width,height,depth]`, optional named `ports`, and optional nested `blocks` and `connections`. A port chooses a face (left/right/top/bottom/front/back) and a normalized `offset` from -1 to 1 along that face. Endpoints use `{block, port}`; an explicit `side` works without a named port.

Block `position` is parent-local by default. `space: "world"` uses scene coordinates. `placement: {relativeTo, side, gap, offset}` positions a block against another block. Cyclic placement and children escaping their parent are rejected. Colors inherit from the containing block; explicit colors override the role palette.

A block's `elements` array accepts existing AlgeBench elements through the normal renderer dispatcher. Their coordinates are local to the block center, in scene data units, and slider/animation updates keep that frame. Reserve space below the title/status and declare sufficient block dimensions; contents are not automatically scaled or clipped. A scene-wide object such as a skybox retains its original scene-wide meaning.

Connections are actual cylindrical pipes with `pipeRadius` (default 0.055 data units), proportional cone arrowheads, and round joints. Per-connection `radius`, `color`, `activeColor`, `activeExpr`, and `direction` (forward/backward/both/none) are supported. Orthogonal routing avoids unrelated leaf blocks; `route: "straight"` or `via: [{position, relativeTo?, space?}]` gives explicit routing. Waypoints are local to the connection's containing block by default. `textExpr`/`valueExpr` on blocks and `activeExpr` on wires respond to lesson sliders. Geometry remains stable while activity colors change.

See `scenes/draft/push-notification-system-design.json` for Kafka topic arrays embedded inside broker blocks, nested Flink operators, and external delivery/retry wiring.

### Reusable distributed-systems simulations

Import `distributed-systems` for a deterministic durable fan-out pipeline. Store configuration in ordinary scene tables: `settings`, `submissions`, `sources`, `targets`, `memberships`, `replays`, and `receiptExclusions`. Use `dataTable('submissions')` to pass all rows, or `dataTable('submissions', 0, 'tick')` to read a cell. `dsModel` combines these tables with a 1-based source selection into a structured configuration object consumed by `dsCount`, `dsCell`, `dsMetric`, `dsFlow`, and `dsExplain`. No serialized model cell is needed. See `static/domains/distributed-systems/docs.json` for table columns and webhook/background-job examples. The simulator models one staged pipeline; `system_dag` independently visualizes architecture blocks and wiring.

System diagram blocks, status text, ports, pipes, and embedded elements are independent hover-to-Ask-AI targets. Status questions include the current displayed value; connection questions identify endpoint blocks and ports. Their pick targets inherit containing-object visibility and are removed or restored with the owning lesson step.

System blocks can set `childElevation` to a small gap above their front surface. Locally positioned child blocks then stack above the parent, including both block depths and their local z offset. This repeats through nested containment; explicit world positions and relative placements retain their existing meaning. For a thin floating platform, use a shallow parent depth and a gap around 0.2 data units. Ports, embedded objects, and cylindrical wiring follow the resolved depth.

The distributed-systems domain optionally accepts source and target identity directories and `{source,target}` membership rows. With these records, the targets parameter is a query limit; identities come from matching subscriptions. `dsModel` selects the 1-based source from ordinary directory rows without mutating lesson data. Requests carry source provenance, and `resolved` records show the audience lookup. These are explicit lesson fixtures rather than a connection to a live user database. The lookup uses a fixed snapshot also preflighted for admission accounting.

A `system_dag` block can link to lesson source with `codeRef: {"file": "flink-job", "line": 23}`. `file` identifies a root `codeFiles` entry and `line` is one-based. Hover the block to reveal a `</>` shortcut beside its AI button; it pauses playback and opens that file and line in the Code tab. Each nested block owns its reference independently. Missing files or invalid line numbers do not expose a shortcut. This navigation does not change the simulation tick or its active code lines.

Code references also accept `fileExpr` and `lineExpr`, evaluated using the current scene expression scope (including sliders and `dataTable`). For example: `codeRef: {"file": "two-pointers", "lineExpr": "dataTable('trace', frame, 'line')"}`. Expressions override their corresponding literal fields when both are provided. Invalid results or expression errors hide the shortcut; clicking re-evaluates the destination using the current tick.

Scenes may materialize derived tables with `tableBindings: [{"table": "trace", "rowsExpr": "buildTrace(dataTable('input'), parameter)"}]`. The sandbox evaluates `rowsExpr` before each read of that table, using current sliders; generators should cache by their inputs. Results must be arrays of row objects. Cyclic table dependencies fail explicitly. Keep default rows in `data.trace` so the lesson JSON is inspectable; derived rows live in scene runtime data and do not overwrite the saved JSON. Playback can then bind captions to `dataTable('trace', frame, 'message')` and objects to the same selected snapshot.

### Array direction and spacing

Arrays can place their cells along a normalized 3D `direction` vector, for example
`"direction": [0, 0, 1]` for a Z stack. `arraySpacing` controls the distance between
cell centers; `cellSize` continues to control cell width. Direction overrides the
legacy horizontal/vertical `arrayLayout`. Markers and connection anchors follow
the same cell positions. Cell faces remain in the XY plane, so rotate the camera
to inspect a Z stack; front views naturally occlude records behind the front cell.

For a flat inspection view, use `arrayColumns` to wrap the sequence into rows and
optionally `arrayHeight` to fit all rows into a fixed height. Wrapped columns and
`direction` are alternative layouts and cannot be combined. Dynamic arrays support
up to 1,024 cells; large fitted grids require zooming to read individual values.

Array depth stacks can set `"hoverReveal": true`: hover an exposed cell face or edge to reveal it. Cells nearer the camera fade to 20% opacity (faces, text, and highlight rims); the selected text stays readable. Pointer leave, dragging, and array resizing restore normal opacity. This is a visual inspection aid and does not change records or simulation state.

Highlighted `system_dag` connections include a restrained moving light along the pipe route. It follows forward/backward arrow direction (both directions for `both`), stays continuous around bends, completes one traversal every second regardless of route length, and disappears with inactive highlighting. `direction: "none"` retains static illumination. The animation is a flow cue, independent of simulation ticks or real message throughput.
