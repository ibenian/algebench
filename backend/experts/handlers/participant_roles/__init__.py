"""Participant-roles handler: the roles a learner can invite into a presentation, with their defaults.

Self-registers ``participant_roles`` on import (``discover_handlers()`` imports the package).
"""
from __future__ import annotations

from . import handler  # noqa: F401  (import for the @register_handler side effect)
from . import greeting  # noqa: F401  (the participant_greeting handler)
