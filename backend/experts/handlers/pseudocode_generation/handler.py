"""``POST /api/expert/pseudocode_generation``: a program's algorithm as structured pseudocode, on demand.

Returns ``{"result": {"pseudocode": str, "sections": [{id, title, from, to, hint?}]}}`` or ``{"reason": ...}``.
The client keeps it in memory only; nothing is written or stored.

The sections are checked by rule (``problems_of``): exactly the program's ids, each once, on valid, non-overlapping
ranges of the pseudocode's lines. With problems the expert is asked again, told what they are, at most
``MAX_ATTEMPTS`` times in all; only a clean answer is returned. A program with no sections gets none.
"""
from __future__ import annotations

import logging
import re

from backend.experts.modules.pseudocode_generation.intent import write
from backend.experts.registry import register_handler

from .models import PseudocodeGenerationRequest, SourceSection

log = logging.getLogger(__name__)

LOG_TAG = "[pseudocode_generation]"
#: Tries in all, the first included (as proof_edit's MAX_ATTEMPTS).
MAX_ATTEMPTS = 3
FAILED = "I couldn't write pseudocode that keeps this code's sections. Try again."
#: A section line: `id: from-to` (an en dash or a hyphen).
SECTION_LINE = re.compile(r"^\s*[-*]?\s*`?([^`\s:]+)`?\s*:\s*(?:lines?\s*)?(\d+)\s*[-–]\s*(\d+)\s*$", re.IGNORECASE)


def numbered(source: str) -> str:
    lines = source.split("\n")
    width = len(str(len(lines)))
    return "\n".join(f"{str(i + 1).rjust(width)} | {text}" for i, text in enumerate(lines))


def source_ids(sections: list[SourceSection]) -> list[str]:
    """The program's section ids, in its order, each once."""
    return list(dict.fromkeys(s.id for s in sections))


def render_inputs(req: PseudocodeGenerationRequest, feedback: str = "none") -> dict:
    by_id = {s.id: s for s in req.sections}
    rows = [f"{i} | {by_id[i].title or i} | lines {by_id[i].from_}–{by_id[i].to}" + (f" | {by_id[i].hint}" if by_id[i].hint else "")
            for i in source_ids(req.sections)]
    return {"language": req.language.strip() or "unknown", "source": numbered(req.source), "sections": "\n".join(rows) or "none",
            "context": "\n".join(filter(None, [f"File: {req.path}" if req.path else "", req.context.strip()])), "feedback": feedback}


def clean_pseudocode(text: str) -> str:
    """The pseudocode as written, without fences around it or trailing spaces on its lines."""
    t = re.sub(r"^```[\w-]*\s*\n|\n?\s*```\s*$", "", text.strip("\n"))
    return "\n".join(line.rstrip() for line in t.split("\n")).strip("\n")


def parse_sections(text: str) -> tuple[list[tuple[str, int, int]], list[str]]:
    """The `id: from-to` lines, and a problem for each line that is not one."""
    out, problems = [], []
    if text.strip().lower() in ("", "none"):
        return out, problems
    for line in text.split("\n"):
        if not line.strip():
            continue
        m = SECTION_LINE.match(line)
        if m:
            out.append((m.group(1), int(m.group(2)), int(m.group(3))))
        else:
            problems.append(f"pseudocode_sections: \"{line.strip()[:120]}\" is not `id: from-to`")
    return out, problems


def problems_of(pseudocode: str, sections: list[tuple[str, int, int]], expected: list[str]) -> list[str]:
    """What breaks the one-to-one correspondence or the ranges; empty when it holds."""
    problems: list[str] = []
    lines = pseudocode.split("\n")
    if not pseudocode.strip():
        return ["pseudocode: it is empty"]
    if not expected:
        return []
    seen: dict[str, int] = {}
    for sid, _, _ in sections:
        seen[sid] = seen.get(sid, 0) + 1
    for sid in expected:
        if sid not in seen:
            problems.append(f"section \"{sid}\" is missing: every one of the program's sections must be there, with its id")
    for sid, n in seen.items():
        if sid not in expected:
            problems.append(f"section \"{sid}\" is not one of the program's ({', '.join(expected)}): do not add or rename ids")
        elif n > 1:
            problems.append(f"section \"{sid}\" is given {n} times: each id once")
    for sid, a, b in sections:
        if a < 1 or b < a or b > len(lines):
            problems.append(f"section \"{sid}\": lines {a}–{b} are not a range of the pseudocode's {len(lines)} lines")
        elif not any(lines[k].strip() for k in range(a - 1, b)):
            problems.append(f"section \"{sid}\": lines {a}–{b} are blank")
    ordered = sorted((a, b, sid) for sid, a, b in sections if 1 <= a <= b <= len(lines))
    for (a1, b1, s1), (a2, b2, s2) in zip(ordered, ordered[1:]):
        if a2 <= b1:
            problems.append(f"sections \"{s1}\" ({a1}–{b1}) and \"{s2}\" ({a2}–{b2}) overlap")
    return problems


def result_sections(req: PseudocodeGenerationRequest, sections: list[tuple[str, int, int]]) -> list[dict]:
    """The pseudocode's sections, in its line order: the program's ids, titles and hints, on the pseudocode's lines."""
    by_id = {s.id: s for s in req.sections}
    return [{"id": sid, "title": by_id[sid].title or sid, "from": a, "to": b, **({"hint": by_id[sid].hint} if by_id[sid].hint else {})}
            for sid, a, b in sorted(sections, key=lambda s: s[1])]


@register_handler("pseudocode_generation", request_model=PseudocodeGenerationRequest)
def pseudocode_generation(req: PseudocodeGenerationRequest) -> dict:
    expected, feedback = source_ids(req.sections), "none"
    for attempt in range(1, MAX_ATTEMPTS + 1):
        out = write(**render_inputs(req, feedback))
        if out.error:
            return {"reason": out.error}
        pseudocode = clean_pseudocode(out.pseudocode)
        sections, unreadable = parse_sections(out.sections) if expected else ([], [])
        problems = unreadable + problems_of(pseudocode, sections, expected)
        log.info("%s attempt %d/%d: %s", LOG_TAG, attempt, MAX_ATTEMPTS, "ok" if not problems else f"{len(problems)} problem(s): {problems[0][:160]}")
        if not problems:
            return {"result": {"pseudocode": pseudocode, "sections": result_sections(req, sections)}}
        feedback = "\n".join(problems) + "\n\nThe attempt's pseudocode, numbered:\n" + numbered(pseudocode)[:8000] + \
            "\n\nIts sections:\n" + (out.sections[:2000] or "(none)")
    return {"reason": FAILED}
