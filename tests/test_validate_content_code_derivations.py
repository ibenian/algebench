"""validate_content: codeDerivations name real code, have unique ids, and keep leaps well-formed."""

import re
from pathlib import Path

from scripts.validate_content import KNOWN_DERIVATION_INTENTS, check_code_derivations

SOURCE = "def fib(n):\n    return n\n\ndef fib_memo(n, memo):\n    return n\n"


def _lesson(*derivations, concepts=('dsa.memoization',)):
    return {
        'knowledgeGraph': {'concepts': [{'id': c} for c in concepts]},
        'codeFiles': [{'id': 'rec', 'path': 'rec.py', 'source': SOURCE}],
        'codeDerivations': list(derivations),
    }


def _d(id='memo', frm=None, to=None, intent='optimize', steps=None, **extra):
    return {'id': id, 'title': 'Memoize', 'intent': intent,
            'from': frm or {'file': 'rec', 'function': 'fib'}, 'to': to or {'file': 'rec', 'function': 'fib_memo'},
            'steps': steps if steps is not None else [{'id': 'a', 'title': 'A', 'leap': {'insight': 'reuse'}}, {'id': 'b', 'title': 'B'}],
            **extra}


def test_a_valid_derivation_passes():
    assert check_code_derivations(_lesson(_d(concepts=['dsa.memoization']))) == ([], [], 1)


def test_no_derivations_is_fine():
    assert check_code_derivations({}) == ([], [], 0)


def test_duplicate_ids_error():
    errors, _, _ = check_code_derivations(_lesson(_d(), _d()))
    assert any('duplicate id' in e for e in errors)


def test_missing_file_and_function_error():
    errors, _, _ = check_code_derivations(_lesson(_d(frm={'file': 'nope'}), _d(id='x', to={'file': 'rec', 'function': 'fib_table'})))
    assert any("no codeFiles entry with id 'nope'" in e for e in errors)
    assert any("no top-level function 'fib_table'" in e for e in errors)


def test_whole_file_end_is_allowed():
    errors, _, _ = check_code_derivations(_lesson(_d(to={'file': 'rec'})))
    assert errors == []


def test_self_loop_errors_but_cycles_do_not():
    errors, _, _ = check_code_derivations(_lesson(_d(to={'file': 'rec', 'function': 'fib'})))
    assert any('same implementation' in e for e in errors)
    back = _d(id='back', frm={'file': 'rec', 'function': 'fib_memo'}, to={'file': 'rec', 'function': 'fib'}, intent='simplify')
    assert check_code_derivations(_lesson(_d(), back))[0] == []


def test_intent_must_be_kebab_and_unknown_warns():
    errors, _, _ = check_code_derivations(_lesson(_d(intent='Speed Up')))
    assert any('.intent' in e for e in errors)
    errors, warnings, _ = check_code_derivations(_lesson(_d(intent='parallelize')))
    assert errors == [] and any("'parallelize'" in w for w in warnings)


def test_steps_need_unique_ids_and_leaps_need_insight():
    steps = [{'id': 'a', 'title': 'A'}, {'id': 'a', 'title': 'Again', 'leap': {'reasoning': 'no insight'}}]
    errors, _, _ = check_code_derivations(_lesson(_d(steps=steps)))
    assert any("duplicate step id 'a'" in e for e in errors)
    assert any('must state its insight' in e for e in errors)
    errors, _, _ = check_code_derivations(_lesson(_d(steps=[])))
    assert any('at least one step' in e for e in errors)


def test_unknown_concept_warns():
    _, warnings, _ = check_code_derivations(_lesson(_d(concepts=['dsa.nope'])))
    assert len(warnings) == 1 and 'dsa.nope' in warnings[0]


def test_known_intents_match_the_frontend():
    ts = (Path(__file__).resolve().parents[1] / 'src' / 'code-derivations.ts').read_text()
    block = ts.split('DERIVATION_INTENTS', 1)[1].split('};', 1)[0]
    assert tuple(re.findall(r'^\s+([a-z][a-z-]*): \{label', block, re.M)) == KNOWN_DERIVATION_INTENTS


def test_the_example_lesson_validates():
    import json
    data = json.loads((Path(__file__).resolve().parents[1] / 'scenes' / 'draft' / 'common-algorithm-patterns.json').read_text())
    errors, warnings, count = check_code_derivations(data)
    # Every derivation the lesson authors is checked, and none has a problem.
    assert (errors, warnings, count) == ([], [], len(data['codeDerivations']))
