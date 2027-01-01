"""The code-assist handler's routing, its inputs, and how steps are cleaned; the LM is stubbed."""
from __future__ import annotations

from types import SimpleNamespace

from backend.experts.handlers.code_assist import handler as h
from backend.experts.handlers.code_assist.models import CodeAssistRequest
from backend.experts.modules.code_assist import intent
from backend.experts.modules.code_assist.canvas import CanvasMark, clean_marks
from backend.experts.modules.code_assist.signature import INPUT_FIELDS, AssistStep, CanvasStep, CodeAssistCanvasSig, CodeAssistSig

EXPECTED = "def f(n):\n    total = 0\n    for i in range(n):\n        total += i\n    return total"


def _req(**kw) -> CodeAssistRequest:
    return CodeAssistRequest(**{**dict(language="python", expected=EXPECTED, first_line=10, typed="def f(n):"), **kw})


def test_inputs_cover_the_signature_and_number_the_reference_from_its_line():
    inputs = {**h.render_inputs(_req()), "scope": "next"}
    assert set(inputs) == set(INPUT_FIELDS)
    assert " 10 | def f(n):" in inputs["expected"]
    assert h.render_inputs(_req(typed=" \n"))["typed"] == "(empty)"
    assert h.render_inputs(_req(issues=[{"line": 2, "note": "never defined"}]))["issues"] == "line 2: never defined"


def _model(steps, plan="Plan.", closing="Over to you."):
    return lambda *_: (lambda **_: SimpleNamespace(plan=plan, steps=steps, closing=closing))


def test_steps_are_cleaned_merged_and_capped(monkeypatch):
    steps = [CanvasStep(say="Start", code="```python\ndef f(n):\n    total = 0   \n```", explain="A sum."),
             CanvasStep(say="Hmm", code="def f(n):\n    total = 0", explain="no change"),
             CanvasStep(say="Loop", code="def f(n):\n    total = 0\n    for i in range(n):", explain="")]
    monkeypatch.setattr(intent, "_assistant", _model(steps))
    out = intent.assist_code("all", language="python", expected="", section="", typed="")
    assert [s.code for s in out.steps] == ["def f(n):\n    total = 0", "def f(n):\n    total = 0\n    for i in range(n):"]
    assert out.steps[0].explain == "A sum. Hmm no change", "a step typing nothing joins the one before"
    assert len(intent.assist_code("next", language="", expected="", section="", typed="").steps) == 2
    monkeypatch.setattr(intent, "_assistant", _model(steps * 3))
    assert len(intent.assist_code("next", language="", expected="", section="", typed="").steps) <= intent.STEP_LIMIT["next"]


def test_a_failed_call_is_a_reason_and_no_steps_too(monkeypatch):
    monkeypatch.setattr(h, "assist_code", lambda scope, **_: intent.CodeAssist(error="down"))
    assert h.code_assist(_req()) == {"reason": "down"}
    monkeypatch.setattr(h, "assist_code", lambda scope, **_: intent.CodeAssist(plan="p"))
    assert h.code_assist(_req()) == {"reason": h.NO_STEPS}


def test_a_draft_is_kept_only_as_a_slip_caught(monkeypatch):
    fixed = "def f(n):\n    total = 0"
    steps = [CanvasStep(say="a", code=fixed, draft="def f(n):\n    total = 1", notice="Wait, it starts at zero."),
             CanvasStep(say="b", code=fixed + "\n    x", draft=fixed + "\n    x", notice="same as the fix"),
             CanvasStep(say="c", code=fixed + "\n    y", draft=fixed + "\n    z", notice="")]
    monkeypatch.setattr(intent, "_assistant", _model(steps))
    out = intent.assist_code("all", language="", expected="", section="", typed="")
    assert [(s.draft, s.notice) for s in out.steps] == [("def f(n):\n    total = 1", "Wait, it starts at zero."), ("", ""), ("", "")]


def test_a_fix_has_no_drafts_and_nothing_to_fix_says_so(monkeypatch):
    steps = [CanvasStep(say="a", code="x = 0", draft="x = 1", notice="Wait.")]
    monkeypatch.setattr(intent, "_assistant", _model(steps))
    assert intent.assist_code("fix", language="", expected="", section="", typed="", issues="").steps[0].draft == ""
    monkeypatch.setattr(h, "assist_code", lambda scope, **_: intent.CodeAssist(closing=""))
    assert h.code_assist(_req(scope="fix")) == {"reason": h.NOTHING_TO_FIX}
    monkeypatch.setattr(h, "assist_code", lambda scope, **_: intent.CodeAssist(closing="All good so far."))
    assert h.code_assist(_req(scope="fix")) == {"reason": "All good so far."}


def test_ask_needs_words_and_a_question_is_answered_without_typing(monkeypatch):
    assert h.code_assist(_req(scope="ask")) == {"reason": h.ASK_FIRST}
    assert h.render_inputs(_req(request="  write the loop "))["request"] == "write the loop"
    monkeypatch.setattr(h, "assist_code", lambda scope, **_: intent.CodeAssist(closing="Because the empty prefix counts."))
    assert h.code_assist(_req(scope="ask", request="why {0: 1}?")) == {"reason": "Because the empty prefix counts."}


def test_narrating_types_nothing_and_keeps_its_selections(monkeypatch):
    steps = [CanvasStep(say="The loop.", code="for x in xs:", select="for x in xs:", select_line=1),
             CanvasStep(say="Its target.", code="", select="xs", select_line=-3),
             CanvasStep(say="And that is all.", code="")]
    monkeypatch.setattr(intent, "_assistant", _model(steps))
    out = intent.assist_code("narrate", language="", expected="", section="", typed="", issues="", request="")
    assert [(s.code, s.select, s.select_line) for s in out.steps] == [("", "for x in xs:", 1), ("", "xs", 0)]
    assert out.steps[1].explain == "And that is all.", "talk with nothing selected joins the step before"


def test_line_numbers_copied_from_the_inputs_are_taken_off():
    assert intent.clean_code("  1 | def f(n):\n  2 |     return n  # 3 | not a number") == "def f(n):\n    return n  # 3 | not a number"
    assert intent.clean_code("  1 | def f(n):\n  2 |     return n\n      # f(2) is 2") == "def f(n):\n    return n\n# f(2) is 2", \
        "a line added without a number loses the numbering's width"
    many = "  1 | x = 1\n" + "\n".join(f"# note {k}" for k in range(5))
    assert intent.clean_code(many).startswith("x = 1\n# note 0"), "however many lines come unnumbered"
    assert intent.clean_code("x = a | b\ny = 1") == "x = a | b\ny = 1", "only when the lines are numbered"
    assert intent.clean_code("  3 | x\n  7 | y") == "  3 | x\n  7 | y", "not numbered from 1 in order: left as it is"


def test_a_numbered_copy_with_an_extra_space_after_the_bar_is_not_left_indented():
    # An unnumbered line (a comment the model added) lines up with the numbered lines' code.
    copied = "  1 |  def f(n):\n  2 |      total = 0\n           # a note\n  3 |      return total"
    assert intent.clean_code(copied) == "def f(n):\n    total = 0\n    # a note\n    return total"


def test_the_learners_lines_are_kept_as_typed_whatever_spacing_the_copy_gives_them():
    typed = "def f(n):\n    total=0   # mine\n    return total"
    copy = " def f(n):\n      total=0   # mine\n    # trace: total starts at 0\n     return total"
    assert intent.keep_lines(copy, typed) == "def f(n):\n    total=0   # mine\n    # trace: total starts at 0\n    return total"
    steps = [CanvasStep(say="a", code=copy), CanvasStep(say="b", code=copy + "\n# done")]
    out = intent.clean_steps(steps, editor=typed)
    assert out[0].code.startswith(typed.split("\n")[0]) and out[1].code.endswith("    return total\n# done")


def test_pairing_types_only_the_start_of_a_new_line():
    typed = "def f(n):\n    total = 0"
    full = typed + "\n    for i in range(n):"
    assert h.only_starts(full, typed, EXPECTED) == typed + "\n    for "
    assert h.only_starts(typed + "\n    return total", typed, EXPECTED) == typed + "\n    return "
    assert h.only_starts(typed + "\n    for ", typed, EXPECTED) == typed + "\n    for ", "a start is left as it is"
    assert h.only_starts(typed + "\n    # think", typed, EXPECTED) == typed + "\n    # think", "not a line of the code"


def test_pairing_cuts_a_long_start_too():
    typed = "def f(n):"
    assert h.only_starts(typed + "\n    total = ", typed, EXPECTED) == typed + "\n    total "


def test_pairing_done_says_whether_the_code_is_complete(monkeypatch):
    monkeypatch.setattr(h, "assist_code", lambda scope, **_: intent.CodeAssist(closing="Done: it returns the lone number.", complete=True))
    assert h.code_assist(_req(scope="pair")) == {"reason": "Done: it returns the lone number.", "complete": True}
    monkeypatch.setattr(h, "assist_code", lambda scope, **_: intent.CodeAssist(closing="Line 4 is off.", complete=False))
    assert h.code_assist(_req(scope="pair")) == {"reason": "Line 4 is off."}
    # Only pairing hands back that word: an answer to a question is just an answer.
    monkeypatch.setattr(h, "assist_code", lambda scope, **_: intent.CodeAssist(closing="Yes.", complete=True))
    assert h.code_assist(_req(scope="ask", request="ok?")) == {"reason": "Yes."}


def test_a_step_sending_only_its_new_line_keeps_the_learners_code():
    typed = "def build_lps(text):\n    lps = [0] * len(text)\n    k = 0\n    for i in range(1, len(text)):\n        \n    "
    piece = "        while k and text[i] != text[k]:"
    out, = intent.clean_steps([CanvasStep(say="a", code=piece)], editor=typed)
    assert out.code == "\n".join(typed.split("\n")[:4] + [piece])


def test_a_line_is_erased_only_when_the_step_says_so():
    typed = "def f(n):\n    total = 0\n    print(n)\n    return total"
    dropped = "def f(n):\n    total = 0\n    return total"
    out, = intent.clean_steps([CanvasStep(say="a", code=dropped)], editor=typed)
    assert out.code == typed
    out, = intent.clean_steps([CanvasStep(say="a", code=dropped, erase=[3])], editor=typed)
    assert out.code == dropped
    # A line rewritten in place is a fix, not a loss.
    fixed = "def f(n):\n    total = 1\n    print(n)\n    return total"
    out, = intent.clean_steps([CanvasStep(say="a", code=fixed)], editor=typed)
    assert out.code == fixed


def test_pairing_starts_the_new_line_where_the_learner_is_not_at_the_end():
    typed = "def lps(text):\n    \n    while k and text[i] != text[k]:\n        k = lps[k - 1]\n"
    at_end = "def lps(text):\n    while k and text[i] != text[k]:\n        k = lps[k - 1]\n    lps"
    assert h.at_cursor(at_end, typed, 2) == "def lps(text):\n    lps\n    while k and text[i] != text[k]:\n        k = lps[k - 1]"
    # On a line with code, the new one goes after it; a step that changes a line is left as it is.
    assert h.at_cursor("a\nb\nc", "a\nb", 1) == "a\nc\nb"
    assert h.at_cursor("a\nB\nc", "a\nb", 1) == "a\nB\nc"



def test_a_step_sending_part_of_the_editor_is_caught_unless_it_erases_on_purpose():
    typed = "def f(n):\n    total = 0\n    return total"
    steps = [CanvasStep(say="a", code="    for i in range(n):"), CanvasStep(say="b", code="def f(n):\n    return total", erase=[2])]
    assert intent.partial_steps(steps[:1], typed) == [1]
    assert intent.partial_steps(steps[1:], typed) == []


def test_an_idea_to_draw_goes_to_the_chat_only_with_the_presenter_on(monkeypatch):
    req = dict(language="python", expected=EXPECTED, typed="", scope="ask", request="draw it")
    monkeypatch.setattr(h, "assist_code", lambda scope, **_: intent.CodeAssist(
        closing="I'll show it on the scene.", show="On the scratchpad, draw the loop.", steps=[CanvasStep(say="a", code="x")]))
    assert h.code_assist(CodeAssistRequest(**req, present=True)) == {"reason": "I'll show it on the scene.", "show": "On the scratchpad, draw the loop."}
    assert "show" not in h.code_assist(CodeAssistRequest(**req))


def test_a_null_written_for_no_request_shows_nothing():
    assert intent._request("None") == "" and intent._request(" null ") == ""
    assert intent._request("Draw the loop.") == "Draw the loop."


def _stub_steps(monkeypatch, *steps, closing="", complete=False):
    out = intent.CodeAssist(steps=list(steps), closing=closing, complete=complete)
    monkeypatch.setattr(h, "assist_code", lambda scope, **_: out)


def _hint(level):
    return _req(scope="pair", hint_level=level, typed="def f(n):\n    total = 1")


def test_hint_level_reaches_the_model_and_defaults_to_direct():
    assert h.render_inputs(_req())["hint_level"] == "direct"
    assert h.render_inputs(_hint("vague"))["hint_level"] == "vague"


def test_below_direct_nothing_to_say_is_quiet(monkeypatch):
    _stub_steps(monkeypatch)
    assert h.code_assist(_hint("question")) == {"quiet": True}
    # Direct keeps its old answer, and a last word at any level stays a word.
    assert "reason" in h.code_assist(_hint("direct"))
    _stub_steps(monkeypatch, closing="All done.", complete=True)
    assert h.code_assist(_hint("vague")) == {"reason": "All done.", "complete": True}


def test_question_and_vague_are_words_alone(monkeypatch):
    for level in ("question", "vague"):
        _stub_steps(monkeypatch, CanvasStep(say="Why 1?", code="def f(n):\n    total = 0", select="total", select_line=2, cursor_line=2))
        step = h.code_assist(_hint(level))["result"]["steps"][0]
        assert (step["say"], step["code"], step["select"], step["select_line"], step["cursor_line"]) == ("Why 1?", "", "", 0, 0)


def test_point_keeps_its_pointing_and_a_comment_but_no_code(monkeypatch):
    typed = "def f(n):\n    total = 1"
    comment = typed + "\n    # n = 0: what should it return?"
    _stub_steps(monkeypatch, CanvasStep(say="What does this start at?", code=comment, select="total = 1", select_line=2, cursor_line=2))
    step = h.code_assist(_hint("point"))["result"]["steps"][0]
    assert (step["code"], step["select"], step["cursor_line"]) == (comment, "total = 1", 2)
    # Code among the comment, or a change to their line: nothing is typed, and the pointing stays.
    for code in (typed + "\n    for i in range(n):", "def f(n):\n    total = 0\n    # try it"):
        _stub_steps(monkeypatch, CanvasStep(say="Look.", code=code, select="total = 1", select_line=2, cursor_line=2))
        step = h.code_assist(_hint("point"))["result"]["steps"][0]
        assert (step["code"], step["select"], step["cursor_line"]) == ("", "total = 1", 0)


def test_direct_still_only_starts_lines(monkeypatch):
    typed = "def f(n):\n    total = 0"
    _stub_steps(monkeypatch, CanvasStep(say="Next.", code=typed + "\n    for i in range(n):"))
    step = h.code_assist(_req(scope="pair", typed=typed))["result"]["steps"][0]
    assert step["code"] == typed + "\n    for "


def _pair_code(monkeypatch, typed, code, expected="def build(nums):\n    prefix = [0]\n    for x in nums:", erase=(), cursor=0):
    _stub_steps(monkeypatch, CanvasStep(say="Next.", code=code, erase=list(erase)))
    return h.code_assist(_req(scope="pair", expected=expected, typed=typed, cursor=cursor))["result"]["steps"][0]["code"]


def test_pairing_puts_back_a_line_it_changed_without_listing_it(monkeypatch):
    # The model renamed their parameter on its way to the next line: cut to a start, that left only "def ".
    typed = "def build(prerequisites):\n    prefix = [0]\n    "
    code = "def build(nums):\n    prefix = [0]\n    for x in nums:"
    assert _pair_code(monkeypatch, typed, code, cursor=3) == "def build(prerequisites):\n    prefix = [0]\n    for "
    # A line they only started stays as far as they got; a blank line can be filled.
    assert h.keep_their_lines("def f(n):\n    for i in range(n):", "def f(n):\n    for", set())[0] == "def f(n):\n    for"
    assert h.keep_their_lines("a\nb\nc", "a\n\nc", set())[0] == "a\nb\nc"
    assert h.keep_their_lines("a", " ", set())[0] == "a"


def test_pairing_deletes_exactly_the_lines_it_lists(monkeypatch):
    typed = "def build(nums):\n    junk = 1\n    prefix = [0]\n    other = 2"
    keep_two = "def build(nums):\n    prefix = [0]\n    other = 2"
    assert _pair_code(monkeypatch, typed, keep_two, erase=[2]) == keep_two
    # Dropping a line it didn't list, or listing a line it didn't touch: the line stays.
    assert _pair_code(monkeypatch, typed, keep_two) == typed
    assert _pair_code(monkeypatch, typed, keep_two, erase=[4]) == typed
    # Deleting a line and starting the next in one step.
    assert _pair_code(monkeypatch, "def build(nums):\n    junk = 1\n    prefix = [0]", "def build(nums):\n    prefix = [0]\n    for x in nums:",
                      erase=[2]) == "def build(nums):\n    prefix = [0]\n    for "


def test_pairing_types_a_listed_rewrite_whole(monkeypatch):
    typed = "def build(prerequisites):\n    prefix = [0]"
    code = "def build(nums):\n    prefix = [0]"
    assert _pair_code(monkeypatch, typed, code, erase=[1]) == code


def test_a_pairing_turn_says_when_it_proposes_a_fix(monkeypatch):
    out = intent.CodeAssist(steps=[CanvasStep(say="Line 2 has to go.", select="junk", select_line=2)], needs_fix=True)
    monkeypatch.setattr(h, "assist_code", lambda scope, **_: out)
    assert h.code_assist(_req(scope="pair"))["result"]["needs_fix"] is True


def test_an_answer_to_what_it_said_is_judged_not_implemented(monkeypatch):
    said = dict(scope="ask", request="append the sum", last_said="What should each new entry hold?")
    assert h.render_inputs(_req(**said))["last_said"] == said["last_said"]
    # Whatever the model typed along with its word, nothing is typed.
    out = intent.CodeAssist(steps=[CanvasStep(say="Yes.", code="def f(n):\n    total = 0")], closing="Right: go ahead.", answered=True)
    monkeypatch.setattr(h, "assist_code", lambda scope, **_: out)
    assert h.code_assist(_req(**said)) == {"reason": "Right: go ahead.", "answered": True}
    # Without anything said before, or when the model reads it as a request, it is done as asked.
    assert "result" in h.code_assist(_req(scope="ask", request="append the sum"))
    out.answered = False
    assert "result" in h.code_assist(_req(**said))


def test_the_code_canvas_is_for_focus_mode_and_the_levels_that_point(monkeypatch):
    mark = CanvasMark(kind="circle", line=1, text="n")
    drawn = lambda **kw: h.code_assist(_req(**kw))["result"]["steps"][0]["draw"]
    _stub_steps(monkeypatch, CanvasStep(say="Look.", draw=[mark]))
    assert drawn(scope="next", canvas=True)[0]["text"] == "n"
    _stub_steps(monkeypatch, CanvasStep(say="Look.", draw=[mark]))
    assert drawn(scope="next") == [], "not in focus mode"
    _stub_steps(monkeypatch, CanvasStep(say="Look.", draw=[mark]))
    assert drawn(scope="pair", hint_level="point", canvas=True)[0]["kind"] == "circle"
    for level in ("question", "vague"):
        _stub_steps(monkeypatch, CanvasStep(say="Why?", draw=[mark]))
        assert drawn(scope="pair", hint_level=level, canvas=True) == []


def test_marks_are_cleaned_and_a_drawing_step_stands_on_its_own():
    unknown = CanvasMark(kind="scribble", line=1)
    steps = intent.clean_steps([CanvasStep(say="One.", code="x"), CanvasStep(say="Look.", draw=[CanvasMark(kind="box", line=1), unknown])], editor="")
    assert [len(s.draw) for s in steps] == [0, 1], "talk with a drawing isn't joined to the step before"
    assert len(clean_marks([CanvasMark(kind="check", line=1)] * 40)) == 12


def test_a_line_moved_out_of_its_block_stays_moved():
    typed = "def f(n):\n    res = 1\n    while n > 0:\n        n //= 2\n        return res"
    fixed = "def f(n):\n    res = 1\n    while n > 0:\n        n //= 2\n    return res"
    assert intent.clean_steps([CanvasStep(say="Out of the loop.", code=fixed)], editor=typed)[0].code == fixed
    # Most lines moved is the copy re-indenting, not a fix; unless the step lists the line.
    assert intent.keep_lines("  a\n  b\n  c", "a\nb\nc") == "a\nb\nc"
    assert intent.keep_lines("  a\n  b\n  c", "a\nb\nc", {2}) == "a\n  b\nc"


def test_the_agent_sees_its_board_and_alone_takes_marks_off(monkeypatch):
    on = ["m1: circle line 4 \"half\""]
    assert h.render_inputs(_req(canvas=True, canvas_marks=on))["canvas_marks"] == on[0]
    assert "canvas_marks" not in h.render_inputs(_req(canvas_marks=on)), "off, it isn't told"
    cleared = lambda **kw: h.code_assist(_req(**kw))["result"]["steps"][0]["erase_marks"]
    step = lambda: CanvasStep(say="Moving on.", erase_marks=["m1"])
    _stub_steps(monkeypatch, step())
    assert cleared(scope="next", canvas=True) == ["m1"]
    _stub_steps(monkeypatch, step())
    assert cleared(scope="next") == []
    _stub_steps(monkeypatch, step())
    assert cleared(scope="pair", hint_level="vague", canvas=True) == []
    # Taking marks off is a move of its own: it isn't joined to the step before as talk.
    steps = intent.clean_steps([CanvasStep(say="One.", code="x"), CanvasStep(say="Clean.", erase_marks=["all", " "])], editor="")
    assert [s.erase_marks for s in steps] == [[], ["all"]]


def test_without_the_canvas_the_expert_is_not_told_of_drawing():
    plain = CodeAssistSig.instructions + str(CodeAssistSig.fields) + str(AssistStep.model_json_schema())
    for word in ("canvas", "`draw`", "erase_marks"):
        assert word not in plain
    drawing = CodeAssistCanvasSig.instructions + str(CodeAssistCanvasSig.fields["steps"].annotation)
    assert "code canvas" in drawing and "CanvasStep" in drawing
    assert "canvas_marks" in CodeAssistCanvasSig.input_fields
    assert set(h.render_inputs(_req(canvas=True))) | {"scope"} == set(CodeAssistCanvasSig.input_fields)


def test_each_mode_asks_its_own_signature(monkeypatch):
    used = []
    monkeypatch.setattr(intent, "_assistant", lambda canvas=False, shared=False, celebrate=False: used.append(canvas) or (lambda **_: SimpleNamespace(plan="", steps=[], closing="")))
    intent.assist_code("next", canvas=True, **{})
    intent.assist_code("next")
    assert used == [True, False]


def test_the_talk_so_far_reaches_the_model():
    assert h.render_inputs(_req(recent_turns=" Learner: why?\nYou: Because. "))["recent_turns"] == "Learner: why?\nYou: Because."
    assert h.render_inputs(_req())["recent_turns"] == ""



def test_a_request_for_a_comparison_goes_to_the_clients_compare(monkeypatch):
    monkeypatch.setattr(h, "assist_code", lambda scope, **_: intent.CodeAssist(compare=True, closing="words"))
    assert h.code_assist(_req(scope="ask", request="compare it with the original")) == {"compare": True}
    assert h.code_assist(_req(scope="pair", request="I just finished line 2: `# compare it`")) == {"compare": True}
    assert "compare" not in h.code_assist(_req(scope="next")), "only the learner's own words can ask for it"


# ── You be the candidate ──

_REF = "def f(xs):\n    seen = set()  # a note\n    for x in xs:\n        if x in seen:\n            return x\n        seen.add(x)\n    return None"


def _direction(typed="", turns=0):
    from backend.experts.handlers.code_assist.handler import candidate_direction
    return candidate_direction(CodeAssistRequest(expected=_REF, typed=typed, scope="candidate", recent_turns="Learner: \nYou: x\n" * turns))


def test_a_candidate_starts_by_clarifying_then_the_brute_force_then_the_code():
    assert _direction().startswith("Stage 1")
    assert _direction(turns=1).startswith("Stage 2")
    assert _direction(turns=2).startswith("Stage 3: the first small piece")


def test_a_candidate_is_told_to_leave_a_mistake_in_early_and_to_slip_later():
    early = "def f(xs):\n    seen = set()"
    assert "leave in ONE plausible mistake" in _direction(early, 3)
    later = "def f(xs):\n    seen = set()\n    for x in xs:\n        if x in seen:"
    assert "`draft`" in _direction(later, 4), "a comment on the reference's line does not make the typed one differ"


def test_a_line_that_is_not_the_references_waits_for_the_dry_run():
    wrong = "def f(xs):\n    seen = []\n    for x in xs:"
    assert "Line 2 (`seen = []`) stays as it is for now" in _direction(wrong, 4)
    whole = _REF.replace("seen = set()  # a note", "seen = []")
    told = _direction(whole, 7)
    assert told.startswith("Stage 4") and "line 2 (`seen = []`)" in told
    assert _direction(_REF, 8).startswith("The code is whole")


def test_a_candidates_turn_carries_the_direction_and_talk_alone_is_one_reply(monkeypatch):
    seen = {}

    def fake(scope, editor_text="", canvas=False, **inputs):
        seen.update(inputs, scope=scope)
        return intent.CodeAssist(plan="So we want X.", closing="May I assume Y?")

    monkeypatch.setattr(h, "assist_code", fake)
    out = h.code_assist(CodeAssistRequest(expected=_REF, scope="candidate", request="go on"))
    assert seen["scope"] == "candidate" and seen["request"].startswith("go on\n[Director's note, never said aloud: Stage 1")
    assert out == {"reason": "So we want X.\n\nMay I assume Y?"}


# ── Think it through ──

def _thinking(typed=""):
    from backend.experts.handlers.code_assist.handler import think_direction
    return think_direction(CodeAssistRequest(expected=_REF, typed=typed, scope="think"))


def test_thinking_it_through_goes_by_the_notes_it_has_written():
    assert _thinking().startswith("Stage 1: understand")
    notes = "# Problem: find the first value seen twice\n# e.g. [3, 1, 3] -> 3"
    assert _thinking(notes).startswith("Stage 2: first ideas")
    notes += "\n# Idea 1: compare every pair, O(n^2)"
    assert _thinking(notes).startswith("Stage 3: the decision")
    notes += "\n# Plan:\n# 1. keep a set of what was seen"
    assert _thinking(notes).startswith("Stage 4: the first small piece")
    assert _thinking(notes + "\n" + _REF).startswith("The code is whole") and "stage 5: dry run" in _thinking(notes + "\n" + _REF)


def test_thinking_starts_with_its_notes_even_over_code_already_typed():
    told = _thinking("def f(xs):\n    seen = set()")
    assert told.startswith("Stage 1") and "write your notes above it" in told


def test_a_thinking_turn_carries_its_direction_and_talk_alone_is_one_reply(monkeypatch):
    seen = {}

    def fake(scope, editor_text="", canvas=False, **inputs):
        seen.update(inputs, scope=scope)
        return intent.CodeAssist(plan="Hm, a set would do it.", closing="Which would you try first?")

    monkeypatch.setattr(h, "assist_code", fake)
    out = h.code_assist(CodeAssistRequest(expected=_REF, scope="think", request=""))
    assert seen["scope"] == "think" and seen["request"].startswith("[Director's note, never said aloud: Stage 1: understand")
    assert out == {"reason": "Hm, a set would do it.\n\nWhich would you try first?"}


def _debugging(typed=_REF):
    from backend.experts.handlers.code_assist.handler import debug_direction
    return debug_direction(CodeAssistRequest(expected=_REF, typed=typed, scope="debug"))


def test_finding_a_bug_goes_by_its_notes_and_never_straight_to_the_line():
    assert _debugging().startswith("Stage 1: a look") and "No test" in _debugging()
    notes = "# Debug: returns the pair of indices that add up to target"
    assert _debugging(notes + "\n" + _REF).startswith("Stage 2: the first test")
    notes += "\n# Test: f([2, 7], 9) should give [0, 1] -> ok"
    assert _debugging(notes + "\n" + _REF).startswith("Stage 2: another test (1 so far")
    failing = notes + "\n# Fails: f([3, 3], 6) gave None, expected [0, 1]"
    assert _debugging(failing + "\n" + _REF).startswith("Stage 3: pin it down")
    assert _debugging(failing + "\n# Bug: line 3 looks up after it stores\n" + _REF).startswith("Stage 4: the fix")
    # Test after test passing does not go on for ever, and invents nothing.
    many = notes + "".join(f"\n# Test: case {k} -> ok" for k in range(4))
    assert _debugging(many + "\n" + _REF).startswith("Five tests and none fails")


def test_bug_hunt_takes_one_small_bug_and_keeps_its_secret_out_of_what_is_said():
    from backend.experts.handlers.code_assist.handler import hunt_direction, planted
    assert planted(_REF.replace("if x in seen", "if x not in seen"), _REF)
    assert planted(_REF.replace("seen = set()  # a note", "seen = set()  # reworded"), _REF) is False, "a comment alone is no bug"
    assert planted(_REF, _REF) is False
    assert planted("def f(xs):\n    return None", _REF) is False, "not a rewrite"
    ask = lambda **kw: hunt_direction(CodeAssistRequest(expected=_REF, typed=_REF, scope="hunt", **kw))
    assert "line 4 tests `not in`" in ask(secret="line 4 tests `not in`") and "what kind of input to try" in ask(secret="x")
    assert "2 hint(s)" in ask(secret="x", hints=2) and "several lines, not the line" in ask(secret="x", hints=2)
    assert "the line itself" in ask(secret="x", hints=9)
    assert "just talk about it" in ask(secret="FOUND. line 4 tests `not in`")


def test_a_step_that_clears_empties_the_editor_and_later_steps_start_from_nothing():
    typed = "def f(n):\n    return n"
    cleared, after = intent.clean_steps([CanvasStep(say="Clearing it.", clear=True), CanvasStep(say="a", code="def g():")], editor=typed)
    assert cleared.clear and cleared.code == ""
    assert after.code == "def g():" and not after.clear
    # Nothing to clear, or a turn that only talks: the flag is dropped, so the step is talk.
    assert not intent.clean_steps([CanvasStep(say="a", clear=True, select="x")], editor="")[0].clear
    assert not intent.clean_steps([CanvasStep(say="a", clear=True, select="x")], editor=typed, talk_only=True)[0].clear


def test_code_it_briefs_all_with_the_derivation(monkeypatch):
    seen = {}
    def fake(scope, **kw):
        seen[scope] = kw["request"]
        return intent.CodeAssist(plan="p", steps=[CanvasStep(say="s", code=EXPECTED, explain="")], closing="c")
    monkeypatch.setattr(h, "assist_code", fake)
    h.code_assist(_req(scope="all", request="Turn f into g.", derivation="Derivation: memo\n1. LEAP: Spot repeats"))
    assert seen["all"].startswith("Turn f into g.\n[Director's note, never said aloud: The editor holds the SOURCE")
    assert "Never skip a leap" in seen["all"] and seen["all"].rstrip().endswith("1. LEAP: Spot repeats]")
    h.code_assist(_req(scope="next", derivation="Derivation: memo"))
    assert "The editor holds the SOURCE" not in seen["next"], "Code it's direction is for write-it-all only"
    h.code_assist(_req(scope="all", request="Write it."))
    assert seen["all"] == "Write it."


def test_let_me_code_briefs_other_scopes_with_the_guided_direction(monkeypatch):
    seen = {}
    monkeypatch.setattr(h, "assist_code", lambda scope, **kw: seen.setdefault(scope, kw["request"]) and intent.CodeAssist(closing="ok"))
    h.code_assist(_req(scope="pair", request="", derivation="Derivation: memo"))
    assert "is working through an authored code derivation" in seen["pair"] and "help with the\nNEXT" not in seen["pair"]
    assert "NEXT one only" in seen["pair"] and seen["pair"].rstrip().endswith("Derivation: memo]")


def test_let_me_code_keeps_the_keyboard_the_learners_on_a_remark(monkeypatch):
    typed = "def f(n):\n    return n"
    monkeypatch.setattr(h, "assist_code", lambda scope, **_: intent.CodeAssist(
        plan="p", steps=[CanvasStep(say="Step 2", code=EXPECTED, draft="x", notice="y", explain="")], closing="c"))
    out = h.code_assist(_req(scope="ask", typed=typed, request="ok i marked it", derivation="Derivation: memo"))
    step = out["result"]["steps"][0]
    assert (step["code"], step["draft"], step["notice"]) == (typed, "", ""), "a remark is answered in words"
    out = h.code_assist(_req(scope="ask", typed=typed, request="add the memo check for me", derivation="Derivation: memo"))
    assert out["result"]["steps"][0]["code"] == EXPECTED, "asked to write, it writes"
    out = h.code_assist(_req(scope="ask", typed=typed, request="ok i marked it"))
    assert out["result"]["steps"][0]["code"] == EXPECTED, "outside a derivation, ask is unchanged"


# ── Code it, move by move (a derivation's change cut into one-place moves) ──────────────────────────────

_MOVES_SOURCE = """def fewest(nums, i, j):
    if i == 0:
        return 0  # we start on index 0
    best = fewest(nums, i, j - 1)  # the best last jump from before j
    return best"""
_MOVES_STATE = """def fewest_forward(nums, i, j):
    last = len(nums) - 1
    if i == last:
        return 0  # already on the last index
    best = fewest_forward(nums, i, j - 1)  # the best first jump that lands before j
    return best"""
_MOVES_TARGET = _MOVES_STATE.replace("j", "step")


def test_derivation_moves_change_one_place_each_and_reach_every_state():
    from backend.experts.handlers.code_assist.moves import derivation_moves

    moves = derivation_moves(_MOVES_SOURCE, [_MOVES_STATE, _MOVES_TARGET])
    first = [m for m in moves if m.stage == 0]
    # The rename, the new line, the base case (its comment goes with it), the call: four moves, not one.
    assert [(m.before.count("\n") + bool(m.before), m.after.count("\n") + bool(m.after)) for m in first] == [(1, 1), (0, 1), (2, 2), (1, 1)]
    assert first[-1].code == _MOVES_STATE and moves[-1].code == _MOVES_TARGET
    # Each move leaves every line it does not name as it was.
    before = _MOVES_SOURCE
    for m in moves:
        changed = set(before.split("\n")) ^ set(m.code.split("\n"))
        assert changed <= set(m.before.split("\n")) | set(m.after.split("\n"))
        before = m.code


def test_follow_moves_gives_each_named_move_its_code():
    from types import SimpleNamespace as Step
    from backend.experts.handlers.code_assist.handler import follow_moves, plain_steps
    from backend.experts.handlers.code_assist.moves import derivation_moves

    moves = derivation_moves(_MOVES_SOURCE, [_MOVES_STATE])
    step = lambda code: Step(say="…", code=code)
    # A step that only talks, then one per move: each gets the editor after its move.
    steps = [step("")] + [step(f"MOVE {k}") for k in range(1, len(moves) + 1)]
    assert follow_moves(steps, moves)
    assert [s.code for s in steps] == [""] + [m.code for m in moves]
    # A move named twice or out of order only talks; a skipped move is typed with the next one named.
    steps = [step("MOVE 1"), step("MOVE 1"), step("MOVE 3"), step("MOVE 2")]
    assert follow_moves(steps, moves)
    assert steps[1].code == "" and steps[3].code == ""
    # One step for everything: not enough, and that step still ends on the last state.
    lumped = [step("MOVE 1")]
    assert not follow_moves(lumped, moves)
    assert lumped[0].code == moves[-1].code
    # With no usable steps at all the moves still play, in plain words.
    plain = plain_steps(moves)
    assert [p["code"] for p in plain] == [m.code for m in moves] and all(p["say"] for p in plain)


def test_marked_steps_keep_only_the_move_named():
    from backend.experts.modules.code_assist.intent import marked_steps
    from backend.experts.modules.code_assist.signature import AssistStep

    steps = marked_steps([AssistStep(say="Why it holds.", code=""), AssistStep(say="Rename it.", code="move 2"),
                          AssistStep(say="", code="MOVE 3"), AssistStep(say="Whole editor sent.", code="def f():\n    pass")])
    assert [s.code for s in steps] == ["", "MOVE 2", ""]


def test_number_steps_gives_every_step_its_derivation_step():
    from types import SimpleNamespace as Step
    from backend.experts.handlers.code_assist.handler import follow_moves, number_steps
    from backend.experts.handlers.code_assist.moves import Move, derivation_moves

    moves = [Move(m.stage + 1, m.before, m.after, m.code) for m in derivation_moves(_MOVES_SOURCE, [_MOVES_STATE, _MOVES_TARGET])]
    first = sum(m.stage == 1 for m in moves)
    step = lambda code, said=0: Step(say="…", code=code, derivation_step=said)
    # Talk before the moves of each state; the model numbered the first talk 1 (a leap with no code) and one wrongly.
    steps = [step("", 1)] + [step(f"MOVE {k}", 9) for k in range(1, first + 1)] + [step("", 0)] + [step(f"MOVE {k}") for k in range(first + 1, len(moves) + 1)]
    assert follow_moves(steps, moves)
    number_steps(steps, moves)
    numbers = [s.derivation_step for s in steps]
    assert numbers == [1] + [2] * first + [3] * (len(moves) - first + 1)
    assert numbers == sorted(numbers)


# ── The live voice's step sequences (scope "voice") ──

def _voice_model(steps, closing="", seen=None):
    def ask(*_):
        def predict(**inputs):
            if seen is not None:
                seen.append(inputs)
            return SimpleNamespace(plan="", steps=steps, closing=closing)
        return predict
    return ask


def test_only_the_voice_scope_hears_of_the_voice():
    from backend.experts.modules.code_assist.voice import VOICE_RULES, CodeAssistVoiceCanvasSig, CodeAssistVoiceSig
    assert VOICE_RULES in CodeAssistVoiceSig.instructions and VOICE_RULES in CodeAssistVoiceCanvasSig.instructions
    for sig in (CodeAssistSig, CodeAssistCanvasSig):
        assert "live tutor" not in sig.instructions
    assert set(CodeAssistVoiceSig.input_fields) == set(INPUT_FIELDS)


def test_voice_steps_keep_titles_and_the_learners_lines_and_talk_stays_a_step(monkeypatch):
    from backend.experts.modules.code_assist.voice import VoiceStep
    typed = "def f(n):\n    my_sum = 0\n    for i in range(n - 1):"
    steps = [VoiceStep(title="Look at the bound", say="See where it stops.", select="n - 1", select_line=3, animate="a loop"),
             VoiceStep(title="Fix the bound", say="It has to reach n.", code="def f(n):\n    my_sum = 0\n    for i in range(n):", erase=[3],
                       draft="def f(n):", notice="Hm"),
             VoiceStep(title="Your turn", say="Write the body."),
             VoiceStep(title="Nothing at all", say="")]
    seen: list = []
    monkeypatch.setattr(intent, "_voice_assistant", _voice_model(steps, seen=seen))
    out = h.code_assist(_req(scope="voice", typed=typed, request="Fix the loop bound, then let them write the body"))["result"]["steps"]
    assert [s["title"] for s in out] == ["Look at the bound", "Fix the bound", "Your turn"]
    assert out[0]["code"] == "" and out[0]["select"] == "n - 1" and out[0]["animate"] == ""
    assert "my_sum = 0" in out[1]["code"] and out[1]["draft"] == ""
    assert seen[0]["request"] == "Fix the loop bound, then let them write the body" and seen[0]["scope"] == "voice"


def test_voice_puts_back_a_line_the_model_dropped_without_saying_so(monkeypatch):
    from backend.experts.modules.code_assist.voice import VoiceStep
    typed = "def f(n):\n    keep = 1\n    total = 0"
    monkeypatch.setattr(intent, "_voice_assistant", _voice_model([VoiceStep(title="Return", say="s", code="def f(n):\n    total = 0\n    return total")]))
    [step] = h.code_assist(_req(scope="voice", typed=typed, request="add the return"))["result"]["steps"]
    assert "keep = 1" in step["code"] and step["code"].endswith("return total")


def test_voice_draws_only_with_the_canvas_and_says_why_there_is_nothing(monkeypatch):
    from backend.experts.modules.code_assist.voice import VoiceStep
    mark = CanvasMark(kind="circle", line=1, text="n")
    monkeypatch.setattr(intent, "_voice_assistant", lambda *_: (lambda **_: SimpleNamespace(plan="", steps=[VoiceStep(title="t", say="s", draw=[mark])], closing="")))
    ask = dict(scope="voice", request="circle n")
    assert h.code_assist(_req(**ask))["result"]["steps"][0]["draw"] == []
    assert h.code_assist(_req(**ask, canvas=True))["result"]["steps"][0]["draw"][0]["text"] == "n"
    monkeypatch.setattr(intent, "_voice_assistant", _voice_model([], closing="It is there already."))
    assert h.code_assist(_req(**ask)) == {"reason": "It is there already."}
    assert h.code_assist(_req(scope="voice")) == {"reason": h.ASK_FIRST}


def test_voice_hears_that_present_is_on_with_the_canvas(monkeypatch):
    """Told that it is off, the model draws nothing."""
    from backend.experts.modules.code_assist.voice import VoiceStep
    seen = []
    monkeypatch.setattr(intent, "_voice_assistant", _voice_model([VoiceStep(title="t", say="s")], seen=seen))
    for canvas in (True, False):
        h.code_assist(_req(scope="voice", request="explain", canvas=canvas))
    assert [i["presenter"] for i in seen] == ["on", "off"]


def test_only_the_voice_may_ask_at_length():
    import pytest
    from pydantic import ValidationError
    assert _req(scope="voice", request="x" * 2000)
    with pytest.raises(ValidationError):
        _req(scope="ask", request="x" * 601)


def test_what_to_improve_is_judged_by_the_record_of_their_mistakes(monkeypatch):
    told = {}
    monkeypatch.setattr(h, "assist_code", lambda scope, **kw: told.update(kw) or intent.CodeAssist(closing="Say the invariant first."))
    ask = dict(scope="ask", request="What should I improve?")
    assert h.code_assist(_req(**ask, record="- `while l < r:`: misses the last item"))["reason"] == "Say the invariant first."
    assert h.IMPROVE in told["request"] and "misses the last item" in told["request"]
    h.code_assist(_req(**ask))
    assert h.IMPROVE not in told["request"]
