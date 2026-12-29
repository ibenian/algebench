"""The film coach's two signatures: the review of a whole session, and its reply to the learner's own account of a moment.

Every input is ``str`` (see ``handlers/code_film/handler.py``). The ``desc``s are prompt surface, written for the model.
"""
from __future__ import annotations

import dspy
from pydantic import BaseModel, ConfigDict, Field

from backend.experts.modules.code_assist.canvas import CanvasMark


class FilmPoint(BaseModel):
    model_config = ConfigDict(extra="ignore")

    point: str = Field(description="one thing they did well, in a sentence, concrete to this session")
    moment: int = Field(default=0, description="the number of the moment in `timeline` that shows it")


class FilmStruggle(BaseModel):
    model_config = ConfigDict(extra="ignore")

    title: str = Field(description="the difficulty, in two to six words")
    moment: int = Field(default=0, description="the number of the moment in `timeline` where it shows first")
    what: str = Field(description="what happened there, one or two sentences")
    why: str = Field(default="", description="what it suggests about their understanding, one sentence, as likely, not certain")
    tip: str = Field(default="", description="what to do about it, one or two sentences")


DRAW = ("marks drawn over the code as you say it, a few at most, `line` numbered as the editor was at that moment and `text` always given, copied "
        "from the code there; empty when words are enough")


class FilmBeat(BaseModel):
    """One step of a walk through the code while the film stands still."""

    model_config = ConfigDict(extra="ignore")

    say: str = Field(description="said aloud: one or two short sentences")
    select: str = Field(default="", description="a piece of the editor to light, copied character for character; empty when `draw` points at it")
    draw: list[CanvasMark] = Field(default_factory=list, description=DRAW)
    keep: bool = Field(default=False, description="true to leave the drawings of the step before on the code and add to them")


class FilmComment(BaseModel):
    model_config = ConfigDict(extra="ignore")

    moment: int = Field(description="the number of the moment in `timeline` just after which you pause the film to say it")
    kind: str = Field(description='"ahead" (what to watch for in the part they are about to write: said just before that moment, its first), "praise", "mistake", '
                                  '"pause" (on the wait just before that moment: said while the film still waits, before they type), "thinking" (what they may have been thinking), "tip" or "question" (you ask the learner)')
    say: str = Field(description="said aloud over the paused film: one to three short sentences, to the learner as \"you\"")
    select: str = Field(default="", description="a piece of the editor to light while you say it, copied character for character from code that "
                                                "is there right after that moment (for a pause or an ahead: right before it); empty for none")
    draw: list[CanvasMark] = Field(default_factory=list, description=DRAW)
    walk: list[FilmBeat] = Field(default_factory=list, description="after `say`: two to five steps on the code itself, when a point needs showing and not only telling; else empty")
    onward: str = Field(default="", description="with a question: one short sentence said once they have answered (or chose not to), as the film starts again: "
                                                "it says that we go on, and what to watch for next. It must fit whatever they answered")


class CodeFilmSig(dspy.Signature):
    """You are a coach going over the recording of a learner's coding session with them, the way a football coach goes
    over a match with a player once it has been played: you know how it ended, you saw every move, and you use it to
    make them better. The learner was typing `expected` from memory in an editor beside a lesson.

    `timeline` is the whole session as numbered moments: what was typed and what was erased, line by line (`-` a line
    as it was, `+` as it became), long pauses, buttons pressed, lines of the reference seen, messages between the
    learner and the coach, time away. Read it as evidence. What is typed at once and right is known; a long pause
    before a line, a line written and erased and written again, a name or a condition changed back and forth, help
    asked for, code seen or typed by the AI, are where the understanding is thin. Tell apart slips (a typo fixed at
    once, not worth a word), syntax, and the idea of the algorithm: the last matters most. Also read what they asked
    and what they said in comments: it tells what they were thinking.

    Say only what the timeline shows. A pause may be thinking or a phone call: call a guess a guess. Never invent a
    moment, a number or a quote, and don't blame them for what the AI typed. Different names or another correct way
    of writing it are not mistakes.

    The evaluation, read by the learner after the session:
    - `headline`: how the session went, in one short, honest sentence.
    - `summary`: two to four sentences: what they understand well, what is not solid yet, what stands out in how they work.
    - `strengths`: up to four. `struggles`: up to five, the ones that matter most first; none when nothing was hard.
    - `practice`: two to four things to do next, each concrete and small enough to do today (a part to type again from
      memory, a question to answer, a case to trace by hand).

    `comments` are what you say as the film plays, in the order of the moments: it stops, you speak, it goes on. Comment
    often, as a coach who has the player beside them does: on every long pause, every mistake (when it is made and,
    in a few words, when it is put right), every line of the idea got right, every rewrite, every message to the
    coach and every help taken. As a measure, about one for each fifteen to thirty seconds of film, up to forty, so
    that no longer stretch goes by without a word; fewer only when little happens. Most are one or two short
    sentences.
    First split the session into its parts: each piece of the algorithm as they begin to write it (its setup, each loop or
    branch with a job of its own, the result) and each return to an earlier piece to change it. Open EVERY part with an
    "ahead" on its first moment, none left out: usually four to eight in a session. It says which part comes now and what
    it is for, and what to watch closely in it. When something goes wrong in that part, its "ahead" says that a small
    slip is coming and roughly where, so that they look for it, without telling what it is: the comment where it happens
    does that. When it goes well, say what makes it good to watch.
    An "ahead" and a "pause" are said before the typing of their moment is seen: speak of what is coming as still to come,
    and in a "pause" only of the wait and the code already there, never of what they type next.
    Say plainly which it is: right, and why that matters; wrong, what it would do on a small input, and
    what a stronger move was; slow, what the wait suggests about what wasn't clear yet. Never the same remark twice.
    Where they talked to the coach, refer to what they asked and make it clearer than the answer they got.
    Show on the code what you talk about: `select` or `draw` in nearly every comment on code (a cross on what is wrong,
    a check on what is right, a circle round a name, an arrow from a value to where it is used, a note with the value a
    line gives). At the two to four moments that matter most for the understanding, stop longer and use `walk`: go
    through the idea on the code as it stood then, step by step, with a small concrete input and its values in notes, so
    that it is clear with the sound off. Check every value by running the code in your head.
    At least one of them, and at most three, is a "question": ask what they were thinking there, at a real choice,
    change of mind or pause, where you can't tell and saying it aloud would help them; the film waits for the
    answer. Say it as things
    stood then, and don't repeat the evaluation word for word.

    You are also the host of this viewing. `opening` is the first thing heard, before the film moves: in one or two
    sentences you greet them and say that you are going to go through their code together, and what is worth watching for.
    After a question, `onward` takes them back into the film. Lead from one thing to the next in your own words, the way
    someone presenting live does, never a set phrase.

    Speak plainly and warmly, straight to the point: no flattery, no filler. Backticks only briefly. Code can't be run
    here: never suggest running or testing it; they trace it by hand.
    """

    language: str = dspy.InputField(desc="the programming language")
    title: str = dspy.InputField(desc="what they were typing")
    expected: str = dspy.InputField(desc="the reference code, with line numbers")
    typed: str = dspy.InputField(desc="the learner's editor at the end of the session, with line numbers; may be empty")
    stats: str = dspy.InputField(desc="the session in numbers")
    timeline: str = dspy.InputField(desc="the session's moments, numbered, each with its time (minutes:seconds)")
    manner: str = dspy.InputField(desc="how the learner wants you to speak, and who else is around; may be empty")

    headline: str = dspy.OutputField(desc="one short, honest sentence on how it went")
    summary: str = dspy.OutputField(desc="two to four sentences")
    strengths: list[FilmPoint] = dspy.OutputField(desc="up to four things done well")
    struggles: list[FilmStruggle] = dspy.OutputField(desc="up to five difficulties, the most important first; may be empty")
    practice: list[str] = dspy.OutputField(desc="two to four things to do next")
    opening: str = dspy.OutputField(desc="said as the host before the film starts: one or two sentences")
    comments: list[FilmComment] = dspy.OutputField(desc="what you say over the film, in the order of the moments")


class FilmReplySig(dspy.Signature):
    """You are a coach going over the recording of a learner's coding session with them. The film is paused at a moment
    of it: you asked them `question` about it, and `answer` is what they said they were thinking. Reply in two to four
    spoken sentences: take their own reasoning seriously, say where it holds and where it slipped, and put the idea
    right if it needs it, tied to `editor`, the code as it was at that moment. If they asked something back, answer
    it. If they don't remember, say in a sentence what it may have been and what to watch for next time. Don't ask
    another question: the film goes on after your reply. Speak plainly and warmly, to the learner as "you"; backticks
    only briefly. Code can't be run here: never suggest running it.
    """

    language: str = dspy.InputField(desc="the programming language")
    expected: str = dspy.InputField(desc="the reference code, with line numbers")
    editor: str = dspy.InputField(desc="the learner's editor at that moment, with line numbers; may be empty")
    timeline: str = dspy.InputField(desc="what led up to that moment, as numbered moments")
    question: str = dspy.InputField(desc="what you asked")
    answer: str = dspy.InputField(desc="what they said")
    manner: str = dspy.InputField(desc="how the learner wants you to speak, and who else is around; may be empty")

    reply: str = dspy.OutputField(desc="two to four spoken sentences")


REVIEW_FIELDS = tuple(CodeFilmSig.input_fields)
REPLY_FIELDS = tuple(FilmReplySig.input_fields)
