"""The structure animator's signature: what to explain, the context, and the scene and steps it answers with.

Every input is ``str``; every output is flat (the line adapter's format: no escape layer, one level deep), so speech
and values arrive exactly as written. The ``desc``s are prompt surface, written for the model.
"""
from __future__ import annotations

import dspy
from pydantic import BaseModel, ConfigDict, Field


class AnimShape(BaseModel):
    """One data structure (or value) of the scene, drawn as the lesson's diagrams are."""

    model_config = ConfigDict(extra="ignore")

    id: str = Field(description="a short name for it (letters, digits, _): what the steps act on, e.g. `nums`, `stack`")
    kind: str = Field(default="", description="array, stack, queue, deque, set, map (the hash map data structure, "
                                              "only when hashing or lookup by key is the point), table (rows and "
                                              "columns: any plain table, such as headers and their values, a "
                                              "comparison, a schedule, a truth table, or a database table when its "
                                              "columns carry keys), list (a linked list), heap, graph, tree, trie (a "
                                              "prefix tree of words), matrix (a grid of cells by row and column: a "
                                              "2D grid, a DP table, an adjacency matrix; both axes numbered), string "
                                              "(a word drawn one cell per character), box (a labeled block: a "
                                              "concept, a component), value (a named scalar) "
                                              "or text (a caption); empty with `reuse` or `spec`. Name: value pairs "
                                              "that are not a hash map (HTTP headers, settings, a record) are a table "
                                              "of two columns; a grid of numbers is a matrix, never a table")
    label: str = Field(default="", description="its name as shown, e.g. `nums`, `seen`; empty for none")
    values: str = Field(default="", description="its elements, comma-separated, in order (a matrix's rows "
                                                "separated by ; and each row's cells by ,: 1, 0, 0; 0, 1, 0; a string's "
                                                "text as it is written, nothing between its letters: BANC, never B, A, N, C; a box's title; an array's cells, a "
                                                "stack's from bottom to top, a queue's from the front, a heap's in "
                                                "array order, a map's values, a graph's nodes, a trie's words, a value's value); "
                                                "a few, at most a dozen: 10, 20, 30; an element that is a pair or tuple in brackets, kept whole: "
                                                "[1, 3], [2, 6], [8, 10]. A table's rows: separated by ; "
                                                "each row's cells by , in column order, and … for rows not drawn: "
                                                "1, Ann, EU; 2, Bob, US; …")
    keys: str = Field(default="", description="a matrix's column labels, comma-separated (leave empty to number "
                                              "them); a map's keys, comma-separated, matching `values` one for one. A "
                                              "table's columns, comma-separated, each a name, or name:key for a "
                                              "database's key column (key pk, fk, unique, index, partition or sort; "
                                              "never on a plain table), … for columns not drawn: "
                                              "id:pk, name, region:partition, …")
    edges: str = Field(default="", description="a graph's edges, comma-separated as from-to: A-B, B-C")
    order: str = Field(default="", description="a heap's order: min (default) or max")
    reuse: str = Field(default="", description="the id of a shape in `structure` to reuse as it is drawn there (its "
                                              "label, header, kind), with `values`/`keys` replacing its contents when "
                                              "given; empty to make a new one")
    note: str = Field(default="", description="a few words shown small under it; empty for none")
    spec: str = Field(default="", description="any other shape of the diagram language, written whole as its JSON "
                                              "(a group of shapes, a box with fields, a list with fields, a tree "
                                              "with left and right), with `kind` inside it; empty when the fields "
                                              "above say it")


class AnimStep(BaseModel):
    """One beat: what is said, and at most one action, shown while it is said."""

    model_config = ConfigDict(extra="ignore")

    say: str = Field(description="what is said at this step: one or two short spoken sentences, plain words")
    action: str = Field(default="", description="what happens while it is said; empty or none for words alone. "
                                                "array: insert, append, remove, update, swap, access, copy; "
                                                "stack: push, pop, peek; queue: enqueue, dequeue, peek; "
                                                "deque: push_front, push_back, pop_front, pop_back, peek; "
                                                "set: add, remove, has; map: put, get, remove; "
                                                "list: insert, append, remove, traverse; heap: push, pop, peek; "
                                                "table: insert, select, update, delete; "
                                                "graph: visit, traverse, add_edge, remove_edge; tree: visit; "
                                                "trie: insert, search, starts_with (value: the word or prefix); "
                                                "matrix: update, access (index: the row, index2: the column); "
                                                "string: update, access (index: the character's position); "
                                                "value, text: set; any shape, of any kind: set_values (its contents "
                                                "set directly, a state change with no work shown). On anything: highlight, "
                                                "unhighlight, compare (two things side by side), show, hide, note")
    target: str = Field(default="", description="the id of the shape acted on (for highlight, compare, show, hide: "
                                                "an element too, as `nums.2` (cell 2), `seen.7` (key 7's entry), "
                                                "`grid.1.2` (row 1, column 2), `stack`)")
    targets: str = Field(default="", description="more elements, comma-separated, for highlight, compare, show, hide; "
                                                 "a graph's path for traverse")
    index: int = Field(default=-1, description="the position (from 0) for insert, remove, update, access, swap, "
                                               "copy (from), traverse (up to); -1 for none")
    index2: int = Field(default=-1, description="the second position: swap's other, copy's (to); -1 for none")
    value: str = Field(default="", description="the value inserted, pushed, put, added, set or looked for; a graph "
                                               "edge's end, a node to visit; for set_values, the new contents, "
                                               "comma-separated (a map's as key=value; a string's as its plain text: BANC)")
    key: str = Field(default="", description="a map's key (put, get, remove); a graph edge's start; a table's "
                                             "WHERE for select, update, delete: a primary key value (2), or "
                                             "column=value (name=Bob)")
    tone: str = Field(default="", description="for highlight: accent, good, warn, bad, info or muted; empty for "
                                              "the default")
    expect: str = Field(default="", description="optional: the target's contents after this step, comma-separated "
                                                "(a map's as key=value), to check the action gives exactly that; "
                                                "empty for no check; never for a table")
    save: str = Field(default="", description="a name for the state this step ends in, to come back to later; empty "
                                              "for none")
    go: str = Field(default="", description="the name of a state saved earlier (or `start`) to jump back to BEFORE "
                                            "this step, set directly, not animated; empty to go on from here")
    line: str = Field(default="", description="the line of `code` this step's action does, as `n`, or `a-b` for a "
                                              "block (a loop, an if with its body); empty when `code` is none, when "
                                              "the animation is not this code's own operations, and on steps that "
                                              "only set up, point or sum up")
    mark: str = Field(default="", description="how the pointer shows `line` in the code, on the one or two steps "
                                              "whose line matters most (the move the point turns on): underline (the "
                                              "line's words, as a teacher underlines what to read), circle (around "
                                              "it, for a block or a condition that decides) or point (the hand rests "
                                              "on it); empty on the rest, and whenever `line` is empty")


class StructureAnimationSig(dspy.Signature):
    """You make a short animated explanation for a learner: a small scene of data structures and a few narrated
    steps, each saying one or two sentences while one thing happens on the scene. It plays inside a walk-through, at
    the moment `topic` is explained, so it shows exactly that and nothing more: not the whole algorithm, not its whole
    run, only the few operations the point needs, on a small example (three to six elements).

    The scene: `shapes`, each a data structure (array, stack, queue, deque, set, hash map, linked list, heap, graph,
    tree, trie, matrix, string) or a named value; any other shape of the diagram language (a box, a group) can be
    written whole in `spec`. Every kind can be pointed at (highlight, compare, note) and set directly (set_values);
    the operations above move only the kinds they name. `structure` is the lesson's own diagram of this code when there is one: reuse what fits
    (`reuse` a shape by its id, giving new `values` for the example), never all of it, and make new shapes for anything
    else. Keep it small: the shapes the point needs, usually one to three.
    The topic need not be code: any idea where data changes is drawn with these shapes, labeled in its own terms. A
    database's lock table is a hash map (row: holder), transactions waiting for a lock a queue, a conflict graph a
    graph (an edge closing a cycle), a row's versions a list; a cache, a scheduler's ready queue, a set of visited
    states likewise.

    The steps say WHAT happens; how it moves is drawn for you, faithfully to the operation's cost:
    - an array `insert` shifts every later element one place right, one at a time (the O(n) work), then places the
      value; `append` places it at the end and moves nothing (a dynamic array's append is amortized O(1): say so,
      never plain O(1)); `remove` closes the gap the same way, left;
    - a stack's push and pop, a queue's enqueue and dequeue, a deque's ends: at their end, at once;
    - a hash map's `put`, `get` and `remove`, a set's `add`, `has` and `remove`: at once, by key or value, with no
      buckets, hashing or scanning shown (the abstraction the learner thinks in), unless `topic` is about those;
    - a linked list's insert and remove walk to the place node by node, then link at once;
    - a table's select, update and delete find their rows as a database does: by the primary key (or another key or
      index column) through the index, at once (O(log n)); by the partition key, scanning only that partition; by
      any other column, scanning every row one at a time (O(n), a full scan). `insert` (value: the cells) places the
      row in its partition and refuses a duplicate primary key; `update`'s value is column=value. Draw only the
      columns and rows the point needs, with … for the rest (a few rows, the key, the column in question);
    - a heap's push and pop sift by swaps, each a step;
    - a trie's `insert` walks the word from the root one letter (one node) at a time, following the nodes there and
      creating each missing one as it reaches it, then marks the word's end; `starts_with` walks the prefix and fails
      at the first missing letter; `search` walks the same way and also needs a word to end at the last node. Each is
      O(length of the word), however many words are stored. Start a trie with a few words (`values`), or none to
      build it up with inserts;
    - highlight, compare, note, show and hide direct attention without changing any data.
    Each change is drawn as what it means (a new element drops into place, a changed value glows, an element reached
    by index or key has a ring close in on it, a key not there makes the map shake, a shift hops, a swap arcs), and a
    counter under the scene counts the operation's work as it is done, with its cost ("insert · 3 shifts · O(n)"): your
    `say` can point at it ("count the shifts").
    So never spell out an operation's micro-steps yourself (no "shift 30, shift 20" steps): one `insert` step shows
    them, and its `say` says what to watch ("Watch how every element after index 1 has to move"). Say why the work
    matters when the point is its cost.

    One action per step; a step with no action is words over the scene as it is. Order the steps as a teacher
    would: set the scene, point at what matters (highlight), do the operation, point at the result, say what it
    shows. Six to twelve steps.

    To compare alternatives (the right way, then a wrong one; two approaches), save the state at the fork (`save`),
    play one way, then come back (`go`, set directly, not animated) and play the other: start -> right -> start ->
    wrong. `go` alone restores the state: the step that goes back needs no action of its own. A wrong way that is not a real operation (shifting in the wrong direction, so a value is overwritten) is
    shown with plain actions that say what happens: `copy` (one cell's value written over another), `update`,
    `set_values`; never as a real operation done wrong. Say plainly it is the wrong way.

    When `code` is given and the animation shows what that code does (its operations on its own structures, named as
    it names them), tie each step that does a line's work to that line (`line`): the code panel follows the animation,
    showing the line as the step plays. Mark the one or two steps that matter most with `mark` (underline, circle or point). When there is no
    code, or the animation illustrates an idea rather than this code's own steps (a general data structure, another
    approach, a comparison), leave every `line` empty.

    The example is an illustration, not the learner's code running: say so when it could be mistaken for it ("Take a
    small example: ..."). Use the learner's names (`nums`, `seen`) and values that make the point. Speak warmly and
    plainly, first person, to the learner as "you"; values as shown; never read code symbol by symbol.
    """

    topic: str = dspy.InputField(desc="what to explain with the animation, as asked")
    context: str = dspy.InputField(desc="where it is explained: the lesson and step, the code the learner works on, "
                                        "what was just said; may be empty")
    code: str = dspy.InputField(desc="the code the learner works on: its file name, then its lines numbered as `n: "
                                     "text`; `none` when there is none")
    structure: str = dspy.InputField(desc="the lesson's diagram of this code (JSON: shapes with ids, kinds, contents, "
                                          "links), to reuse from; `none` when there is none")

    title: str = dspy.OutputField(desc="a short title for the animation, a few words")
    layout: str = dspy.OutputField(desc="how the shapes are arranged: column (one under another, the default) or row. "
                                        "It is shown in a narrow panel, about 70 characters across: row only for two or "
                                        "three small shapes whose cells, labels and notes side by side fit that width; "
                                        "more shapes, or wider ones, go in a column")
    legend: str = dspy.OutputField(desc="what each symbol the animation uses stands for, when it uses any that the code "
                                        "does not define on screen (n, k, L, V, E in a complexity such as O(n · L), a "
                                        "formula's variables): `symbol: meaning` entries separated by ; (n: the words in "
                                        "the list; L: the length of a word), in the order they appear; empty when none")
    shapes: list[AnimShape] = dspy.OutputField(desc="the scene's shapes, as they start")
    steps: list[AnimStep] = dspy.OutputField(desc="the steps, in order")


INPUT_FIELDS = tuple(StructureAnimationSig.input_fields)
