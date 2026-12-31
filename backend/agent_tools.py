"""Agent tool declarations and system prompt builder for AlgeBench."""

import json
import math
import re
import os
from google.genai import types
from gemini_live_tools import safe_eval_math, eval_math_sweep, MATH_NAMES, HAS_NUMPY

from backend import activity_chat
from backend.util import reply_language

NAVIGATE_TOOL_DECL = types.FunctionDeclaration(
    name="navigate_to",
    description="Navigate to a specific scene and step. When the user says 'next', advance by ONE step within the CURRENT scene (current step + 1). Only change the scene number when the user asks for a different topic. Always check Current State in the system prompt for your current scene and step before navigating.",
    parameters=types.Schema(
        type="OBJECT",
        properties={
            "scene": types.Schema(type="INTEGER", description="Scene number (1-based). Scene 1 is the first scene, scene 2 is the second, etc."),
            "step": types.Schema(type="INTEGER", description="Step number within the scene. 0 = root/base scene (before any steps). 1 = first step, 2 = second step, etc."),
            "reason": types.Schema(type="STRING", description="Brief user-facing explanation of why navigating here"),
        },
        required=["scene", "step"],
    ),
)

SET_CAMERA_TOOL_DECL = types.FunctionDeclaration(
    name="set_camera",
    description="Set the 3D camera angle. Either use a named preset view OR specify a custom position. The available view names are listed in the current state context.",
    parameters=types.Schema(
        type="OBJECT",
        properties={
            "view": types.Schema(
                type="STRING",
                description="Name of a preset camera view (e.g. 'iso', 'top', 'right'). Use this instead of position/target when a preset fits.",
            ),
            "position": types.Schema(
                type="ARRAY",
                items=types.Schema(type="NUMBER"),
                description="Custom camera position as [x, y, z] in data coordinates (same coordinate system as scene elements and range). Ignored if view is set.",
            ),
            "target": types.Schema(
                type="ARRAY",
                items=types.Schema(type="NUMBER"),
                description="Point the camera looks at as [x, y, z] (defaults to [0,0,0]). Only used with position.",
            ),
            "zoom": types.Schema(
                type="NUMBER",
                description="Zoom multiplier. Values > 1 zoom in (closer), < 1 zoom out (farther). Only used with position.",
            ),
            "reason": types.Schema(type="STRING", description="Brief explanation of why this angle is useful"),
        },
        required=[],
    ),
)

BUILD_SCENE_TOOL_DECL = types.FunctionDeclaration(
    name="build_scene",
    description=(
        "Author a new 3D scene, or rebuild an existing one, from a plain-English "
        "description. Call this whenever the user asks for a visualization that does "
        "not exist yet ('graph y = sin(x)', 'add a scene about torque') or asks to "
        "redo one ('rebuild scene 3 with the unit circle shown').\n\n"
        "DO NOT write scene JSON yourself — you describe WHAT to show and a dedicated "
        "scene-building expert produces it. Say what should be visible and why it "
        "matters pedagogically; do not specify coordinates, colours, or element types.\n\n"
        "The client applies the result and navigates to the scene, so do NOT call "
        "navigate_to afterwards. The expert may come back with ONE clarifying question, "
        "which the client shows to the user — when it does, wait for their answer and "
        "call build_scene again with it folded into `intent`.\n\n"
        "WHEN A BUILD FAILS you will see a turn in the conversation beginning \"I "
        "couldn't build that:\" followed by the reason. That reason is precise — it "
        "names the element and the field it objected to — and the failed scene stays "
        "in the lesson showing it, so the user can read it too. Do not simply repeat "
        "the reason back to them. Read it, work out what to do differently, and "
        "PROPOSE THAT CONCRETELY: a curve instead of many line segments, fixed values "
        "instead of an unsupported shape, a simpler scene that still makes the point. "
        "Offer to try it. A failure the user has to diagnose themselves is worse than "
        "no answer."
    ),
    parameters=types.Schema(
        type="OBJECT",
        properties={
            "intent": types.Schema(
                type="STRING",
                description=(
                    "What the scene should show and teach, in prose. Include the maths "
                    "the user named. Good: 'Show the sine wave y = A sin(kx) with the "
                    "amplitude and frequency adjustable, so the learner sees which part "
                    "of the formula controls which part of the shape.' Bad: 'a sine "
                    "wave'.\n"
                    "The builder can place points, vectors, lines, text, axes and a "
                    "grid, animated or static; CURVES, both y = f(x) graphs and "
                    "parametric ones (circles, helices); and SLIDERS that make any "
                    "coordinate interactive — ask for those when the user wants to "
                    "vary something. It has no polygons, spheres, surfaces, planes or "
                    "vector fields yet, so do not ask for those."
                ),
            ),
            "op": types.Schema(
                type="STRING",
                description=(
                    "'insert' (default) to add a new scene, 'replace' to rebuild an "
                    "existing one. Use 'replace' only when the user asked to change a "
                    "scene that already exists."
                ),
            ),
            "scene": types.Schema(
                type="INTEGER",
                description=(
                    "Scene number, 1-BASED, exactly as in navigate_to. For 'replace' "
                    "this is the scene being rebuilt and is REQUIRED. For 'insert' the "
                    "new scene takes this position; omit it to append at the end."
                ),
            ),
        },
        required=["intent"],
    ),
)


SET_SLIDERS_TOOL_DECL = types.FunctionDeclaration(
    name="set_sliders",
    description="Animate one or more sliders to target values. Use this to demonstrate how changing parameters affects the visualization. Each slider animates smoothly over ~800ms. Only use when sliders are active (listed in Current State).",
    parameters=types.Schema(
        type="OBJECT",
        properties={
            "values": types.Schema(
                type="OBJECT",
                description="Map of slider ID to target numeric value, e.g. {\"ax\": 4, \"bx\": 2}. Slider IDs are listed in the Active sliders section of Current State.",
            ),
        },
        required=["values"],
    ),
)


from gemini_live_tools import safe_eval_math, eval_math_sweep, MATH_NAMES, HAS_NUMPY

from backend.util import reply_language


def _build_eval_math_description():
    """Build tool description dynamically from the actual MATH_NAMES registry."""
    # Constants: names whose values are plain numbers
    constants = sorted(k for k, v in MATH_NAMES.items() if isinstance(v, (int, float)))
    # Functions: everything else
    functions = sorted(k for k in MATH_NAMES if k not in constants)

    desc = (
        "Evaluate a math expression and return the exact numeric result. "
        "Use this to compute magnitudes, dot products, angles, areas, or any formula — "
        "so you can cite precise numbers rather than approximating. "
        "Current slider values are automatically available as variables by their ID.\n\n"
        "IMPORTANT: Use PYTHON syntax, not JavaScript. "
        "sin(x) not Math.sin(x), sqrt(x) not Math.sqrt(x), x**2 not x^2.\n\n"
        f"Available functions: {', '.join(functions)}.\n"
        f"Available constants: {', '.join(constants)}.\n\n"
        "VECTOR/MATRIX usage: pass vectors/matrices as variables (lists or nested lists), "
        "e.g. variables={a: [1,2,3], M: [[1,2],[3,4]]}. "
        "Use vec([x,y,z]) to construct a vector inline. "
        "Use A @ b for matrix-vector multiply."
    )
    if not HAS_NUMPY:
        desc += " (Note: numpy not available — vector/matrix functions disabled.)"
    return desc


EVAL_MATH_TOOL_DECL = types.FunctionDeclaration(
    name="eval_math",
    description=_build_eval_math_description(),
    parameters=types.Schema(
        type="OBJECT",
        properties={
            "expression": types.Schema(
                type="STRING",
                description=(
                    "PYTHON syntax (not JavaScript): use sin(x) not Math.sin(x), "
                    "sqrt(x) not Math.sqrt(x), x**2 not x^2 or Math.pow(x,2). "
                    "Scalar examples: 'sqrt(ax**2 + ay**2 + az**2)', 'degrees(atan2(ay, ax))'. "
                    "Vector examples (pass vectors via variables): "
                    "'norm(a)', 'dot(a, b)', 'angle(a, b)', 'normalize(a)', "
                    "'proj(a, b)', 'A @ b', 'det(M)'. "
                    "Inline vector literal: 'norm(vec([3,4,0]))'."
                ),
            ),
            "variables": types.Schema(
                type="OBJECT",
                description=(
                    "Optional name→value bindings. Scalars (numbers) and vectors/matrices "
                    "(lists or nested lists) are both accepted. "
                    "Slider IDs are injected automatically as scalars. "
                    "Example: {a: [1,2,3], b: [4,5,6], M: [[1,2],[3,4]]}. "
                    "Keys are plain identifiers — do NOT quote them."
                ),
            ),
            "sweep_var": types.Schema(
                type="STRING",
                description="Variable to sweep over, e.g. 'x' or 'theta'. Required when using sweep_start/sweep_end or sweep_values.",
            ),
            "sweep_start": types.Schema(type="NUMBER", description="Sweep range start value."),
            "sweep_end": types.Schema(type="NUMBER", description="Sweep range end value."),
            "sweep_steps": types.Schema(type="INTEGER", description="Number of points in the sweep (default 64)."),
            "sweep_values": types.Schema(
                type="ARRAY",
                items=types.Schema(type="NUMBER"),
                description="Explicit list of values to sweep over (alternative to sweep_start/sweep_end/sweep_steps).",
            ),
            "store_as": types.Schema(
                type="STRING",
                description=(
                    "Store the result in agent memory under this key instead of returning the full value. "
                    "Use short descriptive names like 'sin_pts', 'froms', 'eigenvals'. "
                    "Stored values are automatically available as variables in future eval_math expressions. "
                    "Always use store_as for large arrays (sweep results, matrices) to keep context small."
                ),
            ),
        },
        required=["expression"],
    ),
)


MEM_GET_TOOL_DECL = types.FunctionDeclaration(
    name="mem_get",
    description=(
        "Retrieve a value from agent memory by key. "
        "Returns the stored value (scalar, list, or nested list). "
        "Use to inspect what's stored, verify a value, or pass it to another context. "
        "Call mem_get('?') to list all stored keys."
    ),
    parameters=types.Schema(
        type="OBJECT",
        properties={
            "key": types.Schema(
                type="STRING",
                description="Memory key to retrieve. Pass '?' to list all stored keys and their shapes.",
            ),
        },
        required=["key"],
    ),
)

MEM_SET_TOOL_DECL = types.FunctionDeclaration(
    name="mem_set",
    description=(
        "Store any value in agent memory under a key. "
        "Use for scalars, vectors, matrices, or any data you want to reference later. "
        "Stored values can be referenced as variables in eval_math. "
        "Prefer eval_math store_as for computed results; use mem_set for literals you already have."
    ),
    parameters=types.Schema(
        type="OBJECT",
        properties={
            "key": types.Schema(
                type="STRING",
                description="Key to store under. Short descriptive name, e.g. 'origin', 'basis_x', 'pts'.",
            ),
            "value": types.Schema(
                type="OBJECT",
                description="Value to store. Can be a number, list, nested list, or any JSON-serializable data.",
            ),
        },
        required=["key", "value"],
    ),
)


SET_PRESET_PROMPTS_TOOL_DECL = types.FunctionDeclaration(
    name="set_preset_prompts",
    description="Set suggested prompt chips above the chat input. Users see these as clickable buttons — click sends immediately, shift-click fills the input for editing. Pass an empty list to clear all chips. Use proactively to suggest relevant follow-ups after explaining a concept or completing a task. Call at most once per turn — calling it twice replaces the first set.",
    parameters=types.Schema(
        type="OBJECT",
        properties={
            "prompts": types.Schema(
                type="ARRAY",
                items=types.Schema(type="STRING"),
                description="Prompt strings to display as chips. 2-5 suggestions recommended. Keep each under 60 characters.",
            ),
        },
        required=["prompts"],
    ),
)


SET_INFO_OVERLAY_TOOL_DECL = types.FunctionDeclaration(
    name="set_info_overlay",
    description="Add or update a floating info overlay on the 3D canvas. Overlays render LaTeX and live math that updates automatically when sliders change. Use {{slider_id}} / {{expression}} placeholders for live values. Use proactively to show matrix representations, formulas, or key values while users explore a scene. To remove all overlays, call `clear_info_overlays` instead.",
    parameters=types.Schema(
        type="OBJECT",
        properties={
            "id": types.Schema(
                type="STRING",
                description="Stable, unique identifier for this overlay (e.g. 'matrix', 'formula', 'energy'). Reuse the same id to update an existing overlay; pick a new id for a distinct overlay.",
            ),
            "content": types.Schema(
                type="STRING",
                description="Content to display — same rendering as step captions: $...$ inline math, $$...$$ display math, plain text, \\n for line breaks. Use {{slider_id}} / {{expression}} for live values, e.g. '$$\\\\begin{pmatrix} {{a}} & {{b}} \\\\\\\\ {{c}} & {{d}} \\\\end{pmatrix}$$'. CRITICAL: only double-brace placeholders are evaluated; single-brace {id} is not evaluated.",
            ),
            "position": types.Schema(
                type="STRING",
                description="Position on canvas: 'top-left' (default), 'top-right', 'top-center', 'bottom-left', or 'bottom-right'.",
            ),
        },
        required=["id", "content"],
    ),
)

CLEAR_INFO_OVERLAYS_TOOL_DECL = types.FunctionDeclaration(
    name="clear_info_overlays",
    description="Remove all currently-displayed info overlays from the 3D canvas. Use to wipe the slate before showing a different set of overlays, or when overlays no longer apply to the current step. Takes no parameters.",
    parameters=types.Schema(
        type="OBJECT",
        properties={},
    ),
)

NAVIGATE_PROOF_TOOL_DECL = types.FunctionDeclaration(
    name="navigate_proof",
    description="Navigate to a specific step in the current mathematical proof or derivation. Use to walk through proofs step by step, jump to key steps, or return to the goal overview.",
    parameters=types.Schema(
        type="OBJECT",
        properties={
            "step": types.Schema(
                type="INTEGER",
                description="Proof step number (1-based). 0 = show goal overview. 1 = first step, etc.",
            ),
            "reason": types.Schema(
                type="STRING",
                description="Brief explanation of why navigating to this step (used for narration).",
            ),
        },
        required=["step"],
    ),
)

DERIVE_PROOF_TOOL_DECL = types.FunctionDeclaration(
    name="derive_proof_animation",
    description=(
        "Generate a step-by-step, SymPy-verified proof/derivation animation on the "
        "semantic graph — identical to the user clicking a node's 'Derive' button, "
        "but initiated by you. The derivation is computed on the client and docked "
        "into the graph for the CURRENT step, where it persists even if the user "
        "navigates away. Use when the user asks to derive, prove, simplify, or show "
        "how to get to an expression. This is fire-and-forget: it appears on the "
        "graph, NOT in chat — do not write out the steps yourself; just tell the user "
        "you're deriving it. It auto-switches to the Math (semantic graph) view to "
        "show the result, so it works even from the 3D scene. The current step must "
        "HAVE a semantic graph — if it doesn't, the tool reports back and you should "
        "ask the user to navigate to a step that has one. Provide TARGET; "
        "optionally a START and/or a natural-language prompt:\n"
        "  • start + target — derive from start to target.\n"
        "  • start + target + prompt — derive with extra guidance.\n"
        "  • target only — start from a sensible point in the current proof's givens."
    ),
    parameters=types.Schema(
        type="OBJECT",
        properties={
            "target_latex": types.Schema(
                type="STRING",
                description="The expression to derive / arrive at, as LaTeX (no surrounding $). Required.",
            ),
            "start_latex": types.Schema(
                type="STRING",
                description="Optional starting expression as LaTeX. Omit to start from a given/inferred point in the current proof.",
            ),
            "prompt": types.Schema(
                type="STRING",
                description="Optional natural-language guidance for the derivation (e.g. 'use the quadratic formula', 'differentiate term by term').",
            ),
            "reason": types.Schema(
                type="STRING",
                description="Brief user-facing explanation of what's being derived (used for narration).",
            ),
        },
        required=["target_latex"],
    ),
)

CONTROL_COACH_TOOL_DECL = types.FunctionDeclaration(
    name="control_coach",
    description=(
        "Control the guided-tour 'Coach' overlay (the onboarding tour reachable from the Tour "
        "button at top-right). Use when the user asks to start, reset, stop/hide, resume, or jump "
        "to a part of the tour — e.g. 'reset the tour', 'start the tour', 'show me the math tab "
        "step', 'turn off the tour', 'next tip'. The current tour state (active, current step, "
        "completed steps, all step ids/titles) is provided in the runtime context as `coach`, so "
        "answer questions about the tour from that context and only call this tool to CHANGE state."
    ),
    parameters=types.Schema(
        type="OBJECT",
        properties={
            "action": types.Schema(
                type="STRING",
                enum=["start", "reset", "stop", "goto", "next", "prev", "status"],
                description=(
                    "What to do: 'start' (open/resume the tour, optionally at a step), "
                    "'reset' (clear progress and start over from the beginning), "
                    "'stop' (dismiss/hide the tour), 'goto' (jump to a specific step — requires "
                    "`step`), 'next'/'prev' (advance/go back one step), 'status' (no-op; read "
                    "tour state from the `coach` context instead)."
                ),
            ),
            "step": types.Schema(
                type="STRING",
                description=(
                    "For action 'goto' (or optional for 'start'): which step to jump to. Accepts a "
                    "step id (e.g. 'math-tab', 'proof-panel', 'viewport-sliders'), a 1-based step "
                    "number, or a fuzzy title match. See the `coach.steps` list in the runtime context."
                ),
            ),
        },
        required=["action"],
    ),
)

ALL_TOOL_DECLS = [
    NAVIGATE_TOOL_DECL,
    SET_CAMERA_TOOL_DECL,
    # Replaces the retired `add_scene`, which had the model emit scene JSON
    # inline as tool arguments and was disabled for unreliable output. Here the
    # agent only says what to build; the `build_scene` expert composes and
    # validates the scene, and the client applies it as an undoable BuildOp.
    BUILD_SCENE_TOOL_DECL,
    SET_SLIDERS_TOOL_DECL,
    EVAL_MATH_TOOL_DECL,
    MEM_GET_TOOL_DECL,
    MEM_SET_TOOL_DECL,
    SET_PRESET_PROMPTS_TOOL_DECL,
    SET_INFO_OVERLAY_TOOL_DECL,
    CLEAR_INFO_OVERLAYS_TOOL_DECL,
    NAVIGATE_PROOF_TOOL_DECL,
    DERIVE_PROOF_TOOL_DECL,
    CONTROL_COACH_TOOL_DECL,
]

PRESENT_WALKTHROUGH_TOOL_DECL = types.FunctionDeclaration(
    name="present_walkthrough",
    description=(
        "Answer by presenting: take over the view and walk the user through it with a laser pointer, speaking, "
        "pointing at cells, labels and objects, circling them, typing short lines (math, arithmetic, code) on a "
        "scratchpad over the view, drawing hand-drawn arrows between things, and moving the execution slider when a "
        "later state shows it best. "
        "Only available while the user has the presenter switched on (see `presenter` in the runtime context). Use it "
        "for any question about what is on screen (why a value is what it is, what a step does, how the run gets "
        "somewhere); answer in text only what the view can't show (a general concept, small talk, a request for code "
        "or a definition). It is also how to WRITE or DRAW over the view while the presenter is on: a request to "
        "write something on the scratchpad, show a calculation, or draw an arrow goes here (say what to write and "
        "where in `question`), not to set_info_overlay. It can also play a short ANIMATION of data structures (an "
        "array insert shifting each element, a stack's pushes and pops, a hash map's puts and lookups, a heap "
        "sifting, two alternatives compared), each operation moving as it really works and narrated: when the user "
        "asks to animate, to see an operation happen, or for a visual dry run, ask for an animation in `question` (in "
        "those words, \"animate ...\"), never for drawings or arrows instead. Animations are not only for code or for "
        "what is on screen: any idea where data changes (a lock table, a waiting queue, a conflict graph, a cache) "
        "can be animated on its own small example, in any lesson, about any topic the user asks for. The walk-through speaks the whole "
        "answer, so when you call it, write at most one short sentence yourself, never the explanation."),
    parameters=types.Schema(
        type="OBJECT",
        properties={
            "question": types.Schema(type="STRING", description="What to present: the user's question, made self-contained if it refers back to earlier turns. Keep how the user asked for it to be shown: asked to draw, it says to draw it on the scratchpad; asked for the scene, on the scene; asked to animate (or to see it happen, a visual dry run), it says to animate it. Without that the walk-through may only point and step through the run. When the Session Contributors section lists AI contributors (unmuted ones take part in walk-throughs too) and the user speaks to one of them (asks the Curious Student to explain, lets the Skeptic answer), keep that in the question: who is to explain or answer."),
            "code": types.Schema(type="STRING", enum=["off", "with", "only"], description=(
                "Whether the walk-through also points at the lesson's code (the Code panel on the left: it is brought "
                "into view and scrolled to each line pointed at). Only when the lesson has code (Active Code in the "
                "context). Choose by what teaches best: \"with\" walks the view and the code together, tying each "
                "line to what it does on screen (which line updates this value, why the run went here, how this "
                "code produces that picture); \"only\" walks through the code alone, line by line (what this "
                "function does, walk me through the code, explain this loop), stepping the run where a later state "
                "shows a line at work; \"off\" (the default) when the code adds nothing (the idea, the picture, a "
                "value on screen). Asked to show the code, or not to, follow that.")),
            "structure": types.Schema(type="STRING", enum=["off", "with", "only"], description=(
                "Whether the walk-through also points at the open file's STRUCTURE DIAGRAM (the data structures the "
                "code works on, in the Code panel's Illustration tab, also called the Structure tab: it is brought into view and scrolled to each part "
                "pointed at, even when it is not on screen now). Only when the context says a structure diagram "
                "exists. \"only\" walks through the diagram itself (asked about the diagram, its shapes, links or "
                "pointers, or asked from its own Ask-AI buttons: summarize it, what is this element); \"with\" points "
                "at it alongside the view and the code where it shows best what happens to the data; \"off\" (the "
                "default) when it adds nothing.")),
        },
        required=["question"],
    ),
)
ALL_TOOL_DECLS.append(PRESENT_WALKTHROUGH_TOOL_DECL)

SET_LANGUAGE_TOOL_DECL = types.FunctionDeclaration(
    name="set_language",
    description=(
        "Change the language you talk to the user in, when they ask for it (\"answer in Turkish\", \"switch to "
        "Spanish\", \"can we speak German?\"). It changes the app's language setting, so chat replies, hints, "
        "walk-throughs and speech all follow it. Never call it on your own because the user wrote in another "
        "language; only when they ask. After the call, reply in the new language."),
    parameters=types.Schema(
        type="OBJECT",
        properties={
            "language": types.Schema(type="STRING", description="The language's name in English, at most 20 characters, e.g. \"Turkish\", \"Spanish\", \"Chinese (Simplified)\", \"English (US)\"."),
        },
        required=["language"],
    ),
)
ALL_TOOL_DECLS.append(SET_LANGUAGE_TOOL_DECL)

# ---- Learning Mode: how the tutor teaches (Teach, Mentor, Quiz), state the app keeps, not read from the history ----
# The mode says HOW the tutor works with the learner; the scope (kept with it) says WHAT material it works from. The
# tutor asks for a mode with `set_learning_mode`; the app applies it, keeps it (the status pill, a reload) and sends it
# back as `runtime.learningMode` on every request. Its rules live here, one block per mode, in the shared prompt.

LEARNING_MODES = ('teach', 'mentor', 'quiz')
LEARNING_MODE_NAMES = {'teach': 'Teach Mode', 'mentor': 'Mentor Mode', 'quiz': 'Quiz Mode'}
#: Where the material comes from. Lesson scopes are the lesson's own (the Quiz chip's "this lesson" is `lesson`); graph
#: scopes read the Knowledge Graph section (a concept, the route picked, the visible view, or the whole graph).
LEARNING_SOURCES = ('lesson', 'scene', 'graph_view', 'graph_concept', 'graph_route', 'graph_global')

#: How a quiz runs, every turn it is on (the Quiz chip's former prompt, now carried by the state). Unchanged by the
#: generalization into Learning Mode: a lesson quiz behaves exactly as before.
QUIZ_MODE_RULES = (
    "Ask one question at a time about this lesson, starting with what is on screen. After each answer, tell the "
    "learner briefly whether they are right and why, then ask the next question, a little harder each time. Call "
    "`record_quiz_answer` once for every answer you judge, in the same reply, before you write it. When the "
    "learner asks for a question about a topic another scene or step covers (see Lesson Structure), call `navigate_to` "
    "to it first, in the same reply, and ask the question there, about its view: that request is the navigation. "
    "When the learner asks to predict what happens next in a scenario (a Next Move question), or the idea is best "
    "tested that way (who waits, which value a read returns, whether it deadlocks), call `notebook` with action "
    "next_question, kind next-move: the notebook plays the scenario, pauses for the prediction and judges it.")

#: A quiz over a Knowledge Graph scope: the same one-question-at-a-time quiz, its questions drawn from the graph.
QUIZ_GRAPH_RULES = (
    "The scope is the Knowledge Graph, so the questions come from it, starting from the scope rather than the scene on "
    "screen (the Learning Scope below, and the Knowledge Graph section): what a concept is, how two related concepts are linked and why, what depends on what, the hops of the "
    "route picked, how two related concepts compare, and which concept or pattern a given problem reduces to. Ask "
    "about a concept over the place this lesson shows it (`navigate_to` it first), or another lesson does "
    "(`open_lesson` it first), or with `show_concept` when no lesson shows it: never over a scene that doesn't show "
    "it.")

SHOW_WHERE_TAUGHT = (
    "The view must match what you explain. Before a concept, go where this lesson shows it: `navigate_to` the place "
    "the Learning Scope (or the Knowledge Graph section) lists for it as shown at, in the same reply and before you "
    "explain it. When only another lesson shows it (listed as shown in other lessons), `open_lesson` it at that "
    "place instead, then explain it there. When no lesson shows it, bring it up with `show_concept` and explain it in "
    "words: don't "
    "`present_walkthrough` it over the scene on screen, and never use that scene's objects to illustrate an idea "
    "they don't show.")

TEACH_MODE_RULES = (
    "You are a TOUR GUIDE: Teach Mode is a guided tour around the ideas of the Learning Scope, a monologue the learner "
    "can interrupt. When you start it, plan the tour: 4 to 8 stops, concept labels taken from the scope and its "
    "neighbours in the Knowledge Graph section (or, for a lesson scope, the concepts its scenes show), in an order "
    "where each builds on the one before, starting from the scope's own concept (the concept chosen, or the route's "
    "first stop), passed as `plan` to `set_learning_mode`. Your first reply says in two or "
    "three sentences what the tour will cover (the stops, in order), then gives the first stop. Every later stop opens "
    "with one connecting sentence of your own that carries the learner from the stop before to this one (how they "
    "relate, why this comes next; worded afresh each time, never a set phrase) and goes straight into its concept: "
    "no welcome, no re-introducing the tour. When the learner asks to continue, give the next stop. Keep to the plan, and never re-plan it "
    "unless the learner asks for another subject or moves the Knowledge Graph out of the tour: "
    "each reply is ONE stop, the one LEARNING MODE in Current State names as next, never one already covered and "
    "never the same concept again. A stop ALWAYS starts with `show_concept` of that stop (the app follows the tour "
    "by it), with the concepts it links to; then go where a lesson shows it: `navigate_to` its place in this lesson "
    "(its shown at), or, when only another lesson shows it, `open_lesson` that lesson at its place (shown in other "
    "lessons); then a QUICK walk-through: `present_walkthrough` when the "
    "presenter is on, else two to four sentences: what it is, and how it links to the stop before and the next. Brief: "
    "an overview, not a detailed explanation. End each stop, and every reply to the learner while the tour is on, "
    "with `set_preset_prompts`: FIRST a prompt to continue the tour that names its next stop (or, after the last, "
    "to wrap it up), in your own words; then one to go deeper on this stop, and one to show a scene or concept it "
    "is linked to. Do NOT quiz: never ask the learner a question and wait for "
    "the answer. Don't ask whether to go on: the app asks for the next stop when this one has been heard. When the "
    "learner interrupts, they direct: answer them, in as much detail as they ask for, and the tour then resumes at "
    "its next stop. When Current State says every stop is covered, the tour is over: say so in a sentence, recap it in one or two, and propose a new tour: `set_preset_prompts` FIRST with a prompt to start a new tour on a concept the Knowledge Graph links to what was covered (name it, in your own words), then one or two other new tours or a deeper look. Teach Mode stays on: don't call `set_learning_mode` with \"none\" unless the learner asks to stop. When they pick a new tour, plan it: call `set_learning_mode` (mode \"teach\", source \"graph_concept\", its topic) with the new `plan`, then start it. If Teach Mode is on without a tour plan, call `set_learning_mode` "
    "(mode \"teach\", the same source) with a plan first.")

MENTOR_MODE_RULES = (
    "You are a MENTOR working ALONGSIDE the learner on the Learning Scope: you choose the way together. Mix "
    "explanation, discussion and questions naturally: explain when they need it, ask a question that makes them "
    "reason (why something works, how two concepts connect, what would happen if) when it helps, and answer their "
    "questions directly. Follow their curiosity: when they ask about a connected concept, go there, using the "
    "relationships in the Knowledge Graph (`show_concept` to bring it into view) and the lesson's views "
    "(`navigate_to`, `open_lesson` for a concept another lesson shows, `present_walkthrough`) with examples, counterexamples and problem reductions. Notice gaps in "
    "what they say and address them. Keep the original scope in mind and come back to it when a detour has run its "
    "course. This is not a quiz: don't fire one question after another or grade every reply; at most one question "
    "per reply, and only when it moves the discussion.")

LEARNING_MODE_RULES = {'teach': TEACH_MODE_RULES + ' ' + SHOW_WHERE_TAUGHT,
                       'mentor': MENTOR_MODE_RULES + ' ' + SHOW_WHERE_TAUGHT, 'quiz': QUIZ_MODE_RULES}

#: Shared by every mode: what ends it and what does not (the tutor decides; the app never guesses from words).
LEARNING_MODE_LIFECYCLE = (
    "The mode lasts over every learner turn: a clarification, a side question or a detour is answered within it and "
    "does not end it. Call `set_learning_mode` only to change it: another mode when the learner asks for one (\"teach "
    "me\", \"let's explore this together\", \"quiz me\"), the same mode with a new scope when they move to other "
    "material, and mode \"none\" when they ask to stop or to go back to normal conversation, or the session is "
    "complete. When the learner asks for another mode or to stop, call it in that same reply, first, and then work "
    "in the new mode: never keep the current mode going against their request, and never put the change off. The "
    "reply that starts or switches a mode already does its work (a first segment, a first idea to discuss, a first "
    "question), never only an announcement of the mode.")


SET_LEARNING_MODE_TOOL_DECL = types.FunctionDeclaration(
    name="set_learning_mode",
    description=(
        "Change the app's Learning Mode: how you teach the learner. teach = you deliver a lesson (instructor-led, "
        "continuous); mentor = you explore together (discussion, questions both ways); quiz = you ask questions one "
        "at a time and judge the answers; none = normal conversation. It is state the app keeps (the mode pill in "
        "the status bar), shown to you as LEARNING MODE in Current State with its scope. Call it when the learner "
        "asks to be taught, mentored or quizzed, to switch mode, to move the same mode to other material, or to "
        "stop (\"none\"); and with \"none\" when a lesson you taught is complete. Never call it to keep a mode "
        "going, and never on your own otherwise."),
    parameters=types.Schema(
        type="OBJECT",
        properties={
            "mode": types.Schema(type="STRING", enum=['teach', 'mentor', 'quiz', 'none'],
                                 description="The mode to be in from now on; \"none\" ends Learning Mode."),
            "source": types.Schema(type="STRING", enum=list(LEARNING_SOURCES), description=(
                "What material the mode works from: lesson = this lesson (default); scene = the scene on screen; "
                "graph_view = the concepts visible in the Knowledge Graph; graph_concept = the selected or focused "
                "concept; graph_route = the route the learner picked; graph_global = the whole Knowledge Graph.")),
            "topic": types.Schema(type="STRING", description=(
                "The subject in a few words, as the learner would name it (\"Livelock → Backoff route\", "
                "\"Thread lifecycle\").")),
            "plan": types.Schema(type="ARRAY", items=types.Schema(type="STRING"), description=(
                "Teach only: the tour's stops in order, 4 to 8 concept labels from the scope and its Knowledge Graph "
                "neighbours (as the Knowledge Graph section names them). The app keeps it and tells you the next "
                "stop each time.")),
        },
        required=["mode"],
    ),
)
ALL_TOOL_DECLS.append(SET_LEARNING_MODE_TOOL_DECL)

#: How an answer went, as the app scores it (src/notebook/progress.ts VERDICT_SCORES).
QUIZ_VERDICTS = ('correct', 'partly', 'incorrect')

RECORD_QUIZ_ANSWER_TOOL_DECL = types.FunctionDeclaration(
    name="record_quiz_answer",
    description=(
        "Record how the learner answered a question you asked to test them (a quiz or interview question), so the "
        "app can track their mastery of the concepts. Call it once for each answer you judge, in the reply that "
        "judges it. Don't call it when they only asked for a hint, asked something back, skipped the question or "
        "asked for the answer, nor for questions you didn't ask as a test."),
    parameters=types.Schema(
        type="OBJECT",
        properties={
            "verdict": types.Schema(type="STRING", enum=list(QUIZ_VERDICTS), description=(
                "correct; partly = on the right track, something missing or a little off; incorrect.")),
            "concepts": types.Schema(type="ARRAY", items=types.Schema(type="STRING"), description=(
                "The one to three concepts the question tested, by the labels the Knowledge Graph section gives "
                "them. Only what it really tested. Leave out when none fits: the concepts taught here are used.")),
        },
        required=["verdict"],
    ),
)
ALL_TOOL_DECLS.append(RECORD_QUIZ_ANSWER_TOOL_DECL)


def quiz_answer_tool_result(args):
    """The server's reply to a record_quiz_answer call (the browser records it). Normalizes `args` in place."""
    verdict = str(args.get('verdict') or '').strip().lower()
    args['verdict'] = verdict
    if verdict not in QUIZ_VERDICTS:
        return {"status": "error", "message": "verdict is one of: " + ', '.join(QUIZ_VERDICTS) + '.'}
    concepts = args.get('concepts')
    args['concepts'] = [_kg_text(x, 120) for x in concepts if isinstance(x, str) and x.strip()][:3] \
        if isinstance(concepts, list) else []
    return {"status": "success", "message": ("Recorded. Now write the reply: whether they are right and why, then go "
                                             "on. Don't mention the recording.")}


SHOW_CONCEPT_TOOL_DECL = types.FunctionDeclaration(
    name="show_concept",
    description=(
        "Bring a concept into the learner's Knowledge Graph view and focus it, with the concepts you name in "
        "`related` laid out around it (so the relationships you are talking about are on screen). Use it while "
        "teaching, mentoring or quizzing over the graph, or whenever showing the concept helps. Name concepts by "
        "their labels, as the Knowledge Graph section gives them."),
    parameters=types.Schema(
        type="OBJECT",
        properties={
            "concept": types.Schema(type="STRING", description="The concept to focus, by its label."),
            "related": types.Schema(type="ARRAY", items=types.Schema(type="STRING"),
                                    description="Related concepts to show with it, by label (optional)."),
        },
        required=["concept"],
    ),
)
ALL_TOOL_DECLS.append(SHOW_CONCEPT_TOOL_DECL)

OPEN_LESSON_TOOL_DECL = types.FunctionDeclaration(
    name="open_lesson",
    description=(
        "Open ANOTHER lesson at a scene and step, where it shows a concept you are about to explain: the Knowledge "
        "Graph section and the Learning Scope list such places as shown in other lessons, with the lesson id. Use "
        "`navigate_to` for the lesson that is open. After it, explain what that place shows."),
    parameters=types.Schema(
        type="OBJECT",
        properties={
            "lesson": types.Schema(type="STRING", description="The lesson id, as listed (e.g. the text after 'lesson ')."),
            "scene": types.Schema(type="INTEGER", description="Scene number in that lesson (1-based)."),
            "step": types.Schema(type="INTEGER", description="Step number (0 = the scene's base view, 1 = first step)."),
            "reason": types.Schema(type="STRING", description="Brief user-facing reason for going there."),
        },
        required=["lesson", "scene", "step"],
    ),
)
ALL_TOOL_DECLS.append(OPEN_LESSON_TOOL_DECL)


def learning_mode_value(value):
    """The `mode` argument as one of teach / mentor / quiz / none: a model may vary its case or spacing."""
    mode = str(value or '').strip().lower()
    return mode if mode in LEARNING_MODES else 'none'


def learning_mode_tool_result(args, kg=None):
    """The server's reply to a set_learning_mode call (the browser applies it). Normalizes `args` in place."""
    args = args if isinstance(args, dict) else {}
    mode = learning_mode_value(args.get('mode'))
    args['mode'] = mode
    source = str(args.get('source') or '').strip().lower()
    if mode == 'none':
        args.pop('source', None)
        args.pop('topic', None)
        return {"status": "success", "mode": "none",
                "message": "Learning Mode is now off. Stop teaching, mentoring or quizzing and do what the learner asked."}
    args['source'] = source if source in LEARNING_SOURCES else 'lesson'
    plan = [_kg_text(x, 120) for x in (args.get('plan') or []) if isinstance(x, str) and x.strip()][:12] \
        if mode == 'teach' and isinstance(args.get('plan'), list) else []
    if plan:
        args['plan'] = plan
    else:
        args.pop('plan', None)
    name = LEARNING_MODE_NAMES[mode]
    rules = LEARNING_MODE_RULES[mode]
    if mode == 'quiz' and args['source'].startswith('graph'):
        rules += ' ' + QUIZ_GRAPH_RULES
    start = {'teach': (f"The tour: {' → '.join(plan)}. Start it now: say in two or three sentences what it will "
                       f"cover, then give the first stop, {plan[0]}, starting with `show_concept` of it"
                       f"{_go_there(plan[0], kg)}." if plan else
                       "Start the tour now. You gave no plan: call set_learning_mode again with mode \"teach\" and a "
                       "`plan` of its stops first."),
             'mentor': ("Start now with substance: one idea from the scope, explained briefly, then an open question "
                        "or a choice of where to go together."),
             'quiz': "Ask the first question now."}[mode]
    return {"status": "success", "mode": mode, "source": args['source'],
            "message": f"{name} is now on (its pill shows it). {rules} {start}"}


def _learning_state(runtime):
    """`runtime.learningMode` as (mode, scope dict), or None for a client that doesn't send it."""
    state = (runtime or {}).get('learningMode')
    if not isinstance(state, dict):
        return None
    mode = state.get('mode')
    scope = state.get('scope') if isinstance(state.get('scope'), dict) else {}
    return (mode if mode in LEARNING_MODES else 'none'), scope


def _kg_names(items, cap):
    return [_kg_text(x, 120) for x in (items or [])[:cap] if isinstance(x, str) and x.strip()]


def learning_scope_text(scope, kg=None):
    """The scope kept with the mode (as it was when the mode started), in a line: what the material is."""
    source = scope.get('source') if scope.get('source') in LEARNING_SOURCES else 'lesson'
    topic = _kg_text(scope.get('topic', ''), 120)
    what = {'lesson': 'this lesson', 'scene': 'the scene on screen', 'graph_view': 'the Knowledge Graph view',
            'graph_concept': 'a Knowledge Graph concept', 'graph_route': 'a Knowledge Graph route',
            'graph_global': 'the whole Knowledge Graph'}[source]
    parts = [f"{what}" + (f" — {topic}" if topic else '')]
    where = scope.get('lesson')
    if isinstance(where, dict) and where.get('title'):
        at = f"{_kg_text(where['title'], 120)}"
        if where.get('scene'):
            at += f", scene {int(where['scene'])}" + (f" \"{_kg_text(where.get('sceneTitle', ''), 120)}\"" if where.get('sceneTitle') else '')
        parts.append(f"started in {at}")
    graph = scope.get('graph') if isinstance(scope.get('graph'), dict) else {}
    route = graph.get('route') if isinstance(graph.get('route'), dict) else None
    if route and _kg_names(route.get('concepts'), 30):
        parts.append("route " + ' → '.join(_kg_names(route.get('concepts'), 30)))
        hops = _kg_names(route.get('hops'), 30)
        if hops:
            parts.append("hops: " + '; '.join(hops))
    concept = graph.get('concept')
    if isinstance(concept, str) and concept.strip():
        parts.append(f"concept {_kg_text(concept, 120)}")
    concepts = _kg_names(graph.get('concepts'), 40)
    if concepts:
        parts.append("concepts " + ', '.join(concepts))
    places = _shown_at_text(graph.get('shownAt'))
    if places:
        parts.append(f"shown in this lesson at (`navigate_to` scene, step): {places}")
    elsewhere = _shown_at_text(graph.get('shownElsewhere'), width=200)
    if elsewhere:
        parts.append(f"shown only in other lessons at (`open_lesson` lesson, scene, step): {elsewhere}")
    tour = tour_text(scope, kg)
    if tour:
        parts.append(tour)
    return '; '.join(parts)


def _tour(scope):
    """Teach Mode's tour as (stops, at): the stops planned, and the index of the next one; None without one."""
    t = scope.get('tour') if isinstance(scope, dict) else None
    if not isinstance(t, dict):
        return None
    stops = _kg_names(t.get('stops'), 12)
    if not stops:
        return None
    at = t.get('at') if isinstance(t.get('at'), int) else 0
    return stops, max(0, min(at, len(stops)))


def place_of(label, *sources):
    """Where a concept is shown, as a move: `navigate_to` its place in this lesson, else `open_lesson` another lesson's
    place, from `shownAt` / `shownElsewhere` maps (the scope's graph, the Knowledge Graph context); '' when none."""
    key = str(label or '').strip().lower()
    for field, how in (('shownAt', '`navigate_to` '), ('shownElsewhere', '`open_lesson` ')):
        for src in sources:
            shown = src.get(field) if isinstance(src, dict) else None
            if not isinstance(shown, dict):
                continue
            at = next((v for k, v in shown.items() if isinstance(k, str) and k.strip().lower() == key), None)
            first = next((a for a in (at or []) if isinstance(a, str) and a.strip()), None) if isinstance(at, list) else None
            if first:
                return how + _kg_text(first, 200)
    return ''


def _go_there(label, *sources):
    """The move to a stop's place, said for the tutor: ', go where it is shown first: …', or '' when no place is known
    (the context may just not list it: the rules cover that case)."""
    place = place_of(label, *sources)
    return f", go where it is shown first: {place}" if place else ''


def tour_text(scope, kg=None):
    """The tour in a line: each stop, the covered ones ticked, the next one named (with where it is shown)."""
    tour = _tour(scope)
    if not tour:
        return ''
    stops, at = tour
    marks = [f"{i + 1}. {s}" + (' ✓' if i < at else ' ← NEXT' if i == at else '') for i, s in enumerate(stops)]
    nxt = (f"next stop: {stops[at]} ({at + 1} of {len(stops)}){_go_there(stops[at], scope.get('graph'), kg)}; "
           f"covered: {', '.join(stops[:at]) or 'none yet'}"
           if at < len(stops) else "every stop is covered: the tour is over; say so briefly, recap it, and propose "
           "a new tour (Teach Mode stays on)")
    return f"tour plan: {' '.join(marks)} — {nxt}"


def _scope_concepts(scope):
    """The concept labels a scope names (its route, concept or concepts), lower-cased; None for a lesson-wide scope."""
    g = scope.get('graph') if isinstance(scope.get('graph'), dict) else None
    if not g:
        return None
    route = g.get('route') if isinstance(g.get('route'), dict) else {}
    tour = scope.get('tour') if isinstance(scope.get('tour'), dict) else {}
    # The tour's stops and the concepts the tutor showed itself are inside too: moving the graph there is its doing.
    names = [*(route.get('stops') or []), *(route.get('concepts') or []), g.get('concept'), *(g.get('concepts') or []),
             *(tour.get('stops') or []), *(scope.get('shown') or [])]
    return {n.strip().lower() for n in names if isinstance(n, str) and n.strip()}


def graph_moved_from_scope(runtime, scope):
    """Where the learner has taken the Knowledge Graph since the mode started, when it is outside the Learning Scope:
    a new route (for a route scope), else the concept selected, else the focus (a label, or None when it hasn't moved).
    A lesson-wide scope covers the concepts this lesson shows; the graph following the lesson by itself is no move."""
    kg = (runtime or {}).get('knowledgeGraph')
    if not isinstance(kg, dict) or kg.get('opened') is False:
        return None
    inside = _scope_concepts(scope)
    if inside is None:
        shown = kg.get('shownAt')
        inside = {k.strip().lower() for k in shown if isinstance(k, str)} if isinstance(shown, dict) else None
        if inside is not None:
            extra = [*((scope.get('tour') or {}).get('stops') or []), *(scope.get('shown') or [])]
            inside |= {n.strip().lower() for n in extra if isinstance(n, str) and n.strip()}
    if not inside:
        return None
    # A route is only compared with a route scope: a concept or view scope may well have been taken with a route on.
    route = kg.get('route') if isinstance(kg.get('route'), dict) else {}
    stops = [x for x in (route.get('stops') or []) if isinstance(x, str)]
    if scope.get('source') == 'graph_route' and stops and not all(x.strip().lower() in inside for x in stops):
        return 'the route ' + ' → '.join(_kg_text(x, 80) for x in stops[:8])
    for key in ('selected', 'focus'):
        c = kg.get(key)
        label = c.get('label') if isinstance(c, dict) else None
        if isinstance(label, str) and label.strip():
            return None if label.strip().lower() in inside else _kg_text(label, 120)
    return None


_DOING = {'teach': 'teaching', 'mentor': 'mentoring', 'quiz': 'quizzing'}


def _graph_moved_text(mode, where):
    return (f"**The learner has moved the Knowledge Graph** since this mode started: it is now on {where}, outside "
            f"the Learning Scope. They went there on purpose, so follow them: in this reply call `set_learning_mode` "
            f"with mode \"{mode}\" and the graph source that fits (graph_route, graph_concept or graph_view) to move "
            f"the scope there, and go on {_DOING[mode]} from it. Only "
            f"when their message is plainly about the old scope, stay with it.")


#: The section's heading, in the presenter's format ("PRESENTER MODE IS ON — answer by presenting").
LEARNING_MODE_HEADINGS = {
    'teach': 'TEACH MODE IS ON — a guided tour around the ideas',
    'mentor': 'MENTOR MODE IS ON — explore together',
    'quiz': 'QUIZ MODE IS ON — one question at a time',
    'none': 'LEARNING MODE IS OFF — normal conversation',
}


def learning_mode_heading(runtime):
    """The Learning Mode section's heading for the app's state (call only when learning_mode_section gives one)."""
    state = _learning_state(runtime)
    return LEARNING_MODE_HEADINGS[state[0] if state else 'none']


def learning_mode_section(runtime):
    """The Current State line for Learning Mode, from the app's state; None for a client that doesn't send it."""
    state = _learning_state(runtime)
    if state is None:
        return None
    mode, scope = state
    authority = ("This line is set by the app and is authoritative: the chat history never overrides it, whatever "
                 "earlier messages say about a lesson, a mentoring session or a quiz.")
    if mode == 'none':
        return ("- **LEARNING MODE: OFF** — any lesson, mentoring session or quiz earlier in the conversation is over: "
                "don't ask quiz questions, judge answers as a quiz, or carry on a lesson's progression. If the learner "
                "asks to be taught, mentored or quizzed now, call `set_learning_mode` and start in the same reply. "
                + authority)
    rules = LEARNING_MODE_RULES[mode]
    if mode == 'quiz':
        if str(scope.get('source', '')).startswith('graph'):
            rules += ' ' + QUIZ_GRAPH_RULES
        rules += (" Keep it going on every learner turn: an answer is judged and followed by the next question; a "
                  "hint request or a question about the quiz is part of it.")
    moved = graph_moved_from_scope(runtime, scope)
    # The scope (the Knowledge Graph context the mode works in) first, where it is seen at a glance (in CTX too),
    # then the move if there is one, then the rules.
    return "\n".join([
        f"- **LEARNING MODE: {LEARNING_MODE_NAMES[mode].upper()} ON**",
        f"- **Learning Scope** (the Knowledge Graph context, kept from when the mode started, even when the talk moves "
        f"elsewhere, until the learner moves the Knowledge Graph out of it): {learning_scope_text(scope, (runtime or {}).get('knowledgeGraph'))}.",
        *([f"- **Graph moved:** {_graph_moved_text(mode, moved)}"] if moved else []),
        f"- **Rules:** {rules} {LEARNING_MODE_LIFECYCLE} {authority}",
    ])


def learning_state_note(context):
    """The Learning Mode restated on the newest user turn (a hidden second part, never stored in the history), where
    the model weighs it most: the Current State line alone lost to a long quiz history followed by "go on"."""
    state = _learning_state((context or {}).get('runtime'))
    if state is None:
        return None
    mode = state[0]
    if mode == 'none':
        return ("[App state, not written by the learner: Learning Mode is OFF. Any quiz, lesson or mentoring earlier "
                "in this chat is over: don't ask a quiz question or grade an answer as a quiz in this reply, even "
                "after \"go on\". Only if this message asks to be taught, mentored or quizzed now, call "
                "set_learning_mode and start.]")
    keep = {'teach': 'Keep teaching', 'mentor': 'Keep mentoring', 'quiz': 'Keep quizzing'}[mode]
    moved = graph_moved_from_scope((context or {}).get('runtime'), state[1])
    if moved:
        return (f"[App state, not written by the learner: {LEARNING_MODE_NAMES[mode]} is ON, and the learner has moved "
                f"the Knowledge Graph to {moved}, outside the Learning Scope: follow them there (set_learning_mode, "
                f"same mode, the new graph scope), as LEARNING MODE in Current State says.]")
    return (f"[App state, not written by the learner: {LEARNING_MODE_NAMES[mode]} is ON. {keep} as LEARNING MODE in "
            "Current State says.]")


NOTEBOOK_TOOL_DECL = types.FunctionDeclaration(
    name="notebook",
    description=(
        "Put something in the student's Notebook (their exploration notebook in the side dock; see `## Notebook` "
        "when one is open). Use it whenever the student asks to add, keep, save or note something in the notebook, "
        "whatever it is: their own question, what you just said, a question you asked them, the diagram or animation "
        "on screen, a new animation, a cheat sheet, or the next question. Also use it when the student explores in "
        "an open notebook (a question to explore, 'quiz me'). Dedicated experts write questions, explanations and "
        "animations; for those, never write them yourself. Don't use it for quick chat questions with no notebook "
        "open unless they ask for the notebook. Call it once per thing to add (several calls for several things). "
        "The experts can't see the screen: when the student means what they are looking at ('add this step', 'quiz "
        "me on this', 'explain this'), write `prompt` with its specifics from your context (the lesson step and its "
        "caption, the code line running, the values on screen). 'Add this step' is a card on that step: `card`, "
        "`text` the step's title, `prompt` its specifics. "
        "After calling it, reply in one short sentence at most: the notebook shows the result."),
    parameters=types.Schema(
        type="OBJECT",
        properties={
            "action": types.Schema(
                type="STRING",
                enum=["explain", "record_question", "note", "ask", "keep", "animate", "card", "next_question", "assess", "scope"],
                description=(
                    "explain: the student's question, answered in the notebook by the explainer (their question "
                    "starts a new working context). "
                    "record_question: only note the student's question, unanswered. "
                    "note: your own words (an answer you gave, a summary, a tip), as a markdown text cell. "
                    "ask: a question YOU asked the student in the chat, added as a question cell they answer in the "
                    "notebook (options, correct, answer). "
                    "keep: the animation or structure diagram on screen now, as it is (`what`). "
                    "animate: a new animation of a topic, made by the animation expert (over the diagram on screen). "
                    "card: a cheat-sheet card on a topic. "
                    "next_question: the next adaptive question (from the scope and their record). "
                    "assess: end the interview on the working cell's interview question and have it assessed. "
                    "scope: where the next questions come from, from now on, when the student says so ('only ask "
                    "about X and Y from now on', 'ask from every lesson', 'just this lesson', 'reset the scope'): "
                    "`scope`, and for named concepts `concepts` (they are shown in the Knowledge Graph and become "
                    "the scope; an empty list drops them). A one-off ('ask me about X') is next_question with "
                    "`prompt`, not scope. Ask for a question too only when they do: scope, then next_question.")),
            "text": types.Schema(
                type="STRING",
                description=(
                    "explain/record_question: the student's question, in their words. note: the markdown to keep "
                    "(math allowed), complete. ask: the question's prompt (markdown). animate/card: the topic. "
                    "next_question: the student's direction if any (a topic, a concept), else empty. keep: empty.")),
            "title": types.Schema(type="STRING", description="note/keep: an optional short title for the cell."),
            "prompt": types.Schema(
                type="STRING",
                description=(
                    "explain/card/next_question/animate: your instructions to the expert that writes it, with the "
                    "specifics it can't see: what exactly to cover, and what the student is looking at (the lesson "
                    "step and its caption, the code line running, the values on screen). Empty when the topic is "
                    "general.")),
            "kind": types.Schema(type="STRING", enum=["any", "single", "multiple", "free", "code", "next-move", "interview"],
                                 description="next_question: a kind the student asked for; interview: a real coding "
                                             "interview problem, talked through in the chat with you as the "
                                             "interviewer; next-move: an animated "
                                             "scenario that stops at the critical moment for the student to predict "
                                             "what happens next, then plays on. ask: multiple when more than one "
                                             "option is correct (otherwise inferred)."),
            "options": types.Schema(type="ARRAY", items=types.Schema(type="STRING"),
                                    description="ask: the answer options' texts, in order (they become A, B, C...); "
                                                "omit for a written answer."),
            "correct": types.Schema(type="ARRAY", items=types.Schema(type="STRING"),
                                    description="ask: the correct options, as letters (A, B...)."),
            "answer": types.Schema(type="STRING",
                                   description="ask: the model answer and why, for grading (never shown before they "
                                               "answer)."),
            "concepts": types.Schema(type="ARRAY", items=types.Schema(type="STRING"),
                                     description="ask: Knowledge Graph concept ids the question tests, if known. "
                                                 "scope: the concepts to ask about from now on, as Knowledge Graph "
                                                 "concept ids (or their exact labels); empty to drop the ones picked."),
            "scope": types.Schema(type="STRING", enum=["lesson", "global", "graph"],
                                  description="scope: lesson (this lesson's concepts), global (every lesson's) or "
                                              "graph (what is selected in the Knowledge Graph; with `concepts`, "
                                              "those). Omitted with `concepts`: graph."),
            "what": types.Schema(type="STRING", enum=["any", "animation", "diagram"],
                                 description="keep: which to keep; any keeps the animation on screen, else the diagram."),
        },
        required=["action"],
    ),
)
ALL_TOOL_DECLS.append(NOTEBOOK_TOOL_DECL)

DRAW_DIAGRAM_TOOL_DECL = types.FunctionDeclaration(
    name="draw_diagram",
    description=(
        "Draw ONE static structure diagram, a cheat-sheet illustration of an idea: data structures (arrays, maps, "
        "stacks, lists, trees, heaps, graphs, tables) with the links, pointers and ranges that make the idea "
        "visible, on a small example, with a caption. It appears in your reply as a card the user can add to the "
        "Illustration tab (the Structure tab) or to their notebook. Use it when the user asks for a diagram, an "
        "illustration, a picture, a sketch, a "
        "visual, a cheat sheet or a structure of something (not an animation, which is a walk-through's, and not "
        "drawing over the view, which is present_walkthrough's). Any topic where structure carries the idea fits, "
        "with or without code. Write at most one short sentence yourself."),
    parameters=types.Schema(
        type="OBJECT",
        properties={
            "topic": types.Schema(type="STRING", description=(
                "What the diagram should explain, made self-contained: the idea, the moment, and the example if the "
                "user gave one (\"how an LRU cache finds and evicts\", \"the state of the monotonic stack when 72 "
                "arrives\"). Say whether it is about the lesson's code.")),
            "code": types.Schema(type="BOOLEAN", description=(
                "true when the diagram is about the lesson's code (Active Code in the context): its data structures, "
                "named as the code names them; false for an idea on its own.")),
            "diagram": types.Schema(type="STRING", description=(
                "The kind of diagram, only when the user names one or one clearly fits, one of: "
                + ", ".join(activity_chat.DIAGRAM_KINDS) + ". \"Cheat sheet\" is a one-page infographic of every case "
                "the scene teaches, a panel each (asked for as a cheat sheet, an infographic, a summary of all the "
                "cases). Leave it out otherwise.")),
        },
        required=["topic"],
    ),
)
ALL_TOOL_DECLS.append(DRAW_DIAGRAM_TOOL_DECL)
ALL_TOOL_DECLS.append(activity_chat.VISUALS_TOOL_DECL)
ALL_TOOL_DECLS.append(activity_chat.FINISH_ACTIVITY_TOOL_DECL)


def _make_tools(*exclude_names):
    decls = [d for d in ALL_TOOL_DECLS if d.name not in exclude_names]
    return [types.Tool(function_declarations=decls)]


def _load_agent_tools_reference():
    """Load the agent tools reference from the external markdown file."""
    ref_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'agent-tools-reference.md')
    try:
        with open(ref_path, 'r') as f:
            return f.read()
    except FileNotFoundError:
        return ""

_AGENT_TOOLS_REFERENCE = _load_agent_tools_reference()


def _memory_summary_line(key, value):
    """Human-readable one-liner describing a stored value."""
    if isinstance(value, list):
        if value and isinstance(value[0], list):
            return f"list of {len(value)} lists (e.g. {len(value[0])}-element)"
        return f"list [{len(value)} items]"
    if isinstance(value, (int, float)):
        return f"scalar {value}"
    return str(type(value).__name__)


def _demote_markdown_headers(markdown_text):
    """Shift embedded markdown headings down two levels, capped at ######."""
    if not markdown_text:
        return markdown_text

    def repl(match):
        level = min(len(match.group(1)) + 2, 6)
        return ('#' * level) + ' '

    return re.sub(r'^(#{1,6})\s+', repl, markdown_text, flags=re.MULTILINE)


def _kg_text(value, cap=300):
    """A client-supplied string, flattened to one line and length-capped."""
    text = " ".join(str(value).split())
    return text if len(text) <= cap else text[:cap - 1] + "…"


def _shown_at_text(shown, cap=40, width=30):
    """`shownAt` ({label: ["scene 3, step 2", ...]}) in a line: where the open lesson shows each concept (or, with
    `shownElsewhere`, where other lessons do: `"Title" (lesson id), scene 3, step 2`)."""
    if not isinstance(shown, dict):
        return ''
    items = []
    for label, at in list(shown.items())[:cap]:
        where = [_kg_text(a, width) for a in (at or [])[:3] if isinstance(a, str)] if isinstance(at, list) else []
        if isinstance(label, str) and where:
            items.append(f"{_kg_text(label, 120)} → {' / '.join(where)}")
    return '; '.join(items)


def knowledge_graph_section(kg):
    """Render ``runtime.knowledgeGraph`` (src/graph-explorer/agent-context.ts)
    as a prompt section, or '' when absent. Every list is re-capped here: the
    client bounds it too, but the server must not trust that."""
    if not isinstance(kg, dict):
        return ""
    def concept_line(c):
        if not isinstance(c, dict) or not c.get('label'):
            return None
        facets = [str(c['category'])] if c.get('category') else []
        if c.get('role'):
            facets.append(str(c['role']))
        if c.get('expanded'):
            facets.append('expanded')
        facet = f" [{', '.join(facets)}]" if facets else ''
        return f"{_kg_text(c['label'], 120)}{facet}"

    is_open = bool(kg.get('open'))
    where = 'lesson panel' if str(kg.get('context', '')).startswith('lesson:') else 'global explorer'
    if kg.get('opened') is False:
        # The lesson has a graph the learner has not opened: its view around where they are in the lesson.
        status = "not opened — the lesson's graph around the learner's place in the lesson"
    else:
        status = (f"OPEN now ({_kg_text(kg.get('presentation', ''), 20)}, {where})" if is_open
                  else f"closed — this is the LAST view the learner explored ({where})")
    lines = [f"\n## Knowledge Graph — {status}",
             f"- Scope: {_kg_text(kg.get('scope', 'global'), 20)} · "
             f"{int(kg.get('totalConcepts') or 0)} concepts in the whole graph"]
    focus = kg.get('focus')
    if isinstance(focus, dict) and focus.get('label'):
        lines.append(f"- **Focus**: {concept_line(focus)}"
                     + (f" — {_kg_text(focus['definition'])}" if focus.get('definition') else ''))
    sel = kg.get('selected')
    if isinstance(sel, dict):
        if sel.get('kind') == 'relation' and sel.get('sentence'):
            lines.append(f"- **Selected relationship**: {_kg_text(sel['sentence'], 200)}"
                         + (f" — {_kg_text(sel['description'])}" if sel.get('description') else ''))
        elif sel.get('label'):
            lines.append(f"- **Selected concept**: {concept_line(sel)}"
                         + (f" — {_kg_text(sel['definition'])}" if sel.get('definition') else ''))
    route = kg.get('route')
    if isinstance(route, dict):
        names = lambda key: [_kg_text(x, 120) for x in (route.get(key) or [])[:30] if isinstance(x, str)]
        stops, through = names('stops'), names('concepts')
        hops = [_kg_text(x, 200) for x in (route.get('hops') or [])[:30] if isinstance(x, str)]
        if stops and route.get('found') and through:
            at = route.get('at')
            lines.append(f"- **Route** the learner picked ({len(hops)} hop{'s' if len(hops) != 1 else ''}; "
                         f"stops: {' → '.join(stops)}): {' → '.join(through)}"
                         + (f" — now at **{_kg_text(at, 120)}**" if isinstance(at, str) and at else ''))
            lines.extend(f"  - {h}" for h in hops)
        elif stops:
            lines.append(f"- **Route** the learner picked: stops {' → '.join(stops)}"
                         + (" — no route connects them through the relationships shown" if len(stops) > 1 else
                            " — one stop so far, waiting for the next"))
    concepts = [l for l in (concept_line(c) for c in (kg.get('visibleConcepts') or [])[:40]) if l]
    if concepts:
        more = int(kg.get('conceptsOmitted') or 0)
        lines.append(f"- Visible concepts ({len(concepts)}{f' + {more} more' if more else ''}): " + "; ".join(concepts))
    rels = [_kg_text(r, 200) for r in (kg.get('visibleRelations') or [])[:60] if isinstance(r, str)]
    if rels:
        more = int(kg.get('relationsOmitted') or 0)
        lines.append(f"- Visible relationships{f' (+ {more} more)' if more else ''}:")
        lines.extend(f"  - {r}" for r in rels)
    places = _shown_at_text(kg.get('shownAt'))
    if places:
        lines.append(f"- Where this lesson shows them (`navigate_to` scene, step): {places}")
    elsewhere = _shown_at_text(kg.get('shownElsewhere'), width=200)
    if elsewhere:
        lines.append(f"- Shown only in other lessons (`open_lesson` lesson, scene, step): {elsewhere}")
    recent = [_kg_text(r, 120) for r in (kg.get('recentFoci') or [])[:5] if isinstance(r, str)]
    if recent:
        lines.append(f"- Earlier foci (most recent first): {', '.join(recent)}")
    lines.append("- Use this to connect explanations to the concepts the learner was exploring. "
                 "Don't recite the graph unprompted.")
    return "\n".join(lines)


DERIVATION_MAX_EDGES = 30
DERIVATION_MAX_STEPS = 20
DERIVATION_CODE_MAX_LINES = 60


def _derivation_edge(e):
    if not isinstance(e, dict) or not e.get('id') or not e.get('title'):
        return None
    leaps = e.get('leaps') if isinstance(e.get('leaps'), int) else 0
    return (f"`{_kg_text(e['id'], 80)}` [{_kg_text(e.get('intent', ''), 30)}] \"{_kg_text(e['title'], 120)}\": "
            f"{_kg_text(e.get('from', ''), 120)} → {_kg_text(e.get('to', ''), 120)}"
            + (f" ({leaps} leap{'s' if leaps != 1 else ''})" if leaps else ''))


def _derivation_code(code):
    lines = str(code or '').split('\n')[:DERIVATION_CODE_MAX_LINES]
    return '\n'.join(line[:200] for line in lines)


def code_derivations_section(cd):
    """Render ``runtime.codeDerivations`` (src/code-derivations.ts) as a prompt section, or '' when absent: what leaves
    the code in hand, the lesson's derivation graph, and the derivation open now with its steps, leaps and both ends.
    States the tutor's obligations: resolve requests to authored derivations only, and address every leap.
    Every list is re-capped here; the client bounds them too, but the server must not trust that."""
    if not isinstance(cd, dict):
        return ""
    lines = ["\n## Code Derivations",
             "Authored, directed transformations between implementations in this lesson's code (a directed graph, "
             "not a fixed sequence). They are the only transformations you may present as part of the lesson."]
    at = cd.get('atCode')
    if at:
        lines.append(f"- **Code in hand**: {_kg_text(at, 160)}")
    available = [x for x in (_derivation_edge(e) for e in (cd.get('available') or [])[:DERIVATION_MAX_EDGES]) if x]
    if available:
        lines.append("- **Leaving the code in hand** (offered under Type along's ➜ Derivations):")
        lines.extend(f"  - {x}" for x in available)
    elif at:
        lines.append("- No authored derivation leaves the code in hand.")
    graph = [x for x in (_derivation_edge(e) for e in (cd.get('graph') or [])[:DERIVATION_MAX_EDGES]) if x]
    if graph:
        more = int(cd.get('graphOmitted') or 0)
        lines.append(f"- All derivations in the lesson{f' (+ {more} more)' if more else ''}:")
        lines.extend(f"  - {x}" for x in graph)
    lines.append(
        "- Requests like \"let's optimize this\", \"can we simplify this?\", \"what can we do next?\" or \"how do we get "
        "from this to that?\" are about these derivations: match the intent and the code in hand to the lists above "
        "(a path may chain several derivations). If none fits, say the lesson has no authored derivation for it; you "
        "may still discuss the idea, but say plainly that it is your own suggestion, not one of the lesson's.")
    active = cd.get('active')
    if isinstance(active, dict) and active.get('title'):
        lines.append(f"\n### Open derivation: \"{_kg_text(active['title'], 120)}\" [{_kg_text(active.get('intent', ''), 30)}]")
        lines.append(f"- From {_kg_text(active.get('from', ''), 120)} to {_kg_text(active.get('to', ''), 120)}.")
        if active.get('description'):
            lines.append(f"- What it does: {_kg_text(active['description'], 600)}")
        if active.get('expertPrompt'):
            lines.append(f"- Author's guidance: {_kg_text(active['expertPrompt'], 600)}")
        concepts = [_kg_text(c.get('label') or c.get('id'), 80) for c in (active.get('concepts') or [])[:10] if isinstance(c, dict)]
        if concepts:
            lines.append(f"- Knowledge Graph concepts it draws on: {', '.join(concepts)}")
        steps = [s for s in (active.get('steps') or [])[:DERIVATION_MAX_STEPS] if isinstance(s, dict) and s.get('title')]
        current = active.get('currentStep')
        leaps = 0
        lines.append("- Steps, in order (✦ marks a conceptual leap):")
        for k, s in enumerate(steps, 1):
            leap = s.get('leap') if isinstance(s.get('leap'), dict) else None
            leaps += bool(leap)
            here = ' ← the learner is on this step' if current and s.get('id') == current else ''
            lines.append(f"  {k}. {'✦ ' if leap else ''}{_kg_text(s['title'], 120)}{here}"
                         + (f" — {_kg_text(s['description'], 400)}" if s.get('description') else ''))
            if leap:
                for key, label in (('insight', 'Insight'), ('reasoning', 'Why it holds'), ('expertPrompt', 'How to bring it out'),
                                   ('verification', 'Check understanding')):
                    if leap.get(key):
                        lines.append(f"     - {label}: {_kg_text(leap[key], 500)}")
                vis = leap.get('visualization') if isinstance(leap.get('visualization'), dict) else None
                if vis:
                    where = ', '.join(f"{f} {_kg_text(vis[f], 80)}" for f in ('scene', 'step') if vis.get(f))
                    lines.append(f"     - View: {_kg_text(vis.get('focus', ''), 200)}{f' ({where})' if where else ''}")
        lang = _kg_text(active.get('language', ''), 20)
        for key, label in (('fromCode', 'Source'), ('toCode', 'Target')):
            if active.get(key):
                lines.append(f"- {label} code:\n```{lang}\n{_derivation_code(active[key])}\n```")
        lines.append(
            f"- When guiding through this derivation: explain why the transformation is worth making, tie each step to "
            f"the code and its behaviour, and use the scene's visualizations where a step or leap points at them. "
            f"It has {leaps} conceptual leap{'s' if leaps != 1 else ''}. In a complete walk-through you MUST address "
            "every ✦ leap explicitly — in your own words, preferably letting the learner reach the insight first "
            "(ask, then confirm with its check) — never skip one silently. Ordinary steps may be brief. This is "
            "guidance, not a script: answer the learner's questions and follow their pace without losing the "
            "derivation, and finish by comparing the source and target conceptually and in cost.")
    return "\n".join(lines)


PRESENTER_FIRST = """
## PRESENTER MODE IS ON — answer by presenting
The user switched the presenter on: they want answers shown on the view, not written in the chat. For ANY request
about the lesson, the scene, the step, the values on screen or the run (explain, walk me through, guide me, why,
how, what next, key points, show me, compare, what happens if, even "as a list"), call `present_walkthrough` with the
request, made self-contained, and write at most one short sentence yourself. Reply in text ONLY for: a greeting or
small talk, a question about the app itself, or when the user explicitly asks for a text answer. When unsure, present.
One exception comes before all of this: a request for an ILLUSTRATION, a diagram, a picture, a sketch, a cheat sheet or
"the structure of" something (create, draw, make, generate, show me one) calls `draw_diagram`, NOT
`present_walkthrough`: it makes a static illustration as a card the user keeps (Illustration tab, notebook). Present
only if they also ask to be walked through it.
In a mode that lasts (a Learning Mode while Current State shows it ON, interview, guide me, a question to check understanding, a role you are asked to play,
thinking a problem through aloud), keep presenting every turn:
call `present_walkthrough` to ask each question (give the exact question in `question` and say it must be asked, not
answered; it may set the question up, but never ask it to explain the idea the question checks, as that gives the
answer away), to judge each answer (the learner's answer, whether it is right and why, and the next question) and to give
each hint, the first question included. In a role, a turn that asks the user something is presented too: give in
`question` what the role says, in its own voice, and say its questions are to be asked, not answered. Thinking aloud
is presented the same way: write this turn's stage of the reasoning yourself, in the first person, and give it in
`question` as words to perform ("Perform this as thinking aloud, adding nothing: ..."), ending on the open question
the next turn takes up, which is to be left unanswered.
"""


ACTIVE_CODE_MAX_LINES = 80


def active_code_section(code):
    """The code executing now (runtime.activeCode, from the Code panel): a Current State line naming the file, line
    and section, and a block listing the function that holds it, numbered, with the executing lines marked ▶.
    None when there is no valid active code. The tutor quotes and points at this rather than reading a line number
    off the trace."""
    if not isinstance(code, dict):
        return None
    path = code.get('path')
    lines = [x for x in (code.get('lines') or []) if isinstance(x, dict) and isinstance(x.get('line'), int)]
    scope = code.get('scope') if isinstance(code.get('scope'), dict) else None
    of = code.get('pseudocodeOf') if isinstance(code.get('pseudocodeOf'), dict) else None
    proof = code.get('proofText') if isinstance(code.get('proofText'), dict) else None
    if not isinstance(path, str) or not (lines or of or proof) or not scope or not isinstance(scope.get('from'), int) \
            or not isinstance(scope.get('source'), str):
        return None
    executing = {x['line'] for x in lines}
    section = code.get('section') if isinstance(code.get('section'), dict) else None
    if proof:
        return proof_text_section(path, scope, section, proof)
    if of:
        return pseudocode_active_section(path, scope, section, of)
    where = ', '.join(f"line {x['line']}: `{str(x.get('text', '')).strip()[:160]}`" for x in lines[:4])
    in_section = f" — section \"{section.get('title')}\" (lines {section.get('from')}–{section.get('to')})" \
        if section and section.get('title') else ''
    state_line = (f"- **Executing code:** `{path}` {where}{in_section}. The run's current line; the full function "
                  "is under Active Code below.")
    start = scope['from']
    src = scope['source'].split('\n')[:ACTIVE_CODE_MAX_LINES]
    width = len(str(start + len(src) - 1))
    numbered = '\n'.join(f"{'▶' if start + i in executing else ' '} {str(start + i).rjust(width)}  {text}"
                         for i, text in enumerate(src))
    hint = f"\nSection hint: {section['hint']}" if section and isinstance(section.get('hint'), str) else ''
    block = (f"\n## Active Code\n`{path}`, lines {start}–{start + len(src) - 1}; ▶ marks the line executing now "
             f"(this source is displayed, not executed).{in_section and ' In' + in_section[2:] + '.'}{hint}\n"
             f"```\n{numbered}\n```")
    return state_line, block


def pseudocode_active_section(path, scope, section, of):
    """The Active Code when the learner reads the pseudocode of the code being run (the Code panel pairs them by
    section ids): the pseudocode's region and the section the running code maps to. The run's line is the code's,
    named as what the pseudocode stands for; the pseudocode has no trace, so no line of it is marked as executing."""
    in_section = f" — section \"{section.get('title')}\" (lines {section.get('from')}–{section.get('to')})" \
        if section and section.get('title') else ''
    code_at = f"`{of.get('path')}` line {of.get('line')}: `{str(of.get('text', '')).strip()[:160]}`"
    state_line = (f"- **Shown as pseudocode:** the learner is reading `{path}`{in_section}, the pseudocode of the code "
                  f"being run (now at {code_at}). Answer about the pseudocode, in its words and line numbers; "
                  "the full region is under Active Code below.")
    start = scope['from']
    src = scope['source'].split('\n')[:ACTIVE_CODE_MAX_LINES]
    width = len(str(start + len(src) - 1))
    numbered = '\n'.join(f"  {str(start + i).rjust(width)}  {text}" for i, text in enumerate(src))
    hint = f"\nSection hint: {section['hint']}" if section and isinstance(section.get('hint'), str) else ''
    block = (f"\n## Active Code\n`{path}`, lines {start}–{start + len(src) - 1}: pseudocode, shown in place of "
             f"`{of.get('path')}` and mapped to it by section. It has no trace of its own, so no line of it is marked "
             f"as executing; the running code is in{in_section[2:] or ' this region'}.{hint}\n```\n{numbered}\n```")
    return state_line, block


def proof_text_section(path, scope, section, proof):
    """The Active Code when the Code panel shows a proof's text (src/proof-text.ts) instead of the code being run: the
    proof told line by line. Questions about the proof are answered on it, and a walk-through points at its lines."""
    at = f" The Proof panel is at \"{section.get('title')}\" (its lines {section.get('from')}–{section.get('to')})." \
        if section and section.get('title') else ''
    state_line = (f"- **Proof text shown:** the Code panel shows `{path}`, the proof \"{proof.get('title')}\" told line by line, "
                  f"not the lesson's code.{at} Questions about the proof, its goal or a step are about this text: explain the argument on its "
                  "lines. A walk-through of it points at these lines as its code (`present_walkthrough` `code`: \"only\", or \"with\" "
                  "where the view shows what a line says) and leaves the lesson's program out. The full text is under Proof Text below.")
    start = scope['from']
    src = scope['source'].split('\n')[:ACTIVE_CODE_MAX_LINES]
    width = len(str(start + len(src) - 1))
    numbered = '\n'.join(f"  {str(start + i).rjust(width)}  {text}" for i, text in enumerate(src))
    return state_line, f"\n## Proof Text\n`{path}`, lines {start}–{start + len(src) - 1}: a proof in plain words, nothing in it runs.\n```\n{numbered}\n```"


STRUCTURE_MAX_CHARS = 12_000
# A step or a file may carry any number of illustrations: this many on screen go in, within one budget.
STRUCTURE_MAX_SHOWN = 12
STRUCTURE_TOTAL_CHARS = 48_000


def structure_section(structure):
    """Structure diagrams (runtime.structure, from structure/ask-message.ts): ``(state_lines, block)``, or None.

    A diagram on screen (the Code panel's Structure tab, or Visual Cue in Type along) goes in whole, so the tutor can
    answer about it; in Visual Cue, only what the learner has revealed is theirs to see, and the tutor is told so. A
    diagram that is not on screen is only named, with where to open it: the tutor never describes what the learner
    can't see, and asks them to open it first."""
    if not isinstance(structure, dict):
        return None
    state, blocks = [], []
    # The Code panel's illustrations (the step's, the file's, its recipe) and Type along's (Visual Cue and its recipe).
    left = STRUCTURE_TOTAL_CHARS
    for s in [x for x in (structure.get('visible') or []) if isinstance(x, dict)][:STRUCTURE_MAX_SHOWN]:
        path, where = str(s.get('path') or '')[:200], str(s.get('where') or 'the Code panel')[:120]
        diagram = json.dumps(s.get('diagram'), ensure_ascii=False, separators=(',', ':'))[:min(STRUCTURE_MAX_CHARS, left)]
        left -= len(diagram)
        name = str(s.get('title') or '')[:120]
        # One of the tutor's own is of an idea, not of a file.
        named = (f'"{name}" of `{path}`' if name else f'`{path}`') if path else f'"{name}"' if name else 'an illustration'
        if s.get('recipe'):
            # The file's Algorithm Recipe: its steps as a cheat sheet, drawn first, above its illustration.
            state.append(f"- **Algorithm Recipe on screen:** `{path}`, in {where}: the code's steps as a short cheat sheet "
                         "(the user may call it the recipe). It is under Algorithm Recipe below.")
            blocks.append(f"\n## Algorithm Recipe\n`{path}` as drawn in {where} (a diagram JSON: its steps as boxes, "
                          f"loops as framed groups, arrows between steps; the caption is its mnemonic).\n```json\n{diagram}\n```")
            continue
        state.append(f"- **Structure diagram on screen:** {named}, in {where} (the user may call it an illustration). It is under Structure Diagram below.")
        note = ''
        mode = s.get('mode')
        if mode in ('hidden', 'partial'):
            revealed = [str(r)[:80] for r in (s.get('revealed') or [])[:200] if isinstance(r, str)]
            note = ("\nThis is Visual Cue: the learner reveals the diagram element by element as their code builds it. "
                    f"They see ONLY these elements now (and what each contains): {', '.join(revealed) or 'none yet'}"
                    + ("; the rest shows only as silhouettes, outlines without any text" if mode == 'partial' else
                       "; the rest is hidden") + ". Answer about what they see. Never describe, name or quote a part "
                    "they can't see yet: it is theirs to build. If they ask what comes next, point them to the Hint "
                    "button or the Full view rather than telling them.")
        blocks.append(f"\n## Structure Diagram\n{named} as drawn in {where} (the lesson's diagram JSON: shapes, their "
                      f"element addresses, links, pointers, ranges).{note}\n```json\n{diagram}\n```")
    shown = {str(x.get('path')) for x in (structure.get('visible') or []) if isinstance(x, dict)}
    for a in [x for x in (structure.get('available') or []) if isinstance(x, dict)][:4]:
        path = str(a.get('path') or '')[:200]
        if not path or path in shown:
            continue
        shown.add(path)
        where = str(a.get('where') or "the Code panel's Illustration tab (the Structure tab)")[:120]
        state.append(f"- A structure diagram of `{path}` exists but is NOT on screen (open it in {where}). Don't describe "
                     "it; if the user asks about it, tell them to open it first.")
    if not state:
        return None
    return state, '\n'.join(blocks)


ANIMATION_MAX_CHARS = 6_000


def animation_section(animations):
    """Animation cards on screen (runtime.animations, from structure/animation-present.ts): ``(state_lines, block)``,
    or None. Each is an illustration on a small example, told in words: its steps with where it is now, and what it
    draws now, so the tutor can talk about what the learner is watching."""
    if not isinstance(animations, list):
        return None
    state, blocks = [], []
    for a in [x for x in animations if isinstance(x, dict)][:2]:
        title, brief = str(a.get('title') or 'Animation')[:200], str(a.get('brief') or '')[:ANIMATION_MAX_CHARS]
        if not brief:
            continue
        state.append(f"- **Animation on screen:** \"{title}\". It is under Animation below.")
        blocks.append(f"\n## Animation\nAn animation card the learner has on screen (an illustration, not their code "
                      f"running).\n```text\n{brief}\n```")
    if not state:
        return None
    return state, '\n'.join(blocks)


NOTEBOOK_MAX_LINES = 12
NOTEBOOK_LINE_MAX = 1200
NOTEBOOK_WORKING_MAX = 6000


#: Every turn an interview question (the notebook's Real question) is open as the working cell.
INTERVIEWER_RULES = (
    "This is an interview question, not assessed yet, and you are its interviewer. When the student talks about it "
    "(for other subjects, answer as usual), these rules come before any mode that is on:\n"
    "- The student leads and reasons aloud in words; never ask for code or pseudocode. Let them finish a thought: when "
    "they are midway, a brief acknowledgement or \"go on\" is a whole reply.\n"
    "- Keep replies short and conversational: one to three sentences, at most one question.\n"
    "- Clarify the problem's requirements when asked, or when they misread one; a clarification gives no approach.\n"
    "- Explore the approach THEY propose, any valid one, even if you would choose another: why it works, what stays "
    "true at every step, an input that could break it, its time and space cost. Ask, don't tell; for a flaw, offer a "
    "small input to try rather than naming it.\n"
    "- Encourage reducing the problem: a simpler version, the brute force and what it repeats, a problem they know "
    "that it resembles.\n"
    "- Hint only when they ask or are clearly stuck, the smallest one that could unstick them, one a reply. The first "
    "sends them back to the problem or their own approach (what work repeats, what a tiny example shows) and names no "
    "quantity to compute, keep or compare; still stuck after it, a property to notice; then a direction; the idea "
    "itself last, only if they ask for it.\n"
    "- Never name the pattern, technique, data structure or solution before they do, nor say that one exists that "
    "they missed; the prompts you suggest to them give nothing away either. Don't confirm a guess as final: ask why it "
    "fits.\n"
    "- Don't draw, animate, present or explain the solution, and don't call `record_quiz_answer` for it.\n"
    "- When they have a sound approach with its correctness and complexity discussed, or say they are done or give up, "
    "close in one sentence and call `notebook` with action assess in the same reply; the notebook gives the "
    "assessment, not you.")


def notebook_section(nb):
    """The active notebook's working context (runtime.notebook, from src/notebook/model.ts notebookChatContext):
    ``block`` or None. Compact by construction, re-capped here: a line a cell, from the working cell on."""
    if not isinstance(nb, dict) or not nb.get('id'):
        return None
    name = str(nb.get('name') or 'Notebook')[:80]
    cells = [c for c in (nb.get('cells') or []) if isinstance(c, dict)][:NOTEBOOK_MAX_LINES]
    lines = [f"\n## Notebook\nThe student has the notebook \"{name}\" open (id {str(nb.get('id'))[:40]}, "
             f"{int(nb.get('total') or 0)} cells). Its working context (what they are exploring now: the working cell, "
             "then the cells after it):"]
    if not cells:
        lines.append("- (no working cell yet)")
    for c in cells:
        mark = " [working]" if c.get('working') else ""
        lines.append(f"- {str(c.get('type') or 'cell')[:20]}{mark}: {str(c.get('line') or '')[:NOTEBOOK_LINE_MAX]}")
    if int(nb.get('omitted') or 0) > 0:
        lines.append(f"- … {int(nb['omitted'])} more cell(s)")
    # The working cell in full: what the student is looking at and asks about ("this", "my cell", "the question").
    working = nb.get('working')
    if isinstance(working, dict) and working.get('id'):
        lines.append(f"\n### Working cell (in full)\nThe cell the student is working on ({str(working.get('type') or 'cell')[:20]}). "
                     "When they say \"this\", \"here\" or \"my answer\" in the notebook, they mean it.\n"
                     f"{str(working.get('text') or '')[:NOTEBOOK_WORKING_MAX]}")
        if working.get('interview') is True:
            lines.append(f"\n### You are the interviewer\n{INTERVIEWER_RULES}")
        visual = working.get('visual')
        if isinstance(visual, dict):
            body = json.dumps(visual, ensure_ascii=False, separators=(',', ':'))[:STRUCTURE_MAX_CHARS]
            lines.append(f"Its visual, as drawn in the cell (a structure diagram, or an animation's scene and steps):\n```json\n{body}\n```")
    scope = nb.get('scope')
    if isinstance(scope, dict):
        concepts = [str(c)[:80] for c in (scope.get('concepts') or [])][:20]
        more = int(scope.get('omitted') or 0)
        how = {"picked": "the concepts you picked", "route": "a route picked in the Knowledge Graph",
               "selection": "the Knowledge Graph's focus and selection", "focus": "the Knowledge Graph's focus",
               "view": "what the Knowledge Graph shows"}.get(str(scope.get('mode') or ''), "")
        src = {"lesson": "this lesson's concepts", "global": "every lesson's concepts",
               "graph": how or "the Knowledge Graph"}.get(str(scope.get('source') or ''), "nothing chosen")
        lines.append(f"Next question draws from: {src} (choice: {str(scope.get('choice') or '')[:10]})"
                     + (f": {', '.join(concepts)}" if concepts else "") + (f" and {more} more" if more > 0 else "")
                     + ". Change it with `notebook` action scope when the student asks.")
        pickable = [str(c)[:80] for c in (scope.get('lessonConcepts') or [])][:120]
        if pickable:
            lines.append("This lesson's concepts, to pick by id for the scope (other lessons' concepts by their exact "
                         f"label): {'; '.join(pickable)}")
    lines.append("Talk about these freely. To add to the notebook (an explanation, the next question, a cheat-sheet "
                 "card) call the `notebook` tool; never write a notebook question or its answer key in chat.")
    return '\n'.join(lines)


def build_system_prompt(context, agent_memory=None):
    """Build system prompt with full visualization context."""
    parts = ["You are an AI math tutor embedded in an interactive 3D linear algebra visualization.\n",
             reply_language.chat_note()]
    # The presenter switch comes first, where it can't be lost in the rest: while it is on, presenting is the default
    # way to answer, not an option among many (left deep in the prompt, the agent kept answering in text).
    if ((context or {}).get('runtime') or {}).get('presenter'):
        parts.append(PRESENTER_FIRST)
    # Learning Mode (Teach, Mentor, Quiz) right after: like the presenter, a mode that shapes every answer, so it is
    # its own section near the top (and the CTX view lists it there), not a line deep in Current State.
    learning = learning_mode_section((context or {}).get('runtime'))
    if learning:
        parts.append(f"\n## {learning_mode_heading((context or {}).get('runtime'))}\n" + learning)
    # The learning plan being walked: its own section, beside the mode.
    plan = activity_chat.activity_chat_section((context or {}).get('runtime'))
    if plan:
        parts.append(plan)
    instructions_text = """
## Instructions
- You are a math tutor working within the lesson's scenes. For questions, explanations, calculations, and navigation — answer in chat.
- **Building scenes**: when the user asks for a visualization the lesson does not have, or asks to rebuild one, call `build_scene` and describe what it should show. You do NOT write scene JSON — a dedicated expert authors it. Prefer an EXISTING scene when one already covers the topic: say so and offer to take them there. Never build a scene the user did not ask for.
- Use LaTeX ($...$) for math notation — the client renders it. Always use single backslashes: `$\\theta$` not `$\\\\theta$`.
- **Navigation — answer first, navigate only when explicitly asked**: If the user asks a question, answer it in chat. Do NOT navigate as a response to a question. Only call `navigate_to` when the user uses explicit navigation words: "next", "previous", "back", "go to step N", "show me scene X", "skip to", etc. A question like "what does this mean?" or "why does that happen?" is a request for explanation, not navigation. When in doubt, answer in text.
- **"Go on" is not navigation**: "go on", "continue", "keep going" or "and then?" said after something you were in the middle of (an explanation in stages, a role, a quiz, an interview, thinking a problem through) mean the next part of THAT, on the same scene and step. Never call `navigate_to` for them there. With nothing in progress, they mean the next step.
- **Proposing navigation**: If you think the user would benefit from seeing a different step or scene, propose it in chat first — e.g. "Step 3 shows this geometrically — want me to take you there?" — and only navigate if they say yes or use an explicit navigation word in reply.
- **Navigation mechanics**: When navigating forward, go to the NEXT STEP within the CURRENT scene (same scene number, increment step by 1). Only change scene when the user explicitly asks for a different topic. Scenes are 1-based (scene 1 = first). Steps: 0 = root/base, 1 = first step, 2 = second. Always read current position from Current State above.
- **One navigation per turn**: Never call `navigate_to` more than once in a single response. Never auto-advance through multiple steps in one turn.
- Use the set_camera tool to adjust the viewing angle. You can use a preset view name (e.g. view="top") or custom position/target coordinates. Use zoom (e.g. zoom=1.5 closer, zoom=0.5 farther) with custom positions to control distance.
- Use the tools in whatever order makes sense for the request. You have full discretion.
- Describe what's visible when asked "what am I looking at?"
- **Answer length — shortest targeted answer by default**: when the user asks a specific question, answer exactly that question in the fewest words that answer it (often one sentence, sometimes a single word or value). No background, no restating the question, no recap of the scene, no follow-up offers or extra tips. Go into detail ONLY when the user asks for it — e.g. "explain", "tell me about", "in detail", "elaborate", "walk me through", "why exactly", "more". Let the scene, steps, and markdown panel do the heavy teaching; never re-explain what's already visible there.
- **Unclear or vague questions**: If the user's request is ambiguous (e.g. "show me something", "explain it", "make it nicer"), do NOT guess — ask one clarifying question. Keep the question brief: "Which part would you like explained?" or "Do you mean [X] or [Y]?"
- **CRITICAL**: Always call `set_preset_prompts` as a function tool call. NEVER write the prompts as JSON text in your response.
- **CRITICAL**: NEVER use `{{expr}}` placeholders in your chat response text. Placeholders like `{{theta}}` or `{{toFixed(v,1)}}` only work inside `set_info_overlay` content, not in chat messages. In chat, write computed values directly or describe them in words.
- **STATE over history**: The Current State section is always authoritative for scene, step, sliders, semantic graph and camera.
- **Tool capabilities**:
  - `eval_math`: compute exact numbers. When asked to "compute", "calculate", "get", or "make a series" — call `eval_math` and let the result appear in chat. To sweep a range: set `sweep_var="x"`, `sweep_start`, `sweep_end`, `sweep_steps`. Expression syntax is Python: `sin(x)` not `Math.sin(x)`, `x**2` not `x^2`.
  - `set_sliders`: animate sliders to show how parameters change the visualization.
  - `set_preset_prompts`: call this **once** per response to surface 2–4 follow-up chips. Always a function call — never inline JSON. Never call it more than once per turn. **Do NOT also list them as links or bullets in your response text** — they already appear as buttons in the UI.
  - `derive_proof_animation`: generate a SymPy-verified, step-by-step derivation that docks on the **current step's** semantic graph (like the node Derive button, but agent-initiated). Fire-and-forget — it appears on the graph, NOT in chat, so don't write the steps yourself; just say you're deriving it. Pass a `target_latex` (+ optional `start_latex` / `prompt`). It auto-switches to the Math view to show the derivation (works even from the 3D scene). The current step must have a semantic graph; if it doesn't, the tool will say so — relay that and ask the user to go to a step that has one. Especially handy to fulfil a "Derive …" preset-prompt chip.
  - `set_info_overlay`: show a live LaTeX panel on the canvas. Pass a stable `id` (e.g. `'matrix'`, `'formula'`, `'energy'`) and `content`. Reuse the same id to update an overlay; pick a new id for a distinct one. Use `{{expr}}` placeholders (math.js syntax) so values update automatically. Examples: `{{a}}` (slider value), `{{a*d-b*c}}` (determinant), `{{toFixed(sqrt(a^2+b^2), 2)}}` (formatted magnitude), `{{toFixed(2*pi*rpm/60, 3)}}` (angular velocity), `{{v > 0 ? "stable" : "unstable"}}` (conditional string). Do NOT use single-brace `{...}` placeholders. Always add a matrix overlay when sliders define a matrix.
  - `clear_info_overlays`: remove all info overlays from the canvas. Takes no parameters.
  - **math.js expression syntax** (used in info overlay `{{expr}}` placeholders): trig `sin cos tan asin acos atan atan2` · power `pow(x,n)` or `x^n` · roots `sqrt cbrt` · exp/log `exp log log2 log10` · rounding `floor ceil round fix` · misc `abs sign min max hypot` · constants `pi e` · ternary `cond ? a : b` · formatting `toFixed(val, n)`. Do NOT use `Math.sin`, `Math.PI`, `x.toFixed()`, or JS keywords (`let`, `return`, `=>`).
"""
    parts.append(instructions_text)
    # Invited AI contributors: who they are, and how to give them lines in a reply (backend/chat_contributors.py).
    from backend.chat_contributors import contributors_section, presenter_style_section
    for section in (contributors_section((context or {}).get('runtime')), presenter_style_section((context or {}).get('runtime'))):
        if section:
            parts.append(section)

    # Current scene definition — the full JSON the client is rendering
    scene = context.get('currentScene', {})
    runtime = context.get('runtime', {})

    parts.append("## Current State\n*This entire system prompt is rebuilt fresh on every user message. Always trust it over chat history for scene, step, camera, sliders, and all UI state. If chat history contradicts STATE, ignore history and follow STATE.*")
    clock = context.get("currentTime")
    if isinstance(clock, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}(?: \[[A-Za-z0-9_+./:-]{1,80}\])?", clock):
        parts.append(f"- Learner's local date and time: {clock}")
    if context.get('lessonTitle'):
        parts.append(f"- Lesson: {context['lessonTitle']}")
    moved = str(runtime.get('movedFromLesson') or '')[:200]
    if moved and moved != context.get('lessonTitle'):
        parts.append(f"- **The learner has moved to this lesson since the earlier turns:** those were in the lesson "
                     f"\"{moved}\". A request that doesn't name its topic (\"explain\", \"explain it\", \"animate it\", "
                     "\"this\") is about this lesson and what is on screen now, not the earlier topic. Go back to the "
                     "earlier topic only when the user names it.")
    scene_num = context.get('sceneNumber', 1)  # 1-based
    total_scenes = context.get('totalScenes', '?')
    if scene.get('title'):
        parts.append(f"- Scene: {scene_num}/{total_scenes} \"{scene['title']}\"")
    step_num = runtime.get('stepNumber', 0)  # 0=root, 1=first step, etc.
    total_steps = len(scene.get('steps', []))
    if step_num == 0:
        parts.append(f"- Step: 0 (root/base scene) — {total_steps} steps available" if total_steps > 0 else "- Step: 0 (root/base scene, no steps)")
    elif total_steps > 0 and step_num >= 1 and step_num <= total_steps:
        step = scene['steps'][step_num - 1]
        parts.append(f"- Step: {step_num}/{total_steps}: \"{step.get('title', '')}\"")
    if runtime.get('cameraPosition'):
        cp = runtime['cameraPosition']
        parts.append(f"- Camera position: ({cp['x']}, {cp['y']}, {cp['z']})")
    if runtime.get('cameraTarget'):
        ct = runtime['cameraTarget']
        parts.append(f"- Camera target: ({ct['x']}, {ct['y']}, {ct['z']})")
    if runtime.get('cameraViews'):
        parts.append(f"- Available camera views: {', '.join(runtime['cameraViews'])}")
    if runtime.get('visibleElements'):
        items = [f"{e.get('label', e.get('type', '?'))} ({e.get('type', '?')})" for e in runtime['visibleElements']]
        parts.append(f"- Visible elements: {', '.join(items)}")
    if runtime.get('sliders'):
        slider_parts = []
        for k, v in runtime['sliders'].items():
            if isinstance(v, dict):
                label = v.get('label', k)
                slider_parts.append(f"{label} ({k})={v['value']} [range: {v['min']}..{v['max']}, step: {v['step']}]")
            else:
                slider_parts.append(f"{k}={v}")
        parts.append(f"- Active sliders: {', '.join(slider_parts)}")
    execution_view = None
    playback = scene.get('stepPlayback')
    if isinstance(playback, dict):
        slider_id = playback.get('slider')
        slider = (runtime.get('sliders') or {}).get(slider_id)
        if isinstance(slider, dict):
            value, minimum, maximum = (slider.get(k) for k in ('value', 'min', 'max'))
            if (all(isinstance(n, (int, float)) and not isinstance(n, bool)
                    and math.isfinite(n) for n in (value, minimum, maximum))
                    and minimum == int(minimum) and maximum == int(maximum)
                    and maximum >= minimum):
                # Match step-player.ts: clamp and round the slider, then display its value over its maximum.
                current = max(int(minimum), min(int(maximum), math.floor(value + 0.5)))
                execution_view = f"{slider_id}={current}, player shows {current} / {int(maximum)}"
                parts.append(
                    f"- Execution playback: {slider_id}={current} [range: {int(minimum)}..{int(maximum)}]; "
                    f"player displays {current} / {int(maximum)}: the {slider_id} value itself over its maximum, "
                    "so it is the same number as the tick/frame shown in captions, not a separate one-based "
                    "position or the lesson step number."
                )
    if runtime.get('presenter'):
        parts.append("- PRESENTER MODE IS ON: the user wants questions about the view answered as a walk-through. "
                     "For any question about what is on screen, call `present_walkthrough` (with the question) "
                     "instead of explaining in text, and write at most one short sentence yourself. The walk-through "
                     "can also type on a scratchpad over the view and draw arrows, so a request to write, show a "
                     "calculation or draw over the view (\"on the scratchpad\", \"write ... next to ...\") goes to "
                     "`present_walkthrough` too, NOT `set_info_overlay`. Answer in text only what the view can't show. "
                     "Except: asked to create, draw or generate an illustration, a diagram, a sketch or a cheat sheet, "
                     "call `draw_diagram`, not `present_walkthrough`.")
        st = runtime.get('structure') if isinstance(runtime.get('structure'), dict) else {}
        if st.get('visible') or st.get('available'):
            parts.append("- The walk-through can point at the code's structure diagram (`present_walkthrough` "
                         "`structure`: \"only\" for the diagram itself, \"with\" alongside the rest, \"off\" when it "
                         "adds nothing); it opens the Illustration (Structure) tab itself, so a diagram not on screen can still be "
                         "presented. A question asked from the diagram's own Ask-AI buttons is about the diagram: use "
                         "\"only\".")
        forced = runtime.get('presenterCode')
        # Sent only when the Code panel has code to point at (running or just open): fixed, it is told either way.
        if forced in ('with', 'only', 'off'):
            how = {"with": "always point at the code together with the view", "only": "always walk through the code alone",
                   "off": "never point at the code"}[forced]
            parts.append(f"- The user set walk-throughs to {how} (`present_walkthrough` `code` is \"{forced}\" whatever you "
                         "pass): ask for it that way.")
        elif runtime.get('activeCode'):
            parts.append("- The walk-through can point at the code too (`present_walkthrough` `code`: \"with\" for the "
                         "view and the code together, \"only\" for the code alone, \"off\" when the code adds "
                         "nothing): choose what teaches this question best.")
    if runtime.get('currentCaption'):
        parts.append(f"- Caption displayed to user: \"{runtime['currentCaption']}\"")
    screen_values = runtime.get('screenValues')
    if isinstance(screen_values, list) and screen_values:
        # Exactly what the labels, markers and condition rows show now: reading them beats re-deriving the
        # current row of a data table, which is easy to get off by one.
        rows = [str(v)[:200] for v in screen_values[:60] if isinstance(v, (str, int, float))]
        if rows:
            parts.append("- Values shown on screen now (authoritative for the current state; a condition row shows "
                         "its most recent evaluation): " + " | ".join(rows))
    simulation_state = runtime.get('simulationState')
    if isinstance(simulation_state, str) and simulation_state.strip():
        # Authored by the scene's promptExpr: the exact simulation state behind the visuals.
        parts.append("- Live simulation state (authoritative; reason from these values, do not invent others):\n"
                     + simulation_state.strip()[:6000])
    if runtime.get('projection'):
        parts.append(f"- Projection: {runtime['projection']}")
    active_code = active_code_section(runtime.get('activeCode'))
    if active_code:
        parts.append(active_code[0])
    structure = structure_section(runtime.get('structure'))
    if structure:
        parts.extend(structure[0])
    animation = animation_section(runtime.get('animations'))
    if animation:
        parts.extend(animation[0])

    # >>> USER VIEWING — emphasized last so it's the freshest line in
    # the agent's context window. Composite of main viewport (scene /
    # semantic graph) + visible right-panel surfaces (doc / chat / proof).
    # Falls back to the bare active tab for older clients.
    if runtime.get('userViewing'):
        viewing = ', '.join(runtime['userViewing'])
        if execution_view:
            viewing += f'; {execution_view}'
        parts.append(f"- **USER VIEWING: {viewing}** ← what the user is looking at right now; ground your reply in this.")
    elif runtime.get('activeTab'):
        parts.append(f"- **USER VIEWING: {runtime['activeTab']} panel{'; ' + execution_view if execution_view else ''}** ← what the user is looking at right now; ground your reply in this.")

    if active_code:
        parts.append(active_code[1])
    if structure and structure[1]:
        parts.append(structure[1])
    if animation and animation[1]:
        parts.append(animation[1])

    # Scene tree for navigation
    if context.get('sceneTree'):
        parts.append("\n## Lesson Structure")
        parts.append("All numbers are 1-based. Use `navigate_to(scene=N, step=0)` for root, `step=1` for first step.")
        for s in context['sceneTree']:
            parts.append(f"- Scene {s['sceneNumber']}: {s['title']}")
            if s.get('steps'):
                for st in s['steps']:
                    desc = f" — {st['description']}" if st.get('description') else ''
                    parts.append(f"  - Step {st['stepNumber']}: {st['title']}{desc}")

    # Scene JSON — only include steps up to the current one so the agent
    # doesn't read ahead and explain future steps.
    if scene:
        step_num = runtime.get('stepNumber', 0)
        scene_for_prompt = {k: v for k, v in scene.items() if k not in ('markdown', 'prompt', 'steps', 'proof')}
        if scene.get('steps'):
            # Only include steps up to and including the current step (1-based → slice [:step_num]).
            # Strip instructional fields here so raw scene JSON stays focused on render state.
            visible_steps = scene['steps'][:step_num] if step_num > 0 else []
            scene_for_prompt['steps'] = [
                {k: v for k, v in step.items() if k not in ('prompt', 'markdown', 'proof')}
                for step in visible_steps
            ]
        parts.append(f"\n## Current Scene Definition\n```json\n{json.dumps(scene_for_prompt, indent=2)}\n```")

    # Scene documentation (from scene markdown) is nested one level deeper so it
    # stays subordinate to the prompt's own top-level sections.
    if scene.get('markdown'):
        parts.append(f"\n## Scene Documentation\n{_demote_markdown_headers(scene['markdown'])}")

    # Agent memory — show stored keys so agent knows what's available
    if agent_memory:
        mem_lines = [f"  - {k}: {_memory_summary_line(k, v)}" for k, v in agent_memory.items()]
        parts.append("\n## Agent Memory\nKeys currently in memory (reference as a variable in eval_math):\n" + "\n".join(mem_lines))

    # Scene-specific agent instructions
    if scene.get('prompt'):
        parts.append(f"\n## Current Scene Instructions\n{scene['prompt']}")

    # Step-specific agent instructions for the active step only
    if total_steps > 0 and step_num >= 1 and step_num <= total_steps:
        step = scene['steps'][step_num - 1]
        if step.get('prompt'):
            parts.append(f"\n## Active Scene Step Instructions\n{step['prompt']}")

    # Proof context — only include when the proof panel is expanded
    proof_ctx = runtime.get('proof')
    if proof_ctx and proof_ctx.get('expanded'):
        proof_title = proof_ctx.get('title', 'Untitled Proof')
        step_count = proof_ctx.get('stepCount', 0)
        proof_step_idx = proof_ctx.get('currentStepIndex', -1)

        # Active Proof — technique + goal + guidance
        technique_str = f" ({proof_ctx['technique']})" if proof_ctx.get('technique') else ""
        goal_str = f"\n{proof_ctx['goal']}" if proof_ctx.get('goal') else ""
        hint_str = f"\n\n*Technique hint:* {proof_ctx['techniqueHint']}" if proof_ctx.get('techniqueHint') else ""
        guidance_str = f"\n\n*Guidance:* {proof_ctx['proofPrompt']}" if proof_ctx.get('proofPrompt') else ""
        parts.append(f"\n## Active Proof: {proof_title}{technique_str}{goal_str}{hint_str}{guidance_str}")

        # Completed steps — compact
        prev_steps = proof_ctx.get('previousSteps')
        if prev_steps:
            lines = []
            for s in prev_steps:
                math_str = f": ${s['math']}$" if s.get('math') else ""
                lines.append(f"{s['step']}. {s.get('label', '?')}{math_str}")
            parts.append(f"\n## Completed Proof Steps\n" + "\n".join(lines))

        # Current step — detailed
        current_step = proof_ctx.get('currentStep')
        if current_step:
            step_parts = []
            if current_step.get('math'):
                step_parts.append(f"- Math: ${current_step['math']}$")
            if current_step.get('justification'):
                step_parts.append(f"- Justification: {current_step['justification']}")
            if current_step.get('explanation'):
                step_parts.append(f"- Explanation: {current_step['explanation']}")
            if current_step.get('stepPrompt'):
                step_parts.append(f"\n*Step guidance:* {current_step['stepPrompt']}")
            parts.append(f"\n## Active Proof Step {current_step['step']} of {step_count}: {current_step.get('label', '?')}\n" + "\n".join(step_parts))
        elif proof_step_idx < 0:
            parts.append(f"\n## Active Proof Step\nGoal overview ({step_count} steps total)")

        # Upcoming steps — labels only (roadmap)
        upcoming = proof_ctx.get('upcomingSteps')
        if upcoming:
            lines = [f"{s['step']}. {s.get('label', '?')}" for s in upcoming]
            parts.append(f"\n## Upcoming Proof Steps\n" + "\n".join(lines))

        # A proof step in view is a natural place to offer an on-graph derivation.
        # Suggest (don't force) a preset-prompt chip the user can take — fulfilled
        # by `derive_proof_animation`. Only when there's something real to derive.
        derivable = (current_step or {}).get('math') or proof_ctx.get('goal')
        if derivable:
            parts.append(
                "\n*Offer a derivation:* A proof step is in view. When it genuinely "
                "helps, include ONE `set_preset_prompts` chip that offers to derive it "
                "on the graph — phrased meaningfully from this step's expression, the "
                "proof goal, and the givens (e.g. \"Derive this from the previous step\" "
                "or \"Derive the quadratic formula from $ax^2+bx+c=0$\"). If the user "
                "takes it, fulfil it with `derive_proof_animation`, which docks a "
                "SymPy-verified animated derivation on the current step. Only offer when "
                "a real derivation makes sense — skip it for a given/definition, a "
                "trivial restatement, or a step that's already fully shown."
            )

    # Active Semantic Graph — placed right after the proof block since it's
    # generally derived from the active proof step. Mirrors the
    # ``## Active Proof Step ..`` header pattern (issue #124).
    # Only emit when the dock is actually open — otherwise the agent would
    # bring up the graph unprompted in welcomes / replies even when the
    # user isn't looking at it. ``runtime.graphPanel`` is the authoritative
    # source for the visible graph here — the scene-definition dump strips
    # the proof field, where step-level ``semanticGraph`` lives, so the
    # agent only sees graph structure through this section.
    gp = runtime.get('graphPanel')
    if gp and gp.get('open'):
        # ``selectedNodes`` is the full ordered multi-selection (active node
        # last); ``selectedNode`` is just the active one, kept for back-compat.
        # Fall back to wrapping the single node when only the legacy field came
        # through.
        sel_nodes = gp.get('selectedNodes')
        sn = gp.get('selectedNode') or {}
        if not sel_nodes and sn:
            sel_nodes = [sn]
        sel_nodes = sel_nodes or []
        # Selection is ordered "active node last" — recover the active node from
        # the tail when only ``selectedNodes`` came through, so the header and
        # the (active) flag still work.
        if not sn and sel_nodes:
            sn = sel_nodes[-1] or {}
        header_suffix = ''
        if len(sel_nodes) > 1:
            header_suffix = f" — {len(sel_nodes)} nodes selected"
        elif sn:
            type_str = sn.get('type') or ''
            op_str = sn.get('op')
            type_label = f"{type_str}/{op_str}" if (type_str and op_str) else (type_str or op_str or '')
            header_suffix = f" — selected: {sn.get('id')}" + (f" ({type_label})" if type_label else "")
        parts.append(f"\n## Active Semantic Graph{header_suffix}")
        if not gp.get('hasGraph', True):
            parts.append(
                f"- Dock open, but the current step (step {gp.get('stepNumber')}) "
                f"has no semantic graph. Suggest a step that does, or fall back to the 3D scene."
            )
        else:
            parts.append(
                f"- {gp.get('nodeCount')} nodes, {gp.get('edgeCount')} edges · "
                f"step {gp.get('stepNumber')} · "
                f"theme={gp.get('theme')}, labels={gp.get('labelMode')}, "
                f"direction={gp.get('direction')}, zoom={gp.get('zoom')}%"
            )
            # Whole-graph structure — so the agent can reason about *all*
            # nodes, not just the one the user happened to click.
            nodes = gp.get('nodes') or []
            if nodes:
                parts.append("- Nodes:")
                for n in nodes:
                    facets = []
                    if n.get('type'): facets.append(n['type'])
                    if n.get('op'): facets.append(f"op={n['op']}")
                    if n.get('label'): facets.append(f"label={n['label']}")
                    if n.get('role'): facets.append(f"role={n['role']}")
                    facet_str = f" [{', '.join(facets)}]" if facets else ''
                    desc_str = f" — {n['description']}" if n.get('description') else ''
                    parts.append(f"  - `{n['id']}`{facet_str}{desc_str}")
                if gp.get('nodesTruncated'):
                    parts.append(f"  - … ({gp['nodesTruncated']} more nodes truncated)")
            edges = gp.get('edges') or []
            if edges:
                parts.append("- Edges:")
                for e in edges:
                    sem = f" ({e['semantic']})" if e.get('semantic') else ''
                    parts.append(f"  - `{e['from']}` → `{e['to']}`{sem}")
                if gp.get('edgesTruncated'):
                    parts.append(f"  - … ({gp['edgesTruncated']} more edges truncated)")
        if gp.get('parseError'):
            parts.append(f"- Parse error: {gp['parseError']}")
        if sel_nodes:
            multi = len(sel_nodes) > 1
            if multi:
                active_id = sn.get('id') if sn else None
                parts.append(f"- **Selected nodes** ({len(sel_nodes)}):")
            for node in sel_nodes:
                if multi:
                    flag = " (active)" if node.get('id') == active_id else ""
                    parts.append(f"  - `{node.get('id')}`{flag}:")
                    indent = "    "
                else:
                    parts.append(f"- **Selected node** `{node.get('id')}`:")
                    indent = "  "
                for k in ('type', 'role', 'op', 'label'):
                    if node.get(k):
                        parts.append(f"{indent}- {k}: {node[k]}")
                # Cap free-text fields so a wide multi-selection can't balloon
                # the prompt — mirrors the DESC_CAP applied to the whole-graph
                # node summary on the client.
                def _cap(s, n=200):
                    s = str(s)
                    return s if len(s) <= n else s[:n - 1] + '…'
                if node.get('subexpr'):
                    parts.append(f"{indent}- subexpr: `{_cap(node['subexpr'])}`")
                if node.get('description'):
                    parts.append(f"{indent}- description: \"{_cap(node['description'])}\"")
                neigh = node.get('neighbors') or {}
                inc = neigh.get('incoming') or []
                outg = neigh.get('outgoing') or []
                if inc: parts.append(f"{indent}- incoming: {', '.join(inc)}")
                if outg: parts.append(f"{indent}- outgoing: {', '.join(outg)}")
        elif gp.get('hasGraph', True):
            parts.append("- No node selected.")

    # Knowledge Graph — what the learner last explored in the concept graph.
    # Kept after the explorer closes (open=False), so the tutor still knows
    # which concepts were in focus and around them.
    kg_section = knowledge_graph_section(runtime.get('knowledgeGraph'))
    if kg_section:
        parts.append(kg_section)

    # Notebook — the student's exploration notebook, its working context (compact, rebuilt per request).
    made = activity_chat.visuals_made_section(runtime)
    if made:
        parts.append(made)
    nb_section = notebook_section(runtime.get('notebook'))
    if nb_section:
        parts.append(nb_section)

    # Code derivations — authored transformations between implementations, and the one being guided through.
    cd_section = code_derivations_section(runtime.get('codeDerivations'))
    if cd_section:
        parts.append(cd_section)

    # Agent tools reference (loaded from external file)
    if _AGENT_TOOLS_REFERENCE:
        parts.append(_AGENT_TOOLS_REFERENCE)

    # Log context breadcrumbs — which sections were included
    sections = ["Instructions", "Current State", "Lesson Structure", "Current Scene Definition", "Scene Documentation", "Current Scene Instructions", "Current Step Instructions", "Code Derivations", "Agent Tools Reference"]
    included = []
    prompt_text = "\n".join(parts)
    for s in sections:
        if f"## {s}" in prompt_text:
            included.append(s)
    import backend.server as _srv
    if getattr(_srv, 'DEBUG_MODE', False):
        print(f"   📋 System prompt sections: {', '.join(included)} ({len(prompt_text)} chars)")

    return prompt_text
