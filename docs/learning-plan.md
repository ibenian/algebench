# Learning plans

A learning plan is a path to something the learner wants to be able to do. It is built from what the lessons already
have (steps, proofs, terms), with checks of understanding on the way, and it can change after one of those checks, if
the learner agrees. The first design is in [proposals/learning-plan-proposal.md](proposals/learning-plan-proposal.md);
this page describes how it works now.

## Two things kept apart

| | What it says | Where it is |
|---|---|---|
| Walking | which steps were opened, done or skipped | `step.state`, `progress()` in `src/plan-core.ts` |
| Mastery | what the learner has shown | assessment `attempts` in the plan (`src/plan-assess.ts`), and the Concept Progress Index (`src/notebook/progress.ts`) |

Doing every step completes the walk and nothing else. An objective counts as shown only when the latest assessment
that serves it was passed.

## How a plan is made

```
browser                                             server
  target + place  ── POST learning_context ──▶  1. a model writes graph lookups (data, not a query language)
                                                2. code runs them: bounded search and traversal
  concept ids     ◀── criteria + concept ids ──
  3. progress of exactly those ids (IndexedDB)
  criteria + standings ── POST learning_plan ─▶ 4. code runs the same lookups again, joins the standings
                                                5. the planner answers with handles; code turns them into steps
  preview         ◀── objectives + steps ──────
```

It is a fixed sequence, never an agent loop. There are two requests because the learner's progress lives in their
browser, and the server keeps nothing between them. If the first one fails, the plan is made from the target's words,
with the learner's standing unknown.

| Part | File |
|---|---|
| Graph search, neighbours, traversal, subgraphs | `backend/knowledge_graph.py` |
| Lookups, retrieval, joining progress (for any expert) | `backend/experts/learning_context.py`, `modules/graph_lookup/`, `handlers/learning_context/` |
| Reading progress for an expert (browser side) | `src/learning-context.ts` |
| Generate Plan, Revise Plan | `backend/experts/handlers/learning_plan/`, `modules/learning_plan/` |
| Request, reply, model | `src/plan-request.ts`, `src/plan-core.ts`, `src/plan-assess.ts` |
| Panel | `src/plan-ui.ts`, `src/plan-assess-ui.ts`, `src/plan-dom.ts` |

Limits: a traversal is at most 4 hops and 120 concepts; a prompt gets at most 30 concepts and 60 relations; a plan has at
most 12 steps on its main path and 30 in all.

Concepts the caller demands (`seeds` in the request, `required_ids` in the result) are always kept, even when they alone
are more than the limit. They are not the concepts the search started from (`seed_ids`). The result also says which
relations the search followed to reach a new concept (`traversed_relation_keys`) and how many hops away each concept was
(`depth`); the prompt lists the followed relations first, then the others between the same concepts.

### The learner's standing

Taken from the bands of `src/graph-explorer/mastery.ts`, so there is one set of thresholds: *mastered*, *partly
understood*, *needs reinforcement*, *seen but not assessed yet*, *no evidence yet*. Having opened a concept is never
evidence of knowing it.

### What the model may decide

It picks objectives, steps, visual-learning activities, sub-plans and assessments. It names things by handles (`L1.S2.T3`, `C4`, `O1`, `P5`), and
code maps them to real ids; anything that isn't one is dropped. It never writes lesson content, links or ids.

## The plan's parts

A step (`schemaVersion` 2) is what the learner does, or a plan of its own: exactly one of `activity` and `subplan`.

```jsonc
{"id": "…", "title": "…", "state": "todo",
 "activity": {"type": "explain", "ref": {"lesson": "…", "sc": "…", "st": "…"}, "view": {}}}
{"id": "…", "title": "…", "state": "todo",
 "activity": {"type": "assessment", "mode": "notebook", "questions": 3, "criterion": "…", "attempts": []}}
{"id": "…", "title": "…", "state": "todo",
 "activity": {"type": "generative-visual-learning", "instructions": "…", "criterion": "…", "objectives": ["…"], "concepts": ["…"],
              "visuals": ["illustration-…", "animation-…"], "startedAt": 0, "outcome": {"at": 0, "result": "met", "summary": "…"}}}
{"id": "…", "title": "…", "state": "todo", "subplan": {"nested": {}}}      // or {"planId": "…"}
```

- `activity.type` says which fields the activity has. `explain` opens a place in a lesson; whether that is a step, a
  proof or a term is read from its `ref`. `assessment` has no place in a lesson.
- Sub-plans nest to any depth up to the plan's limits.
- Plans and export files of version 1, whose steps had a `kind`, are changed to this shape as they are read
  (`migratePlan` in `src/plan-core.ts`) and saved in it the next time they change. An older build can't read them after
  that.

- `plan.objectives`: what the learner will be able to do, and how it would show.
- `step.concepts`, `step.objectives`: what the step is about. Both may be missing. A visual-learning activity keeps its
  own inside `activity`; `stepConcepts()` and `stepObjectives()` read either.
- Sub-plans from the planner are the same nested plans a learner makes with *+ Sub-plan…*.
- A step in another lesson than the plan's carries `activity.lessonTitle`, shown as a chip. Clicking its row only selects it; its
  ↗ arrow opens the lesson. Forward names the other lesson it is about to open, and the AI guide is told of the change.
- A step that can't be opened (its lesson or the step itself is gone) can be skipped. It shows as skipped, and as done
  once the learner comes back and it opens.
- An assessment activity has a mode (`notebook` or `chat`), the number of questions, a criterion, `attempts`, and `run`
  while it is under way.
- `plan.revisions`: proposals, and what the learner decided.

## Check questions

An explanation step, or a visual-learning activity, is finished by a check question: one very short single-choice question, only on that step's idea,
written into the notebook (`nextQuestion` with `check`, which replaces the objective's pattern with a brief for it).

- **When.** For a visual activity, once the tutor has shown and talked it through after Start (or Continue), when it has
  none yet; one already gone through without it (before a reload, or left and come back to) gets it on being the
  current step, once nothing is said or shown. With the AI guide on, once its explanation of the step is over (nothing said or shown for a moment), the
  question goes to the notebook. With the guide off, or at any time, the step's mark in the step list opens it; a step
  that has none yet gets one then. A mark that does this shows a pointer and a ring on hover. The current step's card
  shows it as a question row, as an assessment's questions show (a pill, and Go to / See the question); with none yet,
  or its link broken before it was answered, a row of the same kind offers to ask it (Ask it).
- **Kept with the step.** `activity.check` holds the question's cell and its notebook, saved with the plan: after a
  reload the link still finds it, opening that notebook when another one is active.
- **Continue.** While a step is introduced (the guide's explanation of it, or a visual activity's first talk-through),
  its card has Continue: it stops that (the reply awaited, the voice, the walk-through) and the check question comes
  at once. Once the introduction is over, Continue goes away and the check question comes by itself. A visual
  activity keeps only its Start, before it is started.
- **Answered wrong:** the step's row turns red (`✗ Check question: not right yet`, `activity.check.missedAt`); it can be
  answered again. A question waiting for its first answer shows in the accent colour, one answered right in green.
- **Answered right** (a score of 0.7 or more, as an assessment counts it): the step is done
  (`activity.check.passedAt`), and when it is the current step the plan goes on to the next one, as Forward would,
  once the evaluation has been read aloud (nothing said or shown for a moment).
- **Forward** still moves on, but an explanation whose check question is waiting stays visited (half mark) until
  it is answered right. One never asked is done by Forward, as before.
- Restart clears the check questions with the rest of the walk.

## Visual-learning activities

`generative-visual-learning` is for the gap between what the lessons show and what this learner needs. The learner starts
it from its card; the tutor then teaches in the chat with illustrations and animations it makes, asking as it goes
(`src/plan-visual-ui.ts`).

- **By hand.** *+ Visual…* asks what the learner wants to see and adds it as the step after the current one, and
  starts it at once. With the AI guide on, one the learner
  comes to starts by itself too; Start is for the guide off.
- **Tools.** `visuals` makes, shows again or compares visuals, on the Illustration and Animation tabs. It works in any
  conversation. With the presenter on, the tutor may also draw over them. After the visuals are up, the tutor gets a turn
  of its own with them in its context; at most three in a row before the learner speaks.
- **Its visuals.** Everything generated while it is the current, started step is linked to it: the id goes into
  `visuals`, the content into this browser's `algebench-visuals` store (`src/visual-store.ts`). Nothing is pinned or added
  to the notebook. They are deleted with the step or the plan.
- **Finishing.** Its check question answered right finishes it (see Check questions), and the plan goes on. Forward
  is the learner's: a started one is marked done (visited while its check question waits), one never started is skipped. What came of it is
  the tutor's reading, through `finish_activity`: `met`, `partial` or `not_met`, with a summary. It is no assessment, so
  it counts toward no mastery and asks for no revision.

## Activity Chat

While a plan is walked the chat carries three contexts in `runtime.activityChat` (`src/activity-chat.ts`,
`backend/activity_chat.py`): the plan, what was done so far, and the current step. They are read from the plan at each
request, so they follow every move. It is a layer over the chat, with its own pill, and not one of the chat's modes:
Teach, Mentor and Quiz go on and off beside it. The mode the chat had when the plan was entered comes back when it is left.
Its × turns it off until the plan itself asks the chat something: the guide introducing a step, a visual activity or a
chat assessment that starts. What the learner types never turns it back on.

## Assessments

`notebook` asks with `nextQuestion()` over the step's own concepts and grades as the notebook always does. `chat`
hands the questions to the tutor's Quiz Mode, once the tutor has finished what it is saying (the guide's introduction
of the step, read aloud): the card says so meanwhile, and the quiz is not asked over it. With the AI guide on, an assessment
is not introduced: coming to it starts its questions (a first time; one already done waits for Try again).
A page reload empties the chat: a chat quiz under way then says so on its card (Ask again), and with the guide on it
is asked again on coming back to it. Asked again, it tells the tutor which answers were already judged. A verdict counts only on a turn the
learner sent (their answer): one given on a turn the app sent judges an old answer again and is ignored, and the same
answer judged twice counts once. Both already update the Concept Progress Index; each judged answer is
also announced as `algebench:judged` (`JUDGED_EVENT`), which the plan listens for. A notebook question counts by its
first answer.

The outcome is the mean score: passed from 70%, partly there from 40%. It is not passed while any tested concept is
below 40%.
Passed, the step is done, and when it is the current step the plan goes on to the next one once the tutor has
finished speaking (as a check question answered right). Not passed, it stays visited and can be tried again.

**Its questions on the card.** A notebook assessment lists its questions on the step's card, one row each
(`plan-questions.ts`, shared with check questions): a pill saying how it stands (`✓ Question 2 · 80%`, with ✓, ◐ or ✗ and coloured by
passed / partly / not yet, or the one waiting for an answer) and a link that opens it in its notebook (that notebook
opened first when another is active). Under way, the run's answered questions and the one waiting; after, the last
attempt's. A question no longer in any notebook shows **Link broken** in place of its link.

## Changing the plan after an assessment

Passed: nothing is asked, the plan goes on. Otherwise the planner is asked (`operation: "revise"`) and answers with
either "no change needed" and why, or a few changes: insert, replace, remove, move, at most 8. They are shown as a
proposal. **Nothing changes until the learner applies it.**

Only steps after the assessment that haven't been started can be changed. This is checked on the server
(`handlers/learning_plan/revision.py`), and again in the browser when the proposal is accepted (`acceptRevision`), since
the plan may have moved on meanwhile. A proposal that no longer fits is refused whole. Done steps, attempts and step ids
stay as they are.

## The plan's window

The status bar's **Learning Plan** button (left of the Knowledge Graph's, and styled like it) opens and closes the
plan. Its header has the Knowledge Graph's window buttons, in the same order and with the same icons, the current one
pressed: **dock** (the bottom of the side panel, kept as a choice), **compact popup** (a floating panel, moved and sized
by hand), **fullscreen** (the popup filling the window over a scrim; not kept: the plan opens compact again) and
**close** (the plans stay saved). Docked, it also folds down to its header.

## Export, import, restart

An export holds objectives, attempts and decided revisions. It leaves out the walk, an assessment under way and an
undecided proposal, and a visual-learning activity's `visuals`, since their content is in this browser; its `outcome` goes
along. Restart clears states, attempts, and an activity's `startedAt` and `outcome`, and keeps its `visuals`; the Concept Progress Index is never touched by it.
