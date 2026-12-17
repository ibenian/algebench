"""The ids of a lesson's illustrations, on the server: the twin of src/visual-identity.ts (docs/visual-identity.md).

An illustration's ``id`` is in its own JSON. One without an id (a lesson written by hand or by a model) gets one worked
out from its address in the lesson, the same here as in the browser. The lesson builders and
``scripts/stamp_visual_ids.py`` write ids into lessons with :func:`stamp_lesson`; the server's lesson index keeps
:func:`lesson_ids`, so a reference to an illustration of a lesson that is not open can be found. Standard library only.
"""

from __future__ import annotations

import json
import re
from typing import Any, Iterator
from urllib.parse import quote

VISUAL_ID = re.compile(r"(?:illustration|animation)-[0-9a-f]{32}")


def is_visual_id(value: Any) -> bool:
    return isinstance(value, str) and VISUAL_ID.fullmatch(value) is not None


def hash128(text: str) -> str:
    """cyrb128 over the UTF-16 units, as JavaScript counts them: 32 hex digits."""
    m = 0xFFFFFFFF
    h1, h2, h3, h4 = 1779033703, 3144134277, 1013904242, 2773480762
    raw = text.encode("utf-16-le", "surrogatepass")
    for i in range(0, len(raw), 2):
        k = raw[i] | raw[i + 1] << 8
        h1 = h2 ^ ((h1 ^ k) * 597399067 & m)
        h2 = h3 ^ ((h2 ^ k) * 2869860233 & m)
        h3 = h4 ^ ((h3 ^ k) * 951274213 & m)
        h4 = h1 ^ ((h4 ^ k) * 2716044179 & m)
    h1 = (h3 ^ h1 >> 18) * 597399067 & m
    h2 = (h4 ^ h2 >> 22) * 2869860233 & m
    h3 = (h1 ^ h3 >> 17) * 951274213 & m
    h4 = (h2 ^ h4 >> 19) * 2716044179 & m
    h1 ^= h2 ^ h3 ^ h4
    return "".join(f"{h:08x}" for h in (h1, h2 ^ h1, h3 ^ h1, h4 ^ h1))


def _segments(entries: Any) -> Iterator[tuple[str, dict]]:
    """Each entry's own path segment: its id when it is the first with it, else its position."""
    used: set[str] = set()
    for i, entry in enumerate(entries if isinstance(entries, list) else []):
        if not isinstance(entry, dict):
            continue
        own = entry.get("id")
        if isinstance(own, str) and own and own not in used:
            used.add(own)
            yield quote(own, safe="!'()*-._~"), entry  # as encodeURIComponent
        else:
            yield str(i), entry


def lesson_visuals(lesson: Any) -> Iterator[tuple[str, dict]]:
    """Every illustration in a lesson, with its address."""
    spec = lesson if isinstance(lesson, dict) else {}

    def own(at: str, of: dict, names: tuple[str, ...]) -> Iterator[tuple[str, dict]]:
        for name in names:
            if isinstance(of.get(name), dict):
                yield f"{at}/{name}", of[name]
        more = of.get("illustrations")
        for i, d in enumerate(more if isinstance(more, list) else []):
            if isinstance(d, dict):
                yield f"{at}/illustrations/{i}", d

    for sc, scene in _segments(spec.get("scenes")):
        for st, step in _segments(scene.get("steps")):
            yield from own(f"scenes/{sc}/steps/{st}", step, ("structure",))
    for f, file in _segments(spec.get("codeFiles")):
        yield from own(f"codeFiles/{f}", file, ("structure", "recipe"))


def lesson_key(lesson_id: str) -> str:
    """What a lesson's ids are worked out from: its file's name, the same as a draft and published."""
    return lesson_id.removeprefix("draft/")


def _ids(lesson: Any, lesson_id: str) -> list[tuple[str, dict, str]]:
    """Each illustration's address, content and id: its own unless an earlier one has it, else one from its address,
    never one another illustration holds already (one that was moved keeps its own)."""
    slots = list(lesson_visuals(lesson))
    used: set[str] = set()
    kept: dict[str, str] = {}
    for address, content in slots:
        own = content.get("id")
        if is_visual_id(own) and own not in used:
            used.add(own)
            kept[address] = own
    for address, _ in slots:
        if address in kept:
            continue
        base = f"lesson/{lesson_key(lesson_id)}/{address}"
        own, n = f"illustration-{hash128(base)}", 2
        while own in used:
            own, n = f"illustration-{hash128(f'{base}~{n}')}", n + 1
        used.add(own)
        kept[address] = own
    return [(address, content, kept[address]) for address, content in slots]


def lesson_ids(lesson: Any, lesson_id: str) -> dict[str, str]:
    """id -> address, for every illustration in the lesson. Changes nothing."""
    return {own: address for address, _, own in _ids(lesson, lesson_id)}


def stamp_lesson(lesson: Any, lesson_id: str) -> int:
    """Write an id, as the first key, into each illustration without one of its own. In place, so ``lesson`` must be
    parsed JSON, sharing no objects (:func:`stamped` takes any). How many were named."""
    named = 0
    for _, content, own in _ids(lesson, lesson_id):
        if content.get("id") != own:
            rest = {k: v for k, v in content.items() if k != "id"}
            content.clear()
            content.update({"id": own, **rest})
            named += 1
    return named


def stamped(lesson: Any, lesson_id: str) -> Any:
    """``lesson`` as it is saved: a copy with every illustration named (what a lesson builder writes)."""
    copy = json.loads(json.dumps(lesson))
    stamp_lesson(copy, lesson_id)
    return copy
