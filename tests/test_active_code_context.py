"""build_system_prompt renders runtime.activeCode — the code executing now, from the Code panel
(window.algebenchGetActiveCode in src/code-panel.ts)."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from backend.agent_tools import active_code_section, build_system_prompt

CODE = {
    "path": "graphs/dijkstra.py",
    "lines": [{"line": 12, "text": "            if d + w < dist[v]:"}],
    "section": {"title": "Relax each edge: a shorter way?", "from": 11, "to": 15,
                "hint": "If going through u is shorter, lower v's distance."},
    "scope": {"from": 4, "to": 16, "source": "\n".join(f"line{i}" for i in range(4, 17))},
}


def _prompt(code):
    return build_system_prompt({"runtime": {"activeCode": code}, "currentScene": {}})


def test_executing_line_is_in_current_state_with_its_section():
    p = _prompt(CODE)
    assert ('- **Executing code:** `graphs/dijkstra.py` line 12: `if d + w < dist[v]:` — section '
            '"Relax each edge: a shorter way?" (lines 11–15)') in p


def test_active_code_block_numbers_the_function_and_marks_the_line():
    p = _prompt(CODE)
    assert "## Active Code\n`graphs/dijkstra.py`, lines 4–16; ▶ marks the line executing now" in p
    assert "▶ 12  line12" in p
    assert "  11  line11" in p and "   4  line4" in p
    assert "Section hint: If going through u is shorter" in p
    # The block comes after the Current State lines, before the lesson structure.
    assert p.index("**Executing code:**") < p.index("## Active Code")


def test_long_function_is_capped():
    big = dict(CODE, scope={"from": 1, "to": 200, "source": "\n".join("x" for _ in range(200))})
    block = active_code_section(big)[1]
    assert "lines 1–80;" in block and block.count("\n  ") + block.count("\n▶") <= 80


def test_missing_or_malformed_code_adds_nothing():
    for bad in (None, {}, {"path": "a.py", "lines": [], "scope": {"from": 1, "source": "x"}},
                {"path": "a.py", "lines": [{"line": 1, "text": "x"}]}):
        assert active_code_section(bad) is None
    assert "Active Code" not in _prompt(None)



def test_a_code_mode_the_user_fixed_is_told_to_the_agent():
    code = {"path": "a.py", "lines": [{"line": 2, "text": "x = 1"}], "scope": {"from": 1, "to": 2, "source": "def f():\n    x = 1"}}
    on = {"activeCode": code, "presenter": True}
    assert "choose what teaches" in build_system_prompt({"runtime": on, "currentScene": {}})
    fixed = build_system_prompt({"runtime": {**on, "presenterCode": "only"}, "currentScene": {}})
    assert "always walk through the code alone" in fixed and "choose what teaches" not in fixed


def test_a_fixed_code_mode_is_told_even_with_no_code_running():
    """A file open in the Code panel but not running (an index scene): fullscreen's "only" still reaches the agent."""
    fixed = build_system_prompt({"runtime": {"presenter": True, "presenterCode": "only"}, "currentScene": {}})
    assert "always walk through the code alone" in fixed


def test_pseudocode_shown_for_the_running_code_is_the_active_code_with_no_executing_line():
    code = {'path': 'i/bucket.pseudo', 'lines': [],
            'section': {'title': 'Refill', 'from': 5, 'to': 12},
            'scope': {'from': 5, 'to': 7, 'source': 'Function Allow-Request(user, now):\n    If new:\n        tokens ← capacity'},
            'pseudocodeOf': {'path': 'i/bucket.py', 'line': 7, 'text': '        tokens = min(self.capacity, tokens)'}}
    state, block = active_code_section(code)
    assert '`i/bucket.pseudo`' in state and 'section "Refill"' in state and '`i/bucket.py` line 7' in state
    assert 'Answer about the pseudocode' in state
    assert '▶' not in block and 'no trace of its own' in block and '5  Function Allow-Request' in block
    # Without the pairing, an active code with no lines is still nothing.
    assert active_code_section({**code, 'pseudocodeOf': None}) is None


def test_a_proof_text_shown_is_what_questions_are_about_not_the_code():
    code = {'path': 'proofs/p.proof', 'lines': [], 'section': {'title': 'Swap', 'from': 2, 'to': 2},
            'scope': {'from': 1, 'to': 2, 'source': 'Claim: x\n    So x'}, 'proofText': {'title': 'Why x'}}
    state, block = active_code_section(code)
    assert '"Why x"' in state and '"Swap" (its lines 2–2)' in state and 'not the lesson\'s code' in state and '`code`: "only"' in state
    assert '## Proof Text' in block and '2      So x' in block and '▶' not in block
