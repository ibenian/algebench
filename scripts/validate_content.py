#!/usr/bin/env python3
"""Deep content validation for AlgeBench scene JSON files.

Goes beyond JSON Schema to check expression safety, slider references,
remove target validity, proof consistency, and camera sanity.

Usage:
    ./run.sh scripts/validate_content.py scenes/eigenvalues.json
    ./run.sh scripts/validate_content.py scenes/*.json
    ./run.sh scripts/validate_content.py --fix scenes/eigenvalues.json

Exit codes:
    0  All files pass (may have warnings)
    1  One or more files have errors
"""

import argparse
import json
import re
import sys
from pathlib import Path

# Same bootstrap as audit_expressions.py: CI may run this as a bare script from
# the repo root, where a plain package import would fail.
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from backend.mathjs_extensions import EXTENSION_NAMES  # noqa: E402
from backend.expression_fields import is_expression_key  # noqa: E402
from backend.lesson_ids import ambiguous_id_errors, id_errors, iter_id_targets  # noqa: E402

# ---- Expression safety ----

# Derived, not enumerated. This used to be a hand-written list, and it went
# stale the way hand-written lists do: `sizeExpr` and `opacityExpr` were
# implemented and missing, and after those were added by name, `textExpr` and
# `targetExpr` were still missing — same class of bug, second round of review.
#
# `is_expression_key` is the rule itself (backend/expression_fields.py, mirroring
# `_isExprKey` in src/trust.ts): the explicit non-`*Expr` names, unioned with
# anything ending in `Expr`. A new `*Expr` field is now covered on the day it is
# added, without anyone remembering to come here.
def _is_expr_key(k):
    return is_expression_key(k)

JS_PATTERNS = [
    (r'Math\.', 'Use math.js syntax (sin, cos, pi) not JavaScript (Math.sin, Math.PI)'),
    (r'\.toFixed\(', 'Use toFixed(x, n) not x.toFixed(n)'),
    (r'=>', 'Arrow functions are JavaScript, not math.js'),
    (r'\bfunction\b', 'function keyword is JavaScript, not math.js'),
    (r'\blet\s', 'let keyword is JavaScript, not math.js'),
    (r'\bconst\s', 'const keyword is JavaScript, not math.js'),
    (r'\breturn\s', 'return keyword is JavaScript, not math.js'),
    (r'\bfor\s*\(', 'for loop is JavaScript, not math.js'),
    (r'\bwhile\s*\(', 'while loop is JavaScript, not math.js'),
]

MATH_JS_REPLACEMENTS = [
    (r'Math\.sin\b', 'sin'),
    (r'Math\.cos\b', 'cos'),
    (r'Math\.tan\b', 'tan'),
    (r'Math\.sqrt\b', 'sqrt'),
    (r'Math\.abs\b', 'abs'),
    (r'Math\.pow\b', 'pow'),
    (r'Math\.min\b', 'min'),
    (r'Math\.max\b', 'max'),
    (r'Math\.floor\b', 'floor'),
    (r'Math\.ceil\b', 'ceil'),
    (r'Math\.round\b', 'round'),
    (r'Math\.log\b', 'log'),
    (r'Math\.exp\b', 'exp'),
    (r'Math\.PI\b', 'pi'),
    (r'Math\.E\b', 'e'),
    (r'\*\*', '^'),
]


def collect_expressions(obj, path='', skip_keys=None):
    """Recursively collect all expression strings with their JSON paths.
    skip_keys: set of keys to skip at any level (e.g., 'functions' for unsafe files)."""
    skip_keys = skip_keys or set()
    results = []
    if isinstance(obj, dict):
        for key, val in obj.items():
            if key in skip_keys:
                continue
            child_path = f'{path}.{key}' if path else key
            if _is_expr_key(key):
                if isinstance(val, str):
                    results.append((child_path, val))
                elif isinstance(val, list):
                    for i, item in enumerate(val):
                        if isinstance(item, str):
                            results.append((f'{child_path}[{i}]', item))
            else:
                results.extend(collect_expressions(val, child_path, skip_keys))
    elif isinstance(obj, list):
        for i, item in enumerate(obj):
            results.extend(collect_expressions(item, f'{path}[{i}]', skip_keys))
    return results


def check_expressions(data):
    """Check expressions for JavaScript patterns. Returns (errors, warnings, fixes)."""
    is_unsafe = data.get('unsafe', False) or bool(data.get('unsafeExplanation'))
    # Skip 'functions' key entirely for unsafe files — those contain intentional JS
    skip = {'functions'} if is_unsafe else set()
    exprs = collect_expressions(data, skip_keys=skip)
    errors = []
    fixes = []

    for path, expr in exprs:
        # Skip IIFE expressions in unsafe files
        if is_unsafe and ('function' in expr or '=>' in expr or 'let ' in expr
                          or 'const ' in expr or 'return ' in expr):
            continue

        for pattern, msg in JS_PATTERNS:
            if re.search(pattern, expr):
                if is_unsafe:
                    continue
                # Check if auto-fixable
                fixed = expr
                for fix_pat, fix_repl in MATH_JS_REPLACEMENTS:
                    fixed = re.sub(fix_pat, fix_repl, fixed)
                if fixed != expr:
                    fixes.append((path, expr, fixed))
                else:
                    errors.append(f'{path}: {msg} — "{expr[:80]}"')
                break  # One error per expression

    return errors, fixes, len(exprs)


# ---- Remove target validity ----

def check_remove_targets(data):
    """Track element IDs through steps and check remove targets."""
    errors = []
    checked = 0
    scenes = data.get('scenes', [data] if 'elements' in data else [])

    for si, scene in enumerate(scenes):
        active_ids = set()
        # Base elements
        for el in scene.get('elements', []):
            if el.get('id'):
                active_ids.add(el['id'])

        for sti, step in enumerate(scene.get('steps', [])):
            # Add new elements
            for el in step.get('add', []):
                if el.get('id'):
                    active_ids.add(el['id'])
            # Info overlays declared on this step are also valid remove targets
            for ov in step.get('info', []):
                if ov.get('id'):
                    active_ids.add(ov['id'])
            for sl in step.get('sliders', []):
                if sl.get('id'):
                    active_ids.add(sl['id'])

            # Check removes
            for rm in step.get('remove', []):
                checked += 1
                rm_id = rm.get('id')
                rm_type = rm.get('type')
                if rm_id and rm_id != '*' and rm_id not in active_ids and not rm_type:
                    errors.append(
                        f'scenes[{si}].steps[{sti}].remove: '
                        f'ID "{rm_id}" not found in active elements/sliders/overlays'
                    )

    return errors, checked


# ---- Slider-expression consistency ----

BUILTIN_VARS = {'t', 'x', 'y', 'z', 'u', 'v', 'pi', 'PI', 'e', 'E', 'i',
                'sin', 'cos', 'tan', 'sqrt', 'abs', 'pow', 'min', 'max',
                'floor', 'ceil', 'round', 'log', 'exp', 'asin', 'acos', 'atan',
                'atan2', 'sign', 'mod', 'toFixed', 'prev', 'tanh', 'sinh', 'cosh',
                'sec', 'csc', 'cot'} | set(EXTENSION_NAMES)
# EXTENSION_NAMES is the canonical list of what this project adds to math.js
# (backend/mathjs_extensions.py, kept in sync with src/expr.ts by a test).
# Without it, every scene calling `dataTable` or `concat` drew an undefined-ref
# warning — masked until now because the check is skipped for scenes that
# import a domain library, which the dataTable-using scenes happened to do.


#: Names an element type binds itself, per cell/sample, that are therefore
#: defined inside its own expressions but nowhere else. Kept out of
#: BUILTIN_VARS deliberately: a stray `row` in a vector expression is a real
#: mistake and should still be reported.
ELEMENT_SCOPED_VARS = {
    # Keep in step with the overrideScope in renderTensor (src/objects/tensor.ts)
    # and with the `valueExpr` description in schemas/lesson.schema.json. A name
    # bound there but missing here produces exactly the spurious warning this
    # table exists to prevent.
    'tensor': {'row', 'col', 'idx', 'value'},
    'array': {'idx', 'value'},
    'stack': {'idx', 'value'},
    # Keep in step with `sample()` and `tickText()` in renderChart (src/objects/chart.ts).
    'chart': {'i', 'n', 'x', 'value'},
}


def element_scoped_vars(el):
    """Extra identifiers legal inside this element's expressions."""
    if not isinstance(el, dict):
        return set()
    return ELEMENT_SCOPED_VARS.get(el.get('type'), set())


def extract_identifiers(expr):
    """Extract potential variable identifiers from a math.js expression."""
    # Remove string literals and numbers
    cleaned = re.sub(r'"[^"]*"', '', expr)
    cleaned = re.sub(r"'[^']*'", '', cleaned)
    # Extract identifiers (word chars not starting with digit)
    return set(re.findall(r'\b([a-zA-Z_]\w*)\b', cleaned))


def check_slider_refs(data):
    """Check that expressions only reference defined slider IDs or builtins."""
    warnings = []
    checked = 0
    scenes = data.get('scenes', [data] if 'elements' in data else [])

    is_unsafe = data.get('unsafe', False) or bool(data.get('unsafeExplanation'))

    for si, scene in enumerate(scenes):
        active_sliders = set()
        # Collect function names
        func_names = set()
        for fn in scene.get('functions', []):
            name = fn.get('name') or fn.get('id')
            if name:
                func_names.add(name)

        # Collect domain imports — we can't know their exports, so skip check
        has_imports = bool(data.get('import', []))

        for sti, step in enumerate(scene.get('steps', [])):
            # Add sliders from this step
            for sl in step.get('sliders', []):
                if sl.get('id'):
                    active_sliders.add(sl['id'])

            # Remove sliders if requested
            for rm in step.get('remove', []):
                if rm.get('type') == 'slider':
                    active_sliders.clear()

            # Check expressions in added elements
            skip = {'functions'} if is_unsafe else set()
            for el in step.get('add', []):
                exprs = collect_expressions(el, skip_keys=skip)
                for path, expr in exprs:
                    # Skip IIFE/JS expressions in unsafe files
                    if is_unsafe and any(kw in expr for kw in
                                         ('function', '=>', 'let ', 'const ', 'return ')):
                        continue
                    checked += 1
                    ids = extract_identifiers(expr)
                    known = BUILTIN_VARS | active_sliders | func_names | element_scoped_vars(el)
                    unknown = ids - known
                    if unknown and not has_imports:
                        # Filter out likely false positives (short math tokens)
                        real_unknown = {u for u in unknown if len(u) > 1}
                        if real_unknown:
                            warnings.append(
                                f'scenes[{si}].steps[{sti}] {path}: '
                                f'possible undefined refs: {real_unknown}'
                            )

    return warnings, checked


# ---- Proof checks ----

def check_proofs(data):
    """Check proof consistency: highlights, sceneStep, structure."""
    errors = []
    warnings = []
    proof_count = 0
    step_count = 0

    def check_proof(proof, ctx):
        nonlocal proof_count, step_count
        proof_count += 1

        if not proof.get('title'):
            warnings.append(f'{ctx}: proof missing title')
        if not proof.get('steps'):
            errors.append(f'{ctx}: proof has no steps')
            return

        for i, step in enumerate(proof.get('steps', [])):
            step_count += 1
            step_ctx = f'{ctx}.steps[{i}]'

            if not step.get('label'):
                warnings.append(f'{step_ctx}: proof step missing label')

            # Check highlight consistency
            math = step.get('math', '')
            highlights = step.get('highlights', {})

            # Find all \htmlClass{hl-NAME} references in math
            hl_refs = set(re.findall(r'\\htmlClass\{hl-(\w+)\}', math))
            hl_keys = set(highlights.keys())

            orphan_keys = hl_keys - hl_refs
            missing_keys = hl_refs - hl_keys

            for k in orphan_keys:
                warnings.append(f'{step_ctx}: highlight key "{k}" has no matching \\htmlClass in math')
            for k in missing_keys:
                errors.append(f'{step_ctx}: \\htmlClass{{hl-{k}}} in math but no highlight definition')

    def scan_proofs(obj, ctx):
        proof = obj.get('proof')
        if proof is None:
            return
        proofs = proof if isinstance(proof, list) else [proof]
        for i, p in enumerate(proofs):
            check_proof(p, f'{ctx}.proof[{i}]' if len(proofs) > 1 else f'{ctx}.proof')

    # Root level
    scan_proofs(data, 'root')

    # Scene and step level
    scenes = data.get('scenes', [data] if 'elements' in data else [])
    for si, scene in enumerate(scenes):
        scan_proofs(scene, f'scenes[{si}]')
        for sti, step in enumerate(scene.get('steps', [])):
            scan_proofs(step, f'scenes[{si}].steps[{sti}]')

    return errors, warnings, proof_count, step_count


# ---- Stable ids ----

def check_ids(data):
    """Every scene, step, proof and proof step needs an explicit, unique id.

    Deeplinks (sc=/st=/pf=/ps=) and saved references resolve by id first; without
    one they fall back to the title slug, so a title edit re-points old links.
    Fix with: ./run.sh scripts/backfill_lesson_ids.py --write <file>
    """
    return ambiguous_id_errors(data) + id_errors(data), sum(1 for _ in iter_id_targets(data))


# ---- Camera sanity ----

def _iter_elements(data):
    """Yield (path, element) for every element in root or step position."""
    scenes = data.get('scenes', [data] if 'elements' in data else [])
    for si, scene in enumerate(scenes):
        for ei, el in enumerate(scene.get('elements', []) or []):
            if isinstance(el, dict):
                yield f'scenes[{si}].elements[{ei}]', el
        for sti, step in enumerate(scene.get('steps', []) or []):
            for ei, el in enumerate(step.get('add', []) or []):
                if isinstance(el, dict):
                    yield f'scenes[{si}].steps[{sti}].add[{ei}]', el


def _nested_shape_errors(values, dims, depth, path):
    """Walk nested `values` against `dims`, returning the first disagreement."""
    if depth == len(dims):
        if isinstance(values, list):
            return f'nested values{path} is deeper than shape {dims}'
        return None
    if not isinstance(values, list):
        return f'nested values{path} is shallower than shape {dims}'
    if len(values) != dims[depth]:
        return (f'nested values{path} has {len(values)} entries but shape '
                f'{dims} needs {dims[depth]} at dimension {depth}')
    for i, child in enumerate(values):
        found = _nested_shape_errors(child, dims, depth + 1, f'{path}[{i}]')
        if found:
            return found
    return None


def check_tensors(data):
    """Check tensor `shape` against `values` and `axes` label counts.

    A shape that disagrees with its data renders nothing and logs to a console
    the author is not watching, so it is worth catching here instead.
    """
    errors = []
    warnings = []

    for path, el in _iter_elements(data):
        if el.get('type') != 'tensor':
            continue

        raw_shape = el.get('shape')
        if not isinstance(raw_shape, list) or not raw_shape:
            errors.append(f'{path}: tensor needs a `shape` array of positive integers')
            continue
        dims = []
        for d in raw_shape:
            # Integer-VALUED, not Python-int: JSON `6.0` is a float here, and
            # both JSON Schema's `integer` and parseShape's `Number.isInteger`
            # accept it. Requiring `isinstance(d, int)` made this check stricter
            # than the schema and the renderer it is supposed to describe, so a
            # valid scene drew a false error. Bools are excluded because
            # `isinstance(True, int)` is true in Python and `[True, 2]` is not
            # a shape anyone meant to write.
            if isinstance(d, bool) or not isinstance(d, (int, float)) \
                    or not float(d).is_integer() or d < 1:
                errors.append(f'{path}.shape: {d!r} is not a positive integer')
                break
            dims.append(int(d))
        if len(dims) != len(raw_shape):
            continue

        size = 1
        for d in dims:
            size *= d

        # Rank > 2 is legal to declare but only its trailing 2D slice renders,
        # so the rest of the data is dropped without a trace at runtime.
        if len(dims) > 2:
            drawn = dims[-1] * dims[-2]
            warnings.append(
                f'{path}.shape: rank {len(dims)} {dims} renders only the trailing '
                f'{dims[-2]}x{dims[-1]} slice — {size - drawn} of {size} values are not shown'
            )

        values = el.get('values')
        # Mirror renderTensor's own test -- `typeof el.valueExpr === 'string' &&
        # el.valueExpr.trim()`. Testing key *presence* instead would let
        # `"valueExpr": ""` suppress the values check here while the renderer,
        # treating it as absent, went on to draw those same unchecked values.
        raw_expr = el.get('valueExpr')
        has_expr = isinstance(raw_expr, str) and raw_expr.strip() != ''

        if values is not None and not has_expr:
            if not isinstance(values, list):
                errors.append(f'{path}.values: must be an array')
            elif any(isinstance(v, list) for v in values):
                found = _nested_shape_errors(values, dims, 0, '')
                if found:
                    errors.append(f'{path}.values: {found}')
            elif len(values) != size:
                errors.append(
                    f'{path}.values: flat values has {len(values)} entries but '
                    f'shape {dims} needs {size}'
                )

        if values is not None and has_expr:
            warnings.append(f'{path}: both `values` and `valueExpr` given; `valueExpr` wins')

        axes = el.get('axes')
        if axes is not None:
            if not isinstance(axes, list):
                errors.append(f'{path}.axes: must be an array, one entry per shape dimension')
            else:
                if len(axes) > len(dims):
                    warnings.append(
                        f'{path}.axes: {len(axes)} entries for a rank-{len(dims)} shape; '
                        f'the extra ones describe no axis'
                    )
                for ai, axis in enumerate(axes[:len(dims)]):
                    if not isinstance(axis, dict):
                        errors.append(f'{path}.axes[{ai}]: must be an object')
                        continue
                    labels = axis.get('labels')
                    if labels is not None:
                        if not isinstance(labels, list):
                            errors.append(f'{path}.axes[{ai}].labels: must be an array of strings')
                        elif len(labels) != dims[ai]:
                            warnings.append(
                                f'{path}.axes[{ai}].labels: {len(labels)} labels for '
                                f'{dims[ai]} entries along that axis'
                            )

    return errors, warnings


def check_camera(data):
    """Check camera positions are within reasonable bounds."""
    warnings = []
    scenes = data.get('scenes', [data] if 'elements' in data else [])

    for si, scene in enumerate(scenes):
        scene_range = scene.get('range', [[-5, 5], [-5, 5], [-5, 5]])
        if not isinstance(scene_range, list) or len(scene_range) < 3:
            continue

        max_extent = max(abs(r[1] - r[0]) for r in scene_range if isinstance(r, list) and len(r) >= 2)
        threshold = max_extent * 5

        cam = scene.get('camera', {})
        if cam:
            pos = cam.get('position', [])
            if isinstance(pos, list) and len(pos) >= 3:
                for i, v in enumerate(pos):
                    if isinstance(v, (int, float)) and abs(v) > threshold:
                        warnings.append(
                            f'scenes[{si}].camera.position[{i}]: '
                            f'value {v} is far from scene range (max extent={max_extent})'
                        )

    return warnings


# ---- Info overlay placeholder check ----

def check_overlays(data):
    """Check {{placeholder}} references in info overlay content."""
    warnings = []
    checked = 0
    scenes = data.get('scenes', [data] if 'elements' in data else [])

    for si, scene in enumerate(scenes):
        active_sliders = set()

        for sti, step in enumerate(scene.get('steps', [])):
            for sl in step.get('sliders', []):
                if sl.get('id'):
                    active_sliders.add(sl['id'])

            for rm in step.get('remove', []):
                if rm.get('type') == 'slider':
                    active_sliders.clear()

            for info in step.get('info', []):
                content = info.get('content', '')
                checked += 1
                placeholders = re.findall(r'\{\{([^}]+)\}\}', content)
                for ph in placeholders:
                    if ph.strip().startswith('glossary:'):
                        continue  # a glossary marker, checked by check_glossary
                    # Simple identifier check — complex expressions are fine
                    ph_ids = extract_identifiers(ph)
                    unknown = ph_ids - BUILTIN_VARS - active_sliders
                    # Only warn for simple single-identifier placeholders
                    if len(ph_ids) == 1 and unknown:
                        warnings.append(
                            f'scenes[{si}].steps[{sti}].info "{info.get("id", "?")}": '
                            f'placeholder {{{{{ph}}}}} may reference undefined slider'
                        )

    return warnings, checked


# ---- Semantic graph checks ----

def check_semantic_graphs(data):
    """Check proof-step semantic graphs for orphan nodes.

    A node is "orphan" if it appears in ``graph.nodes`` but never appears
    on either side of any edge in ``graph.edges`` — and the graph contains
    more than one node total (a lone node is the whole graph, not an orphan).

    Returns (warnings, graph_count).
    """
    warnings = []
    graph_count = 0

    def check_graph(graph, ctx):
        nonlocal graph_count
        if not isinstance(graph, dict):
            return
        nodes = graph.get('nodes') or []
        edges = graph.get('edges') or []
        if not isinstance(nodes, list) or not isinstance(edges, list):
            return
        graph_count += 1

        node_ids = [n.get('id') for n in nodes if isinstance(n, dict) and n.get('id')]
        if len(node_ids) <= 1:
            return  # single-node graph — nothing to connect to

        referenced = set()
        for e in edges:
            if not isinstance(e, dict):
                continue
            f = e.get('from')
            t = e.get('to')
            if f:
                referenced.add(f)
            if t:
                referenced.add(t)

        orphans = [nid for nid in node_ids if nid not in referenced]
        for nid in orphans:
            warnings.append(
                f'{ctx}: node "{nid}" is not connected by any edge'
            )

    def check_proof_graphs(proof, ctx):
        for i, step in enumerate(proof.get('steps', []) or []):
            sg = step.get('semanticGraph')
            if not isinstance(sg, dict):
                continue
            graph = sg.get('graph')
            if graph is None:
                continue
            check_graph(graph, f'{ctx}.steps[{i}].semanticGraph.graph')

    def scan_proofs(obj, ctx):
        proof = obj.get('proof')
        if proof is None:
            return
        proofs = proof if isinstance(proof, list) else [proof]
        for i, p in enumerate(proofs):
            if not isinstance(p, dict):
                continue
            proof_ctx = f'{ctx}.proof[{i}]' if len(proofs) > 1 else f'{ctx}.proof'
            check_proof_graphs(p, proof_ctx)

    # Root level
    scan_proofs(data, 'root')

    # Scene and step level
    scenes = data.get('scenes', [data] if 'elements' in data else [])
    for si, scene in enumerate(scenes):
        scan_proofs(scene, f'scenes[{si}]')
        for sti, step in enumerate(scene.get('steps', []) or []):
            scan_proofs(step, f'scenes[{si}].steps[{sti}]')

    return warnings, graph_count


# ---- Main ----

# ---- Glossary checks (issue #665) ----

GLOSSARY_MARKER_RE = re.compile(r'\{\{glossary:([^{}|]+?)(?:\|([^{}]+?))?\}\}')

# Everywhere the app leaves a marker as literal text — the full protected-
# region list of PROTECTED_RE in src/glossary-core.ts, kept in the same order:
# fenced code (closed by a same-length run, or running to the end), indented
# code after a blank line, display math, code spans, inline math, inline links
# and images (URL with one level of balanced parens), reference-style links,
# link reference definitions, raw HTML tags (quote-aware) and bare URLs.
_GLOSSARY_LITERAL_RE = re.compile(
    r'^[ ]{0,3}(`{3,}|~{3,})[^\n]*(?:\n[\s\S]*?(?:\n[ ]{0,3}\1[ \t]*$|\Z)|\Z)'
    r'|(?<![^\n]\n)^(?: {4}|\t)[^\n]*(?:\n(?:(?: {4}|\t)[^\n]*|[ \t]*(?=\n)))*'
    r'|\$\$[\s\S]+?\$\$'
    r'|(`+)(?!`)[\s\S]*?(?<!`)\2(?!`)'
    r'|\$[^$\n]+\$'
    r'|!?\[[^\]]*\]\((?:[^()]|\([^()]*\))*\)'
    r'|!?\[[^\]]*\]\[[^\]]*\]'
    r'|^[ \t]*\[[^\]]+\]:[^\n]*'
    r'|<[a-zA-Z/!](?:[^>"\']|"[^"]*"|\'[^\']*\')*>'
    r'|(?:https?://|www\.)[^\s<>]+',
    re.MULTILINE,
)


def _rendered_markers(text):
    """Markers the app would actually link: not inside code or math."""
    return GLOSSARY_MARKER_RE.finditer(_GLOSSARY_LITERAL_RE.sub(lambda m: ' ' * len(m.group(0)), text))
DOMAINS_DIR = Path(__file__).resolve().parent.parent / 'static' / 'domains'


def sanitize_glossary(raw):
    """Mirror of sanitizeGlossary in src/glossary-core.ts: keep only object
    entries, string term/markdown/prompt, and string-only aliases. Glossaries
    are raw lesson and docs.json content, so a malformed entry must be
    reported, never crash the validator."""
    out = {}
    if not isinstance(raw, dict):
        return out
    for key, entry in raw.items():
        if not isinstance(key, str) or not key.strip() or not isinstance(entry, dict):
            continue
        clean = {k: entry[k] for k in ('term', 'markdown', 'prompt') if isinstance(entry.get(k), str)}
        if isinstance(entry.get('aliases'), list):
            clean['aliases'] = [a for a in entry['aliases'] if isinstance(a, str)]
        out[key] = clean
    return out


def _domain_glossaries(data, domains_dir=DOMAINS_DIR):
    """(name, sanitized glossary) for each imported domain, in import order."""
    for name in data.get('import', []) or []:
        if not isinstance(name, str) or not re.fullmatch(r'[A-Za-z0-9_\-]+', name):
            continue
        docs = domains_dir / name / 'docs.json'
        try:
            docs_data = json.loads(docs.read_text())
        except (OSError, ValueError):
            continue
        if isinstance(docs_data, dict):
            yield name, sanitize_glossary(docs_data.get('glossary'))


def load_glossary(data, domains_dir=DOMAINS_DIR):
    """The glossary the app builds for this file: each imported domain's
    docs.json `glossary`, in import order, under the file's own `glossary`."""
    merged = {}
    for _name, g in _domain_glossaries(data, domains_dir):
        merged.update(g)
    merged.update(sanitize_glossary(data.get('glossary')))
    return merged


def resolve_glossary_key(glossary, raw):
    """Mirror of resolveGlossaryKey in src/glossary-core.ts."""
    name = raw.strip()
    if name in glossary:
        return name
    lower = name.lower()
    for key, entry in glossary.items():
        names = [key]
        if isinstance(entry, dict):
            aliases = entry.get('aliases')
            names += [entry.get('term')] + (aliases if isinstance(aliases, list) else [])
        if any(isinstance(n, str) and n.lower() == lower for n in names):
            return key
    return None


def _iter_strings(obj, path=''):
    if isinstance(obj, str):
        yield path, obj
    elif isinstance(obj, dict):
        # Glossary definitions are rendered too, so their markers are checked.
        for k, v in obj.items():
            yield from _iter_strings(v, f'{path}.{k}' if path else k)
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            yield from _iter_strings(v, f'{path}[{i}]')


def check_annotation_concepts(data):
    """A code annotation's concepts should name this lesson's knowledgeGraph concepts. Ids are shared across
    lessons (another lesson's concept resolves in the app's merged graph), so an unknown one warns, not errors."""
    warnings = []
    kg = data.get('knowledgeGraph') if isinstance(data.get('knowledgeGraph'), dict) else {}
    ids = {c.get('id') for c in kg.get('concepts', []) if isinstance(c, dict)}
    for i, f in enumerate(data.get('codeFiles') or []):
        for j, a in enumerate((f or {}).get('annotations') or []):
            c = a.get('concepts') if isinstance(a, dict) else None
            if not isinstance(c, dict):
                continue
            for cid in [c.get('main'), *(c.get('related') or [])]:
                if cid not in ids:
                    warnings.append(f'codeFiles[{i}].annotations[{j}].concepts: {cid!r} is not a concept of this '
                                    f'lesson\'s knowledgeGraph (fine only if another lesson defines it)')
    return warnings


def check_glossary(data, domains_dir=DOMAINS_DIR):
    """Every explicit {{glossary:KEY}} marker must resolve to an entry; an
    entry without a definition, or a key markdown would mangle, warns."""
    errors, warnings = [], []
    glossary = load_glossary(data, domains_dir)
    # Definitions an imported domain contributes are rendered in tooltips too,
    # so check their markers — except where the file's own entry replaces them.
    own_keys = set(sanitize_glossary(data.get('glossary')))
    sources = [('', data)]
    shown = {}
    for name, g in _domain_glossaries(data, domains_dir):
        for key, entry in g.items():
            if key not in own_keys:
                shown[key] = (name, entry)
    for key, (name, entry) in shown.items():
        sources.append((f'domains/{name}/docs.json:glossary.{key}', entry))
    checked = 0
    for prefix, obj in sources:
        for path, text in _iter_strings(obj):
            for m in _rendered_markers(text):
                checked += 1
                if resolve_glossary_key(glossary, m.group(1)) is None:
                    where = f'{prefix}.{path}' if prefix and path else (prefix or path)
                    errors.append(f'{where}: {m.group(0)} has no glossary entry')
    own = data.get('glossary')
    if isinstance(own, dict):
        for key, entry in own.items():
            if not isinstance(entry, dict):
                warnings.append(f'glossary.{key}: not an object — the entry is ignored')
                continue
            if '_' in key:
                warnings.append(f'glossary.{key}: underscore in key — markdown may read it as emphasis')
            if 'aliases' in entry and not (isinstance(entry['aliases'], list)
                                           and all(isinstance(a, str) for a in entry['aliases'])):
                warnings.append(f'glossary.{key}.aliases: must be a list of strings — non-strings are ignored')
            if not entry.get('markdown'):
                warnings.append(f'glossary.{key}: no markdown definition')
    # The same content warnings for domain entries this file shows unchanged.
    # They are already sanitised, so only the content checks apply.
    for key, (name, entry) in shown.items():
        where = f'domains/{name}/docs.json:glossary.{key}'
        if '_' in key:
            warnings.append(f'{where}: underscore in key — markdown may read it as emphasis')
        if not entry.get('markdown'):
            warnings.append(f'{where}: no markdown definition')
    return errors, warnings, checked


# Intents the Derivations menu knows by name (src/code-derivations.ts DERIVATION_INTENTS; a test keeps the two in step).
# Others are accepted (the schema allows any kebab-case value) and shown under their own name, so an unknown one warns.
KNOWN_DERIVATION_INTENTS = ('optimize', 'simplify', 'refactor', 'generalize', 'alternative', 'fix')
_TOP_DEF = re.compile(r'^(?:async\s+)?(?:def|function|class)\s+([A-Za-z_]\w*)')


def _top_level_functions(source):
    """Top-level def/function/class names, as Alternatives and derivations find them (src/code-alternatives.ts)."""
    return {m.group(1) for m in (_TOP_DEF.match(line) for line in (source or '').split('\n')) if m}


def check_code_derivations(data):
    """codeDerivations: unique ids, both ends naming real code, unique step ids, leaps with an insight, and concepts
    that the lesson's knowledgeGraph knows. The graph may branch and cycle; only a self-loop is an error.
    Returns (errors, warnings, count)."""
    errors, warnings = [], []
    derivations = data.get('codeDerivations')
    if derivations is None:
        return errors, warnings, 0
    if not isinstance(derivations, list):
        return ['codeDerivations: must be an array'], warnings, 0
    files = {f.get('id'): f for f in data.get('codeFiles') or [] if isinstance(f, dict)}
    kg = data.get('knowledgeGraph') if isinstance(data.get('knowledgeGraph'), dict) else {}
    concept_ids = {c.get('id') for c in kg.get('concepts', []) if isinstance(c, dict)}
    seen = set()
    for i, d in enumerate(derivations):
        where = f'codeDerivations[{i}]'
        if not isinstance(d, dict):
            errors.append(f'{where}: must be an object')
            continue
        did = d.get('id')
        if not isinstance(did, str) or not did:
            errors.append(f'{where}: missing id')
        elif did in seen:
            errors.append(f'{where}: duplicate id {did!r}')
        else:
            seen.add(did)
            where = f'codeDerivations[{i}] ({did})'
        ends = {}
        for end in ('from', 'to'):
            ref = d.get(end)
            if not isinstance(ref, dict) or not isinstance(ref.get('file'), str):
                errors.append(f'{where}.{end}: must name a code file ({{"file": ..., "function": ...}})')
                continue
            f = files.get(ref['file'])
            if f is None:
                errors.append(f'{where}.{end}: no codeFiles entry with id {ref["file"]!r}')
                continue
            fn = ref.get('function')
            if fn is not None and fn not in _top_level_functions(f.get('source')):
                errors.append(f'{where}.{end}: {ref["file"]!r} has no top-level function {fn!r}')
                continue
            ends[end] = (ref['file'], fn)
        if len(ends) == 2 and ends['from'] == ends['to']:
            errors.append(f'{where}: from and to are the same implementation')
        intent = d.get('intent')
        if not isinstance(intent, str) or not re.fullmatch(r'[a-z][a-z0-9-]*', intent):
            errors.append(f'{where}.intent: must be a kebab-case word, got {intent!r}')
        elif intent not in KNOWN_DERIVATION_INTENTS:
            warnings.append(f'{where}.intent: {intent!r} is not one of {", ".join(KNOWN_DERIVATION_INTENTS)} '
                            '(accepted, and shown under its own name)')
        steps = d.get('steps')
        if not isinstance(steps, list) or not steps:
            errors.append(f'{where}.steps: needs at least one step')
            steps = []
        step_ids = set()
        for j, s in enumerate(steps):
            sw = f'{where}.steps[{j}]'
            if not isinstance(s, dict):
                errors.append(f'{sw}: must be an object')
                continue
            sid = s.get('id')
            if not isinstance(sid, str) or not sid:
                errors.append(f'{sw}: missing id')
            elif sid in step_ids:
                errors.append(f'{sw}: duplicate step id {sid!r}')
            else:
                step_ids.add(sid)
            if not isinstance(s.get('title'), str) or not s['title']:
                errors.append(f'{sw}: missing title')
            if 'code' in s and not isinstance(s['code'], str):
                errors.append(f'{sw}.code: must be a string (the implementation after this step)')
            if 'leap' in s:
                leap = s['leap']
                if not isinstance(leap, dict) or not isinstance(leap.get('insight'), str) or not leap['insight'].strip():
                    errors.append(f'{sw}.leap: a leap must state its insight')
        for cid in d.get('concepts') or []:
            if cid not in concept_ids:
                warnings.append(f'{where}.concepts: {cid!r} is not a concept of this lesson\'s knowledgeGraph '
                                '(fine only if another lesson defines it)')
    return errors, warnings, len(derivations)


def validate_file(path, fix=False):
    """Run all content checks on a single file. Returns (errors, warnings, fixes, stats)."""
    try:
        with open(path) as f:
            data = json.load(f)
    except json.JSONDecodeError as e:
        return [f'Invalid JSON: {e}'], [], [], {}

    errors = []
    warnings = []
    fixes = []
    stats = {}

    # Expression safety
    expr_errors, expr_fixes, expr_count = check_expressions(data)
    errors.extend(expr_errors)
    fixes.extend(expr_fixes)
    stats['expressions'] = (expr_count, len(expr_errors), len(expr_fixes))

    # Remove targets
    rm_errors, rm_count = check_remove_targets(data)
    errors.extend(rm_errors)
    stats['remove_targets'] = (rm_count, len(rm_errors))

    # Slider refs
    sl_warnings, sl_count = check_slider_refs(data)
    warnings.extend(sl_warnings)
    stats['slider_refs'] = (sl_count, len(sl_warnings))

    # Proofs
    proof_errors, proof_warnings, proof_count, proof_step_count = check_proofs(data)
    errors.extend(proof_errors)
    warnings.extend(proof_warnings)
    stats['proofs'] = (proof_count, proof_step_count, len(proof_errors), len(proof_warnings))

    # Stable ids
    id_errs, id_count = check_ids(data)
    errors.extend(id_errs)
    stats['ids'] = (id_count, len(id_errs))

    # Tensors
    tensor_errors, tensor_warnings = check_tensors(data)
    errors.extend(tensor_errors)
    warnings.extend(tensor_warnings)
    stats['tensors'] = (len(tensor_errors), len(tensor_warnings))

    # Camera
    cam_warnings = check_camera(data)
    warnings.extend(cam_warnings)
    stats['camera'] = len(cam_warnings)

    # Overlays
    ov_warnings, ov_count = check_overlays(data)
    warnings.extend(ov_warnings)
    stats['overlays'] = (ov_count, len(ov_warnings))

    # Semantic graphs
    sg_warnings, sg_count = check_semantic_graphs(data)
    warnings.extend(sg_warnings)
    stats['semantic_graphs'] = (sg_count, len(sg_warnings))

    # Glossary
    gl_errors, gl_warnings, gl_count = check_glossary(data)
    errors.extend(gl_errors)
    warnings.extend(gl_warnings)
    stats['glossary'] = (gl_count, len(gl_errors), len(gl_warnings))

    # Code annotations' Knowledge Graph concepts
    warnings.extend(check_annotation_concepts(data))

    # Code derivations
    dv_errors, dv_warnings, _ = check_code_derivations(data)
    errors.extend(dv_errors)
    warnings.extend(dv_warnings)

    # Apply fixes if requested
    if fix and fixes:
        text = path.read_text()
        for fix_path, old, new in fixes:
            text = text.replace(json.dumps(old), json.dumps(new))
        path.write_text(text)

    return errors, warnings, fixes, stats


def print_report(path, errors, warnings, fixes, stats, errors_only=False):
    """Print a formatted validation report."""
    ec, ee, ef = stats.get('expressions', (0, 0, 0))
    rc, re_ = stats.get('remove_targets', (0, 0))
    sc, sw = stats.get('slider_refs', (0, 0))
    pc, psc, pe, pw = stats.get('proofs', (0, 0, 0, 0))
    cw = stats.get('camera', 0)
    te, tw = stats.get('tensors', (0, 0))
    oc, ow = stats.get('overlays', (0, 0))
    gc, gw = stats.get('semantic_graphs', (0, 0))
    lc, le, lw = stats.get('glossary', (0, 0, 0))

    def status(errs, warns=0):
        if errs:
            return f'FAIL ({errs} error{"s" if errs != 1 else ""})'
        if warns:
            return f'WARN ({warns} warning{"s" if warns != 1 else ""})'
        return 'PASS'

    total_errors = len(errors)
    total_warnings = len(warnings)

    # In errors-only mode, skip files that pass cleanly
    if errors_only and total_errors == 0 and not fixes:
        return True

    print(f'\nValidated: {path}')
    print(f'  Expressions: {status(ee)} ({ec} checked, {ef} auto-fixable)')
    print(f'  Remove IDs:  {status(re_)} ({rc} checked)')
    print(f'  Slider refs: {status(0, sw)} ({sc} checked)')
    ic, ie = stats.get('ids', (0, 0))
    print(f'  Stable IDs:  {status(ie)} ({ic} checked)')
    if ie:
        print(f'               fix: ./run.sh scripts/backfill_lesson_ids.py --write {path}')
    if pc > 0:
        print(f'  Proofs:      {status(pe, pw)} ({pc} proof{"s" if pc != 1 else ""}, {psc} steps)')
    else:
        print(f'  Proofs:      N/A')
    if te or tw:
        print(f'  Tensors:     {status(te, tw)}')
    print(f'  Camera:      {status(0, cw)}')
    print(f'  Overlays:    {status(0, ow)} ({oc} checked)')
    if gc > 0:
        print(f'  Graphs:      {status(0, gw)} ({gc} checked)')
    if lc or le or lw:
        print(f'  Glossary:    {status(le, lw)} ({lc} marker{"s" if lc != 1 else ""} checked)')

    if fixes:
        print(f'\n  ⚠️  Auto-fixable ({len(fixes)}):')
        for fix_path, old, new in fixes[:10]:
            print(f'    {fix_path}: {old[:40]} → {new[:40]}')
        if len(fixes) > 10:
            print(f'    ... and {len(fixes) - 10} more')
        print(f'\n  Run: ./run.sh scripts/validate_content.py --fix {path}')

    if errors:
        print(f'\n  Errors ({total_errors}):')
        for e in errors[:20]:
            print(f'    ❌ {e}')

    if warnings:
        print(f'\n  ⚠️  Warnings ({total_warnings}):')
        for w in warnings[:20]:
            print(f'    ⚠️  {w}')

    if total_errors:
        print(f'\n  Result: INVALID ({total_errors} error{"s" if total_errors != 1 else ""}, {total_warnings} warning{"s" if total_warnings != 1 else ""})')
    elif total_warnings:
        print(f'\n  Result: VALID ({total_warnings} warning{"s" if total_warnings != 1 else ""})')
    else:
        print(f'\n  Result: VALID')

    return total_errors == 0


def main():
    parser = argparse.ArgumentParser(description='Deep content validation for AlgeBench scene files')
    parser.add_argument('files', nargs='*', type=Path, help='Scene JSON files to validate')
    parser.add_argument('--fix', action='store_true', help='Auto-fix expression issues in place')
    parser.add_argument('-e', '--errors-only', action='store_true', help='Only show files with errors (suppress passing files)')
    args = parser.parse_args()

    if not args.files:
        parser.print_help()
        sys.exit(0)

    failed = 0
    for path in args.files:
        if not path.exists():
            print(f'⏭️  {path} (not found)')
            continue

        errors, warnings, fixes, stats = validate_file(path, fix=args.fix)
        passed = print_report(path, errors, warnings, fixes, stats, errors_only=args.errors_only)
        if not passed:
            failed += 1

    print()
    if failed:
        print(f'❌ {failed} file(s) have errors.')
        sys.exit(1)
    elif not args.errors_only:
        print(f'✅ All {len(args.files)} file(s) pass content checks.')
        sys.exit(0)


if __name__ == '__main__':
    main()
