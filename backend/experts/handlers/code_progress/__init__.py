"""Code-progress handler: which concepts a finished part of the code is evidence of, and how much.

Self-registers ``code_progress`` on import (``discover_handlers()`` imports the package).
"""
from __future__ import annotations

from . import handler  # noqa: F401  (import for the @register_handler side effect)
