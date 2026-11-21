"""Code it: an authored derivation's change, cut into the moves a person makes at a keyboard.

A derivation gives the code after each of its steps. The difference between two of those states is often most of the
function; typed in one go, the learner sees code replaced, not derived. Here each difference is cut into MOVES: one
line rewritten, or a run of lines added or removed, top to bottom. The assistant talks about each move; the code of
each is worked out here, so a step can never change more than its own place.
"""
from __future__ import annotations

import difflib
import re
from dataclasses import dataclass

#: Two lines are the same line, changed, when they are at least this alike; below it one is removed and one added.
_SAME_LINE = 0.45


@dataclass(frozen=True)
class Move:
    """One place changed: ``before`` becomes ``after`` (either may be empty), leaving the editor as ``code``."""

    stage: int      # the derivation step (from 0) whose state this move works toward
    before: str
    after: str
    code: str


def _bare(line: str) -> str:
    """A line without its trailing comment or the space around it."""
    return re.sub(r"\s+#.*$", "", line).strip()


def _pair_up(old: list[str], new: list[str]) -> list[tuple[str | None, str | None]]:
    """``old`` and ``new`` in order, each line with the line it became (or alone: removed, added). The pairing that
    keeps the most likeness, by the alignment a diff makes of lines."""
    n, m = len(old), len(new)
    like = [[difflib.SequenceMatcher(None, a.strip(), b.strip()).ratio() for b in new] for a in old]
    best = [[0.0] * (m + 1) for _ in range(n + 1)]
    for i in range(n - 1, -1, -1):
        for j in range(m - 1, -1, -1):
            pair = like[i][j] + best[i + 1][j + 1] if like[i][j] >= _SAME_LINE else -1.0
            best[i][j] = max(pair, best[i + 1][j], best[i][j + 1])
    out: list[tuple[str | None, str | None]] = []
    i = j = 0
    while i < n and j < m:
        if like[i][j] >= _SAME_LINE and best[i][j] == like[i][j] + best[i + 1][j + 1]:
            out.append((old[i], new[j]))
            i, j = i + 1, j + 1
        elif best[i][j] == best[i][j + 1]:
            out.append((None, new[j]))   # an added line goes in before the old one it precedes is touched
            j += 1
        else:
            out.append((old[i], None))
            i += 1
    out += [(a, None) for a in old[i:]] + [(None, b) for b in new[j:]]
    return out


def _moves_between(a: str, b: str, stage: int) -> list[Move]:
    old, new = a.split("\n"), b.split("\n")
    items: list[tuple[str | None, str | None]] = []
    for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, old, new, autojunk=False).get_opcodes():
        items += [(line, line) for line in old[i1:i2]] if tag == "equal" else _pair_up(old[i1:i2], new[j1:j2])
    # Group what is one move: a run of added lines, a run of removed lines, one rewritten line; a line whose
    # comment alone changed goes with the move before it when they touch.
    groups: list[list[int]] = []
    kind_before = ""
    for k, (x, y) in enumerate(items):
        if x == y:
            kind_before = ""
            continue
        kind = "add" if x is None else "remove" if y is None else "note" if _bare(x) == _bare(y) else "rewrite"
        if groups and kind_before and (kind == "note" or (kind == kind_before and kind in ("add", "remove"))):
            groups[-1].append(k)
        else:
            groups.append([k])
        kind_before = kind if kind != "note" else kind_before
    moves = []
    for g in groups:
        done = g[-1] + 1
        code = [y for _, y in items[:done] if y is not None] + [x for x, _ in items[done:] if x is not None]
        moves.append(Move(stage, "\n".join(items[k][0] for k in g if items[k][0] is not None),
                          "\n".join(items[k][1] for k in g if items[k][1] is not None), "\n".join(code)))
    return moves


def derivation_moves(source: str, states: list[str]) -> list[Move]:
    """The moves from ``source`` through each of ``states`` in turn (the last is the target)."""
    moves: list[Move] = []
    at = source.rstrip()
    for stage, state in enumerate(states):
        state = state.rstrip()
        moves += _moves_between(at, state, stage)
        at = state
    return moves


def describe(moves: list[Move]) -> str:
    """The moves as the assistant is told them: numbered, each with what it replaces and what with."""
    def quoted(text: str) -> str:
        return "\n".join("      " + line for line in text.split("\n"))
    out = []
    for k, m in enumerate(moves, 1):
        if not m.before:
            out.append(f"Move {k} (derivation step {m.stage + 1}): ADD\n{quoted(m.after)}")
        elif not m.after:
            out.append(f"Move {k} (derivation step {m.stage + 1}): REMOVE\n{quoted(m.before)}")
        else:
            out.append(f"Move {k} (derivation step {m.stage + 1}): CHANGE\n{quoted(m.before)}\n   INTO\n{quoted(m.after)}")
    return "\n".join(out)
