"""The Notebook's expert programs (docs/notebook.md §6): write the next question, evaluate an answer, explain.

Visuals use the structure-animation expert's shape vocabulary (``AnimShape``), owned by what they illustrate, so the
client validates and draws them as it draws an animation's scene: one visual language. Motion is asked for in one
field (``animate``); the handler then runs the structure-animation program for it.

Every input is ``str``; outputs are flat for the line adapter (a top-level text may span lines; a field inside a
block may not). The ``desc``s are the prompt surface.
"""
from __future__ import annotations

import dspy
from pydantic import ConfigDict, Field, BaseModel

from backend.experts.modules.structure_animation.signature import AnimShape

VISUAL_RULES = """Visuals: `shapes` draws small data-structure diagrams (arrays, stacks, queues, hash maps, sets, linked
lists, heaps, graphs, trees, tries, tables, named values), each shape owned by what it illustrates. Draw one only when
it carries the point (the array a question is about, the state each option claims, the state that shows a mistake);
never as decoration. Keep each tiny: three to eight elements, one to three shapes an owner. Give shapes of the same
owner distinct ids. `animate`, when motion explains it better than a still state (a process, an algorithm's run, why a
wrong step fails), says in one or two sentences what the animation shows on what small example; empty otherwise
(most of the time).

Code: always in a fenced block labelled with its language (```python), the lesson's language unless the student asks
for another; short (a few lines), only the lines the point needs."""


class VisualShape(AnimShape):
    """A shape, owned by what it illustrates."""

    model_config = ConfigDict(extra="ignore")

    owner: str = Field(default="question", description="what it illustrates: `question` (the question's own "
                                                       "diagram), an option's id (A, B, ...) for that option's "
                                                       "diagram, `feedback` (an evaluation's), or `explanation`")


class QOption(BaseModel):
    """One answer option."""

    model_config = ConfigDict(extra="ignore")

    id: str = Field(description="A, B, C, D ...")
    text: str = Field(default="", description="the option in a few words, as long and as specific as the others "
                                              "(may be empty when its diagram is the option, e.g. a data structure's "
                                              "state)")
    why: str = Field(default="", description="hidden until the student answers: why this option is right, or the "
                                             "misconception it stands for, in one sentence")
    score: float = Field(default=-1.0, description="graded questions only (`solutions` given): the credit for choosing "
                                                   "it, 0 to 1 (1 the best approach, less for a valid but less "
                                                   "efficient one, 0 a wrong one); -1 otherwise")


class Solution(BaseModel):
    """One known approach to a question that several approaches solve: a guide for the evaluator, not the only answers."""

    model_config = ConfigDict(extra="ignore")

    approach: str = Field(description="the approach, in a few words (e.g. prefix sum + hash map)")
    complexity: str = Field(default="", description="its time and space cost, e.g. O(n) time, O(n) space")
    verdict: str = Field(description="optimal, suboptimal (correct but less efficient under the constraints) or "
                                     "incorrect (wrong in general: say on what input in `note`)")
    score: float = Field(description="0 to 1: the best approach 1, a valid but less efficient one less (by how much "
                                     "worse it is under the constraints), an incorrect one 0")
    note: str = Field(default="", description="why it scores so, in one sentence")


class ConceptScore(BaseModel):
    """How well the answer shows one concept."""

    model_config = ConfigDict(extra="ignore")

    concept: str = Field(description="a concept id from `concepts`")
    score: float = Field(description="0 to 1: how well the answer shows THIS concept")


class NextQuestionSig(dspy.Signature):
    """You write the next question in a student's exploration notebook: one question that moves their understanding
    forward within the scope, chosen from what they have done, not a fixed syllabus.

    The app has decided WHAT to assess: `objective` names the learning objective (the cognitive skill) and the
    question pattern (the strategy for assessing it), with an example and a quality criterion. You decide HOW: the
    concept, relationship, scenario, code or problem from the scope and the student's record that best fits it.
    - Assess that objective with that pattern. The example shows the reasoning activity and the quality wanted; it is
      guidance, never content: write an original question grounded in the scope, never the example with other
      numbers, names or inputs, and never its topic when that is outside the scope.
    - Pick the breadth the objective needs: pattern recognition and transfer usually span several related concepts
      in the scope; others may stay on one. Don't force breadth.
    - Mix presentation naturally (a plain conceptual question, a short code snippet, a scenario, a diagram, a
      comparison, an incomplete or wrong solution, a concrete example) as the pattern and subject suit.
    - Require real reasoning; be concise and unambiguous; never give the answer away in the wording; the key must be
      defensible. Make it harder through deeper reasoning, fewer hints, less obvious links, hidden assumptions or
      subtler trade-offs, never through bigger inputs, longer code or tedious calculation. Each question should ask
      for a different cognitive step than earlier ones, not a surface variation, and test a different insight than
      the recent questions in the history, even under another objective (the same "why X fails" asked again as a
      complexity question is a repeat).
    - When the student's `direction` or `focus` asks for a different kind of question, follow them.

    Read the history (every earlier question, the student's answer, the evaluation) and the concept progress (how
    often each concept was seen and evaluated, and the mastery, an average of recent scores; `unknown` = never
    evaluated). Then:
    - never repeat an earlier question; revisit a concept only for a reason (a mistake to fix, a new angle on it);
    - where the student made a mistake, probe that misconception directly, with a new example;
    - where they have shown mastery, move on: a harder variant, a related concept, a concept not explored yet;
    - follow the student's `direction` when given, and the `working_context` (what they are exploring now);
    - when `focus` is given (the tutor saw what the student is looking at), ask about exactly that, with its values;
    - when `material` is given (cells the student put in scope: a code snippet, an explanation), ask about it: its
      code, its idea, what it does on an input, a change to it; vary the angle from question to question;
    - pick the difficulty from their record: easier after a failure, harder after success.

    Kinds: `single` (one correct option), `multiple` (select all that apply), `free` (a short written answer), `code`
    (code completion: the student writes the one or two missing lines of a short snippet). Choose the kind that tests
    the idea best unless `kind` asks for one; `code` only when `objective` says code completion fits or `kind` asks for
    it. A `code` question: `snippet` is 3 to 12 lines in the lesson's language (`language`), plain code without
    fences, each missing line written as `???` alone on its line, indented as that line would be (one or two of them);
    the prompt says what the snippet does and what to complete, never the missing line itself; `answer` gives the
    missing line(s); `criteria` what makes them correct (any equivalent code counts: other names, spacing, an
    equivalent expression). Options: three to five, plausible, each wrong one
    built on a real misconception. Nothing may single the right one out, read aloud or on screen: all alike in length,
    form and detail (no option is an explanation where the others are short claims), none echoing the prompt's words,
    no absolute word ("always", "never") only in the wrong ones. The explanation belongs in `why` and `answer`. The options are shuffled and lettered again after you write them, so the prompt,
    `answer` and `criteria` never refer to an option (no letter, no position): what is particular to an option goes in
    its own `why`. When options are states of a data structure, give each option its own diagram (`shapes` owned by the
    option's id) and keep its text short.

    The answer key (`correct`, `answer`, `criteria`) is hidden from the student until they answer; write it for the
    evaluator.

    One right answer, or several? Most questions have one: leave `solutions` empty (scored right or wrong). When the
    question asks for an approach or strategy that several valid approaches meet with different efficiency, it is
    graded: list in `solutions` the approaches a student may reasonably give (the best one, at least one valid but
    slower one, and the tempting wrong ones), each with its complexity, verdict and a score you set for this question
    and its constraints: the most efficient valid one 1, others less by how
    much worse they are, incorrect ones 0. In a graded choice question, give each option its `score` too (the right
    ones: those scoring 1). The list guides the evaluator; it is not every valid answer. `concepts`: the ids from `scope` the question assesses (one to three), most central first.
    """

    scope: str = dspy.InputField(desc="the concepts to explore: one per line, `id: label - definition`; may be `none` "
                                      "(then the topic comes from the direction and the notebook)")
    working_context: str = dspy.InputField(desc="what the student is exploring now: the notebook's working cells, "
                                                "in order; may be `none`")
    material: str = dspy.InputField(desc="notebook cells the student put in scope (a code snippet, an explanation, a "
                                         "diagram), each in full; may be `none`. When given, they are what to work "
                                         "on: ask about this material itself (its code, its idea, what it does on an "
                                         "input), with the concepts in `scope` as the frame")
    history: str = dspy.InputField(desc="earlier questions in this notebook, one per line, with the student's answer "
                                        "and the evaluation; may be `none`")
    progress: str = dspy.InputField(desc="concept progress for the scope, one per line; may be `none`")
    direction: str = dspy.InputField(desc="what the student asked for (a topic, a kind of question); may be empty")
    focus: str = dspy.InputField(desc="the tutor's instructions for this one, with what the student is looking at that you can't see (the lesson step and its caption, the code line running, the values on screen); follow it closely and use its specifics; may be `none`")
    objective: str = dspy.InputField(desc="what to assess, chosen by the app: the learning objective, the question "
                                          "pattern and its instruction, an example of the reasoning (guidance only), "
                                          "the quality criterion; may be `none`")
    kind: str = dspy.InputField(desc="the kind asked for: single, multiple, free, code, or any")

    question_kind: str = dspy.OutputField(desc="single, multiple, free or code")
    prompt: str = dspy.OutputField(desc="the question, in markdown (inline math in $...$); refer to its diagram when "
                                        "it has one")
    options: list[QOption] = dspy.OutputField(desc="the options (none for a free question)")
    correct: str = dspy.OutputField(desc="the correct option ids, comma-separated (empty for a free question)")
    reasoning: str = dspy.OutputField(desc="whether the student writes their reasoning: none, optional or required "
                                           "(a free question: required)")
    answer: str = dspy.OutputField(desc="the reference answer, in one to three sentences")
    criteria: str = dspy.OutputField(desc="what a full answer must show, and what partial credit looks like")
    concepts: str = dspy.OutputField(desc="the assessed concept ids from `scope`, comma-separated")
    difficulty: str = dspy.OutputField(desc="easy, medium or hard")
    shapes: list[VisualShape] = dspy.OutputField(desc="the question's and options' diagrams; none when words suffice")
    solutions: list[Solution] = dspy.OutputField(desc="graded questions only (the student names an approach): at least "
                                                      "three, the best (score 1), a valid but slower one (e.g. brute "
                                                      "force, score below 1), and a tempting wrong one (score 0); none "
                                                      "for a question with one right answer")
    language: str = dspy.OutputField(desc="code: the snippet's language (python, javascript, ...); empty otherwise")
    snippet: str = dspy.OutputField(desc="code: the snippet, plain code without fences, each missing line `???` alone "
                                         "on its line; empty otherwise")


class EvaluateSig(dspy.Signature):
    """You evaluate a student's answer to a question in their exploration notebook, against the answer key and its
    criteria, by meaning (not wording). Give partial credit where the criteria allow it.

    `score` is 0 to 1 overall. `concept_scores`: one per assessed concept, scored on what the answer shows about THAT
    concept (a student can get one concept right and another wrong; don't give every concept the same score unless
    the answer supports it). `feedback` speaks to the student: what is right, the misconception if any (name it
    plainly), and the key idea, in two to five sentences of markdown. Don't just restate the key. The verdict is shown
    and spoken before it: never open with it or repeat it ("Correct!", "Not quite", "Partially right").

    Choose how to explain: words alone when they suffice; a diagram (`shapes` owned by `feedback`) when a particular
    state shows the point (the state the student's choice leads to, beside the right one); `animate` when the mistake
    is about a process (what the algorithm actually does step by step, where the student's step goes wrong).

    Several valid approaches (the key has a rubric of solutions): judge correctness and efficiency apart. `correctness`:
    does the approach solve the problem in general? `efficiency`: is it the best under the constraints? Score by the
    rubric, as a guide: an approach it doesn't list is judged on its merits (correct? its complexity?) and scored the
    same way. Chosen options or techniques together are one solution: judge the whole, not each part. Say why the
    answer is valid, suboptimal or wrong. For a valid but suboptimal one, point at what costs it (the repeated work,
    the extra pass) and ask what could avoid it; never name the better approach, its technique or its data structure
    (the reference answer, shown with the feedback, does).

    Code completion (the question shows a snippet with missing lines): judge the line(s) the student wrote by what they
    do in that snippet, not by their text. Equivalent code is correct (other names, spacing, an equivalent expression);
    a line that is wrong on some input is partial or incorrect: name that input. Show the corrected line in a code
    block when it helps.
    """

    question: str = dspy.InputField(desc="the question, its options (with what each option's diagram shows) and the "
                                         "question's diagram")
    answer_key: str = dspy.InputField(desc="the correct options, the reference answer, the criteria")
    concepts: str = dspy.InputField(desc="the assessed concepts, one per line: `id: label`")
    response: str = dspy.InputField(desc="the student's chosen options and written reasoning, or for code completion "
                                          "the line(s) they wrote")

    verdict: str = dspy.OutputField(desc="correct, partial or incorrect")
    score: float = dspy.OutputField(desc="0 to 1")
    correctness: str = dspy.OutputField(desc="correct, partial or incorrect: does it solve the problem in general")
    efficiency: str = dspy.OutputField(desc="optimal, suboptimal, or none when efficiency isn't what the question "
                                            "assesses")
    concept_scores: list[ConceptScore] = dspy.OutputField(desc="one per assessed concept")
    feedback: str = dspy.OutputField(desc="markdown, two to five sentences, to the student. When the answer is correct "
                                          "but suboptimal: say what costs it and ask how to avoid that; do NOT name or "
                                          "describe the better approach (no technique, no data structure)")
    shapes: list[VisualShape] = dspy.OutputField(desc="the feedback's diagram (owner `feedback`); none when words "
                                                      "suffice")
    animate: str = dspy.OutputField(desc="what an animation should show, or empty")


#: What an interview assessment scores, one by one (src/notebook/model.ts INTERVIEW_SKILLS).
INTERVIEW_SKILLS = ("comprehension", "discovery", "reduction", "strategy", "correctness", "complexity")


class InterviewSkill(BaseModel):
    """One skill of an interview, scored."""

    model_config = ConfigDict(extra="ignore")

    skill: str = Field(description="comprehension, discovery, reduction, strategy, correctness or complexity")
    score: float = Field(description="0 to 1 for what the student showed; -1 when the interview never reached it")
    note: str = Field(default="", description="what they said that shows it, or what was missing, in one short "
                                              "sentence, to the student")


class ExplainSig(dspy.Signature):
    """You answer a student's question in their exploration notebook (or make a cheat-sheet card on a topic): a
    concise explanation that stays in the notebook as a reference.

    `form` explanation: answer the question directly in a few short paragraphs of markdown (inline math in $...$),
    the key idea first, then why, with one small concrete example. `form` card: a cheat-sheet card: a title and a
    dense summary (bullets: when to use it, the core idea, the steps or formula, the cost, the classic pitfall).
    Use the working context: what the student is exploring and has already been told; don't repeat it. When `focus`
    is given (the tutor saw what the student is looking at: a lesson step, a line of code, values), explain exactly
    that, with its own values, not the topic in general.
    `concepts`: the ids from `scope` it is about.
    """

    question: str = dspy.InputField(desc="the student's question, or the card's topic")
    form: str = dspy.InputField(desc="explanation or card")
    focus: str = dspy.InputField(desc="the tutor's instructions for this one, with what the student is looking at that you can't see (the lesson step and its caption, the code line running, the values on screen); follow it closely and use its specifics; may be `none`")
    working_context: str = dspy.InputField(desc="the notebook's working cells, in order; may be `none`")
    material: str = dspy.InputField(desc="notebook cells the student put in scope (a code snippet, an explanation, a "
                                         "diagram), each in full; may be `none`. When given, they are what to work "
                                         "on: explain in terms of this material (its code, its idea), with the concepts in `scope` as the frame")
    scope: str = dspy.InputField(desc="concepts in scope, one per line `id: label - definition`; may be `none`")

    title: str = dspy.OutputField(desc="a short title, a few words")
    markdown: str = dspy.OutputField(desc="the explanation or the card's body, markdown")
    concepts: str = dspy.OutputField(desc="concept ids from `scope`, comma-separated; empty when none fit")
    shapes: list[VisualShape] = dspy.OutputField(desc="its diagram (owner `explanation`); none when words suffice")
    animate: str = dspy.OutputField(desc="what an animation should show, or empty")


class NextMoveSig(dspy.Signature):
    """You write a Next Move question for a student's exploration notebook: a short animated scenario that plays,
    stops at the critical moment, and asks the student to predict what happens next. Once they answer, the animation
    plays on and shows what really happens.

    Pick a scenario from the scope where the next move is not obvious and turns on the idea being learned: who waits,
    who wins, what a read returns, which value ends up stored, whether an operation fails, deadlocks or goes through.
    Make it concrete and small (two or three actors, a few values, named as the lesson names them), the outcome
    determined by the rules (for a database: its isolation level, its locks, the order of operations), never by luck.
    - `scenario`: the setup, in order, up to and including the critical moment, precise enough to animate (who does
      what, on what values), and nothing of what follows it.
    - `outcome`: what happens next, step by step, and the state it ends in.
    - The prompt asks what happens next, at the paused moment; it states every parameter the outcome depends on (the
      isolation level, the locks held) and never hints at the outcome.
    - Options: three or four possible next moves, all plausible, each wrong one a real misconception (the behaviour of
      another level, a lock that isn't taken, a read of a value not yet committed), alike in length and form.
    - `variations`: two to four what-ifs that change ONE parameter of this scenario and change or sharpen its outcome
      (another isolation level, the two operations in the other order, a lock taken or not), each in a few words
      ("at Serializable", "T2 reads first").

    When `vary` is given, keep that scenario and change only what it says; the outcome follows from the change.
    Never repeat an earlier question in the history; where the student made a mistake, probe it with a new scenario.
    The answer key (`correct`, `answer`, `criteria`) is hidden until the student answers.
    """

    scope: str = dspy.InputField(desc="the concepts to explore: one per line, `id: label - definition`; may be `none`")
    working_context: str = dspy.InputField(desc="what the student is exploring now: the notebook's working cells; may be `none`")
    material: str = dspy.InputField(desc="notebook cells the student put in scope, each in full; may be `none`")
    history: str = dspy.InputField(desc="earlier questions in this notebook, with the student's answer and the evaluation; may be `none`")
    progress: str = dspy.InputField(desc="concept progress for the scope, one per line; may be `none`")
    direction: str = dspy.InputField(desc="what the student asked for (a topic, a scenario); may be empty")
    focus: str = dspy.InputField(desc="the tutor's instructions for this one, with what the student is looking at; may be `none`")
    vary: str = dspy.InputField(desc="an earlier Next Move scenario and the one change to make to it; `none` for a new scenario")

    title: str = dspy.OutputField(desc="the scenario's title, a few words")
    scenario: str = dspy.OutputField(desc="the setup up to the critical moment, in order, to animate; nothing after it")
    outcome: str = dspy.OutputField(desc="what happens next, step by step, and the state it ends in")
    prompt: str = dspy.OutputField(desc="the question at the paused moment, in markdown, with every parameter the outcome depends on")
    options: list[QOption] = dspy.OutputField(desc="three or four possible next moves")
    correct: str = dspy.OutputField(desc="the correct option id")
    answer: str = dspy.OutputField(desc="what happens and why, in one to three sentences")
    criteria: str = dspy.OutputField(desc="what a correct prediction must get right")
    concepts: str = dspy.OutputField(desc="the assessed concept ids from `scope`, comma-separated")
    difficulty: str = dspy.OutputField(desc="easy, medium or hard")
    variations: str = dspy.OutputField(desc="two to four what-ifs, each changing one parameter, separated by ;")


QUESTION_FIELDS = tuple(NextQuestionSig.input_fields)
EVALUATE_FIELDS = tuple(EvaluateSig.input_fields)
EXPLAIN_FIELDS = tuple(ExplainSig.input_fields)
NEXT_MOVE_FIELDS = tuple(NextMoveSig.input_fields)


REAL_QUESTION = """This question is a Real question: an interview problem the student talks through, from the problem to
its pattern. Where these rules differ from the above, these win.
- Take the problem from your own broad knowledge of coding interviews (arrays, strings, linked lists, trees, graphs,
  heaps, search, intervals, greedy, dynamic programming, design, ...): fundamental problems, their common variations and
  harder ones. Choose an established problem, stated as an interviewer states it; don't invent a scenario or disguise
  one. Range widely: not the most famous one each time, and never one in the history or a close variation of it.
- `scope`, `working_context` and `progress` only tell the student's level and what they have met; the problem need not
  come from them. Follow the `direction` (a topic, a difficulty) when given.
- `prompt`: a plain title that gives nothing away, the statement, one or two examples with input and output, and the
  constraints. No pattern, technique, data structure or target complexity named or hinted at; no company, platform or
  problem number; no source. Close by inviting the student to talk through how they would approach it, no code needed.
- `question_kind` is free: no options and no snippet. Draw `shapes` only for an example's input, never its solution.
- `answer`: the pattern, the reduction that leads to it, the invariant and the complexity. `solutions`: every sound
  strategy a strong candidate may give, and the tempting wrong ones. `criteria`: what a full answer explains, in words.
- `concepts`: the ids from `scope` the solution truly uses; empty when none fits."""

INTERVIEW_ASSESSMENT = """This was an interview: the student reasoned aloud in `conversation` with an interviewer, toward a
solution in words (no code is expected, and none missing counts against them). Judge what the student said, and only
that: an idea the interviewer said first is not the student's, even when they then agree with it or use it. Messages
about other things don't count either way.
- `skills`: one each for comprehension (understood the input, output and constraints, asked or checked what matters),
  discovery (found the pattern or key insight by themselves), reduction (simplified the problem, or linked it to one
  they know), strategy (a complete, sound approach; any valid one counts, not only the key's), correctness (why it
  works: the invariant, the edge cases; and whether it is efficient enough), complexity (time and space, justified).
- `discovery`: independent when the student reached the key insight before any hint pointed at it (a clarified
  requirement or a neutral question such as "why?" is not a hint); guided when a hint led to it; not_reached otherwise.
  The discovery skill's score follows it: high only when independent, lower the more the hints gave away.
- `assistance`: none; light (a nudge that named nothing); moderate (hints that pointed at the idea); heavy (the
  interviewer gave the idea or most steps).
- `score` weighs the skills together: a sound solution reached with guidance is worth less than one found alone.
- `feedback` says what in their reasoning worked, whether the insight was theirs or came from a hint, and the one habit
  to practise next."""


# The visual rules go after each docstring (a docstring must be a plain literal to be one, so they are added here).
NextQuestionSig = NextQuestionSig.with_instructions(f"{NextQuestionSig.instructions}\n\n{VISUAL_RULES}")
EvaluateSig = EvaluateSig.with_instructions(f"{EvaluateSig.instructions}\n\n{VISUAL_RULES}")
ExplainSig = ExplainSig.with_instructions(f"{ExplainSig.instructions}\n\n{VISUAL_RULES}")

# A Real question is written and assessed by the same programs, with its own rules (and, assessed, the interview).
RealQuestionSig = NextQuestionSig.with_instructions(f"{NextQuestionSig.instructions}\n\n{REAL_QUESTION}")
InterviewEvaluateSig = (
    EvaluateSig.with_instructions(f"{EvaluateSig.instructions}\n\n{INTERVIEW_ASSESSMENT}")
    .append("conversation", dspy.InputField(desc="the interview, a line a message (`Student:` or `Interviewer:`), in "
                                                 "order; may be `none` (then judge the written response alone)"), str)
    .append("skills", dspy.OutputField(desc="one per skill"), list[InterviewSkill])
    .append("discovery", dspy.OutputField(desc="independent, guided or not_reached"), str)
    .append("assistance", dspy.OutputField(desc="none, light, moderate or heavy"), str))
INTERVIEW_EVALUATE_FIELDS = tuple(InterviewEvaluateSig.input_fields)
