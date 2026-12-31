"""``POST /api/expert/pseudocode_generation``: a program's algorithm as structured pseudocode, on demand.

Returns ``{"result": {"pseudocode": str, "sections": [{id, title, from, to, hint?}], "annotations": [...]}}`` or
``{"reason": ...}``. The annotations are the lesson's CodeAnnotation shape: a name, a block of lines, or an expression
(a column range on one line).
With ``programs`` instead of one ``source``, all are written in one call: ``{"results": [{"result"} or {"reason"}, …]}``, in order.
With ``current`` it is written again: the same algorithm, changed as ``instructions`` ask.
The language ``proof`` is a proof in place of a program (src/proof-text.ts proofSource): its proof text is written, a section for its goal
and each of its steps, checked the same way. One at a time.
Nothing is stored here; the client keeps it with the lesson (src/generated-pseudocode.ts).

The model marks the sections in the pseudocode (a ``@section <id>`` line above each); the ranges are worked out
here from the markers, which are then removed, so no line is ever counted by the model. They are checked by rule
(``problems_of``): exactly the program's ids, each once, each with lines, and, when the program's sections cover all of
it, every pseudocode line in one. With problems the expert is asked again, told what they are, at most
``MAX_ATTEMPTS`` times in all; only a clean answer is returned. A program with no sections gets none.

The hover notes quote what they explain and are placed here; they are checked by rule too (a name the pseudocode
writes, a block's first and last lines each found once, an expression found once)
and dropped when they don't hold: a note is never worth another call or a failure. When the sections need a retry, the
notes' problems go back with theirs.
"""
from __future__ import annotations

import logging
import re

from backend.experts.modules.pseudocode_generation.intent import write
from backend.experts.registry import register_handler

from .models import Program, PseudocodeGenerationRequest, SourceAnnotation, SourceSection

log = logging.getLogger(__name__)

LOG_TAG = "[pseudocode_generation]"
#: Tries in all, the first included (as proof_edit's MAX_ATTEMPTS).
MAX_ATTEMPTS = 3
FAILED = "I couldn't write pseudocode that keeps this code's sections. Try again."
#: A section marker, alone on its line: `@section <id>`.
MARKER = re.compile(r"^\s*@section\s+`?([^\s`]+)`?\s*$", re.IGNORECASE)


#: A hover note's target, quoted: a block (`first line` .. `last line`) or an expression (`expr`); else a name.
NOTE_BLOCK = re.compile(r"^`(.+?)`\s*(?:\.\.|…|to)\s*`(.+?)`$")
NOTE_RETURNS = re.compile(r"^returns\s+([\w-]+)$", re.IGNORECASE)
NOTE_EXPR = re.compile(r"^`(.+)`$")
#: What hovers as a name: a word, dotted or hyphenated, maybe indexed (`self.counts`, `Allow-Request`, `g[cell]`).
NAME = re.compile(r"[\w.\-]+(?:\[[^\]\s]+\])?")


def numbered(source: str) -> str:
    lines = source.split("\n")
    width = len(str(len(lines)))
    return "\n".join(f"{str(i + 1).rjust(width)} | {text}" for i, text in enumerate(lines))


def source_ids(sections: list[SourceSection]) -> list[str]:
    """The program's section ids, in its order, each once."""
    return list(dict.fromkeys(s.id for s in sections))


def render_inputs(req: Program, feedback: str = "none") -> dict:
    by_id = {s.id: s for s in req.sections}
    rows = [f"{i} | {by_id[i].title or i} | lines {by_id[i].from_}–{by_id[i].to}" + (f" | {by_id[i].hint}" if by_id[i].hint else "")
            for i in source_ids(req.sections)]
    notes = [f"{a.name or ('lines ' + str(a.line) + ('-' + str(a.endLine) if a.endLine and a.endLine != a.line else ''))} | {' '.join(a.text.split())}"
             + "".join(f" · {k}: {' '.join(v.split())}" for k, v in a.args.items()) + (f" · returns: {' '.join(a.returns.split())}" if a.returns else "")
             for a in req.annotations if a.text.strip() and (a.name or a.line)]
    return {"language": req.language.strip() or "unknown", "source": numbered(req.source), "sections": "\n".join(rows) or "none",
            "annotations": "\n".join(notes[:120]) or "none",
            "context": "\n".join(filter(None, [f"File: {req.path}" if req.path else "", req.context.strip()])), "feedback": feedback}


def clean_pseudocode(text: str) -> str:
    """The pseudocode as written, without fences around it or trailing spaces on its lines."""
    t = re.sub(r"^```[\w-]*\s*\n|\n?\s*```\s*$", "", text.strip("\n"))
    return "\n".join(line.rstrip() for line in t.split("\n")).strip("\n")


def split_marked(text: str) -> tuple[str, list[tuple[str, int, int]]]:
    """The pseudocode without its `@section <id>` lines, and each marked section's range on it: from the first line
    with text under its marker to the last before the next marker (1-based, inclusive); the lines above the first marker
    belong to the first section. A marker with nothing under it
    gets an empty range (0, -1), which ``problems_of`` names."""
    lines, marks = [], []
    for line in text.split("\n"):
        m = MARKER.match(line)
        if m:
            marks.append((m.group(1), len(lines)))
        else:
            lines.append(line)
    lead = next((k for k, line in enumerate(lines) if line.strip()), len(lines))
    lines = lines[lead:]
    while lines and not lines[-1].strip():
        lines.pop()
    marks = [(sid, max(0, at - lead)) for sid, at in marks]
    # Lines above the first marker (a function's header) open the first section, as a program's first section opens
    # at its line 1.
    if marks:
        marks[0] = (marks[0][0], 0)
    sections = []
    for n, (sid, at) in enumerate(marks):
        end = marks[n + 1][1] if n + 1 < len(marks) else len(lines)
        filled = [k for k in range(at, min(end, len(lines))) if lines[k].strip()]
        sections.append((sid, filled[0] + 1, filled[-1] + 1) if filled else (sid, 0, -1))
    return "\n".join(lines), sections


def covers_all(source: str, sections: list[SourceSection]) -> bool:
    """Every line of the program with text is in one of its sections."""
    inside = {k for s in sections for k in range(s.from_, s.to + 1)}
    return bool(sections) and all(k in inside for k, line in enumerate(source.split("\n"), 1) if line.strip())


def problems_of(pseudocode: str, sections: list[tuple[str, int, int]], expected: list[str], cover: bool = False) -> list[str]:
    """What breaks the one-to-one correspondence or the ranges; empty when it holds. With ``cover`` (the program's
    sections cover all of it), every pseudocode line with text must be in a section too."""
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
        if (a, b) == (0, -1):
            problems.append(f"section \"{sid}\" has no lines under its @section marker")
        elif a < 1 or b < a or b > len(lines):
            problems.append(f"section \"{sid}\": lines {a}–{b} are not a range of the pseudocode's {len(lines)} lines")
        elif not any(lines[k].strip() for k in range(a - 1, b)):
            problems.append(f"section \"{sid}\": lines {a}–{b} are blank")
    ordered = sorted((a, b, sid) for sid, a, b in sections if 1 <= a <= b <= len(lines))
    for (a1, b1, s1), (a2, b2, s2) in zip(ordered, ordered[1:]):
        if a2 <= b1:
            problems.append(f"sections \"{s1}\" ({a1}–{b1}) and \"{s2}\" ({a2}–{b2}) overlap")
    if cover:
        inside = {k for a, b, _ in ordered for k in range(a, b + 1)}
        outside = [k for k, line in enumerate(lines, 1) if line.strip() and k not in inside]
        if outside:
            shown = ", ".join(f"{k} (\"{lines[k - 1].strip()[:60]}\")" for k in outside[:6])
            problems.append(f"line{'s' if len(outside) > 1 else ''} {shown} {'are' if len(outside) > 1 else 'is'} in no section: the program's "
                            f"sections cover all of it, so put every line under the @section marker of the step it does")
    return problems


def has_name(pseudocode: str, name: str) -> bool:
    """The name is written in the pseudocode as itself, not as part of a longer name."""
    return bool(re.search(rf"(?<![\w-]){re.escape(name)}(?![\w-])", pseudocode))


def parse_annotations(text: str, pseudocode: str, own: list[SourceAnnotation] = ()) -> tuple[list[dict], list[str]]:
    """The hover notes as CodeAnnotation entries, and a problem for each one that does not hold on the pseudocode.
    A name the program's own notes explain keeps their Knowledge Graph concepts."""
    lines = pseudocode.split("\n")
    concepts = {a.name: a.concepts for a in own if a.name and a.concepts}
    out, problems, named, returns = [], [], set(), {}
    if text.strip().lower() in ("", "none"):
        return out, problems
    for raw in text.split("\n"):
        row = raw.strip().lstrip("-* ").strip()
        if not row:
            continue
        target, sep, note = row.partition(" | ")
        target, note = target.strip(), " ".join(note.split())
        if not sep or not target or not note:
            problems.append(f"pseudocode_annotations: \"{row[:120]}\" is not `target | text`")
            continue
        if (m := NOTE_RETURNS.match(target)) and has_name(pseudocode, m.group(1)):
            returns[m.group(1)] = note
        elif m := NOTE_BLOCK.match(target):
            first, last = m.group(1), m.group(2)
            at_a = [k for k, line in enumerate(lines, 1) if line.strip() == first.strip()]
            at_b = [k for k, line in enumerate(lines, 1) if line.strip() == last.strip()]
            # A line written more than once is placed by the other end: the nearest one, the smallest block.
            a = at_a[0] if len(at_a) == 1 else max((k for k in at_a if len(at_b) == 1 and k <= at_b[0]), default=None)
            b = at_b[0] if len(at_b) == 1 else min((k for k in at_b if a is not None and k >= a), default=None)
            if a is None or b is None or b < a:
                bad = [(q, at) for q, at in ((first, at_a), (last, at_b)) if len(at) != 1] or [(last, at_b)]
                problems.append("block note: " + "; ".join(
                    f"`{q[:60]}` is " + ("not a whole line of the pseudocode (copy one line exactly, without its indent)" if not at
                                         else f"{len(at)} lines of the pseudocode (quote lines found once)" if len(at) > 1
                                         else "before the block's first line") for q, at in bad))
            else:
                out.append({"line": a, **({"endLine": b} if b != a else {}), "text": note})
        elif m := NOTE_EXPR.match(target):
            expr = m.group(1)
            found = [(k, line.find(expr)) for k, line in enumerate(lines, 1) if expr in line]
            count = sum(line.count(expr) for line in lines)
            if count == 1:
                (n, col), = found
                out.append({"line": n, "col": col, "endCol": col + len(expr), "text": note})
            else:
                problems.append(f"note on `{expr[:60]}`: " + ("it is not written in the pseudocode (copy it exactly)" if not count
                                else f"it is written {count} times in the pseudocode (quote more of it, so it is found once)"))
        elif not (NAME.fullmatch(target) and has_name(pseudocode, target)) and sum(line.count(target) for line in lines) == 1:
            # Not a name, but written once as it stands (a signature, a phrase): an expression note on it.
            n, line = next((k, line) for k, line in enumerate(lines, 1) if target in line)
            col = line.find(target)
            out.append({"line": n, "col": col, "endCol": col + len(target), "text": note})
        elif not NAME.fullmatch(target) or not has_name(pseudocode, target):
            problems.append(f"annotation \"{target[:60]}\": no such name in the pseudocode (write the name exactly as the pseudocode does)")
        elif target in named:
            problems.append(f"annotation \"{target}\" is given twice: each name once")
        else:
            named.add(target)
            out.append({"name": target, "text": note, **({"concepts": concepts[target]} if target in concepts else {})})
    for name, note in returns.items():      # part of the function's own note
        if entry := next((a for a in out if a.get("name") == name), None):
            entry["returns"] = note
        else:
            problems.append(f"annotation \"returns {name}\": {name} has no note of its own")
    return out, problems


def result_sections(req: Program, sections: list[tuple[str, int, int]]) -> list[dict]:
    """The pseudocode's sections, in its line order: the program's ids, titles and hints, on the pseudocode's lines."""
    by_id = {s.id: s for s in req.sections}
    return [{"id": sid, "title": by_id[sid].title or sid, "from": a, "to": b, **({"hint": by_id[sid].hint} if by_id[sid].hint else {})}
            for sid, a, b in sorted(sections, key=lambda s: s[1])]


def checked(req: Program, pseudocode_text: str, annotations_text: str) -> tuple[dict | None, str]:
    """One program's answer checked by rule: its result, or None with the feedback a retry gets."""
    expected = source_ids(req.sections)
    pseudocode, sections = split_marked(clean_pseudocode(pseudocode_text))
    sections = sections if expected else []
    problems = problems_of(pseudocode, sections, expected, covers_all(req.source, req.sections))
    notes, note_problems = parse_annotations(annotations_text, pseudocode, req.annotations)
    # A bad note is dropped, never asked again for on its own: only a retry the sections need carries it back.
    if not problems:
        if note_problems:
            log.info("%s dropped %d hover note(s) that did not hold", LOG_TAG, len(note_problems))
        return {"pseudocode": pseudocode, "sections": result_sections(req, sections), "annotations": notes}, ""
    log.info("%s %s: %d section problem(s): %s", LOG_TAG, req.path or "program", len(problems), problems[0][:160])
    return None, "\n".join(problems + note_problems) + "\n\nThe attempt's pseudocode, as written:\n" + pseudocode_text[:8000] + \
        "\n\nIts annotations:\n" + (annotations_text[:4000] or "(none)")


#: A program's marker in a batch's answer, alone on its line: `@program <n>`.
PROGRAM_MARKER = re.compile(r"^\s*(?:===\s*)?@program\s+(\d+)\s*$", re.IGNORECASE)


def split_programs(text: str) -> dict[int, str]:
    """A batch's text by program number; what comes before the first marker belongs to none."""
    parts: dict[int, list[str]] = {}
    here: list[str] | None = None
    for line in text.split("\n"):
        if m := PROGRAM_MARKER.match(line):
            here = parts.setdefault(int(m.group(1)), [])
        elif here is not None:
            here.append(line)
    return {n: "\n".join(lines) for n, lines in parts.items()}


def render_program(n: int, req: Program) -> str:
    i = render_inputs(req)
    return "\n".join([f"=== @program {n}", f"LANGUAGE: {i['language']}", "CONTEXT:", i["context"], "SECTIONS:", i["sections"],
                      "ANNOTATIONS:", i["annotations"], "SOURCE:", i["source"]])


def generate_all(programs: list[Program]) -> list[dict]:
    """Every program's ``{"result"}`` or ``{"reason"}``, in order. One call writes them all; a retry is only for those
    whose sections did not hold."""
    done: dict[int, dict] = {}
    feedback: dict[int, str] = {}
    for attempt in range(1, MAX_ATTEMPTS + 1):
        left = [n for n in range(1, len(programs) + 1) if n not in done]
        out = write(programs="\n\n".join(render_program(n, programs[n - 1]) for n in left),
                    feedback="\n\n".join(f"@program {n}\n{feedback[n]}" for n in left if n in feedback) or "none")
        if out.error:
            return [done.get(n, {"reason": out.error}) for n in range(1, len(programs) + 1)]
        texts, notes = split_programs(out.pseudocode), split_programs(out.annotations)
        for n in left:
            result, feedback[n] = checked(programs[n - 1], texts.get(n, ""), notes.get(n, ""))
            if result:
                done[n] = {"result": result}
        log.info("%s attempt %d/%d: %d of %d program(s) ok", LOG_TAG, attempt, MAX_ATTEMPTS, len(done), len(programs))
        if len(done) == len(programs):
            break
    return [done.get(n, {"reason": FAILED}) for n in range(1, len(programs) + 1)]


@register_handler("pseudocode_generation", request_model=PseudocodeGenerationRequest)
def pseudocode_generation(req: PseudocodeGenerationRequest) -> dict:
    if req.programs:
        return {"results": generate_all(req.programs)}
    feedback = "none"
    again = {"current": req.current, "wanted": req.instructions.strip() or "none"} if req.current.strip() else {}
    for attempt in range(1, MAX_ATTEMPTS + 1):
        out = write(**render_inputs(req, feedback), **again)
        if out.error:
            return {"reason": out.error}
        result, feedback = checked(req, out.pseudocode, out.annotations)
        log.info("%s attempt %d/%d: %s", LOG_TAG, attempt, MAX_ATTEMPTS, "ok" if result else "sections did not hold")
        if result:
            return {"result": result}
    return {"reason": FAILED}
