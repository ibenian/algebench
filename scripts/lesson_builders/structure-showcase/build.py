"""Build scenes/draft/structure-showcase.json: code files whose Structure tab shows each kind of diagram, one step each.

The diagrams are the reference examples for structure diagrams (docs/structure-diagrams.md): a component showcase
and algorithm sketches (Two Sum, LRU cache, binary search, BFS, heap, Kadane). Run with
``./run.sh scripts/lesson_builders/structure-showcase/build.py``.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path[:0] = [str(ROOT), str(ROOT / "scripts")]
from _json_format import dumps_compact_leaves  # noqa: E402
from backend.visual_identity import stamped  # noqa: E402

OUT = ROOT / "scenes" / "draft" / "structure-showcase.json"

FILES: list[dict] = []


def code(path: str, source: str, structure: dict) -> None:
    FILES.append({"id": Path(path).stem.replace("_", "-"), "path": path, "language": "python",
                  "source": source.strip("\n"), "structure": structure})


# ── Algorithm sketches ────────────────────────────────────────────────────────

code("sketches/kadane.py", """
def kadane(nums):
    current = nums[0]
    best = nums[0]
    for x in nums[1:]:
        current = max(x, current + x)
        best = max(best, current)
    return best
""", {
    "title": "Maximum subarray (Kadane)",
    "layout": "grid", "gap": "md",
    "items": [
        {"kind": "array", "id": "nums", "label": "nums", "items": [-2, 3, -1, 4, -5, 2, 1], "indices": False,
         "note": "Illustrative input", "at": [0, 0], "span": [2, 1]},
        {"kind": "box", "id": "x", "title": "Each element x", "at": [0, 1], "span": [2, 1]},
        {"kind": "box", "id": "fresh", "title": "Start new", "text": "x", "at": [0, 2]},
        {"kind": "box", "id": "extend", "title": "Extend", "text": "current + x", "at": [1, 2]},
        {"kind": "box", "id": "max", "title": "max", "shape": "pill", "tone": "info", "at": [0, 3], "span": [2, 1]},
        {"kind": "box", "id": "current", "title": "current", "text": "best ending here", "tone": "info", "at": [0, 4]},
        {"kind": "box", "id": "best", "title": "best", "text": "global maximum", "tone": "good", "at": [1, 4]},
        {"kind": "box", "id": "ret", "title": "return best", "shape": "rect", "tone": "good", "at": [1, 5]},
    ],
    "links": [
        {"from": "nums", "to": "x"},
        {"from": "x", "to": ["fresh", "extend"]},
        {"from": ["fresh", "extend"], "to": "max"},
        {"from": "max", "to": "current"},
        {"from": "current", "to": "best"},
        {"from": "best", "to": "ret"},
    ],
    "caption": "The result is connected to the global maximum.",
})

code("sketches/two_sum.py", """
def two_sum(nums, target):
    seen = {}
    for i, x in enumerate(nums):
        need = target - x
        if need in seen:
            return [seen[need], i]
        seen[x] = i
""", {
    "title": "Two Sum — one pass with a hash map",
    "layout": "grid", "gap": "lg",
    # Visual Cue (Type along): the problem's inputs show from the start; the rest as the learner's code builds it.
    "given": ["nums", "target"],
    # The map sits over nums so a stored index points straight down at its number; labels go left to keep that clear.
    "items": [
        {"kind": "map", "id": "seen", "label": "seen", "header": ["value", "index"], "dir": "row", "at": [0, 0],
         "entries": [{"key": 2, "value": 0, "tone": "good"}]},
        {"kind": "value", "id": "need", "label": "need", "tex": "9 - 7 = 2", "tone": "accent", "at": [1, 0]},
        {"kind": "array", "id": "nums", "label": "nums", "labelAt": "left", "items": [2, 7, 11, 15], "at": [0, 1]},
        {"kind": "value", "id": "target", "label": "target", "value": 9, "at": [1, 1]},
        {"kind": "value", "id": "answer", "label": "return", "value": "[0, 1]", "tone": "good", "at": [1, 2]},
    ],
    "pointers": [{"id": "i", "to": "nums.1", "label": "i", "side": "bottom", "tone": "accent"}],
    "highlights": [{"targets": "nums.1", "tone": "accent"}, {"targets": "nums.0", "tone": "good"}],
    "links": [
        {"id": "lookup", "from": "need", "to": "seen.2.key", "label": "lookup", "tone": "accent"},
        {"id": "partner", "from": "seen.2.value", "to": "nums.0", "line": "dotted", "tone": "good"},
    ],
    "caption": "Each number asks the map for its complement before adding itself.",
})

code("sketches/lru_cache.py", """
class LRUCache:
    def __init__(self, capacity):
        self.capacity = capacity
        self.map = {}             # key -> node
        self.head = Node()        # most recent after head
        self.tail = Node()        # least recent before tail
        self.head.next, self.tail.prev = self.tail, self.head

    def get(self, key):
        node = self.map.get(key)
        if node is None:
            return -1
        self._move_to_front(node)
        return node.val
""", {
    "title": "LRU cache — hash map + doubly linked list",
    "gap": "lg",
    "items": [
        {"kind": "map", "id": "cache", "label": "map", "header": ["key", "node"], "dir": "row", "entries": [
            {"key": "a", "value": {"text": "•"}}, {"key": "b", "value": {"text": "•"}}, {"key": "c", "value": {"text": "•"}}]},
        {"kind": "list", "id": "list", "note": "recency list, most recent first", "doubly": True, "head": "head · most recent", "tail": "tail · least recent",
         "items": [
             {"id": "b", "fields": [{"name": "key", "value": "b"}, {"name": "val", "value": 20}]},
             {"id": "a", "fields": [{"name": "key", "value": "a"}, {"name": "val", "value": 10}]},
             {"id": "c", "fields": [{"name": "key", "value": "c"}, {"name": "val", "value": 30}], "tone": "warn"},
         ]},
    ],
    "links": [
        {"id": "a_node", "from": "cache.a.value", "to": "list.a", "line": "dashed"},
        {"id": "b_node", "from": "cache.b.value", "to": "list.b", "line": "dashed"},
        {"id": "c_node", "from": "cache.c.value", "to": "list.c", "line": "dashed", "tone": "warn"},
    ],
    "caption": "get(a) finds the node in O(1) and moves it to the front; the tail is evicted when full.",
})

code("sketches/binary_search.py", """
def binary_search(nums, target):
    lo, hi = 0, len(nums) - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        if nums[mid] == target:
            return mid
        if nums[mid] < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1
""", {
    "title": "Binary search — halving the candidates",
    "layout": "row", "gap": "lg",
    "items": [
        {"kind": "array", "id": "nums", "label": "nums (sorted)",
         "items": [1, 3, 4, 6, 8, 9, 11, 14, 17, {"value": 21, "tone": "muted"}, {"value": 25, "tone": "muted"}]},
        {"kind": "value", "id": "target", "label": "target", "value": 11},
    ],
    "pointers": [
        {"to": "nums.0", "label": "lo", "side": "bottom"},
        {"to": "nums.4", "label": "mid", "side": "bottom", "tone": "accent"},
        {"to": "nums.8", "label": "hi", "side": "bottom"},
    ],
    "highlights": [{"targets": "nums.4", "tone": "accent"}],
    "ranges": [
        {"from": "nums.0", "to": "nums.8", "label": "still possible", "side": "top", "tone": "info"},
        {"from": "nums.0", "to": "nums.4", "style": "shade", "tone": "muted"},
    ],
    "caption": "nums[mid] = 8 < 11, so everything up to mid is ruled out: lo = mid + 1.",
})

code("sketches/bfs.py", """
from collections import deque

def bfs(graph, start):
    visited = {start}
    queue = deque([start])
    order = []
    while queue:
        v = queue.popleft()
        order.append(v)
        for w in graph[v]:
            if w not in visited:
                visited.add(w)
                queue.append(w)
    return order
""", {
    "title": "Breadth-first search",
    "layout": "row", "gap": "lg", "align": "start",
    "items": [
        {"kind": "graph", "id": "g", "label": "graph",
         "nodes": [{"id": "A", "tone": "good"}, {"id": "B", "tone": "good"}, {"id": "C", "tone": "accent"}, "D", "E", "F"],
         "edges": [["A", "B"], ["A", "C"], ["B", "D"], ["C", "D"], ["C", "E"], ["D", "F"], ["E", "F"]]},
        {"kind": "group", "id": "state", "layout": "column", "align": "start", "gap": "md", "items": [
            {"kind": "queue", "id": "queue", "label": "queue", "items": ["C", "D"]},
            {"kind": "set", "id": "visited", "label": "visited", "items": ["A", "B", "C", "D"]},
            {"kind": "array", "id": "order", "label": "order", "items": ["A", "B"], "indices": False},
        ]},
    ],
    "links": [{"from": "queue.0", "to": "g.C", "line": "dotted", "label": "next", "tone": "accent"}],
    "caption": "Vertices leave the queue in order of distance from A.",
})

code("sketches/heap.py", """
import heapq

h = []
for x in [5, 9, 7, 12, 10, 8]:
    heapq.heappush(h, x)
smallest = h[0]          # the root
# children of h[i] are h[2*i + 1] and h[2*i + 2]
""", {
    "title": "A min-heap is an array read as a tree",
    "gap": "lg",
    "items": [
        {"kind": "heap", "id": "tree", "label": "as a tree", "items": [5, 9, 7, 12, 10, 8]},
        {"kind": "array", "id": "arr", "label": "as an array", "items": [5, 9, 7, 12, 10, 8]},
    ],
    "highlights": [{"targets": ["tree.1", "arr.1"], "tone": "accent"}, {"targets": ["tree.3", "tree.4", "arr.3", "arr.4"], "tone": "info"}],
    "links": [
        {"from": "tree.1", "to": "arr.1", "line": "dotted", "tone": "accent", "arrow": "none"},
        {"from": "arr.1", "to": ["arr.3", "arr.4"], "line": "dashed", "tone": "info", "label": "2i+1, 2i+2", "fromSide": "bottom", "toSide": "bottom"},
    ],
    "caption": "Node i's children sit at 2i+1 and 2i+2 — no pointers needed.",
})

# ── Component showcase ────────────────────────────────────────────────────────

code("showcase/linear.py", """
# Linear structures: arrays, strings, stacks, queues, deques, sets, maps, matrices.
""", {
    "title": "Linear structures",
    "layout": "grid", "columns": 2, "gap": "lg", "align": "start",
    "items": [
        {"kind": "array", "id": "arr", "label": "array", "items": [4, 8, 15, 16, 23, 42]},
        {"kind": "array", "id": "sym", "label": "symbolic array", "items": ["a₀", "a₁", "…", {"tex": "a_{n-1}"}], "indices": False},
        {"kind": "string", "id": "s", "label": "string", "text": "abcab"},
        {"kind": "array", "id": "empty", "label": "empty array", "items": []},
        {"kind": "stack", "id": "stack", "label": "stack", "items": ["(", "[", "{"]},
        {"kind": "queue", "id": "queue", "label": "queue", "items": [3, 1, 4]},
        {"kind": "deque", "id": "deque", "label": "deque", "items": [7, 2, 9]},
        {"kind": "set", "id": "set", "label": "set", "items": ["x", "y", "z"]},
        {"kind": "map", "id": "map", "label": "hash map", "entries": [{"key": "apple", "value": 3}, {"key": "pear", "value": 5}]},
        {"kind": "map", "id": "groups", "label": "map of arrays", "header": ["parity", "numbers"], "entries": [
            {"key": "even", "value": {"kind": "array", "items": [2, 4], "indices": False}},
            {"key": "odd", "value": {"kind": "array", "items": [1, 3, 5], "indices": False}}]},
        {"kind": "matrix", "id": "grid", "label": "matrix", "rows": [[1, 0, 1], [0, 1, 1], [1, 1, 0]]},
        {"kind": "array", "id": "buckets", "label": "array of linked lists", "dir": "column", "items": [
            {"kind": "list", "items": [12, 22], "null": True},
            {"kind": "list", "items": [], "null": True},
            {"kind": "list", "items": [7], "null": True}]},
    ],
    "ranges": [{"from": "grid.0.1", "to": "grid.1.2", "style": "box", "tone": "accent", "label": "block", "side": "right"}],
    "highlights": [{"targets": "s.3", "tone": "warn"}],
})

code("showcase/linked.py", """
# Linked and hierarchical structures: linked lists, trees, tries, heaps, graphs.
""", {
    "title": "Linked and hierarchical structures",
    "layout": "grid", "columns": 2, "gap": "lg", "align": "start",
    "items": [
        {"kind": "list", "id": "sll", "label": "singly linked list", "items": ["a", "b", "c"], "head": True},
        {"kind": "list", "id": "dll", "label": "doubly linked list", "doubly": True, "items": [1, 2, 3]},
        {"kind": "tree", "id": "bst", "label": "binary search tree", "binary": True,
         "root": {"value": 8, "left": {"value": 3, "left": 1, "right": {"value": 6, "left": 4, "right": 7}},
                  "right": {"value": 10, "right": {"value": 14, "left": 13}}}},
        {"kind": "tree", "id": "tree", "label": "tree", "root": {"value": "root", "children": [
            {"value": "a", "children": ["a1", "a2"]}, {"value": "b"}, {"value": "c", "children": ["c1", "c2", "c3"]}]}},
        {"kind": "trie", "id": "trie", "label": "trie", "words": ["car", "cat", "do", "dog"]},
        {"kind": "heap", "id": "heap", "label": "max-heap", "items": [42, 23, 16, 15, 8, 4]},
        {"kind": "graph", "id": "wg", "label": "weighted directed graph", "directed": True,
         "nodes": ["s", "a", "b", "t"], "edges": [["s", "a", 4], ["s", "b", 2], ["b", "a", 1], ["a", "t", 3], ["b", "t", 7]]},
        {"kind": "graph", "id": "ug", "label": "undirected graph (circle layout)", "layout": "circle",
         "nodes": ["1", "2", "3", "4", "5"], "edges": [["1", "2"], ["2", "3"], ["3", "4"], ["4", "5"], ["5", "1"], ["1", "3"]]},
    ],
    "highlights": [{"targets": ["bst.8", "bst.3", "bst.6"], "tone": "accent", "style": "outline"}],
})

code("showcase/primitives.py", """
# Free-form primitives: boxes, records, text and expressions, groups, and every connection style.
""", {
    "title": "Primitives and connections",
    "gap": "lg",
    "items": [
        {"kind": "group", "id": "shapes", "layout": "row", "gap": "md", "items": [
            {"kind": "box", "id": "b1", "title": "round"},
            {"kind": "box", "id": "b2", "title": "rect", "shape": "rect"},
            {"kind": "box", "id": "b3", "title": "pill", "shape": "pill"},
            {"kind": "box", "id": "b4", "title": "node", "shape": "circle"},
            {"kind": "box", "id": "rec", "title": "Node", "fields": [{"name": "key", "value": "k"}, {"name": "val", "value": 7}, {"name": "next", "value": "•"}]},
        ]},
        {"kind": "group", "id": "math", "layout": "row", "gap": "lg", "items": [
            {"kind": "text", "id": "t1", "text": "plain text, small", "size": "sm"},
            {"kind": "text", "id": "t2", "tex": "\\sum_{i=0}^{n-1} a_i"},
            {"kind": "value", "id": "v", "label": "total", "tex": "O(n \\log n)", "tone": "info"},
        ]},
        {"kind": "group", "id": "conn", "frame": True, "title": "connection styles", "layout": "grid", "gap": "md", "items": [
            {"kind": "box", "id": "p1", "title": "A", "at": [0, 0]}, {"kind": "box", "id": "q1", "title": "B", "at": [5, 0]},
            {"kind": "box", "id": "p2", "title": "A", "at": [0, 1]}, {"kind": "box", "id": "q2", "title": "B", "at": [5, 1]},
            {"kind": "box", "id": "p3", "title": "A", "at": [0, 2]}, {"kind": "box", "id": "q3", "title": "B", "at": [5, 2]},
            {"kind": "box", "id": "p4", "title": "A", "at": [0, 3]}, {"kind": "box", "id": "q4", "title": "B", "at": [5, 3]},
        ]},
    ],
    "links": [
        {"from": "p1", "to": "q1", "label": "solid, directed"},
        {"from": "p2", "to": "q2", "label": "dashed, both ways", "line": "dashed", "arrow": "both"},
        {"from": "p3", "to": "q3", "label": "dotted, undirected", "line": "dotted", "arrow": "none"},
        {"from": "p4", "to": "q4", "label": "toned", "tone": "good"},
        {"from": "rec.next", "to": "b4", "route": "curved", "line": "dashed"},
    ],
})

# The diagrams authored in other lessons, carried over as they are (that lesson's builder stays their source).
PATTERNS = ROOT / "scenes" / "draft" / "common-algorithm-patterns.json"
BORROWED = [{**f, "id": f"patterns-{f['id']}", "path": f"from-patterns/{f['path']}"}
            for f in json.loads(PATTERNS.read_text())["codeFiles"] if f.get("structure")]
BORROWED = [{k: v for k, v in f.items() if k in ("id", "path", "language", "source", "structure")} for f in BORROWED]
# Copies of their own, so named as this lesson's, not by the ids they have there.
for f in BORROWED:
    f["structure"].pop("id", None)
FILES += BORROWED


def scene(scene_id: str, title: str, intro: str, files: list[dict]) -> dict:
    """One step per diagram; each step names its file, so the Code panel opens it as the step is entered."""
    return {
        "id": scene_id, "title": title, "description": intro,
        "markdown": f"# {title}\n\n{intro}\n\nOpen **Code → Structure**: each step opens its file there.",
        "range": [[-4, 4], [-3, 3], [-2, 2]],
        "camera": {"position": [0, 0, 10], "target": [0, 0, 0]},
        "elements": [],
        # lineExpr 0 names the file without marking a line as running: these files are only read.
        "codeRef": {"file": files[0]["id"], "lineExpr": "0"},
        "steps": [{"id": f["id"], "title": f["structure"].get("title", f["path"]), "description": f["path"],
                   "codeRef": {"file": f["id"], "lineExpr": "0"}} for f in files],
    }


by_dir = lambda d: [f for f in FILES if f["path"].startswith(d)]
LESSON = stamped({
    "title": "Structure diagrams",
    "codeFiles": FILES,
    "scenes": [
        scene("sketches", "Algorithm sketches", "Algorithms drawn as cheat-sheet sketches: Kadane, Two Sum, LRU cache, "
              "binary search, BFS, and a heap read both as a tree and as an array.", by_dir("sketches/")),
        scene("components", "Component showcase", "Every kind of structure, the free-form primitives, and each "
              "connection style.", by_dir("showcase/")),
        scene("patterns", "From the patterns lesson", "The diagrams of the Common algorithm patterns lesson "
              "(prefix sum, hash map), as that lesson shows them.", BORROWED),
    ],
}, OUT.stem)

text = dumps_compact_leaves(LESSON) + "\n"
assert json.loads(text) == LESSON
OUT.write_text(text, encoding="utf-8")
print(f"wrote {OUT.relative_to(ROOT)}  ({len(FILES)} code files)")
