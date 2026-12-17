"""Write an ``id`` into every illustration of a lesson that has none (docs/visual-identity.md).

An id already there stays, so run it after adding an illustration to a hand-written lesson; the lesson builders do it
themselves. Lessons are in the repo's compact-leaves format; database-systems-lab.json is written by its own builder.

Usage: ./run.sh scripts/stamp_visual_ids.py [--check] [lesson.json ...]     (default: every lesson under scenes/)
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT), str(ROOT / "scripts")]
from _json_format import dumps_compact_leaves  # noqa: E402
from backend.visual_identity import stamp_lesson  # noqa: E402

SCENES = ROOT / "scenes"


def lesson_id(path: Path) -> str:
    try:
        return path.resolve().relative_to(SCENES).with_suffix("").as_posix()
    except ValueError:
        return path.stem


def main(argv: list[str]) -> int:
    check = "--check" in argv
    paths = [Path(a) for a in argv if not a.startswith("--")] or sorted(SCENES.rglob("*.json"))
    missing = 0
    for path in paths:
        text = path.read_text(encoding="utf-8")
        lesson = json.loads(text)
        before = dumps_compact_leaves(lesson) + "\n"
        named = stamp_lesson(lesson, lesson_id(path))
        if not named:
            continue
        missing += named
        print(f"{path}: {named} illustration{'s' if named > 1 else ''} without an id" + ("" if check else ", named"))
        if check:
            continue
        # Only a file already in the shared format is written, so naming never reformats a lesson.
        if before != text:
            print(f"{path}: not in the compact-leaves format; run its builder instead", file=sys.stderr)
            return 1
        path.write_text(dumps_compact_leaves(lesson) + "\n", encoding="utf-8")
    return 1 if check and missing else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
