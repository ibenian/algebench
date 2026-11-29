"""A response that leaves out its first field's header is parsed with the header put back; others still fail."""
import dspy
import pytest
from pydantic import BaseModel
from dspy.utils.exceptions import AdapterParseError

from backend.experts.llm_config import make_adapter


class Sig(dspy.Signature):
    """Answer."""
    question: str = dspy.InputField()
    plan: str = dspy.OutputField()
    closing: str = dspy.OutputField()


def test_the_missing_first_header_is_restored():
    text = "I will do it.\n\n[[ ## closing ## ]]\nDone.\n\n[[ ## completed ## ]]"
    out = make_adapter(restore_first_header=True).parse(Sig, text)
    assert out == {"plan": "I will do it.", "closing": "Done."}
    with pytest.raises(AdapterParseError):
        make_adapter().parse(Sig, text)


def test_other_slips_still_raise():
    with pytest.raises(AdapterParseError):
        make_adapter(restore_first_header=True).parse(Sig, "[[ ## plan ## ]]\nI will do it.\n\n[[ ## completed ## ]]")


class Step(BaseModel):
    code: str = ""
    draw: list[dict] = []
    done: bool = False


class StepsSig(dspy.Signature):
    """Answer."""
    question: str = dspy.InputField()
    steps: list[Step] = dspy.OutputField()
    closing: str = dspy.OutputField()


def test_a_field_written_as_a_python_literal_is_read_as_one():
    """Single quotes and True, with brackets and quotes inside the code: json_repair would cut it into pieces."""
    code = 'for l in "abc":\n    nxt = word[:i] + l + word[i + 1:]\n    queue.append('
    steps = [{"code": code, "draw": [{"kind": "check", "line": 15}], "done": True}]
    text = f"[[ ## steps ## ]]\n{steps!r}\n\n[[ ## closing ## ]]\nDone.\n\n[[ ## completed ## ]]"
    out = make_adapter(restore_first_header=True).parse(StepsSig, text)
    assert [s.model_dump() for s in out["steps"]] == steps and out["closing"] == "Done."


def test_a_json_field_is_left_alone():
    text = '[[ ## steps ## ]]\n[{"code": "a[0] = \'x\'", "done": true}]\n\n[[ ## closing ## ]]\nDone.\n\n[[ ## completed ## ]]'
    out = make_adapter(restore_first_header=True).parse(StepsSig, text)
    assert out["steps"][0].code == "a[0] = 'x'" and out["steps"][0].done is True


def test_python_quotes_with_json_words_are_read():
    """Single quotes with JSON's true / null mixed in, and brackets inside a string (an animation's example)."""
    text = ("[[ ## steps ## ]]\n[{'code': 'window [2, 1, 5] sum 8', 'draw': [], 'done': true},\n"
            " {'code': \"it's true [1, 3]\", 'draw': [{'kind': null}], 'done': false}]\n\n"
            "[[ ## closing ## ]]\nDone.\n\n[[ ## completed ## ]]")
    out = make_adapter(restore_first_header=True).parse(StepsSig, text)
    assert [s.code for s in out["steps"]] == ["window [2, 1, 5] sum 8", "it's true [1, 3]"]
    assert [s.done for s in out["steps"]] == [True, False] and out["steps"][1].draw == [{"kind": None}]
