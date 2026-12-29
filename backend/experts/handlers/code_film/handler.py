"""``POST /api/expert/code_film``: the coach goes over the recording of a learner's Type along session.

``mode: "review"`` returns ``{"result": {headline, summary, strengths, struggles, practice, comments}}``, each point
on a numbered moment of the timeline it was sent. ``mode: "reply"`` returns ``{"result": {reply}}``: what the coach says
to the learner's answer to one of its questions. ``{"reason": ...}`` when the model failed or there is nothing to go over.
"""
from __future__ import annotations

import logging

from backend.experts.alternatives import follow
from backend.experts.handlers.code_practice.handler import _numbered
from backend.experts.modules.code_film.intent import reply_to, review_film
from backend.experts.participants import presenter_manner
from backend.experts.registry import register_handler

from .models import CodeFilmRequest

log = logging.getLogger(__name__)

LOG_TAG = "[code_film]"
NO_REVIEW = "I couldn't find anything to say about this film. Try again."
NO_ANSWER = "Say what you were thinking first, then send it."


def _base(req: CodeFilmRequest) -> dict:
    return {"language": req.language or "unknown", "expected": _numbered(req.expected, req.first_line), "timeline": req.timeline,
            "manner": "\n".join(filter(None, [presenter_manner(req.presenter_style), req.team_note()]))}


def review_inputs(req: CodeFilmRequest) -> dict:
    return {**_base(req), "title": req.title.strip() or "a piece of code", "stats": req.stats,
            "typed": _numbered(req.typed) if req.typed.strip() else "(empty)"}


def reply_inputs(req: CodeFilmRequest) -> dict:
    return {**_base(req), "editor": _numbered(req.typed) if req.typed.strip() else "(empty)",
            "question": req.question.strip(), "answer": req.answer.strip()}


@register_handler("code_film", request_model=CodeFilmRequest, speaks=True)
def code_film(req: CodeFilmRequest) -> dict:
    req, solutions = follow(req, _numbered)   # Allow alternatives: from here `expected` is the solution that is theirs
    if req.mode == "reply":
        if not req.answer.strip():
            return {"reason": NO_ANSWER}
        reply, error = reply_to(**reply_inputs(req), **solutions)
        return {"reason": error} if error else {"result": {"reply": reply}}
    out = review_film(moments=req.moments, **review_inputs(req), **solutions)
    if out.error:
        return {"reason": out.error}
    if not (out.summary or out.comments):
        return {"reason": NO_REVIEW}
    log.info("%s reviewed %d moments: %d struggles, %d comments", LOG_TAG, req.moments, len(out.struggles), len(out.comments))
    return {"result": out.model_dump(exclude={"error"})}
