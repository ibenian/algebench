"""Activity Chat in the chat's prompt, and the tools a visual-learning activity uses (backend/activity_chat.py)."""
from backend import activity_chat as A
from backend.agent_tools import ALL_TOOL_DECLS, build_system_prompt, structure_section

ILL = "illustration-" + "a" * 32


def chat(**activity):
    return {"activityChat": {
        "plan": {"title": "Locks", "goal": "know locks", "path": ["Locks", "Inner"],
                 "objectives": [{"text": "explain a deadlock", "criterion": "names the cycle"}],
                 "steps": [{"n": 1, "title": "Read", "kind": "scene", "state": "done"},
                           {"n": 2, "title": "See deadlock", "kind": "visual", "state": "visited", "current": True}]},
        "history": [{"title": "Check", "kind": "assessment", "state": "done", "result": "partial (50%)", "notes": "mixes up the two locks"}],
        "activity": {"title": "See deadlock", "kind": "visual", "why": "to see it", "objectives": ["explain a deadlock"], "concepts": ["Deadlock"],
                     "instructions": "Draw two transactions", "criterion": "explains the cycle", "started": True,
                     "visuals": [{"id": ILL, "kind": "illustration", "title": "Wait-for graph"}], **activity}}}


def test_the_three_contexts_are_in_the_prompt():
    prompt = build_system_prompt({"runtime": chat()})
    for part in ("### Plan Context", "Goal: know locks", "Inside: Locks › Inner", "2. See deadlock (visual, visited) ← they are here",
                 "### Learning History", "Check (assessment): partial (50%). mixes up the two locks", "### Active Activity",
                 "Instructions: Draw two transactions", f"`{ILL}`: illustration \"Wait-for graph\"", "ask ONE question"):
        assert part in prompt, part


def test_off_the_plan_there_is_no_section():
    for runtime in (None, {}, {"activityChat": None}, {"activityChat": {"plan": "x"}}):
        assert A.activity_chat_section(runtime) is None
    assert "Activity Chat" not in build_system_prompt({"runtime": {}})


def test_an_ordinary_step_has_no_activity_rules():
    runtime = chat(kind="scene")
    section = A.activity_chat_section(runtime)
    assert "### Active Activity" in section and "Instructions:" not in section and "finish_activity" not in section


def test_an_activity_not_started_is_not_run():
    section = A.activity_chat_section(chat(started=False))
    assert "have not started it" in section and "ask ONE question" not in section


def test_finish_activity_is_offered_only_while_one_is_under_way():
    assert A.excluded_tools(chat()) == ["present_walkthrough"]
    assert A.excluded_tools({**chat(), "presenter": True}) == []
    for runtime in (None, {}, chat(started=False), chat(kind="scene")):
        assert "finish_activity" in A.excluded_tools(runtime)
        assert "visuals" not in A.excluded_tools(runtime)      # general: plan or no plan
    assert {"visuals", "finish_activity", "draw_diagram"} <= {d.name for d in ALL_TOOL_DECLS}


def test_tool_results():
    assert A.visuals_tool_result({"action": "create", "topic": "locks"})["status"] == "started"
    assert A.visuals_tool_result({"action": "compare", "ids": [ILL]})["status"] == "started"
    for bad in ({}, {"action": "create"}, {"action": "show", "ids": []}, {"action": "finish"}):
        assert A.visuals_tool_result(bad)["status"] == "error"
    assert A.finish_activity_result({"result": "not_met", "summary": "x"}, chat())["status"] == "success"
    assert A.finish_activity_result({"result": "great"}, chat())["status"] == "error"
    assert A.finish_activity_result({"result": "met"}, {})["status"] == "error"


def test_everything_is_capped():
    runtime = chat(instructions="x" * 9000, visuals=[{"id": ILL, "kind": "illustration", "title": "t" * 900}] * 90)
    runtime["activityChat"]["history"] *= 90
    runtime["activityChat"]["plan"]["steps"] *= 90
    assert len(A.activity_chat_section(runtime)) < 20_000


def test_visuals_made_on_the_page_are_listed_by_id():
    section = A.visuals_made_section({"visualsMade": [{"id": ILL, "kind": "illustration", "title": "Graph"}, "junk"]})
    assert ILL in section and "Graph" in section
    assert A.visuals_made_section({"visualsMade": []}) is None and A.visuals_made_section(None) is None


def test_an_illustration_of_no_file_is_named_by_its_title():
    state, _ = structure_section({"visible": [{"where": "the tab", "path": "", "title": "Wait-for graph", "diagram": {}}]})
    assert "\"Wait-for graph\", in the tab" in state[0] and "``" not in state[0]
