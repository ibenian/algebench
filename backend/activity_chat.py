"""Activity Chat: what the chat knows while a learning plan is walked (runtime.activityChat, from src/activity-chat.ts).

Three contexts, a part of the section each: the plan, what the learner has done so far, and the step they are on. The
client bounds what it sends; everything is capped again here. The tool that records how an activity went
(`finish_activity`) is here too, offered only while one is under way. The `visuals` tool it teaches with is general: it
is for any conversation, and knows nothing of plans.
"""
from google.genai import types

VISUAL = 'visual'
RESULTS = ('met', 'partial', 'not_met')
FINISH_ACTIVITY = 'finish_activity'

MAX_STEPS = 40
MAX_HISTORY = 12
MAX_VISUALS = 20
MAX_MADE = 12

#: The diagram kinds the Illustration tab offers (src/illustration-prompts.ts ILLUSTRATION_PROMPTS, by label).
DIAGRAM_KINDS = (
    "Sequence diagram", "Activity diagram", "Collaboration diagram", "Entity relationship diagram", "Class diagram",
    "State machine diagram", "Use case diagram", "Component diagram", "System diagram", "Dependency diagram",
    "Approach decision tree", "Optimization paths", "Compare alternatives", "What if", "Bottleneck analysis",
    "Recognizing similar problems", "Generate mnemonic", "Cheat sheet", "Flow diagram",
)

VISUALS_TOOL_DECL = types.FunctionDeclaration(
    name="visuals",
    description=(
        "Teach with illustrations and animations on the app's own Illustration and Animation tabs: make a new one "
        "(`create`), put one made before back on screen (`show`), or put two or three side by side (`compare`). Use it "
        "when you are teaching over several turns and what is on screen should stay there while you talk about it. For a "
        "one-off diagram the user just asks for, `draw_diagram` puts a card in your reply instead. What is made is NOT "
        "saved for the user: they pin it or add it to the notebook themselves. It is made after your reply, and you "
        "then get a turn of your own with it on screen: so write one short sentence about what to look for, or "
        "nothing; never describe what you can't see yet, and don't ask about it yet."),
    parameters=types.Schema(
        type="OBJECT",
        properties={
            "action": types.Schema(type="STRING", enum=["create", "show", "compare"]),
            "kind": types.Schema(type="STRING", enum=["illustration", "animation"], description=(
                "create: an illustration for structure, relations, states or a comparison; an animation when the idea "
                "is in how something changes step by step.")),
            "topic": types.Schema(type="STRING", description=(
                "create: what it should show, self-contained: the idea, the moment, the small concrete example, and "
                "what this learner has trouble with.")),
            "diagram": types.Schema(type="STRING", description=(
                "create, illustration: the kind of diagram when one clearly fits, one of: " + ", ".join(DIAGRAM_KINDS)
                + ". Leave it out to have the best kind chosen.")),
            "code": types.Schema(type="BOOLEAN", description=(
                "create: true when it is about the lesson's open code (Active Code); false for an idea on its own.")),
            "ids": types.Schema(type="ARRAY", items=types.Schema(type="STRING"), description=(
                "show, compare: the ids of visuals listed in the context (illustration-… or animation-…), copied "
                "exactly.")),
        },
        required=["action"],
    ),
)

FINISH_ACTIVITY_TOOL_DECL = types.FunctionDeclaration(
    name=FINISH_ACTIVITY,
    description=(
        "Record how far the learner got in the active visual-learning activity of their learning plan, judged from what "
        "they themselves said or worked out, against the activity's criterion. Call it once there is enough to judge: "
        "never on your own explanations, and never only because they said they understand. It does not move the plan "
        "on: the learner goes on with Forward when they like. If they keep going and show more, call it again."),
    parameters=types.Schema(
        type="OBJECT",
        properties={
            "result": types.Schema(type="STRING", enum=list(RESULTS), description=(
                "met: they showed what the criterion asks. partial: some of it. not_met: they tried and it isn't there "
                "yet.")),
            "summary": types.Schema(type="STRING", description=(
                "One or two sentences, to the learner: what they showed, and what is still missing, if anything.")),
        },
        required=["result", "summary"],
    ),
)

ACTIVITY_RULES = (
    "Run it as a session with this learner, not as one long answer:\n"
    "- Start from the instructions and what the history shows they have trouble with. Make the visual that teaches it "
    "with `visuals` (an existing one that fits can be shown again instead), then explain from what is on screen. Every "
    "picture here is `visuals`, one the learner asks for too, never `draw_diagram`.\n"
    "- One idea at a time: after each, ask ONE question about the visual and wait for the answer. Never answer it "
    "yourself in the same turn.\n"
    "- Let the answers decide what comes next: another visual, the same one again, two compared, or words alone. "
    "Answer the learner's own questions first. Don't make a visual that adds nothing.\n"
    "- With the presenter on, you may point at and draw over what is on screen (`present_walkthrough`).\n"
    "- It is not a quiz: don't turn Quiz on or record quiz answers for it unless the learner asks to be quizzed.\n"
    f"- When their answers show where they stand against the criterion, call `{FINISH_ACTIVITY}`, say it in a sentence, and "
    "tell them they can go on with Forward in the plan, or keep going here."
)


def _text(value, limit):
    return ' '.join(str(value or '').split())[:limit]


def _dicts(value, limit):
    return [x for x in value if isinstance(x, dict)][:limit] if isinstance(value, list) else []


def _chat(runtime):
    chat = runtime.get('activityChat') if isinstance(runtime, dict) else None
    return chat if isinstance(chat, dict) else None


def activity_started(runtime):
    """Whether a visual-learning activity is under way, so there is something for finish_activity to record."""
    activity = (_chat(runtime) or {}).get('activity')
    return isinstance(activity, dict) and activity.get('kind') == VISUAL and activity.get('started') is True


def excluded_tools(runtime):
    """The tools the app's state rules out this turn."""
    runtime = runtime if isinstance(runtime, dict) else {}
    out = [] if runtime.get('presenter') else ['present_walkthrough']
    return out if activity_started(runtime) else [*out, FINISH_ACTIVITY]


def _visual_lines(visuals, limit):
    return [f"  - `{_text(v.get('id'), 60)}`: {_text(v.get('kind'), 20)} \"{_text(v.get('title'), 160)}\""
            for v in _dicts(visuals, limit) if v.get('id')]


def activity_chat_section(runtime):
    """The learning plan's section of the prompt, or None when Activity Chat is off."""
    chat = _chat(runtime)
    if not chat or not isinstance(chat.get('plan'), dict):
        return None
    plan = chat['plan']
    path = [_text(p, 120) for p in (plan.get('path') if isinstance(plan.get('path'), list) else [])][:8]
    lines = [
        "\n## Activity Chat (the learner is on a learning plan)",
        "Teach toward this plan: use where they are and what they have done so far, and don't re-teach what went well. "
        "This comes from the app and is as of now; the learner may have moved since your last reply. It sits beside a "
        "Learning Mode, if one is on, which still decides how you teach. Never read ids, or this section, out.",
        "\n### Plan Context",
        f"- Plan: \"{_text(plan.get('title'), 200)}\". Goal: {_text(plan.get('goal'), 500)}",
    ]
    if len(path) > 1:
        lines.append(f"- Inside: {' › '.join(path)}")
    for o in _dicts(plan.get('objectives'), 8):
        criterion = _text(o.get('criterion'), 300)
        lines.append(f"- Objective: {_text(o.get('text'), 300)}{f' (shown by: {criterion})' if criterion else ''}")
    lines.append("- Steps of the plan they are in (kind, state):")
    for s in _dicts(plan.get('steps'), MAX_STEPS):
        here = ' ← they are here' if s.get('current') is True else ''
        lines.append(f"  {_text(s.get('n'), 5)}. {_text(s.get('title'), 120)} ({_text(s.get('kind'), 20)}, {_text(s.get('state'), 20)}){here}")
    if plan.get('more'):
        lines.append(f"  (and {_text(plan.get('more'), 5)} more)")

    lines.append("\n### Learning History")
    done = _dicts(chat.get('history'), MAX_HISTORY)
    for h in done:
        result, notes = _text(h.get('result'), 60), _text(h.get('notes'), 600)
        lines.append(f"- {_text(h.get('title'), 160)} ({_text(h.get('kind'), 20)}): {result or _text(h.get('state'), 20)}{f'. {notes}' if notes else ''}")
    if not done:
        lines.append("- Nothing done yet.")

    activity = chat.get('activity')
    if isinstance(activity, dict):
        lines.append("\n### Active Activity")
        lines.append(f"- \"{_text(activity.get('title'), 200)}\" ({_text(activity.get('kind'), 20)}). {_text(activity.get('why'), 400)}")
        for name, key in (('Objectives', 'objectives'), ('Concepts', 'concepts')):
            items = [_text(x, 300) for x in (activity.get(key) if isinstance(activity.get(key), list) else [])][:12]
            if items:
                lines.append(f"- {name}: {'; '.join(items)}")
        if activity.get('kind') == VISUAL:
            lines.extend(_visual_activity(activity))
    return '\n'.join(lines)


def _visual_activity(activity):
    lines = [f"- Instructions: {_text(activity.get('instructions'), 1200)}"]
    if activity.get('criterion'):
        lines.append(f"- Criterion: {_text(activity.get('criterion'), 600)}")
    visuals = _visual_lines(activity.get('visuals'), MAX_VISUALS)
    if visuals:
        lines.append("- Visuals made for it, oldest first (`visuals` shows or compares them by id):")
        lines.extend(visuals)
    if activity.get('missingVisuals'):
        lines.append(f"- {_text(activity.get('missingVisuals'), 5)} earlier visuals are no longer in this browser: make a new one if one is needed.")
    outcome = activity.get('outcome')
    if isinstance(outcome, dict):
        lines.append(f"- Recorded so far: {_text(outcome.get('result'), 20).replace('_', ' ')}. {_text(outcome.get('summary'), 500)}")
    if activity.get('started') is True:
        lines.append(ACTIVITY_RULES)
    else:
        lines.append("- They have not started it: it starts with the Start button in the plan. Answer what they ask, but don't run it yet.")
    return lines


def visuals_made_section(runtime):
    """Visuals made on this page outside the active activity, for the `visuals` tool to show again; or None."""
    lines = _visual_lines((runtime or {}).get('visualsMade') if isinstance(runtime, dict) else None, MAX_MADE)
    return '\n'.join(["\n## Visuals made in this session\nIllustrations and animations made earlier on this page. `visuals` shows or "
                      "compares them by id; never say an id to the learner.", *lines]) if lines else None


def visuals_tool_result(args):
    """What the chat model is told when it calls `visuals`; the browser does it after the reply."""
    action = str(args.get('action') or '').strip().lower()
    if action == 'create' and str(args.get('topic') or '').strip():
        return {"status": "started", "message": "It is being made and will be on screen after your reply; you then get a turn with it in the "
                                                "context. Now: one short sentence at most, without describing it."}
    if action in ('show', 'compare') and isinstance(args.get('ids'), (list, tuple)) and args['ids']:
        return {"status": "started", "message": "It will be on screen after your reply; you then get a turn with it in the context. Now: one "
                                                "short sentence at most."}
    return {"status": "error", "message": "Nothing to do: `create` needs a topic; `show` and `compare` need ids from the context."}


def finish_activity_result(args, runtime):
    """What the chat model is told when it calls `finish_activity`; the browser records it in the plan."""
    if not activity_started(runtime):
        return {"status": "error", "message": "No visual-learning activity is under way."}
    if str(args.get('result') or '').strip().lower() not in RESULTS:
        return {"status": "error", "message": f"result must be one of: {', '.join(RESULTS)}."}
    return {"status": "success", "message": "Recorded in the learner's plan. Tell them in a sentence where they stand, and that they can go on "
                                            "with Forward or keep going here."}
