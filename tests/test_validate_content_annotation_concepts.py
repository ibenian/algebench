"""validate_content: a code annotation's Knowledge Graph concepts should be this lesson's."""

from scripts.validate_content import check_annotation_concepts


def _lesson(concepts):
    return {
        'knowledgeGraph': {'concepts': [{'id': 'dsa.prim'}, {'id': 'dsa.heap'}]},
        'codeFiles': [{'id': 'f', 'annotations': [{'text': 'note', 'concepts': concepts}, {'text': 'plain'}]}],
    }


def test_known_concepts_pass():
    assert check_annotation_concepts(_lesson({'main': 'dsa.prim', 'related': ['dsa.heap']})) == []


def test_unknown_concept_warns_with_its_place():
    warnings = check_annotation_concepts(_lesson({'main': 'dsa.prim', 'related': ['dsa.nope']}))
    assert len(warnings) == 1
    assert warnings[0].startswith('codeFiles[0].annotations[0].concepts:') and 'dsa.nope' in warnings[0]


def test_no_knowledge_graph_warns_for_each_id():
    data = {'codeFiles': [{'annotations': [{'text': 't', 'concepts': {'main': 'a', 'related': ['b']}}]}]}
    assert len(check_annotation_concepts(data)) == 2
