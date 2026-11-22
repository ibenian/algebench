"""Syntax colouring for AlgeBench's structured pseudocode (see docs/pseudocode-language.md).

The pseudocode is English with a few algorithmic conventions, not a language: there is no grammar to check and
nothing here rejects a line. The lexer only colours what is clearly structure and leaves prose alone:

* control flow that opens a statement (``If … :``, ``For each … :``, ``Otherwise:``, ``Return …``, or the same
  words in capitals anywhere a statement starts);
* a procedure heading (``Procedure Allow-Request(user):`` or CLRS-style ``ALLOW-REQUEST(user)``);
* an operation written in capitals at the start of a statement (``READ``, ``ATOMIC INCREMENT``): a convention for
  naming what a line does, not a reserved word;
* a technology annotation (``[REDIS]``, ``[SQL]``, ``[KAFKA]``, ``[HTTP]``, ``[FLINK]``, ``[SPARK]``, or any other
  bracketed capitals): it says which system carries out the rest of the line, and the capitals after it are that
  system's own commands (``[REDIS] ZCARD key``, ``[SQL] SELECT … FOR UPDATE``);
* comments, double-quoted and backticked strings, numbers, and assignment and comparison operators.

A word is a keyword only where a statement starts, so "for" or "if" inside a sentence stays plain, as does anything
inside a comment or a string. Apostrophes never open a string (``the user's limit``).
"""

from __future__ import annotations

import re

from pygments.lexer import RegexLexer, bygroups, default, include
from pygments.token import Comment, Keyword, Name, Number, Operator, String, Text, Whitespace

__all__ = ["PseudocodeLexer"]

# The rest of the line ends with a colon (a block opens) or holds "then": the line is a control-flow statement.
_OPENS_BLOCK = r"(?=[^\n]*?(?::[ \t]*(?:(?://|#[ \t])[^\n]*)?$|\b[Tt]hen\b))"
# Sentence-case control flow, longest first.
_CONTROL = r"(?:Else if|Otherwise if|Otherwise|Else|For each|For every|For all|For|While|Repeat|Until|If|Loop|Try)"
# A technology annotation: bracketed capitals, as in [REDIS]. An index like [0] or [i] is not one.
_TECH = r"\[[A-Z][A-Z0-9]*\]"
_CONTROL_CAPS = r"(?:ELSE IF|OTHERWISE IF|OTHERWISE|ELSE|FOR EACH|FOR EVERY|FOR ALL|FOR|WHILE|REPEAT|UNTIL|IF|LOOP|TRY|RETURN|BREAK|CONTINUE|END)"


class PseudocodeLexer(RegexLexer):
    """Structured English pseudocode: colours structure, leaves prose plain."""

    name = "Pseudocode"
    aliases = ["pseudocode", "pseudo"]
    filenames = ["*.pseudo", "*.pseudocode"]
    flags = re.MULTILINE

    tokens = {
        # Where a statement starts: after the line's indentation.
        "root": [
            (r"[ \t]*\n", Whitespace),
            (r"[ \t]+", Whitespace),
            include("comment"),
            (_TECH, Name.Decorator, "tech"),
            # Procedure Allow-Request(user):
            (r"(Procedure|Function|Algorithm|PROCEDURE|FUNCTION|ALGORITHM)([ \t]+)([A-Za-z_][\w-]*)",
             bygroups(Keyword, Whitespace, Name.Function), "line"),
            # ALLOW-REQUEST(user), the CLRS way.
            (r"[A-Z][A-Z0-9]*(?:[-_][A-Z0-9]+)*(?=\()", Name.Function, "line"),
            (_CONTROL_CAPS + r"\b", Keyword, "line"),
            (_CONTROL + r"\b" + _OPENS_BLOCK, Keyword, "line"),
            (r"(?:Otherwise|Else)(?=[ \t]*[,:])", Keyword, "line"),
            (r"[Rr]eturn\b", Keyword, "line"),
            # An operation named in capitals: READ, ATOMIC INCREMENT.
            (r"[A-Z]{2,}(?:[ -][A-Z]{2,})*\b", Name.Builtin, "line"),
            default("line"),
        ],
        # The rest of the statement.
        "line": [
            (r"\n", Whitespace, "#pop"),
            include("comment"),
            (_TECH, Name.Decorator, ("#pop", "tech")),
            include("words"),
        ],
        # After a technology annotation: the rest of the line is that system's, and its capitals are its commands.
        "tech": [
            (r"\n", Whitespace, "#pop"),
            include("comment"),
            (_TECH, Name.Decorator),
            (r"'[^'\n]*'", String.Single),
            (r"\b[A-Z][A-Z0-9_]+\b", Name.Builtin),
            include("words"),
        ],
        "words": [
            (r'"[^"\n]*"', String.Double),
            (r"`[^`\n]*`", String.Backtick),
            (r"\b(?:TRUE|FALSE|NIL|NULL|NONE)\b", Keyword.Constant),
            (r"\b(?:AND|OR|NOT|THEN|DO|TO|DOWNTO|IN|STEP)\b", Operator.Word),
            (r"(?<![\w.])\d+(?:\.\d+)?%?(?![\w])", Number),
            (r"←|:=|≠|≤|≥|==|!=|<=|>=", Operator),
            # A lone sign between spaces is an operator; inside a word (rate-limit, and/or) it is punctuation.
            (r"(?<=[ \t])[=<>+*/-](?=[ \t])", Operator),
            (r"[ \t]+", Whitespace),
            (r"[A-Za-z_][\w'’-]*", Text),
            (r"[^\n]", Text),
        ],
        "comment": [
            (r"(?<![:\w])//[^\n]*", Comment.Single),
            (r"(?:(?<=[ \t])|^)#(?:[ \t][^\n]*)?$", Comment.Single),
        ],
    }
