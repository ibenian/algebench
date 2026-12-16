"""Learning-context handler: what to look up in the Knowledge Graph, and which concepts that finds.

Self-registers ``learning_context`` on import (see ``handlers/__init__.py``).
"""
from __future__ import annotations

from . import handler  # noqa: F401  (import for the @register_handler side effect)
