"""``POST /api/expert/structure_diagram``: one static diagram that explains a topic, as a cheat sheet would.

Returns ``{"result": {diagram, takeaway, problems, kind?}}`` (the diagram as the structure-diagram language's JSON, drawn by
src/structure/; ``problems``: what is still wrong after a second try, which the renderer drops), or
``{"reason": ...}``. What the model writes is checked against the lesson schema (`$defs/structureDiagram`) and for
connections that land on no shape; with problems it is asked once more, told what they are.
"""
from __future__ import annotations

import json
import logging
import re
from functools import cache
from pathlib import Path

from backend.experts.modules.structure_diagram.intent import draw
from backend.experts.registry import register_handler

from .models import MAX_STRUCTURE_CHARS, StructureDiagramRequest

log = logging.getLogger(__name__)

LOG_TAG = "[structure_diagram]"
NOTHING = "I couldn't draw a diagram of that."
SCHEMA_PATH = Path(__file__).resolve().parents[4] / "schemas" / "lesson.schema.json"
#: Problems told back to the model, at most this many.
MAX_PROBLEMS = 12
#: The longest text the renderer draws whole (src/structure/model.ts LIMITS.text): longer is cut with an ellipsis.
MAX_TEXT = 160


@cache
def _validator():
    """The schema's structure-diagram definition, as a validator; None when the schema isn't here."""
    try:
        import jsonschema
        schema = json.loads(SCHEMA_PATH.read_text())
    except Exception:  # pragma: no cover - a deployment without the schema still draws (the client checks again)
        log.warning("%s no schema at %s: diagrams are checked by the client only", LOG_TAG, SCHEMA_PATH)
        return None
    root = {k: v for k, v in schema.items() if k in ("$schema", "$defs")}
    return jsonschema.Draft202012Validator({**root, "$ref": "#/$defs/structureDiagram"})


def parse(text: str) -> tuple[dict | None, str]:
    """The diagram object in what the model wrote (fences and talk around it ignored), or why there is none."""
    t = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip())
    start, end = t.find("{"), t.rfind("}")
    if start < 0 or end <= start:
        return None, "the diagram is not a JSON object"
    try:
        out = json.loads(t[start:end + 1])
    except json.JSONDecodeError as e:
        return None, f"the diagram is not valid JSON: {e.msg} at character {e.pos}"
    return (out, "") if isinstance(out, dict) else (None, "the diagram is not a JSON object")


def _shape_ids(items) -> set[str]:
    """Every shape id, groups opened up."""
    ids: set[str] = set()
    for s in items if isinstance(items, list) else []:
        if isinstance(s, dict):
            if isinstance(s.get("id"), str):
                ids.add(s["id"])
            if s.get("kind") == "group":
                ids |= _shape_ids(s.get("items"))
    return ids


def _causes(e) -> list:
    """The errors under a schema error that say what is wrong. A shape fails `oneOf` once per kind; the branch of its own
    kind (the one whose `kind` matched) holds the real reason, looked into in turn."""
    if e.validator != "oneOf" or not e.context:
        return [e]
    branches: dict = {}
    for sub in e.context:
        branches.setdefault(sub.relative_schema_path[0], []).append(sub)
    own = [errs for errs in branches.values()
           if not any(s.validator == "const" and list(s.relative_path) == ["kind"] for s in errs)]
    return [c for sub in own[0] for c in _causes(sub)] if len(own) == 1 else [e]


def _long_texts(value, where: str = "") -> list[str]:
    """Every text too long to be drawn whole, by where it is."""
    if isinstance(value, str):
        return [f"{where or 'the diagram'}: {len(value)} characters, the most is {MAX_TEXT}: say it shorter"] if len(value) > MAX_TEXT else []
    items = value.items() if isinstance(value, dict) else enumerate(value) if isinstance(value, list) else ()
    return [p for k, v in items for p in _long_texts(v, f"{where}/{k}" if where else str(k))]


def problems_of(diagram: dict) -> list[str]:
    """What is wrong: the schema's complaints, texts too long to draw, then connections whose address names no shape."""
    out: list[str] = []
    v = _validator()
    if v is not None:
        for e in [c for e in sorted(v.iter_errors(diagram), key=lambda e: list(e.absolute_path)) for c in _causes(e)][:MAX_PROBLEMS]:
            where = "/".join(str(p) for p in e.absolute_path) or "the diagram"
            out.append(f"{where}: {e.message[:200]}")
    out += _long_texts(diagram)
    if not isinstance(diagram.get("items"), list) or not diagram["items"]:
        out.append("items: the diagram draws nothing")
    ids = _shape_ids(diagram.get("items"))

    def check(kind: str, i: int, field: str, value):
        for a in value if isinstance(value, list) else [value]:
            if isinstance(a, str) and a.split(".")[0] not in ids:
                out.append(f"{kind}/{i}/{field}: \"{a}\" names no shape (shapes: {', '.join(sorted(ids)) or 'none'})")
    for i, l in enumerate(diagram.get("links") or []):
        if isinstance(l, dict):
            check("links", i, "from", l.get("from"));check("links", i, "to", l.get("to"))
    for kind, fields in (("pointers", ("to",)), ("ranges", ("from", "to")), ("highlights", ("targets",))):
        for i, c in enumerate(diagram.get(kind) or []):
            if isinstance(c, dict):
                for f in fields:
                    check(kind, i, f, c.get(f))
    return out[:MAX_PROBLEMS]


def render_inputs(req: StructureDiagramRequest, feedback: str = "none") -> dict:
    structure = json.dumps(req.structure, ensure_ascii=False, separators=(",", ":"))[:MAX_STRUCTURE_CHARS] if req.structure else "none"
    kinds = "\n\n".join(f"## {k.name}\n{k.how.strip()}" for k in req.kinds) or "none"
    return {"topic": req.topic.strip(), "context": req.context.strip(), "code": req.code.strip() or "none",
            "structure": structure, "kinds": kinds, "feedback": feedback}


@register_handler("structure_diagram", request_model=StructureDiagramRequest, draws=True)
def structure_diagram(req: StructureDiagramRequest) -> dict:
    feedback, best = "none", None
    for attempt in (1, 2):
        out = draw(**render_inputs(req, feedback))
        if out.error:
            return {"reason": out.error}
        diagram, why = parse(out.diagram)
        problems = [why] if diagram is None else problems_of(diagram)
        log.info("%s attempt %d, %s: %s", LOG_TAG, attempt, out.kind if req.kinds else "kind as asked", "ok" if not problems else f"{len(problems)} problem(s): {problems[0][:120]}")
        if diagram is not None and (best is None or len(problems) < len(best[1])):
            best = (diagram, problems, out.takeaway, out.kind if req.kinds else "")
        if not problems:
            break
        feedback = "\n".join(problems) + "\n\nThe attempt:\n" + out.diagram[:6000]
    if best is None:
        return {"reason": NOTHING}
    diagram, problems, takeaway, kind = best
    return {"result": {"diagram": diagram, "takeaway": takeaway, "problems": problems, **({"kind": kind} if kind else {})}}
