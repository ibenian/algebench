"""Animation-suggestions handler: the animations worth making of a piece of code (the Animation tab's ⋯ menu).

Self-registers ``animation_suggestions`` on import: ``discover_handlers()`` imports the package, so without this line
the decorator never runs and the endpoint 404s.
"""
from __future__ import annotations

from . import handler  # noqa: F401  (import for the @register_handler side effect)
