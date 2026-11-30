"""Notebook handlers: the next question, an answer's evaluation, an explanation (docs/notebook.md).

Self-registers ``notebook_question``, ``notebook_evaluate`` and ``notebook_explain`` on import: ``discover_handlers()``
imports the package, so without this line the decorators never run and the endpoints 404.
"""
from __future__ import annotations

from . import handler  # noqa: F401  (import for the @register_handler side effect)
