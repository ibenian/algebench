"""The structure-diagram expert's signature: what to illustrate, and the one diagram it answers with.

Every input is ``str``. The diagram is written as JSON in the structure-diagram language (docs/structure-diagrams.md);
the handler parses it, checks it against the lesson schema (`$defs/structureDiagram`) and that every connection
lands on a shape, and asks once more with what was wrong. The ``desc``s and the docstring are prompt surface.
"""
from __future__ import annotations

import dspy

#: The language, condensed from docs/structure-diagrams.md: what the model may write.
LANGUAGE = """
THE LANGUAGE (JSON; the engine lays out, sizes and routes everything; you only say what to draw)

The diagram: {"title", "items": [shapes], "layout": "column"|"row"|"grid", "gap": "sm"|"md"|"lg", "columns": n,
"links": [...], "pointers": [...], "ranges": [...], "highlights": [...], "caption", "legend"}. Only these keys.
"legend": ["n: the words in the list", "L: the length of a word"], what each symbol stands for.

A shape: {"kind", "id", ...its content, "label", "labelAt": "left", "note", "tone"}. Ids: letters, digits, _ and -,
unique in the diagram. Kinds and their content:
- value: "value" (or "tex") — a named scalar: {"kind":"value","id":"target","label":"target","value":9}
- text: "text" (or "tex"), "size": sm|md|lg — an unframed line (a formula, a short statement)
- box: "title", "text" (a second line), "fields": [{"name","value"}], "shape": round|rect|pill|circle — a concept, a
  component, a record
- group: "items", "layout": row|column|grid, "frame": true with "title" — a dashed container around related shapes
- array: "items", "indices": true|false|start — cells; "dir": "column" stacks them
- string: "text" — one cell per character
- set: "items" (chips); stack: "items" bottom first; queue, deque: "items" front first
- matrix: "rows" (list of lists), "rowLabels", "colLabels"
- table: "columns" (names, or {"name","key": pk|fk|unique|index|partition|sort}), "rows" (lists of cells, or {"cells": [...],
  "tone"} for a row with a tone); "…" as a row or column for what is not drawn
- map: "entries": [{"key","value"}], "header": ["key","value"] or false, "dir": "row"
- list: "items" (values, or {"id","fields":[{"name","value"}]}), "doubly": true, "head"/"tail": true or a label
- tree: "root": {"value", "children": [...]}; with "binary": true use "left"/"right" (null keeps an empty side).
  Values are short (a key, a number); a tree of questions and choices is a "decision", not a tree
- heap: "items" in array order (drawn as the complete tree); trie: "words"
- graph: "nodes" (ids, or {"id","tone"}), "edges": [[from, to] or [from, to, weight]], "directed": true,
  "layout": layered|circle|row|grid, "shape": "box" for vertices named by words (modules, functions, tasks)
- sequence: a UML sequence diagram, for who calls whom in time order. "participants": [{"id","name","type":
  object|actor}] left to right ("lim: Limiter"; an actor for a person or an outside caller); "messages" in time
  order, each a message {"from","to","text","type": sync|async|return|create} (sync, a call, is the default; a
  return is the reply, from the callee back to its caller, with the value; from == to is a call to itself), a note
  {"note","over": id or [id, id]} (a comment over lifelines: the state or the reason at that moment; "\\n"
  breaks it into lines), or a
  fragment {"fragment": alt|opt|loop|par|break|critical, "label": "[guard]", "messages": [...], "else": [{"label":
  "[else]", "messages": [...]}]}. Calls are numbered for you; activation bars follow each call to its reply. One
  sequence item is the whole diagram; its parts are addressed "seq.lim", "seq.m2" (messages m1, m2, … in order)
- decision: a decision tree, top down, for choosing among approaches. "root": a question {"question": short, ending
  in "?", "branches": [{"label": the answer (yes/no, n ≤ 10⁴, sorted, …), "then": the next question or a leaf}]} or
  a leaf {"choose": the approach, "time": "O(n log n)", "space": "O(1)", "why": a few words, "best": true on the
  one to pick}. One decision item is the whole diagram; nodes are addressed "dt.q1", "dt.l2" or by their "id"
An item is a bare value or {"id","value","tone","label"}. Values: numbers, strings, booleans, null (∅), {"tex": "..."}.

Addresses (what connections point at): a shape's id, then its element, joined by dots: "nums", "nums.2" (position),
"nums.x" (an item's id), "seen.7" (a map entry by key), "seen.7.value", "list.b", "list.b.key", "grid.1.2",
"g.A" (a graph node), "g.A-B" (an edge), "t.5" (a tree node by its value), "h.0" (a heap position).

Connections, each with an optional "id":
- links: {"from", "to" (an address or a list), "label", "line": solid|dashed|dotted, "arrow": end|start|both|none,
  "tone"} — a relation between two things: a reference, a mapping, a step from one to the next
- pointers: {"to", "label", "side": top|bottom|left|right, "tone"} — a named index or reference (i, lo, hi, head, top)
- ranges: {"from", "to", "label", "side", "style": bracket|box|shade, "tone"} — a span (a window, a sorted part)
- highlights: {"targets": address or list, "tone", "style": fill|outline}

Tones, for meaning only: accent (the focus), good (found, kept, correct), warn (being examined), bad (rejected, a
conflict), info (related), muted (discarded, out of range).

Example (an LRU cache):
{"title": "LRU cache: hash map + doubly linked list",
 "items": [{"kind": "map", "id": "cache", "label": "cache", "dir": "row", "entries": [{"key": "a", "value": "•"}, {"key": "b", "value": "•"}]},
           {"kind": "list", "id": "order", "label": "most recent first", "doubly": true, "head": true, "tail": true,
            "items": [{"id": "b", "fields": [{"name": "key", "value": "b"}, {"name": "val", "value": 20}]},
                      {"id": "a", "fields": [{"name": "key", "value": "a"}, {"name": "val", "value": 10}]}]}],
 "links": [{"from": "cache.a.value", "to": "order.a", "line": "dashed"}, {"from": "cache.b.value", "to": "order.b", "line": "dashed"}],
 "pointers": [{"to": "order.a", "label": "evict next", "side": "bottom", "tone": "warn"}],
 "caption": "The map finds a node in O(1); the list keeps them in use order, so the least recent is at the tail."}
"""


class StructureDiagramSig(dspy.Signature):
    """You draw ONE static diagram that explains an idea to a learner, the way the best cheat-sheet illustration
    would: a single figure someone could look at for ten seconds and carry the idea away.

    Work caption-first. Decide the one takeaway (`takeaway`): a single sentence a learner should remember. Then draw
    exactly what makes that sentence visible, and nothing else. Write the plan before the diagram (`plan`): each
    piece you will draw and why it earns its place.

    It is ONE frame, not a sequence: there is no next step, no animation, nothing revealed later. Everything that
    matters is visible at once, at one glance. A process is shown as its one telling state (the moment the key move
    happens, with what it acts on marked), not as a series of states; show two states side by side only when the
    contrast between them is the point (before and after, right and wrong), each labeled.

    What makes it good:
    - Conceptually valid: every value, link and label is correct; the example actually exhibits the idea (a state the
      algorithm can really be in, numbers that work). Never draw a relation that isn't true.
    - Minimal, yet complete: every piece is needed for the takeaway, and nothing the takeaway needs is missing. One
      idea per figure; a small concrete example (three to eight elements), not the general case. No decoration.
    - Pedagogical: show the structure the idea lives in, the moment that matters (the state just before or after
      the key move), and the relation that is the point (the link, the pointer, the range). Use the learner's names
      when there is code (`nums`, `seen`, `lo`).
    - Signal the essential: emphasis (`tone`, `highlights`) on the one or two things to look at, meaning, not
      decoration; at most three tones in the figure, used consistently (the same tone means the same thing).
    - Labels at their target (spatial contiguity): a pointer on the element, a link's label on the link, a `note`
      under a shape; no key for the shapes themselves. Short words: a label is a few words, a note one short phrase.
    - Name every symbol: when the figure uses a symbol the code does not define on screen (n, m, k, L, V, E in a
      complexity like O(n · L · 26), a formula's variables), the `legend` says what each one stands for, one short
      line each ("n: the words in the list"), in the order they first appear. Never a symbol left unexplained.
    - A complexity is correct, or it is not drawn: O(…) is the worst case unless the figure says otherwise, and it
      counts every cost (copying, building or hashing a string of L letters is O(L), not O(1)). An idea that only
      speeds up the typical case (searching from both ends, pruning, a good order) leaves the worst case unchanged:
      say what it saves in words ("visits about b^(d/2) words, not b^d"), never as a smaller O of the input size.
    - Pick the shape the idea lives in: a dictionary lookup is a map, a sorted window a range over an array, an
      order of work a queue, dependencies a graph. Several related structures sit side by side (`layout`: row) or
      stacked (column), with links for the references between them; a `group` with `frame` only to bind parts that
      form one whole.
    - Fit the width: the figure is shown in a narrow panel, about 70 characters across. Before choosing a row,
      estimate its width: each shape's longest line plus every link label between them. When a row of shapes and
      the labels on the links between them would run past about 70 characters, stack them instead (`layout`:
      column, a graph's layout layered top to bottom), so the links run down the page with their labels beside them.
    - The `caption` states the takeaway in words with the figure's own values (under 160 characters); the `title`
      names what is drawn in a few words.

    A cheat sheet, when that is the kind asked for, is the one exception to "one idea" and to the narrow width:
    several small panels on one theme in a grid, each panel minimal by the rules above, the same structure in every
    panel so they compare; its request says how. Draw one only when it is asked for by name or as an infographic.

    When `kinds` is given, first choose the ONE kind of diagram that fits the topic best (`kind`), then draw it as its
    request there says:
    - The topic asks for a kind, by name or by what it is for, in any language: that kind, always. "durum makinesi" is
      the state machine; "something to remember it by", "akılda kalıcı kart" the mnemonic; "which one when" the
      decision tree; "where is it slow" the bottleneck analysis.
    - Otherwise compare before choosing (`candidates`): three kinds of different families, each with the one thing a
      learner would see in it at a glance. Families: the data itself (data structures, entities), behaviour (states,
      flow, messages), structure (classes, components, dependencies), judgement (comparison, decision tree, what if,
      bottleneck, mnemonic). Choose the one whose picture IS the takeaway, not the one that retells the code.
    - A sequence diagram retells who did what in order, and nearly any code can be told that way, so it is the easy
      choice and seldom the best. Choose it only when the topic asks for the order of the exchange, or when parts
      that call each other (client, service, store) are the idea. Two sessions or threads interleaving are no such
      case by themselves: what went wrong shows in the data (what each read, what was left at the end, against what
      should have been), in who waits for whom, or in the rule that was broken.
    - When no kind on the list shows it as well as the data structures drawn at their telling moment, draw those
      (`kind`: "data structures").

    When `code` is given, draw the data structures that code works on, named as it names them, at the moment the
    takeaway is about (or, with a kind chosen, that kind of diagram of this code). `structure`, when given, is the
    lesson's existing diagram of this code: stay consistent with its names and shapes, but draw the new point, not a
    copy of it.

    When `feedback` names problems with an earlier attempt, fix each of them and keep the rest.
    """

    topic: str = dspy.InputField(desc="what the diagram should explain, as asked")
    context: str = dspy.InputField(desc="where it is shown: the lesson, the step, what the learner is studying; may be empty")
    code: str = dspy.InputField(desc="the code the learner works on (its file name, then its lines); `none` when there is none")
    structure: str = dspy.InputField(desc="the lesson's existing diagram of this code (JSON), to stay consistent with; `none` when there is none")
    kinds: str = dspy.InputField(desc="the kinds of diagram to choose from, each `## name`, then how to draw it; `none` when the topic says what to draw")
    feedback: str = dspy.InputField(desc="problems found in an earlier attempt, one per line, with that attempt; `none` on the first try")

    candidates: str = dspy.OutputField(desc="the kind the topic asks for, if it asks for one; else three candidates of different families, one per line: the kind, then what a learner sees in it at a glance; `none` when `kinds` is none")
    kind: str = dspy.OutputField(desc="the kind of diagram chosen, by its name in `kinds` (or `data structures`), nothing else; `none` when `kinds` is none")
    takeaway: str = dspy.OutputField(desc="decided before drawing: the one sentence the learner should remember")
    plan: str = dspy.OutputField(desc="each piece to draw, one per line, with why it is needed for the takeaway")
    diagram: str = dspy.OutputField(desc="the diagram as JSON in the language above: one object, nothing before or after it")


#: The language goes after the docstring (a docstring must be a plain literal to be one).
StructureDiagramSig = StructureDiagramSig.with_instructions(f"{StructureDiagramSig.instructions}\n{LANGUAGE}")

INPUT_FIELDS = tuple(StructureDiagramSig.input_fields)
