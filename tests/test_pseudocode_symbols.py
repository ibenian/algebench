"""Names in pseudocode, for the Code panel's hover values: found from how the text uses them, with no grammar."""

from backend.code_intel.pseudocode_symbols import analyze_pseudocode


def found(source: str) -> list[tuple[int, str, bool]]:
    out = analyze_pseudocode(source)
    assert out["error"] is None
    lines = source.split("\n")
    # Every reference spans exactly its name.
    assert all(lines[r["line"] - 1][r["col"]:r["endCol"]] == r["key"] == r["root"] for r in out["references"])
    return [(r["line"], r["key"], r["store"]) for r in out["references"]]


def test_parameters_assignments_and_comparisons_are_names():
    source = "Procedure Allow-Request(user, now):\n    window ← now / 10\n    Read the counter into count\n    If count ≥ limit:\n        Return rejected"
    out = analyze_pseudocode(source)
    # `rejected` is what the function returns: an outcome, not a name.
    assert out["variables"] == ["count", "limit", "now", "user", "window"]
    assert found(source) == [(1, "user", True), (1, "now", True), (2, "window", True), (2, "now", False),
                             (3, "count", True), (4, "count", False), (4, "limit", False)]


def test_other_ways_to_name_a_value():
    assert analyze_pseudocode("ALLOW-REQUEST(user)\n    wait := 1\n    Set tries to 0\n    Double `wait` each time")["variables"] == ["tries", "user", "wait"]


def test_comments_strings_and_longer_words_are_not_references():
    source = 'Procedure P(count):\n    Send "count is high"  // count again\n    # count here too\n    Update the counter and the count-down, then recount; use count'
    assert found(source) == [(1, "count", True), (4, "count", False)]


def test_prose_alone_has_no_names():
    out = analyze_pseudocode("For each incoming request:\n    Check whether the user exceeded the limit\n    Otherwise allow it")
    assert out["variables"] == [] and out["references"] == []
    assert analyze_pseudocode("")["references"] == []


def test_the_analyze_endpoint_knows_pseudocode():
    from backend.code_intel.routes import _ANALYZERS

    assert _ANALYZERS["pseudocode"] is analyze_pseudocode and "python" in _ANALYZERS


def test_a_heading_names_a_function_and_later_mentions_with_arguments_are_calls():
    source = "Function Allow-Request(user, now):\n    Return allowed\n\nFor each incoming request:\n    Allow-Request(the user, the time)   // Allow-Request(again)"
    out = analyze_pseudocode(source)
    assert out["functions"] == [{"name": "Allow-Request", "line": 1, "col": 9, "endCol": 22}]
    assert out["calls"] == [{"name": "Allow-Request", "line": 5, "col": 4, "endCol": 17, "defLine": 1}]
    # The CLRS heading, too.
    assert analyze_pseudocode("ALLOW-REQUEST(user)")["functions"] == [{"name": "ALLOW-REQUEST", "line": 1, "col": 0, "endCol": 13}]


def test_a_technology_command_names_nothing_new_but_still_refers_to_names():
    source = "Function Allow(user):\n    count ← [REDIS] ZCARD user\n    row ← [SQL] SELECT plan FROM users WHERE id = user AND tier > 2\n    [REDIS] INCR the counter into total"
    out = analyze_pseudocode(source)
    # `id` and `tier` are the command's own; `count`, `row` and `total` are given values by the pseudocode.
    assert out["variables"] == ["count", "row", "total", "user"]
    assert [(r["line"], r["key"]) for r in out["references"]] == [(1, "user"), (2, "count"), (2, "user"), (3, "row"), (3, "user"), (4, "total")]


def test_names_in_the_arithmetic_of_an_assignment_need_no_marking():
    source = "Function Allow(user, now):\n    tokens ← tokens + (now - last) × rate, but at most capacity\n    wait ← level / rate\n    Reject - the user is over the rate"
    out = analyze_pseudocode(source)
    # `rate` and `capacity` are never assigned here: the arithmetic names them. A dash in a sentence names nothing.
    assert out["variables"] == ["capacity", "last", "level", "now", "rate", "tokens", "user", "wait"]
    assert [(r["line"], r["key"]) for r in out["references"] if r["line"] == 4] == [(4, "user"), (4, "rate")]
