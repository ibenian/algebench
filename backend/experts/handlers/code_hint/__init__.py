"""Code-hint handler: three hints, each saying more, for the line the learner is stuck on.

Self-registers ``code_hint`` on import (``discover_handlers()`` imports the package).
"""
from __future__ import annotations

from . import handler  # noqa: F401  (import for the @register_handler side effect)
