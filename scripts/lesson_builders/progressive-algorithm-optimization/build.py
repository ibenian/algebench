"""Regenerate scenes/draft/progressive-algorithm-optimization.json from its TypeScript generator.

The recorded runs live in algorithms.ts beside this file; the generator prints the
lesson JSON and this wrapper writes it in the repo's compact-leaves format.

Usage: ./run.sh scripts/lesson_builders/progressive-algorithm-optimization/build.py
"""

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path[:0] = [str(ROOT), str(ROOT / "scripts")]
from _json_format import dumps_compact_leaves  # noqa: E402  (the shared formatter lives in scripts/)
from backend.visual_identity import stamped  # noqa: E402

OUT = ROOT / "scenes" / "draft" / "progressive-algorithm-optimization.json"


def main():
    raw = subprocess.run(
        ["node", "--experimental-strip-types", "--no-warnings", "--import", "./scripts/register-test-resolver.mjs",
         "scripts/lesson_builders/progressive-algorithm-optimization/build.ts"],
        cwd=ROOT, check=True, capture_output=True, text=True,
    ).stdout
    lesson = stamped(json.loads(raw), OUT.stem)
    text = dumps_compact_leaves(lesson) + "\n"
    assert json.loads(text) == lesson
    OUT.write_text(text, encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)}: {len(lesson['scenes'])} scenes")


if __name__ == "__main__":
    main()
