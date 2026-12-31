"""``POST /api/expert/code_compare``: the logical diff of Type along's code against the original.

Returns ``{"result": {summary, same_behaviour, matches: [{original_from, original_to, yours_from, yours_to, verdict, comment}],
steps: [{say, point, draw, draw_original}], debrief: [...], closing}}``, or ``{"reason": ...}`` when the comparer failed. Matches may cross; each
line of both sides is in exactly one. With ``alternatives``, the result's ``reference`` says which solution the
"original" side is: an alternative's id, "expected", or empty while theirs fits several (``expected`` is then compared). With ``question``, it answers about the comparison on screen: only ``steps`` and
``closing``, the answer.
"""
from __future__ import annotations

from backend.experts.alternatives import alternatives_input, chosen
from backend.experts.handlers.code_practice.handler import PROOF_NOTE, PSEUDOCODE_NOTE, _numbered, is_proof, is_pseudocode
from backend.experts.modules.code_compare.intent import answer_question, compare_code
from backend.experts.modules.code_compare.signature import Pointing
from backend.experts.registry import register_handler

from .models import CodeCompareRequest


#: The coach's rule for pseudocode (PSEUDOCODE_NOTE), so that Compare and the review judge the same text alike, in
#: this comparison's own terms.
PSEUDOCODE_EXERCISE = PSEUDOCODE_NOTE.replace("`expected`", "`original`") + (
    "\nIn `matches`: a part of theirs that says the same behaviour in other words is \"equivalent\", however far the "
    "wording is from the original, never \"incorrect\", \"extra\" or \"alternate\" for it. Wording, layout and leaving out the "
    "original's // comments earn no step and no debrief point. \"missing\" and \"incorrect\" are for behaviour alone, and "
    "`same_behaviour` is true when every behaviour is said. `hint_level` still limits what you may say about a gap.")

#: The same for a proof text, by the coach's rule for proofs.
PROOF_EXERCISE = PROOF_NOTE.replace("`expected`", "`original`") + (
    "\nIn `matches`: a part of theirs that makes the same point in other words, or justifies it in another valid way, is \"equivalent\", never "
    "\"incorrect\", \"extra\" or \"alternate\" for it. Wording, layout and leaving out remarks earn no step and no debrief point. \"missing\" and "
    "\"incorrect\" are for the argument alone, and `same_behaviour` is true when theirs proves the claim. `hint_level` still limits what you may say about a gap.")


def exercise(language: str) -> str:
    return "" if not is_pseudocode(language) else PROOF_EXERCISE if is_proof(language) else PSEUDOCODE_EXERCISE


def render_inputs(req: CodeCompareRequest) -> dict:
    return {"language": req.language or "unknown", "exercise": exercise(req.language), "original": _numbered(req.expected), "typed": _numbered(req.typed), "recent_turns": req.recent_turns.strip(),
            "hint_level": req.hint_level}


def drop_comment_gaps(out, original_text: str, typed_text: str) -> None:
    """In pseudocode a // comment explains, it isn't a step: a part of only comments with nothing on the other side is no
    gap, whatever the model said. It is left unjudged, as a blank line is."""
    original, typed = original_text.split("\n"), typed_text.split("\n")
    for m in out.matches:
        if m.verdict not in ("missing", "extra"):
            continue
        lines = original[m.original_from - 1:m.original_to] if m.verdict == "missing" else typed[m.yours_from - 1:m.yours_to]
        if all(not line.strip() or line.lstrip().startswith("//") for line in lines):
            m.verdict, m.comment = "exact", ""


def within_hint_level(out, req: CodeCompareRequest) -> None:
    """"question" and "vague" are words alone, whatever the model sent: nothing points or marks
    where the trouble is, a part's verdict says all its row may (the split is drawn from it), and each level says only
    as much as it is for: one question, or an example or two to try."""
    if req.hint_level in ("direct", "point"):
        return
    out.steps = out.steps[:1 if req.hint_level == "question" else 2]
    for step in out.steps:
        step.point, step.draw, step.draw_original = Pointing(), [], []
    for match in out.matches:
        if match.verdict in ("incorrect", "missing"):
            match.comment = ""


@register_handler("code_compare", request_model=CodeCompareRequest, speaks=True)
def code_compare(req: CodeCompareRequest) -> dict:
    if req.question.strip():
        out = answer_question(canvas=req.canvas, **{**render_inputs(req), "comparison": req.comparison.strip(), "about": req.about.strip(), "question": req.question.strip()})
        if out.error:
            return {"reason": out.error}
        within_hint_level(out, req)
        return {"result": out.model_dump(exclude={"error", "reference"})}
    def original(reference: str) -> str:
        other = chosen(reference, req.alternatives)[1]
        return other.code if other else req.expected
    others = {"pick": original, "alternatives": alternatives_input(req.alternatives, _numbered, req.solution)} if req.alternatives else {}
    out = compare_code(req.expected, req.typed, canvas=req.canvas, **others, **render_inputs(req))
    if out.error:
        return {"reason": out.error}
    if is_pseudocode(req.language):
        drop_comment_gaps(out, original(out.reference), req.typed)
    within_hint_level(out, req)
    out.reference = chosen(out.reference, req.alternatives)[0]
    return {"result": out.model_dump(exclude={"error"} if req.alternatives else {"error", "reference"})}
