"""Names in structured pseudocode (docs/pseudocode-language.md), for the Code panel's hover values and links.

Pseudocode has no grammar, so nothing is parsed. A name is a word the text itself treats as one:

* a parameter in a procedure heading: ``Procedure Allow-Request(user, now):`` or ``ALLOW-REQUEST(user, now)``;
* the target of an assignment: ``window ← …``, ``window := …``, ``Set window to …``, ``… into count``;
* a bare word compared with an operator: ``count ≥ limit``;
* a bare word in the arithmetic of an assignment, or bounding it: ``wait ← level / rate``, ``… , but at most capacity``.

A word in backticks is a name too, for text that has them; the convention itself does not need them.

What a function returns is not a name: in ``Return allowed`` the word is an outcome, a value, as ``True`` is.

A technology annotation's command text (``[SQL] SELECT … WHERE id = 7``) names nothing new, though a name used in it is
still a reference. Every other whole-word occurrence of such a name is a reference to it, except inside a comment or a double-quoted
string. The result has the shape the Python analyzer returns, so the panel treats both alike.
"""

from __future__ import annotations

import re

MAX_SOURCE_CHARS = 200_000

_WORD = r"[A-Za-z_]\w*"
# The CLRS form is capitals only: `Allow-Request(user)` inside a body is a call, not a heading.
_HEADING = re.compile(r"^\s*(?:(?i:procedure|function|algorithm)\s+(?P<name>[A-Za-z_][\w-]*)|(?P<clrs>[A-Z][A-Z0-9]*(?:[-_][A-Z0-9]+)*))\s*\((?P<params>[^)]*)\)")
_ASSIGN = re.compile(rf"^\s*({_WORD})\s*(?:←|:=)")
_SET = re.compile(rf"^\s*[Ss]et\s+({_WORD})\s+to\b")
_INTO = re.compile(rf"\binto\s+({_WORD})\s*$")
_COMPARE = re.compile(rf"(?:\b({_WORD})\s*)?(?:≥|≤|≠|==|!=|<=|>=|(?<=\s)[<>=](?=\s))(?:\s*({_WORD})\b)?")
#: In the value of an assignment: a word beside an arithmetic sign, or after "at most" / "at least".
_VALUE = re.compile(r"(?:←|:=)(.*)$")
_ARITHMETIC = re.compile(rf"(?:\b({_WORD})\s+)?(?<=\s)[-+×*/÷](?=\s)(?:\s+({_WORD})\b)?")
_BOUND = re.compile(rf"\bat (?:most|least)\s+({_WORD})\b")
_TICKED = re.compile(rf"`({_WORD})`")
#: A technology annotation ([REDIS], [SQL]): what follows it on the line is that system's own command text.
_TECH = re.compile(r"\[[A-Z][A-Z0-9]*\]")
#: Words a comparison may sit next to that are English, not names.
_NOT_NAMES = {"the", "a", "an", "is", "it", "its", "to", "of", "and", "or", "not", "if", "then", "than", "at", "in", "on", "has", "have"}


def _code_spans(line: str) -> list[tuple[int, int]]:
    """The parts of ``line`` that are not a comment or a double-quoted string."""
    spans, start, i = [], 0, 0
    while i < len(line):
        ch = line[i]
        if ch == '"':
            end = line.find('"', i + 1)
            if end < 0:
                break
            spans.append((start, i))
            start = i = end + 1
            continue
        if (line.startswith("//", i) and (i == 0 or line[i - 1] not in ":/")) or (
                ch == "#" and (i == 0 or line[i - 1] in " \t") and (i + 1 == len(line) or line[i + 1] in " \t")):
            spans.append((start, i))
            return spans
        i += 1
    spans.append((start, len(line)))
    return spans


def analyze_pseudocode(source: str) -> dict:
    """``{"variables", "references", "functions", "calls", "uses", "error"}`` for pseudocode ``source``."""
    empty = {"variables": [], "references": [], "functions": [], "calls": [], "uses": []}
    if len(source) > MAX_SOURCE_CHARS:
        return {**empty, "error": "source too large to analyze"}
    lines = source.split("\n")
    variables: set[str] = set()
    stores: set[tuple[int, int]] = set()   # (line, col) of the occurrences that give a name its value
    functions: list[dict] = []
    for n, line in enumerate(lines):
        visible = "".join(ch if any(a <= k < b for a, b in _code_spans(line)) else " " for k, ch in enumerate(line))
        heading = _HEADING.match(visible)
        if heading:
            for m in re.finditer(_WORD, heading.group("params")):
                variables.add(m.group())
                stores.add((n, heading.start("params") + m.start()))
            # The function itself, by its name's span on the heading: what the panel hangs its description on.
            which = "name" if heading.group("name") else "clrs"
            functions.append({"name": heading.group(which), "line": n + 1, "col": heading.start(which), "endCol": heading.end(which)})
        for pattern in (_ASSIGN, _SET, _INTO):
            m = pattern.search(visible)
            if m:
                variables.add(m.group(1))
                stores.add((n, m.start(1)))
        # A comparison inside a command ([SQL] … WHERE id = 7) is the command's, not a name of the pseudocode.
        tech = _TECH.search(visible)
        own = visible[:tech.start()] if tech else visible
        for m in _COMPARE.finditer(own):
            variables.update(w for w in m.groups() if w and w.lower() not in _NOT_NAMES)
        value = _VALUE.search(own)
        if value:
            for m in [*_ARITHMETIC.finditer(value.group(1)), *_BOUND.finditer(value.group(1))]:
                variables.update(w for w in m.groups() if w and w.lower() not in _NOT_NAMES)
        variables.update(m.group(1) for m in _TICKED.finditer(visible))
    references = []
    if variables:
        names = re.compile(r"(?<![\w-])(" + "|".join(sorted(map(re.escape, variables), key=len, reverse=True)) + r")(?![\w-])")
        for n, line in enumerate(lines):
            for a, b in _code_spans(line):
                for m in names.finditer(line, a, b):
                    references.append({"key": m.group(1), "root": m.group(1), "kind": "name", "store": (n, m.start()) in stores,
                                       "line": n + 1, "col": m.start(), "endLine": n + 1, "endCol": m.end()})
    # A function named again with arguments, outside its own heading, is a call to it.
    calls = []
    for f in functions:
        call = re.compile(r"(?<![\w-])" + re.escape(f["name"]) + r"(?=\s*\()")
        for n, line in enumerate(lines):
            for a, b in _code_spans(line):
                calls += [{"name": f["name"], "line": n + 1, "col": m.start(), "endCol": m.end(), "defLine": f["line"]}
                          for m in call.finditer(line, a, b) if n + 1 != f["line"]]
    return {**empty, "variables": sorted(variables), "references": references, "functions": functions, "calls": calls, "error": None}
