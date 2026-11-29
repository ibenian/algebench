"""Structure-animation handler: plans an Animation Presentation (src/structure/animation.ts plays it).

Self-registers ``structure_animation`` on import: ``discover_handlers()`` imports the package, so without this line
the decorator never runs and the endpoint 404s.
"""
from __future__ import annotations

from . import handler  # noqa: F401  (import for the @register_handler side effect)
