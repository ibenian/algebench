r"""A line-oriented DSPy adapter — no escape layer, so backslashes survive.

WHY THIS EXISTS
---------------
Every DSPy adapter that ships today carries structured field values as **JSON**.
``ChatAdapter`` looks like it doesn't — its ``[[ ## field ## ]]`` markers are
plain text — but the marker only wraps the field; the *value* still goes through
``json_repair.loads`` for any annotation that is not exactly ``str``. So a
``list[str]`` is JSON. A pydantic model is JSON. ``JSONAdapter`` and
``BAMLAdapter`` (which subclasses it) are JSON by construction.

That is fatal for LaTeX, because **JSON string escaping and LaTeX both use
backslash**, and five letters collide::

    \b  \f  \n  \r  \t   ->   \beta  \frac  \neq  \right  \theta  \times  \tau

A model that writes ``"\right"`` instead of ``"\\right"`` produces *valid* JSON
that decodes to a carriage return followed by ``ight`` — which then parses as the
implicit product ``i·g·h·t``. Nothing errors. The expression is still
well-formed, merely different, and it reaches the reader wearing whatever
confidence badge the pipeline computed. Observed in production: ``(x + b/2a)^2``
silently became ``(x + b/2a · i · g · h · t)^2``.

The model is not at fault in any fixable way — measured over a full response it
escapes correctly 90/90 times. It is a rare sampling slip on a task the model
already performs correctly, which is why it cannot be prompted away and why
repair is guesswork (``\r`` + ``ight`` is a legitimate reading of those bytes).

THE FIX IS TO REMOVE THE TASK
-----------------------------
This adapter's wire format has **no escape sequences at all**. A value is
"everything after ``key: `` to end of line", taken literally, so there is nothing
for the model to get right and nothing it can get wrong::

    [[ ## steps ## ]]
    change_type: rewrite
    operation: Divide both sides by $a$
    expr_latex: x^{2} + \frac{b}{a} \cdot x = -\frac{c}{a}
    justification: Make the leading coefficient 1.

    change_type: solve
    operation: Take the square root
    expr_latex: x + \frac{b}{2a} = \pm\sqrt{\frac{b^2-4ac}{4a^2}}
    justification: Both roots are kept.

This is the RFC 822 shape — email/HTTP headers, Debian ``deb822`` control files,
GNU recutils recfiles — not a new invention. Two properties earn their keep:

* **Split on the FIRST colon only**, so a colon inside a value is safe
  (``operation: Note: divide by a``). This is what disqualified YAML, whose
  plain scalars reject it outright.
* **No metacharacters**, so no leading character is reserved. YAML silently
  turns ``{x}`` into a mapping; JSON silently turns ``\right`` into a control
  character; ``configparser`` chokes on ``%``. None of that can happen here.

WHAT IT CANNOT CARRY, AND WHY THAT IS SAFE
------------------------------------------
A value cannot contain a newline — that is exactly what buys the escape-free
property. Verified against every saved proof in this repo: 366/366 values across
``expr_latex`` / ``operation`` / ``justification`` contain no CR or LF, and LaTeX
has no use for one (its line break is ``\\``; a literal newline is whitespace).

Anything the format cannot carry **raises**, never truncates. Silent truncation
would be the same class of bug in new clothes — and it is what DSPy's own
``XMLAdapter`` currently does when a value contains its closing tag
(stanfordnlp/dspy#10102).

SUPPORTED TYPES
---------------
==========================  =============================================
annotation                  wire form
==========================  =============================================
``str`` / ``int`` / …       the value, on the marker's own lines
``Literal[...]`` / Enum     the member, verbatim
``list[str]``               one item per line
``BaseModel``               one ``field: value`` block
``list[BaseModel]``         repeated blocks, separated by a blank line
==========================  =============================================

Deeper nesting is deliberately **rejected at format time** rather than silently
mis-rendered: a line format cannot express it, and pretending otherwise is how
formats acquire escape rules. Signatures needing that should use ``JSONAdapter``.

Nothing here is AlgeBench-specific; it is written to be proposable upstream.
Subclasses can retune the dialect via the class attributes without touching the
parsing logic.
"""

from __future__ import annotations

import enum
import re
import types
from functools import lru_cache
from typing import Any, Literal, Type, Union, get_args, get_origin

from pydantic import BaseModel

from dspy.adapters.chat_adapter import ChatAdapter, field_header_pattern
from dspy.adapters.utils import parse_value
from dspy.signatures.signature import Signature
from dspy.utils.exceptions import AdapterParseError


#: The format hints the prompt writes under a list field (``describe``). A model sometimes copies one back into its
#: answer; such a line is the prompt's own text, never content, so parsing drops it (only these exact hints).
LIST_HINTS = ("# one block per item, blank line between blocks; with no items, write nothing under it:",
              "# one item per line; with no items, write nothing under it")


def _drop_echoed_hints(text: str) -> str:
    return "\n".join(line for line in text.split("\n") if line.strip() not in LIST_HINTS)


class LineFormatError(ValueError):
    """A value the line format cannot represent, or malformed model output.

    Always raised — never silently repaired or truncated. A refinement loop can
    turn this into a targeted retry, which is the honest response to output we
    know is wrong.
    """


# --------------------------------------------------------------------------- #
# type inspection (pure functions on annotations — no adapter state involved)
# --------------------------------------------------------------------------- #

def _is_model(a: Any) -> bool:
    return isinstance(a, type) and issubclass(a, BaseModel)


def _unwrap_optional(a: Any) -> Any:
    """``Optional[T]`` / ``T | None`` -> ``T``; anything else unchanged.

    BOTH spellings, deliberately. ``Optional[T]`` has ``get_origin`` of
    ``typing.Union``, but PEP 604's ``T | None`` has ``types.UnionType`` — a
    different object. Checking only the former left ``M | None`` unwrapped, so
    ``_is_leaf`` called it a scalar and it would have been ``str()``-ed into the
    line as garbage (Copilot, #522).
    """
    if get_origin(a) in (Union, types.UnionType):
        rest = [x for x in get_args(a) if x is not type(None)]
        if len(rest) == 1:
            return rest[0]
    return a


def _list_item_type(a: Any) -> Any | None:
    """Item type for ``list[T]``, else None."""
    a = _unwrap_optional(a)
    if get_origin(a) is list:
        args = get_args(a)
        return args[0] if args else str
    return None


@lru_cache(maxsize=1)
def _media_base() -> type | None:
    """DSPy's media/tool base class — ``Type`` in 3.x, ``BaseType`` in 2.6.

    Renamed in DSPy 3.0 (``dspy.adapters.types.BaseType`` -> ``.Type``). Probing
    only ONE spelling is not a cosmetic miss: :func:`_is_special` would return
    False for every media type on the other version, ``Image`` would then pass
    the leaf test, and an image output field would render as ``url: …`` — text
    where the provider expects an image part. That is the silent-corruption
    class this whole adapter exists to remove, so both names are tried.
    """
    from dspy.adapters import types as t
    return getattr(t, "Type", None) or getattr(t, "BaseType", None)


def _is_special(a: Any) -> bool:
    """True for DSPy's media/tool types (Image, Audio, History, ToolCalls, …).

    They serialise into multimodal message content blocks, not text, so the line
    format cannot carry them as OUTPUT fields.
    """
    try:
        base = _media_base()
    except Exception:                       # a DSPy without the types package
        return False
    return base is not None and isinstance(a, type) and issubclass(a, base)


#: Collection types this format cannot express, in BOTH spellings. ``get_origin``
#: alone is not enough: it returns the container for a *parameterised* generic
#: (``dict[str, str]`` -> ``dict``) but ``None`` for a BARE one (``dict``), so a
#: bare-``dict`` annotation passed the old check as a scalar. That mattered most
#: exactly where it was least visible — ``list[dict]`` is checked by its ITEM
#: type, so an unparameterised ``dict`` item made the whole field look
#: expressible, and each item would have been ``str()``-ed onto a line as a
#: Python repr (#543).
_COLLECTIONS = (list, dict, set, tuple, frozenset)


def _unquote(value: str) -> str:
    """Drop ONE matched pair of surrounding quotes the model added itself.

    A quote here is never data — it is imitation. Field descriptions write their
    examples in quotes ("e.g. 'Cross Product: $\\vec{a}$'"), and the model copies
    the quotes into the value, so a point label rendered on screen as `'P_b'`,
    apostrophes and all. Nothing asks for quotes and nothing downstream strips
    them, so they reach the reader.

    Deliberately narrow, because this adapter's whole purpose is to leave values
    alone. Only when BOTH ends are the same quote character, there is something
    between them, and that something contains no occurrence of the same
    character — so `"it's fine"` loses its double quotes and keeps the
    apostrophe, `''` (LaTeX's closing double quote) is left alone, and
    `'a' and 'b'` is not silently reduced to `a' and 'b`.
    """
    text = value.strip()
    if len(text) < 3 or text[0] not in "\"'" or text[-1] != text[0]:
        return value
    inner = text[1:-1]
    return inner if text[0] not in inner else value


def _is_leaf(a: Any) -> bool:
    """True if ``a`` renders as a single line (not a model, not a collection)."""
    a = _unwrap_optional(a)
    if _is_model(a):
        return False
    if get_origin(a) in _COLLECTIONS:        # dict[str, str], list[int], …
        return False
    return not (isinstance(a, type) and issubclass(a, _COLLECTIONS))  # bare dict, set, …


def _is_multiline(info: Any) -> bool:
    """A model field declared ``Field(json_schema_extra={"multiline": True})``: a value that may span lines (code,
    a paragraph), so inside a list item it is written under its own marker instead of as a ``key: value`` line."""
    extra = getattr(info, "json_schema_extra", None)
    return isinstance(extra, dict) and bool(extra.get("multiline"))


def _part_kind(info: Any) -> str:
    """How one field of a list item is written: ``line`` (a ``key: value`` line), or under its own marker as
    ``text`` (multi-line), ``list`` (plain values), ``models`` (a list of blocks) or ``model`` (one block)."""
    a = _unwrap_optional(getattr(info, "annotation", None))
    item = _list_item_type(a)
    if item is not None:
        return "models" if _is_model(item) else "list"
    if _is_model(a):
        return "model"
    return "text" if _is_multiline(info) else "line"


def _has_parts(model: Any) -> bool:
    """True when ``model`` needs part markers: one of its fields is not a ``key: value`` line."""
    return _is_model(model) and any(_part_kind(f) != "line" for f in model.model_fields.values())


def _parts_model(annotation: Any) -> tuple[Any, bool] | None:
    """``(model, is_list)`` for an output field written with part markers (a model with parts, or a list of
    them), else None."""
    item = _list_item_type(annotation)
    model = item if item is not None else _unwrap_optional(annotation)
    return (model, item is not None) if _has_parts(model) else None


# --------------------------------------------------------------------------- #
# the adapter
# --------------------------------------------------------------------------- #

class LineAdapter(ChatAdapter):
    r"""``ChatAdapter`` field markers, but values are LINES, never JSON.

    Subclasses ``ChatAdapter`` to reuse its message assembly and marker framing —
    the markers are safe; it is the per-field JSON that is not. Only the three
    methods that decide a field's *shape* are overridden.

    The codec is exposed as methods (``render_value`` / ``parse_field``) rather
    than module functions so a subclass can retune the dialect — change
    :attr:`KEY_SEP`, or override a single hook — without reimplementing the walk.

    THE SILENT FALLBACK IS OFF (issue #527)
    ---------------------------------------
    ``ChatAdapter.__call__`` catches *any* exception and silently re-runs the
    whole prediction through ``JSONAdapter``, logging nothing. For this adapter
    that fallback is not a safety net but a trapdoor: it costs a second,
    unlogged LM call and — the part that matters — hands the field values back
    to the JSON escape layer this class exists to remove, so the very corruption
    being prevented returns by the back door with no trace. It fooled the author
    once during development.

    DSPy 3.x added ``use_json_adapter_fallback``, so it can simply be refused;
    :attr:`SILENT_JSON_FALLBACK` is that switch. A parse failure now RAISES —
    consistent with every other refusal here, and the honest signal for a
    refinement loop to retry with feedback (``refine.py``). A signature this
    format genuinely cannot express should be given ``JSONAdapter`` explicitly
    rather than discovered by silent degradation at runtime.
    """

    #: Whether to allow ``ChatAdapter``'s unlogged JSONAdapter retry. OFF: see
    #: the class docstring. Requires DSPy >= 3.0 (2.6 has no such parameter, and
    #: constructing this class against it raises — loudly, which is the point).
    SILENT_JSON_FALLBACK: bool = False

    #: Separator between a key and its value. Also what ``parse`` splits on.
    KEY_SEP: str = ": "
    #: Characters a value may never contain (they would break the line framing).
    FORBIDDEN_IN_VALUE: tuple[str, ...] = ("\n", "\r")
    #: A key must be a bare identifier, so prose before a colon is not mistaken
    #: for one — this is what makes tolerating indentation safe.
    KEY_PATTERN: re.Pattern = re.compile(r"^([A-Za-z_][A-Za-z0-9_]*): ?(.*)$")
    #: Splits repeated ``list[BaseModel]`` blocks.
    BLOCK_SPLIT: re.Pattern = re.compile(r"\n\s*\n")
    #: A marker inside a field, on a line of its own. In a list: ``[[ ## steps[0] ## ]]`` starts item 0,
    #: ``[[ ## steps[0].code ## ]]`` one of its parts, ``[[ ## steps[0].draw[1] ## ]]`` an item of a list part.
    #: In a single object the item index is left out: ``[[ ## plan.code ## ]]``, ``[[ ## plan.marks[1] ## ]]``.
    #: ``ChatAdapter``'s own field pattern is ``\w+`` only, so these are never taken for a top-level field.
    PART_MARKER: re.Pattern = re.compile(r"^\[\[ ## (\w+)(?:\[(\d+)\])?(?:\.(\w+)(?:\[(\d+)\])?)? ## \]\]$")

    def part_marker(self, line: str) -> re.Match | None:
        m = self.PART_MARKER.match(line.strip())
        return m if m and (m.group(2) is not None or m.group(3) is not None) else None

    def __init__(self, *args, **kwargs):
        kwargs.setdefault("use_json_adapter_fallback", self.SILENT_JSON_FALLBACK)
        super().__init__(*args, **kwargs)

    # ---------------------------------------------------------------- scalars

    def scalar_str(self, value: Any) -> str:
        """Render a leaf. Enums render as their value, not ``Enum.NAME``."""
        if isinstance(value, enum.Enum):
            value = value.value
        return "" if value is None else str(value)

    def check_value(self, field: str, text: str) -> str:
        """Reject a value the line framing cannot carry."""
        if any(c in text for c in self.FORBIDDEN_IN_VALUE):
            raise LineFormatError(
                f"{field!r} contains a newline, which the line format cannot "
                f"carry. Keep every value on one line.")
        return text

    # ---------------------------------------------------------------- render

    def check_model(self, model: Type[BaseModel], field: str, *, parts: bool = False) -> Type[BaseModel]:
        """Reject a model this format cannot express, LOUDLY and early.

        ``parts`` is the one place nesting is allowed: a top-level model field, or the items of a top-level
        ``list[BaseModel]`` field, written with part markers (:meth:`render_parts`). There a field may also be a
        list of plain values, a leaf-only model or a list of them, each under its own marker. Those nested models
        are checked without ``parts``.

        A block is a flat list of ``key: value`` lines, so a model field that is
        itself a model or a collection has nowhere to go. Without this check it
        would be ``str()``-ed into the line — ``steps: [DerivationStep(...)]`` —
        which renders, never parses back, and is precisely the silent-corruption
        class this adapter exists to remove. Flatten the nesting into the
        signature, or use ``JSONAdapter`` for that signature.
        """
        if _is_special(model):
            # DSPy's BaseType subclasses (Image, Audio, …) serialise into
            # multimodal message CONTENT BLOCKS, not text. ``Image`` in
            # particular has a single ``url: str`` field, so it passes the leaf
            # test and would render as ``url: …`` — text where the provider
            # expects an image part. Refuse rather than quietly break it.
            raise LineFormatError(
                f"{field}: {model.__name__} is a DSPy media/tool type that "
                f"serialises to message content, not text. It is supported as an "
                f"INPUT (this adapter does not touch inputs) but cannot be a "
                f"line-format output field.")
        bad = []
        for n, f in model.model_fields.items():
            if _is_leaf(f.annotation):
                continue
            a = _unwrap_optional(f.annotation)
            item = _list_item_type(a)
            nested = item if item is not None else a
            if parts and _is_model(nested):
                self.check_model(nested, f"{field}.{n}")
            elif not (parts and item is not None and _is_leaf(item)):
                bad.append(n)
        if bad:
            raise LineFormatError(
                f"{field}: {model.__name__} has non-leaf field(s) {bad} — the line "
                f"format is one level deep{' below a top-level object or list item' if parts else ''}. Lift them into the signature as their "
                f"own output fields, or use JSONAdapter for this signature.")
        return model

    def render_parts(self, head: str, model: BaseModel, *, opener: bool) -> str:
        """A model with parts: its ``key: value`` lines (after its own ``[[ ## head ## ]]`` marker when it is a
        list item, ``opener``), then each part that is not empty under a marker of its own. A multi-line part is
        written as it reads, with nothing escaped."""
        field = head
        self.check_model(type(model), field, parts=True)
        lines = [f"[[ ## {head} ## ]]"] if opener else []
        marked: list[str] = []
        for name, info in type(model).model_fields.items():
            value, kind = getattr(model, name), _part_kind(info)
            if kind == "line":
                lines.append(f"{name}{self.KEY_SEP}{self.check_value(name, self.scalar_str(value))}")
            elif kind == "text":
                text = self.scalar_str(value)
                if any(self.part_marker(ln) or field_header_pattern.fullmatch(ln.strip()) for ln in text.splitlines()):
                    raise LineFormatError(f"{head}.{name}: a line of the value reads as a marker")
                if text.strip():
                    marked += [f"[[ ## {head}.{name} ## ]]", text]
            elif kind == "list":
                items = [self.check_value(name, self.scalar_str(v)) for v in value or []]
                if any(not v.strip() for v in items):
                    raise LineFormatError(f"{head}.{name}: an empty list item cannot be represented")
                if items:
                    marked += [f"[[ ## {head}.{name} ## ]]", *items]
            elif kind == "models":
                for j, v in enumerate(value or []):
                    marked += [f"[[ ## {head}.{name}[{j}] ## ]]", self.render_model(v, f"{head}.{name}")]
            elif value is not None:
                marked += [f"[[ ## {head}.{name} ## ]]", self.render_model(value, f"{head}.{name}")]
        return "\n".join(lines + marked)

    def render_model(self, model: BaseModel, field: str = "") -> str:
        self.check_model(type(model), field or type(model).__name__)
        return "\n".join(
            f"{name}{self.KEY_SEP}"
            f"{self.check_value(name, self.scalar_str(getattr(model, name)))}"
            for name in type(model).model_fields)

    def render_value(self, field: str, value: Any, annotation: Any) -> str:
        """A field's value in line form. Raises if it cannot be represented."""
        self.check_annotation(field, annotation)
        item = _list_item_type(annotation)
        if item is not None:
            items = list(value or [])
            if _has_parts(item):
                return "\n".join(self.render_parts(f"{field}[{i}]", v, opener=True) for i, v in enumerate(items))
            if _is_model(item):
                return "\n\n".join(self.render_model(v, field) for v in items)
            out = []
            for v in items:
                text = self.check_value(field, self.scalar_str(v))
                if not text.strip():
                    # A blank line IS the absence of an item, so an empty string
                    # cannot be represented: ``['a', '', 'b']`` would read back
                    # as ``['a', 'b']``. Refuse rather than round-trip lossily.
                    raise LineFormatError(
                        f"{field}: an empty list item cannot be represented in "
                        f"the line format (a blank line means 'no item')")
                out.append(text)
            return "\n".join(out)
        if _has_parts(_unwrap_optional(annotation)) and isinstance(value, BaseModel):
            return self.render_parts(field, value, opener=False)
        if _is_model(_unwrap_optional(annotation)) and isinstance(value, BaseModel):
            return self.render_model(value, field)
        return self.check_value(field, self.scalar_str(value))

    # ----------------------------------------------------------------- parse

    def split_blocks(self, text: str, model: Type[BaseModel]) -> list[str]:
        """A repeated-model field's text -> one block of lines per item.

        A blank line is the documented separator and the one the prompt shows,
        but models run blocks together often enough that treating it as the ONLY
        separator is not viable. A key that REPEATS is unambiguous evidence the
        next item has begun — ``parse_block`` already rejects a key appearing
        twice within one block — so the split falls back to that.

        Without this, a run-together response raised ``duplicate key`` and every
        item was lost. For a caller that swallows parse failures (``propose_edit``
        returns "not an edit") the symptom is not an error but SILENCE: a valid
        request drops through to chat with nothing to show for it (#543).

        Lines that are not ``key: value`` at all are passed through untouched, so
        ``parse_block`` still raises on a value that spilled onto a second line.
        """
        blocks: list[str] = []
        current: list[str] = []
        seen: set[str] = set()

        def flush() -> None:
            if current:
                blocks.append("\n".join(current))
            current.clear()
            seen.clear()

        for chunk in self.BLOCK_SPLIT.split(text.strip()):
            for line in chunk.splitlines():
                if not line.strip():
                    continue
                m = self.KEY_PATTERN.match(line.strip())
                key = m.group(1) if m else None
                if key is not None and key in seen:
                    flush()                       # a repeat starts the next item
                if key is not None and key in model.model_fields:
                    seen.add(key)
                current.append(line)
            flush()                               # a blank line also ends an item
        return [b for b in blocks if b.strip()]

    def parse_block(self, block: str, model: Type[BaseModel], field: str) -> BaseModel:
        """One ``key: value`` block -> a model instance. Pydantic still validates."""
        self.check_model(model, field)
        data = self.parse_keys(block, model, field)
        if not data:
            raise LineFormatError(f"{field}: empty block")
        return model(**data)                 # pydantic validation is preserved

    def parse_keys(self, block: str, model: Type[BaseModel], field: str) -> dict[str, Any]:
        """The ``key: value`` lines of one block, as a dict of raw values."""
        data: dict[str, str] = {}
        for lineno, line in enumerate(block.splitlines(), 1):
            if not line.strip():
                continue
            # Leading indentation is TOLERATED: models mirror the indented
            # example in the prompt, and rejecting that made a well-formed
            # response fail — which the silent JSONAdapter fallback then hid.
            # What must fail is a line that is not ``key: value`` at all, i.e. a
            # value that spilled onto a second line; honouring it would silently
            # truncate the author's text. A spill worded like ``word: text`` is
            # caught either by KEY_PATTERN (prose has spaces) or by the
            # unknown-key check below.
            m = self.KEY_PATTERN.match(line.strip())
            if not m:
                raise LineFormatError(
                    f"{field}: line {lineno} is not 'key{self.KEY_SEP.strip()} "
                    f"value' — a value must not span lines: {line.strip()[:60]!r}")
            key, val = m.group(1), m.group(2)
            if key not in model.model_fields:
                raise LineFormatError(
                    f"{field}: line {lineno} has unknown key {key!r} "
                    f"(expected one of {sorted(model.model_fields)})")
            if key in data:
                raise LineFormatError(
                    f"{field}: duplicate key {key!r} in one block")
            if _part_kind(model.model_fields[key]) not in ("line", "text"):
                raise LineFormatError(
                    f"{field}: {key!r} is not a one-line value; it goes under its own "
                    f"[[ ## {field}.{key} ## ]] marker")
            data[key] = _unquote(val)
        return data

    def parse_items(self, field: str, text: str, model: Type[BaseModel], *, single: bool = False) -> list[BaseModel]:
        """A field written with part markers -> its items, in index order (one item when ``single``).

        In a list, ``[[ ## field[i] ## ]]`` opens item ``i`` and is followed by its ``key: value`` lines, and
        ``[[ ## field[i].part ## ]]`` (or ``.part[j]`` for an item of a list of blocks) opens one of its parts,
        which runs to the next marker. A ``single`` object has no item index: its ``key: value`` lines come first,
        then ``[[ ## field.part ## ]]``. A multi-line part is taken as written, less the blank lines at its ends.
        Anything out of place raises."""
        self.check_model(model, field, parts=True)
        keys: dict[int, list[str]] = {0: []} if single else {}
        parts: dict[tuple[int, str], dict[int | None, list[str]]] = {}
        order: list[int] = [0] if single else []
        target: list[str] | None = keys[0] if single else None
        for line in text.splitlines():
            m = self.part_marker(line)
            if not m:
                if target is None:
                    if line.strip():
                        raise LineFormatError(f"{field}: text before the first [[ ## {field}[0] ## ]] marker: {line.strip()[:60]!r}")
                    continue
                target.append(line)
                continue
            if m.group(1) != field:
                raise LineFormatError(f"{field}: marker for another field inside it: {line.strip()!r}")
            if single and m.group(2) is not None:
                raise LineFormatError(f"{field}: is one object, not a list; its parts are [[ ## {field}.part ## ]]: {line.strip()!r}")
            if not single and m.group(2) is None:
                raise LineFormatError(f"{field}: a part needs its item's number, [[ ## {field}[n].{m.group(3)} ## ]]: {line.strip()!r}")
            i, name, j = int(m.group(2) or 0), m.group(3), None if m.group(4) is None else int(m.group(4))
            at = field if single else f"{field}[{i}]"
            if i not in order:
                order.append(i)
            if name is None:
                if i in keys:
                    raise LineFormatError(f"{field}: item {i} appears more than once")
                target = keys[i] = []
                continue
            if name not in model.model_fields:
                raise LineFormatError(f"{at}: unknown part {name!r} (expected one of {sorted(model.model_fields)})")
            kind = _part_kind(model.model_fields[name])
            if j is not None and kind != "models":
                raise LineFormatError(f"{at}.{name}: only a list of blocks takes an index")
            slot = parts.setdefault((i, name), {})
            if j in slot or (slot and (j is None) != (None in slot)):
                raise LineFormatError(f"{at}.{name}{'' if j is None else f'[{j}]'}: given more than once")
            target = slot[j] = []
        items = []
        for i in sorted(order):
            head = field if single else f"{field}[{i}]"
            data = self.parse_keys("\n".join(keys.get(i, [])), model, head)
            for (at, name), slot in parts.items():
                if at != i:
                    continue
                where = f"{head}.{name}"
                if name in data:
                    raise LineFormatError(f"{where}: given both as a line and under a marker")
                info = model.model_fields[name]
                kind, a = _part_kind(info), _unwrap_optional(info.annotation)
                body = {j: "\n".join(lines) for j, lines in slot.items()}
                if kind in ("line", "text"):
                    lines = slot[None]
                    while lines and not lines[0].strip():
                        lines = lines[1:]
                    while lines and not lines[-1].strip():
                        lines = lines[:-1]
                    data[name] = "\n".join(lines)
                elif kind == "list":
                    data[name] = [parse_value(ln.strip(), _list_item_type(a)) for ln in slot[None] if ln.strip()]
                elif kind == "model":
                    data[name] = self.parse_block(body[None].strip(), a, where)
                elif None in body:
                    data[name] = [self.parse_block(b, _list_item_type(a), where) for b in self.split_blocks(body[None], _list_item_type(a))]
                else:
                    data[name] = [self.parse_block(body[j].strip(), _list_item_type(a), f"{where}[{j}]") for j in sorted(body)]
            if single and not data:
                raise LineFormatError(f"{field}: empty block")
            items.append(model(**data))
        return items

    def check_annotation(self, field: str, annotation: Any) -> Any:
        """Reject a field type this format cannot express — LOUDLY.

        Without this, an unsupported annotation falls through to DSPy's
        ``parse_value``, which means ``json_repair`` — silently reinstating the
        JSON escaping this adapter exists to remove. A ``dict`` field did exactly
        that, and a ``list[list[...]]`` was silently flattened.
        """
        inner = _unwrap_optional(annotation)
        item = _list_item_type(annotation)
        if item is not None:
            if not _is_model(item) and not _is_leaf(item):
                raise LineFormatError(
                    f"{field}: list[{getattr(item, '__name__', item)}] is nested "
                    f"beyond one level — the line format is one level deep. Use "
                    f"JSONAdapter for this signature.")
            return annotation
        if not _is_model(inner) and not _is_leaf(inner):
            raise LineFormatError(
                f"{field}: {annotation} is not expressible in the line format "
                f"(no mappings, sets or tuples). Use JSONAdapter for this "
                f"signature.")
        return annotation

    def parse_field(self, field: str, text: str, annotation: Any) -> Any:
        """A field's raw text -> a value of ``annotation``. Raises, never guesses."""
        self.check_annotation(field, annotation)
        item = _list_item_type(annotation)
        if item is not None:
            text = _drop_echoed_hints(text)
            # No items: nothing under the marker, as told; or the bare "[]" a model writes from habit, which can
            # only mean the empty list (an item is never written as brackets in this format).
            if text.strip() in ("", "[]"):
                return []
            if _has_parts(item):
                return self.parse_items(field, text, item)
            if _is_model(item):
                return [self.parse_block(b, item, field)
                        for b in self.split_blocks(text, item)]
            # Coerce each item to the declared type. Returning raw strings for a
            # ``list[int]`` would be a SILENT type error — the caller gets
            # ``['1', '2']`` where it declared ints, and pydantic never sees it
            # because the list is the field value, not a model.
            return [parse_value(ln.strip(), item)
                    for ln in text.splitlines() if ln.strip()]
        inner = _unwrap_optional(annotation)
        if _has_parts(inner):
            return self.parse_items(field, text, inner, single=True)[0]
        if _is_model(inner):
            return self.parse_block(text.strip(), inner, field)
        # Leaves keep DSPy's coercion (int/float/bool/Literal/Enum); ``str`` is
        # returned verbatim by ``parse_value``, which is exactly what we want.
        return parse_value(text.strip(), annotation)

    # ------------------------------------------------------- prompt assembly

    def describe_leaf(self, key: str, info: Any) -> str:
        """Prompt text for one leaf field inside a block.

        The description is NOT truncated, and a ``Literal``/Enum annotation has
        its allowed values enumerated. Both matter: the JSON-schema path the
        model used to see carried the full description and an ``enum`` list, so
        omitting them here is a regression that pushes the model toward guessing
        — it would know only the values that happen to appear in the signature's
        task docstring.
        """
        desc = getattr(info, "description", None) or key
        allowed = get_args(_unwrap_optional(getattr(info, "annotation", None)))
        origin = get_origin(_unwrap_optional(getattr(info, "annotation", None)))
        if origin is Literal and allowed:
            return f"{desc} — one of: " + " | ".join(str(a) for a in allowed)
        ann = _unwrap_optional(getattr(info, "annotation", None))
        if isinstance(ann, type) and issubclass(ann, enum.Enum):
            return f"{desc} — one of: " + " | ".join(str(m.value) for m in ann)
        return desc

    def describe_field(self, name: str, annotation: Any) -> str:
        """Prompt text for one output field.

        Derived from the annotation and the model's own field descriptions, so
        it cannot drift from what :meth:`parse_field` accepts.
        """
        def keys_of(model: Type[BaseModel]) -> str:
            self.check_model(model, name)
            return "\n".join(f"    {k}{self.KEY_SEP}<{self.describe_leaf(k, f)}>"
                             for k, f in model.model_fields.items())

        self.check_annotation(name, annotation)
        item = _list_item_type(annotation)
        if _has_parts(item):
            return self.describe_items(name, item)
        if item is not None and _is_model(item):
            return (f"[[ ## {name} ## ]]\n"
                    f"  {LIST_HINTS[0]}\n"
                    f"{keys_of(item)}")
        if item is not None:
            return f"[[ ## {name} ## ]]\n  {LIST_HINTS[1]}"
        inner = _unwrap_optional(annotation)
        if _has_parts(inner):
            return self.describe_items(name, inner, single=True)
        if _is_model(inner):
            return f"[[ ## {name} ## ]]\n{keys_of(inner)}"
        return f"[[ ## {name} ## ]]\n{{{name}}}"

    def describe_items(self, name: str, model: Type[BaseModel], *, single: bool = False) -> str:
        """Prompt text for a field written with part markers (:meth:`parse_items`)."""
        self.check_model(model, name, parts=True)
        fields = {k: (f, _part_kind(f)) for k, f in model.model_fields.items()}
        head = name if single else f"{name}[0]"
        lines = [f"    {k}{self.KEY_SEP}<{self.describe_leaf(k, f)}>" for k, (f, kind) in fields.items() if kind == "line"]
        out = ([f"[[ ## {name} ## ]]", f"  # one object: its one-line values first:", *lines,
                f"  # then its other parts, each under a marker of its own, on a line of its own. Leave a part's marker out when the part is empty."]
               if single else
               [f"[[ ## {name} ## ]]",
                f"  # one item after another, numbered from 0. An item starts with its marker on a line of its own, then its one-line values:",
                f"[[ ## {head} ## ]]", *lines,
                f"  # then the item's other parts, each under a marker of its own. Leave a part's marker out when the part is empty."])
        for k, (f, kind) in fields.items():
            a = _unwrap_optional(f.annotation)
            if kind == "text":
                out += [f"  # may span lines: plain text exactly as it should read, every line with its indentation, up to the next marker (no quotes, no escapes, no code fences):",
                        f"[[ ## {head}.{k} ## ]]", f"<{self.describe_leaf(k, f)}>"]
            elif kind == "list":
                out += [f"  # plain values, one per line:", f"[[ ## {head}.{k} ## ]]", f"<{self.describe_leaf(k, f)}>"]
            elif kind in ("models", "model"):
                sub = _list_item_type(a) if kind == "models" else a
                desc = getattr(f, "description", None) or k
                out += [f"  # {desc}" + (f" — one marker per item: {k}[0], {k}[1], …" if kind == "models" else ""),
                        f"[[ ## {head}.{k}{'[0]' if kind == 'models' else ''} ## ]]",
                        *(f"    {sk}{self.KEY_SEP}<{self.describe_leaf(sk, sf)}>" for sk, sf in sub.model_fields.items())]
        if not single:
            out.append(f"  # the next item starts at [[ ## {name}[1] ## ]]; with no items, write nothing under [[ ## {name} ## ]]")
        return "\n".join(out)

    # --------------------------------------------------------- Adapter hooks

    def marked_fields(self, signature: Type[Signature]) -> dict[str, bool]:
        """The output fields written with part markers, each with whether it is a list (else one object)."""
        found = {n: _parts_model(f.annotation) for n, f in signature.output_fields.items()}
        return {n: hit[1] for n, hit in found.items() if hit}

    def user_message_output_requirements(self, signature: Type[Signature]) -> str:
        """``ChatAdapter``'s reminder asks for each non-``str`` field "as a valid Python list[...]", which a model
        obeys with a Python literal. For a field in the indexed form that contradicts the format, so it is dropped."""
        text = super().user_message_output_requirements(signature)
        for name, is_list in self.marked_fields(signature).items():
            how = f"its items under `[[ ## {name}[n] ## ]]` markers" if is_list else f"its parts under `[[ ## {name}.part ## ]]` markers"
            text = re.sub(rf"(`\[\[ ## {re.escape(name)} ## \]\]`) \(must be formatted as a valid Python [^)]*(?:\([^)]*\)[^)]*)*\)",
                          lambda m: f"{m.group(1)} ({how}, as shown above; never JSON or a Python literal)", text)
        return text

    def format_field_structure(self, signature: Type[Signature]) -> str:
        parts = ["All interactions will be structured in the following way, "
                 "with the appropriate values filled in.\n",
                 "Values are LINES of plain text. Do NOT use JSON. Do NOT escape "
                 "backslashes — write LaTeX exactly as you would in a document "
                 r"(\frac{b}{2a}, not \\frac{b}{2a})."
                 "\nEVERY VALUE IS ONE LINE. A value that runs onto a second line "
                 "is refused and the WHOLE answer is lost, however good the rest "
                 "of it is. If something will not fit, shorten it or split it "
                 "across separate items — never wrap it.",
                 *(["The ONE exception: a part given under a marker of its own "
                    "([[ ## field.part ## ]] or [[ ## field[n].part ## ]]), where the structure below says it may span lines."]
                   if self.marked_fields(signature) else []),
                 ""]
        for name in signature.input_fields:
            parts.append(f"[[ ## {name} ## ]]\n{{{name}}}\n")
        for name, info in signature.output_fields.items():
            parts.append(self.describe_field(name, info.annotation) + "\n")
        parts.append("[[ ## completed ## ]]\n")
        return "\n".join(parts)

    def format_assistant_message_content(
        self, signature: Type[Signature], outputs: dict[str, Any],
        missing_field_message: str | None = None,
    ) -> str:
        """Render a DEMO in the dialect the model is asked to produce.

        Without this, few-shot examples would be shown as JSON while the prompt
        demands lines — silently teaching the wrong format, and baking it into
        any compiled program.
        """
        parts = []
        for name, info in signature.output_fields.items():
            body = (self.render_value(name, outputs[name], info.annotation)
                    if name in outputs else (missing_field_message or ""))
            parts.append(f"[[ ## {name} ## ]]\n{body}\n")
        parts.append("[[ ## completed ## ]]\n")
        return "\n".join(parts)

    def parse(self, signature: Type[Signature], completion: str) -> dict[str, Any]:
        sections: list[tuple[str | None, list[str]]] = [(None, [])]
        for line in completion.splitlines():
            m = field_header_pattern.match(line.strip())
            if m:
                rest = line[m.end():].strip()
                sections.append((m.group(1), [rest] if rest else []))
            else:
                sections[-1][1].append(line)

        fields: dict[str, Any] = {}
        for name, lines in sections:
            if name in signature.output_fields and name in fields:
                # ChatAdapter keeps the FIRST and drops the rest silently. That
                # is truncation, and this adapter's whole contract is to raise
                # rather than truncate: a second ``[[ ## steps ## ]]`` block
                # means the model produced more than we would return, and
                # dropping it loses derivation steps without a trace
                # (Copilot, #522).
                raise AdapterParseError(
                    adapter_name=type(self).__name__, signature=signature,
                    lm_response=completion,
                    message=f"output field {name!r} appears more than once; "
                            f"refusing to drop the later block(s)")
            if name in signature.output_fields:
                try:
                    fields[name] = self.parse_field(
                        name, "\n".join(lines).strip(),
                        signature.output_fields[name].annotation)
                except Exception as e:
                    raise AdapterParseError(
                        adapter_name=type(self).__name__, signature=signature,
                        lm_response=completion, message=str(e)) from e

        if fields.keys() != signature.output_fields.keys():
            missing = sorted(set(signature.output_fields) - set(fields))
            raise AdapterParseError(
                adapter_name=type(self).__name__, signature=signature,
                lm_response=completion,
                message=f"missing output field(s): {missing}")
        return fields
