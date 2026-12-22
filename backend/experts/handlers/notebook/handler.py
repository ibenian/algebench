"""``POST /api/expert/notebook_question | notebook_evaluate | notebook_explain``: the Notebook's operations, one request
each (docs/notebook.md §6).

Each runs every program its operation needs: the notebook program, then, when that asked for motion (``animate``), the
structure-animation program on the same context. It returns the whole result:

- ``notebook_question`` -> ``{"result": {question: {kind, prompt, options: [{id, text}], correct, reasoning, answer,
  criteria, concepts, difficulty}, shapes: [{owner, id, kind, ...}]}}``
- ``notebook_evaluate`` -> ``{"result": {verdict, score, concepts: [{id, score}], feedback, shapes, animation?}}``
- ``notebook_explain`` -> ``{"result": {title, markdown, concepts, shapes, animation?}}``

or ``{"reason": ...}``. Shapes are the structure-animation vocabulary; the client validates them and draws them
(src/notebook/model.ts ``visualFromShapes``). Nothing here is executed.
"""
from __future__ import annotations

import json
import logging
import random
import re

from backend.experts.modules.notebook import intent
from backend.experts.modules.notebook.signature import INTERVIEW_SKILLS, VisualShape
from backend.experts.modules.structure_animation.intent import animate as run_animation
from backend.experts.registry import register_handler

from .models import MAX_STRUCTURE_CHARS, NotebookEvaluateRequest, NotebookExplainRequest, NotebookQuestionRequest

log = logging.getLogger(__name__)

LOG_TAG = "[notebook]"
MAX_SHAPES = 12
MAX_OPTIONS = 6
NO_QUESTION = "I couldn't write a question this time."
#: A code question's snippet: at most this many lines; a missing line is written `???` alone on its line.
MAX_SNIPPET_LINES = 30
MAX_BLANKS = 2
BLANK = "???"
_DSPY_MARKER = re.compile(r"\[\[\s*##.*?##\s*\]\]")


def _text(v, cap: int = 4000) -> str:
    return _DSPY_MARKER.sub("", str(v or "")).strip()[:cap]


def _ids(v) -> list[str]:
    return [x.strip() for x in str(v or "").split(",") if x.strip()]


def _in_scope(ids: list[str], scope: list[str]) -> list[str]:
    """Concept ids kept only when the scope names them (no scope given: kept as written)."""
    allowed = set(scope)
    return list(dict.fromkeys(i for i in ids if not allowed or i in allowed))


def _shapes(v, owners: set[str] | None = None) -> list[dict]:
    out = []
    for s in [s for s in (v or []) if isinstance(s, VisualShape)][:MAX_SHAPES]:
        d = s.model_dump()
        d["owner"] = (d.get("owner") or "").strip() or "question"
        if owners is None or d["owner"] in owners:
            out.append(d)
    return out


def _score(v) -> float:
    try:
        x = float(v)
    except (TypeError, ValueError):
        return 0.0
    return min(1.0, max(0.0, x if x == x else 0.0))


def _snippet(text, language) -> dict | None:
    """A code question's snippet: ``{language, lines, blanks}`` (the missing lines' indices), or None when it has no
    missing line, too many, or nothing else (then the question is asked in words)."""
    raw = _DSPY_MARKER.sub("", str(text or "")).replace("\r", "").strip("\n")
    # A fenced snippet: the fence goes.
    raw = re.sub(r"^\s*```[\w+#.-]*\n|\n```\s*$", "", raw)
    lines = [line.rstrip()[:200] for line in raw.split("\n")][:MAX_SNIPPET_LINES]
    blanks = [i for i, line in enumerate(lines) if line.strip() == BLANK]
    if not 1 <= len(blanks) <= MAX_BLANKS or len(lines) - len(blanks) < 1:
        return None
    lang = re.sub(r"[^a-z0-9+#.-]", "", str(language or "").strip().lower())[:20] or "python"
    return {"language": lang, "lines": lines, "blanks": blanks}


MAX_RUBRIC = 6


def _number(v) -> float:
    try:
        return float(v)
    except (TypeError, ValueError):
        return -1.0


def _rubric(v) -> list[dict]:
    """A graded question's known approaches: ``[{approach, complexity, verdict, score, note}]`` (none: right or wrong)."""
    out = []
    for s in (v or [])[:MAX_RUBRIC]:
        approach = _text(getattr(s, "approach", ""), 200)
        if not approach:
            continue
        verdict = str(getattr(s, "verdict", "") or "").strip().lower()
        out.append({"approach": approach, "complexity": _text(getattr(s, "complexity", ""), 120),
                    "verdict": verdict if verdict in ("optimal", "suboptimal", "incorrect") else "suboptimal",
                    "score": _score(getattr(s, "score", 0)), "note": _text(getattr(s, "note", ""), 300)})
    return out


def _shuffle_options(question: dict, shapes: list[dict], rng=random) -> None:
    """Shuffle a choice question's options (the model favours putting the right one first) and letter them A, B, C... in
    their new order. What is an option's moves with it: its text and `why` (in the option), the correct ids, its diagram
    (its shapes' owner). The prompt, answer and criteria never name an option, so no text is touched."""
    options = question.get("options") or []
    if len(options) < 2:
        return
    order = options[:]
    rng.shuffle(order)
    new_of = {o["id"]: chr(65 + i) for i, o in enumerate(order)}
    question["options"] = [{**o, "id": new_of[o["id"]]} for o in order]
    question["correct"] = sorted(new_of[c] for c in question.get("correct") or [] if c in new_of)
    for s in shapes:
        if s.get("owner") in new_of:
            s["owner"] = new_of[s["owner"]]


def _animation(topic: str, context: str, structure: dict | None) -> dict | None:
    """The structure-animation program on the operation's context, when the notebook program asked for motion."""
    topic = _text(topic, 1000)
    if not topic:
        return None
    rendered = json.dumps(structure, ensure_ascii=False, separators=(",", ":"))[:MAX_STRUCTURE_CHARS] if structure else "none"
    out = run_animation(topic=topic, context=context[:8000], structure=rendered)
    if out.error or not out.shapes or not out.steps:
        log.info("%s no animation for %r: %s", LOG_TAG, topic[:80], out.error or "empty")
        return None
    return out.model_dump(exclude={"error"})


#: The first step of a Next Move animation's outcome begins its words with this; the client pauses before it.
NEXT_MARK = "NEXT:"
NO_ANIMATION = "I couldn't animate that scenario this time."
_MARK = re.compile(r"^\s*NEXT\s*:\s*", re.I)


def _next_move_topic(scenario: str, outcome: str) -> str:
    return (f"A predict-the-next-move question: one scene, played in two parts.\n"
            f"PART 1, the setup (three to seven steps): {scenario}\n"
            f"Part 1 ends AT the critical moment: its last step shows the state just before the next move and asks the "
            f"learner what happens next, without hinting. Nothing in part 1, said or drawn, shows what happens next.\n"
            f"PART 2, the outcome (two to five steps): {outcome}\n"
            f"The first step of part 2 begins its `say` with `{NEXT_MARK}`; it then says and does the next move. The last "
            f"step says in one sentence why it happened.")


def _mark_pause(steps: list) -> int:
    """Where the outcome starts: the step marked NEXT (its mark kept for the client, which pauses there), else the last
    third. At least one step on each side."""
    at = next((i for i, s in enumerate(steps) if _MARK.match(s.say or "")), -1)
    if not 1 <= at < len(steps):
        at = max(1, len(steps) - max(1, len(steps) // 3))
        steps[at].say = f"{NEXT_MARK} {(steps[at].say or '').strip()}".strip()
    for s in steps[at + 1:]:
        s.say = _MARK.sub("", s.say or "")
    steps[at].say = _MARK.sub(f"{NEXT_MARK} ", steps[at].say or "", count=1)
    return at


def _next_move(req: NotebookQuestionRequest) -> dict:
    """A Next Move question: the scenario and the question, then its animation, paused before the outcome."""
    out, err = intent.next_move(scope=req.scope.strip() or "none", working_context=req.working_context.strip() or "none",
                                material=req.material.strip() or "none", history=req.history.strip() or "none",
                                progress=req.progress.strip() or "none", direction=req.direction.strip(),
                                focus=req.focus.strip() or "none", vary=req.vary.strip() or "none")
    if out is None:
        return {"reason": err}
    options = [{"id": _text(o.id, 4) or chr(65 + i), "text": _text(o.text, 400), "why": _text(getattr(o, "why", ""), 400)}
               for i, o in enumerate([o for o in (getattr(out, "options", None) or []) if hasattr(o, "id")][:MAX_OPTIONS])]
    ids = {o["id"] for o in options}
    correct = [c for c in _ids(getattr(out, "correct", "")) if c in ids][:1]
    prompt, scenario, outcome = (_text(getattr(out, f, ""), 2000) for f in ("prompt", "scenario", "outcome"))
    if not prompt or not scenario or not outcome or len(options) < 2 or not correct:
        return {"reason": NO_QUESTION}
    anim = run_animation(topic=_next_move_topic(scenario, outcome), context=f"Scope:\n{req.scope[:3000]}\n\nPrompt: {prompt}",
                         code="none", structure="none")
    if anim.error or not anim.shapes or len(anim.steps) < 3:
        log.info("%s no Next Move animation: %s", LOG_TAG, anim.error or "too short")
        return {"reason": anim.error or NO_ANIMATION}
    pause = _mark_pause(anim.steps)
    title = _text(getattr(out, "title", ""), 80)
    if title:
        anim.title = title
    variations = [v for v in (_text(x, 80) for x in str(getattr(out, "variations", "") or "").split(";")) if v][:4]
    question = {"kind": "next-move", "prompt": prompt, "options": options, "correct": correct, "reasoning": "optional",
                "answer": _text(getattr(out, "answer", ""), 2000), "criteria": _text(getattr(out, "criteria", ""), 2000),
                "concepts": _in_scope(_ids(getattr(out, "concepts", "")), req.scope_ids)[:3],
                "difficulty": _text(getattr(out, "difficulty", ""), 20).lower(),
                "move": {"pause": pause, "scenario": scenario, "variations": variations}}
    _shuffle_options(question, [])
    log.info("%s Next Move (%d steps, paused at %d, %d variation(s))", LOG_TAG, len(anim.steps), pause, len(variations))
    return {"result": {"question": question, "shapes": [], "animation": anim.model_dump(exclude={"error"})}}


@register_handler("notebook_question", request_model=NotebookQuestionRequest, speaks=True)
def notebook_question(req: NotebookQuestionRequest) -> dict:
    if req.kind == "next-move":
        return _next_move(req)
    interview = req.kind == "interview"
    ask = intent.real_question if interview else intent.next_question
    out, err = ask(scope=req.scope.strip() or "none", working_context=req.working_context.strip() or "none",
                   material=req.material.strip() or "none",
                   history=req.history.strip() or "none", progress=req.progress.strip() or "none",
                   direction=req.direction.strip(), focus=req.focus.strip() or "none",
                   objective=req.objective.strip() or "none", kind="free" if interview else req.kind)
    if out is None:
        return {"reason": err}
    # An interview question is talked through: always in words, whatever the program called it.
    kind = "free" if interview else str(getattr(out, "question_kind", "") or "").strip().lower()
    code = _snippet(getattr(out, "snippet", ""), getattr(out, "language", "")) if kind == "code" else None
    options = [{"id": _text(o.id, 4) or chr(65 + i), "text": _text(o.text, 400), "why": _text(getattr(o, "why", ""), 400),
                "score": getattr(o, "score", -1.0)}
               for i, o in enumerate([o for o in (getattr(out, "options", None) or []) if hasattr(o, "id")][:MAX_OPTIONS])]
    if kind == "code" and not code:
        kind = "free"   # no usable snippet: asked in words
    if kind not in ("single", "multiple", "free", "code"):
        kind = "single" if options else "free"
    if kind in ("single", "multiple") and len(options) < 2:
        kind, options = "free", []
    if kind in ("free", "code"):
        options = []
    ids = {o["id"] for o in options}
    rubric = _rubric(getattr(out, "solutions", None))
    # A graded choice question: every option has its credit; its best ones are the right ones. Otherwise no credits.
    graded = bool(rubric) and bool(options) and all(0 <= _number(o["score"]) <= 1 for o in options)
    for o in options:
        s = o.pop("score")
        if graded:
            o["score"] = _score(s)
    correct = [c for c in _ids(getattr(out, "correct", "")) if c in ids]
    if graded and not correct:
        best = max(o["score"] for o in options)
        correct = [o["id"] for o in options if o["score"] == best]
    if kind == "single":
        correct = correct[:1]
    reasoning = str(getattr(out, "reasoning", "") or "").strip().lower()
    reasoning = ("required" if kind == "free" else reasoning if reasoning in ("none", "optional", "required") else "optional")
    prompt = _text(getattr(out, "prompt", ""))
    if not prompt:
        return {"reason": NO_QUESTION}
    question = {"kind": kind, "prompt": prompt, "options": options, "correct": correct, "reasoning": reasoning,
                "answer": _text(getattr(out, "answer", ""), 2000), "criteria": _text(getattr(out, "criteria", ""), 2000),
                "concepts": _in_scope(_ids(getattr(out, "concepts", "")), req.scope_ids)[:3],
                "difficulty": _text(getattr(out, "difficulty", ""), 20).lower()}
    if code:
        question["code"] = code
    if rubric:
        question["rubric"] = rubric
    shapes = _shapes(getattr(out, "shapes", None), {"question", *ids})
    _shuffle_options(question, shapes)
    log.info("%s question (%s, %d option(s), %d shape(s)) on %s", LOG_TAG, kind, len(options), len(shapes), ", ".join(question["concepts"]) or "-")
    return {"result": {"question": question, "shapes": shapes}}


def _interview(out) -> dict:
    """How an interview went: ``{discovery, assistance, skills: [{skill, score, note}]}``, the skills in their order,
    without those it never reached."""
    def word(field: str, allowed: tuple[str, ...], default: str) -> str:
        v = re.sub(r"[\s-]+", "_", str(getattr(out, field, "") or "").strip().lower())
        return v if v in allowed else default

    given = {str(getattr(s, "skill", "")).strip().lower(): s for s in (getattr(out, "skills", None) or [])}
    skills = [{"skill": k, "score": _score(given[k].score), "note": _text(given[k].note, 300)}
              for k in INTERVIEW_SKILLS if k in given and _number(given[k].score) >= 0]
    return {"discovery": word("discovery", ("independent", "guided", "not_reached"), "guided"),
            "assistance": word("assistance", ("none", "light", "moderate", "heavy"), "moderate"), "skills": skills}


@register_handler("notebook_evaluate", request_model=NotebookEvaluateRequest, speaks=True)
def notebook_evaluate(req: NotebookEvaluateRequest) -> dict:
    inputs = {"question": req.question.strip(), "answer_key": req.answer_key.strip() or "none",
              "concepts": req.concepts.strip() or "none", "response": req.response.strip()}
    out, err = (intent.evaluate_interview(**inputs, conversation=req.conversation.strip() or "none") if req.interview
                else intent.evaluate(**inputs))
    if out is None:
        return {"reason": err}
    verdict = str(getattr(out, "verdict", "") or "").strip().lower()
    score = _score(getattr(out, "score", 0))
    if verdict not in ("correct", "partial", "incorrect"):
        verdict = "correct" if score >= 0.9 else "incorrect" if score <= 0.1 else "partial"
    allowed = set(req.concept_ids)
    concepts = [{"id": c.concept.strip(), "score": _score(c.score)} for c in (getattr(out, "concept_scores", None) or [])
                if hasattr(c, "concept") and (not allowed or c.concept.strip() in allowed)]
    feedback = _text(getattr(out, "feedback", ""))
    animation = _animation(getattr(out, "animate", ""),
                           f"A student answered a question.\nQuestion: {req.question}\nKey: {req.answer_key}\n"
                           f"Their answer: {req.response}\nFeedback: {feedback}", req.structure)
    log.info("%s evaluation %s (%.2f)%s", LOG_TAG, verdict, score, " + animation" if animation else "")
    correctness = str(getattr(out, "correctness", "") or "").strip().lower()
    efficiency = str(getattr(out, "efficiency", "") or "").strip().lower()
    result = {"verdict": verdict, "score": score, "concepts": list({c["id"]: c for c in concepts}.values()), "feedback": feedback,
              "shapes": _shapes(getattr(out, "shapes", None), {"feedback"})}
    # Correctness and efficiency apart: what "valid, but not the best" is told by.
    if correctness in ("correct", "partial", "incorrect"):
        result["correctness"] = correctness
    if efficiency in ("optimal", "suboptimal"):
        result["efficiency"] = efficiency
    if req.interview:
        result["interview"] = _interview(out)
    if animation:
        result["animation"] = animation
    return {"result": result}


@register_handler("notebook_explain", request_model=NotebookExplainRequest, speaks=True)
def notebook_explain(req: NotebookExplainRequest) -> dict:
    out, err = intent.explain(question=req.question.strip(), form=req.form, focus=req.focus.strip() or "none",
                              working_context=req.working_context.strip() or "none",
                              material=req.material.strip() or "none", scope=req.scope.strip() or "none")
    if out is None:
        return {"reason": err}
    markdown = _text(getattr(out, "markdown", ""), 6000)
    if not markdown:
        return {"reason": "I couldn't write that explanation."}
    animation = _animation(getattr(out, "animate", ""), f"Explaining to a student: {req.question}\n{markdown[:3000]}", None)
    result = {"title": _text(getattr(out, "title", ""), 120), "markdown": markdown,
              "concepts": _in_scope(_ids(getattr(out, "concepts", "")), req.scope_ids)[:5],
              "shapes": [dict(s, owner="explanation") for s in _shapes(getattr(out, "shapes", None))]}
    if animation:
        result["animation"] = animation
    log.info("%s %s %r%s", LOG_TAG, req.form, result["title"], " + animation" if animation else "")
    return {"result": result}
