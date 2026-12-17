"""The planner's signature: what it is told, and what it must answer.

Every input is ``str`` (see ``handlers/learning_plan/format.py``). The
``desc``s are prompt surface, written for the model.
"""
from __future__ import annotations

import dspy
from pydantic import BaseModel, ConfigDict, Field


class PlanObjective(BaseModel):
    """One thing the learner will be able to do, and how it would show."""

    model_config = ConfigDict(extra="ignore")

    key: str = Field(description="O1, O2, …")
    text: str = Field(description="what the learner will be able to do, as something one could watch them do (such as "
                                  "explaining, deriving, predicting, tracing, implementing, choosing or comparing), never "
                                  "just understanding or knowing; one phrase, wholly in the language of your answer")
    kind: str = Field(default="", description="concept, reasoning, application, algorithm, invariant, implementation "
                                              "or transfer")
    criterion: str = Field(default="", description="what a successful answer or piece of work would show, specific enough "
                                                   "to judge by")
    concepts: str = Field(default="", description="the concept handles it rests on, e.g. C1, C4; may be empty")


class PlanPick(BaseModel):
    """One step of the plan."""

    model_config = ConfigDict(extra="ignore")

    activity: str = Field(default="learn", description="learn: open a catalog entry; assess: check the learner's "
                                                       "understanding; visual: the tutor teaches with illustrations and "
                                                       "animations made for this learner; subplan: a group of steps of its "
                                                       "own")
    handle: str = Field(default="", description="learn: a handle from the catalog, exactly as shown, e.g. L1.S2.T3; visual: "
                                                "the handle of the place it builds on, if there is one; else empty")
    title: str = Field(default="", description="assess, visual and subplan only: a short title (a learn step takes its title "
                                               "from the catalog)")
    why: str = Field(default="", description="one sentence, to the learner, on what this step gives them toward the "
                                             "target; markdown with $…$ for maths")
    key: str = Field(default="", description="subplan only: a letter naming it, e.g. A")
    parent: str = Field(default="", description="the key of the subplan this step belongs to; empty when it is a step "
                                                "of the plan itself")
    concepts: str = Field(default="", description="the concept handles this step is about, e.g. C2, C5; an assess "
                                                  "step's are the ones it tests; empty when no concept fits")
    objectives: str = Field(default="", description="the objectives it serves, e.g. O1, O2; an assess step's are the "
                                                    "ones it checks")
    mode: str = Field(default="", description="assess only: notebook (one or more written, choice or code questions "
                                              "the learner works through on their own) or chat (a spoken back-and-forth "
                                              "quiz, for reasoning out loud)")
    questions: str = Field(default="", description="assess only: how many questions, 1 to 5")
    criterion: str = Field(default="", description="assess and visual only: what the answers must show for the learner to go on")
    instructions: str = Field(default="", description="visual only: for the tutor, what to teach, on which small concrete example, "
                                                      "what it should make visible, and the difficulty of this learner it is for")


#: How a plan is thought through; the same for a new plan and a revised one.
_PEDAGOGY = """
    Plan backwards from what the learner should be able to DO:
    - `objectives`: one to four, observable, each with the evidence that would
      show it. They can be about a concept, reasoning, applying, an algorithm's
      idea, an invariant, implementing, or carrying the idea to a new problem.
    - Then what evidence would show each objective: that is what the assess
      steps check.
    - Then what the learner is missing, from `concepts` and `relations`.
    - Only then the steps. A plan is for reaching the objectives, not for
      visiting material.

    The learner's standing is in `concepts`, after "learner:":
    - mastered: don't teach it again; build on it.
    - partly understood: a step that uses it or sharpens it, not a first
      introduction.
    - needs reinforcement: teach it, from another angle where there is one,
      and check it again.
    - seen but not assessed yet, no evidence yet, unknown: nobody knows. Don't
      assume either way; when the rest depends on it, check it early with a
      short assess step instead of teaching it at length.
    Having opened a lesson step is never evidence of understanding it.

    Assess steps:
    - Put one where the answer changes what should come next: before building
      on an idea, after a hard one, and at the end for the target. Not after
      every step, and not only at the end.
    - Each has a purpose of its own in `why`, names what it tests in `concepts`
      and `objectives`, and has a `criterion`.
    - A check of one idea is one or two questions; a final one, two to four.

    Visual steps:
    - In one, the tutor makes illustrations and animations for this learner
      and talks them through, asking as it goes. A learn step shows what the
      lesson has; a visual step is made for this learner and this target.
    - You decide, for each plan, whether one would help and where. Ask of each
      idea on the path: would this learner get it better from a picture made
      for exactly this, talked through with them, than from opening the entry,
      or after opening it? It often would when the target is the difference
      between things that each have their own entry, when an idea is in how
      something unfolds, when the learner asks to see it or found it hard, or
      when `catalog` doesn't teach it. Weigh what they asked for: it counts.
    - It can follow a learn step on the same idea, or stand in its place. Where
      the entry does the job by itself, leave it at that: a plan may well need
      none. Don't add one for variety.
    - It needs a `title`, a `why`, `instructions` and a `criterion`. It
      teaches; it is not an assess step, and doesn't replace one.

    Subplans:
    - Before writing `steps`, look at them as groups. When three or more build
      one ability that the rest stands on (a background the learner says or
      shows they lack, a tool used later), make that group a subplan: one step
      with `activity` subplan, a `key` such as A and a title naming the
      ability, then its steps, each with `parent` A, the last of them an
      assess step when the rest depends on it.
    - The main path then reads as the argument itself, and the learner goes
      into the background as a unit. More than seven steps on the main path
      means a group was missed.
    - A single missing idea is one step, not a subplan, and a short plan needs
      none.

    `relations` says how concepts depend on each other. It is knowledge to
    plan with, not a list to cover: a step needs no concept, and a concept
    needs no step."""


_CHOOSING = """
    Choosing learn steps:
    - You CHOOSE lesson content; you never write it. Every learn step is a handle from
      `catalog`, copied exactly. A handle that isn't there is dropped, and so
      is the step that used it.
    - Prefer the most specific entry that teaches the idea: a step over its
      whole scene, a proof step over its whole proof, when the step alone is
      enough. Use a scene or a proof when the learner should work through all
      of it.
    - Never pick both a scene or proof AND parts of it: that sends the learner
      through the same content twice. Choose the whole or the parts.
    - "taught at" in `concepts` names the entries that teach a concept.
    - A glossary term ([term]) is good for a definition the learner needs on
      the way, not for the target itself.
    - Steps can come from different lessons; follow the ideas, not the files.
      Stay in the learner's lesson when it teaches the idea as well."""


class LearningPlanSig(dspy.Signature):
    __doc__ = """Plan a path to a learning target through existing AlgeBench lessons, with
    checks of the learner's understanding on the way.

    Decide which of these the request is:

    1. NOT A REQUEST TO LEARN SOMETHING (a greeting, a command, an unrelated
       task): set `is_plan` false and leave the rest empty.
    2. TOO VAGUE TO PLAN, where the answer changes which lessons you'd pick
       ("explain it" with nothing to say what "it" is): set `is_plan` true and
       ask ONE short question. Never ask when `clarifications` already answers
       it, and never ask when a sensible reading is obvious.
    3. NOT COVERED: the catalog has nothing that genuinely builds toward the
       target. Set `is_plan` true, leave `steps` empty, and say so in `reason`,
       e.g. "AlgeBench doesn't cover the chemistry of ablation yet." Don't pad
       a plan with steps that are only loosely related. `catalog` is only the
       few lessons closest to the target, out of many: name what is missing,
       and never say what AlgeBench or the catalog covers instead.
    4. A PLAN: set `is_plan` true and give the steps in the order to take
       them, 3 to 10 in the plan itself. Start from what the target rests on
       and end at the target. If coverage is partial, plan what is covered,
       give an idea the path can't do without a visual step, and name what is
       still missing in `reason`. A plan of visual steps alone is NOT COVERED.
""" + _PEDAGOGY + "\n" + _CHOOSING + """
    - Skip what `known` says they have already covered, and don't send them
      to `where` (they're already there) unless it's the right first step.
    """

    target: str = dspy.InputField(desc="what the learner wants to understand, in their words")
    where: str = dspy.InputField(desc="where the learner is now; may be empty")
    known: str = dspy.InputField(desc="what the learner has already covered; may be empty")
    clarifications: str = dspy.InputField(
        desc="questions you already asked and the learner's answers; may be empty. Use them "
             "and don't ask again")
    catalog: str = dspy.InputField(
        desc="the few lessons closest to the target, which you may choose from: one line per entry, `handle [kind] title — "
             "description`, indented under its scene or proof")
    concepts: str = dspy.InputField(
        desc="concepts of the Knowledge Graph around the target, one per line: handle, name, the learner's standing on "
             "it, where it is taught, its definition; may be empty (no graph for this subject)")
    relations: str = dspy.InputField(
        desc="how those concepts relate, one relation per line, under two headings when a search found them: "
             "the relations it followed from the target, then the others between the same concepts; both are equally "
             "true; may be empty")
    omitted: str = dspy.InputField(
        desc="catalog entries left out because they didn't fit; may be empty")
    refused: str = dspy.InputField(
        desc="YOUR previous answer to this request was rejected, and why; empty on a first "
             "attempt. Fix what it names: use handles exactly as the catalog shows them")

    is_plan: bool = dspy.OutputField(desc="false if this is not a request to learn something")
    question: str = dspy.OutputField(desc="ONE short question when the target is too vague to plan; "
                                          "otherwise empty")
    reason: str = dspy.OutputField(desc="what the catalog doesn't cover, when it falls short; "
                                        "otherwise empty")
    title: str = dspy.OutputField(desc="a short title for the plan, e.g. Understand terminal "
                                       "velocity; written bare, no quotes")
    objectives: list[PlanObjective] = dspy.OutputField(desc="what the learner will be able to do, one to four; empty "
                                                            "when there is no plan")
    # Decided before the steps are written: asked for only in the steps, the model always answered with a flat list.
    visuals: str = dspy.OutputField(desc="your working, not shown: for the ideas a visual step could serve, in a few words "
                                         "each, whether the entries are enough for this learner or a visual step does more. "
                                         "Empty when there is no plan")
    groups: str = dspy.OutputField(desc="your working, not shown: the abilities the path is made of, in order, each with "
                                        "its number of steps and `main` or `subplan` and its key, e.g. `read a wait-for "
                                        "graph (4 steps, subplan A); deadlocks in row locking (3 steps, main)`. A group of "
                                        "three or more that prepares for the target is a subplan. Empty when there is no plan")
    steps: list[PlanPick] = dspy.OutputField(desc="the plan, in order, with the subplans `groups` names; empty when there "
                                                  "is none")


INPUT_FIELDS = tuple(LearningPlanSig.input_fields)


class _Change(BaseModel):
    op: str = Field(default="", description="insert: add a step; replace: put a new step in the place of `step`; "
                                            "remove: take `step` out; move: put `step` right after `after`")
    step: str = Field(default="", description="replace, remove and move: the plan step it changes, e.g. P7")
    after: str = Field(default="", description="insert and move: the plan step it goes after, e.g. P5; several inserts "
                                               "after the same step keep their order")


class RevisionOp(PlanPick, _Change):   # in this order, `op` is the first line the model writes
    """One change to the steps after the assessment. An insert or a replace also describes its new step, with a plan
    step's own fields; a remove or a move only needs `why`."""


class RevisePlanSig(dspy.Signature):
    __doc__ = """A learner has just done an assessment in their learning plan. Decide whether
    the rest of the plan should change, and propose the smallest change that
    helps.

    Read the answers in `assessment`: what did they get, and what exactly is
    missing? A slip is not a gap; a wrong idea behind several answers is. Then
    choose:

    1. NO CHANGE: the plan ahead already covers what is missing, or nothing is.
       Set `needed` false, leave `changes` empty, and say why in `rationale`.
       An unneeded change costs the learner's time and trust.
    2. PARTLY THERE: reinforce just what was missing: one or two steps that
       show the idea from another angle, then a short assess step on it.
    3. NOT THERE: find what it rests on that the learner hasn't shown they have
       (`relations`, `concepts`), and add it: a step or two, or a subplan when
       it takes several, then an assess step on the idea that failed. Pending
       steps that need it come after; move or replace them if they don't.

    Rules:
    - Only steps marked PENDING may be replaced, removed or moved, and only
      after the assessment; everything before it is the learner's history.
      Insert after the assessment or after a later step.
    - Revise the plan, don't rewrite it: keep every pending step that still
      serves the objectives. Usually one to five changes.
    - Something already done may be revisited by inserting it as a new step;
      say in its `why` what to look for this time.
    - Don't insert what a pending step already teaches.
    - `why` on each change is one sentence to the learner, about their
      learning: kind, specific, no blame, no mention of these rules.
""" + _PEDAGOGY + "\n" + _CHOOSING + "\n    "

    target: str = dspy.InputField(desc="what the learner wants to understand, in their words")
    plan: str = dspy.InputField(
        desc="the plan's steps, one per line: handle, [kind], state, title, why. PENDING marks the ones that may change")
    objectives: str = dspy.InputField(desc="the plan's objectives, with their handles and criteria; may be empty")
    assessment: str = dspy.InputField(desc="the assessment just done: its outcome, its criterion, and each question with "
                                           "the score and feedback it got")
    concepts: str = dspy.InputField(
        desc="concepts of the Knowledge Graph around this, one per line: handle, name, the learner's standing on it, "
             "where it is taught, its definition; may be empty")
    relations: str = dspy.InputField(
        desc="how those concepts relate, one relation per line, under two headings when a search found them: "
             "the relations it followed from the target, then the others between the same concepts; both are equally "
             "true; may be empty")
    catalog: str = dspy.InputField(
        desc="the lessons you may choose learn steps from: one line per entry, `handle [kind] title — description`, "
             "indented under its scene or proof")
    refused: str = dspy.InputField(
        desc="YOUR previous answer was rejected, and why; empty on a first attempt. Fix what it names")

    needed: bool = dspy.OutputField(desc="whether the plan should change")
    rationale: str = dspy.OutputField(desc="two or three sentences to the learner: what their answers showed, and what "
                                           "the change does about it (or why none is needed)")
    changes: list[RevisionOp] = dspy.OutputField(desc="the changes, in order; empty when none is needed")


REVISE_INPUT_FIELDS = tuple(RevisePlanSig.input_fields)
