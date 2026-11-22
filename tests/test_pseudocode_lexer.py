"""The pseudocode lexer through the Code panel's highlight endpoint: structure is coloured, prose is left alone."""

from backend.code_highlight import highlight


def kinds(source: str, language: str = "pseudocode") -> list[tuple[int, str, str]]:
    """(line, kind, text) for every coloured range, in order."""
    out = highlight(language, source)
    assert out["error"] is None
    lines = source.split("\n")
    return [(t["line"], t["kind"], lines[t["line"] - 1][t["col"]:t["endCol"]]) for t in out["tokens"]]


def test_control_flow_is_coloured_where_a_statement_starts():
    source = "For each incoming request:\n    If the count has reached the limit:\n        Reject the request\n    Otherwise:\n        Allow the request\n    Return the decision"
    assert kinds(source) == [(1, "keyword", "For each"), (2, "keyword", "If"), (4, "keyword", "Otherwise"), (6, "keyword", "Return")]


def test_else_if_and_inline_then():
    assert kinds("Else if the bucket is empty:\n    wait") == [(1, "keyword", "Else if")]
    assert kinds("If the lock is free then take it") == [(1, "keyword", "If")]


def test_prose_is_left_plain():
    # The same words inside a sentence, or opening a sentence that is not a block, are English.
    assert kinds("For safety, keep the old value") == []
    assert kinds("Check if the user is over the limit and retry while it fails") == []
    assert kinds("Count the requests for each user until the window closes") == []
    assert kinds("Look up the user's limit, the caller's plan and it's done") == []


def test_capitals_mark_keywords_and_operations():
    assert kinds("IF count >= limit AND NOT premium\n    RETURN FALSE") == [
        (1, "keyword", "IF"), (1, "operator", ">="), (1, "keyword", "AND"), (1, "keyword", "NOT"),
        (2, "keyword", "RETURN"), (2, "constant", "FALSE")]
    # An operation named in capitals is coloured where a statement starts; an acronym inside a sentence is not.
    assert kinds("ATOMIC INCREMENT the counter\nREAD the count from the store\nCall the API over HTTP with a TTL") == [
        (1, "builtin", "ATOMIC INCREMENT"), (2, "builtin", "READ")]


def test_procedure_headings():
    assert kinds("Procedure Allow-Request(user, now):") == [(1, "keyword", "Procedure"), (1, "function", "Allow-Request")]
    assert kinds("ALLOW-REQUEST(user, now)") == [(1, "function", "ALLOW-REQUEST")]


def test_comments_strings_and_numbers():
    assert kinds('Reject with "429 If Return"  // IF this RETURN is a comment') == [
        (1, "string", '"429 If Return"'), (1, "comment", "// IF this RETURN is a comment")]
    assert kinds("# For each line: a comment\nSet `count` to 0  # reset") == [
        (1, "comment", "# For each line: a comment"), (2, "string", "`count`"), (2, "number", "0"), (2, "comment", "# reset")]
    # Not comments, not operators, not strings: a URL, a hyphenated word, a slash, a numbered request.
    assert kinds("See http://example.com for the rate-limit and/or quota of request #3") == [(1, "number", "3")]
    assert kinds("Allow 5 requests per 60 seconds, 99.9% of the time") == [(1, "number", "5"), (1, "number", "60"), (1, "number", "99.9%")]


def test_assignment_and_comparison_operators():
    assert kinds("count ← count + 1\nwindow := now / 60\nIf count ≥ limit:") == [
        (1, "operator", "←"), (1, "operator", "+"), (1, "number", "1"),
        (2, "operator", ":="), (2, "operator", "/"), (2, "number", "60"),
        (3, "keyword", "If"), (3, "operator", "≥")]


def test_indentation_and_columns_are_exact():
    source = "Procedure P():\n        If x:\n\n\tReturn x"
    out = highlight("pseudocode", source)["tokens"]
    assert {"line": 2, "kind": "keyword", "col": 8, "endCol": 10} in out
    assert {"line": 4, "kind": "keyword", "col": 1, "endCol": 7} in out
    # Every range lies inside its line: nothing is added to or stripped from the source.
    lines = source.split("\n")
    assert all(0 <= t["col"] < t["endCol"] <= len(lines[t["line"] - 1]) for t in out)


def test_any_text_lexes_without_error():
    # No grammar: odd input is still text.
    for source in ["", "\n\n", "   ", ")(][}{ ←← :: \"unclosed", "IF\nELSE\nFOR EACH", "ünïcødé — ‘quotes’ 𝒳 ← 1"]:
        assert highlight("pseudocode", source)["error"] is None
    assert highlight("PseudoCode", "If x:\n    Return x")["tokens"][0]["kind"] == "keyword"   # the name, any case
    assert highlight("pseudo", "RETURN 1")["tokens"][0]["kind"] == "keyword"


def test_python_and_sql_are_unaffected():
    assert kinds("def f(x):\n    return x + 1  # one more", "python") == [
        (1, "keyword", "def"), (1, "function", "f"), (2, "keyword", "return"), (2, "operator", "+"), (2, "number", "1"),
        (2, "comment", "# one more")]
    sql = kinds("SELECT count FROM limits WHERE user = 'ada'", "sql")
    assert (1, "keyword", "SELECT") in sql and (1, "string", "'ada'") in sql
    assert highlight("no-such-language", "x")["error"]


def test_technology_annotations_and_their_commands():
    # The annotation is coloured apart from everything else, and the capitals after it are that system's commands.
    assert kinds("count ← [REDIS] ZCARD userRateLimitKey") == [(1, "operator", "←"), (1, "decorator", "[REDIS]"), (1, "builtin", "ZCARD")]
    assert kinds("[SQL] SELECT balance FROM accounts WHERE id = 7 FOR UPDATE  // locks the row") == [
        (1, "decorator", "[SQL]"), (1, "builtin", "SELECT"), (1, "builtin", "FROM"), (1, "builtin", "WHERE"), (1, "operator", "="),
        (1, "number", "7"), (1, "builtin", "FOR"), (1, "builtin", "UPDATE"), (1, "comment", "// locks the row")]
    assert kinds("    [KAFKA] PRODUCE the event to `orders`") == [(1, "decorator", "[KAFKA]"), (1, "builtin", "PRODUCE"), (1, "string", "`orders`")]
    assert kinds("Reply with [HTTP] 429 and a Retry-After header") == [(1, "decorator", "[HTTP]"), (1, "number", "429")]
    assert kinds("[SQL] INSERT INTO users VALUES ('ada')") == [(1, "decorator", "[SQL]"), (1, "builtin", "INSERT"), (1, "builtin", "INTO"), (1, "builtin", "VALUES"), (1, "string", "'ada'")]
    # Lower-case operators of a framework stay plain words; only the annotation is coloured.
    assert kinds("[FLINK] keyBy user, then window by 10 seconds") == [(1, "decorator", "[FLINK]"), (1, "number", "10")]
    # Any bracketed capitals work the same way; a bracketed index or lower-case word is not an annotation.
    assert kinds("[S3] PUT the file") == [(1, "decorator", "[S3]"), (1, "builtin", "PUT")]
    assert kinds("Take items[0] and items[i], see [note] below") == [(1, "number", "0")]
    # Without an annotation, capitals inside a sentence are still just an acronym.
    assert kinds("Call the API over HTTP") == []
