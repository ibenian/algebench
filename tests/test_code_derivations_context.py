"""build_system_prompt renders runtime.codeDerivations (src/code-derivations.ts): what leaves the code in hand, the
lesson's derivation graph, and the open derivation with its leaps and the tutor's obligation to address each."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from backend.agent_tools import build_system_prompt, code_derivations_section

EDGE = {"id": "fib-memo", "title": "Introduce memoization", "intent": "optimize",
        "from": "fib (patterns/recursion.py)", "to": "fib_memo (patterns/recursion.py)", "leaps": 2}
ACTIVE = {**EDGE, "description": "Remember answers.", "expertPrompt": "Start from the tree.",
          "concepts": [{"id": "dsa.memoization", "label": "Memoization"}], "currentStep": "check",
          "steps": [{"id": "spot", "title": "Spot the repeats", "leap": {"insight": "Same subproblem, same answer.",
                                                                        "verification": "Can point at a repeat.",
                                                                        "visualization": {"focus": "the tree", "scene": "recursion", "step": "fib"}}},
                    {"id": "add", "title": "Add a memo", "description": "A dict parameter."},
                    {"id": "check", "title": "Check first", "leap": {"insight": "A hit replaces a subtree."}}],
          "fromCode": "def fib(n):\n    return n", "toCode": "def fib_memo(n, memo):\n    return n", "language": "python"}
CD = {"atCode": "fib (patterns/recursion.py)", "available": [EDGE], "graph": [EDGE], "graphOmitted": 0, "active": None}


def _prompt(cd):
    return build_system_prompt({"runtime": {"codeDerivations": cd}, "currentScene": {}})


def test_absent_is_empty():
    assert code_derivations_section(None) == ""
    assert "## Code Derivations" not in _prompt(None)


def test_available_derivations_and_the_no_invention_rule():
    p = _prompt(CD)
    assert "## Code Derivations" in p
    assert "**Code in hand**: fib (patterns/recursion.py)" in p
    assert '`fib-memo` [optimize] "Introduce memoization": fib (patterns/recursion.py) → fib_memo (patterns/recursion.py) (2 leaps)' in p
    assert "your own suggestion, not one of the lesson's" in p
    assert "### Open derivation" not in p


def test_nothing_leaving_the_code_in_hand_is_said():
    assert "No authored derivation leaves the code in hand." in code_derivations_section({**CD, "available": []})


def test_open_derivation_lists_steps_marks_leaps_and_obliges_each():
    s = code_derivations_section({**CD, "active": ACTIVE})
    assert '### Open derivation: "Introduce memoization" [optimize]' in s
    assert "1. ✦ Spot the repeats" in s and "2. Add a memo — A dict parameter." in s
    assert "3. ✦ Check first ← the learner is on this step" in s
    assert "Insight: Same subproblem, same answer." in s and "Check understanding: Can point at a repeat." in s
    assert "View: the tree (scene recursion, step fib)" in s
    assert "Knowledge Graph concepts it draws on: Memoization" in s
    assert "It has 2 conceptual leaps" in s and "MUST address every ✦ leap" in s
    assert "```python\ndef fib(n):" in s


def test_lists_are_recapped_server_side():
    many = [{**EDGE, "id": f"d{i}"} for i in range(100)]
    s = code_derivations_section({**CD, "available": many, "graph": many})
    assert s.count("`d") == 60
