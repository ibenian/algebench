"""``POST /api/expert/scene_present``: the beats of a laser-pointer walk-through answering a question.

Returns ``{"result": {"steps": [{say, target, mark, frame}]}}`` (with invited participants, each step also names its
``speaker``: a participant's id, or empty for the presenter), or ``{"reason": ...}`` when the model failed or had
nothing to show. A ``target`` is one of the request's refs (else empty); a ``frame`` is a state of the run (else -1).
"""
from __future__ import annotations

import logging

from backend.experts.modules.scene_present.intent import present
from backend.experts.participants import addressed, brief, presenter_manner, floor_note, holds_floor, known, monologue, unheard, unheard_note, with_learners_words
from backend.experts.registry import register_handler

from .models import ScenePresentRequest

log = logging.getLogger(__name__)

LOG_TAG = "[scene_present]"
NOTHING = "I couldn't find anything on screen to walk you through for that. Try asking in the chat instead."


def render_inputs(req: ScenePresentRequest) -> dict:
    """The presenter's inputs, all ``str``."""
    frames = ""
    if req.frames:
        frames = "\n".join(f"{f.n}: {f.text.strip()}" + (f"  [{f.state.strip()}]" if f.state.strip() else "") for f in req.frames)
        frames += f"\non screen now: {req.frame}" if req.frame >= 0 else ""
    return {
        "question": _question(req),
        "lesson": req.lesson.strip(),
        "view": req.view.strip() or "(nothing described)",
        "frames": frames,
        "targets": "\n".join(f"{t.ref}: {t.about.strip()}" if t.about.strip() else t.ref for t in req.targets),
        "on_view": _on_view(req),
        "code_mode": _CODE_MODES[req.code_mode] if any(t.ref.startswith("code:") for t in req.targets) else _CODE_MODES["off"],
        "structure_mode": (_STRUCTURE_MODES[req.structure_mode] if any(t.ref.startswith("struct:") for t in req.targets)
                           else _STRUCTURE_MODES["off"]),
        # Only with someone invited: without it the presenter's prompt is the one it always was.
        **({"participants": brief(req.participants)} if known(req.participants) else {}),
    }


def _question(req: ScenePresentRequest) -> str:
    """The question, with the learner's own words, and who they speak to, when participants are in the session."""
    q = req.question.strip()
    if manner := "\n".join(filter(None, [presenter_manner(req.presenter_style), req.team_note()])):
        q = f"{q}\n\n{manner}"
    if not known(req.participants):
        return q
    q = with_learners_words(q, req.asked)
    to = addressed(f"{req.question}\n{req.asked}", req.participants)
    return f"{q}\n\n{floor_note(to)}" if to else q


_CODE_MODES = {
    "off": "off: the code is not part of this walk-through; point at the view only",
    "with": "with: walk through the view and the code together, tying each line to what it does on the view",
    "only": "only: walk through the code alone, line by line",
}


_STRUCTURE_MODES = {
    "off": "off: the structure diagram is not part of this walk-through",
    "with": "with: point at the structure diagram as well, where it shows best what the view or the code does to the data",
    "only": "only: walk through the structure diagram itself; the view is hidden, so point at nothing on it",
}


def _on_view(req: ScenePresentRequest) -> str:
    """What earlier walk-throughs left on the view, one per line: notes, board lines, drawn shapes by id."""
    v = req.on_view
    # An arrow comes with the notes, named by what it joins ("arrow: a -> b").
    lines = [t if t.startswith("arrow: ") else f"note: {t}" for t in v.notes] + [f"board: {t}" for t in v.board]
    for d in v.drawn:
        joins = f" ({' -> '.join(d.joins)})" if d.joins else ""
        lines.append(f"draw:{d.id}: {d.type}{f' {d.label!r}' if d.label else ''}{joins}")
    return "\n".join(lines) or "(nothing: the view is clean)"


@register_handler("scene_present", request_model=ScenePresentRequest, speaks=True)
def scene_present(req: ScenePresentRequest) -> dict:
    inputs, speakers = render_inputs(req), {p.id for p in known(req.participants)}
    out = present({t.ref for t in req.targets}, len(req.frames), left=req.on_view, speakers=speakers, **inputs)
    if out.error:
        return {"reason": out.error}
    # Spoken to, then not given the floor: asked once more, told again; kept if they now hold it.
    to = addressed(f"{req.question}\n{req.asked}", req.participants) if speakers else []
    if to and out.steps and not holds_floor(out.steps, to):
        log.info("%s %s spoken to but not given the floor; asking again", LOG_TAG, [p.id for p in to])
        again = present({t.ref for t in req.targets}, len(req.frames), left=req.on_view, speakers=speakers,
                        **{**inputs, "question": f"{inputs['question']}\n\n(Your last answer gave the explanation to the presenter. Give it to the participant spoken to: its steps carry its id as `speaker`.)"})
        if not again.error and again.steps and holds_floor(again.steps, to):
            out = again
    # Invited, then all left out (a monologue): asked once more, told who; kept if it gives more of them a line.
    missing = monologue(out.steps, req.participants) if speakers and out.steps and not to else []
    if missing:
        log.info("%s no line for %s; asking again", LOG_TAG, [p.id for p in missing])
        again = present({t.ref for t in req.targets}, len(req.frames), left=req.on_view, speakers=speakers,
                        **{**inputs, "question": f"{inputs['question']}\n\n{unheard_note(missing)}"})
        if not again.error and again.steps and len(unheard(again.steps, req.participants)) < len(missing):
            out = again
    if not out.steps:
        return {"reason": NOTHING}
    log.info("%s %d beat(s), %d pointing, %d moving, %d drawing, %d by participants", LOG_TAG, len(out.steps),
             sum(bool(s.target) for s in out.steps), sum(s.frame >= 0 for s in out.steps), sum(bool(s.draw) for s in out.steps),
             sum(bool(getattr(s, "speaker", "")) for s in out.steps))
    return {"result": out.model_dump(exclude={"error"})}
