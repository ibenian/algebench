"""Checks on text rewritten for speech ("perform" mode): the rewrite must still say what the text says.

The rewriting model is handed the text to perform; when that text asks something (a quiz question, a narrator's
"how would you prevent this?") it can take the question as put to itself and answer it, or say nothing ("[short
pause]"). Such a rewrite is not used: the text is read as it was written.
"""
import re

# Words in the text that a faithful rewrite keeps: math and code are said differently, and short words come and go.
_MATH = re.compile(r"\$\$.*?\$\$|\$[^$]*\$|```.*?```|`[^`]*`", re.S)
_TAG = re.compile(r"\[[^\]]*\]")
_WORD = re.compile(r"\w{3,}", re.U)

# The share of the text's words a rewrite must keep: a performance re-words, it doesn't replace.
KEEP_AT_LEAST = 0.5
# Below this many words a text is too short to judge by the share kept; only an empty rewrite is refused.
MIN_WORDS = 4


def _words(text: str) -> list[str]:
    return [w.casefold() for w in _WORD.findall(text)]


_LEADING_PAUSE = re.compile(r"^\s*(?:\[[^\]]*\bpause\b[^\]]*\]\s*)+", re.I)


def without_leading_pause(prepared: str) -> str:
    """`prepared` with no pause direction before its first word: it adds nothing there, and a voice may say it."""
    return _LEADING_PAUSE.sub("", prepared)


def faithful_rewrite(original: str, prepared: str) -> str:
    """`prepared` if it still says `original` (re-worded is fine), else `original` itself."""
    spoken = _TAG.sub(" ", prepared or "")
    said = set(_words(spoken))
    if not said:
        return original
    words = _words(_MATH.sub(" ", original))
    if len(words) < MIN_WORDS:
        return prepared
    kept = sum(1 for w in words if w in said) / len(words)
    return prepared if kept >= KEEP_AT_LEAST else original
